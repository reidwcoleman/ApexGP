import * as THREE from 'three';

/** a copy of a glTF mesh's geometry in plain float attributes (Kiln exports quantised int16 data, which
 *  can't take a baked transform), with only the attributes named kept, transformed by `m` */
export function bakeGeometry(src: THREE.BufferGeometry, m: THREE.Matrix4, keep: string[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k of keep) {
    const a = src.getAttribute(k) as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    if (!a) continue;
    const n = a.count, s = a.itemSize, arr = new Float32Array(n * s);
    for (let i = 0; i < n; i++) {
      arr[i * s] = a.getX(i);
      if (s > 1) arr[i * s + 1] = a.getY(i);
      if (s > 2) arr[i * s + 2] = a.getZ(i);
      if (s > 3) arr[i * s + 3] = a.getW(i);
    }
    g.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  g.applyMatrix4(m);
  if (keep.includes('normal') && !g.getAttribute('normal')) g.computeVertexNormals();
  else if (g.getAttribute('normal')) {
    const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < nrm.count; i++) { v.fromBufferAttribute(nrm, i).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}
