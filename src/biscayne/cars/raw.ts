import type { MeshInfo } from './load';
/** Unpacks car files (tools/biscayne/blender/cars/kit.py `planes()`). No three.js in here: a worker does the same while somebody drives (raw.worker.ts) */
export interface Raw { P: Int16Array; N: Int16Array; u: Uint16Array; c: Uint8Array; D: Uint8Array; i: Uint16Array | Uint32Array; /** farthest corner, m */ R: number }
function unplane(b: Uint8Array, n: number, comps: number, bytes: number): Uint8Array | Uint16Array | Uint32Array {
  const o = bytes === 1 ? new Uint8Array(n * comps) : bytes === 2 ? new Uint16Array(n * comps) : new Uint32Array(n * comps);
  for (let c = 0; c < comps; c++) { let last = 0; const at = c * n * bytes; for (let k = 0; k < n; k++) { let z = 0; for (let y = 0; y < bytes; y++) z |= b[at + y * n + k] << (8 * y); z >>>= 0; last += (z >>> 1) ^ -(z & 1); o[k * comps + c] = last; } }
  return o;
}
/** the arrays of one mesh as the chip wants them */ export function raw(a: Record<string, any>, k: string, info: MeshInfo): Raw {
  const n = info.v, p = new Int16Array(unplane(a[k + '.p'], n, 3, 2).buffer), oc = new Int16Array(unplane(a[k + '.n'], n, 2, 2).buffer), u = unplane(a[k + '.u'], n, 2, 2) as Uint16Array, c = unplane(a[k + '.c'], n, 4, 1) as Uint8Array, m = unplane(a[k + '.m'], n, 3, 1) as Uint8Array, i = unplane(a[k + '.i'], info.i, 1, 4) as Uint32Array;
  const P = new Int16Array(n * 4), N = new Int16Array(n * 4), D = new Uint8Array(n * 4); let R = 0;
  for (let v = 0; v < n; v++) {
    const x0 = p[v * 3], y0 = p[v * 3 + 1], z0 = p[v * 3 + 2]; P[v * 4] = x0; P[v * 4 + 1] = y0; P[v * 4 + 2] = z0; P[v * 4 + 3] = 32767; R = Math.max(R, x0 * x0 + y0 * y0 + z0 * z0);
    let x = oc[v * 2] / 32767, y = oc[v * 2 + 1] / 32767; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); }
    const l = 32767 / Math.hypot(x, y, z); N[v * 4] = x * l; N[v * 4 + 1] = y * l; N[v * 4 + 2] = z * l;
    D[v * 4] = m[v * 3]; D[v * 4 + 1] = m[v * 3 + 1]; D[v * 4 + 2] = m[v * 3 + 2];
  }
  return { P, N, u, c, D, i: n < 65536 ? new Uint16Array(i) : i, R: Math.sqrt(R) / 32767 * info.scale };
}
