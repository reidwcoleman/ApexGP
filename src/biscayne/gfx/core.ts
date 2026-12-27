import * as THREE from 'three/webgpu';
import { cubeTexture, texture3D, uniformArray, uniform, wgslFn, wgsl, texture, sampler, renderGroup, screenCoordinate, vec4, property, outputStruct, Fn } from 'three/tsl';
/** Small tools of the engine: one block of numbers (E) that every WGSL function reads, full-screen passes written in WGSL, render targets, timings.
 *  The engine's own shaders are raw WGSL (quick to build, exact); what other builders write stays TSL. */

/** places in the block E (vec4 each). WGSL sees them as constants E_<name> */
const NAMES = ['SUN', 'LIGHT', 'LIGHTCOL', 'SUNTOA', 'EYE', 'FOG', 'MISC', 'RES', 'OUT', 'MAP', 'GLOW', 'JIT', 'CUBE', 'CLOUD', 'GRID', 'EXP', 'SKYAVG', 'BOUNCE', 'TUNE', 'WIND', 'FORWARD', 'HALF',
  ...['VIEW', 'PROJ', 'IVP', 'PVP', 'IPROJ', 'IVIEW', 'PVIEW'].flatMap((m) => [m, m + '1', m + '2', m + '3']),
  ...[0, 1, 2, 3].flatMap((i) => [`C${i}`, `C${i}1`, `C${i}2`, `C${i}3`]),
  /* weather (gfx/weather.ts). AIRQ: haze (1 = usual), night glow of the town in the veil, light of a stroke; RAIN0/1: the cell that rains, m; FOGL: sea fog; BOLT: where the stroke stands; SHIFT: how far the clouds went since their two pictures; P*: the sky as the picture that is being drawn sees it (it must not change between its first strip and its last) */
  'AIRQ', 'RAIN0', 'RAIN1', 'FOGL', 'BOLT', 'SHIFT', 'FLASHC', 'PS0', 'PS1', 'PC0', 'PC1', 'PC2', 'PT0', 'PT1', 'PT2'] as const;
export const EI = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<string, number>;
const vals = NAMES.map(() => new THREE.Vector4());
export const E = uniformArray(vals as any, 'vec4').setGroup(renderGroup) as any;
export const eset = (n: string, x: number, y = 0, z = 0, w = 0) => { vals[EI[n]].set(x, y, z, w); };
export const eget = (n: string) => vals[EI[n]];
export const emat = (n: string, m: THREE.Matrix4) => { const e = m.elements, i = EI[n]; for (let c = 0; c < 4; c++) vals[i + c].set(e[c * 4], e[c * 4 + 1], e[c * 4 + 2], e[c * 4 + 3]); };
export const EPTR = `e: ptr<uniform, array<vec4f, ${NAMES.length}>>`;

/** ?salt=n makes every shader a little different: to time a first visit, when nothing is in the browser's cache */
const SALT = (5.588238 + Number(new URLSearchParams(location.search).get('salt') ?? 0) * 1e-5).toFixed(6);
const COMMON = wgsl(NAMES.map((n, i) => `const E_${n}: u32 = ${i}u;`).join('\n') + `
const PI = 3.14159265359;
fn emat(${EPTR}, i: u32) -> mat4x4f { return mat4x4f((*e)[i], (*e)[i + 1u], (*e)[i + 2u], (*e)[i + 3u]); }
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.0), vec3f(1.0)); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
/* interleaved gradient noise, moved every frame so that the history averages it away */
fn ign(p: vec2f, f: f32) -> f32 { let q = p + ${SALT} * (f % 64.0); return fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715)))); }
fn hash12(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash33(p: vec3f) -> vec3f { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn octEnc(v: vec3f) -> vec2f { let n = v / (abs(v.x) + abs(v.y) + abs(v.z)); let s = select(vec2f(-1.0), vec2f(1.0), n.xy >= vec2f(0.0)); return select(n.xy, (1.0 - abs(n.yx)) * s, n.z < 0.0); }
fn octDec(p: vec2f) -> vec3f { var n = vec3f(p, 1.0 - abs(p.x) - abs(p.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }
/* environment atlas: y is the pole, so that the horizon is a square around the middle */
fn envEnc(d: vec3f) -> vec2f { return octEnc(d.xzy) * 0.5 + 0.5; }
fn envDec(u: vec2f) -> vec3f { return octDec(u * 2.0 - 1.0).xzy; }
/* depth (1 near, 0 far) to metres in front of the camera. The far plane is so far that near/d is exact enough only with both terms */
fn viewZ(${EPTR}, d: f32) -> f32 { let p2 = (*e)[E_PROJ2].z; let p3 = (*e)[E_PROJ3].z; return p3 / max(d + p2, 1e-9); }
/* from picture place (0..1, y down) and depth to the world */
fn worldAt(${EPTR}, uv: vec2f, d: f32) -> vec3f { let h = emat(e, E_IVP) * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0); return h.xyz / h.w; }
fn viewAt(${EPTR}, uv: vec2f, z: f32) -> vec3f { let n = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0); let j = (*e)[E_JIT].xy; return vec3f((n.x - j.x) / (*e)[E_PROJ].x, (n.y - j.y) / (*e)[E_PROJ1].y, -1.0) * z; }
`);
/** a WGSL function that may use everything above (and other functions given in `inc`) */
export const W = (code: string, inc: any[] = []) => wgslFn(code.replaceAll('$E', EPTR), [COMMON, ...inc]) as any;
/** code (consts, helpers) to include */
export const K = (code: string, inc: any[] = []) => wgsl(code.replaceAll('$E', EPTR), [COMMON, ...inc]) as any;

export type RT = THREE.RenderTarget;
/** while `on`, the program of a full-screen pass is built beside everything else too; else the chip stands still until it is there */
export const ahead = { on: false };
const stands = new Map<string, THREE.RenderTarget>(); /** a small target of the same sort */ const standIn = (t: RT) => { const x = t.texture, k = `${t.textures.length} ${x.type} ${x.format} ${t.depthBuffer}`; let s = stands.get(k); if (!s) { s = new THREE.RenderTarget(4, 4, { type: x.type, format: x.format as THREE.PixelFormat, depthBuffer: t.depthBuffer, count: t.textures.length, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); stands.set(k, s); } return s; };
export const rt = (w: number, h: number, o: any = {}): RT => { const { name, ...p } = o, t = new THREE.RenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...p }); t.texture.name = name ?? 'rt'; return t; };
export const NEAREST = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

const mesh = new THREE.QuadMesh(undefined as any);
/** names the pass that is being drawn, for the timings */
export const label = { now: '' };
/** a full-screen pass: `main` = a W() function; `inputs` = its arguments by name: textures give the texture and, when the function asks for `<name>S`, its sampler; numbers are uniforms; `uv`/`px` come by themselves if asked for */
export class Pass {
  mat = new THREE.NodeMaterial(); u: Record<string, any> = {}; tex: Record<string, any> = {};
  constructor(public name: string, main: any, inputs: Record<string, any>, opt: { mrt?: number; blend?: THREE.Blending } = {}) {
    const a: Record<string, any> = { e: E, px: screenCoordinate };
    for (const [k, v] of Object.entries(inputs)) {
      if (v?.isTexture) { const n: any = v.isCubeTexture ? cubeTexture(v) : (v.is3DTexture || v.isStorage3DTexture || v.name === 'cloud.noise') ? texture3D(v) : texture(v); this.tex[k] = n; a[k] = n; a[k + 'S'] = (v as any).compareFunction ? undefined : sampler(n); }
      else if (v?.isTextureNode) { this.tex[k] = v; a[k] = v; a[k + 'S'] = sampler(v); }
      else if (v?.isNode) { a[k] = v; this.u[k] = v; } else { a[k] = this.u[k] = uniform(v); }
    }
    const m = this.mat; m.name = name; m.depthTest = m.depthWrite = false; m.fog = false; m.lights = false; m.blending = opt.blend ?? THREE.NoBlending; if (opt.blend) m.transparent = true;
    if (opt.mrt) { const outs = Array.from({ length: opt.mrt }, () => property('vec4')); m.colorNode = Fn(() => { const r = main(a).toVar(); outs.forEach((o, i) => o.assign(r.element(i))); return vec4(0); })(); (m as any).outputNode = (outputStruct as any)(...outs); }
    else m.fragmentNode = main(a);
  }
  /** asks for the program before it is needed, without drawing anything that is seen */
  prepare(r: THREE.WebGPURenderer, target: RT | null, own = false) { const v = r.getRenderTarget(); ahead.on = true; try { this.render(r, target && !own ? standIn(target) : target); } finally { ahead.on = false; r.setRenderTarget(v); } }
  /** `load` keeps what is already in the target */
  render(r: THREE.WebGPURenderer, target: RT | null, face = 0, mip = 0, load = false) { label.now = this.name; r.setRenderTarget(target as any, face, mip); mesh.material = this.mat; const ac = r.autoClear; r.autoClear = !load; mesh.render(r); r.autoClear = ac; label.now = ''; }
}
/** ms on the graphics chip by pass (needs ?gpu in the address). The chip overlaps passes, so these say where time goes, they do not add up: for true costs see eng.costs() */
export class Timings extends (THREE as any).InspectorBase {
  uid = new Map<string, string>(); ms: Record<string, number> = {}; busy = false;
  beginRender(uid: string, _s: any, _c: any, _t: any) { this.uid.set(uid, label.now || 'other'); }
  async read(r: any) { if (this.busy || !r.backend.trackTimestamp) return; this.busy = true; await r.resolveTimestampsAsync('render'); const p = r.backend.timestampQueryPool?.render, by: Record<string, Record<string, number>> = {}, sum: Record<string, number> = {}; if (p) for (const [u, v] of p.timestamps as Map<string, number>) { const f = u.split(':f')[1], n = this.uid.get(u); if (!n) continue; (by[f] ??= {})[n] = (by[f][n] ?? 0) + Math.max(0, v); }
    const fr = Object.values(by); for (const b of fr) for (const k in b) sum[k] = (sum[k] ?? 0) + b[k] / fr.length; for (const k in sum) this.ms[k] = +(this.ms[k] === undefined ? sum[k] : this.ms[k] * .7 + sum[k] * .3).toFixed(3); this.uid.clear(); this.busy = false; }
}
