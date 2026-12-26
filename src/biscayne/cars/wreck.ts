import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
import { litter, scatter } from './debris';
import type { Against, Crumple } from './damage';
import { fall, tear, type From, type Piece } from './pieces';
import { burst, gouge, harm, heal } from '../fx/crash';
/** One blow on one car, from the metal to the smoke: bends the grid (damage.ts), takes parts off (pieces.ts), throws bits and glass (debris.ts), lets it steam and drip (fx/crash.ts). The player's cars and the traffic both come through here */
export interface Shell { crumple: Crumple; /** body -> world now; null when the car is gone */ at: () => THREE.Matrix4 | null; /** cut parts out of this mesh */ geo: THREE.BufferGeometry; runs: [number, number][]; scale: number; /** which piece a triangle of a hero belongs to is written in the file; street cars are cut by place */ named: boolean; paint: THREE.Color; paint2: THREE.Color; vx: number; vz: number; /** height of the road */ floor: number }
const inv = new THREE.Matrix4(), P = new THREE.Vector3(), D = new THREE.Vector3(), W = new THREE.Vector3(), hung = new WeakMap<Crumple, Piece[]>();
/** (x, y, z) where, (dx, dz) the way it is pushed, v m/s as if against a wall. tint: paint of the other car. Returns metres of metal bent */
export function strike(c: Ctx, s: Shell, x: number, y: number, z: number, dx: number, dz: number, v: number, what: Against, tint?: THREE.Color): number {
  const B = s.at(); if (!B) return 0; const at = B.clone(), k = s.crumple, S = k.s; inv.copy(at).invert(); P.set(x, y, z).applyMatrix4(inv); D.set(dx, 0, dz).transformDirection(inv); if (v < 1) return 0; const o = k.blow(P, D, v, what, tint), H = Math.hypot(dx, dz) || 1, nx = dx / H, nz = dz / H; if (S.two) return 0;
  const from = (is: From['is']): From => ({ geo: s.geo, runs: s.runs, scale: s.scale, is, paint: s.paint, paint2: s.paint2, bent: k, at, live: s.at }), wild = 1 + v * .35, glass = o.broke.some((b) => /lamp/.test(b)), [zf, yf, zr, yr] = S.cut;
  for (const b of o.broke) { const f = b === 'bumperF', r = b === 'bumperR', sg = b === 'mirrorL' ? 1 : b === 'mirrorR' ? -1 : 0; if (f || r) { const p = tear(c, from(s.named ? (_x, _y, _z, part) => part === (f ? 1 : 2) : (_x, qy, qz, part) => part === 0 && (f ? qz > zf && qy < yf : qz < zr && qy < yr)), s.vx * .7 + nx * v * .12 + (Math.random() - .5) * 2, 1 + v * .05, s.vz * .7 + nz * v * .12 + (Math.random() - .5) * 2, wild, 9, v < 14 ? (P.x > 0 ? 1 : -1) : 0); if (p?.on) hung.set(k, [...(hung.get(k) ?? []), p]); }
    if (sg) tear(c, from(s.named ? (_x, _y, _z, part) => part === (sg > 0 ? 3 : 4) : (qx, qy, qz, part) => part === 0 && Math.sign(qx) === sg && Math.abs(Math.abs(qx) - S.mirror[0]) < .15 && Math.abs(qy - S.mirror[1]) < .14 && Math.abs(qz - S.mirror[2]) < .17), s.vx * .6 + nx * v * .1, 1.6, s.vz * .6 + nz * v * .1, wild * 1.6, 1.4);
    if (/^glass/.test(b)) { W.set(b === 'glassB' ? 0 : (b === 'glassL' ? 1 : -1) * S.hw * .86, S.H * .72, b === 'glassB' ? S.wr + .1 : S.zc).applyMatrix4(at); scatter(c, W.x, W.y, W.z, s.floor, nx, nz, Math.min(9, v), s.paint, 'cubes'); } }
  // a bumper that hangs is torn away by the next hard blow at that end
  if (v > 11) for (const p of hung.get(k) ?? []) if (p.on && p.on.t > .4 && (p.on.front > 0) === (o.end === 0)) { p.on = undefined; p.vx = s.vx * .6; p.vz = s.vz * .6; p.vy = 1.5; }
  if (o.depth > .05) scatter(c, x, Math.min(y, s.floor + .75), z, s.floor, nx, nz, v, s.paint, glass ? 'lamp' : 'none'); if (v > 3.5) burst(x, y, z, nx, nz, s.vx, s.vz, v, what !== 'prop');
  if (v > 15 && o.end < 2) { const l = Math.min(1.4, v * .05); gouge(x + nx * l * .6, s.floor, z + nz * l * .6, nx, nz, l, .35, .7); }
  // the engine side of it
  const front = k.worn[0], hurt = S.nose ? front : Math.max(front * .7, k.worn[1]); if (front > .3 || (!S.nose && k.worn[1] > .3)) { const eng = !S.nose && k.worn[1] > front, zz = eng ? S.zc - S.hl + .55 + k.worn[1] * .6 : S.zc + S.hl - .35 - front * .8, yy = eng ? S.H * .72 : S.hood + .02, vv = Math.min(1, (hurt - .22) / .45); harm(k, (q) => { const M = s.at(); if (!M) return false; q.set(0, yy, zz).applyMatrix4(M); return true; }, Math.min(1, .3 + vv), vv > .45 ? vv : 0, .35 + vv * .6, v > 25 && hurt > .62 && what !== 'car' || v > 29 ? .8 : 0); }
  return o.depth;
}
/** whole again */ export function mend(k: Crumple) { for (const p of hung.get(k) ?? []) { p.age = 0; if (p.on) { p.on = undefined; p.y -= 60; p.still = 9; p.mesh.visible = false; } } hung.delete(k); heal(k); k.clear(); }
/** what flies when things in the street are struck: glass of lamps, newspapers, soil and leaves; old fronds out of a palm */
export function street(c: Ctx) {
  const white = new THREE.Color(.5, .5, .5); c.on('prop_down', (e) => { const F = c.focus; if (Math.hypot(e.x - F.x, e.z - F.z) > 90) return; const t = e.type as string, vx = e.vx ?? 0, vz = e.vz ?? 0, v = Math.hypot(vx, vz) || 1, put = (n: number, s: number, r: number, g: number, b: number, light = true, up = .5) => litter(c, e.x, e.y + up, e.z, e.y, vx, vz, n, s, r, g, b, light);
    if (/^(lamp|signal)/.test(t)) scatter(c, e.x, e.y + 1, e.z, e.y, vx / v, vz / v, 7, white, 'lamp'); else if (/^newsbox/.test(t)) put(16, .30, .62, .60, .55); else if (/^(bin|beachbin|rubbish|bigbelly)/.test(t)) { put(9, .16, .55, .52, .46); put(7, .10, .25, .08, .05); put(5, .12, .03, .10, .16); } else if (/^(hedge|bush|plant)/.test(t)) { put(20, .055, .030, .075, .016); if (/bougain|hibiscus|ixora/.test(t)) put(10, .05, .42, .03, .10); } else if (/^planter/.test(t)) { put(14, .06, .045, .028, .016, false); put(8, .08, .03, .07, .015); } else if (t === 'cafe') { put(6, .13, .7, .69, .66); scatter(c, e.x, e.y + .7, e.z, e.y, vx / v, vz / v, 6, white, 'lamp'); } else if (/^fence_picket|barricade/.test(t)) put(9, .11, .5, .48, .44, false);
    if (e.mass > 20) burst(e.x, e.y + .3, e.z, 0, 0, vx * .3, vz * .3, Math.min(14, v * .6), e.mass > 100); });
  c.on('crash', (e) => { if (e.what !== 'post' || e.v < 3) return; const F = c.focus, p = c.sys.props?.knock?.shake?.(e.x, e.z, F.vx || Math.sin(F.yaw), F.vz || Math.cos(F.yaw), e.v); if (!p) return; if (/palm/.test(p.name)) { const n = Math.min(4, Math.floor((e.v - 2) * .28 + Math.random())); for (let i = 0; i < n; i++) fall(c, p.x, p.y + p.h * .86, p.z, Math.random() < .6); } else litter(c, p.x, p.y + 3.2, p.z, p.y, 0, 0, 14, .06, .035, .075, .018); });
}
