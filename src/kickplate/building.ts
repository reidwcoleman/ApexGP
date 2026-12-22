import { Panel, Panels, type Axis, type Kind, type Rect, type V3 } from './panels.ts';

/**
 * The buildings, as numbers: what is drawn, what is walked on and what the light does all come from the same lists. x goes
 * across the front, z back from the street, y up. Tannery Row is a small-town auction house with the owner's flat over it:
 * brick outside, board and stud inside, a stair up the hall and an iron one up the back.
 */

export interface Box {
  min: [number, number, number];
  max: [number, number, number];
  /** what it is made of (for the sound and the mark of a hit) */
  surf: 'wood' | 'metal' | 'stone' | 'cloth' | 'card';
  /** what is drawn for it; '' for something drawn another way */
  look: string;
  /** a round goes through it (thin or soft things) */
  thin?: boolean;
  /** put there by somebody in the match: which thing it is */
  n?: number;
}
/** what a surface is finished in: one of look.ts's scans and a colour */
export type Skin = [string, string];
export interface Room {
  name: string; label: string; floor: 0 | 1; x0: number; z0: number; x1: number; z1: number;
  /** the walls' colour, near enough, for the light that comes back off them */
  tint: string;
  under: Skin; wall: Skin; over: Skin;
  /** the lower part of the walls, up to a rail: [how high, its finish, the rail's colour] */
  dado?: [number, Skin, string];
  /** a moulding round the top, a skirting round the bottom: their colour ('' for none) */
  crown: string; skirt: string;
}
/** a way through a wall that can be boarded up; window: with a sill to climb */
export interface Opening { id: number; ax: 0 | 2; c: number; u0: number; u1: number; v0: number; v1: number; window: boolean; outer: boolean }
export interface Lamp { x: number; y: number; z: number; r: number; g: number; b: number; look: 'tube' | 'shade' | 'bulb' | 'fire' }
/** two spots in one or two rooms the attackers can plant at */
export interface Site { name: string; rooms: string[]; spots: [number, number, number][] }

/** the floors' tops, and the roof's underside: the same in every building */
export const F0 = 0, F1 = 3.2, TOP = 6.2;
const T_IN = 0.14, T_OUT = 0.3, T_FLOOR = 0.24;
const DOOR = 2.1;

export type PlanId = 'tannery' | 'lodge';
export const PLANS: { id: PlanId; name: string; note: string }[] = [
  { id: 'tannery', name: 'Tannery Row', note: 'An auction house in a brick town, late afternoon.' },
  { id: 'lodge', name: 'Pinewater Lodge', note: 'A timber lodge on a lake, last light.' },
];
/** a stair inside: the hole over it, and the flight, which climbs towards z1. wall: which side of it has one */
export interface Stair { x0: number; x1: number; z0: number; z1: number; steps: number; wall: 'lo' | 'hi' }

export interface Building {
  id: PlanId;
  name: string;
  /** how far it goes: x from 0 to W, z from 0 to D */
  W: number; D: number;
  stair: Stair;
  outside: Skin; plinth: Skin | null; roof: Skin; ground: Skin; trim: string;
  /** towards the sun (a unit) and what it gives; the sky overhead and at its edge, before the picture of it is there */
  sun: V3; sunC: [number, number, number]; skyUp: [number, number, number]; skyLow: [number, number, number];
  panels: Panels;
  boxes: Box[];
  rooms: Room[];
  openings: Opening[];
  lamps: Lamp[];
  sites: Site[];
  /** the building's own cameras: where, and which way they look */
  eyes: { name: string; x: number; y: number; z: number; yaw: number }[];
  /** where the attackers come from, outside */
  spawns: { name: string; x: number; z: number; yaw: number }[];
}

const unit = (x: number, y: number, z: number): V3 => { const n = Math.hypot(x, y, z); return { x: x / n, y: y / n, z: z / n }; };
const SHELL: Skin = ['ceil', '#e4dfd3'], CREAM = '#d9d3c2';
const room = (name: string, label: string, floor: 0 | 1, at: [number, number, number, number], tint: string, under: Skin, more: Partial<Room> = {}): Room =>
  ({ name, label, floor, x0: at[0], z0: at[1], x1: at[2], z1: at[3], tint, under, wall: ['plaster', tint], over: SHELL, crown: CREAM, skirt: CREAM, ...more });

/** what both buildings are put together with */
function tools() {
  const panels = new Panels(), boxes: Box[] = [], openings: Opening[] = [];
  const wall = (ax: 0 | 2, c: number, u0: number, u1: number, v0: number, v1: number, kind: Kind, ways: [number, number, 'door' | 'window' | 'hatch' | 'arch'][] = []) => {
    const outer = kind === 'hard';
    const holes: Rect[] = ways.map(([u, w, what]) => {
      const sill = what === 'window' ? 0.9 : what === 'hatch' ? 1 : 0;
      const top = what === 'hatch' ? 1.9 : what === 'arch' ? 2.4 : DOOR;
      const r = { u0: u - w / 2, u1: u + w / 2, v0: v0 + sill, v1: v0 + top };
      // (an arch is too wide for boards; a hatch too small to go through)
      if (what === 'door' || what === 'window') openings.push({ id: openings.length, ax, c, ...r, window: what === 'window', outer });
      return r;
    });
    panels.add(new Panel(ax as Axis, c, outer ? T_OUT : T_IN, { u0, u1, v0, v1 }, kind, holes));
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, surf: Box['surf'], look: string, thin = false) =>
    boxes.push({ min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2], surf, look, thin });
  /** the ground, the boards between floors in three strips (the middle one with the stairwell left out of it), and the roof */
  const floors = (W: number, D: number, x: [number, number], st: Stair) => {
    panels.add(new Panel(1, F0 - 0.15, 0.3, { u0: 0, v0: 0, u1: W, v1: D }, 'hard'));
    panels.add(new Panel(1, F1 - T_FLOOR / 2, T_FLOOR, { u0: 0, v0: 0, u1: x[0], v1: D }, 'floor'));
    panels.add(new Panel(1, F1 - T_FLOOR / 2, T_FLOOR, { u0: x[0], v0: 0, u1: x[1], v1: D }, 'floor', [{ u0: st.x0, v0: st.z0, u1: st.x1, v1: st.z1 }]));
    panels.add(new Panel(1, F1 - T_FLOOR / 2, T_FLOOR, { u0: x[1], v0: 0, u1: W, v1: D }, 'floor'));
    panels.add(new Panel(1, TOP + 0.15, 0.3, { u0: 0, v0: 0, u1: W, v1: D }, 'hard'));
    const run = (st.z1 - st.z0) / st.steps, rise = F1 / st.steps, near = st.wall === 'lo' ? st.x1 : st.x0 - 0.08;
    for (let k = 0; k < st.steps; k++) boxes.push({ min: [st.x0 + (st.wall === 'hi' ? 0.05 : 0), 0, st.z0 + k * run], max: [st.x1 - (st.wall === 'lo' ? 0.05 : 0), (k + 1) * rise, st.z1], surf: 'wood', look: 'step' });
    // the balustrade round the well: two sides, open where the stair arrives
    boxes.push({ min: [near, F1, st.z0 - 0.05], max: [near + 0.08, F1 + 1, st.z1], surf: 'wood', look: 'rail', thin: true });
    boxes.push({ min: [Math.min(st.x0, near), F1, st.z0 - 0.08], max: [Math.max(st.x1, near + 0.08), F1 + 1, st.z0], surf: 'wood', look: 'rail', thin: true });
  };
  /** a stair up the outside, climbing along x from a to b, to a platform from b to c; z0 to z1 across it */
  const outer = (a: number, b: number, c: number, z0: number, z1: number, look: 'tread' | 'deck', rails: ('z0' | 'z1' | 'end')[]) => {
    const n = 16, w = (b - a) / n, surf = look === 'tread' ? 'metal' : 'wood', rail = look === 'tread' ? 'ironrail' : 'deckrail';
    for (let k = 0; k < n; k++) {
      const x = a + k * w, o = 0.04 * Math.sign(w);
      boxes.push({ min: [Math.min(x, x + w + o), (k + 1) * (F1 / n) - 0.06, z0], max: [Math.max(x, x + w + o), (k + 1) * (F1 / n), z1], surf, look });
    }
    const x0 = Math.min(b, c), x1 = Math.max(b, c), e = b < c ? x1 - 0.05 : x0;
    boxes.push({ min: [x0, F1 - 0.08, z0], max: [x1, F1, z1], surf, look });
    if (rails.includes('end')) boxes.push({ min: [e, F1, z0], max: [e + 0.05, F1 + 1, z1], surf, look: rail, thin: true });
    if (rails.includes('z1')) boxes.push({ min: [x0, F1, z1 - 0.05], max: [x1, F1 + 1, z1], surf, look: rail, thin: true });
    if (rails.includes('z0')) boxes.push({ min: [x0, F1, z0], max: [x1, F1 + 1, z0 + 0.05], surf, look: rail, thin: true });
  };
  const lamp = (x: number, z: number, f: 0 | 1, c: [number, number, number], look: Lamp['look']): Lamp => ({ x, y: (f ? TOP : F1 - T_FLOOR) - (look === 'tube' ? 0.12 : 0.55), z, r: c[0], g: c[1], b: c[2], look });
  return { panels, boxes, openings, wall, box, floors, outer, lamp, up: F1 - T_FLOOR };
}

export const build = (id: PlanId = 'tannery'): Building => (id === 'lodge' ? lodge() : tannery());

const PARQUET: Skin = ['parquet', '#8a5a34'], BOARDS: Skin = ['boards', '#86603c'];
const TANNERY: Room[] = [
  room('saleroom', 'Saleroom', 0, [0, 0, 8, 9], '#5f7566', PARQUET, { dado: [0.95, ['plain', '#3c4a40'], '#46564a'] }),
  room('kitchen', 'Kitchen', 0, [0, 9, 8, 15], '#c9c2ab', ['lino', '#8d8a7c'], { wall: ['plaster', '#d5cdb4'], dado: [1.45, ['tile', '#d9d6ca'], '#4a6a66'], crown: '' }),
  room('hall', 'Hall', 0, [8, 0, 13, 15], '#b9ad95', ['check', '#a79f8f'], { dado: [1.05, ['wood', '#4e2f1c'], '#4a2c1a'] }),
  room('office', 'Office', 0, [13, 0, 22, 6], '#8c9aa3', ['carpet', '#46545a']),
  room('strongroom', 'Strongroom', 0, [13, 6, 22, 11], '#a8a396', ['conc', '#8b867c'], { dado: [1.2, ['plain', '#6b736c'], '#59615b'], crown: '', skirt: '' }),
  room('loading', 'Loading bay', 0, [13, 11, 22, 15], '#97917f', ['conc', '#7d786e'], { wall: ['brick', '#a59d8d'], crown: '', skirt: '' }),
  room('gallery', 'Gallery', 1, [0, 0, 8, 7], '#7c3a32', PARQUET, { wall: ['paper', '#7c3a32'], dado: [0.9, ['plain', '#d2c8b2'], '#ded6c4'] }),
  room('archive', 'Archive', 1, [0, 7, 8, 15], '#b3a98f', BOARDS, { crown: '' }),
  room('landing', 'Landing', 1, [8, 0, 13, 15], '#b9ad95', BOARDS, { dado: [1.05, ['wood', '#4e2f1c'], '#4a2c1a'] }),
  room('lounge', 'Lounge', 1, [13, 0, 22, 7], '#66795f', ['carpet', '#8a7458'], { wall: ['paper', '#66795f'] }),
  room('bedroom', 'Bedroom', 1, [13, 7, 18, 15], '#93859a', ['carpet', '#8d8078'], { wall: ['paper', '#93859a'] }),
  room('bathroom', 'Bathroom', 1, [18, 7, 22, 15], '#b8c4c2', ['mosaic', '#a9b3b0'], { wall: ['plaster', '#c6d0cd'], dado: [1.6, ['tile', '#dfe4e0'], '#2f4f55'], crown: '' }),
];

function tannery(): Building {
  const W = 22, D = 15, { panels, boxes, openings, wall, box, floors, outer, lamp, up } = tools();
  const stair: Stair = { x0: 8.1, x1: 9.4, z0: 4, z1: 9, steps: 16, wall: 'lo' };

  // ---- the shell
  wall(2, 0, 0, W, F0, F1, 'hard', [[2.6, 1.6, 'window'], [5.8, 1.6, 'window'], [10.5, 1.2, 'door'], [15.6, 1.4, 'window'], [19.4, 1.4, 'window']]);
  wall(2, D, 0, W, F0, F1, 'hard', [[4, 1, 'door'], [6.4, 1.2, 'window'], [17.5, 2.4, 'arch']]);
  wall(0, 0, 0, D, F0, F1, 'hard', [[4.5, 1.6, 'window'], [12, 1.4, 'window']]);
  wall(0, W, 0, D, F0, F1, 'hard', [[3, 1.4, 'window'], [13, 1, 'door']]);
  wall(2, 0, 0, W, F1, TOP, 'hard', [[2, 1.2, 'window'], [6, 1.2, 'window'], [10.5, 1.4, 'window'], [16, 1.6, 'window'], [19.6, 1.2, 'window']]);
  wall(2, D, 0, W, F1, TOP, 'hard', [[3.4, 1.4, 'window'], [10.8, 1, 'door'], [15.4, 1.4, 'window']]);
  wall(0, 0, 0, D, F1, TOP, 'hard', [[3.4, 1.4, 'window'], [11, 1.4, 'window']]);
  wall(0, W, 0, D, F1, TOP, 'hard', [[3.6, 1.6, 'window'], [11, 1, 'window']]);

  // ---- downstairs
  const h0 = up;
  wall(0, 8, 0, D, F0, h0, 'soft', [[2.6, 1.2, 'door'], [12.6, 1, 'door']]);
  wall(2, 9, 0, 8, F0, h0, 'soft', [[2.2, 1, 'door'], [5.4, 1.4, 'hatch']]);
  wall(0, 13, 0, D, F0, h0, 'soft', [[3, 1, 'door'], [9.6, 1, 'door'], [13.2, 1.2, 'door']]);
  wall(2, 6, 13, W, F0, h0, 'soft', [[19.8, 1, 'door']]);
  wall(2, 11, 13, W, F0, h0, 'soft', [[16, 1.2, 'door']]);

  // ---- upstairs
  wall(0, 8, 0, D, F1, TOP, 'soft', [[2.6, 1.2, 'door'], [11.4, 1, 'door']]);
  wall(2, 7, 0, 8, F1, TOP, 'soft', [[5.6, 1, 'door']]);
  wall(0, 13, 0, D, F1, TOP, 'soft', [[2.4, 1.2, 'door'], [12, 1, 'door']]);
  wall(2, 7, 13, W, F1, TOP, 'soft', [[15.2, 1, 'door']]);
  wall(0, 18, 7, D, F1, TOP, 'soft', [[9.4, 0.9, 'door']]);

  floors(W, D, [8, 13], stair);
  outer(5.4, 10.2, 11.8, D + 0.15, D + 1.4, 'tread', ['end', 'z1']);

  // ---- what stands in the rooms (cover first, looks second)
  // the saleroom: a rostrum, lots on tables, rows of chairs, a wardrobe
  box(1.2, 0, 7.6, 1.4, 1.15, 0.8, 'wood', 'rostrum');
  box(3.6, 0, 3.4, 1.9, 0.78, 0.9, 'wood', 'table');
  box(6.4, 0, 6.2, 0.9, 0.78, 1.9, 'wood', 'table');
  box(7.55, 0, 4.6, 0.6, 2, 1.3, 'wood', 'wardrobe');
  box(0.6, 0, 1.2, 0.8, 1.2, 0.8, 'wood', 'crate');
  box(4, 0, 6.6, 0.8, 0.8, 0.8, 'wood', 'crate');
  // the kitchen
  box(0.5, 0, 13.6, 0.65, 0.92, 2.4, 'wood', 'counter');
  box(3.8, 0, 11.8, 1.8, 0.92, 0.9, 'wood', 'counter');
  box(7.45, 0, 14.4, 0.75, 1.85, 0.75, 'metal', 'fridge');
  // the hall
  box(12.5, 0, 6.6, 0.6, 1.05, 2, 'wood', 'desk');
  box(9, 0, 13.9, 0.5, 1.9, 1.4, 'wood', 'bookcase');
  // the office
  box(17, 0, 2.6, 1.8, 0.76, 0.85, 'wood', 'desk');
  box(21.6, 0, 5, 0.5, 1.35, 1.2, 'metal', 'cabinet');
  box(13.5, 0, 5.2, 0.5, 2, 1.2, 'wood', 'bookcase');
  // the strongroom: safes and racking to hold it from
  box(21.4, 0, 8.4, 0.8, 1.5, 1, 'metal', 'safe');
  box(17.6, 0, 8.4, 2, 1.1, 0.7, 'wood', 'crate');
  box(14.2, 0, 7, 1.8, 2, 0.5, 'metal', 'rack', true);
  // the loading bay
  box(14, 0, 14.2, 1.2, 1.2, 1.2, 'wood', 'crate');
  box(20, 0, 12.2, 1.6, 0.9, 1, 'wood', 'crate');
  // the gallery and the archive
  box(4, F1, 3.4, 1.4, 1, 0.8, 'wood', 'plinth');
  box(1, F1, 6.2, 0.8, 1, 0.8, 'wood', 'plinth');
  box(2.2, F1, 9.6, 2.6, 2.1, 0.5, 'metal', 'rack', true);
  box(2.2, F1, 12, 2.6, 2.1, 0.5, 'metal', 'rack', true);
  box(6, F1, 13.4, 1.6, 0.76, 0.85, 'wood', 'desk');
  box(6.8, F1, 9, 0.8, 0.8, 0.8, 'card', 'boxes', true);
  // the flat
  box(17, F1, 4.4, 2.2, 0.82, 0.95, 'cloth', 'sofa');
  box(21.6, F1, 1.4, 0.5, 2, 1.4, 'wood', 'bookcase');
  box(17, F1, 2, 1.2, 0.42, 0.7, 'wood', 'table');
  box(16.9, F1, 13.2, 2, 0.6, 1.7, 'cloth', 'bed');
  box(13.5, F1, 14, 0.6, 2, 1.2, 'wood', 'wardrobe');
  box(21.5, F1, 9, 0.8, 0.6, 1.7, 'stone', 'bath');
  box(18.5, F1, 13.8, 0.6, 0.85, 0.9, 'stone', 'basin');
  // the street and the yard: something to come up behind
  box(4, 0, -7, 1.9, 1.5, 4.4, 'metal', 'van');
  box(16.5, 0, -5, 2.6, 1, 0.6, 'stone', 'planter');
  box(19, 0, 21, 2.4, 1.35, 1.4, 'metal', 'skip');
  box(26.5, 0, 9.5, 1, 1.2, 1.6, 'wood', 'crate');
  box(-5.5, 0, 8, 0.6, 1.1, 3, 'stone', 'planter');

  const warm: [number, number, number] = [9, 6.4, 3.8], cool: [number, number, number] = [6.5, 7, 7.2];
  const lamps: Lamp[] = [
    lamp(3, 3.6, 0, warm, 'shade'), lamp(5.4, 7, 0, warm, 'shade'), lamp(4, 12, 0, cool, 'tube'), lamp(11, 3, 0, warm, 'shade'), lamp(11, 11.4, 0, warm, 'shade'),
    lamp(17.4, 3, 0, cool, 'tube'), lamp(17.5, 8.5, 0, cool, 'tube'), lamp(17.5, 13, 0, cool, 'bulb'),
    lamp(4, 3.4, 1, warm, 'shade'), lamp(4, 11, 1, cool, 'tube'), lamp(11, 11.5, 1, warm, 'shade'), lamp(17, 3.4, 1, warm, 'shade'), lamp(15.4, 11, 1, warm, 'shade'), lamp(20, 11.4, 1, cool, 'bulb'),
  ];

  const sites: Site[] = [
    { name: 'Strongroom and office', rooms: ['strongroom', 'office'], spots: [[19.4, F0, 9.4], [18.6, F0, 4.4]] },
    { name: 'Saleroom and kitchen', rooms: ['saleroom', 'kitchen'], spots: [[2.4, F0, 5.4], [2.6, F0, 13.2]] },
    { name: 'Archive and gallery', rooms: ['archive', 'gallery'], spots: [[5.2, F1, 11], [2.4, F1, 3.6]] },
    { name: 'Bedroom and lounge', rooms: ['bedroom', 'lounge'], spots: [[15, F1, 9.6], [19, F1, 3]] },
  ];
  const spawns = [
    { name: 'Tannery Street', x: 10.5, z: -11, yaw: Math.PI },
    { name: 'The yard', x: 14, z: 24, yaw: 0 },
    { name: 'East lane', x: 30, z: 5, yaw: Math.PI / 2 },
  ];
  return {
    id: 'tannery', name: 'Tannery Row', W, D, stair, panels, boxes, rooms: TANNERY, openings, lamps, sites, spawns,
    eyes: [
      { name: 'Street', x: 8.6, y: 3, z: -0.35, yaw: 0.35 }, { name: 'Hall', x: 8.25, y: 2.7, z: 14.6, yaw: -0.45 }, { name: 'Landing', x: 12.75, y: 5.8, z: 0.4, yaw: 2.7 }, { name: 'Yard', x: 13.4, y: 3, z: 15.4, yaw: 3.6 },
    ],
    outside: ['brick', '#8e4c36'], plinth: null, roof: ['asphalt', '#54514c'], ground: ['asphalt', '#5d5a55'], trim: '#e6e2d6',
    // late in the afternoon, over the street and a little east
    sun: unit(0.52, 0.56, -0.78), sunC: [13, 10, 6.8], skyUp: [1.12, 1.24, 1.68], skyLow: [1, 1.13, 1.46],
  };
}

const LOG: Skin = ['planks', '#8a6238'], RAFTER: Skin = ['planks', '#a07a4c'], OILED = '#4a2f1b', SEAL = '#5c3c22';
const inside = (wall: Skin, more: Partial<Room> = {}): Partial<Room> => ({ wall, over: RAFTER, crown: '', skirt: OILED, ...more });
const LODGE: Room[] = [
  room('great', 'Great room', 0, [0, 0, 9, 9], '#8a6238', ['boards', '#7a5230'], inside(LOG, { dado: [0.95, ['wood', OILED], SEAL] })),
  room('kitchen', 'Kitchen', 0, [0, 9, 6, 15], '#c4b797', ['slab', '#8d8573'], inside(['plaster', '#cdbf9c'], { dado: [1.4, ['tile', '#c8ccbf'], '#5f7466'] })),
  room('boot', 'Boot room', 0, [6, 9, 9, 15], '#6f8378', ['flags', '#7f7a70'], inside(['planks', '#6f8378'], { skirt: '#4b5a52' })),
  room('hall', 'Hall', 0, [9, 0, 12.5, 10], '#8f6b42', ['flags', '#8a8272'], inside(LOG)),
  room('billiard', 'Billiard room', 0, [12.5, 0, 21, 6], '#2f5347', ['boards', '#6d4a2c'], inside(['paper', '#2f5347'], { dado: [1.05, ['wood', OILED], SEAL], crown: OILED })),
  room('study', 'Study', 0, [12.5, 6, 21, 10], '#7a3f34', ['boards', '#6d4a2c'], inside(['plaster', '#7a3f34'], { dado: [1.05, ['wood', OILED], SEAL], crown: OILED })),
  room('boat', 'Boat store', 0, [9, 10, 21, 15], '#8d867a', ['conc', '#807a6f'], inside(['stone', '#8d867a'], { skirt: '' })),
  room('master', 'Main bedroom', 1, [0, 0, 9, 6], '#a3835a', ['boards', '#7a5230'], inside(LOG)),
  room('bath', 'Bathroom', 1, [0, 6, 4, 10], '#a9b7ae', ['mosaic', '#9aa8a0'], inside(['plaster', '#b9c4ba'], { dado: [1.6, ['tile', '#dbe0d8'], '#3f5f55'] })),
  room('bunk', 'Bunk room', 1, [0, 10, 4, 15], '#7b8f9a', ['boards', '#86603c'], inside(['planks', '#7b8f9a'], { skirt: '#5a6b74' })),
  room('snug', 'Snug', 1, [4, 6, 9, 15], '#7d4634', ['carpet', '#7d6f5c'], inside(['plaster', '#7d4634'], { dado: [0.95, ['wood', OILED], SEAL] })),
  room('landing', 'Landing', 1, [9, 0, 12.5, 15], '#8f6b42', ['boards', '#7a5230'], inside(LOG)),
  room('guest', 'Guest room', 1, [12.5, 0, 21, 7], '#5e7568', ['carpet', '#7a6f58'], inside(['paper', '#5e7568'], { dado: [0.95, ['planks', '#c9c0a6'], '#d6cdb4'] })),
  room('trophy', 'Trophy room', 1, [12.5, 7, 21, 15], '#8a6238', ['boards', '#6d4a2c'], inside(LOG)),
];

/**
 * Pinewater Lodge: a timber house on a lake, stone to the sills and pine above. A great room with a fire, a billiard
 * room, a store with a boat in it; a balcony across the front with a stair up to it, and another up the back.
 */
function lodge(): Building {
  const W = 21, D = 15, { panels, boxes, openings, wall, box, floors, outer, lamp, up } = tools();
  const stair: Stair = { x0: 11.1, x1: 12.4, z0: 3, z1: 8, steps: 16, wall: 'hi' };
  wall(2, 0, 0, W, F0, F1, 'hard', [[2.2, 1.8, 'window'], [6.4, 1.8, 'window'], [10.2, 1.2, 'door'], [15, 1.6, 'window'], [18.8, 1.6, 'window']]);
  wall(2, D, 0, W, F0, F1, 'hard', [[3, 1.4, 'window'], [7.5, 1, 'door'], [18, 2.6, 'arch']]);
  wall(0, 0, 0, D, F0, F1, 'hard', [[7.4, 1.2, 'window'], [12, 1.4, 'window']]);
  wall(0, W, 0, D, F0, F1, 'hard', [[3, 1.6, 'window'], [8.2, 1.4, 'window'], [12.4, 1, 'door']]);
  wall(2, 0, 0, W, F1, TOP, 'hard', [[2, 1.4, 'window'], [5.6, 1.2, 'door'], [10.6, 1.4, 'window'], [15, 1.6, 'window'], [18.8, 1.4, 'window']]);
  wall(2, D, 0, W, F1, TOP, 'hard', [[2, 1.2, 'window'], [6.6, 1.4, 'window'], [10.6, 1, 'door'], [15, 1.4, 'window'], [19, 1.2, 'window']]);
  wall(0, 0, 0, D, F1, TOP, 'hard', [[3, 1.2, 'window'], [8, 1, 'window'], [12.6, 1.2, 'window']]);
  wall(0, W, 0, D, F1, TOP, 'hard', [[3.4, 1.6, 'window'], [11, 1.4, 'window']]);
  // downstairs
  wall(0, 9, 0, D, F0, up, 'soft', [[2, 1.4, 'door'], [9.5, 0.9, 'door'], [12.4, 1, 'door']]);
  wall(2, 9, 0, 9, F0, up, 'soft', [[2.6, 1, 'door'], [4.6, 1.4, 'hatch'], [7.4, 1, 'door']]);
  wall(0, 6, 9, D, F0, up, 'soft', [[11.8, 1, 'door']]);
  wall(0, 12.5, 0, 10, F0, up, 'soft', [[1.6, 1.2, 'door'], [9, 1, 'door']]);
  wall(2, 6, 12.5, W, F0, up, 'soft', [[17.4, 1.2, 'door']]);
  wall(2, 10, 9, W, F0, up, 'soft', [[10.4, 1, 'door'], [18.6, 1, 'door']]);
  // upstairs
  wall(0, 9, 0, D, F1, TOP, 'soft', [[2.4, 1, 'door'], [7.6, 1, 'door']]);
  wall(2, 6, 0, 9, F1, TOP, 'soft', [[2.4, 0.9, 'door']]);
  wall(0, 4, 6, D, F1, TOP, 'soft', [[8.6, 0.9, 'door'], [12.4, 1, 'door']]);
  wall(2, 10, 0, 4, F1, TOP, 'soft');
  wall(0, 12.5, 0, D, F1, TOP, 'soft', [[1.6, 1, 'door'], [11.6, 1, 'door']]);
  wall(2, 7, 12.5, W, F1, TOP, 'soft', [[19.4, 1, 'door']]);
  floors(W, D, [9, 12.5], stair);
  outer(-1.8, 3, 8.4, -1.65, -0.15, 'deck', ['end', 'z0']);
  outer(15.6, 11.4, 9.8, D + 0.15, D + 1.4, 'deck', ['end', 'z1']);

  // the great room: the fire, and seats round it
  boxes.push({ min: [0.15, 0, 3.5], max: [0.95, up, 5.5], surf: 'stone', look: 'hearth' });
  box(4.3, 0, 4.5, 0.95, 0.82, 2.2, 'cloth', 'sofa');
  box(2.4, 0, 2, 0.85, 0.95, 0.85, 'cloth', 'armchair');
  box(2.7, 0, 4.5, 0.7, 0.42, 1.2, 'wood', 'table');
  box(6.9, 0, 2.6, 0.9, 0.78, 1.9, 'wood', 'table');
  box(8.65, 0, 6.4, 0.5, 2, 1.5, 'wood', 'bookcase');
  box(5.4, 0, 8.55, 1.4, 1.05, 0.6, 'wood', 'desk');
  // the kitchen and the boot room
  box(0.5, 0, 13.7, 0.65, 0.92, 2.2, 'wood', 'counter');
  box(3, 0, 12, 1.8, 0.92, 0.9, 'wood', 'counter');
  box(5.5, 0, 14.4, 0.75, 1.85, 0.75, 'metal', 'fridge');
  box(8.7, 0, 13.9, 0.45, 0.46, 1.5, 'wood', 'bench');
  box(6.4, 0, 10, 0.55, 2, 1.1, 'wood', 'wardrobe');
  // the hall
  box(9.4, 0, 6, 0.5, 1.05, 1.5, 'wood', 'desk');
  // the billiard room
  box(16.4, 0, 3, 2.7, 0.86, 1.5, 'wood', 'billiard');
  box(20.5, 0, 5.4, 0.6, 1.9, 0.9, 'wood', 'bookcase');
  box(13.4, 0, 5.4, 0.85, 0.95, 0.85, 'cloth', 'armchair');
  // the study
  box(16.4, 0, 8.2, 1.8, 0.76, 0.85, 'wood', 'desk');
  box(20.4, 0, 9.4, 0.9, 1.5, 0.8, 'metal', 'safe');
  box(12.95, 0, 7.4, 0.5, 2, 1.2, 'wood', 'bookcase');
  box(20.7, 0, 6.7, 0.45, 1.35, 1, 'metal', 'cabinet');
  // the boat store
  box(13.4, 0, 12.9, 4.2, 1.15, 1.5, 'wood', 'boat');
  box(20.2, 0, 11, 0.9, 0.9, 0.9, 'wood', 'crate');
  box(17.2, 0, 10.45, 2, 2, 0.5, 'metal', 'rack', true);
  box(9.6, 0, 14.4, 0.8, 1.2, 0.8, 'wood', 'crate');
  // the main bedroom and the bathroom
  box(3.4, F1, 4.4, 2, 0.6, 1.7, 'cloth', 'bed');
  box(8.6, F1, 5.1, 0.6, 2, 1.4, 'wood', 'wardrobe');
  box(7.4, F1, 0.75, 1.2, 0.76, 0.6, 'wood', 'desk');
  box(0.6, F1, 7.4, 0.8, 0.6, 1.7, 'stone', 'bath');
  box(3.2, F1, 6.5, 0.9, 0.85, 0.6, 'stone', 'basin');
  // the bunk room and the snug
  box(0.65, F1, 11.3, 0.95, 1.7, 2, 'wood', 'bunk');
  box(0.65, F1, 13.7, 0.95, 1.7, 2, 'wood', 'bunk');
  box(6.4, F1, 11.2, 2.2, 0.82, 0.95, 'cloth', 'sofa');
  box(6.4, F1, 14.5, 1.6, 0.6, 0.45, 'wood', 'cabinetlow');
  box(4.45, F1, 6.9, 0.5, 2, 1.2, 'wood', 'bookcase');
  // the guest room
  box(16.6, F1, 5.6, 2, 0.6, 1.7, 'cloth', 'bed');
  box(13, F1, 5.8, 0.6, 2, 1.3, 'wood', 'wardrobe');
  box(20.3, F1, 1, 0.8, 0.76, 1.4, 'wood', 'desk');
  // the trophy room
  box(16.2, F1, 10.4, 1.4, 1, 0.8, 'wood', 'plinth');
  box(19, F1, 14.4, 2.6, 2.1, 0.5, 'metal', 'rack', true);
  box(13.2, F1, 14, 0.8, 1.2, 0.8, 'wood', 'crate');
  box(17.4, F1, 7.5, 1.6, 0.9, 0.6, 'wood', 'crate');
  // the drive, the woodpile and the lake side
  box(15.5, 0, -7.5, 1.9, 1.5, 4.4, 'metal', 'van');
  box(19.4, 0, -1.2, 2.6, 1.2, 0.7, 'wood', 'logs');
  box(6, 0, -6.5, 2.4, 0.9, 0.7, 'wood', 'logs');
  box(23.4, 0, 8, 0.8, 1.3, 3, 'wood', 'logs');
  box(5, 0, 21, 4.2, 0.9, 1.4, 'wood', 'boat');
  box(-4.4, 0, 9, 1.4, 1.3, 1.8, 'stone', 'boulder');
  box(18.5, 0, 22, 2, 1.4, 1.5, 'stone', 'boulder');

  const warm: [number, number, number] = [10.5, 6.6, 3.2], cool: [number, number, number] = [6, 6.6, 6.6];
  const lamps: Lamp[] = [
    lamp(2.6, 6.6, 0, warm, 'shade'), lamp(6.6, 2.6, 0, warm, 'shade'), lamp(3, 12, 0, warm, 'shade'), lamp(7.5, 11.6, 0, warm, 'bulb'), lamp(10.2, 4.4, 0, warm, 'shade'),
    lamp(15.6, 3, 0, warm, 'shade'), lamp(17.4, 3, 0, warm, 'shade'), lamp(16.4, 8, 0, warm, 'shade'), lamp(12.4, 12.6, 0, cool, 'tube'), lamp(18.6, 12.6, 0, cool, 'tube'),
    lamp(4.4, 2.6, 1, warm, 'shade'), lamp(2, 8, 1, cool, 'bulb'), lamp(2.4, 12.6, 1, warm, 'bulb'), lamp(6.5, 9.6, 1, warm, 'shade'), lamp(10.4, 11.6, 1, warm, 'shade'), lamp(10.2, 2.4, 1, warm, 'shade'),
    lamp(16.6, 3, 1, warm, 'shade'), lamp(15, 11, 1, warm, 'shade'), lamp(18.8, 11.4, 1, warm, 'shade'),
  ];
  // the fire itself
  lamps.push({ x: 1.1, y: 0.5, z: 4.5, r: 9, g: 3.6, b: 0.9, look: 'fire' });

  return {
    id: 'lodge', name: 'Pinewater Lodge', W, D, stair, panels, boxes, rooms: LODGE, openings, lamps,
    sites: [
      { name: 'Billiard room and study', rooms: ['billiard', 'study'], spots: [[19, F0, 2], [18.6, F0, 8.2]] },
      { name: 'Great room and kitchen', rooms: ['great', 'kitchen'], spots: [[6, F0, 5.6], [4.4, F0, 13.4]] },
      { name: 'Main bedroom and snug', rooms: ['master', 'snug'], spots: [[6.4, F1, 2.6], [7.2, F1, 9]] },
      { name: 'Guest room and trophy room', rooms: ['guest', 'trophy'], spots: [[18.6, F1, 3], [15.4, F1, 12.4]] },
    ],
    eyes: [
      { name: 'Drive', x: 12, y: 2.9, z: -0.35, yaw: 0.2 }, { name: 'Hall', x: 9.25, y: 2.7, z: 9.7, yaw: -0.4 }, { name: 'Landing', x: 12.25, y: 5.8, z: 14.6, yaw: 0.35 }, { name: 'Lake side', x: 9, y: 3, z: 15.35, yaw: 3.5 },
    ],
    spawns: [
      { name: 'The drive', x: 10.2, z: -12, yaw: Math.PI },
      { name: 'The jetty', x: 12.5, z: 24, yaw: 0 },
      { name: 'The woods', x: 29.5, z: 5, yaw: Math.PI / 2 },
    ],
    outside: ['planks', '#6b4a2c'], plinth: ['stone', '#7f7a70'], roof: ['slate', '#4a4a4c'], ground: ['earth', '#5c5344'], trim: '#3d2a1b',
    // the last of the sun, low over the drive
    sun: unit(-0.62, 0.2, -0.76), sunC: [6.2, 3.1, 1.25], skyUp: [0.216, 0.241, 0.423], skyLow: [0.554, 0.354, 0.387],
  };
}

/** the room a point is in, or null outside */
export function roomAt(rooms: Room[], x: number, y: number, z: number): Room | null {
  const f = y > F1 - 0.4 ? 1 : 0;
  for (const r of rooms) if (r.floor === f && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
  return null;
}
