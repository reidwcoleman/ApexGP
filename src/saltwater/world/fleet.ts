import * as THREE from 'three';
import type { Kit } from '../assets/kit';
import type { Textures } from './city';
import type { Vehicle } from '../entities/vehicle';
import { makeKitMaterial } from '../render/kitMaterial';
import { Batch, SEEN, SHADE } from '../render/batch';
import { oneCar } from '../lite/cars';

/**
 * Everybody else's car, once it is more than a few lengths off, and every car along the kerb: all of them, whatever the
 * model, in one draw (a car of its own is seven). Near ones, wrecks, anything with a siren on or a garage job is drawn as
 * itself, and only its shadow comes from here. The full renderer only; the light one has its own way (lite/cars.ts).
 */
const MOST = 260;

export class Fleet {
  readonly mesh: Batch;
  private id = new Map<string, number>();
  private k = 0;
  /** the cars along the kerb: the same from one frame to the next, so they keep the first places */
  private kerb = 0;

  constructor(kit: Kit, tex: Textures, types: string[]) {
    const t = tex.cars ?? tex;
    const mat = makeKitMaterial({ albedo: t.albedo, normal: t.normal, physical: true, car: true, instanced: true, tex: true, batch: true });
    const geos = types.map((type, i) => (this.id.set(type, i), oneCar(kit, type).whole));
    this.mesh = new Batch(MOST, geos, mat);
    this.mesh.name = 'fleet';
  }

  private put(type: string, m: ArrayLike<number>, paint: THREE.Color, lit: number, show: number) {
    const id = this.id.get(type), b = this.mesh, k = this.k;
    if (id === undefined || k >= MOST) return false;
    b.geo[k] = id;
    b.show[k] = show;
    const M = b.mat4, o = k * 16, T = b.tint, q = k * 4;
    for (let i = 0; i < 16; i++) M[o + i] = m[i];
    T[q] = paint.r;
    T[q + 1] = paint.g;
    T[q + 2] = paint.b;
    T[q + 3] = lit;
    this.k++;
    return true;
  }

  /** the kerb's, whenever that list changes: each car's placement, paint, and whether it is drawn here or only shades */
  kerbside(list: { type: string; m: Float32Array; paint: THREE.Color; full: boolean }[]) {
    this.k = 0;
    for (const c of list) this.put(c.type, c.m, c.paint, 0, c.full ? SHADE : SEEN | SHADE);
    this.kerb = this.k;
    this.mesh.n = this.k;
    this.mesh.moved();
    this.mesh.tinted();
  }

  update(cars: readonly Vehicle[], night: number, seen: (x: number, y: number, z: number, r: number) => boolean) {
    this.k = this.kerb;
    const lit = night > 0.45 ? 1 : 0;
    for (const v of cars) {
      const there = this.id.has(v.type) && v.sinking === 0;
      const plain = there && v.far && !v.siren && !v.tumble && !v.airborne && !v.mods && v.health > 400 && v.driver !== 'player';
      const inView = seen(v.pos.x, 0.8, v.pos.z, 5);
      let drawn = false;
      if (there && inView) {
        v.group.updateMatrix();
        v.body.updateMatrix();
        // (rolled over or in the air, the body's own tilt matters to its shadow)
        const m = plain ? v.group.matrix : _m.multiplyMatrices(v.group.matrix, v.body.matrix);
        drawn = this.put(v.type, m.elements, v.paint, lit, plain ? SEEN | SHADE : SHADE);
      }
      v.group.visible = !(plain && (drawn || !inView));
      v.shade(!drawn);
    }
    this.mesh.n = this.k;
    this.mesh.moved();
    this.mesh.tinted();
  }
}
const _m = new THREE.Matrix4();
