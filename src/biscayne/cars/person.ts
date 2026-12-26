import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { ROOT } from '../bx';
import { loadCar, type CarFile } from './load';
import { still } from './mats';
const { positionGeometry, normalGeometry, transformNormalToView, texture, varying, attribute, float } = TSL as any;
/** People who sit at the wheel or on a bike (public/biscayne/cars/people.binz): p0..p7 full, q0..q7 light. 0-4 drivers, 5 police, 6 scooter, 7 motorbike. The hips are at 0,0,0; the eyes .74 m above */
let ready: Promise<{ file: CarFile; pic: THREE.Texture }> | undefined; let now: { file: CarFile; pic: THREE.Texture } | undefined;
export const people = () => ready ??= Promise.all([loadCar('cars/people.binz'), new THREE.TextureLoader().loadAsync(ROOT + 'cars/people.webp')]).then(([file, pic]) => { pic.flipY = false; pic.colorSpace = THREE.SRGBColorSpace; pic.anisotropy = 4; return now = { file, pic }; });
let mat: THREE.MeshStandardNodeMaterial | undefined;
/** one full person as a plain mesh (after `people()` has loaded) */
export function person(i: number): THREE.Mesh { const { file, pic } = now!, q = file.mesh['p' + i]; if (!mat) { const n = varying(normalGeometry), m = mat = new THREE.MeshStandardNodeMaterial(); m.positionNode = still(positionGeometry.xyz.mul(q.info.scale)); m.normalNode = transformNormalToView(n); m.colorNode = texture(pic, varying(attribute('uv', 'vec2'))); m.roughnessNode = float(.72); m.aoNode = varying(attribute('kind', 'vec4').y); m.name = 'car.person'; } const m = new THREE.Mesh(q.geo, mat); m.name = 'driver'; return m; }
