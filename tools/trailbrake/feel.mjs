/** how each body moves on its springs, against what cars of its kind really do. node tools/trailbrake/feel.mjs [car]
roll and dive in degrees a g; ride: bounces a second and how damped; turn-in: time to 90 % of the turn and overshoot at 100 km/h; lift: how much the nose tucks in when the throttle shuts mid-corner */
import { SPECS } from '../../src/trailbrake/specs.ts'; import { Car } from '../../src/trailbrake/car.ts'
const pad = { n: 1, x: [0], z: [0], tx: [0], tz: [-1], probe(x, z, h) { h.y = 0; h.nx = 0; h.ny = 1; h.nz = 0; h.kind = 0; h.grip = 1; h.i = 0 }, height() { return 0 }, edge() { return false }, wallsNear() {}, locate: () => 0, wL: () => 1e9, wR: () => 1e9 }
const REAL = { rs: [1.6, .9, 2.2, .16], cup: [.9, .6, 3.2, .13], f1: [.25, .25, 5.5, .09], 930: [3.4, 1.9, 1.5, .24], elise: [2.6, 1.3, 1.8, .18], delta: [3.8, 2.1, 1.6, .24], t7: [2.0, 1.2, 1.9, .18], goblin: [2.2, 1.2, 1.9, .19] }, DT = 1 / 400
const eul = (m) => [Math.asin(Math.max(-1, Math.min(1, m[3]))) * 57.3, Math.asin(Math.max(-1, Math.min(1, -m[5]))) * 57.3]
const mk = (s, v, g = 4) => { const c = new Car(s, pad); c.put(0, 0, 0, v); c.gear = c.want = Math.min(g, s.gears.length); c.auto = false; for (let i = 0; i < 300; i++) { c.thr = Math.max(0, Math.min(1, (v - c.speed) * .6 + .12)); c.step(DT) } return c }
for (const s of SPECS) { if (process.argv[2] && s.id !== process.argv[2]) continue
  const V = 27.78, hold = (c) => { c.thr = Math.max(0, Math.min(1, (V - c.speed) * .8 + .15)) }; let c = mk(s, V), r0 = eul(c.m)[0]; const p0 = eul(c.m)[1]
  // a steady .5 g (a half of what it can do)
  const ayT = .5 * s.tyre.dy; let I = 0; for (let i = 0; i < 2400; i++) { hold(c); const e = ayT - Math.abs(c.ax); I += e * DT * .25; c.steer = Math.max(0, Math.min(1, I + e * .04)); c.step(DT) } const roll = Math.abs(eul(c.m)[0] - r0) / Math.abs(c.ax), st = c.steer
  // lift off in the middle of it
  const y0 = -c.o[1]; let tuck = 0; for (let i = 0; i < 320; i++) { c.thr = 0; c.step(DT); if (i < 280) tuck = Math.max(tuck, (-c.o[1] / y0) * (c.speed / V) - 1) }
  c = mk(s, V); for (let i = 0; i < 320; i++) { c.brk = .35; c.step(DT) } const dive = Math.abs(eul(c.m)[1] - p0) / Math.abs(c.ay)
  // the wheel turned smartly to that angle
  c = mk(s, V); const Y = []; for (let i = 0; i < 800; i++) { hold(c); c.steer = Math.min(st, c.steer + DT * st / .08); c.step(DT); Y.push(-c.o[1]) } const end = Y.slice(600).reduce((a, x) => a + x, 0) / 200, t90 = Y.findIndex((x) => x > .9 * end) * DT, over = Math.max(...Y) / end - 1
  // dropped from 3 cm
  const fr = [0, 2].map((i) => { const m = (i ? s.front : 1 - s.front) * 0 + (i ? 1 - s.front : s.front) * s.mass / 2, k = i ? s.kr : s.kf, cd = i ? s.cr : s.cf, tk = i ? { ...s.tyre, ...s.tyreR }.kz : s.tyre.kz, kk = (k * tk) / (k + tk); return [Math.sqrt(kk / m) / 6.283, (cd[0] + cd[1]) / 2 / (2 * Math.sqrt(k * m))] })
  const R = REAL[s.id]; console.log(s.id.padEnd(7), `roll ${roll.toFixed(1)}°/g (${R[0]})  dive ${dive.toFixed(1)}°/g (${R[1]})  ride ${fr.map((f) => f[0].toFixed(1)).join('/')} Hz (${R[2]}) damping ${fr.map((f) => f[1].toFixed(2)).join('/')}  turn-in ${t90.toFixed(2)} s (${R[3]}) over ${(over * 100).toFixed(0)}%  lift-off tuck ${(tuck * 100).toFixed(0)}%`) }
