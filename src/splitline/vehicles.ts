import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The traffic's cars, built here from a handful of measurements each: a sedan, a hatchback, an SUV, a
 * pickup, a minivan, a coupe and an estate, in the colours cars are actually sold in.
 *
 * A car is two smooth skins and their fittings. The body is lofted nose to tail through rounded
 * sections whose width, shoulder line and floor follow the car's plan and profile (hood, cowl, belt,
 * deck; the corners rounded off in plan; the sills lifted into arches over the wheels). The cabin is a
 * second skin on the belt line: raked screen, roof, rear window, tumblehome; its cells are sorted into
 * dark glass and painted metal (roof, pillars, a rim above the belt). Lamps, the grille's surround and
 * the door shuts are patches lifted off the body's own surface, so they follow its curves. Wheels are
 * alloy spokes in round-shouldered tyres under dark arch liners.
 *
 * Frame: +z forward, y up, the origin on the road under the car's middle. Three levels of detail come
 * from the same description at coarser grids.
 */

export interface CarSpec {
  L: number; W: number; H: number;
  /** wheelbase, wheel radius, ground clearance */
  wb: number; rw: number; gc: number;
  /** heights of the hood's front, the belt line (window sills), the deck behind the cabin */
  hood: number; belt: number; deck: number;
  /** along the car, −1 tail .. +1 nose: screen base, screen top, roof's rear edge, rear window base */
  cowl: number; wsTop: number; roofEnd: number; rearBase: number;
  /** how much the plan narrows to the nose and the tail (fraction of the half-width) */
  taperF: number; taperR: number;
  /** squareness of the body's sections (2 round .. 6 boxy) and of the cabin's */
  n: number; ng: number;
  /** door shuts (positions along the car) */
  shuts: number[];
  /** how far the front axle sits ahead of the middle of the wheelbase */
  axle: number;
}

export const CAR_SPECS: Record<string, CarSpec> = {
  sedan: { L: 4.78, W: 1.84, H: 1.44, wb: 2.82, rw: 0.33, gc: 0.19, hood: 0.92, belt: 0.98, deck: 1.0, cowl: 0.4, wsTop: 0.12, roofEnd: -0.3, rearBase: -0.62, taperF: 0.2, taperR: 0.12, n: 4.2, ng: 3.2, shuts: [0.34, -0.06, -0.47], axle: 0.06 },
  hatch: { L: 4.1, W: 1.77, H: 1.47, wb: 2.6, rw: 0.32, gc: 0.18, hood: 0.94, belt: 1.0, deck: 1.0, cowl: 0.46, wsTop: 0.16, roofEnd: -0.62, rearBase: -0.93, taperF: 0.2, taperR: 0.1, n: 4.0, ng: 3.2, shuts: [0.4, -0.05, -0.5], axle: 0.05 },
  suv: { L: 4.72, W: 1.92, H: 1.7, wb: 2.78, rw: 0.375, gc: 0.25, hood: 1.1, belt: 1.14, deck: 1.14, cowl: 0.44, wsTop: 0.2, roofEnd: -0.7, rearBase: -0.95, taperF: 0.16, taperR: 0.08, n: 4.8, ng: 3.6, shuts: [0.38, -0.04, -0.48], axle: 0.04 },
  pickup: { L: 5.65, W: 2.0, H: 1.86, wb: 3.55, rw: 0.4, gc: 0.28, hood: 1.2, belt: 1.25, deck: 1.3, cowl: 0.5, wsTop: 0.3, roofEnd: -0.02, rearBase: -0.1, taperF: 0.12, taperR: 0.03, n: 5.6, ng: 4.0, shuts: [0.46, 0.2, -0.1], axle: 0.1 },
  van: { L: 5.05, W: 1.94, H: 1.76, wb: 3.0, rw: 0.345, gc: 0.19, hood: 1.0, belt: 1.06, deck: 1.06, cowl: 0.66, wsTop: 0.36, roofEnd: -0.78, rearBase: -0.96, taperF: 0.2, taperR: 0.06, n: 4.6, ng: 3.8, shuts: [0.5, 0.12, -0.42], axle: 0.1 },
  coupe: { L: 4.52, W: 1.86, H: 1.32, wb: 2.7, rw: 0.345, gc: 0.15, hood: 0.84, belt: 0.92, deck: 0.94, cowl: 0.3, wsTop: 0.02, roofEnd: -0.22, rearBase: -0.72, taperF: 0.24, taperR: 0.16, n: 3.6, ng: 2.9, shuts: [0.26, -0.28], axle: 0.04 },
  wagon: { L: 4.86, W: 1.85, H: 1.48, wb: 2.84, rw: 0.335, gc: 0.18, hood: 0.92, belt: 0.99, deck: 0.99, cowl: 0.44, wsTop: 0.17, roofEnd: -0.74, rearBase: -0.94, taperF: 0.2, taperR: 0.08, n: 4.2, ng: 3.3, shuts: [0.38, -0.02, -0.44], axle: 0.06 },
};

/** [type, colour name, paint, metallic, how common] */
export const FLEET: [string, string, number, boolean, number][] = [
  ['sedan', 'silver', 0xa9adb1, true, 3], ['sedan', 'black', 0x0b0c0e, true, 3], ['sedan', 'white', 0xe7e8e6, false, 3], ['sedan', 'blue', 0x1c3a66, true, 1.5],
  ['suv', 'black', 0x0d0e10, true, 2.5], ['suv', 'white', 0xe9e9e6, false, 2.5], ['suv', 'slate', 0x4a5158, true, 1.8], ['suv', 'red', 0x7a1418, true, 0.9],
  ['pickup', 'white', 0xe6e6e2, false, 2], ['pickup', 'black', 0x101113, true, 1.4], ['pickup', 'red', 0x8a1a1c, false, 0.8],
  ['hatch', 'grey', 0x6d7276, true, 1.6], ['hatch', 'red', 0x9a1c1f, false, 0.9], ['hatch', 'white', 0xe8e8e5, false, 1.5], ['hatch', 'navy', 0x16233f, true, 1.1],
  ['wagon', 'graphite', 0x33373b, true, 1.2], ['van', 'white', 0xe4e5e2, false, 1.5], ['van', 'silver', 0x9da2a6, true, 0.9],
  ['coupe', 'black', 0x0a0b0d, true, 0.8], ['coupe', 'red', 0xa01518, false, 0.6], ['coupe', 'silver', 0xb1b5b9, true, 0.8],
];

const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Pt = { z: number; y: number; lab: string };

/**
 * The car's side profile, clockwise from the rear bumper's foot: tail, deck, rear window, roof, screen,
 * hood, nose, then back along the floor through the two wheel arches. Each point carries the name of
 * the edge that leaves it. Named corners are rounded.
 */
function profile(S: CarSpec, step: number) {
  const h = S.L / 2, zF = S.wb / 2 + S.axle, zR = -S.wb / 2 + S.axle, ar = S.rw + 0.055;
  const zRB = S.rearBase * h, zRE = S.roofEnd * h, zWT = S.wsTop * h, zC = S.cowl * h;
  const notch = S.rearBase > -0.8 && S.deck <= S.belt + 0.1;   // a boot behind the rear window
  const key: [number, number, string, number][] = [
    [-h + 0.07, S.gc + 0.1, 'bumperR', 0.05],
    [-h, S.deck * 0.5, 'bumperR', 0.06],
    [-h + 0.012, S.deck - 0.27, 'lampR', 0.02],
    [-h + (notch ? 0.06 : 0.1), S.deck - 0.02, 'deck', 0.06],
    [zRB, S.belt + (notch ? 0 : 0.02), 'rearGlass', 0.04],
    [zRE, S.H - 0.02, 'roof', 0.22],
    [zWT, S.H, 'screen', 0.24],
    [zC, S.belt - 0.01, 'hood', 0.05],
    [h - 0.16, S.hood - 0.01, 'lampF', 0.09],
    [h - 0.035, S.hood - 0.2, 'bumperF', 0.03],
    [h, S.hood * 0.46, 'bumperF', 0.07],
    [h - 0.08, S.gc + 0.07, 'floor', 0.05],
    [zF + ar, S.gc, 'arch', 0],
  ];
  const arc = (zc: number) => { const o: [number, number, string, number][] = [[zc + ar, S.rw - 0.02, 'arch', 0]]; for (let k = 1; k < 8; k++) { const t = (k / 8) * Math.PI; o.push([zc + ar * Math.cos(t), S.rw + ar * Math.sin(t), 'arch', 0]); } o.push([zc - ar, S.rw - 0.02, 'arch', 0]); return o; };
  key.push(...arc(zF), [zF - ar, S.gc, 'floor', 0], [zR + ar, S.gc, 'arch', 0], ...arc(zR), [zR - ar, S.gc, 'floor', 0]);
  // round the named corners
  const pts: Pt[] = [];
  const n = key.length;
  for (let i = 0; i < n; i++) {
    const [z, y, lab, r] = key[i];
    const prev = key[(i + n - 1) % n], next = key[(i + 1) % n];
    if (r <= 0) { pts.push({ z, y, lab }); continue; }
    const d0 = new THREE.Vector2(prev[0] - z, prev[1] - y), d1 = new THREE.Vector2(next[0] - z, next[1] - y);
    const rr = Math.min(r, d0.length() * 0.45, d1.length() * 0.45);
    d0.normalize(); d1.normalize();
    const A = new THREE.Vector2(z, y).addScaledVector(d0, rr), B = new THREE.Vector2(z, y).addScaledVector(d1, rr);
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const q = new THREE.Vector2().addScaledVector(A, (1 - t) * (1 - t)).addScaledVector(new THREE.Vector2(z, y), 2 * t * (1 - t)).addScaledVector(B, t * t);
      pts.push({ z: q.x, y: q.y, lab: k < 2 ? prev[2] : lab });
    }
  }
  // subdivide long edges, so the plan's taper and the shading have something to bend
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.z - a.z, b.y - a.y), m = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < m; k++) out.push({ z: a.z + ((b.z - a.z) * k) / m, y: a.y + ((b.y - a.y) * k) / m, lab: a.lab });
  }
  // inward normals (the walk is clockwise: inside is to the right)
  const nor = out.map((_, i) => {
    const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length];
    const v = new THREE.Vector2(b.y - a.y, -(b.z - a.z));
    return v.lengthSq() > 1e-12 ? v.normalize() : v.set(0, -1);
  });
  /** the upper outline's height at z (deck, glass, roof, screen, hood) */
  const top = (z: number) => {
    const ch = key.slice(3, 9);
    for (let i = 0; i < ch.length - 1; i++) if (z >= ch[i][0] && z <= ch[i + 1][0]) { const t = (z - ch[i][0]) / Math.max(1e-6, ch[i + 1][0] - ch[i][0]); return ch[i][1] + (ch[i + 1][1] - ch[i][1]) * t; }
    return z < ch[0][0] ? ch[0][1] : ch[ch.length - 1][1];
  };
  return { pts: out, nor, top, h, zF, zR, ar, zRB, zRE, zWT, zC };
}

/** make every triangle face away from a point on the car's axis, then smooth normals */
function outward(g: THREE.BufferGeometry, cy = 0.6) {
  const p = g.getAttribute('position'), I = g.index!.array as Uint16Array | Uint32Array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) {
    a.fromBufferAttribute(p, I[t]); b.fromBufferAttribute(p, I[t + 1]); c.fromBufferAttribute(p, I[t + 2]);
    n.subVectors(b, a).cross(m.subVectors(c, a));
    m.copy(a).add(b).add(c).multiplyScalar(1 / 3); m.y -= cy; m.z *= 0.3;
    if (n.dot(m) < 0) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; }
  }
  g.computeVertexNormals();
  return g;
}
const box = (w: number, hh: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0) => {
  const g = new THREE.BoxGeometry(w, hh, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};
const strip = (g: THREE.BufferGeometry) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };

export interface CarParts { parts: { geo: THREE.BufferGeometry; kind: string }[]; L: number; W: number; H: number }

/** build one car's geometry, grouped by what it is made of */
export function buildCar(type: string, lod: number): CarParts {
  const S = CAR_SPECS[type];
  const Pf = profile(S, [0.11, 0.24, 0.6][lod]);
  const out: Record<string, THREE.BufferGeometry[]> = {};
  const add = (kind: string, g: THREE.BufferGeometry) => { if (!g.getAttribute('normal')) g.computeVertexNormals(); (out[kind] ??= []).push(strip(g)); };
  const hw = S.W / 2, R0 = lod === 2 ? 0.1 : 0.115;
  // how the width varies: narrower to the nose and tail in plan, and leaning in above the belt
  const plan = (z: number) => { const zn = z / Pf.h; return 1 - S.taperF * Math.pow(sstep(0.58, 1, zn), 1.7) - S.taperR * Math.pow(sstep(0.62, 1, -zn), 1.7); };
  const lean = (y: number) => (y > S.belt ? 1 - 0.19 * Math.min(1, (y - S.belt) / (S.H - S.belt)) : 1 - 0.035 * Math.pow(Math.max(0, (S.belt * 0.55 - y) / S.belt), 1));
  const side = (z: number, y: number) => hw * plan(z) * lean(y);
  // stations across the half-width: [fraction of the flat part, fillet angle]
  const half: [number, number][] = lod === 2 ? [[0, 0], [1, 0], [1, Math.PI / 2]] : lod === 1 ? [[0, 0], [0.45, 0], [0.8, 0], [1, 0], [1, Math.PI / 4], [1, Math.PI / 2]] : [[0, 0], [0.36, 0], [0.62, 0], [0.86, 0], [1, 0], [1, Math.PI / 6], [1, Math.PI / 3], [1, Math.PI / 2]];
  const stations: [number, number, number][] = [];
  for (let j = half.length - 1; j >= 1; j--) stations.push([-1, half[j][0], half[j][1]]);
  for (const [f, ph] of half) stations.push([1, f, ph]);
  const NP = Pf.pts.length, NS = stations.length;
  const pos = new Float32Array(NP * NS * 3);
  const crownLabs = new Set(['roof', 'hood', 'deck', 'screen', 'rearGlass']);
  for (let i = 0; i < NP; i++) {
    const p = Pf.pts[i], nr = Pf.nor[i];
    for (let j = 0; j < NS; j++) {
      const [sg, f, ph] = stations[j];
      const d = p.lab === 'arch' ? 0 : R0 * (1 - Math.cos(ph));   // the arches keep a sharp lip
      const z = p.z + nr.x * d, y0 = p.y + nr.y * d;
      const xr = (f * (hw - R0) + R0 * Math.sin(ph)) / hw;      // 0 centre .. 1 the flank
      const y = y0 + (crownLabs.has(p.lab) ? 0.028 * (1 - xr * xr) : 0);
      const k = (i * NS + j) * 3;
      pos[k] = sg * xr * side(z, y); pos[k + 1] = y; pos[k + 2] = z;
    }
  }
  // sort the skin's cells into what they are
  const idx: Record<string, number[]> = {};
  for (let i = 0; i < NP; i++) {
    const lab = Pf.pts[i].lab, i1 = (i + 1) % NP;
    for (let j = 0; j < NS - 1; j++) {
      const fa = stations[j], fb = stations[j + 1];
      const f = (fa[1] + fb[1]) / 2, fillet = fa[2] > 0 || fb[2] > 0;
      let kind = 'paint';
      if (lab === 'screen' || lab === 'rearGlass') kind = !fillet && f < 0.95 ? 'glass' : 'paint';
      else if (lab === 'lampF') kind = fillet || f > 0.6 ? 'head' : f < 0.36 ? 'grille' : 'paint';
      else if (lab === 'lampR') kind = fillet || f > (type === 'pickup' ? 0.86 : 0.5) ? 'tail' : 'paint';
      else if (lab === 'floor' || lab === 'arch') kind = fillet && lab === 'floor' ? 'paint' : 'dark';
      const a = i * NS + j, b = i1 * NS + j;
      (idx[kind] ??= []).push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  for (const [kind, ix] of Object.entries(idx)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix);
    add(kind === 'grille' ? 'dark' : kind, outward(g));
  }
  // the flanks: the profile's own outline, closing each side
  {
    const contour = Pf.pts.map((p, i) => (p.lab === 'arch' ? new THREE.Vector2(p.z, p.y) : new THREE.Vector2(p.z + Pf.nor[i].x * R0, p.y + Pf.nor[i].y * R0)));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    for (const sg of [1, -1]) {
      const ps: number[] = [];
      for (const c of contour) ps.push(sg * side(c.x, c.y), c.y, c.x);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3));
      g.setIndex(tris.flat());
      outward(g);
      // the flank's own normals (its triangles are long slivers: averaging them streaks the paint)
      const ns: number[] = [];
      for (const c of contour) { const dy = (side(c.x, c.y + 0.02) - side(c.x, c.y - 0.02)) / 0.04, dz = (side(c.x + 0.02, c.y) - side(c.x - 0.02, c.y)) / 0.04; const l = Math.hypot(1, dy, dz); ns.push(sg / l, -dy / l, -dz / l); }
      g.setAttribute('normal', new THREE.Float32BufferAttribute(ns, 3));
      add('paint', g);
    }
  }
  const front = Pf.h, rear = -Pf.h;
  // side glass: under the roof's edge, over the belt, between the pillars
  {
    const yb = S.belt + 0.05;
    const z0 = Pf.zRB + 0.06, z1 = Pf.zC - 0.04;
    const pillars = lod === 2 ? [] : S.shuts.slice(1).map((s) => s * Pf.h).filter((z) => z > z0 + 0.25 && z < z1 - 0.3);
    const cuts = [z0, ...pillars.sort((a, b) => a - b), z1];
    for (const sg of [1, -1]) for (let c = 0; c < cuts.length - 1; c++) {
      const a = cuts[c] + (c ? 0.045 : 0), b = cuts[c + 1] - (c < cuts.length - 2 ? 0.045 : 0);
      const N = Math.max(2, Math.round((b - a) / (lod === 0 ? 0.08 : 0.25)));
      const ps: number[] = [], ix: number[] = [];
      for (let k = 0; k <= N; k++) {
        const z = a + ((b - a) * k) / N;
        const yt = Math.max(yb, Pf.top(z) - 0.1 - R0 * 0.35);
        ps.push(sg * (side(z, yb) + 0.004), yb, z, sg * (side(z, yt) + 0.004), yt, z);
        if (k) { const o = (k - 1) * 2; ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setIndex(ix);
      add('glass', outward(g, S.belt));
    }
  }
  if (lod < 2) {
    const ym = (S.gc + S.belt) / 2 + 0.1;
    for (const sg of [1, -1]) {
      // door shuts, handles, the mirror, black sills, the indicators at the corners
      if (lod === 0) {
        for (const s of S.shuts) { const z = s * Pf.h; add('trim', box(0.006, S.belt - S.gc - 0.2, 0.008, sg * (side(z, ym) + 0.001), ym + 0.02, z)); }
        for (let k = 0; k < S.shuts.length - 1; k++) { const z = S.shuts[k] * Pf.h - 0.18; add('chrome', box(0.022, 0.022, 0.15, sg * (side(z, S.belt - 0.12) + 0.006), S.belt - 0.12, z)); }
      }
      const zm = Pf.zC - 0.12;
      const mir = new THREE.SphereGeometry(0.085, lod === 0 ? 14 : 8, lod === 0 ? 10 : 6); mir.scale(1.2, 0.78, 0.6);
      add('paint', mir.translate(sg * (side(zm, S.belt) + 0.1), S.belt + 0.09, zm));
      add('trim', box(0.1, 0.03, 0.06, sg * (side(zm, S.belt) + 0.03), S.belt + 0.05, zm));
      add('glass', box(0.17, 0.1, 0.008, sg * (side(zm, S.belt) + 0.1), S.belt + 0.09, zm - 0.052));
      add('trim', box(0.012, 0.07, Pf.zF - Pf.zR - 2 * Pf.ar - 0.04, sg * (side(0, S.gc + 0.1) + 0.002), S.gc + 0.11, (Pf.zF + Pf.zR) / 2));
      add('amber', box(0.03, 0.035, 0.1, sg * (side(front - 0.2, S.hood - 0.14) * 0.985), S.hood - 0.26, front - 0.19));
      add('amber', box(0.03, 0.035, 0.07, sg * (side(rear + 0.14, S.deck - 0.2) * 0.985), S.deck - 0.3, rear + 0.1));
    }
    // the face: bright bars across the grille, a lower intake, the plate
    const gw = hw * plan(front - 0.05) * 0.62;
    void gw;
    add('dark', box(hw * plan(front) * 1.2, 0.13, 0.03, 0, S.gc + 0.2, front - 0.035));
    add('plate', box(0.32, 0.11, 0.01, 0, S.hood * 0.47, front + 0.004));
    // the tail: plate, a bright strip over it, the exhaust in a dark valance
    add('plate', box(0.32, 0.11, 0.01, 0, S.deck * 0.56, rear - 0.004));
    add('dark', box(hw * plan(rear) * 1.3, 0.1, 0.03, 0, S.gc + 0.17, rear + 0.05));
    if (lod === 0) {
      add('chrome', box(0.46, 0.014, 0.012, 0, S.deck * 0.56 + 0.085, rear - 0.004));
      const ex = new THREE.CylinderGeometry(0.035, 0.035, 0.1, 12); ex.rotateX(Math.PI / 2);
      add('chrome', ex.translate(-hw * 0.55, S.gc + 0.15, rear + 0.04));
      // the third brake light at the top of the rear window, an aerial fin, wipers
      add('tail', box(0.24, 0.016, 0.02, 0, Pf.top(Pf.zRE - 0.06) - 0.01, Pf.zRE - 0.07));
      add('dark', box(0.03, 0.045, 0.13, 0, S.H + 0.03, Pf.zRE + 0.14));
      for (const sg of [-1, 1]) add('dark', box(0.46, 0.012, 0.018, sg * 0.28, S.belt + 0.035, Pf.zC - 0.05, sg * 0.08));
    }
    if (type === 'pickup') {
      // the bed: a dark floor sunk between its walls
      const zb0 = rear + 0.14, zb1 = Pf.zRB - 0.16;
      add('dark', box(S.W - 0.34, 0.02, zb1 - zb0, 0, S.deck + 0.032, (zb0 + zb1) / 2));
    }
    if (type === 'suv' || type === 'wagon' || type === 'van') for (const sg of [-1, 1]) add('trim', box(0.035, 0.03, (Pf.zWT - Pf.zRE) * 0.86, sg * side(0, S.H) * 0.86, S.H + 0.035, (Pf.zWT + Pf.zRE) / 2));
  }

  // ---- wheels: round-shouldered tyres, a dished alloy with spokes
  for (const zc of [Pf.zF, Pf.zR]) for (const sx of [1, -1]) {
    const tw = 0.225, R = S.rw, rr = R * 0.66;
    const x = sx * (side(zc, R) - tw / 2 - 0.012);
    if (lod === 2) { add('tyre', new THREE.CylinderGeometry(R, R, tw, 10).rotateZ(Math.PI / 2).translate(x, R, zc)); continue; }
    const seg = lod === 0 ? 32 : 16;
    const prof: THREE.Vector2[] = [];
    prof.push(new THREE.Vector2(rr, -tw / 2));
    for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + (k / 8) * Math.PI; prof.push(new THREE.Vector2(R - 0.035 + 0.035 * Math.cos(a), (tw / 2 - 0.035) * (a < 0 ? -1 : 1) + 0.035 * Math.sin(a))); }
    prof.push(new THREE.Vector2(rr, tw / 2));
    add('tyre', new THREE.LatheGeometry(prof, seg).rotateZ(-Math.PI / 2).translate(x, R, zc));
    // the rim: a barrel, five split spokes, the centre cap, a brake disc behind
    add('rim', new THREE.CylinderGeometry(rr, rr, tw * 0.9, seg, 1, true).rotateZ(Math.PI / 2).translate(x, R, zc));
    add('dark', new THREE.CylinderGeometry(rr * 0.96, rr * 0.96, 0.02, seg).rotateZ(Math.PI / 2).translate(x - sx * 0.02, R, zc));
    add('disc', new THREE.CylinderGeometry(rr * 0.78, rr * 0.78, 0.014, seg).rotateZ(Math.PI / 2).translate(x + sx * 0.03, R, zc));
    const face = x + sx * (tw / 2 - 0.035);
    const spokes = lod === 0 ? 10 : 5;
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2 + (lod === 0 ? (k % 2 ? 0.11 : -0.11) : 0);
      const sp = new THREE.BoxGeometry(0.03, rr * 0.92, lod === 0 ? 0.03 : 0.07);
      sp.translate(0, rr * 0.5, 0); sp.rotateX(a);
      add('rim', sp.translate(face, R, zc));
    }
    add('rim', new THREE.CylinderGeometry(rr * 0.2, rr * 0.24, 0.04, 12).rotateZ(Math.PI / 2).translate(face + sx * 0.005, R, zc));
    add('rim', new THREE.TorusGeometry(rr * 0.97, 0.018, 6, seg).rotateY(Math.PI / 2).translate(face + sx * 0.02, R, zc));
  }

  const parts = Object.entries(out).map(([kind, gs]) => ({ kind, geo: mergeGeometries(gs, false)! }));
  return { parts, L: S.L, W: S.W, H: S.H };
}

// ------------------------------------------------------------------ materials

const LAMP = /* glsl */ `
{
  vec3 e = totalEmissiveRadiance;
  float red = step(e.g * 2.5 + 0.02, e.r);
  float amber = (1.0 - red) * step(e.b * 2.5 + 0.02, e.g) * step(e.g * 1.15, e.r);
  float white = (1.0 - red) * (1.0 - amber);
  float rear = step(vLocal.z, 0.0);
  float sideL = step(0.0, vLocal.x);
  float sig = mix(vLamp.z, vLamp.y, sideL) * uBlink;
  float k = red * (1.1 * vLamp.w * uLampK + vLamp.x * 5.0 + 0.05)
          + amber * (0.04 + sig * 5.0)
          + white * mix(vLamp.w * uHeadK * 2.2 + 0.05, 0.04, rear);
  totalEmissiveRadiance = e * k;
}`;

function plateTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 48;
  const g = c.getContext('2d')!;
  g.fillStyle = '#d6d6cf'; g.fillRect(0, 0, 128, 48);
  g.strokeStyle = '#2b3140'; g.lineWidth = 3; g.strokeRect(2, 2, 124, 44);
  g.fillStyle = '#1d2740'; g.font = '700 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('7KD·284', 64, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type U = { [k: string]: THREE.IUniform };
const shared = new Map<string, THREE.Material>();
/** the material for a kind of part; paints are per colour, the rest shared by every car */
export function carMaterial(kind: string, lod: number, u: U, color = 0xffffff, metallic = false): THREE.Material {
  const key = kind === 'paint' ? `paint${color}${metallic}${lod > 1 ? 's' : ''}` : `${kind}${lod > 1 ? 's' : ''}`;
  const have = shared.get(key);
  if (have) return have;
  let m: THREE.MeshStandardMaterial;
  const far = lod > 1;
  switch (kind) {
    case 'paint':
      m = far ? new THREE.MeshStandardMaterial({ color, metalness: metallic ? 0.5 : 0.05, roughness: 0.35 })
        : new THREE.MeshPhysicalMaterial({ color, metalness: metallic ? 0.55 : 0.04, roughness: metallic ? 0.36 : 0.3, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.1 });
      break;
    case 'glass':
      m = far ? new THREE.MeshStandardMaterial({ color: 0x0a0d10, metalness: 0.6, roughness: 0.1 })
        : new THREE.MeshPhysicalMaterial({ color: 0x07090b, metalness: 0.25, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5 });
      break;
    case 'tyre': m = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.88 }); break;
    case 'rim': m = new THREE.MeshStandardMaterial({ color: 0xc4c8cd, metalness: 0.75, roughness: 0.36 }); break;
    case 'disc': m = new THREE.MeshStandardMaterial({ color: 0x6e7175, metalness: 1, roughness: 0.4 }); break;
    case 'chrome': m = new THREE.MeshStandardMaterial({ color: 0xd9dcdf, metalness: 0.85, roughness: 0.2 }); break;
    case 'trim': m = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.6 }); break;
    case 'lens': m = new THREE.MeshStandardMaterial({ color: 0x16181a, metalness: 0.6, roughness: 0.08 }); break;
    case 'plate': m = new THREE.MeshStandardMaterial({ color: 0xcfcfc8, roughness: 0.5 }); break;
    case 'head': m = new THREE.MeshStandardMaterial({ color: 0x30353b, metalness: 0.7, roughness: 0.12, emissive: 0xfff2dc, emissiveIntensity: 1 }); break;
    case 'tail': m = new THREE.MeshStandardMaterial({ color: 0x4a0606, roughness: 0.25, emissive: 0xff1a0a, emissiveIntensity: 1 }); break;
    case 'amber': m = new THREE.MeshStandardMaterial({ color: 0x4a2600, roughness: 0.25, emissive: 0xff8a00, emissiveIntensity: 1 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.85 }); break;
  }
  const lamp = kind === 'head' || kind === 'tail' || kind === 'amber';
  const body = kind === 'paint' || kind === 'trim' || kind === 'tyre';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = u.uBlink; sh.uniforms.uLampK = u.uLampK; sh.uniforms.uHeadK = u.uHeadK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLamp; varying vec4 vLamp; varying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp; vLocal = position;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBlink; uniform float uLampK; uniform float uHeadK; varying vec4 vLamp; varying vec3 vLocal;');
    if (body) {
      // road film low on the body, and the dark under the car
      f = f
        .replace('#include <map_fragment>', '#include <map_fragment>\nfloat lowK = smoothstep(0.1, 0.6, vLocal.y);\ndiffuseColor.rgb *= mix(vec3(0.6, 0.56, 0.5), vec3(1.0), lowK);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(min(1.0, roughnessFactor + 0.3), roughnessFactor, lowK);')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{
  float ao = mix(0.25, 1.0, smoothstep(0.02, 0.5, vLocal.y));
  reflectedLight.indirectDiffuse *= ao;
  reflectedLight.indirectSpecular *= mix(0.35, 1.0, smoothstep(0.02, 0.45, vLocal.y));
}`);
    }
    if (lamp) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + LAMP);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `veh-${kind}-${far ? 's' : 'p'}`;
  if (kind === 'plate') m.map = null;
  void plateTex;
  shared.set(key, m);
  return m;
}
