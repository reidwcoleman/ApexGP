import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
/** Where the game's files are, and how the packed ones are opened. The same in this project and on the site (tools/publish.mjs copies both). */
export const ROOT = import.meta.env.BASE_URL + 'windrow/';
/** on the site the other games are one step back */
export const HUB = /windrow\.html$/.test(location.pathname) ? 'play.html' : '';
export async function unzip(path: string): Promise<ArrayBuffer> { const r = await fetch(ROOT + path); if (!r.ok) throw new Error(path + ' ' + r.status); return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
/** a model: plain, or packed (.glbz) */
export async function model(l: GLTFLoader, name: string): Promise<GLTF> { return name.endsWith('z') ? l.parseAsync(await unzip('models/' + name), ROOT + 'models/') : l.loadAsync(ROOT + 'models/' + name); }
const Q = new URLSearchParams(location.search), get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, forced = Q.get('chromebook') ?? get('hub.chromebook') /* the site's own switch, shared by its games */;
/** a Chromebook, or told to behave like one */
export const CHROMEBOOK = forced === '1' || (forced !== '0' && (/\bCrOS\b/.test(navigator.userAgent) || /chrome ?os/i.test((navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform ?? '')));
/** which of the two renderers a choice of picture means: the light one (src/lean) is what a Chromebook gets unless it asks for the best, and what anyone gets who asks for Fast */
export const leanFor = (quality: string) => (CHROMEBOOK ? quality !== 'high' : quality === 'low');
export const LEAN = Q.get('q') ? leanFor(Q.get('q')!) : leanFor((() => { try { return JSON.parse(get('windrow.prefs') ?? '{}').quality ?? 'auto'; } catch { return 'auto'; } })());
