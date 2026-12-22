import * as THREE from 'three';
import { World, ROAD_W, VERGE, HALF, hash, fbm, smooth, type Road } from './world';
import { seaward } from './places';
import { LEAN } from './lean';

/** what stands round a circuit, and the buildings of each place: barriers grown along the road, everything else set down from the kit */
export type Put = (k: string, x: number, y: number, z: number, r: number, g?: number, b?: number) => void;
interface Strip { P: number[]; N: number[]; C: number[]; U: number[]; I: number[] }
const GALV = [.69, .70, .71], CONC = [.66, .65, .63], STON = [.60, .56, .48];

export class Trackside {
  /** squares something stands on: nothing grows there */
  private taken = new Set<number>(); meshes: THREE.Mesh[] = [];
  constructor(private w: World, private put: Put, private mat: THREE.Material) {}
  keep = (x: number, z: number) => this.taken.has(Math.floor((x + HALF) / 8) * 1024 + Math.floor((z + HALF) / 8));
  private take(x: number, z: number, r: number) { for (let a = -r; a <= r; a += 6) for (let b = -r; b <= r; b += 6) if (a * a + b * b <= r * r) this.taken.add(Math.floor((x + a + HALF) / 8) * 1024 + Math.floor((z + b + HALF) / 8)); }
  private mesh(S: Strip, r = 7) {
    if (!S.I.length) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.P, 3)); g.setAttribute('aNor', new THREE.Float32BufferAttribute(S.N, 4)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(S.C, 4)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(S.U, 2)); g.setIndex(S.I); g.computeBoundingSphere(); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); g.instanceCount = 1; const m = new THREE.Mesh(g, this.mat); m.matrixAutoUpdate = false; m.userData.r = r; this.meshes.push(m);
  }
  private static new(): Strip { return { P: [], N: [], C: [], U: [], I: [] }; }
  private quad(S: Strip, a: number[], b: number[], c: number[], d: number[], n: number[], col: number[], kind: number, uv: number[][], ao = 1) { const k = S.P.length / 3; [a, b, c, d].forEach((p, i) => { S.P.push(...p); S.N.push(n[0], n[1], n[2], ao); S.C.push(col[0], col[1], col[2], kind / 255); S.U.push(...uv[i]); }); const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], g = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2]; if (g >= 0) S.I.push(k, k + 1, k + 2, k, k + 2, k + 3); else S.I.push(k, k + 2, k + 1, k, k + 3, k + 2); }

  /** barriers, posts, fences */
  walls() {
    const w = this.w, kind = w.place.barrier; for (const r of w.roads) for (const q of [0, 1] as const) { const sg = q ? 1 : -1, W = r.wall![q], n = r.n, h = r.len / n; const pits = (i: number) => { const t = r.track!, K = r.len / t.len, s = i * h; return (t.pitSide > 0 ? 1 : 0) === q && s > t.pit[0] * K && s < t.pit[1] * K; };
      const C = LEAN ? 144 : 48; for (let a = 0; a < n; a += C) {
        const S = Trackside.new(), F = Trackside.new(), m = Math.min(C, n - a);
        for (let k = 0; k < m; k++) {
          const i = a + k, j = (i + 1) % n; const at = (i2: number, o: number) => { const d = (W[i2] + o) * sg; return [r.x[i2] - r.tz[i2] * d, r.z[i2] + r.tx[i2] * d]; }; const base = (i2: number) => { const [x, z] = at(i2, .2); return w.height(x, z); }; const ya = base(i), yb = base(j); const nx = r.tz[i] * sg, nz = -r.tx[i] * sg;
          const strip = (prof: [number, number][], col: number[], kd: number, uv?: (v: number, e: number) => number[]) => { for (let p = 0; p < prof.length - 1; p++) { const [o0, h0] = prof[p], [o1, h1] = prof[p + 1], A = at(i, o0), B = at(j, o0), C = at(j, o1), D = at(i, o1), l = Math.hypot(o1 - o0, h1 - h0) || 1, up = (o1 - o0) / l, out = (h1 - h0) / l; const N = [nx * out, up * 1, nz * out]; const flat = Math.abs(h1 - h0) < .3 && Math.abs(o1 - o0) > .3, s0 = i * h, s1 = s0 + h, U = flat ? ((v: number, e: number) => [((e ? s1 : s0) / 4 % 14 + 16) / 32, (v / 4 + 16) / 32]) : uv ?? ((v: number, e: number) => [((e ? s1 : s0) / 4 % 14 + 16) / 32, (v / 4 + 16) / 32]); this.quad(S, [A[0], ya + h0, A[1]], [B[0], yb + h0, B[1]], [C[0], yb + h1, C[1]], [D[0], ya + h1, D[1]], N, col, kd, flat ? [U(o0, 0), U(o0, 1), U(o1, 1), U(o1, 0)] : [U(h0, 0), U(h0, 1), U(h1, 1), U(h1, 0)]); } };
          const post = (o: number, y0: number, y1: number, t: number, col: number[], kd: number) => { const [x, z] = at(i, o), T = [r.tx[i] * t, r.tz[i] * t], M = [nx * t, nz * t]; for (const [e, f, N] of [[T, M, [nx, 0, nz]], [M, [-T[0], -T[1]], [-r.tx[i], 0, -r.tz[i]]], [[-M[0], -M[1]], T, [r.tx[i], 0, r.tz[i]]]] as number[][][]) this.quad(S, [x - e[0] + f[0], ya + y0, z - e[1] + f[1]], [x + e[0] + f[0], ya + y0, z + e[1] + f[1]], [x + e[0] + f[0], ya + y1, z + e[1] + f[1]], [x - e[0] + f[0], ya + y1, z - e[1] + f[1]], N, col, kd, [[.5, .5], [.5, .5], [.5, .5], [.5, .5]]); };
          if (kind === 'stone') { strip([[0, -.5], [0, .62], [-.05, .64], [-.05, .74], [.50, .74], [.50, .64], [.45, .62], [.45, -.9]], STON, 6); continue; }
          if (kind === 'wall' || pits(i)) { const ad = Math.floor(i / 4), on = hash(ad, q + 3) < .72, id = Math.floor(hash(ad, q + 9) * 15.99), u0 = (i % 4) / 4, cu = id % 4 / 4 + .002, cv = Math.floor(id / 4) / 8 + .004; strip([[0, -.4], [0, .16]], CONC, 0); if (on) strip([[0, .16], [0, .98]], [1, 1, 1], 3, (v, e) => [cu + ((sg < 0 ? u0 + e / 4 : 1 - u0 - e / 4)) * .246, cv + (1 - (v - .16) / .82) * .117]); else strip([[0, .16], [0, .98]], CONC, 0); strip([[0, .98], [.04, 1.04], [.30, 1.04], [.34, .98], [.34, -.4]], CONC, 0); }
          else { for (const y of [.18, .53, .88]) strip([[0, y], [-.055, y + .06], [-.055, y + .12], [0, y + .155], [-.055, y + .19], [-.055, y + .25], [0, y + .31]], GALV, 1); if (i % 2 === 0) post(.10, -.3, 1.22, .05, GALV, 1); }
          // the fence keeps the wheels in and the people out
          if (w.place.kind === 'track') { const top = 4.1, A = at(i, .42), B = at(j, .42); this.quad(F, [A[0], ya + 1.0, A[1]], [B[0], yb + 1.0, B[1]], [B[0], yb + top, B[1]], [A[0], ya + top, A[1]], [nx, 0, nz], [.42, .43, .44], 10, [[(i * h) % 64, 1], [(i * h) % 64 + h, 1], [(i * h) % 64 + h, top], [(i * h) % 64, top]]); if (i % 2 === 0) { post(.46, .4, top + .1, .04, GALV, 1); } }
        }
        this.mesh(S); this.mesh(F, 3);
      } }
  }
  private side(r: Road, i: number, sg: number, o: number) { const d = o * sg; return { x: r.x[i] - r.tz[i] * d, z: r.z[i] + r.tx[i] * d, r: Math.atan2(r.tz[i] * sg, -r.tx[i] * sg) }; }
  /** is there room d metres out on this side, clear of any other part of the track? */
  private room(r: Road, i: number, sg: number, a: number, b: number) { for (let o = a; o <= b; o += 6) { const p = this.side(r, i, sg, o), h = this.w.near(p.x, p.z, b + 14); if (h && Math.abs(h.d) < Math.min(o - 3, 1e9)) return false; if (this.keep(p.x, p.z)) return false; if (this.w.nature(p.x, p.z) < this.w.water + 1.5) return false; } return true; }

  circuit() {
    const w = this.w, r = w.roads[0], t = r.track!, n = r.n, h = r.len / n, K = r.len / t.len, ix = (s: number) => ((Math.round(s * K / h) % n) + n) % n, put = this.put, G = (p: { x: number; z: number }) => w.nature(p.x, p.z), ps = t.pitSide > 0 ? 1 : -1; const W = (i: number, sg: number) => r.wall![sg > 0 ? 1 : 0][i];
    { const i = ix(t.start), y = r.y[i]; put('lights', r.x[i], y, r.z[i], Math.atan2(-r.tx[i], -r.tz[i])); }
    // pits: garages, then the paddock behind them
    const back = VERGE + 1.5; for (let s = Math.max(t.pit[0] + 40, t.start - 230); s < Math.min(t.pit[1] - 30, t.start + 170); s += 12 / K) { const i = ix(s), p = this.side(r, i, ps, back); if (Math.abs(r.k[i]) > 1 / 700) continue; put('pit', p.x, r.y[i] - .05, p.z, p.r); this.take(p.x, p.z, 16); if (hash(Math.round(s), 4) < .55) { const q = this.side(r, i, ps, back + 30); if (w.near(q.x, q.z, 30)) continue; put(`truck${'ABC'[Math.floor(hash(Math.round(s), 7) * 2.99)]}`, q.x, G(q), q.z, p.r + Math.PI / 2); this.take(q.x, q.z, 12); } else { const q = this.side(r, i, ps, back + 26); if (!w.near(q.x, q.z, 26)) { put('marquee', q.x, G(q), q.z, p.r); this.take(q.x, q.z, 8); } } }
    { const i = ix(t.start + 190), p = this.side(r, i, ps, back + 4); if (this.room(r, i, ps, back + 2, back + 14)) { put('tower', p.x, G(p) - .2, p.z, p.r); this.take(p.x, p.z, 14); } }
    // stands: along the straight, then at the corners worth watching
    const row = (s0: number, s1: number, sg: number, k: string) => { let last: { x: number; z: number } | null = null; for (let s = s0; s < s1; s += 1) { const i = ix(s), o = Math.max(W(i, sg) + 2.2, 11), p = this.side(r, i, sg, o); if (last && Math.hypot(p.x - last.x, p.z - last.z) < 10.05) continue; if (!this.room(r, i, sg, o + 1, o + 15)) continue; const f = this.side(r, i, sg, o + 10); put(k, p.x, Math.min(G(p), G(f) + 1.2) - .1, p.z, p.r); this.take(f.x, f.z, 11); last = p; } };
    row(t.start - 170, t.start + 130, -ps, 'standA'); const C = t.corners.map((c) => c as number[]).map((c) => ({ c, tight: Math.max(...[0, 1, 2, 3, 4].map((q) => Math.abs(r.k[ix(c[0] + (((c[2] - c[0]) % t.len + t.len) % t.len) * q / 4)]))) })).sort((a, b) => b.tight - a.tight).slice(0, w.place.stands); C.forEach(({ c }, m) => { const out = -c[3]; row(c[1] - 26, c[1] + 44 + (m % 3) * 12, out, m % 3 === 1 ? 'standB' : 'standA'); });
    // tyre walls where a car would arrive head-on, countdown boards before them
    const ty = [new Uint8Array(n), new Uint8Array(n)]; for (const c of t.corners as number[][]) { const out = -c[3], q = out > 0 ? 1 : 0, len = ((c[2] - c[0]) % t.len + t.len) % t.len; const kmax = Math.max(...[.2, .4, .6, .8].map((f) => Math.abs(r.k[ix(c[0] + len * f)]))); if (kmax < 1 / 160) continue; let last: { x: number; z: number } | null = null; for (let s = -10; s < len * .8 + 20; s += .5) { const i = ix(c[0] + s), p = this.side(r, i, out, W(i, out) - 1.12); if (last && Math.hypot(p.x - last.x, p.z - last.z) < 3.98) continue; put('tyres', p.x, w.height(p.x, p.z) - .03, p.z, p.r); for (let e = -2; e <= 2; e++) ty[q][(i + e + n) % n] = 1; last = p; }
      const pre = [80, 140, 190].every((q2) => Math.abs(r.k[ix(c[0] - q2)]) < 1 / 260); if (pre) for (const [k, d] of [['b150', 150], ['b100', 100], ['b50', 50]] as const) { const i = ix(c[0] - d + 6), p = this.side(r, i, out, Math.min(W(i, out) - .9, ROAD_W + 3.4)); put(k, p.x, w.height(p.x, p.z), p.z, Math.atan2(-r.tx[i], -r.tz[i])); } }
    r.tyre = ty as [Uint8Array, Uint8Array];
    // boards on the armco down the straights, posts for the marshals, bridges
    if (w.place.barrier === 'armco') for (const sg of [-1, 1]) { let last: { x: number; z: number } | null = null; for (let i = 0; i < n; i++) { if (hash(Math.floor(i / 34), sg + 5) < .52 || Math.abs(r.k[i]) > 1 / 330 || W(i, sg) > ROAD_W + 9) continue; const p = this.side(r, i, sg, W(i, sg) + .26); if (last && Math.hypot(p.x - last.x, p.z - last.z) < 6.05) continue; put(`ad${Math.floor(hash(i, sg + 2) * 15.99)}`, p.x, w.height(p.x, p.z) + 1.12, p.z, p.r); last = p; } }
    for (let s = 120; s < t.len; s += 310) { const sg = hash(s, 3) < .5 ? -1 : 1, i = ix(s), p = this.side(r, i, sg, W(i, sg) + 1.5); if (this.keep(p.x, p.z)) continue; put('hut', p.x, w.nature(p.x, p.z) + (W(i, sg) + 1.5 < VERGE - 7 ? r.y[i] - w.nature(p.x, p.z) : .2), p.z, p.r); this.take(p.x, p.z, 4); }
    let br = 0; for (let s = t.start + t.len * .22; s < t.start + t.len * .95 && br < 2; s += 12) { const i = ix(s); if (Math.abs(r.k[i]) < 1 / 900 && this.room(r, i, 1, 18, 24) && this.room(r, i, -1, 18, 24)) { put('bridge', r.x[i], r.y[i], r.z[i], Math.atan2(-r.tx[i], -r.tz[i])); br++; s += t.len * .33; } }
    if (w.place.lit) { let c = 0; for (let s = 0; s < t.len; s += 46) { const sg = c++ & 1 ? 1 : -1, i = ix(s), p = this.side(r, i, sg, Math.max(W(i, sg), 13) + 5); if (this.keep(p.x, p.z)) continue; const o = w.near(p.x, p.z, 16); if (o && Math.abs(o.d) < 14) continue; put('mast', p.x, G(p), p.z, p.r); this.take(p.x, p.z, 4); } }
  }
  /** farms, villages, a sea front: what tells one place from another */
  country() {
    const w = this.w, r = w.roads[0], id = w.place.id, n = r.n, put = this.put; const spots = (count: number, seed: number, d0: number, d1: number, flat: number, fn: (x: number, z: number, y: number, k: number) => void, gap = 26) => { const got: number[][] = []; for (let k = 0; k < count * 30 && got.length < count; k++) { const i = Math.floor(hash(k, seed) * n), sg = hash(k, seed + 1) < .5 ? -1 : 1, o = d0 + (d1 - d0) * hash(k, seed + 2) ** 1.6, x = r.x[i] - r.tz[i] * o * sg, z = r.z[i] + r.tx[i] * o * sg; if (Math.abs(x) > 1950 || Math.abs(z) > 1950 || w.dist(x, z) < d0 * .9 || got.some((g) => Math.hypot(g[0] - x, g[1] - z) < gap)) continue; let lo = 1e9, hi = -1e9; for (const [a, b] of [[0, 0], [6, 6], [-6, 6], [6, -6], [-6, -6]]) { const y = w.nature(x + a, z + b); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > flat || lo < w.water + 3 || this.keep(x, z)) continue; got.push([x, z]); this.take(x, z, 12); fn(x, z, lo, got.length - 1); } };
    const toward = (x: number, z: number) => { let b = 1e12, bi = 0; for (let i = 0; i < n; i += 6) { const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d < b) { b = d; bi = i; } } return Math.atan2(r.x[bi] - x, r.z[bi] - z); };
    if (id === 'serena') {
      const V = ['villaA', 'villaB', 'villaC', 'villaD']; spots(46, 11, 24, 190, 4.2, (x, z, y, k) => put(V[Math.floor(hash(k, 91) * 3.99)], x, y + .9, z, toward(x, z) + (hash(k, 3) - .5) * .5), 21); const s = seaward()!;
      // the light stands at the end of the opening straight, boats lie off the shore
      let best = -1e9, bi = 0; for (let i = 0; i < n; i++) { const q = r.x[i] * s[0] + r.z[i] * s[1]; if (q > best) { best = q; bi = i; } } for (let o = 24; o < 60; o += 2) { const x = r.x[bi] + s[0] * o, z = r.z[bi] + s[1] * o, y = w.nature(x, z); if (y < 14) { const X = x - s[0] * 9, Z = z - s[1] * 9; put('lighthouse', X, w.nature(X, Z) - .3, Z, Math.atan2(s[0], s[1])); this.take(X, Z, 14); break; } }
      for (let k = 0; k < 26; k++) { const u = (hash(k, 61) - .5) * 2600, v = s[2] + 60 + 700 * hash(k, 62), x = s[0] * v - s[1] * u, z = s[1] * v + s[0] * u; if (Math.abs(x) < 2040 && Math.abs(z) < 2040 && w.nature(x, z) > -6) continue; put('boat', x, w.water - .25, z, hash(k, 63) * 6.28); }
    } else if (id === 'zandvoort') { for (let k = -9; k <= 9; k++) { if (hash(k, 5) < .18) continue; const x = -668 - 14 * hash(k, 6), z = k * 62; put('flats', x, w.nature(x, z) - .4, z, -Math.PI / 2 + (hash(k, 8) < .5 ? Math.PI : 0)); this.take(x, z, 22); if (k % 2 === 0) { const X = -905, y = Math.max(w.nature(X, z), .6) + 1.4; put('pavilion', X, y, z + 20, -Math.PI / 2); } } put('wheel', -712, w.nature(-712, 95) - .3, 95, Math.PI / 2); for (let k = 0; k < 12; k++) put('boat', -1420 - 480 * hash(k, 2), -.25, (hash(k, 3) - .5) * 2600, hash(k, 4) * 6.28); }
    else if (id === 'sakhir') { spots(9, 31, 220, 520, 3, (x, z, y) => put('flats', x, y - .3, z, toward(x, z)), 60); spots(7, 37, 45, 110, 2.5, (x, z, y, k) => put(`truck${'ABC'[k % 3]}`, x, y, z, hash(k, 4) * 6)); }
    else if (id === 'monza') spots(9, 41, 120, 420, 3, (x, z, y, k) => put(k % 2 ? 'villaB' : 'villaA', x, y + .4, z, toward(x, z)), 60);
    else if (id !== 'redmesa') spots(id === 'spielberg' ? 26 : 16, 51, 90, 520, 5, (x, z, y, k) => put(['chaletA', 'barn', 'chaletB', 'chaletC', 'barn'][k % 5], x, y + .4, z, toward(x, z) + hash(k, 5)), 34);
    if (w.place.kind === 'road') { let last = -99; for (let i = 0; i < n; i++) { const k = r.k[i]; if (Math.abs(k) < 1 / 95 || i - last < 7) continue; const out = -Math.sign(k), o = r.wall![out > 0 ? 1 : 0][i] + 1.0, p = this.side(r, i, out, o); put(k > 0 ? 'chevR' : 'chevL', p.x, Math.max(w.nature(p.x, p.z), r.y[i] - .3), p.z, Math.atan2(-r.tx[i], -r.tz[i])); last = i; } }
    void fbm; void smooth;
  }
}
