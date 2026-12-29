/** The end of Sandspur Lane at the house's gate (docs/biscayne/GROUND.md). The map ends the lane in a round turning place that ran through the gate into the yard: a smooth grey fan. Here it is cut off as the tile
 *  is unpacked: the asphalt keeps the lane's width and breaks off in a ragged lip 1.7 m short of the fence; what was beyond is the lot's own ground, level with it. Called by worker.ts for one tile and one region file:
 *  the triangles (drawn and driven on), the line of the asphalt's edge (the distance maps) and the patches laid on it */
export const GATE = { tile: '-12_22', region: '-2_2' };
const T = 256, X0 = -12 * T, Z0 = 22 * T, KASPHALT = 0, KSTEP = 3, KSOIL = 5, FLAT = 1.301, LIP = 1.322;
/** the house's frame (tools/biscayne/blender/house): x along the shore, z inland to the lane */
export const HOUSE = { x: -2934.78, z: 5769.57, cos: .8115, sin: .5843 };
const { x: HX, z: HZ, cos: C, sin: S } = HOUSE;
const local = (x: number, z: number): [number, number] => [(x - HX) * C - (z - HZ) * S, (x - HX) * S + (z - HZ) * C];
const world = (lx: number, lz: number): [number, number] => [HX + lx * C + lz * S, HZ - lx * S + lz * C];
/** the new edge, from the lane's left side round its end to its right side (the first and last corners are the old edge's own) */
const BASE: [number, number][] = [[4.93, 22.56], [4.93, 20.6], [4.86, 19], [4.66, 17.55], [4.38, 16.6], [3.98, 15.95], [3.72, 15.5], [4.35, 15.24], [5.3, 15.36], [5.95, 15.2], [6.2, 15.62], [6.55, 15.58], [6.8, 15.28], [7.8, 15.42], [8.7, 15.22], [9.05, 15.55], [9.5, 15.5], [9.8, 15.18], [10.75, 15.3], [11.2, 15.62], [10.78, 16.1], [10.32, 16.9], [10.03, 18.2], [9.95, 20], [9.94, 22.28]];
/** the point all of that edge is seen from: the edge is torn along the rays from it, so it never doubles back */
const O: [number, number] = [7.45, 19];
const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const vn = (s: number) => { const i = Math.floor(s), f = s - i; return (hash(i) + (hash(i + 1) - hash(i)) * f * f * (3 - 2 * f)) * 2 - 1; };
/** the edge in small pieces, torn: bays of a few hands, bites of one */
const OUT: [number, number][] = (() => { const L: number[] = [0]; for (let i = 1; i < BASE.length; i++) L.push(L[i - 1] + Math.hypot(BASE[i][0] - BASE[i - 1][0], BASE[i][1] - BASE[i - 1][1])); const total = L[L.length - 1], out: [number, number][] = [];
  for (let i = 1; i < BASE.length; i++) { const n = Math.max(1, Math.ceil((L[i] - L[i - 1]) / .13)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, x = BASE[i - 1][0] + (BASE[i][0] - BASE[i - 1][0]) * t, z = BASE[i - 1][1] + (BASE[i][1] - BASE[i - 1][1]) * t, s = L[i - 1] + (L[i] - L[i - 1]) * t;
    const end = Math.min(1, s / .8, (total - s) / .8), d = (vn(s / .83) * .09 + vn(s / .29 + 9) * .07 + vn(s / .12 + 4) * .03 - Math.max(0, vn(s / .41 + 17) - .45) * .42) * end /* (and here and there a piece broken out) */, dx = x - O[0], dz = z - O[1], r = Math.hypot(dx, dz); out.push([x + dx / r * d, z + dz / r * d]); } }
  return out; })();
const ANG: number[] = (() => { const a = OUT.map(([x, z]) => Math.atan2(z - O[1], x - O[0])); for (let i = 1; i < a.length; i++) while (a[i] < a[i - 1] - 3) a[i] += Math.PI * 2; return a; })();
/** metres inside the new edge along the ray from O (under 0 = beyond it); above the lane's end: a lot */
const inside = (lx: number, lz: number) => { let a = Math.atan2(lz - O[1], lx - O[0]); while (a < ANG[0]) a += Math.PI * 2; if (a > ANG[ANG.length - 1]) return 9; let lo = 0, hi = ANG.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ANG[m] <= a) lo = m; else hi = m; }
  const [ax, az] = OUT[lo], [bx, bz] = OUT[hi], ux = Math.cos(a), uz = Math.sin(a), ex = bx - ax, ez = bz - az, den = ux * ez - uz * ex, R = Math.abs(den) > 1e-9 ? ((ax - O[0]) * ez - (az - O[1]) * ex) / den : Math.hypot(ax - O[0], az - O[1]); return R - Math.hypot(lx - O[0], lz - O[1]); };
const near = (lx: number, lz: number) => lz < 22.6 && (lx - 7.45) ** 2 + (lz - 16) ** 2 < 72;
/** at the lane's torn end */ export const gateNear = (x: number, z: number) => near(...local(x, z));
/** is this place of the world asphalt that is no longer there? */
export const gateCut = (x: number, z: number) => { const [lx, lz] = local(x, z); return near(lx, lz) && inside(lx, lz) < .03; };

/** the two wheel tracks of the drive, in the house's frame: their middle line at `mid` (+ `bend` out at the lane), each `half` to a side; from under the truck (`from`) to the lane's torn end (`to`).
 *  keys.ts draws them, lawn.ts lets no blade stand in them and grass stand between, ground/keysmask.py has the same numbers */
export const RUT = { mid: 7.115, bend: .25, half: .785, from: 1.4, to: 16.6 };
const ss = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** how much of a track (0..1) and of the crest of grass between them there is at a place of the world */
export function lotRut(x: number, z: number): [number, number] {
  const [lx, lz] = local(x, z); if (Math.abs(lx - 7.3) > 2 || lz < RUT.from || lz > RUT.to) return [0, 0];
  const sx = Math.abs(lx - RUT.mid - RUT.bend * ss(10.5, 16.4, lz)), run = ss(RUT.from, RUT.from + 1.2, lz) * ss(RUT.to, RUT.to - 1, lz);
  return [ss(.21, .09, Math.abs(sx - RUT.half)) * run, ss(.55, .35, sx) * run];
}

/** a corner: lx, y, lz, normal, road frame */
type V = number[];
const clip = (p: V[], f: (v: V) => number): V[] => { const o: V[] = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], fa = f(a), fb = f(b); if (fa >= 0) o.push(a); if (fa * fb < 0) { const t = fa / (fa - fb); o.push(a.map((v, k) => v + (b[k] - v) * t)); } } return o; };
const area = (p: V[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[2] - b[0] * a[2]; } return s / 2; };

/** beside the neighbour's fence the map cuts the ground off upright, a third of a metre high and as straight as a kerb: one long sliver between the lane's edge and one corner. The corner goes back from the lane
 *  onto the ground as it lies there (nothing behind it moves) and the sliver becomes a low bank of the shoulder's own stones, as on the lane's other side */
const BANK = { x: 160.016, z: 160.016, nx: -.7799, nz: .6259, back: .55 };
function bank(pos: Float32Array, nrm: Int8Array, idx: Uint32Array, kind: Uint8Array) {
  let v = -1; for (let i = 0; i < pos.length && v < 0; i += 3) if (Math.abs(pos[i] - BANK.x) < .02 && Math.abs(pos[i + 2] - BANK.z) < .02) v = i / 3; if (v < 0) return;
  const x = pos[v * 3] + BANK.nx * BANK.back, z = pos[v * 3 + 2] + BANK.nz * BANK.back; let y = NaN;
  for (let f = 0; f < kind.length; f++) { const t = [idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2]]; if (!t.includes(v)) continue; const [a, b, c] = t.map((q) => q * 3), ux = pos[b] - pos[a], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wz = pos[c + 2] - pos[a + 2], det = ux * wz - uz * wx; if (Math.abs(det) < 2) continue;
    const s = ((x - pos[a]) * wz - (z - pos[a + 2]) * wx) / det, r = (ux * (z - pos[a + 2]) - uz * (x - pos[a])) / det; if (s >= 0 && r >= 0 && s + r <= 1) y = pos[a + 1] + s * (pos[b + 1] - pos[a + 1]) + r * (pos[c + 1] - pos[a + 1]); }
  if (y !== y) return; pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nrm[v * 3] = 36; nrm[v * 3 + 1] = 118; nrm[v * 3 + 2] = -29;
}

export function cutGate(a: { pos: Float32Array; nrm: Int8Array; road: Float32Array; idx: Uint32Array; kind: Uint8Array }) {
  const { pos, nrm, road, idx, kind } = a, nv = pos.length / 3, P: number[] = [], N: number[] = [], R: number[] = [], I: number[] = [], K: number[] = [], seen = new Map<string, number>();
  const corner = (i: number): V => { const [lx, lz] = local(X0 + pos[i * 3], Z0 + pos[i * 3 + 2]); return [lx, pos[i * 3 + 1], lz, nrm[i * 3] * C - nrm[i * 3 + 2] * S, nrm[i * 3 + 1], nrm[i * 3] * S + nrm[i * 3 + 2] * C, road[i * 2], road[i * 2 + 1]]; };
  const put = (v: V, k: number) => { const [x, z] = world(v[0], v[2]), key = `${Math.round(v[0] * 2e3)},${Math.round(v[2] * 2e3)},${Math.round(v[1] * 2e3)},${Math.round(v[6] * 50)},${Math.round(v[7] * 50)},${k}`; let i = seen.get(key); if (i === undefined) { seen.set(key, i = nv + P.length / 3); P.push(x - X0, v[1], z - Z0); N.push(Math.round(v[3] * C + v[5] * S), Math.round(v[4]), Math.round(-v[3] * S + v[5] * C)); R.push(v[6], v[7]); } return i; };
  /* which way round the tile winds a face that looks up */
  let up = 0; for (let f = 0; f < kind.length && !up; f++) { if (kind[f] !== KASPHALT) continue; const s = area([corner(idx[f * 3]), corner(idx[f * 3 + 1]), corner(idx[f * 3 + 2])]); if (Math.abs(s) > .05) up = Math.sign(s); }
  const fan = (p: V[], k: number) => { if (p.length < 3 || Math.abs(area(p)) < 2e-5) return; const q = area(p) * up > 0 ? p : [...p].reverse(); for (let i = 2; i < q.length; i++) { const t = [put(q[0], k), put(q[i - 1], k), put(q[i], k)]; if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) { I.push(...t); K.push(k); } } };
  const low = (p: V[]) => p.map((v) => { const d = inside(v[0], v[2]); return d > 8 ? v : [v[0], Math.min(v[1], LIP + .05 * Math.max(0, d)), ...v.slice(2)]; });
  const soil = (p: V[]) => fan(p.map((v) => [v[0], FLAT, v[2], 0, 127, 0, 0, 0]), KSOIL);
  /* the broken face of the asphalt, down to the ground: crumbled, so a slope as wide as it is high and a little more */
  const skirt = (p: V, q: V) => { const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz); if (l < .004) return; let nx = dz / l, nz = -dx / l; if (nx * (p[0] - O[0]) + nz * (p[2] - O[1]) < 0) { nx = -nx; nz = -nz; }
    const at = (v: V, y: number, out: number): V => [v[0] + nx * out, y, v[2] + nz * out, nx * 60, 112, nz * 60, v[6], v[7]], top = [at(p, p[1], 0), at(q, q[1], 0)], bot = [at(p, FLAT, .035), at(q, FLAT, .035)];
    /* seen from outside: round the same way as the faces that look up */
    const order = (dz * nx - dx * nz) * up > 0 ? [top[0], bot[0], bot[1], top[1]] : [top[1], bot[1], bot[0], top[0]]; const t = order.map((v) => put(v, KSTEP)); I.push(t[0], t[1], t[2], t[0], t[2], t[3]); K.push(KSTEP, KSTEP); };
  for (let f = 0; f < kind.length; f++) { const k = kind[f], tri = [idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2]], keep = () => { I.push(...tri); K.push(k); };
    if (k !== KASPHALT && k !== KSTEP) { keep(); continue; } const t = tri.map(corner);
    if (k === KSTEP) { if (!t.every((v) => near(v[0], v[2]))) keep(); continue; }
    if (Math.max(t[0][0], t[1][0], t[2][0]) < 0 || Math.min(t[0][0], t[1][0], t[2][0]) > 15 || Math.min(t[0][2], t[1][2], t[2][2]) > 22.6) { keep(); continue; }
    const ray = (i: number) => { const c = Math.cos(ANG[i]), s = Math.sin(ANG[i]); return (v: V) => c * (v[2] - O[1]) - s * (v[0] - O[0]); }, first = ray(0), last = ray(OUT.length - 1);
    /* above the lane's end, between the two sides: as it was */
    fan(low(clip(clip(t, last), (v) => -first(v))), KASPHALT);
    for (let i = 0; i + 1 < OUT.length; i++) { const h0 = ray(i), h1 = ray(i + 1), w = clip(clip(t, h0), (v) => -h1(v)); if (w.length < 3 || Math.abs(area(w)) < 2e-5) continue;
      const [ax, az] = OUT[i], [bx, bz] = OUT[i + 1], l = Math.hypot(bx - ax, bz - az), sign = Math.sign((bx - ax) * (O[1] - az) - (bz - az) * (O[0] - ax)), g = (v: V) => sign * ((bx - ax) * (v[2] - az) - (bz - az) * (v[0] - ax)) / l;
      const inner = low(clip(w, g)); fan(inner, KASPHALT); soil(clip(w, (v) => -g(v)));
      for (let e = 0; e < inner.length; e++) { const p = inner[e], q = inner[(e + 1) % inner.length]; if (Math.abs(g(p)) < 1e-6 && Math.abs(g(q)) < 1e-6) skirt(p, q); } } }
  const pos2 = new Float32Array(pos.length + P.length), nrm2 = new Int8Array(nrm.length + N.length), road2 = new Float32Array(road.length + R.length); pos2.set(pos); pos2.set(P, pos.length); nrm2.set(nrm); nrm2.set(N, nrm.length); road2.set(road); road2.set(R, road.length);
  bank(pos2, nrm2, idx, kind);
  return { ...a, pos: pos2, nrm: nrm2, road: road2, idx: Uint32Array.from(I), kind: Uint8Array.from(K) };
}

/** the region file's asphalt edge, in the rows of its tile `n`: the round turning place out, the torn end of the lane in (the asphalt on the left of each piece, as maps.py lays them) */
export function cutGateEdge(a: Record<string, any>, n: number) {
  const e = a.edge as Float32Array, st = a.edgeStart as Uint32Array, out: number[] = [], start = Uint32Array.from(st), gone = (x: number, z: number) => near(...local(x, z));
  for (let q = st[n]; q < st[n + 1]; q++) if (!(gone(e[q * 4], e[q * 4 + 1]) && gone(e[q * 4 + 2], e[q * 4 + 3]))) out.push(e[q * 4], e[q * 4 + 1], e[q * 4 + 2], e[q * 4 + 3]);
  for (let i = 0; i + 1 < OUT.length; i++) out.push(...world(...OUT[i]), ...world(...OUT[i + 1]));
  const d = out.length / 4 - (st[n + 1] - st[n]), edge = new Float32Array(e.length + d * 4); edge.set(e.subarray(0, st[n] * 4)); edge.set(out, st[n] * 4); edge.set(e.subarray(st[n + 1] * 4), st[n] * 4 + out.length); for (let i = n + 1; i < start.length; i++) start[i] += d;
  a.edge = edge; a.edgeStart = start;
}
