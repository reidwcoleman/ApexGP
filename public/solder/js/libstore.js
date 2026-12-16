// Libraries installed in this browser (IndexedDB), and their compiled objects. A classic script
// (globalThis.LibStore): the page installs and lists, the compiler worker reads.
(() => {
  const SRC = /\.(c|cpp|cc|cxx|S|h|hh|hpp|hxx|inc|ipp|tpp|txx|inl|def|ino|pde)$/i;
  let db = null;
  const open = () => (db ||= new Promise((ok, no) => {
    const r = indexedDB.open('solder-libraries', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('libs', { keyPath: 'name' }); r.result.createObjectStore('objects'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(new Error('This browser won’t let the page keep libraries (private window, or site data is blocked).')); };
  }));
  const tx = async (store, mode, fn) => {
    const d = await open();
    return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(new Error(t.error?.name === 'QuotaExceededError' ? 'There’s no room left in this browser for another library.' : `Couldn’t save the library: ${t.error?.message || 'storage error'}`)); });
  };

  function props(text) { const o = {}; for (const l of (text || '').split(/\r?\n/)) { const m = /^\s*([\w.]+)\s*=(.*)$/.exec(l); if (m) o[m[1]] = m[2].trim(); } return o; }
  /**
   * The files of a library's .zip ([{ path, text }]) to what the compiler needs. The layout is
   * Arduino's: src/ with library.properties is compiled whole; otherwise the top folder and utility/.
   */
  function fromFiles(files, fallback = 'Library') {
    const prop = files.filter((f) => /(^|\/)library\.properties$/.test(f.path)).sort((a, b) => a.path.length - b.path.length)[0];
    let root;
    if (prop) root = prop.path.slice(0, -'library.properties'.length);
    else {
      const hs = files.filter((f) => /\.h(pp)?$/i.test(f.path) && !/(^|\/)(examples?|extras|tests?)\//i.test(f.path)).sort((a, b) => a.path.split('/').length - b.path.split('/').length);
      if (!hs.length) throw new Error('That .zip doesn’t hold an Arduino library (no header files in it).');
      root = hs[0].path.slice(0, hs[0].path.lastIndexOf('/') + 1).replace(/(^|\/)src\/$/, '$1');
    }
    const p = props(prop?.text), mine = files.filter((f) => f.path.startsWith(root)).map((f) => ({ path: f.path.slice(root.length), text: f.text }));
    const recursive = !!prop && mine.some((f) => f.path.startsWith('src/'));
    const name = p.name || root.replace(/\/$/, '').split('/').pop().replace(/[-_](master|main|v?\d[\w.]*)$/i, '') || fallback;
    const code = {}, examples = {};
    for (const f of mine) {
      if (!SRC.test(f.path)) continue;
      const ex = /^examples?\/(.+)$/i.exec(f.path);
      if (ex) { examples[ex[1]] = f.text; continue; }
      if (recursive ? f.path.startsWith('src/') : !/^(extras|tests?|docs?)\//i.test(f.path)) code[f.path] = f.text;
    }
    if (!Object.keys(code).some((f) => /\.(h|hh|hpp)$/i.test(f))) throw new Error('That .zip doesn’t hold an Arduino library (no header files in it).');
    const base = recursive ? 'src/' : '';
    const sources = Object.keys(code).filter((f) => /\.(c|cpp|cc|cxx|S)$/.test(f) && (recursive || /^(utility\/)?[^/]+$/.test(f))).sort();
    const headers = Object.keys(code).filter((f) => f.startsWith(base) && !f.slice(base.length).includes('/') && /\.(h|hh|hpp)$/i.test(f)).map((f) => f.slice(base.length));
    const list = (v) => (v || '').split(',').map((x) => x.trim()).filter(Boolean);
    return { name, version: p.version || '', author: p.author || '', sentence: p.sentence || '', website: p.url || '', category: p.category || '', architectures: list(p.architectures), depends: list(p.depends).map((d) => d.replace(/\s*\(.*$/, '')), includes: list(p.includes).length ? list(p.includes) : headers, precompiled: /^(true|full)$/.test(p.precompiled || ''), base, headers, sources, code, examples };
  }
  const changed = () => { try { new BroadcastChannel('solder-libraries').postMessage('changed'); } catch {} };
  globalThis.LibStore = {
    fromFiles,
    all: () => tx('libs', 'readonly', (s) => s.getAll()),
    put: async (lib) => { await tx('libs', 'readwrite', (s) => s.put({ ...lib, stamp: Date.now() })); changed(); },
    remove: async (name) => { await tx('libs', 'readwrite', (s) => s.delete(name)); changed(); },
    getObject: (k) => tx('objects', 'readonly', (s) => s.get(k)),
    putObject: (k, v) => tx('objects', 'readwrite', (s) => s.put(v, k)),
    clearObjects: () => tx('objects', 'readwrite', (s) => s.clear()),
  };
})();
