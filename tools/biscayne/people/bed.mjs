/** His bed, simulated: the sheet as it lies with the hollow he has slept into it, and the quilt over him, which his right hand takes and flings toward the wall as he gets up (his knees push it too).
 *    node tools/biscayne/people/bed.mjs   (after anims.mjs)
 *  -> tools/biscayne/blender/house/bed.json  the sheet's grid, for things.py
 *  -> public/biscayne/house/quilt.binz       the quilt at the moments `times` of bed_up, for sys/house.ts
 *  Cloth: points on a grid held together by their distances (position based), each step pushed out of the mattress, the pillows, the wall, the footboard, the man (bones as capsules, from the clip itself) and itself.
 *  House metres, x along the shore, z inland, y above the floor. He lies with his head toward +z, his left toward the wall (-x side is the wall) */
import fs from 'node:fs'; import path from 'node:path'; import { write } from '../bx.mjs'; import { BONES, IX } from './bones.mjs'; import { frame, groups, seconds, skin } from './bedcheck.mjs';
const ROOT = path.resolve(import.meta.dirname, '../../..'), DT = 1 / 120;
export const MAT = { x0: -3.015, x1: -1.745, z0: 2.155, z1: 4.085, top: .545 }, WALL = -3.072, BOARD = 2.235;
const PILLOWS = [[-2.36, .640, 3.83, .31, .07, .20], [-2.85, .648, 3.80, .23, .078, .19]];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), bump = (d, r) => Math.exp(-((d / r) ** 2));
/** how deep he has slept into the mattress: at the hips, at the shoulders, along the legs */
export const dent = (x, z) => .040 * bump(Math.hypot(x + 2.38, (z - 3.02) * 1.1), .22) + .028 * bump(Math.hypot((x + 2.38) * .8, z - 3.42), .19) + .012 * bump(x + 2.38, .2) * bump(z - 2.6, .45);
const top = (x, z) => MAT.top - dent(x, z);
/** the man at second t of bed_up: capsules [ax, ay, az, bx, by, bz, ra, rb] */
const house = (p) => [-1.38 + p.z, p.y, 3.05 - p.x];
function man(t) {
  const { P } = frame('bed_up', Math.round(Math.min(t, seconds('bed_up')) * 30)), at = (n) => house(P[IX[n]]), cap = (a, b, ra, rb = ra, more = 0) => { const A = at(a), B = at(b); if (more) for (let k = 0; k < 3; k++) B[k] += (B[k] - A[k]) * more; return [...A, ...B, ra, rb]; };
  const o = [cap('Pelvis', 'Spine1', .165, .16), cap('Spine1', 'Neck', .175, .11), cap('Neck', 'Head', .065), cap('Head', 'Head', .115)];
  for (const s of ['L', 'R']) o.push(cap(s + '_Thigh', s + '_Calf', .10, .07), cap(s + '_Calf', s + '_Foot', .07, .05), cap(s + '_Foot', s + '_Toe0', .045, .035, .5), cap('Neck', s + '_UpperArm', .07, .06), cap(s + '_UpperArm', s + '_Forearm', .052, .042), cap(s + '_Forearm', s + '_Hand', .040, .030), cap(s + '_Hand', s + '_Finger2', .034, .022, .6));
  return o;
}
function grid(nx, nz, place, stretch = 1) {
  const n = nx * nz, x = new Float64Array(n * 3), prev = new Float64Array(n * 3), pin = new Uint8Array(n), links = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; x.set(place(i / (nx - 1), j / (nz - 1)), k * 3); } prev.set(x);
  const rest = (a, b) => Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]);
  return { nx, nz, n, x, prev, pin, links, tie(bend) { links.length = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * nx + i, add = (di, dj, k) => { const ii = i + di, jj = j + dj; if (ii >= 0 && ii < nx && jj < nz) { const b = jj * nx + ii; links.push([a, b, rest(a, b) * stretch, k]); } }; add(1, 0, 1); add(0, 1, 1); add(1, 1, .6); add(-1, 1, .6); add(2, 0, bend); add(0, 2, bend); add(3, 3, bend * .5); add(-3, 3, bend * .5); } } };
}
/** one point out of everything solid; returns whether it touched */
function solid(C, k, body, thick, pillows) {
  const x = C.x, o = k * 3; let hit = false, px = x[o], py = x[o + 1], pz = x[o + 2];
  for (const c of body) { const ax = c[0], ay = c[1], az = c[2], dx = c[3] - ax, dy = c[4] - ay, dz = c[5] - az, l = dx * dx + dy * dy + dz * dz, s = l > 1e-8 ? clamp(((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / l, 0, 1) : 0, qx = px - ax - dx * s, qy = py - ay - dy * s, qz = pz - az - dz * s, r = c[6] + (c[7] - c[6]) * s + thick, d2 = qx * qx + qy * qy + qz * qz;
    if (d2 < r * r && d2 > 1e-10) { const d = Math.sqrt(d2), m = (r - d) / d; px += qx * m; py += qy * m; pz += qz * m; hit = true; } }
  if (pillows) for (const [cx, cy, cz, rx, ry, rz] of PILLOWS) { const qx = (px - cx) / (rx + thick), qy = (py - cy) / (ry + thick), qz = (pz - cz) / (rz + thick), d2 = qx * qx + qy * qy + qz * qz; if (d2 < 1 && d2 > 1e-8) { const m = 1 / Math.sqrt(d2) - 1; px += (px - cx) * m; py += Math.max(0, (py - cy) * m); pz += (pz - cz) * m; hit = true; } }
  if (px > MAT.x0 - .01 && px < MAT.x1 + .01 && pz > MAT.z0 - .01 && pz < MAT.z1 + .01) { const t = top(px, pz) + thick; if (py < t) { /* (from above: a point beside the bed is not thrown onto it) */ if (py > t - .09) { py = t; hit = true; } else if (px > MAT.x1 - .06) px = MAT.x1 + .012; else py = t; } }
  if (px < WALL) { px = WALL; hit = true; } if (pz < BOARD && py < .98) { pz = BOARD; hit = true; } if (py < thick) { py = thick; hit = true; }
  x[o] = px; x[o + 1] = py; x[o + 2] = pz; return hit;
}
/** points of the cloth keep a finger's breadth from one another */
function apart(C, gap) {
  const cell = gap, H = new Map(), x = C.x, key = (a, b, c) => ((a + 512) * 1048576 + (b + 512) * 1024 + (c + 512));
  for (let k = 0; k < C.n; k++) { const q = key(Math.floor(x[k * 3] / cell), Math.floor(x[k * 3 + 1] / cell), Math.floor(x[k * 3 + 2] / cell)); (H.get(q) ?? H.set(q, []).get(q)).push(k); }
  for (let k = 0; k < C.n; k++) { const a = Math.floor(x[k * 3] / cell), b = Math.floor(x[k * 3 + 1] / cell), c = Math.floor(x[k * 3 + 2] / cell), i = k % C.nx, j = (k / C.nx) | 0;
    for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) for (let w = c - 1; w <= c + 1; w++) for (const m of H.get(key(u, v, w)) ?? []) { if (m <= k || (Math.abs(m % C.nx - i) < 3 && Math.abs(((m / C.nx) | 0) - j) < 3)) continue; const dx = x[m * 3] - x[k * 3], dy = x[m * 3 + 1] - x[k * 3 + 1], dz = x[m * 3 + 2] - x[k * 3 + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 >= gap * gap || d2 < 1e-10) continue; const d = Math.sqrt(d2), s = (gap - d) / d * .25; x[k * 3] -= dx * s; x[k * 3 + 1] -= dy * s; x[k * 3 + 2] -= dz * s; x[m * 3] += dx * s; x[m * 3 + 1] += dy * s; x[m * 3 + 2] += dz * s; } }
}
function step(C, body, o) {
  const { x, prev, pin } = C;
  for (let k = 0; k < C.n; k++) { if (pin[k]) continue; const i = k * 3; for (let a = 0; a < 3; a++) { const v = (x[i + a] - prev[i + a]) * (o.damp ?? .985); prev[i + a] = x[i + a]; x[i + a] += v - (a === 1 ? 9.81 * DT * DT : 0); } }
  for (let it = 0; it < o.iters; it++) { for (const [a, b, r, s] of C.links) { const i = a * 3, j = b * 3, dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-9) continue; const wa = pin[a] ? 0 : 1, wb = pin[b] ? 0 : 1; if (!(wa + wb)) continue; const m = (d - r) / d * s / (wa + wb) * o.stiff; x[i] += dx * m * wa; x[i + 1] += dy * m * wa; x[i + 2] += dz * m * wa; x[j] -= dx * m * wb; x[j + 1] -= dy * m * wb; x[j + 2] -= dz * m * wb; }
    if (it % 3 === 2 || it === o.iters - 1) for (let k = 0; k < C.n; k++) if (!pin[k] && solid(C, k, body, o.thick, o.pillows)) { const i = k * 3; for (let a = 0; a < 3; a += 2) prev[i + a] += (x[i + a] - prev[i + a]) * o.grip; } }
  if (o.gap) apart(C, o.gap);
}
/** slight unevenness, the same every time */
const rnd = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }, wave = (x, z) => Math.sin(x * 17 + z * 5) * .5 + Math.sin(z * 23 - x * 11 + 2) * .3 + Math.sin((x + z) * 41) * .2;

// ---- the sheet: tucked at the head and along the wall, hanging unevenly on the room side
function sheet() {
  const nx = 52, nz = 72, C = grid(nx, nz, (u, v) => { const x = -3.07 + u * 1.55, z = 2.17 + v * 1.90, over = Math.max(0, x - MAT.x1); return [Math.min(x, MAT.x1) + over * .05, MAT.top + .02 - over + .006 * wave(x, z), z]; }, 1.012);
  C.tie(.06); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === nz - 1) C.pin[j * nx + i] = 1;
  for (let s = 0; s < 240; s++) step(C, [], { iters: 8, stiff: .9, thick: .006, grip: .5, damp: .97 });
  /* creases where he has turned in it: long ridges that run into each other, strongest round the hollow */
  for (let k = 0; k < C.n; k++) { const i = k * 3, X = C.x[i], Z = C.x[i + 2]; if (C.x[i + 1] < MAT.top - .07) continue; const a = X + .10 * Math.sin(Z * 7 + 1) + .05 * Math.sin(Z * 17), b = Z + .09 * Math.sin(X * 8) + .04 * Math.sin(X * 19 + 2), r = (v) => (1 - Math.abs(Math.sin(v))) ** 2.4, used = .35 + .65 * bump(Math.hypot(X + 2.38, (Z - 3.1) * .7), .6);
    C.x[i + 1] += used * (.011 * r(a * 9 + b * 4) * (.5 + .5 * Math.sin(b * 5 + 1)) + .008 * r(b * 12 - a * 7 + 2) * (.5 + .5 * Math.sin(a * 6)) + .004 * r(a * 23 + b * 15)) - .002; }
  return C;
}
// ---- the quilt
function quilt() {
  const nx = 42, nz = 40, C = grid(nx, nz, (u, v) => { const x = -3.05 + u * 1.50, z = 2.06 + v * 1.45; return [x, .93 + .004 * wave(x * 2, z * 2), z]; });
  C.tie(.16); const times = [0, .35, .6, .8, 1.0, 1.2, 1.55, 3.0], shapes = [], opt = { iters: 14, stiff: .85, thick: .016, gap: .026, grip: .35, pillows: true, damp: .985 };
  const lying = man(0); for (let s = 0; s < 300; s++) step(C, lying, { ...opt, damp: s < 200 ? .97 : .9 });
  shapes.push(Float64Array.from(C.x));
  const hand = (t) => { const { P } = frame('bed_up', Math.round(t * 30)); return house(P[IX.R_Finger2]); }; let held = null, from = null;
  for (let s = 1; s <= 360; s++) { const t = s * DT;
    if (t >= .40 && !held && !from) { from = hand(t); let best = -1, bd = 9; for (let k = 0; k < C.n; k++) { const d = Math.hypot(C.x[k * 3] - from[0], (C.x[k * 3 + 1] - from[1]) * .5, C.x[k * 3 + 2] - from[2]); if (d < bd) { bd = d; best = k; } } const c = [C.x[best * 3], C.x[best * 3 + 1], C.x[best * 3 + 2]]; held = []; for (let k = 0; k < C.n; k++) if (Math.hypot(C.x[k * 3] - c[0], C.x[k * 3 + 1] - c[1], C.x[k * 3 + 2] - c[2]) < .085) held.push([k, C.x[k * 3], C.x[k * 3 + 1], C.x[k * 3 + 2]]); console.log('grip at', t.toFixed(2), 's,', bd.toFixed(3), 'm from the fingers,', held.length, 'points'); }
    if (held && from) { if (t < 1.22) { const h = hand(t), far = clamp((t - .45) / .5, 0, 1); for (const [k, ax, ay, az] of held) { C.pin[k] = 1; const o = k * 3; C.prev[o] = C.x[o]; C.prev[o + 1] = C.x[o + 1]; C.prev[o + 2] = C.x[o + 2]; /* (the fling goes further than his arm: the cloth is light and he means it) */ C.x[o] = Math.max(WALL + .01, ax + (h[0] - from[0]) * (1 + .7 * far)); C.x[o + 1] = Math.max(.6, ay + (h[1] - from[1]) + .10 * Math.sin(Math.PI * far)); C.x[o + 2] = az + (h[2] - from[2]) * (1 + .5 * far); } } else { for (const [k] of held) C.pin[k] = 0; from = null; } }
    step(C, man(t), t > 1.9 ? { ...opt, damp: .94 } : opt);
    if (shapes.length < times.length - 1 && Math.abs(t - times[shapes.length]) < DT / 2) shapes.push(Float64Array.from(C.x)); }
  for (let s = 0; s < 120; s++) step(C, man(5.6), { ...opt, damp: .93 }); shapes.push(Float64Array.from(C.x));
  return { C, times, shapes };
}
if (process.argv[1] === import.meta.filename) {
  const s = sheet(); fs.writeFileSync(ROOT + '/tools/biscayne/blender/house/bed.json', JSON.stringify({ nx: s.nx, nz: s.nz, p: Array.from(s.x, (v) => Math.round(v * 1e4) / 1e4) }));
  const q = quilt(); /* where he touches the bed, every .2 s of getting up: head, chest, hips, both thighs, the near hand (the game shades the sheet there) */
  const touch = []; for (let k = 0; k <= 28; k++) { const { P } = frame('bed_up', Math.round(k * 6)), at = (n) => house(P[IX[n]]), mid = (a, b) => at(a).map((v, i) => (v + at(b)[i]) / 2); touch.push(...at('Head'), ...at('Spine2'), ...at('Pelvis'), ...mid('L_Thigh', 'L_Calf'), ...mid('R_Thigh', 'R_Calf'), ...at('R_Hand')); }
  write(ROOT + '/public/biscayne/house/quilt.binz', { p: [Int16Array.from(q.shapes.flatMap((a) => Array.from(a, (v) => Math.round(v * 1000)))), 3] }, { nx: q.C.nx, nz: q.C.nz, times: q.times, touch: touch.map((v) => +v.toFixed(3)) });
  /* does he show through where he lies under it? (his skin against the nearest of the cloth, from above; hands lie on top) */
  { const S0 = q.shapes[0], p = skin('bed_up', 0); let out = 0, most = 0; for (let v = 0; v < p.length / 3; v++) { if (groups[v] === 'hands' || groups[v] === 'head' || groups[v] === 'arms') continue; const [X, Y, Z] = house({ x: p[v * 3], y: p[v * 3 + 1], z: p[v * 3 + 2] }); let best = 9, h = 0; for (let k = 0; k < S0.length; k += 3) { const d = (S0[k] - X) ** 2 + (S0[k + 2] - Z) ** 2; if (d < best) { best = d; h = S0[k + 1]; } } if (best > .03 ** 2) continue; const over = Y - h; if (over > 0) { out++; most = Math.max(most, over); } } console.log('lying: his skin above the quilt at', out, 'corners, most', (most * 100).toFixed(1), 'cm'); }
  const box = (a) => [0, 1, 2].map((c) => { let lo = 9, hi = -9; for (let k = c; k < a.length; k += 3) { lo = Math.min(lo, a[k]); hi = Math.max(hi, a[k]); } return [+lo.toFixed(2), +hi.toFixed(2)]; });
  q.shapes.forEach((a, i) => console.log('quilt at', q.times[i], 'x y z', JSON.stringify(box(a)))); console.log('sheet', JSON.stringify(box(s.x)), 'quilt.binz', (fs.statSync(ROOT + '/public/biscayne/house/quilt.binz').size / 1024).toFixed(0), 'KB');
}
