import { BODIES, unpackLoadout } from '../loadout.ts';
import { ARENA, inGoal, KICKOFFS, PADS, type Team } from './arena.ts';
import { Ball, BALL } from './ball.ts';
import { Car, noInput, type Input } from './car.ts';
import { applyMut, asMut, MUT_BALL, MUT_GRAVITY, NO_MUT, PHYS, type Mutators } from './mutators.ts';
import { freshHeat, HEAT, type Heat } from './heat.ts';
import { rng, V3 } from './math.ts';
import { BA, BH, BS, CS, K, RSArena, spinIn, spinOut, vecIn, vecOut } from './rocketsim.ts';

/**
 * One match: the cars, the ball, the 34 boost pads, the clock and the rules (kickoff countdown,
 * goals, golden-goal overtime, demolitions and respawns, stats). Fixed 120 Hz ticks like the real
 * game. The physics is RocketSim itself (see rocketsim.ts): every tick the inputs go in, one
 * RocketSim tick runs (cars, ball, wheels, contacts, bumps and demos, boost pads, respawns), and the
 * cars and the ball come back out into the plain objects the renderer, the bots and the HUD read.
 * The online host runs the rules (`authority`); a client runs the same physics to predict, and takes
 * the score, clock and phase from the host's snapshots, which carry RocketSim's whole state.
 */

export const TICK = 1 / 120;
/** how long a goal replay runs (the director in game.ts fits its cuts into this) */
export const REPLAY_T = 7;
/** how long the OVERTIME banner stays up, fade included (s): the countdown starts after it */
export const OT_BANNER = 3;

export type Phase = 'countdown' | 'play' | 'goal' | 'replay' | 'end';
export const PHASES: Phase[] = ['countdown', 'play', 'goal', 'replay', 'end'];

export interface Player {
  name: string;
  team: Team;
  bot: boolean;
  /** bot skill 0..1 */
  skill: number;
  /** paint (hex) */
  color: number;
  /** the rest of the car's look (loadout.ts packPaint): only drawn, never simulated */
  paint?: number;
  /** the player's ratings [1v1, 2v2, 3v3, 4v4] (career.ts), for rating the match */
  rt?: number[];
  /** who drives it: 'local', a peer id, or 'bot' */
  owner: string;
}

export interface Stats {
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  demos: number;
  touches: number;
  score: number;
}
/** what makes a perfect hit: the ball's centre this close to the car's centre line (side) and
 * between these heights over its origin (front bumper to the leading edge of the bonnet), closing
 * at least this fast (only marked: it changes nothing about the ball) */
export const PERFECT = { SIDE: 24, LOW: -10, HIGH: 95, CLOSING: 1500 };
const tA = new V3();
const tB = new V3();
/** the ball's way ahead is noted every this many ticks (World.ahead) */
export const AHEAD = 4;
const tV = new V3();
const tC = new V3();
const tD = new V3();

const newStats = (): Stats => ({ goals: 0, assists: 0, saves: 0, shots: 0, demos: 0, touches: 0, score: 0 });

export type WEvent =
  | { t: 'hit'; car: number; power: number }
  | { t: 'perfect'; car: number; speed: number }
  | { t: 'goal'; team: Team; scorer: number; assist: number; speed: number; x: number; y: number; z: number }
  | { t: 'demo'; by: number; car: number; x: number; y: number; z: number }
  | { t: 'pad'; car: number; pad: number }
  | { t: 'jump'; car: number }
  | { t: 'dodge'; car: number }
  | { t: 'reset'; car: number }
  | { t: 'bounce'; speed: number }
  | { t: 'bump'; car: number; power: number }
  | { t: 'count'; n: number }
  | { t: 'go' }
  | { t: 'save'; car: number }
  | { t: 'shot'; car: number }
  /** points the way the arena game hands them out (shown as a pop-up for that player) */
  | { t: 'award'; car: number; what: string; pts: number }
  | { t: 'end' }
  | { t: 'overtime' }
  /** Heatseeker: the ball locked on (a touch) or turned round off a backboard; dir is the goal it's after */
  | { t: 'heat'; dir: number; speed: number; hits: number; why: 'touch' | 'wall'; car: number };

/** soccar: the usual game; heat: Heatseeker (the ball homes on a goal after every touch) */
export type GameMode = 'soccar' | 'heat';

export interface MatchOpts {
  minutes: number;
  /** free play: no clock, no kickoff countdown after goals */
  freeplay: boolean;
  unlimitedBoost: boolean;
  mode: GameMode;
  /** the match's mutators (gravity, the ball, boost) */
  mut: Mutators;
}

export class World {
  cars: Car[] = [];
  players: Player[] = [];
  stats: Stats[] = [];
  ball = new Ball();
  /** seconds until each pad is back (0 = live) */
  pads = new Float32Array(PADS.length);
  score: [number, number] = [0, 0];
  clock = 300;
  overtime = false;
  /** extra seconds before the next kickoff's countdown (the OVERTIME banner) */
  private otWait = 0;
  private padSt: Float64Array | null = null;
  /** dev mode (the passcode): these cars get a 200 tank and strong aerials (DEV) */
  readonly devCars = new Set<number>();
  /** each dev car's second tank (0…101): the boost over what RocketSim's own tank holds */
  devTank: number[] = [];
  private devPre: { boost: number; ang: [number, number, number]; jumped: boolean }[] = [];
  /** a dev car's shot in flight: the ball is steered into the other goal until someone else touches it */
  private aim: { team: Team; speed: number; t: number; car: number } | null = null;
  phase: Phase = 'countdown';
  phaseT = 3;
  tick = 0;
  authority = true;
  events: WEvent[] = [];
  /** who touched the ball, most recent first: [car, tick] */
  touches: [number, number][] = [];
  lastGoal: Extract<WEvent, { t: 'goal' }> | null = null;
  seed = 1;
  opts: MatchOpts = { minutes: 5, freeplay: false, unlimitedBoost: false, mode: 'soccar', mut: { ...NO_MUT } };
  /** Heatseeker's state this kickoff, read back from RocketSim's ball every tick (RocketSim steers it) */
  heat: Heat = freshHeat();
  /** which half the ball was served into this kickoff (+1 orange's, −1 blue's) */
  private serve = -1;
  /** Heatseeker's keepers: each team's car (−1 none) that spawns in front of its own goal at every
   * kickoff and every respawn. Picked at the start, changeable through the match (from the next spawn). */
  keepers: [number, number] = [-1, -1];
  get heatOn(): boolean {
    return this.opts.mode === 'heat';
  }
  /** RocketSim's arena and each car's id in it */
  readonly rs = new RSArena();
  private rsId: number[] = [];
  /** our pad k is RocketSim's pad padMap[k] */
  private padMap: number[] = [];
  private st = new Float64Array(CS);
  private prevHit: number[] = [];
  private prevFlags: number[] = [];
  private prevBallVz = 0;
  /** what each car (and the ball) looked like when it last came out of RocketSim: an edit made
   * outside (a teleport, a test's setup) shows as a difference and is sent back in */
  private seen: Float64Array[] = [];
  private seenBall = new Float64Array(9);
  private padActive: boolean[] = [];
  private shotCheck = -99;
  private countShown = 4;
  /** ticks since the clock ran out while the ball was in the air */
  private zeroWait = false;
  /** a shot is on frame toward this team's goal (0/1), else -1 */
  private shotOn: Team | -1 = -1;
  /** whose touch has been credited as the shot now heading in (−1: none) */
  private shooter = -1;
  private touchCtx: ({ aerial: boolean; backwards: boolean; long: boolean; bicycle: boolean; turtle: boolean } | undefined)[] = [];
  private lastTouchPts: number[] = [];
  private lastStyle: number[] = [];
  /** teammates who've celebrated this goal with the scorer */
  private fived = new Set<number>();

  constructor() {
    // match our pad list to RocketSim's by position
    const n = this.rs.padCount();
    const theirs = Array.from({ length: n }, (_, k) => this.rs.padInfo(k));
    this.padMap = PADS.map((p) => {
      let best = 0;
      let bd = Infinity;
      theirs.forEach((q, k) => {
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) {
          bd = d;
          best = k;
        }
      });
      return best;
    });
    this.padActive = PADS.map(() => true);
  }

  addCar(p: Player): number {
    const c = new Car(p.team);
    this.cars.push(c);
    this.players.push(p);
    this.stats.push(newStats());
    this.rsId.push(this.rs.addCar(p.team, BODIES[unpackLoadout(p.color).body].preset));
    this.prevHit.push(-1);
    this.prevFlags.push(0);
    this.seen.push(new Float64Array(16).fill(NaN));
    return this.cars.length - 1;
  }

  /**
   * a car for someone joining a match already on: on its team's back line (the respawn spots, spread
   * out by how many that team has), facing up the field, the tank a kickoff's
   */
  joinCar(p: Player): number {
    const i = this.addCar(p);
    const k = this.players.filter((q) => q.team === p.team).length - 1;
    const xs = [-2304, 2304, -2688, 2688];
    const sx = xs[k % 4] * (p.team === 0 ? 1 : -1);
    const sy = p.team === 0 ? -4608 : 4608;
    const c = this.cars[i];
    c.place(sx, sy, p.team === 0 ? Math.PI / 2 : -Math.PI / 2);
    c.boost = this.opts.unlimitedBoost || this.heatOn ? 100 : 33.3;
    this.devTank[i] = 0;
    this.pushCar(i);
    return i;
  }

  // ------------------------------------------------------------ RocketSim in and out
  /** our car i into RocketSim: where it is, how it's moving and what it has used of its jump and flip, as our
   * object says. What only RocketSim knows (its timers, the wheels' contacts) stays, unless the car was put
   * somewhere else: then it starts afresh there. */
  pushCar(i: number): void {
    const c = this.cars[i];
    const st = this.st;
    this.rs.getCar(this.rsId[i], st);
    const moved = Math.hypot(st[K.pos] + c.pos.x, st[K.pos + 1] - c.pos.y, st[K.pos + 2] - c.pos.z) > 40;
    vecOut(c.pos, st, K.pos);
    vecOut(c.vel, st, K.vel);
    spinOut(c.w, st, K.ang);
    vecOut(c.rot.f, st, K.fwd);
    // (their right is our −left)
    st[K.right] = c.rot.l.x;
    st[K.right + 1] = -c.rot.l.y;
    st[K.right + 2] = -c.rot.l.z;
    vecOut(c.rot.u, st, K.up);
    st[K.boost] = c.boost;
    const f = (v: boolean) => (v ? 1 : 0);
    st[K.onGround] = f(c.onGround);
    st[K.hasJumped] = f(c.jumped);
    st[K.hasDoubleJumped] = f(c.doubleJumped);
    st[K.hasFlipped] = f(c.flipped);
    st[K.airTimeSinceJump] = c.airTimeSinceJump;
    st[K.isFlipping] = f(c.flipping);
    st[K.isJumping] = f(c.jumping);
    st[K.isBoosting] = f(c.boosting);
    st[K.isSupersonic] = f(c.supersonic);
    if (!c.autoFlip) st[K.isAutoFlipping] = st[K.autoFlipTimer] = 0;
    if (!c.supersonic) st[K.supersonicTime] = 0;
    if (!c.jumped) st[K.jumpTime] = st[K.jumpElapsed] = st[K.jumpInactive] = st[K.jumpBlocked] = 0;
    if (!c.flipped) st[K.flipTime] = st[K.flipClock] = 0;
    st[K.isDemoed] = f(c.demoTimer > 0);
    st[K.demoTimer] = Math.max(0, c.demoTimer);
    if (moved) {
      for (let k = 0; k < 4; k++) st[K.wheels + k] = 0;
      st[K.worldContact] = st[K.stickyPrev] = st[K.worldWheels] = st[K.hasLastNormal] = 0;
      st[K.jumpCachedGround] = f(c.onGround);
      st[K.bumpCooldown] = 0;
      this.rs.freshContacts();
    }
    this.rs.setCar(this.rsId[i], st);
    this.remember(i);
  }

  /** RocketSim's car i into our object */
  private pullCar(i: number): void {
    const c = this.cars[i];
    const st = this.st;
    this.rs.getCar(this.rsId[i], st);
    vecIn(st, K.pos, c.pos);
    vecIn(st, K.vel, c.vel);
    spinIn(st, K.ang, c.w);
    vecIn(st, K.fwd, c.rot.f);
    c.rot.l.set(st[K.right], -st[K.right + 1], -st[K.right + 2]);
    vecIn(st, K.up, c.rot.u);
    c.boost = st[K.boost];
    c.onGround = st[K.onGround] > 0.5;
    // (their wheels: front right-of-theirs first; ours: front left first)
    const wm = [1, 0, 3, 2];
    for (let w = 0; w < 4; w++) {
      c.wheelContact[w] = st[K.wheels + wm[w]] > 0.5;
      c.wheelComp[w] = c.wheelContact[w] ? 1.8 : 0;
    }
    c.jumped = st[K.hasJumped] > 0.5;
    c.doubleJumped = st[K.hasDoubleJumped] > 0.5;
    c.flipped = st[K.hasFlipped] > 0.5;
    c.flipping = st[K.isFlipping] > 0.5;
    c.jumping = st[K.isJumping] > 0.5;
    c.jumpTime = st[K.jumpTime];
    c.flipTime = st[K.flipTime];
    c.airTimeSinceJump = st[K.airTimeSinceJump];
    c.airTime = st[K.airTime];
    c.boosting = st[K.isBoosting] > 0.5;
    c.supersonic = st[K.isSupersonic] > 0.5;
    c.supersonicTime = st[K.supersonicTime];
    c.handbrake = st[K.handbrake];
    c.autoFlip = st[K.isAutoFlipping] > 0.5 ? st[K.autoFlipTimer] || 1e-3 : 0;
    c.bodyTouch = st[K.worldContact] > 0.5;
    c.bodyAgo = c.bodyTouch ? 0 : c.bodyAgo + TICK;
    if (c.bodyTouch) vecIn(st, K.contactNormal, c.bodyN);
    c.surfaceN.copy(c.onGround ? c.rot.u : c.bodyN);
    c.demoTimer = st[K.isDemoed] > 0.5 ? Math.max(1e-3, st[K.demoTimer]) : 0;
    this.remember(i);
  }

  private carKey(i: number, out: Float64Array): Float64Array {
    const c = this.cars[i];
    const v = [c.pos, c.vel, c.w, c.rot.f, c.rot.u];
    for (let k = 0; k < 5; k++) {
      out[k * 3] = v[k].x;
      out[k * 3 + 1] = v[k].y;
      out[k * 3 + 2] = v[k].z;
    }
    out[15] = c.boost;
    return out;
  }
  private remember(i: number): void {
    this.carKey(i, this.seen[i]);
  }
  private keyTmp = new Float64Array(16);
  /** cars or the ball changed outside since they came out of RocketSim: send them in */
  private pushEdits(): void {
    for (let i = 0; i < this.cars.length; i++) {
      const k = this.carKey(i, this.keyTmp);
      const s0 = this.seen[i];
      let diff = false;
      for (let j = 0; j < 16 && !diff; j++) diff = k[j] !== s0[j];
      if (diff) {
        this.pushCar(i);
        this.remember(i);
      }
    }
    const b = this.ball;
    const bk = [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.w.x, b.w.y, b.w.z];
    if (bk.some((v, j) => v !== this.seenBall[j])) this.pushBall();
  }

  /** our ball into RocketSim (a ball with no velocity at all is held in place, like the game's) */
  /** after editing cars or the ball directly (tools, tests): send them all into RocketSim */
  sync(): void {
    for (let i = 0; i < this.cars.length; i++) this.pushCar(i);
    this.pushBall();
  }

  /** put the ball somewhere (free play's reset): at rest, held there until touched */
  /** make car the keeper of its team (Heatseeker; −1 none); it spawns in goal from its next spawn */
  setKeeper(team: Team, car: number): void {
    if (car >= 0 && this.players[car]?.team !== team) return;
    this.keepers[team] = car;
  }

  placeBall(x: number, y: number, z: number): void {
    this.aim = null;
    this.ball.reset();
    this.ball.pos.set(x, y, z);
    this.pushBall();
    this.clearHeat();
  }

  private pushBall(): void {
    this.way.count = 0;
    const b = this.ball;
    const st = this.st;
    this.rs.getBall(st);
    vecOut(b.pos, st, 0);
    vecOut(b.vel, st, 3);
    spinOut(b.w, st, 6);
    // (a ball with no motion at all is asleep: held where it is until something touches it)
    st[BA] = b.vel.len2() + b.w.len2() > 0 ? 0 : 1;
    st[BA + 1] = 0;
    this.rs.setBall(st);
    this.rs.freshContacts();
    this.rememberBall();
  }

  private pullBall(): void {
    const st = this.st;
    this.rs.getBall(st);
    vecIn(st, 0, this.ball.pos);
    vecIn(st, 3, this.ball.vel);
    spinIn(st, 6, this.ball.w);
    this.rememberBall();
  }
  private rememberBall(): void {
    const b = this.ball;
    this.seenBall.set([b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.w.x, b.w.y, b.w.z]);
  }

  /** intro: seconds the first countdown waits for the look round the arena (the 3-2-1 comes after) */
  start(opts: Partial<MatchOpts> = {}, intro = 0): void {
    this.otWait = intro;
    Object.assign(this.opts, opts);
    this.opts.mode = opts.mode ?? 'soccar';
    // (RocketSim runs the mode itself: Heatseeker's ball and its boost rules)
    this.rs.setMode(this.heatOn);
    // (and the mutators on top: RocketSim's physics and the predictor's together)
    const mut = (this.opts.mut = asMut(opts.mut));
    const mb = MUT_BALL[mut.ball];
    this.rs.setMutators(MUT_GRAVITY[mut.gravity], mb.e, mb.max, mb.hit);
    applyMut(mut);
    if (mut.boost === 'unlimited') this.opts.unlimitedBoost = true;
    // Heatseeker: every team starts with a keeper (a bot if it has one, else its last player)
    this.keepers = [-1, -1];
    if (this.heatOn)
      for (const team of [0, 1] as Team[]) {
        const mine = this.players.map((q, i) => (q.team === team ? i : -1)).filter((i) => i >= 0);
        const bots = mine.filter((i) => this.players[i].bot);
        this.keepers[team] = bots.length ? bots[bots.length - 1] : (mine[mine.length - 1] ?? -1);
      }
    this.score = [0, 0];
    this.clock = this.opts.minutes * 60;
    this.overtime = false;
    this.stats = this.players.map(() => newStats());
    this.kickoff();
  }

  kickoff(): void {
    // (overtime's first kickoff waits for the OVERTIME banner to clear before the 3-2-1)
    const wait = this.otWait;
    this.otWait = 0;
    this.ball.reset();
    this.pads.fill(0);
    this.touches = [];
    this.shotOn = -1;
    this.shooter = -1;
    this.aim = null;
    this.resetHeat();
    this.seed = (this.seed * 1103515245 + 12345) >>> 0;
    const r = rng(this.seed);
    // the same random set of spots for both teams, orange mirrored
    const order = [0, 1, 2, 3, 4].sort(() => r() - 0.5);
    const per: number[][] = [[], []];
    this.cars.forEach((_, i) => per[this.players[i].team].push(i));
    // Heatseeker: four spots in a row on each back line, facing up the field, a full tank
    const hs = this.heatOn;
    const hOrder = [0, 1, 2, 3].sort(() => r() - 0.5);
    for (const team of [0, 1] as Team[]) {
      per[team].forEach((ci, k) => {
        // (the keeper in front of the goal; the rest along the back line, skipping the keeper's turn)
        const kp = hs ? this.keepers[team] : -1;
        const field = kp >= 0 ? per[team].filter((x) => x !== kp).indexOf(ci) : k;
        const s = hs ? (ci === kp ? HEAT.KEEPER : HEAT.SPOTS[hOrder[field % 4]]) : KICKOFFS[order[k % 5]];
        const sx = team === 0 ? s.x : -s.x;
        const sy = team === 0 ? s.y : -s.y;
        const c = this.cars[ci];
        c.place(sx, sy, hs ? (team === 0 ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(-sy, -sx));
        c.boost = this.opts.unlimitedBoost || hs ? 100 : 33.3;
        this.devTank[ci] = 0;
        this.pushCar(ci);
      });
    }
    // Heatseeker's serve: the ball waits on one side, at random, and pops up at the go
    if (hs) {
      this.serve = r() < 0.5 ? -1 : 1;
      // (serve −1: blue's half, y −2220, popping toward blue's goal; +1 orange's, mirrored in y)
      this.ball.pos.set(HEAT.BALL_START.x, this.serve * Math.abs(HEAT.BALL_START.y), HEAT.BALL_START.z);
    }
    this.pushBall();
    this.clearHeat();
    const pst = new Float64Array(this.rs.padCount() * 3);
    for (let k = 0; k < this.rs.padCount(); k++) pst[k * 3] = 1;
    this.rs.setPads(pst);
    this.padActive.fill(true);
    this.phase = 'countdown';
    this.phaseT = this.opts.freeplay ? 0.01 : 3 + wait;
    this.countShown = 4;
  }

  private setPhase(p: Phase, t: number): void {
    this.phase = p;
    this.phaseT = t;
  }

  step(inputs: Input[]): void {
    const dt = TICK;
    this.tick++;
    const frozen = this.phase === 'countdown' || this.phase === 'end';
    // rules clock
    this.phaseT -= dt;
    if (this.phase === 'countdown') {
      const n = Math.ceil(this.phaseT);
      if (n < this.countShown && n > 0 && !this.opts.freeplay) {
        this.countShown = n;
        this.events.push({ t: 'count', n });
      }
      if (this.phaseT <= 0 && this.authority) {
        this.setPhase('play', 0);
        this.events.push({ t: 'go' });
        // Heatseeker: the serve pops up
        if (this.heatOn) {
          const st = this.st;
          this.rs.getBall(st);
          vecOut(tC.set(HEAT.BALL_START_VEL.x, this.serve * Math.abs(HEAT.BALL_START_VEL.y), HEAT.BALL_START_VEL.z), st, 3);
          st[BA] = 0;
          this.rs.setBall(st);
          this.pullBall();
        }
      }
    } else if (this.phase === 'goal' && this.phaseT <= 0 && this.authority) {
      if (this.opts.freeplay) {
        this.placeBall(0, 0, BALL.REST_Z);
        this.setPhase('play', 0);
      } else {
        if (this.endCheck()) return;
        this.setPhase('replay', REPLAY_T);
      }
    } else if (this.phase === 'replay' && this.phaseT <= 0 && this.authority) {
      if (this.endCheck()) return;
      this.kickoff();
    }
    if (this.phase === 'play' && !this.opts.freeplay && this.authority) {
      if (this.overtime) this.clock += dt;
      else if (this.clock > 0) {
        this.clock = Math.max(0, this.clock - dt);
      } else this.zeroWait = true;
      // at 0:00 the game ends the next time the ball hits the floor
      if (this.zeroWait && !this.overtime && this.ball.pos.z < BALL.R + 4) {
        this.zeroWait = false;
        if (this.score[0] !== this.score[1]) {
          this.setPhase('end', 0);
          this.events.push({ t: 'end' });
        } else {
          this.overtime = true;
          this.clock = 0;
          this.events.push({ t: 'overtime' });
          this.otWait = OT_BANNER;
          this.kickoff();
        }
        return;
      }
    }

    // ---- one RocketSim tick
    this.pushEdits();
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const inp = frozen || !c.alive ? noInput() : (inputs[i] ?? noInput());
      c.input = inp;
      c.lastJump = inp.jump;
      this.rs.controls(this.rsId[i], inp.throttle, inp.steer, inp.pitch, inp.yaw, inp.roll, inp.jump, inp.boost, inp.handbrake);
      if (this.opts.unlimitedBoost && c.alive && c.boost < 100) this.rs.setBoost(this.rsId[i], 100);
    }
    // (after a goal the ball is parked out of reach, held still, until the kickoff)
    const ballLive = this.phase === 'play' || this.phase === 'countdown';
    if (this.devCars.size) this.devBefore();
    this.rs.step(1);
    if (this.devCars.size) this.devAfter(inputs);
    const touched: [number, number][] = [];
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const wasAlive = c.alive;
      const v0 = tV.copy(c.vel);
      this.pullCar(i);
      // Heatseeker: a keeper back from a demolition respawns in front of its own goal
      if (!wasAlive && c.alive && this.heatOn) {
        const team = this.players[i]?.team ?? 0;
        if (this.keepers[team] === i) {
          const sy = team === 0 ? HEAT.KEEPER.y : -HEAT.KEEPER.y;
          c.place(team === 0 ? HEAT.KEEPER.x : -HEAT.KEEPER.x, sy, team === 0 ? Math.PI / 2 : -Math.PI / 2);
          c.boost = 100;
          this.pushCar(i);
          this.pullCar(i);
        }
      }
      const st = this.st;
      // events from the state's edges
      const flags = (c.jumped ? 1 : 0) | (c.flipped ? 2 : 0) | (c.onGround ? 4 : 0);
      const prev = this.prevFlags[i];
      if (c.jumped && !(prev & 1)) this.events.push({ t: 'jump', car: i });
      if (c.flipped && !(prev & 2)) this.events.push({ t: 'dodge', car: i });
      // a flip reset: the jump came back high up with the wheels on the ball
      if ((prev & 3) && !(flags & 3) && c.pos.z > 200) {
        const d = new V3().subVectors(this.ball.pos, c.pos);
        if (d.len() < 260 && d.dot(c.rot.u) < 0) this.events.push({ t: 'reset', car: i });
      }
      this.prevFlags[i] = flags;
      if (wasAlive && !c.alive) this.prevHit[i] = st[K.hitTick];
      // a touch of the ball: RocketSim stamps the tick of the car's latest hit
      const hit = st[K.hitTick];
      if (hit >= 0 && hit !== this.prevHit[i] && ballLive) {
        this.prevHit[i] = hit;
        this.perfectHit(i, v0);
        const rel = new V3().subVectors(this.ballVelAfter(), c.vel);
        touched.push([i, rel.len()]);
      } else this.prevHit[i] = hit;
    }
    // where the ball was headed just before this tick's touches (so a save or a shot is judged on
    // the ball as it came to the car, not on a guess made at some earlier touch)
    // dev mode's reach: a dev car close to the ball takes it, contact or not
    if (this.devCars.size && this.phase === 'play' && this.authority) this.devReach(touched);
    const before = touched.length && this.authority && this.phase === 'play' ? this.predictGoal() : this.shotOn;
    if (ballLive) {
      if (this.authority && (this.aim || this.devCars.size)) this.devBall(touched);
      this.pullBall();
      if (this.heatOn) this.heatTick(touched);
      const vz = this.ball.vel.z;
      if (this.prevBallVz < -150 && vz > 0 && this.ball.pos.z < 200) this.events.push({ t: 'bounce', speed: -this.prevBallVz });
      this.prevBallVz = vz;
    }
    // (touches are judged on the ball as it leaves the car, so after it's been read back)
    for (const [i, power] of touched) this.touch(i, power, before);
    // boost pads: RocketSim picks them up and times them; we mirror the state and say who took one
    // (one array, kept: a guest replays a dozen ticks per snapshot)
    const pst = (this.padSt ??= new Float64Array(this.rs.padCount() * 3));
    this.rs.getPads(pst);
    for (let k = 0; k < PADS.length; k++) {
      const q = this.padMap[k];
      const active = pst[q * 3] > 0.5;
      this.pads[k] = active ? 0 : Math.max(1e-3, pst[q * 3 + 1]);
      if (this.padActive[k] && !active) {
        // the nearest car took it
        let best = -1;
        let bd = Infinity;
        this.cars.forEach((c, i) => {
          const d = Math.hypot(c.pos.x - PADS[k].x, c.pos.y - PADS[k].y);
          if (d < bd) {
            bd = d;
            best = i;
          }
        });
        if (best >= 0) this.events.push({ t: 'pad', car: best, pad: k });
        // (a dev car's pickup that a full tank would spill goes in its second tank)
        if (best >= 0 && this.devCars.has(best)) {
          const pre = this.devPre[best]?.boost ?? 100;
          const spill = Math.max(0, pre + (PADS[k].big ? 100 : 12) - 100);
          this.devTank[best] = (this.devTank[best] ?? 0) + spill;
        }
      }
      this.padActive[k] = active;
    }
    // bumps and demolitions
    for (const [hid, vid, demo] of this.rs.events()) {
      const hi = this.rsId.indexOf(hid);
      const vi = this.rsId.indexOf(vid);
      if (hi < 0 || vi < 0) continue;
      const v = this.cars[vi];
      if (demo) {
        this.stats[hi].demos++;
        if (this.stats[hi].demos === 7) this.award(hi, 'Extermination', 20);
        this.events.push({ t: 'demo', by: hi, car: vi, x: v.pos.x, y: v.pos.y, z: v.pos.z });
      } else {
        this.events.push({ t: 'bump', car: vi, power: this.cars[hi].vel.len() });
        // celebrating: bump the scorer (both in the air: a high five)
        const lg = this.lastGoal;
        if (this.phase === 'goal' && lg && vi === lg.scorer && this.players[hi]?.team === lg.team && !this.fived.has(hi)) {
          this.fived.add(hi);
          const high = !this.cars[hi].onGround && !v.onGround;
          this.award(hi, high ? 'High five' : 'Low five', high ? 20 : 5);
        }
      }
    }

    if (this.phase === 'play' && this.authority) {
      const g = inGoal(this.ball.pos, BALL.R);
      if (g !== -1) {
        this.goal(g);
        this.parkBall();
      }
    }
  }

  // ---------------------------------------------------------------- dev mode
  // Aerials made strong but still the car's own physics: the stick's response in the air amplified
  // (RocketSim's own torque and damping both, so it turns quicker and settles quicker, the way the
  // car already moves), a third more jump, gravity eased in the air, the boost pushing harder in the
  // air. All in RocketSim's frame (z up, as ours).
  private devBefore(): void {
    for (const i of this.devCars) {
      const c = this.cars[i];
      if (!c) continue;
      this.rs.getCar(this.rsId[i], this.st);
      const st = this.st;
      this.devPre[i] = { boost: st[K.boost], ang: [st[K.ang], st[K.ang + 1], st[K.ang + 2]], jumped: st[K.hasJumped] > 0.5 };
    }
  }

  private devAfter(inputs: Input[]): void {
    const dt = TICK;
    for (const i of this.devCars) {
      const c = this.cars[i];
      const pre = this.devPre[i];
      if (!c || !pre || !c.alive) continue;
      const st = this.st;
      this.rs.getCar(this.rsId[i], st);
      if (st[K.isDemoed] > 0.5) continue;
      const inp = inputs[i] ?? noInput();
      const air = st[K.onGround] < 0.5;
      // the jump: a third more pop when it leaves the ground
      if (st[K.hasJumped] > 0.5 && !pre.jumped) for (let k = 0; k < 3; k++) st[K.vel + k] += st[K.up + k] * 95;
      if (air) {
        // gravity eased (about two thirds of it)
        st[K.vel + 2] += PHYS.G * 0.35 * dt;
        // the boost pushes harder in the air (a fifth more than the ground's 991.7 uu/s²... and more)
        if (inp.boost && st[K.boost] > 0) for (let k = 0; k < 3; k++) st[K.vel + k] += st[K.fwd + k] * 991.67 * 0.6 * dt;
        // the aimbot's pull: heading for the ball, the flight bends gently onto it (harder for a save)
        const bx = this.ball.pos.x;
        const dx = -bx - st[K.pos];
        const dy = this.ball.pos.y - st[K.pos + 1];
        const dz = this.ball.pos.z - st[K.pos + 2];
        const dl = Math.hypot(dx, dy, dz);
        const sp = Math.hypot(st[K.vel], st[K.vel + 1], st[K.vel + 2]);
        const save = this.devThreat(i);
        const pull = save ? 0.05 : 0.025;
        if (dl < (save ? 2000 : 1500) && dl > 1 && sp > 300 && (dx * st[K.vel] + dy * st[K.vel + 1] + dz * st[K.vel + 2]) > 0.5 * dl * sp) {
          const s2 = Math.max(sp, 1400) / dl;
          st[K.vel] += (dx * s2 - st[K.vel]) * pull;
          st[K.vel + 1] += (dy * s2 - st[K.vel + 1]) * pull;
          st[K.vel + 2] += (dz * s2 - st[K.vel + 2]) * pull;
        }
        // the stick: RocketSim's own change in spin this tick, half as much again
        if (inp.pitch || inp.yaw || inp.roll || inp.handbrake) {
          let m = 0;
          for (let k = 0; k < 3; k++) {
            st[K.ang + k] = pre.ang[k] + (st[K.ang + k] - pre.ang[k]) * 1.6;
            m += st[K.ang + k] ** 2;
          }
          // (a little over the game's 5.5 rad/s cap at most)
          const cap = 7;
          if (m > cap * cap) for (let k = 0; k < 3; k++) st[K.ang + k] *= cap / Math.sqrt(m);
        }
      }
      // the two tanks: RocketSim's held just under full while there's room in the 200 (a full tank
      // can't take a pad: the real game's rule), the rest in the second; at 200, both full
      const total = Math.min(200, st[K.boost] + (this.devTank[i] ?? 0));
      const first = total >= 199.5 ? 100 : Math.min(total, 99);
      st[K.boost] = first;
      this.devTank[i] = total - first;
      this.rs.setCar(this.rsId[i], st);
    }
  }

  /** a dev car within reach of the ball counts as touching it (a little over a car's length from its
   * middle), so the shot doesn't need the contact to be made */
  /** a dev car a hair short of the ball, coming at it nose first, counts as touching it (the hit
   * a fraction early: too little to see) */
  private devReach(touched: [number, number][]): void {
    for (const i of this.devCars) {
      const c = this.cars[i];
      if (!c?.alive || touched.some((t) => t[0] === i)) continue;
      const d = tC.subVectors(this.ball.pos, c.pos);
      const dl = d.len();
      // (a save, the ball on its way in and the car back by its goal facing it: a little more)
      const team = this.players[i]?.team ?? 0;
      const fromOwn = (c.pos.y + (team === 0 ? 1 : -1) * ARENA.Y) * (team === 0 ? 1 : -1);
      const save = fromOwn < 2600 && dl < 380 && this.devThreat(i);
      if (dl > (save ? 380 : 250) || d.dot(c.rot.f) < dl * (save ? 0.15 : 0.4)) continue;
      if (this.aim && this.aim.car === i && this.aim.t < 0.5) continue;
      const closing = tD.subVectors(c.vel, this.ball.vel).dot(d) / Math.max(1, dl);
      if (closing < 400 && !save) continue;
      touched.push([i, closing]);
    }
  }

  /** the ball's on its way into car i's own goal */
  private devThreat(i: number): boolean {
    return this.phase === 'play' && this.predictGoal() === (this.players[i]?.team ?? 0);
  }

  private resetHeat(): void {
    this.heat = freshHeat();
  }

  /** RocketSim's Heatseeker state back to a kickoff's: no goal, the starting pace */
  private clearHeat(): void {
    this.resetHeat();
    const st = this.st;
    this.rs.getBall(st);
    st[BH] = 0;
    st[BH + 1] = HEAT.START;
    st[BH + 2] = 0;
    this.rs.setBall(st);
  }

  /**
   * Heatseeker, every tick: RocketSim steered the ball; read its state back, and when the goal it's
   * after or its pace changed, say so (a touch locked it, or the backboard turned it).
   */
  private heatTick(touched: [number, number][]): void {
    const h = this.heat;
    const st = this.st;
    this.rs.getBall(st);
    const dir = st[BH];
    const speed = st[BH + 1];
    h.t = st[BH + 2];
    if (dir === h.dir && speed === h.speed) return;
    const why: 'touch' | 'wall' = touched.length ? 'touch' : 'wall';
    let car = -1;
    if (touched.length) {
      let best = touched[0];
      for (const t of touched) if (t[1] > best[1]) best = t;
      car = best[0];
    }
    const turned = dir !== h.dir;
    h.dir = dir;
    h.speed = speed;
    if (turned && dir) {
      h.hits++;
      this.events.push({ t: 'heat', dir, speed, hits: h.hits, why, car });
    }
  }

  /**
   * Aimbot, kept believable: a dev car's touch is turned toward the other goal (the corner the
   * nearest defender isn't covering, a little different each time) but never more than 70° off
   * where the hit really sent it, at a pace the hit could have had; a touch at a bad angle becomes a
   * good clear rather than a goal. The ball then flies its own arc (gravity solved for), with only a
   * quiet correction for drag, and any other car's touch ends it.
   */
  private devBall(touched: [number, number][]): void {
    let shooter = -1;
    let other = false;
    for (const [i] of touched) {
      if (this.devCars.has(i)) shooter = i;
      else other = true;
    }
    if ((shooter < 0 && other) || this.phase !== 'play') this.aim = null;
    const st = this.st;
    if (shooter >= 0 && this.phase === 'play') {
      this.rs.getBall(st);
      const c = this.cars[shooter];
      const team = this.players[shooter]?.team ?? 0;
      const p = vecIn(st, 0, tC);
      const nat = vecIn(st, 3, tD);
      const natSp = nat.len();
      const carSp = c.vel.len();
      // the pace: what the hit gave it, or what a hit at this speed could (a flip hit's punch included)
      let sp = Math.max(natSp, Math.min(4300, carSp * 1.15 + 1200));
      const T = this.devTarget(team, p, shooter);
      const dist = Math.hypot(T.x - p.x, T.y - p.y, T.z - p.z);
      // (no more than 2.4 s in the air: a long way out it's struck harder rather than lobbed sky high)
      sp = Math.max(sp, Math.min(4600, dist / 2.4));
      const tt = Math.max(0.1, dist / sp);
      const want = new V3((T.x - p.x) / tt, (T.y - p.y) / tt, (T.z - p.z) / tt + 0.5 * PHYS.G * tt);
      const ws = want.len();
      // how far it may be turned from where the touch really sent it
      const natDir = natSp > 50 ? nat.clone().scale(1 / natSp) : c.rot.f.clone();
      const wDir = want.clone().scale(1 / ws);
      const ang = Math.acos(Math.max(-1, Math.min(1, natDir.dot(wDir))));
      const MAX = 1.22;
      let v: V3;
      if (ang <= MAX) {
        v = want;
        this.aim = { team, speed: ws, t: 0, car: shooter };
      } else {
        // a bad angle: turned 70° toward the goal and no further (a clear, not a goal)
        const perp = wDir.clone().addScaled(natDir, -natDir.dot(wDir)).norm();
        v = natDir.clone().scale(Math.cos(MAX)).addScaled(perp, Math.sin(MAX)).scale(Math.max(natSp, sp * 0.8));
        this.aim = null;
      }
      // a perfect hit when it was struck like one: hard, nose first
      const rel = tC.subVectors(this.ball.pos, c.pos);
      const closing = tA.subVectors(c.vel, this.ball.vel).dot(rel) / Math.max(1, rel.len());
      const again = this.lastDevShot[shooter] !== undefined && this.tick - this.lastDevShot[shooter] < 48;
      if (!again && carSp > 1300 && closing > 900 && rel.dot(c.rot.f) > rel.len() * 0.6 && !this.events.some((e) => e.t === 'perfect' && e.car === shooter)) {
        this.events.push({ t: 'perfect', car: shooter, speed: v.len() });
        this.award(shooter, 'Perfect hit', 15);
      }
      this.lastDevShot[shooter] = this.tick;
      vecOut(v, st, 3);
      st[BA] = 0;
      this.rs.setBall(st);
      return;
    }
    const a = this.aim;
    if (!a) return;
    a.t += TICK;
    if (a.t > 3) {
      this.aim = null;
      return;
    }
    // in flight: back onto the arc for the spot it was sent to, gently (drag and spin only)
    this.rs.getBall(st);
    const p = vecIn(st, 0, tC);
    const T = this.devTarget(a.team, p, a.car, true);
    const dx = T.x - p.x;
    const dy = T.y - p.y;
    const dz = T.z - p.z;
    const tt = Math.max(0.1, Math.hypot(dx, dy, dz) / a.speed);
    const k = 0.03;
    // (RocketSim's frame is ours mirrored: x the other way)
    st[3] += (-dx / tt - st[3]) * k;
    st[4] += (dy / tt - st[4]) * k;
    st[5] += (dz / tt + PHYS.G * 0.5 * tt - st[5]) * k;
    this.rs.setBall(st);
  }

  private lastDevShot: number[] = [];
  private devSpot = { x: 0, z: 0 };
  /** where a dev shot goes: the far side from the defender nearest their line (a spot picked at the
   * shot and kept through the flight), or a point out in front when the posts are in the way */
  private devTarget(team: Team, p: V3, car: number, keep = false): V3 {
    const sgn = team === 0 ? 1 : -1;
    if (!keep) {
      let kx = 0;
      let kd = Infinity;
      this.cars.forEach((c, j) => {
        if (!c.alive || this.players[j]?.team === team) return;
        const d = Math.abs(sgn * ARENA.Y - c.pos.y);
        if (d < kd) {
          kd = d;
          kx = c.pos.x;
        }
      });
      const r = rng((this.tick * 2654435761 + car) >>> 0);
      const edge = ARENA.GOAL_W - 230;
      const tx = kd < 2200 ? (kx > 0 ? -1 : 1) * edge * (0.55 + 0.45 * r()) : Math.max(-edge, Math.min(edge, p.x * 0.5 + (r() - 0.5) * 900));
      this.devSpot = { x: tx, z: kd < 2200 ? 180 + r() * 330 : 140 + r() * 300 };
    }
    const T = new V3(this.devSpot.x, sgn * (ARENA.Y + 350), this.devSpot.z);
    const ahead = sgn * p.y;
    if (ahead < ARENA.Y) {
      const f = (ARENA.Y - ahead) / (sgn * T.y - ahead);
      const xg = p.x + (T.x - p.x) * f;
      if (Math.abs(xg) > ARENA.GOAL_W - 140) T.set(T.x * 0.4, sgn * (ARENA.Y - 1300), Math.max(T.z, 300));
    }
    return T;
  }

  /** a dev car's boost as the gauge shows it (0…200) */
  devBoost(i: number): number {
    return (this.cars[i]?.boost ?? 0) + (this.devCars.has(i) ? (this.devTank[i] ?? 0) : 0);
  }

  /**
   * A perfect hit: the ball met square on the dead centre of the front bumper, closing fast (nose
   * straight through the middle of the ball, the way the best strikes are made). Marked with its
   * effect and points only: the ball leaves exactly as the real game's physics sends it (no extra
   * pace). Not a carried-on dribble or pinch; judged on the car's way in and the ball's way out.
   */
  private perfectHit(i: number, v0: V3): void {
    const c = this.cars[i];
    const last = this.touches.find(([k]) => k === i);
    if (last && this.tick - last[1] < 30) return;
    const st = this.st;
    this.rs.getBall(st);
    const rel = vecIn(st, 0, tA).sub(c.pos);
    const fwd = rel.dot(c.rot.f);
    const side = Math.abs(rel.dot(c.rot.l));
    const up = rel.dot(c.rot.u);
    if (fwd <= 0 || side > PERFECT.SIDE || up < PERFECT.LOW || up > PERFECT.HIGH) return;
    // the closing speed along the line of the hit, before it
    const closing = tB.subVectors(v0, this.ball.vel).dot(rel.norm());
    if (closing < PERFECT.CLOSING) return;
    const sp = vecIn(st, 3, tB).len();
    if (sp < 1500) return;
    this.events.push({ t: 'perfect', car: i, speed: sp });
    if (this.phase === 'play') this.award(i, 'Perfect hit', 15);
  }

  private ballVelAfter(): V3 {
    this.rs.getBall(this.st);
    return vecIn(this.st, 3, new V3());
  }

  /** after a goal: the ball out of reach under the pitch, held still */
  private parkBall(): void {
    this.ball.pos.set(0, 0, -3000);
    this.ball.vel.set(0, 0, 0);
    this.ball.w.set(0, 0, 0);
    this.pushBall();
  }

  private endCheck(): boolean {
    if (this.opts.freeplay) return false;
    if (this.overtime && this.lastGoal) {
      this.setPhase('end', 0);
      this.events.push({ t: 'end' });
      return true;
    }
    if (!this.overtime && this.clock <= 0) {
      if (this.score[0] !== this.score[1]) {
        this.setPhase('end', 0);
        this.events.push({ t: 'end' });
        return true;
      }
      this.overtime = true;
      this.events.push({ t: 'overtime' });
      this.otWait = OT_BANNER;
    }
    return false;
  }

  /** the ball went into `into`'s net */
  private goal(into: Team): void {
    const team = (1 - into) as Team;
    this.score[team]++;
    const scorerT = this.touches.find(([c]) => this.players[c]?.team === team);
    const scorer = scorerT ? scorerT[0] : -1;
    let assist = -1;
    this.fived.clear();
    if (scorer >= 0) {
      // an assist: a teammate's touch shortly before the scorer's
      const sT = scorerT![1];
      const a = this.touches.find(([c, t]) => c !== scorer && this.players[c]?.team === team && sT - t < 120 * 3 && t <= sT);
      if (a) assist = a[0];
      const st = this.stats[scorer];
      // (every goal is a shot on goal, even one the prediction didn't see coming)
      if (this.shooter !== scorer) {
        st.shots++;
        this.award(scorer, 'Shot on goal', 10);
      }
      st.goals++;
      this.award(scorer, 'Goal', 100);
      // the flourishes: how the last touch was made
      const k = this.touchCtx[scorer];
      if (k) {
        const flourish = k.turtle ? 'Turtle goal' : k.bicycle ? 'Bicycle goal' : k.aerial ? 'Aerial goal' : k.backwards ? 'Backwards goal' : k.long ? 'Long goal' : '';
        if (flourish) this.award(scorer, flourish, 20);
      }
      if (this.overtime) this.award(scorer, 'Overtime goal', 25);
      if (st.goals === 3) this.award(scorer, 'Hat trick', 25);
      if (assist >= 0) {
        const sa = this.stats[assist];
        sa.assists++;
        this.award(assist, 'Assist', 50);
        if (sa.assists === 3) this.award(assist, 'Playmaker', 25);
      }
    }
    const b = this.ball.pos;
    // the explosion stops every car near it dead and blows it hard back, away from the ball, and up
    // into the air, tumbling: near full force over most of the blast, dropping off only at its edge
    // (picked up as an edit and sent into RocketSim next tick, which caps a car at 2300)
    const blast = 2400;
    for (let ci = 0; ci < this.cars.length; ci++) {
      const c = this.cars[ci];
      if (!c.alive) continue;
      const d = new V3().subVectors(c.pos, b);
      const dist = d.len();
      if (dist > blast) continue;
      const k = Math.min(1, 1.25 * Math.pow(1 - dist / blast, 0.35));
      let hx = d.x;
      let hy = d.y;
      const hl = Math.hypot(hx, hy);
      if (hl < 1) {
        hx = Math.cos(ci * 2.4);
        hy = Math.sin(ci * 2.4);
      } else {
        hx /= hl;
        hy /= hl;
      }
      const v = 2300 * k;
      c.vel.set(hx * v * 0.7, hy * v * 0.7, v * 0.72);
      // tumbling end over end away from the blast, with a twist
      c.w.set(-hy * 5.5 * k, hx * 5.5 * k, (ci % 2 ? 1 : -1) * 2.5 * k);
    }
    const ev = { t: 'goal' as const, team, scorer, assist, speed: this.ball.vel.len(), x: b.x, y: b.y, z: b.z };
    this.lastGoal = ev;
    this.events.push(ev);
    this.aim = null;
    this.setPhase('goal', this.opts.freeplay ? 2.6 : 3);
  }

  private touch(i: number, power: number, before: Team | -1): void {
    this.touchN++;
    const st = this.stats[i];
    if (!st) return;
    const prevOn = before;
    const team = this.players[i].team;
    // a contact that carries on (a dribble, a pinch) is one touch; where the ball's going is checked again now and then
    if (this.touches.length && this.touches[0][0] === i && this.tick - this.touches[0][1] < 8) {
      this.touches[0][1] = this.tick;
      if (this.tick - this.shotCheck < 6) return;
    } else {
      if (!this.touches.length || this.touches[0][0] !== i || this.tick - this.touches[0][1] > 30) {
        st.touches++;
        // a ball touch: 2 points, with a short cooldown
        if (this.authority && this.phase === 'play' && this.tick - (this.lastTouchPts[i] ?? -999) > 60) {
          st.score += 2;
          this.lastTouchPts[i] = this.tick;
        }
      }
      this.noteTouch(i);
      this.touches = [[i, this.tick] as [number, number], ...this.touches.filter(([c]) => c !== i)].slice(0, 6);
      this.events.push({ t: 'hit', car: i, power });
    }
    if (!this.authority || this.phase !== 'play') return;
    this.shotCheck = this.tick;
    // after the touch: is it on frame?
    const on = this.predictGoal();
    const b = this.ball;
    const dirY = team === 0 ? 1 : -1;
    const fromOwn = (b.pos.y + dirY * ARENA.Y) * dirY;
    if (prevOn === team && on !== team) {
      st.saves++;
      // an epic save: it was about to go in
      const epic = fromOwn < 650 && Math.abs(b.pos.x) < ARENA.GOAL_W + 250;
      this.award(i, epic ? 'Epic save' : 'Save', epic ? 75 : 50);
      this.events.push({ t: 'save', car: i });
      if (st.saves === 3) this.award(i, 'Savior', 25);
    } else if (on === 1 - team && prevOn !== on) {
      st.shots++;
      this.shooter = i;
      this.award(i, 'Shot on goal', 10);
      this.events.push({ t: 'shot', car: i });
    } else if (on === -1 && this.tick - (this.lastStyle[i] ?? -999) > 240) {
      // a clear out of our end, or a centre from the attacking corners
      const toward = b.vel.y * dirY;
      if (fromOwn < 2800 && toward > 900) {
        this.award(i, 'Clear ball', 20);
        this.lastStyle[i] = this.tick;
      } else if (fromOwn > ARENA.Y * 2 - 2800 && Math.abs(b.pos.x) > 1300 && b.vel.x * Math.sign(b.pos.x) < -600) {
        this.award(i, 'Center ball', 10);
        this.lastStyle[i] = this.tick;
      }
    }
    if (on !== 1 - team) this.shooter = -1;
    this.shotOn = on;
  }

  private award(i: number, what: string, pts: number): void {
    const st = this.stats[i];
    if (!st || !this.authority) return;
    st.score += pts;
    this.events.push({ t: 'award', car: i, what, pts });
  }

  /** how car i is touching the ball now (for the goal flourishes) */
  private noteTouch(i: number): void {
    const c = this.cars[i];
    const dirY = this.players[i].team === 0 ? 1 : -1;
    const toGoal = new V3(-c.pos.x * 0.3, dirY * ARENA.Y - c.pos.y, 0).norm();
    const air = !c.onGround && !c.bodyTouch;
    this.touchCtx[i] = {
      aerial: air && this.ball.pos.z > 300,
      backwards: c.rot.f.dot(toGoal) < -0.55 && c.vel.dot(c.rot.f) < -200,
      long: c.pos.y * dirY < 0,
      bicycle: air && c.rot.u.z < -0.25 && this.ball.pos.z > 200,
      turtle: c.rot.u.z < -0.7 && c.pos.z < 80,
    };
  }

  /** the ball's way from here if nobody touches it, by the physics itself: its place every AHEAD ticks from
   * tick t0 on, and whose goal it ends up in. The physics repeats itself exactly, so one look holds until
   * something touches the ball; then (or when it runs short) the next one who asks pays for a new one. */
  private way = { at: new Float32Array(3 * 200), t0: -1, count: 0, goal: -1 as Team | -1, checked: -1, touch: 0 };
  /** how many contacts there have been (each ends what was known about the ball's way) */
  private touchN = 0;
  private waySt = new Float64Array(BS);
  /** the ball's way from now: point k is at (from + k) · 3 in at, (AHEAD · k − late) ticks from now */
  ahead(): { at: Float32Array; from: number; count: number; late: number; goal: Team | -1 } {
    const y = this.way;
    const p = this.ball.pos;
    const gone = this.tick - y.t0;
    const i = Math.floor(gone / AHEAD);
    const late = gone - i * AHEAD;
    let ok = y.touch === this.touchN && y.count > 0 && gone >= 0 && i < y.count && (y.goal !== -1 || (y.count - 1) * AHEAD - gone >= 480);
    if (ok && this.tick !== y.checked) {
      // still on it? (between two of its places: near the line from the one to the other)
      const a = i * 3;
      const b = Math.min(i + 1, y.count - 1) * 3;
      const f = late / AHEAD;
      const d = (k: number, v: number) => y.at[a + k] + (y.at[b + k] - y.at[a + k]) * f - v;
      ok = Math.hypot(d(0, p.x), d(1, p.y), d(2, p.z)) < (late ? 12 : 0.5);
    }
    if (!ok) {
      const st = this.waySt;
      const b = this.ball;
      this.rs.getBall(st);
      vecOut(b.pos, st, 0);
      vecOut(b.vel, st, 3);
      spinOut(b.w, st, 6);
      const r = this.rs.ahead(st, 720, AHEAD, y.at);
      y.count = r.count;
      y.t0 = this.tick;
      y.touch = this.touchN;
      y.goal = r.goal ? (y.at[(r.count - 1) * 3 + 1] > 0 ? 1 : 0) : -1;
    }
    y.checked = this.tick;
    const from = Math.floor((this.tick - y.t0) / AHEAD);
    return { at: y.at, from, count: y.count - from, late: this.tick - y.t0 - from * AHEAD, goal: y.goal };
  }

  /** whose goal is the ball on its way into (within 4 s, if nobody touches it)? */
  predictGoal(): Team | -1 {
    const r = this.ahead();
    return r.goal !== -1 && (r.count - 1) * AHEAD - r.late <= 480 ? r.goal : -1;
  }

  // ------------------------------------------------------------ snapshots
  static readonly HEAD = 19;
  /** per car: RocketSim's state, the inputs, the ack */
  static readonly CARF = CS + 8 + 1;
  snapSize(): number {
    return World.HEAD + BS + this.rs.padCount() * 3 + this.cars.length * World.CARF;
  }

  /** everything the physics needs to carry on, as floats (RocketSim's state as it stands) */
  write(out: Float32Array, acks: number[] = []): Float32Array {
    let o = 0;
    const w = (v: number) => (out[o++] = v);
    w(this.tick);
    w(PHASES.indexOf(this.phase));
    w(this.phaseT);
    w(this.clock);
    w(this.score[0]);
    w(this.score[1]);
    w(this.overtime ? 1 : 0);
    w(this.cars.length);
    w(this.seed);
    w(this.touches[0]?.[0] ?? -1);
    w(this.countShown);
    w(this.rs.tick);
    // (Heatseeker's own state rides in the ball's; these are what the last tick saw, for the effects)
    w(this.heat.dir);
    w(this.heat.speed);
    w(this.heat.hits);
    w(this.serve);
    w(0);
    w(this.keepers[0]);
    w(this.keepers[1]);
    this.rs.getBall(out, o);
    o += BS;
    this.rs.getPads(out, o);
    o += this.rs.padCount() * 3;
    for (let i = 0; i < this.cars.length; i++) {
      this.rs.getCar(this.rsId[i], out, o);
      o += CS;
      const inp = this.cars[i].input;
      w(inp.throttle), w(inp.steer), w(inp.pitch), w(inp.yaw), w(inp.roll), w(inp.jump ? 1 : 0), w(inp.boost ? 1 : 0), w(inp.handbrake ? 1 : 0);
      w(acks[i] ?? 0);
    }
    return out;
  }

  /** restore from write(); returns the per-car acks */
  read(src: Float32Array): number[] {
    let o = 0;
    const r = () => src[o++];
    this.tick = r();
    this.phase = PHASES[r()] ?? 'play';
    this.phaseT = r();
    this.clock = r();
    this.score[0] = r();
    this.score[1] = r();
    this.overtime = r() > 0;
    const n = r();
    this.seed = r();
    const lt = r();
    if (lt >= 0 && this.touches[0]?.[0] !== lt) this.touches = [[lt, this.tick]];
    this.countShown = r();
    this.rs.tick = r();
    this.heat.dir = r();
    this.heat.speed = r();
    this.heat.hits = r();
    this.serve = r();
    r();
    this.keepers[0] = r();
    this.keepers[1] = r();
    this.rs.setBall(src, o);
    o += BS;
    this.pullBall();
    this.rs.setPads(src, o);
    for (let k = 0; k < PADS.length; k++) {
      const q = this.padMap[k];
      this.padActive[k] = src[o + q * 3] > 0.5;
      this.pads[k] = this.padActive[k] ? 0 : Math.max(1e-3, src[o + q * 3 + 1]);
    }
    o += this.rs.padCount() * 3;
    const acks: number[] = [];
    for (let i = 0; i < n; i++) {
      const c = this.cars[i];
      if (!c) {
        o += World.CARF;
        continue;
      }
      this.rs.setCar(this.rsId[i], src, o);
      o += CS;
      this.pullCar(i);
      this.prevHit[i] = this.st[K.hitTick];
      // (its own object: the last one stepped with is the caller's, a guest's record of its own buttons)
      const inp = (c.input = noInput());
      inp.throttle = r();
      inp.steer = r();
      inp.pitch = r();
      inp.yaw = r();
      inp.roll = r();
      inp.jump = r() > 0;
      inp.boost = r() > 0;
      inp.handbrake = r() > 0;
      acks.push(r());
    }
    return acks;
  }
}

/** closest points of two segments c ± d·h */
