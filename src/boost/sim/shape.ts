/**
 * The standard arena's surface, in simulation cm: what the drawing (render/arena.ts) is built from. The
 * physics' own meshes are the same surfaces cut into the real arena's panels (tools/boost/arenamesh.py).
 *
 * The numbers were measured from recordings of the real game: each wheel's contact with the ground
 * gives a point of the surface and its slope to a few thousandths of a unit, and
 * tools/boost/arenafit.mjs checks this file against a hundred and fifty thousand of them. Every curve
 * is the same one: a quarter circle as a cubic curve, in eight flat steps.
 */

/** the quarter curve's handle, as a share of its radius */
const HANDLE = 0.5517;
/** the quarter curve in n steps, for a radius of 1: how far it is from each of the two faces it joins,
 * from (0, 1), where it leaves the first, to (1, 0) */
export function quarter(n = 8): [number, number][] {
  const r: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const f = (q: number) => 3 * q * q * (1 - q) * (1 - HANDLE) + q * q * q;
    // (the curve is its own mirror image: the other distance is the same curve run backwards)
    const a = f(t);
    const s = 1 - t;
    const b = s * s * s + 3 * t * s * s * (1 - HANDLE);
    r.push([a, b]);
  }
  return r;
}

export const SHAPE = {
  /** half width, half length, height; the corners cut where |x| + |y| = CORNER */
  X: 4096,
  Y: 5120,
  Z: 2048,
  CORNER: 8064,
  /** the ramp from the floor up the side walls and the corners */
  R_SIDE: 256,
  /** up the back walls, easing to R_POST by the goal between |x| = EASE1 and EASE0 */
  R_BACK: 160,
  R_POST: 96,
  EASE0: 960,
  EASE1: 1344,
  /** every wall into the ceiling */
  R_TOP: 512,
  /** the goal: half width, height, where its back is (|y|), the bevel round its mouth */
  GOAL_W: 896,
  GOAL_H: 640,
  GOAL_Y1: 6000,
  BEVEL: 8,
  /** its floor rises from here to FLOOR_Z at FLOOR_Y1, then curves up its back on R_IN */
  FLOOR_Y0: 5354.67,
  FLOOR_Y1: 5760,
  FLOOR_Z: 16,
  R_IN: 240,
  /** its roof slopes down from here into the curve over from the back, whose own top would be at TOP_Z */
  ROOF_Y0: 5344,
  TOP_Z: 496,
  /** the edges along its sides, all the way round */
  R_EDGE: 96,
} as const;

const smooth = (t: number) => {
  const q = Math.min(1, Math.max(0, t));
  return q * q * (3 - 2 * q);
};

/** the vertical joints between a wall and a corner panel (the side walls', the back walls'): how far off
 * the wall, how far along it */
const JOINT_SIDE: [number, number][] = [[0, 0], [3.85, 90.94], [15.48, 179.2], [35.01, 264.55], [62.57, 346.77], [98.28, 425.61], [142.26, 500.84], [194.64, 572.22], [256, 640]];
const JOINT_BACK: [number, number][] = [[0, 0], [3.87, 90.96], [15.55, 179.27], [35.16, 264.7], [62.81, 347], [98.6, 425.93], [142.66, 501.23], [195.09, 572.67], [256, 640]];
/** the ramp's radius through the back wall's joint, from the corner to the wall */
export const JOINT_R = [256, 251.65, 240.6, 225.38, 208.12, 190.82, 175.5, 164.35, 160];
/** where that joint ends on the back wall its ramp leans: the foot of it ends this much nearer the goal */
const LEAN = 43;

/** the back wall's ramp at |x| */
export const backR = (ax: number) => SHAPE.R_POST + (SHAPE.R_BACK - SHAPE.R_POST) * smooth((ax - SHAPE.EASE0) / (SHAPE.EASE1 - SHAPE.EASE0));

/** a place along the foot of the wall: where the wall stands, the way out of the arena (mx, my: longer
 * than 1 where the wall bends, so a step along it keeps its distance from both sides of the bend) and
 * the floor ramp's radius there */
export interface Station {
  x: number;
  y: number;
  mx: number;
  my: number;
  r: number;
  /** on the flat side wall, or the back wall, or neither (a corner or a joint) */
  on: 'side' | 'back' | 'corner';
}

/** the wall's foot all the way round, counter-clockwise from the middle of the +x wall. step: the most
 * between two places on the straights; joint: how many of the joint's eight steps to keep (8 or 4) */
export function wallLoop(step = 320, joint: 8 | 4 = 8): Station[] {
  const S = SHAPE;
  type P = [number, number, number, Station['on'], number?];
  const q: P[] = [];
  const line = (n: number, f: (t: number) => P) => {
    for (let i = 0; i < n; i++) q.push(f(i / n));
  };
  const y0 = 3584;
  const x0 = 2560;
  line(Math.ceil(y0 / step), (t) => [S.X, y0 * t, S.R_SIDE, 'side']);
  const js = 8 / joint;
  for (let i = 0; i <= 8; i += js) q.push([S.X - JOINT_SIDE[i][0], y0 + JOINT_SIDE[i][1], S.R_SIDE, i === 0 ? 'side' : 'corner', i === 0 ? 0 : i === 8 ? 45 : undefined]);
  const a = [S.X - 256, y0 + 640];
  const b = [x0 + 640, S.Y - 256];
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  for (let i = 1; i < n; i++) q.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, S.R_SIDE, 'corner']);
  for (let i = 0; i <= 8; i += js) q.push([x0 + JOINT_BACK[8 - i][1], S.Y - JOINT_BACK[8 - i][0], JOINT_R[i], i === 8 ? 'back' : 'corner', i === 0 ? 45 : i === 8 ? 90 : undefined]);
  const xs = new Set<number>([1344, 1280, 1216, 1152, 1088, 1024, 960, S.GOAL_W + S.BEVEL]);
  const m = Math.max(1, Math.ceil((x0 - 1344) / step));
  for (let i = 1; i < m; i++) xs.add(x0 + ((1344 - x0) * i) / m);
  for (const x of [...xs].sort((p, r) => r - p)) q.push([x, S.Y, backR(x), 'back']);
  q.push([0, S.Y, S.R_POST, 'back']);
  // the four quarters
  const all: P[] = [];
  const mir = (l: P[], sx: number, sy: number, rev: boolean) => {
    const c = l.map(([x, y, r, on, az]) => [x * sx, y * sy, r, on, az] as P);
    return rev ? c.reverse() : c;
  };
  const half = [...q.slice(0, -1), ...mir(q, -1, 1, true)]; // +x wall's middle round to the −x wall's middle
  all.push(...half.slice(0, -1), ...mir(half, 1, -1, true).slice(0, -1));
  const N = all.length;
  const dir = (i: number) => {
    const p = all[(i + N) % N];
    const s = all[(i + 1 + N) % N];
    const l = Math.hypot(s[0] - p[0], s[1] - p[1]);
    return [(s[1] - p[1]) / l, -(s[0] - p[0]) / l];
  };
  return all.map(([x, y, r, on, az], i) => {
    const n0 = dir(i - 1);
    const n1 = dir(i);
    let mx = n0[0] + n1[0];
    let my = n0[1] + n1[1];
    const k = 2 / (mx * mx + my * my);
    mx *= k;
    my *= k;
    if (az !== undefined) {
      // (where a joint starts and ends its profile stands square to the straight wall)
      mx = Math.cos((az * Math.PI) / 180) * (Math.sign(x) || 1);
      my = Math.sin((az * Math.PI) / 180) * (Math.sign(y) || 1);
    }
    return { x, y, mx, my, r, on };
  });
}

/** the goal seen from the side: (y, z) from the floor at its mouth round the back to the roof at its
 * mouth, with the way into the open air at each (longer than 1 at the bends) */
export function goalProfile(n: 8 | 4 = 8): { y: number; z: number; my: number; mz: number }[] {
  const S = SHAPE;
  const q = quarter(n);
  const p: [number, number][] = [
    [S.Y + S.BEVEL, 0],
    [S.FLOOR_Y0, 0],
  ];
  for (let k = n; k >= 0; k--) p.push([S.GOAL_Y1 - S.R_IN * q[k][0], S.FLOOR_Z + S.R_IN * q[k][1]]);
  // (that ran from the floor's end up to the back: distance to the back = the curve's first number)
  for (let k = 1; k <= (n * 6) / 8; k++) p.push([S.GOAL_Y1 - S.R_IN * q[k][0], S.TOP_Z - S.R_IN * q[k][1]]);
  p.push([S.ROOF_Y0, S.GOAL_H], [S.Y + S.BEVEL, S.GOAL_H]);
  const N = p.length;
  const nrm = (i: number) => {
    const [y0, z0] = p[i];
    const [y1, z1] = p[i + 1];
    const l = Math.hypot(y1 - y0, z1 - z0);
    return [-(z1 - z0) / l, (y1 - y0) / l];
  };
  return p.map(([y, z], i) => {
    if (i === 0) return { y, z, my: 0, mz: 1 };
    if (i === N - 1) return { y, z, my: 0, mz: -1 };
    const a = nrm(i - 1);
    const b = nrm(i);
    const my = a[0] + b[0];
    const mz = a[1] + b[1];
    const k = 2 / (my * my + mz * mz);
    return { y, z, my: my * k, mz: mz * k };
  });
}

export interface TriMesh {
  v: number[];
  t: number[];
}
/** triangles built up vertex by vertex (shared where they meet), each wound to face (fx, fy, fz) */
export function triMesh(): TriMesh & { vert(x: number, y: number, z: number): number; tri(a: number, b: number, c: number, fx: number, fy: number, fz: number): void; quad(a: number, b: number, c: number, d: number, fx: number, fy: number, fz: number): void } {
  const v: number[] = [];
  const t: number[] = [];
  const key = new Map<string, number>();
  const tri = (a: number, b: number, c: number, fx: number, fy: number, fz: number) => {
    if (a === b || b === c || a === c) return;
    const ax = v[a * 3], ay = v[a * 3 + 1], az = v[a * 3 + 2];
    const ux = v[b * 3] - ax, uy = v[b * 3 + 1] - ay, uz = v[b * 3 + 2] - az;
    const wx = v[c * 3] - ax, wy = v[c * 3 + 1] - ay, wz = v[c * 3 + 2] - az;
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (nx * nx + ny * ny + nz * nz < 1e-6) return;
    if (nx * fx + ny * fy + nz * fz >= 0) t.push(a, b, c);
    else t.push(a, c, b);
  };
  return {
    v,
    t,
    vert(x, y, z) {
      const k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
      let i = key.get(k);
      if (i === undefined) {
        i = v.length / 3;
        v.push(x, y, z);
        key.set(k, i);
      }
      return i;
    },
    tri,
    quad(a, b, c, d, fx, fy, fz) {
      tri(a, b, c, fx, fy, fz);
      tri(a, c, d, fx, fy, fz);
    },
  };
}

/** the outline of the goal's mouth where the bevel starts (e = 0, inside) or ends (e = BEVEL, on the back
 * wall): up the −x post, over, down the +x post: (x, z, the way out: ox, oz) */
function mouth(n: 8 | 4): { x: number; z: number; ox: number; oz: number }[] {
  const S = SHAPE;
  const q = quarter(n);
  const o: { x: number; z: number; ox: number; oz: number }[] = [{ x: S.GOAL_W, z: S.R_EDGE, ox: 1, oz: 0 }];
  for (let k = 0; k <= n; k++) {
    const x = S.GOAL_W - S.R_EDGE * q[k][0];
    const z = S.GOAL_H - S.R_EDGE * q[k][1];
    const a = (k / n) * (Math.PI / 2);
    o.push({ x, z, ox: Math.cos(a), oz: Math.sin(a) });
  }
  return o;
}

/**
 * The goal on end s (±1), every triangle facing the open air:
 * - `inner`: the box behind the mouth (floorToo: with the flat part of its floor)
 * - `frame`: the bevel round the mouth
 * - `corners`: the back wall round the mouth's top corners
 * - `ramps`: the floor ramp turning round the foot of each post into the goal
 */
export function goalSurfaces(s: 1 | -1, n: 8 | 4 = 8, floorToo = true): { inner: TriMesh; frame: TriMesh; corners: TriMesh; ramps: TriMesh } {
  const S = SHAPE;
  const q = quarter(n);
  const prof = goalProfile(n);
  const inner = triMesh();
  const mid = [0, s * 5560, 300];
  // a point of the edge along a side: profile place i, k steps from the profile (0) to the side (n)
  const edge = (i: number, sx: number, k: number) => {
    const p = prof[i];
    const off = S.R_EDGE * q[n - k][1]; // how far in from the floor, back or roof
    const x = S.GOAL_W - S.R_EDGE * q[n - k][0];
    return inner.vert(sx * x, s * (p.y + p.my * off), p.z + p.mz * off);
  };
  const face = (a: number, b: number, c: number, d: number) => {
    const v = inner.v;
    const cx = (v[a * 3] + v[c * 3]) / 2;
    const cy = (v[a * 3 + 1] + v[c * 3 + 1]) / 2;
    const cz = (v[a * 3 + 2] + v[c * 3 + 2]) / 2;
    inner.quad(a, b, c, d, mid[0] - cx, mid[1] - cy, mid[2] - cz);
  };
  for (let i = 0; i < prof.length - 1; i++) {
    if (i > 0 || floorToo) face(edge(i, -1, 0), edge(i, 1, 0), edge(i + 1, 1, 0), edge(i + 1, -1, 0));
    for (const sx of [-1, 1]) for (let k = 0; k < n; k++) face(edge(i, sx, k), edge(i, sx, k + 1), edge(i + 1, sx, k + 1), edge(i + 1, sx, k));
  }
  // the flat sides, inside the edges
  for (const sx of [-1, 1]) {
    const ring = prof.map((_, i) => edge(i, sx, n));
    const c = inner.vert(sx * S.GOAL_W, s * 5560, 290);
    for (let i = 0; i < ring.length; i++) inner.tri(c, ring[i], ring[(i + 1) % ring.length], -sx, 0, 0);
  }

  const frame = triMesh();
  const corners = triMesh();
  const m = mouth(n);
  for (const sx of [-1, 1]) {
    const inP = (i: number) => frame.vert(sx * m[i].x, s * (S.Y + S.BEVEL), m[i].z);
    const outX = (i: number) => m[i].x + m[i].ox * S.BEVEL;
    const outZ = (i: number) => m[i].z + m[i].oz * S.BEVEL;
    const outP = (i: number) => frame.vert(sx * outX(i), s * S.Y, outZ(i));
    for (let i = 0; i < m.length - 1; i++) {
      const ox = (m[i].ox + m[i + 1].ox) / 2;
      const oz = (m[i].oz + m[i + 1].oz) / 2;
      frame.quad(inP(i), outP(i), outP(i + 1), inP(i + 1), -sx * ox, -s, -oz);
    }
    const e = m.length - 1;
    frame.quad(inP(e), outP(e), frame.vert(0, s * S.Y, S.GOAL_H + S.BEVEL), frame.vert(0, s * (S.Y + S.BEVEL), S.GOAL_H), 0, -s, -1);
    // the wall outside the rounded top corner
    const far = corners.vert(sx * (S.GOAL_W + S.BEVEL), s * S.Y, S.GOAL_H + S.BEVEL);
    for (let i = 1; i < e; i++) corners.tri(far, corners.vert(sx * outX(i), s * S.Y, outZ(i)), corners.vert(sx * outX(i + 1), s * S.Y, outZ(i + 1)), 0, -s, 0);
  }

  // round the foot of each post: the back wall's ramp turning into the goal's side
  const ramps = triMesh();
  for (const sx of [-1, 1]) {
    // ring k: 0 the ramp's top … n its toe; j round the post from the back wall to the goal's side
    const at = (k: number, j: number) => {
      const u = S.R_POST * q[k][0];
      const z = S.R_POST * q[k][1];
      const r = S.BEVEL + u;
      const cx = S.GOAL_W + S.BEVEL - r * (1 - q[n - j][0]);
      const cy = S.Y + S.BEVEL - r * (1 - q[j][0]);
      return ramps.vert(sx * cx, s * cy, z);
    };
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) ramps.quad(at(k, j), at(k, j + 1), at(k + 1, j + 1), at(k + 1, j), -sx * (j + 0.5), -s * (n - j - 0.5), (k + 0.5) * 1.4);
  }
  return { inner, frame, corners, ramps };
}

/** true where the back wall is open into the goal (|x|, z on the wall's plane) */
export function inMouth(ax: number, z: number): boolean {
  const S = SHAPE;
  const W = S.GOAL_W + S.BEVEL;
  const H = S.GOAL_H + S.BEVEL;
  if (ax >= W || z >= H) return false;
  const r = S.R_EDGE + S.BEVEL;
  const qx = ax - (W - r);
  const qz = z - (H - r);
  return qx <= 0 || qz <= 0 || Math.hypot(qx, qz) < r;
}

/** the arena's shell for the physics: the ramps, the walls and the curves into the ceiling, without what
 * RocketSim makes as endless planes of its own (the floor, the ceiling, the flat of the side walls) */
export function shellMesh(): TriMesh {
  const S = SHAPE;
  const m = triMesh();
  const L = wallLoop(1024);
  const q = quarter(8);
  const ring = (i: number, k: number) => {
    const p = L[i % L.length];
    // k 0…8 up the floor's ramp, 9…17 into the ceiling
    const [u, z] = k <= 8 ? [p.r * q[8 - k][0], p.r * q[8 - k][1]] : [S.R_TOP * q[k - 9][0], S.Z - S.R_TOP * q[k - 9][1]];
    const lean = k < 8 && p.on === 'back' && Math.abs(p.x) === 2560 ? (Math.sign(p.x) * LEAN * (8 - k)) / 8 : 0;
    return m.vert(p.x - p.mx * u - lean, p.y - p.my * u, z);
  };
  for (let i = 0; i < L.length; i++) {
    const a = L[i];
    const b = L[(i + 1) % L.length];
    const fx = -(a.mx + b.mx);
    const fy = -(a.my + b.my);
    const W = S.GOAL_W + S.BEVEL + 1e-6;
    const over = a.on === 'back' && b.on === 'back' && Math.abs(a.x) <= W && Math.abs(b.x) <= W;
    for (let k = 0; k < 17; k++) {
      const flat = k === 8;
      if (flat && a.on === 'side' && b.on === 'side') continue;
      if (over && k < 8) continue;
      const fz = k < 8 ? k + 0.5 : flat ? 0 : -(k - 8);
      const nz = k < 8 ? (8 - k) / 3 : flat ? 0 : fz;
      if (over && flat) {
        const h = S.GOAL_H + S.BEVEL;
        m.quad(m.vert(a.x, a.y, h), ring(i, 9), ring(i + 1, 9), m.vert(b.x, b.y, h), fx, fy, 0);
      } else m.quad(ring(i, k), ring(i, k + 1), ring(i + 1, k + 1), ring(i + 1, k), fx, fy, nz);
    }
  }
  return m;
}
