import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const BASE = import.meta.env.BASE_URL;
export const A = { models: {}, tex: {}, sky: {} };

export async function loadAll(renderer, onProgress) {
  const gl = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(`${BASE}ironclad/draco/`);
  draco.setDecoderConfig({ type: 'wasm' });
  gl.setDRACOLoader(draco);
  const tl = new THREE.TextureLoader();
  const rl = new RGBELoader();
  const models = ['hunter', 'legion', 'villager', 'warlord', 'marshal', 'pip', 'ship', 'walker', 'props', 'lancer', 'requiem', 'sentinel', 'wren', 'speeder'];
  const texs = {
    sand: 'ironclad/tex/coast_sand_01_diff.webp', sandNor: 'ironclad/tex/coast_sand_01_nor.webp',
    rock: 'ironclad/tex/seaside_rock_c.webp', rockNor: 'ironclad/tex/seaside_rock_n.webp',
  };
  const skies = { late: 'ironclad/sky/qwantani_late_afternoon_puresky.hdr', dusk: 'ironclad/sky/qwantani_dusk_2_puresky.hdr' };
  const total = models.length + Object.keys(texs).length + Object.keys(skies).length;
  let done = 0;
  const tick = () => onProgress?.(++done / total);
  const jobs = [];
  for (const m of models) jobs.push(gl.loadAsync(`${BASE}ironclad/models/${m}.glb`).then((g) => { A.models[m] = g; tick(); }));
  for (const [k, p] of Object.entries(texs)) jobs.push(tl.loadAsync(BASE + p).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (!k.endsWith('Nor')) t.colorSpace = THREE.SRGBColorSpace;
    A.tex[k] = t; tick();
  }));
  const pm = new THREE.PMREMGenerator(renderer);
  for (const [k, p] of Object.entries(skies)) jobs.push(rl.loadAsync(BASE + p).then((t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    A.sky[k] = { bg: t, env: pm.fromEquirectangular(t).texture };
    tick();
  }));
  await Promise.all(jobs);
  for (const g of Object.values(A.models)) tuneMaterials(g.scene);
  // props: index the named roots
  A.props = {};
  for (const c of A.models.props.scene.children) A.props[c.name] = c;
}

function tuneMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const m = o.material;
    if (!m) return;
    if (m.name === 'Visor' || m.name === 'TrooperLens' || m.name === 'Canopy') m.envMapIntensity = 2.0;
    if (/Starsteel|Copper|Hull|Walker|Legion/.test(m.name)) m.envMapIntensity = 1.4;
    if (/Glow|Slit|Light|Teal/.test(m.name)) { m.toneMapped = false; o.castShadow = false; }
    if (/Baked$/.test(m.name)) { m.envMapIntensity = 1.0; if (m.emissiveMap) m.emissiveIntensity = Math.max(m.emissiveIntensity, 3); }
    if (m.name === 'PipFur') { m.sheen = 1; }
    if (m.name === 'Canopy' && /Glass$/.test(o.name)) { m.transparent = true; m.opacity = 0.3; m.depthWrite = false; m.roughness = 0.04; m.metalness = 0.1; m.envMapIntensity = 2.6; o.castShadow = false; o.renderOrder = 2; }
    if (/^(NavRed|NavGreen|Strobe)Light$/.test(m.name)) { m.emissive?.copy(m.color); m.emissiveIntensity = 8; m.toneMapped = false; o.castShadow = false; if (!NAV.includes(m)) NAV.push(m); }
  });
}

// aviation lights: steady-pulsing red and green, double-flash white strobes
export const NAV = [];
export function navBlink(t) {
  for (const m of NAV) {
    if (m.name === 'StrobeLight') { const f = t % 1.4; m.emissiveIntensity = f < 0.06 || (f > 0.18 && f < 0.24) ? 40 : 0.2; m.color.setScalar(m.emissiveIntensity > 1 ? 1 : 0.25); }
    else m.emissiveIntensity = 6 + Math.sin(t * 3) * 1.5;
  }
}

// a fresh, independently animatable copy of a skinned character
export function character(name) {
  const g = A.models[name];
  const obj = skClone(g.scene);
  const mixer = new THREE.AnimationMixer(obj);
  const actions = {};
  for (const clip of g.animations) actions[clip.name] = mixer.clipAction(clip);
  const bones = {};
  obj.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  // own copies of materials so per-instance tints/flashes do not leak
  obj.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
  return { obj, mixer, actions, bones };
}

export function prop(name) {
  const src = A.props[name];
  if (!src) throw new Error('no prop ' + name);
  const o = src.clone(true);
  o.position.set(0, 0, 0);
  return o;
}

export function model(name) {
  return A.models[name].scene.clone(true);
}
