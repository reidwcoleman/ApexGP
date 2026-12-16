import { ballPath, type BallPt } from './bot.ts';
import { CAR, type Input } from './car.ts';
import { clamp, V3 } from './math.ts';
import { ARENA } from './arena.ts';
import { PHYS } from './mutators.ts';
import type { World } from './world.ts';

const tD = new V3();
const tW = new V3();

/**
 * Aerial assist: in the air with boost held, the nose is eased toward the first point on the ball's
 * path the car can still get to under boost (a touch behind the ball, so the hit carries on toward
 * the other goal). Only pitch and yaw are helped, blended into the stick by k (0…1); roll, boost
 * and the jumps stay the player's. It lets go when the ball's out of reach, when it's well off the
 * nose (the player's doing something else), and through a dodge.
 */
export function aerialAssist(w: World, i: number, inp: Input, k: number): Input {
  const c = w.cars[i];
  if (k <= 0 || !c || !c.alive || c.onGround || !inp.boost || c.flipping || c.flipped || w.phase !== 'play') return inp;
  const b = w.ball.pos;
  if (b.z < 220 || Math.hypot(b.x - c.pos.x, b.y - c.pos.y, b.z - c.pos.z) > 3500) return inp;
  const team = w.players[i]?.team ?? 0;
  const goalY = (team === 0 ? 1 : -1) * (ARENA.Y + 400);
  // the earliest point on the path the boost can still close on (half a second of turning allowed for)
  let dir: V3 | null = null;
  for (const q of ballPath(w)) {
    const t = q.t;
    if (t < 0.15) continue;
    if (t > 2.6) break;
    // aim a little behind the ball, on the line from the other goal through it
    const ox = q.x;
    const oy = q.y - goalY;
    const ol = Math.hypot(ox, oy) || 1;
    const D = tD.set(q.x + (ox / ol) * 60 - c.pos.x - c.vel.x * t, q.y + (oy / ol) * 60 - c.pos.y - c.vel.y * t, q.z - 20 - c.pos.z - c.vel.z * t + PHYS.G * 0.5 * t * t);
    const need = (2 * D.len()) / (t * t);
    const turn = Math.acos(clamp(D.dot(c.rot.f) / Math.max(1, D.len()), -1, 1)) / 3.5;
    if (need < CAR.BOOST_ACCEL_AIR * 0.92 * Math.max(0, 1 - turn / t)) {
      dir = D.norm();
      break;
    }
  }
  if (!dir || dir.dot(c.rot.f) < 0.25) return inp;
  // point the nose along it (as a bot would), damped by the spin
  const f = dir.dot(c.rot.f);
  const l = dir.dot(c.rot.l);
  const u = dir.dot(c.rot.u);
  const wl = c.rot.toLocal(c.w, tW);
  const ap = clamp(Math.atan2(u, f) * 3.5 + wl.y * 0.35, -1, 1);
  const ay = clamp(-Math.atan2(l, f) * 3.5 + wl.z * 0.35, -1, 1);
  return { ...inp, pitch: clamp(inp.pitch + (ap - inp.pitch) * k, -1, 1), yaw: clamp(inp.yaw + (ay - inp.yaw) * k, -1, 1) };
}

/**
 * Dev mode's aimbot driving: the car points itself at the ball. On the ground, while the player isn't
 * steering, the wheels turn for a spot just behind the ball on the line from the other goal (once the
 * ball's somewhere in front, so driving off to a pad still works). In the air the nose is laid on the
 * first point of the ball's path it can get to, with or without boost and wherever the ball is; roll,
 * boost, throttle and the jumps stay the player's.
 */
export function devAim(w: World, i: number, inp: Input): Input {
  const c = w.cars[i];
  if (!c || !c.alive || w.phase !== 'play') return inp;
  const team = w.players[i]?.team ?? 0;
  const goalY = (team === 0 ? 1 : -1) * (ARENA.Y + 400);
  const b = w.ball;
  if (c.onGround) {
    if (Math.abs(inp.steer) > 0.1) return inp;
    // a shot coming at our goal: drive for the first point of its path the car can get to first
    if (w.predictGoal() === team) {
      const sp = Math.max(1200, c.vel.len());
      let q0: BallPt | null = null;
      for (const q of ballPath(w)) {
        if (q.t < 0.05) continue;
        if (q.t > 2.5) break;
        q0 = q;
        if (Math.hypot(q.x - c.pos.x, q.y - c.pos.y) - 150 < sp * q.t) break;
      }
      if (q0) {
        const D = tD.set(q0.x - c.pos.x, q0.y - c.pos.y, 0);
        const ang = Math.atan2(D.dot(c.rot.l), D.dot(c.rot.f));
        if (Math.abs(ang) < 2.2) return { ...inp, steer: clamp(-ang * 3, -1, 1) };
      }
    }
    const d = Math.hypot(b.pos.x - c.pos.x, b.pos.y - c.pos.y);
    const lead = Math.min(1.2, d / Math.max(900, c.vel.len()));
    const tx = b.pos.x + b.vel.x * lead;
    const ty = b.pos.y + b.vel.y * lead;
    const ox = tx;
    const oy = ty - goalY;
    const ol = Math.hypot(ox, oy) || 1;
    const back = Math.min(140, d * 0.15);
    const D = tD.set(tx + (ox / ol) * back - c.pos.x, ty + (oy / ol) * back - c.pos.y, 0);
    const ang = Math.atan2(D.dot(c.rot.l), D.dot(c.rot.f));
    if (Math.abs(ang) > 1.9) return inp;
    return { ...inp, steer: clamp(-ang * 3, -1, 1) };
  }
  if (c.flipping) return inp;
  let dir: V3 | null = null;
  const acc = inp.boost && c.boost > 0 ? CAR.BOOST_ACCEL_AIR : 0;
  for (const q of ballPath(w)) {
    const t = q.t;
    if (t < 0.08) continue;
    if (t > 2.8) break;
    const ox = q.x;
    const oy = q.y - goalY;
    const ol = Math.hypot(ox, oy) || 1;
    const D = tD.set(q.x + (ox / ol) * 60 - c.pos.x - c.vel.x * t, q.y + (oy / ol) * 60 - c.pos.y - c.vel.y * t, q.z - c.pos.z - c.vel.z * t + PHYS.G * 0.5 * t * t);
    if ((2 * D.len()) / (t * t) < Math.max(acc, 200) * 1.1) {
      dir = D.norm();
      break;
    }
  }
  dir ??= tD.set(b.pos.x - c.pos.x, b.pos.y - c.pos.y, b.pos.z - c.pos.z).norm();
  const f = dir.dot(c.rot.f);
  const l = dir.dot(c.rot.l);
  const u = dir.dot(c.rot.u);
  const wl = c.rot.toLocal(c.w, tW);
  return {
    ...inp,
    pitch: clamp(Math.atan2(u, f) * 4 + wl.y * 0.4, -1, 1),
    yaw: clamp(-Math.atan2(l, f) * 4 + wl.z * 0.4, -1, 1),
  };
}
