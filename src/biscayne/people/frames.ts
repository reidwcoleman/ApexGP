import type { Bx } from '../bx';
/** Clips -> one table with a pose for every thirtieth of a second (no three.js here: a worker does it) */
export const NB = 55, ROOTSCALE = 16000;
export function makeFrames(files: Bx[]) {
  let total = 0; for (const c of files) for (const s of ['f', 'm']) for (const k of Object.values<any>(c.meta.sexes[s])) total += k.n; const frames = new Int16Array(total * (NB + 1) * 4), clips: any = {}, a = [0, 0, 0, 0], b = [0, 0, 0, 0]; let at = 0; const take = (K: any, o: number, q: number[]) => { const l = Math.hypot(K[o], K[o + 1], K[o + 2], K[o + 3]) || 1; for (let e = 0; e < 4; e++) q[e] = K[o + e] / l; };
  for (const s of ['f', 'm']) { clips[s] = {}; for (const c of files) { const F = c.a[s + '_f'], K = c.a[s + '_q'], R = c.a[s + '_r']; let k = 0; for (const [name, m] of Object.entries<any>(c.meta.sexes[s])) { clips[s][name] = { n: m.n, loop: m.loop, speed: m.ground ?? m.speed, phase: m.phase, low: m.low, at, seconds: (m.n - 1) / 30 };
    for (let bn = 0; bn < NB; bn++) { const n = m.k[bn]; let j = 0, was = -1, dot = 0, th = 0, sn = 1; for (let f = 0; f < m.n; f++) { while (j < n - 2 && F[k + j + 1] <= f) j++; const o = (at + f) * (NB + 1) * 4 + bn * 4; if (n === 1) { for (let e = 0; e < 4; e++) frames[o + e] = K[k * 4 + e]; continue; }
      if (j !== was) { was = j; take(K, (k + j) * 4, a); take(K, (k + j + 1) * 4, b); dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; if (dot < 0) { dot = -dot; for (let e = 0; e < 4; e++) b[e] = -b[e]; } th = Math.acos(Math.min(1, dot)); sn = Math.sin(th); } const f0 = F[k + j], t = Math.min(1, (f - f0) / (F[k + j + 1] - f0)); let x = 1 - t, y = t, l = 1; if (dot < .9995) { x = Math.sin(x * th) / sn; y = Math.sin(t * th) / sn; } else l = Math.hypot(a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y, a[3] * x + b[3] * y); for (let e = 0; e < 4; e++) frames[o + e] = (a[e] * x + b[e] * y) / l * 32767; } k += n; }
    for (let f = 0; f < m.n; f++) { const o = (at + f) * (NB + 1) * 4 + NB * 4; for (let e = 0; e < 3; e++) frames[o + e] = R[(m.r + f) * 3 + e] * ROOTSCALE; } at += m.n; } } }
  return { clips, frames, tools: files[1]?.meta.tools };
}
