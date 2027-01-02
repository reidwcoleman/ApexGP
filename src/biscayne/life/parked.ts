import type { Ctx, Mover } from '../ctx';
import { LIGHT, SPECS, type CarsApi, type FleetHandle, type FleetType } from '../cars/api';
import type { Traffic } from './drive';
import type { Life } from './data';
import { dice } from './net';
import { Rigid, touch, type Contact } from './rigid';
import { shareOf } from '../cars/crush';
/** Cars that stand at the kerb: 25 000 places in the map, the few hundred around the player are real. The same place always holds the same car. Now and then somebody drives off; a car that is hit moves, dents and howls. */
interface Stand { i: number; x: number; y: number; z: number; yaw: number; type: FleetType; seed: number; h: FleetHandle; m: Mover | null; rig: Rigid | null; alarm: number; leave: number; pitch: number; roll: number; d: number }
const CELL = 64, key = (i: number, j: number) => (i + 1024) * 2048 + j + 1024;
export class ParkedCars {
  live = new Map<number, Stand>(); private cells = new Map<number, number[]>(); private gone = new Set<number>(); private t = 0; private next = 5; private at = [1e9, 1e9]; private todo: { i: number; d: number }[] = []; private max: number; private R = 250; private kinds = 0;
  constructor(private c: Ctx, private life: Life, private T: Traffic) { const p = life.things.parked; for (let i = 0; i < p.length / 6; i++) { const k = key(Math.floor(p[i * 6] / CELL), Math.floor(p[i * 6 + 2] / CELL)), l = this.cells.get(k); l ? l.push(i) : this.cells.set(k, [i]); } T.wake = (r) => { for (const s of this.live.values()) { if (s.rig || Math.abs(s.x - r.x) > 9 || Math.abs(s.z - r.z) > 9 || Math.abs(s.y - r.y) > 1.6) continue; const sp = SPECS[s.type]; if (!sp.track[0]) continue; if (touch(r, { x: s.x + Math.sin(s.yaw) * sp.ahead, z: s.z + Math.cos(s.yaw) * sp.ahead, yaw: s.yaw, hl: sp.length / 2, hw: Math.min(1, sp.width / 2) }, this.k)) this.loose(s); } }; this.max = c.quality === 'low' ? 260 : c.quality === 'medium' ? 430 : 620; }
  private k: Contact = { nx: 0, nz: 0, depth: 0, x: 0, z: 0 };
  get count() { return this.live.size; }
  private fleet() { return (this.c.sys.cars as CarsApi).fleet; }
  /** the next place in the row is nearer than a big pickup is long */
  private tight(i: number) { const p = this.life.things.parked, x = p[i * 6], z = p[i * 6 + 2], s = Math.sin(p[i * 6 + 3]), c = Math.cos(p[i * 6 + 3]); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of this.cells.get(key(Math.floor(x / CELL) + a, Math.floor(z / CELL) + b)) ?? []) { if (j === i) continue; const dx = p[j * 6] - x, dz = p[j * 6 + 2] - z; if (Math.abs(dx * c - dz * s) < 1.6 && Math.abs(dx * s + dz * c) < 6.5) return true; } return false; }
  /** what stands on place i, or null when it is free today or lies in a lane */
  private make(i: number): Stand | null {
    if (this.c.sys.crowd?.stage?.holds(i)) return null; /* (a food truck stands there) */
    const p = this.life.things.parked, o = i * 6, x = p[o], y = p[o + 1], z = p[o + 2], yaw = p[o + 3], r = dice(i * 7 + 11), net = this.life.net, zone = this.life.zones.at(x, z), full = /ocean|south_beach/.test(zone) ? .97 : /brick|down|bay/.test(zone) ? .9 : .82; if (r() > full) return null;
    const lot = r(); let near: boolean | null = null; const type = this.fleet().vary(this.fleet().pick(lot, true, zone), x, z, lot, true, zone, (t) => SPECS[t].length <= 5.6 || (t === 'pickup' || t === 'classic59') && !(near ??= this.tight(i))); const sp = SPECS[type]; let clear = true; const s = Math.sin(yaw), q = Math.cos(yaw); for (const e of [-.5, .5]) { const ax = x + s * sp.length * e, az = z + q * sp.length * e; net.near(ax, az, 2, (l) => { if (!clear || net.cls[l] === 5) return; const k = net.project(l, ax, az); if (k.d < 1.75 && Math.abs(k.y - y) < 2) clear = false; }); } if (!clear) return null;
    const seed = Math.floor(r() * 1e9), h = this.fleet().add(type, { seed, at: [x, z], parked: true, dirt: r() ** 2 * .7 }), j = (r() - .5) * .22, a = yaw + (r() - .5) * .035, G = this.c.ground, W = sp.wheelbase / 2, tr = (sp.track[0] || .5) / 2, X = x + q * j, Z = z - s * j, g = (dx: number, dz: number) => G.at(X + q * dx + s * dz, Z - s * dx + q * dz, y + .3)?.y ?? y, f = g(0, W), b = g(0, -W), le = g(tr, 0), ri = g(-tr, 0);
    const st: Stand = { i, x: X, y: (f + b) / 2, z: Z, yaw: a, type, seed, h, m: null, rig: null, alarm: 0, leave: 0, pitch: -Math.atan2(f - b, W * 2), roll: Math.atan2(le - ri, tr * 2), d: 0 }; if (Math.abs(st.pitch) > .3) st.pitch = 0; if (Math.abs(st.roll) > .2) st.roll = 0; h.set(st.x, st.y, st.z, a, st.pitch, st.roll, (r() - .5) * (r() < .25 ? .9 : .06), r() * 6, 0); return st;
  }
  /** nobody parks where a truck of life/stage.ts has just come: half = how far it reaches ahead and back */ clear(x: number, z: number, yaw: number, half: number) { const s = Math.sin(yaw), q = Math.cos(yaw); for (const st of [...this.live.values()]) { const dx = st.x - x, dz = st.z - z; if (Math.abs(dx * q - dz * s) < 1.7 && Math.abs(dx * s + dz * q) < half + SPECS[st.type].length / 2 && !st.rig) { this.drop(st); this.gone.add(st.i); } } }
  private drop(st: Stand, car = true) { if (st.m) this.c.movers.all.delete(st.m); if (st.rig) { st.rig.dead = true; this.T.loose = this.T.loose.filter((l) => l.id !== st); } if (car) st.h.remove(); this.live.delete(st.i); }
  update(dt: number, me: Mover | null) {
    const F = this.c.focus; this.t -= dt; const jump = Math.hypot(F.x - this.at[0], F.z - this.at[1]);
    if (this.t < 0 && (jump > 14 || this.t < -3)) { // who belongs here now?
      this.t = .25; if (jump > 260) for (const s of [...this.live.values()]) this.drop(s); this.at = [F.x, F.z]; const p = this.life.things.parked, L: { i: number; d: number }[] = [], R = this.R; for (let i = Math.floor((F.x - R) / CELL); i <= Math.floor((F.x + R) / CELL); i++) for (let j = Math.floor((F.z - R) / CELL); j <= Math.floor((F.z + R) / CELL); j++) for (const k of this.cells.get(key(i, j)) ?? []) { const d = Math.hypot(p[k * 6] - F.x, p[k * 6 + 2] - F.z); if (d < R) L.push({ i: k, d }); }
      L.sort((a, b) => a.d - b.d); if (L.length > this.max) L.length = this.max; const edge = L.length === this.max ? L[L.length - 1].d : R; const keep = new Set(L.map((l) => l.i)); for (const s of [...this.live.values()]) { s.d = Math.hypot(s.x - F.x, s.z - F.z); if (!keep.has(s.i) && (s.d > edge + 60 || this.life.hidden(s.x, s.y, s.z, 330))) this.drop(s); } this.todo = L.filter((l) => !this.live.has(l.i) && !this.gone.has(l.i)).reverse(); if (jump > 260) this.gone.clear();
      while (this.todo.length && jump > 260) this.one();
    }
    /* more sorts have come: of two alike close together the one nobody sees now is another car the next time */ const kinds = (this.fleet() as any).info?.size ?? 0; if (kinds > this.kinds) { const old = this.kinds; this.kinds = kinds; if (old) for (const s of [...this.live.values()]) { if (s.rig || s.leave || s.m && s.d < 40 || !this.life.hidden(s.x, s.y, s.z, 330)) continue; let twin = false; for (const o of this.live.values()) if (o !== s && o.type === s.type && Math.hypot(o.x - s.x, o.z - s.z) < 42) { twin = true; break; } if (!twin) continue; this.drop(s); this.todo.push({ i: s.i, d: s.d }); } }
    for (let n = 0; n < 10 && this.todo.length; n++) this.one();
    for (const s of this.live.values()) { // movers for those within reach, and the struck ones
      const d = me ? Math.hypot(s.x - me.x, s.z - me.z) : 1e9; if (d < 70 && !s.m) { this.c.movers.all.add(s.m = this.mover(s)); } else if (d > 90 && s.m) { this.c.movers.all.delete(s.m); s.m = null; }
      if (s.rig && (s.rig.still < .5 || s.alarm > 0)) this.slide(s, dt); if (s.leave > 0 && s.leave < 1e5) this.leaving(s, dt);
    }
    if ((this.next -= dt) < 0) { this.next = this.T.ahead() < 2 ? 1 + Math.random() * 1.6 : 2 + Math.random() * 6; if (Math.random() < .6 || this.next < 2.4 && this.T.ahead() < 2) this.someoneLeaves(); else this.someoneArrives(); }
  }
  private one() { const { i } = this.todo.pop()!; if (this.live.has(i) || this.gone.has(i)) return; const s = this.make(i); if (s) this.live.set(i, s); else this.gone.add(i); }
  private mover(s: Stand): Mover {
    const sp = SPECS[s.type]; const m: Mover = { id: 100000 + s.i, kind: 'car', x: s.x + Math.sin(s.yaw) * sp.ahead, y: s.y, z: s.z + Math.cos(s.yaw) * sp.ahead, vx: 0, vz: 0, yaw: s.yaw, hl: sp.length / 2, hw: Math.min(1, sp.width / 2), mass: sp.mass, tag: s, struck: (x, z, nx, nz, v, by) => {
      const r = this.loose(s), dv = v * 1.1 * by.mass / (by.mass + sp.mass); r.push(x, z, nx, nz, dv * sp.mass * .92); s.h.hit(x, s.y + .6, z, nx, 0, nz, v * shareOf(sp.mass, by.mass), 'car', this.c.sys.traffic.bodyOf(by)?.paintColor); this.howl(s, v); } }; return m;
  }
  private howl(s: Stand, v: number) { if (v > 1.5 && s.alarm <= 0 && s.seed % 3) { s.alarm = 9 + (s.seed % 7); this.c.emit('alarm', { x: s.x, y: s.y + 1, z: s.z, dur: s.alarm }); } }
  private loose(s: Stand): Rigid { if (s.rig) return s.rig; const sp = SPECS[s.type], r = s.rig = new Rigid(s.x + Math.sin(s.yaw) * sp.ahead, s.y, s.z + Math.cos(s.yaw) * sp.ahead, s.yaw, sp.length / 2, Math.min(1, sp.width / 2), sp.mass, sp.ahead); r.brake = .55; this.T.loose.push({ rig: r, id: s, hit: (x, z, nx, nz, v) => { s.h.hit(x, s.y + .6, z, nx, 0, nz, v * .65, 'car'); this.howl(s, v); } }); return r; }
  private slide(s: Stand, dt: number) {
    const r = s.rig!, sp = SPECS[s.type], G = this.c.ground; r.step(dt, .85, (x, z, q, w, p) => this.c.solids.near(x, z, q, w, (a, b, d, e, f, g) => p(a, b, d, e, f, g)), (x, z, nx, nz, v) => { s.h.hit(x, s.y + .6, z, nx, 0, nz, v, 'wall'); this.c.emit('crash', { x, y: s.y + .5, z, v, by: 100000 + s.i }); });
    const S = Math.sin(r.yaw), C = Math.cos(r.yaw), W = sp.wheelbase / 2; s.yaw = r.yaw; s.x = r.x - S * sp.ahead; s.z = r.z - C * sp.ahead; const f = G.at(s.x + S * W, s.z + C * W, s.y + .4)?.y ?? s.y, b = G.at(s.x - S * W, s.z - C * W, s.y + .4)?.y ?? s.y; s.y += ((f + b) / 2 - s.y) * Math.min(1, dt * 14); s.pitch += (-Math.atan2(f - b, W * 2) - s.pitch) * Math.min(1, dt * 9); s.roll *= 1 - Math.min(1, dt * 3); r.y = s.y;
    if (s.alarm > 0) s.alarm -= dt; s.h.set(s.x, s.y, s.z, s.yaw, s.pitch, s.roll, 0, (r.vx * S + r.vz * C) * .02, s.alarm > 0 ? LIGHT.left | LIGHT.right : 0); if (s.m) { s.m.x = r.x; s.m.z = r.z; s.m.y = s.y; s.m.yaw = r.yaw; s.m.vx = r.vx; s.m.vz = r.vz; }
  }
  /** picks somebody with room ahead of his bumper who faces the way of the lane beside him */
  private someoneLeaves() {
    const L = [...this.live.values()].filter((s) => !s.rig && !s.leave && s.d > 15 && s.d < 190); if (!L.length || this.T.cars.length > this.T.max + 4) return; const P = this.T.w.player, lonely = P && this.T.ahead() < 2, sx = lonely ? Math.sin(P.yaw) : 0, sz = lonely ? Math.cos(P.yaw) : 0, A = lonely ? L.filter((s) => { const dx = s.x - P.x, dz = s.z - P.z, l = dx * sx + dz * sz; return l > 38 && l < 175 && Math.abs(dx * sz - dz * sx) < 9 && Math.sin(s.yaw) * sx + Math.cos(s.yaw) * sz > .8; }) : L; /* (when the road ahead of the player is empty, somebody there leaves) */ if (!A.length) return; const s = A[Math.floor(Math.random() * A.length)], sp = SPECS[s.type], S = Math.sin(s.yaw), C = Math.cos(s.yaw); for (const o of this.live.values()) { if (o === s) continue; const dx = o.x - s.x, dz = o.z - s.z, l = dx * S + dz * C, w = Math.abs(dx * C - dz * S); if (l > 0 && l < sp.length + 4.5 && w < 1.8) return; }
    let ok = false; const net = this.life.net; net.near(s.x, s.z, 5, (l) => { if (ok || net.kind[l] || net.cls[l] > 4) return; const p = net.project(l, s.x, s.z); if (p.lat > 1.4 && p.lat < 4 && p.fx * S + p.fz * C > .95 && p.s > 6 && p.s < net.len[l] - 30) ok = true; }); if (!ok) return;
    // its driver comes along the pavement, round the tail, and gets in; when nobody suits he has been sitting there all the time
    const crowd = this.c.sys.crowd?.folks, D = this.c.sys.traffic.door(s), way = this.round(s); if (!lonely && crowd && way && crowd.board(way, D.x, s.y, D.z, s.yaw, () => { if (this.live.get(s.i) === s) { s.leave = 1.6 + Math.random() * 2; (s.h as any).driver = s.seed % 5; } })) { s.leave = 1e6; return; }
    s.leave = 2 + Math.random() * 3; (s.h as any).driver = s.seed % 5;
  }
  /** from the pavement side round the end of the car that has room, to the driver's door */
  private round(s: Stand): [number, number][] | null {
    const sp = SPECS[s.type], S = Math.sin(s.yaw), C = Math.cos(s.yaw), D = this.c.sys.traffic.door(s), hl = sp.length / 2, W = sp.width / 2, P = (l: number, w: number): [number, number] => [s.x + S * (l + sp.ahead) + C * w, s.z + C * (l + sp.ahead) - S * w]; const [qx, qz] = P(0, W + 1.1), g = this.c.ground.at(qx, qz, s.y + .2); if (g && g.kind !== 0 && g.kind !== 8 && g.kind !== 6) return [P(0, W + 1), [D.x + C * .12, D.z - S * .12], [D.x + C * .1, D.z - S * .1]]; /* (one-way street, parked on the left: the door is on the pavement's side) */ for (const e of [-1, 1]) { const [x, z] = P(e * (hl + .5), 0); let free = true; for (const o of this.live.values()) if (o !== s && Math.hypot(o.x - x, o.z - z) < SPECS[o.type].length / 2 + .28) { free = false; break; } if (!free) continue; return [P(e * (hl + .5), -W - .7), P(e * (hl + .5), W + .35), [D.x + C * .12, D.z - S * .12]]; } return null;
  }
  /** somebody has just parked and gets out */
  private someoneArrives() { const crowd = this.c.sys.crowd?.folks; if (!crowd) return; const L = [...this.live.values()].filter((s) => !s.rig && !s.leave && s.d > 18 && s.d < 90 && SPECS[s.type].track[0] > 0); if (!L.length) return; const s = L[Math.floor(Math.random() * L.length)], w = this.round(s); if (!w) return; const D = this.c.sys.traffic.door(s), C = Math.cos(s.yaw), S = Math.sin(s.yaw); crowd.alight([w[2], w[1], w[0]], D.x - C * .3, s.y, D.z + S * .3, s.yaw + 1.3, Math.floor(Math.random() * 1e9)); }
  private leaving(s: Stand, dt: number) {
    s.leave -= dt; const lamps = LIGHT.left | (this.c.env.night > .16 ? LIGHT.low : LIGHT.drl); s.h.set(s.x, s.y, s.z, s.yaw, s.pitch, s.roll, 0, 0, lamps | LIGHT.brake); if (s.leave > 0) return;
    const car = this.T.pullOut(s.type, s.seed, s.x, s.y, s.z, s.yaw); if (!car) { s.leave = .6 + Math.random(); return; } (s.h as any).driver = s.seed % 5; this.gone.add(s.i); this.drop(s, false); this.c.sys.traffic.adopt(car, s.h);
  }
}
