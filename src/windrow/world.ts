/**
 * Where everything is: the lie of the land, the lake, the lawns, beds and paths. Plain numbers, no drawing.
 * Metres; x east, y up, z south. The lake (its surface is y = 0) lies south of the garden, the house stands at the top, looking down over it.
 */
export const HALF = 88, MASK = 4096, CELL = 0.125, GRID = Math.round(HALF * 2 / CELL);
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const PERM = (() => { const r = rng(77), p = new Float32Array(65536); for (let i = 0; i < 65536; i++) p[i] = r() * 2 - 1; return p; })();
const at = (x: number, y: number) => PERM[((x & 255) | ((y & 255) << 8)) >>> 0];
/** smooth noise, -1..1 */
export function noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10); return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); }
function fbm(x: number, y: number, n: number) { let a = .5, s = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y); const t = x * 1.62 - y * 1.18; y = x * 1.18 + y * 1.62; x = t + 17.3; a *= .5; } return s; }

/** metres to the shore: positive on land */
export function shore(x: number, z: number) { const px = (x + 20) / 300, pz = (z - 238) / 188, k0 = Math.hypot(px, pz), k1 = Math.hypot(px / 300, pz / 188); return (k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -180) + 3.2 * noise(x / 23, z / 23) + 1.1 * noise(x / 7, z / 7 + 9); }

export const HOUSE = { x: 10, z: -46, w: 8.2, d: 4.6, y: 0 }, BARN = { x: 55, z: -45, w: 5.2, d: 3.8, y: 0, turn: -.35 }, START = { x: 45.5, z: -33.5, h: Math.PI * .5 };
function land(x: number, z: number) {
  const d = shore(x, z), out = Math.hypot(Math.max(0, Math.abs(x) - 84), Math.max(0, -84 - z, z - 70)), nearness = 1 - smooth(0, 120, out);
  let h: number;
  if (d > 0) h = .42 * smooth(0, 3.5, d) + .050 * Math.max(0, d - 2) * (1 - .35 * smooth(60, 160, d)); else h = -Math.min(5, .16 * -d + .004 * d * d);
  const k = smooth(1, 16, d); h += k * (.75 * noise(x / 34, z / 34) + .22 * noise(x / 13 + 4, z / 13) + .030 * noise(x / 3.3, z / 3.3) + .010 * noise(x / 1.1, z / 1.1));
  // the fells: they start gently behind the walls and stand up behind the far shore
  if (nearness < 1 && d > 0) { const r = Math.hypot(x, z), up = smooth(20, 1500, Math.min(d * 1.15, out)), ridge = 1 - Math.sqrt(fbm(x / 900 + 3, z / 900 + 1, 5) ** 2 + .0022) * 1.9 + .06 * fbm(x / 170, z / 170, 3), big = fbm(x / 2100 + 7, z / 2100 + 2, 3), az = Math.atan2(x, z), gap = .30 + .70 * smooth(.25, .95, Math.abs(az + .78)); h += up * (270 * Math.max(0, ridge) ** 1.5 + 260 * (big + .25)) * gap * smooth(40, 1700, r) + (1 - nearness) * smooth(0, 300, d) * (10 * fbm(x / 140, z / 140, 4) + 4); h = Math.max(h, .3 * smooth(0, 4, d)); }
  return h;
}
const pad = (x: number, z: number, cx: number, cz: number, rx: number, rz: number, soft: number) => 1 - smooth(0, soft, Math.hypot(Math.max(0, Math.abs(x - cx) - rx), Math.max(0, Math.abs(z - cz) - rz)));
HOUSE.y = land(10, -36) + .12; BARN.y = land(52, -38);
export function height(x: number, z: number) { let h = land(x, z); const a = pad(x, z, 10, -43, 11, 10.5, 8); if (a > 0) h = lerp(h, HOUSE.y - .05, a); const b = pad(x, z, 52, -41, 9, 7.5, 8); if (b > 0) h = lerp(h, BARN.y, b); return h; }

// ---- the garden's drawing: signed distances, in metres
type P = [number, number];
const seg = (x: number, z: number, a: P, b: P) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const line = (x: number, z: number, L: P[]) => { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, seg(x, z, L[i - 1], L[i])); return d; };
function curve(L: P[], n = 7): P[] { const o: P[] = []; for (let i = 0; i < L.length - 1; i++) { const a = L[Math.max(0, i - 1)], b = L[i], c = L[i + 1], d = L[Math.min(L.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, q = (j: 0 | 1) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); o.push([q(0), q(1)]); } } o.push(L[L.length - 1]); return o; }
export const DRIVE = curve([[92, -24], [74, -29], [60, -33], [46, -33], [33, -33.6], [22, -34.5]]), PATH = curve([[10, -31.5], [11.2, -20], [10, -6], [8, 6.2], [4, 20], [-1.5, 36], [-4, 50]]), WEST = curve([[1, -35], [-10, -34.4], [-20, -28], [-24, -21]]), EAST = curve([[49, -27], [47.2, -18], [48, -12]]);
export interface Tree { x: number; z: number; k: number; s: number; r: number; ring: number; y?: number }
/** k: 0 1 oak, 2 ash, 3 birch, 4 5 apple, 6 pine, 7 willow, 8 bush; ring: bare earth round the foot */
export const TREES: Tree[] = [
  { x: -8, z: -9, k: 0, s: 1, r: 1.3, ring: 2.1 }, { x: 31, z: 27, k: 1, s: 1.05, r: 2.2, ring: 1.7 }, { x: -31, z: 37, k: 7, s: 1.05, r: .4, ring: 1.6 }, { x: -41, z: 18, k: 3, s: 1, r: 0, ring: .8 }, { x: -38.4, z: 21, k: 3, s: .86, r: 2, ring: .7 }, { x: -42.6, z: 22.5, k: 3, s: .92, r: 4, ring: .7 }, { x: 37, z: -22, k: 2, s: .9, r: 3, ring: 1.2 }, { x: 66, z: 20, k: 1, s: .9, r: 5, ring: 1.4 }, { x: 60, z: -6, k: 3, s: 1.05, r: 1, ring: .8 },
];
{ const r = rng(5); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { if ((i === 2 && j === 3) || (i === 5 && j === 0)) continue; TREES.push({ x: -67 + i * 8 + (r() - .5) * .7, z: -43 + j * 8.2 + (r() - .5) * .7, k: 4 + (r() < .5 ? 1 : 0), s: .86 + r() * .3, r: r() * 6.28, ring: .62 }); } }
export const LAWNTREES = TREES.length;
export const BEDS: { a: P; b: P; r: number; kind: 'rose' | 'lavender' | 'mixed' }[] = [
  { a: [-10, -31.6], b: [-3.5, -31.2], r: 1.25, kind: 'mixed' }, { a: [23.5, -30.6], b: [30, -28.5], r: 1.25, kind: 'mixed' }, { a: [22, -12.5], b: [27, -9.5], r: 2.1, kind: 'mixed' }, { a: [-17, 4.35], b: [3.5, 4.35], r: .85, kind: 'lavender' }, { a: [15, 4.35], b: [39, 4.35], r: .85, kind: 'lavender' }, { a: [13.2, -31.3], b: [19.5, -31.3], r: .6, kind: 'rose' }, { a: [.6, -31.3], b: [7, -31.3], r: .6, kind: 'rose' },
];
/** dry-stone walls: [points, height] */
export const WALLS: { p: P[]; h: number }[] = [
  { p: curve([[-20, 5.9], [-5, 5.9], [5.6, 5.9]], 4), h: 1.0 }, { p: curve([[11.6, 5.9], [26, 5.9], [43, 5.9]], 4), h: 1.0 },
  { p: [[-20, 5.9], [-20, -14.5]], h: 1.15 }, { p: [[-20, -19], [-20, -52]], h: 1.15 }, { p: [[-20, -52], [-45, -53], [-77, -51]], h: 1.3 }, { p: [[-77, -51], [-77.5, -20], [-76.5, 6]], h: 1.3 }, { p: [[-76.5, 6], [-50, 6.2], [-33, 6]], h: 1.15 }, { p: [[-28.5, 6], [-20, 5.9]], h: 1.15 },
  { p: [[-20, -52], [0, -54.5], [30, -55], [62, -54], [80, -50]], h: 1.4 }, { p: [[80, -50], [80.5, -31]], h: 1.3 }, { p: [[80, -22.5], [80.5, 10], [80, 44], [78, 66]], h: 1.3 }, { p: [[-50, 6.2], [-51, 24], [-52, 44]], h: 1.15 },
];
/** split-rail fence between the lawns and the meadow */
export const RAILS: P[][] = [[[43.4, 5.9], [43.6, -8]], [[43.6, -12.5], [43.6, -23]], [[43.4, 5.9], [43.4, 24], [43, 44]], [[43.6, -23], [52, -24.5], [66, -24.5], [80, -22.6]]];
export const JETTY = { x: -4.2, z: 50, len: 11 };
const box = (x: number, z: number, cx: number, cz: number, hx: number, hz: number, r = 0) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(z - cz) - hz + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
export interface Spot { grass: number; gravel: number; flag: number; soil: number; shore: number; wall: number }
/** distances outside each kind of ground (negative = on it) */
export function spot(x: number, z: number, o: Spot) {
  const w = .10 * noise(x / 1.3, z / 1.3) + .05 * noise(x / .4, z / .4);
  let g = line(x, z, DRIVE) - 1.95; g = Math.min(g, Math.hypot((x - 49.5) / 1.35, z + 35.5) - 7.2, line(x, z, WEST) - .62, line(x, z, EAST) - .95); g += w * .8; g = Math.min(g, box(x, z, HOUSE.x, HOUSE.z, 11.5, 7.4, 1));
  const f = Math.min(box(x, z, 10, -35.6, 10.4, 3.6, .3), line(x, z, PATH) - .72); let s = 1e9;
  for (let i = 0; i < LAWNTREES; i++) { const t = TREES[i], dx = x - t.x, dz = z - t.z; if (dx * dx + dz * dz < 36) s = Math.min(s, Math.hypot(dx, dz) - t.ring * (1 + .06 * Math.sin(Math.atan2(dz, dx) * 3 + i))); } for (const b of BEDS) s = Math.min(s, seg(x, z, b.a, b.b) - b.r);
  let wl = 1e9; for (const q of WALLS) wl = Math.min(wl, line(x, z, q.p) - .36); const sh = shore(x, z) - 1.5 + w * 3; o.gravel = g; o.flag = f; o.soil = s; o.shore = sh; o.wall = wl; o.grass = Math.min(g, f, s, sh, wl); return o;
}
export const LAWNS = [
  { id: 1, name: 'The Front Lawn', h: .125, wild: .05 }, { id: 2, name: 'Lakeside', h: .165, wild: .22 }, { id: 3, name: 'The Orchard', h: .21, wild: .45 }, { id: 4, name: 'The Meadow', h: .40, wild: 1 },
];
/** which lawn a point belongs to; 0 = nobody's (verges, the far side of the walls) */
export function lawnAt(x: number, z: number) { if (z < 5 && z > -33 && x > -19.3 && x < 43) return 1; if (x > 44.1 && x < 79.3 && z > -24 && z < 62) return 4; if (z > 6.8 && x > -50.3 && x < 42.8) return 2; if (x < -20.7 && x > -76.3 && z < 5.2 && z > -51.3) return 3; return 0; }
/** how tall the grass stands before anyone mows it, and how wild it is */
export function tall(x: number, z: number, wl: number): [number, number] { const k = lawnAt(x, z), n = noise(x / 4.5 + 3, z / 4.5), m = noise(x / 1.4, z / 1.4 + 5); if (!k) return [.34 + .09 * n, .9]; const L = LAWNS[k - 1]; const edge = 1 - smooth(.05, .5, wl); return [L.h * (1 + .22 * n + .12 * m) + edge * .10, clamp(L.wild + .12 * n + edge * .4, 0, 1)]; }

/** the ground's points: half a metre apart in the garden, wider and wider outside */
export function gridLines() { const side: number[] = []; for (let i = -170; i <= 170; i++) side.push(i * .5); let s = .5, x = 85; while (x < 5200) { s *= 1.085; x += s; side.push(x); side.unshift(-x); } return side; }
/** the maps the shaders read, and the grid that counts. Slow: tools/bake.mjs keeps the answer in public/world.bin; run it after changing anything above */
export function bake() {
  const N = 1024, a = new Uint8Array(N * N * 4), b = new Uint8Array(N * N * 4), sd = new Float32Array(N * N), o = {} as Spot, px = HALF * 2 / N, wt = (d: number) => clamp(.5 - d / .12, 0, 1);
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) { const x = -HALF + (k + .5) * px, z = -HALF + (j + .5) * px; spot(x, z, o); sd[i] = o.grass; const [h, w] = tall(x, z, o.wall); const q = i * 4; a[q] = clamp((o.grass / 2 * .5 + .5) * 255, 0, 255); a[q + 1] = clamp(h / .6 * 255, 0, 255); a[q + 2] = w * 255; a[q + 3] = clamp(o.wall / 1.5, 0, 1) * 255; b[q] = wt(o.gravel) * 255; b[q + 1] = wt(o.flag) * 255; b[q + 2] = wt(Math.min(o.soil, o.wall)) * 255; b[q + 3] = clamp(.5 - o.shore / 1.6, 0, 1) * 255; }
  const M = 705, H = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let k = 0; k < M; k++) H[j * M + k] = height(-HALF + k * HALF * 2 / (M - 1), -HALF + j * HALF * 2 / (M - 1));
  const S = gridLines(), G = new Float32Array(S.length * S.length); for (let j = 0, i = 0; j < S.length; j++) for (let k = 0; k < S.length; k++, i++) G[i] = height(S[k], S[j]);
  return { N, a, b, sd, M, H, G };
}
export function baked(b: ArrayBuffer): Baked { const N = 1024, M = 705; let o = 0; const q = N * N, a = new Uint8Array(b, o, q * 4); o += q * 4; const c = new Uint8Array(b, o, q * 4); o += q * 4; const sd = Float32Array.from(new Int16Array(b, o, q), (v) => v / 1000); o += q * 2; const H = new Float32Array(b, o, M * M); o += M * M * 4; return { N, a, b: c, sd, M, H, G: new Float32Array(b, o) }; }
export type Baked = ReturnType<typeof bake>;
export class Land {
  m: Baked; constructor(m: Baked) { this.m = m; }
  /** the same height the grass shader sees */
  h(x: number, z: number) { const M = this.m.M, u = clamp((x + HALF) / (HALF * 2) * (M - 1), 0, M - 1.001), v = clamp((z + HALF) / (HALF * 2) * (M - 1), 0, M - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, H = this.m.H, q = j * M + i; return lerp(lerp(H[q], H[q + 1], f), lerp(H[q + M], H[q + M + 1], f), g); }
  /** metres to the nearest edge of the grass */
  grass(x: number, z: number) { const N = this.m.N, u = clamp((x + HALF) / (HALF * 2) * N - .5, 0, N - 1.001), v = clamp((z + HALF) / (HALF * 2) * N - .5, 0, N - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, H = this.m.sd, q = j * N + i; return lerp(lerp(H[q], H[q + 1], f), lerp(H[q + N], H[q + N + 1], f), g); }
}
