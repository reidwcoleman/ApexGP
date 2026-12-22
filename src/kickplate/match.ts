import { at, GUNS, PART, PEOPLE, person, type Gun, type GunId, type Part } from './arms.ts';
import { roomAt, type Site } from './building.ts';
import type { Blow } from './light.worker.ts';
import { Mind } from './mind.ts';
import { Nav } from './nav.ts';
import type { Req } from './net.ts';
import { ALL, HIGH, LOW, STUDS, type Panel, type V3 } from './panels.ts';
import { CROUCH, plankAt, PLANKS, PLANKS_ALL, Space, STAND, type Body, type Boards } from './space.ts';

/**
 * A match of Kickplate, with no picture and no input: it runs on the host's machine and everyone is told what happens.
 * Two sides of up to five. One holds a couple of rooms with two locked cases in them, the other breaks in; the ones
 * breaking in win by getting either case out of the building, by any way there is or any way they make, or by leaving
 * nobody standing. One life a round, sides change every round, first to four.
 */
export type Phase = 'ready' | 'prep' | 'live' | 'after' | 'over';
export const TIME = { ready: 4, prep: 30, live: 170, after: 6 };
export const LIFT = 2.8, BOARD = 1.5, SHEET = 2.2, FUSE = 2.4, WIN = 4;

export interface Actor {
  id: number;
  name: string;
  bot: boolean;
  team: 0 | 1;
  who: string;
  guns: [GunId, GunId];
  held: 0 | 1;
  ammo: { mag: number; spare: number }[];
  hp: number;
  alive: boolean;
  b: Body;
  yaw: number; pitch: number;
  crouch: boolean; aim: boolean; run: boolean;
  /** -1 left, 1 right */
  lean: number;
  cool: number; reload: number;
  /** how far the gun has climbed off where it was pointed */
  kick: { up: number; side: number };
  tool: number;
  /** which case they carry (-1 none) */
  has: number;
  /** a thing being done by holding still: what, and how long so far */
  job: { what: string; t: number } | null;
  stagger: number;
  blind: number;
  kills: number; deaths: number; points: number;
}
export interface Case { x: number; y: number; z: number; by: number; out: boolean }
export type Ev =
  | { t: 'phase'; phase: Phase; secs: number; round: number; score: [number, number]; atk: 0 | 1; site: string; won?: 0 | 1; why?: string }
  | { t: 'spawn'; id: number; x: number; y: number; z: number; yaw: number; who: string; guns: [GunId, GunId] }
  | { t: 'who'; id: number; name: string; bot: boolean; who: string; guns: [GunId, GunId] }
  | { t: 'glass'; id: number }
  | { t: 'blow'; b: Blow; big: boolean; at: V3 }
  | { t: 'shot'; id: number; gun: GunId; from: V3; ends: { p: V3; n: V3; surf: string }[]; holes: { p: V3; n: V3; surf: string }[] }
  | { t: 'hurt'; id: number; by: number; dmg: number; part: Part; from: V3; hp: number }
  | { t: 'die'; id: number; by: number; gun: GunId | 'blast' | 'fall'; part: Part; dir: V3; through: boolean }
  | { t: 'boards'; i: number; up: number; by: number }
  | { t: 'sheet'; panel: number; side: 1 | -1; u: number; v: number }
  | { t: 'thing'; what: 'charge' | 'eye' | 'gas' | 'snag' | 'gone'; n: number; p: V3; q?: V3; id: number; panel?: number }
  | { t: 'case'; n: number; by: number; p: V3 }
  | { t: 'bang'; p: V3; r: number }
  | { t: 'seen'; team: 0 | 1; ids: number[] }
  | { t: 'step'; id: number; p: V3; k: number }
  | { t: 'say'; id: number; text: string };

export interface Thing { n: number; what: 'charge' | 'eye' | 'gas' | 'snag'; id: number; team: 0 | 1; p: V3; t: number; panel?: Panel; u?: number; v?: number; q?: V3 }

const NAMES = ['Ansel', 'Birk', 'Corin', 'Delphine', 'Edda', 'Farrow', 'Greer', 'Hollis', 'Ines', 'Jarek', 'Kestrel', 'Lomax'];

export class Match {
  readonly s: Space;
  readonly nav: Nav;
  readonly actors: Actor[] = [];
  readonly minds = new Map<number, Mind>();
  phase: Phase = 'ready';
  clock = 0;
  time = 0;
  round = 0;
  score: [number, number] = [0, 0];
  atk: 0 | 1 = 0;
  site!: Site;
  cases: Case[] = [];
  /** the case the bots breaking in have settled on */
  focus = 0;
  things: Thing[] = [];
  /** how hurt a cell of a wall is before it goes */
  private wear = new Map<string, number>();
  private nextThing = 1;
  private spotT = 0;
  readonly emit: (e: Ev) => void;
  readonly rnd: () => number;
  skill: number;

  /** this is a guest's copy: it shows what the host says and asks for everything else (online.ts) */
  ask: ((m: Req) => void) | null = null;
  /** the host's time of what a guest is looking at now */
  seenAt = 0;
  /** where everybody was, for the last second: a guest's shot is judged by what they saw when they took it */
  private was: { t: number; p: { x: number; y: number; z: number; h: number; lean: number; yaw: number }[] }[] = [];

  constructor(s: Space, emit: (e: Ev) => void, o: { skill?: number; seed?: number; nav?: Nav } = {}) {
    this.s = s;
    this.emit = emit;
    this.skill = o.skill ?? 0.5;
    let a = (o.seed ?? 1) >>> 0;
    this.rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.nav = o.nav ?? new Nav(s, s.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z })));
  }

  // ------------------------------------------------------------------ who is in it
  add(name: string, team: 0 | 1, bot = false): Actor {
    const a: Actor = {
      id: this.actors.length, name: name || NAMES[this.actors.length % NAMES.length], bot, team, who: 'dace', guns: ['carbine', 'pistol'], held: 0, ammo: [], hp: 0, alive: false,
      b: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: STAND, grounded: true }, yaw: 0, pitch: 0, crouch: false, aim: false, run: false, lean: 0, cool: 0, reload: 0, kick: { up: 0, side: 0 }, tool: 0, has: -1, job: null, stagger: 0, blind: 0, kills: 0, deaths: 0, points: 0,
    };
    this.actors.push(a);
    if (bot) this.minds.set(a.id, new Mind(this, a));
    return a;
  }
  fill(size: number) { for (const t of [0, 1] as const) while (this.actors.filter((a) => a.team === t).length < size) this.add('', t, true); }
  attacks(a: Actor) { return a.team === this.atk; }
  gun(a: Actor): Gun { return GUNS[a.guns[a.held]]; }
  eye(a: Actor): V3 {
    const h = a.b.h - 0.14, sx = Math.cos(a.yaw), sz = -Math.sin(a.yaw);
    return { x: a.b.x + sx * a.lean * 0.34, y: a.b.y + h - Math.abs(a.lean) * 0.08, z: a.b.z + sz * a.lean * 0.34 };
  }
  static dir(yaw: number, pitch: number): V3 { const c = Math.cos(pitch); return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c }; }

  // ------------------------------------------------------------------ rounds
  start() { this.newRound(); }

  private newRound() {
    this.round++;
    this.atk = (this.round % 2 === 1 ? 0 : 1) as 0 | 1;
    this.site = this.s.b.sites[Math.floor(this.rnd() * this.s.b.sites.length)];
    this.cases = this.site.spots.map(([x, y, z]) => ({ x, y, z, by: -1, out: false }));
    this.focus = this.rnd() < 0.5 ? 0 : 1;
    this.things = [];
    this.wear.clear();
    this.sheets = [];
    this.s.extra.length = 0;
    for (const w of this.s.boards) { w.up = 0; w.hp = []; }
    for (const t of [0, 1] as const) {
      const side = t === this.atk ? 'in' : 'hold', pool = PEOPLE.filter((p) => p.side === side), used = new Set<string>();
      for (const a of this.actors.filter((q) => q.team === t).sort((p, q) => Number(p.bot) - Number(q.bot))) {
        // (people keep who they picked if it is for this side; the bots take whoever is left)
        if (person(a.who).side !== side || a.bot) a.who = (pool.find((p) => !used.has(p.id)) ?? pool[Math.floor(this.rnd() * pool.length)]).id;
        used.add(a.who);
        this.spawn(a);
      }
    }
    this.to('ready');
  }

  private spawn(a: Actor) {
    const p = person(a.who), mates = this.actors.filter((q) => q.team === a.team), k = mates.indexOf(a);
    if (a.bot || !p.guns.includes(a.guns[0])) a.guns = [p.guns[a.bot ? Math.floor(this.rnd() * p.guns.length) : 0], 'pistol'];
    let x: number, y = 0, z: number;
    if (this.attacks(a)) {
      const w = this.s.b.spawns[(this.round + (k > 2 ? 1 : 0)) % this.s.b.spawns.length];
      x = w.x + Math.cos(w.yaw) * (k - 2) * 1.1;
      z = w.z + Math.sin(w.yaw) * (k - 2) * 1.1;
      a.yaw = w.yaw;
    } else {
      const c = this.cases[k % 2], n = this.nav.nodes.filter((q) => !q.low && Math.abs(q.y - c.y) < 0.3 && Math.hypot(q.x - c.x, q.z - c.z) < 3.4 && this.inSite(q)), s = n[Math.floor(this.rnd() * n.length)] ?? this.nav.nearest(c)!;
      x = s.x; y = s.y; z = s.z;
      // (looking down the longest way there is, not into a shelf)
      let far = 0;
      const turn0 = this.rnd() * 6.28;
      for (let q = 0; q < 12; q++) { const w = turn0 + q * 0.524, t = this.s.ray({ x, y: y + 1.5, z }, Match.dir(w, 0), 9)?.t ?? 9; if (t > far + 0.4) { far = t; a.yaw = w; } }
    }
    Object.assign(a, { hp: 100, alive: true, pitch: 0, crouch: false, aim: false, run: false, lean: 0, cool: 0, reload: 0, tool: p.count, has: -1, job: null, stagger: 0, blind: 0, held: 0, kick: { up: 0, side: 0 } });
    a.ammo = a.guns.map((g) => ({ mag: GUNS[g].mag + 1, spare: GUNS[g].spare }));
    Object.assign(a.b, { x, y, z, vx: 0, vy: 0, vz: 0, h: STAND, grounded: true });
    this.minds.get(a.id)?.reset();
    this.emit({ t: 'spawn', id: a.id, x, y, z, yaw: a.yaw, who: a.who, guns: [...a.guns] });
  }

  private to(phase: Phase, won?: 0 | 1, why?: string) {
    this.phase = phase;
    this.clock = phase === 'over' ? 0 : TIME[phase as keyof typeof TIME];
    this.emit({ t: 'phase', phase, secs: this.clock, round: this.round, score: [...this.score], atk: this.atk, site: this.site.name, won, why });
  }
  private win(team: 0 | 1, why: string) {
    if (this.phase !== 'live' && this.phase !== 'prep') return;
    this.score[team]++;
    this.to(this.score[team] >= WIN ? 'over' : 'after', team, why);
  }

  inSite(p: V3) { const r = roomAt(this.s.b.rooms, p.x, p.y, p.z); return !!r && this.site.rooms.includes(r.name); }
  active(a: Actor) { return a.alive && (this.phase === 'live' || (this.phase === 'prep' && !this.attacks(a))); }

  // ------------------------------------------------------------------ the clock
  /** a guest's own moment: the clock, their gun, and nothing that is the host's to say */
  mirror(dt: number, me: Actor) {
    this.clock = Math.max(0, this.clock - dt);
    me.cool = Math.max(0, me.cool - dt);
    me.stagger = Math.max(0, me.stagger - dt);
    const settle = Math.exp(-dt * 7);
    me.kick.up *= settle;
    me.kick.side *= settle;
    if (me.reload > 0 && (me.reload -= dt) <= 0) this.loaded(me);
    if (me.job && !this.jobOk(me)) me.job = null;
    for (const t of this.things) t.t += dt;
    for (const c of this.cases) if (c.by >= 0) { const b = this.actors[c.by].b; c.x = b.x; c.y = b.y; c.z = b.z; }
  }

  /** the host has said something happened: make it so here */
  apply(e: Ev) {
    const A = this.actors;
    switch (e.t) {
      case 'phase':
        Object.assign(this, { phase: e.phase, clock: e.secs, round: e.round, score: [...e.score], atk: e.atk });
        this.site = this.s.b.sites.find((q) => q.name === e.site) ?? this.s.b.sites[0];
        if (e.phase === 'ready') {
          this.cases = this.site.spots.map(([x, y, z]) => ({ x, y, z, by: -1, out: false }));
          this.things = []; this.sheets = []; this.s.extra.length = 0;
          for (const w of this.s.boards) { w.up = 0; w.hp = []; }
        }
        break;
      case 'spawn': {
        const a = A[e.id], p = person(e.who);
        Object.assign(a, { who: e.who, guns: e.guns, hp: 100, alive: true, yaw: e.yaw, pitch: 0, crouch: false, aim: false, run: false, lean: 0, cool: 0, reload: 0, tool: p.count, has: -1, job: null, stagger: 0, held: 0, kick: { up: 0, side: 0 } });
        a.ammo = a.guns.map((g) => ({ mag: GUNS[g].mag + 1, spare: GUNS[g].spare }));
        Object.assign(a.b, { x: e.x, y: e.y, z: e.z, vx: 0, vy: 0, vz: 0, h: STAND, grounded: true });
        break;
      }
      case 'who': Object.assign(A[e.id], { name: e.name, bot: e.bot, who: e.who, guns: e.guns }); break;
      case 'blow': this.s.b.panels.all[e.b.panel].blow(e.b.u, e.b.v, e.b.r, e.b.layers, e.b.seed); break;
      case 'boards': { const w = this.s.boards[e.i]; w.up = e.up; w.hp = new Array(PLANKS).fill(1); break; }
      case 'sheet': {
        const k = this.sheets.findIndex((q) => q.panel === e.panel && Math.abs(q.u - e.u) < 0.7);
        if (e.v < 0) { if (k >= 0) this.sheets.splice(k, 1); } else { this.s.b.panels.all[e.panel].steel = e.side; this.sheets.push({ panel: e.panel, u: e.u }); }
        break;
      }
      case 'thing':
        if (e.what === 'gone') this.things = this.things.filter((q) => q.n !== e.n);
        else this.things.push({ n: e.n, what: e.what, id: e.id, team: A[e.id].team, p: e.p, q: e.q, t: 0, panel: e.panel === undefined ? undefined : this.s.b.panels.all[e.panel] });
        break;
      case 'case': {
        const c = this.cases[e.n];
        if (!c) break;
        if (c.by >= 0) A[c.by].has = -1;
        Object.assign(c, e.p, { by: Math.max(-1, e.by), out: e.by === -2 });
        if (e.by >= 0) { A[e.by].has = e.n; A[e.by].held = 1; }
        break;
      }
      case 'hurt': A[e.id].hp = e.hp; if (e.dmg > 0) A[e.id].stagger = Math.max(A[e.id].stagger, 0.12); break;
      case 'die': { const f = A[e.id], by = A[e.by]; f.hp = 0; f.alive = false; f.has = -1; f.job = null; f.deaths++; if (by && by !== f) { by.kills++; by.points += 100; } break; }
    }
  }

  // ------------------------------------------------------------------ the host's side of a guest
  /** a person sits down where a bot was (or stood: whoever it is stays where they are) */
  seat(name: string, team: 0 | 1 | -1 = -1): Actor | null {
    const free = this.actors.filter((a) => a.bot && (team < 0 || a.team === team)).sort((p, q) => Number(q.alive) - Number(p.alive) || p.has - q.has);
    const a = free[0];
    if (!a) return null;
    this.minds.delete(a.id);
    a.bot = false;
    a.job = null;
    a.name = name;
    this.emit({ t: 'who', id: a.id, name, bot: false, who: a.who, guns: [...a.guns] });
    return a;
  }
  /** and a bot takes over from them when they go */
  unseat(a: Actor) {
    a.bot = true;
    a.job = null;
    a.name = NAMES[a.id % NAMES.length];
    const m = new Mind(this, a);
    m.reset();
    this.minds.set(a.id, m);
    this.emit({ t: 'who', id: a.id, name: a.name, bot: true, who: a.who, guns: [...a.guns] });
  }
  rename(a: Actor, name: string) { a.name = name; this.emit({ t: 'who', id: a.id, name, bot: a.bot, who: a.who, guns: [...a.guns] }); }
  pick(a: Actor, who: string, guns: [GunId, GunId]) {
    const p = person(who);
    if (this.phase !== 'ready' || p.side !== (this.attacks(a) ? 'in' : 'hold')) return;
    a.who = p.id;
    a.guns = [p.guns.includes(guns[0]) ? guns[0] : p.guns[0], 'pistol'];
    a.tool = p.count;
    a.ammo = a.guns.map((g) => ({ mag: GUNS[g].mag + 1, spare: GUNS[g].spare }));
    this.emit({ t: 'who', id: a.id, name: a.name, bot: a.bot, who: a.who, guns: [...a.guns] });
  }
  /** a guest has pulled the trigger, looking at the others as they were a moment ago */
  fired(a: Actor, m: Extract<Req, { t: 'fire' }>) {
    if (!this.active(a) || (this.phase !== 'live' && this.phase !== 'prep') || !Array.isArray(m.d) || dist(m.o, this.eye(a)) > 2.5) return;
    a.held = m.g ? 1 : 0;
    const g = this.gun(a), then = this.was.find((q) => q.t >= m.at - 0.001 && this.time - q.t < 0.9), keep = this.actors.map((f) => ({ b: { ...f.b }, lean: f.lean, yaw: f.yaw }));
    if (then) this.actors.forEach((f, i) => { const p = then.p[i]; if (f !== a && f.alive && p) { Object.assign(f.b, { x: p.x, y: p.y, z: p.z, h: p.h }); f.lean = p.lean; f.yaw = p.yaw; } });
    const ends: { p: V3; n: V3; surf: string }[] = [], holes: typeof ends = [], due: (() => void)[] = [];
    // (everybody is put back before any of it is felt: whoever drops a case drops it where they are)
    const real = this.hurt;
    this.hurt = (...q) => void due.push(() => real.apply(this, q));
    for (const d of m.d.slice(0, g.pellets)) this.trace(a, m.o, d, g, ends, holes);
    this.hurt = real;
    this.actors.forEach((f, i) => { Object.assign(f.b, keep[i].b); f.lean = keep[i].lean; f.yaw = keep[i].yaw; });
    this.emit({ t: 'shot', id: a.id, gun: a.guns[a.held], from: m.o, ends, holes });
    for (const f of due) f();
    this.noise(m.o, g.loud, a.id);
  }
  /** a guest has finished something they were holding the key for */
  did(a: Actor, m: Extract<Req, { t: 'do' }>) {
    a.yaw = m.yaw;
    a.pitch = m.pitch;
    const j = m.what === 'tool' ? this.toolUse(a) : this.uses(a);
    if (j?.what === m.what) j.go();
  }
  /** a guest says where they are */
  moved(a: Actor, x: number, y: number, z: number, vx: number, vz: number) {
    const d = Math.hypot(x - a.b.x, z - a.b.z), v = Math.hypot(vx, vz);
    Object.assign(a.b, { x, y, z, vx, vz, vy: 0, grounded: true });
    if (v < 0.8 || d > 2) return;
    const t = (this.stepT.get(a.id) ?? 0) + d;
    if (t <= (a.run ? 1.15 : 0.78)) return void this.stepT.set(a.id, t);
    this.stepT.set(a.id, 0);
    const loud = a.crouch ? 0.25 : a.run ? 1 : 0.55;
    this.emit({ t: 'step', id: a.id, p: { x, y, z }, k: loud });
    this.noise(a.b, loud * 13, a.id);
  }
  /** the same people, from nil-nil */
  again() {
    this.score = [0, 0];
    this.round = 0;
    for (const a of this.actors) a.kills = a.deaths = a.points = 0;
    this.newRound();
  }

  update(dt: number) {
    this.was.push({ t: this.time, p: this.actors.map((a) => ({ x: a.b.x, y: a.b.y, z: a.b.z, h: a.b.h, lean: a.lean, yaw: a.yaw })) });
    while (this.was.length > 90) this.was.shift();
    this.time += dt;
    this.clock -= dt;
    if (this.clock <= 0) {
      if (this.phase === 'ready') this.to('prep');
      else if (this.phase === 'prep') this.to('live');
      // (a case on its way out keeps the round going until it is out, or put down)
      else if (this.phase === 'live' && !this.cases.some((c) => c.by >= 0)) this.win((1 - this.atk) as 0 | 1, 'Time');
      else if (this.phase === 'after') this.newRound();
    }
    for (const a of this.actors) {
      if (!a.alive) continue;
      a.cool = Math.max(0, a.cool - dt);
      a.stagger = Math.max(0, a.stagger - dt);
      a.blind = Math.max(0, a.blind - dt);
      const settle = Math.exp(-dt * 7);
      a.kick.up *= settle;
      a.kick.side *= settle;
      if (a.reload > 0 && (a.reload -= dt) <= 0) this.loaded(a);
      if (a.bot && (this.phase === 'live' || this.phase === 'prep')) this.minds.get(a.id)?.update(dt);
      else if (a.bot) { a.b.vx = a.b.vz = 0; }
      if (a.job && !this.jobOk(a)) a.job = null;
    }
    for (let k = this.things.length - 1; k >= 0; k--) this.thing(this.things[k], dt, k);
    if (this.phase === 'live') {
      this.cases.forEach((c, n) => {
        if (c.by < 0) return;
        const a = this.actors[c.by];
        c.x = a.b.x; c.y = a.b.y; c.z = a.b.z;
        // out: past the walls and with feet on something that is not the stair up the back
        if (!roomAt(this.s.b.rooms, c.x, c.y, c.z) && (c.x < -1.2 || c.x > this.s.b.W + 1.2 || c.z < -1.2 || c.z > this.s.b.D + 1.6)) {
          c.out = true;
          a.points += 200;
          this.emit({ t: 'case', n, by: -2, p: { x: c.x, y: c.y, z: c.z } });
          this.win(this.atk, 'A case is out');
        }
      });
      this.senses(dt);
    }
  }

  /** what cameras and Orla's ear tell a side */
  private senses(dt: number) {
    if ((this.spotT -= dt) > 0) return;
    this.spotT = 0.5;
    const seen: [Set<number>, Set<number>] = [new Set(), new Set()];
    for (const e of this.things) if (e.what === 'eye') for (const f of this.actors) if (f.alive && f.team !== e.team && dist(f.b, e.p) < 14 && this.s.sees(e.p, { x: f.b.x, y: f.b.y + 1, z: f.b.z })) seen[e.team].add(f.id);
    for (const a of this.actors) if (a.alive && person(a.who).tool === 'listen' && Math.hypot(a.b.vx, a.b.vz) < 0.5) for (const f of this.actors)
      if (f.alive && f.team !== a.team && dist(f.b, a.b) < 9 && Math.hypot(f.b.vx, f.b.vz) > (f.crouch ? 9 : 1.6)) seen[a.team].add(f.id);
    for (const t of [0, 1] as const) if (seen[t].size) {
      this.emit({ t: 'seen', team: t, ids: [...seen[t]] });
      for (const m of this.minds.values()) if (m.a.team === t) for (const id of seen[t]) m.told(this.actors[id].b);
    }
  }

  noise(p: V3, r: number, by: number) {
    for (const m of this.minds.values()) if (m.a.alive && m.a.id !== by && m.a.team !== this.actors[by]?.team) {
      const d = dist(m.a.b, p);
      if (d < r) m.hear(p, d / r);
    }
  }

  // ------------------------------------------------------------------ shooting
  /** pull the trigger once: true if it went off */
  fire(a: Actor, aimAt?: V3): boolean {
    const g = this.gun(a), m = a.ammo[a.held];
    if (!this.active(a) || a.cool > 0 || a.has >= 0 && a.held === 0 || a.job) return false;
    if (a.reload > 0) {
      // the shotgun is loaded shell by shell and can stop for a shot
      if (a.guns[a.held] !== 'shotgun' || !m.mag) return false;
      a.reload = 0;
    }
    if (!m.mag) { this.reload(a); return false; }
    m.mag--;
    a.cool = g.gap;
    const e = this.eye(a), base = aimAt ?? Match.dir(a.yaw + a.kick.side, a.pitch + a.kick.up);
    const move = Math.min(1, Math.hypot(a.b.vx, a.b.vz) / 4.6);
    const spread = (a.aim ? g.aim : g.hip * (a.crouch ? 0.8 : 1)) * (1 + move * (a.aim ? 4 : 0.8)) + (a.b.grounded ? 0 : 0.05);
    const ends: { p: V3; n: V3; surf: string }[] = [], holes: typeof ends = [], dirs: V3[] = [];
    for (let k = 0; k < g.pellets; k++) {
      const r = Math.sqrt(this.rnd()) * spread, q = this.rnd() * 6.283;
      dirs.push(turn(base, r * Math.cos(q), r * Math.sin(q)));
      this.trace(a, e, dirs[k], g, ends, holes);
    }
    this.ask?.({ t: 'fire', g: a.held, o: e, d: dirs, at: this.seenAt });
    a.kick.up += g.up * (0.8 + this.rnd() * 0.4) * (a.crouch ? 0.8 : 1);
    a.kick.side += g.side * (this.rnd() * 2 - 1) * 1.4;
    this.emit({ t: 'shot', id: a.id, gun: a.guns[a.held], from: e, ends, holes });
    this.noise(e, g.loud, a.id);
    return true;
  }

  private trace(a: Actor, o: V3, d: V3, g: Gun, ends: { p: V3; n: V3; surf: string }[], holes: { p: V3; n: V3; surf: string }[]) {
    let t0 = 0, left = 1, pierce = g.pierce, through = false;
    const done = new Set<number>();
    for (let n = 0; n < 14; n++) {
      const h = this.s.ray(o, d, 90, t0), far = h ? h.t : 90;
      // anyone before that
      let hit: { f: Actor; t: number; part: Part } | null = null;
      for (const f of this.actors) {
        if (!f.alive || f === a || done.has(f.id) || f.team === a.team) continue;
        const q = this.body(f, o, d, t0, far);
        if (q && (!hit || q.t < hit.t)) hit = { f, ...q };
      }
      if (hit) {
        done.add(hit.f.id);
        this.hurt(hit.f, a, at(g, hit.t) * left * PART[hit.part], hit.part, d, a.guns[a.held], through);
        left *= 0.55;
        t0 = hit.t + 0.02;
        if (--pierce < 0) return;
        continue;
      }
      const p = { x: o.x + d.x * far, y: o.y + d.y * far, z: o.z + d.z * far };
      if (!h) { ends.push({ p, n: { x: 0, y: 1, z: 0 }, surf: 'air' }); return; }
      const stop = (surf: string) => void ends.push({ p, n: h.n, surf });
      if (h.what === 'ground') return stop('stone');
      if (h.what === 'panel') {
        const w = h.hit.panel;
        if (w.kind === 'hard') return stop('stone');
        if (w.steel && this.sheeted(w, h.hit.u)) return stop('metal');
        const surf = h.hit.layer === STUDS ? 'wood' : 'plaster';
        this.wearCell(w, h.hit.u, h.hit.v, h.hit.layer, g.tear * left);
        holes.push({ p, n: h.n, surf });
        if (--pierce < 0) return stop(surf);
        left *= h.hit.layer === STUDS ? 0.6 : w.kind === 'floor' ? 0.72 : 0.86;
      } else if (h.what === 'plank') {
        this.chip(h.boards, h.plank, g.tear * 0.7, a.id);
        holes.push({ p, n: h.n, surf: 'wood' });
        if (--pierce < 0) return stop('wood');
        left *= 0.85;
      } else {
        if (!h.box.thin) return stop(h.box.surf);
        holes.push({ p, n: h.n, surf: h.box.surf });
        if ((pierce -= 2) < 0) return stop(h.box.surf);
        left *= 0.7;
        // (out of the far side of it)
        let e = h.t;
        const B = h.box;
        for (; e < h.t + 4; e += 0.05) { const X = o.x + d.x * e, Y = o.y + d.y * e, Z = o.z + d.z * e; if (e > h.t + 0.01 && (X < B.min[0] || X > B.max[0] || Y < B.min[1] || Y > B.max[1] || Z < B.min[2] || Z > B.max[2])) break; }
        t0 = e;
        through = true;
        continue;
      }
      through = true;
      t0 = h.t + 0.002;
    }
  }

  /** where a ray meets a body, if it does */
  private body(f: Actor, o: V3, d: V3, t0: number, t1: number): { t: number; part: Part } | null {
    const e = this.eye(f), k = f.b.h / STAND;
    const ball = (c: V3, r: number) => {
      const x = o.x - c.x, y = o.y - c.y, z = o.z - c.z, b = x * d.x + y * d.y + z * d.z, q = b * b - (x * x + y * y + z * z - r * r);
      if (q < 0) return null;
      const t = -b - Math.sqrt(q);
      return t > t0 && t < t1 ? t : null;
    };
    let best: { t: number; part: Part } | null = null;
    const put = (t: number | null, part: Part) => { if (t !== null && (!best || t < best.t)) best = { t, part }; };
    put(ball({ x: e.x, y: e.y + 0.02, z: e.z }, 0.125), 'head');
    const mx = (e.x + f.b.x) / 2, mz = (e.z + f.b.z) / 2, sx = Math.cos(f.yaw) * 0.12, sz = -Math.sin(f.yaw) * 0.12;
    for (const s of [-1, 1]) {
      put(ball({ x: mx + sx * s, y: f.b.y + 1.3 * k, z: mz + sz * s }, 0.175), 'chest');
      put(ball({ x: f.b.x + sx * s * 0.8, y: f.b.y + 1.02 * k, z: f.b.z + sz * s * 0.8 }, 0.165), 'belly');
      put(ball({ x: f.b.x + sx * s, y: f.b.y + 0.7 * k, z: f.b.z + sz * s }, 0.12), 'limb');
      put(ball({ x: f.b.x + sx * s, y: f.b.y + 0.4 * k, z: f.b.z + sz * s }, 0.11), 'limb');
      put(ball({ x: f.b.x + sx * s, y: f.b.y + 0.14 * k, z: f.b.z + sz * s }, 0.1), 'limb');
    }
    return best;
  }

  hurt(f: Actor, by: Actor | null, dmg: number, part: Part, d: V3, gun: GunId | 'blast' | 'fall', through = false) {
    if (this.ask) { if (gun === 'fall') this.ask({ t: 'fell', dmg }); return; }
    if (!f.alive || this.phase === 'after' || this.phase === 'over' || (this.phase === 'prep' && gun !== 'fall')) return;
    const n = Math.round(dmg * (part === 'head' ? 1 : person(f.who).soak));
    if (n <= 0) return;
    f.hp -= n;
    if (f.hp > 0) {
      f.stagger = Math.max(f.stagger, 0.12);
      this.emit({ t: 'hurt', id: f.id, by: by?.id ?? -1, dmg: n, part, from: by ? this.eye(by) : { x: f.b.x - d.x, y: f.b.y, z: f.b.z - d.z }, hp: f.hp });
      if (by) this.minds.get(f.id)?.hit(by);
      return;
    }
    f.hp = 0;
    f.alive = false;
    f.deaths++;
    f.job = null;
    if (by && by !== f) { by.kills++; by.points += 100; }
    this.drop(f);
    this.emit({ t: 'die', id: f.id, by: by?.id ?? -1, gun, part, dir: d, through });
    this.count();
  }

  /** a side with nobody left has lost; but a case already moving with nobody to stop it still has to be got out */
  private count() {
    const left = (t: 0 | 1) => this.actors.some((a) => a.team === t && a.alive);
    if (!left(0) || !left(1)) this.win(left(0) ? 0 : 1, left(this.atk) ? 'Nobody left inside' : 'Nobody left to break in');
  }

  reload(a: Actor) {
    const g = this.gun(a), m = a.ammo[a.held];
    if (a.reload > 0 || !m.spare || m.mag > g.mag || (a.guns[a.held] === 'shotgun' && m.mag >= g.mag)) return;
    a.reload = m.mag ? g.reload : g.empty;
    a.aim = false;
  }
  private loaded(a: Actor) {
    const g = this.gun(a), m = a.ammo[a.held], shells = a.guns[a.held] === 'shotgun';
    const n = Math.min(m.spare, shells ? 1 : g.mag + (m.mag ? 1 : 0) - m.mag);
    m.mag += n;
    m.spare -= n;
    a.reload = 0;
    if (shells && m.mag < g.mag && m.spare) a.reload = g.reload;
  }

  // ------------------------------------------------------------------ walls
  private sheeted(w: Panel, u: number) { return this.sheets.some((q) => q.panel === w.id && Math.abs(q.u - u) < 0.62); }
  sheets: { panel: number; u: number }[] = [];

  private wearCell(w: Panel, u: number, v: number, layer: number, k: number) {
    if (this.ask) return;
    const key = `${w.id},${layer},${Math.floor(u * 10)},${Math.floor(v * 10)}`, n = (this.wear.get(key) ?? 0) + k;
    if (n < 1) return void this.wear.set(key, n);
    this.wear.delete(key);
    this.blow(w, u, v, 0.03, layer);
  }

  blow(w: Panel, u: number, v: number, r: number, layers: number) {
    const b: Blow = { panel: w.id, u, v, r, layers, seed: Math.floor(this.rnd() * 1e9) };
    if (!w.blow(u, v, r, layers, b.seed).length) return;
    const p = w.point(u, v);
    this.emit({ t: 'blow', b, big: r > 0.2, at: p });
    if (r > 0.2) this.nav.mend(p, r);
  }

  private chip(w: Boards, k: number, n: number, by: number) {
    if (this.ask) return;
    w.hp[k] = (w.hp[k] ?? 1) - n;
    if (w.hp[k] > 0) return;
    w.up &= ~(1 << k);
    this.emit({ t: 'boards', i: w.o.id, up: w.up, by });
  }

  /** a bang: it opens what is round it and hurts who can see it */
  bang(p: V3, r: number, dmg: number, by: Actor | null, skip?: Panel) {
    this.emit({ t: 'bang', p, r });
    this.noise(p, 60, by?.id ?? -1);
    for (const w of this.s.b.panels.all) {
      if (w === skip || w.kind === 'hard') continue;
      const q = w.local(p);
      if (Math.abs(q.w) < r * 0.8) this.blow(w, q.u, q.v, Math.sqrt(Math.max(0, r * r * 0.6 - q.w * q.w)), Math.abs(q.w) < r * 0.45 ? ALL : q.w > 0 ? HIGH : LOW);
    }
    for (const w of this.s.boards) if (w.up) {
      const o = w.o, c = { x: o.ax === 0 ? o.c : (o.u0 + o.u1) / 2, y: (o.v0 + o.v1) / 2, z: o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c };
      if (dist(c, p) < r + 0.8) { w.up = 0; this.emit({ t: 'boards', i: o.id, up: 0, by: by?.id ?? -1 }); }
    }
    for (const f of this.actors) {
      if (!f.alive) continue;
      const c = { x: f.b.x, y: f.b.y + 1, z: f.b.z }, d = dist(c, p), reach = r * 3.4;
      if (d > reach || !this.s.sees({ x: p.x, y: p.y + 0.05, z: p.z }, c)) continue;
      f.stagger = Math.max(f.stagger, 1.2 * (1 - d / reach));
      if (!by || f.team !== by.team || f === by) this.hurt(f, by, dmg * (1 - d / reach) ** 1.3, 'chest', { x: (c.x - p.x) / d, y: 0.4, z: (c.z - p.z) / d }, 'blast');
    }
  }

  // ------------------------------------------------------------------ things done with the hands
  /** what there is to do from where someone stands, looking the way they look; the first is what the use key does */
  uses(a: Actor): { what: string; label: string; secs: number; go: () => void } | null {
    if (!this.active(a) || !a.b.grounded) return null;
    if (this.phase === 'live' && this.attacks(a) && a.has < 0) for (let n = 0; n < this.cases.length; n++) {
      const c = this.cases[n];
      if (c.by >= 0 || c.out || Math.hypot(c.x - a.b.x, c.z - a.b.z) > 1.3 || Math.abs(c.y - a.b.y) > 0.8) continue;
      return { what: 'lift' + n, label: 'Take the case', secs: LIFT, go: () => { c.by = a.id; a.has = n; a.held = 1; this.emit({ t: 'case', n, by: a.id, p: { x: c.x, y: c.y, z: c.z } }); } };
    }
    const d = Match.dir(a.yaw, 0);
    for (const w of this.s.boards) {
      const o = w.o, x = o.ax === 0 ? o.c : Math.min(o.u1, Math.max(o.u0, a.b.x)), z = o.ax === 0 ? Math.min(o.u1, Math.max(o.u0, a.b.z)) : o.c, dx = x - a.b.x, dz = z - a.b.z, l = Math.hypot(dx, dz);
      if (l > 1.4 || Math.abs(o.v0 - a.b.y) > 1.2 || (l > 0.3 && (dx * d.x + dz * d.z) / l < 0.5)) continue;
      if (!w.up && !this.attacks(a) && !this.actors.some((q) => q.alive && Math.abs((o.ax === 0 ? q.b.x : q.b.z) - o.c) < 0.36 && (o.ax === 0 ? q.b.z : q.b.x) > o.u0 - 0.2 && (o.ax === 0 ? q.b.z : q.b.x) < o.u1 + 0.2 && Math.abs(q.b.y - a.b.y) < 1.5))
        return { what: 'board' + o.id, label: 'Board it up', secs: BOARD, go: () => { w.up = PLANKS_ALL; w.hp = new Array(PLANKS).fill(1); this.noise({ x, y: a.b.y, z }, 14, a.id); this.emit({ t: 'boards', i: o.id, up: w.up, by: a.id }); } };
      if (w.up && !this.attacks(a)) return { what: 'unboard' + o.id, label: 'Pull the boards down', secs: 1, go: () => { w.up = 0; this.emit({ t: 'boards', i: o.id, up: 0, by: a.id }); } };
    }
    return null;
  }
  /** the person's own tool: held for `secs`, then done */
  toolUse(a: Actor): { what: string; label: string; secs: number; go: () => void } | null {
    if (!this.active(a) || a.tool <= 0) return null;
    const k = person(a.who).tool, d = Match.dir(a.yaw, a.pitch), e = this.eye(a), h = this.s.ray(e, d, k === 'cutter' || k === 'sheet' ? 1.7 : 2.2);
    const wall = h?.what === 'panel' && h.hit.panel.kind !== 'hard' ? h.hit : null;
    if (k === 'cutter' && wall && !(wall.panel.steel && this.sheeted(wall.panel, wall.u)))
      return { what: 'tool', label: wall.panel.ax === 1 ? 'Set the charge on the floor' : 'Set the charge on the wall', secs: 1.4, go: () => { a.tool--; const w = wall.panel, v = w.ax === 1 ? wall.v : w.v0 + 1; this.put('charge', a, w.point(wall.u, v, wall.side * (w.t / 2 + 0.03)), { panel: w, u: wall.u, v }); } };
    if (k === 'cutter' && h?.what === 'plank') { const o = h.boards.o, u = (o.u0 + o.u1) / 2, v = (o.v0 + o.v1) / 2; return { what: 'tool', label: 'Set the charge on the boards', secs: 1, go: () => { a.tool--; this.put('charge', a, { x: o.ax === 0 ? o.c + h.n.x * 0.05 : u, y: v, z: o.ax === 0 ? u : o.c + h.n.z * 0.05 }); } }; }
    if (k === 'ram' && h && h.t < 1.7 && (wall || h.what === 'plank')) return { what: 'tool', label: 'Swing the ram', secs: 0.65, go: () => this.ram(a) };
    if (k === 'sheet' && wall && wall.panel.ax !== 1 && !this.sheeted(wall.panel, wall.u))
      return { what: 'tool', label: 'Bolt steel to the wall', secs: SHEET, go: () => { a.tool--; const w = wall.panel; w.steel = wall.side; this.sheets.push({ panel: w.id, u: wall.u }); this.emit({ t: 'sheet', panel: w.id, side: wall.side, u: wall.u, v: w.v0 }); this.noise(a.b, 20, a.id); } };
    if (k === 'snag') { const w = this.s.boards.find((q) => { const o = q.o; return !o.window && Math.abs(o.v0 - a.b.y) < 0.5 && Math.hypot((o.ax === 0 ? o.c : (o.u0 + o.u1) / 2) - a.b.x, (o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c) - a.b.z) < 1.5 && !this.things.some((t) => t.what === 'snag' && t.n && t.u === o.id); }); if (w) return { what: 'tool', label: 'Stretch a wire', secs: 1.2, go: () => { a.tool--; const o = w.o, y = o.v0 + 0.25; this.put('snag', a, { x: o.ax === 0 ? o.c : o.u0, y, z: o.ax === 0 ? o.u0 : o.c }, { u: o.id, q: { x: o.ax === 0 ? o.c : o.u1, y, z: o.ax === 0 ? o.u1 : o.c } }); } }; }
    if (k === 'patch') { const f = this.actors.filter((q) => q.alive && q.team === a.team && q.hp < 90 && dist(q.b, a.b) < 1.8).sort((p, q) => Number(p === a) - Number(q === a) || p.hp - q.hp)[0]; if (f) return { what: 'tool', label: f === a ? 'Patch yourself up' : `Patch ${f.name} up`, secs: 1.6, go: () => { a.tool--; f.hp = Math.min(100, f.hp + 50); this.emit({ t: 'hurt', id: f.id, by: a.id, dmg: 0, part: 'chest', from: f.b, hp: f.hp }); } }; }
    if (k === 'eye') return { what: 'tool', label: 'Throw a camera', secs: 0.25, go: () => { const q = this.s.ray(e, d, 14); if (!q) return; a.tool--; this.put('eye', a, { x: e.x + d.x * q.t + q.n.x * 0.05, y: e.y + d.y * q.t + q.n.y * 0.05, z: e.z + d.z * q.t + q.n.z * 0.05 }, { q: q.n }); } };
    if (k === 'gas') return { what: 'tool', label: 'Throw smoke', secs: 0.25, go: () => { const q = this.s.ray(e, d, 12), l = (q?.t ?? 12) - 0.3; a.tool--; const x = e.x + d.x * l, z = e.z + d.z * l; this.put('gas', a, { x, y: this.s.floorUnder(x, e.y + d.y * l, z, 0.05), z }); } };
    return null;
  }
  private jobOk(a: Actor) { return a.alive && Math.hypot(a.b.vx, a.b.vz) < 0.6; }

  /** hold a job for another moment; it is done when its time is up */
  work(a: Actor, j: { what: string; secs: number; go: () => void } | null, dt: number) {
    if (!j) { a.job = null; return false; }
    if (a.job?.what !== j.what) a.job = { what: j.what, t: 0 };
    a.b.vx = a.b.vz = 0;
    if ((a.job!.t += dt) < j.secs) return false;
    a.job = null;
    if (this.ask) this.ask({ t: 'do', what: j.what, yaw: a.yaw, pitch: a.pitch }); else j.go();
    return true;
  }

  private put(what: Thing['what'], a: Actor, p: V3, more: Partial<Thing> = {}) {
    const t: Thing = { n: this.nextThing++, what, id: a.id, team: a.team, p, t: 0, ...more };
    this.things.push(t);
    this.emit({ t: 'thing', what, n: t.n, p, q: t.q, id: a.id, panel: t.panel?.id });
  }
  private ram(a: Actor) {
    const h = this.s.ray(this.eye(a), Match.dir(a.yaw, a.pitch), 1.8);
    this.noise(a.b, 34, a.id);
    if (h?.what === 'plank') { h.boards.up = 0; this.emit({ t: 'boards', i: h.boards.o.id, up: 0, by: a.id }); return; }
    if (h?.what !== 'panel' || h.hit.panel.kind === 'hard') return;
    const w = h.hit.panel;
    // steel comes off at the first swing, the wall behind it at the next
    const k = this.sheets.findIndex((q) => q.panel === w.id && Math.abs(q.u - h.hit.u) < 0.62);
    if (k >= 0) { this.sheets.splice(k, 1); this.emit({ t: 'sheet', panel: w.id, side: 1, u: h.hit.u, v: -1 }); return; }
    this.blow(w, h.hit.u, h.hit.v, 0.48, ALL);
  }

  private thing(t: Thing, dt: number, k: number) {
    t.t += dt;
    const gone = () => { this.things.splice(k, 1); this.emit({ t: 'thing', what: 'gone', n: t.n, p: t.p, id: t.id }); };
    if (t.what === 'charge' && t.t > FUSE) {
      gone();
      if (t.panel) { this.blow(t.panel, t.u!, t.v!, 0.95, ALL); }
      this.bang(t.p, 0.7, 75, this.actors[t.id], t.panel);
    } else if (t.what === 'gas' && t.t > 14) gone();
    else if (t.what === 'snag' && this.phase === 'live') for (const f of this.actors) {
      if (!f.alive || f.team === t.team || Math.abs(f.b.y - t.p.y + 0.25) > 0.4) continue;
      const alongZ = Math.abs(t.q!.z - t.p.z) > 0.1, c = alongZ ? f.b.x - t.p.x : f.b.z - t.p.z, u = alongZ ? f.b.z : f.b.x, a = alongZ ? t.p.z : t.p.x, b = alongZ ? t.q!.z : t.q!.x;
      if (Math.abs(c) > 0.3 || u < a - 0.1 || u > b + 0.1) continue;
      f.stagger = 1.4;
      this.emit({ t: 'seen', team: t.team, ids: [f.id] });
      for (const m of this.minds.values()) if (m.a.team === t.team) m.told(f.b);
      gone();
      return;
    }
  }

  /** is the line between two points through smoke? */
  smoked(a: V3, b: V3) {
    for (const t of this.things) {
      if (t.what !== 'gas') continue;
      const r = 2.3 * Math.min(1, t.t / 1.2), c = { x: t.p.x, y: t.p.y + 1, z: t.p.z }, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz || 1;
      const k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) / l));
      if (Math.hypot(a.x + dx * k - c.x, a.y + dy * k - c.y, a.z + dz * k - c.z) < r) return true;
    }
    return false;
  }

  /** put down whatever case they have */
  drop(a: Actor) {
    if (a.has < 0) return;
    if (this.ask) return this.ask({ t: 'drop' });
    const c = this.cases[a.has], n = a.has;
    a.has = -1;
    c.by = -1;
    c.y = this.s.floorUnder(a.b.x, a.b.y + 0.3, a.b.z);
    this.emit({ t: 'case', n, by: -1, p: { x: c.x, y: c.y, z: c.z } });
  }

  /** move a body the way it wants to go, and make the noise it makes */
  private stepT = new Map<number, number>();
  walk(a: Actor, wx: number, wz: number, dt: number) {
    const p = person(a.who), g = this.gun(a);
    const top = (a.crouch ? 1.5 : a.aim ? 1.7 : a.run && a.has < 0 ? 4.9 : 2.9) * p.speed * g.speed * (a.stagger > 0 ? 0.5 : 1) * (a.has >= 0 ? 0.8 : 1);
    const l = Math.hypot(wx, wz) || 1, k = 1 - Math.exp(-dt * (a.b.grounded ? 11 : 1.5));
    a.b.vx += ((wx / Math.max(1, l)) * top - a.b.vx) * k;
    a.b.vz += ((wz / Math.max(1, l)) * top - a.b.vz) * k;
    const want = a.crouch ? CROUCH : STAND;
    if (want < a.b.h) a.b.h = Math.max(want, a.b.h - dt * 3.4);
    else if (want > a.b.h && this.s.fits(a.b.x, a.b.y, a.b.z, Math.min(STAND, a.b.h + dt * 3))) a.b.h = Math.min(want, a.b.h + dt * 3);
    const land = this.s.move(a.b, dt);
    // (the world goes this far and no further)
    a.b.x = Math.max(-13, Math.min(this.s.b.W + 13, a.b.x));
    a.b.z = Math.max(-16.5, Math.min(this.s.b.D + 11.4, a.b.z));
    if (land > 7.5) this.hurt(a, null, (land - 7.5) * 16, 'limb', { x: 0, y: -1, z: 0 }, 'fall');
    const v = Math.hypot(a.b.vx, a.b.vz);
    if (v > 0.8 && a.b.grounded) {
      const t = (this.stepT.get(a.id) ?? 0) + v * dt;
      if (t > (a.run ? 1.15 : 0.78)) {
        this.stepT.set(a.id, 0);
        const loud = a.crouch ? 0.25 : a.run ? 1 : 0.55;
        this.emit({ t: 'step', id: a.id, p: { x: a.b.x, y: a.b.y, z: a.b.z }, k: loud });
        this.noise(a.b, loud * 13, a.id);
      } else this.stepT.set(a.id, t);
    }
  }
}

export const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** a direction turned a little to the side and up */
export function turn(d: V3, a: number, b: number): V3 {
  const l = Math.hypot(d.x, d.z) || 1e-6, rx = -d.z / l, rz = d.x / l;
  const x = d.x + rx * a - (d.x / l) * d.y * b, y = d.y + l * b, z = d.z + rz * a - (d.z / l) * d.y * b, n = Math.hypot(x, y, z);
  return { x: x / n, y: y / n, z: z / n };
}
void plankAt;
