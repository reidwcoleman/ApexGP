import * as THREE from 'three';
import { Geo, type Paint } from './geo.ts';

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
  { name: 'Plain', c: 0xa9b4b8, css: '#aab6ba' },
  { name: 'Fine', c: 0x6fc14a, css: '#6cc24a' },
  { name: 'Choice', c: 0x3aa0e0, css: '#3fa4e6' },
  { name: 'Storied', c: 0xb060d8, css: '#b768e0' },
  { name: 'Fabled', c: 0xf2a93a, css: '#f5ab38' },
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
  kestrel: { id: 'kestrel', name: 'Kestrel Rifle', kind: 'ar', ammo: 'light', dmg: T(30), head: 1.5, rate: 5.5, mag: 30, reload: 2.3, pellets: 1, spread: [0.25, 1.2, 0.26, 2.6], kick: 0.6, range: [50, 110, 0.66], auto: true, zoom: 1.45, build: 29, muzzle: [0, 0.075, 0.66], support: [0, 0.02, 0.34], tiers: [0, 4], first: true },
  petrel: { id: 'petrel', name: 'Petrel Repeater', kind: 'smg', ammo: 'light', dmg: T(17), head: 1.5, rate: 12, mag: 30, reload: 2.1, pellets: 1, spread: [0.9, 1.8, 0.2, 3.2], kick: 0.32, range: [20, 60, 0.5], auto: true, zoom: 1.2, build: 19, muzzle: [0, 0.07, 0.42], support: [0, 0.015, 0.24], tiers: [0, 4] },
  broadside: { id: 'broadside', name: 'Broadside', kind: 'shotgun', ammo: 'shell', dmg: T(9.2), head: 1.75, rate: 0.95, mag: 5, reload: 3.4, pellets: 10, spread: [1.7, 2.4, 0, 2.4], kick: 2.4, range: [8, 30, 0.12], auto: false, zoom: 1.15, build: 50, muzzle: [0, 0.075, 0.68], support: [0, 0.005, 0.36], tiers: [0, 4], steady: true },
  sweeper: { id: 'sweeper', name: 'Deck Sweeper', kind: 'shotgun', ammo: 'shell', dmg: T(7.2), head: 1.5, rate: 1.5, mag: 8, reload: 5, pellets: 10, spread: [2.2, 3, 0, 3], kick: 1.5, range: [7, 26, 0.1], auto: true, zoom: 1.15, build: 38, muzzle: [0, 0.075, 0.68], support: [0, 0.005, 0.36], tiers: [0, 4], steady: true },
  longsight: { id: 'longsight', name: 'Longsight', kind: 'sniper', ammo: 'heavy', dmg: T(93.8), head: 2.5, rate: 1.6, mag: 1, reload: 2.9, pellets: 1, spread: [0, 3.4, 0, 3.4], kick: 3.4, range: [400, 500, 1], auto: false, zoom: 4.2, build: 100, muzzle: [0, 0.075, 0.98], support: [0, 0.015, 0.38], tiers: [2, 4], speed: 260 },
  sandpiper: { id: 'sandpiper', name: 'Sandpiper', kind: 'pistol', ammo: 'light', dmg: T(23), head: 2, rate: 6.75, mag: 16, reload: 1.5, pellets: 1, spread: [0.4, 1.2, 0.45, 3], kick: 0.6, range: [30, 70, 0.5], auto: false, zoom: 1.2, build: 25, muzzle: [0, 0.085, 0.27], support: [0.01, -0.02, 0.02], tiers: [0, 2], first: true },
  curlew: { id: 'curlew', name: 'Curlew Carbine', kind: 'ar', ammo: 'light', dmg: T(27), head: 1.5, rate: 1.95, burst: 3, mag: 24, reload: 2.3, pellets: 1, spread: [0.12, 1.2, 0.16, 2.2], kick: 0.42, range: [70, 140, 0.65], auto: true, zoom: 1.7, build: 27, muzzle: [0, 0.075, 0.74], support: [0, 0.02, 0.36], tiers: [1, 4], first: true },
  bosun: { id: 'bosun', name: "Bosun's Sixgun", kind: 'pistol', ammo: 'heavy', dmg: T(59), head: 2, rate: 1.1, mag: 7, reload: 2.2, pellets: 1, spread: [0.15, 1.5, 0.9, 3.6], kick: 2.2, range: [45, 95, 0.6], auto: false, zoom: 1.35, build: 45, muzzle: [0, 0.095, 0.36], support: [0.01, -0.02, 0.02], tiers: [2, 4], first: true },
  harrier: { id: 'harrier', name: 'Harrier', kind: 'ar', ammo: 'heavy', dmg: T(37.5), head: 2, rate: 4, mag: 8, reload: 2.3, pellets: 1, spread: [0.04, 2.0, 0.5, 3], kick: 1.5, range: [110, 200, 0.75], auto: false, zoom: 2.5, build: 34, muzzle: [0, 0.075, 0.8], support: [0, 0.015, 0.38], tiers: [2, 4], first: true },
  thresher: { id: 'thresher', name: 'Thresher', kind: 'ar', ammo: 'light', dmg: T(18), head: 1.4, rate: 11, mag: 80, reload: 4.8, pellets: 1, spread: [0.9, 2.6, 0.1, 3.6], kick: 0.42, range: [40, 90, 0.55], auto: true, zoom: 1.25, build: 34, muzzle: [0, 0.06, 0.74], support: [0, -0.02, 0.3], tiers: [2, 4] },
  gannet: { id: 'gannet', name: 'Gannet Crossbow', kind: 'sniper', ammo: 'bolt', dmg: T(70.8), head: 2.5, rate: 2.2, mag: 1, reload: 1.7, pellets: 1, spread: [0, 2.4, 0, 2.4], kick: 1, range: [300, 400, 1], auto: false, zoom: 1.9, build: 40, muzzle: [0, 0.07, 0.5], support: [0, 0.015, 0.3], tiers: [1, 4], speed: 105, quiet: true },
  lobber: { id: 'lobber', name: 'Pot Lobber', kind: 'launcher', ammo: 'pot', dmg: T(82), head: 1, rate: 1, mag: 4, reload: 3, pellets: 1, spread: [0.5, 1, 0, 1], kick: 2, range: [200, 200, 1], auto: false, zoom: 1.2, build: 260, muzzle: [0, 0.08, 0.52], support: [0, 0.0, 0.28], tiers: [3, 4], speed: 30, blast: 4.2 },
};
export interface ItemDef { id: string; name: string; use: number; stack: number; hp?: number; hpMax?: number; sh?: number; shMax?: number; c: number; thrown?: boolean; hook?: boolean; flare?: boolean; rod?: boolean; wear?: boolean; tier: number; drop: number }
export const ITEMS: Record<string, ItemDef> = {
  wraps: { id: 'wraps', name: 'Sailcloth Wraps', use: 3, stack: 15, hp: 15, hpMax: 75, c: 0xf4ead2, tier: 0, drop: 5 },
  broth: { id: 'broth', name: 'Harbour Broth', use: 10, stack: 3, hp: 100, hpMax: 100, c: 0xe8693a, tier: 2, drop: 1 },
  dram: { id: 'dram', name: 'Salt Dram', use: 2, stack: 6, sh: 25, shMax: 50, c: 0x35d0c3, tier: 1, drop: 3 },
  tonic: { id: 'tonic', name: 'Storm Tonic', use: 5, stack: 3, sh: 50, shMax: 100, c: 0x3a8ce8, tier: 2, drop: 1 },
  jar: { id: 'jar', name: 'Thunder Jar', use: 0.4, stack: 6, c: 0xf2c14e, thrown: true, tier: 0, drop: 3 },
  grapnel: { id: 'grapnel', name: 'Grapnel', use: 0.4, stack: 12, c: 0xff6b35, hook: true, tier: 3, drop: 12 },
  gale: { id: 'gale', name: 'Gale Jar', use: 0.4, stack: 6, c: 0xe9f4ff, thrown: true, tier: 2, drop: 3 },
  spring: { id: 'spring', name: 'Spring Board', use: 0.4, stack: 4, c: 0xe6b23e, thrown: true, tier: 2, drop: 2 },
  thorn: { id: 'thorn', name: 'Snap Board', use: 0.4, stack: 4, c: 0xd9573f, thrown: true, tier: 2, drop: 2 },
  bush: { id: 'bush', name: 'Walking Bush', use: 1.1, stack: 2, c: 0x6fa04a, wear: true, tier: 3, drop: 1 },
  rod: { id: 'rod', name: 'Fishing Rod', use: 5, stack: 1, c: 0xc99a66, rod: true, tier: 1, drop: 1 },
  sprat: { id: 'sprat', name: 'Silver Sprat', use: 1, stack: 4, hp: 40, hpMax: 100, c: 0xb9c9d6, tier: 1, drop: 1 },
  bream: { id: 'bream', name: 'Storm Bream', use: 1, stack: 4, sh: 40, shMax: 100, c: 0x3a8ce8, tier: 2, drop: 1 },
  nest: { id: 'nest', name: "Crow's Nest Jar", use: 0.4, stack: 3, c: 0xd29a5c, thrown: true, tier: 3, drop: 1 },
  flare: { id: 'flare', name: 'Signal Flare', use: 1.1, stack: 2, c: 0xff4a3a, flare: true, tier: 4, drop: 1 },
  flagon: { id: 'flagon', name: 'Full Flagon', use: 15, stack: 1, hp: 100, hpMax: 100, sh: 100, shMax: 100, c: 0xf2a93a, tier: 4, drop: 1 },
  updraft: { id: 'updraft', name: 'Updraft Jar', use: 0.4, stack: 4, c: 0xb9e8f0, thrown: true, tier: 3, drop: 2 },
};
export const AMMO: Record<AmmoT, { name: string; give: number; max: number }> = { light: { name: 'Light rounds', give: 18, max: 999 }, heavy: { name: 'Long rounds', give: 6, max: 60 }, shell: { name: 'Shells', give: 8, max: 120 }, bolt: { name: 'Bolts', give: 8, max: 60 }, pot: { name: 'Pots', give: 4, max: 24 } };

const WOOD: Paint = { l: 'wood', c: 0x8a5436, b: 0.006, turn: true }, DARK: Paint = { l: 'plate', c: 0x3d464c, metal: 0.65, b: 0.004 }, BRASS: Paint = { l: 'plain', c: 0xd99a4a, metal: 0.8, b: 0.004 }, WRAP: Paint = { l: 'cloth', c: 0xf4ead2, b: 0.004 };
export function weaponGeo(id: string, tier: number): THREE.BufferGeometry {
  const g = new Geo(), R: Paint = { l: 'cloth', c: TIERS[tier].c, b: 0.004 }, GL: Paint = { l: 'plain', c: TIERS[tier].c, glow: tier > 2 ? 0.35 : 0.08, b: 0.003 };
  const barrel = (z0: number, z1: number, y: number, r: number, p: Paint, seg = 10) => g.at(0, y, z0, 0, Math.PI / 2).cyl(0, 0, 0, r, r, z1 - z0, seg, p).end();
  const grip = (z = 0, p = WOOD) => g.at(0, 0.03, z, 0, 0.28).box(-0.019, -0.12, -0.025, 0.019, 0, 0.025, { ...p, b: 0.009 }).end();
  const stock = (z: number, l: number, p = WOOD) => { g.at(0, 0.045, z, 0, -0.1).box(-0.02, -0.035, -l, 0.02, 0.025, 0, { ...p, b: 0.009 }).box(-0.022, -0.085, -l - 0.02, 0.022, 0.03, -l + 0.02, { ...p, b: 0.008 }).end(); g.box(-0.023, -0.05, z - l - 0.035, 0.023, 0.06, z - l - 0.02, BRASS); };
  const guard = () => g.tube([[0, 0.02, 0.085, 0.004], [0, -0.028, 0.075, 0.004], [0, -0.03, 0.035, 0.004], [0, 0.01, 0.02, 0.004]], 5, BRASS).box(-0.004, -0.015, 0.04, 0.004, 0.02, 0.05, DARK);
  if (id === 'kestrel') {
    g.box(-0.024, 0.03, -0.06, 0.024, 0.105, 0.22, DARK).box(-0.027, 0.045, -0.03, 0.027, 0.075, 0.1, BRASS).box(-0.026, 0.022, 0.22, 0.026, 0.088, 0.46, { ...WOOD, b: 0.011 });
    barrel(0.44, 0.63, 0.072, 0.012, DARK); barrel(0.58, 0.66, 0.072, 0.019, BRASS); barrel(0.24, 0.5, 0.1, 0.008, DARK);
    g.at(0, 0.03, 0.12, 0, 0.18).box(-0.016, -0.15, -0.028, 0.016, 0, 0.028, { l: 'plain', c: 0xd99a4a, metal: 0.6, b: 0.006 }).end();
    stock(-0.05, 0.2); grip(); guard();
    g.box(-0.028, 0.02, 0.26, 0.028, 0.092, 0.3, R).box(-0.028, 0.02, 0.38, 0.028, 0.092, 0.41, R);
    barrel(0.02, 0.15, 0.135, 0.017, DARK); barrel(0.145, 0.153, 0.135, 0.014, GL); g.box(-0.008, 0.1, 0.06, 0.008, 0.125, 0.11, BRASS).box(-0.004, 0.09, 0.6, 0.004, 0.125, 0.61, BRASS);
  } else if (id === 'petrel') {
    g.box(-0.025, 0.025, -0.05, 0.025, 0.1, 0.24, DARK).box(-0.028, 0.035, 0.0, 0.028, 0.06, 0.2, BRASS); barrel(0.22, 0.4, 0.068, 0.018, { ...BRASS, c: 0xc9794a }); for (let n = 0; n < 5; n++) barrel(0.25 + n * 0.03, 0.262 + n * 0.03, 0.068, 0.023, DARK, 8);
    g.at(0, 0.02, 0.13, Math.PI / 2, 0, Math.PI / 2).lathe([[0, -0.02], [0.062, -0.02], [0.066, 0], [0.062, 0.02], [0, 0.02]], 16, { l: 'plain', c: 0xc9794a, metal: 0.7 }).end(); g.box(-0.024, -0.03, 0.12, 0.024, -0.018, 0.14, GL);
    g.box(-0.005, 0.07, -0.2, 0.005, 0.08, -0.05, BRASS).box(-0.005, -0.02, -0.21, 0.005, 0.085, -0.2, BRASS); grip(); guard(); g.box(-0.02, -0.055, 0.205, 0.02, 0.03, 0.245, { ...WOOD, b: 0.009 }).box(-0.03, 0.06, -0.02, 0.03, 0.106, 0.015, R).box(-0.004, 0.1, 0.2, 0.004, 0.122, 0.215, BRASS);
  } else if (id === 'sweeper') {
    // one fat barrel over a tube, and a box of shells hung under it
    g.at(0, 0.082, 0.1, 0, Math.PI / 2).lathe([[0.021, 0], [0.021, 0.42], [0.03, 0.46], [0.03, 0.5], [0.019, 0.5], [0.017, 0.3]], 12, DARK).end(); barrel(0.1, 0.5, 0.05, 0.012, DARK, 8);
    g.box(-0.034, 0.03, -0.06, 0.034, 0.105, 0.14, DARK).box(-0.03, 0.01, 0.2, 0.03, 0.06, 0.4, { ...WOOD, c: 0x5a4636, b: 0.012 }).box(-0.027, -0.09, 0.03, 0.027, 0.03, 0.12, { ...BRASS, c: 0x8a979c }); for (const z of [0.16, 0.44]) g.box(-0.038, 0.035, z, 0.038, 0.1, z + 0.022, BRASS);
    stock(-0.05, 0.2, { ...WOOD, c: 0x5a4636 }); grip(0, { ...WOOD, c: 0x5a4636 }); guard(); g.box(-0.035, 0.012, 0.26, 0.035, 0.066, 0.3, R); g.ball(0, 0.112, 0.0, 0.014, 1, GL);
  } else if (id === 'broadside') {
    for (const x of [-0.019, 0.019]) g.at(x, 0.075, 0.1, 0, Math.PI / 2).lathe([[0.017, 0], [0.017, 0.48], [0.026, 0.57], [0.027, 0.58], [0.019, 0.58], [0.015, 0.4]], 12, DARK).end();
    g.box(-0.036, 0.03, -0.05, 0.036, 0.1, 0.12, { ...BRASS, c: 0xc9794a }).box(-0.032, 0.015, 0.2, 0.032, 0.062, 0.46, { ...WOOD, b: 0.012 }); for (const z of [0.16, 0.5]) g.box(-0.041, 0.05, z, 0.041, 0.1, z + 0.025, BRASS);
    stock(-0.04, 0.22); grip(); guard(); g.box(-0.035, 0.012, 0.28, 0.035, 0.066, 0.33, R); g.ball(0, 0.105, 0.0, 0.014, 1, GL); for (let n = 0; n < 4; n++) g.at(0.04, 0.05, -0.03 + n * 0.028).cyl(0, 0, 0, 0.009, 0.009, 0.045, 8, { l: 'plain', c: 0xc5523e }).end();
  } else if (id === 'longsight') {
    g.box(-0.023, 0.02, -0.08, 0.023, 0.08, 0.5, { ...WOOD, b: 0.011 }).box(-0.02, 0.06, -0.06, 0.02, 0.1, 0.18, DARK); barrel(0.16, 0.94, 0.082, 0.0125, DARK); g.at(0, 0.082, 0.88, 0, Math.PI / 2).lathe([[0.013, 0], [0.021, 0.02], [0.021, 0.08], [0.027, 0.1], [0.016, 0.1]], 12, BRASS).end();
    // the brass spyglass on top
    g.at(0, 0.145, -0.07, 0, Math.PI / 2).lathe([[0.015, 0], [0.021, 0.005], [0.021, 0.05], [0.017, 0.06], [0.017, 0.16], [0.023, 0.17], [0.027, 0.29], [0.029, 0.3], [0.0245, 0.3]], 14, BRASS).end(); barrel(0.2, 0.225, 0.145, 0.023, GL); for (const z of [-0.02, 0.14]) g.box(-0.007, 0.09, z, 0.007, 0.13, z + 0.016, DARK);
    stock(-0.07, 0.24); grip(); guard(); g.tube([[0.02, 0.085, -0.02, 0.005], [0.06, 0.07, -0.025, 0.005]], 5, BRASS).ball(0.064, 0.068, -0.026, 0.011, 1, BRASS); for (const z of [0.27, 0.32, 0.37]) g.box(-0.026, 0.016, z, 0.026, 0.09, z + 0.03, WRAP); g.box(-0.027, 0.014, 0.42, 0.027, 0.092, 0.45, R);
  } else if (id === 'sandpiper') {
    g.box(-0.017, 0.06, -0.045, 0.017, 0.105, 0.2, DARK).box(-0.015, 0.03, -0.03, 0.015, 0.062, 0.14, BRASS); barrel(0.18, 0.27, 0.086, 0.011, BRASS); g.at(0, 0.04, -0.01, 0, 0.22).box(-0.018, -0.14, -0.028, 0.018, 0, 0.026, { ...WOOD, b: 0.01 }).box(-0.02, -0.09, -0.03, 0.02, -0.06, 0.028, R).end(); guard(); g.box(-0.003, 0.105, 0.18, 0.003, 0.118, 0.19, GL);
  } else if (id === 'harrier') {
    g.box(-0.022, 0.03, -0.08, 0.022, 0.1, 0.24, DARK).box(-0.026, 0.02, 0.22, 0.026, 0.086, 0.52, { ...WOOD, c: 0x9a6a44, b: 0.011 }); barrel(0.5, 0.8, 0.074, 0.013, DARK); barrel(0.72, 0.8, 0.074, 0.019, BRASS); g.box(-0.005, 0.085, 0.76, 0.005, 0.12, 0.775, BRASS);
    g.at(0, 0.03, 0.12, 0, 0.1).box(-0.016, -0.11, -0.03, 0.016, 0, 0.03, DARK).end(); stock(-0.07, 0.23, { ...WOOD, c: 0x9a6a44 }); grip(0, { ...WOOD, c: 0x9a6a44 }); guard(); g.at(0, 0.14, -0.03, 0, Math.PI / 2).lathe([[0.018, 0], [0.024, 0.01], [0.02, 0.05], [0.02, 0.15], [0.027, 0.19], [0.023, 0.2]], 14, BRASS).end(); barrel(0.162, 0.168, 0.14, 0.022, GL); for (const z of [0.27, 0.45]) g.box(-0.028, 0.018, z, 0.028, 0.09, z + 0.03, R);
  } else if (id === 'thresher') {
    g.box(-0.036, 0.02, -0.08, 0.036, 0.11, 0.26, DARK).box(-0.04, 0.035, 0.0, 0.04, 0.07, 0.18, { ...BRASS, c: 0xc9794a }); for (let n = 0; n < 5; n++) { const a = (n / 5) * 6.2832; barrel(0.24, 0.72, 0.06 + Math.sin(a) * 0.024, 0.009, DARK, 6); g.at(Math.cos(a) * 0.024, 0.06 + Math.sin(a) * 0.024, 0.24, 0, Math.PI / 2).cyl(0, 0, 0, 0.009, 0.009, 0.48, 6, DARK).end(); } for (const z of [0.3, 0.48, 0.68]) barrel(z, z + 0.03, 0.06, 0.042, BRASS, 12);
    g.at(-0.07, 0.0, 0.08, 0, 0, Math.PI / 2).cyl(0, -0.06, 0, 0.085, 0.085, 0.07, 16, { l: 'plain', c: 0x3f7d76, metal: 0.5 }).end(); stock(-0.07, 0.18); grip(); guard(); g.box(-0.012, 0.11, 0.06, 0.012, 0.15, 0.2, WOOD).box(-0.042, 0.015, 0.2, 0.042, 0.115, 0.235, R).box(-0.02, -0.05, 0.27, 0.02, 0.02, 0.33, WOOD);
  } else if (id === 'gannet') {
    g.box(-0.02, 0.03, -0.05, 0.02, 0.075, 0.48, { ...WOOD, b: 0.01 }).box(-0.008, 0.075, 0, 0.008, 0.083, 0.46, BRASS); for (const q of [-1, 1]) g.tube([[0, 0.055, 0.46, 0.014], [q * 0.13, 0.055, 0.45, 0.012], [q * 0.25, 0.055, 0.36, 0.008]], 6, { l: 'plain', c: 0x5fae98, metal: 0.5 }).tube([[q * 0.25, 0.06, 0.36, 0.003], [0, 0.08, 0.1, 0.003]], 4, { l: 'plain', c: 0xf4ead2 });
    g.at(0, 0.092, 0.1, 0, Math.PI / 2).cyl(0, 0, 0, 0.006, 0.006, 0.4, 6, WOOD).lathe([[0.012, 0.4], [0, 0.45]], 6, DARK).end(); stock(-0.04, 0.2); grip(); guard(); g.box(-0.024, 0.026, 0.2, 0.024, 0.078, 0.24, R); barrel(-0.02, 0.1, 0.125, 0.014, BRASS); barrel(0.098, 0.103, 0.125, 0.012, GL);
  } else if (id === 'curlew') {
    // long and lean: three short barrels round one
    g.box(-0.022, 0.03, -0.08, 0.022, 0.1, 0.2, DARK).box(-0.025, 0.05, -0.04, 0.025, 0.08, 0.14, { ...BRASS, c: 0x5fae98 }).box(-0.023, 0.02, 0.2, 0.023, 0.084, 0.5, { ...WOOD, c: 0x6f4630, b: 0.011 });
    for (const [x, y] of [[0, 0.088], [-0.012, 0.067], [0.012, 0.067]]) barrel(0.48, 0.72, y, 0.0085, DARK, 8);
    for (const z of [0.52, 0.62, 0.7]) barrel(z, z + 0.018, 0.074, 0.026, BRASS, 12);
    g.at(0, 0.03, 0.1, 0, 0.32).box(-0.015, -0.13, -0.024, 0.015, 0, 0.024, { l: 'plain', c: 0x5fae98, metal: 0.5, b: 0.006 }).end();
    stock(-0.07, 0.21, { ...WOOD, c: 0x6f4630 }); grip(0, { ...WOOD, c: 0x6f4630 }); guard();
    g.box(-0.026, 0.016, 0.25, 0.026, 0.088, 0.275, R).box(-0.026, 0.016, 0.44, 0.026, 0.088, 0.465, R).box(-0.006, 0.1, -0.02, 0.006, 0.12, 0.16, DARK);
    g.at(0, 0.142, 0.03, 0, Math.PI / 2).lathe([[0.019, 0], [0.023, 0.004], [0.023, 0.07], [0.019, 0.074]], 12, DARK).end(); barrel(0.094, 0.098, 0.142, 0.0185, GL, 12);
  } else if (id === 'bosun') {
    g.box(-0.018, 0.045, -0.05, 0.018, 0.115, 0.1, DARK).at(0, 0.088, 0.0, 0, Math.PI / 2).lathe([[0, 0], [0.034, 0], [0.037, 0.008], [0.037, 0.075], [0.032, 0.085], [0, 0.085]], 6, { ...BRASS, c: 0xc9794a }).end();
    barrel(0.08, 0.34, 0.1, 0.0155, DARK, 12); barrel(0.1, 0.33, 0.073, 0.008, DARK, 8); barrel(0.325, 0.36, 0.1, 0.021, BRASS, 12);
    g.box(-0.004, 0.115, 0.325, 0.004, 0.137, 0.34, BRASS).at(0, 0.11, -0.05, 0, -0.5).box(-0.006, 0, -0.012, 0.006, 0.04, 0.008, BRASS).end();
    g.tube([[0, 0.05, -0.03, 0.02], [0, -0.01, -0.06, 0.021], [0, -0.08, -0.062, 0.024], [0, -0.115, -0.035, 0.019]], 9, WOOD).tube([[0, -0.06, -0.063, 0.0255], [0, -0.075, -0.062, 0.026]], 9, R); guard();
  } else if (id === 'lobber') {
    g.at(0, 0.08, 0.08, 0, Math.PI / 2).lathe([[0.055, 0], [0.062, 0.02], [0.05, 0.05], [0.048, 0.34], [0.062, 0.42], [0.066, 0.44], [0.05, 0.44], [0.043, 0.2]], 18, { ...BRASS, c: 0xc9794a }).end(); g.at(0, 0.05, 0.04, 0, Math.PI / 2).lathe([[0, -0.06], [0.07, -0.05], [0.078, 0], [0.07, 0.05], [0, 0.06]], 8, DARK).end();
    g.box(-0.03, 0.0, 0.18, 0.03, 0.04, 0.4, { ...WOOD, b: 0.01 }); for (const z of [0.16, 0.38]) g.at(0, 0.08, z, 0, Math.PI / 2).lathe([[0.05, 0], [0.058, 0.003], [0.058, 0.025], [0.05, 0.028]], 18, z > 0.2 ? GL : DARK).end(); stock(-0.02, 0.2); grip(); guard(); g.box(-0.032, -0.002, 0.26, 0.032, 0.044, 0.31, R);
  }
  return whole(g);
}
/** the boarding axe everyone lands with, tools for mending, jars, and the builder's roll */
export function itemGeo(id: string): THREE.BufferGeometry {
  const g = new Geo();
  if (id === 'axe') {
    g.tube([[0, 0, -0.1, 0.017], [0, 0.008, 0.16, 0.0155], [0, 0, 0.5, 0.017]], 8, { l: 'wood', c: 0xa86a42 }); for (let n = 0; n < 4; n++) g.box(-0.02, -0.02, -0.07 + n * 0.03, 0.02, 0.02, -0.05 + n * 0.03, { l: 'cloth', c: n & 1 ? 0xf4ead2 : 0xe8693a, b: 0.006 });
    g.box(-0.028, -0.045, 0.44, 0.028, 0.05, 0.53, { ...BRASS, c: 0xc9794a, b: 0.01 });
    const B = (s: number) => { const p: Paint = { l: 'plate', c: 0xc9d3d6, metal: 0.75 }, a = [[0.02, 0.05, 0.455], [0.02, 0.05, 0.515], [0.0, 0.235, 0.57], [0.0, 0.215, 0.4]].map((q) => [q[0] * s, q[1], q[2]]); s > 0 ? g.quad(a[0], a[3], a[2], a[1], p) : g.quad(a[0], a[1], a[2], a[3], p); };
    B(1); B(-1); g.quad([0.02, 0.05, 0.515], [0, 0.235, 0.57], [-0.02, 0.05, 0.515], [0, 0.04, 0.515], { l: 'plate', c: 0x9aa6aa, metal: 0.6 }); g.quad([-0.02, 0.05, 0.455], [0, 0.215, 0.4], [0.02, 0.05, 0.455], [0, 0.04, 0.455], { l: 'plate', c: 0x9aa6aa, metal: 0.6 });
    g.tube([[0, -0.04, 0.485, 0.02], [0, -0.13, 0.475, 0.013], [0, -0.17, 0.42, 0.003]], 7, { l: 'plate', c: 0xc9d3d6, metal: 0.75 });
  } else if (id === 'tonic' || id === 'dram' || id === 'flagon') {
    const s = id === 'tonic' ? 1 : id === 'flagon' ? 1.3 : 0.68, c = ITEMS[id].c;
    g.at(0, -0.05, 0, 0, 0, 0, s).lathe([[0, 0], [0.05, 0], [0.058, 0.02], [0.058, 0.09], [0.04, 0.125], [0.021, 0.145], [0.021, 0.18], [0.027, 0.185], [0.027, 0.2], [0, 0.2]], 14, (i) => (i < 5 ? { l: 'plain', c, glow: 0.5, metal: 0.3 } : { l: 'plain', c: 0xdff3f2, metal: 0.3 })).cyl(0, 0.195, 0, 0.018, 0.02, 0.04, 8, { l: 'bark', c: 0xc99a66 }).lathe([[0.0585, 0.035], [0.061, 0.04], [0.061, 0.075], [0.0585, 0.08]], 14, WRAP).end();
  } else if (id === 'wraps') g.at(0, 0, 0, 0, 0, Math.PI / 2).lathe([[0, -0.05], [0.045, -0.05], [0.05, -0.045], [0.05, 0.045], [0.045, 0.05], [0, 0.05]], 14, WRAP).lathe([[0.0505, -0.012], [0.053, 0], [0.0505, 0.012]], 14, { l: 'plain', c: 0xd9402f }).end().box(-0.04, -0.06, 0.02, 0.04, -0.045, 0.09, WRAP);
  else if (id === 'broth') g.at(0, -0.06, 0).lathe([[0, 0], [0.07, 0], [0.09, 0.03], [0.092, 0.1], [0.085, 0.115], [0.092, 0.12], [0.078, 0.12], [0.07, 0.1], [0, 0.1]], 16, (i) => (i > 6 ? { l: 'plain', c: 0xe8893a, glow: 0.15 } : { ...BRASS, c: 0xc9794a })).tube([[-0.09, 0.1, 0, 0.006], [-0.07, 0.19, 0, 0.006], [0.07, 0.19, 0, 0.006], [0.09, 0.1, 0, 0.006]], 6, DARK).end();
  else if (id === 'jar' || id === 'updraft') g.at(0, -0.05, 0).lathe([[0, 0], [0.048, 0], [0.056, 0.02], [0.056, 0.09], [0.045, 0.11]], 14, { l: 'plain', c: ITEMS[id].c, glow: 1.2 }).lathe([[0.045, 0.108], [0.052, 0.112], [0.052, 0.14], [0, 0.145]], 14, BRASS).lathe([[0.057, 0.03], [0.06, 0.035], [0.057, 0.04]], 14, DARK).lathe([[0.057, 0.075], [0.06, 0.08], [0.057, 0.085]], 14, DARK).end();
  else if (id === 'gale') g.at(0, -0.05, 0).lathe([[0, 0], [0.045, 0], [0.06, 0.05], [0.045, 0.1]], 14, { l: 'plain', c: 0xe9f4ff, glow: 0.9 }).lathe([[0.045, 0.098], [0.05, 0.102], [0.05, 0.13], [0, 0.135]], 14, BRASS).end().tube([[0.062, 0.0, 0, 0.005], [0, 0.02, 0.062, 0.005], [-0.062, 0.035, 0, 0.005], [0, 0.05, -0.062, 0.005]], 5, { l: 'plain', c: 0x3aa0e0, glow: 0.6 });
  else if (id === 'spring' || id === 'thorn') trapGeo(g, id, 0.16);
  else if (id === 'bush') { for (let n = 0; n < 9; n++) g.ball(Math.cos(n * 2.4) * 0.06 * (n % 3), -0.02 + (n % 4) * 0.035, Math.sin(n * 2.4) * 0.06 * (n % 3), 0.06, 1, { l: 'leaves', c: n & 1 ? 0x6fa04a : 0x86b45a }, undefined, true); }
  else if (id === 'rod') g.tube([[0, 0, -0.15, 0.016], [0, 0.02, 0.4, 0.011], [0, 0.12, 1.1, 0.006], [0, 0.22, 1.5, 0.003]], 7, { l: 'wood', c: 0xc99a66 }).tube([[0, 0.22, 1.5, 0.002], [0, -0.5, 1.55, 0.002]], 3, WRAP).ball(0, -0.52, 1.55, 0.03, 1, { l: 'plain', c: 0xe0432e }).at(0.02, -0.04, 0.02, 0, 0, Math.PI / 2).cyl(0, -0.03, 0, 0.04, 0.04, 0.05, 12, BRASS).end();
  else if (id === 'sprat' || id === 'bream') { const c = ITEMS[id].c; g.ball(0, 0, 0, [0.045, id === 'bream' ? 0.085 : 0.055, 0.15], 2, { l: 'plain', c, metal: 0.35, glow: id === 'bream' ? 0.25 : 0 }).tri([0, 0, -0.13], [0, 0.08, -0.23], [0, -0.08, -0.23], { l: 'plain', c }, [[0, 0], [1, 1], [1, 0]]).tri([0, -0.08, -0.23], [0, 0.08, -0.23], [0, 0, -0.13], { l: 'plain', c }, [[0, 0], [1, 1], [1, 0]]); for (const x of [-0.035, 0.035]) g.ball(x, 0.02, 0.1, 0.012, 0, { l: 'plain', c: 0x1a1a1a }); }
  else if (id === 'nest') { g.at(0, -0.05, 0).lathe([[0, 0], [0.05, 0], [0.058, 0.02], [0.058, 0.1], [0.045, 0.12]], 14, { l: 'wood', c: 0xd29a5c }).lathe([[0.045, 0.118], [0.052, 0.122], [0.052, 0.15], [0, 0.155]], 14, BRASS).end(); for (let n = 0; n < 8; n++) { const a = (n * Math.PI) / 4; g.box(Math.cos(a) * 0.05 - 0.01, 0.1, Math.sin(a) * 0.05 - 0.01, Math.cos(a) * 0.05 + 0.01, 0.15, Math.sin(a) * 0.05 + 0.01, { l: 'wood', c: 0x9a6a42 }); } }
  else if (id === 'flare') g.at(0, -0.12, 0).lathe([[0, 0], [0.024, 0], [0.026, 0.01], [0.026, 0.22], [0.02, 0.24], [0, 0.245]], 12, (i) => (i < 4 ? { l: 'cloth', c: 0xd9402f } : { l: 'plain', c: 0xffd27a, glow: 1.6 })).lathe([[0.0265, 0.05], [0.029, 0.055], [0.029, 0.085], [0.0265, 0.09]], 12, BRASS).lathe([[0.0265, 0.15], [0.0275, 0.15], [0.0275, 0.18], [0.0265, 0.18]], 12, { l: 'plain', c: 0xf4ead2 }).end();
  else if (id === 'grapnel') { g.tube([[0, 0, -0.08, 0.016], [0, 0, 0.2, 0.016]], 8, DARK).ball(0, 0, 0.2, 0.03, 1, BRASS); for (let n = 0; n < 4; n++) { const a = (n * Math.PI) / 2, c = Math.cos(a), q = Math.sin(a); g.tube([[0, 0, 0.2, 0.012], [c * 0.09, q * 0.09, 0.25, 0.012], [c * 0.13, q * 0.13, 0.17, 0.009], [c * 0.135, q * 0.135, 0.12, 0.002]], 6, BRASS); } for (let n = 0; n < 5; n++) g.at(0, -0.07, -0.02 + n * 0.02).cyl(0, 0, 0, 0.045, 0.045, 0.012, 10, { l: 'cloth', c: 0xd9b777 }).end(); }
  else if (id === 'plan') g.at(0, 0, 0.1).box(-0.16, -0.005, -0.11, 0.16, 0, 0.11, { l: 'cloth', c: 0x2f6f9c }).at(-0.16, 0, 0, 0, Math.PI / 2).cyl(0, -0.12, 0, 0.014, 0.014, 0.24, 8, WOOD).end().at(0.16, 0, 0, 0, Math.PI / 2).cyl(0, -0.12, 0, 0.014, 0.014, 0.24, 8, WOOD).end().end();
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
/** the kite overhead: a stubby delta of sailcloth on spars, tail ribbons streaming */
export function kiteGeo(c1: number, c2: number): THREE.BufferGeometry {
  const g = new Geo(), n = 8;
  const P = (u: number, v: number, o = 0) => { const s = Math.abs(u); return [u * 2.3, 1.15 - s * s * 0.5 + Math.sin(v * Math.PI) * 0.2 * (1 - s * 0.4) + o, 0.95 - s * 0.95 - v * (1.45 - s * 0.95)]; };
  for (let a = 0; a < n; a++) for (let b = 0; b < 4; b++) {
    const u0 = (a / n) * 2 - 1, u1 = ((a + 1) / n) * 2 - 1, v0 = b / 4, v1 = (b + 1) / 4, c = (a + (b > 2 ? 1 : 0)) % 2 ? c1 : b > 2 ? c2 : a === 3 || a === 4 ? c2 : c1, p: Paint = { l: 'cloth', c, sway: 0.1 };
    g.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), p); g.quad(P(u0, v1, -0.015), P(u1, v1, -0.015), P(u1, v0, -0.015), P(u0, v0, -0.015), { ...p, c: c2 });
  }
  const S: Paint = { l: 'wood', c: 0xc99a66 };
  for (const s of [-1, 1]) g.tube([[0, 1.12, 0.98, 0.02], [s * 1.2, 0.98, 0.47, 0.018], [s * 2.3, 0.64, 0, 0.013]], 6, S).tube([[s * 0.28, 0.12, 0.1, 0.009], [s * 0.75, 1.08, 0.3, 0.007]], 5, { l: 'thatch', c: 0xd9b777 });
  g.tube([[0, 1.13, 0.98, 0.02], [0, 1.28, 0.2, 0.018], [0, 1.13, -0.5, 0.014]], 6, S).tube([[-0.42, 0.1, 0.1, 0.019], [0.42, 0.1, 0.1, 0.019]], 8, { l: 'cloth', c: 0x6b4330 });
  for (const s of [-0.55, 0, 0.55]) for (let q = 0; q < 6; q++) { const z = -0.5 - q * 0.28, w = 0.05, y = 1.08 - q * 0.07; for (const f of [0, 1]) { const A = [[s - w, y, z], [s + w, y, z], [s + w, y - 0.07, z - 0.28], [s - w, y - 0.07, z - 0.28]], p: Paint = { l: 'cloth', c: q % 2 ? c2 : c1, sway: 0.5 + q * 0.9 }; f ? g.quad(A[0], A[1], A[2], A[3], p) : g.quad(A[3], A[2], A[1], A[0], p); } }
  return whole(g);
}
