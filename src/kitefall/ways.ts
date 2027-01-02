import * as THREE from 'three';
import { G, HALF, angDiff, clamp, damp, lerp, rng } from './shared.ts';
import { POIS, type Island } from './island.ts';
import { CYL, type Body, type Solids } from './solids.ts';
import { Geo, type Paint } from './geo.ts';
import { CARS, RIDE, kindOf } from './cars.ts';

/** Getting about: the ropeways strung between places, the bells that call a friend back, and the cars. */
export interface Rope { ax: number; ay: number; az: number; bx: number; by: number; bz: number; len: number; sag: number; gy: [number, number] }
export interface Bell { x: number; y: number; z: number; name: string }
export const ropeAt = (r: Rope, u: number): [number, number, number] => [lerp(r.ax, r.bx, u), lerp(r.ay, r.by, u) - r.sag * 4 * u * (1 - u), lerp(r.az, r.bz, u)];

const LINES: [string, string][] = [['copper', 'star'], ['copper', 'halcyon'], ['copper', 'fair'], ['copper', 'tarn'], ['halcyon', 'bright'], ['pine', 'grey'], ['pine', 'priory'], ['pine', 'frost'], ['frost', 'bright'], ['bright', 'gannet'], ['fair', 'quay'], ['fair', 'slip'], ['quay', 'topsy'], ['tarn', 'mill'], ['mill', 'petal'], ['mill', 'saffron'], ['saffron', 'topsy'], ['petal', 'prism'], ['prism', 'star'], ['prism', 'moss'], ['moss', 'priory'], ['priory', 'grey'], ['star', 'priory']];
export class Ways {
  readonly ropes: Rope[] = [];
  readonly bells: Bell[] = [];
  readonly berths: { x: number; z: number; yaw: number }[] = [];
  /** the fair's switchback: points round a closed track, a couple of metres apart (the same curve tools/kitefall/blender/realms.py draws it along) */
  readonly rail: { x: number; y: number; z: number }[] = [];
  /** the nearest point of the track to somebody's feet, if they're on it */
  onRail(x: number, y: number, z: number, r = 1.15): number {
    let best = -1, bd = r * r;
    const l = this.rail;
    if (!l.length || Math.abs(x - this.mid[0]) > 80 || Math.abs(z - this.mid[1]) > 70) return -1;
    for (let i = 0; i < l.length; i++) { const d = (l[i].x - x) ** 2 + (l[i].z - z) ** 2; if (d < bd && Math.abs(l[i].y - y) < 0.7) (bd = d), (best = i); }
    return best;
  }
  private mid = [0, 0];
  constructor(isl: Island, S: Solids) {
    const open = (x: number, z: number, r: number) => isl.heightAt(x, z) > 1.2 && isl.slopeAt(x, z) < 0.45 && S.clear(x, isl.heightAt(x, z) + 0.15, z, r, 3);
    const by = new Map(POIS.map((p) => [p.id, p]));
    const co = isl.props.find((p) => p.t === 'coaster');
    if (co) {
      this.mid = [co.x, co.z];
      for (let i = 0; i < 192; i++) { const a = (i / 192) * Math.PI * 2, r = 1 + 0.12 * Math.sin(a * 3); this.rail.push({ x: co.x + Math.cos(a) * 56 * r, y: co.y + 11.2 + 8 * Math.sin(a * 2 + 0.6) + 4 * Math.sin(a * 5), z: co.z + Math.sin(a) * 44 * r }); }
      // (at its two lowest it goes a little into the rise of the ground: whoever's riding skims over the grass there, and isn't drawn through it)
      for (const q of this.rail) q.y = Math.max(q.y, isl.heightAt(q.x, q.z) + 0.12);
    }
    const way = isl.props.filter((w) => w.t === 'street' || w.t === 'crossing' || w.t === 'runway');
    for (const p of POIS) {
      // the beacon stands in the open, as near the middle as there is room, out of the road
      let best: [number, number] | null = null, bd = 1e9;
      for (let a = 0; a < 40; a++) for (let q = 3; q < p.r; q += 3) {
        const x = p.x + Math.cos(a * 0.157 * 1.0001 * Math.PI) * q, z = p.z + Math.sin(a * 0.157 * Math.PI) * q;
        if (q < bd && open(x, z, 1.8) && isl.splatAt(x, z, 0) < 0.4 && !way.some((w) => Math.abs(w.x - x) < 5.4 && Math.abs(w.z - z) < 5.4)) (bd = q), (best = [x, z]);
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
    for (const b of this.bells) S.add(CYL, b.x - 0.42, b.y - 1, b.z - 0.42, b.x + 0.42, b.y + 3, b.z + 0.42, null);
    // places by the road for a car to stand
    const r = rng(77);
    for (const road of isl.roads) for (let k = 14; k < road.length - 10; k += 22) {
      const p = road[k], q = road[Math.min(road.length - 1, k + 2)], yaw = Math.atan2(q.x - p.x, q.z - p.z), s = r() < 0.5 ? 1 : -1, x = p.x + Math.cos(yaw) * 2.6 * s, z = p.z - Math.sin(yaw) * 2.6 * s;
      if ([-1.7, 0, 1.7].every((d) => open(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, 1.5))) this.berths.push({ x, z, yaw });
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
    const g = new Geo(), ST: Paint = { l: 'plain', c: 0x39424f, metal: 0.4, b: 0.03 }, BR: Paint = { l: 'plain', c: 0xff7a2e, b: 0.02 }, RP: Paint = { l: 'plain', c: 0x20262e, metal: 0.4 };
    for (const r of this.ropes) {
      const yaw = Math.atan2(r.bx - r.ax, r.bz - r.az);
      for (const e of [0, 1]) {
        const x = e ? r.bx : r.ax, z = e ? r.bz : r.az, y0 = r.gy[e as 0 | 1], y1 = e ? r.by : r.ay;
        g.at(x, y0, z, yaw).box(-0.2, -1.5, -0.2, 0.2, y1 - y0 + 0.5, 0.2, ST).box(-0.95, y1 - y0 - 0.12, -0.12, 0.95, y1 - y0 + 0.14, 0.12, BR).box(-0.5, 0, -0.5, 0.5, 0.36, 0.5, { l: 'plain', c: 0xc6ccd4, b: 0.06 });
        for (let k = 1; k < (y1 - y0) / 3; k++) g.box(-0.24, k * 3, -0.24, 0.24, k * 3 + 0.14, 0.24, BR);
        g.box(-0.16, y1 - y0 - 0.5, -0.16, 0.16, y1 - y0 - 0.16, 0.16, { l: 'plain', c: 0xffc46a, glow: 2.2 });
        // a pennant to find it by
        g.box(0.02, y1 - y0 + 0.5, -0.02, 0.06, y1 - y0 + 2.4, 0.02, BR).box(0.06, y1 - y0 + 1.5, -0.012, 1.5, y1 - y0 + 2.3, 0.012, { l: 'cloth', c: 0x2f7fe0 }).end();
      }
      const n = Math.ceil(r.len / 5);
      for (let k = 0; k < n; k++) {
        const a = ropeAt(r, k / n), b = ropeAt(r, (k + 1) / n), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.hypot(dx, dz), l = Math.hypot(h, dy);
        g.at(a[0], a[1], a[2], Math.atan2(dx, dz)).at(0, 0, 0, 0, -Math.atan2(dy, h)).box(-0.022, -0.022, 0, 0.022, 0.022, l, RP).end().end();
      }
    }
    for (const b of this.bells) {
      g.at(b.x, b.y, b.z);
      const W: Paint = { l: 'plain', c: 0xf2f4f7, b: 0.03 }, L: Paint = { l: 'plain', c: 0x4fd8ff, glow: 2 };
      g.lathe([[1.15, -0.4], [1.15, 0.1], [1.05, 0.18], [0, 0.18]], 20, { l: 'plain', c: 0xc6ccd4 }).lathe([[1.0, 0.185], [0.86, 0.2], [0.72, 0.185]], 20, L);
      g.box(-0.3, 0.18, -0.24, 0.3, 2.1, 0.24, W).box(-0.32, 0.5, -0.26, 0.32, 0.62, 0.26, BR).box(-0.22, 1.0, 0.24, 0.22, 1.75, 0.27, { l: 'plain', c: 0x16202e }).box(-0.15, 1.34, 0.27, 0.15, 1.42, 0.285, L).box(-0.04, 1.23, 0.27, 0.04, 1.53, 0.285, L);
      for (const q of [-1, 1]) g.tube([[q * 0.3, 1.7, 0, 0.07], [q * 0.62, 2.1, 0, 0.06], [q * 0.56, 2.7, 0, 0.05], [q * 0.3, 2.95, 0, 0.03]], 7, ST);
      g.ball(0, 2.62, 0, 0.24, 2, L).end();
    }
    const q = g.build();
    q.setAttribute('iTint', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count * 4).fill(1), 4));
    return q;
  }
}

// ---------------------------------------------------------------------------------- cars
/** A supercar (cars.ts): two in the cockpit, two up on the back who can shoot. Quick on a road, slow off it, no use in deep water. */
export interface Skiff {
  id: number;
  b: Body;
  yaw: number; pitch: number; roll: number;
  turn: number;
  hp: number;
  seats: (number | null)[];
  fuel: number;
  boost: boolean;
  /** whoever it last ran into, and when */
  bump: Map<number, number>;
  net: { x: number; y: number; z: number; yaw: number } | null;
}
export const CAR_HP = 800;
export const skiff = (id: number, x: number, y: number, z: number, yaw: number): Skiff => ({ id, b: { x, y, z, vx: 0, vy: 0, vz: 0, r: 0.98, h: 0.8, ground: true, on: null, wall: 0 }, yaw, pitch: 0, roll: 0, turn: 0, hp: CAR_HP, seats: [null, null, null, null], fuel: 1, boost: false, bump: new Map(), net: null });
export const carOf = (s: Skiff) => CARS[kindOf(s.id)];
export function seatAt(s: Skiff, n: number): [number, number, number] {
  const [x, y, z] = carOf(s).seats[n], c = Math.cos(s.yaw), q = Math.sin(s.yaw);
  return [s.b.x + x * c + z * q, s.b.y + y + Math.sin(-s.pitch) * z * 0.9, s.b.z + z * c - x * q];
}
/** one step of driving (or of standing idle): returns how hard it hit something */
export function sail(s: Skiff, S: Solids, isl: Island, dt: number, i: { mx: number; mz: number; sprint: boolean; jump: boolean } | null): number {
  const b = s.b, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
  let f = b.vx * sn + b.vz * cs, l = -b.vx * cs + b.vz * sn;
  const thr = i?.mz ?? 0, st = i?.mx ?? 0;
  s.boost = !!i?.sprint && s.fuel > 0.02 && thr > 0.2;
  s.fuel = clamp(s.fuel + (s.boost ? -dt / 3.2 : dt / 7));
  // it wants a road under it, and wants nothing to do with the sea
  const road = isl.splatAt(b.x, b.z, 0) > 0.3 || isl.splatAt(b.x, b.z, 3) > 0.35, deep = isl.heightAt(b.x, b.z) < -0.8 && b.y < 0.4;
  const top = deep ? 2.5 : (road ? 33 : 17.5) * (s.boost ? 1.28 : 1), pull = (road ? 25 : 17) * (1 - 0.45 * clamp(f / 33));
  f += (thr > 0 ? pull * (s.boost ? 1.7 : 1) : f > 0.5 ? 27 : 12) * thr * dt * (f > top ? 0 : 1);
  if (deep) f *= Math.exp(-3 * dt);
  f *= Math.exp(-(i ? (thr ? 0.1 : 0.5) : 1.6) * dt);
  if (f > top) f = damp(f, top, 1.6, dt);
  f = Math.max(-8, f);
  // (tyres hold the line; the handbrake lets the back step out)
  l *= Math.exp(-(i?.jump ? 1.1 : 8.5) * dt);
  if (i?.jump) f *= Math.exp(-1.4 * dt);
  // the faster it goes the wider it turns
  const want = -st * lerp(2.35, 1.45, clamp((Math.abs(f) - 8) / 26)) * (i?.jump ? 1.25 : 1) * clamp(Math.abs(f) / 6) * (f < -0.5 ? -1 : 1);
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
    // it's longer than it's wide: felt for at the nose, the middle and the tail
    for (const o of [1.36, 0, -1.36]) {
      const px = b.x + sn * o, pz = b.z + cs * o;
      b.x = px; b.z = pz;
      S.shove(b, 0.95);
      b.x -= sn * o; b.z -= cs * o;
    }
  }
  const sea = -1.5, at = (d: number) => Math.max(sea, S.floorAt(b.x + sn * d, b.z + cs * d, b.y + 1.3, 0.2).y), g0 = at(1.4), g1 = at(-1.4), side = (d: number) => Math.max(sea, isl.heightAt(b.x - cs * d, b.z + sn * d)), g = Math.max((g0 + g1) / 2, at(0)) + RIDE;
  const low = b.y < g + 0.5;
  b.vy += (low && b.vy < 6 ? (g - b.y) * 150 - b.vy * 19 : -20) * dt;
  b.y += b.vy * dt;
  // (the springs are slower than a steep hill: past this much the ground lifts it)
  if (b.y < g - 0.12) (b.y = g - 0.12), (b.vy = Math.max(0, b.vy));
  s.pitch = damp(s.pitch, low ? -Math.atan2(g0 - g1, 2.8) - thr * 0.018 - (s.boost ? 0.02 : 0) : -clamp(b.vy * 0.03, -0.35, 0.35), 9, dt);
  s.roll = damp(s.roll, clamp(-s.turn * f * 0.0022, -0.06, 0.06) + (low ? Math.atan2(side(1) - side(-1), 2) : 0), 8, dt);
  return b.wall;
}
void angDiff; void G;
