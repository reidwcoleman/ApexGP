import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx, System } from '../ctx';
import { LIGHT, PAINTS, SPECS, type CarOpts, type CarView, type CarsApi, type HeroId } from '../cars/api';
import { loadHero, makeHero } from '../cars/hero';
import { Many } from '../cars/fleet';
import { UnderMany } from '../cars/under';
import { detailTile } from '../cars/detail';
import { street } from '../cars/wreck';
import { ready, settle } from '../cars/debris';
import { parts, tumble, warm, type Piece } from '../cars/pieces';
import { burst, crashFx, gouge, smoulder, start } from '../fx/crash';
import { afterwards, pause } from '../packs';
import { inKeys, owns, saved } from '../play/save';
const { Fn, vec3, positionWorld, mix, smoothstep, abs, float, texture } = TSL as any;
/** All vehicles. `ctx.sys.cars.make('fulgor', { paint: 'giallo' })`, `ctx.sys.cars.fleet.add('sedan')`: see cars/api.ts.
 *  Turntable: ?only=cars&car=fulgor&paint=giallo[&turn=1][&lights=2][&fleet=1] */
let c: Ctx, shades: UnderMany | null = null; const look = new THREE.Vector3(), live = new Set<any>(), heroes: HeroId[] = ['fulgor', 'marea', 'brisa', 'mule'], there = new Set<HeroId>();
/** the player's own car is loaded first, the other two when the drive has begun or the garage asks */
const have = async (h: HeroId, aside = false) => { if (!there.has(h)) await loadHero(h, aside); there.add(h); };
const mine = (q: URLSearchParams): HeroId[] => { /* the beginning in the Keys and whoever owns nothing: the truck */ let kept = saved.car as string; if (inKeys(q) && !saved.story.begun || !q.has('drive') && !owns(kept)) kept = 'mule'; const w = q.get('car'); return q.get('only') || w === 'all' || w?.includes(',') ? heroes : [heroes.find((h) => h === w) ?? heroes.find((h) => h === kept) ?? 'fulgor']; };
const sys: System & CarsApi & Record<string, any> = {
  name: 'cars', SPECS, PAINTS, LIGHT, heroes, fleet: null as any, /** can `make` be asked for it yet? */ ready: (id: HeroId) => there.has(id), /** loads what is missing of the player's cars */ have: (id?: HeroId) => Promise.all((id ? [id] : heroes).map((h) => have(h))),
  make(id: HeroId, o: CarOpts = {}): CarView { const v = makeHero(c, id, o); live.add(v); const r = v.remove; v.remove = () => { live.delete(v); r(); }; return v; },
  async init(ctx) { c = ctx; start(c); ready(c); street(c); const w = warm(); c.scene.add(w); setTimeout(() => w.removeFromParent(), 20000); const q = ctx.q; let k = 0; const many = sys.fleet = new Many(ctx), just = q.get('fleet')?.split(','); const now = mine(q); for (const h of heroes) if (!now.includes(h) && owns(h)) /* (what he cannot drive yet comes when the garage asks) */ afterwards(() => pause(400).then(() => have(h, true))); await Promise.all([...now.map(async (h) => { await have(h); c.progress('cars', ++k / 6); }), q.get('fleet') === '0' ? null : many.load((f) => c.progress('cars', .5 + f / 2), just && just[0] !== '1' ? just : undefined)]); if (q.get('only') === 'cars' || q.has('car')) turntable(q); },
  update(dt) { let rear = false; for (const v of live) { v.frame(dt); rear ||= !!v.rear && v.group.visible; } (sys.fleet as Many).rear = rear; settle(dt); tumble(dt, rub); smoulder(dt); if (sys.turn) sys.turn(dt); if (sys.drive) sys.drive(dt); (sys.fleet as Many).update(); c.camera.getWorldDirection(look); (shades ??= new UnderMany(sys.fleet as Many, c.scene)).update(c.camera.position, look); },
  stats() { return { cars: live.size, fleet: sys.fleet.count, shown: (sys.fleet as Many).shown, parts: parts.list.length, stains: crashFx.stains, harmed: crashFx.sources }; },
};
/** a torn-off part drags over the road: sparks, a scratch behind it */ let rubT = 0; const rub = (p: Piece, x: number, y: number, z: number, v: number) => { const t = performance.now(); if (t - rubT < 45) return; rubT = t; const a = p.on ? 1 : Math.hypot(p.vx, p.vz) || 1, F = c.focus, dx = p.on ? Math.sin(F.yaw) : p.vx / a, dz = p.on ? Math.cos(F.yaw) : p.vz / a; c.sys.player?.fx?.sparks(x, y + .02, z, 0, 0, dx * v * .5, dz * v * .5, 2); gouge(x, y, z, dx, dz, Math.min(.9, v * .05), .06, .35); }; void burst;
/** a floor and one car, for looking */
function turntable(q: URLSearchParams) {
  const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = Fn(() => { const p = positionWorld.xz, n = texture(detailTile(), p.mul(.23)).b, f = texture(detailTile(), p.mul(1.9)).a, l = smoothstep(.06, .05, abs(p.x.sub(2.6))); return mix(vec3(.052).add(n.mul(.03)).add(f.mul(.035)), vec3(.62), l.mul(n.mul(.4).add(.6))); })() as any; m.roughnessNode = float(.88); const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), m); g.receiveShadow = true; c.scene.add(g);
  // ?fleet=1 (all sorts) or fleet=taxi,bus: they stand in rows
  if (q.has('fleet') && q.get('fleet') !== '0') { const F = sys.fleet as Many, names = [...F.info.keys()], list: any[] = []; sys.row = list; names.forEach((t, i) => { const h = F.add(t, { seed: i * 7 + Number(q.get('seed') ?? 1), paint: q.get('color') ? parseInt(q.get('color')!, 16) : undefined, driver: q.get('driver') !== '0' }); const x = (i % 6 - 2.5) * 4.2, z = Math.floor(i / 6) * 8.5; list.push({ h, x, z }); h.set(x, 0, z, 0, 0, 0, Number(q.get('steer') ?? 0), 0, Number(q.get('lights') ?? 1)); });
    // ?many=450: a crowd of them for timing
    const N = Number(q.get('many') ?? 0); for (let i = 0; i < N; i++) { const t = F.pick((i * .618) % 1, i % 3 !== 0, 'south_beach'), h = F.add(t, { seed: i, parked: i % 3 !== 0 }), x = (i % 10 - 4.5) * 5, z = 40 + Math.floor(i / 10) * 8; const go = i % 3 === 0; h.set(x, 0, z, go ? Math.PI : 0, 0, 0, 0, 0, go ? 2 : 0); if (go) list.push({ h, x, z, go }); } let tt = 0; sys.drive = (dt: number) => { tt += dt; for (const l of list) if (l.go) l.h.set(l.x, 0, l.z - tt * 8 % 60, Math.PI, 0, 0, 0, tt * 24, 2 | (tt % 6 > 4 ? 8 : 0)); }; }
  const id = q.get('car'); if (!id || id === '0') return; const ids = id === 'all' ? heroes : id.split(',') as HeroId[], paints = (q.get('paint') ?? '').split(','); let a = 0; const vs: CarView[] = [];
  for (const [i, k] of ids.entries()) { const v = sys.make(k, { paint: paints[i] || undefined }); v.set({ x: (i - (ids.length - 1) / 2) * 3.6, lights: Number(q.get('lights') ?? 1), steer: [Number(q.get('steer') ?? 0), Number(q.get('steer') ?? 0), 0, 0], dirt: Number(q.get('dirt') ?? .1) }); vs.push(v); }
  if (q.has('in')) { const v = vs[0], e = new THREE.Vector3(); v.inside(true); const o = c.camera.position; void o; sys.look = (dx = 0, dy = 0, fov = 62) => { v.eye(e); (globalThis as any).BB.cam(e.x, e.y, e.z, e.x + Math.sin(dx), e.y + dy, e.z + Math.cos(dx), fov); }; }
  sys.show = vs; sys.turn = (dt: number) => { a += dt * Number(q.get('turn') ?? 0); for (const v of vs) if (a) v.set({ yaw: a }); };
}
export default sys;
