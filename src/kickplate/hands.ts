import * as THREE from 'three';
import { GUNS, type GunId } from './arms.ts';
import { armMat, OWN, type ArmPart } from './look.ts';
import type { Actor } from './match.ts';

/**
 * What a player sees of themselves: two gloved hands and a gun, hung on springs. The gun lags a turn, dips with each
 * step, kicks back and up with each round and settles; the sights come up to the middle of the eye.
 */
interface Hold { /** how far under the eye the stock is held when aiming, the muzzle tipped up to the line of sight again: keeps a high comb out of the picture */ dip?: number; at: number[]; sight: number[]; left: number[]; leftRot: number; muzzle: number[] }
/** the grip's place from the eye at the hip (right, down, forward); where the line of sight runs over the grip; the left hand's place on the gun */
const HOLD: Record<GunId, Hold> = {
  carbine: { at: [0.125, -0.175, 0.27], sight: [0, 0.1315, 0.24], left: [0, 0.05, 0.29], leftRot: 0, muzzle: [0, 0.062, 0.56] },
  smg: { at: [0.12, -0.17, 0.29], sight: [0, 0.1265, 0.25], left: [0, 0.048, 0.25], leftRot: 0, muzzle: [0, 0.062, 0.35] },
  shotgun: { at: [0.125, -0.165, 0.28], dip: 0.038, sight: [0, 0.0975, 0.2], left: [0, 0.035, 0.32], leftRot: 0, muzzle: [0, 0.074, 0.63] },
  dmr: { at: [0.13, -0.19, 0.29], sight: [0, 0.137, 0.24], left: [0, 0.035, 0.27], leftRot: 0, muzzle: [0, 0.072, 0.72] },
  pistol: { at: [0.075, -0.135, 0.42], sight: [0, 0.0815, 0.36], left: [0.004, -0.05, 0.016], leftRot: 0.42, muzzle: [0, 0.055, 0.16] },
};
class Spring {
  x = 0; v = 0;
  readonly w: number;
  constructor(w: number) { this.w = w; }
  step(dt: number, to = 0) { const n = Math.ceil(dt / 0.008), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.w * this.w - 1.5 * this.w * this.v) * h; this.x += this.v * h; } return this.x; }
}

export class Hands {
  readonly root = new THREE.Group();
  private readonly gun = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly right: THREE.Mesh;
  private readonly left: THREE.Mesh;
  private now: GunId | null = null;
  private readonly back = new Spring(26);
  private readonly up = new Spring(20);
  private readonly swayX = new Spring(13);
  private readonly swayY = new Spring(13);
  private readonly dip = new Spring(12);
  private aimK = 0; private runK = 0; private drawT = 0; private phase = 0; private boltT = 0; private leanK = 0;
  private lastYaw = 0; private lastPitch = 0;
  readonly flash: THREE.Sprite;
  private flashT = 0;
  readonly muzzle = new THREE.Vector3();

  /** the guns' own finish */
  readonly paint = armMat(true);
  private hitT = 0;
  /** something held up in the other hand */
  private held: THREE.Object3D | null = null;
  private heldK = 0;

  constructor(arms: Map<string, ArmPart>, fpScene: THREE.Object3D) {
    const m = armMat(true);
    for (const [k, p] of arms) {
      const q = new THREE.Mesh(p.geo, k.startsWith('hand') ? m : this.paint);
      q.frustumCulled = false;
      q.receiveShadow = true;
      // (built muzzle along +z; a camera looks along -z)
      this.meshes.set(k, q);
    }
    this.right = this.meshes.get('hand_r')!;
    this.left = this.meshes.get('hand_l')!;
    this.gun.rotation.y = Math.PI;
    this.gun.add(this.right, this.left);
    this.root.add(this.gun);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 2, 64, 64, 60);
    g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.18, 'rgba(255,205,120,.85)'); g.addColorStop(0.5, 'rgba(255,130,40,.22)'); g.addColorStop(1, 'rgba(255,90,20,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    x.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 5; k++) { x.save(); x.translate(64, 64); x.rotate((k / 5) * 6.283 + 0.3); x.fillStyle = 'rgba(255,210,140,.5)'; x.beginPath(); x.moveTo(0, -4); x.lineTo(56, 0); x.lineTo(0, 4); x.fill(); x.restore(); }
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(9, 7, 5), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }));
    this.flash.visible = false;
    fpScene.add(this.root, this.flash);
  }

  shot(id: GunId) {
    const g = GUNS[id];
    this.back.v += 0.9 + g.up * 45;
    this.up.v += 0.9 + g.up * 60;
    this.boltT = 1;
    this.flashT = 0.035;
    this.flash.material.rotation = Math.random() * 6.28;
    this.flash.scale.setScalar(0.24 + Math.random() * 0.1 + (id === 'shotgun' ? 0.16 : 0));
  }
  /** a swing with the butt of it */
  hit() { if (this.kickT < 0.95) this.hitT = 1; }
  /** the boot, up and through */
  private leg: THREE.Mesh | null = null;
  boot(p: ArmPart) { this.leg = new THREE.Mesh(p.geo, armMat(true)); this.leg.frustumCulled = false; this.leg.visible = false; this.root.add(this.leg); }
  private kickT = 0;
  kick() { this.kickT = 1; this.hitT = 0; }
  private stamp(dt: number) {
    const l = this.leg;
    if (!l) return;
    this.kickT = Math.max(0, this.kickT - dt * 2.4);
    l.visible = this.kickT > 0;
    if (!l.visible) return;
    const t = 1 - this.kickT, k = t < 0.3 ? 1 - (1 - t / 0.3) ** 3 : Math.max(0, 1 - ((t - 0.3) / 0.7) ** 2);
    l.position.set(0.1 - 0.14 * k, -0.9 + 0.62 * k, -0.2 - 0.62 * k);
    l.rotation.set(-1.1 + 1.02 * k, 0.12, 0.1);
    this.dip.v -= dt * 9 * this.kickT; // (the gun goes down out of its way)
  }
  carry(o: THREE.Mesh) { o.material = this.paint; o.castShadow = false; o.frustumCulled = false; for (const c of o.children) { const g = (c as THREE.Mesh).material as THREE.MeshBasicMaterial; g.onBeforeCompile = (q) => { q.uniforms.kpProj = OWN.proj; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 kpProj;').replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = kpProj * mvPosition; gl_Position.z = mix( - gl_Position.w, gl_Position.z, 0.06 );'); }; }
    this.held = o; o.visible = false; this.root.add(o); }
  land(v: number) { this.dip.v -= Math.min(2.4, v * 0.35); }

  update(dt: number, a: Actor, cam: THREE.PerspectiveCamera, view: { aim: number }) {
    const id = a.guns[a.held], H = HOLD[id], g = GUNS[id];
    if (id !== this.now) {
      for (const [k, q] of this.meshes) if (!k.startsWith('hand')) q.removeFromParent();
      for (const [k, q] of this.meshes) if (k.split('_')[0] === id) { this.gun.add(q); q.position.set(0, 0, 0); q.rotation.set(0, 0, 0); }
      this.now = id;
      this.drawT = 1;
    }
    this.drawT = Math.max(0, this.drawT - dt * 3);
    this.aimK += ((a.aim && a.reload <= 0 && !a.job ? 1 : 0) - this.aimK) * (1 - Math.exp((-dt * 2.6) / g.ads));
    const v = Math.hypot(a.b.vx, a.b.vz), k = this.aimK;
    this.runK += ((a.run && v > 3.4 && a.b.grounded ? 1 : 0) - this.runK) * (1 - Math.exp(-dt * 9));
    this.leanK += (a.lean - this.leanK) * (1 - Math.exp(-dt * 10));
    view.aim = k;
    this.phase += v * dt * (this.runK > 0.5 ? 2.55 : 3.6);
    const dy = Math.atan2(Math.sin(a.yaw - this.lastYaw), Math.cos(a.yaw - this.lastYaw)), dp = a.pitch - this.lastPitch;
    this.lastYaw = a.yaw;
    this.lastPitch = a.pitch;
    this.swayX.v += dy * 5;
    this.swayY.v += dp * 5;
    const sx = this.swayX.step(dt), sy = this.swayY.step(dt), back = this.back.step(dt), up = this.up.step(dt), dip = this.dip.step(dt);
    const free = 1 - k * 0.86, walk = Math.min(1, v / 2.9) * (a.b.grounded ? 1 : 0), bx = Math.cos(this.phase) * walk, by = Math.abs(Math.sin(this.phase)) * walk;
    const breath = Math.sin(performance.now() / 1500);
    // a reload: down and over, the magazine out and another in; a job: the gun low and to the side
    const whole = a.ammo[a.held].mag ? g.reload : g.empty, r = a.reload > 0 ? 1 - a.reload / whole : -1, shells = id === 'shotgun';
    const over = r >= 0 ? Math.sin(Math.min(1, r * 4, (1 - r) * 5) * (Math.PI / 2)) : 0, busy = a.job ? 1 : 0;
    this.stamp(dt);
    this.root.position.copy(cam.position);
    this.root.quaternion.copy(cam.quaternion);
    const P = this.gun.position, lerp = THREE.MathUtils.lerp;
    P.set(lerp(H.at[0], -H.sight[0], k), lerp(H.at[1], -H.sight[1] - (H.dip ?? 0), k), -lerp(H.at[2], H.sight[2], k));
    P.x += (bx * 0.009 - sx * 0.032) * free - this.runK * 0.05 - over * 0.02;
    P.y += (-by * 0.012 + sy * 0.03 + dip * 0.03 + breath * 0.0016) * free - this.runK * 0.05 - this.drawT ** 2 * 0.3 - over * (shells ? 0.02 : 0.045) - busy * 0.16 - Math.abs(this.leanK) * 0.012;
    P.z += back * 0.05 * (1 - k * 0.45);
    this.gun.rotation.set(-up * 0.035 * (1 - k * 0.6) - ((H.dip ?? 0) / H.muzzle[2]) * k + (sy * 0.12 - by * 0.014) * free + this.runK * 0.42 + this.drawT * 0.9 + over * (shells ? 0.12 : 0.2) + busy * 0.5, Math.PI + (sx * 0.16 + bx * 0.01) * free - this.runK * 0.5 - over * 0.2, (bx * 0.018 + sx * 0.12) * free - this.leanK * 0.09 + over * (shells ? 0.5 : 0.42) + this.runK * 0.12, 'YXZ');
    // a swing: back and across, and forward again
    this.hitT = Math.max(0, this.hitT - dt * 2.7);
    if (this.hitT > 0) { const h = Math.sin(Math.min(1, (1 - this.hitT) * 1.5) * Math.PI); P.z -= h * 0.2; P.x -= h * 0.1; P.y += h * 0.05; this.gun.rotation.y += h * 0.95; this.gun.rotation.z += h * 0.5; }
    if (this.held) {
      const up_ = !!a.job && a.job.what === 'tool' && a.who === 'juno';
      this.heldK += ((up_ ? 1 : 0) - this.heldK) * (1 - Math.exp(-dt * 11));
      this.held.visible = this.heldK > 0.03;
      this.held.position.set(-0.05 + sx * 0.02, -0.42 + this.heldK * 0.29 + sy * 0.02 - by * 0.006, -0.36);
      this.held.rotation.set(-0.25, 0.12 + Math.PI, 0.06);
    }
    // what moves on the gun
    this.boltT = Math.max(0, this.boltT - dt * (shells ? 1.7 : 16));
    const bolt = this.meshes.get(`${id}_bolt`), pump = this.meshes.get(`${id}_pump`), mag = this.meshes.get(`${id}_mag`), sweep = shells ? Math.sin(Math.min(1, this.boltT * 1.25) * Math.PI) : 0;
    if (bolt) bolt.position.z = -this.boltT * 0.035 - (id === 'pistol' && !a.ammo[1].mag ? 0.03 : 0);
    if (pump) pump.position.z = -sweep * 0.085;
    this.left.position.set(H.left[0], H.left[1], H.left[2] - sweep * 0.085);
    this.left.rotation.set(0, 0, H.leftRot);
    if (mag) {
      const out = r < 0 ? 0 : r < 0.18 ? r / 0.18 : r < 0.62 ? 1 : r < 0.8 ? 1 - (r - 0.62) / 0.18 : 0;
      mag.position.set(0, -out * 0.26, -out * 0.05);
      mag.rotation.x = out * 0.5;
      if (out > 0) { this.left.position.set(0.01, H.muzzle[1] - 0.1 - out * 0.26, (id === 'pistol' ? -0.02 : 0.1) - out * 0.05); this.left.rotation.z = 0.5; }
    } else if (shells && r >= 0) { const q = Math.sin(r * Math.PI); this.left.position.set(0.02, -0.06 + q * 0.05, 0.1); this.left.rotation.z = 0.3; }
    if (this.runK > 0.4 && id === 'pistol') this.left.position.y -= 0.3;
    this.root.updateMatrixWorld(true);
    this.muzzle.set(H.muzzle[0], H.muzzle[1], H.muzzle[2]).applyMatrix4(this.gun.matrixWorld);
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0;
    // (the flash is drawn with the world's lens: put where the gun's own lens shows the muzzle)
    const q = this.muzzle.clone().applyMatrix4(cam.matrixWorldInverse), f = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(27));
    this.flash.position.set(q.x * f, q.y * f, q.z).applyMatrix4(cam.matrixWorld);
    OWN.proj.value.makePerspective(-0.01 * cam.aspect * Math.tan(THREE.MathUtils.degToRad(27)), 0.01 * cam.aspect * Math.tan(THREE.MathUtils.degToRad(27)), 0.01 * Math.tan(THREE.MathUtils.degToRad(27)), -0.01 * Math.tan(THREE.MathUtils.degToRad(27)), 0.01, 20);
  }
  show(on: boolean) { this.root.visible = on; if (!on) this.flash.visible = false; }
}
