import * as THREE from 'three/webgpu';
import { label } from './core';
/** Large meshes that hold many things (a square kilometre of houses, a tile of balconies) are drawn in pieces: only the ones the camera, or the sun's map, really sees.
 *  `mesh.userData.parts` says where in the index list each piece lies and the box it fills in the world. The picture also leaves out what stands behind houses (Horizon). */
export interface Parts { n: number; start: Uint32Array; count: Uint32Array; /** x0,y0,z0,x1,y1,z1 in the world */ box: Float32Array; /** the wall it belongs to: nx, nz, distance (nx = nz = 0: seen from every side) */ face?: Float32Array; /** its house */ who?: Uint32Array; /** not drawn now: in the picture, or as a shadow */ skip?: (i: number, shadow: boolean) => boolean; /** ... also when everything is drawn whole (two levels of the same house) */ must?: boolean; /** (for the renderer) */ s?: Int32Array; c?: Int32Array; v?: Uint32Array }

const BINS = 1024, STEPS = 10, RING = 6, TAU = Math.PI * 2, W = TAU / BINS;
/** What stands behind houses. The ring around the eye is cut in 1024 directions; each remembers how high the houses reach up to 6, 12, 18 ... m away. A thing is hidden when in all its directions something nearer reaches higher.
 *  Houses are taken a little smaller than they are and things a little bigger, so a few metres of driving need no new count. */
export class Horizon {
  private step = new Float32Array(BINS * STEPS * 2); private n = new Uint8Array(BINS); private high = new Float32Array(BINS); private sn = new Float32Array(BINS + 1); private cs = new Float32Array(BINS + 1); at = new THREE.Vector3(1e9, 0, 0); version = 0; on = false; ms = 0;
  private houses = 0; private hx = new Float32Array(0); private hz = this.hx; private hr = this.hx; private base = this.hx; private top = this.hx; private from = new Uint32Array(0); private pts = this.hx; private order: number[][] = []; private grid = new Map<number, number[]>();
  constructor() { for (let i = 0; i <= BINS; i++) { this.sn[i] = Math.sin(i * W - Math.PI); this.cs[i] = Math.cos(i * W - Math.PI); } }
  /** footprints (x, z pairs, all one way round), foot and top of what surely cannot be seen through */
  set(list: { p: number[]; base: number; top: number }[]) {
    const n = this.houses = list.length; this.hx = new Float32Array(n); this.hz = new Float32Array(n); this.hr = new Float32Array(n); this.base = new Float32Array(n); this.top = new Float32Array(n); this.from = new Uint32Array(n + 1); const pts: number[] = []; this.grid.clear();
    list.forEach((h, i) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const p = h.p; for (let k = 0; k < p.length; k += 2) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); z0 = Math.min(z0, p[k + 1]); z1 = Math.max(z1, p[k + 1]); } this.hx[i] = (x0 + x1) / 2; this.hz[i] = (z0 + z1) / 2; this.hr[i] = Math.hypot(x1 - x0, z1 - z0) / 2; this.base[i] = h.base; this.top[i] = h.top; pts.push(...p); this.from[i + 1] = pts.length; const g = Math.floor(this.hx[i] / 128 + 512) * 1024 + Math.floor(this.hz[i] / 128 + 512); (this.grid.get(g) ?? this.grid.set(g, []).get(g)!).push(i); }); this.pts = new Float32Array(pts); this.at.x = 1e9; this.on = n > 0;
  }
  /** counts again when the eye has moved */
  update(e: THREE.Vector3, reach = 640) {
    if (!this.on || (Math.abs(e.x - this.at.x) + Math.abs(e.z - this.at.z) < 1.4 && Math.abs(e.y - this.at.y) < .35)) return; const t0 = performance.now(); this.at.copy(e); this.version++; this.n.fill(0); this.high.fill(-1e9); const { hx, hz, hr, pts, from, high, step, n, sn, cs } = this, ex = e.x, ez = e.z, ey = e.y + .4, rings = this.order; for (const r of rings) if (r) r.length = 0;
    const g = Math.ceil(reach / 128), gi = Math.floor(ex / 128 + 512), gj = Math.floor(ez / 128 + 512); for (let a = gi - g; a <= gi + g; a++) for (let b = gj - g; b <= gj + g; b++) for (const i of this.grid.get(a * 1024 + b) ?? []) { if (this.top[i] <= ey) continue; const d = Math.hypot(hx[i] - ex, hz[i] - ez) - hr[i]; if (d > reach) continue; const k = Math.max(0, Math.floor(d / RING)); (rings[k] ??= []).push(i); }
    // (houses come nearest first; a tower on a base is taken only where the base already hides what is under it)
    for (const l of rings) if (l) for (const i of l) { const h = this.top[i] - ey, low = this.base[i] - ey; for (let a = from[i], end = from[i + 1], q = a; q < end; q += 2) { const o = q + 2 < end ? q + 2 : a, x0 = pts[q] - ex, z0 = pts[q + 1] - ez, x1 = pts[o] - ex, z1 = pts[o + 1] - ez, dx = x1 - x0, dz = z1 - z0, c = z0 * dx - x0 * dz /* = distance of the line x length, signed */; const nx = -dz, nz = dx; if (Math.abs(c) < .5) continue; let a0 = Math.atan2(x0, z0), a1 = Math.atan2(x1, z1), w = a1 - a0; if (w > Math.PI) w -= TAU; else if (w < -Math.PI) w += TAU; if (w < 0) { a0 = a1; w = -w; } if (w < W) continue; const u = (a0 + Math.PI) / W, b0 = Math.ceil(u), b1 = Math.floor(u + w / W), kh = h / c, kl = low / c, ring = Math.ceil(Math.max(Math.hypot(x0, z0), Math.hypot(x1, z1)) / RING);
        for (let b = b0; b < b1; b++) { const m = b % BINS, d0 = nx * sn[m] + nz * cs[m], d1 = nx * sn[m + 1] + nz * cs[m + 1], s = Math.min(d0 * kh, d1 * kh); if (s <= high[m] || (low > 0 && Math.max(d0 * kl, d1 * kl) > high[m])) continue; high[m] = s; let j = n[m]; const z = m * STEPS * 2; if (j && step[z + j * 2 - 2] >= ring) { /* (further ones that reach less say nothing more) */ let r0 = j - 1; while (r0 > 0 && step[z + r0 * 2 - 2] >= ring) r0--; j = r0; } else if (j === STEPS) j = STEPS - 1; step[z + j * 2] = Math.max(ring, j ? step[z + j * 2 - 2] : 0); step[z + j * 2 + 1] = s; n[m] = j + 1; } } }
    this.ms = this.ms * .9 + (performance.now() - t0) * .1;
  }
  /** is a thing (middle x, z, half width r, its highest point) behind houses? */
  hidden(x: number, z: number, r: number, top: number): boolean {
    if (!this.on) return false; const dx = x - this.at.x, dz = z - this.at.z, d = Math.sqrt(dx * dx + dz * dz), R = r + 2.2, near = d - R; if (near < 14) return false; const up = top + .6 - this.at.y, s = up > 0 ? up / near : up / (d + R), ring = Math.floor(near / RING), c = Math.atan2(dx, dz) + Math.PI, q = R / d, h = q + q * q * q * .25 /* >= asin */, b0 = Math.floor((c - h) / W), b1 = Math.floor((c + h) / W), { step, n } = this;
    for (let b = b0; b <= b1; b++) { const m = ((b % BINS) + BINS) % BINS, o = m * STEPS * 2; let j = n[m] - 1; while (j >= 0 && step[o + j * 2] > ring) j--; if (j < 0 || step[o + j * 2 + 1] <= s) return false; } return true;
  }
}

/** ?whole=1 draws the big meshes whole, as before (to compare) */
const WHOLE = new URLSearchParams(location.search).has('whole');
export class PartsDrawer {
  private planes = new Float32Array(24); private cam: any = null; private stamp = -1; private np = 0; private m = new THREE.Matrix4(); seen: Uint32Array = new Uint32Array(0); private behind = new Uint8Array(0); off = WHOLE; /** drawn, left out: triangles */ drawn = 0; left = 0;
  constructor(private r: THREE.WebGPURenderer, public horizon: Horizon) {
    const be = r.backend as any, draw = be.draw.bind(be); be.draw = (ro: any, info: any) => { const o = ro.object, p: Parts | undefined = o.userData.parts; if (!p) { draw(ro, info); return; } const n = this.pick(p, ro.camera, o); if (!n) return; o._multiDrawStarts = p.s; o._multiDrawCounts = p.c; o._multiDrawCount = n; o._multiDrawBytesPerElement = 1; o.isBatchedMesh = true; try { draw(ro, info); } finally { o.isBatchedMesh = false; } };
  }
  /** the four sides (and the near plane) of what a camera sees */
  private look(cam: any) { const k = (this.r as any).info.render.calls; if (this.cam === cam && this.stamp === k) return; this.cam = cam; this.stamp = k; const e = this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, P = this.planes; let q = 0; const put = (s: number, row: number) => { P[q++] = e[3] + s * e[row]; P[q++] = e[7] + s * e[4 + row]; P[q++] = e[11] + s * e[8 + row]; P[q++] = e[15] + s * e[12 + row]; }; put(1, 0); put(-1, 0); put(1, 1); put(-1, 1); if (cam.isPerspectiveCamera) { P[q++] = e[3]; P[q++] = e[7]; P[q++] = e[11]; P[q++] = e[15]; } this.np = q; }
  private pick(p: Parts, cam: any, o: any): number {
    this.look(cam); const S = p.s ??= new Int32Array(p.n), C = p.c ??= new Int32Array(p.n), B = p.box, P = this.planes, np = this.np, shadow = label.now.charCodeAt(0) === 115 && label.now.startsWith('shadow'), pic = label.now === 'picture', H = this.horizon, hide = pic && H.on && !this.off, F = pic ? p.face : undefined, ex = cam.matrixWorld.elements[12], ez = cam.matrixWorld.elements[14], who = p.who; let n = 0, end = -1; void o;
    for (let i = 0; i < p.n; i++) { const c = p.count[i]; if (!c) continue; const s = p.start[i]; if (this.off) { if (p.must && p.skip!(i, shadow)) { this.left += c; continue; } } else { if (p.skip?.(i, shadow)) { this.left += c; continue; } const b = i * 6; let out = false; for (let k = 0; k < np; k += 4) { const a = P[k], u = P[k + 1], v = P[k + 2]; if (a * B[a > 0 ? b + 3 : b] + u * B[u > 0 ? b + 4 : b + 1] + v * B[v > 0 ? b + 5 : b + 2] + P[k + 3] < 0) { out = true; break; } } if (!out && F) { const f = i * 3; if ((F[f] || F[f + 1]) && F[f] * ex + F[f + 1] * ez < F[f + 2] - .8) out = true; } if (!out && hide) { const w = who ? who[i] : -1; if (w >= 0) { if (this.seen[w] !== H.version) { this.seen[w] = H.version; this.behind[w] = this.house(w) ? 1 : 0; } out = this.behind[w] === 1; if (!out && c > 240) { const V = p.v ??= new Uint32Array(p.n); if (V[i] >> 1 !== (H.version & 0x7fffffff)) { const x = (B[b] + B[b + 3]) / 2, z = (B[b + 2] + B[b + 5]) / 2; V[i] = ((H.version << 1) | (H.hidden(x, z, Math.hypot(B[b + 3] - x, B[b + 5] - z), B[b + 4]) ? 1 : 0)) >>> 0; } out = (V[i] & 1) === 1; } } else { const x = (B[b] + B[b + 3]) / 2, z = (B[b + 2] + B[b + 5]) / 2; out = H.hidden(x, z, Math.hypot(B[b + 3] - x, B[b + 5] - z), B[b + 4]); } } if (out) { this.left += c; continue; } }
      if (s === end) C[n - 1] += c; else { S[n] = s; C[n] = c; n++; } end = s + c; this.drawn += c; }
    return n;
  }
  // --- houses: one answer for all their meshes
  private hb = new Float32Array(0);
  /** middle x, z, half width, highest point of every house */ houses(n: number) { this.hb = new Float32Array(n * 4); this.seen = new Uint32Array(n); this.behind = new Uint8Array(n); return this.hb; }
  private house(w: number) { const b = this.hb, o = w * 4; return this.horizon.hidden(b[o], b[o + 1], b[o + 2], b[o + 3]); }
}
