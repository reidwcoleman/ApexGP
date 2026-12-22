import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { goalProfile, quarter, SHAPE, triMesh } from '../sim/shape.ts';

/**
 * The goal as the real game builds it, on the very surface the ball hits (sim/shape.ts): an open cage
 * you see the arena through. A pale rib follows the box's outline down each side with windows inside
 * it, a rail with lights runs round at half height, the back and the roof are glass between ribs, and a
 * dark frame with two lines of light goes round the mouth, down over the ramp to the grass, with a
 * wing sloping from each shoulder to the boards. Everything solid is flush inside and has its thickness
 * outside, so nothing stands where the ball doesn't bounce.
 */

const S = SHAPE;
/** the ribs' thickness, outward */
const T = 38;
/** the frame round the mouth: how wide */
export const FRAME_W = 84;
type V2 = [number, number];
type V3 = [number, number, number];

/** what's left of a convex polygon where a·u + b·v ≥ c */
function clip(p: V2[], a: number, b: number, c: number): V2[] {
  const o: V2[] = [];
  p.forEach((q, i) => {
    const r = p[(i + 1) % p.length];
    const dq = a * q[0] + b * q[1] - c;
    const dr = a * r[0] + b * r[1] - c;
    if (dq >= 0) o.push(q);
    if (dq * dr < 0) {
      const t = dq / (dq - dr);
      o.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]);
    }
  });
  return o;
}

export interface GoalParts {
  /** the pale ribs, rails and panels */
  metal: THREE.BufferGeometry;
  /** the dark frame round the mouth and its wings */
  frame: THREE.BufferGeometry;
  /** the lines of light on the frame and the rails */
  strip: THREE.BufferGeometry;
  /** the lamps on top */
  lamp: THREE.BufferGeometry;
  /** the windows */
  glass: THREE.BufferGeometry;
}

/** the goal on end s (±1), in sim coordinates. n: steps of each curve (8 as the physics has them); outer: with the faces only
 * seen from outside the arena */
export function goalBox(s: 1 | -1, n: 8 | 4 = 8, outer = true): GoalParts {
  const metal = triMesh(), frame = triMesh(), strip = triMesh(), lamp = triMesh(), glass = triMesh();
  type M = typeof metal;
  const vt = (m: M, p: V3) => m.vert(p[0], s * p[1], p[2]);
  const quad = (m: M, a: V3, b: V3, c: V3, d: V3, f: V3) => m.quad(vt(m, a), vt(m, b), vt(m, c), vt(m, d), f[0], s * f[1], f[2]);
  const box = (m: M, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    quad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    quad(m, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
    for (const [x, f] of [[x0, -1], [x1, 1]]) quad(m, [x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1], [f, 0, 0]);
    for (const [z, f] of [[z0, -1], [z1, 1]]) quad(m, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, f]);
  };

  // ---- the floor, the back and the roof between the side edges: the profile cut where panels begin
  type P = { y: number; z: number; ny: number; nz: number };
  const raw = goalProfile(n);
  const prof: P[] = [];
  const cuts: ((p: { y: number; z: number }) => number)[] = [(p) => p.z - 100, (p) => p.z - 232, (p) => p.z - 286, (p) => (p.z > 400 ? p.y - 5290 : 1)];
  raw.forEach((a, i) => {
    prof.push({ y: a.y, z: a.z, ny: a.my, nz: a.mz });
    const b = raw[i + 1];
    if (!b) return;
    const ts: number[] = [];
    for (const f of cuts) {
      const fa = f(a), fb = f(b);
      if (fa * fb < 0) ts.push(fa / (fa - fb));
    }
    for (const t of ts.sort((p, q) => p - q)) prof.push({ y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, ny: a.my + (b.my - a.my) * t, nz: a.mz + (b.mz - a.mz) * t });
  });
  const XE = S.GOAL_W - S.R_EDGE;
  const xs = [-XE, -752, -553, -527, -313, -287, -13, 13, 287, 313, 527, 553, 752, XE];
  const row = (i: number) => {
    const y = (prof[i].y + prof[i + 1].y) / 2, z = (prof[i].z + prof[i + 1].z) / 2;
    if (z < 100 || (z > 232 && z < 286) || (z > 400 && y < 5290)) return 'solid';
    return z < 232 ? 'low' : 'high';
  };
  const solid = (i: number, j: number): boolean => {
    if (i < 1 || i >= prof.length - 1 || j < 0 || j >= xs.length - 1) return true;
    const r = row(i), m = Math.abs((xs[j] + xs[j + 1]) / 2);
    if (r === 'solid' || m > 752) return true;
    if (r === 'low') return m < 13 || (m > 287 && m < 313) || (m > 527 && m < 553);
    return m > 287 && m < 313;
  };
  const at = (i: number, x: number, o = 0): V3 => [x, prof[i].y - prof[i].ny * o, prof[i].z - prof[i].nz * o];
  for (let i = 1; i < prof.length - 1; i++) {
    const f: V3 = [0, prof[i].ny + prof[i + 1].ny, prof[i].nz + prof[i + 1].nz];
    const out: V3 = [0, -f[1], -f[2]];
    for (let j = 0; j < xs.length - 1; j++) {
      const a = xs[j], b = xs[j + 1];
      if (!solid(i, j)) {
        quad(glass, at(i, a), at(i, b), at(i + 1, b), at(i + 1, a), f);
        continue;
      }
      quad(metal, at(i, a), at(i, b), at(i + 1, b), at(i + 1, a), f);
      if (outer) quad(metal, at(i, a, T), at(i, b, T), at(i + 1, b, T), at(i + 1, a, T), out);
      if (!solid(i, j - 1)) quad(metal, at(i, a), at(i, a, T), at(i + 1, a, T), at(i + 1, a), [-1, 0, 0]);
      if (!solid(i, j + 1)) quad(metal, at(i, b), at(i, b, T), at(i + 1, b, T), at(i + 1, b), [1, 0, 0]);
      const d: V3 = [0, prof[i + 1].y - prof[i].y, prof[i + 1].z - prof[i].z];
      if (!solid(i - 1, j)) quad(metal, at(i, a), at(i, a, T), at(i, b, T), at(i, b), [0, -d[1], -d[2]]);
      if (!solid(i + 1, j)) quad(metal, at(i + 1, a), at(i + 1, a, T), at(i + 1, b, T), at(i + 1, b), d);
    }
  }

  // ---- the rounded edges along the sides, and the sides
  const q = quarter(n);
  const ring = (i: number, k: number, o: number): V3 => {
    const e = S.R_EDGE * q[n - k][1];
    // (outward from the edge's own middle, near enough square to it)
    const a = (k / n) * (Math.PI / 2);
    const off = e - o * Math.cos(a);
    return [S.GOAL_W - S.R_EDGE * q[n - k][0] + o * Math.sin(a), raw[i].y + raw[i].my * off, raw[i].z + raw[i].mz * off];
  };
  const mid: V3 = [0, 5560, 300];
  const away = (p: V3, k: number): V3 => [(mid[0] - p[0]) * k, (mid[1] - p[1]) * k, (mid[2] - p[2]) * k];
  const side = raw.map((p): V2 => [p.y + p.my * S.R_EDGE, p.z + p.mz * S.R_EDGE]);
  const RIB = 34;
  const inside = raw.map((p): V2 => [p.y + p.my * (S.R_EDGE + RIB), p.z + p.mz * (S.R_EDGE + RIB)]);
  const POST = 5204;
  const lo = 276, hi = 322;
  for (const sx of [-1, 1]) {
    const m = (p: V3): V3 => [sx * p[0], p[1], p[2]];
    for (let i = 0; i < raw.length - 1; i++)
      for (let k = 0; k < n; k++) {
        const c = ring(i, k, 0);
        quad(metal, m(c), m(ring(i, k + 1, 0)), m(ring(i + 1, k + 1, 0)), m(ring(i + 1, k, 0)), m(away(c, 1)));
        if (outer) quad(metal, m(ring(i, k, T)), m(ring(i, k + 1, T)), m(ring(i + 1, k + 1, T)), m(ring(i + 1, k, T)), m(away(c, -1)));
      }
    const slab = (p: V2[], walls = true) => {
      if (p.length < 3) return;
      const c: V2 = [p.reduce((a, b) => a + b[0], 0) / p.length, p.reduce((a, b) => a + b[1], 0) / p.length];
      const X = (v: V2, o: number) => metal.vert(sx * (S.GOAL_W + o), s * v[0], v[1]);
      for (let i = 1; i < p.length - 1; i++) {
        metal.tri(X(p[0], 0), X(p[i], 0), X(p[i + 1], 0), -sx, 0, 0);
        if (outer) metal.tri(X(p[0], T), X(p[i], T), X(p[i + 1], T), sx, 0, 0);
      }
      if (walls)
        p.forEach((a, i) => {
          const b = p[(i + 1) % p.length];
          let ny = b[1] - a[1], nz = a[0] - b[0];
          if (ny * (a[0] - c[0]) + nz * (a[1] - c[1]) < 0) [ny, nz] = [-ny, -nz];
          metal.quad(X(a, 0), X(b, 0), X(b, T), X(a, T), 0, s * ny, nz);
        });
    };
    const pane = (p: V2[]) => {
      if (p.length < 3) return;
      const X = (v: V2) => glass.vert(sx * S.GOAL_W, s * v[0], v[1]);
      for (let i = 1; i < p.length - 1; i++) glass.tri(X(p[0]), X(p[i]), X(p[i + 1]), -sx, 0, 0);
    };
    // the rib round the outline, the post at the mouth
    for (let i = 0; i < raw.length - 1; i++) slab(clip([side[i], side[i + 1], inside[i + 1], inside[i]], 1, 0, POST));
    slab(clip(side, -1, 0, -POST));
    // the opening: the lit rail across it, a leaning strut above and below, windows between
    const open = clip(inside, 1, 0, POST);
    slab(clip(clip(open, 0, 1, lo), 0, -1, -hi));
    for (const part of [clip(open, 0, -1, -lo), clip(open, 0, 1, hi)]) {
      const up = part[0][1] >= hi - 1 || part.some((v) => v[1] > hi + 1);
      const [ax, k] = up ? [5520, 0.5] : [5430, -0.35];
      const w = 15;
      const z0 = up ? hi : lo;
      const c = ax - k * z0;
      pane(clip(part, -1, k, -(c - w)));
      slab(clip(clip(part, 1, -k, c - w), -1, k, -(c + w)));
      pane(clip(part, 1, -k, c + w));
    }
    // lights: dashes along the side rail (a hair proud of it)
    const X = sx * (S.GOAL_W - 1.2);
    const dash = (y0: number, y1: number, z0: number, z1: number) => quad(strip, [X, y0, z0], [X, y1, z0], [X, y1, z1], [X, y0, z1], [-sx, 0, 0]);
    for (let y = 5236; y < 5730; y += 128) dash(y, y + 104, 290, 308);
    // (past y 5180: what's nearer the wall is hidden from behind it, see goal())
    dash(5183, 5201, 262, 336);
    // round the foot of the post: the light sweeping down over the ramp to the grass
    const foot = (k: number, j: number): V3 => {
      const u = S.R_POST * q[k][0], z = S.R_POST * q[k][1];
      const r = S.BEVEL + u;
      const a = (j * Math.PI) / 2;
      return [sx * (S.GOAL_W + S.BEVEL - r * Math.sin(a) - 0.8), S.Y + S.BEVEL - r * Math.cos(a) - 0.8, z + 1.2];
    };
    for (let k = 0; k < n; k++) {
      const w = (i: number) => 5.5 / (S.BEVEL + S.R_POST * q[i][0] + 6);
      const a = 0.5 - w(k), b = 0.5 + w(k), a1 = 0.5 - w(k + 1), b1 = 0.5 + w(k + 1);
      quad(strip, foot(k, a), foot(k, b), foot(k + 1, b1), foot(k + 1, a1), [-sx, -1, 1]);
    }

    // ---- the frame: a band round the mouth on the back wall, following the ramp down to the grass
    const W = S.GOAL_W + S.BEVEL;
    const R = S.R_EDGE + S.BEVEL;
    type F = { p: (d: number, o: number) => V3; f: V3 };
    const path: F[] = [];
    const rq = quarter(n);
    for (let k = n; k >= 1; k--) {
      const a = (k / n) * (Math.PI / 2);
      path.push({ p: (d, o) => [sx * (W + d), S.Y - S.R_POST * rq[k][0] - o * Math.cos(a), S.R_POST * rq[k][1] + o * Math.sin(a)], f: [0, -1, 0.5] });
    }
    path.push({ p: (d, o) => [sx * (W + d), S.Y - o, S.R_POST], f: [0, -1, 0] });
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * (Math.PI / 2);
      path.push({ p: (d, o) => [sx * (W - R + (R + d) * Math.cos(a)), S.Y - o, S.GOAL_H - S.R_EDGE + (R + d) * Math.sin(a)], f: [0, -1, 0] });
    }
    path.push({ p: (d, o) => [0, S.Y - o, S.GOAL_H + S.BEVEL + d], f: [0, -1, 0] });
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const band = (g: M, d0: number, d1: number, o: number) => quad(g, a.p(d0, o), a.p(d1, o), b.p(d1, o), b.p(d0, o), a.f);
      band(frame, 0, FRAME_W, 1.6);
      band(strip, 7, 15, 2.6);
      band(strip, FRAME_W - 14, FRAME_W - 6, 2.6);
      if (i >= n) {
        // (its thickness behind the wall)
        const e0 = a.p(FRAME_W, 1.6), e1 = b.p(FRAME_W, 1.6), e2 = b.p(FRAME_W, -46), e3 = a.p(FRAME_W, -46);
        const c: V3 = [sx * 500, 5120, 300];
        quad(frame, e0, e1, e2, e3, [e0[0] - c[0], 0, e0[2] - c[2]]);
        if (outer) quad(frame, a.p(-6, -46), a.p(FRAME_W, -46), b.p(FRAME_W, -46), b.p(-6, -46), [0, 1, 0]);
      }
    }
    // the wing from its shoulder down to the boards: a beam, a line of light on it, mesh under it
    const w0: V2 = [W + FRAME_W - 14, 706], w1: V2 = [W + FRAME_W + 420, 462];
    const h = 26, y0 = S.Y + 12, y1 = S.Y + 50;
    const bm = (x: number, z: number, y: number): V3 => [sx * x, y, z];
    quad(frame, bm(w0[0], w0[1] - h, y0), bm(w1[0], w1[1] - h, y0), bm(w1[0], w1[1], y0), bm(w0[0], w0[1], y0), [0, -1, 0]);
    quad(frame, bm(w0[0], w0[1] - h, y1), bm(w1[0], w1[1] - h, y1), bm(w1[0], w1[1], y1), bm(w0[0], w0[1], y1), [0, 1, 0]);
    quad(frame, bm(w0[0], w0[1], y0), bm(w1[0], w1[1], y0), bm(w1[0], w1[1], y1), bm(w0[0], w0[1], y1), [0, 0, 1]);
    quad(frame, bm(w0[0], w0[1] - h, y0), bm(w1[0], w1[1] - h, y0), bm(w1[0], w1[1] - h, y1), bm(w0[0], w0[1] - h, y1), [0, 0, -1]);
    quad(strip, bm(w0[0], w0[1] - 9, y0 - 1), bm(w1[0], w1[1] - 9, y0 - 1), bm(w1[0], w1[1] - 3, y0 - 1), bm(w0[0], w0[1] - 3, y0 - 1), [0, -1, 0]);
    glass.quad(vt(glass, bm(w0[0], w0[1] - h, y0 + 6)), vt(glass, bm(w1[0], w1[1] - h, y0 + 6)), vt(glass, bm(w1[0], 436, y0 + 6)), vt(glass, bm(w0[0], 436, y0 + 6)), 0, -s, 0);
    for (const x of [W + FRAME_W + 120, W + FRAME_W + 260]) {
      const z = w0[1] + ((w1[1] - w0[1]) * (x - w0[0])) / (w1[0] - w0[0]) - 10;
      const [xa, xb] = sx > 0 ? [x - 6, x + 6] : [-x - 6, -x + 6];
      box(frame, xa, xb, y0 + 2, y0 + 20, 440, z);
    }
    // two lamps on the shoulder
    for (const x of [W - 150, W - 30]) {
      const top = S.GOAL_H + S.BEVEL + FRAME_W - (x > W - 100 ? 16 : 0);
      box(frame, sx * x - 30, sx * x + 30, S.Y + 4, S.Y + 44, top - 6, top + 8);
      const N = n === 8 ? 12 : 6;
      const dome = (j: number, k: number): V3 => {
        const a = (j / N) * Math.PI * 2, b = (k / 3) * (Math.PI / 2);
        return [sx * x + 21 * Math.cos(a) * Math.cos(b), S.Y + 24 + 17 * Math.sin(a) * Math.cos(b), top + 8 + 34 * Math.sin(b) ** 0.7];
      };
      for (let j = 0; j < N; j++) for (let k = 0; k < 3; k++) quad(lamp, dome(j, k), dome(j + 1, k), dome(j + 1, k + 1), dome(j, k + 1), [Math.cos(((j + 0.5) / N) * Math.PI * 2), Math.sin(((j + 0.5) / N) * Math.PI * 2), k * 0.6]);
    }
  }
  // the back rail's lights, and a line where the roof's panel ends
  const rail = (z: number) => {
    for (let i = 1; i < prof.length - 1; i++) if (prof[i].z <= z && prof[i + 1].z >= z && prof[i].y > 5700) {
      const t = (z - prof[i].z) / (prof[i + 1].z - prof[i].z);
      return prof[i].y + (prof[i + 1].y - prof[i].y) * t;
    }
    return S.GOAL_Y1;
  };
  const z0 = 251, z1 = 268;
  for (let x = -736; x < 700; x += 184) quad(strip, [x + 12, rail(z0) - 1.4, z0], [x + 172, rail(z0) - 1.4, z0], [x + 172, rail(z1) - 1.4, z1], [x + 12, rail(z1) - 1.4, z1], [0, -1, 0]);

  const geo = (m: M, crease = 0.45) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.v, 3));
    g.setIndex(m.t);
    return toCreasedNormals(g, crease);
  };
  return { metal: geo(metal), frame: geo(frame), strip: geo(strip), lamp: geo(lamp, 1.2), glass: geo(glass) };
}
