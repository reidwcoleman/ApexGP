import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Centerline, fbm1 } from './road';
import { bakeGeometry } from './geo';

/**
 * The bike and the rider's head. Physics in road coordinates (s along, d across, psi = heading off the
 * road's): an engine with a torque curve and six gears, aero drag and rolling resistance, traction and
 * wheelie limits, lean-to-turn steering (yaw rate = g tan(lean) / v) with a roll rate that slows with
 * speed, braking traded off against lean. The cockpit is the Kiln model (kiln/splitline/cockpit.kiln.js).
 */

export interface BikeSpec {
  id: string; name: string; blurb: string; color: string;
  hp: number; peakRpm: number; redline: number; idle: number;
  gears: number[]; final: number; mass: number; cda: number; vmax: number;
}

export const BIKES: BikeSpec[] = [
  { id: 'r6', name: 'Vesta 600 RR', blurb: 'Screams to 16,000. Light and quick to lean.', color: '#a3141c', hp: 118, peakRpm: 14300, redline: 16000, idle: 1300, gears: [2.58, 2.0, 1.67, 1.44, 1.29, 1.18], final: 2.73 * 2.07, mass: 265, cda: 0.3, vmax: 76 },
  { id: 'k1', name: 'Corsa 1000 R', blurb: 'Two hundred horsepower. The all-rounder.', color: '#1f5fa8', hp: 205, peakRpm: 13200, redline: 14200, idle: 1200, gears: [2.6, 2.05, 1.76, 1.52, 1.38, 1.27], final: 2.53 * 1.63, mass: 278, cda: 0.32, vmax: 83 },
  { id: 'h2', name: 'Kraken 1400 S', blurb: 'Supercharged torque from anywhere. Heavy.', color: '#1b1c1e', hp: 228, peakRpm: 11000, redline: 12000, idle: 1100, gears: [2.39, 1.95, 1.68, 1.45, 1.3, 1.17], final: 2.47 * 1.6, mass: 310, cda: 0.34, vmax: 83.4 },
];

const G = 9.81, WHEEL_R = 0.31;

export interface Input { throttle: number; brake: number; steer: number; shiftUp: boolean; shiftDown: boolean }

export class BikeSim {
  s = 0; d = 7; psi = 0; v = 0; lean = 0; leanRate = 0;
  gear = 1; rpm = 1200; clutch = 0; shiftT = 0; autoShift = true;
  throttle = 0; brake = 0; latAcc = 0; lonAcc = 0; wheelie = 0; offroad = 0;
  limiter = 0; backfire = 0; distance = 0; topSpeed = 0;
  constructor(public spec: BikeSpec, private cl: Centerline) {
    this.rpm = spec.idle;
  }
  ratio(g = this.gear) { return this.spec.gears[g - 1] * this.spec.final; }
  /** engine torque (Nm) at rpm, full throttle: a sport-bike curve shaped to the spec's peak power */
  torque(rpm: number) {
    const sp = this.spec;
    const x = rpm / sp.peakRpm;
    const peakT = (sp.hp * 745.7) / ((sp.peakRpm * 2 * Math.PI) / 60) * 1.06;
    const shape = sp.id === 'h2' ? 0.82 + 0.25 * x - 0.12 * x * x : 0.55 + 0.75 * x - 0.36 * x * x;
    const fall = rpm > sp.peakRpm ? 1 - (rpm - sp.peakRpm) / (sp.redline - sp.peakRpm) * 0.35 : 1;
    return Math.max(0, peakT * shape * fall);
  }
  step(dt: number, inp: Input) {
    const sp = this.spec;
    this.throttle += (inp.throttle - this.throttle) * Math.min(1, dt * 10);
    this.brake += (inp.brake - this.brake) * Math.min(1, dt * 12);
    // ---- gears
    if (this.shiftT > 0) this.shiftT -= dt;
    const wheelRpm = (this.v / WHEEL_R) * 60 / (2 * Math.PI);
    if (this.autoShift) {
      if (this.rpm > sp.redline * 0.965 && this.gear < 6 && this.shiftT <= 0 && this.throttle > 0.3) this.shift(1);
      else if (this.gear > 1 && wheelRpm * this.ratio(this.gear - 1) < sp.redline * (this.brake > 0.2 ? 0.7 : 0.58) && this.shiftT <= 0) this.shift(-1);
    } else {
      if (inp.shiftUp) this.shift(1);
      if (inp.shiftDown) this.shift(-1);
    }
    const target = Math.max(sp.idle, wheelRpm * this.ratio());
    // clutch slips at take-off
    this.clutch = Math.min(1, this.v / 6);
    const freeRev = sp.idle + this.throttle * (sp.redline * 0.55 - sp.idle);
    let rpm = target * this.clutch + Math.max(target, freeRev) * (1 - this.clutch);
    this.limiter = 0;
    if (rpm >= sp.redline) { rpm = sp.redline - Math.random() * 300; this.limiter = 1; }
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * (this.shiftT > 0 ? 25 : 18));
    // ---- forces
    const shiftCut = this.shiftT > 0.06 ? 0.2 : 1;
    let drive = this.limiter ? 0 : (this.torque(this.rpm) * this.throttle * this.ratio() * 0.9 * shiftCut) / WHEEL_R;
    if (this.v > sp.vmax) drive = Math.min(drive, 0); // the ECU's limiter
    const m = sp.mass;
    // wheelie / traction: at most ~1.05 g forward, less when leaned
    const leanK = Math.cos(this.lean);
    const maxF = m * G * (1.05 * leanK * leanK);
    if (drive > maxF) { this.wheelie = Math.min(1, this.wheelie + dt * 2); drive = maxF; } else this.wheelie = Math.max(0, this.wheelie - dt * 3);
    const aero = 0.5 * 1.2 * sp.cda * (1 + (1 - this.throttle) * 0.25) * this.v * this.v;
    const roll = m * G * 0.016 + 4.5 * this.v;
    const engineBrake = (1 - this.throttle) * (this.rpm / sp.redline) * this.ratio() * 9;
    // brakes: up to 1.15 g upright, traded against cornering grip
    const latG = Math.abs(Math.tan(this.lean));
    const brakeAvail = 1.15 * Math.sqrt(Math.max(0.05, 1 - Math.pow(latG / 1.25, 2)));
    const brakeF = this.brake * brakeAvail * m * G;
    let F = drive - aero - roll - engineBrake - brakeF * Math.sign(this.v);
    if (this.offroad > 0) F -= this.offroad * m * G * 0.35 * Math.sign(this.v);
    const slope = this.cl.slopeAt(this.s);
    F -= m * G * slope;
    this.lonAcc = F / m;
    this.v = Math.max(0, this.v + this.lonAcc * dt);
    if (this.v < 0.3 && inp.throttle < 0.05) this.v = Math.max(0, this.v - 2 * dt);
    this.backfire = this.throttle < 0.1 && this.rpm > sp.redline * 0.55 ? 1 : 0;
    // ---- lean: the bars ask for a lean; with them released the rider holds the road's line (and its curves)
    const vk = this.v * 3.6;
    const maxLean = THREE.MathUtils.degToRad(Math.min(48, 10 + vk * 0.45));
    const kRoad = this.cl.curvAt(this.s);
    const holdYaw = this.psi * 1.6 - kRoad * this.v;
    const holdLean = THREE.MathUtils.clamp(Math.atan((holdYaw * Math.max(this.v, 3)) / G), -0.45, 0.45);
    const free = 1 - Math.min(1, Math.abs(inp.steer) * 1.6);
    const target2 = -inp.steer * maxLean + holdLean * free * (this.v > 4 ? 1 : 0);
    const rate = THREE.MathUtils.lerp(3.0, 1.1, Math.min(1, vk / 300));
    const want = THREE.MathUtils.clamp((target2 - this.lean) * 6, -rate, rate);
    this.leanRate += (want - this.leanRate) * Math.min(1, dt * 8);
    this.lean += this.leanRate * dt;
    // ---- motion in road coordinates
    const k = this.cl.curvAt(this.s);
    let yawRate: number;
    if (this.v > 4) yawRate = (G * Math.tan(this.lean)) / this.v;
    else yawRate = -inp.steer * 0.9 * Math.min(1, this.v / 2);
    this.latAcc = yawRate * this.v;
    const ds = (this.v * Math.cos(this.psi)) / Math.max(0.2, 1 - k * this.d);
    // the lean is right-positive here: tan(lean) > 0 turns toward -d... keep the sign the rider expects
    this.psi += (-yawRate - k * ds) * dt;
    this.psi = THREE.MathUtils.clamp(this.psi, -1.2, 1.2);
    this.s += ds * dt;
    this.d += this.v * Math.sin(this.psi) * dt;
    this.distance += Math.max(0, ds * dt);
    this.topSpeed = Math.max(this.topSpeed, this.v);
  }
  shift(dir: number) {
    const g = this.gear + dir;
    if (g < 1 || g > 6 || this.shiftT > 0) return false;
    if (dir < 0) {
      const wheelRpm = (this.v / WHEEL_R) * 60 / (2 * Math.PI);
      if (wheelRpm * this.ratio(g) > this.spec.redline * 1.02) return false;
    }
    this.gear = g;
    this.shiftT = 0.14;
    return true;
  }
}

// ------------------------------------------------------------------ the cockpit + camera

export class Rider {
  root = new THREE.Group(); // at the contact patch, rolls with the lean
  cockpit = new THREE.Group();
  bars: THREE.Object3D | null = null;
  paint: THREE.MeshStandardMaterial | null = null;
  camera: THREE.PerspectiveCamera;
  head = new THREE.Group();
  lcd: { tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; c: HTMLCanvasElement };
  tacho: { tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; c: HTMLCanvasElement };
  headlight: THREE.SpotLight;
  private lastDash = 0;
  units: 'mph' | 'kmh' = 'mph';

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.05, 6000);
    this.root.add(this.cockpit, this.head);
    this.cockpit.rotation.y = Math.PI; // Kiln faces +z; the bike drives toward local -z
    this.head.position.set(0, 1.23, 0.5);
    this.head.add(this.camera);
    this.camera.rotation.x = -0.15;
    const mk = (w: number, h: number) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return { c, g: c.getContext('2d')!, tex: t };
    };
    this.lcd = mk(320, 224);
    this.tacho = mk(256, 256);
    this.headlight = new THREE.SpotLight(0xfff2de, 0, 180, 0.42, 0.55, 1.4);
    this.headlight.position.set(0, 0.85, -0.75);
    this.headlight.target.position.set(0, 0, -45);
    this.root.add(this.headlight, this.headlight.target);
  }

  async load() {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gl = await loader.loadAsync(`${import.meta.env.BASE_URL}splitline/cockpit.glb`);
    gl.scene.updateMatrixWorld(true);
    // merge by material inside each named group (53 draws -> ~15); 'bars' stays its own node so it can steer
    const groups: Record<string, THREE.Object3D> = {};
    gl.scene.traverse((o) => { if (['bars', 'body', 'sleeves'].includes(o.name)) groups[o.name] = o; });
    for (const [name, grp] of Object.entries(groups)) {
      const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
      grp.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || o.name === 'lcd' || o.name === 'tacho') return;
        const mat = m.material as THREE.Material;
        const pm = mat as THREE.MeshPhysicalMaterial;
        if (pm.transmission > 0) {
          // transmission renders the whole scene again every frame: plain alpha glass instead
          pm.transmission = 0; pm.thickness = 0; pm.transparent = true; pm.opacity = 0.32; pm.depthWrite = false; pm.roughness = Math.min(pm.roughness, 0.08);
        }
        const vc = (mat as THREE.MeshStandardMaterial).vertexColors;
        const g = bakeGeometry(m.geometry, m.matrixWorld, vc ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv']);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (vc && !g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
        if (vc && g.attributes.color.itemSize === 4) {
          const c4 = g.attributes.color.array, c3 = new Float32Array((c4.length / 4) * 3);
          for (let i = 0, j = 0; i < c4.length; i += 4, j += 3) { c3[j] = c4[i]; c3[j + 1] = c4[i + 1]; c3[j + 2] = c4[i + 2]; }
          g.setAttribute('color', new THREE.BufferAttribute(c3, 3));
        }
        if (!byMat.has(mat)) byMat.set(mat, []);
        if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
        byMat.get(mat)!.push(g);
      });
      const node = new THREE.Group();
      node.name = name;
      for (const [mat, gs] of byMat) {
        const merged = mergeGeometries(gs);
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, mat);
        mesh.frustumCulled = false;
        const sm = mat as THREE.MeshStandardMaterial;
        if (sm.name && /car-paint/.test(sm.name)) this.paint = sm;
        node.add(mesh);
      }
      if (name === 'bars') {
        // steer about the steering head (Kiln origin at y 0.86, the axis raked back 24 degrees)
        const outer = new THREE.Group();
        outer.position.set(0, 0.86, 0);
        outer.rotation.x = THREE.MathUtils.degToRad(24);
        const pivot = new THREE.Group();
        const inner = new THREE.Group();
        inner.rotation.x = THREE.MathUtils.degToRad(-24);
        node.position.set(0, -0.86, 0);
        inner.add(node);
        pivot.add(inner);
        outer.add(pivot);
        this.bars = pivot;
        this.cockpit.add(outer);
      } else this.cockpit.add(node);
    }
    // the dash faces: canvases in place of the Kiln parts
    const face = (geo: THREE.BufferGeometry, tex: THREE.Texture, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, toneMapped: true }));
      m.rotation.set(THREE.MathUtils.degToRad(22), Math.PI, 0, 'XYZ');
      const n = new THREE.Vector3(0, Math.sin(THREE.MathUtils.degToRad(22)), -Math.cos(THREE.MathUtils.degToRad(22)));
      m.position.set(x, y, z).addScaledVector(n, 0.004);
      this.cockpit.add(m);
    };
    face(new THREE.PlaneGeometry(0.1, 0.07), this.lcd.tex, -0.055, 0.968, 0.174);
    face(new THREE.CircleGeometry(0.043, 48), this.tacho.tex, 0.06, 0.971, 0.174);
  }

  setPaint(hex: string) {
    if (this.paint) this.paint.color.set(hex);
  }

  /** draw the TFT: speed, gear, rev bar; and the analogue tacho */
  drawDash(sim: BikeSim, t: number, lights: number) {
    if (t - this.lastDash < 1 / 20) return;
    this.lastDash = t;
    const sp = sim.spec;
    {
      const { g, c } = this.lcd;
      g.fillStyle = '#05080a'; g.fillRect(0, 0, c.width, c.height);
      const frac = sim.rpm / sp.redline;
      // rev bar
      const n = 24;
      for (let i = 0; i < n; i++) {
        const on = i / n < frac;
        const hot = i / n > 0.82;
        g.fillStyle = on ? (hot ? (sim.limiter && t % 0.12 < 0.06 ? '#ffffff' : '#ff3b2f') : '#e9f1f5') : '#1a2126';
        g.fillRect(14 + i * 12.2, 16 + (n - i) * 0.6, 9, 22 - (n - i) * 0.6);
      }
      const spd = this.units === 'mph' ? sim.v * 2.23694 : sim.v * 3.6;
      g.fillStyle = '#eef6f8';
      g.font = '700 104px "Barlow", "Arial Narrow", sans-serif';
      g.textAlign = 'right'; g.textBaseline = 'alphabetic';
      g.fillText(String(Math.round(spd)), 230, 160);
      g.font = '600 24px "Barlow", sans-serif';
      g.fillStyle = '#8fa3ad';
      g.fillText(this.units === 'mph' ? 'MPH' : 'KM/H', 230, 196);
      // gear box
      g.strokeStyle = '#e9f1f5'; g.lineWidth = 3;
      g.strokeRect(248, 66, 58, 90);
      g.fillStyle = sim.shiftT > 0 ? '#ffb02e' : '#ffffff';
      g.font = '700 82px "Barlow", sans-serif';
      g.textAlign = 'center';
      g.fillText(String(sim.gear), 277, 145);
      g.font = '600 18px "Barlow", sans-serif'; g.fillStyle = '#8fa3ad';
      g.fillText(sim.autoShift ? 'AUTO' : 'MAN', 277, 188);
      g.textAlign = 'left';
      g.fillText(`TC 3  ·  ${lights > 0.5 ? 'HI' : 'LO'}`, 16, 214);
      this.lcd.tex.needsUpdate = true;
    }
    {
      const { g, c } = this.tacho;
      const W = c.width, cx = W / 2, cy = W / 2, R = W / 2 - 8;
      g.fillStyle = '#07090b'; g.fillRect(0, 0, W, W);
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
      const maxK = Math.ceil(sp.redline / 1000) + 1;
      g.lineCap = 'round';
      for (let k = 0; k <= maxK; k++) {
        const a = a0 + (a1 - a0) * (k / maxK);
        g.strokeStyle = k * 1000 >= sp.redline ? '#ff3b2f' : '#dfe7ea';
        g.lineWidth = 5;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); g.lineTo(cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); g.stroke();
        g.fillStyle = '#c9d3d7'; g.font = '600 24px "Barlow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(k), cx + Math.cos(a) * (R - 44), cy + Math.sin(a) * (R - 44));
      }
      g.strokeStyle = '#ff3b2f'; g.lineWidth = 8;
      g.beginPath(); g.arc(cx, cy, R - 8, a0 + (a1 - a0) * (sp.redline / 1000 / maxK), a1); g.stroke();
      const a = a0 + (a1 - a0) * (sim.rpm / 1000 / maxK);
      g.strokeStyle = '#ff6a1a'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(cx - Math.cos(a) * 14, cy - Math.sin(a) * 14); g.lineTo(cx + Math.cos(a) * (R - 18), cy + Math.sin(a) * (R - 18)); g.stroke();
      g.fillStyle = '#1b1f22'; g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8fa3ad'; g.font = '600 15px "Barlow", sans-serif'; g.fillText('x1000 r/min', cx, cy + 58);
      this.tacho.tex.needsUpdate = true;
    }
  }

  // ---- placing the rig each frame
  private P = new THREE.Vector3();
  private shake = new THREE.Vector3();
  place(sim: BikeSim, cl: Centerline, t: number, dt: number, steerIn: number, fovK: number) {
    const h = cl.at(sim.s, sim.d, this.P);
    this.root.position.copy(this.P);
    const slope = cl.slopeAt(sim.s);
    this.root.rotation.set(0, 0, 0);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = -(h + sim.psi);
    this.root.rotation.x = Math.atan(slope) + sim.wheelie * 0.05 - sim.brake * 0.025 * Math.min(1, sim.v / 10);
    this.root.rotation.z = sim.lean;
    if (this.bars) this.bars.rotation.y = THREE.MathUtils.clamp(-steerIn * 0.06 - sim.leanRate * 0.025, -0.25, 0.25) * (1 + 3 / Math.max(3, sim.v));
    // the head: counter-leans part of the bike's roll, looks into the turn, buffets in the wind
    const v = sim.v;
    const wind = Math.min(1, Math.max(0, (v - 25) / 60));
    const vib = sim.rpm / sim.spec.redline;
    this.shake.set(
      fbm1(t * 9, 3, 3) * 0.006 * wind + Math.sin(t * sim.rpm / 60 * 2) * 0.0006 * vib,
      fbm1(t * 7.3, 5, 3) * 0.005 * wind + fbm1(sim.s / 3, 9, 2) * 0.004 * Math.min(1, v / 20),
      0,
    );
    this.head.position.set(this.shake.x - sim.lean * 0.06, 1.23 + this.shake.y - sim.brake * 0.02, 0.5 - sim.brake * 0.05);
    this.head.rotation.order = 'YXZ';
    this.head.rotation.z = -sim.lean * 0.42 + fbm1(t * 5.1, 11, 2) * 0.012 * wind;
    this.head.rotation.y = -sim.lean * 0.18 + fbm1(t * 3.7, 13, 2) * 0.008 * wind;
    this.head.rotation.x = -0.06 - sim.lonAcc * 0.003 + fbm1(t * 6.2, 17, 2) * 0.006 * wind;
    this.camera.fov = 66 + fovK * 9;
    this.camera.updateProjectionMatrix();
    void dt;
  }
}

// ------------------------------------------------------------------ crash: the rider's body thrown down the road

export class Tumble {
  p = new THREE.Vector3();
  v = new THREE.Vector3();
  q = new THREE.Quaternion();
  w = new THREE.Vector3();
  t = 0;
  settled = false;
  start(cam: THREE.Camera, vel: THREE.Vector3) {
    cam.updateMatrixWorld(true);
    cam.getWorldPosition(this.p);
    cam.getWorldQuaternion(this.q);
    this.v.copy(vel);
    this.v.y += 3 + Math.random() * 3;
    this.w.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 12);
    this.t = 0;
    this.settled = false;
  }
  step(dt: number, groundY: (x: number, z: number) => number) {
    this.t += dt;
    this.v.y -= 9.81 * dt;
    this.p.addScaledVector(this.v, dt);
    const gy = groundY(this.p.x, this.p.z) + 0.25;
    if (this.p.y < gy) {
      this.p.y = gy;
      if (this.v.y < 0) this.v.y = -this.v.y * 0.3;
      const f = Math.exp(-dt * 2.2);
      this.v.x *= f; this.v.z *= f;
      this.w.multiplyScalar(Math.exp(-dt * 1.6));
    }
    const wl = this.w.length();
    if (wl > 1e-4) {
      const dq = new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * dt);
      this.q.premultiply(dq);
    }
    if (this.v.length() < 0.5 && this.t > 1.5) this.settled = true;
  }
}
