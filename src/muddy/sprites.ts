// Muddy Sunday: the people. Each figure is a little skeleton (hips, knees, elbows, a lean) posed by numbers, then
// drawn joint by joint as shaded pixels: far limbs first, near limbs last, a dark line round the lot. So every frame
// of a run, a throw or a fall is a real pose, and linemen are built differently from receivers. Drawn facing right.
import type { Kit, Pos } from './data.ts';

const hex = (c: string) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function mix(a: string, b: string, t: number) { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; return [c, g]; }
export const INK = '#17111f';
export const SKIN = [['#f6cfa8', '#e0a87e', '#b87a58'], ['#e6b485', '#c68d5f', '#976441'], ['#c08a5c', '#9d6a42', '#73492d'], ['#93603d', '#734729', '#51301c'], ['#6b4530', '#4f3122', '#352016']];

/** cloth in three tones: lit from above and in front, cool in the shade */
type Ramp = [string, string, string];
const ramps = new Map<string, Ramp>();
export const ramp = (c: string): Ramp => { let r = ramps.get(c); if (!r) { const [a, b, d] = hex(c), lum = (a * 0.3 + b * 0.6 + d * 0.1) / 255; ramps.set(c, (r = [mix(c, '#fff3d6', lum > 0.8 ? 0.6 : 0.34), c, mix(c, '#1c1440', lum > 0.8 ? 0.26 : 0.4)])); } return r; };

export type Build = 'big' | 'mid' | 'slim';
export const buildOf = (p: Pos): Build => (p === 'OL' || p === 'DL' ? 'big' : p === 'WR' || p === 'CB' || p === 'S' || p === 'K' ? 'slim' : 'mid');
const B: Record<Build, { sh: number; waist: number; arm: number; leg: number; tor: number; belly: number }> = {
  big: { sh: 6.6, waist: 4.7, arm: 1.75, leg: 2.15, tor: 8.2, belly: 1.2 }, mid: { sh: 5.7, waist: 3.5, arm: 1.5, leg: 1.8, tor: 8.2, belly: 0 }, slim: { sh: 5, waist: 2.9, arm: 1.3, leg: 1.55, tor: 8, belly: 0 },
};

type V = [number, number];
/** angles in radians from straight down, forward positive. `rot` tips the whole body over its hips */
interface Pose { hip: number; lean: number; rot?: number; legs: [V, V]; arms: [V, V]; head?: number; ball?: 'near' | 'far' | 'tuck' | 'high'; low?: boolean }
const PI = Math.PI;
function run(i: number, carry = false, stiff = false): Pose {
  const a = (i / 8) * PI * 2, leg = (q: number): V => { const th = 0.18 + 0.92 * Math.sin(q); return [th, th - 0.22 - 1.35 * Math.max(0, Math.cos(q))]; }, arm = (q: number): V => { const u = -0.05 - 0.95 * Math.sin(q); return [u, u + 1.5]; };
  return { hip: 8.6 + Math.abs(Math.sin(a)) * 0.2 + Math.max(0, Math.sin(a * 2 + 0.6)) * 1.1, lean: 0.3, legs: [leg(a), leg(a + PI)], arms: carry ? [[0.25, 1.95], stiff ? [1.45, 1.6] : arm(a + PI)] : [arm(a), arm(a + PI)], ball: carry ? 'tuck' : undefined };
}
const POSE: Record<string, Pose> = {
  stand0: { hip: 8.8, lean: 0.04, legs: [[0.16, 0.06], [-0.2, -0.12]], arms: [[-0.1, 0.25], [0.15, 0.4]] },
  stand1: { hip: 8.6, lean: 0.07, legs: [[0.2, 0.04], [-0.24, -0.1]], arms: [[-0.16, 0.28], [0.2, 0.46]] },
  hips: { hip: 8.8, lean: 0.02, legs: [[0.2, 0.06], [-0.22, -0.1]], arms: [[-0.75, 0.75], [0.75, -0.7]] },
  ready: { hip: 7.6, lean: 0.5, legs: [[0.85, -0.2], [-0.35, -0.75]], arms: [[0.2, 0.75], [0.45, 1.05]] },
  crouch: { hip: 7.4, lean: 0.42, legs: [[0.8, -0.35], [0.05, -0.65]], arms: [[0.5, 1.35], [0.75, 1.6]] },
  three: { hip: 7.6, lean: 1.12, legs: [[0.75, -0.55], [-0.25, -0.95]], arms: [[0.02, 0.06], [0.5, 1.9]], head: -0.35 },
  under: { hip: 7.8, lean: 0.34, legs: [[0.5, -0.1], [-0.1, -0.45]], arms: [[0.7, 1.25], [0.8, 1.3]] },
  qb0: { hip: 8.6, lean: 0.02, legs: [[0.42, 0.12], [-0.42, -0.3]], arms: [[0.45, 2.3], [0.7, 2.2]], ball: 'high' },
  qb1: { hip: 8.3, lean: 0.04, legs: [[0.5, 0.05], [-0.36, -0.42]], arms: [[0.42, 2.3], [0.68, 2.2]], ball: 'high' },
  wind: { hip: 8.4, lean: -0.2, legs: [[0.62, 0.35], [-0.5, -0.5]], arms: [[-1.75, -2.9], [1.3, 1.5]], ball: 'near' },
  throw0: { hip: 8.4, lean: 0.26, legs: [[0.7, 0.2], [-0.5, -0.8]], arms: [[2.1, 1.85], [0.3, 1.3]] },
  throw1: { hip: 8.3, lean: 0.46, legs: [[0.65, 0], [-0.55, -1.1]], arms: [[1.15, 0.8], [-0.4, 0.5]] },
  hand: { hip: 8.2, lean: 0.25, legs: [[0.5, 0], [-0.4, -0.5]], arms: [[1, 1.4], [0.9, 1.35]], ball: 'near' },
  catch0: { hip: 8.8, lean: 0.12, legs: [[0.75, -0.3], [-0.4, -0.9]], arms: [[2.3, 2.75], [2.05, 2.6]], head: 0.3 },
  catch1: { hip: 8.8, lean: 0.2, legs: [[0.3, -0.5], [-0.1, -0.9]], arms: [[1.5, 2.1], [1.35, 2]] },
  jump: { hip: 9.6, lean: -0.05, legs: [[0.35, -0.6], [-0.3, -0.75]], arms: [[2.75, 2.95], [2.5, 2.8]], head: 0.35 },
  block0: { hip: 7.9, lean: 0.5, legs: [[0.75, -0.15], [-0.55, -0.7]], arms: [[1.35, 1.6], [1.15, 1.75]] },
  block1: { hip: 8.1, lean: 0.46, legs: [[0.35, -0.5], [-0.15, -0.4]], arms: [[1.25, 1.75], [1.4, 1.6]] },
  wrap: { hip: 8, lean: 0.62, legs: [[0.7, -0.1], [-0.6, -0.9]], arms: [[1.5, 1.9], [1.3, 2.1]] },
  dive: { hip: 5.2, lean: 0.1, rot: 1.28, legs: [[-0.1, -0.35], [-0.35, -0.7]], arms: [[2.8, 3], [2.55, 2.8]], low: true },
  fall0: { hip: 7.6, lean: 0.2, rot: 0.55, legs: [[0.4, -0.4], [-0.5, -0.9]], arms: [[1.6, 1.9], [1, 1.6]], low: true },
  fall1: { hip: 5, lean: 0.15, rot: 1.05, legs: [[0.2, -0.6], [-0.3, -1]], arms: [[2.2, 2.6], [1.4, 1.9]], low: true },
  down0: { hip: 2.9, lean: 0.05, rot: 1.5, legs: [[0.05, -0.2], [-0.3, -0.8]], arms: [[2.5, 2.2], [0.6, 1.3]], low: true },
  down1: { hip: 2.8, lean: 0.05, rot: -1.5, legs: [[0.5, -0.6], [0.05, 0.1]], arms: [[-0.4, 0.4], [1.9, 2.3]], low: true },
  rise: { hip: 5.6, lean: 0.75, legs: [[1.3, -0.2], [-0.3, -1.5]], arms: [[0.15, 0.2], [0.6, 1.1]] },
  juke0: { hip: 7.4, lean: 0.1, rot: -0.28, legs: [[0.95, 0.35], [-0.1, -0.7]], arms: [[0.25, 1.95], [-0.9, 0.2]], ball: 'tuck' },
  juke1: { hip: 7.4, lean: 0.36, rot: 0.2, legs: [[0.3, -0.7], [-0.75, -0.75]], arms: [[0.25, 1.95], [1.2, 2]], ball: 'tuck' },
  hold: { hip: 8.8, lean: 0.05, legs: [[0.16, 0.06], [-0.2, -0.12]], arms: [[0.25, 1.95], [0.15, 0.4]], ball: 'tuck' },
  up0: { hip: 8.8, lean: -0.04, legs: [[0.25, 0.1], [-0.28, -0.12]], arms: [[2.75, 3.05], [-2.75, -3.05]], head: 0.25 },
  up1: { hip: 9.4, lean: -0.08, legs: [[0.6, -0.9], [-0.15, -0.8]], arms: [[2.5, 3.2], [-2.5, -3.2]], head: 0.3 },
  spike: { hip: 8, lean: 0.4, legs: [[0.6, 0], [-0.4, -0.6]], arms: [[0.7, 0.2], [-1, -0.4]] },
  sad: { hip: 8.4, lean: 0.3, legs: [[0.12, 0], [-0.16, -0.1]], arms: [[0.1, 0.15], [0.25, 0.3]], head: -0.5 },
  kick0: { hip: 8.6, lean: -0.05, legs: [[-1, -1.9], [0.2, 0.05]], arms: [[1, 1.2], [-1, -0.8]] },
  kick1: { hip: 8.8, lean: -0.24, legs: [[1.55, 1.5], [-0.15, -0.2]], arms: [[-0.9, -0.4], [1.3, 1.5]] },
  knee: { hip: 5, lean: 0.3, legs: [[1.45, 0.05], [0.1, -1.5]], arms: [[1, 0.8], [0.8, 0.7]] },
  point: { hip: 8.7, lean: 0.05, legs: [[0.2, 0.06], [-0.22, -0.1]], arms: [[1.5, 1.55], [-0.1, 0.4]] },
};
for (let i = 0; i < 8; i++) { POSE[`run${i}`] = run(i); POSE[`carry${i}`] = run(i, true); POSE[`stiff${i}`] = run(i, true, true); }

export const SW = 44, SH = 40, FOOT = 34, MIDX = 21;
/** how big the people are drawn: small, as in the game this follows */
export const SK = 0.74;
/** pixels as colours, plus which part painted them, so parts can be edged against each other */
class Pix {
  c: (string | null)[] = new Array(SW * SH).fill(null); part = new Int8Array(SW * SH); n = 0;
  put(x: number, y: number, col: string, p = this.n) { if (x < 0 || y < 0 || x >= SW || y >= SH) return; const i = y * SW + x; this.c[i] = col; this.part[i] = p; }
  /** a shaded capsule from a to b; tones light, base, dark. `edge` leaves a dark rim where it crosses other parts */
  limb(a: V, b: V, r0: number, r1: number, t: Ramp, edge = true) {
    this.n++; const x0 = Math.floor(Math.min(a[0], b[0]) - r0 - 2), x1 = Math.ceil(Math.max(a[0], b[0]) + r0 + 2), y0 = Math.floor(Math.min(a[1], b[1]) - r0 - 2), y1 = Math.ceil(Math.max(a[1], b[1]) + r0 + 2), dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-6;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - a[0], py = y + 0.5 - a[1], u = Math.max(0, Math.min(1, (px * dx + py * dy) / L)), ox = px - dx * u, oy = py - dy * u, d = Math.hypot(ox, oy), r = r0 + (r1 - r0) * u;
      if (d <= r) { const s = (ox * 0.45 - oy * 0.9) / r; this.put(x, y, s > 0.42 ? t[0] : s < -0.38 ? t[2] : t[1]); } else if (edge && d <= r + 0.75 && this.has(x, y)) this.put(x, y, mix(t[2], INK, 0.55));
    }
  }
  has(x: number, y: number) { return x >= 0 && y >= 0 && x < SW && y < SH && this.c[y * SW + x] !== null; }
  /** a filled four-cornered shape, shaded across `n` */
  quad(p: V[], t: Ramp, nx: number, ny: number, edge = true) {
    this.n++; const cx = p.reduce((s, q) => s + q[0], 0) / 4, cy = p.reduce((s, q) => s + q[1], 0) / 4;
    const inside = (x: number, y: number, g: number) => { for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], ex = b[0] - a[0], ey = b[1] - a[1], m = Math.hypot(ex, ey) || 1; if (((x - a[0]) * ey - (y - a[1]) * ex) / m > g) return false; } return true; };
    for (let y = Math.floor(Math.min(...p.map((q) => q[1])) - 1); y <= Math.max(...p.map((q) => q[1])) + 1; y++) for (let x = Math.floor(Math.min(...p.map((q) => q[0])) - 1); x <= Math.max(...p.map((q) => q[0])) + 1; x++) {
      if (inside(x + 0.5, y + 0.5, 0.35)) { const s = ((x + 0.5 - cx) * nx + (y + 0.5 - cy) * ny) / 5; this.put(x, y, s > 0.5 ? t[0] : s < -0.42 ? t[2] : t[1]); } else if (edge && inside(x + 0.5, y + 0.5, 1) && this.has(x, y)) this.put(x, y, mix(t[2], INK, 0.5));
    }
  }
}
const NUM: Record<string, string> = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001011001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111' };
const step = (from: V, ang: number, len: number, rot: number): V => { const a = ang - rot; return [from[0] + Math.sin(a) * len, from[1] + Math.cos(a) * len]; };
const hash = (x: number, y: number) => { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

export interface Look { tone: number; num: number; build: Build; /** 0 player; 1 coach in a cap; 2 official in stripes */ kind?: 0 | 1 | 2 }
function figure(kit: Kit, k: Look, pose: Pose, mud: number): HTMLCanvasElement {
  const P = new Pix(), tx = (q: V): V => [MIDX + (q[0] - MIDX) * SK, FOOT + (q[1] - FOOT) * SK], L = (a: V, c: V, r0: number, r1: number, t: Ramp, e = true): void => P.limb(tx(a), tx(c), Math.max(0.6, r0 * SK), Math.max(0.55, r1 * SK), t, e), b = B[k.build], rot = pose.rot ?? 0, hip: V = [MIDX - Math.sin(rot) * 1, FOOT - pose.hip], tl = pose.lean + rot, kind = k.kind ?? 0;
  const up = (d: number, side = 0): V => [hip[0] + Math.sin(tl) * d + Math.cos(tl) * side, hip[1] - Math.cos(tl) * d + Math.sin(tl) * side];
  const skin = SKIN[k.tone] as unknown as Ramp, jer = kind === 1 ? ramp(kit.helm) : kind === 2 ? ramp('#f2f0ea') : ramp(kit.jersey), pant = kind ? ramp(kind === 2 ? '#efece2' : '#4a4038') : ramp(kit.pants), sock = kind ? pant : ramp(kit.sock), shoe: Ramp = ['#5b5368', '#322b3c', '#1d1726'], glove = kind ? skin : ramp(mix(kit.stripe, '#ffffff', 0.25));
  const far = (r: Ramp): Ramp => [r[1], mix(r[1], r[2], 0.6), mix(r[2], INK, 0.25)];
  const T = 4.9, S = 4.7, leg = (i: 0 | 1, sh: (r: Ramp) => Ramp) => {
    const root: V = [hip[0] + (i ? -0.9 : 0.9) * Math.cos(tl), hip[1] + 0.4], kn = step(root, pose.legs[i][0], T, rot), ft = step(kn, pose.legs[i][1], S, rot);
    L(root, kn, b.leg + 0.55, b.leg + 0.1, sh(pant)); L(kn, ft, b.leg - 0.05, b.leg - 0.45, sh(sock), false);
    const fa = pose.legs[i][1] - rot, toe: V = [ft[0] + Math.cos(fa) * 2.1, ft[1] - Math.sin(fa) * 2.1 + 0.2]; L([ft[0], ft[1] + 0.3], toe, 1.15, 0.9, sh(shoe), false);
  };
  const sh0 = up(b.tor - 1.2), U = 4.3, A = 4.2;
  const arm = (i: 0 | 1, sh: (r: Ramp) => Ramp) => {
    const root: V = [sh0[0] + (i ? 1.5 : -1.6) * Math.cos(tl), sh0[1] + (i ? 1.5 : -1.6) * Math.sin(tl) + 0.4], el = step(root, pose.arms[i][0], U, rot), hd = step(el, pose.arms[i][1], A, rot);
    L(el, hd, b.arm, b.arm - 0.25, sh(skin)); L(root, [root[0] + (el[0] - root[0]) * 0.8, root[1] + (el[1] - root[1]) * 0.8], b.arm + 0.75, b.arm + 0.35, sh(jer)); L(hd, [hd[0] + 0.01, hd[1]], b.arm + 0.05, b.arm, sh(glove), false); return hd;
  };
  const ball = (at0: V, ang = 0) => { P.n++; const at = tx(at0), bs = 0.82; for (let y = -3; y <= 3; y++) for (let x = -4; x <= 4; x++) { const u = (x * Math.cos(ang) + y * Math.sin(ang)) / bs, v = (-x * Math.sin(ang) + y * Math.cos(ang)) / bs, d = (u * u) / 12.5 + (v * v) / 4.4; const X = Math.round(at[0] - 0.5) + x, Y = Math.round(at[1] - 0.5) + y; if (d <= 1) P.put(X, Y, Math.abs(v) < 0.6 && Math.abs(u) < 1.6 ? '#f7ecd8' : v < -0.4 ? '#c87a42' : '#8f4a22'); else if (d <= 1.75 && P.has(X, Y)) P.put(X, Y, '#3a1c12'); } };
  const lo = (i: 0 | 1) => { const el = step([sh0[0] + (i ? 1.5 : -1.6), sh0[1]], pose.arms[i][0], U, rot); return step(el, pose.arms[i][1], A + 1.6, rot); };

  arm(1, far); leg(1, far);
  // the trunk: trousers, belt, jersey, then pads over the shoulders
  L(up(-0.2), up(1.2), b.waist * 0.82, b.waist * 0.8, pant, false);
  leg(0, (r) => r);
  const n: V = [Math.cos(tl) * 0.75, -0.75];
  P.quad([up(0.9, -b.waist), up(b.tor, -b.sh + 0.7), up(b.tor, b.sh - 0.7), up(0.9, b.waist + b.belly)].map(tx), jer, n[0], n[1]);
  if (!kind) for (let s = -b.waist + 0.5; s <= b.waist + b.belly - 0.5; s += 0.7) { const q = tx(up(0.9, s)); P.put(Math.floor(q[0]), Math.floor(q[1]), mix(kit.stripe, INK, 0.25)); }
  L(up(b.tor - 0.9, -b.sh + 1.9), up(b.tor - 0.9, b.sh - 1.9), 2.15, 2.15, jer, false);
  if (kind === 2) for (let s = -5; s <= 5; s += 2) for (let d = 1.4; d < b.tor + 1; d += 0.5) { const q = tx(up(d, s)); if (P.has(Math.floor(q[0]), Math.floor(q[1]))) P.put(Math.floor(q[0]), Math.floor(q[1]), '#26202f'); }
  if (!kind) {
    // sleeve bar and number
    const tr = ramp(kit.trim);
    if (SK > 0.9 && Math.abs(rot) < 0.4 && tl < 0.75) { const t = String(k.num), o = up(b.tor * 0.52, t.length > 1 ? -0.6 : 0.4), x0 = Math.round(o[0] - (t.length > 1 ? 3.5 : 1.5)), y0 = Math.round(o[1] - 2.2); [...t].forEach((ch, i) => { for (let q = 0; q < 15; q++) if (NUM[ch][q] === '1') { const x = x0 + i * 4 + (q % 3), y = y0 + ((q / 3) | 0); if (P.has(x, y)) P.put(x, y, tr[1]); } }); }
  }
  if (pose.ball === 'far') ball(lo(1));
  // the head: a helmet with a shell, a stripe, a face and a cage; or a cap and hair
  const ht = tl * 0.55 - (pose.head ?? 0) * 0.5 + rot * 0.35, neck = up(b.tor + 0.6, 0.5), hc: V = [neck[0] + Math.sin(tl) * 3.4 + 0.5, neck[1] - Math.cos(tl) * 3.4]; P.n++;
  const hp = tx(hc), hel = ramp(kit.helm), str = ramp(kit.stripe), cage = mix(kit.stripe, '#e9e6f0', 0.7), cs = Math.cos(ht), sn = Math.sin(ht);
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 9; x++) {
    const X = Math.floor(hp[0]) + x, Y = Math.floor(hp[1]) + y, rx = (X + 0.5 - hp[0]) / SK, ry = (Y + 0.5 - hp[1]) / SK, u = rx * cs + ry * sn, v = -rx * sn + ry * cs, d = (u * u) / 29 + (v * v) / 25;
    if (kind) { const dd = (u * u) / 15 + (v * v) / 17; if (dd <= 1) P.put(X, Y, v < -1.2 ? (kind === 2 ? '#2b2433' : hel[v < -2.8 ? 0 : 1]) : u > 0.6 ? skin[v > 2 ? 1 : 0] : u > -2 ? skin[1] : '#3a2a22'); else if (v > -1.8 && v < -0.6 && u > 0 && u < 6) P.put(X, Y, kind === 2 ? '#17111f' : hel[2]); else if (dd < 1.5 && P.has(X, Y)) P.put(X, Y, INK); if (Math.abs(u - 2.4) < 0.5 && Math.abs(v - 0.3) < 0.5) P.put(X, Y, INK); continue; }
    if (d <= 1) {
      const open = u > 1.5 && v > -1.1 && v < 4.2, s = (u * 0.5 - v * 0.9) / 5;
      let c = s > 0.5 ? hel[0] : s < -0.4 ? hel[2] : hel[1];
      if (v < -0.4 && Math.abs(u + 0.6 + v * 0.12) < 1.05) c = s > 0.42 ? str[0] : str[1];
      if (open) c = v < -0.2 ? skin[1] : u > 4.2 ? skin[0] : skin[v > 2.6 ? 1 : 0];
      if (u > -1.9 && u < -0.7 && v > 0.8 && v < 2) c = hel[2];
      P.put(X, Y, c);
    } else if (d <= 1.42 && P.has(X, Y)) P.put(X, Y, INK);
  }
  if (!kind) {
    const at = (u: number, v: number, c: string) => P.put(Math.floor(hp[0] + (u * cs - v * sn) * SK), Math.floor(hp[1] + (u * sn + v * cs) * SK), c);
    at(3.6, 0.2, INK); at(3.6, -0.5, INK); at(-1.8, -3.6, '#ffffff'); at(-2.6, -3.1, hel[0]); at(-0.8, -3.9, hel[0]);
    for (let u = 1.8; u <= 6; u += 0.5) { at(u, 2.1, cage); at(u - 0.2, 4.1, cage); } for (let v = 1.4; v <= 4.2; v += 0.5) at(6, v, cage); at(4, 3.1, cage); at(6, 5, mix(cage, INK, 0.4));
  }
  if (pose.ball === 'high') ball([lo(0)[0] - 0.6, lo(0)[1] - 0.5], -0.9);
  if (pose.ball === 'tuck') { const q = up(3.6, 2.8); ball(q, -0.5 + tl); }
  if (pose.ball === 'near') ball(lo(0), pose === POSE.wind ? 0.3 : 0);
  arm(0, (r) => r);

  // mud, thickest at the boots, in patches that sit still from frame to frame
  if (mud > 0) for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (P.has(x, y)) { const low = Math.max(0, (y - 10) / (FOOT - 10)), v = hash(x >> 1, (y >> 1) + 90) * 0.65 + hash(x, y) * 0.35; if (v < mud * (pose.low ? 0.6 : 0.1 + low * low * 0.8)) P.put(x, y, v < mud * 0.22 ? '#4b3222' : hash(x + 7, y) < 0.5 ? '#70492e' : '#5d3c27'); }
  const [c, g] = canvas(SW, SH);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const v = P.c[y * SW + x]; if (v) { g.fillStyle = v; g.fillRect(x, y, 1, 1); } else if (P.has(x - 1, y) || P.has(x + 1, y) || P.has(x, y - 1) || P.has(x, y + 1)) { g.fillStyle = INK; g.fillRect(x, y, 1, 1); } }
  return c;
}

const cache = new Map<string, HTMLCanvasElement>();
/** a figure, feet at (MIDX, FOOT) */
export function sprite(kit: Kit, k: Look, frame: string, face: 1 | -1, mud = 0): HTMLCanvasElement {
  const m = Math.min(4, Math.round(mud * 4)), key = `${kit.helm}${kit.jersey}${kit.pants}|${k.tone}|${k.num}|${k.build}|${k.kind ?? 0}|${frame}|${face}|${m}`; let c = cache.get(key);
  if (!c) {
    if (cache.size > 6000) cache.clear();
    const src = figure(kit, k, POSE[frame] ?? POSE.stand0, m * 0.2);
    // turned round, the number would read backwards: draw the mirrored figure without it, then put it back
    if (face === 1) c = src; else { const [f, g] = canvas(SW, SH), bare = figure({ ...kit, trim: kit.jersey }, k, POSE[frame] ?? POSE.stand0, m * 0.2); g.translate(SW, 0); g.scale(-1, 1); g.drawImage(bare, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); const p = POSE[frame] ?? POSE.stand0, tl = p.lean + (p.rot ?? 0); if (Math.abs(p.rot ?? 0) < 0.4 && tl < 0.75 && !k.kind) { const t = String(k.num), cx = SW - (MIDX + Math.sin(tl) * 4.2), cy = FOOT - p.hip - Math.cos(tl) * 4.2, x0 = Math.round(cx - (t.length > 1 ? 2.6 : 1.6)), y0 = Math.round(cy - 2.2), body = [ramp(kit.jersey)[0], ramp(kit.jersey)[1], ramp(kit.jersey)[2]].map((v) => hex(v).join()); const im = g.getImageData(0, 0, SW, SH).data; g.fillStyle = kit.trim; [...t].forEach((ch, i) => { for (let q = 0; q < 15; q++) if (NUM[ch][q] === '1') { const x = x0 + i * 4 + (q % 3), y = y0 + ((q / 3) | 0), j = (y * SW + x) * 4; if (body.includes([im[j], im[j + 1], im[j + 2]].join())) g.fillRect(x, y, 1, 1); } }); } c = f; }
    cache.set(key, c);
  }
  return c;
}

/** a helmet on its own, for scoreboards and menus */
export function helmet(kit: Kit, scale = 3): HTMLCanvasElement {
  const w = 26, h = 22, [c, g] = canvas(w, h), H = ramp(kit.helm), S = ramp(kit.stripe), cage = mix(kit.stripe, '#e9e6f0', 0.7), on = new Uint8Array(w * h), put = (x: number, y: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); on[y * w + x] = 1; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x + 0.5 - 11) / 9.4, v = (y + 0.5 - 10.5) / 8.8, d = u * u + v * v; if (d > 1 || (u > 0.28 && v > 0.12)) continue; const s = u * 0.35 - v * 0.9 - (d > 0.8 && v > 0 ? 0.3 : 0); let col = s > 0.55 ? H[0] : s < -0.3 ? H[2] : H[1]; const k = u + v * 0.1; if (v < 0.05 && k > -0.12 && k < 0.16) col = s > 0.5 ? S[0] : S[1]; if (Math.hypot(u + 0.08, v - 0.38) < 0.17) col = mix(H[2], INK, 0.5); put(x, y, col); }
  put(6, 5, '#ffffff'); put(7, 4, '#ffffff'); put(5, 6, H[0]);
  for (let x = 13; x < 23; x++) { put(x, 12, cage); put(x - 1, 16, cage); } for (let y = 12; y < 18; y++) put(22, y, y > 15 ? mix(cage, INK, 0.35) : cage); for (let x = 14; x < 22; x++) put(x, 18, mix(cage, INK, 0.35)); put(17, 13, cage); put(17, 14, cage); put(17, 15, cage);
  const [o, q] = canvas((w + 2) * scale, (h + 2) * scale); q.fillStyle = INK; const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && on[y * w + x]; for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) q.fillRect((x + 1) * scale, (y + 1) * scale, scale, scale);
  q.drawImage(c, scale, scale, w * scale, h * scale); return o;
}

const HAIR = ['#1e1716', '#3a2519', '#6b4226', '#a8683a', '#d8b26a', '#8f8a86'];
/** head and shoulders, for the office. The same player always has the same face */
export function portrait(p: { id: number; tone: number; age: number; pos: Pos }, kit: Kit, scale = 2): HTMLCanvasElement {
  const n = 32, [c, g] = canvas(n, n), h = (k: number) => hash(p.id * 13 + 5, k * 77 + 3), S = SKIN[p.tone], J = ramp(kit.jersey), R = (x: number, y: number, w: number, hh: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, hh); };
  const hair = p.age > 33 && h(9) < 0.6 ? HAIR[5] : HAIR[Math.floor(h(1) * (p.tone > 2 ? 2 : 5))], hd = mix(hair, INK, 0.35), wide = buildOf(p.pos) === 'big' ? 1 : 0, bg = mix(kit.jersey, '#101a1c', 0.55);
  R(0, 0, n, n, bg); for (let y = 0; y < n; y++) for (let x = (y & 1); x < n; x += 2) if (y > 18) R(x, y, 1, 1, mix(bg, '#000000', 0.25));
  // shoulders, neck
  const sw = 12 + wide * 2; for (let y = 24; y < n; y++) { const w = Math.min(sw, 6 + (y - 23) * 3); R(16 - w, y, w * 2, 1, y < 26 ? J[0] : J[1]); R(16 + w - 3, y, 3, 1, J[2]); } R(9 - wide, 29, 3, 3, kit.trim); R(20 + wide, 29, 3, 3, kit.trim);
  R(12, 20, 8, 6, S[1]); R(12, 22, 8, 2, S[2]); R(11, 25, 10, 1, kit.trim); R(13, 26, 6, 1, kit.trim);
  // head
  const x0 = 10 - wide, w = 12 + wide * 2, top = 7; R(x0, top, w, 13, S[0]); R(x0 + 1, top + 13, w - 2, 1, S[0]); R(x0 + 2, top + 14, w - 4, 1, S[1]); R(x0 + w - 2, top + 1, 2, 12, S[1]); R(x0, top + 12, 1, 1, S[1]); R(x0 - 1, top + 6, 1, 4, S[1]); R(x0 + w, top + 6, 1, 4, S[2]);
  // hair
  const st = Math.floor(h(2) * 7); if (st === 0) { R(x0 - 1, top - 3, w + 2, 5, hair); R(x0, top - 4, w, 1, hair); R(x0 - 1, top + 2, 1, 4, hair); R(x0 + w, top + 2, 1, 4, hd); R(x0 + 2, top - 3, 5, 1, mix(hair, '#ffffff', 0.25)); } else if (st === 1) { R(x0, top - 2, w, 3, hair); R(x0, top + 1, 1, 3, hair); R(x0 + w - 1, top + 1, 1, 3, hd); } else if (st === 2) { for (let i = 0; i < w; i += 2) R(x0 + i, top - 4 + ((i >> 1) & 1), 2, 5, i & 2 ? hair : hd); R(x0 - 1, top, 1, 6, hair); R(x0 + w, top, 1, 6, hd); } else if (st === 3) { R(x0 - 2, top - 4, w + 4, 7, hair); R(x0 - 3, top - 2, 1, 8, hair); R(x0 + w + 2, top - 2, 1, 8, hd); R(x0 - 2, top + 3, 2, 4, hair); R(x0 + w, top + 3, 2, 4, hd); R(x0 + 1, top - 4, 6, 1, mix(hair, '#ffffff', 0.2)); } else if (st === 4) { R(x0 + 4, top - 5, w - 8, 6, hair); R(x0, top - 1, w, 1, mix(S[1], hair, 0.5)); } else if (st === 5) { R(x0 - 1, top - 2, w + 2, 4, kit.stripe); R(x0 - 1, top - 3, w + 2, 1, mix(kit.stripe, '#ffffff', 0.4)); R(x0 + 1, top - 5, w - 2, 2, hair); } else R(x0 + 2, top, 4, 1, mix(S[0], '#ffffff', 0.4));
  // face
  const ey = top + 6; R(x0 + 2, ey, 3, 2, '#f7f3ea'); R(x0 + w - 6, ey, 3, 2, '#f7f3ea'); R(x0 + 3, ey, 2, 2, INK); R(x0 + w - 5, ey, 2, 2, INK); const br = Math.floor(h(3) * 3); R(x0 + 2, ey - 2 + (br === 2 ? 1 : 0), 3, 1, hd); R(x0 + w - 6, ey - 2 + (br === 1 ? 1 : 0), 3, 1, hd);
  R(16, ey + 2, 1, 2, S[1]); R(15, ey + 4, 3, 1, S[2]); const mo = Math.floor(h(4) * 3); R(14, top + 11, mo === 1 ? 5 : 4, 1, mix(S[2], INK, 0.35)); if (mo === 2) R(18, top + 10, 1, 1, mix(S[2], INK, 0.35));
  const be = Math.floor(h(5) * 5); if (be === 0) { R(x0, top + 9, 2, 5, hair); R(x0 + w - 2, top + 9, 2, 5, hd); R(x0 + 1, top + 12, w - 2, 3, hair); R(14, top + 11, 4, 1, mix(S[2], INK, 0.5)); } else if (be === 1) R(13, top + 10, 6, 1, hair); else if (be === 2) R(14, top + 13, 4, 2, hair); if (h(6) < 0.3) { R(x0 + 2, ey + 2, 3, 1, INK); R(x0 + w - 6, ey + 2, 3, 1, INK); }
  if (scale === 1) return c; const [o, q] = canvas(n * scale, n * scale); q.drawImage(c, 0, 0, n * scale, n * scale); return o;
}

// club badges: 13 squares, # main ink, o second colour
const BADGE: Record<string, string[]> = {
  mil: ['...####......', '..##.#ooooo..', '..##.........', '..###........', '....##.......', '.....##......', '...######....', '..#########..', '..##ooo#####.', '...######.oo.', '.....#.#.....', '.....#.#.....', '....##.##....'],
  cop: ['......o......', '.....oo..o...', '...o.ooo.o...', '...oooo#oo...', '..ooo##ooo...', '..oo####oo...', '...oo##oo....', '.###########.', '.##.......##.', '..#########..', '...#######...', '....#####....', '...#######...'],
  sal: ['.##.......##.', '#..#.....#..#', '#.##.....##.#', '.##.......##.', '..#..o.o..#..', '...#.#.#.#...', '...#######...', '.###oo#oo###.', '#..#######..#', '.##.#####.##.', '#..#.....#..#', '..#.......#..', '.............'],
  pin: ['...##........', '..####....o..', '.######..oo..', '.#######ooo..', '.######oo....', '..####oo.....', '...##oo......', '....oo.......', '...oo........', '..oo.........', '.oo..........', 'oo...........', '.............'],
  dus: ['.....####....', '....##..##...', '....#....##..', '...oo.....#..', '....o.....##.', '..........##.', '....#####.##.', '..#########..', '.##o##o####..', '.#.#######...', '#..#.#.#.#...', '...#.#.#.#...', '.............'],
  har: ['.......##....', '.....####..o.', '...######.o..', '.########..oo', '.########o...', '.########..oo', '...######.o..', '.....####..o.', '..##...##....', '..##.........', '..##.........', '.####........', '.............'],
  app: ['......#.oo...', '.....#.ooo...', '.....#oo.....', '..###.###....', '.#########...', '###########..', '##..#######..', '##.########..', '###########..', '.#########...', '.#########...', '..###.###....', '.............'],
  nig: ['.....###.....', '....#...#....', '....#####....', '...#######...', '...#.o.o.#...', '...#.ooo.#...', '...#ooooo#...', '...#.ooo.#...', '...#..o..#...', '...#######...', '....#####....', '...#######...', '.............'],
  fro: ['......#......', '...#..#..#...', '....#.#.#....', '..#..###..#..', '...#..#..#...', '....#o#o#....', '#####ooo#####', '....#o#o#....', '...#..#..#...', '..#..###..#..', '....#.#.#....', '...#..#..#...', '......#......'],
  bel: ['##.........##', '#.##.....##.#', '#...##.##...#', '##...###...##', '.##.#####.##.', '...#######...', '...#o###o#...', '...#######...', '....#####....', '....#####....', '.....###.....', '......#......', '.....oo......'],
  quo: ['.............', '....#####....', '..#########..', '.###########.', '.##o#####o##.', '#############', '#####ooo#####', '######o######', '.###########.', 'oo#########oo', 'ooo#######ooo', 'o.o.#####.o.o', '.............'],
  sun: ['...oo...oo...', '..oooo.oooo..', '..ooooooooo..', '...ooooooo...', '....#####....', '...o#o#o#o...', '..##.###.##..', '..#ooooooo#..', '..#########..', '..#ooooooo#..', '...#######...', '....#ooo#....', '......#......'],
};
const lum = (c: string) => { const [r, g, b] = hex(c); return (r * 0.3 + g * 0.6 + b * 0.1) / 255; };
/** the two inks a club's badge is drawn in so that it reads on the club's own colour */
export const inks = (main: string, alt: string): [string, string] => (lum(main) > 0.58 ? ['#241d1a', '#fff8e6'] : ['#f7f0de', Math.abs(lum(alt) - lum(main)) > 0.2 && lum(alt) > 0.4 && lum(alt) < 0.85 ? alt : '#ffc93c']);
export function badge(id: string, main: string, alt: string, scale: number): HTMLCanvasElement { const [c, g] = canvas(13 * scale, 13 * scale); BADGE[id].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') return; g.fillStyle = ch === '#' ? main : alt; g.fillRect(x * scale, y * scale, scale, scale); })); return c; }
