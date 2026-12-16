// Runs the in-browser AVR compiler off the page's main thread (see avrcc.js).
importScripts('avrcc.js', 'avrdebug.js', 'libstore.js');
let libs = null, job = 0;
try { new BroadcastChannel('solder-libraries').onmessage = () => { libs = null; }; } catch {}
const BASE = new URL('../avr/', self.location.href).href;
async function grab(path) {
  let err;
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(BASE + path); if (r.ok) return r; err = new Error(`${path}: ${r.status}`); } catch (e) { err = e; }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  throw new Error(`Couldn’t load the compiler (${err.message}). Check your connection and try again.`);
}
const cc = new AvrCC({
  // (no storage in this browser: only the packed libraries)
  libraries: () => (libs ||= LibStore.all().catch(() => [])),
  getObject: LibStore.getObject, putObject: LibStore.putObject,
  progress: (text) => self.postMessage({ id: job, progress: text }),
  json: async (p) => (await grab(p)).json(),
  tool: async (n) => {
    const bytes = await (await grab(`tools/${n}.wasm`)).arrayBuffer();
    const module = await WebAssembly.compile(bytes);
    delete self.createTool;
    importScripts(`${BASE}tools/${n}.js`);
    // (each tool's script declares the same global name)
    return { module, factory: self.createTool };
  },
});
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  const { id, what, args } = data;
  queue = queue.then(async () => {
    job = id;
    try {
      let result;
      if (what === 'build') result = await cc.build(args);
      else if (what === 'warm') { await Promise.all(['cc1plus', 'as', 'ld', 'objcopy'].map((t) => cc.tool(t))); await Promise.all(['index.json', 'toolchain.json'].map((p) => cc.json(p))); result = true; }
      self.postMessage({ id, result });
    } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
  });
};
