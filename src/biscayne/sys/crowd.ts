import type { Ctx, System } from '../ctx';
import { ROOT } from '../bx';
import type { ClipName, PeopleSystem, PersonView } from '../people/api';
import { loadLife } from '../life/data';
import { Folks } from '../life/folk';
import { GearBox } from '../life/gear';
import { Voices } from '../life/voice';
/** People in the streets, at the tables, on the beach: life/folk.ts thinks, people/* draws. ctx.sys.crowd: `folks`, `onRoad` (who stands on the roadway, for the drivers).
 *  Listens to: scare, crash, driver_out, driver_in. Sends: shout {x, y, z, female, why: danger | cheer | fear | hit | angry}. */
let c: Ctx, F: Folks | null = null, gear: GearBox | null = null, ms = 0, helpT = 0;
/** drivers who got out to look at the damage and shout */
const out = new Map<number, { v: PersonView; t: number; hx: number; hz: number; x: number; z: number; y: number; yaw: number; cx: number; cz: number; back: boolean }>();
const sys: System & Record<string, any> = {
  name: 'crowd', onRoad: [] as any[],
  async init(ctx) {
    c = ctx; if (c.q.get('crowd') === '0') { sys.update = undefined; return; } const [life, water] = await Promise.all([loadLife(c), fetch(ROOT + 'geo/water.json').then((r) => r.json())]), P = c.sys.people as PeopleSystem | undefined; if (!P?.spawn) { sys.update = undefined; return; } gear = new GearBox(); await gear.init(c).catch((e) => { console.warn('crowd: no gear', e); gear = null; }); F = new Folks(c, life, P, water.beach, gear); const n = c.q.get('crowd'); F.max = n ? Number(n) : c.quality === 'low' ? 110 : c.quality === 'medium' ? 170 : c.quality === 'ultra' ? 320 : 280; sys.folks = F; sys.onRoad = F.onRoad;
    new Voices(c);
    c.on('scare', (e) => F!.scare(e.x, e.z, e.r ?? 15, e.why ?? '')); c.on('crash', (e) => F!.crash(e.x, e.z, e.v));
    c.on('driver_out', (e) => { const v = P.spawn({ seed: e.seed, place: 'street', x: e.x, y: e.y, z: e.z, yaw: Math.atan2(e.x - e.cx, e.z - e.cz) }); const s = Math.sin(e.yaw), q = Math.cos(e.yaw); out.set(e.car, { v, t: 0, hx: e.x + s * 1.5, hz: e.z + q * 1.5, x: e.x, y: e.y, z: e.z, yaw: Math.atan2(q, -s), cx: e.cx, cz: e.cz, back: false }); });
    c.on('driver_in', (e) => { const o = out.get(e.car); if (o) { o.v.remove(); out.delete(e.car); } }); c.progress('crowd', 1);
  },
  update(dt: number) {
    if (!F) return; const t0 = performance.now(); F.update(dt); gear?.update(c.camera.position); if ((helpT -= dt) < 0) { helpT = .7; F.help(); }
    for (const o of out.values()) { if (o.v.state !== 'up') continue; o.t += dt; const me = [...c.movers.all].find((m) => m.kind === 'player'), tx = o.hx, tz = o.hz, d = Math.hypot(tx - o.x, tz - o.z), say = (n: ClipName) => o.v.play(n, .4, { loop: true }); if (d > .2 && o.t < 6) { const a = Math.atan2(tx - o.x, tz - o.z); o.yaw = a; o.x += Math.sin(a) * 1.1 * dt; o.z += Math.cos(a) * 1.1 * dt; o.v.move(1.1); } else { o.v.move(0); if (me && Math.hypot(me.x - o.x, me.z - o.z) < 22) { const a = Math.atan2(me.x - o.x, me.z - o.z) - o.yaw; o.yaw += (a - 2 * Math.PI * Math.round(a / (2 * Math.PI))) * Math.min(1, dt * 3); o.v.look(me.x, me.y + 1.2, me.z); say(Math.floor(o.t / 5) % 3 === 1 ? 'talk_excited' : 'angry'); } else say(o.t % 14 < 7 ? 'phone_call' : 'arms_crossed'); } o.v.set(o.x, o.y, o.z, o.yaw); F.onRoad.push({ x: o.x, y: o.y, z: o.z, vx: 0, vz: 0, yaw: 0, hl: .35, hw: .35 }); }
    ms = ms * .95 + (performance.now() - t0) * .05;
  },
  stats() { return { folk: F?.all.length ?? 0, ...F?.count, onRoad: F?.onRoad.length ?? 0, cpu: +ms.toFixed(2) }; },
};
export default sys;
