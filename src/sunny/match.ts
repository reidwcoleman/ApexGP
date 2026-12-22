import { BOTS, SKILL, better, worse, CHILLI, EDGE, GUNS, MODES, PERKS, PLAIN, PRIMARIES, SPOON, cleanLook, type GunId, type Level, type Look, type ModeId, type Perk, type Rules, type V3 } from './data.ts';
import { MAPS, triangles, type Ladder, type MapDef, type MapId } from './maps.ts';
import { Nav, type Packed } from './nav.ts';
import { Solid } from './solid.ts';
import { Brain } from './brain.ts';
/**
 * The game itself: eggs, what they shoot, and what becomes of them. No picture and no sound: everything that happens is told
 * to `emit`, so it runs the same in a browser, for friends over a line, and in Node for the bots' balance.
 */
export type State = 'egg' | 'out';
export interface Input { mx: number; mz: number; jump: boolean; aim: boolean }
export interface Actor {
  id: number; name: string; bot: boolean; team: number; look: Look; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number;
  ground: boolean; hp: number; state: State; t: number; safe: number; gun: GunId; next: GunId; slot: 0 | 1; ammo: [number, number][]; reload: number; cool: number; bloom: number; chillies: number; bonk: number;
  /** a chair nobody sits on, not even a bot */ empty: boolean; aim: boolean; queue: number; kills: number; deaths: number; score: number; streak: number; hurtAt: number; by: number; air: number; hopped: number; stick: number; ago: number;
  /** on a ladder; asked to come back; hands: seconds of quick ones left; twice: crumbs count double; mash: its shots do */ climb: boolean; go: boolean; hands: number; twice: boolean; mash: boolean;
  /** how good this player seems to be, 0 to 1, by how it has gone against the bots; and for a bot, whom it is after (-1: nobody) */ skill: number; foe: number; past: { t: number; x: number; y: number; z: number }[];
}
export type Ev =
  | { t: 'shot'; id: number; g: GunId; o: V3; ends: V3[]; on: number[] } | { t: 'throw'; id: number; n: number; what: 'jam' | 'chilli'; p: V3; v: V3 } | { t: 'boom'; n: number; what: 'jam' | 'chilli'; p: V3 }
  | { t: 'hurt'; id: number; by: number; dmg: number; mid: boolean; hp: number; p: V3 } | { t: 'crack'; id: number; by: number; how: string; p: V3; far: number } | { t: 'perk'; id: number; what: Perk; streak: number }
  | { t: 'spawn'; id: number; p: V3; yaw: number; gun: GunId } | { t: 'pick'; n: number; id: number; back: number } | { t: 'bonk'; id: number } | { t: 'shove'; id: number; v: V3 }
  | { t: 'score'; team: [number, number]; who: [number, number, number, number][] } | { t: 'round'; won: number } | { t: 'who'; id: number; name: string; bot: boolean; empty?: boolean; team: number; look: Look }
  | { t: 'pan'; id: number; got: boolean } | { t: 'nest'; n: number; team: number } | { t: 'rules'; r: Rules } | { t: 'say'; id: number; n: number };
export interface Item { what: 'tin' | 'hot'; p: V3; back: number }
export interface Flying { n: number; id: number; what: 'jam' | 'chilli'; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
export const R = 0.44, TALL = 1.27, EYE = 0.95;
const RUN = 6.8, JUMP = 6.95, G = 16.5, CLIMB = 4.6;
/** seconds from cracked to being let back in */
export const REST = 2.5;
export interface Ground { map: MapDef; solid: Solid; nav: Nav }
const made = new Map<MapId, Ground>();
/** a place, worked out once */
export function ground(id: MapId, kit: Record<string, number[]>, navs?: Partial<Record<MapId, Packed>>): Ground {
  let g = made.get(id);
  if (!g) { const map = MAPS[id], solid = new Solid(triangles(map, kit)); made.set(id, (g = { map, solid, nav: navs?.[id] ? Nav.from(solid, navs[id]!) : new Nav(solid).build(map.w, map.d, map.ladders, 20, map.inside) })); }
  return g;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** one egg's movement for a moment. The same for the player, the bots and a friend's own browser */
export function step(g: Ground, a: Actor, i: Input, dt: number, on?: (what: 'jump' | 'land', n: number) => void, pull = 1) {
  const gun = GUNS[a.slot ? 'snapper' : a.gun], v = RUN * gun.walk * (i.aim ? 0.62 : 1) * (a.stick > 0 ? 0.5 : 1);
  a.stick = Math.max(0, a.stick - dt);
  let l = Math.hypot(i.mx, i.mz);
  const mx = l > 1 ? i.mx / l : i.mx, mz = l > 1 ? i.mz / l : i.mz;
  l = Math.min(1, l);
  const S = Math.sin(a.yaw), C = Math.cos(a.yaw), wx = mx * C + mz * S, wz = -mx * S + mz * C, k = a.ground ? 1 - Math.exp(-dt * (l > 0 ? 13 : 11)) : 1 - Math.exp(-dt * (l > 0 ? 6.5 : 1.6));
  a.vx += (wx * v - a.vx) * k; a.vz += (wz * v - a.vz) * k;
  a.hopped = Math.max(0, a.hopped - dt); a.ago = a.ground ? 0 : a.ago + dt;
  if (i.jump && a.hopped <= 0 && a.ago < 0.1) { a.vy = JUMP; a.ground = false; a.hopped = 0.28; a.ago = 1; on?.('jump', 0); }
  // a ladder: walk at it to go up, away from it to go down, jump to let go
  let L: Ladder | null = null;
  if (a.hopped <= 0) for (const q of g.map.ladders) { const x = a.x - q.x, z = a.z - q.z, to = x * q.dx + z * q.dz; if (to > 0 && to < 1.05 && Math.abs(x * q.dz - z * q.dx) < 0.74 && a.y > q.y0 - 0.2 && a.y < q.y1 + 0.1) { L = q; break; } }
  const p = L ? wx * L.dx + wz * L.dz : 0;
  if (L && (p > 0.2 || (a.climb && !a.ground))) {
    if (i.jump && a.climb && a.y > L.y0 + 0.5 && p < 0.5) { a.vx = -L.dx * 5; a.vz = -L.dz * 5; a.vy = JUMP * 0.7; a.hopped = 0.35; a.climb = false; on?.('jump', 0); }
    else { a.climb = true; a.ground = false; a.vy = Math.abs(p) > 0.2 ? CLIMB * p * (a.y > L.y1 - 0.15 ? 0.7 : 1) : 0; if (p < 0.2) { const d = a.vx * L.dx + a.vz * L.dz; a.vx -= d * L.dx; a.vz -= d * L.dz; } }
  } else a.climb = false;
  if (!a.climb) a.vy = Math.max(-34, a.vy - G * pull * dt);
  const n = Math.max(1, Math.ceil((Math.hypot(a.vx, a.vy, a.vz) * dt) / 0.2)), h = dt / n, was = a.ground, fell = a.vy;
  let ground = false;
  for (let q = 0; q < n; q++) {
    const x0 = a.x, y0 = a.y, z0 = a.z, vx = a.vx, vz = a.vz;
    a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h;
    let wall = false;
    const touch = (nx: number, ny: number, nz: number) => {
      if (ny > 0.64) { ground = true; if (a.vy < 0) a.vy = 0; return; }
      const d = a.vx * nx + a.vz * nz, q = nx * nx + nz * nz;
      if (d < 0 && q > 0.01) { a.vx -= (d * nx) / q; a.vz -= (d * nz) / q; wall = true; }
      if (ny < -0.5 && a.vy > 0) a.vy = 0;
    };
    body(g.solid, a, touch);
    // a low step is walked up
    if (wall && (was || ground) && Math.hypot(vx, vz) > 1) {
      const q = { x: x0 + vx * h * 1.5, y: y0 + 0.58, z: z0 + vz * h * 1.5 }, f = g.solid.floor(q.x + (vx / Math.hypot(vx, vz)) * R * 0.6, y0, q.z + (vz / Math.hypot(vx, vz)) * R * 0.6, 0.62, 0.7);
      if (f > y0 + 0.08 && f < y0 + 0.56) { let bad = 0; const t = { ...q, y: f + 0.02 }; body(g.solid, t, (_x, ny) => { if (ny < 0.6) bad++; }); if (!bad) { a.x = t.x; a.y = Math.max(t.y, f); a.z = t.z; a.vx = vx; a.vz = vz; ground = true; a.vy = 0; } }
    }
  }
  // held to the ground going down a slope
  if (!ground && was && a.vy <= 0 && a.hopped <= 0) { const f = g.solid.floor(a.x, a.y, a.z, 0.3, 0.75); if (f > a.y - 0.4 && f <= a.y + 0.1) { a.y = f; ground = true; a.vy = 0; } }
  if (ground && !was && fell < -5) on?.('land', -fell);
  a.air = ground ? 0 : a.air + dt; a.ground = ground;
}
/** an egg is two balls, the wider below */
function body(s: Solid, a: V3, on: (x: number, y: number, z: number) => void) {
  const p = { x: a.x, y: a.y + R, z: a.z };
  if (s.push(p, R, on)) { a.x = p.x; a.y = p.y - R; a.z = p.z; }
  const q = { x: a.x, y: a.y + 0.84, z: a.z };
  if (s.push(q, 0.36, on)) { a.x = q.x; a.y = q.y - 0.84; a.z = q.z; }
}
/** a jar or a chilli in the air; true when it has gone off */
export function fly(s: Solid, f: Flying, dt: number): boolean {
  f.t += dt;
  const n = Math.max(1, Math.ceil((Math.hypot(f.vx, f.vy, f.vz) * dt) / 0.4)), h = dt / n;
  for (let k = 0; k < n; k++) {
    f.vy -= (f.what === 'jam' ? 9 : 17) * h;
    const v = Math.hypot(f.vx, f.vy, f.vz), hit = v > 0.01 ? s.ray(f.x, f.y, f.z, f.vx / v, f.vy / v, f.vz / v, v * h + 0.12) : null;
    if (hit) {
      if (f.what === 'jam') { f.x += (f.vx / v) * (hit.d - 0.12); f.y += (f.vy / v) * (hit.d - 0.12); f.z += (f.vz / v) * (hit.d - 0.12); return true; }
      const d = f.vx * hit.nx + f.vy * hit.ny + f.vz * hit.nz;
      f.vx = (f.vx - 1.45 * d * hit.nx) * 0.72; f.vy = (f.vy - 1.45 * d * hit.ny) * 0.72; f.vz = (f.vz - 1.45 * d * hit.nz) * 0.72;
      if (Math.hypot(f.vx, f.vy, f.vz) < 0.6) f.vx = f.vy = f.vz = 0;
    } else { f.x += f.vx * h; f.y += f.vy * h; f.z += f.vz * h; }
  }
  return f.t > (f.what === 'jam' ? 4 : CHILLI.fuse) || f.y < -14;
}

export class Match {
  readonly g: Ground; readonly mode: ModeId; readonly level: Level; actors: Actor[] = []; emit: (e: Ev) => void = () => {};
  time = 0; n = 0; team: [number, number] = [0, 0];
  flying: Flying[] = []; items: Item[] = []; jam: { p: V3; t: number }[] = [];
  /** the golden pan: where it is and who has it (-1: nobody) */
  pan = { x: 0, y: 0, z: 0, by: -1, t: 0 };
  /** the nest to hold: which, how far it is claimed (0 to 1), by whom, and who is on it now (-2: both sides) */
  nest = { n: 0, f: 0, team: -1, on: -1 };
  /** a guest's copy: what happens is told to it, not decided here */
  copy = false; /** shots and bangs of the last few seconds, for those who listen; and what was said last */ noise: { x: number; y: number; z: number; t: number; id: number }[] = []; heard: { id: number; n: number; t: number } | null = null; rules: Rules = { ...PLAIN }; rnd: () => number; private readonly brains = new Map<number, Brain>(); private count = 0;
  constructor(g: Ground, mode: ModeId, level: Level, rnd: () => number = Math.random) {
    this.g = g; this.mode = mode; this.level = level; this.rnd = rnd;
    this.items = [...g.map.tins.map((p) => ({ what: 'tin' as const, p, back: 0 })), ...g.map.hots.map((p) => ({ what: 'hot' as const, p, back: 0 }))];
    for (const i of this.items) { const f = g.solid.floor(i.p.x, i.p.y, i.p.z, 1.4, 8); if (f > -9) i.p = { ...i.p, y: f }; }
    Object.assign(this.pan, g.map.pan);
  }
  get teams() { return MODES[this.mode].teams; }
  add(name: string, bot: boolean, team = 0, look?: Partial<Look>, gun: GunId = 'spudder'): Actor {
    const a: Actor = { id: this.actors.length, name, bot, team, look: cleanLook(look), x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ground: false, hp: 100, state: 'out', t: 0, safe: 0, gun, next: gun, slot: 0, ammo: [[0, 0], [0, 0]], reload: 0, cool: 0, bloom: 0, chillies: CHILLI.carry, bonk: 0, empty: false, aim: false, queue: 0, kills: 0, deaths: 0, score: 0, streak: 0, hurtAt: -99, by: -1, air: 0, hopped: 0, stick: 0, ago: 0, climb: false, go: false, hands: 0, twice: false, mash: false, skill: SKILL, foe: -1, past: [] };
    this.actors.push(a);
    if (bot && !this.copy) this.brains.set(a.id, new Brain(this, a));
    return a;
  }
  /** how many bots there may be at most; what is left over is empty chairs */
  private crew = 99;
  /** fill up with bots */
  fill(size: number, look: (n: number) => Look, crew = 99) {
    this.crew = crew; let b = 0;
    const used = new Set(this.actors.map((a) => a.name)), names = BOTS.filter((n) => !used.has(n)).sort(() => this.rnd() - 0.5);
    while (this.actors.length < size) { const n = this.actors.length, t = this.teams ? (this.actors.filter((a) => a.team === 0).length <= this.actors.filter((a) => a.team === 1).length ? 0 : 1) : n; const a = this.add(names.pop() ?? `Egg ${n}`, true, t, look(n), PRIMARIES[Math.floor(this.rnd() * PRIMARIES.length)]); if (++b > crew) this.vacate(a); }
  }
  private vacate(a: Actor) { a.empty = true; a.state = 'out'; a.t = 0; this.brains.delete(a.id); }
  /** a person sits down where a bot was, or nobody; side: where they would like to be */
  seat(name: string, look: Look, gun: GunId, side = -1): Actor | null {
    const n = (t: number) => this.actors.filter((a) => !a.bot && a.team === t).length, l = this.actors.filter((a) => a.bot).sort((a, b) => +b.empty - +a.empty), want = side >= 0 ? side : n(0) <= n(1) ? 0 : 1, a = (this.teams ? l.find((q) => q.team === want) : null) ?? l[0];
    if (!a) return null;
    if (this.pan.by === a.id) this.drop(a, false);
    this.brains.delete(a.id); a.bot = a.empty = false; a.skill = SKILL; a.foe = -1; a.name = name; a.look = cleanLook(look); a.gun = a.next = PRIMARIES.includes(gun) ? gun : 'spudder'; a.kills = a.deaths = a.score = a.streak = 0;
    this.who(a); this.spawn(a); this.tally();
    return a;
  }
  unseat(a: Actor) { a.bot = true; if (this.pan.by === a.id) this.drop(a, false); if (this.actors.filter((q) => q.bot && !q.empty).length > this.crew) { this.vacate(a); this.who(a); this.tally(); return; } a.name = BOTS.find((n) => !this.actors.some((q) => q.name === n)) ?? 'Leftover'; this.brains.set(a.id, new Brain(this, a)); this.who(a); this.tally(); }
  /** how good the people here are, taken together */
  people() { let s = 0, n = 0; for (const a of this.actors) if (!a.bot) { s += a.skill; n++; } return n ? s / n : 0.42; }
  /** how many bots are after this one now */
  after(q: Actor) { let n = 0; for (const a of this.actors) if (a.bot && a.foe === q.id && a.state === 'egg') n++; return n; }
  private hear(id: number, p: V3) { this.noise.push({ x: p.x, y: p.y, z: p.z, t: this.time, id }); if (this.noise.length > 24) this.noise.shift(); }
  who(a: Actor) { this.emit({ t: 'who', id: a.id, name: a.name, bot: a.bot, empty: a.empty, team: a.team, look: a.look }); }
  start() { for (const a of this.actors) if (!a.empty) this.spawn(a); this.tally(); }
  foes(a: Actor, b: Actor) { return a !== b && (!this.teams || a.team !== b.team); }

  spawn(a: Actor) {
    if (this.pan.by === a.id) this.drop(a, false);
    // anywhere at all, as long as nobody is about to shoot them there
    let n = this.g.nav.random(this.rnd), bs = -1e9;
    for (let k = 0; k < 16; k++) {
      const c = this.g.nav.random(this.rnd); let s = this.rnd() * 6;
      for (const q of this.actors) { if (q === a || q.state === 'out') continue; const d = Math.hypot(q.x - c.x, (q.y - c.y) * 1.5, q.z - c.z); if (this.foes(a, q)) { s -= Math.max(0, 16 - d) * 2; if (d < 34 && this.g.solid.sees({ x: c.x, y: c.y + EYE, z: c.z }, this.eye(q))) s -= 9; } else if (d < 2) s -= 30; else if (d < 14) s += 2; }
      if (s > bs) { bs = s; n = c; }
    }
    a.gun = a.next = this.allowed(a.next);
    this.put(a, { x: n.x, y: n.y + 0.05, z: n.z }, Math.atan2(n.x, n.z));
    this.emit({ t: 'spawn', id: a.id, p: { x: a.x, y: a.y, z: a.z }, yaw: a.yaw, gun: a.gun });
  }
  put(a: Actor, p: V3, yaw: number) {
    const g = GUNS[a.gun], s = GUNS.snapper;
    Object.assign(a, { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, hp: 100, state: 'egg', t: 0, safe: 2, slot: 0, ammo: [[g.mag, g.spare], [s.mag, s.spare]], reload: 0, cool: 0.2, bloom: 0, chillies: CHILLI.carry, queue: 0, streak: 0, stick: 0, climb: false, go: false, hands: 0, twice: false, mash: false, past: [], hurtAt: -99, ground: false });
  }
  /** this gun, or the first that the rules let through */
  allowed(g: GunId): GunId { const ok = (q: GunId) => !!(this.rules.guns & (1 << PRIMARIES.indexOf(q))); return ok(g) ? g : (this.brains.size && PRIMARIES.filter(ok)[Math.floor(this.rnd() * PRIMARIES.filter(ok).length)]) || PRIMARIES.find(ok)!; }
  /** other rules from now on; whoever holds a gun that is not allowed any more gets another */
  rule(r: Rules) { this.rules = r; this.emit({ t: 'rules', r }); for (const a of this.actors) if (a.state === 'egg' && this.allowed(a.gun) !== a.gun) this.spawn(a); }
  /** over to the other side: a bot there takes one's place. False when there is no room */
  cross(a: Actor): boolean {
    if (!this.teams) return false;
    const to = 1 - a.team, b = this.actors.find((q) => q.bot && q.team === to), n = (t: number) => this.actors.filter((q) => q.team === t).length;
    if (!b && n(to) >= n(a.team)) return false;
    for (const q of b ? [a, b] : [a]) { if (this.pan.by === q.id) this.drop(q, false); q.team = q === a ? to : 1 - to; q.streak = 0; this.who(q); if (q.state === 'egg') this.spawn(q); }
    this.tally(); return true;
  }
  say(a: Actor, n: number) { if (!a.bot) this.heard = { id: a.id, n, t: this.time }; this.emit({ t: 'say', id: a.id, n }); }
  gun(a: Actor) { return GUNS[a.slot ? 'snapper' : a.gun]; }
  eye(a: Actor): V3 { return { x: a.x, y: a.y + EYE, z: a.z }; }

  /** reloading, swapping and cooling down: also run by a friend's own browser for itself */
  handle(a: Actor, dt: number) {
    if (a.hands > 0) { a.hands -= dt; dt *= 1.4; }
    a.cool = Math.max(0, a.cool - dt); a.bonk = Math.max(0, a.bonk - dt); a.bloom = Math.max(0, a.bloom - dt * (0.03 + a.bloom * 6));
    if (a.reload > 0 && (a.reload -= dt) <= 0) { const m = a.ammo[a.slot], g = this.gun(a), n = Math.min(g.mag - m[0], m[1]); a.reload = 0; m[0] += n; if (!a.slot) m[1] -= n; }
  }
  load(a: Actor) { const m = a.ammo[a.slot], g = this.gun(a); if (a.state !== 'egg' || a.reload > 0 || m[0] >= g.mag || m[1] <= 0) return false; a.reload = g.reload; return true; }
  swap(a: Actor, s: 0 | 1) { if (a.slot === s) return false; a.slot = s; a.reload = 0; a.cool = 0.28; a.bloom = 0; return true; }
  /** may it fire now? If so the round is spent, and these are the ways its shot goes */
  pull(a: Actor): { o: V3; d: V3[] } | null {
    const g = this.gun(a), m = a.ammo[a.slot];
    if (a.state !== 'egg' || a.cool > 0 || a.reload > 0 || a.bonk > 0.25) return null;
    if (m[0] <= 0) { a.queue = 0; this.load(a); return null; }
    // (a burst: one pull, several rounds close together, then a wait)
    if (g.burst) a.queue = a.queue > 0 ? a.queue - 1 : g.burst - 1;
    m[0]--; a.cool = g.burst && a.queue > 0 ? 0.062 : 60 / g.rpm; a.safe = 0;
    const moving = Math.min(1, Math.hypot(a.vx, a.vz) / RUN), c = (a.aim ? g.ads : g.hip) + a.bloom + (a.aim ? 0.004 : 0.014) * moving + (a.ground ? 0 : g.ads < 0.001 ? 0.03 : 0.012), d: V3[] = [];
    for (let k = 0; k < g.pellets; k++) { const r = c * Math.sqrt(g.pellets > 1 ? (k + this.rnd()) / g.pellets : this.rnd()), t = this.rnd() * 6.283 + k * 2.4, y = a.yaw + (Math.cos(t) * r) / Math.max(0.3, Math.cos(a.pitch)), p = a.pitch + Math.sin(t) * r; d.push({ x: -Math.sin(y) * Math.cos(p), y: Math.sin(p), z: -Math.cos(y) * Math.cos(p) }); }
    a.bloom = Math.min(0.09, a.bloom + g.bloom);
    return { o: this.eye(a), d };
  }
  /** where a line first meets an egg, in units, and how far from its middle it goes through (0: right through, 1: only just) */
  private meets(q: Actor, o: V3, d: V3, at: V3) {
    const r = 0.5, h = TALL / 2 + 0.03, x = (o.x - at.x) / r, y = (o.y - at.y - h) / h, z = (o.z - at.z) / r, X = d.x / r, Y = d.y / h, Z = d.z / r, a = X * X + Y * Y + Z * Z, b = x * X + y * Y + z * Z, l = x * x + y * y + z * z, D = b * b - a * (l - 1);
    if (D < 0) return null;
    const t = (-b - Math.sqrt(D)) / a;
    return t > 0 ? { t, off: Math.sqrt(Math.max(0, l - (b * b) / a)) } : null;
  }
  /** a shot that was fired is worked out; `seen`: the time the shooter was looking at */
  fired(a: Actor, o: V3, dirs: V3[], seen = this.time, id: GunId = a.slot ? 'snapper' : a.gun) {
    const g = GUNS[id]; this.hear(a.id, o);
    if (g.lob) { const d = dirs[0]; this.toss(a, 'jam', { x: o.x + d.x * 0.6, y: o.y - 0.12 + d.y * 0.6, z: o.z + d.z * 0.6 }, { x: d.x * g.lob.v, y: d.y * g.lob.v + g.lob.up, z: d.z * g.lob.v }); this.emit({ t: 'shot', id: a.id, g: id, o, ends: [], on: [] }); return; }
    const ends: V3[] = [], on: number[] = [], sum = new Map<Actor, { n: number; mid: boolean; p: V3 }>();
    for (const d of dirs) {
      const w = this.g.solid.ray(o.x, o.y, o.z, d.x, d.y, d.z, 160);
      let t = w ? w.d : 160, who: Actor | null = null, off = 0;
      for (const q of this.actors) { if (q === a || q.state === 'out') continue; const h = this.meets(q, o, d, this.was(q, seen)); if (h && h.t < t) { t = h.t; who = q; off = h.off; } }
      const p = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
      ends.push(p); on.push(who ? who.id : w && Math.abs(p.x) < this.g.map.w / 2 - 0.35 && Math.abs(p.z) < this.g.map.d / 2 - 0.35 ? -1 : -2);
      if (!who || !this.foes(a, who)) continue;
      const mid = off < 0.36, k = t <= g.near ? 1 : t >= g.fade ? g.far : 1 - ((t - g.near) / (g.fade - g.near)) * (1 - g.far), s = sum.get(who) ?? { n: 0, mid: false, p };
      s.n += g.dmg * k * (mid || g.pellets > 1 ? 1 : 1 - ((off - 0.36) / 0.64) * (1 - EDGE)); s.mid ||= mid; sum.set(who, s);
    }
    this.emit({ t: 'shot', id: a.id, g: id, o, ends, on });
    for (const [q, s] of sum) this.hurt(q, a, s.n, s.mid && g.pellets === 1, id, s.p);
  }
  was(q: Actor, t: number): V3 {
    if (t >= this.time - 0.02 || !q.past.length) return q;
    for (let i = q.past.length - 1; i > 0; i--) { const a = q.past[i - 1], b = q.past[i]; if (a.t <= t) { const f = clamp((t - a.t) / (b.t - a.t || 1), 0, 1); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }; } }
    return q.past[0];
  }
  chilli(a: Actor, d?: V3, hard = 0.6) {
    if (a.state !== 'egg' || a.chillies <= 0) return false;
    a.chillies--; a.safe = 0;
    const c = Math.cos(a.pitch), v = CHILLI.v * (0.55 + 0.75 * clamp(hard, 0, 1)), k = d ?? { x: -Math.sin(a.yaw) * c, y: Math.sin(a.pitch), z: -Math.cos(a.yaw) * c }, e = this.eye(a);
    this.toss(a, 'chilli', { x: e.x + k.x * 0.5, y: e.y + 0.1, z: e.z + k.z * 0.5 }, { x: k.x * v + a.vx * 0.4, y: k.y * v + CHILLI.up, z: k.z * v + a.vz * 0.4 });
    return true;
  }
  private toss(a: Actor, what: 'jam' | 'chilli', p: V3, v: V3) { const f: Flying = { n: ++this.count, id: a.id, what, ...p, vx: v.x, vy: v.y, vz: v.z, t: 0 }; this.flying.push(f); this.emit({ t: 'throw', id: a.id, n: f.n, what, p, v }); }
  private boom(f: Flying) {
    const p = { x: f.x, y: f.y, z: f.z }, jam = f.what === 'jam', r = jam ? GUNS.jammer.lob!.r : CHILLI.r, by = this.actors[f.id];
    this.emit({ t: 'boom', n: f.n, what: f.what, p }); this.hear(f.id, p);
    if (jam) this.jam.push({ p, t: 6 });
    for (const q of this.actors) {
      if (q.state === 'out') continue;
      const c = { x: q.x, y: q.y + 0.5, z: q.z }, d = Math.max(0, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - 0.4);
      if (d > r || (d > 0.6 && !this.g.solid.sees({ ...p, y: p.y + 0.15 }, c) && !this.g.solid.sees({ ...p, y: p.y + 0.15 }, { ...c, y: c.y + 0.5 }))) continue;
      const k = 1 - 0.75 * (d / r), l = Math.hypot(c.x - p.x, c.z - p.z) || 1, v = { x: ((c.x - p.x) / l) * 8 * k, y: 6.5 * k, z: ((c.z - p.z) / l) * 8 * k };
      this.shove(q, v);
      if (q === by) this.hurt(q, null, (jam ? 45 : 70) * k, false, f.what, c); else if (this.foes(by, q)) this.hurt(q, by, (jam ? GUNS.jammer.dmg : CHILLI.dmg) * k, false, f.what, c);
    }
  }
  private shove(q: Actor, v: V3) { q.vx += v.x; q.vy = Math.max(q.vy, 0) + v.y; q.vz += v.z; q.ground = false; q.air = 0; this.emit({ t: 'shove', id: q.id, v }); }
  /** the wooden spoon */
  spoon(a: Actor) {
    if (a.state !== 'egg' || a.bonk > 0) return false;
    a.bonk = SPOON.every; a.safe = 0; a.reload = 0;
    this.emit({ t: 'bonk', id: a.id });
    let best: Actor | null = null, bd = SPOON.reach;
    for (const q of this.actors) { if (!this.foes(a, q) || q.state === 'out') continue; const x = q.x - a.x, z = q.z - a.z, d = Math.hypot(x, z); if (d < bd && Math.abs(q.y - a.y) < 1.4 && (-Math.sin(a.yaw) * x - Math.cos(a.yaw) * z) / (d || 1) > 0.55) { bd = d; best = q; } }
    if (best) { this.shove(best, { x: -Math.sin(a.yaw) * 6, y: 3.5, z: -Math.cos(a.yaw) * 6 }); this.hurt(best, a, SPOON.dmg, false, 'spoon', { x: best.x, y: best.y + 0.7, z: best.z }); }
    return true;
  }
  hurt(q: Actor, by: Actor | null, dmg: number, mid: boolean, how: string, p: V3) {
    if (q.state === 'out' || q.safe > 0) return;
    dmg = Math.round(dmg * this.rules.dmg * (by?.mash ? 2 : 1));
    q.hp -= dmg; q.hurtAt = this.time; if (by) q.by = by.id;
    this.emit({ t: 'hurt', id: q.id, by: by?.id ?? -1, dmg, mid, hp: Math.max(0, q.hp), p });
    if (q.hp <= 0) this.crack(q, by, how);
  }
  private crack(q: Actor, by: Actor | null, how: string) {
    by ??= this.time - q.hurtAt < 5 && q.by >= 0 && q.by !== q.id ? this.actors[q.by] : null;
    const had = this.pan.by === q.id; q.hp = 0; q.deaths++; q.reload = 0; q.queue = 0; q.aim = q.climb = q.go = false; q.hands = 0; q.mash = false; q.state = 'out'; q.t = REST + (q.bot ? this.rnd() ** 2 * 2.5 : 0); q.foe = -1;
    if (by && by !== q && by.bot !== q.bot) { if (q.bot) by.skill = better(by.skill, by.streak); else q.skill = worse(q.skill, q.streak); }
    this.emit({ t: 'crack', id: q.id, by: by?.id ?? -1, how, p: { x: q.x, y: q.y, z: q.z }, far: by ? Math.hypot(by.x - q.x, by.y - q.y, by.z - q.z) : 0 });
    if (by) {
      by.kills++; by.streak++; by.score += 100;
      if (by.streak % 5 === 0 && by.state === 'egg') { const w = PERKS[(by.streak / 5 - 1) % PERKS.length].id; this.perk(by, w); this.emit({ t: 'perk', id: by.id, what: w, streak: by.streak }); }
      if (this.mode === 'teams' || (this.mode === 'pan' && this.pan.by >= 0 && !had && this.actors[this.pan.by].team === by.team)) this.point(by.team);
    }
    if (had) this.drop(q, how === 'fall');
    this.tally();
  }
  perk(a: Actor, w: Perk) { if (w === 'shell') a.hp = Math.min(200, a.hp + 100); else if (w === 'mash') a.mash = true; else if (w === 'full') { const g = GUNS[a.gun], s = GUNS.snapper; a.ammo = [[g.mag, g.spare], [s.mag, s.spare]]; a.reload = 0; a.chillies = CHILLI.most; } else if (w === 'hands') a.hands = 20; else a.twice = true; }
  private drop(q: Actor, home: boolean) { const P = this.pan, M = this.g.map.pan; P.by = -1; P.t = home ? 0 : 15; const f = this.g.solid.floor(q.x, q.y, q.z, 0.5, 20); if (home || f < -1) Object.assign(P, M); else Object.assign(P, { x: q.x, y: f, z: q.z }); this.emit({ t: 'pan', id: q.id, got: false }); }
  tally() { this.emit({ t: 'score', team: [...this.team], who: this.actors.map((a) => [a.kills, a.deaths, a.score, a.streak]) }); }
  /** a point; enough of them and the round is won, and the next begins at once */
  private point(t: number) { const goal = MODES[this.mode].goal; this.team[t]++; if (goal && this.team[t] >= goal) { this.emit({ t: 'round', won: t }); this.team = [0, 0]; if (this.mode === 'pan') { this.pan.by = -1; this.pan.t = 0; Object.assign(this.pan, this.g.map.pan); } } }
  /** those who are doing best now: eggs cracked since they last were themselves */
  best() { return this.actors.filter((a) => !a.empty).sort((a, b) => b.streak - a.streak || b.kills - a.kills || a.id - b.id); }

  move(a: Actor, i: Input, dt: number) {
    if (a.state === 'out') return;
    step(this.g, a, i, dt, undefined, this.rules.pull);
  }
  /** everything but the player's own movement (`mine`), which the game has already done */
  tick(dt: number, mine: Actor | null) {
    this.time += dt; while (this.noise.length && this.noise[0].t < this.time - 6) this.noise.shift();
    for (const j of this.jam) j.t -= dt; this.jam = this.jam.filter((j) => j.t > 0);
    for (const [id, b] of this.brains) { const a = this.actors[id]; if (a.state !== 'out') this.move(a, b.think(dt), dt); this.handle(a, dt); }
    for (const a of this.actors) {
      a.past.push({ t: this.time, x: a.x, y: a.y, z: a.z }); while (a.past.length > 2 && a.past[0].t < this.time - 0.6) a.past.shift();
      if (!a.bot && a !== mine) a.cool = Math.max(0, a.cool - dt);
      this.live(a, dt);
    }
    this.flying = this.flying.filter((f) => { if (!fly(this.g.solid, f, dt) && !(f.what === 'jam' && this.actors.some((q) => q.id !== f.id && q.state !== 'out' && this.foes(this.actors[f.id], q) && Math.hypot(q.x - f.x, q.y + 0.55 - f.y, q.z - f.z) < 0.75))) return true; this.boom(f); return false; });
    this.items.forEach((i) => { if (i.back > 0) i.back -= dt; });
    if (this.mode === 'pan') this.carry(dt); else if (this.mode === 'nest') this.claim(dt);
  }
  private live(a: Actor, dt: number) {
    a.safe = Math.max(0, a.safe - dt);
    if (a.state === 'out') { if (a.empty) return; if ((a.t -= dt) <= 0 && (a.bot || a.go)) this.spawn(a); return; }
    if (a.y < -7) return this.crack(a, null, 'fall');
    if (a.ground) for (const j of this.jam) if (Math.hypot(a.x - j.p.x, a.z - j.p.z) < 1.5 && Math.abs(a.y - j.p.y) < 1) a.stick = 0.25;
    if (this.time - a.hurtAt > 4 && a.hp < 100) a.hp = Math.min(100, a.hp + dt * 12 * this.rules.heal);
    this.items.forEach((i, n) => {
      if (i.back > 0 || Math.hypot(a.x - i.p.x, a.z - i.p.z) > 1 || Math.abs(a.y - i.p.y) > 1.2) return;
      const m = a.ammo[0], g = GUNS[a.gun];
      if (i.what === 'tin') { if (m[1] >= g.spare) return; m[1] = Math.min(g.spare, m[1] + g.mag * 2); } else { if (a.chillies >= CHILLI.most) return; a.chillies++; }
      i.back = i.what === 'tin' ? 12 : 16; this.emit({ t: 'pick', n, id: a.id, back: i.back });
    });
  }
  private carry(dt: number) {
    const P = this.pan, a = this.actors[P.by];
    if (a) { P.x = a.x; P.y = a.y; P.z = a.z; return; }
    if (P.t > 0 && (P.t -= dt) <= 0) Object.assign(P, this.g.map.pan);
    for (const q of this.actors) if (q.state === 'egg' && Math.hypot(q.x - P.x, q.z - P.z) < 1.1 && Math.abs(q.y - P.y) < 1.4) { P.by = q.id; P.t = 0; q.score += 50; this.emit({ t: 'pan', id: q.id, got: true }); return; }
  }
  private claim(dt: number) {
    const N = this.nest, p = this.g.map.nests[N.n], on = [0, 0];
    for (const q of this.actors) if (q.state === 'egg' && Math.hypot(q.x - p.x, q.z - p.z) < NEST && Math.abs(q.y - p.y) < 1.6) on[q.team]++;
    N.on = on[0] && on[1] ? -2 : on[0] ? 0 : on[1] ? 1 : -1;
    if (N.on < 0) return;
    if (N.team !== N.on) { N.f -= dt / 3; if (N.f <= 0) { N.f = 0; N.team = N.on; } return; }
    if ((N.f += (dt * Math.min(2, 0.75 + on[N.on] * 0.25)) / 9) < 1) return;
    const t = N.on; for (const q of this.actors) if (q.team === t && q.state === 'egg' && Math.hypot(q.x - p.x, q.z - p.z) < NEST) q.score += 150;
    N.n = (N.n + 1 + Math.floor(this.rnd() * (this.g.map.nests.length - 1))) % this.g.map.nests.length; N.f = 0; N.team = -1; this.emit({ t: 'nest', n: N.n, team: t }); this.point(t); this.tally();
  }
}
/** how near to the middle of the nest counts as being on it */
export const NEST = 2.4;
