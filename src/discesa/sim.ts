/** The bike and the person on it. A frame on two sprung wheels that feel the shape of the ground, a rider held up by
 *  their own arms and legs, tyres with one budget of grip each. Runs without a picture (tools/venice/ride.mjs). */
import { Track, WATER, ROOF, PAVE, WOOD, STEP, type Spot, type Ground } from './track.ts';
export const G = 9.81, R = .37, FRONT = .64, REAR = .6, HUB = .34;   // wheel radius; the hubs from the middle; how far the hubs hang under it
const MB = 28, MR = 58, M = MB + MR, LEG = .62, TRAVEL = .165;
const GRIP = [.95, .92, .82, .95, .7, 0];
export interface Input { steer: number; pedal: number; brake: number; sprint: boolean; hop: boolean; lean: number }
export interface Wheel { c: number; cv: number; n: number; on: boolean; k: number; hub: number; spin: number; nf: number }
export const noInput = (): Input => ({ steer: 0, pedal: 0, brake: 0, sprint: false, hop: false, lean: 0 });
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const M_OFF = 11;                     // places round the tyre that are asked for the ground
const OFF = Array.from({ length: M_OFF }, (_, i) => (i / (M_OFF - 1) * 2 - 1) * R * .94), RISE = OFF.map((o) => Math.sqrt(R * R - o * o));
export type Ev = { t: 'land'; v: number } | { t: 'air' } | { t: 'hop' } | { t: 'hit'; v: number; side: number } | { t: 'crash'; why: string; v: number } | { t: 'bottom'; v: number } | { t: 'knock'; v: number; k: number };
export class Bike {
  x = 0; y = 0; z = 0; vx = 0; vy = 0; vz = 0; yaw = 0; yr = 0; pitch = 0; pr = 0; lean = 0; steer = 0; bars = 0;
  ry = 0; rv = 0;                      // the rider's weight: height and speed
  s = 0; d = 0; far = 0; v = 0; slip = 0; skid = 0; air = 0; airTop = 0; crank = 0; energy = 1; load = 1; g = 1; leg = 0;
  f: Wheel = { c: 0, cv: 0, n: 0, on: false, k: 0, hub: 0, spin: 0, nf: 0 }; r: Wheel = { c: 0, cv: 0, n: 0, on: false, k: 0, hub: 0, spin: 0, nf: 0 };
  down = false; dead = 0; ev: Ev[] = []; private spot: Spot = { s: 0, d: 0, i: 0 }; private gr: Ground = { h: 0, k: 0, deck: false }; private pop = 0; private pow = 1; assist = 1; private hopWas = false; private hs = new Float32Array(M_OFF); private scr = 0;
  t: Track; constructor(t: Track) { this.t = t; }
  place(s: number, v = 0, d = 0) {
    const a = this.t.at(s, d); this.x = a.x; this.z = a.z; this.yaw = a.yaw; this.s = s; this.d = d; this.t.locate(a.x, a.z, s, this.spot);
    const h = this.t.ground(s, d, this.gr).h, h2 = this.t.ground(s + .6, d, this.gr).h, h0 = this.t.ground(s - .6, d, this.gr).h; this.pitch = Math.atan2(h2 - h0, 1.2);
    this.y = Math.max(h, (h2 + h0) / 2) + R + HUB - .05; this.ry = this.y + LEG - .1; this.vx = a.tx * v; this.vz = a.tz * v; this.vy = this.rv = v * Math.sin(this.pitch); this.v = v; this.yr = this.pr = this.lean = this.steer = this.bars = 0;
    this.air = 0; this.down = false; this.dead = 0; this.pop = 0; this.slip = this.skid = 0; this.f.on = this.r.on = true; this.f.c = this.r.c = .04; this.f.cv = this.r.cv = 0;
  }
  private wheel(w: Wheel, off: number, fx: number, fz: number, dt: number) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), ox = off * cp + HUB * sp, hy = this.y + off * sp - HUB * cp, hx = this.x + fx * ox, hz = this.z + fz * ox;
    let best = -1e9, bi = 0, bk = 0; const hs = this.hs;
    for (let i = 0; i < M_OFF; i++) {
      const o = OFF[i], x = hx + fx * o, z = hz + fz * o; this.t.locate(x, z, this.s + off + o, this.spot, 1.6); const g = this.t.ground(this.spot.s, this.spot.d, this.gr);
      let q = g.h; if (g.k === PAVE || g.k === STEP) q += .0035 * Math.sin(this.spot.s * 13.7) * Math.sin(this.spot.s * 5.1 + this.spot.d * 7);   // slabs that do not sit quite level
      hs[i] = q + RISE[i]; if (hs[i] > best) { best = hs[i]; bi = i; bk = g.k; }
    }
    let o = OFF[bi]; if (bi > 0 && bi < M_OFF - 1) { const a = hs[bi - 1], b = hs[bi + 1], q = a - 2 * best + b; if (q < -1e-6) o += (OFF[1] - OFF[0]) * clamp((a - b) / (2 * q), -.5, .5) * 1; }
    const c = best - hy; w.k = bk;
    if (c > .42 && best - RISE[bi] > hy - .12) { w.on = true; return { hit: true, nx: -1, ny: 0, h: best, by: best - hy }; }
    const was = w.c; w.c = clamp(c, 0, TRAVEL + .12); w.cv = w.on || c > 0 ? clamp((w.c - was) / dt, -6, 9) : 0; w.on = c > 0; w.hub = Math.min(w.c, TRAVEL);
    const nx = -o / R; return { hit: false, by: 0, nx, ny: Math.sqrt(Math.max(.05, 1 - nx * nx)), h: best };
  }
  step(dt: number, inp: Input) {
    if (this.down) { this.dead += dt; return; }
    const T = this.t, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), lx = fz, lz = -fx;       // forward; to the left
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * lx + this.vz * lz; const speed = Math.hypot(this.vx, this.vz);
    // the hands: keys wind the bars on over a moment, and let go faster
    const want = clamp(inp.steer, -1, 1), rate = Math.abs(want) < Math.abs(this.steer) || want * this.steer < 0 ? 9 : 5.2; this.steer += clamp(want - this.steer, -rate * dt, rate * dt);
    const F = this.wheel(this.f, FRONT, fx, fz, dt), B = this.wheel(this.r, -REAR, fx, fz, dt);
    if ((F.hit || B.hit) && Math.max(F.by, B.by) < .98 && speed > 1.5) {       // came up a little short: the wheel is dragged up over the edge, and most of the speed goes
      const by = Math.max(F.by, B.by); this.y += by - .1; this.ry += by * .6; const k = 1 - by * .62; this.vx *= k; this.vz *= k; this.vy = Math.max(this.vy, .4); this.pr *= .3; this.f.c = this.r.c = .1; this.say({ t: 'bottom', v: 5 }, .1); this.say({ t: 'land', v: 5 }, .1); F.hit = B.hit = false; return;
    }
    if (F.hit || B.hit) { if (speed > 3) return this.crash('case', speed); this.x -= fx * .06; this.z -= fz * .06; this.vx *= .2; this.vz *= .2; this.y += .02; }
    let ax = 0, ay = -G, az = 0, tq = 0; const ground = this.f.on || this.r.on;
    // which way the ground leans across the bike
    let cross = 0;
    if (ground) { T.locate(this.x + lx * .22, this.z + lz * .22, this.s, this.spot, 2); const a = T.ground(this.spot.s, this.spot.d, this.gr).h; T.locate(this.x - lx * .22, this.z - lz * .22, this.s, this.spot, 2); const b = T.ground(this.spot.s, this.spot.d, this.gr).h; cross = clamp((a - b) / .44, -1.4, 1.4); if (Math.abs(a - b) > .5) cross = 0; }
    let nTot = 0, mu = 0; const cl = 1 / Math.hypot(1, cross);
    for (const [w, q, off] of [[this.f, F, FRONT], [this.r, B, -REAR]] as const) {
      w.n = 0; if (!w.on) continue;
      let n = 9800 * w.c + 24000 * w.c * w.c + (w.cv > 0 ? 330 * w.cv / (1 + w.cv * .22) : 560 * w.cv);
      if (w.c > TRAVEL) { n += 95000 * (w.c - TRAVEL) + Math.max(0, w.cv) * 900; if (w.cv > 1.6) this.say({ t: 'bottom', v: w.cv }, .15); }
      n = clamp(n, 0, 9000); w.n = n; nTot += n; mu += n * GRIP[w.k];
      const push = n * q.nx, up = n * q.ny * cl;                   // along the bike, and up
      ax += fx * push / M; az += fz * push / M; ax -= lx * n * q.ny * cross * cl / M; az -= lz * n * q.ny * cross * cl / M;
      ay += up / MB; tq += up * off * Math.cos(this.pitch) + push * (HUB + .1);
      if (Math.abs(q.nx) > .16 && w.cv > 1.2) this.say({ t: 'knock', v: w.cv, k: w.k }, .05);
    }
    mu = nTot > 1 ? mu / nTot : 0; this.load += (nTot / (M * G) - this.load) * Math.min(1, dt * 12);
    // legs and arms: press down to load the bike, spring up to leave the ground
    if (inp.hop && ground) this.leg += (-.24 - this.leg) * Math.min(1, dt * 11);
    if (this.hopWas && !inp.hop && this.leg < -.06) { this.pop = .46; this.pow = Math.min(1, -this.leg / .23); this.say({ t: 'hop' }, .1); }
    this.hopWas = inp.hop; const popping = this.pop > .29, tuck = !popping && this.pop > 0;       // first the legs drive up, then the bike is drawn up after them
    if (popping) { this.pop -= dt; this.leg += (.24 * this.pow - this.leg) * Math.min(1, dt * 30); } else if (tuck) { this.pop -= dt; if (ground && this.pop < .2) this.pop = 0; this.leg += (-.13 * this.pow - this.leg) * Math.min(1, dt * 22); } else if (!inp.hop || !ground) this.leg += ((ground ? 0 : .02) - this.leg) * Math.min(1, dt * 5);
    const len = this.ry - this.y, rel = this.rv - this.vy; let fl = (popping ? 9500 : tuck ? 8000 : 5200) * (LEG + this.leg - len) + MR * G * (popping ? 1.1 : 1) - 640 * rel;
    fl = clamp(fl, ground && !popping && !tuck ? -160 : -1900, 4200); if (len < .22) fl += (0.22 - len) * 26000;
    ay -= fl / MB; const ar = fl / MR - G;
    // tyres: what is left of the grip after climbing, braking and driving goes into the turn
    const cap = mu * nTot; let along = 0; const sprint = inp.sprint && this.energy > .02 && inp.pedal > 0;
    if (inp.pedal > 0 && this.r.on) { const pw = (sprint ? 1500 : 860) * inp.pedal, f = Math.min(pw / Math.max(vf, 2.2), sprint ? 420 : 300); along += f; }
    this.energy = clamp(this.energy + (sprint ? -dt / 6.5 : dt / 13), 0, 1);
    if (inp.brake > 0 && ground) { const b = Math.min(cap * .78, inp.brake * 560) * (this.f.on ? 1 : .55); along -= Math.sign(vf) * Math.min(b, Math.abs(vf) * M / dt * .5); }
    if (ground) { ax += fx * along / M; az += fz * along / M; if (along < 0) tq += -along * .12; const rr = (.011 + (this.f.k === WOOD ? .002 : .006)) * nTot; ax -= fx * Math.sign(vf) * Math.min(rr, Math.abs(vf) * 200) / M; az -= fz * Math.sign(vf) * Math.min(rr, Math.abs(vf) * 200) / M; }
    ax -= .0034 * speed * this.vx; az -= .0034 * speed * this.vz;
    const left = Math.sqrt(Math.max(0, cap * cap - along * along)), slide = inp.brake > .5 && Math.abs(this.steer) > .5 && speed > 4;
    if (ground) {
      const av = Math.max(Math.abs(vf), .6), gripA = left / M + Math.abs(cross) * G * .9 * (cross * this.steer < 0 ? 1 : 0), full = Math.min(gripA * (slide ? 1.55 : 1.02), 15); let ask = this.steer * full;
      // (with help on, a key held right down asks for what the street ahead needs and a bit over, not for everything there is)
      if (this.assist && !slide && Math.abs(this.steer) > .3) { const p = T.at(this.s + 1.6 + speed * .34), px = p.x - this.x, pz = p.z - this.z, e = Math.atan2(-px, -pz) - this.yaw, need = 2 * Math.sin(e) / Math.max(1, Math.hypot(px, pz)) * speed * speed, lim = 4.7 + Math.max(0, need * Math.sign(this.steer)) * 1.15; ask = clamp(ask, -lim, lim); }
      const cur = clamp(ask / av, -av / 1.75, av / 1.75);
      this.yr += (cur - this.yr) * Math.min(1, dt * (slide ? 9 : 11));
      // eyes follow the street, and the bike follows the eyes
      if (this.assist && speed > 2) { const a = T.at(this.s + 1 + speed * .12), e = Math.atan2(Math.sin(a.yaw - this.yaw), Math.cos(a.yaw - this.yaw)), k = Math.max(0, 1 - Math.abs(this.steer) * 1.6); if (Math.abs(e) < .6) this.yr += e * 2.9 * k * this.assist * Math.min(1, dt * 11); }
      const hold = clamp(-vl / dt * .22, -left / M * (slide ? .72 : 1), left / M * (slide ? .72 : 1)); ax += lx * hold; az += lz * hold;
      this.skid += ((Math.abs(vl) > .9 ? Math.min(1, Math.abs(vl) / 3) : 0) - this.skid) * Math.min(1, dt * 14);
    } else { this.yr += (this.steer * .85 - this.yr) * Math.min(1, dt * 3); this.skid *= 1 - Math.min(1, dt * 14); }
    this.slip = vl; this.yaw += this.yr * dt;
    // tipping fore and aft: on the ground the wheels decide; in the air the rider brings it round to meet the landing
    const I = 9.5;
    if (ground) { tq += -this.pr * 95; const both = this.f.on && this.r.on; if (!both) tq += clamp((Math.atan2(this.vy, Math.max(1, speed)) - this.pitch) * 220, -160, 160); this.pr += tq / I * dt; }
    else { const path = Math.atan2(this.vy, Math.max(2, speed)); this.pr += ((clamp(path * .92, -.75, .6) + inp.lean * .42 - this.pitch) * 30 - this.pr * 8.5) * dt; }
    this.pitch += this.pr * dt;
    this.vx += ax * dt; this.vz += az * dt; this.vy += ay * dt; this.rv += ar * dt; this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt; this.ry += this.rv * dt;
    this.g += ((fl / MR) / G - this.g) * Math.min(1, dt * 20);
    // the lean that such a turn needs, and the bars
    vf = this.vx * fx + this.vz * fz; const lw = ground ? Math.atan((this.yr * vf) / G) * .92 : this.lean * .98 + this.steer * .012; this.lean += (clamp(lw, -.95, .95) - this.lean) * Math.min(1, dt * 9);
    this.bars += (clamp(Math.atan(this.yr * 1.24 / Math.max(2.2, vf)) * 1.25 + (ground ? 0 : this.steer * .12), -.75, .75) - this.bars) * Math.min(1, dt * 14);
    this.f.spin += vf * dt / R; this.r.spin += (inp.brake > .6 && this.skid > .3 ? 0 : vf) * dt / R; if (inp.pedal > 0) this.crank += dt * clamp(vf / 2.1 * .9, 2.4, sprint ? 12.5 : 10);
    this.v = vf; this.walls();
    if (this.down) return;
    T.locate(this.x, this.z, this.s, this.spot); this.s = this.spot.s; this.d = this.spot.d; if (this.s > this.far) this.far = this.s;
    // in the air, and down again
    if (!ground) { if (this.air === 0) this.airTop = this.y; this.air += dt; this.airTop = Math.max(this.airTop, this.y); if (this.air > .12 && this.air - dt <= .12) this.say({ t: 'air' }, 0); this.scr = Math.max(0, -this.vy); }
    else if (this.air > 0) {
      const slope = Math.atan(clamp((T.ground(this.s + 1.1, this.d, this.gr).h - T.ground(this.s + .4, this.d, this.gr).h) / .7, -1, .8)), into = Math.max(0, -(this.vy * Math.cos(slope) - speed * Math.sin(slope))); if (this.air > .12) this.say({ t: 'land', v: Math.max(into, this.scr * .25) }, 0);
      if (this.air > .3 && (into > 9.5 || Math.abs(this.pitch - slope) > .95)) return this.crash('landing', speed); this.air = 0;
    }
    if (this.r.k === WATER || this.f.k === WATER) { if (this.y < -.6 + R) return this.crash('water', speed); }
    if ((this.f.k === ROOF && this.f.on) || this.y < T.ground(this.s, this.d, this.gr).h - 2) return this.crash('fall', speed);
    if (Math.abs(this.pitch) > 1.25) return this.crash('over', speed); if (this.ry - this.y < .02) return this.crash('landing', speed);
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
          const k = i * 2 + (o > 0 ? 0 : 1); if (seen.has(k)) continue; seen.add(k); const w = W[i]; if (this.y - R - HUB > w[4] + (w[5] === 2 ? T.ground(this.s, 0, this.gr).h : 0)) continue; if (this.s < 57) continue;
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
