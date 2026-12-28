import type { CarSpec, FleetType } from '../cars/api';
import { clamp, dice, GREEN, Net, RED, wrap, YELLOW, type Spot } from './net';
import { isSmall, PACE, type SmallType } from './small';
import { clash, Rigid, touch, type Contact, type Walls } from './rigid';
/** TRAFFIC: how drivers think and how their cars move. Knows nothing of drawing (sys/traffic.ts does that), so tools/biscayne/life_test.mjs can run it alone.
 *
 *  Every car sits on a lane at `s` metres (its origin, midway between the axles) and `lat` metres right of the middle. Its FRONT axle follows the lane, the rear axle is pulled along like
 *  a trailer: that gives the true sweep through bends and lane changes. Speed = Intelligent Driver Model against everything that is entered in the lane's list: cars, the player, people, wrecks.
 *  A lane that turns through a junction may only be entered once `mayEnter` has said yes: lamps, stop signs, who goes first, room behind the junction. */
export interface Actor { x: number; y: number; z: number; vx: number; vz: number; yaw: number; hl: number; hw: number }
export interface World {
  hour: number; night: number; rain: number;
  focus: { x: number; y: number; z: number; vx: number; vz: number };
  /** the player's car, if there is one */ player: Actor | null;
  /** people who stand or walk on roadways, and anything else in the way (cars parked wrong, wrecks of others) */ people: Actor[];
  /** is this place in the picture now (or just beside it)? */ seen?(x: number, y: number, z: number): boolean;
  /** may a car appear or vanish here unseen? */ hidden(x: number, y: number, z: number): boolean;
  zone(x: number, z: number): string;
  pick(r: number, zone: string, x?: number, z?: number): FleetType; spec(t: FleetType): CarSpec;
  walls?: Walls; ground?(x: number, z: number, near: number): number; /** roadway with nothing fixed on it (post, wall, parked car) within r metres: where a police car may squeeze through */ open?(x: number, y: number, z: number, r: number): boolean;
  say(what: 'horn' | 'skid' | 'crash' | 'driver_out' | 'driver_in' | 'gone' | 'new', c: Car, d?: any): void;
}
/** something in a lane's list */
interface Entry { s0: number; s1: number; v: number; lat: number; hw: number; car: Car | null; sort: 0 | 1 | 2 | 3 | 4 /* car, player, person, dead thing, a path that crosses here */; who: any }
const LONG = 1e9;
export class Car {
  // where
  lane = 0; s = 0; v = 0; a = 0; lat = 0; latTo = 0; latV = 0; prev = -1; path: number[] = []; go: number[] = []; old = -1; oldS = 0; oldLat = 0;
  // the body: front and rear axle
  fx = 0; fy = 0; fz = 0; rx = 0; ry = 0; rz = 0; x = 0; y = 0; z = 0; yaw = 0; pitch = 0; steer = 0; roll = 0; spin = 0; yawRate = 0; leanP = 0; leanR = 0;
  // the driver
  temper: number; /** share of the limit he drives */ fast: number; acc: number; dec: number; gap: number; time: number; wander: number;
  // doings
  mode: 'drive' | 'loose' | 'shock' = 'drive'; rig: Rigid | null = null; turnSig = 0; sigT = 0; hazard = false; wait = 0; stopped = -1; stopAt = 0; still = 0; /** how much wider it is while it stands askew in its lane */ skew = 0; swing = 0; keep = 0; hitAt = -9; /** coming out of a parking place */ exit = false; plan = 0; think = 0; honk = 0; honkAt = 0; aside = 0; gawk = 0; pass: { who: any; lat: number; t: number } | null = null; change = 0; changeTo = -1; task: null | { sort: 'bus' | 'stand'; lane: number; s: number; left: number; at: boolean } = null; busy = 0; lastTask = 0; room = true; brakeLamp = false; /** sort of the thing that holds him up (-1 nothing) and whose car it is */ block = -1; by: Car | null = null; age = 0; far = 0; shockT = 0; out = false; stuck = 0; dead = false; handle: any = null; siren = false; seen = true; ranRed = 0; flash = 0; ghost = 0; /** what keeps him from driving into the junction (for tests) */ why = ''; /** the car he is waiting for there */ whom: Car | null = null; wasGap = 99; /** the turn he waits for and is not let into */ beg = -1; /** whom he lets go first, since when */ lets = -1; letT = 0; letNo = 0; /** the player sits on his bumper: for how long; in a hurry because of it */ tail_ = 0; rush = 0; /** on a call, with blue light: seconds left */ call = 0; hootT = 0; /** with blue light: metres free on the way it has chosen, and when it looks again */ run = 30; runT = 0; /** free straight on, and with a swing to the left */ now = 30; swingOk = false; /** pulled over for a siren: seconds */ halt = 0;
  readonly nose: number; readonly tail: number; readonly hw: number; readonly hl: number; readonly wb: number; readonly len: number; /** a bicycle or a golf cart: it keeps to the right edge, the others go round it */ readonly small: boolean; /** gives a bicycle room: seconds */ wide = 0; rnd: () => number;
  constructor(readonly id: number, readonly type: FleetType, readonly spec: CarSpec, readonly seed: number) {
    const r = this.rnd = dice(seed); this.nose = spec.ahead + spec.length / 2; this.tail = spec.ahead - spec.length / 2; this.hw = Math.min(spec.width, /^(bus|boxtruck|stepvan)$/.test(type) ? 2.5 : 2.0) / 2; this.hl = spec.length / 2; this.wb = spec.wheelbase; this.len = spec.length; this.small = isSmall(type); const big = spec.mass > 4000, two = spec.track[0] === 0;
    const t = this.temper = big ? .25 + r() * .2 : type === 'taxi' ? .7 + r() * .3 : two ? .5 + r() * .5 : r() ** 1.2; // 0 a calm tourist .. 1 in a hurry
    this.fast = .8 + t * .38 + (r() - .5) * .08; this.acc = (big ? .9 : 1.25) + t * (big ? .3 : 1.3); this.dec = 1.6 + t * 1.1; this.gap = 1.25 + r() ** 2 * 2.4 + (1 - t) * .5; this.time = 1.75 - t * .85; this.wander = r() * 100;
  }
}
/** metres of lane per car on the street the player drives on, at the best hour */ const OWN = [44, 60, 34, 36, 33, 200];
const CLS_W = [3, 1.2, 2.6, 1.8, .7, .05], /* metres of lane per car, by class */ PER = [62, 110, 55, 85, 260, 900];
const HOURS = [.42, .3, .22, .18, .2, .34, .6, .9, 1.05, .95, .88, .92, .98, .95, .94, 1, 1.08, 1.18, 1.15, 1.05, .98, .9, .78, .6];
const ZONE: Record<string, number> = { /* (the Keys are slow; its side streets nearly empty: below) */ key_largo: .5, overseas: .55, ocean_drive: 1.9, south_beach: 1.15, south_pointe: .7, downtown: 1.1, brickell: 1.25, bayfront: 1.2, star_island: .15, palm_island: .15, sunset_isles: .2, venetian: .45, brickell_key: .4, port: .45, overtown: .7, wynwood: .9 };

export class Traffic {
  cars: Car[] = []; t = 0; max = 150; /** how far cars live, metres */ reach = 460; /** share of the cars that belong here that really come: less when nothing moves */ ease = 1; private jamT = 0; private ids = 0; private ent: (Entry[] | undefined)[]; private used: number[] = []; private pool: Entry[] = []; private np = 0; private coming = new Map<number, { c: Car; d: number }[]>(); private o: Spot = { x: 0, y: 0, z: 0, fx: 0, fz: 1 }; private o2: Spot = { x: 0, y: 0, z: 0, fx: 0, fz: 1 }; private blues: Car[] = []; private ring: { l: number; w: number }[] = []; private ringW = 0; private ringAt = [1e9, 1e9]; private ringT = 0; private want = 0; private rnd = dice(20260); private tick = 0; private stops = new Map<number, number[]>(); private begs = new Map<number, Car[]>(); /** street of the player (-1 none) and how many cars belong on it */ mine = -1; private mineWant = 0; private mineRing: { l: number; w: number }[] = []; private mineW = 0; mineHas = 0; private mineT = 0; private k: Contact = { nx: 0, nz: 0, depth: 0, x: 0, z: 0 };
  /** cars that nobody drives but that take room: struck parked cars. sys/traffic.ts adds and removes them */ loose: { rig: Rigid; id: any; hit(x: number, z: number, nx: number, nz: number, v: number): void }[] = [];
  count = { made: 0, red: 0, changes: 0, passes: 0, crash: 0, forced: 0, ghost: 0 };
  constructor(readonly net: Net, readonly w: World, busstops?: Float32Array) {
    this.ent = new Array(net.n);
    if (busstops) for (let i = 0; i < busstops.length; i += 6) { const x = busstops[i], z = busstops[i + 2]; let best = 9, bl = -1, bs = 0; net.near(x, z, 12, (l) => { if (net.kind[l] || net.cls[l] > 4 || net.right[l] >= 0 && net.kind[net.right[l]] === 0) return; const p = net.project(l, x, z); if (p.lat < -1 || p.lat > best) return; if (p.d < best) { best = p.d; bl = l; bs = p.s; } }); if (bl >= 0) { const l = this.stops.get(bl); const s = clamp(bs + 4, 14, Math.max(14, net.len[bl] - 4)); l ? l.push(s) : this.stops.set(bl, [s]); } }
  }
  /** for tests */ log: ((c: Car, s: string) => void) | null = null;
  get stopCount() { return this.stops.size; }

  // ------------------------------------------------------------------ one step
  step(dt: number) {
    this.t += dt; this.tick++; if ((this.lampT -= dt) < 0) { this.lampT = .4; this.adapt(); } this.enter(); const C = this.cars;
    for (const c of C) { if (c.mode !== 'drive') continue; const near = c.far < 140; if (c.age < .3 || (this.tick + c.id) % (near ? 2 : 4) === 0) this.mind(c, dt * (near ? 2 : 4)); }
    for (const c of C) if (c.mode === 'drive') this.roll(c, dt); else this.slide(c, dt);
    this.bump(dt); this.people(dt); for (let i = C.length - 1; i >= 0; i--) if (C[i].dead) { this.w.say('gone', C[i]); C[i] = C[C.length - 1]; C.pop(); }
  }

  // ------------------------------------------------------------------ the lamps see who is there (loops in the asphalt, as in Miami)
  private need = new Map<number, number>(); private lampT = 0; private longer = new Map<number, number>();
  /** ends a green that nobody uses as soon as somebody waits elsewhere, leaves out the arrows nobody waits for, and lets a full queue run a little longer; never while people are on the crossing */
  private adapt() {
    const net = this.net, N = this.need, t = this.t; N.clear(); const busy = new Set<number>(), note = (l: number, d: number, v: number) => { const g = net.sig[l]; if (g < 0) return; const i = net.signalOf(g); if (i < 0) return; if (net.light(g, t) !== RED) { if (d < 9 + v * 3) N.set(g, Math.max(N.get(g) ?? 0, 1)); } else if (d < 9 && v < 1.5) { N.set(g, 2); busy.add(i); } };
    for (const c of this.cars) { if (c.mode !== 'drive' || c.far > 420) continue; let d = net.len[c.lane] - c.s - c.nose; for (let i = 0; i < c.path.length && d < 60; i++) { if (i) d += net.len[c.path[i]]; note(c.path[i], d, c.v); } }
    const P = this.w.player; if (P) { const v = Math.hypot(P.vx, P.vz); net.near(P.x, P.z, 5, (l) => { if (net.sig[l] < 0) return; const p = net.project(l, P.x, P.z); if (p.d < 2.2 && p.fx * Math.sin(P.yaw) + p.fz * Math.cos(P.yaw) > .7) note(l, Math.max(0, net.len[l] - p.s - P.hl), v); }); }
    for (const i of busy) {
      const p = net.phase(i, t), n = p.cycle.length, on = p.cycle[p.k][1], wants = (k: number) => p.cycle[k % n][1].some((g) => N.has(g)); if (p.k & 1 ? !!on.length : !on.length) continue; /* (green and clearance by turns: anything else is left alone) */
      if (on.length && p.cycle[p.k][0] < 13 && p.left < .5 && wants(p.k)) { const n = this.longer.get(i) ?? 0; if (n < 4) { this.longer.set(i, n + 1); net.hasten(i, -2.4); continue; } } else if (!on.length) this.longer.delete(i); /* (a short arrow stays while they still stream) */
      if (on.length ? p.at < 6 || p.left < 1 || wants(p.k) : p.left > .55 || wants(p.k + 1)) continue; if (!on.length && !p.cycle.some((_, k) => k !== (p.k + 1) % n && k !== (p.k + n - 1) % n && p.cycle[k][1].length && wants(k))) continue;
      const c = this.net.centre(i); if (this.w.people.some((q) => Math.abs(q.x - c[0]) < 24 && Math.abs(q.z - c[1]) < 24)) continue; net.hasten(i, on.length ? p.left : p.left + p.cycle[(p.k + 1) % n][0] + p.cycle[(p.k + 2) % n][0]);
    }
  }

  // ------------------------------------------------------------------ who is where: the lists of the lanes
  private put(l: number, s0: number, s1: number, v: number, lat: number, hw: number, car: Car | null, sort: Entry['sort'], who: any) { const e = this.np < this.pool.length ? this.pool[this.np] : (this.pool[this.np] = {} as Entry); this.np++; e.s0 = s0; e.s1 = s1; e.v = v; e.lat = lat; e.hw = hw; e.car = car; e.sort = sort; e.who = who; const q = this.ent[l]; if (q) { if (!q.length) this.used.push(l); q.push(e); } else { this.ent[l] = [e]; this.used.push(l); } }
  private enter() {
    for (const l of this.used) this.ent[l]!.length = 0; this.used.length = 0; this.np = 0; this.coming.clear(); this.begs.clear(); this.blues.length = 0; for (const c of this.cars) if (c.siren && c.mode === 'drive') this.blues.push(c); const net = this.net, F = this.w.focus;
    for (const c of this.cars) {
      c.far = Math.hypot(c.x - F.x, c.z - F.z); if (c.mode !== 'drive') { this.lay(c.rig!, c, 3, c); continue; }
      if (c.beg >= 0 && (c.wait > 7 || c.siren) && c.v < 5) { const q = this.begs.get(c.beg); q ? q.push(c) : this.begs.set(c.beg, [c]); }
      const L = net.len[c.lane], f = c.s + c.nose, r = c.s + c.tail; const wide = c.hw + c.skew; this.put(c.lane, r, f, c.v, c.lat, wide, c, 0, c); this.cross(c, c.lane, r, f);
      if (r < 0 && c.prev >= 0) { const p = net.len[c.prev]; this.put(c.prev, r + p, f + p, c.v, c.lat, c.hw, c, 0, c); this.cross(c, c.prev, r + p, Math.min(p, f + p)); }
      if (f > L && c.path.length > 1) { this.put(c.path[1], r - L, f - L, c.v, c.lat, c.hw, c, 0, c); this.cross(c, c.path[1], Math.max(0, r - L), f - L); }
      if (c.old >= 0) this.put(c.old, r + c.oldS, f + c.oldS, c.v, c.lat + c.oldLat, wide, c, 0, c);
      if ((c.pass || c.siren) && Math.abs(c.lat) + c.hw > net.width[c.lane] / 2 + .3) this.lay({ x: c.x + Math.sin(c.yaw) * c.spec.ahead, y: c.y, z: c.z + Math.cos(c.yaw) * c.spec.ahead, yaw: c.yaw, hl: c.hl, hw: c.hw, vx: Math.sin(c.yaw) * c.v, vz: Math.cos(c.yaw) * c.v }, c, 0, c, c.lane);
      // announce it at the junctions ahead
      let d = L - f; for (let i = 0; i < c.path.length; i++) { const l = c.path[i]; if (net.conflicts(l).length) { const D = i ? d : -f, q = this.coming.get(l); q ? q.push({ c, d: D }) : this.coming.set(l, [{ c, d: D }]); } if (i) d += net.len[l]; if (d > 95) break; }
      if (r < 0 && c.prev >= 0 && net.conflicts(c.prev).length) { const D = -(f + net.len[c.prev]), q = this.coming.get(c.prev); q ? q.push({ c, d: D }) : this.coming.set(c.prev, [{ c, d: D }]); }
    }
    const P = this.w.player; if (P) this.lay(P, null, 1, P); for (const p of this.w.people) this.lay(p, null, 2, p); for (const b of this.loose) if (!b.rig.dead) this.lay(b.rig, null, 3, b);
  }
  /** a car in a junction stands in the way of the lanes that cross or join its own */
  private cross(c: Car, l: number, r: number, f: number) { for (const k of this.net.conflicts(l)) { if (f < k.a0 || r > k.a1) continue; if (k.along) { const g = (k.b1 - k.b0) / (k.a1 - k.a0 || 1), m = (s: number) => k.b0 + (s - k.a0) * g; this.put(k.other, m(r), m(f), c.v, 0, c.hw * .9, c, 0, c); } else this.put(k.other, k.b0 - .3, k.b1 + .3, 0, 0, 1.2, c, 4, c); } }
  /** a thing that is on no lane of its own (the player, a wreck, somebody on foot) is entered in every lane it covers */
  private lay(b: Actor | Rigid, car: Car | null, sort: Entry['sort'], who: any, skip = -1) {
    const net = this.net, R = b.hl + b.hw + 2.4, small = sort === 2 && !who?.corpse; net.near(b.x, b.z, R, (l) => {
      if (l === skip) return; const p = net.project(l, b.x, b.z); if (p.d > R || Math.abs(p.y - b.y) > 2.6) return; const c = Math.abs(Math.cos(b.yaw) * p.fz + Math.sin(b.yaw) * p.fx), s = Math.sqrt(Math.max(0, 1 - c * c)), el = small ? .5 : c * b.hl + s * b.hw; let ew = small ? .3 : s * b.hl + c * b.hw, lat = p.lat; const vl = -p.fz * b.vx + p.fx * b.vz, v = b.vx * p.fx + b.vz * p.fz;
      if (small) { const m = clamp(vl * 1.5, -2.6, 2.6); lat += m / 2; ew += Math.abs(m) / 2; } else if (sort === 1) { const m = clamp(vl * .5, -1.2, 1.2); lat += m / 2; ew += Math.abs(m) / 2; }
      if (Math.abs(lat) > ew + 1.5) return; this.put(l, p.s - el, p.s + el, v, lat, ew, car, sort, who); });
  }

  // ------------------------------------------------------------------ the driver's mind: how much gas or brake now
  private extend(c: Car, need: number) { const net = this.net; let d = net.len[c.lane] - c.s; for (let i = 1; i < c.path.length; i++) d += net.len[c.path[i]]; while (d < need && c.path.length < 24) { const l = c.path[c.path.length - 1], n = this.choose(c, l); if (n < 0) break; c.path.push(n); d += net.len[n]; } }
  private choose(c: Car, l: number): number {
    const net = this.net, a = net.ns[l], b = net.ns[l + 1]; if (b - a === 0) return -1; if (b - a === 1) return net.nx[a]; let sum = 0; const w: number[] = [];
    for (let k = a; k < b; k++) { const t = net.nx[k], e = net.kind[t] === 1 ? net.nx[net.ns[t]] : t, turn = Math.abs(net.bend[t]); let q = CLS_W[net.cls[e]] * (turn < .5 ? 3.2 : turn > 2.6 ? .02 : 1); if (net.cls[e] > net.cls[l] + 1) q *= .5; if (net.loop[t]) q *= .3; if (c.small && (net.cls[e] < 2 || net.speed[e] > 17)) q *= .01; if (net.knot[t] || net.knot[e] || this.trap(e)) q *= .03; if (!net.free[t]) q *= 1e-4; if (c.type === 'bus' && (net.cls[e] > 3 || turn > .5 && net.len[t] < 19)) q *= .02; if (c.spec.mass > 4000 && net.cls[e] === 5) q *= .1; if (net.road[e] === this.mine && this.mine >= 0 && this.mineHas < this.mineWant * 1.15) q *= 2.6; const fl = this.full(e); if (fl > .6) q *= fl > .85 ? .04 : .3; if (c.siren) { const P = this.w.player ?? this.w.focus, a = (net.ls[e + 1] - 1) * 3, b = net.ls[e] * 3, lp = net.lp, d0 = Math.hypot(lp[b] - P.x, lp[b + 2] - P.z), d1 = Math.hypot(lp[a] - P.x, lp[a + 2] - P.z); q = Math.max(1e-4, (net.free[t] ? 1 : .01) * Math.exp((d0 - d1) / 12) * (net.cls[e] === 5 ? .1 : 1)); } w.push(q); sum += q; }
    let x = c.rnd() * sum; for (let i = 0; i < w.length; i++) if ((x -= w[i]) < 0) return net.nx[a + i]; return net.nx[b - 1];
  }
  /** a nameless link that cuts across another road without a sign or lamp: hardly anybody goes there */
  private traps = new Map<number, boolean>();
  private trap(l: number): boolean { let r = this.traps.get(l); if (r !== undefined) return r; const net = this.net; r = false; for (let n = 0, m = l; n < 5; n++) { if (net.streets[net.road[m]] || net.kind[m] || net.cls[m] < 2) break; if (net.joint[m] && net.conflicts(m).some((k) => !k.along && !k.fork && net.kind[k.other] === 0)) { r = true; break; } if (net.ns[m + 1] - net.ns[m] !== 1) break; m = net.nx[net.ns[m]]; } this.traps.set(l, r); return r; }
  /** share of a lane that is taken by cars standing or crawling, 0..1 */
  private full(l: number) { const q = this.ent[l]; if (!q) return 0; let n = 0; for (const e of q) if (e.sort === 0 && e.v < 2.5 && e.car!.lane === l) n += e.car!.len + 1.8; return n / Math.max(12, this.net.len[l]); }
  /** he has waited long enough and drives another way, if the lane allows one and there is room */
  private detour(c: Car, i: number) { const net = this.net, f = c.path[i - 1], T = c.path[i], n = net.ns[f + 1] - net.ns[f]; if (n < 2 || c.go.includes(T) || c.task || c.type === 'bus') return; let best = .25, to = -1; for (let k = net.ns[f]; k < net.ns[f + 1]; k++) { const t = net.nx[k]; if (t === T || !net.free[t] || net.loop[t] || net.knot[t] || Math.abs(net.bend[t]) > 2.6) continue; const e = net.kind[t] === 1 ? net.nx[net.ns[t]] : t, q = (1 - this.full(e)) * (.7 + c.rnd() * .6) * (net.cls[e] === 5 ? .3 : 1); if (net.knot[e]) continue; if (q > best) { best = q; to = t; } } if (to < 0 || this.full(net.kind[T] === 1 ? net.nx[net.ns[T]] : T) < .3 && c.wait < 30) return; c.path.length = i; c.path.push(to); c.beg = -1; c.wait = Math.min(c.wait, 14); this.extend(c, 90); }
  /** Intelligent Driver Model: gas or brake against one thing ahead */
  private idm(c: Car, gap: number, dv: number, s0: number, T: number) { const g = Math.max(.15, gap), want = s0 + Math.max(0, c.v * T + c.v * dv / (2 * Math.sqrt(c.acc * c.dec))); return -c.acc * (want / g) ** 2; }
  private mind(c: Car, dt: number) {
    const net = this.net, v = c.v, look = Math.max(26, v * v / 3.2 + v * 1.6 + 12), wet = 1 - .16 * Math.min(1, this.w.rain + .3 * (this.w.rain > 0 ? 1 : 0)); this.extend(c, look + 70); c.plan += dt; if (c.siren) { this.blue(c, dt); return; }
    let v0 = net.limit(c.lane, c.s + c.wb / 2) * c.fast * wet; if (c.small) v0 = Math.min(v0, PACE[c.type as unknown as SmallType] * (.8 + c.temper * .35)); if (c.gawk > 0) { v0 *= .55; c.gawk -= dt; } if (c.aside > 0) { v0 = Math.min(v0, c.halt > 0 ? 1.6 : 5); c.aside -= dt; c.halt -= dt; } if (c.siren) v0 = Math.max(v0 * 1.45, Math.min(16, v0 + 6)); if (c.rush > 0) { v0 *= 1.22; c.rush -= dt; } c.beg = -1; if (c.exit) { v0 = Math.min(v0, 2.6); if (Math.abs(c.lat) < .5) c.exit = false; } if (c.pass) v0 = Math.min(v0, Math.abs(c.lat - c.pass.lat) > .22 ? 2.2 : 7);
    const free = v < v0 ? c.acc * (1 - (v / Math.max(.5, v0)) ** 4) : -Math.min(2.2, (v - v0) * .9); let hard = 0; const front = c.s + c.nose, mid = c.s + c.spec.ahead; let jam: Car | null = null, base = 0, worst: Entry | null = null, wg = 99, /** somebody in front of me waits at the same line */ held = false; const kLat = c.pass ? c.pass.lat : c.changeTo >= 0 ? c.lat : c.lat;
    let slow = 0; // braking for bends and lower limits
    for (let i = 0; i < c.path.length; i++) {
      const l = c.path[i]; if (i) {
        const d = base - front; if (d > look) break; const vn = net.vp[net.ls[l]] * c.fast * wet; if (vn < v && d > -c.len) slow = Math.min(slow, d < .5 ? -1.8 : -(v * v - vn * vn) / (2 * d) > -.7 ? 0 : (vn * vn - v * v) / (2 * d));
        if (net.gate[l] && d > -.6) { // a junction: may I?
          const ok = (!held || c.siren && !!c.pass) && this.mayEnter(c, i, d); const has = c.go.includes(l); if (ok) { if (!has) c.go.push(l); } else { const can = v < .4 || v * v / (2 * Math.max(.3, d)) < 4.2; if (has && can) c.go.splice(c.go.indexOf(l), 1); if (!has || can) { const a = this.idm(c, d + .25, v, .85 + (c.id % 5) * .22, .5); if (a < hard) { hard = a; worst = null; jam = c.whom; wg = d; } if (d < 9 && v < .5) { c.wait += dt; if (!held && c.why !== 'no room' && c.why !== 'red' && c.why !== 'yellow' && !c.why.startsWith('lets')) c.beg = l; else if (c.why === 'no room' && c.wait > 45) c.beg = l; if (c.wait > 13 && !held && (c.wait > 48 || c.why !== 'red' && c.why !== 'yellow') && c.rnd() < dt * .35) this.detour(c, i); } break; } } }
      }
      if (c.ghost <= 0 && net.conflicts(l).length) { const q = this.zip(c, l, i ? base - front : -front); if (q < hard) { hard = q; worst = null; wg = 1; jam = this.zipped; } }
      const q = this.ent[l]; if (q) for (let j = 0; j < q.length; j++) {
        const e = q[j]; if (e.car === c || e.who === c) continue; const gap = base + e.s0 - front; if (gap > look) continue; if (e.sort === 4 ? gap < -1.2 : base + (e.s0 + e.s1) / 2 < mid + .4) continue; if (e.sort === 4 && c.ghost > 0) continue;
        const L = i === 0 ? kLat : c.pass ? c.pass.lat : c.latTo; if (Math.abs(e.lat - L) > e.hw + c.hw + (e.sort === 2 ? .45 : .14)) { if (i > 0 || c.pass || Math.abs(e.lat - c.lat) > e.hw + c.hw + .05 || gap > 3) continue; }
        if (c.ghost > 0 && e.car && e.car.ghost <= 0 && e.sort === 0 && gap < 0) continue; if (e.sort === 0 && e.car!.small && !c.small && !c.pass && !c.task && c.old < 0 && c.changeTo < 0 && i === 0 && gap < 30 && c.spec.mass < 4000 && net.kind[l] === 0 && net.len[l] - c.s > 24 + v * 2) { /* round it, a little over to the left but inside his own lane; where that is not enough he stays behind it */ const to = e.lat - e.hw - c.hw - .22; if (to > -(net.width[l] / 2 - c.hw + .14)) { c.wide = 1.1; c.latTo = Math.min(0, to); } }
        const T = e.sort === 1 ? c.time * .9 : c.time, dead = e.sort === 3 || (e.car && e.car.task?.at); let s0 = e.sort === 2 ? (e.who?.corpse ? 7.5 : 2.6) /* (nobody drives right up to somebody who lies there) */ : e.sort === 4 ? 1.2 : dead ? 5.5 : c.gap; if (dead && c.pass) s0 = 1; const a = this.idm(c, gap, v - e.v, s0, e.v < 1 && v < 6 ? T * .7 : T);
        if (a < hard) { hard = a; worst = e; jam = null; wg = gap; } if (e.sort === 0 && e.car && e.car.lane === l && !e.car.go.length && e.v < 4) held = true;
      }
      base += net.len[l];
    }
    // half way over into another lane: who is ahead in the old one still counts
    if (c.old >= 0) for (const e of this.ent[c.old] ?? []) { if (e.car === c || e.who === c) continue; const gap = e.s0 - front - c.oldS; if (gap > look || (e.s0 + e.s1) / 2 < mid + c.oldS + .4 || Math.abs(e.lat - c.lat - c.oldLat) > e.hw + c.hw + .1) continue; const a = this.idm(c, gap, v - e.v, 1, .5); if (a < hard) { hard = a; worst = e; jam = null; wg = gap; } }
    // tasks: the bus at its stop, the van beside the parked cars
    const k = c.task; if (k && !k.at) { let b = 0, on = false; for (const l of c.path) { if (l === k.lane) { on = true; break; } b += net.len[l]; } if (!on) c.task = null; else { const d = b + k.s - front; if (d < -2) c.task = null; else { hard = Math.min(hard, this.idm(c, Math.max(.2, d + 1.2), v, 1.2, .8)); if (d < 26) { c.latTo = k.sort === 'bus' ? Math.max(0, net.width[k.lane] / 2 - c.hw + .1) : Math.max(.2, net.width[k.lane] / 2 - c.hw + .55); c.turnSig = 1; c.sigT = 1; if (k.sort === 'stand' && d < 12) c.hazard = true; } if (d < 1.8 && v < .25 || d < 5 && v < .05 && c.still > 3) k.at = true; } } }
    if (k?.at) { hard = -4; k.left -= dt; if (k.left < 0) { c.sigT = 2.2; c.turnSig = -1; c.hazard = false; if (k.left < -1.8 && this.clearBehind(c, 26)) { c.task = null; c.latTo = 0; c.lastTask = this.t; } } }
    let a = free + hard; if (slow < 0) a = Math.min(a, slow); if (worst || hard < -.4) a = Math.min(a, c.acc); a = clamp(a, -8.2, c.acc);
    // standing in a queue: no creeping
    if (v < .06 && wg < c.gap + .55 + (worst?.sort === 3 ? 3 : 0) && hard < -.25 * c.acc) a = -1; if (v < .3) c.still += dt; else { c.still = 0; }
    if (v > 2) c.wait = 0; c.a += (a - c.a) * Math.min(1, a < c.a - 2 ? 1 : .55); c.block = jam ? 0 : worst ? worst.sort : -1; c.by = jam ?? worst?.car ?? null; c.wasGap = wg; c.brakeLamp = c.a < -.75 || v < .25 && a <= 0;
    this.manners(c, worst, wg, dt, look);
    if (c.plan > .8 + (c.id % 7) * .09) { c.plan = 0; this.sideways(c, worst, wg, free + hard); }
  }
  /** two lanes become one: whoever is nearer to the end goes first, the other falls in behind him in good time */
  /** both wait for each other: the older one goes */
  private mutual(c: Car, o: Car) { return o.by === c && o.v < .3 && c.still > 2 && c.id < o.id; }
  private zipped: Car | null = null;
  private zip(c: Car, l: number, d: number): number {
    const net = this.net; let a = 0; for (const k of net.conflicts(l)) {
      if (!k.along || k.fork) continue; const list = this.coming.get(k.other); if (!list) continue; const me = d + k.a1; if (me < 0) continue; /* (measured to where they have become one) */
      for (const { c: o, d: od } of list) {
        if (o === c) continue; const he = od + k.b1; if (he > me || he === me && o.id > c.id || he + o.len < 0 || od > -1.2 && net.gate[k.other] && !o.go.includes(k.other) && (o.v < 1 || net.gate[l]) || this.mutual(c, o)) continue;
        const q = Math.max(me - he > o.len * .6 ? -6 : -2.6, this.idm(c, me - he - o.len, c.v - o.v, c.gap, c.time * .6)); if (q < a) { a = q; this.zipped = o; }
      }
    }
    const P = this.w.player; if (P && c.far < 70) for (const k of net.conflicts(l)) { // the player on the lane that joins mine: he is let in like anybody else, a little more gladly
      if (!k.along || k.fork) continue; const p = net.project(k.other, P.x, P.z); if (p.d > 1.7 || p.s < k.b0 - 70 || p.s > k.b1) continue; const me = d + k.a1, he = k.b1 - p.s - P.hl, pv = P.vx * p.fx + P.vz * p.fz; if (me < 0 || pv < 1 || he > me + 3 + c.temper * -5) continue; a = Math.min(a, Math.max(-3.2, this.idm(c, Math.max(.5, me - he - P.hl * 2), c.v - pv, c.gap, c.time * .6)));
    } return a;
  }
  private go(d: number, v: number, a: number, vmax: number) { if (d <= 0) return 0; vmax = Math.max(vmax, v, .5); const ta = (vmax - v) / a, da = v * ta + a * ta * ta / 2; return d < da ? (-v + Math.sqrt(v * v + 2 * a * d)) / a : ta + (d - da) / vmax; }

  /** may car c drive into the junction lane path[i], whose line is d metres ahead of its nose? */
  private mayEnter(c: Car, i: number, d: number): boolean {
    const net = this.net, T = c.path[i], f = c.path[i - 1], t = this.t, v = c.v, had = c.go.includes(T), far = v * v / (2 * 1.9) + v * .6 + 14; if (d > far && !had) return d > far + 25;
    const imp = Math.min(1, c.wait / 28), g = net.sig[f], right = net.bend[T] > .7, left = net.bend[T] < -.7; let turnOnRed = false; const no = (why: string, o: Car | null = null) => { if (o && c.ghost > 0 && v < 3) return true; c.why = why; c.whom = o; return false; }; c.whom = null;
    if (!c.siren && !had && d > 0) for (const b of this.blues) { const dx = c.x - b.x, dz = c.z - b.z, q = Math.hypot(dx, dz); if (q < 12 + b.v * 3.2 && q > 5 && (dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)) / q > .2 && !b.path.slice(0, 4).includes(c.lane) && !b.task?.at) return no('siren'); }
    if (c.siren) { if (g >= 0 && net.light(g, t) !== GREEN && (d > 9 || v > 7)) return d > 9 ? d > v * v / 6 + 4 : no('siren'); }
    else if (g >= 0) {
      const s = net.light(g, t); if (s === YELLOW) { const need = v * v / (2 * Math.max(.4, d - .3)), stand = left && c.wait > 3 && d < 3; if (!stand && (v < 2.5 || need < 2.7 + c.temper * 1.1)) return no('yellow'); }
      else if (s === RED) { if (had && d < 1.2 && v > 4.5) return true; if (!right || d > 2.6 || c.still < 1.2 + (1 - c.temper) * 1.5 || c.type === 'bus') return no('red'); turnOnRed = true; }
    } else if (net.stop[f]) { if (d < 3 && v < (c.temper > .75 ? .9 : .28)) { if (c.stopped !== T) { c.stopped = T; c.stopAt = t; } } if (c.stopped !== T) return no('stop sign'); if (t - c.stopAt < .5 + (1 - c.temper) * 1.1) return no('stop sign'); }
    // somebody has stood there for long and cannot get in: one lets him go first
    if (!c.siren && !had && d > 0 && v * v / (2 * Math.max(.3, d - .6)) < 2.3) for (const k of net.conflicts(T)) { if (k.fork) continue; const B = this.begs.get(k.other); if (B) for (const b of B) { if (b === c || !b.siren && (b.wait < c.wait + 5 || g >= 0 && b.wait < 30) || t < c.letNo) continue; if (c.lets !== b.id) { c.lets = b.id; c.letT = t; } if (t - c.letT > 6.5) { c.lets = -1; c.letNo = t + 9; continue; } if (!no('lets in ' + b.id, b)) return false; } }
    c.lets = -1;
    // is somebody standing in the way?
    if (d > -.5 && c.wait < 45) for (const e of this.ent[T] ?? []) if (e.car && e.car !== c && e.v < .6 && e.s1 > 0 && e.s0 < net.len[T] - 1 && e.car.still > .5 && e.car.path[1] !== T) if (!no('blocked by ' + e.car.id, e.car)) return false;
    // room behind it: never stand in the junction
    if (!c.siren && !this.roomAfter(c, i)) { c.room = false; return no('no room'); } c.room = true;
    const /** after a very long wait he takes a gap that makes the others brake a little */ bold = clamp((c.wait - 14) / 20, 0, 1), vT = Math.max(2.5, net.speed[T] * c.fast), A = c.acc * .8, held = [c.lane, c.prev], /* (whoever is behind me on my own way does not count) */ margin = Math.max(.25, (1.9 - c.temper * 1.1) * (1 - imp * .8)) + (turnOnRed ? .8 : 0), yields = (o: number) => { for (let k = net.ys[T]; k < net.ys[T + 1]; k++) if (net.yx[k] === o) return true; return false; };
    for (const k of net.conflicts(T)) {
      if (k.along && net.cls[T] <= 1) continue; /* (motorway: they zip together) */ const list = this.coming.get(k.other); if (!list || k.fork) continue; const mine0 = this.go(d + k.a0, v, A, vT), mine1 = this.go(d + k.a1 + c.len + .6, v, A, vT), first = yields(k.other); let kind = 1e9; for (const q of list) if (q.c.lets === c.id && q.d > -.4 && q.d < kind) kind = q.d; /* (whoever comes behind one who lets me go stands too) */
      for (const { c: o, d: od } of list) {
        if (o === c || held.includes(o.lane) && (o.lane !== c.lane || o.s < c.s)) continue; if (od >= kind || this.kept(o, k.other)) continue; const clear = od + k.b1 + o.len; if (clear <= 0) continue; const inside = od < -1.2 || o.go.includes(k.other) && o.still < 2;
        if (inside) {
          if (k.along) { const his = this.go(od + k.b0, o.v, 1.5, 9); if (o.still < 2 && mine0 > .2 && Math.abs(mine0 - his) < .9) if (!no('joins ' + o.id, o)) return false; continue; }
          if (o.still > 1.5 && od + k.b0 > -.2 || this.mutual(c, o)) continue; /* (he stands before the place where our ways meet) */ const their = o.v < .4 && od < 0 && o.still > 1 ? 99 : this.go(clear, o.v, 1.2, Math.max(3, net.speed[k.other])); if (mine0 > their + .5) continue; if (od > 0 && mine1 + .9 < this.go(od + k.b0, o.v, 2.4, net.speed[k.other] * 1.2)) continue; if (!no('inside ' + o.id, o)) return false; continue;
        }
        const of = net.from[k.other], og = net.sig[of]; if (og >= 0) { const s = net.light(og, t); if (s === RED || s === YELLOW && (od > o.v * o.v / 5 || o.v < 3)) continue; if (turnOnRed && od < 40) return no('turn on red'); }
        if (net.stop[of] && g < 0) { // both have a sign (or only he has): in the order they came
          if (o.stopped !== k.other || !net.stop[f]) continue; if (o.stopAt < c.stopAt - .02 || o.stopAt === c.stopAt && o.id < c.id) { if (c.wait < 5 && t - o.stopAt < 7) if (!no('his turn ' + o.id, o)) return false; } continue; }
        if (!first && !turnOnRed && !(net.stop[f] && !net.stop[of])) continue; if (o.v < .3 && (!o.room || o.still > 5 && od < 4) && imp > .3) continue; if (o.v < .2 && o.still > 14) continue;
        const their = this.go(od + k.b0, o.v, o.acc, Math.max(o.v, net.speed[k.other] * o.fast)); if (mine1 + margin < their) continue; if (bold > 0 && mine1 - bold * 3.4 < their && mine0 + .4 < their && od + k.b0 > o.v * o.v / 4.6 + 5) continue; if (!no('gives way ' + o.id + ' ' + od.toFixed(0) + 'm', o)) return false;
      }
    }
    // the player comes: nobody pulls out in front of him
    const P = this.w.player; if (P && !had && c.far < 130 && c.wait < 40) { const pv = Math.hypot(P.vx, P.vz); if (pv > 2.5) { const px = P.vx / pv, pz = P.vz / pv, L = net.len[T], o = this.o2, near = g >= 0 && !turnOnRed ? 2.2 : 9; for (let s = 1; s <= L; s += 3) { net.at(T, s, o); const dx = o.x - P.x, dz = o.z - P.z, l = dx * px + dz * pz, w = Math.abs(dx * pz - dz * px); if (l < 0 || w > 2.4 || Math.abs(o.y - P.y) > 3) continue; const his = Math.max(0, l - P.hl) / pv; if (his > near) continue; const a = this.go(d + s - 1.5, v, A, vT), b = this.go(d + s + 2 + c.len, v, A, vT); if (a < his + 1.2 && b + margin + .5 > his) return no('player'); } } }
    return true;
  }
  /** an earlier lamp on his way holds him: he does not come yet */
  private kept(o: Car, l: number): boolean { const net = this.net; for (let i = 1; i < o.path.length && o.path[i] !== l; i++) { const m = o.path[i]; if (!net.gate[m] || o.go.includes(m)) continue; const g = net.sig[o.path[i - 1]]; if (g >= 0 && net.light(g, this.t) === RED) return true; } return false; }
  /** is there room for the whole car after the junction lane path[i]? */
  private roomAfter(c: Car, i: number): boolean {
    const net = this.net; let need = c.len + 1.9; if (c.path.length <= i + 1) return true; const from = c.path[i - 1]; if (net.sig[from] < 0 && !net.stop[from] && net.len[from] < 14 && net.from[from] >= 0 && net.gate[net.from[from]]) return true; // (already going round a roundabout: keep going)
    let l = c.path[i + 1]; let have = 0;
    for (let k = i + 1; k < c.path.length && k < i + 5; k++) {
      l = c.path[k]; if (net.gate[l] && k > i + 1) { const g = net.sig[c.path[k - 1]]; if (g >= 0 && net.light(g, this.t) !== GREEN) return c.wait > 40 && have > c.len * .7; }
      let end = net.len[l]; const q = this.ent[l]; if (q) for (const e of q) if (e.car !== c && e.sort !== 2 && Math.abs(e.lat) < e.hw + c.hw && e.s1 > 0) { const s = e.s0 + (e.v > 3 ? e.v * 2.2 : 0); if (s < end) end = s; }
      if (k === i + 1) for (let p = net.ps[l]; p < net.ps[l + 1]; p++) { const q2 = this.coming.get(net.px[p]); if (q2) for (const { c: o, d } of q2) if (o !== c && o.lane !== l && (d < 0 || o.go.includes(net.px[p]))) need += o.len + 1.6; else if (o !== c && d > 0 && o.wait > 45 && o.wait > c.wait + 10) { need += o.len + 2; break; } /* (somebody has waited long to get in there: leave him a place) */ }
      have += Math.max(0, end); if (have >= need) return true; if (end < net.len[l]) return c.wait > 40 && have > c.len * .7;
    } return true;
  }
  private clearBehind(c: Car, d: number) { const net = this.net, r = c.s + c.tail; for (const o of this.cars) if (o !== c && o.mode === 'drive' && o.v > .5) { if (o.lane === c.lane && o.s < c.s && r - (o.s + o.nose) < Math.max(4, o.v * 2.4)) return false; if (o.path.includes(c.lane) && o.lane !== c.lane) { let b = net.len[o.lane] - o.s - o.nose; for (let i = 1; i < o.path.length && o.path[i] !== c.lane; i++) b += net.len[o.path[i]]; if (b + r < Math.min(d, o.v * 2.4 + 3)) return false; } } const P = this.w.player; if (P) { const p = net.project(c.lane, P.x, P.z), pv = P.vx * p.fx + P.vz * p.fz; if (p.d < 3 && p.s < c.s && c.s - p.s < pv * 2.5 + 7 && pv > .5) return false; } return true; }

  /** horn, gawking, going round what stands in the way */
  private manners(c: Car, e: Entry | null, gap: number, dt: number, look: number) {
    void look; const P = this.w.player; c.honk -= dt; if (c.sigT > 0) { c.sigT -= dt; if (c.sigT <= 0) c.turnSig = 0; }
    if (c.a < -5.4 && c.v > 5 && e && e.sort !== 4) { if (this.t - c.honkAt > 3) { c.honkAt = this.t; this.w.say('skid', c); if (e.sort === 1 && c.rnd() < .8) { c.honk = .5 + c.rnd() * .8; this.w.say('horn', c, c.honk); } } if (e.sort === 1 && e.v < -2 && gap < 30) c.latTo = Math.min(1.6, this.net.width[c.lane] / 2); }
    if (P && c.far < 60) { // who sits on my bumper? who squeezes in?
      const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw), dx = P.x - c.x, dz = P.z - c.z, l = dx * sx + dz * sz, w = Math.abs(dx * sz - dz * sx), pv = P.vx * sx + P.vz * sz, back = -l - c.hl - P.hl;
      if (l < 0 && w < 1.7 && back < 4 + pv * .45 && c.v > 3.5 && pv > c.v - 1.5) { c.tail_ += dt; if (c.tail_ > 1.8 + (1 - c.temper) * 1.6) { c.tail_ = -7 - c.rnd() * 6; const x = c.rnd(); if (x < .45) this.makeRoom(c); else if (x < .75) { c.rush = 5 + c.rnd() * 4; } else { c.a = Math.min(c.a, -3.2); c.brakeLamp = true; this.w.say('horn', c, .35); } } } else c.tail_ += clamp(-c.tail_, -dt, dt);
      if (e && e.sort === 1 && gap < 1.6 + c.v * .42 && c.v > 4.5 && e.v < c.v + 1 && this.t - c.honkAt > 5) { c.honkAt = this.t; c.flash = .9; c.honk = .4 + c.temper * .9; if (c.rnd() < .75) this.w.say('horn', c, c.honk); }
    } if (c.flash > 0) c.flash -= dt;
    if (c.call > 0) { c.call -= dt; if ((c.hootT -= dt) < 0) { c.hootT = .8; this.hoot(c.x, c.z, c.yaw, true); } if (c.call <= 0) { c.siren = false; c.call = 0; } }
    // somebody on foot stands in the road and does not move on
    if (e && e.sort === 2 && e.who?.me && gap < 9 && c.v < .6 && c.still > 1.2 + (1 - c.temper) * 3 && this.t - c.honkAt > 2.5 + c.rnd() * 5) { c.honkAt = this.t; c.honk = .3 + c.rnd() * (c.temper > .6 ? 1.5 : .5); this.w.say('horn', c, c.honk); }
    // the player stands in the way
    if (e && e.sort === 1 && gap < 9 && c.v < .5 && Math.abs(e.v) < .6) { if (c.still > 3.5 + (1 - c.temper) * 6 && this.t - c.honkAt > 5 + c.rnd() * 7) { c.honkAt = this.t; c.honk = .3 + c.rnd() * (c.temper > .6 ? 1.4 : .5); this.w.say('horn', c, c.honk); } }
    if (P && c.far < 32 && c.gawk <= 0 && this.w.player && c.rnd() < dt * .05 && Math.hypot(P.vx, P.vz) < 14) c.gawk = 2 + c.rnd() * 4;
    // turn signals ahead of a junction
    if (c.sigT <= 0 && c.changeTo < 0 && !c.pass) { let d = this.net.len[c.lane] - c.s - c.nose, sgn = this.net.kind[c.lane] === 1 ? this.net.bend[c.lane] : 0; for (let i = 1; i < c.path.length && d < 34 && Math.abs(sgn) < .5; i++) { if (this.net.kind[c.path[i]] === 1) { sgn = this.net.bend[c.path[i]]; break; } d += this.net.len[c.path[i]]; } c.turnSig = Math.abs(sgn) > .5 && c.temper < .93 ? Math.sign(sgn) : 0; }
    // something dead ahead: round it, if nobody comes the other way
    const net = this.net; if (c.pass) { c.pass.t += dt; let on = false; let b = 0; for (let i = 0; i < c.path.length && i < 4 && !on; i++) { for (const q of this.ent[c.path[i]] ?? []) if ((q.who === c.pass.who || c.siren && q.car !== c && Math.abs(q.v) < 2) && b + q.s1 > c.s + c.tail - .6 && b + q.s0 < c.s + c.nose + 24) on = true; b += net.len[c.path[i]]; } if (!on || c.pass.t > 40) { c.pass = null; c.latTo = 0; c.sigT = 1.5; c.turnSig = 1; } return; }
    const dead = e && (e.sort === 3 || e.car?.task?.at || e.sort === 1 && Math.abs(e.v) < .2 && c.still > 9 || e.sort === 2 && e.who?.corpse && c.still > 2.5 || /* with the blue light on he does not queue */ c.siren && !!e.car && e.v < 1.5 && c.still > .4); if (dead && gap < 14 && gap > (c.siren ? .9 : 2.2) && c.v < 2.5 && c.changeTo < 0 && net.kind[c.lane] === 0) {
      const l = net.left[c.lane], r = net.right[c.lane]; if (c.still > .6 && (l >= 0 && this.slot(c, l) || r >= 0 && this.slot(c, r))) { c.changeTo = l >= 0 && this.slot(c, l) ? l : r; c.change = .5; return; }
      if (c.still < (c.siren ? .5 : 1.2 + (1 - c.temper) * 2)) return; const lt = e!.lat - e!.hw - c.hw - .6, rt = e!.lat + e!.hw + c.hw + .5, W = net.width[c.lane] / 2; let to = rt < W - c.hw + .35 ? rt : lt; if (to < -4.6) return; if (to < 0 && Math.abs(to) + c.hw > W + .2 && !this.noneComing(c, c.siren ? 24 : 52 + c.wait)) return;
      c.pass = { who: e!.who, lat: to, t: 0 }; c.latTo = to; c.turnSig = to < 0 ? -1 : 1; c.sigT = 3; this.count.passes++; }
  }
  /** nobody comes toward me on the other side of the road */
  private noneComing(c: Car, d: number) { const s = Math.sin(c.yaw), z = Math.cos(c.yaw), ok = (x: number, zz: number, vx: number, vz: number) => { const ax = x - c.x, az = zz - c.z, l = ax * s + az * z, w = -az * s + ax * z; return !(l > -2 && l < d && Math.abs(w) < 6.5 && vx * s + vz * z < -.3 || l > -10 && l < 26 && w > 1.2 && w < 5.2); }; for (const o of this.cars) if (o !== c && !ok(o.x, o.z, Math.sin(o.yaw) * o.v, Math.cos(o.yaw) * o.v)) return false; const P = this.w.player; return !P || ok(P.x, P.z, P.vx, P.vz) || Math.hypot(P.vx, P.vz) < .3; }

  /** lane changes: is there a gap in lane l for c? */
  private slot(c: Car, l: number, calm = false): boolean { const net = this.net; if (net.kind[l] !== 0) return false; const p = net.project(l, c.x, c.z), s = p.s; if (s < 3 || s > net.len[l] - 6 || Math.abs(p.lat) > 5) return false; const f = s + c.nose, r = s + c.tail; for (const e of this.ent[l] ?? []) { if (e.car === c) continue; if (e.s1 < r) { const g = r - e.s1, dv = e.v - c.v; if (g < 1.6 + Math.max(0, e.v * .55 + dv * 1.6)) return false; } else if (e.s0 > f) { const g = e.s0 - f; if (g < 1.8 + Math.max(0, c.v * .5 + (c.v - e.v) * 1.8) + (calm ? 3 : 0)) return false; } else return false; }
    // somebody else on the way into the same gap?
    for (const o of this.cars) if (o !== c && o.changeTo === l && Math.hypot(o.x - c.x, o.z - c.z) < 14) return false;
    if (r < 12) for (let k = net.ps[l]; k < net.ps[l + 1]; k++) for (const e of this.ent[net.px[k]] ?? []) if (net.len[net.px[k]] - e.s1 + r < 2 + e.v * 1.2) return false; return true; }
  private sideways(c: Car, worst: Entry | null, gap: number, now: number) {
    const net = this.net, l = c.lane, rest = net.len[l] - c.s - c.nose; if (c.type === 'bus' && !worst || c.small || c.task || c.pass || c.old >= 0 || net.kind[l] !== 0) return;
    if (c.changeTo >= 0) return; if (c.v < 2.2 || worst && gap < 6 + c.v * .4 || c.s < 10 || rest < 22 + c.v * 2 || c.go.length) { this.chores(c); return; }
    let best = .35 + (1 - c.temper) * .5, to = -1; for (const n of [net.left[l], net.right[l]]) { if (n < 0 || net.kind[n] !== 0) continue; const p = net.project(n, c.x, c.z).s; let a = 0; let lead: Entry | null = null; for (const e of this.ent[n] ?? []) if (e.car !== c && e.s0 > p && (!lead || e.s0 < lead.s0)) lead = e; const lim = net.limit(n, p) * c.fast, fr = c.v < lim ? c.acc * (1 - (c.v / lim) ** 4) : -.5; a = fr; if (lead) a += this.idm(c, lead.s0 - p - c.nose, c.v - lead.v, c.gap, c.time); const gain = a - now + (n === net.right[l] && c.temper < .4 ? .15 : 0) - (worst ? 0 : .5); if (gain > best && this.slot(c, n, true)) { best = gain; to = n; } }
    if (to < 0 && !worst && c.rnd() < .025 && net.len[l] > 90) { const n = c.rnd() < .5 ? net.left[l] : net.right[l]; if (n >= 0 && this.slot(c, n, true)) to = n; } // (or just so)
    if (to >= 0) { c.changeTo = to; c.change = 1 + (1 - c.temper) * 1.1; c.turnSig = to === net.left[l] ? -1 : 1; c.sigT = c.change + 2.4; } else this.chores(c);
  }
  /** a bus sees its stop, a van a door to deliver to */
  private chores(c: Car) {
    if (c.task || this.t - c.lastTask < 25 || c.old >= 0) return; const net = this.net; if (c.type === 'bus') { let b = -c.s - c.nose; for (const l of c.path) { for (const s of this.stops.get(l) ?? []) if (b + s > 22 && b + s < 90) { c.task = { sort: 'bus', lane: l, s, left: 7 + c.rnd() * 13, at: false }; return; } b += net.len[l]; } return; }
    if (!/^(taxi|van|stepvan|boxtruck)$/.test(c.type) || c.rnd() > (c.type === 'taxi' ? .012 : .035) || c.far < 45) return; const l = c.lane, cl = net.cls[l], z = this.w.zone(c.x, c.z); if (cl < 2 || cl > 4 || net.right[l] >= 0 || net.len[l] < 50 || cl === 2 && net.left[l] < 0 || !/south|ocean|down|brick|wyn/.test(z)) return; const s = c.s + c.nose + 22 + c.v * 2; if (s > net.len[l] - 24) return; for (const o of this.cars) if (o !== c && o.task?.sort === 'stand' && Math.hypot(o.x - c.x, o.z - c.z) < 130) return; c.task = { sort: 'stand', lane: l, s, left: c.type === 'taxi' ? 9 + c.rnd() * 14 : net.left[l] < 0 ? 14 + c.rnd() * 18 : 35 + c.rnd() * 60, at: false };
  }

  // ------------------------------------------------------------------ moving
  private roll(c: Car, dt: number) {
    const net = this.net, o = this.o; c.age += dt; const v1 = Math.max(0, c.v + c.a * dt), ds = (c.v + v1) / 2 * dt; c.v = v1; { const g = net.sig[c.lane], d = net.len[c.lane] - c.s - c.nose; if (g >= 0 && !c.siren && d >= 0 && d < ds && net.light(g, this.t) === RED && !(net.bend[c.path[1]] > .7)) { c.ranRed++; this.count.red++; this.log?.(c, `red: v ${c.v.toFixed(1)} a ${c.a.toFixed(1)} age ${c.age.toFixed(1)} why ${c.why} go ${c.go.includes(c.path[1])} lane ${c.lane} k ${net.kind[c.path[1]]} light since ${(() => { let q = 0; while (q < 9 && net.light(g, this.t - q) === RED) q += .1; return q.toFixed(1); })()} task ${c.task?.sort} pass ${!!c.pass}`); } } c.s += ds; c.spin += ds / c.spec.wheelR[0];
    if (c.changeTo >= 0) { c.change -= dt; if (c.change <= 0) { const n = c.changeTo; c.changeTo = -1; if (net.kind[c.lane] === 0 && this.slot(c, n)) this.shift(c, n); else { c.turnSig = 0; c.sigT = 0; } } }
    while (c.s >= net.len[c.lane]) { if (c.path.length < 2) this.extend(c, 60); if (c.path.length < 2) { c.dead = true; return; } const l = c.lane; c.s -= net.len[l]; c.prev = l; c.path.shift(); c.lane = c.path[0]; if (net.gate[l]) { const g = c.go.indexOf(l); if (g >= 0) c.go.splice(g, 1); c.stopped = -1; c.wait = 0; } else if (net.kind[c.lane] === 1) { } if (c.old >= 0) c.old = -1; }
    // sideways: no faster than the front wheels can be turned
    const w = c.siren ? 3.2 : c.exit ? 2.4 : c.pass || c.task ? 1.5 : 1.15, lim = c.siren ? Math.min(3.4, c.v * .46) : c.aside > 0 && c.v < .5 ? .22 : Math.min(c.pass || c.exit ? 1.8 : 1.05, c.v * (c.exit ? .8 : c.pass ? .62 : c.v < 8 ? .42 : .3)), acc = (c.latTo - c.lat) * w * w - 2 * w * c.latV; c.latV = clamp(c.latV + acc * dt, -lim, lim); c.lat += c.latV * dt; if (c.old >= 0 && Math.abs(c.lat - c.latTo) < .9) c.old = -1;
    // the front axle on the line, the rear one pulled after it
    const wob = Math.sin(this.t * .37 + c.wander) * .1 + Math.sin(this.t * .13 + c.wander * 3) * .1; let l = c.lane, s = c.s + c.wb / 2, i = 0; const out = c.wb > 4.4 && net.kind[c.lane] === 1 && Math.abs(net.bend[c.lane]) > .7 ? -Math.sign(net.bend[c.lane]) * .7 : 0; c.swing += (out - c.swing) * Math.min(1, dt * .9); /* long ones swing wide */ while (s > net.len[l] && i + 1 < c.path.length) { s -= net.len[l]; l = c.path[++i]; } c.keep += (net.shift[c.lane] - c.keep) * Math.min(1, dt * 1.2); net.at(l, s, o, c.lat + c.swing + c.keep + (c.v > 3 ? wob : wob * .5) * (net.width[c.lane] > 3 ? 1 : .5) * Math.min(1, c.age)); const px = c.fx, pz = c.fz; c.fx = o.x; c.fy = o.y; c.fz = o.z;
    if (c.age <= dt * 1.5) { c.rx = o.x - o.fx * c.wb; c.rz = o.z - o.fz * c.wb; } let ux = c.fx - c.rx, uz = c.fz - c.rz; const q = Math.hypot(ux, uz) || 1; ux /= q; uz /= q; c.rx = c.fx - ux * c.wb; c.rz = c.fz - uz * c.wb; let rs = c.s - c.wb / 2, rl = c.lane; if (rs < 0 && c.prev >= 0) { rl = c.prev; rs += net.len[rl]; } net.at(rl, rs, this.o2); c.ry = this.o2.y;
    c.skew = net.kind[c.lane] === 0 && (c.old >= 0 || Math.abs(c.lat) > .3 || c.pass) ? Math.min(.9, Math.abs(ux * this.o2.fz - uz * this.o2.fx) * c.hl * .8) : 0;
    const yaw = Math.atan2(ux, uz), dy = wrap(yaw - c.yaw); c.yawRate += ((c.age < .2 ? 0 : dy / dt) - c.yawRate) * Math.min(1, dt * 9); c.yaw = yaw; c.x = (c.fx + c.rx) / 2; c.z = (c.fz + c.rz) / 2; c.y = (c.fy + c.ry) / 2; const pt = -Math.atan2(c.fy - c.ry, c.wb); c.pitch += (pt - c.pitch) * Math.min(1, dt * 8);
    const mv = Math.hypot(c.fx - px, c.fz - pz); if (c.age > .2 && mv > .004 && mv < 3) { const st = clamp(wrap(Math.atan2(c.fx - px, c.fz - pz) - c.yaw), -.62, .62); c.steer += (st - c.steer) * Math.min(1, dt * 7); }
    const two = c.spec.track[0] === 0, soft = c.spec.mass > 4000 ? .6 : 1; c.leanP += (clamp(-c.a * .0065 * soft, -.03, .035) - c.leanP) * Math.min(1, dt * 4.5); c.leanR += ((two ? -clamp(Math.atan(c.v * c.yawRate / 9.8), -.5, .5) : clamp(c.v * c.yawRate * .0075, -.05, .05)) - c.leanR) * Math.min(1, dt * 4);
    // help for those who stand in the middle of a junction and look at each other
    const stuck = c.v < .15 && c.block >= 0 && (net.kind[c.lane] === 1 || c.s + c.tail < 0 && c.prev >= 0 && net.kind[c.prev] === 1); c.stuck = stuck ? c.stuck + dt : 0; if (c.ghost > 0) c.ghost -= dt; else if (jammed(c)) { c.ghost = 2.5; this.count.ghost++; } else if (c.stuck > 7 + (c.id % 5) && (c.block === 4 || c.block === 0 && c.wasGap < 1.1)) { c.ghost = 3; c.stuck = 0; this.count.ghost++; }
  }
  /** over into the lane beside */
  private shift(c: Car, n: number) { const net = this.net, p = net.project(n, c.fx, c.fz), s = p.s - c.wb / 2, lat = p.lat; if (s < 0) { c.turnSig = 0; return; } c.old = c.lane; c.oldS = c.s - s; c.oldLat = (lat < 0 ? 1 : -1) * Math.abs(lat - c.lat); c.lane = n; c.s = s; c.lat = lat; c.latTo = 0; c.path = [n]; c.go.length = 0; c.prev = net.from[n]; if (net.ps[n + 1] === net.ps[n]) c.prev = -1; c.task = null; c.sigT = Math.max(c.sigT, 1.6); this.count.changes++; this.extend(c, 90); }

  // ------------------------------------------------------------------ crashes
  /** somebody ran into c: at a world point, in direction n (unit), closing at v m/s */
  strike(c: Car, x: number, z: number, nx: number, nz: number, v: number, mass: number) {
    const dv = v * 1.1 * mass / (mass + c.spec.mass); if (c.mode !== 'loose') { if (dv < .7 || c.siren && v < 4.5 /* (squeezing by he touches somebody: he goes on) */) { if (this.t - c.honkAt > 2) { c.honkAt = this.t; this.w.say('horn', c, .8); } c.gawk = 3; return; } this.release(c); } const r = c.rig!; r.push(x, z, nx, nz, dv * r.mass * .92); r.hurt += dv > .9 ? dv : 0; if (v < 1 || this.t - c.hitAt < .22 && v < 6) return; /* (being pushed along is one crash, not fifty) */ c.hitAt = this.t; this.count.crash++; this.w.say('crash', c, { x, z, nx, nz, v });
  }
  /** nobody steers it any more */
  private release(c: Car) { const s = Math.sin(c.yaw), z = Math.cos(c.yaw), r = c.rig ??= new Rigid(0, 0, 0, 0, c.hl, c.hw, c.spec.mass); r.hurt = 0; r.x = c.x + s * c.spec.ahead; r.z = c.z + z * c.spec.ahead; r.y = c.y; r.yaw = c.yaw; r.vx = s * c.v; r.vz = z * c.v; r.w = c.yawRate; r.still = 0; r.brake = .9; c.mode = 'loose'; c.shockT = 0; c.out = false; c.task = null; c.pass = null; c.changeTo = -1; c.old = -1; c.go.length = 0; c.a = 0; c.turnSig = 0; }
  private slide(c: Car, dt: number) {
    const r = c.rig!, G = this.w.ground; r.step(dt, .82 * (1 - .3 * Math.min(1, this.w.rain)), this.w.walls, (x, z, nx, nz, v) => { r.hurt += v * .6; this.w.say('crash', c, { x, z, nx, nz, v }); }); const s = Math.sin(r.yaw), z = Math.cos(r.yaw); if (G && (r.still === 0 || c.shockT < .5)) { const f = G(r.x + s * c.wb / 2, r.z + z * c.wb / 2, r.y + .4), b = G(r.x - s * c.wb / 2, r.z - z * c.wb / 2, r.y + .4); r.y += ((f + b) / 2 - r.y) * Math.min(1, dt * 14); c.pitch += (-Math.atan2(f - b, c.wb) - c.pitch) * Math.min(1, dt * 8); }
    c.x = r.x - s * c.spec.ahead; c.z = r.z - z * c.spec.ahead; c.y = r.y; c.yaw = r.yaw; const along = r.vx * s + r.vz * z, across = r.vx * z - r.vz * s; c.v = Math.abs(along); c.leanR += (clamp(-across * .012, -.07, .07) - c.leanR) * Math.min(1, dt * 6); c.leanP += (clamp(along * .004, -.03, .03) - c.leanP) * Math.min(1, dt * 6); c.brakeLamp = true; c.steer *= 1 - dt;
    if (r.still > 0) c.shockT += dt; else c.shockT = Math.min(c.shockT, .4); c.hazard = c.shockT > 1.4;
    if (c.shockT > 2.4 && !c.out && r.hurt > 1.2 && c.mode === 'loose') { c.out = true; c.mode = 'shock'; this.w.say('driver_out', c); } const stay = r.hurt > 9 ? 1e9 : c.out ? 17 + c.temper * 9 : 4; if (c.shockT > stay && this.again(c)) return; if (c.shockT > 30 && (c.far > 90 && this.w.hidden(c.x, c.y, c.z) || r.hurt > 9 && c.shockT > 40 && c.far > 22 && !(this.w.seen?.(c.x, c.y, c.z) ?? true))) c.dead = true; /* (a wreck is towed away as soon as nobody looks) */
  }
  /** back into the traffic from where it stands, if a lane is near and it looks the right way */
  private again(c: Car): boolean {
    const net = this.net; let bl = -1, bd = 4.2, bs = 0, blat = 0; const hx = Math.sin(c.yaw), hz = Math.cos(c.yaw), ax = c.x + hx * c.wb / 2, az = c.z + hz * c.wb / 2; net.near(ax, az, 6, (l) => { if (net.kind[l] !== 0) return; const p = net.project(l, ax, az); if (p.s < c.wb / 2 + 1 || p.s > net.len[l] - 8 || Math.abs(p.y - c.y) > 2 || p.fx * hx + p.fz * hz < .72) return; if (p.d < bd) { bd = p.d; bl = l; bs = p.s; blat = p.lat; } });
    if (bl < 0) { c.shockT -= 6; return false; } c.lane = bl; c.s = bs - c.wb / 2; c.lat = blat; if (!this.clearBehind(c, 30)) { c.shockT -= 1; return false; } this.w.say('driver_in', c); this.join(c, ax, az); return true;
  }
  /** the body goes on from where it is: front axle at ax, az */
  private join(c: Car, ax: number, az: number) { c.fx = ax; c.fz = az; c.fy = c.y; c.ry = c.y; c.rx = ax - Math.sin(c.yaw) * c.wb; c.rz = az - Math.cos(c.yaw) * c.wb; c.age = Math.max(c.age, 1); c.mode = 'drive'; c.hazard = false; c.v = 0; c.a = 0; c.latTo = 0; c.latV = 0; c.path = [c.lane]; c.prev = this.net.from[c.lane]; c.old = -1; c.go.length = 0; c.turnSig = c.lat > 0 ? -1 : 1; c.sigT = 3; c.still = 0; c.leanP = c.leanR = 0; c.exit = Math.abs(c.lat) > 1; this.extend(c, 80); }
  /** set by the parked cars: wakes the one this rigid runs into */ wake: ((r: Rigid) => void) | null = null;
  /** cars without a driver at the wheel run into others */
  private bump(dt: number) {
    void dt; const R: { r: Rigid; c: Car | null; b: any }[] = []; for (const c of this.cars) if (c.mode === 'loose' && c.rig!.still === 0) R.push({ r: c.rig!, c, b: null }); for (const b of this.loose) if (b.rig.still === 0) R.push({ r: b.rig, c: null, b }); if (!R.length) return; const k = this.k;
    for (const { r, c, b } of R) { this.wake?.(r); /* (a parked car is no body of its own until something touches it: struck cars slid right into them) */
      for (const o of this.cars) { if (o === c || Math.abs(o.x - r.x) > 14 || Math.abs(o.z - r.z) > 14 || Math.abs(o.y - r.y) > 2) continue; if (o.mode === 'drive') { const box = { x: o.x + Math.sin(o.yaw) * o.spec.ahead, z: o.z + Math.cos(o.yaw) * o.spec.ahead, yaw: o.yaw, hl: o.hl, hw: o.hw }; if (!touch(r, box, k)) continue; const v = r.at(k.x, k.z, k.nx, k.nz) - (Math.sin(o.yaw) * o.v * k.nx + Math.cos(o.yaw) * o.v * k.nz); if (v < .5) { r.x -= k.nx * k.depth; r.z -= k.nz * k.depth; continue; } this.release(o); } else if (!touch(r, o.rig!, k)) continue; const v = clash(r, o.rig!, k); if (v > .8) { r.hurt += v / 2; o.rig!.hurt += v / 2; const q = 1.6 / (r.mass + o.rig!.mass); this.w.say('crash', o, { x: k.x, z: k.z, nx: k.nx, nz: k.nz, v, own: Math.min(1, q * r.mass) }); if (c) this.w.say('crash', c, { x: k.x, z: k.z, nx: -k.nx, nz: -k.nz, v, own: Math.min(1, q * o.rig!.mass) }); else b.hit(k.x, k.z, -k.nx, -k.nz, v); } }
      for (const o of this.loose) if (o !== b && !o.rig.dead && Math.abs(o.rig.x - r.x) < 14 && Math.abs(o.rig.z - r.z) < 14 && touch(r, o.rig, k)) { const v = clash(r, o.rig, k); if (v > .8) { o.hit(k.x, k.z, k.nx, k.nz, v); if (c) this.w.say('crash', c, { x: k.x, z: k.z, nx: -k.nx, nz: -k.nz, v, own: .65 }); } }
    }
  }
  /** horn or flashed lamps from behind: those ahead make room */
  private makeRoom(o: Car) { const net = this.net; o.aside = 4 + o.rnd() * 2; const r = net.right[o.lane]; if (r >= 0 && o.changeTo < 0 && o.old < 0 && this.slot(o, r)) { o.changeTo = r; o.change = .5; o.turnSig = 1; o.sigT = 3; } else if (!o.pass && !o.task) { o.latTo = Math.max(.3, net.width[o.lane] / 2 - o.hw + .25); o.turnSig = 1; o.sigT = 2.5; } }
  hoot(x: number, z: number, yaw: number, siren = false) { const s = Math.sin(yaw), c = Math.cos(yaw); for (const o of this.cars) { if (o.mode !== 'drive') continue; const dx = o.x - x, dz = o.z - z, l = dx * s + dz * c, w = Math.abs(dx * c - dz * s); if (siren && l > 3 && l < 60 && w < 8 && Math.cos(o.yaw - yaw) < -.8 && !o.siren && !o.task && !o.pass) { /* those who come the other way pull over and all but stop */ o.aside = o.halt = 2.2; o.latTo = Math.max(.3, this.net.width[o.lane] / 2 - o.hw + .3); continue; } if (l < 3 || l > (siren ? 75 : 45) || w > (siren ? 5 : 2.4) || Math.cos(o.yaw - yaw) < .7 || o.aside > 0 || o.siren) continue; if (!siren && o.rnd() > .82) { if (o.temper > .6) this.w.say('horn', o, .4); continue; } this.makeRoom(o);  } }

  // ------------------------------------------------------------------ enough cars around, not too many
  /** lanes around whose crossings nobody has looked at yet. Asked for by a street full of cars at once they took 10 to 35 ms; so they are gone through beforehand, a little a frame */ private todo: number[] = [];
  private people(dt: number) {
    const F = this.w.focus, net = this.net; for (const t0 = performance.now(); this.todo.length && performance.now() - t0 < .6;) net.conflicts(this.todo.pop()!); for (const c of this.cars) { if (c.wide > 0) { if (((c.wide -= dt) <= 0 || net.kind[c.lane] === 1 || net.len[c.lane] - c.s < 12) && !c.pass && !c.task) { c.latTo = 0; c.wide = 0; } continue; } if (c.aside <= 0 && !c.pass && !c.task) { if (c.small) c.latTo = net.kind[c.lane] === 0 && net.right[c.lane] < 0 ? Math.max(0, net.width[c.lane] / 2 - c.hw - .28) : 0; else if (c.latTo > 0) c.latTo = 0; } }
    // a jam does not grow for ever: whoever has stood long and is not seen is gone, and fewer come
    if ((this.jamT -= dt) < 0) { this.jamT = 3; let n = 0; for (const c of this.cars) if (c.still > 40) { n++; if (c.still > 70 && c.far > 60 && !c.task && this.w.hidden(c.x, c.y, c.z)) c.dead = true; } const j = n / (this.cars.length || 1); this.ease = clamp(this.ease + (j > .16 ? -.04 : .02), .7, 1); }
    { const P = this.w.player; if (P) { const far = Math.hypot(P.x - this.lastP[0], P.z - this.lastP[1]); this.lastP = [P.x, P.z]; if (far > 60 && far < 1e6 && Math.hypot(P.x - this.ringAt[0], P.z - this.ringAt[1]) < 260 && this.ahead(150) < 3) this.company(); } } /* (set down somewhere else: while the picture is still dark) */
    this.ringT -= dt; const jump = Math.hypot(F.x - this.ringAt[0], F.z - this.ringAt[1]); if (jump > 260) { for (const c of this.cars) c.dead = true; for (const c of this.cars) this.w.say('gone', c); this.cars.length = 0; this.measure(); this.countMine(); this.fill(true); return; } if (this.ringT < 0 && (jump > 45 || this.ringT < -8)) this.measure();
    for (const c of this.cars) { if (c.call > 1e3 && c.far < this.reach + 130) continue; /* (on its way to somebody) */ if (c.far > this.reach + 130 || (c.far > this.reach + 40 || this.cars.length > this.want + 8 && c.far > 170) && this.w.hidden(c.x, c.y, c.z)) c.dead = true; if (net.loop[c.lane] && c.far > 60 && this.w.hidden(c.x, c.y, c.z)) c.dead = true; }
    if ((this.mineT -= dt) < 0) { this.mineT = .4; this.countMine(); // the player has turned into another street: the cars that nobody sees make room for some there
      if (this.mine >= 0 && this.mineHas < this.mineWant * .85 && this.cars.length >= this.want * this.ease - 2) { let n = 1; for (const c of this.cars) if (c.far > 95 && !c.siren && !c.task?.at && net.road[c.lane] !== this.mine && this.w.hidden(c.x, c.y, c.z)) { c.dead = true; if (--n < 0) break; } } }
    for (let i = Math.min(8, Math.round(this.want * this.ease) - this.cars.length); i > 0; i--) this.birth(false);
  }
  private countMine() { let n = 0; for (const c of this.cars) if (this.net.road[c.lane] === this.mine && this.net.kind[c.lane] === 0 && !c.dead) n++; this.mineHas = n; }
  /** a police car with its blue light comes from somewhere near, unseen, and hurries past the player */
  dispatch(): Car | null { if (!this.w.player) return null; const net = this.net, F = this.w.focus, o = this.o, L: { l: number; s: number; q: number }[] = []; net.near(F.x, F.z, 260, (l) => { if (net.kind[l] || net.cls[l] === 5 || net.knot[l] || !net.free[l] || net.len[l] < 20) return; const s = net.len[l] * (.2 + this.rnd() * .5); net.at(l, s, o); const dx = F.x - o.x, dz = F.z - o.z, d = Math.hypot(dx, dz); if (d < 75 || d > 260 || !this.w.hidden(o.x, o.y, o.z)) return; const to = (dx * o.fx + dz * o.fz) / d; if (to < .1) return; L.push({ l, s, q: to * 1.5 - d / 260 + (net.road[l] === this.mine ? 1 : 0) }); }); L.sort((a, b) => b.q - a.q);
    for (const { l, s } of L.slice(0, 12)) { net.at(l, s, o); const sp = this.w.spec('police'); let ok = true; for (const c of this.cars) if (Math.hypot(c.x - o.x, c.z - o.z) < 9 + c.v) ok = false; if (!ok) continue; const c = new Car(++this.ids, 'police', sp, Math.floor(this.rnd() * 1e9)); c.lane = l; c.s = s; c.path = [l]; c.prev = net.ps[l + 1] > net.ps[l] ? net.px[net.ps[l]] : -1; c.v = net.limit(l, s); c.x = o.x; c.y = o.y; c.z = o.z; c.yaw = Math.atan2(o.fx, o.fz); c.siren = true; c.call = 26 + this.rnd() * 14; this.extend(c, 90); this.cars.push(c); this.count.made++; this.w.say('new', c); return c; } return null; }
  /** With blue light he does not queue. Four times a second he looks at the road ahead as it is: for every way through (metres right of his lane's middle, over to the other side of the road) how far it is free of cars, people, posts and
   *  parked cars, and takes the best. Lamps ahead of him turn green, the others wait at the corner or pull over, and cars that stand in his way where nobody looks are gone */
  private blue(c: Car, dt: number) {
    const net = this.net, v = c.v, o = this.o, W = this.w; c.gawk = c.aside = 0; c.beg = -1; c.pass = null; c.changeTo = -1; c.wait = 0; if ((c.runT -= dt) < 0) {
      c.runT = .22; const L: { x: number; z: number; s: number; c: number; hl: number; hw: number; vx: number; vz: number }[] = [], sx = Math.sin(c.yaw), sz = Math.cos(c.yaw), add = (x: number, y: number, z: number, yaw: number, hl: number, hw: number, vx: number, vz: number) => { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < 2500 && dx * sx + dz * sz > -4 && Math.abs(y - c.y) < 3) L.push({ x, z, s: Math.sin(yaw), c: Math.cos(yaw), hl, hw, vx, vz }); };
      for (const q of this.cars) { if (q === c) continue; if (q.still > 1.5 && q.far > 28 && !q.siren && (c.path.includes(q.lane) || Math.hypot(q.x - c.x, q.z - c.z) < 40) && W.hidden(q.x, q.y, q.z)) { q.dead = true; continue; } const S = Math.sin(q.yaw), C = Math.cos(q.yaw); add(q.x + S * q.spec.ahead, q.y, q.z + C * q.spec.ahead, q.yaw, q.hl, q.hw, S * q.v, C * q.v); } for (const b of this.loose) if (!b.rig.dead) add(b.rig.x, b.rig.y, b.rig.z, b.rig.yaw, b.rig.hl, b.rig.hw, 0, 0); if (W.player) add(W.player.x, W.player.y, W.player.z, W.player.yaw, W.player.hl + .25, W.player.hw + .25, W.player.vx, W.player.vz); for (const q of W.people) add(q.x, q.y, q.z, 0, q.hl + .15, q.hw + .15, q.vx, q.vz);
      let best = -1e9; c.run = 0; c.swingOk = false; for (let e = -2, k = c.lat; e < 18; e++, k = 4 - e * .7) { /* first straight on, then a little to the left, then all ways */ if (e === -1) k = c.lat - 1.5; const R = c.hw + (e === -2 ? .05 : .16); let run = 40; for (let d = 1.2; d < 40; d += 1.8) {
        const go = Math.max(0, d - v * .32) * .38, /* (he needs a moment to swing over) */ la = c.lat + clamp(k - c.lat, -go, go); let s = c.s + c.nose - 1 + d, i = 0; while (s > net.len[c.path[i]] && i + 1 < c.path.length) s -= net.len[c.path[i++]]; net.at(c.path[i], s, o, la); const x = o.x, z = o.z, t = d / Math.max(5, v); let hit = Math.abs(la) > net.width[c.path[i]] / 2 - R && net.kind[c.path[i]] === 0 && !!W.open && !W.open(x, o.y, z, R);
        for (let j = 0; j < L.length && !hit; j++) { const q = L[j], dx = x - q.x - q.vx * t, dz = z - q.z - q.vz * t; if (Math.abs(dx * q.s + dz * q.c) < q.hl + R && Math.abs(dx * q.c - dz * q.s) < q.hw + R) hit = true; } if (hit) { run = d - 1.2; break; } } if (e < 0) { if (e === -2) c.now = run; else c.swingOk = run > 11; continue; }
        const q = run - Math.abs(k - c.lat) * .8 - Math.abs(k) * (c.call < 3 ? 3 : .5); if (q > best) { best = q; c.run = run; c.latTo = k; } }
      // the lamps on his way
      let d = -c.s; for (const l of c.path) { d += net.len[l]; if (d > 140) break; const g = net.sig[l]; if (g < 0 || net.light(g, this.t) === GREEN) continue; const i = net.signalOf(g); if (i < 0) continue; const p = net.phase(i, this.t), on = p.cycle[p.k][1]; if (on.length && !on.includes(g) && p.at > 2 && p.left > .3) net.hasten(i, p.left); }
    }
    let v0 = Math.min(19, net.limit(c.lane, c.s + c.wb / 2) * 1.5 + 2) * (1 - .14 * Math.min(1, W.rain)), base = 0; if (Math.abs(c.latTo - c.lat) > .8) v0 = Math.min(v0, 10); if (Math.abs(c.lat) > 2) v0 = Math.min(v0, 13);
    for (let i = 0; i < c.path.length; i++) { const l = c.path[i], d = base - c.s - c.nose; if (d > 60) break; if (i) { if (net.gate[l] && d < 40 && !c.go.includes(l)) c.go.push(l); const vn = net.vp[net.ls[l]] * 1.15; if (d > -c.len) v0 = Math.min(v0, Math.sqrt(vn * vn + 2 * 3 * Math.max(0, d))); if (net.sig[c.path[i - 1]] >= 0 && net.light(net.sig[c.path[i - 1]], this.t) !== GREEN) v0 = Math.min(v0, Math.sqrt(49 + 2 * 3 * Math.max(0, d))); } base += net.len[l]; }
    v0 = Math.min(v0, Math.sqrt(2 * 3.6 * Math.max(0, c.run - 1.1)), Math.max(c.now < 1 ? 1.2 : 3.4, Math.sqrt(2 * 3.6 * Math.max(0, c.now - 1)))); const k = c.task; if (k && !k.at) { let b = 0, on = false; for (const l of c.path) { if (l === k.lane) { on = true; break; } b += net.len[l]; } const d = on ? b + k.s - c.s - c.nose : -1; if (d < .4 || c.run < 2 && v < .4 && (d < 9 || d < 26 && c.still > 3.5)) k.at = true; else { v0 = Math.min(v0, Math.sqrt(2 * 3.4 * d)); if (d < 8 && c.swingOk) c.latTo = Math.min(c.latTo, c.lat - 1.6); /* (he puts it across the lane) */ } }
    const a = k?.at ? -6 : clamp((v0 - v) * 2.2, -8, 3.6); if (v < .3) c.still += dt; else c.still = 0; c.a += (a - c.a) * Math.min(1, a < c.a - 2 ? 1 : .6); c.brakeLamp = c.a < -.75 || v < .25; c.block = c.run < 3 ? 0 : -1; c.by = null; c.wasGap = c.run; c.turnSig = 0;
    if ((c.hootT -= dt) < 0) { c.hootT = .8; if (!k?.at) this.hoot(c.x, c.z, c.yaw, true); } c.call -= dt; if (c.call <= 0 && Math.abs(c.lat) < 1.6 || c.call < -14) { /* (not in the middle of the other side of the road) */ c.siren = false; c.call = 0; c.latTo = 0; }
  }
  /** a police car on its way to somebody who lies there: begins unseen one or two streets back, where the way is shortest and least full, stops short of him across the lane. life/rescue.ts calls it and sends it away again */
  attend(x: number, y: number, z: number, far: boolean): Car | null {
    const net = this.net, o = this.o, ends: { l: number; s: number; d: number }[] = []; for (const r of [17, 32, 50]) { /* (in the middle of a big crossing the lanes are further off) */ net.near(x, z, r, (l) => { if (net.kind[l] || net.knot[l] || net.loop[l] || net.len[l] < 9) return; const p = net.project(l, x, z); if (Math.abs(p.y - y) > 3 || p.d > r || p.s < 1 || p.s > net.len[l] + r * .55 /* (its line goes on beyond its end) */) return; ends.push({ l, s: Math.min(p.s, net.len[l] + 4), d: p.d }); }); if (ends.length) break; } if (!ends.length) return null; let best = 1e9, at: { path: number[]; s: number; e: { l: number; s: number } } | null = null;
    for (const e of ends) for (let n = 0; n < 12; n++) { const path = [e.l]; let dist = e.s, l = e.l, cost = e.d * .25 + this.full(l) * 5, first = true; for (const q of this.cars) if (q.lane === e.l && q.still > 1 && q.s < e.s && q.s > e.s - 32) cost += 3.5; /* (rather a lane where nobody stands before him) */
      while (dist < 330 && path.length < 20) { if (!first) { let to = -1, q = 9; for (let k = net.ps[l]; k < net.ps[l + 1]; k++) { const m = net.px[k], b = Math.abs(net.bend[m]) + this.rnd() * 1.3; if (!path.includes(m) && !net.loop[m] && !net.knot[m] && b < q) { q = b; to = m; } } if (to < 0) break; path.unshift(to); l = to; dist += net.len[l]; cost += Math.abs(net.bend[l]) * 1.2 + (net.kind[l] ? 0 : this.full(l) * net.len[l] / 14); } first = false; if (net.kind[l]) continue;
        for (let s = net.len[l] - 7; s > 4; s -= 14) { const back = dist - s; if (back < (far ? 60 : 75)) continue; const c = cost + back / 8; if (c >= best) break; net.at(l, s, o); if (!this.w.hidden(o.x, o.y, o.z) && !(far && Math.hypot(o.x - x, o.z - z) > 110) || this.cars.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 9 + (q.lane === l && q.s < s ? q.v : 0))) continue; best = c; at = { path: path.slice(), s, e }; break; } if (at && best < cost + dist / 8) break; } }
    if (!at) return null; const { path, s, e } = at, l = path[0]; net.at(l, s, o); const c = new Car(++this.ids, 'police', this.w.spec('police'), Math.floor(this.rnd() * 1e9)); c.lane = l; c.s = s; c.path = path; c.prev = net.ps[l + 1] > net.ps[l] ? net.px[net.ps[l]] : -1; c.v = Math.min(13, net.limit(l, s)); c.x = o.x; c.y = o.y; c.z = o.z; c.yaw = Math.atan2(o.fx, o.fz); c.siren = true; c.call = 1e6; c.task = { sort: 'stand', lane: e.l, s: clamp(e.s - 7, Math.min(5, net.len[e.l] * .5), net.len[e.l] - 3), left: 1e6, at: false }; this.cars.push(c); this.count.made++; this.w.say('new', c); return c;
  }
  /** it stands and gets no further where nobody looks: on to the next free place on its way that is hidden too */
  hop(c: Car): boolean { const net = this.net, o = this.o; if (!this.w.hidden(c.x, c.y, c.z)) return false; let i = 0, s = c.s + 12; for (let n = 0; n < 14; n++, s += 9) { while (s > net.len[c.path[i]]) { s -= net.len[c.path[i]]; if (++i >= c.path.length) return false; } const l = c.path[i]; if (c.task && l === c.task.lane && s > c.task.s - 6) return false; if (net.kind[l] || s < 4) continue; net.at(l, s, o); if (!this.w.hidden(o.x, o.y, o.z) || this.cars.some((q) => q !== c && Math.hypot(q.x - o.x, q.z - o.z) < 8)) continue; c.path = c.path.slice(i); c.lane = l; c.s = s; c.lat = c.latTo = c.latV = 0; c.prev = net.from[l]; c.old = -1; c.go.length = 0; c.age = 0; c.still = 0; c.v = 5; c.runT = 0; return true; } return false; }
  /** the lanes around the player and how many cars belong there now */
  private measure() {
    const F = this.w.focus, net = this.net, lead = 3.5, x = F.x + clamp(F.vx * lead, -170, 170), z = F.z + clamp(F.vz * lead, -170, 170), h = this.w.hour, hr = HOURS[Math.floor(h) % 24] * (1 - h % 1) + HOURS[(Math.floor(h) + 1) % 24] * (h % 1); this.ringAt = [F.x, F.z]; this.ringT = 1; this.ring = []; this.ringW = 0; this.mineRing = []; this.mineW = 0; const o = this.o; let fast = 0, all = 0;
    let mine = -1, near = 14; net.near(F.x, F.z, 14, (l) => { if (net.kind[l] !== 0) return; const p = net.project(l, F.x, F.z); if (p.d < near && Math.abs(p.y - F.y) < 9) { near = p.d; mine = net.streets[net.road[l]] ? net.road[l] : -1; } }); // the street the player is in is the one he looks along: more of the cars belong there
    this.todo.length = 0; net.near(x, z, this.reach - 20, (l) => { if (!net.known(l)) this.todo.push(l); if (net.kind[l] !== 0 || net.len[l] < 9 || net.knot[l] || !net.free[l]) return; net.at(l, net.len[l] / 2, o); const d = Math.hypot(o.x - x, o.z - z); if (d > this.reach - 10 + (net.len[l] > 300 ? net.len[l] / 2 : 0)) return; const open = net.cls[l] === 2 && net.speed[l] > 15 ? .32 : 1, zn = this.w.zone(o.x, o.z), late = h > 20 || h < 4 ? /ocean|south/.test(zn) ? 1.7 : .8 : 1, near = 1.7 - 1.2 * d / this.reach; if (net.speed[l] > 15) fast += 1; all++;
      if (net.road[l] === mine && mine >= 0) { const q = net.len[l] / OWN[net.cls[l]] * clamp(hr * late, .22, 1.15) * clamp(ZONE[zn] ?? .8, .45, 1.15) * (d < 260 ? 1 : .6) * (zn === 'key_largo' && net.cls[l] >= 4 ? .3 : 1); this.mineRing.push({ l, w: q }); this.mineW += q; return; }
      const q = net.len[l] / PER[net.cls[l]] * (ZONE[zn] ?? .8) * open * hr * late * (net.cls[l] === 5 ? .5 : 1) * near * (zn === 'key_largo' && net.cls[l] >= 4 ? .3 : 1); this.ring.push({ l, w: q }); this.ringW += q; }); this.reach = 460 + 170 * fast / (all || 1); /* (on open roads one sees and drives farther) */
    this.mine = mine; this.mineWant = Math.min(this.mineW, this.max * (.46 + .16 * fast / (all || 1))); this.want = Math.round(clamp(this.mineWant + this.ringW, Math.min(8, this.ring.length / 4), this.max));
  }
  /** puts one car somewhere unseen (or anywhere, when the place has just been entered) */
  private birth(any: boolean): boolean {
    const own = this.mineW > 0 && this.mineHas < this.mineWant && (this.rnd() < .7 || !this.ring.length || this.cars.length - this.mineHas > this.ringW + 3), R = own ? this.mineRing : this.ring; if (!R.length) return false; const net = this.net, r = this.rnd, o = this.o; const F = this.w.focus; let l = -1, L = 0, s = 0, d = 0; for (let n = own ? 6 : 1; n > 0; n--) { /* (long lanes reach far beyond the circle: a few tries for a place that will do) */ let x = r() * (own ? this.mineW : this.ringW); l = -1; for (const q of R) if ((x -= q.w) < 0) { l = q.l; break; } if (l < 0) return false; L = net.len[l]; s = 3.5 + r() * (L - 7); net.at(l, s, o); d = Math.hypot(o.x - F.x, o.z - F.z); if (d < this.reach && (any || d > 60 && this.w.hidden(o.x, o.y, o.z))) break; }
    if (!any && (d < 60 || !this.w.hidden(o.x, o.y, o.z))) return false; if (any && d < 12 || d > this.reach) return false; const zn = this.w.zone(o.x, o.z), type = this.w.pick(r(), zn, o.x, o.z); if (type === 'bus' && net.cls[l] > 3 || isSmall(type) && (net.cls[l] < 2 || net.speed[l] > 17 || net.right[l] >= 0 && net.kind[net.right[l]] === 0)) return false; if (!any && !own && d > this.reach * .55 && (o.x - F.x) * o.fx + (o.z - F.z) * o.fz > 0 && r() < .85) return false; /* (far off, only those who come this way are worth making) */ const sp = this.w.spec(type); if (!sp || sp.length > L) return false; for (const e of this.ent[l] ?? []) if (e.s0 < s + sp.length / 2 + 5 + e.hw && e.s1 > s - sp.length / 2 - 7 - e.v) return false; for (const c of this.cars) if (Math.hypot(c.x - o.x, c.z - o.z) < (sp.length + c.len) / 2 + 3 + c.v * 1.4 && Math.abs(c.y - o.y) < 3) return false; if (!any) for (const c of this.cars) if (c.still > 45 && Math.abs(c.x - o.x) < 95 && Math.abs(c.z - o.z) < 95) return false; /* (not into a jam) */ const P = this.w.player; if (P && Math.hypot(P.x - o.x, P.z - o.z) < 14) return false;
    const c = this.seat(type, l, s, net.limit(l, s) * (any ? .5 : .75)); if (own && !any && P) { const pv = Math.hypot(P.vx, P.vz); if (pv > 13 && (P.vx * o.fx + P.vz * o.fz) / pv > .6) { const ahead = (o.x - P.x) * P.vx + (o.z - P.z) * P.vz > 0; c.fast = ahead ? .68 + r() * .16 : 1.12 + r() * .24; c.v = net.limit(l, s) * c.fast; } } /* (on a fast road: slower ones ahead to be overtaken, quicker ones from behind) */ if (own) this.mineHas++; return true;
  }
  /** a whole street scene at once, then `warm` seconds of life so that queues stand at the lights */
  fill(warm: boolean) { this.enter(); for (let i = 0; i < this.want * 20 && this.cars.length < this.want; i++) this.birth(true); if (!warm) return; const keep = this.w.hidden, say = this.w.say; this.w.say = (w, c, d) => { if (w === 'gone' || w === 'new') say(w, c, d); }; this.w.hidden = () => true; const n = this.want; for (let i = 0; i < 260; i++) { this.t += .07; this.tick++; if (i % 12 === 0) this.countMine(); this.enter(); for (const c of this.cars) if (c.mode === 'drive') this.mind(c, .07); for (const c of this.cars) if (c.mode === 'drive') this.roll(c, .07); for (let q = 0; q < 5 && this.cars.length < n; q++) this.birth(true); for (let k = this.cars.length - 1; k >= 0; k--) if (this.cars[k].dead) { say('gone', this.cars[k]); this.cars[k] = this.cars[this.cars.length - 1]; this.cars.pop(); } } this.w.say = say; this.w.hidden = keep; this.enter(); this.company(); }
  /** the lane the player drives in (or beside), and where on it */
  private under(): { l: number; s: number } | null { const P = this.w.player; if (!P) return null; const net = this.net, sx = Math.sin(P.yaw), sz = Math.cos(P.yaw); let best = 4.5, l = -1, s = 0; net.near(P.x, P.z, 6, (m) => { const p = net.project(m, P.x, P.z); if (p.d < best && p.fx * sx + p.fz * sz > .6 && Math.abs(p.y - P.y) < 6) { best = p.d; l = m; s = p.s; } }); return l < 0 ? null : { l, s }; }
  /** how many drive ahead of the player on his own way within so many metres */
  ahead(far = 170): number { const P = this.w.player; if (!P) return 9; const sx = Math.sin(P.yaw), sz = Math.cos(P.yaw); let n = 0; for (const c of this.cars) { const dx = c.x - P.x, dz = c.z - P.z, l = dx * sx + dz * sz; if (l > 8 && l < far && Math.abs(dx * sz - dz * sx) < 7 && Math.sin(c.yaw) * sx + Math.cos(c.yaw) * sz > .6) n++; } return n; }
  /** whoever arrives somewhere finds others under way in front of him and behind */
  private company() {
    const at = this.under(); if (!at) return; const net = this.net, r = this.rnd, o = this.o, busy = clamp(this.mineWant / 14, .35, 1), one = (l: number, s: number) => { if (net.kind[l] || s < 5 || s > net.len[l] - 9) return; net.at(l, s, o); const type = this.w.pick(r(), this.w.zone(o.x, o.z), o.x, o.z); if (type === 'bus' || isSmall(type)) return; const sp = this.w.spec(type); for (const c of this.cars) if (Math.hypot(c.x - o.x, c.z - o.z) < (sp.length + c.len) / 2 + 5 && Math.abs(c.y - o.y) < 3) return; this.seat(type, l, s, net.limit(l, s) * .8); };
    let d = 24 + r() * 12; for (let l = at.l, s = at.s + d, n = 0; d < 230 && n < 30; n++) { if (s < net.len[l]) { if (r() < busy) { const b = net.left[l] >= 0 && r() < .45 ? net.left[l] : net.right[l] >= 0 && r() < .45 ? net.right[l] : l; one(b, Math.min(s, net.len[b] - 10)); } const g = 19 + r() * 27; d += g; s += g; continue; } s -= net.len[l]; let to = -1, q = 9; for (let k = net.ns[l]; k < net.ns[l + 1]; k++) { const t = net.nx[k]; if (Math.abs(net.bend[t]) < q) { q = Math.abs(net.bend[t]); to = t; } } if (to < 0) break; l = to; }
    for (let l = at.l, s = at.s - 22 - r() * 14, n = 0; n < 3; n++, s -= 24 + r() * 22) { while (s < 0 && net.ps[l + 1] > net.ps[l]) { l = net.px[net.ps[l]]; s += net.len[l]; } if (s > 0 && r() < busy) one(l, s); }
  }
  private seat(type: FleetType, l: number, s: number, v: number): Car { const net = this.net, o = this.o; net.at(l, s, o); const c = new Car(++this.ids, type, this.w.spec(type), Math.floor(this.rnd() * 2147483647)); c.lane = l; c.s = s; c.path = [l]; c.prev = net.ps[l + 1] > net.ps[l] ? net.px[net.ps[l]] : -1; c.v = Math.min(v, Math.sqrt(2 * 1.4 * Math.max(0, net.len[l] - s - c.nose - 1))); c.x = o.x; c.y = o.y; c.z = o.z; c.yaw = Math.atan2(o.fx, o.fz); c.lastTask = this.t - this.rnd() * 25; this.extend(c, 80); this.cars.push(c); this.count.made++; this.put(l, s + c.tail, s + c.nose, c.v, 0, c.hw, c, 0, c); this.w.say('new', c); return c; }
  private lastP = [1e9, 1e9];
  /** a parked car's driver wants to leave: takes the car over if there is a lane and a gap. x, z = the middle between its axles */
  pullOut(type: FleetType, seed: number, x: number, y: number, z: number, yaw: number): Car | null { const c = new Car(++this.ids, type, this.w.spec(type), seed); c.x = x; c.y = y; c.z = z; c.yaw = yaw; c.far = Math.hypot(x - this.w.focus.x, z - this.w.focus.z); if (!this.again2(c)) return null; this.cars.push(c); this.count.made++; return c; }
  private again2(c: Car) { const say = this.w.say; this.w.say = () => {}; const ok = this.again(c); this.w.say = say; return ok; }
  stats() { return { cars: this.cars.length, want: this.want, mine: this.mineHas + '/' + Math.round(this.mineWant), ...this.count }; }
}
/** follows who waits for whom: does it lead back to c? Then the oldest of the ring takes heart */
function jammed(c: Car): boolean { if (c.still < 4 || !c.by || (Math.floor(c.still * 30) & 31)) return false; let o: Car | null = c.by; for (let n = 0; o && n < 9; n++) { if (o === c) return true; if (o.v > .2 || o.id < c.id) return false; o = o.by; } return false; }
