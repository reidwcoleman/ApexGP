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
  /** how far the glass leans in from the sills to the roof (m) */
  tumble?: number;
}

export const CAR_SPECS: Record<string, CarSpec> = {
  sedan: { L: 4.78, W: 1.84, H: 1.44, wb: 2.82, rw: 0.33, gc: 0.19, hood: 0.92, belt: 0.98, deck: 1.0, cowl: 0.4, wsTop: 0.12, roofEnd: -0.3, rearBase: -0.62, taperF: 0.2, taperR: 0.12, n: 4.2, ng: 3.2, shuts: [0.34, -0.06, -0.47], axle: 0.06 },
  hatch: { L: 4.1, W: 1.77, H: 1.47, wb: 2.6, rw: 0.32, gc: 0.18, hood: 0.94, belt: 1.0, deck: 1.0, cowl: 0.46, wsTop: 0.16, roofEnd: -0.62, rearBase: -0.93, taperF: 0.2, taperR: 0.1, n: 4.0, ng: 3.2, shuts: [0.4, -0.05, -0.5], axle: 0.05, tumble: 0.16 },
  suv: { L: 4.72, W: 1.92, H: 1.7, wb: 2.78, rw: 0.375, gc: 0.25, hood: 1.1, belt: 1.14, deck: 1.14, cowl: 0.44, wsTop: 0.2, roofEnd: -0.7, rearBase: -0.95, taperF: 0.16, taperR: 0.08, n: 4.8, ng: 3.6, shuts: [0.38, -0.04, -0.48], axle: 0.04, tumble: 0.13 },
  pickup: { L: 5.65, W: 2.0, H: 1.86, wb: 3.55, rw: 0.4, gc: 0.28, hood: 1.2, belt: 1.22, deck: 1.2, cowl: 0.5, wsTop: 0.3, roofEnd: -0.02, rearBase: -0.1, taperF: 0.12, taperR: 0.03, n: 5.6, ng: 4.0, shuts: [0.46, 0.2, -0.1], axle: 0.1, tumble: 0.12 },
  van: { L: 5.05, W: 1.94, H: 1.76, wb: 3.0, rw: 0.345, gc: 0.19, hood: 1.0, belt: 1.06, deck: 1.06, cowl: 0.66, wsTop: 0.36, roofEnd: -0.78, rearBase: -0.96, taperF: 0.2, taperR: 0.06, n: 4.6, ng: 3.8, shuts: [0.5, 0.12, -0.42], axle: 0.1, tumble: 0.11 },
  coupe: { L: 4.52, W: 1.86, H: 1.32, wb: 2.7, rw: 0.345, gc: 0.15, hood: 0.84, belt: 0.92, deck: 0.94, cowl: 0.3, wsTop: 0.02, roofEnd: -0.22, rearBase: -0.72, taperF: 0.24, taperR: 0.16, n: 3.6, ng: 2.9, shuts: [0.26, -0.28], axle: 0.04, tumble: 0.21 },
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

/** the car's lines along its length (z, m; +z the nose): plan half-width, underside, shoulder and top */
function lines(S: CarSpec) {
  const h = S.L / 2, zF = S.wb / 2 + S.axle, zR = -S.wb / 2 + S.axle, ar = S.rw + 0.06;
  const zC = S.cowl * h, zWT = S.wsTop * h, zRE = S.roofEnd * h, zRB = S.rearBase * h;
  /** a quarter ellipse: 0 at the tip (u = 0), 1 from u = r on */
  const qe = (u: number, r: number) => (u >= r ? 1 : Math.sqrt(Math.max(0, 1 - (1 - u / r) * (1 - u / r))));
  const plan = (z: number) => {
    const taper = 1 - 0.6 * S.taperF * Math.pow(sstep(0.3 * h, h, z), 1.5) - 0.6 * S.taperR * Math.pow(sstep(0.35 * h, h, -z), 1.5);
    // the corners: the nose and tail are narrower than the body and turn into the flanks on a wide radius
    const cF = 0.7 + 0.3 * qe(h - z, 0.55), cR = 0.76 + 0.24 * qe(z + h, 0.45);
    return (S.W / 2) * taper * Math.min(cF, cR);
  };
  const yCowl = S.belt + 0.03, yRoof = S.H - 0.03;
  const top = (z: number) => {
    let y: number;
    if (z >= zC) { const t = (z - zC) / (h - zC); y = yCowl + (S.hood - yCowl) * t + 0.03 * Math.sin(Math.PI * t); }
    else if (z >= zWT) { const t = (zC - z) / (zC - zWT); y = yCowl + (yRoof - yCowl) * (1 - Math.pow(1 - t, 1.75)); }
    else if (z >= zRE) { const m = (zWT + zRE) / 2, hw = Math.max(0.1, (zWT - zRE) / 2); y = yRoof + 0.03 * (1 - Math.pow((z - m) / hw, 2)); }
    else if (z >= zRB) { const t = (zRE - z) / (zRE - zRB); y = yRoof - (yRoof - S.deck - 0.02) * Math.pow(t, 1.55); }
    else { const t = (zRB - z) / (zRB + h); y = S.deck + 0.02 - 0.04 * t; }
    // the nose and the tail turn under in profile
    return y - S.hood * 0.2 * (1 - qe(h - z, 0.32)) - S.deck * 0.15 * (1 - qe(z + h, 0.24));
  };
  const floor = (z: number) => S.gc + 0.17 * (1 - qe(h - z, 0.5)) + 0.21 * (1 - qe(z + h, 0.42));
  /** the shoulder: the window sills through the cabin, just under the hood and the deck beyond it */
  const belt = (z: number) => {
    const yt = top(z);
    const k = Math.max(sstep(zC - 0.08, zC + 0.3, z), sstep(zRB + 0.08, zRB - 0.25, z));
    return Math.min(S.belt + (yt - 0.035 - S.belt) * k, yt - 0.035);
  };
  const archY = (z: number) => {
    let y = -1;
    for (const zc of [zF, zR]) { const d = Math.abs(z - zc); if (d < ar) y = Math.max(y, S.rw + Math.sqrt(ar * ar - d * d)); }
    return y;
  };
  const NP = 14;
  /**
   * One half of the body's section at z, from the underside's middle up over the flank to the middle of
   * the top: sill, flank (widest at the wheels' height), shoulder, then either a crowned hood or deck, or
   * the cabin: glass leaning in to the roof's edge, and the roof. Returns how much of a cabin stands here.
   */
  const ring = (z: number, out: number[][]) => {
    const w = plan(z), yF = floor(z), yB = Math.max(belt(z), yF + 0.14), yT = Math.max(top(z), yB + 0.035);
    const hG = yT - yB, s = Math.min(1, Math.max(0, (hG - 0.05) / 0.2));
    const tum = (S.tumble ?? 0.17) * Math.min(1, hG / Math.max(0.2, S.H - S.belt - 0.06));
    const wS = w - 0.095, wRf = wS - 0.02 - tum;
    out.length = 0;
    out.push([0, yF], [w - 0.17, yF], [w - 0.05, yF + 0.055], [w - 0.008, yF + 0.19], [w, yF + (yB - yF) * 0.52], [w - 0.012, yB - 0.13], [w - 0.045, yB - 0.03], [wS, yB + 0.006]);
    const hoodX = [0.985, 0.86, 0.66, 0.42, 0.2, 0];
    const cabX = [wS - 0.012, wS - 0.012 - tum * 0.5, wRf, wRf - 0.075, wRf * 0.52, 0];
    const cabY = [yB + 0.03, yB + 0.03 + (hG - 0.1) * 0.52, yT - 0.07, yT - 0.018, yT + 0.014, yT + 0.022];
    for (let k = 0; k < 6; k++) {
      const xh = wS * hoodX[k], yh = yB + 0.006 + (yT - yB - 0.006) * (1 - Math.pow(xh / wS, 2.6));
      out.push([xh + (cabX[k] - xh) * s, yh + (cabY[k] - yh) * s]);
    }
    // the wheel arches: the sill and lower flank lift over the wheel, with a lip
    const ya = archY(z);
    if (ya > 0) for (let k = 1; k <= 4; k++) if (out[k][1] < ya) { out[k][1] = ya; if (k >= 3) out[k][0] += 0.014; }
    return s;
  };
  return { h, zF, zR, ar, zC, zWT, zRE, zRB, plan, top, floor, belt, ring, NP };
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

const GROUP: Record<string, [string, number]> = {
  paint: ['paint', 0xffffff], glass: ['glass', 0xffffff],
  tyre: ['matte', 0x151515], trim: ['matte', 0x0c0c0d], dark: ['matte', 0x08080a], plate: ['matte', 0xcfcfc8],
  rim: ['metal', 0xc4c8cd], disc: ['metal', 0x6e7175], chrome: ['metal', 0xd9dcdf], lens: ['metal', 0x16181a],
  head: ['lamp', 0xfff2dc], tail: ['lamp', 0xff1a0a], amber: ['lamp', 0xff8a00],
};
export interface CarParts { parts: { geo: THREE.BufferGeometry; kind: string }[]; L: number; W: number; H: number }

/** build one car's geometry, grouped by what it is made of */
export function buildCar(type: string, lod: number): CarParts {
  const S = CAR_SPECS[type];
  const Ln = lines(S);
  const { h, zF, zR, ar, zC, zWT, zRE, zRB, NP } = Ln;
  const out: Record<string, THREE.BufferGeometry[]> = {};
  const add = (kind: string, g: THREE.BufferGeometry) => { if (!g.getAttribute('normal')) g.computeVertexNormals(); (out[kind] ??= []).push(strip(g)); };

  // ---- stations along the car: close together where the shape turns (the ends, the arches, the screens)
  const step = [0.15, 0.3, 0.55][lod], aseg = [10, 6, 4][lod];
  const zs: number[] = [];
  for (const u of lod === 2 ? [0, 0.12, 0.32] : [0, 0.03, 0.08, 0.16, 0.27, 0.4, 0.55]) zs.push(h - u, -h + u);
  for (const zc of [zF, zR]) for (let k = 0; k <= aseg; k++) zs.push(zc + ar * Math.cos((k / aseg) * Math.PI));
  zs.push(zC, zC - 0.06, zWT, zWT + 0.08, zRE, zRE - 0.08, zRB, zRB + 0.06);
  for (let z = -h + 0.6; z < h - 0.6; z += step) zs.push(z);
  zs.sort((a, b) => a - b);
  const Z: number[] = [];
  for (const z of zs) if (z >= -h && z <= h && (!Z.length || z - Z[Z.length - 1] > 0.018)) Z.push(z);
  const NS = Z.length, NR = NP * 2 - 2;
  const pos = new Float32Array((NS * NR + 2) * 3), cab = new Float32Array(NS);
  const pts: number[][] = [];
  for (let i = 0; i < NS; i++) {
    cab[i] = Ln.ring(Z[i], pts);
    for (let j = 0; j < NR; j++) {
      const k = j < NP ? j : NR - j, sg = j < NP ? 1 : -1, o = (i * NR + j) * 3;
      pos[o] = sg * pts[k][0]; pos[o + 1] = pts[k][1]; pos[o + 2] = Z[i];
    }
  }
  // the skin's cells, sorted into what they are
  const notch = S.rearBase > -0.8;      // a boot behind the rear window (a saloon, a coupe, a pickup's cab)
  const tallTail = !notch;
  const shuts = S.shuts.slice(1).map((s) => s * h);
  const idx: number[] = [], kinds: string[] = [];
  for (let i = 0; i < NS - 1; i++) {
    const zm = (Z[i] + Z[i + 1]) / 2, cabin = Math.min(cab[i], cab[i + 1]);
    for (let j = 0; j < NR; j++) {
      const k = j < NP - 1 ? j : NR - 1 - j;    // which of the half section's intervals
      let kind = 'paint';
      if (k === 0) kind = 'dark';
      // lamps wrap the corners: slim units under the hood's edge, taller ones at the tail
      else if (k >= 5 && k <= 6 && zm > h - 0.3) kind = 'head';
      else if (k >= 5 && k <= (tallTail ? 7 : 6) && zm < -h + 0.26) kind = 'tail';
      else if ((k === 8 || k === 9) && cabin > 0.3) {
        // side glass, between the pillars
        const pillar = shuts.some((z) => Math.abs(zm - z) < 0.05 && z > zRE + 0.15 && z < zWT - 0.2);
        const rearPillar = notch ? zm < zRE - 0.05 : zm < zRB + 0.34;
        kind = pillar || rearPillar || lod === 2 && cabin < 0.9 ? 'paint' : 'glass';
      } else if (k >= 11 && cabin > 0.12 && ((zm < zC - 0.03 && zm > zWT) || (zm < zRE && zm > zRB + 0.03))) kind = 'glass';   // the screens
      const a = i * NR + j, b = i * NR + ((j + 1) % NR), c = a + NR, d = b + NR;
      idx.push(a, c, b, b, c, d); kinds.push(kind, kind);
    }
  }
  // the nose and the tail: closed on a slightly domed face
  for (const end of [0, NS - 1]) {
    const base = end * NR, ci = NS * NR + (end ? 1 : 0), zt = Z[end];
    pos[ci * 3] = 0; pos[ci * 3 + 1] = (pos[(base + NP - 1) * 3 + 1] + pos[base * 3 + 1]) / 2 + 0.03; pos[ci * 3 + 2] = zt + (end ? 0.035 : -0.035);
    for (let j = 0; j < NR; j++) { idx.push(base + j, base + ((j + 1) % NR), ci); kinds.push('paint'); }
  }
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    outward(g);
    const I = g.index!.array, by: Record<string, number[]> = {};
    for (let t = 0; t < kinds.length; t++) (by[kinds[t]] ??= []).push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    for (const [kind, ix] of Object.entries(by)) {
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', g.getAttribute('position')); q.setAttribute('normal', g.getAttribute('normal')); q.setIndex(ix);
      add(kind, q);
    }
  }

  const R: number[][] = [];
  /** a point of the right flank at z (k: the section's point), pushed out by off */
  const flank = (z: number, k: number, off = 0) => { Ln.ring(z, R); return new THREE.Vector3(R[k][0] + off, R[k][1], z); };
  const front = h, rear = -h;
  if (lod < 2) {
    for (const sg of [1, -1]) {
      // door shuts: fine dark lines down the flank; handles; the mirror on the door's corner
      if (lod === 0) {
        for (const s of S.shuts) {
          const z = s * h, ps: number[] = [], ix: number[] = [];
          for (let k = 2; k <= 7; k++) for (const dz of [-0.004, 0.004]) { const p = flank(z + dz, k, 0.003); ps.push(sg * p.x, p.y, p.z); }
          for (let k = 0; k < 5; k++) { const a = k * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setIndex(ix);
          add('trim', outward(g));
        }
        for (let k = 0; k < S.shuts.length - 1; k++) { const p = flank(S.shuts[k] * h - 0.19, 5, 0.006); add('chrome', box(0.022, 0.022, 0.15, sg * p.x, p.y + 0.03, p.z)); }
      }
      const pm = flank(zC - 0.12, 7);
      const mir = new THREE.SphereGeometry(0.085, lod === 0 ? 14 : 8, lod === 0 ? 10 : 6); mir.scale(1.15, 0.76, 0.6);
      add('paint', mir.translate(sg * (pm.x + 0.14), pm.y + 0.09, pm.z));
      add('trim', box(0.1, 0.028, 0.06, sg * (pm.x + 0.06), pm.y + 0.05, pm.z));
      add('glass', box(0.165, 0.098, 0.008, sg * (pm.x + 0.14), pm.y + 0.09, pm.z - 0.05));
      // the dark behind each wheel
      for (const zc of [zF, zR]) add('dark', box(0.42, S.rw * 2 + 0.1, ar * 2 - 0.04, sg * (Ln.plan(zc) - 0.3), S.rw + 0.04, zc));
    }
    // the face: a grille between the lamps, a lower intake, the plate; the tail: plate, valance, exhaust
    const yN = Ln.belt(front - 0.02), fN = Ln.floor(front - 0.02), wN = Ln.plan(front);
    add('dark', box(wN * 1.1, 0.1, 0.03, 0, yN - 0.085, front + 0.016));
    add('dark', box(wN * 1.5, 0.11, 0.03, 0, fN + 0.1, front + 0.012));
    add('plate', box(0.3, 0.1, 0.012, 0, (yN - 0.085 + fN + 0.1) / 2, front + 0.03));
    const yT = Ln.belt(rear + 0.02), fT = Ln.floor(rear + 0.02), wT = Ln.plan(rear);
    add('plate', box(0.3, 0.1, 0.012, 0, (yT + fT) / 2 + 0.06, rear - 0.03));
    // the lamps carry on across the face from each corner
    for (const sg of [1, -1]) {
      add('tail', box(wT * 0.42, tallTail ? 0.16 : 0.1, 0.02, sg * wT * 0.8, yT - (tallTail ? 0.06 : 0.09), rear - 0.008));
      add('head', box(wN * 0.4, 0.075, 0.02, sg * wN * 0.8, yN - 0.085, front + 0.01));
      // indicators: a sliver under each headlamp, a block at the inner end of each tail lamp
      add('amber', box(wN * 0.3, 0.022, 0.02, sg * wN * 0.84, yN - 0.14, front + 0.008));
      add('amber', box(0.07, tallTail ? 0.16 : 0.1, 0.022, sg * (wT * 0.59 - 0.035), yT - (tallTail ? 0.06 : 0.09), rear - 0.008));
    }
    add('dark', box(wT * 1.4, 0.1, 0.03, 0, fT + 0.08, rear - 0.012));
    if (lod === 0) {
      add('chrome', box(wN * 1.0, 0.012, 0.012, 0, yN - 0.085, front + 0.034));
      add('chrome', box(0.44, 0.014, 0.012, 0, (yT + fT) / 2 + 0.14, rear - 0.032));
      const ex = new THREE.CylinderGeometry(0.035, 0.035, 0.1, 12); ex.rotateX(Math.PI / 2);
      add('chrome', ex.translate(-wT * 0.75, fT + 0.07, rear + 0.02));
      // the third brake light at the top of the rear window, an aerial fin, wipers
      add('tail', box(0.24, 0.016, 0.02, 0, Ln.top(zRE - 0.08) + 0.012, zRE - 0.08));
      add('dark', box(0.03, 0.045, 0.13, 0, Ln.top(zRE + 0.16) + 0.04, zRE + 0.16));
      for (const sg of [-1, 1]) add('dark', box(0.46, 0.012, 0.018, sg * 0.28, Ln.top(zC - 0.05) + 0.03, zC - 0.05, sg * 0.08));
    }
    if (type === 'pickup') {
      // the bed, open between its walls
      const zb0 = rear + 0.2, zb1 = zRB - 0.14;
      add('dark', box((Ln.plan(-h * 0.5) - 0.16) * 2, 0.03, zb1 - zb0, 0, Ln.top((zb0 + zb1) / 2) + 0.012, (zb0 + zb1) / 2));
    }
    if (type === 'suv' || type === 'wagon' || type === 'van') for (const sg of [-1, 1]) { const p = flank((zWT + zRE) / 2, 11); add('trim', box(0.03, 0.028, (zWT - zRE) * 0.82, sg * p.x, p.y + 0.03, p.z)); }
  }
  const Pf = { zF, zR };
  const side = (z: number, _y: number) => Ln.plan(z);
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

  // five materials a car: paint (tinted per car), glass, and matte, metal and lamp parts coloured per vertex
  const groups: Record<string, THREE.BufferGeometry[]> = {};
  for (const [kind, gs] of Object.entries(out)) {
    const [group, hex] = GROUP[kind] ?? ['matte', 0x08080a];
    const g = mergeGeometries(gs, false)!;
    if (group !== 'paint' && group !== 'glass') {
      const c = new THREE.Color(hex), n = g.getAttribute('position').count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    (groups[lod === 2 && group === 'metal' ? 'matte' : group] ??= []).push(g);
  }
  const parts = Object.entries(groups).map(([kind, gs]) => ({ kind, geo: mergeGeometries(gs, false)! }));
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

type U = { [k: string]: THREE.IUniform };
const shared = new Map<string, THREE.Material>();
/** the material for a group of parts, shared by every car (the paint takes each car's own colour per instance) */
export function carMaterial(kind: string, lod: number, u: U): THREE.Material {
  const far = lod > 1;
  const key = `${kind}${far ? 's' : ''}`;
  const have = shared.get(key);
  if (have) return have;
  let m: THREE.MeshStandardMaterial;
  switch (kind) {
    case 'paint':
      m = far ? new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.35 })
        : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.32, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.1 });
      break;
    case 'glass':
      m = far ? new THREE.MeshStandardMaterial({ color: 0x0a0d10, metalness: 0.6, roughness: 0.1 })
        : new THREE.MeshPhysicalMaterial({ color: 0x07090b, metalness: 0.25, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5 });
      break;
    case 'metal': m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.8, roughness: 0.3 }); break;
    // (a lamp unlit is a glossy lens over a reflector: it shows the sky, not a flat colour)
    case 'lamp': m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.1, metalness: 0.55, emissive: 0xffffff, emissiveIntensity: 1 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8 }); break;
  }
  const lamp = kind === 'lamp', body = kind === 'paint' || kind === 'matte';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlink = u.uBlink; sh.uniforms.uLampK = u.uLampK; sh.uniforms.uHeadK = u.uHeadK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLamp; varying vec4 vLamp; varying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aLamp; vLocal = position;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBlink; uniform float uLampK; uniform float uHeadK; varying vec4 vLamp; varying vec3 vLocal;');
    if (body) {
      // road film low on the body, and the dark under the car
      f = f
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat lowK = smoothstep(0.1, 0.6, vLocal.y);\ndiffuseColor.rgb *= mix(vec3(0.6, 0.56, 0.5), vec3(1.0), lowK);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(min(1.0, roughnessFactor + 0.3), roughnessFactor, lowK);')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{
  float ao = mix(0.25, 1.0, smoothstep(0.02, 0.5, vLocal.y));
  reflectedLight.indirectDiffuse *= ao;
  reflectedLight.indirectSpecular *= mix(0.35, 1.0, smoothstep(0.02, 0.45, vLocal.y));
}`);
    }
    // a lamp glows in its own colour (painted per vertex); its lens is a dark tint of it
    if (lamp) f = f
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 lampCol = diffuseColor.rgb;\ndiffuseColor.rgb = mix(vec3(dot(lampCol, vec3(0.33))), lampCol, 0.75) * 0.45;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = lampCol;\n' + LAMP);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `veh-${kind}-${far ? 's' : 'p'}`;
  shared.set(key, m);
  return m;
}
