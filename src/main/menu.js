'use strict';
const { Menu } = require('electron');

const isMac = process.platform === 'darwin';

/** Menubalk. Acties gaan naar de interface via `send('menu', actie)`. */
function buildMenu({ send, appName }) {
  const act = (action) => () => send('menu', action);
  const template = [
    ...(isMac ? [{
      label: appName,
      submenu: [
        { role: 'about', label: `Over ${appName}` },
        { type: 'separator' },
        { role: 'hide', label: `Verberg ${appName}` },
        { role: 'hideOthers', label: 'Verberg andere' },
        { role: 'unhide', label: 'Toon alles' },
        { type: 'separator' },
        { role: 'quit', label: `Stop ${appName}` },
      ],
    }] : []),
    {
      label: 'Bestand',
      submenu: [
        { label: 'Nieuw project…', accelerator: 'CmdOrCtrl+N', click: act('new') },
        { label: 'Project openen…', accelerator: 'CmdOrCtrl+O', click: act('open') },
        ...(isMac ? [{ role: 'recentDocuments', label: 'Recente projecten', submenu: [{ role: 'clearRecentDocuments', label: 'Wis lijst' }] }] : []),
        { type: 'separator' },
        { label: 'Project opslaan', accelerator: 'CmdOrCtrl+S', click: act('save') },
        { label: 'Project opslaan als…', accelerator: 'CmdOrCtrl+Shift+S', click: act('saveAs') },
        { type: 'separator' },
        { label: 'Snapshot exporteren als JSON…', accelerator: 'CmdOrCtrl+E', click: act('exportSnapshot') },
        { label: 'Alle snapshots exporteren als JSON…', accelerator: 'CmdOrCtrl+Shift+E', click: act('exportAll') },
        { label: 'Snapshot importeren…', click: act('importSnapshot') },
        { label: 'Toon projectmap', click: act('openFolder') },
        ...(isMac ? [] : [{ type: 'separator' }, { role: 'quit', label: 'Afsluiten' }]),
      ],
    },
    {
      label: 'Wijzig',
      submenu: [
        { role: 'undo', label: 'Herstel' },
        { role: 'redo', label: 'Opnieuw' },
        { type: 'separator' },
        { role: 'cut', label: 'Knip' },
        { role: 'copy', label: 'Kopieer' },
        { role: 'paste', label: 'Plak' },
        { role: 'selectAll', label: 'Selecteer alles' },
      ],
    },
    {
      label: 'Opname',
      submenu: [
        { label: 'Start/stop luisteren', accelerator: 'CmdOrCtrl+L', click: act('toggleListen') },
        { label: 'Snapshot maken', accelerator: 'CmdOrCtrl+Return', click: act('capture') },
      ],
    },
    {
      label: 'Beeld',
      submenu: [
        { role: 'reload', label: 'Herlaad' },
        { role: 'toggleDevTools', label: 'Ontwikkelaarstools' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Werkelijke grootte' },
        { role: 'zoomIn', label: 'Zoom in' },
        { role: 'zoomOut', label: 'Zoom uit' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Volledig scherm' },
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

module.exports = { buildMenu };
