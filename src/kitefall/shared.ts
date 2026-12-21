/** Kitefall: numbers and small maths every part shares. */
export const SIZE = 1792; // the map's side, metres
/** the island was drawn at 1,280 m; everything laid out on that drawing is moved outward by this much */
export const K = SIZE / 1280;
export const HALF = SIZE / 2;
export const G = 4; // a build cell's side
export const H = 3.2; // a storey
export const CELLS = SIZE / G;

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export type Rng = () => number;
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ih = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x: number, y: number, s = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = ih(xi, yi, s), b = ih(xi + 1, yi, s), c = ih(xi, yi + 1, s), d = ih(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x: number, y: number, o = 4, s = 0): number {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < o; i++) {
    v += a * noise(x, y, s + i * 17);
    n += a;
    a *= 0.5;
    x = x * 2.03 + 11.3;
    y = y * 2.03 + 7.7;
  }
  return v / n;
}
export function ridge(x: number, y: number, o = 4, s = 0): number {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < o; i++) {
    const k = 1 - Math.abs(noise(x, y, s + i * 13) * 2 - 1);
    v += a * k * k;
    n += a;
    a *= 0.5;
    x *= 2.1;
    y *= 2.1;
  }
  return v / n;
}
export const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];

/** texture layers, in tools/kitefall/paint_tex.py's order, with the metres one tile covers */
export const LAYER = { grass: 0, rock: 1, sand: 2, dirt: 3, cobble: 4, leaves: 5, plaster: 6, planks: 7, wood: 8, brick: 9, stone: 10, tiles: 11, slate: 12, thatch: 13, ribs: 14, plate: 15, cloth: 16, bark: 17, strata: 18, plain: 19 } as const;
export const TILE = [3, 5, 4, 3, 2.6, 3, 3, 1.9, 1.4, 1.9, 2.4, 2.6, 2.8, 1.8, 1.8, 1.6, 1.2, 1.4, 7, 1];
export type LayerName = keyof typeof LAYER;
