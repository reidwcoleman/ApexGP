import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, noiseNormal, brushed, carbon, braid, faceOut, loft, tube, cyl, rbox, at, clean } from './cockpit';

/**
 * The rest of the bike, below and around the cockpit: a 1000 cc class superbike built to the measured
 * proportions of a real one (a studio side view, scaled by its 1.40 m wheelbase): 120/70 and 190/55 R17
 * tyres on forged Y-spoke wheels, 24 degrees of rake, 330 mm floating discs with radial monobloc
 * calipers, 43 mm upside-down forks, a 620 mm braced aluminium swingarm, an inline four with its
 * heat-blued headers and an underbelly collector, a hexagonal titanium can with a carbon cap, the
 * painted side and nose fairings with their gills, LED headlights, the black belly pan, seat, tail
 * with its LED light, rearsets, chain and sprockets, radiator, plate hanger. Same frame as the
 * cockpit: +z forward, +x the bike's left, y up, origin on the ground under the steering head.
 *
 * Moving parts: the steering group (fork, front wheel, calipers, fender) goes in the cockpit's bars;
 * the front slider moves up the fork axis with compression; the swingarm turns about its pivot; the
 * wheels spin; the chain runs. `update()` puts both tyres on the road from the rig's world pose.
 */

export interface BikeStyle { color: string; accent: string; rim: string; winglets: boolean; can: 'long' | 'short' | 'twin' }
export const STYLES: Record<string, BikeStyle> = {
  r6: { color: '#a3141c', accent: '#f2f2f2', rim: '#141416', winglets: false, can: 'short' },
  k1: { color: '#1f5fa8', accent: '#f2f2f2', rim: '#c69a3c', winglets: true, can: 'long' },
  h2: { color: '#1b1c1e', accent: '#7d8489', rim: '#141416', winglets: true, can: 'twin' },
};

// geometry constants (metres)
export const FORK_TOP = new THREE.Vector3(0, 0.887, 0);
export const FORK_UP = new THREE.Vector3(0, Math.cos(THREE.MathUtils.degToRad(24)), -Math.sin(THREE.MathUtils.degToRad(24)));
const FORK_LEN = 0.636; // top cap to axle, fully extended
export const FRONT_R = 0.302, REAR_R = 0.322, FRONT_RC = 0.062, REAR_RC = 0.085;
export const SA_PIVOT = new THREE.Vector3(0, 0.5, -0.555);
export const SA_LEN = 0.62;

// ------------------------------------------------------------------ textures

function tread(width: number) {
  // u runs round the tyre, v across the profile (0 one bead .. 1 the other): a few long angled grooves
  // on the shoulders, a smooth worn crown, moulded rings on the sidewalls
  return canvasTex(1024, 256, (g) => {
    g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, 1024, 256);
    const groove = (y0: number, dir: number) => {
      for (let i = 0; i < 24; i++) {
        const x = i * (1024 / 24);
        g.strokeStyle = 'rgb(70,128,200)'; g.lineWidth = 5 * width;
        g.beginPath(); g.moveTo(x, y0); g.bezierCurveTo(x + 18 * dir, y0 + 14, x + 34 * dir, y0 + 26, x + 60 * dir, y0 + 34); g.stroke();
        g.strokeStyle = 'rgb(190,128,240)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x + 3, y0); g.bezierCurveTo(x + 21 * dir, y0 + 14, x + 37 * dir, y0 + 26, x + 63 * dir, y0 + 34); g.stroke();
      }
    };
    groove(70, 1); groove(152, -1);
    for (const y of [22, 30, 226, 234]) { g.fillStyle = 'rgb(128,170,250)'; g.fillRect(0, y, 1024, 2); g.fillStyle = 'rgb(128,86,250)'; g.fillRect(0, y + 2, 1024, 2); }
  }, false);
}
function treadRough() {
  return canvasTex(64, 256, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#e6e6e6'); grd.addColorStop(0.3, '#d0d0d0'); grd.addColorStop(0.5, '#a8a8a8'); grd.addColorStop(0.7, '#d0d0d0'); grd.addColorStop(1, '#e6e6e6');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 256);
  }, false);
}
/** a floating disc in planar uv: anodised carrier with windows, steel rotor with three rows of drillings (cut out) */
function discTex(rIn: number, rCarrier: number, rOut: number, carrierCol: string) {
  return canvasTex(512, 512, (g) => {
    const C = 256, k = 256 / rOut;
    g.clearRect(0, 0, 512, 512);
    // rotor
    g.fillStyle = '#9a9ea2'; g.beginPath(); g.arc(C, C, rOut * k, 0, Math.PI * 2); g.arc(C, C, rCarrier * k, 0, Math.PI * 2, true); g.fill('evenodd');
    // the pad track: brighter, with fine circular scoring
    for (let r = rCarrier + 0.006; r < rOut - 0.003; r += 0.0011) { g.strokeStyle = `rgba(${200 + Math.random() * 40},${200 + Math.random() * 40},${205 + Math.random() * 40},0.35)`; g.lineWidth = 1; g.beginPath(); g.arc(C, C, r * k, 0, Math.PI * 2); g.stroke(); }
    // drillings
    g.globalCompositeOperation = 'destination-out';
    for (let ring = 0; ring < 3; ring++) {
      const r = rCarrier + (rOut - rCarrier) * (0.3 + ring * 0.22);
      const n = 24;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + ring * 0.09; g.beginPath(); g.arc(C + Math.cos(a) * r * k, C + Math.sin(a) * r * k, 0.0032 * k, 0, Math.PI * 2); g.fill(); }
    }
    g.globalCompositeOperation = 'source-over';
    // carrier with six windows
    g.fillStyle = carrierCol; g.beginPath(); g.arc(C, C, rCarrier * k, 0, Math.PI * 2); g.arc(C, C, rIn * k, 0, Math.PI * 2, true); g.fill('evenodd');
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.save(); g.translate(C, C); g.rotate(a);
      g.beginPath(); g.ellipse((rIn + rCarrier) / 2 * k, 0, (rCarrier - rIn) * 0.32 * k, 0.014 * k, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
    // floating buttons
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3; g.fillStyle = '#d8dadc'; g.beginPath(); g.arc(C + Math.cos(a) * rCarrier * k, C + Math.sin(a) * rCarrier * k, 0.0045 * k, 0, Math.PI * 2); g.fill(); }
  }, true);
}
/** heat colour along a header: straw, gold, blue and purple near the ports, grey further down */
function heatTex() {
  return canvasTex(512, 16, (g) => {
    const grd = g.createLinearGradient(0, 0, 512, 0);
    grd.addColorStop(0, '#6d6a74'); grd.addColorStop(0.06, '#a08a5e'); grd.addColorStop(0.14, '#5b4c78'); grd.addColorStop(0.26, '#38507e');
    grd.addColorStop(0.42, '#5d6a80'); grd.addColorStop(0.65, '#7d8085'); grd.addColorStop(1, '#8a8b8d');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 16);
  }, true);
}
function chainTex() {
  return canvasTex(256, 16, (g) => {
    g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, 256, 16);
    for (let x = 0; x < 256; x += 16) {
      g.fillStyle = '#6e6e6e'; g.beginPath(); g.roundRect(x + 1, 2, 14, 12, 5); g.fill();
      g.fillStyle = '#b0b0b0'; g.beginPath(); g.arc(x + 4, 8, 2, 0, Math.PI * 2); g.arc(x + 12, 8, 2, 0, Math.PI * 2); g.fill();
    }
  }, true);
}
/** the side panel's livery: the body colour, a sweeping accent band and a pinstripe (u along z, v along y) */
function sideLivery(color: string, accent: string, mirror = false) {
  return canvasTex(1024, 512, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = accent;
    g.beginPath(); g.moveTo(0, 360); g.bezierCurveTo(300, 330, 650, 180, 1024, 120); g.lineTo(1024, 190); g.bezierCurveTo(650, 250, 320, 400, 0, 430); g.closePath(); g.fill();
    g.fillStyle = '#0d0e10';
    g.beginPath(); g.moveTo(0, 440); g.bezierCurveTo(320, 410, 650, 262, 1024, 202); g.lineTo(1024, 212); g.bezierCurveTo(650, 272, 320, 420, 0, 452); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.font = '800 92px "Barlow Condensed", sans-serif'; g.textAlign = 'center';
    g.save(); g.translate(560, 330); g.rotate(-0.2); if (mirror) g.scale(-1, 1); g.fillText('27', 0, 0); g.restore();
  }, true);
}
/** an alpha mask: white inside the outline, the vents cut out; outline points are (u, v) in 0..1 */
function maskTex(outline: [number, number][], holes: [number, number][][]) {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
    const path = (pts: [number, number][]) => { g.beginPath(); pts.forEach(([u, v], i) => (i ? g.lineTo(u * 512, (1 - v) * 512) : g.moveTo(u * 512, (1 - v) * 512))); g.closePath(); };
    g.fillStyle = '#fff'; path(outline); g.fill();
    g.fillStyle = '#000'; for (const h of holes) { path(h); g.fill(); }
  }, false);
}

// ------------------------------------------------------------------ geometry helpers

/** a curved panel: a grid over the (z, y) box of its outline, pushed out to x = side * bulge(z, y), cut by an alpha mask */
function panel(outline: [number, number][], holes: [number, number][][], side: number, bulge: (z: number, y: number) => number, res = [48, 28]) {
  let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [z, y] of outline) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const [nz, ny] = res;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nz; i++) {
    const u = i / nz, v = j / ny;
    const z = z0 + (z1 - z0) * u, y = y0 + (y1 - y0) * v;
    pos.push(side * bulge(z, y), y, z);
    uv.push(side > 0 ? u : u, v);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) {
    const a = j * (nz + 1) + i, b = a + nz + 1;
    if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const toUV = (pts: [number, number][]) => pts.map(([z, y]) => [(z - z0) / (z1 - z0), (y - y0) / (y1 - y0)] as [number, number]);
  return { geo: g, mask: maskTex(toUV(outline), holes.map(toUV)) };
}
/** a lathe about the x axis from (radius, x) points */
function latheX(pts: [number, number][], seg = 64) {
  const g = new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg);
  g.rotateZ(-Math.PI / 2);
  return g;
}
/** an annulus sector extruded along x (calipers, sprocket guards) */
function sector(r0: number, r1: number, a0: number, a1: number, depth: number, bevel = 0.004) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, a0, a1, false);
  s.absarc(0, 0, r0, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  // shape x -> z (forward), shape y -> y, extrusion -> x
  g.rotateY(Math.PI / 2);
  return g;
}
/** a toothed sprocket in the y-z plane */
function sprocket(r: number, teeth: number, depth: number, holes: number) {
  const s = new THREE.Shape();
  for (let i = 0; i <= teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const k = i % 4;
    const rr = k === 1 || k === 2 ? r : r - 0.009;
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  for (let i = 0; i < holes; i++) { const a = (i / holes) * Math.PI * 2; const h = new THREE.Path(); h.absarc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.17, 0, Math.PI * 2, true); s.holes.push(h); }
  const hub = new THREE.Path(); hub.absarc(0, 0, r * 0.22, 0, Math.PI * 2, true); s.holes.push(hub);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(Math.PI / 2);
  return g;
}
/** forged wheel: five Y spokes, as one extruded face (spoke plane y-z, thickness along x) */
function spokes(rHub: number, rRim: number, depth: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, rRim, 0, Math.PI * 2, false);
  const polar = (r: number, a: number) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  const split = rHub + (rRim - rHub) * 0.38;
  const spread = THREE.MathUtils.degToRad(13);
  const armW = 0.0085, stemW = 0.013;
  const armA = (r: number, sgn: number) => sgn * spread * Math.max(0, (r - split) / (rRim - split));
  for (let k = 0; k < 5; k++) {
    const s0 = (k / 5) * Math.PI * 2, s1 = ((k + 1) / 5) * Math.PI * 2;
    // the window between this spoke's right arm and the next spoke's left arm
    const h = new THREE.Path();
    const pts: THREE.Vector2[] = [];
    const N = 10;
    for (let i = 0; i <= N; i++) { const r = split + (rRim - 0.006 - split) * (i / N); pts.push(polar(r, s0 + armA(r, 1) + armW / r)); }
    const aEnd0 = s0 + spread + armW / (rRim - 0.006), aEnd1 = s1 - spread - armW / (rRim - 0.006);
    for (let i = 1; i < 12; i++) pts.push(polar(rRim - 0.006, aEnd0 + (aEnd1 - aEnd0) * (i / 12)));
    for (let i = N; i >= 0; i--) { const r = split + (rRim - 0.006 - split) * (i / N); pts.push(polar(r, s1 + armA(r, -1) - armW / r)); }
    for (let i = 0; i <= 6; i++) { const r = split - (split - rHub - 0.006) * (i / 6); pts.push(polar(r, s1 - stemW / r)); }
    for (let i = 1; i < 8; i++) pts.push(polar(rHub + 0.006, s1 - stemW / (rHub + 0.006) - (s1 - s0 - 2 * stemW / (rHub + 0.006)) * (i / 8)));
    for (let i = 6; i >= 0; i--) { const r = split - (split - rHub - 0.006) * (i / 6); pts.push(polar(r, s0 + stemW / r)); }
    h.setFromPoints(pts.reverse());
    s.holes.push(h);
    // the slot inside the Y
    const y = new THREE.Path();
    const yp: THREE.Vector2[] = [];
    const r0 = split + 0.045;
    for (let i = 0; i <= N; i++) { const r = r0 + (rRim - 0.006 - r0) * (i / N); yp.push(polar(r, s0 + armA(r, -1) + armW / r)); }
    for (let i = 1; i < 6; i++) { const a0 = s0 - spread + armW / (rRim - 0.006), a1 = s0 + spread - armW / (rRim - 0.006); yp.push(polar(rRim - 0.006, a0 + (a1 - a0) * (i / 6))); }
    for (let i = N; i >= 0; i--) { const r = r0 + (rRim - 0.006 - r0) * (i / N); yp.push(polar(r, s0 + armA(r, 1) - armW / r)); }
    y.setFromPoints(yp.reverse());
    s.holes.push(y);
  }
  const hub = new THREE.Path(); hub.absarc(0, 0, 0.018, 0, Math.PI * 2, true); s.holes.push(hub);
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 2, curveSegments: 48 });
  g.translate(0, 0, -(depth - 0.006) / 2);
  g.rotateY(Math.PI / 2);
  return g;
}
/** a loft whose sections leave the top open (angles measured from +x, the top is pi/2) */
function openLoft(sec: { c: [number, number, number]; w: number; h: number; n: number; taper?: number }[], gap: number, around = 48) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const a0 = Math.PI / 2 + gap, a1 = Math.PI / 2 + Math.PI * 2 - gap;
  for (let i = 0; i < sec.length; i++) {
    const S = sec[i];
    for (let j = 0; j <= around; j++) {
      const a = a0 + ((a1 - a0) * j) / around;
      const ca = Math.cos(a), sa = Math.sin(a);
      const yy = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / S.n);
      const tw = 1 - (S.taper ?? 0) * (1 - yy) * 0.5;
      pos.push(S.c[0] + Math.sign(ca) * Math.pow(Math.abs(ca), 2 / S.n) * S.w * tw, S.c[1] + yy * S.h, S.c[2]);
      uv.push(j / around, i / (sec.length - 1));
    }
  }
  const R = around + 1;
  for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < around; j++) { const a = i * R + j, b = a + 1, c = a + R, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ the bike

export interface Superbike {
  group: THREE.Group;      // fixed to the frame
  steer: THREE.Group;      // goes in the cockpit's bars (fork outers, lower clamp)
  slider: THREE.Group;     // in steer: moves up the fork axis
  frontWheel: THREE.Group; // in slider: spins
  swingarm: THREE.Group;   // pivots
  rearWheel: THREE.Group;  // in swingarm: spins
  chainTex: THREE.Texture;
  tail: THREE.MeshStandardMaterial;
  head: THREE.MeshStandardMaterial;
  paints: THREE.MeshPhysicalMaterial[];
  style: BikeStyle;
  fork: number; saAngle: number; spinF: number; spinR: number;
}

export function buildSuperbike(style: BikeStyle): Superbike {
  const group = new THREE.Group(), steer = new THREE.Group(), slider = new THREE.Group(), frontWheel = new THREE.Group();
  const swingarm = new THREE.Group(), rearWheel = new THREE.Group();
  const grain = noiseNormal(256, 3, 3.5), flake = noiseNormal(256, 1, 1.2), brush = brushed();
  const paintOf = (map: THREE.Texture | null, color: string) => new THREE.MeshPhysicalMaterial({ color: map ? 0xffffff : new THREE.Color(color), map, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, normalMap: flake, normalScale: new THREE.Vector2(0.06, 0.06) });
  const paint = paintOf(null, style.color);
  const plastic = new THREE.MeshStandardMaterial({ color: 0x121314, roughness: 0.78, normalMap: grain, normalScale: new THREE.Vector2(0.5, 0.5) });
  const satin = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.5, metalness: 0.3 });
  const frameM = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.42, metalness: 0.55, roughnessMap: brush });
  const armM = style.rim === '#141416' && style.color !== '#1b1c1e' ? new THREE.MeshStandardMaterial({ color: 0xb8bbbe, metalness: 0.85, roughness: 0.4, roughnessMap: brush }) : frameM;
  const alu = new THREE.MeshStandardMaterial({ color: 0xb6b9bc, metalness: 0.85, roughness: 0.4, roughnessMap: brush });
  const cast = new THREE.MeshStandardMaterial({ color: 0x8e9194, metalness: 0.9, roughness: 0.55, normalMap: grain, normalScale: new THREE.Vector2(0.25, 0.25) });
  const anod = new THREE.MeshStandardMaterial({ color: 0x1d1e20, metalness: 0.9, roughness: 0.38, roughnessMap: brush });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8ab4c, metalness: 1, roughness: 0.26, roughnessMap: brush });
  const dlc = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, metalness: 1, roughness: 0.18 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd9dbdd, metalness: 1, roughness: 0.16 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9, normalMap: grain, normalScale: new THREE.Vector2(1.2, 1.2) });
  const carbonM = new THREE.MeshPhysicalMaterial({ map: carbon(), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  const braidM = new THREE.MeshStandardMaterial({ map: braid(), metalness: 0.7, roughness: 0.45 });
  const rimM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(style.rim), metalness: style.rim === '#141416' ? 0.4 : 1, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15 });
  const caliperM = new THREE.MeshPhysicalMaterial({ color: style.rim === '#c69a3c' ? 0x8f1d1d : 0xc79a3a, metalness: 0.6, roughness: 0.32, clearcoat: 0.7 });
  const heat = new THREE.MeshStandardMaterial({ map: heatTex(), metalness: 1, roughness: 0.32 });
  const ti = new THREE.MeshStandardMaterial({ color: 0xa8acb2, metalness: 1, roughness: 0.3, roughnessMap: brush });
  const tyreT = tread(1);
  const tyreM = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.88, roughnessMap: treadRough(), normalMap: tyreT, normalScale: new THREE.Vector2(1.6, 1.6) });
  const ct = chainTex(); ct.repeat.set(40, 1);
  const chainM = new THREE.MeshStandardMaterial({ map: ct, metalness: 0.8, roughness: 0.45 });
  const lens = new THREE.MeshPhysicalMaterial({ color: 0x06070a, metalness: 0.2, roughness: 0.05, clearcoat: 1 });
  const ledHead = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, emissive: 0xeaf2ff, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.2 });
  const ledTail = new THREE.MeshStandardMaterial({ color: 0x300404, emissive: 0xff1a12, emissiveIntensity: 1.2 });
  const amber = new THREE.MeshStandardMaterial({ color: 0x442200, emissive: 0xff8a1a, emissiveIntensity: 0.1, roughness: 0.2 });
  const radM = new THREE.MeshStandardMaterial({ color: 0x1a1b1c, metalness: 0.6, roughness: 0.5, map: canvasTex(64, 64, (g) => { g.fillStyle = '#222'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#4a4a4a'; for (let x = 0; x < 64; x += 3) g.fillRect(x, 0, 1, 64); g.fillStyle = '#111'; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 2); }, true, 8) });
  const seatM = new THREE.MeshStandardMaterial({ color: 0x151516, roughness: 0.95, normalMap: noiseNormal(256, 2, 6), normalScale: new THREE.Vector2(0.8, 0.8) });
  const paints: THREE.MeshPhysicalMaterial[] = [paint];

  const parts = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>();
  const add = (into: THREE.Object3D, m: THREE.Material, g: THREE.BufferGeometry) => {
    if (!parts.has(into)) parts.set(into, new Map());
    const mp = parts.get(into)!;
    if (!mp.has(m)) mp.set(m, []);
    mp.get(m)!.push(clean(g));
  };
  const own = (into: THREE.Object3D, m: THREE.Material, g: THREE.BufferGeometry) => { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; into.add(mesh); return mesh; };

  // ================================================================ front end
  const fp = (t: number) => FORK_TOP.clone().addScaledVector(FORK_UP, -t);
  const axleF = fp(FORK_LEN);
  slider.position.copy(axleF);
  steer.add(slider);
  slider.add(frontWheel);
  for (const sx of [-1, 1]) {
    // outer tubes: from the top clamp down to their seals (gold), held by the lower clamp
    const x = sx * 0.11;
    const outer = cyl(0.0285, 0.36, 40); outer.translate(0, -0.18, 0);
    outer.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), FORK_UP)); outer.translate(x, FORK_TOP.y, FORK_TOP.z);
    add(steer, gold, outer);
    const seal = cyl(0.03, 0.018, 40); seal.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), FORK_UP));
    const sp = fp(0.36); seal.translate(x, sp.y, sp.z); add(steer, anod, seal);
    // stanchions (DLC), the axle lug with the caliper mounts: all on the slider, relative to the axle
    const stan = cyl(0.0215, 0.3, 40); stan.translate(0, 0.15 + 0.03, 0);
    stan.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), FORK_UP)); stan.translate(x, 0, 0);
    add(slider, dlc, stan);
    const lug = rbox(0.034, 0.1, 0.05, 0.012); lug.translate(0, 0.03, -0.005);
    lug.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), FORK_UP)); lug.translate(x, 0, 0);
    add(slider, anod, lug);
    add(slider, anod, at(cyl(0.012, 0.024, 16), x + sx * 0.022, 0, 0, 0, 0, Math.PI / 2)); // axle pinch
    // the radial caliper: hugging the disc behind and above the axle
    const cal = sector(0.112, 0.168, THREE.MathUtils.degToRad(20), THREE.MathUtils.degToRad(62), 0.05, 0.006);
    cal.translate(sx * 0.075, 0, 0);
    add(slider, caliperM, cal);
    for (const a of [125, 153]) { const r = 0.14, ar = THREE.MathUtils.degToRad(a); add(slider, steel, at(cyl(0.006, 0.058, 10), sx * 0.075, Math.sin(ar) * r, Math.cos(ar) * r, 0, 0, Math.PI / 2)); }
    // the brake line down the leg
    const top = fp(0.42).sub(axleF);
    add(slider, braidM, tube([[sx * 0.08, Math.sin(2.4) * 0.17, Math.cos(2.4) * 0.17], [sx * 0.07, 0.12, -0.12], [sx * 0.06, top.y + 0.06, top.z - 0.06]], 0.0045, 24, 8));
  }
  // lower triple clamp
  {
    const lc = fp(0.2);
    const s = new THREE.Shape();
    s.moveTo(-0.15, -0.03); s.bezierCurveTo(-0.16, 0.04, -0.07, 0.06, 0, 0.06); s.bezierCurveTo(0.07, 0.06, 0.16, 0.04, 0.15, -0.03); s.bezierCurveTo(0.1, -0.07, -0.1, -0.07, -0.15, -0.03);
    for (const hx of [-0.11, 0.11]) { const h = new THREE.Path(); h.absarc(hx, 0, 0.028, 0, Math.PI * 2, true); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
    g.rotateX(Math.PI / 2); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), FORK_UP)); g.translate(0, lc.y + 0.02, lc.z);
    add(steer, cast, g);
  }
  // front fender: a painted shell over the tyre
  {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const NA = 24, NW = 8, r = FRONT_R + 0.03;
    for (let i = 0; i <= NA; i++) {
      const a = THREE.MathUtils.degToRad(40 + 110 * (i / NA));
      for (let j = 0; j <= NW; j++) {
        const w = (j / NW - 0.5) * 2;
        const xr = w * 0.075, lift = 0.022 * (1 - w * w);
        pos.push(xr, Math.sin(a) * (r + lift), Math.cos(a) * (r + lift));
        uv.push(i / NA, j / NW);
      }
    }
    for (let i = 0; i < NA; i++) for (let j = 0; j < NW; j++) { const a = i * (NW + 1) + j, b = a + NW + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const fm = paint.clone(); fm.side = THREE.DoubleSide; paints.push(fm);
    own(slider, fm, g);
  }

  // ================================================================ wheels
  const makeWheel = (into: THREE.Group, R: number, W: number, rimW: number, front: boolean) => {
    // tyre: round crown, sidewalls down to the rim's flanges
    const rc = W * 0.5 * 1.02, rb = 0.2225;
    const prof: [number, number][] = [];
    const phiMax = THREE.MathUtils.degToRad(76);
    prof.push([rb, -rimW / 2 - 0.004]);
    prof.push([rb + 0.012, -W * 0.46]);
    for (let i = 0; i <= 28; i++) { const ph = -phiMax + (2 * phiMax * i) / 28; prof.push([R - rc + rc * Math.cos(ph), rc * Math.sin(ph)]); }
    prof.push([rb + 0.012, W * 0.46]);
    prof.push([rb, rimW / 2 + 0.004]);
    const tyre = latheX(prof, 96);
    // lathe uv: u around, v along the profile: swap for the tread texture
    const uv = tyre.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, u * (front ? 3 : 3.4), v); }
    own(into, tyreM, tyre);
    // rim: barrel and flanges (lathe), the spokes, the hub
    const rim = latheX([[0.2235, -rimW / 2 - 0.006], [0.2215, -rimW / 2], [0.214, -rimW / 2 + 0.006], [0.208, -rimW / 2 + 0.012], [0.206, 0], [0.208, rimW / 2 - 0.012], [0.214, rimW / 2 - 0.006], [0.2215, rimW / 2], [0.2235, rimW / 2 + 0.006]], 96);
    add(into, rimM, rim);
    add(into, rimM, spokes(0.05, 0.209, 0.03));
    add(into, rimM, at(cyl(0.05, front ? 0.13 : 0.16, 32), 0, 0, 0, 0, 0, Math.PI / 2));
    add(into, steel, at(cyl(0.02, front ? 0.17 : 0.2, 16), 0, 0, 0, 0, 0, Math.PI / 2));
    // valve stem
    add(into, steel, at(cyl(0.004, 0.025, 8), 0.02, 0.2, 0, 0.3, 0, 0));
  };
  makeWheel(frontWheel, FRONT_R, 0.12, 0.09, true);
  // front discs (in the wheel: they spin)
  const discF = discTex(0.05, 0.11, 0.165, style.rim === '#c69a3c' ? '#c69a3c' : '#1c1c1e');
  const discMF = new THREE.MeshStandardMaterial({ map: discF, metalness: 0.85, roughness: 0.32, alphaTest: 0.5, side: THREE.DoubleSide });
  for (const sx of [-1, 1]) { const d = new THREE.RingGeometry(0.05, 0.165, 96, 1); d.rotateY(Math.PI / 2); d.translate(sx * 0.072, 0, 0); own(frontWheel, discMF, d); }

  // ================================================================ swingarm, rear wheel, chain
  swingarm.position.copy(SA_PIVOT);
  const saRest = Math.asin((REAR_R - SA_PIVOT.y) / SA_LEN); // below horizontal
  for (const sx of [-1, 1]) {
    // a braced box beam each side, deep at the pivot, tapering to the axle; the right one curves up under the can
    const secs: { c: [number, number, number]; w: number; h: number; n: number }[] = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const z = -SA_LEN * u;
      const h = 0.11 - 0.055 * u;
      const lift = sx < 0 ? 0.03 * Math.sin(Math.PI * u) : 0;
      secs.push({ c: [sx * (0.115 + 0.012 * Math.sin(Math.PI * u)), lift, z], w: 0.026, h: h / 2, n: 3.4 });
    }
    add(swingarm, armM, faceOut(loft(secs, 24), new THREE.Vector3(sx * 0.115, 0, -SA_LEN / 2)));
    // under-bracing (the "banana" truss) on the right
    if (sx < 0) add(swingarm, armM, tube([[sx * 0.115, -0.05, -0.08], [sx * 0.12, -0.09, -0.3], [sx * 0.118, -0.03, -0.52]], 0.014, 24, 10));
    // chain adjuster block and axle nut
    add(swingarm, anod, at(rbox(0.012, 0.05, 0.07, 0.006), sx * 0.135, 0, -SA_LEN));
    add(swingarm, steel, at(cyl(0.016, 0.012, 6), sx * 0.143, 0, -SA_LEN, 0, 0, Math.PI / 2));
  }
  add(swingarm, armM, at(rbox(0.24, 0.07, 0.07, 0.02), 0, 0.005, -0.13));
  add(swingarm, cast, at(cyl(0.03, 0.3, 24), 0, 0, 0, 0, 0, Math.PI / 2));
  rearWheel.position.set(0, 0, -SA_LEN);
  swingarm.add(rearWheel);
  makeWheel(rearWheel, REAR_R, 0.19, 0.152, false);
  {
    const d = new THREE.RingGeometry(0.04, 0.11, 72, 1); d.rotateY(Math.PI / 2); d.translate(-0.088, 0, 0);
    own(rearWheel, new THREE.MeshStandardMaterial({ map: discTex(0.04, 0.075, 0.11, '#1c1c1e'), metalness: 0.85, roughness: 0.32, alphaTest: 0.5, side: THREE.DoubleSide }), d);
    add(rearWheel, alu, sprocket(0.108, 43, 0.006, 6).translate(0.09, 0, 0));
    // rear caliper on its hanger, below the disc
    const cal = sector(0.075, 0.12, THREE.MathUtils.degToRad(195), THREE.MathUtils.degToRad(230), 0.042, 0.005); cal.translate(-0.088, 0, 0);
    // (fixed to the swingarm, not spinning)
    const cg = cal.clone(); cg.translate(0, 0, -SA_LEN);
    add(swingarm, caliperM, cg);
    add(swingarm, anod, tube([[-0.1, -0.08, -SA_LEN + 0.05], [-0.105, -0.04, -SA_LEN + 0.25], [-0.11, 0.0, -SA_LEN + 0.45]], 0.008, 16, 8));
  }
  // chain: from the gearbox sprocket to the rear sprocket, on the left, in the swingarm's frame
  {
    const fsW = new THREE.Vector3(0.09, 0.44, -0.47).sub(SA_PIVOT).applyAxisAngle(new THREE.Vector3(1, 0, 0), -saRest);
    const rs = new THREE.Vector3(0.09, 0, -SA_LEN);
    const r1 = 0.044, r2 = 0.105;
    const pts: THREE.Vector3[] = [];
    const dirV = new THREE.Vector2(rs.z - fsW.z, rs.y - fsW.y); const L = dirV.length(); dirV.normalize();
    const nrm = new THREE.Vector2(-dirV.y, dirV.x);
    const ang0 = Math.atan2(nrm.x, nrm.y);
    // top run, around the rear sprocket, bottom run, around the front sprocket
    const P2 = (c: THREE.Vector3, r: number, a: number) => new THREE.Vector3(0.09, c.y + Math.cos(a) * r, c.z + Math.sin(a) * r);
    void L;
    for (let i = 0; i <= 24; i++) pts.push(P2(rs, r2, ang0 + Math.PI * (i / 24)));
    for (let i = 0; i <= 12; i++) pts.push(P2(fsW, r1, ang0 + Math.PI + Math.PI * (i / 12)));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    const g = new THREE.TubeGeometry(curve, 160, 0.006, 6, true);
    g.translate(-0.09, 0, 0); g.scale(1.8, 1, 1); g.translate(0.09, 0, 0);
    const cm = own(swingarm, chainM, g); void cm;
    // the gearbox sprocket and its cover
    add(group, alu, sprocket(0.044, 16, 0.006, 0).translate(0.09, 0.44, -0.47));
    add(group, cast, at(cyl(0.07, 0.02, 32), 0.11, 0.44, -0.47, 0, 0, Math.PI / 2));
  }
  // the shock, glimpsed between the swingarm and the frame
  add(group, gold, tube([[0, 0.5, -0.66], [0, 0.6, -0.62], [0, 0.72, -0.58]], 0.022, 12, 12));
  const springM = new THREE.MeshStandardMaterial({ color: style.rim === '#c69a3c' ? 0xd8ab4c : 0xb51c1c, metalness: 0.5, roughness: 0.35 });
  for (let i = 0; i < 9; i++) add(group, springM, at(new THREE.TorusGeometry(0.033, 0.006, 6, 20), 0, 0.53 + i * 0.022, -0.65 + i * 0.008, Math.PI / 2 + 0.3, 0, 0));

  // ================================================================ frame, engine, exhaust
  for (const sx of [-1, 1]) {
    // the cast pivot plates where the spars come down to the swingarm
    add(group, frameM, at(rbox(0.05, 0.4, 0.13, 0.02), sx * 0.155, 0.55, -0.56));
    add(group, steel, at(cyl(0.022, 0.012, 6), sx * 0.183, SA_PIVOT.y, SA_PIVOT.z, 0, 0, Math.PI / 2));
    // spars joining the cockpit's spars to the plates
    add(group, frameM, tube([[sx * 0.2, 0.78, -0.3], [sx * 0.19, 0.74, -0.48], [sx * 0.165, 0.68, -0.56]], 0.035, 16, 10));
    // the subframe up to the tail
    add(group, anod, tube([[sx * 0.12, 0.76, -0.6], [sx * 0.1, 0.8, -0.95], [sx * 0.08, 0.86, -1.22]], 0.012, 16, 8));
    add(group, anod, tube([[sx * 0.14, 0.52, -0.62], [sx * 0.11, 0.68, -0.9], [sx * 0.09, 0.8, -1.1]], 0.01, 16, 8));
  }
  // engine: crankcases, cylinder block leaning forward, head, side covers
  add(group, satin, at(rbox(0.34, 0.26, 0.42, 0.05), 0, 0.33, -0.36));
  add(group, satin, at(rbox(0.4, 0.24, 0.22, 0.04), 0, 0.55, -0.2, -0.55, 0, 0));
  add(group, satin, at(rbox(0.38, 0.1, 0.2, 0.03), 0, 0.67, -0.12, -0.55, 0, 0));
  add(group, cast, at(rbox(0.3, 0.06, 0.18, 0.02), 0, 0.73, -0.08, -0.55, 0, 0));
  for (const sx of [-1, 1]) {
    // the alternator cover (left) and clutch cover (right): cast domes with a machined edge
    const dome = latheX([[0.118, 0], [0.115, 0.008], [0.1, 0.02], [0.06, 0.028], [0.001, 0.03]], 48);
    if (sx < 0) dome.scale(-1, 1, 1);
    dome.translate(sx * 0.17, sx > 0 ? 0.44 : 0.4, sx > 0 ? -0.46 : -0.38);
    add(group, cast, dome);
    add(group, alu, at(new THREE.TorusGeometry(0.112, 0.006, 8, 48), sx * 0.172, sx > 0 ? 0.44 : 0.4, sx > 0 ? -0.46 : -0.38, 0, Math.PI / 2, 0));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; add(group, steel, at(cyl(0.005, 0.006, 6), sx * 0.19, (sx > 0 ? 0.44 : 0.4) + Math.sin(a) * 0.1, (sx > 0 ? -0.46 : -0.38) + Math.cos(a) * 0.1, 0, 0, Math.PI / 2)); }
  }
  add(group, cast, at(rbox(0.22, 0.08, 0.3, 0.03), 0, 0.17, -0.4));
  // radiator behind the front wheel
  add(group, radM, at(rbox(0.42, 0.36, 0.05, 0.01), 0, 0.42, 0.02, -0.25, 0, 0));
  add(group, plastic, at(rbox(0.46, 0.4, 0.02, 0.01), 0, 0.42, -0.01, -0.25, 0, 0));
  // headers: four pipes out of the head, down in front of the engine and under it to the collector
  for (let i = 0; i < 4; i++) {
    const x = -0.12 + i * 0.08;
    const pts: [number, number, number][] = [[x, 0.6, 0.0], [x * 1.05, 0.5, 0.06], [x * 0.9, 0.3, 0.06], [x * 0.55, 0.15, -0.06], [x * 0.25, 0.12, -0.3], [-0.02 + x * 0.1, 0.13, -0.5]];
    add(group, heat, tube(pts, 0.019, 48, 12));
  }
  add(group, ti, at(rbox(0.24, 0.1, 0.34, 0.04), -0.02, 0.15, -0.66));
  // link pipe and the can
  const canFront = new THREE.Vector3(-0.17, 0.28, -0.86);
  const canBack = style.can === 'short' ? new THREE.Vector3(-0.19, 0.46, -1.08) : new THREE.Vector3(-0.2, 0.55, -1.18);
  add(group, ti, tube([[-0.06, 0.15, -0.8], [-0.12, 0.18, -0.84], [canFront.x, canFront.y, canFront.z]], 0.034, 24, 12));
  {
    const dir = canBack.clone().sub(canFront); const len = dir.length(); dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, along: number) => { g.applyQuaternion(q); const p = canFront.clone().addScaledVector(dir, along); g.translate(p.x, p.y, p.z); add(group, m, g); };
    const r = style.can === 'twin' ? 0.07 : 0.062;
    const body = new THREE.CylinderGeometry(r, r * 0.92, len * 0.86, 6, 1); body.rotateY(Math.PI / 6);
    mk(body, ti, len * 0.43);
    mk(new THREE.CylinderGeometry(r * 0.82, r, len * 0.12, 6, 1).rotateY(Math.PI / 6), carbonM, len * 0.92);
    mk(cyl(0.024, 0.03, 20), anod, len * 1.0);
    mk(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.012, 6, 1).rotateY(Math.PI / 6), anod, len * 0.02);
    // a carbon heat shield on the can's outer face
    const hs = rbox(0.008, len * 0.5, 0.08, 0.004); mk(hs.translate(-r * 0.95, 0, 0), carbonM, len * 0.42);
  }

  // ================================================================ bodywork
  // the side panels: painted mid fairing with three gills, the black lower below it
  const sideBulge = (z: number, y: number) => {
    const w = 0.205 + 0.06 * Math.exp(-Math.pow((z + 0.05) / 0.35, 2));
    return w * (1 - 0.35 * Math.pow((y - 0.6) / 0.32, 2)) - 0.03 * Math.max(0, z - 0.15) * 4;
  };
  const lowerBulge = (z: number, y: number) => (0.19 + 0.03 * Math.exp(-Math.pow((z + 0.25) / 0.3, 2))) * (1 - 0.6 * Math.pow(Math.max(0, 0.32 - y) / 0.3, 2));
  const sideOutline: [number, number][] = [[-0.52, 0.6], [-0.3, 0.7], [0.0, 0.8], [0.12, 0.86], [0.2, 0.82], [0.17, 0.66], [0.05, 0.52], [-0.18, 0.46], [-0.42, 0.48], [-0.54, 0.54]];
  const gills: [number, number][][] = [0, 1, 2].map((k) => {
    const z = -0.22 + k * 0.09, y = 0.63 - k * 0.012;
    return [[z - 0.03, y - 0.06], [z + 0.012, y - 0.06], [z + 0.07, y + 0.07], [z + 0.03, y + 0.07]] as [number, number][];
  });
  const lowerOutline: [number, number][] = [[-0.42, 0.48], [-0.18, 0.46], [0.05, 0.52], [0.13, 0.42], [0.08, 0.2], [-0.08, 0.12], [-0.68, 0.12], [-0.7, 0.22], [-0.56, 0.36]];
  for (const sx of [-1, 1]) {
    const sp = panel(sideOutline, gills, sx, sideBulge);
    const lv = sideLivery(style.color, style.accent, sx > 0);
    const m = new THREE.MeshPhysicalMaterial({ map: lv, alphaMap: sp.mask, alphaTest: 0.5, alphaToCoverage: true, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, normalMap: flake, normalScale: new THREE.Vector2(0.06, 0.06), side: THREE.DoubleSide });
    m.userData.mirror = sx > 0;
    paints.push(m);
    own(group, m, sp.geo);
    // dark ducting seen through the gills
    add(group, plastic, panel(sideOutline, [], sx, (z, y) => sideBulge(z, y) - 0.035).geo);
    const lp = panel(lowerOutline, [], sx, lowerBulge);
    own(group, new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.6, metalness: 0.1, normalMap: grain, normalScale: new THREE.Vector2(0.3, 0.3), alphaMap: lp.mask, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }), lp.geo);
  }
  // belly pan floor
  add(group, plastic, at(rbox(0.36, 0.012, 0.6, 0.006), 0, 0.12, -0.38));
  // the nose: from under the cockpit's rim to the point, open on top under the screen; LED eyes, a ram-air mouth
  {
    const secs = [
      { c: [0, 0.75, 0.04] as [number, number, number], w: 0.31, h: 0.22, n: 1.9, taper: 0.45 },
      { c: [0, 0.755, 0.14] as [number, number, number], w: 0.28, h: 0.19, n: 1.8, taper: 0.5 },
      { c: [0, 0.755, 0.23] as [number, number, number], w: 0.225, h: 0.16, n: 1.7, taper: 0.55 },
      { c: [0, 0.75, 0.3] as [number, number, number], w: 0.155, h: 0.12, n: 1.6, taper: 0.55 },
      { c: [0, 0.73, 0.35] as [number, number, number], w: 0.08, h: 0.075, n: 1.6, taper: 0.5 },
      { c: [0, 0.705, 0.385] as [number, number, number], w: 0.022, h: 0.025, n: 1.6, taper: 0.4 },
    ];
    const g = openLoft(secs, 0.62, 72);
    faceOut(g, new THREE.Vector3(0, 0.74, 0.15));
    const m = paint.clone(); m.side = THREE.DoubleSide; paints.push(m);
    own(group, m, g);
    for (const sx of [-1, 1]) {
      // LED headlight: a slim dark lens set into the nose's flank, slanting up and back, a light bar along its top
      const at3 = (z: number, y: number) => {
        // the nose surface at (z, y): interpolate the section half-width there
        let i = 0; while (i < secs.length - 2 && secs[i + 1].c[2] < z) i++;
        const A = secs[i], B = secs[i + 1], u = THREE.MathUtils.clamp((z - A.c[2]) / (B.c[2] - A.c[2]), 0, 1);
        const w = A.w + (B.w - A.w) * u, c = A.c[1] + (B.c[1] - A.c[1]) * u, h = A.h + (B.h - A.h) * u, n = A.n + (B.n - A.n) * u;
        const tp = (A.taper ?? 0) + ((B.taper ?? 0) - (A.taper ?? 0)) * u;
        const yy = THREE.MathUtils.clamp((y - c) / h, -0.99, 0.99);
        return w * (1 - tp * (1 - yy) * 0.5) * Math.pow(1 - Math.pow(Math.abs(yy), n), 1 / n);
      };
      const slit: [number, number][] = [[0.34, 0.75], [0.31, 0.772], [0.27, 0.796], [0.225, 0.818], [0.18, 0.836]];
      const lensPts: number[] = [], lensIdx: number[] = [];
      slit.forEach(([z, y], i) => {
        const x = at3(z, y) + 0.002;
        const hh = 0.024 - i * 0.003;
        lensPts.push(sx * x, y + hh, z, sx * (at3(z, y - hh) + 0.002), y - hh, z);
        if (i) { const a = (i - 1) * 2; if (sx > 0) lensIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else lensIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      });
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lensPts, 3)); lg.setIndex(lensIdx); lg.computeVertexNormals();
      lg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(lensPts.length / 3 * 2), 2));
      add(group, lens, lg);
      const barPts = slit.map(([z, y], i) => [sx * (at3(z, y + 0.01) + 0.004), y + 0.013 - i * 0.0015, z] as [number, number, number]);
      add(group, ledHead, tube(barPts, 0.0035, 16, 6));
      const proj = new THREE.SphereGeometry(0.014, 16, 10); proj.scale(1, 0.8, 0.4); proj.translate(sx * (at3(0.29, 0.772) + 0.003), 0.772, 0.29);
      add(group, ledHead, proj);
      // winglets: a carbon pair standing off the nose's flanks
      if (style.winglets) for (const k of [0, 1]) {
        const wg = rbox(0.11, 0.008, 0.08 - k * 0.015, 0.004); wg.rotateZ(sx * -0.12); wg.rotateX(-0.12);
        wg.translate(sx * (0.31 + 0.045), 0.74 - k * 0.04, 0.12 - k * 0.01);
        add(group, carbonM, wg);
        add(group, carbonM, at(rbox(0.006, 0.07, 0.08, 0.003), sx * 0.41, 0.72, 0.115));
      }
      // fork-side air: black ducts in the chin
      add(group, plastic, at(rbox(0.08, 0.04, 0.12, 0.015), sx * 0.12, 0.6, 0.22));
    }
    // ram-air mouth with its mesh
    const mouth = new THREE.CircleGeometry(0.045, 32); mouth.scale(1.5, 0.75, 1); mouth.translate(0, 0.705, 0.393);
    add(group, new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 }), mouth);
    // the chin under the nose (black)
    const chin = openLoft([
      { c: [0, 0.58, 0.08], w: 0.27, h: 0.08, n: 2.5 },
      { c: [0, 0.6, 0.22], w: 0.22, h: 0.07, n: 2.5 },
      { c: [0, 0.64, 0.33], w: 0.12, h: 0.05, n: 2.2 },
    ], 1.2, 32);
    faceOut(chin, new THREE.Vector3(0, 0.66, 0.18));
    add(group, plastic, chin);
  }
  // tank sides: carbon covers between the tank and the spars, where the knees go
  for (const sx of [-1, 1]) {
    const tp = panel([[-0.66, 0.76], [-0.42, 0.79], [-0.12, 0.8], [0.0, 0.79], [0.0, 0.7], [-0.25, 0.66], [-0.55, 0.68], [-0.66, 0.7]], [], sx, (z, y) => 0.215 + 0.015 * Math.sin((y - 0.66) * 20) - 0.05 * Math.max(0, -z - 0.45));
    own(group, new THREE.MeshPhysicalMaterial({ map: carbon(), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05, alphaMap: tp.mask, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }), tp.geo);
  }
  // seat: the rider's pad, sloping into the tank
  add(group, seatM, faceOut(loft([
    { c: [0, 0.815, -0.62], w: 0.11, h: 0.035, n: 3 },
    { c: [0, 0.82, -0.72], w: 0.14, h: 0.04, n: 3.2 },
    { c: [0, 0.825, -0.86], w: 0.135, h: 0.04, n: 3.4 },
    { c: [0, 0.835, -1.0], w: 0.12, h: 0.035, n: 3.2 },
    { c: [0, 0.85, -1.05], w: 0.1, h: 0.03, n: 3 },
  ], 32), new THREE.Vector3(0, 0.81, -0.85)));
  // tail: the seat unit rising to a sharp tail, painted, with a black underside
  {
    const secs: { c: [number, number, number]; w: number; h: number; n: number }[] = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10, z = -0.98 - 0.4 * u;
      secs.push({ c: [0, 0.85 + 0.1 * Math.pow(u, 0.7) - 0.02 * u * u, z], w: 0.14 * (1 - 0.6 * u * u) + 0.02, h: 0.075 * (1 - 0.55 * u), n: 2.8 });
    }
    const g = faceOut(loft(secs, 40), new THREE.Vector3(0, 0.88, -1.15));
    const m = paint.clone(); paints.push(m);
    own(group, m, g);
    add(group, plastic, faceOut(loft([
      { c: [0, 0.73, -0.9], w: 0.13, h: 0.06, n: 2.5 },
      { c: [0, 0.78, -1.15], w: 0.1, h: 0.05, n: 2.5 },
      { c: [0, 0.83, -1.32], w: 0.05, h: 0.03, n: 2.5 },
    ], 24), new THREE.Vector3(0, 0.78, -1.1)));
    // the LED tail light across the tail's end, two thin bars
    for (const sx of [-1, 1]) add(group, ledTail, at(rbox(0.05, 0.012, 0.01, 0.004), sx * 0.035, 0.905, -1.365, 0, sx * 0.35, 0));
    // plate hanger, plate, indicators
    add(group, plastic, tube([[0, 0.78, -1.25], [0, 0.72, -1.36], [0, 0.64, -1.42]], 0.02, 16, 8).scale(3, 1, 1));
    add(group, new THREE.MeshStandardMaterial({ color: 0xe6e6e0, roughness: 0.6, metalness: 0.4 }), at(rbox(0.2, 0.1, 0.004, 0.008), 0, 0.6, -1.44, -0.25, 0, 0));
    for (const sx of [-1, 1]) { add(group, plastic, at(cyl(0.005, 0.07, 8), sx * 0.08, 0.7, -1.4, 0, 0, Math.PI / 2)); add(group, amber, at(rbox(0.03, 0.014, 0.012, 0.004), sx * 0.12, 0.7, -1.4)); }
  }
  // rearsets: peg, heel plate, levers (gear on the left, brake on the right)
  for (const sx of [-1, 1]) {
    add(group, alu, at(rbox(0.012, 0.14, 0.11, 0.01), sx * 0.17, 0.42, -0.8, 0.3, 0, 0));
    add(group, alu, at(cyl(0.012, 0.07, 16), sx * 0.21, 0.37, -0.86, 0, 0, Math.PI / 2));
    add(group, rubber, at(cyl(0.0125, 0.04, 16), sx * 0.235, 0.37, -0.86, 0, 0, Math.PI / 2));
    add(group, anod, tube([[sx * 0.2, 0.38, -0.82], [sx * 0.205, 0.36, -0.72], [sx * 0.21, 0.35, -0.66]], 0.006, 12, 8));
  }
  // the rider's foot controls' rods and the side stand (folded)
  add(group, anod, tube([[0.15, 0.27, -0.62], [0.17, 0.24, -0.45], [0.16, 0.22, -0.35]], 0.01, 12, 8));

  // ---- merge per (group, material)
  for (const [into, mp] of parts) for (const [m, gs] of mp) {
    const merged = mergeGeometries(gs, false);
    if (!merged) { console.warn('merge failed', m); continue; }
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, m);
    mesh.frustumCulled = false;
    into.add(mesh);
  }
  group.add(swingarm);
  swingarm.rotation.x = saRest;
  return { group, steer, slider, frontWheel, swingarm, rearWheel, chainTex: ct, tail: ledTail, head: ledHead, paints, style, fork: 0, saAngle: saRest, spinF: 0, spinR: 0 };
}

/** repaint the bodywork for a style */
export function restyle(b: Superbike, st: BikeStyle) {
  b.style = st;
  for (const m of b.paints) {
    if (m.map && m.alphaMap) { m.map.dispose(); m.map = sideLivery(st.color, st.accent, !!m.userData.mirror); m.needsUpdate = true; }
    else m.color.set(st.color);
  }
}

/** a full-face helmet for the rider's head bone: shell with a chin bar, a smoked visor, a spoiler */
export function buildHelmet(color: string) {
  const g = new THREE.Group();
  const shellG = new THREE.SphereGeometry(0.135, 48, 32);
  const p = shellG.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // longer front to back, the chin bar pushed forward and down, the neck opening cut flat
    z *= 1.12; y *= 1.05;
    if (z > 0 && y < 0) { z += 0.035 * Math.min(1, -y / 0.08); y -= 0.02 * Math.min(1, z / 0.1); }
    if (y < -0.11) y = -0.11 + (y + 0.11) * 0.2;
    p.setXYZ(i, x, y, z);
  }
  shellG.computeVertexNormals();
  const livery = canvasTex(512, 256, (c) => {
    c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, 512, 256);
    c.fillStyle = color; c.fillRect(0, 60, 512, 40); c.fillRect(230, 0, 52, 256);
    c.fillStyle = '#0d0e10'; c.fillRect(0, 100, 512, 8);
  }, true);
  g.add(new THREE.Mesh(shellG, new THREE.MeshPhysicalMaterial({ map: livery, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 })));
  const visor = new THREE.SphereGeometry(0.142, 40, 16, -Math.PI * 0.32, Math.PI * 0.64, Math.PI * 0.4, Math.PI * 0.2);
  visor.rotateY(Math.PI / 2 - Math.PI / 2);
  visor.scale(1, 1.05, 1.14);
  g.add(new THREE.Mesh(visor, new THREE.MeshPhysicalMaterial({ color: 0x0a0c10, metalness: 0.6, roughness: 0.05, clearcoat: 1, iridescence: 0.6, iridescenceIOR: 1.6, side: THREE.DoubleSide })));
  const spoiler = rbox(0.12, 0.02, 0.06, 0.008); spoiler.rotateX(0.5); spoiler.translate(0, 0.07, -0.15);
  g.add(new THREE.Mesh(spoiler, new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 })));
  return g;
}

// ------------------------------------------------------------------ per frame: tyres on the road

const _n = new THREE.Vector3(), _p = new THREE.Vector3(), _a = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
/**
 * cockpit: the cockpit group (the frame); groundP / groundN: a point on the road and its normal (world);
 * steerQ: the bars' rotation as a matrix from bars space to cockpit space.
 */
export function settle(b: Superbike, cockpit: THREE.Object3D, bars: THREE.Object3D, groundP: THREE.Vector3, groundN: THREE.Vector3, v: number, dt: number, brake: number, lights: number) {
  cockpit.updateMatrixWorld(true);
  _m.copy(cockpit.matrixWorld).invert();
  // the road in the frame's coordinates
  _n.copy(groundN).transformDirection(_m);
  _p.copy(groundP).applyMatrix4(_m);
  const h = _n.dot(_p);
  const cosL = Math.max(0.2, _n.y);
  // front: the axle slides up the fork axis (both expressed in the frame via the steered bars)
  bars.updateMatrixWorld(true);
  const barsToCk = new THREE.Matrix4().multiplyMatrices(_m, bars.matrixWorld);
  _a.copy(b.slider.parent!.position); // steer group origin
  const steerParent = b.slider.parent!;
  const toCk = new THREE.Matrix4().multiplyMatrices(_m, steerParent.matrixWorld);
  const A0 = FORK_TOP.clone().addScaledVector(FORK_UP, -FORK_LEN).applyMatrix4(toCk);
  _u.copy(FORK_UP).transformDirection(toCk);
  void barsToCk;
  const effF = (FRONT_R - FRONT_RC) * cosL + FRONT_RC;
  const nu = _n.dot(_u);
  let c = Math.abs(nu) > 1e-3 ? (effF + h - _n.dot(A0)) / nu : 0;
  c = THREE.MathUtils.clamp(c, -0.005, 0.12);
  b.fork += (c - b.fork) * Math.min(1, dt * 30);
  b.slider.position.copy(FORK_TOP).addScaledVector(FORK_UP, -FORK_LEN + b.fork);
  // rear: the swingarm turns until the tyre touches
  const effR = (REAR_R - REAR_RC) * cosL + REAR_RC;
  const P = SA_PIVOT;
  const A = SA_LEN * _n.y, B = -SA_LEN * _n.z, C = effR + h - _n.dot(P);
  const R0 = Math.hypot(A, B);
  if (R0 > 1e-4) {
    const s = THREE.MathUtils.clamp(C / R0, -1, 1);
    let th = Math.asin(s) - Math.atan2(B, A);
    if (!isFinite(th)) th = b.saAngle;
    th = THREE.MathUtils.clamp(th, -0.48, -0.12);
    b.saAngle += (th - b.saAngle) * Math.min(1, dt * 30);
  }
  b.swingarm.rotation.x = b.saAngle;
  // wheels roll, the chain runs
  b.spinF += (v / FRONT_R) * dt; b.spinR += (v / REAR_R) * dt;
  b.frontWheel.rotation.x = b.spinF;
  b.rearWheel.rotation.x = b.spinR;
  b.chainTex.offset.x = -(b.spinR * 0.108) / (2 * Math.PI * 0.108) * 40 * 0.25;
  b.tail.emissiveIntensity = 0.8 + 0.7 * lights + brake * 6;
  b.head.emissiveIntensity = 0.4 + lights * 5;
  void _q;
}
