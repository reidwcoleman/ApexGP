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

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true, repeat = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
/** fine noise as a normal map (grained plastic, rubber, flake) */
function noiseNormal(size: number, scale: number, strength: number) {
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
function brushed() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) { const y = rnd() * 256; const v = 70 + rnd() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 256, 0.6 + rnd()); }
  }, false);
}
/** 2x2 twill carbon weave */
function carbon() {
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
function braid() {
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
function livery(color: string) {
  return canvasTex(1024, 1024, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 1024, 1024);
    // u runs across the tank (0 left .. 1 right), v from front to back
    g.fillStyle = '#f2f3f4'; g.fillRect(300, 0, 150, 1024);
    g.fillStyle = '#0d0e10'; g.fillRect(450, 0, 22, 1024);
    g.fillStyle = '#d8b04a'; g.fillRect(286, 0, 8, 1024);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = '700 86px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.save(); g.translate(700, 520); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('SPLITLINE', 0, 0); g.restore();
  }, true);
}

// ------------------------------------------------------------------ geometry helpers

/** skin through super-ellipse sections; each: centre, half-width, half-height, exponent; optional y-cut keeps only the top */
function loft(sec: { c: [number, number, number]; w: number; h: number; n: number }[], around = 48, opts: { top?: boolean; caps?: boolean } = {}) {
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
function faceOut(g: THREE.BufferGeometry, inside: THREE.Vector3) {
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
const tube = (pts: [number, number, number][], r: number, seg = 48, rad = 10) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad, false);
const cyl = (r: number, h: number, seg = 32, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg);
const rbox = (w: number, h: number, d: number, r: number) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * Math.min(r, d / 2) * 0.6), bevelEnabled: true, bevelThickness: Math.min(r, d / 2) * 0.6, bevelSize: r * 0.5, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * Math.min(r, d / 2) * 0.6) / 2);
  return g;
};
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ')).setPosition(x, y, z);
  return g.applyMatrix4(m);
};
const clean = (g: THREE.BufferGeometry) => {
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
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8ab4c, metalness: 1, roughness: 0.28, roughnessMap: brush });
  const steel = new THREE.MeshStandardMaterial({ color: 0xd9dbdd, metalness: 1, roughness: 0.14 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.92, normalMap: grain, normalScale: new THREE.Vector2(1.4, 1.4) });
  const carbonM = new THREE.MeshPhysicalMaterial({ map: carbon(), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05 });
  const braidM = new THREE.MeshStandardMaterial({ map: braid(), metalness: 0.7, roughness: 0.45 });
  const red = new THREE.MeshStandardMaterial({ color: 0xb3141b, roughness: 0.4 });
  const fluid = new THREE.MeshPhysicalMaterial({ color: 0xd9c47a, roughness: 0.1, transparent: true, opacity: 0.75, depthWrite: false });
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
  add(alu, at(cyl(0.042, 0.01, 48), 0, 0.947, -0.27));
  add(alu, at(cyl(0.03, 0.008, 40), 0, 0.954, -0.27));
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; add(steel, at(cyl(0.0035, 0.005, 8), Math.cos(a) * 0.037, 0.954, -0.27 + Math.sin(a) * 0.037)); }
  add(anod, at(new THREE.BoxGeometry(0.008, 0.006, 0.02), 0.0, 0.96, -0.27));

  // ---- frame spars beside the tank: brushed alloy, a weld bead where they meet the headstock
  for (const sx of [-1, 1]) {
    const spar = tube([[sx * 0.1, 0.8, 0.06], [sx * 0.19, 0.79, -0.1], [sx * 0.235, 0.76, -0.35], [sx * 0.24, 0.7, -0.62]], 0.03, 48, 4);
    spar.scale(1, 1.9, 1); spar.translate(0, -0.79 * 0.9, 0);
    add(alu, spar);
  }
  add(alu, at(cyl(0.06, 0.16, 32), 0, 0.78, 0.04, 0.42, 0, 0));

  // ---- steering damper across the frame, ahead of the tank
  add(gold, at(cyl(0.017, 0.2, 24), 0.0, 0.845, 0.075, 0, 0, Math.PI / 2));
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
      // fork tubes below the clamp, raked back
      add(gold, at(cyl(0.027, 0.2, 40), sx * 0.11, 0.78, 0.04, -0.42, 0, 0), true);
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

  // ---- the dash: a TFT in a gloss housing on a bracket, under the screen
  {
    const housing = rbox(0.25, 0.115, 0.05, 0.02);
    at(housing, 0, 0.958, 0.215, -THREE.MathUtils.degToRad(22) + Math.PI, 0, 0);
    add(gloss, housing);
    add(anod, at(new THREE.BoxGeometry(0.03, 0.06, 0.02), 0, 0.92, 0.215));
    add(carbonM, at(rbox(0.4, 0.07, 0.01, 0.01), 0, 0.93, 0.25, -1.2, 0, 0));
  }

  // ---- the upper fairing: an inner panel in grained plastic with fasteners, the painted outer shell,
  //      ram-air duct, mirrors on stalks with indicators, a double-bubble screen with an edge trim
  {
    const inner = faceOut(loft([
      { c: [0, 0.86, 0.255], w: 0.32, h: 0.1, n: 2.6 },
      { c: [0, 0.865, 0.24], w: 0.3, h: 0.09, n: 2.6 },
    ], 64), new THREE.Vector3(0, 0.86, 0.4));
    add(plastic, inner);
    for (const sx of [-1, 1]) for (const fy of [0.9, 0.82]) add(steel, at(cyl(0.006, 0.004, 12), sx * 0.24, fy, 0.243, Math.PI / 2, 0, 0));
    const shell = faceOut(loft([
      { c: [0, 0.83, 0.62], w: 0.08, h: 0.06, n: 2.2 },
      { c: [0, 0.86, 0.48], w: 0.24, h: 0.11, n: 2.5 },
      { c: [0, 0.875, 0.36], w: 0.31, h: 0.12, n: 2.7 },
      { c: [0, 0.87, 0.27], w: 0.33, h: 0.115, n: 2.8 },
    ], 64), new THREE.Vector3(0, 0.85, 0.42));
    add(stripe, shell);
    add(plastic, at(rbox(0.12, 0.05, 0.2, 0.02), 0, 0.79, 0.4));
    // side panels sweeping back past the knees
    for (const sx of [-1, 1]) {
      const side = faceOut(loft([
        { c: [sx * 0.31, 0.83, 0.28], w: 0.035, h: 0.11, n: 2.4 },
        { c: [sx * 0.34, 0.79, 0.12], w: 0.04, h: 0.15, n: 2.4 },
        { c: [sx * 0.33, 0.73, -0.05], w: 0.035, h: 0.15, n: 2.4 },
      ], 32), new THREE.Vector3(sx * 0.2, 0.78, 0.12));
      add(stripe, side);
      // mirror: stalk, housing, glass, an indicator strip along its outer edge
      add(anod, tube([[sx * 0.27, 0.92, 0.28], [sx * 0.31, 0.965, 0.285], [sx * 0.35, 0.985, 0.28]], 0.008, 16, 8));
      const head = new THREE.SphereGeometry(0.05, 32, 16); head.scale(1.6, 0.62, 0.5); head.translate(sx * 0.4, 0.995, 0.29);
      add(stripe, head);
      add(mirrorM, at(rbox(0.14, 0.052, 0.004, 0.014), sx * 0.4, 0.995, 0.263));
      add(lensAmber, at(rbox(0.06, 0.008, 0.01, 0.003), sx * 0.45, 0.995, 0.3, 0, 0, sx * 0.1));
    }
    // the screen: smoked, a double bubble, a black edge trim and four bolts
    const scr = faceOut(loft([
      { c: [0, 0.955, 0.3], w: 0.3, h: 0.012, n: 2.2 },
      { c: [0, 1.02, 0.35], w: 0.25, h: 0.014, n: 2.2 },
      { c: [0, 1.075, 0.42], w: 0.17, h: 0.012, n: 2.0 },
      { c: [0, 1.09, 0.47], w: 0.1, h: 0.008, n: 2.0 },
    ], 48), new THREE.Vector3(0, 0.9, 0.5));
    add(screenM, scr);
    for (const sx of [-1, 1]) add(steel, at(cyl(0.005, 0.005, 12), sx * 0.2, 0.975, 0.305, 1.2, 0, 0));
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
