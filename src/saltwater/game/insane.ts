import * as THREE from 'three';
import type { Game } from './game';
import type { Human } from '../entities/human';
import { Vehicle } from '../entities/vehicle';
import { LITE } from '../lite/lite';
import type { AiDriver } from './traffic';
import type { Arsenal } from './arsenal';
import { insaneGun, nukeMesh, sawMesh, sharkMesh, microMesh, iceMesh, iceMaterial } from './insaneModels';

/**
 * The insane arsenal (X swaps it for the ordinary one; the number keys pick):
 *  1 Judgement    paint a spot, and a beam from orbit comes down on it and follows your aim
 *  2 Pocket Nuke  a fat little bomb with a whole mushroom cloud in it
 *  3 Great White  fires a live shark that goes down the street eating people
 *  4 Twister      a tornado in a can: it wanders about picking up people and cars, and throws them
 *  5 Zeus         lightning that jumps from one to the next
 *  6 Ripper       saw blades that bounce off the walls and take off whatever they pass through
 *  7 Hornet Hive  eighteen little missiles, each after somebody different
 *  8 Absolute Zero freezes people solid (then break them), and the road into an ice rink
 *  9 Inflator     blows people (and cars) up like balloons until they float off and pop
 *  0 Gravity Gun  picks up a car or a person; click again to throw it
 */

export type InsaneId = 'orbital' | 'nuke' | 'shark' | 'twister' | 'zeus' | 'ripper' | 'hive' | 'frost' | 'inflator' | 'gravity';
export const INSANE: InsaneId[] = ['orbital', 'nuke', 'shark', 'twister', 'zeus', 'ripper', 'hive', 'frost', 'inflator', 'gravity'];

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (k: number) => (Math.random() - 0.5) * k;
const UP = V(0, 1, 0);

interface Orbital { at: V3; t: number; group: THREE.Group; rings: THREE.Mesh[]; beams: THREE.Mesh[]; laser: THREE.Mesh; tick: number; boom: number }
interface Nuke { at: V3; t: number; k: number; group: THREE.Group; cap: THREE.Mesh; stem: THREE.Mesh; skirt: THREE.Mesh; shell: THREE.Mesh; mats: THREE.ShaderMaterial[]; done: Set<object>; wave: number; dead: number; rain: number }
interface Shark { group: THREE.Group; jaw: THREE.Object3D; tail: THREE.Object3D; pos: V3; vel: V3; t: number; eaten: number; bite: number; hit: Map<object, number> }
interface Storm { group: THREE.Group; mats: THREE.ShaderMaterial[]; pos: V3; dir: number; t: number; held: Map<object, number> }
interface Blade { group: THREE.Group; pos: V3; vel: V3; t: number; bounces: number; hit: Map<object, number>; wet: number }
interface Bee { mesh: THREE.Group; pos: V3; vel: V3; t: number; seed: number; delay: number; car: Vehicle | null; h: Human | null; jet: { pos: V3 } | null; spot: V3 }
interface Bomb { mesh: THREE.Object3D; pos: V3; vel: V3; kind: 'nuke' | 'twister' }
interface Puff { t: number; h: Human | null; car: Vehicle | null; life: number; y: number; vx: number; vz: number }
interface Thrown { car: Vehicle | null; h: Human | null; t: number; sp: number }

const NOISE = /* glsl */ `
float nh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(nh(i), nh(i + vec3(1,0,0)), f.x), mix(nh(i + vec3(0,1,0)), nh(i + vec3(1,1,0)), f.x), f.y), mix(mix(nh(i + vec3(0,0,1)), nh(i + vec3(1,0,1)), f.x), mix(nh(i + vec3(0,1,1)), nh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p) { return n3(p) * 0.5 + n3(p * 2.1 + 3.7) * 0.28 + n3(p * 4.3 + 9.1) * 0.15 + n3(p * 8.7) * 0.07; }
`;

/** rolling fire that cools into smoke */
function cloudMat(scroll: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uHeat: { value: 1 }, uFade: { value: 1 }, uSeed: { value: Math.random() * 50 }, uDay: { value: 1 } },
    vertexShader: /* glsl */ `
uniform float uT; uniform float uSeed; varying vec3 vP; varying vec3 vN; varying float vD;
${NOISE}
void main() {
  vec3 q = position * 2.3 + vec3(uSeed, uSeed - uT * ${scroll.toFixed(2)}, 0.0);
  // billows: round heads with sharp creases between them
  float b1 = 1.0 - abs(n3(q) * 2.0 - 1.0), b2 = 1.0 - abs(n3(q * 2.3 + 5.0) * 2.0 - 1.0), b3 = 1.0 - abs(n3(q * 5.1 + 2.0) * 2.0 - 1.0);
  float d = 1.0 - (b1 * b1 * 0.55 + b2 * b2 * 0.3 + b3 * b3 * 0.15);
  vD = d;
  vP = position;
  vec3 p = position + normal * (d - 0.55) * 0.62;
  vN = normalize(mat3(modelMatrix) * normalize(normal + (vec3(n3(q + 1.3), n3(q + 7.9), n3(q + 4.4)) - 0.5) * 1.5));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uT; uniform float uHeat; uniform float uFade; uniform float uSeed; uniform float uDay; varying vec3 vP; varying vec3 vN; varying float vD;
${NOISE}
void main() {
  float n = fb(vP * 3.1 + vec3(uSeed, uSeed - uT * ${(scroll * 1.6).toFixed(2)}, 2.0));
  float hot = clamp(uHeat * 1.7 - n * 1.0 - vD * 0.75, 0.0, 1.0);
  float lit = clamp(vN.y * 0.5 + 0.55, 0.15, 1.0);
  float cav = smoothstep(0.22, 0.78, vD);
  vec3 smoke = mix(vec3(0.07, 0.06, 0.055), vec3(0.5, 0.44, 0.385), lit * cav * (0.35 + n * 0.95)) * mix(0.3, 1.0, uDay);
  vec3 fire = mix(vec3(1.4, 0.16, 0.02), vec3(7.0, 3.2, 0.9), hot);
  gl_FragColor = vec4(mix(smoke, fire, smoothstep(0.05, 0.6, hot)), uFade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true,
  });
}

/** a funnel of wind: streaks going round and up */
function stormMat(k: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uFade: { value: 0 }, uDay: { value: 1 } },
    vertexShader: /* glsl */ `
uniform float uT; varying vec2 vU; varying vec3 vN; varying vec3 vV;
void main() {
  vU = uv;
  vec3 p = position;
  float h = uv.y;
  p.x += sin(uT * 1.7 + h * 5.0) * 2.4 * h * h + sin(uT * 3.1 + h * 9.0) * 0.5 * h;
  p.z += cos(uT * 1.4 + h * 4.3) * 2.4 * h * h;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform float uT; uniform float uFade; uniform float uDay; varying vec2 vU; varying vec3 vN; varying vec3 vV;
${NOISE}
void main() {
  float a = vU.x * 6.2831853;
  float sp = uT * ${(k * 5).toFixed(2)} + vU.y * 7.0;
  vec3 c = vec3(cos(a + sp), sin(a + sp), 0.0);
  float n = fb(vec3(c.xy * 2.2, vU.y * 9.0 - uT * 1.5)) * 0.65 + fb(vec3(c.xy * 5.0, vU.y * 22.0 - uT * 3.0)) * 0.45;
  float edge = abs(dot(vN, vV));
  float al = smoothstep(0.3, 0.78, n) * (0.35 + 0.65 * edge) * smoothstep(0.0, 0.05, vU.y) * (1.0 - smoothstep(0.78, 1.0, vU.y));
  vec3 col = mix(vec3(0.2, 0.18, 0.155), vec3(0.66, 0.62, 0.56), n) * mix(0.22, 1.0, uDay);
  gl_FragColor = vec4(col, al * uFade * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

const add = (r: number, g: number, b: number, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });

/** bolts of light: jagged ribbons that face the camera, all in one mesh, redrawn while any of them live */
class Bolts {
  readonly mesh: THREE.Mesh;
  private list: { a: V3; b: V3; col: THREE.Color; t: number; life: number; w: number; jag: number; seed: number }[] = [];
  private pos: Float32Array;
  private col: Float32Array;
  private side: Float32Array;
  private static N = 4200;
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(Bolts.N * 3);
    this.col = new Float32Array(Bolts.N * 3);
    this.side = new Float32Array(Bolts.N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSide', new THREE.BufferAttribute(this.side, 1).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i + 3 < Bolts.N; i += 2) idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    g.setIndex(idx);
    g.setDrawRange(0, 3);
    const m = new THREE.ShaderMaterial({
      vertexShader: 'attribute vec3 color; attribute float aSide; varying vec3 vC; varying float vS; void main() { vC = color; vS = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vC; varying float vS; void main() { float k = 1.0 - abs(vS); gl_FragColor = vec4(vC * (pow(k, 2.5) * 1.1 + smoothstep(0.72, 0.95, k) * 5.0), 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
  }
  add(a: V3, b: V3, col: THREE.Color, w = 0.14, life = 0.16, jag = 0.12) {
    if (this.list.length < 70) this.list.push({ a: a.clone(), b: b.clone(), col: col.clone(), t: 0, life, w, jag, seed: Math.random() * 99 });
  }
  update(dt: number, cam: V3) {
    let n = 0;
    const d = V(), s = V(), p = V(), o1 = V(), o2 = V();
    const strand = (a: V3, b: V3, col: THREE.Color, w: number, jag: number, k: number) => {
      d.copy(b).sub(a);
      const L = d.length();
      const segs = Math.max(2, Math.min(26, Math.round(L * 1.4)));
      if ((n + segs + 2) * 2 > Bolts.N) return;
      o1.crossVectors(d, UP);
      if (o1.lengthSq() < 1e-4) o1.set(1, 0, 0);
      o1.normalize();
      o2.crossVectors(d, o1).normalize();
      const put = (q: V3, c: number) => {
        s.crossVectors(d, p.copy(cam).sub(q)).normalize().multiplyScalar(w);
        for (const e of [-1, 1]) {
          const i = n * 2 + (e > 0 ? 1 : 0);
          this.pos.set([q.x + s.x * e, q.y + s.y * e, q.z + s.z * e], i * 3);
          this.col.set([col.r * c, col.g * c, col.b * c], i * 3);
          this.side[i] = e;
        }
        n++;
      };
      const q = V();
      put(q.copy(a), 0);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, env = Math.sin(t * Math.PI) ** 0.5 * L * jag;
        q.copy(a).addScaledVector(d, t).addScaledVector(o1, rnd(env)).addScaledVector(o2, rnd(env));
        put(q, k);
      }
      put(q.copy(b), 0);
    };
    for (let i = this.list.length - 1; i >= 0; i--) {
      const l = this.list[i];
      l.t += dt;
      if (l.t > l.life) {
        this.list.splice(i, 1);
        continue;
      }
      const k = 1 - l.t / l.life;
      strand(l.a, l.b, l.col, l.w, l.jag, k);
      if (l.jag > 0.02) {
        strand(l.a, l.b, l.col, l.w * 0.45, l.jag * 1.8, k * 0.6);
        // a fork that goes nowhere
        const m = l.a.clone().lerp(l.b, 0.3 + Math.random() * 0.4);
        strand(m, m.clone().add(V(rnd(3), rnd(3), rnd(3))), l.col, l.w * 0.4, l.jag * 2, k * 0.5);
      }
    }
    const g = this.mesh.geometry;
    g.setDrawRange(0, Math.max(0, (n - 1) * 6));
    this.mesh.visible = n > 0;
    if (n) for (const a of ['position', 'color', 'aSide']) g.attributes[a].needsUpdate = true;
  }
}

export class Insane {
  private orbitals: Orbital[] = [];
  private nukes: Nuke[] = [];
  private sharks: Shark[] = [];
  private storms: Storm[] = [];
  private blades: Blade[] = [];
  private bees: Bee[] = [];
  private bombs: Bomb[] = [];
  private puffs: Puff[] = [];
  private thrown: Thrown[] = [];
  /** how frozen each person is, and how long they have been solid */
  private cold = new Map<Human, { k: number; t: number; life: number }>();
  private ice: { x: number; z: number; r: number; t: number; mesh: THREE.Mesh }[] = [];
  private scorch: THREE.Mesh[] = [];
  private scorchMat: THREE.MeshBasicMaterial;
  private iceMat: THREE.MeshStandardMaterial;
  readonly bolts: Bolts;
  private held: { car: Vehicle | null; h: Human | null; d: number; t: number } | null = null;
  private flash: HTMLDivElement;
  private flashK = 0;
  private hum = 0;
  private spin = 0;
  private coneGeo: THREE.BufferGeometry;
  private ballGeo = new THREE.IcosahedronGeometry(1, 24);
  private capGeo: THREE.BufferGeometry;
  private stemGeo: THREE.BufferGeometry;

  constructor(private g: Game, private a: Arsenal) {
    this.bolts = new Bolts(g.d.scene);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(10,8,7,.8)');
    gr.addColorStop(0.42, 'rgba(16,13,10,.62)');
    gr.addColorStop(1, 'rgba(16,13,10,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 60; k++) {
      const a = Math.random() * 6.28, r0 = 24 + Math.random() * 20, r1 = r0 + 8 + Math.random() * 26;
      x.strokeStyle = `rgba(8,7,6,${0.2 + Math.random() * 0.4})`;
      x.lineWidth = 1 + Math.random() * 4;
      x.beginPath();
      x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
      x.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1);
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.scorchMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.iceMat = new THREE.MeshStandardMaterial({ color: 0xbfe4f5, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, envMapIntensity: 1.6 });
    this.flash = document.createElement('div');
    this.flash.style.cssText = 'position:fixed;inset:0;background:#fffaf0;opacity:0;pointer-events:none;z-index:9';
    document.body.appendChild(this.flash);
    // the funnel: narrow at the foot, wide and bent at the top
    const prof: THREE.Vector2[] = [];
    for (let k = 0; k <= 26; k++) prof.push(new THREE.Vector2(1.1 + Math.pow(k / 26, 1.7) * 12, (k / 26) * 46));
    this.coneGeo = new THREE.LatheGeometry(prof, 48);
    this.capGeo = new THREE.TorusGeometry(0.62, 0.46, 40, 80).rotateX(Math.PI / 2);
    this.stemGeo = new THREE.CylinderGeometry(0.42, 0.34, 2, 48, 48, true);
  }

  gun(id: InsaneId) {
    return insaneGun(id);
  }

  /** meshes to compile up front */
  warmables(): THREE.Object3D[] {
    return [...INSANE.map((i) => insaneGun(i)), nukeMesh(), sawMesh(), sharkMesh().group, microMesh(), iceMesh(), new THREE.Mesh(this.ballGeo, cloudMat(0.6)), new THREE.Mesh(this.coneGeo, stormMat(1)), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.scorchMat), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.iceMat), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), add(1, 1, 1))];
  }

  private floor(x: number, z: number) {
    const y = this.g.groundY(x, z);
    return y < -2 ? -0.7 : Math.max(y, this.g.kerbY(x, z));
  }
  private day() {
    return 1 - this.g.d.sky.night * 0.9;
  }
  private crime(h: Human | null, at: V3) {
    const g = this.g;
    g.police.crime(h && g.police.officers.includes(h) ? 0.8 : 0.4, at);
  }
  private shake(k: number) {
    this.g.shake = Math.max(this.g.shake, k);
  }
  private near(at: V3, r: number, dead = false): Human[] {
    if (r < 30) this.g.peds.wakeNear(at.x, at.z, Math.min(r, 16), 6);
    return this.a.targets().filter((h) => !h.gibbed && (dead || h.alive) && h.visible !== false && Math.abs(h.pos.x - at.x) < r && Math.abs(h.pos.z - at.z) < r && Math.hypot(h.pos.x - at.x, h.pos.z - at.z) < r);
  }
  private loose(v: Vehicle, t = 5) {
    if (v.driver === 'ai' && v.ai) (v.ai as AiDriver).loose = t;
  }
  private mark(x: number, z: number, r: number) {
    const y = this.floor(x, z);
    if (y < -0.5) return;
    const m = this.scorch.length > 26 ? this.scorch.shift()! : new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.scorchMat);
    m.position.set(x, y + 0.016 + Math.random() * 0.01, z);
    m.rotation.y = Math.random() * 6;
    m.scale.setScalar(r * 2);
    if (!m.parent) this.g.d.scene.add(m);
    this.scorch.push(m);
  }

  /** where the crosshair is on the world */
  aimPoint(max = 260): V3 {
    const cam = this.g.d.camera;
    const dir = V(0, 0, -1).applyQuaternion(cam.quaternion), o = cam.position.clone();
    const skip = Math.max(0, this.g.player.pos.clone().sub(o).dot(dir));
    o.addScaledVector(dir, skip);
    let t = max;
    const L = Math.hypot(dir.x, dir.z) || 1e-6;
    const hit = this.g.d.city.collide.ray(o.x, o.y, o.z, dir.x / L, dir.y / L, dir.z / L, t * L, (b) => b.kind === 'soft' || b.kind === 'breakable');
    if (hit.t < Infinity) t = hit.t / L;
    if (dir.y < 0) t = Math.min(t, -(o.y - 0.02) / dir.y);
    const p = o.addScaledVector(dir, t);
    p.y = Math.max(p.y, this.floor(p.x, p.z));
    return p;
  }

  /** whoever (or whatever car) is nearest the crosshair */
  private pick(from: V3, dir: V3, range: number, cone: number, cars = true, dead = false): { h: Human | null; car: Vehicle | null; at: V3 } | null {
    let best: { h: Human | null; car: Vehicle | null; at: V3 } | null = null, bs = cone;
    const v = V();
    const test = (p: V3, h: Human | null, car: Vehicle | null, slack: number) => {
      v.copy(p).sub(from);
      const d = v.length();
      if (d > range || d < 0.5) return;
      const ang = Math.acos(THREE.MathUtils.clamp(v.dot(dir) / d, -1, 1)) - Math.atan2(slack, d);
      if (ang < bs && this.g.los(from, p)) {
        bs = ang;
        best = { h, car, at: p.clone() };
      }
    };
    for (const h of this.a.targets()) if (!h.gibbed && (dead || h.alive)) test(h.pos.clone().setY(h.pos.y + (h.rag ? 0.3 : 1.1)), h, null, 0.5);
    if (cars) for (const c of this.g.allVehicles) if (c !== this.g.inCar) test(c.pos.clone().setY(c.pos.y + 0.8), null, c, 1.6);
    return best;
  }

  // =============================================================================== the trigger
  fire(id: InsaneId, dir: V3, muzzle: V3): boolean {
    const g = this.g;
    const vel = (sp: number, up = 0) => dir.clone().multiplyScalar(sp).add(V(0, up, 0));
    if (id === 'orbital') {
      if (this.orbitals.length) return false;
      this.callOrbital(this.aimPoint());
      this.bolts.add(muzzle, this.aimPoint(), new THREE.Color(2, 0.1, 0.1), 0.04, 0.4, 0);
      g.audio.gun('zap', 0.6);
    } else if (id === 'nuke') {
      const mesh = nukeMesh();
      mesh.scale.setScalar(1.3);
      mesh.position.copy(muzzle);
      g.d.scene.add(mesh);
      this.bombs.push({ mesh, pos: muzzle.clone(), vel: vel(52, 8), kind: 'nuke' });
      g.audio.gun('thump', 1);
      g.audio.gun('whoosh', 0.7);
    } else if (id === 'twister') {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 6, 14), new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.4 }));
      mesh.position.copy(muzzle);
      g.d.scene.add(mesh);
      this.bombs.push({ mesh, pos: muzzle.clone(), vel: vel(26, 4), kind: 'twister' });
      g.audio.gun('thump', 0.9);
    } else if (id === 'shark') {
      if (this.sharks.length > 3) this.killShark(0);
      const s = sharkMesh();
      s.group.position.copy(muzzle);
      g.d.scene.add(s.group);
      const v = vel(27);
      v.y = THREE.MathUtils.clamp(v.y, -4, 10);
      this.sharks.push({ ...s, pos: muzzle.clone().addScaledVector(dir, 1.6), vel: v, t: 0, eaten: 0, bite: 0, hit: new Map() });
      g.audio.gun('launch', 0.9);
      g.audio.gun('splash', 1);
      for (let k = 0; k < 3; k++) g.fx.splash(muzzle, 2);
    } else if (id === 'zeus') this.zap(dir, muzzle);
    else if (id === 'ripper') {
      const b = sawMesh(0.36);
      b.position.copy(muzzle);
      g.d.scene.add(b);
      if (this.blades.length > 16) this.dropBlade(0);
      this.blades.push({ group: b, pos: muzzle.clone(), vel: vel(46), t: 0, bounces: 0, hit: new Map(), wet: 0 });
      g.audio.gun('saw', 0.8);
      g.audio.gun('swing', 1);
    } else if (id === 'hive') this.swarm(dir, muzzle);
    else if (id === 'frost') this.chill(dir, muzzle);
    else if (id === 'inflator') {
      const p = this.pick(g.d.camera.position, dir, 60, 0.06);
      const end = p?.at ?? this.aimPoint(60);
      this.bolts.add(muzzle, end, new THREE.Color(1.6, 0.4, 0.9), 0.07, 0.2, 0.01);
      for (let k = 0; k < 10; k++) g.fx.sparkle(end, new THREE.Color(1.4, 0.5, 0.9), 0.2);
      g.audio.gun('reel', 1);
      g.audio.gun('thump', 0.5);
      if (p) this.inflate(p.h, p.car);
    } else if (id === 'gravity') {
      if (this.held) this.throwIt(dir);
      else this.grab(dir);
    }
    return true;
  }

  /** the weapon was put away: whatever it was doing to somebody stops */
  letGo() {
    if (!this.held) return;
    if (this.held.h?.rag) this.held.h.rag.grav = 1;
    this.held = null;
  }

  // =============================================================================== 1 Judgement
  callOrbital(at: V3) {
    const g = this.g;
    const group = new THREE.Group();
    group.position.copy(at);
    const H = 420;
    const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, H, 8, 1, true).translate(0, H / 2, 0), add(6, 0.3, 0.2, 0.9));
    const rings = [14, 10, 6].map((r, k) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r - 0.22, r, 64, 1, 0, Math.PI * (k === 1 ? 2 : 1.6)).rotateX(-Math.PI / 2), add(4, 0.35, 0.2, 0.9));
      m.position.y = 0.12 + k * 0.02;
      return m;
    });
    const beams = [[2.2, 8, 8.6, 9.4, 0.9], [3.6, 1.4, 2.6, 5, 0.5], [6.2, 0.5, 1, 2.4, 0.28], [10, 0.12, 0.25, 0.8, 0.25]].map(([r, cr, cg, cb, o]) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, H, 40, 1, true).translate(0, H / 2, 0), add(cr, cg, cb, o));
      m.visible = false;
      return m;
    });
    group.add(laser, ...rings, ...beams);
    group.traverse((o) => (o.frustumCulled = false));
    group.userData.far = true;
    g.d.scene.add(group);
    this.orbitals.push({ at: at.clone(), t: 0, group, rings, beams, laser, tick: 0, boom: 0 });
  }
  private stepOrbital(o: Orbital, dt: number): boolean {
    const g = this.g;
    o.t += dt;
    const WARN = 1.5, FIRE = 4.2;
    // it goes where you look
    if (this.a.weapon === 'orbital' && !g.inCar) {
      const to = this.aimPoint(), d = to.clone().sub(o.at).setY(0), L = d.length();
      const sp = o.t < WARN ? 40 : 13;
      if (L > 0.1) o.at.addScaledVector(d, Math.min(1, (sp * dt) / L));
    }
    o.at.y = this.floor(o.at.x, o.at.z);
    o.group.position.copy(o.at);
    if (o.t < WARN) {
      const k = o.t / WARN;
      o.rings.forEach((r, i) => {
        r.rotation.y += dt * (i % 2 ? -3 : 2.4) * (1 + k * 3);
        r.scale.setScalar(1.5 - k * 0.8);
      });
      (o.laser.material as THREE.MeshBasicMaterial).opacity = Math.sin(o.t * (20 + k * 60)) > 0 ? 1 : 0.35;
      if (Math.floor(o.t * 7) !== Math.floor((o.t - dt) * 7)) g.audio.gun('click', 0.7, o.at.distanceTo(g.d.camera.position) * 0.3);
      return true;
    }
    const f = o.t - WARN;
    if (f - dt <= 0) {
      o.laser.visible = false;
      o.rings.forEach((r) => (r.visible = false));
      o.beams.forEach((b) => (b.visible = true));
      this.flashK = Math.max(this.flashK, 0.5);
      g.audio.gun('rail', 1, o.at.distanceTo(g.d.camera.position) * 0.2);
      this.a.blast(o.at.clone().setY(o.at.y + 0.5), 11);
    }
    const k = Math.min(1, f / 0.12) * Math.min(1, Math.max(0, (FIRE - f) / 0.5));
    o.beams.forEach((b, i) => b.scale.set(k * (1 + Math.sin(o.t * 50 + i * 2) * 0.07), 1, k * (1 + Math.cos(o.t * 43 + i) * 0.07)));
    this.shake(Math.max(0, 0.75 - o.at.distanceTo(g.player.pos) / 130));
    o.tick -= dt;
    o.boom -= dt;
    if (o.boom <= 0 && f < FIRE - 0.3) {
      o.boom = 0.2;
      g.audio.burst('boom', 0.6, 20 + o.at.distanceTo(g.d.camera.position) * 0.4);
      this.mark(o.at.x + rnd(3), o.at.z + rnd(3), 5 + Math.random() * 3);
    }
    if (o.tick <= 0 && f < FIRE - 0.2) {
      o.tick = 0.07;
      for (const h of this.near(o.at, 7.5, true)) {
        if (h.alive) this.crime(h, g.player.pos);
        h.wounds.char(1);
        g.gore.burst(h, h.pos.clone().sub(o.at).setY(0).normalize().multiplyScalar(9).add(V(0, 7, 0)), 0.9);
      }
      for (const h of this.near(o.at, 13)) this.a.ignite(h);
      for (const v of g.allVehicles) if (v !== g.inCar && v.pos.distanceTo(o.at) < 8) g.extras.blowUp(v);
      if (g.inCar ? g.inCar.pos.distanceTo(o.at) < 6 : g.me.pos.distanceTo(o.at) < 6) g.hurt(14, o.at);
      g.peds.scare(o.at.x, o.at.z, 80);
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.28;
      g.fx.flameJet(o.at.clone().add(V(Math.cos(a) * 3, 0.3, Math.sin(a) * 3)), V(Math.cos(a) * 16, 5 + Math.random() * 9, Math.sin(a) * 16), 1.5);
      if (i < 2) g.fx.sparks(o.at.clone().add(V(Math.cos(a) * 3, 0.3, Math.sin(a) * 3)), 3, V(0, 2, 0));
    }
    if (f < FIRE) return true;
    o.group.removeFromParent();
    return false;
  }

  // =============================================================================== 2 Pocket Nuke (and "boom" in the chat)
  nukeAt(at: V3, k = 1) {
    const g = this.g;
    at = at.clone().setY(Math.max(this.floor(at.x, at.z), -0.5));
    const group = new THREE.Group();
    group.position.copy(at);
    const mats = [cloudMat(0.55), cloudMat(0.9), cloudMat(0.25)];
    const cap = new THREE.Mesh(this.capGeo, mats[0]), stem = new THREE.Mesh(this.stemGeo, mats[1]), skirt = new THREE.Mesh(this.capGeo, mats[2]);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uF: { value: 1 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uF; varying vec3 vN; varying vec3 vV; void main() { float r = pow(1.0 - abs(dot(vN, vV)), 5.0); gl_FragColor = vec4(vec3(1.0, 0.92, 0.8) * r * uF * 1.6, 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    group.add(stem, skirt, cap, shell);
    group.traverse((o) => (o.frustumCulled = false));
    group.userData.far = true;
    g.d.scene.add(group);
    this.nukes.push({ at, t: 0, k, group, cap, stem, skirt, shell, mats, done: new Set(), wave: 0, dead: 0, rain: 0 });
    // the cars at the kerb are real ones from now on, and go with the rest
    for (const i of g.kerbside.within(at.x, at.z, 46 * k).slice(0, LITE ? 4 : 9)) Vehicle.unpark?.(i);
    const d = at.distanceTo(g.d.camera.position);
    this.flashK = Math.max(this.flashK, Math.max(0.35, 1.25 - d / 260));
    g.fx.explode(at.clone().setY(at.y + 2), 3.2 * k);
    g.banks?.onBlast(at, 26);
    g.audio.burst('boom', 1, d * 0.15);
    g.audio.gun('heavy', 1, d * 0.15);
    for (const t of [160, 420, 800]) setTimeout(() => g.audio.burst('boom', 0.9, d * 0.2 + t * 0.05), t);
    this.shake(1.5);
    this.mark(at.x, at.z, 20 * k);
    g.peds.scare(at.x, at.z, 160);
    // the street furniture in the middle of it
    for (const b of g.d.city.collide.near(at.x, at.z, 34 * k)) {
      if (b.kind !== 'breakable' || !b.alive || Math.hypot(b.x - at.x, b.z - at.z) > 32 * k) continue;
      b.alive = false;
      const dx = b.x - at.x, dz = b.z - at.z, dd = Math.hypot(dx, dz) || 1, f = 1 - dd / (34 * k);
      g.d.city.knock(b.ref as Parameters<Game['d']['city']['knock']>[0], new THREE.Vector3((dx / dd) * 26 * f, 8 + 16 * f, (dz / dd) * 26 * f));
    }
    if (this.g.police.watching(at, 220) || d < 200) g.police.crime(1.5, g.player.pos);
  }
  private stepNuke(n: Nuke, dt: number): boolean {
    const g = this.g;
    n.t += dt;
    const t = n.t, k = n.k, R = 105 * k;
    // the cloud: up fast, then slower and slower, rolling outwards
    const rise = 1 - Math.exp(-t * 0.62), puff = 1 - Math.exp(-t * 1.5);
    const h = (6 + rise * 44) * k, r = (7 + puff * 13 + t * 0.8) * k;
    n.cap.position.y = h;
    n.cap.scale.set(r, r * (0.92 - rise * 0.15), r);
    const sr = (3.6 + puff * 3.4 + t * 0.2) * k * 2.2;
    n.stem.position.y = h * 0.5;
    n.stem.scale.set(sr, h * 0.52, sr);
    n.skirt.position.y = 1.5 * k;
    const kr = (5 + (1 - Math.exp(-t * 0.8)) * 19) * k;
    n.skirt.scale.set(kr, (3 + puff * 2.4) * k, kr);
    const LIFE = 13;
    n.mats.forEach((m, i) => {
      m.uniforms.uT.value = t;
      m.uniforms.uHeat.value = Math.max(0, (i === 2 ? 0.75 : 1.25) - t * (i === 2 ? 0.5 : 0.17));
      m.uniforms.uFade.value = Math.min(1, t / 0.15) * (1 - THREE.MathUtils.smoothstep(t, LIFE - 4.5, LIFE));
      m.uniforms.uDay.value = this.day();
    });
    // the wave: everything it passes
    const was = n.wave;
    n.wave = Math.min(R, t * 78);
    n.shell.visible = n.wave < R;
    n.shell.scale.setScalar(Math.max(0.1, n.wave));
    (n.shell.material as THREE.ShaderMaterial).uniforms.uF.value = 1 - n.wave / R;
    if (was < R) {
      for (const p of this.a.targets()) {
        if (n.done.has(p) || p.gibbed) continue;
        const dx = p.pos.x - n.at.x, dz = p.pos.z - n.at.z, d = Math.hypot(dx, dz);
        if (d > n.wave) continue;
        n.done.add(p);
        const u = V(dx / (d || 1), 0, dz / (d || 1)), q = 1 - d / R;
        if (p.alive) this.crime(p, g.player.pos);
        if (p.frozen) p.knock(u.x, u.z, 5, true);
        if (d < 34 * k) {
          n.dead++;
          g.gore.burst(p, u.multiplyScalar(6 + q * 8).add(V(0, 9, 0)), 1);
        }
        else {
          p.knock(u.x, u.z, 4, d < 78 * k);
          p.vel.set(u.x * (8 + q * 26), u.z * (8 + q * 26));
          p.launch(4 + q * 13, 5);
          p.wounds.char(q);
          if (d < 60 * k) this.a.ignite(p);
        }
      }
      for (const v of g.allVehicles) {
        if (n.done.has(v)) continue;
        const dx = v.pos.x - n.at.x, dz = v.pos.z - n.at.z, d = Math.hypot(dx, dz);
        if (d > n.wave) continue;
        n.done.add(v);
        const q = 1 - d / R, ux = dx / (d || 1), uz = dz / (d || 1);
        this.loose(v, 8);
        if (v === g.inCar) {
          if (d < 60 * k) v.rollOver(v.vel.x + ux * q * 16, 3 + q * 7, v.vel.y + uz * q * 16, uz * 4, rnd(3), -ux * 4);
          if (d < 40 * k) v.damage(700 * q);
          continue;
        }
        v.rollOver(v.vel.x + ux * (6 + q * 26), 3 + q * 15, v.vel.y + uz * (6 + q * 26), uz * (3 + q * 5) + rnd(3), rnd(5), -ux * (3 + q * 5) + rnd(3));
        if (d < 42 * k) g.extras.blowUp(v);
        else v.damage(900 * q);
      }
      const me = g.player.pos, dm = Math.hypot(me.x - n.at.x, me.z - n.at.z);
      if (!n.done.has(g) && dm < n.wave && Math.abs(me.y - n.at.y) < 60) {
        n.done.add(g);
        this.shake(Math.max(0.3, 1.6 - dm / 80));
        if (!g.inCar && !g.jets.flying && dm < 70 * k) {
          g.hurt(Math.max(0, 1 - dm / (44 * k)) * 120, n.at);
          if (g.health > 0) {
            g.me.knock(me.x - n.at.x, me.z - n.at.z, 2);
            g.me.launch(3 + (1 - dm / (70 * k)) * 5, 3);
          }
        }
      }
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * 6.28, x = n.at.x + Math.cos(a) * n.wave, z = n.at.z + Math.sin(a) * n.wave;
        if (Math.hypot(x - g.d.camera.position.x, z - g.d.camera.position.z) < 120) g.fx.dust(V(x, this.floor(x, z), z), Math.cos(a) * 46, Math.sin(a) * 46, true);
      }
    }
    // and then it all comes down again
    if (n.dead && t > 1.6 && t < 6.5) {
      n.rain += dt * Math.min(16, 5 + n.dead * 0.6);
      for (; n.rain > 1; n.rain--) {
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 40 * k, p = V(n.at.x + Math.cos(a) * r, 0, n.at.z + Math.sin(a) * r);
        p.y = this.floor(p.x, p.z);
        g.gore.splat(p.x, p.z, 1.2 + Math.random() * 2.6, Math.random() < 0.45 ? 'burst' : Math.random() < 0.5 ? 'pool' : 'spray', a, 0.4 + Math.random() * 2);
        g.gore.gib(p.clone().setY(p.y + 14 + Math.random() * 10), V(rnd(5), -8, rnd(5)), (['meat', 'guts', 'bone', 'rib', 'brain', 'meat'] as const)[Math.floor(Math.random() * 6)], 0.9 + Math.random() * 0.9);
      }
    }
    if (t > 1 && t < 9 && Math.random() < dt * 10) g.fx.trail(V(n.at.x + rnd(90 * k), n.at.y + 2 + Math.random() * 14, n.at.z + rnd(90 * k)), 0.25, 0.4);
    if (t < LIFE) return true;
    n.group.removeFromParent();
    n.mats.forEach((m) => m.dispose());
    return false;
  }

  // =============================================================================== 3 Great White
  private killShark(i: number) {
    const s = this.sharks[i], g = this.g;
    s.group.removeFromParent();
    this.sharks.splice(i, 1);
    this.a.blast(s.pos.clone(), 6);
    for (let k = 0; k < 16; k++) g.gore.gib(s.pos, V(rnd(14), 4 + Math.random() * 8, rnd(14)), Math.random() < 0.7 ? 'meat' : 'bone', 1 + Math.random() * 1.6);
    g.gore.spray(s.pos, V(0, 5, 0), 60, 10, 0.12);
    g.fx.splash(s.pos, 3);
  }
  private stepShark(s: Shark, dt: number, i: number) {
    const g = this.g;
    s.t += dt;
    s.bite = Math.max(0, s.bite - dt * 3.2);
    // the nearest meal ahead of it
    let best: Human | null = null, bd = 46;
    const f = s.vel.clone().setY(0).normalize();
    for (const h of this.near(s.pos, 46)) {
      const dx = h.pos.x - s.pos.x, dz = h.pos.z - s.pos.z, d = Math.hypot(dx, dz);
      const ahead = (dx * f.x + dz * f.z) / (d || 1);
      const score = d * (1.6 - ahead * 0.6);
      if (score < bd && g.los(s.pos, h.pos)) {
        bd = score;
        best = h;
      }
    }
    const sp = 25;
    if (best) {
      const w = best.pos.clone().sub(s.pos).setY(0).normalize();
      f.lerp(w, Math.min(1, dt * 5.5)).normalize();
    }
    s.vel.x = f.x * sp;
    s.vel.z = f.z * sp;
    s.vel.y -= 17 * dt;
    s.pos.addScaledVector(s.vel, dt);
    const gy = this.floor(s.pos.x, s.pos.z) + 0.55;
    if (s.pos.y < gy) {
      // it bounds along the street like it's surf
      s.pos.y = gy;
      s.vel.y = best && bd < 9 ? 3 : 6.5;
      g.fx.splash(s.pos, 1.2);
      for (let k = 0; k < 4; k++) g.fx.sparks(s.pos, 2);
      g.audio.gun('splash', 0.5, s.pos.distanceTo(g.d.camera.position) * 0.5);
    }
    const w = g.d.city.collide.pushCircle(s.pos.x, s.pos.z, 0.7, s.pos.y, (b) => b.kind === 'soft' || b.kind === 'breakable' || b.kind === 'car');
    if (w) {
      s.pos.x += w.dx;
      s.pos.z += w.dz;
      const vn = s.vel.x * w.nx + s.vel.z * w.nz;
      if (vn < 0) {
        s.vel.x -= 2 * vn * w.nx;
        s.vel.z -= 2 * vn * w.nz;
      }
    }
    const mouth = s.pos.clone().addScaledVector(f, 1.5);
    for (const h of this.near(mouth, 1.7, true)) {
      if (Math.abs(h.pos.y - s.pos.y) > 2.6 || s.hit.has(h)) continue;
      s.hit.set(h, s.t);
      if (h.alive) this.crime(h, g.player.pos);
      g.gore.burst(h, s.vel.clone().multiplyScalar(0.35).add(V(0, 5, 0)), 1);
      s.eaten++;
      s.bite = 1;
      this.shake(Math.max(0, 0.25 - s.pos.distanceTo(g.player.pos) / 120));
    }
    for (const v of g.allVehicles) {
      if (v === g.inCar || s.t - (s.hit.get(v) ?? -9) < 0.8 || v.pos.distanceTo(s.pos) > v.halfL + 1.2) continue;
      s.hit.set(v, s.t);
      this.loose(v);
      v.damage(420);
      v.rollOver(s.vel.x * 0.5, 5, s.vel.z * 0.5, s.vel.z * 0.16, rnd(4), -s.vel.x * 0.16);
      g.fx.sparks(mouth, 16);
      g.audio.burst('impact', 1, s.pos.distanceTo(g.d.camera.position) * 0.5);
      s.vel.y = 7;
      s.bite = 1;
    }
    s.jaw.rotation.x = 0.28 + (best && bd < 14 ? 0.42 : 0) - Math.sin(Math.min(1, s.bite) * Math.PI) * 0.5;
    s.tail.rotation.y = Math.sin(s.t * 19) * 0.55;
    s.group.position.copy(s.pos);
    s.group.rotation.set(-Math.atan2(s.vel.y, sp) * 0.8, Math.atan2(f.x, f.z) + Math.sin(s.t * 19 + 1.4) * 0.09, Math.sin(s.t * 9) * 0.08, 'YXZ');
    if (Math.random() < 0.5) g.fx.blood(s.pos, s.vel.clone().multiplyScalar(0.2), 0.04 * Math.min(1, s.eaten));
    g.peds.scare(s.pos.x, s.pos.z, 14);
    if (s.t > 11 || s.eaten >= 14) this.killShark(i);
  }

  // =============================================================================== 4 Twister
  private startStorm(at: V3) {
    const group = new THREE.Group();
    const mats = [stormMat(1), stormMat(1.5), stormMat(0.6)];
    mats.forEach((m, k) => {
      const c = new THREE.Mesh(this.coneGeo, m);
      c.scale.set(1 - k * 0.22 + (k === 2 ? 0.75 : 0), k === 2 ? 0.5 : 1, 1 - k * 0.22 + (k === 2 ? 0.75 : 0));
      c.frustumCulled = false;
      c.renderOrder = 3 + k * 0.1;
      group.add(c);
    });
    group.position.copy(at).setY(this.floor(at.x, at.z));
    this.g.d.scene.add(group);
    if (this.storms.length > 2) this.storms[0].t = Math.max(this.storms[0].t, 14);
    const d = this.g.d.camera.getWorldDirection(V());
    this.storms.push({ group, mats, pos: group.position, dir: Math.atan2(d.x, d.z), t: 0, held: new Map() });
    this.g.audio.gun('whoosh', 1, 0);
  }
  private stepStorm(s: Storm, dt: number): boolean {
    const g = this.g, LIFE = 15;
    s.t += dt;
    const k = Math.min(1, s.t / 1.2) * Math.min(1, Math.max(0, (LIFE - s.t) / 1.5));
    s.mats.forEach((m) => {
      m.uniforms.uT.value = s.t;
      m.uniforms.uFade.value = k;
      m.uniforms.uDay.value = this.day();
    });
    s.group.scale.set(0.5 + k * 0.5, 0.3 + k * 0.7, 0.5 + k * 0.5);
    // it goes looking for things to pick up
    let tx = 0, tz = 0, w = 0;
    for (const h of this.near(s.pos, 70)) {
      if (s.held.has(h)) continue;
      const d = h.pos.distanceTo(s.pos) + 4;
      tx += (h.pos.x - s.pos.x) / (d * d);
      tz += (h.pos.z - s.pos.z) / (d * d);
      w++;
    }
    for (const v of g.allVehicles) {
      const d = v.pos.distanceTo(s.pos) + 4;
      if (d > 70 || s.held.has(v)) continue;
      tx += (v.pos.x - s.pos.x) / (d * d);
      tz += (v.pos.z - s.pos.z) / (d * d);
      w++;
    }
    if (w) {
      let da = Math.atan2(tx, tz) - s.dir;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      s.dir += da * Math.min(1, dt * 1.4);
    }
    s.dir += Math.sin(s.t * 0.9) * dt * 0.6;
    s.pos.x += Math.sin(s.dir) * 6.5 * dt;
    s.pos.z += Math.cos(s.dir) * 6.5 * dt;
    s.pos.y = this.floor(s.pos.x, s.pos.z);
    if (Math.floor(s.t / 0.6) !== Math.floor((s.t - dt) / 0.6)) g.audio.gun('whoosh', 0.8 * k, s.pos.distanceTo(g.d.camera.position) * 0.6);
    // the wind: in at the foot, round, up, and out of the top
    const blow = (x: number, y: number, z: number, had: number): [V3, boolean] => {
      const dx = x - s.pos.x, dz = z - s.pos.z, d = Math.hypot(dx, dz) || 1e-3, hy = y - s.pos.y;
      const want = 2.5 + Math.max(0, hy) * 0.24;
      const ux = dx / d, uz = dz / d;
      const swirl = 13 + Math.min(9, hy * 0.4), inn = THREE.MathUtils.clamp((want - d) * 2.2, -13, 8);
      const out = hy > 27 || had > 5.5;
      return [V(uz * swirl + ux * (out ? 22 : inn), out ? 5 : 5.5 + Math.min(5, had * 2), -ux * swirl + uz * (out ? 22 : inn)), out];
    };
    for (const h of this.a.targets()) {
      if (h.gibbed || h.frozen) continue;
      const d = Math.hypot(h.pos.x - s.pos.x, h.pos.z - s.pos.z);
      const had = s.held.get(h) ?? 0;
      if (had < 0 || (d > 19 && !had) || d > 34) continue;
      if (d > 8 && !had) {
        // dragged towards it
        h.vel.x -= ((h.pos.x - s.pos.x) / d) * dt * 34 * k;
        h.vel.y -= ((h.pos.z - s.pos.z) / d) * dt * 34 * k;
        continue;
      }
      if (!h.rag) {
        if (h.alive) this.crime(h, g.player.pos);
        h.knock(rnd(1), rnd(1), 0.5);
        h.launch(4, 5);
      }
      const [v, out] = blow(h.pos.x, h.pos.y, h.pos.z, had);
      h.downT = 4;
      h.vel.lerp(new THREE.Vector2(v.x, v.z), Math.min(1, dt * 4));
      h.airVy += (v.y + 9.8 * dt - h.airVy) * Math.min(1, dt * 5) + 9.8 * dt;
      if (Math.random() < dt * 2) h.rag?.spasm(5);
      s.held.set(h, out ? -1 : had + dt);
      if (out) h.yeeted = true;
    }
    for (const v of g.allVehicles) {
      if (v === g.inCar) continue;
      const d = Math.hypot(v.pos.x - s.pos.x, v.pos.z - s.pos.z);
      const had = s.held.get(v) ?? 0;
      if (had < 0 || (d > 14 && !had) || d > 34) continue;
      this.loose(v, 6);
      if (!v.tumble) v.rollOver(v.vel.x, 5, v.vel.y, rnd(5), rnd(5), rnd(5));
      const t = v.tumble!;
      const [w2, out] = blow(t.com.x, t.com.y, t.com.z, had);
      t.v.lerp(w2, Math.min(1, dt * 3));
      t.v.y += 11.5 * dt;
      t.rest = 0;
      v.vel.set(t.v.x, t.v.z);
      s.held.set(v, out ? -1 : had + dt);
      if (out) this.thrown.push({ car: v, h: null, t: 0, sp: 20 });
    }
    if (!g.inCar && g.me.pos.distanceTo(s.pos) < 12) {
      const P = g.me.pos, d = P.distanceTo(s.pos) || 1;
      g.me.vel.x += ((P.x - s.pos.x) / d) * dt * -20 + ((P.z - s.pos.z) / d) * dt * 14;
      g.me.vel.y += ((P.z - s.pos.z) / d) * dt * -20 - ((P.x - s.pos.x) / d) * dt * 14;
    }
    this.shake(Math.max(0, (0.3 - s.pos.distanceTo(g.player.pos) / 160) * k));
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * 6.28, r = 2 + Math.random() * 6;
      g.fx.dust(V(s.pos.x + Math.cos(a) * r, s.pos.y, s.pos.z + Math.sin(a) * r), Math.sin(a) * 40, -Math.cos(a) * 40, Math.random() < 0.5);
    }
    for (const b of g.d.city.collide.near(s.pos.x, s.pos.z, 5)) {
      if (b.kind !== 'breakable' || !b.alive || Math.hypot(b.x - s.pos.x, b.z - s.pos.z) > 5) continue;
      b.alive = false;
      const dx = b.x - s.pos.x, dz = b.z - s.pos.z, dd = Math.hypot(dx, dz) || 1;
      g.d.city.knock(b.ref as Parameters<Game['d']['city']['knock']>[0], new THREE.Vector3((dx / dd) * 9 - dz / dd * 6, 7, (dz / dd) * 9 + dx / dd * 6));
      g.fx.debris(V(b.x, 1, b.z), [0.6, 0.6, 0.55], 12);
    }
    g.peds.scare(s.pos.x, s.pos.z, 30);
    if (s.t < LIFE) return true;
    s.group.removeFromParent();
    s.mats.forEach((m) => m.dispose());
    return false;
  }

  // =============================================================================== 5 Zeus
  private zap(dir: V3, muzzle: V3) {
    const g = this.g;
    const col = new THREE.Color(0.45, 0.95, 3.4);
    g.audio.gun('laser', 0.6);
    g.audio.gun('zap', 0.7);
    const first = this.pick(g.d.camera.position, dir, 60, 0.11);
    if (!first) {
      const p = this.aimPoint(45);
      this.bolts.add(muzzle, p, col, 0.36, 0.18, 0.05);
      g.fx.sparks(p, 8);
      return;
    }
    const seen = new Set<object>();
    let from = muzzle, cur: { h: Human | null; car: Vehicle | null; at: V3 } | null = first;
    for (let hop = 0; hop < 9 && cur; hop++) {
      this.bolts.add(from, cur.at, col, 0.42 - hop * 0.02, 0.22 + hop * 0.02, 0.055);
      g.fx.sparks(cur.at, 5);
      g.fx.flash.position.copy(cur.at);
      if (cur.h) {
        seen.add(cur.h);
        this.shock(cur.h, cur.at.clone().sub(from).normalize());
      }
      if (cur.car) {
        seen.add(cur.car);
        this.loose(cur.car, 4);
        cur.car.damage(230);
        cur.car.push(rnd(3), rnd(3), cur.car.pos.x + rnd(2), cur.car.pos.z + rnd(2));
        if (cur.car.health <= 0) g.extras.blowUp(cur.car);
      }
      from = cur.at;
      let next: { h: Human | null; car: Vehicle | null; at: V3 } | null = null, bd = 15;
      for (const h of this.near(from, 15)) {
        const d = h.pos.distanceTo(from);
        if (d < bd && !seen.has(h)) {
          bd = d;
          next = { h, car: null, at: h.pos.clone().setY(h.pos.y + (h.rag ? 0.3 : 1.1)) };
        }
      }
      for (const v of g.allVehicles) {
        const d = v.pos.distanceTo(from) + 3;
        if (v !== g.inCar && d < bd && !seen.has(v)) {
          bd = d;
          next = { h: null, car: v, at: v.pos.clone().setY(v.pos.y + 1) };
        }
      }
      cur = next;
    }
    this.a.hitT = 0.2;
  }
  private shock(h: Human, dir: V3) {
    const g = this.g;
    if (h.frozen) return h.knock(dir.x, dir.z, 2, true);
    const was = h.alive;
    h.health -= 55;
    h.wounds.char(h.health < 45 ? 0.85 : 0.35);
    if (h.health <= 0 && was) {
      this.crime(h, g.player.pos);
      h.knock(dir.x, dir.z, 2, true);
      if (Math.random() < 0.45) g.gore.headshot(h, dir.clone().setY(0.6), 0.8);
      else this.a.ignite(h);
    } else if (was) h.knock(dir.x, dir.z, 0.4);
    h.rag?.spasm(9);
    for (let k = 1; k < 7; k++) setTimeout(() => !h.gibbed && h.rag?.spasm(7 - k), k * 110);
    g.fx.smoke(h.pos.clone().setY(h.pos.y + 1), 0.6);
    g.peds.scare(h.pos.x, h.pos.z, 18);
  }

  // =============================================================================== 6 Ripper
  private dropBlade(i: number) {
    this.blades[i].group.removeFromParent();
    this.blades.splice(i, 1);
  }
  private retarget(b: Blade) {
    let best: Human | null = null, bd = 45;
    for (const h of this.near(b.pos, 45)) {
      const d = h.pos.distanceTo(b.pos);
      if (d < bd && d > 1.5 && b.t - (b.hit.get(h) ?? -9) > 1 && this.g.los(b.pos, h.pos)) {
        bd = d;
        best = h;
      }
    }
    if (!best) return false;
    const sp = b.vel.length();
    b.vel.copy(best.pos).setY(best.pos.y + (best.rag ? 0.2 : 0.75 + Math.random() * 0.85)).sub(b.pos).normalize().multiplyScalar(sp);
    return true;
  }
  private stepBlade(b: Blade, dt: number): boolean {
    const g = this.g;
    b.t += dt;
    const L = b.vel.length() * dt, n = Math.max(1, Math.ceil(L / 0.5)), h = dt / n;
    for (let s = 0; s < n; s++) {
      b.pos.addScaledVector(b.vel, h);
      const gy = this.floor(b.pos.x, b.pos.z) + 0.12;
      if (b.pos.y < gy) {
        b.pos.y = gy;
        b.vel.y = Math.abs(b.vel.y) * 0.6 + 0.6;
        g.fx.sparks(b.pos, 6);
      }
      const w = g.d.city.collide.pushCircle(b.pos.x, b.pos.z, 0.3, b.pos.y - 0.1, (x) => x.kind === 'soft' || x.kind === 'breakable');
      if (w) {
        b.pos.x += w.dx;
        b.pos.z += w.dz;
        const vn = b.vel.x * w.nx + b.vel.z * w.nz;
        if (vn < 0) {
          b.vel.x -= 2 * vn * w.nx;
          b.vel.z -= 2 * vn * w.nz;
          b.vel.y *= 0.3;
          b.bounces++;
          g.fx.sparks(b.pos, 16, V(w.nx, 0.4, w.nz));
          g.audio.burst('impact', 0.4, b.pos.distanceTo(g.d.camera.position) * 0.5);
          if (b.wet > 0) g.gore.blood.wall('burst', b.pos, w.nx, w.nz, 0.7, { roll: Math.random() * 6 });
          this.retarget(b);
        }
      }
      for (const p of this.near(b.pos, 0.85, true)) {
        if (b.t - (b.hit.get(p) ?? -9) < 0.45) continue;
        const y = b.pos.y - p.pos.y;
        if (y < -0.2 || y > (p.rag ? 0.8 : 1.95)) continue;
        b.hit.set(p, b.t);
        b.wet = 3;
        this.slice(p, y, b.vel.clone().normalize());
        if (Math.random() < 0.35) this.retarget(b);
      }
      for (const v of g.allVehicles) {
        if (v === g.inCar || b.t - (b.hit.get(v) ?? -9) < 0.5 || b.pos.y - v.pos.y > v.meta.H) continue;
        const dx = b.pos.x - v.pos.x, dz = b.pos.z - v.pos.z, c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        if (Math.abs(lx) > v.halfW + 0.2 || Math.abs(lz) > v.halfL + 0.2) continue;
        b.hit.set(v, b.t);
        v.damage(240);
        v.dent(b.pos.x, b.pos.z, 0.12);
        this.loose(v, 3);
        g.fx.sparks(b.pos, 20);
        g.audio.burst('impact', 0.7, b.pos.distanceTo(g.d.camera.position) * 0.5);
        b.bounces++;
        if (!this.retarget(b)) {
          const a = Math.atan2(b.vel.x, b.vel.z) + Math.PI + rnd(1.6), sp = b.vel.length();
          b.vel.set(Math.sin(a) * sp, 0.5, Math.cos(a) * sp);
        }
      }
    }
    b.wet -= dt;
    if (b.wet > 0 && Math.random() < 0.6) g.fx.blood(b.pos, V(rnd(3), 1, rnd(3)), 0.04);
    b.group.position.copy(b.pos);
    b.group.rotation.set(Math.sin(b.t * 3) * 0.15, b.t * -45, Math.cos(b.t * 3) * 0.12);
    if (b.t < 8 && b.bounces < 18) return true;
    g.fx.sparks(b.pos, 24);
    b.group.removeFromParent();
    return false;
  }
  /** a blade goes through somebody at height y */
  slice(h: Human, y: number, dir: V3) {
    const g = this.g;
    if (h.frozen) return h.knock(dir.x, dir.z, 3, true);
    const at = h.pos.clone().setY(h.pos.y + y);
    const was = h.alive;
    const fly = () => dir.clone().multiplyScalar(5).add(V(rnd(3), 4 + Math.random() * 2.5, rnd(3)));
    g.gore.shot(h, at, dir, 130);
    if (h.rag) g.gore.sever(h, (['head', 'armL', 'armR', 'legL', 'legR'] as const)[Math.floor(Math.random() * 5)], fly());
    else if (y > 1.32) g.gore.sever(h, 'head', fly());
    else if (y < 0.72) {
      g.gore.sever(h, 'legL', fly());
      g.gore.sever(h, 'legR', fly());
    } else if (Math.random() < 0.4) g.gore.burst(h, dir.clone().multiplyScalar(9).add(V(0, 3, 0)), 0.9);
    else {
      g.gore.sever(h, 'armL', fly());
      g.gore.sever(h, 'armR', fly());
      for (let k = 0; k < 4; k++) g.gore.gib(at, dir.clone().multiplyScalar(5).add(V(rnd(3), 2, rnd(3))), 'guts', 1);
    }
    if (was) {
      this.crime(h, g.player.pos);
      h.knock(dir.x, dir.z, 2.4, true);
    }
    g.audio.burst('splat', 0.9, at.distanceTo(g.d.camera.position) * 0.4);
    g.peds.scare(at.x, at.z, 22);
  }

  // =============================================================================== 7 Hornet Hive
  private swarm(dir: V3, muzzle: V3) {
    const g = this.g;
    const list: { h: Human | null; car: Vehicle | null; jet: { pos: V3 } | null; d: number }[] = [];
    const v = V();
    const ahead = (p: V3) => {
      v.copy(p).sub(muzzle);
      const d = v.length();
      return d < 150 && v.dot(dir) / (d || 1) > 0.5 ? d : -1;
    };
    for (const h of this.a.targets()) {
      const d = h.alive ? ahead(h.pos) : -1;
      if (d > 3) list.push({ h, car: null, jet: null, d });
    }
    for (const c of g.allVehicles) {
      const d = c !== g.inCar && c.health > 0 ? ahead(c.pos) : -1;
      if (d > 5) list.push({ h: null, car: c, jet: null, d: d + 12 });
    }
    list.sort((a, b) => a.d - b.d);
    const N = 18;
    const spot = this.aimPoint(110);
    for (let k = 0; k < N; k++) {
      const t = list.length ? list[k % list.length] : null;
      const mesh = microMesh();
      mesh.visible = false;
      g.d.scene.add(mesh);
      const a = (k / N) * Math.PI * 2 * 2.4;
      const sd = V().crossVectors(dir, UP).normalize();
      const up = V().crossVectors(sd, dir);
      const vel = dir.clone().multiplyScalar(17).addScaledVector(sd, Math.cos(a) * 12).addScaledVector(up, Math.abs(Math.sin(a)) * 12 + 5);
      this.bees.push({ mesh, pos: muzzle.clone(), vel, t: 0, seed: Math.random() * 20, delay: k * 0.035, car: t?.car ?? null, h: t?.h ?? null, jet: null, spot: spot.clone().add(V(rnd(16), 0, rnd(16))) });
    }
    g.audio.gun('launch', 0.9);
    g.hud.toast(list.length ? `${Math.min(N, list.length)} targets locked` : 'No targets: hitting the ground', 1.4);
  }
  private stepBee(b: Bee, dt: number): boolean {
    const g = this.g;
    if (b.delay > 0) {
      b.delay -= dt;
      if (b.delay <= 0) g.audio.gun('whoosh', 0.35, b.pos.distanceTo(g.d.camera.position) * 0.3);
      return true;
    }
    b.mesh.visible = true;
    b.t += dt;
    const to = b.car ? b.car.pos.clone().setY(b.car.pos.y + 0.7) : b.h && !b.h.gibbed ? b.h.pos.clone().setY(b.h.pos.y + (b.h.rag ? 0.2 : 1)) : b.spot;
    if (b.t > 0.28) {
      const want = to.clone().sub(b.pos).normalize().multiplyScalar(52);
      want.x += Math.sin(b.t * 13 + b.seed) * 9;
      want.y += Math.cos(b.t * 11 + b.seed) * 7;
      want.z += Math.cos(b.t * 12 + b.seed * 2) * 9;
      b.vel.lerp(want, Math.min(1, dt * (3 + b.t * 5)));
    }
    const step = b.vel.length() * dt, dir = b.vel.clone().normalize();
    const L = Math.hypot(dir.x, dir.z) || 1e-6;
    const wall = g.d.city.collide.ray(b.pos.x, b.pos.y, b.pos.z, dir.x / L, dir.y / L, dir.z / L, step * L + 0.2, (x) => x.kind === 'soft' || x.kind === 'breakable' || x.kind === 'car');
    b.pos.addScaledVector(b.vel, dt);
    b.mesh.position.copy(b.pos);
    b.mesh.lookAt(b.pos.clone().add(dir));
    g.fx.trail(b.pos, 0.35, 0.85);
    g.fx.sparkle(b.pos, new THREE.Color(1.4, 0.7, 0.15), 0.16);
    if (b.pos.distanceTo(to) > 1.3 && wall.t === Infinity && b.pos.y > this.floor(b.pos.x, b.pos.z) + 0.1 && b.t < 5) return true;
    this.a.blast(b.pos.clone().setY(Math.max(b.pos.y, 0.3)), 3.6);
    if (b.car && b.car !== g.inCar && b.car.pos.distanceTo(b.pos) < b.car.halfL + 1.5) b.car.damage(420);
    b.mesh.removeFromParent();
    return false;
  }

  // =============================================================================== 8 Absolute Zero
  private chill(dir: V3, muzzle: V3) {
    const g = this.g;
    for (let k = 0; k < 5; k++) g.fx.frost(muzzle.clone().addScaledVector(dir, k * 0.2), dir.clone().multiplyScalar(15 + Math.random() * 6));
    this.hum -= 0.05;
    if (this.hum <= 0) {
      this.hum = 0.2;
      g.audio.gun('flame', 0.5);
      g.audio.gun('throw', 0.5);
    }
    const v = V();
    for (const h of this.a.targets()) {
      if (h.gibbed || h.frozen) continue;
      v.copy(h.pos).setY(h.pos.y + 1).sub(muzzle);
      const d = v.length();
      if (d > 17 || v.dot(dir) / (d || 1) < 0.9) continue;
      const c = this.cold.get(h);
      const k = (c && c.life === h.life ? c.k : 0) + 0.11;
      this.cold.set(h, { k, t: 0, life: h.life });
      h.wounds.ice(Math.min(1, k));
      h.vel.multiplyScalar(0.8);
      if (k >= 1 && h.alive) this.freeze(h);
    }
    for (const c of g.allVehicles) {
      if (c === g.inCar) continue;
      v.copy(c.pos).setY(c.pos.y + 0.8).sub(muzzle);
      const d = v.length();
      if (d > 19 || v.dot(dir) / (d || 1) < 0.86) continue;
      this.loose(c, 5);
      c.vel.multiplyScalar(0.93);
    }
    // the road ahead freezes over
    const t = dir.y < -0.02 ? Math.min(16, (muzzle.y - 0.1) / -dir.y) : 13;
    if (Math.random() < 0.22) this.sheet(muzzle.x + dir.x * t + rnd(3), muzzle.z + dir.z * t + rnd(3), 2 + Math.random() * 1.6);
  }
  private sheet(x: number, z: number, r: number) {
    const y = this.floor(x, z);
    const o = this.ice.find((i) => Math.hypot(i.x - x, i.z - z) < 1.6);
    if (o) {
      o.t = 0;
      o.r = Math.min(4.5, o.r + 0.2);
      return;
    }
    const sh = new THREE.Shape();
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2, rr = 0.72 + Math.random() * 0.34;
      if (k) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), this.iceMat);
    m.position.set(x, y + 0.02 + Math.random() * 0.01, z);
    m.receiveShadow = true;
    m.renderOrder = 1;
    this.g.d.scene.add(m);
    this.ice.push({ x, z, r, t: 0, mesh: m });
    if (this.ice.length > 60) this.ice.shift()!.mesh.removeFromParent();
  }
  /** what the tyres have to hold on to here */
  grip(x: number, z: number) {
    for (const i of this.ice) if (Math.abs(i.x - x) < i.r && Math.abs(i.z - z) < i.r) return 0.13;
    return 1;
  }
  private freeze(h: Human) {
    const g = this.g;
    h.frozen = true;
    h.vel.set(0, 0);
    h.wounds.ice(1);
    this.cold.set(h, { k: 1, t: 0, life: h.life });
    const m = iceMesh();
    m.scale.setScalar(h.rag ? 0.6 : 1);
    m.rotation.y = Math.random() * 6;
    h.root.add(m);
    h.stuck.push(m);
    h.onShatter = () => this.shatter(h);
    g.audio.burst('glass', 0.6, h.pos.distanceTo(g.d.camera.position) * 0.5);
  }
  private shatter(h: Human) {
    if (h.gibbed) return;
    const g = this.g;
    const at = h.pos.clone().setY(h.pos.y + 1);
    h.gibbed = true;
    h.health = 0;
    h.state = 'dead';
    h.root.visible = h.visible = false;
    for (let k = 0; k < 26; k++) g.gore.gib(at.clone().add(V(rnd(0.6), rnd(1.5), rnd(0.6))), V(rnd(7), 1 + Math.random() * 4, rnd(7)), 'ice', 0.5 + Math.random() * 1.3);
    for (let k = 0; k < 9; k++) g.gore.gib(at.clone().add(V(rnd(0.4), rnd(1.2), rnd(0.4))), V(rnd(6), 1 + Math.random() * 3, rnd(6)), k % 3 ? 'meat' : 'bone', 0.6 + Math.random() * 0.6);
    for (let k = 0; k < 14; k++) g.fx.frost(at, V(rnd(6), rnd(5), rnd(6)));
    g.audio.burst('glass', 1, at.distanceTo(g.d.camera.position) * 0.35);
    this.cold.delete(h);
    this.crime(h, g.player.pos);
  }

  // =============================================================================== 9 Inflator
  private inflate(h: Human | null, car: Vehicle | null) {
    const g = this.g;
    if (this.puffs.some((p) => (h && p.h === h) || (car && p.car === car))) return;
    if (h) {
      if (h.rag || h.frozen) {
        g.gore.burst(h, V(0, 8, 0), 1.2);
        return;
      }
      h.frozen = true;
      h.onShatter = () => {
        const i = this.puffs.findIndex((p) => p.h === h);
        if (i >= 0) this.pop(i);
      };
      this.puffs.push({ t: 0, h, car: null, life: h.life, y: h.pos.y, vx: rnd(1.5), vz: rnd(1.5) });
      g.peds.scare(h.pos.x, h.pos.z, 16);
    } else if (car && car !== g.inCar) {
      this.loose(car, 9);
      this.puffs.push({ t: 0, h: null, car, life: 0, y: car.pos.y, vx: rnd(1.5), vz: rnd(1.5) });
    }
  }
  private pop(i: number) {
    const p = this.puffs[i], g = this.g;
    this.puffs.splice(i, 1);
    const at = (p.h ? p.h.pos : p.car!.pos).clone();
    at.y += 1;
    for (const c of [[1.6, 0.3, 0.7], [0.3, 1.2, 1.6], [1.6, 1.3, 0.2]]) g.fx.burstColour(at, new THREE.Color(...(c as [number, number, number])), 34);
    g.audio.gun('thump', 1, at.distanceTo(g.d.camera.position) * 0.3);
    if (p.h) {
      p.h.frozen = false;
      p.h.onShatter = null;
      p.h.root.scale.setScalar(1);
      this.crime(p.h, g.player.pos);
      g.gore.burst(p.h, V(0, 3, 0), 1.7);
      // it rains
      for (let k = 0; k < 5; k++) g.gore.spray(at, V(rnd(10), 5, rnd(10)), 24, 8, 0.11);
    } else if (p.car) {
      p.car.group.scale.setScalar(1);
      g.extras.blowUp(p.car);
    }
  }
  private stepPuff(p: Puff, dt: number, i: number) {
    const g = this.g;
    p.t += dt;
    const k = THREE.MathUtils.smoothstep(p.t, 0, 1.5), wob = Math.sin(p.t * 14) * 0.05 * k;
    if (p.h) {
      const h = p.h;
      if (h.life !== p.life || h.gibbed || !h.root.parent) {
        h.root.scale.setScalar(1);
        this.puffs.splice(i, 1);
        return;
      }
      h.root.scale.set(1 + k * 1.5 + wob, 1 + k * 0.35 - wob, 1 + k * 1.7 + wob);
      if (p.t > 1) {
        h.pos.y += dt * Math.min(5, (p.t - 1) * 2.6);
        h.pos.x += p.vx * dt;
        h.pos.z += p.vz * dt;
      }
      h.heading += dt * k * 1.4;
      h.root.position.copy(h.pos);
      h.root.rotation.set(Math.sin(p.t * 2) * 0.25 * k, h.heading, Math.cos(p.t * 1.7) * 0.25 * k);
      h.person.update(dt * 2.5);
      if (Math.floor(p.t * 5) !== Math.floor((p.t - dt) * 5) && p.t < 1.6) g.audio.gun('reel', 0.8, h.pos.distanceTo(g.d.camera.position) * 0.4);
      if (p.t > 4.2) this.pop(i);
    } else if (p.car) {
      const v = p.car;
      if (!g.allVehicles.includes(v)) {
        this.puffs.splice(i, 1);
        return;
      }
      if (!v.tumble) v.rollOver(v.vel.x * 0.4, 2, v.vel.y * 0.4, rnd(0.8), rnd(0.8), rnd(0.8));
      const t = v.tumble!;
      t.v.set(p.vx, p.t > 0.8 ? 4.4 : 1.2, p.vz);
      t.rest = 0;
      v.vel.set(t.v.x, t.v.z);
      v.group.scale.set(1 + k * 0.75 + wob, 1 + k * 0.95 - wob, 1 + k * 0.4);
      if (p.t > 4) this.pop(i);
    }
  }

  // =============================================================================== 0 Gravity Gun
  private grab(dir: V3) {
    const g = this.g;
    const p = this.pick(g.d.camera.position, dir, 55, 0.16, true, true);
    if (!p) {
      g.audio.gun('click', 0.8);
      return;
    }
    if (p.h?.frozen) return p.h.knock(dir.x, dir.z, 2, true);
    this.held = { car: p.car, h: p.h, d: p.car ? 9 : 5, t: 0 };
    g.audio.gun('zap', 0.8);
    if (p.car) {
      this.loose(p.car, 20);
      if (!p.car.tumble) p.car.rollOver(0, 3, 0, rnd(1), rnd(1), rnd(1));
      if (p.car.driver === 'police') g.police.crime(0.6, g.player.pos);
    } else if (p.h) {
      if (!p.h.rag) p.h.knock(rnd(1), rnd(1), 0.3);
      if (p.h.alive) this.crime(p.h, g.player.pos);
    }
  }
  private stepHeld(dt: number) {
    const g = this.g, H = this.held!;
    H.t += dt;
    const gone = H.car ? !g.allVehicles.includes(H.car) : !H.h || H.h.gibbed || !H.h.root.parent || !H.h.rag;
    if (this.a.weapon !== 'gravity' || g.inCar || g.health <= 0 || gone) return this.letGo();
    const cam = g.d.camera, dir = V(0, 0, -1).applyQuaternion(cam.quaternion);
    const base = g.me.pos.clone().add(V(0, 1.7, 0));
    const to = base.addScaledVector(dir, H.d);
    to.y = Math.max(to.y, this.floor(to.x, to.z) + (H.car ? 1.5 : 1));
    const muzzle = this.a.muzzlePos();
    if (H.car) {
      const v = H.car;
      if (!v.tumble) v.rollOver(0, 2, 0, rnd(1), rnd(1), rnd(1));
      const t = v.tumble!;
      t.v.copy(to).sub(t.com).multiplyScalar(7);
      if (t.v.length() > 45) t.v.setLength(45);
      t.v.y += 11.5 * dt;
      t.w.multiplyScalar(1 - Math.min(1, dt * 1.5));
      t.rest = 0;
      v.vel.set(t.v.x, t.v.z);
      this.loose(v, 8);
      this.bolts.add(muzzle, t.com, new THREE.Color(1.1, 0.35, 1.9), 0.12, 0.05, 0.05);
    } else if (H.h?.rag) {
      const r = H.h.rag;
      r.grav = 0;
      H.h.downT = 3;
      const v = to.clone().sub(r.p[1]).multiplyScalar(8);
      if (v.length() > 40) v.setLength(40);
      H.h.vel.set(v.x, v.z);
      H.h.airVy = v.y;
      if (Math.random() < dt * 5) r.spasm(H.h.alive ? 5 : 1.5);
      this.bolts.add(muzzle, r.p[1], new THREE.Color(1.1, 0.35, 1.9), 0.09, 0.05, 0.06);
    }
  }
  private throwIt(dir: V3) {
    const g = this.g, H = this.held!;
    this.held = null;
    g.audio.gun('thump', 1);
    g.audio.gun('whoosh', 0.9);
    this.shake(0.3);
    const to = this.aimPoint(160);
    if (H.car?.tumble) {
      const t = H.car.tumble;
      const d = to.sub(t.com).normalize().lerp(dir, 0.3).normalize();
      t.v.copy(d).multiplyScalar(58).add(V(0, 2, 0));
      t.w.set(rnd(9), rnd(9), rnd(9));
      H.car.vel.set(t.v.x, t.v.z);
      this.thrown.push({ car: H.car, h: null, t: 0, sp: 58 });
    } else if (H.h?.rag) {
      H.h.rag.grav = 1;
      const d = to.sub(H.h.rag.p[0]).normalize();
      H.h.vel.set(d.x * 50, d.z * 50);
      H.h.airVy = d.y * 50 + 2;
      this.thrown.push({ car: null, h: H.h, t: 0, sp: 50 });
    }
  }
  private stepThrown(t: Thrown, dt: number): boolean {
    const g = this.g;
    t.t += dt;
    if (t.car) {
      const v = t.car;
      if (!g.allVehicles.includes(v)) return false;
      const sp = v.tumble ? v.tumble.v.length() : v.speed;
      if (sp > 9) for (const h of this.near(v.pos, v.halfL)) {
        if (Math.abs(h.pos.y - v.pos.y) > 2.6) continue;
        this.crime(h, g.player.pos);
        g.gore.burst(h, V(v.vel.x * 0.5, 4, v.vel.y * 0.5), 1);
      }
      if (t.sp - sp > 15 || (v.impact > 11 && t.t > 0.08)) {
        g.extras.blowUp(v);
        this.a.blast(v.pos.clone().setY(v.pos.y + 0.5), 7);
        return false;
      }
      t.sp = sp;
      return t.t < 5;
    }
    const h = t.h!;
    if (h.gibbed || !h.rag) return false;
    const v = h.rag.velocity(V()), sp = v.length();
    if (t.t > 0.05 && t.sp - sp > 16) {
      // stopped by something hard
      g.gore.burst(h, v.multiplyScalar(0.3).add(V(0, 3, 0)), 1.2);
      return false;
    }
    for (const o of this.near(h.pos, 1.3)) if (o !== h && Math.abs(o.pos.y - h.pos.y) < 2) {
      this.crime(o, g.player.pos);
      o.knock(v.x, v.z, 12, true);
      g.gore.shot(o, o.pos.clone().setY(o.pos.y + 1.1), v.clone().normalize(), 220);
    }
    t.sp = sp;
    return t.t < 4 && sp > 4;
  }

  // =============================================================================== every frame
  update(dt: number) {
    const g = this.g;
    const keep = <T>(l: T[], f: (x: T, i: number) => boolean) => {
      for (let i = l.length - 1; i >= 0; i--) if (!f(l[i], i)) l.splice(i, 1);
    };
    this.spin += dt;
    if (this.flashK > 0) {
      this.flashK = Math.max(0, this.flashK - dt * (this.flashK > 0.7 ? 1.4 : 0.8));
      this.flash.style.opacity = String(Math.min(0.94, this.flashK));
    }
    keep(this.orbitals, (o) => this.stepOrbital(o, dt));
    keep(this.nukes, (n) => this.stepNuke(n, dt));
    for (let i = this.sharks.length - 1; i >= 0; i--) this.stepShark(this.sharks[i], dt, i);
    keep(this.storms, (s) => this.stepStorm(s, dt));
    keep(this.blades, (b) => this.stepBlade(b, dt));
    keep(this.bees, (b) => this.stepBee(b, dt));
    keep(this.bombs, (b) => {
      b.vel.y -= 9.8 * dt;
      const next = b.pos.clone().addScaledVector(b.vel, dt);
      const hit = this.a.sweep(b.pos, next, 0.15);
      b.mesh.rotation.x += dt * 5;
      if (b.kind === 'nuke') {
        b.mesh.lookAt(next);
        g.fx.trail(b.pos, 0.6, 0.7);
      }
      if (hit || next.y < -2) {
        const at = hit ? b.pos.clone().addScaledVector(b.vel.clone().normalize(), hit.t) : next;
        b.mesh.removeFromParent();
        if (b.kind === 'nuke') this.nukeAt(at);
        else this.startStorm(at);
        return false;
      }
      b.pos.copy(next);
      b.mesh.position.copy(b.pos);
      return true;
    });
    for (let i = this.puffs.length - 1; i >= 0; i--) if (this.puffs[i]) this.stepPuff(this.puffs[i], dt, i);
    if (this.held) this.stepHeld(dt);
    keep(this.thrown, (t) => this.stepThrown(t, dt));
    for (const [h, c] of this.cold) {
      if (h.life !== c.life || h.gibbed || !h.root.parent) {
        this.cold.delete(h);
        continue;
      }
      c.t += dt;
      if (h.frozen) {
        // half an hour in the sun
        if (c.t > 16) {
          h.frozen = false;
          h.onShatter = null;
          for (const o of h.stuck.filter((m) => (m as THREE.Mesh).material === iceMaterial)) o.removeFromParent();
          h.wounds.ice(0.3);
          c.k = 0.3;
        }
      } else if (c.t > 1) {
        c.k -= dt * 0.3;
        h.wounds.ice(Math.max(0, c.k));
        if (c.k <= 0) this.cold.delete(h);
      }
    }
    for (let i = this.ice.length - 1; i >= 0; i--) {
      const s = this.ice[i];
      s.t += dt;
      const k = Math.min(1, s.t * 3 + 0.2) * Math.min(1, Math.max(0, (34 - s.t) / 6));
      s.mesh.scale.setScalar(Math.max(0.01, s.r * k));
      if (s.t > 34) {
        s.mesh.removeFromParent();
        this.ice.splice(i, 1);
      }
    }
    this.bolts.update(dt, g.d.camera.position);
  }

  /** the moving parts of the gun in his hands */
  pose(gun: THREE.Object3D, dt: number) {
    const b = gun.getObjectByName('barrels');
    if (b) b.rotation.z += dt * (this.held ? 9 : 2.5);
    const s = gun.getObjectByName('barrels2');
    if (s) s.rotation.y -= dt * 26;
    const r = gun.getObjectByName('round');
    if (r) r.visible = this.a.clip.nuke > 0;
  }
}
