/**
 * The place: the roof of a tower, and the club on it. Numbers only. The game's walls, the way people find about it and the
 * model Blender makes (tools/flatline/blend/arena.py) all come from this one list, so what is seen is what stops a bullet.
 * Metres, y up; the club's front looks along +z, into the sun.
 */
export type Vec = [number, number, number];
export interface Box { a: Vec; b: Vec; /** what it is made of */ m: string; /** 'see': only drawn. 'feel': only in the way (something modelled stands there) */ only?: 'see' | 'feel' }
export interface Pane { a: Vec; b: Vec; kind: 'wall' | 'rail' | 'sky' }
/** something modelled: which, where, which way it is turned (quarter turns), and how big a one */
export interface Prop { kind: string; at: Vec; turn: number; size?: Vec }

export const X = 30, Z = 23, ROOF = 5;
export const POOL = { x0: 18, x1: 27, z0: -8, z1: 8, water: -0.14, bed: -1.1 };
const boxes: Box[] = [], panes: Pane[] = [], props: Prop[] = [];
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: string, only?: Box['only']) => void boxes.push({ a: [x0, y0, z0], b: [x1, y1, z1], m, ...(only ? { only } : {}) });
const pane = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: Pane['kind']) => void panes.push({ a: [x0, y0, z0], b: [x1, y1, z1], kind });
/** a modelled thing with a plain box round it to bump into. w, h, d: as it stands before it is turned */
const prop = (kind: string, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0, solid = true) => {
  props.push({ kind, at: [x, y, z], turn, size: [w, h, d] });
  const [a, c] = turn % 2 ? [d, w] : [w, d];
  if (solid) box(x - a / 2, y, z - c / 2, x + a / 2, y + h, z + c / 2, 'none', 'feel');
};

// ---- the deck, round the pool and the club's own floor
for (const [x0, z0, x1, z1] of [[-X, -Z, -13, Z], [13, -Z, 18, Z], [27, -Z, X, Z], [18, -Z, 27, -8], [18, 8, 27, Z], [-13, -Z, 13, -9], [-13, 9, 13, Z]]) box(x0, -1.5, z0, x1, 0, z1, 'slab');
box(-13, -1.5, -9, 13, 0, 9, 'marble');
box(18, -1.5, -8, 27, -1.1, 8, 'mosaic');
for (const [x0, z0, x1, z1] of [[18, -8, 18.04, 8], [26.96, -8, 27, 8], [18.04, -8, 26.96, -7.96], [18.04, 7.96, 26.96, 8]]) box(x0, -1.1, z0, x1, -0.02, z1, 'mosaic');
// steps out of the water, at its near end
box(18.04, -1.1, 6.6, 26.96, -0.72, 7.96, 'mosaic'); box(18.04, -0.72, 7.2, 26.96, -0.36, 7.96, 'mosaic');

// ---- the edge: a kerb, and glass above it that breaks. Two gaps on the south side, where the window cleaners' cradles hang
const GAPS = [-18, 18];
for (const s of [-1, 1]) {
  const x = s * (X - 0.15);
  box(Math.min(x - 0.15, x + 0.15), 0, -Z, Math.max(x - 0.15, x + 0.15), 0.16, Z, 'white');
  for (let i = 0; i < 16; i++) { const w = (2 * Z) / 16, z = -Z + i * w; pane(x - 0.03, 0.18, z + 0.06, x + 0.03, 1.12, z + w - 0.06, 'rail'); }
  const z = s * (Z - 0.15);
  for (let i = 0; i < 20; i++) {
    const w = (2 * X) / 20, x0 = -X + i * w, mid = x0 + w / 2;
    if (s > 0 && GAPS.some((g) => Math.abs(g - mid) < 1.6)) continue;
    box(Math.max(-X + 0.3, x0), 0, z - 0.15, Math.min(X - 0.3, x0 + w), 0.16, z + 0.15, 'white');
    pane(Math.max(-X + 0.3, x0) + 0.06, 0.18, z - 0.03, Math.min(X - 0.3, x0 + w) - 0.06, 1.12, z + 0.03, 'rail');
  }
}
for (const g of GAPS) prop('cradle', g, -0.62, Z + 0.95, 3.4, 0.6, 1.5);

// ---- the club: x -13..13, z -9..9, its ceiling at 4.55 and its roof at 5
const H = 4.55, T = 0.14;
// posts
for (const x of [-13, -5.2, -2.6, 2.6, 5.2, 13]) box(x - 0.16, 0, 8.84, x + 0.16, H, 9.16, 'dark');
for (const x of [-10.4, -7.8, 7.8, 10.4]) box(x - 0.05, 0, 8.93, x + 0.05, H, 9.07, 'dark');
for (const x of [-13, 13]) box(x - 0.16, 0, -9.16, x + 0.16, H, -8.84, 'dark');
for (const x of [-10, -7, 7, 10]) box(x - 0.05, 0, -9.07, x + 0.05, H, -8.93, 'dark');
for (const z of [-6, -3, 0, 3, 6]) box(12.95, 0, z - 0.05, 13.05, H, z + 0.05, 'dark');
// lintels over the ways in, and panes everywhere else
const DOOR = 2.7;
for (let i = 0; i < 10; i++) {
  const x0 = -13 + i * 2.6, x1 = x0 + 2.6;
  if ([2, 4, 5, 7].includes(i)) { box(x0 + 0.05, DOOR, 8.95, x1 - 0.05, DOOR + 0.12, 9.05, 'dark'); pane(x0 + 0.1, DOOR + 0.14, 8.97, x1 - 0.1, H - 0.03, 9.03, 'wall'); }
  else pane(x0 + 0.1, 0.02, 8.97, x1 - 0.1, H - 0.03, 9.03, 'wall');
}
for (const [x0, door] of [[-13, 0], [-10, 1], [-7, 0], [4, 0], [7, 0], [10, 1]]) {
  if (door) { box(x0 + 0.05, DOOR, -9.05, x0 + 2.95, DOOR + 0.12, -8.95, 'dark'); pane(x0 + 0.1, DOOR + 0.14, -9.03, x0 + 2.9, H - 0.03, -8.97, 'wall'); }
  else pane(x0 + 0.1, 0.02, -9.03, x0 + 2.9, H - 0.03, -8.97, 'wall');
}
for (let i = 0; i < 6; i++) {
  const z = -9 + i * 3;
  if (i === 1 || i === 4) { box(12.95, DOOR, z + 0.05, 13.05, DOOR + 0.12, z + 2.95, 'dark'); pane(12.97, DOOR + 0.14, z + 0.1, 13.03, H - 0.03, z + 2.9, 'wall'); }
  else pane(12.97, 0.02, z + 0.1, 13.03, H - 0.03, z + 2.9, 'wall');
}
// the west side: a wall behind the bar, a way in at its north end
box(-13.12, 0, -6, -12.88, H, 6, 'white');
box(-13.05, DOOR, -8.95, -12.95, DOOR + 0.12, -6.05, 'dark'); pane(-13.03, DOOR + 0.14, -8.9, -12.97, H - 0.03, -6.1, 'wall');
pane(-13.03, 0.02, 6.1, -12.97, H - 0.03, 8.9, 'wall');
// the lifts, in a block of dark stone
export const LIFTS: { x0: number; x1: number; z: number }[] = [{ x0: -3.1, x1: -0.9, z: -5.6 }, { x0: 0.9, x1: 3.1, z: -5.6 }];
box(-4, 0, -9.1, 4, H, -8.5, 'stone'); box(-4, 0, -8.5, -3.1, H, -5.6, 'stone'); box(-0.9, 0, -8.5, 0.9, H, -5.6, 'stone'); box(3.1, 0, -8.5, 4, H, -5.6, 'stone');
box(-3.1, 2.5, -8.5, -0.9, H, -5.6, 'stone'); box(0.9, 2.5, -8.5, 3.1, H, -5.6, 'stone');
for (const l of LIFTS) { box(l.x0, 0, -8.5, l.x1, 2.5, -8.46, 'brass', 'see'); box(l.x0 + 0.3, 2.44, -8.1, l.x1 - 0.3, 2.49, -6.4, 'lamp', 'see'); }

// ---- its roof, with a hole of glass in the middle
const RX = 13.6, RZ = 9.6, S = { x: 3, z: 2.5 };
for (const [x0, z0, x1, z1] of [[-RX, -RZ, -S.x, RZ], [S.x, -RZ, RX, RZ], [-S.x, -RZ, S.x, -S.z], [-S.x, S.z, S.x, RZ]]) { box(x0, H, z0, x1, ROOF - 0.05, z1, 'white'); box(x0, ROOF - 0.05, z0, x1, ROOF, z1, 'felt'); }
for (const z of [-S.z, S.z]) box(-S.x - 0.12, ROOF, z - 0.12, S.x + 0.12, ROOF + 0.22, z + 0.12, 'dark');
for (const x of [-S.x, -1, 1, S.x]) box(x - 0.06, ROOF, -S.z + 0.12, x + 0.06, ROOF + 0.22, S.z - 0.12, 'dark');
for (const x of [-3, -1, 1]) pane(x + 0.08, ROOF + 0.12, -S.z + 0.14, x + 1.92, ROOF + 0.18, S.z - 0.14, 'sky');
// a low wall round it, open where the stairs come up
for (const [x0, z0, x1, z1] of [[-RX, RZ - 0.25, RX, RZ], [RX - 0.25, -RZ, RX, RZ - 0.25], [-RX, -RZ, -1.2, -RZ + 0.25], [1.2, -RZ, RX - 0.25, -RZ + 0.25], [-RX, -RZ + 0.25, -RX + 0.25, -2.2], [-RX, 0.2, -RX + 0.25, RZ - 0.25]]) box(x0, ROOF, z0, x1, ROOF + 0.34, z1, 'white');

// ---- two flights up to it: one along the west wall, one along the north
const N = 20, RISE = ROOF / N, RUN = 0.42;
for (let i = 0; i < N; i++) {
  const y = (i + 1) * RISE, lo = Math.max(0, y - 0.5), z = 8.4 - i * RUN, x = 9.4 - i * RUN;
  box(-15.7, lo, z - RUN, -RX, y, z, 'conc');
  box(x - RUN, lo, -11.7, x, y, -RZ, 'conc');
}
box(-15.7, ROOF - 0.4, -2.2, -RX, ROOF, 0, 'conc'); box(-1.2, ROOF - 0.4, -11.7, 1, ROOF, -RZ, 'conc');
box(-15.6, 0, -2.1, -15.3, ROOF - 0.4, -1.8, 'conc'); box(-1.1, 0, -11.6, -0.8, ROOF - 0.4, -11.3, 'conc');
prop('rail', -15.66, 0, 4.2, 0, 0, 0, 0, false); prop('rail', 5.2, 0, -11.66, 0, 0, 0, 1, false);

// ---- inside
box(-S.x, 0, -S.z, S.x, 0.3, S.z, 'dance');
prop('bar', -10.4, 0, 0, 0.9, 1.12, 10);
prop('shelves', -12.62, 0, 0, 0.5, 3.4, 9.6);
for (const z of [-4, -2.4, -0.8, 0.8, 2.4, 4]) prop('stool', -9.35, 0, z, 0.42, 0.8, 0.42);
prop('sofa', 9.4, 0, -1.6, 3, 0.8, 1.05, 0); prop('sofa', 9.4, 0, 2.2, 3, 0.8, 1.05, 2); prop('table', 9.4, 0, 0.3, 1.3, 0.42, 0.8);
prop('sofa', 6.6, 0, 6.9, 3, 0.8, 1.05, 2); prop('table', 6.6, 0, 5.4, 1.3, 0.42, 0.8);
prop('sofa', -6, 0, 6.9, 3, 0.8, 1.05, 2); prop('table', -6, 0, 5.4, 1.3, 0.42, 0.8);
prop('booth', 6.4, 0, -6.6, 3, 1.15, 1.1); for (const x of [4.45, 8.35]) prop('speaker', x, 0, -6.7, 0.7, 2.1, 0.7);
for (const [x, z] of [[-6.2, -5], [6, -3.4], [-5.6, 3.6], [5.4, 3.2]]) box(x - 0.28, 0, z - 0.28, x + 0.28, H, z + 0.28, 'stone');
for (const [x, z] of [[-9.6, -3.6], [-9.6, 0], [-9.6, 3.6], [9.4, 0.3], [6.6, 5.4], [-6, 5.4]]) prop('pendant', x, H, z, 0.5, 0.5, 0.5, 0, false);

// ---- on its roof
prop('chiller', -9.4, ROOF, -6.2, 3, 1.7, 1.8); prop('chiller', -5, ROOF, -6.2, 3, 1.7, 1.8); prop('chiller', 9.6, ROOF, 3.4, 3, 1.7, 1.8, 1);
prop('tank', -9.8, ROOF, 5.2, 2.6, 3.4, 2.6); prop('duct', 8, ROOF, -6.4, 7, 0.85, 0.9); prop('dish', 11.4, ROOF, -3, 1.2, 1.7, 1.2); prop('dish', -11.6, ROOF, 2, 1.2, 1.7, 1.2);
box(-6.6, ROOF, 5.6, -5, ROOF + 1.1, 7.2, 'crate'); box(5, ROOF, 5.9, 6.4, ROOF + 1.1, 7.3, 'crate');
// its name in lights, along the front
export const SIGN = { x0: -8.2, x1: 8.2, y: ROOF + 0.75, top: ROOF + 3, z: 8.9 };
prop('sign', 0, ROOF, SIGN.z, 16.4, 3.2, 0.5, 0, false);
box(SIGN.x0, SIGN.y, SIGN.z - 0.08, SIGN.x1, SIGN.top, SIGN.z + 0.08, 'none', 'feel');
for (const x of [-8, -4, 0, 4, 8]) box(x - 0.08, ROOF, SIGN.z - 0.35, x + 0.08, SIGN.y, SIGN.z - 0.15, 'none', 'feel');

// ---- west: where helicopters land
export const PAD = { x: -24, z: 0, r: 5, y: 1 };
box(-29, 0, -5, -19, 1, 5, 'pad');
for (let i = 0; i < 3; i++) { box(-19 + i * 0.4, 0, -3, -18.6 + i * 0.4, 0.75 - i * 0.25, 3, 'conc'); box(-27, 0, 5 + i * 0.4, -21, 0.75 - i * 0.25, 5.4 + i * 0.4, 'conc'); box(-27, 0, -5.4 - i * 0.4, -21, 0.75 - i * 0.25, -5 - i * 0.4, 'conc'); }

// ---- north: the working side of the building
export const HOUSES = [{ x: -27.2, z: -20.4 }, { x: 27.2, z: -20.4 }];
for (const h of HOUSES) {
  const { x, z } = h;
  box(x - 1.8, 0, z - 1.8, x + 1.8, 3.1, z - 0.4, 'white'); box(x - 1.8, 0, z - 0.4, x - 0.7, 3.1, z + 1.6, 'white'); box(x + 0.7, 0, z - 0.4, x + 1.8, 3.1, z + 1.6, 'white');
  box(x - 0.7, 2.3, z - 0.4, x + 0.7, 3.1, z + 1.6, 'white'); box(x - 1.95, 3.1, z - 1.95, x + 1.95, 3.24, z + 1.9, 'dark');
  box(x - 0.35, 2.2, z + 0.9, x + 0.35, 2.28, z + 1.2, 'lamp', 'see');
}
prop('container', -17, 0, -18, 6.06, 2.59, 2.44); prop('container', 15.4, 0, -18.6, 6.06, 2.59, 2.44);
box(-13.6, 0, -18.7, -12.2, 1.3, -17.3, 'crate'); box(-12, 0, -19.2, -10.8, 1.1, -18, 'crate'); box(19.2, 0, -19, 20.6, 1.3, -17.6, 'crate');
box(-21.6, 0, -13.4, -20.2, 1.3, -12, 'crate'); box(-20, 0, -13.2, -18.9, 1.1, -12.1, 'crate'); box(-21.3, 1.3, -13.2, -20.2, 2.4, -12.1, 'crate');
prop('chiller', -4, 0, -18.6, 3, 1.7, 1.8); prop('chiller', 0.4, 0, -18.6, 3, 1.7, 1.8); prop('chiller', 4.8, 0, -18.6, 3, 1.7, 1.8);
prop('duct', 0.4, 0, -15.6, 7, 0.85, 0.9);

// ---- east: by the pool
for (const z of [-6, -3, 0, 3, 6]) prop('lounger', 16.4, 0, z, 0.75, 0.42, 1.9, 1);
for (const z of [-4.5, 4.5]) prop('planter', 28.5, 0, z, 4, 0.85, 0.9, 1);
prop('planter', 22.5, 0, -10, 6, 0.85, 0.9);
prop('cabana', 23, 0, -15, 4, 2.9, 3.6);

// ---- south: the garden, in front of the club
prop('cabana', -9.5, 0, 17.5, 4, 2.9, 3.6); prop('cabana', 9.5, 0, 17.5, 4, 2.9, 3.6);
prop('planter', -4.6, 0, 13.2, 4, 0.85, 0.9); prop('planter', 4.6, 0, 13.2, 4, 0.85, 0.9); prop('planter', -14.4, 0, 12.4, 4, 0.85, 0.9, 1); prop('planter', 15.2, 0, 13, 4, 0.85, 0.9, 1);
prop('planter', -3.6, 0, 20.4, 4, 0.85, 0.9); prop('planter', 3.6, 0, 20.4, 4, 0.85, 0.9);
prop('planter', -22, 0, 12.6, 4, 0.85, 0.9); prop('planter', -26.4, 0, 16.2, 4, 0.85, 0.9, 1); prop('planter', 24.6, 0, 12.4, 4, 0.85, 0.9);
prop('sofa', -20, 0, 17.4, 3, 0.8, 1.05, 1); prop('table', -21.8, 0, 17.4, 1.3, 0.42, 0.8, 1); prop('sofa', 21, 0, 17, 3, 0.8, 1.05, 3); prop('table', 22.8, 0, 17, 1.3, 0.42, 0.8, 1);
// what holds a cabana's roof up is thin: only its posts and its top are in the way
for (const p of props) if (p.kind === 'cabana') {
  const i = boxes.findIndex((b) => b.only === 'feel' && Math.abs((b.a[0] + b.b[0]) / 2 - p.at[0]) < 0.01 && Math.abs((b.a[2] + b.b[2]) / 2 - p.at[2]) < 0.01 && b.b[1] > 2.8);
  boxes.splice(i, 1);
  const [x, , z] = p.at;
  for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(x + i * 1.88 - 0.07, 0, z + k * 1.68 - 0.07, x + i * 1.88 + 0.07, 2.76, z + k * 1.68 + 0.07, 'none', 'feel');
  box(x - 2, 2.76, z - 1.8, x + 2, 2.9, z + 1.8, 'none', 'feel');
  box(x - 1, 0, z - 0.95, x + 1, 0.45, z + 0.95, 'none', 'feel');
}

export const BOXES = boxes, PANES = panes, PROPS = props;
/** grates that throw whoever steps on them into the air: x, floor, z, how hard */
export const VENTS: { x: number; y: number; z: number; up: number }[] = [
  { x: 0, y: 0.3, z: 0, up: 17 }, { x: 0, y: 0, z: 16.4, up: 17 }, { x: -17.4, y: 0, z: 11, up: 17 }, { x: 16.4, y: 0, z: -12.4, up: 17 },
];
export const VENT_R = 0.95;
/** gas heaters: warm, bright, and a bad thing to stand by */
export const HEATERS: Vec[] = [[-6.6, 0, 11], [6.6, 0, 11], [16.2, 0, 9.4], [-17.6, 0, 19.6], [17.4, 0, 19.8], [25, 0, -11.6], [-9, 0, -13.6], [11, 0, -14.4], [-2.2, ROOF, 6.4], [6.6, ROOF, -2.8]];
/** where they come from: a point to stand on, and a point to walk to before they start thinking */
export interface Door { id: string; at: Vec; out: Vec; lift?: number }
export const DOORS: Door[] = [
  { id: 'lift0', at: [-2, 0, -7.4], out: [-2, 0, -4.4], lift: 0 }, { id: 'lift1', at: [2, 0, -7.4], out: [2, 0, -4.4], lift: 1 },
  { id: 'nw', at: [-27.2, 0, -20.2], out: [-27.2, 0, -17.4] }, { id: 'ne', at: [27.2, 0, -20.2], out: [27.2, 0, -17.4] },
  { id: 'sw', at: [-18, 0, 23.9], out: [-18, 0, 21] }, { id: 'se', at: [18, 0, 23.9], out: [18, 0, 21] },
];
/** where somebody with a long rifle likes to stand */
export const PERCHES: Vec[] = [[-7.4, ROOF, 8.4], [11.6, ROOF, 7.6], [-12, ROOF, -4.4], [11.8, ROOF, -8], [3.4, ROOF, -4.4], [-24, 1, -3], [-3, ROOF, -8.4]];
export const START: Vec = [0, 0, 11.6];
/** the grid the light is written down on, for what moves (tools/flatline/blend/arena.py bakes it) */
export const GRID = { x: -31.5, y: 0.35, z: -24.75, gap: 1.5, nx: 43, ny: 7, nz: 34 };
