import { BOTS, CHILLI, GUNS, MODES, PRIMARIES, SPOON, cleanLook, type GunId, type Level, type Look, type ModeId, type V3 } from './data.ts';
import { LOOP, MAPS, TRAIN, rail, triangles, type MapDef, type MapId } from './maps.ts';
import { Nav, type Packed } from './nav.ts';
import { Solid } from './solid.ts';
import { Brain } from './brain.ts';
/**
 * The game itself: eggs, what they shoot, and what becomes of them. No picture and no sound: everything that happens is told
 * to `emit`, so it runs the same in a browser, for friends over a line, and in Node for the bots' balance.
 */
export type State = 'egg' | 'chick' | 'out';
export interface Input { mx: number; mz: number; jump: boolean; roll: boolean; aim: boolean }
export interface Actor {
  id: number; name: string; bot: boolean; team: number; look: Look; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number;
  ground: boolean; hp: number; state: State; t: number; safe: number; gun: GunId; next: GunId; slot: 0 | 1; ammo: [number, number][]; reload: number; cool: number; bloom: number; chillies: number; bonk: number;
  roll: number; spin: number; aim: boolean; kills: number; deaths: number; score: number; streak: number; hurtAt: number; by: number; air: number; hopped: number; stick: number; ago: number;
  past: { t: number; x: number; y: number; z: number }[];
}
export type Ev =
  | { t: 'shot'; id: number; g: GunId; o: V3; ends: V3[]; on: number[] } | { t: 'throw'; id: number; n: number; what: 'jam' | 'chilli'; p: V3; v: V3 } | { t: 'boom'; n: number; what: 'jam' | 'chilli'; p: V3 }
  | { t: 'hurt'; id: number; by: number; dmg: number; crown: boolean; hp: number; p: V3 } | { t: 'crack'; id: number; by: number; how: string; p: V3; chick: boolean } | { t: 'caught'; id: number; by: number; p: V3; how: string }
  | { t: 'home'; id: number; n: number } | { t: 'spawn'; id: number; p: V3; yaw: number; gun: GunId } | { t: 'pick'; n: number; id: number; back: number } | { t: 'bonk'; id: number } | { t: 'pad'; id: number; n: number } | { t: 'shove'; id: number; v: V3 }
  | { t: 'score'; team: [number, number]; who: [number, number, number, number][] } | { t: 'phase'; phase: Phase; time: number; won: number; map: MapId; mode: ModeId; n: number } | { t: 'who'; id: number; name: string; bot: boolean; team: number; look: Look } | { t: 'honk'; id: number };
export type Phase = 'ready' | 'live' | 'over';
export interface Item { what: 'tin' | 'plaster'; p: V3; back: number }
export interface Flying { n: number; id: number; what: 'jam' | 'chilli'; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
export const R = 0.42, TALL = 1.16, EYE = 0.86;
const RUN = 7.2, JUMP = 9.1, G = 25, ROLL = 11.8;
export interface Ground { map: MapDef; solid: Solid; nav: Nav }
const RAILS = Array.from({ length: 100 }, (_, i) => rail((i * LOOP) / 100));
const made = new Map<MapId, Ground>();
/** a place, worked out once */
export function ground(id: MapId, kit: Record<string, number[]>, navs?: Partial<Record<MapId, Packed>>): Ground {
  let g = made.get(id);
  if (!g) { const map = MAPS[id], solid = new Solid(triangles(map, kit)); made.set(id, (g = { map, solid, nav: navs?.[id] ? Nav.from(solid, navs[id]!) : new Nav(solid).build(map.w, map.d, map.pads, id === 'fridge' ? 27.4 : 40, map.train ? (x, z) => Math.min(...RAILS.map((p) => Math.hypot(x - p.x, z - p.z))) < 1.9 : undefined) })); }
  return g;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** one egg's movement for a moment. The same for the player, the bots and a friend's own browser */
export function step(g: Ground, a: Actor, i: Input, dt: number, on?: (what: 'jump' | 'land' | 'pad' | 'roll', n: number) => void) {
  const chick = a.state === 'chick', gun = GUNS[a.slot ? 'snapper' : a.gun];
  a.stick = Math.max(0, a.stick - dt);
  if (a.roll > 0) a.roll = Math.max(0, a.roll - dt);
  a.spin = Math.max(0, a.spin - dt);
  let l = Math.hypot(i.mx, i.mz);
  const mx = l > 1 ? i.mx / l : i.mx, mz = l > 1 ? i.mz / l : i.mz;
  l = Math.min(1, l);
  if (i.roll && a.roll <= 0 && a.spin <= 0 && a.ground && !chick && l > 0.2) { a.roll = 0.62; a.spin = 1.25; const s = Math.sin(a.yaw), c = Math.cos(a.yaw), x = mx * c + mz * s, z = -mx * s + mz * c, q = Math.hypot(x, z) || 1; a.vx = (x / q) * ROLL; a.vz = (z / q) * ROLL; on?.('roll', 0); }
  if (a.roll > 0) { const k = Math.exp(-dt * 0.55); a.vx *= k; a.vz *= k; }
  else {
    const v = RUN * (chick ? 1.16 : gun.walk) * (i.aim && !chick ? 0.62 : 1) * (a.stick > 0 ? 0.5 : 1), s = Math.sin(a.yaw), c = Math.cos(a.yaw), wx = (mx * c + mz * s) * v, wz = (-mx * s + mz * c) * v;
    // (in the air what one has is mostly kept: a bounce pad's throw is not undone by letting go)
    const k = a.ground ? 1 - Math.exp(-dt * (l > 0 ? 13 : 11)) : 1 - Math.exp(-dt * (l > 0 ? 3.4 : a.air > 0.9 ? 0.05 : 0.7));
    if (a.ground || l > 0 || true) { a.vx += (wx - a.vx) * k; a.vz += (wz - a.vz) * k; }
  }
  a.hopped = Math.max(0, a.hopped - dt); a.ago = a.ground ? 0 : a.ago + dt;
  if (i.jump && a.hopped <= 0 && a.ago < 0.1) { a.vy = JUMP * (chick ? 1.04 : 1); a.ground = false; a.hopped = 0.28; a.ago = 1; on?.('jump', 0); }
  a.vy = Math.max(-34, a.vy - G * dt);
  const n = Math.max(1, Math.ceil((Math.hypot(a.vx, a.vy, a.vz) * dt) / 0.2)), h = dt / n, was = a.ground, fell = a.vy;
  let ground = false;
  for (let k = 0; k < n; k++) {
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
  g.map.pads.forEach((p, k) => {
    if (a.hopped > 0 && a.vy > 2) return;
    // (jumping at one is enough: it need not be landed on)
    if (Math.hypot(a.x - p.x, a.z - p.z) > p.r + 0.55 || a.y < p.y - 1.9 || a.y > p.y + 0.35 || a.vy > 1 || (a.y < p.y - 0.5 && a.ground)) return;
    a.y = Math.max(a.y, p.y + 0.05);
    const up = Math.sqrt(2 * G * Math.max(1, p.top - a.y)), t = up / G + Math.sqrt((2 * Math.max(0.2, p.top - p.to.y)) / G);
    a.vy = up; a.vx = (p.to.x - a.x) / t; a.vz = (p.to.z - a.z) / t; a.ground = false; a.hopped = 0.4; a.air = 1; a.ago = 1; a.roll = 0;
    on?.('pad', k);
  });
}
/** an egg is two balls, the wider below */
function body(s: Solid, a: V3, on: (x: number, y: number, z: number) => void) {
  const p = { x: a.x, y: a.y + R, z: a.z };
  if (s.push(p, R, on)) { a.x = p.x; a.y = p.y - R; a.z = p.z; }
  const q = { x: a.x, y: a.y + 0.82, z: a.z };
  if (s.push(q, 0.33, on)) { a.x = q.x; a.y = q.y - 0.82; a.z = q.z; }
}
/** a jar or a chilli in the air; true when it has gone off */
export function fly(s: Solid, f: Flying, dt: number): boolean {
  f.t += dt;
  const n = Math.max(1, Math.ceil((Math.hypot(f.vx, f.vy, f.vz) * dt) / 0.4)), h = dt / n;
  for (let k = 0; k < n; k++) {
    f.vy -= (f.what === 'jam' ? 13 : 21) * h;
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
  phase: Phase = 'ready'; time = 0; clock = 4; n = 0; team: [number, number] = [0, 0]; won = -1;
  flying: Flying[] = []; items: Item[] = []; nests: number[] = []; jam: { p: V3; t: number }[] = [];
  goose = { x: 0, y: 0, z: 0, yaw: 0, mood: 0, path: [] as V3[], wait: 1 };
  /** a guest's copy: what happens is told to it, not decided here */
  copy = false; rnd: () => number; private readonly brains = new Map<number, Brain>(); private count = 0; private beat = 0;
  constructor(g: Ground, mode: ModeId, level: Level, rnd: () => number = Math.random) {
    this.g = g; this.mode = mode; this.level = level; this.rnd = rnd;
    this.items = [...g.map.tins.map((p) => ({ what: 'tin' as const, p, back: 0 })), ...g.map.plasters.map((p) => ({ what: 'plaster' as const, p, back: 0 }))];
    for (const i of this.items) { const f = g.solid.floor(i.p.x, i.p.y, i.p.z, 1.4, 8); if (f > -9) i.p = { ...i.p, y: f }; }
    this.nests = g.map.nests.map(() => 0);
    const s = g.nav.random(rnd, { x: 0, y: 0, z: 0 }, 14); Object.assign(this.goose, { x: s.x, y: s.y, z: s.z });
  }
  get teams() { return MODES[this.mode].teams; }
  add(name: string, bot: boolean, team = 0, look?: Partial<Look>, gun: GunId = 'spudder'): Actor {
    const a: Actor = { id: this.actors.length, name, bot, team, look: cleanLook(look), x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ground: false, hp: 100, state: 'out', t: 0, safe: 0, gun, next: gun, slot: 0, ammo: [[0, 0], [0, 0]], reload: 0, cool: 0, bloom: 0, chillies: CHILLI.carry, bonk: 0, roll: 0, spin: 0, aim: false, kills: 0, deaths: 0, score: 0, streak: 0, hurtAt: -99, by: -1, air: 0, hopped: 0, stick: 0, ago: 0, past: [] };
    this.actors.push(a);
    if (bot) this.brains.set(a.id, new Brain(this, a));
    return a;
  }
  /** fill up with bots */
  fill(size: number, look: (n: number) => Look) {
    const used = new Set(this.actors.map((a) => a.name)), names = BOTS.filter((n) => !used.has(n)).sort(() => this.rnd() - 0.5);
    while (this.actors.length < size) { const n = this.actors.length, t = this.teams ? (this.actors.filter((a) => a.team === 0).length <= this.actors.filter((a) => a.team === 1).length ? 0 : 1) : n; this.add(names.pop() ?? `Egg ${n}`, true, t, look(n), PRIMARIES[Math.floor(this.rnd() * 6)]); }
  }
  /** a person sits down where a bot was */
  seat(name: string, look: Look, gun: GunId): Actor | null {
    const n = (t: number) => this.actors.filter((a) => !a.bot && a.team === t).length, l = this.actors.filter((a) => a.bot), want = n(0) <= n(1) ? 0 : 1, a = (this.teams ? l.find((q) => q.team === want) : null) ?? l[0];
    if (!a) return null;
    this.brains.delete(a.id); a.bot = false; a.name = name; a.look = cleanLook(look); a.gun = a.next = PRIMARIES.includes(gun) ? gun : 'spudder'; a.kills = a.deaths = a.score = a.streak = 0;
    this.who(a); this.spawn(a); this.tally();
    return a;
  }
  unseat(a: Actor) { a.bot = true; a.name = BOTS.find((n) => !this.actors.some((q) => q.name === n)) ?? 'Leftover'; this.brains.set(a.id, new Brain(this, a)); this.who(a); this.tally(); }
  who(a: Actor) { this.emit({ t: 'who', id: a.id, name: a.name, bot: a.bot, team: a.team, look: a.look }); }
  start() { this.phase = 'ready'; this.clock = 3.5; for (const a of this.actors) this.spawn(a); this.tell(); this.tally(); }
  private tell() { this.emit({ t: 'phase', phase: this.phase, time: this.clock, won: this.won, map: this.g.map.id, mode: this.mode, n: this.n }); }
  foes(a: Actor, b: Actor) { return a !== b && (!this.teams || a.team !== b.team); }

  spawn(a: Actor) {
    const S = this.g.map.spawns, l = this.teams ? S[a.team] : [...S[0], ...S[1], ...this.g.map.nests];
    let best = l[0], bs = -1e9;
    for (const p of l) { let s = this.rnd() * 5; for (const q of this.actors) if (q !== a && q.state !== 'out') { const d = Math.hypot(q.x - p.x, (q.y - p.y) * 1.5, q.z - p.z); if (this.foes(a, q)) s -= Math.max(0, 22 - d) * (d < 9 ? 3 : 1); else if (d < 2) s -= 30; } if (s > bs) { bs = s; best = p; } }
    const n = this.g.nav.near(best, true) ?? this.g.nav.random(this.rnd);
    a.gun = a.next;
    this.put(a, { x: n.x, y: n.y + 0.05, z: n.z }, Math.atan2(n.x, n.z) + (this.g.map.id === 'fridge' ? 0 : 0));
    this.emit({ t: 'spawn', id: a.id, p: { x: a.x, y: a.y, z: a.z }, yaw: a.yaw, gun: a.gun });
  }
  put(a: Actor, p: V3, yaw: number) {
    const g = GUNS[a.gun], s = GUNS.snapper;
    Object.assign(a, { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, hp: 100, state: 'egg', t: 0, safe: 1.6, slot: 0, ammo: [[g.mag, g.spare], [s.mag, s.spare]], reload: 0, cool: 0.2, bloom: 0, chillies: CHILLI.carry, roll: 0, spin: 0, streak: 0, stick: 0, past: [], hurtAt: -99, ground: false });
  }
  gun(a: Actor) { return GUNS[a.slot ? 'snapper' : a.gun]; }
  eye(a: Actor): V3 { return { x: a.x, y: a.y + (a.state === 'chick' ? 0.42 : EYE), z: a.z }; }

  /** reloading, swapping and cooling down: also run by a friend's own browser for itself */
  handle(a: Actor, dt: number) {
    a.cool = Math.max(0, a.cool - dt); a.bonk = Math.max(0, a.bonk - dt); a.bloom = Math.max(0, a.bloom - dt * (0.03 + a.bloom * 6));
    if (a.reload > 0 && (a.reload -= dt) <= 0) { const m = a.ammo[a.slot], g = this.gun(a), n = Math.min(g.mag - m[0], m[1]); a.reload = 0; m[0] += n; if (!a.slot) m[1] -= n; }
  }
  load(a: Actor) { const m = a.ammo[a.slot], g = this.gun(a); if (a.state !== 'egg' || a.reload > 0 || m[0] >= g.mag || m[1] <= 0) return false; a.reload = g.reload; return true; }
  swap(a: Actor, s: 0 | 1) { if (a.slot === s) return false; a.slot = s; a.reload = 0; a.cool = 0.28; a.bloom = 0; return true; }
  /** may it fire now? If so the round is spent, and these are the ways its shot goes */
  pull(a: Actor): { o: V3; d: V3[] } | null {
    const g = this.gun(a), m = a.ammo[a.slot];
    if (a.state !== 'egg' || a.cool > 0 || a.reload > 0 || a.roll > 0 || a.bonk > 0.25 || this.phase !== 'live') return null;
    if (m[0] <= 0) { this.load(a); return null; }
    m[0]--; a.cool = 60 / g.rpm; a.safe = 0;
    const moving = Math.min(1, Math.hypot(a.vx, a.vz) / RUN), c = (a.aim ? g.ads : g.hip) + a.bloom + (a.aim ? 0.004 : 0.014) * moving + (a.ground ? 0 : g.ads < 0.001 ? 0.05 : 0.02), d: V3[] = [];
    for (let k = 0; k < g.pellets; k++) { const r = c * Math.sqrt(g.pellets > 1 ? (k + this.rnd()) / g.pellets : this.rnd()), t = this.rnd() * 6.283 + k * 2.4, y = a.yaw + (Math.cos(t) * r) / Math.max(0.3, Math.cos(a.pitch)), p = a.pitch + Math.sin(t) * r; d.push({ x: -Math.sin(y) * Math.cos(p), y: Math.sin(p), z: -Math.cos(y) * Math.cos(p) }); }
    a.bloom = Math.min(0.09, a.bloom + g.bloom);
    return { o: this.eye(a), d };
  }
  /** where a line first meets an egg, in units, and how high up it */
  private meets(q: Actor, o: V3, d: V3, at: V3) {
    const chick = q.state === 'chick', r = chick ? 0.36 : 0.47, h = chick ? 0.36 : TALL / 2 + 0.03, x = (o.x - at.x) / r, y = (o.y - at.y - h) / h, z = (o.z - at.z) / r, X = d.x / r, Y = d.y / h, Z = d.z / r, a = X * X + Y * Y + Z * Z, b = x * X + y * Y + z * Z, c = x * x + y * y + z * z - 1, D = b * b - a * c;
    if (D < 0) return null;
    const t = (-b - Math.sqrt(D)) / a;
    return t > 0 ? { t, high: (o.y + d.y * t - at.y) / (h * 2) } : null;
  }
  /** a shot that was fired is worked out; `seen`: the time the shooter was looking at */
  fired(a: Actor, o: V3, dirs: V3[], seen = this.time, id: GunId = a.slot ? 'snapper' : a.gun) {
    const g = GUNS[id];
    if (g.lob) { const d = dirs[0]; this.toss(a, 'jam', { x: o.x + d.x * 0.6, y: o.y - 0.12 + d.y * 0.6, z: o.z + d.z * 0.6 }, { x: d.x * g.lob.v, y: d.y * g.lob.v + g.lob.up, z: d.z * g.lob.v }); this.emit({ t: 'shot', id: a.id, g: id, o, ends: [], on: [] }); return; }
    const ends: V3[] = [], on: number[] = [], sum = new Map<Actor, { n: number; crown: boolean; p: V3 }>();
    for (const d of dirs) {
      const w = this.g.solid.ray(o.x, o.y, o.z, d.x, d.y, d.z, 160);
      let t = w ? w.d : 160, who: Actor | null = null, high = 0;
      for (const q of this.actors) { if (q === a || q.state === 'out') continue; const h = this.meets(q, o, d, this.was(q, seen)); if (h && h.t < t) { t = h.t; who = q; high = h.high; } }
      const p = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
      ends.push(p); on.push(who ? who.id : w ? -1 : -2);
      if (!who || !this.foes(a, who)) { if (this.mode === 'goose' && Math.hypot(p.x - this.goose.x, p.z - this.goose.z) < 1.2 && Math.abs(p.y - this.goose.y - 1.4) < 1.6) this.spook(a); continue; }
      const crown = high > 0.72 && who.state === 'egg', k = t <= g.near ? 1 : t >= g.fade ? g.far : 1 - ((t - g.near) / (g.fade - g.near)) * (1 - g.far), s = sum.get(who) ?? { n: 0, crown: false, p };
      s.n += g.dmg * k * (crown ? g.crown : 1); s.crown ||= crown; sum.set(who, s);
    }
    this.emit({ t: 'shot', id: a.id, g: id, o, ends, on });
    for (const [q, s] of sum) this.hurt(q, a, s.n, s.crown, id, s.p);
  }
  private was(q: Actor, t: number): V3 {
    if (t >= this.time - 0.02 || !q.past.length) return q;
    for (let i = q.past.length - 1; i > 0; i--) { const a = q.past[i - 1], b = q.past[i]; if (a.t <= t) { const f = clamp((t - a.t) / (b.t - a.t || 1), 0, 1); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f }; } }
    return q.past[0];
  }
  chilli(a: Actor, d?: V3) {
    if (a.state !== 'egg' || a.chillies <= 0 || a.roll > 0 || this.phase !== 'live') return false;
    a.chillies--; a.safe = 0;
    const c = Math.cos(a.pitch), k = d ?? { x: -Math.sin(a.yaw) * c, y: Math.sin(a.pitch), z: -Math.cos(a.yaw) * c }, e = this.eye(a);
    this.toss(a, 'chilli', { x: e.x + k.x * 0.5, y: e.y + 0.1, z: e.z + k.z * 0.5 }, { x: k.x * CHILLI.v + a.vx * 0.4, y: k.y * CHILLI.v + CHILLI.up, z: k.z * CHILLI.v + a.vz * 0.4 });
    return true;
  }
  private toss(a: Actor, what: 'jam' | 'chilli', p: V3, v: V3) { const f: Flying = { n: ++this.count, id: a.id, what, ...p, vx: v.x, vy: v.y, vz: v.z, t: 0 }; this.flying.push(f); this.emit({ t: 'throw', id: a.id, n: f.n, what, p, v }); }
  private boom(f: Flying) {
    const p = { x: f.x, y: f.y, z: f.z }, jam = f.what === 'jam', r = jam ? GUNS.jammer.lob!.r : CHILLI.r, by = this.actors[f.id];
    this.emit({ t: 'boom', n: f.n, what: f.what, p });
    if (jam) this.jam.push({ p, t: 6 });
    for (const q of this.actors) {
      if (q.state === 'out') continue;
      const c = { x: q.x, y: q.y + 0.5, z: q.z }, d = Math.max(0, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - 0.4);
      if (d > r || (d > 0.6 && !this.g.solid.sees({ ...p, y: p.y + 0.15 }, c) && !this.g.solid.sees({ ...p, y: p.y + 0.15 }, { ...c, y: c.y + 0.5 }))) continue;
      const k = 1 - 0.75 * (d / r), l = Math.hypot(c.x - p.x, c.z - p.z) || 1, v = { x: ((c.x - p.x) / l) * 8 * k, y: 6.5 * k, z: ((c.z - p.z) / l) * 8 * k };
      this.shove(q, v);
      if (q === by) this.hurt(q, null, (jam ? 45 : 70) * k, false, f.what, c); else if (this.foes(by, q)) this.hurt(q, by, (jam ? GUNS.jammer.dmg : CHILLI.dmg) * k, false, f.what, c);
    }
    if (this.mode === 'goose' && Math.hypot(this.goose.x - p.x, this.goose.z - p.z) < r + 1) this.spook(by);
  }
  private shove(q: Actor, v: V3) { q.vx += v.x; q.vy = Math.max(q.vy, 0) + v.y; q.vz += v.z; q.ground = false; q.air = 0; this.emit({ t: 'shove', id: q.id, v }); }
  /** the wooden spoon */
  spoon(a: Actor) {
    if (a.state !== 'egg' || a.bonk > 0 || a.roll > 0 || this.phase !== 'live') return false;
    a.bonk = SPOON.every; a.safe = 0; a.reload = 0;
    this.emit({ t: 'bonk', id: a.id });
    let best: Actor | null = null, bd = SPOON.reach;
    for (const q of this.actors) { if (!this.foes(a, q) || q.state === 'out') continue; const x = q.x - a.x, z = q.z - a.z, d = Math.hypot(x, z); if (d < bd && Math.abs(q.y - a.y) < 1.4 && (-Math.sin(a.yaw) * x - Math.cos(a.yaw) * z) / (d || 1) > 0.55) { bd = d; best = q; } }
    if (best) { this.shove(best, { x: -Math.sin(a.yaw) * 6, y: 3.5, z: -Math.cos(a.yaw) * 6 }); this.hurt(best, a, SPOON.dmg, false, 'spoon', { x: best.x, y: best.y + 0.7, z: best.z }); }
    return true;
  }
  hurt(q: Actor, by: Actor | null, dmg: number, crown: boolean, how: string, p: V3) {
    if (q.state === 'out' || q.safe > 0 || this.phase === 'over') return;
    if (q.state === 'chick') { if (q.t < 6.7) this.caught(q, by, how); return; }
    if (q.roll > 0) dmg *= 0.6;
    dmg = Math.round(dmg);
    q.hp -= dmg; q.hurtAt = this.time; if (by) q.by = by.id;
    this.emit({ t: 'hurt', id: q.id, by: by?.id ?? -1, dmg, crown, hp: Math.max(0, q.hp), p });
    if (q.hp <= 0) this.crack(q, by, how);
  }
  private crack(q: Actor, by: Actor | null, how: string) {
    const out = how === 'fall';
    by ??= this.time - q.hurtAt < 5 && q.by >= 0 && q.by !== q.id ? this.actors[q.by] : null;
    q.hp = 0; q.deaths++; q.reload = 0; q.roll = 0; q.aim = false; q.state = out ? 'out' : 'chick'; q.t = out ? 2.4 : 7;
    if (by) { by.kills++; by.streak++; by.score += 100; if (this.mode === 'teams') this.team[by.team]++; if (by.streak % 3 === 0 && by.state === 'egg') { by.hp = Math.min(150, by.hp + 50); by.chillies = Math.min(3, by.chillies + 1); } }
    this.emit({ t: 'crack', id: q.id, by: by?.id ?? -1, how, p: { x: q.x, y: q.y, z: q.z }, chick: !out });
    this.tally(); this.judge();
  }
  private caught(q: Actor, by: Actor | null, how: string) { q.state = 'out'; q.t = 2.2; if (by && by !== q) by.score += 25; this.emit({ t: 'caught', id: q.id, by: by?.id ?? -1, p: { x: q.x, y: q.y, z: q.z }, how }); this.tally(); }
  tally() { this.emit({ t: 'score', team: [Math.floor(this.team[0]), Math.floor(this.team[1])], who: this.actors.map((a) => [a.kills, a.deaths, a.score, a.streak]) }); }
  private judge() {
    const goal = MODES[this.mode].goal;
    if (this.phase !== 'live') return;
    if (this.teams) { if (Math.max(...this.team) >= goal) this.finish(); } else if (this.actors.some((a) => a.kills >= goal)) this.finish();
  }
  best() { return [...this.actors].sort((a, b) => b.kills - a.kills || b.score - a.score || a.deaths - b.deaths); }
  finish() { this.phase = 'over'; this.clock = 11; this.won = this.teams ? (Math.floor(this.team[0]) === Math.floor(this.team[1]) ? -1 : this.team[0] > this.team[1] ? 0 : 1) : this.best()[0].id; this.tell(); }
  spook(by: Actor) { if (this.goose.mood > 2) return; this.goose.mood = 4; this.goose.path = []; this.goose.wait = 0; this.emit({ t: 'honk', id: by.id }); }

  move(a: Actor, i: Input, dt: number) {
    if (a.state === 'out') return;
    step(this.g, a, i, dt, (w, n) => { if (w === 'pad') this.emit({ t: 'pad', id: a.id, n }); });
  }
  /** everything but the player's own movement (`mine`), which the game has already done */
  tick(dt: number, mine: Actor | null) {
    this.time += dt; this.clock -= dt;
    for (const j of this.jam) j.t -= dt; this.jam = this.jam.filter((j) => j.t > 0);
    if (this.phase === 'ready' && this.clock <= 0) { this.phase = 'live'; this.clock = MODES[this.mode].time; this.tell(); }
    else if (this.phase === 'live' && this.clock <= 0) this.finish();
    if (this.phase !== 'over') for (const [id, b] of this.brains) { const a = this.actors[id]; if (a.state !== 'out') { const i = b.think(dt); if (this.phase === 'live') this.move(a, i, dt); } this.handle(a, dt); }
    for (const a of this.actors) {
      a.past.push({ t: this.time, x: a.x, y: a.y, z: a.z }); while (a.past.length > 2 && a.past[0].t < this.time - 0.6) a.past.shift();
      if (!a.bot && a !== mine) a.cool = Math.max(0, a.cool - dt);
      this.live(a, dt);
    }
    this.flying = this.flying.filter((f) => { if (!fly(this.g.solid, f, dt) && !(f.what === 'jam' && this.actors.some((q) => q.id !== f.id && q.state !== 'out' && this.foes(this.actors[f.id], q) && Math.hypot(q.x - f.x, q.y + 0.55 - f.y, q.z - f.z) < 0.75))) return true; this.boom(f); return false; });
    this.items.forEach((i) => { if (i.back > 0) i.back -= dt; });
    this.nests = this.nests.map((n) => Math.max(0, n - dt));
    if (this.g.map.train && this.phase === 'live') this.train();
    if (this.mode === 'goose') this.walk(dt);
  }
  private live(a: Actor, dt: number) {
    a.safe = Math.max(0, a.safe - dt);
    if (this.phase === 'over') return;
    if (a.state === 'out') { if ((a.t -= dt) <= 0) this.spawn(a); return; }
    if (a.y < -7) { if (a.state === 'egg') this.crack(a, null, 'fall'); else { this.caught(a, null, 'fall'); } return; }
    if (a.ground) for (const j of this.jam) if (Math.hypot(a.x - j.p.x, a.z - j.p.z) < 2.6 && Math.abs(a.y - j.p.y) < 1) a.stick = 0.25;
    if (a.state === 'chick') {
      if ((a.t -= dt) <= 0) return this.caught(a, null, 'time');
      this.g.map.nests.forEach((p, n) => { if (a.state === 'chick' && this.nests[n] <= 0 && a.t < 6.6 && Math.hypot(a.x - p.x, a.z - p.z) < 1.3 && Math.abs(a.y - p.y) < 1.3) this.nested(a, n); });
      return;
    }
    if (this.time - a.hurtAt > 6 && a.hp < 100) a.hp = Math.min(100, a.hp + dt * 11);
    this.items.forEach((i, n) => {
      if (i.back > 0 || Math.hypot(a.x - i.p.x, a.z - i.p.z) > 1 || Math.abs(a.y - i.p.y) > 1.2) return;
      const m = a.ammo[0], g = GUNS[a.gun];
      if (i.what === 'tin') { if (m[1] >= g.spare && a.chillies >= CHILLI.carry) return; m[1] = Math.min(g.spare, m[1] + g.mag * 2); a.chillies = Math.max(a.chillies, CHILLI.carry); } else { if (a.hp >= 100) return; a.hp = Math.min(100, a.hp + 50); }
      i.back = i.what === 'tin' ? 12 : 16; this.emit({ t: 'pick', n, id: a.id, back: i.back });
    });
  }
  private nested(a: Actor, n: number) { this.nests[n] = 9; a.state = 'egg'; a.hp = 100; a.safe = 1; a.t = 0; a.cool = 0.3; const m = a.ammo[0]; m[0] = GUNS[a.gun].mag; m[1] = Math.max(m[1], GUNS[a.gun].mag); a.score += 50; this.emit({ t: 'home', id: a.id, n }); this.tally(); }
  private train() {
    for (const c of TRAIN.cars) {
      const p = rail(this.time * TRAIN.v + c), s = Math.sin(p.yaw), k = Math.cos(p.yaw);
      for (const a of this.actors) {
        if (a.state === 'out' || a.y > 2.6) continue;
        const x = a.x - p.x, z = a.z - p.z, u = x * k - z * s, w = x * s + z * k;
        if (Math.abs(u) > 3.5 || Math.abs(w) > 1.7) continue;
        const side = w >= 0 ? 1 : -1;
        if (this.time - (this.bumped.get(a.id) ?? -9) > 1.6) { this.bumped.set(a.id, this.time); a.hopped = 0.4; this.shove(a, { x: k * 4 + s * side * 12, y: 8.5, z: -s * 4 + k * side * 12 }); this.hurt(a, null, 40, false, 'train', { x: a.x, y: a.y + 0.5, z: a.z }); }
      }
    }
  }
  private walk(dt: number) {
    const G_ = this.goose, N = this.g.nav;
    G_.mood = Math.max(0, G_.mood - dt);
    if (this.phase !== 'live') return;
    if (!G_.path.length) { if ((G_.wait -= dt) <= 0 || G_.mood > 0) { const to = N.random(this.rnd, { x: 0, y: 0, z: 0 }, 24), p = N.path(G_, to, 3); G_.path = p ? p.slice(1, 26).map((q) => ({ x: q.s.x, y: q.s.y, z: q.s.z })) : []; G_.wait = 1 + this.rnd() * 3; } }
    else { const q = G_.path[0], x = q.x - G_.x, z = q.z - G_.z, d = Math.hypot(x, z), v = (G_.mood > 0 ? 7 : 2.3) * dt; const want = Math.atan2(-x, -z); G_.yaw += Math.atan2(Math.sin(want - G_.yaw), Math.cos(want - G_.yaw)) * Math.min(1, dt * 7); if (d <= v) { Object.assign(G_, { x: q.x, z: q.z, y: q.y }); G_.path.shift(); } else { G_.x += (x / d) * v; G_.z += (z / d) * v; G_.y += (q.y - G_.y) * Math.min(1, dt * 9); } }
    if ((this.beat -= dt) > 0) return;
    this.beat = 0.5;
    const n = [0, 0];
    for (const a of this.actors) if (a.state === 'egg' && Math.hypot(a.x - G_.x, a.z - G_.z) < 6.5 && Math.abs(a.y - G_.y) < 3.2) n[a.team]++;
    const w = n[0] > n[1] ? 0 : n[1] > n[0] ? 1 : null;
    this.holder = w ?? -1;
    if (w !== null) { this.team[w] += 0.5; for (const a of this.actors) if (a.team === w && a.state === 'egg' && Math.hypot(a.x - G_.x, a.z - G_.z) < 6.5) a.score += 5; if (this.team[w] % 1 === 0) this.tally(); this.judge(); }
  }
  holder = -1;
  private readonly bumped = new Map<number, number>();
}
export { LOOP };
