import { Panel, Panels, type Axis, type Kind, type Rect } from './panels.ts';

/**
 * Tannery Row: a small-town auction house with the owner's flat over it. Brick outside, board and stud inside, a stair
 * up the hall and an iron one up the back. 22 m by 15, x across the front, z going back from the street, y up. All of it
 * is numbers here: what is drawn, what is walked on and what the light does come from the same lists.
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
}
export interface Room { name: string; label: string; floor: 0 | 1; x0: number; z0: number; x1: number; z1: number; tint: string }
/** a way through a wall that can be boarded up; window: with a sill to climb */
export interface Opening { id: number; ax: 0 | 2; c: number; u0: number; u1: number; v0: number; v1: number; window: boolean; outer: boolean }
export interface Lamp { x: number; y: number; z: number; r: number; g: number; b: number; look: 'tube' | 'shade' | 'bulb' }
/** two spots in one or two rooms the attackers can plant at */
export interface Site { name: string; rooms: string[]; spots: [number, number, number][] }

export const W = 22, D = 15;
/** the floors' tops, and the roof's underside */
export const F0 = 0, F1 = 3.2, TOP = 6.2;
const T_IN = 0.14, T_OUT = 0.3, T_FLOOR = 0.24;
const DOOR = 2.1;

export interface Building {
  panels: Panels;
  boxes: Box[];
  rooms: Room[];
  openings: Opening[];
  lamps: Lamp[];
  sites: Site[];
  /** where the attackers come from, outside */
  spawns: { name: string; x: number; z: number; yaw: number }[];
}

const ROOMS: Room[] = [
  { name: 'saleroom', label: 'Saleroom', floor: 0, x0: 0, z0: 0, x1: 8, z1: 9, tint: '#6d7f74' },
  { name: 'kitchen', label: 'Kitchen', floor: 0, x0: 0, z0: 9, x1: 8, z1: 15, tint: '#c9c2ab' },
  { name: 'hall', label: 'Hall', floor: 0, x0: 8, z0: 0, x1: 13, z1: 15, tint: '#b9ad95' },
  { name: 'office', label: 'Office', floor: 0, x0: 13, z0: 0, x1: 22, z1: 6, tint: '#8c9aa3' },
  { name: 'strongroom', label: 'Strongroom', floor: 0, x0: 13, z0: 6, x1: 22, z1: 11, tint: '#a8a396' },
  { name: 'loading', label: 'Loading bay', floor: 0, x0: 13, z0: 11, x1: 22, z1: 15, tint: '#97917f' },
  { name: 'gallery', label: 'Gallery', floor: 1, x0: 0, z0: 0, x1: 8, z1: 7, tint: '#8a4f43' },
  { name: 'archive', label: 'Archive', floor: 1, x0: 0, z0: 7, x1: 8, z1: 15, tint: '#b3a98f' },
  { name: 'landing', label: 'Landing', floor: 1, x0: 8, z0: 0, x1: 13, z1: 15, tint: '#b9ad95' },
  { name: 'lounge', label: 'Lounge', floor: 1, x0: 13, z0: 0, x1: 22, z1: 7, tint: '#7b8a72' },
  { name: 'bedroom', label: 'Bedroom', floor: 1, x0: 13, z0: 7, x1: 18, z1: 15, tint: '#9b8f9c' },
  { name: 'bathroom', label: 'Bathroom', floor: 1, x0: 18, z0: 7, x1: 22, z1: 15, tint: '#b8c4c2' },
];

/** the stairwell: the hole in the upper floor, and the flight under it */
export const STAIR = { x0: 8.1, x1: 9.4, z0: 4, z1: 9, steps: 16 };

export function build(): Building {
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

  // ---- the shell
  const up = F1 - T_FLOOR;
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

  // ---- floors: the ground, the boards between (with the stairwell left out), the roof
  panels.add(new Panel(1, F0 - 0.15, 0.3, { u0: 0, v0: 0, u1: W, v1: D }, 'hard'));
  panels.add(new Panel(1, F1 - T_FLOOR / 2, T_FLOOR, { u0: 0, v0: 0, u1: 8, v1: D }, 'floor'));
  panels.add(new Panel(1, F1 - T_FLOOR / 2, T_FLOOR, { u0: 8, v0: 0, u1: 13, v1: D }, 'floor', [{ u0: STAIR.x0, v0: STAIR.z0, u1: STAIR.x1, v1: STAIR.z1 }]));
  panels.add(new Panel(1, F1 - T_FLOOR / 2, T_FLOOR, { u0: 13, v0: 0, u1: W, v1: D }, 'floor'));
  panels.add(new Panel(1, TOP + 0.15, 0.3, { u0: 0, v0: 0, u1: W, v1: D }, 'hard'));

  // ---- stairs
  const run = (STAIR.z1 - STAIR.z0) / STAIR.steps, rise = F1 / STAIR.steps;
  for (let k = 0; k < STAIR.steps; k++) {
    const z = STAIR.z0 + k * run;
    boxes.push({ min: [STAIR.x0, 0, z], max: [STAIR.x1 - 0.05, (k + 1) * rise, STAIR.z1], surf: 'wood', look: 'step' });
  }
  // the balustrade round the well: two sides, open where the stair arrives
  boxes.push({ min: [STAIR.x1, F1, STAIR.z0 - 0.05], max: [STAIR.x1 + 0.08, F1 + 1, STAIR.z1], surf: 'wood', look: 'rail', thin: true });
  boxes.push({ min: [STAIR.x0, F1, STAIR.z0 - 0.08], max: [STAIR.x1 + 0.08, F1 + 1, STAIR.z0], surf: 'wood', look: 'rail', thin: true });
  // the iron stair up the back, and the platform at the door
  const bx0 = 5.4, bx1 = 10.2, n = 16;
  for (let k = 0; k < n; k++) {
    const x = bx0 + (k * (bx1 - bx0)) / n;
    boxes.push({ min: [x, (k + 1) * (F1 / n) - 0.06, D + 0.2], max: [x + (bx1 - bx0) / n + 0.04, (k + 1) * (F1 / n), D + 1.4], surf: 'metal', look: 'tread' });
  }
  boxes.push({ min: [bx1, F1 - 0.08, D + 0.1], max: [bx1 + 1.6, F1, D + 1.4], surf: 'metal', look: 'tread' });
  boxes.push({ min: [bx1 + 1.55, F1, D + 0.15], max: [bx1 + 1.6, F1 + 1, D + 1.4], surf: 'metal', look: 'ironrail', thin: true });
  boxes.push({ min: [bx1, F1, D + 1.35], max: [bx1 + 1.6, F1 + 1, D + 1.4], surf: 'metal', look: 'ironrail', thin: true });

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
  const lamp = (x: number, z: number, f: 0 | 1, c: [number, number, number], look: Lamp['look']): Lamp => ({ x, y: (f ? TOP : up) - (look === 'tube' ? 0.12 : 0.55), z, r: c[0], g: c[1], b: c[2], look });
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
  return { panels, boxes, rooms: ROOMS, openings, lamps, sites, spawns };
}

/** the room a point is in, or null outside */
export function roomAt(rooms: Room[], x: number, y: number, z: number): Room | null {
  const f = y > F1 - 0.4 ? 1 : 0;
  for (const r of rooms) if (r.floor === f && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
  return null;
}
