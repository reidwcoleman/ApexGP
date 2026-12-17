import { SIZE, HALF, G, H, CELLS, clamp, lerp, sstep, fbm, ridge, noise, rng, pick, type Rng } from './shared.ts';

/**
 * The island of Kitefall, made from a seed: the land (chalk cliffs on the weather side, beaches in the
 * lee, a tarn, the Beacon hill), ten places with their buildings, the roads between them, and where
 * every tree, rock, chest and scrap of loot stands. All of it is data; terrain.ts, pieces.ts and
 * props.ts draw it and solids.ts collides with it.
 */

export const N = SIZE + 1;

export type PieceKind = 'wall' | 'floor' | 'ramp' | 'cone';
export type WallVar = 'solid' | 'window' | 'door' | 'arch' | 'half' | 'crenel' | 'gableL' | 'gableR' | 'shop';
export interface PieceSpec {
  kind: PieceKind;
  /** wall: 0 = across x (faces ±z), 1 = across z (faces ±x). ramp: the way up, 0 +z 1 +x 2 -z 3 -x */
  rot: number;
  i: number;
  j: number;
  k: number;
  skin: string;
  v: string;
  tint: number;
  /** which face of a wall is out of doors: 0 its own front, 1 its back, 2 neither */
  side?: number;
}
export interface PropSpec {
  t: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
  tint: number;
  /** the build piece it stands on or hangs from: it goes when that does */
  on?: string;
}
export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export interface Poi {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
  kind: string;
}

export const POIS: Poi[] = [
  { id: 'quay', name: 'Lantern Quay', x: 40, z: 366, r: 66, kind: 'harbour' },
  { id: 'copper', name: 'Copperwick', x: 18, z: 8, r: 82, kind: 'town' },
  { id: 'mill', name: 'Millbrow', x: -238, z: 92, r: 54, kind: 'farm' },
  { id: 'gannet', name: 'Gannet Light', x: 414, z: 104, r: 40, kind: 'light' },
  { id: 'tarn', name: 'Thornmere', x: -108, z: 214, r: 50, kind: 'village' },
  { id: 'kiln', name: 'The Kiln Yard', x: 232, z: 30, r: 54, kind: 'works' },
  { id: 'heather', name: 'Heatherfold', x: -262, z: -122, r: 54, kind: 'farm' },
  { id: 'priory', name: 'Old Priory', x: -112, z: -236, r: 50, kind: 'ruin' },
  { id: 'pine', name: 'Pinewatch', x: 108, z: -284, r: 50, kind: 'lodge' },
  { id: 'slip', name: 'The Slipway', x: 262, z: 286, r: 50, kind: 'yard' },
  { id: 'frost', name: 'Frostholm', x: 272, z: -252, r: 54, kind: 'frost' },
  { id: 'saffron', name: 'Saffron Bazaar', x: -318, z: 252, r: 56, kind: 'souk' },
  { id: 'bright', name: 'Brightwater', x: 384, z: -84, r: 62, kind: 'city' },
  { id: 'fair', name: 'Whirligig Fair', x: 140, z: 178, r: 46, kind: 'fair' },
  { id: 'petal', name: 'Petal Court', x: -398, z: -20, r: 46, kind: 'court' },
  { id: 'moss', name: 'Mosswater', x: -278, z: -300, r: 52, kind: 'marsh' },
  { id: 'grey', name: 'Greywatch Keep', x: -8, z: -398, r: 44, kind: 'keep' },
  { id: 'star', name: 'Starfall', x: -120, z: -64, r: 44, kind: 'star' },
];
const ROADS: [string, string][] = [
  ['quay', 'copper'], ['quay', 'tarn'], ['quay', 'slip'], ['copper', 'kiln'], ['copper', 'mill'], ['copper', 'priory'],
  ['mill', 'heather'], ['mill', 'tarn'], ['heather', 'priory'], ['priory', 'pine'], ['kiln', 'gannet'], ['kiln', 'slip'], ['copper', 'pine'],
  ['fair', 'copper'], ['fair', 'slip'], ['fair', 'kiln'], ['bright', 'kiln'], ['bright', 'gannet'], ['frost', 'pine'], ['frost', 'bright'], ['grey', 'pine'], ['grey', 'priory'],
  ['moss', 'priory'], ['moss', 'heather'], ['petal', 'mill'], ['petal', 'heather'], ['saffron', 'mill'], ['saffron', 'tarn'],
];
/** ground that isn't green: what it is, where, and how far out it starts to give way and is gone */
export type Land = 'snow' | 'desert' | 'marsh' | 'petal' | 'ash';
const LANDS: [Land, number, number, number, number][] = [['snow', 238, -232, 96, 150], ['desert', -326, 258, 84, 138], ['marsh', -286, -308, 58, 104], ['petal', -402, -20, 56, 100], ['ash', -120, -64, 30, 58]];

export interface Style {
  walls: string[];
  base?: string;
  roof: string;
  floor: string;
  tints: number[];
  roofTints: number[];
  /** how many of its walls have windows, 0..1 */
  win?: number;
}
const PLASTER = [0xf3e2c4, 0xe9d3b0, 0xf6ece0, 0xd8e2dc, 0xf0c9a4, 0xe8b7a0];
const STYLES: Record<string, Style> = {
  harbour: { walls: ['planks', 'plaster'], base: 'stone', roof: 'tiles', floor: 'planks', tints: [0x7fb7be, 0xf1e6d0, 0xe98a6d, 0xf0c765, 0xd9e6e4, 0x93b58a], roofTints: [0xb5573c, 0x8d4a3c, 0x55707c] },
  town: { walls: ['plaster', 'brick'], base: 'brick', roof: 'ribs', floor: 'planks', tints: PLASTER, roofTints: [0x5fae98, 0x4f9c8c, 0x78b9a0, 0xc07a4a] },
  farm: { walls: ['stone', 'planks'], base: 'stone', roof: 'thatch', floor: 'planks', tints: [0xf0e4cc, 0xb9523f, 0xe8dcc6, 0x9c5a45], roofTints: [0xd9b36a, 0xc9a45e, 0xb98f55] },
  village: { walls: ['plaster', 'stone'], base: 'stone', roof: 'thatch', floor: 'planks', tints: PLASTER, roofTints: [0xd2ad68, 0xc09a5c] },
  works: { walls: ['brick'], base: 'brick', roof: 'ribs', floor: 'stone', tints: [0xb9694f, 0xa85c49, 0xc67b58], roofTints: [0x6f7f86, 0xb3683f, 0x86959a] },
  light: { walls: ['plaster'], base: 'stone', roof: 'slate', floor: 'planks', tints: [0xf7f1e6, 0xf2e8da], roofTints: [0x4d6474, 0xc5523e] },
  lodge: { walls: ['planks'], base: 'stone', roof: 'slate', floor: 'planks', tints: [0x9c6b45, 0x85583a, 0xb07a4e], roofTints: [0x4a5c58, 0x5a6a50] },
  ruin: { walls: ['stone'], roof: 'slate', floor: 'stone', tints: [0xd9d2c0, 0xcbc6b6], roofTints: [0x606d74] },
  frost: { walls: ['log'], base: 'stone', roof: 'thatch', floor: 'planks', tints: [0xb98a5e, 0xa5764c, 0xc99a6c], roofTints: [0xf1f6fb, 0xe6eef6, 0xf8fbff] },
  souk: { walls: ['adobe'], roof: 'tiles', floor: 'stone', tints: [0xe9c893, 0xf0d6a8, 0xe0b27c, 0xf2dfc0, 0xd99a72], roofTints: [0x2f9a94, 0xd9773f], win: 0.5 },
  city: { walls: ['panel', 'glass', 'panel'], base: 'glass', roof: 'ribs', floor: 'stone', tints: [0xe6ebee, 0xc9d6dd, 0xf2ece0, 0x8fb6c9, 0xd9a08a, 0xb6c9b4], roofTints: [0x6f7f86], win: 0.95 },
  fair: { walls: ['planks'], roof: 'tiles', floor: 'planks', tints: [0xd9573f, 0xe6b23e, 0x2f8f8a, 0xf2a0b8], roofTints: [0xe6b23e, 0xd9573f, 0x2f8f8a] },
  court: { walls: ['court'], roof: 'tiles', floor: 'planks', tints: [0xfaf4e8, 0xf4ead8], roofTints: [0x2f5f58, 0x3a6a70, 0x44525c], win: 0.7 },
  marsh: { walls: ['planks', 'raft'], roof: 'thatch', floor: 'planks', tints: [0x8f8a5f, 0x9a7a52, 0x7a8a62], roofTints: [0x8f8a4c, 0xa5954f, 0x7a8a4a] },
  keep: { walls: ['fort'], roof: 'slate', floor: 'stone', tints: [0xd0c9b9, 0xc3bcac], roofTints: [0x5a4a6a, 0x4d6474], win: 0.4 },
  star: { walls: ['panel'], roof: 'ribs', floor: 'stone', tints: [0xe9e4d8, 0xd9dfe2], roofTints: [0x6f7f86], win: 0.6 },
  yard: { walls: ['ribs', 'planks'], base: 'stone', roof: 'ribs', floor: 'planks', tints: [0x6c9aa8, 0xd97a4e, 0xe9dcc0], roofTints: [0x8a979c, 0xb5603e] },
};

export class Island {
  readonly h = new Float32Array(N * N);
  /** per metre: path, sand, undergrowth, cobble (0-255) */
  readonly splat = new Uint8Array(SIZE * SIZE * 4);
  /** the ground's own colour, sRGB */
  readonly tone = new Uint8Array(SIZE * SIZE * 4);
  readonly pieces: PieceSpec[] = [];
  readonly props: PropSpec[] = [];
  readonly chests: Spot[] = [];
  readonly loot: Spot[] = [];
  readonly roads: { x: number; z: number }[][] = [];
  private cellUse = new Uint8Array(CELLS * CELLS);
  private pads: { x0: number; z0: number; x1: number; z1: number; y: number }[] = [];
  private r: Rng;
  /** smoke goes up from these */
  readonly smokes: Spot[] = [];
  private rooms: { i: number; k: number; w: number; d: number; j: number; f: number; sx: number; sz: number; stair: boolean; kind: string; split: number; shop: boolean }[] = [];
  private now = '';
  /** the city's corner cell */
  private town = [-99, -99];
  private tops: { i: number; k: number; w: number; d: number; J: number; sx: number; sz: number; kind: string }[] = [];
  private late: { p: Poi; t: string; a: number; b: number; tints: number[] }[] = [];

  readonly seed: number;

  constructor(seed = 7) {
    this.seed = seed;
    this.r = rng(seed * 7919 + 13);
    this.land();
    this.places();
    this.applyPads();
    this.skyfall();
    this.paint();
    this.wild();
    this.homes();
    this.lanes();
    this.services();
  }

  // ------------------------------------------------------------------------------- the land
  /** how much of each strange country is here, 0..1 */
  lands(x: number, z: number): Partial<Record<Land, number>> {
    const o: Partial<Record<Land, number>> = {};
    for (const [k, lx, lz, a, b] of LANDS) {
      const d = Math.hypot(x - lx, z - lz);
      if (d < b + 16) { const w = 1 - sstep(a, b, d + (noise(x / 21, z / 21, 80) - 0.5) * 30); if (w > 0) o[k] = w; }
    }
    return o;
  }
  private rawHeight(x: number, z: number): number {
    const th = Math.atan2(z, x), rr = Math.hypot(x, z);
    const c = Math.cos(th), s = Math.sin(th);
    const coast = Math.min(487, 463 + (noise(c * 1.6 + 5, s * 1.6 + 5, 3) - 0.5) * 52 + (noise(c * 5 + 9, s * 5 + 9, 4) - 0.5) * 34 + (fbm(x / 34, z / 34, 3, 5) - 0.5) * 18);
    const e = coast - rr; // metres inland
    // the weather side (north and east) is cliff; the south and the west are beaches
    const cliff = sstep(0.42, 0.6, noise(c * 1.9 + 20, s * 1.9 + 20, 8) * 0.55 + (0.5 + 0.5 * (c * 0.55 - s * 0.85)) * 0.55);
    const roll = 5 + fbm(x / 170, z / 170, 4, 1) * 18 + (fbm(x / 46, z / 46, 3, 2) - 0.5) * 5;
    const beacon = Math.exp(-((x - 150) ** 2 + (z + 168) ** 2) / (2 * 74 ** 2));
    const hill = beacon * (44 + ridge(x / 70, z / 70, 4, 6) * 34);
    const prior = Math.exp(-((x + 118) ** 2 + (z + 240) ** 2) / (2 * 78 ** 2)) * 17;
    const west = Math.exp(-((x + 268) ** 2 + (z - 10) ** 2) / (2 * 66 ** 2)) * 14;
    let h = roll + hill + prior + west;
    const L = this.lands(x, z);
    // a second white top behind Frostholm; long dunes; the fen, all but level with the sea; the hole the star made
    if (L.snow) h += L.snow * Math.exp(-((x - 222) ** 2 + (z + 318) ** 2) / (2 * 48 ** 2)) * 26;
    if (L.desert) h = lerp(h, 7 + (1 - Math.abs(Math.sin(x * 0.045 + z * 0.02 + fbm(x / 60, z / 60, 2, 71) * 5))) * 6 + fbm(x / 80, z / 80, 2, 72) * 5, L.desert);
    if (L.ash) { const d = Math.hypot(x + 120, z + 64) + (noise(x / 9, z / 9, 74) - 0.5) * 5; h += 5 * Math.exp(-((d - 36) ** 2) / 60) - 9 * (1 - sstep(8, 33, d)); }
    // Thornmere's tarn, and the flats it drains across
    const tarn = Math.exp(-((x + 52) ** 2 * 0.8 + (z - 182) ** 2) / (2 * 27 ** 2));
    h = lerp(h, -4.5, sstep(0.18, 0.72, tarn + (noise(x / 16, z / 16, 31) - 0.5) * 0.12));
    const beach = lerp(-9, h, sstep(-34, 74, e)) - (1 - sstep(30, 90, e)) * 1.2;
    const crag = e < 0 ? lerp(-9, -3, sstep(-26, 0, e)) : lerp(-3, h + 4, sstep(0, 9 + noise(x / 20, z / 20, 12) * 7, e));
    h = lerp(beach, crag, cliff);
    if (L.marsh) h = lerp(h, 0.25 + (fbm(x / 13, z / 13, 3, 73) - 0.5) * 5, L.marsh * sstep(6, 40, e));
    // terraces in the chalk where it is steep and high
    if (h > 24) {
      const st = 6.5, q = h / st, f = q - Math.floor(q);
      h = lerp(h, (Math.floor(q) + sstep(0.35, 0.95, f)) * st, 0.45 * sstep(24, 34, h));
    }
    return h;
  }

  private land() {
    const step = 2, n = SIZE / step + 1;
    const t = new Float32Array(n * n);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) t[b * n + a] = this.rawHeight(a * step - HALF, b * step - HALF);
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const a = Math.min(n - 2, x >> 1), b = Math.min(n - 2, z >> 1), fx = x / 2 - a, fz = z / 2 - b;
        const v = lerp(lerp(t[b * n + a], t[b * n + a + 1], fx), lerp(t[(b + 1) * n + a], t[(b + 1) * n + a + 1], fx), fz);
        this.h[z * N + x] = v;
      }
    // the places stand on easier ground
    for (const p of POIS) {
      if (p.kind === 'star') continue;
      const m = this.heightAt(p.x, p.z), R = p.r * 1.5;
      const want = p.kind === 'marsh' ? 0.7 : p.kind === 'harbour' || p.kind === 'yard' ? Math.max(3.4, Math.min(m, 5)) : Math.max(4.2, m);
      this.each(p.x - R, p.z - R, p.x + R, p.z + R, (x, z, i) => {
        const d = Math.hypot(x - p.x, z - p.z);
        const w = (1 - sstep(p.r * 0.72, R, d)) * (this.h[i] < -1 && p.kind !== 'light' ? 0 : 1);
        const soft = p.kind === 'marsh' ? this.h[i] : want + (this.h[i] - want) * 0.22;
        this.h[i] = lerp(this.h[i], soft, w);
      });
    }
    // roads: a wandering line, smoothed along its length, cut into the hillside
    const by = new Map(POIS.map((p) => [p.id, p]));
    for (const [a, b] of ROADS) {
      const A = by.get(a)!, B = by.get(b)!;
      const L = Math.hypot(B.x - A.x, B.z - A.z), n2 = Math.ceil(L / 3), nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L;
      const pts: { x: number; z: number; y: number }[] = [];
      for (let i = 0; i <= n2; i++) {
        const u = i / n2, w = Math.sin(u * Math.PI) * ((noise(u * 4, A.x + B.z, 40) - 0.5) * 80 + Math.sin(u * 5 + A.x) * 10);
        let x = lerp(A.x, B.x, u) + nx * w, z = lerp(A.z, B.z, u) + nz * w;
        // round the tarn, not through it
        const dx = x + 52, dz = z - 182, d = Math.hypot(dx, dz);
        if (d < 52 && d > 0.1) {
          x = -52 + (dx / d) * 52;
          z = 182 + (dz / d) * 52;
        }
        pts.push({ x, z, y: Math.max(2.2, this.heightAt(x, z)) });
      }
      for (let k = 0; k < 14; k++) for (let i = 1; i < n2; i++) pts[i].y = (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4;
      this.roads.push(pts);
    }
    const acc = new Float32Array(N * N), wt = new Float32Array(N * N);
    for (const pts of this.roads as { x: number; z: number; y: number }[][])
      for (let q = 0; q < pts.length - 1; q++)
        for (let f = 0; f < 3; f++) {
          const u = f / 3, px = lerp(pts[q].x, pts[q + 1].x, u), pz = lerp(pts[q].z, pts[q + 1].z, u), py = lerp(pts[q].y, pts[q + 1].y, u);
          this.each(px - 8, pz - 8, px + 8, pz + 8, (x, z, i) => {
            const w = 1 - sstep(2.2, 8, Math.hypot(x - px, z - pz));
            if (w > wt[i]) {
              wt[i] = w;
              acc[i] = py;
            }
          });
        }
    for (let i = 0; i < N * N; i++) if (wt[i] > 0) this.h[i] = lerp(this.h[i], acc[i], wt[i]);
  }

  private each(x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number, i: number) => void) {
    const a = Math.max(0, Math.floor(x0 + HALF)), b = Math.min(N - 1, Math.ceil(x1 + HALF)), c = Math.max(0, Math.floor(z0 + HALF)), d = Math.min(N - 1, Math.ceil(z1 + HALF));
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) f(x - HALF, z - HALF, z * N + x);
  }

  heightAt(x: number, z: number): number {
    const u = clamp(x + HALF, 0, SIZE - 0.001), v = clamp(z + HALF, 0, SIZE - 0.001);
    const a = Math.floor(u), b = Math.floor(v), fx = u - a, fz = v - b, i = b * N + a, h = this.h;
    // (the same two triangles the ground is drawn with)
    return fx + fz < 1 ? h[i] + (h[i + 1] - h[i]) * fx + (h[i + N] - h[i]) * fz : h[i + N + 1] + (h[i + N] - h[i + N + 1]) * (1 - fx) + (h[i + 1] - h[i + N + 1]) * (1 - fz);
  }
  slopeAt(x: number, z: number): number {
    const dx = this.heightAt(x + 1, z) - this.heightAt(x - 1, z), dz = this.heightAt(x, z + 1) - this.heightAt(x, z - 1);
    return Math.hypot(dx, dz) / 2;
  }
  splatAt(x: number, z: number, c: number): number {
    const a = clamp(Math.floor(x + HALF), 0, SIZE - 1), b = clamp(Math.floor(z + HALF), 0, SIZE - 1);
    return this.splat[(b * SIZE + a) * 4 + c] / 255;
  }
  cellFree(x: number, z: number, pad = 0): boolean {
    const i = Math.floor((x + HALF) / G), k = Math.floor((z + HALF) / G);
    for (let b = k - pad; b <= k + pad; b++) for (let a = i - pad; a <= i + pad; a++) if (this.cellUse[clamp(b, 0, CELLS - 1) * CELLS + clamp(a, 0, CELLS - 1)]) return false;
    return true;
  }

  // ------------------------------------------------------------------------------- buildings
  private put(kind: PieceKind, i: number, j: number, k: number, rot: number, skin: string, v: string, tint: number, side = 0) {
    this.pieces.push({ kind, i, j, k, rot, skin, v, tint, side });
  }

  /** find room for a w×d footprint near a place's middle; marks it used */
  private room(p: Poi, w: number, d: number, gap = 1, rmin = 0, rmax = p.r): { i: number; k: number; j: number } | null {
    const r = this.r;
    for (let t = 0; t < 90; t++) {
      const a = r() * Math.PI * 2, q = lerp(rmin, rmax, Math.sqrt(r()) * (0.35 + 0.65 * Math.min(1, t / 50)));
      const i = Math.round((p.x + Math.cos(a) * q + HALF) / G - w / 2), k = Math.round((p.z + Math.sin(a) * q + HALF) / G - d / 2);
      if (!this.fits(i, k, w, d, gap)) continue;
      return this.claim(i, k, w, d);
    }
    return null;
  }
  private fits(i: number, k: number, w: number, d: number, gap: number): boolean {
    let lo = 1e9, hi = -1e9;
    for (let b = k - gap; b < k + d + gap; b++)
      for (let a = i - gap; a < i + w + gap; a++) {
        if (a < 2 || b < 2 || a >= CELLS - 2 || b >= CELLS - 2 || this.cellUse[b * CELLS + a]) return false;
        const h = this.heightAt(a * G - HALF + 2, b * G - HALF + 2);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
    return lo > 1.6 && hi - lo < 5;
  }
  private claim(i: number, k: number, w: number, d: number): { i: number; k: number; j: number } {
    let s = 0;
    for (let b = k; b < k + d; b++) for (let a = i; a < i + w; a++) (this.cellUse[b * CELLS + a] = 1), (s += this.heightAt(a * G - HALF + 2, b * G - HALF + 2));
    const j = Math.max(1, Math.round(s / (w * d) / H));
    this.pads.push({ x0: i * G - HALF, z0: k * G - HALF, x1: (i + w) * G - HALF, z1: (k + d) * G - HALF, y: j * H - 0.06 });
    return { i, k, j };
  }

  private house(at: { i: number; k: number; j: number }, w: number, d: number, floors: number, st: Style, opt: { shop?: boolean; flat?: boolean; open?: boolean; face?: number } = {}) {
    const r = this.r, { i, k, j } = at;
    const tint = pick(r, st.tints), rt = pick(r, st.roofTints);
    const up = pick(r, st.walls), face = opt.face ?? Math.floor(r() * 4);
    const stair = floors > 1 || opt.flat;
    // the stairs climb along one wall, with the landing beside them
    const sx = i + (r() < 0.5 ? 0 : w - 1), sz = k + Math.max(0, Math.floor((d - 1) / 2)), sRot = sz + 1 < k + d ? 0 : 2;
    for (let f = 0; f < floors; f++) {
      const skin = f === 0 && st.base && r() < 0.75 ? st.base : up;
      const t = skin === st.base && skin !== up ? 0xd9cdb8 : tint;
      for (let b = k; b < k + d; b++)
        for (let a = i; a < i + w; a++) {
          const hole = f > 0 && a === sx && b === sz;
          if (!hole) this.put('floor', a, j + f, b, 0, f === 0 ? (st.floor === 'planks' ? 'stone' : st.floor) : 'planks', 'solid', f === 0 ? 0xcfc6b4 : 0xc79a66);
        }
      const side = (a: number, b: number, rot: number, s: number, n: number, m: number) => {
        // s: which side (0 -z, 1 +z, 2 -x, 3 +x); n along, m its length
        const mid = n === Math.floor(m / 2);
        let v: string = r() < (st.win ?? 0.62) ? 'window' : 'solid';
        if (f === 0 && s === face && mid) v = 'door';
        else if (f === 0 && s === face && opt.shop) v = 'shop';
        else if (f === 0 && s === (face ^ 1) && n === 0 && w * d > 4) v = 'door';
        if (opt.open && f === 0 && s === face) v = 'arch';
        this.put('wall', a, j + f, b, rot, skin, v, t, s === 0 || s === 3 ? 1 : 0);
      };
      for (let a = 0; a < w; a++) side(i + a, k, 0, 0, a, w), side(i + a, k + d, 0, 1, a, w);
      for (let b = 0; b < d; b++) side(i, k + b, 1, 2, b, d), side(i + w, k + b, 1, 3, b, d);
      // a wall across the middle of bigger floors
      if (w >= 3 && d >= 2 && r() < 0.8) {
        const c = i + (sx === i ? 2 : w - 2);
        for (let b = 0; b < d; b++) this.put('wall', c, j + f, k + b, 1, 'plaster', b === (d >> 1) ? 'door' : 'solid', 0xe9dcc3, 2);
      }
      if (stair && (f < floors - 1 || opt.flat)) this.put('ramp', sx, j + f, sz, sRot, 'planks', 'stair', 0xb98653);
      this.furnish(i, k, w, d, j + f, sx, sz, stair, opt.shop && f === 0);
      this.rooms.push({ i, k, w, d, j: j + f, f, sx, sz, stair: !!stair, kind: this.now, split: w >= 3 && d >= 2 ? i + (sx === i ? 2 : w - 2) : -1, shop: !!opt.shop && f === 0 });
    }
    const J = j + floors;
    if (opt.flat) {
      this.tops.push({ i, k, w, d, J, sx, sz, kind: this.now });
      const edge = st === STYLES.keep ? 'crenel' : 'half';
      for (let b = k; b < k + d; b++) for (let a = i; a < i + w; a++) if (!(a === sx && b === sz)) this.put('floor', a, J, b, 0, 'planks', 'solid', 0xb9a78a);
      for (let a = 0; a < w; a++) this.put('wall', i + a, J, k, 0, up, edge, tint), this.put('wall', i + a, J, k + d, 0, up, edge, tint);
      for (let b = 0; b < d; b++) this.put('wall', i, J, k + b, 1, up, edge, tint), this.put('wall', i + w, J, k + b, 1, up, edge, tint);
      if (r() < 0.6) this.spot(this.chests, (sx === i ? i + w - 1 : i) * G - HALF + 2, J * H, (k + (sz === k ? d - 1 : 0)) * G - HALF + 2, 0);
      else this.spot(this.loot, (i + w / 2) * G - HALF, J * H, (k + d / 2) * G - HALF, 0);
      return;
    }
    // a gable along the longer side; widths of two cells meet at a ridge, of three get a flat walk along it
    const along = w <= d ? 0 : 1; // 0: the ridge runs along z
    const span = along === 0 ? w : d, len = along === 0 ? d : w;
    if (span === 1) {
      for (let n = 0; n < len; n++) this.put('cone', along === 0 ? i : i + n, J, along === 0 ? k + n : k, 0, st.roof, 'roof', rt);
      return;
    }
    const half = Math.floor(span / 2);
    for (let s = 0; s < half; s++)
      for (let n = 0; n < len; n++) {
        if (along === 0) {
          this.put('ramp', i + s, J + s, k + n, 1, st.roof, s === 0 ? 'eave' : 'roof', rt);
          this.put('ramp', i + w - 1 - s, J + s, k + n, 3, st.roof, s === 0 ? 'eave' : 'roof', rt);
        } else {
          this.put('ramp', i + n, J + s, k + s, 0, st.roof, s === 0 ? 'eave' : 'roof', rt);
          this.put('ramp', i + n, J + s, k + d - 1 - s, 2, st.roof, s === 0 ? 'eave' : 'roof', rt);
        }
      }
    for (let s = half; s < span - half; s++) for (let n = 0; n < len; n++) this.put('floor', along === 0 ? i + s : i + n, J + half, along === 0 ? k + n : k + s, 0, st.roof, 'solid', rt);
    for (const e of [0, 1])
      for (let s = 0; s < span; s++) {
        const m = Math.min(s, span - 1 - s);
        for (let q = 0; q < Math.min(m, half); q++) along === 0 ? this.put('wall', i + s, J + q, e ? k + d : k, 0, up, q === 0 && floors > 1 ? 'window' : 'solid', tint, e ? 0 : 1) : this.put('wall', e ? i + w : i, J + q, k + s, 1, up, 'solid', tint, e ? 1 : 0);
        if (m >= half) continue;
        const v = s < span / 2 ? 'gableL' : 'gableR';
        along === 0 ? this.put('wall', i + s, J + m, e ? k + d : k, 0, up, v, tint) : this.put('wall', e ? i + w : i, J + m, k + s, 1, up, v, tint);
      }
    // something worth climbing for, under the rafters
    if (floors > 1 && r() < 0.4) this.spot(this.loot, (sx === i ? i + w - 1 : i) * G - HALF + 2, (J - 1) * H, k * G - HALF + 2, 0);
  }

  private spot(list: Spot[], x: number, y: number, z: number, yaw: number) {
    list.push({ x, y, z, yaw });
  }
  private furnish(i: number, k: number, w: number, d: number, j: number, sx: number, sz: number, stair: boolean | undefined, shop?: boolean) {
    const r = this.r;
    for (let b = k; b < k + d; b++)
      for (let a = i; a < i + w; a++) {
        if (stair && a === sx && Math.abs(b - sz) <= 1) continue;
        const x = a * G - HALF + 2, z = b * G - HALF + 2, y = j * H;
        const ex = a === i ? -1 : a === i + w - 1 ? 1 : 0, ez = b === k ? -1 : b === k + d - 1 ? 1 : 0;
        const q = r();
        if (q < 0.16) this.spot(this.chests, x + ex * 1.2, y, z + ez * 1.2, ez ? (ez < 0 ? 0 : Math.PI) : ex < 0 ? Math.PI / 2 : -Math.PI / 2);
        else if (q < 0.4) this.spot(this.loot, x, y, z, 0);
        else if (q < 0.8) {
          const t = shop ? pick(r, ['shelf', 'crate', 'barrel']) : pick(r, ['table', 'shelf', 'bed', 'crate', 'barrel', 'chair', 'shelf']);
          const yaw = ez ? (ez < 0 ? 0 : Math.PI) : ex < 0 ? Math.PI / 2 : -Math.PI / 2;
          const off = t === 'table' || t === 'chair' ? 0.4 : 1.35;
          // (furniture proper comes later, see homes(); the dice are still thrown so every house stands where it always has)
          void [t, yaw, off, pick(r, [0, 0, 0])];
        }
      }
  }
  private prop(t: string, x: number, y: number | null, z: number, yaw: number, s: number, tint = 0xffffff) {
    this.props.push({ t, x, y: y ?? this.heightAt(x, z), z, yaw, s, tint });
  }

  private tower(at: { i: number; k: number; j: number }, floors: number, st: Style) {
    const tint = pick(this.r, st.tints), { i, j, k } = at;
    for (let f = 0; f < floors; f++) {
      if (f === 0) this.put('floor', i, j, k, 0, 'stone', 'solid', 0xcfc6b4);
      const s = f === 0 ? st.base ?? st.walls[0] : st.walls[0];
      const t = f === 0 ? 0xd9cdb8 : tint;
      const a = (f * 2) % 4;
      this.put('wall', i, j + f, k, 0, s, f === 0 ? 'door' : a === 2 ? 'window' : 'solid', t, 1);
      this.put('wall', i, j + f, k + 1, 0, s, a === 0 && f ? 'window' : 'solid', t);
      this.put('wall', i, j + f, k, 1, s, f ? 'window' : 'solid', t);
      this.put('wall', i + 1, j + f, k, 1, s, f ? 'window' : 'solid', t, 1);
      this.put('ramp', i, j + f, k, a, 'planks', 'stair', 0xb98653);
    }
    this.put('wall', i, j + floors, k, 0, 'planks', 'half', 0xb98653);
    this.put('wall', i, j + floors, k + 1, 0, 'planks', 'half', 0xb98653);
  }

  private places() {
    const r = this.r;
    for (const p of POIS) {
      const st = STYLES[p.kind];
      this.now = p.kind;
      const build = (n: number, w: [number, number], d: [number, number], fl: [number, number], opt: Parameters<Island['house']>[5] & { gap?: number; rmin?: number } = {}) => {
        for (let q = 0; q < n; q++) {
          let a = w[0] + Math.floor(r() * (w[1] - w[0] + 1)), b = d[0] + Math.floor(r() * (d[1] - d[0] + 1));
          if (r() < 0.5) [a, b] = [b, a];
          const at = this.room(p, a, b, opt.gap ?? 1, opt.rmin ?? 10);
          if (!at) continue;
          // the door looks at the square
          const dx = p.x - ((at.i + a / 2) * G - HALF), dz = p.z - ((at.k + b / 2) * G - HALF);
          this.house(at, a, b, fl[0] + Math.floor(r() * (fl[1] - fl[0] + 1)), st, { ...opt, face: opt.face ?? (Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 2 : 3) : dz < 0 ? 0 : 1) });
        }
      };
      if (p.kind === 'town') {
        const c = this.claimAt(p.x, p.z, 4, 4);
        this.prop('fountain', p.x, c.j * H - 0.06, p.z, 0, 1);
        for (const [a, b] of [[-5, -5], [5, 5], [-5, 5], [5, -5]]) this.prop('lamp', p.x + a * 1.2, c.j * H - 0.06, p.z + b * 1.2, 0, 1);
        build(4, [3, 4], [3, 4], [2, 3], { shop: true, rmin: 14 });
        build(3, [3, 3], [4, 5], [3, 3], { flat: true, rmin: 20 });
        build(10, [2, 3], [2, 4], [1, 2], { rmin: 18 });
        for (let q = 0; q < 6; q++) this.scatterProp(p, 'stall', 12, 34, [0xd9573f, 0x2f8f8a, 0xe6b23e]);
        for (let q = 0; q < 3; q++) this.scatterProp(p, 'cart', 12, 60, [0xb98653]);
      } else if (p.kind === 'harbour') {
        build(3, [3, 4], [2, 3], [2, 2], { shop: true });
        build(2, [3, 3], [5, 6], [1, 1], { open: true });
        build(7, [2, 2], [2, 3], [1, 2]);
        this.pier(p);
        for (let q = 0; q < 12; q++) this.scatterProp(p, pick(r, ['crate', 'barrel', 'net', 'crate']), 8, 50, [0xb98653, 0xa9744a]);
      } else if (p.kind === 'farm') {
        const m = p.id === 'mill' ? 3 : 1;
        for (let q = 0; q < m; q++) {
          const at = this.room(p, 3, 3, 2, 8);
          if (at) this.prop('mill', (at.i + 1.5) * G - HALF, at.j * H - 0.06, (at.k + 1.5) * G - HALF, r() * 6, 1, 0xf3ead8), this.spot(this.chests, (at.i + 1.5) * G - HALF + 4.4, at.j * H - 0.06, (at.k + 1.5) * G - HALF, 1.57);
        }
        build(2, [4, 4], [4, 6], [2, 2], { open: true, gap: 2 });
        build(5, [2, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 16; q++) this.scatterProp(p, pick(r, ['hay', 'hay', 'cart', 'crate', 'barrel']), 8, 62, [0xd9b45c]);
      } else if (p.kind === 'light') {
        const at = this.claimAt(p.x + 6, p.z - 4, 4, 4);
        this.prop('lighthouse', p.x + 6, at.j * H - 0.06, p.z - 4, 0, 1);
        this.spot(this.chests, p.x + 6, at.j * H - 0.06, p.z + 4.5, 0);
        build(4, [2, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 5; q++) this.scatterProp(p, pick(r, ['crate', 'barrel', 'boat']), 10, 34, [0xb98653]);
      } else if (p.kind === 'works') {
        build(2, [4, 4], [6, 7], [2, 2], { open: true, flat: true });
        build(3, [3, 4], [3, 4], [1, 2], { flat: true });
        build(3, [2, 2], [2, 3], [1, 1]);
        for (let q = 0; q < 4; q++) {
          const at = this.room(p, 2, 2, 1, 6);
          if (at) this.prop('kiln', (at.i + 1) * G - HALF, at.j * H - 0.06, (at.k + 1) * G - HALF, 0, 1, 0xb9694f);
        }
        for (let q = 0; q < 14; q++) this.scatterProp(p, pick(r, ['bricks', 'crate', 'barrel', 'cart']), 6, 52, [0xb9694f]);
      } else if (p.kind === 'ruin') {
        this.ruin(p, st);
        build(2, [2, 2], [2, 3], [1, 1], { rmin: 30 });
      } else if (p.kind === 'lodge') {
        build(1, [4, 4], [5, 5], [2, 2], { shop: false, gap: 2 });
        build(6, [2, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 3; q++) {
          const at = this.room(p, 1, 1, 2, 24, p.r * 1.2);
          if (at) this.tower(at, 4, st), this.spot(this.chests, at.i * G - HALF + 3.3, (at.j + 3) * H + 0.02, at.k * G - HALF + 0.7, 0);
        }
        for (let q = 0; q < 8; q++) this.scatterProp(p, pick(r, ['logs', 'crate', 'logs']), 6, 50, [0x9c6b45]);
      } else if (p.kind === 'yard') {
        const at = this.claimAt(p.x - 8, p.z, 4, 9);
        this.prop('hull', p.x - 8, at.j * H - 0.06, p.z, 0, 1);
        this.spot(this.chests, p.x - 8, at.j * H - 0.06 + 2.65, p.z + 2, 0);
        build(2, [3, 4], [4, 5], [1, 2], { open: true });
        build(4, [2, 3], [2, 3], [1, 2]);
        for (let q = 0; q < 14; q++) this.scatterProp(p, pick(r, ['crate', 'barrel', 'logs', 'net', 'boat']), 12, 50, [0xb98653]);
      } else if (p.kind in NEW) {
        this[NEW[p.kind as keyof typeof NEW]](p, st, build);
      } else {
        build(8, [2, 3], [2, 3], [1, 2]);
        this.jetty(-84, 200);
        for (let q = 0; q < 7; q++) this.scatterProp(p, pick(r, ['crate', 'barrel', 'hay', 'cart', 'boat']), 8, 46, [0xb98653]);
      }
    }
    this.now = 'croft';
    // a few lone crofts and watchtowers out between the places
    let made = 0;
    for (let t = 0; t < 900 && made < 24; t++) {
      const x = (r() - 0.5) * 860, z = (r() - 0.5) * 860;
      if (Object.values(this.lands(x, z)).some((v) => v > 0.3) || POIS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 34) || this.heightAt(x, z) < 4) continue;
      const fake: Poi = { id: '', name: '', x, z, r: 4, kind: '' };
      if (r() < 0.25) {
        const at = this.room(fake, 1, 1, 2);
        if (!at) continue;
        this.tower(at, 3, STYLES.lodge);
        this.spot(this.loot, at.i * G - HALF + 3.2, (at.j + 2) * H + 0.02, at.k * G - HALF + 0.8, 0);
      } else {
        const w = 2 + (r() < 0.3 ? 1 : 0), at = this.room(fake, w, 2, 2);
        if (!at) continue;
        this.house(at, w, 2, r() < 0.3 ? 2 : 1, pick(r, [STYLES.farm, STYLES.village, STYLES.lodge]));
      }
      made++;
    }
  }
  // ------------------------------------------------------------------------------- the strange countries' places
  /** Frostholm: log halls deep in snow round a fir hung with lights */
  private frost(p: Poi, st: Style, build: Build) {
    const c = this.claimAt(p.x, p.z, 4, 4);
    this.prop('firtree', p.x, c.j * H - 0.06, p.z, 0, 1);
    build(1, [4, 4], [5, 5], [2, 2], { shop: true, gap: 1, rmin: 16 });
    build(9, [2, 3], [2, 4], [1, 2], { rmin: 14 });
    for (let q = 0; q < 2; q++) { const at = this.room(p, 1, 1, 2, 24, p.r * 1.1); if (at) this.tower(at, 4, st), this.spot(this.chests, at.i * G - HALF + 3.3, (at.j + 3) * H + 0.02, at.k * G - HALF + 0.7, 0); }
  }
  /** Saffron Bazaar: flat-roofed adobe, domes, and a pool to sit round */
  private souk(p: Poi, _st: Style, build: Build) {
    const c = this.claimAt(p.x, p.z, 4, 4);
    this.prop('oasis', p.x, c.j * H - 0.06, p.z, 0, 1);
    const m = this.room(p, 2, 2, 1, 18);
    if (m) this.prop('minaret', (m.i + 1) * G - HALF, m.j * H - 0.06, (m.k + 1) * G - HALF, 0, 1);
    build(4, [3, 4], [3, 4], [2, 3], { flat: true, shop: true, rmin: 16 });
    build(10, [2, 3], [2, 3], [1, 2], { flat: true, rmin: 14 });
    for (const t of this.tops.filter((q) => q.kind === 'souk' && q.w * q.d >= 6)) { const i = t.sx === t.i ? t.i + t.w - 1 : t.i, k = t.sz > t.k ? t.k : t.k + t.d - 1; this.props.push({ t: 'dome', x: i * G - HALF + 2, y: t.J * H, z: k * G - HALF + 2, yaw: 0, s: 1, tint: pick(this.r, [0x2f9a94, 0xd9773f, 0x3f7fa8, 0xe6b23e]), on: `f,${i},${t.J},${k}` }); }
  }
  /** Brightwater: a few blocks of town by the sea, laid out square, with a tower in the middle you can see from anywhere */
  private city(p: Poi, st: Style) {
    const r = this.r, n = 26, at = this.claimAt(p.x, p.z, n, n), y = at.j * H - 0.06, X = (a: number) => (at.i + a) * G - HALF, Z = (b: number) => (at.k + b) * G - HALF;
    this.town = [at.i, at.k];
    const road = (a: number) => a === 8 || a === 9 || a === 16 || a === 17;
    for (let b = 0; b < n; b += 2) for (let a = 0; a < n; a += 2) { const u = road(a), v = road(b); this.prop(u && v ? 'crossing' : u || v ? 'street' : 'paving', X(a + 1), y, Z(b + 1), v && !u ? Math.PI / 2 : 0, 1); }
    this.prop('beam', X(13), y, Z(13), 0, 1);
    for (const [a, b] of [[10.8, 10.8], [15.2, 15.2]]) this.spot(this.chests, X(a), y + 0.06, Z(b), a < 13 ? Math.PI * 0.25 : -Math.PI * 0.75);
    const lots: [number, number, number, number, number][] = [[1, 1, 5, 5, 5], [1, 11, 5, 4, 4], [1, 19, 5, 5, 3], [11, 1, 4, 5, 3], [11, 19, 4, 5, 6], [19, 1, 5, 5, 4], [19, 11, 5, 4, 5], [19, 19, 5, 5, 3]];
    const glow = [0xff4fa0, 0x35e0ff, 0xffd24a, 0x9a6aff, 0x5aff9a];
    for (const [a, b, w, d, f] of lots) {
      const face = a < 8 ? 3 : a > 16 ? 2 : b < 8 ? 1 : 0, o = { i: at.i + a, k: at.k + b, j: at.j };
      this.house(o, w, d, f, { ...st, walls: [pick(r, st.walls)] }, { flat: true, shop: true, face });
      const J = at.j + f, t = this.tops[this.tops.length - 1], on = (i: number, k: number) => `f,${i},${J},${k}`, cx = t.sx === o.i ? o.i + w - 2 : o.i + 1;
      // a sign down the street front, and something on the roof
      const s = face === 3 ? [X(a + w) + 0.2, Z(b + 0.5), 0] : face === 2 ? [X(a) - 0.2, Z(b + 0.5), Math.PI] : face === 1 ? [X(a + 0.5), Z(b + d) + 0.2, -Math.PI / 2] : [X(a + 0.5), Z(b) - 0.2, Math.PI / 2];
      if (f > 2) this.props.push({ t: 'neon', x: s[0], y: (at.j + 1) * H + 0.3, z: s[1], yaw: s[2], s: 1, tint: pick(r, glow), on: `${face > 1 ? 'w1' : 'w0'},${face === 3 ? o.i + w : o.i},${at.j + 1},${face === 1 ? o.k + d : o.k}` });
      if (r() < 0.6) this.props.push({ t: 'billboard', x: cx * G - HALF + 1, y: J * H, z: (o.k + 1) * G - HALF - 1.5, yaw: r() < 0.5 ? 0 : Math.PI, s: 1, tint: pick(r, [0x2f6f9c, 0x7c3a6a, 0x1f7f86]), on: on(cx, o.k) });
      for (let q = 0; q < 2; q++) this.props.push({ t: 'aircon', x: cx * G - HALF + 1.2, y: J * H, z: (o.k + d - 1 - q) * G - HALF + 2, yaw: 0, s: 1, tint: 0xffffff, on: on(cx, o.k + d - 1 - q) });
    }
    for (const a of [7.6, 18.4]) for (const b of [3, 12, 21]) this.prop('streetlight', X(a), y + 0.06, Z(b), a < 13 ? Math.PI / 2 : -Math.PI / 2, 1), this.prop('streetlight', X(b), y + 0.06, Z(a), a < 13 ? 0 : Math.PI, 1);
    const paint = [0xd9573f, 0xe6b23e, 0x2f8f8a, 0xe9edf0, 0x3f5f9c, 0x8a4a7a];
    for (let q = 0; q < 13; q++) { const u = r() < 0.5, l = pick(r, [8.55, 9.45, 16.55, 17.45]), v = 1 + r() * 24, up = l === 8.55 || l === 16.55; if (Math.abs(v - 9) < 2 || Math.abs(v - 17) < 2) continue; this.prop('auto', u ? X(l) : X(v), y + 0.05, u ? Z(v) : Z(l), (u ? 0 : Math.PI / 2) + (up ? Math.PI : 0), 1, pick(r, paint)); }
    this.prop('bus', X(8.6), y + 0.05, Z(13), Math.PI, 1, 0xd9573f);
  }
  /** Whirligig Fair: the wheel, the roundabout, the big top, the helter-skelter, and things to bounce on */
  private fair(p: Poi, _st: Style, build: Build) {
    const put = (t: string, w: number, d: number, a: number, q: number, yaw = 0) => { const i = Math.round((p.x + Math.cos(a) * q + HALF) / G - w / 2), k = Math.round((p.z + Math.sin(a) * q + HALF) / G - d / 2), at = this.claim(i, k, w, d); this.prop(t, (i + w / 2) * G - HALF, at.j * H - 0.06, (k + d / 2) * G - HALF, yaw, 1); return at; };
    put('carousel', 3, 3, 0, 0);
    put('ferris', 3, 2, -2.2, 25);
    const b = put('bigtop', 5, 5, 0.5, 29, Math.PI);
    this.spot(this.chests, (b.i + 2.5) * G - HALF, b.j * H, (b.k + 2.5) * G - HALF, 0);
    for (const s of [-1, 1]) this.spot(this.loot, (b.i + 2.5) * G - HALF + s * 5, b.j * H, (b.k + 2.5) * G - HALF + 3, 0);
    put('helter', 2, 2, 2.4, 24);
    for (const a of [1.6, -0.6, 3.5, -1.3]) put('bouncer', 1, 1, a, 17 + (a > 0 ? 4 : 0));
    build(4, [2, 3], [2, 2], [1, 1], { shop: true, rmin: 24 });
    for (let q = 0; q < 9; q++) this.scatterProp(p, 'stall', 10, 36, [0xd9573f, 0x2f8f8a, 0xe6b23e]);
    for (const a of [2.0, -0.2]) this.late.push({ p, t: 'gate', a: 34 + a, b: 44, tints: [0xffffff] });
  }
  /** Petal Court: a pagoda in an orchard, with a pond and a red bridge */
  private court(p: Poi, st: Style, build: Build) {
    const at = this.claimAt(p.x, p.z, 3, 3), { i, k, j } = at;
    this.house(at, 3, 3, 4, st);
    for (let f = 1; f < 4; f++) for (let a = 0; a < 3; a++) for (const [x, z, yaw, on] of [[i + a + 0.5, k - 0.02, Math.PI, `w0,${i + a},${j + f},${k}`], [i + a + 0.5, k + 3.02, 0, `w0,${i + a},${j + f},${k + 3}`], [i - 0.02, k + a + 0.5, -Math.PI / 2, `w1,${i},${j + f},${k + a}`], [i + 3.02, k + a + 0.5, Math.PI / 2, `w1,${i + 3},${j + f},${k + a}`]] as [number, number, number, string][]) this.props.push({ t: 'skirt', x: x * G - HALF, y: (j + f) * H, z: z * G - HALF, yaw, s: 1, tint: 0x2f5f58, on });
    const w = this.room(p, 4, 4, 1, 18);
    if (w) this.prop('pond', (w.i + 2) * G - HALF, w.j * H - 0.06, (w.k + 2) * G - HALF, 0, 1);
    build(8, [2, 3], [2, 3], [1, 1], { rmin: 16 });
    for (let q = 0; q < 4; q++) this.scatterProp(p, 'torii', 20, 44, [0xffffff]);
    for (let q = 0; q < 14; q++) this.scatterProp(p, 'stonelamp', 8, 42, [0xffffff]);
    for (let q = 0; q < 20; q++) this.scatterProp(p, 'cherry', 12, 48, [0xf6a8c4, 0xf9c3d6, 0xf08fb2, 0xfde0ea]);
  }
  /** Mosswater: huts on legs above the fen, with boards between them */
  private marsh(p: Poi, st: Style) {
    const r = this.r, use = (i: number, k: number) => (this.cellUse[k * CELLS + i] = 1), deck = new Set<string>(), huts: { i: number; k: number; w: number; d: number }[] = [], hut = new Set<string>();
    for (let t = 0; t < 400 && huts.length < 9; t++) {
      const w = 2 + (r() < 0.4 ? 1 : 0), d = 2 + (r() < 0.3 ? 1 : 0), a = r() * 6.28, q = Math.sqrt(r()) * p.r * 0.85, i = Math.round((p.x + Math.cos(a) * q + HALF) / G), k = Math.round((p.z + Math.sin(a) * q + HALF) / G);
      let ok = true;
      for (let b = -2; b < d + 2; b++) for (let c = -2; c < w + 2; c++) { const h = this.heightAt((i + c) * G - HALF + 2, (k + b) * G - HALF + 2); if (hut.has(`${i + c},${k + b}`) || h > 2.3) ok = false; }
      if (!ok) continue;
      huts.push({ i, k, w, d });
      for (let b = 0; b < d; b++) for (let c = 0; c < w; c++) hut.add(`${i + c},${k + b}`);
    }
    for (const h of huts) for (let b = -1; b <= h.d; b++) for (let c = -1; c <= h.w; c++) deck.add(`${h.i + c},${h.k + b}`);
    huts.slice(1).forEach((h, n) => { const g = huts[n]; let i = g.i, k = g.k; while (i !== h.i) (i += Math.sign(h.i - i)), deck.add(`${i},${k}`); while (k !== h.k) (k += Math.sign(h.k - k)), deck.add(`${i},${k}`); });
    for (const q of deck) {
      if (hut.has(q)) continue;
      const [i, k] = q.split(',').map(Number);
      use(i, k);
      this.put('floor', i, 1, k, 0, 'planks', 'solid', 0x8f7a52);
      if ((i + k) % 2 === 0) this.prop('pile', i * G - HALF + 0.2, 3.2, k * G - HALF + 0.2, 0, 1, 0x6b5238);
    }
    for (const h of huts) {
      for (let b = 0; b < h.d; b++) for (let c = 0; c < h.w; c++) use(h.i + c, h.k + b);
      for (const [a, b] of [[0, 0], [h.w, 0], [0, h.d], [h.w, h.d]]) this.prop('pile', (h.i + a) * G - HALF, 3.1, (h.k + b) * G - HALF, 0, 1, 0x6b5238);
      this.house({ i: h.i, k: h.k, j: 1 }, h.w, h.d, r() < 0.35 ? 2 : 1, st, {});
      // steps down to the fen from the edge of the boards
      for (const [dx, dz, rot] of [[-2, 0, 1], [h.w + 1, 0, 3], [0, -2, 0], [0, h.d + 1, 2]]) if (!deck.has(`${h.i + dx},${h.k + dz}`)) { this.put('ramp', h.i + dx, 0, h.k + dz, rot, 'planks', 'stair', 0x8f7a52); use(h.i + dx, h.k + dz); break; }
      this.prop('lamp', (h.i - 1) * G - HALF + 0.5, 3.2, (h.k - 1) * G - HALF + 0.5, 0, 1);
    }
    for (let q = 0; q < 10; q++) this.scatterProp(p, 'toadstool', 10, 50, [0xd9573f, 0xe6893e, 0x9a5ab8]);
  }
  /** Greywatch Keep: walls you can walk round, a tower at each corner, and the hall */
  private keep(p: Poi, st: Style) {
    const n = 10, at = this.claimAt(p.x, p.z, n, n), { i, k, j } = at, t = st.tints[0], y = j * H - 0.06, mid = n >> 1;
    const X = (a: number) => (i + a) * G - HALF, Z = (b: number) => (k + b) * G - HALF;
    for (let a = 0; a < n; a++) for (let f = 0; f < 3; f++) {
      const gate = f === 0 && (a === mid || a === mid - 1), v = f === 2 ? 'crenel' : gate ? 'arch' : f === 1 && a % 3 === 1 ? 'window' : 'solid';
      this.put('wall', i + a, j + f, k, 0, 'fort', f === 0 && a === 2 ? 'door' : v === 'arch' ? 'solid' : v, t, 1);
      this.put('wall', i + a, j + f, k + n, 0, 'fort', v, t, 0);
      this.put('wall', i, j + f, k + a, 1, 'fort', v === 'arch' ? 'solid' : v, t, 0);
      this.put('wall', i + n, j + f, k + a, 1, 'fort', v === 'arch' ? 'solid' : v, t, 1);
    }
    // the walk along the top, and two flights up to it
    for (let a = 0; a < n; a++) for (const [x, z] of [[a, 0], [a, n - 1], [0, a], [n - 1, a]]) this.put('floor', i + x, j + 2, k + z, 0, 'stone', 'solid', 0xc9c3b2);
    for (const [x, s] of [[1, 1], [n - 2, 3]]) { const g = s === 1 ? 1 : -1; this.put('ramp', i + x, j, k + n - 2, s, 'stone', 'stair', 0xc9c3b2); this.put('ramp', i + x + g, j + 1, k + n - 2, s, 'stone', 'stair', 0xc9c3b2); this.put('floor', i + x + g * 2, j + 2, k + n - 2, 0, 'stone', 'solid', 0xc9c3b2); }
    for (const a of [0, n]) for (const b of [0, n]) this.prop('turret', X(a), y, Z(b), 0, 1, a === b ? 0x5a4a6a : 0x4d6474);
    this.house({ i: i + 3, k: k + 2, j }, 4, 4, 3, st, { flat: true, face: 1 });
    for (const [a, b, yaw, on] of [[3.5, 6.04, 0, `w0,${i + 3},${j + 1},${k + 6}`], [6.5, 6.04, 0, `w0,${i + 6},${j + 1},${k + 6}`], [mid - 1.5, n + 0.05, 0, `w0,${i + mid - 2},${j + 1},${k + n}`], [mid + 1.5, n + 0.05, 0, `w0,${i + mid + 1},${j + 1},${k + n}`]] as [number, number, number, string][]) this.props.push({ t: 'banner', x: X(a), y: (j + 1) * H - 0.1, z: Z(b), yaw, s: 1, tint: 0xa8322a, on });
    for (const [a, b] of [[1.5, 3.5], [8.5, 3.5]]) this.spot(this.chests, X(a), j * H, Z(b), a < 5 ? Math.PI / 2 : -Math.PI / 2);
    for (const [q, a, b] of [['cannon', 2, 0.6], ['cannon', 7.5, 0.6], ['cannon', 0.6, 5]] as [string, number, number][]) this.props.push({ t: q, x: X(a), y: (j + 2) * H, z: Z(b), yaw: a < 1 ? -Math.PI / 2 : Math.PI, s: 1, tint: 0xffffff, on: `f,${i + Math.floor(a)},${j + 2},${k + Math.floor(b)}` });
    for (let q = 0; q < 4; q++) this.prop(['dummy', 'dummy', 'barrel', 'crate'][q], X(2.2 + q * 1.8), y + 0.05, Z(7.2), 0, 1, 0xb98653);
    for (let q = 0; q < 5; q++) this.scatterProp(p, 'pavilion', 27, 42, [0xd9573f, 0x3f5f9c, 0xe6b23e]);
  }
  /** Starfall: the hole, what fell in it, rocks that won't come down, and somebody's telescope on the rim */
  private star(p: Poi, st: Style) {
    const r = this.r, at = this.claimAt(p.x + 42, p.z + 18, 4, 4);
    this.house(at, 4, 4, 1, st, { flat: true, face: 2 });
    this.props.push({ t: 'stardome', x: (at.i + 2) * G - HALF, y: (at.j + 1) * H, z: (at.k + 2) * G - HALF, yaw: 2.4, s: 1, tint: 0xffffff, on: `f,${at.i + 1},${at.j + 1},${at.k + 1}` });
    this.fallen = p;
    for (let q = 0; q < 9; q++) { const a = q * 0.7, d = 8 + (q % 3) * 7 + r() * 3; this.hover.push({ x: p.x + Math.cos(a) * d, y: 2.5 + q * 1.75, z: p.z + Math.sin(a) * d, s: 0.9 + r() * 0.6 }); }
    for (let q = 0; q < 4; q++) this.spot(this.chests, p.x + Math.cos(q * 1.57 + 0.6) * 10, 0, p.z + Math.sin(q * 1.57 + 0.6) * 10, -(q * 1.57 + 0.6) + Math.PI / 2);
  }
  private fallen: Poi | null = null;
  private hover: { x: number; y: number; z: number; s: number }[] = [];
  /** once the ground has settled: what hangs over the crater and lies in it */
  private skyfall() {
    const p = this.fallen;
    if (!p) return;
    const y = this.heightAt(p.x, p.z);
    this.put2('meteor', p.x, y, p.z, 0.4, 0xffffff);
    for (const h of this.hover) this.props.push({ t: 'floatrock', x: h.x, y: y + h.y, z: h.z, yaw: h.x, s: h.s, tint: 0xffffff });
    const top = this.hover[this.hover.length - 1];
    this.spot(this.chests, top.x, y + top.y + 0.02, top.z, 0);
    for (const c of this.chests) if (c.y === 0) c.y = this.heightAt(c.x, c.z);
  }
  private claimAt(x: number, z: number, w: number, d: number) {
    return this.claim(Math.round((x + HALF) / G - w / 2), Math.round((z + HALF) / G - d / 2), w, d);
  }
  private scatterProp(p: Poi, t: string, a: number, b: number, tints: number[]) {
    this.late.push({ p, t, a, b, tints });
  }
  private pier(p: Poi) {
    // out from the shore to the south, two planks wide, with sheds' worth of loot at the end
    let z = p.z;
    while (z < HALF - 40 && this.heightAt(p.x, z) > 1.2) z += 2;
    const k0 = Math.floor((z + HALF) / G) - 2, i0 = Math.floor((p.x + HALF) / G);
    for (let n = 0; n < 15; n++)
      for (const a of n > 11 ? [-1, 0, 1, 2] : [0, 1]) this.put('floor', i0 + a, 1, k0 + n, 0, 'planks', 'solid', 0xb08a62);
    for (let n = 1; n < 15; n += 2) this.prop('pile', i0 * G - HALF, 3.2, (k0 + n) * G - HALF, 0, 1, 0x7d5b3d), this.prop('pile', (i0 + 2) * G - HALF, 3.2, (k0 + n) * G - HALF, 0, 1, 0x7d5b3d);
    this.prop('lamp', i0 * G - HALF + 0.4, 3.2, (k0 + 8) * G - HALF, 0, 1);
    this.prop('ferryboat', (i0 + 4) * G - HALF + 3, 0, (k0 + 9) * G - HALF, 0.06, 1, 0x2f6f7c);
    this.spot(this.chests, (i0 + 1) * G - HALF, 3.2, (k0 + 14) * G - HALF, Math.PI);
    this.spot(this.loot, (i0 + 2.5) * G - HALF, 3.2, (k0 + 13.5) * G - HALF, 0);
    this.prop('crate', (i0 - 0.5) * G - HALF, 3.2, (k0 + 13.5) * G - HALF, 0.3, 1, 0xb98653);
  }
  private jetty(x: number, z: number) {
    const i0 = Math.floor((x + HALF) / G), k0 = Math.floor((z + HALF) / G);
    for (let n = 0; n < 5; n++) this.put('floor', i0 + n, 1, k0, 0, 'planks', 'solid', 0xb08a62), this.prop('pile', (i0 + n + 1) * G - HALF, 3.2, k0 * G - HALF, 0, 1, 0x7d5b3d);
    this.spot(this.loot, (i0 + 4) * G - HALF + 2, 3.2, k0 * G - HALF + 2, 0);
  }
  private ruin(p: Poi, st: Style) {
    // the abbey: a roofless nave with arches down both sides, its west front standing three storeys
    const r = this.r, w = 4, d = 9, at = this.claimAt(p.x, p.z, w, d), { i, j, k } = at;
    for (let b = 0; b < d; b++)
      for (let a = 0; a < w; a++) if (r() < 0.86) this.put('floor', i + a, j, k + b, 0, 'stone', 'solid', 0xc9c3b2);
    for (let b = 0; b < d; b++)
      for (const s of [0, w]) {
        const hgt = b < 2 ? 3 : 1 + Math.floor(r() * 2.4);
        for (let f = 0; f < hgt; f++) this.put('wall', i + s, j + f, k + b, 1, 'stone', f === 0 ? (b % 3 === 1 ? 'arch' : 'window') : r() < 0.5 ? 'arch' : 'window', pick(r, st.tints));
      }
    for (let a = 0; a < w; a++) {
      for (let f = 0; f < 3; f++) this.put('wall', i + a, j + f, k, 0, 'stone', f === 0 && (a === 1 || a === 2) ? 'arch' : f === 1 ? 'window' : 'arch', st.tints[0]);
      if (a < 2) this.put('wall', i + a, j, k + d, 0, 'stone', 'window', st.tints[0]);
    }
    this.put('floor', i, j + 1, k, 0, 'stone', 'solid', 0xc9c3b2);
    this.put('floor', i + 3, j + 1, k, 0, 'stone', 'solid', 0xc9c3b2);
    this.put('ramp', i, j, k + 1, 2, 'stone', 'stair', 0xc9c3b2);
    this.spot(this.chests, i * G - HALF + 2, (j + 1) * H, k * G - HALF + 2, 0);
    this.spot(this.chests, (i + 3) * G - HALF + 2, (j + 1) * H, k * G - HALF + 2, 0);
    this.spot(this.chests, (i + 2) * G - HALF, j * H, (k + d - 1) * G - HALF, Math.PI);
    for (let q = 0; q < 5; q++) this.spot(this.loot, (i + 1 + r() * 2) * G - HALF, j * H, (k + 1 + r() * 6) * G - HALF, 0);
    for (let q = 0; q < 16; q++) this.scatterProp(p, pick(r, ['grave', 'grave', 'rubble']), 24, 48, [0xcfc9ba]);
  }

  private applyPads() {
    const acc = new Float32Array(N * N), wt = new Float32Array(N * N), mx = new Float32Array(N * N);
    for (const p of this.pads)
      this.each(p.x0 - 11, p.z0 - 11, p.x1 + 11, p.z1 + 11, (x, z, i) => {
        const dx = Math.max(p.x0 - x, 0, x - p.x1), dz = Math.max(p.z0 - z, 0, z - p.z1), d = Math.hypot(dx, dz);
        const w = 1 - sstep(2, 11, d);
        if (w <= 0) return;
        const q = w >= 1 ? 1e4 : w * w;
        acc[i] += p.y * q;
        wt[i] += q;
        mx[i] = Math.max(mx[i], w);
      });
    for (let i = 0; i < N * N; i++) if (wt[i] > 0) this.h[i] = lerp(this.h[i], acc[i] / wt[i], mx[i]);
  }

  // ------------------------------------------------------------------------------- ground colour
  private paint() {
    const road = new Float32Array(SIZE * SIZE);
    for (const pts of this.roads)
      for (let q = 0; q < pts.length - 1; q++)
        for (let f = 0; f < 3; f++) {
          const px = lerp(pts[q].x, pts[q + 1].x, f / 3), pz = lerp(pts[q].z, pts[q + 1].z, f / 3);
          for (let z = Math.floor(pz - 5); z <= pz + 5; z++)
            for (let x = Math.floor(px - 5); x <= px + 5; x++) {
              const a = x + HALF, b = z + HALF;
              if (a < 0 || b < 0 || a >= SIZE || b >= SIZE) continue;
              const w = 1 - sstep(1.1, 3.4, Math.hypot(x + 0.5 - px, z + 0.5 - pz) + (noise(x / 2.3, z / 2.3, 70) - 0.5) * 1.6);
              road[b * SIZE + a] = Math.max(road[b * SIZE + a], w);
            }
        }
    const mix3 = (a: number[], b: number[], t: number) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const lush = [104, 142, 52], gold = [164, 150, 74], deep = [66, 106, 56], purple = [142, 92, 130], teal = [82, 132, 78];
    for (let b = 0; b < SIZE; b++)
      for (let a = 0; a < SIZE; a++) {
        const x = a - HALF + 0.5, z = b - HALF + 0.5, o = (b * SIZE + a) * 4, hh = this.heightAt(x, z), sl = this.slopeAt(x, z);
        const n1 = fbm(x / 90, z / 90, 3, 50), n2 = fbm(x / 17, z / 17, 3, 51);
        // forest floor in the woods, heather on the western moor and the shoulders of the Beacon
        const wood = this.woodland(x, z);
        const moor = sstep(0.5, 0.64, fbm(x / 60, z / 60, 3, 52) + 0.16 * sstep(-40, -260, x) + 0.14 * sstep(16, 34, hh) - 0.1);
        let town = 0;
        for (const p of POIS) {
          const d = Math.hypot(x - p.x, z - p.z) + (n2 - 0.5) * 26;
          if (p.kind === 'town') town = Math.max(town, 1 - sstep(p.r * 0.46, p.r * 0.7, d));
          else if (p.kind === 'harbour' || p.kind === 'works') town = Math.max(town, 0.9 * (1 - sstep(p.r * 0.36, p.r * 0.62, d)));
        }
        const sand = Math.max(1 - sstep(1.7, 3.1, hh + (n2 - 0.5) * 1.6), 0);
        const path = Math.max(road[b * SIZE + a] * (1 - town * 0.8), 0);
        this.splat[o] = clamp(path + sstep(0.62, 0.72, n2) * 0.25 * (1 - town)) * 255;
        this.splat[o + 1] = sand * 255;
        this.splat[o + 2] = wood * 255 * (1 - sand);
        this.splat[o + 3] = town * (1 - sand) * 255;
        let c = mix3(lush, gold, sstep(0.46, 0.66, n1));
        c = mix3(c, teal, sstep(0.55, 0.7, fbm(x / 40, z / 40, 2, 53)) * 0.5);
        c = mix3(c, deep, wood * 0.8);
        c = mix3(c, purple, moor * (1 - wood) * (0.35 + 0.65 * sstep(0.42, 0.6, n2)) * 0.95);
        const v0 = 0.9 + n2 * 0.24, L = this.lands(x, z);
        let bare = 1;
        if (L.snow) (c = mix3(c, [238, 243, 250], sstep(0.35, 0.6, L.snow + (n2 - 0.5) * 0.3))), (bare *= 1 - sstep(0.25, 0.55, L.snow));
        if (L.desert) { const k = sstep(0.3, 0.6, L.desert + (n2 - 0.5) * 0.3); (this.splat[o + 1] = Math.max(this.splat[o + 1], k * 255 * (1 - path * 0.6))), (this.splat[o + 2] *= 1 - k), (c = mix3(c, [196, 160, 96], k)), (bare *= 1 - k * 0.97); }
        if (L.marsh) (c = mix3(c, hh < 0.6 ? [58, 70, 44] : [86, 112, 58], L.marsh)), (this.splat[o + 1] *= 1 - L.marsh);
        if (L.petal) c = mix3(c, n2 > 0.58 ? [226, 158, 178] : [112, 158, 74], L.petal * 0.9);
        if (L.ash) (c = mix3(c, [74, 64, 88], L.ash)), (bare *= 1 - L.ash * 0.9), (this.splat[o + 2] *= 1 - L.ash);
        // the city's own streets, as they show on the map
        const ci = Math.floor((x + HALF) / G) - this.town[0], ck = Math.floor((z + HALF) / G) - this.town[1];
        if (ci >= 0 && ck >= 0 && ci < 26 && ck < 26) { const st = [8, 9, 16, 17].includes(ci) || [8, 9, 16, 17].includes(ck); (c = st ? [66, 73, 82] : [170, 177, 182]), (bare = 0), (this.splat[o] = this.splat[o + 2] = 0); }
        const v = L.snow ? lerp(v0, 1, Math.min(1, L.snow * 2)) : v0;
        this.tone[o] = clamp(c[0] * v, 0, 255);
        this.tone[o + 1] = clamp(c[1] * v, 0, 255);
        this.tone[o + 2] = clamp(c[2] * v, 0, 255);
        // alpha: how much grass grows here
        const rock = sstep(0.62, 0.95, sl);
        this.tone[o + 3] = bare * clamp((1 - path * 1.2) * (1 - sand * 1.4) * (1 - rock) * (1 - town * 0.92) * (0.35 + 0.65 * sstep(0.25, 0.5, n2)) * (1 - wood * 0.45)) * 255;
      }
    for (const p of this.pads)
      this.each(p.x0 - 0.5, p.z0 - 0.5, p.x1 + 0.5, p.z1 + 0.5, (x, z) => {
        const a = Math.floor(x + HALF), b = Math.floor(z + HALF);
        if (a < SIZE && b < SIZE) this.tone[(b * SIZE + a) * 4 + 3] = 0;
      });
  }

  woodland(x: number, z: number): number {
    const pw = Math.exp(-((x - 80) ** 2 + (z + 290) ** 2) / (2 * 96 ** 2)) * 0.34;
    return sstep(0.56, 0.66, fbm(x / 74, z / 74, 3, 60) + pw);
  }

  // ------------------------------------------------------------------------------- what grows
  private wild() {
    const r = this.r;
    const ok = (x: number, z: number, pad = 1) => this.cellFree(x, z, pad) && this.splatAt(x, z, 0) < 0.42 && this.splatAt(x, z, 3) < 0.4;
    for (const l of this.late) {
      for (let t = 0; t < 30; t++) {
        const a = r() * 6.283, q = lerp(l.a, l.b, r()), x = l.p.x + Math.cos(a) * q, z = l.p.z + Math.sin(a) * q;
        if (!this.cellFree(x, z, 0) || this.heightAt(x, z) < 1.5 || this.slopeAt(x, z) > 0.35) continue;
        if (this.props.some((p) => Math.abs(p.x - x) < 2.4 && Math.abs(p.z - z) < 2.4)) continue;
        this.prop(l.t, x, null, z, Math.floor(r() * 4) * (Math.PI / 2) + (l.t === 'hay' || l.t === 'barrel' ? r() : 0), 1, pick(r, l.tints));
        break;
      }
    }
    // trees on a jittered grid: pines high and north, broadleaf inland, wind-bent birch on the moor
    const leaf = [0x7fa03c, 0x95a83e, 0xc9a13a, 0xd98a34, 0x6f9a46, 0xb7b04a], pine = [0x3f7a5a, 0x4b8460, 0x36705c], birch = [0xe0b64a, 0xd9cf63, 0xe89a45];
    for (let gz = -HALF + 24; gz < HALF - 24; gz += 8.5)
      for (let gx = -HALF + 24; gx < HALF - 24; gx += 8.5) {
        const x = gx + (r() - 0.5) * 7.5, z = gz + (r() - 0.5) * 7.5, h = this.heightAt(x, z);
        const roll = r(), kind = r(), size = r();
        const M = this.lands(x, z), odd = Math.max((M.snow ?? 0) * 0.2, (M.petal ?? 0) * 0.3, (M.marsh ?? 0) * 0.24);
        if ((h < 3 && !M.marsh) || h < -0.8 || this.slopeAt(x, z) > 0.62) continue;
        const w = this.woodland(x, z);
        if (roll > 0.05 + w * 0.68 + odd || !ok(x, z)) continue;
        const north = sstep(60, -220, z) * 0.75 + sstep(18, 40, h) * 0.5, L = this.lands(x, z);
        if ((L.desert ?? 0) > 0.35 || (L.ash ?? 0) > 0.2) continue;
        if ((L.snow ?? 0) > 0.4) { this.prop('pine', x, h - 0.15, z, r() * 6.28, 0.85 + size * 0.8, pick(r, [0xdbe8f0, 0xc3d8e2, 0x8fb5b0])); continue; }
        if ((L.petal ?? 0) > 0.3) { this.prop('cherry', x, h - 0.1, z, r() * 6.28, 0.9 + size * 0.5, pick(r, [0xf6a8c4, 0xf9c3d6, 0xf08fb2, 0xfde0ea])); continue; }
        if ((L.marsh ?? 0) > 0.3) { if (size > 0.5) this.prop('mangrove', x, h, z, r() * 6.28, 0.85 + size * 0.4, 0xffffff); continue; }
        if (kind < north) this.prop('pine', x, h - 0.15, z, r() * 6.28, 0.8 + size * 0.75, pick(r, pine));
        else if (kind > 0.8) this.prop('birch', x, h - 0.1, z, r() * 6.28, 0.8 + size * 0.5, pick(r, birch));
        else this.prop('oak', x, h - 0.15, z, r() * 6.28, 0.75 + size * 0.65, pick(r, leaf));
      }
    for (let t = 0; t < 3600; t++) {
      const x = (r() - 0.5) * 960, z = (r() - 0.5) * 960, h = this.heightAt(x, z), q = r(), sl = this.slopeAt(x, z), L = this.lands(x, z);
      if ((L.marsh ?? 0) > 0.4 && h < 0.5 && h > -1.1 && q < 0.75) { this.prop(h < -0.15 ? 'lilies' : 'reeds', x, h < -0.15 ? 0 : h, z, r() * 6, 0.8 + r() * 0.6); continue; }
      if (h < 0.4 || (!ok(x, z, 1) && !((L.desert ?? 0) > 0.4 && this.cellFree(x, z, 1)))) continue;
      if ((L.desert ?? 0) > 0.4) { if (q < 0.22) this.prop('cactus', x, h - 0.1, z, r() * 6, 0.7 + r() * 0.7); else if (q < 0.4) this.prop('rock', x, h - 0.25, z, Math.floor(r() * 4) * 1.5708, 0.6 + r() * 1.8, pick(r, [0xe0b27c, 0xd99a72])); else if (q < 0.5) this.prop('palm', x, h - 0.15, z, r() * 6.28, 0.9 + r() * 0.4, 0x86a648); continue; }
      if ((L.snow ?? 0) > 0.45 && q < 0.5) { if (q < 0.14) this.prop('icicle', x, h, z, r() * 6, 0.7 + r() * 0.7); else if (q < 0.3) this.prop('bush', x, h - 0.1, z, r() * 6.28, 0.7 + r() * 0.6, 0xdfeaf2); continue; }
      if ((L.ash ?? 0) > 0.3) { if (q < 0.7) this.prop('shard', x, h, z, r() * 6, 0.5 + r() * 0.8, pick(r, [0xb48aff, 0x8a7aff, 0xe08aff])); continue; }
      if ((L.marsh ?? 0) > 0.4 && q < 0.2) { this.prop('toadstool', x, h, z, r() * 6, 0.35 + r() * 0.9, pick(r, [0xd9573f, 0xe6893e, 0x9a5ab8])); continue; }
      if (q < 0.5) {
        if (h > 3 && sl < 0.6) this.prop('bush', x, h - 0.1, z, r() * 6.28, 0.7 + r() * 0.8, pick(r, [0x7c9a44, 0x8f9f48, 0xa45f93, 0x6f9350]));
      } else if (q < 0.62 + sl * 0.3) this.prop('rock', x, h - 0.25, z, Math.floor(r() * 4) * 1.5708, 0.6 + r() * r() * 2.2, pick(r, [0xe8e2d4, 0xd9d2c4, 0xcfcabf]));
      else if (q < 0.7 && h < 3.2 && h > 1.4) this.prop('palm', x, h - 0.15, z, r() * 6.28, 0.8 + r() * 0.5, 0x86a648);
    }
    // loot lying about, and chests tucked behind rocks
    for (let t = 0; t < 900 && this.loot.length < 560; t++) {
      const p = pick(r, POIS), a = r() * 6.28, q = r() * p.r * 1.15, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q;
      if (this.cellFree(x, z, 0) && this.heightAt(x, z) > 1.8) this.spot(this.loot, x, this.heightAt(x, z), z, 0);
    }
    for (let t = 0; t < 400 && t < 44; t++) {
      const x = (r() - 0.5) * 840, z = (r() - 0.5) * 840, h = this.heightAt(x, z);
      if (h > 3 && this.slopeAt(x, z) < 0.4 && ok(x, z)) this.spot(this.chests, x, h, z, r() * 6.28);
    }
  }

  // ------------------------------------------------------------------------------- homes
  private readonly r2 = rng(4711);
  /** every floor of every house gets a purpose, and furniture against the walls it really has */
  private homes() {
    const r = this.r2, at = new Map<string, PieceSpec>();
    for (const p of this.pieces) { const q = (p.kind === 'wall' ? `w${p.rot & 1}` : p.kind === 'floor' ? 'f' : 'r') + `,${p.i},${p.j},${p.k}`; if (!at.has(q)) at.set(q, p); }
    const wood = [0xb98653, 0xa9744a, 0xc99a66, 0x8a5a3c], cloth = [0xb8483a, 0x2f6f7c, 0xc98a2a, 0x4f6a8c, 0x7c4a6a, 0x5c7a4a];
    const LOW: Record<string, string[]> = { kitchen: ['counter', 'counter', 'range', 'round', 'sacks'], parlour: ['settle', 'settle', 'desk', 'pot', 'round'], bedroom: ['bed', 'bed', 'desk', 'pot'], study: ['desk', 'desk', 'settle', 'pot'], store: ['sacks', 'crate', 'barrel', 'counter', 'crate'], shed: ['workbench', 'crate', 'sacks', 'barrel'], barn: ['sacks', 'barrow', 'churns', 'crate', 'workbench'] };
    const TALL: Record<string, string[]> = { kitchen: ['dresser', 'hearth', 'shelf', 'range', 'counter'], parlour: ['hearth', 'clock', 'dresser', 'shelf', 'settle'], bedroom: ['wardrobe', 'wardrobe', 'bed', 'shelf'], study: ['shelf', 'shelf', 'clock', 'desk'], store: ['shelf', 'casks', 'shelf', 'casks', 'sacks'], shed: ['workbench', 'shelf', 'casks', 'crate'], barn: ['casks', 'sacks', 'workbench', 'crate'] };
    const SIZE2: Record<string, [number, number]> = { hearth: [1.9, 0.5], range: [1.28, 0.66], counter: [1.86, 0.64], dresser: [1.58, 0.48], wardrobe: [1.32, 0.6], desk: [1.4, 0.68], settle: [1.72, 0.62], workbench: [1.84, 0.7], clock: [0.56, 0.38], sacks: [1.2, 0.66], casks: [1.7, 0.78], shelf: [1.8, 0.46], bed: [1.28, 2.1], crate: [1.08, 1.08], barrel: [0.88, 0.88], round: [1.2, 1.2], pot: [0.5, 0.5], barrow: [0.8, 1.9], churns: [1, 0.9] };
    for (const R of this.rooms) {
      const { i, k, w, d, j, f } = R, y = j * H, busy: number[][] = [], X = (a: number) => a * G - HALF;
      const open = (x: number, z: number, a: number, b: number) => !busy.some((q) => Math.abs(q[0] - x) < q[2] + a + 0.04 && Math.abs(q[1] - z) < q[3] + b + 0.04);
      const home = R.kind === 'city' ? (f ? ['study', 'parlour', 'bedroom', 'study'] : R.shop ? ['store', 'store'] : ['parlour', 'study']) : R.kind === 'keep' ? (f ? ['study', 'bedroom', 'store'] : ['parlour', 'store']) : R.kind === 'works' || R.kind === 'yard' ? (f ? ['study', 'store'] : ['shed', 'shed', 'store']) : R.shop ? ['store', 'store', 'kitchen'] : R.kind === 'farm' && w >= 4 ? (f ? ['store', 'bedroom'] : ['barn']) : f ? ['bedroom', 'bedroom', 'study', 'parlour'] : ['kitchen', 'parlour', 'kitchen', 'store'];
      const themes = [pick(r, home), pick(r, home)], fab = pick(r, cloth), oak = pick(r, wood);
      let hearth = false, range = false;
      // keep clear: stairs and their landings, doorways both sides, chests and loot
      if (R.stair) for (const b of [R.sz - 1, R.sz, R.sz + 1]) busy.push([X(R.sx) + 2, X(b) + 2, 2, 2]);
      const inside = (q: Spot) => Math.abs(q.y - y) < 1 && q.x > X(i) && q.x < X(i + w) && q.z > X(k) && q.z < X(k + d);
      for (const q of this.chests) if (inside(q)) busy.push([q.x, q.z, 0.75, 0.75], [q.x + Math.sin(q.yaw) * 0.9, q.z + Math.cos(q.yaw) * 0.9, 0.5, 0.5]);
      for (const q of this.loot) if (inside(q)) busy.push([q.x, q.z, 0.45, 0.45]);
      const sides = (a: number, b: number) => [
        { q: at.get(`w0,${a},${j},${b}`), x: X(a) + 2, z: X(b), nx: 0, nz: 1, yaw: 0, on: `w0,${a},${j},${b}` }, { q: at.get(`w0,${a},${j},${b + 1}`), x: X(a) + 2, z: X(b + 1), nx: 0, nz: -1, yaw: Math.PI, on: `w0,${a},${j},${b + 1}` },
        { q: at.get(`w1,${a},${j},${b}`), x: X(a), z: X(b) + 2, nx: 1, nz: 0, yaw: Math.PI / 2, on: `w1,${a},${j},${b}` }, { q: at.get(`w1,${a + 1},${j},${b}`), x: X(a + 1), z: X(b) + 2, nx: -1, nz: 0, yaw: -Math.PI / 2, on: `w1,${a + 1},${j},${b}` },
      ];
      for (let b = k; b < k + d; b++) for (let a = i; a < i + w; a++) for (const s of sides(a, b)) if (s.q && (s.q.v === 'door' || s.q.v === 'arch' || s.q.v === 'shop')) { const n = s.q.v === 'shop' ? 0.5 : 0.75, l = s.q.v === 'door' ? 0.95 : 1.8; busy.push([s.x + s.nx * n, s.z + s.nz * n, s.nx ? n : l, s.nx ? l : n]); if (s.q.v === 'door') busy.push([s.x + s.nx * 0.2 + (s.nx ? 0 : s.q.side === 1 ? -1.4 : 1.4), s.z + s.nz * 0.2 + (s.nx ? (s.q.side === 1 ? -1.4 : 1.4) : 0), 0.62, 0.62]); }
      for (let b = k; b < k + d; b++)
        for (let a = i; a < i + w; a++) {
          const fl = `f,${a},${j},${b}`;
          if (!at.has(fl)) continue;
          const th = themes[R.split > 0 && a >= R.split ? 1 : 0], steps = R.stair && a === R.sx && Math.abs(b - R.sz) <= 1;
          if (!steps) for (const s of sides(a, b)) {
            if (!s.q || s.q.v === 'door' || s.q.v === 'arch' || s.q.v === 'shop') continue;
            const solid = s.q.v === 'solid';
            for (const o of r() < 0.5 ? [-0.98, 0.98] : [0.98, -0.98]) {
              if (r() > 0.74) continue;
              for (let n = 0; n < 4; n++) {
                const t = pick(r, solid ? TALL[th] : LOW[th]), [sw, sd] = SIZE2[t];
                if ((t === 'hearth' && (hearth || !solid)) || (t === 'range' && range)) continue;
                const v = 0.2 + sd / 2, x = s.x + s.nx * v + (s.nx ? 0 : o), z = s.z + s.nz * v + (s.nx ? o : 0), hx = s.nx ? sd / 2 : sw / 2, hz = s.nx ? sw / 2 : sd / 2;
                if (!open(x, z, hx, hz)) continue;
                busy.push([x, z, hx, hz]);
                if (t === 'hearth') hearth = true;
                if (t === 'range') range = true;
                this.put2(t, x, y, z, s.yaw, t === 'settle' || t === 'pot' ? fab : t === 'hearth' ? 0xb9694f : oak, fl);
                if (solid && (t === 'bed' || t === 'settle' || t === 'desk' || t === 'sacks' || t === 'workbench' || t === 'counter') && r() < 0.75) {
                  const h = t === 'counter' || t === 'sacks' ? 'ledge' : t === 'workbench' ? 'ledge' : pick(r, ['picture', 'picture', 'helm']);
                  this.put2(h, s.x + s.nx * 0.15 + (s.nx ? 0 : o), y + (h === 'picture' || h === 'helm' ? 0.18 : 0), s.z + s.nz * 0.15 + (s.nx ? o : 0), s.yaw, fab, s.on);
                }
                break;
              }
            }
            // a wall left bare gets something hung on it
            if (solid && r() < 0.5) { const x = s.x + s.nx * 0.35, z = s.z + s.nz * 0.35; if (open(x, z, s.nx ? 0.18 : 0.6, s.nx ? 0.6 : 0.18)) this.put2(th === 'store' || th === 'shed' || th === 'barn' ? 'pegs' : pick(r, ['picture', 'pegs', 'helm']), s.x + s.nx * 0.15, y, s.z + s.nz * 0.15, s.yaw, fab, s.on); }
          }
          // the middle of the floor
          const x = X(a) + 2, z = X(b) + 2;
          if (!steps && th !== 'store' && th !== 'shed' && th !== 'barn') {
            if (r() < 0.62) this.put2('rug', x, y, z, r() < 0.5 ? 0 : Math.PI / 2, fab, fl);
            if (r() < 0.5 && open(x, z, 0.95, 0.95)) {
              busy.push([x, z, 0.62, 0.62]);
              this.put2('round', x, y, z, r() * 6, oak, fl);
              const q = r() * 6.28;
              for (const e of [0, 2.2, 4.1]) if (r() < 0.8) this.put2(r() < 0.6 ? 'stool' : 'chair', x + Math.sin(q + e) * 0.92, y, z + Math.cos(q + e) * 0.92, q + e + Math.PI, oak, fl);
            } else if (r() < 0.3) this.put2('books', x + (r() - 0.5), y, z + (r() - 0.5), r() * 6, 0xffffff, fl);
          }
          const over = `f,${a},${j + 1},${b}`;
          if (!steps && at.has(over) && r() < 0.42) this.put2('pendant', x, y, z, 0, 0xffffff, over);
        }
    }
    // chimneys on the pitched roofs, near one end of the ridge
    for (const R of this.rooms) {
      const last = !this.rooms.some((q) => q.i === R.i && q.k === R.k && q.j === R.j + 1), along = R.w <= R.d ? 0 : 1, span = along ? R.d : R.w, len = along ? R.w : R.d, half = Math.floor(span / 2), J = R.j + 1;
      if (!last || span < 2 || ['ruin', 'souk', 'city', 'court', 'star', 'fair'].includes(R.kind)) continue;
      const e = r() < 0.5 ? 0 : len - 1, s = half - 1, i = along ? R.i + e : R.i + s, k = along ? R.k + s : R.k + e, on = `r,${i},${J + s},${k}`;
      if (!at.has(on) || at.get(on)!.kind !== 'ramp') continue;
      const u = X2(along ? k : i) + G - 1.15, v = X2(along ? i : k) + 2, y = (J + s) * H + ((G - 1.15) / G) * H, x = along ? v : u, z = along ? u : v;
      this.put2('chimney', x, y + 0.55, z, along ? Math.PI / 2 : 0, pick(r, [0xb9694f, 0xa85c49, 0xd9cdb8]), on);
      if (r() < 0.7) this.smokes.push({ x, y: y + 2.5, z, yaw: 0 });
    }
  }
  private put2(t: string, x: number, y: number, z: number, yaw: number, tint: number, on?: string) {
    this.props.push({ t, x, y, z, yaw, s: 1, tint, on });
  }

  /** shops, workbenches, fires to sit by, casks of tonic, strongboxes and where their captains stand, and what can be picked and eaten */
  readonly forage: { x: number; y: number; z: number; k: 'apple' | 'cap' | 'coco' }[] = [];
  readonly holds: { poi: number; box: Spot; at: Spot[] }[] = [];
  private services() {
    const r = this.r2, hit = (x: number, z: number, R: number) => this.props.some((p) => Math.abs(p.x - x) < R + 2.2 && Math.abs(p.z - z) < R + 2.2 && p.t !== 'bloom' && p.t !== 'street' && p.t !== 'paving' && p.t !== 'crossing');
    const free = (p: Poi, a: number, b: number, R: number): [number, number] | null => {
      for (let t = 0; t < 160; t++) { const an = r() * 6.28, q = lerp(a, b, r()), x = p.x + Math.cos(an) * q, z = p.z + Math.sin(an) * q; if ((p.kind === 'city' || p.kind === 'keep' ? this.roomy(x, z) : this.cellFree(x, z, 0)) && this.heightAt(x, z) > 0.5 && this.slopeAt(x, z) < 0.25 && !hit(x, z, R)) return [x, z]; }
      return null;
    };
    const set = (t: string, at: [number, number] | null, p: Poi) => at && this.put2(t, at[0], this.heightAt(at[0], at[1]), at[1], Math.round(Math.atan2(p.x - at[0], p.z - at[1]) / (Math.PI / 2)) * (Math.PI / 2), 0xffffff);
    POIS.forEach((p, n) => {
      const big = p.r > 54;
      for (let q = 0; q < (big ? 2 : 1); q++) set('vendor', free(p, 8, p.r * 0.8, 1), p);
      set('anvil', free(p, 8, p.r * 0.85, 1.4), p);
      for (let q = 0; q < 2; q++) set('campfire', free(p, 8, p.r, 0.8), p);
      for (let q = 0; q < 3; q++) set('tonics', free(p, 5, p.r, 0.5), p);
      if (['keep', 'city', 'souk', 'frost'].includes(p.kind)) {
        const b = free(p, 6, 17, 1.2) ?? free(p, 6, 40, 1.2);
        if (!b) return;
        const at: Spot[] = [];
        for (let t = 0; t < 400 && at.length < 3; t++) { const a = r() * 6.28, q = 2.5 + r() * 9, x = b[0] + Math.cos(a) * q, z = b[1] + Math.sin(a) * q; if ((p.kind === 'city' || p.kind === 'keep' ? this.roomy(x, z) : this.cellFree(x, z, 0)) && !hit(x, z, 0) && this.slopeAt(x, z) < 0.3) at.push({ x, y: this.heightAt(x, z), z, yaw: a }); }
        this.holds.push({ poi: n, box: { x: b[0], y: this.heightAt(b[0], b[1]), z: b[1], yaw: r() * 6.28 }, at });
      }
    });
    for (const p of this.props) {
      if (this.forage.length > 190) break;
      if ((p.t !== 'oak' && p.t !== 'palm' && p.t !== 'pine' && p.t !== 'mangrove') || r() > (p.t === 'oak' ? 0.16 : p.t === 'palm' ? 0.6 : 0.1)) continue;
      for (let n = 0; n < 1 + r() * 2.4; n++) { const a = r() * 6.28, q = 1.1 + r() * 1.6, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q; if (this.heightAt(x, z) > 0.3 && this.slopeAt(x, z) < 0.5) this.forage.push({ x, y: this.heightAt(x, z), z, k: p.t === 'oak' ? 'apple' : p.t === 'palm' ? 'coco' : 'cap' }); }
    }
  }
  /** (inside a place whose whole ground is spoken for) is there no building in this cell */
  private roomy(x: number, z: number) {
    const i = Math.floor((x + HALF) / G), k = Math.floor((z + HALF) / G);
    return !this.rooms.some((q) => i >= q.i - 1 && i <= q.i + q.w && k >= q.k - 1 && k <= q.k + q.d) && !this.pieces.some((q) => q.i === i && q.k === k);
  }

  // ------------------------------------------------------------------------------- lanes, gardens and fields
  private lanes() {
    const r = this.r2, taken = new Map<string, number[][]>(), key = (x: number, z: number) => `${Math.floor(x / 12)},${Math.floor(z / 12)}`;
    for (const p of this.props) { const q = key(p.x, p.z); (taken.get(q) ?? taken.set(q, []).get(q)!).push([p.x, p.z, p.t === 'oak' || p.t === 'pine' ? 1 : p.t === 'rock' ? p.s : 0.9]); }
    const free = (x: number, z: number, R: number) => {
      for (const s of [...this.chests, ...this.loot]) if (Math.abs(s.x - x) < R + 1 && Math.abs(s.z - z) < R + 1) return false;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of taken.get(key(x + a * 12, z + b * 12)) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < R + q[2]) return false;
      return true;
    };
    const add = (t: string, x: number, z: number, yaw: number, tint = 0xffffff, R = 0.8, y?: number) => { const q = key(x, z); (taken.get(q) ?? taken.set(q, []).get(q)!).push([x, z, R]); this.put2(t, x, y ?? this.heightAt(x, z), z, yaw, tint); };
    const road = (x: number, z: number) => this.splatAt(x, z, 0) > 0.5;
    // the square, dressed for a fair
    const C = POIS[1];
    for (const [x, z, a] of [[0, -6, 0], [0, 6, 0], [-6, 0, Math.PI / 2], [6, 0, Math.PI / 2]]) this.put2('bunting', C.x + x, this.heightAt(C.x + x, C.z + z), C.z + z, a, 0xffffff);
    for (const p of POIS) {
      const town = p.kind === 'town' || p.kind === 'harbour', grow = p.kind === 'farm' || p.kind === 'village' || p.kind === 'light' || p.kind === 'lodge';
      const OWN: Record<string, string[]> = { frost: ['sled', 'snowman', 'skis', 'logs', 'icicle', 'barrel', 'crate'], souk: ['urns', 'carpets', 'shade', 'urns', 'sacks', 'stall', 'cart', 'cactus'], city: ['auto', 'hydrant', 'bench', 'tub'], fair: ['stall', 'balloons', 'bench', 'stall', 'tub', 'board', 'balloons'], court: ['stonelamp', 'stonelamp', 'bench', 'bloom', 'tub'], marsh: ['toadstool', 'boat', 'crate', 'barrel', 'net'], keep: ['cannon', 'pavilion', 'dummy', 'barrel', 'crate', 'sacks'], star: ['shard', 'shard', 'crate'] };
      const bits = OWN[p.kind] ? OWN[p.kind] : town ? ['bench', 'tub', 'tub', 'board', 'crate', 'barrel', 'bench', 'tub', 'casks'] : p.kind === 'works' || p.kind === 'yard' ? ['barrow', 'casks', 'crate', 'barrel', 'sacks'] : p.kind === 'ruin' ? ['bloom', 'bloom', 'dry'] : ['barrow', 'hive', 'churns', 'tub', 'bench', 'washing', 'scarecrow', 'sacks', 'hive'];
      for (let n = 0, t = 0; n < (town ? 46 : 26) && t < 900; t++) {
        const a = r() * 6.28, q = 8 + r() * p.r * 0.95, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, k = pick(r, bits), R = k === 'washing' || k === 'shade' || k === 'pavilion' ? 2.9 : k === 'auto' ? 2 : 1;
        if (!this.cellFree(x, z, 0) || this.slopeAt(x, z) > 0.22 || this.heightAt(x, z) < (p.kind === 'marsh' ? 0.3 : 1.8) || !free(x, z, R) || (!town && road(x, z))) continue;
        add(k, x, z, (Math.floor(r() * 4) * Math.PI) / 2, pick(r, k === 'auto' || k === 'pavilion' || k === 'shade' || k === 'toadstool' ? [0xd9573f, 0xe6b23e, 0x2f8f8a, 0x4f6a9c] : k === 'shard' ? [0xb48aff, 0x8a7aff] : [0xb98653, 0xa9744a, 0x8fb0a8, 0xc9705a]), R);
        n++;
      }
      if (grow || town || p.kind === 'keep') for (let t = 0; t < 60; t++) { const a = r() * 6.28, x = p.x + Math.cos(a) * p.r * (0.25 + r() * 0.5), z = p.z + Math.sin(a) * p.r * (0.25 + r() * 0.5); if (!this.cellFree(x, z, 0) || !free(x, z, 1.6) || this.slopeAt(x, z) > 0.15 || road(x, z)) continue; add('well', x, z, 0, 0xffffff, 1.6); break; }
    }
    // where roads meet a place, a post says what's down them
    for (const l of this.roads) for (const e of [Math.floor(l.length * 0.2), Math.floor(l.length * 0.8)]) { const a = l[e], b = l[e + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = a.x - ((b.z - a.z) / L) * 4.2, z = a.z + ((b.x - a.x) / L) * 4.2; if (this.cellFree(x, z, 0) && free(x, z, 0.6)) add('signpost', x, z, r() * 6.28, 0xffffff, 0.6); }
    // dry-stone walls, hedges and fences along the roads, with gaps to go through
    const line = (t: string, pts: { x: number; z: number }[], tint: number) => {
      let last: { x: number; z: number } | null = null, n = 0;
      for (const p of pts) {
        if (!last) { last = p; continue; }
        const L = Math.hypot(p.x - last.x, p.z - last.z);
        if (L < 1.97) continue;
        const x = (p.x + last.x) / 2, z = (p.z + last.z) / 2, ha = this.heightAt(last.x, last.z), hb = this.heightAt(p.x, p.z);
        if (++n % 11 > 1 && this.cellFree(x, z, 0) && !road(x, z) && free(x, z, 0.5) && Math.min(ha, hb) > 2 && Math.abs(ha - hb) < 0.9 && this.splatAt(x, z, 3) < 0.5) this.put2(t, x, (ha + hb) / 2 - 0.04, z, Math.atan2(-(p.z - last.z), p.x - last.x), tint);
        last = p;
      }
    };
    for (const l of this.roads)
      for (const s of [-1, 1])
        for (let q = 4; q < l.length - 12; ) {
          const n = 8 + Math.floor(r() * 16), t = pick(r, ['dry', 'dry', 'hedge', 'picket']);
          if (r() < 0.42) {
            const off = s * (5 + r() * 1.5), pts: { x: number; z: number }[] = [];
            for (let e = q; e < Math.min(l.length - 2, q + n); e++) { const a = l[e], b = l[e + 1], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; for (let f = 0; f < 6; f++) pts.push({ x: lerp(a.x, b.x, f / 6) - ((b.z - a.z) / L) * off, z: lerp(a.z, b.z, f / 6) + ((b.x - a.x) / L) * off }); }
            line(t, pts, pick(r, [0xf3ead8, 0xc99a66, 0x9c6b45]));
          }
          q += n + 3;
        }
    // gardens: a fence round the back of a house here and there, and what grows in it
    for (const R of this.rooms) {
      if (R.f || r() > 0.6 || R.kind === 'town' || R.kind === 'works' || R.kind === 'yard' || R.kind === 'ruin' || ['souk', 'city', 'fair', 'court', 'marsh', 'keep', 'star', 'frost'].includes(R.kind)) continue;
      const s = r() < 0.5 ? 1 : -1, x0 = X2(R.i), x1 = X2(R.i + R.w), z0 = s > 0 ? X2(R.k + R.d) : X2(R.k), z1 = z0 + s * (6 + Math.floor(r() * 3) * 2), t = r() < 0.6 ? 'picket' : r() < 0.5 ? 'hedge' : 'dry', tint = pick(r, [0xf3ead8, 0xf3ead8, 0xc99a66]);
      const run = (ax: number, az: number, bx: number, bz: number) => { const n = Math.round(Math.hypot(bx - ax, bz - az) * 2), l: { x: number; z: number }[] = []; for (let q = 0; q <= n; q++) l.push({ x: lerp(ax, bx, q / n), z: lerp(az, bz, q / n) }); line(t, l, tint); };
      run(x0, z0 + s * 0.4, x0, z1); run(x0, z1, x1, z1); run(x1, z1, x1, z0 + s * 0.4);
      for (let n = 0; n < 7; n++) { const x = lerp(x0 + 1, x1 - 1, r()), z = lerp(z0 + s * 1.2, z1 - s, r()); if (this.cellFree(x, z, 0) && free(x, z, 0.4)) add('bloom', x, z, r() * 6, pick(r, [0xe8604a, 0xf2c14e, 0xf6d3dc, 0xb070c8]), 0.7); }
    }
    // wildflowers, in drifts
    for (let n = 0, t = 0; n < 130 && t < 1500; t++) {
      const x = (r() - 0.5) * 900, z = (r() - 0.5) * 900, c = pick(r, [0xe8503a, 0xf6f0e0, 0xf2c14e, 0xb888e0, 0x7fa8e8, 0xf4a8c0]);
      if (this.woodland(x, z) > 0.4 || this.heightAt(x, z) < 3.4 || Object.values(this.lands(x, z)).some((v) => v > 0.25)) continue;
      n++;
      for (let q = 0; q < 9; q++) { const a = r() * 6.28, l = r() * 9, u = x + Math.cos(a) * l, v = z + Math.sin(a) * l; if (this.cellFree(u, v, 0) && !road(u, v) && this.slopeAt(u, v) < 0.4 && this.splatAt(u, v, 3) < 0.3 && this.heightAt(u, v) > 3) this.put2('bloom', u, this.heightAt(u, v), v, r() * 6.28, r() < 0.85 ? c : 0xf6f0e0); }
    }
  }
}
const X2 = (a: number) => a * G - HALF;
type Build = (n: number, w: [number, number], d: [number, number], fl: [number, number], opt?: { shop?: boolean; flat?: boolean; open?: boolean; face?: number; gap?: number; rmin?: number }) => void;
/** which places are laid out by a method of their own */
const NEW = { frost: 'frost', souk: 'souk', city: 'city', fair: 'fair', court: 'court', marsh: 'marsh', keep: 'keep', star: 'star' } as const;
