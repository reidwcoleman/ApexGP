import { PADS } from '../sim/arena.ts';

/**
 * The boost pads' shape, as one height: the plate is drawn from it (arena.ts) and whatever crosses a pad is
 * drawn riding on it (car.ts, ball.ts), so nothing is ever seen passing through one. In the game's own physics, as
 * in the real game's, a pad isn't there to be hit: recorded matches replayed without them come out exactly right, and a solid
 * one would throw off every kickoff. So each is low, its edges ramps, and the climb is in the drawing only.
 */
const TAU = Math.PI * 2;
export const BLUNT = 0.25;
export const PAD = [
  { tip: 106, waist: 66, h: 9, drop: 1.5, ramp: 17, core: 41, lip: 7, drum: 3, rise: 2.5 },
  { tip: 170, waist: 108, h: 14, drop: 2.5, ramp: 27, core: 66, lip: 11, drum: 4.5, rise: 5 },
] as const;
export type PadDim = (typeof PAD)[number];

/** the angle from the nearest corner (corners at a quarter turn and every third of one from there) */
const off = (a: number): number => {
  const t = TAU / 3;
  return Math.abs(((((a - TAU / 4 + t / 2) % t) + t) % t) - t / 2);
};
/** how far out the top of the plate goes that way: three blunt corners, the sides between them drawn in */
export function padEdge(d: PadDim, a: number): number {
  const o = off(a);
  return o < BLUNT ? (d.tip * Math.cos(BLUNT)) / Math.cos(o) : d.waist + (d.tip - d.waist) * Math.pow((TAU / 6 - o) / (TAU / 6 - BLUNT), 2.3);
}
const ss = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** how high the pad stands at an angle and a distance from its middle */
export function padZ(d: PadDim, a: number, r: number): number {
  const e = padEdge(d, a);
  const top = (q: number) => d.h - d.drop * Math.min(1, Math.max(0, (q - d.core) / (e - d.core))) + d.rise * ss(0.45, 1, q / e) * ss(0.5, 0.2, off(a));
  if (r > e) return Math.max(0, top(e) * (1 - (r - e) / d.ramp));
  return top(r) + d.drum * Math.min(1, Math.max(0, (d.core - r) / d.lip));
}
/** the pad within reach of a point (null for nearly everywhere) */
export function nearPad(x: number, y: number, reach: number): (typeof PADS)[number] | null {
  for (const p of PADS) {
    const d = PAD[p.big ? 1 : 0], R = d.tip + d.ramp + reach;
    if (Math.abs(x - p.x) < R && Math.abs(y - p.y) < R) return p;
  }
  return null;
}
/** how high a pad stands at a point of the pitch (0: that's off it) */
export function padHeight(x: number, y: number, p = nearPad(x, y, 0)): number {
  if (!p) return 0;
  const d = PAD[p.big ? 1 : 0], dx = x - p.x, dy = y - p.y, R = d.tip + d.ramp, r2 = dx * dx + dy * dy;
  if (r2 > R * R) return 0;
  const s = p.y < 0 ? -1 : 1;
  return padZ(d, Math.atan2(dy * s, dx * s), Math.sqrt(r2));
}
/** how far a ball there has to be raised to sit on the pad under it, not in it */
export function ballOver(x: number, y: number, z: number, R: number): number {
  const p = z > R + 30 ? null : nearPad(x, y, 64);
  if (!p) return 0;
  let up = padHeight(x, y, p) + R - z;
  for (let i = 0; i < 120; i++) {
    const r = 13 * (1 + Math.floor(i / 24)), a = (i / 24) * TAU;
    up = Math.max(up, padHeight(x + Math.cos(a) * r, y + Math.sin(a) * r, p) + Math.sqrt(R * R - r * r) - z);
  }
  return Math.max(0, up);
}
