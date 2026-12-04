'use strict';
const { contextBridge, ipcRenderer } = require('electron');

async function call(channel, ...args) {
  const res = await ipcRenderer.invoke(channel, ...args);
  if (!res.ok) throw new Error(res.error);
  return res.value;
}

contextBridge.exposeInMainWorld('lx', {
  appInfo: () => call('app:info'),
  interfaces: () => call('net:interfaces'),
  listProjects: () => call('project:list'),
  createProject: (name) => call('project:create', name),
  snapshots: (id) => call('project:snapshots', id),
  openProjectFolder: (id) => call('project:openFolder', id),
  saveSettings: (id, s) => call('project:saveSettings', id, s),
  startListening: (id) => call('rx:start', id),
  stopListening: () => call('rx:stop'),
  status: () => call('rx:status'),
  capture: (id, meta) => call('snap:capture', id, meta),
  exportSnapshot: (file) => call('snap:export', file),
  revealSnapshot: (file) => call('snap:reveal', file),
  importSnapshot: (id) => call('snap:import', id),
  startTestSender: (id) => call('test:start', id),
  stopTestSender: () => call('test:stop'),
  formatUniverses: (list) => call('util:formatUniverses', list),
  onError: (fn) => ipcRenderer.on('rx:error', (_e, msg) => fn(msg)),
});
