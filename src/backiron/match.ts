import { Rng, clamp, lerp, smooth, wrap } from '../hardcount/m.ts';
import { Body } from '../hardcount/body.ts';
import type { Motion } from '../hardcount/motion.ts';
import { Ball, BALL_R, BOARD_X, G, HALF_L, HALF_W, RIM_X, RIM_Y, aim, arc, backspin, fly, type V3 } from './ball.ts';
import { Man, type Move } from './man.ts';
import { squad, type Club, type Player } from './teams.ts';
/**
 * Five against five, with no picture. Nothing is rolled for: a shot leaves the hand a little fast, slow or wide depending on the shooter,
 * his timing and the hand in his face, and then the ball, the ring and the glass decide.
 */
export type Phase = 'tip' | 'live' | 'dead' | 'inbound' | 'ft' | 'break' | 'over';
export interface Input { mx: number; mz: number; sprint: boolean; shoot: boolean; act: { k: string; v?: number }[] }
export const noInput = (): Input => ({ mx: 0, mz: 0, sprint: false, shoot: false, act: [] });
export interface Line { pts: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; reb: number; ast: number; stl: number; blk: number; to: number; pf: number }
const line = (): Line => ({ pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, pf: 0 });
export interface Shot { by: Man; three: boolean; kind: 'jump' | 'layup' | 'dunk' | 'ft' | 'hook'; t: number; x: number; z: number; q: number; open: number; early: number; made: boolean; blocked: boolean; foul: Man | null; val: number; touched: boolean; ast: Man | null }
export interface Ev { k: string; m?: Man; o?: Man; v?: number; s?: string }
export const THREE_R = 7.24, THREE_Z = 6.71, FT_D = 4.19;
/** level: how sharp the computer is (0 to 1); help: how kind shot timing is to you (0 to 1) */
export interface Opts { quarter: number; level: number; help: number; user: number; seed: number }
const D2 = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
/** the five spots of the offence, for a team attacking +x: top, two wings, two corners/dunker */
const SPOTS: [number, number][] = [[5.6, 0], [7.5, 5.3], [7.5, -5.3], [12.3, 6.95], [11.6, -3.3]];
export class Match {
  mo: Motion; o: Opts; clubs: [Club, Club]; roster: [Player[], Player[]]; all: Man[] = []; on: [Man[], Man[]] = [[], []]; stat = new Map<Player, Line>(); ball = new Ball(); rng: Rng; score: [number, number] = [0, 0]; byQ: [number[], number[]] = [[0], [0]]; fouls: [number, number] = [0, 0];
  q = 1; clock: number; shotClock = 24; phase: Phase = 'tip'; t = 0; pt = 0; poss = 0; holder: Man | null = null; last: Man | null = null; shot: Shot | null = null; passTo: Man | null = null; passBy: Man | null = null; passT = 0; me: Man | null = null; ev: Ev[] = []; arrow = 0; inb: { x: number; z: number; m: Man; team: number } | null = null; ft: { m: Man; left: number; n: number; st: number } | null = null; meter = 0; brain = { t: 0, play: 0, scr: null as Man | null, roll: 0, drive: 0, side: 1, hold: 0, spot: [0, 1, 2, 3, 4] }; heat = new Map<Player, number>(); land: { x: number; z: number; t: number } | null = null; run = [0, 0]; crossed = false; lastPass: { by: Man; to: Man; t: number } | null = null;
  constructor(mo: Motion, clubs: [Club, Club], o: Opts) {
    this.mo = mo; this.o = o; this.clubs = clubs; this.roster = [squad(clubs[0]), squad(clubs[1])]; this.rng = new Rng(o.seed); this.clock = o.quarter; let id = 0;
    for (let t = 0; t < 2; t++) for (const p of this.roster[t]) { const m = new Man(id++, p, t, mo); this.all.push(m); this.stat.set(p, line()); if (this.on[t].length < 5) this.on[t].push(m); }
    this.tip();
  }
  /** which way a team shoots: +1 to hoop 1 */
  dir(t: number) { return (t === 0 ? 1 : -1) * (this.q > 2 ? -1 : 1); }
  hoop(t: number): V3 { return [this.dir(t) * RIM_X, RIM_Y, 0]; }
  get men() { return this.on[0].concat(this.on[1]); }
  L(m: Man) { return this.stat.get(m.p)!; }
  say(k: string, m?: Man, o?: Man, v?: number, s?: string) { this.ev.push({ k, m, o, v, s }); }
  isThree(x: number, z: number, t: number) { const h = this.hoop(t)[0], d = Math.abs(x - h); return Math.hypot(d, z) > THREE_R || (Math.abs(z) > THREE_Z && Math.sign(x) === Math.sign(h) && Math.abs(x) > HALF_L - 4.27); }
  private tip() {
    this.phase = 'tip'; this.pt = 0; this.holder = null; for (let t = 0; t < 2; t++) this.on[t].forEach((m, i) => { const s = -this.dir(t); m.end(); if (i === 4) m.put(s * 0.62, 0, m.toward(0, 0)); else { const a = (i - 1.5) * 0.8; m.put(s * (2.6 + 0.5 * Math.cos(a)), Math.sin(a) * 4.2, 0); } m.yaw = m.toward(0, 0); m.face = null; }); this.ball.set([0, 1.6, 0], [0, 0, 0]); this.pick();
  }
  /** the one you play: whoever has it, or on defence whoever you chose */
  private pick(force?: Man) { const u = this.o.user; if (u < 0) { this.me = null; return; } if (force) { this.me = force; return; } if (this.holder?.team === u) this.me = this.holder; else if (!this.me || !this.on[u].includes(this.me)) this.me = this.on[u][0]; }
  /* ================= one step ================= */
  step(dt: number, inp: Input) {
    this.t += dt; this.pt += dt; this.ev.length = 0; for (const m of this.men) { m.wx = m.wz = 0; m.face = null; m.crouch = 0.93; m.crouchW = 0.12; m.effort = 1; m.look = [this.ball.p[0], this.ball.p[1], this.ball.p[2]]; m.actT += dt; if (m.off > 0) m.off -= dt; if (m.stealCd > 0) m.stealCd -= dt; if (m.mvCd > 0) m.mvCd -= dt; if (m.landT > 0) m.landT -= dt; m.screen = false; }
    if (this.phase === 'live') this.play(dt, inp); else if (this.phase === 'tip') this.jumpBall(dt); else if (this.phase === 'inbound') this.throwIn(dt, inp); else if (this.phase === 'ft') this.freeThrows(dt, inp); else this.idle(dt);
    this.bodies(dt); this.carryBall(dt); const h = this.holder; if (h) { h.hl[0] += h.vx * dt; h.hr[0] += h.vx * dt; h.hl[2] += h.vz * dt; h.hr[2] += h.vz * dt; } this.watch(dt);
  }
  /** play has stopped: whoever has landed comes out of what he was doing */
  private settle() { for (const m of this.men) if (m.act !== 'none' && m.act !== 'free' && m.hop <= 0 && !(m.act === 'pass' && m.actT < 0.25)) m.end(); }
  private idle(dt: number) { void dt; this.settle(); for (const m of this.men) { if (m.act === 'none') { const s = this.dir(m.team), i = this.on[m.team].indexOf(m); this.go(m, -s * (3 + i * 1.1), (i - 2) * 1.7, 0.28); } } if (this.phase === 'dead' && this.pt > 1.5) this.setInbound(); if (this.phase === 'break' && this.pt > 3.5) this.nextQuarter(); }
  private nextQuarter() { this.q++; this.clock = this.q > 4 ? Math.min(this.o.quarter, 120) : this.o.quarter; this.fouls = [0, 0]; this.byQ[0].push(0); this.byQ[1].push(0); this.shotClock = 24; for (const m of this.all) m.tired *= 0.3; this.subs(); if (this.q > 4) { this.tip(); return; } this.poss = this.q === 4 ? this.arrow ^ 1 : this.arrow; const s = -this.dir(this.poss); this.inbound(this.poss, s * 0.5, HALF_W + 0.3); }
  private subs() { for (let t = 0; t < 2; t++) for (let i = 0; i < 5; i++) { const a = this.on[t][i], pool = this.all.filter((m) => m.team === t && m.p.pos === a.p.pos && m !== a), b = pool[0]; if (!b || this.holder === a) continue; const out = this.L(a).pf >= 6, rest = (this.q === 2 || this.q === 4) && this.phase === 'break' && !out && a.p !== this.roster[t][i] ? true : a.tired > 0.75 && b.tired < 0.3; if (out || rest) { b.end(); b.put(a.x, a.z, a.yaw); this.on[t][i] = b; if (this.me === a) this.me = b; this.say('sub', b, a); } } }
  /* ================= moving ================= */
  /** go to a place, slowing so as to stop there */
  go(m: Man, x: number, z: number, eff = 1, slack = 0.15) { const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz); if (d < slack) return; const v = Math.min(m.b.spd * eff, Math.sqrt(2 * 5 * Math.max(0, d - slack * 0.5)) + 0.15); m.wx = (dx / d) * v; m.wz = (dz / d) * v; }
  private bodies(dt: number) {
    const M = this.men; for (const m of M) {
      const e = m.off > 0 ? 0.25 : 1; m.grip = m.off > 0 ? 0.55 : 1; if (m.hop > 0) { if ((m.act === 'finish' || m.act === 'dunk') && m.dist(this.hoop(m.team)[0], 0) < (m.act === 'dunk' ? 0.5 : 0.95)) { const f = Math.exp(-7 * dt); m.vx *= f; m.vz *= f; } m.x += m.vx * dt; m.z += m.vz * dt; } else if (m.act === 'down') { m.vx *= 0.9; m.vz *= 0.9; } else { m.effort *= e; m.move(dt); }
      m.tired = clamp(m.tired - dt * 0.004, 0, 1);
    }
    // bodies take up room; push comes from mass and speed
    for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) {
      const a = M[i], b = M[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), foe = a.team !== b.team, R = foe ? 0.68 : 0.62; if (d >= R || d < 1e-5) continue; const nx = dx / d, nz = dz / d, wa = a.b.m * a.b.str * (a.screen ? 5 : 1), wb = b.b.m * b.b.str * (b.screen ? 5 : 1), W = wa + wb, pen = (R - d) * 0.5; a.x -= nx * pen * (wb / W); a.z -= nz * pen * (wb / W); b.x += nx * pen * (wa / W); b.z += nz * pen * (wa / W);
      const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (vn < 0) { const J = -vn * 1.05; a.vx -= nx * J * (wb / W); a.vz -= nz * J * (wb / W); b.vx += nx * J * (wa / W); b.vz += nz * J * (wa / W); if (foe) this.bump(a, b, -vn, nx, nz); }
    }
    for (const m of M) { const lim = this.inb?.m === m ? 1.2 : 0.6; m.x = clamp(m.x, -HALF_L - lim, HALF_L + lim); m.z = clamp(m.z, -HALF_W - lim, HALF_W + lim); if (Math.abs(m.x) > BOARD_X + 1.0 && Math.abs(m.z) < 0.5) m.x = Math.sign(m.x) * Math.min(Math.abs(m.x), HALF_L + 0.5); m.up = m.hop; m.animate(dt); m.hlT = m.hrT = 0; /* (hands are asked for again before the next pose) */ if (m.up > 0 && m.hop <= 0) { m.landT = 0.18; m.vx *= 0.6; m.vz *= 0.6; this.say('land', m); } }
  }
  /** contact between opponents: some of it is a foul */
  private bump(a: Man, b: Man, v: number, nx: number, nz: number) {
    if (v > 1.4) this.say('bump', a, b, v); if (this.phase !== 'live' || v < 1.6) return; const s = this.shot, sh = [a, b].find((m) => m.act === 'finish' || m.act === 'dunk' || m.act === 'shot'); if (!sh) return; const d = sh === a ? b : a; if (d.team === sh.team) return;
    // straight up in his own space is fine; moving into the shooter isn't
    const into = (sh === a ? -1 : 1) * (d.vx * nx + d.vz * nz) * -1, hit = Math.max(0, into); sh.actV = Math.max(sh.actV, v * 0.12); if (hit > 1.9 && (this.holder === sh || (s && s.by === sh && this.t - s.t < 0.35))) this.foul(d, sh, true);
  }
  foul(d: Man, on: Man, shooting: boolean) {
    if (this.phase !== 'live') return; this.L(d).pf++; this.fouls[d.team]++; this.say('foul', d, on, this.L(d).pf); const three = this.isThree(on.x, on.z, on.team);
    if (shooting) { if (this.shot && this.shot.by === on && !this.shot.made) { this.shot.foul = d; return; } if (this.holder === on && on.act !== 'none') { on.actV += 0.35; (on as Man & { fouled?: Man }).fouled = d; return; } this.line(on, three ? 3 : 2); } else if (this.fouls[d.team] > 4) this.line(on, 2); else { this.stop(); this.poss = on.team; this.shotClock = Math.max(14, this.shotClock); this.arm(on.team, on.x, Math.sign(on.z || 1) * (HALF_W + 0.3)); }
  }
  private next: { team: number; x: number; z: number } | null = null;
  private arm(team: number, x: number, z: number) { this.next = { team, x, z }; }
  private stop() { this.phase = 'dead'; this.pt = 0; this.shot = null; this.passTo = null; for (const m of this.men) if (m.act !== 'none' && m.hop <= 0) m.end(); this.holder = null; }
  /* ================= hands and the ball ================= */
  grab(m: Man, how: 'reb' | 'pass' | 'steal' | 'tip' | 'loose') {
    const was = this.poss, up = this.shot; if (up && !up.made && up !== this.counted && up.kind !== 'ft') { this.counted = up; this.miss(up); if (up.foul) { this.line(up.by, up.three ? 3 : 2); return; } } this.holder = m; this.last = m; this.passTo = null; this.land = null; m.live = false; m.picked = false; m.phase = 'ride'; if (m.act === 'contest' || m.act === 'catch') { if (m.hop <= 0) m.end(); } if (how === 'steal') { this.L(m).stl++; this.say('steal', m); this.run[m.team]++; } if (how === 'reb') { this.L(m).reb++; this.say('reb', m); } if (how === 'pass' && this.passBy) this.lastPass = { by: this.passBy, to: m, t: this.t };
    if (m.team !== was) { this.poss = m.team; this.shotClock = 24; this.crossed = false; this.brain.t = 0; this.brain.play = 0; this.lastPass = null; } else if (how === 'reb') this.shotClock = Math.max(this.shotClock, 14); this.shot = null; if (how === 'pass') this.say('catch', m); this.pick(m.team === this.o.user ? m : undefined); this.brain.hold = 0;
  }
  private carryBall(dt: number) {
    const b = this.ball, h = this.holder; if (!h) { b.step(dt); return; }
    if (h.act === 'shot' || h.act === 'finish' || h.act === 'dunk' || h.act === 'fake' || h.act === 'free') { // both hands gather, then it rides the shooting hand up
      const c = h.an.clip, go = c?.go ?? 20, f = h.an.f - (c?.a ?? 0), u = clamp(f / go, 0, 1), r = h.palm(-1), l = h.palm(1), k = h.act === 'finish' || h.act === 'dunk' ? smooth(0.55, 0.85, u) : 0.75, up = smooth(0.4, 0.95, u); const mx = lerp((r[0] + l[0]) / 2, r[0], k), my = lerp((r[1] + l[1]) / 2, r[1], k), mz = lerp((r[2] + l[2]) / 2, r[2], k), s = Math.sin(h.yaw), co = Math.cos(h.yaw); const p: V3 = [mx + s * BALL_R * lerp(0.7, 0.35, up), my + BALL_R * lerp(0.1, 0.85, up), mz + co * BALL_R * lerp(0.7, 0.35, up)]; const e = Math.min(1, dt * (h.act === 'dunk' ? 38 : 24)); b.v = [(p[0] - b.p[0]) * e / dt, (p[1] - b.p[1]) * e / dt, (p[2] - b.p[2]) * e / dt]; for (let i = 0; i < 3; i++) b.p[i] += (p[i] - b.p[i]) * e; b.w = [0, 0, 0]; b.step(0); return;
    }
    if (h.live) { const fly_ = h.phase === 'fly'; const was = b.hits.length; if (!h.dribble(b, dt)) { this.holder = null; h.live = false; this.say('loose', h); } if (fly_) b.step(dt); if (b.hits.length > was) this.say('dribble', h); return; }
    const g = this.guard(h), sd = g ? -Math.sign(Math.sin(wrap(h.toward(g.x, g.z) - h.yaw)) || 1) * 0.12 : 0, p = h.hold([0, 0, 0], sd, h.act === 'catch' ? 1.25 : 1.1), e = Math.min(1, dt * 14); for (let i = 0; i < 3; i++) b.p[i] += (p[i] - b.p[i]) * e; b.v = [h.vx, 0, h.vz]; h.cup(b);
  }
  /** nearest opponent */
  guard(m: Man): Man | null { let best: Man | null = null, bd = 99; for (const d of this.on[1 - m.team]) { const x = m.dist(d.x, d.z); if (x < bd) { bd = x; best = d; } } return best; }
  /** 0 wide open to 1 smothered: hands up between him and the ring */
  pressure(m: Man, hx: number, hz: number) { let c = 0; const y = m.toward(hx, hz); for (const d of this.on[1 - m.team]) { const r = m.dist(d.x, d.z); if (r > 2.6) continue; const front = 0.35 + 0.65 * smooth(-0.2, 0.8, Math.cos(wrap(m.toward(d.x, d.z) - y))), hand = d.act === 'contest' || d.hop > 0 ? 1 : 0.62, tall = clamp(1 + (d.stand + d.hop - m.stand - m.hop) * 0.9, 0.5, 1.35); c = Math.max(c, smooth(2.6, 0.7, r) * front * hand * tall * (0.7 + 0.45 * d.p.s.def)); } return clamp(c, 0, 1); }
  /* ================= shooting ================= */
  /** go up: which kind depends on how near, how fast and how high he can get */
  shoot(m: Man) {
    if (this.holder !== m || m.act !== 'none' || m.off > 0.25) return; const h = this.hoop(m.team), d = m.dist(h[0], h[2]), run = (m.vx * (h[0] - m.x) + m.vz * (h[2] - m.z)) / Math.max(0.1, d); m.live = false; m.mv = null; m.actV = 0; m.face = m.toward(h[0], h[2]);
    if (d < 3.7 && (run > 1.4 || d < 1.6)) { const reach = m.stand + m.leap(run) - RIM_Y, g = this.pressure(m, h[0], h[2]), slam = reach > 0.2 && m.p.s.hops > 0.52 && g < 0.6 + 0.35 * m.p.s.hops && (run > 1.2 || m.b.h > 2.04); m.begin(slam ? 'dunk' : 'finish'); const rate = d < 1.7 ? 1.55 : 1.3; m.an.play('finish', rate, 0, d < 1.7 ? 16 : 5); m.an.half = 0.1; (m as Man & { slam?: number }).slam = reach; return; }
    m.begin('shot'); m.an.play(m.id & 1 ? 'shot' : 'shot2', 1.32 + 0.12 * m.p.s.three, 0, 3); m.an.half = 0.08; this.meter = 0; this.say('gather', m);
  }
  /** how far through the shot he is: 1 is the perfect moment to let go */
  progress(m: Man) { const c = m.an.clip; return c && m.act === 'shot' ? (m.an.f - c.a) / c.go! : 0; }
  private shots(dt: number, m: Man, letGo: boolean, own: boolean) {
    const c = m.an.clip; if (!c) { if (m.act !== 'none' && m.act !== 'contest' && m.act !== 'down') m.end(); return; } const f = m.an.f - c.a, go = c.go ?? 20, h = this.hoop(m.team), d = m.dist(h[0], h[2]), has = this.holder === m; m.face = has || m.act === 'shot' ? m.toward(h[0], h[2]) : m.face;
    if (m.act === 'shot') {
      if (has) { m.wx = m.vx * 0.9; m.wz = m.vz * 0.9; if (f > go * 0.62 && m.hop <= 0 && m.landT <= 0) { m.vx *= 0.45; m.vz *= 0.45; m.jump(0.18 + 0.2 * m.p.s.hops); } const u = f / go; this.meter = u; m.look = h; const auto = !own ? u >= 1 : u >= 1.22; if (own ? (letGo && u > 0.45) || auto : auto) { if (u < 0.72) { return; } this.release(m, own ? u : 1 + this.rng.g() * 0.05 * (1.25 - m.p.s.three)); } }
      if (f > c.l - 4 && m.hop <= 0) { if (has) this.release(m, 1.3); m.end(); }
    } else if (m.act === 'finish' || m.act === 'dunk') {
      // where he means to be at the top: on his own side of the ring, never under it or behind the glass
      const sg = Math.sign(h[0]), want = m.act === 'dunk' ? 0.4 : 0.98; let ux = (m.x - h[0]) / Math.max(d, 0.05), uz = (m.z - h[2]) / Math.max(d, 0.05); if (ux * sg > -0.15) { ux = -0.15 * sg; uz = Math.sign(uz || 1); } const ul = Math.hypot(ux, uz), tx = h[0] + (ux / ul) * want, tz = h[2] + (uz / ul) * want, td = m.dist(tx, tz); if (m.hop <= 0 && has) { const sp = Math.min(4.8, td * 3.2); m.wx = ((tx - m.x) / Math.max(td, 0.1)) * sp; m.wz = ((tz - m.z) / Math.max(td, 0.1)) * sp; m.effort = 1.3; } if (has && f > go * 0.66 && m.hop <= 0 && m.landT <= 0) { const run = m.speed, H = m.leap(run) * (m.act === 'dunk' ? 1.08 : 0.88) + (m.act === 'dunk' ? Math.max(0, 0.32 - (m.stand + m.leap(run) - RIM_Y)) : 0), T = Math.sqrt((2 * H) / G); m.jump(H); const v = Math.min((td / T) * 1.5, run + 1.4, 5.4) / Math.max(td, 0.05); m.vx = (tx - m.x) * v; m.vz = (tz - m.z) * v; this.say('jump', m); }
      if (has) { m.look = h; const top = m.hop > 0 && m.hopV <= 0.7; if (m.act === 'finish' && m.hop > 0) { const r = clamp(d - 0.42, 0.55, 1.5), k = smooth(3, 0.7, m.hopV); m.handTo(-1, [lerp(m.P[42], h[0] + (ux / ul) * r, k), lerp(m.P[43], Math.min(m.stand + m.hop - 0.2, 3.0), k), lerp(m.P[44], h[2] + (uz / ul) * r, k)]); } if (m.act === 'dunk' && m.hop > 0) { const k = smooth(3.4, 0.9, m.hopV); m.handTo(-1, [lerp(m.P[42], h[0] + (ux / ul) * 0.07, k), lerp(m.P[43], Math.min(RIM_Y + 0.2, m.stand + m.hop - 0.16), k), lerp(m.P[44], h[2] + (uz / ul) * 0.07, k)]); }
        if (m.act === 'dunk' && m.hop > 0 && m.hopV < 1.2) { const b = this.ball.p, over = b[1] > RIM_Y + 0.15 && D2(b[0], b[2], h[0], h[2]) < 0.12; if (over || m.hopV < -1.3) this.slam(m, h); } else if (top && m.act === 'finish' && f > go * 0.8) this.layup(m, h); else if (f >= c.l - 4 || (m.landT > 0 && f > go)) this.layup(m, h); }
      if (!has && m.act === 'dunk' && m.hop > 0.12 && m.hopV > -3) { const a = [h[0] + (ux / ul) * 0.24, RIM_Y + 0.05, h[2] + (uz / ul) * 0.24]; m.handTo(-1, a); this.ball.shake[h[0] > 0 ? 1 : 0] = Math.max(this.ball.shake[h[0] > 0 ? 1 : 0], 0.8); }
      if (f > c.l - 4 && m.hop <= 0) m.end();
    } else if (m.act === 'fake') { if (f > go * 1.15) m.end(); } else if (m.act === 'free') { m.look = h; if (has) { this.meter = f / go; const u = f / go; if (own ? (letGo && u > 0.72) || u > 1.22 : u >= 1) this.release(m, own ? u : 1 + this.rng.g() * 0.045 * (1.3 - m.p.s.ft)); } if (f > c.l - 4) m.end(); }
    void dt;
  }
  /** let go of a jump shot: skill, timing, pressure, balance and tiredness become an error in speed and direction. After that it's physics */
  private release(m: Man, u: number) {
    const h = this.hoop(m.team), b = this.ball, free = m.act === 'free', D = m.dist(h[0], h[2]), three = !free && this.isThree(m.x, m.z, m.team), S = m.p.s, skill = free ? S.ft : D < 4.4 ? S.mid * 0.75 + S.fin * 0.25 : three ? S.three : S.mid, press = free ? 0 : this.pressure(m, h[0], h[2]), mine = m === this.me && this.o.user === m.team, off = u - 1, slack = mine ? 0.028 + 0.03 * this.o.help : 0.05, late = Math.max(0, Math.abs(off) - slack);
    const move = free ? 0 : clamp(m.speed / 5, 0, 1), hot = clamp((this.heat.get(m.p) ?? 0) * 0.04, -0.08, 0.12); let sd = 0.0262 - 0.0166 * clamp(skill + hot, 0, 1.05) + 0.021 * press * press + 0.007 * press + 0.008 * move + 0.005 * m.tired + 0.0009 * Math.max(0, D - 7.6) ** 2 + (free ? 0 : three ? -0.0012 : 0.0022); if (free) sd = 0.0262 - 0.0135 * S.ft; const green = mine && late === 0; if (green) sd *= 0.45; const from: V3 = [...b.p]; if (from[1] < 1.7) from[1] = 1.7;
    const sp = off * (mine ? 0.17 : 0.1) * (late > 0 ? 1 : 0.1) + this.rng.g() * sd, wd = this.rng.g() * sd * 0.62, a = arc(D, RIM_Y - from[1]) + this.rng.g() * 0.02, s = aim(from, h, a, 2.3) ?? { v: [0, 5, 0] as V3, w: [0, 0, 0] as V3, t: 1 }, c = Math.cos(wd), n = Math.sin(wd), k = 1 + sp;
    this.launch(m, from, [(s.v[0] * c - s.v[2] * n) * k, s.v[1] * k, (s.v[0] * n + s.v[2] * c) * k], s.w, free ? 'ft' : 'jump', press, off, green);
  }
  private launch(m: Man, p: V3, v: V3, w: V3, kind: Shot['kind'], open: number, early: number, green = false) {
    const three = kind === 'jump' && this.isThree(m.x, m.z, m.team), fd = (m as Man & { fouled?: Man | null }).fouled ?? null; (m as Man & { fouled?: Man | null }).fouled = null; this.ball.set(p, v, w); this.ball.made.length = 0; this.holder = null; m.live = false; const lp = this.lastPass; this.shot = { by: m, three, kind, t: this.t, x: m.x, z: m.z, q: green ? 1 : 0, open, early, made: false, blocked: false, foul: fd, val: kind === 'ft' ? 1 : three ? 3 : 2, touched: false, ast: lp && lp.to === m && this.t - lp.t < 4 ? lp.by : null }; this.last = m; this.say('shot', m, undefined, early, kind); if (green) this.say('green', m); const f = fly(p, v, w, 2.6, 3); this.land = f ? { x: f.x, z: f.z, t: this.t + f.t } : null;
  }
  /** off the glass or over the front of the ring, whichever is there */
  private layup(m: Man, h: V3) {
    const b = this.ball, p: V3 = [...b.p], press = this.pressure(m, h[0], h[2]), sd = 0.046 - 0.026 * m.p.s.fin + 0.05 * press * press + clamp(m.actV, 0, 0.6) * 0.05, sg = Math.sign(h[0]), away = RIM_X - Math.abs(p[0]), glass = Math.abs(p[2]) > 0.32 && away > Math.abs(p[2]) * 0.42 && Math.abs(p[2]) < 1.6; // (from along the baseline the ring hides the glass)
     let v: V3, w: V3;
    if (p[1] > RIM_Y + 0.02 && D2(p[0], p[2], h[0], h[2]) < 0.3) { v = [(h[0] - p[0]) * 2, -0.6, (h[2] - p[2]) * 2]; w = [0, 0, 0]; }
    else if (glass) { // the ring's mirror image behind the board
      const wall = sg * (BOARD_X - BALL_R), e = 0.70, mir: V3 = [wall + (wall - h[0]) / e, RIM_Y + 0.02, h[2]], D = D2(p[0], p[2], mir[0], mir[2]), s = aim(p, mir, Math.max(0.95, arc(D, RIM_Y - p[1])), 0.6); v = s?.v ?? [0, 4, 0]; w = s?.w ?? [0, 0, 0]; } else { // laid up over the front: high enough that the whole ball clears the wire on its way
      const D = D2(p[0], p[2], h[0], h[2]), top = Math.max(RIM_Y + 0.34 + 0.12 * D, p[1] + 0.12), vy = Math.sqrt(2 * G * (top - p[1])), T = vy / G + Math.sqrt((2 * (top - RIM_Y)) / G); v = [(h[0] - p[0]) / T, vy, (h[2] - p[2]) / T]; w = backspin(v[0], v[2], 0.8); }
    const k = 1 + this.rng.g() * sd, a = this.rng.g() * sd * 1.6, c = Math.cos(a), n = Math.sin(a); this.launch(m, p, [(v[0] * c - v[2] * n) * k, v[1] * k, (v[0] * n + v[2] * c) * k], w, 'layup', press, 0);
  }
  private slam(m: Man, h: V3) { const b = this.ball, press = this.pressure(m, h[0], h[2]), dx = h[0] - b.p[0], dz = h[2] - b.p[2], d = Math.hypot(dx, dz); if (d > 0.3 || b.p[1] < RIM_Y + 0.08) { this.layup(m, h); return; } const e = 0.05 + 0.3 * press * press + clamp(m.actV, 0, 0.6) * 0.5, vy = 4.6, T = (b.p[1] - RIM_Y) / vy; this.launch(m, [...b.p], [clamp(dx / T, -2.6, 2.6) + this.rng.g() * e, -vy, clamp(dz / T, -2.6, 2.6) + this.rng.g() * e], [0, 0, 0], 'dunk', press, 0); this.say('slam', m, undefined, m.speed); }
  /* ================= passing ================= */
  /** where he'll be when it gets there, thrown so that it does */
  pass(m: Man, to: Man, lob = false) {
    if (this.holder !== m || to === m || (m.act !== 'none' && m.act !== 'fake')) return; const b = this.ball, c = Math.cos(m.yaw), s = Math.sin(m.yaw); void c; void s; const p: V3 = [m.x + Math.sin(m.toward(to.x, to.z)) * 0.42, 1.35 * m.sc + m.hop, m.z + Math.cos(m.toward(to.x, to.z)) * 0.42]; let T = 0.4, x = to.x, z = to.z; const spd = lob ? 8.5 : 12.5 + 3 * m.p.s.pas; for (let i = 0; i < 4; i++) { x = clamp(to.x + to.vx * T * 0.9, -HALF_L + 0.4, HALF_L - 0.4); z = clamp(to.z + to.vz * T * 0.9, -HALF_W + 0.4, HALF_W - 0.4); T = D2(p[0], p[2], x, z) / spd + 0.02; }
    // a defender in the lane: bounce it under his hands, or go over
    let cut = 0; for (const d of this.on[1 - m.team]) { const L = D2(p[0], p[2], x, z) || 1, u = ((d.x - p[0]) * (x - p[0]) + (d.z - p[2]) * (z - p[2])) / (L * L), o = Math.abs((d.x - p[0]) * (z - p[2]) - (d.z - p[2]) * (x - p[0])) / L; if (u > 0.05 && u < 0.95 && o < 0.9) cut = Math.max(cut, 1 - o / 0.9); } const far = D2(p[0], p[2], x, z), bounce = !lob && cut > 0.35 && far < 7 && far > 2, over = lob || (cut > 0.35 && !bounce), err = (0.05 - 0.035 * m.p.s.pas) * (1 + this.pressure(m, x, z)), ey = this.rng.g() * err, sp = 1 + this.rng.g() * err; let v: V3; if (over) T = Math.max(T, 0.55 + far * 0.055); const ux = (x - p[0]) / T, uz = (z - p[2]) / T, y1 = 1.3 * to.sc;
    if (bounce) { const t1 = T * 0.62, vy = -(p[1] - BALL_R) / t1 + 0.5 * G * t1; v = [ux * 1.08, vy, uz * 1.08]; } else v = [ux, (y1 - p[1]) / T + 0.5 * G * T, uz]; const k = Math.cos(ey), n = Math.sin(ey); b.set(p, [(v[0] * k - v[2] * n) * sp, v[1], (v[0] * n + v[2] * k) * sp], backspin(ux, uz, bounce ? -1 : 1.5)); this.holder = null; m.live = false; this.passTo = to; this.passBy = m; this.passT = this.t; this.last = m; m.begin('pass'); m.yaw = wrap(m.yaw + clamp(wrap(m.toward(x, z) - m.yaw), -0.5, 0.5)); m.reach = [p[0] + ux * 0.05, p[1], p[2] + uz * 0.05]; this.say('pass', m, to); if (this.o.user === m.team) this.me = to;
  }
  /** the team-mate most nearly in the direction pushed (or the best one if none is) */
  mate(m: Man, dx: number, dz: number): Man | null { let best: Man | null = null, bs = -9; const l = Math.hypot(dx, dz); for (const t of this.on[m.team]) { if (t === m) continue; const d = m.dist(t.x, t.z), a = l > 0.2 ? ((t.x - m.x) * dx + (t.z - m.z) * dz) / (d * l) : m.facing(t.x, t.z) * 0.4, op = this.open(t), s = a * 2 + op * 0.5 - d * 0.03; if (s > bs) { bs = s; best = t; } } return best; }
  open(m: Man) { const g = this.guard(m); return g ? clamp(m.dist(g.x, g.z) / 3, 0, 1) : 1; }
  /* ================= the ball loose, in the air, stolen, blocked ================= */
  private catchBall(dt: number) {
    const b = this.ball; if (this.holder) return; const to = this.passTo, s = this.shot, fresh = this.t - (s ? s.t : this.passT);
    // blocks: a hand has to actually meet the ball on its way up
    if (s && !s.touched && fresh < 0.4 && b.v[1] > -1.5 && s.kind !== 'ft') for (const d of this.on[1 - s.by.team]) if (d.hop > 0.05 || d.act === 'contest') for (const h of [1, -1]) { const p = d.palm(h); if (Math.hypot(p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]) < BALL_R + 0.02 + 0.04 * d.p.s.blk) { const ux = Math.sin(d.yaw), uz = Math.cos(d.yaw), k = 2 + 4 * this.rng.next(); b.v = [b.v[0] * 0.15 + ux * k, 0.5 + this.rng.next() * 1.5, b.v[2] * 0.15 + uz * k + this.rng.g()]; s.touched = s.blocked = true; this.L(d).blk++; this.last = d; this.land = null; this.say('block', d, s.by); return; } }
    if (s && s.kind === 'ft') { if (!b.hits.some((x) => x.what !== 'net') && !s.touched) return; }
    if (s && !s.touched && fresh < 0.25) return; const up = s && !s.touched && b.p[1] > 2.2; if (up) return; // (nobody may touch a shot on its way)
    let best: Man | null = null, bd = 9; for (const m of this.men) {
      if (m.off > 0.2 || m.act === 'down' || m.act === 'shot' || m.act === 'finish' || m.act === 'dunk') continue; if (m === this.passBy && this.t - this.passT < 0.45 && !s) continue; const mine = m === to, high = m.stand + m.hop + 0.05, dx = b.p[0] - m.x, dz = b.p[2] - m.z, d = Math.hypot(dx, dz); if (b.p[1] > high) continue; const arm = (mine ? 0.75 : s || !to ? 0.62 : (0.24 + 0.24 * m.p.s.stl) * (this.t - this.threwIn < 1.6 ? 0.6 : 1)) * m.sc; if (d > arm) continue; const v = Math.hypot(b.v[0] - m.vx, b.v[1], b.v[2] - m.vz); if (!mine && to && m.team !== to.team && v > 9 + 7 * m.p.s.stl) { if (m.stealCd > 0) continue; m.stealCd = 0.5; if (!this.rng.chance(0.3 + 0.4 * m.p.s.stl)) { b.v[0] = b.v[0] * 0.3 + this.rng.g() * 1.6; b.v[2] = b.v[2] * 0.3 + this.rng.g() * 1.6; b.v[1] = 1 + this.rng.next(); this.passTo = null; this.last = m; this.say('tipped', m); return; } }
      const w = d - (m.box ? 0.12 : 0) - 0.12 * m.p.s.reb - m.hop * 0.3; if (w < bd) { bd = w; best = m; }
    }
    if (!best) return; const reb = !!s && !s.made && s.kind !== 'ft' ? true : !!s && s.kind === 'ft' && !s.made; const stolen = !!to && best.team !== to.team; if (stolen && this.passBy) { this.L(this.passBy).to++; } best.handTo(1, b.p); best.handTo(-1, b.p); this.grab(best, reb ? 'reb' : stolen ? 'steal' : to ? 'pass' : 'loose'); void dt;
  }
  /** go for the ball: if it's off the floor between hand and hardwood it's there to be had, otherwise it's an arm */
  steal(d: Man) {
    const h = this.holder; if (!h || d.stealCd > 0 || d.team === h.team || d.off > 0 || d.act !== 'none') return; d.stealCd = 1.1; d.stealT = 0.28; const b = this.ball, r = d.dist(b.p[0], b.p[2]); this.say('reach', d, h); if (r > 1.15 * d.sc) { d.off = 0.25; return; } const out = h.live && h.phase === 'fly', side = Math.cos(wrap(h.toward(d.x, d.z) - h.toward(b.p[0], b.p[2]))), get = (out ? 0.36 : 0.07) * (0.45 + 0.75 * d.p.s.stl) * (1.35 - 0.75 * h.p.s.hnd) * (0.7 + 0.45 * side) * (h.mv ? 1.35 : 1);
    if (this.rng.chance(get)) { const a = d.toward(b.p[0], b.p[2]) + this.rng.g() * 0.7; this.L(h).to++; this.L(d).stl++; this.holder = null; h.live = false; this.last = d; this.passTo = null; b.v = [Math.sin(a) * 2.6 + d.vx * 0.5, 1.1, Math.cos(a) * 2.6 + d.vz * 0.5]; this.shot = null; h.off = 0.45; this.say('poke', d, h); } else if (r < 0.75 && this.rng.chance(0.1 + 0.1 * (1 - d.p.s.def))) this.foul(d, h, h.act !== 'none'); else d.off = 0.32;
  }
  contest(d: Man) { if (d.act !== 'none' || d.hop > 0 || d.off > 0) return; d.begin('contest'); d.an.play('contest', 1.5, d.id & 1, 9); d.an.half = 0.07; }
  /** a dribble move: the ball really changes hands; a defender leaning the wrong way has to recover from his own momentum */
  dribbleMove(m: Man, k: Move) {
    if (this.holder !== m || m.act !== 'none' || m.mvCd > 0 || m.picked) return; if (!m.live) m.take(this.ball); m.mv = k; m.mvN = 1; m.mvCd = 0.42; if (m.phase === 'ride') { m.phT = 1; } const c = Math.cos(m.yaw), s = Math.sin(m.yaw), to = k === 'hesi' ? 0 : -m.hand, b = 1.5 + 1.7 * m.p.s.hnd; if (k === 'hesi') { m.vx *= 0.35; m.vz *= 0.35; } else { m.vx += to * c * b; m.vz -= to * s * b; } if (k === 'spin') { m.spin = 0.46; m.spinD = to > 0 ? -1 : 1; } this.say('move', m, undefined, 0, k);
    const g = this.guard(m); if (g && m.dist(g.x, g.z) < 1.9) { const lat = (g.vx * c - g.vz * s) * -to, bite = clamp(0.22 + lat * 0.22 + 0.55 * (m.p.s.hnd - g.p.s.def) + (k === 'hesi' ? 0.1 * g.speed : 0), 0.02, 0.8); if (this.rng.chance(bite)) { g.off = 0.35 + 0.55 * bite; if (bite > 0.45 && this.rng.chance(0.35)) { g.off = 1.1; this.say('ankles', m, g); } } }
  }
  /* ================= live play ================= */
  private play(dt: number, inp: Input) {
    this.clock -= dt; const h = this.holder; if (h || this.passTo) this.shotClock -= dt; else if (this.shot && !this.shot.touched) this.shotClock = Math.max(this.shotClock, 0.01);
    for (const m of this.men) { if (['shot', 'finish', 'dunk', 'fake'].includes(m.act)) this.shots(dt, m, m === this.me && !inp.shoot, m === this.me && this.o.user === m.team); else if (m.act === 'contest') { const c = m.an.clip; if (!c) m.end(); else { const f = m.an.f - c.a; if (f > 14 && m.hop <= 0 && m.landT <= 0 && f < 24) { m.vx *= 0.7; m.vz *= 0.7; m.jump(m.leap(m.speed) * 0.92); } if (m.hop > 0) { const b = this.ball.p, r = Math.hypot(b[0] - m.x, b[2] - m.z); if (r < 1.1) m.handTo(-1, [b[0], Math.min(b[1], m.stand + m.hop), b[2]]); } if (f > c.l - 6 && m.hop <= 0) m.end(); } } else if (m.act === 'pass') { if (m.reach && m.actT < 0.22) { m.handTo(1, m.reach); m.handTo(-1, m.reach); } else m.end(); } }
    if (h) this.offence(h, dt, inp); this.offBall(dt); this.defence(dt, inp); if (!h) { this.scramble(inp); this.catchBall(dt); } this.rules(dt);
  }
  /** you, or the computer, with the ball */
  private offence(h: Man, dt: number, inp: Input) {
    const mine = h === this.me; this.brain.hold += dt; if (h.act !== 'none') return; const H = this.hoop(h.team);
    if (mine) {
      const l = Math.hypot(inp.mx, inp.mz); h.face = l < 0.15 ? h.toward(H[0], H[2]) : null; if (!h.live && !h.picked && l > 0.3) h.take(this.ball); if (h.live || h.picked === false) { const v = h.b.spd * (inp.sprint ? 0.97 : 0.56) * (0.86 + 0.13 * h.p.s.hnd); if (h.live) { h.wx = inp.mx * v; h.wz = inp.mz * v; } } h.crouch = inp.sprint ? 0.9 : 0.84; for (const a of inp.act) { if (a.k === 'pass' || a.k === 'lob') { const t = a.v ? this.on[h.team].filter((x) => x !== h)[a.v - 1] : this.mate(h, inp.mx, inp.mz); if (t) { this.pass(h, t, a.k === 'lob'); return; } } else if (a.k === 'fake') { h.live = false; h.picked = true; h.begin('fake'); h.an.play('fake', 1.5, 0, 2); this.fooled(h); return; } else if (a.k === 'screen') this.callScreen(h); else if (['cross', 'legs', 'behind', 'spin', 'hesi'].includes(a.k)) this.dribbleMove(h, a.k as Move); } if (inp.shoot && !this.shotHeld) this.shoot(h); this.shotHeld = inp.shoot; return;
    }
    this.think(h, dt);
  }
  shotHeld = false;
  private fooled(h: Man) { const g = this.guard(h); if (g && g !== this.me && h.dist(g.x, g.z) < 2.2 && this.rng.chance(0.5 - 0.3 * g.p.s.def * this.o.level)) this.contest(g); }
  private callScreen(h: Man) { const B = this.brain; const big = this.on[h.team].filter((m) => m !== h).sort((a, b) => b.b.m - a.b.m)[0]; B.scr = big; B.roll = 0; }
  /** the computer's ball handler: reads the floor a few times a second */
  private think(h: Man, dt: number) {
    const B = this.brain, H = this.hoop(h.team), d = h.dist(H[0], H[2]), g = this.guard(h), gd = g ? h.dist(g.x, g.z) : 9, sgn = this.dir(h.team), lv = this.o.level, S = h.p.s; h.crouch = 0.84; B.t -= dt; const back = h.x * sgn < 0; if (!h.live && !h.picked) { if (B.hold > 0.25 || back) h.take(this.ball); }
    const open = 1 - this.pressure(h, H[0], H[2]), three = this.isThree(h.x, h.z, h.team), late = this.shotClock < 5 || this.clock < 4;
    if (B.t <= 0) {
      B.t = 0.16 + this.rng.next() * 0.14 + 0.12 * (1 - lv); const val = three ? 3 * (0.12 + 0.40 * S.three) : d < 1.8 ? 2 * (0.4 + 0.3 * S.fin) : d < 4 ? 2 * (0.24 + 0.3 * S.mid) : 2 * (0.14 + 0.36 * S.mid), worth = (d > 8.6 ? 0.1 : val) * (0.4 + 0.75 * open), bar = lerp(1.3, 0.62, smooth(15, 3, this.shotClock)) + (this.shotClock > 17 ? 0.12 : 0) + (B.hold < 0.5 ? -0.06 : 0);
      if (!back && (worth > bar || (late && d < 10)) && B.hold > 0.15 && h.off <= 0) { this.shoot(h); return; }
      // somebody better placed
      let best: Man | null = null, bv = worth * 0.9 + 0.12; for (const m of this.on[h.team]) { if (m === h || m.x * sgn < -0.5 || (back && (m.x - h.x) * sgn < 5)) continue; const md = m.dist(H[0], H[2]), o = this.open(m), t3 = this.isThree(m.x, m.z, m.team), mv = (t3 ? 3 * (0.12 + 0.4 * m.p.s.three) : md < 2.6 ? 2 * (0.36 + 0.34 * m.p.s.fin) : 2 * (0.14 + 0.36 * m.p.s.mid)) * (0.35 + 0.75 * o) * (md > 8.6 ? 0.55 : 1) * this.lane(h, m) + this.rng.g() * 0.05; if (mv > bv) { bv = mv; best = m; } }
      if (best && B.hold > (back ? 0.7 : 0.45) && this.rng.chance(0.55 + 0.35 * S.pas)) { this.pass(h, best); return; } if (back && B.hold > 5.5) { const a = this.on[h.team].find((m) => m !== h && m.x * sgn > h.x * sgn && this.lane(h, m) > 0.8); if (a) { this.pass(h, a); return; } }
      if (!B.drive && !back && B.hold > 0.7 && this.rng.chance((gd < 1.6 ? 0.1 + 0.12 * S.hnd : 0.3) * (this.shotClock > 16 ? 0.4 : 1))) { B.drive = 1; B.side = this.rng.chance(0.5) ? 1 : -1; if (gd < 2 && this.rng.chance(0.4 + 0.5 * S.hnd)) this.dribbleMove(h, this.rng.pick(['cross', 'legs', 'behind', 'spin', 'hesi'] as Move[])); } if (!B.scr && !back && !B.drive && this.shotClock > 7 && this.rng.chance(0.09)) this.callScreen(h); if (B.drive && (d < 1.4 || this.rng.chance(0.06))) B.drive = 0;
    }
    if (h.picked) return; if (back) { this.go(h, sgn * 5.6, h.z * 0.7, this.shotClock > 20 ? 0.86 : 0.75); return; }
    if (B.drive || late) { let tx = H[0] - sgn * 0.5, tz = 0; if (g && gd < 1.7) { const a = h.toward(H[0], H[2]) + B.side * 0.75 * smooth(1.7, 0.6, gd); tx = h.x + Math.sin(a) * 3; tz = h.z + Math.cos(a) * 3; } this.go(h, clamp(tx, -HALF_L + 0.6, HALF_L - 0.6), clamp(tz, -6.9, 6.9), 0.95); if (d < 2.9 && h.speed > 1.8 && open > 0.25) this.shoot(h); return; }
    if (B.scr && B.scr.dist(h.x, h.z) < 1.3) { B.drive = 1; const side = Math.sign((B.scr.z - h.z) * sgn || 1); B.side = side; } const s = SPOTS[0], w = Math.sin(this.t * 0.9 + h.id) * 1.1; this.go(h, sgn * (s[0] + 0.3 * Math.sin(this.t * 0.6)), w, 0.42, 0.3); h.face = h.toward(H[0], H[2]);
  }
  /** how clear the way between two of them is, 0 to 1 */
  private lane(a: Man, b: Man) { let c = 1; const L = a.dist(b.x, b.z) || 1; for (const d of this.on[1 - a.team]) { const u = ((d.x - a.x) * (b.x - a.x) + (d.z - a.z) * (b.z - a.z)) / (L * L); if (u < 0.05 || u > 1.02) continue; const o = Math.abs((d.x - a.x) * (b.z - a.z) - (d.z - a.z) * (b.x - a.x)) / L; c = Math.min(c, clamp((o - 0.25) / 1.0, 0, 1)); } return c * (L > 12 ? 0.4 : 1); }
  /** the four without it: hold the spacing, screen and roll, cut behind a sleeping defender, crash or get back */
  private offBall(dt: number) {
    const t = this.poss, sgn = this.dir(t), H = this.hoop(t), h = this.holder, B = this.brain; if (this.shot || (!h && !this.passTo)) return; const men = this.on[t].filter((m) => m !== h && m !== this.passTo && m.act === 'none'); let k = 0; const used = h ? this.near(h, sgn) : -1; const order = [0, 1, 2, 3, 4].filter((i) => i !== used);
    for (const m of men) {
      if (m === this.me) { k++; continue; } const i = order[k++ % order.length], s = SPOTS[i], x = sgn * s[0], z = s[1] * (this.q & 1 ? 1 : -1);
      if (m === B.scr && h) { if (!B.roll) { const g = this.guard(h); if (!g) { B.scr = null; continue; } const c = m.dist(g.x, g.z); const sd = Math.sign(m.z - g.z || 1); this.go(m, g.x, g.z + sd * 0.62, 0.9, 0.1); if (c < 0.95) { m.screen = true; m.wx = m.wz = 0; m.face = m.toward(h.x, h.z); B.roll = 0.001; } if (h.act !== 'none') B.scr = null; } else { B.roll += dt; if (B.roll < 0.75) { m.screen = true; m.wx = m.wz = 0; m.face = m.toward(h.x, h.z); } else { const pop = m.p.s.three > 0.62; this.go(m, pop ? sgn * 6.4 : H[0] - sgn * 0.8, pop ? Math.sign(m.z || 1) * 3.6 : 0.4 * Math.sign(m.z || 1), 0.95); if (B.roll > 3.2) B.scr = null; } } continue; }
      const C = m as Man & { cut?: number }, g = this.guard(m); if (C.cut && C.cut > 0) { C.cut -= dt; this.go(m, H[0] - sgn * 0.7, 0.5 * Math.sign(z || 1), 0.97); continue; } if (h && h.x * sgn > 0 && g && m.dist(H[0], H[2]) + 0.5 < g.dist(H[0], H[2]) + 1 && this.rng.chance(dt * 0.12)) C.cut = 1.6; const trans = h ? h.x * sgn < 0 : false; this.go(m, x + Math.sin(this.t * 0.5 + m.id * 2) * 0.35, z + Math.cos(this.t * 0.43 + m.id) * 0.3, trans ? 0.88 : 0.62, 0.3); if (h && m.speed < 1.5) m.face = m.toward(h.x, h.z);
    }
  }
  private near(h: Man, sgn: number) { let b = 0, bd = 99; SPOTS.forEach((s, i) => { const d = D2(h.x, h.z, sgn * s[0], s[1] * (this.q & 1 ? 1 : -1)); if (d < bd) { bd = d; b = i; } }); return b; }
  /** man to man with help: stay between your man and the ring, sag off when he's far from the ball, step in front of a drive */
  private defence(dt: number, inp: Input) {
    const t = 1 - this.poss, D = this.on[t], O = this.on[1 - t], H = this.hoop(1 - t), h = this.holder, lv = this.o.level; if (this.shot && !this.holder) return; let helper: Man | null = null; if (h && h.act !== 'shot') { const hg = D[O.indexOf(h)], hd = h.dist(H[0], H[2]); if (hg && hd < 6.5 && hg.dist(H[0], H[2]) > hd - 0.1) { let bd = 9; for (const d of D) if (d !== hg && d !== this.me) { const x = d.dist((h.x + H[0]) / 2, (h.z + H[2]) / 2); if (x < bd) { bd = x; helper = d; } } } }
    D.forEach((d, i) => {
      const m = O[i]; if (d.act !== 'none') return;
      if (d === this.me) { const v = d.b.spd * (inp.sprint ? 0.97 : 0.6), low = !inp.sprint; d.wx = inp.mx * v; d.wz = inp.mz * v; if (h && low) { d.face = d.toward(h.x, h.z); d.crouch = 0.76; d.crouchW = 0.7; this.handsUp(d, h); } for (const a of inp.act) { if (a.k === 'steal') this.steal(d); else if (a.k === 'jump') this.contest(d); else if (a.k === 'switch') this.switch_(); } if (inp.shoot && !this.shotHeld) this.contest(d); this.shotHeld = inp.shoot; return; }
      const react = 0.13 + 0.13 * (1 - lv), px = m.x + m.vx * (0.3 - react), pz = m.z + m.vz * (0.3 - react), md = m.dist(H[0], H[2]), on = m === h, bd = h ? m.dist(h.x, h.z) : 5; let gap = on ? clamp(0.95 + 0.5 * (1 - m.p.s.three) + (md > 9.5 ? 1.7 : 0), 0.8, 3.2) : clamp(1.0 + bd * 0.2 * (1.2 - m.p.s.three * 0.6), 1, 3.4); if (d === helper && h) { const a = 0.4; this.go(d, lerp(h.x, H[0], a), lerp(h.z, H[2], a), 1, 0.1); d.face = d.toward(h.x, h.z); this.handsUp(d, h); if (h.act !== 'none' && d.dist(h.x, h.z) < 1.5) this.tryBlock(d, h, dt); return; }
      if (on && m.x * this.dir(1 - t) < -1) gap = Math.max(gap, Math.min(7, -m.x * this.dir(1 - t) * 0.6 + 2)); gap = Math.min(gap, md * 0.6); const ux = (H[0] - px) / Math.max(0.1, md), uz = (H[2] - pz) / Math.max(0.1, md); let x = px + ux * gap, z = pz + uz * gap; if (!on && h) { x = lerp(x, h.x, 0.07); z = lerp(z, h.z, 0.1); } const far = d.dist(x, z), back = d.dist(H[0], H[2]) > md + 0.3; this.go(d, x, z, back || far > 2.2 ? 1 : 0.8, 0.12); if (h && far < 2.6) { d.face = d.toward(m.x, m.z); d.crouch = on ? 0.76 : 0.84; d.crouchW = on ? 0.7 : 0.35; if (on) this.handsUp(d, m); }
      if (on && d.dist(m.x, m.z) < 2.4) { if (m.act === 'shot' || m.act === 'finish' || m.act === 'dunk') this.tryBlock(d, m, dt); else if (m.live && this.rng.chance(dt * (0.03 + 0.11 * d.p.s.stl * lv))) this.steal(d); }
    });
  }
  private tryBlock(d: Man, h: Man, dt: number) { const c = h.an.clip; if (!c) return; const u = (h.an.f - c.a) / (c.go ?? 20); if (u > 0.36 && u < 1 && this.rng.chance(dt * (0.8 + 2.6 * this.o.level) * (0.25 + 0.75 * Math.max(d.p.s.blk, d.p.s.def)))) this.contest(d); }
  /** a hand in the lane and one at the ball */
  private handsUp(d: Man, h: Man) { const r = d.dist(h.x, h.z); if (r > 2.3) return; const b = this.ball.p, s = Math.sin(d.yaw), c = Math.cos(d.yaw), k = d.sc; if (d.stealT > 0) { d.stealT -= 1 / 60; const n = c * (b[0] - d.x) - s * (b[2] - d.z) > 0 ? 1 : -1; d.handTo(n, [b[0], b[1], b[2]]); return; } const w = 0.62; d.handTo(1, [d.x + (c * w + s * 0.35) * k, 1.12 * k, d.z + (-s * w + c * 0.35) * k]); d.handTo(-1, [d.x + (-c * 0.4 + s * 0.52) * k, (h.act === 'shot' ? 2.05 : 1.42) * k, d.z + (s * 0.4 + c * 0.52) * k]); }
  private switch_() { const u = this.o.user, b = this.holder ?? { x: this.ball.p[0], z: this.ball.p[2] }; const l = this.on[u].slice().sort((p, q) => p.dist(b.x, b.z) - q.dist(b.x, b.z)); this.me = l[0] === this.me ? l[1] : l[0]; this.say('switch', this.me); }
  /** a shot is up or the ball is loose: box out, chase it, go up for it */
  private scramble(inp: Input) {
    const b = this.ball, s = this.shot; let x = b.p[0], z = b.p[2], T = 0; if (this.passTo && !s) { const m = this.passTo; if (m.act === 'none') { const f = fly(b.p, b.v, b.w, 1.2, 1.5); if (f && m !== this.me) this.go(m, f.x, f.z, 0.9, 0.05); else if (m === this.me) { if (f) this.go(m, f.x, f.z, 0.9, 0.05); } m.face = m.toward(b.p[0], b.p[2]); if (m.dist(b.p[0], b.p[2]) < 2.4) { m.handTo(1, b.p); m.handTo(-1, b.p); } if (this.t - this.passT > 1.6) this.passTo = null; } return; }
    const f = fly(b.p, b.v, b.w, 2.35, 2.5), H = s ? this.hoop(s.by.team) : null; if (f) { x = f.x; z = f.z; T = f.t; } else { x += b.v[0] * 0.3; z += b.v[2] * 0.3; } const hit = b.hits.length > 0 || (s?.touched ?? false), before = s && !s.touched && !this.rimmed; if (before && H) { const a = Math.atan2(H[0] - s.x, H[2] - s.z), r = 1.2 + 0.16 * D2(s.x, s.z, H[0], H[2]); x = H[0] + Math.sin(a) * r * -0.3; z = H[2] + Math.cos(a) * r * 0.9; } void hit;
    const all = this.men.slice().sort((p, q) => p.dist(x, z) - q.dist(x, z)); for (const m of all) {
      if (m === this.me) { if (m.act === 'none') { const v = m.b.spd * (inp.sprint ? 0.97 : 0.7); m.wx = inp.mx * v; m.wz = inp.mz * v; for (const a of inp.act) if (a.k === 'jump' || a.k === 'steal') this.contest(m); else if (a.k === 'switch' && this.o.user !== this.poss) this.switch_(); if (inp.shoot && !this.shotHeld) this.contest(m); this.shotHeld = inp.shoot; m.face = m.toward(b.p[0], b.p[2]); if (m.dist(b.p[0], b.p[2]) < 1.1) { m.handTo(1, b.p); m.handTo(-1, b.p); } } continue; }
      if (m.act !== 'none') continue; const i = all.filter((q) => q.team === m.team).indexOf(m), sgn = this.dir(1 - m.team), reb = m.p.s.reb; if (s && m.team === s.by.team && i > 1) { this.go(m, -this.dir(m.team) * -2.5, m.z * 0.6, 0.7); continue; } void sgn;
      if (i < (s ? 3 : 2)) { const o = before && H ? this.guard(m) : null; m.box = o && m.dist(o.x, o.z) < 1.3 && m.team !== s!.by.team ? o : null; const off = i * 0.55 * (m.id & 1 ? 1 : -1); this.go(m, x + (before ? off : i * 0.25), z + off * 0.6, 0.75 + 0.25 * reb, 0.08); m.face = m.toward(b.p[0], b.p[2]); if (!before && f && b.p[1] > 2.4 && T < 0.36 && T > 0.1 && m.dist(x, z) < 1.0 && this.rng.chance(0.12 + 0.25 * reb)) this.contest(m); if (m.dist(b.p[0], b.p[2]) < 1.2 && b.p[1] < m.stand + 0.3) { m.handTo(1, b.p); m.handTo(-1, b.p); } } else this.go(m, H ? H[0] * 0.55 : m.x, m.z * 0.8, 0.5);
    }
  }
  private rimmed = false; private threwIn = -9;
  /* ================= the rules ================= */
  private watch(dt: number) {
    const b = this.ball, s = this.shot; void dt; for (const h of b.hits) { this.say('hit', undefined, undefined, h.v, h.what); if (s && (h.what === 'rim' || h.what === 'glass')) this.rimmed = true; if (s && h.what === 'floor') s.touched = true; if (s && h.what === 'rim') { this.shotClock = Math.max(this.shotClock, 14); const f = fly(b.p, b.v, b.w, 2.35, 2.5); this.land = f ? { x: f.x, z: f.z, t: this.t + f.t } : this.land; if (b.v[1] > 0.2 || b.p[1] < RIM_Y) s.touched = s.touched || b.p[1] < RIM_Y - 0.1; } } b.hits.length = 0; if (!s) this.rimmed = false;
    if (b.made.length) { const k = b.made[0]; b.made.length = 0; const team = this.dir(0) > 0 === (k === 1) ? 0 : 1; if (s && !s.made && !s.blocked && s.by.team === team) this.scored(s); }
  }
  private scored(s: Shot) {
    s.made = true; const m = s.by, l = this.L(m), v = s.val; this.score[m.team] += v; this.byQ[m.team][this.q - 1] += v; l.pts += v; this.heat.set(m.p, clamp((this.heat.get(m.p) ?? 0) + 1, -2, 4)); this.run[m.team] += v; this.run[1 - m.team] = 0; if (s.kind === 'ft') { l.ftm++; l.fta++; this.say('made', m, undefined, 1, 'ft'); return; } l.fgm++; l.fga++; if (s.three) { l.tpm++; l.tpa++; } if (s.ast) { this.L(s.ast).ast++; } this.say('made', m, s.ast ?? undefined, v, s.kind); this.shot = null; if (s.foul) { this.say('and1', m); this.line(m, 1); return; } this.stopFor(1 - m.team);
  }
  private miss(s: Shot) { if (s.made) return; const l = this.L(s.by); s.made = false; if (s.kind === 'ft') { l.fta++; return; } if (!s.foul) { l.fga++; if (s.three) l.tpa++; } this.heat.set(s.by.p, clamp((this.heat.get(s.by.p) ?? 0) - 0.7, -2, 4)); this.say('miss', s.by, undefined, s.early); }
  /** after a basket the other side takes it out from behind that baseline, and the game runs on */
  private stopFor(team: number) { const x = -this.dir(team) * (HALF_L + 0.45); this.poss = team; this.shotClock = 24; this.crossed = false; this.inbound(team, x, 1.6 * (this.rng.chance(0.5) ? 1 : -1), true); }
  private counted: Shot | null = null;
  private rules(dt: number) {
    void dt; const b = this.ball, s = this.shot, h = this.holder; if (s && s !== this.counted && !s.made && (s.touched || this.t - s.t > 3.2) && s.kind !== 'ft') { this.counted = s; this.miss(s); if (s.foul) { this.line(s.by, s.three ? 3 : 2); return; } }
    if (this.phase !== 'live') return; const ox = Math.abs(b.p[0]) > HALF_L + 0.02, oz = Math.abs(b.p[2]) > HALF_W + 0.02, down = b.p[1] < 0.25; if ((!h && (ox || oz) && (down || Math.abs(b.p[0]) > HALF_L + 1.2 || Math.abs(b.p[2]) > HALF_W + 1.2)) || (h && h.hop <= 0 && (Math.abs(h.x) > HALF_L + 0.1 || Math.abs(h.z) > HALF_W + 0.1))) { const t = this.last ? 1 - this.last.team : this.poss; if (s && s !== this.counted) { this.counted = s; this.miss(s); } if (h) this.L(h).to++; this.turnover('out', t); return; }
    if (h) { const sgn = this.dir(h.team); if (h.x * sgn > 0.3) this.crossed = true; else if (this.crossed && h.x * sgn < -0.1) { this.L(h).to++; this.turnover('backcourt', 1 - h.team); return; } if (!this.crossed && this.shotClock < 16) { this.L(h).to++; this.turnover('eight', 1 - h.team); return; } }
    if (this.shotClock <= 0 && !s) { this.shotClock = 0; this.turnover('shotclock', 1 - this.poss); return; } if (this.clock <= 0) { this.clock = 0; if (s && !s.made && !s.touched && this.t - s.t < 3) return; if (this.lastQ !== this.q) { this.lastQ = this.q; this.say('horn'); this.endQ(); } }
  }
  private lastQ = 0;
  private endQ() { this.stop(); if (this.q >= 4 && this.score[0] !== this.score[1]) { this.phase = 'over'; this.say('final'); } else { this.phase = 'break'; this.say('break', undefined, undefined, this.q); } }
  private turnover(why: string, to: number) { this.say('turnover', this.last ?? undefined, undefined, 0, why); const x = clamp(this.ball.p[0], -HALF_L + 1, HALF_L - 1), z = Math.sign(this.ball.p[2] || 1) * (HALF_W + 0.3), end = Math.abs(this.ball.p[0]) > HALF_L; this.poss = to; if (why !== 'out' || this.shotClock < 14) this.shotClock = 24; this.crossed = false; this.stop(); this.arm(to, end ? Math.sign(this.ball.p[0]) * (HALF_L + 0.45) : x, end ? clamp(this.ball.p[2], -6, 6) : z); }
  private setInbound() { const n = this.next; if (n) this.inbound(n.team, n.x, n.z); }
  private inbound(team: number, x: number, z: number, quick = false) { this.phase = 'inbound'; this.pt = quick ? 0.3 : 0; this.shot = null; this.passTo = null; this.holder = null; const end = Math.abs(x) > HALF_L, c = this.on[team].slice().sort((a, b) => (end ? b.b.m - a.b.m : a.dist(x, z) - b.dist(x, z))); this.inb = { x, z, m: c[0], team }; this.poss = team; if (this.o.user >= 0) this.pick(this.o.user === team ? this.on[team].find((m) => m !== c[0])! : this.on[this.o.user][0]); if (!quick) this.subs(); }
  private throwIn(dt: number, inp: Input) {
    this.settle(); const I = this.inb!, m = I.m, b = this.ball, sgn = this.dir(I.team); if (!this.on[I.team].includes(m)) { I.m = this.on[I.team].find((q) => q !== this.me)!; return; } for (const q of this.men) { if (q === m || q.act !== 'none') continue; const own = q.team === I.team, i = this.on[q.team].indexOf(q); if (q === this.me) { const v = q.b.spd * (inp.sprint ? 0.95 : 0.6); q.wx = inp.mx * v; q.wz = inp.mz * v; continue; } if (own) { const g = i === (m === this.on[I.team][0] ? 1 : 0); if (g) this.go(q, I.x - Math.sign(I.x || 1) * (Math.abs(I.x) > HALF_L ? 3.6 : 0) + (Math.abs(I.x) > HALF_L ? 0 : sgn * -1), I.z * (Math.abs(I.x) > HALF_L ? 0.5 : 0.45), 0.8); else this.go(q, sgn * (SPOTS[i][0] - 3), SPOTS[i][1] * 0.8, 0.7); } else if (Math.abs(I.x) > HALF_L && I.x * sgn < 0) { /* (they run back; nobody hangs about under the ring) */ const o = this.on[I.team][i]; this.go(q, sgn * (i === 0 ? 0.8 : 2.5 + i * 1.5), clamp(o.z * 0.6, -4.5, 4.5), 0.85); } else { const o = this.on[I.team][i], H = this.hoop(I.team), l = o.dist(H[0], H[2]); this.go(q, o.x + ((H[0] - o.x) / l) * Math.min(3, l * 0.4), o.z + ((H[2] - o.z) / l) * 2, 0.75); } }
    const near = m.dist(I.x, I.z) < 0.5; this.go(m, I.x, I.z, 0.85, 0.2); if (!near && this.pt < 4.5) { const f = Math.min(1, dt * 3); if (this.pt > 0.7) { b.p[0] += (m.x - b.p[0]) * f; b.p[2] += (m.z - b.p[2]) * f; b.p[1] += (1 - b.p[1]) * f; b.v = [0, 0, 0]; } return; }
    const k = Math.min(1, dt * 12), p = m.hold([0, 0, 0], 0, 1.35); for (let i = 0; i < 3; i++) b.p[i] += (p[i] - b.p[i]) * k; b.v = [0, 0, 0]; m.cup(b); m.face = m.toward(I.x * 0.6, 0); this.last = m; const mine = I.team === this.o.user, ask = inp.act.find((a) => a.k === 'pass'); if (this.pt > 1.1 && (!mine || ask || this.pt > 4.8)) { const worth = (q: Man) => m.dist(q.x, q.z) - this.open(q) * 3 - this.lane(m, q) * 7, c = this.on[I.team].filter((q) => q !== m).sort((a, c2) => worth(a) - worth(c2)); if (this.lane(m, c[0]) < 0.45 && this.pt < 3.6 && !ask) return; const to = mine && ask && this.me && this.me !== m ? this.me : c[0]; this.holder = m; this.phase = 'live'; this.next = null; this.inb = null; this.threwIn = this.t; m.act = 'none'; this.brain.t = 0; this.brain.drive = 0; this.brain.scr = null; this.crossed = to.x * sgn > 0.3; this.pass(m, to); }
  }
  private jumpBall(dt: number) {
    const b = this.ball, a = this.on[0][4], c = this.on[1][4]; for (const m of this.men) m.face = m.toward(0, 0); if (this.pt < 1.2) { b.set([0, 1.7, 0], [0, 0, 0]); return; } if (b.v[1] === 0 && b.p[1] < 1.8) b.v = [0, 6.3, 0]; if (b.v[1] < 1.6 && a.act === 'none' && a.hop <= 0 && !this.shotHeld) { this.contest(a); this.contest(c); this.shotHeld = true; } for (const m of [a, c]) { if (m.act === 'contest' && m.an.clip && m.an.f - m.an.clip.a > 13 && m.hop <= 0 && m.landT <= 0) m.jump(m.leap(0)); }
    if (b.v[1] < -1 && b.p[1] < 3.1) { const w = a.stand + a.hop + this.rng.g() * 0.12 > c.stand + c.hop ? 0 : 1, to = this.on[w][0]; this.arrow = 1 - w; this.poss = w; this.phase = 'live'; this.shotHeld = false; this.shot = null; const T = 0.7; b.v = [(to.x - b.p[0]) / T, 0.5, (to.z - b.p[2]) / T]; this.passTo = to; this.passBy = this.on[w][4]; this.passT = this.t; this.last = this.on[w][4]; this.crossed = false; this.pick(this.o.user >= 0 ? this.on[this.o.user][0] : undefined); this.say('tipoff', this.on[w][4]); } void dt;
  }
  /* ---------- free throws ---------- */
  private line(m: Man, n: number) { this.stop(); this.phase = 'ft'; this.ft = { m, left: n, n, st: 0 }; this.poss = m.team; this.next = null; this.say('line', m, undefined, n); if (m.team === this.o.user) this.me = m; }
  private freeThrows(dt: number, inp: Input) {
    this.settle(); const F = this.ft!, m = F.m, H = this.hoop(m.team), sg = Math.sign(H[0]), x = H[0] - sg * FT_D, b = this.ball; let i = 0; const mine = m.team === this.o.user && m === this.me; for (const q of this.men) { if (q === m || q.act !== 'none') continue; const j = i++, s = j & 1 ? 1 : -1; if (F.st < 3) { if (j < 5) this.go(q, H[0] - sg * (0.6 + 0.9 * (j >> 1)), s * 2.65, 0.6); else this.go(q, x - sg * (4 + (j - 5) * 0.8), (j - 7) * 1.6, 0.5); if (q.speed < 0.8) q.face = q.toward(H[0], 0); } }
    if (F.st === 0) { if (m.act === 'none') this.go(m, x, 0, 0.5, 0.06); const f = Math.min(1, dt * 4); b.v = [0, 0, 0]; const p = m.hold([0, 0, 0], 0, 1.1); for (let k = 0; k < 3; k++) b.p[k] += (p[k] - b.p[k]) * f; if (D2(b.p[0], b.p[2], m.x, m.z) < 0.6 && m.act === 'none') m.cup(b); if ((m.dist(x, 0) < 0.2 && this.pt > 1.8) || this.pt > 6) { m.put(x, 0, m.toward(H[0], 0)); F.st = 1; this.pt = 0; this.holder = m; m.live = false; } }
    else if (F.st === 1) { m.face = m.toward(H[0], 0); if (mine ? inp.shoot && this.pt > 0.3 : this.pt > 1.1) { m.begin('free'); m.an.play('shot', mine ? 1.0 : 1.2, 0, 3); F.st = 2; this.pt = 0; } }
    else if (F.st === 2) { this.shots(dt, m, mine && !inp.shoot, mine); if (!this.holder) { F.st = 3; this.pt = 0; F.left--; } }
    else { const s = this.shot; if (m.act === 'free') this.shots(dt, m, false, mine); const hitF = b.p[1] < 1.9 || this.rimmed && b.p[1] < 2.7; if (F.left > 0 ? this.pt > 1.9 : s && (s.made ? this.pt > 1.5 : hitF)) { if (s && !s.made) { this.miss(s); this.say('missft', m); } if (m.act !== 'none') m.end(); if (F.left > 0) { this.shot = null; F.st = 0; this.pt = 0.9; this.rimmed = false; } else { this.ft = null; const ok = s?.made; if (ok) { this.shot = null; this.phase = 'live'; this.stopFor(1 - m.team); } else { this.phase = 'live'; if (s) { s.touched = true; s.kind = 'jump'; this.counted = s; } this.rimmed = true; } } } }
  }
}
void Body;
