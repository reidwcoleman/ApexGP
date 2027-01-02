/** Does he go through his bed?  node tools/biscayne/people/bedcheck.mjs [dump.json]
 *  Skins a whole male body with the clips that ship (clips.binz: bed, bed_up, bed_down) every .1 s and prints, for each part of him, how deep it goes under the bed's top where he is over the bed.
 *  Clip space: +z ahead of where he stands, +x his left (the feet's end). The bed (tools/biscayne/blender/house/things.py) in it: top .545 above the floor, its room-side edge z = -.355, its length x -1.035 .. .895.
 *  With a file name it also writes where his joints are at every 30th of a second (tools/biscayne/people/bed.mjs: the quilt is simulated round them) */
import fs from 'node:fs'; import path from 'node:path'; import * as THREE from 'three'; import { read } from '../bx.mjs'; import { BONES, PARENT } from './bones.mjs';
const ROOT = path.resolve(import.meta.dirname, '../../..'), RAW = ROOT + '/assets-src/biscayne/people/raw', V = THREE.Vector3, Q = THREE.Quaternion, NB = BONES.length;
export const BED = { top: .545, edge: -.355, far: -1.72, x0: -1.035, x1: .895 };
const bind = JSON.parse(fs.readFileSync(RAW + '/skel_m.json')).bind, bq = bind.map((b) => new Q(...b.q)), bp = bind.map((b) => new V(...b.p)), off = bp.map((p, i) => (PARENT[i] < 0 ? p.clone() : p.clone().sub(bp[PARENT[i]]).applyQuaternion(bq[PARENT[i]].clone().invert())));
const C = read(ROOT + '/public/biscayne/people/clips.binz'), meta = C.meta.sexes.m, clips = {}; let at = 0;
for (const [name, c] of Object.entries(meta)) { const b = []; for (let i = 0; i < NB; i++) { const f = [], q = []; for (let k = 0; k < c.k[i]; k++, at++) { f.push(C.a.m_f[at]); q.push(new Q(C.a.m_q[at * 4], C.a.m_q[at * 4 + 1], C.a.m_q[at * 4 + 2], C.a.m_q[at * 4 + 3]).normalize()); } b.push({ f, q }); } clips[name] = { ...c, b }; }
/** the skeleton at frame i (30 a second) of a clip: every bone's turn and place */
export function frame(name, i) {
  const c = clips[name]; i = Math.max(0, Math.min(c.n - 1, i)); const W = [], P = [];
  for (let b = 0; b < NB; b++) { const { f, q } = c.b[b]; let k = 0; while (k < f.length - 2 && f[k + 1] <= i) k++; const l = f.length < 2 ? q[0].clone() : q[k].clone().slerp(q[k + 1], Math.min(1, Math.max(0, (i - f[k]) / (f[k + 1] - f[k])))), a = PARENT[b];
    if (a < 0) { W[b] = l; P[b] = new V(C.a.m_r[(c.r + i) * 3], C.a.m_r[(c.r + i) * 3 + 1], C.a.m_r[(c.r + i) * 3 + 2]); } else { W[b] = W[a].clone().multiply(l); P[b] = off[b].clone().applyQuaternion(W[a]).add(P[a]); } }
  return { W, P };
}
export const seconds = (name) => (clips[name].n - 1) / 30;
const M = read(RAW + '/Male_Adult_08.binz').a, nv = M.pos.length / 3, bqi = bq.map((q) => q.clone().invert());
const local = [], group = [];
const GROUP = (n) => (/Finger|_Hand$/.test(n) ? 'hands' : /Forearm|UpperArm|Clavicle/.test(n) ? 'arms' : /Head|Neck|Eye|Jaw/.test(n) ? 'head' : /Spine/.test(n) ? 'back' : /Pelvis|Bip01$/.test(n) ? 'seat' : /Thigh/.test(n) ? 'thighs' : /Calf/.test(n) ? 'shins' : 'feet');
for (let v = 0; v < nv; v++) { const l = []; let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const b = M.si[v * 4 + k], w = M.sw[v * 4 + k]; if (w <= 0) continue; if (w > bw) { bw = w; best = b; } l.push([b, w, new V(M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]).sub(bp[b]).applyQuaternion(bqi[b])]); } const s = l.reduce((a, x) => a + x[1], 0); l.forEach((x) => (x[1] /= s)); local.push(l); group.push(GROUP(BONES[best])); }
export function skin(name, i) { const { W, P } = frame(name, i), out = new Float32Array(nv * 3), t = new V(), s = new V(); for (let v = 0; v < nv; v++) { s.set(0, 0, 0); for (const [b, w, p] of local[v]) s.addScaledVector(t.copy(p).applyQuaternion(W[b]).add(P[b]), w); s.toArray(out, v * 3); } return out; }
export const groups = group, tris = M.idx;
if (process.argv[1] === import.meta.filename) {
  const names = ['hands', 'arms', 'head', 'back', 'seat', 'thighs', 'shins', 'feet']; let worst = 0, bad = 0;
  for (const clip of ['bed', 'bed_up', 'bed_down']) {
    console.log(`\n${clip} (${seconds(clip).toFixed(1)} s): cm under the bed's top, where over the bed`); console.log('   t  ' + names.map((n) => n.padStart(7)).join(''));
    for (let t = 0; t <= (clip === 'bed' ? .01 : seconds(clip) + 1e-6); t += .1) { const p = skin(clip, Math.round(t * 30)), deep = Object.fromEntries(names.map((n) => [n, -99]));
      for (let v = 0; v < nv; v++) { const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2]; if (z > BED.edge - .005 || z < BED.far || x < BED.x0 - .1 || x > BED.x1) continue; deep[group[v]] = Math.max(deep[group[v]], (BED.top - y) * 100); }
      const m = Math.max(...Object.values(deep)); worst = Math.max(worst, m); if (m > 4) bad++; console.log(t.toFixed(1).padStart(4) + '  ' + names.map((n) => (deep[n] < -90 ? '-' : deep[n].toFixed(1)).padStart(7)).join('') + (m > 4 ? '  <<' : '')); }
  }
  console.log(`\ndeepest ${worst.toFixed(1)} cm; samples deeper than 4 cm: ${bad}`);
  if (process.argv[2]) { const J = {}; for (const clip of ['bed_up']) J[clip] = Array.from({ length: Math.round(seconds(clip) * 30) + 1 }, (_, i) => frame(clip, i).P.map((p) => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)])); fs.writeFileSync(process.argv[2], JSON.stringify({ bones: BONES, ...J })); }
}
