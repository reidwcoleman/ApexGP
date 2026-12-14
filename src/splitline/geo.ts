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

/**
 * Fuse the still meshes of a built model: under each rigid node (the root and every node in `rigid`,
 * the parts that move), the meshes that share a material become one mesh, their own transforms baked
 * into the vertices. A bike is several hundred small parts; drawn one by one, the draw calls cost a slow
 * processor more than the triangles cost its GPU. Subtrees in `skip` are left alone.
 */
export function fuse(root: THREE.Object3D, rigid: THREE.Object3D[], skip: THREE.Object3D[] = []): { before: number; after: number } {
  root.updateMatrixWorld(true);
  const nodes = new Set<THREE.Object3D>([root, ...rigid]);
  const skipped = new Set(skip);
  const owner = (o: THREE.Object3D): THREE.Object3D | null => {
    for (let p = o.parent; p; p = p.parent) { if (skipped.has(p)) return null; if (nodes.has(p)) return p; }
    return null;
  };
  const sets = new Map<string, { node: THREE.Object3D; mat: THREE.Material; like: THREE.Mesh; meshes: THREE.Mesh[] }>();
  let before = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    before++;
    if ((m as unknown as THREE.SkinnedMesh).isSkinnedMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || skipped.has(m) || m.userData.keep || m.children.length) return;
    for (let p: THREE.Object3D | null = m; p && p !== root; p = p.parent) if (!p.visible) return;
    const node = owner(m);
    if (!node) return;
    const key = `${node.uuid}|${m.material.uuid}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${m.layers.mask}`;
    let s = sets.get(key);
    if (!s) sets.set(key, (s = { node, mat: m.material, like: m, meshes: [] }));
    s.meshes.push(m);
  });
  const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  let made = 0, gone = 0;
  for (const s of sets.values()) {
    if (s.meshes.length < 2) continue;
    inv.copy(s.node.matrixWorld).invert();
    const wantsUv = s.meshes.some((m) => m.geometry.getAttribute('uv'));
    const wantsCol = (s.mat as THREE.MeshStandardMaterial).vertexColors === true;
    let nv = 0, ni = 0;
    for (const m of s.meshes) { const g = m.geometry; nv += g.getAttribute('position').count; ni += g.index ? g.index.count : g.getAttribute('position').count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = wantsUv ? new Float32Array(nv * 2) : null, col = wantsCol ? new Float32Array(nv * 3).fill(1) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const m of s.meshes) {
      const g = m.geometry;
      rel.multiplyMatrices(inv, m.matrixWorld);
      nm.getNormalMatrix(rel);
      const flip = rel.determinant() < 0;
      const gp = g.getAttribute('position'), gn = g.getAttribute('normal'), gu = g.getAttribute('uv'), gc = g.getAttribute('color');
      const n = gp.count;
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(gp, i).applyMatrix4(rel);
        pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        if (gn) { v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z; }
        if (uv && gu) { uv[(vo + i) * 2] = gu.getX(i); uv[(vo + i) * 2 + 1] = gu.getY(i); }
        if (col && gc) { col[(vo + i) * 3] = gc.getX(i); col[(vo + i) * 3 + 1] = gc.getY(i); col[(vo + i) * 3 + 2] = gc.getZ(i); }
      }
      const gi = g.index, cnt = gi ? gi.count : n;
      for (let i = 0; i + 2 < cnt; i += 3) {
        const a = gi ? gi.getX(i) : i, b = gi ? gi.getX(i + 1) : i + 1, c = gi ? gi.getX(i + 2) : i + 2;
        idx[io + i] = vo + a; idx[io + i + 1] = vo + (flip ? c : b); idx[io + i + 2] = vo + (flip ? b : c);
      }
      vo += n; io += cnt;
      m.removeFromParent();
      gone++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, s.mat);
    mesh.castShadow = s.like.castShadow; mesh.receiveShadow = s.like.receiveShadow; mesh.renderOrder = s.like.renderOrder; mesh.layers.mask = s.like.layers.mask;
    mesh.frustumCulled = s.like.frustumCulled;
    mesh.matrixAutoUpdate = false;       // (it sits at its node's own origin, for good)
    s.node.add(mesh);
    made++;
  }
  // the emptied groups go too (nothing left to place)
  for (let pass = 0; pass < 6; pass++) {
    const dead: THREE.Object3D[] = [];
    root.traverse((o) => { if ((o as THREE.Group).isGroup && !o.children.length && !nodes.has(o) && !skipped.has(o) && o !== root) dead.push(o); });
    if (!dead.length) break;
    for (const d of dead) d.removeFromParent();
  }
  return { before, after: before - gone + made };
}

/**
 * One shadow caster per rigid node. A fused bike is still a hundred meshes, and the sun's shadow pass drew
 * every one of them again; the shadow needs only their outline. The meshes under each rigid node (the
 * root and every node in `rigid`) that cast are copied into one position-only mesh that is drawn into
 * the shadow map and nowhere else, and they stop casting themselves. Meshes marked `userData.proxy`.
 */
export function shadowProxies(root: THREE.Object3D, rigid: THREE.Object3D[], skip: THREE.Object3D[] = []): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  const nodes = new Set<THREE.Object3D>([root, ...rigid]);
  const skipped = new Set(skip);
  const sets = new Map<THREE.Object3D, THREE.Mesh[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.castShadow || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    let node: THREE.Object3D | null = null;
    for (let q: THREE.Object3D | null = m; q; q = q.parent) { if (skipped.has(q)) return; if (!node && q !== m && nodes.has(q)) node = q; if (q === root) break; }
    if (!node) return;
    (sets.get(node) ?? sets.set(node, []).get(node)!).push(m);
  });
  const mat = new THREE.MeshBasicMaterial();
  const inv = new THREE.Matrix4(), rel = new THREE.Matrix4(), v = new THREE.Vector3();
  const out: THREE.Mesh[] = [];
  for (const [node, meshes] of sets) {
    let nv = 0, ni = 0;
    for (const m of meshes) { const g = m.geometry; nv += g.getAttribute('position').count; ni += g.index ? g.index.count : g.getAttribute('position').count; }
    const pos = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    inv.copy(node.matrixWorld).invert();
    for (const m of meshes) {
      const g = m.geometry, gp = g.getAttribute('position'), n = gp.count;
      rel.multiplyMatrices(inv, m.matrixWorld);
      const flip = rel.determinant() < 0;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(gp, i).applyMatrix4(rel); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z; }
      const gi = g.index, cnt = gi ? gi.count : n;
      for (let i = 0; i + 2 < cnt; i += 3) {
        const a = gi ? gi.getX(i) : i, b = gi ? gi.getX(i + 1) : i + 1, c = gi ? gi.getX(i + 2) : i + 2;
        idx[io + i] = vo + a; idx[io + i + 1] = vo + (flip ? c : b); idx[io + i + 2] = vo + (flip ? b : c);
      }
      vo += n; io += cnt;
      m.castShadow = false;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    mesh.userData.proxy = true;
    // drawn for the sun only: nothing of it for any camera
    mesh.onBeforeRender = () => { geo.setDrawRange(0, 0); };
    mesh.onBeforeShadow = () => { geo.setDrawRange(0, Infinity); };
    node.add(mesh);
    out.push(mesh);
  }
  return out;
}
