import * as THREE from 'three';
import { Geo, type Paint } from './geo.ts';
import { kit } from './kit.ts';

/** What people carry: numbers, and the models (grip at the origin, +z forward, y up). */
export type AmmoT = 'light' | 'heavy' | 'shell' | 'bolt' | 'pot';
export interface WeaponDef {
  id: string;
  name: string;
  kind: 'ar' | 'smg' | 'shotgun' | 'sniper' | 'pistol' | 'launcher';
  ammo: AmmoT;
  /** damage by tier */
  dmg: number[];
  head: number;
  rate: number;
  mag: number;
  reload: number;
  pellets: number;
  /** cone half-angles in degrees: standing aimed, hip, added per shot, most */
  spread: [number, number, number, number];
  kick: number;
  range: [number, number, number];
  auto: boolean;
  zoom: number;
  /** damage to builds */
  build: number;
  muzzle: [number, number, number];
  support: [number, number, number];
  tiers: [number, number];
  speed?: number;
  blast?: number;
  /** shots to one pull of the trigger */
  burst?: number;
  /** hardly anybody hears it */
  quiet?: boolean;
  /** standing still, the first shot goes exactly where it's pointed */
  first?: boolean;
  /** its pattern is the same every time, running, jumping or not */
  steady?: boolean;
}
export const TIERS = [
  { name: 'Common', c: 0xa9b4b8, css: '#aab6ba' },
  { name: 'Uncommon', c: 0x6fc14a, css: '#6cc24a' },
  { name: 'Rare', c: 0x3aa0e0, css: '#3fa4e6' },
  { name: 'Epic', c: 0xb060d8, css: '#b768e0' },
  { name: 'Legendary', c: 0xf2a93a, css: '#f5ab38' },
];
/** what a better rarity is worth: a harder hit, quicker hands on the reload, a steadier barrel */
export const RARITY = { dmg: [1, 1.06, 1.12, 1.18, 1.24], reload: [1, 0.95, 0.9, 0.86, 0.82], spread: [1, 0.95, 0.9, 0.85, 0.8] };
const T = (a: number) => RARITY.dmg.map((k) => (a < 15 ? Math.round(a * k * 10) / 10 : Math.round(a * k)));
/** a weapon's numbers at a rarity, as they're shown and as they're played */
export function statsOf(id: string, tier: number) {
  const W = WEAPONS[id], dmg = Math.round(W.dmg[tier] * W.pellets), reload = W.reload * RARITY.reload[tier], rate = W.burst ? W.rate * W.burst : W.rate;
  return { dmg, head: Math.round(dmg * W.head), rate, mag: W.mag, reload, dps: Math.round(dmg * rate) };
}
export const WEAPONS: Record<string, WeaponDef> = {
  kestrel: { id: 'kestrel', name: 'Assault Rifle', kind: 'ar', ammo: 'light', dmg: T(30), head: 1.5, rate: 5.5, mag: 30, reload: 2.3, pellets: 1, spread: [0.25, 1.2, 0.26, 2.6], kick: 0.6, range: [50, 110, 0.66], auto: true, zoom: 1.45, build: 29, muzzle: [0, 0.082, 0.67], support: [0, 0.05, 0.4], tiers: [0, 4], first: true },
  petrel: { id: 'petrel', name: 'Submachine Gun', kind: 'smg', ammo: 'light', dmg: T(17), head: 1.5, rate: 12, mag: 30, reload: 2.1, pellets: 1, spread: [0.9, 1.8, 0.2, 3.2], kick: 0.32, range: [20, 60, 0.5], auto: true, zoom: 1.2, build: 19, muzzle: [0, 0.076, 0.35], support: [0, 0.03, 0.21], tiers: [0, 4] },
  broadside: { id: 'broadside', name: 'Pump Shotgun', kind: 'shotgun', ammo: 'shell', dmg: T(9.2), head: 1.75, rate: 0.95, mag: 5, reload: 3.4, pellets: 10, spread: [1.7, 2.4, 0, 2.4], kick: 2.4, range: [8, 30, 0.12], auto: false, zoom: 1.15, build: 50, muzzle: [0, 0.09, 0.63], support: [0, 0.03, 0.34], tiers: [0, 4], steady: true },
  sweeper: { id: 'sweeper', name: 'Auto Shotgun', kind: 'shotgun', ammo: 'shell', dmg: T(7.2), head: 1.5, rate: 1.5, mag: 8, reload: 5, pellets: 10, spread: [2.2, 3, 0, 3], kick: 1.5, range: [7, 26, 0.1], auto: true, zoom: 1.15, build: 38, muzzle: [0, 0.082, 0.55], support: [0, 0.04, 0.3], tiers: [0, 4], steady: true },
  longsight: { id: 'longsight', name: 'Bolt-Action Sniper', kind: 'sniper', ammo: 'heavy', dmg: T(93.8), head: 2.5, rate: 1.6, mag: 1, reload: 2.9, pellets: 1, spread: [0, 3.4, 0, 3.4], kick: 3.4, range: [400, 500, 1], auto: false, zoom: 4.2, build: 100, muzzle: [0, 0.083, 0.94], support: [0, 0.035, 0.34], tiers: [2, 4], speed: 260 },
  sandpiper: { id: 'sandpiper', name: 'Pistol', kind: 'pistol', ammo: 'light', dmg: T(23), head: 2, rate: 6.75, mag: 16, reload: 1.5, pellets: 1, spread: [0.4, 1.2, 0.45, 3], kick: 0.6, range: [30, 70, 0.5], auto: false, zoom: 1.2, build: 25, muzzle: [0, 0.09, 0.185], support: [0.01, -0.02, 0.02], tiers: [0, 2], first: true },
  curlew: { id: 'curlew', name: 'Tactical Carbine', kind: 'ar', ammo: 'light', dmg: T(27), head: 1.5, rate: 5.9, mag: 24, reload: 2.3, pellets: 1, spread: [0.12, 1.2, 0.16, 2.2], kick: 0.42, range: [70, 140, 0.65], auto: true, zoom: 1.7, build: 27, muzzle: [0, 0.08, 0.48], support: [0, 0.04, 0.22], tiers: [1, 4], first: true },
  bosun: { id: 'bosun', name: 'Heavy Revolver', kind: 'pistol', ammo: 'heavy', dmg: T(59), head: 2, rate: 1.1, mag: 7, reload: 2.2, pellets: 1, spread: [0.15, 1.5, 0.9, 3.6], kick: 2.2, range: [45, 95, 0.6], auto: false, zoom: 1.35, build: 45, muzzle: [0, 0.1, 0.32], support: [0.01, -0.02, 0.02], tiers: [2, 4], first: true },
  harrier: { id: 'harrier', name: 'Marksman Rifle', kind: 'ar', ammo: 'heavy', dmg: T(37.5), head: 2, rate: 4, mag: 8, reload: 2.3, pellets: 1, spread: [0.04, 2.0, 0.5, 3], kick: 1.5, range: [110, 200, 0.75], auto: false, zoom: 2.5, build: 34, muzzle: [0, 0.08, 0.81], support: [0, 0.045, 0.38], tiers: [2, 4], first: true },
  thresher: { id: 'thresher', name: 'Light Machine Gun', kind: 'ar', ammo: 'light', dmg: T(18), head: 1.4, rate: 11, mag: 80, reload: 4.8, pellets: 1, spread: [0.9, 2.6, 0.1, 3.6], kick: 0.42, range: [40, 90, 0.55], auto: true, zoom: 1.25, build: 34, muzzle: [0, 0.082, 0.77], support: [0, 0.045, 0.36], tiers: [2, 4] },
  gannet: { id: 'gannet', name: 'Crossbow', kind: 'sniper', ammo: 'bolt', dmg: T(70.8), head: 2.5, rate: 2.2, mag: 1, reload: 1.7, pellets: 1, spread: [0, 2.4, 0, 2.4], kick: 1, range: [300, 400, 1], auto: false, zoom: 1.9, build: 40, muzzle: [0, 0.094, 0.54], support: [0, 0.03, 0.3], tiers: [1, 4], speed: 105, quiet: true },
  lobber: { id: 'lobber', name: 'Grenade Launcher', kind: 'launcher', ammo: 'pot', dmg: T(82), head: 1, rate: 1, mag: 4, reload: 3, pellets: 1, spread: [0.5, 1, 0, 1], kick: 2, range: [200, 200, 1], auto: false, zoom: 1.2, build: 260, muzzle: [0, 0.122, 0.5], support: [0, 0.05, 0.35], tiers: [3, 4], speed: 30, blast: 4.2 },
};
export interface ItemDef { id: string; name: string; use: number; stack: number; hp?: number; hpMax?: number; sh?: number; shMax?: number; c: number; thrown?: boolean; hook?: boolean; flare?: boolean; rod?: boolean; wear?: boolean; tier: number; drop: number }
export const ITEMS: Record<string, ItemDef> = {
  wraps: { id: 'wraps', name: 'Bandages', use: 3, stack: 15, hp: 15, hpMax: 75, c: 0xf4ead2, tier: 0, drop: 5 },
  broth: { id: 'broth', name: 'Med Kit', use: 10, stack: 3, hp: 100, hpMax: 100, c: 0xe8693a, tier: 2, drop: 1 },
  dram: { id: 'dram', name: 'Mini Shield', use: 2, stack: 6, sh: 25, shMax: 50, c: 0x35d0c3, tier: 1, drop: 3 },
  tonic: { id: 'tonic', name: 'Shield Flask', use: 5, stack: 3, sh: 50, shMax: 100, c: 0x3a8ce8, tier: 2, drop: 1 },
  jar: { id: 'jar', name: 'Grenade', use: 0.4, stack: 6, c: 0xf2c14e, thrown: true, tier: 0, drop: 3 },
  grapnel: { id: 'grapnel', name: 'Grappler', use: 0.4, stack: 12, c: 0xff6b35, hook: true, tier: 3, drop: 12 },
  gale: { id: 'gale', name: 'Blast Ball', use: 0.4, stack: 6, c: 0xe9f4ff, thrown: true, tier: 2, drop: 3 },
  spring: { id: 'spring', name: 'Bounce Pad', use: 0.4, stack: 4, c: 0xe6b23e, thrown: true, tier: 2, drop: 2 },
  thorn: { id: 'thorn', name: 'Spike Trap', use: 0.4, stack: 4, c: 0xd9573f, thrown: true, tier: 2, drop: 2 },
  bush: { id: 'bush', name: 'Bush Suit', use: 1.1, stack: 2, c: 0x6fa04a, wear: true, tier: 3, drop: 1 },
  rod: { id: 'rod', name: 'Fishing Rod', use: 5, stack: 1, c: 0xc99a66, rod: true, tier: 1, drop: 1 },
  sprat: { id: 'sprat', name: 'Green Perch', use: 1, stack: 4, hp: 40, hpMax: 100, c: 0xb9c9d6, tier: 1, drop: 1 },
  bream: { id: 'bream', name: 'Blue Trout', use: 1, stack: 4, sh: 40, shMax: 100, c: 0x3a8ce8, tier: 2, drop: 1 },
  nest: { id: 'nest', name: 'Pocket Fort', use: 0.4, stack: 3, c: 0xd29a5c, thrown: true, tier: 3, drop: 1 },
  flare: { id: 'flare', name: 'Supply Flare', use: 1.1, stack: 2, c: 0xff4a3a, flare: true, tier: 4, drop: 1 },
  flagon: { id: 'flagon', name: 'Mega Flask', use: 15, stack: 1, hp: 100, hpMax: 100, sh: 100, shMax: 100, c: 0xf2a93a, tier: 4, drop: 1 },
  updraft: { id: 'updraft', name: 'Updraft Ball', use: 0.4, stack: 4, c: 0xb9e8f0, thrown: true, tier: 3, drop: 2 },
};
export const AMMO: Record<AmmoT, { name: string; give: number; max: number }> = { light: { name: 'Light rounds', give: 18, max: 999 }, heavy: { name: 'Heavy rounds', give: 6, max: 60 }, shell: { name: 'Shells', give: 8, max: 120 }, bolt: { name: 'Bolts', give: 8, max: 60 }, pot: { name: 'Grenades', give: 4, max: 24 } };

const WOOD: Paint = { l: 'wood', c: 0xa8683a, b: 0.006, turn: true }, BRASS: Paint = { l: 'plain', c: 0xaab4c2, metal: 0.5, b: 0.004 }, WRAP: Paint = { l: 'cloth', c: 0xf4f6fa, b: 0.004 };
/** a gun from the kit (tools/kitefall/blender/modern.py), its panels in its rarity's colour */
export function weaponGeo(id: string, tier: number): THREE.BufferGeometry {
  const c = TIERS[tier].c;
  return whole(kit(new Geo(), 'w_' + id, 0, { tier: { c, t: 0 }, tierg: { c, t: 0 } }));
}
/** these are modelled in the kit too */
const KITTED = new Set(['axe', 'wraps', 'broth', 'dram', 'tonic', 'flagon', 'jar', 'gale', 'updraft', 'grapnel', 'nest', 'flare']);
/** the pickaxe everyone lands with, what mends, what's thrown, and the builder's plan */
export function itemGeo(id: string): THREE.BufferGeometry {
  const g = new Geo();
  if (KITTED.has(id)) return whole(kit(g, 'w_' + id, 0));
  if (id === 'spring' || id === 'thorn') trapGeo(g, id, 0.16);
  else if (id === 'bush') { for (let n = 0; n < 9; n++) g.ball(Math.cos(n * 2.4) * 0.06 * (n % 3), -0.02 + (n % 4) * 0.035, Math.sin(n * 2.4) * 0.06 * (n % 3), 0.06, 1, { l: 'leaves', c: n & 1 ? 0x6fa04a : 0x86b45a }, undefined, true); }
  else if (id === 'rod') g.tube([[0, 0, -0.15, 0.016], [0, 0.02, 0.4, 0.011], [0, 0.12, 1.1, 0.006], [0, 0.22, 1.5, 0.003]], 7, { l: 'wood', c: 0xc99a66 }).tube([[0, 0.22, 1.5, 0.002], [0, -0.5, 1.55, 0.002]], 3, WRAP).ball(0, -0.52, 1.55, 0.03, 1, { l: 'plain', c: 0xe0432e }).at(0.02, -0.04, 0.02, 0, 0, Math.PI / 2).cyl(0, -0.03, 0, 0.04, 0.04, 0.05, 12, BRASS).end();
  else if (id === 'sprat' || id === 'bream') { const c = ITEMS[id].c; g.ball(0, 0, 0, [0.045, id === 'bream' ? 0.085 : 0.055, 0.15], 2, { l: 'plain', c, metal: 0.35, glow: id === 'bream' ? 0.25 : 0 }).tri([0, 0, -0.13], [0, 0.08, -0.23], [0, -0.08, -0.23], { l: 'plain', c }, [[0, 0], [1, 1], [1, 0]]).tri([0, -0.08, -0.23], [0, 0.08, -0.23], [0, 0, -0.13], { l: 'plain', c }, [[0, 0], [1, 1], [1, 0]]); for (const x of [-0.035, 0.035]) g.ball(x, 0.02, 0.1, 0.012, 0, { l: 'plain', c: 0x1a1a1a }); }
  else if (id === 'plan') g.at(0, 0, 0.1).box(-0.16, -0.005, -0.11, 0.16, 0, 0.11, { l: 'cloth', c: 0x2f7fe0 }).at(-0.16, 0, 0, 0, Math.PI / 2).cyl(0, -0.12, 0, 0.014, 0.014, 0.24, 8, WOOD).end().at(0.16, 0, 0, 0, Math.PI / 2).cyl(0, -0.12, 0, 0.014, 0.014, 0.24, 8, WOOD).end().end();
  return whole(g);
}
function whole(g: Geo): THREE.BufferGeometry {
  const b = g.build();
  b.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(b.getAttribute('position').count * 4).fill(1), 4));
  return b;
}
const cache = new Map<string, THREE.BufferGeometry>();
/** a laid board: canvas stretched over springs, or a toothed jaw */
export function trapGeo(g: Geo, k: string, s: number, shut = false) {
  const R = s, I: Paint = { l: 'plate', c: 0x4a555d, metal: 0.55 };
  if (k === 'spring') {
    g.lathe([[R * 0.9, 0], [R, R * 0.06], [R, R * 0.14], [R * 0.82, R * 0.16], [R * 0.82, R * 0.08]], 20, { l: 'plain', c: 0xe6b23e }).lathe([[R * 0.84, R * 0.14], [0, R * 0.12]], 20, { l: 'cloth', c: 0x2f8f8a }).lathe([[R * 0.5, R * 0.135], [R * 0.36, R * 0.134]], 20, { l: 'plain', c: 0xfff3dc, glow: 0.8 });
    return;
  }
  g.box(-R, 0, -R, R, R * 0.1, R, { l: 'planks', c: 0x8a5a3c }).box(-R * 0.5, R * 0.1, -R * 0.5, R * 0.5, R * 0.14, R * 0.5, { l: 'plain', c: 0xd9573f, glow: 0.4 });
  for (const q of [-1, 1]) { g.at(0, R * 0.12, q * R * 0.86, 0, shut ? -q * 1.35 : 0); for (let n = 0; n < 5; n++) g.at((n - 2) * R * 0.4, 0, 0, 0, -q * Math.PI / 2 + (q > 0 ? 0 : 0)).lathe([[R * 0.12, 0], [0, R * 0.5]], 5, I).end(); g.box(-R * 0.95, -R * 0.06, -R * 0.07, R * 0.95, R * 0.06, R * 0.07, I).end(); }
}
export const heldGeo = (id: string, tier = 0) => {
  const k = id + tier;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = WEAPONS[id] ? weaponGeo(id, tier) : itemGeo(id)));
  return g;
};
/** the glider overhead: a broad swept wing in two colours on a light frame, with a bar to hang from */
export function kiteGeo(c1: number, c2: number): THREE.BufferGeometry {
  const g = new Geo(), n = 12, F: Paint = { l: 'plain', c: 0x2b313b, metal: 0.3 };
  const P = (u: number, v: number, o = 0) => { const s = Math.abs(u); return [u * 2.45, 1.32 - s * s * 0.34 + Math.sin(v * Math.PI) * 0.16 * (1 - s * 0.5) + o, 0.95 - s * s * 0.95 - v * (1.35 - s * 0.7)]; };
  for (let a = 0; a < n; a++) for (let b = 0; b < 4; b++) {
    const u0 = (a / n) * 2 - 1, u1 = ((a + 1) / n) * 2 - 1, v0 = b / 4, v1 = (b + 1) / 4, mid = Math.abs(u0 + u1) < 0.4, tip = Math.abs(u0 + u1) > 1.6, c = mid || tip || b === 0 ? c2 : c1, p: Paint = { l: 'plain', c };
    g.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), p); g.quad(P(u0, v1, -0.05), P(u1, v1, -0.05), P(u1, v0, -0.05), P(u0, v0, -0.05), { ...p, c: c2 });
    if (b === 0) g.quad(P(u0, 0, -0.05), P(u1, 0, -0.05), P(u1, 0), P(u0, 0), { ...p, c: c2 });
    if (b === 3) g.quad(P(u0, 1), P(u1, 1), P(u1, 1, -0.05), P(u0, 1, -0.05), { ...p, c: c2 });
  }
  for (const s of [-1, 1]) g.quad(s > 0 ? P(1, 0, -0.05) : P(-1, 1, -0.05), s > 0 ? P(1, 1, -0.05) : P(-1, 0, -0.05), s > 0 ? P(1, 1) : P(-1, 0), s > 0 ? P(1, 0) : P(-1, 1), { l: 'plain', c: c2 }).tube([[s * 0.34, 0.12, 0.08, 0.02], [s * 0.62, 0.7, 0.2, 0.02], [s * 1.0, 1.2, 0.3, 0.018]], 6, F).tube([[s * 1.0, 1.2, 0.3, 0.022], [s * 1.7, 1.1, -0.1, 0.018], [s * 2.3, 0.98, -0.35, 0.014]], 6, F);
  g.tube([[0, 1.3, 0.9, 0.024], [0, 1.44, 0.2, 0.022], [0, 1.28, -0.38, 0.018]], 6, F).tube([[-0.42, 0.1, 0.08, 0.024], [0.42, 0.1, 0.08, 0.024]], 8, { l: 'plain', c: 0x16191f }).tube([[-1.0, 1.2, 0.3, 0.018], [0, 1.24, 0.34, 0.018], [1.0, 1.2, 0.3, 0.018]], 6, F);
  return whole(g);
}
