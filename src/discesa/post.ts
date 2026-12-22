/** From light to picture, the way a small camera on a helmet does it: exposure that follows, glow, blur with speed, a wide lens. */
import * as THREE from 'three';
const TRI = new THREE.BufferGeometry(); TRI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const V = 'in vec3 position; out vec2 v; void main() { v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const mk = (f: string, u: Record<string, THREE.IUniform>) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: V, fragmentShader: 'precision highp float; in vec2 v; out vec4 o; ' + f, uniforms: u, depthTest: false, depthWrite: false });
// blur: a fast shutter in the sun, a slower one in the dark; and the little sharpening every small camera does
const LV = 5;
export class Post {
  scene = new THREE.Scene(); cam = new THREE.Camera(); quad = new THREE.Mesh(TRI); rt!: THREE.WebGLRenderTarget; dn: THREE.WebGLRenderTarget[] = []; up: THREE.WebGLRenderTarget[] = []; ex: THREE.WebGLRenderTarget[] = []; k = 0; w = 0; h = 0; first = true; r: THREE.WebGLRenderer; low: boolean; prev = new THREE.Matrix4(); has = false;
  down = mk('uniform sampler2D t; uniform vec2 px; uniform float cut; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 q = vec2(i & 1, i >> 1) * 2. - 1.; vec3 s = min(texture(t, v + q * px).rgb, vec3(40.)); s = max(s, 0.); c += cut > 0. ? s * (smoothstep(cut, cut * 2.2, max(s.r, max(s.g, s.b))) * .95 + .05) : s; } o = vec4(c * .25, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } });
  tent = mk('uniform sampler2D t, u; uniform vec2 px; uniform float a; void main() { vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture(t, v + vec2(i, j) * px).rgb * float((2 - abs(i)) * (2 - abs(j))) / 16.; o = vec4(c * a + texture(u, v).rgb, 1.); }', { t: { value: null }, u: { value: null }, px: { value: new THREE.Vector2() }, a: { value: .9 } });
  meter = mk('uniform sampler2D t, p; uniform float dt, first; void main() { float l = 0., w = 0.; for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) { vec2 q = (vec2(i, j) + .5) / 8.; float k = exp(-3. * dot(q - vec2(.5, .40), q - vec2(.5, .40))); l += k * log(clamp(dot(texture(t, q).rgb, vec3(.25, .6, .15)), .008, 12.)); w += k; } float e = exp(l / w), b = texture(p, vec2(.5)).r; float s = e > b ? 3.8 : 3.; o = vec4(first > .5 ? e : b + (e - b) * (1. - exp(-dt * s)), 0., 0., 1.); }', { t: { value: null }, p: { value: null }, dt: { value: .016 }, first: { value: 1 } });
  fin: THREE.RawShaderMaterial;
  constructor(r: THREE.WebGLRenderer, low: boolean) {
    this.r = r; this.low = low; this.scene.add(this.quad); this.quad.frustumCulled = false;
    this.fin = mk(`uniform sampler2D t, tD, tB, tE; uniform mat4 uInv, uPrev; uniform vec2 px; uniform float uT, uBlur, uLens, uFade, uDark, uWet, uAsp; uniform vec3 uFlash;
vec3 agx(vec3 c) { const mat3 a = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104); const mat3 b = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116); c = a * c; c = clamp((log2(max(c, 1e-6)) + 12.47393) / 16.5, 0., 1.); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232; float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, 0.), vec3(1.22)); c = l + (c - l) * 1.12; return clamp(b * c, 0., 1.); }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT * 7.13) * 43758.5453); }
void main() {
  vec2 c = v * 2. - 1.; c.x *= uAsp; float r2 = dot(c, c) / (1. + uAsp * uAsp); vec2 d = (v - .5) * (1. + uLens * (r2 - 1.)); vec2 uv = d + .5;
  float e = texture(tE, vec2(.5)).r; vec2 vel = vec2(0.); ${low ? '' : 'float z = texture(tD, uv).r; if (uBlur > 0.) { vec4 p = uInv * vec4(uv * 2. - 1., z * 2. - 1., 1.); p /= p.w; vec4 q = uPrev * p; vec2 pv = q.xy / q.w * .5 + .5; float near = smoothstep(.0, 1., (z - .93) / .04); vel = clamp((uv - pv) * uBlur * mix(.16, .62, smoothstep(.5, .05, e)), -.03, .03) * near; }'}
  vec3 s = vec3(0.); float ca = .0011 * r2;
  ${low ? 's = texture(t, uv).rgb;' : 'float j = h(gl_FragCoord.xy) - .5; for (int i = 0; i < 9; i++) { vec2 o2 = vel * ((float(i) + j) / 8. - .5); vec2 e = uv + o2; if (texture(tD, e).r < .945 && z > .955) e = uv; s += min(vec3(texture(t, e + d * ca).r, texture(t, e).g, texture(t, e - d * ca).b), vec3(60.)); } s /= 9.; { vec2 p1 = px * .8; vec3 a1 = texture(t, uv + vec2(p1.x, 0.)).rgb, a2 = texture(t, uv - vec2(p1.x, 0.)).rgb, a3 = texture(t, uv + vec2(0., p1.y)).rgb, a4 = texture(t, uv - vec2(0., p1.y)).rgb, lo = min(min(a1, a2), min(a3, a4)), hi = max(max(a1, a2), max(a3, a4)), av = (a1 + a2 + a3 + a4) * .25; vec3 q = s + (s - av) * .85 / (1. + av * .5); s = mix(s, clamp(q, lo * .82, hi * 1.18), smoothstep(.006, .0, length(vel))); }'}
  if (!(s.r >= 0. && s.g >= 0. && s.b >= 0.)) s = vec3(0.);
  float ev = .275 / pow(max(e, .006), .91); s = s * ev + texture(tB, uv).rgb * ev * .038; s *= 1. - .30 * r2 * r2 - .06 * r2; s *= mix(vec3(1.), vec3(1.03, 1., .965), .8);
  vec3 g = agx(s); g = mix(g, g * g * (3. - 2. * g), .62); g = max(g - .012, 0.) * 1.012; g += (h(gl_FragCoord.xy + 3.) - .5) * .022 * (1. - g.g * .6); g = mix(g, uFlash, uFade); g *= 1. - uDark; o = vec4(pow(max(g, 0.), vec3(1.)), 1.);
}`, { t: { value: null }, tD: { value: null }, tB: { value: null }, tE: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, uT: { value: 0 }, uBlur: { value: .5 }, uLens: { value: .26 }, uFade: { value: 0 }, uDark: { value: 0 }, uWet: { value: 0 }, uAsp: { value: 1.7 }, uFlash: { value: new THREE.Vector3() } });
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.ex = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, o));
  }
  size(w: number, h: number, msaa: number) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.rt?.dispose(); this.dn.forEach((x) => x.dispose()); this.up.forEach((x) => x.dispose()); this.has = false;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: msaa, depthBuffer: true }); if (!this.low) { this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); }
    const m = (i: number) => new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), { type: THREE.HalfFloatType, depthBuffer: false }); this.dn = Array.from({ length: LV }, (_, i) => m(i)); this.up = Array.from({ length: LV - 1 }, (_, i) => m(i));
  }
  private pass(m: THREE.RawShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, dt: number, t: number) {
    const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); let src = this.rt.texture;
    for (let i = 0; i < LV; i++) { this.down.uniforms.t.value = src; this.down.uniforms.px.value.set(.5 / (this.w >> i), .5 / (this.h >> i)); this.down.uniforms.cut.value = 0; this.pass(this.down, this.dn[i]); src = this.dn[i].texture; }
    const e = this.ex[this.k], f = this.ex[1 - this.k]; this.meter.uniforms.t.value = this.dn[LV - 1].texture; this.meter.uniforms.p.value = e.texture; this.meter.uniforms.dt.value = dt; this.meter.uniforms.first.value = this.first ? 1 : 0; this.first = false; this.pass(this.meter, f); this.k = 1 - this.k;
    for (let i = LV - 2; i >= 0; i--) { this.tent.uniforms.t.value = src; this.tent.uniforms.u.value = this.dn[i].texture; this.tent.uniforms.px.value.set(1 / this.dn[i + 1].width, 1 / this.dn[i + 1].height); this.pass(this.tent, this.up[i]); src = this.up[i].texture; }
    const u = this.fin.uniforms, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.t.value = this.rt.texture; u.tD.value = this.rt.depthTexture; u.tB.value = src; u.tE.value = f.texture; u.uInv.value.copy(vp).invert(); u.uPrev.value.copy(this.has ? this.prev : vp); this.prev.copy(vp); this.has = true; u.uT.value = t % 10; u.px.value.set(1 / this.w, 1 / this.h); u.uAsp.value = this.w / this.h; this.pass(this.fin, null);
  }
}
