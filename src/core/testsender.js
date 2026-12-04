'use strict';
// Testzender: stuurt een bewegend testpatroon zodat je de app zonder lichttafel kunt proberen.
const dgram = require('node:dgram');
const crypto = require('node:crypto');
const sacn = require('./sacn');
const artnet = require('./artnet');
const { broadcastAddress } = require('./interfaces');

class TestSender {
  /**
   * @param {object} opts
   * @param {'sacn'|'artnet'} opts.protocol
   * @param {{address:string,netmask:string}} opts.iface
   * @param {number[]} opts.universes
   * @param {string} [opts.target]  vast doeladres (unicast); standaard multicast (sACN) of broadcast (Art-Net)
   * @param {number} [opts.fps]
   */
  constructor({ protocol, iface, universes, target, fps = 30, priority = 100 }) {
    Object.assign(this, { protocol, iface, universes, target, fps, priority });
    this.cid = crypto.randomUUID();
    this.seq = 0;
    this.tick = 0;
  }

  async start() {
    this.sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    await new Promise((r) => this.sock.bind({ address: this.iface.address, port: 0 }, r));
    if (this.protocol === 'sacn') {
      this.sock.setMulticastInterface(this.iface.address);
      this.sock.setMulticastTTL(1);
      this.sock.setMulticastLoopback(true);
    } else {
      this.sock.setBroadcast(true);
    }
    this.sendFrame();
    this.timer = setInterval(() => this.sendFrame(), 1000 / this.fps);
  }

  /** Patroon: kanaal 1 = universenummer, kanaal 2 = zaagtand, rest een loopje. */
  frame(universe) {
    const d = Buffer.alloc(512);
    d[0] = universe & 255;
    d[1] = this.tick & 255;
    for (let i = 2; i < 512; i++) d[i] = (i + this.tick) % 256;
    return d;
  }

  sendFrame() {
    this.seq = (this.seq + 1) & 255;
    this.tick++;
    for (const u of this.universes) {
      const data = this.frame(u);
      if (this.protocol === 'sacn') {
        const pkt = sacn.build({ universe: u, data, cid: this.cid, sourceName: 'LX Snapshot testzender', priority: this.priority, sequence: this.seq });
        this.sock.send(pkt, sacn.PORT, this.target || sacn.multicastGroup(u));
      } else {
        const pkt = artnet.build({ universe: u, data, sequence: this.seq === 0 ? 1 : this.seq });
        this.sock.send(pkt, artnet.PORT, this.target || broadcastAddress(this.iface));
      }
    }
  }

  async stop() {
    clearInterval(this.timer);
    if (this.sock) await new Promise((r) => this.sock.close(r));
    this.sock = null;
  }
}

module.exports = { TestSender };
