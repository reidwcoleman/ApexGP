import type * as THREE from 'three/webgpu';
import { KIND, type Ctx, type Mover, type System } from '../ctx';
import { LIGHT, SPECS, type CarsApi, type FleetHandle, type FleetType } from '../cars/api';
import { Car, Traffic, type Actor } from '../life/drive';
import { shareOf } from '../cars/crush';
import { loadLife, type Life } from '../life/data';
import { GREEN, YELLOW } from '../life/net';
import { ParkedCars } from '../life/parked';
import { isSmall, specOf } from '../life/small';
import { rider } from '../life/riders';
/** Cars that drive and cars that stand at the kerb. The thinking is in life/drive.ts, the drawing in cars/fleet.ts; this file ties them to the game.
 *  ctx.sys.traffic: `signal(group)` 'red' | 'yellow' | 'green', `cars` (all drivers), `at(x, z, r)` cars near a place, `clock` seconds of the lamps' cycles.
 *  Events sent: horn {x, y, z, by, dur, type}, skid {x, y, z, v}, crash {x, y, z, v, by, with}, driver_out / driver_in {car, x, y, z, yaw}, alarm {x, y, z}, red_run {x, z, v} (the player drove through a red light), siren {x, y, z, on, car} (a police car hurries by after wild driving). Listened to: horn and flash of the player (those ahead make room). */
const ID0 = 1000; let c: Ctx, life: Life, T: Traffic, parked: ParkedCars, me: Mover | null = null, ms = 0;
/** what the player's car can run into: one per car nearby */
const movers = new Map<Car, Mover>(), handles = new Map<Car, FleetHandle>();
/** how wildly the player drives: red lights, far too fast, crashes. Above 1 a police car nearby puts its blue light on and hurries past; nothing worse ever comes of it */
let wild = 0, calm = 25, lane = -1, seen = 0, patrol: Car | null = null;
function watch(dt: number) {
  const P = me; if (!P || !T || c.sys.player?.foot?.on) return; const v = Math.hypot(P.vx, P.vz), net = life.net; wild = Math.max(0, wild - dt * .022); calm -= dt; seen -= dt;
  if (lane >= 0) { const p = net.project(lane, P.x, P.z), over = p.s + P.hl - net.len[lane]; if (over > 1.5) { if (over < 9 && p.d < 9 && v > 4 && net.light(net.sig[lane], T.t) === 0 && P.vx * p.fx + P.vz * p.fz > 3) { c.emit('red_run', { x: P.x, z: P.z, v }); wild += .3 + Math.min(.5, v * .022); } lane = -1; } else if (p.d > 3) lane = -1; }
  if (seen < 0) { seen = .12; let best = 2.4, on = -1, lim = 99; net.near(P.x, P.z, 5, (l) => { if (net.kind[l]) return; const p = net.project(l, P.x, P.z); if (p.d > best || Math.abs(p.y - P.y) > 2 || p.fx * Math.sin(P.yaw) + p.fz * Math.cos(P.yaw) < .7) return; best = p.d; on = l; lim = net.speed[l]; }); if (on >= 0) { if (net.sig[on] >= 0 && lane !== on && net.len[on] - net.project(on, P.x, P.z).s - P.hl > .5) lane = on; if (v > lim * 1.6 + 7) wild += .12 * .05 * Math.min(3, v / lim); } }
  if (patrol && (patrol.dead || !patrol.siren || !T.cars.includes(patrol))) { c.emit('siren', { car: patrol.id, on: false, x: patrol.x, y: patrol.y, z: patrol.z }); patrol = null; calm = 50; wild = Math.min(wild, .3); }
  if (patrol) c.emit('siren', { car: patrol.id, on: true, x: patrol.x, y: patrol.y + 1.5, z: patrol.z, v: patrol.v }); else if (wild > 1 && calm < 0) { patrol = T.dispatch(); if (!patrol) calm = 1.5; }
}
const place = (k: Car) => ({ x: k.x + Math.sin(k.yaw) * k.spec.ahead, z: k.z + Math.cos(k.yaw) * k.spec.ahead });
function lamps(k: Car, dark: boolean): number {
  if (k.small) return 0; let b: number = dark ? LIGHT.low : k.seed % 5 < 3 ? LIGHT.drl : 0; if (k.brakeLamp) b |= LIGHT.brake; if (k.hazard) b |= LIGHT.left | LIGHT.right; else if (k.turnSig < 0) b |= LIGHT.left; else if (k.turnSig > 0) b |= LIGHT.right; if (k.siren) b |= LIGHT.siren | LIGHT.low; if (k.flash > 0 && (k.flash * 7 | 0) % 2 === 0) b |= LIGHT.high | LIGHT.low; return b;
}
/** who strikes it just now: the share of the blow, his paint */ let from: { own: number; tint?: THREE.Color } | null = null;
/** the drawn car of a mover: the player's, one of the traffic, a parked one */ const bodyOf = (m: Mover): { paintColor: THREE.Color; scrape(x: number, y: number, z: number, dx: number, dz: number, k: number, tint?: THREE.Color): void; thump?(x: number, y: number, z: number, nx: number, ny: number, nz: number, v: number, whole?: boolean): void } | null => (m.kind === 'player' ? c.sys.player?.view : (m.tag as any)?.h ?? handles.get(m.tag)) ?? null;
function mover(k: Car): Mover {
  const m: Mover = { id: ID0 + k.id, kind: 'car', x: k.x, y: k.y, z: k.z, vx: 0, vz: 0, yaw: k.yaw, hl: k.hl, hw: k.hw, mass: k.spec.mass, tag: k, struck(x, z, nx, nz, v, by) { const n = T.count.crash; from = { own: shareOf(k.spec.mass, by.mass), tint: bodyOf(by)?.paintColor }; T.strike(k, x, z, nx, nz, v, by.mass); if (T.count.crash === n && v > 2.5) handles.get(k)?.hit(x, k.y + .6, z, nx, 0, nz, v * from.own, 'car', from.tint); from = null; } }; return m;
}
const sys: System & Record<string, any> = {
  name: 'traffic', cars: [] as Car[], clock: 0,
  async init(ctx) {
    c = ctx; life = await loadLife(c); const fleet = () => (c.sys.cars as CarsApi | undefined)?.fleet, G = (x: number, z: number, near: number) => c.ground.at(x, z, near)?.y ?? near - .4;
    const at = c.q.get('traffic'), N = at !== null ? Number(at) : c.quality === 'low' ? 90 : c.quality === 'medium' ? 120 : 155; if (N === 0) { sys.update = undefined; }
    T = new Traffic(life.net, {
      get hour() { return c.env.hour; }, get night() { return c.env.night; }, get rain() { return c.env.rain; }, focus: c.focus, player: null, people: [], hidden: (x, y, z) => life.hidden(x, y, z, 360), seen: (x, y, z) => { const e = c.camera.matrixWorld.elements, dx = x - e[12], dy = y - e[13], dz = z - e[14], d = Math.hypot(dx, dy, dz) || 1; return d < 20 || -(dx * e[8] + dy * e[9] + dz * e[10]) / d > .25; }, zone: (x, z) => life.zones.at(x, z),
      pick: (r, zone, x, z) => { const b = r * 3571 % 1, day = c.env.hour > 6 && c.env.hour < 22.5 && c.env.rain < .3; /* bicycles where people ride them */ if (b < (/ocean|south/.test(zone) ? .055 : /wyn|bay|brick|venet|edge/.test(zone) ? .03 : /key_largo/.test(zone) ? .07 : /port|mac|over/.test(zone) ? 0 : .012) * (day ? 1 : .25)) return 'bicycle' as unknown as FleetType; if (zone === 'key_largo' && b > .93 && day) return 'golfcart' as unknown as FleetType; if (/key_largo|overseas/.test(zone)) { /* pickups, old ones among them, off-roaders and vans; hardly a taxi */ const u = r * 6101 % 1, k: FleetType | null = u < .24 ? 'pickup' : u < .31 ? 'classic70' : u < .37 ? 'classic80' : u < .46 ? 'offroad' : u < .52 ? 'van' : null; if (k) return x === undefined ? k : fleet()?.vary(k, x, z!, r, false, zone) ?? k; } const q = r * 7919 % 1, t = fleet()?.pick(r, false, zone) ?? 'sedan', /* (more fast and open cars where they are shown off) */ w = /ocean|south_beach|brickell|star|bayfront/.test(zone) && q < .07 && !/bus|van|truck|police|taxi/.test(t) ? (q < .045 ? 'coupe' : q < .055 ? 'muscle' : 'convertible') : t; return x === undefined ? w : fleet()?.vary(w, x, z!, r, false, zone) ?? w; }, spec: specOf, walls: (x, z, r, w, p) => c.solids.near(x, z, r, w, (a, b, d, e, f, g) => p(a, b, d, e, f, g)), ground: G,
      open(x, y, z, r) { const g = c.ground.at(x, z, y + .3); if (!g || !(g.kind === KIND.asphalt || g.kind === KIND.bridge || g.kind === KIND.parking || g.kind === KIND.curb) || Math.abs(g.y - y) > .4) return false; let ok = true; c.solids.near(x, z, r, (x0, z0, x1, z1, y0, y1) => { if (y1 < y + .3 || y0 > y + 1.6) return; const dx = x1 - x0, dz = z1 - z0, k = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x0 + dx * k - x, z0 + dz * k - z) < r) ok = false; }, (px, pz, pr, y0, y1) => { if (y1 > y + .3 && y0 < y + 1.6 && Math.hypot(px - x, pz - z) < pr + r) ok = false; }); if (ok) for (const m of c.movers.near(x, z, r + 3)) if (m.kind === 'car' && !(m.tag instanceof Car)) { const s = Math.sin(m.yaw), q = Math.cos(m.yaw), dx = x - m.x, dz = z - m.z; if (Math.abs(dx * s + dz * q) < m.hl + r && Math.abs(dx * q - dz * s) < m.hw + r) { ok = false; break; } } return ok; },
      say(what, k, d) {
        if (what === 'new') { const F = fleet(); if (isSmall(k.type)) { const h = rider(c, k, () => { k.dead = true; }); if (h) handles.set(k, h); else k.dead = true; } else if (F) handles.set(k, F.add(k.type, { seed: k.seed, at: [k.x, k.z] })); }
        else if (what === 'gone') { handles.get(k)?.remove(); handles.delete(k); const m = movers.get(k); if (m) { c.movers.all.delete(m); movers.delete(k); } if (k.out) c.emit('driver_in', { car: k.id }); }
        else if (what === 'horn') c.emit('horn', { x: k.x, y: k.y + 1, z: k.z, by: ID0 + k.id, dur: d, type: k.type });
        else if (what === 'skid') c.emit('skid', { x: k.x, y: k.y, z: k.z, v: k.v });
        else if (what === 'crash') { if (d.v > 1.2) { const h = handles.get(k); h?.hit(d.x, k.y + .6, d.z, d.nx, 0, d.nz, d.v * (from?.own ?? d.own ?? 1), from || d.own ? 'car' : 'wall', from?.tint); if (h && k.rig && h.damage > .42) k.rig.hurt = Math.max(k.rig.hurt, 20); /* (it does not drive on like this) */ if (!me || Math.hypot(d.x - me.x, d.z - me.z) > 4) c.emit('crash', { x: d.x, y: k.y + .6, z: d.z, v: d.v, by: ID0 + k.id }); } }
        else if (what === 'driver_out' || what === 'driver_in') { const h = handles.get(k) as any, s = Math.sin(k.yaw), q = Math.cos(k.yaw), e = k.spec.eye; if (h && 'driver' in h) { if (what === 'driver_out') { k.handle = h.driver; h.driver = -1; } else if (k.handle !== null) h.driver = k.handle; } /* he gets out on his side (the car's left) */ const w = k.hw + .55; c.emit(what, { car: k.id, x: k.x + q * w + s * e[2], y: k.y, z: k.z - s * w + q * e[2], yaw: k.yaw, cx: k.x, cz: k.z, seed: k.seed }); }
      },
    }, life.things.busstop); T.max = N; sys.cars = T.cars; sys.sim = T; sys.net = life.net; parked = sys.parked = new ParkedCars(c, life, T);
    c.on('crash', (e) => { if (me && e.by === me.id && e.v > 3) wild += Math.min(.4, e.v * .03); }); const hoot = (e: any) => { if (e?.by !== undefined || !me) return; T.hoot(me.x, me.z, me.yaw); }; c.on('horn', hoot); c.on('flash', hoot); c.progress('traffic', 1);
  },
  bodyOf, /** how wildly the player drives; above 1 a patrol is sent (stars: play/ui/wanted.ts) */ get wild() { return wild; }, /** a parked car that drives off keeps its body */ adopt(k: Car, h: FleetHandle) { handles.set(k, h); },
  /** test: a police car now */ call() { return patrol = T.dispatch(); }, /** the car's driver-side door */ door(k: { x: number; z: number; yaw: number; type: FleetType }) { const sp = SPECS[k.type], s = Math.sin(k.yaw), q = Math.cos(k.yaw), w = sp.width / 2 + .42; return { x: k.x + q * w + s * sp.eye[2], z: k.z - s * w + q * sp.eye[2] }; },
  signal(g: number) { const s = life?.net.light(g, T.t); return s === GREEN ? 'green' : s === YELLOW ? 'yellow' : 'red'; },
  at(x: number, z: number, r: number): Car[] { return T.cars.filter((k) => (k.x - x) ** 2 + (k.z - z) ** 2 < r * r); },
  update(dt: number) {
    const t0 = performance.now(), F = (c.sys.cars as CarsApi | undefined)?.fleet; if (!F) return; if (!me || !c.movers.all.has(me)) { me = null; for (const m of c.movers.all) if (m.kind === 'player') me = m; }
    { /* when the player walks he is one of those on foot, and his car something that stands there */ const on = !!c.sys.player?.foot?.on, L = c.sys.crowd?.onRoad ?? []; T.w.player = on ? null : me as Actor | null; if (on && me) { const f = c.sys.player.here ?? c.sys.player.foot, G = c.ground.at(f.x, f.z, f.y + .3); /* (START's foot.ts may have put him there already) */ const own = L.find((q: any) => Math.abs(q.x - f.x) + Math.abs(q.z - f.z) < .3); if (own) own.me = true; else if (!G || G.kind === KIND.asphalt || G.kind === KIND.bridge) L.push({ x: f.x, y: f.y, z: f.z, vx: f.vx ?? 0, vz: f.vz ?? 0, yaw: f.yaw, hl: .3, hw: .3, me: true, v: Math.abs(f.speed ?? 0) }); /* his car */ L.push({ x: me.x, y: me.y, z: me.z, vx: me.vx, vz: me.vz, yaw: me.yaw, hl: me.hl, hw: me.hw, corpse: true }); } T.w.people = L; } for (let left = Math.min(dt, .1); left > 1e-4; left -= .034) T.step(Math.min(left, .034)); sys.clock = T.t; watch(dt); const dark = c.env.night > .16 || c.env.rain > .12 || c.env.storm > .4 || c.env.fog > .3;
    for (const k of T.cars) {
      const h = handles.get(k); if (!h) continue; h.set(k.x, k.y, k.z, k.yaw, k.pitch, k.roll, k.steer, k.spin, lamps(k, dark)); h.lean(k.leanP, k.leanR); let m = movers.get(k); if (k.far > 150) { if (m) { c.movers.all.delete(m); movers.delete(k); } continue; } if (!m) { m = mover(k); movers.set(k, m); c.movers.all.add(m); }
      const p = place(k); m.x = p.x; m.y = k.y; m.z = p.z; m.yaw = k.yaw; if (k.rig && k.mode !== 'drive') { m.vx = k.rig.vx; m.vz = k.rig.vz; } else { m.vx = Math.sin(k.yaw) * k.v; m.vz = Math.cos(k.yaw) * k.v; }
    }
    parked.update(dt, me); ms = ms * .95 + (performance.now() - t0) * .05;
  },
  stats() { return { ...T.stats(), wild: +wild.toFixed(2), patrol: patrol ? Math.round(patrol.far) : null, parked: parked.count, cpu: +ms.toFixed(2) }; },
};
export default sys;
