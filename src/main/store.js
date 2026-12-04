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
    return file;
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

module.exports = { Store, parseUniverseList, formatUniverseList, serialize, safeName, SNAP_EXT };
