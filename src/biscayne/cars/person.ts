import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { grow } from '../finer';
import { loadCar, type CarFile } from './load';
import { still } from './mats';
const { positionGeometry, normalGeometry, transformNormalToView, texture, varying, attribute, float } = TSL as any;
/** People who sit at the wheel or on a bike (public/biscayne/cars/people.binz): p0..p7 full, q0..q7 light (all full ones but the first in people_0.binz: tools/biscayne/split.mjs). 0-4 drivers, 5 police, 6 scooter, 7 motorbike. The hips are at 0,0,0; the eyes .74 m above */
let ready: Promise<{ file: CarFile; pic: THREE.Texture }> | undefined; let now: { file: CarFile; pic: THREE.Texture } | undefined;
export const people = () => ready ??= Promise.all([loadCar('cars/people.binz', true), (async () => { const t = new THREE.Texture(); await grow(t, 'cars/people.webp', 5); return t; })()]).then(([file, pic]) => { pic.flipY = false; pic.generateMipmaps = true; pic.minFilter = THREE.LinearMipmapLinearFilter; pic.colorSpace = THREE.SRGBColorSpace; pic.anisotropy = 4; return now = { file, pic }; });
/** the one of number `i` is there from here on */ let others: Promise<void> | undefined; export const driver = async (i: number) => { const { file } = await people(); if (!file.mesh['p' + i]) await (others ??= loadCar('cars/people_0.binz', true).then((f) => { Object.assign(file.mesh, f.mesh); })); };
let mat: THREE.MeshStandardNodeMaterial | undefined;
/** one full person as a plain mesh (after `driver(i)` has loaded) */
export function person(i: number): THREE.Mesh { const { file, pic } = now!, q = file.mesh['p' + i]; if (!mat) { const n = varying(normalGeometry), m = mat = new THREE.MeshStandardNodeMaterial(); m.positionNode = still(positionGeometry.xyz.mul(q.info.scale)); m.normalNode = transformNormalToView(n); m.colorNode = texture(pic, varying(attribute('uv', 'vec2'))); m.roughnessNode = float(.72); m.aoNode = varying(attribute('kind', 'vec4').y); m.name = 'car.person'; } const m = new THREE.Mesh(q.geo, mat); m.name = 'driver'; return m; }
