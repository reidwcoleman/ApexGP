/**
 * Miami Keys' own shaders and movers: a small island in a turquoise sea (world.ts draws the rest). The model is
 * blender/boostmiami.py; its signs, leaves and silhouettes are *_miami.webp (tools/boost/miamiart.py).
 */
import * as THREE from 'three';
import { GRADE_U } from './grade.ts';

/** how far inside the island's shore a point is (m; P across and along). The model plants things by the same sum:
 * see land() in blender/boostmiami.py. The islets round about are ISLETS there. */
const LAND = /* glsl */ `
float land(vec2 P){
  float n_ = max(P.y - 70.0, 0.0), s_ = max(-86.0 - P.y, 0.0);
  float d = min(64.2 - 0.022 * n_ * n_ - 0.0022 * s_ * s_ - P.x, 101.0 + 2.5 * sin(P.x * 0.06 + 1.0) + 1.2 * sin(P.x * 0.17) - P.y);
  d = min(d, P.x + 157.0 + 2.0 * sin(P.y * 0.05));
  d = min(d, (1.0 - length(vec2(min(P.x + 46.0, 0.0) / 111.0, min(P.y + 34.0, 0.0) / 130.0))) * 115.0);
  return min(d, 30.0 - length(vec2(max(-127.0 - P.x, 0.0), max(P.y - 71.0, 0.0))));
}
const vec3 ISLE[8] = vec3[8](vec3(235.0, 215.0, 30.0), vec3(290.0, 40.0, 36.0), vec3(-70.0, 330.0, 34.0), vec3(95.0, 380.0, 44.0), vec3(-300.0, 230.0, 42.0), vec3(250.0, -190.0, 38.0), vec3(-340.0, 20.0, 45.0), vec3(60.0, -320.0, 40.0));`;
export const MIAMI_GLSL = LAND;

/** the ground: boards round the walls, sandy grass, a road, a boatyard, a beach; then the sea, shallow and bright
 * over sand near the shores, deep blue in the channels */
export const GROUND_MIAMI = /* glsl */ `
  vec2 P = vec2(vW.x, -vW.z);
  float o = octD(P);
  float fw = max(fwidth(P.x), fwidth(P.y));
  float near = 1.0 - smoothstep(0.15, 0.7, fw);
  vec3 nz = texture2D(uNoise, P / 170.0).rgb, ng = texture2D(uNoise, P / 19.0).rgb;
  float d = land(P) + (ng.r - 0.5) * 1.6 * step(P.x, 61.0);
  vec2 sh = max(abs(P.x), abs(P.y)) < SPAN1 ? texture2D(uShade, P / SPAN2 + 0.5).rg : vec2(0.0);
  float r = length(P), r2 = r * r / 3844.0;
  vec3 L = uSunCol * max(uSunDir.y, 0.0) * (1.0 - sh.r * 0.82) + uSky * (1.0 - 0.3 * sh.r) + uFlood * vec3(0.6, 0.58, 0.54) / (1.0 + r2 * r2) + vec3(1.0, 0.62, 0.3) * sh.g * (0.05 + 1.6 * uNight);
  vec3 q_ = vW - cameraPosition;
  float d_ = length(q_);
  vec3 v = q_ / d_;
  float up = 1.0 + min(v.y, 0.0);
  up *= up;
  vec3 sand = mix(vec3(0.6, 0.5, 0.35), vec3(0.76, 0.67, 0.5), ng.g * 0.6 + nz.r * 0.4) * (0.9 + 0.2 * ng.b * near);
  vec3 c;
  float isl = 1e3;
  if (d < 0.0) {
    for (int i = 0; i < 8; i++) { vec3 e = ISLE[i]; vec2 k = P - e.xy; isl = min(isl, sqrt(dot(k, k)) - e.z); }
    isl += (nz.g - 0.5) * 9.0;
  }
  if (d >= 0.0) {
    vec3 alb = mix(vec3(0.085, 0.165, 0.03), vec3(0.175, 0.225, 0.055), nz.r * 0.55 + ng.r * 0.45) * (0.85 + 0.3 * ng.b);
    // sand shows through the grass, all sand toward the water
    float beach = max(smoothstep(74.0, 79.0, P.y + (nz.b - 0.5) * 9.0), smoothstep(12.0, 6.0, d + (nz.b - 0.5) * 7.0) * step(P.x, 58.0 + max(abs(P.y + 8.0) - 78.0, 0.0)));
    alb = mix(alb, sand, max(beach, smoothstep(0.52, 0.66, nz.g * 0.62 + ng.g * 0.38) * 0.8));
    // the road down the west side, gravel along it; the motel's bays
    float rx = P.x + 76.0, rd = max(abs(rx) - 5.2, abs(P.y + 34.0) - 118.0);
    alb = mix(alb, vec3(0.44, 0.4, 0.33) * (0.75 + 0.45 * ng.r), smoothstep(5.4, 4.6, rd + ng.g * 1.6));
    float lot = max(abs(P.x + 87.0) - 5.5, abs(P.y + 4.0) - 22.0), as_ = min(rd, lot), e_ = 0.08 + fw * 0.7;
    if (as_ < 0.3) {
      vec3 tar = vec3(0.12, 0.118, 0.115) * (0.72 + 0.4 * ng.r + 0.25 * nz.g);
      float ln = (1.0 - smoothstep(e_, e_ * 1.8, abs(abs(rx) - 0.22))) * step(abs(P.y + 34.0), 117.0);
      tar = mix(tar, vec3(0.62, 0.42, 0.06), ln * 0.85);
      float bay = lot < 0.0 && rd > 0.6 ? 1.0 - smoothstep(e_, e_ * 1.8, abs(fract(P.y / 3.2) - 0.5) * 3.2) : 1.0 - smoothstep(e_, e_ * 1.8, abs(abs(rx) - 4.7));
      tar = mix(tar, vec3(0.6), bay * 0.7 * step(as_, 0.0));
      alb = mix(tar, alb, smoothstep(-0.05 - fw, 0.05 + fw, as_));
    }
    // the boatyard: poured concrete in slabs, stained
    float yd = max(abs(P.x - 1.0) - 56.0, abs(P.y + 100.0) - 24.0);
    if (yd < 0.5) {
      vec2 g = abs(fract(P / 6.0) - 0.5) * 6.0;
      vec3 cn = vec3(0.47, 0.455, 0.42) * (0.72 + 0.3 * nz.r + 0.22 * ng.r) * (1.0 - 0.45 * smoothstep(2.93 - fw, 2.98, max(g.x, g.y)) * near);
      cn = mix(cn, vec3(0.2, 0.16, 0.13), smoothstep(0.6, 0.75, ng.b * 0.5 + nz.b * 0.5) * 0.5);
      alb = mix(cn, alb, smoothstep(-0.2, 0.3, yd + (ng.g - 0.5) * 0.6));
    }
    // boards: round the walls, laid along them; down to the beach bar; over to the other one
    float wayN = max(abs(P.x) - 4.0, abs(P.y - 72.0) - 9.0), wayW = max(abs(P.y - 52.0) - 3.0, abs(P.x + 62.0) - 9.0);
    float bd = min(o - 14.0, min(wayN, wayW));
    if (bd < 0.1) {
      float run = o < 14.0 ? o : wayN < wayW ? P.y : P.x, id = floor(run / 0.42), f = abs(fract(run / 0.42) - 0.5);
      vec3 pl = mix(vec3(0.4, 0.31, 0.215), vec3(0.52, 0.43, 0.32), h1(id)) * (0.78 + 0.4 * texture2D(uNoise, vec2(run / 2.0, (P.x + P.y) / 40.0)).g);
      pl *= 1.0 - 0.62 * smoothstep(0.44, 0.49, f) * near;
      pl = mix(pl, (P.y < 0.0 ? vec3(0.03, 0.16, 0.72) : vec3(0.86, 0.24, 0.02)) * (0.75 + 0.4 * ng.r), smoothstep(0.04 + fw, 0.0, abs(o - 1.7) - 0.4) * 0.85);
      pl = mix(pl, vec3(0.8, 0.76, 0.66), smoothstep(0.04 + fw, 0.0, abs(o - 13.6) - 0.16) * 0.8);
      pl = mix(pl, sand, smoothstep(0.62, 0.78, ng.b * 0.45 + nz.b * 0.55) * 0.75);
      alb = mix(pl, alb, smoothstep(0.0, 0.1, bd));
    }
    // the tide's edge
    float quay = step(61.0, P.x) * step(abs(P.y + 8.0), 80.0);
    float tide = d + 0.9 * sin(uT * 0.5 + (P.x - P.y) * 0.07);
    alb *= mix(1.0, 0.56, smoothstep(3.4, 0.6, tide) * (1.0 - quay));
    alb *= mix(1.0, 0.64, uWet);
    c = alb * L + mix(uFogCol, uZen, 0.3) * up * up * uWet * (0.08 + 0.3 * step(bd, 0.0) + 0.2 * step(as_, 0.0));
  } else if (isl < 0.0) {
    c = mix(sand * mix(0.6, 1.0, smoothstep(0.0, -2.0, isl)), vec3(0.05, 0.1, 0.026) * (0.7 + 0.7 * ng.r), smoothstep(-3.0, -7.0, isl)) * L;
  } else {
    float D = min(-d, isl);
    vec3 a = texture2D(uNoise, P / 340.0 + 0.37).rgb;
    vec3 w1 = texture2D(uNoise, P / 23.0 + uT * vec2(0.011, 0.007)).rgb, w2 = texture2D(uNoise, P.yx / 8.7 - uT * vec2(0.014, 0.009)).rgb;
    // bright over the sand flats, dark over weed, blue where it's deep
    float dp = smoothstep(4.0, 95.0, D + (a.r - 0.5) * 120.0) * 0.8 + smoothstep(150.0, 900.0, r) * 0.2;
    vec3 wc = mix(mix(vec3(0.17, 0.54, 0.47), vec3(0.022, 0.31, 0.34), smoothstep(0.0, 0.42, dp)), vec3(0.006, 0.105, 0.21), smoothstep(0.35, 1.0, dp));
    wc = mix(wc, vec3(0.012, 0.13, 0.125), smoothstep(0.53, 0.66, a.g * 0.6 + nz.b * 0.4) * (1.0 - dp) * 0.75);
    wc *= 0.8 + 0.4 * w1.r;
    c = wc * (L * 0.92);
    #ifndef BB_LEAN
    c += wc * uSunCol * bbCaustic(P * 0.8, uT) * (1.0 - dp) * near * 1.1;
    #endif
    // the sky in it, and the sun broken up on its ripples
    vec2 rp = (w1.rg + w2.gb - 1.0) * mix(0.1, 0.2, min(uWet, 1.0));
    vec3 rf = reflect(v, normalize(vec3(rp.x, 1.0, rp.y)));
    float fr = 0.03 + 0.75 * up * up;
    c = mix(c, mix(uFogCol, uZen, smoothstep(0.0, 0.55, abs(rf.y))), fr);
    float sp = max(dot(rf, uSunDir), 0.0);
    sp *= sp; sp *= sp; sp *= sp; sp *= sp; sp *= sp;
    c += uSunCol * sp * sp * smoothstep(0.42, 0.62, w2.r) * 2.2 * step(0.01, 1.0 - uWet);
    // surf: a line of it coming in, lace behind
    float sf = D - 1.6 - 1.4 * sin(uT * 0.5 + (P.x - P.y) * 0.07);
    float foam = (smoothstep(1.7, 0.0, abs(sf)) + 0.55 * smoothstep(7.0, 1.0, sf) * step(0.0, sf) * smoothstep(0.5, 0.62, w1.b)) * smoothstep(0.34, 0.56, w2.g);
    c = mix(c, vec3(0.86, 0.92, 0.92) * L * 0.85, foam * step(P.x, 63.0 + max(abs(P.y + 8.0) - 78.0, 0.0) * 9.0));
  }
  OUT(mix(c, uFogCol, min(1.0 - exp(-d_ * uHaze), 0.96)))`;

/** its mowing: broad stripes that roll like a swell (the way across them, cm) */
export const WAVES = (p: string) => `(${p}.y + step(3.5, uPattern) * step(uPattern, 4.5) * 170.0 * sin(${p}.x * 0.0017))`;
export const WAVED = '(uPattern < 0.5 || (uPattern > 3.5 && uPattern < 4.5))';

/** the paint on the grass: a compass rose in the middle, swells rolling in at each goal, starfish down the wings, sand
 * blown in along the walls (nz: the noise in scope; P, paa, col too) */
export const miamiPaintGLSL = (nz: string, Y: number) => /* glsl */ `if (uPattern > 3.5 && uPattern < 4.5) {
    #define BB_M(d) (1.0 - smoothstep(-paa, paa, d))
    vec2 a_ = abs(P);
    float gy = ${Y.toFixed(1)} - a_.y, r_ = length(P), an = atan(P.x, P.y);
    vec3 tm = P.y < 0.0 ? vec3(0.018, 0.105, 0.52) : vec3(0.66, 0.17, 0.012);
    vec3 cream = vec3(0.76, 0.69, 0.52), aqua = vec3(0.012, 0.27, 0.27);
    // the rose: four long points and four short, each half light and half dark, in a ring marked off in degrees
    float q4 = an / 1.5707963, k4 = (fract(q4 + 0.5) - 0.5) * 1.5707963, k8 = (fract(q4) - 0.5) * 1.5707963;
    vec2 u4 = r_ * vec2(abs(sin(k4)), cos(k4)), u8 = r_ * vec2(abs(sin(k8)), cos(k8));
    float s4 = max(u4.x - u4.y * 0.42, u4.x - (1000.0 - u4.y) * 0.15), s8 = max(u8.x - u8.y * 0.4, u8.x - (690.0 - u8.y) * 0.16);
    float deg_ = abs(fract(an * 36.0 / 6.2831853) - 0.5) / 36.0 * 6.2831853 * r_;
    float ring_ = max(max(BB_M(abs(r_ - 1085.0) - 22.0), BB_M(abs(r_ - 800.0) - 11.0)), BB_M(abs(r_ - 1010.0) - 34.0) * BB_M(deg_ - 13.0));
    vec3 rc_ = mix(cream, aqua, smoothstep(-paa, paa, r_ * sin(k8)));
    rc_ = mix(rc_, mix(cream, tm, smoothstep(-paa, paa, r_ * sin(k4))), BB_M(s4));
    float rose = max(BB_M(s8), BB_M(s4));
    vec3 pp = mix(cream, rc_, rose);
    float pk = max(ring_, rose);
    // the swells
    float inB = BB_M(max(a_.x - 1690.0, gy - 1050.0)) * step(0.0, gy);
    float sw = gy + 58.0 * sin(P.x / 128.0), sj = floor(sw / 262.0), sf_ = fract(sw / 262.0) * 262.0;
    vec3 wc_ = mix(mix(tm, aqua, 0.2 + 0.18 * sj), cream, BB_M(abs(sf_ - 131.0) - 26.0));
    pp = mix(pp, wc_, inB);
    pk = max(pk, inB * BB_M(abs(sf_ - 131.0) - 92.0));
    // starfish
    vec2 w_ = vec2(a_.x - 3150.0, (fract(a_.y / 900.0) - 0.5) * 900.0);
    float sa_ = atan(w_.x, w_.y) + floor(a_.y / 900.0) * 0.5, arm = 0.5 + 0.5 * cos(5.0 * sa_);
    float sd_ = length(w_) - 225.0 * (0.34 + 0.66 * arm * arm);
    float inW = step(450.0, a_.y) * step(a_.y, 3600.0) * step(500.0, abs(w_.y) + 500.0);
    float st_ = BB_M(sd_) * inW;
    pp = mix(pp, mix(mix(tm, cream, 0.18), cream, BB_M(abs(sd_ + 26.0) - 6.0)), st_ * (1.0 - inB));
    pk = max(pk, st_);
    float worn = smoothstep(0.6, 0.72, ${nz}(P * 0.0021 + 3.0) * 0.5 + ${nz}(P * 0.009) * 0.32 + ${nz}(P * 0.05) * 0.18);
    col = mix(col, pp * (0.8 + 0.36 * ${nz}(P * 0.09)), pk * (0.86 - 0.62 * worn));
    // the sand
    float ed_ = max(max(a_.x - 4096.0, a_.y - 5120.0), (a_.x + a_.y - 8064.0) * 0.7071);
    float blown = smoothstep(-900.0, -240.0, ed_) * 0.34 + ${nz}(P * 0.0033 + 4.0) * 0.5 + ${nz}(P * 0.021) * 0.3 + ${nz}(P * 0.12) * 0.16;
    col = mix(col, vec3(0.5, 0.42, 0.28), smoothstep(0.72, 0.96, blown) * 0.75);
  }`;

// ------------------------------------------------------------------ what moves
/** things on rounds of their own, nose first (the models' noses point along y): boats, planes */
export interface Round { x: number; y: number; rx: number; ry: number; z: number; w: number; ph: number; size: number; bank: number; bob: number }
export function rounds(ims: THREE.InstancedMesh[], list: Round[]): (t: number) => void {
  const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'ZXY'), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return (t) => {
    list.forEach((o, i) => {
      const a = o.ph + t * o.w, k = Math.sign(o.w);
      const vx = -Math.sin(a) * o.rx * k, vy = Math.cos(a) * o.ry * k;
      p.set(o.x + Math.cos(a) * o.rx, o.y + Math.sin(a) * o.ry, o.z + o.bob * Math.sin(t * 1.3 + i * 2.0));
      e.set(o.bob * 0.12 * Math.sin(t * 1.7 + i), -o.bank * k, Math.atan2(-vx, vy));
      m.compose(p, q.setFromEuler(e), s.setScalar(o.size));
      for (const im of ims) im.setMatrixAt(i, m);
    });
    for (const im of ims) im.instanceMatrix.needsUpdate = true;
  };
}

/** cars over the long bridge, both ways (its posts run one end to the other; the way back is on the far side) */
export function crossing(ims: THREE.InstancedMesh[], rail: THREE.Vector3[], n: number): (t: number) => void {
  const path = new THREE.CatmullRomCurve3(rail.filter(Boolean)), len = path.getLength();
  const a = path.getPointAt(0), b = path.getPointAt(1), dir = b.clone().sub(a).setZ(0).normalize(), over = new THREE.Vector3(dir.y, -dir.x, 0).multiplyScalar(5.2);
  const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'ZXY'), q = new THREE.Quaternion(), s = new THREE.Vector3(1.25, 1.25, 1.25), p = new THREE.Vector3(), g = new THREE.Vector3();
  const at = Array.from({ length: n }, (_, i) => ({ back: i % 2, off: ((i + 0.7 * Math.sin(i * 5.1)) / n) * len, v: 22 + 2 * Math.sin(i * 2.3) }));
  return (t) => {
    at.forEach((c, i) => {
      let k = ((((c.off + t * 23) % len) + len) % len) / len;
      if (c.back) k = 1 - k;
      path.getPointAt(k, p);
      path.getTangentAt(k, g);
      if (c.back) {
        p.add(over);
        g.negate();
      }
      e.set(Math.asin(g.z), 0, Math.atan2(-g.x, g.y));
      m.compose(p, q.setFromEuler(e), s);
      for (const im of ims) im.setMatrixAt(i, m);
    });
    for (const im of ims) im.instanceMatrix.needsUpdate = true;
  };
}

/** Dolphins, in pods off the shores, leaping as they go round. Modelled straight (x a share of the length back from the
 * nose; y, z metres out from the spine; colour r: 0 body, 0.7 fin, 1 eye) and bent here along the leaps they make;
 * under the water they're under the ground, which hides them. */
export function dolphins(group: THREE.Group, model: THREE.BufferGeometry, U: Record<string, THREE.IUniform>, lean: boolean): void {
  const LEN = 16, geo = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(model.attributes)) if (k !== 'aId') geo.setAttribute(k, a);
  geo.setIndex(model.index);
  const a: number[] = [], b: number[] = [];
  // [middle x, y, how far round it, leaps a lap]
  for (const [x, y, r, n] of [[118, 150, 26, 5], [-110, 150, 24, 5], [150, 0, 0, 0]].slice(0, 2)) for (let i = 0; i < (lean ? 3 : 5); i++) {
    a.push(x + (i % 2) * 5, y - (i % 3) * 4, r + (i % 3) * 3, i * 0.42);
    b.push(n, 0.3 + 0.06 * (i % 3), i * 1.9, 0);
  }
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
  geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
  geo.instanceCount = a.length / 4;
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    name: 'world-dolphin',
    side: THREE.DoubleSide,
    defines: lean ? { BB_GRADE: '' } : {},
    uniforms: { ...U, uGr: GRADE_U },
    vertexShader: /* glsl */ `
      attribute vec4 aCol, iA, iB; uniform float uT, uHaze; uniform vec3 uSunDir, uSunCol, uSky, uGnd, uFogCol; varying vec3 vC;
      vec3 way(float a){ return vec3(iA.x + cos(a) * iA.z, iA.y + sin(a) * iA.z, 4.6 * sin(a * iB.x + iB.z) - 1.5); }
      void main(){
        float s = position.x, k = iB.y, a = uT * 0.22 + iA.w - s * ${LEN.toFixed(1)} * k / iA.z;
        vec3 c = way(a), T = normalize(way(a + 0.01) - way(a - 0.01));
        vec3 side = normalize(cross(vec3(0.0, 0.0, 1.0), T)), up = cross(T, side);
        c += up * sin(uT * 6.0 - s * 3.6 + iA.w * 9.0) * s * s * 1.2 * k;
        vec3 n = normalize(mat3(modelMatrix) * (side * normal.y + up * normal.z - T * normal.x));
        vec4 w = modelMatrix * vec4(c + (side * position.y + up * position.z) * k, 1.0);
        float part = aCol.r * aCol.r;
        vec3 alb = part > 0.8 ? vec3(0.01) : part > 0.1 ? vec3(0.13, 0.17, 0.2) : mix(vec3(0.15, 0.2, 0.24), vec3(0.62, 0.64, 0.62), smoothstep(-0.1, -0.6, sin(uv.y * 6.2831853)));
        vec3 v = normalize(w.xyz - cameraPosition);
        vC = alb * (uSunCol * max(dot(n, uSunDir), 0.0) + mix(uGnd, uSky, 0.5 + 0.5 * n.y) * 1.2) + uSunCol * pow(max(dot(reflect(v, n), uSunDir), 0.0), 24.0) * 0.7;
        vC = mix(uFogCol, vC, exp(-distance(w.xyz, cameraPosition) * uHaze));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 2;
  group.add(m);
}
