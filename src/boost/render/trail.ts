import * as THREE from 'three';
import { WORLD_U } from './world.ts';

/**
 * A boost trail as a ribbon of light: each nozzle lays down a point every frame while boosting, and
 * a strip facing the camera is drawn through them, white-hot at the nozzle, cooling to the trail's
 * colour, widening and fading as it ages. Everything in the simulation frame (cm).
 *
 * Every ribbon in the game (the boost trails, the supersonic streaks, the ball's) is written into one
 * RibbonBatch each frame and drawn in a single call: their colours and kinds ride on the vertices.
 */

const MAX = 64;

interface Pt {
  x: number;
  y: number;
  z: number;
  t: number;
  /** the first point after a gap: no strip back to the one before */
  cut: boolean;
}

/** the ribbon looks (the fragment shader's branches) */
export const RK = { ENERGY: 0, LIGHTNING: 1, RAINBOW: 2, FIRE: 3, NEON: 4, FROST: 5, OOZE: 6, VOID: 7, PIXEL: 8, PLASMA: 9, BALL: 10 } as const;

export interface RibbonStyle {
  /** colour at the head and down the body (HDR) */
  head: THREE.Color;
  body: THREE.Color;
  /** seconds a point lives, width at the nozzle and how much it spreads by the end */
  life: number;
  w0: number;
  w1: number;
  /** the look (RK): energy, lightning, rainbow, fire, neon, frost, ooze, void, pixels, plasma */
  kind: number;
}

export class Ribbon {
  pts: Pt[] = [];
  private lastT = -1;

  /** lay down a point (call each frame while boosting) */
  push(x: number, y: number, z: number, t: number): void {
    const cut = this.lastT < 0 || t - this.lastT > 0.08;
    this.lastT = t;
    this.pts.unshift({ x, y, z, t, cut });
    if (this.pts.length > MAX) this.pts.length = MAX;
  }
}

/** room for this many points across all the ribbons at once */
const CAP = 2600;

export class RibbonBatch {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(CAP * 2 * 3);
  private aux = new Float32Array(CAP * 2 * 3);
  private head = new Float32Array(CAP * 2 * 3);
  private body = new Float32Array(CAP * 2 * 4);
  private idx: THREE.BufferAttribute;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  private v = 0;
  private m = 0;
  private dir = new THREE.Vector3();
  private view = new THREE.Vector3();
  private side = new THREE.Vector3();

  /** rich: the full-detail look (normal mode); Chromebook mode draws the plain one */
  constructor() {
    const g = this.geo;
    const dyn = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.pos, 3));
    // aux: (age 0…1, side −1/+1, when the point was laid: the wisps stay fixed to the air they're in)
    g.setAttribute('aux', dyn(this.aux, 3));
    g.setAttribute('head', dyn(this.head, 3));
    // body colour, and the kind in w
    g.setAttribute('body', dyn(this.body, 4));
    this.idx = new THREE.BufferAttribute(new Uint16Array(CAP * 6), 1).setUsage(THREE.DynamicDrawUsage);
    g.setIndex(this.idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uNoise: WORLD_U.uNoise },
      vertexShader: `attribute vec3 aux; attribute vec3 head; attribute vec4 body; varying vec3 vA; varying vec3 vHead; varying vec3 vBody; varying float vKind;
        void main(){ vA = aux; vHead = head; vBody = body.rgb; vKind = body.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      // a: how old (0 at the bell, 1 gone), y: across (-1..1), s: when it was laid, so what is drawn in
      // it stays put in the air. n: soft noise streaming back along it, read from one small tile
      fragmentShader: `uniform float uT; uniform sampler2D uNoise; varying vec3 vA; varying vec3 vHead; varying vec3 vBody; varying float vKind;
        vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        float sq(float x){ return x * x; }
        vec4 N(vec2 p){ return texture2D(uNoise, p / 32.0); }
        float h21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        void main(){
          float a = vA.x, y = vA.y, s = vA.z, ay = abs(y);
          vec4 n = N(vec2(s * 22.0 + uT * 3.0, y * 2.2 + s * 3.0)), m = N(vec2(s * 61.0 + uT * 9.0, y * 5.0 + 11.0));
          float fb = n.r * 0.65 + m.g * 0.35;
          float fade = (1.0 - a) * (1.0 - a) * smoothstep(0.0, 0.03, a + 0.012);
          float core = exp(-y * y * 46.0) * (1.0 - smoothstep(0.0, 0.55, a));
          vec3 c = mix(vHead, vBody, smoothstep(0.0, 0.16, a));
          float k;
          if (vKind < 0.5) {
            // energy: a hard bright body, two strands of light winding down it, its edges torn to wisps
            float ph = s * 46.0 - uT * 8.0, am = 0.14 + a * 0.3;
            float s1 = exp(-sq((y - am * sin(ph)) * 13.0)), s2 = exp(-sq((y + am * sin(ph)) * 13.0)), f = 0.5 + 0.5 * cos(ph);
            float body = 1.0 - smoothstep(0.2 + a * 0.2, 0.46 + a * 0.3, ay + (fb - 0.5) * (0.25 + a * 0.9));
            k = body * (0.42 + 0.4 * fb) + (s1 * f + s2 * (1.0 - f)) * 0.55 * (1.0 - a) + smoothstep(0.5, 0.9, fb) * exp(-y * y * 1.8) * 0.5 + exp(-y * y * 3.2) * 0.14 + core * 0.8;
          } else if (vKind < 1.5) {
            // lightning: white threads jumping about in a blue haze
            float t = floor(uT * 26.0);
            float b1 = (N(vec2(s * 38.0, t * 5.3)).r - 0.5) * 2.3, b2 = (N(vec2(s * 57.0 + 9.0, t * 7.9)).g - 0.5) * 2.5;
            float bolt = exp(-sq((y - b1) * 12.0)) + exp(-sq((y - b2) * 18.0)) * 0.7;
            float on = step(0.22, h21(vec2(t, floor(s * 14.0))));
            k = bolt * 1.5 * on + exp(-y * y * 2.4) * (0.16 + 0.3 * fb);
            c = mix(vBody, vHead, min(1.0, bolt));
          } else if (vKind < 2.5) {
            // rainbow: every colour across it, flowing back in folds, a white seam down the middle
            float f = y * 0.42 + (n.r - 0.5) * 0.34 + a * 0.5 - uT * 0.5;
            c = hue(f) * 2.3;
            c = mix(c, vHead, core * 0.4);
            k = (1.0 - smoothstep(0.5, 0.74 + a * 0.1, ay + (n.g - 0.5) * 0.3)) * (0.5 + 0.35 * m.r) + exp(-y * y * 2.4) * 0.12;
          } else if (vKind < 3.5) {
            // fire: licks of it breaking off, white at the bell, down through orange to a dull red
            float q = fb + 0.52 - ay * (0.75 + a * 0.9) - a * 0.55;
            float heat = clamp(q * 1.5 - a * 0.7, 0.0, 1.0);
            c = heat < 0.5 ? mix(vec3(0.9, 0.06, 0.01), vBody, heat * 2.0) : mix(vBody, vHead, heat * 2.0 - 1.0);
            c = mix(c, vec3(0.8, 1.3, 3.0), exp(-y * y * 26.0) * (1.0 - smoothstep(0.0, 0.13, a)) * 0.75);
            k = smoothstep(0.0, 0.32, q) * (0.55 + heat * 0.8);
          } else if (vKind < 4.5) {
            // neon: two glass tubes, light racing down them
            float l1 = exp(-sq((y - 0.46) * 10.0)), l2 = exp(-sq((y + 0.46) * 10.0));
            float w1 = exp(-sq((y - 0.46) * 26.0)), w2 = exp(-sq((y + 0.46) * 26.0));
            float run = 0.65 + 0.9 * pow(0.5001 + 0.5 * sin(s * 60.0 + uT * 14.0), 8.0);
            k = (l1 + l2) * run + exp(-y * y * 1.7) * 0.13;
            c = (vHead * l1 + vBody * l2 + vec3(2.7) * (w1 + w2) * 0.55 + (vHead + vBody) * 0.03) / max(0.05, l1 + l2);
            fade = (1.0 - a) * smoothstep(0.0, 0.03, a + 0.012);
          } else if (vKind < 5.5) {
            // frost: a cold beam cut in facets, frost creeping out from its edges
            vec2 q = vec2(s * 46.0 + y * 1.5, y * 3.4 - s * 20.0);
            float f = h21(floor(q)), gl = step(0.9, h21(floor(q) + floor(uT * 7.0)));
            float crys = smoothstep(0.46, 0.6, m.b * 0.6 + n.r * 0.5) * exp(-y * y * 1.7);
            k = (1.0 - smoothstep(0.24, 0.44, ay)) * (0.45 + 0.5 * f + gl) + crys * 0.55 * (1.0 - a) + core * 0.6;
            c = mix(c, vec3(2.8, 3.0, 3.2), gl * 0.7 + crys * 0.25);
          } else if (vKind < 6.5) {
            // ooze: a fat wobbling rope with a wet rim, bubbles crawling in it
            float r = ay / (0.34 + 0.4 * N(vec2(s * 17.0 + 3.0, uT * 1.5)).r + a * 0.12);
            float rim = exp(-sq((r - 0.88) * 7.0));
            float bub = smoothstep(0.7, 0.78, m.b) - smoothstep(0.78, 0.92, m.b) * 0.7;
            k = (1.0 - smoothstep(0.86, 1.0, r)) * (0.42 + 0.35 * n.g + bub * 0.7) + rim * 0.9;
            c = mix(vBody, vHead, clamp(rim * 0.8 + bub * 0.5, 0.0, 1.0));
          } else if (vKind < 7.5) {
            // void: nothing down the middle, its walls violet and torn, light spiralling in
            float wall = exp(-sq((ay - 0.52 - a * 0.14 + (fb - 0.5) * 0.4) * 5.5));
            float sp = pow(0.5001 + 0.5 * sin(y * 7.0 + s * 70.0 - uT * 11.0), 9.0) * exp(-y * y * 2.4);
            k = wall * 1.15 + sp * 0.55 * (1.0 - a);
            c = mix(vBody, vHead, sp * 0.7 + (1.0 - smoothstep(0.0, 0.2, a)) * 0.5);
          } else if (vKind < 8.5) {
            // pixels: hard blocks, dropping out one by one
            vec2 g = vec2(floor(s * 90.0), floor((y + 1.0) * 3.0));
            float h = h21(g);
            k = step(ay, 0.7) * step(a * 1.25, 0.25 + h) * step(0.12, h) * (0.65 + 0.45 * h21(g + floor(uT * 8.0)));
            c = mix(vHead, vBody, step(0.5, h));
            fade = 1.0;
          } else if (vKind > 9.5) {
            // the ball's streak: one soft muted band, narrowing back, and fine threads drawn off the
            // ball's edges that close in on it and are gone in the first quarter
            float hw = 0.42 - 0.2 * a;
            float th = 0.0;
            for (int i = 0; i < 3; i++) {
              float y0 = (0.88 - 0.3 * float(i)) * (1.0 - a * 1.6);
              th += exp(-sq((ay - y0) * 34.0));
            }
            k = exp(-sq(y / hw) * 1.8) * 0.5 + th * 0.34 * (1.0 - smoothstep(0.08, 0.3, a));
            fade = (1.0 - a) * smoothstep(0.0, 0.04, a);
          } else {
            // plasma: a tight beam, knots of charge bursting down it, threads round it
            float kn = pow(0.5001 + 0.5 * sin(s * 80.0 + uT * 17.0), 7.0);
            float b1 = (N(vec2(s * 44.0 - uT * 5.0, 3.0)).b - 0.5) * 1.9;
            float th = exp(-sq((y - b1) * 11.0)) * (1.0 - a);
            k = (1.0 - smoothstep(0.16 + kn * 0.14, 0.36 + kn * 0.2, ay)) * (0.6 + kn) + th * 0.8 + exp(-y * y * 3.0) * (0.14 + 0.2 * fb) + core * 0.7;
            c = mix(c, vHead, clamp(kn * 0.6 + th * 0.5, 0.0, 1.0));
          }
          k *= fade;
          if (k < 0.004) discard;
          // (richer colour, the brightest kept from blowing out to white)
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = max(vec3(0.0), mix(vec3(l), c, 1.3));
          gl_FragColor = vec4(c * k, k);
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    g.setDrawRange(0, 0);
  }

  begin(t: number): void {
    this.mat.uniforms.uT.value = t;
    this.v = 0;
    this.m = 0;
  }

  /** drop a ribbon's dead points and write the strip of what's left, facing the camera (cm) */
  add(r: Ribbon, t: number, cam: THREE.Vector3, st: RibbonStyle): void {
    const P = r.pts;
    while (P.length && t - P[P.length - 1].t > st.life) P.pop();
    const n = P.length;
    if (n < 2 || this.v / 2 + n > CAP) return;
    const { dir, view, side } = this;
    const v0 = this.v;
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)];
      const b = P[Math.min(n - 1, i + 1)];
      dir.set(a.x - b.x, a.y - b.y, a.z - b.z);
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
      dir.normalize();
      view.set(cam.x - P[i].x, cam.y - P[i].y, cam.z - P[i].z).normalize();
      side.crossVectors(dir, view);
      // (the ball's streak thins to a line seen from straight behind, instead of covering the ball)
      const thin = st.kind === RK.BALL ? 0.04 + 0.96 * THREE.MathUtils.smoothstep(side.length(), 0.25, 0.8) : st.kind === RK.FIRE ? 0.12 + 0.88 * THREE.MathUtils.smoothstep(side.length(), 0.3, 0.9) : 1;
      if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
      side.normalize();
      const age = Math.min(1, (t - P[i].t) / st.life);
      // (wide: the halo and the wisps fill it, the core stays narrow)
      const w = (st.w0 + (st.w1 - st.w0) * Math.sqrt(age)) * 1.7 * thin;
      for (let s = 0; s < 2; s++) {
        const k = s ? 1 : -1;
        const q = v0 + i * 2 + s;
        this.pos[q * 3] = P[i].x + side.x * w * k;
        this.pos[q * 3 + 1] = P[i].y + side.y * w * k;
        this.pos[q * 3 + 2] = P[i].z + side.z * w * k;
        this.aux[q * 3] = age;
        this.aux[q * 3 + 1] = k;
        this.aux[q * 3 + 2] = P[i].t % 512;
        this.head[q * 3] = st.head.r;
        this.head[q * 3 + 1] = st.head.g;
        this.head[q * 3 + 2] = st.head.b;
        this.body[q * 4] = st.body.r;
        this.body[q * 4 + 1] = st.body.g;
        this.body[q * 4 + 2] = st.body.b;
        this.body[q * 4 + 3] = st.kind;
      }
    }
    // the strip's quads, leaving out any that would bridge a gap
    const I = this.idx.array as Uint16Array;
    for (let i = 0; i < n - 1; i++) {
      if (P[i].cut) continue;
      const b = v0 + i * 2;
      I.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], this.m);
      this.m += 6;
    }
    this.v += n * 2;
  }

  end(): void {
    const g = this.geo;
    g.setDrawRange(0, this.m);
    this.mesh.visible = this.m > 0;
    if (!this.m) return;
    // (only the part written goes up to the GPU)
    for (const [name, size] of [['position', 3], ['aux', 3], ['head', 3], ['body', 4]] as const) {
      const at = g.attributes[name] as THREE.BufferAttribute;
      at.clearUpdateRanges();
      at.addUpdateRange(0, this.v * size);
      at.needsUpdate = true;
    }
    this.idx.clearUpdateRanges();
    this.idx.addUpdateRange(0, this.m);
    this.idx.needsUpdate = true;
  }
}
