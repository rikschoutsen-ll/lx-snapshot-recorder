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
