import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Person } from '../people/Humans.ts';
import { armMat, url, type ArmPart } from './look.ts';

/**
 * A person for a machine like a Chromebook. The same body, clothes and walk, but in two pieces to draw where there were
 * nine, a fifth of the triangles (which corners to keep was worked out beforehand: tools/kickplate/lite.mjs), and half the
 * joints: fingers, toes and faces go with the bone they hang from.
 */
let index: Record<string, { n: number; at: number; i: number }> = {}, list = new ArrayBuffer(0);
export async function loadLight() {
  [index, list] = await Promise.all([fetch(url('folk_low.json')).then((r) => r.json()), fetch(url('folk_low.bin')).then((r) => r.arrayBuffer())]);
}
const SMALL = /Finger|Eye|Jaw|Lip|Mouth|Brow|Cheek|Tongue|Toe|Nub|Nose|Ponytail/;
interface Shape { body: THREE.BufferGeometry; keep: number[]; to: number[] }
const shapes = new Map<string, Shape>(), kits = new Map<string, THREE.BufferGeometry>();
let gear: THREE.Material | null = null;

/** the body with only the corners its fewer triangles use, and each of them on a joint that is still there */
function shape(p: Person): Shape {
  const A = p.asset, had = shapes.get(A.key);
  if (had) return had;
  const { names, parents } = A.body, keep = names.map((_, i) => i).filter((i) => !SMALL.test(names[i])), to = names.map((_, i) => { while (SMALL.test(names[i])) i = parents[i]; return keep.indexOf(i); });
  const g = A.geometry, e = index[A.key], n = g.getAttribute('position').count, fits = e?.n === n, was: ArrayLike<number> = fits ? new Uint16Array(list, e.at, e.i) : g.index ? g.index.array : Array.from({ length: n }, (_, i) => i);
  const now = new Map<number, number>(), ix = new Uint16Array(was.length);
  for (let k = 0; k < was.length; k++) { let j = now.get(was[k]); if (j === undefined) now.set(was[k], (j = now.size)); ix[k] = j; }
  const out = new THREE.BufferGeometry();
  for (const [k, q] of Object.entries(g.attributes)) {
    const a = new Float32Array(now.size * q.itemSize);
    for (const [i, j] of now) for (let c = 0; c < q.itemSize; c++) { const v = q.getComponent(i, c); a[j * q.itemSize + c] = k === 'skinIndex' ? to[v] : v; }
    out.setAttribute(k, k === 'skinIndex' ? new THREE.BufferAttribute(new Uint8Array(a), q.itemSize) : new THREE.BufferAttribute(a, q.itemSize));
  }
  out.setIndex(new THREE.BufferAttribute(ix, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  const s = { body: out, keep, to };
  shapes.set(A.key, s);
  return s;
}

/** everything they wear in one piece, dyed for their side */
function kit(p: Person, s: Shape, arms: Map<string, ArmPart>, side: 0 | 1) {
  const key = `${p.asset.key}:${side}`, had = kits.get(key);
  if (had) return had;
  const lm = p.asset.lm, sk = lm.skull, R = lm.skullR, dye = new THREE.Color(side ? 0x6b5a4b : 0x6d7a63), strap = new THREE.Color(side ? 0xa14b2c : 0x3f6f9a), parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, bone: string, c: THREE.Color) => {
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3), was = g.getAttribute('color'), q = new THREE.BufferGeometry(), nor = g.getAttribute('normal'), pos = g.getAttribute('position'), rm = g.getAttribute('rm');
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), M = new Uint8Array(n * 4), S = new Uint8Array(n * 4), W = new Float32Array(n * 4), b = s.to[lm.joint[bone]];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { P[i * 3 + k] = pos.getComponent(i, k); N[i * 3 + k] = nor.getComponent(i, k); col[i * 3 + k] = (was ? was.getComponent(i, k) : 1) * [c.r, c.g, c.b][k]; }
      M[i * 4] = rm ? Math.round(rm.getX(i) * 255) : 230; S[i * 4] = b; W[i * 4] = 1;
    }
    q.setAttribute('position', new THREE.BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.setAttribute('rm', new THREE.BufferAttribute(M, 4, true));
    q.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); q.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
    q.setIndex(Array.from(g.index!.array));
    parts.push(q);
  };
  put(arms.get('helmet')!.geo.clone().translate(0, -1.72, -0.028).scale(Math.max(0.97, R.x / 0.094), Math.max(0.98, R.y / 0.083), Math.max(0.97, R.z / 0.119)).translate(sk.x, sk.y, sk.z), 'Head', dye);
  put(arms.get('vest')!.geo, 'spine_03', dye); put(arms.get('belt')!.geo, 'pelvis', dye); put(arms.get('holster')!.geo, 'thigh_r', dye);
  for (const [b, k] of [['upperarm_l', 1], ['upperarm_r', -1]] as const) { const e = lm.pos[b]; if (e) put(new THREE.CylinderGeometry(0.066, 0.064, 0.05, 9, 1, true).rotateZ(Math.PI / 2).translate(e.x + k * Math.min(0.13, (lm.elbowX - lm.shoulderX) * 0.45), e.y, e.z), b, strap); }
  const g = mergeGeometries(parts);
  g.computeBoundingSphere(); g.computeBoundingBox();
  kits.set(key, g);
  return g;
}

export function lighten(p: Person, arms: Map<string, ArmPart>, side: 0 | 1) {
  const s = shape(p), all = p.skeleton.bones, inner = p.body.parent!, sk = new THREE.Skeleton(s.keep.map((i) => all[i]), s.keep.map((i) => p.asset.boneInverses[i]));
  all.forEach((b, i) => { if (!s.keep.includes(i)) b.removeFromParent(); });
  for (const c of [...inner.children]) if (c !== p.body && (c as THREE.Mesh).isMesh) c.removeFromParent();
  p.body.geometry = s.body;
  p.body.boundingSphere = s.body.boundingSphere!.clone(); p.body.boundingBox = s.body.boundingBox!.clone();
  p.body.bind(sk, p.asset.bindMatrix);
  if (!gear) (gear = armMat(false)).userData.kpLit = true;
  const m = new THREE.SkinnedMesh(kit(p, s, arms, side), gear);
  m.bind(sk, p.asset.bindMatrix);
  m.frustumCulled = false;
  m.boundingSphere = m.geometry.boundingSphere!.clone(); m.boundingBox = m.geometry.boundingBox!.clone();
  inner.add(m);
}
