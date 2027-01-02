// Kitefall's cast, sculpted: each character is a set of signed-distance shapes round the Rocketbox skeleton
// (MIT; stretched to heroic proportions so the library's mocap still drives it), meshed with surface nets,
// shaded with baked occlusion, skinned by distance to the bones and simplified to three levels of detail.
// node tools/kitefall/cast.mjs [names…]  ->  public/kitefall/cast3/<name>.bin + cast.json
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';
import { execFile, execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const ROOT = new URL('../../', import.meta.url).pathname, OUT = ROOT + 'public/kitefall/cast3/';
fs.mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ the skeleton, restretched
const b = fs.readFileSync(ROOT + 'public/models/rocketbox/Male_Adult_01.glb'), jl = b.readUInt32LE(12), gj = JSON.parse(b.subarray(20, 20 + jl));
const NODES = gj.skins[0].joints.map((i) => gj.nodes[i]), NAMES = NODES.map((n) => n.name), PAR = gj.skins[0].joints.map((i) => gj.skins[0].joints.findIndex((q) => (gj.nodes[q].children ?? []).includes(i)));
function skeleton(o) {
  const S = (n) => {
    if (/Thigh$/.test(n)) return [o.hip, 1, 1];
    if (/Calf|Foot/.test(n)) return o.leg;
    if (/Toe/.test(n)) return 1.12;
    if (/Neck/.test(n)) return o.torso * (o.neck ?? 0.84);
    if (/Spine/.test(n)) return o.torso;
    if (/Head/.test(n)) return 1.1;
    if (/Clavicle/.test(n)) return 1;
    if (/UpperArm/.test(n)) return o.shoulder;
    if (/Forearm|Hand/.test(n)) return o.arm;
    if (/Finger/.test(n)) return 1.3;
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
/** a groove (or, with a minus, a ridge) along where d is nought: how deep, how wide */
const line = (d, w, deep = 0.0014) => -deep * ss(w, w * 0.25, Math.abs(d));
/** cloth pushed together: sharp-topped rolls, not waves */
const rolls = (t) => { const v = Math.abs(Math.sin(t)); return (1 - v) * (1 - v) * 1.6 - 0.45; };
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

// ------------------------------------------------------------------ small signs, painted (x across, y up, about -1 to 1)
const star = (x, y) => { const a = Math.atan2(x, y), r = Math.hypot(x, y), t = (((a / 1.2566) % 1) + 1.5) % 1 - 0.5; return r < 0.36 + 0.5 * (1 - Math.abs(t) * 2) ** 1.3; };
const SHAPES = {
  star, bolt: (x, y) => { const u = x + y * 0.28; return (y > -0.08 && y < 0.92 && u > -0.1 - (y - 0.1) * 0.1 && u < 0.5 - y * 0.05) || (y < 0.16 && y > -0.92 && u > -0.42 + (0.16 - y) * 0.36 && u < 0.14 + (y - 0.16) * 0.1); },
  heart: (x, y) => { const X = Math.abs(x) * 1.15, Y = y * 1.15 + 0.12; return Math.hypot(X - 0.34, Y - 0.28) < 0.42 || (Y < 0.3 && X + (0.3 - Y) * 0.86 < 0.78); }, sun: (x, y) => { const r = Math.hypot(x, y); return r < 0.42 || (r > 0.52 && r < 0.88 && Math.cos(Math.atan2(x, y) * 8) > 0.35); },
  crown: (x, y) => Math.abs(x) < 0.72 && y > -0.55 && y < 0.05 + 0.55 * Math.abs((((x / 0.48 + 0.5) % 1) + 1) % 1 - 0.5) * 2, chevron: (x, y) => [0.35, -0.1, -0.55].some((h) => Math.abs(y - h + Math.abs(x) * 0.6 - 0.15) < 0.14 && Math.abs(x) < 0.75),
  gear: (x, y) => { const r = Math.hypot(x, y); return r > 0.26 && r < 0.6 + (Math.cos(Math.atan2(x, y) * 8) > 0 ? 0.22 : 0); }, flame: (x, y) => { const h = (y + 0.75) / 1.6; return h > 0 && h < 1 && Math.abs(x - 0.12 * Math.sin(y * 4)) < 0.52 * Math.sqrt(h) * (1 - h) * 2.1; },
  kite: (x, y) => Math.abs(x) * 1.5 + Math.abs(y - 0.1) * (y > 0.1 ? 1.4 : 0.95) < 0.85 && Math.abs(x) > 0.06, leaf: (x, y) => { const u = (x + y) * 0.7, v = (y - x) * 0.7; return Math.abs(v) < 0.5 * (1 - u * u * 1.2) && Math.abs(v) > 0.06; },
};
// ------------------------------------------------------------------ people
const CAST = JSON.parse(fs.readFileSync(new URL('./cast.json', import.meta.url)), (_, v) => (typeof v === 'string' && /^0x/.test(v) ? parseInt(v) : v));
function sculpt(id, o) {
  const F = !!o.f, SK = skeleton({ leg: F ? 1.09 : 1.07, torso: F ? 0.92 : 0.94, hip: F ? 1.04 : 1.1, shoulder: F ? 0.8 : o.stout ? 1.04 : 0.95, arm: F ? 0.95 : 0.99, ...o.bones }), J = SK.J;
  const fk = o.folds ?? 1, parts = [], skin = rgb(o.skin ?? 0xd9976f), st = o.stout ? 1.22 : 1;
  const add = (name, f, box, col, opt = {}) => parts.push({ name, f, box, col: typeof col === 'number' ? () => rgb(col) : Array.isArray(col) ? () => col : col, h: opt.h ?? 0.0105, mat: opt.mat ?? 0, bones: opt.bones, keep: opt.keep ?? 1, uv: opt.uv ?? 1, det: opt.det, stitch: opt.stitch });
  const pel = J.Pelvis, chestY = J.Spine2[1], neckY = J.Neck[1], waistY = J.Spine[1];
  // ---- the body under the clothes
  const w = F ? 0.88 : 1;
  const torso = U(0.07, ell([0, chestY - 0.005, -0.004], [0.16 * w * st, 0.15, 0.114 * w * st]), ell([0, (waistY + chestY) / 2 - 0.03, 0.004 * st], [(F ? 0.118 : 0.142) * st, 0.16, 0.1 * st * st]), ell([0, pel[1] + 0.03, 0], [(F ? 0.158 : 0.15) * st, 0.115, 0.118 * st]), mir(cone([0.05, neckY - 0.035, -0.015], at(J.L_Clavicle, J.L_UpperArm, 0.92), 0.052, 0.062 * w)), ...(F ? [mir(ell([0.062, chestY + 0.005, 0.085], [0.062, 0.06, 0.05]))] : [mir(ell([0.08, chestY + 0.03, 0.07], [0.085, 0.07, 0.05]))]));
  const armR = (F ? 0.86 : 1.0) * (o.stout ? 1.14 : 1) * (o.thin ?? 1);
  const upArm = U(0.03, cone(J.L_UpperArm, J.L_Forearm, 0.064 * armR, 0.046 * armR), ell(at(J.L_UpperArm, J.L_Forearm, 0.42), [0.056 * armR, 0.07, 0.056 * armR])), foArm = U(0.03, cone(J.L_Forearm, J.L_Hand, 0.047 * armR, 0.036 * armR), ell(at(J.L_Forearm, J.L_Hand, 0.28), [0.048 * armR, 0.055, 0.048 * armR]));
  const legR = (F ? 0.95 : 1) * (o.stout ? 1.1 : 1) * (o.thinLeg ?? 1), bag = Math.min(o.baggy ?? 0.012, o.jacket?.hem < 0.9 ? 0.002 : 1);
  const leg = U(0.05, cone(J.L_Thigh, J.L_Calf, 0.098 * legR + bag * 0.5, 0.062 * legR + bag), cone(J.L_Calf, J.L_Foot, 0.06 * legR + bag, 0.044 * legR + bag * 0.6), ell([J.L_Calf[0] + 0.004, J.L_Calf[1] - 0.1, J.L_Calf[2] - 0.022], [0.056 * legR, 0.11, 0.06 * legR]));
  const hipF = ell([0, pel[1] + 0.02, 0], [(F ? 0.168 : 0.16) * st, 0.125, 0.126 * st]);
  const hk = o.hand ?? o.thin ?? 1, hand = (g) => { const H = J.L_Hand, K = [1, 2, 3, 4].map((n) => J['L_Finger' + n]); const f = [U(0.022, cone(H, at(H, K[1], 0.35), 0.034 + g, 0.038 + g), ...K.map((k) => cone(at(H, k, 0.4), k, 0.0255 * hk + g, 0.023 * hk + g)))]; for (let n = 0; n < 5; n++) { const a = J['L_Finger' + n], c = J['L_Finger' + n + '1'], d = J['L_Finger' + n + '2'], e = d.map((v, i) => v + (v - c[i]) * 1.05), r = (n === 0 ? 0.0205 : 0.0178) * (F ? 0.92 : 1.05) * hk + g; f.push(U(0.004, cone(a, c, r * 1.08, r), cone(c, d, r, r * 0.94), cone(d, e, r * 0.94, r * 0.78))); } return U(0.011, ...f); };
  const fullTorso = U(0.045, torso, mir(upArm));
  // ---- trousers, boots
  const tr = rgb(o.trousers ?? 0x3c4a5c), fold = (p) => { const x = Math.abs(p[0]) - J.L_Calf[0], a = Math.atan2(x, p[2] - J.L_Calf[2]), k = ss(0.15, 0.02, Math.abs(p[1] - J.L_Calf[1])), b = ss(0.13, 0.01, Math.abs(p[1] - J.L_Foot[1] - 0.2)), h = ss(0.16, 0.02, Math.abs(p[1] - J.L_Thigh[1] + 0.03)) * ss(-0.02, 0.05, p[2]), w = n3(p[0] * 11, p[1] * 8, p[2] * 11); return fk * (0.0055 * k * rolls(p[1] * 44 + a * 0.9 + w * 2.4) + 0.006 * b * rolls(p[1] * 52 - a * 0.7 + w * 2.6) + 0.004 * h * rolls(p[1] * 34 + Math.abs(p[0]) * 40 + w * 2) + 0.0025 * (w - 0.5)); };
  const trous = (p) => smin(hipF(p), mir(leg)(p), 0.05) - fold(p);
  const bootTop = J.L_Foot[1] + (o.bootH ?? 0.16);
  const jointK = (p) => { const X = Math.abs(p[0]); let k = 0; for (const [q, w] of [[J.L_Forearm, 0.042], [J.L_Calf, 0.055]]) k = Math.max(k, ss(w, w - 0.004, Math.hypot(X - q[0], p[1] - q[1]))); return Math.max(k, X < 0.2 ? ss(0.036, 0.032, Math.abs(p[1] - waistY - 0.02)) : 0); };
  const mech = (p, c) => { if (jointK(p) > 0.5) return rgb(0x2a303c); const X = Math.abs(p[0]); if (p[2] > 0 && X < 0.2) { const d = Math.hypot(p[0], p[1] - chestY - 0.015); if (d < 0.044) return d > 0.033 ? rgb(0x2a303c) : mc([1, 1, 1], rgb(o.glow ?? 0x4ae4ff), ss(0.004, 0.026, d)); } if (X > 0.1 && X < 0.118 && p[1] > waistY + 0.03) return rgb(o.cuff ?? 0x2f6bff); return c; };
  const panels = (p) => { if (o.mech && jointK(p) > 0.5) return 0.003 * Math.sin((Math.abs(p[0]) * 0.6 - p[1]) * 330); return plates(p); };
  const plates = (p) => { const X = Math.abs(p[0]); return line(((p[1] * 9 + 40) % 1 - 0.5) / 9, 0.005, 0.0022) + (Math.hypot((((p[1] * 18 + 40.25) % 1) - 0.5) / 18, ((Math.atan2(X - J.L_Calf[0] * (p[1] < pel[1] ? 1 : 0), p[2]) * 1.27 + 9) % 1 - 0.5) * 0.08) < 0.0065 ? 0.0016 : 0); };
  const trDet = o.mech ? panels : (p) => { if (!fk) return 0; const X = Math.abs(p[0]), side = ss(0.004, 0.0075, 0.0075 - Math.abs(p[2] + 0.006)) * (X > J.L_Calf[0] ? 1 : 0), y0 = pel[1]; let d = X > J.L_Calf[0] + 0.02 ? line(p[2] + 0.006, 0.0035) : 0; if (p[2] > 0.02 && p[1] > y0 - 0.1) d += line(Math.hypot(X - 0.17, p[1] - y0 - 0.075) - 0.105, 0.0035) * (X > 0.07 ? 1 : 0) + (p[1] > y0 - 0.03 ? line(p[0] - 0.004, 0.003) : 0); if (p[2] < -0.03 && Math.abs(p[1] - y0 + 0.01) < 0.06 && Math.abs(X - 0.075) < 0.048) d += line(Math.max(Math.abs(X - 0.075) - 0.042, Math.abs(p[1] - y0 + 0.01) - 0.05 + Math.abs(X - 0.075) * 0.25), 0.0035, 0.0018); void side; return d; };
  if (!o.robe) add('trousers', (p) => smax(smax(trous(p), bootTop - 0.02 - p[1], 0.004), p[1] - (waistY + 0.02), 0.004), [[-0.3, 0.1, -0.22], [0.3, waistY + 0.04, 0.22]], o.mech ? (p) => mech(p, tr) : o.trouserPaint === 'patch' ? (p) => mc(tr, rgb(o.patch ?? 0x8a5a3c), ss(0.09, 0.08, Math.abs(p[1] - J.L_Calf[1] - 0.02)) * ss(0, 0.02, p[2])) : (p) => mc(tr, tr.map((v) => v * 0.8), ss(0.004, 0.001, Math.abs(p[2] + 0.006)) * (Math.abs(p[0]) > J.L_Calf[0] + 0.02 ? 0.6 : 0)), { bones: 'leg', mat: o.bodyMat ?? 0, det: trDet, stitch: 1 });
  else add('trousers', (p) => smax(trous(p), bootTop - 0.02 - p[1], 0.004), [[-0.3, 0.1, -0.22], [0.3, waistY + 0.04, 0.22]], (p) => tr, { bones: 'leg', mat: o.bodyMat ?? 0, det: trDet, stitch: 1 });
  const fo = J.L_Foot, to = J.L_Toe0, bs = (o.bootS ?? 1.0) * 1.12;
  const boot = U(0.035, cone([fo[0], fo[1] + 0.0, fo[2] - 0.004], [J.L_Calf[0], bootTop, J.L_Calf[2] - 0.014], 0.054 * bs + 0.006, 0.064 * legR + 0.016), ell([fo[0] + 0.004, 0.052, fo[2] - 0.016], [0.048 * bs, 0.052, 0.06 * bs]), ell([mix(fo[0], to[0], 0.75), 0.052, mix(fo[2], to[2], 0.62)], [0.052 * bs, 0.052, 0.1 * bs]), ell([to[0] + 0.004, 0.044, to[2] + 0.034], [0.05 * bs, 0.042, 0.058 * bs]));
  const bc = rgb(o.boots ?? 0x5a3c2a), bt = rgb(o.bootTrim ?? 0xc9794a), laces = (p) => (p[1] < 0.075 || p[1] > bootTop - 0.042 ? 0 : 1) * ss(0.0068, 0.0045, Math.abs(((p[1] * 32 + (Math.abs(p[0]) - fo[0]) * 9 + 9) % 1) - 0.5) / 32) * ss(0.02, 0.016, Math.abs(p[0] < 0 ? p[0] + fo[0] : p[0] - fo[0])) * ss(0.03, 0.05, p[2]) ;
  add('boots', mir((p) => smax(smax(boot(p) - 0.002 * Math.sin(p[1] * 110) * ss(0.12, 0.2, p[1]), p[1] - bootTop, 0.008), -p[1] + 0.002, 0.004)), [[-0.34, -0.01, -0.14], [0.34, bootTop + 0.02, 0.28]], (p) => (p[1] < 0.026 ? rgb(0x2a211d) : p[1] > bootTop - 0.034 ? bt : p[2] > to[2] - 0.004 + (p[1] - 0.05) * 0.5 ? mc(bc, [0, 0, 0], 0.22) : mc(bc, mc(bt, bc, 0.25), laces(p))), { bones: 'foot', mat: 2, stitch: 1, det: (p) => 0.003 * laces(p) + line(p[1] - bootTop + 0.036, 0.004) + (p[1] > 0.03 && p[2] < fo[2] - 0.01 ? line(Math.abs(p[0]) - fo[0], 0.003) : 0) + 0.0006 * n3(p[0] * 160, p[1] * 160, p[2] * 160) });
  add('soles', mir((p) => smax(smax(boot([p[0], Math.max(p[1], 0.045), p[2]]) - 0.007, p[1] - 0.028, 0.005), 0.001 - p[1], 0.003)), [[-0.34, -0.01, -0.16], [0.34, 0.04, 0.3]], o.sole ?? 0xd9c8a8, { bones: 'foot', uv: 0.8, keep: 1.6, det: (p) => line(p[1] - 0.017, 0.003, 0.002) });
  // ---- shirt and sleeves
  const shc = rgb(o.shirt ?? 0xf1e6d0), sh2 = rgb(o.shirt2 ?? 0x2f4a6b), sl = o.sleeve ?? 0.5;
  const sleeveCut = (p) => { if ((Math.abs(p[0]) < 0.21 && p[1] < chestY - 0.05) || (p[1] < pel[1] + 0.08 && Math.abs(p[0]) < 0.36)) return -0.3; const q = [Math.abs(p[0]), p[1], p[2]], a = sl <= 1 ? at(J.L_UpperArm, J.L_Forearm, sl) : at(J.L_Forearm, J.L_Hand, sl - 1), e = J.L_Hand, s = J.L_UpperArm, d = [e[0] - s[0], e[1] - s[1], e[2] - s[2]], L = len(...d); return ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / L; };
  const sleeveR = o.jacket ? 0.005 : o.sleeveR ?? 0.012, arms = mir(U(0.03, upArm, foArm)), crease = (p) => { const X = Math.abs(p[0]), w = n3(p[0] * 10, p[1] * 10, p[2] * 10), e = ss(0.12, 0.015, Math.hypot(X - J.L_Forearm[0], p[1] - J.L_Forearm[1])), wr = ss(0.1, 0.01, Math.hypot(X - J.L_Hand[0], p[1] - J.L_Hand[1])), along = X * 0.62 - p[1] * 0.68, pit = ss(0.12, 0.02, Math.hypot(X - 0.15, p[1] - chestY - 0.02)), ws = ss(0.13, 0.01, Math.abs(p[1] - waistY - 0.03)) * ss(0.26, 0.2, X); return fk * (0.0055 * e * rolls(along * 62 + p[2] * 14 + w * 2.6) + 0.004 * wr * rolls(along * 74 + w * 3) + 0.004 * pit * rolls(X * 46 + p[1] * 26 + w * 2) + 0.0045 * ws * rolls(p[1] * 46 + p[0] * 13 + w * 2.8) + 0.002 * (w - 0.5)); };
  const shirtF = (p) => smin(torso(p) - 0.009, arms(p) - sleeveR, 0.045) - crease(p);
  const neckHole = cone([0, neckY - 0.02, 0.006], [0, neckY + 0.12, 0.03], 0.066, 0.075);
  // a round badge sewn to the left arm: what they are, in a shape
  const bad = o.badge, BA = at(J.L_UpperArm, J.L_Forearm, 0.42), badge = (p) => { if (!bad || p[0] < BA[0] + 0.012) return null; const dx = (p[2] - BA[2]) / 0.034, dy = (p[1] - BA[1] - (p[0] - BA[0]) * 0.3) / 0.038, r = Math.hypot(dx, dy); if (r > 1) return null; if (r > 0.86) return rgb(bad.rim ?? 0xf4ead2); return (SHAPES[bad.s] ?? star)(dx * 1.45, dy * 1.45) ? rgb(bad.rim ?? 0xf4ead2) : rgb(bad.c); };
  const DIG = { 7: (x, y) => (y > 0.5 && y < 0.95 && Math.abs(x) < 0.62) || (y <= 0.55 && y > -0.95 && Math.abs(x - 0.34 + (0.55 - y) * 0.42) < 0.27) };
  const shirtPaint = (p) => { if (o.number && Math.abs(p[0]) < 0.12) { const u = (p[2] > 0 ? 1 : -1) * p[0] / 0.062, v = (p[1] - chestY + 0.045) / 0.072; if (DIG[o.number](u, v)) return rgb(0xffffff); if (DIG[o.number](u * 0.84, v * 0.88)) return sh2; } const bb = !o.jacket && sl > 0.45 && badge(p); if (bb) return bb; if (o.mech) return mech(p, shc); const cuff = sleeveCut(p) > -0.022 && Math.abs(p[0]) > 0.2; if (cuff) return rgb(o.cuff ?? o.shirt2 ?? 0x2f4a6b); if (o.shirtPaint === 'stripe') { const u = Math.abs(p[0]) > 0.215 ? sleeveCut(p) : p[1]; return mc(shc, sh2, ss(0.2, 0.3, Math.abs((((u * 19) % 1) + 1) % 1 - 0.5) )); } if (o.shirtPaint === 'yoke') return mc(shc, sh2, ss(chestY + 0.05, chestY + 0.06, p[1] + Math.abs(p[0]) * 0.12)); return shc; };
  if (!o.extra?.includes('snowball')) add('shirt', (p) => smax(smax(smax(shirtF(p), sleeveCut(p), 0.005), (o.robe ? pel[1] + 0.05 : pel[1] + 0.055) - p[1], 0.005), -neckHole(p), 0.006), [[-0.62, pel[1] - 0.02, -0.2], [0.62, neckY + 0.05, 0.22]], shirtPaint, { bones: 'upper', mat: o.bodyMat ?? 0, stitch: o.shirtPaint === 'stripe' || o.plain ? 0 : 1, det: o.bodyMat === 3 ? panels : o.plain ? undefined : (p) => { const X = Math.abs(p[0]), cu = sleeveCut(p); return (X > 0.2 && cu > -0.03 ? 0.0011 * Math.sin(Math.atan2(p[1] - J.L_Hand[1], p[2]) * 34) : 0) + line(Math.hypot(X - 0.02, p[1] - chestY - 0.03) - 0.165 + (p[2] < 0 ? 0.004 : 0), 0.0032) * (X > 0.1 ? 1 : 0) + (p[2] > 0 && X < 0.03 && !o.shirtPaint ? line(X - 0.017, 0.003) : 0); } });
  if (sl < 2) add('arms', (p) => smax(arms(p), -(sleeveCut(p) + 0.03), 0.004), [[-0.7, J.L_Hand[1] - 0.04, -0.12], [0.7, J.L_UpperArm[1] + 0.06, 0.16]], o.armPaint === 'wrap' ? (p) => mc(rgb(0xe4d6ba), rgb(0xb9a888), ss(0.35, 0.45, Math.abs((((sleeveCut(p) * 34 + p[2] * 8) % 1) + 1) % 1 - 0.5))) : o.armPaint === 'twig' ? (p) => mc(rgb(0x7a5236), rgb(0x4f3422), 0.5 + 0.5 * Math.sin(Math.atan2(p[1] - J.L_Forearm[1], p[2]) * 9 + p[0] * 50)) : o.armPaint === 'bone' ? (p) => mc(skin, rgb(0x6a5f4c), 0.75 * ss(0.03, 0.014, Math.hypot(Math.abs(p[0]) - J.L_Forearm[0], p[1] - J.L_Forearm[1])) + 0.3 * n3(p[0] * 40, p[1] * 40, p[2] * 40)) : (p) => (o.tattoo && p[0] > 0 && star((p[2] - 0.004) / 0.03, (p[1] - at(J.L_UpperArm, J.L_Forearm, 0.55)[1]) / 0.034) && p[0] > at(J.L_UpperArm, J.L_Forearm, 0.55)[0] ? mc(skin, rgb(0x1c2a4a), 0.65) : skin), { mat: o.armPaint ? 0 : 1, bones: 'upper' });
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
    const c = rgb(jk.c), c2 = rgb(jk.trim ?? jk.c), hem = jk.hem ?? pel[1] + 0.03, off = jk.off ?? 0.021, jsl = jk.sleeve ?? 1.9, flare = jk.flare ?? 0.25;
    const armC = (p) => { if (Math.abs(p[0]) < 0.2 || (p[1] < pel[1] && Math.abs(p[0]) < 0.36)) return -0.3; const q = [Math.abs(p[0]), p[1], p[2]], a = jsl <= 1 ? at(J.L_UpperArm, J.L_Forearm, jsl) : at(J.L_Forearm, J.L_Hand, jsl - 1), s = J.L_UpperArm, e = J.L_Hand, d = [e[0] - s[0], e[1] - s[1], e[2] - s[2]]; return ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / len(...d); };
    const skirt = (p) => { const t = cl((waistY - p[1]) / 0.6, 0, 1.2), rx = (F ? 0.156 : 0.166) * st + t * flare * 0.42, rz = 0.13 * st + t * flare * 0.42 + 0.009 * Math.sin(Math.atan2(p[0], p[2]) * 9 + 1) * t; return (Math.hypot(p[0] / rx, p[2] / rz) - 1) * Math.min(rx, rz); };
    const body = (p) => { let d = smin(torso(p) - off, arms(p) - 0.017, 0.045) - crease(p) * 1.25; if (hem < pel[1]) d = smin(d, smax(skirt(p), p[1] - waistY - 0.03, 0.05), 0.05); return d; };
    const open = jk.open ?? 0.05;
    const front = (p) => (p[2] < 0 ? 9 : Math.abs(p[0] - (jk.side ?? 0)) - open * (hem < pel[1] ? mix(1, 1.8, cl((waistY - p[1]) * 2)) : 1) - Math.max(0, p[1] - chestY) * 0.35);
    const split = (p) => (p[2] > 0 || p[1] > pel[1] - 0.05 ? 9 : Math.abs(p[0]) - 0.008 - (pel[1] - p[1]) * 0.05);
    const J1 = (p) => { let d = Math.abs(body(p) + 0.006) - 0.0135; d = smax(d, hem - p[1], 0.006); d = smax(d, armC(p), 0.006); d = smax(d, p[1] - neckY - 0.015 , 0.01); d = smax(d, -neckHole(p) - 0.004, 0.006); if (open > 0) d = smax(d, -front(p), 0.008); if (hem < pel[1] - 0.1) d = smax(d, -split(p), 0.006); return d; };
    add('jacket', J1, [[-0.68, hem - 0.02, -0.34], [0.68, neckY + 0.04, 0.34]], (p) => { const a = armC(p); if (Math.abs(p[0]) > 0.22 && a > -0.045) return c2; if (p[1] < hem + 0.028) return c2; if (jk.band && Math.abs(p[0]) > 0.2 && Math.abs(a + 0.2) < 0.02) return rgb(jk.band); if (open > 0 && p[2] > 0 && front(p) < 0.018) return c2; if (jk.yoke && p[1] > chestY + 0.045) return rgb(jk.yoke); const bd = badge(p); if (bd) return bd; return c; }, { bones: hem < pel[1] - 0.1 ? 'coat' : 'upper', h: 0.0105, stitch: 1, det: (p) => { const X = Math.abs(p[0]), a = armC(p); let d = line(Math.hypot(X - 0.02, p[1] - chestY - 0.03) - 0.178, 0.0036, 0.0018) * (X > 0.1 ? 1 : 0) + (p[2] < 0 ? line(p[0], 0.0034) : 0); if (p[2] > 0 && p[1] < waistY + 0.06) { const px2 = X - 0.115, py = p[1] - waistY + (hem < pel[1] ? 0.09 : -0.0); if (Math.abs(px2) < 0.058 && Math.abs(py) < 0.062) d += Math.max(Math.abs(px2) - 0.045, Math.abs(py - 0.03) - 0.017 - (0.045 - Math.abs(px2)) * 0.18) < 0 ? 0.0032 : line(Math.max(Math.abs(px2) - 0.045, Math.abs(py) - 0.048), 0.0035, 0.0018); } if (X > 0.2 && Math.abs(a + 0.056) < 0.006) d -= 0.0012; return d; } });
    // the collar
    const col = torus([0, neckY - 0.012, -0.006], 0.082, 0.019, jk.collar ?? 1.5, 0.32);
    add('collar', (p) => (open > 0 ? smax(col(p), -(p[2] < 0 ? 9 : Math.abs(p[0]) - 0.03), 0.01) : col(p)), [[-0.14, neckY - 0.09, -0.13], [0.14, neckY + 0.08, 0.13]], jk.collarC ?? jk.trim ?? jk.c, { bones: 'neck' });
    if (jk.buttons) for (const s of jk.double ? [-1, 1] : [1]) for (let n = 0; n < 4; n++) { const y = chestY + 0.03 - n * 0.085, x = s * (jk.double ? 0.062 : 0.02), z = march(body, [x, y, 0.4]); add('btn' + s + n, ell([x, y, z + 0.008], [0.0135, 0.0135, 0.007]), [[x - 0.03, y - 0.03, z - 0.02], [x + 0.03, y + 0.03, z + 0.03]], jk.buttons, { h: 0.0045, mat: 3, bones: 'upper' }); }
    if (jk.pockets) for (const s of [-1, 1]) { const y = waistY - 0.02, x = s * 0.1, z = march(body, [x, y, 0.4]); add('pkt' + s, rbox([x, y, z + 0.002], [0.045, 0.045, 0.013], 0.01, [0, s * 0.35, 0]), [[x - 0.08, y - 0.08, z - 0.05], [x + 0.08, y + 0.08, z + 0.05]], jk.pockets, { bones: 'upper' }); }
    outer = (p) => Math.min(under(p), smax(body(p) - 0.0075, hem - p[1], 0.01));
  }
  if (o.extra?.includes('vest')) { const u0 = outer; outer = (p) => Math.min(u0(p), smax(torso(p) - 0.0285, Math.max(pel[1] + 0.02 - p[1], Math.abs(p[0]) - 0.165), 0.008)); }
  const bare = outer, apronB = (p) => Math.max(Math.abs(p[0]) - (p[1] > chestY - 0.05 ? 0.085 : 0.15), p[1] - chestY - 0.055, J.L_Calf[1] + 0.12 - p[1]);
  if (o.apron) outer = (p) => Math.min(bare(p), smax(smax(bare(p) - 0.026, apronB(p), 0.012), -p[2] - 0.01, 0.01));
  // march in from the front to find the surface (for things that sit on it)
  function march(f, p, d = [0, 0, -1]) { const q = [...p]; for (let i = 0; i < 80; i++) { const v = f(q); if (v < 0.0008) break; for (let a = 0; a < 3; a++) q[a] += d[a] * v * 0.8; } return q[2]; }
  if (o.belt) { const y = pel[1] + 0.075; add('belt', (p) => smax(Math.abs(outer(p) - 0.0115) - 0.0085, Math.abs(p[1] - y - 0.012 * Math.sin(p[0] * 5)) - 0.022, 0.005), [[-0.26, y - 0.05, -0.24], [0.26, y + 0.05, 0.24]], o.belt, { mat: 2, bones: 'upper', det: (p) => line(Math.abs(p[1] - y - 0.012 * Math.sin(p[0] * 5)) - 0.0165, 0.0026, 0.001) + (Math.hypot((((p[0] * 32 + 9) % 1) - 0.5) / 32, p[1] - y - 0.012 * Math.sin(p[0] * 5)) < 0.0035 ? -0.002 : 0) }); const z = march(outer, [0, y, 0.4]); add('buckle', sub(rbox([0, y, z + 0.018], [0.034, 0.026, 0.008], 0.006), rbox([0, y, z + 0.02], [0.02, 0.013, 0.03], 0.003), 0.002), [[-0.06, y - 0.05, z - 0.02], [0.06, y + 0.05, z + 0.05]], o.buckle ?? 0xd99a5a, { h: 0.005, mat: 3, bones: 'upper' });
    for (const s of o.pouches ?? []) { const x = Math.sin(s) * 0.175 * st, zz = Math.cos(s) * 0.14 * st; add('pouch' + s, U(0.006, rbox([x, y - 0.03, zz], [0.036, 0.042, 0.025], 0.012, [0, s, 0]), rbox([x * 1.04, y - 0.008, zz * 1.04], [0.038, 0.02, 0.027], 0.01, [0, s, 0])), [[x - 0.08, y - 0.1, zz - 0.08], [x + 0.08, y + 0.05, zz + 0.08]], o.pouch ?? 0x8a5a3c, { mat: 2, bones: 'hip' }); } }
  if (o.strap) { const N = [0.62, 0.78], y0 = chestY - 0.02; for (const s of o.strap2 ? [1, -1] : [1]) add('strap' + s, (p) => smax(smax(Math.abs(outer(p) - 0.0125) - 0.0075, Math.abs(p[0] * N[0] * s + (p[1] - y0) * N[1]) - 0.018, 0.004), Math.max(pel[1] + 0.07 - p[1], Math.abs(p[0]) - 0.19), 0.004), [[-0.24, pel[1] + 0.04, -0.24], [0.24, neckY + 0.05, 0.26]], o.strap, { mat: 2, bones: 'upper' }); }
  if (o.scarf) { const c = rgb(o.scarf), c2 = rgb(o.scarf2 ?? o.scarf); add('scarf', (p) => U(0.02, torus([0, neckY + 0.0, 0.004], 0.083, 0.032, 1, 0.22, 1.05), torus([0.004, neckY - 0.03, 0.018], 0.096, 0.028, 1, 0.36, 1.1))(p) - 0.004 * Math.sin(Math.atan2(p[0], p[2]) * 7 + p[1] * 60), [[-0.17, neckY - 0.12, -0.15], [0.17, neckY + 0.09, 0.18]], (p) => mc(c, c2, ss(0.3, 0.4, Math.abs((((Math.atan2(p[0], p[2]) * 1.9) % 1) + 1) % 1 - 0.5))), { bones: 'neck' }); const z = march(outer, [0.05, chestY - 0.02, 0.4]); add('scarftail', U(0.012, cone([0.045, neckY - 0.05, 0.115], [0.065, chestY - 0.02, z + 0.022], 0.026, 0.024), rbox([0.072, chestY - 0.075, z + 0.018], [0.036, 0.055, 0.011], 0.009, [0.1, 0, 0.1])), [[0, chestY - 0.16, 0.03], [0.15, neckY, 0.28]], (p) => (p[1] < chestY - 0.1 ? c2 : c), { bones: 'chest' }); }
  if (o.apron) { const c = rgb(o.apron); add('apron', (p) => smax(smax(Math.abs(bare(p) - 0.018) - 0.008, apronB(p), 0.012), -p[2] - 0.01, 0.01), [[-0.22, J.L_Calf[1] + 0.08, -0.05], [0.22, chestY + 0.08, 0.28]], (p) => (Math.abs(p[0]) > 0.135 || (p[1] > chestY + 0.035) ? c.map((v) => v * 1.25) : c), { mat: 2, bones: 'coat', stitch: 1, det: (p) => line(Math.max(Math.abs(p[0]) - 0.075, Math.abs(p[1] - waistY + 0.0) - 0.045), 0.0036, 0.002) + (Math.abs(p[0]) < 0.075 && Math.abs(p[1] - waistY) < 0.045 ? 0.002 : 0) }); }
  if (o.cape) { const c = rgb(o.cape), c2 = rgb(o.cape2 ?? o.cape); const cf = (p) => { const t = cl((neckY + 0.01 - p[1]) / 0.55, 0, 1.3), rx = 0.085 + Math.sqrt(t) * 0.2 * (F ? 0.92 : 1.05), rz = 0.085 + Math.sqrt(t) * 0.125, a = Math.atan2(p[0], p[2]); return (Math.hypot(p[0] / rx, (p[2] + 0.01) / rz) - 1) * Math.min(rx, rz) * 0.8 - 0.007 * Math.sin(a * 11 + n3(a * 2, t * 3, 1) * 3) * t; }; const hem = o.capeHem ?? chestY - 0.16; add('cape', (p) => smax(smax(smax(Math.abs(cf(p)) - 0.0075, hem + 0.025 * Math.sin(Math.atan2(p[0], p[2]) * 6) - p[1], 0.006), p[1] - neckY - 0.01, 0.008), -(p[2] < 0 ? 9 : Math.abs(p[0]) - 0.012 - Math.max(0, neckY - p[1]) * 0.42), 0.006), [[-0.4, hem - 0.05, -0.32], [0.4, neckY + 0.03, 0.34]], (p) => (p[1] < hem + 0.045 ? c2 : c), { bones: 'cape', stitch: 1, uv: 0.8 }); add('clasp', ell([0, neckY - 0.035, 0.105], [0.022, 0.022, 0.012]), [[-0.05, neckY - 0.08, 0.05], [0.05, neckY, 0.15]], o.clasp ?? 0xd99a5a, { h: 0.005, mat: 3, bones: 'neck' }); }
  if (o.pads) for (const s of [1]) add('pads', mir(and(ell(at(J.L_UpperArm, J.L_Forearm, 0.12).map((v, i) => v + [0.012, 0.012, 0][i]), [0.095, 0.085, 0.092].map((v) => v * (jk ? 1.24 : 1.05))), (p) => 0.028 - (p[0] - J.L_UpperArm[0]) * 0.8 - (p[1] - J.L_UpperArm[1]) * 0.8, 0.008)), [[-0.42, J.L_UpperArm[1] - 0.14, -0.14], [0.42, J.L_UpperArm[1] + 0.14, 0.12]], o.pads, { mat: 3, bones: 'shoulder' });
  if (o.knee) add('knee', mir(and(ell([J.L_Calf[0], J.L_Calf[1] + 0.015, J.L_Calf[2] + 0.028], [0.082, 0.095, 0.092]), (p) => J.L_Calf[2] + 0.035 - p[2], 0.006)), [[-0.26, J.L_Calf[1] - 0.12, 0], [0.26, J.L_Calf[1] + 0.14, 0.16]], o.knee, { mat: 3, bones: 'knee' });
  // ---- a backpack: a soft box, a lid, a pocket, and a roll strapped under it
  if (!o.noPack) { const z = -0.178 * (o.stout ? 1.14 : 1) - (jk ? 0.018 : 0), y = chestY - 0.035, k = rgb(o.kite ?? 0xe98a4d), k2 = rgb(o.kite2 ?? 0xf4ead2), dk = k.map((v) => v * 0.7), B0 = [[-0.18, y - 0.22, z - 0.13], [0.18, y + 0.2, z + 0.09]];
    add('pack', U(0.014, rbox([0, y, z - 0.008], [0.112, 0.128, 0.05], 0.034), rbox([0, y - 0.052, z - 0.062], [0.078, 0.06, 0.02], 0.016)), B0, (p) => (p[2] < z - 0.055 && Math.abs(p[1] - y + 0.0) < 0.008 ? k2 : p[2] < z - 0.055 && p[1] < y ? dk : k), { bones: 'pack', stitch: 1, h: 0.0095, det: (p) => line(Math.abs(p[0]) - 0.085, 0.0036) + line(p[1] - y - 0.04, 0.0036) });
    add('packlid', rbox([0, y + 0.118, z - 0.012], [0.118, 0.03, 0.058], 0.024), B0, () => k2, { bones: 'pack', stitch: 1, h: 0.0085 });
    add('packclip', mir(U(0.003, rbox([0.052, y + 0.062, z - 0.066], [0.0105, 0.05, 0.005], 0.003), rbox([0.052, y + 0.03, z - 0.07], [0.016, 0.011, 0.006], 0.003))), B0, 0x23272f, { bones: 'pack', mat: 2, h: 0.0062 });
    add('packroll', cone([-0.115, y - 0.158, z - 0.012], [0.115, y - 0.158, z - 0.012], 0.036, 0.036), B0, (p) => (Math.abs(Math.abs(p[0]) - 0.06) < 0.01 ? rgb(0x23272f) : Math.abs(p[0]) > 0.112 ? dk : k2), { bones: 'pack', h: 0.0085 });
  }

  // ------------------------------------------------------------------ the head
  const hs = (o.headS ?? (F ? 1.18 : 1.16)) * 1.25, H0 = J.Head, L = (x, y, z) => [x * hs, H0[1] + y * hs, H0[2] + z * hs], R = (...r) => r.map((v) => v * hs), hb = (a, c) => [L(...a), L(...c)];
  const O2 = J.Head[1], nk = cone([0, neckY - 0.045, -0.012], L(0, 0.03, -0.008), F ? 0.047 : 0.058 * (o.stout ? 1.15 : 1), F ? 0.044 : 0.056);
  const yy = (p) => (p[1] - H0[1]) / hs, zz = (p) => (p[2] - H0[2]) / hs;
  if (o.head === 'pumpkin') {
    // hollowed out, carved, and lit from inside
    const C = rgb(o.headC ?? 0xf0821e), D = C.map((v, k) => v * [0.72, 0.5, 0.4][k]), rib = (p) => Math.abs(Math.cos(Math.atan2(p[0], p[2] - H0[2]) * 5)) ** 7;
    const ball = (p) => ell(L(0, 0.118, 0), R(0.15, 0.124, 0.144))(p) + 0.011 * hs * rib(p) * ss(0.02, 0.05, Math.hypot(p[0], p[2] - H0[2]) / hs);
    const cut = (p) => { const x = p[0] / hs, X = Math.abs(x), y = yy(p); if (zz(p) < 0.02) return 1; const eye = Math.max(0.126 - y, Math.abs(X - 0.052) * 0.85 + (y - 0.126) * 0.55 - 0.027 + (X - 0.052) * 0.25), nose = Math.max(0.098 - y, X * 0.9 + (y - 0.098) * 0.5 - 0.0095), zig = 0.0075 * (4 * Math.abs((((x * 17 + 0.25) % 1) + 1) % 1 - 0.5) - 1), mouth = Math.max(Math.abs(y - 0.056 - 4.6 * x * x - zig) - 0.0155 * Math.sqrt(Math.max(0, 1 - (x / 0.096) ** 2)), X - 0.092); return hs * Math.min(eye, nose, mouth); };
    add('neck', nk, [[-0.1, neckY - 0.1, -0.1], [0.1, H0[1] + 0.08, 0.1]], 0x3f6a34, { bones: 'neck' });
    add('head', (p) => smax(ball(p), -cut(p), 0.004), hb([-0.18, -0.03, -0.18], [0.18, 0.27, 0.18]), (p) => (cut(p) < 0.006 ? rgb(0xffc45a) : mc(C, D, rib(p) * 0.8 + 0.5 * ss(0.05, 0.0, yy(p)))), { bones: 'head', h: 0.0075, uv: 1.7, keep: 1.6 });
    add('glowin', ell(L(0, 0.11, 0.012), R(0.128, 0.1, 0.112)), hb([-0.16, 0, -0.14], [0.16, 0.24, 0.15]), (p) => mc(rgb(0xff8a1e), rgb(0xffe27a), ss(0.14, 0.02, Math.hypot(p[0] / hs, yy(p) - 0.1))), { bones: 'head', mat: 4, h: 0.011 });
    add('stem', U(0.01, cone(L(0, 0.225, 0), L(0.008, 0.275, -0.01), 0.026 * hs, 0.015 * hs), cone(L(0.008, 0.275, -0.01), L(0.035, 0.305, -0.022), 0.015 * hs, 0.013 * hs)), hb([-0.05, 0.2, -0.07], [0.08, 0.34, 0.05]), (p) => mc(rgb(0x4f8a34), rgb(0x3a6a28), 0.5 + 0.5 * Math.sin(Math.atan2(p[0], p[2] - H0[2]) * 8)), { bones: 'head', h: 0.0065 });
    add('leafs', mir(ell(L(0.04, 0.238, 0.012), R(0.042, 0.008, 0.026))), hb([-0.1, 0.2, -0.04], [0.1, 0.27, 0.06]), 0x6fb23e, { bones: 'head', h: 0.006 });
  } else if (o.head === 'bunny') {
    // a mascot's head: plush, long ears, and eyes like buttons
    const C = rgb(o.headC ?? 0xffffff), C2 = rgb(o.headC2 ?? 0xf7b4cc), ear = (k) => mir(U(0.02, cone(L(0.05, 0.2, -0.012), L(0.07, 0.31, -0.02), 0.024 * hs * k, 0.034 * hs * k), cone(L(0.07, 0.31, -0.02), L(0.088, 0.4, -0.008), 0.034 * hs * k, 0.018 * hs * k)));
    const ball = U(0.04, ell(L(0, 0.118, 0), R(0.138, 0.126, 0.13)), mir(ell(L(0.055, 0.075, 0.07), R(0.05, 0.042, 0.05))), cone([0, neckY - 0.06, -0.01], L(0, 0.05, 0), 0.085, 0.09 * hs)), muzz = ell(L(0, 0.073, 0.108), R(0.046, 0.032, 0.032));
    add('head', U(0.014, ball, muzz), [[-0.24, neckY - 0.13, -0.2], [0.24, H0[1] + 0.33, 0.24]], (p) => { const x = Math.abs(p[0]) / hs, y = yy(p); if (muzz(p) < 0.006) return [1, 0.97, 0.95]; if (zz(p) > 0.03 && Math.hypot((x - 0.088) / 1.2, y - 0.082) < 0.017) return mc(C, rgb(0xff8fb0), 0.7); return C; }, { bones: 'headneck', h: 0.0105, uv: 1.4, keep: 1.5, det: (p) => 0.0011 * n3(p[0] * 170, p[1] * 170, p[2] * 170) });
    add('ears', ear(1), hb([-0.17, 0.18, -0.1], [0.17, 0.46, 0.08]), (p) => (zz(p) > -0.006 + 0.0 && ear(0.62)([p[0], p[1], p[2] - 0.02 * hs]) < 0.0 ? C2 : C), { bones: 'head', h: 0.0085, det: (p) => 0.001 * n3(p[0] * 170, p[1] * 170, p[2] * 170) });
    add('nose', ell(L(0, 0.092, 0.142), R(0.015, 0.0105, 0.009)), hb([-0.03, 0.07, 0.12], [0.03, 0.115, 0.17]), 0xf2668f, { bones: 'head', mat: 2, h: 0.005 });
    add('teeth', mir(rbox(L(0.0075, 0.043, 0.128), R(0.0068, 0.0125, 0.005), 0.003)), hb([-0.03, 0.02, 0.1], [0.03, 0.07, 0.15]), 0xffffff, { bones: 'head', h: 0.0042 });
    for (const s of [-1, 1]) eyeball(L(s * 0.052, 0.135, 0.104), 0.0265 * hs, o.eyes ?? 0x2a1c3a, 0x2a1c3a, [s * 0.25, 0], 0.9);
  } else if (o.head === 'astro') {
    // a big round helmet and a gold visor
    const W = rgb(o.shell ?? 0xf4f6fa), T = rgb(o.hatTrim ?? 0xff6a2a), ball = ell(L(0, 0.122, -0.008), R(0.15, 0.148, 0.148)), vis = ell(L(0, 0.118, 0.05), R(0.116, 0.092, 0.108));
    add('neck', U(0.01, nk, torus(L(0, -0.02, 0), 0.105 * hs, 0.022 * hs)), [[-0.22, neckY - 0.12, -0.22], [0.22, H0[1] + 0.06, 0.22]], 0xbfc6d2, { mat: 3, bones: 'neck', h: 0.009 });
    add('helm', sub(ball, ell(L(0, 0.118, 0.1), R(0.108, 0.084, 0.08)), 0.008), hb([-0.18, -0.04, -0.18], [0.18, 0.3, 0.18]), (p) => (Math.abs(p[0]) / hs < 0.014 && zz(p) < 0.11 && yy(p) > 0.1 ? T : W), { mat: 2, bones: 'head', h: 0.0095, uv: 1.3, det: (p) => line(zz(p) + 0.035, 0.005, 0.0018) });
    add('visor', vis, hb([-0.14, 0.0, -0.02], [0.14, 0.24, 0.18]), (p) => { const x = p[0] / hs, y = yy(p) - 0.118; if (Math.abs(x + y * 0.8 + 0.045) < 0.013 || Math.abs(x + y * 0.8 + 0.018) < 0.005) return [1, 0.97, 0.85]; return mc(rgb(o.visorLo ?? 0xb5541a), rgb(o.visor ?? 0xffb52e), ss(-0.07, 0.07, y)); }, { mat: 5, bones: 'head', h: 0.0085, uv: 1.8 });
    add('rim', (p) => { const a = (p[0] / hs) / 0.112, b = (yy(p) - 0.118) / 0.088, r = Math.hypot(a, b); return smax(Math.abs(r - 1) * 0.095 * hs - 0.0085 * hs, Math.abs(ball(p)) - 0.011 * hs, 0.004); }, hb([-0.15, 0.0, 0.02], [0.15, 0.24, 0.17]), T, { mat: 2, bones: 'head', h: 0.0068 });
    add('pods', mir(U(0.006, cone(L(0.14, 0.118, -0.012), L(0.166, 0.118, -0.012), 0.044 * hs, 0.036 * hs), cone(L(0.155, 0.15, -0.012), L(0.158, 0.26, -0.03), 0.007 * hs, 0.004 * hs))), hb([-0.21, 0.05, -0.08], [0.21, 0.3, 0.06]), T, { mat: 2, bones: 'head', h: 0.007 });
    add('tip', mir(ell(L(0.158, 0.266, -0.031), R(0.011, 0.011, 0.011))), hb([-0.19, 0.24, -0.06], [0.19, 0.29, 0.0]), 0x58e6ff, { mat: 4, bones: 'head', h: 0.005 });
  } else if (o.head === 'knight') {
    // a great helm: a slit to see by, a cross of gold, and a plume
    const S = rgb(o.shell ?? 0xaeb9c6), T = rgb(o.hatTrim ?? 0xf2b63a), can = (p) => { const x = p[0] / hs, y = yy(p), z = zz(p) + 0.006, r = Math.hypot(x, z * 0.94) + 0.012 * Math.max(0, z) * 2; return hs * smax(r - 0.118 - 0.012 * ss(0.2, 0.0, y), Math.abs(y - 0.11) - 0.118 + 0.16 * r * r * (y > 0.11 ? 4 : 0.4), 0.024); };
    const slit = (p) => hs * Math.max(Math.abs(yy(p) - 0.128) - 0.0105, Math.abs(p[0]) / hs - 0.082, 0.03 - zz(p));
    add('neck', nk, [[-0.1, neckY - 0.1, -0.1], [0.1, H0[1] + 0.08, 0.1]], 0x2c3038, { bones: 'neck' });
    add('helm', (p) => smax(can(p), -Math.max(slit(p), -can(p) - 0.03), 0.004), hb([-0.16, -0.05, -0.17], [0.16, 0.27, 0.17]), (p) => { const x = Math.abs(p[0]) / hs, y = yy(p), z = zz(p); if (slit(p) < 0.003) return rgb(0x0c0e14); if (z > 0 && (x < 0.011 || Math.abs(y - 0.128) < 0.022) ) return T; if (z > 0.02 && y < 0.09 && y > 0.02 && x > 0.025 && x < 0.075 && Math.hypot(((x * 62) % 1) - 0.5, ((y * 62) % 1) - 0.5) < 0.26) return rgb(0x1c2028); return S; }, { mat: 3, bones: 'head', h: 0.0078, uv: 1.7, det: (p) => line(yy(p) - 0.2, 0.006, 0.002) + line(yy(p) + 0.0, 0.006, 0.002) });
    for (const s of [-1, 1]) add('spark' + s, ell(L(s * 0.036, 0.128, 0.094), R(0.014, 0.008, 0.007)), hb([s * 0.036 - 0.025, 0.11, 0.07], [s * 0.036 + 0.025, 0.15, 0.12]), o.glow ?? 0x7ae8ff, { h: 0.0045, mat: 4, bones: 'head' });
    add('plume', (p) => U(0.03, ...[0, 1, 2, 3, 4].map((n) => ell(L(0, 0.262 + 0.03 * Math.sin(n * 0.9) - n * 0.012, 0.03 - n * 0.045), R(0.02, 0.046 - n * 0.003, 0.04))))(p) + 0.003 * Math.sin(p[2] * 130 + p[1] * 70), hb([-0.05, 0.16, -0.24], [0.05, 0.37, 0.1]), (p) => mc(rgb(o.feather ?? 0xe0343c), rgb(o.feather ?? 0xe0343c).map((v) => v * 0.7), 0.5 + 0.5 * Math.sin(p[2] * 130 + p[1] * 70)), { bones: 'head', h: 0.0085 });
  } else if (o.head === 'alien') {
    // all forehead and eyes
    const C = rgb(o.headC ?? 0x7bd14a), D = C.map((v) => v * 0.72), body = U(0.05, ell(L(0, 0.158, -0.008), R(0.142, 0.118, 0.138)), ell(L(0, 0.07, 0.03), R(0.072, 0.07, 0.07)), nk);
    add('head', body, [[-0.24, neckY - 0.12, -0.24], [0.24, H0[1] + 0.38, 0.24]], (p) => { const x = Math.abs(p[0]) / hs, y = yy(p), z = zz(p); if (z > 0.05 && Math.abs(y - 0.036 - 3 * x * x) < 0.0026 && x < 0.026) return rgb(0x2a4a1c); if (z > 0.05 && Math.hypot(x - 0.008, (y - 0.066) * 0.7) < 0.0034) return rgb(0x3a5a24); if (n3(p[0] * 30 + 7, p[1] * 30, p[2] * 30) > 0.8 && y > 0.17) return D; return mc(C, D, ss(0.06, -0.02, y)); }, { mat: 1, bones: 'headneck', h: 0.0095, uv: 1.5, keep: 1.4 });
    for (const s of [-1, 1]) add('eye' + s, (p) => { const q = [p[0] - s * 0.056 * hs, p[1] - H0[1] - 0.122 * hs, p[2] - H0[2] - 0.098 * hs], c = Math.cos(0.5 * s), d = Math.sin(0.5 * s); return ell([0, 0, 0], R(0.041, 0.026, 0.026))([q[0] * c + q[1] * d, -q[0] * d + q[1] * c, q[2] + q[0] * s * 0.3]); }, hb([s * 0.056 - 0.055, 0.07, 0.05], [s * 0.056 + 0.055, 0.18, 0.14]), (p) => (Math.hypot(p[0] / hs - s * 0.056 + 0.014, yy(p) - 0.137) < 0.0085 ? [1, 1, 1] : Math.hypot(p[0] / hs - s * 0.056 - 0.012, yy(p) - 0.108) < 0.004 ? [0.8, 0.9, 1] : rgb(0x0c0a18)), { mat: 5, bones: 'head', h: 0.006, uv: 2.4, keep: 2 });
    add('feelers', mir(U(0.004, cone(L(0.05, 0.255, -0.01), L(0.07, 0.32, 0.0), 0.0085 * hs, 0.006 * hs), cone(L(0.07, 0.32, 0.0), L(0.085, 0.35, 0.03), 0.006 * hs, 0.005 * hs))), hb([-0.12, 0.23, -0.04], [0.12, 0.38, 0.06]), D, { mat: 1, bones: 'head', h: 0.0055 });
    add('bobs', mir(ell(L(0.086, 0.356, 0.034), R(0.018, 0.018, 0.018))), hb([-0.12, 0.33, 0.0], [0.12, 0.385, 0.07]), o.glow ?? 0xc8ff5a, { mat: 4, bones: 'head', h: 0.005 });
  } else if (o.head === 'hen') {
    // a farmyard bird with rank
    const W = rgb(o.headC ?? 0xffffff), hd = U(0.055, ell(L(0, 0.125, -0.004), R(0.116, 0.128, 0.118)), cone([0, neckY - 0.06, -0.01], L(0, 0.06, -0.004), 0.098, 0.1 * hs)), red = rgb(o.comb ?? 0xe0303a);
    add('head', hd, [[-0.24, neckY - 0.2, -0.24], [0.24, H0[1] + 0.36, 0.24]], (p) => mc(W, W.map((v) => v * 0.86), ss(H0[1], neckY - 0.12, p[1])), { bones: 'headneck', h: 0.0105, uv: 1.5, keep: 1.5, det: (p) => { const a = Math.atan2(p[0], p[2]) * 5.5, row = p[1] * 34, k = Math.floor(row), u = ((a + (k & 1) * 0.5) % 1 + 1) % 1 - 0.5; return -0.0018 * ss(0.16, 0.02, Math.abs(row - k - 1.4 * u * u - 0.12)); } });
    add('comb', U(0.012, ...[[0.058, 0.262, 0.03], [0.02, 0.285, 0.036], [-0.022, 0.288, 0.036], [-0.06, 0.268, 0.03]].map(([z, y, r]) => ell(L(0, y, z), R(0.0135, r, 0.024)))), hb([-0.03, 0.2, -0.11], [0.03, 0.35, 0.11]), () => red, { bones: 'head', mat: 2, h: 0.0068 });
    add('wattle', mir(ell(L(0.017, 0.032, 0.112), R(0.0135, 0.03, 0.0125))), hb([-0.05, -0.01, 0.07], [0.05, 0.075, 0.15]), () => red, { bones: 'head', mat: 2, h: 0.006 });
    add('beak', U(0.006, cone(L(0, 0.104, 0.1), L(0, 0.088, 0.178), 0.034 * hs, 0.006 * hs), cone(L(0, 0.078, 0.1), L(0, 0.07, 0.148), 0.022 * hs, 0.006 * hs)), hb([-0.06, 0.03, 0.06], [0.06, 0.16, 0.21]), (p) => (Math.abs(yy(p) - 0.083) < 0.003 && zz(p) > 0.11 ? rgb(0x9a5a12) : rgb(o.beak ?? 0xf5a623)), { bones: 'head', mat: 2, h: 0.0068, uv: 1.6 });
    for (const s of [-1, 1]) {
      const c = L(s * 0.05, 0.142, 0.082), rr = 0.036 * hs, cutY = (p) => c[1] + rr * (o.droop ?? 0.4) - (p[0] - c[0]) * s * -0.3; eyeball(c, rr, o.eyes ?? 0x3a2a1c, 0xffffff, [s * 0.1, -0.02], 0.55);
      add('lid' + s, (p) => smax(Math.abs(len(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - rr * 1.07) - 0.0026, cutY(p) - p[1], 0.002), [c.map((v) => v - rr * 1.25), c.map((v) => v + rr * 1.25)], (p) => (p[1] - cutY(p) < 0.0045 ? rgb(0x2a211d) : rgb(0xf2c8b0)), { h: 0.0042, bones: 'head', uv: 1.4 });
    }
    hats(o, L, R, hb, hs, hd, add);
  } else if (o.head === 'robot') {
    // a smooth white shell round a dark screen, and the face it shows there
    const C = rgb(o.plate ?? 0xf2f5fa), C2 = rgb(o.plate2 ?? 0x2f6bff), G = o.glow ?? 0x4ae4ff, box = rbox(L(0, 0.118, 0.0), R(0.112, 0.092, 0.1), 0.05 * hs), scr = rbox(L(0, 0.118, 0.072), R(0.086, 0.06, 0.03), 0.026 * hs);
    add('neck', U(0.004, cone([0, neckY - 0.05, -0.012], L(0, 0.03, -0.004), 0.034, 0.034), ...[0, 1, 2].map((n) => torus([0, neckY - 0.02 + n * 0.026, -0.008], 0.038, 0.009))), [[-0.1, neckY - 0.1, -0.1], [0.1, H0[1] + 0.08, 0.1]], 0x2a303c, { mat: 3, bones: 'neck', h: 0.007 });
    add('head', U(0.006, sub(box, rbox(L(0, 0.118, 0.1), R(0.09, 0.064, 0.02), 0.026 * hs), 0.005), cone(L(0.06, 0.2, -0.02), L(0.07, 0.3, -0.03), 0.008 * hs, 0.004 * hs)), hb([-0.15, 0.0, -0.14], [0.15, 0.33, 0.14]), (p) => (yy(p) > 0.2 && Math.abs(p[0]) / hs < 0.016 ? C2 : C), { mat: 2, bones: 'head', h: 0.0075, uv: 1.3, det: (p) => line(zz(p) + 0.03, 0.005, 0.002) });
    add('screen', scr, hb([-0.11, 0.04, 0.02], [0.11, 0.2, 0.125]), 0x0e1420, { mat: 5, bones: 'head', h: 0.007 });
    add('face', (p) => { const X = Math.abs(p[0]) / hs, x = p[0] / hs, y = yy(p) - 0.118, e = Math.hypot((X - 0.036) / 0.75, (y - 0.01) / 1.15) - 0.019, m = Math.max(Math.abs(Math.hypot(x, y - 0.012) - 0.041) - 0.0045, y + 0.019); return smax(Math.min(e, m) * hs, Math.abs(scr(p) - 0.0005) - 0.003, 0.001); }, hb([-0.08, 0.06, 0.06], [0.08, 0.17, 0.125]), G, { mat: 4, bones: 'head', h: 0.0042, keep: 1.6 });
    add('ears', mir(U(0.004, cone(L(0.108, 0.118, 0), L(0.134, 0.118, 0), 0.04 * hs, 0.032 * hs))), hb([-0.16, 0.06, -0.06], [0.16, 0.18, 0.06]), () => C2, { mat: 2, bones: 'head', h: 0.0068 });
    add('bulb', ell(L(0.07, 0.31, -0.031), R(0.015, 0.015, 0.015)), hb([0.045, 0.28, -0.06], [0.1, 0.34, 0.0]), G, { mat: 4, bones: 'head', h: 0.005 });
    hats(o, L, R, hb, hs, box, add);
  } else if (o.head === 'snow') {
    // packed snow, coal and a carrot
    const ball = ell(L(0, 0.118, 0), R(0.127, 0.124, 0.124));
    add('head', (p) => U(0.035, ball, cone([0, neckY - 0.06, -0.01], L(0, 0.05, 0), 0.075, 0.08 * hs))(p) - 0.0035 * n3(p[0] * 38, p[1] * 38, p[2] * 38), [[-0.2, neckY - 0.13, -0.2], [0.2, H0[1] + 0.3, 0.2]], (p) => mc(rgb(0xf6f9fd), rgb(0xc9d8ea), ss(H0[1] + 0.06, neckY - 0.1, p[1])), { bones: 'headneck', h: 0.0105 });
    add('nose', cone(L(0, 0.108, 0.11), L(0, 0.098, 0.262), 0.021 * hs, 0.004 * hs), hb([-0.04, 0.06, 0.08], [0.04, 0.15, 0.3]), (p) => mc(rgb(0xf08a24), rgb(0xd96a1a), 0.5 + 0.5 * Math.sin(p[2] * 300)), { bones: 'head', h: 0.006 });
    add('coal', U(0.001, mir(ell(L(0.044, 0.136, 0.111), R(0.0185, 0.021, 0.013))), ...[-2, -1, 0, 1, 2].map((n) => ell(L(n * 0.024, 0.056 + Math.abs(n) * 0.009, 0.113 - Math.abs(n) * 0.006), R(0.0095, 0.0095, 0.008)))), hb([-0.09, 0.03, 0.08], [0.09, 0.19, 0.14]), 0x1c1a1a, { mat: 2, bones: 'head', h: 0.0048 });
    hats(o, L, R, hb, hs, ball, add);
  } else if (o.head === 'skull') {
    const B = skin, dark = rgb(0x1a1418), dim = B.map((v, k) => v * [0.62, 0.55, 0.48][k]), G = o.glow ?? 0x4af0dc;
    const skull = U(0.03, ell(L(0, 0.132, -0.012), R(0.092, 0.092, 0.1)), ell(L(0, 0.078, 0.04), R(0.062, 0.05, 0.05)), mir(ell(L(0.062, 0.078, 0.035), R(0.022, 0.017, 0.03)))), jawB = U(0.02, ell(L(0, 0.016, 0.052), R(0.043, 0.022, 0.034)), mir(cone(L(0.05, 0.03, 0.035), L(0.066, 0.075, 0.0), 0.014 * hs, 0.012 * hs)));
    const sock = (q) => ell(L(0.036, 0.096, 0.09), R(0.0265, 0.0255, 0.03))([Math.abs(q[0]), q[1] - (Math.abs(q[0]) - 0.036 * hs) * -0.22, q[2]]), nose = mir(ell(L(0.0075, 0.062, 0.095), R(0.009, 0.0135, 0.018)));
    add('face', (p) => smax(smax(U(0.006, skull, jawB)(p), -sock(p), 0.005), -nose(p), 0.003), hb([-0.12, -0.03, -0.13], [0.12, 0.24, 0.13]), (p) => {
      const x = p[0] / hs, X = Math.abs(x), y = (p[1] - O2) / hs, z = (p[2] - H0[2]) / hs; if (sock(p) < 0.0035 || nose(p) < 0.002) return dark;
      if (z > 0.05 && Math.abs(y - 0.037) < 0.0165 && X < 0.044) { const u = Math.abs((((x + 0.0058) / 0.0116) % 1 + 1) % 1 - 0.5); if (Math.abs(y - 0.036 - 1.8 * x * x) < 0.0014) return dark; return u > 0.42 ? dim : rgb(0xfbf4e2); }
      if (Math.abs(x - 0.035 - 0.006 * Math.sin(y * 260)) < 0.0012 && y > 0.135 && y < 0.19 && z > 0) return dim;
      return mc(B, dim, 0.5 * ss(0.6, 0.85, n3(p[0] * 45, p[1] * 45, p[2] * 45)) + 0.45 * ss(0.05, 0.0, y) * (z < 0.04 ? 1 : 0)); }, { h: 0.0048, bones: 'head', keep: 3.4, uv: 2 });
    add('neck', (p) => nk(p) + 0.014 - 0.005 * Math.sin(p[1] * 190), [[-0.1, neckY - 0.11, -0.1], [0.1, H0[1] + 0.08, 0.09]], (p) => mc(dim, B, 0.5 + 0.5 * Math.sin(p[1] * 190)), { bones: 'neck' });
    for (const s of [-1, 1]) add('spark' + s, ell(L(s * 0.035, 0.093, 0.071), R(0.0125, 0.0125, 0.01)), hb([s * 0.035 - 0.02, 0.07, 0.05], [s * 0.035 + 0.02, 0.115, 0.09]), (p) => mc(rgb(G), [1, 1, 1], ss(0.008, 0.002, Math.hypot(p[0] - s * 0.035 * hs, p[1] - O2 - 0.095 * hs))), { h: 0.0045, mat: 4, bones: 'head' });
    hair(o, L, R, hb, hs, skull, add, F);
  } else if (!o.extra?.includes('glowface')) {
    // wide above, narrow below; big clear eyes set low; a button of a nose and a mouth that's glad of something
    const fw = (F ? 0.95 : 1) * (o.faceW ?? 1), jaw = F ? 0.8 : o.jaw ?? 1, mood = o.mood ?? 'smile', EY = 0.0865, EX = 0.0385, er = 0.0335;
    const skull = U(0.045, ell(L(0, 0.13, -0.014), R(0.0925, 0.0985, 0.1)), ell(L(0, 0.07, 0.016), R(0.0785 * fw, 0.066, 0.0765)), ell(L(0, 0.0125, 0.046), R(0.033 * jaw + 0.006, 0.022, 0.032)), mir(ell(L(0.05 * fw, 0.036, 0.012), R(0.024 * jaw, 0.032, 0.036))));
    const ec = L(EX, EY, 0.0565), eyeIn = (q) => [(q[0] - ec[0]) / hs, (q[1] - ec[1]) / hs];
    // the opening of an eye: x out from its middle, y up
    const wide = o.lid ?? (F ? 0.0178 : 0.0162), upL = (x) => wide * Math.max(0, 1 - Math.abs(x / 0.0265) ** 2.3) ** 0.62 + x * (F ? 0.16 : 0.07) - (o.sleepy ?? 0) * 0.005, dnL = (x) => -0.0128 * Math.max(0, 1 - Math.abs(x / 0.0265) ** 2.2) ** 0.7 + x * (F ? 0.12 : 0.05);
    const almond = (q) => { const [x, y] = eyeIn(q); return hs * Math.max(Math.abs(x) - 0.0262, y - upL(cl(x, -0.0262, 0.0262)), dnL(cl(x, -0.0262, 0.0262)) - y) * 0.86; };
    const MY = 0.0262, lipY = (x) => MY + (mood === 'stern' ? -1.6 : mood === 'smirk' ? 5 + (x > 0 ? 5 : -5) : 8.5) * x * x, MW = mood === 'grin' ? 0.031 : 0.0265;
    const mouthOpen = (q) => { const x = q[0] / hs, y = (q[1] - H0[1]) / hs, e = Math.max(0, 1 - (x / MW) ** 2); return Math.max(y - lipY(x) - 0.001, lipY(x) - 0.0165 * Math.sqrt(e) - y, Math.abs(x) - MW); };
    const face = (p) => {
      const q = [Math.abs(p[0]), p[1], p[2]]; let d = skull(p);
      d = smin(d, ell(L(0.046 * fw, 0.05, 0.05), R(0.031, 0.026, 0.0285))(q), 0.034 * hs);
      d = smax(d, -ell(L(0.036, 0.09, 0.118), R(0.03, 0.02, 0.026))(q), 0.03 * hs);
      d = smin(d, ell(ec, R(er * 1.075, er * 1.05, er * 1.075))(q), 0.012 * hs);
      d = smin(d, cone(L(0.014, 0.1165, 0.09), L(0.052, 0.12, 0.07), 0.0095 * hs * (F ? 0.7 : 1.1), 0.007 * hs)(q), 0.024 * hs);
      d = smin(d, cone(L(0, 0.092, 0.088), L(0, 0.066, 0.106), 0.0075 * hs, 0.0105 * hs)(p), 0.018 * hs);
      const nb = o.nose ?? (F ? 0.0128 : 0.0158); d = smin(d, ell(L(0, 0.06, 0.107), R(nb, nb * 0.86, nb * 0.95))(p), 0.009 * hs); d = smin(d, ell(L(nb * 0.82, 0.0565, 0.099), R(nb * 0.62, nb * 0.52, nb * 0.7))(q), 0.007 * hs);
      if (p[2] > H0[2] + 0.04 * hs) {
        const x = p[0] / hs, y = (p[1] - H0[1]) / hs, ly = lipY(x), e = Math.max(0, 1 - (x / (MW * 0.86)) ** 2);
        if (mood === 'grin') d = smax(d, -Math.max(mouthOpen(p) * hs * 0.8, -(d + 0.0085 * hs)), 0.0016);
        else { d += hs * 0.0019 * ss(0.0022, 0.0004, Math.abs(y - ly)) * ss(MW * 1.05, MW * 0.9, Math.abs(x)); d -= hs * (F || o.lips ? 0.0036 : 0.0019) * Math.sqrt(e) * (ss(0.0095, 0.004, Math.abs(y - ly + 0.0062)) + 0.8 * ss(0.0075, 0.003, Math.abs(y - ly - 0.0048))); }
        d += hs * 0.0014 * ss(0.006, 0, Math.hypot(Math.abs(x) - MW * 1.04, y - lipY(MW)));
      }
      return smax(d, -Math.max(almond(q), (H0[2] + 0.05 * hs) - q[2]), 0.0022);
    };
    const ear = U(0.008, sub(ell(L(0.092 * fw, 0.078, -0.012), R(0.0125, 0.03, 0.021)), ell(L(0.104 * fw, 0.081, -0.004), R(0.0085, 0.019, 0.012)), 0.005), ell(L(0.088 * fw, 0.055, -0.004), R(0.0095, 0.012, 0.011)));
    const lip = rgb(o.lips ?? (F ? 0xc85f58 : 0xb86a58)), hairC = rgb(o.hair ?? 0x4a2f1f), blush = rgb(o.blush ?? 0xe0563e), lash = rgb(0x1c1010), shadow = skin.map((v, k) => v * [0.72, 0.52, 0.5][k]);
    const facePaint = (p) => {
      const x = p[0] / hs, X = Math.abs(x), y = (p[1] - H0[1]) / hs, z = (p[2] - H0[2]) / hs, front = ss(0.0, 0.05, z); let c = skin;
      // warm where the blood is near, cooler round the jaw
      c = mc(c, blush, front * (0.34 * Math.exp(-(((X - 0.05) / 0.02) ** 2 + ((y - 0.053) / 0.0155) ** 2)) + 0.3 * Math.exp(-((x / 0.016) ** 2 + ((y - 0.06) / 0.012) ** 2) * 1) * ss(0.09, 0.104, z)));
      if (X > 0.08 && y < 0.115 && y > 0.04 && z < 0.03) c = mc(c, blush, 0.22);
      c = mc(c, shadow, 0.22 * ss(0.03, -0.01, y) * (1 - front * 0.5));
      if (o.stubble) c = mc(c, mc(hairC, rgb(0x3a3a48), 0.35), o.stubble * ss(0.05, 0.034, y - Math.max(0, X - 0.045) * 1.1) * ss(-0.03, 0.01, z) * (0.8 + 0.4 * hash(Math.round(p[0] * 900) + Math.round(p[1] * 900) * 57)));
      if (o.freckles && z > 0.03) { const fx = Math.floor(X * 210), fy = Math.floor(y * 210), h = hash(fx + fy * 57 + (x > 0 ? 7 : 0)), dx = X * 210 - fx - 0.3 - hash(fx * 3 + fy) * 0.4, dy = y * 210 - fy - 0.3 - hash(fx + fy * 5) * 0.4; if (h > 0.55 && Math.hypot(dx, dy) < 0.26 && Math.abs(y - 0.06) < 0.02 && X < 0.066) c = mc(c, shadow, 0.6); }
      if (z > 0.045) {
        const q = [Math.abs(p[0]), p[1], p[2]], a = almond(q) / hs, [ex, ey] = eyeIn(q), over = ey > (upL(cl(ex, -0.026, 0.026)) + dnL(cl(ex, -0.026, 0.026))) / 2;
        // the lid, its crease, the line of the lashes (with a flick to it, on some)
        if (over && a < 0.012) c = mc(c, o.shade ? rgb(o.shade) : shadow, (o.shade ? 0.62 : 0.34) * ss(0.012, 0.004, a)); if (over && Math.abs(a - 0.0082) < 0.0011 && Math.abs(ex) < 0.024) c = mc(c, shadow, 0.65);
        if (!over && a < 0.004) c = mc(c, shadow, 0.45);
        if (over && a < (F ? 0.0034 : 0.0021) + (F ? 0.0014 * ss(0, 0.024, ex) : 0)) c = lash;
        if (F && ex > 0.0225 && ex < 0.0345 && Math.abs(ey - 0.0035 - (ex - 0.0225) * 0.72) < 0.0024 * (1 - (ex - 0.0225) / 0.013)) c = lash;
        // the mouth
        const ly = lipY(x), e = Math.max(0, 1 - (x / (MW * 0.93)) ** 2), up = (F || o.lips ? 0.0092 : 0.0062) * Math.sqrt(e) * (1 - 0.28 * Math.exp(-((x / 0.0045) ** 2))), dn = (F || o.lips ? 0.0125 : 0.0085) * Math.sqrt(e), str = F || o.lips ? 0.92 : 0.42;
        if (mood === 'grin') { const m = mouthOpen(p); if (m < 0.0024 && m > 0) c = mc(c, lip, str + 0.05); if (m <= 0.0004) c = y > ly - 0.0085 ? (Math.abs((((x + 0.0045) / 0.009) % 1 + 1) % 1 - 0.5) > 0.46 ? rgb(0xd6cfc4) : rgb(0xfffaf0)) : y < ly - 0.0125 ? rgb(0xd2606a) : rgb(0x4a1420); }
        else { if (y < ly + up && y > ly - dn) c = mc(c, lip, str); if (y < ly - 0.003 && y > ly - 0.0075 && X < 0.011 && (F || o.lips)) c = mc(c, [1, 0.92, 0.88], 0.28); if (Math.abs(y - ly) < 0.00125 && X < MW * 1.02) c = mc(c, rgb(0x3a1216), 0.88); }
        if (X < 0.0125 && X > 0.004 && Math.hypot((X - 0.0078) / 1.5, y - 0.0508) < 0.0022) c = mc(c, rgb(0x4a1c18), 0.6);
      }
      if (o.scar && Math.abs(x + 0.05 - (y - 0.09) * 0.3) < 0.0018 && Math.abs(y - 0.075) < 0.05) c = mc(c, rgb(0xffd0bc), 0.75);
      if (o.paint) { const f2 = o.paint; if (f2.k === 'bars' && z > 0.03 && X > 0.03 && X < 0.07 && (Math.abs(y - 0.056) < 0.0028 || Math.abs(y - 0.047) < 0.0028)) c = rgb(f2.c); if (f2.k === 'stripe' && z > 0.0 && Math.abs(y - 0.062) < 0.0075 && !(o.noseBare && X < 0.01)) c = mc(c, rgb(f2.c), 0.9); if (f2.k === 'star' && SHAPES.star((x - 0.052) / 0.0125, (y - 0.052) / 0.0125) && z > 0.02) c = rgb(f2.c); }
      return c;
    };
    add('face', U(0.007 * hs, face, mir(ear)), hb([-0.115, -0.035, -0.125], [0.115, 0.24, 0.145]), facePaint, { h: 0.0046, mat: 1, bones: 'head', keep: 4.6, uv: 2.1 });
    add('neck', nk, [[-0.1, neckY - 0.11, -0.1], [0.1, H0[1] + 0.06 * hs, 0.09]], (p) => mc(skin, shadow, 0.25), { mat: 1, bones: 'neck' });
    for (const s of [-1, 1]) {
      if (!(o.eyepatch && s < 0)) eyeball([s * ec[0], ec[1], ec[2]], er * hs, o.eyes ?? 0x4a7a8c, o.eyeWhite ?? 0xfdfaf4, [s * -0.02, -0.03], 0.5);
      // a brow: thick by the nose and drawn out to nothing
      const by = o.browY ?? (F ? 0.1195 : 0.1185), bt2 = (o.browT ?? (F ? 0.0044 : 0.0068)), tilt = mood === 'stern' ? 0.007 : mood === 'smirk' ? (s > 0 ? -0.004 : 0.003) : -0.001, zf = (x, y) => march(face, [s * x * hs, H0[1] + y * hs, H0[2] + 0.2 * hs]) + 0.0012 * hs;
      const B = [[0.0165, by - tilt], [0.036, by + 0.0075], [0.0635, by - 0.004]].map(([x, y]) => [s * x * hs, H0[1] + y * hs, zf(x, y)]);
      add('brow' + s, U(0.004, cone(B[0], B[1], bt2 * hs, bt2 * 0.95 * hs), cone(B[1], B[2], bt2 * 0.95 * hs, 0.0018 * hs)), [B[0].map((v, k) => Math.min(v, B[1][k], B[2][k]) - 0.016), B[0].map((v, k) => Math.max(v, B[1][k], B[2][k]) + 0.016)], o.brow ?? o.hair ?? 0x3a2418, { h: 0.0042, bones: 'head', uv: 1.6, det: (p) => 0.0012 * Math.sin((p[0] * s * 0.6 + p[1]) * 900) });
    }
    hair(o, L, R, hb, hs, skull, add, F);
  } else hair(o, L, R, hb, hs, ell(L(0, 0.1, 0), R(0.09, 0.1, 0.09)), add, F);
  function eyeball(C, r, iris, white, look, ir) {
    const z = unit([Math.sin(look[0]), Math.sin(look[1]), Math.cos(look[0])]), x = unit([z[2], 0, -z[0]]), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], ic = rgb(iris), wc = rgb(white), black = rgb(0x0e0a0c), pup = ir * (o.pupil ?? 0.46);
    add('eye' + (C[0] > 0 ? 1 : -1), ell(C, [r, r, r]), [C.map((v) => v - r - 0.006), C.map((v) => v + r + 0.006)], (p) => {
      const d = unit([p[0] - C[0], p[1] - C[1], p[2] - C[2]]), u = d[0] * x[0] + d[1] * x[1] + d[2] * x[2], v = d[0] * y[0] + d[1] * y[1] + d[2] * y[2], t = Math.acos(cl(d[0] * z[0] + d[1] * z[1] + d[2] * z[2], -1, 1)), a = Math.atan2(v, u);
      if (Math.hypot(u + ir * 0.36, v - ir * 0.42) < ir * 0.27 || Math.hypot(u - ir * 0.4, v + ir * 0.42) < ir * 0.13) return [1, 1, 1];
      if (t < pup) return black;
      if (t < ir) { const k = (t - pup) / (ir - pup), ray = 0.5 + 0.5 * Math.sin(a * 23 + Math.sin(a * 7) * 2); let c = mc(ic.map((q) => q * 0.62), ic.map((q) => Math.min(1, q * 1.45 + 0.06)), cl(0.55 - (v / ir) * 0.55)); c = mc(c, c.map((q) => q * 0.8), ray * 0.35); return k > 0.84 ? ic.map((q) => q * 0.24) : k < 0.12 ? mc(black, c, 0.4) : c; }
      return mc(wc, rgb(0xb9b6c8), ss(0.2, 0.95, v / 1 + 0.25) * 0.55);
    }, { mat: 5, bones: 'head', h: 0.0062, uv: 2.6, keep: 3 });
  }
  if (o.extra) extras(o, E, add, march, outer, L, R, hb, hs);
  return { parts, SK };
}

function hair(o, L, R, hb, hs, skull, add, F) {
  const c = rgb(o.hair ?? 0x4a2f1f), lite = c.map((v) => Math.min(1, v * 1.35 + 0.04)), k = o.hairStyle, strand = (p) => Math.sin(Math.atan2(p[0], p[2] - L(0, 0, 0)[2] + 0.02) * 34 + p[1] * 26 + n3(p[0] * 30, p[1] * 14, p[2] * 30) * 5), paint = (p) => mc(mc(c.map((v) => v * 0.86), c, ss(-1, 0.0, strand(p))), lite, 0.4 * ss(0.3, 1, strand(p))), hd = { det: (p) => 0.0011 * hs * strand(p), uv: 1.25 };
  const line = (p) => { const x = p[0] / hs, y = (p[1] - L(0, 0, 0)[1]) / hs, z = (p[2] - L(0, 0, 0)[2]) / hs; return hs * smin(y - (o.sides ?? 0.06), 0.4, 0.01) * -1 + 0 * x * z; };
  const capHair = (off, frontY) => (p) => { const x = p[0] / hs, y = (p[1] - L(0, 0, 0)[1]) / hs, z = (p[2] - L(0, 0, 0)[2]) / hs; const lim = z > -0.002 ? mix(0.07, frontY - x * x * 4, ss(-0.002, 0.034, z)) : mix(o.nape ?? 0.03, 0.07, ss(-0.06, 0.02, z)); return smax(skull(p) - off * hs + 0.003 * hs * Math.sin(Math.atan2(x, z + 0.02) * 24 + y * 30), (lim - y) * hs, 0.012 * hs); };
  const locks = (list, r = 0.017) => U(0.012 * hs, ...list.map((q) => { const n = []; for (let i = 0; i < q.length - 1; i++) n.push(cone(L(...q[i]), L(...q[i + 1]), r * hs * (1 - (i / q.length) * 0.45), r * hs * (1 - ((i + 1) / q.length) * 0.75))); return U(0.006 * hs, ...n); }));
  const B = hb([-0.17, -0.2, -0.22], [0.17, 0.32, 0.16]);
  hats(o, L, R, hb, hs, skull, add);
  void line;
  if (k === 'swept') add('hair', U(0.016 * hs, capHair(0.012, 0.168), locks([[[-0.05, 0.19, 0.075], [-0.02, 0.232, 0.06], [0.045, 0.235, 0.02]], [[-0.02, 0.185, 0.09], [0.02, 0.232, 0.07], [0.075, 0.21, 0.03]], [[-0.066, 0.17, 0.05], [-0.06, 0.222, 0.03], [0.01, 0.245, -0.02]], [[0.02, 0.18, 0.09], [0.055, 0.21, 0.07], [0.088, 0.165, 0.035]], [[-0.03, 0.22, -0.02], [0.02, 0.24, -0.05], [0.05, 0.2, -0.09]]], 0.021)), B, paint, { h: 0.0062, bones: 'head', ...hd, keep: 1.3 });
  else if (k === 'bob') add('hair', U(0.018 * hs, capHair(0.016, 0.168), mir(locks([[[0.07, 0.16, 0.05], [0.1, 0.1, 0.03], [0.098, 0.03, 0.04], [0.075, 0.0, 0.062]], [[0.075, 0.17, 0.0], [0.108, 0.1, -0.015], [0.105, 0.02, -0.005], [0.085, -0.015, 0.02]], [[0.06, 0.18, -0.05], [0.095, 0.1, -0.06], [0.092, 0.01, -0.05], [0.07, -0.02, -0.03]]], 0.026)), locks([[[0, 0.2, -0.06], [0, 0.12, -0.12], [0, 0.02, -0.105]], [[-0.04, 0.2, -0.05], [-0.05, 0.1, -0.11], [-0.045, 0.0, -0.095]], [[0.04, 0.2, -0.05], [0.05, 0.1, -0.11], [0.045, 0.0, -0.095]]], 0.034), locks([[[0.03, 0.195, 0.07], [-0.02, 0.185, 0.096], [-0.058, 0.145, 0.088]], [[0.035, 0.2, 0.06], [0.05, 0.18, 0.092], [0.07, 0.14, 0.076]], [[0.01, 0.205, 0.06], [-0.04, 0.2, 0.07], [-0.08, 0.15, 0.06]]], 0.019)), B, paint, { h: 0.0065, bones: 'head', ...hd, keep: 1.3 });
  else if (k === 'puff') { add('hair', capHair(0.009, 0.172), B, paint, { h: 0.0065, bones: 'head', ...hd }); add('puff', (p) => U(0.03, ell(L(0, 0.262, -0.06), R(0.075, 0.066, 0.072)), ell(L(0.045, 0.25, -0.07), R(0.045, 0.05, 0.05)), ell(L(-0.045, 0.255, -0.065), R(0.045, 0.05, 0.05)), ell(L(0, 0.24, -0.1), R(0.05, 0.05, 0.045)))(p) - 0.014 * n3(p[0] * 60, p[1] * 60, p[2] * 60), hb([-0.13, 0.16, -0.18], [0.13, 0.36, 0.05]), (p) => mc(c, lite, n3(p[0] * 50, p[1] * 50, p[2] * 50)), { h: 0.0075, bones: 'head', ...hd }); add('tie', torus(L(0, 0.205, -0.056), 0.05 * hs, 0.011 * hs, 1, 0.3), hb([-0.1, 0.15, -0.14], [0.1, 0.26, 0.03]), o.tie ?? 0xe8604a, { h: 0.006, bones: 'head', ...hd }); }
  else if (k === 'braid') { add('hair', U(0.014 * hs, capHair(0.013, 0.17), locks([[[0.005, 0.205, 0.06], [-0.045, 0.18, 0.088], [-0.08, 0.11, 0.06], [-0.084, 0.05, 0.045]], [[0.01, 0.205, 0.06], [0.05, 0.18, 0.084], [0.08, 0.12, 0.056], [0.084, 0.06, 0.04]]], 0.018)), B, paint, { h: 0.0062, bones: 'head', ...hd, keep: 1.3 }); const n = []; for (let i = 0; i < 7; i++) n.push(ell(L(0.028 * (i & 1 ? 1 : -1) * 0.35 + 0.02 + i * 0.011, 0.045 - i * 0.034, -0.105 + i * 0.006 - (i > 3 ? (i - 3) * -0.012 : 0)), R(0.023 - i * 0.0014, 0.024, 0.021 - i * 0.001))); add('braid', U(0.006, ...n), hb([-0.06, -0.21, -0.17], [0.15, 0.09, -0.02]), paint, { h: 0.0065, bones: 'headneck' }); add('tie', torus(L(0.1, -0.185, -0.062), 0.011 * hs, 0.006 * hs), hb([0.06, -0.22, -0.1], [0.14, -0.15, -0.03]), o.tie ?? 0xe8604a, { h: 0.005, bones: 'headneck' }); }
  else if (k === 'short') add('hair', capHair(0.009, 0.17), B, paint, { h: 0.0065, bones: 'head', ...hd });
  else if (k === 'mohawk') add('hair', U(0.012 * hs, capHair(0.0045, 0.172), ...[-0.9, -0.5, -0.1, 0.3, 0.7, 1.1, 1.5, 1.9].map((t) => ell(L(0, 0.118 + 0.128 * Math.cos(t), -0.012 + 0.125 * Math.sin(-t)), R(0.017, 0.03 + 0.03 * Math.cos(t), 0.03 + 0.03 * Math.abs(Math.sin(t)))))), hb([-0.17, -0.2, -0.24], [0.17, 0.36, 0.2]), (p) => (Math.abs(p[0]) < 0.024 * hs && p[1] > L(0, 0.19, 0)[1] - Math.max(0, -(p[2] - L(0, 0, 0)[2])) * 0.6 ? lite : c.map((v) => v * 0.55)), { h: 0.0062, bones: 'head', ...hd });
  else if (k === 'pony') add('hair', U(0.016 * hs, capHair(0.013, 0.17), locks([[[0, 0.2, -0.085], [0, 0.185, -0.15], [0, 0.1, -0.19], [0.01, 0.0, -0.175], [0.015, -0.07, -0.15]]], 0.034), ell(L(0, 0.195, -0.1), R(0.03, 0.03, 0.03)), locks(o.beanie ? [[[-0.086, 0.13, 0.04], [-0.092, 0.09, 0.03], [-0.09, 0.05, 0.03]], [[0.086, 0.13, 0.04], [0.092, 0.09, 0.03], [0.09, 0.05, 0.03]]] : [[[-0.02, 0.2, 0.07], [-0.06, 0.17, 0.085], [-0.082, 0.1, 0.06]], [[0.02, 0.2, 0.07], [0.058, 0.175, 0.082], [0.08, 0.11, 0.058]]], 0.018)), hb([-0.17, -0.2, -0.26], [0.17, 0.32, 0.16]), paint, { h: 0.0062, bones: 'head', ...hd, keep: 1.3 });
  else if (k === 'long') add('hair', U(0.018 * hs, capHair(0.016, 0.168), mir(locks([[[0.07, 0.16, 0.05], [0.1, 0.09, 0.03], [0.105, -0.01, 0.03], [0.1, -0.1, 0.04]], [[0.075, 0.17, 0.0], [0.11, 0.09, -0.02], [0.115, -0.02, -0.03], [0.105, -0.12, -0.02]], [[0.06, 0.18, -0.05], [0.095, 0.09, -0.075], [0.09, -0.03, -0.09], [0.07, -0.13, -0.08]]], 0.028)), locks([[[0, 0.2, -0.06], [0, 0.1, -0.125], [0, -0.03, -0.12], [0, -0.14, -0.1]], [[-0.04, 0.19, -0.07], [-0.05, 0.08, -0.115], [-0.045, -0.05, -0.11]], [[0.04, 0.19, -0.07], [0.05, 0.08, -0.115], [0.045, -0.05, -0.11]]], 0.03)), hb([-0.19, -0.22, -0.24], [0.19, 0.32, 0.16]), paint, { h: 0.0065, bones: 'head', ...hd, keep: 1.3 });
  if (o.beard) { const bc = rgb(o.beard), bl = bc.map((v) => v * 0.84), bw = (p) => Math.sin(Math.atan2(p[0], p[2] - H1) * 15 + p[1] * 20 + n3(p[0] * 24, p[1] * 16, p[2] * 24) * 4), H1 = L(0, 0, 0)[2] - 0.03; add('beard', (p) => U(0.016 * hs, (q) => smax(skull(q) - 0.011 * hs, Math.max((q[1] - L(0, 0.056, 0)[1]) - Math.max(0, Math.abs(q[0]) - 0.045 * hs) * 1.6, (L(0, 0, -0.015)[2] - q[2])), 0.014 * hs), ell(L(0, -0.022, 0.07), R(0.06, 0.056, 0.042)), ell(L(0, -0.075, 0.065), R(0.04, 0.05, 0.03)), mir(cone(L(0.004, 0.046, 0.108), L(0.042, 0.032, 0.088), 0.0115 * hs, 0.006 * hs)))(p) + 0.0034 * bw(p), hb([-0.12, -0.15, -0.05], [0.12, 0.12, 0.15]), (p) => mc(bc, bl, 0.5 + 0.5 * bw(p)), { h: 0.0062, bones: 'head', keep: 1.4, uv: 1.3, det: (p) => 0.0008 * Math.sin(Math.atan2(p[0], p[2] - H1) * 60 + p[1] * 70 + n3(p[0] * 30, p[1] * 20, p[2] * 30) * 6) }); }
  if (o.beanie) { const c1 = rgb(o.beanie), top = (p) => skull(p) - 0.018 * hs, y = (p) => (p[1] - L(0, 0, 0)[1]) / hs - (p[2] - L(0, 0, 0)[2]) / hs * 0.28; add('beanie', U(0.01, (p) => smax(U(0.03, top, ell(L(0, 0.2, -0.035), R(0.078, 0.06, 0.085)))(p) + 0.0016 * Math.sin(Math.atan2(p[0], p[2] - L(0, 0, -0.01)[2]) * 46), (0.14 - y(p)) * hs, 0.004), (p) => smax(Math.abs(top(p) - 0.007 * hs) - 0.0075 * hs, (Math.abs(y(p) - 0.146) - 0.0165) * hs, 0.008)), B, (p) => mc(c1, c1.map((v) => v * 0.72), 0.5 + 0.5 * Math.sin(Math.atan2(p[0], p[2] - L(0, 0, -0.01)[2]) * 46)), { h: 0.0065, bones: 'head', keep: 1.2 }); }
  if (o.goggles) { const up = o.gogglesUp ? 0.068 : 0, z0 = o.gogglesUp ? -0.012 : 0.004; for (const s of [-1, 1]) { const C = L(s * 0.036, 0.0935 + up, 0.098 + z0), t = o.gogglesUp ? 0.32 : 0, dir = new THREE.Vector3(s * 0.2, t, 1).normalize(), cyl = (r, h, o2) => (p) => { const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], u = x * dir.x + y * dir.y + z * dir.z - o2, q = Math.sqrt(Math.max(0, x * x + y * y + z * z - (u + o2) ** 2)); return smax(q - r, Math.abs(u) - h, 0.003); }; const bx = [C.map((v) => v - 0.06), C.map((v) => v + 0.06)]; add('gog' + s, sub(cyl(0.0315 * hs, 0.0145 * hs, 0), cyl(0.0245 * hs, 0.03, 0.012), 0.002), bx, o.gogC ?? 0x23272f, { h: 0.0045, mat: 2, bones: 'head' }); add('lens' + s, cyl(0.0255 * hs, 0.004 * hs, 0.006 * hs), bx, (p) => mc(rgb(o.goggles), rgb(0xffffff), ss(0.008, 0.012, (p[0] - C[0]) * 0.7 + (p[1] - C[1])) * 0.55), { h: 0.0045, mat: 5, bones: 'head' }); } const yb = 0.0935 + up; add('gogstrap', (p) => smax(Math.abs(skull(p) - (o.gogglesUp ? 0.02 : 0.016) * hs) - 0.004 * hs, (Math.abs((p[1] - L(0, 0, 0)[1]) / hs - yb + (o.gogglesUp ? ((p[2] - L(0, 0, 0)[2]) / hs - 0.08) * -0.12 : 0)) - 0.0125) * hs, 0.003), hb([-0.14, 0.04, -0.15], [0.14, 0.24, 0.125]), o.gogStrap ?? 0x23272f, { h: 0.0065, mat: 2, bones: 'head' }); }
  if (o.hood) { const c1 = rgb(o.hood), y = (p) => (p[1] - L(0, 0, 0)[1]) / hs, z = (p) => (p[2] - L(0, 0, 0)[2]) / hs; const sh = U(0.05, ell(L(0, 0.115, -0.015), R(0.122, 0.14, 0.135)), ell(L(0, 0.2, -0.08), R(0.07, 0.07, 0.075)), cone(L(0, -0.05, -0.02), L(0, 0.06, -0.015), 0.135 * hs, 0.12 * hs)); const hole = ell(L(0, 0.075, 0.14), R(0.074, 0.108, 0.1)); add('hood', (p) => smax(smax(Math.abs(sh(p) + 0.004 * Math.sin(p[1] * 60 + Math.abs(p[0]) * 30)) - 0.007, -hole(p), 0.014), (-0.1 - y(p)) * hs, 0.01), hb([-0.2, -0.14, -0.22], [0.2, 0.32, 0.2]), (p) => (hole(p) < 0.016 ? rgb(o.hood2 ?? o.hood) : c1), { h: 0.0078, bones: 'headneck', keep: 1.2 }); void z; }
}

/** whatever goes on a head, human or not: hats, a patch, a mask, whiskers */
function hats(o, L, R, hb, hs, skull, add) {
  const O = L(0, 0, 0), loc = (p) => [p[0] / hs, (p[1] - O[1]) / hs, (p[2] - O[2]) / hs];
  // a cap that hugs the head above a line, and a brim: a thin plate that lifts (or droops) the further out it goes
  const hug = (y0, off, tilt = 0) => (p) => { const q = loc(p); return smax(skull(p) - off * hs, (y0 - q[1] + q[2] * tilt) * hs, 0.004); };
  const brim = (y0, r0, r1, t, lift) => (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012), a = Math.atan2(x, z + 0.012); return hs * smax(Math.abs(y - y0 - lift(Math.max(0, r - r0), a)) - t, r - (typeof r1 === 'function' ? r1(a) : r1), 0.005); };
  const HB = hb([-0.24, 0.08, -0.26], [0.24, 0.42, 0.24]);
  const peak = (y0, c, back) => add('peak', (p) => { const [x, y, z0] = loc(p), z = back ? -z0 - 0.01 : z0; const d = Math.hypot(x / 0.088, (z - 0.05) / 0.112) - 1; return hs * smax(smax(d * 0.09, Math.abs(y - y0 + (z - 0.08) * 0.34 + x * x * 2.4) - 0.0055, 0.004), 0.05 - z, 0.01); }, hb([-0.13, y0 - 0.1, back ? -0.2 : 0.03], [0.13, y0 + 0.05, back ? -0.03 : 0.19]), c, { h: 0.0062, mat: 0, bones: 'head', stitch: 1 });
  if (o.cap) { const c = rgb(o.cap), c2 = rgb(o.capC2 ?? o.cap), t = rgb(o.hatTrim ?? 0xffffff), dome = U(0.02, hug(0.145, 0.016, -0.12), ell(L(0, 0.19, -0.016), R(0.098, 0.066, 0.104)));
    add('hat', (p) => smax(dome(p), (0.142 - loc(p)[1] - loc(p)[2] * 0.12) * hs, 0.004), HB, (p) => { const [x, y, z] = loc(p), f = o.capBack ? -z : z; if (!o.capBack && f > 0.05 && Math.hypot(x, y - 0.19) < 0.024) return (SHAPES[o.capLogo ?? 'bolt'])(x / 0.021, (y - 0.19) / 0.021) ? t : c2; return f > 0.03 && Math.abs(x) < 0.062 ? c2 : c; }, { h: 0.0075, bones: 'head', stitch: 1, det: (p) => line(p[0], 0.0034) + line(Math.abs(p[0]) - 0.06 * hs, 0.0034) });
    peak(0.155, o.peakC ?? o.cap, o.capBack); add('button', ell(L(0, 0.257, -0.016), R(0.01, 0.006, 0.01)), hb([-0.02, 0.24, -0.04], [0.02, 0.275, 0.01]), o.peakC ?? o.cap, { h: 0.0045, bones: 'head' }); }
  if (o.beret) { const c = rgb(o.beret);
    add('hat', U(0.012, hug(0.15, 0.016), ell(L(0.022, 0.205, -0.014), R(0.13, 0.036, 0.125))), HB, (p) => (loc(p)[1] < 0.172 ? rgb(0x1c1e24) : c), { h: 0.0075, bones: 'head', det: (p) => 0.0008 * n3(p[0] * 150, p[1] * 150, p[2] * 150) });
    add('crest', ell(L(-0.045, 0.192, 0.088), R(0.017, 0.019, 0.007)), hb([-0.07, 0.16, 0.06], [-0.02, 0.22, 0.12]), 0xf2c14e, { h: 0.0045, mat: 3, bones: 'head' }); }
  if (o.hardhat) { const c = rgb(o.hardhat);
    add('hat', U(0.008, hug(0.15, 0.024), ell(L(0, 0.196, -0.012), R(0.11, 0.072, 0.118)), brim(0.16, 0.09, (a) => 0.128 + 0.034 * Math.max(0, Math.cos(a)) ** 2, 0.0075, (e) => -0.1 * e), (p) => { const q = loc(p); return hs * smax(Math.abs(q[0]) - 0.02, ell([0, 0.196, -0.012], [0.118, 0.082, 0.127])(q), 0.008); }), HB, () => c, { h: 0.0075, bones: 'head', mat: 2 });
    add('lampb', cone(L(0, 0.205, 0.1), L(0, 0.205, 0.128), 0.024 * hs, 0.022 * hs), hb([-0.04, 0.17, 0.08], [0.04, 0.24, 0.15]), 0x2a303c, { h: 0.006, mat: 2, bones: 'head' }); add('lampl', ell(L(0, 0.205, 0.13), R(0.018, 0.018, 0.006)), hb([-0.03, 0.18, 0.115], [0.03, 0.23, 0.145]), 0xfff0b0, { h: 0.0045, mat: 4, bones: 'head' }); }
  if (o.helmet) { const c = rgb(o.helmet), d = c.map((v) => v * 0.72);
    add('hat', (p) => { const q = loc(p); return smax(U(0.02, (e) => skull(e) - 0.03 * hs, ell(L(0, 0.17, -0.016), R(0.112, 0.092, 0.122)))(p), (q[2] > 0.0 ? 0.148 - q[1] : mix(0.148, 0.075, ss(0.0, -0.05, q[2])) - q[1]) * hs, 0.008); }, HB, (p) => { const q = loc(p); return n3(q[0] * 24 + 4, q[1] * 24, q[2] * 24) > 0.58 ? d : c; }, { h: 0.0078, bones: 'head', mat: 2, det: (p) => line(loc(p)[1] - 0.164, 0.005, 0.002) });
    add('rails', mir(rbox(L(0.122, 0.165, -0.015), R(0.008, 0.014, 0.05), 0.004)), hb([-0.15, 0.13, -0.09], [0.15, 0.2, 0.06]), 0x23272f, { h: 0.0062, mat: 2, bones: 'head' });
    add('mount', rbox(L(0, 0.2, 0.105), R(0.02, 0.022, 0.014), 0.005), hb([-0.04, 0.16, 0.08], [0.04, 0.24, 0.14]), 0x23272f, { h: 0.006, mat: 2, bones: 'head' }); }
  if (o.footy) { const c = rgb(o.footy), t = rgb(o.hatTrim ?? 0xffffff), hole = ell(L(0, 0.072, 0.13), R(0.083, 0.072, 0.09));
    add('hat', (p) => smax(smax(Math.abs(U(0.03, (e) => skull(e) - 0.034 * hs, ell(L(0, 0.13, -0.014), R(0.128, 0.128, 0.135)))(p)) - 0.01, -hole(p), 0.006), (-0.005 - loc(p)[1]) * hs, 0.006), hb([-0.19, -0.03, -0.2], [0.19, 0.3, 0.19]), (p) => { const q = loc(p), X = Math.abs(q[0]); return X < 0.016 && q[1] > 0.12 ? t : X > 0.1 && Math.hypot(q[1] - 0.13, q[2] + 0.01) < 0.034 && (SHAPES[o.capLogo ?? 'bolt'])((q[2] + 0.01) / 0.03, (q[1] - 0.13) / 0.03) ? t : c; }, { h: 0.0078, mat: 2, bones: 'head', uv: 1.3, keep: 1.3 });
    const bar = (y, z, w) => U(0.003, ...[0, 1, 2, 3].map((n) => { const A = (k) => { const a = -1 + k * 0.5; return L(Math.sin(a * 1.15) * w, y, z * Math.cos(a * 1.0)); }; return cone(A(n), A(n + 1), 0.0068 * hs, 0.0068 * hs); }));
    add('cage', U(0.003, bar(0.052, 0.15, 0.118), bar(0.018, 0.145, 0.112), ...[-0.03, 0.03].map((x) => cone(L(x, 0.05, 0.148), L(x, 0.016, 0.143), 0.006 * hs, 0.006 * hs))), hb([-0.15, -0.01, 0.03], [0.15, 0.08, 0.18]), () => t, { h: 0.0058, mat: 2, bones: 'head' }); }
  if (o.phones) { const c = rgb(o.phones), t = rgb(o.phones2 ?? 0x1c1e26);
    add('band', (p) => { const [x, y, z] = loc(p), r = Math.hypot(x / 1.02, (y - 0.1)); return hs * smax(smax(Math.abs(r - 0.128) - 0.008, Math.abs(z + 0.008) - 0.018, 0.005), 0.1 - y, 0.005); }, hb([-0.16, 0.08, -0.05], [0.16, 0.26, 0.04]), () => t, { h: 0.0062, mat: 2, bones: 'head' });
    add('cups', mir(U(0.006, cone(L(0.098, 0.096, -0.006), L(0.132, 0.096, -0.006), 0.046 * hs, 0.042 * hs), cone(L(0.132, 0.096, -0.006), L(0.142, 0.096, -0.006), 0.03 * hs, 0.026 * hs))), hb([-0.17, 0.03, -0.07], [0.17, 0.16, 0.06]), (p) => (Math.abs(p[0]) / hs > 0.136 ? [1, 1, 1] : Math.abs(p[0]) / hs < 0.112 ? t : c), { h: 0.0068, mat: 2, bones: 'head' }); }
  if (o.straw) { const c = rgb(o.straw), band = rgb(o.hatTrim ?? 0xc8402c);
    add('hat', U(0.01, hug(0.152, 0.018), ell(L(0, 0.2, -0.012), R(0.094, 0.055, 0.098)), brim(0.166, 0.08, 0.215, 0.0065, (e, a) => 0.012 * Math.sin(a * 5) * e * 6 - 0.08 * e)), HB, (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012); return r < 0.105 && Math.abs(y - 0.182) < 0.014 ? band : mc(c, c.map((v) => v * 0.84), ss(0.35, 0.5, Math.abs(((r * 60) % 1) - 0.5))); }, { h: 0.0075, bones: 'head' }); }
  if (o.tophat) { const c = rgb(o.tophat), band = rgb(o.hatTrim ?? 0xb5542e);
    add('hat', U(0.008, hug(0.155, 0.016), (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, z + 0.012); return hs * smax(r - 0.08 - (y - 0.2) * 0.07, Math.abs(y - 0.27) - 0.092, 0.01); }, brim(0.182, 0.08, 0.135, 0.007, (e, a) => 0.5 * e * Math.sin(a) ** 2)), HB, (p) => { const [, y] = loc(p); return Math.abs(y - 0.212) < 0.02 ? band : c; }, { h: 0.0075, bones: 'head' }); }
  if (o.fedora) { const c = rgb(o.fedora), band = rgb(o.hatTrim ?? 0x2a211d);
    add('hat', U(0.008, hug(0.15, 0.016), (p) => { const [x, y, z] = loc(p), r = Math.hypot(x, (z + 0.012) * 0.92); return hs * smax(Math.max(r - 0.093 + (y - 0.17) * 0.22, 0.158 - y), y - 0.262 + 0.02 * Math.exp(-((x / 0.018) ** 2)) + z * 0.1, 0.02); }, brim(0.166, 0.085, 0.15, 0.0065, (e, a) => e * (0.35 * Math.sin(a) ** 2 - 0.18 * Math.cos(a)))), HB, (p) => { const [x, y, z] = loc(p); return Math.hypot(x, z) < 0.108 && Math.abs(y - 0.186) < 0.0125 ? band : c; }, { h: 0.0075, bones: 'head', stitch: 1 }); }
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
      for (const s of [-1, 1]) add('spark' + s, ell(L(s * 0.032, 0.098, 0.082), R(0.0175, 0.0125 , 0.009)), hb([s * 0.032 - 0.03, 0.07, 0.05], [s * 0.032 + 0.03, 0.125, 0.11]), 0xaee6ff, { h: 0.0045, mat: 4, bones: 'head' });
    }
    if (x === 'gauntlet') add('gaunt', (p) => U(0.004, (q) => smax(Math.abs(E.foArm(q) - 0.02) - 0.008, Math.abs((q[0] - J.L_Forearm[0]) * 0.64 - (q[1] - J.L_Forearm[1]) * 0.68 + (q[2] - J.L_Forearm[2]) * 0.37 - 0.13) - 0.1, 0.006), ...[0.06, 0.13, 0.2].map((t) => (q) => smax(Math.abs(E.foArm(q) - 0.03) - 0.006, Math.abs((q[0] - J.L_Forearm[0]) * 0.64 - (q[1] - J.L_Forearm[1]) * 0.68 + (q[2] - J.L_Forearm[2]) * 0.37 - t) - 0.009, 0.004)))(p), [[0.3, J.L_Hand[1] - 0.08, -0.12], [0.74, J.L_Forearm[1] + 0.1, 0.2]], o.gauntC ?? 0x4a5260, { mat: 3, bones: 'upper' });
    if (x === 'snowball') { add('ball', (p) => U(0.05, ell([0, pel[1] - 0.05, 0.012], [0.29, 0.3, 0.265]), ell([0, chestY - 0.045, 0.0], [0.212, 0.205, 0.188]))(p) - 0.004 * n3(p[0] * 26, p[1] * 26, p[2] * 26), [[-0.33, pel[1] - 0.4, -0.3], [0.33, neckY + 0.02, 0.31]], (p) => mc(rgb(0xf8fbff), rgb(0xc4d6ee), 0.55 * ss(chestY, pel[1] - 0.15, p[1]) + 0.3 * ss(0.55, 0.8, n3(p[0] * 9, p[1] * 9, p[2] * 9))), { bones: 'upper', h: 0.0125, det: (p) => 0.0012 * n3(p[0] * 150, p[1] * 150, p[2] * 150) });
      for (let n = 0; n < 3; n++) { const y = chestY + 0.04 - n * 0.1, f = (q) => Math.min(ell([0, pel[1] - 0.05, 0.012], [0.29, 0.3, 0.265])(q), ell([0, chestY - 0.045, 0], [0.212, 0.205, 0.188])(q)), z = march(f, [0, y, 0.4]); add('coalb' + n, ell([0, y, z + 0.004], [0.021, 0.021, 0.013]), [[-0.04, y - 0.04, z - 0.03], [0.04, y + 0.04, z + 0.04]], 0x24222a, { mat: 2, bones: 'upper', h: 0.0055 }); } }
    if (x === 'plate') { const c = rgb(o.plateC ?? 0xaeb9c6), t = rgb(o.plateT ?? 0xf2b63a); add('plate', (p) => smax(smax(Math.abs(E.torso(p) - 0.03) - 0.01, Math.max(waistY - 0.01 - p[1], p[1] - neckY + 0.045, Math.abs(p[0]) - 0.17), 0.02), -9, 0.01), [[-0.24, waistY - 0.05, -0.22], [0.24, neckY, 0.26]], (p) => (Math.abs(p[0]) < 0.012 && p[2] > 0 || p[1] < waistY + 0.012 || p[1] > neckY - 0.07 ? t : c), { mat: 3, bones: 'chest', h: 0.008 }); }
    if (x === 'tac') { const c = rgb(o.tacC ?? 0x3a4230), c2 = rgb(o.tacT ?? 0x23272f), f = (p) => smax(smax(Math.abs(E.torso(p) - 0.03) - 0.014, Math.max(waistY + 0.005 - p[1], p[1] - neckY + 0.045, Math.abs(p[0]) - 0.158 + Math.max(0, p[1] - chestY - 0.02) * 0.9), 0.014), -9, 0.01);
      add('tac', f, [[-0.24, waistY - 0.03, -0.24], [0.24, neckY + 0.02, 0.26]], (p) => (Math.abs(((p[1] * 30 + 20) % 1) - 0.5) < 0.09 && p[1] < chestY + 0.04 ? c2 : c), { mat: 0, bones: 'chest', h: 0.0085, stitch: 1, det: (p) => line(((p[1] * 30 + 20) % 1 - 0.5) / 30, 0.005, 0.0018) });
      for (const k of [-1, 0, 1]) { const x0 = k * 0.082, y = waistY + 0.052, z = march(f, [x0, y, 0.4]); add('mag' + k, U(0.004, rbox([x0, y, z + 0.014], [0.033, 0.044, 0.018], 0.009, [0, k * 0.34, 0]), rbox([x0, y + 0.034, z + 0.018], [0.035, 0.014, 0.019], 0.007, [0, k * 0.34, 0])), [[x0 - 0.06, y - 0.07, z - 0.04], [x0 + 0.06, y + 0.07, z + 0.06]], () => c.map((v) => v * 0.8), { bones: 'chest', h: 0.006, stitch: 1 }); }
      { const y = chestY + 0.05, z = march(f, [0.085, y, 0.4]); add('patch', rbox([0.085, y, z + 0.002], [0.034, 0.02, 0.005], 0.003, [0, 0.35, 0]), [[0.03, y - 0.04, z - 0.03], [0.14, y + 0.04, z + 0.03]], o.tacP ?? 0xf2b63a, { bones: 'chest', h: 0.0055 }); } }
    if (x === 'buttons3') for (let n = 0; n < 3; n++) { const y = chestY + 0.03 - n * 0.09, z = march(outer, [0, y, 0.4]); add('coalb' + n, ell([0, y, z + 0.006], [0.02, 0.02, 0.012]), [[-0.04, y - 0.04, z - 0.03], [0.04, y + 0.04, z + 0.04]], 0x1c1a1a, { mat: 2, bones: 'upper', h: 0.0055 }); }
    if (x === 'vest') { const c = rgb(o.vest ?? 0x7a4f34), ct = rgb(o.vestT ?? 0xc99a66); add('vest', (p) => smax(smax(Math.abs(E.torso(p) - 0.02) - 0.008, Math.max(pel[1] + 0.02 - p[1], p[1] - neckY + 0.02, Math.abs(p[0]) - 0.165), 0.008), -(p[2] < 0 ? 9 : Math.abs(p[0]) - 0.018 - Math.max(0, p[1] - chestY + 0.03) * 0.7), 0.006), [[-0.24, pel[1] - 0.02, -0.2], [0.24, neckY + 0.02, 0.24]], (p) => (Math.abs(p[0]) > 0.15 || (p[2] > 0 && Math.abs(p[0]) < 0.034 + Math.max(0, p[1] - chestY + 0.03) * 0.7) ? ct : c), { mat: o.vestMat ?? 2, bones: 'upper' }); }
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

const hexd = (a, c) => Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2]);
const unit = (d) => { const l = len(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
/** the way a field grows at p (four looks, at the corners of a tetrahedron) */
const slope = (f, p, e) => { const a = f([p[0] + e, p[1] - e, p[2] - e]), b2 = f([p[0] - e, p[1] - e, p[2] + e]), c = f([p[0] - e, p[1] + e, p[2] - e]), d = f([p[0] + e, p[1] + e, p[2] + e]); return unit([a - b2 - c + d, -a - b2 + c + d, -a + b2 - c + d]); };
function png(w, h, rgbData) {
  const crcT = png.t ??= Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (q) => { let c = 0xffffffff; for (const v of q) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const q = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(q)); return Buffer.concat([l, q, e]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(rgbData.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}
/** what nobody painted takes the colour of what's nearest, so nothing bleeds in from the gaps when the picture is seen small */
function fill(d, has, R) {
  if (R < 2) return;
  const H = R >> 1, e = new Float32Array(H * H * 3), g = new Uint8Array(H * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { let c = 0; const o = (y * H + x) * 3; for (const [a, b2] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = (y * 2 + b2) * R + x * 2 + a; if (has[i]) { c++; for (let k = 0; k < 3; k++) e[o + k] += d[i * 3 + k]; } } if (c) { g[y * H + x] = 1; for (let k = 0; k < 3; k++) e[o + k] /= c; } }
  fill(e, g, H);
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const i = y * R + x; if (!has[i]) for (let k = 0; k < 3; k++) d[i * 3 + k] = e[((y >> 1) * H + (x >> 1)) * 3 + k]; }
}

async function bake(id) {
  const o = CAST[id], t0 = Date.now(), { parts, SK } = sculpt(id, o), segs = SEG(SK.J), R = SIZE;
  const boxes = parts.map((p) => ({ f: p.f, lo: p.box[0], hi: p.box[1], p }));
  const field = (p, not) => { let d = 0.2; for (const q of boxes) { if (q.p === not) continue; let out = 0; for (let a = 0; a < 3; a++) out = Math.max(out, q.lo[a] - p[a], p[a] - q.hi[a]); if (out < d) d = out > 0.02 ? Math.min(d, Math.max(out, 0.05)) : Math.min(d, q.f(p)); } return d; };
  const shade = (q, nn, lift) => { let ao = 0; for (const [t, w] of [[0.012, 0.3], [0.028, 0.3], [0.055, 0.25], [0.1, 0.15]]) ao += w * cl(field([q[0] + nn[0] * t, q[1] + nn[1] * t, q[2] + nn[2] * t]) / t, 0, 1); return lift ? mix(0.55, 1, ao) : ao; };
  const lit = (c, ao, ny) => { const a = mix(0.42, 1, ao ** 0.8) * mix(0.9, 1.04, 0.5 + 0.5 * ny), deep = [0.86, 0.8, 0.98]; return c.map((v, k) => cl(v * a * mix(deep[k], 1, ao))); };
  const bones = (p, q) => {
    const ws = segs.filter((s) => GROUP[p.bones ?? 'upper'].test(s.n)).map((s) => ({ i: s.i, w: 1 / (Math.max(s.f(q), 0) + 0.014) ** (p.bones === 'hand' ? 3.4 : 3.8) })).filter((s) => { const nm = NAMES[s.i]; return !(/_L_/.test(nm) && q[0] < -0.012) && !(/_R_/.test(nm) && q[0] > 0.012); }).sort((a, c2) => c2.w - a.w).slice(0, 4);
    const sum = ws.reduce((a, s) => a + s.w, 0); let left = 255;
    const iw = ws.map((s, k) => { const v = k === ws.length - 1 ? left : Math.min(left, Math.round((s.w / sum) * 255)); left -= v; return v; });
    return [[0, 1, 2, 3].map((k) => ws[k]?.i ?? 0), [0, 1, 2, 3].map((k) => iw[k] ?? 0)];
  };
  const near = { pos: [], nor: [], part: [], idx: [] }, far = { pos: [], nor: [], col: [], part: [], idx: [] };
  parts.forEach((p, pi) => {
    const m = mesh(p.f, p.box[0], p.box[1], p.h), n = m.pos.length / 3;
    if (!n) return console.log('  empty', p.name);
    // what's under something else is never seen: a shirt beneath a coat, a leg inside a boot
    const hid = new Uint8Array(n); for (let i = 0; i < n; i++) { let h = 9; for (const t of [0.007, 0.014]) h = Math.min(h, field([0, 1, 2].map((a) => m.pos[i * 3 + a] + m.nor[i * 3 + a] * t), p)); hid[i] = h < -0.0015 ? 1 : 0; }
    const I0 = []; for (let i = 0; i < m.idx.length; i += 3) if (!(hid[m.idx[i]] && hid[m.idx[i + 1]] && hid[m.idx[i + 2]])) I0.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
    if (!I0.length) return;
    const I = new Uint32Array(I0), P = new Float32Array(m.pos), A = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { const q = m.pos.slice(i * 3, i * 3 + 3), nn = m.nor.slice(i * 3, i * 3 + 3), c = p.col(q, nn); for (let k = 0; k < 3; k++) (A[i * 6 + k] = nn[k]), (A[i * 6 + 3 + k] = c[k]); }
    [[near, 0.037 * p.keep, 0.0075, 0.02], [far, 0.0062, 0.03, 0.9]].forEach(([to, r, e, cw], l) => {
      const tgt = Math.max(l ? 24 : 81, Math.floor((I.length * Math.min(1, r)) / 3) * 3), [q] = tgt >= I.length ? [I] : MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 6, [0.35, 0.35, 0.35, cw, cw, cw], null, tgt, e / Math.max(0.05, MeshoptSimplifier.getScale(P, 3)), []);
      const map = new Map(); for (const i of q) { let k = map.get(i); if (k === undefined) { map.set(i, (k = to.pos.length / 3)); for (let a = 0; a < 3; a++) to.pos.push(m.pos[i * 3 + a]), to.nor.push(m.nor[i * 3 + a]); to.part.push(pi); if (l) { const qq = m.pos.slice(i * 3, i * 3 + 3), nn = m.nor.slice(i * 3, i * 3 + 3); let c = [...p.col(qq, nn)]; if (p.mat !== 4 && p.mat !== 5) c = lit(c, shade(qq, nn, p.mat === 1), nn[1]); to.col.push(...c); } } to.idx.push(k); }
    });
  });
  // (thinning can leave two triangles folded flat against each other: nobody sees them, and they can't be laid out)
  { const key = (i) => near.idx.slice(i, i + 3).sort((a, c) => a - c).join(), count = new Map(), keep = []; for (let i = 0; i < near.idx.length; i += 3) count.set(key(i), (count.get(key(i)) ?? 0) + 1); for (let i = 0; i < near.idx.length; i += 3) { const [a, c, e] = near.idx.slice(i, i + 3); if (count.get(key(i)) === 1 && a !== c && c !== e && a !== e) keep.push(a, c, e); } near.idx = keep; }
  const t1 = Date.now();
  // ---- laid out flat, in Blender
  const nv = near.pos.length / 3, nt = near.idx.length / 3, tmp = fs.mkdtempSync(os.tmpdir() + '/kfcast-');
  fs.writeFileSync(tmp + '/in', Buffer.concat([Buffer.from(Uint32Array.of(nv, nt).buffer), Buffer.from(Float32Array.from(near.pos).buffer), Buffer.from(Uint32Array.from(near.idx).buffer), Buffer.from(Float32Array.from({ length: nt }, (_, i) => parts[near.part[near.idx[i * 3]]].uv).buffer)]));
  execFileSync('blender', ['-b', '--factory-startup', '-P', new URL('./blender/unwrap.py', import.meta.url).pathname, '--', tmp + '/in', tmp + '/out'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const ub = fs.readFileSync(tmp + '/out'), UV = new Float32Array(ub.buffer, ub.byteOffset, nt * 6);
  // a point at a cut in the layout becomes two
  const V = { src: [], uv: [] }, idx0 = new Uint32Array(nt * 3), seen = new Map();
  for (let i = 0; i < nt * 3; i++) { const u = Math.round(UV[i * 2] * 65535), v = Math.round(UV[i * 2 + 1] * 65535), key = near.idx[i] + '|' + u + '|' + v; let k = seen.get(key); if (k === undefined) seen.set(key, (k = V.src.length)), V.src.push(near.idx[i]), V.uv.push(u, v); idx0[i] = k; }
  const n = V.src.length, P1 = new Float32Array(n * 3), A1 = new Float32Array(n * 5);
  V.src.forEach((s, i) => { for (let k = 0; k < 3; k++) (P1[i * 3 + k] = near.pos[s * 3 + k]), (A1[i * 5 + k] = near.nor[s * 3 + k]); A1[i * 5 + 3] = V.uv[i * 2] / 65535; A1[i * 5 + 4] = V.uv[i * 2 + 1] / 65535; });
  const [idx1] = MeshoptSimplifier.simplifyWithAttributes(idx0, P1, 3, A1, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, Math.floor((nt * 0.34)) * 3, 0.02, ['Prune']);
  // ---- and painted: every dot of the picture finds its place on the sculpt and asks what it is
  const C = new Float32Array(R * R * 3), N = new Float32Array(R * R * 3), has = new Uint8Array(R * R), where = new Float32Array(R * R * 6), who = new Int16Array(R * R).fill(-1), px = new Float32Array(R * R);
  for (let t = 0; t < nt; t++) {
    const c = [0, 1, 2].map((k) => { const v = idx0[t * 3 + k], s = V.src[v] * 3; return { x: (V.uv[v * 2] / 65535) * R - 0.5, y: (V.uv[v * 2 + 1] / 65535) * R - 0.5, p: [near.pos[s], near.pos[s + 1], near.pos[s + 2]], n: [near.nor[s], near.nor[s + 1], near.nor[s + 2]] }; });
    const D = (c[1].x - c[0].x) * (c[2].y - c[0].y) - (c[2].x - c[0].x) * (c[1].y - c[0].y); if (Math.abs(D) < 1e-6) continue;
    const e1 = c[1].p.map((v, k) => v - c[0].p[k]), e2 = c[2].p.map((v, k) => v - c[0].p[k]), area = len(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]), dot = Math.sqrt(area / Math.abs(D));
    const x0 = Math.max(0, Math.floor(Math.min(c[0].x, c[1].x, c[2].x) - 1)), x1 = Math.min(R - 1, Math.ceil(Math.max(c[0].x, c[1].x, c[2].x) + 1)), y0 = Math.max(0, Math.floor(Math.min(c[0].y, c[1].y, c[2].y) - 1)), y1 = Math.min(R - 1, Math.ceil(Math.max(c[0].y, c[1].y, c[2].y) + 1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const w1 = ((x - c[0].x) * (c[2].y - c[0].y) - (c[2].x - c[0].x) * (y - c[0].y)) / D, w2 = ((c[1].x - c[0].x) * (y - c[0].y) - (x - c[0].x) * (c[1].y - c[0].y)) / D, w0 = 1 - w1 - w2, i = y * R + x;
      const inside = w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4;
      // (a dot just over the edge belongs to it too, unless somebody else truly owns it)
      if (!inside && (who[i] >= 0 || Math.min(w0, w1, w2) * Math.abs(D) < -1.2 * Math.max(Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y), Math.hypot(c[2].x - c[1].x, c[2].y - c[1].y), Math.hypot(c[0].x - c[2].x, c[0].y - c[2].y)))) continue;
      if (inside && has[i]) continue;
      has[i] = inside ? 1 : 0; who[i] = near.part[near.idx[t * 3]]; px[i] = dot;
      for (let k = 0; k < 3; k++) (where[i * 6 + k] = c[0].p[k] * w0 + c[1].p[k] * w1 + c[2].p[k] * w2), (where[i * 6 + 3 + k] = c[0].n[k] * w0 + c[1].n[k] * w1 + c[2].n[k] * w2);
    }
  }
  const AO = new Float32Array(R * R).fill(-1);
  for (let pass = 0; pass < 2; pass++) for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
    const i = y * R + x, p = parts[who[i]]; if (!p) continue;
    const half = !(x & 1) && !(y & 1); if (!pass !== half) continue;
    has[i] = 1;
    let q = [where[i * 6], where[i * 6 + 1], where[i * 6 + 2]]; const f = p.f;
    for (let k = 0; k < 2; k++) { const d = cl(f(q), -0.006, 0.006), g = slope(f, q, 0.0015); q = q.map((v, a) => v - g[a] * d); }
    const F2 = p.det ? (r) => f(r) - p.det(r) : f, nn = slope(F2, q, 0.0008), flat = p.det ? slope(f, q, 0.0015) : nn;
    let ao = -1; if (pass) { let s = 0, c = 0; for (const [a, b2] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const X = x + a, Y = y + b2; if (X < 0 || Y < 0 || X >= R || Y >= R) continue; const j = Y * R + X; if (who[j] === who[i] && AO[j] >= 0 && !(X & 1) && !(Y & 1)) (s += AO[j]), c++; } if (c) ao = s / c; }
    if (ao < 0) ao = p.mat === 4 || p.mat === 5 ? 1 : shade(q, flat, p.mat === 1);
    AO[i] = ao;
    // two ways across the surface
    const u = unit(Math.abs(flat[1]) < 0.9 ? [flat[2], 0, -flat[0]] : [0, -flat[2], flat[1]]), v = [flat[1] * u[2] - flat[2] * u[1], flat[2] * u[0] - flat[0] * u[2], flat[0] * u[1] - flat[1] * u[0]], to = (a, b2) => [q[0] + u[0] * a + v[0] * b2, q[1] + u[1] * a + v[1] * b2, q[2] + u[2] * a + v[2] * b2];
    const h = Math.min(px[i], 0.004) * 0.3, cs = [p.col(to(h, h * 0.4), flat), p.col(to(-h * 0.4, h), flat), p.col(to(-h, -h * 0.4), flat), p.col(to(h * 0.4, -h), flat)];
    let c = [0, 1, 2].map((k) => (cs[0][k] + cs[1][k] + cs[2][k] + cs[3][k]) / 4);
    if (p.mat !== 4 && p.mat !== 5) {
      // worn light along the edges, darker in the folds, as a painter would
      const e = 0.0055, bend = ((f(to(e, 0)) + f(to(-e, 0)) + f(to(0, e)) + f(to(0, -e))) / 4 - f(q)) / e, soft = p.mat === 1 ? 0.35 : 1;
      let k = 1 + soft * (cl((bend - 0.05) * 1.5, 0, 0.3) - cl((-bend - 0.03) * 1.8, 0, 0.42));
      if (p.det) k *= 1 + cl(p.det(q) * 260, -0.45, 0.14);
      if (p.stitch) {
        // where two cloths meet there's a seam, and a row of stitches beside it
        const edge = (s) => Math.max(hexd(p.col(to(s, 0), flat), c), hexd(p.col(to(-s, 0), flat), c), hexd(p.col(to(0, s), flat), c), hexd(p.col(to(0, -s), flat), c)) > 0.16;
        if (edge(0.0022)) k *= 0.68; else if (!edge(0.0062) && edge(0.0092) && Math.sin((q[0] * 0.8 + q[1] * 1.1 + q[2] * 0.9) * 520) > -0.25) k = k * 1.12 + 0.16;
      }
      k *= 0.965 + 0.07 * n3(q[0] * 23 + 5, q[1] * 23, q[2] * 23);
      if (p.mat !== 1) { const wash = n3(q[0] * 5 + 9, q[1] * 5 + 3, q[2] * 5) - 0.5; c = [c[0] * (1 + wash * 0.07), c[1], c[2] * (1 - wash * 0.07)]; }
      c = lit(c.map((w) => cl(w * k)), ao, flat[1]);
    }
    for (let a = 0; a < 3; a++) (C[i * 3 + a] = c[a]), (N[i * 3 + a] = nn[a] * 0.5 + 0.5);
  }
  let used = 0; for (const h of has) used += h;
  fill(C, has, R); fill(N, has, R);
  const save = (d, name, q) => { fs.writeFileSync(tmp + '/' + name + '.png', png(R, R, Uint8Array.from(d, (v) => Math.round(cl(v) * 255)))); execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-sharp_yuv', tmp + '/' + name + '.png', '-o', OUT + id + name + '.webp']); };
  save(C, '_c', 84); save(N, '_n', 82);
  fs.rmSync(tmp, { recursive: true });
  // ---- packed: the near body (with its picture), then the far one (with a colour at each point), then three lists of corners
  const nf = far.pos.length / 3, Q = 32767 / 2.4, all = [];
  const block = (count, pos, nor, mid, part) => {
    const b2 = Buffer.alloc(count * 22); let w = 0;
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) (b2.writeInt16LE(Math.round(cl(pos(i, k) * Q, -32767, 32767)), w)), (w += 2);
    for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) b2.writeInt8(Math.round(cl(nor(i, k), -1, 1) * 127), w++); b2.writeInt8(parts[part(i)].mat, w++); }
    for (let i = 0; i < count; i++) w = mid(b2, i, w);
    const W = Array.from({ length: count }, (_, i) => bones(parts[part(i)], [0, 1, 2].map((k) => pos(i, k))));
    for (const q of W) for (const v of q[0]) b2.writeUInt8(v, w++);
    for (const q of W) for (const v of q[1]) b2.writeUInt8(v, w++);
    all.push(b2);
  };
  block(n, (i, k) => near.pos[V.src[i] * 3 + k], (i, k) => near.nor[V.src[i] * 3 + k], (b2, i, w) => (b2.writeUInt16LE(V.uv[i * 2], w), b2.writeUInt16LE(V.uv[i * 2 + 1], w + 2), w + 4), (i) => near.part[V.src[i]]);
  block(nf, (i, k) => far.pos[i * 3 + k], (i, k) => far.nor[i * 3 + k], (b2, i, w) => { for (let k = 0; k < 3; k++) b2.writeUInt8(Math.round(cl(far.col[i * 3 + k]) * 255), w + k); b2.writeUInt8(parts[far.part[i]].mat, w + 3); return w + 4; }, (i) => far.part[i]);
  if (n > 65535 || nf > 65535) throw new Error(id + ' has too many points for 16-bit indices');
  const lods = [idx0, idx1, far.idx], size = all.reduce((a, q) => a + q.length, 0);
  fs.writeFileSync(OUT + id + '.bin', Buffer.concat([...all, Buffer.alloc((4 - (size % 4)) % 4), Buffer.from(Uint16Array.from(lods.flatMap((l) => [...l])).buffer)]));
  const kb = (e) => (fs.statSync(OUT + id + e).size / 1024) | 0;
  console.log(id, n, 'points', lods.map((l) => l.length / 3).join('/'), 'triangles,', ((used / R / R) * 100).toFixed(0) + '% of the picture used,', kb('.bin'), '+', kb('_c.webp'), '+', kb('_n.webp'), 'KB,', ((t1 - t0) / 1000).toFixed(0), '+', ((Date.now() - t1) / 1000).toFixed(0), 's');
  return { name: o.name, title: o.title, n, nf, lods: lods.map((l) => l.length), glow: o.head === 'pumpkin', bones: SK.local.map((l) => [...l.p.toArray(), ...l.q.toArray()].map((v) => +v.toFixed(5))), kite: [o.kite ?? 0xe98a4d, o.kite2 ?? 0xf4ead2], head: SK.J.Head[1] };
}
// (--draft: a quarter of the dots, to look at a shape; --one: writes only its own line, so several can be made at once, then --join)
const args = process.argv.slice(2), want = args.filter((a) => !a.startsWith('--')), SIZE = args.includes('--draft') ? 512 : 1024, file = OUT + 'cast.json', ids = want.length ? want : Object.keys(CAST);
if (args.includes('--one')) for (const id of ids) fs.writeFileSync(os.tmpdir() + `/kfcast.${id}.json`, JSON.stringify(await bake(id)));
else {
  if (!args.includes('--join')) {
    // four at a time, each in a process of its own
    const line = [...ids]; await Promise.all([0, 1, 2, 3].map(async () => { for (let id; (id = line.shift()); ) await new Promise((ok, no) => execFile(process.execPath, [new URL(import.meta.url).pathname, id, '--one', ...args.filter((a) => a === '--draft')], (e, so, se) => (process.stdout.write(so + se), e ? no(e) : ok()))); }));
  }
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {}, out = { names: NAMES, parents: PAR, scale: 2.4, ix: 16, cast: {} };
  for (const id of Object.keys(CAST)) { const f = os.tmpdir() + `/kfcast.${id}.json`; if (ids.includes(id) && fs.existsSync(f)) (out.cast[id] = JSON.parse(fs.readFileSync(f))), fs.rmSync(f); else if (old.cast?.[id]) out.cast[id] = old.cast[id]; }
  fs.writeFileSync(file, JSON.stringify(out));
}
