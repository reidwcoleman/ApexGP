import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { houseMaterial, type Pics } from './mats';
import { FL } from './layout';
/** The quilt on his bed: the shapes simulated in tools/biscayne/people/bed.mjs, blended by the time of the clip in which he gets up. A thick cloth: a puffed top, a flat underside and the edge between them */
const STITCH = .16, WIDE = 1.50, LONG = 1.45;
export class Quilt {
  mesh: THREE.Mesh; times: number[]; private nx: number; private nz: number; private n: number; private shapes: Float32Array[] = []; private P: Float32Array; private N: Float32Array; private prev: Float32Array; private mid: Float32Array; private mn: Float32Array; private puff: Float32Array; private rim: number[] = []; private at = -1; private moved = false;
  constructor(bx: { a: any; meta: any }, pics: Pics, sheet: THREE.BufferGeometry) {
    const { nx, nz, times } = bx.meta, n = nx * nz, src = bx.a.p as Int16Array; this.nx = nx; this.nz = nz; this.n = n; this.times = times;
    for (let s = 0; s < times.length; s++) { const a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = src[s * n * 3 + i] / 1000 + (i % 3 === 1 ? FL : 0); this.shapes.push(a); }
    for (let i = 0; i < nx; i++) this.rim.push(i); for (let j = 1; j < nz; j++) this.rim.push(j * nx + nx - 1); for (let i = nx - 2; i >= 0; i--) this.rim.push((nz - 1) * nx + i); for (let j = nz - 2; j > 0; j--) this.rim.push(j * nx);
    const nv = n * 2 + this.rim.length * 2; this.P = new Float32Array(nv * 3); this.N = new Float32Array(nv * 3); this.prev = new Float32Array(nv * 3); this.mid = new Float32Array(n * 3); this.mn = new Float32Array(n * 3); this.puff = new Float32Array(n);
    const T = new Float32Array(nv * 2), C = new Uint8Array(nv * 4), M = new Uint8Array(nv * 4), L = new Uint8Array(nv * 4), K = new Uint8Array(nv * 4), col = new THREE.Color('#5f7f8d'), under = new THREE.Color('#66757c');
    /* its light is what falls on the sheet where it first lies (the sheet was baked bare) */ const SP = sheet.getAttribute('position').array, SM = sheet.getAttribute('aM').array, SL = sheet.getAttribute('aL').array, SK = sheet.getAttribute('aK').array, on: number[] = [];
    for (let i = 0, m = SP.length / 3; i < m; i++) if (SM[i * 4 + 3] === 0 && Math.abs(SP[i * 3] + 2.38) < .8 && SP[i * 3 + 1] - FL > .497 && SP[i * 3 + 1] - FL < .575 && SP[i * 3 + 2] > 2.1 && SP[i * 3 + 2] < 3.75) on.push(i);
    /* (the mean of what lies within a hand and a half, weighted by closeness: a single nearest point jumped from a lit one to one in a crease and the cloth came out in blotches) */
    const light = (x: number, z: number, out: Uint8Array, k: number, A: ArrayLike<number>) => { let w = 0; const s = [0, 0, 0, 0]; for (let n = 0; n < on.length; n += 2) { const i = on[n], d = (SP[i * 3] - x) ** 2 + (SP[i * 3 + 2] - z) ** 2; if (d > .09) continue; const q = Math.exp(-d / .012); w += q; for (let c = 0; c < 4; c++) s[c] += q * A[i * 4 + c] * A[i * 4 + c]; } for (let c = 0; c < 4; c++) out[k + c] = w ? Math.round(Math.sqrt(s[c] / w)) : 90; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const v = j * nx + i, X = (i / (nx - 1)) * WIDE, Z = (j / (nz - 1)) * LONG; this.puff[v] = Math.sqrt(Math.abs(Math.sin(Math.PI * (X + Z) / STITCH) * Math.sin(Math.PI * (X - Z) / STITCH)));
      const px = Math.min(this.shapes[0][v * 3], -1.85), pz = this.shapes[0][v * 3 + 2]; light(px, pz, L, v * 4, SL); light(px, pz, K, v * 4, SK); L.copyWithin((v + n) * 4, v * 4, v * 4 + 4); K.copyWithin((v + n) * 4, v * 4, v * 4 + 4);
      for (const [o, c, sort] of [[v, col, 14], [v + n, under, 0]] as const) { T[o * 2] = X / .45; T[o * 2 + 1] = Z / .45; C.set([Math.round(Math.sqrt(c.r / 4) * 255), Math.round(Math.sqrt(c.g / 4) * 255), Math.round(Math.sqrt(c.b / 4) * 255), 8], o * 4); M.set([127, 0, 0, sort], o * 4); }
    }
    this.rim.forEach((v, k) => { for (let e = 0; e < 2; e++) { const o = n * 2 + k * 2 + e, from = v + e * n; T[o * 2] = T[from * 2] + e * .03; T[o * 2 + 1] = T[from * 2 + 1]; C.set(C.subarray(v * 4, v * 4 + 4), o * 4); M.set([127, 0, 0, 14], o * 4); L.set(L.subarray(v * 4, v * 4 + 4), o * 4); K.set(K.subarray(v * 4, v * 4 + 4), o * 4); } });
    const I: number[] = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; I.push(a, c, b, b, c, d, a + n, b + n, c + n, b + n, d + n, c + n); }
    for (let k = 0; k < this.rim.length; k++) { const a = n * 2 + k * 2, b = n * 2 + ((k + 1) % this.rim.length) * 2; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3)); g.setAttribute('aPrev', new THREE.BufferAttribute(this.prev, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); for (const [k, a] of [['aC', C], ['aM', M], ['aL', L], ['aK', K]] as const) g.setAttribute(k, new THREE.BufferAttribute(a, 4, true)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-2.38, FL + .7, 3.0), 1.6); g.userData.gone = true;
    const m = houseMaterial(pics, true); /* where each corner was in the last picture, or a moving cloth smears */ { const { Fn, attribute, positionGeometry, positionPrevious } = TSL as any; m.positionNode = Fn((_: any, b: any) => { if (b.needsPreviousData()) positionPrevious.assign(attribute('aPrev', 'vec3')); return positionGeometry; })(); } m.name = 'house.quilt';
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'house.quilt'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.pose(times[times.length - 1]);
  }
  /** as it lies at second `t` of getting up: 0 over him, the last = flung aside */
  pose(t: number) {
    if (t === this.at) { if (this.moved) { this.moved = false; this.prev.set(this.P); (this.mesh.geometry.attributes.aPrev as THREE.BufferAttribute).needsUpdate = true; } return; }
    const first = this.at < 0; this.at = t; this.moved = true; const T = this.times; let k = 0; while (k < T.length - 2 && T[k + 1] < t) k++; const f = Math.min(1, Math.max(0, (t - T[k]) / (T[k + 1] - T[k]))), A = this.shapes[k], B = this.shapes[k + 1], { nx, nz, n, mid, mn, P, N } = this;
    this.prev.set(P); for (let i = 0; i < n * 3; i++) mid[i] = A[i] + (B[i] - A[i]) * f;
    const normals = (p: Float32Array, out: Float32Array) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = (j * nx + Math.max(0, i - 1)) * 3, b = (j * nx + Math.min(nx - 1, i + 1)) * 3, c = (Math.max(0, j - 1) * nx + i) * 3, d = (Math.min(nz - 1, j + 1) * nx + i) * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2]; let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; const o = (j * nx + i) * 3; out[o] = x; out[o + 1] = y; out[o + 2] = z; } };
    normals(mid, mn);
    for (let v = 0; v < n; v++) { const o = v * 3, u = o + n * 3, h = .006 + .016 * this.puff[v]; for (let c = 0; c < 3; c++) { P[o + c] = mid[o + c] + mn[o + c] * h; P[u + c] = mid[o + c] - mn[o + c] * .004; } }
    normals(P, N); for (let i = 0; i < n * 3; i++) N[n * 3 + i] = -mn[i];
    this.rim.forEach((v, k) => { for (let e = 0; e < 2; e++) { const o = (n * 2 + k * 2 + e) * 3, from = (v + e * n) * 3; const i = v % nx, j = (v / nx) | 0, ox = i === 0 ? -1 : i === nx - 1 ? 1 : 0, oz = j === 0 ? -1 : j === nz - 1 ? 1 : 0; for (let c = 0; c < 3; c++) P[o + c] = this.P[from + c]; N[o] = ox; N[o + 1] = .15; N[o + 2] = oz; } });
    if (first) this.prev.set(P); for (const a of ['position', 'normal', 'aPrev']) (this.mesh.geometry.attributes[a] as THREE.BufferAttribute).needsUpdate = true;
  }
}
