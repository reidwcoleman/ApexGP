import * as THREE from 'three/webgpu';
import { loadBx, ROOT } from '../bx';
import { WRAP, type Kit } from './kit';
import { MAP, T } from './types';
/** What lies on the ground of the Keys, half a metre a dot: r = dead leaves under crowns and along the edge of the woods, g = a yard (rock and marl, little grass), b = a wheel track, a = bare (under houses: no grass).
 *  Yards, tracks and bare places come as round-ended strokes per tile (ground/k_keys.binz, tools/biscayne/ground/keysmask.py); the leaf fall is worked out here from the trees and thickets that stand there (props/t, which the
 *  plants' own streaming fetches anyway). Painted tile by tile into `kit.mapC`, which follows the player like the distance maps (same tiles, same wrapping). Grass blades ask the same picture through `maskAt`. */
const DOT = T / MAP, /** how soft an edge of each sort is (metres) */ SOFT = [1.0, 1.8, .22, .55];
/** radius of the leaf fall under a crown of size 1 */ const CROWN: Record<string, number> = { oak: 5.2, fig: 5.0, poinciana: 5.4, seagrape: 2.8, mangrove: 2.2, tree_casu: 4.0, tree_gumbo: 4.6, tree_gumbo_b: 4.6, tree_mahog: 4.6, tree_oak_d: 5.0 };
type Data = { seg: Int16Array; w: Uint8Array; tiles: Record<string, [number, number]> };
let data: Data | null = null;
const painted = new Map<string, Uint8Array>();
/** one round-ended stroke (metres within the tile) into the picture */
function stroke(d: Uint8Array, x0: number, z0: number, x1: number, z1: number, r: number, c: number) {
  const soft = SOFT[c], R = r + soft / 2;
  const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - R) / DOT)), i1 = Math.min(MAP - 1, Math.ceil((Math.max(x0, x1) + R) / DOT)), j0 = Math.max(0, Math.floor((Math.min(z0, z1) - R) / DOT)), j1 = Math.min(MAP - 1, Math.ceil((Math.max(z0, z1) + R) / DOT));
  const ux = x1 - x0, uz = z1 - z0, L2 = ux * ux + uz * uz || 1e-9;
  for (let j = j0; j <= j1; j++) { const pz = (j + .5) * DOT - z0; for (let i = i0; i <= i1; i++) { const px = (i + .5) * DOT - x0, t = Math.max(0, Math.min(1, (px * ux + pz * uz) / L2)), dx = px - ux * t, dz = pz - uz * t, v = ((r - Math.sqrt(dx * dx + dz * dz)) / soft + .5) * 255, k = (j * MAP + i) * 4 + c; if (v > d[k]) d[k] = v > 255 ? 255 : v; } }
}
const rnd = (x: number, z: number, k: number) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
/** the squares of plants (props/t) that hold what stands within reach of a tile; null while one of them is on its way */
type Tables = Record<string, Float32Array>; const files = new Map<string, Tables | null>(); let list: { t: [number, number][]; p: [number, number][] } | null = null;
function around(ix: number, iz: number): Tables[] | null {
  if (!list) return null; const out: Tables[] = []; let ready = true;
  for (const [tag, size] of [['t', 1024], ['p', 512]] as const) for (const [i, j] of list[tag]) {
    if (i * size > ix * T + T + 8 || (i + 1) * size < ix * T - 8 || j * size > iz * T + T + 8 || (j + 1) * size < iz * T - 8) continue; const name = `props/t/${tag}_${i}_${j}.binz`, f = files.get(name);
    if (f) out.push(f); else { ready = false; if (f === undefined) { files.set(name, null); loadBx(name).then((b) => files.set(name, b.a as unknown as Tables), () => files.set(name, {})); } }
  }
  return ready ? out : null;
}
function paint(ix: number, iz: number): Uint8Array | null {
  const id = `${ix}_${iz}`; let d = painted.get(id); if (d) return d; const near = around(ix, iz); if (!near) return null; d = new Uint8Array(MAP * MAP * 4); const X = ix * T, Z = iz * T;
  const at = data!.tiles[id]; if (at) { const { seg, w } = data!; for (let q = at[0]; q < at[0] + at[1]; q++) stroke(d, seg[q * 4] / 16, seg[q * 4 + 1] / 16, seg[q * 4 + 2] / 16, seg[q * 4 + 3] / 16, w[q * 2] / 16, w[q * 2 + 1]); }
  for (const tables of near) for (const name in tables) {
    const ham = name.startsWith('bush_ham'), R = ham ? 2.3 : CROWN[name]; if (!R) continue; const v = tables[name];
    for (let q = 0; q < v.length; q += 6) { const x = v[q], z = v[q + 2]; if (x < X - 9 || x > X + T + 9 || z < Z - 9 || z > Z + T + 9) continue; const s = v[q + 4] > .2 && v[q + 4] < 3 ? v[q + 4] : 1;
      if (ham) { const ax = Math.cos(v[q + 3]) * 1.9 * s, az = -Math.sin(v[q + 3]) * 1.9 * s; stroke(d, x - ax - X, z - az - Z, x + ax - X, z + az - Z, R * s, 0); } /* (a piece of the woods' edge is wide and shallow) */
      else { /* (where they stand close, as in the woods, the floor under and round them is one) */ let close = 0; for (let o = 0; o < v.length && close < 3; o += 6) if (o !== q && Math.abs(v[o] - x) < 6 && Math.abs(v[o + 2] - z) < 6) close++; const r = R * s * (.62 + .2 * rnd(x, z, 0)) * (close >= 3 ? 1.35 : 1), a = rnd(x, z, 1) * 6.283; stroke(d, x - X, z - Z, x - X + Math.cos(a) * r * .45, z - Z + Math.sin(a) * r * .45, r * .9, 0); } } /* (lopsided: what the wind has carried a little way; its rim is torn by the ground's own noise, keys.ts) */
  }
  painted.set(id, d); return d;
}
const zero = [0, 0, 0, 0];
/** litter, yard, track, bare at a place (0..255); zeros where nothing is painted (yet) */
export function maskAt(x: number, z: number): number[] {
  const ix = Math.floor(x / T), iz = Math.floor(z / T), d = painted.get(`${ix}_${iz}`); if (!d) return zero;
  const k = (Math.floor((z - iz * T) / DOT) * MAP + Math.floor((x - ix * T) / DOT)) * 4; return [d[k], d[k + 1], d[k + 2], d[k + 3]];
}
/** called once, when the chip is ready (kit.ts sharpen) */
export function masks(kit: Kit, renderer: THREE.WebGPURenderer): void {
  const r = renderer as any, held: string[] = new Array(WRAP * WRAP).fill('');
  const put = (slot: number, d: Uint8Array) => {
    const x = (slot % WRAP) * MAP, y = Math.floor(slot / WRAP) * MAP, dev = r.backend.device as GPUDevice | undefined;
    if (dev) dev.queue.writeTexture({ texture: r.backend.get(kit.mapC).texture, origin: { x, y } }, d as any, { bytesPerRow: MAP * 4 }, { width: MAP, height: MAP });
    else { const A = new THREE.DataTexture(d as any, MAP, MAP); A.needsUpdate = true; r.initTexture(A); r.copyTextureToTexture(A, kit.mapC, null, new THREE.Vector2(x, y)); A.dispose(); }
  };
  const step = () => {
    requestAnimationFrame(step);
    const w = kit.mapAt.value as THREE.Vector4; if (w.z <= w.x) return;
    const ax = Math.round(w.x / T), az = Math.round(w.y / T), bx = Math.round(w.z / T), bz = Math.round(w.w / T);
    for (let iz = az; iz < bz; iz++) for (let ix = ax; ix < bx; ix++) {
      if (iz * T + T < 4200) continue;   // (the city has none, and its ground never asks)
      const slot = ((iz % WRAP) + WRAP) % WRAP * WRAP + ((ix % WRAP) + WRAP) % WRAP, id = `${ix}_${iz}`; if (held[slot] === id) continue;
      const d = paint(ix, iz); if (!d) continue;
      held[slot] = id; put(slot, d);
      if (painted.size > 24) for (const k of painted.keys()) if (!held.includes(k)) { painted.delete(k); break; }
      return;   // one a frame
    }
  };
  r.initTexture(kit.mapC);
  void Promise.all([loadBx('ground/k_keys.binz'), fetch(ROOT + 'props/t/list.json').then((x) => x.json())]).then(([b, l]) => { data = { seg: b.a.seg as Int16Array, w: b.a.w as Uint8Array, tiles: b.meta.tiles }; list = l; requestAnimationFrame(step); }).catch((e) => console.warn('ground masks:', e.message));
}
