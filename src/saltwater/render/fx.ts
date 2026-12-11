import * as THREE from 'three';

/**
 * Particles in one pooled system (soft round sprites, additive for sparks and flashes, normal
 * for smoke and dust), short-lived tracer lines and a muzzle-flash light.
 */

interface P {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  size: number; grow: number;
  r: number; g: number; b: number; a: number;
  drag: number; grav: number;
  add: boolean;
  seed: number;
}

const N = 2600;

/** a puff of smoke: soft lumps, not a round dot */
function puffTex() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.27, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, R = S * (0.09 + r() * 0.13);
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    const l = Math.round(205 + r() * 50);
    gr.addColorStop(0, `rgba(${l},${l},${l},0.3)`);
    gr.addColorStop(1, `rgba(${l},${l},${l},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function spriteTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// each particle a square facing the camera, its size in metres; it thins out as the lens goes into it
const VS = /* glsl */ `
attribute vec3 iPos;
attribute float aSize;
attribute vec4 aCol;
attribute float aSeed;
varying vec4 vCol;
varying vec2 vP;
varying vec2 vQ;
void main() {
  vCol = aCol;
  vec2 q = position.xy;
  float a = aSeed * 6.2831853 + aCol.a * 0.7;
  vP = q;
  vQ = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float s = aSize * 1.15;
  vCol.a *= smoothstep(0.25 + s * 0.25, 1.2 + s * 0.8, -mv.z);
  mv.xy += q * s;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */ `
uniform sampler2D tSprite;
varying vec4 vCol;
varying vec2 vP;
varying vec2 vQ;
void main() {
  vec4 s = texture2D(tSprite, vQ * 0.98 + 0.5);
  s.a *= 1.0 - smoothstep(0.4, 0.5, length(vP));
  gl_FragColor = vec4(vCol.rgb * s.rgb, vCol.a * s.a);
  if (gl_FragColor.a < 0.003) discard;
  // (these two do nothing when a later pass does the film look)
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Fx {
  private ps: P[] = [];
  private geos: THREE.InstancedBufferGeometry[] = [];
  private tracers: { line: THREE.Line; life: number }[] = [];
  readonly flash: THREE.PointLight;
  private flashT = 0;
  private lit = false;
  readonly boom: THREE.PointLight;
  private boomT = 0;
  private tracerMat = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });

  constructor(private scene: THREE.Scene) {
    const tex = spriteTex(), puff = puffTex();
    for (const add of [false, true]) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3));
      g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(N), 1));
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(N), 1));
      g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4));
      g.instanceCount = 0;
      const m = new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS,
        uniforms: { tSprite: { value: add ? tex : puff } },
        transparent: true,
        depthWrite: false,
        blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const p = new THREE.Mesh(g, m);
      p.frustumCulled = false;
      p.renderOrder = add ? 5 : 4;
      scene.add(p);
      this.geos.push(g);
    }
    // (one light for muzzle flashes and explosions both: every light in the scene costs every lit pixel a
    // loop iteration, even at zero intensity)
    this.flash = new THREE.PointLight(0xffb066, 0, 60, 1.8);
    scene.add(this.flash);
    this.boom = this.flash;
  }

  private emit(p: Partial<P> & { x: number; y: number; z: number }) {
    if (this.ps.length >= N * 2) this.ps[Math.floor(Math.random() * this.ps.length)] = this.ps.pop()!;
    this.ps.push({ vx: 0, vy: 0, vz: 0, life: 1, max: 1, size: 0.3, grow: 0, r: 1, g: 1, b: 1, a: 1, drag: 1, grav: 0, add: false, seed: Math.random(), ...p } as P);
  }

  muzzle(at: THREE.Vector3, dir: THREE.Vector3) {
    for (let i = 0; i < 5; i++) {
      const s = Math.random() * 0.6;
      this.emit({ x: at.x + dir.x * s, y: at.y + dir.y * s, z: at.z + dir.z * s, vx: dir.x * 4, vy: dir.y * 4, vz: dir.z * 4, life: 0.06, max: 0.06, size: 0.35 - s * 0.3, r: 1, g: 0.75, b: 0.35, a: 1, add: true });
    }
    if (this.boomT > 0) return;
    this.flash.position.copy(at);
    this.flash.intensity = 30;
    this.flashT = 0.05;
  }

  tracer(a: THREE.Vector3, b: THREE.Vector3) {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const l = new THREE.Line(g, this.tracerMat);
    l.frustumCulled = false;
    this.scene.add(l);
    this.tracers.push({ line: l, life: 0.06 });
  }

  sparks(at: THREE.Vector3, n = 10, normal?: THREE.Vector3) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(3 + Math.random() * 5);
      if (normal) v.addScaledVector(normal, 3);
      this.emit({ x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, life: 0.3 + Math.random() * 0.3, max: 0.5, size: 0.06, r: 1, g: 0.7, b: 0.3, a: 1, add: true, grav: 9, drag: 0.98 });
    }
    // dust puff
    for (let i = 0; i < 3; i++) this.emit({ x: at.x, y: at.y, z: at.z, vx: (Math.random() - 0.5) * 0.8, vy: 0.4, vz: (Math.random() - 0.5) * 0.8, life: 0.8, max: 0.8, size: 0.25, grow: 0.8, r: 0.6, g: 0.58, b: 0.55, a: 0.5 });
  }

  /** a hit on a person: a small dark puff (kept restrained) */
  hit(at: THREE.Vector3) {
    for (let i = 0; i < 6; i++) this.emit({ x: at.x, y: at.y, z: at.z, vx: (Math.random() - 0.5) * 1.5, vy: Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.5, life: 0.4, max: 0.4, size: 0.12, grow: 0.2, r: 0.35, g: 0.03, b: 0.03, a: 0.8, grav: 6 });
  }

  /** one drop of blood: dark red, heavy, it falls */
  blood(at: THREE.Vector3, vel: THREE.Vector3, size = 0.08) {
    const c = 0.13 + Math.random() * 0.1;
    this.emit({ x: at.x, y: at.y, z: at.z, vx: vel.x, vy: vel.y, vz: vel.z, life: 0.7 + Math.random() * 0.5, max: 1.1, size, grow: -0.02, r: c, g: 0.008, b: 0.012, a: 0.95, grav: 9.8, drag: 0.985 });
  }

  /** a red mist hanging after a hit */
  bloodMist(at: THREE.Vector3, vel: THREE.Vector3) {
    const k = 0.1 + Math.random() * 0.3;
    this.emit({ x: at.x + (Math.random() - 0.5) * 0.2, y: at.y + (Math.random() - 0.5) * 0.2, z: at.z + (Math.random() - 0.5) * 0.2, vx: vel.x * k + (Math.random() - 0.5) * 1.8, vy: vel.y * k * 0.7 + (Math.random() - 0.3) * 1.2, vz: vel.z * k + (Math.random() - 0.5) * 1.8, life: 0.35 + Math.random() * 0.5, max: 0.8, size: 0.1 + Math.random() * 0.12, grow: 0.9, r: 0.2, g: 0.008, b: 0.011, a: 0.22, drag: 0.92, grav: 1.2 });
  }

  /** a column of fire (the flamethrower): flame thrown along vel that rises and curls */
  flameJet(at: THREE.Vector3, vel: THREE.Vector3, k = 1) {
    this.emit({ x: at.x, y: at.y, z: at.z, vx: vel.x + (Math.random() - 0.5) * 1.5, vy: vel.y + (Math.random() - 0.5) * 1.5, vz: vel.z + (Math.random() - 0.5) * 1.5, life: 0.45 + Math.random() * 0.25, max: 0.7, size: 0.25 * k, grow: 2.4 * k, r: 1, g: 0.35 + Math.random() * 0.3, b: 0.06, a: 0.95, add: true, drag: 0.93, grav: -2 });
  }

  /** a breath of something very cold: pale, quick, hanging in the air after */
  frost(at: THREE.Vector3, vel: THREE.Vector3) {
    this.emit({ x: at.x, y: at.y, z: at.z, vx: vel.x + (Math.random() - 0.5) * 3, vy: vel.y + (Math.random() - 0.5) * 3, vz: vel.z + (Math.random() - 0.5) * 3, life: 0.9 + Math.random() * 0.4, max: 1.2, size: 0.18, grow: 1.9, r: 0.8, g: 0.93, b: 1, a: 0.28, drag: 0.94, grav: 0.4 });
    if (Math.random() < 0.5) this.emit({ x: at.x, y: at.y, z: at.z, vx: vel.x + (Math.random() - 0.5) * 4, vy: vel.y + (Math.random() - 0.5) * 4, vz: vel.z + (Math.random() - 0.5) * 4, life: 0.7, max: 0.7, size: 0.05, r: 0.5, g: 0.8, b: 1, a: 0.8, add: true, drag: 0.95, grav: 3 });
  }

  /** a small blast: a ball of fire and a ring of sparks, cheap enough for twenty at once */
  pop(at: THREE.Vector3, k = 0.6) {
    for (let i = 0; i < 12; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).normalize().multiplyScalar((2 + Math.random() * 6) * k);
      this.emit({ x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, life: 0.35 + Math.random() * 0.35, max: 0.6, size: (1 + Math.random()) * k, grow: 3 * k, r: 1, g: 0.42 + Math.random() * 0.25, b: 0.08, a: 1, add: true, drag: 0.92 });
    }
    for (let i = 0; i < 7; i++) this.emit({ x: at.x, y: at.y + 0.3, z: at.z, vx: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 1.4 + Math.random(), max: 2.2, size: 0.9 * k, grow: 1.9 * k, r: 0.1, g: 0.1, b: 0.1, a: 0.45, drag: 0.97 });
    this.sparks(at, 12);
    this.boom.position.copy(at).setY(at.y + 1);
    this.boomT = Math.max(this.boomT, 0.2);
  }

  /** a beam of light from a to b (the laser rifle / rail gun) as a line of glints */
  beam(a: THREE.Vector3, b: THREE.Vector3, col: THREE.Color, n = 30, size = 0.12) {
    for (let i = 0; i < n; i++) {
      const t = i / n;
      this.emit({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3, life: 0.25, max: 0.25, size, grow: -0.3, r: col.r, g: col.g, b: col.b, a: 1, add: true });
    }
  }

  /** rubber smoke: thin at the tyre, rolling out wide and fading as it's left behind */
  tyreSmoke(at: THREE.Vector3, k: number) {
    if (Math.random() > k) return;
    const c = 0.78 + Math.random() * 0.12;
    this.emit({ x: at.x + (Math.random() - 0.5) * 0.25, y: at.y + 0.12, z: at.z + (Math.random() - 0.5) * 0.25, vx: (Math.random() - 0.5) * 1.6, vy: 0.35 + Math.random() * 0.5, vz: (Math.random() - 0.5) * 1.6, life: 1.1 + Math.random() * 0.7, max: 1.8, size: 0.3, grow: 1.7, r: c, g: c, b: c * 1.01, a: 0.15 * k, drag: 0.96 });
  }

  /** sand or turf thrown up by a wheel off the road */
  dust(at: THREE.Vector3, vx: number, vz: number, sand: boolean) {
    const [r, g, b] = sand ? [0.74, 0.64, 0.48] : [0.42, 0.38, 0.28];
    this.emit({ x: at.x, y: at.y + 0.15, z: at.z, vx: vx * 0.25 + (Math.random() - 0.5) * 1.5, vy: 0.8 + Math.random() * 1.4, vz: vz * 0.25 + (Math.random() - 0.5) * 1.5, life: 1.5, max: 1.5, size: 0.5, grow: 2.1, r, g, b, a: 0.3, drag: 0.95 });
    if (Math.random() < 0.6) this.emit({ x: at.x, y: at.y + 0.1, z: at.z, vx: -vx * 0.15 + (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2.5, vz: -vz * 0.15 + (Math.random() - 0.5) * 3, life: 0.8, max: 0.8, size: 0.06, r: r * 0.6, g: g * 0.6, b: b * 0.55, a: 1, grav: 9.8 });
  }

  /** the nearest light bar, thrown on the street round it (it borrows the flash light while nothing is going off) */
  beacon: { at: THREE.Vector3; phase: number; k: number } | null = null;

  smoke(at: THREE.Vector3, dark: number) {
    const c = 0.06 + (1 - dark) * 0.5;
    this.emit({ x: at.x + (Math.random() - 0.5) * 0.5, y: at.y, z: at.z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 0.5, vy: 1.2 + Math.random(), vz: (Math.random() - 0.5) * 0.5, life: 2.6, max: 2.6, size: 0.45, grow: 1.5, r: c, g: c, b: c, a: 0.2 + dark * 0.25, drag: 0.98 });
  }

  fire(at: THREE.Vector3) {
    this.emit({ x: at.x + (Math.random() - 0.5) * 0.8, y: at.y, z: at.z + (Math.random() - 0.5) * 0.8, vx: 0, vy: 1.8 + Math.random(), vz: 0, life: 0.6, max: 0.6, size: 0.7, grow: -0.6, r: 1, g: 0.45 + Math.random() * 0.2, b: 0.1, a: 0.9, add: true });
  }

  /** flames licking up off burning ground (a molotov, a flare): deeper orange, thinner, so a patch of them doesn't burn out to white */
  groundFire(at: THREE.Vector3) {
    this.emit({ x: at.x, y: at.y, z: at.z, vx: (Math.random() - 0.5) * 0.4, vy: 1.4 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.4, life: 0.55, max: 0.55, size: 0.55, grow: -0.5, r: 0.9, g: 0.26 + Math.random() * 0.14, b: 0.04, a: 0.55, add: true });
  }

  /** a car going up: fireball, a shock of sparks, black smoke rolling up, debris, a big flash */
  explode(at: THREE.Vector3, k = 1) {
    for (let i = 0; i < 46; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize().multiplyScalar((2 + Math.random() * 7) * k);
      this.emit({ x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, life: 0.5 + Math.random() * 0.5, max: 0.9, size: (1.4 + Math.random() * 1.6) * k, grow: 2.5 * k, r: 1, g: 0.42 + Math.random() * 0.25, b: 0.08, a: 1, add: true, drag: 0.92 });
    }
    for (let i = 0; i < 36; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 1.2 + 0.3, Math.random() - 0.5).normalize().multiplyScalar((1 + Math.random() * 3) * k);
      const c = 0.06 + Math.random() * 0.08;
      this.emit({ x: at.x + v.x * 0.3, y: at.y + 0.5, z: at.z + v.z * 0.3, vx: v.x, vy: v.y + 1.5 * k, vz: v.z, life: 2.4 + Math.random() * 2.2, max: 4.4, size: 1.3 * k, grow: 1.7 * k, r: c, g: c, b: c, a: 0.5, drag: 0.97 });
    }
    for (let i = 0; i < 40; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.3, Math.random() - 0.5).normalize().multiplyScalar(8 + Math.random() * 14);
      this.emit({ x: at.x, y: at.y + 0.5, z: at.z, vx: v.x, vy: v.y, vz: v.z, life: 0.6 + Math.random() * 0.8, max: 1.2, size: 0.12, r: 1, g: 0.75, b: 0.35, a: 1, add: true, grav: 9.8, drag: 0.985 });
    }
    this.debris(at, [0.08, 0.08, 0.08], 26);
    this.boom.position.copy(at).setY(at.y + 2);
    this.boomT = 0.45;
    this.flashT = 0;
  }

  /** rocket exhaust: a lingering grey puff (k = how thick) */
  trail(at: THREE.Vector3, k = 1, grey = 0.75) {
    this.emit({ x: at.x + (Math.random() - 0.5) * 0.2, y: at.y + (Math.random() - 0.5) * 0.2, z: at.z + (Math.random() - 0.5) * 0.2, vx: (Math.random() - 0.5) * 0.4, vy: 0.3 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.4, life: 2.2, max: 2.2, size: 0.35 * k, grow: 1.6 * k, r: grey, g: grey, b: grey, a: 0.45, drag: 0.97 });
  }

  /** the flame out of a nozzle, blowing back along -dir */
  flame(at: THREE.Vector3, dir: THREE.Vector3, k = 1) {
    for (let i = 0; i < 2; i++) this.emit({ x: at.x, y: at.y, z: at.z, vx: -dir.x * 6 + (Math.random() - 0.5), vy: -dir.y * 6 + (Math.random() - 0.5), vz: -dir.z * 6 + (Math.random() - 0.5), life: 0.12, max: 0.12, size: 0.4 * k, grow: -1, r: 1, g: 0.55 + Math.random() * 0.25, b: 0.15, a: 1, add: true });
    if (this.boomT > 0) return;
    this.flash.position.copy(at);
    this.flash.intensity = Math.max(this.flash.intensity, 12 * k);
    this.flashT = Math.max(this.flashT, 0.03);
  }

  /** a ball of colour: a skyrocket going off */
  burstColour(at: THREE.Vector3, col: THREE.Color, n = 90) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(9 + Math.random() * 6);
      const c = Math.random() < 0.25 ? new THREE.Color(1, 0.95, 0.8) : col;
      this.emit({ x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, life: 1.1 + Math.random() * 0.8, max: 1.6, size: 0.22, r: c.r, g: c.g, b: c.b, a: 1, add: true, grav: 3, drag: 0.955 });
    }
  }

  /** a glint along the ray gun's bolt */
  sparkle(at: THREE.Vector3, col: THREE.Color, size = 0.25) {
    this.emit({ x: at.x + (Math.random() - 0.5) * 0.15, y: at.y + (Math.random() - 0.5) * 0.15, z: at.z + (Math.random() - 0.5) * 0.15, vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2, vz: (Math.random() - 0.5) * 1.2, life: 0.35, max: 0.35, size, grow: -0.5, r: col.r, g: col.g, b: col.b, a: 1, add: true });
  }

  /** nitro out of an exhaust: a short blue-white jet that keeps up with the car (vel) */
  nitro(at: THREE.Vector3, back: THREE.Vector3, vel: THREE.Vector2) {
    for (let k = 0; k < 4; k++) {
      const u = k / 4, sp = 5 + Math.random() * 7;
      this.emit({ x: at.x + back.x * u * 0.5, y: at.y + (Math.random() - 0.5) * 0.04, z: at.z + back.z * u * 0.5, vx: vel.x + back.x * sp, vy: (Math.random() - 0.5) * 0.8, vz: vel.y + back.z * sp, life: 0.1, max: 0.1, size: 0.17 - u * 0.06, grow: -0.9, r: 0.35 + u * 0.5, g: 0.65, b: 2.4 - u * 0.8, a: 0.9, add: true, drag: 1 });
    }
  }

  /** a spent case flicked out of the gun */
  brass(at: THREE.Vector3, side: THREE.Vector3) {
    this.emit({ x: at.x, y: at.y, z: at.z, vx: side.x * 2.5 + (Math.random() - 0.5), vy: 2 + Math.random(), vz: side.z * 2.5 + (Math.random() - 0.5), life: 0.9, max: 0.9, size: 0.035, r: 0.95, g: 0.7, b: 0.25, a: 1, grav: 9.8, drag: 0.99 });
  }

  /** a splash (a lure, a fish, a body in the water) */
  splash(at: THREE.Vector3, k = 1) {
    for (let i = 0; i < 14 * k; i++) this.emit({ x: at.x + (Math.random() - 0.5) * 0.3, y: at.y, z: at.z + (Math.random() - 0.5) * 0.3, vx: (Math.random() - 0.5) * 2.5 * k, vy: 1.5 + Math.random() * 2.5 * k, vz: (Math.random() - 0.5) * 2.5 * k, life: 0.7, max: 0.7, size: 0.12 + Math.random() * 0.1, grow: 0.3, r: 0.95, g: 0.97, b: 1, a: 0.7, grav: 9, drag: 0.98 });
  }

  /** white water thrown off a boat's bow and stern */
  spray(at: THREE.Vector3, vel: THREE.Vector3, k: number) {
    if (Math.random() > k) return;
    this.emit({ x: at.x + (Math.random() - 0.5) * 0.6, y: at.y, z: at.z + (Math.random() - 0.5) * 0.6, vx: vel.x + (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2.5 * k, vz: vel.z + (Math.random() - 0.5) * 2, life: 0.9, max: 0.9, size: 0.35, grow: 1.4, r: 0.95, g: 0.97, b: 1, a: 0.55, grav: 6, drag: 0.97 });
  }

  debris(at: THREE.Vector3, col: [number, number, number], n = 12) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 4);
      this.emit({ x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z, life: 1.2, max: 1.2, size: 0.08, r: col[0], g: col[1], b: col[2], a: 1, grav: 9.8, drag: 0.99 });
    }
  }

  update(dt: number) {
    if (this.boomT > 0) {
      this.boomT -= dt;
      this.boom.intensity = Math.max(0, this.boomT / 0.45) * 2600;
    } else if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) this.flash.intensity = 0;
    } else if (this.beacon) {
      const red = (this.beacon.phase * 2) % 1 >= 0.5;
      this.flash.color.setHex(red ? 0xff2018 : 0x2848ff);
      this.flash.position.copy(this.beacon.at);
      this.flash.intensity = this.beacon.k;
      this.lit = true;
    }
    if (this.lit && (!this.beacon || this.boomT > 0 || this.flashT > 0)) {
      // back to being the flash
      this.flash.color.setHex(0xffb066);
      if (this.boomT <= 0 && this.flashT <= 0) this.flash.intensity = 0;
      this.lit = false;
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        t.line.removeFromParent();
        t.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }
    const counts = [0, 0];
    const arrs = this.geos.map((g) => ({ p: g.attributes.iPos.array as Float32Array, d: g.attributes.aSeed.array as Float32Array, s: g.attributes.aSize.array as Float32Array, c: g.attributes.aCol.array as Float32Array }));
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        // (swap-remove: splice in this loop went quadratic in a big fight)
        const last = this.ps.pop()!;
        if (i < this.ps.length) this.ps[i] = last;
        continue;
      }
      p.vy -= p.grav * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy *= d;
      p.vz *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.02 && p.grav > 0) {
        p.y = 0.02;
        p.vy *= -0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      p.size = Math.max(0.01, p.size + p.grow * dt);
      const k = p.add ? 1 : 0;
      const n = counts[k];
      if (n >= N) continue;
      const A = arrs[k];
      A.p[n * 3] = p.x;
      A.p[n * 3 + 1] = p.y;
      A.p[n * 3 + 2] = p.z;
      A.s[n] = p.size;
      A.d[n] = p.seed;
      const fade = Math.min(1, p.life / (p.max * 0.5));
      A.c[n * 4] = p.r * (p.add ? 4 : 1);
      A.c[n * 4 + 1] = p.g * (p.add ? 4 : 1);
      A.c[n * 4 + 2] = p.b * (p.add ? 4 : 1);
      A.c[n * 4 + 3] = p.a * fade;
      counts[k]++;
    }
    this.geos.forEach((g, k) => {
      g.instanceCount = counts[k];
      g.attributes.iPos.needsUpdate = true;
      g.attributes.aSeed.needsUpdate = true;
      g.attributes.aSize.needsUpdate = true;
      g.attributes.aCol.needsUpdate = true;
    });
  }
}
