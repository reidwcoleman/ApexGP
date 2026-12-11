import * as THREE from 'three';
import type { Kit } from '../assets/kit';

/**
 * A car in as few draws as it can be had: its far version with the windows as solid dark glass and, for the parked
 * ones, the wheels set in place. One geometry, one draw, where the full car is seven; a tenth of the triangles again
 * for the ones a little way off.
 */
const ATTRS = ['position', 'normal', 'uv', 'uv1', 'color', 'aMat'] as const;

function join(parts: { g: THREE.BufferGeometry; m?: THREE.Matrix4; glass?: boolean }[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const n = parts.reduce((a, p) => a + p.g.attributes.position.count, 0);
  for (const name of ATTRS) {
    const a0 = parts[0].g.attributes[name] as THREE.BufferAttribute;
    const size = a0.itemSize;
    const arr = new (a0.array.constructor as new (n: number) => Float32Array)(n * size);
    let o = 0;
    for (const p of parts) {
      arr.set((p.g.attributes[name] as THREE.BufferAttribute).array as Float32Array, o);
      const cnt = p.g.attributes[name].count;
      if (p.m && name === 'position') {
        const v = new THREE.Vector3();
        for (let i = 0; i < cnt; i++) {
          v.fromArray(arr, o + i * 3).applyMatrix4(p.m).toArray(arr, o + i * 3);
        }
      } else if (p.m && name === 'normal') {
        // (signed bytes; the wheels are only ever turned about the upright axis)
        const c = p.m.elements[0], s = p.m.elements[8];
        for (let i = o; i < o + cnt * size; i += size) {
          const x = arr[i], z = arr[i + 2];
          arr[i] = c * x + s * z;
          arr[i + 2] = -s * x + c * z;
        }
      } else if (p.glass && name === 'aMat') for (let i = o; i < o + cnt * 4; i += 4) (arr[i] = 0), (arr[i + 1] = 0), (arr[i + 2] = 2), (arr[i + 3] = 0);
      o += cnt * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size, a0.normalized));
  }
  const idx = new (n > 65535 ? Uint32Array : Uint16Array)(parts.reduce((a, p) => a + p.g.index!.count, 0));
  let o = 0, base = 0;
  for (const p of parts) {
    const a = p.g.index!.array;
    for (let i = 0; i < a.length; i++) idx[o++] = a[i] + base;
    base += p.g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

export interface OneCar {
  /** body and windows */
  body: THREE.BufferGeometry;
  /** the same with the wheels on */
  whole: THREE.BufferGeometry;
  /** all of it in under 900 triangles, for further off (packed: tools/saltwater/pack.mjs lite) */
  far: THREE.BufferGeometry;
}
const made = new Map<string, OneCar>();
export const hasCar = (type: string) => made.has(type);
export function oneCar(kit: Kit, type: string): OneCar {
  let c = made.get(type);
  if (!c) {
    const body = kit.objects.get(type + '_lod')!.geometry, glass = kit.objects.get(type + '_lod_glass')?.geometry, wheel = kit.objects.get(type + '_wheel_lod')!.geometry;
    const car = kit.objects.get(type)!.car!;
    const shell = [{ g: body }, ...(glass ? [{ g: glass, glass: true }] : [])];
    const wheels = car.wheels.map(([x, y]) => {
      const m = new THREE.Matrix4().makeTranslation(x, car.wr, -y);
      if (x < 0) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
      return { g: wheel, m };
    });
    const whole = join([...shell, ...wheels]);
    c = { body: join(shell), whole, far: kit.objects.get(type + '_far')?.geometry ?? whole };
    made.set(type, c);
  }
  return c;
}
