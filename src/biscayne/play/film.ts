import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import { under } from './over';
import { vnoise, type CarSim } from './sim';
/** The cinematic view: a crew with several cameras, cut together while one drives. What the reference shows: letterbox bars of 8 % above and below, a wide lens bolted on beside the rear wheel, one at a corner of the car close over the road,
 *  the driver from the passenger's shoulder, long lenses on posts and slopes that swing after the car, a helicopter, and shots that last four to eight seconds. The same crew takes over when somebody has stood still for a minute (`idle`) */
export type Kind = 'wheel' | 'corner' | 'cabin' | 'pass' | 'ahead' | 'heli' | 'post' | 'road' | 'crane' | 'round';
export interface Size { length: number; width: number; height: number; wheelbase: number; ahead: number; eye: number[] }
interface Shot { kind: Kind; t: number; dur: number; /** which side of the car, +1 = its left */ side: number; /** a place on the ground, or how the shot goes on */ a: number; b: number; p: THREE.Vector3; car: THREE.Vector3; fov: number; blind: number }
export interface Frame { at: THREE.Vector3; aim: THREE.Vector3; fov: number; roll: number; near: number; /** another camera than in the last picture */ cut: boolean; kind: Kind }
const V = THREE.Vector3, clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x), ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate), sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** how often each is chosen: on the move, and standing */
const MOVING: [Kind, number][] = [['wheel', 3], ['corner', 3], ['cabin', 2], ['pass', 3], ['ahead', 2], ['heli', 2], ['post', 5], ['road', 5], ['crane', 3]], STANDING: [Kind, number][] = [['round', 5], ['corner', 2], ['post', 3], ['crane', 2], ['wheel', 1], ['heli', 1]];
/** bolted to the car or flying beside it: they need no line of sight beforehand over the street ahead */ const RIDING = new Set<Kind>(['wheel', 'corner', 'cabin', 'pass', 'ahead', 'heli', 'round']);
export class Film {
  shot: Shot | null = null; /** asked for by a key */ private skip = false; private last: Kind[] = []; private t = 0; /** for tests and pictures: only this one */ only: Kind | null = null; private at = new V(); private aim = new V(); private me = new V(); private to = new V();
  /** clear(a, b) = nothing solid and no other vehicle between the car and the lens, and the lens not in one */
  constructor(private c: Ctx, private clear: (a: THREE.Vector3, b: THREE.Vector3) => boolean, /** how much stands before that lens: people, poles, bins (cameras.ts) */ private mess: (t: THREE.Vector3, q: THREE.Vector3, fov: number) => number) {}
  next() { this.skip = true; }
  cut() { this.shot = null; this.last = []; }
  private local(s: CarSim, x: number, y: number, z: number, o: THREE.Vector3) { const { F, L, U } = s; return o.set(s.x + L[0] * x + U[0] * y + F[0] * z, s.y + L[1] * x + U[1] * y + F[1] * z, s.z + L[2] * x + U[2] * y + F[2] * z); }
  /** a lens needs a hand's breadth of air: above the ground, not in water, not in canvas, not over a deck's ceiling */
  private air(me: THREE.Vector3, p: THREE.Vector3): boolean { const g = this.c.ground.at(p.x, p.z, p.y + .5); if (g && g.y > p.y - .16) return false; if (p.y < .5) return false; const o = under(this.c, me, p, p.y - .01, .35); return o.t >= 1 && o.y >= p.y; }
  /** a crown of leaves on the way from the car up to the lens. Trees are known by their trunks alone (posts of six metres): leaves are to be expected some three metres round them, between five and fourteen metres up */
  private leaves(me: THREE.Vector3, p: THREE.Vector3): boolean { const dx = p.x - me.x, dz = p.z - me.z, dy = p.y - me.y, D = Math.hypot(dx, dz); if (dy < 4.5 || D < 1) return false; let hit = false; this.c.solids.near((me.x + p.x) / 2, (me.z + p.z) / 2, D / 2 + 3, () => {}, (x, z, r, y0, y1) => { if (hit || r > .45 || Math.abs(y1 - y0 - 6) > .25) return; const k = ((x - me.x) * dx + (z - me.z) * dz) / (D * D), up = me.y + dy * k - y0; if (k > 0 && k < 1.05 && up > 4.5 && up < 14 && Math.hypot(me.x + dx * k - x, me.z + dz * k - z) < 3) hit = true; }); return hit; }
  update(dt: number, s: CarSim, z: Size, standing: boolean): Frame {
    this.t += dt; const me = this.local(s, 0, z.height * .52, z.ahead, this.me); let f = this.shot, cut = false;
    if (f) { f.t += dt; this.place(f, dt, s, z); const seen = f.kind === 'cabin' || f.kind === 'wheel' && f.t < .3 || (this.clear(me, f.p) && this.air(me, f.p)); f.blind = seen ? 0 : f.blind + dt; const past = RIDING.has(f.kind) ? 0 : this.past(f, s, me); if (this.skip || f.t > f.dur || (this.look2(f, me) > 1.1) || f.blind > (RIDING.has(f.kind) && f.kind !== 'heli' ? .12 : .5) || past > 24 + s.speed * .8 || f.p.distanceTo(me) > 190) f = null; }
    if (!f) { cut = true; f = this.pick(s, z, me, standing || s.speed < .6); this.skip = false; }
    this.shot = f; this.look(f, dt, s, z, me); return { at: this.at, aim: this.aim, fov: f.fov, roll: f.kind === 'heli' ? vnoise(this.t * .5, 9) * .012 : 0, near: f.kind === 'cabin' ? .05 : f.kind === 'wheel' ? .08 : .15, cut, kind: f.kind };
  }
  /** somebody has walked before a lens that stands: asked twice a second */ private n = 0; private look2(f: Shot, me: THREE.Vector3) { if (RIDING.has(f.kind) && f.kind !== 'round' || ++this.n % 30 || f.t < 1.2) return 0; return this.mess(me, f.p, f.fov); }
  /** metres the car has gone beyond a lens that stands */
  private past(f: Shot, s: CarSim, me: THREE.Vector3) { const v = s.speed; return v > 1 ? ((me.x - f.p.x) * s.vx + (me.z - f.p.z) * s.vz) / v : 0; }
  private pick(s: CarSim, z: Size, me: THREE.Vector3, standing: boolean): Shot {
    const list = (standing ? STANDING : MOVING).filter(([k]) => !this.last.includes(k)); let end: Shot | null = null, least = 2.4, left = 18, kind: Kind = 'wheel';
    for (let n = 0; n < 40 && left > 0; n++) { if (n % 8 === 0) /* (a place beside the street is hard to find: eight tries before another sort) */ { if (end) break; let r = Math.random() * list.reduce((a, [, w]) => a + w, 0); for (const [k, w] of list) if ((r -= w) <= 0) { kind = k; break; } if (this.only) kind = this.only; } if ((kind === 'post' || kind === 'road' || kind === 'crane') && s.reversing) continue;
      const f = this.make(kind, s, me, standing); if (!f) continue; this.place(f, 0, s, z); if (kind !== 'cabin' && (!this.clear(me, f.p) || !this.air(me, f.p) || this.leaves(me, f.p))) continue; if (kind === 'wheel' || kind === 'corner' || kind === 'cabin' || kind === 'heli') { if (!end) end = f; break; } const m = this.mess(me, f.p, 38); left--; if (m < least) { least = m; end = f; if (m < .2) break; } }
    if (!end) { /* no room anywhere: something bolted to the car */ const own = (['wheel', 'corner', 'cabin'] as Kind[]).filter((k) => !this.last.includes(k)); end = this.make(own[Math.floor(Math.random() * own.length)] ?? 'wheel', s, me, standing)!; } if (!end.t) this.place(end, 0, s, z); this.last = [...this.last, end.kind].slice(-2); return end;
  }
  private make(kind: Kind, s: CarSim, me: THREE.Vector3, standing: boolean): Shot | null {
    const side = Math.random() < .5 ? -1 : 1, f: Shot = { kind, t: 0, dur: standing ? rnd(7, 11) : rnd(4.5, 7.5), side, a: 0, b: 0, p: new V(), car: me.clone(), fov: 0, blind: 0 }, v = s.speed, dx = v > 2 ? s.vx / v : s.F[0], dz = v > 2 ? s.vz / v : s.F[2];
    if (kind === 'corner') f.a = Math.random() < .6 ? -1 : 1; else if (kind === 'cabin') f.dur = rnd(3.5, 5); else if (kind === 'pass') { f.a = Math.random() < .5 ? 1 : -1; f.dur = 6.5; } else if (kind === 'heli') { f.a = Math.atan2(-dx, -dz) + side * rnd(.35, 1.1); f.b = rnd(24, 38); f.dur += 1.5; } else if (kind === 'round') { f.a = s.yaw + side * rnd(.5, 2.4); f.b = rnd(.25, .9); f.dur = 11; }
    else if (kind === 'post' || kind === 'road' || kind === 'crane') { // somewhere beside the street ahead: the bend is not known, so the place must see the car now and when it is abeam
      const on = standing ? rnd(-9, 14) : (kind === 'post' ? rnd(14, 22) : 11) + v * rnd(1, kind === 'post' ? 1.9 : 1.6), off = side * (kind === 'post' ? rnd(6, 11) : kind === 'crane' ? rnd(4.6, 7) : rnd(4.2, 7.5)), x = me.x + dx * on - dz * off, zz = me.z + dz * on + dx * off, g = this.c.ground.at(x, zz, s.y + 1.5); if (!g || Math.abs(g.y - s.y) > 4) return null;
      f.b = g.y; f.p.set(x, g.y + (kind === 'post' ? rnd(4.6, 8.5) : kind === 'crane' ? .7 : Math.random() < .5 ? .42 : rnd(1.2, 1.7)), zz); let free = true; this.c.solids.near(x, zz, .7, (x0, z0, x1, z1, y0, y1) => { if (f.p.y > y0 - .3 && f.p.y < y1 + .3) { const ux = x1 - x0, uz = z1 - z0, k = clamp(((x - x0) * ux + (zz - z0) * uz) / (ux * ux + uz * uz || 1), 0, 1); if (Math.hypot(x0 + ux * k - x, z0 + uz * k - zz) < .5) free = false; } }, (px, pz, r, y0, y1) => { if (f.p.y > y0 - .2 && f.p.y < y1 + .2 && Math.hypot(px - x, pz - zz) < r + .45) free = false; }); if (!free) return null;
      if (!standing) { this.to.set(me.x + dx * on, me.y, me.z + dz * on); if (!this.clear(this.to, f.p)) return null; } }
    return f;
  }
  /** where the lens is now */
  private place(f: Shot, dt: number, s: CarSim, z: Size) {
    const p = f.p, w = z.width / 2, l = z.length / 2, rough = Math.min(1, s.speed / 40), n = (k: number, r = 11) => vnoise(this.t * r, k); switch (f.kind) {
      case 'wheel': this.local(s, f.side * (w + .40) + n(3) * .002 * rough, .52 + n(40) * .004 * rough, -z.wheelbase / 2 - .06, p); break;
      case 'corner': this.local(s, f.side * (w + .55 + f.t * .06), .40 + n(41) * .003 * rough, z.ahead + f.a * (l + 1.35 + f.t * .05), p); break;
      case 'cabin': this.local(s, -z.eye[0] * .72 + n(5, 3) * .004, z.eye[1] + .005 + n(6) * .002 * rough, z.eye[2] - .10, p); break;
      case 'pass': { const k = clamp(f.t / f.dur, 0, 1); this.local(s, f.side * (w + 2.7 + Math.sin(k * 3.14) * .5), 1.02 + vnoise(this.t * 2.2, 8) * .03, z.ahead + f.a * (l + 3.5) * (1 - 2 * (k * k * (3 - 2 * k))), p); break; }
      case 'ahead': this.local(s, f.side * (1.5 + Math.sin(f.t * .5) * .9), .74 + vnoise(this.t * 2, 8) * .04, z.ahead + l + 10.5 + Math.sin(f.t * .7) * 1.6, p); break;
      case 'heli': { const a = f.a + f.t * .045 * f.side, x = this.me.x + Math.sin(a) * f.b * .95, zz = this.me.z + Math.cos(a) * f.b * .95, y = this.me.y + f.b * .62 + vnoise(this.t * .4, 2); if (dt) { const k = ease(dt, 2.2); /* it hangs on the car as on a rubber rope */ p.x += (x - p.x) * k + s.vx * dt * (1 - k); p.z += (zz - p.z) * k + s.vz * dt * (1 - k); p.y += (y - p.y) * k; } else p.set(x, y, zz); break; }
      case 'round': { const a = f.a + f.t * .055 * f.side, d = z.length + 1.5; p.set(this.me.x + Math.sin(a) * d, this.me.y + f.b + f.t * .035, this.me.z + Math.cos(a) * d); break; }
      case 'crane': p.y = f.b + .7 + 5.6 * sm(.2, 5.5, f.t); break; default: }
  }
  /** what it points at, and through which lens */
  private look(f: Shot, dt: number, s: CarSim, z: Size, me: THREE.Vector3) {
    const at = this.at.copy(f.p), aim = this.aim, d = Math.max(1, at.distanceTo(me)), /** the car's length takes this share of the picture's width */ share = (k: number) => 2 * Math.atan(z.length / k / 2 / d / 1.78) * 57.3; let want = 40, sway = 0; switch (f.kind) {
      case 'wheel': this.local(s, f.side * (z.width / 2 - .30), .62, 3.6, aim); want = 60; break;
      case 'corner': this.local(s, f.side * z.width * .1, .56, z.ahead + f.a * .55, aim); want = 54; break;
      case 'cabin': this.local(s, z.eye[0] * .55, z.eye[1] - .13, z.eye[2] + .30, aim); want = 62; break;
      case 'pass': aim.copy(me); want = 46; break; case 'ahead': aim.copy(me).setY(me.y + .1); want = share(.62); sway = .004; break; case 'round': aim.copy(me); aim.y -= .06; want = 40; break;
      default: { // an operator follows by hand: a little late, a little restless
        this.to.set(me.x + s.vx * .10, me.y, me.z + s.vz * .10); if (!dt || f.car.distanceTo(this.to) > 9) f.car.copy(this.to); else { f.car.x += s.vx * dt; f.car.z += s.vz * dt; f.car.lerp(this.to, ease(dt, 5)); } aim.copy(f.car); want = clamp(share(f.kind === 'heli' ? .15 : f.kind === 'post' ? .17 : f.kind === 'crane' ? .34 : .36), 7, 56); sway = .0045; } }
    if (sway) { const k = d * sway; aim.x += vnoise(this.t * .8, 7) * k; aim.y += vnoise(this.t * 1.0, 17) * k; aim.z += vnoise(this.t * .9, 27) * k; } f.fov = !f.fov || !dt ? want : f.fov + (want - f.fov) * ease(dt, 2.6);
  }
}
/** the bars above and below, and what the keys do, at the lower right as on every screen */
export class Bars {
  private root: HTMLElement | null = null; private was = ''; private quiet = 0;
  show(on: boolean, /** [key, what] */ keys: [string, string][], dt: number, chip: (k: string) => string) {
    if (!on && !this.root) return; if (!this.root) { const r = this.root = document.createElement('div'); r.className = 'bb-film'; r.innerHTML = '<i></i><i></i><p></p>'; document.getElementById('ui')?.prepend(r); }
    const t = on ? keys.map(([k, w]) => `<span>${w}${chip(k)}</span>`).join('') : this.was; if (t !== this.was) { this.was = t; this.root.lastElementChild!.innerHTML = t; this.quiet = 0; } this.quiet = on ? this.quiet + dt : 0; const cls = `bb-film${on ? ' on' : ''}${this.quiet > 5 ? ' quiet' : ''}`; if (this.root.className !== cls) this.root.className = cls;
  }
  static css = `.bb-film{position:absolute;inset:0;pointer-events:none;overflow:hidden}.bb-film i{position:absolute;left:0;right:0;height:8%;background:#000;top:0;transform:translateY(-101%);transition:transform .35s cubic-bezier(.3,.7,.2,1)}.bb-film i+i{top:auto;bottom:0;transform:translateY(101%)}.bb-film.on i{transform:none}
.bb-film p{position:absolute;right:calc(33 * var(--u));bottom:calc(8% + 24 * var(--u));margin:0;display:flex;gap:calc(26 * var(--u));opacity:0;transition:opacity .5s;color:var(--white);font:700 calc(24 * var(--u))/1 var(--head);letter-spacing:.03em;text-transform:uppercase;text-shadow:0 0 2px #000,0 1px 2px #000,0 0 6px rgba(0,0,0,.6)}.bb-film span{display:inline-flex;align-items:center;gap:calc(9 * var(--u))}.bb-film span span{text-shadow:none}.bb-film.on p{opacity:1}.bb-film.on.quiet p{opacity:0}`;
}
