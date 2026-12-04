'use strict';
// Projecten en snapshots op schijf.
//
// <root>/
//   <Projectnaam>/
//     project.json                 instellingen (protocol, netwerkkaart, universes)
//     snapshots/
//       2026-12-04 13.45.10 Opening.lxsnap.json
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PROJECT_FILE = 'project.json';
const SNAP_EXT = '.lxsnap.json';
const LXR_EXT = '.lxr';
const LXR_FORMAT = 'lx-recorder-project';
const LXR_VERSION = '1.0';

function safeName(s) {
  return String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Naamloos';
}

/** "1-4, 10, 12-13" -> [1,2,3,4,10,12,13] */
function parseUniverseList(text) {
  const out = new Set();
  for (const part of String(text).split(/[,\s;]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`"${part}" is geen universe of bereik (gebruik bijv. 1-64, 100).`);
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    if (b < a) throw new Error(`Bereik ${part} loopt achteruit.`);
    if (b - a > 1000) throw new Error(`Bereik ${part} is te groot.`);
    for (let u = a; u <= b; u++) out.add(u);
  }
  return [...out].sort((x, y) => x - y);
}

/** [1,2,3,4,10] -> "1-4, 10" */
function formatUniverseList(list) {
  const parts = [];
  for (let i = 0; i < list.length; i++) {
    let j = i;
    while (j + 1 < list.length && list[j + 1] === list[j] + 1) j++;
    parts.push(i === j ? `${list[i]}` : `${list[i]}-${list[j]}`);
    i = j;
  }
  return parts.join(', ');
}

class Store {
  constructor(root) {
    this.root = root;
    fs.mkdirSync(root, { recursive: true });
  }

  _dir(project) { return path.join(this.root, project.folder); }

  listProjects() {
    const out = [];
    for (const d of fs.readdirSync(this.root, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const f = path.join(this.root, d.name, PROJECT_FILE);
      try {
        const p = JSON.parse(fs.readFileSync(f, 'utf8'));
        out.push({ ...p, folder: d.name });
      } catch { /* geen project */ }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  getProject(id) {
    const p = this.listProjects().find((x) => x.id === id);
    if (!p) throw new Error('Project niet gevonden.');
    return p;
  }

  createProject(name) {
    const clean = safeName(name);
    let folder = clean;
    for (let n = 2; fs.existsSync(path.join(this.root, folder)); n++) folder = `${clean} (${n})`;
    const project = {
      id: crypto.randomUUID(),
      name: String(name).trim() || clean,
      createdAt: new Date().toISOString(),
      settings: { protocol: 'sacn', interfaceName: null, interfaceAddress: null, universes: [1] },
    };
    fs.mkdirSync(path.join(this.root, folder, 'snapshots'), { recursive: true });
    fs.writeFileSync(path.join(this.root, folder, PROJECT_FILE), JSON.stringify(project, null, 2));
    return { ...project, folder };
  }

  saveSettings(id, settings) {
    const p = this.getProject(id);
    const { folder, ...data } = p;
    data.settings = { ...data.settings, ...settings };
    data.modifiedAt = new Date().toISOString();
    fs.writeFileSync(path.join(this._dir(p), PROJECT_FILE), JSON.stringify(data, null, 2));
    return { ...data, folder };
  }

  saveSnapshot(id, snap) {
    const p = this.getProject(id);
    const dir = path.join(this._dir(p), 'snapshots');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = snap.snapshot.capturedAt.slice(0, 19).replace('T', ' ').replace(/:/g, '.');
    let base = `${stamp} ${safeName(snap.snapshot.name)}`;
    let file = path.join(dir, base + SNAP_EXT);
    for (let n = 2; fs.existsSync(file); n++) file = path.join(dir, `${base} (${n})${SNAP_EXT}`);
    fs.writeFileSync(file, serialize(snap));
    this._touch(id);
    return file;
  }

  /** Bijhouden wat er lokaal is gewijzigd en waar het .lxr-bestand staat (alleen lokaal). */
  _writeMeta(id, patch) {
    const p = this.getProject(id);
    const { folder, ...data } = p;
    Object.assign(data, patch);
    fs.writeFileSync(path.join(this._dir(p), PROJECT_FILE), JSON.stringify(data, null, 2));
    return { ...data, folder };
  }

  _touch(id) { return this._writeMeta(id, { modifiedAt: new Date().toISOString() }); }

  _readSnapshots(id) {
    return this.listSnapshots(id).map((s) => JSON.parse(fs.readFileSync(s.file, 'utf8')));
  }

  /** Alles van een project als één .lxr-object (instellingen + alle snapshots). */
  exportProject(id) {
    const p = this.getProject(id);
    const snapshots = this._readSnapshots(id).sort((a, b) => a.snapshot.capturedAt.localeCompare(b.snapshot.capturedAt));
    return {
      format: LXR_FORMAT,
      formatVersion: LXR_VERSION,
      savedAt: new Date().toISOString(),
      project: { id: p.id, name: p.name, createdAt: p.createdAt, settings: p.settings },
      snapshots,
    };
  }

  /** Schrijft het project naar een .lxr-bestand en onthoudt dat pad voor "Opslaan". */
  saveLxr(id, file) {
    const obj = this.exportProject(id);
    const tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, serializeLxr(obj));
    fs.renameSync(tmp, file); // in één keer vervangen: nooit een half bestand op Google Drive
    return this._writeMeta(id, { lxrPath: file, lxrSavedAt: obj.savedAt, modifiedAt: obj.savedAt });
  }

  /**
   * Leest een .lxr-bestand in. Bestaat het project (zelfde id) al, dan worden instellingen
   * overgenomen en ontbrekende snapshots toegevoegd; bestaande snapshots blijven staan.
   * @returns {{project:object, added:number, existed:boolean}}
   */
  openLxr(file) {
    let obj;
    try { obj = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`Kan ${path.basename(file)} niet lezen: ${e.message}`); }
    if (obj.format !== LXR_FORMAT) throw new Error(`${path.basename(file)} is geen LX Recorder-projectbestand.`);
    if (!/^1\./.test(obj.formatVersion || '')) throw new Error(`Projectversie ${obj.formatVersion} wordt door deze app niet ondersteund. Werk de app bij.`);
    const src = obj.project;
    let p = this.listProjects().find((x) => x.id === src.id);
    const existed = !!p;
    if (!p) {
      p = this.createProject(src.name);
      // zelfde id als het bestand, zodat opnieuw openen samenvoegt in plaats van dupliceert
      const { folder, ...data } = p;
      Object.assign(data, { id: src.id, createdAt: src.createdAt || data.createdAt });
      fs.writeFileSync(path.join(this.root, folder, PROJECT_FILE), JSON.stringify(data, null, 2));
    }
    this.saveSettings(src.id, src.settings || {});
    const have = new Set(this._readSnapshots(src.id).map((s) => s.snapshot.id));
    let added = 0;
    for (const snap of obj.snapshots || []) {
      if (snap.format !== 'lx-snapshot' || have.has(snap.snapshot.id)) continue;
      this.saveSnapshot(src.id, snap);
      added++;
    }
    const project = this._writeMeta(src.id, { name: src.name, lxrPath: file, lxrSavedAt: obj.savedAt, modifiedAt: obj.savedAt });
    return { project, added, existed };
  }

  listSnapshots(id) {
    const p = this.getProject(id);
    const dir = path.join(this._dir(p), 'snapshots');
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(SNAP_EXT))) {
      const file = path.join(dir, f);
      try {
        const s = JSON.parse(fs.readFileSync(file, 'utf8'));
        out.push({
          file,
          id: s.snapshot.id,
          name: s.snapshot.name,
          note: s.snapshot.note || '',
          capturedAt: s.snapshot.capturedAt,
          protocol: s.capture.protocol,
          universeCount: s.universes.length,
        });
      } catch { /* kapot bestand overslaan */ }
    }
    return out.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  }

  projectDir(id) { return this._dir(this.getProject(id)); }
}

function serializeLxr(obj) {
  const parts = obj.snapshots.map((sn) => serialize(sn).trimEnd().replace(/\n/g, '\n    '));
  const head = JSON.stringify({ ...obj, snapshots: '__SNAPS__' }, null, 2);
  return head.replace('"__SNAPS__"', parts.length ? `[\n    ${parts.join(',\n    ')}\n  ]` : '[]') + '\n';
}

/**
 * JSON met inspringing, maar elke dmx-reeks op één regel zodat het bestand
 * leesbaar blijft (anders 512 regels per universe).
 */
function serialize(snap) {
  const marker = '__DMX__';
  const dmxs = [];
  const copy = { ...snap, universes: snap.universes.map((u) => { dmxs.push(u.dmx); return { ...u, dmx: `${marker}${dmxs.length - 1}` }; }) };
  return JSON.stringify(copy, null, 2).replace(new RegExp(`"${marker}(\\d+)"`, 'g'), (_, i) => `[${dmxs[i].join(',')}]`) + '\n';
}

module.exports = { Store, parseUniverseList, formatUniverseList, serialize, serializeLxr, safeName, SNAP_EXT, LXR_EXT };
