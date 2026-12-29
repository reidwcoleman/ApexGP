import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { grow } from '../finer';
import { loadCar, type CarFile } from './load';
import { still } from './mats';
const { positionGeometry, normalGeometry, transformNormalToView, texture, uv, varying, attribute, float } = TSL as any;
/** People who sit at the wheel or on a bike (public/biscayne/cars/people.binz): p0..p7 full, q0..q7 light (all full ones but the first in people_0.binz: tools/biscayne/split.mjs). 0-4 drivers, 5 police, 6 scooter, 7 motorbike. The hips are at 0,0,0; the eyes .74 m above */
let ready: Promise<{ file: CarFile; pic: THREE.Texture }> | undefined; let now: { file: CarFile; pic: THREE.Texture } | undefined;
export const people = () => ready ??= Promise.all([loadCar('cars/people.binz', true), (async () => { const t = new THREE.Texture(); await grow(t, 'cars/people.webp', 5); return t; })()]).then(([file, pic]) => { pic.flipY = false; pic.generateMipmaps = true; pic.minFilter = THREE.LinearMipmapLinearFilter; pic.colorSpace = THREE.SRGBColorSpace; pic.anisotropy = 4; return now = { file, pic }; });
/** the one of number `i` is there from here on */ let others: Promise<void> | undefined; export const driver = async (i: number) => { const { file } = await people(); if (!file.mesh['p' + i]) await (others ??= loadCar('cars/people_0.binz', true).then((f) => { Object.assign(file.mesh, f.mesh); })); };
let mat: THREE.MeshStandardNodeMaterial | undefined;
/** one full person as a plain mesh (after `driver(i)` has loaded) */
export function person(i: number): THREE.Mesh { const { file, pic } = now!, q = file.mesh['p' + i]; if (!mat) { const n = varying(normalGeometry), m = mat = new THREE.MeshStandardNodeMaterial(); m.positionNode = still(positionGeometry.xyz.mul(q.info.scale)); m.normalNode = transformNormalToView(n); m.colorNode = texture(pic, varying(attribute('uv', 'vec2'))); m.roughnessNode = float(.72); m.aoNode = varying(attribute('kind', 'vec4').y); m.name = 'car.person'; } const m = new THREE.Mesh(q.geo, mat); m.name = 'driver'; return m; }

/** The player's own figure at the wheel of the pickup (tools/biscayne/blender/cars/riders_hero.py): head, hair and watch in `mule_driver`, arms and clothes in `mule_driver0..5` by what he wears; a picture each, corners measured from the hips (meta.at, in the car) */
type Half = { file: CarFile; pic: THREE.Texture }; const halves = new Map<string, Promise<Half>>(), here = new Map<string, Half>();
const half = (n: string) => halves.get(n) ?? halves.set(n, Promise.all([loadCar(`cars/mule_driver${n}.binz`, true), (async () => { const t = new THREE.Texture(); await grow(t, `cars/mule_driver${n}.webp`, 5); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })()]).then(([file, pic]) => { const h = { file, pic }; here.set(n, h); return h; })).get(n)!;
const worn = (outfit: number) => String(Math.max(0, Math.min(5, outfit | 0)));
export const loadMine = (outfit: number) => Promise.all([half(''), half(worn(outfit))]);
/** he himself (after `loadMine`). `dress` each frame: other clothes are fetched when he has changed them; `far` draws the light mesh */
export function mine(outfit: number): { group: THREE.Group; dress(outfit: number, far: boolean): void } {
  const group = new THREE.Group(); group.name = 'driver';
  const make = (n: string) => { const h = here.get(n)!, map = texture(h.pic, uv()), N = varying(normalGeometry), m = new THREE.MeshPhysicalNodeMaterial({ side: n ? THREE.FrontSide : THREE.DoubleSide }) /* (the hair is cards seen from both sides; the shirt has a lining about the neck that must not be seen) */, own = varying(attribute('tint', 'vec4')); m.positionNode = still(positionGeometry.xyz.mul(h.file.mesh.p.info.scale)); m.normalNode = transformNormalToView(N); m.colorNode = map.rgb; (m as any).maskNode = map.a.greaterThan(.32); m.roughnessNode = own.a; (m as any).specularIntensityNode = own.b; m.aoNode = varying(attribute('kind', 'vec4').y); m.name = 'car.person.mine'; const x = new THREE.Mesh(h.file.mesh.p.geo, m); x.name = 'driver'; x.receiveShadow = true; group.add(x); return { x, map }; };
  const head = make(''); let now = worn(outfit), far = false; const body = make(now); const at = here.get('')!.file.meta.at as number[]; group.position.set(at[0], at[1], at[2]);
  const put = (p: typeof head, n: string) => { const h = here.get(n)!, g = h.file.mesh[far ? 'q' : 'p'].geo; if (p.x.geometry !== g) p.x.geometry = g; p.map.value = h.pic; };
  return { group, dress(o, f) { const n = worn(o); if (n !== now && !here.has(n)) { half(n); } else now = n; far = f; put(head, ''); put(body, now); } };
}
