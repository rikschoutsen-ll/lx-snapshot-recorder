'use strict';
/* global lx */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = { snapshots: [], selectedSnap: null, projects: [], current: null, listening: false, listeningId: null, testing: false, ifaces: [], maxUniverses: 128 };
let pollTimer = null;

function toast(text, isErr = false) {
  const t = $('toast');
  t.textContent = text;
  t.className = isErr ? 'err' : '';
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, isErr ? 7000 : 3500);
}

function msg(el, text, kind = '') { el.textContent = text; el.className = `msg ${kind}`; }

async function guard(fn, el) {
  try { return await fn(); } catch (err) { if (el) msg(el, err.message, 'err'); else toast(err.message, true); return undefined; }
}

// ---------- projecten ----------
async function loadProjects(selectId) {
  state.projects = await lx.listProjects();
  const ul = $('projects');
  ul.innerHTML = '';
  for (const p of state.projects) {
    const li = document.createElement('li');
    li.innerHTML = esc(p.name) + (state.listeningId === p.id ? '<span class="dot" title="Luistert"></span>' : '');
    li.title = p.name;
    if (state.current && p.id === state.current.id) li.classList.add('active');
    li.onclick = () => selectProject(p.id);
    ul.appendChild(li);
  }
  if (selectId) await selectProject(selectId);
}

async function selectProject(id) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  state.current = p;
  $('empty').hidden = true;
  $('project').hidden = false;
  $('projectName').textContent = p.name;
  renderFileStatus();
  [...$('projects').children].forEach((li, i) => li.classList.toggle('active', state.projects[i].id === id));
  $('protocol').value = p.settings.protocol;
  fillIfaces();
  $('universes').value = await lx.formatUniverses(p.settings.universes);
  updateUniverseHint(p.settings.universes.length);
  msg($('settingsMsg'), '');
  msg($('captureMsg'), '');
  renderGrid(p.settings.universes.map((u) => ({ universe: u, active: false })));
  if (!(state.listening && state.listeningId === p.id)) clearScan();
  updateListenUi();
  await loadSnapshots();
}

$('newProject').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('newProjectName').value.trim();
  if (!name) return;
  const p = await guard(() => lx.createProject(name));
  if (!p) return;
  $('newProjectName').value = '';
  await loadProjects(p.id);
};

// ---------- .lxr-projectbestand ----------
const baseName = (f) => String(f).split(/[\\/]/).pop();

function renderFileStatus() {
  const p = state.current;
  const el = $('lxrStatus');
  if (!p) return;
  if (!p.lxrPath) {
    el.textContent = 'Nog niet als .lxr opgeslagen';
    el.className = 'filestatus dirty';
    el.title = 'Bestand → Project opslaan als…';
  } else {
    const dirty = p.modifiedAt && p.lxrSavedAt && p.modifiedAt > p.lxrSavedAt;
    el.textContent = dirty ? `${baseName(p.lxrPath)} · niet opgeslagen wijzigingen` : `${baseName(p.lxrPath)} · opgeslagen`;
    el.className = `filestatus ${dirty ? 'dirty' : 'saved'}`;
    el.title = p.lxrPath;
  }
}

async function refreshCurrent() {
  if (!state.current) return;
  state.projects = await lx.listProjects();
  state.current = state.projects.find((x) => x.id === state.current.id) || state.current;
  renderFileStatus();
}

async function saveProjectFile(asNew) {
  if (!state.current) { toast('Kies eerst een project.', true); return; }
  const p = await guard(() => (asNew ? lx.saveLxrAs(state.current.id) : lx.saveLxr(state.current.id)));
  if (!p) return;
  await refreshCurrent();
  toast(`Project opgeslagen als ${baseName(p.lxrPath)}`);
}

async function openProjectFile() {
  await guard(() => lx.openLxr());
}

lx.onProjectOpened(async ({ id, added, existed, file }) => {
  await loadProjects(id);
  toast(existed
    ? `${baseName(file)} geopend: ${added} nieuwe snapshot${added === 1 ? '' : 's'} toegevoegd.`
    : `${baseName(file)} geopend.`);
});

$('saveLxr').onclick = () => saveProjectFile(false);
$('lxrStatus').onclick = (e) => {
  e.preventDefault();
  if (state.current?.lxrPath) guard(() => lx.revealLxr(state.current.id));
  else saveProjectFile(true);
};

lx.onMenu((action) => {
  switch (action) {
    case 'new': $('newProjectName').focus(); break;
    case 'open': openProjectFile(); break;
    case 'save': saveProjectFile(false); break;
    case 'saveAs': saveProjectFile(true); break;
    case 'exportSnapshot': exportSelected(); break;
    case 'exportAll': exportAll(); break;
    case 'importSnapshot': if (state.current) $('import').click(); break;
    case 'openFolder': if (state.current) $('openFolder').click(); break;
    case 'toggleListen': if (state.current) $('listen').click(); break;
    case 'capture': capture(); break;
    default: break;
  }
});

$('openFolder').onclick = () => guard(() => lx.openProjectFolder(state.current.id));

// ---------- netwerkkaarten ----------
async function loadIfaces() {
  state.ifaces = await lx.interfaces();
  if (state.current) fillIfaces();
}

function fillIfaces() {
  const sel = $('iface');
  const s = state.current.settings;
  sel.innerHTML = '<option value="">— kies een netwerkkaart —</option>';
  let found = false;
  for (const i of state.ifaces) {
    const o = document.createElement('option');
    o.value = `${i.name}|${i.address}`;
    o.textContent = i.label;
    if (i.name === s.interfaceName && i.address === s.interfaceAddress) { o.selected = true; found = true; }
    sel.appendChild(o);
  }
  if (!found && s.interfaceName) {
    const o = document.createElement('option');
    o.value = `${s.interfaceName}|${s.interfaceAddress}`;
    o.textContent = `${s.interfaceName} – ${s.interfaceAddress} (niet gevonden)`;
    o.selected = true;
    sel.appendChild(o);
  }
}

$('refreshIfaces').onclick = () => guard(async () => { await loadIfaces(); toast('Netwerkkaarten bijgewerkt.'); });

// ---------- instellingen ----------
function updateUniverseHint(n) {
  $('universeHint').textContent = `(${n} van max. ${state.maxUniverses})`;
  $('universeHint').style.color = n > state.maxUniverses ? 'var(--err)' : '';
}

async function saveSettings() {
  const [interfaceName, interfaceAddress] = ($('iface').value || '|').split('|');
  const p = await guard(() => lx.saveSettings(state.current.id, {
    protocol: $('protocol').value,
    interfaceName: interfaceName || null,
    interfaceAddress: interfaceAddress || null,
    universesText: $('universes').value,
  }), $('settingsMsg'));
  if (!p) return;
  const idx = state.projects.findIndex((x) => x.id === p.id);
  state.projects[idx] = p;
  state.current = p;
  renderFileStatus();
  updateUniverseHint(p.settings.universes.length);
  msg($('settingsMsg'), 'Opgeslagen', 'ok');
  setTimeout(() => { if ($('settingsMsg').textContent === 'Opgeslagen') msg($('settingsMsg'), ''); }, 1500);
  if (!state.listening) renderGrid(p.settings.universes.map((u) => ({ universe: u, active: false })));
  // Instellingen gewijzigd tijdens luisteren: opnieuw starten met de nieuwe keuze.
  if (state.listening && state.listeningId === p.id) await startListening();
  if (state.testing) await setTestSender(true);
}

$('protocol').onchange = saveSettings;
$('iface').onchange = saveSettings;
$('universes').onchange = saveSettings;
$('universes').oninput = () => {
  const n = $('universes').value.split(/[,\s;]+/).filter(Boolean).reduce((acc, part) => {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    return m ? acc + (m[2] ? Math.max(0, m[2] - m[1] + 1) : 1) : acc;
  }, 0);
  updateUniverseHint(n);
};

// ---------- luisteren ----------
async function startListening() {
  const r = await guard(() => lx.startListening(state.current.id), $('settingsMsg'));
  if (!r) return;
  state.listening = true;
  state.listeningId = state.current.id;
  msg($('settingsMsg'), `Luistert op ${r.iface.label}`, 'ok');
  startPolling();
  updateListenUi();
  loadProjects();
}

async function stopListening() {
  await guard(() => lx.stopListening());
  state.listening = false;
  state.listeningId = null;
  stopPolling();
  updateListenUi();
  loadProjects();
  if (state.current) renderGrid(state.current.settings.universes.map((u) => ({ universe: u, active: false })));
}

$('listen').onclick = async () => {
  if (state.listening && state.listeningId === state.current.id) await stopListening();
  else { if (state.listening) await stopListening(); await startListening(); }
};

function updateListenUi() {
  const here = state.listening && state.current && state.listeningId === state.current.id;
  $('listen').textContent = here ? 'Stop luisteren' : 'Start luisteren';
  $('listen').classList.toggle('stop', here);
  $('capture').disabled = !here;
  $('liveSummary').textContent = here ? '' : '(niet aan het luisteren)';
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(async () => {
    const s = await lx.status().catch(() => null);
    if (!s || !s.listening || !state.current || s.projectId !== state.current.id) return;
    renderGrid(s.universes);
    const on = s.universes.filter((u) => u.active).length;
    $('liveSummary').textContent = `${on} van ${s.universes.length} universes ontvangen data`;
    if (++pollCount % 4 === 1) { renderScan(s); renderLiveWarning(s); }
  }, 250);
}
function stopPolling() { clearInterval(pollTimer); pollTimer = null; clearScan(); }
let pollCount = 0;

// ---------- netwerkscan ----------
const PROTO = { sacn: 'sACN', artnet: 'Art-Net' };

/** [1,2,3,7] -> "1-3, 7" */
function ranges(list) {
  const parts = [];
  for (let i = 0; i < list.length; i++) {
    let j = i;
    while (j + 1 < list.length && list[j + 1] === list[j] + 1) j++;
    parts.push(i === j ? `${list[i]}` : `${list[i]}-${list[j]}`);
    i = j;
  }
  return parts.join(', ');
}

/** Opeenvolgende universes met hetzelfde protocol, dezelfde zender en status samenvoegen. */
function groupScan(scan) {
  const groups = [];
  for (const x of scan) {
    const key = [x.protocol, x.address, x.name, x.hasData, x.inSubnet, x.selected].join('|');
    const g = groups[groups.length - 1];
    if (g && g.key === key && x.universe === g.universes[g.universes.length - 1] + 1) g.universes.push(x.universe);
    else groups.push({ key, ...x, universes: [x.universe] });
  }
  return groups;
}

function clearScan() {
  $('scan').querySelector('tbody').innerHTML = '<tr class="none"><td colspan="5">Start luisteren om te zien wat er op het netwerk binnenkomt.</td></tr>';
  $('scanSummary').textContent = '';
  $('liveWarning').hidden = true;
  lastScanKey = '';
}
let lastScanKey = '';

function renderScan(s) {
  const groups = groupScan(s.scan);
  const key = JSON.stringify(groups.map((g) => [g.key, g.universes]));
  if (key === lastScanKey) return;
  lastScanKey = key;
  const tb = $('scan').querySelector('tbody');
  const count = (p) => s.scan.filter((x) => x.protocol === p && x.hasData).length;
  $('scanSummary').textContent = `sACN: ${count('sacn')} · Art-Net: ${count('artnet')} universes met data`;
  if (!groups.length) {
    tb.innerHTML = '<tr class="none"><td colspan="5">Nog niets gezien op deze netwerkkaart.</td></tr>';
    return;
  }
  tb.innerHTML = '';
  for (const g of groups) {
    const tr = document.createElement('tr');
    const label = ranges(g.universes);
    const artnetHint = g.protocol === 'artnet' ? `<small>op veel tafels: ${esc(ranges(g.universes.map((u) => u + 1)))}</small>` : '';
    let status;
    if (!g.inSubnet) status = '<span class="no">ander subnet, wordt genegeerd</span>';
    else if (!g.hasData) status = '<span class="mute">alleen aangekondigd, geen data</span>';
    else if (g.selected) status = '<span class="ok">✓ in je selectie</span>';
    else status = '<span class="no">niet in je selectie</span>';
    const canAdd = g.inSubnet && g.hasData && !g.selected;
    const btnText = g.protocol === s.protocol ? 'Toevoegen' : `Overschakelen naar ${PROTO[g.protocol]}`;
    tr.innerHTML = `<td>${PROTO[g.protocol]}</td><td>${esc(label)}${artnetHint}</td>
      <td>${esc(g.name || '')}${g.name ? '<br>' : ''}<span class="mute">${esc(g.address || '')}</span></td>
      <td class="st">${status}</td>
      <td class="btns">${canAdd ? `<button class="small">${esc(btnText)}</button>` : ''}</td>`;
    if (canAdd) tr.querySelector('button').onclick = () => adoptUniverses(g.protocol, g.universes, s.protocol);
    tb.appendChild(tr);
  }
}

async function adoptUniverses(protocol, universes, currentProtocol) {
  const cur = state.current.settings.universes;
  const next = protocol === currentProtocol ? [...new Set([...cur, ...universes])].sort((a, b) => a - b) : universes;
  if (next.length > state.maxUniverses) {
    toast(`Dan zou je ${next.length} universes hebben; het maximum is ${state.maxUniverses}. Haal eerst universes weg die je niet nodig hebt.`, true);
    return;
  }
  $('protocol').value = protocol;
  $('universes').value = ranges(next);
  await saveSettings();
  toast(protocol === currentProtocol
    ? `${PROTO[protocol]} ${ranges(universes)} toegevoegd aan je selectie.`
    : `Overgeschakeld naar ${PROTO[protocol]} met universes ${ranges(next)}.`);
}

function renderLiveWarning(s) {
  const box = $('liveWarning');
  const empty = s.universes.filter((u) => !u.active).map((u) => u.universe);
  const extra = groupScan(s.scan.filter((x) => x.hasData && x.inSubnet && !x.selected));
  const lines = [];
  if (empty.length && empty.length < s.universes.length) {
    lines.push(`<b>${empty.length} van de ${s.universes.length} gekozen universes ontvangen geen data</b> (${esc(ranges(empty))}). Die komen niet in de snapshot.`);
  } else if (empty.length) {
    lines.push(`<b>Geen van de gekozen ${PROTO[s.protocol]}-universes ontvangt data.</b>`);
  }
  if (extra.length) {
    const txt = extra.map((g) => `${PROTO[g.protocol]} ${ranges(g.universes)}`).join(', ');
    lines.push(`Er komt wél data binnen buiten je selectie: <b>${esc(txt)}</b>. Zie "Gezien op het netwerk" hieronder.`);
  }
  for (const w of s.warnings || []) lines.push(esc(w));
  box.innerHTML = lines.join('<br>');
  box.hidden = lines.length === 0;
}

function renderGrid(list) {
  const g = $('grid');
  if (g.children.length !== list.length) {
    g.innerHTML = '';
    for (let i = 0; i < list.length; i++) g.appendChild(document.createElement('div'));
  }
  list.forEach((u, i) => {
    const d = g.children[i];
    d.textContent = u.universe;
    const cls = u.active ? (u.sourceCount > 1 ? 'multi' : 'on') : '';
    if (d.className !== cls) d.className = cls;
    d.title = u.active
      ? `Universe ${u.universe}\nZender: ${u.sourceName}\nAantal zenders: ${u.sourceCount}\nPakketten: ${u.packets}`
      : `Universe ${u.universe}: geen data`;
  });
}

// ---------- testzender ----------
async function setTestSender(on) {
  if (on) {
    const ok = await guard(() => lx.startTestSender(state.current.id), $('settingsMsg'));
    state.testing = !!ok;
  } else {
    await guard(() => lx.stopTestSender());
    state.testing = false;
  }
  $('testSender').checked = state.testing;
}
$('testSender').onchange = (e) => setTestSender(e.target.checked);

// ---------- snapshots ----------
async function capture() {
  if (!state.current || $('capture').disabled) return;
  const name = $('snapName').value.trim() || `Snapshot ${new Date().toLocaleTimeString('nl-NL')}`;
  const r = await guard(() => lx.capture(state.current.id, { name, note: $('snapNote').value.trim() }), $('captureMsg'));
  if (!r) return;
  if (r.missing) {
    msg($('captureMsg'), `Opgeslagen met ${r.universeCount} universes. Let op: ${r.missing} gekozen universes hadden geen data en staan NIET in de snapshot (${r.missingText}).`, 'warn');
    toast(`Snapshot mist ${r.missing} universes: ${r.missingText}`, true);
  } else {
    msg($('captureMsg'), `Opgeslagen: alle ${r.universeCount} universes.`, 'ok');
  }
  $('snapName').value = '';
  $('snapNote').value = '';
  await refreshCurrent();
  await loadSnapshots();
}
$('capture').onclick = capture;
$('snapName').onkeydown = (e) => { if (e.key === 'Enter') capture(); };
$('snapNote').onkeydown = (e) => { if (e.key === 'Enter') capture(); };

$('exportAll').onclick = () => exportAll();
$('import').onclick = async () => {
  const f = await guard(() => lx.importSnapshot(state.current.id));
  if (f) { toast('Snapshot geïmporteerd.'); await refreshCurrent(); await loadSnapshots(); }
};

async function exportSnapshotFile(file) {
  const out = await guard(() => lx.exportSnapshot(file));
  if (out) toast(`Geëxporteerd naar ${out}`);
}

/** Bestand → Snapshot exporteren: de geselecteerde snapshot, of anders de nieuwste. */
function exportSelected() {
  if (!state.current) { toast('Kies eerst een project.', true); return; }
  const s = state.snapshots.find((x) => x.file === state.selectedSnap) || state.snapshots[0];
  if (!s) { toast('Dit project heeft nog geen snapshots.', true); return; }
  exportSnapshotFile(s.file);
}

async function exportAll() {
  if (!state.current) { toast('Kies eerst een project.', true); return; }
  const r = await guard(() => lx.exportAllSnapshots(state.current.id));
  if (r) toast(`${r.count} snapshots geëxporteerd naar ${r.dir}`);
}

function selectSnap(file) {
  state.selectedSnap = file;
  for (const tr of $('snapshots').querySelectorAll('tbody tr')) tr.classList.toggle('sel', tr.dataset.file === file);
}

async function loadSnapshots() {
  const list = await guard(() => lx.snapshots(state.current.id)) || [];
  state.snapshots = list;
  if (!list.some((x) => x.file === state.selectedSnap)) state.selectedSnap = list[0]?.file || null;
  const tb = $('snapshots').querySelector('tbody');
  if (!list.length) { tb.innerHTML = '<tr class="none"><td colspan="5">Nog geen snapshots in dit project.</td></tr>'; return; }
  tb.innerHTML = '';
  for (const s of list) {
    const tr = document.createElement('tr');
    const when = new Date(s.capturedAt).toLocaleString('nl-NL');
    tr.innerHTML = `<td>${esc(s.name)}${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}</td>
      <td>${esc(when)}</td><td>${s.protocol === 'sacn' ? 'sACN' : 'Art-Net'}</td><td>${s.universeCount}</td>
      <td class="btns"><button class="small" data-a="export">Exporteren…</button><button class="small ghost" data-a="reveal">Toon in map</button></td>`;
    tr.dataset.file = s.file;
    tr.classList.toggle('sel', s.file === state.selectedSnap);
    tr.onclick = () => selectSnap(s.file);
    tr.ondblclick = () => exportSnapshotFile(s.file);
    tr.querySelector('[data-a=export]').onclick = (e) => { e.stopPropagation(); selectSnap(s.file); exportSnapshotFile(s.file); };
    tr.querySelector('[data-a=reveal]').onclick = (e) => e.stopPropagation() || guard(() => lx.revealSnapshot(s.file));
    tb.appendChild(tr);
  }
}

// ---------- start ----------
lx.onError((m) => toast(m, true));
(async () => {
  const info = await lx.appInfo();
  state.maxUniverses = info.maxUniverses;
  $('appInfo').textContent = `v${info.version} · projecten in ${info.root}`;
  await loadIfaces();
  await loadProjects();
  if (state.projects[0]) await selectProject(state.projects[0].id);
})();
