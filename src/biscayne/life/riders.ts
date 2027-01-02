import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import type { PersonView } from '../people/api';
import { LIGHT, type FleetHandle, type FleetType } from '../cars/api';
import type { Car } from './drive';
import type { Gear } from './gear';
import { dice } from './net';
import { SMALL, type SmallType } from './small';
/** Bicycles and golf carts among the cars: a handle like those of cars/fleet.ts, made of a piece of gear and one or two people. Struck, the rider becomes one of the crowd and falls like everybody else, the bicycle lies there. */
export function rider(c: Ctx, k: Car, gone: () => void): FleetHandle | null {
  const F = c.sys.crowd?.folks, P = c.sys.people, G = F?.G; if (!F || !P?.spawn || !G) return null; const r = dice(k.seed), kind = k.type as unknown as SmallType, bike = kind === 'bicycle', keys = /key|over/.test(F.life.zones.at(k.x, k.z)), tint = bike ? (r() < .5 ? 0x2c6fb8 : [0xe8e6e0, 0x1f2226, 0xc8372d, 0x2f8f6b, 0xe7a13a, 0xf0c8c0][Math.floor(r() * 6)]) : [0xf0ede4, 0x2f7f8f, 0xc8443a, 0x8fbf5a, 0x3a5fa8, 0xe8b040][Math.floor(r() * 6)], g: Gear = G.add(bike ? 'bike' : 'golfcart', tint), who: { v: PersonView; l: number; f: number; h: number }[] = [], place = bike ? (r() < .35 ? 'sport' : keys ? 'keys' : 'street') : keys ? 'keys' : 'street';
  const add = (l: number, f: number, h: number, clip: string) => { const v = F.somebody({ seed: 20000000 + (k.seed + who.length * 977) % 9000000, place, x: k.x, y: k.y, z: k.z, yaw: k.yaw, bag: false }) as PersonView; v.move(0); v.play(clip as any, .01, { loop: true }); who.push({ v, l, f, h }); }; if (bike) add(0, 0, 0, 'cycle'); else { add(.27, -.02, .33, 'sit_drive'); if (r() < .55) add(-.27, -.02, .33, r() < .5 ? 'sit' : 'sit_talk'); }
  let out = false; const free = () => { if (out) return; out = true; g.remove(); for (const w of who) w.v.remove(); };
  return { type: k.type as FleetType, spec: SMALL[kind], paintColor: new THREE.Color(tint), damage: 0,
    set(x, y, z, yaw, _p, roll, _s, wheel, lights) { if (out) return; const s = Math.sin(yaw), q = Math.cos(yaw); let crank = 0; if (bike) { const a = (who[0].v as any).a; if (a?.name === 'cycle') { const go = k.v > .5 && k.a > -.6; a.rate += ((go ? Math.min(1.3, .25 + k.v * .19) : 0) - a.rate) * .12; crank = 6.2832 + a.t / a.c.seconds * 6.2832; } if (k.v < .3 && k.still > .8 && a?.name === 'cycle') { /* off the saddle, both feet on the ground, hands on the bar */ who[0].v.play('idle', .35); who[0].v.play('push', .3, { layer: 'upper', loop: true }); who[0].f = .20; } else if (k.v > .5 && a?.name !== 'cycle') { who[0].v.play(null, .2, { layer: 'upper' }); who[0].v.play('cycle', .3, { loop: true }); who[0].f = 0; } } void lights; void LIGHT; g.set(x, y, z, yaw, wheel, crank, bike ? roll * .6 + (k.v < .3 && k.still > .8 ? .05 : 0) : 0); for (const w of who) w.v.set(x + q * w.l + s * w.f, y + w.h, z - s * w.l + q * w.f, yaw); },
    lean() {}, hit(x, _y, z, dx, _dy, dz, v) { void x; void z; if (out || v < 1.2) return 0; out = true; const me = F.car ?? { vx: dx * v, vz: dz * v, hw: 1, hl: 2.3 }; for (const w of who) F.thrown(w.v, dx, dz, Math.max(v, 3), me); if (bike) F.drop(g, k.x, k.y, k.z, k.yaw); else { F.litterAdd(g, 60); } gone(); return .2; },
    scrape() {}, thump() {}, remove: free } as FleetHandle;
}
