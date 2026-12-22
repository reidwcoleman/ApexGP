// Muddy Sunday: one match. Rules, bodies, the ball and everyone's thinking; no DOM, so tools/muddy/sim.mjs can
// play hundreds of games under node. Side 0 always attacks +x, side 1 attacks -x. Yards: x 0–120 (end zones
// 0–10 and 110–120), y 0–53.3.
import { type Player, type Club } from './data.ts';
import { Weather, type Front } from './weather.ts';
import { ROUTES, FORMS, PLAYS, RUNS, CALLS, type Play, type Call, type Job } from './playbook.ts';

export type Side = 0 | 1;
export const W = 53.3, MID = 26.65;
export type Sky = 'clear' | 'rain' | 'snow' | 'fog';
export type Phase = 'huddle' | 'set' | 'live' | 'kick' | 'dead' | 'pat' | 'half' | 'final';
export type Unit = 'scrimmage' | 'kickoff' | 'punt' | 'fg' | 'xp';
type St = 'up' | 'stun' | 'dive' | 'down' | 'spin' | 'juke' | 'cheer';

export interface Body {
  key: number; side: Side; who: Player; role: string; x: number; y: number; vx: number; vy: number; face: 1 | -1;
  st: St; t: number; hx: number; hy: number; top: number; mud: number; step: number;
  // offence
  elig: number; wp: number; route: [number, number][]; stopRt: boolean;
  // defence
  job: Job | null; read: number; lagx: number; lagy: number; immune: number; tryT: number; jump: number; /** stiff arm out, seconds left */ arm: number;
  eng: Body | null; engT: number; tried: boolean;
  /** seconds in the present state, for the drawing */
  age: number; was: St;
}
export interface Ball { x: number; y: number; z: number; mode: 'held' | 'air' | 'loose' | 'dead'; x0: number; y0: number; tx: number; ty: number; z0: number; u: number; T: number; apex: number; vx: number; vy: number; vz: number; kick: boolean; zip: boolean }
/** juke: -1 cut up the screen, 1 cut down it. lay: throw yourself forward */
export interface Ctl { mx: number; my: number; act: boolean; swap: boolean; juke?: -1 | 0 | 1; lay?: boolean; /** a stiff arm */ arm?: boolean }
export interface Team { club: Club; squad: Player[]; kitAway?: boolean }
export interface Stat { yds: number; pass: number; rush: number; first: number; tos: number; sacks: number; plays: number; comp: number; att: number }
export interface Ev { t: string; side?: Side; x?: number; y?: number; text?: string; sub?: string; who?: Player; n?: number; good?: boolean }
export interface Opts { quarter: number; sky: Sky; user: Side | -1; hard: number; drain?: number; mustWin?: boolean; /** weather that changes; without it the sky stays as it is */ fronts?: Front[] }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hyp = Math.hypot;
const rnd = Math.random;
const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.87;
const last = (p: Player) => p.last;
const blankStat = (): Stat => ({ yds: 0, pass: 0, rush: 0, first: 0, tos: 0, sacks: 0, plays: 0, comp: 0, att: 0 });

export class Match {
  teams: [Team, Team];
  o: Opts;
  score: [number, number] = [0, 0];
  line: [number[], number[]] = [[0, 0, 0, 0], [0, 0, 0, 0]];
  stats: [Stat, Stat] = [blankStat(), blankStat()];
  timeouts: [number, number] = [3, 3];
  q = 1; clock: number; running = false; ran = 0;
  poss: Side = 0; los = 35; first = 45; down = 1; spotY = MID;
  phase: Phase = 'dead'; phaseT = 0; unit: Unit = 'kickoff';
  bodies: Body[] = [];
  ball: Ball = { x: 35, y: MID, z: 0, mode: 'dead', x0: 0, y0: 0, tx: 0, ty: 0, z0: 0, u: 0, T: 1, apex: 0, vx: 0, vy: 0, vz: 0, kick: false, zip: false };
  carrier: Body | null = null;
  /** the one the player is moving */
  me: Body | null = null;
  play: Play = PLAYS[0]; call: Call = CALLS[0];
  /** the player's side has picked for this down */
  ready = false;
  runner = false; handed = false; thrown = false; liveT = 0; scrimmage = true;
  passer: Body | null = null; target: Body | null = null; snapX = 0;
  gas = 1; aiming: { x: number; y: number } | null = null;
  /** the receiver the aim is on, if any; who just scored; time since the ball left the passer's hand */
  aimHot = -1; scorer: Body | null = null; sinceThrow = 9;
  kick = { type: 'kickoff' as Unit, by: 0 as Side, step: 0, t: 0, aim: 0, pow: 0, wind: 0, onside: false };
  result = ''; evs: Ev[] = [];
  mudmap = new Float32Array(120 * 27);
  wx: Weather;
  /** the crowd behind the player's side: full, and for a few plays everyone runs a step quicker */
  heat = 0; fire = 0;
  private after: (() => void) | null = null;
  private ownEz = false; private aiT = 0; private aiH = 0; private keyN = 1; private benched = new Map<number, [number, number, number]>();
  private secondKick: Side; private catchDive = false; private fair = false; private losY = MID; private aiSnap = 1; private twoPt = false; private overtime = false;
  offer: Play[] = [];
  private fourth: 'go' | 'fg' | 'punt' = 'go';
  get goingForTwo() { return this.twoPt; }

  constructor(home: Team, away: Team, o: Opts) {
    this.teams = [home, away];
    this.o = o; this.wx = new Weather(o.fronts ?? [{ at: 0, to: o.sky, wind: Math.round(gauss() * (o.sky === 'clear' ? 5 : 9)) }]);
    this.clock = o.quarter;
    const by: Side = rnd() < 0.5 ? 0 : 1;
    this.secondKick = (1 - by) as Side;
    this.setKickoff(by);
  }

  ev(t: string, e: Omit<Ev, 't'> = {}) { this.evs.push({ t, ...e }); const u = this.o.user; if (u < 0 || e.side === undefined) return; const v = ({ first: 0.13, big: 0.2, td: 0.32, sack: 0.3, int: 0.42, turnover: 0.36, broke: 0.05, good: 0.12, downs: 0.3, catch: 0.05, swat: 0.1 } as Record<string, number>)[t]; if (!v) return;
    this.heat = clamp(this.heat + (e.side === u ? v : -v * 0.6), 0, 1); if (this.heat >= 1 && !this.fire) { this.fire = 5; this.evs.push({ t: 'fire', side: u as Side }); } }
  private hot(b: Body) { return this.fire > 0 && b.side === this.o.user; }
  dir(s: Side) { return s === 0 ? 1 : -1; }
  other(s: Side) { return (1 - s) as Side; }
  /** yards from the goal line being attacked */
  toGoal(x = this.los, s = this.poss) { return s === 0 ? 110 - x : x - 10; }
  get userOff() { return this.poss === this.o.user; }
  /** how sharp a side is: the computer's edge or handicap against the player, 1 in a computer game */
  private sharp(s: Side) { return this.o.user === -1 || s === this.o.user ? 1 : 0.66 + this.o.hard * 0.72; }
  get wet() { return this.wx.wet; }
  /** how much of the game has gone, 0–1 */
  get far() { return Math.min(1, (Math.min(4, this.q) - this.clock / this.o.quarter) / 4); }
  spotName(x = this.los) {
    const yd = Math.round(x - 10), own = yd <= 50 ? 0 : 1;
    if (yd === 50) return 'Midfield';
    return `${this.teams[own].club.abbr} ${yd <= 50 ? Math.max(1, yd) : Math.max(1, 100 - yd)}`;
  }
  downText() {
    const g = this.toGoal(), need = Math.max(1, Math.round((this.first - this.los) * this.dir(this.poss)));
    return `${['1st', '2nd', '3rd', '4th'][this.down - 1]} & ${g <= need || this.toGoal(this.first) <= 0.01 ? 'goal' : need}`;
  }

  // ---------------------------------------------------------------- mud
  mudAt(x: number, y: number) { const i = clamp(x | 0, 0, 119), j = clamp((y / 2) | 0, 0, 26); return this.mudmap[j * 120 + i]; }
  addMud(x: number, y: number, a: number) {
    const i = x | 0, j = (y / 2) | 0;
    if (i < 0 || i > 119 || j < 0 || j > 26) return;
    const k = this.o.drain ?? 1, v = a * (1 + this.wet * 1.6) * k;
    this.mudmap[j * 120 + i] = Math.min(1, this.mudmap[j * 120 + i] + v);
    if (v > 0.01) this.ev('mud', { x, y, n: v });
  }

  // ---------------------------------------------------------------- lining up
  private body(side: Side, who: Player, role: string, x: number, y: number, face: 1 | -1): Body {
    const old = this.benched.get(who.id);
    return {
      key: this.keyN++, side, who, role, x, y: clamp(y, 1.5, W - 1.5), vx: 0, vy: 0, face, st: 'up', t: 0, hx: x, hy: clamp(y, 1.5, W - 1.5),
      top: (5.9 + 3.5 * (who.spd / 99)) * (who.trait === 'burner' ? 1.035 : 1), mud: old ? old[2] : 0,  step: rnd() * 4, elig: -1, wp: 0, route: [], stopRt: false, job: null, read: (0.25 + rnd() * 0.4) * (1.35 - who.skl / 130), lagx: 0, lagy: 0,
      immune: 0, tryT: 0, jump: 0, arm: 0, eng: null, engT: 0, tried: false, age: 9, was: 'up',
    };
  }
  private keep() { this.benched.clear(); for (const b of this.bodies) this.benched.set(b.who.id, [b.x, b.y, b.mud]); }
  private g(side: Side, pos: string) { return this.teams[side].squad.filter((p) => p.pos === pos); }
  private snapHome() { for (const b of this.bodies) { b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; b.st = 'up'; } }

  private setScrimmage() {
    this.keep();
    const s = this.poss, d = this.dir(s), e = this.other(s), x = this.los, y = this.losY = this.spotY;
    this.bodies = [];
    const F = FORMS[this.play.form], put = (side: Side, w: Player, role: string, bx: number, by: number) => { const b = this.body(side, w, role, bx, by, (side === s ? d : -d) as 1 | -1); this.bodies.push(b); return b; };
    this.g(s, 'OL').forEach((w, i) => put(s, w, 'OL', x - d * 0.8, y + (i - 2) * 1.7));
    const qb = put(s, this.g(s, 'QB')[0], 'QB', x - d * 5, y);
    const ends = [...this.g(s, 'WR'), this.g(s, 'TE')[0]];
    ends.forEach((w, i) => {
      const [bk, ac] = F.wide[i], b = put(s, w, i === 3 ? 'TE' : 'WR', x - d * bk, clamp(y + ac, 3, W - 3));
      this.routeFor(b, i, this.play.routes[i]);
    });
    const rb = put(s, this.g(s, 'RB')[0], 'RB', x - d * F.back[0], y + F.back[1]);
    this.routeFor(rb, 4, this.play.routes[4]);
    // the defence: line, linebackers, corners, safeties
    const J = this.call.jobs, off = this.bodies.filter((b) => b.elig >= 0).sort((a, b) => a.elig - b.elig);
    const def: [Player, string][] = [...this.g(e, 'DL').map((w) => [w, 'DL'] as [Player, string]), ...this.g(e, 'LB').map((w) => [w, 'LB'] as [Player, string]), ...this.g(e, 'CB').map((w) => [w, 'CB'] as [Player, string]), ...this.g(e, 'S').map((w) => [w, 'S'] as [Player, string])];
    def.forEach(([w, role], i) => {
      const j = J[i];
      let bx = x + d * 1, by = y + (i - 1.5) * 2.5;
      if (role === 'LB') { bx = x + d * (j.t === 'rush' ? 1.6 : 4.6); by = y + (i - 5) * (j.t === 'rush' ? 6 : 4.4); }
      if (role === 'CB') { const o = off[i - 7]; bx = x + d * (this.call.press ? 2.6 : 6); by = o.hy + (i === 7 ? 0.6 : -0.6); }
      if (role === 'S') { bx = x + d * (i === 9 ? 8 : 14); by = i === 9 ? (off[2].hy + MID) / 2 : MID + (y - MID) * 0.4; }
      if (j.t === 'man' && role !== 'CB') { const o = off[j.on]; by = by * 0.35 + o.hy * 0.65; }
      if (j.t === 'zone' && role === 'S') { bx = x + d * Math.min(j.dx, 14); by = j.y; }
      if (role !== 'DL' && this.toGoal() < 14) bx = x + d * Math.min((bx - x) * d, Math.max(2.4, this.toGoal() + 6));
      put(e, w, role, bx, by).job = j;
    });
    this.passer = qb; this.unit = 'scrimmage';
    Object.assign(this.ball, { x: x - d * 0.2, y, z: 0.2, mode: 'dead', kick: false });
    this.carrier = null; this.pickMe();
  }
  private routeFor(b: Body, i: number, id: Play['routes'][0]) {
    const R = ROUTES[id], d = this.dir(b.side), out = i === 4 ? (b.hy <= this.losY ? -1 : 1) : b.hy < this.losY ? -1 : 1;
    const side = i === 4 && this.play.id !== 'swing' && Math.abs(b.hy - this.losY) < 1 ? 1 : out;
    b.elig = i; b.wp = 0; b.stopRt = !!R.stop;
    b.route = R.pts.map(([fx, oy]) => [clamp(b.hx + d * fx, 1.2, 118.8), clamp(b.hy + side * oy, 2, W - 2)]);
  }
  /** one of the two on their side closest to the ball: a loose ball is always chased by someone */
  private near2(b: Body) { const d = hyp(b.x - this.ball.x, b.y - this.ball.y); let n = 0; for (const o of this.bodies) if (o !== b && o !== this.me && o.side === b.side && o.st !== 'down' && hyp(o.x - this.ball.x, o.y - this.ball.y) < d) n++; return n < 2; }
  /** choose what the player moves: the ball if their side has it, else whoever is nearest to it */
  private pickMe() {
    const u = this.o.user;
    if (u === -1 || this.unit === 'fg' || this.unit === 'xp') { this.me = null; return; }
    if (this.unit === 'scrimmage' && this.poss === u && (this.phase !== 'live' || !this.thrown)) { this.me = this.handed && this.carrier ? this.carrier : this.passer; return; }
    if (this.carrier?.side === u) { this.me = this.carrier; return; }
    if ((this.unit === 'kickoff' || this.unit === 'punt') && this.kick.by !== u) { this.me = this.bodies.find((b) => b.role === 'RET') ?? null; return; }
    if (this.phase !== 'live') { this.me = this.bodies.find((b) => b.side === u && b.role === 'LB' && b.job?.t !== 'rush') ?? this.bodies.find((b) => b.side === u && b.role === 'LB') ?? this.bodies.find((b) => b.side === u && b.role === 'COV') ?? null; return; }
    this.me = this.nearest(u);
  }
  private nearest(u: Side, not?: Body | null) {
    const tx = this.ball.mode === 'air' && !this.ball.kick ? this.ball.tx : this.ball.x, ty = this.ball.mode === 'air' && !this.ball.kick ? this.ball.ty : this.ball.y;
    let best: Body | null = null, bd = 1e9;
    for (const b of this.bodies) {
      if (b.side !== u || b === not || b.st === 'down' || b.role === 'OL') continue;
      const goalSide = (b.x - tx) * -this.dir(u), dd = hyp(b.x - tx, b.y - ty) + (b.eng ? 4 : 0) + (goalSide < -1 ? 3 : 0) + (b.st === 'stun' ? 4 : 0);
      if (dd < bd) { bd = dd; best = b; }
    }
    return best;
  }
  swapTo(b: Body) { if (b.side === this.o.user && this.poss !== this.o.user) { this.me = b; this.ev('swap'); } }

  // ---------------------------------------------------------------- between plays
  private toHuddle() {
    this.phase = 'huddle'; this.phaseT = 0; this.ran = 0; this.ready = false; this.readyT = -1; this.kick.step = 0; this.scorer = null;
    this.makeOffer();
    const late = this.q >= 4 && this.score[this.poss] < this.score[this.other(this.poss)];
    this.aiSnap = (late || (this.q === 2 && this.clock < 30) ? 2.4 : 4) + rnd() * 1.6;
    this.fourth = 'go';
    // the coach upstairs calls every play, for both sides: the player runs it
    this.aiOffence(); if (this.poss !== this.o.user && this.down === 4 && !this.twoPt) this.fourth = this.aiFourth();
    this.call = this.aiDefence();
    this.setScrimmage();
    if (this.o.user < 0) this.ready = true;
    this.ev('huddle');
  }
  makeOffer() {
    const need = Math.abs(this.first - this.los), shuffle = <T,>(a: T[]) => a.map((v) => [rnd(), v] as const).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
    const passes = shuffle(PLAYS), runs = shuffle(RUNS);
    // always something short, something long and a run
    const short = passes.find((p) => p.deep === 0)!, long = passes.find((p) => p.deep === (need > 9 ? 2 : 1))!, rest = passes.find((p) => p !== short && p !== long)!;
    const old = this.offer.map((p) => p.id).join();
    this.offer = [runs[0], short, long, rest];
    if (this.offer.map((p) => p.id).join() === old) this.offer[0] = runs[1];
    if (this.phase === 'huddle' && this.userOff && this.bodies.length && this.passer) this.relay(() => { this.play = this.offer[1]; }); else this.play = this.offer[1];
  }
  /** the player's pick for the down */
  choose(p: Play) { if (this.phase !== 'huddle' || !this.userOff || this.play === p) return; this.relay(() => { this.play = p; }); }
  /** change the call: everyone moves across from where they stand */
  private relay(f: () => void) { const at = new Map(this.bodies.map((b) => [b.who.id, [b.x, b.y] as const])), me = this.me?.who.id; f(); this.setScrimmage(); for (const b of this.bodies) { const o = at.get(b.who.id); if (o) [b.x, b.y] = o; } if (!this.userOff) this.me = this.bodies.find((b) => b.who.id === me) ?? this.me; }
  chooseCall(c: Call) { if (this.phase !== 'huddle' || this.userOff) return; this.relay(() => { this.call = c; }); }
  private toSet() { this.phase = 'set'; this.phaseT = 0; this.ready = true; this.ev('set'); }
  /** go back to the play cards before the snap */
  timeout(s: Side) {
    if (this.timeouts[s] <= 0 || !this.running || !(this.phase === 'huddle' || this.phase === 'set')) return false;
    this.timeouts[s]--; this.running = false; this.ev('timeout', { side: s }); return true;
  }
  specials(type: 'punt' | 'fg') { if (this.phase === 'huddle' && this.userOff) this.setPlaceKick(type); }

  private aiOffence() {
    const s = this.poss, g = this.toGoal(), need = Math.abs(this.first - this.los), diff = this.score[s] - this.score[this.other(s)];
    const late = this.q >= 4 && diff < 0 && this.clock < this.o.quarter * 0.45;
    let run = 0.52 - this.teams[s].club.air * 0.3;
    if (need >= 8) run -= 0.12; if (need <= 2) run += 0.22; if (late) run -= 0.35; if (this.q >= 4 && diff > 0) run += 0.22;
    if (this.down === 3 && need > 5) run = 0.07;
    if (rnd() < run) this.play = need <= 2 && rnd() < 0.55 ? RUNS[0] : RUNS[(rnd() * RUNS.length) | 0];
    else { const want = need > 9 || late ? 2 : need < 5 ? 0 : 1, c = PLAYS.filter((p) => Math.abs(p.deep - want) <= (rnd() < 0.3 ? 2 : 0)); this.play = c[(rnd() * c.length) | 0]; }
    void g;
  }
  private aiDefence(): Call {
    const need = Math.abs(this.first - this.los), g = this.toGoal();
    const w: Record<string, number> = { shadow: 3, umbrella: 3, roof: need > 9 ? 4 : 1, kettle: this.down === 3 ? 2 : 1, doors: need <= 3 || g < 6 ? 4 : 0.8, fox: 2 };
    let r = rnd() * Object.values(w).reduce((a, b) => a + b, 0);
    for (const c of CALLS) { r -= w[c.id]; if (r <= 0) return c; }
    return CALLS[0];
  }
  fgRange(s: Side) { const k = this.g(s, 'K')[0]; return 34 + k.pow * 0.24 + (k.trait === 'boot' ? 6 : 0); }
  /** what the other side does on fourth down: 'go' or a kick */
  private aiFourth(): 'go' | 'fg' | 'punt' {
    const s = this.poss, g = this.toGoal(), need = Math.abs(this.first - this.los), diff = this.score[s] - this.score[this.other(s)];
    const dying = this.q >= 4 && this.clock < this.o.quarter * 0.4 && diff < 0;
    if (dying && (diff < -3 || g + 17 > this.fgRange(s))) return 'go';
    if (g + 17 <= this.fgRange(s) - 2 && !(g < 3 && need < 1.5 && rnd() < 0.4)) return 'fg';
    if (need <= 1.6 && g < 58 && rnd() < 0.6) return 'go';
    return g < 36 ? 'go' : 'punt';
  }

  // ---------------------------------------------------------------- kicks
  private setKickoff(by: Side) {
    this.keep();
    const d = this.dir(by), x = by === 0 ? 45 : 75, e = this.other(by);
    this.poss = by; this.los = x; this.unit = 'kickoff'; this.phase = 'kick'; this.phaseT = 0; this.running = false; this.scrimmage = false;
    this.bodies = [];
    const put = (side: Side, w: Player, role: string, bx: number, by2: number) => { const b = this.body(side, w, role, bx, by2, (side === by ? d : -d) as 1 | -1); this.bodies.push(b); return b; };
    put(by, this.g(by, 'K')[0], 'K', x - d * 7, MID - 2);
    const cover = this.teams[by].squad.filter((p) => ['LB', 'CB', 'S', 'TE'].includes(p.pos)).concat(this.g(by, 'WR').slice(0, 2)).slice(0, 10);
    cover.forEach((w, i) => put(by, w, 'COV', x - d * 1.2, 4 + i * 5.03));
    const quick = [...this.g(e, 'WR'), ...this.g(e, 'RB'), ...this.g(e, 'CB')].sort((a, b) => b.spd - a.spd)[0];
    const wall = this.teams[e].squad.filter((p) => p !== quick && ['LB', 'TE', 'CB', 'S', 'RB'].includes(p.pos)).slice(0, 10);
    wall.forEach((w, i) => put(e, w, 'WALL', x + d * (i < 5 ? 14 : 30), i < 5 ? 9 + i * 8.8 : 13 + (i - 5) * 6.8));
    put(e, quick, 'RET', x + d * 60, MID);
    this.newKick('kickoff', by);
    Object.assign(this.ball, { x, y: MID, z: 0.3, mode: 'dead', kick: true });
    this.passer = null; this.carrier = null; this.pickMe();
    this.ev('kickready');
  }
  private setPlaceKick(type: 'punt' | 'fg' | 'xp') {
    this.keep();
    const s = this.poss, d = this.dir(s), e = this.other(s), x = this.los, y = clamp(this.spotY, 21, 32);
    this.unit = type; this.phase = 'kick'; this.phaseT = 0; this.scrimmage = false; this.bodies = [];
    const put = (side: Side, w: Player, role: string, bx: number, by: number) => { const b = this.body(side, w, role, bx, by, (side === s ? d : -d) as 1 | -1); this.bodies.push(b); return b; };
    this.g(s, 'OL').forEach((w, i) => put(s, w, 'OL', x - d * 0.8, y + (i - 2) * 1.6));
    const back = type === 'punt' ? 12 : 8;
    put(s, this.g(s, 'K')[0], 'K', x - d * (back + (type === 'punt' ? 0 : 1.8)), y - (type === 'punt' ? 0 : 1.4));
    if (type !== 'punt') put(s, this.g(s, 'QB')[0], 'HOLD', x - d * (back - 0.8), y);
    const extra = type === 'punt' ? [...this.g(s, 'CB'), ...this.g(s, 'LB')] : [...this.g(s, 'TE'), ...this.g(s, 'LB')];
    extra.slice(0, type === 'punt' ? 5 : 4).forEach((w, i) => type === 'punt' && i < 2 ? put(s, w, 'COV', x - d * 0.6, i ? 48 : 5) : put(s, w, 'COV', x - d * 1.2, y + (i % 2 ? 1 : -1) * (5 + (i >> 1) * 1.7)));
    this.g(e, 'DL').forEach((w, i) => put(e, w, 'DL', x + d * 0.9, y + (i - 1.5) * 2));
    if (type === 'punt') {
      const quick = [...this.g(e, 'WR'), ...this.g(e, 'RB')].sort((a, b) => b.spd - a.spd)[0];
      [...this.g(e, 'LB'), ...this.g(e, 'CB'), this.g(e, 'S')[0]].forEach((w, i) => put(e, w, 'WALL', i === 3 || i === 4 ? x + d * 1.5 : x + d * (6 + (i % 3) * 5), i === 3 ? 6 : i === 4 ? 47 : y + (i - 1) * 6));
      put(e, quick, 'RET', clamp(x + d * 41, 14, 106), MID);
    } else [...this.g(e, 'LB'), ...this.g(e, 'CB'), ...this.g(e, 'S')].forEach((w, i) => put(e, w, 'WALL', x + d * (i < 4 ? 1.1 : 4), y + (i < 4 ? (i % 2 ? 1 : -1) * (5 + (i >> 1) * 2) : (i - 5) * 5)));
    this.newKick(type, s);
    Object.assign(this.ball, { x: x - d * back, y, z: type === 'punt' ? 1 : 0.2, mode: 'dead', kick: true });
    this.passer = null; this.carrier = null; this.pickMe();
    this.ev('kickready');
  }
  private newKick(type: Unit, by: Side) {
    const a = this.score[by] - this.score[this.other(by)];
    this.kick = { type, by, step: 0, t: rnd() * 3, aim: 0, pow: 0, wind: Math.round(this.wx.wind + gauss() * 2), onside: by !== this.o.user && this.q >= 4 && a < 0 && a >= -16 && this.clock < this.o.quarter * 0.3 };
  }
  kickYards() { return this.toGoal() + 10 + 8; }
  /** the needle: aim swings -1…1, power climbs and falls 0…1 */
  kickAim() { const k = this.kick, sk = this.g(k.by, 'K')[0].skl; return Math.sin(k.t * (2.9 - sk * 0.012)); }
  kickPow() { const k = this.kick, sk = this.g(k.by, 'K')[0].pow; const u = (k.t * (1.15 - sk * 0.004)) % 2; return u < 1 ? u : 2 - u; }
  tapKick() {
    const k = this.kick;
    if (this.phase !== 'kick' || k.by !== this.o.user || k.step > 1 || this.phaseT < 0.35) return;
    if (k.step === 0) { k.aim = this.kickAim(); k.step = 1; k.t = 0; this.ev('tick'); } else { k.pow = this.kickPow(); this.boot(); }
  }
  private boot() {
    const k = this.kick, s = k.by, d = this.dir(s), K = this.g(s, 'K')[0], b = this.ball;
    k.step = 2; this.ev('boot'); this.snapHome();
    this.phase = 'live'; this.phaseT = 0; this.liveT = 0; this.runner = false; this.handed = false; this.thrown = true; this.ownEz = false; this.fair = false; this.target = null;
    this.snapX = this.los;
    let dist: number, T: number, apex: number;
    // past the green the ball balloons off the foot: a little long, a lot crooked
    const over = k.pow > 0.94 ? (k.pow - 0.94) * 5 : 0;
    if (k.type === 'kickoff') { dist = 14 + k.pow * (44 + K.pow * 0.17) - over * 8; T = 1.4 + k.pow * 2.2; apex = 4 + k.pow * 15; } else if (k.type === 'punt') { dist = 12 + 8 + k.pow * (28 + K.pow * 0.14) - over * 14; T = 1.5 + k.pow * 1.7; apex = 6 + k.pow * 11; } else { dist = 12 + k.pow * (this.fgRange(s) - 4); T = 0.55 + dist / 30; apex = 5 + dist * 0.12; }
    const ang = k.aim * (k.type === 'kickoff' ? 0.3 : k.type === 'punt' ? 0.34 : 0.21) + gauss() * 0.1 * over;
    Object.assign(b, { mode: 'air', kick: true, zip: false, x0: b.x, y0: b.y, z0: 0.4, u: 0, T, apex, tx: b.x + d * dist * Math.cos(ang), ty: b.y + dist * Math.sin(ang) + k.wind * T * 0.12, z: 0.4 });
    if (k.type !== 'fg' && k.type !== 'xp') { const w = this.bodies.find((q) => q.role === 'RET'); if (w && k.type === 'kickoff' && k.pow < 0.35) this.ev('say', { text: 'Onside!' }); }
    this.pickMe();
  }

  // ---------------------------------------------------------------- the snap
  snap() {
    if (this.phase !== 'set' || this.phaseT < 0.35) return;
    this.snapHome();
    this.phase = 'live'; this.phaseT = 0; this.liveT = 0; this.runner = false; this.handed = false; this.thrown = false; this.target = null; this.scrimmage = true; this.ownEz = false; this.catchDive = false;
    this.snapX = this.los; this.carrier = this.passer; this.aiming = null; this.aimHot = -1; this.laid = false; this.gas = 1; this.aiT = 0; this.aiH = 0;
    this.ball.mode = 'held'; this.ball.kick = false;
    this.stats[this.poss].plays++; if (this.fire > 0) { this.fire--; if (!this.fire) { this.heat = 0.25; this.ev('cool'); } }
    if (this.ran < 0) this.ran = 0;
    this.running = true;
    // on defense you keep whoever you walked into place
    if (this.poss === this.o.user || !this.me) this.pickMe();
    this.ev('snap');
  }
  get canThrow() { return this.phase === 'live' && this.scrimmage && !this.thrown && !this.handed && !!this.carrier && this.carrier === this.passer && (this.snapX - this.carrier.x) * this.dir(this.poss) > -0.4 && this.carrier.st !== 'down'; }
  get isRun() { return this.unit === 'scrimmage' && this.play.kind === 'run'; }

  throwTo(tx: number, ty: number, zip: boolean, err = 1) {
    if (!this.canThrow) return;
    const q = this.carrier!, w = q.who, b = this.ball;
    let dist = hyp(tx - q.x, ty - q.y);
    const max = 34 + w.pow * 0.3 + (w.trait === 'cannon' ? 9 : 0);
    if (dist > max) { tx = q.x + ((tx - q.x) * max) / dist; ty = q.y + ((ty - q.y) * max) / dist; dist = max; }
    const heat = this.bodies.some((o) => o.side !== q.side && !o.eng && hyp(o.x - q.x, o.y - q.y) < 3) ? (w.trait === 'cool' ? 1.1 : q === this.me ? 1.6 : 2.3) : 1;
    const sig = (0.15 + dist * 0.04) * (1.4 - w.skl / 100) * heat * (hyp(q.vx, q.vy) > 3 ? 1.25 : 1) * (1 + this.wet * 0.25) * err;
    tx += gauss() * sig; ty += gauss() * sig;
    const sp = zip ? (25 + w.pow * 0.06) * (w.trait === 'cannon' ? 1.1 : 1) : 17 + dist * 0.09 + w.pow * 0.02;
    Object.assign(b, { mode: 'air', kick: false, zip, x0: q.x + this.dir(q.side) * 0.5, y0: q.y, z0: 2, u: 0, T: Math.max(0.32, dist / sp), apex: zip ? 0.25 + dist * 0.035 : 0.8 + dist * 0.15, tx, ty, z: 2 });
    this.carrier = null; this.thrown = true; this.aiming = null; this.aimHot = -1; this.sinceThrow = 0; this.catchDive = false;
    for (const o of this.bodies) { o.tried = false; o.read = ((0.12 + rnd() * 0.3) * (1.4 - o.who.skl / 120)) / this.sharp(o.side); }
    // whoever on our side can get there
    let best: Body | null = null, bs = 1e9;
    for (const o of this.bodies) if (o.elig >= 0 && o.side === q.side && !o.eng) { const need = hyp(o.x - tx, o.y - ty) - o.top * b.T; if (need < bs) { bs = need; best = o; } }
    this.target = best;
    this.stats[q.side].att++;
    this.ev('throw'); this.pickMe();
  }
  /** a throw let go near a receiver's path is drawn the rest of the way to them */
  nudge(x: number, y: number): { x: number; y: number; hot: number } {
    let hot = -1, bd = 3.6, bx = x, by = y;
    for (const r of this.bodies) if (r.elig >= 0 && r.side === this.poss && r.route.length) { const [lx, ly] = this.lead(r, false), d = hyp(lx - x, ly - y); if (d < bd) { bd = d; hot = r.elig; bx = lx; by = ly; } }
    const k = hot < 0 ? 0 : 0.85; return { x: x + (bx - x) * k, y: y + (by - y) * k, hot };
  }
  /** where a receiver will be `t` seconds from now if they keep running their route */
  ahead(r: Body, t: number): [number, number] {
    let x = r.x, y = r.y, i = r.wp, left = r.top * 0.94 * t;
    while (left > 0 && i < r.route.length) {
      const [wx, wy] = r.route[i], d = hyp(wx - x, wy - y);
      if (d > left) { x += ((wx - x) / d) * left; y += ((wy - y) / d) * left; left = 0; } else { x = wx; y = wy; left -= d; i++; }
    }
    return [x, y];
  }
  lead(r: Body, zip: boolean): [number, number] {
    const q = this.carrier ?? this.passer!;
    let t = 0.6, p: [number, number] = [r.x, r.y];
    for (let i = 0; i < 6; i++) { p = this.ahead(r, t); const d = hyp(p[0] - q.x, p[1] - q.y); t = Math.max(0.32, d / (zip ? 25 + q.who.pow * 0.06 : 17 + d * 0.09 + q.who.pow * 0.02)); }
    return p;
  }
  /** the ball goes to the back, whatever was called */
  private give(rb: Body) { this.handed = true; this.runner = true; this.carrier = rb; this.aiming = null; this.aimHot = -1; this.ev('handoff'); this.pickMe(); for (const b of this.bodies) if (b.side !== this.poss) b.read = ((b.role === 'DL' ? 0.05 : b.role === 'LB' ? 0.3 : 0.6) * (1.5 - b.who.skl / 110)) / this.sharp(b.side) ** 2 + rnd() * 0.15; }
  throwAt(i: number) {
    const r = this.bodies.find((b) => b.elig === i && b.side === this.poss);
    if (!r || !this.canThrow) return;
    if (i === 4 && this.play.kind === 'pass' && hyp(r.x - this.carrier!.x, r.y - this.carrier!.y) < 5 && (r.x - this.snapX) * this.dir(this.poss) < 1) return this.give(r);
    if (!r.route.length) return;
    const [x, y] = this.lead(r, true);
    this.throwTo(x, y, true, 0.8);
  }

  // ---------------------------------------------------------------- every step
  step(dt: number, ctl: Ctl) {
    this.phaseT += dt; this.sinceThrow += dt; const sky = this.wx.step(dt, this.far); if (sky) this.ev('weather', { text: sky });
    for (const b of this.bodies) { if (b.st !== b.was) { b.was = b.st; b.age = 0; } else b.age += dt; }
    if (this.running && this.phase !== 'live') {
      if (this.phase === 'huddle' || this.phase === 'set' || this.phase === 'dead') { if (this.ran < 11) { this.ran += dt * 1.35; this.clock = Math.max(0, this.clock - dt * 1.35); } }
    }
    switch (this.phase) {
      case 'huddle': {
        this.jog(dt, 13);
        if (this.running && this.clock <= 0) return this.quarterOver();
        const ai = this.poss !== this.o.user, u = this.o.user;
        if (u >= 0 && !ai) { if (ctl.act && this.phaseT > 0.4) { this.phase = 'set'; this.phaseT = 1; this.ready = true; return this.snap(); } break; }
        if (u >= 0) {
          this.walk(dt, ctl); if (ctl.act && this.phaseT > 0.4) this.ready = true;
          const go = this.ready ? Math.min(this.aiSnap, 0.5) : this.aiSnap; if (this.ready && this.readyT < 0) this.readyT = this.phaseT;
          if (this.phaseT > this.aiSnap + 1.6 || (this.ready && this.phaseT - this.readyT > go)) { if (this.fourth !== 'go') return this.setPlaceKick(this.fourth); this.phase = 'set'; this.phaseT = 1; this.ready = true; return this.snap(); }
          break;
        }
        if (ai && this.fourth !== 'go' && this.phaseT > 1.2) return this.setPlaceKick(this.fourth);
        if (this.o.user < 0 && this.phaseT > 0.9) this.toSet();
        break;
      }
      case 'set': {
        this.jog(dt, 15);
        if (this.running && this.clock <= 0) return this.quarterOver();
        if (this.o.user >= 0 && !this.userOff) this.walk(dt, ctl);
        if (this.poss === this.o.user) { if (ctl.act) this.snap(); } else if (this.phaseT > this.aiSnap) this.snap();
        break;
      }
      case 'kick': {
        this.jog(dt, 15); this.kick.t += dt;
        const k = this.kick;
        if (k.by === this.o.user) { if (ctl.act) this.tapKick(); } else if (this.phaseT > 1.7) {
          const K = this.g(k.by, 'K')[0], er = (1.25 - K.skl / 100);
          k.pow = k.type === 'kickoff' ? (k.onside ? 0.05 + rnd() * 0.05 : 0.8 + rnd() * 0.2) : k.type === 'punt' ? clamp((this.toGoal() - 6) / (28 + K.pow * 0.14 + 0.01), 0.45, 0.8 + rnd() * 0.18) : clamp((this.kickYards() + 5) / (this.fgRange(k.by) - 4 + 12) + rnd() * 0.15, 0.4, 0.93);
          const d = this.dir(k.by), dist = Math.abs((k.by === 0 ? 120 : 0) - this.ball.x);
          const wantAim = k.type === 'fg' || k.type === 'xp' ? Math.atan2(MID - this.ball.y - k.wind * (0.55 + dist / 30) * 0.12, dist) / 0.21 : gauss() * 0.5;
          k.aim = clamp(wantAim + gauss() * er * (k.type === 'xp' ? 0.35 : 0.75) * (1 + this.wet * 0.4), -1, 1); void d;
          this.boot();
        }
        break;
      }
      case 'live': this.live(dt, ctl); break;
      case 'dead': this.coast(dt); if (this.phaseT > this.rest || (ctl.act && this.phaseT > 0.55)) { const f = this.after; this.after = null; f?.(); } break;
      case 'pat': this.coast(dt); if (this.poss !== this.o.user && this.phaseT > 0.8) this.pat(this.aiTwo()); break;
      default: this.coast(dt);
    }
  }
  private readyT = -1;
  /** before the snap a defender can be walked about */
  private walk(dt: number, ctl: Ctl) { const m = this.me; if (!m) return; const sp = 7, d = this.dir(this.poss); m.hx = clamp(m.hx + ctl.mx * sp * dt, 11, 109); m.hy = clamp(m.hy + ctl.my * sp * dt, 1.5, W - 1.5); if ((m.hx - this.los) * d < 1) m.hx = this.los + d; if (ctl.swap) this.cycle(); }
  private aiTwo() { const d = this.score[this.poss] - this.score[this.other(this.poss)]; return this.q >= 4 && (d === -2 || d === 1 || d === 5); }
  private jog(dt: number, sp: number) {
    for (const b of this.bodies) {
      const dx = b.hx - b.x, dy = b.hy - b.y, d = hyp(dx, dy);
      b.st = 'up'; b.eng = null;
      if (d < 0.15) { b.x = b.hx; b.y = b.hy; b.vx = b.vy = 0; b.face = (b.side === this.poss ? this.dir(this.poss) : -this.dir(this.poss)) as 1 | -1; continue; }
      const v = Math.min(sp, d * 6); b.vx = (dx / d) * v; b.vy = (dy / d) * v; b.x += b.vx * dt; b.y += b.vy * dt; b.step += v * dt * 0.62; if (Math.abs(b.vx) > 1) b.face = b.vx > 0 ? 1 : -1;
    }
  }
  private coast(dt: number) {
    for (const b of this.bodies) { const f = Math.exp(-dt * 5); b.vx *= f; b.vy *= f; b.x += b.vx * dt; b.y += b.vy * dt; b.step += hyp(b.vx, b.vy) * dt * 0.62; b.eng = null; b.t -= dt; if (b.st === 'spin' || (b.st === 'stun' && b.t < 0)) b.st = 'up'; }
    const c = this.ball; if (c.mode === 'loose' || c.mode === 'air') this.fly(dt);
  }
  private cycle() {
    const u = this.o.user as Side, list = this.bodies.filter((b) => b.side === u && b.role !== 'DL').sort((a, b) => a.y - b.y);
    if (!list.length) return;
    this.me = list[(list.indexOf(this.me!) + 1) % list.length]; this.ev('swap');
  }

  private live(dt: number, ctl: Ctl) {
    this.liveT += dt; this.clock = Math.max(0, this.clock - dt);
    this.gas = Math.min(1, this.gas + dt * 0.12);
    const c = this.carrier, u = this.o.user;
    if (u >= 0) {
      if (ctl.swap && this.me && this.me.side === u && this.carrier?.side !== u && !(this.unit !== 'scrimmage' && this.ball.mode === 'air' && this.kick.by !== u)) { this.me = this.nearest(u as Side, this.me); this.ev('swap'); }
      if (this.me?.st === 'down' && this.me.t < 0.3 && this.carrier !== this.me && this.poss !== u) this.me = this.nearest(u as Side, this.me);
      if ((!this.me && this.unit !== 'fg' && this.unit !== 'xp') || (this.carrier?.side === u && this.me !== this.carrier)) this.pickMe();
    }
    for (const b of this.bodies) {
      b.t -= dt; b.immune -= dt; b.tryT -= dt; b.jump -= dt; b.arm -= dt; b.read -= dt;
      if (b.t <= 0 && (b.st === 'stun' || b.st === 'spin' || b.st === 'juke' || b.st === 'down')) b.st = 'up';
      if (b.t <= 0 && b.st === 'dive') { b.st = 'down'; b.t = 1; }
    }
    // the handoff
    if (this.isRun && this.scrimmage && !this.handed && this.liveT > 0.42 && c === this.passer && c) {
      const rb = this.bodies.find((b) => b.role === 'RB' && b.side === this.poss)!;
      this.handed = true; this.runner = true; this.carrier = rb; this.ev('handoff'); this.pickMe();
      for (const b of this.bodies) if (b.side !== this.poss) b.read = (b.role === 'DL' ? 0.05 : b.role === 'LB' ? 0.22 : 0.55) * (1.5 - b.who.skl / 110) / this.sharp(b.side) ** 2 + rnd() * 0.15;
    }
    if (c && c === this.passer && !this.runner && (c.x - this.snapX) * this.dir(c.side) > 0.4) { this.runner = true; this.ev('scramble'); for (const b of this.bodies) if (b.side !== c.side) b.read = 0.1 + rnd() * 0.25; }

    for (const b of this.bodies) this.think(b, dt, ctl);
    this.separate(); this.blocks(dt);
    for (const b of this.bodies) {
      const v = hyp(b.vx, b.vy);
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b !== this.carrier) { b.x = clamp(b.x, 0.5, 119.5); b.y = clamp(b.y, -1.5, W + 1.5); }
      const o = b.step; b.step += v * dt * 0.62;
      if ((o | 0) !== (b.step | 0)) { this.addMud(b.x, b.y, 0.011); if (this.mudAt(b.x, b.y) > 0.4) b.mud = Math.min(1, b.mud + 0.004); }
      if (Math.abs(b.vx) > 1.2 && b.st !== 'dive') b.face = b.vx > 0 ? 1 : -1;
      else if (b === this.passer && !this.thrown) b.face = this.dir(b.side) as 1 | -1;
    }
    this.fly(dt);
    if (this.phase !== 'live') return;
    this.tackles();
    if (this.phase !== 'live') return;
    this.lines();
  }

  private go(b: Body, dx: number, dy: number, mul: number, dt: number) {
    const m = hyp(dx, dy), mud = b.who.trait === 'mudder' ? 0 : this.mudAt(b.x, b.y), top = b.top * mul * (this.hot(b) ? 1.045 : 1) * (1 - 0.13 * mud) * (1 - this.wx.cover * 0.04);
    const tx = m > 0.01 ? (dx / m) * top : 0, ty = m > 0.01 ? (dy / m) * top : 0, a = (26 - mud * 8) * dt, ex = tx - b.vx, ey = ty - b.vy, e = hyp(ex, ey);
    if (e <= a) { b.vx = tx; b.vy = ty; } else { b.vx += (ex / e) * a; b.vy += (ey / e) * a; }
  }
  private to(b: Body, x: number, y: number, mul: number, dt: number) { const dx = x - b.x, dy = y - b.y, d = hyp(dx, dy); if (d < 0.35) this.go(b, 0, 0, 1, dt); else this.go(b, dx, dy, mul * Math.min(1, d / 1.2 + 0.2), dt); }

  private think(b: Body, dt: number, ctl: Ctl) {
    if (b.st === 'down' || b.st === 'cheer') { const f = Math.exp(-dt * 7); b.vx *= f; b.vy *= f; return; }
    if (b.st === 'juke' && b !== this.me) { const f = Math.exp(-dt * 2); b.vx *= f; b.vy *= f; return; }
    if (b.st === 'dive') { const f = Math.exp(-dt * 1.4); b.vx *= f; b.vy *= f; return; }
    if (b.st === 'stun') { const f = Math.exp(-dt * 4); b.vx *= f; b.vy *= f; return; }
    const ball = this.ball, d = this.dir(b.side), mine = b === this.me;
    // carrying it
    if (b === this.carrier) {
      if (mine) return this.userCarry(b, dt, ctl);
      if (b === this.passer && !this.runner) return this.aiPass(b, dt);
      return this.aiCarry(b, dt);
    }
    if (b.eng) return;
    // loose ball: everyone
    if (ball.mode === 'loose') {
      if (mine && (ctl.mx || ctl.my)) return this.go(b, ctl.mx, ctl.my, 1, dt);
      if (hyp(b.x - ball.x, b.y - ball.y) < 14 || this.near2(b)) return this.to(b, ball.x + ball.vx * 0.2, ball.y + ball.vy * 0.2, 1, dt);
      return this.go(b, 0, 0, 1, dt);
    }
    // a kick in the air
    if (ball.kick && ball.mode === 'air') return this.kickThink(b, dt, ctl);
    if (mine && b.side !== (this.carrier?.side ?? this.poss)) return this.userDefend(b, dt, ctl);
    // a pass in the air
    if (ball.mode === 'air') {
      const left = (1 - ball.u) * ball.T, dl = hyp(b.x - ball.tx, b.y - ball.ty);
      if (b === this.target) {
        if (mine || b.side === this.o.user) if (ctl.act && !this.catchDive && left < 0.55) { this.catchDive = true; b.st = 'dive'; b.t = 0.5; const m = Math.max(0.5, dl); b.vx = ((ball.tx - b.x) / m) * Math.min(12, dl / Math.max(0.12, left)); b.vy = ((ball.ty - b.y) / m) * Math.min(12, dl / Math.max(0.12, left)); this.ev('dive'); return; }
        // run through the spot, not up to it
        const need = dl / Math.max(0.05, left), mul = clamp(need / b.top, 0.25, 1.04);
        return dl < 0.5 ? this.go(b, d, 0, 0.3, dt) : this.go(b, ball.tx - b.x, ball.ty - b.y, mul, dt);
      }
      if (b.side !== this.poss && b.role !== 'DL' && b.read <= 0 && (dl < b.top * left + 6 || dl < 9)) return this.to(b, ball.tx, ball.ty, 1, dt);
      if (b.elig >= 0 && b.route.length) return this.runRoute(b, dt, 0.7);
      if (b.side !== this.poss) return this.defend(b, dt);
      return this.go(b, d, 0, 0.35, dt);
    }
    const cs = this.carrier?.side;
    if (cs === undefined) return this.go(b, 0, 0, 1, dt);
    if (cs === b.side) return this.support(b, dt);
    return this.defend(b, dt);
  }

  // ---- the player's hands
  private userCarry(b: Body, dt: number, ctl: Ctl) {
    const d = this.dir(b.side);
    if (b === this.passer && !this.runner && this.scrimmage) {
      if (this.isRun) return this.go(b, 0, 0, 1, dt);
      return this.go(b, ctl.mx, ctl.my, this.aiming ? 0.45 : 0.86, dt);
    }
    if (ctl.act && this.fairOk(b)) return;
    if (ctl.act && b.st === 'up') this.spin(b);
    if (ctl.juke && b.st === 'up') this.juke(b, ctl.juke);
    if (ctl.lay && b.st !== 'dive') { b.st = 'dive'; b.t = 0.3; b.vx = d * 11; b.vy *= 0.4; this.laid = true; this.ev('dive', { x: b.x, y: b.y }); return; }
    if (ctl.arm && b.arm <= 0 && b.st === 'up') { if (this.gas < 0.22) this.ev('nogas'); else { this.gas -= 0.22; b.arm = 0.65; this.ev('arm', { x: b.x, y: b.y }); } }
    if (b.st === 'juke') return;
    const mx = ctl.mx, my = ctl.my, near = this.toGoal(b.x, b.side);
    void near;
    // legs keep churning upfield on their own; steering bends the run, pulling back holds up
    if (!mx && !my) return this.go(b, d, 0, 0.97, dt);
    const fx = mx * d < -0.4 ? mx * 0.8 : d * Math.max(0.42, Math.abs(mx));
    this.go(b, fx, my * 1.15, 0.97, dt);
  }
  private fairOk(b: Body) {
    // a returner standing in their own end zone can take the touchback
    const ez = b.side === 0 ? b.x < 10 : b.x > 110;
    if (ez && this.ownEz && !this.scrimmage) { this.whistle('Touchback', () => this.newSeries(b.side, b.side === 0 ? 35 : 85)); return true; }
    return false;
  }
  private spin(b: Body) {
    const cost = b.who.trait === 'slippery' ? 0.26 : 0.36;
    if (b === this.me) { if (this.gas < cost) { this.ev('nogas'); return; } this.gas -= cost; }
    const mud = this.mudAt(b.x, b.y);
    if (rnd() < (mud - 0.45) * 0.3) { b.st = 'stun'; b.t = 0.45; this.ev('slip', { x: b.x, y: b.y }); return; }
    b.st = 'spin'; b.t = 0.42; this.ev('spin', { x: b.x, y: b.y });
  }
  private laid = false;
  /** plant a foot and cut across */
  private juke(b: Body, way: -1 | 1) { if (b === this.me) { const c = b.who.trait === 'slippery' ? 0.13 : 0.2; if (this.gas < c) { this.ev('nogas'); return; } this.gas -= c; } b.st = 'juke'; b.t = 0.24; b.vy = way * 10.5; b.vx *= 0.84; this.ev('juke', { x: b.x, y: b.y }); }
  private userDefend(b: Body, dt: number, ctl: Ctl) {
    if (ctl.act) {
      if (this.ball.mode === 'air' && !this.ball.kick) { b.jump = 0.42; this.ev('jump'); } else if (b.st === 'up') return this.lunge(b, ctl.mx, ctl.my);
    }
    if (!ctl.mx && !ctl.my) {
      // hands off: they carry on with their own job until you steer
      if (this.ball.mode === 'air') return this.to(b, this.ball.tx, this.ball.ty, 0.9, dt);
      return this.defend(b, dt);
    }
    this.go(b, ctl.mx, ctl.my, 1.03, dt);
  }
  private lunge(b: Body, mx = 0, my = 0) {
    const c = this.carrier; let dx = mx, dy = my;
    if (c) { const cx = c.x + c.vx * 0.12 - b.x, cy = c.y + c.vy * 0.12 - b.y, m = hyp(cx, cy); if (m < 4.5 || (!mx && !my)) { dx = cx; dy = cy; } }
    const m = hyp(dx, dy) || 1; if (!dx && !dy) dx = b.face;
    b.st = 'dive'; b.t = 0.34; b.vx = (dx / m) * 11.5; b.vy = (dy / m) * 11.5; b.face = dx > 0 ? 1 : -1; this.ev('dive');
  }

  // ---- everyone else's heads
  private runRoute(b: Body, dt: number, mul = 0.94) {
    if (b.wp < b.route.length) {
      const [x, y] = b.route[b.wp], dd = hyp(x - b.x, y - b.y);
      if (dd < 0.7) b.wp++;
      return this.go(b, x - b.x, y - b.y, mul, dt);
    }
    if (b.stopRt) return this.go(b, 0, 0, 1, dt);
    // out of route: slide along until open ground
    const q = this.passer!, d = this.dir(b.side);
    if (this.liveT > 4) return this.to(b, clamp(q.x + d * 10, 12, 116), clamp(b.y + (b.y > MID ? -4 : 4), 4, W - 4), 0.8, dt);
    this.go(b, 0, b.y > MID ? -0.6 : 0.6, 0.45, dt);
  }
  private support(b: Body, dt: number) {
    const c = this.carrier!, d = this.dir(b.side);
    const back = b.role === 'OL' || b.role === 'HOLD' || b.role === 'K';
    // before anyone runs with it: routes and the pocket
    if (this.scrimmage && !this.runner && c === this.passer) {
      if (b.elig >= 0 && b.route.length && !this.isRun) return this.runRoute(b, dt);
      let t: Body | null = null, bd = this.isRun ? 7 : 4.5;
      const px = this.isRun ? b.x : c.x;
      for (const o of this.bodies) if (o.side !== b.side && !o.eng && o.immune <= 0 && o.st === 'up') { const dd = hyp(o.x - b.x, o.y - b.y) + (this.isRun ? 0 : hyp(o.x - px, o.y - c.y) * 0.15); if (dd < bd && (this.isRun || (o.x - c.x) * d > -1)) { bd = dd; t = o; } }
      if (t) return this.to(b, t.x + t.vx * 0.1, t.y + t.vy * 0.1, 0.95, dt);
      if (this.isRun) return this.go(b, d, 0, 0.7, dt);
      return this.to(b, b.role === 'RB' ? c.x + d * 1.8 : this.snapX - d * 2, b.role === 'RB' ? c.y - 1.5 : b.hy, 0.5, dt);
    }
    // someone is running: find a body to put between them and it
    let t: Body | null = null, bs = 1e9;
    for (const o of this.bodies) {
      if (o.side === b.side || o.eng || o.immune > 0 || o.st !== 'up') continue;
      const dm = hyp(o.x - b.x, o.y - b.y), dc = hyp(o.x - c.x, o.y - c.y);
      if (dm > 14 || (o.x - c.x) * d < -2.5) continue;
      const s = dm + dc * 0.35; if (s < bs) { bs = s; t = o; }
    }
    if (t) { const k = 0.25; return this.to(b, t.x + (c.x - t.x) * k * 0.4, t.y + (c.y - t.y) * k * 0.4, 1, dt); }
    void back;
    this.to(b, c.x + d * 6, b.y + (c.y - b.y) * 0.02 + (b.y > c.y ? 0.4 : -0.4), 0.85, dt);
  }
  private chase(b: Body, dt: number) {
    const c = this.carrier!, dd = hyp(c.x - b.x, c.y - b.y);
    const t = clamp(dd / 9.5, 0, 1.6) * 0.85, d = this.dir(c.side);
    let tx = c.x + c.vx * t, ty = c.y + c.vy * t;
    // the last ones back keep the play in front of them
    if (b.role === 'S' && dd > 7 && (b.x - c.x) * d > 0) tx = c.x + d * Math.max(3, dd * 0.55);
    if (dd > 1.4 && dd < 2.3 && b.tryT <= 0 && b !== this.me && (b.x - c.x) * d < 0.4 && rnd() < dt * 1.5) return this.lunge(b);
    if (b !== this.me && dd < 5) b.vx *= 1;
    this.go(b, tx - b.x, ty - b.y, 1, dt);
  }
  private defend(b: Body, dt: number) {
    const c = this.carrier, q = this.passer, d = this.dir(this.poss);
    if (c && (this.runner || !this.scrimmage || c !== q)) { if (b.read <= 0 || !this.scrimmage) return this.chase(b, dt); }
    const j = b.job;
    if (!j || !this.scrimmage) return c ? this.chase(b, dt) : this.go(b, 0, 0, 1, dt);
    const qx = c ? c.x : this.ball.x, qy = c ? c.y : this.ball.y;
    if (j.t === 'rush') {
      if (!c) return this.go(b, 0, 0, 1, dt);
      const wide = Math.abs(b.y - qy) > 2 && Math.abs(b.x - qx) > 2.5 ? (b.y > qy ? 1.4 : -1.4) : 0;
      return this.go(b, qx - b.x, qy + wide - b.y, b.role === 'DL' ? 0.95 : 1.06, dt);
    }
    if (j.t === 'spy') return this.to(b, this.snapX + d * 3.6, qy + (b.hy - qy) * 0.45, 0.8, dt);
    if (j.t === 'man') {
      const r = this.bodies.find((o) => o.elig === j.on && o.side === this.poss);
      if (!r) return;
      // a step behind every change of direction; better cover men read it sooner
      const k = 1 - Math.exp(-dt * (2.4 + b.who.skl * 0.034) * this.sharp(b.side) ** 1.5); b.lagx += (r.vx - b.lagx) * k; b.lagy += (r.vy - b.lagy) * k;
      const deep = (r.x - this.snapX) * d, cush = this.call.press || deep > 8 ? 0.7 : 2.6;
      const tx = r.x + b.lagx * 0.32 + d * cush, ty = r.y + b.lagy * 0.32 + (MID - r.y > 0 ? 0.5 : -0.5);
      return this.go(b, tx - b.x, ty - b.y, clamp(hyp(tx - b.x, ty - b.y) / 1.3, 0.15, 1), dt);
    }
    const zx = clamp(this.snapX + d * j.dx, 4, 116);
    let tx = zx, ty = j.y, best = j.r;
    for (const r of this.bodies) if (r.elig >= 0 && r.side === this.poss && r.route.length) { const fx = r.x + r.vx * 0.35, fy = r.y + r.vy * 0.35, dd = hyp(fx - zx, fy - j.y); if (dd < best) { best = dd; const w = j.dx > 13 ? 0.75 : 0.62; tx = zx + (fx - zx) * w; ty = j.y + (fy - j.y) * w; if (j.dx > 13) tx = d > 0 ? Math.max(tx, fx + 2.5) : Math.min(tx, fx - 2.5); } }
    this.to(b, tx, ty, 0.93, dt);
  }
  private kickThink(b: Body, dt: number, ctl: Ctl) {
    const k = this.kick, ball = this.ball, d = this.dir(k.by), left = (1 - ball.u) * ball.T;
    if (k.type === 'fg' || k.type === 'xp') { if (b.side !== k.by && this.liveT < 0.5) return this.go(b, ball.x0 - b.x, ball.y0 - b.y, 0.7, dt); return this.go(b, 0, 0, 1, dt); }
    const short = Math.abs(ball.tx - ball.x0) < 24;
    if (b.role === 'RET') {
      if (b === this.me && ctl.act && left > 0.25 && k.type === 'punt') { this.fair = !this.fair; this.ev('fair'); }
      if (b === this.me && (ctl.mx || ctl.my)) return this.go(b, ctl.mx, ctl.my, 1, dt);
      return this.to(b, ball.tx, ball.ty, 1, dt);
    }
    if (b.side === k.by) {
      if (b === this.me && (ctl.mx || ctl.my)) return this.go(b, ctl.mx, ctl.my, 1, dt);
      if (b.role === 'K') return this.to(b, k.type === 'punt' ? b.hx + d * 6 : ball.x0 + d * 14, b.y + (ball.ty - b.y) * 0.3, 0.6, dt);
      if (b.role === 'OL' && this.liveT < 1.2) return this.go(b, 0, 0, 1, dt);
      if (short) return this.to(b, ball.tx, ball.ty, 1, dt);
      // stay in lanes, squeeze as they get close
      const gap = Math.abs(ball.tx - b.x), sq = clamp(1 - gap / 40, 0, 0.75);
      const hold = hyp(b.x - ball.tx, b.y - ball.ty) < 3.5;
      return hold ? this.go(b, 0, 0, 1, dt) : this.go(b, ball.tx - d * 2.5 - b.x, b.hy + (ball.ty - b.hy) * sq - b.y, 0.96, dt);
    }
    // the wall: drop, then turn and meet someone
    if (short) return this.to(b, ball.tx, ball.ty, 1, dt);
    let t: Body | null = null, bd = 9;
    for (const o of this.bodies) if (o.side === k.by && !o.eng && o.immune <= 0 && o.st === 'up' && o.role !== 'K') { const dd = hyp(o.x - b.x, o.y - b.y); if (dd < bd) { bd = dd; t = o; } }
    if (b.role === 'DL') return this.to(b, k.type === 'punt' ? this.snapX + d * (4 + this.liveT * 5) : b.hx, b.hy, 0.7, dt);
    if (t && (this.liveT > 1.1 || bd < 3)) return this.to(b, t.x + (ball.tx - t.x) * 0.06, t.y, 0.95, dt);
    this.to(b, ball.tx - d * (b.hx * d > (this.los + d * 20) * d ? 12 : 20), b.hy + (ball.ty - b.hy) * 0.35, 0.85, dt);
  }

  private aiPass(b: Body, dt: number) {
    const d = this.dir(b.side), h = this.o.hard;
    if (this.isRun) return this.go(b, 0, 0, 1, dt);
    this.aiT -= dt;
    // drift back, then slide away from the nearest free rusher
    let hot: Body | null = null, hd = 6;
    for (const o of this.bodies) if (o.side !== b.side && !o.eng && o.st === 'up') { const dd = hyp(o.x - b.x, o.y - b.y); if (dd < hd) { hd = dd; hot = o; } }
    if (this.liveT < 0.75) this.go(b, -d, 0, 0.5, dt);
    else if (hot && hd < 4.2) { const ax = b.x - hot.x, ay = b.y - hot.y; this.go(b, ax * 0.25 + (hd < 2.4 ? d * 0.8 : 0), (Math.abs(ay) < 0.3 ? (b.y > MID ? -1 : 1) : ay) * 1.2, 0.85, dt); } else this.go(b, 0, 0, 1, dt);
    if (this.aiT > 0 || this.liveT < 0.95) return;
    this.aiT = 0.14 + (1 - b.who.skl / 100) * 0.16;
    let best: Body | null = null, bs = -1e9, bp: [number, number] = [0, 0], bz = false;
    for (const r of this.bodies) {
      if (r.elig < 0 || r.side !== b.side || !r.route.length) continue;
      const deep0 = (r.x - this.snapX) * d; if (r.wp === 0 && r.route.length > 1 && deep0 < 5 && this.liveT < 1.7) continue;
      const zip = hyp(r.x - b.x, r.y - b.y) < 24, p = this.lead(r, zip), dist = hyp(p[0] - b.x, p[1] - b.y);
      if (dist > 32 + b.who.pow * 0.28 || p[0] < 1.5 || p[0] > 118.5) continue;
      const T = dist / (zip ? 27 : 19);
      let open = 9;
      for (const o of this.bodies) if (o.side !== b.side && o.st !== 'down') {
        open = Math.min(open, hyp(o.x + o.vx * T * 0.75 - p[0], o.y + o.vy * T * 0.75 - p[1]));
        // anyone standing in the lane
        const u = clamp(((o.x - b.x) * (p[0] - b.x) + (o.y - b.y) * (p[1] - b.y)) / (dist * dist), 0, 1); if (zip && u > 0.15 && u < 0.92) open = Math.min(open, hyp(o.x - b.x - (p[0] - b.x) * u, o.y - b.y - (p[1] - b.y) * u) * 1.5 + 0.2);
      }
      const gain = (p[0] - this.snapX) * d, need = (this.first - this.snapX) * d;
      const s = Math.min(open, 5) * 1.5 + clamp(gain, -4, 24) * 0.085 + (gain >= need ? 0.8 : 0) - dist * 0.03 + gauss() * (1.3 - b.who.skl / 100) * 1.4 * (1.25 - h * 0.35);
      if (s > bs) { bs = s; best = r; bp = p; bz = zip; }
    }
    const want = 8.3 - this.liveT * 1.05 - (hot && hd < 3 ? 1.6 : 0);
    if (best && bs > want) return this.throwTo(bp[0], bp[1], bz, 1.05 / this.sharp(b.side) ** 2);
    if (hot && hd < 2.6 && this.liveT > 2.2) {
      if (b.who.spd > 58 || rnd() < 0.35) { this.runner = true; for (const o of this.bodies) if (o.side !== b.side) o.read = 0.15 + rnd() * 0.3; this.ev('scramble'); } else if (rnd() < 0.5) { this.throwTo(clamp(b.x + d * 14, 4, 116), b.y > MID ? W + 3 : -3, true); this.target = null; }
    }
    if (this.liveT > 5.5) { this.runner = true; }
  }
  private aiCarry(b: Body, dt: number) {
    const d = this.dir(b.side);
    if (this.ownEz && !this.scrimmage && (b.side === 0 ? b.x < 10 : b.x > 110)) {
      const close = this.bodies.some((o) => o.side !== b.side && hyp(o.x - b.x, o.y - b.y) < 17);
      if (close || (b.side === 0 ? b.x < 6 : b.x > 114)) { if (this.ball.kick) this.whistle('Touchback', () => this.newSeries(b.side, b.side === 0 ? 35 : 85)); if (this.phase !== 'live') return; }
    }
    this.aiT -= dt;
    if (this.aiT <= 0) {
      this.aiT = 0.1;
      let best = 0, bs = -1e9;
      // before the line, aim for the hole that was called
      const pre = this.handed && this.scrimmage && (this.snapX + d * 1 - b.x) * d > 0;
      if (pre) { const gy = clamp(this.losY + (this.play.gap ?? 0), 3, W - 3), gx = this.snapX + d * 1.5; best = Math.atan2(gy - b.y, (gx - b.x) * d); }
      for (let a = -78; a <= 78; a += 13) {
        const r = (a * Math.PI) / 180, ex = b.x + Math.cos(r) * d * 4.5, ey = b.y + Math.sin(r) * 4.5;
        let s = Math.cos(r) * 3.4 - Math.abs(r - this.aiH) * 0.5;
        if (pre) s -= Math.abs(r - best) * 1.6;
        for (const o of this.bodies) {
          if (o.side === b.side) { const dd = hyp(o.x - ex, o.y - ey); if (dd < 1.6 && !o.eng) s -= 0.3; continue; }
          if (o.st === 'down') continue;
          const px = o.x + o.vx * 0.3, py = o.y + o.vy * 0.3, vx = ex - b.x, vy = ey - b.y, u = clamp(((px - b.x) * vx + (py - b.y) * vy) / (vx * vx + vy * vy), 0, 1.6);
          const dd = hyp(px - b.x - vx * u, py - b.y - vy * u);
          if (hyp(px - b.x, py - b.y) < 13) s -= (o.eng ? 2 : 4.4) * Math.exp(-dd / 1.5);
        }
        if (ey < 1.4 || ey > W - 1.4) s -= 5;
        if (s > bs) { bs = s; this.aiH = r; }
      }
    }
    if (b.st === 'juke') return; if (b.st === 'up' && rnd() < dt * 2.2) { const o = this.bodies.find((q) => q.side !== b.side && !q.eng && q.st === 'up' && (q.x - b.x) * d > 0 && hyp(q.x - b.x, q.y - b.y) < 2.2); if (o && rnd() < 0.25 + b.who.skl / 250) { if (rnd() < 0.5) this.spin(b); else this.juke(b, o.y > b.y ? -1 : 1); } }
    this.go(b, Math.cos(this.aiH) * d, Math.sin(this.aiH), 0.95, dt);
  }

  // ---------------------------------------------------------------- bodies meeting
  private separate() {
    const B = this.bodies;
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; if (a.st === 'down' || b.st === 'down' || a.eng === b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy), min = a.side === b.side ? 0.85 : 0.6;
      if (d < min && d > 0.001) { const p = (min - d) * 0.25; const ca = a === this.carrier ? 0.3 : 1, cb = b === this.carrier ? 0.3 : 1; a.x -= (dx / d) * p * ca; a.y -= (dy / d) * p * ca; b.x += (dx / d) * p * cb; b.y += (dy / d) * p * cb; }
    }
  }
  private muscle(b: Body) { const w = b.who, big = w.pos === 'OL' || w.pos === 'DL'; return big ? w.skl * 0.6 + w.pow * 0.4 : w.pow * 0.7 + w.skl * 0.2 + (w.pos === 'LB' || w.pos === 'TE' ? 4 : -4); }
  private free(b: Body) { if (b.eng) { b.eng.eng = null; b.eng = null; } }
  private blocks(dt: number) {
    const cs = this.carrier?.side ?? (this.ball.kick && this.unit !== 'scrimmage' ? this.other(this.kick.by) : this.poss);
    if (this.ball.mode === 'loose') { for (const b of this.bodies) this.free(b); return; }
    for (const b of this.bodies) {
      if (b.side !== cs || b === this.carrier || b.eng || b.st !== 'up') continue;
      if (b.role === 'RET' || (b.role === 'QB' && !this.handed) || (this.ball.mode === 'air' && !this.ball.kick && b.elig >= 0)) continue;
      if (this.scrimmage && b.elig >= 0 && b.route.length && !this.runner) continue;
      for (const o of this.bodies) {
        if (o.side === cs || o.eng || o.immune > 0 || o.st !== 'up') continue;
        if (hyp(o.x - b.x, o.y - b.y) < 1.15) { b.eng = o; o.eng = b; b.engT = o.engT = 0; break; }
      }
    }
    for (const b of this.bodies) {
      const f = b.eng; if (!f || b.side !== cs) continue;
      b.engT += dt; f.engT = b.engT;
      const diff = (this.muscle(f) - this.muscle(b)) / 100, d = this.dir(cs), pass = this.scrimmage && !this.runner && !this.isRun;
      const goal = this.carrier ?? this.ball;
      if (pass) { const gx = goal.x - f.x, gy = goal.y - f.y, m = hyp(gx, gy) || 1, v = clamp(0.75 + diff * 3, -0.6, 2.2); b.vx = f.vx = (gx / m) * v; b.vy = f.vy = (gy / m) * v; } else { const v = clamp(1.3 - diff * 3 - b.engT * 0.45, -1, 2.2); b.vx = f.vx = d * v; b.vy = f.vy = (f.y > goal.y ? 0.5 : -0.5) * 0.6; }
      // hold them face to face
      const mx = (b.x + f.x) / 2, my = (b.y + f.y) / 2; let ux = f.x - b.x, uy = f.y - b.y; const m = hyp(ux, uy) || 1; ux /= m; uy /= m; const s = 1 - Math.exp(-dt * 8);
      b.x += (mx - ux * 0.55 - b.x) * s; b.y += (my - uy * 0.55 - b.y) * s; f.x += (mx + ux * 0.55 - f.x) * s; f.y += (my + uy * 0.55 - f.y) * s;
      const rate = b.engT < (pass ? 1.1 : 0.66) ? 0.03 : clamp((pass ? 0.42 : 0.5) + diff * 1.5 + (pass ? this.liveT * 0.09 : 0) + (f.who.trait === 'motor' ? 0.22 : 0) - (b.who.trait === 'wall' ? 0.16 : 0), 0.08, 1.8);
      if (rnd() < rate * dt || hyp(b.x - f.x, b.y - f.y) > 2.2) { b.eng = f.eng = null; f.immune = 1.1; b.st = 'stun'; b.t = 0.55; }
    }
  }
  /** the player's blocked defender fights off the block (tap the tackle button) */
  shed() { const m = this.me; if (m?.eng && this.poss !== this.o.user && this.phase === 'live') { if (rnd() < 0.2 + (this.muscle(m) - this.muscle(m.eng)) / 180) { const b = m.eng; this.free(m); m.immune = 1.2; b.st = 'stun'; b.t = 0.6; this.ev('shed', { x: m.x, y: m.y }); } else this.ev('grunt'); return true; } return false; }

  private tackles() {
    const c = this.carrier; if (!c) return;
    for (const o of this.bodies) {
      if (o.side === c.side || o.st === 'down' || o.st === 'stun' || o.tryT > 0) continue;
      const dd = hyp(o.x - c.x, (o.y - c.y) * 0.95), reach = (o.st === 'dive' ? 1.45 : o.eng ? 0.8 : 1.0) + (o === this.me ? 0.2 : 0);
      if (dd > reach) continue;
      const qb = c === this.passer && !this.runner;
      let p = 0.76 + (o.who.skl * 0.5 + o.who.pow * 0.5 - c.who.pow * 0.6 - c.who.skl * 0.25 - 12) / 170;
      if (c.st === 'spin') p -= 0.46; if (c.st === 'juke') p -= 0.4; if (c.arm > 0 && o.st !== 'dive') p -= 0.34 + (c.who.pow - 60) * 0.004; if (c.who.trait === 'truck') p -= 0.1; if (c.who.trait === 'slippery' && c.st !== 'up') p -= 0.12; if (o.who.trait === 'hitter') p += 0.1; if (this.hot(c)) p -= 0.06; if (this.hot(o)) p += 0.07; if (o.eng) p *= 0.22; if (o.st === 'dive') p -= 0.06; if (o === this.me) p += 0.14; if (qb) p += 0.12;
      const crowd = this.bodies.filter((q) => q.side === o.side && q !== o && hyp(q.x - c.x, q.y - c.y) < 1.8).length; p += crowd * 0.12;
      if (c.side === this.o.user) p += -0.09 + this.o.hard * 0.34; else if (this.o.user >= 0) p += 0.17 - this.o.hard * 0.3;
      if (rnd() < p) return this.down1(o);
      o.tryT = 0.9; if (!o.eng) { o.st = o.st === 'dive' ? 'down' : 'stun'; o.t = 0.85; }
      c.vx *= 0.72; c.vy *= 0.72; this.ev('broke', { x: c.x, y: c.y, side: c.side });
    }
  }
  private down1(o: Body) {
    const c = this.carrier!, d = this.dir(c.side);
    this.ev('hit', { x: c.x, y: c.y, side: o.side, who: o.who });
    this.addMud(c.x, c.y, 0.16); this.addMud(c.x + 1, c.y, 0.08); this.addMud(c.x - 1, c.y, 0.08); this.addMud(c.x, c.y + 2, 0.06); this.addMud(c.x, c.y - 2, 0.06);
    const dove = o.st === 'dive';
    const px = c.vx * 0.55 + o.vx * 0.4, py = c.vy * 0.5 + o.vy * 0.4; c.st = 'down'; c.t = 9; o.st = 'down'; o.t = 9; c.vx = px; c.vy = py; o.vx = px * 0.9; o.vy = py * 0.9; if (Math.abs(px) > 1) c.face = px > 0 ? 1 : -1; c.mud = Math.min(1, c.mud + 0.08 + this.mudAt(c.x, c.y) * 0.2); o.mud = Math.min(1, o.mud + 0.06); o.who.tkl = (o.who.tkl ?? 0) + 1;
    if (rnd() < 0.011 + this.wet * 0.008 + (dove ? 0.005 : 0) + (o.who.trait === 'hitter' ? 0.022 : 0) && this.toGoal(c.x, c.side) > 2) {
      this.ev('fumble', { x: c.x, y: c.y, side: c.side, who: c.who });
      this.free(c); this.carrier = null; c.t = 1.4; o.t = 1.1; const a = rnd() * 6.28;
      Object.assign(this.ball, { mode: 'loose', vx: c.vx * 0.4 + Math.cos(a) * 3, vy: c.vy * 0.3 + Math.sin(a) * 3, vz: 4, z: 1, kick: false }); this.fumbler = c.side; return;
    }
    // falls forward
    const x = clamp(c.x + d * 0.5, 0.5, 119.5);
    this.stopAt(c, x, c.y, o);
  }
  private fumbler: Side | null = null;

  // ---------------------------------------------------------------- the ball
  private fly(dt: number) {
    const b = this.ball, c = this.carrier;
    if (b.mode === 'held' && c) { b.x = c.x + c.face * 0.35; b.y = c.y + 0.05; b.z = c.st === 'down' ? 0.3 : 1.1; return; }
    if (b.mode === 'loose') {
      b.vz -= 16 * dt; b.z += b.vz * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) * 0.45; if (b.vz < 0.6) b.vz = 0; const mud = this.mudAt(b.x, b.y), f = 0.72 - mud * 0.3; b.vx *= f; b.vy *= f; if (b.vz > 0) { b.vy += gauss() * 1.2; } }
      if (b.vz === 0 && b.z === 0) { b.vx *= Math.exp(-dt * 2); b.vy *= Math.exp(-dt * 2); }
      if (this.phase !== 'live') return;
      const pk = b.kick;
      if (b.y < 0 || b.y > W) return pk ? this.kickOut() : this.looseOut();
      if (b.x < 0 || b.x > 120) return pk ? this.whistle('Touchback', () => this.newSeries(this.other(this.kick.by), this.kick.by === 1 ? 35 : 85)) : this.looseOut();
      for (const o of this.bodies) {
        if (o.st === 'down' || o.st === 'stun' || b.z > 1.6 || hyp(o.x - b.x, o.y - b.y) > 1.05) continue;
        if (pk) {
          if (o.side === this.kick.by) {
            if (this.kick.type === 'punt') { const gx = b.x, s = this.other(this.kick.by); return this.whistle('Downed', () => this.newSeries(s, clamp(gx, 11, 109))); }
            if (Math.abs(b.x - b.x0) < 10) continue;
            this.ev('recover', { side: o.side, who: o.who, good: true }); const gx = b.x; this.carrier = o; b.mode = 'held';
            return this.whistle(Math.abs(gx - b.x0) < 26 ? 'Onside recovered!' : 'Kick recovered!', () => this.newSeries(o.side, gx));
          }
          return this.take(o);
        }
        if (o.side === this.fumbler) { this.carrier = o; b.mode = 'held'; this.ev('recover', { side: o.side, who: o.who }); return this.stopAt(o, o.x, o.y, null); }
        const t = this.fumbler!; this.stats[t].tos++; this.ev('turnover', { side: o.side, who: o.who, text: 'Fumble recovered' }); return this.take(o);
      }
      return;
    }
    if (b.mode !== 'air') return;
    b.u += dt / b.T;
    const u = b.u; b.x = b.x0 + (b.tx - b.x0) * u; b.y = b.y0 + (b.ty - b.y0) * u; b.z = b.z0 + (1.2 - b.z0) * u + 4 * b.apex * u * (1 - u);
    if (this.phase !== 'live') { if (b.z <= 0) { b.z = 0; b.mode = 'loose'; b.vx = b.vy = b.vz = 0; } return; }
    if (b.kick) {
      const k = this.kick;
      if (k.type === 'fg' || k.type === 'xp') {
        const gx = k.by === 0 ? 120 : 0;
        if ((k.by === 0 && b.x >= gx) || (k.by === 1 && b.x <= gx)) return this.fgDone(Math.abs(b.y - MID) < 3.08 && b.z > 3.3);
        if (b.z <= 0 && u > 0.5) return this.fgDone(false);
        return;
      }
      if (u > 0.55 && b.z < 2.6) for (const o of this.bodies) {
        if (o.st === 'down' || o.side === k.by || o.eng || hyp(o.x - b.x, o.y - b.y) > 1.5) continue;
        const short = Math.abs(b.tx - b.x0) < 24;
        if (rnd() < (short ? 0.55 : 0.02 + this.wet * 0.02)) { b.mode = 'loose'; b.vx = this.dir(o.side) * (short ? 2 : -1); b.vy = gauss() * 4; b.vz = 4; b.kick = true; this.ev('drop', { x: b.x, y: b.y }); return; }
        if (o.role === 'RET' && this.fair && k.type === 'punt') { this.carrier = o; b.mode = 'held'; const gx = o.x; return this.whistle('Fair catch', () => this.newSeries(o.side, clamp(gx, 11, 109))); }
        return this.take(o);
      }
      if (b.z <= 0) { const v = (b.tx - b.x0) / b.T; b.mode = 'loose'; b.z = 0; b.vx = v * 0.42; b.vy = ((b.ty - b.y0) / b.T) * 0.4 + gauss() * 2; b.vz = 5.5; if (Math.abs(b.tx - b.x0) < 20) { b.vz = 8; b.vx = v * 0.55; } this.ev('bounce', { x: b.x, y: b.y }); }
      return;
    }
    // a pass: hands on it
    if (b.z < 2.75 && u > 0.12) {
      const near = this.bodies.filter((o) => !o.tried && o !== this.passer && o.st !== 'down' && o.st !== 'stun' && !o.eng).map((o) => ({ o, d: hyp(o.x - b.x, o.y - b.y) })).sort((a, z) => a.d - z.d);
      for (const { o, d } of near) {
        const jump = o.jump > 0;
        if (o.side !== this.poss) {
          if (d > (jump ? 1.75 : 1.0) || b.z > (jump ? 2.75 : 2.3)) continue;
          o.tried = true;
          const fast = b.zip && u < 0.8 ? 0.55 : 1, int = (jump ? 0.3 : 0.09 + (o.who.skl - 50) * 0.002 + (d < 0.6 ? 0.05 : 0)) * (o.who.trait === 'hawk' ? 1.7 : 1) * fast * (o.role === 'DL' ? 0.3 : 1), r = rnd();
          if (r < int) { this.stats[this.poss].tos++; o.who.int = (o.who.int ?? 0) + 1; this.ev('int', { side: o.side, who: o.who, x: o.x, y: o.y }); return this.take(o); }
          if (r < int + (jump ? 0.5 : 0.2 + (o.who.skl - 50) * 0.003) * fast) { b.mode = 'loose'; b.vx = gauss() * 4; b.vy = gauss() * 4; b.vz = 5; this.ev('swat', { side: o.side, who: o.who, x: o.x, y: o.y }); return this.whistle(`Broken up by ${last(o.who)}`, () => this.nextDown(this.snapX), true); }
        } else if (o.elig >= 0) {
          if (d > (o.st === 'dive' ? 1.9 : 1.35) || b.z > 2.6 || (u < 0.72 && o !== this.target)) continue;
          if (u < 0.9 && d > 0.7) continue;
          o.tried = true;
          const mine = this.o.user === -1 ? 0 : o.side === this.o.user ? 0.04 - this.o.hard * 0.06 : -0.09 + this.o.hard * 0.16, tight = o.who.trait === 'glue' ? 0.5 : 1; let p = 0.93 + mine + (o.who.skl - 60) * 0.0028 - (d > 0.9 ? 0.1 : 0) - this.wet * 0.05 - (o.st === 'dive' ? 0.12 : 0);
          let foe: Body | null = null;
          for (const q of this.bodies) if (q.side !== o.side && q.st !== 'down') { const dq = hyp(q.x - o.x, q.y - o.y); if (dq < 1.3) { p -= 0.24 * tight; foe = q; } else if (dq < 2.2) { p -= 0.07 * tight; foe ??= q; } }
          if (rnd() < p) {
            const st = this.stats[this.poss]; st.comp++; this.ev('catch', { x: o.x, y: o.y, side: o.side, who: o.who });
            const lay = o.st === 'dive'; this.take(o);
            if (lay && this.canStop()) this.stopAt(o, o.x, o.y, null);
            return;
          }
          b.mode = 'loose'; b.vx = gauss() * 3; b.vy = gauss() * 3; b.vz = 3; this.ev('drop', { x: o.x, y: o.y });
          return this.whistle(foe ? `Broken up by ${last((foe as Body).who)}` : `Dropped by ${last(o.who)}`, () => this.nextDown(this.snapX), true);
        }
      }
    }
    if (b.z <= 0 || b.y < -4 || b.y > W + 4) { b.z = Math.max(0, b.z); b.mode = 'loose'; b.vx = (b.tx - b.x0) / b.T * 0.3; b.vy = (b.ty - b.y0) / b.T * 0.3; b.vz = 3; this.whistle('Incomplete', () => this.nextDown(this.snapX), true); }
  }
  private canStop() { return this.phase === 'live'; }
  /** someone has it and is off */
  private take(o: Body) {
    this.free(o); this.carrier = o; this.ball.mode = 'held'; this.runner = true; this.aiT = 0; this.aiH = 0; o.st = o.st === 'dive' ? 'dive' : 'up';
    this.gotAt = o.x;
    this.ownEz = o.side === 0 ? o.x < 10 : o.x > 110;
    if (o.side !== this.poss) { this.poss = o.side; this.scrimmage = false; for (const b of this.bodies) this.free(b); }
    for (const b of this.bodies) if (b.side !== o.side) b.read = 0.05 + rnd() * 0.2;
    this.gas = 1; this.pickMe(); this.ev('take', { side: o.side, who: o.who });
  }
  private gotAt = 0;

  private lines() {
    const c = this.carrier; if (!c) return;
    if (this.laid && c.st !== 'dive') { this.laid = false; if (this.toGoal(c.x + this.dir(c.side) * 0.6, c.side) > 0) { c.st = 'down'; c.t = 9; return this.stopAt(c, c.x, c.y, null); } }
    const g = this.toGoal(c.x + this.dir(c.side) * 0.3, c.side);
    if (!(c.side === 0 ? c.x < 10 : c.x > 110)) this.ownEz = false;
    if (g <= 0 && c.y > -0.2 && c.y < W + 0.2) return this.touchdown(c);
    if (c.y < 0.2 || c.y > W - 0.2) { c.y = clamp(c.y, 0, W); this.running = false; this.oob = true; return this.stopAt(c, c.x, c.y, null); }
    if (c.x < 0.3 || c.x > 119.7) return this.stopAt(c, c.x, c.y, null);
  }
  private oob = false;

  // ---------------------------------------------------------------- the whistle
  private whistle(text: string, next: () => void, stop = true) {
    if (stop) this.running = false;
    this.phase = 'dead'; this.phaseT = 0; this.result = text; this.rest = 1.35; this.after = next; this.ran = 0; this.aiming = null;
    for (const b of this.bodies) this.free(b);
    this.ev('whistle', { text });
  }
  private stat(c: Body, x: number) {
    const gain = Math.round((x - this.snapX) * this.dir(c.side)), st = this.stats[c.side], q = this.passer;
    if (this.thrown) { st.pass += gain; c.who.yds = (c.who.yds ?? 0) + gain; if (q) q.who.yds = (q.who.yds ?? 0) + gain; } else { st.rush += gain; c.who.yds = (c.who.yds ?? 0) + gain; }
    st.yds += gain; return gain;
  }
  private stopAt(c: Body, x: number, y: number, by: Body | null) {
    const oob = this.oob; this.oob = false;
    const s = c.side, own = s === 0 ? x < 10 : x > 110;
    this.spotY = clamp(y, 21, 32.3);
    if (this.twoPt) { this.twoPt = false; return this.whistle('No good', () => this.setKickoff(s === this.patBy ? s : this.patBy), true); }
    if (own) {
      if (this.ownEz || !this.scrimmage) return this.whistle('Touchback', () => this.newSeries(s, s === 0 ? 35 : 85));
      // caught behind their own line
      const o = this.other(s); this.add(o, 2); this.ev('safety', { side: o });
      return this.whistle('Safety!', () => this.scored(() => this.setKickoff(s)));
    }
    if (!this.scrimmage || (this.unit !== 'scrimmage')) {
      const n = Math.round((x - this.gotAt) * this.dir(s));
      return this.whistle(this.unit === 'scrimmage' ? `Ball to ${this.teams[s].club.name}` : `${last(c.who)} brings it back ${Math.max(0, n)}`, () => this.newSeries(s, clamp(x, 11, 109)));
    }
    const sack = c === this.passer && (x - this.snapX) * this.dir(s) < 0 && !this.handed;
    const gain = this.stat(c, x);
    if (sack && by) { this.stats[this.other(s)].sacks++; this.ev('sack', { side: by.side, who: by.who, x, y }); }
    const text = sack ? `Sacked by ${by ? last(by.who) : 'the line'}` : gain > 0 ? `${last(c.who)} for ${gain}` : gain === 0 ? 'No gain' : `Loss of ${-gain}`;
    if (gain >= 18) this.ev('big', { side: s, n: gain });
    this.whistle(text, () => this.nextDown(x), oob);
    if (!oob) this.running = true;
  }
  private patBy: Side = 0; private rest = 1.3;
  private touchdown(c: Body) {
    c.st = 'cheer'; c.t = 9; for (const b of this.bodies) if (b.side === c.side && rnd() < 0.6) { b.st = 'cheer'; b.t = 9; }
    const s = c.side;
    if (this.twoPt) { this.twoPt = false; if (s === this.patBy) { this.add(s, 2); this.ev('two', { side: s }); return this.whistle('Two points!', () => this.scored(() => this.setKickoff(s))); } return this.whistle('No good', () => this.setKickoff(this.patBy)); }
    if (this.scrimmage && this.unit === 'scrimmage') this.stat(c, s === 0 ? 110 : 10);
    c.who.tds = (c.who.tds ?? 0) + 1;
    if (this.thrown && this.scrimmage && this.passer) this.passer.who.tds = (this.passer.who.tds ?? 0) + 1;
    this.add(s, 6); this.poss = s; this.patBy = s;
    this.ev('td', { side: s, who: c.who, x: c.x, y: c.y });
    this.scorer = c; this.whistle('Touchdown!', () => this.scored(() => { this.phase = 'pat'; this.phaseT = 0; this.ev('pat'); if (this.o.user < 0) this.pat(this.aiTwo()); }));
  }
  /** after a touchdown: one kick, or one play for two */
  pat(two: boolean) {
    if (this.phase !== 'pat') return;
    const s = this.poss = this.patBy; this.spotY = MID; this.down = 1; this.running = false;
    this.los = s === 0 ? 108 : 12; this.first = s === 0 ? 110 : 10;
    if (two) { this.twoPt = true; this.toHuddle(); } else { this.los = s === 0 ? 100 : 20; this.setPlaceKick('xp'); }
  }
  private fgDone(good: boolean) {
    const k = this.kick, s = k.by, n = Math.round(this.kickYards());
    if (k.type === 'xp') { if (good) this.add(s, 1); this.ev(good ? 'good' : 'nogood', { side: s, n: 1 }); return this.whistle(good ? 'Extra point is good' : 'Extra point missed', () => this.scored(() => this.setKickoff(s))); }
    if (good) this.add(s, 3); this.ev(good ? 'good' : 'nogood', { side: s, n: 3 });
    const spot = clamp(this.los - this.dir(s) * 7, 30, 90);
    this.whistle(good ? `${n} yards, good!` : `No good from ${n}`, () => good ? this.scored(() => this.setKickoff(s)) : this.newSeries(this.other(s), this.toGoal() < 20 ? (s === 0 ? 90 : 30) : spot));
  }
  private kickOut() {
    const k = this.kick, r = this.other(k.by), x = this.ball.x;
    this.whistle('Out of bounds', () => this.newSeries(r, k.type === 'kickoff' ? (r === 0 ? 50 : 70) : clamp(x, 11, 109)));
  }
  private looseOut() { const s = this.fumbler!, x = clamp(this.ball.x, 11, 109); if (this.scrimmage) this.whistle('Out of bounds', () => this.nextDown(x)); else this.whistle('Out of bounds', () => this.newSeries(s, x)); }
  private add(s: Side, n: number) { this.score[s] += n; while (this.line[s].length < this.q) { this.line[0].push(0); this.line[1].push(0); } this.line[s][this.q - 1] += n; }
  private scored(next: () => void) { if (this.overtime) return this.finish(); next(); }

  private nextDown(x: number) {
    if (this.twoPt) { this.twoPt = false; return this.setKickoff(this.patBy); }
    const s = this.poss, d = this.dir(s);
    this.los = clamp(x, 10.5, 109.5);
    if ((this.los - this.first) * d >= -0.05) { this.stats[s].first++; this.down = 1; this.setFirst(); this.ev('first', { side: s }); } else if (this.down === 4) {
      this.ev('downs', { side: this.other(s) }); return this.newSeries(this.other(s), this.los);
    } else this.down++;
    this.step2();
  }
  private setFirst() { this.first = this.poss === 0 ? Math.min(110, this.los + 10) : Math.max(10, this.los - 10); }
  newSeries(s: Side, x: number) {
    this.poss = s; this.los = clamp(x, 10.8, 109.2); this.down = 1; this.setFirst(); this.running = false; this.fumbler = null;
    this.ev('series', { side: s }); this.step2();
  }
  private step2() { if (this.clock <= 0) return this.quarterOver(); this.toHuddle(); }
  private quarterOver() {
    this.running = false;
    if (this.q === 2) { this.phase = 'half'; this.phaseT = 0; this.ev('half'); if (this.o.user < 0) this.second(); return; }
    if (this.q >= 4) {
      if (this.score[0] !== this.score[1]) return this.finish();
      this.q++; this.overtime = true; this.clock = this.o.quarter; this.timeouts = [2, 2]; this.line[0].push(0); this.line[1].push(0);
      if (this.q > 6 && !this.o.mustWin) return this.finish();
      this.ev('ot'); return this.setKickoff(rnd() < 0.5 ? 0 : 1);
    }
    this.q++; this.clock = this.o.quarter; this.ev('quarter', { n: this.q }); this.toHuddle();
  }
  second() { if (this.phase !== 'half') return; this.q = 3; this.clock = this.o.quarter; this.timeouts = [3, 3]; this.setKickoff(this.secondKick); }
  private finish() { this.phase = 'final'; this.phaseT = 0; this.ev('final'); }

  // ---------------------------------------------------------------- skipping
  /** play out the rest of this possession on paper */
  skipDrive() {
    if (this.phase !== 'huddle' && this.phase !== 'set') return;
    const s = this.poss, e = this.other(s), sq = (t: Side, a: number, b: number) => this.teams[t].squad.slice(a, b).reduce((n, p) => n + p.spd + p.pow + p.skl, 0) / ((b - a) * 3);
    const edge = (sq(s, 0, 11) - sq(e, 11, 22)) / 100, g = this.toGoal(), nearer = (70 - g) / 100;
    const td = clamp(0.24 + edge * 0.9 + nearer * 0.6, 0.05, 0.85), fg = clamp(0.17 + nearer * 0.25, 0.05, 0.4), to = 0.12;
    const used = Math.min(this.clock, this.o.quarter * (0.22 + rnd() * 0.3)); this.clock -= used; this.running = false;
    const r = rnd(); this.twoPt = false;
    if (r < td) { this.add(s, 7); this.ev('td', { side: s, text: 'skip' }); this.stats[s].yds += Math.round(g); return this.whistle(`${this.teams[s].club.name} touchdown`, () => this.scored(() => this.clock <= 0 ? this.quarterOver() : this.setKickoff(s))); }
    if (r < td + fg) { this.add(s, 3); this.ev('good', { side: s, n: 3 }); this.stats[s].yds += Math.round(g * 0.6); return this.whistle(`${this.teams[s].club.name} field goal`, () => this.scored(() => this.clock <= 0 ? this.quarterOver() : this.setKickoff(s))); }
    if (r < td + fg + to) { this.stats[s].tos++; const x = clamp(this.los + this.dir(s) * rnd() * 25, 15, 105); return this.whistle('Turnover!', () => this.newSeries(e, x)); }
    const x = clamp(this.los + this.dir(s) * (10 + rnd() * 20 + 38), 15, 105); this.stats[s].yds += 14; this.whistle('Punted away', () => this.newSeries(e, x));
  }
}

/** a whole game on paper, for the rest of the league */
export function paperScore(offA: number, defA: number, offB: number, defB: number, homeEdge = 1.5): [number, number] {
  const drives = 9, one = (o: number, d: number) => { let n = 0; const e = (o - d) / 100; for (let i = 0; i < drives; i++) { const r = rnd(); if (r < 0.23 + e * 0.95) n += rnd() < 0.94 ? 7 : 6; else if (r < 0.4 + e * 0.7) n += 3; } return n; };
  let a = one(offA + homeEdge, defB), b = one(offB, defA + homeEdge);
  if (a === b) { if (rnd() < 0.5) a += 3; else b += 3; }
  return [a, b];
}
