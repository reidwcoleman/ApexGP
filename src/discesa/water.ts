/** The canals: green, slow and never flat, with the houses and the sky in them. */
import * as THREE from 'three';
import { U, SKYFN, gun } from './city';
export class Water {
  mesh!: THREE.Mesh; mat!: THREE.RawShaderMaterial; rt: THREE.WebGLRenderTarget | null = null; cam = new THREE.PerspectiveCamera(); spots: [number, number, number][] = []; lvl = -.95; box = new THREE.Box3();
  async load(low: boolean) {
    const b = await gun('water.binz'), [n, m] = new Uint32Array(b, 0, 2), xz = new Float32Array(b, 8, n * 2), ix = new Uint32Array(b, 8 + n * 8, m), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = xz[i * 2]; p[i * 3 + 1] = this.lvl; p[i * 3 + 2] = xz[i * 2 + 1]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); if (!low) this.rt = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, tR: { value: this.rt?.texture ?? null }, uRM: { value: new THREE.Matrix4() }, uRef: { value: 0 } }, vertexShader: 'in vec3 position; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `precision highp float; ${SKYFN} uniform sampler2D tNoise, tR; uniform mat4 uRM; uniform float uTime, uRef; uniform vec3 cameraPosition; in vec3 vP; out vec4 oC;
vec2 sl(vec2 p, float s, vec2 v) { vec2 e = vec2(.004, 0.); p = p * s + v * uTime; float a = texture(tNoise, p).g; return vec2(texture(tNoise, p + e).g - a, texture(tNoise, p + e.yx).g - a) / .004; }
void main() { vec3 V = cameraPosition - vP; float d = length(V); V /= d; vec2 g = sl(vP.xz, .045, vec2(.006, .004)) * .02 + sl(vP.xz, .13, vec2(-.011, .009)) * .022 + sl(vP.xz, .41, vec2(.02, -.026)) * .012; g *= 1. / (1. + d * .012); vec3 n = normalize(vec3(-g.x, 1., -g.y)); float nv = max(dot(n, V), .02), F = .04 + .96 * pow(1. - nv, 3.6);
  vec3 R = reflect(-V, n); R.y = abs(R.y); vec3 sk = skyAt(R, 1.5); vec3 rf = sk; if (uRef > .5) { vec4 q = uRM * vec4(vP, 1.); vec2 uv = q.xy / q.w * .5 + .5; rf = texture(tR, clamp(uv + n.xz * .075, .003, .997)).rgb; } else rf = mix(vec3(.2, .15, .1), sk * .55, smoothstep(.1, .5, R.y));
  vec3 body = vec3(.030, .058, .047) * (.6 + .6 * max(uSun.y, 0.)); vec3 H = normalize(uSun + V); float s = pow(max(dot(n, H), 0.), 420.) * 26.; oC = vec4(fogged(mix(body, rf, F) + uSunE * s * F * 2., vP, cameraPosition), 1.); }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  /** what the water shows: the city from under the surface */
  mirror(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, hide: THREE.Object3D[], on: boolean) {
    if (!this.rt || !on) { this.mat.uniforms.uRef.value = 0; return; }
    const c = this.cam; c.projectionMatrix.copy(cam.projectionMatrix); const m = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * this.lvl, 0, 0, 1, 0, 0, 0, 0, 1); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; c.matrixWorld.copy(cam.matrixWorld).premultiply(m); c.matrixWorld.multiply(new THREE.Matrix4().makeScale(1, -1, 1)); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.lvl + .02).applyMatrix4(c.matrixWorldInverse), P = c.projectionMatrix, q = new THREE.Vector4((Math.sign(pl.normal.x) + P.elements[8]) / P.elements[0], (Math.sign(pl.normal.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]), k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); k.multiplyScalar(2 / k.dot(q)); P.elements[2] = k.x; P.elements[6] = k.y; P.elements[10] = k.z + 1; P.elements[14] = k.w; c.projectionMatrixInverse.copy(P).invert();
    const was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; }); this.mesh.visible = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); this.mesh.visible = true; hide.forEach((o, i) => { o.visible = was[i]; });
    this.mat.uniforms.uRM.value.multiplyMatrices(P, c.matrixWorldInverse); this.mat.uniforms.uRef.value = 1;
  }
}
