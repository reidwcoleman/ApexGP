import { at, GADS, gadsFor, GUNS, PART, PEOPLE, person, type Gad, type Gun, type GunId, type Part } from './arms.ts';
import { F1, roomAt, type Box, type Site } from './building.ts';
import type { Blow } from './light.worker.ts';
import { Mind } from './mind.ts';
import { Nav } from './nav.ts';
import type { Req } from './net.ts';
import { ALL, HIGH, LOW, STUDS, type Panel, type V3 } from './panels.ts';
import { CROUCH, plankAt, PLANKS, PLANKS_ALL, Space, STAND, type Body, type Boards } from './space.ts';

/**
 * A match of Kickplate, with no picture and no input: it runs on the host's machine and everyone is told what happens.
 * Two sides of up to five. One holds a couple of rooms with two safes in them. The other sends small rovers in to find
 * out which rooms, then breaks in, sets its one drill on either safe and keeps it running until it is through. Somebody
 * hit hard enough goes down, and can be got up again by a friend before they bleed out. Sides change every round.
 */
export type Mode = 'siege' | 'scrap' | 'hold';
/** siege: rounds, sides, the drill. scrap: everybody comes straight back, first side to a number of kills, and power-ups
 *  lying about. hold: people against wave after wave of bots, with the walls as the last wave left them */
export const MODES: { id: Mode; name: string; note: string }[] = [
  { id: 'siege', name: 'Siege', note: 'Scout, break in, set the drill. Or stop them.' },
  { id: 'scrap', name: 'Scrap', note: 'Straight back in when you die. Power-ups.' },
  { id: 'hold', name: 'Hold out', note: 'You and your friends against ten waves.' },
];
export const WAVES = 10, BACK = 2.6;
/** a power-up: what it is called, and how long it lasts (0: at once) */
export const BOOSTS = { rage: { name: 'Double damage', secs: 14 }, fleet: { name: 'Quick feet', secs: 16 }, plate: { name: 'Armour', secs: 0 }, blast: { name: 'Four frags', secs: 0 }, sight: { name: 'See through walls', secs: 10 } } as const;
export type Boost = keyof typeof BOOSTS;
export interface Pick { n: number; kind: Boost; p: V3 }
export type Phase = 'ready' | 'prep' | 'live' | 'after' | 'over';
export const TIME = { ready: 12, prep: 35, live: 180, after: 7 };
export const SET = 4.5, DRILL = 40, SMASH = 4.5, BOARD = 1.2, SHEET = 2.6, FUSE = 2.4, BURN = 3.4, WIN = 4, BLEED = 32, RAISE = 3.2;
/** what is done for the side, and what it is worth */
export const WORTH = { kill: 100, down: 60, head: 25, assist: 40, raise: 75, set: 150, smash: 200, steel: 10, board: 5, spot: 15, found: 50, gadget: 20, wall: 20, kick: 30, streak: 50, wave: 100, boost: 5 } as const;

/** hanging on the outside of a wall: which way the wall runs, where it is, and which side of it they are */
export interface Rope { ax: 0 | 2; c: number; s: 1 | -1; u0: number; u1: number }
/** a small wheeled camera, driven by whoever brought it */
export interface Rover { b: Body; yaw: number; pitch: number; on: boolean; left: number }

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
  gad: Gad;
  gads: number;
  /** sheets of steel for the walls */
  steel: number;
  /** seconds left to somebody who is down (0: up and about), who put them there, and how often it has happened this round */
  down: number;
  downBy: number;
  downs: number;
  rope: Rope | null;
  rover: Rover | null;
  /** looking through a camera, not their own eyes */
  away: boolean;
  /** who has hurt them this round: they share in it */
  hurtBy: number[];
  /** a thing being done by holding still: what, and how long so far */
  job: { what: string; t: number } | null;
  stagger: number;
  blind: number;
  kills: number; deaths: number; points: number;
  /** kills since they last went down; seconds until they are back; what is left of the power-ups they have */
  streak: number; back: number; rage: number; fleet: number; sight: number;
  /** twice the size of anybody else, near enough, and a lot harder to stop */
  boss: boolean;
  /** seconds since anybody last hurt them */
  calm: number;
}
/** the drill of the side breaking in: which safe it is on (-1: not set yet) */
export interface Drill { on: number; by: number; /** which side of the safe it is clamped to, in quarter turns */ side: number }
export type Ev =
  | { t: 'phase'; phase: Phase; secs: number; round: number; score: [number, number]; atk: 0 | 1; site: string; won?: 0 | 1; why?: string; wave?: number }
  | { t: 'spawn'; id: number; x: number; y: number; z: number; yaw: number; who: string; guns: [GunId, GunId]; boss?: boolean; hp?: number }
  | { t: 'who'; id: number; name: string; bot: boolean; who: string; guns: [GunId, GunId] }
  | { t: 'glass'; id: number }
  | { t: 'blow'; b: Blow; big: boolean; at: V3 }
  | { t: 'shot'; id: number; gun: GunId; from: V3; ends: { p: V3; n: V3; surf: string }[]; holes: { p: V3; n: V3; surf: string }[] }
  | { t: 'hurt'; id: number; by: number; dmg: number; part: Part; from: V3; hp: number }
  | { t: 'die'; id: number; by: number; gun: How; part: Part; dir: V3; through: boolean }
  | { t: 'down'; id: number; by: number; gun: How; part: Part }
  | { t: 'up'; id: number; by: number; hp: number }
  | { t: 'boards'; i: number; up: number; by: number }
  | { t: 'sheet'; panel: number; side: 1 | -1; u: number; v: number }
  | { t: 'thing'; what: What | 'gone'; n: number; p: V3; q?: V3; v?: V3; id: number; panel?: number; u?: number; broke?: boolean }
  | { t: 'drill'; on: number; by: number; side: number }
  | { t: 'found'; by: number }
  | { t: 'rover'; id: number; on: boolean; left: number; p: V3; yaw: number; broke?: boolean }
  | { t: 'boost'; n: number; kind: Boost; p: V3; id: number }
  | { t: 'tally'; score: [number, number]; left: number }
  | { t: 'streak'; id: number; n: number }
  | { t: 'kick'; id: number; p: V3 }
  | { t: 'off'; id: number }
  | { t: 'flash'; p: V3 }
  | { t: 'blind'; id: number; secs: number }
  | { t: 'rattle'; p: V3 }
  | { t: 'knife'; id: number; p: V3 }
  | { t: 'mark'; id: number; p: V3; text: string }
  | { t: 'score'; id: number; what: keyof typeof WORTH; of?: string }
  | { t: 'bang'; p: V3; r: number }
  | { t: 'seen'; team: 0 | 1; ids: number[] }
  | { t: 'step'; id: number; p: V3; k: number }
  | { t: 'say'; id: number; text: string };

export type How = GunId | 'blast' | 'fall' | 'knife' | 'boot' | 'bled';
export type What = 'charge' | 'lance' | 'pop' | 'eye' | 'gas' | 'snag' | 'trap' | 'jam' | 'cover' | 'frag' | 'stun' | 'puck' | 'barb' | 'cam';
/** v: still flying, this fast */
export interface Thing { n: number; what: What; id: number; team: 0 | 1; p: V3; t: number; panel?: Panel; u?: number; vv?: number; q?: V3; v?: V3; beat?: number }
/** what a round or a fist breaks, and how big it is */
const FRAGILE: Partial<Record<What, number>> = { eye: 0.09, cam: 0.12, jam: 0.17, trap: 0.13, puck: 0.09 };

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
  safes: V3[] = [];
  drill: Drill = { on: -1, by: -1, side: 0 };
  /** do those breaking in know which rooms yet? */
  found = false;
  /** the safe the bots breaking in have settled on */
  focus = 0;
  things: Thing[] = [];
  /** how hurt a cell of a wall is before it goes */
  private wear = new Map<string, number>();
  private nextThing = 1;
  private spotT = 0;
  readonly emit: (e: Ev) => void;
  readonly rnd: () => number;
  skill: number;
  readonly mode: Mode;
  /** hold: which wave it is, and how many of them are still to come or still up. scrap: kills to win */
  wave = 0; left = 0; goal = 30;
  /** how long this wave has been coming */
  waveT = 0;
  picks: Pick[] = [];
  private pickT = 6;

  /** this is a guest's copy: it shows what the host says and asks for everything else (online.ts) */
  ask: ((m: Req) => void) | null = null;
  /** the host's time of what a guest is looking at now */
  seenAt = 0;
  /** where everybody was, for the last second: a guest's shot is judged by what they saw when they took it */
  private was: { t: number; p: { x: number; y: number; z: number; h: number; lean: number; yaw: number }[] }[] = [];

  constructor(s: Space, emit: (e: Ev) => void, o: { skill?: number; seed?: number; nav?: Nav; mode?: Mode } = {}) {
    this.s = s;
    this.emit = emit;
    this.skill = o.skill ?? 0.5;
    this.mode = o.mode ?? 'siege';
    let a = (o.seed ?? 1) >>> 0;
    this.rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    this.nav = o.nav ?? new Nav(s, s.b.spawns.map((p) => ({ x: p.x, y: 0, z: p.z })));
  }

  // ------------------------------------------------------------------ who is in it
  add(name: string, team: 0 | 1, bot = false): Actor {
    const a: Actor = {
      id: this.actors.length, name: name || NAMES[this.actors.length % NAMES.length], bot, team, who: 'dace', guns: ['carbine', 'pistol'], held: 0, ammo: [], hp: 0, alive: false,
      b: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: STAND, grounded: true }, yaw: 0, pitch: 0, crouch: false, aim: false, run: false, lean: 0, cool: 0, reload: 0, kick: { up: 0, side: 0 }, tool: 0, gad: 'stun', gads: 0, steel: 0, down: 0, downBy: -1, downs: 0, rope: null, rover: null, away: false, hurtBy: [], job: null, stagger: 0, blind: 0, kills: 0, deaths: 0, points: 0, streak: 0, back: 0, rage: 0, fleet: 0, sight: 0, boss: false, calm: 9,
    };
    this.actors.push(a);
    if (bot) this.minds.set(a.id, new Mind(this, a));
    return a;
  }
  fill(size: number) { this.goal = size * 6; for (const t of [0, 1] as const) while (this.actors.filter((a) => a.team === t).length < (this.mode === 'hold' && t ? 7 : size)) this.add('', t, true); }
  attacks(a: Actor) { return a.team === this.atk; }
  /** on their feet */
  up(a: Actor) { return a.alive && a.down <= 0; }
  gun(a: Actor): Gun { return GUNS[a.guns[a.held]]; }
  eye(a: Actor): V3 {
    const h = a.b.h - 0.14, sx = Math.cos(a.yaw), sz = -Math.sin(a.yaw);
    return { x: a.b.x + sx * a.lean * 0.34, y: a.b.y + h - Math.abs(a.lean) * 0.08, z: a.b.z + sz * a.lean * 0.34 };
  }
  static dir(yaw: number, pitch: number): V3 { const c = Math.cos(pitch); return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c }; }

  // ------------------------------------------------------------------ rounds
  start() { this.newRound(); }

  private newRound() {
    if (this.mode === 'hold' && this.wave > 0) return this.newWave();
    this.round++;
    this.atk = (this.mode === 'hold' ? 1 : this.mode === 'scrap' ? 0 : this.round % 2 === 1 ? 0 : 1) as 0 | 1;
    this.site = this.s.b.sites[Math.floor(this.rnd() * this.s.b.sites.length)];
    this.lay();
    this.focus = this.rnd() < 0.5 ? 0 : 1;
    this.wear.clear();
    this.told.clear();
    for (const t of [0, 1] as const) {
      const side = t === this.atk ? 'in' : 'hold', pool = PEOPLE.filter((p) => p.side === side).map((p) => ({ p, k: this.rnd() })).sort((p, q) => p.k - q.k).map((e) => e.p), used = new Set<string>();
      for (const a of this.actors.filter((q) => q.team === t).sort((p, q) => Number(p.bot) - Number(q.bot))) {
        // (people keep who they picked if it is for this side; the bots take whoever is left)
        if (person(a.who).side !== side || a.bot) a.who = (pool.find((p) => !used.has(p.id)) ?? pool[Math.floor(this.rnd() * pool.length)]).id;
        used.add(a.who);
        this.spawn(a);
      }
    }
    if (this.mode === 'hold') { this.wave = 1; this.muster(); }
    this.to('ready');
  }

  // ------------------------------------------------------------------ wave after wave
  /** the next of them: whoever fell is back, everybody is patched up and has their kit again, and the walls are as they are */
  private newWave() {
    this.wave++;
    this.things = this.things.filter((t) => { if (t.team !== this.atk) return true; this.emit({ t: 'thing', what: 'gone', n: t.n, p: t.p, id: t.id }); return false; });
    if (this.drill.on >= 0) { this.drill = { on: -1, by: -1, side: 0 }; this.emit({ t: 'drill', on: -1, by: -1, side: 0 }); }
    for (const a of this.actors) if (a.team !== this.atk) {
      this.score_(a.id, 'wave');
      if (!a.alive || a.down > 0) this.spawn(a);
      else { a.hp = 100; this.kit(a); this.emit({ t: 'who', id: a.id, name: a.name, bot: a.bot, who: a.who, guns: [...a.guns] }); this.emit({ t: 'hurt', id: a.id, by: a.id, dmg: 0, part: 'chest', from: { x: a.b.x, y: a.b.y, z: a.b.z }, hp: 100 }); if (a.bot) this.minds.get(a.id)?.reset(); }
    }
    this.muster();
    this.to('prep');
  }
  /** how many are coming, and all of them off the field until they do */
  private muster() {
    this.waveT = 0;
    this.left = 4 + Math.round(this.wave * 1.6) + Math.round(this.actors.filter((a) => a.team !== this.atk && !a.bot).length * (1 + this.wave * 0.4));
    for (const a of this.actors) if (a.team === this.atk) { this.off(a); this.emit({ t: 'off', id: a.id }); }
  }
  private readonly lost = new Map<number, { p: V3; t: number }>();
  /** not in it just now, and nowhere to be seen */
  private off(a: Actor) { Object.assign(a, { alive: false, down: 0, rope: null, back: 0, boss: false, job: null }); Object.assign(a.b, { x: -12, y: 0, z: -16, vx: 0, vy: 0, vz: 0 }); }
  /** those of the wave still to come, let in one after another; every third wave ends with somebody very large */
  private reinforce(dt: number) {
    this.waveT += dt;
    // (one who has got themselves lost comes in again somewhere else)
    if (this.waveT > 40) for (const a of this.actors) if (a.team === this.atk && a.alive && a.bot) { const at = this.lost.get(a.id); if (!at || dist(at.p, a.b) > 2.5 || a.calm < 1) this.lost.set(a.id, { p: { x: a.b.x, y: a.b.y, z: a.b.z }, t: this.time }); else if (this.time - at.t > 16) { this.lost.delete(a.id); const h = this.haven(a); a.rope = null; Object.assign(a.b, h, { vx: 0, vy: 0, vz: 0, grounded: true }); this.minds.get(a.id)?.reset(); } }
    if ((this.pickT -= dt) > 0) return;
    this.pickT = Math.max(0.7, 2.4 - this.wave * 0.16);
    const up = this.actors.filter((a) => a.team === this.atk && a.alive).length, a = this.actors.find((q) => q.team === this.atk && !q.alive);
    if (!a || up >= Math.min(7, 2 + this.wave) || this.left <= up) return;
    const pool = PEOPLE.filter((p) => p.side === 'in');
    a.boss = this.wave % 3 === 0 && this.left === up + 1 && !this.actors.some((q) => q.boss && q.alive);
    a.who = a.boss ? 'holt' : pool[Math.floor(this.rnd() * pool.length)].id;
    this.spawn(a);
  }

  // ------------------------------------------------------------------ straight back in
  /** somewhere to come back to: indoors or out, and not where anybody on the other side can see */
  private haven(a: Actor): V3 {
    let best: V3 = { x: a.b.x, y: 0, z: a.b.z }, bs = -1e9;
    const foes = this.actors.filter((q) => q.team !== a.team && q.alive), pals = this.actors.filter((q) => q !== a && q.team === a.team && q.alive), N = this.nav.nodes;
    for (let k = 0; k < 26; k++) {
      const n = N[Math.floor(this.rnd() * N.length)];
      if (n.low || this.blocked(n) || !n.next.length) continue;
      const e = { x: n.x, y: n.y + 1.5, z: n.z }, near = Math.min(20, ...foes.map((q) => dist(q.b, n))), seen = foes.some((q) => dist(q.b, n) < 22 && this.s.sees(this.eye(q), e));
      const s = Math.min(near, 9) - (seen ? 14 : 0) + (roomAt(this.s.b.rooms, n.x, n.y, n.z) ? 5 : 0) - Math.min(12, ...pals.map((q) => dist(q.b, n))) * 0.25 + this.rnd() * 2;
      if (s > bs) { bs = s; best = { x: n.x, y: n.y, z: n.z }; }
    }
    return best;
  }
  /** power-ups turn up about the place, and whoever walks into one has it */
  private treats(dt: number) {
    if ((this.pickT -= dt) <= 0) {
      this.pickT = 7;
      if (this.picks.length < 5) {
        const rooms = this.nav.nodes.filter((n) => !n.low && roomAt(this.s.b.rooms, n.x, n.y, n.z) && !this.blocked(n) && !this.picks.some((q) => dist(q.p, n) < 6)), n = rooms[Math.floor(this.rnd() * rooms.length)], kinds = (Object.keys(BOOSTS) as Boost[]).filter((k) => !this.picks.some((q) => q.kind === k));
        if (n) { const q = { n: this.nextThing++, kind: kinds[Math.floor(this.rnd() * kinds.length)], p: { x: n.x, y: n.y, z: n.z } }; this.picks.push(q); this.emit({ t: 'boost', n: q.n, kind: q.kind, p: q.p, id: -1 }); }
      }
    }
    this.grab();
  }
  private grab() {
    for (const q of [...this.picks]) for (const a of this.actors) {
      if (!a.alive || a.down > 0 || (this.mode === 'hold' && a.team === this.atk) || Math.abs(a.b.y - q.p.y) > 1 || Math.hypot(a.b.x - q.p.x, a.b.z - q.p.z) > 0.85) continue;
      this.picks.splice(this.picks.indexOf(q), 1);
      this.give(a, q.kind);
      this.emit({ t: 'boost', n: q.n, kind: q.kind, p: q.p, id: a.id });
      this.score_(a.id, 'boost');
      break;
    }
  }
  private give(a: Actor, k: Boost) {
    if (k === 'rage' || k === 'fleet' || k === 'sight') a[k] = BOOSTS[k].secs;
    else if (k === 'plate') a.hp = Math.min(200, a.hp + 100);
    else { a.gad = person(a.who).side === 'in' ? 'frag' : 'frag2'; a.gads = 4; }
  }

  /** the building as a round finds it: the safes where they stand, its own cameras up, and nothing of anybody's in it */
  private lay() {
    this.safes = this.mode === 'scrap' ? [] : this.site.spots.map(([x, y, z]) => ({ x, y, z }));
    this.picks = [];
    this.pickT = this.mode === 'scrap' ? 3 : 0;
    this.drill = { on: -1, by: -1, side: 0 };
    this.found = false;
    this.things = [];
    this.sheets = [];
    this.s.extra.length = 0;
    for (const w of this.s.boards) { w.up = 0; w.hp = []; }
    this.safes.forEach((c) => this.s.extra.push({ min: [c.x - 0.33, c.y, c.z - 0.33], max: [c.x + 0.33, c.y + 0.86, c.z + 0.33], surf: 'metal', look: '', n: 0 }));
    const d = (1 - this.atk) as 0 | 1, own = this.actors.find((a) => a.team === d)?.id ?? 0;
    this.s.b.eyes.forEach((e, i) => this.things.push({ n: -1 - i, what: 'cam', id: own, team: d, p: { x: e.x, y: e.y, z: e.z }, t: 0, u: e.yaw }));
  }
  /** what somebody has with them at the start of a round */
  private kit(a: Actor) {
    const p = person(a.who), side = p.side;
    if (GADS[a.gad].side !== side) a.gad = gadsFor(side)[a.bot ? Math.floor(this.rnd() * 3) : 0];
    a.tool = p.count;
    a.gads = GADS[a.gad].count;
    a.steel = side === 'hold' ? (p.id === 'mott' ? 5 : 2) : 0;
    a.rover = side === 'in' && this.mode === 'siege' ? { b: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: 0.17, grounded: true, r: 0.13, tiny: true }, yaw: 0, pitch: 0, on: false, left: 2 } : null;
    a.ammo = a.guns.map((g) => ({ mag: GUNS[g].mag + 1, spare: GUNS[g].spare }));
  }
  private fresh(a: Actor) {
    Object.assign(a, { hp: 100, alive: true, pitch: 0, crouch: false, aim: false, run: false, lean: 0, cool: 0, reload: 0, down: 0, downBy: -1, downs: 0, rope: null, away: false, hurtBy: [], job: null, stagger: 0, blind: 0, held: 0, streak: 0, back: 0, rage: 0, fleet: 0, sight: 0, kick: { up: 0, side: 0 } });
    if (a.boss) a.hp = 300 + this.wave * 45;
    else if (this.mode === 'hold' && a.team === this.atk) a.hp = Math.min(110, 58 + this.wave * 7);
    this.kit(a);
  }

  private spawn(a: Actor) {
    const p = person(a.who), mates = this.actors.filter((q) => q.team === a.team), k = mates.indexOf(a);
    if (a.bot || !p.guns.includes(a.guns[0])) a.guns = [p.guns[a.bot ? Math.floor(this.rnd() * p.guns.length) : 0], 'pistol'];
    let x: number, y = 0, z: number;
    if (this.mode === 'scrap') { const h = this.haven(a); x = h.x; y = h.y; z = h.z; a.yaw = this.rnd() * 6.28; }
    else if (this.attacks(a)) {
      const w = this.s.b.spawns[(this.mode === 'hold' ? Math.floor(this.rnd() * 3) : this.round + (k > 2 ? 1 : 0)) % this.s.b.spawns.length];
      x = w.x + Math.cos(w.yaw) * ((k % 5) - 2) * 1.1;
      z = w.z + Math.sin(w.yaw) * ((k % 5) - 2) * 1.1;
      a.yaw = w.yaw;
    } else {
      const c = this.safes[k % 2], n = this.nav.nodes.filter((q) => !q.low && Math.abs(q.y - c.y) < 0.3 && Math.hypot(q.x - c.x, q.z - c.z) < 3.4 && Math.hypot(q.x - c.x, q.z - c.z) > 0.8 && this.inSite(q)), s = n[Math.floor(this.rnd() * n.length)] ?? this.nav.nearest(c)!;
      x = s.x; y = s.y; z = s.z;
      // (looking down the longest way there is, not into a shelf)
      let far = 0;
      const turn0 = this.rnd() * 6.28;
      for (let q = 0; q < 12; q++) { const w = turn0 + q * 0.524, t = this.s.ray({ x, y: y + 1.5, z }, Match.dir(w, 0), 9)?.t ?? 9; if (t > far + 0.4) { far = t; a.yaw = w; } }
    }
    this.fresh(a);
    Object.assign(a.b, { x, y, z, vx: 0, vy: 0, vz: 0, h: STAND, grounded: true });
    this.minds.get(a.id)?.reset();
    this.emit({ t: 'spawn', id: a.id, x, y, z, yaw: a.yaw, who: a.who, guns: [...a.guns], boss: a.boss, hp: a.hp });
  }

  private to(phase: Phase, won?: 0 | 1, why?: string) {
    this.phase = phase;
    this.clock = phase === 'over' ? 0 : this.mode === 'scrap' && phase === 'live' ? 300 : this.mode === 'hold' && phase === 'prep' ? (this.wave > 1 ? 20 : 30) : this.mode === 'hold' && phase === 'after' ? 4 : TIME[phase as keyof typeof TIME];
    this.emit({ t: 'phase', phase, secs: this.clock, round: this.round, score: [...this.score], atk: this.atk, site: this.site.name, won, why, wave: this.wave });
  }
  /** go on now: nobody is waiting for anything */
  skip() { if ((this.phase === 'ready' || (this.phase === 'prep' && this.mode === 'hold')) && this.clock > 0.6) this.clock = 0.6; }
  /** the most people who can be in it: in a hold they are all on the one side */
  get room() { return this.mode === 'hold' ? this.actors.filter((a) => a.team === 0).length : this.actors.length; }
  score_(id: number, what: keyof typeof WORTH, of?: string) {
    const a = this.actors[id];
    if (!a || this.ask) return;
    a.points += WORTH[what];
    this.emit({ t: 'score', id, what, of });
  }
  private win(team: 0 | 1, why: string) {
    if (this.phase !== 'live' && this.phase !== 'prep') return;
    if (this.mode === 'scrap') return this.to('over', team, why);
    if (this.mode === 'hold') return team === this.atk || this.wave >= WAVES ? this.to('over', team, team === this.atk ? why : 'All ten waves held') : this.to('after', team, `Wave ${this.wave} held`);
    this.score[team]++;
    this.to(this.score[team] >= WIN ? 'over' : 'after', team, why);
  }

  inSite(p: V3) { const r = roomAt(this.s.b.rooms, p.x, p.y, p.z); return !!r && this.site.rooms.includes(r.name); }
  /** how long the going in has been on. (a wave does not stand about) */
  spent() { return TIME.live - this.clock + (this.mode === 'hold' ? 70 : 0); }
  active(a: Actor) { return this.up(a) && (this.phase === 'live' || (this.phase === 'prep' && !this.attacks(a))); }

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
    me.blind = Math.max(0, me.blind - dt);
    for (const a of this.actors) { if (!a.alive) a.back -= dt; for (const k of ['rage', 'fleet', 'sight'] as const) if (a[k] > 0) a[k] = Math.max(0, a[k] - dt); }
    for (const a of this.actors) if (a.down > 0) a.down = Math.max(0.01, a.down - dt);
    for (const t of this.things) { t.t += dt; if (t.v) this.fly(t, dt); }
    if (me.rover?.on) this.roll(me, 0, 0, dt);
  }

  /** the host has said something happened: make it so here */
  apply(e: Ev) {
    const A = this.actors;
    switch (e.t) {
      case 'phase':
        Object.assign(this, { phase: e.phase, clock: e.secs, round: e.round, score: [...e.score], atk: e.atk, wave: e.wave ?? 0 });
        this.site = this.s.b.sites.find((q) => q.name === e.site) ?? this.s.b.sites[0];
        // (or they have come in half way through: the safes stand where they stand)
        if (e.phase === 'ready' || !this.things.length) this.lay();
        if (e.phase === 'live') this.found = true;
        break;
      case 'spawn': {
        const a = A[e.id];
        Object.assign(a, { who: e.who, guns: e.guns, yaw: e.yaw, boss: !!e.boss });
        this.fresh(a);
        a.hp = e.hp ?? 100;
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
        if (e.what === 'gone') { this.things = this.things.filter((q) => q.n !== e.n); this.lift(e.n); }
        else { const t: Thing = { n: e.n, what: e.what, id: e.id, team: A[e.id].team, p: { ...e.p }, q: e.q, v: e.v && { ...e.v }, u: e.u, t: 0, panel: e.panel === undefined ? undefined : this.s.b.panels.all[e.panel] }; this.things.push(t); this.stand(t); }
        break;
      case 'drill': this.drill = { on: e.on, by: e.by, side: e.side }; if (e.on >= 0) { this.clock = DRILL; this.found = true; } break;
      case 'found': this.found = true; break;
      case 'boost': if (e.id < 0) this.picks.push({ n: e.n, kind: e.kind, p: e.p }); else { this.picks = this.picks.filter((q) => q.n !== e.n); this.give(A[e.id], e.kind); } break;
      case 'off': this.off(A[e.id]); break;
      case 'tally': this.score = [...e.score]; this.left = e.left; break;
      case 'rover': { const v = A[e.id].rover; if (!v) break; v.on = e.on; v.left = e.left; if (e.on) { Object.assign(v.b, e.p, { vx: 0, vy: 0, vz: 0 }); v.yaw = e.yaw; } break; }
      case 'blind': A[e.id].blind = Math.max(A[e.id].blind, e.secs); break;
      case 'score': A[e.id].points += WORTH[e.what]; break;
      case 'down': { const f = A[e.id]; Object.assign(f, { hp: 0, down: BLEED, downBy: e.by, job: null, rope: null, aim: false, reload: 0 }); f.downs++; break; }
      case 'up': { const f = A[e.id]; f.down = 0; f.hp = e.hp; break; }
      case 'hurt': A[e.id].hp = e.hp; if (e.dmg > 0) A[e.id].stagger = Math.max(A[e.id].stagger, 0.12); break;
      case 'die': { const f = A[e.id], by = A[e.by]; f.hp = 0; f.alive = false; f.down = 0; f.rope = null; f.job = null; f.deaths++; f.streak = 0; f.back = BACK; if (by && by !== f) { by.kills++; by.streak++; this.scavenge(by); } break; }
    }
  }

  // ------------------------------------------------------------------ the host's side of a guest
  /** a person sits down where a bot was (or stood: whoever it is stays where they are) */
  seat(name: string, team: 0 | 1 | -1 = -1): Actor | null {
    if (this.mode === 'hold') team = 0;
    const free = this.actors.filter((a) => a.bot && (team < 0 || a.team === team)).sort((p, q) => Number(q.alive) - Number(p.alive) || p.down - q.down);
    const a = free[0];
    if (!a) return null;
    this.minds.delete(a.id);
    a.bot = false;
    a.job = null;
    a.rope = null;
    if (a.rover) a.rover.b.vx = a.rover.b.vz = 0;
    a.name = name;
    this.emit({ t: 'who', id: a.id, name, bot: false, who: a.who, guns: [...a.guns] });
    return a;
  }
  /** and a bot takes over from them when they go */
  unseat(a: Actor) {
    a.bot = true;
    a.job = null;
    a.rope = null;
    a.away = false;
    a.name = NAMES[a.id % NAMES.length];
    const m = new Mind(this, a);
    m.reset();
    this.minds.set(a.id, m);
    this.emit({ t: 'who', id: a.id, name: a.name, bot: true, who: a.who, guns: [...a.guns] });
  }
  rename(a: Actor, name: string) { a.name = name; this.emit({ t: 'who', id: a.id, name, bot: a.bot, who: a.who, guns: [...a.guns] }); }
  pick(a: Actor, who: string, guns: [GunId, GunId], gad?: Gad) {
    const p = person(who);
    if ((this.phase !== 'ready' && !(this.mode === 'scrap' && !a.alive)) || p.side !== (this.attacks(a) ? 'in' : 'hold')) return;
    a.who = p.id;
    a.guns = [p.guns.includes(guns[0]) ? guns[0] : p.guns[0], 'pistol'];
    if (gad && GADS[gad]?.side === p.side) a.gad = gad;
    this.kit(a);
    this.emit({ t: 'who', id: a.id, name: a.name, bot: a.bot, who: a.who, guns: [...a.guns] });
  }
  /** what somebody has chosen to go in with, on their own machine */
  outfit(a: Actor, who: string, gun: GunId, gad: Gad) {
    const p = person(who);
    a.who = who;
    a.guns = [p.guns.includes(gun) ? gun : p.guns[0], 'pistol'];
    if (GADS[gad].side === p.side) a.gad = gad;
    this.kit(a);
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
    const j = m.what === 'tool' ? this.toolUse(a) : m.what === 'gad' ? this.gadUse(a) : this.uses(a);
    if (j?.what === m.what) j.go();
  }
  /** a guest says where they are */
  moved(a: Actor, x: number, y: number, z: number, vx: number, vz: number) {
    const d = Math.hypot(x - a.b.x, z - a.b.z), v = Math.hypot(vx, vz);
    Object.assign(a.b, { x, y, z, vx, vz, vy: 0, grounded: true });
    if (a.down > 0 || a.rope) return;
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
    this.round = this.wave = 0;
    for (const a of this.actors) a.kills = a.deaths = a.points = 0;
    this.newRound();
  }

  update(dt: number) {
    this.was.push({ t: this.time, p: this.actors.map((a) => ({ x: a.b.x, y: a.b.y, z: a.b.z, h: a.b.h, lean: a.lean, yaw: a.yaw })) });
    while (this.was.length > 90) this.was.shift();
    this.time += dt;
    this.clock -= dt;
    this.nav.work(5);
    if (this.clock <= 0) {
      if (this.phase === 'ready') this.to(this.mode === 'scrap' ? 'live' : 'prep');
      else if (this.phase === 'prep') this.to('live');
      else if (this.phase === 'live' && this.mode === 'scrap') this.win(this.score[0] >= this.score[1] ? 0 : 1, this.score[0] === this.score[1] ? 'All square, and you had the last word' : 'Time');
      else if (this.phase === 'live' && this.drill.on >= 0) this.win(this.atk, 'The drill is through');
      // (hands on a safe as the clock runs out: it waits for them)
      else if (this.phase === 'live' && this.mode === 'hold') this.clock = 60; // (a wave is over when there is nobody left in it)
      else if (this.phase === 'live' && !this.actors.some((a) => a.job?.what.startsWith('set'))) this.win((1 - this.atk) as 0 | 1, 'Out of time');
      else if (this.phase === 'after') this.newRound();
    }
    if (this.phase === 'live') { if (this.mode === 'scrap') this.treats(dt); else if (this.mode === 'hold') { this.reinforce(dt); this.grab(); } }
    for (const a of this.actors) {
      if (!a.alive) { if (this.mode === 'scrap' && this.phase === 'live' && (a.back -= dt) <= 0) this.spawn(a); continue; }
      for (const k of ['rage', 'fleet', 'sight'] as const) if (a[k] > 0) a[k] = Math.max(0, a[k] - dt);
      // (straight back in, or wave after wave: five seconds out of it and they start to mend)
      a.calm += dt;
      if (this.mode !== 'siege' && a.calm > 5 && a.down <= 0 && a.hp < 100 && !(this.mode === 'hold' && a.team === this.atk)) a.hp = Math.min(100, a.hp + dt * 24);
      a.cool = Math.max(0, a.cool - dt);
      a.stagger = Math.max(0, a.stagger - dt);
      a.blind = Math.max(0, a.blind - dt);
      const settle = Math.exp(-dt * 7);
      a.kick.up *= settle;
      a.kick.side *= settle;
      if (a.down > 0) {
        // (a hand on them, or their own hand on it, and it runs slower)
        const held = a.job?.what === 'press' || a.job?.what === 'busy' || this.actors.some((q) => q.job?.what === 'raise' + a.id);
        a.down -= dt * (held ? 0.25 : 1);
        if (a.down <= 0) { this.die(a, this.actors[a.downBy] ?? null, 'bled', 'chest', { x: 0, y: -1, z: 0 }, false); continue; }
        if (!a.bot) { if (a.job && a.job.what !== 'press') a.job = null; continue; }
      }
      if (a.reload > 0 && (a.reload -= dt) <= 0) this.loaded(a);
      if (a.bot && (this.phase === 'live' || this.phase === 'prep')) this.minds.get(a.id)?.update(dt);
      else if (a.bot) { a.b.vx = a.b.vz = 0; }
      if (a.job && !this.jobOk(a)) a.job = null;
    }
    // (one going off can take others with it)
    for (const t of [...this.things]) if (this.things.includes(t)) this.thing(t, dt);
    if (this.phase === 'live') {
    }
    if (this.phase === 'live' || this.phase === 'prep') this.senses(dt);
  }

  /** what cameras and Orla's ear tell a side */
  private senses(dt: number) {
    if ((this.spotT -= dt) > 0) return;
    this.spotT = 0.5;
    const seen: [Set<number>, Set<number>] = [new Set(), new Set()], prep = this.phase === 'prep';
    for (const e of this.things) if (e.what === 'eye' && !e.v) for (const f of this.actors) if (f.alive && f.team !== e.team && dist(f.b, e.p) < 14 && this.s.sees(e.p, { x: f.b.x, y: f.b.y + Math.min(1, f.b.h * 0.8), z: f.b.z })) seen[e.team].add(f.id);
    for (const a of this.actors) {
      const v = a.rover;
      // what a rover has in front of it, and the safes if it finds them; a jammer puts an end to it
      if (v?.on) {
        const o = { x: v.b.x, y: v.b.y + 0.14, z: v.b.z }, d = Match.dir(v.yaw, 0);
        if (this.things.some((t) => t.what === 'jam' && t.team !== a.team && dist(t.p, v.b) < 3.6)) { this.crush(a, null); continue; }
        const front = (p: V3, r: number) => { const x = p.x - o.x, z = p.z - o.z, l = Math.hypot(x, z); return l < r && (x * d.x + z * d.z) / (l || 1) > 0.6 && this.s.sees(o, p); };
        for (const f of this.actors) if (f.alive && f.team !== a.team && front({ x: f.b.x, y: f.b.y + 0.9, z: f.b.z }, 11)) { seen[a.team].add(f.id); if (!a.bot && !this.told.has(f.id * 100 + a.id)) { this.told.add(f.id * 100 + a.id); this.score_(a.id, 'spot'); } }
        if (!this.found && this.safes.some((c) => { const x = c.x - o.x, y = c.y + 0.5 - o.y, z = c.z - o.z, l = Math.hypot(x, y, z); if (l > 9 || (x * d.x + z * d.z) / l < 0.6) return false; const h = this.s.ray(o, { x: x / l, y: y / l, z: z / l }, l); return !h || (h.what === 'box' && h.box.n === 0); })) this.find(a);
      }
      if (prep || !this.up(a)) continue;
      // (the last few of a wave have nowhere left to hide)
      if (this.mode === 'hold' && a.team !== this.atk && this.left <= 3) for (const f of this.actors) if (f.team === this.atk && this.up(f)) seen[a.team].add(f.id);
      if (a.sight > 0) for (const f of this.actors) if (this.up(f) && f.team !== a.team && dist(f.b, a.b) < 30) seen[a.team].add(f.id);
      const k = person(a.who).tool;
      if (k === 'listen' && Math.hypot(a.b.vx, a.b.vz) < 0.5) for (const f of this.actors) if (this.up(f) && f.team !== a.team && dist(f.b, a.b) < 9 && Math.hypot(f.b.vx, f.b.vz) > (f.crouch ? 9 : 1.6)) seen[a.team].add(f.id);
      if (k === 'pulse' && (a.bot ? !this.minds.get(a.id)?.busy && Math.hypot(a.b.vx, a.b.vz) < 0.3 : a.job && ['tool', 'busy'].includes(a.job.what))) {
        const d = Match.dir(a.yaw, 0);
        for (const f of this.actors) if (f.alive && f.team !== a.team) { const x = f.b.x - a.b.x, z = f.b.z - a.b.z, l = Math.hypot(x, z); if (l < 12 && Math.abs(f.b.y - a.b.y) < 5 && (x * d.x + z * d.z) / (l || 1) > 0.5) seen[a.team].add(f.id); }
      }
      if (!this.found && this.mode === 'siege' && this.attacks(a) && this.inSite(a.b)) this.find(a);
    }
    for (const t of [0, 1] as const) if (seen[t].size) {
      this.emit({ t: 'seen', team: t, ids: [...seen[t]] });
      for (const m of this.minds.values()) if (m.a.team === t) for (const id of seen[t]) m.told(this.actors[id].b);
    }
  }
  /** who has already been paid for seeing whom */
  private readonly told = new Set<number>();
  private find(a: Actor) { this.found = true; this.emit({ t: 'found', by: a.id }); this.score_(a.id, 'found'); }

  // ------------------------------------------------------------------ rovers
  /** put it down in front of them: false if there is none left, or nowhere to put it */
  launch(a: Actor): boolean {
    const v = a.rover;
    if (!v || !a.alive) return false;
    if (v.on) return true;
    if (!v.left || a.down > 0 || a.rope || (this.phase !== 'prep' && this.phase !== 'live')) return false;
    if (this.ask) { this.ask({ t: 'launch' }); return true; }
    const d = Match.dir(a.yaw, 0);
    let at = { x: a.b.x + d.x * 0.6, y: a.b.y, z: a.b.z + d.z * 0.6 };
    if (!this.s.fits(at.x, at.y + 0.02, at.z, v.b.h, 0.13, true)) at = { x: a.b.x, y: a.b.y, z: a.b.z };
    Object.assign(v.b, at, { vx: 0, vy: 0, vz: 0, grounded: true });
    v.yaw = a.yaw; v.pitch = 0; v.on = true; v.left--;
    this.emit({ t: 'rover', id: a.id, on: true, left: v.left, p: at, yaw: v.yaw });
    return true;
  }
  /** a moment of driving: f forward, s to the side, by whoever has the stick */
  roll(a: Actor, f: number, s: number, dt: number, jump = false) {
    const v = a.rover;
    if (!v?.on) return;
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), l = Math.max(1, Math.hypot(f, s)), k = 1 - Math.exp(-dt * 7);
    v.b.vx += (((-sin * f + cos * s) / l) * 3.7 - v.b.vx) * k;
    v.b.vz += (((-cos * f - sin * s) / l) * 3.7 - v.b.vz) * k;
    if (jump && v.b.grounded) v.b.vy = 4.2;
    this.s.move(v.b, dt);
    v.b.x = Math.max(-13, Math.min(this.s.b.W + 13, v.b.x));
    v.b.z = Math.max(-16.5, Math.min(this.s.b.D + 11.4, v.b.z));
  }
  crush(a: Actor, by: Actor | null) {
    const v = a.rover;
    if (!v?.on || this.ask) return;
    v.on = false;
    this.emit({ t: 'rover', id: a.id, on: false, left: v.left, p: { x: v.b.x, y: v.b.y, z: v.b.z }, yaw: v.yaw, broke: true });
    if (by) this.score_(by.id, 'gadget');
  }
  /** a pointed finger: this, here */
  mark(a: Actor, p: V3, text: string) { if (this.ask) this.ask({ t: 'mark', p, text }); else this.emit({ t: 'mark', id: a.id, p, text }); }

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
    if (!this.active(a) || a.cool > 0 || a.away || a.job) return false;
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
    const spread = (a.aim ? g.aim : g.hip * (a.crouch ? 0.8 : 1)) * (1 + move * (a.aim ? 4 : 0.8)) + (a.b.grounded || a.rope ? 0 : 0.05);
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
      // something of theirs that a round breaks, before that
      let gad: Thing | null = null, gt = hit ? hit.t : far, rov: Actor | null = null;
      const near = (p: V3, r: number) => { const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, b = x * d.x + y * d.y + z * d.z; return b > t0 && b < gt + r && x * x + y * y + z * z - b * b < r * r ? b : 0; };
      for (const q of this.things) { const r = FRAGILE[q.what]; if (!r || q.team === a.team || done.has(-q.n - 1000)) continue; const b = near(q.p, r); if (b) { gt = Math.min(gt, b); gad = q; rov = null; } }
      for (const f of this.actors) if (f.team !== a.team && f.rover?.on && !done.has(5000 + f.id)) { const b = near({ x: f.rover.b.x, y: f.rover.b.y + 0.08, z: f.rover.b.z }, 0.17); if (b) { gt = Math.min(gt, b); rov = f; gad = null; } }
      if (gad || rov) {
        const p = { x: o.x + d.x * gt, y: o.y + d.y * gt, z: o.z + d.z * gt };
        if (gad) { done.add(-gad.n - 1000); this.smash(gad, a); } else { done.add(5000 + rov!.id); this.crush(rov!, a); }
        holes.push({ p, n: { x: -d.x, y: -d.y, z: -d.z }, surf: 'gear' });
        t0 = Math.max(t0, gt - 0.01);
        if (--pierce < 0) return;
        continue;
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
    const G = f.boss ? 1.35 : 1, e = this.eye(f), k = (f.b.h / STAND) * G;
    if (f.boss) e.y = f.b.y + (e.y - f.b.y) * G;
    const ball = (c: V3, r: number) => {
      r *= G;
      const x = o.x - c.x, y = o.y - c.y, z = o.z - c.z, b = x * d.x + y * d.y + z * d.z, q = b * b - (x * x + y * y + z * z - r * r);
      if (q < 0) return null;
      const t = -b - Math.sqrt(q);
      return t > t0 && t < t1 ? t : null;
    };
    let best: { t: number; part: Part } | null = null;
    const put = (t: number | null, part: Part) => { if (t !== null && (!best || t < best.t)) best = { t, part }; };
    if (f.down > 0) {
      // flat out, the feet behind them
      const bx = Math.sin(f.yaw), bz = Math.cos(f.yaw);
      put(ball({ x: f.b.x - bx * 0.1, y: f.b.y + 0.3, z: f.b.z - bz * 0.1 }, 0.14), 'head');
      for (let q = 0; q < 5; q++) put(ball({ x: f.b.x + bx * (0.25 + q * 0.28), y: f.b.y + 0.17, z: f.b.z + bz * (0.25 + q * 0.28) }, q < 2 ? 0.2 : 0.14), q < 2 ? 'chest' : 'limb');
      return best;
    }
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

  hurt(f: Actor, by: Actor | null, dmg: number, part: Part, d: V3, gun: How, through = false) {
    if (this.ask) { if (gun === 'fall') this.ask({ t: 'fell', dmg }); return; }
    if (!f.alive || this.phase === 'after' || this.phase === 'over' || (this.phase !== 'live' && gun !== 'fall') || this.phase === 'ready') return;
    // (a bot does less than a person would: a fight among them lasts, and whoever is playing turns it)
    const kind = !by?.bot ? 1 : f.bot ? 0.46 : 0.5 + 0.4 * this.skill;
    const n = Math.round(dmg * kind * (by && by.rage > 0 ? 2 : 1) * (this.mode === 'scrap' && by?.bot ? 1.25 : 1) * (this.mode === 'hold' && by?.team === this.atk ? 0.32 + this.wave * 0.05 : 1) * (part === 'head' ? 1 : person(f.who).soak));
    if (n <= 0) return;
    if (by && by !== f && !f.hurtBy.includes(by.id)) f.hurtBy.push(by.id);
    if (f.down > 0) {
      f.down -= n * 0.28;
      if (f.down <= 0) this.die(f, by, gun, part, d, through);
      else this.emit({ t: 'hurt', id: f.id, by: by?.id ?? -1, dmg: n, part, from: by ? this.eye(by) : { x: f.b.x - d.x, y: f.b.y, z: f.b.z - d.z }, hp: 0 });
      return;
    }
    f.hp -= n;
    f.calm = 0;
    if (f.hp > 0) {
      f.stagger = Math.max(f.stagger, 0.12);
      this.emit({ t: 'hurt', id: f.id, by: by?.id ?? -1, dmg: n, part, from: by ? this.eye(by) : { x: f.b.x - d.x, y: f.b.y, z: f.b.z - d.z }, hp: f.hp });
      if (by) this.minds.get(f.id)?.hit(by);
      return;
    }
    // a round to the head that finishes it finishes it, and so does going down for the third time. Anything else puts them on the floor
    if ((part === 'head' && by) || this.mode === 'scrap' || (this.mode === 'hold' && f.team === this.atk) || f.downs >= 2 || (gun === 'blast' && f.hp < -60)) return this.die(f, by, gun, part, d, through);
    Object.assign(f, { hp: 0, down: BLEED, downBy: by?.id ?? -1, job: null, rope: null, aim: false, reload: 0, away: false });
    f.downs++;
    this.emit({ t: 'down', id: f.id, by: by?.id ?? -1, gun, part });
    if (by && by !== f) this.score_(by.id, 'down', f.name);
    this.count();
  }
  private die(f: Actor, by: Actor | null, gun: How, part: Part, d: V3, through: boolean) {
    // (whoever put them on the floor is who did it, unless it was somebody else who finished it)
    const was = f.down !== 0 || gun === 'bled', first = this.actors[f.downBy];
    Object.assign(f, { hp: 0, alive: false, down: 0, job: null, rope: null, away: false });
    f.deaths++;
    if (this.mode === 'hold' && f.team === this.atk) {
      this.left--;
      if ((f.boss || this.rnd() < 0.17) && this.picks.length < 6 && f.b.y > -5) { const K = Object.keys(BOOSTS) as Boost[], q = { n: this.nextThing++, kind: K[Math.floor(this.rnd() * K.length)], p: { x: f.b.x, y: f.b.y, z: f.b.z } }; this.picks.push(q); this.emit({ t: 'boost', n: q.n, kind: q.kind, p: q.p, id: -1 }); }
    }
    if (by && by !== f) {
      by.kills++;
      by.streak++;
      this.scavenge(by);
      this.score_(by.id, 'kill', f.name);
      if (this.mode !== 'siege' && [3, 5, 8, 12].includes(by.streak)) this.reward(by);
      if (part === 'head' && !was) this.score_(by.id, 'head');
      if (through) this.score_(by.id, 'wall');
    }
    for (const i of f.hurtBy) if (i !== by?.id && this.actors[i].team !== f.team) this.score_(i, 'assist', f.name);
    void first;
    f.back = BACK + (f.bot ? this.rnd() * 1.5 : 0);
    this.emit({ t: 'die', id: f.id, by: by?.id ?? -1, gun, part, dir: d, through });
    this.count();
  }
  /** half a magazine off whoever they stopped */
  private scavenge(a: Actor) { const g = a.ammo[0], q = GUNS[a.guns[0]]; if (this.mode !== 'siege' && g) g.spare = Math.min(q.spare, g.spare + Math.ceil(q.mag / 2)); }
  /** on a run: three without going down shows the others, five hits twice as hard, eight does both and mends them */
  private reward(a: Actor) {
    const n = a.streak;
    this.emit({ t: 'streak', id: a.id, n });
    this.score_(a.id, 'streak');
    for (const k of n === 3 ? (['sight'] as const) : n === 5 ? (['rage'] as const) : (['sight', 'rage', 'fleet', 'plate'] as const)) { this.give(a, k); this.emit({ t: 'boost', n: -1, kind: k, p: { x: a.b.x, y: a.b.y, z: a.b.z }, id: a.id }); }
  }
  /** back on their feet */
  raise(f: Actor, by: Actor) {
    f.down = 0;
    f.hp = 45;
    f.job = null; // (their hand comes off the wound: left there, a bot stood holding it for the rest of the round)
    f.calm = 0;
    f.hurtBy = [];
    this.emit({ t: 'up', id: f.id, by: by.id, hp: f.hp });
    this.score_(by.id, 'raise', f.name);
  }

  /** a side with nobody left standing has lost, but a drill that is running still has to be stopped */
  private count() {
    if (this.phase !== 'live') return;
    if (this.mode === 'scrap') {
      this.score = [0, 1].map((t) => this.actors.filter((a) => a.team !== t).reduce((n, a) => n + a.deaths, 0)) as [number, number];
      this.emit({ t: 'tally', score: [...this.score], left: 0 });
      const w = this.score.findIndex((n) => n >= this.goal);
      if (w >= 0) this.win(w as 0 | 1, `First to ${this.goal}`);
      return;
    }
    if (this.mode === 'hold') {
      this.emit({ t: 'tally', score: [...this.score], left: this.left });
      if (this.left <= 0) return this.win((1 - this.atk) as 0 | 1, '');
      if (!this.actors.some((a) => a.team !== this.atk && this.up(a))) this.win(this.atk, `You held out until wave ${this.wave}`);
      return;
    }
    const left = (t: 0 | 1) => this.actors.some((a) => a.team === t && this.up(a)), hold = (1 - this.atk) as 0 | 1;
    if (!left(hold)) this.win(this.atk, 'Nobody left inside');
    else if (!left(this.atk) && this.drill.on < 0) this.win(hold, 'Nobody left to break in');
  }

  /** somebody has put a round or a fist through it */
  smash(t: Thing, by: Actor | null) {
    if (this.ask) return;
    const k = this.things.indexOf(t);
    if (k < 0) return;
    this.things.splice(k, 1);
    this.lift(t.n);
    this.emit({ t: 'thing', what: 'gone', n: t.n, p: t.p, id: t.id, broke: true });
    if (by && by.team !== t.team) this.score_(by.id, 'gadget');
  }

  /** the butt of the gun: hard on people, boards, gadgets and plaster */
  knife(a: Actor) {
    if (!this.active(a) || a.cool > 0 || a.job || a.away) return false;
    a.cool = 0.75;
    a.reload = 0;
    if (this.ask) { this.ask({ t: 'knife', yaw: a.yaw, pitch: a.pitch }); return true; }
    if (this.boot(a)) return true;
    const e = this.eye(a), d = Match.dir(a.yaw, a.pitch), h = this.s.ray(e, d, 1.45), far = h?.t ?? 1.45;
    const p = { x: e.x + d.x * far, y: e.y + d.y * far, z: e.z + d.z * far };
    this.emit({ t: 'knife', id: a.id, p });
    this.noise(a.b, 10, a.id);
    for (const f of this.actors) {
      if (!f.alive || f.team === a.team) continue;
      const x = f.b.x - a.b.x, z = f.b.z - a.b.z, l = Math.hypot(x, z);
      if (l < 1.45 && Math.abs(f.b.y - a.b.y) < 1 && (x * d.x + z * d.z) / (l || 1) > 0.6 && this.s.sees(e, { x: f.b.x, y: f.b.y + f.b.h * 0.7, z: f.b.z })) { this.hurt(f, a, 65, 'chest', d, 'knife'); return true; }
      const v = f.rover;
      if (v?.on && Math.hypot(v.b.x - a.b.x, v.b.z - a.b.z) < 1.3 && Math.abs(v.b.y - a.b.y) < 1) { this.crush(f, a); return true; }
    }
    for (const t of this.things) if ((FRAGILE[t.what] || t.what === 'snag') && t.team !== a.team && dist(t.p, p) < 0.8) { this.smash(t, a); return true; }
    if (h?.what === 'plank') for (let k = h.plank - 1; k <= h.plank + 1; k++) { if (k >= 0 && h.boards.up >> k & 1) this.chip(h.boards, k, 1, a.id); }
    else if (h?.what === 'panel' && h.hit.panel.kind !== 'hard' && !(h.hit.panel.steel && this.sheeted(h.hit.panel, h.hit.u))) this.blow(h.hit.panel, h.hit.u, h.hit.v, 0.17, ALL);
    return true;
  }

  /** the same at a run is a boot: through boards, through a wall, and into whoever is on the other side */
  private boot(a: Actor): boolean {
    if (!a.b.grounded || a.crouch || Math.hypot(a.b.vx, a.b.vz) < 3.4) return false;
    const d = Match.dir(a.yaw, 0), o = { x: a.b.x, y: a.b.y + 0.85, z: a.b.z }, h = this.s.ray(o, d, 1.9);
    a.cool = 0.95;
    const p = { x: o.x + d.x * (h?.t ?? 1.6), y: o.y, z: o.z + d.z * (h?.t ?? 1.6) };
    this.emit({ t: 'kick', id: a.id, p });
    this.noise(a.b, 26, a.id);
    let hit = false;
    if (h?.what === 'plank') { h.boards.up = 0; this.emit({ t: 'boards', i: h.boards.o.id, up: 0, by: a.id }); hit = true; }
    else if (h?.what === 'panel' && h.hit.panel.kind === 'soft' && !(h.hit.panel.steel && this.sheeted(h.hit.panel, h.hit.u))) { const w = h.hit.panel; this.blow(w, h.hit.u, w.v0 + 0.95, 0.72, ALL); hit = true; }
    for (const f of this.actors) {
      if (!f.alive || f.team === a.team) continue;
      const x = f.b.x - a.b.x, z = f.b.z - a.b.z, l = Math.hypot(x, z);
      if (l > 2.3 || Math.abs(f.b.y - a.b.y) > 1 || (x * d.x + z * d.z) / (l || 1) < 0.55) continue;
      if (!hit && !this.s.sees(o, { x: f.b.x, y: f.b.y + 0.9, z: f.b.z })) continue;
      this.hurt(f, a, 95, 'chest', { x: d.x, y: 0.35, z: d.z }, 'boot', hit);
      f.stagger = Math.max(f.stagger, 1.1);
      if (!f.boss) { f.b.vx = d.x * 5; f.b.vz = d.z * 5; }
    }
    if (hit) this.score_(a.id, 'kick');
    return true;
  }

  reload(a: Actor) {
    const g = this.gun(a), m = a.ammo[a.held];
    if (a.reload > 0 || a.away || !m.spare || m.mag > g.mag || (a.guns[a.held] === 'shotgun' && m.mag >= g.mag)) return;
    a.reload = m.mag ? g.reload : g.empty;
    a.aim = false;
  }
  private loaded(a: Actor) {
    const g = this.gun(a), m = a.ammo[a.held], shells = a.guns[a.held] === 'shotgun';
    const n = Math.min(m.spare, shells ? 1 : g.mag + (m.mag ? 1 : 0) - m.mag);
    m.mag += n;
    // (a siege is over before a bot runs dry; a wave or a scrap is not)
    if (!a.bot || this.mode === 'siege') m.spare -= n;
    a.reload = 0;
    if (shells && m.mag < g.mag && m.spare) a.reload = g.reload;
  }

  // ------------------------------------------------------------------ walls
  private sheeted(w: Panel, u: number) { return this.sheets.some((q) => q.panel === w.id && Math.abs(q.u - u) < 0.62); }
  sheets: { panel: number; u: number }[] = [];
  private strip(w: Panel, u: number, r: number) { for (let k = this.sheets.length - 1; k >= 0; k--) { const q = this.sheets[k]; if (q.panel === w.id && Math.abs(q.u - u) < r) { this.sheets.splice(k, 1); this.emit({ t: 'sheet', panel: w.id, side: 1, u: q.u, v: -1 }); } } }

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
    if (r > 0.2) this.nav.mend(p, r, true);
  }

  chip(w: Boards, k: number, n: number, by: number) {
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
      if (Math.abs(q.w) < r * 0.8 && !(w.steel && this.sheeted(w, q.u))) this.blow(w, q.u, q.v, Math.sqrt(Math.max(0, r * r * 0.6 - q.w * q.w)), Math.abs(q.w) < r * 0.45 ? ALL : q.w > 0 ? HIGH : LOW);
    }
    for (const w of this.s.boards) if (w.up) {
      const o = w.o, c = { x: o.ax === 0 ? o.c : (o.u0 + o.u1) / 2, y: (o.v0 + o.v1) / 2, z: o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c };
      if (dist(c, p) < r + 0.8) { w.up = 0; this.emit({ t: 'boards', i: o.id, up: 0, by: by?.id ?? -1 }); }
    }
    for (const t of [...this.things]) if ((FRAGILE[t.what] || ['barb', 'snag', 'cover'].includes(t.what)) && dist(t.p, p) < r * 2.4 && t.t > 0.05) this.smash(t, by);
    for (const f of this.actors) if (f.rover?.on && dist(f.rover.b, p) < r * 3) this.crush(f, by && by.team !== f.team ? by : null);
    for (const f of this.actors) {
      if (!f.alive) continue;
      const c = { x: f.b.x, y: f.b.y + Math.min(1, f.b.h * 0.6), z: f.b.z }, d = dist(c, p), reach = r * 3.4;
      if (d > reach || !this.s.sees({ x: p.x, y: p.y + 0.05, z: p.z }, c)) continue;
      f.stagger = Math.max(f.stagger, 1.2 * (1 - d / reach));
      if (!by || f.team !== by.team || f === by) this.hurt(f, by, dmg * (1 - d / reach) ** 1.3, 'chest', { x: (c.x - p.x) / d, y: 0.4, z: (c.z - p.z) / d }, 'blast');
    }
  }

  /** a white flash: whoever has it in sight is blind for a while, the longer the nearer and the straighter they looked */
  private flash(p: V3) {
    this.emit({ t: 'flash', p });
    this.noise(p, 30, -1);
    for (const f of this.actors) {
      if (!this.up(f) || f.away) continue;
      const e = this.eye(f), l = dist(e, p);
      if (l > 13 || !this.s.sees(p, e)) continue;
      const d = Match.dir(f.yaw, f.pitch), k = ((p.x - e.x) * d.x + (p.y - e.y) * d.y + (p.z - e.z) * d.z) / (l || 1), secs = (k > 0.3 ? 3.4 : k > -0.2 ? 1.7 : 0.6) * (1 - l / 20);
      f.blind = Math.max(f.blind, secs);
      f.stagger = Math.max(f.stagger, 0.5);
      this.emit({ t: 'blind', id: f.id, secs });
    }
  }

  // ------------------------------------------------------------------ ropes
  /** the outside of a wall in reach and in front, for those breaking in to climb */
  private outside(a: Actor): Rope | null {
    if (!this.attacks(a) || this.phase !== 'live' || a.rope || a.b.y > 0.3 || roomAt(this.s.b.rooms, a.b.x, a.b.y, a.b.z)) return null;
    const d = Match.dir(a.yaw, 0), { W, D } = this.s.b;
    for (const [ax, c, s, u0, u1] of [[0, 0, -1, 0, D], [0, W, 1, 0, D], [2, 0, -1, 0, W], [2, D, 1, 0, W]] as const) {
      const w = (ax === 0 ? a.b.x : a.b.z) - c, u = ax === 0 ? a.b.z : a.b.x;
      if (w * s < 0.1 || w * s > 1.25 || u < u0 + 0.4 || u > u1 - 0.4 || (ax === 0 ? d.x : d.z) * -s < 0.6) continue;
      const r: Rope = { ax, c, s, u0: u0 + 0.4, u1: u1 - 0.4 }, at = this.onRope(r, u, 0.6);
      if (this.s.fits(at.x, 0.6, at.z, 1.3) && this.s.fits(at.x, 1.7, at.z, 1.3)) return r;
    }
    return null;
  }
  private onRope(r: Rope, u: number, y: number): V3 { const w = r.c + r.s * 0.52; return r.ax === 0 ? { x: w, y, z: u } : { x: u, y, z: w }; }
  hook(a: Actor) {
    const r = this.outside(a);
    if (!r) return;
    a.rope = r;
    Object.assign(a.b, this.onRope(r, r.ax === 0 ? a.b.z : a.b.x, Math.max(a.b.y, 0.35)), { vx: 0, vy: 0, vz: 0, h: 1.4, grounded: false });
  }
  /** up and along the wall; back on the ground lets go of it. Facing the wall or away from it, right is right */
  swing(a: Actor, up: number, side: number, dt: number) {
    const r = a.rope;
    if (!r) return;
    const y = Math.max(0, Math.min(F1 + 0.4, a.b.y + up * (up < 0 ? 3 : 1.9) * dt)), u = Math.max(r.u0, Math.min(r.u1, (r.ax === 0 ? a.b.z : a.b.x) + side * 1.5 * dt));
    a.b.h += (1.4 - a.b.h) * Math.min(1, dt * 9);
    a.crouch = a.run = false;
    a.b.vx = a.b.vy = a.b.vz = 0;
    for (const [p, q] of [[u, y], [r.ax === 0 ? a.b.z : a.b.x, y], [u, a.b.y]]) { const to = this.onRope(r, p, q); if (this.s.fits(to.x, to.y, to.z, a.b.h)) { Object.assign(a.b, to); break; } }
    if (up < 0 && a.b.y < 0.05) { a.rope = null; a.b.grounded = true; }
  }
  /** a way in beside them, off the rope: where it lands, or null (and why, if there are boards on it) */
  swingIn(a: Actor): { v: V3 | null; w: Boards } | null {
    const r = a.rope;
    if (!r) return null;
    const u = r.ax === 0 ? a.b.z : a.b.x;
    for (const w of this.s.boards) {
      const o = w.o;
      if (!o.outer || o.ax !== r.ax || Math.abs(o.c - r.c) > 0.3 || u < o.u0 - 0.1 || u > o.u1 + 0.1 || Math.abs(a.b.y + 0.2 - o.v0) > 1.05) continue;
      if (w.up) return { v: null, w };
      const k = Math.min(o.u1 - 0.3, Math.max(o.u0 + 0.3, u));
      for (let q = 0.5; q < 1.4; q += 0.15) { const x = r.ax === 0 ? r.c - r.s * q : k, z = r.ax === 0 ? k : r.c - r.s * q, y = this.s.floorUnder(x, o.v0 + 0.1, z); if (this.s.fits(x, y, z, CROUCH)) return { v: { x, y, z }, w }; }
      return { v: null, w };
    }
    return null;
  }
  letGo(a: Actor) { a.rope = null; a.b.grounded = false; }

  // ------------------------------------------------------------------ things done with the hands
  /** what there is to do from where someone stands, looking the way they look; the first is what the use key does */
  uses(a: Actor): { what: string; label: string; secs: number; go: () => void } | null {
    if (a.down > 0 && a.alive) return { what: 'press', label: 'Hold the wound', secs: 1e9, go: () => {} };
    if (!this.active(a) || !a.b.grounded || a.rope || a.away) return null;
    const f = this.actors.find((q) => q.alive && q.down > 0 && q.team === a.team && q !== a && Math.hypot(q.b.x - a.b.x, q.b.z - a.b.z) < 1.5 && Math.abs(q.b.y - a.b.y) < 0.9);
    if (f) return { what: 'raise' + f.id, label: `Get ${f.name} up`, secs: RAISE * (person(a.who).tool === 'patch' ? 0.5 : 1), go: () => { if (f.down > 0) this.raise(f, a); } };
    if (this.phase === 'live') for (let n = 0; n < this.safes.length; n++) {
      const c = this.safes[n];
      if (Math.hypot(c.x - a.b.x, c.z - a.b.z) > 1.35 || Math.abs(c.y - a.b.y) > 0.8) continue;
      if (this.attacks(a) && this.drill.on < 0) return { what: 'set' + n, label: 'Set the drill', secs: SET, go: () => { if (this.drill.on >= 0) return; const side = (Math.round(Math.atan2(a.b.x - c.x, a.b.z - c.z) / (Math.PI / 2)) + 4) % 4; this.drill = { on: n, by: a.id, side }; this.clock = DRILL; this.found = true; this.emit({ t: 'drill', on: n, by: a.id, side }); this.score_(a.id, 'set'); this.noise(c, 60, a.id); } };
      if (!this.attacks(a) && this.drill.on === n) return { what: 'smash' + n, label: 'Smash the drill', secs: SMASH, go: () => { if (this.drill.on !== n) return; this.drill = { on: -1, by: a.id, side: 0 }; this.emit({ t: 'drill', on: -1, by: a.id, side: 0 }); this.score_(a.id, 'smash'); this.win((1 - this.atk) as 0 | 1, 'The drill is smashed'); } };
    }
    const wire = this.things.find((t) => t.what === 'barb' && t.team !== a.team && Math.hypot(t.p.x - a.b.x, t.p.z - a.b.z) < 1.6 && Math.abs(t.p.y - a.b.y) < 0.6);
    if (wire) return { what: 'cut' + wire.n, label: 'Cut the wire', secs: 1.6, go: () => this.smash(wire, a) };
    if (this.outside(a)) { if (a.pitch > 0.2 || !this.nearWay(a)) return { what: 'rope', label: 'Hook a rope', secs: 0.7, go: () => this.hook(a) }; }
    const d = Match.dir(a.yaw, 0);
    for (const w of this.s.boards) {
      const o = w.o, x = o.ax === 0 ? o.c : Math.min(o.u1, Math.max(o.u0, a.b.x)), z = o.ax === 0 ? Math.min(o.u1, Math.max(o.u0, a.b.z)) : o.c, dx = x - a.b.x, dz = z - a.b.z, l = Math.hypot(dx, dz);
      if (l > 1.4 || Math.abs(o.v0 - a.b.y) > 1.2 || (l > 0.3 && (dx * d.x + dz * d.z) / l < 0.5)) continue;
      if (!w.up && !this.attacks(a) && !this.actors.some((q) => q.alive && Math.abs((o.ax === 0 ? q.b.x : q.b.z) - o.c) < 0.36 && (o.ax === 0 ? q.b.z : q.b.x) > o.u0 - 0.2 && (o.ax === 0 ? q.b.z : q.b.x) < o.u1 + 0.2 && Math.abs(q.b.y - a.b.y) < 1.5))
        return { what: 'board' + o.id, label: 'Board it up', secs: BOARD, go: () => { w.up = PLANKS_ALL; w.hp = new Array(PLANKS).fill(1); this.noise({ x, y: a.b.y, z }, 14, a.id); this.emit({ t: 'boards', i: o.id, up: w.up, by: a.id }); this.score_(a.id, 'board'); } };
      if (w.up && !this.attacks(a)) return { what: 'unboard' + o.id, label: 'Pull the boards down', secs: 1, go: () => { w.up = 0; this.emit({ t: 'boards', i: o.id, up: 0, by: a.id }); } };
    }
    // steel over an inside wall: everybody holding on has a couple of sheets
    if (a.steel > 0 && !this.attacks(a)) {
      const h = this.s.ray(this.eye(a), Match.dir(a.yaw, Math.max(-0.5, Math.min(0.3, a.pitch))), 1.6), wall = h?.what === 'panel' && h.hit.panel.kind === 'soft' ? h.hit : null;
      if (wall && !this.sheeted(wall.panel, wall.u)) return { what: 'steel', label: `Bolt steel to the wall (${a.steel} left)`, secs: person(a.who).id === 'mott' ? SHEET * 0.6 : SHEET, go: () => { a.steel--; const w = wall.panel; w.steel = wall.side; this.sheets.push({ panel: w.id, u: wall.u }); this.emit({ t: 'sheet', panel: w.id, side: wall.side, u: wall.u, v: w.v0 }); this.noise(a.b, 20, a.id); this.score_(a.id, 'steel'); } };
    }
    return null;
  }
  /** a door right here: that is what they mean, not the wall, unless they are looking up it */
  private nearWay(a: Actor) { return this.s.boards.find((w) => { const o = w.o; return o.outer && !o.window && o.v0 < 2 && Math.abs((o.ax === 0 ? a.b.x : a.b.z) - o.c) < 1.5 && (o.ax === 0 ? a.b.z : a.b.x) > o.u0 && (o.ax === 0 ? a.b.z : a.b.x) < o.u1; }); }
  /** the person's own tool: held for `secs`, then done */
  toolUse(a: Actor): { what: string; label: string; secs: number; go: () => void } | null {
    if (!this.active(a) || a.tool <= 0 || a.away || (a.rope && person(a.who).tool !== 'gas')) return null;
    const k = person(a.who).tool, d = Match.dir(a.yaw, a.pitch), e = this.eye(a), h = this.s.ray(e, d, k === 'cutter' || k === 'lance' ? 1.7 : 2.2);
    const wall = h?.what === 'panel' && h.hit.panel.kind !== 'hard' ? h.hit : null;
    if (k === 'cutter' && wall && !(wall.panel.steel && this.sheeted(wall.panel, wall.u)))
      return { what: 'tool', label: wall.panel.ax === 1 ? 'Set the charge on the floor' : 'Set the charge on the wall', secs: 1.4, go: () => { a.tool--; const w = wall.panel, v = w.ax === 1 ? wall.v : w.v0 + 1; this.put('charge', a, w.point(wall.u, v, wall.side * (w.t / 2 + 0.03)), { panel: w, u: wall.u, vv: v }); } };
    if (k === 'lance' && wall) { const steel = wall.panel.steel && this.sheeted(wall.panel, wall.u); return { what: 'tool', label: steel ? 'Burn through the steel' : 'Set the lance on the wall', secs: 1.8, go: () => { a.tool--; const w = wall.panel, v = w.ax === 1 ? wall.v : w.v0 + 1; this.put('lance', a, w.point(wall.u, v, wall.side * (w.t / 2 + 0.05)), { panel: w, u: wall.u, vv: v }); } }; }
    if (k === 'pulse') return { what: 'tool', label: 'Read for heartbeats', secs: 1e9, go: () => {} };
    if (k === 'jam') return { what: 'tool', label: 'Set a jammer down', secs: 0.9, go: () => { const p = this.ahead(a, 0.6); a.tool--; this.put('jam', a, p); } };
    if (k === 'cover') { const x = Math.abs(d.x) > Math.abs(d.z), p = this.ahead(a, 0.95), hw = x ? 0.09 : 0.62, hd = x ? 0.62 : 0.09, clear = !this.actors.some((q) => q.alive && Math.abs(q.b.x - p.x) < hw + 0.26 && Math.abs(q.b.z - p.z) < hd + 0.26 && Math.abs(q.b.y - p.y) < 1); return clear && this.s.fits(p.x, p.y + 0.05, p.z, 0.9, 0.09) ? { what: 'tool', label: 'Stand steel cover here', secs: 1.3, go: () => { a.tool--; this.put('cover', a, p, { q: { x: hw, y: 1.12, z: hd } }); } } : null; }
    if (k === 'cutter' && h?.what === 'plank') { const o = h.boards.o, u = (o.u0 + o.u1) / 2, v = (o.v0 + o.v1) / 2; return { what: 'tool', label: 'Set the charge on the boards', secs: 1, go: () => { a.tool--; this.put('charge', a, { x: o.ax === 0 ? o.c + h.n.x * 0.05 : u, y: v, z: o.ax === 0 ? u : o.c + h.n.z * 0.05 }); } }; }
    if (k === 'ram' && h && h.t < 1.7 && (wall || h.what === 'plank')) return { what: 'tool', label: 'Swing the ram', secs: 0.65, go: () => this.ram(a) };
    if (k === 'snag' || k === 'trap') { const w = this.s.boards.find((q) => { const o = q.o; return !o.window && Math.abs(o.v0 - a.b.y) < 0.5 && Math.hypot((o.ax === 0 ? o.c : (o.u0 + o.u1) / 2) - a.b.x, (o.ax === 0 ? (o.u0 + o.u1) / 2 : o.c) - a.b.z) < 1.5 && !this.things.some((t) => (t.what === 'snag' || t.what === 'trap') && t.u === o.id); }); if (w) return { what: 'tool', label: k === 'trap' ? 'Trap the door' : 'Stretch a wire', secs: 1.2, go: () => { a.tool--; const o = w.o, y = o.v0 + (k === 'trap' ? 0.55 : 0.25); this.put(k, a, { x: o.ax === 0 ? o.c : o.u0, y, z: o.ax === 0 ? o.u0 : o.c }, { u: o.id, q: { x: o.ax === 0 ? o.c : o.u1, y, z: o.ax === 0 ? o.u1 : o.c } }); } }; }
    if (k === 'patch') { const f = this.actors.filter((q) => this.up(q) && q.team === a.team && q.hp < 90 && dist(q.b, a.b) < 1.8).sort((p, q) => Number(p === a) - Number(q === a) || p.hp - q.hp)[0]; if (f) return { what: 'tool', label: f === a ? 'Patch yourself up' : `Patch ${f.name} up`, secs: 1.6, go: () => { a.tool--; f.hp = Math.min(100, f.hp + 50); this.emit({ t: 'hurt', id: f.id, by: a.id, dmg: 0, part: 'chest', from: { x: f.b.x, y: f.b.y, z: f.b.z }, hp: f.hp }); } }; }
    if (k === 'eye') return { what: 'tool', label: 'Throw a camera', secs: 0.25, go: () => { a.tool--; this.lob('eye', a, 13); } };
    if (k === 'gas') return { what: 'tool', label: 'Throw smoke', secs: 0.25, go: () => { a.tool--; this.lob('gas', a, 10); } };
    return null;
  }
  /** the other thing they brought */
  gadUse(a: Actor): { what: string; label: string; secs: number; go: () => void } | null {
    if (!this.active(a) || a.away) return null;
    const k = a.gad, out = k === 'puck' ? this.things.find((t) => t.what === 'puck' && t.id === a.id) : null;
    if (out) return { what: 'gad', label: 'Set it off', secs: 0.02, go: () => { const n = this.things.indexOf(out); if (n < 0) return; this.things.splice(n, 1); this.emit({ t: 'thing', what: 'gone', n: out.n, p: out.p, id: a.id }); this.bang(out.p, 0.8, 120, a); } };
    if (a.gads <= 0 || (a.rope && k === 'pop')) return null;
    if (k === 'stun' || k === 'frag' || k === 'frag2' || k === 'puck') return { what: 'gad', label: `Throw a ${GADS[k].name.toLowerCase()}`, secs: k === 'stun' ? 0.2 : 0.35, go: () => { a.gads--; this.lob(k === 'frag2' ? 'frag' : k, a, k === 'puck' ? 9 : 12); } };
    if (k === 'barb') return { what: 'gad', label: 'Lay barbed wire', secs: 1.1, go: () => { a.gads--; this.put('barb', a, this.ahead(a, 1)); } };
    const d = Match.dir(a.yaw, a.pitch), h = this.s.ray(this.eye(a), d, 1.7);
    if (h?.what === 'plank') { const o = h.boards.o, u = (o.u0 + o.u1) / 2, v = (o.v0 + o.v1) / 2; return { what: 'gad', label: 'Charge on the boards', secs: 0.9, go: () => { a.gads--; this.put('pop', a, { x: o.ax === 0 ? o.c + h.n.x * 0.05 : u, y: v, z: o.ax === 0 ? u : o.c + h.n.z * 0.05 }); } }; }
    if (h?.what === 'panel' && h.hit.panel.kind !== 'hard' && !(h.hit.panel.steel && this.sheeted(h.hit.panel, h.hit.u))) { const w = h.hit.panel, { u, v, side } = h.hit, y = w.ax === 1 ? v : w.v0 + 0.85; return { what: 'gad', label: w.ax === 1 ? 'Charge on the floor' : 'Charge on the wall', secs: 0.9, go: () => { a.gads--; this.put('pop', a, w.point(u, y, side * (w.t / 2 + 0.03)), { panel: w, u, vv: y }); } }; }
    return null;
  }
  /** a spot on the floor in front of them */
  private ahead(a: Actor, l: number): V3 {
    const d = Match.dir(a.yaw, 0), h = this.s.ray({ x: a.b.x, y: a.b.y + 0.4, z: a.b.z }, d, l + 0.15), k = Math.max(0, Math.min(l, (h?.t ?? 9) - 0.15)), x = a.b.x + d.x * k, z = a.b.z + d.z * k;
    return { x, y: this.s.floorUnder(x, a.b.y + 0.4, z, 0.05), z };
  }
  private lob(what: What, a: Actor, speed: number) {
    const e = this.eye(a), d = Match.dir(a.yaw, a.pitch + 0.12);
    this.put(what, a, { x: e.x + d.x * 0.25, y: e.y + d.y * 0.25, z: e.z + d.z * 0.25 }, { v: { x: d.x * speed + a.b.vx * 0.5, y: d.y * speed + 1, z: d.z * speed + a.b.vz * 0.5 } });
  }
  /** something in the air: it falls, bounces and comes to rest, or sticks where it lands */
  private fly(t: Thing, dt: number) {
    const v = t.v!, sticky = t.what === 'eye' || t.what === 'puck';
    let left = dt;
    v.y -= 11 * dt;
    for (let n = 0; n < 4 && left > 1e-4; n++) {
      const l = Math.hypot(v.x, v.y, v.z);
      if (l < 1e-4) break;
      const d = { x: v.x / l, y: v.y / l, z: v.z / l }, h = this.s.ray(t.p, d, l * left + 0.04);
      if (!h) { t.p = { x: t.p.x + v.x * left, y: t.p.y + v.y * left, z: t.p.z + v.z * left }; break; }
      const k = Math.max(0, h.t - 0.04);
      t.p = { x: t.p.x + d.x * k, y: t.p.y + d.y * k, z: t.p.z + d.z * k };
      left -= k / l;
      if (sticky) { t.q = h.n; t.v = undefined; return; }
      const b = v.x * h.n.x + v.y * h.n.y + v.z * h.n.z;
      for (const c of ['x', 'y', 'z'] as const) v[c] = (v[c] - 1.42 * b * h.n[c]) * 0.72;
      if (h.n.y > 0.5 && Math.hypot(v.x, v.y, v.z) < 0.7) { t.v = undefined; t.p.y = this.s.floorUnder(t.p.x, t.p.y + 0.05, t.p.z, 0.03) + 0.04; return; }
    }
  }
  /** cover is something solid for as long as it stands */
  private stand(t: Thing) { if (t.what === 'cover' && t.q) this.s.extra.push({ min: [t.p.x - t.q.x, t.p.y, t.p.z - t.q.z], max: [t.p.x + t.q.x, t.p.y + t.q.y, t.p.z + t.q.z], surf: 'metal', look: '', n: t.n } as Box); }
  private lift(n: number) { if (n > 0) for (let k = this.s.extra.length - 1; k >= 0; k--) if (this.s.extra[k].n === n) this.s.extra.splice(k, 1); }
  /** is one of the walking map's squares taken up by something put there in the match? */
  blocked(p: V3) { for (const b of this.s.extra) if (p.x > b.min[0] - 0.25 && p.x < b.max[0] + 0.25 && p.z > b.min[2] - 0.25 && p.z < b.max[2] + 0.25 && Math.abs(p.y - b.min[1]) < 0.9) return true; return false; }
  private jobOk(a: Actor) { return a.alive && (a.down > 0 || Math.hypot(a.b.vx, a.b.vz) < 0.6); }

  /** hold a job for another moment; it is done when its time is up */
  work(a: Actor, j: { what: string; secs: number; go: () => void } | null, dt: number) {
    if (!j) { a.job = null; return false; }
    if (a.job?.what !== j.what) a.job = { what: j.what, t: 0 };
    a.b.vx = a.b.vz = 0;
    if ((a.job!.t += dt) < j.secs) return false;
    a.job = null;
    if (this.ask) { this.ask({ t: 'do', what: j.what, yaw: a.yaw, pitch: a.pitch }); if (j.what === 'rope') this.hook(a); } else j.go();
    return true;
  }

  private put(what: Thing['what'], a: Actor, p: V3, more: Partial<Thing> = {}) {
    const t: Thing = { n: this.nextThing++, what, id: a.id, team: a.team, p, t: 0, ...more };
    this.things.push(t);
    this.stand(t);
    this.emit({ t: 'thing', what, n: t.n, p: { ...p }, q: t.q, v: t.v && { ...t.v }, u: t.u, id: a.id, panel: t.panel?.id });
  }
  private ram(a: Actor) {
    const h = this.s.ray(this.eye(a), Match.dir(a.yaw, a.pitch), 1.8);
    this.noise(a.b, 34, a.id);
    if (h?.what === 'plank') { h.boards.up = 0; this.emit({ t: 'boards', i: h.boards.o.id, up: 0, by: a.id }); return; }
    if (h?.what !== 'panel' || h.hit.panel.kind === 'hard') return;
    const w = h.hit.panel;
    if (w.steel && this.sheeted(w, h.hit.u)) return;
    this.blow(w, h.hit.u, h.hit.v, 0.48, ALL);
  }

  private thing(t: Thing, dt: number) {
    t.t += dt;
    if (t.v) this.fly(t, dt);
    const gone = () => { this.things.splice(this.things.indexOf(t), 1); this.lift(t.n); this.emit({ t: 'thing', what: 'gone', n: t.n, p: t.p, id: t.id }); }, by = this.actors[t.id];
    if ((t.what === 'charge' || t.what === 'pop' || t.what === 'lance') && t.t > (t.what === 'lance' ? BURN : FUSE)) {
      const dead = this.things.some((q) => q.what === 'jam' && q.team !== t.team && dist(q.p, t.p) < 3.4);
      gone();
      if (dead) { this.emit({ t: 'say', id: t.id, text: 'It is jammed!' }); return; }
      if (t.panel) {
        if (t.what === 'lance') this.strip(t.panel, t.u!, 1.4);
        if (!(t.panel.steel && this.sheeted(t.panel, t.u!))) this.blow(t.panel, t.u!, t.vv!, t.what === 'pop' ? 0.62 : t.what === 'lance' ? 1.1 : 0.95, ALL);
      }
      this.bang(t.p, t.what === 'pop' ? 0.5 : 0.7, t.what === 'pop' ? 55 : 80, by, t.panel);
    } else if (t.what === 'gas' && t.t > 15) gone();
    else if (t.what === 'frag' && t.t > 2.5) { gone(); this.bang(t.p, 0.75, 115, by); }
    else if (t.what === 'stun' && t.t > 1.4) { gone(); this.flash(t.p); }
    else if (t.what === 'barb' && this.phase === 'live') {
      for (const f of this.actors) if (this.up(f) && f.team !== t.team && this.wired(f, t) && Math.hypot(f.b.vx, f.b.vz) > 0.3 && this.time - (t.beat ?? -9) > 0.7) { t.beat = this.time; this.emit({ t: 'rattle', p: t.p }); this.noise(t.p, 15, f.id); }
    } else if ((t.what === 'snag' || t.what === 'trap') && this.phase === 'live') for (const f of this.actors) {
      if (!this.up(f) || f.team === t.team || t.t < 1 || t.p.y < f.b.y - 0.1 || t.p.y > f.b.y + 0.8) continue;
      const alongZ = Math.abs(t.q!.z - t.p.z) > 0.1, c = alongZ ? f.b.x - t.p.x : f.b.z - t.p.z, u = alongZ ? f.b.z : f.b.x, a = alongZ ? t.p.z : t.p.x, b = alongZ ? t.q!.z : t.q!.x;
      if (Math.abs(c) > 0.3 || u < a - 0.1 || u > b + 0.1) continue;
      gone();
      if (t.what === 'trap') { this.bang({ x: (t.p.x + t.q!.x) / 2, y: t.p.y + 0.4, z: (t.p.z + t.q!.z) / 2 }, 0.42, 85, by); return; }
      f.stagger = 1.4;
      this.emit({ t: 'rattle', p: t.p });
      this.emit({ t: 'seen', team: t.team, ids: [f.id] });
      for (const m of this.minds.values()) if (m.a.team === t.team) m.told(f.b);
      return;
    }
  }
  private wired(f: Actor, t: Thing) { return Math.abs(f.b.y - t.p.y) < 0.5 && Math.hypot(f.b.x - t.p.x, f.b.z - t.p.z) < 1.05; }

  /** is the line between two points through smoke? */
  smoked(a: V3, b: V3) {
    for (const t of this.things) {
      if (t.what !== 'gas' || t.t < 1) continue;
      const r = 2.5 * Math.min(1, (t.t - 1) / 1.2), c = { x: t.p.x, y: t.p.y + 1, z: t.p.z }, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz || 1;
      const k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) / l));
      if (Math.hypot(a.x + dx * k - c.x, a.y + dy * k - c.y, a.z + dz * k - c.z) < r) return true;
    }
    return false;
  }

  /** move a body the way it wants to go, and make the noise it makes */
  private stepT = new Map<number, number>();
  walk(a: Actor, wx: number, wz: number, dt: number) {
    const p = person(a.who), g = this.gun(a);
    const top = (a.down > 0 ? 0.62 : a.crouch ? 1.5 : a.aim ? 1.8 : a.run ? 4.8 : 2.9) * p.speed * g.speed * (a.stagger > 0 ? 0.5 : 1) * (a.fleet > 0 ? 1.4 : 1) * (a.boss ? 0.62 : 1) * (this.things.some((t) => t.what === 'barb' && t.team !== a.team && this.wired(a, t)) ? 0.33 : 1);
    const l = Math.hypot(wx, wz) || 1, k = 1 - Math.exp(-dt * (a.b.grounded ? 11 : 1.5));
    a.b.vx += ((wx / Math.max(1, l)) * top - a.b.vx) * k;
    a.b.vz += ((wz / Math.max(1, l)) * top - a.b.vz) * k;
    const want = a.down > 0 ? 0.5 : a.crouch ? CROUCH : STAND;
    if (want < a.b.h) a.b.h = Math.max(want, a.b.h - dt * 3.4);
    else if (want > a.b.h && this.s.fits(a.b.x, a.b.y, a.b.z, Math.min(STAND, a.b.h + dt * 3))) a.b.h = Math.min(want, a.b.h + dt * 3);
    const land = this.s.move(a.b, dt);
    // (the world goes this far and no further)
    a.b.x = Math.max(-13, Math.min(this.s.b.W + 13, a.b.x));
    a.b.z = Math.max(-16.5, Math.min(this.s.b.D + 11.4, a.b.z));
    if (land > 7.5) this.hurt(a, null, (land - 7.5) * 16, 'limb', { x: 0, y: -1, z: 0 }, 'fall');
    const v = Math.hypot(a.b.vx, a.b.vz);
    if (v > 0.8 && a.b.grounded && a.down <= 0) {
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
