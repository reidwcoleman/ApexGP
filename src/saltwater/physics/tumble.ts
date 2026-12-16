import * as THREE from 'three';

/**
 * A car off its wheels: one rigid box in the air and on the ground. Each corner that goes into the ground gets the
 * impulse that stops it (by the mass it really feels there, so it can only lose energy) and friction that drags on
 * it, so it lands on a corner, rolls, scrapes and settles. Tested in tools/saltwater/carsim.test.mjs.
 */
export interface Tumble {
  com: THREE.Vector3;
  v: THREE.Vector3;
  w: THREE.Vector3;
  q: THREE.Quaternion;
  /** seconds it has been at rest, and seconds left of being set back on its wheels */
  rest: number;
  right: number;
}

export interface Shell {
  /** half width, half length, and how far the sills and the roof are from the centre of mass */
  w: number;
  l: number;
  down: number;
  up: number;
  /** how much narrower the top is than the bottom, across and along (a car's roof: 0.72, 0.55; a box: 1, 1) */
  topW?: number;
  topL?: number;
}

export const GRAV = 11.5;
const r = new THREE.Vector3(), vp = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(), im = new THREE.Vector3(), q0 = new THREE.Quaternion(), qi = new THREE.Quaternion();

/** inverse inertia (per unit mass) applied to a world vector */
function invI(out: THREE.Vector3, a: THREE.Vector3, q: THREE.Quaternion, i: THREE.Vector3) {
  out.copy(a).applyQuaternion(qi.copy(q).invert());
  out.set(out.x * i.x, out.y * i.y, out.z * i.z).applyQuaternion(q);
  return out;
}
/** the mass (of 1) a push along d at r feels */
function feel(d: THREE.Vector3, q: THREE.Quaternion, i: THREE.Vector3) {
  c.crossVectors(r, d);
  const cx = c.x, cy = c.y, cz = c.z;
  invI(c, c, q, i);
  return 1 / (1 + cx * c.x + cy * c.y + cz * c.z);
}

/** one small step; `hit` is told about every hard contact (world point, speed, whether it was the roof) */
export function tumbleStep(T: Tumble, s: Shell, h: number, ground: (x: number, z: number) => number, hit?: (x: number, y: number, z: number, speed: number, roof: boolean) => void) {
  const H = s.down + s.up;
  const inertia = im.set(12 / ((2 * s.l) ** 2 + H * H), 12 / ((2 * s.l) ** 2 + (2 * s.w) ** 2), 12 / ((2 * s.w) ** 2 + H * H));
  T.v.y -= GRAV * h;
  T.com.addScaledVector(T.v, h);
  q0.set(T.w.x * h * 0.5, T.w.y * h * 0.5, T.w.z * h * 0.5, 0).multiply(T.q);
  T.q.set(T.q.x + q0.x, T.q.y + q0.y, T.q.z + q0.z, T.q.w + q0.w).normalize();
  let deep = 0;
  for (let k = 0; k < 8; k++) {
    const roof = (k & 4) !== 0;
    // (the roof is narrower than the body)
    r.set((k & 1 ? s.w : -s.w) * (roof ? (s.topW ?? 0.72) : 1), roof ? s.up : -s.down, (k & 2 ? s.l : -s.l) * (roof ? (s.topL ?? 0.55) : 1)).applyQuaternion(T.q);
    const gy = ground(T.com.x + r.x, T.com.z + r.z);
    if (gy < -2) continue;
    const pen = gy - (T.com.y + r.y);
    if (pen <= 0) continue;
    deep = Math.max(deep, pen);
    vp.crossVectors(T.w, r).add(T.v);
    if (vp.y >= 0) continue;
    const into = -vp.y;
    n.set(0, 1, 0);
    const jn = into * (into > 2.5 ? 1.22 : 1) * feel(n, T.q, inertia);
    t.set(vp.x, 0, vp.z);
    const vt = t.length();
    let jt = 0;
    if (vt > 1e-4) {
      t.multiplyScalar(-1 / vt);
      jt = Math.min(0.55 * jn, vt * feel(t, T.q, inertia));
    } else t.set(0, 0, 0);
    if (into > 4) hit?.(T.com.x + r.x, gy, T.com.z + r.z, into, roof);
    // impulse: normal + friction
    n.set(t.x * jt, jn, t.z * jt);
    T.v.add(n);
    c.crossVectors(r, n);
    T.w.add(invI(c, c, T.q, inertia));
  }
  if (deep > 0) {
    T.com.y += Math.max(0, deep - 0.01) * 0.35;
    // crumpling metal soaks it up
    T.w.multiplyScalar(1 - Math.min(1, h * 1.8));
    T.v.x *= 1 - h * 0.6;
    T.v.z *= 1 - h * 0.6;
  }
  const s2 = T.v.lengthSq() + T.w.lengthSq() * 1.2;
  T.rest = s2 < 0.35 && deep > 0 ? T.rest + h : Math.max(0, T.rest - h * 0.5);
}

/** kinetic + height energy per unit mass (for the tests) */
export function energy(T: Tumble, s: Shell) {
  const H = s.down + s.up;
  const l = T.w.clone().applyQuaternion(T.q.clone().invert());
  const I = [((2 * s.l) ** 2 + H * H) / 12, ((2 * s.l) ** 2 + (2 * s.w) ** 2) / 12, ((2 * s.w) ** 2 + H * H) / 12];
  return 0.5 * T.v.lengthSq() + 0.5 * (l.x * l.x * I[0] + l.y * l.y * I[1] + l.z * l.z * I[2]) + GRAV * T.com.y;
}
