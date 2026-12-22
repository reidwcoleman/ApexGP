import { G, H, HALF, pick, type Rng } from './shared.ts';
import { kit } from './kit.ts';
import { REALM } from './realmkit.ts';
import type { Geo } from './geo.ts';
import type { PropDef } from './propkit.ts';
import type { Island, Poi, PropSpec, Style } from './island.ts';

/**
 * The realms: what stands in each of the great places and where. The things themselves are modelled in Blender
 * (tools/kitefall/blender/realms.py), with what stops a body written beside them (realmkit.ts). They can't be knocked down.
 */
const TURNS: Record<string, { axis: 'x' | 'y' | 'z'; v: number }> = {
  gearA: { axis: 'z', v: 0.35 }, gearB: { axis: 'z', v: -0.55 }, gearC: { axis: 'z', v: 0.16 }, holo: { axis: 'y', v: 0.35 }, riftspin: { axis: 'z', v: -0.6 }, pyracap: { axis: 'y', v: 0.3 },
  wheelspin: { axis: 'z', v: 0.09 }, orbring: { axis: 'y', v: 0.9 }, millsail: { axis: 'z', v: 0.5 },
};
export const REALM_PROPS: Record<string, PropDef> = Object.fromEntries(Object.entries(REALM).map(([n, { r, col }]) => [n, {
  // (what turns is drawn by itself, below: all that's planted is where it goes)
  make: (g: Geo, lod: number) => void (TURNS[n] ? g.box(-0.01, 0, -0.01, 0.01, 0.01, 0.01, { l: 'plain', c: 0 }) : kit(g, n, lod)), col, hp: 1e9, mat: null, give: 0, far: Math.max(r[0], r[2]) > 14 ? 2600 : 700, r: Math.hypot(r[0], Math.max(r[2], -r[1])),
}]));
export const REALM_SPIN = Object.fromEntries(Object.entries(TURNS).map(([n, t]) => [n, { make: (g: Geo) => void kit(g, n, 0), y: 0, z: 0, ...t }]));

/** a column of wind that carries a body up: from y0, out at the top at y1 */
export interface Lift { x: number; z: number; r: number; y0: number; y1: number }
export interface Fall { x: number; z: number; yaw: number; w: number; y0: number; y1: number }
export interface Pool { x: number; z: number; r: number; y: number }

type P3 = { x: number; y: number; z: number };
const Q = Math.PI / 2;
export function raise(I: Island, p: Poi, st: Style, r: Rng) {
  /** one of the great things, on ground levelled for it */
  const put = (t: string, dx: number, dz: number, turn = 0, s = 1, tint = 0xffffff, reach = REALM[t].r[0]): P3 => {
    const n = Math.max(1, Math.round((reach * s * 2) / G)), at = I.claimAt(p.x + dx, p.z + dz, n, n), q = { x: p.x + dx, y: at.j * H - 0.06, z: p.z + dz };
    I.props.push({ t, x: q.x, y: q.y, z: q.z, yaw: turn * Q, s, tint });
    return q;
  };
  /** the same, only where there's room for it */
  const fit = (t: string, a: number, d: number, s = 1, tint = 0xffffff, turn?: number, reach = REALM[t].r[0]): P3 | null => {
    for (let k = 0; k < 14; k++) {
      const an = a + (k ? (r() - 0.5) * 0.9 : 0), q = d * (k ? 0.85 + r() * 0.4 : 1), x = Math.cos(an) * q, z = Math.sin(an) * q, n = Math.max(1, Math.ceil((reach * s * 2) / G));
      if (track.some(([a, b]) => Math.hypot(a - x, b - z) < REALM[t].r[0] * s + 2.2)) continue;
      if (I.lifts.some((l) => Math.hypot(l.x - p.x - x, l.z - p.z - z) < Math.max(reach * 1.2, REALM[t].r[0]) * s + l.r + 0.6)) continue;
      if (I.fits(Math.round((p.x + x + HALF) / G - n / 2), Math.round((p.z + z + HALF) / G - n / 2), n, n, 0)) return put(t, x, z, turn ?? (Math.round(-an / Q) + 2) % 4, s, tint, reach);
    }
    return null;
  };
  /** the switchback's own ground: nothing is stood under its track (the curve in ways.ts) */
  const track = p.kind === 'fair' ? Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * Math.PI * 2, q = 1 + 0.12 * Math.sin(a * 3); return [Math.cos(a) * 56 * q, Math.sin(a) * 44 * q]; }) : [];
  const on = (t: string, x: number, y: number, z: number, yaw = 0, s = 1, tint = 0xffffff) => void I.props.push({ t, x, y, z, yaw, s, tint } as PropSpec);
  const lift = (x: number, z: number, y0: number, y1: number, rr = 1.9) => void I.lifts.push({ x, z, r: rr, y0, y1 });
  const chest = (x: number, y: number, z: number, yaw = 0) => I.spot(I.chests, x, y + 0.02, z, yaw), loot = (x: number, y: number, z: number) => I.spot(I.loot, x, y + 0.02, z, 0);
  const round = (n: number, f: (a: number, i: number) => void, a0 = 0) => { for (let i = 0; i < n; i++) f(a0 + (i / n) * Math.PI * 2, i); };
  /** what's in a round room: things set about its wall, clear of its doors, and something worth coming in for */
  const stock = (q: P3 | null, y: number, R: number, things: string[], best = 0.5) => {
    if (!q) return;
    const c = r();
    things.forEach((t, i) => { const a = Math.PI / 4 + (i % 4) * Q + (i > 3 ? 0.35 : 0); on(t, q.x + Math.cos(a) * R, q.y + y, q.z + Math.sin(a) * R, (i % 2 ? 0 : 1) * Q * (Math.cos(a) > 0 ? -1 : 1) + (i % 2 && Math.sin(a) > 0 ? Math.PI : 0), 1, pick(r, [0xb98653, 0xa9744a, 0x8a5a3c, 0xc9705a])); });
    if (c < best) chest(q.x, q.y + y, q.z, 0); else loot(q.x, q.y + y, q.z);
  };
  /** a bridge of planks hung between two points, sagging a little */
  const bridge = (a: P3, b: P3, w = 2.4, sag = 1.6) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 0.8), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    for (let i = 0; i <= n; i++) { const u = i / n, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, y = a.y + (b.y - a.y) * u - sag * 4 * u * (1 - u); on('plankb', x, y, z, yaw, w / 2.4); I.blocks.push([x, y - 0.3, z, Math.abs(Math.cos(yaw)) * w * 0.5 + Math.abs(Math.sin(yaw)) * 0.5, 0.3, Math.abs(Math.sin(yaw)) * w * 0.5 + Math.abs(Math.cos(yaw)) * 0.5]); }
  };
  const X = p.x, Z = p.z;
  switch (p.kind) {
    case 'cog': {
      const c = put('clocktw', 0, 0, 0, 1, 0xffffff, 14);
      lift(X, Z, c.y, c.y + 63, 2.1);
      for (const [t, x, y, z, turn] of [['gearA', 0, 30, 10.4, 0], ['gearB', 8.2, 36.5, 10.2, 0], ['gearA', 0, 31, -10.4, 0], ['gearB', 10.6, 27, 0, 1], ['gearA', -10.6, 33, 0, 1], ['gearB', -7.9, 24, 10.6, 0]] as [string, number, number, number, number][]) on(t, X + x, c.y + y, Z + z, turn * Q);
      for (const y of [9.6, 20, 44, 60]) { const a = r() * 6; chest(X + Math.cos(a) * 6.4, c.y + y, Z + Math.sin(a) * 6.4); loot(X - Math.cos(a) * 6.4, c.y + y, Z - Math.sin(a) * 6.4); }
      round(6, (a, i) => stock(fit(['drum1', 'drum2', 'drum3'][i % 3], a, 37), 0.12, 3.1, ['workbench', 'shelv2', 'crates', 'motor'], 0.6), 0.4);
      round(9, (a, i) => { const t = ['drum2', 'drum1', 'drum3', 'drum1'][i % 4], q = fit(t, a, 62); stock(q, 0.12, 3.0, ['shelv2', 'workbench', 'till', 'tyres'], 0.4); if (q && t !== 'drum1') { lift(q.x, q.z, q.y, q.y + (t === 'drum3' ? 14 : 6.4), 1.5); loot(q.x + 3.2, q.y + (t === 'drum3' ? 12.7 : 4.32), q.z); } }, 0.1);
      // great wheels half sunk in the ground, still turning
      round(5, (a) => { const x = Math.cos(a) * 82, z = Math.sin(a) * 82; on('gearC', X + x, I.heightAt(X + x, Z + z) + 1.5, Z + z, (Math.round(a / Q) % 2) * Q); }, 0.9);
      break;
    }
    case 'star': {
      // five pieces of the island that went up when the star came down
      const g = I.heightAt(X, Z), up = (h: number) => Math.round((g + h) / H) * H - 0.06, isles: [string, number, number, number, number][] = [['isleC', -46, 36, 26, 9.4], ['isleB', 48, 34, 33, 16], ['isleB', 34, -50, 38, 16], ['isleA', 0, 0, 45, 25], ['isleC', -44, -42, 54, 9.4]], at: P3[] = [];
      for (const [t, x, z, h] of isles) { const q = { x: X + x, y: up(h), z: Z + z }; at.push(q); on(t, q.x, q.y, q.z); }
      const edge = (a: number, b: number): [P3, P3] => { const A = at[a], B = at[b], L = Math.hypot(B.x - A.x, B.z - A.z), ra = isles[a][4] * 0.92, rb = isles[b][4] * 0.92; return [{ x: A.x + ((B.x - A.x) / L) * ra, y: A.y, z: A.z + ((B.z - A.z) / L) * ra }, { x: B.x - ((B.x - A.x) / L) * rb, y: B.y, z: B.z - ((B.z - A.z) / L) * rb }]; };
      for (const [a, b] of [[0, 3], [1, 3], [2, 3], [4, 3]]) bridge(...edge(a, b));
      const low = (x: number, z: number, y1: number) => lift(x, z, I.heightAt(x, z), y1, 2.4);
      low(at[0].x - 12.6, at[0].z + 1, at[0].y + 4); low(at[1].x + 20.4, at[1].z + 1, at[1].y + 4); low(at[2].x + 20.4, at[2].z - 1, at[2].y + 4);
      const A = at[3];
      on('rift', A.x, A.y + 0.6, A.z); on('riftspin', A.x, A.y + 10.6, A.z); chest(A.x, A.y + 2, A.z + 1); I.falls.push({ x: A.x + 25.5, z: A.z + 4, yaw: Q, w: 5, y0: g - 6, y1: A.y - 0.3 }, { x: at[1].x + 4, z: at[1].z + 17, yaw: 0, w: 3.4, y0: g - 2, y1: at[1].y - 0.3 }, { x: at[2].x - 3, z: at[2].z - 17, yaw: Math.PI, w: 3.4, y0: g - 2, y1: at[2].y - 0.3 });
      round(8, (a, i) => { on('column', A.x + Math.cos(a) * 17, A.y, A.z + Math.sin(a) * 17, 0, i % 3 ? 1 : 0.62); }, 0.2);
      for (const [q, R, n] of [[at[3], 20, 9], [at[1], 11, 5], [at[2], 11, 5], [at[0], 6, 2], [at[4], 6, 2]] as [P3, number, number][]) round(n, (a, i) => { const d = R * (0.6 + r() * 0.4), x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; i % 3 === 0 ? on('shard', x, q.y, z, r() * 6, 0.8 + r() * 0.6, pick(r, [0xb48aff, 0x7ae8ff])) : on(i % 3 === 1 ? 'cherry' : 'birch', x, q.y - 0.1, z, r() * 6, 0.7 + r() * 0.4, pick(r, [0xc9a0ff, 0xb48aff, 0xf6a8f4])); }, r() * 6);
      for (const [n, q] of at.entries()) { chest(q.x + 4, q.y, q.z - 4, r() * 6); loot(q.x - 4, q.y, q.z + 3); if (n === 3) for (const [x, z] of [[14, -9], [-12, 11], [9, 15]]) loot(q.x + x, q.y, q.z + z); }
      // and somebody has already moved in
      for (const k of [1, 2]) { const q = at[k], i = Math.round((q.x + HALF) / G) - 2, kk = Math.round((q.z + HALF) / G) - 2; I.house({ i, k: kk, j: Math.round((q.y + 0.06) / H) }, 3, 3, k === 1 ? 2 : 1, st, {}); }
      I.floaty.push({ x: X, z: Z, r: 78, y: g + 100 });
      break;
    }
    case 'frost': {
      const c = put('icepal', 0, 0, 0, 1, 0xffffff, 19);
      lift(X, Z, c.y, c.y + 33, 2.2);
      for (const [y, R] of [[7, 8], [13, 10.6], [30, 5.4]]) for (const s of [-1, 1]) (s > 0 ? chest : loot)(X + R * 0.7 * s, c.y + y, Z + R * 0.7);
      stock(c, 0.1, 9, ['trunk', 'armour', 'wrack', 'bench'], 1);
      round(8, (a) => stock(fit('igloo', a, 44), 0.06, 2.6, ['trunk', 'sacks'], 0.55), 0.3);
      round(5, (a) => stock(fit('igloo', a, 72, 1.35), 0.08, 3.4, ['trunk', 'crates', 'casks'], 0.55), 0.1);
      for (const [x, z, t] of [[0, 34, 0], [34, 0, 1], [0, -36, 0]] as [number, number, number][]) put('icearch', x, z, t, 0.8, 0xffffff, 8);
      break;
    }
    case 'tree': {
      const c = put('elder', 0, 0, 0, 1, 0xffffff, 12);
      stock(c, 0.1, 5, ['trunk', 'bookc', 'workbench', 'casks'], 1);
      lift(X + 7.6, Z + 12.4, c.y, c.y + 18, 1.6); lift(X, Z - 12.2, c.y + 15, c.y + 32, 1.4); lift(X, Z + 10.9, c.y + 29, c.y + 46, 1.4);
      for (const [y, R, n] of [[15, 9.7, 4], [29, 8.2, 3], [43, 7, 2]] as [number, number, number][]) { round(n, (a, i) => { if (i % 2 === 0) on('pod', X + Math.cos(a) * (R + 0.4), c.y + y - 0.5, Z + Math.sin(a) * (R + 0.4), Math.round(-a / Q + 1) * Q, 0.82, pick(r, [0xe0893a, 0xd9573f, 0x4f9a6a])); else chest(X + Math.cos(a) * R, c.y + y, Z + Math.sin(a) * R); }, 0.79); loot(X + R, c.y + y, Z); loot(X - R, c.y + y, Z); }
      round(6, (a, i) => {
        const q = fit('elderS', a, 48, 1, 0xffffff, 0, 4.4);
        if (!q) return;
        const b = Math.atan2(q.z - Z, q.x - X);
        bridge({ x: X + Math.cos(b) * 12.2, y: c.y + 15, z: Z + Math.sin(b) * 12.2 }, { x: q.x - Math.cos(b) * 5.6, y: q.y + 11, z: q.z - Math.sin(b) * 5.6 }, 2, 1.4);
        (i % 2 ? chest : loot)(q.x + Math.cos(b) * 4.6, q.y + 11, q.z + Math.sin(b) * 4.6);
        i % 2 === 0 && lift(q.x + Math.cos(b + 1.6) * 7.6, q.z + Math.sin(b + 1.6) * 7.6, q.y, q.y + 14, 1.5);
      }, 0.5);
      round(9, (a) => { const q = fit('pod', a, 30 + r() * 38, 1.15, pick(r, [0xe0893a, 0xd9573f, 0x4f9a6a, 0xe6b23e])); if (q) loot(q.x, q.y + 0.62, q.z), r() < 0.6 && chest(q.x - 1.4, q.y + 0.62, q.z); }, 0.2);
      break;
    }
    case 'marsh': {
      const red = [0xe0412f, 0xe8612f, 0x8a4fd0, 0x2fa8b8, 0xe0478f];
      for (const [t, x, z, s, c] of [['shroomA', -6, -8, 1, 0], ['shroomA', 46, 34, 0.86, 2], ['shroomB', -48, 26, 1, 3], ['shroomB', 30, -44, 1.1, 1], ['shroomB', -44, -46, 0.9, 4], ['shroomB', 4, 58, 1, 2]] as [string, number, number, number, number][]) {
        const q = put(t, x, z, 0, s, red[c], t === 'shroomA' ? 5 : 4), R = (t === 'shroomA' ? 17.7 : 11.4) * s, top = (t === 'shroomA' ? 38.6 : 23) * s;
        lift(q.x + R + 2.4, q.z, q.y, q.y + top, 1.9); chest(q.x + 1, q.y + top - (t === 'shroomA' ? 0.36 : 0) * s, q.z);
      }
      round(9, (a) => fit('shroomC', a, 30 + r() * 48, 0.75 + r() * 0.5, pick(r, red), 0, 2), 0.3);
      round(6, (a) => stock(fit('shroomhut', a, 36, 1, pick(r, red), undefined, 5), 0.1, 2.5, ['trunk', 'shelf', 'pot'], 0.6), 0.6);
      round(8, (a) => stock(fit('shroomhut', a, 66, 1 + r() * 0.25, pick(r, red), undefined, 5), 0.1, 2.6, ['bed', 'trunk', 'pot'], 0.5), 0.2);
      for (let n = 0; n < 34; n++) { const a = r() * 6.28, d = 14 + r() * 78, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; if (I.cellFree(x, z, 0)) on('glowstalk', x, I.heightAt(x, z), z, r() * 6, 0.6 + r() * 1.0); }
      break;
    }
    case 'souk': {
      const c = put('pyra', 0, 0, 0, 1, 0xffffff, 34);
      lift(X, Z, c.y, c.y + 35, 2.1); on('pyracap', X, c.y + 39, Z);
      for (const s of [-1, 1]) for (const e of [-1, 1]) chest(X + s * 6.6, c.y, Z + e * 6.6, s * e > 0 ? 0.8 : -0.8);
      for (const s of [-1, 1]) chest(X + s * 5.4, c.y + 32, Z + 4), loot(X + s * 20, c.y + 16, Z + 12), loot(X + 12, c.y + 24, Z + s * 13);
      for (const [x, z] of [[-9, 50], [9, 50], [-9, -50], [9, -50]]) put('obelisk', x, z);
      round(11, (a) => stock(fit('ahut', a, 66, 1, pick(r, [0xe9c893, 0xf0d6a8, 0xe0a27c, 0xf2dfc0])), 0.1, 3.1, ['trunk', 'urns', 'sacks', 'divan'], 0.5), 0.28);
      round(7, (a) => fit('ahut', a, 90, 0.8, pick(r, [0xe9c893, 0xf0d6a8, 0xe0a27c])), 0.1);
      break;
    }
    case 'court': {
      const c = put('pagoda', 0, 0, 0, 1, 0xffffff, 15);
      lift(X, Z, c.y + 0.8, c.y + 46.5, 2.0);
      for (let t = 0, y = 0.8, h = 9; t < 9; t++) { (t % 2 ? chest : loot)(X + h - 1.6, c.y + y, Z - h + 1.6); y += 6 - t * 0.18; h -= 0.72; }
      for (const [x, z, s] of [[-40, 26, 1.15], [38, -34, 1], [44, 34, 0.9], [-34, -42, 1.05]]) { const q = put('blossom', x, z, 0, s, 0xffffff, 6); lift(q.x + 8.6 * s, q.z, q.y, q.y + 14.5 * s, 1.5); chest(q.x - 4.8 * s, q.y + 12 * s, q.z); }
      { const q = I.claimAt(X, Z + 40, 5, 4); on('pond', X, q.j * H - 0.06, Z + 40); on('redbridge', X, q.j * H - 0.06, Z + 40); }
      for (const [x, z, t] of [[0, 24, 0], [0, 58, 0], [0, 66, 0], [0, 74, 0], [-24, 0, 1], [24, 0, 1]] as [number, number, number][]) on('torii', X + x, I.heightAt(X + x, Z + z), Z + z, t * Q, 1.3);
      for (let q = 0; q < 14; q++) I.scatterProp(p, 'stonelamp', 18, 66, [0xffffff]);
      break;
    }
    case 'forge': {
      // the hill itself is the landmark (island.ts, rawHeight): a crater full of fire, and those who work it
      I.lava.push({ x: X, z: Z, r: 25, y: 59.5 });
      for (const a of [0.4, 2.3, 4.4]) { const L: P3[] = []; for (let d = 27; d < 128; d += 3) { const b = a + Math.sin(d * 0.06 + a) * 0.16; L.push({ x: X + Math.cos(b) * d, y: 0, z: Z + Math.sin(b) * d }); } I.flows.push(L); }
      round(5, (a) => { const x = X + Math.cos(a) * 33, z = Z + Math.sin(a) * 33; chest(x, 0, z, -a); }, 1.2);
      stock(fit('forge', 1.35, 116), 0.1, 6.6, ['anvil', 'workbench', 'crates', 'motor'], 1); stock(fit('forge', 3.4, 118, 0.8), 0.1, 5, ['workbench', 'crates'], 1);
      stock(fit('forge', 5.6, 114, 0.9), 0.1, 6, ['workbench', 'shelv2', 'crates'], 1);
      fit('anvilg', 2.9, 112, 1, 0xffffff, 0, 6);
      round(9, (a, i) => fit(i % 2 ? 'basaltB' : 'basaltA', a, 92 + (i % 3) * 16, 0.9 + r() * 0.5, 0xffffff, 0, i % 2 ? 4 : 6), 0.2);
      for (const a of [0.9, 3.0, 5.0]) { const x = X + Math.cos(a) * 62, z = Z + Math.sin(a) * 62, y = I.heightAt(x, z); lift(x, z, y, y + 44, 2.2); }
      break;
    }
    case 'levi': {
      const at = I.claimAt(X, Z, 7, 25), y = at.j * H - 0.06;
      on('levi', X, y, Z);
      for (const [x, h, z] of [[-5, 0.15, -30], [5, 0.15, 24], [-4, 0.15, 6], [0, 9, 32], [0, 13.8, -36], [4, 9, -33], [-5, 9, 12]]) chest(X + x, y + h, Z + z);
      for (const [x, h, z] of [[4, 0.15, -14], [-5, 0.15, 30], [5, 9, 6], [-5, 13.8, -40], [5, 13.8, -40], [0, 12.8, 34], [0, 9, -12]]) loot(X + x, y + h, Z + z);
      for (const [t, x, h, z] of [['casks', -6, 0.15, -22], ['crates', 6, 0.15, 30], ['crates', -6, 0.15, 14], ['casks', 5.5, 0.15, -28], ['sacks', -5, 0.15, 22], ['cannon', 8, 9, -8], ['cannon', -8, 9, -8], ['cannon', 8.2, 9, 14], ['cannon', -8.2, 9, 14]] as [string, number, number, number][]) on(t, X + x, y + h, Z + z, t === 'cannon' ? (x > 0 ? -Q : Q) : 0, 1, 0xb98653);
      for (const [z, h] of [[-20, 32.3], [7, 39.5], [26, 29.4]]) loot(X + 1.7, y + h, Z + z), lift(X - 3.1, Z + z, y + 9, y + h + 2.6, 1.3);
      for (const [x, z, t] of [[32, -26, 3], [34, 22, 3], [-34, 0, 1]] as [number, number, number][]) { const q = put('crane', x, z, t, 1, 0xffffff, 5); lift(q.x + 6, q.z + 6, q.y, q.y + 19, 1.5); loot(q.x + 3, q.y + 16.6, q.z); }
      break;
    }
    case 'fair': {
      const w = put('bigwheel', -8, -34, 0, 1, 0xffffff, 14); on('wheelspin', w.x, w.y + 32, w.z); chest(w.x, w.y + 0.5, w.z + 4.6);
      const s = put('sundae', 6, 26, 0, 1, 0xffffff, 10); lift(s.x + 13.4, s.z, s.y, s.y + 12, 1.7); chest(s.x - 8.6, s.y + 9, s.z); stock(s, 0.1, 5, ['till', 'dispc', 'fridge', 'dispc'], 1);
      const g = I.claimAt(X, Z, 3, 3).j * H - 0.06; on('carousel', X, g, Z); on('coaster', X, g, Z);
      const b = I.claimAt(X + 42, Z - 6, 5, 5); on('bigtop', X + 42, b.j * H - 0.06, Z - 6, Q); chest(X + 42, b.j * H, Z - 6);
      const h = I.claimAt(X - 40, Z + 14, 2, 2); on('helter', X - 40, h.j * H - 0.06, Z + 14);
      round(9, (a) => stock(fit('cupcake', a, 40, 1, pick(r, [0xff8fc0, 0x86e6cf, 0xffd95e, 0xb79bff])), 0.1, 2.5, ['dispc', 'till'], 0.5), 0.3);
      round(12, (a) => fit('lolly', a, 24 + r() * 50, 0.8 + r() * 0.5, pick(r, [0xff5a9a, 0x3fd0c0, 0xffb020, 0x9a6aff]), undefined, 1), 0.1);
      for (const [x, z] of [[-18, 6], [18, 4], [-20, 30], [24, -28]]) { const q = I.claimAt(X + x, Z + z, 1, 1); on('bouncer', X + x, q.j * H - 0.06, Z + z); }
      for (let q = 0; q < 10; q++) I.scatterProp(p, 'balloons', 12, 60, [0xffffff]);
      break;
    }
    case 'light': {
      const c = put('pharos', 6, -4, 0, 1, 0xffffff, 8); I.beams.push({ x: c.x, y: c.y + 57.4, z: c.z });
      chest(c.x + 6.6, c.y + 54, c.z); chest(c.x - 4.9, c.y + 0.1, c.z + 2.6); loot(c.x - 6.6, c.y + 54, c.z);
      break;
    }
    case 'colossus': {
      const c = put('colossus', 0, 0, 0, 1, 0xffffff, 18), W = (x: number, y: number, z: number) => [X + x, c.y + y, Z + z] as const;
      lift(X + 13.6, Z + 33.4, c.y, c.y + 18.5, 1.9); lift(X + 13.6, Z + 5.4, c.y + 15.4, c.y + 24, 1.3); lift(X + 14.6, Z, c.y + 21, c.y + 30, 1.3); lift(X, Z - 7.4, c.y, c.y + 42.4, 1.7);
      chest(...W(13.6, 15.6, 22)); chest(...W(0, 39.6, 4.4)); loot(...W(10.8, 27, 0)); loot(...W(-10.8, 27, 0)); loot(...W(-5.6, 5.6, 16)); loot(...W(5.6, 5.6, 16)); chest(...W(0, 0, 12));
      fit('bighand', 0.9, 46, 1.2); fit('bighand', 3.7, 52, 0.9);
      round(12, (a, i) => fit('column', a, 34, i % 4 === 1 ? 0.55 : 1, 0xffffff, 0, 1.6), 0.1);
      round(10, (a) => { const q = fit('column', a, 58, 0.5 + r() * 0.6, 0xffffff, 0, 1.6); if (q) loot(q.x + 3, q.y, q.z); }, 0.4);
      for (let q = 0; q < 12; q++) I.scatterProp(p, pick(r, ['rubble', 'grave']), 24, 62, [0xcfc9ba]);
      break;
    }
    case 'reactor': {
      const c = put('reactor', 0, 0, 0, 1, 0xffffff, 19); on('orbring', X, c.y + 22, Z); for (const [x, z] of [[8, 8], [-8, -8]]) chest(X + x, c.y + 0.6, Z + z);
      lift(X + 7.4, Z, c.y + 0.6, c.y + 45, 1.7); chest(X, c.y + 42.6, Z + 2);
      for (const [x, z, s] of [[-46, -26, 1], [-50, 14, 0.85], [4, -56, 0.9]]) { const q = put('cooltower', x, z, 0, s, 0xffffff, 14); lift(q.x, q.z, q.y, q.y + 44 * s, 2.4); chest(q.x + 6 * s, q.y + 0.1, q.z + 3); loot(q.x - 6 * s, q.y + 0.1, q.z - 3); }
      round(6, (a) => { const q = fit('hexlab', a, 50, 1, 0xffffff, undefined, 10); stock(q, 0.1, 6, ['desk2', 'fcab', 'shelv2', 'desk2'], 0.7); if (q) lift(q.x, q.z, q.y, q.y + 11, 1.6), loot(q.x + 7.8, q.y + 4.6, q.z), loot(q.x, q.y + 8.6, q.z + 4); }, -0.6);
      break;
    }
    case 'prism': {
      const c = put('geode', 0, 0, 0, 1, 0xffffff, 18); chest(X, c.y, Z); chest(X - 6, c.y, Z + 7); loot(X + 6, c.y, Z - 5); loot(X + 5, c.y, Z + 7);
      for (const [x, z, s] of [[34, -26, 1.1], [-36, 24, 0.95]]) put('prismA', x, z, 0, s, 0xffffff, 6);
      round(8, (a) => { const q = fit('prismB', a, 46, 0.8 + r() * 0.6, 0xffffff, 0, 4); if (q) (r() < 0.5 ? chest : loot)(q.x + 7, q.y, q.z); }, 0.5);
      round(16, (a) => fit('prismC', a, 28 + r() * 44, 0.7 + r() * 0.8, 0xffffff, 0, 2), 0.2);
      break;
    }
    case 'topsy': {
      const g = I.heightAt(X, Z), wall = [0xf2a0b8, 0x9fd4c8, 0xf6d27a, 0xa8c4ee, 0xf4b48a, 0xc9e2a0];
      const hang = (t: string, x: number, h: number, z: number, turn: number, top: number) => { const q = { x: X + x, y: g + h, z: Z + z }; on(t, q.x, q.y, q.z, turn * Q, 1, pick(r, wall)); chest(q.x, q.y + 0.05, q.z + 1); loot(q.x - 2, q.y + top, q.z); return q; };
      const a = hang('flipA', 0, 13, 0, 0, 5.9), b = hang('flipA', -30, 22, 14, 1, 5.9), c = hang('flipB', 26, 20, 18, 0, 4.1), d = hang('flipB', 24, 29, -22, 1, 4.1), e = hang('flipA', -22, 33, -26, 0, 5.9), f = hang('flipB', 2, 43, 4, 1, 4.1);
      const G2 = (x: number, z: number, y1: number, y0 = I.heightAt(x, z)) => lift(x, z, y0, y1, 1.8);
      G2(a.x + 7.6, a.z, a.y + 9); G2(b.x, b.z + 7.6, b.y + 9); G2(c.x + 6, c.z, c.y + 7); G2(d.x, d.z - 6, d.y + 7); G2(e.x - 7.6, e.z, e.y + 9); lift(f.x + 6, f.z, a.y + 5.9, f.y + 7, 1.8);
      round(8, (q) => fit('tilt', q, 40, 0.9 + r() * 0.35, pick(r, wall), undefined, 7), 0.4);
      I.floaty.push({ x: X, z: Z, r: 58, y: g + 70 });
      break;
    }
  }
}
