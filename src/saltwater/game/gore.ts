import * as THREE from 'three';
import type { Game } from './game';
import type { Human } from '../entities/human';
import type { Vehicle } from '../entities/vehicle';

/**
 * Gore: what a car (or a bullet, or a blast) does to a person. Blood sprays off the hit, the body is
 * thrown over the bonnet tumbling and lands in a spreading pool; hit hard enough, the body comes apart
 * into guts, meat and bone that bounce down the road leaving smears behind them, and the front of the
 * car wears it.
 */

interface Gib { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; spin: THREE.Vector3; t: number; rest: boolean; landed: boolean; r: number }
interface Splat { mesh: THREE.Mesh; t: number; size: number; grow: number; growT: number }

const MAX_GIBS = 160;
const MAX_SPLATS = 110;
const UP = new THREE.Vector3(0, 1, 0);
/** the yaw that points a spray decal (thrown along its +x) along (dx, dz) */
const yawFor = (dx: number, dz: number) => Math.atan2(-dz, dx);

/** blood splat textures: a main blob with droplets thrown off it, white on clear (tinted by the material) */
function splatTex(seed: number, kind: 'pool' | 'spray'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  let s = seed * 9301 + 49297;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  g.fillStyle = '#fff';
  g.translate(64, 64);
  if (kind === 'pool') {
    // a lumpy pool: overlapping discs
    for (let k = 0; k < 9; k++) {
      const a = r() * Math.PI * 2, d = r() * 18;
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, 20 + r() * 22, 0, Math.PI * 2);
      g.fill();
    }
    for (let k = 0; k < 14; k++) {
      const a = r() * Math.PI * 2, d = 40 + r() * 18;
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 5, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    // a splash thrown one way (+x): a blob, streaks and drops along it
    g.beginPath();
    g.arc(-22, 0, 18 + r() * 6, 0, Math.PI * 2);
    g.fill();
    for (let k = 0; k < 22; k++) {
      const a = (r() - 0.5) * 1.2, d = r() * 60;
      const rr = Math.max(1, (1 - d / 60) * 9 * r() + 1);
      g.beginPath();
      g.ellipse(-22 + Math.cos(a) * d, Math.sin(a) * d, rr * 1.8, rr, a, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gutsGeo(seed: number): THREE.BufferGeometry {
  // a loop of intestine: a tube along a wandering curve
  let s = seed * 7919 + 13;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const pts: THREE.Vector3[] = [];
  let p = new THREE.Vector3();
  let d = new THREE.Vector3(1, 0, 0);
  for (let k = 0; k < 9; k++) {
    pts.push(p.clone());
    d.add(new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5).multiplyScalar(1.4)).normalize();
    p = p.clone().addScaledVector(d, 0.07);
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022 + r() * 0.01, 7, false);
  g.center();
  return g;
}

export class Gore {
  private gibs: Gib[] = [];
  private splats: Splat[] = [];
  private poolMats: THREE.MeshStandardMaterial[] = [];
  private sprayMats: THREE.MeshStandardMaterial[] = [];
  private gutsGeos: THREE.BufferGeometry[] = [];
  private chunkGeo = new THREE.IcosahedronGeometry(0.07, 1);
  private boneGeo = new THREE.CapsuleGeometry(0.018, 0.16, 3, 6);
  private limbGeo = new THREE.CapsuleGeometry(0.055, 0.32, 4, 8);
  private plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private carPlane = new THREE.PlaneGeometry(1, 1);
  private meat = new THREE.MeshStandardMaterial({ color: 0x5a0a0c, roughness: 0.35, metalness: 0.05 });
  private gutsMat = new THREE.MeshStandardMaterial({ color: 0xb4515a, roughness: 0.28, metalness: 0.05, emissive: 0x200000 });
  private boneMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.55 });
  private limbMats = new Map<number, THREE.MeshStandardMaterial>();
  private hooked = new WeakSet<Human>();
  private bloodied = new WeakMap<Vehicle, number>();
  /** hits already counted this frame (a body overlapping a car for several frames is hit once) */
  private recent = new WeakMap<Human, number>();
  private now = 0;
  private readonly v1 = new THREE.Vector3();

  constructor(private g: Game) {
    for (let k = 0; k < 4; k++) {
      const common = { color: 0x4a0306, roughness: 0.18, metalness: 0.0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
      this.poolMats.push(new THREE.MeshStandardMaterial({ ...common, map: splatTex(k + 1, 'pool') }));
      this.sprayMats.push(new THREE.MeshStandardMaterial({ ...common, color: 0x5c050a, map: splatTex(k + 11, 'spray') }));
    }
    for (let k = 0; k < 5; k++) this.gutsGeos.push(gutsGeo(k + 3));
  }

  /** meshes to compile up front (no stall the first time somebody is run over) */
  warmables(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const m of [...this.poolMats, ...this.sprayMats]) out.push(new THREE.Mesh(this.plane, m));
    out.push(new THREE.Mesh(this.chunkGeo, this.meat), new THREE.Mesh(this.gutsGeos[0], this.gutsMat), new THREE.Mesh(this.boneGeo, this.boneMat), new THREE.Mesh(this.limbGeo, this.limbMat(0x2457c5)));
    return out;
  }

  private limbMat(col: number) {
    let m = this.limbMats.get(col);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });
      this.limbMats.set(col, m);
    }
    return m;
  }

  private floorY(x: number, z: number) {
    const gy = this.g.groundY(x, z);
    if (gy < -2) return -10; // water: nothing stays
    return Math.max(gy, this.g.kerbY(x, z));
  }

  // ------------------------------------------------------------------ particles
  /** a spray of blood: n drops thrown along vel (with a spread) */
  spray(at: THREE.Vector3, vel: THREE.Vector3, n: number, spread = 3, size = 0.09) {
    size *= 0.6;
    n = Math.round(n * 1.3);
    const fx = this.g.fx;
    for (let i = 0; i < n; i++) {
      const v = vel.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, Math.random() * spread * 0.6, (Math.random() - 0.5) * spread));
      fx.blood(at, v, size * (0.6 + Math.random() * 0.9));
    }
    // a fine mist
    for (let i = 0; i < Math.ceil(n / 4); i++) fx.bloodMist(at, vel);
  }

  // ------------------------------------------------------------------ decals
  /** a pool (round, spreading) or a splash (thrown along yaw) on the ground */
  splat(x: number, z: number, size: number, kind: 'pool' | 'spray', yaw = Math.random() * Math.PI * 2, grow = 0) {
    const y = this.floorY(x, z);
    if (y < -5) return;
    if (this.splats.length >= MAX_SPLATS) {
      const old = this.splats.shift()!;
      old.mesh.removeFromParent();
    }
    const mats = kind === 'pool' ? this.poolMats : this.sprayMats;
    const m = new THREE.Mesh(this.plane, mats[Math.floor(Math.random() * mats.length)]);
    m.position.set(x, y + 0.012 + Math.random() * 0.004, z);
    m.rotation.y = yaw;
    m.scale.setScalar(grow > 0 ? size * 0.15 : size);
    m.receiveShadow = true;
    m.renderOrder = 1;
    this.g.d.scene.add(m);
    this.splats.push({ mesh: m, t: 0, size, grow, growT: 0 });
  }

  /** blood on the front of a car (it hit somebody) */
  private carBlood(v: Vehicle, k: number) {
    const n0 = this.bloodied.get(v) ?? 0;
    if (n0 > 14) return;
    const n = Math.min(14 - n0, Math.ceil(k * 5));
    this.bloodied.set(v, n0 + n);
    const H = v.meta.H;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.carPlane, this.sprayMats[Math.floor(Math.random() * this.sprayMats.length)]);
      // the nose: across the bumper and up the grille, and a few on the bonnet's leading edge
      const onTop = Math.random() < 0.35;
      const x = (Math.random() - 0.5) * v.halfW * 1.6;
      if (onTop) {
        m.position.set(x, H * 0.52 + Math.random() * 0.06, v.halfL * (0.78 + Math.random() * 0.12));
        m.rotation.x = -Math.PI / 2 + 0.25;
      } else {
        m.position.set(x, 0.3 + Math.random() * H * 0.3, v.halfL + 0.03);
      }
      m.rotation.z = Math.random() * Math.PI * 2;
      m.scale.setScalar(0.25 + Math.random() * 0.4);
      v.body.add(m);
    }
  }

  // ------------------------------------------------------------------ gibs
  private gib(at: THREE.Vector3, vel: THREE.Vector3, kind: 'guts' | 'meat' | 'bone' | 'limb', col = 0) {
    if (this.gibs.length >= MAX_GIBS) {
      const old = this.gibs.shift()!;
      old.mesh.removeFromParent();
    }
    const geo = kind === 'guts' ? this.gutsGeos[Math.floor(Math.random() * this.gutsGeos.length)] : kind === 'meat' ? this.chunkGeo : kind === 'bone' ? this.boneGeo : this.limbGeo;
    const mat = kind === 'guts' ? this.gutsMat : kind === 'meat' ? this.meat : kind === 'bone' ? this.boneMat : this.limbMat(col);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = kind === 'limb' || kind === 'guts';
    const s = kind === 'meat' ? 0.6 + Math.random() * 1.1 : 0.85 + Math.random() * 0.4;
    m.scale.setScalar(s);
    m.position.copy(at);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.g.d.scene.add(m);
    const r = kind === 'limb' ? 0.08 : kind === 'guts' ? 0.04 : 0.05 * s;
    this.gibs.push({ mesh: m, pos: at.clone(), vel: vel.clone(), spin: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18), t: 0, rest: false, landed: false, r });
  }

  /** a body comes apart: guts, meat, bone, an arm or two, and a lot of blood */
  burst(h: Human, vel: THREE.Vector3, k = 1) {
    if (h.gibbed) return;
    h.gibbed = true;
    h.health = 0;
    h.state = 'dead';
    h.root.visible = false;
    h.visible = false;
    const at = h.pos.clone().setY(h.pos.y + 1.0);
    const look = (h.person as unknown as { look?: { topColor?: number } }).look;
    const top = typeof look?.topColor === 'number' ? look.topColor : 0x2457c5;
    const n = Math.round(22 * k);
    for (let i = 0; i < n; i++) {
      const v = vel.clone().multiplyScalar(0.35 + Math.random() * 0.6).add(new THREE.Vector3((Math.random() - 0.5) * 7, 2 + Math.random() * 6, (Math.random() - 0.5) * 7));
      const p = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.5));
      const roll = Math.random();
      this.gib(p, v, roll < 0.32 ? 'guts' : roll < 0.8 ? 'meat' : 'bone');
    }
    for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
      const v = vel.clone().multiplyScalar(0.5 + Math.random() * 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6));
      this.gib(at.clone(), v, 'limb', i < 2 ? top : 0x333338);
    }
    this.spray(at, vel.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 3, 0)), 90, 9, 0.12);
    this.splat(h.pos.x, h.pos.z, 3.2, 'pool');
    const yaw = yawFor(vel.x, vel.z);
    for (let i = 0; i < 4; i++) {
      const d = 1 + i * 1.6 + Math.random();
      const L = Math.hypot(vel.x, vel.z) || 1;
      this.splat(h.pos.x + (vel.x / L) * d, h.pos.z + (vel.z / L) * d, 1.6 + Math.random() * 1.4, 'spray', yaw + (Math.random() - 0.5) * 0.5);
    }
    const dc = at.distanceTo(this.g.d.camera.position);
    this.g.audio.burst('splat', 1, dc * 0.4);
    h.bled = true;
  }

  // ------------------------------------------------------------------ hits
  /** a car hit somebody at speed sp (m/s): how bad depends on how fast */
  carHit(h: Human, v: { pos: THREE.Vector3; vel: THREE.Vector2; speed: number; yaw: number; halfL: number }, car: Vehicle | null) {
    const last = this.recent.get(h) ?? -9;
    if (this.now - last < 0.5) return;
    this.recent.set(h, this.now);
    const sp = v.speed;
    if (sp < 5) return;
    this.hook(h);
    const dir = new THREE.Vector3(v.vel.x, 0, v.vel.y).normalize();
    const at = h.pos.clone().setY(h.pos.y + 0.9);
    const mine = car && car === this.g.inCar;
    if (mine) this.g.shake = Math.max(this.g.shake, Math.min(0.3, sp * 0.012));
    if (sp > 27 || (sp > 21 && Math.random() < 0.35)) {
      // to pieces
      this.burst(h, dir.clone().multiplyScalar(sp * 0.9), Math.min(1.6, sp / 24));
      if (car) this.carBlood(car, 2.5);
      return;
    }
    // thrown: up over the bonnet and down the road
    const k = Math.min(1, sp / 25);
    h.vel.set(v.vel.x * (0.75 + k * 0.2), v.vel.y * (0.75 + k * 0.2));
    h.launch(2 + sp * 0.32, 4 + sp * 0.4);
    this.spray(at, dir.clone().multiplyScalar(sp * 0.45).add(new THREE.Vector3(0, 2.5, 0)), Math.round(14 + sp * 2.2), 4 + sp * 0.12, 0.1);
    this.splat(h.pos.x, h.pos.z, 1 + k * 1.2, 'spray', yawFor(dir.x, dir.z));
    if (sp > 14) {
      // and something comes out
      const n = Math.round(3 + (sp - 14) * 0.7);
      for (let i = 0; i < n; i++) this.gib(at.clone(), dir.clone().multiplyScalar(sp * (0.4 + Math.random() * 0.4)).add(new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4)), Math.random() < 0.45 ? 'guts' : 'meat');
    }
    if (car) this.carBlood(car, k);
    const dc = at.distanceTo(this.g.d.camera.position);
    this.g.audio.burst('thud', 1, dc * 0.5);
    if (sp > 12) this.g.audio.burst('splat', 0.7, dc * 0.5);
  }

  /** a bullet hit (exit spray along dir); kill: the wound keeps bleeding into a pool */
  shot(h: Human, at: THREE.Vector3, dir: THREE.Vector3, dmg: number) {
    this.hook(h);
    const k = Math.min(2.5, dmg / 40);
    this.spray(at, dir.clone().multiplyScalar(3 + k * 3), Math.round(8 + k * 10), 2.2, 0.07);
    // the wall or road behind them
    const d = 1.2 + Math.random() * 1.6;
    if (Math.random() < 0.6) this.splat(at.x + dir.x * d, at.z + dir.z * d, 0.6 + k * 0.45, 'spray', yawFor(dir.x, dir.z));
    if (dmg >= 200 && Math.random() < 0.5) {
      // a heavy round: a chunk goes with it
      for (let i = 0; i < 4; i++) this.gib(at.clone(), dir.clone().multiplyScalar(6 + Math.random() * 4).add(new THREE.Vector3(0, 1 + Math.random() * 2, 0)), Math.random() < 0.5 ? 'meat' : 'guts');
    }
  }

  /** a blast: close enough and the body comes apart, otherwise it is thrown */
  blast(h: Human, from: THREE.Vector3, k: number) {
    this.hook(h);
    const dir = h.pos.clone().sub(from).setY(0).normalize();
    if (k > 0.62) {
      this.burst(h, dir.multiplyScalar(10 + k * 10).add(new THREE.Vector3(0, 4, 0)), 1.2);
      return;
    }
    h.vel.set(dir.x * (5 + k * 10), dir.z * (5 + k * 10));
    h.launch(3 + k * 9, 8);
    this.spray(h.pos.clone().setY(h.pos.y + 1), dir.multiplyScalar(4), 20, 4, 0.1);
  }

  /** the Yeet Cannon: straight up, very high; whatever comes down, comes down hard */
  yeet(h: Human, dir: THREE.Vector3) {
    this.hook(h);
    const wasCop = this.g.police.officers.includes(h);
    h.knock(dir.x, dir.z, 3, true);
    h.vel.set(dir.x * 7, dir.z * 7);
    h.launch(30 + Math.random() * 10, 9);
    h.yeeted = true;
    this.spray(h.pos.clone().setY(h.pos.y + 1), new THREE.Vector3(0, 6, 0), 16, 3, 0.09);
    this.g.police.crime(wasCop ? 0.8 : 0.5, this.g.player.pos);
  }

  /** watch this body land (a thud, a splash of blood) */
  private hook(h: Human) {
    if (this.hooked.has(h)) return;
    this.hooked.add(h);
    h.onLand = (b, vy) => {
      if (b.gibbed) return;
      if (b.yeeted && vy > 14) {
        // from that height: it all goes everywhere
        b.yeeted = false;
        this.burst(b, new THREE.Vector3(b.vel.x, 4, b.vel.y), 1.3);
        this.g.shake = Math.max(this.g.shake, Math.max(0, 0.4 - b.pos.distanceTo(this.g.player.pos) / 120));
        return;
      }
      if (vy > 3) {
        this.spray(b.pos.clone().setY(b.pos.y + 0.2), new THREE.Vector3(b.vel.x * 0.3, 1.5, b.vel.y * 0.3), Math.round(6 + vy * 2), 3, 0.08);
        this.splat(b.pos.x, b.pos.z, 0.7 + Math.min(1.4, vy * 0.12), 'spray', yawFor(b.vel.x, b.vel.y));
        const dc = b.pos.distanceTo(this.g.d.camera.position);
        this.g.audio.burst('thud', Math.min(1, vy / 10), dc * 0.5);
      }
    };
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number) {
    this.now += dt;
    const g = this.g;
    // the people in the world: the dead bleed into a pool once they lie still; cars hit the ones peds.ts doesn't watch
    const P = g.player.pos;
    const others = [...g.police.officers, ...g.story.gangHumans];
    const inCar = g.inCar;
    for (const h of others) {
      if (!h.alive || h.airborne || !inCar || inCar.speed < 5) continue;
      if (Math.abs(h.pos.x - inCar.pos.x) > 6 || Math.abs(h.pos.z - inCar.pos.z) > 6) continue;
      const dx = h.pos.x - inCar.pos.x, dz = h.pos.z - inCar.pos.z;
      const fx = Math.sin(inCar.yaw), fz = Math.cos(inCar.yaw);
      const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (Math.abs(along) < inCar.halfL + 0.3 && Math.abs(side) < inCar.halfW + 0.3) {
        const sp = inCar.speed;
        h.knock(inCar.vel.x, inCar.vel.y, Math.min(9, sp * 0.6), sp > 13);
        this.carHit(h, inCar, inCar);
        g.police.crime(g.police.officers.includes(h) ? 0.8 : 0.1, P);
      }
    }
    for (const h of [...g.peds.list, ...others, ...g.police.fallen]) {
      if (h.alive || h.gibbed || h.airborne) continue;
      // driven over: the wheels go through it
      if (inCar && inCar.speed > 3 && Math.abs(h.pos.x - inCar.pos.x) < 4 && Math.abs(h.pos.z - inCar.pos.z) < 4) {
        const dx = h.pos.x - inCar.pos.x, dz = h.pos.z - inCar.pos.z;
        const fx = Math.sin(inCar.yaw), fz = Math.cos(inCar.yaw);
        if (Math.abs(dx * fx + dz * fz) < inCar.halfL && Math.abs(dx * fz - dz * fx) < inCar.halfW) {
          const last = this.recent.get(h) ?? -9;
          if (this.now - last > 0.35) {
            this.recent.set(h, this.now);
            if (inCar.speed > 17) this.burst(h, new THREE.Vector3(inCar.vel.x, 0, inCar.vel.y).multiplyScalar(0.4), 0.8);
            else {
              this.spray(h.pos.clone().setY(h.pos.y + 0.2), new THREE.Vector3(inCar.vel.x * 0.3, 2, inCar.vel.y * 0.3), 18, 3, 0.09);
              this.splat(h.pos.x + fx * 1.5, h.pos.z + fz * 1.5, 1.2, 'spray', yawFor(fx, fz));
              g.audio.burst('splat', 0.6, 0);
              g.shake = Math.max(g.shake, 0.12);
            }
          }
        }
      }
      if (h.bled) continue;
      if (h.vel.lengthSq() > 0.5) continue;
      h.bled = true;
      this.splat(h.pos.x, h.pos.z, 1.5 + Math.random() * 0.9, 'pool', Math.random() * 6, 7 + Math.random() * 5);
    }
    // gibs: fly, bounce, slide, leave smears; sink away after a while
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const b = this.gibs[i];
      b.t += dt;
      if (!b.rest) {
        b.vel.y -= 9.8 * dt;
        b.pos.addScaledVector(b.vel, dt);
        const fy = this.floorY(b.pos.x, b.pos.z);
        if (fy < -5 && b.pos.y < -0.6) {
          // into the water
          g.fx.splash(b.pos, 0.4);
          b.mesh.removeFromParent();
          this.gibs.splice(i, 1);
          continue;
        }
        const wall = g.d.city.collide.pushCircle(b.pos.x, b.pos.z, b.r, b.pos.y);
        if (wall) {
          b.pos.x += wall.dx;
          b.pos.z += wall.dz;
          const vn = b.vel.x * wall.nx + b.vel.z * wall.nz;
          if (vn < 0) {
            b.vel.x -= 1.5 * vn * wall.nx;
            b.vel.z -= 1.5 * vn * wall.nz;
            if (-vn > 4) this.wallSmear(b.pos, wall.nx, wall.nz);
          }
        }
        if (b.pos.y < fy + b.r) {
          b.pos.y = fy + b.r;
          const hit = -b.vel.y;
          if (!b.landed || hit > 3) {
            b.landed = true;
            if (hit > 2) this.splat(b.pos.x, b.pos.z, 0.35 + Math.random() * 0.45, Math.random() < 0.5 ? 'pool' : 'spray', yawFor(b.vel.x, b.vel.z));
          }
          b.vel.y = hit > 2 ? hit * 0.25 : 0;
          b.vel.x *= 0.62;
          b.vel.z *= 0.62;
          b.spin.multiplyScalar(0.6);
          if (Math.hypot(b.vel.x, b.vel.z) < 0.25 && hit < 1.2) b.rest = true;
        } else if (b.t < 1.5 && Math.random() < 0.35) g.fx.blood(b.pos, b.vel.clone().multiplyScalar(0.2), 0.05);
        b.mesh.rotation.x += b.spin.x * dt;
        b.mesh.rotation.y += b.spin.y * dt;
        b.mesh.rotation.z += b.spin.z * dt;
      }
      if (b.t > 40) b.pos.y -= dt * 0.05;
      b.mesh.position.copy(b.pos);
      if (b.t > 44 || this.v1.copy(b.pos).distanceTo(P) > 260) {
        b.mesh.removeFromParent();
        this.gibs.splice(i, 1);
      }
    }
    // pools spread; old ones fade
    for (let i = this.splats.length - 1; i >= 0; i--) {
      const s = this.splats[i];
      s.t += dt;
      if (s.grow > 0 && s.growT < s.grow) {
        s.growT += dt;
        const k = Math.min(1, s.growT / s.grow);
        s.mesh.scale.setScalar(s.size * (0.15 + 0.85 * Math.sqrt(k)));
      }
      const far = Math.abs(s.mesh.position.x - P.x) + Math.abs(s.mesh.position.z - P.z) > 400;
      if (s.t > 150 || far) {
        s.mesh.removeFromParent();
        this.splats.splice(i, 1);
      }
    }
  }

  /** a smear on a wall a gib hit */
  private wallSmear(at: THREE.Vector3, nx: number, nz: number) {
    if (this.splats.length >= MAX_SPLATS) this.splats.shift()!.mesh.removeFromParent();
    const m = new THREE.Mesh(this.carPlane, this.sprayMats[Math.floor(Math.random() * this.sprayMats.length)]);
    m.position.set(at.x + nx * 0.03, Math.max(0.2, at.y), at.z + nz * 0.03);
    m.lookAt(m.position.x + nx, m.position.y, m.position.z + nz);
    m.rotateZ(-Math.PI / 2 + (Math.random() - 0.5));
    const s = 0.5 + Math.random() * 0.6;
    m.scale.setScalar(s);
    this.g.d.scene.add(m);
    this.splats.push({ mesh: m, t: 0, size: s, grow: 0, growT: 0 });
  }

  /** everything gone (the world reset) */
  clear() {
    for (const b of this.gibs) b.mesh.removeFromParent();
    for (const s of this.splats) s.mesh.removeFromParent();
    this.gibs.length = 0;
    this.splats.length = 0;
  }
}

void UP;
