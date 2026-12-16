/**
 * Every vehicle in Coral Bay: what it is called, how it goes, the colours it comes in, and how often it is seen in each
 * part of town (traffic and parked cars both draw from this). The models: kiln/saltwater/cars.sources.json.
 */

export interface CarSpec {
  name: string;
  /** top speed m/s, acceleration m/s², grip */
  vmax: number;
  accel: number;
  grip: number;
  mass: number;
  paints: number[];
  /** how willingly the tail steps out (1 = an ordinary car) */
  drifty?: number;
}

const PLAIN = [0xe9e7e2, 0xe9e7e2, 0x8a8f96, 0x9aa3ad, 0x0d0d0f, 0x1b1c1f, 0x1d2a3a, 0x6b1f22, 0x2f3236, 0xc7b89a];
const BRIGHT = [0xd8262f, 0xf2f2f2, 0x111214, 0x1f5fd6, 0xf5b700, 0x00a090, 0xff6a1a];
const OLD = [0x7fb7b2, 0xe8dcc0, 0xa83226, 0x2f5d4a, 0xd9a441, 0x24385c, 0xf0ede6, 0x111214];
const WORK = [0xf2f2f2, 0xf2f2f2, 0xd9d9d6, 0x1f4e79, 0xb3261e];
const own = [0xffffff];

export const CAR_SPECS: Record<string, CarSpec> = {
  // ---- what most people drive
  sedan: { name: 'Kiri S', vmax: 54, accel: 7.8, grip: 7.4, mass: 1400, paints: PLAIN },
  sovereign: { name: 'Regent', vmax: 62, accel: 8.6, grip: 7.4, mass: 1850, paints: [0x0d0d0f, 0x1d2a3a, 0xe9e7e2, 0x8a8f96, 0x3b1220] },
  compact: { name: 'Ace', vmax: 47, accel: 7.0, grip: 7.2, mass: 1150, paints: [0x7fc8c4, 0xb3261e, 0xe9e7e2, 0x2f6f9f, 0x8a8f96, 0xff8a3d, 0x0d0d0f] },
  hatch: { name: 'Milano', vmax: 60, accel: 8.8, grip: 8.2, mass: 1080, paints: [0x2f7f86, 0xd8262f, 0xf2f2f2, 0x1a1a1c, 0x3a6ea5] },
  sigil: { name: 'Sigil', vmax: 58, accel: 8.4, grip: 8.0, mass: 1300, paints: PLAIN },
  suv: { name: 'Urban', vmax: 49, accel: 7.0, grip: 6.4, mass: 1700, paints: PLAIN },
  fortress: { name: 'Fortress', vmax: 58, accel: 9.0, grip: 6.8, mass: 2500, paints: [0x0d0d0f, 0xf2f2f2, 0x2f3236, 0x5c1a22, 0x1d2a3a] },
  offroad: { name: 'Gator 4x4', vmax: 50, accel: 7.4, grip: 6.8, mass: 2000, paints: [0x4d5a3c, 0xc7b89a, 0x2f3236, 0xb3261e, 0xf2f2f2] },
  minivan: { name: 'Pelican', vmax: 46, accel: 6.4, grip: 6.2, mass: 2000, paints: PLAIN },
  pickup: { name: 'Conquer', vmax: 50, accel: 7.0, grip: 6.2, mass: 2100, paints: [0xb3261e, 0xe9e7e2, 0x2f3236, 0x1f4e79, 0x7c6a4f, 0x8a6a3a] },
  // ---- the old ones that will not die in the sun
  fleet: { name: 'Fairheaven LT', vmax: 50, accel: 7.0, grip: 6.4, mass: 1800, paints: [0x6d7a6b, 0x8a6a4a, 0xe8dcc0, 0x1d2a3a, 0x6b1f22, 0xb7b2a4] },
  town: { name: 'Riverside', vmax: 50, accel: 7.0, grip: 6.2, mass: 1750, paints: [0x0f1c26, 0x6b1f22, 0xe8dcc0, 0x8a8f96, 0x24452f] },
  negotiator: { name: 'Negotiator', vmax: 52, accel: 7.2, grip: 6.2, mass: 1800, paints: [0x24452f, 0x7a5a34, 0xe8dcc0, 0x3a4a5c, 0x6b1f22] },
  retro: { name: "Kiri '86", vmax: 52, accel: 7.6, grip: 7.2, mass: 1150, paints: [0xa3161c, 0xe9e7e2, 0x1f4e79, 0xb7b2a4, 0x24452f] },
  wagon: { name: 'Fairheaven SW', vmax: 50, accel: 7.0, grip: 6.4, mass: 1850, paints: [0x1f6f7a, 0x7a5a34, 0xe8dcc0, 0x8a8f96, 0x6b1f22] },
  sialia: { name: 'Sialia Wagon', vmax: 50, accel: 7.4, grip: 7.0, mass: 1050, paints: OLD },
  lasley: { name: 'Lasley', vmax: 44, accel: 7.4, grip: 8.2, mass: 680, paints: [0xa3161c, 0x0f3d2a, 0xe8dcc0, 0x7fb7b2, 0x111214, 0xf5b700] },
  panel: { name: 'Miner Van', vmax: 44, accel: 6.2, grip: 6.4, mass: 1100, paints: [0xf0a020, 0xe8dcc0, 0x7fb7b2, 0xa83226] },
  jeep: { name: 'Bokaroo', vmax: 48, accel: 7.2, grip: 6.4, mass: 1600, paints: [0x7fb7b2, 0xc8602a, 0xe8dcc0, 0x3d5a3c, 0x111214, 0x2f5d8c] },
  ranger: { name: 'Eugene MK6', vmax: 46, accel: 7.2, grip: 6.4, mass: 1700, paints: [0xd9a441, 0x4d5a3c, 0xa83226, 0xe8dcc0] },
  wedge: { name: 'Colby Electric', vmax: 24, accel: 4.4, grip: 6.4, mass: 600, paints: own },
  minnow: { name: 'Minnow', vmax: 38, accel: 6.2, grip: 7, mass: 780, paints: [0xffd23f, 0x7fc8c4, 0xf4a7b9, 0xd8262f, 0xf2f2f2, 0x111214] },
  cart: { name: 'Club Cart', vmax: 14, accel: 3.4, grip: 6.4, mass: 420, paints: [0x1f6f4a, 0xf2f2f2, 0x2457c5, 0xd8262f] },
  // ---- the fun ones
  coupe: { name: 'Libeccio V6', vmax: 66, accel: 9.8, grip: 8.2, mass: 1400, paints: BRIGHT },
  sports: { name: 'Roadster', vmax: 72, accel: 10.4, grip: 9.6, mass: 950, paints: [0xa9aeb5, 0xff2d55, 0x00b3a4, 0xffd23f, 0x111111, 0xf2f2f2] },
  roadster: { name: 'Stingray RS', vmax: 80, accel: 11.2, grip: 9.8, mass: 1350, paints: [0xd8262f, 0xffd23f, 0x111111, 0xf2f2f2, 0x7a3cff, 0x1f8fff] },
  muscle: { name: 'Phoenix 455', vmax: 80, accel: 11, grip: 7.6, mass: 1650, drifty: 1.3, paints: [0xf26a1b, 0x0f1012, 0xe8e6e1, 0x1c3f94, 0x2d5e3a, 0xb3122e] },
  classic: { name: "Sanremo '70", vmax: 74, accel: 10.2, grip: 7.2, mass: 1550, drifty: 1.8, paints: [0x6a1b9a, 0x2d5e3a, 0xf5b700, 0x6b1f22, 0x1c3f94, 0x0f1012] },
  gt: { name: 'Exterminator', vmax: 80, accel: 11.2, grip: 8.4, mass: 1520, drifty: 1.5, paints: [0xd0101c, 0xf2f2f2, 0x111214, 0x1c3f94, 0xf5b700] },
  drift: { name: 'Tiara GT', vmax: 72, accel: 10.2, grip: 8.2, mass: 1000, drifty: 1.7, paints: own },
  rally: { name: 'Asti Stradale', vmax: 70, accel: 11, grip: 9.2, mass: 1250, drifty: 1.35, paints: [0xb3122e, 0xf2f2f2, 0x1c3f94, 0x111214, 0xf5b700] },
  ta: { name: 'MV6 Wide', vmax: 78, accel: 12, grip: 10.2, mass: 1050, drifty: 1.2, paints: own },
  lowrider: { name: "Duntov '57", vmax: 62, accel: 9, grip: 6.8, mass: 1400, drifty: 1.4, paints: [0x111214, 0xb3122e, 0x7fd0cc, 0xf0ede6, 0x1f4ed8, 0xe07a1f] },
  hotrod: { name: "Coupe '33", vmax: 70, accel: 11.5, grip: 7, mass: 1150, drifty: 1.5, paints: [0x101a40, 0xb3122e, 0x111214, 0xe07a1f, 0x6a1b9a] },
  hopper: { name: 'Lightbody Lifted', vmax: 64, accel: 10.4, grip: 7.4, mass: 1900, drifty: 1.4, paints: [0xc8602a, 0xf2f2f2, 0x1c3f94, 0x111214, 0x39823a] },
  monster: { name: 'Gator Crusher', vmax: 52, accel: 10.5, grip: 8, mass: 4600, drifty: 1.2, paints: [0x39d353, 0xff3b2f, 0x7a3cff, 0x1f8fff, 0xff9f1c] },
  limo: { name: 'Riverside Stretch', vmax: 50, accel: 6.2, grip: 6.4, mass: 2900, paints: [0x0d0d0f, 0xf2f2f2, 0x0d0d0f] },
  // ---- the dear ones
  tarpon: { name: 'Hazer Turbo', vmax: 88, accel: 11.5, grip: 10.6, mass: 1300, paints: [0xb4b9bf, 0xb4b9bf, 0x0f1012, 0xa50f1a, 0x0e2c5a] },
  mako: { name: 'Saba V12', vmax: 106, accel: 14.2, grip: 12.2, mass: 1350, paints: [0xf2b705, 0x111214, 0xf2f2f2, 0xff5d1f, 0x2b1b6b, 0x2fae4a] },
  barracuda: { name: 'Sqarebird LM', vmax: 104, accel: 14, grip: 12.8, mass: 820, drifty: 1.15, paints: [0xf2f2f2, 0xd8262f, 0x1f8fff, 0xf5b700] },
  stiletto: { name: 'Stiletto', vmax: 94, accel: 12.5, grip: 11.5, mass: 1380, paints: [0x1f8fff, 0xe8e6e1, 0x111214, 0xc8102e, 0xf2b705, 0x2f6f4f] },
  vortex: { name: 'Vortex', vmax: 102, accel: 13.5, grip: 12, mass: 1320, paints: [0xf2b705, 0x111214, 0x7a3cff, 0x1f8fff, 0xe8e6e1, 0xc8102e] },
  // ---- the ones that are working
  taxi: { name: 'Canyon Cab', vmax: 50, accel: 7.2, grip: 6.6, mass: 1750, paints: own },
  van: { name: 'Shvan', vmax: 44, accel: 6, grip: 5.8, mass: 2300, paints: [0xf2f2f2, 0x7a2d1c, 0x1f4e79, 0x111214, 0x9a7b4f] },
  post: { name: 'Post Van', vmax: 42, accel: 5.8, grip: 5.8, mass: 2600, paints: own },
  creme: { name: 'Croissant Van', vmax: 36, accel: 5, grip: 5.6, mass: 2000, paints: own },
  utility: { name: 'Service Truck', vmax: 46, accel: 6.2, grip: 6, mass: 2700, paints: own },
  boxtruck: { name: 'LCT Box Truck', vmax: 38, accel: 4.6, grip: 5.6, mass: 5200, paints: WORK },
  flatbed: { name: 'LCT 3000', vmax: 38, accel: 4.6, grip: 5.6, mass: 5000, paints: WORK },
  garbage: { name: 'Refuse Truck', vmax: 32, accel: 4, grip: 5.6, mass: 9500, paints: own },
  tow: { name: 'Tow Truck', vmax: 42, accel: 5.8, grip: 5.8, mass: 5200, paints: own },
  bus: { name: 'City Bus', vmax: 32, accel: 3.8, grip: 5.8, mass: 11500, paints: own },
  schoolbus: { name: 'School Bus', vmax: 32, accel: 3.8, grip: 5.8, mass: 9000, paints: own },
  police: { name: 'Cop Cruiser', vmax: 62, accel: 9.4, grip: 8.0, mass: 1800, paints: own },
  medic: { name: 'Ambulance', vmax: 52, accel: 8, grip: 6.4, mass: 3200, paints: own },
  firetruck: { name: 'Engine 33', vmax: 42, accel: 5.8, grip: 6, mass: 12500, paints: own },
  bulwark: { name: 'Bulwark', vmax: 46, accel: 7, grip: 6.6, mass: 7500, paints: [0x23272b, 0x3a4636, 0x1b2438] },
};

/** how many of each there are: everywhere, then more (or fewer) in some parts of town; and whether it parks at the kerb */
const COMMON: Record<string, number> = {
  sedan: 9, sovereign: 4, compact: 7, hatch: 5, sigil: 6, suv: 8, fortress: 4, offroad: 3, minivan: 4, pickup: 5, fleet: 2.5, town: 2.5, negotiator: 2, retro: 3, wagon: 2, sialia: 1.4, lasley: 1.2, panel: 0.6, jeep: 1.4, ranger: 0.8, wedge: 0.25, minnow: 1.6,
  coupe: 3, sports: 1.6, roadster: 1.6, muscle: 1.6, classic: 1, gt: 1.6, drift: 0.9, rally: 0.9, ta: 0.5, lowrider: 0.8, hotrod: 0.4, hopper: 0.7, limo: 0.4, tarpon: 0.6, mako: 0.25, stiletto: 0.35, vortex: 0.25,
  taxi: 3, van: 2.4, post: 0.7, creme: 0.3, utility: 0.8, boxtruck: 1.2, flatbed: 0.7, garbage: 0.4, tow: 0.4, bus: 1.6, schoolbus: 0.3, medic: 0.25, firetruck: 0.12, monster: 0.06, bulwark: 0.12, barracuda: 0.05,
};
const ZONES: Record<string, Record<string, number>> = {
  deco: { limo: 1.4, tarpon: 2, mako: 1.4, stiletto: 1.8, vortex: 1.2, roadster: 4, sports: 4, lowrider: 3, classic: 2.4, hotrod: 1.2, taxi: 7, cart: 1.4, boxtruck: 0.3, pickup: 2, barracuda: 0.2 },
  island: { taxi: 4, cart: 0.8, roadster: 2.4, lasley: 2 },
  downtown: { taxi: 9, bus: 3.4, sovereign: 8, fortress: 6, limo: 1, boxtruck: 1.6, jeep: 0.5 },
  calle: { classic: 1.8, lowrider: 1.8, fleet: 5, town: 4, negotiator: 4, wagon: 3.4, bus: 2.6, creme: 0.8, panel: 1.2, retro: 5 },
  suburb: { minivan: 8, schoolbus: 1.2, wagon: 4, pickup: 7, bus: 0.8, taxi: 1, garbage: 0.8 },
  grove: { minivan: 5, sialia: 2.4, jeep: 2.4, lasley: 2 },
  estate: { sovereign: 8, tarpon: 1.8, mako: 1, vortex: 1, limo: 1.2, boxtruck: 0.2 },
  port: { boxtruck: 9, flatbed: 8, tow: 2, utility: 4, pickup: 8, van: 6, limo: 0, sports: 0.3, bus: 0.5 },
  airport: { taxi: 12, bus: 4, boxtruck: 3, utility: 3 },
  swamp: { pickup: 9, hopper: 3, ranger: 3, offroad: 5, taxi: 0.3, bus: 0.3 }, glades: { pickup: 9, hopper: 4, ranger: 3, monster: 0.6, taxi: 0.2, bus: 0 },
  key: { jeep: 4, cart: 1, pickup: 5, ranger: 2, bus: 0.6 },
};
const NOPARK = new Set(['bus', 'schoolbus', 'garbage', 'firetruck', 'bulwark', 'monster', 'limo', 'tow', 'boxtruck', 'flatbed', 'medic', 'cart', 'barracuda']);
const tables = new Map<string, [string, number][]>();
/** a vehicle for this part of town; `k` is a random number 0..1 */
export function pickCar(zone: string, k: number, parked = false): string {
  const key = zone + (parked ? '*' : '');
  let t = tables.get(key);
  if (!t) {
    let sum = 0;
    t = Object.entries({ ...COMMON, ...(ZONES[zone] ?? {}) }).filter(([n]) => !parked || !NOPARK.has(n)).map(([n, w]) => [n, (sum += w)] as [string, number]);
    for (const e of t) e[1] /= sum;
    tables.set(key, t);
  }
  return t.find(([, w]) => k <= w)?.[0] ?? 'sedan';
}
