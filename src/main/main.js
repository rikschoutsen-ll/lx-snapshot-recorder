'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const { listInterfaces } = require('../core/interfaces');
const { Receiver, MAX_UNIVERSES } = require('../core/receiver');
const { TestSender } = require('../core/testsender');
const { Store, parseUniverseList, formatUniverseList, SNAP_EXT, LXR_EXT } = require('./store');
const { buildMenu } = require('./menu');

let win;
let store;
let receiver = null;
let receiverProjectId = null;
let sender = null;
let pendingOpen = []; // .lxr-bestanden die geopend werden voordat het venster klaar was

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

function send(channel, ...args) { win?.webContents.send(channel, ...args); }

async function saveLxrAs(id) {
  const p = store.getProject(id);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Project opslaan als',
    defaultPath: p.lxrPath || path.join(app.getPath('documents'), `${p.name}${LXR_EXT}`),
    filters: [{ name: 'LX Recorder-project', extensions: ['lxr'] }],
  });
  if (canceled || !filePath) return null;
  const file = filePath.toLowerCase().endsWith(LXR_EXT) ? filePath : filePath + LXR_EXT;
  return store.saveLxr(id, file);
}

async function saveLxr(id) {
  const p = store.getProject(id);
  if (!p.lxrPath || !fs.existsSync(path.dirname(p.lxrPath))) return saveLxrAs(id);
  return store.saveLxr(id, p.lxrPath);
}

function openLxrFile(file) {
  if (!win || !store) { pendingOpen.push(file); return null; }
  try {
    const r = store.openLxr(file);
    app.addRecentDocument(file);
    send('project:opened', { id: r.project.id, added: r.added, existed: r.existed, file });
    return r;
  } catch (err) {
    send('rx:error', err.message);
    return null;
  }
}

async function openLxrDialog() {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Project openen', properties: ['openFile'], filters: [{ name: 'LX Recorder-project', extensions: ['lxr'] }],
  });
  if (canceled || !filePaths[0]) return null;
  return openLxrFile(filePaths[0]);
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
  'rx:status': () => (receiver
    ? { listening: true, projectId: receiverProjectId, protocol: receiver.protocol, universes: receiver.getStatus(), scan: receiver.getNetworkScan(), warnings: receiver.warnings }
    : { listening: false }),

  'snap:capture': (_e, id, { name, note }) => {
    if (!receiver || receiverProjectId !== id) throw new Error('Start eerst het luisteren voor dit project.');
    const p = store.getProject(id);
    const snap = receiver.capture({ project: p, name: name || 'Snapshot', note, appVersion: app.getVersion() });
    if (snap.universes.length === 0) throw new Error('Er komt op dit moment geen data binnen op de gekozen universes. Er is niets opgeslagen.');
    const file = store.saveSnapshot(id, snap);
    const got = new Set(snap.universes.map((u) => u.universe));
    const missingList = snap.capture.requestedUniverses.filter((u) => !got.has(u));
    return { file, universeCount: snap.universes.length, missing: missingList.length, missingText: formatUniverseList(missingList) };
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
  'snap:exportAll': async (_e, id) => {
    const p = store.getProject(id);
    const list = store.listSnapshots(id);
    if (!list.length) throw new Error('Dit project heeft nog geen snapshots.');
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: `Alle ${list.length} snapshots van "${p.name}" exporteren naar map`,
      buttonLabel: 'Exporteer hierheen',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths[0]) return null;
    for (const s of list) fs.copyFileSync(s.file, path.join(filePaths[0], path.basename(s.file)));
    return { dir: filePaths[0], count: list.length };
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

  'lxr:save': async (_e, id) => { const p = await saveLxr(id); if (p) app.addRecentDocument(p.lxrPath); return p; },
  'lxr:saveAs': async (_e, id) => { const p = await saveLxrAs(id); if (p) app.addRecentDocument(p.lxrPath); return p; },
  'lxr:open': () => openLxrDialog(),
  'lxr:reveal': (_e, id) => { const p = store.getProject(id); if (p.lxrPath) shell.showItemInFolder(p.lxrPath); },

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

// .lxr openen door erop te dubbelklikken
const argFiles = (argv) => argv.slice(1).filter((a) => a.toLowerCase().endsWith(LXR_EXT) && fs.existsSync(a));
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    argFiles(argv).forEach(openLxrFile);
  });
}
app.on('open-file', (e, file) => { e.preventDefault(); openLxrFile(file); }); // macOS
pendingOpen.push(...argFiles(process.argv));

app.whenReady().then(() => {
  store = new Store(path.join(app.getPath('documents'), 'LX Snapshots'));
  Menu.setApplicationMenu(buildMenu({ send, appName: app.name }));
  createWindow();
  win.webContents.once('did-finish-load', () => {
    const files = pendingOpen;
    pendingOpen = [];
    setTimeout(() => files.forEach(openLxrFile), 300);
  });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', async () => {
  await stopSender();
  await stopReceiver();
  app.quit();
});

