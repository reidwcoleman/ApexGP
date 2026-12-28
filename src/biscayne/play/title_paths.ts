/** The flights behind the title as plain numbers, so that tools/biscayne/title_test.mjs can check them against every tree, wall and pole of the map. Metres, seconds; yaw 0 = south */
export interface Spot { x: number; y: number; z: number; yaw: number }
export interface Frame { p: number[]; to: number[]; fov: number; /** share of the distance the aim goes left, so that the subject stands right */ aside: number }
export interface Shot { name: string; /** the hour it plays in; none = the player's own */ hour?: number; /** s until the camera has come down to the car; how long it lasts */ arrive: number; length: number; /** what the city is loaded round, when it is not the car */ focus?: [number, number]; at(t: number, car: Spot): Frame }
/** Ocean Drive & 10th St, looking south */ export const HOME: Spot = { x: 2937, y: 1.75, z: -358, yaw: -.19 };
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * t * (t * (t * 6 - 15) + 10); }, mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
/** a place in the car's frame: ahead, left, up */ const from = (c: Spot, f: number, l: number, u: number) => [c.x + Math.sin(c.yaw) * f + Math.cos(c.yaw) * l, c.y + u, c.z + Math.cos(c.yaw) * f - Math.sin(c.yaw) * l];
export const SHOTS: Shot[] = [
  { name: 'down Ocean Drive to the car', arrive: 9, length: 34, at(t, c) {
    // over the middle of the street, between the palms and the hotels, sinking to the car's nose; then slowly round it
    const k = ease(t / 9), q = 1 - k, a = .50 + .16 * Math.sin((t - 9) * .11), d = 6.9, end = from(c, Math.cos(a) * d + .2, Math.sin(a) * d, .78 + .16 * Math.sin((t - 9) * .07)), top = from(c, 150, 1.2, 30), mid = from(c, 42, 1.0, 3.6), p = top.map((v, i) => v * q * q + mid[i] * 2 * q * k + end[i] * k * k); return { p, to: mix(from(c, -60, 0, 9), from(c, .2, 0, .62), Math.min(1, k * 1.25)), fov: 34 + 18 * q, aside: .2 * k };
  } },
  { name: 'the skyline over the bay at dusk', hour: 18.74, arrive: 0, length: 17, focus: [-2250, 1100], at(t) { const k = t / 17, p = mix([-1650, 3.4, 1470], [-1990, 7.5, 1010], k); return { p, to: mix([-3150, 105, 1330], [-3150, 92, 760], k), fov: 44, aside: .1 }; } },
  { name: 'neon on Ocean Drive', hour: 20.6, arrive: 0, length: 17, at(t, c) { const k = t / 17; return { p: from(c, 74 - 36 * k, .4, 3.7 + .3 * k) /* (over the roofs of the cars that go by) */, to: from(c, 20 - 36 * k, -15, 7.2), fov: 50, aside: .06 }; } },
];
/** the house in Key Largo (docs/biscayne/HOUSE.md): its own frame, x along the shore to the north-east, z inland, the bay at -z */ export const HOUSE = { x: -2934.78, y: 1.3, z: 5769.57, yaw: .624 };
const lot = (x: number, y: number, z: number) => [HOUSE.x + x * Math.cos(HOUSE.yaw) + z * Math.sin(HOUSE.yaw), HOUSE.y + y, HOUSE.z - x * Math.sin(HOUSE.yaw) + z * Math.cos(HOUSE.yaw)];
/** before the first chapter is over the title stands there */
export const KEYS: Shot[] = [
  { name: 'in from the bay, round the house, to the truck', arrive: 11, length: 36, at(t) { const k = ease(t / 11), q = 1 - k, a = .16 * Math.sin((t - 11) * .09), top = lot(-10, 13, -120), mid = lot(13, 25, -4), end = lot(9.7 + 2.5 * a, 1.55 + .3 * Math.sin((t - 11) * .07), 26 - 1.2 * a), p = top.map((v, i) => v * q * q + mid[i] * 2 * q * k + end[i] * k * k); /* over the water, round the house, behind the truck: past it to the bay and the city */ return { p, to: mix(lot(0, 3, 6), lot(4.6, 2.5, 8), Math.min(1, k * 1.1)), fov: 50, aside: .16 * k }; } },
  { name: 'from the dock to the city at dusk', hour: 18.72, arrive: 0, length: 17, at(t) { const k = t / 17; return { p: mix(lot(-1.2, 2.1, -20), lot(-1.6, 2.6, -31), k), to: mix([-3050, 62, 1500], [-3000, 58, 1500], k), fov: 30, aside: .08 }; } },
  { name: 'along the long bridge', hour: 17.7, arrive: 0, length: 17, focus: [-2060, 4060], at(t) { const k = t / 17; return { p: mix([-1868, 15, 4312], [-1985, 25, 4188], k), to: mix([-2230, 12, 3760], [-2420, 22, 3300], k), fov: 44, aside: .1 }; } },
];
