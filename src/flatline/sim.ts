import { DOORS, HEATERS, PAD, PERCHES, POOL, START, VENTS, VENT_R, X, Z, type Vec } from './level.ts';
import { BOOSTS, GUNS, GUN_LIST, KINDS, NIGHT, PERKS, TWISTS, waveAt, WAVES, type BoostId, type FoeId, type GunId, type Kind, type PerkId, type TwistId } from './kit.ts';
import { tally, type Tally } from './progress.ts';
import { Space, Ways, type Body, type V3 } from './space.ts';

/**
 * The game itself, without a picture. Your heart is stopping: `heart` runs down by itself, every round that hits you takes
 * some of it, and every kill gives some back. At nothing it stops (`arrest`), and you have a few seconds to kill somebody
 * and start it again.
 */
export interface Input { x: number; z: number; yaw: number; pitch: number; jump: boolean; jumpHeld: boolean; crouch: boolean; dash: boolean; fire: boolean; aim: boolean; kick: boolean; reload: boolean; nade: boolean; slow: boolean; /** the hook: just pressed, and still held */ hook: boolean; hooking: boolean; gun: GunId | null; next: number; /** how forgiving a round is of a near miss, for hands that are not on a mouse */ help: number }
export const idle = (): Input => ({ x: 0, z: 0, yaw: 0, pitch: 0, jump: false, jumpHeld: false, crouch: false, dash: false, fire: false, aim: false, kick: false, reload: false, nade: false, slow: false, hook: false, hooking: false, gun: null, next: 0, help: 0 });

export interface Player extends Body {
  yaw: number; pitch: number; heart: number; max: number;
  guns: Partial<Record<GunId, { mag: number; spare: number }>>; held: GunId; reload: number; swap: number; gap: number;
  jumps: number; coyote: number; wantJump: number; wall: number; wx: number; wz: number;
  dashes: number; dashMax: number; dashT: number; dashX: number; dashZ: number; dashBack: number;
  slide: number; slideWait: number; low: boolean; aiming: number; bloom: number;
  kick: number; nades: number; rage: number; slow: boolean;
  /** seconds left to start the heart again; 0: it is beating */ arrest: number; restarts: number; safe: number; wet: boolean;
  alive: boolean; up: number; side: number;
  /** the hook's far end: in somebody (foe), in the gunship, or in a wall. pull: they come here; else you go there */
  hook: { x: number; y: number; z: number; foe: number; ship: boolean; pull: boolean; t: number; stuck: number } | null; hookWait: number;
  /** on the way to finish somebody */ shock: { id: number; t: number } | null;
  /** seconds left of each power-up */ over: number; wire: number; wireT: number; /** the blade is moving: rounds go back */ swing: number;
}
export interface Foe extends Body {
  id: number; kind: FoeId; k: Kind; hp: number; max: number; yaw: number; pitch: number; face: number; gun: GunId | null; alive: boolean;
  /** leaving a door, coming down a rope, or about their business */ way: 'out' | 'rope' | 'on'; to: V3 | null; node: number; perch: V3 | null;
  sees: boolean; seen: number; look: number; strafe: number; turn: number; speed: number;
  /** taking aim (seconds in), rounds left in the burst, seconds till the next */ wind: number; left: number; wait: number; aimAt: V3; lunge: number;
  flung: number; stag: number; mine: number; hurtT: number; throwT: number; dodge: number; stage: number; stuck: number;
  /** ready to be finished, for this long; once each */ dazed: number; spent: boolean; shield: number; gold: boolean; /** held by the hook */ held: boolean;
}
export interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; by: number; passed: boolean; mine?: boolean; rocket?: boolean }
/** the gunship. dead: seconds since it was hit for the last time */
export interface Ship { x: number; y: number; z: number; yaw: number; roll: number; hp: number; max: number; t: number; ang: number; dir: number; mode: 'come' | 'rest' | 'wind' | 'gun' | 'rockets'; left: number; wait: number; aim: V3; turn: number; dead: number; paid: number }
export interface Fire { x: number; y: number; z: number; r: number; t: number; mine: boolean; id: number }
export interface Nade { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; mine: boolean; id: number; bottle?: boolean }
export interface Drop { id: number; gun: GunId | 'nade' | BoostId; x: number; y: number; z: number; vy: number; t: number }
export type How = GunId | 'kick' | 'blast' | 'fall' | 'wall' | 'bounce' | 'shock' | 'zap' | 'glass' | 'fire';
export type Ev =
  | { e: 'shot'; gun: GunId; mine: boolean; from: V3; to: V3[]; id: number }
  | { e: 'hit'; id: number; at: V3; dir: V3; head: boolean; dmg: number; how: How }
  | { e: 'kill'; id: number; at: V3; dir: V3; head: boolean; how: How; beats: number; score: number; tags: string[]; hard: number; /** how they were moving (they are gone from the list by the time this is read) */ vel: V3 }
  | { e: 'mark'; at: V3; n: V3; m: string } | { e: 'pane'; i: number; at: V3; dir: V3 } | { e: 'heater'; i: number } | { e: 'blast'; at: V3; r: number }
  | { e: 'hurt'; dmg: number; from: V3 | null } | { e: 'whip'; at: V3 } | { e: 'reload'; t: number } | { e: 'loaded' } | { e: 'dry' } | { e: 'swap'; gun: GunId }
  | { e: 'jump'; n: number } | { e: 'land'; v: number } | { e: 'dash' } | { e: 'slide' } | { e: 'vent'; at: V3 } | { e: 'kick'; hit: boolean } | { e: 'throw' } | { e: 'bounce'; at: V3 } | { e: 'splash'; at: V3; v: number }
  | { e: 'hook'; to: V3; hit: boolean; pull: boolean } | { e: 'unhook' } | { e: 'daze'; id: number } | { e: 'shock'; at: V3; id: number } | { e: 'zap'; from: V3; to: V3 } | { e: 'parry'; at: V3 } | { e: 'slice'; hit: boolean } | { e: 'clang'; id: number; at: V3; broke: boolean }
  | { e: 'boost'; id: BoostId } | { e: 'burn'; at: V3 } | { e: 'mend' } | { e: 'twist'; id: TwistId } | { e: 'night' } | { e: 'ship' } | { e: 'shiphit'; at: V3 } | { e: 'shipdown' } | { e: 'crash'; at: V3 } | { e: 'finale' } | { e: 'rocket'; from: V3 }
  | { e: 'arrest' } | { e: 'restart' } | { e: 'dead'; how: string } | { e: 'slow'; on: boolean } | { e: 'got'; what: Drop['gun']; fresh: boolean; at: V3 }
  | { e: 'wave'; n: number; name: string } | { e: 'clear'; n: number } | { e: 'perks' } | { e: 'took'; id: PerkId } | { e: 'heli' } | { e: 'lift'; i: number; open: boolean } | { e: 'foe'; id: number } | { e: 'boss' } | { e: 'won' } | { e: 'slash'; id: number } | { e: 'wind'; id: number } | { e: 'land2'; id: number; v: number } | { e: 'step'; at: V3; k: number };

export const EYE = 1.62, LOW = 0.95, TALL = 1.78, G = 21;
const RUN = 8.6, ARREST = 5, ZIP = 29;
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
  ship: Ship | null = null; /** where the gunship's rockets are about to land */ marks: { x: number; y: number; z: number; t: number; r: number }[] = [];
  fires: Fire[] = []; twist: TwistId | null = null; private dealt: TwistId[] = []; night = false; private gold = 0; private finale = 0; private dry = 0; private burnT = 0; private dashed = new Set<number>();
  /** what this run has come to, for the contracts */ tally: Tally = tally();
  /** what they weigh */ private get g() { return this.twist === 'moon' ? G * 0.42 : G; }
  rnd: () => number;
  constructor(rnd: () => number = Math.random) { this.rnd = rnd; this.reset(); }

  reset() {
    this.s.mend();
    const [x, y, z] = START;
    this.p = { x, y, z, vx: 0, vy: 0, vz: 0, r: 0.32, h: TALL, grounded: true, yaw: 0, pitch: 0, heart: 100, max: 100, guns: { pistol: { mag: 14, spare: Infinity } }, held: 'pistol', reload: 0, swap: 0, gap: 0, jumps: 0, coyote: 0, wantJump: 0, wall: 0, wx: 0, wz: 0, dashes: 2, dashMax: 2, dashT: 0, dashX: 0, dashZ: 0, dashBack: 0, slide: 0, slideWait: 0, low: false, aiming: 0, bloom: 0, kick: 0, nades: 2, rage: 40, slow: false, arrest: 0, restarts: 1, safe: 0, wet: false, alive: true, up: 0, side: 0, hook: null, hookWait: 0, shock: null, over: 0, wire: 0, wireT: 0, swing: 0 };
    this.foes = []; this.shots = []; this.nades = []; this.drops = []; this.ev = [];
    for (const h of this.heaters) { h.on = true; h.hp = 30; h.fuse = 0; }
    this.t = this.score = this.kills = this.heads = this.best = this.fell = this.hits = this.fired = this.pulse = this.wave = 0;
    this.perks = {}; this.queue = []; this.heliT = -1; this.heliLeft = []; this.won = false; this.phase = 'ready'; this.safeAt = vec(START); this.recent = []; this.pace = this.own = 1; this.liftT = [0, 0]; this.vents.fill(0);
    this.ship = null; this.marks = []; this.fires = []; this.twist = null; this.dealt = []; this.night = false; this.gold = this.finale = this.dry = 0; this.tally = tally();
  }
  /** the first waves let somebody find their feet */
  private get gentle() { return [0.62, 0.74, 0.88][this.wave] ?? 1; }
  has(p: PerkId) { return this.perks[p] ?? 0; }
  mag(g: GunId) { return g === 'katana' ? 1 : Math.round(GUNS[g].mag * (1 + 0.5 * this.has('mags')) * (g === 'pistol' && this.has('twins') ? 2 : 1)); }
  get alive() { let n = 0; for (const f of this.foes) if (f.alive) n++; return n; }
  get left() { return this.queue.length + this.heliLeft.length + this.alive + (this.ship && this.ship.dead < 0 ? 1 : 0); }
  private e(e: Ev) { this.ev.push(e); }

  start(wave = 0) {
    this.wave = wave; this.tally.wave = Math.max(this.tally.wave, wave + 1);
    const w = waveAt(wave); let q: FoeId[] = [];
    // ---- its twist: one not had lately
    this.twist = w.twist === true ? this.twisted() : w.twist ?? null;
    if (wave >= NIGHT && !this.night) { this.night = true; this.e({ e: 'night' }); }
    for (const [k, n] of Object.entries(w.who) as [FoeId, number][]) for (let i = 0; i < n; i++) q.push(k);
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    if (this.twist === 'knives') { q = q.map((k) => (KINDS[k].light < 0.5 || k === 'barman' ? k : 'blade')); this.p.guns.katana = { mag: 1, spare: Infinity }; this.hold('katana'); }
    if (this.twist === 'crowd') q = q.flatMap((k) => (KINDS[k].light < 0.5 ? [k] : [k, k]));
    this.gold = this.twist === 'gold' ? 3 : 0;
    // (the big ones come once it has got going)
    for (const big of ['bruiser', 'broker'] as const) for (let i = 0; i < 3; i++) { const at = q.indexOf(big); if (at >= 0 && at < 3) { q.splice(at, 1); q.splice(Math.min(q.length, 3 + Math.floor(this.rnd() * 3)), 0, big); } }
    this.queue = q; this.heliLeft = [];
    if (w.heli) { for (let i = 0; i < w.heli; i++) { const at = q.findIndex((k) => k === 'gunner' || k === 'suit'); if (at >= 0) this.heliLeft.push(q.splice(at, 1)[0]); } this.heliT = 0; this.ropeT = 6; this.e({ e: 'heli' }); }
    if (w.ship) { const s = Math.random() < 0.5 ? 1 : -1; this.ship = { x: -120 * s, y: 34, z: 70, yaw: 0, roll: 0, hp: 1500 + Math.max(0, wave - 4) * 220, max: 1500 + Math.max(0, wave - 4) * 220, t: 0, ang: 2.2, dir: s, mode: 'come', left: 0, wait: 0, aim: { x: 0, y: 0, z: 0 }, turn: 0, dead: -1, paid: 0 }; this.e({ e: 'ship' }); this.drops.push({ id: ++this.id, gun: 'rocket', x: 0, y: 1, z: 12.6, vy: 0, t: 60 }); }
    // the glass is put back, and the heaters
    if (wave) { for (const o of this.s.panes) if (!o.s.on) { const m = o.s, hit = [this.p, ...this.foes].some((b) => b.x + 0.5 > m.x0 && b.x - 0.5 < m.x1 && b.z + 0.5 > m.z0 && b.z - 0.5 < m.z1 && b.y < m.y1 && b.y + 2 > m.y0); if (!hit) m.on = true; } for (const h of this.heaters) { h.on = true; h.hp = 30; h.fuse = 0; } this.e({ e: 'mend' }); }
    this.phase = 'fight'; this.spawnT = 0.6; this.p.restarts = 1 + this.has('paddles');
    this.p.nades = Math.min(6, this.p.nades + (wave ? 1 : 0) + 2 * this.has('pins'));
    this.e({ e: 'wave', n: wave, name: w.name });
    if (this.twist) this.e({ e: 'twist', id: this.twist });
  }
  private twisted(): TwistId {
    let l = (Object.keys(TWISTS) as TwistId[]).filter((t) => !this.dealt.includes(t) && (t !== 'dark' || this.wave > NIGHT));
    if (!l.length) { this.dealt = this.dealt.slice(-2); l = (Object.keys(TWISTS) as TwistId[]).filter((t) => !this.dealt.includes(t)); }
    const t = l[Math.floor(this.rnd() * l.length)]; this.dealt.push(t); return t;
  }
  /** what somebody who has done some contracts begins with */
  equip(o: { gun: GunId; nades: boolean; dash: boolean; rage: boolean; perk: boolean }) {
    const p = this.p;
    if (o.gun !== 'pistol') { p.guns[o.gun] = { mag: this.mag(o.gun), spare: o.gun === 'katana' ? Infinity : GUNS[o.gun].mag * 3 }; this.hold(o.gun); }
    if (o.nades) p.nades += 2;
    if (o.dash) { p.dashMax++; p.dashes++; }
    if (o.rage) p.rage = 100;
    if (o.perk) { this.deal(); this.phase = 'pick'; this.wave = -1; this.e({ e: 'perks' }); return true; }
    return false;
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
    const want = this.phase === 'dead' ? 0.25 : this.phase === 'pick' ? 0.12 : p.arrest > 0 ? 0.34 : this.finale > 0 ? 0.22 : p.slow ? 0.3 : p.shock ? 0.45 : 1;
    this.finale -= real;
    this.pace += (want - this.pace) * (1 - Math.exp(-real * 14));
    this.own = this.phase === 'dead' ? this.pace : this.phase === 'pick' ? 0.12 : p.arrest > 0 ? Math.max(this.pace, 0.62) : p.shock ? 1 : p.slow ? Math.max(this.pace, 0.6) : this.pace;
    const dt = real * this.pace, pd = real * this.own;
    this.t += dt;
    if (p.alive) this.player(pd, real, i);
    this.wayT -= real;
    if (this.wayT <= 0) { this.wayT = 0.28; this.ways.aim(p); }
    for (const f of this.foes) this.foe(f, dt);
    this.apart();
    if (this.ship) this.gunship(this.ship, dt);
    this.fly(dt); this.lob(dt); this.pick(dt); this.burn(dt);
    for (const [n, h] of this.heaters.entries()) if (h.on && h.fuse > 0 && (h.fuse -= dt) <= 0) this.burst(n);
    for (let k = 0; k < this.vents.length; k++) this.vents[k] = Math.max(0, this.vents[k] - dt);
    // (never shut on the player: a lift with them in it opens, and waits)
    this.s.lifts.forEach((d, k) => { if (this.p.z < -5.2 && this.p.z > -8.6 && this.p.y < 2.6 && this.p.x > d.x0 - 0.3 && this.p.x < d.x1 + 0.3) { if (d.on) { d.on = false; this.e({ e: 'lift', i: k, open: true }); } this.liftT[k] = 0.8; } });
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
      if (this.ship && this.ship.dead < 0 && !this.queue.length && this.alive < 3) this.queue.push((['suit', 'gunner', 'blade'] as const)[Math.floor(this.rnd() * 3)]);
      if (!this.left && !this.ship) {
        this.phase = 'rest'; this.restT = 1.6; this.p.slow = false;
        this.e({ e: 'clear', n: this.wave });
        this.score += 500 + this.wave * 250;
        this.shots.length = 0; this.fires.length = 0; this.marks.length = 0;
        if (this.wave === WAVES.length - 1 && !this.won) { this.won = true; this.tally.won = true; this.e({ e: 'won' }); }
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
    const k = KINDS[kind], gold = this.gold > 0 && k.light > 0.5 && this.rnd() < 0.34, hp = (gold ? 110 : k.hp) * (this.twist === 'crowd' && k.light > 0.5 ? 0.5 : 1) * (kind === 'broker' ? 1 : 1 + Math.max(0, this.wave - 4) * 0.05) * (this.wave >= WAVES.length && kind === 'broker' ? 1.3 : 1);
    const f: Foe = { ...at, vx: 0, vy: 0, vz: 0, r: 0.3 * k.size, h: 1.78 * k.size, grounded: false, id: ++this.id, kind, k, hp, max: hp, yaw: 0, pitch: 0, face: 0, gun: k.gun, alive: true, way: 'out', to: null, node: -1, perch: null, sees: false, seen: -9, look: this.rnd() * 0.2, strafe: this.rnd() < 0.5 ? 1 : -1, turn: 1, speed: 0, wind: 0, left: 0, wait: 0.4 + this.rnd() * 0.8, aimAt: { ...at }, lunge: 0, flung: 0, stag: 0, mine: -9, hurtT: 0, throwT: 4 + this.rnd() * 4, dodge: 2, stage: 0, stuck: 0, dazed: 0, spent: false, shield: kind === 'shield' ? 280 : 0, gold, held: false };
    if (gold) { this.gold--; f.gun = null; }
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
    p.safe -= dt; p.over = Math.max(0, p.over - dt); p.swing -= dt; p.hookWait -= dt;
    if (p.wire > 0) { p.wire -= dt; if ((p.wireT -= dt) <= 0) { p.wireT = 0.45; let n = 0; for (const f of this.foes) if (n < 3 && f.alive && Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z) < 7.5) { n++; this.zap({ x: p.x, y: p.y + 1.1, z: p.z }, f, 38); } } }
    if (p.slow) { p.rage -= (real * 21) / (1 + 0.6 * this.has('overtime')); if (p.rage <= 0) { p.rage = 0; p.slow = false; this.e({ e: 'slow', on: false }); } }
    if (i.slow && (this.phase === 'fight')) { if (p.slow) { p.slow = false; this.e({ e: 'slow', on: false }); } else if (p.rage >= 20 && p.arrest <= 0) { p.slow = true; this.e({ e: 'slow', on: true }); } }
    // ---- getting about
    let wx = i.x * cos + i.z * sin, wz = -i.x * sin + i.z * cos;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    const sp = Math.hypot(p.vx, p.vz);
    if (p.dashes < p.dashMax && (p.dashBack += dt) > 1.25) { p.dashes++; p.dashBack = 0; }
    if (i.dash && p.dashes > 0 && p.dashT <= 0) {
      this.unhook(); this.dashed.clear();
      if (this.has('comet')) this.fires.push({ x: p.x, y: p.y, z: p.z, r: 1.6, t: 3, mine: true, id: ++this.id });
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
    if (i.hook) this.cast();
    const zip = p.hook && !p.hook.pull;
    if (p.shock) {
      // straight at them, and then the jolt
      const f = this.foes.find((q) => q.id === p.shock!.id && q.alive);
      p.shock.t -= dt;
      if (!f) p.shock = null;
      else { const x = f.x - p.x, y = f.y - p.y, z = f.z - p.z, l = Math.hypot(x, z) || 1; if (p.shock.t <= 0 || l < 1.25) { p.shock = null; p.vx *= 0.2; p.vz *= 0.2; this.shock(f); } else { p.vx = (x / l) * 27; p.vz = (z / l) * 27; p.vy = y * 9; } }
    } else if (zip) this.zip(dt, i.hooking);
    else if (p.hook) { p.hook.t += dt; const f = this.foes.find((q) => q.id === p.hook!.foe && q.alive); if (!f || !f.held || p.hook.t > 1.5) this.unhook(); else { p.hook.x = f.x; p.hook.y = f.y + 1.1; p.hook.z = f.z; } }
    if (p.shock || zip) { /* they have no say in it */ }
    else if (p.dashT > 0) { p.dashT -= dt; if (this.has('comet')) for (const f of this.foes) if (f.alive && !this.dashed.has(f.id) && Math.hypot(f.x - p.x, f.z - p.z) < 1.5 && Math.abs(f.y - p.y) < 1.6) { this.dashed.add(f.id); this.strike(f, 70, { x: f.x, y: f.y + 1, z: f.z }, { x: p.dashX, y: 0.2, z: p.dashZ }, false, 'fire', 3); } p.vx = p.dashX * 25; p.vz = p.dashZ * 25; if (p.dashT <= 0) { p.vx = p.dashX * 11.5; p.vz = p.dashZ * 11.5; } }
    else if (p.grounded) {
      const top = (low && p.slide <= 0 ? 4.2 : p.wet ? 5.2 : RUN) * (1 - p.aiming * 0.28);
      if (p.slide > 0) { const k = Math.exp(-dt * 0.75); p.vx = p.vx * k + wx * dt * 9; p.vz = p.vz * k + wz * dt * 9; }
      else { const k = 1 - Math.exp(-dt * (wl > 0.1 ? 13 : 15)); p.vx += (wx * top - p.vx) * k; p.vz += (wz * top - p.vz) * k; }
    } else if (wl > 0.1) {
      // in the air: turned towards where they push, and never slowed for going faster than a run
      const was = Math.max(sp, RUN * 0.9); p.vx += wx * 34 * dt; p.vz += wz * 34 * dt;
      const now = Math.hypot(p.vx, p.vz); if (now > was) { p.vx *= was / now; p.vz *= was / now; }
    }
    if (i.jump && p.hook) this.unhook();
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
    if (p.dashT <= 0 && !p.shock && !(p.hook && !p.hook.pull)) p.vy -= this.g * dt * (p.vy > 0 && !i.jumpHeld ? 1.25 : 1);
    const air = !p.grounded, vx = p.vx, vz = p.vz, vy = p.vy, was = p.wet;
    const o = this.s.move(p, dt, 0.42);
    if (o.wall) {
      const s = o.wall, fast = Math.hypot(vx, vz);
      if (s.pane >= 0 && s.on && fast > 10.5) { this.smash(s.pane, { x: p.x - o.nx * 0.3, y: p.y + 1, z: p.z - o.nz * 0.3 }, { x: vx / fast, y: 0, z: vz / fast }); p.vx = vx; p.vz = vz; }
      else if (air && !p.grounded) {
        p.wall = 0.16; p.wx = o.nx; p.wz = o.nz;
        // up over a ledge that is within reach
        const up = s.y1 - p.y; if (up > 0 && up < 1.25 && (wx * -o.nx + wz * -o.nz) > 0.3 && !this.s.touching(p.x - o.nx * 0.5, s.y1 + 0.02, p.z - o.nz * 0.5, p.r, 1.1)) { p.vy = Math.max(p.vy, Math.sqrt(2 * this.g * (up + 0.12))); p.vx = -o.nx * 4 + wx * 2; p.vz = -o.nz * 4 + wz * 2; }
      }
    }
    if (air && p.grounded && o.land > 2) this.e({ e: 'land', v: o.land });
    if (p.wet !== was || (p.x > POOL.x0 && p.x < POOL.x1 && p.z > POOL.z0 && p.z < POOL.z1 && p.y < -0.2 && vy < -4 && !was)) this.e({ e: 'splash', at: { x: p.x, y: POOL.water, z: p.z }, v: Math.abs(vy) });
    VENTS.forEach((v, n) => { if (this.vents[n] <= 0 && p.grounded && Math.abs(p.y - v.y) < 0.15 && Math.hypot(p.x - v.x, p.z - v.z) < VENT_R) { p.vy = v.up; p.grounded = false; p.coyote = 0; p.jumps = 0; this.vents[n] = 0.6; if (n === 0) this.sky(); this.e({ e: 'vent', at: vec([v.x, v.y, v.z]) }); } });
    if (p.grounded && Math.abs(p.x) < X - 0.9 && Math.abs(p.z) < Z - 0.9) this.safeAt = { x: p.x, y: p.y, z: p.z };
    if (p.y < -15 && !p.hook) {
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
      else if (a.mag <= 0) { const own = GUN_LIST.filter((q) => q !== 'katana' && p.guns[q] && (p.guns[q]!.mag > 0 || p.guns[q]!.spare > 0)); this.e({ e: 'dry' }); this.hold(own[own.length - 1]); }
    }
    if (i.fire && p.gap <= 0 && p.swap <= 0 && p.reload <= 0 && a.mag > 0 && !p.shock && (g.auto || !this.held_ || (p.held === 'pistol' && this.has('twins') > 0))) { if (p.held === 'katana') this.slice(); else this.shoot(i.help); }
    this.held_ = i.fire;
    if (i.kick && p.kick <= 0 && !p.shock && !this.finish()) this.boot();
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
    if (p.over <= 0) a.mag--; p.gap = p.held === 'pistol' && this.has('twins') ? 0.068 : g.gap; this.fired++;
    const sliding = p.slide > 0, sp = Math.hypot(p.vx, p.vz), wide = (g.hip * (1 - p.aiming) + g.aim * p.aiming) * (g.pellets > 1 ? 1 : 1 + p.bloom * 0.8 + (sp > 9 && !sliding ? 0.35 : 0));
    let k = this.power();
    if (sliding && this.has('skates')) k *= 1.6;
    if (!p.grounded && this.has('feather')) k *= 1.5;
    if (p.held === 'rocket') {
      const d = aimDir(p.yaw, p.pitch), from = { x: e.x + d.x * 0.7 + Math.cos(p.yaw) * 0.12, y: e.y + d.y * 0.7 - 0.1, z: e.z + d.z * 0.7 - Math.sin(p.yaw) * 0.12 };
      this.shots.push({ ...from, vx: d.x * 40, vy: d.y * 40, vz: d.z * 40, t: 4, dmg: g.dmg * k, by: 0, passed: true, mine: true, rocket: true });
      p.up += g.up; this.e({ e: 'rocket', from }); this.e({ e: 'shot', gun: 'rocket', mine: true, from: e, to: [], id: 0 });
      return;
    }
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
  private power() { return (1 + 0.4 * this.has('glass')) * (this.p.over > 0 ? 2 : 1) * (1 + 0.08 * this.has('rush') * Math.floor(this.pulse)) * (this.twist === 'glass' ? 5 : 1); }
  /** the blade: everybody in front, and any round on its way goes back where it came from */
  private slice() {
    const p = this.p, g = GUNS.katana, d = aimDir(p.yaw, p.pitch), e = this.eye(), flat = Math.hypot(d.x, d.z) || 1;
    p.gap = g.gap / (1 + 0.25 * this.has('hands')); p.swing = 0.24; this.fired++;
    const near = this.foes.filter((f) => f.alive).map((f) => { const x = f.x - p.x, z = f.z - p.z, l = Math.hypot(x, z) || 0.01; return { f, l, k: (x * d.x + z * d.z) / l / flat, y: Math.abs(f.y - p.y) }; }).filter((q) => q.y < 2.2).sort((a, b) => a.l - b.l);
    let hit = 0;
    for (const q of near) if (hit < 5 && q.l < 3.4 && (q.l < 1 || q.k > 0.45)) { hit++; this.strike(q.f, g.dmg * this.power() * (p.slide > 0 && this.has('skates') ? 1.6 : 1), { x: q.f.x, y: q.f.y + 1.25 * q.f.k.size, z: q.f.z }, { x: d.x / flat, y: 0.1, z: d.z / flat }, false, 'katana', g.push); }
    // (a step towards somebody just out of reach)
    const next = near.find((q) => q.l > 2.4 && q.l < 7 && q.k > 0.9);
    if (!hit && next && p.dashT <= 0) { p.vx = (d.x / flat) * 17; p.vz = (d.z / flat) * 17; }
    const w = this.s.ray(e, d, 3); if (w && w.s.pane >= 0) { this.smash(w.s.pane, w, d); hit++; }
    const h = this.heaterOn(e, d, 3); if (h) { this.hitHeater(h.i, 99); hit++; }
    if (hit) this.hits++;
    this.e({ e: 'slice', hit: hit > 0 });
  }
  // ---- the hook
  private seek() {
    const p = this.p;
    const e = this.eye(), d = aimDir(p.yaw, p.pitch), off = (x: number, y: number, z: number) => { const l = x * d.x + y * d.y + z * d.z; return { l, o: Math.hypot(x - d.x * l, y - d.y * l, z - d.z * l) }; };
    let who: Foe | null = null, best = 1e9;
    for (const f of this.foes) { if (!f.alive || f.way === 'rope') continue; const c = { x: f.x, y: f.y + 1.1 * f.k.size, z: f.z }, q = off(c.x - e.x, c.y - e.y, c.z - e.z); if (q.l < 1.5 || q.l > 38 || q.o > 0.75 + q.l * 0.045 || q.o * 6 + q.l * 0.4 > best || !this.s.clear(e, c)) continue; best = q.o * 6 + q.l * 0.4; who = f; }
    const S = this.ship, sq = S && S.dead < 0 ? off(S.x - e.x, S.y + 1.4 - e.y, S.z - e.z) : null;
    const wall = this.s.ray(e, d, 44, false);
    let to: V3 | null = null;
    if (who) to = { x: who.x, y: who.y + 1.1 * who.k.size, z: who.z };
    else if (S && sq && sq.l > 0 && sq.l < 62 && sq.o < 3.4) to = { x: S.x, y: S.y + 1.2, z: S.z };
    else if (wall) to = { x: wall.x, y: wall.y, z: wall.z };
    return { e, d, who, to, ship: !who && !!S && !!sq && sq.l > 0 && sq.l < 62 && sq.o < 3.4 };
  }
  /** 0: nothing in reach. 1: a wall. 2: somebody */
  get hookable() { const p = this.p; if (p.hook || p.hookWait > 0.1 || !p.alive) return 0; const q = this.seek(); return q.who || q.ship ? 2 : q.to ? 1 : 0; }
  private cast() {
    const p = this.p; if (p.hook) return this.unhook(); if (p.hookWait > 0 || p.shock || !p.alive) return;
    const { e, d, who, to, ship } = this.seek();
    if (!to) { p.hookWait = 0.3; return this.e({ e: 'hook', to: { x: e.x + d.x * 40, y: e.y + d.y * 40, z: e.z + d.z * 40 }, hit: false, pull: false }); }
    // (any glass on the way goes)
    const x = to.x - e.x, y = to.y - e.y, z = to.z - e.z, l = Math.hypot(x, y, z), u = { x: x / l, y: y / l, z: z / l };
    for (let k = 0, w = this.s.ray(e, u, l); w && w.s.pane >= 0 && k < 5; k++, w = this.s.ray(e, u, l)) this.smash(w.s.pane, w, u);
    let pull = false;
    if (who) {
      who.mine = this.t;
      if (who.shield > 0) { who.shield = 0; who.stag = 1.2; p.hookWait = 0.5; this.e({ e: 'clang', id: who.id, at: to, broke: true }); this.e({ e: 'hook', to, hit: true, pull: true }); return this.e({ e: 'unhook' }); }
      if (who.k.light > 0.5) { pull = true; who.held = true; who.flung = 1; who.wind = who.left = who.lunge = 0; who.grounded = false; who.y += 0.05; this.tally.hooks++; }
    }
    p.hook = { ...to, foe: who?.id ?? 0, ship, pull, t: 0, stuck: 0 };
    if (!pull) { p.slide = 0; p.dashT = 0; p.grounded = false; p.jumps = 0; p.y += 0.02; }
    this.e({ e: 'hook', to, hit: true, pull });
  }
  private unhook(spring = false) { const p = this.p; if (!p.hook) return; const f = this.foes.find((q) => q.id === p.hook!.foe); if (f) f.held = false; if (!p.hook.pull) { p.vx *= 0.62; p.vz *= 0.62; p.vy = spring ? Math.max(6.5, p.vy * 0.5) : Math.min(11, p.vy * 0.7 + 2); } p.hook = null; p.hookWait = 0.55; this.e({ e: 'unhook' }); }
  /** along the line to its far end, till there or let go */
  private zip(dt: number, held: boolean) {
    const p = this.p, h = p.hook!, S = this.ship, f = h.foe ? this.foes.find((q) => q.id === h.foe && q.alive) : null;
    h.t += dt;
    if (h.ship) { if (!S || S.dead >= 0) return this.unhook(); h.x = S.x; h.y = S.y + 0.6; h.z = S.z; } else if (h.foe) { if (!f) return this.unhook(true); h.x = f.x; h.y = f.y + 1; h.z = f.z; }
    const x = h.x - p.x, y = h.y - (p.y + 1), z = h.z - p.z, l = Math.hypot(x, y, z);
    if (h.ship && l < 3.4) { this.hitShip(430, { x: h.x, y: h.y, z: h.z }); this.e({ e: 'shock', at: { x: h.x, y: h.y, z: h.z }, id: 0 }); this.unhook(true); p.vx = -x / l * 13; p.vz = -z / l * 13; p.vy = 12; p.safe = 0.8; p.dashes = p.dashMax; return; }
    if (l < (h.foe ? 2.1 : 1.5) || h.t > 2.4 || (!held && h.t > 0.12)) return this.unhook(l < 3.5);
    const v = Math.min(ZIP * (h.ship ? 1.3 : 1), l * 14 + 6), was = Math.hypot(p.vx, p.vy, p.vz);
    // (held up by something for a moment: over it, or let go)
    if (h.t > 0.1 && was < 6) { if ((h.stuck += dt) > 0.16) return this.unhook(true); } else h.stuck = 0;
    const k = 1 - Math.exp(-dt * 16); p.vx += ((x / l) * v - p.vx) * k; p.vy += ((y / l) * v - p.vy) * k; p.vz += ((z / l) * v - p.vz) * k; p.grounded = false;
  }
  // ---- finishing somebody
  private finish(): boolean {
    const p = this.p, d = aimDir(p.yaw, clamp(p.pitch, -0.6, 0.6)); let best: Foe | null = null, top = 0.62;
    for (const f of this.foes) { if (!f.alive || f.dazed <= 0) continue; const x = f.x - p.x, y = f.y - p.y, z = f.z - p.z, l = Math.hypot(x, y, z) || 0.1, k = l < 1.6 ? 1 : (x * d.x + y * d.y + z * d.z) / l; if (l < 7.5 && k > top && this.s.clear(this.eye(), { x: f.x, y: f.y + 1.1, z: f.z })) { top = k; best = f; } }
    if (!best) return false;
    this.unhook(); p.shock = { id: best.id, t: 0.3 }; p.kick = 0.5; p.safe = Math.max(p.safe, 0.55); p.slide = 0; p.dashT = 0; best.dazed = Math.max(best.dazed, 0.6);
    return true;
  }
  /** the jolt: it goes on into whoever is near */
  private shock(f: Foe) {
    const p = this.p, at = { x: f.x, y: f.y + 1.2 * f.k.size, z: f.z }, x = f.x - p.x, z = f.z - p.z, l = Math.hypot(x, z) || 1, more = this.has('storm');
    this.tally.shocks++; p.dashes = p.dashMax; p.dashBack = 0; p.safe = Math.max(p.safe, 0.45); f.dazed = 0; if (!p.slow) p.rage = Math.min(100, p.rage + 12);
    this.e({ e: 'shock', at, id: f.id });
    this.strike(f, f.kind === 'broker' ? 330 : 9999, at, { x: x / l, y: 0.25, z: z / l }, false, 'shock', 6);
    let from: V3 = at;
    for (const q of this.foes.filter((o) => o.alive && o !== f && Math.hypot(o.x - at.x, o.y + 1 - at.y, o.z - at.z) < 8).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z)).slice(0, 2 + 3 * more)) { this.zap(from, q, 48 * (1 + more)); from = { x: q.x, y: q.y + 1.2, z: q.z }; }
  }
  private zap(from: V3, f: Foe, dmg: number) { const to = { x: f.x, y: f.y + 1.2 * f.k.size, z: f.z }, x = to.x - from.x, z = to.z - from.z, l = Math.hypot(x, z) || 1; this.e({ e: 'zap', from, to }); if (f.k.light > 0.5) f.stag = Math.max(f.stag, 0.55); this.strike(f, dmg * (this.twist === 'glass' ? 5 : 1), to, { x: x / l, y: 0.1, z: z / l }, false, 'zap', 1); }

  /** one round: through glass, into whoever is first in the way, on through them if it can */
  private trace(o: V3, d: V3, dmg: number, how: How, help: number, pierce: number, quiet = false, jumped = false): { at: V3; hit: boolean } {
    let from = o, gone = 0, any = false;
    const g = how in GUNS ? GUNS[how as GunId] : GUNS.carbine, skip = new Set<number>();
    for (let n = 0; n < 9; n++) {
      const w = this.s.ray(from, d, 140 - gone), wall = w ? w.t : 140 - gone, f = this.who(from, d, wall, help, skip, gone);
      const hh = this.heaterOn(from, d, f ? f.t : wall);
      if (hh) { this.hitHeater(hh.i, dmg); return { at: hh.at, hit: any }; }
      const sh = this.shipOn(from, d, f ? f.t : wall);
      if (sh) { this.hitShip(dmg, sh); return { at: sh, hit: true }; }
      if (f && f.f.shield > 0 && !f.f.held && f.f.stag <= 0 && d.x * -Math.sin(f.f.yaw) + d.z * -Math.cos(f.f.yaw) < -0.42) { // (straight into what they hold up)
        f.f.shield -= dmg; const broke = f.f.shield <= 0; if (broke) f.f.stag = 0.9; this.e({ e: 'clang', id: f.f.id, at: f.at, broke }); if (how !== 'dmr') return { at: f.at, hit: any }; }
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
  smash(i: number, at: V3, dir: V3) {
    const q = this.s.panes[i]; if (!q.s.on) return;
    q.s.on = false; this.tally.glass++; this.e({ e: 'pane', i, at: { x: at.x, y: at.y, z: at.z }, dir });
    if (this.has('shards')) for (const f of [...this.foes]) if (f.alive && Math.hypot(f.x - at.x, f.y + 1 - at.y, f.z - at.z) < 3.6) this.strike(f, 48, { x: f.x, y: f.y + 1.2, z: f.z }, dir, false, 'glass', 1);
  }
  private shipOn(o: V3, d: V3, max: number): V3 | null {
    const S = this.ship; if (!S || S.dead >= 0) return null;
    for (const [b, up, r] of [[0.6, 1.4, 1.55], [-3.4, 1.9, 0.75]]) { const x = S.x + Math.sin(S.yaw) * b - o.x, y = S.y + up - o.y, z = S.z + Math.cos(S.yaw) * b - o.z, l = x * d.x + y * d.y + z * d.z, q = x * x + y * y + z * z - l * l; if (l > 0 && l - r < max && q < r * r) { const t = l - Math.sqrt(r * r - q); return { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }; } }
    return null;
  }
  hitShip(dmg: number, at: V3) {
    const S = this.ship, p = this.p; if (!S || S.dead >= 0) return;
    S.hp -= Math.min(dmg, 700); S.paid += dmg; this.e({ e: 'shiphit', at });
    while (S.paid > 170) { S.paid -= 170; if (p.arrest <= 0) p.heart = Math.min(p.max, p.heart + 7); }
    if (S.hp > 0) return;
    S.hp = 0; S.dead = 0; this.tally.ship = true; this.kills++; this.score += 6000; this.pulse = 5.9; this.best = 5; this.marks.length = 0;
    if (p.arrest > 0) { p.arrest = 0; p.safe = 1; this.e({ e: 'restart' }); }
    p.heart = Math.min(p.max, p.heart + 80);
    this.e({ e: 'shipdown' });
    for (const [k, b] of (['overdose', 'livewire', 'bigbeat'] as const).entries()) this.drops.push({ id: ++this.id, gun: b, x: (k - 1) * 3, y: 6, z: 12.4, vy: 0, t: 30 });
  }
  /** round and round the roof with its nose to you: a long burst that follows you, then rockets where you stand */
  private gunship(S: Ship, dt: number) {
    const p = this.p; S.t += dt;
    if (S.dead >= 0) {
      S.dead += dt; const out = Math.hypot(S.x, S.z) || 1; S.yaw += dt * (2 + S.dead * 2.4); S.roll += dt * 0.35; S.x += (S.x / out) * dt * 7; S.z += (S.z / out) * dt * 7; S.y -= dt * (S.dead * 3.4 - 1.2);
      if (S.dead > 4.4) { this.e({ e: 'crash', at: { x: S.x, y: S.y, z: S.z } }); this.ship = null; }
      return;
    }
    const mad = S.hp < S.max * 0.45 ? 1.45 : 1; S.ang += S.dir * dt * (S.mode === 'gun' ? 0.17 : 0.3) * mad;
    const tx = Math.cos(S.ang) * 35, tz = Math.sin(S.ang) * 28, ty = 6.5 + Math.sin(S.t * 0.6) * 2.6, k = 1 - Math.exp(-dt * (S.mode === 'come' ? 0.9 : 1.6)), ox = S.x, oz = S.z;
    S.x += (tx - S.x) * k; S.z += (tz - S.z) * k; S.y += (ty - S.y) * k;
    const yaw = Math.atan2(p.x - S.x, p.z - S.z); S.yaw += wrap(yaw - S.yaw) * (1 - Math.exp(-dt * 3)); S.roll += (clamp(((S.x - ox) * Math.cos(S.yaw) - (S.z - oz) * Math.sin(S.yaw)) / Math.max(dt, 1e-3) * 0.02, -0.4, 0.4) - S.roll) * (1 - Math.exp(-dt * 3));
    if (!p.alive || this.phase !== 'fight') return;
    S.wait -= dt;
    const gun = { x: S.x + Math.sin(S.yaw) * 2.6, y: S.y + 0.5, z: S.z + Math.cos(S.yaw) * 2.6 }, follow = (r: number) => { const q = 1 - Math.exp(-dt * r); S.aim.x += (p.x + p.vx * 0.12 - S.aim.x) * q; S.aim.y += (p.y + 0.9 - S.aim.y) * q; S.aim.z += (p.z + p.vz * 0.12 - S.aim.z) * q; };
    if (S.mode === 'come') { if (S.t > 4.4) { S.mode = 'rest'; S.wait = 0.8; } }
    else if (S.mode === 'rest') { follow(4); if (S.wait <= 0) { S.turn++; if (S.turn % 3 === 0) { S.mode = 'rockets'; S.left = Math.round(4 * mad); S.wait = 0; } else { S.mode = 'wind'; S.wait = 1.05 / mad; } } }
    else if (S.mode === 'wind') { follow(5); if (S.wait <= 0) { S.mode = 'gun'; S.left = Math.round(26 * mad); S.wait = 0; } }
    else if (S.mode === 'gun') {
      follow(2.1);
      while (S.wait <= 0 && S.left > 0) { S.wait += 0.065; S.left--; const x = S.aim.x - gun.x, y = S.aim.y - gun.y, z = S.aim.z - gun.z, r = Math.sqrt(this.rnd()) * 0.022, a = this.rnd() * 6.283, d = aimDir(Math.atan2(-x, -z) + Math.cos(a) * r, Math.atan2(y, Math.hypot(x, z)) + Math.sin(a) * r); this.shots.push({ ...gun, vx: d.x * 58, vy: d.y * 58, vz: d.z * 58, t: 2.5, dmg: 4.6 * this.easy, by: -1, passed: false }); this.e({ e: 'shot', gun: 'carbine', mine: false, from: gun, to: [], id: -1 }); }
      if (S.left <= 0) { S.mode = 'rest'; S.wait = 1.7 / mad; }
    } else if (S.wait <= 0) {
      if (S.left > 0) { S.left--; S.wait = 0.24; const lead = this.rnd() * 0.9, x = clamp(p.x + p.vx * lead + (this.rnd() - 0.5) * 5, -X + 1, X - 1), z = clamp(p.z + p.vz * lead + (this.rnd() - 0.5) * 5, -Z + 1, Z - 1), y = this.s.floorUnder(x, p.y + 2.2, z); if (y > -2) { this.marks.push({ x, y, z, t: 1.25, r: 3.6 }); this.e({ e: 'rocket', from: gun }); } }
      else { S.mode = 'rest'; S.wait = 2 / mad; }
    }
  }
  /** fire on the floor, and rockets on their way down to it */
  private burn(dt: number) {
    const p = this.p;
    this.marks = this.marks.filter((m) => { if ((m.t -= dt) > 0) return true; this.blast({ x: m.x, y: m.y + 0.4, z: m.z }, m.r + 0.6, 80, false); return false; });
    for (const f of this.fires) f.t -= dt;
    this.fires = this.fires.filter((f) => f.t > 0);
    if ((this.burnT -= dt) > 0) return;
    this.burnT = 0.25;
    for (const f of this.fires) {
      if (!f.mine && Math.hypot(p.x - f.x, p.z - f.z) < f.r && Math.abs(p.y - f.y) < 0.7) { this.hurt(3.2 * this.easy, f); break; }
      for (const o of this.foes) if (o.alive && (f.mine || o.kind !== 'barman') && Math.hypot(o.x - f.x, o.z - f.z) < f.r && Math.abs(o.y - f.y) < 0.8) this.strike(o, f.mine ? 16 : 7, { x: o.x, y: o.y + 0.7, z: o.z }, { x: 0, y: 1, z: 0 }, false, 'fire', 0);
    }
  }

  private boot() {
    const p = this.p, d = aimDir(p.yaw, clamp(p.pitch, -0.4, 0.8)), steel = this.has('boot'), e = this.eye();
    p.kick = 0.5;
    let hit = false;
    const near = this.foes.filter((f) => { if (!f.alive) return false; const x = f.x - p.x, z = f.z - p.z, l = Math.hypot(x, z); return l < 2.7 + f.k.size * 0.2 && Math.abs(f.y - p.y) < 1.9 && (l < 0.8 || (x * d.x + z * d.z) / l / Math.hypot(d.x, d.z) > (steel ? 0.3 : 0.55)); }).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    for (const f of steel ? near : near.slice(0, 2)) {
      hit = true;
      if (f.shield > 0) { f.shield = 0; f.stag = 1.3; this.e({ e: 'clang', id: f.id, at: { x: f.x, y: f.y + 1, z: f.z }, broke: true }); }
      const v = (steel ? 19 : 14.5) * f.k.light * (this.twist === 'moon' ? 1.3 : 1); f.held = false; this.tally.kicks++;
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
    if (f.dazed > 0 && how !== 'shock' && how !== 'fire' && f.kind !== 'broker') dmg *= 1.5;
    f.hp -= dmg; f.mine = this.t; f.hurtT = 0.12;
    if (f.way !== 'rope' && f.flung <= 0) { f.vx += dir.x * push * f.k.light; f.vz += dir.z * push * f.k.light; }
    if (dmg > f.max * 0.28 && f.stag <= 0 && f.k.light > 0.5) { f.stag = 0.24; f.wind = 0; f.left = 0; }
    this.e({ e: 'hit', id: f.id, at, dir, head, dmg, how });
    if (f.hp <= 0) return this.kill(f, at, dir, head, how, dmg);
    // hurt enough: on their knees, and ready to be finished
    if (!f.spent && !f.gold && f.kind !== 'broker' && f.way !== 'rope' && f.hp < f.max * (f.k.light > 0.5 ? 0.42 : 0.3)) { f.spent = true; f.dazed = f.k.light > 0.5 ? 3 : 4.5; f.wind = f.left = f.lunge = 0; this.e({ e: 'daze', id: f.id }); }
  }
  private kill(f: Foe, at: V3, dir: V3, head: boolean, how: How, dmg: number) {
    const p = this.p, d = Math.hypot(f.x - p.x, f.z - p.z), tags: string[] = [];
    f.alive = false; f.held = false;
    this.kills++; const T = this.tally; T.kills++; T.score = this.score; T.foes[f.kind] = (T.foes[f.kind] ?? 0) + 1; if (how === 'fall') T.falls++; if (how === 'rocket') T.rockets++; if (how === 'katana') T.blade++;
    this.recent = this.recent.filter((t) => this.t - t < 2.2); this.recent.push(this.t);
    let style = 0.34;
    const say = (s: string, k: number) => { tags.push(s); style += k; };
    if (head) { this.heads++; T.heads++; say('Headshot', 0.3); }
    if (how === 'fall') say('Long way down', 0.8);
    if (how === 'kick') say('Boot', 0.45);
    if (how === 'wall') say('Wallflower', 0.5);
    if (how === 'blast' || how === 'rocket') say('Blown away', 0.3);
    if (how === 'shock') say('Clear!', 0.55);
    if (how === 'zap') say('Second-hand shock', 0.4);
    if (how === 'katana') say(p.slide > 0 ? 'Sliding cut' : p.grounded ? 'Cut off' : 'Death from above', p.grounded && p.slide <= 0 ? 0.3 : 0.5);
    if (how === 'glass') say('Mind the glass', 0.4);
    if (how === 'fire') say('Flambé', 0.3);
    if (f.gold) say('Golden handshake', 1);
    if (how === 'bounce') say('Ricochet', 0.3);
    if (how in GUNS && how !== 'katana' && how !== 'rocket') {
      if (p.hook) say('On the line', 0.5);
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
    this.best = T.best = Math.max(this.best, Math.floor(this.pulse));
    if (this.has('wind') && p.dashes < p.dashMax) p.dashes++;
    let beats = f.k.beats * (1 + Math.floor(this.pulse) * 0.07) * (head ? 1.35 * (1 + 0.6 * this.has('hollow')) : 1) * (how === 'shock' ? 1.8 : how === 'fall' || how === 'kick' || how === 'wall' ? 1.35 : 1) * (d < 4 ? 1 + 0.4 * this.has('close') : 1);
    const score = Math.round(((f.gold ? 1500 : f.k.score) * (1 + tags.length * 0.25) * (1 + Math.floor(this.pulse) * 0.25)) / 5) * 5;
    this.score += score;
    if (p.alive) {
      if (p.arrest > 0) { p.arrest = 0; p.heart = p.max * 0.35; p.safe = 1.1; this.tally.restarts++; this.e({ e: 'restart' }); }
      beats = Math.min(beats, p.max - p.heart);
      p.heart += beats;
      if (!p.slow) p.rage = Math.min(100, p.rage + 5 + style * 7);
    }
    this.e({ e: 'kill', id: f.id, at, dir, head, how, beats, score, tags, hard: Math.min(7, 1.6 + dmg * 0.034), vel: { x: f.vx, y: f.vy, z: f.vz } });
    if (f.y > -3) {
      if (f.gun && f.kind !== 'bruiser') this.drop(f.gun, f);
      if (f.kind === 'bruiser') this.drop('rocket', f);
      if (f.kind === 'blade' && (!p.guns.katana ? this.rnd() < 0.3 : false)) this.drop('katana', f);
    }
    // something extra, the more often the better it is going (and never too long without)
    if (f.gold || this.rnd() < (0.022 + 0.017 * this.pulse) * (1 + this.has('magnet')) || ++this.dry > 26) { this.dry = 0; const l = Object.keys(BOOSTS) as BoostId[]; this.drop(l[Math.floor(this.rnd() * l.length)], f.y > -3 ? f : { x: clamp(f.x, -X + 2, X - 2), y: 0, z: clamp(f.z, -Z + 2, Z - 2) }); }
    if (f.kind === 'barman' && f.wind > 0) { this.fires.push({ x: f.x, y: this.s.floorUnder(f.x, f.y + 0.3, f.z), z: f.z, r: 2.4, t: 5, mine: true, id: ++this.id }); this.e({ e: 'burn', at: { x: f.x, y: f.y, z: f.z } }); }
    if (this.phase === 'fight' && !this.left) { this.finale = 0.85; this.e({ e: 'finale' }); }
    if ((f.kind === 'breacher' || f.kind === 'bruiser') && this.rnd() < 0.6) this.drop('nade', f);
    if (this.twist === 'fuse' && f.y > -3) this.later.push({ at: { x: f.x, y: f.y + 1, z: f.z }, t: 0.16 });
    if (head && this.has('powder')) this.blast({ x: f.x, y: f.y + 1.3, z: f.z }, 4.2, 95, true);
    if (f.kind === 'broker') for (const o of this.foes) if (o.alive) { o.stag = 1.5; }
  }
  /** blasts that go off a moment after what set them off */ private later: { at: V3; t: number }[] = [];
  private drop(gun: Drop['gun'], f: V3) { this.drops.push({ id: ++this.id, gun, x: f.x + (this.rnd() - 0.5) * 0.6, y: f.y + 0.9, z: f.z + (this.rnd() - 0.5) * 0.6, vy: 2.5, t: 24 }); }
  private boosted(id: BoostId) {
    const p = this.p; this.e({ e: 'boost', id });
    if (id === 'overdose') p.over = BOOSTS.overdose.secs; else if (id === 'livewire') p.wire = BOOSTS.livewire.secs;
    else if (id === 'bigbeat') p.heart = Math.min(p.max, p.heart + 45);
    else for (const f of this.foes) if (f.alive && f.way === 'on') { f.dazed = f.kind === 'broker' ? 2 : 6; f.spent = true; f.wind = f.left = f.lunge = 0; this.e({ e: 'daze', id: f.id }); }
  }
  private pick(dt: number) {
    const p = this.p;
    this.later = this.later.filter((l) => { if ((l.t -= dt) > 0) return true; this.blast(l.at, 3.7, 85, true, 0.35); return false; });
    this.drops = this.drops.filter((d) => {
      d.t -= dt;
      const f = this.s.floorUnder(d.x, d.y + 0.05, d.z) + 0.12;
      if (this.has('magnet') && p.alive) { const x = p.x - d.x, y = p.y + 0.8 - d.y, z = p.z - d.z, l = Math.hypot(x, y, z); if (l < 11 && d.t < 23.2) { d.x += (x / l) * 15 * dt; d.y += (y / l) * 15 * dt; d.z += (z / l) * 15 * dt; d.vy = 0; } }
      d.vy -= 14 * dt; d.y += d.vy * dt;
      if (d.y < f) { d.y = f; d.vy = 0; }
      if (d.t <= 0 || d.y < -6) return false;
      if (!p.alive || Math.hypot(d.x - p.x, d.z - p.z) > 1.7 || Math.abs(d.y - p.y - 0.5) > 1.7) return true;
      let fresh = false;
      if (d.gun === 'nade') { if (p.nades >= 6) return true; p.nades++; }
      else if (d.gun in BOOSTS) { this.boosted(d.gun as BoostId); return false; }
      else if (d.gun === 'katana') { if (p.guns.katana) return true; p.guns.katana = { mag: 1, spare: Infinity }; fresh = true; this.hold('katana'); }
      else {
        const id = d.gun as GunId, g = GUNS[id], a = p.guns[id], top = g.mag * 5;
        if (d.gun === 'pistol') { /* there is always enough for it */ }
        else if (!a) { p.guns[id] = { mag: this.mag(id), spare: Math.round(g.mag * 1.2) }; fresh = true; this.hold(id); }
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
    dmg *= (this.twist === 'glass' ? 2 : 1) * (1 + 0.2 * this.has('glass')) * (sure ? 1 : this.gentle);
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

  /** self: how much of it the player takes, if it is theirs */
  blast(at: V3, r: number, dmg: number, mine: boolean, self = 1, how: How = 'blast') {
    this.e({ e: 'blast', at, r });
    for (const f of [...this.foes]) {
      if (!f.alive) continue;
      const c = { x: f.x, y: f.y + 1, z: f.z }, x = c.x - at.x, y = c.y - at.y, z = c.z - at.z, l = Math.hypot(x, y, z);
      if (l > r || !this.s.clear(at, c)) continue;
      const k = 1 - (l / r) * 0.75, v = 12 * k * f.k.light, h = Math.hypot(x, z) || 1;
      if (f.k.light > 0.4 && f.way !== 'rope') { f.flung = 1; f.wind = f.left = 0; f.grounded = false; f.y += 0.03; f.vx = (x / h) * v; f.vz = (z / h) * v; f.vy = 3 + 5 * k * f.k.light; }
      this.strike(f, dmg * k * (mine ? 1 : 0.35), c, { x: x / (l || 1), y: 0.3, z: z / (l || 1) }, false, how, 0);
    }
    for (const [n, q] of this.s.panes.entries()) if (q.s.on) { const x = clamp(at.x, q.s.x0, q.s.x1) - at.x, y = clamp(at.y, q.s.y0, q.s.y1) - at.y, z = clamp(at.z, q.s.z0, q.s.z1) - at.z, l = Math.hypot(x, y, z); if (l < r * 0.95) this.smash(n, { x: at.x + x, y: at.y + y, z: at.z + z }, { x: x / (l || 1), y: y / (l || 1), z: z / (l || 1) }); }
    for (const h of this.heaters) if (h.on && h.fuse <= 0 && Math.hypot(h.at.x - at.x, h.at.y - at.y, h.at.z - at.z) < r) h.fuse = 0.18 + this.rnd() * 0.15;
    const p = this.p, l = Math.hypot(p.x - at.x, p.y + 1 - at.y, p.z - at.z);
    if (l < r && this.s.clear(at, { x: p.x, y: p.y + 1, z: p.z })) { const k = 1 - l / r; if (!mine || self > 0) this.hurt(((mine ? 22 : 30) * k + 4) * (mine ? self : this.easy), at); const v = how === 'rocket' ? 1.5 : 1; p.vx += ((p.x - at.x) / (l || 1)) * 11 * k * v; p.vz += ((p.z - at.z) / (l || 1)) * 11 * k * v; p.vy = Math.max(p.vy, 0) + (how === 'rocket' ? 13.5 : 7) * k; p.grounded = false; p.jumps = 0; }
    if (mine) { const S = this.ship; if (S && Math.hypot(S.x - at.x, S.y + 1.4 - at.y, S.z - at.z) < r + 1.5) this.hitShip(dmg * 1.5, at); }
  }
  private lob(dt: number) {
    this.nades = this.nades.filter((n) => {
      n.t -= dt;
      const k = Math.max(1, Math.ceil(dt / 0.012)), h = dt / k;
      for (let i = 0; i < k; i++) {
        n.vy -= 17 * h;
        const v = Math.hypot(n.vx, n.vy, n.vz), d = { x: n.vx / v, y: n.vy / v, z: n.vz / v }, w = this.s.ray(n, d, v * h + 0.05);
        if (w && n.bottle && w.s.pane < 0) { const y = this.s.floorUnder(n.x, n.y + 0.3, n.z); if (y > -2) { this.fires.push({ x: n.x, y, z: n.z, r: 2.1, t: 5.5, mine: n.mine, id: ++this.id }); this.e({ e: 'burn', at: { x: n.x, y, z: n.z } }); } return false; }
        if (w && w.s.pane >= 0 && v > 6) { this.smash(w.s.pane, w, d); n.vx *= 0.85; n.vz *= 0.85; continue; }
        if (w) { const q = n.vx * w.n.x + n.vy * w.n.y + n.vz * w.n.z; n.vx = (n.vx - w.n.x * q * 1.45) * 0.72; n.vy = (n.vy - w.n.y * q * 1.45) * 0.72; n.vz = (n.vz - w.n.z * q * 1.45) * 0.72; if (v > 2.5) this.e({ e: 'bounce', at: { x: n.x, y: n.y, z: n.z } }); }
        else { n.x += n.vx * h; n.y += n.vy * h; n.z += n.vz * h; }
        if (n.mine) for (const f of this.foes) if (f.alive && Math.hypot(f.x - n.x, f.z - n.z) < 0.55 && n.y > f.y && n.y < f.y + 1.9) n.t = Math.min(n.t, 0.02);
      }
      if ((n.t > 0 || n.bottle) && n.y > -20) return true;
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
      if (s.mine) return this.ours(s, dt);
      // the blade meets it: back where it came from
      if (p.swing > 0 && p.alive) { const a = aimDir(p.yaw, p.pitch), x = s.x - p.x, y = s.y - (p.y + 1.3), z = s.z - p.z, q = Math.hypot(x, y, z), sp = Math.hypot(s.vx, s.vy, s.vz); if (q < 2.4 + sp * dt && (q < 0.9 || (x * a.x + y * a.y + z * a.z) / q > 0.1)) { const f = this.foes.find((o) => o.id === s.by && o.alive), S = this.ship; let t = f ? { x: f.x - s.x, y: f.y + 1.35 - s.y, z: f.z - s.z } : s.by === -1 && S ? { x: S.x - s.x, y: S.y + 1.4 - s.y, z: S.z - s.z } : a; const m = Math.hypot(t.x, t.y, t.z); t = { x: t.x / m, y: t.y / m, z: t.z / m }; Object.assign(s, { vx: t.x * 75, vy: t.y * 75, vz: t.z * 75, mine: true, t: 2, dmg: 60 }); this.tally.back++; this.pulse = Math.min(5.99, this.pulse + 0.12); this.e({ e: 'parry', at: { x: s.x, y: s.y, z: s.z } }); return true; } }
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

  /** one of the player's own that can be seen on its way: a rocket, or a round sent back */
  private ours(s: Shot, dt: number): boolean {
    const v = Math.hypot(s.vx, s.vy, s.vz), l = v * dt, d = { x: s.vx / v, y: s.vy / v, z: s.vz / v };
    let w = this.s.ray(s, d, l); for (let k = 0; w && w.s.pane >= 0 && k < 4; k++) { this.smash(w.s.pane, w, d); w = this.s.ray(s, d, l); }
    const f = this.who(s, d, w ? w.t : l, s.rocket ? 0.6 : 1, new Set(), 12), S = this.shipOn(s, d, f ? f.t : w ? w.t : l), h = this.heaterOn(s, d, l), at = S ?? f?.at ?? (w ? { x: w.x + w.n.x * 0.15, y: w.y + w.n.y * 0.15, z: w.z + w.n.z * 0.15 } : h ? h.at : null);
    if (!at) { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; return true; }
    if (s.rocket) { if (S) this.hitShip(s.dmg * 1.6, S); this.blast(at, 5.4, s.dmg, true, 0.32, 'rocket'); }
    else if (S) this.hitShip(s.dmg, S); else if (f) this.strike(f.f, s.dmg * (f.head ? 2 : 1), f.at, d, f.head, 'bounce', 2); else if (h) this.hitHeater(h.i, 40); else if (w) this.e({ e: 'mark', at, n: w.n, m: w.s.m });
    return false;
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
    // ---- on the hook
    if (f.held && p.hook?.foe === f.id) {
      const d = aimDir(p.yaw, 0), tx = p.x + d.x * 1.9, tz = p.z + d.z * 1.9, x = tx - f.x, y = p.y + 0.15 - f.y, z = tz - f.z, l = Math.hypot(x, y, z);
      if (l < 0.7) { f.held = false; f.flung = 0; f.vx = p.vx * 0.5; f.vz = p.vz * 0.5; f.vy = 0; f.stag = 1.25; f.node = -1; f.way = 'on'; return; }
      const v = Math.min(27, l * 12 + 4); f.vx = (x / l) * v; f.vy = (y / l) * v + 1.5; f.vz = (z / l) * v; const ox = f.vx, oz = f.vz, o = this.s.move(f, dt, 0.6, true);
      if (o.wall && o.wall.pane >= 0) { this.smash(o.wall.pane, { x: f.x, y: f.y + 1, z: f.z }, { x: ox / v, y: 0, z: oz / v }); f.vx = ox; f.vz = oz; } else if (o.wall) f.y += dt * 9;
      return;
    }
    f.held = false;
    // ---- in the air, not by choice
    if (f.flung > 0) {
      f.vy -= this.g * 0.92 * dt;
      const vx = f.vx, vz = f.vz, v = Math.hypot(vx, vz), o = this.s.move(f, dt, 0.1, false);
      if (o.wall) {
        if (o.wall.pane >= 0) { this.smash(o.wall.pane, { x: f.x, y: f.y + 1, z: f.z }, { x: vx / (v || 1), y: 0, z: vz / (v || 1) }); f.vx = vx * 0.88; f.vz = vz * 0.88; }
        else if (v > 6.5) { this.e({ e: 'land2', id: f.id, v }); if (this.has('pins2')) this.later.push({ at: { x: f.x, y: f.y + 1, z: f.z }, t: 0.02 }); this.strike(f, v * 5.5, { x: f.x, y: f.y + 1, z: f.z }, { x: vx / v, y: 0.1, z: vz / v }, false, 'wall', 0); }
      }
      if (f.grounded) { const q = Math.exp(-dt * 5); f.vx *= q; f.vz *= q; if ((f.flung -= dt * (v < 3 ? 2.2 : 0.6)) <= 0) { f.flung = 0; f.stag = 0.35; f.node = -1; if (f.mine > this.t - 3 && o.land > 9) this.strike(f, o.land * 3, f, { x: 0, y: -1, z: 0 }, false, 'wall', 0); } }
      return;
    }
    if (f.dazed > 0) { // on their knees
      f.dazed -= dt; f.vx *= Math.exp(-dt * 8); f.vz *= Math.exp(-dt * 8); f.vy -= this.g * dt; this.s.move(f, dt, 0.42, true); f.speed = 0; if (f.dazed <= 0) { f.stag = 0.2; f.wait = Math.max(f.wait, 0.8); }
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
      if (f.gold) { // away from you, by the ways there are, till there is nobody else left
        if (this.alive - this.foes.filter((q) => q.alive && q.gold).length + this.queue.length <= 0 && this.t - f.mine > 4) { f.dazed = 9; this.e({ e: 'daze', id: f.id }); }
        const n = flat < 17 ? this.ways.step(f, f, true) : null; if (n) { const l = Math.hypot(n.x - f.x, n.z - f.z) || 1; gx = (n.x - f.x) / l; gz = (n.z - f.z) / l; want = 6.6; }
      } else if (f.kind === 'barman') {
        if (f.wind > 0) { if ((f.wind -= dt) <= 0) { f.wait = k.rest * (0.8 + this.rnd() * 0.5); const t = clamp(flat / 15, 0.45, 1.15), lead = 0.5; this.nades.push({ x: f.x, y: f.y + 1.9, z: f.z, vx: (dx + p.vx * lead) / t, vy: (p.y - f.y - 1.9) / t + 8.5 * t, vz: (dz + p.vz * lead) / t, t: 4, mine: false, id: ++this.id, bottle: true }); this.e({ e: 'throw' }); } }
        else if (f.sees && flat > 4.5 && flat < k.far && f.wait <= 0 && this.phase === 'fight') { f.wind = k.wind; this.e({ e: 'wind', id: f.id }); }
        else if (!f.sees || flat > k.far) toward(); else if (flat < k.near) { const n = this.ways.step(f, f, true); if (n) { const l = Math.hypot(n.x - f.x, n.z - f.z) || 1; gx = (n.x - f.x) / l; gz = (n.z - f.z) / l; want = k.speed; } }
      } else if (f.kind === 'blade') {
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
    f.vx += (gx * want - f.vx) * q; f.vz += (gz * want - f.vz) * q; f.vy -= this.g * dt;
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
      if (f.shield > 0 && this.rnd() < 0.2) f.wait += 0.3;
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
    if (third > f.stage) { f.stage = third; f.dazed = 3.2; f.wind = f.left = 0; f.dodge = 1; this.e({ e: 'daze', id: f.id }); for (const q of ['blade', 'gunner', 'blade', third > 1 ? 'breacher' : 'suit', 'gunner'] as const) this.queue.push(q); }
    void dist;
  }
}
