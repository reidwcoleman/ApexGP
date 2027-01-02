import * as THREE from 'three';

/**
 * A mesh's matching corners shared, as three's mergeVertices does it (to a thousandth, every attribute the same) and
 * several times quicker: that one writes each corner out as text to tell them apart, a third of a second of a
 * Chromebook's start for every car.
 */
export function shareCorners(g: THREE.BufferGeometry, tol = 1e-3): THREE.BufferGeometry {
  const names = Object.keys(g.attributes), at = names.map((n) => g.attributes[n] as THREE.BufferAttribute);
  const src = g.index, n = src ? src.count : at[0].count, wide = at.reduce((a, t) => a + t.itemSize, 0);
  // every corner as whole thousandths, side by side
  const q = new Int32Array(at[0].count * wide);
  let off = 0;
  for (const t of at) {
    const k = t.itemSize, plain = !t.normalized && !(t as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute;
    for (let i = 0; i < t.count; i++) for (let c = 0; c < k; c++) q[i * wide + off + c] = (plain ? t.array[i * k + c] : t.getComponent(i, c)) / tol + 0.5;
    off += k;
  }
  let size = 1024;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), first = new Int32Array(n), idx = new Uint32Array(n);
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const v = src ? src.getX(i) : i, a = v * wide;
    let h = 0x811c9dc5;
    for (let c = 0; c < wide; c++) h = Math.imul(h ^ q[a + c], 0x01000193) ^ (h >>> 15);
    let s = (h ^ (h >>> 13)) & (size - 1);
    for (;;) {
      const k = table[s];
      if (k < 0) {
        table[s] = kept;
        first[kept] = v;
        idx[i] = kept++;
        break;
      }
      const b = first[k] * wide;
      let c = 0;
      while (c < wide && q[a + c] === q[b + c]) c++;
      if (c === wide) {
        idx[i] = k;
        break;
      }
      s = (s + 1) & (size - 1);
    }
  }
  const out = new THREE.BufferGeometry();
  at.forEach((t, j) => {
    const k = t.itemSize, A = new (t.array.constructor as Float32ArrayConstructor)(kept * k);
    for (let i = 0; i < kept; i++) for (let c = 0; c < k; c++) A[i * k + c] = t.array[first[i] * k + c];
    out.setAttribute(names[j], new THREE.BufferAttribute(A, k, t.normalized));
  });
  out.setIndex(new THREE.BufferAttribute(kept < 65536 ? new Uint16Array(idx) : idx, 1));
  return out;
}
