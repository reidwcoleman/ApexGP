import * as THREE from 'three';
import type { Spec, WeaponId } from './arsenal';

/**
 * What can be done to a gun at the bench: muzzle, sight, magazine, under the barrel, the barrel itself, what it is
 * loaded with, and its colour. Every one changes how the gun really behaves (tuned(): the numbers arsenal.ts shoots
 * with) and, where it would show, what it looks like (dressGun()).
 */
export type Part = 'muzzle' | 'sight' | 'mag' | 'under' | 'barrel' | 'rounds' | 'finish';
export type GunMods = Partial<Record<Part, string>>;
export interface Option {
  id: string;
  name: string;
  /** what it costs on a $2,000 gun; dearer guns, dearer parts */
  cost: number;
  blurb: string;
  fits?(id: WeaponId, s: Spec): boolean;
  hex?: number;
  metal?: number;
  rough?: number;
}

const BREAK: WeaponId[] = ['revolver', 'sawnoff', 'dbarrel'];
const long = (_: WeaponId, s: Spec) => s.hold !== 'pistol';
const scoped = (id: WeaponId) => id === 'sniper' || id === 'heavysniper' || id === 'battle';
const boxFed = (id: WeaponId) => !BREAK.includes(id);

export const GUN_PARTS: Record<Part, { name: string; stock: string; options: Option[] }> = {
  muzzle: {
    name: 'Muzzle', stock: 'Bare',
    options: [
      { id: 'quiet', name: 'Suppressor', cost: 900, blurb: 'Hardly anyone hears it. A little less punch.', fits: boxFed },
      { id: 'comp', name: 'Compensator', cost: 450, blurb: 'Kicks a third less.', fits: boxFed },
    ],
  },
  sight: {
    name: 'Sight', stock: 'Factory',
    options: [
      { id: 'dot', name: 'Red dot', cost: 400, blurb: 'Tighter when you aim.', fits: (id) => !scoped(id) },
      { id: 'x4', name: '4x scope', cost: 1100, blurb: 'See who you are shooting at.', fits: (id, s) => long(id, s) && !scoped(id) && s.pellets === 1 },
      { id: 'x12', name: 'Long scope', cost: 1800, blurb: 'Twice as close.', fits: scoped },
    ],
  },
  mag: {
    name: 'Magazine', stock: 'Standard',
    options: [
      { id: 'ext', name: 'Extended', cost: 500, blurb: 'Half as many rounds again.', fits: boxFed },
      { id: 'drum', name: 'Drum', cost: 1500, blurb: 'Two and a half times the rounds, slower to change.', fits: (id, s) => boxFed(id) && s.auto && id !== 'lmg' && id !== 'tommy' },
      { id: 'fast', name: 'Quick release', cost: 600, blurb: 'Reloads a third faster.' },
    ],
  },
  under: {
    name: 'Under the barrel', stock: 'Nothing',
    options: [
      { id: 'grip', name: 'Foregrip', cost: 450, blurb: 'Steadier from the hip, and on full auto.', fits: long },
      { id: 'laser', name: 'Laser', cost: 700, blurb: 'Half the spread from the hip.' },
    ],
  },
  barrel: {
    name: 'Barrel', stock: 'Factory',
    options: [
      { id: 'heavy', name: 'Heavy barrel', cost: 1200, blurb: 'Hits harder, reaches further, kicks more.' },
      { id: 'match', name: 'Match barrel', cost: 1300, blurb: 'Goes where you point it.' },
    ],
  },
  rounds: {
    name: 'Loaded with', stock: 'Ball',
    options: [
      { id: 'hollow', name: 'Hollow point', cost: 800, blurb: 'Worse for people, useless on cars.' },
      { id: 'ap', name: 'Armour piercing', cost: 1400, blurb: 'Goes through one more of anything, and cars hate it.' },
    ],
  },
  finish: {
    name: 'Finish', stock: 'Factory',
    options: [
      { id: 'black', name: 'Black', cost: 150, blurb: '', hex: 0x17181a, metal: 0.4, rough: 0.6 },
      { id: 'sand', name: 'Sand', cost: 150, blurb: '', hex: 0xb79a6a, metal: 0.1, rough: 0.75 },
      { id: 'olive', name: 'Olive', cost: 150, blurb: '', hex: 0x5a6340, metal: 0.1, rough: 0.75 },
      { id: 'coral', name: 'Coral', cost: 300, blurb: '', hex: 0xff5f6d, metal: 0.2, rough: 0.45 },
      { id: 'sea', name: 'Sea glass', cost: 300, blurb: '', hex: 0x38c9b4, metal: 0.25, rough: 0.4 },
      { id: 'violet', name: 'Violet', cost: 300, blurb: '', hex: 0x7a4be0, metal: 0.3, rough: 0.4 },
      { id: 'chrome', name: 'Chrome', cost: 900, blurb: '', hex: 0xe6e9ee, metal: 1, rough: 0.16 },
      { id: 'gold', name: 'Gold', cost: 2500, blurb: '', hex: 0xd79a35, metal: 1, rough: 0.3 },
    ],
  },
};
export const PART_ORDER = Object.keys(GUN_PARTS) as Part[];

/** can anything be done to this one at all (an ordinary gun that fires bullets) */
export const canMod = (s: Spec) => s.fire === 'hit' && s.slot < 6;
export const optionsFor = (p: Part, id: WeaponId, s: Spec) => (canMod(s) ? GUN_PARTS[p].options.filter((o) => !o.fits || o.fits(id, s)) : []);

/** the gun as it shoots with these on it */
export function tuned(id: WeaponId, s: Spec, m: GunMods | undefined): Spec {
  if (!m || !canMod(s)) return s;
  const has = (p: Part, o: string) => m[p] === o && optionsFor(p, id, s).some((q) => q.id === o);
  const t: Spec = { ...s, hip: s.hip ?? 1 };
  if (has('muzzle', 'quiet')) (t.quiet = true), (t.dmg *= 0.92), (t.shake *= 0.6);
  if (has('muzzle', 'comp')) (t.kick *= 0.65), (t.shake *= 0.8);
  if (has('sight', 'dot')) (t.spread *= 0.72), (t.fov = 40);
  if (has('sight', 'x4')) (t.zoom = 17), (t.spread *= 0.6);
  if (has('sight', 'x12')) (t.zoom = (s.zoom ?? 12) * 0.5), (t.spread *= 0.8);
  if (has('mag', 'ext')) t.mag = Math.max(s.mag + 1, Math.round(s.mag * 1.5));
  if (has('mag', 'drum')) (t.mag = Math.round(s.mag * 2.5)), (t.reload *= 1.25), (t.slow = (s.slow ?? 1) * 0.95);
  if (has('mag', 'fast')) t.reload *= 0.65;
  if (has('under', 'grip')) (t.hip! *= 0.68), (t.kick *= 0.8);
  if (has('under', 'laser')) (t.hip! *= 0.5), (t.laser = true);
  if (has('barrel', 'heavy')) (t.dmg *= 1.22), (t.range *= 1.2), (t.kick *= 1.12);
  if (has('barrel', 'match')) (t.spread *= 0.6), (t.range *= 1.3);
  if (has('rounds', 'hollow')) (t.dmg *= 1.25), (t.car *= 0.35);
  if (has('rounds', 'ap')) (t.pierce = (s.pierce ?? 0) + 1), (t.car *= 1.9), (t.crew = Math.min(1, s.crew * 1.6));
  return t;
}

// ------------------------------------------------------------------------------------------ how it looks
const steel = new THREE.MeshStandardMaterial({ color: 0x1c1d20, metalness: 0.55, roughness: 0.5 });
const dull = new THREE.MeshStandardMaterial({ color: 0x26282b, metalness: 0.2, roughness: 0.7 });
const glass = new THREE.MeshStandardMaterial({ color: 0x3a1114, metalness: 0.6, roughness: 0.1, emissive: 0xff2418, emissiveIntensity: 0.35 });
const lens = new THREE.MeshStandardMaterial({ color: 0x17324a, metalness: 0.8, roughness: 0.08 });
const red = new THREE.MeshStandardMaterial({ color: 0xff2a1c, emissive: 0xff2a1c, emissiveIntensity: 2.5 });
const beamMat = new THREE.MeshBasicMaterial({ color: 0xff3322, transparent: true, opacity: 0.45, vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending });

const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, name = '') => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.name = name;
  g.add(m);
  return m;
};
const tube = (r: number, l: number, r2 = r, n = 16) => new THREE.CylinderGeometry(r2, r, l, n).rotateX(Math.PI / 2);

/** how far the muzzle has moved out with what is screwed onto it (in the gun's own frame) */
export const muzzleLength = (id: WeaponId, s: Spec, m: GunMods | undefined) =>
  !m || !canMod(s) || !boxFed(id) ? 0 : m.muzzle === 'quiet' ? (s.hold === 'pistol' ? 0.15 : 0.2) : m.muzzle === 'comp' ? 0.055 : 0;

/** put the parts on: `gun` is the model in its own frame (+z out of the muzzle, +y up, the grip at the origin) */
export function dressGun(gun: THREE.Group, id: WeaponId, s: Spec, m: GunMods, muzzle: [number, number, number], support: [number, number, number]) {
  if (!canMod(s)) return;
  const ok = (p: Part) => (m[p] && optionsFor(p, id, s).some((o) => o.id === m[p]) ? m[p]! : '');
  // ---- colour: the metal and the furniture, not the glass
  const fin = GUN_PARTS.finish.options.find((o) => o.id === ok('finish'));
  if (fin) {
    const seen = new Map<THREE.Material, THREE.Material>();
    gun.traverse((o) => {
      const q = o as THREE.Mesh;
      if (!q.isMesh || /lens/.test(q.name)) return;
      const swap = (mat: THREE.Material) => {
        let c = seen.get(mat) as THREE.MeshStandardMaterial | undefined;
        if (!c) {
          c = mat.clone() as THREE.MeshStandardMaterial;
          c.color?.set(fin.hex!);
          c.map = null;
          c.metalnessMap = c.roughnessMap = null;
          c.metalness = fin.metal!;
          c.roughness = fin.rough!;
          c.envMapIntensity = 1;
          seen.set(mat, c);
        }
        return c;
      };
      q.material = Array.isArray(q.material) ? q.material.map(swap) : swap(q.material);
    });
  }
  // ---- where things bolt on: the top and the underside of this very gun, felt for with a ray
  gun.updateMatrixWorld(true);
  const inv = gun.matrixWorld.clone().invert(), ray = new THREE.Raycaster();
  const feel = (z: number, up: boolean, dflt: number) => {
    let y = NaN;
    for (const dx of [0, 0.006, -0.006, 0.012]) {
      const o = new THREE.Vector3(dx, up ? 0.6 : -0.6, z).applyMatrix4(gun.matrixWorld), d = new THREE.Vector3(0, up ? -1 : 1, 0).transformDirection(gun.matrixWorld);
      ray.set(o, d);
      const h = ray.intersectObject(gun, true)[0];
      if (!h) continue;
      const v = h.point.clone().applyMatrix4(inv).y;
      if (isNaN(y) || (up ? v > y : v < y)) y = v;
    }
    return isNaN(y) ? dflt : y;
  };
  const [mx, my, mz] = muzzle, pistol = s.hold === 'pistol', bits = new THREE.Group();
  bits.name = 'bits';
  const mu = ok('muzzle');
  if (mu === 'quiet') {
    const L = muzzleLength(id, s, m), r = s.pellets > 1 ? 0.026 : pistol ? 0.0165 : 0.0205;
    put(bits, tube(r, L), dull, mx, my, mz + L / 2 - 0.004);
    put(bits, tube(r * 0.96, 0.014, r * 0.72), steel, mx, my, mz + L + 0.002);
    put(bits, tube(r * 1.05, 0.02), steel, mx, my, mz + 0.008);
    put(bits, tube(r * 0.4, 0.004), new THREE.MeshBasicMaterial({ color: 0x050505 }), mx, my, mz + L + 0.0085);
  } else if (mu === 'comp') {
    const r = s.pellets > 1 ? 0.022 : 0.016;
    put(bits, tube(r, 0.06), steel, mx, my, mz + 0.026);
    for (const k of [0.012, 0.026, 0.04]) put(bits, new THREE.BoxGeometry(r * 2.12, r * 0.7, 0.006), new THREE.MeshBasicMaterial({ color: 0x060606 }), mx, my, mz + k);
  }
  // (the scanned rifles have a sight of their own over the grip: ours goes on the rail in front of it)
  const si = ok('sight'), rail = s.model === 'carbine' ? 0.22 : s.model === 'smg' ? 0.16 : 0.09;
  if (si === 'dot') {
    const z = pistol ? 0.0 : rail, y = feel(z, true, my + 0.03), k = pistol ? 0.8 : 1.15;
    put(bits, new THREE.BoxGeometry(0.026 * k, 0.008 * k, 0.05 * k), steel, 0, y + 0.004 * k, z);
    for (const x of [-0.0125, 0.0125]) put(bits, new THREE.BoxGeometry(0.003 * k, 0.03 * k, 0.01 * k), steel, x * k, y + 0.022 * k, z + 0.014 * k);
    put(bits, new THREE.BoxGeometry(0.028 * k, 0.003 * k, 0.01 * k), steel, 0, y + 0.0375 * k, z + 0.014 * k);
    put(bits, new THREE.BoxGeometry(0.0225 * k, 0.026 * k, 0.0018 * k), glass, 0, y + 0.0225 * k, z + 0.014 * k, 'lens');
  } else if (si === 'x4') {
    const z = rail, y = feel(z, true, my + 0.03) + 0.036;
    put(bits, tube(0.0155, 0.17), steel, 0, y, z);
    put(bits, tube(0.016, 0.05, 0.023), steel, 0, y, z + 0.1);
    put(bits, tube(0.0205, 0.045), steel, 0, y, z - 0.095);
    put(bits, tube(0.0205, 0.002), lens, 0, y, z + 0.1262, 'lens');
    put(bits, new THREE.CylinderGeometry(0.009, 0.009, 0.05, 12), steel, 0, y + 0.006, z);
    for (const k of [-0.045, 0.045]) put(bits, new THREE.BoxGeometry(0.02, 0.034, 0.014), steel, 0, y - 0.02, z + k);
  } else if (si === 'x12') {
    const z = 0.2, y = feel(z - 0.12, true, my + 0.06) - 0.022;
    put(bits, tube(0.02, 0.1, 0.029), steel, 0, y, z + 0.05);
    put(bits, tube(0.029, 0.06), steel, 0, y, z + 0.125);
    put(bits, tube(0.0265, 0.002), lens, 0, y, z + 0.156, 'lens');
  }
  const mg = ok('mag');
  if (mg === 'ext' || mg === 'drum') {
    let mag: THREE.Object3D | null = null;
    gun.traverse((o) => void (/_mag$/.test(o.name) && (mag = o))); // (the scanned guns' magazines are pieces of their own)
    const bx = mag ? new THREE.Box3().setFromObject(mag).applyMatrix4(inv) : null;
    const z = bx ? (bx.min.z + bx.max.z) / 2 : pistol ? -0.03 : 0.15, y = bx ? bx.min.y : feel(z, false, -0.1);
    const w = bx ? Math.max(0.018, (bx.max.x - bx.min.x) * 0.96) : 0.026, d = bx ? Math.max(0.03, (bx.max.z - bx.min.z) * (pistol ? 0.62 : 0.5)) : 0.06, lean = bx ? (pistol ? -0.012 : 0.02) : 0;
    if (mg === 'ext') put(bits, new THREE.BoxGeometry(w, pistol ? 0.05 : 0.07, d), steel, 0, y - (pistol ? 0.018 : 0.024), z + lean).rotation.x = pistol ? 0.16 : -0.14;
    else {
      // (in place of the box: a neck up into the well, the drum under it)
      const R = pistol ? 0.04 : 0.066, hi = bx ? bx.max.y : y + 0.1, at = pistol ? y - R * 0.55 : hi - 0.05 - R, t = pistol ? 0.042 : 0.054;
      if (mag && !pistol) (mag as THREE.Object3D).visible = false;
      if (!pistol) put(bits, new THREE.BoxGeometry(w, 0.1, d), steel, 0, hi - 0.052, z - 0.012);
      put(bits, new THREE.CylinderGeometry(R, R, t, 34).rotateZ(Math.PI / 2), steel, 0, at, z);
      put(bits, new THREE.CylinderGeometry(R * 0.86, R * 0.86, t + 0.006, 34).rotateZ(Math.PI / 2), dull, 0, at, z);
      for (const x of [-1, 1]) for (const k of [0.3, 0.52, 0.74]) put(bits, new THREE.TorusGeometry(R * k, 0.0012, 5, 30).rotateY(Math.PI / 2), steel, x * (t / 2 + 0.0034), at, z);
      put(bits, new THREE.CylinderGeometry(R * 0.2, R * 0.2, t + 0.012, 16).rotateZ(Math.PI / 2), steel, 0, at, z);
    }
  }
  const un = ok('under');
  if (un === 'grip') {
    const z = support[2] + 0.05, y = feel(z, false, my - 0.04);
    put(bits, new THREE.CylinderGeometry(0.013, 0.0165, 0.085, 12), dull, 0, y - 0.04, z);
    put(bits, new THREE.BoxGeometry(0.024, 0.01, 0.05), steel, 0, y - 0.002, z);
  } else if (un === 'laser') {
    const z = pistol ? Math.max(0.06, mz - 0.06) : Math.min(mz - 0.14, support[2] + 0.14), y = feel(z, false, my - 0.03) - 0.011;
    put(bits, new THREE.BoxGeometry(0.02, 0.02, 0.055), steel, 0, y, z);
    put(bits, tube(0.004, 0.004), red, 0, y, z + 0.029);
    const len = 9, b = new THREE.CylinderGeometry(0.0016, 0.0016, len, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, len / 2), n = b.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.fill(b.attributes.position.getZ(i) > len / 2 ? 0 : 1, i * 3, i * 3 + 3);
    b.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const q = put(bits, b, beamMat, 0, y, z + 0.03, 'beam');
    q.castShadow = false;
  }
  if (ok('barrel') === 'heavy' && !pistol) put(bits, tube(0.0165, 0.11), steel, mx, my, mz - 0.075);
  gun.add(bits);
}
