/** The bike and the person on it, as separate weights: a frame, two wheels on their own suspension (a raked fork, a rising-rate shock,
 *  tyres that squash), and a rider of 74 kg held up by arms and legs who can crouch, spring, hang back, and turn the bike under them in the air
 *  only as far as their own body can turn against it. Runs without a picture (tools/venice/ride.mjs, tools/desert/ride.mjs). */
import { Track, WATER, ROOF, PAVE, WOOD, STEP, DIRT, SAND, ROCK, type Spot, type Ground } from './track.ts';
export const G = 9.81, R = .37, FRONT = .64, REAR = .6, HUB = .34;   // wheel radius; the hubs from the middle; how far the hubs hang under it
const MF = 10.8, MW = 2.2, MB = MF + 2 * MW, MR = 74, M = MB + MR, LEG = .60, TRAVEL = .165;      // frame, one wheel, the whole bike, the rider
const TALL = 1.12, IW = .13, IZ = 10, IF = 3.1, IT = 9.5;      // height of the weight (as a pendulum); a wheel's own spin; the whole's about the upright; the bike's in pitch; the rider's
const GRIP = [1.04, 1.02, .92, 1.0, .7, 0, .92, .70, 1.06], PEAK = [.105, .10, .10, .10, .1, .1, .155, .21, .115], DRAG = [.012, .012, .012, .012, .02, .1, .042, .070, .030];   // by ground: how much a tyre holds, the angle where it gives most, what rolling costs
export interface Input { steer: number; pedal: number; brake: number; sprint: boolean; hop: boolean; lean: number }
export interface Wheel { w: number; sx: number; sy: number; c: number; cv: number; n: number; on: boolean; k: number; hub: number; spin: number; nf: number; vh: number; t: number; nx: number; ny: number }
export const noInput = (): Input => ({ steer: 0, pedal: 0, brake: 0, sprint: false, hop: false, lean: 0 });
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const M_OFF = 13;                     // places round the tyre that are asked for the ground
const OFF = Array.from({ length: M_OFF }, (_, i) => (i / (M_OFF - 1) * 2 - 1) * R * .94), RISE = OFF.map((o) => Math.sqrt(R * R - o * o));
export type Ev = { t: 'land'; v: number } | { t: 'air' } | { t: 'hop' } | { t: 'hit'; v: number; side: number } | { t: 'crash'; why: string; v: number } | { t: 'bottom'; v: number } | { t: 'knock'; v: number; k: number };
const wheel0 = (): Wheel => ({ w: 0, sx: 0, sy: 0, c: 0, cv: 0, n: 0, on: false, k: 0, hub: 0, spin: 0, nf: 0, vh: 0, t: 0, nx: 0, ny: 1 });
/** air springs: soft to begin with, much harder near the end. [first stiffness, where it would run out of room, squeezing, squeezing fast, opening] */
const FORK = [8800, .37, 520, 230, 760], SHOCK = [11200, .39, 620, 270, 900];
const spring = (q: number[], u: number) => q[0] * u / (1 - u / q[1]) + (u > TRAVEL ? 90000 * (u - TRAVEL) : 0), damp = (q: number[], v: number) => v > 0 ? (v < .45 ? q[2] : (q[2] * .45 + q[3] * (v - .45)) / v) : q[4];
export class Bike {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; yaw = 0; yr = 0; pitch = 0; pr = 0; lean = 0; steer = 0; bars = 0;
  lr = 0; delta = 0; shift = 0; torque = 0; ry = 0; rv = 0; rd = 0; rdv = 0;       // the rider's weight: height and its speed, and how far ahead of the bike's middle
  trunk = 0; tr = 0; tip = 0; acc = 0; lat = 0;                                      // how far the body has turned against the bike; how much further the bike leans than the body; along and across, as felt
  s = 0; d = 0; far = 0; v = 0; slip = 0; skid = 0; air = 0; airTop = 0; crank = 0; energy = 1; load = 1; g = 1; leg = 0;
  f = wheel0(); r = wheel0();
  down = false; dead = 0; ev: Ev[] = []; private spot: Spot = { s: 0, d: 0, i: 0 }; private gr: Ground = { h: 0, k: 0, deck: false }; private pop = 0; private pow = 1; assist = 1; private hopWas = false; private hs = new Float32Array(M_OFF); private scr = 0; private lift = 0;
  t: Track; constructor(t: Track) { this.t = t; }
  place(s: number, v = 0, d = 0) {
    const a = this.t.at(s, d); this.x = a.x; this.z = a.z; this.yaw = a.yaw; this.s = s; this.d = d; this.t.locate(a.x, a.z, s, this.spot);
    const h = this.t.ground(s, d, this.gr).h, h2 = this.t.ground(s + .6, d, this.gr).h, h0 = this.t.ground(s - .6, d, this.gr).h; this.pitch = Math.atan2(h2 - h0, 1.2);
    this.y = Math.max(h, (h2 + h0) / 2) + R + HUB - .045; this.ry = this.y + LEG - .1; const cp = Math.cos(this.pitch); this.vx = a.tx * v * cp; this.vz = a.tz * v * cp; this.vy = this.rv = v * Math.sin(this.pitch); this.v = v; this.yr = this.pr = this.lean = this.steer = this.bars = 0; this.rd = -.08; this.rdv = this.trunk = this.tr = this.tip = this.acc = this.lat = 0;
    this.air = 0; this.down = false; this.dead = 0; this.pop = 0; this.slip = this.skid = 0; this.lr = this.delta = this.shift = 0; for (const w of [this.f, this.r]) { w.on = true; w.hub = .04; w.t = .006; w.c = .046; w.cv = 0; w.vh = this.vy; w.w = v / R; w.sx = w.sy = 0; }
  }
  /** where the ground meets this wheel: how deep, and which way it pushes */
  private meet(w: Wheel, rx: number, ry: number, off: number, fx: number, fz: number) {
    const hy = this.y + ry, hx = this.x + fx * rx, hz = this.z + fz * rx, hs = this.hs; let best = -1e9, bi = 0, bk = 0;
    for (let i = 0; i < M_OFF; i++) {
      const o = OFF[i]; this.t.locate(hx + fx * o, hz + fz * o, this.s + off + o, this.spot, 1.6); const g = this.t.ground(this.spot.s, this.spot.d, this.gr); let q = g.h; const s = this.spot.s, d = this.spot.d;
      if (g.k === PAVE || g.k === STEP) q += .0025 * Math.sin(s * 13.7) * Math.sin(s * 5.1 + d * 7);   // slabs that do not sit quite level
      else if (g.k === DIRT || g.k === ROCK) q += .006 * Math.sin(s * 9.3 + d * 2.1) * Math.sin(s * 3.7 + d * 5) + .003 * Math.sin(s * 31 + d * 17); else if (g.k === SAND) q += .008 * Math.sin(s * 4.1 + d * 3);
      hs[i] = q + RISE[i]; if (hs[i] > best) { best = hs[i]; bi = i; bk = g.k; }
    }
    let o = OFF[bi]; if (bi > 0 && bi < M_OFF - 1) { const a = hs[bi - 1], b = hs[bi + 1], q = a - 2 * best + b; if (q < -1e-6) o += (OFF[1] - OFF[0]) * clamp((a - b) / (2 * q), -.5, .5); }
    w.k = bk; w.nx = clamp(-o / R, -.80, .80); w.ny = Math.sqrt(1 - w.nx * w.nx); return best - hy;
  }
  step(dt: number, inp: Input) {
    if (this.down) { this.dead += dt; return; }
    const T = this.t, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), lx = fz, lz = -fx, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);       // forward; to the left
    let vf = this.vx * fx + this.vz * fz; const vl = this.vx * lx + this.vz * lz, speed = Math.hypot(this.vx, this.vz), F = this.f, B = this.r;
    // the hands: keys wind the bars on over a moment, and let go faster
    const want = clamp(inp.steer, -1, 1), rate = Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 8 : 4.6; this.steer += clamp(want - this.steer, -rate * dt, rate * dt);
    // ---- where the wheels are, and what they stand on
    const q = [{ w: F, off: FRONT - .438 * F.hub, dn: HUB - .899 * F.hub, af: -.438, au: .899, k: FORK, rx: 0, ry: 0, c: 0, n: 0, X: 0 }, { w: B, off: -REAR - .06 * B.hub, dn: HUB - .998 * B.hub, af: -.06, au: .998, k: SHOCK, rx: 0, ry: 0, c: 0, n: 0, X: 0 }];
    let hit = 0; for (const p of q) { p.rx = p.off * cp + p.dn * sp; p.ry = p.off * sp - p.dn * cp; p.c = this.meet(p.w, p.rx, p.ry, p.off, fx, fz); if (p.c > (this.air > .1 && Math.abs(p.w.nx) > .5 ? .10 : .24)) hit = Math.max(hit, p.c); }
    if (hit && this.lift <= 0) {       // the wheel has run into an edge instead of over it
      if ((hit < .98 || this.air < .03) && speed > 1.5) { hit = Math.min(hit, .98); this.y += hit - .06; this.ry += hit * .6; const k = 1 - hit * .42; this.vx *= k; this.vz *= k; this.vy = Math.max(this.vy, .4); this.pr *= .3; this.lift = .1; for (const w of [F, B]) { w.vh = this.vy; w.t = 0; } this.say({ t: 'bottom', v: 5 }, .1); this.say({ t: 'land', v: 5 }, .1); return; }
      if (speed > 3) return this.crash('case', speed); this.x -= fx * .06; this.z -= fz * .06; this.vx *= .2; this.vz *= .2; this.y += .02;
    } this.lift -= dt;
    let nTot = 0, mu = 0, drag = 0, n0 = 0;
    for (const p of q) {
      const w = p.w, was = w.t; w.on = p.c > 0; w.t = clamp(p.c * w.ny, 0, .16); const cv = clamp((w.t - was) / dt, -4, 7); p.n = w.on ? clamp(58000 * w.t + (w.t > .045 ? 240000 * (w.t - .045) : 0) + 230 * cv, 0, 15000) : 0; w.n = p.n; w.nf += (p.n - w.nf) * Math.min(1, dt * 60); nTot += p.n; mu += p.n * GRIP[w.k]; drag += p.n * DRAG[w.k]; if (p.n > n0) n0 = p.n;
      if (Math.abs(w.nx) > .16 && cv > 1.2) this.say({ t: 'knock', v: Math.min(5, cv), k: w.k }, .05);
    }
    const ground = F.on || B.on; mu = nTot > 1 ? mu / nTot : 0; this.load += (nTot / (M * G) - this.load) * Math.min(1, dt * 12);
    // which way the ground leans across the bike
    let cross = 0; if (ground) { T.locate(this.x + lx * .22, this.z + lz * .22, this.s, this.spot, 2); const a = T.ground(this.spot.s, this.spot.d, this.gr).h; T.locate(this.x - lx * .22, this.z - lz * .22, this.s, this.spot, 2); const b = T.ground(this.spot.s, this.spot.d, this.gr).h; cross = clamp((a - b) / .44, -1.5, 1.5); if (Math.abs(a - b) > .62) cross = 0; }
    const cl = 1 / Math.hypot(1, cross);
    // ---- the rider's legs and arms: press down to load the bike, spring up to leave the ground, first back and then forward over it
    if (inp.hop && ground) this.leg += (-.25 - this.leg) * Math.min(1, dt * 11);
    if (this.hopWas && !inp.hop && this.leg < -.05) { this.pop = .50; this.pow = Math.min(1, -this.leg / .235); this.say({ t: 'hop' }, .1); }
    if (this.pop > .31 && B.on && q[0].c < -.06) this.pop = .31;      // (the front has left the lip: pushing on now would only tip the bike on its nose)
    this.hopWas = inp.hop; const popping = this.pop > .31, tuck = !popping && this.pop > 0;
    if (popping) { this.pop -= dt; this.leg += (.21 * this.pow - this.leg) * Math.min(1, dt * 26); } else if (tuck) { this.pop -= dt; if (ground && this.pop < .2) this.pop = 0; this.leg += (-.14 * this.pow - this.leg) * Math.min(1, dt * 20); } else if (!inp.hop || !ground) this.leg += ((ground ? 0 : this.togo > .42 ? -.13 : .06) - this.leg) * Math.min(1, dt * (ground ? 5 : this.togo > .42 ? 4 : 8));      // (in the air the bike is drawn up under the body; just before the ground, legs and arms reach out for it)
    // (stopping throws the weight on to the front wheel, driving on to the back; hips go back or forward against it, but a moment late)
    // Everything the rider does goes along the bike or square to it: legs carry, arms and hips only steady.
    this.acc += (clamp(this.acc0, -14, 10) - this.acc) * Math.min(1, dt * 9); this.heave += (clamp(this.up0, 4, 40) - this.heave) * Math.min(1, dt * 9); this.shift += (clamp(LEG * this.acc / this.heave, -.48, .20) - this.shift) * Math.min(1, dt * 11);
    const dy = this.ry - this.y, ry_ = this.rv - this.vy, ha = this.rd * cp + dy * sp, hh = dy * cp - this.rd * sp, va = this.rdv * cp + ry_ * sp + this.pr * hh, vh_ = ry_ * cp - this.rdv * sp - this.pr * ha, level = q[0].c > -.05 && q[1].c > -.05, tilt = level ? Math.atan2(q[0].ry + q[0].c - q[1].ry - q[1].c, q[0].rx - q[1].rx) : Math.atan2(this.vy, Math.max(2, speed)), sway = ground && !popping && !tuck ? 1 : 0; this.roll += ((level && this.flat ? clamp((tilt - this.tilt) / dt, -5, 5) : level ? this.roll : clamp(this.roll, -.5, .5)) - this.roll) * Math.min(1, dt * 30); this.tilt = tilt; this.flat = level; const nose = clamp(tilt - this.pitch, -.6, .6), want_ = -.075 + this.shift - sway * clamp(nose * .9 + (this.roll - this.pr) * .10, -.28, .28) - (popping ? .10 * this.pow : 0) + (tuck ? .08 * this.pow : 0);
    let fL = (popping ? 8800 : tuck ? 8200 : 6200) * (LEG + this.leg - hh) + MR * G * cp * (popping ? 1.1 : ground ? 1 : 0) - (popping ? 560 : vh_ < 0 ? 860 : 700) * vh_;
    fL = clamp(fL, ground && !popping && !tuck ? -180 : -1300, F.on === B.on || popping ? (T.c.strip && vh_ < -1.5 ? 8600 : 5900) : T.c.strip && vh_ < -1.5 ? 3200 : 1500); if (hh < .24) fL += (.24 - hh) * 26000 - Math.min(0, vh_) * 500;
    const fA = clamp(4200 * (want_ - ha) - 480 * va + (ground ? MR * this.acc : 0), -1100, 1100), fl = fL * cp + fA * sp, fa = fA * cp - fL * sp, len = dy;
    // ---- the tyres. Each wheel turns at its own speed and slides at its own angle; what it gives is one budget, shared between
    // stopping or driving and holding sideways. Locking the back wheel therefore lets it step out, and the front washes when it is asked too much.
    const sprint = inp.sprint && this.energy > .02 && inp.pedal > 0, vs = Math.max(Math.abs(vf), .6), kv = Math.min(1, speed / 2.5);
    this.energy = clamp(this.energy + (sprint ? -dt / 6.5 : dt / 13), 0, 1);
    // legs push hardest with the cranks level: power comes in beats; spinning out at speed gives nothing
    const beat = 1 + .5 * Math.cos(this.crank * 2), spun = clamp((17.5 - vf) / 4, 0, 1), pw = inp.pedal > 0 ? (sprint ? 1450 : 840) * inp.pedal * beat * spun : 0, drive = pw ? Math.min(pw / Math.max(vf, 1.4), (sprint ? 540 : 420) * (.8 + .2 * beat)) * clamp(F.on ? F.n / 170 : .35, .35, 1) : 0; this.torque = drive;
    // where the rider wants to go, as sideways pull
    const cap = mu * nTot, bank = ground ? -(nTot * cross * cl) / M : 0, gMax = Math.min(cap / M * .97, 17); let ask = this.steer * Math.min(gMax + Math.abs(bank) * .8, 16.5); const slide = inp.brake > .5 && Math.abs(this.steer) > .5 && speed > 4, H = this.assist * (T.c.help ?? 1);
    if (H > 0 && ground) {
      // (with help on, a key held right down asks for what the way ahead needs and a bit over, not for everything there is; hands off, the bike runs on along the trail)
      if (!slide && Math.abs(this.steer) > .3) { const p = T.at(this.s + 1.6 + speed * .34), px = p.x - this.x, pz = p.z - this.z, e = turn(Math.atan2(-px, -pz) - this.yaw), need = 2 * Math.sin(e) / Math.max(1, Math.hypot(px, pz)) * speed * speed, lim = 5.2 + Math.max(0, need * Math.sign(this.steer)) * 1.2; ask = clamp(ask, -lim, lim); }
      if (speed > 2) { const a = T.at(this.s + 1 + speed * .16), e = turn(a.yaw - this.yaw), k = Math.max(0, 1 - Math.abs(this.steer) * 2); if (Math.abs(e) < .7) ask += clamp(e * 2.7 * Math.min(speed, 9 + (speed - 9) * .25) - this.yr * Math.max(0, speed - 9) * .35, -6, 6) * k * H; }
    }
    ask = clamp(ask, -16.5, 16.5);
    // to turn, a bike must first fall that way: the rider turns the bars a touch the wrong way, then catches it (hips help it along)
    const goal = clamp(Math.atan(ask / G), -1.03, 1.03); let atyre = 0, tq = 0, drv = 0;
    if (ground) {
      const e = goal - this.lean, hip = clamp(e * 120 - this.lr * 15, -46, 46); let get = G * Math.tan(this.lean) - clamp((e * 22 - this.lr * 5) * TALL, -3.4, 3.4) * kv; get = clamp(get, -gMax - Math.abs(bank), gMax + Math.abs(bank));
      const pk = PEAK[F.k], need = get - bank, turnBy = get / vs, u = clamp((M * need * REAR / (FRONT + REAR) + IZ * 13 * (turnBy - this.yr) / (FRONT + REAR)) / Math.max(40, F.n * GRIP[F.k]), -.97, .97); let dl = clamp(Math.atan2(vl + FRONT * this.yr, vs) + pk * Math.tan(Math.asin(u) / 1.52) / 1.12, -.8, .8); dl = dl * kv + (1 - kv) * clamp(ask * .12, -.6, .6);
      this.delta += clamp(dl - this.delta, -10 * dt, 10 * dt);
      const cd = Math.cos(this.delta), sd = Math.sin(this.delta); let fyT = 0, yaw = 0;
      // the brakes: the front does most of the stopping. A careful hand eases it as the back wheel goes light, or they would go over the bars; a hard pull in a turn is for the back wheel
      const light = clamp(B.nf / 90, .25, 1), bf = inp.brake * (slide ? 110 : 560) * light, br = inp.brake * (slide ? 420 : 230);
      for (const p of q) {
        const w = p.w, fr = p.off > 0, off = fr ? FRONT : -REAR, vy = vl + off * this.yr, c = fr ? cd : 1, s = fr ? sd : 0, lon = vf * c + vy * s, lat = vy * c - vf * s, roll = Math.max(Math.abs(lon), 1.2);
        if (!w.on) { const w0 = w.w; if (!fr && drive) w.w += drive * R / IW * dt * clamp((vf / R * 1.3 - w.w) / 8, 0, 1); w.sx = w.sy = 0; if (inp.brake > .1) w.w *= 1 - Math.min(1, dt * 14); drv += (w.w - w0) * IW / dt; continue; }
        const N = w.n, P = N * GRIP[w.k], pk2 = PEAK[w.k], push = fr ? 0 : drive; let stop = Math.min(fr ? bf : br, fr || !slide ? P * .86 : 1e9);
        const sy = Math.atan2(lat, roll), sx = (w.w * R - lon) / roll, sl = Math.hypot(sx / .085, sy / pk2), mag = sl < 1e-4 ? 0 : P * Math.sin(1.52 * Math.atan(sl * 1.12)) / sl;
        let FX = sx / .085 * mag, FY = -sy / pk2 * mag; const lim = N / G * Math.abs(lat) / dt * .5; FY = clamp(FY, -lim, lim);
        // the wheel's own turning (solved with the ground it is stuck to, so that it stays steady)
        const kx = mag / .085 / roll * R * R, tb = Math.min(stop, 1e9) * R, tn = push * R + kx * lon / R; let w1 = (w.w + dt / IW * tn) / (1 + dt / IW * kx); const db = tb * dt / IW / (1 + dt / IW * kx); w1 = Math.abs(w1) <= db ? 0 : w1 - Math.sign(w1) * db; w.w = w1; FX = clamp((w1 * R - lon) / roll / .085 * mag, -P, P); if (Math.abs(lon) < .5 && stop > 0 && !push) FX = clamp(-lon * N / G / dt * .3, -P, P);
        w.sx = sx; w.sy = sy; p.X = FX * c - FY * s; const side = FX * s + FY * c; fyT += side; yaw += side * off; drv += p.X * R;
      }
      atyre = fyT / M; this.yr += (yaw - this.yr * 13) / IZ * dt;
      // falling over, and being caught
      const pull = atyre + bank; this.lat += (pull - this.lat) * Math.min(1, dt * 25); this.lr += ((G * Math.sin(this.lean) - pull * Math.cos(this.lean)) / TALL * kv + hip * kv + (1 - kv) * ((ask * .02 - this.lean) * 60 - this.lr * 14)) * dt; this.lr *= 1 - dt * 1.2;
      const k = Math.max(Math.abs(B.sy) - PEAK[B.k] * 1.2, Math.abs(F.sy) - PEAK[F.k] * 1.2, Math.abs(B.sx) - .35, 0); this.skid += (Math.min(1, k * 3.5) * Math.min(1, speed / 3) - this.skid) * Math.min(1, dt * 14);
    } else {
      // in the air: bars and hips throw the bike sideways, and let go it swings back to where it is going
      if (T.c.strip && this.air > .06) {      // body and bars move the bike across a little; with help on, it lines itself up with the landing
        const p = T.at(this.s + 4), nx = p.tz, nz = -p.tx, vd = this.vx * nx + this.vz * nz, a = clamp(this.steer * 3.2, -3.2, 3.2) + (this.assist ? clamp(-this.d * 2.2 - vd * 2.6, -5, 5) * (1 - .6 * Math.abs(this.steer)) : 0); this.vx += nx * a * dt; this.vz += nz * a * dt;
      }
      this.lat *= 1 - Math.min(1, dt * 20); const way = speed > 3 ? turn(Math.atan2(-this.vx, -this.vz) - this.yaw) : 0; this.yr += ((this.steer * .75 + way) * 9 - this.yr * 5.2) * dt; this.lr += ((this.steer * .30 - this.lean) * 10 - this.lr * 5) * dt; this.delta += (this.steer * -.16 - this.delta) * Math.min(1, dt * 8); this.skid *= 1 - Math.min(1, dt * 14);
      for (const w of [F, B]) { const w0 = w.w; if (w === B && drive) w.w += drive * R / IW * dt * clamp((vf / R * 1.3 - w.w) / 8, 0, 1); if (inp.brake > .1) w.w *= 1 - Math.min(1, dt * 14); drv += (w.w - w0) * IW / dt; w.sx = w.sy = 0; }
    }
    if (ground && T.c.strip && this.assist && speed > 5 && Math.abs(this.d) > 1.3) {      // help: near the edge of the trail the bike is eased back towards the middle
      const p = T.at(this.s + 2), nx = p.tz, nz = -p.tx, vd = this.vx * nx + this.vz * nz, o = this.d - Math.sign(this.d) * 1.3, a = clamp(-o * 2.4 - vd * 1.5, -4.2, 4.2); if (a * this.d < 0) { this.vx += nx * a * dt; this.vz += nz * a * dt; }
    }
    // ---- in the plane of the bike: leaned into a corner, everything on it weighs more
    const ex = ground ? clamp(G * Math.cos(this.lean) + this.lat * Math.sin(this.lean) - G, -3, 16) : 0; let up = 0, fwd = 0;
    for (const p of q) {
      const w = p.w, Af = p.af * cp - p.au * sp, Au = p.af * sp + p.au * cp, edgy = Math.abs(w.nx) > .66, nf = edgy ? clamp(p.n * w.nx, -1900, 1900) : p.n * w.nx, nu = p.n * (edgy ? .8 : w.ny), gx = p.X * w.ny, gy = -p.X * w.nx, cf = nf + gx, cu = nu + gy;      // the ground's push, forward and up
      const vA = (vf - this.pr * p.ry) * Af + (this.vy + this.pr * p.rx) * Au, on = cf * Af + cu * Au, D = damp(p.k, w.vh - vA), S = spring(p.k, w.hub);
      w.vh = (w.vh + dt / MW * (on - S + D * vA - MW * (G + ex) * Au)) / (1 + dt * D / MW); let u = w.hub + (w.vh - vA) * dt; if (u < 0) { u = 0; if (w.vh < vA) w.vh = vA; } if (u > TRAVEL + .02) { u = TRAVEL + .02; if (w.vh > vA) w.vh = vA; }
      w.cv = clamp((u - w.hub) / dt, -6, 9); if (u > TRAVEL && w.hub <= TRAVEL && w.cv > .7) this.say({ t: 'bottom', v: w.cv }, .2); w.hub = u; w.c = u + w.t;
      let along = u > 0 || on > 0 ? S + D * (w.vh - vA) : 0; if (u >= TRAVEL + .0199 && on > along) along = on;      // (right at the end of its travel, everything the ground gives goes straight through)
      const pf = cf - on * Af + along * Af, pu = cu - on * Au + along * Au; fwd += pf; up += pu; tq += p.rx * pu - p.ry * pf;
    }
    fwd -= Math.sign(vf) * Math.min(drag, Math.abs(vf) * 200);
    // what the rider's weight does to the frame, and what the wheels' turning does
    tq += -this.rd * fl + len * fa + drv - this.pr * (ground ? 34 : 0);
    // arms and legs turning the bike under the body: only so strong, and only as far as the body can turn the other way
    const path = Math.atan2(this.vy, Math.max(2, speed)); let hand = 0;
    if (!ground) { const aim = clamp(this.aim(path), -.95, .7) + inp.lean * .50, room = 1.05; hand = clamp((aim - this.pitch) * 105 - (this.pr - this.aimv) * 25 + this.rd * fl - len * fa, -150, 150); if (hand * this.trunk < 0) hand *= clamp(1.25 - Math.abs(this.trunk) / room, 0, 1); this.tr += -hand / IT * dt; this.tr -= (this.tr * 3.2 + this.trunk * 7) * dt; this.trunk += this.tr * dt; }
    else { if (popping) hand = 62 * this.pow; else if (tuck) hand = clamp((path - .05 - this.pitch) * 260 - this.pr * 26, -70, 130); else hand = clamp(nose * 420 + (this.roll - this.pr) * 34, -190, 190) * clamp(.4 + this.load * .6, .4, 1.8); if (!popping && !tuck && B.on && !F.on && this.pitch > tilt + .22) hand += clamp((tilt + .22 - this.pitch) * 1500 - Math.max(0, this.pr) * 90, -900, 0);      /* (a wheelie nobody asked for: weight forward and a touch of the back brake) */ this.tr += (-this.trunk * 60 - this.tr * 14) * dt; this.trunk += this.tr * dt; }
    tq += hand; this.pr += tq / IF * dt; this.pr = clamp(this.pr, -9, 9);
    const af = (fwd - fa) / MB - (.6 * (T.c.air ?? .47) / M) * speed * vf, au = (up - fl) / MF - G - ex, al = atyre + bank, ral = al - (.6 * (T.c.air ?? .47) / M) * speed * vl; this.acc0 = (fwd * cp + up * sp) / M; this.up0 = ground ? (up * cp - fwd * sp) / M : G * .6;
    // nearly stopped: a foot goes down and the bike is swung round to face the way out
    let ax = fx * af + lx * ral, az = fz * af + lz * ral; if (ground && speed < 2.2) { const a = T.at(this.s + 2), e = turn(a.yaw - this.yaw), k = 1 - speed / 2.2; if (inp.pedal > 0 || this.steer) this.yr += (this.steer * 1.6 + clamp(e * 2.6, -2.4, 2.4) * this.assist - this.yr) * k * Math.min(1, dt * 9); if (inp.pedal > 0) { ax += fx * 2.2 * k; az += fz * 2.2 * k; } }
    this.lean = clamp(this.lean + this.lr * dt, -1.08, 1.08); if (Math.abs(this.lean) >= 1.08) this.lr = 0; this.tip += (clamp(this.lean * .22, -.16, .16) * (ground ? 1 - Math.min(1, Math.abs(cross) * 1.3) : 0) - this.tip) * Math.min(1, dt * 7);
    this.slip = vl; this.yaw += this.yr * dt; this.pitch += this.pr * dt;
    this.vx += ax * dt; this.vz += az * dt; this.vy += au * dt; this.rdv += (fa / MR - af) * dt; this.rv += (fl / MR - G - ex) * dt; this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt; this.ry += this.rv * dt; this.rd = clamp(this.rd + this.rdv * dt, -.75, .75);
    this.g += ((fL / MR) / G - this.g) * Math.min(1, dt * 20);
    vf = this.vx * fx + this.vz * fz; this.bars = this.delta * 1.1;
    F.spin += F.w * dt; B.spin += B.w * dt; if (inp.pedal > 0) this.crank += dt * clamp(vf / 2.1 * .9, 2.4, sprint ? 12.5 : 10);
    this.v = vf; this.walls();
    if (this.down) return;
    T.locate(this.x, this.z, this.s, this.spot); this.s = this.spot.s; this.d = this.spot.d; if (this.s > this.far) this.far = this.s; const gh = T.ground(this.s, this.d, this.gr).h;
    // in the air, and down again
    if (!ground) { if (this.air === 0) this.airTop = this.y; this.air += dt; this.airTop = Math.max(this.airTop, this.y); if (this.air > .12 && this.air - dt <= .12) this.say({ t: 'air' }, 0); this.scr = Math.max(0, -this.vy); }
    else if (this.air > 0) {
      const rise = (a: number) => Math.atan(clamp((T.ground(this.s + a + .7, this.d, this.gr).h - T.ground(this.s + a, this.d, this.gr).h) / .7, -1.3, .8)), s1 = rise(.4), s2 = rise(-.35), slope = Math.abs(s1 - this.pitch) < Math.abs(s2 - this.pitch) ? s1 : s2, into = Math.max(0, -(this.vy * Math.cos(slope) - speed * Math.sin(slope))), way = speed > 4 ? turn(Math.atan2(-this.vx, -this.vz) - this.yaw) : 0; if (this.air > .12) this.say({ t: 'land', v: Math.max(into, this.scr * .15) }, 0);
      if (this.air > .3 && (into > 13 || Math.abs(this.pitch - slope) > .95 || Math.abs(way) > .8)) return this.crash('landing', speed); this.air = 0;
    }
    if (B.k === WATER || F.k === WATER) { if (this.y < -.6 + R) return this.crash('water', speed); }
    if ((F.k === ROOF && F.on) || this.y < gh - 2 || (T.c.edge && Math.abs(this.d) > T.c.edge && ground)) return this.crash('fall', speed);
    if (speed < 5.5 && Math.abs(this.pitch) > .8) { this.pitch = clamp(this.pitch, -.8, .8); this.pr *= .5; }      // (slow enough to put a foot down)
    if (Math.abs(this.pitch) > 1.35) return this.crash('over', speed); if (hh < .02) return this.crash('landing', speed);
  }
  togo = 9; private acc0 = 0; private tilt = 0; private flat = true; private roll = 0; private up0 = G; private heave = G; private aimv = 0; private last = 0;
  /** where a good rider points the bike in the air: along the way it flies, and more and more along the ground it is about to meet */
  private aim(path: number) {
    const T = this.t, vh = Math.max(3, Math.hypot(this.vx, this.vz)); let hit = 0, sl = path;
    for (let t = .08; t < 1.2; t += .08) { const s = this.s + vh * t, y = this.y - R - HUB + this.vy * t - G / 2 * t * t, h = T.ground(s, this.d, this.gr).h; if (y <= h) { hit = t; sl = Math.atan2(T.ground(s + 1.2, this.d, this.gr).h - T.ground(s + .1, this.d, this.gr).h, 1.1); break; } }
    this.togo = hit || 9; const k = hit ? clamp(1.15 - hit * 1.3, 0, .85) : 0, a = path * .92 * (1 - k) + clamp(sl, -1, .5) * k; const v = this.air < .01 ? 0 : clamp((a - this.last) / .0021, -1.3, 1.3); this.last = a; this.aimv += (v - this.aimv) * .04; return a;
  }
  private said: Record<string, number> = {}; clock = 0;
  private say(e: Ev, gap: number) { if (gap && this.clock - (this.said[e.t] ?? -9) < gap) return; this.said[e.t] = this.clock; this.ev.push(e); }
  crash(why: string, v: number) { this.down = true; this.dead = 0; this.ev.push({ t: 'crash', why, v }); }
  private walls() {
    const T = this.t, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), W = T.c.walls; const seen = new Set<number>();
    for (const [o, r] of [[.42, .4], [-.4, .3]] as const) {
      const cx = this.x + fx * o, cz = this.z + fz * o;
      for (let gx = -1; gx <= 1; gx += 1) for (let gz = -1; gz <= 1; gz += 1) {
        const l = T.grid.get(T.key(cx + gx * r, cz + gz * r)); if (!l) continue;
        for (const i of l) {
          const k = i * 2 + (o > 0 ? 0 : 1); if (seen.has(k)) continue; seen.add(k); const w = W[i]; if (this.y - R - HUB > w[4] + (w[5] === 2 ? T.ground(this.s, 0, this.gr).h : 0)) continue; if (this.s < (T.c.roof ?? 57)) continue;
          const dx = w[2] - w[0], dz = w[3] - w[1], t = clamp(((this.x + fx * o - w[0]) * dx + (this.z + fz * o - w[1]) * dz) / (dx * dx + dz * dz), 0, 1); let ex = this.x + fx * o - w[0] - dx * t, ez = this.z + fz * o - w[1] - dz * t; const e = Math.hypot(ex, ez); if (e > r || e < 1e-5) continue;
          ex /= e; ez /= e; const into = -(this.vx * ex + this.vz * ez); this.x += ex * (r - e); this.z += ez * (r - e); if (into <= 0) continue;
          const sp = Math.hypot(this.vx, this.vz); if (o > 0 && into > 6.2 && into > sp * .62) return this.crash('wall', sp);
          const bounce = 1.12, drag = Math.min(.3, .3 * into / Math.max(1, sp)); this.vx += ex * into * bounce; this.vz += ez * into * bounce; const tx = -ez, tz = ex, vt = this.vx * tx + this.vz * tz; this.vx -= tx * vt * drag; this.vz -= tz * vt * drag;
          const turn = (fx * ez - fz * ex); if (o > 0) { this.yaw -= clamp(turn, -1, 1) * Math.min(.09, .012 + into * .014); this.yr *= .5; } if (into > .5) this.say({ t: 'hit', v: into, side: Math.sign(turn) }, .12);
        }
      }
    }
  }
}
