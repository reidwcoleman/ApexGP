import { clamp } from '../hardcount/m.ts';
/**
 * What a face is doing. Feelings come from the game (how hard he is working, what just happened) and this turns them into muscles: lids, jaw, brow
 * and lips, each on its own quick spring, with the blinks, glances and breathing nobody notices until they are missing.
 */
export interface Feel { /** 0 to 1: straining right now */ effort: number; /** out of breath */ tired: number; /** -1 gutted to 1 delighted */ joy: number; /** shouting */ shout: number; /** watching something closely */ focus: number }
export const calm = (): Feel => ({ effort: 0, tired: 0, joy: 0, shout: 0, focus: 0.3 });
export class Face {
  /** blink, jaw, smile, frown, brows up, grit, then the eyes: side and up */
  w = new Float32Array(8); private v = new Float32Array(8); private t: number; private bt: number; private b = 0; private gx = 0; private gy = 0; private gt = 0; private n: number;
  constructor(seed: number) { this.n = Math.floor(seed * 1e6) + 1; this.t = seed * 40; this.bt = 1 + seed * 3; }
  private r() { this.n = (Math.imul(this.n, 48271) >>> 0) % 2147483647 || 1; return this.n / 2147483647; }
  /** `ex` and `ey`: where the thing he watches lies from the front of his head, radians */
  tick(dt: number, f: Feel, ex: number, ey: number) {
    if (dt <= 0) return this.w; this.t += dt; this.bt -= dt; if (this.bt <= 0) { this.b = 0.17; this.bt = (this.r() < 0.18 ? 0.25 : 1.6 + this.r() * 3.8) * (1 - 0.3 * f.focus); } this.b = Math.max(0, this.b - dt);
    this.gt -= dt; if (this.gt <= 0) { this.gt = 0.35 + this.r() * 1.3; const k = f.focus > 0.6 ? 0.025 : 0.07; this.gx = (this.r() - 0.5) * k * 2; this.gy = (this.r() - 0.5) * k; }
    const up = Math.max(0, f.joy), dn = Math.max(0, -f.joy), br = 0.5 + 0.5 * Math.sin(this.t * (2.2 + 4.2 * f.tired)), sx = clamp(ex, -0.5, 0.5) * 0.85 + this.gx, sy = clamp(ey, -0.38, 0.24) * 0.85 + this.gy;
    const shut = this.b > 0 ? Math.sin(Math.PI * Math.min(1, this.b / 0.17)) * 1.25 : 0, T = [0.17 + 0.16 * f.focus + 0.30 * f.effort + 0.2 * up + 0.1 * dn - 0.5 * clamp(sy, -0.4, 0.2), clamp(0.03 + f.tired * (0.10 + 0.30 * br) + f.shout * 0.95 + 0.12 * f.effort, 0, 1), up * 0.95 - dn * 0.25, 0.10 + 0.35 * f.focus + 0.75 * f.effort + 0.5 * dn + 0.35 * f.shout * (1 - up), clamp(0.55 * up * (1 - f.shout) + 0.35 * dn + 0.5 * Math.max(0, sy) - f.effort, 0, 1), clamp(0.85 * f.effort * (1 - f.shout) + 0.35 * up * (1 - f.shout), 0, 1), sx, sy];
    // the eyes' springs are stiff: in long steps (below 41 frames a second) they ran away and left empty sockets, so the step is cut up
    const n = Math.ceil(Math.min(dt, 0.1) / 0.009), h = Math.min(dt, 0.1) / n; for (let j = 0; j < n; j++) for (let i = 0; i < 8; i++) { const k = i > 5 ? 55 : 20, a = (T[i] - this.w[i]) * k * k * 0.6 - this.v[i] * k * 1.5; this.v[i] += a * h; this.w[i] += this.v[i] * h; }
    const o = this.out; o.set(this.w); o[0] = clamp(Math.max(this.w[0], shut), 0, 1.02); return o;
  }
  out = new Float32Array(8);
}
/** where a place lies from the front of a head: side and up, radians. `P`, `G`: bones, 5 is the head */
export function glance(P: ArrayLike<number>, G: ArrayLike<number>, look: ArrayLike<number> | null, o: number[]) {
  if (!look) { o[0] = o[1] = 0; return o; } const x = look[0] - P[15], y = look[1] - P[16] - 0.12, z = look[2] - P[17], a = -G[20], b = -G[21], c = -G[22], w = G[23], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x), lx = x + w * tx + b * tz - c * ty, ly = y + w * ty + c * tx - a * tz, lz = z + w * tz + a * ty - b * tx; if (lz < 0.05) { o[0] = o[1] = 0; return o; } o[0] = Math.atan2(lx, lz); o[1] = Math.atan2(ly, Math.hypot(lx, lz)); return o;
}
