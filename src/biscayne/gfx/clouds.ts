import * as THREE from 'three/webgpu';
import { textureStore, instanceIndex, uv, wgslFn } from 'three/tsl';
import { K, W, Pass, rt, type RT } from './core';
import { AIR_WGSL, type Atmos } from './atmos';
/** Trade-wind cumulus, marched through noise into a wide picture of the whole sky (they are kilometres away: driving does not shift them). A new picture is drawn a strip at a time and faded in,
 *  so the clouds may take as many steps as a photograph needs at almost no cost per frame. */
const NOISE = wgslFn(`fn cloudNoise(o: texture_storage_3d<rgba8unorm, write>, i: u32) -> void {
  let N = 128u; let c = vec3u(i % N, (i / N) % N, i / (N * N)); let p = (vec3f(c) + 0.5) / 128.0;
  let per = pfbm(p, 4.0) * 0.5 + 0.5; let w0 = wfbm(p, 5.0); let w1 = wfbm(p, 10.0); let w2 = wfbm(p, 22.0);
  let pw = clamp((per - (w0 - 1.0)) / (1.0 - (w0 - 1.0)), 0.0, 1.0); let big = clamp(pfbm(p + 0.37, 3.0) * 0.75 + 0.5, 0.0, 1.0);
  textureStore(o, c, vec4f(pw * 0.55 + w0 * 0.45, w1, w2, big)); }`, [wgslFn(`fn h3(q: vec3f, m: f32) -> vec3f { var p = q - m * floor(q / m); p = fract(p * vec3f(0.1031, 0.1030, 0.0973) + 0.11); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`) as any,
  wgslFn(`fn worl(p: vec3f, f: f32) -> f32 { let q = p * f; let c = floor(q); let r = q - c; var d = 9.0; for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) { let o = vec3f(vec3i(x, y, z)); let v = o + h3b(c + o, f) - r; d = min(d, dot(v, v)); } } } return 1.0 - clamp(sqrt(d), 0.0, 1.0); }`, [wgslFn(`fn h3b(q: vec3f, m: f32) -> vec3f { var p = q - m * floor(q / m); p = fract(p * vec3f(0.1031, 0.1030, 0.0973) + 0.11); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`) as any]) as any,
  wgslFn(`fn wfbm(p: vec3f, f: f32) -> f32 { return worl(p, f) * 0.6 + worl(p, f * 2.0) * 0.27 + worl(p, f * 4.0) * 0.13; }`) as any,
  wgslFn(`fn grad3(p: vec3f, f: f32) -> f32 { let q = p * f; let c = floor(q); let r = q - c; let u = r * r * r * (r * (r * 6.0 - 15.0) + 10.0); var s = 0.0; for (var k = 0; k < 8; k++) { let o = vec3f(f32(k & 1), f32((k >> 1) & 1), f32(k >> 2)); let g = h3(c + o, f) * 2.0 - 1.0; let w = mix(1.0 - u, u, o); s += dot(g, r - o) * w.x * w.y * w.z; } return s; }`) as any,
  wgslFn(`fn pfbm(p: vec3f, f: f32) -> f32 { return (grad3(p, f) + grad3(p, f * 2.0) * 0.5 + grad3(p, f * 4.0) * 0.25 + grad3(p, f * 8.0) * 0.125) * 1.1; }`) as any]);

/** density of cloud at p (km east, km up, km south); `fine` 0 = only the big shape */
export const CLOUD_WGSL = K(`
const CB = 0.95; const CT = 6.2;
/* the sky over the city itself stays friendlier than the horizon: small heaps near, towers far */
/* x = how thick the cloud stands here (hills of 1 to 6 km), y = how tall this part of the sky grows (km) */
fn weather(n: texture_3d<f32>, s: sampler, q: vec2f, off: vec2f, am: f32) -> vec2f {
  let a = textureSampleLevel(n, s, vec3f(q.x / 47.0, 0.31, q.y / 47.0), 0.0).a; let b = textureSampleLevel(n, s, vec3f(q.x / 15.0, 0.77, q.y / 15.0), 0.0).a; let c = textureSampleLevel(n, s, vec3f(q.x / 5.3, 0.12, q.y / 5.3), 0.0).a; let d = textureSampleLevel(n, s, vec3f(q.x / 7.7, 0.52, q.y / 7.7), 0.0).r;
  let far = smoothstep(7.0, 26.0, length(q - off)); let fair = 1.0 - smoothstep(0.35, 0.8, am); let w = mix(a * 0.30 + b * 0.30 + c * 0.28 + d * 0.12, a * 0.16 + b * 0.24 + c * 0.38 + d * 0.22, (1.0 - far) * fair); let lo = mix(0.605, 0.12, am) - far * 0.06;
  let tall = smoothstep(0.46, 0.72, a * 0.5 + b * 0.5 + far * 0.05); return vec2f((w - lo) / 0.30, mix(mix(0.85, 1.35, far), 4.9, tall * tall * mix(0.25, 1.0, far) * (1.0 - 0.5 * smoothstep(0.55, 1.0, am)))); }
fn cloudAt(n: texture_3d<f32>, s: sampler, p: vec3f, off: vec2f, am: f32, fine: f32) -> f32 {
  let h = p.y - CB; if (h < 0.0 || h > 5.2) { return 0.0; } let q = p.xz + off; let w = weather(n, s, q, off, am); let f = h / w.y; if (w.x <= -0.1 || f > 1.15) { return 0.0; }
  /* a hill of cloud: the higher, the less of it is left; heaped by round lumps of a kilometre */
  let P = vec3f(q.x, p.y * 1.1, q.y); let sh = textureSampleLevel(n, s, P / 3.3, 0.0).r; let mid = textureSampleLevel(n, s, P / 2.1 + 0.4, 0.0).g;
  let k = w.x - pow(max(f, 0.0), 1.25) * 0.95; var d = (k + (sh - 0.52) * 0.95 + (mid - 0.5) * 0.34) * smoothstep(-0.01, 0.055, h + (sh - 0.5) * 0.05); if (d <= 0.02) { return 0.0; } if (fine < 0.5) { return min(d * 1.7, 1.0); }
  let e = textureSampleLevel(n, s, P / 1.05 + vec3f(0.0, 0.1, 0.0), 0.0).g; let g = textureSampleLevel(n, s, P / 0.62, 0.0).b; let v = textureSampleLevel(n, s, P / 0.31, 0.0).g; let er = (1.0 - e) * 0.42 + (1.0 - g) * mix(0.34, 0.20, sat(fine - 1.0)) + (1.0 - v) * 0.16 * sat(2.0 - fine);
  d = d - er * mix(0.30, 0.42, sat(f)); return clamp(d * mix(3.2, 2.2, sat(fine - 1.0)), 0.0, 1.0); }
fn cloudPh(c: f32, g: f32) -> f32 { let g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1e-3, 1.0 + g2 - 2.0 * g * c), 1.5); }
/* where a direction lies in the wide picture, and back */
fn panoUV(d: vec3f) -> vec2f { return vec2f(atan2(d.x, d.z) / (2.0 * PI) + 0.5, pow(max(asin(clamp(d.y, -1.0, 1.0)) + 0.012, 0.0) / 1.5828, 0.56)); }
fn panoDir(u: vec2f) -> vec3f { let a = (u.x - 0.5) * 2.0 * PI; let el = pow(u.y, 1.0 / 0.56) * 1.5828 - 0.012; return vec3f(sin(a) * cos(el), sin(el), cos(a) * cos(el)); }
`, [AIR_WGSL]);
const PANO = W(`fn cloudPano($E, n: texture_3d<f32>, nS: sampler, tr: texture_2d<f32>, trS: sampler, sky: texture_2d<f32>, skyS: sampler, px: vec2f, size: vec2f, off: vec2f) -> vec4f {
  let d = panoDir(px / size); let sun = (*e)[E_SUN].xyz; let am = (*e)[E_CLOUD].x; let night = (*e)[E_SUNTOA].w; let toa = (*e)[E_SUNTOA].rgb; let moon = (*e)[E_LIGHT].xyz; let moonE = (*e)[E_GLOW].w; let glow = (*e)[E_GLOW].rgb;
  let r = RG + 0.02; let t0 = toSphere(r, d.y, RG + CB); let t1 = min(toSphere(r, d.y, RG + CB + 5.3), 170.0); let cs = dot(d, sun); var T = 1.0; var L = vec3f(0.0); var tw = 0.0; var ts = 0.0;
  let skyUp = textureSampleLevel(sky, skyS, skyUV(vec3f(0.0, 0.9, 0.436), sun), 0.0).rgb * toa; let skyHz = textureSampleLevel(sky, skyS, skyUV(normalize(vec3f(d.x, 0.12, d.z)), sun), 0.0).rgb * toa;
  let jit = hash12(px + 0.5) * 0.6; var t = t0; var i = 0;
  if (t0 < t1) { t += jit * 0.12; var fineLeft = 0;
    loop { if (i >= 260 || t > t1 || T < 0.006) { break; } i++; let P = vec3f(0.0, r, 0.0) + d * t; let R = length(P); let h = R - RG; let p = vec3f(P.x, h, P.z); let big = clamp(t * 0.022, 0.07, 1.6); let small = clamp(t * 0.0045, 0.018, 0.34);
      let c = cloudAt(n, nS, p, off, am, 1.0 + sat(t / 26.0));
      if (c <= 0.0) { if (fineLeft > 0) { fineLeft--; t += small * 1.6; } else { let q = cloudAt(n, nS, p + d * big, off, am, 0.0); if (q > 0.02) { fineLeft = 5; t += small; } else { t += big; } } continue; }
      fineLeft = 4; let sig = c * mix(26.0, 52.0, sat((h - CB) / 1.5));
      var od = 0.0; var l0 = 0.0; for (var k = 0; k < 6; k++) { let l1 = 0.05 * pow(2.05, f32(k)); let lt = (l0 + l1) * 0.5; let sp = p + sun * lt; od += cloudAt(n, nS, sp, off, am, select(0.0, 1.0, k < 3)) * (l1 - l0) * 42.0; l0 = l1; }
      let sT = sunThrough(tr, trS, h, dot(P / R, sun)) * toa; var S = 0.0; var a = 1.0; var b = 1.0; var g = 1.0; for (var o = 0; o < 4; o++) { S += a * exp(-od * b) * (cloudPh(cs, 0.8 * g) * 0.65 + cloudPh(cs, -0.18 * g) * 0.35); a *= 0.62; b *= 0.32; g *= 0.6; }
      let f = sat((h - CB) / 2.2); let pw = 1.0 - exp(-sig * 0.09); let gnd = sunThrough(tr, trS, 0.05, sun.y) * toa * max(sun.y, 0.0) * vec3f(0.050, 0.052, 0.050); let amb = gnd * (1.0 - 0.75 * f) + mix(skyHz * 0.62 + skyUp * 0.25, skyUp * 1.05 + skyHz * 0.25, sat(f * 1.4)) * mix(0.42, 1.0, sat(f * 1.6)) * 0.82;
      var J = sT * S * mix(1.0, pw * 1.35, 0.45) * 2.3 + amb; J += (glow * mix(0.85, 0.30, f) + vec3f(0.0052, 0.0088, 0.0185) * mix(0.7, 1.3, f) + vec3f(0.55, 0.7, 1.0) * moonE * (0.004 + 0.10 * exp(-od * 0.3) * cloudPh(dot(d, moon), 0.55))) * night;
      let stp = small; let q = exp(-sig * stp); let w = T * (1.0 - q); L += J * w; tw += w; ts += w * t; T *= q; t += stp; } }
  /* high thin ice cloud */
  let th = toSphere(r, d.y, RG + 9.5); let hp = d.xz * th + off * 0.4; let fl = vec2f(hp.x * 0.35 + hp.y, hp.y * 0.35 - hp.x); let c1 = textureSampleLevel(n, nS, vec3f(fl.x / 64.0, 0.6, fl.y / 21.0), 0.0).a; let c2 = textureSampleLevel(n, nS, vec3f(fl.x / 17.0, 0.2, fl.y / 4.6), 0.0).a; let c3 = textureSampleLevel(n, nS, vec3f(fl.x / 5.1, 0.4, fl.y / 1.7), 0.0).a;
  let ci = smoothstep(0.47, 0.95, c1) * smoothstep(0.25, 0.85, c2 * 0.62 + c3 * 0.38) * 0.42 * smoothstep(0.02, 0.2, d.y); let sC = sunThrough(tr, trS, 9.5, sun.y) * toa; let Lc = sC * (cloudPh(cs, 0.7) * 0.8 + 0.06) + skyUp * 0.35;
  /* the air in front of the clouds */
  let sk = textureSampleLevel(sky, skyS, skyUV(d, sun), 0.0).rgb * toa + night * (vec3f(0.0052, 0.0088, 0.0185) + glow * (exp(-d.y * 7.5) * 0.85 + 0.2)); let dist = select(0.0, ts / max(tw, 1e-4), tw > 0.0); let path = min(dist, 2.2 / max(d.y, 0.02)); let air = exp(-(RAY * 0.9 + MIE * 0.52) * path);
  L = L * air + sk * (1.0 - air) * (1.0 - T); L += Lc * ci * T; T *= 1.0 - ci * 0.55; return vec4f(L, T); }`, [CLOUD_WGSL]);

export class Clouds {
  pano: RT[]; tex: [any, any]; fade = 0; noise: any; /** km the wind has carried the clouds */ off = new THREE.Vector2(3.1, 7.4); private offs = [new THREE.Vector2(), new THREE.Vector2()]; private pass: Pass; private front = 0; private x = -1; private fadeT = -1; private stale = true; private sun = new THREE.Vector3(); private am = -1; /** counts finished pictures */ version = 0;
  constructor(r: THREE.WebGPURenderer, atmos: Atmos, public w: number, public h: number) {
    this.noise = new (THREE as any).Storage3DTexture(128, 128, 128); this.noise.name = 'cloud.noise'; this.noise.wrapS = this.noise.wrapT = this.noise.wrapR = THREE.RepeatWrapping; this.noise.minFilter = this.noise.magFilter = THREE.LinearFilter; this.noise.generateMipmaps = false;
    r.compute((NOISE as any)({ o: textureStore(this.noise), i: instanceIndex }).compute(128 ** 3));
    this.pano = [0, 1].map((i) => rt(w, h, { name: 'cloud.sky' + i, wrapS: THREE.RepeatWrapping })); this.tex = [this.pano[0].texture, this.pano[1].texture];
    this.pass = new Pass('clouds', PANO, { n: this.noise, tr: atmos.tr.texture, sky: atmos.sky.texture, size: new THREE.Vector2(w, h), off: new THREE.Vector2() });
  }
  /** the picture shown (0) or being faded in (1), and how far */
  get mix() { return this.front === 0 ? this.fade : 1 - this.fade; }
  redraw() { this.stale = true; }
  /** one strip a frame; everything within a dozen frames after a jump in time or weather */
  update(r: THREE.WebGPURenderer, sun: THREE.Vector3, amount: number, wind: [number, number], dt: number) {
    this.off.x -= wind[0] * 1.6 * dt / 1000; this.off.y -= wind[1] * 1.6 * dt / 1000; const turned = this.sun.angleTo(sun) > .05, jump = this.stale || this.sun.angleTo(sun) > .05 || Math.abs(this.am - amount) > .06, back = 1 - this.front, slow = 420;
    if (this.fadeT >= 0) { if (jump) this.quick = true; /* no slow crossing into a picture of another hour */ this.fadeT += dt / (this.quick ? .12 : 2.5); if (this.fadeT >= 1) { this.front = back; this.fade = 0; this.fadeT = -1; this.x = -1; } else this.fade = this.fadeT; return; }
    if (this.x < 0 || (jump && !this.quick)) { this.x = 0; this.quick = jump; this.stale = false; if (turned) this.other(); this.sun.copy(sun); this.am = amount; this.offs[back].copy(this.off); this.pass.u.off.value.copy(this.off); }
    const n = Math.ceil(this.w / (this.quick ? 8 : slow)), t = this.pano[back]; t.viewport.set(this.x, 0, Math.min(n, this.w - this.x), this.h); t.scissor.copy(t.viewport); this.pass.render(r, t, 0, 0, this.x > 0); this.x += n; if (this.x >= this.w) { this.fadeT = 0; this.version++; }
  }
  quick = true;
  /** the hour of the clock: another hour has another sky, not the same heaps in another light */ hour = 17.6; private other() { const h = Math.round(this.hour * 4) / 4 - 17.5; this.off.set(3.1 + h * 13.7, 7.4 - h * 9.1); }
  /** the whole sky at once, before the first frame */
  first(r: THREE.WebGPURenderer, sun: THREE.Vector3, amount: number) { this.other(); this.sun.copy(sun); this.am = amount; this.stale = false; for (const k of [1, 0]) this.offs[k].copy(this.off); this.pass.u.off.value.copy(this.off); this.pano[0].viewport.set(0, 0, this.w, this.h); this.pass.render(r, this.pano[0]); this.version++; }
  /** wind offset the newest finished picture was drawn with */
  get drawn() { return this.offs[1 - this.front]; }
}
