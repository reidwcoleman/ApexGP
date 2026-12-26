import * as THREE from 'three/webgpu';
import { Fn, float as _f, vec2, vec3 as _v3, vec4, mix, max, clamp, smoothstep as _ss, positionWorld, normalWorld, cameraViewMatrix, mx_noise_float, hash, floor, fract, sin, cos, length, normalize, positionViewDirection, normalView, step, dot, texture3D, dFdx, dFdy } from 'three/tsl';
import { U } from '../uniforms';
const float = _f as any, vec3 = _v3 as any, smoothstep = _ss as any;
void texture3D; void dFdx; void dFdy; void cos; void step; void dot;
/** Helpers for everyone's materials (TSL, also for the WebGL picture). See docs/biscayne/ENGINE.md */

const toView = (v: any) => (cameraViewMatrix as any).mul(vec4(v, 0)).xyz;
/** light of a glowing thing given in candela per square metre: phone 500, lit shop window 200-600, neon tube 1000-3000, LED wall by day 5000, brake lamp 3000, lit room through a window 20-150. By day it fades beside the sun by itself */
export const nits = (n: any) => float(n).mul(U.unit);

/** rings of falling drops on standing water: a small tilt (x, z) */
export const ripples: any = (Fn as any)(([p]: any) => { const o = vec2(0).toVar(); for (let k = 0; k < 2; k++) { const q = p.mul(k ? 3.1 : 2.2).add(k * 17.3), c: any = floor(q as any), id = c.x.mul(127.1).add(c.y.mul(311.7)).add(k * 71), t = fract(U.time.mul(1.15).add(hash(id))), turn = floor(U.time.mul(1.15).add(hash(id))), h = hash(id.add(turn.mul(13.7))), at = vec2(hash(id.add(turn.mul(3.1)).add(5)), hash(id.add(turn.mul(7.9)).add(9))).mul(.5).add(.25), d = fract(q).sub(at), r = length(d), w = r.sub(t.mul(.42)), ring = sin(w.mul(70)).mul(smoothstep(.05, 0, w.abs())).mul(t.oneMinus()).mul(h.lessThan(U.rain.mul(.9)).select(1, 0)); o.addAssign(d.div(max(r, .001)).mul(ring)); } return o; });

/** where water stands: 0 dry .. 1 deep; big soft basins with finer edges, in metres of the world */
export const puddleMask: any = (Fn as any)(([p, amount]: any) => { const n = mx_noise_float(p.mul(.16)).mul(.6).add(mx_noise_float(p.mul(.55).add(31)).mul(.3)).add(mx_noise_float(p.mul(2.3).add(7)).mul(.1)).mul(.5).add(.5), lim = mix(float(.92), float(.36), U.wet.mul(amount).clamp(0, 1)); return smoothstep(lim, lim.add(.13), n).mul(smoothstep(.02, .25, U.wet)); });

interface Wet { /** vec3, dry */ color: any; /** float, dry */ roughness: any; /** view-space normal (what goes into normalNode); left out = the surface's own */ normal?: any; /** 0 glazed .. 1 thirsty (asphalt .8, concrete .7, painted wall .3, tile .1): how much it darkens */ porosity?: number | any; /** 0 none .. 1 whole basins of water; only on ground that lies flat */ puddle?: number | any; /** height of the bumps 0..1, if known: water fills the low parts first */ height?: any }
/** Wet by U.wet, with puddles and rain rings. Give the dry values, use what comes back:
 *  `const w = wetSurface({ color, roughness, normal, porosity: .8, puddle: 1 }); m.colorNode = w.color; m.roughnessNode = w.roughness; m.normalNode = w.normal` */
export function wetSurface(o: Wet) {
  const p = positionWorld.xz, flat = smoothstep(.9, .985, (normalWorld as any).y), por = float(o.porosity ?? .6), n0 = o.normal ?? normalView, pud = o.puddle === undefined ? float(0) : puddleMask(p, float(o.puddle)).mul(flat), low = o.height ? smoothstep(.35, .7, float(o.height).oneMinus()).mul(U.wet) : float(0), w = U.wet.mul(mix(float(.55), float(1), (normalWorld as any).y.clamp(0, 1))).toVar(), pool = clamp(pud.add(low.mul(.35)), 0, 1).toVar();
  const dark = mix(float(1), mix(float(.82), float(.42), por), w), sat = mix(float(1), float(1.18), w.mul(por)), c = vec3(o.color).mul(dark), l = dot(c, vec3(.2126, .7152, .0722)), col = mix(mix(vec3(l), c, sat), c.mul(.7), pool);
  const grain = mx_noise_float((positionWorld as any).mul(31)).mul(.5).add(mx_noise_float((positionWorld as any).mul(83)).mul(.5)).mul(flat).mul(w); /* a wet road is not a mirror everywhere: the film lies over the grain */
  const film = mix(float(o.roughness), float(o.roughness).mul(.5).max(.16).add(grain.mul(.10)), w), rough = mix(film, float(.025), pool); const up = toView(vec3(0, 1, 0)), rip = ripples(p).mul(pool.mul(.5).add(.12)).mul(flat).mul(smoothstep(.02, .2, U.rain)), rv = toView(vec3(rip.x, 0, rip.y).mul(.35).add(vec3(grain, 0, mx_noise_float((positionWorld as any).mul(37).add(9)).mul(flat).mul(w)).mul(pool.oneMinus()).mul(.045))); const nn = normalize((mix as any)(n0, up, pool.mul(.96)).add(rv));
  return { color: col.max(0), roughness: rough.clamp(.02, 1), normal: nn, water: pool };
}
/** car paint: base with metal flakes under clear lacquer. Rain beads make it a little rougher */
export function coatPaint(o: { color: any; flake?: number; rough?: number }) {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: o.rough ?? .38, metalness: 0, clearcoat: 1, clearcoatRoughness: .015 }), f = o.flake ?? 0; m.metalnessNode = float(f * .55); const nv = max(dot(normalView, positionViewDirection), 0); m.colorNode = vec3(o.color).mul(mix(float(.55), float(1.12), nv.pow(1.4))); return m;
}
/** what is behind a window at night: rooms with their own lamp colour. `lit` 0..1, `tint` colour of the lamp */
export function cityGlass(o: { lit: any; tint: any }) { return { emissive: vec3(o.tint).mul(float(o.lit)).mul(U.night).mul(nits(14)) }; }
/** plain asphalt to stand on in tests (the ground builder has the real one) */
export function asphalt() { const m = new THREE.MeshStandardNodeMaterial(), p = positionWorld, g = mx_noise_float(p.mul(90)).mul(.5).add(mx_noise_float(p.mul(38)).mul(.5)), big = mx_noise_float(p.mul(.35)).mul(.5).add(.5), t = float(.075).add(g.mul(.022)).add(big.mul(.022)), w = wetSurface({ color: vec3(t, t.mul(.985), t.mul(.95)), roughness: float(.88).sub(g.mul(.06)), porosity: .75, puddle: .8 }); m.colorNode = w.color; m.roughnessNode = w.roughness; m.normalNode = w.normal; return m; }
