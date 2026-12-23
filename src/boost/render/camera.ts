import * as THREE from 'three';
import { ARENA, normalAt, sdf } from '../sim/arena.ts';
import { V3 } from '../sim/math.ts';
import { S } from './stage.ts';

/**
 * The chase camera, built like the real game's: a rig pivoting on the car (distance back, height
 * up, a few degrees of downward angle) that turns to face a heading and tilts by a pitch.
 *
 * Car cam: the heading is the bonnet while the wheels are down (on a wall or the ceiling the rig's
 * "up" becomes the surface, so the car stays upright on screen), and the direction of travel in
 * the air (the rig returns to the world's up), with no pitch. Ball cam: the heading points at the
 * ball and the rig keeps the world's up even on a wall (checked against real wall-play footage: the
 * horizon stays level, the car climbs up the screen), and the view stays level (a ball on the roof, or a fair way up, needs
 * no tilt at all); a ball climbing out of the top of the frame tilts the view up just enough to keep
 * it in, and only once the car would drop out of the bottom does the rig swing down under the ball.
 * Kept inside the arena; shakes on goals and demolitions. Positions are in the simulation frame
 * (cm, z up).
 *
 * How the settings act was measured from recordings of the real game with the settings on screen
 * (the boost pads and the ball, whose places and size are known, give the lens and the camera's
 * spot in each frame):
 * - the camera sits HEIGHT above the car, then DIST straight back along the line of sight (so ANGLE
 *   lifts it a touch as well as tipping it);
 * - the lens widens with speed, 5 degrees by top speed, and 5 more while supersonic (in over 0.12 s,
 *   out over 0.3): FOV 110 shows 120 at full speed;
 * - stiffness: at 0 the camera drops back 0.046 s of travel (105 at top speed), about 0.27 s behind
 *   the car's changes of speed, and trails its turns; at 1 it does neither;
 * - ball cam swings at 7.5 a second; the switch between the cams takes about 0.45 s at transition
 *   speed 1 and is a straight cut at 2; the stick swings the view at 2.6 a second at swivel speed 1,
 *   14 at 10.
 */

/** the car's half height from behind, wheels and all, for keeping it in frame */
const CAR_H = 45;

/**
 * Where the camera may sit: anywhere inside the arena, and (as the real one does) out behind the
 * walls and the ceiling glass too, which the renderer shows see-through from behind, so a car
 * on a wall or in a corner keeps its normal view instead of the boom squeezing in on it. That
 * includes beside and behind the goals (their housing and net go see-through from outside). Never
 * under the floor or too far over the roof.
 */
function camOk(x: number, y: number, z: number): boolean {
  // (the height alone settles nearly every one; the walls' own shape is dear to work out)
  return (z >= 45 && z <= ARENA.Z + 320) || sdf(x, y, z) >= 45;
}

export const CAM = { FOV: 90, DIST: 260, HEIGHT: 100, ANGLE: -3, STIFF: 0.3, SWIVEL: 2.5, TRANS: 1 };

/** the camera's place from the car with the settings alone: back along the ground, and up */
const camBack = () => CAM.DIST * Math.cos((CAM.ANGLE * Math.PI) / 180);
const camRise = () => CAM.HEIGHT - CAM.DIST * Math.sin((CAM.ANGLE * Math.PI) / 180);

/** the car's top speed, and what the lens gains by it and by going supersonic (degrees) */
const TOP = 2300;
const FOV_SPEED = 5;
const FOV_SONIC = 5;
/** seconds of travel the camera drops back at stiffness 0 */
const LAG = 0.0459;

export interface CamTarget {
  pos: V3; // car origin (smoothed)
  f: V3;
  u: V3;
  vel: V3;
  onGround: boolean;
  /** the car is supersonic (it widens the view) */
  sonic: boolean;
  ball: V3;
}

const tA = new V3();
const tB = new V3();
const tC = new V3();
const tD = new V3();

/** an angular speed moved toward the one wanted, no faster than max and changing by no more than
 * acc per second */
function ease(w: number, want: number, max: number, acc: number, dt: number): number {
  const target = Math.max(-max, Math.min(max, want));
  const step = acc * dt;
  return w + Math.max(-step, Math.min(step, target - w));
}

/** rotate v about the unit axis k by angle a (Rodrigues), in place */
function rotate(v: V3, k: V3, a: number): V3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d = k.dot(v) * (1 - c);
  const x = v.x * c + (k.y * v.z - k.z * v.y) * s + k.x * d;
  const y = v.y * c + (k.z * v.x - k.x * v.z) * s + k.y * d;
  const z = v.z * c + (k.x * v.y - k.y * v.x) * s + k.z * d;
  return v.set(x, y, z);
}

/** the signed angle from a to b about the axis k (a and b both perpendicular to k) */
function angleAbout(a: V3, b: V3, k: V3): number {
  const cx = a.y * b.z - a.z * b.y;
  const cy = a.z * b.x - a.x * b.z;
  const cz = a.x * b.y - a.y * b.x;
  return Math.atan2(cx * k.x + cy * k.y + cz * k.z, a.dot(b));
}

/** a unit vector in the plane perpendicular to n (n unit); falls back when v is along n */
function flat(v: V3, n: V3, out: V3, fallback: V3): V3 {
  out.copy(v).addScaled(n, -v.dot(n));
  if (out.len2() < 1e-6) out.copy(fallback).addScaled(n, -fallback.dot(n));
  if (out.len2() < 1e-6) out.set(Math.abs(n.z) < 0.9 ? 0 : 1, 0, Math.abs(n.z) < 0.9 ? 1 : 0).addScaled(n, Math.abs(n.z) < 0.9 ? -n.z : -n.x);
  return out.norm();
}

export class ChaseCam {
  pos = new V3(0, -6000, 800);
  look = new V3();
  /** the rig's up: the car's surface while grounded, the world's in the air */
  up = new V3(0, 0, 1);
  /** where the rig faces, perpendicular to up */
  heading = new V3(0, 1, 0);
  /** the rig's tilt toward a high (or low) ball, radians */
  pitch = 0;
  /** the view's own tilt on top of the angle setting, radians */
  view = 0;
  ballCam = true;
  /** a goal has just gone in: the camera turns to the blast, whichever cam you're on (t.ball is the blast) */
  watch = false;
  /** look behind (held): the rig turns to face back past the car's tail, no ball tracking */
  behind = false;
  /** the right stick swinging the camera round the car (−1…1 each way): a full push looks back */
  orbit = { x: 0, y: 0 };
  private wasBehind = false;
  /** how fast the rig is swivelling round its up, and rolling its up over (rad/s): eased in and
   * out, so a ball passing overhead or a landing on a wall swings the view round, never snaps it */
  private headW = 0;
  private rollW = 0;
  /** the view's eased turn to keep the ball and the car in frame: up (pitch) and right (yaw) */
  private fixP = 0;
  private fixY = 0;
  private ballK = 1;
  private shakeT = 0;
  private shakeA = 0;
  /** smoothed extra distance from stiffness, and the slip to the side as the car turns away from it */
  private lag = 0;
  private slip = 0;
  /** the camera's spot from its pivot, eased (the pivot itself is never late) */
  private off = new V3();
  /** the lens's gains: with speed, and while supersonic (0…1) */
  private fovV = 0;
  private fovS = 0;
  private airT = 0;
  /** how far the camera's pivot trails the car along the rig's up (a jump lifts the car in the
   * frame before the camera follows), and where the car was last frame */
  private lagUp = 0;
  private prevPos = new V3();
  private havePrev = false;
  /** the horizontal field of view this frame, degrees */
  fov = CAM.FOV;

  private lens(t: CamTarget, dt: number): void {
    const v = Math.min(1, t.vel.len() / TOP);
    this.fovV += (v - this.fovV) * (1 - Math.exp(-dt * 8));
    this.fovS = Math.max(0, Math.min(1, this.fovS + (t.sonic ? dt / 0.12 : -dt / 0.3)));
    this.fov = CAM.FOV + FOV_SPEED * this.fovV + FOV_SONIC * this.fovS;
  }

  shake(a: number, t = 0.5): void {
    this.shakeA = Math.max(this.shakeA, a);
    this.shakeT = Math.max(this.shakeT, t);
  }

  snap(t: CamTarget): void {
    this.ballK = this.ballCam ? 1 : 0;
    this.up.set(0, 0, 1);
    this.surfaceUp(t, this.up);
    const [h, p, v] = this.aim(t);
    this.heading.copy(h);
    this.pitch = p;
    this.view = v;
    this.lag = 0;
    this.slip = 0;
    this.fovV = Math.min(1, t.vel.len() / TOP);
    this.fovS = t.sonic ? 1 : 0;
    this.lens(t, 0);
    this.lagUp = 0;
    this.headW = this.rollW = 0;
    this.prevPos.copy(t.pos);
    this.havePrev = true;
    this.compute(t, 1, true);
  }

  /**
   * The rig's up this frame wants. Car cam rolls onto whatever the wheels are on (a wall ride shows
   * the wall as the floor); ball cam keeps the world's up wherever the car is, as the real one does:
   * driving up a wall toward the ball the horizon stays level and the car climbs up the screen, the
   * camera behind it looking past it at the ball. In the air both use the world's up.
   */
  private surfaceUp(t: CamTarget, out: V3): V3 {
    out.set(0, 0, 1);
    if (!t.onGround || this.ballK >= 0.999) return out;
    const k = this.ballK;
    out.set(t.u.x * (1 - k), t.u.y * (1 - k), t.u.z * (1 - k) + k);
    // (half way between upside down on the ceiling and the world's up there is no up: take the world's)
    if (out.len2() < 0.04) return out.set(0, 0, 1);
    return out.norm();
  }

  /** the heading, the rig's pitch and the view's tilt this frame wants (blended car cam / ball cam) */
  private aim(t: CamTarget): [V3, number, number] {
    const up = this.up;
    // car cam: the bonnet on a surface; the direction of travel in the air (the bonnet when slow)
    const hc = tA;
    tD.copy(t.vel).addScaled(up, -t.vel.dot(up));
    if (t.onGround || tD.len() < 500) flat(t.f, up, hc, this.heading);
    else hc.copy(tD).norm();
    // ball cam: straight at the ball, pitch included
    const d = tB.subVectors(t.ball, t.pos);
    const along = d.dot(up);
    const hb = flat(d, up, tC, hc);
    const horiz = Math.sqrt(Math.max(0, d.len2() - along * along));
    // close underneath the ball its bearing swings wildly: lean on the car's heading there
    const sure = Math.min(1, horiz / 260);
    hb.scale(sure).addScaled(hc, 1 - sure).norm();
    // the tilt is worked out from where the camera sits (back and up from the car), not from the car:
    // the view the ball wants so its top (or bottom) just fits inside the frame...
    const vHalf = Math.atan(Math.tan((this.fov * Math.PI) / 360) / (16 / 9));
    const back = camBack();
    const rise = camRise();
    const bx = horiz + back;
    const by = along - rise;
    const br = Math.atan2(92, Math.hypot(bx, by));
    const elev = Math.atan2(by, bx);
    const a0 = (CAM.ANGLE * Math.PI) / 180;
    // (a ball up in the air is framed in the upper middle of the screen, about two fifths of the way
    // up from the centre, as the real ball cam holds it, not just kept from leaving the top edge; a
    // low ball keeps the level view)
    let v = Math.max(a0, elev + br - vHalf + 0.12, elev - vHalf * 0.4);
    v = Math.min(v, elev - br + vHalf - 0.05);
    // ...and how far the view can go before the car falls out of the bottom (or the top): past
    // that the rig swings round the car instead
    const vMax = Math.max(a0, vHalf - Math.atan2(rise, back) - Math.atan2(CAR_H, Math.hypot(rise, back)) - 0.04);
    // (a ball below: the rig swings up over the car to look down at it, the car keeping its spot on
    // screen, rather than the view tipping down and the car sliding off the top)
    const vMin = a0 - 0.05;
    // (past what the view can take, the rig swings down behind the car to look up at it: up to ~75°)
    const pb = v > vMax ? Math.min(1.3, v - vMax) : v < vMin ? Math.max(-1.25, v - vMin) : 0;
    const vb = v - pb - a0;
    if (this.behind) {
      const hr = new V3();
      flat(t.f, up, hr, this.heading);
      return [hr.scale(-1), 0, 0];
    }
    const ox = this.orbit.x;
    const oy = this.orbit.y;
    if (Math.abs(ox) > 0.02 || Math.abs(oy) > 0.02) {
      const hr = new V3();
      flat(t.f, up, hr, this.heading);
      rotate(hr, up, -ox * Math.PI).norm();
      return [hr, Math.max(-0.3, Math.min(0.9, oy * 0.8)), 0];
    }
    const k = this.ballK;
    const h = new V3().copy(hc).scale(1 - k).addScaled(hb, k);
    if (h.len2() < 1e-4) h.copy(k > 0.5 ? hb : hc);
    return [h.norm(), pb * k, vb * k];
  }

  update(t: CamTarget, dt: number): void {
    this.lens(t, dt);
    // the switch between the cams: eased at transition speed 1, quicker toward 2, a cut at 2 (the rig
    // keeps right up with the blend meanwhile, so it isn't eased twice)
    const wantK = this.ballCam || this.watch ? 1 : 0;
    const swap = Math.abs(wantK - this.ballK) > 0.02;
    const cut = swap && CAM.TRANS > 1.98;
    this.ballK = cut ? wantK : this.ballK + (wantK - this.ballK) * (1 - Math.exp((-dt * (this.watch ? 14 : 8.3)) / Math.max(0.02, 2 - CAM.TRANS)));
    // the rig's up follows the surface quickly on the way onto a wall, rights itself more slowly in the air
    this.airT = t.onGround ? 0 : this.airT + dt;
    const wantUp = this.surfaceUp(t, tD);
    const ang = Math.acos(Math.max(-1, Math.min(1, this.up.dot(wantUp))));
    // (held a moment after leaving a surface, so wall taps and jumps don't swing it)
    const rate = t.onGround ? 13 : this.airT < 0.1 ? 0 : 4.5;
    this.rollW = ease(this.rollW, ang * rate, 7, 30, dt);
    if (ang > 1e-4) {
      const step = Math.min(ang, this.rollW * dt);
      const axis = new V3(this.up.y * wantUp.z - this.up.z * wantUp.y, this.up.z * wantUp.x - this.up.x * wantUp.z, this.up.x * wantUp.y - this.up.y * wantUp.x);
      if (axis.len2() < 1e-8) axis.copy(this.heading);
      axis.norm();
      rotate(this.up, axis, step).norm();
      // carry the heading round with the up so a wall ride doesn't swing the camera
      rotate(this.heading, axis, step);
    }
    this.heading.addScaled(this.up, -this.heading.dot(this.up));
    if (this.heading.len2() < 1e-6) flat(t.f, this.up, this.heading, t.vel);
    this.heading.norm();
    // turn toward the wanted heading (swivel): quicker in ball cam, like the real thing
    const [h, p, v] = this.aim(t);
    if (this.behind !== this.wasBehind || cut) {
      // the rear view cuts straight round (and back), as the real one does
      this.wasBehind = this.behind;
      this.heading.copy(h);
      this.pitch = p;
      this.view = v;
      this.lag = this.slip = 0;
      this.headW = 0;
    }
    const da = angleAbout(this.heading, h, this.up);
    const free = Math.abs(this.orbit.x) > 0.02 || Math.abs(this.orbit.y) > 0.02;
    if (this.behind || free) {
      // (the stick swings it directly)
      rotate(this.heading, this.up, da * (1 - Math.exp(-dt * (this.behind ? 30 : 1.4 + 1.25 * CAM.SWIVEL)))).norm();
      this.headW = 0;
    } else {
      // car cam trails the car's turns by up to 0.2 s, less the stiffer it is; ball cam always swings at
      // the same rate. (never so fast that it couldn't stop in time)
      const soft = 1 - CAM.STIFF;
      const rate = swap ? 30 : (1 - this.ballK) / (0.2 * soft * soft + 0.02) + this.ballK * 7.5;
      const acc = 60 + (swap ? 60 : 90 * CAM.STIFF * (1 - this.ballK));
      const most = Math.sqrt(1.6 * acc * Math.abs(da));
      this.headW = ease(this.headW, Math.max(-most, Math.min(most, da * rate)), 9, acc, dt);
      rotate(this.heading, this.up, Math.abs(this.headW * dt) > Math.abs(da) ? da : this.headW * dt).norm();
    }
    const pk = 1 - Math.exp(-dt * (swap ? 20 : 7.5));
    this.pitch += (p - this.pitch) * pk;
    this.view += (v - this.view) * pk;
    // the pivot trails the car's moves along up (jumps, landings, climbs), catching up in ~0.15 s;
    // a teleport (kickoff, respawn) resets it
    if (this.havePrev && this.prevPos.dist(t.pos) < 400) {
      // (only moves off the surface count while the wheels are down: in ball cam the rig keeps the
      // world's up on a wall, and a climb up it is driving, not a jump; capped so a long fall
      // doesn't drop the car to the bottom of the frame; rising only: a jump lifts the car in the frame,
      // a fall never sinks it)
      const n = t.onGround ? t.u : this.up;
      const dn = (this.prevPos.x - t.pos.x) * n.x + (this.prevPos.y - t.pos.y) * n.y + (this.prevPos.z - t.pos.z) * n.z;
      const du = dn * (n.x * this.up.x + n.y * this.up.y + n.z * this.up.z);
      this.lagUp = Math.max(-90, Math.min(0, (this.lagUp + du) * Math.exp(-dt * 7)));
    } else this.lagUp = 0;
    this.prevPos.copy(t.pos);
    this.havePrev = true;
    this.compute(t, dt, false);
  }

  private compute(t: CamTarget, dt: number, snap: boolean): void {
    const up = this.up;
    const pivot = new V3(t.pos.x + up.x * this.lagUp, t.pos.y + up.y * this.lagUp, t.pos.z + up.z * this.lagUp);
    const h = this.heading;
    // the rig tilted by a pitch: its forward and its up
    const fw = new V3();
    const rup = new V3();
    const tilt = (p: number) => {
      fw.copy(h).scale(Math.cos(p)).addScaled(up, Math.sin(p));
      rup.copy(up).scale(Math.cos(p)).addScaled(h, -Math.sin(p));
    };
    // stiffness: the camera drops back as the car pulls away from it, and in car cam the car slides
    // off to the side it turns to
    const away = Math.max(0, t.vel.dot(h));
    const rx = h.y * up.z - h.z * up.y;
    const ry = h.z * up.x - h.x * up.z;
    const rz = h.x * up.y - h.y * up.x;
    const over = t.vel.x * rx + t.vel.y * ry + t.vel.z * rz;
    const lk = snap ? 1 : 1 - Math.exp(-dt / 0.27);
    this.lag += ((1 - CAM.STIFF) * away * LAG - this.lag) * lk;
    this.slip += ((1 - CAM.STIFF) * (1 - this.ballK) * Math.max(-1400, Math.min(1400, over)) * LAG * 2 - this.slip) * lk;
    const side = this.behind ? 0 : this.slip;
    const back = camBack() + this.lag;
    const rise = camRise();
    const want = new V3();
    const place = (p: number) => {
      tilt(p);
      want.copy(pivot).addScaled(fw, -back).addScaled(rup, rise);
      want.x -= rx * side;
      want.y -= ry * side;
      want.z -= rz * side;
      return camOk(want.x, want.y, want.z);
    };
    // a high ball dips the rig under it until the floor (or the wall behind) stops it; the view
    // still tilts up the full amount below, so the camera keeps its distance and looks up
    if (!place(this.pitch) && this.pitch > 0) {
      let lo = 0;
      let hi = this.pitch;
      if (place(0)) {
        for (let k = 0; k < 6; k++) {
          const m = (lo + hi) / 2;
          if (place(m)) lo = m;
          else hi = m;
        }
      }
      place(lo);
    }
    // blocked (a wall or a corner right behind, the ceiling overhead): the boom shortens toward the
    // car first, as the real one does, keeping the view from behind...
    if (!camOk(want.x, want.y, want.z)) {
      const fx = want.x - pivot.x;
      const fy = want.y - pivot.y;
      const fz = want.z - pivot.z;
      const at = (k: number) => {
        want.set(pivot.x + fx * k, pivot.y + fy * k, pivot.z + fz * k);
        return camOk(want.x, want.y, want.z);
      };
      const k0 = 150 / Math.max(150, Math.hypot(fx, fy, fz));
      if (at(k0)) {
        let lo = k0;
        let hi = 1;
        for (let k = 0; k < 7; k++) {
          const m = (lo + hi) / 2;
          if (at(m)) lo = m;
          else hi = m;
        }
        at(lo);
      } else at(1);
    }
    // ...and only when even a short boom won't fit (riding into the ceiling, falling just under it)
    // does it swing round, over or under the car, to the nearest clear spot at full length
    if (!camOk(want.x, want.y, want.z)) {
      const p0 = Math.min(0, this.pitch);
      let ok = false;
      for (let k = 1; k <= 9 && !ok; k++) ok = place(Math.max(-1.35, p0 - k * 0.15)) || place(Math.min(1.2, p0 + k * 0.15));
      if (!ok) place(p0);
    }
    // still against something: the boom pulls in toward the car (never closer than 140), then
    // slides out along the surface as a last resort
    for (let k = 0; k < 10 && !camOk(want.x, want.y, want.z) && want.dist(pivot) > 140; k++) {
      want.x = pivot.x + (want.x - pivot.x) * 0.85;
      want.y = pivot.y + (want.y - pivot.y) * 0.85;
      want.z = pivot.z + (want.z - pivot.z) * 0.85;
    }
    for (let k = 0; k < 2; k++) {
      const d = sdf(want.x, want.y, want.z);
      if (d >= 45 || camOk(want.x, want.y, want.z)) break;
      const n = normalAt(want.x, want.y, want.z, tB);
      want.addScaled(n, 45 - d);
    }
    // tight on the car: the lag lives in the swivel and the stiffness. Only the spot round the car is
    // eased (a wall shortening the boom), never the car's own travel, which at speed would leave the
    // camera well short of it whatever the settings say
    want.addScaled(pivot, -1);
    if (snap) this.off.copy(want);
    else this.off.addScaled(tA.copy(want).addScaled(this.off, -1), 1 - Math.exp(-dt * 30));
    this.pos.copy(pivot).addScaled(this.off, 1);
    // look along the full pitch, angled down a few degrees (and tilted on toward a high ball)
    tilt(this.pitch);
    const a = (CAM.ANGLE * Math.PI) / 180 + this.view;
    const dir = new V3().copy(fw).scale(Math.cos(a)).addScaled(rup, Math.sin(a));
    rup.copy(rup).scale(Math.cos(a)).addScaled(fw, -Math.sin(a));
    const right = tA.set(dir.y * rup.z - dir.z * rup.y, dir.z * rup.x - dir.x * rup.z, dir.x * rup.y - dir.y * rup.x).norm();
    const vHalf = Math.atan(Math.tan((this.fov * Math.PI) / 360) / (16 / 9));
    const hHalf = (this.fov * Math.PI) / 360;
    // what still falls outside the frame, from where the camera really ended up: a ball over the
    // top (clear of the scoreboard) or under the bottom in ball cam, and any of the car, wherever it
    // is; the view turns by just the excess (the car winning), eased so it swings rather than jolts
    let wantP = 0;
    let wantY = 0;
    // (where the ball sits in the view, for the check after the car's had its say)
    let ballE = NaN;
    let ballR = 0;
    const toBall = tD.subVectors(t.ball, this.pos);
    const bl = toBall.len();
    const bAhead = toBall.dot(dir);
    if (this.ballK > 0.01 && bl > 1 && bAhead > 0) {
      const e = Math.atan2(toBall.dot(rup), bAhead);
      const br = Math.atan2(92, bl);
      const over = e + br - (vHalf - 0.12);
      const under = e - br + (vHalf - 0.06);
      wantP = (over > 0 ? over : under < 0 ? under : 0) * this.ballK;
      if (this.ballK > 0.5) {
        ballE = e;
        ballR = br;
      }
    }
    const toCar = tC.subVectors(t.pos, this.pos);
    const cl = toCar.len();
    const cAhead = toCar.dot(dir);
    if (cl > 1) {
      const m = Math.atan2(CAR_H, cl) + 0.04;
      const ceRaw = Math.atan2(toCar.dot(rup), Math.max(1, cAhead));
      const ce = ceRaw - wantP;
      let wp = wantP;
      if (ce < -(vHalf - m)) wp += ce + (vHalf - m);
      else if (ce > vHalf - m) wp += ce - (vHalf - m);
      // the whole car in frame would push a high ball out of the top: the car sinks toward the bottom
      // edge instead (no further than leaves its roof showing, as the real ball cam lets
      // it), just far enough that the ball stays inside the top of the frame
      if (!Number.isNaN(ballE)) {
        // (clear of the score at the top of the screen)
        const ballMin = ballE + ballR - (vHalf - 0.2);
        if (wp < ballMin) wp = Math.min(ballMin, ceRaw + vHalf - Math.atan2(-CAR_H * 0.7, cl));
      }
      wantP = wp;
      const ca = Math.atan2(toCar.dot(right), cAhead);
      const mh = hHalf - Math.atan2(CAR_H * 1.6, cl) - 0.04;
      if (Math.abs(ca) > mh) wantY = ca - Math.sign(ca) * mh;
    }
    const ek = snap ? 1 : 1 - Math.exp(-dt * 14);
    this.fixP += (wantP - this.fixP) * ek;
    this.fixY += (wantY - this.fixY) * ek;
    if (this.fixP !== 0) {
      rotate(dir, right, this.fixP).norm();
      rotate(rup, right, this.fixP).norm();
    }
    if (this.fixY !== 0) rotate(dir, rup, -this.fixY).norm();
    this.look.copy(this.pos).addScaled(dir, 1000);
    // the camera's own up, for the renderer
    this.camUp.copy(rup);
  }
  private camUp = new V3(0, 0, 1);
  private shakeClock = 0;

  apply(cam: THREE.PerspectiveCamera, dt: number): void {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    this.shakeClock += dt;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      // a rumble, not a jitter: a few incommensurate sines per axis (smooth from frame to frame,
      // never repeating), dying away with the shake's time
      const a = this.shakeA * Math.max(0, this.shakeT) * 0.5;
      const c = this.shakeClock;
      const w = (f: number, p: number) => Math.sin(c * f + p) * 0.6 + Math.sin(c * f * 2.31 + p * 1.7) * 0.3 + Math.sin(c * f * 5.13 + p * 0.3) * 0.1;
      sx = w(31, 0) * a;
      sy = w(27, 2.1) * a;
      sz = w(35, 4.2) * a;
      if (this.shakeT <= 0) this.shakeA = 0;
    }
    cam.position.set((this.pos.x + sx) * S, (this.pos.z + sz) * S, -(this.pos.y + sy) * S);
    cam.up.set(this.camUp.x, this.camUp.z, -this.camUp.y);
    cam.lookAt(this.look.x * S, this.look.z * S, -this.look.y * S);
  }
}

/** free cameras for replays, the kickoff intro and spectating */
export function placeCam(cam: THREE.PerspectiveCamera, pos: V3, look: V3): void {
  cam.position.set(pos.x * S, pos.z * S, -pos.y * S);
  cam.up.set(0, 1, 0);
  cam.lookAt(look.x * S, look.z * S, -look.y * S);
}
