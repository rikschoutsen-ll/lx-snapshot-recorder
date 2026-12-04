'use strict';
// sACN (ANSI E1.31) pakketten lezen en maken.

const PORT = 5568;
const ACN_ID = Buffer.from('ASC-E1.17\0\0\0', 'latin1');
const VECTOR_ROOT_DATA = 0x00000004;
const VECTOR_FRAMING_DATA = 0x00000002;
const OPT_PREVIEW = 0x80;
const OPT_TERMINATED = 0x40;

function multicastGroup(universe) {
  return `239.255.${(universe >> 8) & 255}.${universe & 255}`;
}

function cidToString(buf) {
  const h = buf.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function cidFromString(s) {
  return Buffer.from(s.replace(/-/g, ''), 'hex');
}

/**
 * Leest een E1.31-datapakket. Geeft null terug voor alles wat geen DMX-data is
 * (sync-, discovery- of preview-pakketten, andere startcodes).
 */
function parse(buf) {
  if (buf.length < 126) return null;
  if (buf.readUInt16BE(0) !== 0x0010 || !buf.subarray(4, 16).equals(ACN_ID)) return null;
  if (buf.readUInt32BE(18) !== VECTOR_ROOT_DATA) return null;
  if (buf.readUInt32BE(40) !== VECTOR_FRAMING_DATA) return null;
  if (buf[117] !== 0x02) return null;

  const options = buf[112];
  const terminated = (options & OPT_TERMINATED) !== 0;
  if ((options & OPT_PREVIEW) !== 0) return null;

  const universe = buf.readUInt16BE(113);
  if (universe < 1 || universe > 63999) return null;
  const valueCount = buf.readUInt16BE(123); // startcode + slots
  const startCode = buf[125];
  const slots = Math.max(0, Math.min(512, valueCount - 1, buf.length - 126));
  const nameEnd = buf.indexOf(0, 44);
  return {
    protocol: 'sacn',
    universe,
    cid: cidToString(buf.subarray(22, 38)),
    sourceName: buf.toString('utf8', 44, nameEnd >= 44 && nameEnd < 108 ? nameEnd : 108),
    priority: buf[108],
    sequence: buf[111],
    terminated,
    startCode,
    slotCount: slots,
    data: buf.subarray(126, 126 + slots),
  };
}

/** Maakt een E1.31-datapakket (voor de testzender en tests). */
function build({ universe, data, cid, sourceName = 'LX Snapshot Test', priority = 100, sequence = 0, terminated = false }) {
  const slots = Math.min(512, data.length);
  const buf = Buffer.alloc(126 + slots);
  buf.writeUInt16BE(0x0010, 0);
  buf.writeUInt16BE(0x0000, 2);
  ACN_ID.copy(buf, 4);
  buf.writeUInt16BE(0x7000 | (buf.length - 16), 16);
  buf.writeUInt32BE(VECTOR_ROOT_DATA, 18);
  (Buffer.isBuffer(cid) ? cid : cidFromString(cid)).copy(buf, 22);
  buf.writeUInt16BE(0x7000 | (buf.length - 38), 38);
  buf.writeUInt32BE(VECTOR_FRAMING_DATA, 40);
  buf.write(sourceName.slice(0, 63), 44, 'utf8');
  buf[108] = priority;
  buf.writeUInt16BE(0, 109);
  buf[111] = sequence & 255;
  buf[112] = terminated ? OPT_TERMINATED : 0;
  buf.writeUInt16BE(universe, 113);
  buf.writeUInt16BE(0x7000 | (buf.length - 115), 115);
  buf[117] = 0x02;
  buf[118] = 0xa1;
  buf.writeUInt16BE(0, 119);
  buf.writeUInt16BE(1, 121);
  buf.writeUInt16BE(slots + 1, 123);
  buf[125] = 0x00;
  Buffer.from(data.slice ? data.slice(0, slots) : data).copy(buf, 126);
  return buf;
}

module.exports = { PORT, parse, build, multicastGroup, cidToString, cidFromString };
