// Three's FBXLoader in plain Node (it only wants a document for textures, which we load ourselves)
import fs from 'node:fs';
globalThis.self ??= globalThis; globalThis.window ??= globalThis;
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {}, style: {} }) };
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const w = console.warn; export function loadFbx(path) { console.warn = () => {}; const b = fs.readFileSync(path); const o = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); console.warn = w; return o; }
