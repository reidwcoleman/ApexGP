import { sleep, WrongChipError, parseHex } from './flash/link.js';
import { uploadWeb, ispWeb, usbKey } from './upload.js';
import { Monitor } from './monitor.js';
import { Plotter } from './plotter.js';
import { registerArduino } from './arduino-lang.js';
import { registerNavigation } from './navigate.js';
import { updateModule, FW_BOARDS } from './fwupdate.js';
import { AvrDebugger } from './debugger.js';
import { identifyAvr } from './flash/identify.js';
import { LocalLibs } from './locallibs.js';
import { buildMenuBar, popupMenu, closeMenus, keyLabel } from './menus.js';
import * as F from './files.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hasWebSerial = 'serial' in navigator;
const CONFIG = window.SOLDER_CONFIG || {};
let lastBuild = null; // { key, result } of the last good compile
let busy = false;

// ================= storage =================
const KEY = 'solder.v1';
const BARE = 'void setup() {\n  // put your setup code here, to run once:\n\n}\n\nvoid loop() {\n  // put your main code here, to run repeatedly:\n\n}\n';
const DEFAULT_PREFS = { font: 14, theme: 'light', verboseCompile: false, verboseUpload: false, warnings: 'default', verify: true, autosave: true, quick: true, minimap: false };
const store = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
store.sketches ||= []; store.recent ||= []; store.baud ||= 9600; store.eol ??= '\\n';
store.prefs = { ...DEFAULT_PREFS, ...(store.prefs || {}) };
store.panelH ||= 230; store.sideW ||= 300;
if (!('panel' in store)) store.panel = null;
let saveTimer;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { toast('This browser is out of space for sketches. Download and delete some.', { kind: 'error' }); } };
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 150); };
const saveNow = () => { clearTimeout(saveTimer); persist(); };
addEventListener('pagehide', saveNow);
const uid = () => Math.random().toString(36).slice(2, 10);
const cleanName = (s) => s.trim().replace(/\.(ino|pde)$/i, '').replace(/[^A-Za-z0-9_\-]/g, '_').replace(/^[^A-Za-z0-9]/, 'sketch_$&').slice(0, 63) || 'sketch';
function uniqueName(base) {
  const names = new Set(store.sketches.map((s) => s.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base}_${i}`)) return `${base}_${i}`;
}
function freshName() {
  const d = new Date();
  const base = `sketch_${d.toLocaleString('en', { month: 'short' }).toLowerCase()}${d.getDate()}`;
  for (const ch of 'abcdefghijklmnopqrstuvwxyz') if (!store.sketches.some((s) => s.name === base + ch)) return base + ch;
  return uniqueName(base);
}
function addSketch(name, files, extra = {}) {
  const s = { id: uid(), name, files: files || [{ name: `${name}.ino`, content: BARE }], active: 0, updated: Date.now(), ...extra };
  store.sketches.unshift(s); save();
  return s;
}
const cur = () => store.sketches.find((s) => s.id === store.current);
if (!store.sketches.length) store.current = addSketch(freshName()).id;
if (!cur()) store.current = store.sketches[0].id;
if (!store.fqbn) { store.fqbn = 'arduino:avr:uno'; store.boardName = 'Arduino UNO'; save(); } // until a board says otherwise

// ================= api =================
let apiBase = CONFIG.list ? null : '';
let remote = !!CONFIG.list, finding = null;
const timed = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
async function findApi() {
  if (apiBase !== null) return apiBase;
  finding ||= (async () => {
    try {
      const d = await (await timed(fetch(`${CONFIG.list}?v=${Math.floor(Date.now() / 20000)}`, { cache: 'no-store' }), 6000)).json();
      const list = (Array.isArray(d.feeds) ? d.feeds : []).filter((u) => typeof u === 'string' && /^wss:\/\/[a-z0-9.-]+\/feed\/$/.test(u)).map((u) => u.replace(/^wss/, 'https').replace(/feed\/$/, 'arduino'));
      const ok = await Promise.all(list.map((b) => timed(fetch(`${b}/api/health`, { cache: 'no-store' }), 6000).then((r) => r.ok).catch(() => false)));
      const pick = list.find((_, i) => ok[i]);
      if (!pick) throw new Error('The Solder server isn’t reachable right now. The UNO, Nano, Mega, Leonardo and Micro don’t need it; this does.');
      apiBase = pick;
      return pick;
    } finally { finding = null; }
  })();
  return finding;
}
async function api(path, body) {
  const here = CONFIG.list && localApi(path, body);
  if (here) return here;
  const base = await findApi();
  let r;
  try { r = await fetch(base + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); }
  catch { if (CONFIG.list) apiBase = null; throw new Error('Can’t reach the Solder server. Check your connection and try again.'); }
  if (CONFIG.list && r.status >= 500 && r.status !== 503) apiBase = null;
  const j = await r.json().catch(() => ({ error: `Server error ${r.status}` }));
  if (!r.ok) throw new Error(j.error || `Server error ${r.status}`);
  return j;
}

// ================= compiler in the browser =================
// UNO, Nano, Mega, Leonardo and Micro sketches build right here (avrcc.js, in a worker): no
// server needed. Other boards, and libraries that aren't packed, go to the Solder server.
const LOCAL_BOARD = /^arduino:avr:(uno|nano(:cpu=atmega328(old)?)?|mega(:cpu=atmega2560)?|leonardo|micro)$/;
let ccWorker = null, ccSeq = 0;
const ccWaiting = new Map();
function ccCall(what, args) {
  if (!ccWorker) {
    ccWorker = new Worker(new URL('./cc-worker.js', import.meta.url));
    ccWorker.onmessage = ({ data }) => { if (data.progress) { status(data.progress); return; } const w = ccWaiting.get(data.id); ccWaiting.delete(data.id); if (w) data.error ? w.no(new Error(data.error)) : w.ok(data.result); };
    ccWorker.onerror = (e) => { e.preventDefault?.(); for (const w of ccWaiting.values()) w.no(new Error(e.message || 'The compiler couldn’t start in this browser.')); ccWaiting.clear(); ccWorker = null; };
  }
  const id = ++ccSeq;
  return new Promise((ok, no) => { ccWaiting.set(id, { ok, no }); ccWorker.postMessage({ id, what, args }); });
}
// Boards, their options and USB ids as they were when the page was built, for when no server answers.
let offlineData = null;
const offline = () => (offlineData ||= fetch(new URL('../avr/offline.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`offline data: ${r.status}`); return r.json(); }).catch((e) => { offlineData = null; throw e; }));
/** Compile: in the browser when it can (hosted pages first, this computer's server first when there is one). */
async function build(body) {
  if (!LOCAL_BOARD.test(body.fqbn) || target?.kind === 'server') return api('/api/compile', body);
  if (!CONFIG.list) { try { return await api('/api/compile', body); } catch { /* server not running: build here */ } }
  const r = await ccCall('build', body);
  if (!r.unsupported) return r;
  if (!r.missing) return api('/api/compile', body); // a library only the desktop tools can build
  // A library that isn't installed: gcc's own message, and what to do about it
  const f = await ccCall('build', { ...body, force: true });
  if (f.ok || f.unsupported) return f.ok ? f : Promise.reject(new Error(`This sketch ${f.unsupported}.`));
  const h = r.missing[0], lib = await localLibs.forHeader(h).catch(() => null);
  return { ...f, missing: { header: h, lib, by: r.library } };
}

// ================= what a hosted page does by itself =================
// For UNO-class boards nothing here needs the Solder server: same paths, answered in the page.
const packed = (p) => fetch(new URL(`../avr/${p}`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`Couldn’t load ${p} (${r.status}). Check your connection and try again.`); return r.json(); });
const localLibs = new LocalLibs(packed);
const isLocal = () => !!CONFIG.list && LOCAL_BOARD.test(store.fqbn || '');
const kept = new Map();
const keep = (p) => { if (!kept.has(p)) kept.set(p, packed(p).catch((e) => { kept.delete(p); throw e; })); return kept.get(p); };
const localJobs = new Map();
function localJob(label, work) {
  const job = { id: `here${localJobs.size + 1}`, label, status: 'running', log: [] };
  localJobs.set(job.id, job);
  work((l) => job.log.push(l)).then(() => { job.status = 'done'; }, (e) => { job.log.push(e.message); job.error = e.message; job.status = 'failed'; });
  return job;
}
let formatter = null;
async function formatHere({ code, file }) {
  formatter ||= (async () => {
    const at = new URL('../vendor/clang-format/', import.meta.url), m = await import(new URL('clang-format-web.js', at).href);
    const [style] = await Promise.all([fetch(new URL('arduino.clang-format', at)).then((r) => r.text()), m.default()]);
    return (c, f) => m.format(c, f, style);
  })().catch((e) => { formatter = null; throw new Error(`Auto Format couldn’t load: ${e.message}`); });
  return { code: (await formatter)(code, /\.(h|hpp)$/.test(file || '') ? 'sketch.h' : 'sketch.cpp') };
}
/** Answers an api call in the page, or returns null for the server to answer. */
function localApi(path, body) {
  const u = new URL(path, 'http://x'), q = Object.fromEntries(u.searchParams);
  if (u.pathname === '/api/format') return formatHere(body);
  if (u.pathname === '/api/job' && localJobs.has(q.id)) return Promise.resolve(localJobs.get(q.id));
  if (u.pathname === '/api/example' && /^mine:/.test(q.ref)) return localLibs.example(q.ref);
  if (!isLocal()) return null;
  switch (u.pathname) {
    case '/api/isp': return LOCAL_BOARD.test(q.fqbn) ? keep('isp.json').then((d) => d[q.fqbn] || Promise.reject(new Error('Unknown board.'))) : null;
    case '/api/examples': return Promise.all([keep('examples.json'), localLibs.examples()]).then(([d, mine]) => {
      const over = new Set(mine.map((e) => e.path[1]));
      return { builtin: d.builtin, libs: [...d.libs.filter((e) => !over.has(e.path[1])), ...mine].sort((a, b) => a.path.join().localeCompare(b.path.join())) };
    });
    case '/api/example': return keep('examples.json').then((d) => [...d.builtin, ...d.libs].find((e) => e.ref === q.ref) || Promise.reject(new Error('Unknown example.')));
    case '/api/libs/installed': return localLibs.installed().then((libs) => ({ libs }));
    case '/api/libs/search': return localLibs.search(q).then((libs) => ({ libs }));
    case '/api/libs/install': return Promise.resolve(localJob(`Installing ${body.name}`, (log) => localLibs.install(body.name, body.version, log)));
    case '/api/libs/uninstall': return Promise.resolve(localJob(`Removing ${body.name}`, () => localLibs.uninstall(body.name)));
    case '/api/libs/zip': return Promise.resolve(localJob(`Installing ${body.name}`, (log) => localLibs.addZip(`${body.name}.zip`, Uint8Array.from(atob(body.data), (c) => c.charCodeAt(0)).buffer, log)));
    default: return null;
  }
}
// Libraries changed (here or in another tab): build again, and list them again.
try { new BroadcastChannel('solder-libraries').onmessage = () => { if (!isLocal()) return; lastBuild = null; examplesCache = null; refreshInstalledLibs(); }; } catch {}

// ================= notifications =================
const history = [];
function toast(msg, { kind = '', actions = [], timeout } = {}) {
  history.unshift({ msg, kind, at: Date.now() }); history.length = Math.min(history.length, 30);
  const box = $('#toasts');
  const t = document.createElement('div'); t.className = `toast ${kind}`;
  t.innerHTML = '<div class="t-msg"><div class="t-text"></div><div class="t-act"></div></div><span class="x" title="Close">✕</span>';
  $('.t-text', t).textContent = msg;
  if (!actions.length) $('.t-act', t).remove();
  for (const a of actions) {
    const b = document.createElement('button'); b.className = a.primary ? 'btn-primary' : 'btn-secondary'; b.textContent = a.label;
    b.onclick = () => { t.remove(); a.run(); }; $('.t-act', t).append(b);
  }
  $('.x', t).onclick = () => t.remove();
  box.append(t);
  while (box.children.length > 4) box.firstChild.remove();
  const ms = timeout ?? (kind === 'error' ? 12000 : actions.length ? 10000 : 4000);
  if (ms) setTimeout(() => t.remove(), ms);
  return t;
}
const status = (m) => ($('#statusMsg').textContent = m);
$('#notifBtn').onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  popupMenu(r.left - 320, r.top - 10, history.length ? history.slice(0, 12).map((h) => ({ label: `${new Date(h.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}  ${h.msg.slice(0, 80)}`, run: () => {} })) : [{ header: 'No notifications' }]);
};
function ask(title, value = '', hint = '') {
  const d = $('#askDlg');
  $('#askTitle').textContent = title; $('#askInput').value = value; $('#askHint').textContent = hint;
  d.returnValue = ''; d.showModal(); $('#askInput').select();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'ok' ? $('#askInput').value.trim() : null), { once: true }));
}
function message(title, html, buttons = [{ label: 'OK', value: 'ok', primary: true }]) {
  const d = $('#msgDlg');
  $('#msgTitle').textContent = title; $('#msgBody').innerHTML = html;
  const foot = $('#msgFoot'); foot.innerHTML = '';
  for (const b of buttons) { const el = document.createElement('button'); el.className = b.primary ? 'btn-primary' : 'btn-secondary'; el.value = b.value; el.textContent = b.label; foot.append(el); }
  d.returnValue = ''; d.showModal();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue), { once: true }));
}
document.addEventListener('click', (e) => { const c = e.target.closest('[data-close]'); if (c) c.closest('dialog').close(); });

// ================= output =================
const out = $('#output');
function print(text, cls = '') {
  const span = document.createElement('span'); if (cls) span.className = cls;
  span.textContent = text.endsWith('\n') ? text : `${text}\n`;
  out.append(span);
  if (out.childNodes.length > 4000) out.firstChild.remove();
  out.scrollTop = out.scrollHeight;
}
const clearOutput = () => { out.textContent = ''; };
$('#clearOutput').onclick = clearOutput;
function showTab(name) {
  $$('.ptab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $(`.ptab[data-tab=${name}]`).classList.add('shown');
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `${name}View`));
  $$('.panel-actions').forEach((a) => a.classList.toggle('active', a.dataset.for === name));
  $('#monitorBtn').classList.toggle('active', name === 'monitor');
  $('#plotterBtn').classList.toggle('active', name === 'plotter');
  if (name === 'plotter') plotter.dirty = true;
}
$$('.ptab').forEach((b) => (b.onclick = (e) => {
  const x = e.target.closest('[data-close-tab]');
  if (x) { closeTab(x.dataset.closeTab); return; }
  showTab(b.dataset.tab);
}));
function closeTab(name) {
  $(`.ptab[data-tab=${name}]`).classList.remove('shown');
  const other = name === 'monitor' ? 'plotter' : 'monitor';
  const otherShown = $(`.ptab[data-tab=${other}]`).classList.contains('shown');
  if (!otherShown && monitor.open) monitor.stop();
  showTab(otherShown ? other : 'output');
  if (!otherShown) $(`.ptab[data-tab=output]`).click();
}
const setBar = (f) => { $('#progress').hidden = f == null; $('#progressBar').style.width = `${Math.round((f || 0) * 100)}%`; };

// ================= editor =================
await new Promise((res) => {
  window.require.config({ paths: { vs: new URL('vendor/monaco/vs', location.href).href.replace(/\/$/, '') } });
  window.require(['vs/editor/editor.main'], () => res());
});
const monaco = window.monaco;
registerArduino(monaco);
const editor = monaco.editor.create($('#editor'), {
  theme: store.prefs.theme === 'dark' ? 'arduino-dark' : 'arduino-light',
  fontFamily: '"Roboto Mono", "SF Mono", Menlo, Consolas, monospace', fontSize: store.prefs.font,
  minimap: { enabled: store.prefs.minimap }, automaticLayout: true, tabSize: 2, insertSpaces: true, scrollBeyondLastLine: false,
  padding: { top: 6 }, renderLineHighlight: 'all', fixedOverflowWidgets: true, quickSuggestions: store.prefs.quick,
  bracketPairColorization: { enabled: false }, matchBrackets: 'always', occurrencesHighlight: 'off', wordBasedSuggestions: 'off',
  lineNumbersMinChars: 4, glyphMargin: true, folding: true, smoothScrolling: true, mouseWheelZoom: true,
});
editor.onDidChangeCursorPosition((e) => ($('#cursorPos').textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`));
const models = new Map();
const langOf = (f) => (/\.(md|txt)$/i.test(f) ? 'plaintext' : 'arduino');
let sbTimer;
const scheduleSidebar = () => { clearTimeout(sbTimer); sbTimer = setTimeout(renderSketches, 600); };
function modelFor(s, file) {
  const k = `${s.id}/${file.name}`;
  let m = models.get(k);
  if (!m) {
    m = monaco.editor.createModel(file.content, langOf(file.name));
    m.onDidChangeContent(() => {
      file.content = m.getValue(); s.updated = Date.now();
      if (s.disk && !file.dirty) { file.dirty = true; renderTabs(); }
      save(); scheduleSidebar();
      monaco.editor.setModelMarkers(m, 'gcc', []);
    });
    models.set(k, m);
  }
  return m;
}
function dropModels(s) { for (const f of s.files) { models.get(`${s.id}/${f.name}`)?.dispose(); models.delete(`${s.id}/${f.name}`); } }
const viewStates = new Map();
function openFile(i) {
  const s = cur(); if (!s) return;
  const prev = s.files[s.active];
  if (prev && editor.getModel()) viewStates.set(`${s.id}/${prev.name}`, editor.saveViewState());
  s.active = Math.max(0, Math.min(i, s.files.length - 1)); save();
  const f = s.files[s.active];
  editor.setModel(modelFor(s, f));
  const vs = viewStates.get(`${s.id}/${f.name}`); if (vs) editor.restoreViewState(vs);
  renderTabs(); editor.focus();
}
// Go to Definition, References, Rename and Go to Symbol across the sketch's tabs.
registerNavigation(monaco, {
  sketch: () => { const s = cur(); return s ? s.files.filter((f) => langOf(f.name) === 'arduino').map((f) => ({ model: modelFor(s, f), index: s.files.indexOf(f) })) : []; },
  openAt: (f, sel) => {
    openFile(f.index);
    if (sel && 'startLineNumber' in sel) { editor.setSelection(sel); editor.revealRangeInCenterIfOutsideViewport(sel); }
    else if (sel) { editor.setPosition(sel); editor.revealPositionInCenterIfOutsideViewport(sel); }
  },
});
// Right-click › Format Document runs the same formatter as Tools › Auto Format.
monaco.languages.registerDocumentFormattingEditProvider('arduino', {
  async provideDocumentFormattingEdits(model) {
    const s = cur(), f = s.files.find((x) => models.get(`${s.id}/${x.name}`) === model);
    const { code } = await api('/api/format', { code: model.getValue(), file: f?.name || 'sketch.ino' });
    return code === model.getValue() ? [] : [{ range: model.getFullModelRange(), text: code }];
  },
});
function renderTabs() {
  const s = cur(); const box = $('#fileTabs'); box.innerHTML = '';
  s.files.forEach((f, i) => {
    const t = document.createElement('div'); t.className = `ftab${i === s.active ? ' active' : ''}`;
    t.title = f.name;
    t.innerHTML = `<span></span>${f.dirty ? '<span class="x" title="Unsaved changes"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor"/></svg></span>' : i ? '<span class="x" title="Delete"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></span>' : ''}`;
    $('span', t).textContent = f.name;
    t.onclick = (e) => { if (e.target.closest('.x') && i && !f.dirty) return deleteFile(i); openFile(i); };
    t.oncontextmenu = (e) => { e.preventDefault(); tabMenu(e.clientX, e.clientY, i); };
    box.append(t);
  });
  $('#windowTitle').textContent = `${s.name} | Solder`;
  document.title = `${s.name} | Solder`;
}
const validFile = (n) => /^[A-Za-z0-9_][A-Za-z0-9_.\-]*\.(ino|h|hpp|c|cpp|cc|S|txt)$/.test(n);
async function newTab() {
  const name = await ask('Name for new file', '', 'For example helpers.h, motor.cpp or another .ino');
  if (!name) return;
  const fname = /\./.test(name) ? name : `${name}.ino`;
  if (!validFile(fname)) return toast('Use letters, numbers and _ - . and end the name in .ino, .h, .c or .cpp.', { kind: 'error' });
  const s = cur(); if (s.files.some((f) => f.name === fname)) return toast('A file with that name already exists.', { kind: 'error' });
  s.files.push({ name: fname, content: fname.endsWith('.h') ? '#pragma once\n\n' : '', dirty: !!s.disk }); save(); openFile(s.files.length - 1);
}
async function renameFile(i) {
  const s = cur(); const f = s.files[i];
  if (i === 0) return renameSketch(s);
  const name = await ask('New name for file', f.name);
  if (!name || name === f.name) return;
  if (!validFile(name)) return toast('Use a name ending in .ino, .h, .c or .cpp.', { kind: 'error' });
  if (s.files.some((x) => x.name === name)) return toast('A file with that name already exists.', { kind: 'error' });
  models.get(`${s.id}/${f.name}`)?.dispose(); models.delete(`${s.id}/${f.name}`);
  f.name = name; f.dirty = !!s.disk; save(); openFile(i);
}
async function deleteFile(i) {
  const s = cur(); const f = s.files[i];
  if (!i) return;
  if ((await message('Delete file', `Are you sure you want to delete <b>${esc(f.name)}</b>?`, [{ label: 'No', value: 'no' }, { label: 'Yes', value: 'yes', primary: true }])) !== 'yes') return;
  models.get(`${s.id}/${f.name}`)?.dispose(); models.delete(`${s.id}/${f.name}`);
  s.files.splice(i, 1); save(); openFile(Math.min(s.active, s.files.length - 1));
}
function tabMenu(x, y, i = cur().active) {
  const s = cur();
  popupMenu(x, y, [
    { label: 'New Tab', key: 'Shift+Ctrl+N', run: newTab },
    { label: 'Rename', run: () => renameFile(i) },
    { label: 'Delete', run: () => deleteFile(i), disabled: i === 0 },
    'sep',
    { label: 'Previous Tab', key: 'Alt+Ctrl+Left', run: () => openFile((s.active - 1 + s.files.length) % s.files.length) },
    { label: 'Next Tab', key: 'Alt+Ctrl+Right', run: () => openFile((s.active + 1) % s.files.length) },
    'sep',
    ...s.files.map((f, k) => ({ label: f.name, checked: k === s.active, run: () => openFile(k) })),
  ]);
}
$('#tabMenuBtn').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); tabMenu(r.right - 240, r.bottom + 2); };

// ================= sketches =================
function selectSketch(id) {
  const s = cur(); if (s && editor.getModel()) viewStates.set(`${s.id}/${s.files[s.active]?.name}`, editor.saveViewState());
  store.current = id;
  store.recent = [id, ...store.recent.filter((x) => x !== id)].slice(0, 10);
  save(); renderSketches(); openFile(cur().active || 0); clearMarkers(); lastBuild = null;
}
function newSketch() { const s = addSketch(freshName()); selectSketch(s.id); toast(`New sketch ${s.name}`); }
async function renameSketch(s = cur()) {
  const raw = await ask('New name for sketch', s.name, 'Letters, numbers, _ and -');
  if (!raw) return;
  const name = cleanName(raw); if (name === s.name) return;
  if (store.sketches.some((x) => x.name === name)) return toast('A sketch with that name already exists.', { kind: 'error' });
  models.get(`${s.id}/${s.files[0].name}`)?.dispose(); models.delete(`${s.id}/${s.files[0].name}`);
  s.files[0].name = `${name}.ino`; s.name = name; s.disk = null; save(); renderSketches(); if (s.id === store.current) openFile(s.active);
}
async function deleteSketch(s) {
  if ((await message('Delete sketch', `Delete <b>${esc(s.name)}</b> from this browser’s sketchbook? Files on your computer are not touched.`, [{ label: 'Cancel', value: 'no' }, { label: 'Delete', value: 'yes', primary: true }])) !== 'yes') return;
  dropModels(s);
  store.sketches = store.sketches.filter((x) => x !== s);
  store.recent = store.recent.filter((x) => x !== s.id);
  if (!store.sketches.length) addSketch(freshName());
  if (store.current === s.id) store.current = store.sketches[0].id;
  save(); selectSketch(store.current); toast(`Deleted ${s.name}`);
}
function duplicateSketch(s) {
  const name = uniqueName(`${s.name}_copy`);
  const c = addSketch(name, s.files.map((f, i) => ({ name: i === 0 ? `${name}.ino` : f.name, content: f.content })));
  selectSketch(c.id);
}
function renderSketches() {
  const q = $('#sketchSearch').value.toLowerCase();
  const ul = $('#sketchList'); ul.innerHTML = '';
  for (const s of store.sketches) {
    if (q && !s.name.toLowerCase().includes(q)) continue;
    const li = document.createElement('li'); if (s.id === store.current) li.className = 'active';
    const d = new Date(s.updated);
    const when = Date.now() - s.updated < 864e5 ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    li.innerHTML = `<svg viewBox="0 0 24 24"><path d="M6 3.5h8l4 4v13H6z M14 3.5v4h4"/></svg><span class="name"></span><span class="when">${when}</span><span class="icon more" title="More"><svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/></svg></span>`;
    $('.name', li).textContent = s.name;
    const menu = (x, y) => popupMenu(x, y, [
      { label: 'Open', run: () => selectSketch(s.id) },
      { label: 'Rename…', run: () => renameSketch(s) },
      { label: 'Duplicate', run: () => duplicateSketch(s) },
      { label: 'Download (.zip)', run: () => archiveSketch(s) },
      'sep',
      { label: 'Delete…', run: () => deleteSketch(s) },
    ]);
    li.onclick = (e) => { if (e.target.closest('.more')) { const r = e.target.closest('.more').getBoundingClientRect(); return menu(r.left, r.bottom + 2); } selectSketch(s.id); };
    li.oncontextmenu = (e) => { e.preventDefault(); menu(e.clientX, e.clientY); };
    ul.append(li);
  }
}
$('#sketchSearch').oninput = renderSketches;
$('#sbNew').onclick = () => newSketch();
$('#sbOpen').onclick = () => openFiles();

// ---------- opening code ----------
async function importFiles(list, { handles } = {}) {
  const sketches = F.toSketches(list);
  if (!sketches.length) { toast('Nothing to open: pick .ino, .h, .cpp or .zip files, or a sketch folder.', { kind: 'error' }); return; }
  let last;
  for (const sk of sketches) {
    if (sk.noIno) {
      // Only .h/.cpp files: add them to the open sketch.
      const s = cur();
      for (const f of sk.files) { const ex = s.files.find((x) => x.name === f.name); if (ex) { ex.content = f.content; models.get(`${s.id}/${f.name}`)?.setValue(f.content); } else s.files.push(f); }
      save(); renderTabs(); toast(`Added ${sk.files.map((f) => f.name).join(', ')} to ${s.name}`);
      continue;
    }
    const want = cleanName(sk.name);
    const name = uniqueName(want);
    const files = sk.files.map((f, i) => ({ name: i === 0 ? `${name}.ino` : f.name, content: f.content }));
    const s = addSketch(name, files);
    if (handles && name === want) {
      s.disk = handles.dir ? 'dir' : 'files';
      if (handles.dir) await F.putHandle(`${s.id}/__dir`, handles.dir);
      for (const f of list) if (f.handle) await F.putHandle(`${s.id}/${f.path.split('/').pop().replace(/\.pde$/i, '.ino')}`, f.handle);
    }
    last = s;
  }
  if (last) { selectSketch(last.id); toast(sketches.length > 1 ? `Opened ${sketches.length} sketches` : `Opened ${last.name}`); }
}
// File › Open shows the system file dialog straight away. The File System Access picker
// (which lets Save write back to the files) is used only in a top-level tab: inside the games
// frame, and on school-managed Chromebooks, it is often blocked, and once it fails the click
// no longer counts as a user gesture, so the fallback dialog would never appear.
const fsAccess = (() => { try { return window.top === window; } catch { return false; } })();
function pickWithInput(input) {
  if (navigator.userActivation && !navigator.userActivation.isActive) {
    // The browser needs a fresh click to show a file dialog.
    toast('Choose the files to open.', { actions: [{ label: 'Choose files…', primary: true, run: () => input.click() }] });
    return;
  }
  input.click();
}
function openFiles() {
  if (!(fsAccess && F.canPickFiles)) return pickWithInput($('#openInput'));
  F.pickFilesWithHandles()
    .then(async (files) => importFiles(await F.readFileList(files), { handles: { files: true } }))
    .catch((e) => { if (e.name !== 'AbortError') pickWithInput($('#openInput')); });
}
function openFolder() {
  if (!(fsAccess && F.canPickFolders)) return pickWithInput($('#openFolderInput'));
  F.pickFolderWithHandles()
    .then(async ({ dir, files }) => importFiles(await F.readFileList(files), { handles: { dir } }))
    .catch((e) => { if (e.name !== 'AbortError') pickWithInput($('#openFolderInput')); });
}
const fromInput = async (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) { try { await importFiles(await F.readFileList(files)); } catch (err) { toast(err.message, { kind: 'error' }); } } };
$('#openInput').onchange = fromInput;
$('#openFolderInput').onchange = fromInput;
async function openLink(url) {
  url ||= await ask('Open from link', '', 'A GitHub file or folder, a gist, or a raw .ino / .zip link');
  if (!url) return;
  try { status('Downloading…'); await importFiles(await F.readUrl(url)); status(''); }
  catch (e) { status(''); toast(e.message, { kind: 'error' }); }
}
// Drag and drop anywhere.
let dragDepth = 0;
addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; $('#dropZone').hidden = false; } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#dropZone').hidden = true; } });
addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
addEventListener('drop', async (e) => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  e.preventDefault(); dragDepth = 0; $('#dropZone').hidden = true;
  try { await importFiles(await F.readDrop(e.dataTransfer)); } catch (err) { toast(err.message, { kind: 'error' }); }
});

// ---------- saving ----------
const canSaveToDisk = fsAccess && F.canPickFolders;
async function saveSketch() {
  const s = cur();
  saveNow();
  if (!s.disk) { toast('Saved in this browser’s sketchbook.', { actions: canSaveToDisk ? [{ label: 'Save to computer…', run: () => saveAs(true) }] : [{ label: 'Download', run: () => downloadSketch(s) }] }); return; }
  try {
    const dir = s.disk === 'dir' ? await F.getHandle(`${s.id}/__dir`) : null;
    for (const f of s.files) {
      let h = await F.getHandle(`${s.id}/${f.name}`);
      if (!h && dir) { h = await dir.getFileHandle(f.name, { create: true }); await F.putHandle(`${s.id}/${f.name}`, h); }
      if (!h) { h = await window.showSaveFilePicker({ suggestedName: f.name }); await F.putHandle(`${s.id}/${f.name}`, h); }
      await F.writeHandle(h, f.content);
      f.dirty = false;
    }
    saveNow(); renderTabs(); toast(`Saved ${s.name} to your computer.`);
  } catch (e) {
    if (e.name === 'AbortError') return;
    toast(`Couldn’t save to disk (${e.message}). Your work is still saved in this browser.`, { kind: 'error', actions: [{ label: 'Download', run: () => archiveSketch(s) }] });
  }
}
async function saveAs(toDisk = false) {
  const s = cur();
  if (toDisk && canSaveToDisk) {
    try {
      const parent = await window.showDirectoryPicker({ mode: 'readwrite' });
      const dir = await parent.getDirectoryHandle(s.name, { create: true });
      for (const f of s.files) { const h = await dir.getFileHandle(f.name, { create: true }); await F.writeHandle(h, f.content); await F.putHandle(`${s.id}/${f.name}`, h); f.dirty = false; }
      await F.putHandle(`${s.id}/__dir`, dir); s.disk = 'dir'; saveNow(); renderTabs();
      toast(`Saved to ${parent.name}/${s.name}/`);
    } catch (e) { if (e.name !== 'AbortError') { downloadSketch(s); } }
    return;
  }
  if (toDisk) { downloadSketch(s); return; }
  const raw = await ask('Save sketch as…', `${s.name}_copy`, 'Makes a copy with the new name in the sketchbook.');
  if (!raw) return;
  const name = uniqueName(cleanName(raw));
  const c = addSketch(name, s.files.map((f, i) => ({ name: i === 0 ? `${name}.ino` : f.name, content: f.content })));
  selectSketch(c.id);
  toast(`Saved as ${name}.`, canSaveToDisk ? { actions: [{ label: 'Also save to computer…', run: () => saveAs(true) }] } : {});
}
// Without file system access (the games frame, Safari, Firefox): download the sketch instead,
// as a single .ino when that is all it is.
function downloadSketch(s = cur()) {
  if (s.files.length === 1) F.download(`${s.name}.ino`, s.files[0].content); else archiveSketch(s);
  toast(`Downloaded ${s.files.length === 1 ? `${s.name}.ino` : `${s.name}.zip`}.`);
}
function archiveSketch(s = cur()) {
  F.download(`${s.name}.zip`, F.writeZip(s.files.map((f) => ({ name: `${s.name}/${f.name}`, content: f.content }))));
}

// ================= boards and ports =================
let boards = [];
let boardsFresh = false;
async function loadBoards(force) {
  if (force) { boards = (await api('/api/boards')).boards; boardsFresh = true; return boards; }
  if (CONFIG.list && !boards.length) { try { boards = (await offline()).boards; } catch {} }
  const ask = () => api('/api/boards').then((r) => { boards = r.boards; boardsFresh = true; });
  if (!boards.length) { try { await ask(); } catch (e) { try { boards = (await offline()).boards; } catch { throw e; } } }
  else if (!boardsFresh) ask().catch(() => {});
  return boards;
}
const baseFqbn = (f) => (f || '').split(':').slice(0, 3).join(':');
const optsOf = (f) => Object.fromEntries((f || '').split(':')[3]?.split(',').filter(Boolean).map((kv) => kv.split('=')) || []);
const withOpts = (base, o) => { const e = Object.entries(o); return e.length ? `${base}:${e.map(([k, v]) => `${k}=${v}`).join(',')}` : base; };
const boardInfoCache = new Map();
function boardInfo(fqbn) {
  const b = baseFqbn(fqbn);
  if (!boardInfoCache.has(b)) {
    const ask = () => api(`/api/board?fqbn=${encodeURIComponent(b)}`);
    const packed = () => offline().then((o) => o.board[b] || Promise.reject(new Error('not packed')));
    const p = CONFIG.list ? packed().catch(ask) : ask().catch((e) => packed().catch(() => { throw e; }));
    p.then((d) => { p.resolved = d; }, () => boardInfoCache.delete(b));
    boardInfoCache.set(b, p);
  }
  return boardInfoCache.get(b);
}
function setBoard(fqbn, name) {
  if (fqbn !== store.fqbn) lastBuild = null;
  const was = isLocal();
  store.fqbn = fqbn; store.boardName = name; save(); renderBoardSel();
  if (was !== isLocal()) { examplesCache = null; refreshInstalledLibs(); }
  if (fqbn) boardInfo(fqbn).catch(() => {});
}

// target: { kind: 'web', port, info } or { kind: 'server', address, label }
let target = null;
const USB = {
  '2341:0043': ['Arduino Uno', 'arduino:avr:uno'], '2341:0001': ['Arduino Uno', 'arduino:avr:uno'], '2a03:0043': ['Arduino Uno', 'arduino:avr:uno'], '2341:0243': ['Arduino Uno', 'arduino:avr:uno'],
  '2341:0010': ['Arduino Mega or Mega 2560', 'arduino:avr:mega'], '2341:0042': ['Arduino Mega or Mega 2560', 'arduino:avr:mega'], '2a03:0042': ['Arduino Mega or Mega 2560', 'arduino:avr:mega'], '2341:0242': ['Arduino Mega or Mega 2560', 'arduino:avr:mega'],
  '2341:8036': ['Arduino Leonardo', 'arduino:avr:leonardo'], '2341:0036': ['Arduino Leonardo', 'arduino:avr:leonardo'], '2a03:8036': ['Arduino Leonardo', 'arduino:avr:leonardo'],
  '2341:8037': ['Arduino Micro', 'arduino:avr:micro'], '2341:0037': ['Arduino Micro', 'arduino:avr:micro'],
  '2341:0058': ['Arduino Nano Every', 'arduino:megaavr:nona4809'], '2341:0069': ['Arduino UNO R4 Minima', 'arduino:renesas_uno:minima'], '2341:1002': ['Arduino UNO R4 WiFi', 'arduino:renesas_uno:unor4wifi'],
  '2341:8057': ['Arduino Nano 33 IoT', 'arduino:samd:nano_33_iot'], '2341:804e': ['Arduino MKR WiFi 1010', 'arduino:samd:mkrwifi1010'], '2341:0070': ['Arduino Nano ESP32', 'arduino:esp32:nano_nora'],
  '1a86:7523': ['USB-SERIAL CH340'], '1a86:55d4': ['USB-SERIAL CH9102'], '10c4:ea60': ['CP210x USB to UART'], '0403:6001': ['FTDI USB Serial'], '0403:6015': ['FTDI USB Serial'],
  '303a:1001': ['ESP32-S3/C3 USB JTAG/serial'], '303a:0002': ['ESP32-S2 USB'], '2e8a:000a': ['Raspberry Pi Pico', 'rp2040:rp2040:rpipico'], '2e8a:0003': ['RP2040 in BOOTSEL mode'],
  '16c0:0483': ['Teensy'], '16c0:0478': ['Teensy (program mode)'], '0483:5740': ['STM32 Virtual COM Port'], '0483:374b': ['ST-LINK/V2-1'], '0d28:0204': ['DAPLink / micro:bit'],
};
// Every installed core's boards, by USB ID (the table above wins for the common ones).
const addUsbIds = (ids) => { for (const [k, v] of Object.entries(ids)) if (!USB[k]) USB[k] = v; };
const usbReady = offline().then((o) => addUsbIds(o.usbids)).catch(() => {});
api('/api/usbids').then(addUsbIds).catch(() => {});
const usbName = (info) => USB[usbKey(info)]?.[0] || (info?.usbVendorId != null ? `USB device ${usbKey(info)}` : 'Serial port');
const usbBoard = (info) => USB[usbKey(info)]?.[1] || null;
const portText = (t) => (!t ? '' : t.kind === 'server' ? t.address : `USB ${usbKey(t.info)}`);
function setTarget(t, { autoBoard = true } = {}) {
  target = t;
  let ready = Promise.resolve();
  if (t?.kind === 'web') {
    store.lastPort = usbKey(t.info);
    const guess = usbBoard(t.info);
    if (autoBoard && guess && baseFqbn(store.fqbn) !== guess) {
      ready = loadBoards().then((bs) => {
        const b = bs.find((x) => x.fqbn === guess);
        if (b || LOCAL_BOARD.test(guess)) { const n = b?.name || USB[usbKey(t.info)][0]; setBoard(guess, n); toast(`Found ${n}.`); }
        else toast(`${usbName(t.info)} needs a board package that isn’t installed here.`, { kind: 'warn', actions: remote ? [] : [{ label: 'Boards Manager', run: () => showPanel('boards') }] });
      }).catch(() => {});
    }
  }
  save(); renderBoardSel();
  return ready;
}
// USB-to-serial chips (most UNO and Nano clones) say nothing about the board, so ask its bootloader.
const SERIAL_CHIP = /^(1a86|10c4|0403|067b):/;
const ATMEGA328 = /^arduino:avr:(uno|unomini|nano|mini|pro|diecimila|fio|ethernet|bt|lilypad|unowifi)/;
async function identifyPort(port) {
  if (busy || monitor.open || dbg) return;
  busy = true; status('Finding out which board this is...');
  let found = null;
  try { found = await identifyAvr(port); } catch {} finally { busy = false; status(''); }
  if (!found) return;
  const base = baseFqbn(store.fqbn);
  let want = null;
  if (found.chip === 'atmega2560') want = base === 'arduino:avr:mega' ? null : ['arduino:avr:mega', 'Arduino Mega or Mega 2560'];
  else if (/^atmega328/.test(found.chip)) {
    if (found.speed === 57600) want = !ATMEGA328.test(base) || base === 'arduino:avr:uno' || base === 'arduino:avr:nano' ? ['arduino:avr:nano:cpu=atmega328old', 'Arduino Nano'] : null;
    else want = base === 'arduino:avr:nano' ? ['arduino:avr:nano', 'Arduino Nano'] : ATMEGA328.test(base) ? null : ['arduino:avr:uno', 'Arduino UNO'];
  }
  if (want && want[0] !== store.fqbn) setBoard(want[0], want[1]);
  toast(`Found ${store.boardName}.`);
}
// Boards Chrome already knows connect by themselves: the last one used, else the only likely one.
async function autoConnect() {
  if (target || busy || !hasWebSerial) return;
  const ps = (await webPorts()).filter((p) => p.connected !== false);
  await Promise.race([usbReady, sleep(1500)]);
  const known = ps.filter((x) => usbBoard(x.getInfo()));
  const p = ps.find((x) => usbKey(x.getInfo()) === store.lastPort) || known[0] || (ps.length === 1 ? ps[0] : null);
  if (p && !target && !busy) await setTarget({ kind: 'web', port: p, info: p.getInfo() }, { autoBoard: !store.fqbn || usbKey(p.getInfo()) !== store.lastPort });
}
function renderBoardSel() {
  const btn = $('#boardSelBtn');
  const name = store.boardName;
  $('#boardSelLabel').textContent = name || 'Select Board';
  btn.classList.toggle('connected', !!target);
  btn.title = name ? `${name}${target ? ` on ${portText(target)}` : ' (no port selected)'}` : 'Select a board and a port';
  $('#statusBoard').textContent = name ? `${name}${target ? ` on ${portText(target)}` : ' [not connected]'}` : '';
}
async function webPorts() { return hasWebSerial ? timed(navigator.serial.getPorts(), 2500).catch(() => []) : []; }
let serverPortsCache = [];
async function serverPorts() { if (remote) return []; try { serverPortsCache = (await api('/api/ports')).ports; } catch { serverPortsCache = []; } return serverPortsCache; }

async function requestPort({ autoBoard = true } = {}) {
  if (!hasWebSerial) { toast('This browser can’t reach USB ports. Use Chrome or Edge on a computer (Windows, Mac, Linux or a Chromebook).', { kind: 'error' }); return null; }
  const asked = performance.now();
  try {
    const p = await navigator.serial.requestPort();
    await setTarget({ kind: 'web', port: p, info: p.getInfo() }, { autoBoard });
    if (autoBoard && !usbBoard(p.getInfo()) && SERIAL_CHIP.test(usbKey(p.getInfo()))) await identifyPort(p);
    return p;
  } catch (e) { noPort(e, performance.now() - asked); return null; }
}
// Why there's no port: the browser refused, or the list was empty or closed.
function noPort(e, ms) {
  if (e.name === 'SecurityError' || e.name === 'NotAllowedError' || (e.name === 'NotFoundError' && ms < 120)) {
    message('USB is blocked here', '<p>This browser didn’t open its list of USB devices, so no website can reach the board from it.</p><p>On a school or work computer that is usually a rule set by its administrator. Try a personal computer with Chrome or Edge. Otherwise, check that serial ports are allowed under <b>Settings › Privacy and security › Site settings › Additional permissions › Serial ports</b>.</p>');
  } else if (e.name === 'NotFoundError') {
    toast('No board chosen. If yours wasn’t in the list: unplug it and plug it back in, try another USB port, and use a cable that carries data (many only charge).', { kind: 'warn', timeout: 15000, actions: [{ label: 'Try again', primary: true, run: () => requestPort() }] });
  } else toast(e.message, { kind: 'error' });
}

// toolbar board selector
const USBICO = '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3v14M12 3l-2.5 3h5zM8 10v2.5l4 2.5M16 8v3l-4 2.5"/><circle cx="12" cy="19" r="2"/></svg>';
function closeBoardSel() { $('#boardSelMenu').hidden = true; $('#boardSelBtn').classList.remove('open'); }
async function openBoardSel() {
  const menu = $('#boardSelMenu');
  if (!menu.hidden) return closeBoardSel();
  const [wp, sp] = await Promise.all([webPorts(), serverPorts()]);
  menu.innerHTML = '';
  const add = (title, sub, sel, run) => {
    const o = document.createElement('div'); o.className = `opt${sel ? ' sel' : ''}`;
    o.innerHTML = `${USBICO}<div><b></b><small></small></div>`;
    $('b', o).textContent = title; $('small', o).textContent = sub;
    o.onclick = () => { closeBoardSel(); run(); };
    menu.append(o);
  };
  for (const p of wp) {
    const info = p.getInfo();
    const known = USB[usbKey(info)];
    const title = known?.[1] ? known[0] : (target?.port === p && store.boardName) || 'Unknown';
    add(title, `${usbName(info)} · USB ${usbKey(info)}`, target?.port === p, () => setTarget({ kind: 'web', port: p, info }));
  }
  for (const p of sp) {
    add(p.boards[0]?.name || 'Unknown', `${p.address} (plugged into the server)`, target?.kind === 'server' && target.address === p.address, () => {
      setTarget({ kind: 'server', address: p.address, label: p.boards[0]?.name || p.label });
      if (p.boards[0]) setBoard(p.boards[0].fqbn, p.boards[0].name);
    });
  }
  if (!wp.length && !sp.length) menu.insertAdjacentHTML('beforeend', '<div class="empty">No boards connected yet.</div>');
  if (hasWebSerial) { const c = document.createElement('div'); c.className = 'opt other'; c.textContent = 'Connect a new board (USB)…'; c.onclick = () => { closeBoardSel(); requestPort(); }; menu.append(c); }
  const o = document.createElement('div'); o.className = 'opt'; o.style.color = 'var(--link)'; o.textContent = 'Select other board and port…';
  o.onclick = () => { closeBoardSel(); openBoardDialog(); };
  menu.append(o);
  menu.hidden = false; $('#boardSelBtn').classList.add('open');
}
$('#boardSelBtn').onclick = (e) => { e.stopPropagation(); openBoardSel(); };
addEventListener('pointerdown', (e) => { if (!e.target.closest('#boardSelect')) closeBoardSel(); });

// Select Other Board and Port dialog
let dlgBoard = null, dlgTarget = null;
async function openBoardDialog() {
  const d = $('#boardDlg'); if (!d.open) d.showModal();
  dlgBoard = store.fqbn ? { fqbn: baseFqbn(store.fqbn), name: store.boardName, opts: optsOf(store.fqbn) } : null;
  dlgTarget = target;
  $('#boardSearch').value = '';
  $('#noWebSerial').hidden = hasWebSerial; $('#addPortBtn').hidden = !hasWebSerial;
  $('#boardList').innerHTML = '<li class="empty">Loading boards…</li>';
  renderDlgPorts();
  try { await loadBoards(); } catch (e) { toast(e.message, { kind: 'error' }); }
  renderDlgBoards(); renderDlgOptions();
  setTimeout(() => $('#boardSearch').focus(), 30);
}
function renderDlgBoards() {
  const q = $('#boardSearch').value.toLowerCase();
  const ul = $('#boardList'); ul.innerHTML = '';
  let group = null;
  const list = boards.filter((b) => !q || b.name.toLowerCase().includes(q) || b.fqbn.toLowerCase().includes(q));
  if (!list.length) ul.innerHTML = `<li class="empty">No installed board matches.${remote ? '' : ' Install more in the Boards Manager.'}</li>`;
  for (const b of list) {
    if (b.platform !== group) { group = b.platform; const g = document.createElement('li'); g.className = 'grp'; g.textContent = group; ul.append(g); }
    const li = document.createElement('li'); if (dlgBoard?.fqbn === b.fqbn) li.className = 'sel';
    li.innerHTML = '<span></span><span class="sub"></span>';
    $('span', li).textContent = b.name; $('.sub', li).textContent = b.fqbn;
    li.onclick = () => { dlgBoard = { fqbn: b.fqbn, name: b.name, opts: {} }; renderDlgBoards(); renderDlgOptions(); };
    li.ondblclick = () => $('#boardOk').click();
    ul.append(li);
  }
  ul.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
}
const pickDlgBoardFor = (info) => {
  const guess = usbBoard(info); const b = guess && boards.find((x) => x.fqbn === guess);
  if (b && dlgBoard?.fqbn !== guess) { dlgBoard = { fqbn: b.fqbn, name: b.name, opts: {} }; renderDlgBoards(); renderDlgOptions(); }
};
async function renderDlgPorts() {
  const ul = $('#portList'); ul.innerHTML = '<li class="empty">Looking for boards…</li>';
  const [wp, sp] = await Promise.all([webPorts(), serverPorts()]);
  ul.innerHTML = '';
  if (wp.length) { const g = document.createElement('li'); g.className = 'grp'; g.textContent = 'This computer (USB)'; ul.append(g); }
  for (const p of wp) {
    const info = p.getInfo();
    const li = document.createElement('li'); if (dlgTarget?.port === p) li.className = 'sel';
    li.innerHTML = '<span></span><span class="sub"></span>';
    $('span', li).textContent = usbName(info); $('.sub', li).textContent = `USB ${usbKey(info)}`;
    li.onclick = () => { dlgTarget = { kind: 'web', port: p, info }; pickDlgBoardFor(info); renderDlgPorts(); };
    ul.append(li);
  }
  if (sp.length) { const g = document.createElement('li'); g.className = 'grp'; g.textContent = 'Plugged into the server'; ul.append(g); }
  for (const p of sp) {
    const li = document.createElement('li'); if (dlgTarget?.kind === 'server' && dlgTarget.address === p.address) li.className = 'sel';
    li.innerHTML = '<span></span><span class="sub"></span>';
    $('span', li).textContent = p.boards[0]?.name || p.label; $('.sub', li).textContent = p.address;
    li.onclick = () => {
      dlgTarget = { kind: 'server', address: p.address, label: p.boards[0]?.name || p.label };
      if (p.boards[0]) { dlgBoard = { fqbn: p.boards[0].fqbn, name: p.boards[0].name, opts: {} }; renderDlgBoards(); renderDlgOptions(); }
      renderDlgPorts();
    };
    ul.append(li);
  }
  if (!wp.length && !sp.length) ul.innerHTML = `<li class="empty">${hasWebSerial ? 'No boards allowed yet. Plug in your board and click “Connect a new board”.' : 'No ports found.'}</li>`;
}
async function renderDlgOptions() {
  const box = $('#boardOptions'); box.innerHTML = '';
  if (!dlgBoard) return;
  try {
    const want = dlgBoard.fqbn;
    const d = await boardInfo(want);
    if (dlgBoard?.fqbn !== want) return;
    for (const o of d.options) {
      const lab = document.createElement('label'); lab.textContent = o.label;
      const sel = document.createElement('select'); sel.className = 'field-sm'; sel.dataset.option = o.option;
      for (const v of o.values) { const op = document.createElement('option'); op.value = v.value; op.textContent = v.label; op.selected = dlgBoard.opts[o.option] ? dlgBoard.opts[o.option] === v.value : v.selected; sel.append(op); }
      sel.onchange = () => { dlgBoard.opts[o.option] = sel.value; };
      lab.append(sel); box.append(lab);
    }
  } catch {}
}
$('#boardSearch').oninput = renderDlgBoards;
$('#addPortBtn').onclick = async () => {
  try { const p = await navigator.serial.requestPort(); dlgTarget = { kind: 'web', port: p, info: p.getInfo() }; pickDlgBoardFor(p.getInfo()); renderDlgPorts(); }
  catch (e) { if (e.name !== 'NotFoundError') toast(e.message, { kind: 'error' }); }
};
$('#boardOk').onclick = () => {
  if (dlgBoard) {
    const opts = { ...dlgBoard.opts };
    $$('#boardOptions select').forEach((s) => (opts[s.dataset.option] = s.value));
    // Keep the FQBN short: only options that differ from the board's defaults.
    const info = boardInfoCache.get(dlgBoard.fqbn)?.resolved;
    for (const o of info?.options || []) if (opts[o.option] === o.values.find((v) => v.selected)?.value) delete opts[o.option];
    setBoard(withOpts(dlgBoard.fqbn, opts), dlgBoard.name);
  }
  if (dlgTarget !== target) setTarget(dlgTarget, { autoBoard: false });
  $('#boardDlg').close();
};

if (hasWebSerial) {
  navigator.serial.addEventListener('disconnect', (e) => { if (target?.kind === 'web' && target.port === e.target && !busy) { target = null; renderBoardSel(); if (monitor.open) monitor.stop(); } });
  navigator.serial.addEventListener('connect', (e) => {
    setTimeout(autoConnect, 300);
  });
} else {
  const b = $('#banner'); b.hidden = false;
  b.textContent = 'This browser can’t upload over USB. Use Chrome or Edge on a computer (Windows, Mac, Linux or a Chromebook). You can still write and verify code here.';
}

// ================= compile =================
const buildKey = () => JSON.stringify([target?.kind === 'server', store.fqbn, store.prefs.warnings, !!store.debugOpt, cur().name, cur().files.map((f) => [f.name, f.content])]);
function clearMarkers() { for (const m of models.values()) monaco.editor.setModelMarkers(m, 'gcc', []); }
function showDiagnostics(result) {
  clearMarkers();
  const s = cur(); const byFile = {};
  for (const d of result.diagnostics || []) (byFile[d.file] ||= []).push(d);
  const sev = { error: monaco.MarkerSeverity.Error, warning: monaco.MarkerSeverity.Warning, note: monaco.MarkerSeverity.Info };
  for (const [file, ds] of Object.entries(byFile)) {
    const f = s.files.find((x) => x.name === file); if (!f) continue;
    const m = modelFor(s, f);
    monaco.editor.setModelMarkers(m, 'gcc', ds.map((d) => {
      const line = Math.max(1, Math.min(d.line, m.getLineCount()));
      return { startLineNumber: line, startColumn: d.col, endLineNumber: line, endColumn: m.getLineMaxColumn(line), message: d.message, severity: sev[d.severity] ?? sev.error };
    }));
  }
}
function revealDiag(fileIdx, line, col) { openFile(fileIdx); editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: col || 1 }); editor.focus(); }
function printCompilerText(text) {
  const s = cur();
  for (const line of text.split('\n')) {
    const m = line.match(/^([\w.\-]+):(\d+):(?:(\d+):)? ?(fatal error|error|warning|note)/);
    const f = m ? s.files.findIndex((x) => x.name === m[1]) : -1;
    if (m && f >= 0) {
      const a = document.createElement('a'); a.className = `diag${m[4] === 'warning' ? ' w' : ''}`; a.textContent = `${line}\n`;
      a.onclick = () => revealDiag(f, +m[2], +(m[3] || 1));
      out.append(a);
    } else print(line, /\berror\b/i.test(line) ? 'err' : /\bwarning\b/i.test(line) ? 'warnl' : '');
  }
  out.scrollTop = out.scrollHeight;
}
async function compile() {
  if (!store.fqbn) {
    toast('No board selected. Select a board to compile.', { kind: 'error', actions: [{ label: 'Select board', primary: true, run: openBoardDialog }] });
    throw Object.assign(new Error('No board selected.'), { shown: true });
  }
  const key = buildKey();
  if (lastBuild?.key === key && lastBuild.result.ok) return lastBuild.result;
  const s = cur();
  if (!['monitor', 'plotter'].includes($('.ptab.active')?.dataset.tab)) showTab('output');
  clearOutput();
  if (store.prefs.verboseCompile) print(`FQBN: ${store.fqbn}\nWarnings: ${store.prefs.warnings}\nCompiling sketch ${s.name} (${s.files.length} file${s.files.length > 1 ? 's' : ''})...`, 'dim');
  status('Compiling sketch...'); setBar(0.1);
  let p = 0.1;
  const ticker = setInterval(() => { p = Math.min(0.92, p + (0.95 - p) * 0.08); setBar(p); }, 300);
  try {
    const r = await build({ files: Object.fromEntries(s.files.map((f) => [f.name, f.content])), fqbn: store.fqbn, sketchName: s.name, warnings: store.prefs.warnings, debug: !!store.debugOpt });
    showDiagnostics(r);
    if (r.errors?.trim()) printCompilerText(r.errors.trim());
    if (!r.ok) {
      showTab('output');
      status('');
      const first = (r.diagnostics || []).find((d) => d.severity === 'error');
      const msg = first ? `Compilation error: ${first.message}` : `Compilation error: ${(r.errors || 'see the output').trim().split('\n').pop()}`;
      const m = r.missing && { label: r.missing.lib ? `Install ${r.missing.lib}` : 'Find a library', primary: true, run: () => findLibrary(r.missing) };
      toast(m ? `${r.missing.header} isn’t installed${r.missing.by ? ` (${r.missing.by} needs it)` : ''}.` : msg, { kind: 'error', actions: [...(m ? [m] : []), { label: 'Copy error messages', run: () => navigator.clipboard?.writeText(r.errors || '') }] });
      throw Object.assign(new Error(msg), { shown: true });
    }
    if (r.output?.trim()) print(r.output.trim());
    if (store.prefs.verboseCompile) print(`Compiled in ${r.seconds.toFixed(1)}s`, 'dim');
    lastBuild = { key, result: r };
    return r;
  } finally { clearInterval(ticker); setBar(null); }
}

// ================= verify / upload =================
const btnBusy = (id, on) => $(id).classList.toggle('busy', on);
async function verify() {
  if (busy) return;
  busy = true; btnBusy('#verifyBtn', true);
  try { lastBuild = null; await compile(); status(''); toast('Done compiling.'); }
  catch (e) { if (!e.shown) { print(e.message, 'err'); toast(e.message, { kind: 'error' }); } }
  finally { busy = false; btnBusy('#verifyBtn', false); }
}
const CHIP_FQBN = { atmega2560: ['arduino:avr:mega', 'Arduino Mega or Mega 2560', 'Mega 2560'], atmega32u4: ['arduino:avr:leonardo', 'Arduino Leonardo', 'Leonardo'], atmega328p: ['arduino:avr:uno', 'Arduino UNO', 'UNO'], atmega168: ['arduino:avr:nano:cpu=atmega168', 'Arduino Nano', 'Nano (ATmega168)'] };
async function upload() {
  if (busy) return;
  // Ask for the port before compiling, while the click still counts as a user gesture.
  // Boards that upload over USB DFU, as a drive (UF2) or as a Teensy don't need one.
  const portless = NO_PORT_NEEDED.test(store.fqbn || '');
  if (!target && hasWebSerial) {
    // A running sketch's serial port lets Solder restart the board into its bootloader; boards
    // already in upload mode (DFU, BOOTSEL, Teensy program mode) have none, so cancel is fine.
    if (portless) await requestPort({ autoBoard: false });
    else if (!(await requestPort())) return;
  }
  if (!store.fqbn) {
    toast('Which board is this? Select the board type, then upload again.', { actions: [{ label: 'Select board', primary: true, run: openBoardDialog }] });
    openBoardDialog(); return;
  }
  if (!target && !portless) { openBoardDialog(); return; }
  busy = true; btnBusy('#uploadBtn', true);
  const monitorWasOpen = monitor.open, baud = +$('#baudSel').value;
  let ok = false;
  try {
    const r = await compile();
    if (!['monitor', 'plotter'].includes($('.ptab.active')?.dataset.tab)) showTab('output');
    status('Uploading...');
    if (target?.kind === 'server') {
      if (monitorWasOpen) await monitor.stop();
      print(`Uploading to ${target.address} through the server...`, 'dim'); setBar(0.5);
      const u = await api('/api/upload-server', { buildId: r.buildId, port: target.address });
      if (u.output) print(u.output, u.ok ? 'dim' : 'err');
      if (!u.ok) throw new Error('Upload error: see the output for details.');
    } else {
      if (r.plan.method === 'server-only') {
        throw new Error(`${store.boardName} can’t be uploaded from the browser yet. ${remote ? 'Use Sketch › Export Compiled Binary and flash it with the board’s own tool.' : 'Plug it into the computer running Solder and pick it under “Plugged into the server”.'}`);
      }
      if (monitorWasOpen) { await monitor.stop(); await sleep(150); }
      if (!target && SERIAL_METHODS.includes(r.plan.method)) { openBoardDialog(); throw Object.assign(new Error('Select the board’s port.'), { shown: true }); }
      const res = await uploadWeb({
        port: target?.port || null, plan: r.plan, hex: r.hex, bin: r.bin, uf2: r.uf2, images: r.images, print, setBar,
        verbose: store.prefs.verboseUpload, verify: store.prefs.verify, askForBootPort, askPermission,
        onSpeedFallback: (speed) => {
          if (baseFqbn(store.fqbn) === 'arduino:avr:nano') {
            const o = optsOf(store.fqbn);
            if (speed === 57600) o.cpu = 'atmega328old'; else delete o.cpu;
            setBoard(withOpts('arduino:avr:nano', o), store.boardName);
            toast(`Your Nano has the ${speed === 57600 ? 'old' : 'new'} bootloader. Processor set to ATmega328P${speed === 57600 ? ' (Old Bootloader)' : ''}.`);
          } else print(`The bootloader answered at ${speed} baud instead of ${r.plan.speed}.`, 'warnl');
        },
      });
      if (res.port && res.port !== target?.port) setTarget({ kind: 'web', port: res.port, info: res.port.getInfo() }, { autoBoard: false });
      if (res.manual) { ok = true; status(''); toast('Drag the downloaded .uf2 file onto the board’s RPI-RP2 drive to finish.'); return; }
    }
    ok = true;
    status(''); toast('Done uploading.');
  } catch (e) {
    status('');
    if (!e.shown) {
      showTab('output');
      print(e.message, 'err');
      const acts = [];
      if (e instanceof WrongChipError && CHIP_FQBN[e.found]) { const [fq, nm, short] = CHIP_FQBN[e.found]; acts.push({ label: `Switch to ${short}`, primary: true, run: () => { setBoard(fq, nm); upload(); } }); }
      acts.push({ label: 'Copy error messages', run: () => navigator.clipboard?.writeText(out.textContent.slice(-4000)) });
      toast(/^Upload error/.test(e.message) ? e.message : `Upload error: ${e.message}`, { kind: 'error', actions: acts });
    }
  } finally {
    busy = false; btnBusy('#uploadBtn', false); setBar(null);
    const reopen = monitorAfterUpload || (monitorWasOpen && baud);
    monitorAfterUpload = 0;
    if (reopen && target?.kind === 'web') { await sleep(ok ? 500 : 100); startMonitor(reopen).catch(() => {}); }
  }
}
const SERIAL_METHODS = ['stk500v1', 'stk500v2', 'avr109', 'esp', 'samba', 'updi'];
const NO_PORT_NEEDED = /^(arduino:renesas_uno:minima|arduino:mbed_portenta|arduino:mbed_giga|arduino:mbed_nicla|arduino:mbed_opta|rp2040:|arduino:mbed_rp2040:pico|teensy:|STMicroelectronics:)/;
// One click to let Chrome reach a board that changed into upload mode (WebUSB / WebHID / a drive).
function askPermission({ kind, filters, title, body, uf2 }) {
  const d = $('#bootDlg');
  $('h3', d).textContent = title;
  $('p', d).innerHTML = body;
  const pick = $('#bootPick'), alt = $('#bootAlt');
  pick.textContent = kind === 'drive' ? 'Choose the drive' : 'Choose the board';
  alt.hidden = kind !== 'drive';
  d.returnValue = ''; d.showModal();
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (v, err) => { if (settled) return; settled = true; d.close('picked'); err ? reject(err) : resolve(v); };
    pick.onclick = async () => {
      try {
        if (kind === 'usb') finish(await navigator.usb.requestDevice({ filters }));
        else if (kind === 'hid') { const [dev] = await navigator.hid.requestDevice({ filters }); if (!dev) throw new Error('No device chosen.'); finish(dev); }
        else if (kind === 'drive') {
          if (!(fsAccess && window.showDirectoryPicker)) { F.download('NEW.UF2', new Blob([uf2]), 'application/octet-stream'); finish('downloaded'); return; }
          finish(await window.showDirectoryPicker({ mode: 'readwrite' }));
        }
      } catch (e) {
        if (kind === 'drive' && e.name !== 'AbortError') { F.download('NEW.UF2', new Blob([uf2]), 'application/octet-stream'); finish('downloaded'); return; }
        finish(null, new Error(e.name === 'NotFoundError' || e.name === 'AbortError' ? 'Upload cancelled: the board wasn’t chosen.' : e.message));
      }
    };
    alt.onclick = () => { F.download('NEW.UF2', new Blob([uf2]), 'application/octet-stream'); finish('downloaded'); };
    d.addEventListener('close', () => { if (!settled) { settled = true; reject(new Error('Upload cancelled.')); } }, { once: true });
  });
}
function askForBootPort(vendorId) {
  const d0 = $('#bootDlg');
  $('h3', d0).textContent = 'Allow the board in upload mode';
  $('p', d0).textContent = 'The board restarted into upload mode and appeared as a new USB device. Chrome needs you to allow it once; after that, uploads to this board run on their own.';
  $('#bootPick').textContent = 'Choose the board'; $('#bootAlt').hidden = true;
  const d = $('#bootDlg'); d.returnValue = ''; d.showModal();
  return new Promise((resolve, reject) => {
    $('#bootPick').onclick = async () => {
      try { const p = await navigator.serial.requestPort({ filters: vendorId != null ? [{ usbVendorId: vendorId }] : [] }); d.close('picked'); resolve(p); }
      catch { d.close(); reject(new Error('The board left upload mode before it was allowed. Click Upload again; it is quicker the second time.')); }
    };
    d.addEventListener('close', () => { if (d.returnValue !== 'picked') reject(new Error('Upload cancelled.')); }, { once: true });
  });
}
// ================= Firmware Updater / Upload SSL Root Certificates =================
let fwBoards = null;
async function moduleTask(kind) {
  const dlg = $(kind === 'firmware' ? '#fwDlg' : '#certDlg');
  const sel = $(kind === 'firmware' ? '#fwBoard' : '#certBoard'), logEl = $(kind === 'firmware' ? '#fwLog' : '#certLog');
  logEl.hidden = true; logEl.textContent = '';
  sel.innerHTML = '<option>Loading…</option>';
  dlg.showModal();
  try {
    fwBoards ||= (await api('/api/fw/boards')).boards;
    sel.innerHTML = '';
    for (const b of fwBoards) {
      const o = document.createElement('option'); o.value = b.fqbn;
      o.textContent = `${b.name}${FW_BOARDS[b.fqbn] ? '' : ' (desktop IDE only)'}`; o.disabled = !FW_BOARDS[b.fqbn];
      sel.append(o);
    }
    const mine = fwBoards.find((b) => b.fqbn === baseFqbn(store.fqbn || '') && FW_BOARDS[b.fqbn]);
    sel.value = mine?.fqbn || fwBoards.find((b) => FW_BOARDS[b.fqbn])?.fqbn;
    if (kind === 'firmware') {
      const fill = () => {
        const b = fwBoards.find((x) => x.fqbn === sel.value);
        $('#fwVersion').innerHTML = (b?.versions || []).map((v, i) => `<option value="${esc(v)}">${esc(v)}${i === 0 ? ' (latest)' : ''}</option>`).join('');
      };
      sel.onchange = fill; fill();
    }
  } catch (e) { sel.innerHTML = ''; logEl.hidden = false; logEl.textContent = e.message; }
}
const certUrls = ['arduino.cc'];
let certPem = '';
function renderCerts() {
  $('#certList').innerHTML = certUrls.map((u, i) => `<li><span>${esc(u)}</span><button data-i="${i}" aria-label="Remove ${esc(u)}">✕</button></li>`).join('') || '<li class="dim">No websites yet</li>';
  $$('#certList button').forEach((b) => (b.onclick = () => { certUrls.splice(+b.dataset.i, 1); renderCerts(); }));
}
renderCerts();
$('#certAddForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('#certAdd').value.trim().replace(/^https?:[/][/]/, '').replace(/[/].*$/, '');
  if (v && !certUrls.includes(v)) certUrls.push(v);
  $('#certAdd').value = ''; renderCerts();
};
$('#certFileLink').onclick = (e) => { e.preventDefault(); $('#certFile').click(); };
$('#certFile').onchange = async () => {
  const f = $('#certFile').files[0]; if (!f) return;
  const buf = new Uint8Array(await f.arrayBuffer()); const text = new TextDecoder().decode(buf);
  certPem = /BEGIN CERTIFICATE/.test(text) ? text : `-----BEGIN CERTIFICATE-----\n${btoa(String.fromCharCode(...buf))}\n-----END CERTIFICATE-----\n`;
  $('#certFileName').textContent = f.name;
};
async function runModuleTask(kind) {
  if (busy) return;
  const sel = $(kind === 'firmware' ? '#fwBoard' : '#certBoard'), logEl = $(kind === 'firmware' ? '#fwLog' : '#certLog'), btn = $(kind === 'firmware' ? '#fwInstall' : '#certUpload');
  const fqbn = sel.value;
  if (!FW_BOARDS[fqbn]) return;
  logEl.hidden = false;
  if (kind === 'certs' && !certUrls.length && !certPem) { logEl.textContent = 'Add at least one website.'; return; }
  if (!target && hasWebSerial) { if (!(await requestPort({ autoBoard: false }))) return; }
  if (target?.kind !== 'web') { logEl.textContent = 'Connect the board to this computer and choose its port.'; return; }
  busy = true; btn.disabled = true; logEl.textContent = '';
  const line = (m, cls) => { const span = document.createElement('span'); if (cls === 'err') span.className = 'err'; span.textContent = `${m}\n`; logEl.append(span); logEl.scrollTop = logEl.scrollHeight; print(m, cls); };
  if (monitor.open) { await monitor.stop(); await sleep(150); }
  try {
    status(kind === 'firmware' ? 'Updating firmware…' : 'Uploading certificates…');
    const r = await updateModule(kind, { fqbn, port: target.port, api, print: line, setBar, verbose: store.prefs.verboseUpload, askForBootPort, askPermission, version: $('#fwVersion').value, urls: certUrls, pem: certPem });
    if (r.port && r.port !== target.port) setTarget({ kind: 'web', port: r.port, info: r.port.getInfo() }, { autoBoard: false });
    lastBuild = null;
    const msg = kind === 'firmware' ? 'Firmware successfully installed. Upload your sketch again: the updater replaced it.' : 'Certificates uploaded. Upload your sketch again: the uploader replaced it.';
    line(msg);
    toast(msg, { actions: [{ label: 'Upload sketch', primary: true, run: () => { $(kind === 'firmware' ? '#fwDlg' : '#certDlg').close(); upload(); } }] });
  } catch (e) {
    line(e.message, 'err');
    toast(`${kind === 'firmware' ? 'Firmware update' : 'Certificate upload'} failed: ${e.message}`, { kind: 'error' });
  } finally { busy = false; btn.disabled = false; status(''); setBar(null); }
}
$('#fwInstall').onclick = () => runModuleTask('firmware');
$('#certUpload').onclick = () => runModuleTask('certs');

// ================= debugger =================
// Breakpoints live with the sketch: store.breakpoints[sketchId] = [{ file, line, enabled }].
store.breakpoints ||= {};
const bpsOf = (s = cur()) => (store.breakpoints[s.id] ||= []);
let dbg = null, dbgCur = null, dbgTimer = null, dbgPrev = new Map(), dbgWatch = [], bpDecos = new Map(), curDeco = null;
function renderBpDecorations() {
  const s = cur();
  for (const f of s.files) {
    const m = models.get(`${s.id}/${f.name}`); if (!m) continue;
    const list = bpsOf(s).filter((b) => b.file === f.name);
    const decos = list.map((b) => ({ range: new monaco.Range(b.line, 1, b.line, 1), options: { glyphMarginClassName: `solder-bp${b.enabled ? '' : ' off'}`, glyphMarginHoverMessage: { value: b.actual && b.actual !== b.line ? `Breakpoint (moved to line ${b.actual})` : 'Breakpoint' }, stickiness: 1 } }));
    bpDecos.set(m, m.deltaDecorations(bpDecos.get(m) || [], decos));
  }
}
function toggleBreakpoint(file, line) {
  const list = bpsOf();
  const i = list.findIndex((b) => b.file === file && b.line === line);
  if (i >= 0) { list.splice(i, 1); dbg?.clearBreakpoint(file, line); }
  else {
    const b = { file, line, enabled: true };
    if (dbg) b.actual = dbg.setBreakpoint(file, line);
    list.push(b);
  }
  save(); renderBpDecorations(); renderDebug();
}
// Click left of a line number to toggle a breakpoint (and a faint dot on hover), like the IDE.
let hoverDeco = [];
editor.onMouseDown((e) => {
  if (e.target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) return;
  const s = cur(), f = s.files[s.active];
  if (langOf(f.name) !== 'arduino') return;
  toggleBreakpoint(f.name, e.target.position.lineNumber);
});
editor.onMouseMove((e) => {
  const on = e.target.type === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN;
  hoverDeco = editor.deltaDecorations(hoverDeco, on ? [{ range: new monaco.Range(e.target.position.lineNumber, 1, e.target.position.lineNumber, 1), options: { glyphMarginClassName: 'solder-bp-hint' } }] : []);
});
editor.onMouseLeave(() => { hoverDeco = editor.deltaDecorations(hoverDeco, []); });
editor.onDidChangeModel(() => { renderBpDecorations(); showCurrentLine(); });

function showCurrentLine() {
  const m = editor.getModel(); if (!m) return;
  const s = cur(), f = s.files[s.active];
  const here = dbgCur && dbgCur.file === f?.name && !dbg?.running;
  curDeco = editor.deltaDecorations(curDeco || [], here ? [{ range: new monaco.Range(dbgCur.line, 1, dbgCur.line, 1), options: { isWholeLine: true, className: 'solder-cur-line', glyphMarginClassName: 'solder-cur-arrow' } }] : []);
}
function goToFrame(fr) {
  if (!fr?.file) return;
  const s = cur(), i = s.files.findIndex((x) => x.name === fr.file);
  if (i < 0) return;
  dbgCur = { file: fr.file, line: fr.line };
  if (s.active !== i) openFile(i); else showCurrentLine();
  editor.revealLineInCenterIfOutsideViewport(fr.line);
}
function sketchNames() {
  const text = cur().files.map((f) => f.content).join('\n');
  return new Set(dbg.debug.vars.map((v) => v.name).filter((n) => new RegExp(`\\b${n}\\b`).test(text)));
}
function varRows(list, el, key) {
  el.innerHTML = '';
  if (!list.length) { el.innerHTML = '<div class="empty">None</div>'; return; }
  for (const v of list) {
    const k = `${key}:${v.name}`, changed = dbgPrev.has(k) && dbgPrev.get(k) !== v.value;
    dbgPrev.set(k, v.value);
    const row = document.createElement('div'); row.className = `row${changed ? ' changed' : ''}`; row.title = `${v.type}`;
    row.innerHTML = `<span class="n"></span>=<span class="v"></span><span class="t"></span>`;
    $('.n', row).textContent = v.name; $('.v', row).textContent = v.value; $('.t', row).textContent = v.type;
    el.append(row);
  }
}
function renderDebug() {
  // breakpoints list (with or without a session)
  const bl = $('#dbgBps'); bl.innerHTML = '';
  const list = bpsOf();
  if (!list.length) bl.innerHTML = '<div class="empty">Click left of a line number to add one.</div>';
  for (const b of list) {
    const row = document.createElement('div'); row.className = 'row';
    row.innerHTML = '<input type="checkbox"><span class="n"></span><span class="t"></span>';
    $('input', row).checked = b.enabled;
    $('input', row).onchange = (e) => { b.enabled = e.target.checked; dbg?.enableBreakpoint(b.file, b.line, b.enabled); save(); renderBpDecorations(); };
    $('.n', row).textContent = `${b.file}:${b.actual || b.line}`;
    $('.t', row).textContent = '✕'; $('.t', row).style.cursor = 'pointer'; $('.t', row).onclick = () => toggleBreakpoint(b.file, b.line);
    bl.append(row);
  }
  if (!dbg) { ['#dbgVars', '#dbgStack', '#dbgWatch'].forEach((id) => ($(id).innerHTML = '<div class="empty">Not running</div>')); renderPins(); return; }
  const paused = !dbg.running;
  // variables
  const vars = $('#dbgVars'); vars.innerHTML = '';
  if (paused) {
    const locals = dbg.locals();
    const lh = document.createElement('div'); lh.className = 'hd'; lh.textContent = 'Local'; vars.append(lh);
    const ld = document.createElement('div'); vars.append(ld); varRows(locals, ld, 'l');
  }
  const gh = document.createElement('div'); gh.className = 'hd'; gh.textContent = 'Global'; vars.append(gh);
  const gd = document.createElement('div'); vars.append(gd); varRows(dbg.globals(sketchNames()), gd, 'g');
  // watch
  const all = [...(paused ? dbg.locals() : []), ...dbg.globals()];
  varRows(dbgWatch.map((n) => all.find((v) => v.name === n) || { name: n, value: 'not available here', type: '' }), $('#dbgWatch'), 'w');
  [...$('#dbgWatch').children].forEach((row, i) => { if (!row.classList.contains('row')) return; row.oncontextmenu = (e) => { e.preventDefault(); dbgWatch.splice(i, 1); renderDebug(); }; row.title = 'Right-click to remove'; });
  // call stack
  const st = $('#dbgStack'); st.innerHTML = '';
  if (!paused) st.innerHTML = '<div class="empty">Running…</div>';
  else {
    const frames = dbg.frames().filter((fr, i) => i === 0 || fr.fn !== '??');
    frames.forEach((fr, i) => {
      const row = document.createElement('div'); row.className = `row frame${fr.file ? '' : ' lib'}${fr.file && fr.file === dbgCur?.file && fr.line === dbgCur?.line ? ' top' : ''}`;
      row.innerHTML = '<span class="n"></span><span class="t"></span>';
      $('.n', row).textContent = `${fr.isr ? '[interrupt] ' : ''}${fr.fn}`;
      $('.t', row).textContent = fr.file ? `${fr.file}:${fr.line}` : 'no source';
      row.onclick = () => goToFrame(fr);
      st.append(row);
    });
  }
  renderPins();
}
function renderPins() {
  const el = $('#dbgPins');
  const pins = dbg ? dbg.pins() : [...Array(14)].map((_, i) => [`D${i}`, 'input']).concat([...Array(6)].map((_, i) => [`A${i}`, 'input']));
  el.innerHTML = pins.map(([n, st]) => `<div class="pin ${st}" title="${n}: ${st === 'input' ? 'input (not driven)' : st}"><span class="dot"></span><span class="${n === 'D13' ? 'led' : ''}">${n === 'D13' ? 'D13 L' : n}</span></div>`).join('');
}
function debugUi(state) {
  $('#dbgStart').hidden = state !== 'idle';
  $('#dbgCtl').hidden = state === 'idle';
  const running = state === 'running';
  $('#dbgCont').hidden = running; $('#dbgPause').hidden = !running;
  for (const id of ['#dbgOver', '#dbgInto', '#dbgOut']) $(id).disabled = running;
  $('#debugBtn').classList.toggle('active', state !== 'idle');
}
async function startDebug() {
  if (busy) return;
  if (dbg) { stopDebug(); }
  showPanel('debug', { keepOpen: true });
  if (!store.fqbn) { toast('Select a board first.', { kind: 'error', actions: [{ label: 'Select board', primary: true, run: openBoardDialog }] }); return; }
  busy = true; btnBusy('#debugBtn', true);
  $('#dbgStatus').textContent = 'Compiling for debugging…';
  try {
    const s = cur();
    showTab('output'); clearOutput();
    status('Compiling sketch for debugging...'); setBar(0.2);
    const r = await build({ files: Object.fromEntries(s.files.map((f) => [f.name, f.content])), fqbn: store.fqbn, sketchName: s.name, warnings: store.prefs.warnings, debug: true, debugInfo: true });
    showDiagnostics(r);
    if (r.errors?.trim()) printCompilerText(r.errors.trim());
    if (!r.ok) { $('#dbgStatus').textContent = 'The sketch has errors: fix them and start again.'; toast('Compilation error: see the output.', { kind: 'error' }); return; }
    if (r.output?.trim()) print(r.output.trim());
    if (!r.debug || r.debug.mcu !== 'atmega328p') {
      const why = `Debugging ${store.boardName} needs a hardware debug probe, which a browser can’t use. Solder debugs ATmega328P boards (UNO, Nano, Pro Mini, Mini) in a simulator: pick one of those to debug the sketch’s logic.`;
      $('#dbgStatus').textContent = why;
      message('Debugging', `<p>${esc(why)}</p>`);
      return;
    }
    print(`Debugging ${s.name} on a simulated ${store.boardName} (ATmega328P, ${r.debug.fcpu / 1e6} MHz).`, 'dim');
    // serial output goes to the Serial Monitor tab, which shows the simulator while debugging
    monOut.textContent = ''; $('#monitorEmpty').hidden = true;
    $('#sendInput').disabled = false; $('#sendInput').placeholder = `Message (Enter to send to the simulated ${store.boardName})`;
    dbg = new AvrDebugger({
      hex: r.hex, debug: r.debug,
      onSerial: (t) => { monAppend(t); serialLine += t; let i; while ((i = serialLine.indexOf('\n')) >= 0) { plotter.push(serialLine.slice(0, i)); serialLine = serialLine.slice(i + 1); } },
      onRun: () => { debugUi('running'); dbgCur = null; showCurrentLine(); $('#dbgStatus').textContent = 'Running'; renderDebug(); clearInterval(dbgTimer); dbgTimer = setInterval(() => dbg && dbg.running && renderDebug(), 300); },
      onStop: (why) => {
        clearInterval(dbgTimer);
        debugUi('paused');
        const fr = dbg.userFrame();
        dbgCur = fr ? { file: fr.file, line: fr.line } : null;
        const top = dbg.frames()[0];
        $('#dbgStatus').textContent = `Paused ${why === 'breakpoint' ? 'on breakpoint' : why === 'step' ? 'after step' : ''}${fr ? ` at ${fr.file}:${fr.line}` : ''}${top.file ? '' : ` (inside ${top.fn.replace(/\(.*/, '')})`} · ${dbg.registers().ms} ms`;
        if (fr) goToFrame(fr);
        renderDebug();
      },
    });
    serialLine = '';
    for (const b of bpsOf()) { b.actual = dbg.setBreakpoint(b.file, b.line); if (!b.enabled) dbg.enableBreakpoint(b.file, b.line, false); }
    save(); renderBpDecorations();
    showTab('monitor');
    dbg.continue();
  } catch (e) { $('#dbgStatus').textContent = e.message; toast(e.message, { kind: 'error' }); }
  finally { busy = false; btnBusy('#debugBtn', false); status(''); setBar(null); }
}
let serialLine = '';
function stopDebug() {
  if (!dbg) return;
  dbg.stop(); dbg = null; dbgCur = null; clearInterval(dbgTimer); dbgPrev.clear();
  showCurrentLine(); debugUi('idle'); renderDebug();
  $('#dbgStatus').textContent = 'Debugging stopped.';
  monitor.onState(monitor.open);
}
const dbgAct = (fn) => () => { if (dbg && !dbg.running) { dbgCur = null; showCurrentLine(); fn(); } };
$('#dbgStart').onclick = startDebug;
$('#debugBtn').onclick = () => (dbg ? showPanel('debug', { keepOpen: true }) : startDebug());
$('#dbgCont').onclick = dbgAct(() => dbg.continue());
$('#dbgPause').onclick = () => dbg?.pause();
$('#dbgOver').onclick = dbgAct(() => dbg.stepOver());
$('#dbgInto').onclick = dbgAct(() => dbg.stepInto());
$('#dbgOut').onclick = dbgAct(() => dbg.stepOut());
$('#dbgStop').onclick = stopDebug;
$('#dbgRestart').onclick = () => { if (!dbg) return; dbg.stop(); dbg.stopped = false; dbg.reset(); monOut.textContent = ''; dbgPrev.clear(); dbg.continue(); };
$('#dbgWatchForm').onsubmit = (e) => { e.preventDefault(); const n = $('#dbgWatchIn').value.trim(); if (n && !dbgWatch.includes(n)) dbgWatch.push(n); $('#dbgWatchIn').value = ''; renderDebug(); };
// F5 continue / start, F6 pause, F9 breakpoint, F10 over, F11 into, Shift+F11 out, Shift+F5 stop
addEventListener('keydown', (e) => {
  const k = `${e.shiftKey ? 'Shift+' : ''}${e.key}`;
  const map = { F5: () => (dbg ? dbgAct(() => dbg.continue())() : startDebug()), F6: () => dbg?.pause(), F10: dbgAct(() => dbg.stepOver()), F11: dbgAct(() => dbg.stepInto()), 'Shift+F11': dbgAct(() => dbg.stepOut()), 'Shift+F5': stopDebug,
    F9: () => { const s = cur(), f = s.files[s.active]; if (langOf(f.name) === 'arduino') toggleBreakpoint(f.name, editor.getPosition().lineNumber); } };
  if (map[k] && !$('dialog[open]')) { e.preventDefault(); e.stopPropagation(); map[k](); }
}, true);

// ================= programmer: Burn Bootloader / Upload Using Programmer =================
const ispInfoCache = new Map();
function ispInfo(fqbn = store.fqbn) {
  if (!ispInfoCache.has(fqbn)) ispInfoCache.set(fqbn, api(`/api/isp?fqbn=${encodeURIComponent(fqbn)}`).catch((e) => { ispInfoCache.delete(fqbn); throw e; }));
  return ispInfoCache.get(fqbn);
}
const platformOf = (fqbn) => (fqbn || '').split(':').slice(0, 2).join(':');
store.programmers ||= {};
const chosenProgrammer = () => store.programmers[platformOf(store.fqbn)] || null;
function programmerMenu() {
  if (!store.fqbn) return [{ label: 'Select a board first', disabled: true }];
  return ispInfo().then((info) => {
    if (!info.programmers.length) return [{ label: 'No programmers for this board', disabled: true }];
    const cur = chosenProgrammer();
    return info.programmers.map((p) => ({ label: p.name, checked: cur?.id === p.id, run: () => { store.programmers[platformOf(store.fqbn)] = { id: p.id, name: p.name, web: p.web }; save(); } }));
  }, (e) => [{ label: e.message, disabled: true }]);
}
async function programmerTask(kind) {
  if (busy) return;
  const what = kind === 'burn' ? 'burn the bootloader' : 'upload using a programmer';
  if (!store.fqbn) { toast(`Select the board you want to ${what} on (the target, not the programmer).`, { kind: 'error', actions: [{ label: 'Select board', primary: true, run: openBoardDialog }] }); return; }
  const prog = chosenProgrammer();
  if (!prog) { toast('Select a programmer first: Tools › Programmer. For an Arduino running the ArduinoISP example, choose “Arduino as ISP”.', { kind: 'error' }); return; }
  // The port is the programmer's; keep the selected (target) board as it is.
  if (!target && hasWebSerial) { if (!(await requestPort({ autoBoard: false }))) return; }
  if (!target) { openBoardDialog(); return; }
  busy = true; btnBusy(kind === 'burn' ? '#verifyBtn' : '#uploadBtn', true);
  const monitorWasOpen = monitor.open;
  try {
    showTab('output');
    if (kind === 'burn') clearOutput();
    const info = await ispInfo();
    let r;
    if (kind === 'program') { r = await compile(); showTab('output'); }
    status(kind === 'burn' ? 'Burning bootloader...' : 'Uploading using programmer...');
    print(kind === 'burn' ? `Burning bootloader for ${store.boardName} with ${prog.name}...` : `Uploading with ${prog.name}...`, 'dim');
    if (target.kind === 'server') {
      const u = kind === 'burn'
        ? await api('/api/burn-server', { fqbn: store.fqbn, port: target.address, programmer: prog.id })
        : await api('/api/upload-server', { buildId: r.buildId, port: target.address, programmer: prog.id });
      if (u.output) print(u.output, u.ok ? 'dim' : 'err');
      if (!u.ok) throw new Error(kind === 'burn' ? 'Error while burning bootloader: see the output for details.' : 'Upload error: see the output for details.');
    } else {
      if (!info.avr || !info.mcu) throw new Error(`${store.boardName} can’t be programmed this way from the browser.`);
      if (!prog.web) throw new Error(`${prog.name} is a USB programmer that browsers can’t drive. Use an Arduino running the ArduinoISP example and pick “Arduino as ISP”${remote ? '' : ', or plug the programmer into the computer running Solder and choose its port under “Plugged into the server”'}.`);
      let image;
      if (kind === 'burn') {
        if (!info.bootloader) throw new Error(`${store.boardName} has no bootloader to burn.`);
        if (store.prefs.verboseUpload) print(`Bootloader: ${info.bootloader.file}`, 'dim');
        image = parseHex(info.bootloader.hex);
      } else {
        if (!r.hex) throw new Error(`${store.boardName} can’t be programmed this way from the browser.`);
        image = parseHex(r.hex);
      }
      if (monitorWasOpen) { await monitor.stop(); await sleep(150); }
      await ispWeb({ port: target.port, speed: prog.web, kind, mcu: info.mcu, image, bootloader: info.bootloader, print, setBar, verbose: store.prefs.verboseUpload, verify: store.prefs.verify });
    }
    status(''); toast(kind === 'burn' ? 'Done burning bootloader.' : 'Done uploading.');
  } catch (e) {
    status('');
    if (!e.shown) {
      showTab('output'); print(e.message, 'err');
      const msg = kind === 'burn' && !/^Error while burning/.test(e.message) ? `Error while burning bootloader: ${e.message}` : kind === 'program' && !/^Upload error/.test(e.message) ? `Upload error: ${e.message}` : e.message;
      toast(msg, { kind: 'error', actions: [{ label: 'Copy error messages', run: () => navigator.clipboard?.writeText(out.textContent.slice(-4000)) }] });
    }
  } finally { busy = false; btnBusy('#verifyBtn', false); btnBusy('#uploadBtn', false); setBar(null); }
}

async function exportBinary() {
  if (busy) return;
  busy = true;
  try {
    const r = await compile();
    const s = cur(), short = baseFqbn(store.fqbn).replace(/:/g, '.');
    if (r.hex) F.download(`${s.name}.ino.${short}.hex`, r.hex);
    for (const im of r.images || []) F.download(`${s.name}.${im.name}`, new Blob([Uint8Array.from(atob(im.data), (c) => c.charCodeAt(0))]), 'application/octet-stream');
    if (!r.hex && !r.images?.length) throw new Error('This board’s binary can’t be downloaded yet.');
    toast('Compiled binary downloaded.');
  } catch (e) { if (!e.shown) toast(e.message, { kind: 'error' }); }
  finally { busy = false; }
}
$('#verifyBtn').onclick = verify;
$('#uploadBtn').onclick = upload;

// ================= serial monitor + plotter =================
const monOut = $('#monitorOut');
const plotter = new Plotter($('#plot'), $('#plotLegend'));
let monitorAfterUpload = 0;
let atLineStart = true, autoscroll = true, timestamps = false, pending = '', flushQueued = false;
function monAppend(text) {
  pending += text;
  if (flushQueued) return;
  flushQueued = true;
  requestAnimationFrame(() => {
    flushQueued = false;
    monOut.append(pending); pending = '';
    if (monOut.textContent.length > 400000) monOut.textContent = monOut.textContent.slice(-250000);
    if (autoscroll) monOut.scrollTop = monOut.scrollHeight;
    $('#monitorEmpty').hidden = true;
  });
}
const monitor = new Monitor({
  onText(text) {
    if (!timestamps) return monAppend(text);
    let o = '';
    for (const ch of text) {
      if (atLineStart && ch !== '\n' && ch !== '\r') { const t = new Date(); o += `${t.toLocaleTimeString([], { hour12: false })}.${String(t.getMilliseconds()).padStart(3, '0')} -> `; atLineStart = false; }
      o += ch; if (ch === '\n') atLineStart = true;
    }
    monAppend(o);
  },
  onLine(line) { plotter.push(line); },
  onState(open) {
    $('#monitorEmpty').hidden = open || !!monOut.textContent;
    $('#sendInput').disabled = !open;
    $('#sendInput').placeholder = open ? `Message (Enter to send message to '${store.boardName || 'board'}' on '${portText(target)}')` : 'Not connected. Select a board and a port to connect automatically.';
  },
});
async function startMonitor(baud = +$('#baudSel').value) {
  if (!target) { if (!(await requestPort())) return; }
  if (target.kind === 'server') { toast('The Serial Monitor works with boards plugged into this computer. Pick one with “Connect a new board”.', { kind: 'error' }); return; }
  if (busy) { monitorAfterUpload = baud; status('The Serial Monitor connects when the upload finishes.'); return; }
  try { await monitor.start(target.port, baud); }
  catch (e) { toast(`Couldn’t open the port: ${/already open|in use|InvalidState/i.test(`${e.name} ${e.message}`) ? 'it is in use by another program or tab.' : e.message}`, { kind: 'error' }); }
}
async function openMonitor(tab = 'monitor') {
  showTab(tab);
  if (!monitor.open) await startMonitor();
  if (tab === 'monitor' && monitor.open) $('#sendInput').focus();
}
$('#monitorBtn').onclick = () => openMonitor('monitor');
$('#plotterBtn').onclick = () => openMonitor('plotter');
$('#baudSel').value = String(store.baud);
$('#eolSel').value = store.eol;
$('#baudSel').onchange = async () => { store.baud = +$('#baudSel').value; save(); if (monitor.open) { await monitor.stop(); startMonitor(store.baud); } };
$('#eolSel').onchange = () => { store.eol = $('#eolSel').value; save(); };
$('#scrollToggle').onclick = (e) => { autoscroll = !autoscroll; e.currentTarget.classList.toggle('on', autoscroll); };
$('#tsToggle').onclick = (e) => { timestamps = !timestamps; e.currentTarget.classList.toggle('on', timestamps); };
$('#clearMonitor').onclick = () => { monOut.textContent = ''; };
$('#clearPlot').onclick = () => plotter.clear();
$('#plotPause').onclick = (e) => { plotter.paused = !plotter.paused; e.currentTarget.textContent = plotter.paused ? 'Start' : 'Stop'; };
$('#plotInterp').onchange = (e) => { plotter.interpolate = e.target.checked; plotter.dirty = true; };
$('#sendForm').onsubmit = async (e) => {
  e.preventDefault();
  const eol = { '\\n': '\n', '\\r': '\r', '\\r\\n': '\r\n' }[$('#eolSel').value] || '';
  if (dbg) { dbg.sendSerial($('#sendInput').value + eol); $('#sendInput').value = ''; return; }
  try { await monitor.send($('#sendInput').value + eol); $('#sendInput').value = ''; } catch (err) { toast(err.message, { kind: 'error' }); }
};

// ================= side panels =================
function showPanel(name, { keepOpen = false } = {}) {
  const sp = $('#sidepanel');
  if (store.panel === name && !sp.hidden && !keepOpen) { sp.hidden = true; $('#sideSplitter').hidden = true; store.panel = null; }
  else {
    store.panel = name; sp.hidden = false; $('#sideSplitter').hidden = false;
    $('#spTitle').textContent = { sketchbook: 'Sketchbook', boards: 'Boards Manager', libraries: 'Library Manager', search: 'Search', debug: 'Debug' }[name];
    $$('.sp-body').forEach((b) => b.classList.toggle('active', b.dataset.for === name));
    ({ sketchbook: renderSketches, boards: searchCores, libraries: searchLibs, search: () => $('#findInput').focus() })[name]?.();
  }
  $$('#activity [data-panel]').forEach((b) => b.classList.toggle('active', !sp.hidden && b.dataset.panel === store.panel));
  save();
}
$$('#activity [data-panel]').forEach((b) => (b.onclick = () => showPanel(b.dataset.panel)));
$('#activity [data-action=preferences]').onclick = () => openPrefs();
$('#spClose').onclick = () => showPanel(store.panel);
$('#sidepanel').style.width = `${store.sideW}px`;
$('#sideSplitter').onpointerdown = (e) => {
  const sp = e.currentTarget; sp.setPointerCapture(e.pointerId);
  const x0 = e.clientX, w0 = $('#sidepanel').offsetWidth;
  sp.onpointermove = (ev) => { $('#sidepanel').style.width = `${Math.max(220, Math.min(560, w0 + ev.clientX - x0))}px`; };
  sp.onpointerup = () => { sp.onpointermove = null; store.sideW = $('#sidepanel').offsetWidth; save(); };
};

async function watchJob(job, card, done) {
  const pre = card.querySelector('pre') || card.appendChild(document.createElement('pre'));
  for (;;) {
    const j = await api(`/api/job?id=${job.id}`).catch(() => null);
    if (!j) break;
    pre.textContent = j.log.slice(-10).join('\n') || `${j.label}…`; pre.scrollTop = pre.scrollHeight;
    if (j.status !== 'running') {
      toast(j.status === 'done' ? j.label.replace('Installing', 'Successfully installed').replace('Removing', 'Successfully uninstalled') : `${j.label} failed${j.error ? `: ${j.error}` : ''}`, { kind: j.status === 'done' ? '' : 'error' });
      done?.(j.status === 'done'); break;
    }
    await sleep(900);
  }
}
/** From a missing #include: install the library it names, or look for it. */
async function findLibrary({ header, lib }) {
  showPanel('libraries', { keepOpen: true });
  $('#libSearch').value = lib || header.replace(/\.\w+$/, ''); $('#libType').value = ''; $('#libTopic').value = '';
  await searchLibs();
  if (!lib) return;
  const card = [...$('#libList').children].find((c) => $('h5', c)?.textContent === lib);
  if (card) watchJob(await api('/api/libs/install', { name: lib }), card, (ok) => { if (ok) searchLibs(); });
}
let installedLibs = [];
async function refreshInstalledLibs() { try { installedLibs = (await api(`/api/libs/installed?fqbn=${encodeURIComponent(store.fqbn || '')}`)).libs; } catch {} return installedLibs; }
let libSeq = 0;
function versionSelect(versions, current) {
  const sel = document.createElement('select'); sel.className = 'field-sm'; sel.title = 'Version';
  for (const v of versions) { const o = document.createElement('option'); o.value = v; o.textContent = v; sel.append(o); }
  if (current && versions.includes(current)) sel.value = current;
  return sel;
}
function managerButton(label, cls, onclick) { const b = document.createElement('button'); b.className = cls; b.textContent = label; b.onclick = onclick; return b; }
async function searchLibs() {
  const seq = ++libSeq;
  const list = $('#libList'); list.innerHTML = '<p class="note">Loading…</p>';
  try {
    const q = $('#libSearch').value.trim(), type = $('#libType').value, topic = $('#libTopic').value;
    await refreshInstalledLibs();
    let libs;
    if ((!q && !type && !topic) || type === 'Installed') {
      libs = installedLibs.filter((l) => !q || l.name.toLowerCase().includes(q.toLowerCase())).map((l) => ({ ...l, installed: l.version, versions: [] }));
    } else libs = (await api(`/api/libs/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}&topic=${encodeURIComponent(topic)}`)).libs;
    if (seq !== libSeq) return;
    list.innerHTML = '';
    if (!q && !type && !topic) list.insertAdjacentHTML('beforeend', '<p class="note">Search above to find and install libraries. Installed now:</p>');
    if (!libs.length) list.insertAdjacentHTML('beforeend', `<p class="note">${q || type || topic ? 'No libraries found.' : 'No libraries installed yet.'}</p>`);
    for (const l of libs) {
      const card = document.createElement('div'); card.className = 'card';
      card.innerHTML = '<h5></h5><div class="by"></div><p></p><div class="act"></div>';
      $('h5', card).textContent = l.name;
      $('.by', card).innerHTML = `${l.author ? `by ${esc(l.author)}` : ''}${l.installed ? ` <span class="ver">${esc(l.installed)} installed</span>` : ''}`;
      $('p', card).innerHTML = `<b>${esc(l.sentence || '')}</b> ${esc((l.paragraph || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''))}`;
      if (l.website) { const a = document.createElement('a'); a.className = 'more-info'; a.href = l.website; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'More info'; $('p', card).after(a); }
      const act = $('.act', card);
      const inc = installedLibs.find((x) => x.name === l.name);
      if (inc) act.append(managerButton('Include', 'btn-secondary', () => includeLib(inc)));
      const spacer = document.createElement('span'); spacer.className = 'grow'; act.append(spacer);
      const vs = l.versions?.length ? versionSelect(l.versions, l.installed || l.version) : null;
      const install = (version) => async (e) => {
        const b = e.currentTarget; b.disabled = true; b.textContent = 'Installing…';
        try { watchJob(await api('/api/libs/install', { name: l.name, version }), card, () => { examplesCache = null; searchLibs(); }); }
        catch (err) { b.disabled = false; b.textContent = 'Install'; toast(err.message, { kind: 'error' }); }
      };
      if (vs && (!l.installed || l.installed !== vs.value || l.installed !== l.version)) {
        act.append(vs);
        const label = () => (!l.installed ? 'Install' : vs.value === l.version && l.installed !== l.version ? 'Update' : vs.value === l.installed ? '' : 'Install');
        const b = managerButton(label() || 'Install', 'btn-primary', (e) => install(vs.value)(e));
        vs.onchange = () => { b.textContent = label() || 'Installed'; b.disabled = !label(); };
        b.disabled = !label(); if (!label()) b.textContent = 'Installed';
        act.append(b);
      }
      if (isLocal() ? inc?.removable : !remote && l.installed && inc?.location === 'user') {
        act.append(managerButton('Remove', 'btn-secondary', async (e) => {
          const b = e.currentTarget;
          if ((await message('Uninstall library', `Do you want to uninstall <b>${esc(l.name)}</b>?`, [{ label: 'No', value: 'no' }, { label: 'Yes', value: 'yes', primary: true }])) !== 'yes') return;
          b.disabled = true; watchJob(await api('/api/libs/uninstall', { name: l.name }), card, () => { examplesCache = null; searchLibs(); });
        }));
      }
      if (act.children.length === 1) act.remove();
      list.append(card);
    }
  } catch (e) { list.innerHTML = `<p class="note warn">${esc(e.message)}</p>`; }
}
let libT;
$('#libSearch').oninput = () => { clearTimeout(libT); libT = setTimeout(searchLibs, 400); };
$('#libSearchForm').onsubmit = (e) => { e.preventDefault(); searchLibs(); };
$('#libType').onchange = searchLibs;
$('#libTopic').onchange = searchLibs;
function includeLib(lib) {
  const m = editor.getModel(); const text = m.getValue();
  const lines = (lib.includes?.length ? lib.includes : [`${lib.name}.h`]).filter((h) => !text.includes(`<${h}>`)).map((h) => `#include <${h}>\n`).join('');
  if (!lines) return toast(`${lib.name} is already included.`);
  let at = 1;
  text.split('\n').forEach((l, i) => { if (/^\s*#include/.test(l)) at = i + 2; });
  editor.pushUndoStop();
  editor.executeEdits('include', [{ range: new monaco.Range(at, 1, at, 1), text: lines }]);
  editor.pushUndoStop();
  editor.revealLine(at); toast(`Included ${lib.name}.`);
}
const CORE_TYPES = { 'Arduino Certified': 'Arduino Certified', 'Arduino@Heart': 'Arduino@Heart' };
async function searchCores() {
  const list = $('#coreList'); list.innerHTML = '<p class="note">Loading…</p>';
  try {
    const type = $('#coreType').value;
    let { cores } = await api(`/api/cores?q=${encodeURIComponent($('#coreSearch').value.trim())}`);
    if (type === 'Updatable') cores = cores.filter((c) => c.installed && c.installed !== c.latest);
    else if (type) cores = cores.filter((c) => c.types.includes(CORE_TYPES[type] || type));
    cores.sort((a, b) => (b.installed ? 1 : 0) - (a.installed ? 1 : 0));
    list.innerHTML = remote ? '<p class="note">Board packages are shared by everyone using Solder here. Installed ones work right away.</p>' : '';
    if (!cores.length) list.insertAdjacentHTML('beforeend', '<p class="note">No board packages found.</p>');
    for (const c of cores) {
      const card = document.createElement('div'); card.className = 'card';
      card.innerHTML = '<h5></h5><div class="by"></div><p></p><div class="act"></div>';
      $('h5', card).textContent = c.name;
      $('.by', card).innerHTML = `by ${esc(c.maintainer || '')}${c.installed ? ` <span class="ver">${esc(c.installed)} installed</span>` : ''}`;
      $('p', card).innerHTML = `Boards included in this package:<br>${esc(c.boards.join(', '))}${c.boards.length >= 12 ? '…' : ''}`;
      if (c.website) { const a = document.createElement('a'); a.className = 'more-info'; a.href = c.website; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'More info'; $('p', card).after(a); }
      const act = $('.act', card);
      if (!remote) {
        const spacer = document.createElement('span'); spacer.className = 'grow'; act.append(spacer);
        const vs = versionSelect(c.versions.length ? c.versions : [c.latest], c.installed || c.latest);
        const job = (url, body) => async (e) => {
          const b = e.currentTarget || e; b.disabled = true; b.textContent = url.endsWith('uninstall') ? 'Removing…' : 'Installing…';
          try { watchJob(await api(url, body()), card, () => { boards = []; boardInfoCache.clear(); ispInfoCache.clear(); searchCores(); }); }
          catch (err) { toast(err.message, { kind: 'error' }); searchCores(); }
        };
        const ib = managerButton('', 'btn-primary', job('/api/cores/install', () => ({ id: c.id, version: vs.value })));
        const sync = () => { const v = vs.value; ib.hidden = v === c.installed; ib.textContent = !c.installed ? 'Install' : v === c.latest ? 'Update' : 'Install'; };
        vs.onchange = sync; sync();
        act.append(vs, ib);
        if (c.installed) act.append(managerButton('Remove', 'btn-secondary', async (e) => {
          const btn = e.currentTarget;
          if ((await message('Uninstall platform', `Do you want to uninstall <b>${esc(c.name)}</b>?`, [{ label: 'No', value: 'no' }, { label: 'Yes', value: 'yes', primary: true }])) !== 'yes') return;
          job('/api/cores/uninstall', () => ({ id: c.id }))(btn);
        }));
      } else act.remove();
      list.append(card);
    }
  } catch (e) { list.innerHTML = `<p class="note warn">${esc(e.message)}</p>`; }
}
$('#coreType').onchange = () => searchCores();
let coreT;
$('#coreSearch').oninput = () => { clearTimeout(coreT); coreT = setTimeout(searchCores, 400); };
$('#coreSearchForm').onsubmit = (e) => { e.preventDefault(); searchCores(); };

// Search in the sketch
function findInSketch() {
  const q = $('#findInput').value; const ul = $('#findResults'); ul.innerHTML = '';
  if (!q) return;
  const s = cur(); const cs = $('#findCase').checked, word = $('#findWord').checked;
  const src = `${word ? '\\b' : ''}${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${word ? '\\b' : ''}`;
  let total = 0;
  s.files.forEach((f, fi) => {
    const hits = [];
    f.content.split('\n').forEach((l, li) => { const m = new RegExp(src, cs ? '' : 'i').exec(l); if (m) hits.push({ li, l, col: m.index }); });
    if (!hits.length) return;
    total += hits.length;
    ul.insertAdjacentHTML('beforeend', `<li class="fh">${esc(f.name)} (${hits.length})</li>`);
    for (const h of hits.slice(0, 200)) {
      const li = document.createElement('li'); li.className = 'hit';
      li.innerHTML = `${h.li + 1}: ${esc(h.l.trim()).replace(new RegExp(src, cs ? 'g' : 'gi'), (x) => `<mark>${x}</mark>`)}`;
      li.onclick = () => revealDiag(fi, h.li + 1, h.col + 1);
      ul.append(li);
    }
  });
  if (!total) ul.innerHTML = '<li class="fh" style="font-weight:400">No results.</li>';
}
$('#findForm').onsubmit = (e) => { e.preventDefault(); findInSketch(); };
$('#findInput').oninput = findInSketch; $('#findCase').onchange = findInSketch; $('#findWord').onchange = findInSketch;

// ================= examples =================
let examplesCache = null;
let examplesLoading = null;
async function examples() {
  if (examplesCache) return examplesCache;
  examplesLoading ||= api('/api/examples').then((d) => (examplesCache = d)).finally(() => { examplesLoading = null; });
  return examplesLoading;
}
function treeItems(list) {
  const root = { kids: new Map(), leaves: [] };
  for (const e of list) {
    let node = root;
    for (const p of e.path) { if (!node.kids.has(p)) node.kids.set(p, { kids: new Map(), leaves: [] }); node = node.kids.get(p); }
    node.leaves.push(e);
  }
  const conv = (node) => [
    ...[...node.kids].map(([label, n]) => ({ label, items: () => conv(n) })),
    ...node.leaves.map((e) => ({ label: e.name, run: () => openExample(e.ref) })),
  ];
  return conv(root);
}
async function openExample(ref) {
  try {
    const ex = await api(`/api/example?ref=${encodeURIComponent(ref)}`);
    const name = uniqueName(ex.name);
    const s = addSketch(name, Object.entries(ex.files).map(([n, c], i) => ({ name: i === 0 ? `${name}.ino` : n, content: c })));
    selectSketch(s.id);
  } catch (e) { toast(e.message, { kind: 'error' }); }
}

// ================= auto format =================
async function autoFormat() {
  const m = editor.getModel(); if (!m) return;
  const f = cur().files[cur().active];
  if (/\.(txt|md)$/.test(f.name)) return;
  try {
    const { code } = await api('/api/format', { code: m.getValue(), file: f.name });
    if (code === m.getValue()) { status('No changes made by Auto Format.'); setTimeout(() => status(''), 2500); return; }
    const pos = editor.getPosition();
    editor.pushUndoStop();
    editor.executeEdits('format', [{ range: m.getFullModelRange(), text: code }]);
    editor.pushUndoStop();
    editor.setPosition(pos);
    status('Auto Format finished.'); setTimeout(() => status(''), 2500);
  } catch (e) { toast(e.message, { kind: 'error' }); }
}

// ================= preferences =================
function applyPrefs() {
  const p = store.prefs;
  document.body.className = p.theme === 'dark' ? 'theme-dark' : 'theme-light';
  monaco.editor.setTheme(p.theme === 'dark' ? 'arduino-dark' : 'arduino-light');
  editor.updateOptions({ fontSize: p.font, minimap: { enabled: p.minimap }, quickSuggestions: p.quick });
  plotter.dirty = true; plotter.legendDirty = true;
}
function openPrefs() {
  const p = store.prefs;
  $('#prefFont').value = p.font; $('#prefTheme').value = p.theme; $('#prefVerboseCompile').checked = p.verboseCompile; $('#prefVerboseUpload').checked = p.verboseUpload;
  $('#prefWarnings').value = p.warnings; $('#prefVerify').checked = p.verify; $('#prefAutosave').checked = p.autosave; $('#prefQuick').checked = p.quick; $('#prefMinimap').checked = p.minimap;
  $('#prefUrlsRow').hidden = remote;
  prefUrls = null;
  if (!remote) api('/api/config/urls').then((r) => { prefUrls = r.urls.join('\n'); $('#prefUrls').value = prefUrls; }).catch(() => {});
  $('#prefsDlg').showModal();
}
let prefUrls = null;
$('#prefsOk').onclick = () => {
  Object.assign(store.prefs, {
    font: Math.max(9, Math.min(28, +$('#prefFont').value || 14)), theme: $('#prefTheme').value, verboseCompile: $('#prefVerboseCompile').checked, verboseUpload: $('#prefVerboseUpload').checked,
    warnings: $('#prefWarnings').value, verify: $('#prefVerify').checked, autosave: $('#prefAutosave').checked, quick: $('#prefQuick').checked, minimap: $('#prefMinimap').checked,
  });
  lastBuild = null; save(); applyPrefs(); $('#prefsDlg').close();
  const urls = $('#prefUrls').value.trim();
  if (!remote && prefUrls != null && urls !== prefUrls.trim()) {
    status('Updating the boards index…');
    api('/api/config/urls', { urls: urls.split(/\s+/).filter(Boolean) })
      .then(() => { boards = []; status(''); toast('Boards manager URLs saved. New board packages are in the Boards Manager.'); })
      .catch((e) => { status(''); toast(e.message, { kind: 'error' }); });
  }
};
const fontStep = (d) => { store.prefs.font = Math.max(9, Math.min(28, store.prefs.font + d)); save(); applyPrefs(); };

// ================= help =================
function boardInfoDialog() {
  if (!target) return toast('Select a port first.', { kind: 'error', actions: [{ label: 'Select board', run: openBoardDialog }] });
  const i = target.info || {};
  message('Board Info', target.kind === 'server'
    ? `<table><tr><td>Port</td><td>${esc(target.address)}</td></tr><tr><td>Board</td><td>${esc(target.label || '')}</td></tr></table>`
    : `<table><tr><td>BN</td><td>${esc(usbBoard(i) ? USB[usbKey(i)][0] : 'Unknown board')}</td></tr><tr><td>VID</td><td>0x${(i.usbVendorId ?? 0).toString(16).toUpperCase().padStart(4, '0')}</td></tr><tr><td>PID</td><td>0x${(i.usbProductId ?? 0).toString(16).toUpperCase().padStart(4, '0')}</td></tr><tr><td>USB chip</td><td>${esc(usbName(i))}</td></tr></table><p class="small">Browsers don’t share a board’s serial number.</p>`);
}
function shortcuts() {
  const rows = [['Verify / Compile', 'Ctrl+R'], ['Upload', 'Ctrl+U'], ['Save', 'Ctrl+S'], ['Save As', 'Shift+Ctrl+S'], ['Open', 'Ctrl+O'], ['New Sketch', 'Alt+Ctrl+N'], ['New Tab', 'Shift+Ctrl+N'], ['Auto Format', 'Ctrl+T'], ['Auto Format (when Ctrl+T opens a tab)', 'Shift+Alt+F'], ['Comment / Uncomment', 'Ctrl+/'], ['Go to Line', 'Ctrl+L'], ['Find', 'Ctrl+F'], ['Serial Monitor', 'Shift+Ctrl+M'], ['Serial Plotter', 'Shift+Ctrl+L'], ['Manage Libraries', 'Shift+Ctrl+I'], ['Boards Manager', 'Shift+Ctrl+B'], ['Export Compiled Binary', 'Alt+Ctrl+S'], ['Upload Using Programmer', 'Shift+Ctrl+U'], ['Go to Definition', 'F12 or Ctrl+click'], ['Find All References', 'Shift+F12'], ['Rename Symbol', 'F2'], ['Go to Symbol in File', 'Shift+Ctrl+O'], ['Font Size', 'Ctrl+= / Ctrl+-']];
  message('Keyboard Shortcuts', `<table>${rows.map(([a, k]) => `<tr><td>${a}</td><td><kbd>${esc(keyLabel(k))}</kbd></td></tr>`).join('')}</table>`);
}
function gettingStarted() {
  message('Getting Started', `<ol style="padding-left:18px;margin:0">
  <li>Plug your board into this computer with a USB <b>data</b> cable.</li>
  <li>Click the board selector in the toolbar, then <b>Connect a new board</b>, and pick it in Chrome’s list. Official Arduino boards are recognised; for clones (CH340, CP210x) choose the board type yourself.</li>
  <li>Open an example (File › Examples › 01.Basics › Blink) or write your own sketch.</li>
  <li>Click <b>Verify</b> to compile, then <b>Upload</b>.</li>
  <li>Open the <b>Serial Monitor</b> to see what <code>Serial.println()</code> prints.</li></ol>
  <p><b>If an upload fails:</b> check the board type and port, try another USB cable, and close other programs or tabs using the port. Old Nano clones are detected automatically. Leonardo and Micro boards ask you to allow them once more the first time.</p>
  <p>Works in Chrome and Edge on Windows, Mac, Linux and Chromebooks.</p>`);
}

// ================= menus =================
const openUrl = (url) => window.open(url, '_blank', 'noopener');
function boardMenu() {
  if (!boards.length) return loadBoards().then(() => boardMenu());
  const items = [{ label: 'Boards Manager…', key: 'Shift+Ctrl+B', run: () => showPanel('boards') }, 'sep'];
  const groups = new Map();
  for (const b of boards) { if (!groups.has(b.platform)) groups.set(b.platform, []); groups.get(b.platform).push(b); }
  for (const [g, list] of groups) items.push({ label: g, items: list.map((b) => ({ label: b.name, checked: baseFqbn(store.fqbn) === b.fqbn, run: () => setBoard(b.fqbn, b.name) })) });
  if (!boards.length) items.push({ header: 'Loading boards…' });
  return items;
}
let knownPorts = [];
function portMenu() {
  const items = [{ header: 'Serial ports' }];
  for (const p of knownPorts) { const info = p.getInfo(); items.push({ label: `${usbName(info)} (USB ${usbKey(info)})`, checked: target?.port === p, run: () => setTarget({ kind: 'web', port: p, info }) }); }
  for (const p of serverPortsCache) items.push({ label: `${p.address}${p.boards[0] ? ` (${p.boards[0].name})` : ''} · server`, checked: target?.kind === 'server' && target.address === p.address, run: () => setTarget({ kind: 'server', address: p.address, label: p.boards[0]?.name || p.label }) });
  if (!knownPorts.length && !serverPortsCache.length) items.push({ label: 'No ports allowed yet', disabled: true });
  items.push('sep', { label: 'Connect a new board…', run: requestPort, disabled: !hasWebSerial });
  return items;
}
function optionMenus() {
  const info = store.fqbn && boardInfoCache.get(baseFqbn(store.fqbn))?.resolved;
  if (!info) return [];
  const chosen = optsOf(store.fqbn);
  return info.options.map((o) => {
    const sel = o.values.find((v) => (chosen[o.option] ? chosen[o.option] === v.value : v.selected)) || o.values[0];
    return { label: `${o.label}: "${sel?.label || ''}"`, items: o.values.map((v) => ({ label: v.label, checked: v === sel, run: () => { const c = optsOf(store.fqbn); if (v.selected) delete c[o.option]; else c[o.option] = v.value; setBoard(withOpts(baseFqbn(store.fqbn), c), store.boardName); } })) };
  });
}
async function warmMenus() {
  webPorts().then((p) => { knownPorts = p; });
  if (!remote) serverPorts();
  loadBoards().catch(() => {});
  if (store.fqbn) boardInfo(store.fqbn).catch(() => {});
  refreshInstalledLibs();
  examples().catch(() => {});
}
$('#menus').addEventListener('pointerenter', warmMenus);
$('#menus').addEventListener('pointerdown', warmMenus);

const ed = (id) => () => { editor.focus(); editor.trigger('menu', id, null); };
const clip = (cmd) => async () => {
  editor.focus();
  if (cmd === 'paste') { try { const t = await navigator.clipboard.readText(); editor.executeEdits('paste', [{ range: editor.getSelection(), text: t }]); } catch { toast('Use Ctrl+V to paste (the browser blocked menu paste).'); } return; }
  editor.trigger('menu', cmd === 'cut' ? 'editor.action.clipboardCutAction' : 'editor.action.clipboardCopyAction', null);
};
function addZipLibrary() {
  if (remote && !isLocal()) { message('Add .ZIP Library', '<p>Libraries from .zip files can only be added on the computer running Solder, because the library folder is shared by everyone using it here.</p><p>Most libraries are in the <b>Library Manager</b> (Tools › Manage Libraries), which works here.</p>'); return; }
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.zip';
  i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      let bin = ''; for (let k = 0; k < buf.length; k += 0x8000) bin += String.fromCharCode(...buf.subarray(k, k + 0x8000));
      showPanel('libraries');
      const card = document.createElement('div'); card.className = 'card'; card.innerHTML = `<h5>${esc(f.name)}</h5>`;
      $('#libList').prepend(card);
      const job = await api('/api/libs/zip', { name: f.name.replace(/\.zip$/i, ''), data: btoa(bin) });
      watchJob(job, card, (ok) => { if (ok) { examplesCache = null; refreshInstalledLibs(); toast('Library installed. Return to the "Include Library" menu to use it.'); } });
    } catch (e) { toast(e.message, { kind: 'error' }); }
  };
  pickWithInput(i);
}
async function addFilesToSketch() {
  const picked = await new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.ino,.h,.hpp,.c,.cpp,.cc'; i.onchange = () => res([...i.files]); i.click(); });
  if (!picked.length) return;
  const s = cur();
  for (const f of (await F.readFileList(picked)).filter((x) => x.text != null)) {
    const name = f.path.split('/').pop();
    const ex = s.files.find((x) => x.name === name);
    if (ex) { ex.content = f.text; models.get(`${s.id}/${name}`)?.setValue(f.text); } else s.files.push({ name, content: f.text });
  }
  save(); renderTabs(); toast('Files added to the sketch.');
}
buildMenuBar($('#menus'), [
  { label: 'File', items: () => [
    { label: 'New Sketch', key: 'Alt+Ctrl+N', run: newSketch },
    { label: 'Open…', key: 'Ctrl+O', run: openFiles },
    { label: 'Open Folder…', run: openFolder },
    { label: 'Open from Link…', run: () => openLink() },
    { label: 'Open Recent', items: () => store.recent.map((id) => store.sketches.find((s) => s.id === id)).filter(Boolean).map((s) => ({ label: s.name, run: () => selectSketch(s.id) })) },
    { label: 'Sketchbook', items: () => [{ label: 'Show Sketchbook', run: () => showPanel('sketchbook') }, 'sep', ...store.sketches.slice(0, 40).map((s) => ({ label: s.name, checked: s.id === store.current, run: () => selectSketch(s.id) }))] },
    { label: 'Examples', items: () => {
      const build = (ex) => [{ header: 'Built-in examples' }, ...treeItems(ex.builtin), ...(ex.libs.length ? ['sep', ...treeItems(ex.libs)] : [])];
      return examplesCache ? build(examplesCache) : examples().then(build);
    } },
    'sep',
    { label: 'Save', key: 'Ctrl+S', run: saveSketch },
    { label: 'Save As…', key: 'Shift+Ctrl+S', run: () => saveAs(false) },
    { label: canSaveToDisk ? 'Save to Computer…' : 'Save to Computer (download)', run: () => saveAs(true) },
    { label: 'Download Sketch (.zip)', run: () => archiveSketch() },
    'sep',
    { label: 'Preferences…', key: 'Ctrl+,', run: openPrefs },
    ...(CONFIG.back ? ['sep', { label: 'Back to Games', run: () => (location.href = CONFIG.back) }] : []),
  ] },
  { label: 'Edit', items: () => [
    { label: 'Undo', key: 'Ctrl+Z', run: ed('undo') },
    { label: 'Redo', key: 'Shift+Ctrl+Z', run: ed('redo') },
    'sep',
    { label: 'Cut', key: 'Ctrl+X', run: clip('cut') },
    { label: 'Copy', key: 'Ctrl+C', run: clip('copy') },
    { label: 'Copy for Forum (Markdown)', run: () => { const s = cur(), f = s.files[s.active]; navigator.clipboard?.writeText(`\`\`\`cpp\n${f.content}\n\`\`\``); toast('Copied as Markdown.'); } },
    { label: 'Paste', key: 'Ctrl+V', run: clip('paste') },
    { label: 'Select All', key: 'Ctrl+A', run: ed('editor.action.selectAll') },
    'sep',
    { label: 'Go to Line…', key: 'Ctrl+L', run: ed('editor.action.gotoLine') },
    'sep',
    { label: 'Comment/Uncomment', key: 'Ctrl+/', run: ed('editor.action.commentLine') },
    { label: 'Increase Indent', key: 'Tab', run: ed('editor.action.indentLines') },
    { label: 'Decrease Indent', key: 'Shift+Tab', run: ed('editor.action.outdentLines') },
    { label: 'Auto Format', key: 'Ctrl+T', run: autoFormat },
    'sep',
    { label: 'Increase Font Size', key: 'Ctrl+=', run: () => fontStep(1) },
    { label: 'Decrease Font Size', key: 'Ctrl+-', run: () => fontStep(-1) },
    'sep',
    { label: 'Find', key: 'Ctrl+F', run: ed('actions.find') },
    { label: 'Find Next', key: 'Ctrl+G', run: ed('editor.action.nextMatchFindAction') },
    { label: 'Find Previous', key: 'Shift+Ctrl+G', run: ed('editor.action.previousMatchFindAction') },
    { label: 'Replace', key: 'Alt+Ctrl+F', run: ed('editor.action.startFindReplaceAction') },
    { label: 'Search in Sketch', run: () => showPanel('search') },
  ] },
  { label: 'Sketch', items: () => [
    { label: 'Verify/Compile', key: 'Ctrl+R', run: verify },
    { label: 'Upload', key: 'Ctrl+U', run: upload },
    { label: 'Upload Using Programmer', key: 'Shift+Ctrl+U', run: () => programmerTask('program') },
    { label: 'Export Compiled Binary', key: 'Alt+Ctrl+S', run: exportBinary },
    'sep',
    { label: 'Optimize for Debugging', checked: !!store.debugOpt, run: () => { store.debugOpt = !store.debugOpt; lastBuild = null; save(); } },
    'sep',
    { label: 'Include Library', items: () => {
      const plat = installedLibs.filter((l) => l.location !== 'user'), user = installedLibs.filter((l) => l.location === 'user');
      return [
        { label: 'Manage Libraries…', key: 'Shift+Ctrl+I', run: () => showPanel('libraries') },
        { label: 'Add .ZIP Library…', run: addZipLibrary },
        'sep',
        ...(plat.length ? [{ header: 'Arduino libraries' }, ...plat.map((l) => ({ label: l.name, run: () => includeLib(l) }))] : []),
        ...(user.length ? [{ header: 'Contributed libraries' }, ...user.map((l) => ({ label: l.name, run: () => includeLib(l) }))] : []),
      ];
    } },
    { label: 'Add File…', run: addFilesToSketch },
    { label: 'New Tab', key: 'Shift+Ctrl+N', run: newTab },
  ] },
  { label: 'Tools', items: () => [
    { label: 'Auto Format', key: 'Ctrl+T', run: autoFormat },
    { label: 'Archive Sketch', run: () => archiveSketch() },
    { label: 'Manage Libraries…', key: 'Shift+Ctrl+I', run: () => showPanel('libraries') },
    { label: 'Serial Monitor', key: 'Shift+Ctrl+M', run: () => openMonitor('monitor') },
    { label: 'Serial Plotter', key: 'Shift+Ctrl+L', run: () => openMonitor('plotter') },
    'sep',
    { label: `Board: "${store.boardName || 'none'}"`, items: boardMenu },
    ...optionMenus(),
    { label: `Port${target ? `: "${portText(target)}"` : ''}`, items: portMenu },
    { label: 'Get Board Info', run: boardInfoDialog },
    'sep',
    { label: 'Firmware Updater', run: () => moduleTask('firmware') },
    { label: 'Upload SSL Root Certificates', run: () => moduleTask('certs') },
    'sep',
    { label: `Programmer${chosenProgrammer() ? `: "${chosenProgrammer().name}"` : ''}`, items: programmerMenu },
    { label: 'Burn Bootloader', run: () => programmerTask('burn') },
  ] },
  { label: 'Help', items: () => [
    { label: 'Getting Started', run: gettingStarted },
    { label: 'Environment', run: () => openUrl('https://docs.arduino.cc/software/ide-v2/tutorials/getting-started-ide-v2/') },
    { label: 'Troubleshooting', run: () => openUrl('https://support.arduino.cc/hc/en-us/sections/360003198300') },
    { label: 'Reference', run: () => openUrl('https://docs.arduino.cc/language-reference/') },
    { label: 'Find in Reference', run: () => { const w = editor.getModel()?.getWordAtPosition(editor.getPosition()); openUrl(`https://docs.arduino.cc/search/?q=${encodeURIComponent(w?.word || '')}`); } },
    { label: 'Keyboard Shortcuts', run: shortcuts },
    'sep',
    { label: 'Frequently Asked Questions', run: () => openUrl('https://support.arduino.cc/hc/en-us') },
    { label: 'Visit Arduino.cc', run: () => openUrl('https://www.arduino.cc/') },
    'sep',
    { label: 'About Solder', run: () => message('About Solder', '<p>Solder is a web Arduino IDE: write sketches here, compile them on the server with <code>arduino-cli</code>, and upload over USB with Web Serial.</p><p class="small">Built-in examples are Arduino’s own (CC0). Editor: Monaco. ESP uploads: esptool-js. Arduino is a trademark of Arduino SA; Solder is not affiliated with Arduino.</p>') },
  ] },
]);

// ================= keyboard =================
const KEYS = [
  ['Ctrl+R', verify], ['Ctrl+U', upload], ['Shift+Ctrl+U', () => programmerTask('program')], ['Ctrl+S', saveSketch], ['Shift+Ctrl+S', () => saveAs(false)], ['Ctrl+O', openFiles], ['Alt+Ctrl+N', newSketch],
  ['Shift+Ctrl+N', newTab], ['Ctrl+T', autoFormat], ['Shift+Alt+F', autoFormat], ['Shift+Ctrl+M', () => openMonitor('monitor')], ['Shift+Ctrl+L', () => openMonitor('plotter')],
  ['Shift+Ctrl+I', () => showPanel('libraries')], ['Shift+Ctrl+B', () => showPanel('boards')], ['Alt+Ctrl+S', exportBinary], ['Ctrl+,', openPrefs], ['Ctrl+=', () => fontStep(1)], ['Ctrl+-', () => fontStep(-1)],
  ['Ctrl+L', ed('editor.action.gotoLine')], ['Alt+Ctrl+ArrowLeft', () => { const s = cur(); openFile((s.active - 1 + s.files.length) % s.files.length); }], ['Alt+Ctrl+ArrowRight', () => { const s = cur(); openFile((s.active + 1) % s.files.length); }],
];
const KEYMAP = new Map(KEYS.map(([k, fn]) => [k.toUpperCase(), fn]));
addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey || (e.altKey && e.shiftKey))) return;
  // Use the physical key so Alt/Option combinations work on a Mac.
  const key = e.code?.startsWith('Key') ? e.code.slice(3) : e.code?.startsWith('Digit') ? e.code.slice(5) : ({ Equal: '=', Minus: '-', Comma: ',', Slash: '/' }[e.code] || e.key);
  const k = `${e.shiftKey ? 'SHIFT+' : ''}${e.altKey ? 'ALT+' : ''}${e.metaKey || e.ctrlKey ? 'CTRL+' : ''}${key}`.toUpperCase();
  const fn = KEYMAP.get(k);
  if (fn && !$('dialog[open]')) { e.preventDefault(); e.stopPropagation(); closeMenus(); fn(); }
}, true);

// ================= layout =================
const panel = $('#panel');
panel.style.height = `${store.panelH}px`;
$('#splitter').onpointerdown = (e) => {
  const sp = e.currentTarget; sp.classList.add('drag'); sp.setPointerCapture(e.pointerId);
  const y0 = e.clientY, h0 = panel.offsetHeight;
  sp.onpointermove = (ev) => { panel.style.height = `${Math.max(60, Math.min(innerHeight - 200, h0 + y0 - ev.clientY))}px`; };
  sp.onpointerup = () => { sp.classList.remove('drag'); sp.onpointermove = null; store.panelH = panel.offsetHeight; save(); plotter.dirty = true; };
};
$('#panelMax').onclick = () => {
  const max = innerHeight - 220;
  panel.style.height = `${panel.offsetHeight >= max - 4 ? store.panelH : max}px`;
  plotter.dirty = true;
};
if (CONFIG.back) { const a = $('#backLink'); a.hidden = false; a.href = CONFIG.back; }

// ================= server health =================
let serverDown = false;
async function health() {
  const el = $('#statusServer');
  try {
    const h = await api('/api/health');
    serverDown = !h.ok;
    remote = !!h.remote;
  } catch { serverDown = true; if (CONFIG.list) remote = true; }
  // UNO-class boards build in the browser, so a missing server only matters for the others.
  const matters = serverDown && !LOCAL_BOARD.test(store.fqbn || '');
  el.textContent = matters ? `No server for ${store.boardName}` : '';
  el.title = matters ? 'This board’s compiler runs on the Solder server, which isn’t reachable. UNO, Nano, Mega, Leonardo and Micro build in the browser.' : '';
  el.classList.toggle('down', matters);
}

// ================= start =================
applyPrefs();
showTab('output');
renderSketches();
openFile(cur().active || 0);
renderBoardSel();
monitor.onState(false);
renderDebug();
if (store.panel) { const p = store.panel; store.panel = null; showPanel(p); }
autoConnect().catch(() => {});
health().catch(() => {});
setInterval(health, 60000);
warmMenus();
if (LOCAL_BOARD.test(store.fqbn || '') && CONFIG.list) setTimeout(() => ccCall('warm').catch(() => {}), 1200);
// ?open=<link> opens code from a link (GitHub file or folder, gist, raw .ino or .zip).
const openParam = new URLSearchParams(location.search).get('open');
if (openParam) openLink(openParam);
window.solder = { store, compile, api, monitor, plotter, upload, setTarget, editor, importFiles, toast, startDebug, debugger: () => dbg, toggleBreakpoint };
