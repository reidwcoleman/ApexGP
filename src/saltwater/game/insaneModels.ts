import * as THREE from 'three';

/**
 * The models of the insane arsenal (insane.ts): the ten guns as they are held (+z out of the muzzle, +y up, origin at
 * the grip) and the things that come out of them.
 */

const std = (color: number, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const glow = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
const gun = std(0x23262b, 0.75, 0.42), dark = std(0x121315, 0.25, 0.6), steel = std(0xb9bec6, 1, 0.24), white = std(0xe9ecef, 0.15, 0.32), yellow = std(0xf2b705, 0.1, 0.42), olive = std(0x4a5236, 0.15, 0.68);
const copper = std(0xb8622e, 0.95, 0.3), gold = std(0xd9a441, 0.95, 0.28), red = std(0xb3122e, 0.2, 0.4), pink = std(0xff5d9e, 0.05, 0.35), purpleM = std(0x3b2160, 0.6, 0.35), cyanM = std(0x7fd4ee, 0.2, 0.15, { transparent: true, opacity: 0.75 });
const gRed = glow(5, 0.3, 0.25), gCyan = glow(0.4, 2.8, 4), gPurple = glow(2.6, 0.7, 4.2), gAmber = glow(4.5, 1.9, 0.2), gWhite = glow(3, 3.4, 4), gGreen = glow(0.5, 4, 0.9);

function at(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
/** along +z, radius r0 at the back to r1 at the front */
const tube = (r0: number, r1: number, len: number, seg = 18, open = false) => new THREE.CylinderGeometry(r1, r0, len, seg, 1, open).rotateX(Math.PI / 2);
const ring = (r: number, t: number, seg = 24) => new THREE.TorusGeometry(r, t, 8, seg);
const ball = (r: number) => new THREE.SphereGeometry(r, 16, 12);
const grip = (g: THREE.Group, z = -0.02, y = -0.05, m: THREE.Material = dark) => g.add(at(box(0.032, 0.11, 0.045), m, 0, y, z, 0.25));

export type InsaneModel = 'orbital' | 'nuke' | 'shark' | 'twister' | 'zeus' | 'ripper' | 'hive' | 'frost' | 'inflator' | 'gravity';

export function insaneGun(m: InsaneModel): THREE.Group {
  const g = new THREE.Group();
  if (m === 'orbital') {
    // a target designator: a folding dish, a lens, a screen on the back
    grip(g);
    g.add(at(box(0.075, 0.085, 0.2), gun, 0, 0.055, 0.06), at(box(0.08, 0.02, 0.16), red, 0, 0.105, 0.06), at(tube(0.026, 0.032, 0.08), dark, 0, 0.06, 0.2), at(ball(0.022), gRed, 0, 0.06, 0.235));
    g.add(at(box(0.06, 0.045, 0.006), gCyan, 0, 0.06, -0.043));
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 10, 0, Math.PI * 2, 0, 0.95), steel);
    dish.material = std(0xc9ced6, 0.9, 0.3, { side: THREE.DoubleSide });
    dish.position.set(0, 0.235, 0.06);
    dish.rotation.x = Math.PI - 0.5;
    g.add(dish, at(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 6), steel, 0, 0.16, 0.05), at(ball(0.008), gAmber, 0, 0.2, 0.095));
    g.add(at(new THREE.CylinderGeometry(0.002, 0.002, 0.2, 5), steel, -0.034, 0.2, 0.0));
  } else if (m === 'nuke') {
    // a shoulder catapult with a little fat bomb sitting in its cradle
    g.add(at(tube(0.03, 0.03, 0.85), olive, 0, 0.09, 0.12), at(tube(0.05, 0.05, 0.16), gun, 0, 0.09, -0.26));
    for (const x of [-0.075, 0.075]) g.add(at(box(0.012, 0.03, 0.46), steel, x, 0.12, 0.42), at(box(0.07, 0.014, 0.02), gun, x * 0.55, 0.11, 0.24));
    g.add(at(box(0.05, 0.09, 0.2), gun, 0, 0.04, 0.02));
    grip(g);
    g.add(at(box(0.03, 0.1, 0.04), dark, 0, 0.02, 0.3, 0.1));
    const b = nukeMesh();
    b.scale.setScalar(0.62);
    b.position.set(0, 0.19, 0.46);
    b.name = 'round';
    g.add(b);
    g.add(at(box(0.02, 0.05, 0.07), dark, -0.06, 0.16, 0.02), at(box(0.004, 0.03, 0.045), gGreen, -0.072, 0.16, 0.02));
  } else if (m === 'shark') {
    // a drainpipe with a fin, a tail and teeth round the mouth
    g.add(at(tube(0.095, 0.115, 0.95, 24, true), std(0x5d7386, 0.1, 0.42, { side: THREE.DoubleSide }), 0, 0.12, 0.16), at(tube(0.096, 0.1, 0.9, 24, true), std(0xe6ebee, 0.05, 0.5, { side: THREE.DoubleSide }), 0, 0.105, 0.16));
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      g.add(at(new THREE.ConeGeometry(0.014, 0.05, 5), white, Math.cos(a) * 0.1, 0.12 + Math.sin(a) * 0.1, 0.645, Math.PI / 2));
    }
    g.add(at(new THREE.ConeGeometry(0.075, 0.17, 4).scale(0.18, 1, 1), std(0x4a5f70, 0.1, 0.45), 0, 0.29, 0.1, -0.35));
    for (const s of [-1, 1]) g.add(at(ball(0.02), dark, s * 0.1, 0.16, 0.5), at(ball(0.007), gRed, s * 0.116, 0.165, 0.505));
    g.add(at(new THREE.ConeGeometry(0.05, 0.2, 4).scale(0.15, 1, 1), std(0x4a5f70, 0.1, 0.45), 0, 0.2, -0.33, -0.7), at(new THREE.ConeGeometry(0.04, 0.16, 4).scale(0.15, 1, 1), std(0x4a5f70, 0.1, 0.45), 0, 0.04, -0.33, -2.4));
    grip(g, 0, 0.0);
    g.add(at(box(0.03, 0.1, 0.04), dark, 0, 0.0, 0.3, 0.1));
  } else if (m === 'twister') {
    // a glass bell with weather in it, on a leaf blower
    g.add(at(tube(0.045, 0.07, 0.5), yellow, 0, 0.03, 0.42), at(tube(0.074, 0.074, 0.03), dark, 0, 0.03, 0.66), at(box(0.12, 0.13, 0.24), yellow, 0, 0.03, 0.08), at(box(0.125, 0.04, 0.2), dark, 0, -0.04, 0.08));
    g.add(at(new THREE.SphereGeometry(0.075, 20, 14), cyanM, 0, 0.16, 0.08), at(ring(0.076, 0.008), gun, 0, 0.1, 0.08, Math.PI / 2));
    const storm = new THREE.Group();
    storm.name = 'barrels';
    for (let k = 0; k < 5; k++) storm.add(at(new THREE.TorusGeometry(0.012 + k * 0.011, 0.004, 6, 18, 4.6), k % 2 ? gWhite : gCyan, 0, 0, -0.05 + k * 0.024, 0, 0, k));
    const tilt = new THREE.Group();
    tilt.rotation.x = -Math.PI / 2;
    tilt.position.set(0, 0.16, 0.08);
    tilt.add(storm);
    g.add(tilt);
    grip(g, -0.04, -0.07);
    g.add(at(box(0.03, 0.03, 0.2), dark, 0, 0.26, 0.06));
  } else if (m === 'zeus') {
    // copper coils round a glass rod, two prongs, a capacitor bank
    g.add(at(box(0.055, 0.09, 0.34), gun, 0, 0.02, 0.06), at(box(0.04, 0.085, 0.22), dark, 0, 0.005, -0.2));
    g.add(at(tube(0.014, 0.014, 0.62), gWhite, 0, 0.06, 0.46));
    for (let k = 0; k < 11; k++) g.add(at(ring(0.032 + (k % 2) * 0.004, 0.006, 18), copper, 0, 0.06, 0.24 + k * 0.034));
    for (const s of [-1, 1]) g.add(at(tube(0.008, 0.003, 0.26), steel, s * 0.032, 0.06, 0.74, 0, s * 0.06), at(ball(0.011), gold, s * 0.04, 0.06, 0.87));
    for (let k = 0; k < 4; k++) g.add(at(new THREE.CylinderGeometry(0.017, 0.017, 0.07, 12), gold, 0.042, 0.035, -0.03 + k * 0.05), at(new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), gCyan, 0.042, 0.073, -0.03 + k * 0.05));
    grip(g, -0.03);
    g.add(at(box(0.034, 0.05, 0.14), dark, 0, -0.01, 0.34));
  } else if (m === 'ripper') {
    // a saw bench you carry: the blade stands in the slot and spins
    g.add(at(box(0.09, 0.1, 0.34), red, 0, 0.02, 0.06), at(box(0.095, 0.03, 0.36), dark, 0, -0.045, 0.06));
    for (const x of [-0.14, 0.14]) g.add(at(box(0.02, 0.045, 0.62), steel, x, 0.03, 0.38), at(box(0.1, 0.03, 0.04), gun, x * 0.65, 0.03, 0.14));
    const b = sawMesh(0.135);
    b.name = 'barrels2';
    b.position.set(0, 0.05, 0.5);
    g.add(b);
    g.add(at(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 20), gun, 0, 0.1, 0.02), at(new THREE.CylinderGeometry(0.075, 0.075, 0.104, 20), yellow, 0, 0.1, 0.02));
    grip(g, -0.04, -0.09);
    g.add(at(box(0.03, 0.1, 0.03), dark, 0, 0.17, 0.1), at(box(0.03, 0.03, 0.2), dark, 0, 0.22, 0.1));
  } else if (m === 'hive') {
    // a honeycomb of nineteen tubes
    g.add(at(new THREE.CylinderGeometry(0.135, 0.135, 0.5, 6).rotateX(Math.PI / 2), white, 0, 0.14, 0.22), at(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 6).rotateX(Math.PI / 2), yellow, 0, 0.14, 0.46), at(new THREE.CylinderGeometry(0.14, 0.12, 0.06, 6).rotateX(Math.PI / 2), dark, 0, 0.14, -0.06));
    for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
      if (Math.abs(q + r) > 2) continue;
      const x = (q + r / 2) * 0.05, y = r * 0.0433;
      g.add(at(tube(0.02, 0.02, 0.02, 10), dark, x, 0.14 + y, 0.48), at(ball(0.011), gAmber, x, 0.14 + y, 0.482));
    }
    g.add(at(box(0.02, 0.07, 0.1), dark, -0.14, 0.2, 0.12), at(box(0.004, 0.045, 0.065), gRed, -0.152, 0.2, 0.12));
    grip(g, 0, -0.02);
    g.add(at(box(0.03, 0.1, 0.04), dark, 0, -0.02, 0.3, 0.1));
  } else if (m === 'frost') {
    // a nitrogen tank, frosted pipes, a wide horn with ice on its lip
    g.add(at(new THREE.CapsuleGeometry(0.062, 0.26, 6, 18).rotateX(Math.PI / 2), white, 0, -0.06, 0.12), at(tube(0.063, 0.063, 0.03), gCyan, 0, -0.06, 0.05));
    g.add(at(tube(0.022, 0.022, 0.5), steel, 0, 0.03, 0.34), at(tube(0.024, 0.075, 0.17, 20, true), std(0xcfe6f2, 0.5, 0.2, { side: THREE.DoubleSide }), 0, 0.03, 0.66));
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2;
      g.add(at(new THREE.ConeGeometry(0.009, 0.05 + (k % 3) * 0.02, 5), cyanM, Math.cos(a) * 0.072, 0.03 + Math.sin(a) * 0.072, 0.76, Math.PI / 2));
    }
    for (let k = 0; k < 4; k++) g.add(at(ring(0.028, 0.007, 14), cyanM, 0, 0.03, 0.2 + k * 0.09));
    g.add(at(ball(0.02), gCyan, 0, 0.03, 0.62));
    grip(g, -0.03, -0.06);
    g.add(at(box(0.03, 0.09, 0.04), dark, 0, -0.04, 0.36));
  } else if (m === 'inflator') {
    // a toy pump: a bellows, a pressure dial, a trumpet
    grip(g, -0.01, -0.04, pink);
    g.add(at(tube(0.034, 0.034, 0.16), pink, 0, 0.055, 0.06), at(tube(0.014, 0.014, 0.08), gold, 0, 0.055, 0.18), at(tube(0.014, 0.05, 0.09, 20, true), std(0xd9a441, 0.95, 0.28, { side: THREE.DoubleSide }), 0, 0.055, 0.26));
    for (let k = 0; k < 4; k++) g.add(at(ring(0.036, 0.008, 18), k % 2 ? white : yellow, 0, 0.055, -0.005 + k * 0.036));
    g.add(at(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 18).rotateX(Math.PI / 2), white, 0, 0.125, -0.02), at(box(0.004, 0.024, 0.003), red, 0.005, 0.13, -0.03, 0, 0, -0.6), at(ball(0.045), std(0xff3b6b, 0, 0.2), 0, 0.12, 0.08));
  } else {
    // three claws round a light
    g.add(at(box(0.08, 0.1, 0.36), purpleM, 0, 0.03, 0.06), at(box(0.085, 0.03, 0.3), gun, 0, 0.09, 0.06), at(box(0.045, 0.08, 0.2), dark, 0, 0.01, -0.2));
    g.add(at(tube(0.06, 0.075, 0.14), gun, 0, 0.04, 0.3), at(ball(0.045), gPurple, 0, 0.04, 0.44), at(ring(0.062, 0.008), gPurple, 0, 0.04, 0.36));
    const claws = new THREE.Group();
    claws.name = 'barrels';
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Group();
      c.add(at(box(0.02, 0.026, 0.2), steel, 0, 0.1, 0.1, -0.35), at(box(0.018, 0.022, 0.12), steel, 0, 0.1, 0.24, 0.5), at(ball(0.012), gPurple, 0, 0.07, 0.295));
      c.rotation.z = (k / 3) * Math.PI * 2;
      claws.add(c);
    }
    claws.position.set(0, 0.04, 0.33);
    g.add(claws);
    grip(g, -0.04, -0.06);
    g.add(at(box(0.034, 0.07, 0.05), dark, 0, -0.03, 0.26));
  }
  return g;
}

/** out of the muzzle, and where the left hand goes */
export const INSANE_MUZZLE: Record<InsaneModel, [number, number, number]> = {
  orbital: [0, 0.06, 0.25], nuke: [0, 0.19, 0.6], shark: [0, 0.12, 0.7], twister: [0, 0.03, 0.7], zeus: [0, 0.06, 0.88], ripper: [0, 0.05, 0.7], hive: [0, 0.14, 0.52], frost: [0, 0.03, 0.76], inflator: [0, 0.055, 0.31], gravity: [0, 0.04, 0.55],
};
export const INSANE_SUPPORT: Record<InsaneModel, [number, number, number]> = {
  orbital: [0, -0.02, 0], nuke: [0, 0.02, 0.3], shark: [0, 0.0, 0.3], twister: [0, 0.26, 0.06], zeus: [0, 0.0, 0.34], ripper: [0, 0.22, 0.1], hive: [0, -0.01, 0.3], frost: [0, -0.02, 0.36], inflator: [0, -0.02, 0], gravity: [0, -0.02, 0.26],
};

export function nukeMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(at(new THREE.SphereGeometry(0.11, 24, 18).scale(1, 1, 1.45), olive), at(tube(0.112, 0.112, 0.03), yellow, 0, 0, 0.04), at(tube(0.05, 0.095, 0.14), olive, 0, 0, -0.17), at(tube(0.022, 0.022, 0.03), gRed, 0, 0, 0.16));
  for (let k = 0; k < 4; k++) {
    const f = new THREE.Group();
    f.add(at(box(0.006, 0.09, 0.11), gun, 0, 0.1, -0.21));
    f.rotation.z = (k / 4) * Math.PI * 2 + 0.4;
    g.add(f);
  }
  g.add(at(ring(0.13, 0.008), gun, 0, 0, -0.24));
  return g;
}

export function sawMesh(r = 0.34): THREE.Group {
  const s = new THREE.Shape(), T = 20;
  for (let k = 0; k < T; k++) {
    const a = (k / T) * Math.PI * 2, b = ((k + 0.72) / T) * Math.PI * 2;
    if (k === 0) s.moveTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
    else s.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
    s.lineTo(Math.cos(b) * r, Math.sin(b) * r);
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * 0.12, 0, Math.PI * 2, true);
  s.holes.push(hole);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, h = new THREE.Path();
    h.absarc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.12, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: r * 0.03, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2), steel));
  g.add(at(new THREE.CylinderGeometry(r * 0.24, r * 0.24, r * 0.05, 20), red, 0, r * 0.015, 0));
  return g;
}

/** a great white, nose +z, about four metres long; returns its jaw and tail to move */
export function sharkMesh(): { group: THREE.Group; jaw: THREE.Object3D; tail: THREE.Object3D } {
  const back = std(0x56697a, 0.05, 0.38), belly = std(0xe8ecee, 0.02, 0.45), gum = std(0xa02834, 0, 0.3), black = std(0x070708, 0.3, 0.08);
  const g = new THREE.Group();
  const prof: [number, number][] = [[0.02, 2.0], [0.16, 1.86], [0.33, 1.5], [0.47, 0.95], [0.52, 0.35], [0.47, -0.35], [0.35, -1.0], [0.2, -1.6], [0.11, -1.95]];
  const geo = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)).reverse(), 30);
  geo.rotateX(Math.PI / 2);
  geo.scale(0.86, 1, 1);
  // countershaded: dark above, white below, a ragged line between
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), A = new THREE.Color(0x56697a), B = new THREE.Color(0xe8ecee), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.smoothstep(p.getY(i) + Math.sin(p.getZ(i) * 5) * 0.03, -0.12, 0.0);
    c.copy(B).lerp(A, k);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.add(new THREE.Mesh(geo, std(0xffffff, 0.05, 0.36, { vertexColors: true })));
  const fin = (pts: [number, number][], t: number, m: THREE.Material) => {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const e = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 2 });
    e.translate(0, 0, -t / 2);
    return new THREE.Mesh(e.rotateY(-Math.PI / 2), m); // (x -> along +z, y up)
  };
  const dorsal = fin([[-0.35, 0], [0.45, 0], [-0.1, 0.72], [-0.28, 0.74]], 0.03, back);
  dorsal.position.set(0, 0.46, 0.1);
  g.add(dorsal);
  for (const s of [-1, 1]) {
    const f = fin([[-0.3, 0], [0.35, 0], [-0.25, 0.95], [-0.42, 0.95]], 0.03, back);
    f.position.set(s * 0.38, -0.18, 0.55);
    f.rotation.z = s * (Math.PI / 2 + 0.35);
    g.add(f, at(ball(0.045), black, s * 0.265, 0.13, 1.42));
    for (let k = 0; k < 5; k++) g.add(at(box(0.012, 0.26 - k * 0.012, 0.014), black, s * (0.425 - k * 0.0015), 0.0, 1.02 - k * 0.075, 0.1, 0, 0));
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0, -1.85);
  tail.add(fin([[0.12, -0.05], [0.12, 0.08], [-0.55, 0.85], [-0.7, 0.86], [-0.28, 0.08], [-0.52, -0.5], [-0.4, -0.52]], 0.03, back));
  g.add(tail);
  // the mouth: a dark gape, gums, two rows of teeth, the jaw hung open
  g.add(at(new THREE.SphereGeometry(0.27, 18, 12).scale(0.95, 0.5, 1.1), gum, 0, -0.2, 1.42));
  const teeth = (up: number, parent: THREE.Object3D, y: number, z: number, R: number) => {
    for (let k = 0; k < 13; k++) {
      const a = (k / 12 - 0.5) * 2.3;
      parent.add(at(new THREE.ConeGeometry(0.024, 0.085, 4), white, Math.sin(a) * R, y, z + Math.cos(a) * R, up > 0 ? 0 : Math.PI));
    }
  };
  teeth(-1, g, -0.17, 1.38, 0.28);
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.2, 1.16);
  jaw.add(at(new THREE.SphereGeometry(0.31, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.9, 0.5, 1.15), belly, 0, -0.04, 0.18));
  teeth(1, jaw, 0.0, 0.16, 0.27);
  jaw.rotation.x = 0.5;
  g.add(jaw);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
    o.frustumCulled = false;
  });
  return { group: g, jaw, tail };
}

const beeBody = std(0xf2f4f6, 0.3, 0.35);
export function microMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(at(tube(0.04, 0.04, 0.3, 8), beeBody), at(new THREE.ConeGeometry(0.04, 0.1, 8).rotateX(Math.PI / 2), yellow, 0, 0, 0.2), at(ball(0.035), gAmber, 0, 0, -0.16));
  return g;
}

/** ice grown round somebody's feet and up their legs */
const iceMat = std(0xcfeeff, 0, 0.05, { transparent: true, opacity: 0.55, envMapIntensity: 1.8, depthWrite: false });
let iceGeo: THREE.BufferGeometry | null = null;
export function iceMesh(): THREE.Mesh {
  if (!iceGeo) {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + (k % 3) * 0.2, h = 0.45 + ((k * 37) % 10) * 0.09;
      const c = new THREE.ConeGeometry(0.13 + (k % 3) * 0.03, h, 5).toNonIndexed();
      c.translate(0, h / 2, 0).rotateX(0.28 + (k % 4) * 0.06).rotateY(a).translate(Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2);
      parts.push(c);
    }
    const n = parts.reduce((s, q) => s + q.attributes.position.count, 0), pos = new Float32Array(n * 3);
    let o = 0;
    for (const q of parts) {
      pos.set(q.attributes.position.array as Float32Array, o);
      o += q.attributes.position.count * 3;
    }
    iceGeo = new THREE.BufferGeometry();
    iceGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    iceGeo.computeVertexNormals();
  }
  return new THREE.Mesh(iceGeo, iceMat);
}
export const iceMaterial = iceMat;
