import * as THREE from 'three';

/**
 * The modelled guns that used to be a few boxes: cut from their real side outlines with the edges rounded over, the
 * wood with a grain in it. Same frame as the scanned ones: +z out of the muzzle, +y up, the grip at the origin.
 */
type P2 = [number, number];
const blued = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.72, roughness: 0.36 });
const park = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, metalness: 0.35, roughness: 0.58 });
const poly = new THREE.MeshStandardMaterial({ color: 0x1a1b1c, metalness: 0.05, roughness: 0.72 });
const bright = new THREE.MeshStandardMaterial({ color: 0xc9cdd3, metalness: 0.95, roughness: 0.24 });
const olive = new THREE.MeshStandardMaterial({ color: 0x4d5636, metalness: 0.05, roughness: 0.78 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb98f3c, metalness: 0.9, roughness: 0.32 });
const hole = new THREE.MeshStandardMaterial({ color: 0x030303, metalness: 0, roughness: 1 });
let walnutM: THREE.MeshStandardMaterial | null = null;
function walnut() {
  if (walnutM) return walnutM;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#6d3f22';
  x.fillRect(0, 0, 256, 256);
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 170; i++) {
    const y = r() * 256, a = 1 + r() * 5, k = 0.4 + r();
    x.strokeStyle = r() < 0.62 ? `rgba(38,17,7,${0.1 + r() * 0.28})` : `rgba(178,112,62,${0.08 + r() * 0.2})`;
    x.lineWidth = 0.6 + r() * 2.2;
    x.beginPath();
    for (let q = -8; q <= 264; q += 8) x.lineTo(q, y + Math.sin((q / 256) * 6.283 * (k < 0.9 ? 1 : 2) + i) * a);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 9);
  return (walnutM = new THREE.MeshStandardMaterial({ map: t, color: 0x9c8a80, metalness: 0, roughness: 0.5 }));
}

const add = (g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
};
const tube = (r: number, l: number, r2 = r, n = 22) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(Math.PI / 2);
/** a side outline (z, y), w across, its edges rounded by `b`; soft: the points joined by a curve */
function cut(pts: P2[], w: number, b = 0.004, soft = false) {
  const s = new THREE.Shape();
  const v = pts.map(([z, y]) => new THREE.Vector2(z, y));
  if (soft) {
    const c = new THREE.CatmullRomCurve3([...v].map((p) => new THREE.Vector3(p.x, p.y, 0)), true, 'centripetal').getPoints(pts.length * 5);
    c.forEach((p, i) => (i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y)));
  } else v.forEach((p, i) => (i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y)));
  s.closePath();
  const d = Math.max(0.0005, w - b * 2);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 4 }).translate(0, 0, -d / 2).rotateY(-Math.PI / 2);
}
const guard = (g: THREE.Group, z: number, y: number, r = 0.021, mat = blued) => {
  const m = add(g, new THREE.TorusGeometry(r, 0.0026, 8, 24).rotateY(Math.PI / 2), mat, 0, y, z);
  m.scale.set(1, 0.85, 1.25);
  add(g, cut([[z - 0.002, y + 0.016], [z + 0.006, y + 0.016], [z + 0.005, y - 0.004], [z + 0.009, y - 0.012], [z + 0.005, y - 0.012], [z, y - 0.002]], 0.006, 0.0015), mat);
};

const MAKE: Record<string, (g: THREE.Group) => void> = {
  revolver(g) {
    add(g, cut([[0.026, 0.026], [-0.01, 0.034], [-0.03, 0.03], [-0.037, 0.01], [-0.032, -0.02], [-0.042, -0.058], [-0.05, -0.088], [-0.03, -0.1], [0.0, -0.092], [0.002, -0.06], [0.01, -0.026], [0.018, -0.004]], 0.028, 0.0085, true), walnut());
    for (const x of [-0.0142, 0.0142]) add(g, new THREE.CylinderGeometry(0.0045, 0.0045, 0.001, 14).rotateZ(Math.PI / 2), brass, x, -0.02, -0.012);
    add(g, cut([[-0.03, 0.024], [-0.036, 0.05], [-0.02, 0.076], [0.0, 0.0825], [0.122, 0.0825], [0.122, 0.028], [0.1, 0.016], [0.03, 0.012], [0.014, 0.022]], 0.019, 0.004), blued);
    add(g, tube(0.0235, 0.047, 0.0235, 30), blued, 0, 0.0475, 0.061);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.52;
      add(g, new THREE.CapsuleGeometry(0.0048, 0.024, 4, 10).rotateX(Math.PI / 2), park, Math.sin(a) * 0.0222, 0.0475 + Math.cos(a) * 0.0222, 0.07);
      add(g, tube(0.0052, 0.002), hole, Math.sin(a + 0.52) * 0.0145, 0.0475 + Math.cos(a + 0.52) * 0.0145, 0.0845);
    }
    add(g, tube(0.0112, 0.182), blued, 0, 0.0625, 0.21);
    add(g, cut([[0.118, 0.034], [0.28, 0.044], [0.29, 0.05], [0.29, 0.062], [0.118, 0.062]], 0.0145, 0.004), blued);
    add(g, cut([[0.06, 0.08], [0.3, 0.073], [0.3, 0.0785], [0.06, 0.0865]], 0.0085, 0.001), blued);
    add(g, cut([[0.262, 0.077], [0.296, 0.077], [0.294, 0.091], [0.288, 0.092]], 0.0042, 0.0008), new THREE.MeshStandardMaterial({ color: 0xd24a1c, roughness: 0.5 }));
    add(g, new THREE.BoxGeometry(0.015, 0.008, 0.01), park, 0, 0.088, 0.004);
    add(g, tube(0.0078, 0.002), hole, 0, 0.0625, 0.3012);
    add(g, cut([[-0.026, 0.064], [-0.044, 0.078], [-0.056, 0.092], [-0.05, 0.098], [-0.034, 0.09], [-0.016, 0.082]], 0.0075, 0.0018), park);
    guard(g, 0.038, 0.0005);
  },
  sawnoff(g) {
    for (const x of [-0.0148, 0.0148]) {
      add(g, tube(0.0142, 0.32, 0.0136), blued, x, 0.044, 0.26);
      add(g, tube(0.0108, 0.002), hole, x, 0.044, 0.4204);
      add(g, cut([[-0.022, 0.056], [-0.036, 0.074], [-0.03, 0.079], [-0.008, 0.062]], 0.007, 0.0016), park, x * 0.9);
    }
    add(g, new THREE.BoxGeometry(0.009, 0.007, 0.312), blued, 0, 0.0545, 0.256);
    add(g, new THREE.SphereGeometry(0.0032, 10, 8), brass, 0, 0.0605, 0.406);
    add(g, cut([[-0.058, 0.004], [-0.062, 0.03], [-0.046, 0.052], [-0.012, 0.061], [0.11, 0.0605], [0.11, 0.016], [0.07, 0.008], [0.0, 0.0]], 0.04, 0.006), new THREE.MeshStandardMaterial({ color: 0x70757c, metalness: 0.8, roughness: 0.46 }));
    add(g, cut([[-0.04, 0.052], [-0.07, 0.04], [-0.094, 0.006], [-0.118, -0.04], [-0.132, -0.072], [-0.116, -0.086], [-0.09, -0.076], [-0.072, -0.044], [-0.048, -0.012], [-0.03, 0.004]], 0.035, 0.0115, true), walnut());
    add(g, cut([[0.112, 0.036], [0.2, 0.036], [0.29, 0.038], [0.3, 0.028], [0.28, 0.017], [0.2, 0.011], [0.12, 0.014]], 0.046, 0.009, true), walnut());
    guard(g, 0.006, -0.008, 0.022);
    add(g, cut([[0.018, 0.01], [0.024, 0.01], [0.021, -0.016], [0.017, -0.014]], 0.005, 0.0012), park);
    // two in a loop on the side, ready
    for (const k of [0, 1]) add(g, new THREE.CylinderGeometry(0.0098, 0.0098, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0xb3241c, roughness: 0.5 }), 0.027, 0.034, 0.03 + k * 0.026), add(g, new THREE.CylinderGeometry(0.0104, 0.0104, 0.012, 16), brass, 0.027, 0.008, 0.03 + k * 0.026);
  },
  tommy(g) {
    add(g, cut([[-0.11, 0.004], [-0.11, 0.052], [-0.075, 0.066], [0.212, 0.066], [0.222, 0.058], [0.222, 0.016], [0.2, 0.006], [0.12, -0.004], [-0.04, -0.004]], 0.036, 0.0045), blued);
    add(g, new THREE.BoxGeometry(0.0365, 0.012, 0.11), park, 0, 0.044, 0.085);
    add(g, tube(0.0115, 0.4, 0.0095), blued, 0, 0.04, 0.42);
    for (let k = 0; k < 17; k++) add(g, tube(0.0178 - k * 0.00012, 0.0046), blued, 0, 0.04, 0.236 + k * 0.0118);
    add(g, tube(0.0155, 0.094), blued, 0, 0.04, 0.672);
    for (let k = 0; k < 5; k++) add(g, new THREE.BoxGeometry(0.021, 0.0052, 0.007), hole, 0, 0.054, 0.64 + k * 0.016);
    add(g, tube(0.0088, 0.002), hole, 0, 0.04, 0.7195);
    add(g, cut([[0.6, 0.05], [0.626, 0.05], [0.618, 0.071], [0.61, 0.071]], 0.004, 0.0008), blued);
    add(g, cut([[-0.084, 0.062], [-0.05, 0.062], [-0.054, 0.086], [-0.072, 0.09], [-0.084, 0.082]], 0.018, 0.002), blued);
    add(g, new THREE.CylinderGeometry(0.0075, 0.0088, 0.015, 16), park, 0, 0.073, 0.085);
    add(g, cut([[0.004, 0.0], [-0.032, 0.0], [-0.04, -0.03], [-0.056, -0.08], [-0.05, -0.1], [-0.022, -0.1], [-0.012, -0.068], [0.002, -0.03]], 0.031, 0.009, true), walnut());
    add(g, cut([[0.345, 0.024], [0.3, 0.024], [0.294, -0.01], [0.284, -0.05], [0.288, -0.076], [0.316, -0.08], [0.33, -0.062], [0.324, -0.036], [0.336, -0.012]], 0.031, 0.009, true), walnut());
    add(g, cut([[-0.104, 0.05], [-0.16, 0.047], [-0.27, 0.037], [-0.372, 0.024], [-0.39, 0.012], [-0.394, -0.07], [-0.376, -0.088], [-0.3, -0.056], [-0.2, -0.016], [-0.12, 0.004]], 0.038, 0.011, true), walnut());
    add(g, cut([[-0.386, 0.018], [-0.396, 0.016], [-0.4, -0.08], [-0.388, -0.086]], 0.034, 0.002), blued);
    // the drum, its ribbed face and the key you wind it with
    add(g, new THREE.CylinderGeometry(0.076, 0.076, 0.046, 44).rotateZ(Math.PI / 2), park, 0, -0.066, 0.152);
    add(g, new THREE.CylinderGeometry(0.066, 0.066, 0.053, 44).rotateZ(Math.PI / 2), blued, 0, -0.066, 0.152);
    for (const x of [-0.0268, 0.0268]) {
      for (let k = 0; k < 5; k++) add(g, new THREE.TorusGeometry(0.018 + k * 0.0105, 0.0009, 5, 36).rotateY(Math.PI / 2), park, x, -0.066, 0.152);
      add(g, new THREE.CylinderGeometry(0.013, 0.013, 0.006, 20).rotateZ(Math.PI / 2), park, x, -0.066, 0.152);
    }
    add(g, new THREE.BoxGeometry(0.006, 0.034, 0.009), bright, 0.032, -0.066, 0.152, 0.6);
    guard(g, 0.042, -0.012, 0.023);
  },
  lmg(g) {
    add(g, cut([[-0.11, 0.002], [-0.11, 0.074], [-0.07, 0.086], [0.3, 0.086], [0.326, 0.07], [0.326, 0.02], [0.28, 0.002], [0.06, -0.006]], 0.056, 0.005), park);
    add(g, cut([[-0.05, 0.084], [0.215, 0.084], [0.215, 0.102], [0.17, 0.112], [-0.03, 0.108]], 0.06, 0.004), park);
    for (let k = 0; k < 14; k++) add(g, new THREE.BoxGeometry(0.02, 0.0062, 0.0075), poly, 0, 0.1145 - k * 0.0002, -0.02 + k * 0.0135);
    add(g, new THREE.BoxGeometry(0.062, 0.02, 0.07), hole, 0, 0.076, 0.14);
    // stock
    add(g, cut([[-0.104, 0.072], [-0.2, 0.072], [-0.385, 0.068], [-0.41, 0.058], [-0.414, -0.058], [-0.396, -0.07], [-0.345, -0.048], [-0.28, -0.004], [-0.2, 0.014], [-0.104, 0.014]], 0.042, 0.008), poly);
    add(g, cut([[-0.408, 0.062], [-0.424, 0.058], [-0.428, -0.062], [-0.408, -0.066]], 0.04, 0.004), new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.95 }));
    add(g, cut([[0.006, 0.004], [-0.034, 0.004], [-0.042, -0.03], [-0.06, -0.082], [-0.052, -0.1], [-0.022, -0.1], [-0.01, -0.066], [0.004, -0.03]], 0.032, 0.008, true), poly);
    guard(g, 0.044, -0.012, 0.023, park);
    // barrel, gas tube, handguard with its vents, the handle over it
    add(g, tube(0.0128, 0.55, 0.0105), blued, 0, 0.05, 0.6);
    add(g, tube(0.0082, 0.4), park, 0, 0.022, 0.52);
    add(g, cut([[0.322, 0.038], [0.53, 0.038], [0.54, 0.028], [0.54, -0.004], [0.52, -0.016], [0.322, -0.016]], 0.058, 0.007), poly);
    for (const x of [-0.0285, 0.0285]) for (let k = 0; k < 5; k++) add(g, new THREE.CapsuleGeometry(0.0052, 0.016, 4, 8).rotateX(Math.PI / 2), hole, x, 0.016, 0.356 + k * 0.037);
    add(g, new THREE.BoxGeometry(0.024, 0.05, 0.036), park, 0, 0.037, 0.715);
    add(g, cut([[0.704, 0.06], [0.726, 0.06], [0.72, 0.106], [0.71, 0.106]], 0.0045, 0.001), park);
    add(g, new THREE.TorusGeometry(0.011, 0.0022, 6, 18), park, 0, 0.104, 0.715);
    add(g, tube(0.0088, 0.115), poly, 0.03, 0.135, 0.43);
    for (const z of [0.376, 0.484]) add(g, new THREE.CylinderGeometry(0.0042, 0.0042, 0.088, 8), park, 0.015, 0.094, z, 0, 0, -0.36);
    add(g, tube(0.0152, 0.08, 0.0136), blued, 0, 0.05, 0.91);
    for (let k = 0; k < 4; k++) for (const a of [0, 1]) add(g, new THREE.BoxGeometry(a ? 0.033 : 0.005, a ? 0.005 : 0.033, 0.0085), hole, 0, 0.05, 0.886 + k * 0.015);
    // bipod, down and out
    for (const s of [-1, 1]) {
      add(g, new THREE.CylinderGeometry(0.0052, 0.0052, 0.23, 10), park, s * 0.052, -0.068, 0.726, 0.12, 0, s * 0.4);
      add(g, new THREE.CylinderGeometry(0.0078, 0.0078, 0.07, 10), park, s * 0.026, -0.006, 0.72, 0.12, 0, s * 0.4);
      add(g, new THREE.BoxGeometry(0.02, 0.006, 0.034), park, s * 0.097, -0.174, 0.742);
    }
    // the box, and the belt going up out of it
    add(g, cut([[0.07, -0.006], [0.07, -0.116], [0.08, -0.128], [0.19, -0.128], [0.2, -0.116], [0.2, -0.006]], 0.086, 0.01), olive, 0.006);
    add(g, new THREE.BoxGeometry(0.09, 0.006, 0.134), poly, 0.006, -0.028, 0.135);
    for (const z of [0.1, 0.135, 0.17]) add(g, new THREE.BoxGeometry(0.0885, 0.07, 0.004), olive, 0.006, -0.078, z);
    for (let k = 0; k < 8; k++) {
      const a = k / 7;
      add(g, tube(0.0056, 0.044), brass, -0.047 + Math.sin(a * 2.6) * -0.012, -0.002 + a * 0.078, 0.128);
      add(g, tube(0.0034, 0.016, 0.001), new THREE.MeshStandardMaterial({ color: 0x9a5a34, metalness: 0.8, roughness: 0.35 }), -0.047 + Math.sin(a * 2.6) * -0.012, -0.002 + a * 0.078, 0.158);
    }
  },
  knife(g) {
    add(g, cut([[-0.066, 0.013], [-0.03, 0.017], [0.03, 0.013], [0.052, 0.016], [0.052, -0.013], [0.02, -0.017], [0.0, -0.012], [-0.026, -0.017], [-0.06, -0.016], [-0.072, -0.004]], 0.023, 0.0075, true), poly);
    for (let k = 0; k < 6; k++) add(g, new THREE.BoxGeometry(0.0245, 0.0022, 0.0028), hole, 0, 0.0155, -0.045 + k * 0.016);
    add(g, cut([[0.05, 0.026], [0.059, 0.026], [0.059, -0.03], [0.05, -0.03]], 0.02, 0.003), park);
    add(g, cut([[0.058, -0.014], [0.058, 0.016], [0.19, 0.0165], [0.222, 0.008], [0.262, -0.007], [0.236, -0.0135], [0.2, -0.0155]], 0.0046, 0.0019), bright);
    add(g, new THREE.BoxGeometry(0.0052, 0.0035, 0.1), park, 0, 0.0062, 0.126);
    for (let k = 0; k < 6; k++) add(g, new THREE.BoxGeometry(0.0044, 0.005, 0.0045), hole, 0, 0.0175, 0.075 + k * 0.009);
  },
  grenade(g) {
    add(g, new THREE.SphereGeometry(0.034, 28, 20), olive);
    add(g, new THREE.TorusGeometry(0.0341, 0.0009, 5, 40).rotateX(Math.PI / 2), park);
    add(g, new THREE.CylinderGeometry(0.034, 0.034, 0.0045, 32, 1, true).scale(0.9, 1, 0.9), new THREE.MeshStandardMaterial({ color: 0xd9b13a, roughness: 0.7 }), 0, 0.0155, 0);
    add(g, new THREE.CylinderGeometry(0.0105, 0.0125, 0.018, 20), bright, 0, 0.04, 0);
    add(g, new THREE.BoxGeometry(0.014, 0.008, 0.02), bright, 0, 0.052, 0.002);
    const l = add(g, cut([[0.0, 0.057], [0.02, 0.055], [0.034, 0.034], [0.04, 0.004], [0.034, -0.02], [0.0315, -0.019], [0.037, 0.004], [0.031, 0.032], [0.018, 0.051], [0.0, 0.053]], 0.011, 0.0008), bright);
    l.rotation.y = 0.5;
    add(g, new THREE.TorusGeometry(0.0115, 0.0011, 6, 24), bright, -0.02, 0.046, 0, 0.3, 0.7, 0);
  },
};

export function betterGun(m: string): THREE.Group | null {
  const f = MAKE[m];
  if (!f) return null;
  const g = new THREE.Group();
  f(g);
  return g;
}
