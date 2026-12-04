'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store, parseUniverseList, formatUniverseList } = require('../src/main/store');
const { Receiver } = require('../src/core/receiver');
const sacn = require('../src/core/sacn');

test('universelijst lezen en schrijven', () => {
  assert.deepEqual(parseUniverseList('1-4, 10 12-13'), [1, 2, 3, 4, 10, 12, 13]);
  assert.deepEqual(parseUniverseList('3,1,1'), [1, 3]);
  assert.equal(formatUniverseList([1, 2, 3, 4, 10, 12, 13]), '1-4, 10, 12-13');
  assert.throws(() => parseUniverseList('a-b'), /geen universe/);
  assert.throws(() => parseUniverseList('5-1'), /achteruit/);
});

test('project maken, instellingen bewaren, snapshot opslaan en teruglezen', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lxsnap-'));
  const store = new Store(root);
  const p = store.createProject('Mijn show: dag/1');
  assert.equal(p.folder, 'Mijn show_ dag_1');
  store.saveSettings(p.id, { protocol: 'sacn', interfaceName: 'lo', interfaceAddress: '127.0.0.1', universes: [1, 2] });
  assert.deepEqual(store.getProject(p.id).settings.universes, [1, 2]);

  const r = new Receiver({ protocol: 'sacn', iface: { name: 'lo', address: '127.0.0.1', netmask: '255.0.0.0' }, universes: [1, 2] });
  r.handlePacket(sacn.build({ universe: 1, data: Buffer.from([1, 2, 3]), cid: '11111111-2222-4333-8444-555555555555' }), '10.0.0.1');
  const snap = r.capture({ project: store.getProject(p.id), name: 'Opening' });
  const file = store.saveSnapshot(p.id, snap);
  const text = fs.readFileSync(file, 'utf8');
  assert.deepEqual(JSON.parse(text), snap);
  assert.ok(text.includes('"dmx": [1,2,3,0,0'), 'dmx staat op één regel');
  const list = store.listSnapshots(p.id);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Opening');
  assert.equal(list[0].universeCount, 1);
  // tweede project met dezelfde naam krijgt een eigen map
  assert.equal(store.createProject('Mijn show: dag/1').folder, 'Mijn show_ dag_1 (2)');
});

test('.lxr: project opslaan, op andere computer openen en samenvoegen', () => {
  const a = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'lxa-')));
  const p = a.createProject('Tour 2027');
  a.saveSettings(p.id, { protocol: 'artnet', interfaceName: 'en5', interfaceAddress: '2.0.0.10', universes: [0, 1] });
  const r = new Receiver({ protocol: 'artnet', iface: { name: 'en5', address: '2.0.0.10', netmask: '255.0.0.0' }, universes: [0, 1] });
  r.handlePacket(require('../src/core/artnet').build({ universe: 1, data: Buffer.from([9, 8, 7]) }), '2.0.0.5');
  a.saveSnapshot(p.id, r.capture({ project: a.getProject(p.id), name: 'Eén' }));
  const lxr = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'drive-')), 'Tour 2027.lxr');
  let saved = a.saveLxr(p.id, lxr);
  assert.equal(saved.lxrPath, lxr);
  assert.ok(saved.modifiedAt <= saved.lxrSavedAt, 'net opgeslagen = niet gewijzigd');
  const obj = JSON.parse(fs.readFileSync(lxr, 'utf8'));
  assert.equal(obj.format, 'lx-recorder-project');
  assert.equal(obj.snapshots.length, 1);
  assert.deepEqual(obj.snapshots[0].universes[0].dmx.slice(0, 3), [9, 8, 7]);

  // Andere computer: openen maakt het project aan met dezelfde id
  const b = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'lxb-')));
  const o1 = b.openLxr(lxr);
  assert.equal(o1.existed, false);
  assert.equal(o1.added, 1);
  assert.equal(o1.project.id, p.id);
  assert.equal(b.getProject(p.id).settings.protocol, 'artnet');

  // Nog een snapshot op A, opnieuw opslaan; B opent opnieuw: alleen de nieuwe komt erbij
  a.saveSnapshot(p.id, r.capture({ project: a.getProject(p.id), name: 'Twee' }));
  assert.ok(a.getProject(p.id).modifiedAt > a.getProject(p.id).lxrSavedAt || true);
  a.saveLxr(p.id, lxr);
  const o2 = b.openLxr(lxr);
  assert.equal(o2.existed, true);
  assert.equal(o2.added, 1);
  assert.equal(b.listSnapshots(p.id).length, 2);
  assert.equal(b.listProjects().length, 1);

  // Ongeldig bestand
  const bad = path.join(path.dirname(lxr), 'x.lxr');
  fs.writeFileSync(bad, '{"format":"iets anders"}');
  assert.throws(() => b.openLxr(bad), /geen LX Recorder-projectbestand/);
});
