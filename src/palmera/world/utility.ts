// The suburbs' overhead lines: timber utility poles along one side of every residential street, a
// crossarm with three insulators at the top, a pole-top transformer on every third one, and three
// wires sagging between them. A Florida street without them read as a model village.
import * as THREE from 'three';
import { groundAt, regionAt, ROAD_HALF, SIDEWALK, type CityMap } from './map';

const CELL = 120;
const H = 9.5;
const SPAN = 36;

function poleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const col = (g: THREE.BufferGeometry, c: number) => {
    const cc = new THREE.Color(c);
    const n = g.getAttribute('position').count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([cc.r, cc.g, cc.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g.index ? g.toNonIndexed() : g;
  };
  // the pole (x across the road, z along it), weathered grey-brown timber
  parts.push(col(new THREE.CylinderGeometry(0.1, 0.14, H, 8).translate(0, H / 2, 0), 0x5e5043));
  // crossarm across the road and its two braces
  parts.push(col(new THREE.BoxGeometry(2.0, 0.1, 0.1).translate(0, H - 0.75, 0), 0x6a5a4a));
  for (const s of [-1, 1]) {
    const br = new THREE.BoxGeometry(0.05, 0.6, 0.04);
    br.rotateZ(s * 0.75);
    br.translate(s * 0.22, H - 1.0, 0);
    parts.push(col(br, 0x4a4038));
  }
  // insulators
  for (const x of [-0.85, 0, 0.85]) parts.push(col(new THREE.CylinderGeometry(0.035, 0.05, 0.16, 6).translate(x, H - 0.62, 0), 0x9aa3a8));
  const merged = mergeAll(parts);
  merged.computeVertexNormals();
  return merged;
}

function transformerGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.26, 0.26, 0.75, 12).translate(0.32, H - 2.0, 0);
  return g;
}

function mergeAll(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  for (const g of list) {
    const p = g.getAttribute('position'), c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      col.push(c.getX(i), c.getY(i), c.getZ(i));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

export function buildUtilityLines(scene: THREE.Scene, map: CityMap) {
  const poles: { x: number; y: number; z: number; h: number; tr: boolean }[] = [];
  const cells = new Map<string, { x: number; z: number; wires: number[] }>();
  let k = 0;
  for (const e of map.edges) {
    if (e.bridge || e.swamp || e.len < 40) continue;
    const A = map.nodes[e.a];
    const mx = A.x + e.dx * e.len * 0.5, mz = A.z + e.dz * e.len * 0.5;
    if (regionAt(mx, mz) !== 'suburb') continue;
    // one side of the street, the back of the sidewalk
    const side = e.id % 2 ? 1 : -1;
    const rx = -e.dz * side, rz = e.dx * side;
    const off = ROAD_HALF + SIDEWALK - 0.35;
    const n = Math.max(1, Math.round((e.len - 20) / SPAN));
    const step = (e.len - 20) / n;
    const h = Math.atan2(rx, rz);
    let prev: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i <= n; i++) {
      const t = 10 + i * step;
      const x = A.x + e.dx * t + rx * off, z = A.z + e.dz * t + rz * off;
      const y = groundAt(x, z);
      poles.push({ x, y, z, h, tr: k++ % 3 === 0 });
      if (prev) {
        const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
        let c = cells.get(key);
        if (!c) cells.set(key, (c = { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, wires: [] }));
        // three wires from insulator to insulator, sagging 0.45 m mid-span
        for (const w of [-0.85, 0, 0.85]) {
          const ax = prev.x + rx * w, az = prev.z + rz * w, ay = prev.y + H - 0.55;
          const bx = x + rx * w, bz = z + rz * w, by = y + H - 0.55;
          const N = 10;
          for (let s = 0; s < N; s++) {
            const f0 = s / N, f1 = (s + 1) / N;
            const sag = (f: number) => -0.45 * 4 * f * (1 - f);
            c.wires.push(ax + (bx - ax) * f0, ay + (by - ay) * f0 + sag(f0), az + (bz - az) * f0, ax + (bx - ax) * f1, ay + (by - ay) * f1 + sag(f1), az + (bz - az) * f1);
          }
        }
      }
      prev = { x, y, z };
    }
  }
  const poleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const trMat = new THREE.MeshStandardMaterial({ color: 0x8e979c, roughness: 0.5, metalness: 0.4 });
  const pg = poleGeometry(), tg = transformerGeometry();
  const im = new THREE.InstancedMesh(pg, poleMat, poles.length);
  const trs = poles.filter((p) => p.tr);
  const tm = new THREE.InstancedMesh(tg, trMat, Math.max(1, trs.length));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  poles.forEach((p, i) => im.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.h + Math.PI / 2), one)));
  trs.forEach((p, i) => tm.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.h + Math.PI / 2), one)));
  tm.count = trs.length;
  for (const m of [im, tm]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    scene.add(m);
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.85 });
  const wires: { m: THREE.LineSegments; x: number; z: number }[] = [];
  for (const c of cells.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(c.wires, 3));
    const ls = new THREE.LineSegments(g, wireMat);
    scene.add(ls);
    wires.push({ m: ls, x: c.x, z: c.z });
  }
  return {
    poles: poles.length,
    update(cam: THREE.Vector3) {
      for (const w of wires) w.m.visible = Math.hypot(w.x - cam.x, w.z - cam.z) < 300;
    },
  };
}
