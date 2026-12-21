// Kitefall's cast, sculpted: each character is a set of signed-distance shapes round the Rocketbox skeleton
// (MIT; stretched to heroic proportions so the library's mocap still drives it), meshed with surface nets,
// shaded with baked occlusion, skinned by distance to the bones and simplified to three levels of detail.
// node tools/kitefall/cast.mjs [names…]  ->  public/kitefall/cast/<name>.bin + cast.json
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const ROOT = new URL('../../', import.meta.url).pathname, OUT = ROOT + 'public/kitefall/cast/';
fs.mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ the skeleton, restretched
const b = fs.readFileSync(ROOT + 'public/models/rocketbox/Male_Adult_01.glb'), jl = b.readUInt32LE(12), gj = JSON.parse(b.subarray(20, 20 + jl));
const NODES = gj.skins[0].joints.map((i) => gj.nodes[i]), NAMES = NODES.map((n) => n.name), PAR = gj.skins[0].joints.map((i) => gj.skins[0].joints.findIndex((q) => (gj.nodes[q].children ?? []).includes(i)));
function skeleton(o) {
  const S = (n) => {
    if (/Thigh$/.test(n)) return [o.hip, 1, 1];
    if (/Calf|Foot/.test(n)) return o.leg;
    if (/Toe/.test(n)) return 1.12;
    if (/Spine|Neck/.test(n)) return o.torso;
    if (/Head/.test(n)) return 1.1;
    if (/Clavicle/.test(n)) return 1;
    if (/UpperArm/.test(n)) return o.shoulder;
    if (/Forearm|Hand/.test(n)) return o.arm;
    if (/Finger/.test(n)) return 1.16;
    return 1;
  };
  const local = NODES.map((n) => ({ p: new THREE.Vector3(...(n.translation ?? [0, 0, 0])), q: new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])) }));
  local.forEach((l, i) => { const s = S(NAMES[i]); if (Array.isArray(s)) l.p.multiplyScalar(s[0]); else l.p.multiplyScalar(s); });
  const build = () => { const W = []; local.forEach((l, i) => { const m = new THREE.Matrix4().compose(l.p, l.q, new THREE.Vector3(1, 1, 1)); W.push(PAR[i] >= 0 ? W[PAR[i]].clone().multiply(m) : m); }); return W; };
  let W = build();
  const P = (n) => new THREE.Vector3().setFromMatrixPosition(W[NAMES.indexOf('Bip01_' + n)]);
  local[0].p.y += 0.012 - P('L_Toe0').y + 0.012;
  W = build();
  const J = {};
  NAMES.forEach((n, i) => (J[n.replace('Bip01_', '')] = new THREE.Vector3().setFromMatrixPosition(W[i]).toArray()));
  return { local, W, J };
}

// ------------------------------------------------------------------ distance shapes
const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z), cl = (v, a = 0, c = 1) => (v < a ? a : v > c ? c : v), mix = (a, c, t) => a + (c - a) * t;
const ss = (a, c, v) => { const t = cl((v - a) / (c - a)); return t * t * (3 - 2 * t); };
const smin = (a, c, k) => { const h = Math.max(k - Math.abs(a - c), 0) / k; return Math.min(a, c) - h * h * k * 0.25; };
const smax = (a, c, k) => -smin(-a, -c, k);
const ell = (c, r) => (p) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = len(x / r[0], y / r[1], z / r[2]), k1 = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1; };
const cone = (a, c, r1, r2) => { const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return (p) => { const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2], t = cl((x * d[0] + y * d[1] + z * d[2]) / L); return len(x - d[0] * t, y - d[1] * t, z - d[2] * t) - mix(r1, r2, t); }; };
const rbox = (c, h, r, e = [0, 0, 0]) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).invert(), v = new THREE.Vector3(); return (p) => { v.set(p[0] - c[0], p[1] - c[1], p[2] - c[2]).applyQuaternion(q); const x = Math.abs(v.x) - h[0] + r, y = Math.abs(v.y) - h[1] + r, z = Math.abs(v.z) - h[2] + r; return len(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r; }; };
const torus = (c, R, r, sy = 1, tilt = 0, sx = 1) => { const C = Math.cos(tilt), S = Math.sin(tilt); return (p) => { const x = (p[0] - c[0]) / sx, y0 = p[1] - c[1], z0 = p[2] - c[2], y = (y0 * C + z0 * S) / sy, z = z0 * C - y0 * S; return (Math.hypot(Math.hypot(x, z) - R, y) - r) * Math.min(1, sy); }; };
const U = (k, ...f) => (p) => { let d = f[0](p); for (let i = 1; i < f.length; i++) d = smin(d, f[i](p), k); return d; };
const mir = (f) => (p) => f([Math.abs(p[0]), p[1], p[2]]);
const mir2 = (cx, f) => (p) => f([cx + Math.abs(p[0] - cx), p[1], p[2]]);
const sub = (a, c, k = 0.008) => (p) => smax(a(p), -c(p), k);
const and = (a, c, k = 0.006) => (p) => smax(a(p), c(p), k);
const puff = (f, o) => (p) => f(p) - o;
const at = (a, c, t) => a.map((v, i) => mix(v, c[i], t));
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)), h = (a, c, d) => hash(i + a + (j + c) * 57 + (k + d) * 113); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), f[0]), mix(h(0, 1, 0), h(1, 1, 0), f[0]), f[1]), mix(mix(h(0, 0, 1), h(1, 0, 1), f[0]), mix(h(0, 1, 1), h(1, 1, 1), f[0]), f[1]), f[2]); };
const rgb = (h) => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const mc = (a, c, t) => a.map((v, i) => mix(v, c[i], cl(t)));

// ------------------------------------------------------------------ surface nets, refined only near the surface
function mesh(f, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 3), o = lo.map((v) => v - h), N = n[0] * n[1] * n[2], D = new Float32Array(N).fill(9);
  const B = 4, I = (x, y, z) => x + n[0] * (y + n[1] * z);
  for (let z = 0; z < n[2]; z += B) for (let y = 0; y < n[1]; y += B) for (let x = 0; x < n[0]; x += B) {
    const c = f([o[0] + (x + 1.5) * h, o[1] + (y + 1.5) * h, o[2] + (z + 1.5) * h]);
    if (Math.abs(c) > h * B * 1.9) { if (c < 0) for (let k = z; k < Math.min(n[2], z + B); k++) for (let j = y; j < Math.min(n[1], y + B); j++) for (let i = x; i < Math.min(n[0], x + B); i++) D[I(i, j, k)] = c; continue; }
    for (let k = z; k < Math.min(n[2], z + B); k++) for (let j = y; j < Math.min(n[1], y + B); j++) for (let i = x; i < Math.min(n[0], x + B); i++) D[I(i, j, k)] = f([o[0] + i * h, o[1] + j * h, o[2] + k * h]);
  }
  const V = new Int32Array(N).fill(-1), pos = [], idx = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    let m = 0; const q = [];
    for (let k = 0; k < 8; k++) { const d = D[I(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))]; q.push(d); if (d < 0) m |= 1 << k; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (const [a, e] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) if (q[a] < 0 !== q[e] < 0) { const t = q[a] / (q[a] - q[e]); sx += mix(a & 1, e & 1, t); sy += mix((a >> 1) & 1, (e >> 1) & 1, t); sz += mix(a >> 2, e >> 2, t); c++; }
    V[I(x, y, z)] = pos.length / 3; pos.push(o[0] + (x + sx / c) * h, o[1] + (y + sy / c) * h, o[2] + (z + sz / c) * h);
  }
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const s = D[I(x, y, z)] < 0;
    for (let a = 0; a < 3; a++) {
      const e = [[1, 0, 0], [0, 1, 0], [0, 0, 1]][a];
      if (s === D[I(x + e[0], y + e[1], z + e[2])] < 0) continue;
      const u = [[0, 1, 0], [0, 0, 1], [1, 0, 0]][a], w = [[0, 0, 1], [1, 0, 0], [0, 1, 0]][a];
      const A = V[I(x, y, z)], C = V[I(x - u[0], y - u[1], z - u[2])], E = V[I(x - u[0] - w[0], y - u[1] - w[1], z - u[2] - w[2])], F = V[I(x - w[0], y - w[1], z - w[2])];
      if (A < 0 || C < 0 || E < 0 || F < 0) continue;
      s ? idx.push(A, C, E, A, E, F) : idx.push(A, E, C, A, F, E);
    }
  }
  // settle the vertices onto the surface, and take normals from the field itself
  const nor = [], g = (p) => { const e = h * 0.45; const d = [f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])], l = len(...d) || 1; return d.map((v) => v / l); };
  for (let i = 0; i < pos.length; i += 3) { const p = pos.slice(i, i + 3); for (let k = 0; k < 2; k++) { const q = g(p), d = cl(f(p), -h, h); for (let a = 0; a < 3; a++) p[a] -= q[a] * d * 0.8; } const q = g(p); for (let a = 0; a < 3; a++) (pos[i + a] = p[a]), nor.push(q[a]); }
  return { pos, nor, idx };
}

// ------------------------------------------------------------------ people
const CAST = JSON.parse(fs.readFileSync(new URL('./cast.json', import.meta.url)), (_, v) => (typeof v === 'string' && /^0x/.test(v) ? parseInt(v) : v));
function sculpt(id, o) {
  const F = !!o.f, SK = skeleton({ leg: 1.1, torso: F ? 0.93 : 0.97, hip: F ? 1.02 : 1.08, shoulder: F ? 0.9 : o.stout ? 1.14 : 1.08, arm: F ? 0.96 : 1.02, ...o.bones }), J = SK.J;
  const parts = [], skin = rgb(o.skin ?? 0xd9976f), st = o.stout ? 1.22 : 1;
  const add = (name, f, box, col, opt = {}) => parts.push({ name, f, box, col: typeof col === 'number' ? () => rgb(col) : col, h: opt.h ?? 0.0105, mat: opt.mat ?? 0, bones: opt.bones, keep: opt.keep ?? 1 });
  const pel = J.Pelvis, chestY = J.Spine2[1], neckY = J.Neck[1], waistY = J.Spine[1];
  // ---- the body under the clothes
  const w = F ? 0.88 : 1;
  const torso = U(0.07, ell([0, chestY - 0.005, -0.004], [0.172 * w * st, 0.15, 0.118 * w * st]), ell([0, (waistY + chestY) / 2 - 0.03, 0.004 * st], [(F ? 0.118 : 0.142) * st, 0.16, 0.1 * st * st]), ell([0, pel[1] + 0.03, 0], [(F ? 0.158 : 0.15) * st, 0.115, 0.118 * st]), mir(cone([0.05, neckY - 0.035, -0.015], at(J.L_Clavicle, J.L_UpperArm, 0.92), 0.052, 0.062 * w)), ...(F ? [mir(ell([0.062, chestY + 0.005, 0.085], [0.062, 0.06, 0.05]))] : [mir(ell([0.08, chestY + 0.03, 0.07], [0.085, 0.07, 0.05]))]));
  const armR = (F ? 0.86 : 1.06) * (o.stout ? 1.12 : 1);
  const upArm = U(0.03, cone(J.L_UpperArm, J.L_Forearm, 0.064 * armR, 0.046 * armR), ell(at(J.L_UpperArm, J.L_Forearm, 0.42), [0.056 * armR, 0.07, 0.056 * armR])), foArm = U(0.03, cone(J.L_Forearm, J.L_Hand, 0.046 * armR, 0.031 * armR), ell(at(J.L_Forearm, J.L_Hand, 0.28), [0.048 * armR, 0.055, 0.048 * armR]));
  const legR = (F ? 0.95 : 1) * (o.stout ? 1.1 : 1), bag = o.baggy ?? 0.012;
  const leg = U(0.05, cone(J.L_Thigh, J.L_Calf, 0.098 * legR + bag * 0.5, 0.062 * legR + bag), cone(J.L_Calf, J.L_Foot, 0.06 * legR + bag, 0.044 * legR + bag * 0.6), ell([J.L_Calf[0] + 0.004, J.L_Calf[1] - 0.1, J.L_Calf[2] - 0.022], [0.056 * legR, 0.11, 0.06 * legR]));
  const hipF = ell([0, pel[1] + 0.02, 0], [(F ? 0.168 : 0.16) * st, 0.125, 0.126 * st]);
  const hand = (g) => { const H = J.L_Hand, K = [1, 2, 3, 4].map((n) => J['L_Finger' + n]); const f = [U(0.022, cone(H, at(H, K[1], 0.35), 0.03 + g, 0.032 + g), ...K.map((k) => cone(at(H, k, 0.45), k, 0.021 + g, 0.0185 + g)))]; for (let n = 0; n < 5; n++) { const a = J['L_Finger' + n], c = J['L_Finger' + n + '1'], d = J['L_Finger' + n + '2'], e = d.map((v, i) => v + (v - c[i]) * 1.05), r = (n === 0 ? 0.0165 : 0.0142) * (F ? 0.9 : 1.05) + g; f.push(U(0.004, cone(a, c, r * 1.08, r), cone(c, d, r, r * 0.94), cone(d, e, r * 0.94, r * 0.78))); } return U(0.011, ...f); };
  const fullTorso = U(0.045, torso, mir(upArm));
  // ---- trousers, boots
  const tr = rgb(o.trousers ?? 0x3c4a5c), fold = (p) => 0.0035 * Math.sin(p[1] * 95 + n3(p[0] * 14, p[1] * 9, p[2] * 14) * 9) * ss(0.13, 0.03, Math.abs(p[1] - J.L_Calf[1])) + 0.004 * Math.sin(p[1] * 80 + p[0] * 30) * ss(0.12, 0.02, Math.abs(p[1] - J.L_Foot[1] - 0.2));
  const trous = (p) => smin(hipF(p), mir(leg)(p), 0.05) - fold(p);
  const bootTop = J.L_Foot[1] + (o.bootH ?? 0.16);
  if (!o.robe) add('trousers', (p) => smax(smax(trous(p), bootTop - 0.02 - p[1], 0.004), p[1] - (waistY + 0.02), 0.004), [[-0.3, 0.1, -0.22], [0.3, waistY + 0.04, 0.22]], o.trouserPaint === 'patch' ? (p) => mc(tr, rgb(o.patch ?? 0x8a5a3c), ss(0.09, 0.08, Math.abs(p[1] - J.L_Calf[1] - 0.02)) * ss(0, 0.02, p[2])) : (p) => mc(tr, tr.map((v) => v * 0.8), ss(0.008, 0.002, Math.abs(Math.abs(p[0]) - J.L_Calf[0] - 0.052 * legR) ) ), { bones: 'leg', mat: o.bodyMat ?? 0 });
  else add('trousers', (p) => smax(trous(p), bootTop - 0.02 - p[1], 0.004), [[-0.3, 0.1, -0.22], [0.3, waistY + 0.04, 0.22]], (p) => tr, { bones: 'leg', mat: o.bodyMat ?? 0 });
  const fo = J.L_Foot, to = J.L_Toe0, bs = o.bootS ?? 1.0;
  const boot = U(0.035, cone([fo[0], fo[1] + 0.0, fo[2] - 0.004], [J.L_Calf[0], bootTop, J.L_Calf[2] - 0.014], 0.054 * bs + 0.006, 0.064 * legR + 0.016), ell([fo[0] + 0.004, 0.052, fo[2] - 0.016], [0.048 * bs, 0.052, 0.06 * bs]), ell([mix(fo[0], to[0], 0.75), 0.052, mix(fo[2], to[2], 0.62)], [0.052 * bs, 0.052, 0.1 * bs]), ell([to[0] + 0.004, 0.044, to[2] + 0.034], [0.05 * bs, 0.042, 0.058 * bs]));
  const bc = rgb(o.boots ?? 0x5a3c2a), bt = rgb(o.bootTrim ?? 0xc9794a), laces = (p) => ss(0.009, 0.005, Math.abs(((p[1] * 30) % 1) - 0.5) / 30) * ss(0.02, 0.016, Math.abs(p[0] < 0 ? p[0] + fo[0] : p[0] - fo[0])) * ss(0.03, 0.05, p[2]) ;
  add('boots', mir((p) => smax(smax(boot(p) - 0.002 * Math.sin(p[1] * 110) * ss(0.12, 0.2, p[1]), p[1] - bootTop, 0.008), -p[1] + 0.002, 0.004)), [[-0.34, -0.01, -0.14], [0.34, bootTop + 0.02, 0.28]], (p) => (p[1] < 0.026 ? rgb(0x2a211d) : p[1] > bootTop - 0.034 ? bt : mc(bc, rgb(0xf0e2c4), laces(p))), { bones: 'foot', mat: 2 });
  add('soles', mir((p) => smax(smax(boot([p[0], Math.max(p[1], 0.045), p[2]]) - 0.007, p[1] - 0.028, 0.005), 0.001 - p[1], 0.003)), [[-0.34, -0.01, -0.16], [0.34, 0.04, 0.3]], o.sole ?? 0xe9dcc0, { bones: 'foot' });
  // ---- shirt and sleeves
  const shc = rgb(o.shirt ?? 0xf1e6d0), sh2 = rgb(o.shirt2 ?? 0x2f4a6b), sl = o.sleeve ?? 0.5;
  const sleeveCut = (p) => { const q = [Math.abs(p[0]), p[1], p[2]], a = sl <= 1 ? at(J.L_UpperArm, J.L_Forearm, sl) : at(J.L_Forearm, J.L_Hand, sl - 1), e = J.L_Hand, s = J.L_UpperArm, d = [e[0] - s[0], e[1] - s[1], e[2] - s[2]], L = len(...d); return ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / L; };
  const sleeveR = o.sleeveR ?? 0.012, arms = mir(U(0.03, upArm, foArm)), crease = (p) => 0.0035 * Math.sin(p[1] * 70 + Math.abs(p[0]) * 60 + n3(p[0] * 12, p[1] * 12, p[2] * 12) * 8) * ss(0.11, 0.03, Math.hypot(Math.abs(p[0]) - J.L_Forearm[0], p[1] - J.L_Forearm[1])) + 0.003 * Math.sin(p[1] * 75 + p[0] * 22 + n3(p[0] * 9, p[1] * 9, 3) * 6) * ss(0.14, 0.02, Math.abs(p[1] - waistY - 0.05));
  const shirtF = (p) => smin(torso(p) - 0.009, arms(p) - sleeveR, 0.045) - crease(p);
  const neckHole = cone([0, neckY - 0.02, 0.006], [0, neckY + 0.12, 0.03], 0.066, 0.075);
  const shirtPaint = (p) => { const cuff = sleeveCut(p) > -0.022 && Math.abs(p[0]) > 0.2; if (cuff) return rgb(o.cuff ?? o.shirt2 ?? 0x2f4a6b); if (o.shirtPaint === 'stripe') { const u = Math.abs(p[0]) > 0.215 ? sleeveCut(p) : p[1]; return mc(shc, sh2, ss(0.2, 0.3, Math.abs((((u * 19) % 1) + 1) % 1 - 0.5) )); } if (o.shirtPaint === 'yoke') return mc(shc, sh2, ss(chestY + 0.05, chestY + 0.06, p[1] + Math.abs(p[0]) * 0.12)); return shc; };
  add('shirt', (p) => smax(smax(smax(shirtF(p), sleeveCut(p), 0.005), (o.robe ? pel[1] + 0.05 : pel[1] + 0.055) - p[1], 0.005), -neckHole(p), 0.006), [[-0.62, pel[1] - 0.02, -0.2], [0.62, neckY + 0.05, 0.22]], shirtPaint, { bones: 'upper', mat: o.bodyMat ?? 0 });
  if (sl < 2) add('arms', (p) => smax(arms(p), -(sleeveCut(p) + 0.03), 0.004), [[-0.7, J.L_Hand[1] - 0.04, -0.12], [0.7, J.L_UpperArm[1] + 0.06, 0.16]], o.armPaint === 'wrap' ? (p) => mc(rgb(0xe4d6ba), rgb(0xb9a888), ss(0.35, 0.45, Math.abs((((sleeveCut(p) * 34 + p[2] * 8) % 1) + 1) % 1 - 0.5))) : (p) => skin, { mat: o.armPaint ? 0 : 1, bones: 'upper' });
  const gl = o.gloves;
  add('hands', mir(hand(gl ? 0.0025 : 0)), [[-0.85, J.L_Hand[1] - 0.24, -0.02], [0.85, J.L_Hand[1] + 0.06, 0.26]], gl ? (p) => rgb(gl) : (p) => mc(skin, rgb(0xd0604a), 0.12), { h: 0.0068, mat: gl ? 2 : 1, bones: 'hand' });
  if (gl) add('cuffs', mir((p) => smax(Math.abs(foArm(p) - 0.016) - 0.006, Math.abs(-((p[0] - J.L_Hand[0]) * 0.63 + (p[1] - J.L_Hand[1]) * -0.68 + (p[2] - J.L_Hand[2]) * 0.37) - 0.035) - 0.034, 0.005)), [[-0.7, J.L_Hand[1] - 0.06, -0.06], [0.7, J.L_Hand[1] + 0.14, 0.18]], o.gloveTrim ?? o.gloves, { mat: 2, bones: 'upper' });

  // ---- over the shirt
  const shell = (base, off, th) => (p) => Math.abs(base(p) - off) - th;
  const under = (p) => Math.min(shirtF(p), o.robe ? 9 : trous(p));
  const E = { J, torso, shirtF, trous, under, shell, chestY, neckY, waistY, pel, st, F, leg, hipF, arms, sleeveCut, upArm, foArm };
  const jk = o.jacket;
  let outer = under;
  if (jk) {
    const c = rgb(jk.c), c2 = rgb(jk.trim ?? jk.c), hem = jk.hem ?? pel[1] + 0.03, off = jk.off ?? 0.028, jsl = jk.sleeve ?? 1.9, flare = jk.flare ?? 0.25;
    const armC = (p) => { const q = [Math.abs(p[0]), p[1], p[2]], a = jsl <= 1 ? at(J.L_UpperArm, J.L_Forearm, jsl) : at(J.L_Forearm, J.L_Hand, jsl - 1), s = J.L_UpperArm, e = J.L_Hand, d = [e[0] - s[0], e[1] - s[1], e[2] - s[2]]; return ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / len(...d); };
    const skirt = (p) => { const t = cl((waistY - p[1]) / 0.6, 0, 1.2), rx = (F ? 0.15 : 0.16) * st + t * flare * 0.55, rz = 0.125 * st + t * flare * 0.5 + 0.004 * Math.sin(Math.atan2(p[0], p[2]) * 9) * t * 3; return (Math.hypot(p[0] / rx, p[2] / rz) - 1) * Math.min(rx, rz); };
    const body = (p) => { let d = smin(torso(p), arms(p) - 0.004, 0.05) - off - crease(p) * 1.4; if (hem < pel[1]) d = smin(d, smax(skirt(p), p[1] - waistY - 0.03, 0.05), 0.05); return d; };
    const open = jk.open ?? 0.05;
    const front = (p) => (p[2] < 0 ? 9 : Math.abs(p[0] - (jk.side ?? 0)) - open * (hem < pel[1] ? mix(1, 1.8, cl((waistY - p[1]) * 2)) : 1) - Math.max(0, p[1] - chestY) * 0.35);
    const split = (p) => (p[2] > 0 || p[1] > pel[1] - 0.05 ? 9 : Math.abs(p[0]) - 0.008 - (pel[1] - p[1]) * 0.05);
    const J1 = (p) => { let d = Math.abs(body(p) + 0.006) - 0.0135; d = smax(d, hem - p[1], 0.006); d = smax(d, armC(p), 0.006); d = smax(d, p[1] - neckY - 0.015 , 0.01); d = smax(d, -neckHole(p) - 0.004, 0.006); if (open > 0) d = smax(d, -front(p), 0.008); if (hem < pel[1] - 0.1) d = smax(d, -split(p), 0.006); return d; };
    add('jacket', J1, [[-0.68, hem - 0.02, -0.34], [0.68, neckY + 0.04, 0.34]], (p) => { const a = armC(p); if (Math.abs(p[0]) > 0.22 && a > -0.045) return c2; if (p[1] < hem + 0.028) return c2; if (jk.band && Math.abs(p[0]) > 0.2 && Math.abs(a + 0.2) < 0.02) return rgb(jk.band); if (open > 0 && p[2] > 0 && front(p) < 0.018) return c2; if (jk.yoke && p[1] > chestY + 0.045) return rgb(jk.yoke); return c; }, { bones: hem < pel[1] - 0.1 ? 'coat' : 'upper', h: 0.0105 });
    // the collar
    const col = torus([0, neckY - 0.012, -0.006], 0.082, 0.019, jk.collar ?? 1.5, 0.32);
    add('collar', (p) => (open > 0 ? smax(col(p), -(p[2] < 0 ? 9 : Math.abs(p[0]) - 0.03), 0.01) : col(p)), [[-0.14, neckY - 0.09, -0.13], [0.14, neckY + 0.08, 0.13]], jk.collarC ?? jk.trim ?? jk.c, { bones: 'neck' });
    if (jk.buttons) for (const s of jk.double ? [-1, 1] : [1]) for (let n = 0; n < 4; n++) { const y = chestY + 0.03 - n * 0.085, x = s * (jk.double ? 0.062 : 0.02), z = march(body, [x, y, 0.4]); add('btn' + s + n, ell([x, y, z + 0.008], [0.0135, 0.0135, 0.007]), [[x - 0.03, y - 0.03, z - 0.02], [x + 0.03, y + 0.03, z + 0.03]], jk.buttons, { h: 0.0045, mat: 3, bones: 'upper' }); }
    if (jk.pockets) for (const s of [-1, 1]) { const y = waistY - 0.02, x = s * 0.1, z = march(body, [x, y, 0.4]); add('pkt' + s, rbox([x, y, z + 0.002], [0.045, 0.045, 0.013], 0.01, [0, s * 0.35, 0]), [[x - 0.08, y - 0.08, z - 0.05], [x + 0.08, y + 0.08, z + 0.05]], jk.pockets, { bones: 'upper' }); }
    outer = (p) => Math.min(under(p), smax(body(p) - 0.0075, hem - p[1], 0.01));
  }
  // march in from the front to find the surface (for things that sit on it)
  function march(f, p, d = [0, 0, -1]) { const q = [...p]; for (let i = 0; i < 80; i++) { const v = f(q); if (v < 0.0008) break; for (let a = 0; a < 3; a++) q[a] += d[a] * v * 0.8; } return q[2]; }
  if (o.belt) { const y = pel[1] + 0.075; add('belt', (p) => smax(Math.abs(outer(p) - 0.008) - 0.008, Math.abs(p[1] - y - 0.012 * Math.sin(p[0] * 5)) - 0.022, 0.005), [[-0.26, y - 0.05, -0.24], [0.26, y + 0.05, 0.24]], o.belt, { mat: 2, bones: 'upper' }); const z = march(outer, [0, y, 0.4]); add('buckle', sub(rbox([0, y, z + 0.018], [0.034, 0.026, 0.008], 0.006), rbox([0, y, z + 0.02], [0.02, 0.013, 0.03], 0.003), 0.002), [[-0.06, y - 0.05, z - 0.02], [0.06, y + 0.05, z + 0.05]], o.buckle ?? 0xd99a5a, { h: 0.005, mat: 3, bones: 'upper' });
    for (const s of o.pouches ?? []) { const x = Math.sin(s) * 0.175 * st, zz = Math.cos(s) * 0.14 * st; add('pouch' + s, U(0.006, rbox([x, y - 0.03, zz], [0.036, 0.042, 0.025], 0.012, [0, s, 0]), rbox([x * 1.04, y - 0.008, zz * 1.04], [0.038, 0.02, 0.027], 0.01, [0, s, 0])), [[x - 0.08, y - 0.1, zz - 0.08], [x + 0.08, y + 0.05, zz + 0.08]], o.pouch ?? 0x8a5a3c, { mat: 2, bones: 'hip' }); } }
  if (o.strap) { const N = [0.62, 0.78], y0 = chestY - 0.02; for (const s of o.strap2 ? [1, -1] : [1]) add('strap' + s, (p) => smax(smax(Math.abs(outer(p) - 0.009) - 0.006, Math.abs(p[0] * N[0] * s + (p[1] - y0) * N[1]) - 0.018, 0.004), Math.max(pel[1] + 0.07 - p[1], Math.abs(p[0]) - 0.19), 0.004), [[-0.24, pel[1] + 0.04, -0.24], [0.24, neckY + 0.05, 0.26]], o.strap, { mat: 2, bones: 'upper' }); }
  if (o.scarf) { const c = rgb(o.scarf), c2 = rgb(o.scarf2 ?? o.scarf); add('scarf', (p) => U(0.02, torus([0, neckY + 0.0, 0.004], 0.083, 0.032, 1, 0.22, 1.05), torus([0.004, neckY - 0.03, 0.018], 0.096, 0.028, 1, 0.36, 1.1))(p) - 0.004 * Math.sin(Math.atan2(p[0], p[2]) * 7 + p[1] * 60), [[-0.17, neckY - 0.12, -0.15], [0.17, neckY + 0.09, 0.18]], (p) => mc(c, c2, ss(0.3, 0.4, Math.abs((((Math.atan2(p[0], p[2]) * 1.9) % 1) + 1) % 1 - 0.5))), { bones: 'neck' }); const z = march(outer, [0.05, chestY - 0.02, 0.4]); add('scarftail', U(0.012, cone([0.045, neckY - 0.05, 0.115], [0.065, chestY - 0.02, z + 0.022], 0.026, 0.024), rbox([0.072, chestY - 0.075, z + 0.018], [0.036, 0.055, 0.011], 0.009, [0.1, 0, 0.1])), [[0, chestY - 0.16, 0.03], [0.15, neckY, 0.28]], (p) => (p[1] < chestY - 0.1 ? c2 : c), { bones: 'chest' }); }
  if (o.apron) { const c = rgb(o.apron); add('apron', (p) => smax(smax(Math.abs(outer(p) - 0.011) - 0.007, Math.max(Math.abs(p[0]) - (p[1] > chestY - 0.05 ? 0.085 : 0.15), p[1] - chestY - 0.055, J.L_Calf[1] + 0.12 - p[1]), 0.012), -p[2] - 0.01, 0.01), [[-0.22, J.L_Calf[1] + 0.08, -0.05], [0.22, chestY + 0.08, 0.28]], (p) => (Math.abs(p[0]) > 0.135 || (p[1] > chestY + 0.035) ? c.map((v) => v * 1.25) : c), { mat: 2, bones: 'coat' }); }
  if (o.cape) { const c = rgb(o.cape), c2 = rgb(o.cape2 ?? o.cape); const cf = (p) => { const t = cl((neckY + 0.01 - p[1]) / 0.55, 0, 1.3), rx = 0.085 + Math.sqrt(t) * 0.2 * (F ? 0.92 : 1.05), rz = 0.085 + Math.sqrt(t) * 0.125, a = Math.atan2(p[0], p[2]); return (Math.hypot(p[0] / rx, (p[2] + 0.01) / rz) - 1) * Math.min(rx, rz) * 0.8 - 0.007 * Math.sin(a * 11 + n3(a * 2, t * 3, 1) * 3) * t; }; const hem = o.capeHem ?? chestY - 0.16; add('cape', (p) => smax(smax(smax(Math.abs(cf(p)) - 0.0075, hem + 0.025 * Math.sin(Math.atan2(p[0], p[2]) * 6) - p[1], 0.006), p[1] - neckY - 0.01, 0.008), -(p[2] < 0 ? 9 : Math.abs(p[0]) - 0.012 - Math.max(0, neckY - p[1]) * 0.42), 0.006), [[-0.4, hem - 0.05, -0.32], [0.4, neckY + 0.03, 0.34]], (p) => (p[1] < hem + 0.045 ? c2 : c), { bones: 'cape' }); add('clasp', ell([0, neckY - 0.035, 0.105], [0.022, 0.022, 0.012]), [[-0.05, neckY - 0.08, 0.05], [0.05, neckY, 0.15]], o.clasp ?? 0xd99a5a, { h: 0.005, mat: 3, bones: 'neck' }); }
  if (o.pads) for (const s of [1]) add('pads', mir(and(ell(at(J.L_UpperArm, J.L_Forearm, 0.12).map((v, i) => v + [0.012, 0.012, 0][i]), [0.095, 0.085, 0.092]), (p) => 0.028 - (p[0] - J.L_UpperArm[0]) * 0.8 - (p[1] - J.L_UpperArm[1]) * 0.8, 0.008)), [[-0.42, J.L_UpperArm[1] - 0.14, -0.14], [0.42, J.L_UpperArm[1] + 0.14, 0.12]], o.pads, { mat: 3, bones: 'shoulder' });
  if (o.knee) add('knee', mir(and(ell([J.L_Calf[0], J.L_Calf[1] + 0.015, J.L_Calf[2] + 0.02], [0.074, 0.088, 0.086]), (p) => J.L_Calf[2] + 0.035 - p[2], 0.006)), [[-0.26, J.L_Calf[1] - 0.12, 0], [0.26, J.L_Calf[1] + 0.14, 0.16]], o.knee, { mat: 3, bones: 'knee' });
  // ---- the rolled kite on every back, with its spars and lashings
  if (!o.noPack) { const z = -0.185 * (o.stout ? 1.14 : 1) - (jk ? 0.018 : 0), y = chestY - 0.02, k = rgb(o.kite ?? 0xe98a4d), k2 = rgb(o.kite2 ?? 0xf4ead2), T = -0.5, ax = [Math.cos(T), Math.sin(T)]; const A = [-ax[0] * 0.24, y - ax[1] * 0.24, z], B = [ax[0] * 0.24, y + ax[1] * 0.24, z]; add('kite', (p) => cone(A, B, 0.056, 0.056)(p) - 0.004 * Math.sin(Math.atan2(p[2] - z, (p[1] - y) * ax[0] - p[0] * ax[1]) * 3 + (p[0] * ax[0] + (p[1] - y) * ax[1]) * 9), [[-0.32, y - 0.22, z - 0.09], [0.32, y + 0.22, z + 0.09]], (p) => { const u = p[0] * ax[0] + (p[1] - y) * ax[1]; return Math.abs(u) > 0.245 || Math.abs(((u * 7 + 10) % 1) - 0.5) > 0.36 ? k2 : k; }, { bones: 'pack' }); add('spars', U(0.003, cone([A[0] * 1.22, y + (A[1] - y) * 1.22, z - 0.05], [B[0] * 1.22, y + (B[1] - y) * 1.22, z - 0.05], 0.0095, 0.0095), cone([A[0] * 1.18, y + (A[1] - y) * 1.18 + 0.03, z - 0.044], [B[0] * 1.18, y + (B[1] - y) * 1.18 + 0.03, z - 0.044], 0.0085, 0.0085)), [[-0.36, y - 0.24, z - 0.09], [0.36, y + 0.24, z]], 0xc99a66, { h: 0.0075, bones: 'pack' }); for (const s of [-0.6, 0.6]) { const c = at(A, B, 0.5 + s * 0.5); add('lash' + s, (p) => { const u = (p[0] - c[0]) * ax[0] + (p[1] - c[1]) * ax[1], r = Math.hypot((p[1] - c[1]) * ax[0] - (p[0] - c[0]) * ax[1], p[2] - z); return smax(Math.abs(r - 0.063) - 0.007, Math.abs(u) - 0.013, 0.004); }, [[c[0] - 0.1, c[1] - 0.1, z - 0.1], [c[0] + 0.1, c[1] + 0.1, z + 0.1]], o.strap ?? 0x6b4330, { mat: 2, bones: 'pack' }); } }

  // ------------------------------------------------------------------ the head
  const hs = o.headS ?? (F ? 1.2 : 1.17), H0 = J.Head, L = (x, y, z) => [x * hs, H0[1] + y * hs, H0[2] + z * hs], R = (...r) => r.map((v) => v * hs), hb = (a, c) => [L(...a), L(...c)];
  const nk = cone([0, neckY - 0.045, -0.012], L(0, 0.03, -0.008), F ? 0.047 : 0.058 * (o.stout ? 1.15 : 1), F ? 0.044 : 0.056);
  if (o.head === 'lantern') {
    const M = 0x3b3230;
    add('neck', nk, [[-0.1, neckY - 0.1, -0.1], [0.1, H0[1] + 0.08, 0.1]], 0x2c2422, { bones: 'neck' });
    const Y = 0.02, oct = (p, r) => { const q = [p[0] / hs, 0, (p[2] - H0[2]) / hs], a = Math.abs(q[0]), c = Math.abs(q[2]); return Math.max(a, c, (a + c) * 0.7071) - r; };
    const yy = (p) => (p[1] - H0[1]) / hs;
    add('base', (p) => hs * smax(oct(p, 0.1 - Math.abs(yy(p) - Y) * 0.5), Math.abs(yy(p) - Y) - 0.02, 0.006), hb([-0.14, -0.04, -0.14], [0.14, 0.08, 0.14]), 0xc9794a, { mat: 3, bones: 'head', h: 0.008 });
    add('glass', (p) => hs * smax(oct(p, 0.078), Math.abs(yy(p) - 0.125) - 0.095, 0.004), hb([-0.12, 0, -0.12], [0.12, 0.25, 0.12]), (p) => mc(rgb(0xffb04a), rgb(0xfff0b0), ss(0.2, 0.05, Math.abs(yy(p) - 0.1))), { mat: 4, bones: 'head', h: 0.009 });
    add('bars', (p) => { const a = Math.atan2(p[0], p[2] - H0[2]), s = Math.PI / 4, k = Math.round((a - s / 2) / s) * s + s / 2, d = Math.hypot(p[0] - Math.sin(k) * 0.092 * hs, p[2] - H0[2] - Math.cos(k) * 0.092 * hs); return smax(d - 0.0085 * hs, (Math.abs(yy(p) - 0.125) - 0.105) * hs, 0.003); }, hb([-0.13, 0, -0.13], [0.13, 0.26, 0.13]), M, { mat: 3, bones: 'head', h: 0.0062 });
    add('cap', (p) => hs * U(0.01, (q) => smax(oct(q, 0.125 - cl((yy(q) - 0.22) / 0.075) * 0.1), Math.abs(yy(q) - 0.255) - 0.04, 0.006), (q) => len(q[0] / hs, yy(q) - 0.305, (q[2] - H0[2]) / hs) - 0.024)(p), hb([-0.17, 0.18, -0.17], [0.17, 0.36, 0.17]), 0x4f9c8c, { mat: 3, bones: 'head', h: 0.0085 });
    add('ring', (p) => torus(L(0, 0.345, 0), 0.028 * hs, 0.0065 * hs, 1, Math.PI / 2)(p), hb([-0.06, 0.28, -0.06], [0.06, 0.41, 0.06]), 0xc9794a, { mat: 3, bones: 'head', h: 0.006 });
    // a dark flame's face in the light: two eyes and a wry line
    for (const s of [-1, 1]) add('eye' + s, ell(L(s * 0.026, 0.135, 0.08), R(0.0125, 0.024, 0.011)), hb([s * 0.03 - 0.03, 0.1, 0.05], [s * 0.03 + 0.03, 0.17, 0.1]), 0x3a1a08, { h: 0.0045, mat: 2, bones: 'head' });
  } else if (o.head === 'gull') {
    const W = rgb(o.headC ?? 0xfaf5ea), W2 = rgb(o.headC2 ?? 0xe2d6c4), cheek = rgb(o.cheek ?? 0xfaf5ea);
    const hd = U(0.06, ell(L(0, 0.13, 0.0), R(0.15, 0.165, 0.15)), cone([0, neckY - 0.07, -0.01], L(0, 0.08, 0), 0.125, 0.14 * hs));
    add('head', (p) => hd(p) - 0.0025 * Math.sin(p[1] * 90 + Math.sin(p[0] * 40) * 2), [[-0.24, neckY - 0.22, -0.22], [0.24, H0[1] + 0.38, 0.24]], (p) => (o.cheek && Math.abs(p[0]) > 0.035 * hs && p[2] > H0[2] + 0.02 * hs && p[1] > H0[1] + 0.07 * hs && p[1] < H0[1] + 0.225 * hs ? cheek : mc(W, W2, ss(H0[1] + 0.02, neckY - 0.15, p[1]))), { bones: 'headneck', h: 0.0115 });
    add('beak', U(0.012, cone(L(0, 0.115, 0.12), L(0, 0.1, 0.27), 0.042 * hs, 0.02 * hs), ell(L(0, 0.083, 0.272), R(0.018, 0.026, 0.018))), hb([-0.09, 0.02, 0.08], [0.09, 0.19, 0.33]), (p) => (p[2] > H0[2] + 0.245 * hs && p[1] < H0[1] + 0.1 * hs ? rgb(o.beakTip ?? 0xd0402c) : rgb(o.beak ?? 0xf5a623)), { bones: 'head', mat: 2, h: 0.008 });
    add('jaw', cone(L(0, 0.07, 0.115), L(0, 0.058, 0.215), 0.03 * hs, 0.012 * hs), hb([-0.07, 0.0, 0.08], [0.07, 0.11, 0.27]), o.jawC ?? 0xe08a1c, { bones: 'head', mat: 2, h: 0.0075 });
    add('tuft', U(0.012, ...[0, 1, 2].map((n) => cone(L((n - 1) * 0.015, 0.28, -0.01 - n * 0.015), L((n - 1) * 0.045, 0.34 + (n === 1 ? 0.035 : 0), -0.05 - n * 0.015), 0.019 * hs, 0.005))), hb([-0.1, 0.24, -0.14], [0.1, 0.42, 0.06]), o.headC ?? 0xfaf5ea, { bones: 'head', h: 0.008 });
    for (const s of [-1, 1]) eyeball(L(s * 0.066, 0.175, 0.112), 0.036 * hs, 0x1c1a1a, 0xffffff, [s * 0.35, 0.05], 0.62);
    function dummy() {}
  } else if (o.head === 'diver') {
    // a copper helmet with three windows, bolted to its collar
    const B = o.brass ?? 0xc98a3e, ball = ell(L(0, 0.118, 0.0), R(0.138, 0.142, 0.138)), port = ell(L(0, 0.118, 0.135), R(0.06, 0.06, 0.05)), side = mir(ell(L(0.14, 0.125, 0.01), R(0.03, 0.038, 0.038)));
    add('neck', nk, [[-0.1, neckY - 0.1, -0.1], [0.1, H0[1] + 0.08, 0.1]], 0x3a3230, { bones: 'neck' });
    add('helm', U(0.008, sub(sub(U(0.025, ball, cone(L(0, -0.035, 0), L(0, 0.03, 0), 0.13 * hs, 0.112 * hs)), port, 0.006), side, 0.006), cone(L(0, 0.25, 0), L(0, 0.292, 0), 0.024 * hs, 0.018 * hs), cone(L(0, 0.16, -0.12), L(0, 0.2, -0.17), 0.02 * hs, 0.016 * hs)), hb([-0.2, -0.08, -0.22], [0.2, 0.32, 0.2]), (p) => (p[1] > H0[1] + 0.255 * hs ? rgb(0x8a5a3c) : rgb(B)), { mat: 3, bones: 'headneck', h: 0.0095 });
    add('glass', U(0.004, ell(L(0, 0.118, 0.094), R(0.058, 0.058, 0.022)), mir(ell(L(0.118, 0.125, 0.01), R(0.016, 0.034, 0.034)))), hb([-0.16, 0.04, -0.06], [0.16, 0.2, 0.14]), o.glass ?? 0x2f7f8a, { mat: 5, bones: 'head', h: 0.0065 });
    add('rims', U(0.004, torus(L(0, 0.118, 0.122), 0.062 * hs, 0.012 * hs, 1, Math.PI / 2), mir(sub(cone(L(0.126, 0.125, 0.01), L(0.15, 0.125, 0.01), 0.047 * hs, 0.045 * hs), cone(L(0.12, 0.125, 0.01), L(0.16, 0.125, 0.01), 0.031 * hs, 0.031 * hs), 0.004)), torus(L(0, -0.018, 0), 0.128 * hs, 0.024 * hs)), hb([-0.2, -0.07, -0.2], [0.2, 0.22, 0.2]), o.rim ?? 0xe8b060, { mat: 3, bones: 'headneck', h: 0.0075 });
    add('bolts', U(0.002, ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ell(L(Math.sin(n * 0.628) * 0.132, -0.002, Math.cos(n * 0.628) * 0.132), R(0.011, 0.011, 0.011)))), hb([-0.17, -0.04, -0.17], [0.17, 0.03, 0.17]), 0x8a5a3c, { mat: 3, bones: 'headneck', h: 0.006 });
    hats(o, L, R, hb, hs, ball, add);
  } else if (o.head === 'robot') {
    // a riveted box with two lamps for eyes, a grille and a bulb on a stalk
    const C = rgb(o.plate ?? 0xb9774a), C2 = rgb(o.plate2 ?? 0x7a5236), G = o.glow ?? 0xffc24a, box = rbox(L(0, 0.118, 0.0), R(0.094, 0.09, 0.088), 0.022 * hs);
    add('neck', U(0.004, cone([0, neckY - 0.05, -0.012], L(0, 0.03, -0.004), 0.032, 0.032), ...[0, 1, 2].map((n) => torus([0, neckY - 0.02 + n * 0.026, -0.008], 0.036, 0.009))), [[-0.1, neckY - 0.1, -0.1], [0.1, H0[1] + 0.08, 0.1]], 0x4a3a30, { mat: 3, bones: 'neck', h: 0.007 });
    add('head', U(0.006, box, mir(cone(L(0.088, 0.118, 0), L(0.122, 0.118, 0), 0.032 * hs, 0.026 * hs)), cone(L(0, 0.2, 0), L(0, 0.29, 0), 0.008 * hs, 0.005 * hs), rbox(L(0, 0.212, 0), R(0.05, 0.01, 0.05), 0.006)), hb([-0.16, 0.0, -0.13], [0.16, 0.31, 0.13]), (p) => { const x = Math.abs(p[0]) / hs, y = (p[1] - H0[1]) / hs, z = (p[2] - H0[2]) / hs; const rivet = Math.hypot(((x * 22) % 1) - 0.5, ((y * 22) % 1) - 0.5) < 0.2 && (x > 0.07 || Math.abs(y - 0.118) > 0.066) && z > 0; return x > 0.1 || y > 0.2 || rivet ? C2 : C; }, { mat: 3, bones: 'head', h: 0.0072 });
    for (const s of [-1, 1]) { add('socket' + s, sub(cone(L(s * 0.04, 0.132, 0.07), L(s * 0.04, 0.132, 0.098), 0.034 * hs, 0.032 * hs), cone(L(s * 0.04, 0.132, 0.08), L(s * 0.04, 0.132, 0.11), 0.025 * hs, 0.025 * hs), 0.003), hb([s * 0.04 - 0.045, 0.09, 0.05], [s * 0.04 + 0.045, 0.175, 0.11]), 0x4a3a30, { mat: 3, bones: 'head', h: 0.005 }); add('lamp' + s, ell(L(s * 0.04, 0.132, 0.084), R(0.025, 0.025, 0.011)), hb([s * 0.04 - 0.035, 0.1, 0.06], [s * 0.04 + 0.035, 0.165, 0.105]), G, { mat: 4, bones: 'head', h: 0.0045 }); }
    add('bulb', ell(L(0, 0.3, 0), R(0.017, 0.017, 0.017)), hb([-0.03, 0.27, -0.03], [0.03, 0.33, 0.03]), G, { mat: 4, bones: 'head', h: 0.005 });
    add('grille', U(0.002, ...[-1.5, -0.5, 0.5, 1.5].map((n) => rbox(L(n * 0.02, 0.07, 0.087), R(0.006, 0.018, 0.006), 0.003))), hb([-0.06, 0.04, 0.07], [0.06, 0.1, 0.105]), 0x2a211d, { mat: 2, bones: 'head', h: 0.004 });
    hats(o, L, R, hb, hs, box, add);
  } else if (o.head === 'snow') {
    // packed snow, coal and a carrot
    const ball = ell(L(0, 0.118, 0), R(0.127, 0.124, 0.124));
    add('head', (p) => U(0.035, ball, cone([0, neckY - 0.06, -0.01], L(0, 0.03, 0), 0.09, 0.1 * hs))(p) - 0.0035 * n3(p[0] * 38, p[1] * 38, p[2] * 38), [[-0.2, neckY - 0.13, -0.2], [0.2, H0[1] + 0.3, 0.2]], (p) => mc(rgb(0xf6f9fd), rgb(0xc9d8ea), ss(H0[1] + 0.06, neckY - 0.1, p[1])), { bones: 'headneck', h: 0.0105 });
    add('nose', cone(L(0, 0.108, 0.11), L(0, 0.098, 0.262), 0.021 * hs, 0.004 * hs), hb([-0.04, 0.06, 0.08], [0.04, 0.15, 0.3]), (p) => mc(rgb(0xf08a24), rgb(0xd96a1a), 0.5 + 0.5 * Math.sin(p[2] * 300)), { bones: 'head', h: 0.006 });
    add('coal', U(0.001, mir(ell(L(0.046, 0.152, 0.106), R(0.018, 0.02, 0.013))), ...[-2, -1, 0, 1, 2].map((n) => ell(L(n * 0.024, 0.056 + Math.abs(n) * 0.009, 0.113 - Math.abs(n) * 0.006), R(0.0095, 0.0095, 0.008)))), hb([-0.09, 0.03, 0.08], [0.09, 0.19, 0.14]), 0x1c1a1a, { mat: 2, bones: 'head', h: 0.0048 });
    hats(o, L, R, hb, hs, ball, add);
  } else if (o.head === 'angler') {
    // all mouth, with a lamp of its own to see by
    const C = rgb(o.headC ?? 0x2b5560), C2 = rgb(o.headC2 ?? 0x9fc4b4), G = o.glow ?? 0x9af0ff;
    const body = U(0.05, ell(L(0, 0.125, 0.005), R(0.132, 0.128, 0.15)), cone([0, neckY - 0.07, -0.01], L(0, 0.06, 0), 0.1, 0.12 * hs)), gape = ell(L(0, 0.066, 0.135), R(0.108, 0.036, 0.1));
    add('head', (p) => smax(body(p), -gape(p), 0.012) - 0.002 * Math.sin(p[1] * 120 + p[0] * 40), [[-0.22, neckY - 0.2, -0.24], [0.22, H0[1] + 0.34, 0.24]], (p) => (gape(p) < 0.012 ? rgb(0x8a2f3a) : mc(C, C2, ss(H0[1] + 0.07 * hs, H0[1] - 0.02, p[1]) * ss(-0.02, 0.06, p[2] - H0[2]))), { bones: 'headneck', h: 0.0095 });
    const tooth = []; for (let n = -3; n <= 3; n++) { const x = n * 0.029, z = 0.03 + 0.128 * Math.sqrt(Math.max(0, 1 - (x / 0.128) ** 2)); tooth.push(cone(L(x, 0.106, z - 0.012), L(x, 0.072, z - 0.004), 0.0095 * hs, 0.002 * hs)); if (n % 2) tooth.push(cone(L(x, 0.03, z - 0.016), L(x, 0.062, z - 0.006), 0.009 * hs, 0.002 * hs)); }
    add('teeth', U(0.001, ...tooth), hb([-0.12, 0.01, 0.0], [0.12, 0.13, 0.2]), 0xf4efe0, { bones: 'head', h: 0.0048 });
    add('fins', U(0.004, mir(ell(L(0.14, 0.11, -0.035), R(0.012, 0.062, 0.075))), ell(L(0, 0.262, -0.055), R(0.011, 0.055, 0.085))), hb([-0.19, 0.02, -0.16], [0.19, 0.34, 0.06]), (p) => C.map((v) => Math.min(1, v * 1.5 + 0.05)), { bones: 'head', h: 0.0075 });
    const st = [[0, 0.24, 0.04], [0, 0.335, 0.075], [0, 0.35, 0.16], [0, 0.31, 0.21]];
    add('stalk', U(0.004, ...[0, 1, 2].map((n) => cone(L(...st[n]), L(...st[n + 1]), 0.0085 * hs, 0.007 * hs))), hb([-0.03, 0.22, 0.0], [0.03, 0.38, 0.24]), () => C.map((v) => v * 0.8), { bones: 'head', h: 0.0055 });
    add('lure', ell(L(0, 0.292, 0.218), R(0.024, 0.024, 0.024)), hb([-0.04, 0.25, 0.18], [0.04, 0.33, 0.26]), G, { mat: 4, bones: 'head', h: 0.005 });
    for (const s of [-1, 1]) eyeball(L(s * 0.078, 0.172, 0.098), 0.031 * hs, o.eyes ?? 0xe8d84a, 0xf4f0d8, [s * 0.45, 0.1], 0.5);
  } else if (!o.extra?.includes('glowface')) {
    const fw = (F ? 0.94 : 1) * (o.faceW ?? 1), jaw = F ? 0.82 : o.jaw ?? 1;
    const skull = U(0.045, ell(L(0, 0.125, -0.012), R(0.083, 0.098, 0.098)), ell(L(0, 0.07, 0.022), R(0.07 * fw, 0.07, 0.074)), ell(L(0, 0.014, 0.05), R(0.036 * jaw + 0.006, 0.024, 0.032)), mir(ell(L(0.045 * fw, 0.032, 0.014), R(0.024 * jaw, 0.03, 0.036))));
    const face = (p) => { let d = skull(p); const q = [Math.abs(p[0]), p[1], p[2]]; d = smax(d, -ell(L(0.036, 0.094, 0.104), R(0.026, 0.0175, 0.022))(q), 0.022 * hs); d = smin(d, ell(L(0.04 * fw, 0.058, 0.07), R(0.024, 0.02, 0.018))(q), 0.03 * hs); d = smin(d, cone(L(0.012, 0.114, 0.094), L(0.052, 0.117, 0.076), 0.0085 * hs * (F ? 0.6 : 1), 0.006 * hs)(q), 0.02 * hs); d = smin(d, cone(L(0, 0.096, 0.094), L(0, 0.064, 0.118), 0.0075 * hs, (F ? 0.0115 : 0.0145) * hs)(p), 0.014 * hs); d = smin(d, ell(L(0.0115, 0.0575, 0.105), R(0.0095, 0.0075, 0.011))(q), 0.008 * hs); d = smin(d, ell(L(0, 0.0335, 0.0955), R(0.021, 0.0062, 0.0095))(p), 0.007 * hs); d = smin(d, ell(L(0, 0.0225, 0.0935), R(0.0175, 0.0074, 0.01))(p), 0.007 * hs); d = smax(d, -cone(L(-0.0225, 0.0292, 0.102), L(0.0225, 0.0292, 0.102), 0.0021 * hs, 0.0021 * hs)(p), 0.004 * hs); return d; };
    const ear = U(0.01, ell(L(0.083 * fw, 0.083, -0.008), R(0.0105, 0.028, 0.018)), ell(L(0.082 * fw, 0.062, 0.0), R(0.008, 0.012, 0.01)));
    const lip = rgb(o.lips ?? (F ? 0xc9695c : 0xc07a62)), hairC = rgb(o.hair ?? 0x4a2f1f), blush = rgb(o.blush ?? 0xd9583f);
    const lipD = (p) => Math.min(ell(L(0, 0.0335, 0.0965), R(0.023, 0.0064, 0.012))(p), ell(L(0, 0.0225, 0.0945), R(0.019, 0.0078, 0.012))(p));
    const facePaint = (p) => { const q = [Math.abs(p[0]) / hs, (p[1] - H0[1]) / hs, (p[2] - H0[2]) / hs]; let c = skin; c = mc(c, blush, 0.2 * Math.exp(-(((q[0] - 0.047) / 0.022) ** 2 + ((q[1] - 0.058) / 0.018) ** 2)) * (q[2] > 0 ? 1 : 0)); c = mc(c, blush, 0.22 * Math.exp(-((q[0] / 0.015) ** 2 + ((q[1] - 0.063) / 0.013) ** 2)) * (q[2] > 0.09 ? 1 : 0)); if (o.stubble) c = mc(c, hairC, o.stubble * ss(0.052, 0.03, q[1] - Math.max(0, q[0] - 0.045) * 1.1) * (q[2] > -0.02 ? 1 : 0)); if (o.freckles && hash(Math.round(q[0] * 260) + Math.round(q[1] * 260) * 31) > 0.83) c = mc(c, rgb(0x8a4a2a), 0.4 * Math.exp(-(((q[0] - 0.03) / 0.028) ** 2 + ((q[1] - 0.062) / 0.014) ** 2))); c = mc(c, rgb(F ? 0x5a2a24 : 0x7a4534), (F ? 0.35 : 0.18) * Math.exp(-(((q[0] - 0.036) / 0.022) ** 2 + ((q[1] - 0.101) / 0.01) ** 2)) * (q[2] > 0.05 ? 1 : 0)); c = mc(c, lip, ss(0.0012, -0.001, lipD(p))); if (Math.abs(q[1] - 0.0292) < 0.0022 && q[0] < 0.022 && q[2] > 0.08) c = mc(c, rgb(0x4a1c18), 0.8); if (o.scar && Math.abs(p[0] / hs + 0.036 - (q[1] - 0.09) * 0.3) < 0.0022 && Math.abs(q[1] - 0.085) < 0.045) c = mc(c, rgb(0xf0b8a0), 0.7); return c; };
    add('face', U(0.01 * hs, face, mir(ear)), hb([-0.105, -0.03, -0.12], [0.105, 0.235, 0.14]), facePaint, { h: 0.0046, mat: 1, bones: 'head', keep: 3.6 });
    add('neck', nk, [[-0.1, neckY - 0.11, -0.1], [0.1, H0[1] + 0.06 * hs, 0.09]], (p) => skin, { mat: 1, bones: 'neck' });
    for (const s of [-1, 1]) {
      const C = L(s * 0.0355, 0.0905, 0.0745), r = 0.0245 * hs;
      eyeball(C, r, o.eyes ?? 0x4a7a8c, o.eyeWhite ?? 0xfbf6ee, [s * 0.03, -0.02], 0.6);
      // lids: a thin shell over the ball, open in the middle; the upper one edged dark
      const op = o.lid ?? (F ? 0.0095 : 0.0078), lidF = (p) => { const x = (p[0] - C[0]) / hs, y = (p[1] - C[1]) / hs, e = 1 - (x / 0.0235) ** 2, up = op * Math.sqrt(Math.max(0, e)) + s * x * 0.07, dn = -0.0072 * Math.sqrt(Math.max(0, e)) + s * x * 0.05; const sh = Math.abs(len(p[0] - C[0], p[1] - C[1], p[2] - C[2]) - r * 1.07) - 0.0016 * hs; return smax(sh, hs * Math.min(up - y, y - dn) * 0.9, 0.0015); };
      add('lid' + s, lidF, [C.map((v) => v - r * 1.3), [C[0] + r * 1.3, C[1] + r * 1.3, C[2] + r * 1.3]], (p) => { const x = (p[0] - C[0]) / hs, y = (p[1] - C[1]) / hs, up = op * Math.sqrt(Math.max(0, 1 - (x / 0.0235) ** 2)) + s * x * 0.07; return y > 0 && y - up < (F ? 0.0036 : 0.0023) ? rgb(0x2a1814) : y < 0 ? skin : mc(skin, rgb(F ? 0x6a342c : 0x9a5a44), F ? 0.35 : 0.16); }, { h: 0.0027, mat: 1, bones: 'head', keep: 1.4 });
      const by = o.browY ?? (F ? 0.1235 : 0.1195), bt2 = F ? 0.0036 : 0.0058, B1 = L(s * 0.0155, by - 0.0025, 0.1015), B2 = L(s * 0.04, by + 0.005, 0.0925), B3 = L(s * 0.062, by - 0.004, 0.071);
      add('brow' + s, U(0.003, cone(B1, B2, bt2 * hs, bt2 * 0.95 * hs), cone(B2, B3, bt2 * 0.95 * hs, 0.0022 * hs)), [[Math.min(B1[0], B3[0]) - 0.015, B3[1] - 0.02, B3[2] - 0.02], [Math.max(B1[0], B3[0]) + 0.015, B2[1] + 0.02, B1[2] + 0.02]], o.brow ?? o.hair ?? 0x3a2418, { h: 0.0036, bones: 'head' });
    }
    hair(o, L, R, hb, hs, skull, add, F);
  } else hair(o, L, R, hb, hs, ell(L(0, 0.1, 0), R(0.09, 0.1, 0.09)), add, F);
  function eyeball(C, r, iris, white, look, ir) {
    // rings about the gaze, so the iris has a clean edge
    const z = new THREE.Vector3(Math.sin(look[0]), Math.sin(look[1]), Math.cos(look[0])).normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), ic = rgb(iris), wc = rgb(white);
    const rings = [0, 0.12, 0.27, 0.285, 0.4, ir - 0.05, ir - 0.02, ir, ir + 0.02, 0.75, 1.0, 1.35, 1.8], col = (t) => (t <= 0.27 ? rgb(0x120c0c) : t < ir - 0.03 ? mc(ic.map((v) => v * 0.8), ic.map((v) => Math.min(1, v * 1.35)), (t - 0.27) / (ir - 0.27)) : t <= ir ? ic.map((v) => v * 0.35) : wc);
    const pos = [], nor = [], c = [], idx = [], S = 20;
    rings.forEach((t) => { for (let s = 0; s < S; s++) { const a = (s / S) * 6.28318, n = z.clone().multiplyScalar(Math.cos(t)).addScaledVector(x, Math.sin(t) * Math.cos(a)).addScaledVector(y, Math.sin(t) * Math.sin(a)); pos.push(C[0] + n.x * r, C[1] + n.y * r, C[2] + n.z * r); nor.push(n.x, n.y, n.z); let k = col(t); const hi = (t - 0.3) ** 2 * 8 + (Math.atan2(Math.sin(a - 2.2), Math.cos(a - 2.2)) ** 2) * 0.5; if (hi < 0.16 && t < ir) k = [1, 1, 1]; if (Math.sin(a) > 0.3 && t > ir) k = k.map((v) => v * 0.86); c.push(...k); } });
    for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < S; s++) { const a = i * S + s, d = i * S + ((s + 1) % S); idx.push(a, a + S, d, d, a + S, d + S); }
    parts.push({ name: 'eye' + (C[0] > 0 ? 1 : -1), raw: { pos, nor, idx, c }, mat: 5, bones: 'head', keep: 1 });
  }
  if (o.extra) extras(o, E, add, march, outer, L, R, hb, hs);
  return { parts, SK };
}

function hair(o, L, R, hb, hs, skull, add, F) {
  const c = rgb(o.hair ?? 0x4a2f1f), lite = c.map((v) => Math.min(1, v * 1.35 + 0.04)), k = o.hairStyle, paint = (p) => mc(c, lite, 0.5 + 0.5 * Math.sin(Math.atan2(p[0], p[2] - L(0, 0, 0)[2]) * 22 + p[1] * 40));
  const line = (p) => { const x = p[0] / hs, y = (p[1] - L(0, 0, 0)[1]) / hs, z = (p[2] - L(0, 0, 0)[2]) / hs; return hs * smin(y - (o.sides ?? 0.06), 0.4, 0.01) * -1 + 0 * x * z; };
  const capHair = (off, frontY) => (p) => { const x = p[0] / hs, y = (p[1] - L(0, 0, 0)[1]) / hs, z = (p[2] - L(0, 0, 0)[2]) / hs; const lim = z > 0.02 ? mix(0.07, frontY - x * x * 4, ss(0.02, 0.06, z)) : mix(o.nape ?? 0.03, 0.07, ss(-0.06, 0.02, z)); return smax(skull(p) - off * hs + 0.003 * hs * Math.sin(Math.atan2(x, z + 0.02) * 24 + y * 30), (lim - y) * hs, 0.012 * hs); };
  const locks = (list, r = 0.017) => U(0.012 * hs, ...list.map((q) => { const n = []; for (let i = 0; i < q.length - 1; i++) n.push(cone(L(...q[i]), L(...q[i + 1]), r * hs * (1 - (i / q.length) * 0.45), r * hs * (1 - ((i + 1) / q.length) * 0.75))); return U(0.006 * hs, ...n); }));
  const B = hb([-0.17, -0.2, -0.22], [0.17, 0.32, 0.16]);
  hats(o, L, R, hb, hs, skull, add);
  void line;
  if (k === 'swept') add('hair', U(0.016 * hs, capHair(0.012, 0.168), locks([[[-0.05, 0.19, 0.075], [-0.02, 0.232, 0.06], [0.045, 0.235, 0.02]], [[-0.02, 0.185, 0.09], [0.02, 0.232, 0.07], [0.075, 0.21, 0.03]], [[-0.066, 0.17, 0.05], [-0.06, 0.222, 0.03], [0.01, 0.245, -0.02]], [[0.02, 0.18, 0.09], [0.055, 0.21, 0.07], [0.088, 0.165, 0.035]], [[-0.03, 0.22, -0.02], [0.02, 0.24, -0.05], [0.05, 0.2, -0.09]]], 0.021)), B, paint, { h: 0.0062, bones: 'head', keep: 1.3 });
  else if (k === 'bob') add('hair', U(0.018 * hs, capHair(0.016, 0.168), mir(locks([[[0.07, 0.16, 0.05], [0.1, 0.1, 0.03], [0.098, 0.03, 0.04], [0.075, 0.0, 0.062]], [[0.075, 0.17, 0.0], [0.108, 0.1, -0.015], [0.105, 0.02, -0.005], [0.085, -0.015, 0.02]], [[0.06, 0.18, -0.05], [0.095, 0.1, -0.06], [0.092, 0.01, -0.05], [0.07, -0.02, -0.03]]], 0.026)), locks([[[0, 0.2, -0.06], [0, 0.12, -0.12], [0, 0.02, -0.105]], [[-0.04, 0.2, -0.05], [-0.05, 0.1, -0.11], [-0.045, 0.0, -0.095]], [[0.04, 0.2, -0.05], [0.05, 0.1, -0.11], [0.045, 0.0, -0.095]]], 0.034), locks([[[0.03, 0.195, 0.07], [-0.02, 0.185, 0.096], [-0.058, 0.145, 0.088]], [[0.035, 0.2, 0.06], [0.05, 0.18, 0.092], [0.07, 0.14, 0.076]], [[0.01, 0.205, 0.06], [-0.04, 0.2, 0.07], [-0.08, 0.15, 0.06]]], 0.019)), B, paint, { h: 0.0065, bones: 'head', keep: 1.3 });
  else if (k === 'puff') { add('hair', capHair(0.009, 0.172), B, paint, { h: 0.0065, bones: 'head' }); add('puff', (p) => U(0.03, ell(L(0, 0.262, -0.06), R(0.075, 0.066, 0.072)), ell(L(0.045, 0.25, -0.07), R(0.045, 0.05, 0.05)), ell(L(-0.045, 0.255, -0.065), R(0.045, 0.05, 0.05)), ell(L(0, 0.24, -0.1), R(0.05, 0.05, 0.045)))(p) - 0.014 * n3(p[0] * 60, p[1] * 60, p[2] * 60), hb([-0.13, 0.16, -0.18], [0.13, 0.36, 0.05]), (p) => mc(c, lite, n3(p[0] * 50, p[1] * 50, p[2] * 50)), { h: 0.0075, bones: 'head' }); add('tie', torus(L(0, 0.205, -0.056), 0.05 * hs, 0.011 * hs, 1, 0.3), hb([-0.1, 0.15, -0.14], [0.1, 0.26, 0.03]), o.tie ?? 0xe8604a, { h: 0.006, bones: 'head' }); }
  else if (k === 'braid') { add('hair', U(0.014 * hs, capHair(0.013, 0.17), locks([[[0.005, 0.205, 0.06], [-0.045, 0.18, 0.088], [-0.08, 0.11, 0.06], [-0.084, 0.05, 0.045]], [[0.01, 0.205, 0.06], [0.05, 0.18, 0.084], [0.08, 0.12, 0.056], [0.084, 0.06, 0.04]]], 0.018)), B, paint, { h: 0.0062, bones: 'head', keep: 1.3 }); const n = []; for (let i = 0; i < 7; i++) n.push(ell(L(0.028 * (i & 1 ? 1 : -1) * 0.35 + 0.02 + i * 0.011, 0.045 - i * 0.034, -0.105 + i * 0.006 - (i > 3 ? (i - 3) * -0.012 : 0)), R(0.023 - i * 0.0014, 0.024, 0.021 - i * 0.001))); add('braid', U(0.006, ...n), hb([-0.06, -0.21, -0.17], [0.15, 0.09, -0.02]), paint, { h: 0.0065, bones: 'headneck' }); add('tie', torus(L(0.1, -0.185, -0.062), 0.011 * hs, 0.006 * hs), hb([0.06, -0.22, -0.1], [0.14, -0.15, -0.03]), o.tie ?? 0xe8604a, { h: 0.005, bones: 'headneck' }); }
  else if (k === 'short') add('hair', capHair(0.009, 0.17), B, paint, { h: 0.0065, bones: 'head' });
  else if (k === 'mohawk') add('hair', U(0.012 * hs, capHair(0.0045, 0.172), ...[-0.9, -0.5, -0.1, 0.3, 0.7, 1.1, 1.5, 1.9].map((t) => ell(L(0, 0.118 + 0.128 * Math.cos(t), -0.012 + 0.125 * Math.sin(-t)), R(0.017, 0.03 + 0.03 * Math.cos(t), 0.03 + 0.03 * Math.abs(Math.sin(t)))))), hb([-0.17, -0.2, -0.24], [0.17, 0.36, 0.2]), (p) => (Math.abs(p[0]) < 0.024 * hs && p[1] > L(0, 0.19, 0)[1] - Math.max(0, -(p[2] - L(0, 0, 0)[2])) * 0.6 ? lite : c.map((v) => v * 0.55)), { h: 0.0062, bones: 'head' });
  else if (k === 'pony') add('hair', U(0.016 * hs, capHair(0.013, 0.17), locks([[[0, 0.2, -0.085], [0, 0.185, -0.15], [0, 0.1, -0.19], [0.01, 0.0, -0.175], [0.015, -0.07, -0.15]]], 0.034), ell(L(0, 0.195, -0.1), R(0.03, 0.03, 0.03)), locks([[[-0.02, 0.2, 0.07], [-0.06, 0.17, 0.085], [-0.082, 0.1, 0.06]], [[0.02, 0.2, 0.07], [0.058, 0.175, 0.082], [0.08, 0.11, 0.058]]], 0.018)), hb([-0.17, -0.2, -0.26], [0.17, 0.32, 0.16]), paint, { h: 0.0062, bones: 'head', keep: 1.3 });
  else if (k === 'long') add('hair', U(0.018 * hs, capHair(0.016, 0.168), mir(locks([[[0.07, 0.16, 0.05], [0.1, 0.09, 0.03], [0.105, -0.01, 0.03], [0.1, -0.1, 0.04]], [[0.075, 0.17, 0.0], [0.11, 0.09, -0.02], [0.115, -0.02, -0.03], [0.105, -0.12, -0.02]], [[0.06, 0.18, -0.05], [0.095, 0.09, -0.075], [0.09, -0.03, -0.09], [0.07, -0.13, -0.08]]], 0.028)), locks([[[0, 0.2, -0.06], [0, 0.1, -0.125], [0, -0.03, -0.12], [0, -0.14, -0.1]], [[-0.04, 0.19, -0.07], [-0.05, 0.08, -0.115], [-0.045, -0.05, -0.11]], [[0.04, 0.19, -0.07], [0.05, 0.08, -0.115], [0.045, -0.05, -0.11]]], 0.03)), hb([-0.19, -0.22, -0.24], [0.19, 0.32, 0.16]), paint, { h: 0.0065, bones: 'head', keep: 1.3 });
  if (o.beard) { const bc = rgb(o.beard), bl = bc.map((v) => v * 0.78); add('beard', (p) => U(0.016 * hs, (q) => smax(skull(q) - 0.011 * hs, Math.max((q[1] - L(0, 0.056, 0)[1]) - Math.max(0, Math.abs(q[0]) - 0.045 * hs) * 1.6, (L(0, 0, -0.015)[2] - q[2])), 0.014 * hs), ell(L(0, -0.022, 0.07), R(0.06, 0.056, 0.042)), ell(L(0, -0.075, 0.065), R(0.04, 0.05, 0.03)), mir(cone(L(0.004, 0.046, 0.108), L(0.042, 0.032, 0.088), 0.0115 * hs, 0.006 * hs)))(p) + 0.0035 * Math.sin(Math.atan2(p[0], p[2]) * 34 + p[1] * 26), hb([-0.12, -0.15, -0.05], [0.12, 0.12, 0.15]), (p) => mc(bc, bl, 0.5 + 0.5 * Math.sin(Math.atan2(p[0], p[2]) * 34 + p[1] * 26)), { h: 0.0062, bones: 'head', keep: 1.2 }); }
  if (o.beanie) { const c1 = rgb(o.beanie), top = (p) => skull(p) - 0.018 * hs, y = (p) => (p[1] - L(0, 0, 0)[1]) / hs - (p[2] - L(0, 0, 0)[2]) / hs * 0.28; add('beanie', U(0.01, (p) => smax(U(0.03, top, ell(L(0, 0.2, -0.035), R(0.078, 0.06, 0.085)))(p) + 0.0016 * Math.sin(Math.atan2(p[0], p[2] - L(0, 0, -0.01)[2]) * 46), (0.14 - y(p)) * hs, 0.004), (p) => smax(Math.abs(top(p) - 0.007 * hs) - 0.0075 * hs, (Math.abs(y(p) - 0.146) - 0.0165) * hs, 0.008)), B, (p) => mc(c1, c1.map((v) => v * 0.72), 0.5 + 0.5 * Math.sin(Math.atan2(p[0], p[2] - L(0, 0, -0.01)[2]) * 46)), { h: 0.0065, bones: 'head', keep: 1.2 }); }
  if (o.capHat) { const c1 = rgb(o.capHat); const y0 = 0.155; add('hat', U(0.008, (p) => smax(skull(p) - 0.016 * hs, (y0 - (p[1] - L(0, 0, 0)[1]) / hs) * hs, 0.004), ell(L(0, 0.228, -0.012), R(0.122, 0.036, 0.125))), hb([-0.16, 0.13, -0.17], [0.16, 0.3, 0.16]), (p) => ((p[1] - L(0, 0, 0)[1]) / hs < 0.192 ? rgb(0x1d2733) : c1), { h: 0.0075, bones: 'head' }); add('hatbadge', U(0.004, ell(L(0, 0.205, 0.113), R(0.02, 0.022, 0.008)), mir(cone(L(0.015, 0.19, 0.108), L(0.05, 0.196, 0.098), 0.006 * hs, 0.003 * hs))), hb([-0.08, 0.16, 0.07], [0.08, 0.25, 0.15]), 0xe0a860, { h: 0.0045, mat: 3, bones: 'head' }); add('visor', (p) => { const x = p[0] / hs, y = (p[1] - L(0, 0, 0)[1]) / hs, z = (p[2] - L(0, 0, 0)[2]) / hs; const d = Math.hypot(x / 0.1, (z - 0.045) / 0.11) - 1; return hs * smax(smax(d * 0.1, Math.abs(y - 0.158 + (z - 0.08) * 0.45 + x * x * 2.2) - 0.005, 0.004), 0.05 - z, 0.01); }, hb([-0.14, 0.07, 0.03], [0.14, 0.2, 0.18]), 0x1d2733, { h: 0.0062, mat: 2, bones: 'head' }); }
  if (o.goggles) { const up = o.gogglesUp ? 0.068 : 0, z0 = o.gogglesUp ? -0.012 : 0.004; for (const s of [-1, 1]) { const C = L(s * 0.036, 0.0935 + up, 0.098 + z0), t = o.gogglesUp ? 0.32 : 0, dir = new THREE.Vector3(s * 0.2, t, 1).normalize(), cyl = (r, h, o2) => (p) => { const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], u = x * dir.x + y * dir.y + z * dir.z - o2, q = Math.sqrt(Math.max(0, x * x + y * y + z * z - (u + o2) ** 2)); return smax(q - r, Math.abs(u) - h, 0.003); }; const bx = [C.map((v) => v - 0.06), C.map((v) => v + 0.06)]; add('gog' + s, sub(cyl(0.0315 * hs, 0.0145 * hs, 0), cyl(0.0245 * hs, 0.03, 0.012), 0.002), bx, 0xc9794a, { h: 0.0045, mat: 3, bones: 'head' }); add('lens' + s, cyl(0.0255 * hs, 0.004 * hs, 0.006 * hs), bx, (p) => mc(rgb(o.goggles), rgb(0xffffff), ss(0.008, 0.012, (p[0] - C[0]) * 0.7 + (p[1] - C[1])) * 0.55), { h: 0.0045, mat: 5, bones: 'head' }); } const yb = 0.0935 + up; add('gogstrap', (p) => smax(Math.abs(skull(p) - (o.gogglesUp ? 0.02 : 0.016) * hs) - 0.004 * hs, (Math.abs((p[1] - L(0, 0, 0)[1]) / hs - yb + (o.gogglesUp ? ((p[2] - L(0, 0, 0)[2]) / hs - 0.08) * -0.12 : 0)) - 0.0125) * hs, 0.003), hb([-0.14, 0.04, -0.15], [0.14, 0.24, 0.125]), 0x5a3c2a, { h: 0.0065, mat: 2, bones: 'head' }); }
  if (o.hood) { const c1 = rgb(o.hood), y = (p) => (p[1] - L(0, 0, 0)[1]) / hs, z = (p) => (p[2] - L(0, 0, 0)[2]) / hs; const sh = U(0.05, ell(L(0, 0.115, -0.015), R(0.122, 0.14, 0.135)), ell(L(0, 0.2, -0.08), R(0.07, 0.07, 0.075)), cone(L(0, -0.05, -0.02), L(0, 0.06, -0.015), 0.135 * hs, 0.12 * hs)); const hole = ell(L(0, 0.075, 0.14), R(0.074, 0.108, 0.1)); add('hood', (p) => smax(smax(Math.abs(sh(p) + 0.004 * Math.sin(p[1] * 60 + Math.abs(p[0]) * 30)) - 0.007, -hole(p), 0.014), (-0.1 - y(p)) * hs, 0.01), hb([-0.2, -0.14, -0.22], [0.2, 0.32, 0.2]), (p) => (hole(p) < 0.016 ? rgb(o.hood2 ?? o.hood) : c1), { h: 0.0078, bones: 'headneck', keep: 1.2 }); void z; }
}

/** whatever goes on a head, human or not: hats, a patch, a mask, whiskers */
function hats(o, L, R, hb, hs, skull, add) {
  const O = L(0, 0, 0), loc = (p) => [p[0] / hs, (p[1] - O[1]) / hs, (p[2] - O[2]) / hs];
  // a cap that hugs the head above a line, and a brim: a thin plate that lifts (or droops) the further out it goes
  const hug = (y0, off, tilt = 0) => (p) => { const q = loc(p); return smax(skull(p) - off * hs, (y0 - q[1] + q[2] * tilt) * hs, 0.004); };
  const brim = (y0, r0, r1, t, lift) => (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012), a = Math.atan2(x, z + 0.012); return hs * smax(Math.abs(y - y0 - lift(Math.max(0, r - r0), a)) - t, r - (typeof r1 === 'function' ? r1(a) : r1), 0.005); };
  const HB = hb([-0.24, 0.08, -0.26], [0.24, 0.42, 0.24]);
  if (o.tricorn) { const c = rgb(o.tricorn), t = rgb(o.hatTrim ?? 0xe8b060), lift = (e, a) => e * (0.12 + 1.5 * (0.5 - 0.5 * Math.cos(3 * a)));
    add('hat', U(0.012, hug(0.15, 0.02), ell(L(0, 0.2, -0.014), R(0.096, 0.064, 0.1)), brim(0.16, 0.085, 0.19, 0.0075, lift)), HB, (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012); return r > 0.172 || (r < 0.1 && Math.abs(y - 0.175) < 0.012) ? t : c; }, { h: 0.0075, bones: 'head' });
    if (o.feather) add('feather', U(0.006, cone(L(0.07, 0.19, -0.04), L(0.11, 0.3, -0.1), 0.012 * hs, 0.022 * hs), ell(L(0.125, 0.33, -0.13), R(0.022, 0.04, 0.03))), hb([0.03, 0.15, -0.2], [0.18, 0.4, 0.0]), o.feather, { h: 0.007, bones: 'head' }); }
  if (o.souwester) { const c = rgb(o.souwester);
    add('hat', U(0.014, hug(0.148, 0.018), ell(L(0, 0.198, -0.012), R(0.095, 0.062, 0.1)), brim(0.162, 0.07, (a) => 0.142 + 0.06 * (0.5 - 0.5 * Math.cos(a)), 0.008, (e) => -0.5 * e)), HB, (p) => { const q = loc(p); return mc(c, c.map((v) => v * 0.82), ss(0.3, 0.5, Math.abs((((Math.atan2(q[0], q[2]) * 1.6) % 1) + 1) % 1 - 0.5))); }, { h: 0.0075, bones: 'head' }); }
  if (o.straw) { const c = rgb(o.straw), band = rgb(o.hatTrim ?? 0xc8402c);
    add('hat', U(0.01, hug(0.152, 0.018), ell(L(0, 0.2, -0.012), R(0.094, 0.055, 0.098)), brim(0.166, 0.08, 0.215, 0.0065, (e, a) => 0.012 * Math.sin(a * 5) * e * 6 - 0.08 * e)), HB, (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012); return r < 0.105 && Math.abs(y - 0.182) < 0.014 ? band : mc(c, c.map((v) => v * 0.84), ss(0.35, 0.5, Math.abs(((r * 60) % 1) - 0.5))); }, { h: 0.0075, bones: 'head' }); }
  if (o.tophat) { const c = rgb(o.tophat), band = rgb(o.hatTrim ?? 0xb5542e);
    add('hat', U(0.008, hug(0.155, 0.016), (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012); return hs * smax(r - 0.08 - (y - 0.2) * 0.07, Math.abs(y - 0.27) - 0.092, 0.01); }, brim(0.182, 0.08, 0.135, 0.007, (e, a) => 0.5 * e * Math.sin(a) ** 2)), HB, (p) => { const [, y] = loc(p); return Math.abs(y - 0.212) < 0.02 ? band : c; }, { h: 0.0075, bones: 'head' }); }
  if (o.bandana) { const c = rgb(o.bandana), dot = rgb(o.hatTrim ?? 0xf4ead2);
    add('bandana', U(0.008, (p) => smax(Math.abs(hug(0.128, 0.013, 0.35)(p) + 0.003 * hs) - 0.0045 * hs, -1, 0.001), mir(U(0.006, cone(L(0.006, 0.135, -0.105), L(0.05, 0.085, -0.15), 0.016 * hs, 0.006 * hs))), ell(L(0, 0.135, -0.108), R(0.02, 0.018, 0.016))), hb([-0.14, 0.04, -0.19], [0.14, 0.28, 0.14]), (p) => { const q = loc(p); return Math.hypot(((q[0] * 26 + 9) % 1) - 0.5, ((q[1] * 26 + q[2] * 13 + 9) % 1) - 0.5) < 0.17 ? dot : c; }, { h: 0.0062, bones: 'head' }); }
  if (o.crown) { const c = rgb(o.crown);
    add('crown', (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012), a = Math.atan2(x, z + 0.012); return hs * smax(Math.abs(r - 0.099) - 0.007, Math.max(0.2 - y, y - (0.236 + 0.05 * Math.max(0, Math.cos(a * 6)) ** 0.7)), 0.004); }, hb([-0.14, 0.17, -0.15], [0.14, 0.33, 0.13]), (p) => { const [x, y, z] = loc(p), a = Math.atan2(x, z + 0.012); return Math.abs(y - 0.22) < 0.011 && Math.cos(a * 6) > 0.8 ? rgb(o.gem ?? 0xc8402c) : c; }, { h: 0.006, mat: 3, bones: 'head' }); }
  if (o.eyepatch) add('patch', U(0.003, ell(L(-0.0365, 0.0915, 0.093), R(0.03, 0.026, 0.014)), (p) => { const q = loc(p); return smax(Math.abs(skull(p) - 0.005 * hs) - 0.0032 * hs, (Math.abs(q[1] - 0.118 - q[0] * 0.42 + q[2] * 0.1) - 0.007) * hs, 0.003); }), hb([-0.12, 0.03, -0.13], [0.12, 0.2, 0.13]), o.eyepatch, { h: 0.0048, mat: 2, bones: 'head' });
  if (o.mask) add('mask', (p) => { const q = loc(p); return smax(smax(Math.abs(skull(p) - 0.017 * hs) - 0.005 * hs, (q[1] - 0.073 - Math.abs(q[0]) * 0.25) * hs, 0.006), (-0.02 - q[2]) * hs, 0.006); }, hb([-0.13, -0.05, -0.05], [0.13, 0.12, 0.16]), o.mask, { h: 0.0058, bones: 'head' });
  if (o.mustache) add('tash', mir(U(0.004, cone(L(0.002, 0.047, 0.108), L(0.034, 0.04, 0.098), 0.0125 * hs, 0.01 * hs), cone(L(0.034, 0.04, 0.098), L(0.066, 0.052, 0.078), 0.01 * hs, 0.003 * hs))), hb([-0.09, 0.02, 0.05], [0.09, 0.075, 0.13]), o.mustache, { h: 0.004, bones: 'head' });
}

function extras(o, E, add, march, outer, L, R, hb, hs) {
  const { J, chestY, neckY, waistY, pel } = E;
  for (const x of o.extra) {
    if (x === 'glowface') { // under the hood there is only weather, and two lights in it
      add('void', ell(L(0, 0.095, 0.0), R(0.088, 0.105, 0.085)), hb([-0.11, -0.03, -0.11], [0.11, 0.22, 0.11]), 0x14101f, { bones: 'head', h: 0.009 });
      for (const s of [-1, 1]) add('spark' + s, ell(L(s * 0.032, 0.098, 0.082), R(0.014, 0.0075, 0.008)), hb([s * 0.032 - 0.03, 0.07, 0.05], [s * 0.032 + 0.03, 0.125, 0.11]), 0x9ad8ff, { h: 0.0045, mat: 4, bones: 'head' });
    }
    if (x === 'gauntlet') add('gaunt', (p) => U(0.004, (q) => smax(Math.abs(E.foArm(q) - 0.02) - 0.008, Math.abs((q[0] - J.L_Forearm[0]) * 0.64 - (q[1] - J.L_Forearm[1]) * 0.68 + (q[2] - J.L_Forearm[2]) * 0.37 - 0.13) - 0.1, 0.006), ...[0.06, 0.13, 0.2].map((t) => (q) => smax(Math.abs(E.foArm(q) - 0.03) - 0.006, Math.abs((q[0] - J.L_Forearm[0]) * 0.64 - (q[1] - J.L_Forearm[1]) * 0.68 + (q[2] - J.L_Forearm[2]) * 0.37 - t) - 0.009, 0.004)))(p), [[0.3, J.L_Hand[1] - 0.08, -0.12], [0.74, J.L_Forearm[1] + 0.1, 0.2]], 0xc9794a, { mat: 3, bones: 'upper' });
    if (x === 'wings') add('wings', mir((p) => { const a = J.L_UpperArm, e = J.L_Hand, d = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], l = len(...d), u = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l / l, n = Math.floor(cl(u, 0, 0.99) * 7), c = at(a, e, (n + 0.5) / 7), dr = 0.13 + 0.05 * Math.sin((n / 6) * 3.14); return rbox([c[0] - dr * 0.42, c[1] - dr * 0.62, c[2] - 0.035], [0.034, dr, 0.011], 0.01, [0.1, 0, -0.5])(p); }), [[-0.72, J.L_Hand[1] - 0.36, -0.14], [0.72, J.L_UpperArm[1] + 0.04, 0.16]], (p) => (p[1] < J.L_UpperArm[1] - 0.42 + (Math.abs(p[0]) < 0.3 ? 0.14 : 0) ? [0.16, 0.17, 0.2] : rgb(0x9fb0ba)), { bones: 'upper', h: 0.0095 });
    if (x === 'belly') add('belly', (p) => smax(E.torso(p) - 0.055, Math.max(pel[1] - 0.06 - p[1], p[1] - neckY + 0.02), 0.05), [[-0.32, pel[1] - 0.12, -0.26], [0.32, neckY + 0.02, 0.3]], (p) => rgb(p[2] < -0.03 ? 0x9fb0ba : 0xfaf5ea), { bones: 'upper', h: 0.013 });
    if (x === 'windup') add('key', U(0.006, cone([0, chestY + 0.02, -0.14], [0, chestY + 0.02, -0.3], 0.014, 0.012), mir(torus([0.045, chestY + 0.02, -0.31], 0.036, 0.011, 1, Math.PI / 2))), [[-0.14, chestY - 0.06, -0.36], [0.14, chestY + 0.1, -0.1]], 0xe8b060, { mat: 3, bones: 'pack', h: 0.007 });
    if (x === 'plate') add('plate', (p) => smax(smax(Math.abs(E.torso(p) - 0.03) - 0.009, Math.max(waistY + 0.03 - p[1], p[1] - neckY + 0.06, Math.abs(p[0]) - 0.15), 0.02), -p[2] - 0.0, 0.01), [[-0.2, waistY - 0.02, -0.02], [0.2, neckY, 0.26]], (p) => (Math.hypot(Math.abs(p[0]) - 0.11, p[1] - chestY - 0.05) < 0.016 || Math.hypot(Math.abs(p[0]) - 0.1, p[1] - waistY - 0.07) < 0.014 ? rgb(0x8a5a3c) : rgb(o.plateC ?? 0xc98a3e)), { mat: 3, bones: 'chest', h: 0.008 });
    if (x === 'buttons3') for (let n = 0; n < 3; n++) { const y = chestY + 0.03 - n * 0.09, z = march(outer, [0, y, 0.4]); add('coalb' + n, ell([0, y, z + 0.006], [0.02, 0.02, 0.012]), [[-0.04, y - 0.04, z - 0.03], [0.04, y + 0.04, z + 0.04]], 0x1c1a1a, { mat: 2, bones: 'upper', h: 0.0055 }); }
    if (x === 'parrot') { const S = E.J.L_UpperArm, c = [S[0] - 0.045, S[1] + 0.105, S[2] - 0.01], pc = rgb(o.parrot ?? 0xd9402c);
      add('parrot', U(0.012, ell([c[0], c[1], c[2]], [0.034, 0.05, 0.038]), ell([c[0], c[1] + 0.06, c[2] + 0.012], [0.027, 0.028, 0.03]), cone([c[0], c[1] - 0.03, c[2] - 0.02], [c[0], c[1] - 0.11, c[2] - 0.07], 0.018, 0.006), cone([c[0], c[1] + 0.06, c[2] + 0.035], [c[0], c[1] + 0.045, c[2] + 0.062], 0.012, 0.004)), [[c[0] - 0.07, c[1] - 0.14, c[2] - 0.1], [c[0] + 0.07, c[1] + 0.12, c[2] + 0.09]], (p) => (p[2] > c[2] + 0.038 && p[1] > c[1] + 0.03 ? rgb(0xf5c23a) : p[1] < c[1] - 0.045 ? rgb(0x2f6fd0) : Math.abs(p[0] - c[0]) > 0.022 && p[1] < c[1] + 0.03 ? rgb(0x3f9a5c) : pc), { bones: 'chest', h: 0.0062 });
      add('parroteye', mir2(c[0], ell([c[0] + 0.02, c[1] + 0.068, c[2] + 0.026], [0.006, 0.006, 0.005])), [[c[0] - 0.04, c[1] + 0.04, c[2]], [c[0] + 0.04, c[1] + 0.09, c[2] + 0.05]], 0x14101a, { mat: 5, bones: 'chest', h: 0.003 }); }
    if (x === 'rope') { const c = [0.1, waistY - 0.02]; add('rope', U(0.004, ...[0, 1, 2].map((n) => torus([J.L_Thigh[0] + 0.075, pel[1] - 0.05, 0.02], 0.062 + n * 0.008, 0.0085, 1, 1.2 + n * 0.1))), [[0.04, pel[1] - 0.18, -0.12], [0.3, pel[1] + 0.06, 0.16]], (p) => mc(rgb(0xd9b777), rgb(0xa9874a), 0.5 + 0.5 * Math.sin((p[1] + p[2]) * 420)), { bones: 'hip', h: 0.0075 }); void c; }
    if (x === 'vest') { const c = rgb(0x7a4f34); add('vest', (p) => smax(smax(Math.abs(E.torso(p) - 0.02) - 0.008, Math.max(pel[1] + 0.02 - p[1], p[1] - neckY + 0.02, Math.abs(p[0]) - 0.165), 0.008), -(p[2] < 0 ? 9 : Math.abs(p[0]) - 0.018 - Math.max(0, p[1] - chestY + 0.03) * 0.7), 0.006), [[-0.24, pel[1] - 0.02, -0.2], [0.24, neckY + 0.02, 0.24]], (p) => (Math.abs(p[0]) > 0.15 || (p[2] > 0 && Math.abs(p[0]) < 0.034 + Math.max(0, p[1] - chestY + 0.03) * 0.7) ? rgb(0xc99a66) : c), { mat: 2, bones: 'upper' }); }
  }
}

// ------------------------------------------------------------------ skin weights
const SEG = (J) => {
  const s = (n, a, c, r) => ({ i: NAMES.indexOf('Bip01_' + n), f: cone(a, c, r, r), n }), o = [];
  o.push(s('Pelvis', [0, J.Pelvis[1] - 0.03, 0], [0, J.Spine[1] - 0.03, 0], 0.11), s('Spine', [0, J.Spine[1], 0], [0, J.Spine1[1] - 0.04, 0], 0.1), s('Spine1', [0, J.Spine1[1], 0], [0, J.Spine2[1] - 0.06, 0], 0.11), s('Spine2', [0, J.Spine2[1], 0], [0, J.Neck[1] - 0.06, 0], 0.12), s('Neck', [0, J.Neck[1], 0], [0, J.Head[1], 0.004], 0.045), s('Head', [0, J.Head[1] + 0.06, 0.01], [0, J.Head[1] + 0.2, 0], 0.07));
  for (const S of ['L', 'R']) { const q = (n) => J[`${S}_${n}`]; o.push(s(`${S}_Clavicle`, at(q('Clavicle'), q('UpperArm'), 0.3), at(q('Clavicle'), q('UpperArm'), 0.8), 0.045), s(`${S}_UpperArm`, at(q('UpperArm'), q('Forearm'), 0.12), at(q('UpperArm'), q('Forearm'), 0.94), 0.045), s(`${S}_Forearm`, at(q('Forearm'), q('Hand'), 0.06), at(q('Forearm'), q('Hand'), 0.94), 0.034), s(`${S}_Hand`, q('Hand'), at(q('Hand'), q('Finger2'), 0.85), 0.026), s(`${S}_Thigh`, at(q('Thigh'), q('Calf'), 0.12), at(q('Thigh'), q('Calf'), 0.95), 0.07), s(`${S}_Calf`, at(q('Calf'), q('Foot'), 0.05), at(q('Calf'), q('Foot'), 0.9), 0.05), s(`${S}_Foot`, q('Foot'), at(q('Foot'), q('Toe0'), 0.8), 0.04), s(`${S}_Toe0`, q('Toe0'), [q('Toe0')[0], q('Toe0')[1] + 0.03, q('Toe0')[2] + 0.07], 0.035)); for (let n = 0; n < 5; n++) { const a = q('Finger' + n), c = q('Finger' + n + '1'), d = q('Finger' + n + '2'); o.push(s(`${S}_Finger${n}`, at(a, c, 0.15), c, 0.012), s(`${S}_Finger${n}1`, at(c, d, 0.1), d, 0.012), s(`${S}_Finger${n}2`, at(c, d, 1.15), d.map((v, i) => v + (v - c[i]) * 1.2), 0.011)); } }
  return o;
};
const GROUP = { upper: /^(Pelvis|Spine.?|Neck|._Clavicle|._UpperArm|._Forearm|._Hand)$/, leg: /^(Pelvis|._Thigh|._Calf|._Foot)$/, foot: /^(._Calf|._Foot|._Toe0)$/, hand: /^(._Forearm|._Hand|._Finger.*)$/, neck: /^(Spine2|Neck|Head)$/, head: /^Head$/, headneck: /^(Spine2|Neck|Head)$/, pack: /^Spine2$/, chest: /^(Spine1|Spine2)$/, coat: /^(Pelvis|Spine.?|Neck|._Clavicle|._UpperArm|._Forearm|._Hand|._Thigh|._Calf)$/, cape: /^(Spine1|Spine2|Neck|._Clavicle|._UpperArm)$/, hip: /^(Pelvis|._Thigh)$/, shoulder: /^(._Clavicle|._UpperArm)$/, knee: /^(._Thigh|._Calf)$/ };

async function bake(id) {
  const o = CAST[id], t0 = Date.now(), { parts, SK } = sculpt(id, o), segs = SEG(SK.J);
  const V = { pos: [], nor: [], col: [], si: [], sw: [], mat: [] }, lods = [[], [], []];
  const all = parts.filter((p) => p.f).map((p) => ({ f: p.f, lo: p.box[0], hi: p.box[1] }));
  const field = (p) => { let d = 0.2; for (const q of all) { let out = 0; for (let a = 0; a < 3; a++) out = Math.max(out, q.lo[a] - p[a], p[a] - q.hi[a]); if (out < d) d = out > 0.02 ? Math.min(d, Math.max(out, 0.05)) : Math.min(d, q.f(p)); } return d; };
  for (const p of parts) {
    const m = p.raw ?? mesh(p.f, p.box[0], p.box[1], p.h), n = m.pos.length / 3, base = V.pos.length / 3;
    if (!n) { console.log('  empty', p.name); continue; }
    const S = segs.filter((s) => GROUP[p.bones ?? 'upper'].test(s.n)), col = [];
    for (let i = 0; i < n; i++) {
      const q = m.pos.slice(i * 3, i * 3 + 3), nn = m.nor.slice(i * 3, i * 3 + 3);
      let c = m.c ? m.c.slice(i * 3, i * 3 + 3) : [...p.col(q, nn)];
      if (p.mat !== 4 && p.mat !== 5) {
        let ao = 0; for (const [t, w] of [[0.012, 0.3], [0.028, 0.3], [0.055, 0.25], [0.1, 0.15]]) ao += w * cl(field([q[0] + nn[0] * t, q[1] + nn[1] * t, q[2] + nn[2] * t]) / t, 0, 1);
        const sky = 0.5 + 0.5 * nn[1], a = mix(/^lid|^eye/.test(p.name) ? 0.8 : 0.42, 1, ao ** 0.8) * mix(0.9, 1.04, sky), deep = [0.86, 0.8, 0.98];
        c = c.map((v, k) => cl(v * a * mix(deep[k], 1, ao)));
      }
      col.push(...c);
      const ws = S.map((s) => ({ i: s.i, w: 1 / (Math.max(s.f(q), 0) + 0.014) ** (p.bones === 'hand' ? 3.4 : 3.8) })).filter((s) => { const nm = NAMES[s.i]; return !(/_L_/.test(nm) && q[0] < -0.012) && !(/_R_/.test(nm) && q[0] > 0.012); }).sort((a, c2) => c2.w - a.w).slice(0, 4);
      const sum = ws.reduce((a, s) => a + s.w, 0); let left = 255;
      const iw = ws.map((s, k) => { const v = k === ws.length - 1 ? left : Math.min(left, Math.round((s.w / sum) * 255)); left -= v; return v; });
      for (let k = 0; k < 4; k++) V.si.push(ws[k]?.i ?? 0), V.sw.push(iw[k] ?? 0);
      V.mat.push(p.mat);
    }
    for (const v of m.pos) V.pos.push(v); for (const v of m.nor) V.nor.push(v); for (const v of col) V.col.push(v);
    const P = new Float32Array(m.pos), A = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) (A[i * 6 + k] = m.nor[i * 3 + k]), (A[i * 6 + 3 + k] = col[i * 3 + k]);
    const I = new Uint32Array(m.idx);
    [[0.075, 0.003], [0.024, 0.008], [0.0065, 0.03]].forEach(([r, e], l) => { const keep = l ? 1 : p.keep ?? 1; const tgt = Math.max(l === 2 ? 24 : 60, Math.floor((I.length * Math.min(1, p.raw ? (l ? r * 4 : 1) : r * keep)) / 3) * 3); const [q] = tgt >= I.length ? [I] : MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 6, [0.35, 0.35, 0.35, 0.9, 0.9, 0.9], null, tgt, e / Math.max(0.05, MeshoptSimplifier.getScale(P, 3)), l ? ['Prune'] : []); if (l === 2 && /btn|brow|lid|buckle|lash|spars|ring/.test(p.name)) return; for (const v of q) lods[l].push(v + base); });
  }
  // only the vertices some level still uses
  const map = new Map(), order = []; for (const L of lods) for (let i = 0; i < L.length; i++) { let k = map.get(L[i]); if (k === undefined) map.set(L[i], (k = order.length)), order.push(L[i]); L[i] = k; }
  const n = order.length, buf = Buffer.alloc(n * (6 + 4 + 4 + 4 + 4)), Q = 32767 / 2.4; let w = 0;
  for (const i of order) for (let k = 0; k < 3; k++) (buf.writeInt16LE(Math.round(V.pos[i * 3 + k] * Q), w)), (w += 2);
  for (const i of order) { for (let k = 0; k < 3; k++) buf.writeInt8(Math.round(cl(V.nor[i * 3 + k], -1, 1) * 127), w++); w++; }
  for (const i of order) { for (let k = 0; k < 3; k++) buf.writeUInt8(Math.round(cl(V.col[i * 3 + k]) * 255), w++); buf.writeUInt8(V.mat[i], w++); }
  for (const i of order) for (let k = 0; k < 4; k++) buf.writeUInt8(V.si[i * 4 + k], w++);
  for (const i of order) for (let k = 0; k < 4; k++) buf.writeUInt8(V.sw[i * 4 + k], w++);
  // (no sculpt has more than 65,536 points, so two bytes say which)
  if (n > 65535) throw new Error(id + ' has too many points for 16-bit indices');
  const ix = Buffer.from(Uint16Array.from(lods.flat()).buffer);
  const pad = Buffer.alloc((4 - (buf.length % 4)) % 4);
  fs.writeFileSync(OUT + id + '.bin', Buffer.concat([buf, pad, ix]));
  console.log(id, n, 'verts', lods.map((l) => l.length / 3).join('/'), 'tris', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  return { name: o.name, title: o.title, n, lods: lods.map((l) => l.length), glow: o.head === 'lantern', bones: SK.local.map((l) => [...l.p.toArray(), ...l.q.toArray()].map((v) => +v.toFixed(5))), kite: [o.kite ?? 0xe98a4d, o.kite2 ?? 0xf4ead2], head: SK.J.Head[1] };
}
const want = process.argv.slice(2), file = OUT + 'cast.json', out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
out.names = NAMES; out.parents = PAR; out.scale = 2.4; out.ix = 16; out.cast ??= {};
for (const id of want.length ? want : Object.keys(CAST)) out.cast[id] = await bake(id);
fs.writeFileSync(file, JSON.stringify(out));
