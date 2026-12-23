import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';

/**
 * Every particle in the game. A particle is written once, when it is born: where, how fast, how it
 * slows, falls, grows, spins, what it looks like. The vertex shader works out where it is now from
 * that alone, so a goal's thousand sparks cost the processor nothing after the moment they're thrown,
 * and only the newborn go up to the GPU. All of them (sparks, fire, smoke, rings, beams, lightning)
 * are quads off one sheet of pictures (public/boost/fx.webp, tools/boost/fxatlas.py): one draw for
 * those that are light, one for those that are stuff (smoke, paper, coins).
 *
 * In the simulation's frame, cm.
 */
const LEAN = chromebook();
/** Chromebook mode: fewer and a little smaller */
const KEEP = LEAN ? 0.6 : 1;

/** what a particle looks like: the sheet's pictures in order, then the ones made of several */
export const SH = {
  GLOW: 0, ORB: 1, RING: 2, STAR: 3, FLAKE: 4, PIXEL: 5, PETAL: 6, CONFETTI: 7, COIN: 8, SHARD: 9, BUBBLE: 10, SPARK: 11, SHELL: 12, SHOCK: 13, BEAM: 14, FLARE: 15,
  FLAME: 16, DROP: 17, HEX: 18, CRACK: 19, NEBULA: 20, SWIRL: 21, DISC: 22, PETAL_BIG: 23, RAY: 24, SPIKE: 25,
  /** the fireball: burns in its colour, cools to smoke in `dark` */
  FIRE: 32,
  /** the fireball's smoke only */
  SMOKE: 33,
  BOLT: 34,
} as const;

/** how it lies: facing the camera; drawn out along its flight; from one point to another; flat across a direction */
const FACE = 0, FLIGHT = 64, SPAN = 128, FLAT = 192;

export interface Emit {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  r: number;
  g: number;
  b: number;
  life: number;
  /** across, cm; and how fast that grows */
  size: number;
  grow?: number;
  drag?: number;
  grav?: number;
  /** its look (SH) */
  sh?: number;
  /** how solid (1) */
  a?: number;
  /** turning, rad/s */
  spin?: number;
  /** drawn out along its flight: this many seconds of it (sparks), and never shorter than its size */
  len?: number;
  /** fire: how bright its smoke stands once it cools (0.8; 0: none) */
  dark?: number;
  /** fire: how far through its burning it starts (0: a white-hot ball; 0.2: rolling flame) */
  from?: number;
  /** seconds before it appears */
  delay?: number;
  /** round (ox, oy) at ow rad/s, outward at or cm/s */
  ox?: number;
  oy?: number;
  ow?: number;
  or?: number;
  /** from here to here plus (bx, by, bz); `ends`: how many times faster the far end flies */
  span?: [number, number, number];
  ends?: number;
  /** lying flat across this direction */
  flat?: [number, number, number];
  /** its own place in its random numbers (0..1) */
  ph?: number;
}

const F = 24;
const tex: { value: THREE.Texture | null } = { value: null };
/** fetch the sheet (before the first effect is drawn) */
export async function loadFx(base: string): Promise<void> {
  try {
    const t = await new THREE.TextureLoader().loadAsync(`${base}fx.webp`);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = LEAN ? 1 : 4;
    tex.value = t;
  } catch (e) {
    console.warn('[boost] the effects sheet did not load', e);
  }
}

const VERT = /* glsl */ `
attribute vec2 corner;
attribute vec4 iP, iV, iC, iS, iX, iO;
uniform float uT;
varying vec4 vC; varying vec4 vU; varying vec4 vM;
float h11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
void main(){
  float t = uT - iP.w, life = iV.w;
  if (t < 0.0 || t >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float u = t / life;
  float kind = mod(iX.x, 64.0), how = floor(iX.x / 64.0 + 0.001), ph = iX.y;
  // where it has got to: thrown, slowed by the air, falling
  float k = iS.z, e = k > 0.001 ? (1.0 - exp(-k * t)) / k : t;
  vec3 p = iP.xyz + iV.xyz * e;
  p.z -= iS.w * (k > 0.001 ? (t - e) / k : 0.5 * t * t);
  vec3 v = iV.xyz * (1.0 - k * e) - vec3(0.0, 0.0, iS.w * e);
  bool blast = kind == 12.0 || kind == 13.0 || kind == 19.0;
  float out3 = 1.0 - (1.0 - u) * (1.0 - u) * (1.0 - u);
  float size = 0.5 * mix(iS.x, iS.y, blast ? out3 : u);
  if (how == 0.0 && (iO.z != 0.0 || iO.w != 0.0)) {
    vec2 d = p.xy - iO.xy;
    float r = max(0.0, length(d) + iO.w * t), a = atan(d.y, d.x) + iO.z * t;
    p.xy = iO.xy + r * vec2(cos(a), sin(a));
  }
  // (what falls lands: paper lies where it drops, the rest bounces a little)
  if (how < 2.0 && iS.w > 0.0 && p.z < 3.0) p.z = kind == 7.0 || kind == 6.0 ? 3.0 : 3.0 + min(60.0, (3.0 - p.z) * 0.22);
  mat3 R = mat3(modelViewMatrix);
  float S = length(R[0]);
  vec4 c4 = modelViewMatrix * vec4(p, 1.0);
  vec2 q = corner;
  float lit = 1.0, z = p.z;
  if (how < 0.5) {
    // facing the camera, turned; paper, coins and petals tumbling
    float a = kind == 32.0 || kind == 33.0 ? (ph - 0.5) * 1.6 + iX.z * t : iX.z * t + (kind == 15.0 || kind == 5.0 ? 0.0 : ph * 6.2832);
    if (kind >= 6.0 && kind <= 8.0) { float f = cos(t * (6.0 + ph * 5.0) + ph * 40.0); lit = 0.62 + 0.38 * abs(f); q.x *= max(0.1, abs(f)); }
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) * size;
    if (kind == 15.0) q *= vec2(1.0, 0.3);
    c4.xyz += vec3(q * S, 0.0);
    z += dot(vec3(q, 0.0), R[2]) / S;
  } else if (how < 1.5) {
    // drawn out along its flight, its head where it is
    vec3 d = R * v;
    float L = length(d.xy);
    vec2 n = L > 1e-4 ? d.xy / L : vec2(1.0, 0.0);
    if (kind == 11.0) size *= 1.7;
    float len = max(size * 2.0 * S, L * iX.w);
    c4.xyz += vec3(n * (corner.x * 0.5 - 0.5) * len + vec2(-n.y, n.x) * corner.y * size * S, 0.0);
  } else if (how < 2.5) {
    // from a to b
    vec3 off = iO.xyz;
    if (kind == 25.0 || kind == 23.0) { float g = min(1.0, t * 5.0); off *= 1.0 - (1.0 - g) * (1.0 - g) * (1.0 - g); }
    vec3 b = p + off + iV.xyz * e * (iO.w - 1.0);
    vec3 A = c4.xyz, B = (modelViewMatrix * vec4(b, 1.0)).xyz, d = B - A;
    // (an end behind the camera brought round in front of it)
    vec3 M = mix(A, B, corner.x * 0.5 + 0.5);
    vec3 sd = cross(d, -M); float sl = length(sd);
    sd = sl > 1e-5 ? sd / sl : vec3(1.0, 0.0, 0.0);
    c4.xyz = M + sd * corner.y * size * S;
    z = 99.0;
  } else {
    // flat across a direction
    vec3 n = normalize(iO.xyz + vec3(0.0, 0.0, 1e-5)), x = normalize(abs(n.z) < 0.9 ? cross(n, vec3(0.0, 0.0, 1.0)) : cross(n, vec3(0.0, 1.0, 0.0))), y = cross(n, x);
    float a = ph * 6.2832 + iX.z * t;
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) * size;
    c4 = modelViewMatrix * vec4(p + x * q.x + y * q.y, 1.0);
    z = 99.0;
  }
  gl_Position = projectionMatrix * c4;
  // how it comes and goes
  float al = iC.a * min(1.0, t * 30.0 + 0.25);
  float left = 1.0 - u;
  if (kind == 32.0 || kind == 33.0) al *= min(1.0, left * 2.1) * (kind == 33.0 ? min(1.0, u * 9.0 + 0.1) : 1.0);
  else if (blast || kind == 14.0 || kind == 24.0 || kind == 15.0) al *= left * left;
  else if ((kind >= 5.0 && kind <= 9.0) || kind == 25.0 || kind == 23.0 || kind == 17.0) al *= min(1.0, left * 4.5);
  else if (kind == 3.0) al *= left * (0.55 + 0.45 * sin(uT * 15.0 + ph * 40.0));
  else if (kind == 34.0) al *= step(0.25, h11(floor(uT * 34.0) + ph * 91.0)) * min(1.0, left * 3.0);
  else al *= left;
  // (gone before it fills the lens)
  al *= smoothstep(0.8, 3.2, -c4.z);
  vC = vec4(iC.rgb * lit, al);
  // its picture
  vec2 c = corner * vec2(0.5, -0.5) + 0.5;
  vM = vec4(0.0, 0.0, mod(iX.w, 4.0), z);
  if (kind == 34.0) {
    float s = floor(uT * 24.0) + ph * 57.0, f = h11(s + 3.0);
    vU = vec4(0.5 + 0.5 * (f > 0.5 ? c.x : 1.0 - c.x), 0.5 + (floor(h11(s) * 4.0) + 0.02 + 0.96 * c.y) * 0.125, 0.0, 0.0);
  } else if (kind > 31.0) {
    float from = floor(iX.w / 4.0) / 20.0;
    float fr = kind == 33.0 ? 15.0 + u * 19.9 : (from + u * (1.0 - from)) * 34.9;
    float f0 = floor(fr);
    vec2 w = vec2(1020.0 / 2048.0, 1020.0 / 1024.0) / 6.0;
    vU = vec4((vec2(mod(f0, 6.0), floor(f0 / 6.0)) + c) * w, (vec2(mod(f0 + 1.0, 6.0), floor((f0 + 1.0) / 6.0)) + c) * w);
    vM.x = 1.0 + fr - f0;
    vM.y = kind == 33.0 ? 0.0 : 1.0;
  } else {
    if (how > 1.5 && how < 2.5 && kind == 14.0) c.x = 0.5;
    vU = vec4(0.5 + (mod(kind, 8.0) + 0.01 + 0.98 * c.x) * 0.0625, (floor(kind / 8.0) + 0.01 + 0.98 * c.y) * 0.125, 0.0, 0.0);
  }
}`;

const FRAG = /* glsl */ `
uniform sampler2D uTex; uniform float uSolid; uniform vec3 uAir;
varying vec4 vC; varying vec4 vU; varying vec4 vM;
void main(){
  vec3 s = texture2D(uTex, vU.xy).rgb;
  vec3 c; float a = s.b;
  float peak = max(vC.r, max(vC.g, vC.b));
  if (vM.x > 0.5) {
    #ifndef LEAN
      s = mix(s, texture2D(uTex, vU.zw).rgb, vM.x - 1.0);
      a = s.b;
    #endif
    // smoke in the light it stands in (vM.z: how dark the soot), and the fire in its folds
    if (vM.y > 0.5) {
      float h = s.g;
      vec3 f = h < 0.45 ? vC.rgb * (h / 0.45) * (h / 0.45) : mix(vC.rgb, mix(vC.rgb, vec3(peak), 0.28) * 1.15, (h - 0.45) / 0.55);
      c = f * 0.55 * min(1.0, h * 3.0) + uAir * mix(vec3(1.0), vC.rgb / max(peak, 0.001), 0.5) * s.r * vM.z;
      // (little soot: it burns away to nothing, not to black)
      a *= mix(min(1.0, h * 3.2), 1.0, min(1.0, vM.z * 2.6));
    } else c = vC.rgb * s.r * 1.7;
    // (no hard line where it meets the ground)
    a *= smoothstep(-20.0, 90.0, vM.w);
    c *= a;
  } else c = vC.rgb * s.g + mix(vC.rgb, vec3(peak), 0.85) * s.r;
  // (kept from burning out to white: past a point brighter only gets a little brighter)
  float top = max(c.r, max(c.g, c.b));
  if (top > 1.35) c *= (1.35 + (top - 1.35) * 0.32) / top;
  a *= vC.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(c * vC.a, a * uSolid);
}`;

let quad: { corner: THREE.BufferAttribute; index: THREE.BufferAttribute } | null = null;
/** how bright smoke stands in the air here (set with the time of day) */
export const FX_AIR = { value: new THREE.Color(0.5, 0.5, 0.55) };

/** a pool of particles: one draw */
export class Particles {
  readonly mesh: THREE.Mesh;
  private readonly d: Float32Array;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly geo = new THREE.InstancedBufferGeometry();
  /** when each one dies */
  private readonly end: Float32Array;
  private readonly uT = { value: 0 };
  /** one past the last one alive; where to look for a free place next */
  private hi = 0;
  private cur = 0;
  /** the places written since the last frame, in runs */
  private runs: number[] = [];
  private now = 0;

  constructor(private readonly max: number, solid: boolean) {
    this.d = new Float32Array(max * F);
    this.end = new Float32Array(max).fill(-1);
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, F, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    quad ??= { corner: new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2), index: new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1) };
    this.geo.setAttribute('corner', quad.corner);
    this.geo.setIndex(quad.index);
    ['iP', 'iV', 'iC', 'iS', 'iX', 'iO'].forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      defines: LEAN ? { LEAN: 1 } : {},
      uniforms: { uT: this.uT, uTex: tex, uSolid: { value: solid ? 1 : 0 }, uAir: FX_AIR },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // (light adds, stuff covers: the same blend does both, by how solid it is)
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = solid ? 11 : 12;
    this.mesh.visible = false;
  }

  get count(): number {
    return this.hi;
  }

  /** a new particle (`always`: not one of those Chromebook mode leaves out) */
  add(e: Emit, always = false): void {
    if (!always && KEEP < 1 && Math.random() > KEEP) return;
    const { end, now, max, d } = this;
    let i = this.cur;
    while (i < max && end[i] > now) i++;
    if (i >= max) return;
    this.cur = i + 1;
    if (i >= this.hi) this.hi = i + 1;
    const t0 = now + (e.delay ?? 0);
    end[i] = t0 + e.life;
    const o = i * F;
    d[o] = e.x;
    d[o + 1] = e.y;
    d[o + 2] = e.z;
    d[o + 3] = t0;
    d[o + 4] = e.vx ?? 0;
    d[o + 5] = e.vy ?? 0;
    d[o + 6] = e.vz ?? 0;
    d[o + 7] = e.life;
    d[o + 8] = e.r;
    d[o + 9] = e.g;
    d[o + 10] = e.b;
    d[o + 11] = e.a ?? 1;
    d[o + 12] = e.size;
    d[o + 13] = Math.max(0, e.size + (e.grow ?? 0) * e.life);
    d[o + 14] = e.drag ?? 0;
    d[o + 15] = e.grav ?? 0;
    const sh = e.sh ?? 0;
    d[o + 16] = Math.floor(sh) + (e.span ? SPAN : e.flat ? FLAT : e.len !== undefined && sh < 32 ? FLIGHT : FACE);
    d[o + 17] = e.ph ?? Math.random();
    d[o + 18] = e.spin ?? 0;
    d[o + 19] = sh >= 32 ? (e.dark ?? 0.8) + 4 * Math.floor((e.from ?? 0) * 20) : (e.len ?? 0);
    const f = e.span ?? e.flat;
    d[o + 20] = f ? f[0] : (e.ox ?? 0);
    d[o + 21] = f ? f[1] : (e.oy ?? 0);
    d[o + 22] = f ? f[2] : (e.ow ?? 0);
    d[o + 23] = f ? (e.ends ?? 1) : (e.or ?? 0);
    const r = this.runs, n = r.length;
    if (n && r[n - 1] === i) r[n - 1] = i + 1;
    else r.push(i, i + 1);
  }

  update(dt: number): void {
    this.now += dt;
    const { end, now } = this;
    while (this.hi > 0 && end[this.hi - 1] <= now) this.hi--;
    this.cur = 0;
    this.mesh.visible = this.hi > 0;
    this.geo.instanceCount = this.hi;
    if (!this.hi) {
      // (nothing alive: the clock starts over, so it never grows too big to be exact)
      this.now = 0;
      this.runs.length = 0;
      end.fill(-1);
      return;
    }
    this.uT.value = now;
    const r = this.runs;
    if (!r.length) return;
    // (three.js clears the ranges as it sends them: until then they add up)
    if (this.buf.updateRanges.length > 60) {
      this.buf.clearUpdateRanges();
      this.buf.addUpdateRange(0, this.d.length);
    }
    if (r.length <= 12) for (let i = 0; i < r.length; i += 2) this.buf.addUpdateRange(r[i] * F, (r[i + 1] - r[i]) * F);
    else {
      let lo = 1e9, hi = 0;
      for (let i = 0; i < r.length; i += 2) {
        lo = Math.min(lo, r[i]);
        hi = Math.max(hi, r[i + 1]);
      }
      this.buf.addUpdateRange(lo * F, (hi - lo) * F);
    }
    this.buf.needsUpdate = true;
    r.length = 0;
  }
}
