import { SerialLink, parseHex, sleep } from './flash/link.js';
import { flashStk500v1, flashStk500v2, flashAvr109 } from './flash/avr.js';
import { flashEsp } from './flash/esp.js';
import { Monitor, parseValues } from './monitor.js';
import { registerArduino } from './arduino-lang.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hasWebSerial = 'serial' in navigator;
let lastBuild = null; // { key, result } of the last good compile
let uploading = false;

// ---------------- storage ----------------
const KEY = 'solder.v1';
const BLANK = 'void setup() {\n  // put your setup code here, to run once:\n\n}\n\nvoid loop() {\n  // put your main code here, to run repeatedly:\n\n}\n';
const store = JSON.parse(localStorage.getItem(KEY) || 'null') || { sketches: [], current: null, fqbn: null, boardName: null, baud: 9600, panelH: 240 };
const save = () => localStorage.setItem(KEY, JSON.stringify(store));
const uid = () => Math.random().toString(36).slice(2, 10);
const today = () => new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }).replace(' ', '');
function newSketch(name, files) {
  const s = { id: uid(), name, files: files || [{ name: `${name}.ino`, content: BLANK }], active: 0, updated: Date.now() };
  store.sketches.unshift(s); store.current = s.id; save();
  return s;
}
const cur = () => store.sketches.find((s) => s.id === store.current);
function uniqueName(base) {
  const names = new Set(store.sketches.map((s) => s.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base}_${i}`)) return `${base}_${i}`;
}
const cleanSketchName = (s) => s.trim().replace(/\.ino$/i, '').replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, '_$1').slice(0, 60);
if (!store.sketches.length) newSketch(`sketch_${new Date().toLocaleString('en', { month: 'short' }).toLowerCase()}${new Date().getDate()}a`);
if (!cur()) store.current = store.sketches[0].id;

// ---------------- api ----------------
// Served by server.mjs, the API is on the same address. Hosted elsewhere (config.js sets
// SOLDER_CONFIG.list), the compiler is reached through whichever feed server address answers.
const CONFIG = window.SOLDER_CONFIG || {};
if (CONFIG.back) {
  const a = document.createElement('a');
  a.href = CONFIG.back; a.className = 'back'; a.title = 'Back to games'; a.setAttribute('aria-label', 'Back to games');
  a.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>';
  document.querySelector('.topbar').prepend(a);
}
let apiBase = CONFIG.list ? null : '';
let remote = false;
let finding = null;
const timed = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
async function findApi() {
  if (apiBase !== null) return apiBase;
  finding ||= (async () => {
    try {
      const d = await (await timed(fetch(`${CONFIG.list}?v=${Math.floor(Date.now() / 20000)}`, { cache: 'no-store' }), 6000)).json();
      const list = (Array.isArray(d.feeds) ? d.feeds : []).filter((u) => typeof u === 'string' && /^wss:\/\/[a-z0-9.-]+\/feed\/$/.test(u)).map((u) => u.replace(/^wss/, 'https').replace(/feed\/$/, 'arduino'));
      const ok = await Promise.all(list.map((b) => timed(fetch(`${b}/api/health`, { cache: 'no-store' }), 6000).then((r) => r.ok).catch(() => false)));
      const pick = list.find((_, i) => ok[i]);
      if (!pick) throw new Error('The compiler is offline right now. Try again in a minute.');
      apiBase = pick;
      return pick;
    } finally { finding = null; }
  })();
  return finding;
}
async function api(path, body) {
  const base = await findApi();
  let r;
  try { r = await fetch(base + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); }
  catch (e) { if (CONFIG.list) apiBase = null; throw new Error('Can’t reach the compiler. Check your connection and try again.'); }
  if (CONFIG.list && r.status >= 500 && r.status !== 503) apiBase = null;
  const j = await r.json().catch(() => ({ error: `Server error ${r.status}` }));
  if (!r.ok) throw new Error(j.error || `Server error ${r.status}`);
  return j;
}

// ---------------- small UI helpers ----------------
let toastTimer;
function toast(msg, kind = '') {
  const t = $('#toast'); t.textContent = msg; t.className = `toast ${kind}`; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), kind === 'error' ? 6000 : 3200);
}
const status = (m) => ($('#statusMsg').textContent = m);
function ask(title, value = '', hint = '') {
  const d = $('#askDlg');
  $('#askTitle').textContent = title; $('#askInput').value = value; $('#askHint').textContent = hint;
  d.showModal(); $('#askInput').select();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'ok' ? $('#askInput').value.trim() : null), { once: true }));
}
function menu(x, y, items) {
  $$('.menu').forEach((m) => m.remove());
  const m = document.createElement('div'); m.className = 'menu';
  for (const [label, fn, cls] of items) {
    const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls;
    b.onclick = () => { m.remove(); fn(); }; m.append(b);
  }
  document.body.append(m);
  m.style.left = `${Math.min(x, innerWidth - m.offsetWidth - 8)}px`; m.style.top = `${Math.min(y, innerHeight - m.offsetHeight - 8)}px`;
  setTimeout(() => addEventListener('pointerdown', (e) => { if (!m.contains(e.target)) m.remove(); }, { once: true }));
}
document.addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]'); if (open) { e.preventDefault(); openDialog(open.dataset.open); }
  const close = e.target.closest('[data-close]'); if (close) close.closest('dialog').close();
});
const dialogInit = {};
function openDialog(id) {
  $$('dialog[open]').forEach((d) => d.id !== id && d.close());
  const d = $(`#${id}`); if (!d.open) d.showModal();
  dialogInit[id]?.();
}

// ---------------- output console ----------------
const out = $('#output');
function print(text, cls = '') {
  const span = document.createElement('span'); if (cls) span.className = cls;
  span.textContent = text.endsWith('\n') ? text : `${text}\n`;
  out.append(span); out.scrollTop = out.scrollHeight;
}
function showTab(name) {
  $$('.ptab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `${name}View`));
  $('.monitor-controls').style.visibility = name === 'output' ? 'hidden' : 'visible';
  if (name === 'plotter') drawPlot();
}
$$('.ptab').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
showTab('output');
function setProgress(frac, label) {
  const w = $('#progressWrap');
  if (frac == null) { w.hidden = true; return; }
  w.hidden = false; $('#progressBar').style.width = `${Math.round(frac * 100)}%`;
  $('#progressText').textContent = `${label || ''} ${Math.round(frac * 100)}%`;
}

// ---------------- editor ----------------
let monaco, editor;
const models = new Map(); // `${sketchId}/${file}` -> model
await new Promise((res) => {
  window.require.config({ paths: { vs: new URL('vendor/monaco/vs', location.href).href.replace(/\/$/, '') } });
  window.require(['vs/editor/editor.main'], () => res());
});
monaco = window.monaco;
monaco.editor.defineTheme('solder', {
  base: 'vs-dark', inherit: true,
  rules: [
    { token: 'comment', foreground: '7d776e', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'e38b4f' },
    { token: 'number', foreground: 'b9d98c' },
    { token: 'string', foreground: 'e6c07b' },
    { token: 'type', foreground: '7fb2e8' },
    { token: 'keyword.directive', foreground: 'c993d6' },
  ],
  colors: {
    'editor.background': '#15171b', 'editor.foreground': '#e7e3dc', 'editorLineNumber.foreground': '#4a4f57',
    'editorLineNumber.activeForeground': '#a9a49b', 'editor.lineHighlightBackground': '#1c1f24', 'editorCursor.foreground': '#f0a571',
    'editor.selectionBackground': '#e38b4f40', 'editorIndentGuide.background1': '#24282e', 'editorWidget.background': '#1b1e23',
    'editorSuggestWidget.background': '#1b1e23', 'editorSuggestWidget.selectedBackground': '#2e2a25',
  },
});
registerArduino(monaco);
editor = monaco.editor.create($('#editor'), {
  theme: 'solder', fontFamily: 'JetBrains Mono, SF Mono, Menlo, monospace', fontSize: 13.5, lineHeight: 21,
  minimap: { enabled: false }, automaticLayout: true, tabSize: 2, scrollBeyondLastLine: false, padding: { top: 12 },
  smoothScrolling: true, cursorSmoothCaretAnimation: 'on', renderLineHighlight: 'all', fixedOverflowWidgets: true,
  bracketPairColorization: { enabled: true }, guides: { bracketPairs: true },
});
editor.onDidChangeCursorPosition((e) => ($('#cursorPos').textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`));

const langOf = (f) => (/\.(md|txt)$/.test(f) ? 'plaintext' : 'cpp');
function modelFor(s, file) {
  const k = `${s.id}/${file.name}`;
  let m = models.get(k);
  if (!m) {
    m = monaco.editor.createModel(file.content, langOf(file.name));
    let t;
    m.onDidChangeContent(() => {
      file.content = m.getValue(); s.updated = Date.now();
      clearTimeout(t); t = setTimeout(() => { save(); renderSketches(); }, 400);
      monaco.editor.setModelMarkers(m, 'gcc', []);
    });
    models.set(k, m);
  }
  return m;
}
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
function renderTabs() {
  const s = cur(); const box = $('#fileTabs'); box.innerHTML = '';
  s.files.forEach((f, i) => {
    const t = document.createElement('div'); t.className = `ftab${i === s.active ? ' active' : ''}`;
    t.innerHTML = `<span>${esc(f.name)}</span>${i ? '<span class="x" title="Close and delete this file"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></span>' : ''}`;
    t.onclick = (e) => {
      if (e.target.closest('.x')) return removeFile(i);
      openFile(i);
    };
    t.ondblclick = () => i && renameFile(i);
    box.append(t);
  });
}
async function addFile() {
  const name = await ask('New file', '', 'For example helpers.h, motor.cpp or extra.ino');
  if (!name) return;
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.\-]*\.(ino|h|hpp|c|cpp|cc)$/.test(name)) return toast('Use a name ending in .ino, .h, .c or .cpp', 'error');
  const s = cur(); if (s.files.some((f) => f.name === name)) return toast('That file already exists', 'error');
  s.files.push({ name, content: name.endsWith('.h') ? `#pragma once\n\n` : '' }); save(); openFile(s.files.length - 1);
}
async function renameFile(i) {
  const s = cur(); const f = s.files[i];
  const name = await ask('Rename file', f.name);
  if (!name || name === f.name) return;
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.\-]*\.(ino|h|hpp|c|cpp|cc)$/.test(name)) return toast('Use a name ending in .ino, .h, .c or .cpp', 'error');
  models.get(`${s.id}/${f.name}`)?.dispose(); models.delete(`${s.id}/${f.name}`);
  f.name = name; save(); openFile(i);
}
function removeFile(i) {
  const s = cur(); const f = s.files[i];
  if (f.content.trim() && !confirmInline(`Delete ${f.name}?`)) return;
  models.get(`${s.id}/${f.name}`)?.dispose(); models.delete(`${s.id}/${f.name}`);
  s.files.splice(i, 1); save(); openFile(Math.min(s.active, s.files.length - 1));
}
// A second click within 3 seconds confirms; no blocking browser dialogs.
let pendingConfirm = null;
function confirmInline(msg) {
  if (pendingConfirm === msg) { pendingConfirm = null; return true; }
  pendingConfirm = msg; toast(`${msg} Click again to confirm.`);
  setTimeout(() => { if (pendingConfirm === msg) pendingConfirm = null; }, 3000);
  return false;
}
$('#addFileBtn').onclick = addFile;

// ---------------- sketchbook ----------------
function renderSketches() {
  const q = $('#sketchSearch').value.toLowerCase();
  const ul = $('#sketchList'); ul.innerHTML = '';
  for (const s of store.sketches) {
    if (q && !s.name.toLowerCase().includes(q)) continue;
    const li = document.createElement('li'); if (s.id === store.current) li.className = 'active';
    const when = new Date(s.updated);
    const meta = Date.now() - s.updated < 864e5 ? when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : when.toLocaleDateString([], { month: 'short', day: 'numeric' });
    li.innerHTML = `<span class="s-main"><span class="s-name">${esc(s.name)}</span><span class="s-meta">${s.files.length} file${s.files.length > 1 ? 's' : ''} · ${meta}</span></span><span class="icon s-more" title="More"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></span>`;
    li.onclick = (e) => {
      if (e.target.closest('.s-more')) {
        const r = e.target.closest('.s-more').getBoundingClientRect();
        return menu(r.left, r.bottom + 4, [
          ['Rename', () => renameSketch(s)],
          ['Duplicate', () => { const c = newSketch(uniqueName(`${s.name}_copy`), s.files.map((f, i) => ({ name: i === 0 ? `${uniqueName(`${s.name}_copy`)}.ino` : f.name, content: f.content }))); selectSketch(c.id); }],
          ['Download', () => downloadSketch(s)],
          ['Delete', () => deleteSketch(s), 'danger'],
        ]);
      }
      selectSketch(s.id);
    };
    li.ondblclick = () => renameSketch(s);
    ul.append(li);
  }
}
function selectSketch(id) {
  const s = cur(); if (s && editor.getModel()) viewStates.set(`${s.id}/${s.files[s.active]?.name}`, editor.saveViewState());
  store.current = id; save(); renderSketches(); openFile(cur().active || 0);
  lastBuild = null;
}
async function renameSketch(s) {
  const raw = await ask('Rename sketch', s.name, 'Letters, numbers and underscores');
  if (!raw) return;
  const name = cleanSketchName(raw); if (!name || name === s.name) return;
  if (store.sketches.some((x) => x.name === name)) return toast('A sketch with that name exists', 'error');
  const main = s.files[0];
  models.get(`${s.id}/${main.name}`)?.dispose(); models.delete(`${s.id}/${main.name}`);
  main.name = `${name}.ino`; s.name = name; save(); renderSketches(); if (s.id === store.current) openFile(s.active);
}
function deleteSketch(s) {
  if (!confirmInline(`Delete sketch ${s.name}?`)) return;
  s.files.forEach((f) => { models.get(`${s.id}/${f.name}`)?.dispose(); models.delete(`${s.id}/${f.name}`); });
  store.sketches = store.sketches.filter((x) => x !== s);
  if (!store.sketches.length) newSketch(uniqueName('sketch'));
  if (store.current === s.id) store.current = store.sketches[0].id;
  save(); selectSketch(store.current); toast(`Deleted ${s.name}`);
}
$('#newSketchBtn').onclick = () => { const s = newSketch(uniqueName(`sketch_${today().toLowerCase()}`)); selectSketch(s.id); };
$('#sketchSearch').oninput = renderSketches;
$('#importInput').onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  const loaded = await Promise.all(files.map(async (f) => ({ name: f.name.replace(/[^A-Za-z0-9_.\-]/g, '_'), content: await f.text() })));
  loaded.sort((a, b) => (b.name.endsWith('.ino') ? 1 : 0) - (a.name.endsWith('.ino') ? 1 : 0));
  if (!loaded[0].name.endsWith('.ino')) return toast('Include at least one .ino file', 'error');
  const name = uniqueName(cleanSketchName(loaded[0].name));
  loaded[0].name = `${name}.ino`;
  const s = newSketch(name, loaded); selectSketch(s.id); toast(`Opened ${name}`);
};

// Zip writer (stored, no compression) for multi-file downloads.
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function zip(entries) {
  const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
  for (const { name, content } of entries) {
    const nameB = enc.encode(name), data = enc.encode(content), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nameB.length, true);
    parts.push(new Uint8Array(h.buffer), nameB, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nameB.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), nameB);
    offset += 30 + nameB.length + data.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, size, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
function downloadSketch(s = cur()) {
  const a = document.createElement('a');
  if (s.files.length === 1) { a.href = URL.createObjectURL(new Blob([s.files[0].content], { type: 'text/plain' })); a.download = s.files[0].name; }
  else { a.href = URL.createObjectURL(zip(s.files.map((f) => ({ name: `${s.name}/${f.name}`, content: f.content })))); a.download = `${s.name}.zip`; }
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('#downloadBtn').onclick = () => downloadSketch();

// ---------------- boards ----------------
let boards = [];
let pickedBoard = null; // { fqbn, name, options }
function setBoard(fqbn, name) {
  store.fqbn = fqbn; store.boardName = name; save();
  $('#boardName').textContent = name || 'Choose a board';
  $('#statusBoard').textContent = fqbn ? fqbn : '';
  lastBuild = null;
}
setBoard(store.fqbn, store.boardName);
const baseFqbn = (f) => (f || '').split(':').slice(0, 3).join(':');
function renderBoardList() {
  const q = $('#boardSearch').value.toLowerCase();
  const ul = $('#boardList'); ul.innerHTML = '';
  let group = null;
  const list = boards.filter((b) => !q || b.name.toLowerCase().includes(q) || b.fqbn.toLowerCase().includes(q));
  if (!list.length) ul.innerHTML = '<li class="empty">No installed board matches. Try Boards Manager.</li>';
  for (const b of list) {
    if (b.platform !== group) { group = b.platform; const g = document.createElement('li'); g.className = 'group'; g.textContent = group; ul.append(g); }
    const li = document.createElement('li');
    if (pickedBoard && baseFqbn(pickedBoard.fqbn) === b.fqbn) li.className = 'active';
    li.innerHTML = `<span>${esc(b.name)}</span><span class="sub">${esc(b.fqbn)}</span>`;
    li.onclick = () => pickBoard(b.fqbn, b.name);
    li.ondblclick = () => $('#boardOk').click();
    ul.append(li);
  }
}
async function pickBoard(fqbn, name) {
  pickedBoard = { fqbn, name, options: [] };
  renderBoardList();
  const box = $('#boardOptions'); box.innerHTML = `<h5>${esc(name)}</h5><p class="muted small">Loading options…</p>`;
  try {
    const d = await api(`/api/board?fqbn=${encodeURIComponent(fqbn)}`);
    pickedBoard.options = d.options;
    const chosen = Object.fromEntries((store.fqbn || '').split(':')[3]?.split(',').map((kv) => kv.split('=')) || []);
    box.innerHTML = `<h5>${esc(name)}</h5><p class="how">${uploadHow(fqbn)}</p>`;
    for (const o of d.options) {
      const lab = document.createElement('label'); lab.textContent = o.label;
      const sel = document.createElement('select'); sel.dataset.option = o.option;
      for (const v of o.values) {
        const op = document.createElement('option'); op.value = v.value; op.textContent = v.label;
        op.selected = baseFqbn(store.fqbn) === fqbn && chosen[o.option] ? chosen[o.option] === v.value : v.selected;
        sel.append(op);
      }
      lab.append(sel); box.append(lab);
    }
    if (!d.options.length) box.insertAdjacentHTML('beforeend', '<p class="muted small">This board has no extra options.</p>');
  } catch (e) { box.innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
}
function uploadHow(fqbn) {
  if (/^arduino:avr:/.test(fqbn)) return 'Uploads straight from the browser over USB.';
  if (/^esp(32|8266):/.test(fqbn)) return 'Uploads straight from the browser over USB (esptool).';
  return 'This board uploads through the server: plug it into the machine running Solder.';
}
dialogInit.boardDlg = async () => {
  $('#boardSearch').value = '';
  pickedBoard = store.fqbn ? { fqbn: baseFqbn(store.fqbn), name: store.boardName, options: [] } : null;
  try { boards = (await api('/api/boards')).boards; } catch (e) { toast(e.message, 'error'); }
  renderBoardList();
  if (pickedBoard) pickBoard(pickedBoard.fqbn, pickedBoard.name);
  setTimeout(() => $('#boardSearch').focus(), 30);
};
$('#boardSearch').oninput = renderBoardList;
$('#boardOk').onclick = () => {
  if (!pickedBoard) return toast('Pick a board from the list');
  const opts = $$('#boardOptions select').map((s) => `${s.dataset.option}=${s.value}`);
  setBoard(opts.length ? `${pickedBoard.fqbn}:${opts.join(',')}` : pickedBoard.fqbn, pickedBoard.name);
  $('#boardDlg').close(); toast(`Board: ${pickedBoard.name}`);
};
$('#boardBtn').onclick = () => openDialog('boardDlg');

// ---------------- ports ----------------
// target: { kind: 'web', port, info } or { kind: 'server', address, label }
let target = null;
let lastWebInfo = null;
const USB_NAMES = {
  '2341:0043': ['Arduino UNO', 'arduino:avr:uno'], '2341:0001': ['Arduino UNO', 'arduino:avr:uno'], '2a03:0043': ['Arduino UNO', 'arduino:avr:uno'], '2341:0243': ['Arduino UNO', 'arduino:avr:uno'],
  '2341:0010': ['Arduino Mega 2560', 'arduino:avr:mega'], '2341:0042': ['Arduino Mega 2560', 'arduino:avr:mega'], '2a03:0042': ['Arduino Mega 2560', 'arduino:avr:mega'],
  '2341:8036': ['Arduino Leonardo', 'arduino:avr:leonardo'], '2341:0036': ['Arduino Leonardo (upload mode)', 'arduino:avr:leonardo'],
  '2341:8037': ['Arduino Micro', 'arduino:avr:micro'], '2341:0037': ['Arduino Micro (upload mode)', 'arduino:avr:micro'],
  '1a86:7523': ['USB serial (CH340)'], '1a86:55d4': ['USB serial (CH9102)'], '10c4:ea60': ['USB serial (CP210x)'], '0403:6001': ['USB serial (FTDI)'],
  '303a:1001': ['ESP32-S3 / C3 USB'], '303a:0002': ['ESP32-S2 USB'],
};
const BOARD_NAMES = { 'arduino:avr:uno': 'Arduino UNO', 'arduino:avr:mega': 'Arduino Mega or Mega 2560', 'arduino:avr:leonardo': 'Arduino Leonardo', 'arduino:avr:micro': 'Arduino Micro' };
const usbKey = (info) => `${(info.usbVendorId ?? 0).toString(16).padStart(4, '0')}:${(info.usbProductId ?? 0).toString(16).padStart(4, '0')}`;
const portLabel = (info) => (info?.usbVendorId != null ? (USB_NAMES[usbKey(info)]?.[0] || `USB device ${usbKey(info)}`) : 'Serial port');
function setTarget(t) {
  target = t;
  const dot = $('#portDot');
  dot.className = `dot${t ? (t.kind === 'server' ? ' server' : ' on') : ''}`;
  $('#portName').textContent = t ? (t.kind === 'server' ? `Server: ${t.label}` : portLabel(t.info)) : 'Connect a board';
  if (t?.kind === 'web') {
    lastWebInfo = t.info;
    const guess = USB_NAMES[usbKey(t.info)]?.[1];
    if (guess && baseFqbn(store.fqbn) !== guess) {
      if (!store.fqbn) { setBoard(guess, BOARD_NAMES[guess]); toast(`Found ${portLabel(t.info)}: board set`); }
      else toast(`This looks like ${portLabel(t.info)}. Board is set to ${store.boardName}.`);
    }
  }
}
async function renderPorts() {
  const ul = $('#webPorts'); ul.innerHTML = '';
  if (!hasWebSerial) { $('#noWebSerial').hidden = false; $('#addPortBtn').hidden = true; }
  else {
    const ports = await navigator.serial.getPorts();
    if (!ports.length) ul.innerHTML = '<li class="empty">No boards allowed yet.</li>';
    for (const p of ports) {
      const info = p.getInfo();
      const li = document.createElement('li'); if (target?.port === p) li.className = 'active';
      li.innerHTML = `<span>${esc(portLabel(info))}</span><span class="sub">${info.usbVendorId != null ? usbKey(info) : ''}</span>`;
      li.onclick = () => { setTarget({ kind: 'web', port: p, info }); $('#portDlg').close(); };
      ul.append(li);
    }
  }
  if (!remote) renderServerPorts();
}
async function renderServerPorts() {
  const ul = $('#serverPorts'); ul.innerHTML = '<li class="empty">Looking…</li>';
  try {
    const { ports } = await api('/api/ports');
    ul.innerHTML = ports.length ? '' : '<li class="empty">Nothing plugged into the server.</li>';
    for (const p of ports) {
      const li = document.createElement('li'); if (target?.kind === 'server' && target.address === p.address) li.className = 'active';
      const label = p.boards[0]?.name || p.label;
      li.innerHTML = `<span>${esc(label)}</span><span class="sub">${esc(p.address)}</span>`;
      li.onclick = () => {
        setTarget({ kind: 'server', address: p.address, label });
        if (p.boards[0] && baseFqbn(store.fqbn) !== p.boards[0].fqbn) setBoard(p.boards[0].fqbn, p.boards[0].name);
        $('#portDlg').close();
      };
      ul.append(li);
    }
  } catch (e) { ul.innerHTML = `<li class="empty">${esc(e.message)}</li>`; }
}
dialogInit.portDlg = () => { $('#serverPortsBox').hidden = remote; renderPorts(); };
$('#portBtn').onclick = () => openDialog('portDlg');
$('#refreshServerPorts').onclick = renderServerPorts;
$('#addPortBtn').onclick = async () => {
  try {
    const p = await navigator.serial.requestPort();
    setTarget({ kind: 'web', port: p, info: p.getInfo() }); $('#portDlg').close();
  } catch (e) { if (e.name !== 'NotFoundError') toast(e.message, 'error'); }
};
if (hasWebSerial) {
  navigator.serial.addEventListener('disconnect', (e) => {
    if (target?.kind === 'web' && target.port === e.target && !uploading) { setTarget(null); $('#portName').textContent = `${portLabel(lastWebInfo)} (unplugged)`; }
  });
  navigator.serial.addEventListener('connect', (e) => {
    if (!target && lastWebInfo && usbKey(e.target.getInfo()) === usbKey(lastWebInfo) && !uploading) setTarget({ kind: 'web', port: e.target, info: e.target.getInfo() });
  });
  navigator.serial.getPorts().then((ports) => { if (ports.length === 1) setTarget({ kind: 'web', port: ports[0], info: ports[0].getInfo() }); });
} else {
  const b = $('#banner'); b.hidden = false;
  b.textContent = 'This browser can’t upload over USB. Open Solder in Chrome or Edge on a computer, or plug boards into the server and pick them under Port.';
}

// ---------------- compile ----------------
const buildKey = () => JSON.stringify([store.fqbn, cur().files]);
function clearMarkers() { for (const m of models.values()) monaco.editor.setModelMarkers(m, 'gcc', []); }
function showDiagnostics(result) {
  clearMarkers();
  const s = cur(); const byFile = {};
  for (const d of result.diagnostics || []) (byFile[d.file] ||= []).push(d);
  for (const [file, ds] of Object.entries(byFile)) {
    const f = s.files.find((x) => x.name === file); if (!f) continue;
    const sev = { error: monaco.MarkerSeverity.Error, warning: monaco.MarkerSeverity.Warning, note: monaco.MarkerSeverity.Info };
    monaco.editor.setModelMarkers(modelFor(s, f), 'gcc', ds.map((d) => ({ startLineNumber: d.line, startColumn: d.col, endLineNumber: d.line, endColumn: d.col + 1e3, message: d.message, severity: sev[d.severity] ?? sev.error })));
  }
}
function printErrors(text) {
  const s = cur();
  for (const line of text.split('\n')) {
    const m = line.match(/^([\w.\-]+):(\d+):(\d+)?:? ?(error|warning|note|fatal error)/);
    const f = m && s.files.findIndex((x) => x.name === m[1]);
    if (m && f >= 0) {
      const a = document.createElement('a'); a.className = 'diag'; a.textContent = `${line}\n`;
      if (m[4] === 'warning') a.style.color = 'var(--yellow)';
      a.onclick = () => { openFile(f); editor.revealLineInCenter(+m[2]); editor.setPosition({ lineNumber: +m[2], column: +(m[3] || 1) }); editor.focus(); };
      out.append(a);
    } else print(line, /error/i.test(line) ? 'err' : /warning/i.test(line) ? 'warnl' : 'info');
  }
  out.scrollTop = out.scrollHeight;
}
async function compile({ quiet } = {}) {
  if (!store.fqbn) { openDialog('boardDlg'); throw new Error('Choose a board first.'); }
  const key = buildKey();
  if (lastBuild?.key === key && lastBuild.result.ok) return lastBuild.result;
  const s = cur();
  showTab('output');
  if (!quiet) out.textContent = '';
  print(`Compiling ${s.name} for ${store.boardName}…`, 'info');
  status('Compiling…');
  const files = Object.fromEntries(s.files.map((f) => [f.name, f.content]));
  const r = await api('/api/compile', { files, fqbn: store.fqbn, sketchName: s.name });
  showDiagnostics(r);
  if (r.errors?.trim()) printErrors(r.errors.trim());
  if (!r.ok) { status('Compile failed'); throw Object.assign(new Error('Compilation failed. See the errors above.'), { shown: true }); }
  if (r.output?.trim()) print(r.output.trim());
  print(`Done compiling in ${r.seconds.toFixed(1)} s.`, 'ok');
  status('Compiled');
  lastBuild = { key, result: r };
  return r;
}

// ---------------- upload ----------------
const busy = (btn, on) => btn.classList.toggle('busy', on);
async function verify() {
  if (uploading) return;
  busy($('#verifyBtn'), true);
  try { lastBuild = null; await compile(); }
  catch (e) { if (!e.shown) { print(e.message, 'err'); toast(e.message, 'error'); } }
  finally { busy($('#verifyBtn'), false); }
}
async function chooseWebPort() {
  if (!hasWebSerial) throw new Error('This browser can’t reach USB. Use Chrome or Edge, or plug the board into the server.');
  const p = await navigator.serial.requestPort();
  setTarget({ kind: 'web', port: p, info: p.getInfo() });
}
async function upload() {
  if (uploading) return;
  // Ask for a port before compiling, while the click still counts as a user gesture.
  if (!target) {
    try { await chooseWebPort(); }
    catch (e) { if (e.name !== 'NotFoundError') toast(e.message, 'error'); else openDialog('portDlg'); return; }
  }
  uploading = true; busy($('#uploadBtn'), true);
  const wasMonitoring = monitor.open; const baud = +$('#baudSel').value;
  try {
    const r = await compile();
    if (target.kind === 'server') {
      print(`Uploading through the server to ${target.address}…`, 'info'); status('Uploading…');
      setProgress(0.5, 'Uploading');
      if (wasMonitoring) await monitor.stop();
      const u = await api('/api/upload-server', { buildId: r.buildId, port: target.address });
      if (u.output) print(u.output, u.ok ? '' : 'err');
      if (!u.ok) throw Object.assign(new Error('Upload failed.'), { shown: false });
    } else {
      if (r.plan.method === 'server-only') throw new Error(`${store.boardName} can’t be flashed from the browser yet. Plug it into the server and pick it under Port.`);
      if (wasMonitoring) { await monitor.stop(); await sleep(150); }
      await flashWeb(r);
    }
    setProgress(1, 'Done');
    print(`Upload complete: ${store.boardName} is running ${cur().name}.`, 'ok');
    status('Uploaded'); toast('Upload complete');
    if (wasMonitoring && target?.kind === 'web') { await sleep(600); startMonitor(baud).catch(() => {}); }
  } catch (e) {
    if (!e.shown) { print(e.message, 'err'); toast(e.message, 'error'); }
    status('Upload failed');
  } finally {
    uploading = false; busy($('#uploadBtn'), false);
    setTimeout(() => setProgress(null), 1500);
  }
}

async function flashWeb(r) {
  const plan = r.plan;
  const log = (m) => print(m, 'info');
  const progress = (f, label) => setProgress(f, label);
  const port = target.port;
  print(`Uploading over USB (${plan.method}, ${plan.speed} baud)…`, 'info');
  status('Uploading…');
  if (plan.method === 'esp') {
    await flashEsp(port, r.images, { speed: plan.speed, log, progress });
    return;
  }
  const image = parseHex(r.hex);
  if (plan.method === 'avr109') {
    const bootPort = await enterBootloader(port, plan);
    const link = new SerialLink(bootPort);
    await link.open(57600);
    try { await flashAvr109(link, image, { mcu: plan.mcu, log, progress }); }
    finally { await link.close(); }
    // The board comes back as the normal USB device; follow it.
    const back = await waitForPort((p) => usbKey(p.getInfo()) === usbKey(target.info), 6000);
    if (back) setTarget({ kind: 'web', port: back, info: back.getInfo() });
    return;
  }
  const link = new SerialLink(port);
  try { await link.open(plan.speed); }
  catch (e) { throw new Error(`Couldn’t open the port (${e.message}). Close any other program using it, like another IDE or serial monitor.`); }
  try {
    const fn = plan.method === 'stk500v2' ? flashStk500v2 : flashStk500v1;
    await fn(link, image, { mcu: plan.mcu, log, progress });
  } finally { await link.close(); }
}

async function waitForPort(match, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const ps = await navigator.serial.getPorts();
    const p = ps.find((x) => match(x) && !(x.readable || x.writable));
    if (p) return p;
    await sleep(200);
  }
  return null;
}

// 32u4 boards: open at 1200 baud and close to drop into the bootloader, which
// shows up as a different USB device.
async function enterBootloader(port, plan) {
  print('Restarting the board into upload mode…', 'info');
  const before = new Set(await navigator.serial.getPorts());
  try { await port.open({ baudRate: 1200 }); await port.setSignals({ dataTerminalReady: false }); await port.close(); } catch {}
  const vid = port.getInfo().usbVendorId;
  const isBoot = (p) => { const i = p.getInfo(); return i.usbVendorId === vid && usbKey(i) !== usbKey(port.getInfo()); };
  let p = await waitForPort((x) => isBoot(x) || (!before.has(x) && x !== port), 2500);
  if (p) return p;
  // First time for this board: Chrome needs a click to allow the bootloader device.
  const d = $('#bootDlg'); d.showModal();
  p = await new Promise((resolve, reject) => {
    $('#bootPick').onclick = async () => {
      try { const x = await navigator.serial.requestPort({ filters: vid != null ? [{ usbVendorId: vid }] : [] }); d.close(); resolve(x); }
      catch (e) { d.close(); reject(new Error('Upload cancelled: the board left upload mode. Try Upload again; it is quicker the second time.')); }
    };
    d.addEventListener('close', () => reject(new Error('Upload cancelled.')), { once: true });
  });
  return p;
}

$('#verifyBtn').onclick = verify;
$('#uploadBtn').onclick = upload;

// ---------------- serial monitor + plotter ----------------
const monOut = $('#monitorOut');
let atLineStart = true;
const series = new Map(); // name -> number[]
const COLORS = ['#e38b4f', '#7fb2e8', '#7fc98a', '#e8c46a', '#c993d6', '#ef7a6d', '#6fd1c8', '#d0c9bd'];
const MAX_POINTS = 600;
let plotDirty = false;
const monitor = new Monitor({
  onText(text) {
    if (!$('#tsChk').checked) monOut.append(text);
    else {
      let outText = '';
      for (const ch of text) {
        if (atLineStart && ch !== '\n' && ch !== '\r') { const t = new Date(); outText += `${t.toLocaleTimeString([], { hour12: false })}.${String(t.getMilliseconds()).padStart(3, '0')} → `; atLineStart = false; }
        outText += ch; if (ch === '\n') atLineStart = true;
      }
      monOut.append(outText);
    }
    // Keep the log bounded.
    if (monOut.textContent.length > 300000) monOut.textContent = monOut.textContent.slice(-200000);
    if ($('#scrollChk').checked) monOut.scrollTop = monOut.scrollHeight;
  },
  onLine(line) {
    const vals = parseValues(line);
    if (!vals.length) return;
    for (const [name, v] of vals) {
      if (!series.has(name)) { if (series.size >= 8) continue; series.set(name, []); }
      const arr = series.get(name); arr.push(v); if (arr.length > MAX_POINTS) arr.shift();
    }
    plotDirty = true;
  },
  onState(open) {
    $('#monitorBtn').textContent = open ? 'Close' : 'Open';
    if (!open && !uploading) monOut.append('\n— disconnected —\n');
  },
});
async function startMonitor(baud) {
  if (!target) { try { await chooseWebPort(); } catch (e) { if (e.name !== 'NotFoundError') toast(e.message, 'error'); return; } }
  if (target.kind === 'server') return toast('The Serial Monitor needs a board plugged into this computer (pick it under Port).', 'error');
  try {
    await monitor.start(target.port, baud);
    monOut.append(`— connected at ${baud} baud —\n`);
  } catch (e) { toast(`Couldn’t open the port: ${e.message}`, 'error'); }
}
$('#monitorBtn').onclick = async () => {
  if (monitor.open) return monitor.stop();
  if ($('.ptab.active').dataset.tab === 'output') showTab('monitor');
  startMonitor(+$('#baudSel').value);
};
$('#baudSel').value = String(store.baud || 9600);
$('#baudSel').onchange = async () => {
  store.baud = +$('#baudSel').value; save();
  if (monitor.open) { await monitor.stop(); startMonitor(store.baud); }
};
$('#clearBtn').onclick = () => {
  const tab = $('.ptab.active').dataset.tab;
  if (tab === 'plotter') { series.clear(); drawPlot(); } else if (tab === 'monitor') monOut.textContent = ''; else out.textContent = '';
};
$('#sendForm').onsubmit = async (e) => {
  e.preventDefault();
  const v = $('#sendInput').value; const eol = { '\\n': '\n', '\\r': '\r', '\\r\\n': '\r\n' }[$('#eolSel').value] || '';
  try { await monitor.send(v + eol); $('#sendInput').value = ''; } catch (err) { toast(err.message, 'error'); }
};

const plot = $('#plot');
function drawPlot() {
  const view = $('#plotterView'); if (!view.classList.contains('active')) return;
  const dpr = devicePixelRatio || 1; const w = plot.clientWidth, h = plot.clientHeight;
  if (!w || !h) return;
  if (plot.width !== w * dpr || plot.height !== h * dpr) { plot.width = w * dpr; plot.height = h * dpr; }
  const g = plot.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const all = [...series.values()].flat();
  const legend = $('#plotLegend');
  if (!all.length) {
    g.fillStyle = '#75716b'; g.font = '13px -apple-system, sans-serif'; g.textAlign = 'center';
    g.fillText('Print numbers with Serial.println() and open the monitor to plot them.', w / 2, h / 2);
    legend.hidden = true; return;
  }
  let lo = Math.min(...all), hi = Math.max(...all);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const L = 52, R = 12, T = 12, B = 18;
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
  g.font = '11px JetBrains Mono, Menlo, monospace'; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4; const yy = y(v);
    g.strokeStyle = '#24282e'; g.beginPath(); g.moveTo(L, yy); g.lineTo(w - R, yy); g.stroke();
    g.fillStyle = '#75716b'; g.fillText(Math.abs(v) >= 1000 ? v.toExponential(1) : v.toFixed(Math.abs(hi - lo) < 10 ? 2 : 0), L - 8, yy);
  }
  let i = 0; legend.innerHTML = '';
  for (const [name, arr] of series) {
    const c = COLORS[i++ % COLORS.length];
    g.strokeStyle = c; g.lineWidth = 1.6; g.beginPath();
    arr.forEach((v, k) => { const xx = L + ((k + MAX_POINTS - arr.length) / (MAX_POINTS - 1)) * (w - L - R); k ? g.lineTo(xx, y(v)) : g.moveTo(xx, y(v)); });
    g.stroke();
    legend.insertAdjacentHTML('beforeend', `<span><i style="background:${c}"></i>${esc(name)} <b>${arr.at(-1)?.toFixed?.(2) ?? ''}</b></span>`);
  }
  legend.hidden = false;
}
(function tick() { if (plotDirty) { plotDirty = false; drawPlot(); } requestAnimationFrame(tick); })();
new ResizeObserver(() => drawPlot()).observe(plot);

// ---------------- examples ----------------
let examples = null;
dialogInit.examplesDlg = async () => {
  $('#exampleSearch').value = '';
  if (!examples) { $('#exampleTree').innerHTML = '<p class="muted">Loading…</p>'; examples = await api('/api/examples').catch((e) => ({ builtin: [], libs: [], error: e.message })); }
  renderExamples(); setTimeout(() => $('#exampleSearch').focus(), 30);
};
function renderExamples() {
  const q = $('#exampleSearch').value.toLowerCase();
  const tree = $('#exampleTree'); tree.innerHTML = '';
  const groups = new Map();
  for (const e of [...examples.builtin, ...examples.libs]) {
    if (q && !e.name.toLowerCase().includes(q) && !e.group.toLowerCase().includes(q)) continue;
    if (!groups.has(e.group)) groups.set(e.group, []);
    groups.get(e.group).push(e);
  }
  if (!groups.size) tree.innerHTML = '<p class="muted">No examples match.</p>';
  for (const [g, list] of groups) {
    const div = document.createElement('div'); div.className = 'tgroup';
    div.innerHTML = `<h5>${esc(g)}</h5>`;
    for (const e of list) {
      const b = document.createElement('button'); b.textContent = e.name;
      b.onclick = () => openExample(e.ref);
      div.append(b);
    }
    tree.append(div);
  }
}
$('#exampleSearch').oninput = renderExamples;
async function openExample(ref) {
  try {
    const ex = await api(`/api/example?ref=${encodeURIComponent(ref)}`);
    const name = uniqueName(ex.name);
    const files = Object.entries(ex.files).map(([n, c], i) => ({ name: i === 0 ? `${name}.ino` : n, content: c }));
    const s = newSketch(name, files); selectSketch(s.id);
    $('#examplesDlg').close(); toast(`Opened example ${ex.name} as a new sketch`);
  } catch (e) { toast(e.message, 'error'); }
}

// ---------------- library + boards manager ----------------
async function watchJob(job, card, done) {
  const pre = card.querySelector('pre') || card.appendChild(document.createElement('pre'));
  for (;;) {
    const j = await api(`/api/job?id=${job.id}`).catch(() => null);
    if (!j) break;
    pre.textContent = j.log.slice(-12).join('\n') || `${j.label}…`;
    pre.scrollTop = pre.scrollHeight;
    if (j.status !== 'running') { toast(j.status === 'done' ? `${j.label.replace('Installing', 'Installed').replace('Removing', 'Removed')}` : `${j.label} failed`, j.status === 'done' ? '' : 'error'); done?.(j.status === 'done'); break; }
    await sleep(900);
  }
}
async function searchLibs() {
  const list = $('#libList'); list.innerHTML = '<p class="muted">Searching…</p>';
  try {
    const q = $('#libSearch').value.trim();
    const { libs } = q ? await api(`/api/libs/search?q=${encodeURIComponent(q)}`) : await api('/api/libs/installed').then((r) => ({ libs: r.libs.map((l) => ({ ...l, installed: l.version })) }));
    list.innerHTML = libs.length ? '' : `<p class="muted">${q ? 'No libraries found.' : 'No libraries installed yet. Search above to add one.'}</p>`;
    if (!q && libs.length) list.innerHTML = '<p class="muted small">Installed libraries:</p>';
    for (const l of libs) {
      const card = document.createElement('div'); card.className = 'card';
      card.innerHTML = `<h5>${esc(l.name)}</h5><span class="act"></span><span class="meta">${l.author ? `by ${esc(l.author)} · ` : ''}${esc(l.version || '')}${l.category ? ` · ${esc(l.category)}` : ''}</span><p>${esc(l.sentence || '')}</p>`;
      const act = card.querySelector('.act');
      if (l.installed) {
        act.insertAdjacentHTML('beforeend', `<span class="tag">Installed ${esc(l.installed)}</span>`);
        if (remote) { list.append(card); continue; }
        const rm = document.createElement('button'); rm.className = 'ghost small'; rm.textContent = 'Remove';
        rm.onclick = async () => { rm.disabled = true; watchJob(await api('/api/libs/uninstall', { name: l.name }), card, () => { examples = null; searchLibs(); }); };
        act.append(rm);
      } else {
        const b = document.createElement('button'); b.className = 'primary small'; b.textContent = 'Install';
        b.onclick = async () => { b.disabled = true; b.textContent = 'Installing…'; watchJob(await api('/api/libs/install', { name: l.name }), card, (ok) => { examples = null; b.textContent = ok ? 'Installed' : 'Failed'; }); };
        act.append(b);
      }
      list.append(card);
    }
  } catch (e) { list.innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
}
dialogInit.libsDlg = () => { searchLibs(); setTimeout(() => $('#libSearch').focus(), 30); };
$('#libSearchForm').onsubmit = (e) => { e.preventDefault(); searchLibs(); };

async function searchCores() {
  const list = $('#coreList'); list.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const { cores } = await api(`/api/cores?q=${encodeURIComponent($('#coreSearch').value.trim())}`);
    list.innerHTML = cores.length ? '' : '<p class="muted">No board packages found.</p>';
    if (remote) list.insertAdjacentHTML('afterbegin', '<p class="muted small">Installed board packages are shared by everyone using Solder here. Ask the host to add more.</p>');
    cores.sort((a, b) => (b.installed ? 1 : 0) - (a.installed ? 1 : 0));
    for (const c of cores) {
      const card = document.createElement('div'); card.className = 'card';
      card.innerHTML = `<h5>${esc(c.name)}</h5><span class="act"></span><span class="meta">${esc(c.id)} · ${esc(c.maintainer || '')} · latest ${esc(c.latest || '')}</span><p>${esc(c.boards.join(', '))}${c.boards.length >= 12 ? '…' : ''}</p>`;
      const act = card.querySelector('.act');
      const b = document.createElement('button');
      if (c.installed) {
        act.insertAdjacentHTML('beforeend', `<span class="tag">Installed ${esc(c.installed)}</span>`);
        if (c.installed !== c.latest) { b.className = 'primary small'; b.textContent = 'Update'; }
        else { b.className = 'ghost small'; b.textContent = 'Remove'; }
      } else { b.className = 'primary small'; b.textContent = 'Install'; }
      if (remote) { if (!c.installed) act.insertAdjacentHTML('beforeend', '<span class="meta">Not installed</span>'); list.append(card); continue; }
      b.onclick = async () => {
        const remove = b.textContent === 'Remove';
        b.disabled = true; b.textContent = remove ? 'Removing…' : 'Installing…';
        const job = await api(remove ? '/api/cores/uninstall' : '/api/cores/install', { id: c.id });
        watchJob(job, card, () => { boards = []; searchCores(); });
      };
      act.append(b); list.append(card);
    }
  } catch (e) { list.innerHTML = `<p class="warn">${esc(e.message)}</p>`; }
}
dialogInit.coresDlg = () => { searchCores(); setTimeout(() => $('#coreSearch').focus(), 30); };
$('#coreSearchForm').onsubmit = (e) => { e.preventDefault(); searchCores(); };

// ---------------- layout + shortcuts ----------------
const panel = $('#panel');
panel.style.height = `${store.panelH || 240}px`;
$('#splitter').onpointerdown = (e) => {
  const sp = e.currentTarget; sp.classList.add('drag'); sp.setPointerCapture(e.pointerId);
  const startY = e.clientY, startH = panel.offsetHeight;
  sp.onpointermove = (ev) => { panel.style.height = `${Math.max(80, Math.min(innerHeight - 220, startH + startY - ev.clientY))}px`; };
  sp.onpointerup = () => { sp.classList.remove('drag'); sp.onpointermove = null; store.panelH = panel.offsetHeight; save(); drawPlot(); };
};
addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return;
  const k = e.key.toLowerCase();
  if (k === 'r' && !e.shiftKey) { e.preventDefault(); verify(); }
  else if (k === 'u') { e.preventDefault(); upload(); }
  else if (k === 's') { e.preventDefault(); save(); toast('Saved in this browser'); }
  else if (k === 'm' && e.shiftKey) { e.preventDefault(); showTab('monitor'); if (!monitor.open) startMonitor(+$('#baudSel').value); }
  else if (k === 'l' && e.shiftKey) { e.preventDefault(); showTab('plotter'); if (!monitor.open) startMonitor(+$('#baudSel').value); }
});
editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyR, verify);
editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyU, upload);

// ---------------- server health ----------------
async function health() {
  const el = $('#statusServer');
  try {
    const h = await api('/api/health');
    el.textContent = h.ok ? 'Compiler ready' : 'arduino-cli missing on the server'; el.classList.toggle('down', !h.ok);
    remote = !!h.remote; $('#serverPortsBox').hidden = remote;
  } catch { el.textContent = 'Compiler offline'; el.classList.add('down'); }
}
health(); setInterval(health, 60000);

renderSketches();
openFile(cur().active || 0);
window.solder = { store, compile, api, monitor };
