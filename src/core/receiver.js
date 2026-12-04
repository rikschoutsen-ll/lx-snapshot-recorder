'use strict';
const dgram = require('node:dgram');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const sacn = require('./sacn');
const artnet = require('./artnet');
const { inSubnet } = require('./interfaces');

const MAX_UNIVERSES = 128;
const SACN_SOURCE_TIMEOUT_MS = 2500; // E1.31: network data loss
const ARTNET_SOURCE_TIMEOUT_MS = 10000; // Art-Net 4: merge timeout
const SACN_GROUPS_PER_SOCKET = 16; // blijft onder OS-limieten voor multicast-lidmaatschappen

const FORMAT_VERSION = '1.0';

/**
 * Luistert naar sACN of Art-Net op één netwerkkaart en houdt per universe de
 * laatste data per zender bij. `capture()` maakt daar een snapshot van.
 *
 * Events: 'error' (Error), 'listening' ().
 */
class Receiver extends EventEmitter {
  /**
   * @param {object} opts
   * @param {'sacn'|'artnet'} opts.protocol
   * @param {{name:string,address:string,netmask:string}} opts.iface  gekozen netwerkkaart
   * @param {number[]} opts.universes  max. 128 universenummers (sACN 1-63999, Art-Net 0-32767)
   * @param {() => number} [opts.clock]  voor tests
   */
  constructor({ protocol, iface, universes, clock = Date.now }) {
    super();
    if (!['sacn', 'artnet'].includes(protocol)) throw new Error(`Onbekend protocol: ${protocol}`);
    if (!iface || !iface.address) throw new Error('Kies eerst een netwerkkaart.');
    const list = [...new Set(universes)].sort((a, b) => a - b);
    if (list.length === 0) throw new Error('Kies minstens één universe.');
    if (list.length > MAX_UNIVERSES) throw new Error(`Maximaal ${MAX_UNIVERSES} universes.`);
    const [min, max] = protocol === 'sacn' ? [1, 63999] : [0, 32767];
    for (const u of list) {
      if (!Number.isInteger(u) || u < min || u > max) throw new Error(`Universe ${u} valt buiten ${min}-${max} voor ${protocol}.`);
    }
    this.protocol = protocol;
    this.iface = iface;
    this.universes = list;
    this.clock = clock;
    this.sockets = [];
    this.artnetNames = new Map(); // ip -> short name uit ArtPollReply
    /** @type {Map<number, Map<string, object>>} universe -> (bron-sleutel -> bron) */
    this.state = new Map(list.map((u) => [u, new Map()]));
    this.packetCount = new Map(list.map((u) => [u, 0]));
  }

  get timeoutMs() {
    return this.protocol === 'sacn' ? SACN_SOURCE_TIMEOUT_MS : ARTNET_SOURCE_TIMEOUT_MS;
  }

  async start() {
    if (this.protocol === 'sacn') {
      for (let i = 0; i < this.universes.length; i += SACN_GROUPS_PER_SOCKET) {
        const chunk = this.universes.slice(i, i + SACN_GROUPS_PER_SOCKET);
        const sock = await this._bind(sacn.PORT);
        for (const u of chunk) {
          try {
            sock.addMembership(sacn.multicastGroup(u), this.iface.address);
          } catch (err) {
            this.emit('error', new Error(`Kan multicast ${sacn.multicastGroup(u)} niet openen op ${this.iface.name}: ${err.message}`));
          }
        }
      }
    } else {
      const sock = await this._bind(artnet.PORT);
      sock.setBroadcast(true);
    }
    this.emit('listening');
  }

  async stop() {
    const socks = this.sockets;
    this.sockets = [];
    await Promise.all(socks.map((s) => new Promise((r) => { try { s.close(r); } catch { r(); } })));
  }

  _bind(port) {
    return new Promise((resolve, reject) => {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.once('error', reject);
      sock.on('message', (msg, rinfo) => this.handlePacket(msg, rinfo.address));
      sock.bind({ port, address: '0.0.0.0', exclusive: false }, () => {
        sock.removeListener('error', reject);
        sock.on('error', (e) => this.emit('error', e));
        this.sockets.push(sock);
        resolve(sock);
      });
    });
  }

  /** Verwerkt één binnengekomen UDP-pakket. Publiek zodat tests het direct kunnen voeden. */
  handlePacket(msg, fromAddress) {
    const now = this.clock();
    if (this.protocol === 'sacn') {
      const p = sacn.parse(msg);
      if (!p || !this.state.has(p.universe)) return;
      const sources = this.state.get(p.universe);
      if (p.terminated) { sources.delete(p.cid); return; }
      if (p.startCode !== 0x00) return; // alleen gewone DMX-data
      const prev = sources.get(p.cid);
      if (prev) {
        // E1.31 §6.7.2: pakketten die tot 20 stappen "terug" zijn negeren
        const diff = ((p.sequence - prev.sequence + 256) % 256);
        if (diff !== 0 && diff > 236) return;
      }
      sources.set(p.cid, {
        address: fromAddress, name: p.sourceName, cid: p.cid, priority: p.priority,
        sequence: p.sequence, slotCount: p.slotCount, data: Buffer.from(p.data), lastSeen: now,
      });
      this.packetCount.set(p.universe, this.packetCount.get(p.universe) + 1);
    } else {
      if (!inSubnet(fromAddress, this.iface) && fromAddress !== this.iface.address) return;
      const p = artnet.parse(msg);
      if (!p) return;
      if (p.kind === 'pollReply') { this.artnetNames.set(p.ip, p.shortName); return; }
      if (!this.state.has(p.universe)) return;
      this.state.get(p.universe).set(fromAddress, {
        address: fromAddress, sequence: p.sequence, slotCount: p.slotCount,
        data: Buffer.from(p.data), lastSeen: now,
      });
      this.packetCount.set(p.universe, this.packetCount.get(p.universe) + 1);
    }
  }

  /** Actieve zenders per universe, na het weggooien van verlopen zenders. */
  _active(universe, now) {
    const sources = this.state.get(universe);
    for (const [k, s] of sources) if (now - s.lastSeen > this.timeoutMs) sources.delete(k);
    return [...sources.values()];
  }

  /** Samengevoegde data voor één universe, of null als er geen actieve zender is. */
  merged(universe, now = this.clock()) {
    let active = this._active(universe, now);
    if (active.length === 0) return null;
    if (this.protocol === 'sacn') {
      const top = Math.max(...active.map((s) => s.priority));
      active = active.filter((s) => s.priority === top);
    }
    const dmx = new Array(512).fill(0);
    let slotCount = 0;
    for (const s of active) {
      slotCount = Math.max(slotCount, s.slotCount);
      for (let i = 0; i < s.data.length; i++) if (s.data[i] > dmx[i]) dmx[i] = s.data[i];
    }
    const latest = active.reduce((a, b) => (b.lastSeen > a.lastSeen ? b : a));
    return { dmx, slotCount, latest, sourceCount: this._active(universe, now).length };
  }

  /** Live overzicht voor de app: per universe of er data is, en van hoeveel zenders. */
  getStatus() {
    const now = this.clock();
    return this.universes.map((u) => {
      const m = this.merged(u, now);
      return {
        universe: u,
        active: !!m,
        sourceCount: m ? m.sourceCount : 0,
        lastSeenMs: m ? now - m.latest.lastSeen : null,
        packets: this.packetCount.get(u),
        sourceName: m ? (m.latest.name || this.artnetNames.get(m.latest.address) || m.latest.address) : null,
      };
    });
  }

  /**
   * Legt het huidige moment vast als snapshot-object volgens schema/lx-snapshot.schema.json.
   * @param {{project:{id:string,name:string}, name:string, note?:string, appVersion?:string}} meta
   */
  capture({ project, name, note, appVersion = '0.0.0' }) {
    const now = this.clock();
    const universes = [];
    for (const u of this.universes) {
      const m = this.merged(u, now);
      if (!m) continue;
      const s = m.latest;
      const source = { address: s.address };
      const srcName = s.name || this.artnetNames.get(s.address);
      if (srcName) source.name = srcName;
      if (this.protocol === 'sacn') { source.cid = s.cid; source.priority = s.priority; }
      source.sequence = s.sequence;
      const entry = { universe: u };
      if (this.protocol === 'artnet') entry.artnet = artnet.splitPortAddress(u);
      Object.assign(entry, {
        receivedAt: isoLocal(s.lastSeen),
        source,
        sourceCount: m.sourceCount,
        slotCount: m.slotCount,
        dmx: m.dmx,
      });
      universes.push(entry);
    }
    const snapshot = { id: crypto.randomUUID(), name, capturedAt: isoLocal(now), kind: 'frame' };
    if (note) snapshot.note = note;
    return {
      format: 'lx-snapshot',
      formatVersion: FORMAT_VERSION,
      project: { id: project.id, name: project.name },
      snapshot: { id: snapshot.id, name: snapshot.name, ...(note ? { note } : {}), capturedAt: snapshot.capturedAt, kind: 'frame' },
      capture: {
        protocol: this.protocol,
        interface: { name: this.iface.name, address: this.iface.address },
        requestedUniverses: [...this.universes],
        application: { name: 'LX Snapshot Recorder', version: appVersion },
      },
      universes,
    };
  }
}

/** ISO 8601 in lokale tijd met offset, bijv. 2026-12-04T13:45:10.250+01:00 */
function isoLocal(ms) {
  const d = new Date(ms);
  const off = -d.getTimezoneOffset();
  const pad = (n, w = 2) => String(Math.abs(n)).padStart(w, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}${off >= 0 ? '+' : '-'}${pad(Math.trunc(off / 60))}:${pad(off % 60)}`;
}

module.exports = { Receiver, MAX_UNIVERSES, FORMAT_VERSION, isoLocal };
