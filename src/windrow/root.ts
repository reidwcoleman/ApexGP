import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
/** Where the game's files are, and how the packed ones are opened. The same in this project and on the site (tools/publish.mjs copies both). */
export const ROOT = import.meta.env.BASE_URL + 'windrow/';
/** on the site the other games are one step back */
export const HUB = /windrow\.html$/.test(location.pathname) ? 'play.html' : '';
export async function unzip(path: string): Promise<ArrayBuffer> { const r = await fetch(ROOT + path); if (!r.ok) throw new Error(path + ' ' + r.status); return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
/** a model: plain, or packed (.glbz) */
export async function model(l: GLTFLoader, name: string): Promise<GLTF> { return name.endsWith('z') ? l.parseAsync(await unzip('models/' + name), ROOT + 'models/') : l.loadAsync(ROOT + 'models/' + name); }
