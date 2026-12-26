import { KIND, type Ctx } from '../ctx';
import type { PeopleSystem, PersonView } from '../people/api';
import type { City } from './city';
import type { Toast } from './fun';
import { keep, saved } from './save';
/** Lifts: somebody waves at the kerb, you stop beside them, they get in and name a place. One wants to be there soon, one wants a show, one wants a quiet drive; the tip follows from that.
 *  Nobody has to: drive on and they go on waiting. sys/player.ts calls `update`, play/ui/drive.ts draws the label over their head and the line at the top left */
export type Wish = 'soon' | 'show' | 'calm';
export interface Ride { who: string; wish: Wish; line: string; seed: number; female: boolean; to: { name: string; x: number; y: number; z: number }; length: number; t: number; /** a good time (s) */ par: number; /** 0..1 how pleased */ joy: number; style: number }
interface Waiting { v: PersonView; who: string; wish: Wish; seed: number; female: boolean; x: number; y: number; z: number; yaw: number; px: number; pz: number; state: 'wait' | 'come' | 'back'; told: boolean; clip: string; t: number }
const F = ['Nina', 'Camila', 'Zoe', 'Marisol', 'Ava', 'Renata', 'Ines', 'Jade', 'Lucia', 'Talia', 'Odette', 'Paloma'], M = ['Mateo', 'Andre', 'Leo', 'Rafael', 'Malik', 'Tomas', 'Julian', 'Dante', 'Omar', 'Nico', 'Elias', 'Bruno'];
const LINES: Record<Wish, string[]> = { soon: ['My set starts in minutes. Go.', 'I am so late. Please hurry.', 'The boat leaves without me. Step on it.'], show: ['Nice car. Show me what it can do.', 'Make some noise. I am filming.', 'Slide it for me. Just once. Or twice.'], calm: ['Gently, please. I am holding a cake.', 'No rush. I want to see the city.', 'Easy on the bends. It was a long lunch.'] };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), one = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];
const WALK = new Set<number>([KIND.sidewalk, KIND.paver, KIND.concrete, KIND.path, KIND.wood]), ROAD = new Set<number>([KIND.asphalt, KIND.bridge, KIND.curb, KIND.parking]);
export class Rides {
  /** somebody at the kerb */ waiting: Waiting | null = null; /** somebody in the car */ ride: Ride | null = null; /** the brakes are held while a door is open */ hold = 0; /** the car stands where the ride ends */ private out: { v: PersonView; x: number; z: number; t: number; happy: boolean } | null = null;
  private look = 3; private was = [0, 0]; private fast = 0; private sum = 0;
  constructor(private c: Ctx, private city: City, private p: any, private say: (t: Toast) => void) {}
  private people(): PeopleSystem | null { const P = this.c.sys.people as PeopleSystem | undefined; return P?.spawn ? P : null; }
  /** pavement to the right of a place on a lane: where one waits for a lift */
  private kerb(x: number, z: number, y: number, yaw: number): { x: number; y: number; z: number } | null {
    const rx = -Math.cos(yaw), rz = Math.sin(yaw); for (let r = 1.6; r < 8.5; r += .3) { const g = this.c.ground.at(x + rx * r, z + rz * r, y); if (!g || Math.abs(g.y - y) > .6) return null; if (ROAD.has(g.kind)) continue; if (!WALK.has(g.kind)) return null; const q = r + .75, px = x + rx * q, pz = z + rz * q, h = this.c.ground.at(px, pz, y); if (!h || !WALK.has(h.kind)) return null; let ok = true; this.c.solids.near(px, pz, .9, (x0, z0, x1, z1) => { const ux = x1 - x0, uz = z1 - z0, k = Math.max(0, Math.min(1, ((px - x0) * ux + (pz - z0) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(x0 + ux * k - px, z0 + uz * k - pz) < .7) ok = false; }, (a, b, rad) => { if (Math.hypot(a - px, b - pz) < rad + .45) ok = false; }); return ok ? { x: px, y: h.y, z: pz } : null; } return null;
  }
  /** looks for a good kerb on the way ahead; false = none this time */
  private find(near = 150, far = 330, /** not round a corner */ straight = false): boolean {
    const P = this.people(), s = this.p.sim, N = this.city.net, a = N.a; if (!P) return false; const n = N.near(s.x, s.z, s.y, s.yaw, 30, (l) => a.kind[l] === 0); if (!n) return false; const w = N.wander(n, far + 60), d0 = near + Math.random() * (far - near) * .6; let d = 0;
    for (let i = 3; i < w.p.length; i += 3) {
      d += Math.hypot(w.p[i] - w.p[i - 3], w.p[i + 2] - w.p[i - 1]); if (d < d0) continue; if (d > far || straight && Math.abs(wrap(Math.atan2(w.p[i] - w.p[i - 3], w.p[i + 2] - w.p[i - 1]) - s.yaw)) > .5) return false; const x = w.p[i], y = w.p[i + 1], z = w.p[i + 2], yaw = Math.atan2(x - w.p[i - 3], z - w.p[i - 1]); if (!this.c.ground.loaded(x, z)) return false; const l = N.near(x, z, y, yaw, 6); if (!l || a.kind[l.lane] !== 0 || a.right[l.lane] >= 0 || a.cls[l.lane] < 2 || a.speed[l.lane] > 19 || (a.sig[l.lane] >= 0 && a.ls[l.lane + 1] - l.i < 7)) continue;
      const k = this.kerb(x, z, l.y, yaw); if (!k) continue; const seed = 1 + Math.floor(Math.random() * 1e6), female = Math.random() < .55, v = P.spawn({ seed, sex: female ? 'f' : 'm', place: this.c.env.night > .4 ? 'party' : 'street', x: k.x, y: k.y, z: k.z, yaw: yaw + Math.PI / 2, bag: false }); v.set(k.x, k.y, k.z, yaw + Math.PI / 2); v.move(0); const wish = !saved.rides.n ? 'show' : one(['soon', 'show', 'calm'] as Wish[]); this.waiting = { v, who: one(female ? F : M), wish, seed, female, ...k, yaw: yaw + Math.PI / 2, px: k.x, pz: k.z, state: 'wait', told: false, clip: '', t: 0 }; return true;
    } return false;
  }
  /** test: somebody right ahead */ now() { this.gone(); for (let i = 0; i < 40; i++) if (this.find(25 + i * 2, 90 + i * 6)) return true; return false; }
  private gone() { this.waiting?.v.remove(); this.waiting = null; }
  /** the car hit something (m/s) */
  bump(v: number) { const r = this.ride; if (!r || v < 2) return; r.joy = Math.max(0, r.joy - Math.min(.5, v * (r.wish === 'calm' ? .05 : .02))); }
  private door(): { x: number; z: number } { const s = this.p.sim, sp = this.p.spec, w = sp.width / 2 + .5, f = sp.eye[2] + .35; return { x: s.x - s.L[0] * w + s.F[0] * f, z: s.z - s.L[2] * w + s.F[2] * f }; }
  update(dt: number, driving: boolean) {
    const s = this.p.sim, P = this.people(); if (!P || dt <= 0) return; this.hold = Math.max(0, this.hold - dt); const jumped = Math.hypot(s.x - this.was[0], s.z - this.was[1]) > 60; this.was = [s.x, s.z];
    const o = this.out; if (o) { o.t += dt; if (o.t > 60 || Math.hypot(o.x - s.x, o.z - s.z) > 90) { o.v.remove(); this.out = null; } else if (o.v.state === 'up') { const d = Math.hypot(o.x - o.v.x, o.z - o.v.z); if (d > .25 && o.t < 9) { const a = Math.atan2(o.x - o.v.x, o.z - o.v.z), y = this.c.ground.at(o.v.x, o.v.z, o.v.y + .3)?.y ?? o.v.y; o.v.move(1.35); o.v.set(o.v.x + Math.sin(a) * 1.35 * dt, y, o.v.z + Math.cos(a) * 1.35 * dt, o.v.yaw + wrap(a - o.v.yaw) * Math.min(1, dt * 7)); } else { o.v.move(0); const a = Math.atan2(s.x - o.v.x, s.z - o.v.z); o.v.set(o.v.x, o.v.y, o.v.z, o.v.yaw + wrap(a - o.v.yaw) * Math.min(1, dt * 5)); o.v.look(s.x, s.y + 1, s.z); o.v.play(o.t < 14 ? (o.happy ? 'wave2' : 'shrug') : 'phone_text', .3, { loop: true }); } } }
    if (this.ride) { this.riding(dt, jumped); return; }
    const w = this.waiting; if (!w) { if (driving && !this.p.fun.run && (this.look -= dt) < 0) { /* the very first one waits in plain sight, a little way down the street */ let ok = false; if (!saved.rides.n) for (let i = 0; i < 6 && !ok; i++) ok = this.find(75, 230, true); this.look = ok || this.find() ? 5 : 1.5; } return; }
    w.t += dt; const dist = Math.hypot(w.v.x - s.x, w.v.z - s.z), v = w.v; if (v.state !== 'up' || dist > 520 || jumped && dist > 200) { if (dist > 60 || v.state === 'up') { this.gone(); this.look = 4; } return; }
    const play = (n: any) => { if (w.clip !== n) { w.clip = n; v.play(n, .35, { loop: true }); } }, step = (x: number, z: number, sp: number) => { const a = Math.atan2(x - v.x, z - v.z), d = Math.hypot(x - v.x, z - v.z), q = Math.min(d, sp * dt), nx = v.x + Math.sin(a) * q, nz = v.z + Math.cos(a) * q; w.clip = ''; v.move(sp); v.set(nx, this.c.ground.at(nx, nz, v.y + .3)?.y ?? v.y, nz, v.yaw + wrap(a - v.yaw) * Math.min(1, dt * 8)); return d; };
    if (!driving) return; const stopped = s.speed < 1.2 && dist < 10.5 && Math.abs(s.y - v.y) < 2;
    if (w.state === 'wait') { v.move(0); if (dist < 95) { v.look(s.x, s.y + 1, s.z); const a = Math.atan2(s.x - v.x, s.z - v.z); v.set(v.x, v.y, v.z, v.yaw + wrap(w.yaw + Math.max(-1, Math.min(1, wrap(a - w.yaw))) - v.yaw) * Math.min(1, dt * 3)); play(dist < 70 ? 'wave' : 'look_around'); } else { v.look(null); play('phone_text'); } if (dist < 110 && !w.told && saved.rides.n < 3) { w.told = true; this.say({ title: `${w.who} needs a lift`, sub: 'Stop beside them, or drive on', kind: 'info' }); } if (stopped) { w.state = 'come'; w.t = 0; } }
    else if (w.state === 'come') { if (!stopped && s.speed > 2.5) { w.state = 'back'; return; } const to = this.door(), side = (v.x - s.x) * -s.L[0] + (v.z - s.z) * -s.L[2]; /* on the wrong side: round the tail of the car */ const g = side < .8 && dist > 1 ? { x: s.x - s.F[0] * (this.p.spec.length / 2 + 1) - s.L[0] * 1.6, z: s.z - s.F[2] * (this.p.spec.length / 2 + 1) - s.L[2] * 1.6 } : to; if (step(g.x, g.z, dist > 5 ? 2.6 : 1.5) < .3 && g === to || w.t > 14) this.start(w); }
    else { if (step(w.px, w.pz, 1.4) < .2) { w.state = 'wait'; w.clip = ''; } if (stopped) w.state = 'come'; }
  }
  private start(w: Waiting) {
    const s = this.p.sim, N = this.city.net, a = N.near(s.x, s.z, s.y, s.yaw, 60, (l) => N.a.kind[l] === 0), list = this.city.places.filter((q) => { const d = Math.hypot(q.x - s.x, q.z - s.z); return d > 650 && d < (saved.rides.n < 2 ? 1700 : 4200); }).sort(() => Math.random() - .5); let way = null, to = list[0]; for (const q of list.slice(0, 6)) { const b = N.near(q.x, q.z, q.y, q.yaw, 60); way = a && b && N.way(a, b); if (way && way.length < 7000) { to = q; break; } way = null; }
    w.v.remove(); this.waiting = null; this.c.emit('play:door', { shut: true }); if (!way) { this.look = 8; return; } this.hold = .7; this.p.route = { ...way, name: to.name }; const line = one(LINES[w.wish]); this.ride = { who: w.who, wish: w.wish, line, seed: w.seed, female: w.female, to: { name: to.name, x: way.p[way.p.length - 3], y: way.p[way.p.length - 2], z: way.p[way.p.length - 1] }, length: way.length, t: 0, par: Math.round(way.length / 15.5 + 14), joy: w.wish === 'show' ? 0 : 1, style: 0 }; this.sum = this.p.fun.earned; this.say({ title: `“${line}”`, sub: `${w.who}, to ${to.name}`, kind: 'place' });
  }
  private riding(dt: number, jumped: boolean) {
    const r = this.ride!, s = this.p.sim, v = s.speed; r.t += dt; const d = Math.hypot(r.to.x - s.x, r.to.z - s.z); if (jumped) { this.ride = null; this.look = 10; if (this.p.route?.name === r.to.name) this.p.route = null; this.say({ title: `${r.who} got out`, kind: 'info' }); return; }
    if (!this.p.route && d > 40) this.p.setRoute({ x: r.to.x, y: r.to.y, z: r.to.z, name: r.to.name });
    if (r.wish === 'soon') { if (r.t > r.par) r.joy = Math.max(0, r.joy - dt / (r.par * .5)); } else if (r.wish === 'show') { const got = this.p.fun.earned - this.sum; this.sum = this.p.fun.earned; if (got > 0) { r.style += got; r.joy = Math.min(1, r.joy + got / (900 + r.length * .35)); } } else { const g = Math.abs(s.r * v) / 9.81; this.fast = g > .62 || v > 33 || s.slipR > .3 ? this.fast + dt : Math.max(0, this.fast - dt); if (this.fast > .4) r.joy = Math.max(0, r.joy - dt * .10); }
    if (d < 17 && v < 1 && Math.abs(r.to.y - s.y) < 5) this.finish(r);
  }
  private finish(r: Ride) {
    const P = this.people()!, s = this.p.sim, at = this.door(), y = this.c.ground.at(at.x, at.z, s.y + .4)?.y ?? s.y, k = this.kerb(s.x, s.z, s.y, s.yaw), v = P.spawn({ seed: r.seed, sex: r.female ? 'f' : 'm', place: this.c.env.night > .4 ? 'party' : 'street', x: at.x, y, z: at.z, yaw: s.yaw - Math.PI / 2, bag: false }); v.set(at.x, y, at.z, s.yaw - Math.PI / 2); this.out?.v.remove(); this.out = { v, x: k?.x ?? at.x - s.L[0] * 1.4, z: k?.z ?? at.z - s.L[2] * 1.4, t: 0, happy: r.joy > .4 }; this.hold = .9; this.c.emit('play:door', { shut: true });
    const fare = 4 + r.length / 1609 * 6, tip = fare * r.joy * 1.6, pay = Math.round(fare + tip), b = saved.rides; b.n++; b.money += pay; if (r.joy > .9) b.perfect++; keep(); this.say({ title: `$${pay}`, sub: `${r.joy > .9 ? 'A perfect ride' : r.joy > .55 ? 'A good ride' : r.joy > .2 ? 'It will do' : `${r.who} will walk next time`}, ${b.n} ${b.n === 1 ? 'lift' : 'lifts'} given`, kind: r.joy > .9 ? 'record' : 'score' }); this.c.emit('play:finish', { best: r.joy > .9 }); this.ride = null; this.look = 14;
  }
}
