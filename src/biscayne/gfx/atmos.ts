import * as THREE from 'three/webgpu';
import { K, W, Pass, rt, eget, type RT } from './core';
/** Miami's air: Rayleigh, sea haze, ozone (after Hillaire 2020: transmittance, multiple scattering and sky-view tables), where the sun stands by the clock, and how bright one "scene unit" is at that hour.
 *
 *  UNITS. The sun gives about 128 000 lux above the air, a street lamp 20 lux on the road: no picture holds both, a camera changes its exposure. So the whole scene is lit in units that already follow the hour:
 *  `unit` = scene irradiance for one lux. By day white paint in the sun is about 1.2 (radiance), at night asphalt under a lamp about 0.05-0.1. Eye adaptation then only has to do the last stop or so. */
export const AIR = { ray: [5.802e-3, 13.558e-3, 33.1e-3], rayH: 8, mie: [.062, .064, .066], mieAbs: .007, mieH: 1.35, ozone: [1.05e-3, 1.45e-3, .09e-3], g: .77, rg: 6360, rt: 6460 };
const v3 = (a: number[]) => `vec3f(${a.map((x) => x.toFixed(7)).join(', ')})`;
export const AIR_WGSL = K(`
const RG = ${AIR.rg}.0; const RT = ${AIR.rt}.0; const RAY = ${v3(AIR.ray)}; const MIE = ${v3(AIR.mie)}; const MIEABS = ${AIR.mieAbs}; const OZO = ${v3(AIR.ozone)};
struct Med { ray: vec3f, mie: vec3f, ext: vec3f };
fn medium(h: f32, k: f32) -> Med { var m: Med; let dr = exp(-h / ${AIR.rayH}.0); let dm = exp(-h / ${AIR.mieH}) * k; let o = max(0.0, 1.0 - abs(h - 25.0) / 15.0); m.ray = RAY * dr; m.mie = MIE * dm; m.ext = m.ray + m.mie + vec3f(MIEABS * dm) + OZO * o; return m; }
/* distance along the ray to a sphere around the planet's middle; -1 = missed */
fn toSphere(r: f32, mu: f32, R: f32) -> f32 { let d = r * r * (mu * mu - 1.0) + R * R; if (d < 0.0) { return -1.0; } let s = sqrt(d); let a = -r * mu - s; let b = -r * mu + s; if (a > 0.0) { return a; } if (b > 0.0) { return b; } return -1.0; }
fn trUV(h: f32, mu: f32) -> vec2f { let r = RG + clamp(h, 0.0, RT - RG); let H = sqrt(RT * RT - RG * RG); let rho = sqrt(max(0.0, r * r - RG * RG)); let disc = r * r * (mu * mu - 1.0) + RT * RT; let d = max(0.0, -r * mu + sqrt(max(disc, 0.0))); let dmin = RT - r; let dmax = rho + H; return vec2f((d - dmin) / (dmax - dmin), rho / H); }
fn hitsEarth(h: f32, mu: f32) -> f32 { let r = RG + h; let m = -sqrt(max(0.0, 1.0 - (RG / r) * (RG / r))); return smoothstep(-0.012, 0.012, mu - m); }
fn sunThrough(t: texture_2d<f32>, s: sampler, h: f32, mu: f32) -> vec3f { return textureSampleLevel(t, s, trUV(h, mu), 0.0).rgb * hitsEarth(h, mu); }
fn phRay(c: f32) -> f32 { return 0.0596831 * (1.0 + c * c); }
fn phMie(c: f32) -> f32 { let g = ${AIR.g}; let g2 = g * g; let a = 0.1193662 * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5)); return a * 0.85 + 0.0119; }
fn skyUV(dir: vec3f, sun: vec3f) -> vec2f { let el = asin(clamp(dir.y, 0.0, 1.0)); let a = normalize(dir.xz + vec2f(1e-5, 0.0)); let b = normalize(sun.xz + vec2f(1e-5, 0.0)); return vec2f(sqrt(acos(clamp(dot(a, b), -1.0, 1.0)) / PI) * 0.99609375 + 0.001953125, sqrt(el / (0.5 * PI)) * 0.9921875 + 0.00390625); }
`);
const TR = W(`fn atmTr($E, uv: vec2f) -> vec4f {
  let H = sqrt(RT * RT - RG * RG); let rho = H * uv.y; let r = sqrt(rho * rho + RG * RG); let dmin = RT - r; let dmax = rho + H; let d = dmin + uv.x * (dmax - dmin); var mu = 1.0; if (d > 0.0) { mu = clamp((H * H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0); }
  var o = vec3f(0.0); let n = 40.0; let dt = d / n; for (var i = 0.5; i < n; i += 1.0) { let t = i * dt; o += medium(sqrt(r * r + t * t + 2.0 * r * mu * t) - RG, (*e)[E_AIRQ].x).ext * dt; } return vec4f(exp(-o), 1.0); }`, [AIR_WGSL]);
const MS = W(`fn atmMs($E, tr: texture_2d<f32>, trS: sampler, uv: vec2f) -> vec4f {
  let mus = uv.x * 2.0 - 1.0; let h = 0.01 + uv.y * (RT - RG - 0.02); let sun = vec3f(sqrt(max(0.0, 1.0 - mus * mus)), mus, 0.0); var L = vec3f(0.0); var F = vec3f(0.0);
  for (var i = 0.5; i < 8.0; i += 1.0) { for (var j = 0.5; j < 8.0; j += 1.0) { let ct = 1.0 - 2.0 * i / 8.0; let st = sqrt(1.0 - ct * ct); let ph = 2.0 * PI * j / 8.0; let d = vec3f(st * cos(ph), ct, st * sin(ph));
    let r = RG + h; let g = toSphere(r, ct, RG); var tm = toSphere(r, ct, RT); if (g > 0.0) { tm = g; } let dt = tm / 20.0; var T = vec3f(1.0);
    for (var k = 0.5; k < 20.0; k += 1.0) { let p = vec3f(0.0, r, 0.0) + d * k * dt; let pr = length(p); let m = medium(pr - RG, (*e)[E_AIRQ].x); let st2 = exp(-m.ext * dt); let sc = m.ray + m.mie; let s = sc * sunThrough(tr, trS, pr - RG, dot(p / pr, sun)) * 0.0795775; L += T * (s - s * st2) / m.ext; F += T * (sc - sc * st2) / m.ext; T *= st2; }
    if (g > 0.0) { let p = normalize(vec3f(0.0, r, 0.0) + d * tm); L += T * sunThrough(tr, trS, 0.0, dot(p, sun)) * sat(dot(p, sun)) * 0.12 / PI; } } }
  L /= 64.0; F /= 64.0; return vec4f(L / (1.0 - min(F, vec3f(0.95))), 1.0); }`, [AIR_WGSL]);
/** the clear sky for a sun of illuminance 1: across = angle from the sun's side (square root), up = height (square root) */
const SV = W(`fn atmSky($E, tr: texture_2d<f32>, trS: sampler, ms: texture_2d<f32>, msS: sampler, sun: vec3f, uv: vec2f) -> vec4f {
  let u = clamp((uv.x - 0.001953125) / 0.99609375, 0.0, 1.0); let v = clamp((uv.y - 0.00390625) / 0.9921875, 0.0, 1.0); let az = u * u * PI; let el = v * v * 0.5 * PI; let S = vec3f(sqrt(max(0.0, 1.0 - sun.y * sun.y)), sun.y, 0.0); let d = vec3f(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  let r = RG + 0.03; let tm = toSphere(r, d.y, RT); let c = dot(d, S); let pr = phRay(c); let pm = phMie(c); var L = vec3f(0.0); var T = vec3f(1.0); var t0 = 0.0;
  for (var i = 1.0; i <= 36.0; i += 1.0) { let q = i / 36.0; let t1 = tm * q * q; let dt = t1 - t0; let t = t0 + dt * 0.4; t0 = t1; let p = vec3f(0.0, r, 0.0) + d * t; let R = length(p); let h = R - RG; let mus = dot(p / R, S); let m = medium(h, (*e)[E_AIRQ].x); let sT = sunThrough(tr, trS, h, mus); let M = textureSampleLevel(ms, msS, vec2f(mus * 0.5 + 0.5, h / (RT - RG)), 0.0).rgb;
    let s = (m.ray * pr + m.mie * pm) * sT + (m.ray + m.mie) * M; let a = exp(-m.ext * dt); L += T * (s - s * a) / m.ext; T *= a; }
  return vec4f(L, 1.0); }`, [AIR_WGSL]);

import { uv } from 'three/tsl';
export class Atmos {
  tr: RT = rt(256, 64, { name: 'air.through' }); ms: RT = rt(32, 32, { name: 'air.many' }); sky: RT = rt(256, 128, { name: 'air.sky' }); private first = true; private sun = new THREE.Vector3(9, 9, 9); private haze = -1;
  private pT = new Pass('sky tables', TR, { uv: uv() }); private pM = new Pass('sky tables', MS, { tr: this.tr.texture, uv: uv() }); private pS = new Pass('sky tables', SV, { tr: this.tr.texture, ms: this.ms.texture, sun: new THREE.Vector3(0, 1, 0), uv: uv() });
  /** true when the sky was drawn anew */
  update(r: THREE.WebGPURenderer, sun: THREE.Vector3) { const k = eget('AIRQ').x; /* the haze has changed by a twentieth: new tables (three small pictures) */ if (Math.abs(k / Math.max(this.haze, 1e-3) - 1) > .05) { this.haze = k; this.first = true; this.sun.set(9, 9, 9); } if (this.first) { this.first = false; this.pT.render(r, this.tr); this.pM.render(r, this.ms); } if (this.sun.angleTo(sun) < 6e-4) return false; this.sun.copy(sun); this.pS.u.sun.value.copy(sun); this.pS.render(r, this.sky); return true; }
}
/** light left of the sun's after the air, at height h (km) for the sine of its altitude */
export function sunThrough(h: number, mu: number, out = new THREE.Vector3()) {
  const r = AIR.rg + h, gm = -Math.sqrt(Math.max(0, 1 - (AIR.rg / r) ** 2)); const vis = THREE.MathUtils.smoothstep(mu - gm, -.012, .012), d = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + AIR.rt ** 2)), n = 60, o = [0, 0, 0]; let t0 = 0;
  for (let i = 1; i <= n; i++) { const t1 = d * (i / n) ** 2, dt = t1 - t0, t = t0 + dt / 2; t0 = t1; const hh = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - AIR.rg), dr = Math.exp(-hh / AIR.rayH), dm = Math.exp(-hh / AIR.mieH) * Math.max(.1, eget('AIRQ').x), oz = Math.max(0, 1 - Math.abs(hh - 25) / 15); for (let c = 0; c < 3; c++) o[c] += (AIR.ray[c] * dr + (AIR.mie[c] + AIR.mieAbs) * dm + AIR.ozone[c] * oz) * dt; }
  return out.set(Math.exp(-o[0]), Math.exp(-o[1]), Math.exp(-o[2])).multiplyScalar(vis);
}
const LAT = 25.777 * Math.PI / 180, DECL = 2 * Math.PI / 180, NOON = 12.55, HALF = 5.65, SET = 90.97, SLOW = 8.4, LATE = 1.25;
/** hour angle in degrees. Up at 6:54, down at 18:12; the hour and a quarter around each goes at half speed, so that dusk and blue hour can be driven through (dark at half past seven); the night makes up for it */
const turn = (hour: number) => { const d = ((hour - NOON + 36) % 24) - 12, t = Math.abs(d), a = t < HALF ? t / HALF * SET : t < HALF + LATE ? SET + (t - HALF) * SLOW : SET + LATE * SLOW + (t - HALF - LATE) * (180 - SET - LATE * SLOW) / (12 - HALF - LATE); return Math.sign(d) * a * Math.PI / 180; };
/** where the sun stands over Miami in the last week of March: it goes down due west, so in the golden hour its light comes straight through the cross streets of the beach. x east, y up, z south */
export function sunAt(hour: number, out = new THREE.Vector3()) { const H = turn(hour), s = Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H), e = -Math.cos(DECL) * Math.sin(H), n = Math.cos(LAT) * Math.sin(DECL) - Math.sin(LAT) * Math.cos(DECL) * Math.cos(H); return out.set(e, s, -n).normalize(); }
/** exposure in stops against midday, by the sun's altitude in degrees */
const EV: [number, number][] = [[-90, 10.3], [-12, 10.3], [-9, 10.1], [-6, 9.1], [-3, 6.7], [0, 4.7], [3, 3.1], [8, 2.05], [15, 1.25], [30, .45], [50, 0], [90, 0]];
const ev = (a: number) => { for (let i = 1; i < EV.length; i++) if (a <= EV[i][0]) { const [x0, y0] = EV[i - 1], [x1, y1] = EV[i], k = (a - x0) / (x1 - x0); return y0 + (y1 - y0) * k; } return 0; };
export const SUN_LUX = 128000;
/** scene irradiance for one lux */
export const unitAt = (altDeg: number) => 4.4e-5 * 2 ** ev(altDeg);
