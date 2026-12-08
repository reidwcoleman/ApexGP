import * as THREE from 'three';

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

export interface RibbonStyle {
  /** colour at the head and down the body (HDR) */
  head: THREE.Color;
  body: THREE.Color;
  /** seconds a point lives, width at the nozzle and how much it spreads by the end */
  life: number;
  w0: number;
  w1: number;
  /** 0 smooth, 1 flickering bands (lightning), 2 hue running down it (rainbow) */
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
      uniforms: { uT: { value: 0 } },
      vertexShader: `attribute vec3 aux; attribute vec3 head; attribute vec4 body; varying vec3 vA; varying vec3 vHead; varying vec3 vBody; varying float vKind;
        void main(){ vA = aux; vHead = head; vBody = body.rgb; vKind = body.w; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; varying vec3 vA; varying vec3 vHead; varying vec3 vBody; varying float vKind;
        vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        float h21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
        void main(){
          float a = vA.x;
          float y = vA.y;
          float s = vA.z;
          // filaments of energy: noise fixed to where each piece was laid, drifting across as it ages
          float n = vn(vec2(s * 18.0, y * 2.2 + a * 3.0 + s * 4.0)) * 0.65 + vn(vec2(s * 41.0, y * 5.0 - a * 4.0)) * 0.35;
          // a tight white-hot core, a soft halo round it, the wisps between
          float core = exp(-y * y * 30.0) * (1.0 - a * 0.6);
          float halo = exp(-y * y * 2.6) * 0.38;
          float fil = smoothstep(0.45, 0.85, n) * exp(-y * y * 5.0) * 0.9;
          // the edges eat in as it cools, so it breaks up into smoke-like tatters
          float erode = smoothstep(0.0, 0.25, n + 0.55 - abs(y) * (0.4 + a * 1.1));
          vec3 bodyC = vKind > 1.5 ? hue(a * 1.6 - uT * 0.8 + y * 0.1) * 2.6 : vBody;
          vec3 c = mix(vHead, bodyC, smoothstep(0.0, 0.3, a));
          c = mix(c, vHead * 1.2 + 0.4, core * (1.0 - smoothstep(0.0, 0.5, a)) * 0.6);
          float fade = pow(1.0 - a, 1.5) * smoothstep(0.0, 0.03, a + 0.01);
          if (vKind > 0.5 && vKind < 1.5) fade *= 0.5 + 0.5 * step(0.5, fract(a * 9.0 - uT * 14.0 + n * 0.6));
          float k = (core * 1.5 + halo + fil) * erode * fade;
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
      if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
      side.normalize();
      const age = Math.min(1, (t - P[i].t) / st.life);
      // (wide: the halo and the wisps fill it, the core stays narrow)
      const w = (st.w0 + (st.w1 - st.w0) * Math.sqrt(age)) * 1.7;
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
