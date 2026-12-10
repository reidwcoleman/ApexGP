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

/** the ribbon looks (the fragment shader's branches) */
export const RK = { ENERGY: 0, LIGHTNING: 1, RAINBOW: 2, FIRE: 3, NEON: 4, FROST: 5, OOZE: 6, VOID: 7, PIXEL: 8, PLASMA: 9 } as const;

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
  constructor(rich = false) {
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
      fragmentShader: `${rich ? '#define RICH\n' : ''}uniform float uT; varying vec3 vA; varying vec3 vHead; varying vec3 vBody; varying float vKind;
        vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        float h21(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
        // (richer colour: more saturated, the brightest kept from blowing out to white)
        vec3 bbRich(vec3 c){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(l), c, 1.35)); float pk = max(c.r, max(c.g, c.b)); return pk > 1.8 ? c * (1.8 + (pk - 1.8) * 0.3) / pk : c; }
        void main(){
          float a = vA.x;
          float y = vA.y;
          float s = vA.z;
          float K = vKind;
          float fade = pow(1.0 - a, 1.4) * smoothstep(0.0, 0.03, a + 0.01);
          vec3 c;
          float k;
          if (K < 0.5) {
            // energy: a clean beam, like a pad's orb drawn out: a solid bright body with a hard-ish
            // edge, a white-hot core, a soft halo
            float body = 1.0 - smoothstep(0.26 + a * 0.18, 0.42 + a * 0.22, abs(y));
            float core = exp(-y * y * 60.0) * (1.0 - smoothstep(0.0, 0.6, a));
            float halo = exp(-y * y * 3.5) * 0.22;
            c = mix(vHead, vBody, smoothstep(0.0, 0.12, a));
            c = mix(c, vHead, core * 0.6);
            k = body * 0.6 + core * 0.55 + halo;
          } else if (K < 1.5) {
            // lightning: a white bolt jumping about inside the trail, flickering, in a blue haze
            float t = floor(uT * 24.0);
            float y0 = (vn(vec2(s * 30.0 + a * 9.0, t * 1.7)) - 0.5) * 1.3;
            float y1 = (vn(vec2(s * 47.0 - a * 13.0, t * 2.3 + 9.0)) - 0.5) * 1.5;
            float bolt = exp(-pow((y - y0) * 9.0, 2.0)) + exp(-pow((y - y1) * 14.0, 2.0)) * 0.6 * step(0.4, h21(vec2(t, 3.0)));
            float haze = exp(-y * y * 2.5) * 0.25;
            float on = 0.35 + 0.65 * step(0.3, h21(vec2(t, floor(a * 6.0))));
            c = mix(vHead, vBody, smoothstep(0.0, 0.5, a));
            k = (bolt * 1.4 * on + haze) ;
            c = mix(c, vec3(2.6, 2.8, 3.2), bolt * 0.6);
          } else if (K < 2.5) {
            // rainbow: crisp bands of every colour running down it
            float body = 1.0 - smoothstep(0.38, 0.52, abs(y));
            c = hue(a * 1.8 - uT * 0.7 + y * 0.08) * 2.4;
            c = mix(c, vec3(2.4), exp(-y * y * 50.0) * (1.0 - a));
            k = body * 0.9 + exp(-y * y * 3.0) * 0.25;
          } else if (K < 3.5) {
            // fire: tongues of flame, white-yellow at the nozzle through orange to deep red, licking
            float n = vn(vec2(y * 3.0 + s * 3.0, a * 7.0 - uT * 5.0 + s * 11.0)) * 0.6 + vn(vec2(y * 7.0, a * 15.0 - uT * 9.0)) * 0.4;
            float shape = smoothstep(0.0, 0.35, n + 0.6 - abs(y) * (0.9 + a * 0.9) - a * 0.35);
            float heat = clamp(1.0 - a * 1.6 + n * 0.5 - abs(y) * 0.6, 0.0, 1.0);
            c = mix(vec3(1.4, 0.18, 0.02), vec3(3.0, 1.1, 0.12), smoothstep(0.15, 0.55, heat));
            c = mix(c, vec3(3.2, 1.9, 0.55), smoothstep(0.6, 0.95, heat));
            k = shape * (0.6 + heat * 0.6);
          } else if (K < 4.5) {
            // neon: two clean tubes side by side, a scan of light racing down them
            float l1 = exp(-pow((y - 0.42) * 11.0, 2.0));
            float l2 = exp(-pow((y + 0.42) * 11.0, 2.0));
            float scan = 0.7 + 0.6 * pow(0.5 + 0.5 * sin(a * 40.0 - uT * 30.0), 6.0);
            c = (vHead * l1 + vBody * l2) * scan / max(0.001, l1 + l2) ;
            k = (l1 + l2) * scan + exp(-y * y * 2.0) * 0.12;
            c = mix(c, (vHead + vBody) * 0.5, exp(-y * y * 2.0) * 0.12 / max(0.01, k));
          } else if (K < 5.5) {
            // frost: a pale icy beam full of glinting facets
            vec2 cell = floor(vec2(s * 40.0 + a * 10.0, y * 4.0));
            float glint = step(0.86, h21(cell + floor(uT * 6.0)));
            float body = 1.0 - smoothstep(0.3, 0.5, abs(y));
            float facet = 0.75 + 0.25 * h21(cell);
            c = mix(vHead, vBody, smoothstep(0.0, 0.3, a)) * facet;
            c = mix(c, vec3(3.0), glint * 0.8);
            k = body * (0.7 + glint * 0.8) + exp(-y * y * 3.0) * 0.25;
          } else if (K < 6.5) {
            // toxic ooze: a fat wobbling blob of a trail with a bright rim
            float wob = 0.32 + 0.16 * vn(vec2(s * 25.0 + a * 4.0, uT * 2.0));
            float r = abs(y) / (wob + a * 0.15);
            float body = 1.0 - smoothstep(0.85, 1.0, r);
            float rim = exp(-pow((r - 0.9) * 7.0, 2.0));
            c = vBody * (0.6 + 0.4 * vn(vec2(s * 50.0, a * 12.0 - uT * 3.0))) + vHead * rim * 0.8;
            k = body * 0.75 + rim * 0.8;
          } else if (K < 7.5) {
            // void: a hollow tube, dark inside, its walls bright violet, flecks of white falling in
            float wall = exp(-pow((abs(y) - 0.55 - a * 0.1) * 7.0, 2.0));
            float inner = exp(-y * y * 30.0) * 0.25 * (1.0 - a);
            c = mix(vHead, vBody, smoothstep(0.0, 0.3, a)) * wall + vHead * inner;
            k = wall * 1.1 + inner;
          } else if (K < 8.5) {
            // pixels: the trail broken into hard blocks, stepping down through the shades
            float bx = floor(a * 22.0);
            float by = floor((y + 1.0) * 2.5);
            float h = h21(vec2(bx, by) + floor(s * 3.0));
            float body = step(abs(y), 0.6 - step(0.6, a) * 0.2);
            c = mix(vHead, vBody, step(0.5, h)) * (0.7 + 0.5 * h);
            k = body * step(0.18, h) * step(a, 0.97);
            fade = 1.0 - step(0.85, a + h * 0.1);
          } else {
            // plasma: a tight beam with bright knots of charge streaming down it
            float body = 1.0 - smoothstep(0.22, 0.4, abs(y));
            float knot = pow(0.5 + 0.5 * sin(a * 34.0 - uT * 26.0), 10.0);
            float core = exp(-y * y * 45.0);
            c = mix(vHead, vBody, smoothstep(0.0, 0.25, a));
            c = mix(c, vec3(max(vBody.r, max(vBody.g, vBody.b))), knot * 0.5);
            k = body * (0.7 + knot * 1.2) + core * 0.6 + exp(-y * y * 3.5) * 0.25;
          }
          #ifdef RICH
          {
            // the detail a closer look finds in it (normal mode only):
            // flow turbulence: three octaves of noise fixed to the air each piece was laid in,
            // churning with time, eating the edges into wisps and filling the halo with filaments
            vec2 fq = vec2(s * 26.0 + y * 1.3, y * 2.6 - a * 5.0 + uT * 1.7);
            float fb = vn(fq) * 0.55 + vn(fq * 2.1 + 3.7) * 0.3 + vn(fq * 4.3 + 9.1) * 0.15;
            float wisps = smoothstep(0.52, 0.86, fb) * exp(-y * y * 1.6) * (1.0 - a) * 0.45;
            // two strands of light twisting round each other down the trail, tightening at the nozzle
            float ph = s * 44.0 - uT * 7.0;
            float amp = 0.16 + a * 0.3;
            float st1 = exp(-pow((y - amp * sin(ph)) * 16.0, 2.0));
            float st2 = exp(-pow((y + amp * sin(ph)) * 16.0, 2.0));
            float front = 0.5 + 0.5 * cos(ph);
            float strands = (st1 * front + st2 * (1.0 - front) * 0.7) * (1.0 - smoothstep(0.0, 0.75, a));
            // a fine glitter of sparks caught in it
            float gl = step(0.975, h21(floor(vec2(s * 240.0, y * 9.0)) + floor(uT * 18.0))) * exp(-y * y * 3.0) * (1.0 - a);
            // a bright rim where its body meets the air (a hard light edge)
            float rim = exp(-pow((abs(y) - (0.34 + a * 0.18)) * 12.0, 2.0)) * (1.0 - a) * 0.3;
            float peak = max(c.r, max(c.g, c.b));
            vec3 hotc = mix(c, vec3(peak), 0.55);
            if (K > 2.5 && K < 3.5) {
              // fire: a blue-white burner core at the nozzle, sparks of soot glowing orange, licks of
              // flame breaking off its sides
              float bc = exp(-y * y * 26.0) * (1.0 - smoothstep(0.0, 0.16, a));
              c = mix(c, vec3(0.9, 1.4, 3.0), bc * 0.7);
              k += bc * 0.8 + gl * 0.6;
              k *= 0.85 + 0.35 * fb;
            } else if (K > 0.5 && K < 1.5) {
              // lightning: a third strand jumping about, and crackle round it
              float tt = floor(uT * 30.0);
              float y2 = (vn(vec2(s * 70.0, tt * 3.1)) - 0.5) * 1.6;
              float arc = exp(-pow((y - y2) * 20.0, 2.0)) * step(0.45, h21(vec2(tt, floor(s * 30.0))));
              c = mix(c, vec3(2.8, 3.0, 3.3), arc * 0.6);
              k += arc * 0.9 + gl * 0.8;
            } else if (K > 3.5 && K < 4.5) {
              // neon: a faint outer glow tube and flicker
              k += exp(-y * y * 1.2) * 0.12 * (0.85 + 0.15 * sin(uT * 60.0 + s * 9.0));
            } else if (K > 6.5 && K < 7.5) {
              // void: lines spiralling inward through the hollow
              float sp = pow(0.5 + 0.5 * sin(y * 9.0 + s * 60.0 - uT * 9.0), 12.0) * exp(-y * y * 2.0) * (1.0 - a);
              c = mix(c, vHead, sp * 0.5);
              k += sp * 0.45 + wisps * 0.6;
            } else if (K > 5.5 && K < 6.5) {
              // ooze: bubbles rising through it
              vec2 bq = vec2(s * 40.0, y * 3.0 + uT * 1.5);
              vec2 bi = floor(bq);
              vec2 bf = fract(bq) - 0.5;
              float br = 0.18 + 0.15 * h21(bi);
              float bub = exp(-pow((length(bf) - br) * 18.0, 2.0)) * step(0.55, h21(bi + 7.0)) * (1.0 - a);
              k += bub * 0.7;
            } else if (K > 7.5 && K < 8.5) {
              // pixels: a scanline over the blocks
              k *= 0.8 + 0.2 * step(0.5, fract(y * 6.0 + uT * 2.0));
            } else {
              // energy, rainbow, frost, plasma: the twisting strands, the wisps, the rim, the glitter.
              // (white-hot only right at the nozzle: past it the trail's own colour carries it, so the
              // detail reads instead of blooming out to white)
              bool bands = K > 1.5 && K < 2.5;
              vec3 sc = bands ? hotc : mix(vBody, vHead, 0.3) * 1.2;
              if (!bands) c = mix(c, vBody, smoothstep(0.03, 0.2, a) * 0.6);
              c = mix(c, sc, strands * 0.5);
              k = k * 0.74 + strands * 0.45 + wisps * 0.85 + gl * 0.8 + rim;
              k *= 0.86 + 0.28 * fb;
            }
          }
          #endif
          k *= fade;
          gl_FragColor = vec4(bbRich(c) * k, k);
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
