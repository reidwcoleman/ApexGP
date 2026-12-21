import * as THREE from 'three';
import { G, HALF, angDiff, clamp, damp, lerp, rng } from './shared.ts';
import { POIS, type Island } from './island.ts';
import { CYL, type Body, type Solids } from './solids.ts';
import { Geo, type Paint } from './geo.ts';

/** Getting about: the ropeways strung between places, the bells that call a friend back, and the skiffs. */
export interface Rope { ax: number; ay: number; az: number; bx: number; by: number; bz: number; len: number; sag: number; gy: [number, number] }
export interface Bell { x: number; y: number; z: number; name: string }
export const ropeAt = (r: Rope, u: number): [number, number, number] => [lerp(r.ax, r.bx, u), lerp(r.ay, r.by, u) - r.sag * 4 * u * (1 - u), lerp(r.az, r.bz, u)];

const LINES: [string, string][] = [['pine', 'copper'], ['priory', 'copper'], ['mill', 'heather'], ['kiln', 'gannet'], ['quay', 'tarn'], ['slip', 'kiln'], ['copper', 'quay'], ['priory', 'heather'], ['mill', 'tarn'], ['pine', 'kiln'], ['frost', 'pine'], ['frost', 'bright'], ['fair', 'kiln'], ['petal', 'heather'], ['saffron', 'tarn'], ['grey', 'priory'], ['star', 'copper'], ['moss', 'heather'], ['holt', 'copper'], ['ford', 'tarn'], ['reach', 'fair'], ['salt', 'quay'], ['cold', 'frost'], ['wester', 'petal']];
export class Ways {
  readonly ropes: Rope[] = [];
  readonly bells: Bell[] = [];
  readonly berths: { x: number; z: number; yaw: number }[] = [];
  constructor(isl: Island, S: Solids) {
    const open = (x: number, z: number, r: number) => isl.heightAt(x, z) > 1.2 && isl.slopeAt(x, z) < 0.45 && S.clear(x, isl.heightAt(x, z) + 0.15, z, r, 3);
    const by = new Map(POIS.map((p) => [p.id, p]));
    for (const p of POIS) {
      // the bell stands in the open, as near the middle as there is room
      let best: [number, number] | null = null, bd = 1e9;
      for (let a = 0; a < 40; a++) for (let q = 3; q < p.r; q += 3) {
        const x = p.x + Math.cos(a * 0.157 * 1.0001 * Math.PI) * q, z = p.z + Math.sin(a * 0.157 * Math.PI) * q;
        if (q < bd && open(x, z, 1.8)) (bd = q), (best = [x, z]);
      }
      if (best) this.bells.push({ x: best[0], y: isl.heightAt(best[0], best[1]), z: best[1], name: p.name });
    }
    const busy = isl.props.filter((q) => q.t === 'vendor' || q.t === 'anvil' || q.t === 'campfire');
    const foot = (p: { x: number; z: number; r: number }, q: { x: number; z: number }): [number, number] | null => {
      const a = Math.atan2(q.z - p.z, q.x - p.x);
      for (let k = 0; k < 60; k++) {
        const t = a + (k % 2 ? 1 : -1) * Math.floor(k / 10) * 0.16, R = p.r * (0.55 + (k % 10) * 0.07), x = p.x + Math.cos(t) * R, z = p.z + Math.sin(t) * R;
        // (not on top of the bell, nor of anybody's stall, bench or fire: whoever comes to those means to use them)
        if (open(x, z, 1.2) && this.bells.every((b) => Math.hypot(b.x - x, b.z - z) > 5) && busy.every((b) => Math.hypot(b.x - x, b.z - z) > 6)) return [x, z];
      }
      return null;
    };
    for (const [a, b] of LINES) {
      const A = foot(by.get(a)!, by.get(b)!), B = foot(by.get(b)!, by.get(a)!);
      if (!A || !B) continue;
      const ga = isl.heightAt(...A), gb = isl.heightAt(...B), len = Math.hypot(A[0] - B[0], A[1] - B[1]);
      for (let up = 9; up <= 34; up += 1.5) {
        const r: Rope = { ax: A[0], ay: ga + up, az: A[1], bx: B[0], by: gb + up, bz: B[1], len, sag: len * 0.018, gy: [ga, gb] };
        let ok = true;
        for (let k = 1; k < 80 && ok; k++) {
          const [x, y, z] = ropeAt(r, k / 80);
          if (S.floorAt(x, z, 999, 1.2).y > y - 3) ok = false;
        }
        if (ok) {
          this.ropes.push(r);
          break;
        }
      }
    }
    for (const r of this.ropes) for (const e of [0, 1]) {
      const x = e ? r.bx : r.ax, z = e ? r.bz : r.az, g = r.gy[e as 0 | 1];
      S.add(CYL, x - 0.28, g - 1, z - 0.28, x + 0.28, g + (e ? r.by : r.ay) - g, z + 0.28, null);
    }
    for (const b of this.bells) for (const s of [-0.95, 0.95]) S.add(CYL, b.x + s - 0.13, b.y - 1, b.z - 0.13, b.x + s + 0.13, b.y + 2.9, b.z + 0.13, null);
    // places by the road for a skiff to lie
    const r = rng(77);
    for (const road of isl.roads) for (let k = 14; k < road.length - 10; k += 22) {
      const p = road[k], q = road[Math.min(road.length - 1, k + 2)], yaw = Math.atan2(q.x - p.x, q.z - p.z), s = r() < 0.5 ? 1 : -1, x = p.x + Math.cos(yaw) * 4 * s, z = p.z - Math.sin(yaw) * 4 * s;
      if (open(x, z, 2)) this.berths.push({ x, z, yaw });
    }
  }
  /** the nearest place to catch a line: [rope, where along it] */
  grab(x: number, y: number, z: number): { r: number; u: number; d: number } | null {
    let best: { r: number; u: number; d: number } | null = null;
    this.ropes.forEach((r, i) => {
      // at the foot of a mast, or anywhere the line itself is in reach
      for (const e of [0, 1] as const) {
        const d = Math.hypot(x - (e ? r.bx : r.ax), z - (e ? r.bz : r.az));
        if (d < 2.6 && Math.abs(y - r.gy[e]) < 4 && (!best || d < best.d)) best = { r: i, u: e ? 0.985 : 0.015, d };
      }
      const dx = r.bx - r.ax, dz = r.bz - r.az, u = clamp(((x - r.ax) * dx + (z - r.az) * dz) / (r.len * r.len), 0.02, 0.98), p = ropeAt(r, u), d = Math.hypot(x - p[0], y + 2 - p[1], z - p[2]);
      if (d < 2 && (!best || d < best.d)) best = { r: i, u, d };
    });
    return best;
  }
  geo(): THREE.BufferGeometry {
    const g = new Geo(), WD: Paint = { l: 'wood', c: 0x9c6238, b: 0.03, turn: true }, BR: Paint = { l: 'plain', c: 0xd99a4a, metal: 0.8, b: 0.01 }, RP: Paint = { l: 'cloth', c: 0x6b5a44 };
    for (const r of this.ropes) {
      const yaw = Math.atan2(r.bx - r.ax, r.bz - r.az);
      for (const e of [0, 1]) {
        const x = e ? r.bx : r.ax, z = e ? r.bz : r.az, y0 = r.gy[e as 0 | 1], y1 = e ? r.by : r.ay;
        g.at(x, y0, z, yaw).box(-0.2, -1.5, -0.2, 0.2, y1 - y0 + 0.5, 0.2, WD).box(-0.95, y1 - y0 - 0.12, -0.12, 0.95, y1 - y0 + 0.14, 0.12, WD).box(-0.5, 0, -0.5, 0.5, 0.5, 0.5, { l: 'stone', c: 0xd9d2c0, b: 0.06 });
        for (let k = 1; k < (y1 - y0) / 3; k++) g.box(-0.24, k * 3, -0.24, 0.24, k * 3 + 0.14, 0.24, BR);
        g.box(-0.16, y1 - y0 - 0.5, -0.16, 0.16, y1 - y0 - 0.16, 0.16, { l: 'plain', c: 0xffc46a, glow: 2.2 });
        // a pennant to find it by
        g.box(0.02, y1 - y0 + 0.5, -0.02, 0.06, y1 - y0 + 2.4, 0.02, BR).box(0.06, y1 - y0 + 1.5, -0.012, 1.5, y1 - y0 + 2.3, 0.012, { l: 'cloth', c: 0x35d0c3 }).end();
      }
      const n = Math.ceil(r.len / 5);
      for (let k = 0; k < n; k++) {
        const a = ropeAt(r, k / n), b = ropeAt(r, (k + 1) / n), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.hypot(dx, dz), l = Math.hypot(h, dy);
        g.at(a[0], a[1], a[2], Math.atan2(dx, dz)).at(0, 0, 0, 0, -Math.atan2(dy, h)).box(-0.022, -0.022, 0, 0.022, 0.022, l, RP).end().end();
      }
    }
    for (const b of this.bells) {
      g.at(b.x, b.y, b.z);
      for (const s of [-0.95, 0.95]) g.box(s - 0.12, -1, -0.12, s + 0.12, 2.9, 0.12, WD);
      g.box(-1.3, 2.8, -0.14, 1.3, 3.06, 0.14, WD).box(-1.45, 3.06, -0.5, 1.45, 3.14, 0.5, { l: 'ribs', c: 0x35a79c });
      g.ball(0, 2.22, 0, 0.36, 2, BR).box(-0.42, 1.86, -0.42, 0.42, 2.0, 0.42, BR).box(-0.04, 2.5, -0.04, 0.04, 2.82, 0.04, RP).box(-0.05, 1.6, -0.05, 0.05, 1.9, 0.05, BR).end();
    }
    const q = g.build();
    q.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count * 4).fill(1), 4));
    return q;
  }
}

// ---------------------------------------------------------------------------------- skiffs
/** A small boat that rides a hand's breadth over land and water alike. One steers; three can ride and shoot. */
export interface Skiff {
  id: number;
  b: Body;
  yaw: number; pitch: number; roll: number;
  turn: number;
  hp: number;
  seats: (number | null)[];
  fuel: number;
  boost: boolean;
  hop: boolean;
  /** whoever it last ran into, and when */
  bump: Map<number, number>;
  net: { x: number; y: number; z: number; yaw: number } | null;
  /** a buggy: wheels, so quick on a road, slow off it, and no use in deep water */
  car: boolean;
}
export const SKIFF_HP = 700;
export const SEATS: [number, number, number][] = [[0, 0.18, -0.55], [-0.5, 0.18, 0.5], [0.5, 0.18, 0.5], [0, 0.18, -1.5]];
export const CAR_SEATS: [number, number, number][] = [[-0.42, 0.12, 0.05], [0.42, 0.12, 0.05], [-0.42, 0.22, -1.05], [0.42, 0.22, -1.05]];
export const skiff = (id: number, x: number, y: number, z: number, yaw: number, car = false): Skiff => ({ car, id, b: { x, y, z, vx: 0, vy: 0, vz: 0, r: 1.15, h: 1.3, ground: true, on: null, wall: 0 }, yaw, pitch: 0, roll: 0, turn: 0, hp: SKIFF_HP, seats: [null, null, null, null], fuel: 1, boost: false, hop: false, bump: new Map(), net: null });
export function seatAt(s: Skiff, n: number): [number, number, number] {
  const [x, y, z] = (s.car ? CAR_SEATS : SEATS)[n], c = Math.cos(s.yaw), q = Math.sin(s.yaw);
  return [s.b.x + x * c + z * q, s.b.y + y + Math.sin(-s.pitch) * z * 0.9, s.b.z + z * c - x * q];
}
/** one step of steering (or of lying idle): returns how hard it hit something */
export function sail(s: Skiff, S: Solids, isl: Island, dt: number, i: { mx: number; mz: number; sprint: boolean; jump: boolean } | null): number {
  const b = s.b, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
  let f = b.vx * sn + b.vz * cs, l = -b.vx * cs + b.vz * sn;
  const thr = i?.mz ?? 0, st = i?.mx ?? 0;
  s.boost = !!i?.sprint && s.fuel > 0.02 && thr > 0.2;
  s.fuel = clamp(s.fuel + (s.boost ? -dt / 3.2 : dt / 7));
  // a buggy wants a road under it, and wants nothing to do with the sea
  const car = s.car, road = car && (isl.splatAt(b.x, b.z, 0) > 0.3 || isl.splatAt(b.x, b.z, 3) > 0.35), deep = car && isl.heightAt(b.x, b.z) < -0.8 && b.y < 0.4;
  const top = car ? (deep ? 2.5 : (road ? 26.5 : 17) * (s.boost ? 1.28 : 1)) : s.boost ? 28 : 18.5;
  f += (thr > 0 ? (car ? (road ? 23 : 17) : 17) * (s.boost ? 1.7 : 1) : 15) * thr * dt * (f > top ? 0 : 1);
  if (deep) f *= Math.exp(-3 * dt);
  f *= Math.exp(-(i ? (thr ? 0.12 : 0.55) : 1.6) * dt);
  if (f > top) f = damp(f, top, 1.6, dt);
  f = Math.max(-8, f);
  // (tyres hold the line; the brake lever lets the back step out)
  l *= Math.exp(-(car ? (i?.jump ? 1.1 : 8) : Math.abs(st) > 0.1 && f > 9 ? 1.9 : 3.4) * dt);
  if (car && i?.jump) f *= Math.exp(-1.4 * dt);
  const want = -st * (car ? 2.25 : 1.95) * clamp(Math.abs(f) / 6, car ? 0 : 0.25, 1) * (f < -0.5 ? -1 : 1);
  s.turn = damp(s.turn, want, 6, dt);
  s.yaw += s.turn * dt;
  b.vx = sn * f - cs * l;
  b.vz = cs * f + sn * l;
  b.ground = true;
  const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vz) * dt) / 0.5));
  b.wall = 0;
  for (let k = 0; k < n; k++) {
    b.x = clamp(b.x + (b.vx * dt) / n, -HALF + 8, HALF - 8);
    b.z = clamp(b.z + (b.vz * dt) / n, -HALF + 8, HALF - 8);
    S.shove(b, 0.95);
  }
  const sea = car ? -1.5 : 0.05, at = (d: number) => Math.max(sea, S.floorAt(b.x + sn * d, b.z + cs * d, b.y + 1.3, 0.2).y), g0 = at(1.6), g1 = at(-1.6), side = (d: number) => Math.max(sea, isl.heightAt(b.x - cs * d, b.z + sn * d)), g = Math.max((g0 + g1) / 2, at(0)) + (car ? 0.52 : 0.42);
  const low = b.y < g + 0.5;
  if (i?.jump && !s.hop && low && !car) b.vy = 8.5;
  s.hop = !!i?.jump;
  b.vy += (low && b.vy < 6 ? (g - b.y) * (car ? 150 : 95) - b.vy * (car ? 19 : 13) : -20) * dt;
  b.y += b.vy * dt;
  if (b.y < g - 0.4) (b.y = g - 0.4), (b.vy = Math.max(0, b.vy));
  s.pitch = damp(s.pitch, low ? -Math.atan2(g0 - g1, 3.2) - thr * 0.04 - (s.boost ? 0.07 : 0) : -clamp(b.vy * 0.03, -0.35, 0.35), 7, dt);
  s.roll = damp(s.roll, clamp(s.turn * f * 0.018, -0.42, 0.42) + (low ? Math.atan2(side(1) - side(-1), 2) : 0), 6, dt);
  return b.wall;
}
/** an open buggy: tube frame, four fat tyres, two seats and a bench behind */
export function buggyGeo(c: number): THREE.BufferGeometry {
  const g = new Geo(), BODY: Paint = { l: 'plain', c, metal: 0.3, b: 0.03 }, DK: Paint = { l: 'plate', c: 0x2a3238, metal: 0.5, b: 0.012 }, TY: Paint = { l: 'plain', c: 0x1b1f22 }, HUB: Paint = { l: 'plain', c: 0xc9d0d3, metal: 0.8 }, SEAT: Paint = { l: 'cloth', c: 0x6b4a36, b: 0.04 }, CR: Paint = { l: 'plain', c: 0xf4ead2, b: 0.02 };
  // (the ground is half a metre under the middle)
  g.box(-0.78, -0.2, -1.75, 0.78, -0.06, 1.55, DK);
  // the nose, its grille and lamps; the tub's sides; the tail with a spare on it
  g.box(-0.72, -0.06, 0.75, 0.72, 0.34, 1.6, BODY).at(0, 0.34, 0.75, 0, -0.16).box(-0.7, -0.03, 0, 0.7, 0.03, 0.86, BODY).end().box(-0.5, 0, 1.6, 0.5, 0.26, 1.66, DK);
  for (const x of [-0.56, 0.56]) g.at(x, 0.2, 1.62).ball(0, 0, 0, [0.12, 0.12, 0.07], 1, { l: 'plain', c: 0xfff0c8, glow: 2.6 }).end();
  for (const s of [-1, 1]) g.box(s * 0.78 - 0.05, -0.06, -1.7, s * 0.78 + 0.05, 0.3, 0.75, BODY).box(s * 0.82 - 0.03, 0.02, -1.5, s * 0.82 + 0.03, 0.08, 0.6, CR);
  g.box(-0.78, -0.06, -1.78, 0.78, 0.42, -1.66, BODY).at(0, 0.2, -1.86, Math.PI / 2, 0, Math.PI / 2).lathe([[0.16, -0.11], [0.36, -0.11], [0.36, 0.11], [0.16, 0.11]], 14, TY).end();
  for (const x of [-0.6, 0.38]) g.box(x, 0.12, -1.8, x + 0.22, 0.24, -1.76, { l: 'plain', c: 0xff3a2a, glow: 1.4 });
  // wheels out at the corners under arched guards
  for (const x of [-0.98, 0.98]) for (const z of [-1.2, 1.05]) {
    g.at(x, -0.1, z, 0, 0, Math.PI / 2).lathe([[0, -0.17], [0.3, -0.17], [0.4, -0.13], [0.4, 0.13], [0.3, 0.17], [0, 0.17]], 16, TY).lathe([[0.2, -0.18], [0.2, 0.18], [0, 0.19]], 10, HUB).end();
    g.box(x - 0.2, 0.3, z - 0.44, x + 0.2, 0.36, z + 0.44, BODY).at(x, 0.33, z + 0.44, 0, 0.7).box(-0.2, -0.03, 0, 0.2, 0.03, 0.2, BODY).end().at(x, 0.33, z - 0.44, 0, Math.PI - 0.7).box(-0.2, -0.03, 0, 0.2, 0.03, 0.2, BODY).end();
  }
  // seats, the wheel on its column, a windscreen frame and the hoop over the back
  for (const x of [-0.42, 0.42]) g.box(x - 0.27, -0.06, -0.22, x + 0.27, 0.1, 0.34, SEAT).at(x, 0.1, -0.22, 0, 0.14).box(-0.27, 0, -0.1, 0.27, 0.62, 0, SEAT).end();
  g.box(-0.7, -0.06, -1.36, 0.7, 0.2, -0.78, SEAT).at(0, 0.2, -1.36, 0, 0.1).box(-0.7, 0, -0.1, 0.7, 0.5, 0, SEAT).end();
  g.tube([[-0.42, 0.3, 0.78, 0.022], [-0.42, 0.5, 0.52, 0.022]], 6, DK).at(-0.42, 0.52, 0.5, 0, -0.9).lathe([[0.15, -0.02], [0.19, -0.02], [0.19, 0.02], [0.15, 0.02]], 14, DK).end();
  const bar = (p: [number, number, number][]) => g.tube(p.map(([x, y, z]) => [x, y, z, 0.035] as [number, number, number, number]), 6, CR);
  for (const s of [-1, 1]) bar([[s * 0.72, 0.3, 0.74], [s * 0.7, 0.98, 0.56]]), bar([[s * 0.76, 0.3, -0.5], [s * 0.72, 1.36, -0.6], [s * 0.7, 1.36, -1.3], [s * 0.76, 0.3, -1.62]]);
  bar([[-0.7, 0.98, 0.56], [0.7, 0.98, 0.56]]); bar([[-0.72, 1.36, -0.6], [0.72, 1.36, -0.6]]); bar([[-0.7, 1.36, -1.3], [0.7, 1.36, -1.3]]);
  const q = g.build();
  q.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count * 4).fill(1), 4));
  return q;
}
export function skiffGeo(): THREE.BufferGeometry {
  const g = new Geo(), HULL: Paint = { l: 'planks', c: 0x2f8f96, b: 0.02 }, TRIM: Paint = { l: 'wood', c: 0xf0a23a, b: 0.015, turn: true }, WD: Paint = { l: 'wood', c: 0x9c6238, b: 0.015, turn: true }, BR: Paint = { l: 'plain', c: 0xd99a4a, metal: 0.85, b: 0.008 };
  // the hull in stations, stern to stem: half-width, keel, rail
  const st: [number, number, number, number][] = [[-2.25, 0.82, -0.12, 0.52], [-1.4, 1.0, -0.28, 0.46], [-0.3, 1.06, -0.32, 0.44], [0.9, 0.94, -0.28, 0.5], [1.8, 0.58, -0.14, 0.66], [2.55, 0.06, 0.16, 0.92]];
  const P = (q: [number, number, number, number], s: number, k: number): number[] => (k === 0 ? [0, q[2], q[0]] : k === 1 ? [s * q[1] * 0.74, q[2] + 0.08, q[0]] : [s * q[1], q[3], q[0]]);
  for (let k = 0; k < st.length - 1; k++) for (const s of [-1, 1]) for (let e = 0; e < 2; e++) {
    const a = P(st[k], s, e), b = P(st[k + 1], s, e), c = P(st[k + 1], s, e + 1), d = P(st[k], s, e + 1), hp = { ...HULL, c: e ? 0x2f8f96 : 0xf0e6d2 };
    const inn = (q: number[]) => [q[0] - 0.07 * s, q[1], q[2]], wp = { ...WD, c: 0xb98a5c };
    if (s > 0) g.quad(a, b, c, d, hp), g.quad(inn(d), inn(c), inn(b), inn(a), wp);
    else g.quad(d, c, b, a, hp), g.quad(inn(a), inn(b), inn(c), inn(d), wp);
  }
  for (let k = 0; k < st.length - 1; k++) for (const s of [-1, 1]) {
    const a = st[k], b = st[k + 1], dx = (b[1] - a[1]) * s, dy = b[3] - a[3], dz = b[0] - a[0], h = Math.hypot(dx, dz);
    g.at(a[1] * s, a[3], a[0], Math.atan2(dx, dz)).at(0, 0, 0, 0, -Math.atan2(dy, h)).box(-0.07, -0.05, -0.02, 0.07, 0.06, Math.hypot(h, dy) + 0.02, TRIM).end().end();
  }
  g.box(-0.82, -0.12, -2.28, 0.82, 0.55, -2.18, HULL).box(-0.78, 0, -2.2, 0.78, 0.06, 1.7, { l: 'planks', c: 0xc49a6a });
  for (const z of [-1.75, -0.8, 0.3]) g.box(-0.86, 0.14, z, 0.86, 0.22, z + 0.34, WD);
  // the burner at the stern, its vents, and the lamp at the bow
  g.box(-0.34, 0.5, -2.5, 0.34, 0.92, -1.96, BR);
  for (const s of [-0.2, 0.2]) g.box(s - 0.12, 0.58, -2.62, s + 0.12, 0.84, -2.5, { l: 'plain', c: 0x58e0ff, glow: 3 });
  for (const s of [-1, 1]) for (const z of [-1.3, 0.9]) g.box(s * 0.62 - 0.2, -0.3, z - 0.3, s * 0.62 + 0.2, -0.22, z + 0.3, { l: 'plain', c: 0x58e0ff, glow: 2.4 });
  g.box(-0.035, 0.9, 2.28, 0.035, 1.3, 2.34, WD).box(-0.1, 1.02, 2.34, 0.1, 1.24, 2.52, { l: 'plain', c: 0xffc46a, glow: 3 });
  // a stub of a mast with a furled sail, and the tiller
  g.box(-0.05, 0.1, 0.98, 0.05, 1.9, 1.08, WD).box(-0.75, 1.62, 0.94, 0.75, 1.8, 1.12, { l: 'cloth', c: 0xf4ead2, b: 0.05 }).box(0.0, 1.84, 1.02, 0.5, 2.1, 1.04, { l: 'cloth', c: 0xff6b35 });
  g.at(0, 0.62, -1.2, 0, 0.2).box(-0.03, 0, -0.75, 0.03, 0.06, 0.35, WD).end();
  const q = g.build();
  q.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count * 4).fill(1), 4));
  return q;
}
void angDiff; void G;
