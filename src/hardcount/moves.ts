import { clamp, qaxis, qexp, qmul } from './m.ts';
import { B, Motion, NB, fk, kid } from './motion.ts';
import { basis, limb, unfk } from './body.ts';
/**
 * Two things the captures don't have, posed from film of the real thing and laid into the same database (README, Hard Count): the sprint of a man
 * timed over forty yards (4.6 steps a second, thigh nearly level in front, heel to the seat, hands from hip to chin), and a quarterback's throw
 * (side on, a short step, hips open before the shoulders, elbow at shoulder height, over the top and across to the other hip).
 */
type N3 = [number, number, number];
/** hips: height, forward, side; pelvis and back: pitch, turn, side; feet: side, forward, lift, heel up, turned out; wrists; elbows; palms and fingers */
interface Key { f: number; hip?: N3; pel?: N3; sp?: N3; hd?: [number, number]; L?: number[]; R?: number[]; l?: N3; r?: N3; le?: N3; re?: N3; lp?: N3; lf?: N3; rp?: N3; rf?: N3; sh?: [number, number]; cu?: [number, number] }
const CH: [keyof Key, number[]][] = [['hip', [0.93, 0, 0]], ['pel', [0, 0, 0]], ['sp', [0, 0, 0]], ['hd', [0, 0]], ['L', [0.13, 0, 0, 0, 0.16]], ['R', [-0.13, 0, 0, 0, -0.16]], ['l', [0.3, 1.0, 0.12]], ['r', [-0.3, 1.0, 0.12]], ['le', [0.6, -0.5, -0.5]], ['re', [-0.6, -0.5, -0.5]], ['lp', [-1, 0, 0]], ['lf', [0, -1, 0.2]], ['rp', [1, 0, 0]], ['rf', [0, -1, 0.2]], ['sh', [0, 0]], ['cu', [0.35, 0.35]]];
/** a smooth line through the keys that name this number, flat where it turns */
function curve(ts: number[], vs: number[], t: number) {
  const n = ts.length; if (n < 2 || t <= ts[0]) return vs[0]; if (t >= ts[n - 1]) return vs[n - 1]; let i = 0; while (t > ts[i + 1]) i++; const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, s = (k: number) => { if (k === 0 || k === n - 1) return 0; const a = (vs[k] - vs[k - 1]) / (ts[k] - ts[k - 1]), b = (vs[k + 1] - vs[k]) / (ts[k + 1] - ts[k]); return a * b <= 0 ? (a + b) * 0.18 : (a + b) / 2; }, u2 = u * u, u3 = u2 * u;
  return vs[i] * (2 * u3 - 3 * u2 + 1) + vs[i + 1] * (3 * u2 - 2 * u3) + h * (s(i) * (u3 - 2 * u2 + u) + s(i + 1) * (u3 - u2));
}
const t8 = new Float32Array(12), q4 = new Float32Array(4), TOE = 0.118, ANK = 0.074;
function hand(off: Float32Array, lq: Float32Array, P: Float32Array, G: Float32Array, side: number, n: number[], f: number[], curl: number) {
  const h = side > 0 ? B.handL : B.handR; let l = Math.hypot(n[0], n[1], n[2]) || 1; const a = n[0] / l, b = n[1] / l, c = n[2] / l, k = f[0] * a + f[1] * b + f[2] * c; let x = f[0] - k * a, y = f[1] - k * b, z = f[2] - k * c; l = Math.hypot(x, y, z); if (l < 0.05) return; x *= side / l; y *= side / l; z *= side / l; basis(q4, 0, x, y, z, -a, -b, -c); G.set(q4, h * 4); qexp(lq, (h + 1) * 4, 0, 0, -side * curl); kid(off, lq, h + 1, 1, P, G);
}
/** keys to a clip. The way the hips travel becomes the root's own speed, so his feet stay where they land */
function add(mo: Motion, n: string, t: 'act' | 'loco', len: number, keys: Key[], o: { go?: number; v?: number; loop?: boolean; on: (f: number) => number }) {
  const F0 = mo.frames, F = F0 + len, grow = (a: Float32Array, k: number) => { const b = new Float32Array(F * k); b.set(a); return b; }; mo.q = grow(mo.q, NB * 4); mo.hip = grow(mo.hip, 3); mo.vel = grow(mo.vel, 3); { const b = new Uint8Array(F); b.set(mo.feet); mo.feet = b; const e = new Int32Array(F); e.set(mo.endOf); mo.endOf = e; } mo.frames = F;
  const tr = CH.map(([k, d]) => { const ks = keys.filter((q) => q[k] !== undefined); return d.map((v, i) => (ks.length ? { t: ks.map((q) => q.f), v: ks.map((q) => (q[k] as number[])[i] ?? v) } : { t: [0], v: [v] })); }), at = (c: number, f: number) => tr[c].map((x) => curve(x.t, x.v, f)), off = mo.off, P = new Float32Array(NB * 3), G = new Float32Array(NB * 4), lq = new Float32Array(NB * 4);
  for (let f = 0; f < len; f++) {
    const [hip, pel, sp, hd, L, R, l, r, le, re, lp, lf, rp, rf, sh, cu] = CH.map((_, i) => at(i, f)), z0 = hip[1]; lq.fill(0); for (let i = 0; i < NB; i++) lq[i * 4 + 3] = 1; const eul = (i: number, x: number, y: number, z: number) => { qaxis(t8, 0, 0, 1, 0, y); qaxis(t8, 4, 1, 0, 0, x); qmul(q4, 0, t8, 0, t8, 4); qaxis(t8, 8, 0, 0, 1, z); qmul(lq, i * 4, q4, 0, t8, 8); };
    eul(0, pel[0], pel[1], pel[2]); for (const b of [B.spine1, B.spine2, B.chest]) eul(b, sp[0] / 3, sp[1] / 3, sp[2] / 3); for (const b of [B.neck, B.head]) eul(b, (hd[0] - (pel[0] + sp[0]) * 0.8) / 2, (hd[1] - (pel[1] + sp[1]) * 0.95) / 2, -(pel[2] + sp[2]) * 0.35); qaxis(lq, B.clavL * 4, 0, 0, 1, sh[0]); qaxis(lq, B.clavR * 4, 0, 0, 1, -sh[1]);
    const h = new Float32Array([hip[2], hip[0], 0]); fk(off, lq, 0, 0, 0, h, 1, P, G);
    for (const [b, e] of [[B.thighL, L], [B.thighR, R]] as [number, number[]][]) { const p = e[3], c = Math.cos(p), sn = Math.sin(p), y = e[4], cy = Math.cos(y), sy = Math.sin(y), d = TOE + ANK * sn - TOE * c; qaxis(t8, 0, 0, 1, 0, y); qaxis(t8, 4, 1, 0, 0, p); qmul(G, (b + 2) * 4, t8, 0, t8, 4); qaxis(lq, (b + 3) * 4, 1, 0, 0, -clamp(p, 0, 0.9) * clamp(1 - e[2] / 0.05, 0, 1)); limb(off, lq, P, G, 1, b, 0, e[0] + sy * d, 0.012 + e[2] + ANK * c + TOE * sn, e[1] - z0 + cy * d, sy, 0.05, cy, 1); }
    limb(off, lq, P, G, 1, B.uarmL, 1, l[0], l[1], l[2] - z0, le[0], le[1], le[2], 1); limb(off, lq, P, G, 1, B.uarmR, -1, r[0], r[1], r[2] - z0, re[0], re[1], re[2], 1); hand(off, lq, P, G, 1, lp, lf, cu[0]); hand(off, lq, P, G, -1, rp, rf, cu[1]);
    const u = unfk(G, 0); if (f) for (let i = 0; i < NB; i++) { const a = ((F0 + f - 1) * NB + i) * 4, j = i * 4; if (mo.q[a] * u[j] + mo.q[a + 1] * u[j + 1] + mo.q[a + 2] * u[j + 2] + mo.q[a + 3] * u[j + 3] < 0) for (let k = 0; k < 4; k++) u[j + k] = -u[j + k]; }
    mo.q.set(u, (F0 + f) * NB * 4); mo.hip.set(h, (F0 + f) * 3); mo.vel[(F0 + f) * 3 + 1] = o.v ?? (at(0, Math.min(f + 1, len - 1))[1] - z0) * 30; mo.endOf[F0 + f] = F - 1; mo.feet[F0 + f] = o.on(f);
  }
  const c = { n, t, a: F0, l: len, go: o.go, loop: o.loop, lock: o.loop }; mo.clips.push(c); if (t === 'act') mo.act[n] = c;
}
/** one leg through a whole stride, 0 where it lands: forward, off the grass, heel up. Stance is a straight line back at the speed he runs */
const SWING: N3[] = [[-0.98, 0.13, 1.4], [-0.95, 0.29, 1.75], [-0.72, 0.42, 1.8], [-0.36, 0.44, 1.45], [0.06, 0.37, 0.95], [0.46, 0.29, 0.45], [0.8, 0.22, 0.12], [0.98, 0.15, -0.06], [0.93, 0.07, -0.08], [0.78, 0.02, 0.0]];
function leg(ph: number, z0: number, z1: number, duty: number, k: number): N3 { ph -= Math.floor(ph); if (ph < duty) { const u = ph / duty; return [z0 + (z1 - z0) * u, 0, 0.06 + 0.98 * u * u]; } const n = SWING.length, u = ((ph - duty) / (1 - duty)) * (n + 1), i = Math.floor(u), f = u - i, g = (j: number): N3 => (j <= 0 ? [z1, 0, 1.04] : j > n ? [z0, 0, 0.06] : [SWING[j - 1][0] * 0.56 * lerp1(0.88, 1, k), SWING[j - 1][1] * lerp1(0.82, 1, k), SWING[j - 1][2]]), a = g(i), b = g(i + 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
const lerp1 = (a: number, b: number, t: number) => a + (b - a) * t;
function sprint(mo: Motion, v: number, rate: number) {
  const T = 60 / rate, k = clamp((v - 7) / 2.4, -0.6, 1), duty = lerp1(0.25, 0.2, k), z0 = lerp1(0.4, 0.39, k), z1 = z0 - (v * duty * T) / 30, len = Math.round(T * 3), keys: Key[] = [];
  for (let f = 0; f < len; f++) {
    const p = f / T, a = leg(p, z0, z1, duty, k), b = leg(p + 0.5, z0, z1, duty, k), w = Math.cos((p - 0.24) * 2 * Math.PI), arm = (s: number): N3 => { const c = s * w, q = 1 - c * c; return [0.215 - 0.075 * c + 0.05 * q, 1.2 + 0.2 * c - 0.11 * q, 0.16 + 0.25 * c + 0.02 * q]; }, L = arm(1), R = arm(-1), y = 0.17 * w;
    keys.push({ f, hip: [0.925 - 0.028 * Math.cos((p - 0.11) * 4 * Math.PI), 0, 0.018 * Math.cos((p - 0.1) * 2 * Math.PI)], pel: [0.19, y, 0.05 * Math.cos((p - 0.12) * 2 * Math.PI)], sp: [0.06, -y * 2.3, 0], hd: [-0.04, 0], L: [0.075, a[0], a[1], a[2], 0.05], R: [-0.075, b[0], b[1], b[2], -0.05],
      l: L, r: [-R[0], R[1], R[2]], le: [0.5, -0.35 - 0.35 * w, -1], re: [-0.5, -0.35 + 0.35 * w, -1], lf: [-0.2, -0.35 + 0.85 * w, 0.75], rf: [0.2, -0.35 - 0.85 * w, 0.75], cu: [0.75, 0.75], sh: [0.05 + 0.05 * w, 0.05 - 0.05 * w] });
  }
  add(mo, 'sprint' + v, 'loco', len, keys, { v, on: (f) => { const p = f / T, g = (x: number) => x - Math.floor(x) < duty; return (g(p) ? 1 : 0) | (g(p + 0.5) ? 2 : 0); } });
}
/** the pass. `go` is the frame the ball leaves his hand */
const PASS: Key[] = [
  { f: 0, hip: [0.88, 0, 0], pel: [0.05, -1.15, 0], sp: [0.06, 0.05, 0], hd: [0, 0], L: [0.0, 0.17, 0, 0, -0.75], R: [-0.06, -0.24, 0, 0, -1.45], l: [-0.1, 1.33, 0.2], r: [-0.2, 1.33, 0.05], le: [0.2, -0.8, 0.6], re: [-0.5, -0.7, -0.6], rp: [0.35, 0.1, 0.9], rf: [0.3, 0.9, 0], lp: [-0.5, 0.2, -0.8], lf: [-0.4, 0.8, 0], cu: [0.3, 0.32] },
  { f: 4, hip: [0.87, 0.01, 0], pel: [0.02, -1.28, -0.03], sp: [-0.02, -0.12, -0.05], L: [0.02, 0.36, 0.09, 0.1, -0.35], R: [-0.06, -0.24, 0, 0, -1.45], l: [-0.02, 1.4, 0.42], r: [-0.26, 1.5, -0.24], le: [0.4, 0.1, 0.9], re: [-0.75, 0.15, -0.6], rp: [-0.2, 0.2, 1], rf: [0.1, 1, -0.2] },
  { f: 7, hip: [0.85, 0.13, 0], pel: [0.04, -0.92, -0.04], sp: [-0.09, -0.42, -0.08], L: [0.05, 0.53, 0, -0.04, -0.12], R: [-0.06, -0.24, 0, 0.25, -1.2], l: [0.12, 1.42, 0.62], r: [-0.42, 1.7, -0.26], le: [0.9, 0.1, 0.5], re: [-0.9, 0.0, -0.15], rp: [0, 0.35, 1], rf: [0.15, 0.7, -0.75], sh: [0.05, 0.12] },
  { f: 9, hip: [0.85, 0.25, 0], pel: [0.08, -0.38, -0.05], sp: [-0.04, -0.42, -0.14], R: [-0.07, -0.24, 0, 0.5, -0.8], l: [0.3, 1.24, 0.5], r: [-0.44, 1.76, 0.06], le: [0.9, -0.3, -0.3], re: [-0.75, -0.1, 0.75], rp: [0, 0.55, 0.9], rf: [0.1, 0.55, -0.9], sh: [0, 0.2] },
  { f: 11, hip: [0.87, 0.36, 0], pel: [0.13, 0.02, -0.05], sp: [0.1, 0.12, -0.2], L: [0.05, 0.53, 0, 0, -0.1], R: [-0.08, -0.22, 0, 0.75, -0.45], l: [0.3, 1.17, 0.47], r: [-0.26, 2.02, 0.7], le: [0.7, -0.4, -0.7], re: [-0.8, -0.3, 0.2], rp: [0, -0.25, 1], rf: [0.05, 0.95, 0.35], sh: [0, 0.28], cu: [0.4, 0.1] },
  { f: 14, hip: [0.87, 0.45, 0], pel: [0.2, 0.3, -0.02], sp: [0.26, 0.42, -0.1], R: [-0.09, -0.12, 0.03, 1.0, -0.25], l: [0.3, 1.12, 0.5], r: [-0.02, 1.4, 1.02], re: [-0.8, 0.2, 0.1], rp: [-0.3, -0.75, -0.45], rf: [0.15, -0.5, 0.9], sh: [0, 0.12], cu: [0.4, 0.2] },
  { f: 18, hip: [0.88, 0.52, 0], pel: [0.18, 0.4, 0], sp: [0.24, 0.42, 0], L: [0.05, 0.53, 0, 0.05, -0.05], R: [-0.13, 0.12, 0.1, 0.75, -0.1], l: [0.31, 1.06, 0.56], r: [0.17, 1.02, 0.82], re: [-0.8, -0.1, 0.2], rp: [0.4, -0.3, -0.8], rf: [0.35, -0.9, 0.2] },
  { f: 24, hip: [0.9, 0.58, 0], pel: [0.08, 0.12, 0], sp: [0.12, 0.12, 0], R: [-0.15, 0.55, 0, 0, -0.16], L: [0.07, 0.53, 0, 0, 0.05], l: [0.3, 1.0, 0.72], r: [-0.12, 1.02, 0.86], re: [-0.7, -0.5, -0.3], rp: [1, 0, 0], rf: [0.2, -0.6, 0.6] },
  { f: 30, hip: [0.91, 0.58, 0], pel: [0.05, 0, 0], sp: [0.06, 0, 0], l: [0.29, 1.0, 0.72], r: [-0.29, 1.0, 0.72], R: [-0.15, 0.56, 0, 0, -0.16] }];
/** locked up with a man: hips low and back, chest out over the toes, feet wide and chopping, never crossing. One round, over and over */
function drive(mo: Motion) {
  const T = 15, keys: Key[] = []; for (let f = 0; f <= T; f++) {
    const p = f / T, foot = (q: number) => { q -= Math.floor(q); const u = q < 0.62 ? q / 0.62 : 1 - (q - 0.62) / 0.38, up = q < 0.62 ? 0 : Math.sin(((q - 0.62) / 0.38) * Math.PI); return [0.1 - 0.24 * u, 0.075 * up, 0.12 + 0.4 * (q < 0.62 ? u * u : 1 - (q - 0.62) / 0.38)]; }, a = foot(p), b = foot(p + 0.5), w = Math.sin(p * 2 * Math.PI);
    keys.push({ f, hip: [0.735 + 0.012 * Math.cos(p * 4 * Math.PI), -0.06, 0.022 * w], pel: [0.5, 0.07 * w, 0.03 * w], sp: [0.06, -0.09 * w, 0], hd: [-0.06, 0], L: [0.25, a[0] - 0.12, a[1], a[2], 0.28], R: [-0.25, b[0] - 0.2, b[1], b[2], -0.28], l: [0.17, 1.16, 0.62], r: [-0.17, 1.16, 0.62], le: [0.8, -0.6, -0.2], re: [-0.8, -0.6, -0.2], lp: [-0.15, 0.1, 1], rp: [0.15, 0.1, 1], lf: [-0.25, 1, 0.1], rf: [0.25, 1, 0.1], cu: [0.25, 0.25] });
  }
  add(mo, 'drive', 'act', T + 1, keys, { v: 0, loop: true, on: (f) => { const g = (x: number) => x - Math.floor(x) < 0.6; return (g(f / T) ? 1 : 0) | (g(f / T + 0.5) ? 2 : 0); } });
}
/** the captures with these laid in */
export function moves(buf: ArrayBuffer, lite = false) { return new Motion(buf, lite, (mo) => { mo.own = 5.3; for (const [v, r] of [[5.7, 3.6], [6.5, 3.85], [7.4, 4.1], [8.3, 4.3], [9.2, 4.5], [10.1, 4.65]]) sprint(mo, v, r); drive(mo); add(mo, 'pass', 'act', 31, PASS, { go: 11, on: (f) => (f < 2 || f > 6 ? 1 : 0) | (f < 14 || f > 23 ? 2 : 0) }); }); }
