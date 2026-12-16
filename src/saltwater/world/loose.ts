import * as THREE from 'three';
import { tumbleStep, type Tumble, type Shell } from '../physics/tumble';
import type { City, PlacedInstance } from './city';
import type { CollisionWorld } from '../physics/collide';

/**
 * Street furniture that has been hit: the real thing comes off its spot and flies, a rigid box with its own
 * spin (physics/tumble.ts: every corner that hits the ground gets the impulse that stops it, and friction), bounces
 * off walls, rolls and settles where it lands. A hydrant leaves a fountain. Once it has lain a minute out of sight it
 * is put back up. The flying ones are drawn by an instanced mesh per type with the street's own geometry and material
 * (no new shader to build, so the first one costs nothing).
 */

interface Body {
  inst: PlacedInstance;
  type: string;
  pool: THREE.InstancedMesh;
  slot: number;
  T: Tumble;
  shell: Shell;
  /** centre of mass in the model's own frame */
  c0: THREE.Vector3;
  scale: number;
  age: number;
  /** the hydrant's fountain, seconds left */
  gush: number;
  done: (inst: PlacedInstance) => void;
}

const MAX = 28;
const m4 = new THREE.Matrix4(), mR = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();

export class LooseProps {
  private bodies: Body[] = [];
  private pools = new Map<string, { mesh: THREE.InstancedMesh; free: number[] }>();
  /** a contact hard enough to hear: where, how hard */
  onHit: ((at: THREE.Vector3, speed: number) => void) | null = null;
  /** water out of a broken hydrant */
  gush: ((at: THREE.Vector3) => void) | null = null;

  constructor(private city: City, private scene: THREE.Object3D, private world: CollisionWorld, private ground: (x: number, z: number) => number) {}

  private pool(inst: PlacedInstance) {
    let p = this.pools.get(inst.type);
    if (!p) {
      // (a street piece is drawn from the batch on its spot: flying, it needs a mesh of its own)
      const own = this.city.pieceMesh(inst), src = own ?? (inst.mesh as THREE.InstancedMesh);
      const mesh = new THREE.InstancedMesh(src.geometry, src.material, 8);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.name = inst.type + '_loose';
      this.scene.add(mesh);
      p = { mesh, free: [7, 6, 5, 4, 3, 2, 1, 0] };
      this.pools.set(inst.type, p);
    }
    return p;
  }

  /** knocked off its spot with velocity `v` (m/s), and a spin; `done` puts it back up later */
  launch(inst: PlacedInstance, v: THREE.Vector3, done: (inst: PlacedInstance) => void, stood: THREE.Matrix4) {
    const ko = this.city.kits.props.objects.get(inst.type);
    if (!ko) return done(inst);
    if (this.bodies.length >= MAX) this.settle(this.bodies[0], true);
    const p = this.pool(inst);
    if (!p.free.length) {
      // the oldest of this type goes back up to make room
      const old = this.bodies.find((b) => b.type === inst.type);
      if (old) this.settle(old, true);
    }
    const slot = p.free.pop();
    if (slot === undefined) return done(inst);
    // where it stood (its matrix in the street's own mesh)
    stood.decompose(p3, q, s3);
    const sc = s3.x || 1;
    const min = ko.min, max = ko.max;
    const c0 = new THREE.Vector3((min.x + max.x) / 2, min.y + (max.y - min.y) * 0.42, (min.z + max.z) / 2);
    const com = c0.clone().multiplyScalar(sc).applyQuaternion(q).add(p3);
    const shell: Shell = { w: ((max.x - min.x) / 2) * sc * 0.9, l: ((max.z - min.z) / 2) * sc * 0.9, down: (c0.y - min.y) * sc, up: (max.y - c0.y) * sc, topW: 1, topL: 1 };
    // a tall thing hit low topples: the spin comes from the push across its height
    const h = shell.up + shell.down;
    const w = new THREE.Vector3(v.z, 0, -v.x).multiplyScalar((1.2 + Math.random() * 0.8) / Math.max(0.6, h)).add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3));
    const T: Tumble = { com, v: v.clone(), w, q: q.clone(), rest: 0, right: 0 };
    p.mesh.count = Math.max(p.mesh.count, slot + 1);
    const b: Body = { inst, type: inst.type, pool: p.mesh, slot, T, shell, c0, scale: sc, age: 0, gush: inst.type === 'hydrant' ? 18 : 0, done };
    this.bodies.push(b);
    this.pose(b);
  }

  private pose(b: Body) {
    const T = b.T;
    s3.setScalar(b.scale);
    m4.compose(T.com, T.q, s3);
    mR.makeTranslation(-b.c0.x, -b.c0.y, -b.c0.z);
    m4.multiply(mR);
    b.pool.setMatrixAt(b.slot, m4);
    b.pool.instanceMatrix.needsUpdate = true;
  }

  /** back up where it was (`now`: whether it is seen or not) */
  private settle(b: Body, now = false) {
    if (!now) return;
    m4.makeScale(0, 0, 0);
    b.pool.setMatrixAt(b.slot, m4);
    b.pool.instanceMatrix.needsUpdate = true;
    this.pools.get(b.type)!.free.push(b.slot);
    this.bodies.splice(this.bodies.indexOf(b), 1);
    b.done(b.inst);
  }

  update(dt: number, cam: THREE.Vector3, seen: (x: number, y: number, z: number, r: number) => boolean) {
    const hitAt = new THREE.Vector3();
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i], T = b.T;
      b.age += dt;
      if (b.gush > 0) {
        b.gush -= dt;
        // (the water comes out of the stump, not the flying hydrant)
        if (this.gush && Math.random() < dt * 40) this.gush(p3.set(b.inst.x, 0.5, b.inst.z));
      }
      const resting = T.rest > 0.6;
      if (resting) {
        // put back up once it has lain a while where nobody is looking
        const away = Math.hypot(T.com.x - cam.x, T.com.z - cam.z);
        if (b.age > 60 && b.gush <= 0 && (away > 140 || (!seen(T.com.x, T.com.y, T.com.z, 2) && !seen(b.inst.x, 1, b.inst.z, 2)))) this.settle(b, true);
        continue;
      }
      const N = Math.max(1, Math.ceil(dt * 150));
      let hard = 0;
      for (let k = 0; k < N; k++)
        tumbleStep(T, b.shell, dt / N, this.ground, (x, y, z, speed) => {
          if (speed > hard) {
            hard = speed;
            hitAt.set(x, y, z);
          }
        });
      // walls: pushed out, the speed into them turned back (losing most of it)
      const r = Math.max(b.shell.w, b.shell.l);
      const wall = this.world.pushCircle(T.com.x, T.com.z, r, T.com.y - b.shell.down, (x) => x.kind !== 'building' && x.kind !== 'wall');
      if (wall) {
        T.com.x += wall.dx;
        T.com.z += wall.dz;
        const into = T.v.x * wall.nx + T.v.z * wall.nz;
        if (into < 0) {
          T.v.x -= 1.35 * into * wall.nx;
          T.v.z -= 1.35 * into * wall.nz;
          T.w.multiplyScalar(0.7);
          if (-into > hard) {
            hard = -into;
            hitAt.set(T.com.x, T.com.y, T.com.z);
          }
        }
      }
      // (into the sea: gone under)
      if (T.com.y < -6) {
        this.settle(b, true);
        continue;
      }
      if (hard > 3) this.onHit?.(hitAt, hard);
      this.pose(b);
    }
  }

  get count() {
    return this.bodies.length;
  }
}
