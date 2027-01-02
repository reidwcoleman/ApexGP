import * as THREE from 'three/webgpu';
import { uv } from 'three/tsl';
import { W, Pass, rt, eset, eget, type RT } from './core';
import { CLOUD_WGSL, type Clouds } from './clouds';
import type { Atmos } from './atmos';
import { loadBx, ROOT } from '../bx';
import { begin } from '../finer';
import { afterwards, small, turn } from '../packs';
/** What the light must know of the whole city, seen from above, 8 m per dot, four layers in one texture:
 *  0 share of open sky at 1, 8, 25, 60 m; 1 height up to which the sun is blocked, share of sunlit ground around, height of the roofs; 2 light of all lamps on the ground; 3 shadow of the clouds. */
const DOUBLE = W(`fn cmDouble(a: texture_2d<f32>, aS: sampler, uv: vec2f, st: vec2f, drop: f32, keep: f32) -> vec4f { let h = select(-999.0, textureSampleLevel(a, aS, uv, 0.0).r, keep > 0.5); let q = uv + st; let o = textureSampleLevel(a, aS, q, 0.0).r - drop; return vec4f(max(h, select(-999.0, o, all(q >= vec2f(0.0)) && all(q <= vec2f(1.0)))), 0.0, 0.0, 1.0); }`);
const LIT = W(`fn cmLit(a: texture_2d<f32>, aS: sampler, h: texture_2d<f32>, hS: sampler, uv: vec2f, tx: vec2f) -> vec4f { var lit = 0.0; var w = 0.0; for (var y = -3; y <= 3; y++) { for (var x = -3; x <= 3; x++) { let q = uv + vec2f(f32(x), f32(y)) * tx * 1.3; let g = textureSampleLevel(h, hS, q, 0.0).r; let k = exp(-0.12 * f32(x * x + y * y)); let open = 1.0 - smoothstep(1.5, 5.0, g); lit += k * open * (1.0 - smoothstep(1.0, 5.0, textureSampleLevel(a, aS, q, 0.0).r)); w += k; } } return vec4f(textureSampleLevel(a, aS, uv, 0.0).r, lit / w, textureSampleLevel(h, hS, uv, 0.0).r, 1.0); }`);
const VIS = W(`fn cmVis(h: texture_2d<f32>, hS: sampler, uv: vec2f, tx: vec2f) -> vec4f { var v = vec4f(0.0); let ys = vec4f(1.0, 8.0, 25.0, 60.0) + 1.5; for (var a = 0.0; a < 16.0; a += 1.0) { let d = vec2f(cos(a * 0.3927 + 0.1), sin(a * 0.3927 + 0.1)); var m = vec4f(0.0); var t = 0.8; for (var i = 0; i < 16; i++) { let g = textureSampleLevel(h, hS, uv + d * tx * t, 0.0).r; m = max(m, (vec4f(g) - ys) / (t * 8.0)); t = t * 1.22 + 0.5; } let s = m / sqrt(1.0 + m * m); v += 1.0 - s * s; } return v / 16.0; }`);
const COPY = W(`fn cmCopy(a: texture_2d<f32>, aS: sampler, uv: vec2f) -> vec4f { return textureSampleLevel(a, aS, uv, 0.0); }`);
const CLOUDS = W(`fn cmCloud($E, n: texture_3d<f32>, nS: sampler, uv: vec2f, off: vec2f) -> vec4f { let m = (*e)[E_MAP]; let l = (*e)[E_LIGHT].xyz; let CB = (*e)[E_PS0].w; let deep = (*e)[E_PS1].w > 6.0; let w = (uv / m.zw + m.xy) * 0.001; var od = 0.0; let ly = max(l.y, 0.12); for (var i = 0.5; i < 14.0; i += 1.0) { let h = CB + i / 14.0 * 3.2; od += cloudAt(e, n, nS, vec3f(w.x, h, w.y) + vec3f(l.x, 0.0, l.z) * (h / ly), off, 0.0) * 3.2 / 14.0 / ly; } if (deep) { od += cloudAt(e, n, nS, vec3f(w.x, CB + 5.0, w.y) + vec3f(l.x, 0.0, l.z) * ((CB + 5.0) / ly), off, 0.0) * 4.0; } /* a low sun shines in under the clouds */ let k = max(mix(0.22, 1.0, smoothstep(0.12, 0.5, l.y)), (*e)[E_PS1].y); return vec4f(1.0 - mix(0.87, 0.97, (*e)[E_PS1].y) * k * (1.0 - exp(-od * 9.0)), 0.0, 0.0, 1.0); }`, [CLOUD_WGSL]);

export class City {
  bounds = [-5200, -2800, 4600, 2800]; w = 1; h = 1; map: RT; private height!: THREE.DataTexture; private a!: RT; private b!: RT; private vis: THREE.Texture | null = null; private p: Record<string, Pass> = {}; private sun = new THREE.Vector3(9, 9, 9); private cloudV = -1; private lampT!: THREE.DataTexture; private lampP!: Pass; ready = false; /** heights of the roofs, metres, for anyone who wants them */ heights!: Float32Array;
  constructor(private r: THREE.WebGPURenderer, private clouds: Clouds, _a: Atmos) { this.map = rt(1225, 700, { name: 'city', depth: 4 }); this.setHeights(new Float32Array(1225 * 700), 1225, 700, this.bounds); this.p.cl = new Pass('city map', CLOUDS, { n: clouds.noise, uv: uv(), off: new THREE.Vector2() }); }
  /** heights in metres on a grid over `bounds` [x0,z0,x1,z1]; `vis` = the ready-made open-sky picture, else it is worked out here */
  setHeights(f: Float32Array, w: number, h: number, bounds: number[], vis: THREE.Texture | null = null) {
    this.bounds = bounds; this.w = w; this.h = h; this.heights = f; this.vis = vis; if (this.map.width !== w || this.map.height !== h) (this.map as any).setSize(w, h, 4); eset('MAP', bounds[0], bounds[1], 1 / (bounds[2] - bounds[0]), 1 / (bounds[3] - bounds[1]));
    const d = new Uint16Array(w * h * 4); for (let i = 0; i < w * h; i++) d[i * 4] = THREE.DataUtils.toHalfFloat(f[i]); this.height?.dispose(); const t = this.height = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.a?.dispose(); this.b?.dispose(); this.a = rt(w, h, { name: 'city.a' }); this.b = rt(w, h, { name: 'city.b' }); const tx = new THREE.Vector2(1 / w, 1 / h), dbl = (s: any, keep = 1) => new Pass('city map', DOUBLE, { a: s, uv: uv(), st: new THREE.Vector2(), drop: 0, keep });
    this.p.d0 = dbl(this.a.texture); this.p.d1 = dbl(this.b.texture); this.p.dh = dbl(t, 0); // (a wall does not shade itself: the first step only looks away)
    this.p.la = new Pass('city map', LIT, { a: this.a.texture, h: t, uv: uv(), tx }); this.p.lb = new Pass('city map', LIT, { a: this.b.texture, h: t, uv: uv(), tx });
    const lt = this.lampT = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType); lt.minFilter = lt.magFilter = THREE.LinearFilter; lt.needsUpdate = true; this.lampP = new Pass('city map', COPY, { a: lt, uv: uv() });
    (vis ? new Pass('city map', COPY, { a: vis, uv: uv() }) : new Pass('city map', VIS, { h: t, uv: uv(), tx })).render(this.r, this.map, 0); this.lampP.render(this.r, this.map, 2); this.sun.set(9, 9, 9); this.cloudV = -1;
  }
  /** the real city, when the map builder's files are there */
  async load() {
    try {
      const m = await (await fetch(ROOT + 'geo/map.json')).json(), b = m.bounds as number[], bx = await loadBx('geo/buildings.binz'), p = bx.a.pts as Float32Array, st = bx.a.start as Uint32Array, base = bx.a.base, ht = bx.a.height, w = Math.round((b[2] - b[0]) / 8), h = Math.round((b[3] - b[1]) / 8), f = new Float32Array(w * h);
      for (let i = 0; i < ht.length; i++) fillPoly(f, w, h, p, st[i], st[i + 1], b[0], b[1], 8, base[i] + ht[i]);
      const SKY = 'geo/skyvis.webp', open = async (blob: Blob) => { const v = new THREE.Texture((await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })) as any); v.flipY = false; v.colorSpace = THREE.NoColorSpace; v.generateMipmaps = false; v.minFilter = v.magFilter = THREE.LinearFilter; v.needsUpdate = true; return v; };
      this.setHeights(f, w, h, b, await begin(SKY).then(open).catch(() => null)); this.ready = true;
      /* (half as wide to begin with, the whole one behind the title) */ if ((await small())?.get(SKY)) afterwards(async () => { const v = await open(await (await fetch(ROOT + SKY)).blob()); await turn(); new Pass('city map', COPY, { a: v, uv: uv() }).render(this.r, this.map, 0); }, 14);
    } catch (e) { console.info('light: no city map yet, open sky everywhere', String(e).slice(0, 120)); }
  }
  prepare(r: THREE.WebGPURenderer) { this.p.d0.prepare(r, this.a); this.p.la.prepare(r, this.a); this.p.cl.prepare(r, this.a); }
  /** light on the ground from lamps far away, w*h rgb in scene-light per `unit` (see lamps.ts) */
  setLamps(f: Float32Array) { const d = this.lampT.image.data as unknown as Uint16Array, t = THREE.DataUtils.toHalfFloat; for (let i = 0; i < this.w * this.h; i++) { d[i * 4] = t(f[i * 3]); d[i * 4 + 1] = t(f[i * 3 + 1]); d[i * 4 + 2] = t(f[i * 3 + 2]); } this.lampT.needsUpdate = true; this.lampP.render(this.r, this.map, 2); }
  update(light: THREE.Vector3) {
    if (this.sun.angleTo(light) > .004) { this.sun.copy(light); this.shadowHeight(light); }
    if (this.cloudV !== this.clouds.version) { this.cloudV = this.clouds.version; this.p.cl.u.off.value.copy(this.clouds.drawn); this.p.cl.render(this.r, this.map, 3); eset('CLOUD', eget('CLOUD').x, 0, 0, 0); }
  }
  /** "how high is the shadow here": each step looks twice as far toward the sun, so eleven cheap steps see 8 km */
  private shadowHeight(l: THREE.Vector3) {
    const f = Math.hypot(l.x, l.z) || 1e-3, tan = Math.min(20, Math.max(.02, l.y) / f), dx = l.x / f / (this.bounds[2] - this.bounds[0]), dz = l.z / f / (this.bounds[3] - this.bounds[1]); let s = 5, src: Pass = this.p.dh, on = false;
    for (let i = 0; i < 9; i++) { src.u.st.value.set(dx * s, dz * s); src.u.drop.value = s * tan; src.render(this.r, on ? this.b : this.a); on = !on; src = on ? this.p.d0 : this.p.d1; s *= 2; }
    (on ? this.p.la : this.p.lb).render(this.r, this.map, 1);
  }
}
/** highest wins; plain scanlines through the middles of the cells (thin buildings still mark the cell they stand in) */
export function fillPoly(f: Float32Array, w: number, h: number, p: Float32Array, a: number, b: number, x0: number, z0: number, s: number, y: number) {
  let lo = 1e9, hi = -1e9; for (let i = a; i < b; i++) { lo = Math.min(lo, p[i * 2 + 1]); hi = Math.max(hi, p[i * 2 + 1]); const c = Math.floor((p[i * 2] - x0) / s), r = Math.floor((p[i * 2 + 1] - z0) / s); void c; void r; }
  for (let r = Math.max(0, Math.floor((lo - z0) / s)); r <= Math.min(h - 1, Math.floor((hi - z0) / s)); r++) { const z = Math.min(hi - 1e-3, Math.max(lo + 1e-3, z0 + (r + .5) * s)), xs: number[] = []; for (let i = a, j = b - 1; i < b; j = i++) { const zi = p[i * 2 + 1], zj = p[j * 2 + 1]; if (zi > z !== zj > z) xs.push(p[i * 2] + (z - zi) / (zj - zi) * (p[j * 2] - p[i * 2])); }
    xs.sort((m, n) => m - n); for (let k = 0; k + 1 < xs.length; k += 2) { const c0 = Math.max(0, Math.ceil((xs[k] - x0) / s - .5)), c1 = Math.min(w - 1, Math.floor((xs[k + 1] - x0) / s - .5)); if (c1 < c0) { const c = Math.floor(((xs[k] + xs[k + 1]) / 2 - x0) / s); if (c >= 0 && c < w && xs[k + 1] - xs[k] > 3) f[r * w + c] = Math.max(f[r * w + c], y); } for (let c = c0; c <= c1; c++) { const n = r * w + c; if (f[n] < y) f[n] = y; } } }
}
