import * as THREE from 'three';
import { shareGeometry, type Kit } from '../assets/kit';
import type { CityMap, ParkedCar } from './map';
import type { CollisionWorld, Box } from '../physics/collide';
import type { Textures } from './city';
import { makeKitMaterial, makeCarGlass } from '../render/kitMaterial';
import { noFarShadow } from './sky';
import { contactGeo, contactMat } from '../entities/vehicle';

/**
 * Cars parked along the kerbs: the same Blender cars as traffic, drawn as instances (body, glass,
 * wheels per type) for only the nearest few dozen, re-picked as the camera moves. Each has a
 * collider; taking one (F) hands it to the game as a real Vehicle and removes the instance.
 */

const MAX = 56;
const RANGE = 170;

interface TypeSet {
  body: THREE.InstancedMesh;
  glass: THREE.InstancedMesh | null;
  wheels: THREE.InstancedMesh;
  tint: THREE.InstancedBufferAttribute;
  wheelPose: THREE.Matrix4[];
}

export class ParkedCars {
  readonly group = new THREE.Group();
  private sets = new Map<string, TypeSet>();
  /** the light versions, for all but the nearest few */
  private lods = new Map<string, TypeSet>();
  private boxes: Box[] = [];
  private contact = new THREE.InstancedMesh(contactGeo(), contactMat(), MAX);
  private dims = new Map<string, THREE.Vector3>();
  private taken = new Set<number>();
  private t = 0;
  private lastX = Infinity;
  private lastZ = Infinity;

  constructor(private list: ParkedCar[], kit: Kit, tex: Textures, collide: CollisionWorld) {
    const types = new Set(list.map((p) => p.type));
    const glass = makeCarGlass();
    const wmatShared = makeKitMaterial({ albedo: tex.albedo, normal: tex.normal });
    for (const type of types) for (const far of [false, true]) {
      const sfx = far ? '_lod' : '';
      const ko = kit.objects.get(type + sfx);
      const car = kit.objects.get(type)?.car;
      const wko = kit.objects.get(type + '_wheel' + sfx);
      if (!ko || !wko || !car) continue;
      const mat = makeKitMaterial({ albedo: tex.albedo, normal: tex.normal, ao: far ? undefined : ko.ao, physical: true, car: true, instanced: true });
      const geo = shareGeometry(ko);
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      geo.setAttribute('iTint', tint);
      const body = new THREE.InstancedMesh(geo, mat, MAX);
      body.castShadow = body.receiveShadow = true;
      body.count = 0;
      body.frustumCulled = false;
      const gko = kit.objects.get(type + sfx + '_glass');
      const gl = gko ? new THREE.InstancedMesh(gko.geometry, glass, MAX) : null;
      if (gl) {
        gl.count = 0;
        gl.renderOrder = 2;
        gl.frustumCulled = false;
      }
      const wmat = wmatShared;
      const wheels = new THREE.InstancedMesh(wko.geometry, wmat, MAX * 4);
      wheels.castShadow = true;
      wheels.count = 0;
      wheels.frustumCulled = false;
      // the four wheel poses in the car's frame (as Vehicle builds them)
      const wheelPose = car.wheels.map(([wx, wy]) => {
        const m = new THREE.Matrix4().makeTranslation(wx, car.wr, -wy);
        if (wx < 0) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
        return m;
      });
      this.group.add(body, wheels);
      if (gl) this.group.add(gl);
      (far ? this.lods : this.sets).set(type, { body, glass: gl, wheels, tint, wheelPose });
    }
    this.contact.frustumCulled = false;
    this.contact.renderOrder = 1;
    this.contact.count = 0;
    this.group.add(this.contact);
    for (const type of types) {
      const c = kit.objects.get(type)?.car;
      if (c) this.dims.set(type, new THREE.Vector3(c.W * 1.22, 1, c.L * 1.1));
    }
    noFarShadow(this.group);
    // colliders: a box per car, solid to people and cars
    list.forEach((p, i) => {
      const ko = kit.objects.get(p.type);
      const L = ko?.car?.L ?? 4.6, W = ko?.car?.W ?? 1.85;
      this.boxes.push(collide.add(p.x, p.z, W / 2, L / 2, p.rot, 1.5, 'car', 0, { parked: i }));
    });
  }

  /** re-pick the nearest cars every so often (or when the camera has moved a lot) */
  update(dt: number, cam: THREE.Vector3) {
    this.t -= dt;
    const moved = Math.hypot(cam.x - this.lastX, cam.z - this.lastZ);
    if (this.t > 0 && moved < 25) return;
    this.t = 0.5;
    this.lastX = cam.x;
    this.lastZ = cam.z;
    this.rebuild(cam);
  }

  private rebuild(cam: THREE.Vector3) {
    const near: { i: number; d: number }[] = [];
    for (let i = 0; i < this.list.length; i++) {
      if (this.taken.has(i)) continue;
      const p = this.list[i];
      const d = Math.abs(p.x - cam.x) + Math.abs(p.z - cam.z);
      if (d < RANGE * 1.3) near.push({ i, d });
    }
    near.sort((a, b) => a.d - b.d);
    for (const s of [...this.sets.values(), ...this.lods.values()]) {
      s.body.count = 0;
      s.wheels.count = 0;
      if (s.glass) s.glass.count = 0;
    }
    const m = new THREE.Matrix4(), w = new THREE.Matrix4();
    const pos = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    let n = 0;
    for (const { i } of near) {
      if (n >= MAX) break;
      const p = this.list[i];
      // the nearest dozen in full, the rest in their light versions
      const s = (n < 12 ? this.sets : this.lods).get(p.type) ?? this.sets.get(p.type);
      if (!s || s.body.count >= MAX) continue;
      pos.set(p.x, 0, p.z);
      q.setFromAxisAngle(up, p.rot);
      m.compose(pos, q, one);
      this.contact.setMatrixAt(n, w.compose(pos.setY(0.03), q, this.dims.get(p.type) ?? one));
      pos.setY(0);
      const k = s.body.count++;
      s.body.setMatrixAt(k, m);
      // vertex colours are gamma-encoded; the shader decodes iTint with pow 2.2
      col.set(p.paint);
      s.tint.setXYZ(k, Math.pow(col.r, 1 / 2.2), Math.pow(col.g, 1 / 2.2), Math.pow(col.b, 1 / 2.2));
      if (s.glass) s.glass.setMatrixAt(s.glass.count++, m);
      for (const wp of s.wheelPose) s.wheels.setMatrixAt(s.wheels.count++, w.multiplyMatrices(m, wp));
      n++;
    }
    this.contact.count = n;
    this.contact.instanceMatrix.needsUpdate = true;
    for (const s of [...this.sets.values(), ...this.lods.values()]) {
      s.body.instanceMatrix.needsUpdate = true;
      s.tint.needsUpdate = true;
      s.wheels.instanceMatrix.needsUpdate = true;
      if (s.glass) s.glass.instanceMatrix.needsUpdate = true;
    }
  }

  /** the nearest untaken parked car whose side is within maxD of (x, z) */
  nearest(x: number, z: number, maxD: number): { index: number; car: ParkedCar; d: number } | null {
    let best: { index: number; car: ParkedCar; d: number } | null = null;
    for (let i = 0; i < this.list.length; i++) {
      if (this.taken.has(i)) continue;
      const p = this.list[i];
      const d = Math.hypot(p.x - x, p.z - z) - 1.0;
      if (d < maxD && (!best || d < best.d)) best = { index: i, car: p, d };
    }
    return best;
  }

  /** the parked car with this index, unless it has gone */
  at(index: number): ParkedCar | null {
    return this.taken.has(index) ? null : this.list[index];
  }

  /** hand a parked car over to the game (it becomes a real Vehicle there) */
  take(index: number) {
    this.taken.add(index);
    this.boxes[index].alive = false;
    this.t = 0;
    this.lastX = Infinity;
  }
}
