// The suburbs' back-yard privacy fences: 1.8 m of weathered cedar boards between square posts every
// 2.4 m, both faces and a cap, along the runs the map lays out round each row of back yards (from the
// air the lots were one open lawn; at street level the gaps between houses looked straight through).
import * as THREE from 'three';
import { addLampLight } from './lamplight';
import { groundAt, type CityMap } from './map';

const H = 1.8;
const PANEL = 2.4;

function fenceTexture(): THREE.CanvasTexture {
  const W = 256, Hh = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const x = c.getContext('2d')!;
  // boards: 12 to a panel, each its own weathered shade of cedar, with a dark gap between them
  const boards = 12, bw = (W - 20) / boards;
  x.fillStyle = '#3a2c22';
  x.fillRect(0, 0, W, Hh);
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < boards; i++) {
    const x0 = 20 + i * bw;
    const k = 0.82 + r() * 0.28;
    const g = x.createLinearGradient(0, 0, 0, Hh);
    // greyer and paler toward the top where the sun bleaches it, darker and damp-stained at the foot
    g.addColorStop(0, `rgb(${Math.round(168 * k)},${Math.round(140 * k)},${Math.round(112 * k)})`);
    g.addColorStop(0.75, `rgb(${Math.round(150 * k)},${Math.round(112 * k)},${Math.round(82 * k)})`);
    g.addColorStop(1, `rgb(${Math.round(96 * k)},${Math.round(76 * k)},${Math.round(58 * k)})`);
    x.fillStyle = g;
    x.fillRect(x0 + 1, 0, bw - 2, Hh);
    // grain and a knot or two
    x.globalAlpha = 0.18;
    for (let j = 0; j < 7; j++) {
      x.fillStyle = r() < 0.5 ? '#5a4232' : '#c9ab8a';
      x.fillRect(x0 + 2 + r() * (bw - 5), 0, 1, Hh);
    }
    x.globalAlpha = 0.5;
    if (r() < 0.4) {
      x.fillStyle = '#4a3426';
      x.beginPath();
      x.ellipse(x0 + bw / 2, r() * Hh, 2, 3.5, 0, 0, Math.PI * 2);
      x.fill();
    }
    x.globalAlpha = 1;
    // dog-eared tops
    x.fillStyle = '#000';
    x.globalCompositeOperation = 'destination-out';
    x.beginPath();
    x.moveTo(x0, 0);
    x.lineTo(x0 + 3, 0);
    x.lineTo(x0, 4);
    x.moveTo(x0 + bw, 0);
    x.lineTo(x0 + bw - 3, 0);
    x.lineTo(x0 + bw, 4);
    x.fill();
    x.globalCompositeOperation = 'source-over';
  }
  // the post at the panel's start, a little proud and darker, and the shadow of the rails behind
  x.fillStyle = '#6e5644';
  x.fillRect(0, 0, 18, Hh);
  x.fillStyle = 'rgba(0,0,0,0.18)';
  x.fillRect(18, 0, 3, Hh);
  for (const y of [0.18, 0.82]) {
    x.fillStyle = 'rgba(0,0,0,0.1)';
    x.fillRect(20, Hh * y, W - 20, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function buildFences(scene: THREE.Scene, map: CityMap) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], ua: number, ub: number, va: number, vb: number) => {
    for (const [p, u, v] of [[a, ua, va], [b, ub, va], [c, ub, vb], [a, ua, va], [c, ub, vb], [d, ua, vb]] as [number[], number, number][]) {
      pos.push(p[0], p[1], p[2]);
      nor.push(n[0], n[1], n[2]);
      uv.push(u, v);
    }
  };
  const T = 0.04;
  for (const f of map.fences) {
    const dx = f.x1 - f.x0, dz = f.z1 - f.z0;
    const L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
    const y0 = groundAt((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2) - 0.05, y1 = y0 + H + 0.05;
    const u1 = L / PANEL;
    for (const s of [1, -1]) {
      const ox = nx * T * s, oz = nz * T * s;
      const A = [f.x0 + ox, y0, f.z0 + oz], B = [f.x1 + ox, y0, f.z1 + oz], C = [f.x1 + ox, y1, f.z1 + oz], D = [f.x0 + ox, y1, f.z0 + oz];
      if (s > 0) quad(A, B, C, D, [nx, 0, nz], 0, u1, 0, 1);
      else quad(B, A, D, C, [-nx, 0, -nz], u1, 0, 0, 1);
    }
    // the cap along the top, in the post's colour
    quad([f.x0 - nx * T, y1, f.z0 - nz * T], [f.x1 - nx * T, y1, f.z1 - nz * T], [f.x1 + nx * T, y1, f.z1 + nz * T], [f.x0 + nx * T, y1, f.z0 + nz * T], [0, 1, 0], 0.01, 0.02, 0.5, 0.5);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  const mat = addLampLight(new THREE.MeshStandardMaterial({ map: fenceTexture(), roughness: 0.92, alphaTest: 0.5, side: THREE.FrontSide }));
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}
