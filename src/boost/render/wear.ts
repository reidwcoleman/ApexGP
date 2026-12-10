import * as THREE from 'three';
import { ARENA } from '../sim/arena.ts';

/**
 * The pitch remembers what drove over it: a map over the turf (8 cm a texel, 13 on integrated GPUs) that the wheels and the
 * ball write into every frame and that fades on its own.
 *   r  a slide's scuff: the turf torn and smeared where a tyre went sideways (fades over ~75 s)
 *   g  trampled: blades laid flat by a tyre or the ball rolling over them (stand back up over ~16 s)
 *   ba the way they were laid, times g (so it fades with them)
 * The mown surface and the grass blades both read it. Off in Chromebook mode (no map is drawn and
 * the shaders skip the lookup on a uniform branch).
 */

/** strokes written per frame: 8 cars × 4 wheels, the ball, a boost blast each for 3 cars */
const N = 40;

/** sampled by the arena shaders (a 1×1 blank until the map exists) */
export const uWear = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) as THREE.Texture };
export const uWearOn = { value: 0 };
uWear.value.needsUpdate = true;

/** the map's coordinate for a sim (x, y), in the shaders: P / WEAR_SPAN + 0.5 */
export const WEAR_SPAN = [ARENA.X * 2, ARENA.Y * 2] as const;

export interface Stroke {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** half width, cm */
  hw: number;
  /** 0…1 scuff */
  skid: number;
  /** 0…1 trampled */
  flat: number;
}

export class Wear {
  private rt: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private cur = 0;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private segA = Array.from({ length: N }, () => new THREE.Vector4());
  private segB = Array.from({ length: N }, () => new THREE.Vector4());
  private n = 0;
  private quiet = 0;
  /** the pitch is under snow (Frostpeak) */
  snow = false;
  /** the union of this frame's strokes (sim cm): pixels outside it only fade */
  private box = new THREE.Vector4();

  constructor(quality: number) {
    const [W, H] = quality >= 2 ? [1024, 1280] : [640, 800];
    const mk = () =>
      new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    this.rt = [mk(), mk()];
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uPrev: { value: null },
        uDecay: { value: new THREE.Vector2(1, 1) },
        uA: { value: this.segA },
        uB: { value: this.segB },
        uN: { value: 0 },
        uSpan: { value: new THREE.Vector2(...WEAR_SPAN) },
        uBox: { value: this.box },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D uPrev; uniform vec2 uDecay; uniform vec4 uA[${N}]; uniform vec4 uB[${N}]; uniform int uN; uniform vec2 uSpan; uniform vec4 uBox;
        varying vec2 vUv;
        float h(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
        void main(){
          vec4 o = texture2D(uPrev, vUv);
          o.r *= uDecay.x;
          o.gba *= uDecay.y;
          vec2 P = (vUv - 0.5) * uSpan;
          if (uN == 0 || P.x < uBox.x || P.y < uBox.y || P.x > uBox.z || P.y > uBox.w) { gl_FragColor = o; return; }
          for (int i = 0; i < ${N}; i++) {
            if (i >= uN) break;
            vec4 a = uA[i];
            vec4 b = uB[i];
            vec2 ab = b.xy - a.xy;
            float L = max(length(ab), 1e-3);
            vec2 dir = ab / L;
            float s = clamp(dot(P - a.xy, dir) / L, 0.0, 1.0);
            vec2 q = P - (a.xy + ab * s);
            float d = length(q);
            float hw = a.z;
            if (d > hw * 2.3 + 4.0) continue;
            // (round a slide's mark, a wider band of bruised turf: blades pushed over, pale)
            o.r = max(o.r, (1.0 - smoothstep(hw, hw * 2.3, d)) * a.w * 0.16);
            // (a ragged edge: the turf tears unevenly)
            float rag = (h(floor(P / 6.0)) - 0.5) * hw * 0.45 * step(0.05, a.w);
            float m = 1.0 - smoothstep(hw * 0.55, hw + 2.0, d + rag);
            // the tread: ribs running along the mark, and the scuff in streaks along the way it slid
            // (long grooves dragged through the turf, not dashes)
            float across = dot(q, vec2(-dir.y, dir.x)) / hw;
            float rib = 0.75 + 0.25 * sin(across * 9.0);
            float along = dot(P, dir);
            float pt = 0.6 + 0.4 * h(vec2(floor(across * 5.0 + 9.0), floor(along / 160.0)));
            o.r = max(o.r, m * a.w * mix(1.0, rib * pt, 0.45));
            float f = m * b.z;
            o.g = max(o.g, f);
            o.ba = mix(o.ba, dir * o.g, f);
          }
          gl_FragColor = o;
        }`,
      depthTest: false,
      depthWrite: false,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    q.frustumCulled = false;
    this.scene.add(q);
  }

  add(s: Stroke): void {
    if (this.n >= N || (s.skid < 0.02 && s.flat < 0.02)) return;
    // (a stroke off the turf, up a ramp or in a goal, writes nothing worth seeing)
    if (Math.abs(s.bx) > ARENA.X || Math.abs(s.by) > ARENA.Y) return;
    const b = this.box;
    const e = s.hw * 2.3 + 8;
    if (this.n === 0) b.set(Infinity, Infinity, -Infinity, -Infinity);
    b.set(Math.min(b.x, s.ax - e, s.bx - e), Math.min(b.y, s.ay - e, s.by - e), Math.max(b.z, s.ax + e, s.bx + e), Math.max(b.w, s.ay + e, s.by + e));
    this.segA[this.n].set(s.ax, s.ay, s.hw, s.skid);
    this.segB[this.n].set(s.bx, s.by, s.flat, 0);
    this.n++;
  }

  /** wipe it (a new match, a new arena) */
  clear(r: THREE.WebGLRenderer): void {
    const was = r.getRenderTarget();
    const cc = r.getClearColor(new THREE.Color());
    const ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    for (const t of this.rt) {
      r.setRenderTarget(t);
      r.clear(true, false, false);
    }
    r.setRenderTarget(was);
    r.setClearColor(cc, ca);
    uWear.value = this.rt[this.cur].texture;
    this.quiet = 99;
  }

  update(r: THREE.WebGLRenderer, dt: number): void {
    uWearOn.value = 1;
    // nothing written for a while and everything has faded: skip the pass
    this.quiet = this.n > 0 ? 0 : this.quiet + dt;
    if (this.quiet > 60) {
      uWear.value = this.rt[this.cur].texture;
      return;
    }
    const u = this.mat.uniforms;
    u.uPrev.value = this.rt[this.cur].texture;
    // (snow doesn't stand back up: ruts there stay till the falling snow fills them)
    u.uDecay.value.set(Math.exp(-dt / (this.snow ? 150 : 75)), Math.exp(-dt / (this.snow ? 90 : 16)));
    u.uN.value = this.n;
    this.cur ^= 1;
    const was = r.getRenderTarget();
    r.setRenderTarget(this.rt[this.cur]);
    r.render(this.scene, this.cam);
    r.setRenderTarget(was);
    uWear.value = this.rt[this.cur].texture;
    this.n = 0;
  }
}
