import { DOORS, HEATERS, PAD, PERCHES, POOL, START, VENTS, VENT_R, X, Z, type Vec } from './level.ts';
import { GUNS, GUN_LIST, KINDS, PERKS, waveAt, WAVES, type FoeId, type GunId, type Kind, type PerkId } from './kit.ts';
import { Space, Ways, type Body, type V3 } from './space.ts';

/**
 * The game itself, without a picture. Your heart is stopping: `heart` runs down by itself, every round that hits you takes
 * some of it, and every kill gives some back. At nothing it stops (`arrest`), and you have a few seconds to kill somebody
 * and start it again.
 */
export interface Input { x: number; z: number; yaw: number; pitch: number; jump: boolean; jumpHeld: boolean; crouch: boolean; dash: boolean; fire: boolean; aim: boolean; kick: boolean; reload: boolean; nade: boolean; slow: boolean; gun: GunId | null; next: number; /** how forgiving a round is of a near miss, for hands that are not on a mouse */ help: number }
export const idle = (): Input => ({ x: 0, z: 0, yaw: 0, pitch: 0, jump: false, jumpHeld: false, crouch: false, dash: false, fire: false, aim: false, kick: false, reload: false, nade: false, slow: false, gun: null, next: 0, help: 0 });

export interface Player extends Body {
  yaw: number; pitch: number; heart: number; max: number;
  guns: Partial<Record<GunId, { mag: number; spare: number }>>; held: GunId; reload: number; swap: number; gap: number;
  jumps: number; coyote: number; wantJump: number; wall: number; wx: number; wz: number;
  dashes: number; dashMax: number; dashT: number; dashX: number; dashZ: number; dashBack: number;
  slide: number; slideWait: number; low: boolean; aiming: number; bloom: number;
  kick: number; nades: number; rage: number; slow: boolean;
  /** seconds left to start the heart again; 0: it is beating */ arrest: number; restarts: number; safe: number; wet: boolean;
  alive: boolean; up: number; side: number;
}
export interface Foe extends Body {
  id: number; kind: FoeId; k: Kind; hp: number; max: number; yaw: number; pitch: number; face: number; gun: GunId | null; alive: boolean;
  /** leaving a door, coming down a rope, or about their business */ way: 'out' | 'rope' | 'on'; to: V3 | null; node: number; perch: V3 | null;
  sees: boolean; seen: number; look: number; strafe: number; turn: number; speed: number;
  /** taking aim (seconds in), rounds left in the burst, seconds till the next */ wind: number; left: number; wait: number; aimAt: V3; lunge: number;
  flung: number; stag: number; mine: number; hurtT: number; throwT: number; dodge: number; stage: number; stuck: number;
}
export interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; by: number; passed: boolean }
export interface Nade { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; mine: boolean; id: number }
export interface Drop { id: number; gun: GunId | 'beats' | 'nade'; x: number; y: number; z: number; vy: number; t: number }
export type How = GunId | 'kick' | 'blast' | 'fall' | 'wall' | 'bounce';
export type Ev =
  | { e: 'shot'; gun: GunId; mine: boolean; from: V3; to: V3[]; id: number }
  | { e: 'hit'; id: number; at: V3; dir: V3; head: boolean; dmg: number; how: How }
  | { e: 'kill'; id: number; at: V3; dir: V3; head: boolean; how: How; beats: number; score: number; tags: string[]; hard: number; /** how they were moving (they are gone from the list by the time this is read) */ vel: V3 }
  | { e: 'mark'; at: V3; n: V3; m: string } | { e: 'pane'; i: number; at: V3; dir: V3 } | { e: 'heater'; i: number } | { e: 'blast'; at: V3; r: number }
  | { e: 'hurt'; dmg: number; from: V3 | null } | { e: 'whip'; at: V3 } | { e: 'reload'; t: number } | { e: 'loaded' } | { e: 'dry' } | { e: 'swap'; gun: GunId }
  | { e: 'jump'; n: number } | { e: 'land'; v: number } | { e: 'dash' } | { e: 'slide' } | { e: 'vent'; at: V3 } | { e: 'kick'; hit: boolean } | { e: 'throw' } | { e: 'bounce'; at: V3 } | { e: 'splash'; at: V3; v: number }
  | { e: 'arrest' } | { e: 'restart' } | { e: 'dead'; how: string } | { e: 'slow'; on: boolean } | { e: 'got'; what: Drop['gun']; fresh: boolean; at: V3 }
  | { e: 'wave'; n: number; name: string } | { e: 'clear'; n: number } | { e: 'perks' } | { e: 'took'; id: PerkId } | { e: 'heli' } | { e: 'lift'; i: number; open: boolean } | { e: 'foe'; id: number } | { e: 'boss' } | { e: 'won' } | { e: 'slash'; id: number } | { e: 'wind'; id: number } | { e: 'land2'; id: number; v: number } | { e: 'step'; at: V3; k: number };

export const EYE = 1.62, LOW = 0.95, TALL = 1.78, G = 21;
const RUN = 8.6, ARREST = 5;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const aimDir = (yaw: number, pitch: number): V3 => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
const vec = (a: Vec): V3 => ({ x: a[0], y: a[1], z: a[2] });

export class Sim {
  readonly s = new Space();
  readonly ways = new Ways(this.s);
  p!: Player;
  foes: Foe[] = []; shots: Shot[] = []; nades: Nade[] = []; drops: Drop[] = []; ev: Ev[] = [];
  heaters = HEATERS.map((h) => ({ at: vec(h), hp: 30, on: true, fuse: 0 }));
  phase: 'ready' | 'fight' | 'rest' | 'pick' | 'dead' = 'ready';
  t = 0; wave = 0; score = 0; kills = 0; heads = 0; best = 0; fell = 0; hits = 0; fired = 0;
  /** the pulse, 0 to 5.99: how well it is going */ pulse = 0; private lastHow = ''; private recent: number[] = [];
  perks: Partial<Record<PerkId, number>> = {}; offer: PerkId[] = [];
  queue: FoeId[] = []; private spawnT = 0; heliT = -1; private heliLeft: FoeId[] = []; private ropeT = 0; restT = 0; won = false;
  private liftT = [0, 0]; private wayT = 0; private id = 0; private safeAt: V3 = vec(START); vents = VENTS.map(() => 0);
  /** 0..1: how fast the world goes */ pace = 1; own = 1;
  easy = 1;
  rnd: () => number;
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; this.reset(); }

  reset() {
    this.s.mend();
    const [x, y, z] = START;
    this.p = { x, y, z, vx: 0, vy: 0, vz: 0, r: 0.32, h: TALL, grounded: true, yaw: 0, pitch: 0, heart: 100, max: 100, guns: { pistol: { mag: 14, spare: Infinity } }, held: 'pistol', reload: 0, swap: 0, gap: 0, jumps: 0, coyote: 0, wantJump: 0, wall: 0, wx: 0, wz: 0, dashes: 2, dashMax: 2, dashT: 0, dashX: 0, dashZ: 0, dashBack: 0, slide: 0, slideWait: 0, low: false, aiming: 0, bloom: 0, kick: 0, nades: 2, rage: 40, slow: false, arrest: 0, restarts: 1, safe: 0, wet: false, alive: true, up: 0, side: 0 };
    this.foes = []; this.shots = []; this.nades = []; this.drops = []; this.ev = [];
    for (const h of this.heaters) { h.on = true; h.hp = 30; h.fuse = 0; }
    this.t = this.score = this.kills = this.heads = this.best = this.fell = this.hits = this.fired = this.pulse = this.wave = 0;
    this.perks = {}; this.queue = []; this.heliT = -1; this.heliLeft = []; this.won = false; this.phase = 'ready'; this.safeAt = vec(START); this.recent = []; this.pace = this.own = 1; this.liftT = [0, 0]; this.vents.fill(0);
  }
  /** the first waves let somebody find their feet */
  private get gentle() { return [0.62, 0.74, 0.88][this.wave] ?? 1; }
  has(p: PerkId) { return this.perks[p] ?? 0; }
  mag(g: GunId) { return Math.round(GUNS[g].mag * (1 + 0.5 * this.has('mags'))); }
  get alive() { let n = 0; for (const f of this.foes) if (f.alive) n++; return n; }
  get left() { return this.queue.length + this.heliLeft.length + this.alive; }
  private e(e: Ev) { this.ev.push(e); }

  start(wave = 0) {
    this.wave = wave;
    const w = waveAt(wave), q: FoeId[] = [];
    for (const [k, n] of Object.entries(w.who) as [FoeId, number][]) for (let i = 0; i < n; i++) q.push(k);
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    // (the big ones come once it has got going)
    for (const big of ['bruiser', 'broker'] as const) for (let i = 0; i < 3; i++) { const at = q.indexOf(big); if (at >= 0 && at < 3) { q.splice(at, 1); q.splice(Math.min(q.length, 3 + Math.floor(this.rnd() * 3)), 0, big); } }
    this.queue = q; this.heliLeft = [];
    if (w.heli) { for (let i = 0; i < w.heli; i++) { const at = q.findIndex((k) => k === 'gunner' || k === 'suit'); if (at >= 0) this.heliLeft.push(q.splice(at, 1)[0]); } this.heliT = 0; this.ropeT = 6; this.e({ e: 'heli' }); }
    this.phase = 'fight'; this.spawnT = 0.6; this.p.restarts = 1 + this.has('paddles');
    this.p.nades = Math.min(6, this.p.nades + (wave ? 1 : 0) + 2 * this.has('pins'));
    this.e({ e: 'wave', n: wave, name: w.name });
  }
  take(id: PerkId) {
    if (this.phase !== 'pick') return;
    this.perks[id] = this.has(id) + 1;
    const p = this.p;
    if (id === 'big') { p.max += 25; p.heart += 25; }
    if (id === 'lung') p.dashMax++;
    this.e({ e: 'took', id });
    this.phase = 'rest'; this.restT = 2.6;
  }
  private deal() {
    const all = (Object.keys(PERKS) as PerkId[]).filter((k) => this.has(k) < PERKS[k].max);
    this.offer = [];
    while (this.offer.length < 3 && all.length) this.offer.push(all.splice(Math.floor(this.rnd() * all.length), 1)[0]);
  }

  // -------------------------------------------------------------------------------- a moment of it
  step(real: number, i: Input) {
    const p = this.p;
    real = Math.min(real, 0.05);
    const want = this.phase === 'dead' ? 0.25 : this.phase === 'pick' ? 0.12 : p.arrest > 0 ? 0.34 : p.slow ? 0.3 : 1;
    this.pace += (want - this.pace) * (1 - Math.exp(-real * 14));
    this.own = this.phase === 'dead' ? this.pace : this.phase === 'pick' ? 0.12 : p.arrest > 0 ? Math.max(this.pace, 0.62) : p.slow ? Math.max(this.pace, 0.6) : this.pace;
    const dt = real * this.pace, pd = real * this.own;
    this.t += dt;
    if (p.alive) this.player(pd, real, i);
    this.wayT -= real;
    if (this.wayT <= 0) { this.wayT = 0.28; this.ways.aim(p); }
    for (const f of this.foes) this.foe(f, dt);
    this.apart();
    this.fly(dt); this.lob(dt); this.pick(dt);
    for (const [n, h] of this.heaters.entries()) if (h.on && h.fuse > 0 && (h.fuse -= dt) <= 0) this.burst(n);
    for (let k = 0; k < this.vents.length; k++) this.vents[k] = Math.max(0, this.vents[k] - dt);
    this.liftT.forEach((v, k) => { if (v > 0 && (this.liftT[k] = v - dt) <= 0) { if (this.foes.some((f) => f.alive && f.way === 'out' && Math.abs(f.x - (k ? 2 : -2)) < 1.4 && f.z < -5.2)) this.liftT[k] = 0.4; else { this.s.lifts[k].on = true; this.e({ e: 'lift', i: k, open: false }); } } });
    this.foes = this.foes.filter((f) => f.alive);
    this.pulse = Math.max(0, this.pulse - dt * (0.09 + this.pulse * 0.035));
    this.run(dt, real);
  }

  /** who comes next, and whether that was the last of them */
  private run(dt: number, real: number) {
    if (this.heliT >= 0) {
      this.heliT += dt;
      if (this.heliT > 5.2 && this.heliLeft.length && (this.ropeT -= dt) <= 5) {
        this.ropeT = 5.7;
        const f = this.add(this.heliLeft.shift()!, { x: PAD.x + (this.heliLeft.length % 2 ? 1.05 : -1.05), y: 8.6, z: PAD.z - 0.2 });
        f.way = 'rope'; f.to = { x: PAD.x + (this.rnd() - 0.5) * 7, y: PAD.y, z: PAD.z + (this.rnd() - 0.5) * 7 };
      }
      if (this.heliT > 17 && !this.heliLeft.length) this.heliT = -1;
    }
    if (this.phase === 'fight') {
      const w = waveAt(this.wave);
      if (this.queue.length && this.alive < w.up && (this.spawnT -= dt) <= 0) { this.spawnT = Math.max(0.35, 1.25 - this.wave * 0.07) * (0.7 + this.rnd() * 0.6); this.come(this.queue.shift()!); }
      // (the last few are hurried along, so nobody has to be looked for)
      if (!this.left) {
        this.phase = 'rest'; this.restT = 1.6; this.p.slow = false;
        this.e({ e: 'clear', n: this.wave });
        this.score += 500 + this.wave * 250;
        this.shots.length = 0;
        if (this.wave === WAVES.length - 1 && !this.won) { this.won = true; this.e({ e: 'won' }); }
        this.offer = [];
      }
    } else if (this.phase === 'rest' && this.p.alive) {
      this.p.heart = Math.min(this.p.max, this.p.heart + real * 14);
      if ((this.restT -= real) <= 0) { if (!this.offer.length) { this.deal(); this.phase = 'pick'; this.e({ e: 'perks' }); } else { this.offer = []; this.start(this.wave + 1); } }
    }
  }
  private come(kind: FoeId) {
    const p = this.p;
    let best = DOORS[0], top = -1e9;
    for (const d of DOORS) {
      const l = Math.hypot(d.at[0] - p.x, d.at[2] - p.z), busy = this.foes.some((f) => f.alive && Math.hypot(f.x - d.at[0], f.z - d.at[2]) < 1.1);
      const v = this.rnd() * 14 - Math.abs(l - 19) * 0.8 - (l < 8 ? 30 : 0) - (busy ? 60 : 0) + (d.lift !== undefined ? 3 : 0);
      if (v > top) { top = v; best = d; }
    }
    const f = this.add(kind, vec(best.at));
    f.to = vec(best.out);
    if (best.lift !== undefined) { if (this.s.lifts[best.lift].on) { this.s.lifts[best.lift].on = false; this.e({ e: 'lift', i: best.lift, open: true }); } this.liftT[best.lift] = 2.2; f.wait = 0.5; }
  }
  add(kind: FoeId, at: V3): Foe {
    const k = KINDS[kind], hp = k.hp * (kind === 'broker' ? 1 : 1 + Math.max(0, this.wave - 4) * 0.05) * (this.wave >= WAVES.length && kind === 'broker' ? 1.3 : 1);
    const f: Foe = { ...at, vx: 0, vy: 0, vz: 0, r: 0.3 * k.size, h: 1.78 * k.size, grounded: false, id: ++this.id, kind, k, hp, max: hp, yaw: 0, pitch: 0, face: 0, gun: k.gun, alive: true, way: 'out', to: null, node: -1, perch: null, sees: false, seen: -9, look: this.rnd() * 0.2, strafe: this.rnd() < 0.5 ? 1 : -1, turn: 1, speed: 0, wind: 0, left: 0, wait: 0.4 + this.rnd() * 0.8, aimAt: { ...at }, lunge: 0, flung: 0, stag: 0, mine: -9, hurtT: 0, throwT: 4 + this.rnd() * 4, dodge: 2, stage: 0, stuck: 0 };
    f.yaw = Math.atan2(-(this.p.x - f.x), -(this.p.z - f.z));
    if (kind === 'sniper') { const free = PERCHES.filter((q) => !this.foes.some((o) => o.alive && o.perch && o.perch.x === q[0] && o.perch.z === q[2])); if (free.length) f.perch = vec(free[Math.floor(this.rnd() * free.length)]); }
    this.foes.push(f);
    this.e({ e: 'foe', id: f.id });
    if (kind === 'broker') this.e({ e: 'boss' });
    return f;
  }

  // -------------------------------------------------------------------------------- the player
  eye(): V3 { const p = this.p; return { x: p.x, y: p.y + p.h - (TALL - EYE), z: p.z }; }
  private player(dt: number, real: number, i: Input) {
    const p = this.p, yaw = (p.yaw = i.yaw), sin = Math.sin(yaw), cos = Math.cos(yaw);
    p.pitch = i.pitch;
    // ---- the heart
    if (p.arrest > 0) {
      p.arrest -= real;
      if (p.arrest <= 0) return this.die('stopped');
    } else if (this.phase === 'fight') {
      p.heart -= dt * this.gentle * (2.4 + Math.min(this.wave, 14) * 0.13) * 0.82 ** this.has('cold') * this.easy;
      if (p.heart <= 0) this.stop('stopped');
    }
    p.safe -= dt;
    if (p.slow) { p.rage -= (real * 21) / (1 + 0.6 * this.has('overtime')); if (p.rage <= 0) { p.rage = 0; p.slow = false; this.e({ e: 'slow', on: false }); } }
    if (i.slow && (this.phase === 'fight')) { if (p.slow) { p.slow = false; this.e({ e: 'slow', on: false }); } else if (p.rage >= 20 && p.arrest <= 0) { p.slow = true; this.e({ e: 'slow', on: true }); } }
    // ---- getting about
    let wx = i.x * cos + i.z * sin, wz = -i.x * sin + i.z * cos;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    const sp = Math.hypot(p.vx, p.vz);
    if (p.dashes < p.dashMax && (p.dashBack += dt) > 1.25) { p.dashes++; p.dashBack = 0; }
    if (i.dash && p.dashes > 0 && p.dashT <= 0) {
      p.dashes--; p.dashT = 0.16; p.slide = 0;
      [p.dashX, p.dashZ] = wl > 0.1 ? [wx, wz] : [-sin, -cos];
      const l = Math.hypot(p.dashX, p.dashZ); p.dashX /= l; p.dashZ /= l;
      p.vy = Math.max(0, p.vy * 0.3);
      this.e({ e: 'dash' });
    }
    p.slideWait -= dt;
    p.wet = p.x > POOL.x0 && p.x < POOL.x1 && p.z > POOL.z0 && p.z < POOL.z1 && p.y < -0.3;
    const wantLow = i.crouch;
    if (wantLow && !p.low && p.grounded && sp > 5.5 && p.slideWait <= 0 && !p.wet) {
      const k = Math.max(sp, 13.2) / sp;
      p.vx *= k; p.vz *= k; p.slide = this.has('skates') ? 1.5 : 0.85; p.slideWait = 0.55; this.e({ e: 'slide' });
    }
    p.slide = p.grounded || p.slide <= 0 ? p.slide - dt : p.slide;
    if (p.slide > 0 && (!wantLow || sp < 4.5)) p.slide = 0;
    const low = wantLow || (p.low && !!this.s.touching(p.x, p.y + 0.01, p.z, p.r, TALL));
    p.low = low;
    p.h += clamp((low ? TALL - (EYE - LOW) : TALL) - p.h, -dt * 6, dt * 5);
    if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dashX * 25; p.vz = p.dashZ * 25; if (p.dashT <= 0) { p.vx = p.dashX * 11.5; p.vz = p.dashZ * 11.5; } }
    else if (p.grounded) {
      const top = (low && p.slide <= 0 ? 4.2 : p.wet ? 5.2 : RUN) * (1 - p.aiming * 0.28);
      if (p.slide > 0) { const k = Math.exp(-dt * 0.75); p.vx = p.vx * k + wx * dt * 9; p.vz = p.vz * k + wz * dt * 9; }
      else { const k = 1 - Math.exp(-dt * (wl > 0.1 ? 13 : 15)); p.vx += (wx * top - p.vx) * k; p.vz += (wz * top - p.vz) * k; }
    } else if (wl > 0.1) {
      // in the air: turned towards where they push, and never slowed for going faster than a run
      const was = Math.max(sp, RUN * 0.9); p.vx += wx * 34 * dt; p.vz += wz * 34 * dt;
      const now = Math.hypot(p.vx, p.vz); if (now > was) { p.vx *= was / now; p.vz *= was / now; }
    }
    p.wantJump = i.jump ? 0.13 : p.wantJump - dt;
    p.coyote = p.grounded ? 0.11 : p.coyote - dt;
    p.wall -= dt;
    if (p.grounded) p.jumps = 0;
    if (p.wantJump > 0) {
      const n = p.coyote > 0 ? 1 : p.wall > 0 ? 2 : p.jumps < 1 + this.has('feather') ? 3 : 0;
      if (n) {
        p.vy = 8.1; p.wantJump = 0; p.coyote = 0; p.grounded = false; p.dashT = 0;
        if (n === 2) { p.vx += p.wx * 7.5; p.vz += p.wz * 7.5; p.wall = 0; }
        if (n === 3) { p.jumps++; if (wl > 0.1) { const v = Math.max(sp, 6); p.vx = p.vx * 0.35 + wx * v * 0.65; p.vz = p.vz * 0.35 + wz * v * 0.65; } }
        this.e({ e: 'jump', n });
      }
    }
    if (p.dashT <= 0) p.vy -= G * dt * (p.vy > 0 && !i.jumpHeld ? 1.25 : 1);
    const air = !p.grounded, vx = p.vx, vz = p.vz, vy = p.vy, was = p.wet;
    const o = this.s.move(p, dt, 0.42);
    if (o.wall) {
      const s = o.wall, fast = Math.hypot(vx, vz);
      if (s.pane >= 0 && s.on && fast > 10.5) { this.smash(s.pane, { x: p.x - o.nx * 0.3, y: p.y + 1, z: p.z - o.nz * 0.3 }, { x: vx / fast, y: 0, z: vz / fast }); p.vx = vx; p.vz = vz; }
      else if (air && !p.grounded) {
        p.wall = 0.16; p.wx = o.nx; p.wz = o.nz;
        // up over a ledge that is within reach
        const up = s.y1 - p.y; if (up > 0 && up < 1.25 && (wx * -o.nx + wz * -o.nz) > 0.3 && !this.s.touching(p.x - o.nx * 0.5, s.y1 + 0.02, p.z - o.nz * 0.5, p.r, 1.1)) { p.vy = Math.max(p.vy, Math.sqrt(2 * G * (up + 0.12))); p.vx = -o.nx * 4 + wx * 2; p.vz = -o.nz * 4 + wz * 2; }
      }
    }
    if (air && p.grounded && o.land > 2) this.e({ e: 'land', v: o.land });
    if (p.wet !== was || (p.x > POOL.x0 && p.x < POOL.x1 && p.z > POOL.z0 && p.z < POOL.z1 && p.y < -0.2 && vy < -4 && !was)) this.e({ e: 'splash', at: { x: p.x, y: POOL.water, z: p.z }, v: Math.abs(vy) });
    VENTS.forEach((v, n) => { if (this.vents[n] <= 0 && p.grounded && Math.abs(p.y - v.y) < 0.15 && Math.hypot(p.x - v.x, p.z - v.z) < VENT_R) { p.vy = v.up; p.grounded = false; p.coyote = 0; p.jumps = 0; this.vents[n] = 0.6; if (n === 0) this.sky(); this.e({ e: 'vent', at: vec([v.x, v.y, v.z]) }); } });
    if (p.grounded && Math.abs(p.x) < X - 0.9 && Math.abs(p.z) < Z - 0.9) this.safeAt = { x: p.x, y: p.y, z: p.z };
    if (p.y < -9) {
      Object.assign(p, { ...this.safeAt, vx: 0, vy: 0, vz: 0, safe: 0 }); p.y += 0.05;
      this.fell++; this.hurt(28, null, true);
      p.safe = 1.2;
    }
    // ---- the gun
    const g = GUNS[p.held], a = p.guns[p.held]!, quick = 1 / (1 + 0.4 * this.has('hands'));
    p.aiming = clamp(p.aiming + ((i.aim && p.reload <= 0 && p.swap <= 0 ? 1 : 0) - 0.5) * 2 * (dt / g.ads), 0, 1);
    p.bloom = Math.max(0, p.bloom - dt * 5);
    p.gap -= dt; p.kick -= dt;
    if (i.gun && i.gun !== p.held && p.guns[i.gun]) this.hold(i.gun);
    if (i.next) { const own = GUN_LIST.filter((q) => p.guns[q]); this.hold(own[(own.indexOf(p.held) + i.next + own.length) % own.length]); }
    if (p.swap > 0) p.swap -= dt / quick;
    if (p.reload > 0 && (p.reload -= dt / quick) <= 0) { const n = Math.min(this.mag(p.held) - a.mag, a.spare); a.mag += n; a.spare -= n; p.reload = 0; this.e({ e: 'loaded' }); }
    const full = a.mag >= this.mag(p.held);
    if (((i.reload && !full) || (a.mag <= 0 && p.gap <= -0.05)) && p.reload <= 0 && p.swap <= 0) {
      if (a.spare > 0) { p.reload = g.reload; this.e({ e: 'reload', t: g.reload * quick }); }
      else if (a.mag <= 0) { const own = GUN_LIST.filter((q) => p.guns[q] && (p.guns[q]!.mag > 0 || p.guns[q]!.spare > 0)); this.e({ e: 'dry' }); this.hold(own[own.length - 1]); }
    }
    if (i.fire && p.gap <= 0 && p.swap <= 0 && p.reload <= 0 && a.mag > 0 && (g.auto || !this.held_)) this.shoot(i.help);
    this.held_ = i.fire;
    if (i.kick && p.kick <= 0) this.boot();
    if (i.nade && p.nades > 0) {
      p.nades--; const d = aimDir(yaw, p.pitch), e = this.eye();
      this.nades.push({ x: e.x + d.x * 0.4, y: e.y + d.y * 0.4 - 0.1, z: e.z + d.z * 0.4, vx: d.x * 19 + p.vx * 0.4, vy: d.y * 19 + 3.2, vz: d.z * 19 + p.vz * 0.4, t: 1.35, mine: true, id: ++this.id });
      this.e({ e: 'throw' });
    }
  }
  private held_ = false;
  /** the glass over the dance floor goes when somebody is thrown up through it */
  private sky() { this.s.panes.forEach((q, n) => { if (q.s.on && q.s.y0 > 5 && q.s.y1 < 5.3) this.smash(n, { x: (q.s.x0 + q.s.x1) / 2, y: q.s.y0, z: 0 }, { x: 0, y: 1, z: 0 }); }); }
  hold(g: GunId) { const p = this.p; if (g === p.held) return; p.held = g; p.reload = 0; p.swap = 0.26; this.e({ e: 'swap', gun: g }); }

  private shoot(help: number) {
    const p = this.p, g = GUNS[p.held], a = p.guns[p.held]!, e = this.eye(), to: V3[] = [];
    a.mag--; p.gap = g.gap; this.fired++;
    const sliding = p.slide > 0, sp = Math.hypot(p.vx, p.vz), wide = (g.hip * (1 - p.aiming) + g.aim * p.aiming) * (g.pellets > 1 ? 1 : 1 + p.bloom * 0.8 + (sp > 9 && !sliding ? 0.35 : 0));
    let k = 1 + 0.4 * this.has('glass');
    if (sliding && this.has('skates')) k *= 1.6;
    if (!p.grounded && this.has('feather')) k *= 1.5;
    let any = false;
    for (let n = 0; n < g.pellets; n++) {
      const r = Math.sqrt(this.rnd()) * wide, q = this.rnd() * 6.283, d = aimDir(p.yaw + Math.cos(q) * r, p.pitch + Math.sin(q) * r);
      const end = this.trace(e, d, g.dmg * k, p.held, help, g.pierce, any);
      any ||= end.hit;
      to.push(end.at);
    }
    if (any) this.hits++;
    p.bloom = Math.min(1.6, p.bloom + 0.32);
    p.up += g.up; p.side += (this.rnd() - 0.5) * 2 * g.side;
    this.e({ e: 'shot', gun: p.held, mine: true, from: e, to, id: 0 });
  }
  /** one round: through glass, into whoever is first in the way, on through them if it can */
  private trace(o: V3, d: V3, dmg: number, how: How, help: number, pierce: number, quiet = false, jumped = false): { at: V3; hit: boolean } {
    let from = o, gone = 0, any = false;
    const g = how in GUNS ? GUNS[how as GunId] : GUNS.carbine, skip = new Set<number>();
    for (let n = 0; n < 9; n++) {
      const w = this.s.ray(from, d, 140 - gone), wall = w ? w.t : 140 - gone, f = this.who(from, d, wall, help, skip, gone);
      const hh = this.heaterOn(from, d, f ? f.t : wall);
      if (hh) { this.hitHeater(hh.i, dmg); return { at: hh.at, hit: any }; }
      if (f) {
        skip.add(f.f.id);
        const dist = gone + f.t, fade = dist < g.far * 0.35 ? 1 : 1 - (1 - g.keep) * Math.min(1, (dist - g.far * 0.35) / (g.far * 0.9));
        this.strike(f.f, dmg * fade * (f.head ? 2.4 : f.f.k.armour), f.at, d, f.head, how, g.push);
        any = true;
        if (pierce-- <= 0) return { at: f.at, hit: true };
        continue;
      }
      if (!w) return { at: { x: from.x + d.x * wall, y: from.y + d.y * wall, z: from.z + d.z * wall }, hit: any };
      if (w.s.pane >= 0) { this.smash(w.s.pane, w, d); from = { x: w.x + d.x * 0.02, y: w.y + d.y * 0.02, z: w.z + d.z * 0.02 }; gone += w.t; continue; }
      this.e({ e: 'mark', at: { x: w.x, y: w.y, z: w.z }, n: w.n, m: w.s.m });
      if (this.has('bounce') && !jumped && !any && !quiet) {
        const at = { x: w.x + w.n.x * 0.05, y: w.y + w.n.y * 0.05, z: w.z + w.n.z * 0.05 };
        let best: Foe | null = null, l = 13;
        for (const q of this.foes) { if (!q.alive) continue; const c = { x: q.x, y: q.y + 1.2 * q.k.size, z: q.z }, m = Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z); if (m < l && this.s.clear(at, c)) { l = m; best = q; } }
        if (best) { const c = { x: best.x - at.x, y: best.y + 1.2 * best.k.size - at.y, z: best.z - at.z }, m = Math.hypot(c.x, c.y, c.z), end = this.trace(at, { x: c.x / m, y: c.y / m, z: c.z / m }, dmg * 0.6, 'bounce', 0.1, 0, true, true); this.e({ e: 'shot', gun: 'pistol', mine: true, from: at, to: [end.at], id: -1 }); }
      }
      return { at: { x: w.x, y: w.y, z: w.z }, hit: any };
    }
    return { at: from, hit: any };
  }
  /** the first of them on a line: a ball for the head, an upright post for the rest */
  private who(o: V3, d: V3, max: number, help: number, skip: Set<number>, gone: number): { f: Foe; t: number; at: V3; head: boolean } | null {
    let best = max, out: { f: Foe; t: number; at: V3; head: boolean } | null = null;
    for (const f of this.foes) {
      if (!f.alive || skip.has(f.id)) continue;
      const cx = f.x - o.x, cz = f.z - o.z, along = cx * d.x + (f.y + 0.9 - o.y) * d.y + cz * d.z;
      if (along < -1 || along > best + 1.5) continue;
      const k = f.k.size, ease = 0.03 + help * Math.min(0.3, 0.012 * (along + gone)), down = f.flung > 0;
      // head
      const hy = f.y + (down ? 1.2 : 1.63) * k - o.y, b = cx * d.x + hy * d.y + cz * d.z, r = 0.155 * k + ease * 0.8, q = cx * cx + hy * hy + cz * cz - b * b;
      let t = q < r * r ? b - Math.sqrt(r * r - q) : 1e9, head = t < 1e9;
      // body
      const R = 0.27 * k + ease, A = d.x * d.x + d.z * d.z, B = cx * d.x + cz * d.z, C = cx * cx + cz * cz - R * R, D = B * B - A * C;
      if (D > 0 && A > 1e-6) { const u = (B - Math.sqrt(D)) / A, y = o.y + d.y * u; if (u > -0.2 && y > f.y && y < f.y + 1.52 * k && u < t - 0.12) { t = u; head = false; } }
      if (t > 0 && t < best) { best = t; out = { f, t, at: { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, head }; }
    }
    return out;
  }
  private heaterOn(o: V3, d: V3, max: number): { i: number; at: V3 } | null {
    for (const [i, h] of this.heaters.entries()) {
      if (!h.on) continue;
      const cx = h.at.x - o.x, cz = h.at.z - o.z, A = d.x * d.x + d.z * d.z, B = cx * d.x + cz * d.z;
      if (A < 1e-6) continue;
      const u = B / A, y = o.y + d.y * u, l = Math.hypot(cx - d.x * u, cz - d.z * u);
      if (u > 0 && u < max && y > h.at.y && y < h.at.y + 2.4 && l < (y < h.at.y + 0.6 ? 0.26 : y > h.at.y + 1.85 ? 0.3 : 0.12)) return { i, at: { x: o.x + d.x * u, y, z: o.z + d.z * u } };
    }
    return null;
  }
  private hitHeater(i: number, dmg: number) { const h = this.heaters[i]; if (!h.on) return; h.hp -= dmg; if (h.hp <= 0 && h.fuse <= 0) h.fuse = 0.08; }
  private burst(i: number) { const h = this.heaters[i]; h.on = false; this.e({ e: 'heater', i }); this.blast({ x: h.at.x, y: h.at.y + 0.9, z: h.at.z }, 5.6, 190, true); }
  smash(i: number, at: V3, dir: V3) { const q = this.s.panes[i]; if (!q.s.on) return; q.s.on = false; this.e({ e: 'pane', i, at: { x: at.x, y: at.y, z: at.z }, dir }); }

  private boot() {
    const p = this.p, d = aimDir(p.yaw, clamp(p.pitch, -0.4, 0.8)), steel = this.has('boot'), e = this.eye();
    p.kick = 0.5;
    let hit = false;
    const near = this.foes.filter((f) => { if (!f.alive) return false; const x = f.x - p.x, z = f.z - p.z, l = Math.hypot(x, z); return l < 2.7 + f.k.size * 0.2 && Math.abs(f.y - p.y) < 1.9 && (l < 0.8 || (x * d.x + z * d.z) / l / Math.hypot(d.x, d.z) > (steel ? 0.3 : 0.55)); }).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    for (const f of steel ? near : near.slice(0, 2)) {
      hit = true;
      const v = (steel ? 19 : 14.5) * f.k.light;
      f.flung = 1; f.wind = 0; f.left = 0; f.grounded = false; f.vx = d.x * v + p.vx * 0.35; f.vz = d.z * v + p.vz * 0.35; f.vy = Math.max(3.6, 5.2 * f.k.light + d.y * 9);
      f.y += 0.03;
      this.strike(f, steel ? 70 : 32, { x: f.x, y: f.y + 1, z: f.z }, d, false, 'kick', 0);
    }
    const w = this.s.ray(e, d, 2.4);
    if (w && w.s.pane >= 0) { this.smash(w.s.pane, w, d); hit = true; }
    for (const [i, h] of this.heaters.entries()) if (h.on && Math.hypot(h.at.x - p.x, h.at.z - p.z) < 2.2 && Math.abs(h.at.y - p.y) < 1 && (h.at.x - p.x) * d.x + (h.at.z - p.z) * d.z > 0) { h.fuse = 0.6; hit = true; void i; }
    if (hit && !p.grounded) p.vy = Math.max(p.vy, 4.5);
    this.e({ e: 'kick', hit });
  }

  /** somebody is hit */
  strike(f: Foe, dmg: number, at: V3, dir: V3, head: boolean, how: How, push: number) {
    if (!f.alive || dmg <= 0) return;
    f.hp -= dmg; f.mine = this.t; f.hurtT = 0.12;
    if (f.way !== 'rope' && f.flung <= 0) { f.vx += dir.x * push * f.k.light; f.vz += dir.z * push * f.k.light; }
    if (dmg > f.max * 0.28 && f.stag <= 0 && f.k.light > 0.5) { f.stag = 0.24; f.wind = 0; f.left = 0; }
    this.e({ e: 'hit', id: f.id, at, dir, head, dmg, how });
    if (f.hp <= 0) this.kill(f, at, dir, head, how, dmg);
  }
  private kill(f: Foe, at: V3, dir: V3, head: boolean, how: How, dmg: number) {
    const p = this.p, d = Math.hypot(f.x - p.x, f.z - p.z), tags: string[] = [];
    f.alive = false;
    this.kills++;
    this.recent = this.recent.filter((t) => this.t - t < 2.2); this.recent.push(this.t);
    let style = 0.34;
    const say = (s: string, k: number) => { tags.push(s); style += k; };
    if (head) { this.heads++; say('Headshot', 0.3); }
    if (how === 'fall') say('Long way down', 0.8);
    if (how === 'kick') say('Boot', 0.45);
    if (how === 'wall') say('Wallflower', 0.5);
    if (how === 'blast') say('Blown away', 0.3);
    if (how === 'bounce') say('Ricochet', 0.3);
    if (how in GUNS) {
      if (!p.grounded && p.y > 0.5) say('Airborne', 0.35);
      else if (p.slide > 0) say('Slide', 0.35);
      if (p.wet) say('Wet work', 0.3);
      if (d < 2.6) say('Point blank', 0.2); else if (d > 27) say('Long shot', 0.35);
      if (f.flung > 0) say('Clay pigeon', 0.6);
    }
    if (p.arrest > 0) say('Back from the dead', 0.8);
    if (this.recent.length > 1) say(['', '', 'Double', 'Triple', 'Quad', 'Five'][Math.min(5, this.recent.length)] ?? 'Massacre', 0.2 * this.recent.length);
    if (how === this.lastHow && !tags.length) style *= 0.6;
    this.lastHow = how;
    this.pulse = Math.min(5.99, this.pulse + style);
    this.best = Math.max(this.best, Math.floor(this.pulse));
    let beats = f.k.beats * (1 + Math.floor(this.pulse) * 0.07) * (head ? 1.35 * (1 + 0.6 * this.has('hollow')) : 1) * (how === 'fall' || how === 'kick' || how === 'wall' ? 1.35 : 1) * (d < 4 ? 1 + 0.4 * this.has('close') : 1);
    const score = Math.round((f.k.score * (1 + tags.length * 0.25) * (1 + Math.floor(this.pulse) * 0.25)) / 5) * 5;
    this.score += score;
    if (p.alive) {
      if (p.arrest > 0) { p.arrest = 0; p.heart = p.max * 0.35; p.safe = 1.1; this.e({ e: 'restart' }); }
      beats = Math.min(beats, p.max - p.heart);
      p.heart += beats;
      if (!p.slow) p.rage = Math.min(100, p.rage + 5 + style * 7);
    }
    this.e({ e: 'kill', id: f.id, at, dir, head, how, beats, score, tags, hard: Math.min(7, 1.6 + dmg * 0.034), vel: { x: f.vx, y: f.vy, z: f.vz } });
    if (f.gun && f.y > -3) this.drop(f.gun, f);
    if ((f.kind === 'breacher' || f.kind === 'bruiser') && this.rnd() < 0.6) this.drop('nade', f);
    if (head && this.has('powder')) this.blast({ x: f.x, y: f.y + 1.3, z: f.z }, 4.2, 95, true);
    if (f.kind === 'broker') for (const o of this.foes) if (o.alive) { o.stag = 1.5; }
  }
  private drop(gun: Drop['gun'], f: V3) { this.drops.push({ id: ++this.id, gun, x: f.x + (this.rnd() - 0.5) * 0.6, y: f.y + 0.9, z: f.z + (this.rnd() - 0.5) * 0.6, vy: 2.5, t: 24 }); }
  private pick(dt: number) {
    const p = this.p;
    this.drops = this.drops.filter((d) => {
      d.t -= dt;
      const f = this.s.floorUnder(d.x, d.y + 0.05, d.z) + 0.12;
      d.vy -= 14 * dt; d.y += d.vy * dt;
      if (d.y < f) { d.y = f; d.vy = 0; }
      if (d.t <= 0 || d.y < -6) return false;
      if (!p.alive || Math.hypot(d.x - p.x, d.z - p.z) > 1.7 || Math.abs(d.y - p.y - 0.5) > 1.7) return true;
      let fresh = false;
      if (d.gun === 'nade') { if (p.nades >= 6) return true; p.nades++; }
      else if (d.gun === 'beats') p.heart = Math.min(p.max, p.heart + 10);
      else {
        const g = GUNS[d.gun], a = p.guns[d.gun], top = g.mag * 5;
        if (d.gun === 'pistol') { /* there is always enough for it */ }
        else if (!a) { p.guns[d.gun] = { mag: this.mag(d.gun), spare: Math.round(g.mag * 1.2) }; fresh = true; this.hold(d.gun); }
        else { if (a.spare >= top) return true; a.spare = Math.min(top, a.spare + Math.ceil(g.mag * 0.9)); }
      }
      this.e({ e: 'got', what: d.gun, fresh, at: { x: d.x, y: d.y, z: d.z } });
      return false;
    });
  }

  hurt(dmg: number, from: V3 | null, sure = false) {
    const p = this.p;
    if (!p.alive || p.arrest > 0 || this.phase === 'dead' || this.phase === 'pick') return;
    if (!sure && (p.dashT > 0 || p.safe > 0)) return;
    dmg *= (1 + 0.2 * this.has('glass')) * (sure ? 1 : this.gentle);
    p.heart -= dmg;
    this.pulse = Math.max(0, this.pulse - dmg * 0.018);
    this.e({ e: 'hurt', dmg, from });
    if (p.heart <= 0) this.stop('shot');
  }
  private stop(how: string) {
    const p = this.p;
    p.heart = 0;
    if (p.restarts > 0 && this.alive + this.queue.length + this.heliLeft.length > 0) { p.restarts--; p.arrest = ARREST; p.slow = false; this.e({ e: 'arrest' }); }
    else this.die(how);
  }
  private die(how: string) { const p = this.p; if (!p.alive) return; p.alive = false; p.arrest = 0; p.heart = 0; p.slow = false; this.phase = 'dead'; this.e({ e: 'dead', how }); }

  blast(at: V3, r: number, dmg: number, mine: boolean) {
    this.e({ e: 'blast', at, r });
    for (const f of [...this.foes]) {
      if (!f.alive) continue;
      const c = { x: f.x, y: f.y + 1, z: f.z }, x = c.x - at.x, y = c.y - at.y, z = c.z - at.z, l = Math.hypot(x, y, z);
      if (l > r || !this.s.clear(at, c)) continue;
      const k = 1 - (l / r) * 0.75, v = 12 * k * f.k.light, h = Math.hypot(x, z) || 1;
      if (f.k.light > 0.4 && f.way !== 'rope') { f.flung = 1; f.wind = f.left = 0; f.grounded = false; f.y += 0.03; f.vx = (x / h) * v; f.vz = (z / h) * v; f.vy = 3 + 5 * k * f.k.light; }
      this.strike(f, dmg * k * (mine ? 1 : 0.35), c, { x: x / (l || 1), y: 0.3, z: z / (l || 1) }, false, 'blast', 0);
    }
    for (const [n, q] of this.s.panes.entries()) if (q.s.on) { const x = clamp(at.x, q.s.x0, q.s.x1) - at.x, y = clamp(at.y, q.s.y0, q.s.y1) - at.y, z = clamp(at.z, q.s.z0, q.s.z1) - at.z, l = Math.hypot(x, y, z); if (l < r * 0.95) this.smash(n, { x: at.x + x, y: at.y + y, z: at.z + z }, { x: x / (l || 1), y: y / (l || 1), z: z / (l || 1) }); }
    for (const h of this.heaters) if (h.on && h.fuse <= 0 && Math.hypot(h.at.x - at.x, h.at.y - at.y, h.at.z - at.z) < r) h.fuse = 0.18 + this.rnd() * 0.15;
    const p = this.p, l = Math.hypot(p.x - at.x, p.y + 1 - at.y, p.z - at.z);
    if (l < r && this.s.clear(at, { x: p.x, y: p.y + 1, z: p.z })) { const k = 1 - l / r; this.hurt((mine ? 22 : 34) * k + 4, at); p.vx += ((p.x - at.x) / (l || 1)) * 11 * k; p.vz += ((p.z - at.z) / (l || 1)) * 11 * k; p.vy += 7 * k; p.grounded = false; }
  }
  private lob(dt: number) {
    this.nades = this.nades.filter((n) => {
      n.t -= dt;
      const k = Math.max(1, Math.ceil(dt / 0.012)), h = dt / k;
      for (let i = 0; i < k; i++) {
        n.vy -= 17 * h;
        const v = Math.hypot(n.vx, n.vy, n.vz), d = { x: n.vx / v, y: n.vy / v, z: n.vz / v }, w = this.s.ray(n, d, v * h + 0.05);
        if (w && w.s.pane >= 0 && v > 6) { this.smash(w.s.pane, w, d); n.vx *= 0.85; n.vz *= 0.85; continue; }
        if (w) { const q = n.vx * w.n.x + n.vy * w.n.y + n.vz * w.n.z; n.vx = (n.vx - w.n.x * q * 1.45) * 0.72; n.vy = (n.vy - w.n.y * q * 1.45) * 0.72; n.vz = (n.vz - w.n.z * q * 1.45) * 0.72; if (v > 2.5) this.e({ e: 'bounce', at: { x: n.x, y: n.y, z: n.z } }); }
        else { n.x += n.vx * h; n.y += n.vy * h; n.z += n.vz * h; }
        if (n.mine) for (const f of this.foes) if (f.alive && Math.hypot(f.x - n.x, f.z - n.z) < 0.55 && n.y > f.y && n.y < f.y + 1.9) n.t = Math.min(n.t, 0.02);
      }
      if (n.t > 0 && n.y > -20) return true;
      if (n.y > -20) this.blast({ x: n.x, y: n.y + 0.15, z: n.z }, n.mine ? 5.4 * (1 + 0.25 * this.has('pins')) : 4.6, n.mine ? 175 : 60, n.mine);
      return false;
    });
  }
  /** their rounds, on the way */
  private fly(dt: number) {
    const p = this.p, py = p.y + p.h * 0.55;
    this.shots = this.shots.filter((s) => {
      s.t -= dt;
      if (s.t <= 0) return false;
      const v = Math.hypot(s.vx, s.vy, s.vz), l = v * dt, d = { x: s.vx / v, y: s.vy / v, z: s.vz / v };
      let w = this.s.ray(s, d, l);
      for (let k = 0; w && w.s.pane >= 0 && k < 4; k++) { this.smash(w.s.pane, w, d); w = this.s.ray(s, d, l); }
      const far = w ? w.t : l;
      if (p.alive) {
        const cx = p.x - s.x, cy = py - s.y, cz = p.z - s.z, b = clamp(cx * d.x + cy * d.y + cz * d.z, 0, far), x = s.x + d.x * b - p.x, y = s.y + d.y * b, z = s.z + d.z * b - p.z;
        if (Math.hypot(x, z) < 0.3 && y > p.y + 0.05 && y < p.y + p.h + 0.05) { const f = this.foes.find((q) => q.id === s.by); this.hurt(s.dmg, f ? { x: f.x, y: f.y + 1.4, z: f.z } : { x: s.x - d.x * 5, y: s.y, z: s.z - d.z * 5 }); return false; }
        if (!s.passed && Math.hypot(x, y - py, z) < 1.3) { s.passed = true; this.e({ e: 'whip', at: { x: s.x + d.x * b, y, z: s.z + d.z * b } }); }
      }
      if (w) { this.e({ e: 'mark', at: { x: w.x, y: w.y, z: w.z }, n: w.n, m: w.s.m }); const h = this.heaterOn({ x: s.x, y: s.y, z: s.z }, d, far); if (h) this.hitHeater(h.i, 12); return false; }
      const h = this.heaterOn(s, d, l); if (h) { this.hitHeater(h.i, 12); return false; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      return true;
    });
  }

  // -------------------------------------------------------------------------------- the others
  private apart() {
    for (let i = 0; i < this.foes.length; i++) for (let k = i + 1; k < this.foes.length; k++) {
      const a = this.foes[i], b = this.foes[k], x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z), m = a.r + b.r + 0.12;
      if (l >= m || l < 1e-4 || Math.abs(a.y - b.y) > 1.5 || a.way !== 'on' || b.way !== 'on') continue;
      if ((a.flung > 0) !== (b.flung > 0)) { // one thrown into another takes them along
        const [f, o] = a.flung > 0 ? [a, b] : [b, a], v = Math.hypot(f.vx, f.vz);
        if (v > 5 && o.k.light > 0.4) { o.flung = 1; o.wind = o.left = 0; o.grounded = false; o.y += 0.03; o.vx = f.vx * 0.75; o.vz = f.vz * 0.75; o.vy = 3.4; f.vx *= 0.6; f.vz *= 0.6; this.strike(o, 26, { x: o.x, y: o.y + 1, z: o.z }, { x: f.vx / v, y: 0, z: f.vz / v }, false, 'wall', 0); continue; }
      }
      const d = (m - l) * 0.25, ax = a.x - (x / l) * d, az = a.z - (z / l) * d, bx = b.x + (x / l) * d, bz = b.z + (z / l) * d;
      if (!this.s.touching(ax, a.y + 0.05, az, a.r, a.h - 0.1)) { a.x = ax; a.z = az; }
      if (!this.s.touching(bx, b.y + 0.05, bz, b.r, b.h - 0.1)) { b.x = bx; b.z = bz; }
    }
  }
  /** how many of them may shoot at once: the rest wait their turn */
  private busy() { let n = 0; for (const f of this.foes) if (f.alive && (f.wind > 0 || f.left > 0) && f.kind !== 'blade') n++; return n; }

  private foe(f: Foe, dt: number) {
    if (!f.alive) return;
    const p = this.p, k = f.k, dx = p.x - f.x, dz = p.z - f.z, dy = p.y + p.h * 0.6 - (f.y + 1.4 * k.size), flat = Math.hypot(dx, dz), dist = Math.hypot(flat, dy);
    f.hurtT -= dt; f.wait -= dt; f.stag -= dt;
    if (f.y < -4) { f.mine > this.t - 6 ? this.kill(f, { x: f.x, y: f.y + 1, z: f.z }, { x: 0, y: -1, z: 0 }, false, 'fall', 60) : (f.alive = false); if (f.alive === false && f.mine <= this.t - 6) this.e({ e: 'kill', id: f.id, at: f, dir: { x: 0, y: -1, z: 0 }, head: false, how: 'fall', beats: 0, score: 0, tags: [], hard: 1, vel: { x: f.vx, y: f.vy, z: f.vz } }); return; }
    if (f.way === 'rope') {
      f.y -= dt * 5.2; f.yaw = Math.atan2(-dx, -dz); f.speed = 0;
      if (f.y <= PAD.y + 0.02) { f.y = PAD.y; f.grounded = true; f.way = 'on'; }
      return;
    }
    // ---- in the air, not by choice
    if (f.flung > 0) {
      f.vy -= G * 0.92 * dt;
      const vx = f.vx, vz = f.vz, v = Math.hypot(vx, vz), o = this.s.move(f, dt, 0.1, false);
      if (o.wall) {
        if (o.wall.pane >= 0) { this.smash(o.wall.pane, { x: f.x, y: f.y + 1, z: f.z }, { x: vx / (v || 1), y: 0, z: vz / (v || 1) }); f.vx = vx * 0.88; f.vz = vz * 0.88; }
        else if (v > 6.5) { this.e({ e: 'land2', id: f.id, v }); this.strike(f, v * 5.5, { x: f.x, y: f.y + 1, z: f.z }, { x: vx / v, y: 0.1, z: vz / v }, false, 'wall', 0); }
      }
      if (f.grounded) { const q = Math.exp(-dt * 5); f.vx *= q; f.vz *= q; if ((f.flung -= dt * (v < 3 ? 2.2 : 0.6)) <= 0) { f.flung = 0; f.stag = 0.35; f.node = -1; if (f.mine > this.t - 3 && o.land > 9) this.strike(f, o.land * 3, f, { x: 0, y: -1, z: 0 }, false, 'wall', 0); } }
      return;
    }
    // ---- what they can see
    if ((f.look -= dt) <= 0) { f.look = 0.14 + this.rnd() * 0.08; const e = this.eye(); f.sees = p.alive && dist < 70 && (this.s.clear({ x: f.x, y: f.y + 1.55 * k.size, z: f.z }, e) || this.s.clear({ x: f.x, y: f.y + 1.55 * k.size, z: f.z }, { x: p.x, y: p.y + 0.5, z: p.z })); if (f.sees) f.seen = this.t; }
    let gx = 0, gz = 0, want = 0;
    const boss = f.kind === 'broker';
    if (f.way === 'out') {
      const o = f.to!, l = Math.hypot(o.x - f.x, o.z - f.z);
      if (l < 0.5) { f.way = 'on'; f.node = -1; }
      else if (f.wait < 0.2 || f.gun) { gx = (o.x - f.x) / l; gz = (o.z - f.z) / l; want = Math.min(k.speed, 3.8); }
    } else if (f.stag <= 0 && p.alive) {
      const toward = () => { const n = this.ways.step(f, f); if (n) { const l = Math.hypot(n.x - f.x, n.z - f.z) || 1; gx = (n.x - f.x) / l; gz = (n.z - f.z) / l; want = k.speed; } else if (flat > 0.5) { gx = dx / flat; gz = dz / flat; want = k.speed * 0.7; } };
      if (f.kind === 'blade') {
        if (f.lunge > 0) { f.lunge -= dt; gx = -Math.sin(f.yaw); gz = -Math.cos(f.yaw); want = 11; if (dist < 1.75 && f.left > 0) { f.left = 0; this.hurt(k.dmg * (1 + Math.min(this.wave, 20) * 0.015) * this.easy, f); this.e({ e: 'slash', id: f.id }); } if (f.lunge <= 0) f.wait = k.rest; }
        else if (f.wind > 0) { if ((f.wind -= dt) <= 0) { f.lunge = 0.26; f.left = 1; } }
        else if (f.sees && dist < 3.1 && Math.abs(p.y - f.y) < 1.5 && f.wait <= 0) { f.wind = k.wind; this.e({ e: 'wind', id: f.id }); }
        else if (flat < 1.1) want = 0; else if (f.sees && flat < 4 && Math.abs(p.y - f.y) < 0.4) { gx = dx / flat; gz = dz / flat; want = k.speed; } else toward();
      } else if (f.perch && this.t - f.seen > -1) {
        const l = Math.hypot(f.perch.x - f.x, f.perch.z - f.z);
        if (l > 1 || Math.abs(f.perch.y - f.y) > 1) this.goPerch(f, (x, z) => { gx = x; gz = z; want = k.speed; });
        if (f.sees && l < 14) want *= f.wind > 0 ? 0 : 1;
      } else if (!f.sees || dist > k.far) toward();
      else {
        // in sight: side to side, closing or backing off, and never standing about for long
        if ((f.turn -= dt) <= 0) { f.turn = 0.7 + this.rnd() * 1.4; f.strafe = this.rnd() < 0.5 ? -1 : 1; if (this.rnd() < 0.22 && !boss) f.strafe = 0; }
        const back = flat < k.near ? -1 : flat > k.far * 0.72 ? 0.6 : 0, x = dx / (flat || 1), z = dz / (flat || 1);
        gx = -z * f.strafe + x * back; gz = x * f.strafe + z * back;
        const l = Math.hypot(gx, gz); if (l > 0.1) { gx /= l; gz /= l; want = k.speed * (f.wind > 0 || f.left > 0 ? 0.45 : 0.72); }
        // (not off an edge, and not into a wall)
        const ax = f.x + gx * 0.8, az = f.z + gz * 0.8; if (this.s.floorUnder(ax, f.y + 0.4, az) < f.y - 0.6 || Math.abs(ax) > X - 0.8 || Math.abs(az) > Z - 0.8) { f.strafe *= -1; want = 0; }
      }
      if (boss) this.boss(f, dt, dist);
    }
    if (f.stag > 0) want = 0;
    // ---- moving
    const q = 1 - Math.exp(-dt * (f.lunge > 0 ? 30 : 9));
    f.vx += (gx * want - f.vx) * q; f.vz += (gz * want - f.vz) * q; f.vy -= G * dt;
    if (f.dodge < 0) { f.vx = f.aimAt.x; f.vz = f.aimAt.z; }
    const o = this.s.move(f, dt, 0.42, true);
    if (o.wall && o.wall.pane >= 0 && (f.kind === 'blade' || f.kind === 'bruiser' || boss)) this.smash(o.wall.pane, { x: f.x - o.nx * 0.3, y: f.y + 1, z: f.z - o.nz * 0.3 }, { x: -o.nx, y: 0, z: -o.nz });
    if (o.wall) { f.strafe *= -1; if ((f.stuck += dt) > 0.7) { f.node = -1; f.stuck = 0; } }
    f.speed = Math.hypot(f.vx, f.vz);
    // ---- facing: at you when they see you, else the way they go
    const face = f.sees || f.wind > 0 || f.left > 0 ? Math.atan2(-dx, -dz) : f.speed > 0.5 ? Math.atan2(-f.vx, -f.vz) : f.yaw;
    if (f.lunge <= 0) f.yaw += wrap(face - f.yaw) * (1 - Math.exp(-dt * 11));
    f.pitch += ((f.sees ? Math.atan2(dy, flat) : 0) - f.pitch) * (1 - Math.exp(-dt * 9));
    if (f.gun && f.stag <= 0 && p.alive && this.phase === 'fight') this.shootAt(f, dt, dist, flat);
  }
  private readonly homes = new Map<string, Ways>();
  /** to a perch: by its own map of the ways, made the first time somebody wants it */
  private goPerch(f: Foe, go: (x: number, z: number) => void) {
    const h = f.perch!, key = `${h.x},${h.z}`;
    let w = this.homes.get(key);
    if (!w) { w = Object.create(this.ways) as Ways; w.far = new Float32Array(this.ways.at.length); w.aim(h); this.homes.set(key, w); }
    const n = w.step(f, f);
    if (n) { const l = Math.hypot(n.x - f.x, n.z - f.z) || 1; go((n.x - f.x) / l, (n.z - f.z) / l); } else f.perch = null;
  }
  private shootAt(f: Foe, dt: number, dist: number, flat: number) {
    const k = f.k, p = this.p, from = { x: f.x - Math.sin(f.yaw) * 0.62 * k.size + Math.cos(f.yaw) * 0.14, y: f.y + 1.42 * k.size, z: f.z - Math.cos(f.yaw) * 0.62 * k.size - Math.sin(f.yaw) * 0.14 };
    if (f.left > 0) {
      if (f.wait > 0) return;
      f.left--; f.wait = f.left ? k.gap : k.rest * (0.75 + this.rnd() * 0.6) * Math.max(0.6, 1 - this.wave * 0.03);
      if (dist < 0.9) return;
      // where you will be, by their guess at it
      const lead = f.kind === 'sniper' ? 0 : 0.25 + this.rnd() * 0.45, t = dist / k.fly, a = f.kind === 'sniper' ? f.aimAt : { x: p.x + p.vx * t * lead, y: p.y + p.h * 0.58, z: p.z + p.vz * t * lead };
      const x = a.x - from.x, y = a.y - from.y, z = a.z - from.z, yaw = Math.atan2(-x, -z), pitch = Math.atan2(y, Math.hypot(x, z));
      for (let n = 0; n < (f.gun === 'shotgun' ? 7 : 1); n++) {
        const r = Math.sqrt(this.rnd()) * k.spread, q = this.rnd() * 6.283, d = aimDir(yaw + Math.cos(q) * r, pitch + Math.sin(q) * r);
        this.shots.push({ x: from.x, y: from.y, z: from.z, vx: d.x * k.fly, vy: d.y * k.fly, vz: d.z * k.fly, t: 3, dmg: k.dmg * 0.9 * (1 + Math.min(this.wave, 20) * 0.016) * this.easy, by: f.id, passed: false });
      }
      this.e({ e: 'shot', gun: f.gun!, mine: false, from, to: [], id: f.id });
      return;
    }
    if (f.wind > 0) {
      if (!f.sees && this.t - f.seen > 0.35) { f.wind = 0; return; }
      // (a sniper's light follows you, then holds still for a moment: that is when to move)
      if (f.kind === 'sniper' && f.wind > 0.3) { const q = 1 - Math.exp(-dt * 9), t = 0.05; f.aimAt.x += (p.x + p.vx * t - f.aimAt.x) * q; f.aimAt.y += (p.y + p.h * 0.6 - f.aimAt.y) * q; f.aimAt.z += (p.z + p.vz * t - f.aimAt.z) * q; }
      if ((f.wind -= dt) <= 0) { f.wind = 0; f.left = k.burst; f.wait = 0; }
      return;
    }
    if (f.wait > 0 || !f.sees || f.way === 'rope' || flat > (f.kind === 'sniper' ? 70 : k.far * 1.7)) return;
    if (this.busy() >= 2 + Math.floor(this.wave * 0.38) && f.kind !== 'sniper' && f.kind !== 'broker') { f.wait = 0.2 + this.rnd() * 0.3; return; }
    f.wind = k.wind * (0.85 + this.rnd() * 0.3); f.aimAt = { x: p.x, y: p.y + 1, z: p.z };
    this.e({ e: 'wind', id: f.id });
    if ((f.kind === 'bruiser' || f.kind === 'broker') && f.throwT < this.t % 1000 && this.rnd() < 0.4 && flat > 6 && flat < 22) { f.throwT = this.t + 7; const t = 0.95; this.nades.push({ x: from.x, y: from.y + 0.3, z: from.z, vx: (p.x + p.vx * 0.3 - from.x) / t, vy: (p.y - from.y) / t + 0.5 * 17 * t, vz: (p.z + p.vz * 0.3 - from.z) / t, t: 1.75, mine: false, id: ++this.id }); this.e({ e: 'throw' }); }
  }
  /** the Broker: sidesteps like you do, and calls for help twice */
  private boss(f: Foe, dt: number, dist: number) {
    f.dodge -= dt;
    if (f.dodge < -0.17) f.dodge = 1.5 + this.rnd() * 1.8;
    else if (f.dodge < 0 && f.dodge + dt >= 0) {
      const s = this.rnd() < 0.5 ? 1 : -1, a = Math.atan2(this.p.x - f.x, this.p.z - f.z) + s * 1.35, x = Math.sin(a), z = Math.cos(a);
      if (f.wind > 0 || f.left > 0 || this.s.floorUnder(f.x + x * 3.6, f.y + 0.4, f.z + z * 3.6) < f.y - 0.6 || Math.abs(f.x + x * 3.6) > X - 1 || Math.abs(f.z + z * 3.6) > Z - 1) f.dodge = 0.5; else f.aimAt = { x: x * 20, y: 0, z: z * 20 };
    }
    const third = f.hp < f.max * 0.33 ? 2 : f.hp < f.max * 0.66 ? 1 : 0;
    if (third > f.stage) { f.stage = third; for (const q of ['blade', 'gunner', 'blade', third > 1 ? 'breacher' : 'suit', 'gunner'] as const) this.queue.push(q); }
    void dist;
  }
}
