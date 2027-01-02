import { AMMO, BIRD, CASES, DRUMS, INTEL, SEA, START, type Vec } from './level.ts';
import { GUNS, HARD, HELPS, MEN, MODS, OPTICS, spec, type Fit, type GunId, type Help, type Kind, type Man, type Mods, type OpticId } from './kit.ts';
import { Mind } from './mind.ts';
import { Mission, Siege } from './mission.ts';
import { Space, Ways, type Body, type V3 } from './space.ts';

/** The game with no picture: one person trying to get off a ship, and everyone aboard who would rather they did not. Runs in Node too. */
export interface Own { id: GunId; optic: OpticId; mag: number; spare: number; fit?: Fit }
export interface Input { x: number; z: number; yaw: number; pitch: number; jump: boolean; sprint: boolean; crouch: boolean; crouchHeld: boolean; fire: boolean; aim: boolean; reload: boolean; melee: boolean; nade: boolean; use: boolean; useHeld: boolean; swap: boolean; slot: number; optic: boolean; help: number; /** which of Sparrow's three to ask for; which of three cards to take */ call: number; pick: number }
export const idle = (): Input => ({ x: 0, z: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, crouchHeld: false, fire: false, aim: false, reload: false, melee: false, nade: false, use: false, useHeld: false, swap: false, slot: -1, optic: false, help: 0, call: -1, pick: -1 });
export interface Player extends Body { yaw: number; pitch: number; hp: number; hurtT: number; guns: Own[]; slot: number; aiming: number; want: boolean; low: number; crouch: boolean; sprint: number; tac: number; slide: number; slideX: number; slideZ: number; reload: number; reloadOf: number; cool: number; bloom: number; swapT: number; nades: number; cook: number; melee: number; breath: number; out: boolean; mantle: { a: V3; b: V3; t: number; n: number } | null; /** kicks for the eye to take up */ up: number; side: number; air: number; down: boolean; ran: number; wasFire: boolean; row: number }
export interface Foe extends Body { id: number; kind: Kind; k: Man; hp: number; alive: boolean; yaw: number; pitch: number; gun: GunId; mode: 'calm' | 'fight'; know: number; sees: boolean; seenT: number; lostT: number; path: V3[]; at: number; goal: V3 | null; cover: boolean; low: number; duck: boolean; peek: number; cool: number; left: number; wind: number; think: number; stag: number; turns: number; walk: V3[] | null; walkN: number; post: V3 | null; roam: number; aim: V3; glint: number; nadeT: number; flung: number; dazed: number; way: string; shield: number; gold: boolean; lunge: number; speed: number; loud: boolean; stuck: number; last: V3; side: number; warned?: boolean; /** going round by the side first, rather than straight at you */ via?: V3 | null; /** how far off he likes to be */ like: number; /** rounds left in his gun, and how long till he has filled it */ mag: number; fill: number; /** how long he keeps his head down for, with rounds coming past it */ pinned: number; /** not to be caught by the same grenade twice */ dodge: number }
export interface Nade { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; mine: boolean }
export interface Drop { id: number; gun: GunId; x: number; y: number; z: number; t: number; n: number; optic: OpticId }
export type Ev =
  | { e: 'shot'; mine: boolean; id: number; gun: GunId; from: V3; to: V3[]; last?: boolean } | { e: 'mark'; at: V3; n: V3; m: string } | { e: 'hit'; id: number; at: V3; dir: V3; head: boolean; dmg: number; armour: boolean } | { e: 'kill'; id: number; at: V3; dir: V3; head: boolean; how: string; vel: V3; hard: number; score: number; tags: string[]; kind: Kind }
  | { e: 'hurt'; dmg: number; from: V3 | null } | { e: 'whip'; at: V3 } | { e: 'reload'; empty: boolean; gun: GunId; len: number } | { e: 'part'; n: number; gun: GunId } | { e: 'loaded' } | { e: 'dry' } | { e: 'swap' } | { e: 'jump' } | { e: 'land'; v: number } | { e: 'slide' } | { e: 'mantle' } | { e: 'melee'; hit: boolean } | { e: 'throw' } | { e: 'pin' } | { e: 'bounce'; at: V3 } | { e: 'blast'; at: V3; r: number; big?: boolean } | { e: 'pane'; i: number; at: V3; dir: V3 } | { e: 'drum'; i: number }
  | { e: 'got'; what: string; n?: number } | { e: 'optic'; id: OpticId } | { e: 'spot'; id: number } | { e: 'stage'; n: number; task: string } | { e: 'say'; id: string } | { e: 'title'; a: string; b: string } | { e: 'breach' } | { e: 'scuttle' } | { e: 'rumble'; k: number; at?: V3 } | { e: 'engine' } | { e: 'dead'; why: string } | { e: 'won' } | { e: 'check' } | { e: 'foenade'; at: V3 } | { e: 'open'; id: string } | { e: 'alert' } | { e: 'score'; n: number; tag: string } | { e: 'ready'; id: Help } | { e: 'help'; id: Help; at: V3 } | { e: 'nosky' } | { e: 'missile'; at: V3 } | { e: 'drone'; from: V3; to: V3 } | { e: 'wave'; n: number; big: boolean } | { e: 'cleared'; n: number } | { e: 'cards' } | { e: 'took'; name: string };
export const aimDir = (yaw: number, pitch: number): V3 => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
const len = (x: number, y: number, z: number) => Math.hypot(x, y, z), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const WALK = 4.5, SPRINT = 7.1, TAC = 8.5, CROUCH = 2.5, GRAV = 15.5;
export const own = (id: GunId, optic?: OpticId): Own => ({ id, optic: optic ?? GUNS[id].optics[0], mag: GUNS[id].mag, spare: GUNS[id].spare });

export class Sim {
  readonly s = new Space(); readonly ways = new Ways(this.s); readonly mind: Mind; mission: Mission; private readonly tale: Mission; readonly siege: Siege;
  p!: Player; foes: Foe[] = []; nades: Nade[] = []; drops: Drop[] = []; ev: Ev[] = []; t = 0; hard = 1; phase: 'play' | 'dead' | 'won' = 'play';
  /** how fast the world goes; what it is heading for */ pace = 1; slowT = 0;
  cases: boolean[] = []; ammo: number[] = []; intel: boolean[] = []; papers = 0; drumHp: number[] = [];
  score = 0; kills = 0; heads = 0; shots = 0; hits = 0; deaths = 0; time = 0; best = 0; private next = 1;
  /** what can be done here, and how far along it is */ prompt: { text: string; k: number } | null = null; private held = 0; private heldWhat = '';
  noise: { at: V3; r: number }[] = [];
  rnd: () => number = Math.random;
  constructor() { this.mind = new Mind(this); this.tale = this.mission = new Mission(this); this.siege = new Siege(this); this.reset(1); }
  /** the pieces on each gun, as the player has set them up */ fits: Partial<Record<GunId, Fit>> = {}; mods: Mods = { ...MODS };
  /** Sparrow: what may be asked for, and what is going on */ helps: Record<Help, number> = { scan: 0, strike: 0, drone: 0 }; scanT = 0; droneT = 0; readonly drone = { x: 0, y: 0, z: 0, yaw: 0, cool: 0 }; private bombs: { at: V3; t: number; kind?: boolean }[] = [];
  /** a gun as its owner would have it */
  fitted(w: Own): Own { const f = this.fits[w.id]; if (!f) return w; w.fit = { ...f }; if (f.optic && GUNS[w.id].optics.includes(f.optic)) w.optic = f.optic; w.mag = spec(w).mag; return w; }
  get gun() { return this.p.guns[this.p.slot]; }
  get h() { return HARD[this.hard]; }
  spawnPlayer(at: V3 & { yaw?: number }, guns: Own[]) {
    this.p = { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, r: 0.32, h: 1.75, grounded: true, yaw: at.yaw ?? 0, pitch: 0, hp: 100, hurtT: 9, guns, slot: Math.max(0, guns.length - 1), aiming: 0, want: false, low: 0, crouch: false, sprint: 0, tac: 3, slide: 0, slideX: 0, slideZ: 0, reload: 0, reloadOf: 1, cool: 0, bloom: 0, swapT: 0.4, nades: 2, cook: 0, melee: 0, breath: 4, out: false, mantle: null, up: 0, side: 0, air: 0, down: false, ran: 9, wasFire: false, row: 0 };
  }
  /** siege: nowhere to get to; they keep coming till one falls */
  reset(hard: number, siege = false) {
    this.mission = siege ? this.siege : this.tale; this.mods = { ...MODS }; this.helps = { scan: 0, strike: 0, drone: 0 }; this.scanT = this.droneT = 0; this.bombs = [];
    this.hard = hard; this.s.mend(); this.foes = []; this.nades = []; this.drops = []; this.ev = []; this.t = this.time = 0; this.phase = 'play'; this.pace = 1; this.slowT = 0; this.score = this.kills = this.heads = this.shots = this.hits = this.deaths = this.best = this.papers = 0; this.cases = CASES.map(() => true); this.ammo = AMMO.map(() => 2); this.intel = INTEL.map(() => true); this.drumHp = DRUMS.map(() => 45); this.noise = []; this.prompt = null; this.held = 0;
    if (siege) { this.siege.open_(); return; } this.spawnPlayer(START, []); this.mission.begin(0);
  }
  /** back to where this part began */
  again() { this.deaths++; this.phase = 'play'; this.pace = 1; this.slowT = 0; this.foes = []; this.nades = []; this.drops = []; this.noise = []; this.bombs = []; this.scanT = this.droneT = 0; this.mission.restore(); }
  eye(): V3 { const p = this.p; return { x: p.x, y: p.y + 1.62 - p.low * 0.62 - (p.slide > 0 ? 0.12 : 0), z: p.z }; }
  foe(kind: Kind, x: number, y: number, z: number, yaw = 0, mode: Foe['mode'] = 'fight'): Foe {
    const k = MEN[kind], f: Foe = { id: this.next++, kind, k, x, y, z, vx: 0, vy: 0, vz: 0, r: 0.3, h: 1.75, grounded: true, hp: k.hp, alive: true, yaw, pitch: 0, gun: k.gun, mode, know: 0, sees: false, seenT: 0, lostT: 0, path: [], at: 0, goal: null, cover: false, low: 0, duck: false, peek: 0, cool: 0.5 + this.rnd(), left: 0, wind: 0, think: this.rnd() * 0.4, stag: 0, turns: 0, walk: null, walkN: 0, post: null, roam: 99, aim: { x, y: y + 1, z: z + 1 }, glint: 0, nadeT: 6 + this.rnd() * 8, flung: 0, dazed: 0, way: '', shield: 0, gold: false, lunge: 0, speed: k.speed, loud: false, stuck: 0, last: { x, y, z }, side: this.rnd() < 0.5 ? -1 : 1, via: undefined, like: 11 + ((this.next * 7) % 5) * 5, mag: GUNS[k.gun].mag, fill: 0, pinned: 0, dodge: 0 };
    this.foes.push(f); return f;
  }

  step(dt: number, i: Input) {
    if (this.phase === 'won') return;
    const want = this.slowT > 0 ? 0.26 : 1; this.slowT -= dt; this.pace += (want - this.pace) * (1 - Math.exp(-dt * (want < 1 ? 14 : 4))); const d = dt * this.pace, own = dt * (this.pace + (1 - this.pace) * 0.45);
    this.t += d; if (this.phase === 'dead') { this.world(d); return; }
    this.time += dt; this.move(own, i); this.hands(own, i); this.world(d); this.support(d, i); this.mission.step(d); this.siege.choose(i); this.reachable(dt, i);
  }
  private world(d: number) { this.mind.step(d); this.balls(d); this.noise.length = 0; for (const q of this.drops) q.t -= d; this.drops = this.drops.filter((q) => q.t > 0); this.foes = this.foes.filter((f) => f.alive); }

  // -------------------------------------------------------------------------------- on one's feet
  private move(dt: number, i: Input) {
    const p = this.p, s = this.s; p.yaw = i.yaw; p.pitch = i.pitch; const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), l = Math.hypot(i.x, i.z) || 1, mx = (rx * i.x - fx * i.z) / Math.max(1, l), mz = (rz * i.x - fz * i.z) / Math.max(1, l), ahead = -i.z / l;
    if (p.mantle) { // (up and over: the hands first, then the feet)
      const m = p.mantle; m.t += dt / m.n; const k = Math.min(1, m.t), a = Math.min(1, k * 1.5), b = Math.max(0, (k - 0.45) / 0.55); p.x = m.a.x + (m.b.x - m.a.x) * b; p.z = m.a.z + (m.b.z - m.a.z) * b; p.y = m.a.y + (m.b.y - m.a.y) * (1 - (1 - a) ** 2); p.vx = p.vy = p.vz = 0;
      if (k >= 1) { p.mantle = null; p.grounded = true; p.y = m.b.y; } return;
    }
    const busy = p.want || p.aiming > 0.3, moving = Math.hypot(i.x, i.z) > 0.2;
    // running: short of breath after three seconds flat out
    const run = i.sprint && ahead > 0.55 && moving && !busy && p.slide <= 0 && p.cook <= 0 && !(p.wasFire && p.cool > 0) && p.melee <= 0; if (run && p.crouch) p.crouch = false;
    p.sprint += ((run ? 1 : 0) - p.sprint) * (1 - Math.exp(-dt * 12)); p.tac = clamp(p.tac + (run ? -dt : dt * 0.8), 0, 3); p.ran = run ? 0 : p.ran + dt;
    if (i.crouch) { if (p.grounded && Math.hypot(p.vx, p.vz) > 5.4 && p.slide <= 0) { const v = Math.hypot(p.vx, p.vz); p.slide = 0.72; p.slideX = p.vx / v; p.slideZ = p.vz / v; p.crouch = true; this.ev.push({ e: 'slide' }); } else p.crouch = !p.crouch; }
    if (p.slide > 0) { p.slide -= dt; if (p.slide <= 0 && run) p.crouch = false; }
    const under = !p.crouch && s.touching(p.x, p.y + 0.02, p.z, p.r, 1.75); if (under && p.h < 1.7) p.crouch = true; const low = p.crouch || p.slide > 0 ? 1 : 0; p.low += (low - p.low) * (1 - Math.exp(-dt * 13)); p.h = low ? 1.12 : 1.75;
    const g = this.p.guns.length ? spec(this.gun) : null, top = this.mods.move * (p.crouch ? CROUCH : run ? (p.tac > 0 ? TAC : SPRINT) : WALK) * (g?.move ?? 1.05) * (1 - p.aiming * 0.42) * (ahead < -0.3 ? 0.82 : 1);
    if (p.slide > 0) { const v = 8.9 * Math.min(1, 0.35 + p.slide * 1.3); p.vx = p.slideX * v + mx * 1.2; p.vz = p.slideZ * v + mz * 1.2; }
    else { const k = 1 - Math.exp(-dt * (p.grounded ? (moving ? 13 : 15) : 2.4)); p.vx += (mx * top - p.vx) * k; p.vz += (mz * top - p.vz) * k; }
    if (i.jump) { if (!this.mantle(fx, fz, moving)) { if (p.crouch && p.slide <= 0) p.crouch = false; else if (p.grounded || p.air < 0.1) { p.vy = 5.3; p.grounded = false; p.air = 1; p.slide = 0; p.crouch = false; this.ev.push({ e: 'jump' }); } } }
    else if (!p.grounded && moving && p.vy < 1) this.mantle(fx, fz, true);
    p.vy -= GRAV * dt; const was = p.grounded, o = s.move(p, dt, 0.42); p.air = p.grounded ? 0 : p.air + dt; if (!was && p.grounded && o.land > 3) { this.ev.push({ e: 'land', v: o.land }); if (o.land > 11) this.hurt((o.land - 11) * 9, null, 'You fell'); }
    if (p.y < -13.5 || (p.y < SEA - 1 && Math.abs(p.x) > 14.8)) this.die('The sea took you');
    // well again, given a while out of it
    p.hurtT += dt; const full = this.mods.hp; if (p.hurtT > 4 / Math.sqrt(this.mods.heal) && p.hp < full) p.hp = Math.min(full, p.hp + dt * 42 * this.mods.heal);
  }
  /** something to climb in front? */
  private mantle(fx: number, fz: number, go: boolean): boolean {
    const p = this.p, s = this.s; if (!go) return false; const ax = Math.abs(fx) > Math.abs(fz) ? Math.sign(fx) : 0, az = ax ? 0 : Math.sign(fz);
    for (const [dx, dz] of [[fx, fz], [ax, az]]) { const x = p.x + dx * 0.68, z = p.z + dz * 0.68, f = s.floorUnder(x, p.y + 1.95, z, 0.2), up = f - p.y; if (up < 0.55 || up > 1.9 || s.touching(x, f + 0.02, z, 0.28, 1.1) || s.touching(p.x, p.y + 0.05, p.z, 0.28, up + 1.0)) continue;
      if (s.touching(x, f + 0.02, z, 0.28, 1.72)) p.crouch = true; p.mantle = { a: { x: p.x, y: p.y, z: p.z }, b: { x, y: f, z }, t: 0, n: 0.26 + up * 0.14 }; p.slide = 0; this.ev.push({ e: 'mantle' }); return true; }
    return false;
  }

  // -------------------------------------------------------------------------------- the gun in hand
  private hands(dt: number, i: Input) {
    const p = this.p; p.cool -= dt; p.swapT = Math.max(0, p.swapT - dt); p.melee = Math.max(0, p.melee - dt); p.bloom = Math.max(0, p.bloom - dt * 5.5);
    if (i.melee && p.melee <= 0 && !p.mantle) this.strike();
    if (i.nade && p.nades > 0 && p.cook <= 0 && p.melee <= 0) { p.cook = 0.001; this.ev.push({ e: 'pin' }); }
    if (p.cook > 0) { p.cook += dt; if (!this.nadeHeld || p.cook > 3.1) this.throw(); }
    if (!p.guns.length) { p.aiming = 0; p.want = false; return; }
    const w = this.gun, g = spec(w), free = p.melee <= 0 && p.cook <= 0 && !p.mantle;
    if (i.swap && p.guns.length > 1) this.swap((p.slot + 1) % p.guns.length); else if (i.slot >= 0 && i.slot < p.guns.length && i.slot !== p.slot) this.swap(i.slot);
    if (i.optic && g.optics.length > 1 && p.swapT <= 0) { w.optic = g.optics[(g.optics.indexOf(w.optic) + 1) % g.optics.length]; p.swapT = 0.35; this.ev.push({ e: 'optic', id: w.optic }); }
    p.want = i.aim && free && p.swapT <= 0 && !(p.reload > 0 && w.id !== 'shotgun'); p.aiming = clamp(p.aiming + (p.want ? dt / g.ads : -dt / (g.ads * 0.8)), 0, 1);
    // breath held, looking down a long scope
    const long = OPTICS[w.optic].glass > 4 && p.aiming > 0.9; if (long && i.sprint && !p.out && p.breath > 0) { p.breath -= dt; if (p.breath <= 0) p.out = true; } else { p.breath = Math.min(4, p.breath + dt * 0.9); if (p.breath > 2) p.out = false; } this.steady = long && i.sprint && !p.out;
    if (p.reload > 0) {
      p.reload -= dt / this.mods.reload; if (w.id === 'shotgun' && (i.fire && !p.wasFire) && w.mag > 0) p.reload = 0;
      else if (p.reload <= 0) { if (w.id === 'shotgun') { w.mag++; w.spare--; this.ev.push({ e: 'part', n: 1, gun: w.id }); if (w.mag < g.mag && w.spare > 0) { p.reload = p.reloadOf = g.reload; } else this.ev.push({ e: 'loaded' }); } else { const n = Math.min(g.mag - w.mag, w.spare); w.mag += n; w.spare -= n; this.ev.push({ e: 'loaded' }); } }
    }
    if ((i.reload || (w.mag === 0 && p.cool <= 0 && !i.fire)) && p.reload <= 0 && w.mag < g.mag && w.spare > 0 && free && p.swapT <= 0) { const dry = w.mag === 0; p.reload = p.reloadOf = dry ? g.empty : g.reload; this.ev.push({ e: 'reload', empty: dry, gun: w.id, len: p.reload }); }
    const pull = i.fire && (g.auto || !p.wasFire); p.wasFire = i.fire;
    if (pull && free && p.cool <= 0 && p.swapT <= 0.05 && p.reload <= 0 && p.ran > 0.1) { if (w.mag > 0) this.fire(w, i.help); else { this.ev.push({ e: 'dry' }); p.cool = 0.3; } }
  }
  steady = false; nadeHeld = false;
  swap(n: number) { const p = this.p; p.slot = n; p.swapT = 0.42; p.reload = 0; p.aiming = 0; this.ev.push({ e: 'swap' }); }
  /** how wide a round may go, as things are */
  spread() { const p = this.p; if (!p.guns.length) return 0; const g = spec(this.gun), v = Math.hypot(p.vx, p.vz) / WALK, hip = g.hip * (1 + v * 0.55 + (p.grounded ? 0 : 0.9)) * (1 - p.low * 0.25) * (p.slide > 0 ? 1.2 : 1) * (1 + p.bloom * 0.35); return hip + (g.aim * (1 + p.bloom * 0.2) - hip) * Math.min(1, p.aiming * 1.05); }
  private fire(w: Own, help: number) {
    const p = this.p, g = spec(w), o = this.eye(), to: V3[] = []; w.mag--; p.cool = g.rate * this.mods.rate; this.shots++; const wide = this.spread(); let got = false;
    for (let n = 0; n < g.pellets; n++) {
      const r = wide * Math.sqrt(this.rnd()), a = this.rnd() * 6.283, d = aimDir(p.yaw + (Math.cos(a) * r) / Math.max(0.3, Math.cos(p.pitch)), p.pitch + Math.sin(a) * r); const h = this.trace(o, d, 260, g, help, n === 0); to.push(h.at); if (h.foe) got = true;
    }
    if (got) this.hits++;
    // those it goes past get their heads down
    { const d = aimDir(p.yaw, p.pitch), end = Math.hypot(to[0].x - o.x, to[0].y - o.y, to[0].z - o.z); for (const f of this.foes) { if (!f.alive || f.mode !== 'fight' || f.kind === 'heavy') continue; const x = f.x - o.x, y = f.y + 1.3 - f.low * 0.5 - o.y, z = f.z - o.z, t = x * d.x + y * d.y + z * d.z; if (t < 3 || t > end + 2.5) continue; if (Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t) < 1.5 && !g.quiet) f.pinned = Math.min(1.5, f.pinned + (f.cover ? 0.5 : 0.22) * (g.dmg > 80 ? 2 : 1)); } }
    p.bloom = Math.min(6, p.bloom + 1); const k = this.mods.kick * (1 - p.low * 0.22) * (0.75 + 0.25 * Math.min(1, p.bloom / 3)) * (p.aiming > 0.5 ? 0.82 : 1.1), zoom = OPTICS[w.optic].glass > 3 ? 0.6 : 1; p.up += g.up * k * zoom * (0.85 + this.rnd() * 0.3); p.side += g.side * k * zoom * (this.rnd() * 2 - 1 + Math.sin(p.bloom * 1.7 + p.slot) * 0.6);
    this.ev.push({ e: 'shot', mine: true, id: 0, gun: w.id, from: o, to, last: w.mag === 0 }); this.noise.push({ at: { x: p.x, y: p.y, z: p.z }, r: g.quiet ? 11 : 60 });
  }
  /** a round on its way: through people, drums and glass, till it stops */
  private trace(o: V3, d: V3, max: number, g: Gun_, help: number, mark: boolean): { at: V3; foe: boolean } {
    let from = { ...o }, left = max, gone = 0, pen = g.dmg > 100 ? 3 : 1, foe = false; const had = new Set<number>();
    for (let q = 0; q < 8; q++) {
      const h = this.s.ray(from, d, left); let best: Foe | null = null, bt = h ? h.t : left, head = false;
      for (const f of this.foes) { if (!f.alive || had.has(f.id)) continue; const b = body(from, d, bt, f, help); if (b && b.t < bt) { bt = b.t; best = f; head = b.head; } }
      const at = { x: from.x + d.x * bt, y: from.y + d.y * bt, z: from.z + d.z * bt };
      if (best) { foe = true; had.add(best.id); const far = gone + bt, fall = far < g.near ? 1 : Math.max(g.least, 1 - ((far - g.near) / (g.far - g.near)) * (1 - g.least)); this.wound(best, g.dmg * this.mods.dmg * fall * (head ? g.head * this.mods.head : 1), at, d, head, 'gun', far); if (--pen <= 0) return { at, foe }; gone += bt; left -= bt; from = at; continue; }
      if (!h) return { at, foe };
      if (h.s.pane >= 0) { this.smash(h.s.pane, at, d); gone += bt; left -= bt; from = { x: at.x + d.x * 0.02, y: at.y + d.y * 0.02, z: at.z + d.z * 0.02 }; continue; }
      if (h.s.drum >= 0) this.drum(h.s.drum, g.dmg); if (mark || q === 0) this.ev.push({ e: 'mark', at, n: h.n, m: h.s.m }); return { at, foe };
    }
    return { at: from, foe };
  }
  smash(i: number, at: V3, dir: V3) { const q = this.s.panes[i]; if (!q.s.on) return; q.s.on = false; this.ev.push({ e: 'pane', i, at, dir }); }
  drum(i: number, dmg: number) { if (!this.s.drums[i].on) return; this.drumHp[i] -= dmg; if (this.drumHp[i] <= 0) { this.s.drums[i].on = false; const [x, y, z] = DRUMS[i]; this.ev.push({ e: 'drum', i }); this.blast({ x, y: y + 0.5, z }, 5.6, 190, true); } }
  private strike() {
    const p = this.p; p.melee = 0.62; p.reload = 0; const d = aimDir(p.yaw, 0); let best: Foe | null = null, l = 2.5;
    for (const f of this.foes) { const x = f.x - p.x, z = f.z - p.z, q = Math.hypot(x, z); if (f.alive && q < l && Math.abs(f.y - p.y) < 1.2 && (x * d.x + z * d.z) / (q || 1) > 0.55 && this.s.clear(this.eye(), { x: f.x, y: f.y + 1.2, z: f.z })) { l = q; best = f; } }
    this.ev.push({ e: 'melee', hit: !!best }); if (!best) return;
    const big = best.kind === 'heavy' || best.kind === 'captain'; if (!big && l > 0.9) { p.vx += d.x * 7; p.vz += d.z * 7; } this.wound(best, big ? 130 : 999, { x: best.x, y: best.y + 1.35, z: best.z }, d, false, best.mode === 'calm' ? 'quiet' : 'melee', l);
  }
  private throw() { const p = this.p, o = this.eye(), d = aimDir(p.yaw, p.pitch + 0.12), t = Math.max(0.12, 3.3 - p.cook); p.cook = 0; p.nades--; p.swapT = Math.max(p.swapT, 0.3); this.nades.push({ id: this.next++, x: o.x + d.x * 0.3, y: o.y - 0.05, z: o.z + d.z * 0.3, vx: d.x * 16 + p.vx * 0.5, vy: d.y * 16 + 1.4, vz: d.z * 16 + p.vz * 0.5, t, mine: true }); this.ev.push({ e: 'throw' }); }
  private balls(dt: number) {
    for (const n of this.nades) { n.t -= dt; n.vy -= 13 * dt; const l = len(n.vx, n.vy, n.vz) * dt; if (l > 1e-5) { const d = { x: (n.vx * dt) / l, y: (n.vy * dt) / l, z: (n.vz * dt) / l }, h = this.s.ray(n, d, l + 0.06); if (h && h.s.pane >= 0) { this.smash(h.s.pane, h, d); } else if (h) { const k = n.vx * h.n.x + n.vy * h.n.y + n.vz * h.n.z; n.x = h.x + h.n.x * 0.07; n.y = h.y + h.n.y * 0.07; n.z = h.z + h.n.z * 0.07; n.vx = (n.vx - 1.5 * k * h.n.x) * 0.6; n.vy = (n.vy - 1.45 * k * h.n.y) * 0.6; n.vz = (n.vz - 1.5 * k * h.n.z) * 0.6; if (Math.abs(k) > 1.5) this.ev.push({ e: 'bounce', at: { x: n.x, y: n.y, z: n.z } }); continue; } n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt; }
      if (n.t <= 0) this.blast(n, 6.2, n.mine ? 175 : 75, n.mine); }
    this.nades = this.nades.filter((n) => n.t > 0 && n.y > SEA - 2);
  }
  blast(at: V3, r: number, dmg: number, mine: boolean, kind = false) {
    if (mine) dmg *= this.mods.blast; const a = { x: at.x, y: at.y + 0.12, z: at.z }; this.ev.push({ e: 'blast', at: { ...a }, r }); this.noise.push({ at: a, r: 50 });
    for (const f of this.foes) { const q = { x: f.x, y: f.y + 1, z: f.z }, l = len(q.x - a.x, q.y - a.y, q.z - a.z); if (f.alive && l < r && (this.s.clear(a, q) || l < 1.6)) { const k = 1 - (l / r) ** 1.6, d = { x: (q.x - a.x) / (l || 1), y: 0.5, z: (q.z - a.z) / (l || 1) }; this.wound(f, dmg * k * (mine ? 1.15 : 0.5), q, d, false, 'blast', l, 4 + 6 * k); } }
    const p = this.p, e = { x: p.x, y: p.y + 1, z: p.z }, l = len(e.x - a.x, e.y - a.y, e.z - a.z); if (!kind && l < r && this.phase === 'play' && this.s.clear(a, e)) this.hurt(Math.min(mine ? 70 : 92, dmg * (1 - l / r) * 0.75), at, 'Caught in a blast');
    DRUMS.forEach(([x, y, z], i) => { if (this.s.drums[i].on && len(x - a.x, y + 0.4 - a.y, z - a.z) < r * 0.75) this.drum(i, 30 + this.rnd() * 30); }); this.s.panes.forEach((q, i) => { const c = { x: (q.s.x0 + q.s.x1) / 2, y: (q.s.y0 + q.s.y1) / 2, z: (q.s.z0 + q.s.z1) / 2 }; if (q.s.on && len(c.x - a.x, c.y - a.y, c.z - a.z) < r) this.smash(i, c, { x: (c.x - a.x) * 0.3, y: 0, z: (c.z - a.z) * 0.3 }); });
  }
  private lastKill = -9; private multi = 0;
  wound(f: Foe, dmg: number, at: V3, dir: V3, head: boolean, how: string, far: number, hard = 2.2) {
    if (!f.alive) return; const arm = !!f.k.armour && how !== 'blast' && !head; if (f.k.armour) dmg *= head ? 0.8 : how === 'quiet' ? 1 : f.k.armour; f.hp -= dmg; const dead = f.hp <= 0; if (how !== 'foe') this.ev.push({ e: 'hit', id: f.id, at, dir, head, dmg, armour: arm && !dead }); f.stag = Math.max(f.stag, Math.min(0.34, dmg * 0.006) * (f.k.armour ? 0.3 : 1)); this.mind.rouse(f, how !== 'quiet' || !dead); f.know = 1;
    if (!dead) { if (f.cover && this.rnd() < 0.5 && f.stag > 0.1) { f.duck = true; f.peek = 0.5 + this.rnd() * 0.5; } return; }
    f.alive = false; this.kills++; this.p.row++; this.earn(); this.p.hp = Math.min(this.mods.hp, this.p.hp + this.mods.leech); if (this.mods.spare && this.p.guns.length) { const w = this.gun; w.spare = Math.min(GUNS[w.id].spare, w.spare + this.mods.spare); } if (this.mods.boom && how === 'gun' && this.rnd() < this.mods.boom) this.bombs.push({ at: { x: f.x, y: f.y + 0.6, z: f.z }, t: 0.12, kind: true }); if (head) this.heads++; const tags: string[] = []; let pts = f.k.score;
    if (how === 'quiet') { tags.push('Silent takedown'); pts += 50; } else if (how === 'melee') { tags.push('Melee'); pts += 25; } else if (how === 'blast') tags.push('Blast'); if (head) { tags.push('Headshot'); pts += 50; } if (far > 42 && how === 'gun') { tags.push('Long shot'); pts += 50; } if (!this.p.grounded && how === 'gun') { tags.push('In the air'); pts += 25; } if (this.p.slide > 0 && how === 'gun') { tags.push('Sliding'); pts += 25; }
    this.multi = this.t - this.lastKill < 2.6 ? this.multi + 1 : 1; this.lastKill = this.t; if (this.multi > 1) { tags.unshift(['', '', 'Double', 'Triple', 'Quadruple', 'Five in a row'][Math.min(5, this.multi)] + (this.multi < 5 ? ' kill' : '')); pts += 50 * (this.multi - 1); } this.best = Math.max(this.best, this.multi);
    this.score += pts; this.ev.push({ e: 'kill', id: f.id, at, dir, head, how, vel: { x: f.vx, y: f.vy, z: f.vz }, hard: how === 'blast' ? hard : how === 'melee' || how === 'quiet' ? 1.6 : Math.min(4.5, 1.2 + dmg * 0.016), score: pts, tags, kind: f.kind });
    this.drops.push({ id: this.next++, gun: f.gun, x: f.x, y: this.s.floorUnder(f.x, f.y + 0.3, f.z) + 0.04, z: f.z, t: this.mission === this.siege ? 25 : 60, n: Math.ceil(GUNS[f.gun].mag * (0.5 + this.rnd() * 0.5)), optic: GUNS[f.gun].optics[f.gun === 'ak' ? f.id % 2 : 0] }); if (this.rnd() < 0.16 && this.p.nades < 3) this.drops[this.drops.length - 1].n *= -1; this.mission.killed(f);
  }
  hurt(dmg: number, from: V3 | null, why = 'They got you') { const p = this.p; if (this.phase !== 'play' || this.god) return; p.hp -= dmg * (from ? this.h.hurt : 1) * (this.slowT > 0 ? 0.4 : 1); p.hurtT = 0; this.ev.push({ e: 'hurt', dmg, from }); if (p.hp <= 0) this.die(why); }
  god = false;
  // -------------------------------------------------------------------------------- Sparrow
  private earn() { const r = this.p.row, top = HELPS[2].need; for (const h of HELPS) { const at = Math.max(2, h.need - this.mods.streak); if (r >= at && (r - at) % top === 0) { this.helps[h.id] = Math.min(2, this.helps[h.id] + 1); this.ev.push({ e: 'ready', id: h.id }); } } }
  private support(dt: number, i: Input) {
    const p = this.p; this.scanT = Math.max(0, this.scanT - dt); if (i.call >= 0 && i.call < 3) this.ask(HELPS[i.call].id);
    for (const b of this.bombs) if ((b.t -= dt) <= 0) this.blast(b.at, b.kind ? 4.2 : 6.4, b.kind ? 120 : 230, true, b.kind); this.bombs = this.bombs.filter((b) => b.t > 0);
    if (this.droneT <= 0) return; this.droneT -= dt; const q = this.drone, c = Math.cos(p.yaw), s = Math.sin(p.yaw), up = this.s.ray({ x: p.x, y: p.y + 1.2, z: p.z }, { x: 0, y: 1, z: 0 }, 2.4), w = { x: p.x + c * 1.1 + s * 0.5, y: p.y + (up ? up.t + 0.75 : 2.9) + Math.sin(this.t * 2) * 0.06, z: p.z - s * 1.1 + c * 0.5 }, k = 1 - Math.exp(-dt * 4); q.x += (w.x - q.x) * k; q.y += (w.y - q.y) * k; q.z += (w.z - q.z) * k; q.cool -= dt;
    let best: Foe | null = null, l = 48; for (const f of this.foes) { const d = len(f.x - q.x, f.y + 1.1 - q.y, f.z - q.z); if (f.alive && f.mode === 'fight' && d < l && this.s.clear(q, { x: f.x, y: f.y + 1.2, z: f.z })) { l = d; best = f; } }
    if (!best) { q.yaw += Math.atan2(Math.sin(p.yaw - q.yaw), Math.cos(p.yaw - q.yaw)) * k; return; } const yaw = Math.atan2(-(best.x - q.x), -(best.z - q.z)); q.yaw += Math.atan2(Math.sin(yaw - q.yaw), Math.cos(yaw - q.yaw)) * (1 - Math.exp(-dt * 12));
    if (q.cool <= 0) { q.cool = 0.1; const to = { x: best.x + (this.rnd() - 0.5) * 0.3, y: best.y + 1 + this.rnd() * 0.4, z: best.z + (this.rnd() - 0.5) * 0.3 }, d = { x: (to.x - q.x) / l, y: (to.y - q.y) / l, z: (to.z - q.z) / l }; this.ev.push({ e: 'drone', from: { x: q.x, y: q.y, z: q.z }, to }); this.wound(best, 13, to, d, false, 'drone', l); }
  }
  ask(id: Help) {
    if (!this.helps[id]) return; const p = this.p, o = this.eye();
    if (id === 'scan') { this.scanT = 14; this.ev.push({ e: 'help', id, at: o }); } else if (id === 'drone') { this.droneT = 24; Object.assign(this.drone, { x: p.x, y: p.y + 2.2, z: p.z, yaw: p.yaw }); this.ev.push({ e: 'help', id, at: o }); }
    else { const d = aimDir(p.yaw, p.pitch), h = this.s.ray(o, d, 110), at = h ? { x: h.x + h.n.x * 0.5, y: h.y + h.n.y * 0.5, z: h.z + h.n.z * 0.5 } : { x: o.x + d.x * 40, y: p.y, z: o.z + d.z * 40 }; at.y = Math.max(0, this.s.floorUnder(at.x, at.y + 0.3, at.z)); if (this.s.ray({ x: at.x, y: at.y + 0.4, z: at.z }, { x: 0, y: 1, z: 0 }, 40)) { this.ev.push({ e: 'nosky' }); return; }
      for (let n = 0; n < 6; n++) { const a = n * 2.4, r = n ? 2 + n * 0.75 : 0, q = { x: at.x + Math.cos(a) * r, y: at.y, z: at.z + Math.sin(a) * r }; q.y = Math.max(0, this.s.floorUnder(q.x, at.y + 3, q.z)); this.bombs.push({ at: q, t: 1.5 + n * 0.21 }); } this.ev.push({ e: 'help', id, at }); }
    this.helps[id]--;
  }
  die(why: string) { if (this.phase !== 'play') return; this.phase = 'dead'; this.p.hp = 0; this.p.row = 0; this.ev.push({ e: 'dead', why }); }

  // -------------------------------------------------------------------------------- what is within reach
  private reachable(dt: number, i: Input) {
    const p = this.p, e = this.eye(), d = aimDir(p.yaw, p.pitch); let what: { key: string; text: string; hold: number; go: () => void } | null = null, near = 9; const offer = (x: number, y: number, z: number, r: number, key: string, text: string, hold: number, go: () => void, first = false) => { const q = len(x - e.x, (y - e.y) * 0.6, z - e.z); if (q > r) return; const c = ((x - e.x) * d.x + (y - e.y) * d.y + (z - e.z) * d.z) / (len(x - e.x, y - e.y, z - e.z) || 1), k = q * (1.6 - c) * (first ? 0.1 : 1); if (c > 0.25 && k < near) { near = k; what = { key, text, hold, go }; } };
    const give = (g: GunId, optic: OpticId, mag: number, spare: number) => { const has = p.guns.findIndex((q) => q.id === g); if (has >= 0) { const w = p.guns[has]; w.spare = Math.min(GUNS[g].spare, w.spare + mag + spare); w.optic = optic; if (has !== p.slot) this.swap(has); } else { const w: Own = this.fitted({ id: g, optic, mag: Math.min(GUNS[g].mag, mag), spare }); if (p.guns.length < 2) { p.guns.push(w); this.swap(p.guns.length - 1); } else { const was = this.gun; this.drops.push({ id: this.next++, gun: was.id, x: p.x, y: p.y + 0.04, z: p.z, t: 60, n: was.mag + was.spare, optic: was.optic }); p.guns[p.slot] = w; this.swap(p.slot); } } this.ev.push({ e: 'got', what: g }); };
    for (const q of this.drops) { const l = Math.hypot(q.x - p.x, q.z - p.z); if (Math.abs(q.y - p.y) > 1.2 || l > 2.1) continue; const mine = p.guns.find((w) => w.id === q.gun); if (q.n < 0 && l < 1.4) { p.nades = Math.min(3, p.nades + 1); q.n *= -1; this.ev.push({ e: 'got', what: 'nade' }); } if (mine && q.gun !== 'sniper' || mine) { if (l < 1.4 && mine.spare < GUNS[q.gun].spare) { const n = Math.min(Math.abs(q.n), GUNS[q.gun].spare - mine.spare); mine.spare += n; q.t = 0; this.ev.push({ e: 'got', what: 'rounds', n }); } } else if (!p.guns.length && l < 1.5) { q.t = 0; give(q.gun, q.optic, Math.min(Math.abs(q.n), GUNS[q.gun].mag), GUNS[q.gun].mag * 3); } else offer(q.x, q.y + 0.1, q.z, 2.3, 'd' + q.id, `Take ${GUNS[q.gun].name}`, 0, () => { q.t = 0; const n = Math.abs(q.n); give(q.gun, q.optic, Math.min(n, GUNS[q.gun].mag), Math.max(0, n - GUNS[q.gun].mag) + GUNS[q.gun].mag); }); }
    CASES.forEach((c, n) => { if (this.cases[n]) offer(c.at[0], c.at[1] + 0.5, c.at[2], 2.4, 'c' + n, `Take ${GUNS[c.gun as GunId].name}, ${OPTICS[c.optic as OpticId].name.toLowerCase()}`, 0, () => { this.cases[n] = false; give(c.gun as GunId, c.optic as OpticId, GUNS[c.gun as GunId].mag, Math.round(GUNS[c.gun as GunId].spare * 0.75)); }); });
    AMMO.forEach((a, n) => { if (this.ammo[n] > 0 && p.guns.length && (p.guns.some((w) => w.spare < GUNS[w.id].spare) || p.nades < 3)) offer(a[0], a[1] + 0.2, a[2], 2.2, 'a' + n, 'Fill up on ammunition', 0, () => { this.ammo[n]--; for (const w of p.guns) w.spare = GUNS[w.id].spare; p.nades = 3; this.ev.push({ e: 'got', what: 'ammo' }); }); });
    INTEL.forEach((a, n) => { if (this.intel[n]) offer(a[0], a[1] + 0.05, a[2], 2.1, 'i' + n, 'Take the papers', 0, () => { this.intel[n] = false; this.papers++; this.score += 250; this.ev.push({ e: 'got', what: 'papers', n: this.papers }); }); });
    for (const u of this.mission.uses()) offer(u.at.x, u.at.y, u.at.z, u.r, u.id, u.text, u.hold, u.go, true);   // (what there is to do comes before any gun lying by it)
    const w = what as { key: string; text: string; hold: number; go: () => void } | null; if (!w) { this.prompt = null; this.held = 0; this.heldWhat = ''; return; }
    if (w.key !== this.heldWhat) { this.held = 0; this.heldWhat = w.key; }
    if (w.hold) { this.held = i.useHeld ? this.held + dt : Math.max(0, this.held - dt * 3); if (this.held >= w.hold) { this.held = -9; w.go(); } } else if (i.use) w.go();
    this.prompt = { text: w.text, k: w.hold ? clamp(this.held / w.hold, 0, 1) : 0 }; if (w.hold) this.prompt.text = w.text;
  }
}
type Gun_ = (typeof GUNS)[GunId];
/** does a line meet somebody? head first */
export function body(o: V3, d: V3, max: number, f: Foe, help = 0): { t: number; head: boolean } | null {
  const k = f.k.size, x = f.x - o.x, z = f.z - o.z, flat = Math.hypot(d.x, d.z) || 1e-6, t = (x * d.x + z * d.z) / (flat * flat); if (t < -0.5 || t > max + 1) return null; const off = Math.abs(x * d.z - z * d.x) / flat; if (off > 0.34 * k + help * 0.3) return null;
  const y = o.y + d.y * t - f.y, hy = (1.64 - f.low * 0.56) * k, hr = 0.145 * k + help * 0.02; if (Math.hypot(off, y - hy) < hr) return { t: Math.max(0, t - 0.1), head: true };
  const top = (1.5 - f.low * 0.56) * k; const r = (y > 0.9 * (1 - f.low * 0.4) ? 0.255 : 0.19) * k + help * 0.14; return y > -0.05 && y < top + help * 0.1 && off < r ? { t: Math.max(0, t - 0.2), head: false } : null;
}
export const at = (v: Vec): V3 => ({ x: v[0], y: v[1], z: v[2] });
export const NOSE = { x: BIRD.x + 1.75, y: BIRD.y + 1.1, z: BIRD.z + 1.1 };
