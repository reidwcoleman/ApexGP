import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import { KIND } from '../ctx';
import { ROOT } from '../bx';
import { afterwards } from '../packs';
import { trail } from '../trail';
import { LAYER } from '../gfx/shadows';
import { loadKit, sharpen, WRAP, type Kit } from '../ground/kit';
import { farMat, softMat } from '../ground/mats';
import { decalMat, hardMat, paintMat, roadMat } from '../ground/roads';
import { Skids } from '../ground/skids';
import { MAP, T, type MapsOut, type Piece, type TileOut } from '../ground/types';
/** The ground of the city. Full tiles within some 560 m of the player come from a worker; everything beyond is one simple mesh whose corners step aside where a full tile stands.
 *  ctx.sys.ground: `skid(id, x, y, z, dirx, dirz, width, strength)` rubber on the road / furrows in sand (call it every frame a wheel slides, strength 0 lifts the wheel) · `settled()` promise: everything around the focus is there · `kit` the pictures, for others who lay things on the ground */
const NEAR = 560, /** so far round the player the full ground stands before the first picture (metres); up to NEAR it follows behind the title */ FIRST = 200, DROP = 760, PIECES = ['road', 'hard', 'soft', 'paint', 'decals', 'shade'] as const, REACHES: Record<string, number> = { paint: 520, decals: 170 };
interface Tile { ix: number; iz: number; key: string; meshes: THREE.Mesh[]; queue: (() => void)[]; state: 'asked' | 'building' | 'up' }
const s = {} as { c: Ctx; kit: Kit; group: THREE.Group; mats: Record<string, THREE.Material>; skids: Skids };
const tiles = new Map<string, Tile>(), have = new Set<string>(), wait = new Map<number, (o: any) => void>(), workers: Worker[] = [], slow: number[] = [], build: number[] = []; let next = 0, busy = 0, state: THREE.DataTexture, base = [1e9, 1e9], mapsLeft = 0, win = 0;
const mapJobs: { ix: number; iz: number; w: number }[] = [], mapsReady: { ix: number; iz: number; w: number; o: MapsOut }[] = [];
const ask = <A>(job: string, ix = 0, iz = 0, buf?: ArrayBuffer): Promise<A | null> => new Promise((done) => { const id = ++next; wait.set(id, done); workers[id % workers.length].postMessage({ id, job, ix, iz, buf }, buf ? [buf] : []); });

function piece(p: Piece, name: (typeof PIECES)[number], x: number, z: number): THREE.Mesh {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); if (p.nk) g.setAttribute('nk', new THREE.BufferAttribute(p.nk, 4, true)); if (p.road) g.setAttribute('road', new THREE.BufferAttribute(p.road, 2)); if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2)); if (p.info) g.setAttribute('info', new THREE.BufferAttribute(p.info, 4, true)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.ball[0], p.ball[1], p.ball[2]), p.ball[3]);
  const m = new THREE.Mesh(g, s.mats[name]); m.name = 'ground ' + name; m.position.set(x, 0, z); m.updateMatrix(); m.updateMatrixWorld(true); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; if (name === 'shade') { m.castShadow = true; m.layers.set(LAYER.shadow); } else { m.receiveShadow = true; m.layers.set(LAYER.main); /* (see-through both, before all glass and smoke) */ m.renderOrder = name === 'paint' ? -12 : name === 'decals' ? -11 : 0; } return m;
}
/** a tile that has come from the worker is put up piece by piece, one a frame */
function raise(t: Tile, o: TileOut) {
  build.push(o.ms); const x = t.ix * T, z = t.iz * T, g = o.ground; t.state = 'building'; t.queue.push(() => (s.c.ground as any).add(t.key, x, z, T, g.pos, g.idx, g.kind, { start: g.start, list: g.list }));
  for (const n of PIECES) { const p = o[n]; if (p) t.queue.push(() => { const m = piece(p, n, x, z); m.visible = false; t.meshes.push(m); s.group.add(m); }); }
  t.queue.push(() => { for (const m of t.meshes) m.visible = true; t.state = 'up'; mark(t, 255); });
}
function mark(t: Tile, v: number) { (state.image.data as Uint8Array)[(t.iz + 32) * 64 + t.ix + 32] = v; state.needsUpdate = true; }
function drop(t: Tile) { mark(t, 0); for (const m of t.meshes) { s.group.remove(m); m.geometry.dispose(); m.dispatchEvent({ type: 'dispose' } as never); /* (see sys/buildings.ts drop) */ } (s.c.ground as any).remove(t.key); tiles.delete(t.key); }
const gap = (ix: number, iz: number, x: number, z: number) => Math.hypot(Math.max(0, ix * T - x, x - ix * T - T), Math.max(0, iz * T - z, z - iz * T - T));

/** which tiles are wanted: nearest first, looking a little ahead of a fast car */
function plan() {
  const f = s.c.focus, x = f.x + f.vx * 1.5, z = f.z + f.vz * 1.5; for (const t of [...tiles.values()]) if (t.state === 'up' && gap(t.ix, t.iz, f.x, f.z) > DROP) { const t0 = performance.now(); drop(t); note('drop', t0); break; } if (busy >= workers.length * 2) return; const l: [number, number, number][] = [], R = Math.ceil(NEAR / T) + 1, cx = Math.floor(x / T), cz = Math.floor(z / T);
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const ix = cx + i, iz = cz + j, k = `${ix}_${iz}`; if (!have.has(k) || tiles.has(k)) continue; const d = gap(ix, iz, x, z); if (d < NEAR) l.push([d, ix, iz]); } l.sort((a, b) => a[0] - b[0]);
  for (const [, ix, iz] of l.slice(0, workers.length * 2 - busy)) { const t: Tile = { ix, iz, key: `${ix}_${iz}`, meshes: [], queue: [], state: 'asked' }; tiles.set(t.key, t); busy++; void ask<TileOut>('tile', ix, iz).then((o) => { busy--; if (!o) { have.delete(t.key); tiles.delete(t.key); return; } raise(t, o); }); }
}
/** the distance maps: a window of 4 x 4 tiles that follows the player; while its new edge is on the way only the old part is used */
function maps() {
  const f = s.c.focus, bx = Math.round(f.x / T) - WRAP / 2, bz = Math.round(f.z / T) - WRAP / 2, at = s.kit.mapAt.value as THREE.Vector4; if (bx === base[0] && bz === base[1]) return;
  if (base[0] < 1e8 && Math.abs(f.x - (base[0] + 2) * T) < 150 && Math.abs(f.z - (base[1] + 2) * T) < 150) return; /* (not to and fro at a border) */ win++; const [ox, oz] = base; base = [bx, bz]; const full = at.z > at.x && mapsLeft === 0, inOld = (i: number, j: number) => full && i >= ox && i < ox + WRAP && j >= oz && j < oz + WRAP; mapJobs.length = 0; mapsReady.length = 0; mapsLeft = 0;
  for (let j = bz; j < bz + WRAP; j++) for (let i = bx; i < bx + WRAP; i++) if (!inOld(i, j)) { mapsLeft++; mapJobs.push({ ix: i, iz: j, w: win }); }
  if (full && Math.abs(bx - ox) < WRAP && Math.abs(bz - oz) < WRAP) at.set(Math.max(bx, ox) * T, Math.max(bz, oz) * T, (Math.min(bx, ox) + WRAP) * T, (Math.min(bz, oz) + WRAP) * T); else at.set(0, 0, 0, 0);
  for (const q of mapJobs) void ask<MapsOut>('maps', q.ix, q.iz).then((o) => { if (o && q.w === win) mapsReady.push({ ...q, o }); });
}
function putMap(q: { ix: number; iz: number; o: MapsOut }) {
  const S = MAP * WRAP, x = (((q.ix % WRAP) + WRAP) % WRAP) * MAP, y = (((q.iz % WRAP) + WRAP) % WRAP) * MAP, r = s.c.renderer as any, dev = r.backend.device; void S;
  if (dev) for (const [t, d] of [[s.kit.mapA, q.o.a], [s.kit.mapB, q.o.b]] as const) dev.queue.writeTexture({ texture: r.backend.get(t).texture, origin: { x, y } }, d, { bytesPerRow: MAP * 4 }, { width: MAP, height: MAP });
  else { const A = new THREE.DataTexture(q.o.a as any, MAP, MAP, THREE.RGFormat, THREE.HalfFloatType), B = new THREE.DataTexture(q.o.b as any, MAP, MAP); for (const [t, d] of [[A, s.kit.mapA], [B, s.kit.mapB]] as const) { t.needsUpdate = true; r.initTexture(t); r.copyTextureToTexture(t, d, null, new THREE.Vector2(x, y)); t.dispose(); } }
  if (--mapsLeft === 0) (s.kit.mapAt.value as THREE.Vector4).set(base[0] * T, base[1] * T, (base[0] + WRAP) * T, (base[1] + WRAP) * T);
}
/** the ground beyond: that of the side where one begins at once (city, or the Keys), the other afterwards. The blocks are made in a worker */
type Far = { blocks: { pos: Float32Array; nrm: Float32Array; info: Uint8Array; idx: Uint32Array; ball: number[] }[] }; const farther = async (south: boolean) => ask<Far>('far', 0, 0, await (await fetch(`${ROOT}ground/far${south ? '_keys' : ''}.binz`)).arrayBuffer()), farMats: THREE.Material[] = [];
function far(kit: Kit, l: Far | null) { if (!farMats.length) farMats.push(farMat(kit, state), farMat(kit, null));
  for (const o of l?.blocks ?? []) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.nrm, 3)); g.setAttribute('info', new THREE.BufferAttribute(o.info, 4, true)); g.setIndex(new THREE.BufferAttribute(o.idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(o.ball[0], o.ball[1], o.ball[2]), o.ball[3]);
    farMats.forEach((mt, k) => { const m = new THREE.Mesh(g, mt); m.name = k ? 'ground mirror' : 'ground far'; m.layers.set(k ? LAYER.reflect : LAYER.main); m.matrixAutoUpdate = false; m.receiveShadow = true; s.group.add(m); }); }
}
let shown = 0;
export default { name: 'ground',
  async init(c: Ctx) {
    s.c = c; c.camera.layers.enable(LAYER.main); /* (the plain engine does not do it) */ s.group = new THREE.Group(); s.group.name = 'ground'; c.scene.add(s.group); let n = 0; const tick = () => c.progress('ground', Math.min(.8, ++n / 32)); state = new THREE.DataTexture(new Uint8Array(64 * 64), 64, 64, THREE.RedFormat); state.minFilter = state.magFilter = THREE.NearestFilter; state.needsUpdate = true;
    for (let i = 0; i < 2; i++) { const w = new Worker(new URL('../ground/worker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e) => { const f = wait.get(e.data.id); wait.delete(e.data.id); if (e.data.error) console.error('[ground worker]', e.data.error); f?.(e.data.out ?? null); }; w.onerror = (e) => console.error('[ground worker]', e.message); w.postMessage({ base: document.baseURI }); workers.push(w); }
    const map = fetch(ROOT + 'geo/map.json').then((r) => r.json()); void map.then((m) => (m.places as { x: number; z: number }[]).map((p) => [p.x, p.z])).catch(() => []).then((starts) => workers.forEach((w) => w.postMessage({ starts })));
    /* parapets that carry a cast balustrade (props/place.py) are lowered to its plinth */ void fetch(ROOT + 'ground/rails.json').then((r) => r.json()).catch(() => []).then((rails) => workers.forEach((w) => w.postMessage({ rails })));
    /* side by side: the first streets are cut in the workers while the pictures are unpacked */ const south = c.focus.z > 4000, there = farther(south), hard = ask<{ walls: Float32Array; posts: Float32Array }>('walls'); void map.then((m) => { for (const [ix, iz] of m.tiles) have.add(`${ix}_${iz}`); const go = () => { if (s.mats) return; plan(); setTimeout(go, 20); }; go(); }).catch(() => {});
    const kit = s.kit = await loadKit(tick); sharpen(kit, c.renderer); for (const [ix, iz] of kit.tiles) have.add(`${ix}_${iz}`); s.mats = { road: roadMat(kit), hard: hardMat(kit), soft: softMat(kit), paint: paintMat(kit), decals: decalMat(kit), shade: new THREE.MeshStandardNodeMaterial() }; for (const t of [kit.mapA, kit.mapB]) (c.renderer as any).initTexture(t);
    s.skids = new Skids(c, kit, s.group); /* (houses, sea and plants may begin) */ c.sys.ground = this; c.sys.kitHere?.(); far(kit, await there); afterwards(async () => far(kit, await farther(!south)), 60); const solid = await hard; if (solid) { c.solids.addWalls('geo', solid.walls); c.solids.addPosts('geo', solid.posts); }
    // the first streets stand before the game begins
    const t0 = performance.now(); while (performance.now() - t0 < 12000) { step(99); if (!missing(FIRST) && mapsLeft === 0) break; await new Promise((r) => setTimeout(r, 15)); } c.progress('ground', 1); },
  update(dt: number) { const t0 = performance.now(); step(1); trail(s.c, have, dt); s.skids.update(dt); const e = s.c.camera.position; if ((shown = (shown + 1) % 12) === 0) for (const t of tiles.values()) if (t.state === 'up') for (const m of t.meshes) { const r = REACHES[m.name.slice(7)]; if (r) m.visible = gap(t.ix, t.iz, e.x, e.z) < r; } slow.push(performance.now() - t0); if (slow.length > 600) slow.shift(); },
  skid(id: number, x: number, y: number, z: number, dx: number, dz: number, width: number, strength: number) { s.skids?.add(id, x, y, z, dx, dz, width, strength); },
  async settled() { const t0 = performance.now(); while (performance.now() - t0 < 15000 && (missing(NEAR - 40) || mapsLeft > 0)) await new Promise((r) => setTimeout(r, 30)); return Math.round(performance.now() - t0); },
  get kit() { return s.kit; }, get mats() { return s.mats; },
  stats() { return { tiles: tiles.size, up: [...tiles.values()].filter((t) => t.state === 'up').length, mapsLeft, workerMs: build.length ? +(build.reduce((a, b) => a + b, 0) / build.length).toFixed(1) : 0, frameWorst: +Math.max(0, ...slow).toFixed(2), frameMean: +(slow.reduce((a, b) => a + b, 0) / Math.max(1, slow.length)).toFixed(3), marks: s.skids?.count ?? 0, jobs }; } };
function missing(r: number) { const f = s.c.focus, R = Math.ceil(r / T) + 1, cx = Math.floor(f.x / T), cz = Math.floor(f.z / T); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = `${cx + i}_${cz + j}`; if (have.has(k) && gap(cx + i, cz + j, f.x, f.z) < r && tiles.get(k)?.state !== 'up') return true; } return false; }
/** a little work a frame: `n` pieces go up, one map goes in */
function step(n: number) { plan(); maps(); const q = mapsReady.shift(); if (q) { const t0 = performance.now(); putMap(q); note('map', t0); } else for (const t of tiles.values()) { while (t.queue.length && n > 0) { const t0 = performance.now(), l = t.queue.length; t.queue.shift()!(); note('piece ' + l, t0); n--; } if (n <= 0) break; } }
/** the slowest single jobs, for the tests */ const jobs: Record<string, number> = {}; const note = (k: string, t0: number) => { const d = performance.now() - t0; if (d > (jobs[k] ?? 0)) jobs[k] = +d.toFixed(2); };
void KIND;
