import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The bike from the saddle, built here part by part to the dimensions of a 1000 cc sport bike (frame:
 * +z forward, y up, origin on the ground under the top of the steering head; the grips' centres at
 * (±0.37, 0.817, −0.095)): a sculpted tank with its livery, a CNC top clamp, anodised fork caps with
 * their adjusters, clip-ons, forged levers, switchgear, reservoirs, braided brake lines, throttle cables
 * and the loom, the TFT in its housing, the inner fairing in grained plastic, the screen, the mirrors,
 * the alloy frame spars and a steering damper. Parts that steer go in `bars`.
 */

export interface Cockpit { group: THREE.Group; bars: THREE.Group; paint: THREE.MeshPhysicalMaterial; stripe: THREE.MeshPhysicalMaterial }

// ------------------------------------------------------------------ textures (generated once)

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true, repeat = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}
export const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
/** fine noise as a normal map (grained plastic, rubber, flake) */
export function noiseNormal(size: number, scale: number, strength: number) {
  return canvasTex(size, size, (g) => {
    const img = g.createImageData(size, size);
    const hgt = new Float32Array(size * size);
    for (let i = 0; i < hgt.length; i++) hgt[i] = rnd();
    // blur a little for grain rather than pixel noise
    for (let pass = 0; pass < scale; pass++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x;
      hgt[i] = (hgt[i] * 2 + hgt[y * size + ((x + 1) % size)] + hgt[((y + 1) % size) * size + x]) / 4;
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const dx = (hgt[y * size + ((x + 1) % size)] - hgt[y * size + ((x - 1 + size) % size)]) * strength;
      const dy = (hgt[((y + 1) % size) * size + x] - hgt[((y - 1 + size) % size) * size + x]) * strength;
      const n = new THREE.Vector3(-dx, -dy, 1).normalize();
      img.data[i * 4] = (n.x * 0.5 + 0.5) * 255; img.data[i * 4 + 1] = (n.y * 0.5 + 0.5) * 255; img.data[i * 4 + 2] = (n.z * 0.5 + 0.5) * 255; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}
/** brushed metal: roughness streaks along u */
export function brushed() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) { const y = rnd() * 256; const v = 70 + rnd() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 256, 0.6 + rnd()); }
  }, false);
}
/** 2x2 twill carbon weave */
export function carbon() {
  return canvasTex(256, 256, (g) => {
    const n = 16, s = 256 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dir = ((x + y) >> 1) % 2;
      const grd = dir ? g.createLinearGradient(x * s, 0, x * s + s, 0) : g.createLinearGradient(0, y * s, 0, y * s + s);
      grd.addColorStop(0, '#0b0b0c'); grd.addColorStop(0.5, '#2b2c2f'); grd.addColorStop(1, '#0b0b0c');
      g.fillStyle = grd; g.fillRect(x * s, y * s, s, s);
    }
  }, true, 6);
}
/** braided stainless hose */
export function braid() {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#3c3d3f'; g.fillRect(0, 0, 64, 64);
    for (let i = -64; i < 128; i += 6) {
      g.strokeStyle = '#b8bbbe'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke();
      g.strokeStyle = '#8d9094'; g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke();
    }
  }, true);
}
/** the tank's livery: a pinstripe and a wide stripe off-centre, a number board feel without branding */
export function livery(color: string) {
  return canvasTex(1024, 1024, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 1024, 1024);
    // u runs across the tank (0 left .. 1 right), v from front to back
    g.fillStyle = '#f2f3f4'; g.fillRect(300, 0, 150, 1024);
    g.fillStyle = '#0d0e10'; g.fillRect(450, 0, 22, 1024);
    g.fillStyle = '#d8b04a'; g.fillRect(286, 0, 8, 1024);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = '700 86px "Barlow Condensed", "Arial Narrow", sans-serif';
    // the airbox cover: satin black over the front of the tank, its edge swept back to the knees, a gold coach line round it
    const cover = () => { g.beginPath(); g.moveTo(0, 1024); g.lineTo(0, 700); g.bezierCurveTo(180, 760, 330, 840, 512, 850); g.bezierCurveTo(694, 840, 844, 760, 1024, 700); g.lineTo(1024, 1024); g.closePath(); };
    cover(); g.fillStyle = '#101113'; g.fill();
    g.save(); cover(); g.clip();
    g.globalAlpha = 0.5; for (let y = 690; y < 1024; y += 6) for (let x = (y / 6) % 2 ? 0 : 6; x < 1024; x += 12) { g.fillStyle = (x / 12 + y / 6) % 2 < 1 ? '#191b1e' : '#0a0b0c'; g.fillRect(x, y, 6, 6); }
    g.restore();
    g.strokeStyle = '#d8b04a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 700); g.bezierCurveTo(180, 760, 330, 840, 512, 850); g.bezierCurveTo(694, 840, 844, 760, 1024, 700); g.stroke();
    // knee recesses: the paint scuffed dull where leathers rub
    for (const x of [70, 954]) { const rg = g.createRadialGradient(x, 330, 10, x, 330, 170); rg.addColorStop(0, 'rgba(255,255,255,0.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(x - 180, 150, 360, 360); }
    // the caution label every tank carries, beside the filler
    g.save(); g.translate(690, 660);
    g.fillStyle = '#e9e7df'; g.fillRect(0, 0, 74, 40);
    g.fillStyle = '#c8a200'; g.fillRect(0, 0, 74, 9);
    g.fillStyle = '#2a2c30'; for (let i = 0; i < 5; i++) g.fillRect(4, 14 + i * 5, 44 + ((i * 17) % 24), 2);
    g.restore();
  }, true);
}

// ------------------------------------------------------------------ geometry helpers

/** skin through super-ellipse sections; each: centre, half-width, half-height, exponent; optional y-cut keeps only the top */
export function loft(sec: { c: [number, number, number]; w: number; h: number; n: number }[], around = 48, opts: { top?: boolean; caps?: boolean } = {}) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const a0 = opts.top ? 0 : 0, a1 = opts.top ? Math.PI : Math.PI * 2;
  for (let i = 0; i < sec.length; i++) {
    const S = sec[i];
    for (let j = 0; j <= around; j++) {
      const a = a0 + ((a1 - a0) * j) / around;
      const ca = Math.cos(a), sa = Math.sin(a);
      const x = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / S.n) * S.w;
      const y = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / S.n) * S.h;
      pos.push(S.c[0] + x, S.c[1] + y, S.c[2]);
      uv.push(1 - j / around, i / (sec.length - 1));
    }
  }
  const R = around + 1;
  for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < around; j++) {
    const a = i * R + j, b = a + 1, c = a + R, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** fix winding so faces point away from `inside` */
export function faceOut(g: THREE.BufferGeometry, inside: THREE.Vector3) {
  const p = g.getAttribute('position'), I = g.index!.array as Uint32Array | Uint16Array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  let neg = 0, tot = 0;
  for (let t = 0; t < I.length; t += 3) {
    a.fromBufferAttribute(p, I[t]); b.fromBufferAttribute(p, I[t + 1]); c.fromBufferAttribute(p, I[t + 2]);
    n.subVectors(b, a).cross(m.subVectors(c, a));
    m.copy(a).add(b).add(c).multiplyScalar(1 / 3).sub(inside);
    if (n.dot(m) < 0) neg++;
    tot++;
  }
  if (neg > tot / 2) { for (let t = 0; t < I.length; t += 3) { const k = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = k; } g.computeVertexNormals(); }
  return g;
}
/** how finely the round parts are cut: 1, or less in Chromebook mode (set before anything is built) */
export const detail = { k: 1 };
const fine = (seg: number, least: number) => (seg >= 16 ? Math.max(least, Math.round(seg * detail.k)) : seg);
// A round part no wider than a finger needs few sides: cut finer, its triangles are smaller than a pixel,
// and with multisampling every such pixel is shaded once for each triangle that touches it.
const sides = (r: number, seg: number) => (seg < 16 ? seg : Math.min(seg, r < 0.006 ? 8 : r < 0.015 ? 12 : r < 0.03 ? 18 : seg));
export const tube = (pts: [number, number, number][], r: number, seg = 48, rad = 10) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), fine(seg, 12), r, Math.min(detail.k < 1 ? Math.max(6, Math.round(rad * 0.7)) : rad, r < 0.004 ? 6 : r < 0.01 ? 8 : rad), false);
export const cyl = (r: number, h: number, seg = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, h, sides(Math.max(r, r2), fine(seg, 12)));
export const rbox = (w: number, h: number, d: number, r: number) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * Math.min(r, d / 2) * 0.6), bevelEnabled: true, bevelThickness: Math.min(r, d / 2) * 0.6, bevelSize: r * 0.5, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * Math.min(r, d / 2) * 0.6) / 2);
  return g;
};
export const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')).setPosition(x, y, z);
  return g.applyMatrix4(m);
};
export const clean = (g: THREE.BufferGeometry) => {
  const out = g.index ? g : g;
  for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(k)) out.deleteAttribute(k);
  if (!out.getAttribute('uv')) out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
  return out.index ? out : out.setIndex(Array.from({ length: out.getAttribute('position').count }, (_, i) => i));
};

// ------------------------------------------------------------------ the build

export function repaint(c: Cockpit, color: string) {
  c.paint.map?.dispose();
  c.paint.map = livery(color);
  c.paint.needsUpdate = true;
  c.stripe.color.set(color);
}

export function buildCockpit(color: string): Cockpit {
  const group = new THREE.Group(), bars = new THREE.Group();
  const grain = noiseNormal(256, 3, 3.5), flake = noiseNormal(256, 1, 1.2), brush = brushed();
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: livery(color), metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, normalMap: flake, normalScale: new THREE.Vector2(0.06, 0.06) });
  const stripe = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(color), metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, normalMap: flake, normalScale: new THREE.Vector2(0.06, 0.06) });
  const plastic = new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.78, normalMap: grain, normalScale: new THREE.Vector2(0.5, 0.5) });
  const gloss = new THREE.MeshPhysicalMaterial({ color: 0x0c0d0e, roughness: 0.25, clearcoat: 0.6 });
  const alu = new THREE.MeshStandardMaterial({ color: 0xc7c9cb, metalness: 1, roughness: 0.32, roughnessMap: brush });
  const anod = new THREE.MeshStandardMaterial({ color: 0x1d1e20, metalness: 0.9, roughness: 0.38, roughnessMap: brush });
  const frameBlack = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.42, metalness: 0.55, roughnessMap: brush });
  const gold = new THREE.MeshStandardMaterial({ color: 0xa9873c, metalness: 1, roughness: 0.36, roughnessMap: brush });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd9dbdd, metalness: 1, roughness: 0.14 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.92, normalMap: grain, normalScale: new THREE.Vector2(1.4, 1.4) });
  const carbonM = new THREE.MeshPhysicalMaterial({ map: carbon(), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  const braidM = new THREE.MeshStandardMaterial({ map: braid(), metalness: 0.7, roughness: 0.45 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb3141b, roughness: 0.4 });
  const fluid = new THREE.MeshPhysicalMaterial({ color: 0x6f5f2c, roughness: 0.15, transparent: true, opacity: 0.7, depthWrite: false });
  const screenM = new THREE.MeshPhysicalMaterial({ color: 0x1b2128, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, envMapIntensity: 1.4 });
  const mirrorM = new THREE.MeshStandardMaterial({ color: 0x8d969d, metalness: 1, roughness: 0.04 });
  const lensAmber = new THREE.MeshStandardMaterial({ color: 0x442200, emissive: 0xff8a1a, emissiveIntensity: 0.15, roughness: 0.2 });
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const barParts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (m: THREE.Material, g: THREE.BufferGeometry, steer = false) => { const map = steer ? barParts : parts; if (!map.has(m)) map.set(m, []); map.get(m)!.push(clean(g)); };

  // ---- the tank: wide over the knees, a crease down the spine, sloping into the seat
  const tankSec: { c: [number, number, number]; w: number; h: number; n: number }[] = [];
  const tankProf: [number, number, number][] = [ // z, top y, half-width
    [0.02, 0.86, 0.1], [-0.04, 0.905, 0.16], [-0.12, 0.935, 0.205], [-0.22, 0.945, 0.225], [-0.32, 0.94, 0.22], [-0.42, 0.925, 0.205], [-0.52, 0.9, 0.18], [-0.6, 0.87, 0.15], [-0.66, 0.845, 0.125],
  ];
  for (const [z, y, w] of tankProf) tankSec.push({ c: [0, y - 0.16, z], w, h: 0.16, n: 3.2 });
  const tank = faceOut(loft(tankSec, 64, { top: true }), new THREE.Vector3(0, 0.7, -0.3));
  // the centre crease
  { const p = tank.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + 0.006 * Math.max(0, 1 - Math.abs(x) / 0.05)); } tank.computeVertexNormals(); }
  add(paint, tank);
  // tank pad (grippy rubber) on the rear slope, and the filler cap: aluminium with a bolt ring and a key
  add(rubber, at(rbox(0.17, 0.12, 0.008, 0.03), 0, 0.905, -0.52, -Math.PI / 2 + 0.28));
  // the filler: a black anodised ring bolted to the tank, a brushed flap with its keyhole cover
  const capM = new THREE.MeshStandardMaterial({ color: 0x55585c, metalness: 1, roughness: 0.42, roughnessMap: brush });
  add(anod, at(cyl(0.043, 0.008, 48), 0, 0.946, -0.27));
  add(capM, at(cyl(0.031, 0.007, 40), 0, 0.9525, -0.27));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.26; add(steel, at(cyl(0.003, 0.004, 8), Math.cos(a) * 0.0375, 0.951, -0.27 + Math.sin(a) * 0.0375)); }
  add(anod, at(rbox(0.014, 0.022, 0.005, 0.004), 0, 0.957, -0.262, Math.PI / 2, 0, 0));
  // ---- frame spars beside the tank: brushed alloy, a weld bead where they meet the headstock
  for (const sx of [-1, 1]) {
    const spar = tube([[sx * 0.1, 0.8, 0.06], [sx * 0.19, 0.79, -0.1], [sx * 0.235, 0.76, -0.35], [sx * 0.24, 0.7, -0.62]], 0.03, 48, 4);
    spar.scale(1, 1.9, 1); spar.translate(0, -0.79 * 0.9, 0);
    add(frameBlack, spar);
  }
  add(frameBlack, at(cyl(0.06, 0.16, 32), 0, 0.78, 0.04, 0.42, 0, 0));

  // ---- steering damper across the frame, ahead of the tank
  add(anod, at(cyl(0.015, 0.2, 24), 0.0, 0.845, 0.075, 0, 0, Math.PI / 2));
  add(gold, at(cyl(0.017, 0.022, 24), 0.085, 0.845, 0.075, 0, 0, Math.PI / 2));
  add(anod, at(cyl(0.02, 0.06, 24), -0.06, 0.845, 0.075, 0, 0, Math.PI / 2));
  add(steel, at(cyl(0.006, 0.12, 12), 0.12, 0.845, 0.075, 0, 0, Math.PI / 2));

  // ---- top triple clamp (CNC: pockets cut through), stem nut, fork caps with preload + rebound adjusters
  {
    const s = new THREE.Shape();
    s.moveTo(-0.21, -0.025); s.bezierCurveTo(-0.22, 0.05, -0.12, 0.1, 0, 0.1); s.bezierCurveTo(0.12, 0.1, 0.22, 0.05, 0.21, -0.025);
    s.bezierCurveTo(0.2, -0.085, 0.1, -0.085, 0, -0.06); s.bezierCurveTo(-0.1, -0.085, -0.2, -0.085, -0.21, -0.025);
    for (const hx of [-0.11, 0.11]) { const h = new THREE.Path(); h.absarc(hx, 0, 0.029, 0, Math.PI * 2, true); s.holes.push(h); }
    const h0 = new THREE.Path(); h0.absarc(0, 0.0, 0.016, 0, Math.PI * 2, true); s.holes.push(h0);
    for (const hx of [-0.055, 0.055]) { const p = new THREE.Path(); p.absellipse(hx, 0.045, 0.024, 0.018, 0, Math.PI * 2, true, 0); s.holes.push(p); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 24 });
    g.rotateX(Math.PI / 2); g.translate(0, 0.872, 0);
    add(anod, g, true);
    add(steel, at(cyl(0.024, 0.018, 6), 0, 0.884, 0), true);
    add(steel, at(cyl(0.014, 0.02, 24), 0, 0.888, 0), true);
    for (const sx of [-1, 1]) {
      add(gold, at(cyl(0.028, 0.03, 40), sx * 0.11, 0.887, 0), true);   // the fork cap
      add(gold, at(cyl(0.02, 0.008, 6), sx * 0.11, 0.905, 0), true);    // preload hex
      add(steel, at(cyl(0.007, 0.018, 16), sx * 0.11, 0.913, 0), true); // rebound adjuster
      add(red, at(cyl(0.0035, 0.003, 12), sx * 0.11, 0.922, 0), true);
      add(anod, at(cyl(0.03, 0.022, 40), sx * 0.11, 0.84, 0.012, -0.42, 0, 0), true); // pinch-bolt clamp
      add(steel, at(cyl(0.005, 0.03, 10), sx * 0.142, 0.842, 0.012, 0, 0, Math.PI / 2), true);
    }
  }

  // ---- clip-ons, grips, bar ends, switchgear, levers, reservoirs
  for (const sx of [-1, 1]) {
    const gx = sx * 0.37, gy = 0.817, gz = -0.095;
    add(anod, at(cyl(0.034, 0.048, 32), sx * 0.11, 0.835, 0), true);   // the clamp round the fork
    add(steel, at(cyl(0.005, 0.04, 10), sx * 0.11, 0.835, -0.036, Math.PI / 2, 0, 0), true);
    add(anod, tube([[sx * 0.14, 0.834, -0.004], [sx * 0.22, 0.828, -0.04], [sx * 0.29, 0.822, -0.07]], 0.011, 16, 12), true);
    // the grip: tapered rubber with a waffle
    const grip = cyl(0.0165, 0.12, 24, 0.0175); grip.rotateZ(Math.PI / 2);
    const dir = new THREE.Vector3(sx * 0.13, -0.011, -0.049).normalize();
    grip.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(sx, 0, 0), dir));
    grip.translate(gx, gy, gz);
    add(rubber, grip, true);
    add(alu, at(cyl(0.021, 0.03, 32), gx + dir.x * 0.075, gy + dir.y * 0.075, gz + dir.z * 0.075, 0, 0, Math.PI / 2), true);
    // switch cube with buttons (the right one carries the red kill switch and the starter)
    const sw = rbox(0.048, 0.05, 0.052, 0.012); sw.rotateY(sx * 0.38); sw.translate(sx * 0.27, 0.828, -0.06);
    add(gloss, sw, true);
    add(sx < 0 ? red : plastic, at(rbox(0.016, 0.012, 0.022, 0.004), sx * 0.27, 0.856, -0.06), true);
    add(plastic, at(cyl(0.007, 0.008, 16), sx * 0.29, 0.832, -0.086, Math.PI / 2 + 0.3, 0, 0), true);
    // lever perch, the lever blade (forged, a slight dog-leg), the adjuster dial
    add(anod, at(rbox(0.05, 0.03, 0.04, 0.008), sx * 0.23, 0.838, -0.018, 0, sx * 0.38, 0), true);
    const lev = tube([[sx * 0.24, 0.832, 0.008], [sx * 0.3, 0.828, -0.012], [sx * 0.36, 0.823, -0.04], [sx * 0.42, 0.818, -0.066]], 0.006, 24, 8);
    lev.scale(1, 1.6, 1); lev.translate(0, -0.828 * 0.6, 0);
    add(alu, lev, true);
    add(gold, at(cyl(0.009, 0.012, 16), sx * 0.245, 0.83, 0.016, Math.PI / 2, 0, 0), true);
    // reservoir: clear body with fluid, black cap (brake on the right, clutch on the left)
    add(fluid, at(cyl(0.018, 0.04, 24), sx * 0.2, 0.882, -0.02), true);
    add(anod, at(cyl(0.02, 0.012, 24), sx * 0.2, 0.906, -0.02), true);
    add(anod, at(rbox(0.02, 0.05, 0.016, 0.004), sx * 0.21, 0.86, -0.02), true);
  }
  // braided brake lines and the clutch line, throttle cables, the loom: looping down past the clamp
  add(braidM, tube([[-0.22, 0.86, -0.02], [-0.2, 0.9, 0.03], [-0.12, 0.88, 0.08], [-0.08, 0.8, 0.12], [-0.09, 0.66, 0.14]], 0.0045, 64, 8), true);
  add(braidM, tube([[-0.22, 0.86, -0.02], [-0.16, 0.92, 0.04], [-0.04, 0.9, 0.1], [0.06, 0.82, 0.14], [0.1, 0.66, 0.15]], 0.0045, 64, 8), true);
  add(rubber, tube([[0.22, 0.86, -0.02], [0.2, 0.9, 0.04], [0.14, 0.88, 0.1], [0.16, 0.75, 0.12], [0.18, 0.6, 0.1]], 0.0045, 64, 8), true);
  add(rubber, tube([[-0.3, 0.835, -0.06], [-0.26, 0.87, 0.0], [-0.18, 0.86, 0.06], [-0.16, 0.76, 0.1]], 0.004, 48, 8), true);
  add(rubber, tube([[-0.29, 0.82, -0.07], [-0.25, 0.85, -0.01], [-0.17, 0.84, 0.05], [-0.15, 0.74, 0.09]], 0.0035, 48, 8), true);
  add(rubber, tube([[0.28, 0.835, -0.06], [0.25, 0.87, 0.0], [0.17, 0.86, 0.07], [0.15, 0.74, 0.1]], 0.005, 48, 8), true);

  // ---- the dash: one wide TFT in a gloss housing on a bracket, under the screen (the face is drawn by the game)
  {
    const housing = rbox(0.218, 0.132, 0.045, 0.016);
    at(housing, 0, 0.962, 0.206, THREE.MathUtils.degToRad(22), 0, 0);
    add(gloss, housing);
    add(anod, at(new THREE.BoxGeometry(0.03, 0.07, 0.02), 0, 0.91, 0.222));
    // what lives behind a dash: its alloy stay off the headstock, the loom with its ties, the backs of
    // the headlights and their plugs
    for (const sx of [-1, 1]) {
      add(anod, tube([[sx * 0.03, 0.84, 0.1], [sx * 0.06, 0.9, 0.16], [sx * 0.075, 0.935, 0.21]], 0.005, 12, 8));
      add(plastic, at(rbox(0.1, 0.07, 0.07, 0.02), sx * 0.13, 0.83, 0.25, 0.2, sx * 0.35, 0));
      add(new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 0.6 }), at(rbox(0.026, 0.018, 0.02, 0.004), sx * 0.125, 0.845, 0.208, 0.2, sx * 0.35, 0));
    }
    add(rubber, tube([[0.04, 0.925, 0.205], [0.09, 0.9, 0.18], [0.14, 0.86, 0.17], [0.2, 0.83, 0.15]], 0.007, 24, 8));
    add(rubber, tube([[-0.03, 0.925, 0.205], [-0.07, 0.88, 0.17], [-0.06, 0.82, 0.12]], 0.0055, 24, 8));
    for (const [x, y, z] of [[0.09, 0.9, 0.18], [0.14, 0.86, 0.17], [-0.07, 0.88, 0.17]] as const) add(new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.4 }), at(new THREE.TorusGeometry(0.0085, 0.0016, 6, 14), x, y, z, 0.9, 0.6, 0));
    // the ignition: its barrel ahead of the stem nut, the key in it, a ring and a red tag that swings with the bars
    add(anod, at(cyl(0.017, 0.016, 24), 0, 0.882, 0.052), true);
    add(plastic, at(rbox(0.024, 0.03, 0.007, 0.006), 0, 0.905, 0.052, 0, 0.5, 0), true);
    add(steel, at(new THREE.TorusGeometry(0.011, 0.0012, 6, 20), 0.012, 0.912, 0.046, 0.5, 0.9, 0), true);
    add(new THREE.MeshStandardMaterial({ color: 0xb3141b, roughness: 0.5 }), at(rbox(0.018, 0.045, 0.003, 0.005), 0.026, 0.893, 0.036, -0.9, 0.4, 0.5), true);
    // the mode buttons on the left switch cube's face toward the rider
    for (const k of [0, 1, 2]) add(plastic, at(rbox(0.012, 0.008, 0.006, 0.002), 0.25 + k * 0.016, 0.84, -0.088));
  }

  // ---- the upper fairing: one horseshoe round the dash, black grained plastic inside, a painted lip and
  //      outer skin, a ram-air duct in its nose, fasteners; mirrors on stalks; a double-bubble screen
  {
    const fairIn = new THREE.MeshStandardMaterial({ color: 0x111213, roughness: 0.8, normalMap: grain, normalScale: new THREE.Vector2(0.5, 0.5), side: THREE.DoubleSide });
    const fairOut = stripe; fairOut.side = THREE.DoubleSide;
    const TH = THREE.MathUtils.degToRad(104), N = 64;
    const rimAt = (th: number) => {
      const k = th / TH;
      return { x: Math.sin(th) * 0.335, z: 0.07 + Math.cos(th) * 0.235, y: 0.958 - 0.1 * k * k - 0.02 * Math.pow(Math.abs(k), 4), r: new THREE.Vector3(Math.sin(th), 0, Math.cos(th) * 0.7).normalize() };
    };
    const strip = (rows: number, f: (th: number, u: number) => THREE.Vector3, mat: THREE.Material) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= N; i++) {
        const th = -TH + (2 * TH * i) / N;
        for (let j = 0; j <= rows; j++) { const p = f(th, j / rows); pos.push(p.x, p.y, p.z); uv.push(i / N * 6, j / rows); }
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      add(mat, g);
    };
    // inside: from the rim down and in to the frame
    strip(10, (th, u) => { const R = rimAt(th); const drop = (R.y - 0.76) * u; return new THREE.Vector3(R.x - R.r.x * (0.06 * u + 0.02 * u * u), R.y - drop, R.z - R.r.z * (0.06 * u)); }, fairIn);
    // the lip: a rounded edge, then the painted outer skin falling away
    strip(8, (th, u) => { const R = rimAt(th); const a = u * Math.PI * 0.9; return new THREE.Vector3(R.x + R.r.x * (0.012 * Math.sin(a) + 0.03 * u * u), R.y + 0.006 * Math.sin(a) - 0.17 * u * u, R.z + R.r.z * (0.012 * Math.sin(a) + 0.03 * u * u)); }, fairOut);
    // fasteners round the inside
    for (const d of [-80, -48, 48, 80]) { const R = rimAt(THREE.MathUtils.degToRad(d)); add(steel, at(cyl(0.0055, 0.004, 12), R.x - R.r.x * 0.03, R.y - 0.05, R.z - R.r.z * 0.03, Math.PI / 2 - 0.4, 0, 0)); }
    // the ram-air duct: a dark mouth with a mesh grille, in the nose under the dash
    const duct = new THREE.CircleGeometry(0.06, 40); duct.scale(1.4, 0.55, 1); duct.rotateY(Math.PI); duct.translate(0, 0.82, 0.255);
    add(new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 0.9, side: THREE.DoubleSide, map: canvasTex(64, 64, (g) => { g.fillStyle = '#060606'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#2a2a2a'; g.lineWidth = 2; for (let i = 0; i < 64; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 64); g.stroke(); g.beginPath(); g.moveTo(i + 32, 0); g.lineTo(i, 64); g.stroke(); } }, true, 4) }), duct);
    for (const sx of [-1, 1]) {
      const R = rimAt(sx * THREE.MathUtils.degToRad(62));
      // mirror: stalk off the lip, housing, glass (the game puts the live view on its face), an indicator strip
      add(anod, tube([[R.x, R.y - 0.01, R.z], [sx * 0.33, 0.968, 0.27], [sx * 0.36, 0.988, 0.272]], 0.008, 16, 8));
      const head = new THREE.SphereGeometry(0.05, 32, 16); head.scale(1.6, 0.62, 0.5); head.translate(sx * 0.4, 0.995, 0.29);
      add(stripe, head);
      add(gloss, at(rbox(0.134, 0.05, 0.004, 0.02), sx * 0.4, 0.995, 0.2665));
      add(lensAmber, at(rbox(0.06, 0.008, 0.01, 0.003), sx * 0.45, 0.995, 0.3, 0, 0, sx * 0.1));
    }
    // the screen: smoked polycarbonate rising off the fairing's rim and sweeping back over the dash, a
    // double bubble. Three layers: the tint you look through, the sky it reflects (added on top, as glass
    // does), and the black printed band along its base; a rolled edge catches the light.
    {
      const TS = THREE.MathUtils.degToRad(76), NS = 48;
      const pt = (th: number, u: number, off = 0) => {
        const R = rimAt(th);
        const H = 0.165 * Math.pow(Math.cos(th * 0.95), 0.7);
        const bubble = 0.02 * Math.sin(Math.PI * u) * Math.cos(th * 1.2);
        return new THREE.Vector3(R.x * (1 - 0.32 * u * u), R.y + 0.004 + H * u + bubble + off, R.z - (0.075 * u + 0.055 * u * u) * Math.cos(th * 0.7) + bubble * 0.6 - off * 0.6);
      };
      const sheet = (u0: number, u1: number, NU: number, off = 0) => {
        const pos: number[] = [], uv: number[] = [], idx: number[] = [];
        for (let i = 0; i <= NS; i++) {
          const th = -TS + (2 * TS * i) / NS;
          for (let j = 0; j <= NU; j++) { const u = u0 + ((u1 - u0) * j) / NU; const p = pt(th, u, off); pos.push(p.x, p.y, p.z); uv.push(i / NS, u); }
        }
        for (let i = 0; i < NS; i++) for (let j = 0; j < NU; j++) { const a2 = i * (NU + 1) + j, b2 = a2 + NU + 1; idx.push(a2, b2, a2 + 1, a2 + 1, b2, b2 + 1); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        return g;
      };
      const own = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; group.add(mesh); };
      own(sheet(0.16, 1, 12), new THREE.MeshBasicMaterial({ color: 0x1a2026, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }), 2);
      own(sheet(0.16, 1, 12, 0.0005), new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.035, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 3);
      add(new THREE.MeshStandardMaterial({ color: 0x0a0b0c, roughness: 0.35, side: THREE.DoubleSide }), sheet(0, 0.17, 3));
      const edge: [number, number, number][] = [];
      for (let i = 0; i <= NS; i++) { const p = pt(-TS + (2 * TS * i) / NS, 1); edge.push([p.x, p.y, p.z]); }
      add(new THREE.MeshPhysicalMaterial({ color: 0x8fa3ad, roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.85 }), tube(edge, 0.0022, 96, 6));
      void screenM;
    }
    for (const d of [-55, 55]) { const R = rimAt(THREE.MathUtils.degToRad(d)); add(steel, at(cyl(0.005, 0.005, 12), R.x, R.y + 0.012, R.z, 0.3, 0, 0)); }
  }

  // ---- grip pads on the tank's flanks where the knees go
  for (const sx of [-1, 1]) {
    const pad = rbox(0.17, 0.09, 0.008, 0.03);
    pad.rotateY(sx * Math.PI / 2 - sx * 0.12); pad.rotateZ(sx * 0.35);
    pad.translate(sx * 0.214, 0.86, -0.36);
    add(rubber, pad);
  }

  const build = (map: Map<THREE.Material, THREE.BufferGeometry[]>, into: THREE.Group) => {
    for (const [m, gs] of map) {
      const merged = mergeGeometries(gs.map((g) => (g.index ? g : g)), false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, m);
      mesh.frustumCulled = false;
      into.add(mesh);
    }
  };
  build(parts, group);
  build(barParts, bars);
  return { group, bars, paint, stripe };
}
