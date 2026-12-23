/** Small maths on flat arrays: quaternions are x y z w, everything is written into `o` at `i`. */
export type A = Float32Array | Float64Array | number[];
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a: number) => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export const YD = 0.9144;
/** a seeded random stream, so a play can be run again */
export class Rng {
  s: number;
  constructor(seed = 1) { this.s = seed >>> 0 || 1; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  r(a: number, b: number) { return a + (b - a) * this.next(); }
  /** bell curve, sd 1 */
  g() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.2831853 * this.next()); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]; }
  chance(p: number) { return this.next() < p; }
}
export function qmul(o: A, i: number, a: A, ai: number, b: A, bi: number) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** inverse(a) * b */
export function qimul(o: A, i: number, a: A, ai: number, b: A, bi: number) {
  const ax = -a[ai], ay = -a[ai + 1], az = -a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function qrot(o: A, i: number, q: A, qi: number, x: number, y: number, z: number) {
  const a = q[qi], b = q[qi + 1], c = q[qi + 2], w = q[qi + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[i] = x + w * tx + b * tz - c * ty; o[i + 1] = y + w * ty + c * tx - a * tz; o[i + 2] = z + w * tz + a * ty - b * tx;
}
export function qnorm(q: A, i: number) { const l = 1 / (Math.hypot(q[i], q[i + 1], q[i + 2], q[i + 3]) || 1); q[i] *= l; q[i + 1] *= l; q[i + 2] *= l; q[i + 3] *= l; }
/** nearest-path blend (nlerp) */
export function qmix(o: A, i: number, a: A, ai: number, b: A, bi: number, t: number) {
  const d = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3], s = d < 0 ? -t : t, u = 1 - t;
  for (let k = 0; k < 4; k++) o[i + k] = a[ai + k] * u + b[bi + k] * s; qnorm(o, i);
}
/** rotation vector (axis times angle) of q */
export function qlog(o: A, i: number, q: A, qi: number) {
  let x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3]; if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z), k = s < 1e-6 ? 2 : (2 * Math.atan2(s, w)) / s; o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k;
}
export function qexp(o: A, i: number, x: number, y: number, z: number) {
  const a = Math.hypot(x, y, z), s = a < 1e-6 ? 0.5 : Math.sin(a / 2) / a; o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = a < 1e-6 ? 1 : Math.cos(a / 2);
}
export function qaxis(o: A, i: number, x: number, y: number, z: number, a: number) { const s = Math.sin(a / 2); o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = Math.cos(a / 2); }
/** the turn that takes direction a onto direction b */
export function qfrom(o: A, i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const la = Math.hypot(ax, ay, az) || 1, lb = Math.hypot(bx, by, bz) || 1; ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb;
  const w = 1 + ax * bx + ay * by + az * bz; if (w < 1e-5) { o[i] = 0; o[i + 1] = 1; o[i + 2] = 0; o[i + 3] = 0; return; }
  o[i] = ay * bz - az * by; o[i + 1] = az * bx - ax * bz; o[i + 2] = ax * by - ay * bx; o[i + 3] = w; qnorm(o, i);
}
