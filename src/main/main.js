'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { listInterfaces } = require('../core/interfaces');
const { Receiver, MAX_UNIVERSES } = require('../core/receiver');
const { TestSender } = require('../core/testsender');
const { Store, parseUniverseList, formatUniverseList, SNAP_EXT } = require('./store');

let win;
let store;
let receiver = null;
let receiverProjectId = null;
let sender = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'LX Snapshot Recorder',
    backgroundColor: '#15171c',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.removeMenu?.();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

async function stopReceiver() {
  if (receiver) await receiver.stop();
  receiver = null;
  receiverProjectId = null;
}

async function stopSender() {
  if (sender) await sender.stop();
  sender = null;
}

function findIface(name, address) {
  const all = listInterfaces();
  return all.find((i) => i.name === name && i.address === address) || all.find((i) => i.name === name) || null;
}

const handlers = {
  'app:info': () => ({ version: app.getVersion(), root: store.root, maxUniverses: MAX_UNIVERSES }),
  'net:interfaces': () => listInterfaces(),

  'project:list': () => store.listProjects(),
  'project:create': (_e, name) => store.createProject(name),
  'project:snapshots': (_e, id) => store.listSnapshots(id),
  'project:openFolder': (_e, id) => shell.openPath(store.projectDir(id)),
  'project:saveSettings': (_e, id, { protocol, interfaceName, interfaceAddress, universesText }) => {
    const universes = parseUniverseList(universesText);
    if (universes.length > MAX_UNIVERSES) throw new Error(`Je koos ${universes.length} universes; het maximum is ${MAX_UNIVERSES}.`);
    return store.saveSettings(id, { protocol, interfaceName, interfaceAddress, universes });
  },

  'rx:start': async (_e, id) => {
    await stopReceiver();
    const p = store.getProject(id);
    const s = p.settings;
    const iface = findIface(s.interfaceName, s.interfaceAddress);
    if (!iface) throw new Error('De gekozen netwerkkaart is niet (meer) beschikbaar. Kies er een in de instellingen.');
    receiver = new Receiver({ protocol: s.protocol, iface, universes: s.universes });
    receiver.on('error', (err) => win?.webContents.send('rx:error', err.message));
    try {
      await receiver.start();
    } catch (err) {
      receiver = null;
      const port = s.protocol === 'sacn' ? 5568 : 6454;
      throw new Error(`Kan niet luisteren op poort ${port}: ${err.message}. Draait er nog een ander programma dat deze poort gebruikt?`);
    }
    receiverProjectId = id;
    return { listening: true, iface };
  },
  'rx:stop': async () => { await stopReceiver(); return { listening: false }; },
  'rx:status': () => (receiver ? { listening: true, projectId: receiverProjectId, universes: receiver.getStatus() } : { listening: false }),

  'snap:capture': (_e, id, { name, note }) => {
    if (!receiver || receiverProjectId !== id) throw new Error('Start eerst het luisteren voor dit project.');
    const p = store.getProject(id);
    const snap = receiver.capture({ project: p, name: name || 'Snapshot', note, appVersion: app.getVersion() });
    if (snap.universes.length === 0) throw new Error('Er komt op dit moment geen data binnen op de gekozen universes. Er is niets opgeslagen.');
    const file = store.saveSnapshot(id, snap);
    return { file, universeCount: snap.universes.length, missing: snap.capture.requestedUniverses.length - snap.universes.length };
  },
  'snap:export': async (_e, file) => {
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Snapshot exporteren',
      defaultPath: path.basename(file),
      filters: [{ name: 'LX Snapshot (JSON)', extensions: ['json'] }],
    });
    if (canceled || !filePath) return null;
    const out = filePath.endsWith('.json') ? filePath : filePath + SNAP_EXT;
    fs.copyFileSync(file, out);
    return out;
  },
  'snap:reveal': (_e, file) => shell.showItemInFolder(file),
  'snap:import': async (_e, id) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'Snapshot importeren', properties: ['openFile'], filters: [{ name: 'LX Snapshot (JSON)', extensions: ['json'] }],
    });
    if (canceled || !filePaths[0]) return null;
    const snap = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
    if (snap.format !== 'lx-snapshot') throw new Error('Dit is geen LX Snapshot-bestand.');
    return store.saveSnapshot(id, snap);
  },

  'test:start': async (_e, id) => {
    await stopSender();
    const p = store.getProject(id);
    const iface = findIface(p.settings.interfaceName, p.settings.interfaceAddress);
    if (!iface) throw new Error('Kies eerst een netwerkkaart.');
    sender = new TestSender({ protocol: p.settings.protocol, iface, universes: p.settings.universes, priority: 50 });
    await sender.start();
    return true;
  },
  'test:stop': async () => { await stopSender(); return false; },

  'util:formatUniverses': (_e, list) => formatUniverseList(list),
};

for (const [ch, fn] of Object.entries(handlers)) {
  ipcMain.handle(ch, async (...args) => {
    try {
      return { ok: true, value: await fn(...args) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

app.whenReady().then(() => {
  store = new Store(path.join(app.getPath('documents'), 'LX Snapshots'));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', async () => {
  await stopSender();
  await stopReceiver();
  app.quit();
});

