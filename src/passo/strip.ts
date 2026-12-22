import * as THREE from 'three';
import type { Flora } from './flora';

/** the tunnel of leaves unrolled: 96 m of road along x, horizon to horizon over the top along y. Cars and wet asphalt mirror this. */
/** the last one, let go with its frame buffer when the place changes */
export let stripRT: THREE.WebGLRenderTarget | null = null;
export function canopyStrip(r: THREE.WebGLRenderer, f: Flora) {
  const L = 96, rt = new THREE.WebGLRenderTarget(2048, 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false });
  const box = f.impMat.uniforms.uBox.value as THREE.Vector4[]; const P: number[] = [], Uv: number[] = [], C: number[] = [], I: number[] = []; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const add = (row: number, s: number, d: number, side: number, k: number, over: number) => {
    const b = box[row], fr = Math.floor(rnd() * 8), fl = rnd() < .5 ? 1 : -1, N = 14, li = .75 + rnd() * .5; for (const wrap of [-L, 0, L]) { const base = P.length / 3; for (let j = 0; j <= N; j++) for (const e of [0, 1]) { const t = j / N, y = t * b.y * k - .6 - 1.0, x = Math.max(.6, d - over * Math.sin(Math.min(1, t * 1.15) * Math.PI) ** 1.4), a = Math.atan2(y, x) / Math.PI; const u = (s + wrap + (e - .5) * b.x * k * fl) / L; P.push(u * 2 - 1, (side > 0 ? a : 1 - a) * 2 - 1, 0); Uv.push((fr + .02 + e * .96) / 8, (row + .003 + t * .99) / 7); const deep = Math.max(0, 1 - (d - 8) / 30); C.push(li * (.30 + .85 * t * t) * (.45 + .55 * deep), t, deep); if (j < N && e === 0) { const v = base + j * 2; I.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); } } }
  };
  for (let d = 46; d > 8; d -= 2.3) for (const side of [-1, 1]) for (let s = rnd() * 6; s < L; s += 5 + rnd() * 5) { const con = rnd() < .28; add(con ? 4 + Math.floor(rnd() * 3) : Math.floor(rnd() * 4), s, d + rnd() * 2, side, .8 + rnd() * .4, d < 19 ? 3 + rnd() * 3.6 : 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2)); g.setAttribute('c', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, uniforms: { t: { value: f.impC }, n: { value: f.impN } }, vertexShader: `in vec3 c; out vec2 vU; out vec3 vC; void main() { vU = uv; vC = c; gl_Position = vec4(position.xy, 0., 1.); }`, fragmentShader: `in vec2 vU; in vec3 vC; uniform sampler2D t, n; out vec4 o; void main() { vec4 a = texture(t, vU); if (a.a < .4) discard; vec3 c = a.rgb / a.a; c *= c; vec4 q = texture(n, vU) / a.a; float l = .35 + .9 * q.a * (.4 + .6 * (q.y * 2. - 1.)); o = vec4(c * max(l, .12) * vC.x * 1.5 + vec3(.05, .07, .02) * vC.y * .8 * q.a, 1.); }` });
  const s = new THREE.Scene(), me = new THREE.Mesh(g, m); me.frustumCulled = false; s.add(me); stripRT = rt; r.setRenderTarget(rt); r.setClearColor(new THREE.Color(1.75, 1.78, 1.8), 1); r.clear(); r.render(s, new THREE.Camera()); r.setRenderTarget(null); r.setClearColor(0, 1); g.dispose(); m.dispose(); return rt.texture;
}
