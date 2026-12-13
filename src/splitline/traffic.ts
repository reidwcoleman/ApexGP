import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buildCar, carMaterial, FLEET } from './vehicles';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Centerline, type Layout, rng, hash, Exits, RAMP } from './road';
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
import { bakeGeometry } from './geo';

/**
 * Highway traffic. Each model (the Kiln cars from Saltwater, in real-world paint colours, and a semi
 * truck) is a handful of instanced meshes; every car's lamps are driven per instance: tail lights,
 * brake lights, turn signals and headlights (aLamp = brake, left, right, lights on).
 * The drivers follow the car ahead (IDM), keep to their lane's pace, change lanes with a signal first,
 * and now and then pull out without looking long enough.
 */

export interface Variant {
  name: string;
  /** level of detail 0 (near) .. 2 (far): each its own instanced meshes and lamp attribute */
  lods: { meshes: THREE.InstancedMesh[]; lamp: THREE.InstancedBufferAttribute }[];
  free: number;
  L: number; W: number; H: number;
  truck: boolean;
  weight: number;
  /** the colours this type comes in ([colour, how common]); each car carries one as its paint's instance colour */
  colors?: [THREE.Color, number][];
}

export interface Car {
  v: Variant; slot: number;
  s: number; d: number; dir: 1 | -1;
  lane: number; from: number; to: number; laneT: number; laneDur: number;
  speed: number; want: number; acc: number;
  signal: 0 | -1 | 1; signalT: number; blinkPhase: number;
  cool: number; passed: boolean; scored: boolean; id: number; yaw: number;
  /** set when this car will pull out into the rider's lane (the hazard) */
  sneaky: boolean;
  prevD?: number;
  vd?: number;
  roll?: number;
  /** the interchange (its bridge station) whose ramp this car is taking, and the one it has decided to pass */
  ramp?: number; rampSkip?: number; mergeT?: number;
  tint?: THREE.Color;
}

const CAR_FILES: [string, number][] = [
  ['sedan_silver', 3], ['sedan_black', 3], ['sedan_white', 3], ['sedan_blue', 1.5], ['suv_black', 2.5], ['suv_white', 2.5], ['suv_slate', 1.5],
  ['pickup_white', 2], ['pickup_black', 1.5], ['pickup_red', 0.8], ['compact_grey', 1.5], ['compact_red', 0.8], ['hatch_white', 1.5], ['hatch_navy', 1.2],
  ['wagon_graphite', 1.2], ['van_white', 1.6], ['coupe_black', 0.8], ['coupe_red', 0.5], ['coupe_silver', 0.8],
];
const PER_VARIANT = 14;
type Part = { geo: THREE.BufferGeometry; mat: THREE.Material; kind?: string };
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const WHITE = new THREE.Color(0xffffff);

const LAMP_GLSL = /* glsl */ `
{
  vec3 e = totalEmissiveRadiance;
  float red = step(e.g * 2.5 + 0.02, e.r);
  float amber = (1.0 - red) * step(e.b * 2.5 + 0.02, e.g) * step(e.g * 1.15, e.r);
  float white = (1.0 - red) * (1.0 - amber);
  float rear = step(vLocal.z, 0.0);
  float sideL = step(0.0, vLocal.x);
  float sig = mix(vLamp.z, vLamp.y, sideL) * uBlink;
  float k = red * (1.1 * vLamp.w * uLampK + vLamp.x * 5.0 + 0.05)
          + amber * (0.04 + sig * 5.0)
          + white * mix(vLamp.w * uHeadK * 2.2 + 0.05, 0.04, rear);
  totalEmissiveRadiance = e * k;
}`;

/**
 * The Kiln cars' materials, made to look like cars: the opaque palette (paint, trim, rubber, chrome)
 * becomes clear-coated where it is glossy (paint and chrome, not tyres or plastics: the clear coat is
 * masked by the palette's own roughness), the glass dark and mirror-like, the underside and wheel
 * wells occluded and a film of road grime low on the body; lamps driven per instance.
 */
const upgraded = new Map<THREE.Material, THREE.Material>();
function upgradeCarMaterial(src: THREE.Material, lod: number, u: { [k: string]: THREE.IUniform }): THREE.Material {
  const key = upgraded.get(src);
  if (key) return key;
  const m0 = src as THREE.MeshStandardMaterial;
  const game = (m0.userData?.game?.key as string | undefined) ?? '';
  const glass = m0.transparent || /glass/.test(game);
  let m: THREE.MeshStandardMaterial;
  if (glass) {
    m = new THREE.MeshPhysicalMaterial({
      color: 0x0b0f12, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.86, depthWrite: false,
      envMapIntensity: 1.6, clearcoat: 0, ior: 1.52, specularIntensity: 1,
    });
    m.userData.twoPass = false;
  } else if (lod < 2) {
    const pm = new THREE.MeshPhysicalMaterial();
    THREE.MeshStandardMaterial.prototype.copy.call(pm, m0);
    pm.clearcoat = 1; pm.clearcoatRoughness = 0.035; pm.envMapIntensity = 1.15;
    m = pm;
  } else {
    m = m0.clone();
  }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = u.uBlink; sh.uniforms.uLampK = u.uLampK; sh.uniforms.uHeadK = u.uHeadK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLamp; varying vec4 vLamp; varying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp; vLocal = position;');
    let f = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBlink; uniform float uLampK; uniform float uHeadK; varying vec4 vLamp; varying vec3 vLocal;');
    if (!glass) {
      f = f
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat lowK = smoothstep(0.08, 0.62, vLocal.y);\ndiffuseColor.rgb *= mix(vec3(0.62, 0.58, 0.52), vec3(1.0), lowK);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat ccMask = smoothstep(0.52, 0.3, roughnessFactor) * mix(0.35, 1.0, lowK);\nroughnessFactor = mix(roughnessFactor, min(1.0, roughnessFactor + 0.25), 1.0 - lowK);')
        .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * ccMask;')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{
  float ao = mix(0.22, 1.0, smoothstep(0.02, 0.5, vLocal.y));
  reflectedLight.indirectDiffuse *= ao;
  reflectedLight.indirectSpecular *= mix(0.35, 1.0, smoothstep(0.02, 0.45, vLocal.y));
}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + LAMP_GLSL);
    }
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `car${glass ? 'g' : lod < 2 ? 'p' : 's'}`;
  m.needsUpdate = true;
  upgraded.set(src, m);
  return m;
}

function patchTruck(mat: THREE.Material, u: { [k: string]: THREE.IUniform }) {
  const m = mat as THREE.MeshStandardMaterial;
  if (m.emissive.getHex() === 0) return m;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = u.uBlink; sh.uniforms.uLampK = u.uLampK; sh.uniforms.uHeadK = u.uHeadK;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLamp; varying vec4 vLamp; varying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp; vLocal = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBlink; uniform float uLampK; uniform float uHeadK; varying vec4 vLamp; varying vec3 vLocal;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + LAMP_GLSL);
  };
  m.customProgramCacheKey = () => 'truckLamp';
  return m;
}

/** a semi: cab + 16 m box trailer, built here (no Kiln truck yet) */
function semiParts(): Part[] {
  const paint = new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.45, metalness: 0.1 });
  const cab = new THREE.MeshStandardMaterial({ color: 0x9b1c1c, roughness: 0.3, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1b, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcbe, roughness: 0.35, metalness: 0.9 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a0a, emissiveIntensity: 1 });
  const amberL = new THREE.MeshStandardMaterial({ color: 0x402000, emissive: 0xff8a00, emissiveIntensity: 1 });
  const head = new THREE.MeshStandardMaterial({ color: 0x404040, emissive: 0xfff4e0, emissiveIntensity: 1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a0d10, roughness: 0.05, metalness: 0.5 });
  const B = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const C = (r: number, w: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).translate(x, y, z);
  const L = 20.5, z0 = -L / 2; // front of the truck faces +z
  const trailer = [B(2.55, 2.75, 15.6, 0, 2.6, z0 + 7.8)];
  const under = [B(2.3, 0.25, 15, 0, 1.1, z0 + 7.8), B(2.5, 0.2, 0.15, 0, 1.0, z0 + 0.05), B(0.02, 0.6, 0.5, 1.1, 0.75, z0 + 0.6), B(0.02, 0.6, 0.5, -1.1, 0.75, z0 + 0.6)];
  const wheels: THREE.BufferGeometry[] = [];
  for (const z of [z0 + 1.6, z0 + 2.9, L / 2 - 4.2, L / 2 - 5.5, L / 2 - 1.3]) for (const x of [-0.95, 0.95]) wheels.push(C(0.52, z > L / 2 - 2 ? 0.32 : 0.6, x, 0.52, z));
  const cabG = [B(2.45, 1.9, 2.4, 0, 2.15, L / 2 - 1.3), B(2.45, 1.0, 1.6, 0, 1.6, L / 2 - 0.2), B(2.3, 0.6, 3.4, 0, 1.0, L / 2 - 3.6)];
  const glassG = [B(2.2, 0.8, 0.05, 0, 2.6, L / 2 - 0.08 - 0.05).rotateX(0)];
  const stacks = [new THREE.CylinderGeometry(0.1, 0.1, 2.2, 10).translate(1.15, 3.0, L / 2 - 2.6), new THREE.CylinderGeometry(0.1, 0.1, 2.2, 10).translate(-1.15, 3.0, L / 2 - 2.6)];
  const tail = [B(0.25, 0.12, 0.04, 1.0, 1.25, z0 - 0.02), B(0.25, 0.12, 0.04, -1.0, 1.25, z0 - 0.02), B(2.3, 0.05, 0.03, 0, 3.92, z0 - 0.02)];
  const amb = [B(0.18, 0.1, 0.04, 0.72, 1.25, z0 - 0.02), B(0.18, 0.1, 0.04, -0.72, 1.25, z0 - 0.02)];
  const heads = [B(0.35, 0.2, 0.05, 0.85, 1.3, L / 2 + 0.6), B(0.35, 0.2, 0.05, -0.85, 1.3, L / 2 + 0.6)];
  // rear doors: seams
  const seams = [B(0.04, 2.6, 0.02, 0, 2.6, z0 - 0.01), B(2.5, 0.06, 0.02, 0, 1.28, z0 - 0.01)];
  const M = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => g.toNonIndexed()));
  return [
    { geo: M(trailer), mat: paint }, { geo: M([...under, ...seams]), mat: dark }, { geo: M(wheels), mat: dark }, { geo: M(cabG), mat: cab },
    { geo: M(glassG), mat: glass }, { geo: M(stacks), mat: steel }, { geo: M(tail), mat: lamp }, { geo: M(amb), mat: amberL }, { geo: M(heads), mat: head },
  ];
}

export class Traffic {
  group = new THREE.Group();
  variants: Variant[] = [];
  cars: Car[] = [];
  u = { uBlink: { value: 0 }, uLampK: { value: 1 }, uHeadK: { value: 1 } };
  shadow: THREE.InstancedMesh;
  glare: THREE.InstancedMesh;
  private glareA: THREE.InstancedBufferAttribute;
  /** this frame's lamps for the road's reflections: x, y, z, r, g, b, strength, distance */
  lamps: number[][] = [];
  private r = rng(4242);
  private nextId = 1;
  density = 1;
  sneakiness = 0.25;
  /** drivers ease off in the wet and the fog */
  speedK = 1;
  /** the road's traffic comes in stretches: open road, steady flow, heavy, a crawl */
  zoneSeed = 1;
  /** how busy the road is at s: 0.35 (open) .. 2.3 (a crawl); 1 is the mode's own density */
  exits: Exits | null = null;
  zoneAt(s: number) {
    return this.zoneBase(s) * (this.exits && this.exits.station(s, 900) >= 0 ? 1.25 : 1);
  }
  private zoneBase(s: number) {
    const L = 650;
    const lvl = (i: number) => {
      if (i <= 0) return 1;
      const h = Math.sin(i * 127.1 + this.zoneSeed * 311.7) * 43758.5453;
      const r = h - Math.floor(h);
      return r < 0.22 ? 0.38 : r < 0.42 ? 0.7 : r < 0.66 ? 1 : r < 0.86 ? 1.55 : 2.3;
    };
    const x = s / L, i = Math.floor(x), f = x - i;
    const t = f * f * (3 - 2 * f);
    return lvl(i) + (lvl(i + 1) - lvl(i)) * t;
  }
  /** traffic slows as it thickens: free flow to about half speed in a crawl */
  zoneSpeed(s: number) { const z = this.zoneAt(s); return z <= 1 ? 1 : Math.max(0.5, 1 - (z - 1) * 0.36); }
  private totalW = 0;

  constructor(private cl: Centerline, private layout: Layout) {
    const sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,0.97)'); grad.addColorStop(0.45, 'rgba(0,0,0,0.85)'); grad.addColorStop(0.75, 'rgba(0,0,0,0.35)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const st = new THREE.CanvasTexture(c);
    this.shadow = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, color: 0x000000, fog: false, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2 }), 160);
    this.shadow.frustumCulled = false;
    this.shadow.count = 0;
    this.shadow.renderOrder = 1;
    // headlight / tail-light glare cards (camera-facing, additive)
    const gg = new THREE.PlaneGeometry(1, 1);
    this.glareA = new THREE.InstancedBufferAttribute(new Float32Array(400 * 4), 4);
    gg.setAttribute('aG', this.glareA);
    const gm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uK: { value: 1 } },
      vertexShader: `attribute vec4 aG; varying vec2 vUv; varying vec3 vCol; varying float vA; uniform float uK;
        void main(){ vUv = uv; vec3 c = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          vec4 mv = viewMatrix * vec4(c, 1.0); float dist = -mv.z;
          float sz = aG.w * (0.6 + dist * 0.012);
          mv.xy += (position.xy * vec2(1.6, 1.0)) * sz;
          gl_Position = projectionMatrix * mv;
          vCol = aG.x > 0.5 ? vec3(1.0, 0.93, 0.8) : vec3(1.0, 0.08, 0.03);
          vA = aG.y * uK * smoothstep(1.0, 6.0, dist) * (1.0 - smoothstep(600.0, 1100.0, dist)); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vCol; varying float vA;
        void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p * vec2(1.0, 1.6));
          float core = exp(-r * r * 18.0); float halo = exp(-r * 3.5) * 0.25; float streak = exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 2.0) * 0.4;
          gl_FragColor = vec4(vCol * (core + halo + streak) * vA, 1.0); }`,
    });
    this.glare = new THREE.InstancedMesh(gg, gm, 400);
    this.glare.frustumCulled = false;
    this.glare.count = 0;
    this.glare.renderOrder = 5;
    this.group.add(this.shadow, this.glare);
  }

  async load(onProgress: (f: number) => void) {
    // the cars are built here (vehicles.ts), a type at a time so the loading bar moves
    const types = [...new Set(FLEET.map((f) => f[0]))];
    const all = FLEET.reduce((a, f) => a + f[4], 0);
    let done = 0;
    for (const type of types) {
      const lv = [buildCar(type, 0), buildCar(type, 1), buildCar(type, 2)];
      await new Promise((r) => setTimeout(r, 0));
      const mine = FLEET.filter((f) => f[0] === type);
      const weight = mine.reduce((a, f) => a + f[4], 0);
      const levels: Part[][] = lv.map((c, li) => c.parts.map(({ geo, kind }) => ({ geo, kind, mat: carMaterial(kind, li, this.u) })));
      this.addVariant(type, levels, lv[0].L, lv[0].W, lv[0].H, false, weight, true, Math.ceil((weight / all) * 250) + 12);
      this.variants[this.variants.length - 1].colors = mine.map((f) => [new THREE.Color(f[2]), f[4]]);
      onProgress(++done / (types.length + 1));
    }
    const semi = semiParts();
    this.addVariant('semi', [semi, semi, semi], 20.5, 2.55, 4.0, true, 2.2);
    onProgress(1);
  }

  private addVariant(name: string, levels: Part[][], L: number, W: number, H: number, truck: boolean, weight: number, ready = false, cap = PER_VARIANT) {
    const n = truck ? 8 : cap;
    const lods = levels.map((parts, li) => {
      const lamp = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      lamp.setUsage(THREE.DynamicDrawUsage);
      const meshes = parts.map(({ geo, mat, kind }) => {
        // (each variant and level needs its own lamp attribute, so its own copy of the geometry's header)
        let g: THREE.BufferGeometry;
        if (ready) { g = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]); if (geo.index) g.setIndex(geo.index); }
        else g = levels.indexOf(parts) < li ? geo.clone() : geo;
        g.setAttribute('aLamp', lamp);
        const im = new THREE.InstancedMesh(g, ready ? mat : truck ? patchTruck(mat, this.u) : upgradeCarMaterial(mat, li, this.u), n);
        im.castShadow = li < 2 && (!kind || kind === 'paint' || kind === 'matte'); im.receiveShadow = true;
        if (kind === 'paint') { im.setColorAt(0, WHITE); im.instanceColor!.setUsage(THREE.DynamicDrawUsage); im.userData.paint = true; }
        im.count = 0;
        im.visible = false;
        im.frustumCulled = false;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(im);
        return im;
      });
      return { meshes, lamp };
    });
    this.variants.push({ name, lods, free: n, L, W, H, truck, weight });
    this.totalW += weight;
  }

  reset() {
    for (const c of this.cars) this.release(c);
    this.cars = [];
  }

  setRoad(cl: Centerline, layout: Layout) {
    this.reset();
    this.cl = cl;
    this.layout = layout;
    // the outside lane of the rider's carriageway
    this.rightLane = layout.lanes.reduce((b, l, i) => (l.dir > 0 && l.d > layout.lanes[b].d ? i : b), layout.lanes.findIndex((l) => l.dir > 0));
  }
  private rightLane = 0;

  drop(c: Car) { this.release(c); }

  private release(c: Car) {
    c.v.free++;
  }

  private pickVariant(truckOK: boolean): Variant | null {
    for (let tries = 0; tries < 8; tries++) {
      let x = this.r() * this.totalW;
      for (const v of this.variants) {
        x -= v.weight;
        if (x <= 0) {
          if (v.truck && !truckOK) break;
          if (v.free > 0) return v;
          break;
        }
      }
    }
    return null;
  }

  /** pace each lane drives at (m/s): the left lanes faster */
  private laneSpeed(lane: number) {
    const L = this.layout.lanes[lane];
    const same = this.layout.lanes.filter((l) => l.dir === L.dir).map((l) => Math.abs(l.d)).sort((a, b) => a - b);
    const rank = same.indexOf(Math.abs(L.d)); // 0 = innermost (fast lane)
    const kmh = this.layout.kind === 'divided' ? [128, 114, 102][rank] ?? 100 : [96, 88][rank] ?? 90;
    return (kmh + (this.r() - 0.5) * 16) / 3.6;
  }

  private spawn(s: number, lane: number) {
    const L = this.layout.lanes[lane];
    const same = this.layout.lanes.filter((l) => l.dir === L.dir).map((l) => Math.abs(l.d)).sort((a, b) => a - b);
    const truckOK = Math.abs(L.d) !== same[0] || same.length === 1 || this.layout.kind === 'twoway';
    const v = this.pickVariant(truckOK);
    if (!v) return;
    // room?
    for (const c of this.cars) if (c.lane === lane && Math.abs(c.s - s) < (c.v.L + v.L) / 2 + 14) return;
    v.free--;
    const slot = 0;
    let tint: THREE.Color | undefined;
    if (v.colors) { let x = this.r() * v.colors.reduce((a, c) => a + c[1], 0); tint = v.colors[0][0]; for (const [col, w] of v.colors) { x -= w; if (x <= 0) { tint = col; break; } } }
    let want = this.laneSpeed(lane);
    if (v.truck) want = Math.min(want, (92 + this.r() * 8) / 3.6);
    const zs = this.zoneSpeed(s);
    const car: Car = {
      v, slot, tint, s, d: L.d, dir: L.dir, lane, from: lane, to: lane, laneT: 1, laneDur: 3,
      speed: want * zs, want, acc: 0, signal: 0, signalT: 0, blinkPhase: this.r(), cool: 4 + this.r() * 10, passed: false, scored: false, id: this.nextId++, yaw: 0,
      sneaky: this.r() < this.sneakiness,
    };
    this.cars.push(car);
  }

  /** fill the road at the start of a ride */
  populate(s0: number) {
    for (let lane = 0; lane < this.layout.lanes.length; lane++) {
      const L = this.layout.lanes[lane];
      const per = (L.dir > 0 ? 1 / 70 : 1 / 110) * this.density;
      for (let s = s0 - 150; s < s0 + 1300; s += 1 / (per * this.zoneAt(s)) * (0.5 + this.r())) if (Math.abs(s - s0) > 30 || L.dir < 0) this.spawn(s, lane);
    }
  }

  private leaderGap(c: Car, lane: number, bike: { s: number; d: number; speed: number }): { gap: number; speed: number } {
    let gap = 1e9, speed = 0;
    const Ld = c.ramp !== undefined ? c.d : this.layout.lanes[lane].d;
    for (const o of this.cars) {
      if (o === c || o.dir !== c.dir) continue;
      if (o.lane !== lane && o.to !== lane) continue;
      // (a ramp's cars share the right lane's number: they count only where they are actually in the way)
      if ((o.ramp !== undefined || c.ramp !== undefined) && Math.abs(o.d - c.d) > 2.3) continue;
      const ds = (o.s - c.s) * c.dir;
      if (ds <= 0) continue;
      const g = ds - (o.v.L + c.v.L) / 2;
      if (g < gap) { gap = g; speed = o.speed; }
    }
    // the rider, if right in front (drivers do see a bike that is in their lane)
    const db = (bike.s - c.s) * c.dir;
    if (db > 0 && Math.abs(bike.d - Ld) < 1.4) {
      const g = db - c.v.L / 2 - 1.1;
      if (g < gap) { gap = g; speed = bike.speed * c.dir; }
    }
    return { gap, speed };
  }

  private laneFree(c: Car, lane: number, bike: { s: number; d: number }, careful: boolean) {
    const Ld = this.layout.lanes[lane].d;
    for (const o of this.cars) {
      if (o === c || o.dir !== c.dir) continue;
      if (o.lane !== lane && o.to !== lane) continue;
      if (o.ramp !== undefined && Math.abs(o.d - Ld) > 2.3) continue;
      const ds = (o.s - c.s) * c.dir;
      const need = (o.v.L + c.v.L) / 2 + (ds > 0 ? 10 : 18 + Math.max(0, o.speed - c.speed) * 3);
      if (Math.abs(ds) < need) return false;
    }
    if (careful) {
      const db = (bike.s - c.s) * c.dir;
      if (Math.abs(bike.d - Ld) < 2.2 && db > -45 && db < 14) return false;
    }
    return true;
  }

  update(dt: number, t: number, bike: { s: number; d: number; speed: number }, events: (e: { kind: 'pass'; car: Car; gap: number; rel: number }) => void) {
    const lanes = this.layout.lanes;
    this.u.uBlink.value = (t * 1.5) % 1 < 0.55 ? 1 : 0;
    for (const c of this.cars) {
      // ---- lane changes
      c.cool -= dt;
      if (c.laneT < 1) {
        if (c.signalT > 0) c.signalT -= dt;
        else {
          c.laneT = Math.min(1, c.laneT + dt / c.laneDur);
          if (c.laneT >= 1) { c.lane = c.to; c.from = c.to; c.signal = 0; c.cool = 6 + this.r() * 14; }
        }
      } else if (c.cool <= 0 && c.ramp === undefined) {
        c.cool = 2 + this.r() * 4;
        const opts = lanes.map((l, i) => i).filter((i) => lanes[i].dir === c.dir && Math.abs(Math.abs(lanes[i].d) - Math.abs(lanes[c.lane].d)) < 4.5 && i !== c.lane);
        // sneaky: pull into the rider's lane as the rider comes up behind
        const db = (bike.s - c.s) * c.dir;
        const bikeLane = opts.find((i) => Math.abs(bike.d - lanes[i].d) < 1.7);
        const blind = c.sneaky && bikeLane !== undefined && db < -25 && db > -90 && bike.speed - c.speed > 12;
        let target = -1;
        if (blind) target = bikeLane!;
        else if (opts.length && this.r() < 0.35) {
          const i = opts[Math.floor(this.r() * opts.length)];
          const lead = this.leaderGap(c, c.lane, bike);
          const leadT = this.leaderGap(c, i, bike);
          const slowed = lead.gap < 60 && lead.speed < c.want - 3;
          if ((slowed && leadT.gap > lead.gap + 20) || this.r() < 0.15) if (!c.v.truck || Math.abs(lanes[i].d) > Math.abs(lanes[c.lane].d)) target = i;
        }
        if (target >= 0 && this.laneFree(c, target, bike, !blind)) {
          c.to = target; c.laneT = 0; c.signal = Math.sign((lanes[target].d - lanes[c.lane].d) * c.dir) as 1 | -1;
          c.signalT = blind ? 0.45 + this.r() * 0.4 : 1.6 + this.r() * 1.2;
          c.laneDur = blind ? 2.1 : 3.2 + this.r() * 1.5;
          if (blind) c.sneaky = false;
        }
      }
      const k = c.laneT < 1 && c.signalT <= 0 ? (1 - Math.cos(c.laneT * Math.PI)) / 2 : c.laneT >= 1 ? 1 : 0;
      const dPrev = c.d;
      c.prevD = c.d;
      c.d = lanes[c.from].d + (lanes[c.to].d - lanes[c.from].d) * k;
      // ---- interchanges: some of the right lane's cars take the exit, cross the bridge and merge back from the on-ramp
      let rampV = 1e9;
      const E = this.exits;
      if (E && E.at.length && c.dir > 0) {
        if (c.ramp === undefined && c.laneT >= 1 && c.lane === this.rightLane) {
          const x = E.station(c.s);
          if (x >= 0 && x !== c.rampSkip) {
            if (c.s - x < -RAMP.full - 30 && !c.v.truck && hash(c.id * 7.31 + x * 0.017) < 0.36) { c.ramp = x; c.mergeT = 0; c.sneaky = false; }
            else c.rampSkip = x;
          }
        }
        if (c.ramp !== undefined) {
          const u = c.s - c.ramp, a = Math.abs(u), R = E.ramp(c.s);
          const laneD = lanes[c.lane].d;
          if (!R || (u > 0 && (c.mergeT ?? 0) >= 1)) { c.rampSkip = c.ramp; c.ramp = undefined; c.signal = 0; c.cool = 5; }
          else if (u < 0) {
            // across into the exit lane, then away with the ramp
            c.d = laneD + (R.d - laneD) * sstep(RAMP.reach - 10, RAMP.full - 40, a);
            c.signal = a > RAMP.split - 30 ? 1 : 0; c.signalT = 0;
            rampV = RAMP.speed + (c.want - RAMP.speed) * sstep(RAMP.split - 30, RAMP.full, a);
          } else {
            // down the on-ramp, up to speed, and across into the right lane when there is room
            rampV = RAMP.speed + (c.want - RAMP.speed) * sstep(RAMP.rise0 - 40, RAMP.split + 60, a);
            if (a > RAMP.split + 30) {
              c.signal = -1; c.signalT = 0;
              if ((c.mergeT ?? 0) > 0 || this.laneFree(c, c.lane, bike, true)) c.mergeT = Math.min(1, (c.mergeT ?? 0) + dt / 3.4);
              else rampV = Math.min(rampV, 3 + Math.max(0, RAMP.reach - 40 - a) * 0.22); // no gap yet: ease off before the lane runs out
            }
            const m = c.mergeT ?? 0;
            c.d = R.d + (laneD - R.d) * ((1 - Math.cos(m * Math.PI)) / 2);
          }
        }
      }
      // ---- speed (IDM)
      const lead = this.leaderGap(c, c.laneT < 1 ? c.to : c.lane, bike);
      const lead2 = c.laneT < 1 ? this.leaderGap(c, c.from, bike) : lead;
      const L = lead.gap < lead2.gap ? lead : lead2;
      const v = c.speed, v0 = Math.max(1, Math.min(rampV, c.want * this.speedK * this.zoneSpeed(c.s))), a = 1.6, b = 2.5, T = 1.3, s0 = 4;
      const dv = v - L.speed * 1;
      const sStar = s0 + v * T + (v * dv) / (2 * Math.sqrt(a * b));
      let acc = a * (1 - Math.pow(v / v0, 4) - (L.gap < 1e8 ? Math.pow(Math.max(sStar, 0) / Math.max(L.gap, 0.5), 2) : 0));
      acc = Math.max(-8, Math.min(a, acc));
      c.acc = acc;
      c.speed = Math.max(0, c.speed + acc * dt);
      c.s += c.speed * c.dir * dt;
      c.yaw = Math.atan2((c.d - dPrev) * c.dir, Math.max(0.5, c.speed * dt));
      // body roll in a lane change (a sprung mass on soft springs, lagging the steering)
      if (dt > 0) {
        const vd = (c.d - dPrev) / dt;
        const ad = (vd - (c.vd ?? vd)) / dt;
        c.vd = vd;
        const want = THREE.MathUtils.clamp(ad * 0.02 * c.dir, -0.05, 0.05);
        c.roll = (c.roll ?? 0) + (want - (c.roll ?? 0)) * Math.min(1, dt * 4);
      }
      // ---- the rider passing (or being passed)
      const rel = (c.s - bike.s);
      const behind = rel < 0;
      if (c.dir > 0) {
        if (behind && !c.passed) {
          c.passed = true;
          const gap = Math.abs(bike.d - c.d) - c.v.W / 2 - 0.35;
          events({ kind: 'pass', car: c, gap, rel: bike.speed - c.speed });
        } else if (!behind) c.passed = false;
      } else if (behind && !c.passed) {
        c.passed = true;
        const gap = Math.abs(bike.d - c.d) - c.v.W / 2 - 0.35;
        events({ kind: 'pass', car: c, gap, rel: bike.speed + c.speed });
      }
    }
    // despawn + spawn
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      const rel = c.s - bike.s;
      if (rel < -260 || rel > 1700) { this.release(c); this.cars.splice(i, 1); }
    }
    for (let lane = 0; lane < lanes.length; lane++) {
      const L = lanes[lane];
      const per = (L.dir > 0 ? 1 / 70 : 1 / 110) * this.density;
      // expected new cars entering the far edge this frame: ~ (bike speed relative to lane) * density
      const relV = L.dir > 0 ? Math.max(0, bike.speed - 30) : bike.speed + 30;
      const far = bike.s + 1250 + this.r() * 400;
      if (this.r() < relV * dt * per * this.zoneAt(far)) this.spawn(far, lane);
      // faster traffic catching up from behind a slow rider
      if (L.dir > 0 && bike.speed < 25 && this.r() < (30 - bike.speed) * dt * per * 0.5) this.spawn(bike.s - 240, lane);
    }
  }

  private P = new THREE.Vector3();
  private M = new THREE.Matrix4();
  private Q = new THREE.Quaternion();
  private E = new THREE.Euler(0, 0, 0, 'YXZ');
  private S = new THREE.Vector3(1, 1, 1);

  /** write every car's matrix and lamps */
  sync(lightsOn: number, camPos: THREE.Vector3) {
    let sh = 0, gl = 0;
    this.lamps.length = 0;
    const ga = this.glareA.array as Float32Array;
    const used = new Map<Variant, number[]>();
    for (const c of this.cars) {
      const dx = this.cl.x[Math.min(this.cl.x.length - 1, Math.max(0, Math.round(c.s / 4)))] - camPos.x;
      const dz = this.cl.z[Math.min(this.cl.z.length - 1, Math.max(0, Math.round(c.s / 4)))] - camPos.z;
      const dd = Math.hypot(dx, dz);
      const lod = dd < 40 ? 0 : dd < 130 ? 1 : 2;
      const u = used.get(c.v) ?? [0, 0, 0];
      used.set(c.v, u);
      const k = u[lod]++;
      c.slot = k;
      const level = c.v.lods[lod];
      const h = this.cl.at(c.s, c.d, this.P);
      let slope = this.cl.slopeAt(c.s);
      if (c.ramp !== undefined && this.exits) { const sf = this.exits.surface(c.s, c.d); if (sf) { this.P.y += sf.h; slope += sf.slope; } }
      const yaw = (c.dir > 0 ? Math.PI - h : -h) - c.yaw * (c.dir > 0 ? 1 : -1);
      const bounce = Math.sin(c.s * 0.9 + c.id) * 0.004 + Math.sin(c.s * 2.3 + c.id * 3) * 0.002;
      this.E.set(-Math.atan(slope * c.dir) - THREE.MathUtils.clamp(c.acc, -8, 3) * 0.0045 + bounce, yaw, c.roll ?? 0);
      this.P.y += bounce * 2;
      this.Q.setFromEuler(this.E);
      this.M.compose(this.P, this.Q, this.S);
      for (const m of level.meshes) { m.setMatrixAt(c.slot, this.M); if (c.tint && m.userData.paint) m.setColorAt(c.slot, c.tint); }
      const la = level.lamp.array as Float32Array;
      la[c.slot * 4] = c.acc < -0.6 || c.speed < 1 ? 1 : 0;
      la[c.slot * 4 + 1] = c.signal * c.dir < 0 ? 1 : 0;
      la[c.slot * 4 + 2] = c.signal * c.dir > 0 ? 1 : 0;
      la[c.slot * 4 + 3] = lightsOn;
      // contact shadow
      if (sh < 160) {
        this.M.compose(this.P.clone().setY(this.P.y + 0.03), this.Q, this.S.set(c.v.W * 1.35, 1, c.v.L * 1.15));
        this.shadow.setMatrixAt(sh++, this.M);
        this.S.set(1, 1, 1);
      }
      // glare: oncoming headlights, tail lights at night
      const dist = this.P.distanceTo(camPos);
      if (gl < 398 && dist < 1100) {
        const fwdSign = c.dir > 0 ? -1 : 1; // which end faces the rider: oncoming = front
        void fwdSign;
        for (const side of [-1, 1]) {
          const lx = side * (c.v.W / 2 - 0.3);
          const ly = c.v.truck ? 1.25 : 0.72;
          const fx = Math.sin(h), fz = -Math.cos(h);
          const rx = Math.cos(h), rz = Math.sin(h);
          const along = (c.dir > 0 ? -1 : 1) * (c.v.L / 2 - 0.1);
          this.M.makeTranslation(this.P.x + rx * lx + fx * along, this.P.y + ly, this.P.z + rz * lx + fz * along);
          this.glare.setMatrixAt(gl, this.M);
          const head = c.dir < 0;
          const brake = la[c.slot * 4] > 0;
          ga[gl * 4] = head ? 1 : 0;
          ga[gl * 4 + 1] = head ? lightsOn * 1.0 : lightsOn * (brake ? 0.55 : 0.18);
          ga[gl * 4 + 2] = 0;
          ga[gl * 4 + 3] = head ? 0.55 : brake ? 0.32 : 0.22;
          gl++;
          if (dist < 160) {
            const w = head ? lightsOn * 2.2 : lightsOn * (brake ? 1.6 : 0.45);
            if (w > 0.01) this.lamps.push([this.P.x + rx * lx + fx * along, this.P.y + ly, this.P.z + rz * lx + fz * along, head ? 1 : 1, head ? 0.88 : 0.06, head ? 0.72 : 0.03, w, dist]);
          }
        }
      }
    }
    this.shadow.count = sh;
    this.shadow.instanceMatrix.needsUpdate = true;
    this.glare.count = gl;
    this.glare.instanceMatrix.needsUpdate = true;
    this.glareA.needsUpdate = true;
    for (const v of this.variants) {
      const u = used.get(v) ?? [0, 0, 0];
      v.lods.forEach((l, i) => {
        for (const m of l.meshes) { m.count = u[i]; m.visible = u[i] > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
        l.lamp.needsUpdate = true;
      });
    }
  }

  /** every car the rider might be touching: [car, ds, dd] */
  near(s: number, d: number, range = 14) {
    return this.cars.filter((c) => Math.abs(c.s - s) < range + c.v.L / 2 && Math.abs(c.d - d) < 4);
  }
}
