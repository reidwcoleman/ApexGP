import * as THREE from 'three';
import { shareGeometry, type Kit } from '../assets/kit';
import type { CityMap, ParkedCar } from './map';
import type { CollisionWorld, Box } from '../physics/collide';
import type { Textures } from './city';
import { makeKitMaterial, makeCarGlass } from '../render/kitMaterial';
import { noFarShadow } from './sky';
import { LITE } from '../lite/lite';
import { oneCar } from '../lite/cars';
import { contactGeo, contactMat } from '../entities/vehicle';

/**
 * Cars parked along the kerbs: the same Blender cars as traffic, drawn as instances (body, glass,
 * wheels per type) for only the nearest few dozen, re-picked as the camera moves. Each has a
 * collider; taking one (F) hands it to the game as a real Vehicle and removes the instance.
 */

const MAX = LITE ? 40 : 120;
const RANGE = LITE ? 120 : 210;
/** (the light renderer) one draw for each kind of car: so a street has these few kinds */
const FEW = ['sedan', 'compact', 'suv', 'pickup', 'coupe', 'wagon', 'fleet', 'van', 'sigil', 'lowrider'];

/** (the full renderer) this many of the nearest are drawn in full, and no further off than this */
const FULL = 7, FULL_R = 26;

const paintOf = new THREE.Color();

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
  /** 0.4 .. 1: how much of the row there is (the light renderer eases off when it is short of time) */
  crowd = 1;
  private t = 0;
  private lastX = Infinity;
  private lastZ = Infinity;

  constructor(private list: ParkedCar[], kit: Kit, tex: Textures, collide: CollisionWorld) {
    tex = tex.cars ?? tex;
    if (LITE) list.forEach((p, i) => (p.type = FEW.includes(p.type) ? p.type : FEW[i % FEW.length]));
    const types = new Set(list.map((p) => p.type));
    const glass = makeCarGlass();
    const wmatShared = makeKitMaterial({ albedo: tex.albedo, normal: tex.normal, tex: true });
    for (const type of types) for (const far of LITE ? [true] : [false]) {
      const sfx = far ? '_lod' : '';
      const ko = kit.objects.get(type + sfx);
      const car = kit.objects.get(type)?.car;
      const wko = kit.objects.get(type + '_wheel' + sfx);
      if (!ko || !wko || !car) continue;
      const mat = makeKitMaterial({ albedo: tex.albedo, normal: tex.normal, ao: far ? undefined : ko.ao, physical: true, car: true, instanced: true, tex: true });
      const geo = LITE ? oneCar(kit, type).whole.clone() : shareGeometry(ko);
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      geo.setAttribute('iTint', tint);
      const body = new THREE.InstancedMesh(geo, mat, MAX);
      // (the full renderer: the fleet throws their shadows, one draw for all of them)
      body.castShadow = LITE;
      body.receiveShadow = true;
      body.count = 0;
      body.frustumCulled = false;
      const gko = LITE || far ? undefined : kit.objects.get(type + sfx + '_glass');
      const gl = gko ? new THREE.InstancedMesh(gko.geometry, glass, LITE ? MAX : FULL) : null;
      if (gl) {
        gl.count = 0;
        gl.renderOrder = 2;
        gl.frustumCulled = false;
      }
      const wmat = wmatShared;
      const wheels = new THREE.InstancedMesh(wko.geometry, wmat, MAX * 4);
      wheels.castShadow = LITE;
      wheels.count = 0;
      wheels.frustumCulled = false;
      // the four wheel poses in the car's frame (as Vehicle builds them)
      const wheelPose = car.wheels.map(([wx, wy]) => {
        const m = new THREE.Matrix4().makeTranslation(wx, car.wr, -wy);
        if (wx < 0) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
        return m;
      });
      if (LITE || far) wheelPose.length = 0;
      this.group.add(body);
      if (!LITE && !far) this.group.add(wheels);
      if (gl) this.group.add(gl);
      (far ? this.lods : this.sets).set(type, { body, glass: gl, wheels, tint, wheelPose });
      if (LITE) {
        // the same again, small, for the ones further off
        const g2 = oneCar(kit, type).far.clone(), t2 = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
        g2.setAttribute('iTint', t2);
        const b2 = new THREE.InstancedMesh(g2, mat, MAX);
        b2.count = 0;
        b2.frustumCulled = false;
        this.group.add(b2);
        this.small.set(type, { body: b2, glass: null, wheels, tint: t2, wheelPose });
      }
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
  update(dt: number, cam: THREE.Vector3, view?: THREE.Camera) {
    if (LITE && view) {
      this.lite(dt, cam, view);
      return;
    }
    this.t -= dt;
    const moved = Math.hypot(cam.x - this.lastX, cam.z - this.lastZ);
    if (this.t > 0 && moved < 25) return;
    this.t = 0.5;
    this.lastX = cam.x;
    this.lastZ = cam.z;
    this.pick(cam);
  }

  // ---------------------------------------------------------------- the light renderer's way
  /** each car's place, worked out once; the ones near enough to draw, nearest first */
  private poses: Float32Array[] = [];
  private picks: number[] = [];
  private small = new Map<string, TypeSet>();
  private lite(dt: number, cam: THREE.Vector3, view: THREE.Camera) {
    this.t -= dt;
    if (this.t <= 0 || Math.hypot(cam.x - this.lastX, cam.z - this.lastZ) > 12) {
      this.t = 0.5;
      this.lastX = cam.x;
      this.lastZ = cam.z;
      const d2 = (i: number) => (this.list[i].x - cam.x) ** 2 + (this.list[i].z - cam.z) ** 2;
      const R = (RANGE * (0.5 + 0.5 * this.crowd)) ** 2;
      this.picks.length = 0;
      for (let i = 0; i < this.list.length; i++) if (!this.taken.has(i) && d2(i) < R) this.picks.push(i);
      this.picks.sort((a, b) => d2(a) - d2(b));
    }
    const all = [this.lods, this.small];
    for (const m of all) for (const s of m.values()) s.body.count = 0;
    const e = view.matrixWorld.elements, fl = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / fl, fz = -e[10] / fl;
    const most = Math.round(MAX * this.crowd), ca = this.contact.instanceMatrix.array as Float32Array;
    let n = 0;
    for (const i of this.picks) {
      if (n >= most) break;
      const p = this.list[i], dx = p.x - cam.x, dz = p.z - cam.z, d = Math.hypot(dx, dz);
      if (this.taken.has(i) || (d > 7 && dx * fx + dz * fz < d * 0.45)) continue; // (behind you, or well off to the side)
      const s = (d < 24 ? this.lods : this.small).get(p.type)!, k = s.body.count++;
      let m = this.poses[i];
      if (!m) {
        const c = Math.cos(p.rot), q = Math.sin(p.rot);
        m = this.poses[i] = new Float32Array([c, 0, -q, 0, 0, 1, 0, 0, q, 0, c, 0, p.x, 0, p.z, 1]);
      }
      (s.body.instanceMatrix.array as Float32Array).set(m, k * 16);
      paintOf.set(p.paint);
      s.tint.setXYZ(k, Math.pow(paintOf.r, 1 / 2.2), Math.pow(paintOf.g, 1 / 2.2), Math.pow(paintOf.b, 1 / 2.2));
      const D = this.dims.get(p.type)!, o = n++ * 16;
      ca.set(m, o);
      ca[o] *= D.x; ca[o + 2] *= D.x; ca[o + 8] *= D.z; ca[o + 10] *= D.z; ca[o + 13] = 0.03;
    }
    const sent = (a: THREE.BufferAttribute, count: number) => {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count);
      a.needsUpdate = true;
    };
    for (const m of all) for (const s of m.values()) if (s.body.count) sent(s.body.instanceMatrix, s.body.count * 16), sent(s.tint, s.body.count * 3);
    this.contact.count = n;
    if (n) sent(this.contact.instanceMatrix, n * 16);
  }

  /** the cars near enough to draw, nearest first (picked twice a second; which of them are in view, every frame) */
  private near: { i: number; d: number }[] = [];
  /** set by the game: a sphere (or its shadow) in view this frame */
  seen: ((x: number, y: number, z: number, r: number) => boolean) | null = null;
  private pick(cam: THREE.Vector3) {
    const near = (this.near = [] as { i: number; d: number }[]);
    for (let i = 0; i < this.list.length; i++) {
      if (this.taken.has(i)) continue;
      const p = this.list[i];
      const d = Math.abs(p.x - cam.x) + Math.abs(p.z - cam.z);
      if (d < RANGE * 1.3 * this.crowd) near.push({ i, d });
    }
    near.sort((a, b) => a.d - b.d);
    this.rebuild();
  }
  /** (after the city's view test, every frame) the ones in view: the nearest dozen of those in full */
  place() {
    if (!LITE) this.rebuild();
  }
  /** set by the game: the one draw all but the nearest few go into */
  fleet: ((list: { type: string; m: Float32Array; paint: THREE.Color; full: boolean }[]) => void) | null = null;
  private tints: THREE.Color[] = [];
  private pose(i: number) {
    let m = this.poses[i];
    if (!m) {
      const p = this.list[i], c = Math.cos(p.rot), q = Math.sin(p.rot);
      m = this.poses[i] = new Float32Array([c, 0, -q, 0, 0, 1, 0, 0, q, 0, c, 0, p.x, 0, p.z, 1]);
    }
    return m;
  }
  private rebuild() {
    const out: { type: string; m: Float32Array; paint: THREE.Color; full: boolean }[] = [];
    let n = 0, full = 0, key = '';
    const pick: number[] = [], fulls: number[] = [];
    for (const { i, d } of this.near) {
      if (n >= MAX * this.crowd) break;
      if (this.taken.has(i)) continue;
      const p = this.list[i];
      // (out of view, shadow and all: not drawn)
      if (this.seen && !this.seen(p.x, 0.8, p.z, 3)) continue;
      n++;
      const own = full < FULL && d < FULL_R * 1.3 && this.sets.has(p.type);
      if (own) full++, fulls.push(i);
      pick.push(i);
      key += own ? `${i}f,` : `${i},`;
    }
    // (the same cars as last time: nothing to send)
    if (key === this.lastKey) return;
    this.lastKey = key;
    const m = new THREE.Matrix4(), w = new THREE.Matrix4(), ca = this.contact.instanceMatrix.array as Float32Array;
    for (const s of this.sets.values()) (s.body.count = 0), (s.wheels.count = 0), s.glass && (s.glass.count = 0);
    pick.forEach((i, k) => {
      const p = this.list[i], M = this.pose(i), D = this.dims.get(p.type);
      ca.set(M, k * 16);
      if (D) (ca[k * 16] *= D.x), (ca[k * 16 + 2] *= D.x), (ca[k * 16 + 8] *= D.z), (ca[k * 16 + 10] *= D.z), (ca[k * 16 + 13] = 0.03);
      out.push({ type: p.type, m: M, paint: (this.tints[i] ??= new THREE.Color(p.paint)), full: fulls.includes(i) });
    });
    for (const i of fulls) {
      const p = this.list[i], s = this.sets.get(p.type)!, k = s.body.count++, c = this.tints[i];
      m.fromArray(this.pose(i));
      s.body.setMatrixAt(k, m);
      s.tint.setXYZ(k, Math.pow(c.r, 1 / 2.2), Math.pow(c.g, 1 / 2.2), Math.pow(c.b, 1 / 2.2));
      if (s.glass) s.glass.setMatrixAt(s.glass.count++, m);
      for (const wp of s.wheelPose) s.wheels.setMatrixAt(s.wheels.count++, w.multiplyMatrices(m, wp));
    }
    const send = (a: THREE.BufferAttribute, count: number) => {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count);
      a.needsUpdate = true;
    };
    this.contact.count = n;
    if (n) send(this.contact.instanceMatrix, n * 16);
    for (const s of this.sets.values()) {
      const on = s.body.count > 0;
      s.body.visible = s.wheels.visible = on;
      if (s.glass) s.glass.visible = on;
      if (!on) continue;
      send(s.body.instanceMatrix, s.body.count * 16);
      send(s.tint, s.body.count * 3);
      send(s.wheels.instanceMatrix, s.wheels.count * 16);
      if (s.glass) send(s.glass.instanceMatrix, s.glass.count * 16);
    }
    this.fleet?.(out);
  }
  private lastKey = '';

  /** the nearest untaken parked car whose side is within maxD of (x, z) */
  nearest(x: number, z: number, maxD: number): { index: number; car: ParkedCar; d: number } | null {
    let best: { index: number; car: ParkedCar; d: number } | null = null;
    // (asked every frame on foot, for the car beside you: only the squares round about are gone through)
    if (!this.squares.size) this.list.forEach((p, i) => {
      const k = Math.floor(p.x / 24) * 4096 + Math.floor(p.z / 24), l = this.squares.get(k);
      if (l) l.push(i);
      else this.squares.set(k, [i]);
    });
    const look: number[] = [];
    if (maxD < 60) for (let a = Math.floor((x - maxD - 1) / 24); a <= Math.floor((x + maxD + 1) / 24); a++) for (let b = Math.floor((z - maxD - 1) / 24); b <= Math.floor((z + maxD + 1) / 24); b++) look.push(...(this.squares.get(a * 4096 + b) ?? []));
    else for (let i = 0; i < this.list.length; i++) look.push(i);
    for (const i of look) {
      if (this.taken.has(i)) continue;
      const p = this.list[i];
      if (Math.abs(p.x - x) > maxD + 1 || Math.abs(p.z - z) > maxD + 1) continue;
      const d = Math.hypot(p.x - x, p.z - z) - 1.0;
      if (d < maxD && (!best || d < best.d)) best = { index: i, car: p, d };
    }
    return best;
  }

  private squares = new Map<number, number[]>();
  /** the ones standing within r of a point, nearest first */
  within(x: number, z: number, r: number): number[] {
    const out: [number, number][] = [];
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      if (this.taken.has(i) || Math.abs(p.x - x) > r || Math.abs(p.z - z) > r) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < r) out.push([d, i]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((o) => o[1]);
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
