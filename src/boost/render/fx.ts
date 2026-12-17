import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';

/** Chromebook mode: fewer, smaller particles, none over 180 px across (big soft ones stacked up are
 * what a small GPU chokes on) */
const LEAN = chromebook();
const KEEP = LEAN ? 0.55 : 1;
const SIZE = LEAN ? 0.75 : 1;

/**
 * Particles, all in the simulation frame (cm): a glowing additive pool (boost trails, sparks, the
 * goal fireworks, the supersonic streaks) and a soft alpha pool (smoke, dust, confetti), plus the
 * goal shockwave. CPU-integrated, drawn as point sprites with per-particle size, colour and fade.
 */

interface Pool {
  n: number;
  max: number;
  pos: Float32Array;
  vel: Float32Array;
  col: Float32Array;
  life: Float32Array;
  age: Float32Array;
  size: Float32Array;
  grow: Float32Array;
  drag: Float32Array;
  grav: Float32Array;
  /** the sprite's shape (integer part) and its own phase (fraction): see SH */
  shape: Float32Array;
  /** a swirl: the centre it turns round (x, y), how fast (rad/s) and how fast it spirals out (cm/s) */
  orb: Float32Array;
  geo: THREE.BufferGeometry;
  aPos: THREE.BufferAttribute;
  aCol: THREE.BufferAttribute;
  aSize: THREE.BufferAttribute;
  aAlpha: THREE.BufferAttribute;
  aShape: THREE.BufferAttribute;
  points: THREE.Points;
  uT: { value: number };
}

/**
 * The sprite shapes a particle can take. Each is drawn crisp in the fragment shader (no textures),
 * so a trail or an explosion reads as clean objects rather than blurry dots:
 *   GLOW    a soft round glow (the old look)
 *   ORB     a ball of light like a boost pad's orb: a solid bright ball, a white-hot heart, a halo
 *   RING    a hollow ring with a glint: a bubble, a shock pulse
 *   STAR    a four-pointed twinkle that flickers
 *   FLAKE   a six-armed snowflake, turning
 *   PIXEL   a hard-edged square
 *   PETAL   a soft pointed oval, turning (best in the soft pool)
 *   CONFETTI a paper rectangle tumbling over and over
 *   COIN    a gold disc spinning on its axis, rim catching the light
 *   SHARD   a long thin diamond, turning: ice, glass, crystal
 */
export const SH = { GLOW: 0, ORB: 1, RING: 2, STAR: 3, FLAKE: 4, PIXEL: 5, PETAL: 6, CONFETTI: 7, COIN: 8, SHARD: 9 } as const;

/** the shapes, shared by both pools; `additive` picks how the result is written */
function shapeFrag(additive: boolean): string {
  return `uniform float uT; varying vec3 vC; varying float vA; varying float vS; varying vec2 vR;
    // (richer colour: more saturated, and the brightest kept from blowing out to white)
    vec3 bbRich(vec3 c){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(l), c, 1.4)); float pk = max(c.r, max(c.g, c.b)); return pk > 1.7 ? c * (1.7 + (pk - 1.7) * 0.3) / pk : c; }
    void main(){
      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float s = floor(vS + 0.001);
      float ph = fract(vS);
      vec2 q = vec2(p.x * vR.x - p.y * vR.y, p.x * vR.y + p.y * vR.x);
      vec3 c = vC;
      float k;
      float peak = max(vC.r, max(vC.g, vC.b));
      if (s < 0.5) {
        float d = dot(p, p); if (d > 1.0) discard;
        k = ${additive ? 'exp(-d * 3.2)' : '(1.0 - d) * (1.0 - d)'};
      } else if (s < 1.5) {
        float r = length(p); if (r > 1.0) discard;
        float ball = 1.0 - smoothstep(0.36, 0.44, r);
        float hot = 1.0 - smoothstep(0.0, 0.3, r);
        k = ball * 0.95 + exp(-r * r * 6.0) * 0.5;
        c = mix(vC, vec3(peak), hot * 0.35);
      } else if (s < 2.5) {
        float r = length(p); if (r > 1.0) discard;
        k = exp(-pow((r - 0.74) / 0.09, 2.0)) + exp(-dot(p - vec2(-0.32, 0.34), p - vec2(-0.32, 0.34)) * 70.0) * 1.2 + (1.0 - smoothstep(0.0, 0.8, r)) * 0.06;
      } else if (s < 3.5) {
        float tw = 0.6 + 0.4 * sin(uT * 13.0 + ph * 40.0);
        k = (exp(-abs(q.x) * 16.0) * exp(-abs(q.y) * 2.4) + exp(-abs(q.y) * 16.0) * exp(-abs(q.x) * 2.4)) * tw + exp(-dot(p, p) * 20.0) * 1.3;
        c = mix(vC, vec3(peak), exp(-dot(p, p) * 30.0) * 0.5);
      } else if (s < 4.5) {
        float r = length(q); if (r > 1.0) discard;
        float a = atan(q.y, q.x);
        float an = mod(a + 0.5236, 1.0472) - 0.5236;
        float arm = exp(-pow(r * sin(an) * 22.0, 2.0)) * (1.0 - smoothstep(0.75, 0.95, r));
        float twig = exp(-pow((r - 0.55) * 9.0, 2.0)) * exp(-pow(r * sin(abs(an) - 0.45) * 18.0, 2.0));
        k = arm + twig * 0.8 + exp(-r * r * 40.0);
      } else if (s < 5.5) {
        vec2 a = abs(p);
        float m = max(a.x, a.y); if (m > 0.78) discard;
        k = 1.0;
        c = vC * (m > 0.6 ? 1.35 : 0.85);
      } else if (s < 6.5) {
        float d = pow(q.x / 0.95, 2.0) + pow(q.y / 0.42, 2.0) * (1.0 + q.x * 0.6);
        if (d > 1.0) discard;
        k = 1.0 - smoothstep(0.7, 1.0, d);
        c = mix(vC, vec3(1.0, 0.97, 0.98) * peak, (1.0 - d) * 0.35);
      } else if (s < 7.5) {
        float fl = sin(uT * 9.0 + ph * 30.0);
        vec2 r = vec2(q.x / max(0.12, abs(fl)), q.y);
        if (abs(r.x) > 0.82 || abs(r.y) > 0.42) discard;
        k = 1.0;
        c = vC * (0.55 + 0.45 * abs(fl)) * (fl > 0.0 ? 1.0 : 0.8);
      } else if (s < 8.5) {
        float fl = cos(uT * 7.0 + ph * 30.0);
        vec2 r = vec2(p.x / max(0.1, abs(fl)), p.y);
        float d = length(r); if (d > 0.8) discard;
        float rim = smoothstep(0.58, 0.72, d);
        k = 1.0;
        c = vC * (0.75 + 0.6 * rim + 0.5 * pow(max(0.0, -r.x * 0.7 + r.y * 0.7), 3.0)) * (0.7 + 0.3 * abs(fl));
      } else {
        float d = abs(q.x) / 0.95 + abs(q.y) / 0.16;
        if (d > 1.0) discard;
        k = 1.0 - d * 0.6;
        c = mix(vC, vec3(peak), (1.0 - d) * 0.3);
      }
      ${additive ? 'c = bbRich(c);\n      gl_FragColor = vec4(c * k * vA, k * vA);' : 'gl_FragColor = vec4(c, clamp(k, 0.0, 1.0) * vA);'}
    }`;
}

/** a pool's particles one step on, the dead ones dropped and the live packed to the front, and their
 * attributes filled for the GPU (a function of its own, small enough for the engine to compile it
 * tight: inside FX.update every sum made a throwaway number, a garbage collection a second) */
function stepPool(p: Pool, dt: number, clock: number): void {
  p.uT.value = clock % 1000;
  let j = 0;
  for (let i = 0; i < p.n; i++) {
    const age = p.age[i] + dt;
    if (age >= p.life[i]) continue;
    // compact into slot j
    if (j !== i) {
      p.pos.copyWithin(j * 3, i * 3, i * 3 + 3);
      p.vel.copyWithin(j * 3, i * 3, i * 3 + 3);
      p.col.copyWithin(j * 3, i * 3, i * 3 + 3);
      p.life[j] = p.life[i];
      p.size[j] = p.size[i];
      p.grow[j] = p.grow[i];
      p.drag[j] = p.drag[i];
      p.grav[j] = p.grav[i];
      p.shape[j] = p.shape[i];
      p.orb.copyWithin(j * 4, i * 4, i * 4 + 4);
    }
    p.age[j] = age;
    const dr = Math.exp(-p.drag[j] * dt);
    p.vel[j * 3] *= dr;
    p.vel[j * 3 + 1] *= dr;
    p.vel[j * 3 + 2] = p.vel[j * 3 + 2] * dr - p.grav[j] * dt;
    p.pos[j * 3] += p.vel[j * 3] * dt;
    p.pos[j * 3 + 1] += p.vel[j * 3 + 1] * dt;
    p.pos[j * 3 + 2] += p.vel[j * 3 + 2] * dt;
    const ow = p.orb[j * 4 + 2];
    const orr = p.orb[j * 4 + 3];
    if (ow !== 0 || orr !== 0) {
      // (the swirl: turned round its centre, spiralling out or in)
      const cx = p.orb[j * 4];
      const cy = p.orb[j * 4 + 1];
      const dx = p.pos[j * 3] - cx;
      const dy = p.pos[j * 3 + 1] - cy;
      const r0 = Math.hypot(dx, dy);
      const r1 = Math.max(0, r0 + orr * dt);
      const a = Math.atan2(dy, dx) + ow * dt;
      p.pos[j * 3] = cx + Math.cos(a) * r1;
      p.pos[j * 3 + 1] = cy + Math.sin(a) * r1;
    }
    if (p.pos[j * 3 + 2] < 2) {
      p.pos[j * 3 + 2] = 2;
      p.vel[j * 3 + 2] *= -0.3;
    }
    p.size[j] += p.grow[j] * dt;
    const t = age / p.life[j];
    const pa = p.aPos.array as Float32Array;
    pa[j * 3] = p.pos[j * 3];
    pa[j * 3 + 1] = p.pos[j * 3 + 1];
    pa[j * 3 + 2] = p.pos[j * 3 + 2];
    const ca = p.aCol.array as Float32Array;
    ca[j * 3] = p.col[j * 3];
    ca[j * 3 + 1] = p.col[j * 3 + 1];
    ca[j * 3 + 2] = p.col[j * 3 + 2];
    (p.aSize.array as Float32Array)[j] = p.size[j];
    (p.aShape.array as Float32Array)[j] = p.shape[j];
    (p.aAlpha.array as Float32Array)[j] = (1 - t) * Math.min(1, age * 20);
    j++;
  }
  p.n = j;
  p.geo.setDrawRange(0, j);
  for (const a of [p.aPos, p.aCol, p.aSize, p.aAlpha, p.aShape]) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, j * a.itemSize);
    a.needsUpdate = true;
  }
}

function pool(max: number, additive: boolean): Pool {
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
  const aCol = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
  const aSize = new THREE.BufferAttribute(new Float32Array(max), 1);
  const aAlpha = new THREE.BufferAttribute(new Float32Array(max), 1);
  const aShape = new THREE.BufferAttribute(new Float32Array(max), 1);
  for (const a of [aPos, aCol, aSize, aAlpha, aShape]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  geo.setAttribute('color', aCol);
  geo.setAttribute('size', aSize);
  geo.setAttribute('alpha', aAlpha);
  geo.setAttribute('shape', aShape);
  geo.setDrawRange(0, 0);
  const uT = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 800 }, uT },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; attribute float shape;
      varying vec3 vC; varying float vA; varying float vS; varying vec2 vR; uniform float uScale; uniform float uT;
      void main(){ vC = color; vA = alpha; vS = shape;
        float ph = fract(shape);
        float an = ph * 6.2832 + uT * (ph - 0.5) * 6.0;
        vR = vec2(cos(an), sin(an));
        vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = min(${LEAN ? '180.0' : '400.0'}, size * 0.01 * uScale / max(0.2, -mv.z)); vA *= smoothstep(0.8, 3.2, -mv.z); }`,
    fragmentShader: shapeFrag(additive),
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = additive ? 12 : 11;
  return {
    n: 0,
    max,
    pos: new Float32Array(max * 3),
    vel: new Float32Array(max * 3),
    col: new Float32Array(max * 3),
    life: new Float32Array(max),
    age: new Float32Array(max),
    size: new Float32Array(max),
    grow: new Float32Array(max),
    drag: new Float32Array(max),
    grav: new Float32Array(max),
    shape: new Float32Array(max),
    orb: new Float32Array(max * 4),
    geo,
    aPos,
    aCol,
    aSize,
    aAlpha,
    aShape,
    points,
    uT,
  };
}

/**
 * Beams: glowing line segments of real width, always facing the camera, rounded at the ends, a
 * white-hot core down the middle. Lightning bolts, light rays, petals of light, warp streaks. Each
 * end can move on its own velocity (a streak stretching out), and a beam can flicker.
 */
class Beams {
  readonly mesh: THREE.Mesh;
  private n = 0;
  private a: Float32Array;
  private b: Float32Array;
  private va: Float32Array;
  private vb: Float32Array;
  private col: Float32Array;
  private w: Float32Array;
  private life: Float32Array;
  private age: Float32Array;
  private drag: Float32Array;
  private flick: Float32Array;
  private aA: THREE.BufferAttribute;
  private aB: THREE.BufferAttribute;
  private aC: THREE.BufferAttribute;
  private aW: THREE.BufferAttribute;
  constructor(private max: number) {
    this.a = new Float32Array(max * 3);
    this.b = new Float32Array(max * 3);
    this.va = new Float32Array(max * 3);
    this.vb = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.w = new Float32Array(max);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.flick = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    const dyn = (n: number) => new THREE.BufferAttribute(new Float32Array(max * 4 * n), n).setUsage(THREE.DynamicDrawUsage);
    this.aA = dyn(3);
    this.aB = dyn(3);
    this.aC = dyn(3);
    this.aW = dyn(2);
    const corner = new Float32Array(max * 8);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) {
      corner.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8);
      const v = i * 4;
      idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6);
    }
    // (three.js wants a position attribute; the beam's start stands in for it)
    g.setAttribute('position', this.aA);
    g.setAttribute('pb', this.aB);
    g.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    g.setAttribute('col', this.aC);
    g.setAttribute('wa', this.aW);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec3 pb; attribute vec2 corner; attribute vec3 col; attribute vec2 wa;
        varying vec3 vC; varying vec2 vQ; varying float vL; varying float vA;
        void main(){
          vec4 A = modelViewMatrix * vec4(position, 1.0);
          vec4 B = modelViewMatrix * vec4(pb, 1.0);
          vec3 d = B.xyz - A.xyz; float L = length(d);
          vec3 dn = L > 1e-3 ? d / L : vec3(0.0, 1.0, 0.0);
          vec3 P = mix(A.xyz, B.xyz, corner.x);
          vec3 sd = cross(dn, normalize(-P)); float sl = length(sd);
          sd = sl > 1e-4 ? sd / sl : vec3(1.0, 0.0, 0.0);
          // (the width is in the effects' frame, cm: scaled like everything else into the view)
          float w = max(wa.x, 1e-3) * length(modelViewMatrix[0].xyz);
          P += sd * corner.y * w + dn * (corner.x * 2.0 - 1.0) * w;
          vL = L / w; vQ = vec2(corner.x * (vL + 2.0) - 1.0, corner.y); vC = col; vA = wa.y;
          gl_Position = projectionMatrix * vec4(P, 1.0);
        }`,
      fragmentShader: `varying vec3 vC; varying vec2 vQ; varying float vL; varying float vA;
        vec3 bbRich(vec3 c){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(l), c, 1.4)); float pk = max(c.r, max(c.g, c.b)); return pk > 1.7 ? c * (1.7 + (pk - 1.7) * 0.3) / pk : c; }
        void main(){
          float dx = max(0.0, max(-vQ.x, vQ.x - vL));
          float d2 = dx * dx + vQ.y * vQ.y; if (d2 > 1.0) discard;
          float glow = (1.0 - d2); glow *= glow;
          float core = exp(-d2 * 16.0);
          float peak = max(vC.r, max(vC.g, vC.b));
          vec3 c = bbRich(vC * glow * 0.85 + mix(vC, vec3(peak), 0.4) * core * 0.75);
          gl_FragColor = vec4(c * vA, glow * vA);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
  }
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: THREE.Color, w: number, life: number, o?: BeamOpts): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.a.set([ax, ay, az], i * 3);
    this.b.set([bx, by, bz], i * 3);
    this.va.set(o?.va ?? [0, 0, 0], i * 3);
    this.vb.set(o?.vb ?? o?.va ?? [0, 0, 0], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.w[i] = w * SIZE;
    this.life[i] = life;
    this.age[i] = -(o?.delay ?? 0);
    this.drag[i] = o?.drag ?? 0;
    this.flick[i] = o?.flick ?? 0;
  }
  update(dt: number): void {
    const A = this.aA.array as Float32Array;
    const B = this.aB.array as Float32Array;
    const C = this.aC.array as Float32Array;
    const W = this.aW.array as Float32Array;
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const age = this.age[i] + dt;
      if (age >= this.life[i]) continue;
      if (j !== i) {
        for (const arr of [this.a, this.b, this.va, this.vb, this.col]) arr.copyWithin(j * 3, i * 3, i * 3 + 3);
        this.w[j] = this.w[i];
        this.life[j] = this.life[i];
        this.drag[j] = this.drag[i];
        this.flick[j] = this.flick[i];
      }
      this.age[j] = age;
      const dr = Math.exp(-this.drag[j] * dt);
      for (let k = 0; k < 3; k++) {
        this.va[j * 3 + k] *= dr;
        this.vb[j * 3 + k] *= dr;
        this.a[j * 3 + k] += this.va[j * 3 + k] * dt;
        this.b[j * 3 + k] += this.vb[j * 3 + k] * dt;
      }
      const t = Math.max(0, age) / this.life[j];
      let al = age < 0 ? 0 : (1 - t) * (1 - t) * Math.min(1, age * 40 + 0.3);
      if (this.flick[j] && Math.random() < this.flick[j]) al *= 0.2;
      for (let v = 0; v < 4; v++) {
        const q = (j * 4 + v) * 3;
        for (let k = 0; k < 3; k++) {
          A[q + k] = this.a[j * 3 + k];
          B[q + k] = this.b[j * 3 + k];
          C[q + k] = this.col[j * 3 + k];
        }
        W[(j * 4 + v) * 2] = this.w[j];
        W[(j * 4 + v) * 2 + 1] = al;
      }
      j++;
    }
    this.n = j;
    this.mesh.geometry.setDrawRange(0, j * 6);
    this.mesh.visible = j > 0;
    for (const [at, size] of [[this.aA, 3], [this.aB, 3], [this.aC, 3], [this.aW, 2]] as const) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, j * 4 * size);
      at.needsUpdate = true;
    }
  }
}

/** what a rocket does when it bursts: a peony (a ball of streaks), a chrysanthemum (sparks that
 * trail), a ring, a crossette (four smaller rockets), a willow (gold drooping slowly), a meteor
 * (straight down, cratering the floor) */
type RocketKind = 'peony' | 'chrys' | 'ring' | 'crossette' | 'willow' | 'meteor';
interface Rocket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  col: THREE.Color;
  pop: THREE.Color;
  kind?: RocketKind;
  K?: number;
}

/** a colour made richer for the screen: more saturated, its brightest kept under where the bloom
 * turns everything white (the effects' shaders do the same per pixel) */
function rich(c: THREE.Color): THREE.Color {
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  const o = new THREE.Color(Math.max(0, l + (c.r - l) * 1.4), Math.max(0, l + (c.g - l) * 1.4), Math.max(0, l + (c.b - l) * 1.4));
  const pk = Math.max(o.r, o.g, o.b);
  return pk > 1.7 ? o.multiplyScalar((1.7 + (pk - 1.7) * 0.3) / pk) : o;
}

/** what an explosion style is handed */
interface Ex {
  x: number;
  y: number;
  z: number;
  K: number;
  sy: number;
  tc: THREE.Color;
  out: (d: [number, number, number]) => [number, number, number];
  n: (v: number) => number;
  /** the floor under it (for rings) */
  fz: number;
}

export interface BeamOpts {
  /** the start's (and, unless vb is given, the end's) velocity, cm/s */
  va?: [number, number, number];
  vb?: [number, number, number];
  drag?: number;
  /** chance per frame it blinks out (lightning) */
  flick?: number;
  /** seconds before it appears */
  delay?: number;
}

/** fast sparks drawn as clean streaks of light: a line from each spark back along its velocity */
class Streaks {
  readonly lines: THREE.LineSegments;
  private n = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private life: Float32Array;
  private age: Float32Array;
  private drag: Float32Array;
  private grav: Float32Array;
  private len: Float32Array;
  private aPos: THREE.BufferAttribute;
  private aCol: THREE.BufferAttribute;
  constructor(private max: number) {
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.len = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('color', this.aCol);
    g.setDrawRange(0, 0);
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 12;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, life: number, len = 0.045, drag = 1.8, grav = 400): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([c.r, c.g, c.b], i * 3);
    this.life[i] = life;
    this.age[i] = 0;
    this.drag[i] = drag;
    this.grav[i] = grav;
    this.len[i] = len;
  }
  update(dt: number): void {
    const P = this.aPos.array as Float32Array;
    const C = this.aCol.array as Float32Array;
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const age = this.age[i] + dt;
      if (age >= this.life[i]) continue;
      if (j !== i) {
        this.pos.copyWithin(j * 3, i * 3, i * 3 + 3);
        this.vel.copyWithin(j * 3, i * 3, i * 3 + 3);
        this.col.copyWithin(j * 3, i * 3, i * 3 + 3);
        this.life[j] = this.life[i];
        this.drag[j] = this.drag[i];
        this.grav[j] = this.grav[i];
        this.len[j] = this.len[i];
      }
      this.age[j] = age;
      const dr = Math.exp(-this.drag[j] * dt);
      const v = this.vel;
      v[j * 3] *= dr;
      v[j * 3 + 1] *= dr;
      v[j * 3 + 2] = v[j * 3 + 2] * dr - this.grav[j] * dt;
      for (let k = 0; k < 3; k++) this.pos[j * 3 + k] += v[j * 3 + k] * dt;
      const t = age / this.life[j];
      const a = (1 - t) * (1 - t);
      const L = this.len[j];
      for (let k = 0; k < 3; k++) {
        P[j * 6 + k] = this.pos[j * 3 + k];
        P[j * 6 + 3 + k] = this.pos[j * 3 + k] - v[j * 3 + k] * L;
        C[j * 6 + k] = this.col[j * 3 + k] * a;
        C[j * 6 + 3 + k] = 0;
      }
      j++;
    }
    this.n = j;
    this.lines.geometry.setDrawRange(0, j * 2);
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
  }
}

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
  size: number;
  grow?: number;
  drag?: number;
  grav?: number;
  /** the sprite's shape (SH); a fraction on it fixes its phase, otherwise it gets a random one */
  sh?: number;
  /** a swirl round (ox, oy) at ow rad/s, spiralling out at or cm/s (in toward it if negative) */
  ox?: number;
  oy?: number;
  ow?: number;
  or?: number;
}

/** a random unit vector */
function rnd3(): [number, number, number] {
  const u = Math.random() * 2 - 1;
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(1 - u * u);
  return [r * Math.cos(a), r * Math.sin(a), u];
}

export class FX {
  readonly group = new THREE.Group();
  private glow = pool(12000, true);
  private soft = pool(2500, false);
  private waves: { mesh: THREE.Mesh; age: number; life: number; max: number }[] = [];
  private waveGeo = new THREE.SphereGeometry(1, 48, 24);
  private rings: { mesh: THREE.Mesh; age: number; life: number; max: number }[] = [];
  private ringGeo = new THREE.RingGeometry(0.86, 1, 96, 1);
  /** firework streamers: points that trail sparks, then burst */
  private rockets: Rocket[] = [];
  private streaks = new Streaks(3000);
  private beams = new Beams(LEAN ? 1400 : 3200);
  /** the colour the current blast's white light leans toward (its team's, the hitter's) */
  private tint: THREE.Color | null = null;
  /** a shell's or a ring's colour: richer, and a near-white one leaning toward the blast's colour */
  private shade(c: THREE.Color): THREE.Color {
    let o = c;
    const l = (c.r + c.g + c.b) / 3;
    const sat = l > 0 ? (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / l : 0;
    if (this.tint && sat < 0.25) o = c.clone().lerp(this.tint.clone().multiplyScalar(Math.max(1, l)), 0.4);
    return rich(o);
  }
  private clock = 0;
  /** columns of light and screen-wide flare streaks */
  private pillars: { mesh: THREE.Mesh; age: number; life: number; w: number; h: number }[] = [];
  private pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  private flares: { sp: THREE.Sprite; age: number; life: number; w: number }[] = [];
  private flareTex: THREE.CanvasTexture | null = null;

  constructor() {
    this.group.add(this.soft.points, this.glow.points, this.streaks.lines, this.beams.mesh);
  }

  /** a clean streak of light (sparks thrown fast) */
  streak(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, life: number, len?: number, drag?: number, grav?: number): void {
    this.streaks.add(x, y, z, vx, vy, vz, rich(c), life, len, drag, grav);
  }

  setViewport(h: number, fovDeg: number): void {
    const s = h / (2 * Math.tan((fovDeg * Math.PI) / 360));
    for (const p of [this.glow, this.soft]) (p.points.material as THREE.ShaderMaterial).uniforms.uScale.value = s;
  }

  private add(p: Pool, e: Emit): void {
    if (p.n >= p.max || (KEEP < 1 && Math.random() > KEEP)) return;
    const i = p.n++;
    p.pos[i * 3] = e.x;
    p.pos[i * 3 + 1] = e.y;
    p.pos[i * 3 + 2] = e.z;
    p.vel[i * 3] = e.vx ?? 0;
    p.vel[i * 3 + 1] = e.vy ?? 0;
    p.vel[i * 3 + 2] = e.vz ?? 0;
    p.col[i * 3] = e.r;
    p.col[i * 3 + 1] = e.g;
    p.col[i * 3 + 2] = e.b;
    p.life[i] = e.life;
    p.age[i] = 0;
    p.size[i] = e.size * SIZE;
    p.grow[i] = (e.grow ?? 0) * SIZE;
    p.drag[i] = e.drag ?? 0;
    p.grav[i] = e.grav ?? 0;
    const sh = e.sh ?? 0;
    p.shape[i] = sh % 1 ? sh : sh + Math.random() * 0.999;
    p.orb[i * 4] = e.ox ?? 0;
    p.orb[i * 4 + 1] = e.oy ?? 0;
    p.orb[i * 4 + 2] = e.ow ?? 0;
    p.orb[i * 4 + 3] = e.or ?? 0;
  }

  /** a glowing segment of light (see Beams) */
  beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: THREE.Color, w: number, life: number, o?: BeamOpts): void {
    this.beams.add(ax, ay, az, bx, by, bz, c, w, life, o);
  }

  /**
   * A lightning bolt from a to b: the line broken up by midpoint displacement into a jagged path
   * (`jag`: how far it strays, as a share of its length), forks splitting off it that branch again,
   * every segment flickering. Thick and white at the trunk, thinner and coloured in the forks.
   */
  bolt(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: THREE.Color, w: number, life: number, jag = 0.22, forks = 3, depth = 0, delay = 0): void {
    const pts: number[][] = [[ax, ay, az], [bx, by, bz]];
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    let off = len * jag;
    const levels = depth ? 3 : LEAN ? 4 : 5;
    for (let l = 0; l < levels; l++) {
      for (let k = pts.length - 1; k > 0; k--) {
        const p0 = pts[k - 1];
        const p1 = pts[k];
        pts.splice(k, 0, [(p0[0] + p1[0]) / 2 + (Math.random() - 0.5) * off, (p0[1] + p1[1]) / 2 + (Math.random() - 0.5) * off, (p0[2] + p1[2]) / 2 + (Math.random() - 0.5) * off]);
      }
      off *= 0.55;
    }
    const white = new THREE.Color(c.r * 0.4 + 1.6, c.g * 0.4 + 1.6, c.b * 0.4 + 1.6);
    for (let k = 1; k < pts.length; k++) {
      const p0 = pts[k - 1];
      const p1 = pts[k];
      const u = k / pts.length;
      this.beams.add(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], depth ? c : white, w * (1 - u * 0.4), life, { flick: 0.25, delay });
      if (!depth) this.beams.add(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], c, w * 3.2 * (1 - u * 0.4), life * 0.8, { flick: 0.25, delay });
    }
    if (depth < 2)
      for (let f = 0; f < forks; f++) {
        const k = 1 + Math.floor(Math.random() * (pts.length - 2));
        const p0 = pts[k];
        const fl = len * (0.2 + Math.random() * 0.3) * (depth ? 0.6 : 1);
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const r = [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6];
        const dl = len || 1;
        this.bolt(p0[0], p0[1], p0[2], p0[0] + (dx / dl + r[0]) * fl, p0[1] + (dy / dl + r[1]) * fl, p0[2] + (dz / dl + r[2]) * fl, c, w * 0.5, life * 0.8, jag * 1.1, depth ? 0 : 2, depth + 1, delay);
      }
  }

  spark(e: Emit): void {
    this.add(this.glow, e);
  }
  smoke(e: Emit): void {
    this.add(this.soft, e);
  }

  /** a burst of glowing sparks */
  burst(x: number, y: number, z: number, n: number, speed: number, col: THREE.Color, size: number, life: number, grav = 650): void {
    for (let k = 0; k < n; k++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const v = speed * (0.3 + Math.random() * 0.7);
      // (the fast ones as clean streaks, the rest soft glows; fewer of each)
      if (k % 2) continue;
      if (k % 4 === 0) this.streak(x, y, z, Math.cos(a) * s * v * 1.2, Math.sin(a) * s * v * 1.2, u * v * 1.2, col, life * (0.5 + Math.random() * 0.5), 0.045, 1.5, grav);
      else this.spark({ x, y, z, vx: Math.cos(a) * s * v, vy: Math.sin(a) * s * v, vz: u * v, r: col.r, g: col.g, b: col.b, life: life * (0.5 + Math.random() * 0.5), size: size * (0.8 + Math.random() * 1.2), drag: 1.5, grav });
    }
  }

  /** the goal explosion: a white-hot flash into a team fireball, firework streamers that burst
   * again where they die, a shock ring racing over the floor and a spherical wave, embers raining
   * down and a column of team-tinted smoke */
  goal(x: number, y: number, z0: number, team: number, style = 0): void {
    // (from the goal mouth, thrown out toward the field: the back of the net would hide half of it)
    const sy = Math.sign(y) || 1;
    y = sy * Math.min(Math.abs(y), 4950);
    const z = Math.max(120, Math.min(z0, 520));
    // (a goal's explosion fills the end of the stadium: everything a third bigger than the garage's at 1)
    this.explode(x, y, z, team, style, 1.35, sy);
    this.celebrate(team, sy);
  }

  /** what the stadium does for a goal whatever the explosion: flame jets roaring up off the goal's
   * housing, and fireworks going up from behind the stands in the scoring team's colour */
  private celebrate(team: number, sy: number): void {
    const tc = new THREE.Color(team === 0 ? 0x2f7bff : 0xff6a10);
    const gy = sy * 5300;
    for (const gx of [-1250, 1250]) {
      for (let f = 0; f < 22; f++) {
        this.later.push({
          t: 0.05 + f * 0.06,
          fn: () => {
            for (let k = 0; k < 9; k++) {
              const hot = Math.random() < 0.4;
              this.spark({ x: gx + (Math.random() - 0.5) * 60, y: gy + (Math.random() - 0.5) * 60, z: 820, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, vz: 2600 + Math.random() * 1400, r: hot ? 3 : 2.8, g: hot ? 2.2 : 0.9, b: hot ? 1.0 : 0.15, life: 0.6 + Math.random() * 0.4, size: 200 + Math.random() * 140, grow: 220, drag: 1.8, grav: -200 });
            }
            this.smoke({ x: gx, y: gy, z: 1400, vx: (Math.random() - 0.5) * 100, vy: (Math.random() - 0.5) * 100, vz: 500, r: 0.14, g: 0.12, b: 0.12, life: 1.6, size: 180, grow: 260, drag: 1.2, grav: -40 });
          },
        });
      }
    }
    // confetti raining down over the scoring end: the team's colour, gold and white, fluttering
    const cc = [tc, new THREE.Color(0xffd34a), new THREE.Color(0xffffff), tc.clone().lerp(new THREE.Color(1, 1, 1), 0.28)];
    for (let k = 0; k < 520; k++) {
      this.later.push({
        t: Math.random() * 1.6,
        fn: () => {
          const c = cc[k % cc.length];
          this.smoke({ x: (Math.random() - 0.5) * 7000, y: gy * (0.35 + Math.random() * 0.6), z: 2000 + Math.random() * 1400, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, vz: -60 - Math.random() * 80, r: c.r, g: c.g, b: c.b, life: 4 + Math.random() * 2.5, size: 44 + Math.random() * 26, drag: 0.8, grav: 35 });
        },
      });
    }
    const pale = tc.clone().lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(3);
    const hot = new THREE.Color(3, 2.9, 2.6);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + Math.random() * 0.3;
      const bx = Math.cos(a) * 6800;
      const by = Math.sin(a) * 8200;
      this.later.push({
        t: 0.4 + Math.random() * 2.2,
        fn: () => this.rockets.push({ x: bx, y: by, z: 1900, vx: -bx * 0.32 + (Math.random() - 0.5) * 400, vy: -by * 0.3 + (Math.random() - 0.5) * 400, vz: 1800 + Math.random() * 700, age: 0, life: 0.9 + Math.random() * 0.35, col: hot.clone(), pop: k % 3 === 0 ? pale.clone() : tc.clone().multiplyScalar(3.2) }),
      });
    }
  }

  /** a column of light standing on the floor */
  private pillar(x: number, y: number, w: number, h: number, life: number, c: THREE.Color): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uK: { value: 1 }, uC: { value: this.shade(c) } },
      vertexShader: `varying float vH; varying vec3 vN; varying vec3 vV; void main(){ vH = position.z; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uK; uniform vec3 uC; varying float vH; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float a = f * pow(1.0 - vH, 1.5) * uK; gl_FragColor = vec4(uC * a, a); }`,
    });
    const m = new THREE.Mesh(this.pillarGeo, mat);
    m.position.set(x, y, 0);
    m.renderOrder = 13;
    m.frustumCulled = false;
    this.group.add(m);
    this.pillars.push({ mesh: m, age: 0, life, w, h });
  }

  /** a wide horizontal lens streak across the burst */
  private flare(x: number, y: number, z: number, w: number, life: number, c: THREE.Color): void {
    if (!this.flareTex) {
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 32;
      const g = cv.getContext('2d')!;
      const lg = g.createLinearGradient(0, 0, 256, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,1)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      for (let r = 0; r < 32; r++) {
        g.globalAlpha = Math.exp(-((r - 15.5) ** 2) / 18);
        g.fillRect(0, r, 256, 1);
      }
      this.flareTex = new THREE.CanvasTexture(cv);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flareTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    sp.position.set(x, y, z);
    sp.renderOrder = 14;
    this.group.add(sp);
    this.flares.push({ sp, age: 0, life, w });
  }

  /** an explosion in the open (the garage's preview): `k` scales it, nothing is thrown away from a goal */
  preview(x: number, y: number, z: number, team: number, style: number, k: number): void {
    this.explode(x, y, z, team, style, k, 0);
  }

  /** things an explosion does a moment later (a black hole's burst, a shockwave's second ring) */
  private later: { t: number; fn: () => void }[] = [];

  private explode(x: number, y: number, z: number, team: number, style: number, K: number, sy: number): void {
    // (sy: which end's goal; directions pointing into the back of the net are turned out toward
    // the field, where they're seen)
    const out = (d: [number, number, number]) => {
      if (sy && d[1] * sy > 0) d[1] = -d[1] * 0.75;
      return d;
    };
    const tc = new THREE.Color(team === 0 ? 0x2f7bff : 0xff6a10);
    this.tint = tc;
    const E: Ex = { x, y, z, K, sy, tc, out, n: (v: number) => Math.round(v * Math.max(0.35, K)), fz: Math.max(4, z - 300) };
    // every explosion opens on a lens streak in the team's colour
    this.flare(x, y, z, 8000 * K, 0.6, tc.clone().lerp(new THREE.Color(1, 1, 1), 0.2).multiplyScalar(2));
    const styles = [this.supernova, this.shockwave, this.fireworks, this.vortex, this.confetti, this.blackHole, this.thunder, this.meteors, this.frostNova, this.dragon, this.galaxy, this.bloom, this.pixelBurst, this.hyperdrive, this.tidal, this.jackpot];
    (styles[style] ?? this.supernova).call(this, E);
  }

  /** later(t, fn): run fn t seconds from now */
  private at(t: number, fn: () => void): void {
    this.later.push({ t, fn });
  }

  /** SUPERNOVA: light falls in to a point, a beat, then the star blows apart: a white-hot flash,
   * a shock shell and a ring over the floor, rays of light stretching out, ejecta cooling to the
   * team's colour and glitter hanging in the air after */
  private supernova(E: Ex): void {
    const { x, y, z, K, tc, out, n } = E;
    const c = tc.clone().multiplyScalar(3);
    const pale = tc.clone().lerp(new THREE.Color(1, 1, 1), 0.28).multiplyScalar(3);
    const hot = new THREE.Color(3.2, 3.0, 2.7).lerp(E.tc.clone().multiplyScalar(3), 0.45);
    const T = 0.32;
    for (let k = 0; k < n(260); k++) {
      const d = rnd3();
      const r = (500 + Math.random() * 700) * K;
      const life = T * (0.8 + Math.random() * 0.2);
      this.spark({ x: x + d[0] * r, y: y + d[1] * r, z: Math.max(20, z + d[2] * r), vx: (-d[0] * r) / life, vy: (-d[1] * r) / life, vz: (-d[2] * r) / life, r: pale.r, g: pale.g, b: pale.b, life, size: 16 * K * 2.2 + 6, sh: SH.ORB });
    }
    this.wave(x, y, z, 420 * K, T, pale, 1.2);
    this.at(T, () => {
      this.wave(x, y, z, 900 * K, 0.3, hot, 3);
      this.wave(x, y, z, 2600 * K, 0.9, c, 0);
      this.wave(x, y, z, 3800 * K, 1.3, pale, 0);
      this.ring(x, y, E.fz, 4400 * K, 1.3, c);
      this.ring(x, y, E.fz, 2600 * K, 0.8, hot);
      for (let k = 0; k < n(90); k++) {
        const d = out(rnd3());
        const v = (2600 + Math.random() * 2400) * K;
        const col = Math.random() < 0.4 ? hot : pale;
        this.beam(x, y, z, x + d[0] * 40, y + d[1] * 40, z + d[2] * 40, col, (8 + Math.random() * 8) * K * 1.8, 0.55 + Math.random() * 0.3, { va: [d[0] * v * 0.35, d[1] * v * 0.35, d[2] * v * 0.35], vb: [d[0] * v, d[1] * v, d[2] * v], drag: 1.6 });
      }
      for (let k = 0; k < n(380); k++) {
        const d = out(rnd3());
        const v = (2400 + Math.random() * 4200) * K;
        this.streak(x, y, z, d[0] * v, d[1] * v, d[2] * v * 0.85 + 300, Math.random() < 0.4 ? hot : Math.random() < 0.5 ? pale : c, 0.7 + Math.random() * 0.7, 0.07, 1.9, 500);
      }
      for (let k = 0; k < n(220); k++) {
        const d = out(rnd3());
        const v = (800 + Math.random() * 2400) * K;
        const col = Math.random() < 0.25 ? hot : Math.random() < 0.5 ? pale : c;
        this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, r: col.r, g: col.g, b: col.b, life: 1.1 + Math.random() * 0.7, size: (30 + Math.random() * 40) * K * 2.2, drag: 1.9, grav: 160, sh: SH.ORB });
      }
      for (let k = 0; k < n(140); k++) {
        const d = out(rnd3());
        const v = (300 + Math.random() * 1500) * K;
        this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v + 200, r: pale.r, g: pale.g, b: pale.b, life: 2 + Math.random() * 1.4, size: (20 + Math.random() * 14) * K * 2.2, drag: 2.6, grav: 60, sh: SH.STAR });
      }
      const sm = new THREE.Color(0.15, 0.16, 0.2).lerp(tc, 0.2);
      for (let k = 0; k < n(14); k++) {
        const a = Math.random() * Math.PI * 2;
        const v = (600 + Math.random() * 900) * K;
        this.smoke({ x, y, z: Math.max(40, z * 0.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 200 + Math.random() * 300, r: sm.r, g: sm.g, b: sm.b, life: 1.8 + Math.random(), size: 220 * K, grow: 260 * K, drag: 1.9, grav: -50 });
      }
    });
  }

  /** SHOCKWAVE: ring after ring of force racing over the floor, arcs of energy crawling out with
   * them, the turf's debris kicked up and a column of light */
  private shockwave(E: Ex): void {
    const { x, y, z, K, tc, out, n, fz } = E;
    const ice = new THREE.Color(0.9, 2.2, 3.2);
    const c = tc.clone().lerp(ice, 0.45).multiplyScalar(2.6);
    const hot = new THREE.Color(3, 3, 3.2).lerp(E.tc.clone().multiplyScalar(3), 0.45);
    this.wave(x, y, z, 800 * K, 0.3, hot, 2.4);
    this.pillar(x, y, 180 * K, 6000 * K, 0.9, ice.clone());
    for (let k = 0; k < 6; k++)
      this.at(k * 0.14, () => {
        this.ring(x, y, fz, (2000 + k * 900) * K, 0.8 + k * 0.12, k % 2 ? ice.clone() : c.clone());
        this.wave(x, y, z, (800 + k * 450) * K, 0.45 + k * 0.06, k % 2 ? c.clone() : ice.clone(), 0);
        for (let q = 0; q < n(50); q++) {
          const a = Math.random() * Math.PI * 2;
          const r = (500 + k * 380) * K;
          this.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: fz + 10, vx: Math.cos(a) * 900 * K, vy: Math.sin(a) * 900 * K, vz: (600 + Math.random() * 900) * K, r: 2.2, g: 2.6, b: 3, life: 0.6 + Math.random() * 0.4, size: (10 + Math.random() * 8) * K * 2.2, drag: 2, grav: 900, sh: SH.SHARD });
        }
      });
    for (let a = 0; a < 14; a++) {
      const t = (a / 14) * Math.PI * 2 + Math.random() * 0.3;
      const L = (1600 + Math.random() * 1400) * K;
      this.bolt(x, y, fz + 8, x + Math.cos(t) * L, y + Math.sin(t) * L, fz + 8, ice, 6 * K, 0.35, 0.18, 2, 0, Math.random() * 0.4);
    }
    for (let k = 0; k < n(300); k++) {
      const d = out(rnd3());
      const v = (2000 + Math.random() * 3000) * K;
      this.streak(x, y, z, d[0] * v, d[1] * v, Math.abs(d[2]) * v * 0.6, Math.random() < 0.5 ? hot : c, 0.5 + Math.random() * 0.5, 0.05, 2, 400);
    }
  }

  /** FIREWORKS: a barrage of shells: peonies, chrysanthemums trailing sparks, rings, crossettes
   * splitting into four, willows drooping in gold, each bursting in its own colour */
  private fireworks(E: Ex): void {
    const { x, y, z, K, tc, out, n } = E;
    const hot = new THREE.Color(3.2, 3, 2.7).lerp(E.tc.clone().multiplyScalar(3), 0.45);
    this.wave(x, y, z, 900 * K, 0.35, hot, 2);
    for (let k = 0; k < n(160); k++) {
      const d = out(rnd3());
      const v = (800 + Math.random() * 1600) * K;
      this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, r: tc.r * 3, g: tc.g * 3, b: tc.b * 3, life: 0.6 + Math.random() * 0.4, size: 16 * K * 2.2 + 4, drag: 2, grav: 300, sh: SH.STAR });
    }
    const kinds: RocketKind[] = ['peony', 'chrys', 'ring', 'crossette', 'willow', 'peony', 'chrys', 'ring'];
    const N = n(22);
    for (let k = 0; k < N; k++) {
      const d = out(rnd3());
      d[2] = Math.abs(d[2]) * 1.1 + 0.55;
      const v = (2200 + Math.random() * 1800) * K;
      const hue = new THREE.Color().setHSL(Math.random(), 1, 0.55).multiplyScalar(3.1);
      const kind = kinds[k % kinds.length];
      this.at(Math.random() * 1.3, () => this.rockets.push({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, age: 0, life: 0.55 + Math.random() * 0.4, col: hot.clone(), pop: kind === 'willow' ? new THREE.Color(3.2, 2.3, 0.8) : hue, kind, K }));
    }
  }

  /** VORTEX: a twister of light climbing to the roof, everything in it swirling round, lightning
   * crackling down its sides and rings at its foot */
  private vortex(E: Ex): void {
    const { x, y, z, K, tc, n, fz } = E;
    const vio = new THREE.Color(1.6, 0.8, 3.2);
    const c = tc.clone().multiplyScalar(3);
    const hot = new THREE.Color(3, 3, 3.2).lerp(E.tc.clone().multiplyScalar(3), 0.45);
    for (let k = 0; k < n(1300); k++) {
      const t = Math.random();
      const arm = k % 3;
      const a = t * Math.PI * 8 + (arm * Math.PI * 2) / 3 + Math.random() * 0.4;
      const r = (100 + t * 800) * K;
      const col = Math.random() < 0.15 ? hot : arm === 0 ? vio : c;
      this.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: fz + t * 600 * K, vz: (700 + t * 1400) * K, r: col.r, g: col.g, b: col.b, life: 1.4 + Math.random() * 1.0, size: (14 + Math.random() * 18) * K * 2.2 + 4, drag: 0.4, grav: 0, ox: x, oy: y, ow: 7 - t * 3, or: 120 * K, sh: Math.random() < 0.6 ? SH.ORB : SH.GLOW });
    }
    for (let b = 0; b < 6; b++) {
      const a = Math.random() * Math.PI * 2;
      const r = 400 * K;
      this.bolt(x + Math.cos(a) * r * 2, y + Math.sin(a) * r * 2, fz + 2000 * K, x + Math.cos(a + 1) * r, y + Math.sin(a + 1) * r, fz, vio, 5 * K, 0.3, 0.25, 2, 0, 0.2 + b * 0.25);
    }
    this.wave(x, y, z, 900 * K, 0.4, hot, 2);
    this.ring(x, y, fz, 3000 * K, 1.4, vio);
    this.ring(x, y, fz, 2000 * K, 1.0, c);
    this.at(0.5, () => this.ring(x, y, fz, 3600 * K, 1.4, c.clone()));
  }

  /** CONFETTI: three cannons going off one after another, paper in every colour tumbling down,
   * curling streamers and a sparkle of glitter */
  private confetti(E: Ex): void {
    const { x, y, z, K, out, n } = E;
    const cols = [0xff4060, 0x40d0ff, 0xffe040, 0x60ff80, 0xb070ff, 0xffffff, 0xff8a30].map((h) => new THREE.Color(h));
    this.wave(x, y, z, 900 * K, 0.35, new THREE.Color(3, 3, 3), 2.2);
    for (let b = 0; b < 3; b++)
      this.at(b * 0.22, () => {
        const base = out(rnd3());
        base[2] = Math.abs(base[2]) * 0.6 + 0.7;
        for (let k = 0; k < n(380); k++) {
          const r = rnd3();
          const d = [base[0] + r[0] * 0.55, base[1] + r[1] * 0.55, base[2] + r[2] * 0.4];
          const v = (1400 + Math.random() * 2600) * K;
          const c = cols[k % cols.length];
          this.smoke({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, r: c.r, g: c.g, b: c.b, life: 3.2 + Math.random() * 2.2, size: (26 + Math.random() * 14) * K * 2.2 + 6, drag: 2.3, grav: 110, sh: SH.CONFETTI });
        }
        this.wave(x, y, z, 500 * K, 0.25, new THREE.Color(3, 3, 3), 2);
      });
    // streamers: chains of light that curl as they fall
    for (let s = 0; s < n(12); s++) {
      const d = out(rnd3());
      d[2] = Math.abs(d[2]) + 0.6;
      const c = cols[s % cols.length].clone().multiplyScalar(2.2);
      const v = (1600 + Math.random() * 1200) * K;
      let px = x, py = y, pz = z;
      for (let q = 0; q < 12; q++) {
        const ph = q * 0.7 + s;
        const nx = px + d[0] * 70 * K + Math.cos(ph) * 40 * K;
        const ny = py + d[1] * 70 * K + Math.sin(ph) * 40 * K;
        const nz = pz + d[2] * 70 * K;
        const f = 1 - q / 14;
        this.beam(px, py, pz, nx, ny, nz, c, 5 * K + 1, 2.6, { va: [d[0] * v * f, d[1] * v * f, d[2] * v * f], drag: 1.6 });
        px = nx; py = ny; pz = nz;
      }
    }
    for (let k = 0; k < n(160); k++) {
      const d = out(rnd3());
      const v = (500 + Math.random() * 1600) * K;
      this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: Math.abs(d[2]) * v + 400, r: 3, g: 2.8, b: 2.4, life: 1.8 + Math.random(), size: 14 * K * 2.2 + 4, drag: 2, grav: 120, sh: SH.STAR });
    }
  }

  /** BLACK HOLE: an accretion disc whirling in round a dark heart, a beat of nothing, then two
   * blinding jets out of the poles and everything thrown back out */
  private blackHole(E: Ex): void {
    const { x, y, z, K, tc, out, n, fz } = E;
    const T = 1.0;
    for (let k = 0; k < n(1500); k++) {
      const r = (260 + Math.pow(Math.random(), 0.7) * 1400) * K;
      const a = Math.random() * Math.PI * 2;
      const u = (r / K - 260) / 1400;
      const col = new THREE.Color().setRGB(3.2, 2.6 - u * 1.8, 1.6 - u * 0.6).lerp(new THREE.Color(1.4, 0.5, 3), u * 0.8);
      this.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: z + (Math.random() - 0.5) * 50 * K, r: col.r, g: col.g, b: col.b, life: T * (0.6 + Math.random() * 0.4), size: (8 + Math.random() * 14) * K * 2.2 + 3, ox: x, oy: y, ow: 9 - u * 6, or: -r / T * 0.7, sh: SH.ORB });
    }
    // the dark heart (drawn in the soft pool: a crisp black ball over the light)
    this.smoke({ x, y, z, r: 0, g: 0, b: 0, life: T + 0.1, size: 600 * K, sh: SH.ORB + 0.5 });
    this.ring(x, y, z, 700 * K, T, new THREE.Color(3, 2.2, 1.2));
    this.at(T, () => {
      const hot = new THREE.Color(3.2, 3.1, 3).lerp(E.tc.clone().multiplyScalar(3), 0.45);
      const vio = new THREE.Color(1.6, 0.7, 3.2);
      for (let k = 0; k < 2; k++) {
        const sz = k ? 1 : -1;
        for (let q = 0; q < 6; q++) this.beam(x, y, z, x, y, z + sz * 10, q % 2 ? vio : hot, (40 - q * 5) * K, 0.9, { vb: [0, 0, sz * (5000 + q * 600) * K], drag: 1.2 });
      }
      this.wave(x, y, z, 1100 * K, 0.35, hot, 3);
      this.wave(x, y, z, 3200 * K, 1.1, vio, 0);
      this.ring(x, y, fz, 4400 * K, 1.3, tc.clone().multiplyScalar(3));
      for (let k = 0; k < n(600); k++) {
        const d = out(rnd3());
        const v = (1500 + Math.random() * 4000) * K;
        const col = Math.random() < 0.3 ? hot : Math.random() < 0.5 ? vio : tc.clone().multiplyScalar(3);
        if (k % 2) this.streak(x, y, z, d[0] * v, d[1] * v, d[2] * v, col, 0.6 + Math.random() * 0.5, 0.06, 2, 200);
        else this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, r: col.r, g: col.g, b: col.b, life: 0.7 + Math.random() * 0.8, size: (16 + Math.random() * 26) * K * 2.2, drag: 2.2, grav: 100, sh: SH.ORB });
      }
    });
  }

  /** THUNDERSTORM: a dark cloud gathers over the goal, bolt after bolt strikes it, each strike a
   * flash and a burst of sparks, arcs crawling over the floor, rain lashing down */
  private thunder(E: Ex): void {
    const { x, y, z, K, tc, n, fz } = E;
    const cz = z + 1500 * K;
    const blue = new THREE.Color(0.8, 1.6, 3.2);
    for (let k = 0; k < n(30); k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 900 * K;
      this.smoke({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.6, z: cz + (Math.random() - 0.5) * 200 * K, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, r: 0.12, g: 0.13, b: 0.18, life: 2.6 + Math.random() * 0.8, size: (360 + Math.random() * 200) * K, grow: 40, drag: 1 });
    }
    const strikes = [0.05, 0.25, 0.5, 0.7, 1.0, 1.3];
    strikes.forEach((t, s) => {
      const a = Math.random() * Math.PI * 2;
      const r = s === 0 ? 0 : (200 + Math.random() * 900) * K;
      const tx = x + Math.cos(a) * r;
      const ty = y + Math.sin(a) * r * 0.7;
      this.at(t, () => {
        this.bolt(x + (Math.random() - 0.5) * 600 * K, y + (Math.random() - 0.5) * 300 * K, cz, tx, ty, fz, s % 2 ? blue : tc.clone().lerp(blue, 0.5).multiplyScalar(2), (12 - s) * K + 2, 0.3, 0.2, 3);
        this.wave(tx, ty, fz + 40, 700 * K, 0.25, new THREE.Color(3, 3.1, 3.3), 2.6);
        this.ring(tx, ty, fz, 1600 * K, 0.6, blue.clone());
        for (let q = 0; q < n(70); q++) {
          const d = rnd3();
          const v = (900 + Math.random() * 1800) * K;
          this.streak(tx, ty, fz + 20, d[0] * v, d[1] * v, Math.abs(d[2]) * v, new THREE.Color(2.6, 2.8, 3.2), 0.3 + Math.random() * 0.3, 0.05, 2, 800);
        }
        for (let q = 0; q < 2; q++) {
          const b = Math.random() * Math.PI * 2;
          const L = (500 + Math.random() * 700) * K;
          this.bolt(tx, ty, fz + 6, tx + Math.cos(b) * L, ty + Math.sin(b) * L, fz + 6, blue, 4 * K + 1, 0.25, 0.25, 1);
        }
      });
    });
    for (let k = 0; k < n(260); k++) {
      this.at(Math.random() * 1.6, () => {
        const rx = x + (Math.random() - 0.5) * 2200 * K;
        const ry = y + (Math.random() - 0.5) * 1400 * K;
        this.streak(rx, ry, cz - 100, 0, 0, -3200, new THREE.Color(0.9, 1.1, 1.5), 0.5, 0.04, 0, 0);
      });
    }
  }

  /** METEOR SHOWER: fireballs streak down out of the sky and crater the floor round the goal:
   * each impact a flash, a ring, rock thrown up and smoke */
  private meteors(E: Ex): void {
    const { x, y, z, K, sy, n, fz } = E;
    const N = n(12);
    for (let k = 0; k < N; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = (k === 0 ? 0 : 300 + Math.random() * 1500) * K;
      const ex = x + Math.cos(a) * r;
      const ey = y + Math.sin(a) * r * 0.7 - (sy || 0) * 300 * K;
      const sx = ex + (Math.random() - 0.5) * 2400 * K;
      const syy = ey - (sy || 1) * (800 + Math.random() * 800) * K;
      const sz = z + (1800 + Math.random() * 800) * K;
      const T = 0.45 + Math.random() * 0.2;
      this.at(k === 0 ? 0 : Math.random() * 1.5, () => this.rockets.push({ x: sx, y: syy, z: sz, vx: (ex - sx) / T, vy: (ey - syy) / T, vz: (fz - sz) / T, age: 0, life: T, col: new THREE.Color(3, 1.4, 0.3), pop: new THREE.Color(3, 1.8, 0.5), kind: 'meteor', K }));
    }
    this.wave(x, y, z, 600 * K, 0.3, new THREE.Color(3, 2.2, 1.2), 2);
  }

  /** FROST NOVA: a white-cold blast, spikes of ice shooting up out of the floor, a frost ring
   * spreading over it, shards flying and snowflakes drifting down through a cold mist */
  private frostNova(E: Ex): void {
    const { x, y, z, K, out, n, fz } = E;
    const ice = new THREE.Color(1.6, 2.6, 3.2);
    const white = new THREE.Color(3, 3.1, 3.2);
    this.wave(x, y, z, 1000 * K, 0.35, white, 2.6);
    this.wave(x, y, z, 2600 * K, 1.0, ice, 0);
    this.ring(x, y, fz, 3400 * K, 1.8, white.clone());
    this.ring(x, y, fz, 2400 * K, 1.4, ice.clone());
    for (let k = 0; k < n(46); k++) {
      const a = Math.random() * Math.PI * 2;
      const r = (150 + Math.random() * 1100) * K;
      const h = (300 + Math.random() * 700) * K * (1.2 - r / (1300 * K));
      const lean = 0.35 + Math.random() * 0.4;
      const bx = x + Math.cos(a) * r;
      const by = y + Math.sin(a) * r;
      const tip = [Math.cos(a) * h * lean, Math.sin(a) * h * lean, h];
      // (grows up out of the floor fast, then holds, then fades)
      for (const [w, c] of [[26 * K + 4, ice], [9 * K + 2, white]] as const) this.beam(bx, by, fz, bx, by, fz + 4, c, w, 1.8 + Math.random() * 0.6, { va: [0, 0, 0], vb: [tip[0] * 6, tip[1] * 6, tip[2] * 6], drag: 6, delay: (r / (1300 * K)) * 0.25 });
    }
    for (let k = 0; k < n(220); k++) {
      const d = out(rnd3());
      const v = (1200 + Math.random() * 2600) * K;
      this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: Math.abs(d[2]) * v * 0.8 + 300, r: 2.4, g: 2.9, b: 3.2, life: 0.9 + Math.random() * 0.6, size: (16 + Math.random() * 14) * K * 2.2 + 4, drag: 1.6, grav: 900, sh: SH.SHARD });
    }
    for (let k = 0; k < n(320); k++) {
      const d = out(rnd3());
      const v = (400 + Math.random() * 1600) * K;
      this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: Math.abs(d[2]) * v + 300, r: 2.6, g: 2.9, b: 3.2, life: 2.4 + Math.random() * 1.4, size: (20 + Math.random() * 16) * K * 2.2 + 4, drag: 2.2, grav: 90, sh: SH.FLAKE });
    }
    for (let k = 0; k < n(16); k++) {
      const a = Math.random() * Math.PI * 2;
      const v = (400 + Math.random() * 700) * K;
      this.smoke({ x, y, z: fz + 60, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 60, r: 0.8, g: 0.9, b: 0.98, life: 2 + Math.random(), size: 260 * K, grow: 240 * K, drag: 1.6 });
    }
  }

  /** DRAGON: a spiral of dragon fire wheeling out and up, flames licking off it, embers and
   * a pall of smoke */
  private dragon(E: Ex): void {
    const { x, y, z, K, n, fz } = E;
    this.wave(x, y, z, 900 * K, 0.35, new THREE.Color(3.2, 2.4, 1.2), 2.4);
    for (let arm = 0; arm < 2; arm++)
      for (let k = 0; k < n(40); k++)
        this.at(k * 0.025, () => {
          const a = arm * Math.PI + k * 0.35;
          for (let q = 0; q < 8; q++) {
            const heat = Math.random();
            this.spark({ x: x + Math.cos(a) * 60 * K, y: y + Math.sin(a) * 60 * K, z: z + k * 18 * K, vx: Math.cos(a) * 300 * K, vy: Math.sin(a) * 300 * K, vz: (400 + Math.random() * 300) * K, r: 3, g: 0.5 + heat * 1.5, b: 0.08 + heat * 0.3, life: 1.0 + Math.random() * 0.5, size: (60 + Math.random() * 50) * K * 2.2, grow: 40 * K, drag: 1.2, grav: -100, ox: x, oy: y, ow: 3.2, or: 900 * K, sh: SH.GLOW });
          }
        });
    for (let k = 0; k < n(260); k++) {
      const a = Math.random() * Math.PI * 2;
      const v = (300 + Math.random() * 1600) * K;
      this.spark({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (600 + Math.random() * 1800) * K, r: 3.2, g: 1.6, b: 0.35, life: 1.6 + Math.random() * 1.4, size: (8 + Math.random() * 6) * K * 2.2 + 3, drag: 1.4, grav: 380, sh: SH.ORB });
    }
    this.ring(x, y, fz, 3200 * K, 1.2, new THREE.Color(3, 0.9, 0.15));
    for (let k = 0; k < n(16); k++) {
      const a = Math.random() * Math.PI * 2;
      this.smoke({ x: x + Math.cos(a) * 200 * K, y: y + Math.sin(a) * 200 * K, z: z + 300 * K, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, vz: 500, r: 0.12, g: 0.09, b: 0.08, life: 2.6 + Math.random(), size: 300 * K, grow: 300 * K, drag: 1.2, grav: -60 });
    }
  }

  /** GALAXY: a spiral galaxy is born: a blazing core, two arms of stars in pink, blue and white
   * wheeling round it, spinning out and away */
  private galaxy(E: Ex): void {
    const { x, y, z, K, n } = E;
    const cols = [new THREE.Color(3, 1.6, 2.6), new THREE.Color(1.4, 2, 3.2), new THREE.Color(3, 3, 3), new THREE.Color(2.2, 1.2, 3.2)];
    for (let k = 0; k < n(1600); k++) {
      const arm = k % 2;
      const t = Math.pow(Math.random(), 0.8);
      const r = (80 + t * 1700) * K;
      const a = arm * Math.PI + t * 4.2 + (Math.random() - 0.5) * (0.5 + t * 0.6);
      const c = cols[Math.floor(Math.random() * cols.length)];
      this.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: z + (Math.random() - 0.5) * 80 * K * (1 - t), r: c.r, g: c.g, b: c.b, life: 1.8 + Math.random() * 1.0, size: (8 + Math.random() * 14) * K * 2.2 + 3, ox: x, oy: y, ow: 2.6 - t * 1.6, or: 260 * K, sh: Math.random() < 0.25 ? SH.STAR : SH.ORB });
    }
    for (let k = 0; k < n(60); k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 160 * K;
      this.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z, r: 3.2, g: 2.9, b: 2.6, life: 1.6, size: (80 + Math.random() * 80) * K, grow: -40 * K, ox: x, oy: y, ow: 3, sh: SH.GLOW });
    }
    this.wave(x, y, z, 700 * K, 0.4, new THREE.Color(3.2, 2.8, 3), 2.4);
    this.wave(x, y, z, 2400 * K, 1.2, new THREE.Color(1.8, 1.2, 3), 0);
  }

  /** BLOOM: a giant flower of light opens: two rings of petals unfolding, a burst of pollen from
   * its heart and petals drifting down after */
  private bloom(E: Ex): void {
    const { x, y, z, K, n } = E;
    const pink = new THREE.Color(3, 1.3, 2.2);
    const white = new THREE.Color(3, 2.8, 3);
    const gold = new THREE.Color(3.2, 2.6, 0.8);
    for (let layer = 0; layer < 2; layer++) {
      const P = layer ? 8 : 6;
      const len = (layer ? 1400 : 1000) * K;
      for (let p = 0; p < P; p++) {
        const a = (p / P) * Math.PI * 2 + layer * 0.35;
        const ca = Math.cos(a), sa = Math.sin(a);
        const tilt = layer ? 0.6 : 0.9;
        const pts: number[][] = [];
        for (let q = 0; q <= 14; q++) {
          const u = q / 14;
          const along = Math.sin(u * Math.PI) * 0.33;
          const r = (1 - Math.cos(u * Math.PI)) / 2;
          // a petal outline in its own frame: out along a, tipped up by tilt, bulging sideways
          const px = r * Math.cos(tilt), pz = r * Math.sin(tilt);
          const side = (q < 7 ? 1 : -1) * along;
          pts.push([ca * px - sa * side, sa * px + ca * side, pz]);
        }
        for (let q = 1; q < pts.length; q++) {
          const p0 = pts[q - 1], p1 = pts[q];
          const g = 4.5;
          this.beam(x, y, z, x, y, z, layer ? pink : white, (layer ? 10 : 8) * K + 2, 1.9, { va: [p0[0] * len * g, p0[1] * len * g, p0[2] * len * g], vb: [p1[0] * len * g, p1[1] * len * g, p1[2] * len * g], drag: g, delay: layer * 0.15 });
        }
      }
    }
    for (let k = 0; k < n(200); k++) {
      const d = rnd3();
      const v = (300 + Math.random() * 1400) * K;
      this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: Math.abs(d[2]) * v + 200, r: gold.r, g: gold.g, b: gold.b, life: 1.4 + Math.random() * 0.8, size: (10 + Math.random() * 8) * K * 2.2 + 3, drag: 2.2, grav: 120, sh: SH.ORB });
    }
    for (let k = 0; k < n(360); k++)
      this.at(0.3 + Math.random() * 0.8, () => {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 1600 * K;
        const w = Math.random() < 0.3;
        this.smoke({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: z + (600 + Math.random() * 900) * K, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, vz: -60, r: 1, g: w ? 0.95 : 0.68, b: w ? 0.97 : 0.82, life: 3 + Math.random() * 1.5, size: (30 + Math.random() * 14) * K * 2.2 + 6, drag: 1.4, grav: 60, sh: SH.PETAL });
      });
    this.wave(x, y, z, 800 * K, 0.4, white, 2.2);
  }

  /** PIXEL BURST: an 8-bit explosion: blocks thrown out on the eight directions in hard steps, a
   * square ring and a shower of blocks */
  private pixelBurst(E: Ex): void {
    const { x, y, z, K, n, sy } = E;
    const pal = [new THREE.Color(3.2, 2.8, 0.4), new THREE.Color(3.2, 0.6, 0.4), new THREE.Color(3.2, 1.6, 0.2), new THREE.Color(3.2, 3.2, 3)];
    for (let wv = 0; wv < 4; wv++)
      this.at(wv * 0.12, () => {
        for (let k = 0; k < n(260); k++) {
          const dx = Math.round((Math.random() - 0.5) * 4) / 2;
          const dy = Math.round((Math.random() - 0.5) * 4) / 2 * (sy ? -Math.abs(1) : 1);
          const dz = Math.round(Math.random() * 3) / 2;
          const v = (900 + wv * 600 + Math.round(Math.random() * 3) * 300) * K;
          const c = pal[(k + wv) % pal.length];
          this.spark({ x, y, z, vx: dx * v, vy: (sy ? -Math.abs(dy) * sy : dy) * v, vz: dz * v, r: c.r, g: c.g, b: c.b, life: 0.9 + Math.random() * 0.6, size: (34 - wv * 5) * K * 2.2 + 6, drag: 2.6, grav: 500, sh: SH.PIXEL });
        }
      });
    for (let side = 0; side < 4; side++)
      for (let q = 0; q < 20; q++) {
        const u = (q / 20) * 2 - 1;
        const dir = side === 0 ? [u, -1] : side === 1 ? [1, u] : side === 2 ? [-u, 1] : [-1, -u];
        const v = 1800 * K;
        this.spark({ x, y, z, vx: dir[0] * v, vy: dir[1] * v, vz: 0, r: 3.2, g: 3.2, b: 3, life: 0.7, size: 26 * K * 2.2 + 6, drag: 2, sh: SH.PIXEL });
      }
    this.spark({ x, y, z, r: 3.2, g: 3.2, b: 3.2, life: 0.25, size: 700 * K, grow: -1200 * K, sh: SH.PIXEL });
  }

  /** HYPERDRIVE: the jump to light speed: the stars stretch into streaks racing out from the
   * centre, a tunnel of rings and a white flash at the end */
  private hyperdrive(E: Ex): void {
    const { x, y, z, K, tc, out, n, fz } = E;
    const blue = new THREE.Color(1.6, 2.2, 3.2);
    const white = new THREE.Color(3, 3, 3.2);
    for (let k = 0; k < n(260); k++) {
      const d = out(rnd3());
      const r0 = (100 + Math.random() * 400) * K;
      const v = (3000 + Math.random() * 5000) * K;
      const bx = x + d[0] * r0, by = y + d[1] * r0, bz = Math.max(20, z + d[2] * r0);
      this.beam(bx, by, bz, bx, by, bz, Math.random() < 0.4 ? white : blue, (4 + Math.random() * 5) * K + 1, 0.7 + Math.random() * 0.3, { va: [d[0] * v * 0.25, d[1] * v * 0.25, d[2] * v * 0.25], vb: [d[0] * v, d[1] * v, d[2] * v], drag: 0.6, delay: Math.random() * 0.25 });
    }
    for (let k = 0; k < 6; k++) this.at(k * 0.08, () => this.wave(x, y, z, (500 + k * 600) * K, 0.5, k % 2 ? blue.clone() : tc.clone().multiplyScalar(2.5), 0));
    this.spark({ x, y, z, r: 3.2, g: 3.2, b: 3.2, life: 0.5, size: 500 * K, grow: -900 * K, sh: SH.ORB });
    this.at(0.45, () => {
      this.wave(x, y, z, 1400 * K, 0.3, white, 3);
      this.ring(x, y, fz, 4000 * K, 1.1, blue.clone());
    });
  }

  /** TIDAL: a splash: a crown of water thrown up and falling back, ripples running out over the
   * floor, bubbles rising and a fine spray */
  private tidal(E: Ex): void {
    const { x, y, z, K, n, fz } = E;
    const water = new THREE.Color(1.0, 2.2, 3.0);
    const foam = new THREE.Color(2.6, 3, 3.2);
    for (let k = 0; k < n(520); k++) {
      const a = Math.random() * Math.PI * 2;
      const up = 0.6 + Math.random() * 0.5;
      const v = (900 + Math.random() * 1700) * K;
      const c = Math.random() < 0.3 ? foam : water;
      this.spark({ x: x + Math.cos(a) * 80 * K, y: y + Math.sin(a) * 80 * K, z: fz + 20, vx: Math.cos(a) * v * (1 - up * 0.6), vy: Math.sin(a) * v * (1 - up * 0.6), vz: v * up * 1.6, r: c.r, g: c.g, b: c.b, life: 1.2 + Math.random() * 0.6, size: (12 + Math.random() * 14) * K * 2.2 + 3, drag: 0.6, grav: 1500, sh: SH.ORB });
    }
    for (let k = 0; k < 6; k++) this.at(k * 0.2, () => this.ring(x, y, fz, (1800 + k * 700) * K, 1.2, k % 2 ? foam.clone() : water.clone()));
    for (let k = 0; k < n(200); k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 900 * K;
      this.spark({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: fz + Math.random() * 300 * K, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, vz: (200 + Math.random() * 400) * K, r: 1.4, g: 2.4, b: 3, life: 1.4 + Math.random() * 1.2, size: (16 + Math.random() * 26) * K * 2.2 + 4, drag: 1.4, grav: -120, sh: SH.RING });
    }
    for (let k = 0; k < n(14); k++) {
      const a = Math.random() * Math.PI * 2;
      const v = (500 + Math.random() * 600) * K;
      this.smoke({ x, y, z: fz + 100, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 300, r: 0.75, g: 0.88, b: 0.95, life: 1.6, size: 220 * K, grow: 260 * K, drag: 1.8 });
    }
    this.wave(x, y, z, 900 * K, 0.35, foam, 2.2);
  }

  /** JACKPOT: a fountain of gold coins spinning up and raining back down, glints everywhere and
   * a gold flash */
  private jackpot(E: Ex): void {
    const { x, y, z, K, n, fz } = E;
    const gold = new THREE.Color(3.2, 2.5, 0.9);
    this.wave(x, y, z, 900 * K, 0.35, new THREE.Color(3.2, 2.9, 1.8), 2.4);
    this.ring(x, y, fz, 3000 * K, 1.1, gold.clone());
    for (let k = 0; k < n(300); k++)
      this.at(Math.random() * 0.8, () => {
        const a = Math.random() * Math.PI * 2;
        const sp = (200 + Math.random() * 900) * K;
        this.smoke({ x, y, z: fz + 40, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (2000 + Math.random() * 1500) * K, r: 1, g: 0.8, b: 0.28, life: 2.4 + Math.random() * 0.6, size: (34 + Math.random() * 10) * K * 2.2 + 8, drag: 0.5, grav: 1500, sh: SH.COIN });
      });
    for (let k = 0; k < n(200); k++) {
      const d = rnd3();
      const v = (500 + Math.random() * 2200) * K;
      this.spark({ x, y, z, vx: d[0] * v, vy: d[1] * v, vz: Math.abs(d[2]) * v + 300, r: gold.r, g: gold.g, b: gold.b, life: 1.2 + Math.random() * 1.2, size: (18 + Math.random() * 16) * K * 2.2 + 4, drag: 2.4, grav: 200, sh: SH.STAR });
    }
  }

  /** a touch on the ball: a white flash, a shock shell in the hitter's colour and sparks thrown off,
   * all scaled by how hard it was hit */
  impact(x: number, y: number, z: number, power: number, c: THREE.Color): void {
    const k = Math.min(1, power / 3200);
    if (k < 0.12) return;
    this.tint = c;
    const col = c.clone().multiplyScalar(2.6);
    this.wave(x, y, z, 90 + 160 * k, 0.16, new THREE.Color(2.6, 2.6, 2.8), 2.2);
    this.wave(x, y, z, 220 + 620 * k, 0.32 + 0.2 * k, col, 0);
    for (let q = 0; q < Math.round(10 + 40 * k); q++) {
      const d = rnd3();
      const v = (700 + Math.random() * 1600) * (0.5 + k);
      this.streak(x, y, z, d[0] * v, d[1] * v, d[2] * v, Math.random() < 0.4 ? new THREE.Color(2.8, 2.7, 2.5) : col, 0.25 + Math.random() * 0.3, 0.05, 2.5, 500);
    }
  }

  /** a perfect hit: a white-hot crack at the contact (x, y, z); round the ball (bx, by, bz) a shell
   * of the hitter's team colour (tc) blowing out, a ring of light standing across the line of the
   * hit, rays and sparks thrown on ahead of it */
  perfect(x: number, y: number, z: number, bx: number, by: number, bz: number, tc = new THREE.Color(0x2f7bff)): void {
    this.tint = tc;
    const white = new THREE.Color(3.4, 3.35, 3.2);
    const team = tc.clone().multiplyScalar(3);
    const pale = tc.clone().lerp(new THREE.Color(1, 1, 1), 0.28).multiplyScalar(3);
    this.wave(x, y, z, 260, 0.12, white, 3);
    this.wave(bx, by, bz, 420, 0.22, pale, 1.4);
    this.wave(bx, by, bz, 1100, 0.45, team, 0);
    this.wave(bx, by, bz, 1800, 0.7, tc.clone().multiplyScalar(1.4), 0);
    const dl = Math.hypot(bx - x, by - y, bz - z) || 1;
    const d = [(bx - x) / dl, (by - y) / dl, (bz - z) / dl];
    // a ring across the line of the hit, racing out
    const ax = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const a = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]];
    const al = Math.hypot(a[0], a[1], a[2]) || 1;
    a[0] /= al; a[1] /= al; a[2] /= al;
    const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
    const N = 28;
    const pt = (k: number) => {
      const t = (k / N) * Math.PI * 2;
      return [Math.cos(t) * a[0] + Math.sin(t) * b[0], Math.cos(t) * a[1] + Math.sin(t) * b[1], Math.cos(t) * a[2] + Math.sin(t) * b[2]];
    };
    for (let k = 0; k < N; k++) {
      const p0 = pt(k);
      const p1 = pt(k + 1);
      const v = 2600;
      for (const [w, c] of [[16, team], [5, white]] as const)
        this.beam(x + p0[0] * 60, y + p0[1] * 60, z + p0[2] * 60, x + p1[0] * 60, y + p1[1] * 60, z + p1[2] * 60, c, w, 0.32, { va: [p0[0] * v + d[0] * 500, p0[1] * v + d[1] * 500, p0[2] * v + d[2] * 500], vb: [p1[0] * v + d[0] * 500, p1[1] * v + d[1] * 500, p1[2] * v + d[2] * 500], drag: 3.2 });
    }
    // rays thrown on ahead, stretching
    for (let q = 0; q < 14; q++) {
      const r = rnd3();
      const f = [d[0] * 2.2 + r[0] * 0.6, d[1] * 2.2 + r[1] * 0.6, d[2] * 2.2 + r[2] * 0.6];
      const fl = Math.hypot(f[0], f[1], f[2]) || 1;
      const v = 4200 + Math.random() * 2400;
      this.beam(bx, by, bz, bx, by, bz, q % 3 ? team : white, 5 + Math.random() * 5, 0.28, { va: [(f[0] / fl) * v * 0.3, (f[1] / fl) * v * 0.3, (f[2] / fl) * v * 0.3], vb: [(f[0] / fl) * v, (f[1] / fl) * v, (f[2] / fl) * v], drag: 2.5 });
    }
    // sparks
    for (let q = 0; q < 70; q++) {
      const r = rnd3();
      const fx = d[0] * 1.5 + r[0];
      const fy = d[1] * 1.5 + r[1];
      const fz = d[2] * 1.5 + r[2];
      const v = (1800 + Math.random() * 2800) / (Math.hypot(fx, fy, fz) || 1);
      this.streak(x, y, z, fx * v, fy * v, fz * v, Math.random() < 0.45 ? white : Math.random() < 0.5 ? pale : team, 0.3 + Math.random() * 0.35, 0.06, 2.2, 400);
    }
  }

  /** breaking the sound barrier: a ring of light snapping out round the car across its way of
   * travel (d unit), a cone of pressure and a spray of streaks thrown back */
  sonicBoom(x: number, y: number, z: number, d: [number, number, number], tc: THREE.Color): void {
    const white = new THREE.Color(2.8, 2.9, 3.1);
    const tint = tc.clone().lerp(new THREE.Color(1, 1, 1), 0.28).multiplyScalar(2.6);
    const ax = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const a = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]];
    const al = Math.hypot(a[0], a[1], a[2]) || 1;
    a[0] /= al; a[1] /= al; a[2] /= al;
    const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
    const N = LEAN ? 16 : 26;
    const pt = (k: number) => {
      const t = (k / N) * Math.PI * 2;
      return [Math.cos(t) * a[0] + Math.sin(t) * b[0], Math.cos(t) * a[1] + Math.sin(t) * b[1], Math.cos(t) * a[2] + Math.sin(t) * b[2]];
    };
    for (let k = 0; k < N; k++) {
      const p0 = pt(k);
      const p1 = pt(k + 1);
      const v = 1500;
      const back = -400;
      for (const [w, c, life] of [[10, tint, 0.4], [3, white, 0.3]] as const)
        this.beam(x + p0[0] * 90, y + p0[1] * 90, z + p0[2] * 90, x + p1[0] * 90, y + p1[1] * 90, z + p1[2] * 90, c, w, life, { va: [p0[0] * v + d[0] * back, p0[1] * v + d[1] * back, p0[2] * v + d[2] * back], vb: [p1[0] * v + d[0] * back, p1[1] * v + d[1] * back, p1[2] * v + d[2] * back], drag: 4 });
    }
    this.wave(x, y, z, 380, 0.22, tint, 0);
    for (let q = 0; q < (LEAN ? 10 : 24); q++) {
      const r = rnd3();
      const v = 900 + Math.random() * 800;
      this.streak(x, y, z, -d[0] * v + r[0] * 500, -d[1] * v + r[1] * 500, -d[2] * v + r[2] * 500, Math.random() < 0.5 ? white : tint, 0.3 + Math.random() * 0.2, 0.05, 2.5, 0);
    }
  }

  demo(x: number, y: number, z: number): void {
    const f = new THREE.Color(3, 1.3, 0.3);
    this.burst(x, y, z, 260, 1800, f, 80, 1.0, 200);
    this.burst(x, y, z, 120, 2600, new THREE.Color(3, 2.6, 1.8), 30, 0.8, 650);
    for (let k = 0; k < 50; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = 200 + Math.random() * 500;
      this.smoke({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 200 + Math.random() * 400, r: 0.12, g: 0.12, b: 0.13, life: 2.4, size: 160, grow: 160, drag: 1.2, grav: -60 });
    }
    this.wave(x, y, z, 700, 0.45, f);
  }

  /** a spherical wave: a bright rim (fresnel), or with `core` a glowing ball that fills in */
  private wave(x: number, y: number, z: number, max: number, life: number, c: THREE.Color, core = 0): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uK: { value: 1 }, uC: { value: this.shade(c) }, uCore: { value: core * 0.75 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uK; uniform vec3 uC; uniform float uCore; varying vec3 vN; varying vec3 vV; void main(){ float ndv = abs(dot(normalize(vN),normalize(vV))); float f = pow(max(1.0-ndv, 0.0), 5.0) * 1.4 + uCore * pow(ndv, 1.5) * 0.5; gl_FragColor = vec4(uC*f*uK, min(1.0, f*uK)); }`,
    });
    const m = new THREE.Mesh(this.waveGeo, mat);
    m.position.set(x, y, z);
    m.renderOrder = 13;
    this.group.add(m);
    this.waves.push({ mesh: m, age: 0, life, max });
  }

  /** a shock ring racing out over the floor (sim z = up) */
  private ring(x: number, y: number, z: number, max: number, life: number, c: THREE.Color): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uK: { value: 1 }, uC: { value: this.shade(c) } },
      vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uK; uniform vec3 uC; varying vec2 vP; void main(){ float r = length(vP); float e = smoothstep(0.86, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r)); gl_FragColor = vec4(uC*e*uK, e*uK); }`,
    });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.set(x, y, z);
    m.renderOrder = 13;
    this.group.add(m);
    this.rings.push({ mesh: m, age: 0, life, max });
  }

  update(dt: number): void {
    this.streaks.update(dt);
    for (let k = this.pillars.length - 1; k >= 0; k--) {
      const p = this.pillars[k];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.pillars.splice(k, 1);
        continue;
      }
      const g = 1 - Math.pow(1 - Math.min(1, t * 4), 3);
      p.mesh.scale.set(p.w * (0.4 + 0.6 * g) * (1 + t * 0.6), p.w * (0.4 + 0.6 * g) * (1 + t * 0.6), p.h * g);
      ((p.mesh.material as THREE.ShaderMaterial).uniforms.uK as { value: number }).value = (1 - t) * (1 - t) * 1.2;
    }
    for (let k = this.flares.length - 1; k >= 0; k--) {
      const f = this.flares[k];
      f.age += dt;
      const t = f.age / f.life;
      if (t >= 1) {
        this.group.remove(f.sp);
        f.sp.material.dispose();
        this.flares.splice(k, 1);
        continue;
      }
      f.sp.scale.set(f.w * (0.5 + t), f.w * 0.035 * (1 - t * 0.5), 1);
      f.sp.material.opacity = (1 - t) * (1 - t);
    }
    for (let k = this.later.length - 1; k >= 0; k--) {
      const l = this.later[k];
      l.t -= dt;
      if (l.t <= 0) {
        this.later.splice(k, 1);
        l.fn();
      }
    }
    // rockets: fly (a meteor straight, the rest slowed and falling), trail, burst where they die
    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const r = this.rockets[k];
      r.age += dt;
      const kind = r.kind ?? 'peony';
      const K = r.K ?? 1;
      if (kind !== 'meteor') {
        const dr = Math.exp(-0.9 * dt);
        r.vx *= dr;
        r.vy *= dr;
        r.vz = r.vz * dr - 700 * dt;
      }
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      if (kind === 'meteor') {
        // a ball of fire with a burning tail and smoke behind it
        this.spark({ x: r.x, y: r.y, z: r.z, r: 3.2, g: 2.6, b: 1.6, life: 0.06, size: 90 * K, sh: SH.ORB });
        for (let q = 0; q < 3; q++) this.spark({ x: r.x, y: r.y, z: r.z, vx: -r.vx * 0.15 + (Math.random() - 0.5) * 200, vy: -r.vy * 0.15 + (Math.random() - 0.5) * 200, vz: -r.vz * 0.15 + (Math.random() - 0.5) * 200, r: 3, g: 0.8 + Math.random() * 0.8, b: 0.12, life: 0.35 + Math.random() * 0.2, size: (50 + Math.random() * 40) * K, grow: -40, drag: 2.5 });
        if (Math.random() < 0.5) this.smoke({ x: r.x, y: r.y, z: r.z, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, vz: 40, r: 0.14, g: 0.11, b: 0.1, life: 1.2, size: 80 * K, grow: 160 * K, drag: 1.5 });
      } else
        this.spark({ x: r.x, y: r.y, z: r.z, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, vz: (Math.random() - 0.5) * 40, r: r.col.r, g: r.col.g, b: r.col.b, life: 0.4 + Math.random() * 0.2, size: 44, grow: -60, drag: 2, grav: 100, sh: SH.ORB });
      if (r.age >= r.life || r.z < 20) {
        const bz = Math.max(30, r.z);
        const p = r.pop;
        if (kind === 'meteor') {
          // the impact: a flash, a ring over the floor, rock and sparks thrown up, a cloud of smoke
          this.wave(r.x, r.y, bz, 700 * K, 0.3, new THREE.Color(3.2, 2.6, 1.6), 2.4);
          this.ring(r.x, r.y, 6, 1900 * K, 0.8, new THREE.Color(3, 1.3, 0.3));
          for (let q = 0; q < 40; q++) {
            const d = rnd3();
            const v = (600 + Math.random() * 1400) * K;
            this.spark({ x: r.x, y: r.y, z: bz, vx: d[0] * v, vy: d[1] * v, vz: Math.abs(d[2]) * v * 1.3, r: 3.2, g: 1.5, b: 0.3, life: 0.8 + Math.random() * 0.5, size: (8 + Math.random() * 8) * K + 2, drag: 1, grav: 1200, sh: SH.ORB });
            if (q % 2) this.smoke({ x: r.x, y: r.y, z: bz, vx: d[0] * v * 0.6, vy: d[1] * v * 0.6, vz: Math.abs(d[2]) * v, r: 0.2, g: 0.16, b: 0.13, life: 0.9, size: (12 + Math.random() * 8) * K + 2, drag: 1, grav: 1200, sh: SH.PIXEL });
          }
          for (let q = 0; q < 6; q++) this.smoke({ x: r.x, y: r.y, z: bz + 40, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, vz: 300, r: 0.16, g: 0.13, b: 0.12, life: 1.8, size: 200 * K, grow: 240 * K, drag: 1.6, grav: -40 });
        } else if (kind === 'chrys') {
          for (let q = 0; q < 46; q++) {
            const d = rnd3();
            const v = 500 + Math.random() * 500;
            this.spark({ x: r.x, y: r.y, z: bz, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v, r: p.r, g: p.g, b: p.b, life: 1 + Math.random() * 0.4, size: 44, drag: 1.4, grav: 240, sh: SH.ORB });
            this.streak(r.x, r.y, bz, d[0] * v, d[1] * v, d[2] * v, p, 1.1, 0.16, 1.4, 240);
          }
        } else if (kind === 'ring') {
          const ax = rnd3();
          const u = new THREE.Vector3(ax[0], ax[1], ax[2]);
          const a = new THREE.Vector3(0, 0, 1).cross(u).normalize();
          const b = u.clone().cross(a).normalize();
          for (let q = 0; q < 40; q++) {
            const t = (q / 40) * Math.PI * 2;
            const v = 750;
            const d = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t));
            this.spark({ x: r.x, y: r.y, z: bz, vx: d.x * v, vy: d.y * v, vz: d.z * v, r: p.r, g: p.g, b: p.b, life: 0.9, size: 52, drag: 1.6, grav: 120, sh: SH.ORB });
          }
        } else if (kind === 'crossette') {
          for (let q = 0; q < 4; q++) {
            const t = (q / 4) * Math.PI * 2 + Math.random();
            this.rockets.push({ x: r.x, y: r.y, z: bz, vx: Math.cos(t) * 900, vy: Math.sin(t) * 900, vz: 200, age: 0, life: 0.35, col: p.clone(), pop: p.clone(), kind: 'peony', K });
          }
        } else if (kind === 'willow') {
          for (let q = 0; q < 60; q++) {
            const d = rnd3();
            const v = 350 + Math.random() * 300;
            this.spark({ x: r.x, y: r.y, z: bz, vx: d[0] * v, vy: d[1] * v, vz: d[2] * v + 150, r: p.r, g: p.g, b: p.b, life: 2.2 + Math.random() * 0.8, size: 30, drag: 1.8, grav: 160, sh: SH.STAR });
          }
        } else {
          for (let q = 0; q < 40; q++) {
            const d = rnd3();
            const v = 500 + Math.random() * 700;
            this.streak(r.x, r.y, bz, d[0] * v, d[1] * v, d[2] * v, p, 0.6 + Math.random() * 0.4, 0.06, 2, 300);
          }
        }
        if (kind !== 'meteor') this.spark({ x: r.x, y: r.y, z: r.z, r: 3, g: 2.9, b: 2.7, life: 0.16, size: 200, grow: -400, sh: SH.ORB });
        this.rockets.splice(k, 1);
      }
    }
    for (let k = this.rings.length - 1; k >= 0; k--) {
      const w = this.rings[k];
      w.age += dt;
      const t = w.age / w.life;
      if (t >= 1) {
        this.group.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        this.rings.splice(k, 1);
        continue;
      }
      w.mesh.scale.setScalar(w.max * (1 - Math.pow(1 - t, 2.4)));
      ((w.mesh.material as THREE.ShaderMaterial).uniforms.uK as { value: number }).value = (1 - t) * (1 - t) * 1.6;
    }
    this.clock += dt;
    this.beams.update(dt);
    stepPool(this.glow, dt, this.clock);
    stepPool(this.soft, dt, this.clock);
    for (let k = this.waves.length - 1; k >= 0; k--) {
      const w = this.waves[k];
      w.age += dt;
      const t = w.age / w.life;
      if (t >= 1) {
        this.group.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        this.waves.splice(k, 1);
        continue;
      }
      w.mesh.scale.setScalar(w.max * (1 - Math.pow(1 - t, 3)));
      ((w.mesh.material as THREE.ShaderMaterial).uniforms.uK as { value: number }).value = (1 - t) * (1 - t);
    }
  }
}
