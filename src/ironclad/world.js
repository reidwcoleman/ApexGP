// Collision world: terrain + oriented-box / cylinder colliders + hittable targets.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class World {
  constructor(terrain) {
    this.T = terrain;
    this.cols = [];
    this.targets = new Set();
    this.grid = new Map(); // coarse spatial hash for colliders
  }
  addBox(x, z, hx, hz, rot, y0, y1, tag) {
    const c = { kind: 'box', x, z, hx, hz, rot, cos: Math.cos(rot), sin: Math.sin(rot), y0, y1, tag, on: true };
    this._index(c, Math.hypot(hx, hz));
    return c;
  }
  addCyl(x, z, r, y0, y1, tag) {
    const c = { kind: 'cyl', x, z, r, y0, y1, tag, on: true };
    this._index(c, r);
    return c;
  }
  // collider from an object's local bounding box (assumes yaw-only rotation, uniform scale)
  addFromObject(o, kind = 'box', shrink = 0.92) {
    o.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      box.union(bb);
    });
    const s = o.scale.x;
    const cx = (box.min.x + box.max.x) / 2 * s, cz = (box.min.z + box.max.z) / 2 * s;
    const yaw = o.rotation.y, c = Math.cos(yaw), sn = Math.sin(yaw);
    const wx = o.position.x + cx * c + cz * sn, wz = o.position.z - cx * sn + cz * c;
    const y0 = o.position.y + box.min.y * s, y1 = o.position.y + box.max.y * s;
    if (kind === 'cyl') return this.addCyl(wx, wz, Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 * s * shrink, y0, y1);
    return this.addBox(wx, wz, (box.max.x - box.min.x) / 2 * s * shrink, (box.max.z - box.min.z) / 2 * s * shrink, yaw, y0, y1);
  }
  _index(c, r) {
    c.r0 = r;
    const x0 = Math.floor((c.x - r) / 16), x1 = Math.floor((c.x + r) / 16), z0 = Math.floor((c.z - r) / 16), z1 = Math.floor((c.z + r) / 16);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = i * 4096 + j;
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(c);
    }
    this.cols.push(c);
  }
  near(x, z, r = 2) {
    const out = new Set();
    const x0 = Math.floor((x - r) / 16), x1 = Math.floor((x + r) / 16), z0 = Math.floor((z - r) / 16), z1 = Math.floor((z + r) / 16);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const L = this.grid.get(i * 4096 + j);
      if (L) for (const c of L) if (c.on) out.add(c);
    }
    return out;
  }
  _local(c, x, z) {
    const dx = x - c.x, dz = z - c.z;
    return [dx * c.cos - dz * c.sin, dx * c.sin + dz * c.cos];
  }
  inside2D(c, x, z, pad = 0) {
    if (c.kind === 'cyl') return Math.hypot(x - c.x, z - c.z) < c.r + pad;
    const [lx, lz] = this._local(c, x, z);
    return Math.abs(lx) < c.hx + pad && Math.abs(lz) < c.hz + pad;
  }
  // highest walkable surface at (x,z) not far above y
  ground(x, z, y = 1e9) {
    let h = this.T.height(x, z);
    for (const c of this.near(x, z, 1)) if (c.y1 <= y + 0.5 && c.y1 > h && this.inside2D(c, x, z, 0)) h = c.y1;
    return h;
  }
  // push a vertical capsule (radius r, height hgt) out of colliders; returns pushed xz
  resolve(p, r, hgt) {
    for (let it = 0; it < 2; it++) for (const c of this.near(p.x, p.z, r + 1)) {
      if (p.y + 0.35 >= c.y1 || p.y + hgt <= c.y0) continue;
      if (c.kind === 'cyl') {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-4) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
      } else {
        const [lx, lz] = this._local(c, p.x, p.z);
        const ox = c.hx + r - Math.abs(lx), oz = c.hz + r - Math.abs(lz);
        if (ox > 0 && oz > 0) {
          let nx = lx, nz = lz;
          if (ox < oz) nx = Math.sign(lx || 1) * (c.hx + r); else nz = Math.sign(lz || 1) * (c.hz + r);
          p.x = c.x + nx * c.cos + nz * c.sin;
          p.z = c.z - nx * c.sin + nz * c.cos;
        }
      }
    }
  }
  // move with terrain walls: steep rises block horizontal motion
  move(p, dx, dz, r, hgt, grounded, step = 0.7) {
    const T = this.T;
    const lim = grounded ? step : 0.15;
    const tryAt = (x, z) => {
      const h = T.height(x, z);
      if (h > p.y + lim) return false;
      // keep a margin from walls: sample around the radius
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        if (T.height(x + Math.cos(a) * r, z + Math.sin(a) * r) > p.y + lim + 0.6) return false;
      }
      return true;
    };
    if (tryAt(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; }
    else if (tryAt(p.x + dx, p.z)) p.x += dx;
    else if (tryAt(p.x, p.z + dz)) p.z += dz;
    this.resolve(p, r, hgt);
    const b = T.def.bounds;
    p.x = Math.max(b.x0 + 4, Math.min(b.x1 - 4, p.x));
    p.z = Math.max(b.z0 + 4, Math.min(b.z1 - 4, p.z));
  }
  // segment vs world geometry: {t, point, normal, col} or null
  segStatic(a, b) {
    let best = null;
    const tT = this.T.segHit(a, b);
    if (tT >= 0) {
      const pt = a.clone().lerp(b, tT);
      best = { t: tT, point: pt, normal: this.T.normal(pt.x, pt.z), col: null };
    }
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    const rad = Math.hypot(b.x - a.x, b.z - a.z) / 2 + 1;
    for (const c of this.near(mx, mz, rad)) {
      const h = this._segCol(c, a, b);
      if (h && (!best || h.t < best.t)) best = h;
    }
    return best;
  }
  _segCol(c, a, b) {
    if (c.kind === 'cyl') {
      // treat as box of side 2r (cheap)
      const cc = { x: c.x, z: c.z, hx: c.r, hz: c.r, cos: 1, sin: 0, y0: c.y0, y1: c.y1 };
      return this._segCol({ ...cc, kind: 'box' }, a, b);
    }
    const [ax, az] = this._local(c, a.x, a.z), [bx, bz] = this._local(c, b.x, b.z);
    const o = [ax, a.y, az], d = [bx - ax, b.y - a.y, bz - az];
    const mn = [-c.hx, c.y0, -c.hz], mxv = [c.hx, c.y1, c.hz];
    let t0 = 0, t1 = 1, axis = -1, sign = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mxv[i]) return null; continue; }
      let ta = (mn[i] - o[i]) / d[i], tb = (mxv[i] - o[i]) / d[i];
      let s = -1;
      if (ta > tb) { [ta, tb] = [tb, ta]; s = 1; }
      if (ta > t0) { t0 = ta; axis = i; sign = s; }
      t1 = Math.min(t1, tb);
      if (t0 > t1) return null;
    }
    if (axis < 0) return null;
    const n = new THREE.Vector3();
    if (axis === 1) n.set(0, sign, 0);
    else {
      const lx = axis === 0 ? sign : 0, lz = axis === 2 ? sign : 0;
      n.set(lx * c.cos + lz * c.sin, 0, -lx * c.sin + lz * c.cos);
    }
    return { t: t0, point: a.clone().lerp(b, t0), normal: n, col: c };
  }
  // segment vs targets (vertical capsules). filter(target) -> bool
  segTargets(a, b, filter, maxT = 1) {
    let best = null;
    for (const tg of this.targets) {
      if (!tg.alive || (filter && !filter(tg))) continue;
      const h = segCapsule(a, b, tg.pos, tg.pos.y + tg.y0, tg.pos.y + tg.y1, tg.r);
      if (h !== null && h <= maxT && (!best || h < best.t)) best = { t: h, target: tg };
    }
    if (best) {
      best.point = a.clone().lerp(b, best.t);
      best.head = best.target.head && best.point.y > best.target.pos.y + best.target.head;
    }
    return best;
  }
  los(a, b) {
    return !this.segStatic(a, b);
  }
}

// segment a->b vs vertical capsule axis (cx, y0..y1, cz) radius r. Returns t or null.
export function segCapsule(a, b, c, y0, y1, r) {
  // closest points between segment AB and segment CD
  const p1 = a, d1 = _a.subVectors(b, a);
  const p2x = c.x, p2y = y0, p2z = c.z;
  const d2y = y1 - y0;
  const rx = p1.x - p2x, ry = p1.y - p2y, rz = p1.z - p2z;
  const A = d1.lengthSq(), E = d2y * d2y, F = d2y * ry;
  let s, t;
  const Cc = d1.x * rx + d1.y * ry + d1.z * rz;
  const B = d1.y * d2y;
  const den = A * E - B * B;
  s = den > 1e-9 ? Math.max(0, Math.min(1, (B * F - Cc * E) / den)) : 0;
  t = E > 1e-9 ? (B * s + F) / E : 0;
  if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -Cc / A)); }
  else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (B - Cc) / A)); }
  const qx = p1.x + d1.x * s - p2x, qy = p1.y + d1.y * s - (p2y + d2y * t), qz = p1.z + d1.z * s - p2z;
  if (qx * qx + qy * qy + qz * qz > r * r) return null;
  // back off to the surface approximately
  const L = Math.sqrt(A);
  const back = Math.sqrt(Math.max(0, r * r - (qx * qx + qy * qy + qz * qz))) / Math.max(L, 1e-6);
  return Math.max(0, s - back);
}
