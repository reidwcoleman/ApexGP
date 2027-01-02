/** The whole proving ground, run away from the picture: cars, loose things, machines, the train, drivers, set-piece tests. */
import { DT, Body } from './body.ts'
import { build, prop, type Built } from './build.ts'
import { Car, SPECS } from './car.ts'
import { Ground } from './ground.ts'
import { World, type Ev } from './world.ts'
import { make, turn, SPOTS, CELL, N, RING, MT, type Place } from '../place.ts'
import { HEAD, WH, layout, type Layout } from '../frame.ts'
import type { BodyDef, Input, Solid } from './types.ts'
export type Mode = 'parked' | 'you' | 'chase' | 'flee' | 'ring'
export interface Tune { power: number; spring: number; ride: number; grip: number; tyre: number; tc: boolean; abs: boolean }
export interface Entry { kind: string; col: number; mode: Mode; id: number }
export const TUNE: Tune = { power: 1, spring: 1, ride: 0, grip: 1, tyre: 1, tc: true, abs: true }
const PROPV = 9, MOVV = 12
export const TESTS: { id: string; name: string; note: string; kmh: number }[] = [
  { id: 'front', name: 'Full frontal', note: 'Flat into the wall', kmh: 56 }, { id: 'offset', name: 'Offset frontal', note: '40% of the nose', kmh: 64 }, { id: 'small', name: 'Small overlap', note: '25%: past the rails, into the wheel', kmh: 64 }, { id: 'pole', name: 'Pole', note: 'A steel post, dead centre', kmh: 56 }, { id: 'side', name: 'Side pole', note: 'Sideways, at the driver’s door', kmh: 40 },
  { id: 'tbone', name: 'T-bone', note: 'One car into the flank of another', kmh: 64 }, { id: 'head', name: 'Head-on', note: 'Two cars, half overlapped', kmh: 72 }, { id: 'rear', name: 'Rear-end', note: 'A queue of three', kmh: 80 }, { id: 'roll', name: 'Rollover', note: 'Tripped at speed', kmh: 80 }, { id: 'fast', name: 'Too fast', note: 'The wall, far past any rating', kmh: 200 },
]
export class Host {
  place: Place; w: World; defs: Record<string, Built> = {}; cars: { b: Body; c: Car; e: Entry; lay: Layout; stuck: number; back: number; wp: number; aim: number[] }[] = []; props: Body[] = []; movers: Solid[] = []; me = 0; input: Input = { throttle: 0, brake: 0, steer: 0, hand: 0, gear: 0 }; rate = 1; acc = 0; tune: Tune = { ...TUNE }; trainT = 0; lid!: Solid; hammer!: Solid; lidS = 0; lidT = 0; wall: Solid; wallPeak = 0; wallNow = 0; home = SPOTS[0]; roster = 1; ids = 1; ringPts: number[][]; ms = 0; size = 0
  constructor(defs: Record<string, BodyDef>, place?: Place) {
    this.place = place ?? make(); for (const k in defs) this.defs[k] = build(defs[k]); const w = this.w = new World(new Ground(this.place.h, this.place.s, N, CELL)); for (const b of this.place.blocks) { const s = w.solid(b); if (b.style === 'lid') this.lid = s; if (b.style === 'hammer') this.hammer = s } this.wall = w.solids[0]
    for (let i = 0; i < 6; i++) this.movers.push(w.solid({ x: -2000, y: 2.3, z: -430, hx: 1.5, hy: 1.9, hz: i ? 7.1 : 8.2, moving: true, mu: .4, m: turn(Math.PI / 2, 0, 0) })); this.movers.unshift(this.lid, this.hammer); w.index()
    const pb: Record<string, Built> = {}; for (const [k, x, z, yaw, y] of this.place.props) { const b = new Body(pb[k] ??= build(prop(k).def), w.bodies.length, 'prop'); w.add(b); b.place(x, y + .012, z, yaw); b.asleep = true; this.props.push(b) }
    this.ringPts = this.place.roads[0].pts; w.movers.push((t, dt) => this.machines(t, dt)); w.onStep = b => b.car?.step(w); this.nextId = w.bodies.length
  }
  private nextId: number
  // ---------------------------------------------------------- cars
  spawn(kind: string, mode: Mode, x: number, z: number, yaw: number, y = 0, col = 0, pitch = 0): number {
    const b = new Body(this.defs[kind], this.nextId++ & 1023, 'car'), c = new Car(b, kind); this.w.add(b); const n = this.cars.push({ b, c, e: { kind, col, mode, id: this.ids++ }, lay: layout(b.n, 4), stuck: 0, back: 0, wp: 0, aim: [0, 0] }); this.put(n - 1, x, z, yaw, y, pitch); c.live = mode !== 'parked'; this.apply(c); this.roster++; return n - 1
  }
  teach(kind: string, def: BodyDef) { this.defs[kind] ??= build(def) }
  recolor(c: number) { this.cars[this.me].e = { ...this.cars[this.me].e, col: c } }
  /** another car, somewhere that makes sense for what it will do */
  bring(kind: string, mode: Mode, col: number) { if (this.cars.length > 5) this.remove(this.cars.findIndex((_, i) => i !== this.me)); const q = this.cars[this.me].b, f = q.frame().f, o = q.com, l = Math.hypot(f[0], f[2]) || 1, fx = f[0] / l, fz = f[2] / l; if (mode === 'ring') { const R = this.ringPts; let b = 0, d = 1e9; R.forEach((p, i) => { const e = (p[0] - o[0]) ** 2 + (p[1] - o[2]) ** 2; if (e < d) { d = e; b = i } }); const p = R[(b + 12) % R.length], n = R[(b + 13) % R.length], w = Math.hypot(n[0] - p[0], n[1] - p[1]); this.spawn(kind, mode, p[0] - (n[1] - p[1]) / w * 2.6, p[1] + (n[0] - p[0]) / w * 2.6, Math.atan2(n[0] - p[0], n[1] - p[1]), 0, col); return } const D = mode === 'chase' ? -38 : mode === 'flee' ? 16 : 13, c = this.clear(o[0] + fx * D, o[2] + fz * D); this.spawn(kind, mode, c[0], c[1], mode === 'parked' ? Math.atan2(fx, fz) + Math.PI / 2 : Math.atan2(fx, fz), 0, col) }
  remove(i: number) { const q = this.cars[i]; if (!q) return; this.w.drop(q.b); this.cars.splice(i, 1); if (this.me >= i && this.me > 0) this.me--; if (this.w.grab?.body === q.b) this.w.grab = null; this.roster++ }
  swap(kind: string, col: number) { const q = this.cars[this.me]; const o = q.b.frame().o.slice(), f = q.b.frame().f, yaw = Math.atan2(f[0], f[2]); this.w.drop(q.b); const b = new Body(this.defs[kind], this.nextId++ & 1023, 'car'), c = new Car(b, kind); this.w.add(b); this.cars[this.me] = { ...q, b, c, e: { ...q.e, kind, col }, lay: layout(b.n, 4) }; c.live = true; this.apply(c); this.put(this.me, o[0], o[2], yaw); this.roster++ }
  /** as new, on its wheels */
  put(i: number, x: number, z: number, yaw: number, y = 0, pitch = 0) {
    const { b, c } = this.cars[i], G = this.w.g; let h = -1e9; for (const [u, v] of [[0, 0], [1, 2], [-1, 2], [1, -2], [-1, -2]]) { const X = x + u * Math.cos(yaw) + v * Math.sin(yaw), Z = z - u * Math.sin(yaw) + v * Math.cos(yaw); h = Math.max(h, G.at(X, Z)) } const f = 1.7, hf = G.at(x + Math.sin(yaw) * f, z + Math.cos(yaw) * f), hb = G.at(x - Math.sin(yaw) * f, z - Math.cos(yaw) * f), m = (hf + hb) / 2; if (!y) { pitch = Math.atan2(hf - hb, 2 * f); h = Math.max(m, h - Math.abs(hf - hb) * .5) + .03 } else h += y
    b.place(x, h, z, yaw, pitch); c.reset(); c.calm()
  }
  recover() { const q = this.cars[this.me], f = q.b.frame(), o = f.o, u = this.clear(o[0], o[2]); this.put(this.me, u[0], u[1], Math.atan2(f.f[0], f.f[2])) }
  /** somewhere near that is not inside something */
  private clear(x: number, z: number) { for (let r = 0; r < 24; r += 2) for (let a = 0; a < 6.28; a += .8) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, y = this.w.g.at(X, Z); if (!this.w.solids.some(s => s.on && Math.abs(s.x - X) < s.rad + 2.6 && Math.abs(s.z - Z) < s.rad + 2.6 && s.y - s.rad < y + 2 && inside(s, X, y + .8, Z, 2.5)) && !this.cars.some((q, i) => i !== this.me && Math.hypot(q.b.com[0] - X, q.b.com[2] - Z) < 5)) return [X, Z] } return [x, z] }
  go(id: string) { const s = SPOTS.find(q => q.id === id) ?? SPOTS[0]; this.home = s; this.tidy(); this.put(this.me, s.x, s.z, s.yaw, s.y ?? 0, s.pitch ?? 0); if (s.speed) { const q = this.cars[this.me].b; q.push(Math.sin(s.yaw) * s.speed / 3.6, 0, Math.cos(s.yaw) * s.speed / 3.6) } if (id === 'rail') this.trainT = 1020 / 27 + 180 / 27 - 7 }
  /** loose things back in their places */
  tidy() { this.place.props.forEach(([, x, z, yaw, y], i) => { const b = this.props[i]; b.place(x, y + .012, z, yaw); b.asleep = true }); this.wallPeak = 0 }
  clearOthers() { for (let i = this.cars.length - 1; i >= 0; i--) if (i !== this.me) this.remove(i) }
  apply(c: Car) { const t = this.tune; c.power = t.power; c.springK = t.spring; c.ride = t.ride; c.grip = c.s.grip * t.grip; c.tc = t.tc; c.abs = t.abs; this.w.tyreK = t.tyre }
  setTune(t: Partial<Tune>) { Object.assign(this.tune, t); this.apply(this.cars[this.me].c); for (const q of this.cars) q.b.asleep = false }
  /** a set-piece: where the cars stand and how fast they go */
  test(id: string, other = 'sedan') {
    const t = TESTS.find(q => q.id === id)!, v = t.kmh / 3.6; this.clearOthers(); this.tidy(); this.home = { ...SPOTS[0], id: 'test:' + id }; const me = () => this.cars[this.me].b, L = 1.1 * v + 3.2; const go = (i: number, x: number, z: number, yaw: number, s = v) => { this.put(i, x, z, yaw); const b = this.cars[i].b; b.push(Math.sin(yaw) * s, 0, Math.cos(yaw) * s); this.cars[i].c.calm() }
    const d = this.cars[this.me].b.b.def, nose = d.nose, W = d.W / 2
    if (id === 'front' || id === 'fast') go(this.me, 0, 173.8 - L, 0); else if (id === 'offset') go(this.me, 24.4 - W + .4 * 2 * W, 148.4 - L, 0); else if (id === 'small') go(this.me, 24.4 - W + .25 * 2 * W, 148.4 - L, 0); else if (id === 'pole') go(this.me, -40, 149.8 - L, 0)
    else if (id === 'side') { this.put(this.me, -26.2 , 149.85 - 2.6 - W, -Math.PI / 2); const b = me(); b.push(0, 0, v); for (const w of b.wheels) w.w = 0 }
    else if (id === 'tbone') { go(this.me, 0, 20 - L - nose - .8, 0); this.spawn(other, 'parked', .3, 20, Math.PI / 2, 0, 3) } else if (id === 'head') { go(this.me, .42, 20 - L - nose, 0); const k = this.spawn(other, 'parked', -.42, 20 + L + nose, Math.PI, 0, 3); go(k, -.42, 20 + L + nose, Math.PI) }
    else if (id === 'rear') { go(this.me, 0, 10 - L - nose, 0); this.spawn(other, 'parked', .1, 12.6, 0, 0, 3); this.spawn(other, 'parked', -.1, 19.2, 0, 0, 5) } else if (id === 'roll') { this.put(this.me, -60, 20, Math.PI / 2 - 1.45, 1.1); const b = me(); b.push(v * .9, 2.2, 0); b.turn(0, 0, -5.2) }
  }
  // ---------------------------------------------------------- machines
  private machines(t: number, dt: number) {
    const H = this.hammer, L = 10.8, om = .95, a = 1.08 * Math.cos(om * t), ad = -1.08 * om * Math.sin(om * t); H.x = -120 + Math.sin(a) * L; H.y = 13.25 - Math.cos(a) * L; H.v[0] = Math.cos(a) * L * ad; H.v[1] = Math.sin(a) * L * ad; H.w[2] = ad; const c = Math.cos(a), s = Math.sin(a), m = H.m; m[0] = c; m[1] = s; m[3] = -s; m[4] = c
    const l = this.lid; let v = 0; if (this.lidS === 1) { const F = l.load / dt; v = -.62 * Math.max(.12, 1 - F / 9e5); if (l.y < .80) { this.lidS = 2; this.lidT = 0; v = 0 } } else if (this.lidS === 2) { this.lidT += dt; if (this.lidT > 1.2) this.lidS = 3 } else if (this.lidS === 3) { v = .9; if (l.y > 4.6) { this.lidS = 0; this.lidT = -4; v = 0 } } l.y += v * dt; l.v[1] = v; l.load = 0
    this.trainT += dt; const V = 27, x0 = -1200 + (this.trainT % 92) * V; for (let i = 0; i < 6; i++) { const q = this.movers[2 + i], x = i ? x0 - 9.1 - 7.9 - (i - 1) * 15.4 : x0; q.x = x; q.v[0] = V; q.on = Math.abs(x) < 1015 } this.wallNow = Math.max(this.wallNow, this.wall.load / dt); this.wall.load = 0
  }
  // ---------------------------------------------------------- drivers
  private drive(i: number, dt: number) {
    const q = this.cars[i], { b, c, e } = q; if (i === this.me) { Object.assign(c.in, this.input); c.live = true; return } if (e.mode === 'parked') { c.live = false; return } c.live = true; const f = b.frame(), x = b.com[0], z = b.com[2]; let tx = 0, tz = 0, want = 20
    if (e.mode === 'ring') { const R = this.ringPts, n = R.length; let bd = 1e9, bi = q.wp; for (let k = -6; k < 30; k++) { const j = (q.wp + k + n) % n, d = (R[j][0] - x) ** 2 + (R[j][1] - z) ** 2; if (d < bd) { bd = d; bi = j } } if (bd > 3600) { bi = 0; bd = 1e9; R.forEach((p, j) => { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; bi = j } }) } q.wp = bi; const ah = Math.round(3 + c.speed * .22), p = R[(bi + ah) % n], r = R[(bi + ah + 1) % n], l = Math.hypot(r[0] - p[0], r[1] - p[1]), s = 2.6; tx = p[0] + (r[1] - p[1]) / l * -s; tz = p[1] + (r[0] - p[0]) / l * s; const u = R[(bi + ah + 9) % n], v = R[(bi + ah * 2 + 14) % n], k = Math.abs(wr(Math.atan2(v[0] - u[0], v[1] - u[1]) - Math.atan2(u[0] - p[0], u[1] - p[1]))); want = Math.max(11, 25 - k * 24) }
    else { const m = this.cars[this.me].b, mx = m.com[0], mz = m.com[2], d = Math.hypot(mx - x, mz - z); if (e.mode === 'chase') { const t = Math.min(1.4, d / Math.max(12, c.speed + 6)); tx = mx + m.vel[0] * t; tz = mz + m.vel[2] * t; want = 60 } else { const a = Math.atan2(x - mx, z - mz); tx = x + Math.sin(a) * 40 - x * .05; tz = z + Math.cos(a) * 40 - z * .05; want = d < 90 ? 45 : 6 } }
    const a = Math.atan2(tx - x, tz - z), yaw = Math.atan2(f.f[0], f.f[2]), er = wr(a - yaw), I = c.in; I.hand = 0; I.gear = 0; if (q.back > 0) { q.back -= dt; I.throttle = 0; I.brake = .7; I.steer = er > 0 ? 1 : -1; if (c.speed > 1) I.brake = 1; return } I.steer = Math.max(-1, Math.min(1, -er * 2.1)) / (1 + Math.max(0, c.speed - 9) * .05); want *= 1 - Math.min(.7, Math.abs(er) * .55); const dv = want - c.speed; I.throttle = dv > 0 ? Math.min(1, .25 + dv * .2) : 0; I.brake = dv < -2 && c.speed > 3 ? Math.min(.9, -dv * .12) : 0; if (Math.abs(c.speed) < .8 && I.throttle > .1) { q.stuck += dt; if (q.stuck > 1.6) { q.stuck = 0; q.back = 1.7 } } else q.stuck = Math.max(0, q.stuck - dt)
  }
  // ---------------------------------------------------------- time
  advance(dt: number): Float32Array {
    const t0 = performance.now(); this.acc += dt * this.rate / DT; let n = Math.floor(this.acc); this.acc -= n; if (n > 120) n = 120; const w = this.w, mine = this.cars[this.me]; for (let i = 0; i < this.cars.length; i++) this.drive(i, dt * this.rate)
    if (this.lidS === 0) { const p = mine?.b.com; if (p && Math.abs(p[0] + 120) < 3.6 && Math.abs(p[2] + 60) < 3.2 && Math.abs(mine.c.speed) < 1.2 && p[1] < 3) { this.lidT += dt * this.rate; if (this.lidT > 1) this.lidS = 1 } else this.lidT = Math.min(0, this.lidT + dt * this.rate) }
    for (const q of this.cars) { q.b.work = q.b.scrape = 0 } this.wallNow = 0; if (n) w.step(n); this.wallPeak = Math.max(this.wallPeak, this.wallNow); for (const q of this.cars) if (q.b.gone) { this.put(this.cars.indexOf(q), this.home.x, this.home.z, this.home.yaw) } this.ms += (performance.now() - t0 - this.ms) * .08; return this.write()
  }
  events(): Ev[] { const e = this.w.events; this.w.events = []; return e }
  /** frame: 0 time, 1 cars, 2 mine, 3 movers at, 4 movers, 5 props at, 6 props, 7 roster, 8 wall kN now, 9 wall peak, 10 ms, 11 rate, 12 train at, 13 lid state; then every car's start from 16 */
  write(): Float32Array {
    let o = 64; for (const q of this.cars) o += q.lay.size; const mv = o; o += this.movers.length * MOVV; const pr = o; o += this.props.length * PROPV; const F = new Float32Array(o), fr = this.acc * DT; F.set([this.w.time, this.cars.length, this.me, mv, this.movers.length, pr, this.props.length, this.roster, this.wallNow / 1e3, this.wallPeak / 1e3, this.ms, this.rate, this.movers[2].x, this.lidS]); let a = 64
    this.cars.forEach(({ b, c, lay }, i) => {
      F[16 + i] = a; const p = b.p, v = b.v, n = b.n, na = a + lay.nodes, fu = b.frame(); b.asleep || b.bounds(); F.set([b.com[0] + b.vel[0] * fr, b.com[1] + b.vel[1] * fr, b.com[2] + b.vel[2] * fr, ...b.vel, ...fu.u, ...fu.f, c.speed * 3.6, c.rpm, c.gear, c.in.throttle, c.in.brake, c.steer, c.temp, c.health, c.coolant, c.fuel, c.fire, c.leak, c.g[0] * fu.f[0] + c.g[1] * fu.f[1] + c.g[2] * fu.f[2], c.g[0] * fu.l[0] + c.g[1] * fu.l[1] + c.g[2] * fu.l[2], c.g[0] * fu.u[0] + c.g[1] * fu.u[1] + c.g[2] * fu.u[2], b.peakG], a)
      GL.forEach((k, q) => F[a + 28 + q] = b.glass[k] ?? 0); let br = 0; for (let k = 0; k < b.broken.length; k++) br += b.broken[k]; F[a + 34] = c.live ? 1 : 0; F[a + 35] = br; F[a + 36] = c.on ? 1 : 0; F[a + 38] = b.work; F[a + 39] = b.workAt[0]; F[a + 40] = b.workAt[1]; F[a + 41] = b.workAt[2]; F[a + 42] = b.scrape; F[a + 43] = b.scrapeAt[0]; F[a + 44] = b.scrapeAt[1]; F[a + 45] = b.scrapeAt[2]; F[a + 46] = c.driveOk ? 1 : 0; F[a + 47] = b.asleep ? 1 : 0
      b.wheels.forEach((w, k) => { const e = a + lay.wheels + k * WH, h = w.def.hub, z = w.zw; let zx = 0, zy = 0, zz = 0; for (let q = 0; q < 4; q++) { const s = h[q] * 3; zx += p[s] * z[q]; zy += p[s + 1] * z[q]; zz += p[s + 2] * z[q] } F[e] = w.c[0] + w.v[0] * fr; F[e + 1] = w.c[1] + w.v[1] * fr; F[e + 2] = w.c[2] + w.v[2] * fr; F[e + 3] = w.a[0]; F[e + 4] = w.a[1]; F[e + 5] = w.a[2]; F[e + 6] = w.ang + w.w * fr; F[e + 7] = zx; F[e + 8] = zy; F[e + 9] = zz; F[e + 10] = w.con ? Math.min(.09, w.pen) + (w.flat ? .055 : 0) : w.flat ? .03 : 0; const G = this.w.g; G.at(w.c[0], w.c[2]); F[e + 11] = G.nx; F[e + 12] = G.ny; F[e + 13] = G.nz; F[e + 14] = w.load; F[e + 15] = w.slip; F[e + 16] = w.surf; F[e + 17] = w.flat ? 1 : 0; F[e + 18] = w.off ? 1 : 0; F[e + 19] = w.w * w.r })
      let D = 0; for (let k = 0; k < n; k++) { const j = k * 3; F[na + j] = p[j] + v[j] * fr; F[na + j + 1] = p[j + 1] + v[j + 1] * fr; F[na + j + 2] = p[j + 2] + v[j + 2] * fr; F[a + lay.hurt + k] = b.hurt[k]; D += Math.min(.5, b.hurt[k]) } F[a + 37] = D / n; a += lay.size
    })
    this.movers.forEach((s, i) => { const k = mv + i * MOVV; F[k] = s.x + s.v[0] * fr; F[k + 1] = s.y + s.v[1] * fr; F[k + 2] = s.z + s.v[2] * fr; for (let q = 0; q < 9; q++) F[k + 3 + q] = s.m[q] }); this.props.forEach((b, i) => { b.asleep || b.bounds(); fit(b, F, pr + i * PROPV); F[pr + i * PROPV + 7] = b.asleep ? 0 : 1; F[pr + i * PROPV + 8] = b.work }); return F
  }
  /** how much shorter the nose is, and what is left of the cabin's length and height */
  private shape(b: Body) { const n = b.b.def.names, P = b.b.P, p = b.p, k = (s: string) => n.indexOf(s), d = (i: number, j: number, Q: Float64Array) => Math.hypot(Q[i * 3] - Q[j * 3], Q[i * 3 + 1] - Q[j * 3 + 1], Q[i * 3 + 2] - Q[j * 3 + 2]), q = (a: string, c: string) => d(k(a), k(c), p) / d(k(a), k(c), P); const nose = [['bFb1', 'fw1'], ['bFb2', 'fw1'], ['bFb0', 'fw2'], ['bFb3', 'fw0']].map(([a, c]) => d(k(a), k(c), P) - d(k(a), k(c), p)); return { crush: Math.max(0, ...nose), long: Math.min(q('hp1L', 'cbL'), q('hp1R', 'cbR')), tall: Math.min(q('fl20', 'ro10'), q('fl23', 'ro13'), q('fl10', 'ro00'), q('fl13', 'ro03')), wide: q('bp1L', 'bp1R') } }
  /** what is broken, in words, for the damage sheet */
  sheet() { const { b, c } = this.cars[this.me], g: Record<string, number> = {}, m: Record<string, number> = {}; b.b.def.groups.forEach((k, i) => { g[k] = (g[k] ?? 0) + Math.min(.6, b.hurt[i]); m[k] = (m[k] ?? 0) + 1 }); for (const k in g) g[k] /= m[k]; return { hurt: g, joints: b.b.jointNames.filter((_, i) => b.broken[i]), flat: b.wheels.map(w => w.flat), off: b.wheels.map(w => w.off), glass: { ...b.glass }, health: c.health, leak: c.leak, fire: c.fire, fuelLeak: c.fuelLeak, drive: c.driveOk, on: c.on, peakG: b.peakG, ...this.shape(b) } }
}
const GL = ['glassF', 'glassR', 'glass_doorFL', 'glass_doorFR', 'glass_doorRL', 'glass_doorRR'], wr = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
function inside(s: Solid, x: number, y: number, z: number, pad: number) { const dx = x - s.x, dy = y - s.y, dz = z - s.z, m = s.m, a = Math.abs(m[0] * dx + m[1] * dy + m[2] * dz), b = Math.abs(m[3] * dx + m[4] * dy + m[5] * dz), c = Math.abs(m[6] * dx + m[7] * dy + m[8] * dz); return s.kind ? Math.hypot(a, c) < s.r + pad && b < s.h + 1 : a < s.hx + pad && b < s.hy + 1 && c < s.hz + pad }
/** where a loose thing is as one stiff piece: middle and turn (quaternion), from its corner points (a few rounds of Horn's method by power steps) */
function fit(b: Body, F: Float32Array, o: number) {
  const P = b.b.P, p = b.p, n = b.n, M = b.b.M, c = b.com, r = ((b as any).rc ??= (() => { const q = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[k] += P[i * 3 + k] * M[i] / b.mass; return q })()) as number[]; let xx = 0, xy = 0, xz = 0, yx = 0, yy = 0, yz = 0, zx = 0, zy = 0, zz = 0
  for (let i = 0; i < n; i++) { const a = P[i * 3] - r[0], d = P[i * 3 + 1] - r[1], e = P[i * 3 + 2] - r[2], x = p[i * 3] - c[0], y = p[i * 3 + 1] - c[1], z = p[i * 3 + 2] - c[2]; xx += a * x; xy += a * y; xz += a * z; yx += d * x; yy += d * y; yz += d * z; zx += e * x; zy += e * y; zz += e * z }
  const K = [xx + yy + zz, yz - zy, zx - xz, xy - yx, xx - yy - zz, xy + yx, zx + xz, yy - xx - zz, yz + zy, zz - xx - yy], q = ((b as any).rq ??= [1, .01, .02, .01]) as number[], s = (Math.abs(K[0]) + Math.abs(K[4]) + Math.abs(K[7]) + Math.abs(K[9])) * .6 + 1e-6; for (let t = 0; t < 24; t++) { const [w, x, y, z] = q, A = (K[0] + s) * w + K[1] * x + K[2] * y + K[3] * z, B = K[1] * w + (K[4] + s) * x + K[5] * y + K[6] * z, C = K[2] * w + K[5] * x + (K[7] + s) * y + K[8] * z, D = K[3] * w + K[6] * x + K[8] * y + (K[9] + s) * z, l = Math.hypot(A, B, C, D) || 1; q[0] = A / l; q[1] = B / l; q[2] = C / l; q[3] = D / l }
  F[o] = c[0]; F[o + 1] = c[1]; F[o + 2] = c[2]; F[o + 3] = q[1]; F[o + 4] = q[2]; F[o + 5] = q[3]; F[o + 6] = q[0]
}
void RING; void MT; void HEAD; void SPECS
