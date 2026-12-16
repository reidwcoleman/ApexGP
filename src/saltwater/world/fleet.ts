import * as THREE from 'three';
import type { Kit } from '../assets/kit';
import type { Textures } from './city';
import type { Vehicle } from '../entities/vehicle';
import { makeKitMaterial } from '../render/kitMaterial';
import { oneCar } from '../lite/cars';
import { noFarShadow } from './sky';

/**
 * Everybody else's car, once it is more than a few lengths off: all of one kind in a single draw (a car of its own is
 * seven), so there can be sixty of them on the road. Near ones, wrecks, anything with a siren on or a garage job is
 * drawn as itself. The full renderer only; the light one has its own way (lite/cars.ts).
 */
const MOST = 26;

export class Fleet {
  readonly group = new THREE.Group();
  private sets = new Map<string, { m: THREE.InstancedMesh; tint: THREE.InstancedBufferAttribute }>();
  private mat: THREE.MeshStandardMaterial;

  constructor(private kit: Kit, tex: Textures) {
    const t = tex.cars ?? tex;
    this.mat = makeKitMaterial({ albedo: t.albedo, normal: t.normal, physical: true, car: true, instanced: true, tex: true });
    this.group.name = 'fleet';
  }

  private of(type: string) {
    let s = this.sets.get(type);
    if (!s) {
      const geo = oneCar(this.kit, type).whole.clone();
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
      tint.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iTint', tint);
      const m = new THREE.InstancedMesh(geo, this.mat, MOST);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      noFarShadow(m);
      this.group.add(m);
      this.sets.set(type, (s = { m, tint }));
    }
    return s;
  }

  update(cars: readonly Vehicle[], night: number, seen: (x: number, y: number, z: number, r: number) => boolean) {
    for (const s of this.sets.values()) s.m.count = 0;
    (this.mat.userData.kit.uLights.value as THREE.Vector4).set(night > 0.45 ? 1 : 0, night > 0.45 ? 0.35 : 0, 0, 0);
    for (const v of cars) {
      const plain = v.far && !v.siren && !v.tumble && !v.airborne && !v.mods && v.health > 400 && v.sinking === 0 && v.driver !== 'player';
      if (!plain) {
        v.group.visible = true;
        continue;
      }
      const s = this.of(v.type);
      if (s.m.count >= MOST) {
        v.group.visible = true;
        continue;
      }
      v.group.visible = false;
      if (!seen(v.pos.x, 0.8, v.pos.z, 4)) continue;
      const k = s.m.count++;
      v.group.updateMatrix();
      s.m.setMatrixAt(k, v.group.matrix);
      const p = v.paint;
      s.tint.setXYZ(k, Math.pow(p.r, 1 / 2.2), Math.pow(p.g, 1 / 2.2), Math.pow(p.b, 1 / 2.2));
    }
    for (const s of this.sets.values()) {
      s.m.visible = s.m.count > 0;
      if (!s.m.count) continue;
      s.m.instanceMatrix.clearUpdateRanges();
      s.m.instanceMatrix.addUpdateRange(0, s.m.count * 16);
      s.m.instanceMatrix.needsUpdate = true;
      s.tint.clearUpdateRanges();
      s.tint.addUpdateRange(0, s.m.count * 3);
      s.tint.needsUpdate = true;
    }
  }
}
