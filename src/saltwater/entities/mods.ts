import * as THREE from 'three';
import type { Vehicle } from './vehicle';
import { CAR_SPECS } from './vehicle';

/**
 * What the garage can do to a car (game/garage.ts is the shop): paint jobs (drawn by CAR_SKIN in the car's own shader),
 * wheels, height, neon, glass, wings, things on the roof, and what is under the bonnet. Everything is an index into the
 * lists here, so a car's whole dress is one small object that saves as it is.
 */

export interface Mods {
  paint: number;
  second: number;
  finish: number;
  livery: number;
  rims: number;
  size: number;
  height: number;
  neon: number;
  tint: number;
  wing: number;
  hood: number;
  roof: number;
  engine: number;
  tyres: number;
  armour: number;
  nitro: number;
  hydro: number;
}
export interface Choice {
  name: string;
  /** (cars are paid for in cash: looks are free) */
  cost?: number;
  hex?: number;
}

export const COLOURS: Choice[] = [
  ['Jet Black', 0x08080a], ['Graphite', 0x2f3338], ['Silver', 0xa9aeb5], ['White', 0xf4f4f2], ['Blood Red', 0x9c0b16], ['Race Red', 0xe0182a], ['Ember', 0xff5a1f], ['Tangerine', 0xff9412], ['Taxi', 0xffc400], ['Acid', 0xc8ff1a],
  ['Slime', 0x39d353], ['British Green', 0x0c4a2c], ['Mint', 0x8ff0c8], ['Teal', 0x0f9ba8], ['Sky', 0x52b8ff], ['Electric', 0x1463ff], ['Midnight', 0x101a52], ['Violet', 0x7a2cff], ['Hot Pink', 0xff2f92], ['Bubblegum', 0xffa3cf], ['Rose Gold', 0xd98a7a], ['Gold', 0xd9a020], ['Bronze', 0x7c4a1e], ['Sand', 0xcbb489],
].map(([name, hex]) => ({ name: name as string, hex: hex as number }));
const C = (name: string, cost = 0, hex?: number): Choice => ({ name, cost, hex });

export const PARTS = {
  finish: [C('Gloss'), C('Matte'), C('Metal flake'), C('Chrome'), C('Pearl'), C('Chameleon'), C('Rainbow')],
  livery: [C('None'), C('Racing stripes'), C('Flames'), C('Two-tone'), C('Checkers'), C('Camo'), C('Tiger'), C('Lightning')],
  rims: [C('Factory'), C('Black', 0, 0x0c0c0e), C('Gold', 0, 0xd9a020), C('Bronze', 0, 0x8a5426), C('White', 0, 0xf4f4f2), C('Red', 0, 0xd0142a), C('Electric', 0, 0x1463ff), C('Pink', 0, 0xff2f92), C('Glow blue', 0, 0x30b8ff), C('Glow green', 0, 0x40ff70), C('Glow pink', 0, 0xff40b0), C('Glow orange', 0, 0xff8a1c)],
  size: [C('Factory'), C('Big'), C('Huge'), C('Monster')],
  height: [C('Slammed'), C('Lowered'), C('Factory'), C('Raised'), C('Sky high')],
  neon: [C('Off'), C('Ice', 0, 0x38c6ff), C('Pink', 0, 0xff2fa0), C('Purple', 0, 0x8a3cff), C('Green', 0, 0x35ff66), C('Red', 0, 0xff2018), C('Orange', 0, 0xff8a10), C('White', 0, 0xe8f2ff), C('Rainbow')],
  tint: [C('Factory'), C('Limo black', 0, 0x010102), C('Blood', 0, 0x6a0008), C('Ocean', 0, 0x003a8c), C('Toxic', 0, 0x0c6a10), C('Purple', 0, 0x3c0a80), C('Gold mirror', 0, 0xb07810)],
  wing: [C('None'), C('Ducktail'), C('GT wing'), C('Drag wing'), C('Shark fin')],
  hood: [C('Stock'), C('Scoop'), C('Blower'), C('Bull horns')],
  roof: [C('Nothing'), C('Light bar'), C('Taxi sign'), C('Rubber duck'), C('Giant burger'), C('Minigun', 4000), C('Rocket pods', 7500)],
  engine: [C('Stock'), C('Stage 1', 800), C('Stage 2', 2500), C('Stage 3', 6000), C('Jet fuel', 15000)],
  tyres: [C('Street'), C('Sport', 600), C('Slicks', 2000), C('Drift', 600)],
  armour: [C('None'), C('Plates', 1500), C('Heavy', 4000), C('Tank', 12000)],
  nitro: [C('None'), C('Fitted', 1200), C('Twin bottles', 3500)],
  hydro: [C('None'), C('Fitted', 900)],
} satisfies Record<string, Choice[]>;
export type PartId = keyof typeof PARTS;

export const stockMods = (paint = 5): Mods => ({ paint, second: 0, finish: 0, livery: 0, rims: 0, size: 0, height: 2, neon: 0, tint: 0, wing: 0, hood: 0, roof: 0, engine: 0, tyres: 0, armour: 0, nitro: 0, hydro: 0 });
/** the colour on the list nearest the one it has */
export function nearestColour(c: THREE.Color) {
  let best = 0, bd = Infinity;
  COLOURS.forEach((o, i) => {
    const q = new THREE.Color(o.hex!), d = (q.r - c.r) ** 2 + (q.g - c.g) ** 2 + (q.b - c.b) ** 2;
    if (d < bd) (bd = d), (best = i);
  });
  return best;
}

// ------------------------------------------------------------------------------------------ made once
const std = (color: number, metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const black = std(0x0e0f11, 0.3, 0.42), steel = std(0xc4c8ce, 1, 0.22), duckY = std(0xffc81e, 0, 0.35), beak = std(0xff6a13, 0, 0.4), bone = std(0xe9dcc0, 0, 0.5), bun = std(0xc9803a, 0, 0.6), patty = std(0x4a2614, 0, 0.8), leaf = std(0x4fb531, 0, 0.55), cheese = std(0xffb81c, 0, 0.45), tomato = std(0xd02a1e, 0, 0.35), olive = std(0x3f4733, 0.4, 0.55);
const lampOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.7, 2), toneMapped: false }), taxiOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.25, 0.15) });
const wheels = new Map<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
/** the wheel with its spokes and lip another colour (lit from inside, for the glowing ones) */
function rimmed(g: THREE.BufferGeometry, k: number): THREE.BufferGeometry {
  if (!k) return g;
  let m = wheels.get(g);
  if (!m) wheels.set(g, (m = new Map()));
  let out = m.get(k);
  if (!out) {
    const hex = PARTS.rims[k].hex!, glows = k >= 8;
    out = g.clone();
    const col = out.attributes.color as THREE.BufferAttribute, mat = out.attributes.aMat as THREE.BufferAttribute;
    for (let i = 0; i < mat.count; i++) {
      const metal = mat.getY(i);
      if (metal !== 204 && metal !== 255 && metal !== 153) continue;
      col.setXYZ(i, ((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
      if (glows && metal !== 153) mat.setXYZW(i, 0, 0, 4, 0);
      else if (k === 1 || k === 4) mat.setXYZW(i, 0, 30, 16, 0);
    }
    m.set(k, out);
  }
  return out;
}
const glasses = new Map<number, THREE.Material>();
function glass(base: THREE.Material, k: number) {
  if (!k) return base;
  let g = glasses.get(k);
  if (!g) {
    const m = base.clone() as THREE.MeshPhysicalMaterial;
    m.color.set(PARTS.tint[k].hex!);
    m.opacity = k === 6 ? 0.94 : k === 1 ? 0.97 : 0.86;
    if (k === 6) (m.metalness = 0.9), (m.roughness = 0.08);
    glasses.set(k, (g = m));
  }
  return g;
}
let neonTex: THREE.Texture | null = null;
function neonMap() {
  if (neonTex) return neonTex;
  const W = 64, H = 128, d = new Uint8Array(W * H * 4);
  const s = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // bright along the sills, spilling out past them
      const u = Math.abs((x + 0.5) / W - 0.5) * 2, v = Math.abs((y + 0.5) / H - 0.5) * 2;
      const e = Math.max(0, 1 - Math.hypot(Math.max(0, u - 0.5) / 0.5, Math.max(0, v - 0.66) / 0.34));
      const k = e * e * (0.55 + 0.45 * Math.max(s(0.2, 0.52, u), s(0.4, 0.68, v)));
      d.set([255, 255, 255, 255 * k], (y * W + x) * 4);
    }
  neonTex = new THREE.DataTexture(d, W, H);
  neonTex.magFilter = neonTex.minFilter = THREE.LinearFilter;
  neonTex.needsUpdate = true;
  return neonTex;
}

const at = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  return m;
};
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const rod = (r: number, l: number, s = 14) => new THREE.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2);

/** how high the bodywork is at (x, z) in the car's own frame (nose +z) */
function heights(v: Vehicle) {
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(0, -1, 0);
  const meshes = [new THREE.Mesh(v.hi.body), ...(v.hi.glass ? [new THREE.Mesh(v.hi.glass)] : [])];
  return (x: number, z: number, or = 0.8) => {
    ray.set(o.set(x, 6, z), d);
    const h = ray.intersectObjects(meshes, false);
    return h.length ? h[0].point.y : or;
  };
}

// ------------------------------------------------------------------------------------------ dressing a car
/** put a whole set of mods on a car (and take off whatever it had) */
export function dress(v: Vehicle, m: Mods) {
  v.mods = { ...m };
  const base = CAR_SPECS[v.type], car = v.baseMeta;
  // ---- paint
  const u = v.mat.userData.kit;
  v.paint.set(COLOURS[m.paint].hex!);
  if (!v.destroyed) (u.uPaint.value as THREE.Color).copy(v.paint);
  (u.uPaint2.value as THREE.Color).set(COLOURS[m.second].hex!);
  (u.uFinish.value as THREE.Vector4).set(m.finish, m.livery, v.halfL, car.H);
  // ---- wheels: bigger ones lift it
  const k = [1, 1.14, 1.32, 1.75][m.size];
  v.meta = { ...car, wr: car.wr * k };
  v.kit0 ??= { hi: v.hi.wheel, lo: v.lo?.wheel ?? null, glass: v.glassMesh?.material as THREE.Material };
  v.hi.wheel = rimmed(v.kit0.hi, m.rims);
  if (v.lo && v.kit0.lo) v.lo.wheel = rimmed(v.kit0.lo, m.rims);
  for (const s of v.spins) {
    s.geometry = v.far && v.lo ? v.lo.wheel : v.hi.wheel;
    s.scale.set(k > 1.5 ? 1.5 : k > 1.2 ? 1.12 : 1, k, k);
  }
  v.ride = [-0.075, -0.04, 0, 0.13, 0.42][m.height] + [0, 0.02, 0.12, 0.46][m.size] * (car.wr > 0.6 ? 0.4 : 1);
  // ---- glass
  if (v.glassMesh) v.glassMesh.material = glass(v.kit0.glass, m.tint);
  // ---- under the bonnet
  const e = [0, 1, 2, 3, 4][m.engine], t = m.tyres;
  v.spec = {
    ...base,
    accel: base.accel * [1, 1.18, 1.38, 1.65, 2.3][e],
    vmax: base.vmax * [1, 1.08, 1.17, 1.28, 1.5][e],
    grip: base.grip * [1, 1.14, 1.32, 0.95][t],
    drifty: t === 3 ? Math.max(1.75, base.drifty ?? 1) : t === 2 ? Math.min(0.9, base.drifty ?? 1) : base.drifty,
    mass: base.mass * [1, 1.1, 1.3, 2.4][m.armour],
  };
  v.hitK = [1, 0.5, 0.2, 0.04][m.armour];
  // ---- bolted on
  v.bits?.removeFromParent();
  v.under?.removeFromParent();
  v.moving.length = 0;
  v.gun = null;
  const bits = (v.bits = new THREE.Group());
  v.body.add(bits);
  const h = m.wing || m.hood || m.roof ? heights(v) : () => 1;
  const L = v.halfL, W = v.halfW;
  if (m.wing) wing(bits, m.wing, h, L, W);
  if (m.hood) hood(bits, m.hood, h, L, W, v);
  if (m.roof) roof(bits, m.roof, h, L, W, v);
  if (m.neon) {
    const mat = new THREE.MeshBasicMaterial({ map: neonMap(), color: PARTS.neon[m.neon].hex ?? 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat);
    p.scale.set(W * 4.1, 1, L * 3.0);
    p.position.y = 0.05;
    p.renderOrder = 2;
    v.under = p;
    v.group.add(p);
    const own = mat.color.clone();
    let tt = 0;
    v.moving.push((dt) => {
      tt += dt;
      p.visible = !v.airborne && !v.tumble && v.sinking === 0;
      if (m.neon === 8) mat.color.setHSL((tt * 0.22) % 1, 1, 0.55);
      else mat.color.copy(own);
      mat.color.multiplyScalar(v.lights ? 2.2 : 1.25);
    });
  }
}

function wing(g: THREE.Group, k: number, h: (x: number, z: number, or?: number) => number, L: number, W: number) {
  const z = -L + 0.26, y = h(0, z);
  if (k === 1) g.add(at(box(W * 1.62, 0.035, 0.26), black, 0, y + 0.07, z - 0.02, 0.42));
  else if (k === 2 || k === 3) {
    const up = k === 2 ? 0.34 : 0.72, w = k === 2 ? W * 1.86 : W * 2.05, d = k === 2 ? 0.3 : 0.5;
    const zz = k === 2 ? z : z - 0.24;
    for (const s of [-1, 1]) {
      const yb = h(s * W * 0.5, z);
      g.add(at(box(0.03, up + 0.06, 0.16), black, s * W * 0.5, yb + up / 2, (z + zz) / 2, k === 3 ? 0.3 : 0), at(box(0.022, k === 2 ? 0.2 : 0.42, d + 0.12), black, (s * w) / 2, y + up + 0.02, zz));
    }
    g.add(at(box(w, 0.032, d), black, 0, y + up, zz, 0.12));
    if (k === 3) g.add(at(box(w, 0.028, d * 0.5), black, 0, y + up + 0.2, zz - 0.2, 0.4));
  } else {
    const s = new THREE.Shape();
    s.moveTo(0.5, 0);
    s.quadraticCurveTo(0.1, 0.3, -0.35, 0.62);
    s.quadraticCurveTo(-0.22, 0.25, -0.4, 0);
    const f = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }).translate(0, 0, -0.02).rotateY(-Math.PI / 2);
    const zz = -L * 0.28;
    g.add(at(f, black, 0, h(0, zz) - 0.05, zz));
  }
}

function hood(g: THREE.Group, k: number, h: (x: number, z: number, or?: number) => number, L: number, W: number, v: Vehicle) {
  const z = L * 0.62, y = h(0, z);
  if (k === 1) {
    g.add(at(box(0.5, 0.1, 0.62), black, 0, y + 0.05, z, 0.06), at(box(0.42, 0.06, 0.03), std(0x020202, 0, 0.9), 0, y + 0.065, z + 0.31));
  } else if (k === 2) {
    // a blower through the bonnet, its belt going round, butterflies on top
    const b = new THREE.Group();
    b.position.set(0, y, z);
    b.add(at(box(0.36, 0.2, 0.5), steel, 0, 0.1, 0), at(box(0.3, 0.16, 0.36), black, 0, 0.28, -0.02));
    for (let i = 0; i < 6; i++) b.add(at(box(0.375, 0.012, 0.02), black, 0, 0.14, -0.2 + i * 0.08));
    const flaps: THREE.Mesh[] = [];
    for (const x of [-0.09, 0, 0.09]) {
      const f = at(new THREE.CircleGeometry(0.042, 14), beak, x, 0.29, 0.165);
      b.add(f);
      flaps.push(f);
    }
    const p1 = at(rod(0.09, 0.05, 20), steel, 0, 0.14, 0.29), p2 = at(rod(0.055, 0.05, 18), steel, 0, -0.04, 0.29);
    b.add(p1, p2, at(box(0.16, 0.2, 0.03), black, 0, 0.05, 0.29));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.add(at(rod(0.024, 0.22, 10), steel, s * 0.27, 0.06, -0.18 + i * 0.12, 0, s * 1.1, 0));
    g.add(b);
    let t = 0;
    v.moving.push((dt) => {
      t += dt * (8 + v.drive.rpm * 50);
      p1.rotation.z = t;
      p2.rotation.z = t * 1.6;
      for (const f of flaps) f.rotation.x = -v.throttle * 1.2;
      b.position.y = y + Math.sin(t * 2.3) * 0.004 * (0.5 + v.drive.rpm);
    });
  } else {
    const zz = L - 0.28, yy = h(0, zz);
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.1, 0, 0), new THREE.Vector3(s * 0.5, 0.03, 0.06), new THREE.Vector3(s * 0.85, 0.16, 0.12), new THREE.Vector3(s * 0.96, 0.46, 0.2)]);
      const geo = new THREE.TubeGeometry(c, 22, 0.06, 10), p = geo.attributes.position, q = new THREE.Vector3(), o = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const tt = Math.floor(i / 11) / 22;
        c.getPointAt(Math.min(1, tt), o);
        q.fromBufferAttribute(p, i).sub(o).multiplyScalar(1 - tt * 0.93).add(o);
        p.setXYZ(i, q.x, q.y, q.z);
      }
      geo.computeVertexNormals();
      g.add(at(geo, bone, 0, yy + 0.06, zz));
    }
    g.add(at(rod(0.075, 0.1), black, 0, yy + 0.06, zz, 0, Math.PI / 2));
    void W;
  }
}

function roof(g: THREE.Group, k: number, h: (x: number, z: number, or?: number) => number, L: number, W: number, v: Vehicle) {
  // the highest part of the roof
  let z = 0, y = 0;
  for (let i = -8; i <= 6; i++) {
    const zz = (i / 10) * L, yy = h(0, zz, 0);
    if (yy > y + 0.015) (y = yy), (z = zz);
  }
  const top = new THREE.Group();
  top.position.set(0, y, z);
  g.add(top);
  if (k === 1) {
    top.add(at(box(W * 1.3, 0.05, 0.09), black, 0, 0.09, 0.1));
    for (let i = 0; i < 6; i++) top.add(at(rod(0.062, 0.07, 16), black, (i - 2.5) * W * 0.24, 0.13, 0.13), at(new THREE.CircleGeometry(0.052, 16), lampOn, (i - 2.5) * W * 0.24, 0.13, 0.168));
    for (const s of [-1, 1]) top.add(at(box(0.03, 0.1, 0.05), black, s * W * 0.55, 0.04, 0.1));
  } else if (k === 2) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 80;
    const x = c.getContext('2d')!;
    x.fillStyle = '#ffc400';
    x.fillRect(0, 0, 256, 80);
    x.fillStyle = '#111';
    x.font = '900 62px Arial Black, Arial';
    x.textAlign = 'center';
    x.fillText('TAXI', 128, 62);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5) });
    top.add(at(box(0.72, 0.22, 0.2), taxiOn, 0, 0.13, 0), at(new THREE.PlaneGeometry(0.7, 0.2), face, 0, 0.13, 0.102), at(new THREE.PlaneGeometry(0.7, 0.2), face, 0, 0.13, -0.102, 0, Math.PI));
  } else if (k === 3) {
    const d = new THREE.Group();
    const S = (r: number, mat: THREE.Material, x: number, yy: number, zz: number, sx = 1, sy = 1, sz = 1) => {
      const m = at(new THREE.SphereGeometry(r, 26, 18), mat, x, yy, zz);
      m.scale.set(sx, sy, sz);
      return m;
    };
    d.add(S(0.46, duckY, 0, 0.36, -0.05, 0.92, 0.78, 1.2), S(0.29, duckY, 0, 0.9, 0.26), S(0.15, beak, 0, 0.86, 0.55, 1.15, 0.4, 1), S(0.24, duckY, 0, 0.5, -0.55, 0.7, 0.55, 0.9));
    for (const s of [-1, 1]) d.add(S(0.045, black, s * 0.14, 0.98, 0.49), S(0.26, duckY, s * 0.4, 0.42, -0.1, 0.34, 0.6, 1.1));
    top.add(d);
    let a = 0, av = 0;
    v.moving.push((dt) => {
      // it wobbles when you brake
      const to = THREE.MathUtils.clamp(-v.drive.ax * 0.02, -0.35, 0.35);
      av += ((to - a) * 60 - av * 4) * Math.min(dt, 0.04);
      a += av * Math.min(dt, 0.04);
      d.rotation.x = a;
      d.rotation.z = THREE.MathUtils.clamp(v.drive.ay * 0.012, -0.25, 0.25);
    });
  } else if (k === 4) {
    const r = Math.min(0.72, W * 0.86);
    const disc = (rr: number, t: number, m: THREE.Material, yy: number) => at(new THREE.CylinderGeometry(rr, rr, t, 36), m, 0, yy, 0);
    top.add(disc(r, 0.14, bun, 0.09), disc(r * 1.04, 0.05, leaf, 0.185), disc(r * 1.02, 0.12, patty, 0.27), at(box(r * 1.75, 0.02, r * 1.75), cheese, 0, 0.34, 0, 0, 0.5), disc(r * 0.94, 0.05, tomato, 0.375), at(new THREE.SphereGeometry(r, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), bun, 0, 0.4, 0));
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, e = 0.15 + (i / 26) * 0.95;
      top.add(at(new THREE.SphereGeometry(0.02, 6, 5).scale(1, 0.6, 1.6), bone, Math.sin(e) * Math.cos(a) * r, 0.4 + Math.cos(e) * r * 0.555, Math.sin(e) * Math.sin(a) * r, 0, a));
    }
  } else {
    // a turret: it turns to wherever you look
    const yaw = new THREE.Group(), pitch = new THREE.Group();
    top.add(at(new THREE.CylinderGeometry(0.24, 0.28, 0.1, 24), black, 0, 0.05, 0), yaw);
    yaw.position.y = 0.1;
    yaw.add(at(box(0.07, 0.26, 0.16), olive, -0.16, 0.12, 0), at(box(0.07, 0.26, 0.16), olive, 0.16, 0.12, 0), pitch);
    pitch.position.y = 0.24;
    const muzzles: THREE.Vector3[] = [];
    let spin: THREE.Group | null = null;
    if (k === 5) {
      spin = new THREE.Group();
      for (let i = 0; i < 6; i++) spin.add(at(rod(0.019, 0.95, 8), steel, Math.cos((i / 6) * 6.283) * 0.055, Math.sin((i / 6) * 6.283) * 0.055, 0.55));
      for (const zz of [0.3, 0.98]) spin.add(at(rod(0.085, 0.04, 18), black, 0, 0, zz));
      pitch.add(at(box(0.22, 0.2, 0.42), olive, 0, 0, -0.06), spin, at(box(0.2, 0.2, 0.24), black, 0.26, 0.02, -0.04));
      muzzles.push(new THREE.Vector3(0, 0, 1.08));
    } else
      for (const s of [-1, 1]) {
        pitch.add(at(box(0.34, 0.34, 0.8), olive, s * 0.36, 0.02, 0.05));
        for (let i = 0; i < 4; i++) {
          const x = s * 0.36 + (i % 2 ? 0.08 : -0.08), yy = 0.02 + (i < 2 ? 0.08 : -0.08);
          pitch.add(at(rod(0.062, 0.05, 14), black, x, yy, 0.45), at(new THREE.ConeGeometry(0.045, 0.1, 12).rotateX(Math.PI / 2), beak, x, yy, 0.46));
          muzzles.push(new THREE.Vector3(x, yy, 0.6));
        }
      }
    v.gun = { kind: k === 5 ? 'minigun' : 'rpg', yaw, pitch, muzzles, next: 0, spin, spinV: 0 };
  }
}
