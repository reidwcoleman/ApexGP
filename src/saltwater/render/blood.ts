import * as THREE from 'three';
import { L, L_GLSL, SHADOW_GLSL, LITE } from '../lite/lite';

/**
 * Blood on the world: one instanced mesh of up to 1400 decals (pools, sprays, bursts, runs down walls, drips, tyre
 * prints). Each cell of the atlas is a height field, and a decal is whatever stands above a level that sinks with its
 * age: a pool creeps outwards in lobes, a run trickles down the wall. Thick in the middle, wet and glossy with a raised
 * lip while it's fresh, brown and dull once it has dried. Nothing is updated per decal per frame: the shader has the time.
 */

const MAX = LITE ? 1100 : 2600;
/** seconds until one has faded away */
const LIFE = 190;
export type Splat = 'pool' | 'spray' | 'burst' | 'run' | 'drops' | 'tread';
const CELLS: Record<Splat, number[]> = { pool: [0, 1, 2, 3], spray: [4, 5, 6, 7], burst: [8, 9, 10, 11], run: [12, 13], drops: [14], tread: [15] };

function rand(seed: number) {
  let s = seed * 48271 + 11;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** the atlas: 4 x 4 cells of soft heights (white = high) */
function atlas(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S * 4;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, S * 4, S * 4);
  g.globalCompositeOperation = 'lighter';
  const blob = (x: number, y: number, r: number, k = 1, sx = 1, sy = 1, a = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(sx, sy);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, `rgba(255,255,255,${k})`);
    gr.addColorStop(0.45, `rgba(255,255,255,${k * 0.62})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  for (let n = 0; n < 16; n++) {
    const r = rand(n + 5);
    g.save();
    g.beginPath();
    g.rect((n % 4) * S + 2, Math.floor(n / 4) * S + 2, S - 4, S - 4);
    g.clip();
    g.translate((n % 4) * S + S / 2, Math.floor(n / 4) * S + S / 2);
    if (n < 4) {
      // a pool: lobes round a deep middle
      blob(0, 0, 100, 0.55);
      for (let k = 0; k < 9; k++) {
        const a = r() * Math.PI * 2, d = 18 + r() * 44;
        blob(Math.cos(a) * d, Math.sin(a) * d, 26 + r() * 34, 0.34);
      }
      for (let k = 0; k < 10; k++) {
        const a = r() * Math.PI * 2, d = 84 + r() * 30;
        blob(Math.cos(a) * d, Math.sin(a) * d, 4 + r() * 7, 0.9);
      }
    } else if (n < 8) {
      // thrown along +x: a head, then streaks and drops thinning out
      blob(-78, 0, 40, 0.8, 1.2, 1);
      for (let k = 0; k < 46; k++) {
        const d = Math.pow(r(), 0.8) * 190, a = (r() - 0.5) * (0.75 - d * 0.0016);
        const w = Math.max(2.5, (1 - d / 210) * 15 * (0.35 + r()));
        blob(-84 + Math.cos(a) * d, Math.sin(a) * d * 1.1, w, 0.95, 1.6 + r() * 2.4, 0.8, a);
      }
    } else if (n < 12) {
      // a burst: a ragged middle, spokes every way, drops flung off their ends
      for (let k = 0; k < 8; k++) blob((r() - 0.5) * 34, (r() - 0.5) * 34, 20 + r() * 22, 0.5);
      for (let k = 0; k < 26; k++) {
        const a = r() * Math.PI * 2, L = 34 + r() * 76;
        for (let t = 0.2; t < 1; t += 0.14) blob(Math.cos(a) * L * t, Math.sin(a) * L * t, Math.max(2.4, 9 * (1 - t)), 0.75, 1.8, 0.8, a);
        blob(Math.cos(a) * L * 1.06, Math.sin(a) * L * 1.06, 3 + r() * 5, 1);
      }
    } else if (n < 14) {
      // runs: a smear at the top (canvas up = the wall's up), trickles below it, lower = later
      for (let k = 0; k < 9; k++) blob((r() - 0.5) * 120, -88 + (r() - 0.5) * 26, 14 + r() * 16, 0.6);
      for (let k = 0; k < 9; k++) {
        let x = (r() - 0.5) * 150;
        const L = 70 + r() * 130, w = 3 + r() * 3.5;
        for (let y = 0; y < L; y += 3) {
          x += (r() - 0.5) * 1.3;
          blob(x, -92 + y, w * (1 - (y / L) * 0.25), 0.62 * (1 - (y / 215) * 0.72));
        }
        blob(x, -92 + L, w * 1.7, 0.5 * (1 - (L / 215) * 0.7));
      }
    } else if (n === 14) {
      for (let k = 0; k < 34; k++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 108;
        blob(Math.cos(a) * d, Math.sin(a) * d, 3 + r() * r() * 15, 1);
      }
    } else {
      // a tyre's print, along +x
      for (let x = -120; x < 120; x += 17) for (const y of [-30, -10, 10, 30]) if (r() > 0.16) blob(x + (Math.abs(y) > 20 ? 7 : 0), y, 9, 0.5 + r() * 0.5, 1.1, 0.9, 0.4 * Math.sign(y));
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Pv = new THREE.Vector3(), Sv = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

export class Blood {
  readonly mesh: THREE.InstancedMesh;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  private next = 0;
  private used = 0;
  private now = 0;
  private uNow = { value: 0 };
  /** waiting for the drops to land */
  private later: { at: number; go: () => void }[] = [];

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    geo.setAttribute('aDec', this.a);
    geo.setAttribute('aLook', this.b);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 1.1 });
    const tex = { value: atlas() };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tBlood: tex, uNow: this.uNow });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec4 aDec; attribute vec2 aLook;
varying vec2 vB; varying vec4 vDec; varying vec2 vLook;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vB = (vec2(aDec.x, 3.0 - aDec.y) + clamp(uv, 0.01, 0.99)) / 4.0; vDec = aDec; vLook = aLook;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tBlood; uniform float uNow;
varying vec2 vB; varying vec4 vDec; varying vec2 vLook;
float gWet; float gH; float gLip;`)
        .replace('#include <map_fragment>', `
{
  float h = texture2D(tBlood, vB).r;
  float age = max(0.0, uNow - vDec.z);
  float g = vDec.w > 0.0 ? clamp(age / vDec.w, 0.0, 1.0) : 1.0;
  g = 1.0 - (1.0 - g) * (1.0 - g);
  float lv = mix(0.97, 0.17, g);
  float e = max(fwidth(h), 0.012);
  float a = smoothstep(lv - e, lv + e, h);
  if (a < 0.01) discard;
  gH = clamp((h - lv) / 0.5, 0.0, 1.0);
  gLip = 1.0 - smoothstep(0.0, 0.22, h - lv);
  gWet = (1.0 - smoothstep(25.0, 95.0, age)) * vLook.x;
  vec3 fresh = mix(vec3(0.165, 0.0045, 0.006), vec3(0.042, 0.0008, 0.0016), smoothstep(0.0, 0.55, gH));
  vec3 dry = mix(vec3(0.10, 0.014, 0.010), vec3(0.045, 0.006, 0.005), gH);
  diffuseColor.rgb = mix(dry, fresh, 0.25 + 0.75 * gWet);
  diffuseColor.a = a * mix(0.68, 0.97, smoothstep(0.0, 0.22, gH)) * vLook.y * (1.0 - smoothstep(${(LIFE - 25).toFixed(1)}, ${LIFE.toFixed(1)}, age));
}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.6, 0.085, gWet * smoothstep(0.0, 0.12, gH + 0.06));')
        .replace('#include <normal_fragment_maps>', `
{
  // the meniscus: it stands proud of the ground and curls over at the edge
  vec2 dh = vec2(dFdx(gH), dFdy(gH)) * (0.012 + 0.02 * gLip) * gWet;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2);
  normal = normalize(abs(det) * normal - gr);
}`);
    };
    mat.customProgramCacheKey = () => 'sw-blood-1';
    // the light renderer draws it with this instead
    mat.userData.twin = () =>
      new THREE.ShaderMaterial({
        uniforms: { ...L, tBlood: tex, uNow: this.uNow },
        vertexShader: `${L_GLSL}
attribute vec4 aDec; attribute vec2 aLook;
varying vec2 vB; varying vec4 vDec; varying vec2 vLook; varying vec3 vLit;
${SHADOW_GLSL}
void main() {
  vB = (vec2(aDec.x, 3.0 - aDec.y) + clamp(uv, 0.01, 0.99)) / 4.0; vDec = aDec; vLook = aLook;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vLit = uSun * max(dot(n, uSunDir), 0.0) * liteSun(w.xyz) + mix(uDown, uUp, n.y * 0.5 + 0.5);
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
        fragmentShader: `uniform sampler2D tBlood; uniform float uNow;
varying vec2 vB; varying vec4 vDec; varying vec2 vLook; varying vec3 vLit;
void main() {
  float h = texture2D(tBlood, vB).r, age = max(0.0, uNow - vDec.z);
  float g = vDec.w > 0.0 ? clamp(age / vDec.w, 0.0, 1.0) : 1.0;
  g = 1.0 - (1.0 - g) * (1.0 - g);
  float lv = mix(0.97, 0.17, g), e = max(fwidth(h), 0.012), a = smoothstep(lv - e, lv + e, h);
  if (a < 0.01) discard;
  float H = clamp((h - lv) / 0.5, 0.0, 1.0), wet = (1.0 - smoothstep(25.0, 95.0, age)) * vLook.x;
  vec3 c = mix(mix(vec3(0.10, 0.014, 0.010), vec3(0.045, 0.006, 0.005), H), mix(vec3(0.165, 0.0045, 0.006), vec3(0.042, 0.0008, 0.0016), smoothstep(0.0, 0.55, H)), 0.25 + 0.75 * wet);
  gl_FragColor = vec4(c * vLit + vec3(0.02) * wet * H * vLit, a * 0.95 * vLook.y * (1.0 - smoothstep(${(LIFE - 25).toFixed(1)}, ${LIFE.toFixed(1)}, age)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.count = 1;
    this.mesh.setMatrixAt(0, M.makeScale(0.001, 0.001, 0.001).setPosition(0, -50, 0)); // (so it is compiled behind the loading screen)
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  private put(kind: Splat, size: number, sy: number, grow: number, wet: number, alpha: number) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.used = Math.min(MAX, this.used + 1);
    const cells = CELLS[kind], c = cells[Math.floor(Math.random() * cells.length)];
    M.compose(Pv, Q, Sv.set(size, sy, 1));
    this.mesh.setMatrixAt(i, M);
    this.a.setXYZW(i, c % 4, Math.floor(c / 4), this.now, grow);
    this.b.setXY(i, wet, alpha);
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.addUpdateRange(i * 16, 16);
    this.a.addUpdateRange(i * 4, 4);
    this.b.addUpdateRange(i * 2, 2);
    this.mesh.instanceMatrix.needsUpdate = this.a.needsUpdate = this.b.needsUpdate = true;
  }

  private lift = 0;
  /** on the ground at (x, y, z); a spray or a tyre print points along (dx, dz) */
  floor(kind: Splat, x: number, y: number, z: number, size: number, o: { dx?: number; dz?: number; grow?: number; wet?: number; alpha?: number; stretch?: number } = {}) {
    if (o.dx !== undefined && Math.hypot(o.dx, o.dz!) > 1e-4) X.set(o.dx, 0, o.dz!).normalize();
    else {
      const a = Math.random() * Math.PI * 2;
      X.set(Math.cos(a), 0, Math.sin(a));
    }
    Z.set(0, 1, 0);
    Y.crossVectors(Z, X);
    Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    this.lift = (this.lift + 1) % 8;
    Pv.set(x, y + 0.012 + this.lift * 0.0012, z);
    this.put(kind, size * (o.stretch ?? 1), size, o.grow ?? 0.12, o.wet ?? 1, o.alpha ?? 1);
  }

  /** on a wall at p, facing n; roll turns it (0 = its own way up) */
  wall(kind: Splat, p: THREE.Vector3, nx: number, nz: number, size: number, o: { grow?: number; roll?: number; alpha?: number } = {}) {
    Z.set(nx, 0, nz).normalize();
    Y.set(0, 1, 0);
    X.crossVectors(Y, Z);
    Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    if (o.roll) Q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), o.roll));
    this.lift = (this.lift + 1) % 8;
    Pv.copy(p).addScaledVector(Z, 0.02 + this.lift * 0.002);
    this.put(kind, size, size, o.grow ?? 0.12, 1, o.alpha ?? 1);
  }

  /** do this in t seconds (a drop lands) */
  after(t: number, go: () => void) {
    if (this.later.length < 260) this.later.push({ at: this.now + t, go });
  }

  update(dt: number) {
    this.now += dt;
    this.uNow.value = this.now;
    for (let i = this.later.length - 1; i >= 0; i--) {
      if (this.later[i].at > this.now) continue;
      const { go } = this.later[i];
      this.later[i] = this.later[this.later.length - 1];
      this.later.pop();
      go();
    }
  }

  clear() {
    this.used = this.next = 0;
    this.mesh.count = 0;
    this.later.length = 0;
  }
}

/** blood on the lens: splashes that hit the glass, slide and clear */
export class Lens {
  private el: HTMLDivElement;
  private urls: string[] = [];
  private n = 0;
  constructor() {
    const css = document.createElement('style');
    css.textContent = `
#sw-lens { position: fixed; inset: 0; overflow: hidden; pointer-events: none; z-index: 8; }
#sw-lens i { position: absolute; background-size: 100% 100%; animation: swlens 3.6s ease-in forwards; will-change: transform, opacity; }
@keyframes swlens { 0% { opacity: 0; transform: rotate(var(--r)) scale(.7); } 3% { opacity: var(--o); transform: rotate(var(--r)) scale(1); } 45% { opacity: var(--o); } 100% { opacity: 0; transform: translateY(46px) rotate(var(--r)) scale(1.02); } }
`;
    document.head.appendChild(css);
    this.el = document.createElement('div');
    this.el.id = 'sw-lens';
    document.body.appendChild(this.el);
    for (let k = 0; k < 4; k++) {
      const r = rand(k + 91), c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d')!;
      g.translate(128, 128);
      const drop = (x: number, y: number, R: number) => {
        const gr = g.createRadialGradient(x - R * 0.25, y - R * 0.3, R * 0.05, x, y, R);
        gr.addColorStop(0, 'rgba(190,18,20,.82)');
        gr.addColorStop(0.75, 'rgba(120,4,8,.9)');
        gr.addColorStop(1, 'rgba(70,0,4,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, R, 0, Math.PI * 2);
        g.fill();
      };
      for (let j = 0; j < 7; j++) drop((r() - 0.5) * 50, (r() - 0.5) * 50, 14 + r() * 22);
      for (let j = 0; j < 26; j++) {
        const a = r() * Math.PI * 2, d = 34 + r() * 78;
        drop(Math.cos(a) * d, Math.sin(a) * d, 2.5 + r() * r() * 12);
      }
      for (let j = 0; j < 3; j++) {
        const x = (r() - 0.5) * 70;
        for (let y = 0; y < 60 + r() * 50; y += 4) drop(x, y, 4);
      }
      this.urls.push(`url(${c.toDataURL()})`);
    }
  }
  /** k 0..1: how close it was */
  hit(k: number) {
    const n = Math.round(1 + k * 5);
    for (let i = 0; i < n && this.n < 14; i++) {
      const s = document.createElement('i');
      const w = 70 + Math.random() * 210 * (0.4 + k);
      s.style.cssText = `width:${w}px;height:${w}px;left:${Math.random() * 100}%;top:${Math.random() * 90}%;margin:${-w / 2}px;background-image:${this.urls[Math.floor(Math.random() * 4)]};--r:${Math.random() * 60 - 30}deg;--o:${0.5 + k * 0.4}`;
      this.n++;
      s.addEventListener('animationend', () => {
        s.remove();
        this.n--;
      });
      this.el.appendChild(s);
    }
  }
}
