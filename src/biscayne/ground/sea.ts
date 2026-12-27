import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { U } from '../uniforms';
import { ROOT } from '../bx';
/** The sea in numbers, twice: for shaders (TSL) and for whoever floats (plain JS). Both must stay the same.
 *  `d` = metres from the still waterline of the ocean beach, out to sea positive, up the beach negative. */
type N = any; const { Fn, clamp, exp, float, floor, fract, int, ivec2, max, min, mix, select, sin, smoothstep, textureLoad, vec2, vec3, vec4, dot } = TSL as any;
export const SEA_Y = 0, PERIOD = 7.4;
/** how high the sea runs: 1 on an ordinary day, up to 3 in a tropical storm (sys/water.ts sets both: shaders and plain numbers) */ export const high = { u: TSL.uniform(1) as any, v: 1 };
/** swell and chop: direction (x, z), length m, height m, how much of it the bay gets */
export const WAVES: [number, number, number, number, number][] = [[-.94, .34, 47, .15, 0], [-.99, -.14, 31, .10, 0], [-.82, .57, 19.7, .055, 0], [-.93, -.37, 12.3, .034, .22], [-.55, .83, 8.1, .021, .55], [-.98, .2, 5.3, .013, .8]];
const G = 9.81;
interface Shore { z0: number; dz: number; x: number[] }
export let shore: Shore; export let shoreTex: THREE.DataTexture;
/** 256 fixed random numbers, the same for both sides */ const RND = Float32Array.from({ length: 256 }, (_, i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }); let rndTex: THREE.DataTexture;
export async function loadShore() { if (shore) return; shore = await (await fetch(ROOT + 'ground/shore.json')).json(); const n = shore.x.length, f = new Float32Array(n); f.set(shore.x); shoreTex = new THREE.DataTexture(f, n, 1, THREE.RedFormat, THREE.FloatType); shoreTex.minFilter = shoreTex.magFilter = THREE.NearestFilter; shoreTex.needsUpdate = true; rndTex = new THREE.DataTexture(RND, 256, 1, THREE.RedFormat, THREE.FloatType); rndTex.minFilter = rndTex.magFilter = THREE.NearestFilter; rndTex.needsUpdate = true; }

/* ---- shaders ---- */
/** distance out to sea from the ocean beach (right within some 200 m; farther out only roughly) */
export const seaDist = (p: N): N => { const n = shore.x.length, u = clamp(p.y.sub(shore.z0).div(shore.dz), 0, n - 1.001).toVar(), i = floor(u), a = textureLoad(shoreTex, ivec2(int(i), 0)).r, b = textureLoad(shoreTex, ivec2(int(i).add(1), 0)).r; const s = b.sub(a).div(shore.dz); return p.x.sub(mix(a, b, u.sub(i))).div(s.mul(s).add(1).sqrt()); };
/** soft noise of one number */
const h1 = (x: N): N => textureLoad(rndTex, ivec2(int(floor(x)).bitAnd(255), 0)).r; const n1 = (x: N): N => { const i = floor(x), f = fract(x), u = f.mul(f).mul(f.mul(-2).add(3)); return mix(h1(i), h1(i.add(1)), u); };
/** the wave that is passing: x = how high it stands (0..1 of its own height), y = its height, z = phase since its crest (0..1), w = its number */
const seaTime = (d: N) => max(d, 0).add(.6).sqrt().mul(2.72);
export const surfPhase = (d: N, z: N, t: N): N => t.add(seaTime(d)).div(PERIOD).add(n1(z.div(83)).mul(.55)).add(n1(z.div(29).add(40)).mul(.12));
export const surf = (d: N, z: N, t: N): N => {
  const ph = surfPhase(d, z, t).toVar(), id = floor(ph), f = fract(ph), size = n1(z.div(61).add(id.mul(7.31))).mul(.55).add(h1(id.mul(3)).mul(.35)).add(.28), deep = max(d, 0).mul(.055), a = size.mul(.62).mul(high.u), amp = min(a, deep.mul(.46)).mul(smoothstep(110, 62, d)).toVar();
  const front = mix(float(.055), float(.34), smoothstep(14, 60, d)), s = select(f.lessThan(front.oneMinus()), float(1).sub(f.div(front.oneMinus())).max(0).pow(mix(float(2.6), float(1.5), smoothstep(14, 60, d))), smoothstep(front.oneMinus(), 1, f)); const broke = smoothstep(.8, 1.25, a.div(deep.mul(.46).add(.02))).mul(smoothstep(0, .6, d));
  return vec4(s.mul(amp), broke, f, id); };
/** water that runs up the sand. s = metres inland of the waterline. x = depth of the film (0 = none), y = foam at its edge and behind it, z = how wet the sand still is, w = metres behind the running edge */
export const swash = (s: N, z: N, t: N): N => {
  const ph = surfPhase(float(0), z, t).toVar(), id0 = floor(ph), out = vec4(0).toVar(); // the wave that arrived last and the two before it
  for (let k = 0; k < 3; k++) { const id = id0.sub(k), age = fract(ph).add(k), a = age.div(1.12), R = h1(id.mul(3)).mul(3.6).add(n1(z.div(17).add(id.mul(5.1))).mul(3.2)).add(1.6).mul(high.u.mul(.55).add(.45)), X = R.mul(a.mul(a.oneMinus()).mul(4)), run = smoothstep(0, .05, a).mul(smoothstep(1, .97, a)), edge = X.sub(s), wet = smoothstep(.0, .5, R.mul(smoothstep(0, .5, a)).sub(s)).mul(exp(age.sub(.5).max(0).mul(-.42)));
    const film = smoothstep(0, .25, edge).mul(run), foam = film.mul(exp(edge.mul(-3.4)).mul(smoothstep(.8, .3, a).mul(.62).add(.25)).add(smoothstep(.62, .05, a).mul(exp(edge.mul(-.35))).mul(.42))); out.assign(vec4(max(out.x, film.mul(edge.mul(.012).add(.012)).min(.07)), max(out.y, foam), max(out.z, wet), select(film.greaterThan(.01), edge, out.w))); }
  return out; };
/** height and slopes (x, z) of the long waves. `open` 0 = bay .. 1 = ocean */
export const swell = (p: N, t: N, open: N): N => { const o = vec3(0).toVar(); for (const [dx, dz, L, H, bay] of WAVES) { const l = Math.hypot(dx, dz), k = 2 * Math.PI / L, w = Math.sqrt(G * k), a = dot(p, vec2(dx / l * k, dz / l * k)).sub(t.mul(w)), h = float(H).mul(high.u).mul(mix(float(bay), float(1), open)), c = TSL.cos(a) as N, s = TSL.sin(a) as N; o.addAssign(vec3(s.mul(h), c.mul(h.mul(dx / l * k)), c.mul(h.mul(dz / l * k)))); } return o; };
void Fn; void vec4; void U;

/* ---- the same for the processor ---- */
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), ss = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mx = (a: number, b: number, t: number) => a + (b - a) * t, H1 = (x: number) => RND[Math.floor(x) & 255], N1 = (x: number) => { const i = Math.floor(x), f = x - i; return mx(H1(i), H1(i + 1), f * f * (3 - 2 * f)); };
export function seaDistJs(x: number, z: number) { const n = shore.x.length, u = cl((z - shore.z0) / shore.dz, 0, n - 1.001), i = Math.floor(u), a = shore.x[i], b = shore.x[i + 1], s = (b - a) / shore.dz; return (x - mx(a, b, u - i)) / Math.sqrt(1 + s * s); }
export function surfJs(d: number, z: number, t: number) { const ph = (t + 2.72 * Math.sqrt(Math.max(d, 0) + .6)) / PERIOD + N1(z / 83) * .55 + N1(z / 29 + 40) * .12, id = Math.floor(ph), f = ph - id, size = N1(z / 61 + id * 7.31) * .55 + H1(id * 3) * .35 + .28, deep = Math.max(d, 0) * .055, a = size * .62 * high.v, amp = Math.min(a, deep * .46) * ss(110, 62, d), w = mx(.055, .34, ss(14, 60, d)); return amp * (f < 1 - w ? Math.pow(Math.max(0, 1 - f / (1 - w)), mx(2.6, 1.5, ss(14, 60, d))) : ss(1 - w, 1, f)); }
export function swellJs(x: number, z: number, t: number, open: number) { let y = 0; for (const [dx, dz, L, H, bay] of WAVES) { const l = Math.hypot(dx, dz), k = 2 * Math.PI / L; y += Math.sin((x * dx + z * dz) / l * k - t * Math.sqrt(G * k)) * H * high.v * mx(bay, 1, open); } return y; }
