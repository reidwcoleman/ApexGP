import * as THREE from 'three/webgpu';
import type { Ctx } from '../ctx';
/** a grey yard with a ball and a box, only with ?only=_probe */
export default { name: '_probe', init(c: Ctx) { const m = (col: number, r: number, k = 0) => new THREE.MeshStandardNodeMaterial({ color: col, roughness: r, metalness: k }); const f = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), m(0x555555, .8)); f.receiveShadow = true; const a = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m(0xffffff, .1, 1)); a.position.set(-1.5, 1, 0); const b = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m(0xc8553d, .5)); b.position.set(1.5, 1, 0); a.castShadow = b.castShadow = a.receiveShadow = b.receiveShadow = true; c.scene.add(f, a, b); } };
