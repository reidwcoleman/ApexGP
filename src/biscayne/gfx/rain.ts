import * as THREE from 'three/webgpu';
import { wgslFn, positionGeometry, instanceIndex, varying, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, uniform, vec4, float, Fn, hash } from 'three/tsl';
/** Falling rain: thin lit streaks in a box of air that travels with the camera */
export class Rain {
  mesh: THREE.Mesh; private k = uniform(0); private t = uniform(0); private wind = uniform(new THREE.Vector3(1, -9, 0)); private unit = uniform(1); private n = 9000;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = this.n;
    const m = new THREE.MeshBasicNodeMaterial(); m.name = 'rain'; m.transparent = true; m.depthWrite = false; m.fog = false; m.side = THREE.DoubleSide; const i = float(instanceIndex), h = (wgslFn(`fn rainAt(a: vec3f, eye: vec3f, t: f32, v: vec3f) -> vec3f { let B = vec3f(26.0, 16.0, 26.0); let p = a * B + v * t * (0.85 + 0.3 * fract(a.x * 71.0)); let q = p - eye + B * 0.5; return eye - B * 0.5 + (q - B * floor(q / B)); }`) as any);
    const seed = vec4(hash(i), hash(i.add(9973)), hash(i.add(33331)), hash(i.add(70001))), base = h({ a: seed.xyz, eye: cameraPosition, t: this.t, v: this.wind }), dir = this.wind.normalize(); const al = varying(float(0), 'rainA'), ac = varying(positionGeometry.x, 'rainX');
    m.vertexNode = Fn(() => { const a: any = cameraViewMatrix.mul(vec4(base, 1)).xyz.toVar(), d: any = cameraViewMatrix.mul(vec4(dir, 0)).xyz, len = float(.42), dist = a.length(), side = a.normalize().cross(d).normalize(), wid = float(.0016).add(dist.mul(.00042)); al.assign(dist.smoothstep(.6, 2).mul(dist.smoothstep(13, 6)).mul(seed.w.mul(.7).add(.3)).mul(seed.w.lessThan(this.k).select(1, 0))); return cameraProjectionMatrix.mul(vec4(a.add(d.mul(len).mul(positionGeometry.y)).add(side.mul(wid).mul(positionGeometry.x)), 1)); })();
    m.colorNode = vec4(float(.5)).mul(this.unit) as any; m.opacityNode = al.mul(float(1).sub(ac.abs())).mul(.34); this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'rain'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.layers.set(3); this.mesh.visible = false;
  }
  update(_c: THREE.Camera, k: number, _dt: number, t: number, _u: number) { this.mesh.visible = k > .02; this.k.value = Math.min(1, k * 1.1); this.t.value = t % 1000; }
}
