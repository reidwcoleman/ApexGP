/** For the tools, not for play: which pieces of the city can be seen from each stretch of the course (tools/venice/see.mjs writes view.json). */
import * as THREE from 'three';
import type { City } from './city'; import type { Water } from './water'; import type { Track } from './track';
export async function seen(r: THREE.WebGLRenderer, city: City, water: Water, t: Track, from: number, to: number) {
  const N = 192, rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), sc = new THREE.Scene(), buf = new Uint8Array(N * N * 4), cam = new THREE.PerspectiveCamera(90, 1, .05, 1500), vs = 'in vec4 aP; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(aP.xyz, 1.); }', fs = 'precision highp float; uniform vec3 id; out vec4 o; void main() { o = vec4(id, 1.); }';
  const mat = (i: number, v = vs) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: fs, side: THREE.DoubleSide, uniforms: { id: { value: new THREE.Vector3((i & 255) / 255, (i >> 8) / 255, 1) } } }); city.parts.forEach((m, i) => { const q = new THREE.Mesh(m.geometry, mat(i)); q.matrixAutoUpdate = false; q.matrix.copy(m.matrix); sc.add(q); }); const wm = new THREE.Mesh(water.mesh.geometry, mat(65535, vs.replace('vec4 aP', 'vec3 position').replace('aP.xyz', 'position'))); wm.frustumCulled = false; sc.add(wm);
  const out: number[][] = [], wet: number[] = [], D = [[0, 0], [0, 1.5708], [0, 3.1416], [0, -1.5708], [1.5708, 0], [-1.5708, 0]]; cam.rotation.order = 'YXZ';
  for (let k = from; k < to; k++) {
    const on = new Set<number>(); let w = 0; for (let q = 0; q < 3; q++) for (const [d, up] of [[0, 1.6], [q === 1 ? .9 : -.9, 1.2], [0, 3.2]]) { const s = Math.min(t.len - .5, k * 4 + q * 1.6), a = t.at(s, d), i = Math.min(t.c.base.length - 1, Math.floor(s / t.c.ds)), g = Math.max(t.c.top[i] ?? 0, t.c.base[i] ?? 0); for (const [x, y] of D) { cam.position.set(a.x, g + up, a.z); cam.rotation.set(x, a.yaw + y, 0); cam.updateMatrixWorld(true); r.setRenderTarget(rt); r.setClearColor(0, 1); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, N, N, buf); for (let p = 0; p < buf.length; p += 4) if (buf[p + 2] > 200) { const id = buf[p] + buf[p + 1] * 256; if (id === 65535) w = 1; else on.add(id); } } }
    out.push([...on].sort((a, b) => a - b)); wet.push(w); if (k % 8 === 0) await new Promise((q) => setTimeout(q));
  }
  return { see: out, wet };
}
