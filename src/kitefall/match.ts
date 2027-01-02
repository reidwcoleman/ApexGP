import { RARITY } from './arms.ts';
import { K, G, H, HALF, angDiff, clamp, lerp, pick, rng, sstep, type Rng } from './shared.ts';
import { POIS, type PieceKind, type Spot } from './island.ts';
import type { Prop, World } from './world.ts';
import type { Body, Hit } from './solids.ts';
import { fits, leafOf, type Mat, type Piece } from './structure.ts';
import { CAPTAINS, FORAGE, anvilCost, offerOf, type Offer } from './trade.ts';
import { AMMO, ITEMS, WEAPONS, type AmmoT } from './arms.ts';
import { ropeAt, sail, seatAt, skiff, type Skiff } from './ways.ts';
import { RIDE } from './cars.ts';

/**
 * The rules. Everything anyone does that others must see goes through `act`, which the host (or a
 * solo game) applies and passes on; a guest asks, and applies what comes back. Each browser moves its
 * own player; the host moves the bots.
 */
export interface Slot { id: string; tier: number; mag: number; n: number }
export interface Input {
  mx: number; mz: number;
  yaw: number; pitch: number;
  jump: boolean; sprint: boolean; crouch: boolean; fire: boolean; aim: boolean; reload: boolean;
}
export const emptyInput = (): Input => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, fire: false, aim: false, reload: false });

export class Actor {
  id: number;
  name: string;
  skin: string;
  bot = false;
  /** everyone with the same number is on the same side */
  team = 0;
  /** knocked down: on hands and knees until a friend helps them up */
  down = false;
  downBy = -1;
  downT = 0;
  /** helping somebody up (their id), or ringing a bell (-1), and how far along */
  lifting = 0;
  lift = 0;
  /** friends' pennants in the pocket, to ring them back with */
  flags: number[] = [];
  /** (the host) what a guest says they are carrying */
  bag: { slots: (Slot | null)[]; ammo: Record<AmmoT, number>; mats: Record<Mat, number>; gold: number } | null = null;
  /** riding the fair's switchback: where along it, which way, how fast; and when they may step on again */
  rail: { u: number; d: number; v: number } | null = null;
  railT = -9;
  /** a bot's own clock: time not yet lived through, and when it last moved */
  owed = 0;
  at = 0;
  /** when fire last got them */
  burnt?: number;
  /** aboard a skiff: its id, and the seat */
  ride = 0;
  seat = 0;
  rope: { r: number; u: number; d: number; v: number } | null = null;
  hook: { x: number; y: number; z: number; t: number } | null = null;
  fling = 0;
  /** (somebody else's) on a ropeway */
  roped = false;
  kite = 0;
  /** moved by this browser */
  mine = false;
  b: Body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.36, h: 1.8, ground: false, on: null, wall: 0 };
  yaw = 0;
  pitch = 0;
  hp = 100;
  sh = 0;
  alive = true;
  /** 3 aboard the ferry, 1 diving, 2 under the kite, 0 afoot */
  air = 3;
  crouch = false;
  slide = 0;
  swim = false;
  stamina = 1;
  slots: (Slot | null)[] = [null, null, null, null, null];
  /** 0 the axe, 1-5 the slots */
  cur = 0;
  ammo: Record<AmmoT, number> = { light: 0, heavy: 0, shell: 0, bolt: 0, pot: 0 };
  mats: Record<Mat, number> = { wood: 0, stone: 0, metal: 0 };
  build = false;
  aim = false;
  cool = 0;
  swing = 0;
  swung = false;
  reload = 0;
  use = 0;
  bloom = 0;
  gold = 0;
  /** strongbox keys, by place */
  keys: string[] = [];
  /** 1 a captain's guard, 2 a captain: they belong to a place, not to the match */
  npc = 0;
  home: { x: number; y: number; z: number } | null = null;
  /** inside a walking bush */
  hide = false;
  /** the next landing won't hurt */
  soft = false;
  /** where the line is in the water */
  cast: { x: number; z: number; good: boolean } | null = null;
  /** shots still to come from one pull */
  burst = 0;
  draw = 0;
  kills = 0;
  place = 0;
  dealt = 0;
  emote = '';
  lastHurt = -99;
  lastBy = -1;
  fallTop = 0;
  mantle: { t: number; x: number; y: number; z: number; fx: number; fy: number; fz: number } | null = null;
  jumpHeld = false;
  fireHeld = false;
  stepT = 0;
  /** remote: where they are headed on screen */
  net: { x: number; y: number; z: number; yaw: number; pitch: number } | null = null;
  ai: unknown = null;
  constructor(id: number, name: string, skin: string) {
    this.id = id;
    this.name = name;
    this.skin = skin;
  }
  get held(): string {
    return this.cur ? this.slots[this.cur - 1]?.id ?? 'axe' : 'axe';
  }
  get slot(): Slot | null {
    return this.cur ? this.slots[this.cur - 1] : null;
  }
  get eye(): number {
    return this.b.y + (this.down ? 0.6 : this.ride ? 1.35 : this.slide > 0 ? 0.75 : this.crouch ? 1.15 : 1.62);
  }
}
export interface Drop { id: number; x: number; y: number; z: number; kind: 'w' | 'i' | 'a' | 'm' | 'p' | 'g' | 'f' | 'k'; item: string; tier: number; n: number; mag: number; vy: number; rest: boolean; born: number }
export interface Chest extends Spot { id: number; open: boolean; big: boolean; fall: number; /** a strongbox: whose key opens it */ lock?: string }
export interface Shell { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; kind: string; by: number; dmg: number; t: number; g: number }
export interface Vent { x: number; y: number; z: number; t: number }

export type Act =
  | { t: 'place'; k: PieceKind; i: number; j: number; l: number; r: number; m: Mat; by: number; v?: string; id?: number }
  | { t: 'edit'; id: number; v: string }
  | { t: 'mend'; id: number; by: number }
  | { t: 'hitP'; id: number; d: number; by: number }
  | { t: 'goneP'; id: number; fell: boolean }
  | { t: 'hitW'; id: number; d: number; by: number }
  | { t: 'goneW'; id: number }
  | { t: 'hurt'; id: number; d: number; by: number; head: boolean; w: string; true?: boolean }
  | { t: 'vital'; id: number; hp: number; sh: number; by: number; d: number; head: boolean; broke: boolean }
  | { t: 'elim'; id: number; by: number; w: string; left: number; place: number; out: boolean }
  | { t: 'down'; id: number; by: number; w: string }
  | { t: 'up'; id: number; by: number }
  | { t: 'recall'; ids: number[]; by: number; x: number; y: number; z: number }
  | { t: 'ping'; by: number; k: 'go' | 'foe' | 'loot'; x: number; y: number; z: number; n: string }
  | { t: 'hook'; id: number; x: number; y: number; z: number }
  | { t: 'ride'; id: number; s: number; seat: number }
  | { t: 'alight'; id: number }
  | { t: 'hitV'; id: number; d: number; by: number }
  | { t: 'goneV'; id: number }
  | { t: 'chest'; id: number; by: number }
  | { t: 'take'; id: number; by: number }
  | { t: 'drop'; d: Omit<Drop, 'vy' | 'rest' | 'born'>[]; fromX?: number; fromY?: number; fromZ?: number }
  | { t: 'shot'; by: number; w: string; x: number; y: number; z: number; e: number[]; tier: number }
  | { t: 'shell'; s: Omit<Shell, 't'> }
  | { t: 'boom'; x: number; y: number; z: number; r: number }
  | { t: 'vent'; x: number; y: number; z: number }
  | { t: 'heal'; id: number; item: string }
  | { t: 'well'; id: number; hp: number; sh: number }
  | { t: 'buy'; id: number; by: number }
  | { t: 'light'; id: number; by: number }
  | { t: 'door'; id: number; on: boolean; by: number }
  | { t: 'trap'; k: 'spring' | 'thorn'; x: number; y: number; z: number; by: number; id: number }
  | { t: 'snap'; id: number }
  | { t: 'gust'; x: number; y: number; z: number }
  | { t: 'wear'; id: number; on: boolean }
  | { t: 'cast'; id: number; x: number; z: number }
  | { t: 'land'; id: number; x: number; z: number; good: boolean }
  | { t: 'flare'; id: number; x: number; y: number; z: number }
  | { t: 'crate'; x: number; y: number; z: number; id: number }
  | { t: 'mats'; id: number; m: Mat; n: number };

export interface Zone { x: number; z: number; r: number; nx: number; nz: number; nr: number; phase: number; t: number; closing: boolean }
/** the squall, a circle at a time: how long it waits, how long it takes to close, how small it gets (metres across the half), and what it costs a second to stand in. It comes on at a walk, never a run */
const PHASES: [number, number, number, number][] = [[150, 150, 520, 1], [110, 110, 280, 1], [90, 90, 150, 2], [75, 70, 68, 5], [60, 55, 26, 8], [45, 45, 0, 10]];
export const START_R = Math.round(775 * K);
/** how much of the crowd should still be about, by the clock */
const THIN: [number, number][] = [[0, 1], [90, 0.95], [180, 0.82], [300, 0.64], [420, 0.48], [540, 0.35], [660, 0.24], [780, 0.15], [900, 0.08], [1020, 0.03]];
const NAMES = 'Jaxon_22,xXNovaXx,pixelpete,Captain Crunchy,notabot,MangoTango,Wickett07,lil_rocket,TURBO,sockdrawer,kneecaps,toastboat,Nell_B,gullible,fernweh,okayletsgo,doormouse,Big Al,quietkeys,bigcheese,tarn3r,jellybean,brainfreeze,pip.squeak,Waffles,zephyrus,skaterkid,moth,lowbattery,george,Pickle,Saltlick,Marlo,Tidbit,Bea,Squidge,Hollis,Rooke,Petra,Dani,Corky,Ferris,Maud,Jib,KeyboardKat,Lemonade,Osprey,Tamsin,Nova,Barney,Wrenna,Cutter,Halo,Sorrel,Ida,Puffball,Moss,Larkin,Brindle,Scooter,Agnes,Tern,Hopscotch,Jetpack,Dory,Haddie,Quill,Sprinkles,Mercer,Bracken,Odd Job,Finch,Bolt,Gianna,Thistle,Cobb,lazy larry,Maverick,glasscannon_,NOODLE,pondskater,Quillon,mr beans,Dab Hand,saltshaker,Pretzel,the_real_mike,Fathom,Wobbles,nine lives,Clover,jellyfishing,Tammy,GAMERx,Skye,old socks,Pizza Pete,windsock,Lumpy,Bouncy Bob,foghornn,Samira,eelgrass,Dot,catspaw,Magma'.split(',');

export class Match {
  w: World;
  actors: Actor[] = [];
  byId = new Map<number, Actor>();
  drops = new Map<number, Drop>();
  chests: Chest[] = [];
  shells: Shell[] = [];
  vents: Vent[] = [];
  skiffs: Skiff[] = [];
  pings: { by: number; k: 'go' | 'foe' | 'loot'; x: number; y: number; z: number; n: string; t: number }[] = [];
  /** how hard bots hit people */
  ease = 1;
  /** nobody to beat: friends with the island to themselves */
  free = false;
  /** how many sail together */
  size = 1;
  /** nobody builds; everybody's shield comes back by itself instead */
  bare = false;
  /** what stands about to be used: shops and how often each has sold, workbenches, fires and when they go out, trampolines, fishing spots */
  shops: { p: Prop; n: number }[] = [];
  anvils: Prop[] = [];
  fires: { p: Prop; till: number }[] = [];
  springs: Prop[] = [];
  shoals: { x: number; z: number }[] = [];
  /** what players have laid: boards that throw you, boards that bite */
  traps: { id: number; k: 'spring' | 'thorn'; x: number; y: number; z: number; by: number; till: number; shut: number }[] = [];
  holds: { name: string; x: number; z: number; cap: number }[] = [];
  private seed = 0;
  private star: { x: number; z: number; y: number } | null = null;
  /** a sound someone might hear: where, how far it carries, whose */
  noise: ((x: number, z: number, far: number, by: number, k: string) => void) | null = null;
  zone: Zone = { x: 0, z: 0, r: START_R, nx: 0, nz: 0, nr: START_R, phase: -1, t: 0, closing: false };
  t = 0;
  r: Rng;
  lead = true;
  over = false;
  /** the ferry's line across the sky */
  ferry = { x0: 0, z0: 0, x1: 0, z1: 0, y: 190, t: 0, dur: 54 };
  private next = 1;
  private spawned = new Set<number>();
  /** hears everything that happens, after it has */
  on: (a: Act) => void = () => {};
  /** a guest's way of asking */
  ask: ((a: Act) => void) | null = null;
  think: ((a: Actor, dt: number) => Input) | null = null;
  step: ((a: Actor, kind: string, v: number) => void) | null = null;
  propById = new Map<number, Prop>();
  doors: { x: number; z: number; y: number; nx: number; nz: number }[] = [];
  viewer: Actor | null = null;
  private frame = 0;

  constructor(w: World, seed: number, lead = true) {
    this.w = w;
    this.lead = lead;
    this.r = rng(seed);
    this.seed = seed;
    for (const p of w.props) {
      this.propById.set(p.id, p);
      if (p.t === 'vendor') this.shops.push({ p, n: 0 });
      else if (p.t === 'anvil') this.anvils.push(p);
      else if (p.t === 'campfire') this.fires.push({ p, till: -1 });
      else if (p.t === 'bouncer') this.springs.push(p);
    }
    { const s = POIS.find((p) => p.kind === 'star'); if (s) this.star = { x: s.x, z: s.z, y: w.isl.heightAt(s.x, s.z) }; }
    { const q = rng(seed ^ 0x51f1); const dry = (x: number, z: number) => { for (let n = 0; n < 8; n++) if (w.isl.heightAt(x + Math.cos(n * 0.785) * 11, z + Math.sin(n * 0.785) * 11) > 0.6) return true; return false; }; for (let t = 0; t < 6000 && this.shoals.length < 50; t++) { const a = q() * 6.28, d = 200 + q() * 660, x = Math.cos(a) * d, z = Math.sin(a) * d, h = w.isl.heightAt(x, z); if (h < -0.7 && h > -5 && dry(x, z) && this.shoals.every((s) => Math.hypot(s.x - x, s.z - z) > 34)) this.shoals.push({ x, z }); } for (const [x, z] of [[-52, 178], [-45, 190]]) this.shoals.push({ x, z }); }
    w.isl.chests.forEach((c, i) => {
      // not every chest is there every time
      if (this.r() < 0.78) this.chests.push({ ...c, id: i + 1, open: false, big: false, fall: 0 });
    });
    w.isl.holds.forEach((h, i) => this.chests.push({ ...h.box, id: 5000 + i, open: false, big: false, fall: 0, lock: POIS[h.poi].id }));
    const a = this.r() * Math.PI * 2, o = (this.r() - 0.5) * 260 * K, nx = Math.cos(a), nz = Math.sin(a);
    Object.assign(this.ferry, { x0: -nx * 825 * K - nz * o, z0: -nz * 825 * K + nx * o, x1: nx * 825 * K - nz * o, z1: nz * 825 * K + nx * o });
    for (const p of w.isl.pieces)
      if (p.kind === 'wall' && (p.v === 'door' || p.v === 'arch' || p.v === 'shop')) {
        const x = p.i * G - HALF, z = p.k * G - HALF;
        this.doors.push(p.rot ? { x, z: z + 2, y: p.j * H, nx: 1, nz: 0 } : { x: x + 2, z, y: p.j * H, nx: 0, nz: 1 });
      }
    w.built.onGone = ((was) => (p: Piece, fell: boolean) => {
      was(p, fell);
      if (p.dead) {
        if (this.lead) this.on({ t: 'goneP', id: p.id, fell });
      }
    })(w.built.onGone);
    // cars stand along the roads, not in the same places twice
    const at = [...w.ways.berths];
    for (let n = 0; n < 40 && at.length; n++) {
      const [q] = at.splice(Math.floor(this.r() * at.length), 1), h = w.isl.heightAt(q.x, q.z);
      if (h < 1.5 || this.skiffs.some((s) => Math.hypot(s.b.x - q.x, s.b.z - q.z) < 60)) { n--; continue; }
      this.skiffs.push(skiff(n + 1, q.x, h + RIDE, q.z, q.yaw));
    }
    this.pickZone();
  }
  mates(a: Actor) {
    return a.team ? this.actors.filter((q) => q !== a && q.team === a.team) : [];
  }
  friends(a: Actor, b: Actor) {
    return a === b || (a.team > 0 && a.team === b.team);
  }
  get teamsLeft() {
    const t = new Set<number>();
    for (const a of this.actors) if (a.alive && !a.npc) t.add(a.team || -a.id);
    return t.size;
  }
  add(a: Actor) {
    this.actors.push(a);
    this.byId.set(a.id, a);
    return a;
  }
  /** bots for the empty places: first beside the people who want company, then in crews of their own */
  fill(n: number, skins: string[], join: { team: number; n: number }[] = []) {
    const names = [...NAMES].sort(() => this.r() - 0.5), places: number[] = [];
    for (const j of join) for (let k = 0; k < j.n; k++) places.push(j.team);
    for (let i = 0; i < n; i++) {
      const a = this.add(new Actor(100 + i, names[i % names.length], pick(this.r, skins)));
      a.bot = true;
      // (they come down with a bottle already in them: it takes a proper fight to put one out)
      a.sh = 50;
      a.mine = this.lead;
      a.kite = Math.floor(this.r() * 12);
      a.team = places[i] ?? (this.size > 1 ? 50 + Math.floor((i - places.length) / this.size) : 0);
    }
  }
  /** a captain at each stronghold, with two guards */
  garrison(skins: string[]) {
    this.w.isl.holds.forEach((h, n) => {
      const p = POIS[h.poi], C = CAPTAINS[p.id];
      h.at.forEach((q, k) => {
        const a = this.add(new Actor(500 + n * 10 + k, k ? `${p.name} guard` : C.name, skins[(n * 3 + (k ? 1 : 0)) % skins.length]));
        Object.assign(a, { bot: true, mine: this.lead, npc: k ? 1 : 2, team: 900 + n, air: 0, home: q, yaw: q.yaw, sh: k ? 50 : 200, cur: 1, kite: 0 });
        Object.assign(a.b, { x: q.x, y: q.y, z: q.z, ground: true });
        a.fallTop = q.y;
        a.slots[0] = k ? { id: ['kestrel', 'petrel'][k - 1] ?? 'kestrel', tier: 1, mag: 30, n: 1 } : { id: C.arm, tier: 4, mag: WEAPONS[C.arm].mag, n: 1 };
        if (!k) a.slots[1] = { id: 'tonic', tier: 2, mag: 0, n: 2 }, (a.keys = [p.id]), this.holds.push({ name: C.name, x: h.box.x, z: h.box.z, cap: a.id });
        a.gold = k ? 20 : 80;
      });
    });
  }
  offer(s: { p: Prop; n: number }): Offer {
    return offerOf(this.seed, s.p.id, s.n);
  }
  /** how hard bots are on each other: gently while the island has emptied faster than it should have, harder when it's too full */
  pace(): number {
    if (this.t < this.paceT && this.t > this.paceT - 0.6) return this.paceK;
    this.paceT = this.t + 0.5;
    let all = 0, up = 0;
    for (const a of this.actors) if (!a.npc) all++, a.alive && up++;
    let n = 1;
    while (n < THIN.length - 1 && THIN[n][0] < this.t) n++;
    const [t0, k0] = THIN[n - 1], [t1, k1] = THIN[n], want = lerp(k0, k1, clamp((this.t - t0) / (t1 - t0)));
    return (this.paceK = up <= 4 ? 0.6 : clamp(0.3 + (up / Math.max(1, all) - want) * 3.4, 0.05, 0.8));
  }
  /** how hard the processor is pressed: those out of sight think less often */
  thrift = 0;
  private paceT = -1;
  private paceK = 0.3;
  get left() {
    return this.actors.reduce((n, a) => n + (a.alive && !a.npc ? 1 : 0), 0);
  }
  ferryAt(t = this.ferry.t) {
    const u = t / this.ferry.dur;
    return { x: lerp(this.ferry.x0, this.ferry.x1, u), z: lerp(this.ferry.z0, this.ferry.z1, u), y: this.ferry.y, u };
  }

  // ------------------------------------------------------------------------------- doing things
  act(a: Act) {
    if (!this.lead) {
      this.ask?.(a);
      return;
    }
    this.apply(a);
  }
  /** host and solo: carry it out (guests run `hear` on what the host sends) */
  apply(a: Act): void {
    const B = this.w.built;
    if (this.noise) {
      if (a.t === 'shot') this.noise(a.x, a.z, WEAPONS[a.w].quiet ? 26 : WEAPONS[a.w].kind === 'sniper' ? 210 : WEAPONS[a.w].kind === 'smg' || WEAPONS[a.w].kind === 'pistol' ? 100 : 140, a.by, 'shot');
      else if (a.t === 'place') this.noise(a.i * G - HALF + 2, a.l * G - HALF + 2, 45, a.by, 'build');
      else if (a.t === 'hitP' || a.t === 'hitW') { const q = this.byId.get(a.by); if (q) this.noise(q.b.x, q.b.z, 32, a.by, 'chop'); }
      else if (a.t === 'chest') { const q = this.byId.get(a.by); if (q) this.noise(q.b.x, q.b.z, 22, a.by, 'chest'); }
    }
    switch (a.t) {
      case 'place': {
        const who = this.byId.get(a.by);
        if (!who || !B.supported(a.k, a.i, a.j, a.l, a.r)) return;
        const p = B.place(a.k, a.i, a.j, a.l, a.r, a.m, a.by, a.v);
        if (!p) return;
        a.id = p.id;
        this.seat(p);
        break;
      }
      case 'edit': {
        const p = B.byId.get(a.id);
        if (!p || p.static || !fits(p.kind, a.v) || p.v === a.v) return;
        B.setVariant(p, a.v);
        break;
      }
      case 'mend': {
        const p = B.byId.get(a.id), who = this.byId.get(a.by), o = p && this.byId.get(p.owner);
        if (!p || p.static || !who?.alive || !o || !this.friends(who, o) || p.up < 1) return;
        B.mend(p);
        break;
      }
      case 'hitP': {
        const p = B.byId.get(a.id);
        if (!p) return;
        const m = p.mat;
        this.on(a);
        if (a.by >= 0 && a.d < 0) return;
        B.damage(p, a.d, this.t);
        void m;
        return;
      }
      case 'hitW': {
        const p = this.propById.get(a.id);
        if (!p || p.dead) return;
        this.on(a);
        if (this.w.hurtProp(p, a.d)) {
          this.on({ t: 'goneW', id: p.id });
          // a cask of tonic goes over everybody near it
          if (p.t === 'tonics') for (const v of this.actors) if (v.alive && !v.down && Math.hypot(v.b.x - p.x, v.b.z - p.z) < 4.5 && Math.abs(v.b.y - p.y) < 3) this.better(v, 10, 30);
        }
        return;
      }
      case 'hurt': {
        const v = this.byId.get(a.id), by = this.byId.get(a.by);
        if (!v || !v.alive || v.air === 3 || this.over) return;
        if (v.npc && (a.w === 'squall' || a.w === 'fall')) return;
        if (by && by !== v && this.friends(by, v)) return;
        // a moment's grace on the way down, so one burst doesn't do both
        if (v.down && this.t - v.downT < 0.7) return;
        // bots go easier on each other, so the island isn't empty by the time you've found a rifle
        let d = a.d * (by?.bot && by !== v ? (v.bot ? this.pace() : this.ease) : 1);
        const had = v.sh;
        if (!a.true) {
          const s = Math.min(v.sh, d);
          v.sh -= s;
          d -= s;
        }
        v.hp = Math.max(0, v.hp - d);
        if (by && by !== v) by.dealt += a.d;
        if (by) (v.lastBy = by.id), (v.lastHurt = this.t);
        if (v.hide) this.apply({ t: 'wear', id: v.id, on: false });
        this.on({ t: 'vital', id: v.id, hp: v.hp, sh: v.sh, by: a.by, d: Math.round(a.d), head: a.head, broke: had > 0 && v.sh <= 0 });
        if (v.hp <= 0) {
          const k = a.by >= 0 && a.by !== v.id ? a.by : this.t - v.lastHurt < 12 ? v.lastBy : -1;
          if (!v.down && !v.npc && this.mates(v).some((q) => q.alive && !q.down)) this.apply({ t: 'down', id: v.id, by: k, w: a.w });
          else this.fell(v, v.down && v.downBy >= 0 ? v.downBy : k, a.w);
        }
        return;
      }
      case 'chest': {
        const c = this.chests.find((q) => q.id === a.id);
        if (!c || c.open || (c.lock && !this.byId.get(a.by)?.keys.includes(c.lock))) return;
        (c.open = true), c.lock && this.unlock(a.by, c.lock);
        this.on(a);
        this.spill(c);
        return;
      }
      case 'take': {
        const d = this.drops.get(a.id), who = this.byId.get(a.by);
        if (!d || !who?.alive) return;
        this.drops.delete(d.id);
        this.on(a);
        if (d.kind === 'f') { const F = FORAGE[d.item]; return this.better(who, F.hp, F.sh); }
        // (whoever opens the box is asked for its key here, so it's noted here too)
        if (d.kind === 'k' && !who.mine) who.keys.push(d.item);
        if (who.mine) this.gain(who, d);
        return;
      }
      case 'down': this.knock(a); break;
      case 'up': {
        const v = this.byId.get(a.id), by = this.byId.get(a.by);
        if (!v?.down || !v.alive || !by?.alive || !this.friends(v, by) || Math.hypot(v.b.x - by.b.x, v.b.z - by.b.z) > 6) return;
        this.stand(a);
        break;
      }
      case 'recall': {
        const by = this.byId.get(a.by);
        a.ids = a.ids.filter((q) => { const v = this.byId.get(q); return v && !v.alive && by && this.friends(v, by); });
        if (!a.ids.length) return;
        this.back(a);
        break;
      }
      case 'ping': this.mark(a); break;
      case 'ride': {
        const s = this.skiffs.find((q) => q.id === a.s), v = this.byId.get(a.id);
        if (!s || !v?.alive || v.down) return;
        // (already aboard: moving along the bench to an empty seat)
        if (s.seats.includes(a.id) && s.seats[a.seat] !== null) return;
        const n = s.seats[a.seat] === null ? a.seat : s.seats.indexOf(null);
        if (n < 0) return;
        a.seat = n;
        this.board(a);
        break;
      }
      case 'alight': this.off(a.id); break;
      case 'hitV': {
        const s = this.skiffs.find((q) => q.id === a.id);
        if (!s || s.hp <= 0) return;
        s.hp -= a.d;
        this.on(a);
        if (s.hp <= 0) this.wreck(s, a.by);
        return;
      }
      case 'drop':
        for (const d of a.d) {
          d.id = d.id || this.next++;
          this.lay(d, a);
        }
        break;
      case 'shell':
        a.s.id = this.next++;
        this.shells.push({ ...a.s, t: 0 });
        break;
      case 'vent':
        this.vents.push({ x: a.x, y: a.y, z: a.z, t: 14 });
        break;
      case 'heal': {
        const v = this.byId.get(a.id), I = ITEMS[a.item];
        if (!v?.alive) return;
        if (I.hp) v.hp = Math.max(v.hp, Math.min(I.hpMax!, v.hp + I.hp));
        if (I.sh) v.sh = Math.max(v.sh, Math.min(I.shMax!, v.sh + I.sh));
        this.on({ t: 'vital', id: v.id, hp: v.hp, sh: v.sh, by: -1, d: 0, head: false, broke: false });
        break;
      }
      case 'buy': {
        const s = this.shops.find((q) => q.p.id === a.id), v = this.byId.get(a.by);
        if (!s || !v?.alive) return;
        const o = this.offer(s), p = s.p;
        s.n++;
        this.on(a);
        return this.apply({ t: 'drop', d: [{ id: 0, x: p.x + Math.sin(p.yaw) * 1.3, y: this.w.solids.floorAt(p.x + Math.sin(p.yaw) * 1.3, p.z + Math.cos(p.yaw) * 1.3, p.y + 1.5, 0.05).y, z: p.z + Math.cos(p.yaw) * 1.3, kind: o.kind, item: o.item, tier: o.tier, n: o.n, mag: o.mag }], fromX: p.x, fromY: p.y + 1, fromZ: p.z });
      }
      case 'door': {
        const p = B.byId.get(a.id);
        if (!p || !leafOf(p) || !!p.open === a.on) return;
        B.swing(p, a.on);
        break;
      }
      case 'trap': {
        if (this.traps.length > 60) this.traps.shift();
        a.id = this.next++;
        this.setTrap(a);
        break;
      }
      case 'snap': { const q = this.traps.find((o) => o.id === a.id); if (!q) return; q.shut = this.t + 3.5; break; }
      case 'light': {
        const f = this.fires.find((q) => q.p.id === a.id);
        if (!f || f.till > this.t) return;
        f.till = this.t + 26;
        break;
      }
      case 'gust': this.gust(a.x, a.y, a.z); break;
      case 'wear': { const v = this.byId.get(a.id); if (!v?.alive) return; v.hide = a.on; break; }
      case 'cast': break;
      case 'land': {
        const v = this.byId.get(a.id);
        if (!v?.alive || Math.hypot(v.b.x - a.x, v.b.z - a.z) > 30) return;
        const q = this.r(), g = a.good ? 0.16 : 0, mk = (kind: Drop['kind'], item: string, tier: number, n: number, mag = 0) => ({ id: 0, x: v.b.x + Math.sin(v.yaw) * 0.9, y: v.b.y, z: v.b.z + Math.cos(v.yaw) * 0.9, kind, item, tier, n, mag });
        const w = this.rollWeapon(a.good ? 1.8 : 0.4);
        this.on(a);
        return this.apply({ t: 'drop', d: [q < 0.42 - g ? mk('i', 'sprat', 1, 1) : q < 0.72 - g ? mk('i', 'bream', 2, 1) : q < 0.86 - g * 0.5 ? mk('g', 'gold', 1, 15 + Math.floor(this.r() * 25)) : mk('w', w.id, w.tier, 1, w.mag)], fromX: a.x, fromY: 0.2, fromZ: a.z });
      }
      case 'flare': {
        const v = this.byId.get(a.id);
        if (!v?.alive) return;
        this.on(a);
        this.noise?.(a.x, a.z, 190, a.id, 'boom');
        return this.apply({ t: 'crate', x: a.x, y: a.y, z: a.z, id: 9000 + this.next++ });
      }
      case 'crate':
        this.chests.push({ id: a.id, x: a.x, y: a.y, z: a.z, yaw: 0, open: false, big: true, fall: 90 });
        break;
    }
    this.on(a);
  }
  /** a guest: the host says this happened */
  hear(a: Act) {
    const B = this.w.built;
    switch (a.t) {
      case 'place': { const p = B.place(a.k, a.i, a.j, a.l, a.r, a.m, a.by, a.v, a.id); if (p) this.seat(p); break; }
      case 'edit': { const p = B.byId.get(a.id); if (p) B.setVariant(p, a.v); break; }
      case 'mend': { const p = B.byId.get(a.id); if (p) B.mend(p); break; }
      case 'hitP': { const p = B.byId.get(a.id); if (p) B.damage(p, a.d, this.t); break; }
      case 'goneP': { const p = B.byId.get(a.id); if (p) B.destroy(p, a.fell); break; }
      case 'hitW': { const p = this.propById.get(a.id); if (p && !p.dead) (p.hp = Math.max(1, p.hp - a.d)), (p.shake = 1); break; }
      case 'goneW': { const p = this.propById.get(a.id); if (p) this.w.fellProp(p); break; }
      case 'well': { const v = this.byId.get(a.id); if (v) (v.hp = a.hp), (v.sh = a.sh); break; }
      case 'buy': { const s = this.shops.find((q) => q.p.id === a.id); if (s) s.n++; break; }
      case 'door': { const p = B.byId.get(a.id); if (p) B.swing(p, a.on); break; }
      case 'trap': this.setTrap(a); break;
      case 'snap': { const q = this.traps.find((o) => o.id === a.id); if (q) q.shut = this.t + 3.5; break; }
      case 'light': { const f = this.fires.find((q) => q.p.id === a.id); if (f) f.till = this.t + 26; break; }
      case 'gust': this.gust(a.x, a.y, a.z); break;
      case 'wear': { const v = this.byId.get(a.id); if (v) v.hide = a.on; break; }
      case 'vital': { const v = this.byId.get(a.id); if (v) (v.hp = a.hp), (v.sh = a.sh); break; }
      case 'elim': { const v = this.byId.get(a.id), by = this.byId.get(a.by); if (v) { v.hide = false; this.off(v.id); v.alive = v.down = false; v.place = a.place; if (a.out) for (const q of this.mates(v)) q.place = a.place; } if (by && by !== v) by.kills++; break; }
      case 'down': this.knock(a); break;
      case 'up': this.stand(a); break;
      case 'recall': this.back(a); break;
      case 'ping': this.mark(a); break;
      case 'ride': this.board(a); break;
      case 'alight': this.off(a.id); break;
      case 'hitV': { const s = this.skiffs.find((q) => q.id === a.id); if (s) s.hp = Math.max(1, s.hp - a.d); break; }
      case 'goneV': { const s = this.skiffs.find((q) => q.id === a.id); if (s) { for (const q of s.seats) if (q !== null) this.off(q); s.hp = 0; } this.skiffs = this.skiffs.filter((q) => q.id !== a.id); break; }
      case 'chest': { const c = this.chests.find((q) => q.id === a.id); if (c) (c.open = true), c.lock && this.unlock(a.by, c.lock); break; }
      case 'take': { const d = this.drops.get(a.id), who = this.byId.get(a.by); this.drops.delete(a.id); if (d && who?.mine) this.gain(who, d); break; }
      case 'drop': for (const d of a.d) this.lay(d, a); break;
      case 'shell': this.shells.push({ ...a.s, t: 0 }); break;
      case 'vent': this.vents.push({ x: a.x, y: a.y, z: a.z, t: 14 }); break;
      case 'crate': this.chests.push({ id: a.id, x: a.x, y: a.y, z: a.z, yaw: 0, open: false, big: true, fall: 90 }); break;
    }
    this.on(a);
  }
  private lay(d: Omit<Drop, 'vy' | 'rest' | 'born'>, a: { fromX?: number; fromY?: number; fromZ?: number }) {
    this.drops.set(d.id, { ...d, vy: a.fromX !== undefined ? 4 : 0, rest: a.fromX === undefined, born: this.t });
  }

  private knock(a: { id: number; by: number }) {
    const v = this.byId.get(a.id);
    if (!v) return;
    this.off(v.id);
    Object.assign(v, { down: true, downBy: a.by, downT: this.t, hp: 100, sh: 0, rope: null, hook: null, slide: 0, use: 0, reload: 0, swing: 0, aim: false, build: false, emote: '', lift: 0, lifting: 0, cur: 0 });
  }
  private stand(a: { id: number; by: number }) {
    const v = this.byId.get(a.id);
    if (v) (v.down = false), (v.hp = 30), (v.crouch = false);
  }
  /** rung back: down they come on a fresh kite */
  private back(a: { ids: number[]; by: number; x: number; y: number; z: number }) {
    a.ids.forEach((id, n) => {
      const v = this.byId.get(id);
      if (!v) return;
      Object.assign(v, { alive: true, down: false, hp: 100, sh: 0, air: 1, place: 0, cur: 1, flags: [], ai: null, net: null, rope: null, hook: null, ride: 0, emote: '', mantle: null, use: 0, reload: 0, swing: 0, lastHurt: -99, lastBy: -1, slots: [{ id: 'sandpiper', tier: 1, mag: 14, n: 1 }, null, null, null, null], mats: { wood: 50, stone: 0, metal: 0 } });
      Object.assign(v.ammo, { light: 56, heavy: 0, shell: 0, bolt: 0, pot: 0 });
      Object.assign(v.b, { x: a.x + n * 3, y: a.y + 115, z: a.z, vx: 0, vy: -10, vz: 0, ground: false });
    });
    const w = this.byId.get(a.by);
    if (w) w.flags = [];
  }
  private mark(a: { by: number; k: 'go' | 'foe' | 'loot'; x: number; y: number; z: number; n: string }) {
    this.pings = this.pings.filter((p) => p.by !== a.by || p.k !== a.k);
    this.pings.push({ by: a.by, k: a.k, x: a.x, y: a.y, z: a.z, n: a.n, t: this.t });
  }
  // ------------------------------------------------------------------------------- skiffs
  aboard(a: Actor): Skiff | null {
    return a.ride ? this.skiffs.find((s) => s.id === a.ride) ?? null : null;
  }
  private board(a: { id: number; s: number; seat: number }) {
    const s = this.skiffs.find((q) => q.id === a.s), v = this.byId.get(a.id);
    if (!s || !v) return;
    s.seats = s.seats.map((q) => (q === v.id ? null : q));
    s.seats[a.seat] = v.id;
    s.net = null;
    Object.assign(v, { ride: s.id, seat: a.seat, rope: null, hook: null, slide: 0, build: false, emote: '', crouch: false, mantle: null, use: 0 });
  }
  private off(id: number) {
    const v = this.byId.get(id);
    if (!v?.ride) return;
    const s = this.aboard(v);
    if (s) {
      s.seats = s.seats.map((q) => (q === id ? null : q));
      // over the side, where there's room
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
      for (const [x, z] of [[-1.9, 0], [1.9, 0], [0, -3], [0, 3.2], [0, 0]]) {
        const px = s.b.x + x * c + z * n, pz = s.b.z + z * c - x * n, y = this.w.solids.floorAt(px, pz, s.b.y + 1, 0.2).y;
        if ((x || z) && !this.w.solids.clear(px, y, pz, 0.35, 1.7)) continue;
        Object.assign(v.b, { x: px, z: pz, y: Math.max(y, s.b.y - 0.3) + (x || z ? 0 : 1) });
        break;
      }
      (v.b.vx = s.b.vx * 0.6), (v.b.vz = s.b.vz * 0.6), (v.b.vy = 2), (v.b.ground = false), (v.fallTop = v.b.y);
    }
    v.ride = 0;
  }
  private wreck(s: Skiff, by: number) {
    for (const q of [...s.seats]) if (q !== null) this.apply({ t: 'alight', id: q });
    this.skiffs = this.skiffs.filter((q) => q !== s);
    this.on({ t: 'goneV', id: s.id });
    this.boom(s.b.x, s.b.y + 0.4, s.b.z, 4.4, 55, by, 160);
  }
  private steer(a: Actor, s: Skiff, i: Input, dt: number) {
    const b = s.b, was = Math.hypot(b.vx, b.vz), vx = b.vx, vz = b.vz, hit = sail(s, this.w.solids, this.w.isl, dt, i);
    if (hit > 7) {
      // through fences and saplings; off anything stouter
      const seen = new Set<unknown>();
      this.w.solids.near(b.x + (vx / (was || 1)) * 1.1, b.z + (vz / (was || 1)) * 1.1, 1.3, (q) => {
        if (q.ref && !q.soft && !seen.has(q.ref) && q.y1 > b.y + 0.3 && q.y0 < b.y + 1.6) seen.add(q.ref);
      });
      for (const q of seen as Set<Piece | Prop>) 'key' in q ? this.act({ t: 'hitP', id: q.id, d: Math.round(hit * 14), by: a.id }) : this.act({ t: 'hitW', id: q.id, d: Math.round(hit * 26), by: a.id });
      this.act({ t: 'hitV', id: s.id, d: Math.round(hit * 2.2), by: -1 });
      this.step?.(a, 'bump', clamp(hit / 20, 0.2, 1));
    }
    if (was > 8) for (const v of this.actors) {
      if (!v.alive || v.ride || v.air || this.friends(a, v) || Math.min(Math.hypot(v.b.x - b.x, v.b.z - b.z), Math.hypot(v.b.x - b.x - Math.sin(s.yaw) * 1.4, v.b.z - b.z - Math.cos(s.yaw) * 1.4)) > 1.35 || Math.abs(v.b.y - b.y) > 1.6 || this.t - (s.bump.get(v.id) ?? -9) < 1) continue;
      s.bump.set(v.id, this.t);
      this.act({ t: 'hurt', id: v.id, d: Math.round(Math.min(was, 30) * 2), by: a.id, head: false, w: 'skiff' });
      if (v.mine) (v.b.vx = vx * 0.9), (v.b.vz = vz * 0.9), (v.b.vy = 6), (v.b.ground = false), (v.fling = 0.6);
    }
  }
  /** which skiff a ray meets */
  private hull(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, not: number): { t: number; s: Skiff } | null {
    let best = max, who: Skiff | null = null;
    for (const s of this.skiffs) {
      if (s.id === not) continue;
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw), px = ox - s.b.x, pz = oz - s.b.z, o = [px * c - pz * n, oy - s.b.y, px * n + pz * c], d = [dx * c - dz * n, dy, dx * n + dz * c], lo = [-1, -0.4, -2.3], hi = [1, 0.66, 2.4];
      let a = 0, b = best;
      for (let k = 0; k < 3; k++) {
        const i = 1 / (d[k] || 1e-9), t0 = (lo[k] - o[k]) * i, t1 = (hi[k] - o[k]) * i;
        a = Math.max(a, Math.min(t0, t1));
        b = Math.min(b, Math.max(t0, t1));
      }
      if (a < b && a > 0) (best = a), (who = s);
    }
    return who ? { t: best, s: who } : null;
  }
  private fell(v: Actor, by: number, w: string) {
    this.off(v.id);
    v.alive = v.down = false;
    const left = this.left, mates = this.mates(v), out = !mates.some((q) => q.alive);
    v.place = this.teamsLeft + 1;
    if (out) for (const q of mates) q.place = v.place;
    const k = this.byId.get(by);
    if (k && k !== v) {
      if (!v.npc) k.kills++;
      if (k.bot) (k.hp = Math.min(100, k.hp + 25)), (k.sh = Math.min(100, k.sh + 25));
    }
    // their things, in a ring where they stood
    const d: Omit<Drop, 'vy' | 'rest' | 'born'>[] = [];
    const add = (kind: Drop['kind'], item: string, tier: number, n: number, mag = 0) => n > 0 && d.push({ id: 0, x: 0, y: 0, z: 0, kind, item, tier, n, mag });
    const P = v.bag ?? v;
    for (const s of P.slots) if (s) add(WEAPONS[s.id] ? 'w' : 'i', s.id, s.tier, s.n, s.mag);
    for (const k2 of Object.keys(P.ammo) as AmmoT[]) add('a', k2, 0, v.bot ? Math.min(60, Math.ceil(P.ammo[k2])) : P.ammo[k2]);
    for (const m of ['wood', 'stone', 'metal'] as Mat[]) add('m', m, 0, Math.min(P.mats[m], v.bot ? 60 : 500));
    if (v.gold || P.gold) add('g', 'gold', 1, Math.max(v.gold, P.gold ?? 0) + (v.npc ? 0 : 10));
    for (const q of v.keys) add('k', q, 4, 1);
    v.gold = 0;
    v.keys = [];
    v.hide = false;
    // and something to ring them back with
    if (!v.npc && mates.some((q) => q.alive && !q.down)) add('p', String(v.id), 4, 1);
    v.bag = null;
    this.scatter(d, v.b.x, v.b.y + 0.8, v.b.z);
    for (const k2 of v.slots.keys()) v.slots[k2] = null;
    this.on({ t: 'elim', id: v.id, by, w, left, place: v.place, out });
    // nobody left standing to help the fallen up
    if (!mates.some((q) => q.alive && !q.down)) for (const q of mates) if (q.alive) this.fell(q, q.downBy, w);
  }
  private scatter(d: Omit<Drop, 'vy' | 'rest' | 'born'>[], x: number, y: number, z: number, yaw?: number) {
    d.forEach((q, i) => {
      let a = (i / Math.max(1, d.length)) * 6.283 + this.r(), R = 1.1 + (i % 3) * 0.35;
      if (yaw !== undefined) (a = yaw + (i - (d.length - 1) / 2) * 0.55), (R = 1.25 + (i % 2) * 0.35);
      let px = x + Math.sin(a) * R, pz = z + Math.cos(a) * R;
      // not through a wall
      if (!this.w.solids.sees(x, y + 0.3, z, px, y + 0.3, pz)) (px = x + Math.sin(a) * 0.35), (pz = z + Math.cos(a) * 0.35);
      q.x = px;
      q.z = pz;
      q.y = this.w.solids.floorAt(px, pz, y + 0.5, 0.05).y;
    });
    if (d.length) this.apply({ t: 'drop', d, fromX: x, fromY: y, fromZ: z });
  }
  private rollWeapon(boost = 0): { id: string; tier: number; mag: number } {
    const r = this.r, q = r() - boost * 0.25, tier = q > 0.58 ? 0 : q > 0.3 ? 1 : q > 0.12 ? 2 : q > 0.035 ? 3 : 4;
    const pool = (['kestrel', 'kestrel', 'kestrel', 'petrel', 'petrel', 'petrel', 'broadside', 'broadside', 'sweeper', 'sweeper', 'sandpiper', 'curlew', 'curlew', 'bosun', 'harrier', 'thresher', 'gannet', 'longsight', 'longsight', 'lobber'] as const).filter((w) => WEAPONS[w].tiers[0] <= tier && WEAPONS[w].tiers[1] >= tier);
    const id = pick(r, pool);
    return { id, tier, mag: WEAPONS[id].mag };
  }
  private rollItem(): { id: string; n: number } {
    const q = this.r(), id = q < 0.22 ? 'wraps' : q < 0.47 ? 'dram' : q < 0.63 ? 'tonic' : q < 0.69 ? 'broth' : q < 0.75 ? 'jar' : q < 0.775 ? 'spring' : q < 0.79 ? 'thorn' : q < 0.81 ? 'gale' : q < 0.84 ? 'bush' : q < 0.87 ? 'rod' : q < 0.9 ? 'updraft' : q < 0.94 ? 'grapnel' : q < 0.975 ? 'nest' : q < 0.989 ? 'flare' : 'flagon';
    return { id, n: ITEMS[id].drop };
  }
  private spill(c: Chest) {
    const d: Omit<Drop, 'vy' | 'rest' | 'born'>[] = [], mk = (kind: Drop['kind'], item: string, tier: number, n: number, mag = 0) => d.push({ id: 0, x: 0, y: 0, z: 0, kind, item, tier, n, mag });
    const w = this.rollWeapon(c.big ? 3.4 : 0.7), A = WEAPONS[w.id].ammo;
    mk('w', w.id, w.tier, 1, w.mag);
    mk('a', A, 0, AMMO[A].give * (c.big ? 3 : 2));
    const i = this.rollItem();
    mk('i', i.id, ITEMS[i.id].tier, i.n);
    if (c.big) {
      const w2 = this.rollWeapon(3.4);
      mk('w', w2.id, w2.tier, 1, w2.mag);
      mk('i', 'tonic', 2, 2);
      if (this.r() < 0.35) mk('i', 'flagon', 4, 1);
    }
    mk('m', pick(this.r, ['wood', 'stone', 'metal']), 0, c.big ? 100 : 30);
    if (c.lock) for (let n = 0; n < 2; n++) { const q = this.rollWeapon(2.9); mk('w', q.id, Math.max(2, Math.min(q.tier, WEAPONS[q.id].tiers[1])), 1, q.mag); }
    if (c.lock) mk('i', 'tonic', 2, 2), mk('i', 'flare', 4, 1), mk('i', 'flagon', 4, 1);
    if (c.lock || c.big || this.r() < 0.6) mk('g', 'gold', 1, c.lock ? 150 : c.big ? 60 : 10 + Math.floor(this.r() * 20));
    this.scatter(d, c.x, c.y + 0.5, c.z, c.yaw);
  }
  /** what's lying about before anyone lands */
  layGround() {
    const d: Omit<Drop, 'vy' | 'rest' | 'born'>[] = [];
    for (const s of this.w.isl.loot) {
      const q = this.r();
      if (q < 0.16) continue;
      const at = (dx: number, dz: number) => ({ id: 0, x: s.x + dx, y: s.y, z: s.z + dz });
      if (q < 0.58) {
        const w = this.rollWeapon(), A = WEAPONS[w.id].ammo;
        d.push({ ...at(0, 0), kind: 'w', item: w.id, tier: w.tier, n: 1, mag: w.mag }, { ...at(0.8, 0.3), kind: 'a', item: A, tier: 0, n: AMMO[A].give, mag: 0 });
      } else if (q < 0.82) {
        const i = this.rollItem();
        d.push({ ...at(0, 0), kind: 'i', item: i.id, tier: ITEMS[i.id].tier, n: i.n, mag: 0 });
      } else if (q < 0.92) d.push({ ...at(0, 0), kind: 'a', item: pick(this.r, ['light', 'shell', 'light', 'heavy']), tier: 0, n: 14, mag: 0 });
      else d.push({ ...at(0, 0), kind: 'm', item: pick(this.r, ['wood', 'stone', 'metal']), tier: 0, n: 30, mag: 0 });
    }
    for (const f of this.w.isl.forage) if (this.r() < 0.8) d.push({ id: 0, x: f.x, y: f.y, z: f.z, kind: 'f', item: f.k, tier: 0, n: 1, mag: 0 });
    // a rod by the water at each landing
    for (const s of this.shoals.slice(-2)) d.push({ id: 0, x: s.x - 22, y: this.w.isl.heightAt(s.x - 22, s.z), z: s.z, kind: 'i', item: 'rod', tier: 1, n: 1, mag: 0 });
    this.apply({ t: 'drop', d });
  }
  private setTrap(a: { k: 'spring' | 'thorn'; x: number; y: number; z: number; by: number; id: number }) {
    this.traps.push({ id: a.id, k: a.k, x: a.x, y: a.y, z: a.z, by: a.by, till: this.t + 150, shut: 0 });
  }
  /** walking into a shut door: bots put a hand out, and anybody at a run goes straight through */
  private shoulder(a: Actor, run: boolean) {
    if (a.b.wall <= 0 || (!a.bot && !run) || a.ride) return;
    let p: Piece | null = null;
    this.w.solids.near(a.b.x, a.b.z, 0.75, (s) => { if (s.door && s.y1 > a.b.y + 0.4 && s.y0 < a.b.y + 1.2) p = s.ref as Piece; });
    if (p && this.t - this.knocked > 0.05) (this.knocked = this.t), this.act({ t: 'door', id: (p as Piece).id, on: true, by: a.id });
  }
  private knocked = -1;
  /** a key turns once */
  private unlock(by: number, k: string) {
    const v = this.byId.get(by), i = v ? v.keys.indexOf(k) : -1;
    if (i >= 0) v!.keys.splice(i, 1);
  }
  /** a little health, a little shield, quietly */
  better(v: Actor, hp: number, sh: number) {
    const a = Math.max(v.hp, Math.min(100, v.hp + hp)), b = Math.max(v.sh, Math.min(100, v.sh + sh));
    if (a === v.hp && b === v.sh) return;
    v.hp = a;
    v.sh = b;
    this.on({ t: 'well', id: v.id, hp: Math.round(a * 10) / 10, sh: Math.round(b * 10) / 10 });
  }
  /** everybody near is thrown clear, unhurt, and lands lightly */
  private gust(x: number, y: number, z: number) {
    for (const a of this.actors) {
      if (!a.mine || !a.alive || a.air === 3 || a.down || a.ride || a.npc === 2) continue;
      const dx = a.b.x - x, dy = a.b.y + 0.9 - y, dz = a.b.z - z, d = Math.hypot(dx, dy, dz);
      if (d > 6.5) continue;
      const k = 21 * (1 - d / 14), h = Math.hypot(dx, dz) || 1;
      a.b.vx = (dx / h) * k;
      a.b.vz = (dz / h) * k;
      a.b.vy = 11.5;
      a.b.ground = false;
      a.fling = 1.5;
      a.soft = true;
      a.fallTop = a.b.y;
    }
  }

  /** would this go in someone's pockets, and where */
  fits(a: Actor, d: Drop): boolean {
    if (d.kind === 'a') return a.ammo[d.item as AmmoT] < AMMO[d.item as AmmoT].max;
    if (d.kind === 'm') return a.mats[d.item as Mat] < 999;
    if (d.kind === 'g' || d.kind === 'k') return true;
    if (d.kind === 'f') { const F = FORAGE[d.item]; return (F.hp > 0 && a.hp < 100) || (F.sh > 0 && a.sh < 100); }
    if (d.kind === 'p') return this.friends(a, this.byId.get(+d.item) ?? a);
    if (d.kind === 'i' && a.slots.some((s) => s?.id === d.item && s.n < ITEMS[d.item].stack)) return true;
    return a.slots.some((s) => !s);
  }
  private gain(a: Actor, d: Drop) {
    if (d.kind === 'a') a.ammo[d.item as AmmoT] = Math.min(AMMO[d.item as AmmoT].max, a.ammo[d.item as AmmoT] + d.n);
    else if (d.kind === 'm') a.mats[d.item as Mat] = Math.min(999, a.mats[d.item as Mat] + d.n);
    else if (d.kind === 'p') a.flags.push(+d.item);
    else if (d.kind === 'f') return;
    else if (d.kind === 'g') a.gold = Math.min(999, a.gold + d.n);
    else if (d.kind === 'k') a.keys.push(d.item);
    else {
      let n = d.n;
      if (d.kind === 'i') {
        const s = a.slots.find((q) => q?.id === d.item && q.n < ITEMS[d.item].stack);
        if (s) {
          const k = Math.min(n, ITEMS[d.item].stack - s.n);
          s.n += k;
          n -= k;
        }
      }
      if (n > 0) {
        let i = a.slots.findIndex((s) => !s);
        if (i < 0) {
          // swap with what's in hand
          i = a.cur ? a.cur - 1 : 0;
          this.put(a, i);
        }
        a.slots[i] = { id: d.item, tier: d.tier, mag: d.mag, n: d.kind === 'w' ? 1 : n };
        if (!a.bot && d.kind === 'w' && (a.cur === 0 || a.cur === i + 1) && !a.build) (a.cur = i + 1), (a.draw = 0.3);
      }
    }
    this.step?.(a, 'gain', 1);
  }
  /** drop a slot on the ground in front */
  put(a: Actor, i: number) {
    const s = a.slots[i];
    if (!s) return;
    a.slots[i] = null;
    const x = a.b.x + Math.sin(a.yaw) * 1.1, z = a.b.z + Math.cos(a.yaw) * 1.1, y = this.w.solids.floorAt(x, z, a.b.y + 1, 0.05).y;
    this.act({ t: 'drop', d: [{ id: 0, x, y, z, kind: WEAPONS[s.id] ? 'w' : 'i', item: s.id, tier: s.tier, n: s.n, mag: s.mag }], fromX: a.b.x, fromY: a.b.y + 1, fromZ: a.b.z });
  }
  select(a: Actor, n: number) {
    if (n === a.cur && !a.build) return;
    if (n > 0 && !a.slots[n - 1]) return;
    a.cur = n;
    a.aim = a.build = false;
    a.reload = a.use = 0;
    a.draw = 0.28;
    a.bloom = 0;
    a.emote = '';
  }

  // ------------------------------------------------------------------------------- bodies in motion
  move(a: Actor, i: Input, dt: number) {
    const b = a.b, S = this.w.solids;
    a.yaw = i.yaw;
    a.pitch = i.pitch;
    if (a.air === 3) {
      const f = this.ferryAt();
      b.x = f.x;
      b.y = f.y - 3;
      b.z = f.z;
      b.vx = (this.ferry.x1 - this.ferry.x0) / this.ferry.dur;
      b.vz = (this.ferry.z1 - this.ferry.z0) / this.ferry.dur;
      if ((i.jump && !a.jumpHeld && f.u > 0.06) || f.u > 0.95) (a.air = 1), (b.vy = -4), (b.y -= 4), this.step?.(a, 'leap', 1);
      a.jumpHeld = i.jump;
      return;
    }
    if (a.ride) {
      const s = this.aboard(a);
      if (!s) return void (a.ride = 0);
      if (a.seat === 0) this.steer(a, s, i, dt);
      const p = seatAt(s, a.seat);
      Object.assign(b, { x: p[0], y: p[1], z: p[2], vx: s.b.vx, vz: s.b.vz, vy: 0, ground: true, on: null, h: 1.4 });
      a.jumpHeld = i.jump;
      a.fallTop = b.y;
      const G2 = WEAPONS[a.held];
      a.aim = i.aim && !!G2 && a.seat > 0 && a.reload <= 0;
      return;
    }
    if (a.rope) {
      const q = a.rope, R = this.w.ways.ropes[q.r];
      q.v = lerp(q.v, 19, 1 - Math.exp(-1.6 * dt));
      q.u += (q.d * q.v * dt) / R.len;
      const p = ropeAt(R, clamp(q.u)), hx = ((R.bx - R.ax) / R.len) * q.d, hz = ((R.bz - R.az) / R.len) * q.d;
      Object.assign(b, { x: p[0], y: p[1] - 2.15, z: p[2], vx: hx * q.v, vz: hz * q.v, vy: 0, ground: false, on: null });
      a.fallTop = b.y;
      if ((i.jump && !a.jumpHeld) || q.u < 0.012 || q.u > 0.988) ((a.rope = null), (a.soft = true)), (b.vy = 3), (a.fling = 1.2), this.step?.(a, 'jump', 1);
      a.jumpHeld = i.jump;
      const G2 = WEAPONS[a.held];
      a.aim = i.aim && !!G2 && a.reload <= 0;
      return;
    }
    if (a.rail) {
      // on the switchback: it carries them round, faster downhill; jump to leave it, at whatever speed they'd got to
      const q = a.rail, l = this.w.ways.rail, n = l.length, at = (u: number) => { const k = Math.floor(u), f = u - k, p = l[((k % n) + n) % n], r = l[(((k + 1) % n) + n) % n]; return [lerp(p.x, r.x, f), lerp(p.y, r.y, f), lerp(p.z, r.z, f)]; };
      const p0 = at(q.u), ah = at(q.u + q.d * 0.5), len = Math.hypot(ah[0] - p0[0], ah[1] - p0[1], ah[2] - p0[2]) || 0.1, slope = (ah[1] - p0[1]) / len;
      q.v = clamp(q.v + (-slope * 17 + (16 - q.v) * 0.45) * dt, 9, 30);
      q.u += (q.d * 0.5 * q.v * dt) / len;
      const p = at(q.u), h = Math.hypot(ah[0] - p0[0], ah[2] - p0[2]) || 1;
      Object.assign(b, { x: p[0], y: p[1], z: p[2], vx: ((ah[0] - p0[0]) / h) * q.v, vz: ((ah[2] - p0[2]) / h) * q.v, vy: 0, ground: true, on: null });
      a.crouch = true;
      a.fallTop = b.y;
      if ((i.jump && !a.jumpHeld) || a.down) (a.rail = null), (a.railT = this.t + 0.7), (b.vy = 8.5), (b.ground = false), (a.soft = true), (a.fling = 1.2), this.step?.(a, 'jump', 1);
      a.jumpHeld = i.jump;
      const G3 = WEAPONS[a.held];
      a.aim = i.aim && !!G3 && a.reload <= 0;
      return;
    }
    if (!a.bot && !a.down && !i.crouch && !a.build && b.vy < 1 && this.t > a.railT) {
      const k = this.w.ways.onRail(b.x, b.y, b.z);
      if (k >= 0) {
        const l = this.w.ways.rail, r = l[(k + 1) % l.length], along = (r.x - l[k].x) * (Math.hypot(b.vx, b.vz) > 1 ? b.vx : Math.sin(a.yaw)) + (r.z - l[k].z) * (Math.hypot(b.vx, b.vz) > 1 ? b.vz : Math.cos(a.yaw));
        a.rail = { u: k, d: along < 0 ? -1 : 1, v: Math.max(9, Math.hypot(b.vx, b.vz)) };
        a.slide = 0;
        this.step?.(a, 'rail', 1);
        return;
      }
    }
    a.fling = Math.max(0, a.fling - dt);
    if (a.down) i = { ...i, sprint: false, crouch: false, jump: false, aim: false, fire: false };
    if (a.hook) {
      const h = a.hook, dx = h.x - b.x, dy = h.y - b.y - 1, dz = h.z - b.z, d = Math.hypot(dx, dy, dz) || 1, v = 27;
      h.t += dt;
      const k = 1 - Math.exp(-9 * dt);
      b.vx = lerp(b.vx, (dx / d) * v, k);
      b.vy = lerp(b.vy, (dy / d) * v, k);
      b.vz = lerp(b.vz, (dz / d) * v, k);
      b.ground = false;
      this.w.solids.move(b, dt, 0.4);
      a.fallTop = b.y;
      if (d < 2 || h.t > 2.4 || (i.jump && !a.jumpHeld) || (h.t > 0.35 && Math.hypot(b.vx, b.vy, b.vz) < 4)) (a.hook = null), (a.fling = 1.3), (b.vy = Math.max(b.vy, 6.5)), (b.ground = false);
      a.jumpHeld = i.jump;
      return;
    }
    const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), wx = sn * i.mz - cs * i.mx, wz = cs * i.mz + sn * i.mx, l = Math.hypot(wx, wz), nx = l > 0.01 ? wx / l : 0, nz = l > 0.01 ? wz / l : 0, m = Math.min(1, l);
    if (a.air) {
      const land = S.isl.heightAt(b.x, b.z), hgt = b.y - Math.max(0, land);
      if (a.air === 1) {
        const dive = clamp(-i.pitch / 1.1, 0, 1), top = lerp(13, 21, 1 - dive) * m;
        b.vx = lerp(b.vx, nx * top, 1 - Math.exp(-1.6 * dt));
        b.vz = lerp(b.vz, nz * top, 1 - Math.exp(-1.6 * dt));
        b.vy = lerp(b.vy, -lerp(25, 40, dive), 1 - Math.exp(-1.2 * dt));
        if (hgt < 44 || (i.jump && !a.jumpHeld && hgt < 130)) (a.air = 2), this.step?.(a, 'kite', 1);
      } else {
        const top = 12.5 * m;
        b.vx = lerp(b.vx, nx * top, 1 - Math.exp(-2 * dt));
        b.vz = lerp(b.vz, nz * top, 1 - Math.exp(-2 * dt));
        b.vy = lerp(b.vy, -5.2, 1 - Math.exp(-2.6 * dt));
        if (i.jump && !a.jumpHeld && hgt > 50) (a.air = 1), this.step?.(a, 'cut', 1);
      }
      a.jumpHeld = i.jump;
      b.ground = false;
      S.move(b, dt, 0.4);
      if (b.ground || b.y < -0.9) {
        a.air = 0;
        a.fallTop = b.y;
        b.vx *= 0.5;
        b.vz *= 0.5;
        this.step?.(a, 'land', 0.6);
      }
      return;
    }
    if (a.mantle) {
      const q = a.mantle;
      q.t += dt / 0.34;
      const u = Math.min(1, q.t), up = sstep(0, 0.6, u), on = sstep(0.4, 1, u);
      b.x = lerp(q.fx, q.x, on);
      b.z = lerp(q.fz, q.z, on);
      b.y = lerp(q.fy, q.y, up);
      b.vx = b.vy = b.vz = 0;
      if (u >= 1) (a.mantle = null), (b.ground = true), (a.fallTop = b.y);
      return;
    }
    const wet = S.isl.heightAt(b.x, b.z) < -0.95 && b.y < -0.5;
    a.swim = wet && !b.on;
    const W = WEAPONS[a.held], busy = a.use > 0;
    a.aim = i.aim && !!W && !a.build && !a.swim && a.reload <= 0;
    const back = i.mz < -0.1;
    const sprint = i.sprint && !a.aim && !back && m > 0.5 && a.stamina > 0.02 && !i.crouch && !busy && !a.swim;
    a.stamina = clamp(a.stamina + (sprint ? -dt / 7.5 : dt / 5));
    // a slide: crouch at a run
    if (i.crouch && !a.crouch && b.ground && Math.hypot(b.vx, b.vz) > 5.6 && a.slide <= 0) {
      a.slide = 0.85;
      const v = Math.hypot(b.vx, b.vz), k = Math.max(9.6, v * 1.18) / v;
      b.vx *= k;
      b.vz *= k;
      this.step?.(a, 'slide', 1);
    }
    a.crouch = i.crouch && !a.swim;
    b.h = a.slide > 0 || a.down ? 1.0 : a.crouch ? 1.3 : 1.8;
    if (a.slide > 0) {
      const down = S.isl.heightAt(b.x, b.z) - S.isl.heightAt(b.x + nx * 0.8, b.z + nz * 0.8);
      a.slide -= dt * (down > 0.25 ? 0.2 : 1);
      const f = Math.exp(-(down > 0.25 ? -0.35 : 1.15) * dt);
      b.vx *= f;
      b.vz *= f;
      if (!i.crouch || Math.hypot(b.vx, b.vz) < 3.2 || (i.jump && !a.jumpHeld)) a.slide = 0;
    } else {
      const top = (a.down ? 1.5 : a.lift > 0 ? 0 : a.swim ? 3.4 : a.crouch ? 3.1 : a.aim ? 4.1 : busy ? 3.6 : sprint ? 8.3 : back ? 5.2 : 6.3) * (b.ground && !b.on && S.isl.waterAt(b.x, b.z) > b.y + 0.2 ? 0.86 : 1) * m, k = b.ground || a.swim ? (m > 0.01 ? 13 : 15) : a.fling > 0 ? 0.7 : 3.2;
      b.vx = lerp(b.vx, nx * top, 1 - Math.exp(-k * dt));
      b.vz = lerp(b.vz, nz * top, 1 - Math.exp(-k * dt));
    }
    if (i.jump && !a.jumpHeld) {
      if (b.ground || a.swim) {
        b.vy = a.swim ? 5.5 : 8.2;
        b.ground = false;
        a.fallTop = b.y;
        a.emote = '';
        this.step?.(a, 'jump', 1);
      }
    }
    // up and over a ledge, pushing into it
    if (m > 0.4 && b.wall > 0.6 && (!b.ground || i.jump) && b.vy < 6.5) {
      const hx = b.x + nx * 0.85, hz = b.z + nz * 0.85, f = S.floorAt(hx, hz, b.y + 2.35, 0.1);
      if (f.y > b.y + 0.55 && f.y - b.y < 2.35 && S.clear(hx, f.y, hz, 0.3, 1.5) && S.clear(b.x, f.y, b.z, 0.2, 1.2)) {
        a.mantle = { t: 0, x: hx, y: f.y, z: hz, fx: b.x, fy: b.y, fz: b.z };
        this.step?.(a, 'mantle', 1);
      }
    }
    a.jumpHeld = i.jump;
    this.shoulder(a, i.sprint && i.mz > 0.5);
    for (const q of this.traps)
      if (q.k === 'spring' && b.vy < 1 && (b.x - q.x) ** 2 + (b.z - q.z) ** 2 < 1.7 && Math.abs(b.y - q.y) < 0.5) {
        b.vy = i.crouch ? 13 : 17.5;
        b.ground = false;
        a.soft = true;
        a.slide = 0;
        a.fallTop = b.y;
        this.step?.(a, 'boing', 1);
      }
    for (const s of this.springs)
      if (b.vy < 1 && (b.x - s.x) ** 2 + (b.z - s.z) ** 2 < 1.9 && b.y > s.y + 0.2 && b.y < s.y + 1) {
        b.vy = i.crouch ? 14 : 20;
        b.ground = false;
        a.soft = true;
        a.slide = 0;
        a.fallTop = b.y;
        this.step?.(a, 'boing', 1);
      }
    for (const v of this.vents)
      if ((b.x - v.x) ** 2 + (b.z - v.z) ** 2 < 5.5 && b.y < v.y + 30 && b.y > v.y - 2) {
        b.vy = Math.max(b.vy, 23);
        b.ground = false;
        if (b.y > v.y + 12) (a.air = 2), (b.vy = 8), this.step?.(a, 'kite', 1);
        return void S.move(b, dt);
      }
    // a cap throws you off it (crouch, and it lets you be)
    if (b.ground && !i.crouch && !a.ride && b.vy < 1) { const q = b.on?.ref as Prop | null; if (q && typeof q === 'object' && 't' in q && typeof q.t === 'string' && /^shroom[ABC]$/.test(q.t)) (b.vy = 12.5), (b.ground = false), (a.soft = true), (a.fallTop = b.y), this.step?.(a, 'boing', 1); }
    for (const v of S.isl.lifts)
      if ((b.x - v.x) ** 2 + (b.z - v.z) ** 2 < v.r * v.r && b.y < v.y1 && b.y > v.y0 - 1.5 && !i.crouch) {
        // up you go, faster the longer it is, and out over the top with a little to spare
        if (b.ground) this.step?.(a, 'kite', 1);
        b.vy = lerp(b.vy, b.y > v.y1 - 2.5 ? 7 : clamp((v.y1 - v.y0) * 0.55, 11, 24), 1 - Math.exp(-7 * dt));
        b.vx *= Math.exp(-1.2 * dt); b.vz *= Math.exp(-1.2 * dt);
        b.ground = false; b.y += 0.02;
        a.soft = true; a.slide = 0; a.fallTop = b.y;
        return void S.move(b, dt);
      }
    // fire underfoot: it burns, and nobody stands in it for long
    if (a.mine !== false && b.y < 75) {
      let hot = S.isl.lava.some((q) => (b.x - q.x) ** 2 + (b.z - q.z) ** 2 < q.r * q.r && b.y < q.y + 0.4);
      if (!hot && b.ground) for (const L of S.isl.flows) if (Math.hypot(b.x - S.isl.lava[0].x, b.z - S.isl.lava[0].z) < 132) for (const q of L) if ((b.x - q.x) ** 2 + (b.z - q.z) ** 2 < 5.6 && Math.abs(b.y - q.y) < 1.2) { hot = true; break; }
      if (hot) { b.vy = 11; b.ground = false; a.soft = true; a.fallTop = b.y; if (this.t - (a.burnt ?? -9) > 0.4) (a.burnt = this.t), this.act({ t: 'hurt', id: a.id, d: a.bot ? 2 : 8, by: -1, head: false, w: 'fire', true: true }); }
    }
    if (a.swim) {
      b.vy = lerp(b.vy, (-1.15 - b.y) * 5, 1 - Math.exp(-8 * dt));
      if (i.jump) b.vy = Math.max(b.vy, 2);
      a.fallTop = b.y;
    } else if (!b.ground) {
      // over the crater things fall as if they'd half forgotten how
      const light = S.isl.floaty.some((q) => (b.x - q.x) ** 2 + (b.z - q.z) ** 2 < q.r * q.r && b.y < q.y);
      b.vy = Math.max(light ? -12 : -46, b.vy - (light ? 7 : 21.5) * dt);
      if (light) a.soft = true;
    }
    const wasG = b.ground, vy = b.vy;
    if (b.ground) a.fallTop = b.y;
    else a.fallTop = Math.max(a.fallTop, b.y);
    S.move(b, dt);
    if (!wasG && b.ground) {
      const fell = a.fallTop - b.y;
      this.step?.(a, 'land', clamp(-vy / 16, 0.1, 1));
      if (a.soft) a.soft = false;
      else if (fell > 10) this.act({ t: 'hurt', id: a.id, d: Math.round(((fell - 10) * 7 + 10) * (a.bot ? 0.45 : 1)), by: -1, head: false, w: 'fall', true: true });
      a.fallTop = b.y;
    } else if (wasG && !b.ground) a.fallTop = b.y;
    // long drops: the kite opens on its own
    if (!b.ground && a.fallTop - b.y > 14 && b.y - S.isl.heightAt(b.x, b.z) > 24 && b.vy < -20) (a.air = 2), this.step?.(a, 'kite', 1);
  }

  // ------------------------------------------------------------------------------- hands
  /** firing, swinging, reloading, drinking. `from`/`dir`: where the shot starts looking (the camera, for the player) */
  hands(a: Actor, i: Input, dt: number, from?: [number, number, number], dir?: [number, number, number]) {
    a.cool = Math.max(0, a.cool - dt);
    a.draw = Math.max(0, a.draw - dt);
    const moved = Math.hypot(a.b.vx, a.b.vz);
    const W = WEAPONS[a.held], s = a.slot, I = s && ITEMS[s.id];
    if (!W?.burst || a.reload > 0) a.burst = 0;
    if (W) a.bloom = Math.max(0, a.bloom - dt * (W.auto ? 3.6 : 2.5));
    if (a.air || a.mantle || a.swim || a.build || a.down || a.lift > 0 || (a.ride && a.seat === 0)) {
      a.use = a.swing = a.burst = 0;
      a.fireHeld = i.fire;
      return;
    }
    if (i.fire || i.aim) a.emote = '';
    if (a.swing > 0) {
      const was = a.swing;
      a.swing = Math.max(0, a.swing - dt / 0.46);
      if (was > 0.55 && a.swing <= 0.55) this.chop(a, from, dir);
    }
    if (!W && !I) {
      if (i.fire && a.swing <= 0.02 && a.draw <= 0) (a.swing = 1), this.step?.(a, 'whoosh', 1);
    } else if (W && s) {
      const have = a.bot ? 999 : a.ammo[W.ammo];
      if (a.reload > 0) {
        a.reload -= dt / ((W.kind === 'shotgun' ? W.reload / W.mag : W.reload) * RARITY.reload[s.tier]);
        if (W.kind === 'shotgun' && i.fire && !a.fireHeld && s.mag > 0) a.reload = 0;
        else if (a.reload <= 0) {
          const n = W.kind === 'shotgun' ? Math.min(1, have, W.mag - s.mag) : Math.min(have, W.mag - s.mag);
          s.mag += n;
          if (!a.bot) a.ammo[W.ammo] -= n;
          a.reload = W.kind === 'shotgun' && s.mag < W.mag && have - n > 0 ? 1 : 0;
          this.step?.(a, 'loaded', 1);
        }
      } else if ((i.reload && s.mag < W.mag && have > 0) || (s.mag <= 0 && have > 0 && a.cool <= 0)) (a.reload = 1), this.step?.(a, 'reload', 1);
      // (hold it down and it goes on firing, until there's nothing left in it and it's loaded again. Only what holds a single shot wants a fresh press)
      else if ((a.burst > 0 || (i.fire && (W.auto || W.mag > 1 || !a.fireHeld || a.bot))) && a.cool <= 0 && a.draw <= 0) {
        if (s.mag > 0) {
          s.mag--;
          if (W.burst) a.burst = a.burst > 0 ? a.burst - 1 : W.burst - 1;
          if (!s.mag) a.burst = 0;
          a.cool = a.burst > 0 ? 0.068 : 1 / W.rate;
          this.shoot(a, moved, from, dir);
        } else if (!a.fireHeld) this.step?.(a, 'empty', 1), (a.cool = 0.25);
      }
    } else if (I && s) {
      if (I.rod) this.angle(a, i, dt, moved, from, dir);
      else if (I.wear) {
        if (a.use <= 0 && i.fire && !a.hide && a.draw <= 0) (a.use = 0.001), this.step?.(a, 'use', 1);
        if (a.use > 0 && (a.use += dt / I.use) >= 1) (a.use = 0), this.act({ t: 'wear', id: a.id, on: true }), this.spend(a, s);
      } else if (I.hook) {
        if (i.fire && !a.fireHeld && a.cool <= 0 && a.draw <= 0 && !a.hook) {
          const cp = Math.cos(a.pitch), d = dir ?? [Math.sin(a.yaw) * cp, Math.sin(a.pitch), Math.cos(a.yaw) * cp], o = from ?? [a.b.x, a.eye, a.b.z], h = this.w.solids.ray(o[0], o[1], o[2], d[0], d[1], d[2], 46);
          if (h && Math.hypot(h.x - a.b.x, h.z - a.b.z) > 2.5) {
            a.hook = { x: h.x, y: h.y, z: h.z, t: 0 };
            (a.rope = null), (a.soft = true);
            a.cool = 0.9;
            this.act({ t: 'hook', id: a.id, x: h.x, y: h.y, z: h.z });
            this.spend(a, s);
          } else this.step?.(a, 'empty', 1), (a.cool = 0.3);
        }
      } else if (I.flare) {
        // up it goes, and somebody overhead answers: anyone looking will have seen it too
        if (a.use <= 0 && i.fire && !a.fireHeld && a.draw <= 0) {
          const x = a.b.x + Math.sin(a.yaw) * 5, z = a.b.z + Math.cos(a.yaw) * 5, y = this.w.solids.floorAt(x, z, 300).y;
          if (y > 0.4) (a.use = 0.001), this.step?.(a, 'use', 1);
          else this.step?.(a, 'empty', 1);
        }
        if (a.use > 0) {
          a.use += dt / I.use;
          if (a.use >= 1) {
            a.use = 0;
            const x = a.b.x + Math.sin(a.yaw) * 5, z = a.b.z + Math.cos(a.yaw) * 5;
            this.act({ t: 'flare', id: a.id, x, y: this.w.solids.floorAt(x, z, 300).y, z });
            this.spend(a, s);
          }
        }
      } else if (I.thrown) {
        if (i.fire && !a.fireHeld && a.cool <= 0 && a.draw <= 0) a.use = 0.01;
        if (a.use > 0) {
          a.use += dt / 0.25;
          if (a.use >= 1) (a.use = 0), (a.cool = 0.6), this.hurl(a, s);
        }
      } else {
        const ok = (I.hp && a.hp < I.hpMax!) || (I.sh && a.sh < I.shMax!);
        if (a.use <= 0 && i.fire && ok && a.draw <= 0) (a.use = 0.001), this.step?.(a, 'use', 1);
        if (a.use > 0) {
          a.use += dt / I.use;
          if (i.sprint && moved > 5) a.use = 0;
          if (a.use >= 1) {
            a.use = 0;
            this.act({ t: 'heal', id: a.id, item: s.id });
            this.spend(a, s);
          }
        }
      }
    }
    a.fireHeld = i.fire;
  }
  /** the rod: out over water, wait for the pull (sooner where they're rising), keep still */
  private angle(a: Actor, i: Input, dt: number, moved: number, from?: [number, number, number], dir?: [number, number, number]) {
    if (a.cast) {
      if (moved > 2.5 || (a.use > 0.15 && i.fire && !a.fireHeld)) return void ((a.cast = null), (a.use = 0), (a.cool = 0.4));
      a.use += dt / (a.cast.good ? 2.8 : 5.5);
      if (a.use < 1) return;
      this.act({ t: 'land', id: a.id, ...a.cast });
      (a.cast = null), (a.use = 0), (a.cool = 0.7);
      return;
    }
    if (!i.fire || a.fireHeld || a.cool > 0 || a.draw > 0) return;
    const cp = Math.cos(a.pitch), d = dir ?? [Math.sin(a.yaw) * cp, Math.sin(a.pitch), Math.cos(a.yaw) * cp], o = from ?? [a.b.x, a.eye, a.b.z];
    // where the eye meets the sea, or as far out as the line will go
    let t = d[1] < -0.02 ? (o[1] - 0) / -d[1] : 99;
    const h = Math.hypot(d[0], d[2]) || 1;
    t = Math.min(t, 19 / h);
    const x = o[0] + d[0] * t, z = o[2] + d[2] * t;
    if (this.w.isl.heightAt(x, z) > -0.35 || !this.w.solids.sees(a.b.x, a.eye, a.b.z, x, 0.3, z)) return void (this.step?.(a, 'empty', 1), (a.cool = 0.4));
    a.cast = { x, z, good: this.shoals.some((s) => Math.hypot(s.x - x, s.z - z) < 3.2) };
    a.use = 0.001;
    this.act({ t: 'cast', id: a.id, x, z });
  }
  /** pay the bench to make what's in hand one better */
  forge(a: Actor): boolean {
    const s = a.slot, W = s && WEAPONS[s.id];
    if (!s || !W || s.tier >= W.tiers[1] || a.gold < anvilCost(s.tier)) return false;
    a.gold -= anvilCost(s.tier);
    s.tier++;
    return true;
  }
  spend(a: Actor, s: Slot) {
    if (--s.n <= 0) {
      a.slots[a.slots.indexOf(s)] = null;
      a.cur = 0;
      a.draw = 0.2;
      const w = a.slots.findIndex((q) => q && WEAPONS[q.id]);
      if (w >= 0) a.cur = w + 1;
    }
  }
  spreadOf(a: Actor): number {
    const W = WEAPONS[a.held];
    if (!W) return 0;
    const mv = Math.hypot(a.b.vx, a.b.vz), k = RARITY.spread[a.slot?.tier ?? 0], base = (a.aim ? W.spread[0] : W.spread[1]) * k;
    // a shotgun throws the same pattern whatever the feet are doing
    if (W.steady) return base;
    // standing still, the first one goes exactly where it's pointed
    if (W.first && mv < 0.7 && a.b.ground && a.bloom < 0.05) return Math.min(base, 0.06);
    return Math.min(W.spread[3] * (a.b.ground ? 1 : 1.5), (base + a.bloom * W.spread[2] * k) * (a.crouch ? 0.75 : 1) * (1 + (mv / 8) * (a.aim ? 0.35 : 0.5)) * (a.b.ground ? 1 : 1.6));
  }
  /** who a ray meets before `max`: [distance, actor, head] */
  trace(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, not: number): { t: number; a: Actor; head: boolean } | null {
    let best = max, who: Actor | null = null, hd = false;
    for (const a of this.actors) {
      if (!a.alive || a.id === not || a.air === 3) continue;
      const px = a.b.x - ox, pz = a.b.z - oz, py = a.b.y + 0.9 - oy, t = px * dx + py * dy + pz * dz;
      if (t < -1 || t > best + 1.5 || px * px + py * py + pz * pz - t * t > 2.2) continue;
      const low = a.slide > 0 || a.down ? 0.55 : a.crouch || a.ride ? 0.8 : 1;
      // head: a ball, from under the chin to the crown of the sculpts
      const hy = a.b.y + 1.755 * low + (low < 1 ? 0.1 : 0), qx = ox - a.b.x - Math.sin(a.yaw) * 0.05, qy = oy - hy, qz = oz - a.b.z - Math.cos(a.yaw) * 0.05, B = qx * dx + qy * dy + qz * dz, D = B * B - (qx * qx + qy * qy + qz * qz - 0.212 * 0.212);
      if (D > 0) {
        const u = -B - Math.sqrt(D);
        if (u > 0 && u < best) (best = u), (who = a), (hd = true);
      }
      // body: an upright cylinder
      const A2 = dx * dx + dz * dz, rx = ox - a.b.x, rz = oz - a.b.z, b2 = rx * dx + rz * dz, D2 = b2 * b2 - A2 * (rx * rx + rz * rz - 0.36 * 0.36);
      if (D2 > 0 && A2 > 1e-6) {
        const u = (-b2 - Math.sqrt(D2)) / A2, y = oy + dy * u - a.b.y;
        if (u > 0 && u < best - (who === a ? 0.25 : 0) && y > 0 && y < 1.55 * low) (best = u), (who = a), (hd = false);
      }
    }
    return who ? { t: best, a: who, head: hd } : null;
  }
  /** where the barrel ends: never the far side of something you're standing against */
  muzzleOf(a: Actor, d: ArrayLike<number>): [number, number, number] {
    const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), y = a.eye - 0.12, e = [sn * 0.62 - cs * 0.22, -0.04 + d[1] * 0.5, cs * 0.62 + sn * 0.22], l = Math.hypot(e[0], e[1], e[2]), h = this.w.solids.ray(a.b.x, y, a.b.z, e[0] / l, e[1] / l, e[2] / l, l + 0.12), k = h ? Math.max(0, h.t - 0.12) / l : 1;
    return [a.b.x + e[0] * k, y + e[1] * k, a.b.z + e[2] * k];
  }
  /** something between the barrel and what the eye is on: where the shot would stop short */
  blocked(a: Actor, o: [number, number, number], d: [number, number, number]): Hit | null {
    const t = this.aimPoint(o, d, a.id), z = this.muzzleOf(a, d), e = [t[0] - z[0], t[1] - z[1], t[2] - z[2]], l = Math.hypot(e[0], e[1], e[2]);
    if (l < 1.2) return null;
    const h = this.w.solids.ray(z[0], z[1], z[2], e[0] / l, e[1] / l, e[2] / l, l);
    return h && h.t < l - Math.max(0.6, l * 0.04) ? h : null;
  }
  private shoot(a: Actor, moved: number, from?: [number, number, number], dir?: [number, number, number]) {
    const s = a.slot!, W = WEAPONS[s.id], sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), cp = Math.cos(a.pitch);
    const d0 = dir ?? [sn * cp, Math.sin(a.pitch), cs * cp], o = from ?? [a.b.x, a.eye, a.b.z];
    const mz = this.muzzleOf(a, d0);
    const spr = (this.spreadOf(a) * Math.PI) / 180, ends: number[] = [];
    const dmg = W.dmg[s.tier], sum = new Map<string, { id: number; d: number; head: boolean }>(), walls = new Map<string, { p: Piece | Prop; d: number }>(), boats = new Map<number, number>();
    for (let n = 0; n < W.pellets; n++) {
      // shot goes out in a set pattern: one down the middle, three round it, the rest round those
      const ang = W.pellets > 1 ? (n < 1 ? 0 : n < 4 ? 1.571 + (n - 1) * 2.094 : 0.26 + ((n - 4) * 6.283) / Math.max(1, W.pellets - 4)) : this.r() * 6.283, q = W.pellets > 1 ? (n < 1 ? 0 : n < 4 ? 0.44 : 0.94) * spr : Math.sqrt(this.r()) * spr;
      const rx = [cs, 0, -sn], ux = [-sn * d0[1], cp, -cs * d0[1]], c1 = Math.cos(ang) * q, c2 = Math.sin(ang) * q;
      let d = [d0[0] + rx[0] * c1 + ux[0] * c2, d0[1] + ux[1] * c2, d0[2] + rx[2] * c1 + ux[2] * c2];
      let l = Math.hypot(d[0], d[1], d[2]);
      d = d.map((v) => v / l);
      if (W.speed) {
        // it flies: from the muzzle toward what the eye is on
        const t = this.aimPoint(o, d, a.id), e = [t[0] - mz[0], t[1] - mz[1], t[2] - mz[2]];
        l = Math.hypot(e[0], e[1], e[2]) || 1;
        const close = l < 1.2;
        const v = close ? d : e.map((x) => x / l);
        this.act({ t: 'shell', s: { id: 0, x: close ? o[0] : mz[0], y: close ? o[1] : mz[1], z: close ? o[2] : mz[2], vx: v[0] * W.speed, vy: v[1] * W.speed + (W.blast ? 2.5 : 0), vz: v[2] * W.speed, kind: W.blast ? 'pot' : W.id, by: a.id, dmg, g: W.blast ? 16 : 5 } });
        continue;
      }
      // from the eye first (or the camera), then from the muzzle to whatever that found, so nothing is shot through a wall at your shoulder
      const tp = this.aimPoint(o, d, a.id), e = [tp[0] - mz[0], tp[1] - mz[1], tp[2] - mz[2]];
      l = Math.hypot(e[0], e[1], e[2]) || 1;
      const v = e.map((x) => x / l), max = l + 0.4, hit = this.w.solids.ray(mz[0], mz[1], mz[2], v[0], v[1], v[2], max), who = this.trace(mz[0], mz[1], mz[2], v[0], v[1], v[2], hit ? hit.t : max, a.id);
      const boat = this.hull(mz[0], mz[1], mz[2], v[0], v[1], v[2], Math.min(hit ? hit.t : max + 0.6, who ? who.t : 1e9), a.ride);
      if (boat) {
        ends.push(mz[0] + v[0] * boat.t, mz[1] + v[1] * boat.t, mz[2] + v[2] * boat.t, 2);
        boats.set(boat.s.id, (boats.get(boat.s.id) ?? 0) + dmg);
        continue;
      }
      if (who) {
        const fall = lerp(1, W.range[2], sstep(W.range[0], W.range[1], who.t)), k = `${who.a.id}`, e2 = sum.get(k) ?? { id: who.a.id, d: 0, head: false };
        e2.d += dmg * fall * (who.head ? W.head : 1);
        e2.head ||= who.head;
        sum.set(k, e2);
        ends.push(mz[0] + v[0] * who.t, mz[1] + v[1] * who.t, mz[2] + v[2] * who.t, 1);
      } else if (hit) {
        ends.push(hit.x, hit.y, hit.z, hit.solid ? 2 : 3);
        const ref = hit.solid?.ref as Piece | Prop | undefined;
        if (ref) {
          const k = ('key' in ref ? 'p' : 'w') + ref.id, e2 = walls.get(k) ?? { p: ref, d: 0 };
          e2.d += (W.build / W.pellets) * (1 + s.tier * 0.06);
          walls.set(k, e2);
        }
      } else ends.push(mz[0] + v[0] * 120, mz[1] + v[1] * 120, mz[2] + v[2] * 120, 0);
    }
    a.bloom = Math.min(W.auto ? 9 : 3, a.bloom + 1);
    this.act({ t: 'shot', by: a.id, w: s.id, x: mz[0], y: mz[1], z: mz[2], e: ends.map((v) => Math.round(v * 100) / 100), tier: s.tier });
    for (const q of sum.values()) this.act({ t: 'hurt', id: q.id, d: Math.round(q.d), by: a.id, head: q.head, w: s.id });
    for (const [id, d] of boats) this.act({ t: 'hitV', id, d: Math.round(d), by: a.id });
    for (const { p, d } of walls.values()) 'key' in p ? this.act({ t: 'hitP', id: p.id, d, by: a.id }) : this.act({ t: 'hitW', id: p.id, d: d * 0.6, by: a.id });
    void moved;
  }
  private aimPoint(o: number[], d: number[], not: number): number[] {
    const h = this.w.solids.ray(o[0], o[1], o[2], d[0], d[1], d[2], 400), w = this.trace(o[0], o[1], o[2], d[0], d[1], d[2], h ? h.t : 400, not), t = w ? w.t + 0.1 : h ? h.t : 400;
    return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  }
  /** the axe lands: people, then wood, stone and metal */
  private chop(a: Actor, from?: [number, number, number], dir?: [number, number, number]) {
    const cp = Math.cos(a.pitch), d = dir ?? [Math.sin(a.yaw) * cp, Math.sin(a.pitch), Math.cos(a.yaw) * cp], o = [a.b.x, a.eye - 0.1, a.b.z], R = 2.7;
    const who = this.trace(o[0], o[1], o[2], d[0], d[1], d[2], R, a.id);
    let h: Hit | null = this.w.solids.ray(o[0], o[1], o[2], d[0], d[1], d[2], R, undefined, false);
    if (who && (!h || who.t < h.t)) return this.act({ t: 'hurt', id: who.a.id, d: 20, by: a.id, head: false, w: 'axe' });
    if (!h) h = this.w.solids.ray(o[0], o[1] - 0.6, o[2], d[0], d[1], d[2], R, undefined, false);
    let ref = h?.solid?.ref as Piece | Prop | undefined;
    if (!ref) {
      // bushes and the like, that a ray goes through
      this.w.solids.near(a.b.x + d[0] * 1.3, a.b.z + d[2] * 1.3, 0.9, (s) => {
        if (s.soft && !ref && Math.abs(s.y0 - a.b.y) < 1.4) ref = s.ref as Prop;
      });
      if (!ref) return;
    }
    this.step?.(a, 'chop', 1);
    if (!a.bot) this.onChop?.(a, h, ref);
    const sweet = a.bot ? 1.6 : this.sweet > 0 ? 2 : 1;
    if ('key' in ref) {
      const own = !ref.static;
      this.give(a, ref.mat, own ? 0 : Math.round(4 * sweet));
      this.act({ t: 'hitP', id: ref.id, d: 50 * sweet, by: a.id });
    } else if (ref.mat) {
      const n = Math.max(1, Math.round((ref.give * Math.min(50 * sweet, Math.max(1, ref.hp))) / ref.max));
      this.give(a, ref.mat, n);
      this.act({ t: 'hitW', id: ref.id, d: 50 * sweet, by: a.id });
    }
  }
  /** set by the game when the player's swing lands on the bright spot */
  sweet = 0;
  onChop: ((a: Actor, h: Hit | null, ref: Piece | Prop) => void) | null = null;
  private give(a: Actor, m: Mat, n: number) {
    if (!n) return;
    a.mats[m] = Math.min(999, a.mats[m] + n);
    this.on({ t: 'mats', id: a.id, m, n });
  }
  private hurl(a: Actor, s: Slot) {
    const p = a.pitch + 0.2, cp = Math.cos(p), v = 19;
    this.act({ t: 'shell', s: { id: 0, x: a.b.x + Math.sin(a.yaw) * 0.4 - Math.cos(a.yaw) * 0.3, y: a.eye + 0.1, z: a.b.z + Math.cos(a.yaw) * 0.4 + Math.sin(a.yaw) * 0.3, vx: Math.sin(a.yaw) * cp * v + a.b.vx * 0.5, vy: Math.sin(p) * v, vz: Math.cos(a.yaw) * cp * v + a.b.vz * 0.5, kind: s.id, by: a.id, dmg: 100, g: 18 } });
    this.spend(a, s);
  }
  private boom(x: number, y: number, z: number, r: number, dmg: number, by: number, build: number) {
    if (!this.lead) return;
    this.on({ t: 'boom', x, y, z, r });
    this.noise?.(x, z, 150, by, 'boom');
    for (const a of this.actors) {
      if (!a.alive || a.air === 3) continue;
      const d = Math.hypot(a.b.x - x, a.b.y + 0.9 - y, a.b.z - z);
      if (d > r + 0.4 || (d > 1.4 && !this.w.solids.sees(x, y + 0.3, z, a.b.x, a.b.y + 1, a.b.z))) continue;
      this.apply({ t: 'hurt', id: a.id, d: Math.round(dmg * lerp(1, 0.35, clamp((d - 1) / r)) * (a.id === by ? 0.5 : 1)), by, head: false, w: 'blast' });
    }
    for (const s of [...this.skiffs]) if (Math.hypot(s.b.x - x, s.b.y - y, s.b.z - z) < r + 1) this.apply({ t: 'hitV', id: s.id, d: 220, by });
    const hit = new Set<unknown>();
    this.w.solids.near(x, z, r, (s) => {
      if (!s.ref || hit.has(s.ref)) return;
      const dx = clamp(x, s.x0, s.x1) - x, dy = clamp(y, s.y0, s.y1) - y, dz = clamp(z, s.z0, s.z1) - z;
      if (dx * dx + dy * dy + dz * dz < r * r * 0.72) hit.add(s.ref);
    });
    for (const q of hit as Set<Piece | Prop>) 'key' in q ? this.apply({ t: 'hitP', id: q.id, d: build, by }) : this.apply({ t: 'hitW', id: q.id, d: build, by });
  }
  /** build where a ghost stands */
  raise(a: Actor, k: PieceKind, i: number, j: number, l: number, r: number, m: Mat, v?: string): boolean {
    if (this.bare || a.mats[m] < 10) return false;
    const B = this.w.built;
    if (B.get(k, i, j, l, r) || !B.supported(k, i, j, l, r)) return false;
    a.mats[m] -= 10;
    this.act({ t: 'place', k, i, j, l, r, m, by: a.id, ...(v && v !== 'solid' && fits(k, v) ? { v } : {}) });
    return true;
  }

  // ------------------------------------------------------------------------------- the squall
  private pickZone() {
    const Z = this.zone, n = Z.phase + 1;
    if (n >= PHASES.length) return;
    const nr = PHASES[n][2];
    for (let t = 0; t < 40; t++) {
      const a = this.r() * 6.283, q = Math.sqrt(this.r()) * Math.max(0, Z.r > 620 * K ? 240 * K : Z.r - nr) * 0.92;
      const x = Z.x + Math.cos(a) * q, z = Z.z + Math.sin(a) * q;
      if (t < 39 && this.w.isl.heightAt(x, z) < 3) continue;
      Object.assign(Z, { nx: x, nz: z, nr });
      break;
    }
  }
  get zoneLeft() {
    const Z = this.zone, p = PHASES[Math.max(0, Z.phase)];
    return Z.phase < 0 ? 0 : Math.max(0, (Z.closing ? p[1] : p[0]) - Z.t);
  }
  get zoneDmg() {
    return PHASES[clamp(this.zone.phase, 0, PHASES.length - 1)][3];
  }
  private from = { x: 0, z: 0, r: START_R };
  private bite = 0;
  private tendT = 0;
  /** a few times a second: fires warm whoever sits by them, and shields come back in a match without building */
  private tending() {
    const d = Math.min(1, this.t - this.tendT);
    this.tendT = this.t;
    for (let n = this.traps.length - 1; n >= 0; n--) {
      const q = this.traps[n];
      if (q.till < this.t) { this.traps.splice(n, 1); continue; }
      if (q.k !== 'thorn' || q.shut > this.t) continue;
      const who = this.byId.get(q.by), v = this.actors.find((a) => a.alive && !a.air && !a.ride && a.id !== q.by && !(who && this.friends(a, who)) && (a.b.x - q.x) ** 2 + (a.b.z - q.z) ** 2 < 1.5 && Math.abs(a.b.y - q.y) < 0.8);
      if (v) this.apply({ t: 'snap', id: q.id }), this.apply({ t: 'hurt', id: v.id, d: 60, by: q.by, head: false, w: 'thorn' });
    }
    for (const a of this.actors) {
      if (!a.alive || a.down || a.air) continue;
      if (a.hp < 100 && this.fires.some((f) => f.till > this.t && (f.p.x - a.b.x) ** 2 + (f.p.z - a.b.z) ** 2 < 20 && Math.abs(f.p.y - a.b.y) < 3)) this.better(a, 4 * d, 0);
      if (this.bare && a.sh < 50 && this.t - a.lastHurt > 6) this.better(a, 0, Math.min(50 - a.sh, 9 * d));
    }
  }
  private weather(dt: number) {
    const Z = this.zone;
    if (this.free) return;
    if (Z.phase < 0) {
      if (this.lead && this.ferry.t >= this.ferry.dur) (Z.phase = 0), (Z.t = 0), this.zoneNews?.('set');
      return;
    }
    Z.t += dt;
    if (!this.lead) return; // (the host's weather arrives with its news)
    const p = PHASES[Z.phase];
    if (!Z.closing) {
      if (Z.t >= p[0]) {
        Z.closing = true;
        Z.t = 0;
        this.from = { x: Z.x, z: Z.z, r: Z.r };
        this.zoneNews?.('close');
        if (this.lead && Z.phase < 4) this.sendCrate();
      }
    } else {
      const u = clamp(Z.t / p[1]);
      Z.x = lerp(this.from.x, Z.nx, u);
      Z.z = lerp(this.from.z, Z.nz, u);
      Z.r = lerp(this.from.r, Z.nr, u);
      if (u >= 1 && Z.phase < PHASES.length - 1) {
        Z.phase++;
        Z.closing = false;
        Z.t = 0;
        if (this.lead) this.pickZone();
        this.zoneNews?.('set');
      }
    }
    this.bite -= dt;
    if (this.bite <= 0 && this.lead) {
      this.bite = 1;
      for (const a of this.actors) if (a.alive && a.down && a.lifting === 0) {
        // the fallen fade, unless somebody is at their side
        if (this.actors.some((q) => q.lifting === a.id && q.alive)) continue;
        a.hp -= 2.2;
        if (a.hp <= 0) this.fell(a, a.downBy, '');
        else this.on({ t: 'vital', id: a.id, hp: a.hp, sh: 0, by: -1, d: 0, head: false, broke: false });
      }
      for (const a of this.actors) if (a.alive && a.air !== 3 && this.outside(a.b.x, a.b.z) > 0) this.apply({ t: 'hurt', id: a.id, d: p[3], by: -1, head: false, w: 'squall', true: true });
    }
  }
  zoneNews: ((k: 'set' | 'close') => void) | null = null;
  outside(x: number, z: number) {
    return Math.hypot(x - this.zone.x, z - this.zone.z) - this.zone.r;
  }
  private sendCrate() {
    const Z = this.zone;
    for (let t = 0; t < 30; t++) {
      const a = this.r() * 6.283, q = Math.sqrt(this.r()) * Z.nr * 0.8, x = Z.nx + Math.cos(a) * q, z = Z.nz + Math.sin(a) * q, y = this.w.isl.heightAt(x, z);
      if (y < 2 || !this.w.isl.cellFree(x, z, 1) || this.w.isl.slopeAt(x, z) > 0.4) continue;
      this.apply({ t: 'crate', x, y, z, id: 9000 + this.next++ });
      return;
    }
  }

  // ------------------------------------------------------------------------------- every step
  update(dt: number) {
    this.t += dt;
    this.frame++;
    this.ferry.t = Math.min(this.ferry.dur, this.ferry.t + dt);
    if (this.over) {
      this.flights(dt);
      return;
    }
    this.weather(dt);
    const v = this.viewer;
    for (const a of this.actors) {
      if (!a.alive || !a.bot || !a.mine || !this.think) continue;
      this.tend(a, dt);
      // those far from the player think and step less often, in longer strides
      const far = v ? Math.hypot(a.b.x - v.b.x, a.b.z - v.b.z) : 0, slow = this.thrift;
      let every = a.air ? 2 + slow * 2 : far > 260 ? 6 + slow * 3 : far > 130 ? 4 + slow * 2 : far > 70 ? 2 + slow * 2 : far > 35 ? 1 + slow : [1, 1, 2, 3][slow];
      // (a car covers half a metre a picture: whoever's driving one near enough to be seen has to keep at it)
      if (a.ride && a.seat === 0 && far < 150) every = far < 40 ? 1 : 2;
      a.owed += dt;
      if ((this.frame + a.id) % every) continue;
      const d = Math.min(a.owed, 0.25), i = this.think(a, d);
      a.owed = 0;
      for (let q = 0, n = Math.ceil(d / (slow > 1 && far > 130 && !a.ride ? 0.1 : 0.05)); q < n; q++) this.move(a, i, d / n);
      this.hands(a, i, d);
      a.at = this.t;
    }
    if (this.lead && (this.frame & 15) === 0) this.tending();
    for (const s of this.skiffs) {
      const d = s.seats[0] === null ? null : this.byId.get(s.seats[0]);
      if (d) continue;
      // nobody at the tiller: it drifts to a stop
      if (this.lead && (Math.abs(s.b.vx) + Math.abs(s.b.vz) > 0.1 || Math.abs(s.b.vy) > 0.1 || (this.frame + s.id) % 30 === 0)) sail(s, this.w.solids, this.w.isl, Math.min(dt, 0.05), null);
    }
    for (const a of this.actors) if (a.ride && !a.mine) {
      const s = this.aboard(a);
      if (s) { const p = seatAt(s, a.seat); (a.b.x = p[0]), (a.b.y = p[1]), (a.b.z = p[2]); }
    }
    if (this.pings.length) this.pings = this.pings.filter((p) => this.t - p.t < (p.k === 'foe' ? 9 : 45));
    // (crates are the last to be added, and there are only ever a few)
    for (let k = this.chests.length - 1; k >= 0 && this.chests[k].big; k--) { const c = this.chests[k]; if (c.fall > 0) c.fall = Math.max(0, c.fall - dt * 4.5); }
    this.w.built.update(dt);
    for (const u of this.vents) u.t -= dt;
    if (this.vents.length && this.vents[0].t <= 0) this.vents.shift();
    this.flights(dt);
    // (hundreds of them, lying about: a fourth of the times will do)
    if ((this.frame & 3) === 0) for (const d of this.drops.values())
      if (!d.rest) {
        d.rest = this.t - d.born > 0.6;
      } else if (d.y > 1 && ((this.frame >> 2) + d.id) % 10 === 0) {
        // the floor may have gone from under it
        const y = this.w.solids.floorAt(d.x, d.z, d.y + 0.3, 0.05).y;
        if (y < d.y - 0.05) d.y = Math.max(y, d.y - 2.2);
      }
    if (this.lead) {
      const n = this.teamsLeft;
      if (n <= 1 && !this.free && this.actors.length > 1 && this.zone.phase >= -1 && this.ferry.t > 3) this.over = true;
    }
  }
  /** on with helping a friend up, or ringing the bell for them (whoever moves the actor calls it) */
  tend(a: Actor, dt: number) {
    if (!a.lifting) return void (a.lift = 0);
    const v = a.lifting > 0 ? this.byId.get(a.lifting) : null, ok = a.alive && !a.down && !a.ride && (a.lifting < 0 ? a.flags.length > 0 && !!this.bellBy(a) : !!v?.alive && v.down && Math.hypot(v.b.x - a.b.x, v.b.z - a.b.z) < 2.9);
    if (!ok) return void ((a.lifting = 0), (a.lift = 0));
    a.lift += dt / (a.lifting < 0 ? 5 : 4.5);
    if (a.lift < 1) return;
    if (a.lifting < 0) {
      const b = this.bellBy(a)!;
      this.act({ t: 'recall', ids: a.flags, by: a.id, x: b.x, y: b.y, z: b.z });
    } else this.act({ t: 'up', id: a.lifting, by: a.id });
    a.lifting = a.lift = 0;
  }
  bellBy(a: Actor) {
    return this.w.ways.bells.find((b) => Math.hypot(b.x - a.b.x, b.z - a.b.z) < 2.8 && Math.abs(b.y - a.b.y) < 3) ?? null;
  }
  private flights(dt: number) {
    for (let k = this.shells.length - 1; k >= 0; k--) {
      const s = this.shells[k], v = Math.hypot(s.vx, s.vy, s.vz), L = v * dt;
      s.t += dt;
      const dx = s.vx / v, dy = s.vy / v, dz = s.vz / v, h = this.w.solids.ray(s.x, s.y, s.z, dx, dy, dz, L), w = this.trace(s.x, s.y, s.z, dx, dy, dz, h ? h.t : L, s.by);
      let gone = s.t > 6 || s.y < -6;
      const t = w ? w.t : h ? h.t : -1;
      if (t >= 0) {
        const x = s.x + dx * t, y = s.y + dy * t, z = s.z + dz * t;
        const bolt = WEAPONS[s.kind];
        if (bolt) {
          gone = true;
          if (this.lead) {
            if (w) this.apply({ t: 'hurt', id: w.a.id, d: Math.round(s.dmg * (w.head ? bolt.head : 1)), by: s.by, head: w.head, w: s.kind });
            else if (h?.solid?.ref) { const r = h.solid.ref as Piece | Prop; 'key' in r ? this.apply({ t: 'hitP', id: r.id, d: s.dmg, by: s.by }) : this.apply({ t: 'hitW', id: r.id, d: 40, by: s.by }); }
          }
          this.puffAt?.(x, y, z, s, w ? null : h);
        } else if (s.kind === 'updraft') {
          gone = true;
          if (this.lead) this.apply({ t: 'vent', x, y: y + 0.1, z });
        } else if (s.kind === 'gale') {
          gone = true;
          if (this.lead) this.apply({ t: 'gust', x, y: y + 0.2, z });
        } else if (s.kind === 'spring' || s.kind === 'thorn') {
          gone = true;
          if (this.lead) this.apply({ t: 'trap', k: s.kind, x, y: this.w.solids.floorAt(x, z, y + 0.6, 0.1).y, z, by: s.by, id: 0 });
        } else if (s.kind === 'nest') {
          gone = true;
          if (this.lead) this.nest(x + (h?.nx ?? 0) * 0.4, y, z + (h?.nz ?? 0) * 0.4, s.by);
        } else if (s.kind === 'pot' || w) {
          gone = true;
          this.boom(x, y, z, s.kind === 'pot' ? 4.2 : 4.4, s.dmg, s.by, s.kind === 'pot' ? 260 : 190);
        } else if (h) {
          // a jar bounces, then goes off
          const n = s.vx * h.nx + s.vy * h.ny + s.vz * h.nz;
          s.x = x + h.nx * 0.06;
          s.y = y + h.ny * 0.06;
          s.z = z + h.nz * 0.06;
          s.vx = (s.vx - 1.5 * n * h.nx) * 0.55;
          s.vy = (s.vy - 1.5 * n * h.ny) * 0.55;
          s.vz = (s.vz - 1.5 * n * h.nz) * 0.55;
        }
      } else {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }
      s.vy -= s.g * dt;
      if (s.kind === 'jar' && s.t > 1.9 && !gone) {
        gone = true;
        this.boom(s.x, s.y, s.z, 4.4, s.dmg, s.by, 190);
      }
      if (gone) this.shells.splice(k, 1);
    }
  }
  /** a lookout, all at once: four walls with a way in, a ramp up the middle, and a parapet to shoot over */
  private nest(x: number, y: number, z: number, by: number) {
    const i = Math.floor((x + HALF) / G), l = Math.floor((z + HALF) / G), j = Math.max(0, Math.round((y + 0.4) / H)), put = (k: PieceKind, a: number, b: number, c: number, r: number, v = 'solid') => this.apply({ t: 'place', k, i: a, j: b, l: c, r, m: 'wood', by, v });
    // the way in is at the foot of the ramp, on whichever side the ground comes nearest to it
    const I = this.w.isl, cx = i * G - HALF + 2, cz = l * G - HALF + 2, gap = (a: number, b: number) => Math.abs(I.heightAt(cx + a * 2.6, cz + b * 2.6) - j * H), side = [[0, -1], [-1, 0], [0, 1], [1, 0]].map(([a, b]) => gap(a, b)), d = side.indexOf(Math.min(...side));
    put('floor', i, j, l, 0);
    for (const [q, v] of [[j, 'solid'], [j + 1, 'solid'], [j + 2, 'half']] as const) {
      const at = (n: number) => (q === j && n === d ? 'door' : v);
      put('wall', i, q, l, 0, at(0)); put('wall', i, q, l + 1, 0, at(2)); put('wall', i, q, l, 1, at(1)); put('wall', i + 1, q, l, 1, at(3));
      if (q < j + 2) put('ramp', i, q, l, q === j ? d : (d + 2) % 4);
    }
    for (const [a, b] of [[i, l - 1], [i, l + 1], [i - 1, l], [i + 1, l]]) if (!this.w.built.get('floor', a, j + 2, b, 0)) put('floor', a, j + 2, b, 0);
  }
  puffAt: ((x: number, y: number, z: number, s: Shell, h: Hit | null) => void) | null = null;
  /** the piece someone looking along a yaw would set down next to them */
  /** whoever a new floor or flight of stairs comes up through is stood on top of it, not left inside */
  private seat(p: Piece) {
    if ((p.kind !== 'floor' && p.kind !== 'ramp') || p.v !== 'solid') return;
    const x0 = p.i * G - HALF, z0 = p.k * G - HALF, y0 = p.j * H;
    for (const v of this.actors) {
      const b = v.b;
      if (!v.alive || !v.mine || v.air || v.ride || b.x < x0 + 0.1 || b.x > x0 + G - 0.1 || b.z < z0 + 0.1 || b.z > z0 + G - 0.1) continue;
      const t = p.kind === 'floor' ? 0 : clamp(p.rot === 0 ? (b.z - z0) / G : p.rot === 1 ? (b.x - x0) / G : p.rot === 2 ? 1 - (b.z - z0) / G : 1 - (b.x - x0) / G), top = y0 + t * H;
      // (a floor put in over your head is a ceiling, and stays one)
      if (b.y < top - 0.02 && b.y > (p.kind === 'floor' ? top - 0.95 : y0 - 0.9) && !this.w.solids.ray(b.x, top + 0.1, b.z, 0, 1, 0, 1.7, (q) => q.ref === p, false)) (b.y = top + 0.02), (b.vy = Math.max(0, b.vy)), (v.fallTop = b.y);
    }
  }
  /** where the piece in hand would go. `at` (when given) says what stairs already stand in a cell, so a staircase can be carried on from */
  static ghost(a: Actor, k: PieceKind, pitch: number, turn = 0, at?: (i: number, j: number, l: number) => Piece | undefined): { i: number; j: number; l: number; r: number } {
    const sn = Math.sin(a.yaw), cs = Math.cos(a.yaw), q = ((Math.round(a.yaw / (Math.PI / 2)) % 4) + 4) % 4; // 0 +z, 1 +x, 2 -z, 3 -x
    // on open ground a wall takes the level that gives real cover (its footing reaches down to the earth)
    const b = a.b, up = Math.floor((b.y + (k === 'wall' && !b.on ? 1.4 : 0.6)) / H);
    if (k === 'wall') {
      // the cell edge ahead
      // (looking well up, the storey above; looking down off the edge of something built, the one below your feet)
      const x = b.x + sn * 2.1, z = b.z + cs * 2.1, j = up + (pitch > 0.62 ? 1 : pitch < -0.8 && b.on && b.y > H - 0.5 ? -1 : 0);
      if (q === 0 || q === 2) return { i: Math.floor((x + HALF) / G), j, l: Math.round((b.z + (q === 0 ? 2.3 : -2.3) + HALF) / G), r: 0 };
      return { i: Math.round((b.x + (q === 1 ? 2.3 : -2.3) + HALF) / G), j, l: Math.floor((z + HALF) / G), r: 1 };
    }
    // (looking at your feet, or straight up: the cell you're standing in)
    const reach = k === 'ramp' ? (pitch < -0.7 ? 0.2 : 2.4) : pitch < -0.75 || pitch > 0.8 ? 0.2 : 3, x = b.x + sn * reach, z = b.z + cs * reach;
    let j = up;
    // a floor goes at the level the stairs from here would start on, so the two always agree (and it never comes through your middle)
    if (k === 'floor') j = pitch > 0.35 ? up + 1 : Math.floor((b.y + 0.7) / H);
    if (k === 'cone') j = pitch > -0.2 ? up + 1 : up;
    if (k === 'ramp') {
      j = Math.floor((b.y + 0.7) / H);
      // on a flight already, and facing up it: the next one goes on from its top, wherever on it you happen to be standing.
      // (Without this, a staircase built on the run got a second flight under every step.)
      const rr = (q + turn) % 4, ci = Math.floor((b.x + HALF) / G), cl = Math.floor((b.z + HALF) / G);
      let P = (b.on as { ref?: unknown } | null)?.ref as Piece | undefined;
      // (its lowest steps can be under the turf: being in its cell is as good as being on it)
      if (!(P && P.kind === 'ramp') && at) P = at(ci, j, cl) ?? at(ci, j - 1, cl);
      if (P && (P as Piece).kind === 'ramp' && P.v === 'solid' && P.rot === rr && pitch > -0.6 && b.y > P.j * H - 0.4) return { i: P.i + [0, 1, 0, -1][rr], j: P.j + 1, l: P.k + [1, 0, -1, 0][rr], r: rr };
    }
    return { i: Math.floor((x + HALF) / G), j, l: Math.floor((z + HALF) / G), r: k === 'ramp' ? (q + turn) % 4 : 0 };
  }
}
void angDiff;
void POIS;

