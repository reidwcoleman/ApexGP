import type { Ctx, Mover, System } from '../ctx';
import { LIGHT, SPECS, type CarsApi, type FleetHandle, type FleetType } from '../cars/api';
import { Car, Traffic, type Actor } from '../life/drive';
import { loadLife, type Life } from '../life/data';
import { GREEN, YELLOW } from '../life/net';
import { ParkedCars } from '../life/parked';
/** Cars that drive and cars that stand at the kerb. The thinking is in life/drive.ts, the drawing in cars/fleet.ts; this file ties them to the game.
 *  ctx.sys.traffic: `signal(group)` 'red' | 'yellow' | 'green', `cars` (all drivers), `at(x, z, r)` cars near a place, `clock` seconds of the lamps' cycles.
 *  Events sent: horn {x, y, z, by, dur, type}, skid {x, y, z, v}, crash {x, y, z, v, by, with}, driver_out / driver_in {car, x, y, z, yaw}, alarm {x, y, z}. Listened to: horn and flash of the player (those ahead make room). */
const ID0 = 1000; let c: Ctx, life: Life, T: Traffic, parked: ParkedCars, me: Mover | null = null, ms = 0;
/** what the player's car can run into: one per car nearby */
const movers = new Map<Car, Mover>(), handles = new Map<Car, FleetHandle>();
const place = (k: Car) => ({ x: k.x + Math.sin(k.yaw) * k.spec.ahead, z: k.z + Math.cos(k.yaw) * k.spec.ahead });
function lamps(k: Car, dark: boolean): number {
  let b: number = dark ? LIGHT.low : k.seed % 5 < 3 ? LIGHT.drl : 0; if (k.brakeLamp) b |= LIGHT.brake; if (k.hazard) b |= LIGHT.left | LIGHT.right; else if (k.turnSig < 0) b |= LIGHT.left; else if (k.turnSig > 0) b |= LIGHT.right; if (k.siren) b |= LIGHT.siren; return b;
}
function mover(k: Car): Mover {
  const m: Mover = { id: ID0 + k.id, kind: 'car', x: k.x, y: k.y, z: k.z, vx: 0, vz: 0, yaw: k.yaw, hl: k.hl, hw: k.hw, mass: k.spec.mass, tag: k, struck(x, z, nx, nz, v, by) { T.strike(k, x, z, nx, nz, v, by.mass); if (v > 1.5) handles.get(k)?.hit(x, k.y + .6, z, nx, 0, nz, v); } }; return m;
}
const sys: System & Record<string, any> = {
  name: 'traffic', cars: [] as Car[], clock: 0,
  async init(ctx) {
    c = ctx; life = await loadLife(c); const fleet = () => (c.sys.cars as CarsApi | undefined)?.fleet, G = (x: number, z: number, near: number) => c.ground.at(x, z, near)?.y ?? near - .4;
    const at = c.q.get('traffic'), N = at !== null ? Number(at) : c.quality === 'low' ? 90 : c.quality === 'medium' ? 120 : 155; if (N === 0) { sys.update = undefined; }
    T = new Traffic(life.net, {
      get hour() { return c.env.hour; }, get night() { return c.env.night; }, get rain() { return c.env.rain; }, focus: c.focus, player: null, people: [], hidden: (x, y, z) => life.hidden(x, y, z), zone: (x, z) => life.zones.at(x, z),
      pick: (r, zone) => fleet()?.pick(r, false, zone) ?? 'sedan', spec: (t: FleetType) => SPECS[t], walls: (x, z, r, w, p) => c.solids.near(x, z, r, w, (a, b, d, e, f, g) => p(a, b, d, e, f, g)), ground: G,
      say(what, k, d) {
        if (what === 'new') { const F = fleet(); if (F) handles.set(k, F.add(k.type, { seed: k.seed })); }
        else if (what === 'gone') { handles.get(k)?.remove(); handles.delete(k); const m = movers.get(k); if (m) { c.movers.all.delete(m); movers.delete(k); } if (k.out) c.emit('driver_in', { car: k.id }); }
        else if (what === 'horn') c.emit('horn', { x: k.x, y: k.y + 1, z: k.z, by: ID0 + k.id, dur: d, type: k.type });
        else if (what === 'skid') c.emit('skid', { x: k.x, y: k.y, z: k.z, v: k.v });
        else if (what === 'crash') { if (d.v > 1.2) { handles.get(k)?.hit(d.x, k.y + .6, d.z, d.nx, 0, d.nz, d.v); if (!me || Math.hypot(d.x - me.x, d.z - me.z) > 4) c.emit('crash', { x: d.x, y: k.y + .6, z: d.z, v: d.v, by: ID0 + k.id }); } }
        else if (what === 'driver_out' || what === 'driver_in') { const h = handles.get(k) as any, s = Math.sin(k.yaw), q = Math.cos(k.yaw), e = k.spec.eye; if (h && 'driver' in h) { if (what === 'driver_out') { k.handle = h.driver; h.driver = -1; } else if (k.handle !== null) h.driver = k.handle; } /* he gets out on his side (the car's left) */ const w = k.hw + .55; c.emit(what, { car: k.id, x: k.x + q * w + s * e[2], y: k.y, z: k.z - s * w + q * e[2], yaw: k.yaw, cx: k.x, cz: k.z, seed: k.seed }); }
      },
    }, life.things.busstop); T.max = N; sys.cars = T.cars; sys.sim = T; sys.net = life.net; parked = sys.parked = new ParkedCars(c, life, T);
    const hoot = (e: any) => { if (e?.by !== undefined || !me) return; T.hoot(me.x, me.z, me.yaw); }; c.on('horn', hoot); c.on('flash', hoot); c.progress('traffic', 1);
  },
  /** a parked car that drives off keeps its body */ adopt(k: Car, h: FleetHandle) { handles.set(k, h); },
  signal(g: number) { const s = life?.net.light(g, T.t); return s === GREEN ? 'green' : s === YELLOW ? 'yellow' : 'red'; },
  at(x: number, z: number, r: number): Car[] { return T.cars.filter((k) => (k.x - x) ** 2 + (k.z - z) ** 2 < r * r); },
  update(dt: number) {
    const t0 = performance.now(), F = (c.sys.cars as CarsApi | undefined)?.fleet; if (!F) return; if (!me || !c.movers.all.has(me)) { me = null; for (const m of c.movers.all) if (m.kind === 'player') me = m; }
    T.w.player = me as Actor | null; T.w.people = c.sys.crowd?.onRoad ?? []; for (let left = Math.min(dt, .1); left > 1e-4; left -= .034) T.step(Math.min(left, .034)); sys.clock = T.t; const dark = c.env.night > .16 || c.env.rain > .25;
    for (const k of T.cars) {
      const h = handles.get(k); if (!h) continue; h.set(k.x, k.y, k.z, k.yaw, k.pitch, k.roll, k.steer, k.spin, lamps(k, dark)); h.lean(k.leanP, k.leanR); let m = movers.get(k); if (k.far > 150) { if (m) { c.movers.all.delete(m); movers.delete(k); } continue; } if (!m) { m = mover(k); movers.set(k, m); c.movers.all.add(m); }
      const p = place(k); m.x = p.x; m.y = k.y; m.z = p.z; m.yaw = k.yaw; if (k.rig && k.mode !== 'drive') { m.vx = k.rig.vx; m.vz = k.rig.vz; } else { m.vx = Math.sin(k.yaw) * k.v; m.vz = Math.cos(k.yaw) * k.v; }
    }
    parked.update(dt, me); ms = ms * .95 + (performance.now() - t0) * .05;
  },
  stats() { return { ...T.stats(), parked: parked.count, cpu: +ms.toFixed(2) }; },
};
export default sys;
