'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');

const sacn = require('../src/core/sacn');
const artnet = require('../src/core/artnet');
const { Receiver } = require('../src/core/receiver');
const { TestSender } = require('../src/core/testsender');
const { inSubnet, broadcastAddress } = require('../src/core/interfaces');

const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'schema', 'lx-snapshot.schema.json'), 'utf8'));
const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);
const assertValid = (snap) => assert.ok(validate(snap), JSON.stringify(validate.errors, null, 2));

const LO = { name: 'lo', address: '127.0.0.1', netmask: '255.0.0.0' };
const CID_A = '11111111-2222-4333-8444-555555555555';
const CID_B = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const project = { id: '6f1c2b9e-3d4a-4f6b-9a7e-1c2d3e4f5a6b', name: 'Test' };

function dmx(pairs) { const d = Buffer.alloc(512); for (const [ch, v] of Object.entries(pairs)) d[ch - 1] = v; return d; }

test('sACN-pakket: maken en weer lezen', () => {
  const p = sacn.parse(sacn.build({ universe: 300, data: dmx({ 1: 10, 512: 255 }), cid: CID_A, sourceName: 'FOH', priority: 120, sequence: 7 }));
  assert.equal(p.universe, 300);
  assert.equal(p.cid, CID_A);
  assert.equal(p.sourceName, 'FOH');
  assert.equal(p.priority, 120);
  assert.equal(p.sequence, 7);
  assert.equal(p.slotCount, 512);
  assert.equal(p.data[0], 10);
  assert.equal(p.data[511], 255);
  assert.equal(sacn.multicastGroup(300), '239.255.1.44');
});

test('Art-Net-pakket: maken en weer lezen, Port-Address opsplitsen', () => {
  const p = artnet.parse(artnet.build({ universe: 0x123, data: dmx({ 1: 1, 3: 3 }), sequence: 5 }));
  assert.equal(p.universe, 0x123);
  assert.equal(p.data[2], 3);
  assert.deepEqual(artnet.splitPortAddress(0x123), { net: 1, subNet: 2, universe: 3 });
  assert.equal(artnet.parse(Buffer.from('rubbish')), null);
});

test('netwerkhulpjes', () => {
  assert.equal(inSubnet('2.0.0.5', { address: '2.1.2.3', netmask: '255.0.0.0' }), true);
  assert.equal(inSubnet('10.0.0.5', { address: '2.1.2.3', netmask: '255.0.0.0' }), false);
  assert.equal(broadcastAddress({ address: '2.1.2.3', netmask: '255.0.0.0' }), '2.255.255.255');
});

test('sACN: hoogste prioriteit wint, gelijke prioriteit wordt HTP', () => {
  let t = 1_000_000;
  const r = new Receiver({ protocol: 'sacn', iface: LO, universes: [1, 2], clock: () => t });
  r.handlePacket(sacn.build({ universe: 1, data: dmx({ 1: 100, 2: 50 }), cid: CID_A, priority: 100 }), '10.0.0.1');
  r.handlePacket(sacn.build({ universe: 1, data: dmx({ 1: 20 }), cid: CID_B, priority: 150 }), '10.0.0.2');
  r.handlePacket(sacn.build({ universe: 2, data: dmx({ 1: 100, 2: 50 }), cid: CID_A, priority: 100 }), '10.0.0.1');
  r.handlePacket(sacn.build({ universe: 2, data: dmx({ 1: 20, 2: 200 }), cid: CID_B, priority: 100 }), '10.0.0.2');
  const snap = r.capture({ project, name: 'x', appVersion: '0.1.0' });
  assertValid(snap);
  const [u1, u2] = snap.universes;
  assert.equal(u1.dmx[0], 20); // prio 150 wint
  assert.equal(u1.dmx[1], 0);
  assert.equal(u1.source.priority, 150);
  assert.equal(u1.sourceCount, 2);
  assert.deepEqual(u2.dmx.slice(0, 2), [100, 200]); // HTP
});

test('sACN: verlopen en gestopte zenders vallen weg', () => {
  let t = 1_000_000;
  const r = new Receiver({ protocol: 'sacn', iface: LO, universes: [1, 2], clock: () => t });
  r.handlePacket(sacn.build({ universe: 1, data: dmx({ 1: 1 }), cid: CID_A }), '10.0.0.1');
  r.handlePacket(sacn.build({ universe: 2, data: dmx({ 1: 1 }), cid: CID_A }), '10.0.0.1');
  r.handlePacket(sacn.build({ universe: 2, data: dmx({}), cid: CID_A, terminated: true }), '10.0.0.1');
  assert.equal(r.capture({ project, name: 'x' }).universes.length, 1);
  t += 3000;
  const snap = r.capture({ project, name: 'x' });
  assert.equal(snap.universes.length, 0);
  assertValid(snap);
});

test('sACN: pakketten buiten volgorde worden genegeerd', () => {
  const r = new Receiver({ protocol: 'sacn', iface: LO, universes: [1] });
  r.handlePacket(sacn.build({ universe: 1, data: dmx({ 1: 50 }), cid: CID_A, sequence: 10 }), '10.0.0.1');
  r.handlePacket(sacn.build({ universe: 1, data: dmx({ 1: 99 }), cid: CID_A, sequence: 5 }), '10.0.0.1');
  assert.equal(r.capture({ project, name: 'x' }).universes[0].dmx[0], 50);
  r.handlePacket(sacn.build({ universe: 1, data: dmx({ 1: 77 }), cid: CID_A, sequence: 2 }), '10.0.0.1'); // na wrap? nee: 10->2 is terug
  assert.equal(r.capture({ project, name: 'x' }).universes[0].dmx[0], 50);
});

test('Art-Net: HTP-merge, filter op netwerkkaart en naam uit ArtPollReply', () => {
  const iface = { name: 'en1', address: '2.0.0.10', netmask: '255.0.0.0' };
  const r = new Receiver({ protocol: 'artnet', iface, universes: [0, 16] });
  r.handlePacket(artnet.build({ universe: 16, data: dmx({ 1: 10, 2: 200 }) }), '2.0.0.5');
  r.handlePacket(artnet.build({ universe: 16, data: dmx({ 1: 90 }) }), '2.0.0.6');
  r.handlePacket(artnet.build({ universe: 0, data: dmx({ 1: 255 }) }), '10.0.0.5'); // ander subnet
  const reply = Buffer.alloc(239);
  Buffer.from('Art-Net\0', 'latin1').copy(reply); reply.writeUInt16LE(0x2100, 8);
  reply.set([2, 0, 0, 6], 10); reply.write('Node FOH', 26, 'latin1');
  r.handlePacket(reply, '2.0.0.6');
  const snap = r.capture({ project, name: 'x' });
  assertValid(snap);
  assert.equal(snap.universes.length, 1);
  const u = snap.universes[0];
  assert.equal(u.universe, 16);
  assert.deepEqual(u.artnet, { net: 0, subNet: 1, universe: 0 });
  assert.deepEqual(u.dmx.slice(0, 2), [90, 200]);
  assert.equal(u.sourceCount, 2);
});

test('invoercontrole: max. 128 universes en geldig bereik', () => {
  const many = Array.from({ length: 129 }, (_, i) => i + 1);
  assert.throws(() => new Receiver({ protocol: 'sacn', iface: LO, universes: many }), /128/);
  assert.throws(() => new Receiver({ protocol: 'sacn', iface: LO, universes: [0] }), /buiten/);
  assert.throws(() => new Receiver({ protocol: 'artnet', iface: LO, universes: [40000] }), /buiten/);
  assert.throws(() => new Receiver({ protocol: 'sacn', iface: null, universes: [1] }), /netwerkkaart/);
});

test('128 universes, 1 frame, bestand voldoet aan het schema', () => {
  const list = Array.from({ length: 128 }, (_, i) => i + 1);
  const r = new Receiver({ protocol: 'sacn', iface: LO, universes: list });
  for (const u of list) r.handlePacket(sacn.build({ universe: u, data: dmx({ 1: u }), cid: CID_A }), '10.0.0.1');
  const snap = r.capture({ project, name: 'groot', note: 'test' });
  assertValid(snap);
  assert.equal(snap.universes.length, 128);
  assert.equal(snap.universes[127].dmx[0], 128);
});

for (const protocol of ['sacn', 'artnet']) {
  test(`echt netwerk (loopback): testzender -> ontvanger via ${protocol}`, async () => {
    const universes = protocol === 'sacn' ? [1, 2, 3] : [0, 1, 2];
    const r = new Receiver({ protocol, iface: LO, universes });
    await r.start();
    const s = new TestSender({ protocol, iface: LO, universes, target: '127.0.0.1', fps: 40 });
    await s.start();
    await new Promise((res) => setTimeout(res, 300));
    await s.stop();
    const snap = r.capture({ project, name: 'loopback' });
    await r.stop();
    assertValid(snap);
    assert.equal(snap.universes.length, 3);
    for (const u of snap.universes) assert.equal(u.dmx[0], u.universe & 255);
  });
}

test('voorbeeldbestanden voldoen aan het schema', () => {
  const dir = path.join(__dirname, '..', 'examples');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    assertValid(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  }
});

test('netwerkscan: ziet ook universes buiten de selectie en het andere protocol', () => {
  let t = 1_000_000;
  const iface = { name: 'en1', address: '192.168.0.1', netmask: '255.255.255.0' };
  const r = new Receiver({ protocol: 'sacn', iface, universes: Array.from({ length: 100 }, (_, i) => i + 1), clock: () => t });
  for (let u = 1; u <= 50; u++) r.handlePacket(sacn.build({ universe: u, data: dmx({ 1: 1 }), cid: CID_A, sourceName: 'LL_Fullsize_Studio1' }), '192.168.0.21');
  // moving lights via Art-Net op 100-122 (= "101-123" op de tafel), en sACN 200 alleen aangekondigd
  for (let u = 100; u <= 122; u++) r.handlePacket(artnet.build({ universe: u, data: dmx({ 1: 128 }) }), '192.168.0.21');
  r.handlePacket(artnet.build({ universe: 5, data: dmx({}) }), '10.0.0.9'); // ander subnet
  r.handlePacket(sacn.buildDiscovery({ cid: CID_B, sourceName: 'Backup', universes: [1, 200] }), '192.168.0.22');

  const scan = r.getNetworkScan();
  const sacnData = scan.filter((x) => x.protocol === 'sacn' && x.hasData);
  assert.equal(sacnData.length, 50);
  assert.ok(sacnData.every((x) => x.selected));
  const an = scan.filter((x) => x.protocol === 'artnet');
  assert.equal(an.length, 24);
  assert.ok(an.every((x) => !x.selected));
  assert.equal(an.find((x) => x.universe === 5).inSubnet, false);
  const u200 = scan.find((x) => x.protocol === 'sacn' && x.universe === 200);
  assert.equal(u200.announcedOnly, true);
  assert.equal(u200.name, 'Backup');
  assert.equal(scan.find((x) => x.protocol === 'sacn' && x.universe === 1).announcedOnly, false);

  // Art-Net-data komt niet in een sACN-snapshot
  const snap = r.capture({ project, name: 'x' });
  assert.equal(snap.universes.length, 50);
  assertValid(snap);

  t += 16000;
  assert.equal(r.getNetworkScan().length, 0);
});

test('sACN discovery-pakket: maken en lezen', () => {
  const d = sacn.parseDiscovery(sacn.buildDiscovery({ cid: CID_A, sourceName: 'FOH', universes: [1, 2, 300] }));
  assert.deepEqual(d.universes, [1, 2, 300]);
  assert.equal(d.sourceName, 'FOH');
  assert.equal(sacn.parse(sacn.buildDiscovery({ cid: CID_A, universes: [1] })), null);
});
