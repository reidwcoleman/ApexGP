/**
 * Static batching: the plain meshes directly under a group that share a material (and the same shadow
 * flags, render order and attribute layout) become ONE mesh, their transforms baked into the geometry.
 * For scenery built from many small pieces that never move on their own (trusses, beams, rails): one
 * draw each instead of dozens. Instanced, skinned and morphing meshes, and anything with children, are
 * left as they are. Returns how many meshes were folded away.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export function mergeStatic(group: THREE.Object3D, keep?: (m: THREE.Mesh) => boolean): number {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const c of group.children) {
    const m = c as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) continue;
    if (Array.isArray(m.material) || m.children.length || m.geometry.morphAttributes.position || keep?.(m)) continue;
    const attrs = Object.keys(m.geometry.attributes).sort().join(',') + (m.geometry.index ? '+i' : '');
    const key = `${m.material.uuid}|${+m.castShadow}${+m.receiveShadow}|${m.renderOrder}|${+m.visible}|${attrs}`;
    const b = buckets.get(key);
    if (b) b.push(m);
    else buckets.set(key, [m]);
  }
  let folded = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => {
      m.updateMatrix();
      return m.geometry.clone().applyMatrix4(m.matrix);
    });
    const merged = mergeGeometries(geos);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const first = list[0];
    const one = new THREE.Mesh(merged, first.material);
    one.name = first.name ? first.name + '+merged' : 'merged';
    one.castShadow = first.castShadow;
    one.receiveShadow = first.receiveShadow;
    one.renderOrder = first.renderOrder;
    one.visible = first.visible;
    for (const m of list) group.remove(m);
    group.add(one);
    folded += list.length - 1;
  }
  return folded;
}
