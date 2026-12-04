'use strict';
// Art-Net 4: ArtDmx-pakketten lezen en maken.

const PORT = 6454;
const ID = Buffer.from('Art-Net\0', 'latin1');
const OP_DMX = 0x5000;
const OP_POLL_REPLY = 0x2100;

function splitPortAddress(pa) {
  return { net: (pa >> 8) & 0x7f, subNet: (pa >> 4) & 0x0f, universe: pa & 0x0f };
}

/** Leest een ArtDmx-pakket, of een ArtPollReply (voor de apparaatnaam). Anders null. */
function parse(buf) {
  if (buf.length < 10 || !buf.subarray(0, 8).equals(ID)) return null;
  const op = buf.readUInt16LE(8);
  if (op === OP_POLL_REPLY && buf.length >= 44) {
    const ip = `${buf[10]}.${buf[11]}.${buf[12]}.${buf[13]}`;
    const end = buf.indexOf(0, 26);
    return { kind: 'pollReply', ip, shortName: buf.toString('latin1', 26, end >= 26 && end < 44 ? end : 44) };
  }
  if (op !== OP_DMX || buf.length < 18) return null;
  const sequence = buf[12];
  const universe = ((buf[15] & 0x7f) << 8) | buf[14];
  const length = buf.readUInt16BE(16);
  const slots = Math.max(0, Math.min(512, length, buf.length - 18));
  return {
    kind: 'dmx',
    protocol: 'artnet',
    universe,
    sequence,
    slotCount: slots,
    data: buf.subarray(18, 18 + slots),
  };
}

/** Maakt een ArtDmx-pakket (voor de testzender en tests). */
function build({ universe, data, sequence = 0 }) {
  let slots = Math.min(512, data.length);
  if (slots % 2) slots += 1; // Art-Net vraagt een even lengte
  const buf = Buffer.alloc(18 + slots);
  ID.copy(buf, 0);
  buf.writeUInt16LE(OP_DMX, 8);
  buf[10] = 0;
  buf[11] = 14;
  buf[12] = sequence & 255;
  buf[13] = 0;
  buf[14] = universe & 0xff;
  buf[15] = (universe >> 8) & 0x7f;
  buf.writeUInt16BE(slots, 16);
  Buffer.from(data.slice ? data.slice(0, 512) : data).copy(buf, 18);
  return buf;
}

module.exports = { PORT, parse, build, splitPortAddress };
