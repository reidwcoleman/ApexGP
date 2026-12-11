import type * as THREE from 'three';
import type { Vehicle } from '../entities/vehicle';

/** ray (origin o, unit direction d) vs a standing person's vertical capsule at p, height h, radius r: the distance, or -1 */
export function rayCapsule(o: THREE.Vector3, d: THREE.Vector3, p: THREE.Vector3, h: number, r: number) {
  // closest approach in xz, then check the height
  const ox = o.x - p.x, oz = o.z - p.z;
  const a = d.x * d.x + d.z * d.z;
  const b = 2 * (ox * d.x + oz * d.z);
  const c = ox * ox + oz * oz - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0 || a < 1e-9) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t < 0) return -1;
  const y = o.y + d.y * t;
  if (y < p.y || y > p.y + h) return -1;
  return t;
}

/** ray vs a car's box */
export function rayCar(o: THREE.Vector3, d: THREE.Vector3, v: Vehicle) {
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  // to car local (x right/left, z forward)
  const lx = (o.x - v.pos.x) * c - (o.z - v.pos.z) * s;
  const lz = (o.x - v.pos.x) * s + (o.z - v.pos.z) * c;
  const ly = o.y - v.pos.y;
  const dx = d.x * c - d.z * s, dz = d.x * s + d.z * c, dy = d.y;
  let tmin = 0, tmax = 200;
  for (const [oo, dd, lo, hi] of [[lx, dx, -v.halfW, v.halfW], [ly, dy, 0.2, v.meta.H], [lz, dz, -v.halfL, v.halfL]] as const) {
    if (Math.abs(dd) < 1e-9) {
      if (oo < lo || oo > hi) return -1;
      continue;
    }
    let t1 = (lo - oo) / dd, t2 = (hi - oo) / dd;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  return tmin;
}

/** ray vs a limp body's points (entities/ragdoll.ts): the distance to the nearest one within r, or -1 */
export function rayBody(o: THREE.Vector3, d: THREE.Vector3, pts: THREE.Vector3[], r: number) {
  let best = -1;
  for (const p of pts) {
    const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z;
    const t = x * d.x + y * d.y + z * d.z;
    if (t <= 0 || (best > 0 && t >= best)) continue;
    const cx = x - d.x * t, cy = y - d.y * t, cz = z - d.z * t;
    if (cx * cx + cy * cy + cz * cz < r * r) best = t;
  }
  return best;
}
