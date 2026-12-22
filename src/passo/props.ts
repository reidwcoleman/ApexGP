import * as THREE from 'three';
import { mat, shared, get } from './lit';
import { World, ROAD_W, VILLAGE, MEADOW, hash, STEP } from './world';
import { Trackside } from './trackside';
import { Solids } from './hits';

/** everything that stands beside the road, from tools/passo/blender/props.py; instanced in 256 m squares */
const VS = /* glsl */ `in vec4 aNor, aCol; in vec2 aUv; in vec4 iA, iB; out vec3 vP, vN, vC; out vec2 vUv; out vec2 vK; void main() { float c = cos(iA.w), s = sin(iA.w); vec3 p = position; p.y += p.z * iB.x + p.x * iB.y; vec3 n = aNor.xyz; vP = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); vN = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); if (iB.z > 0.) { vec3 k = vec3(cos(iB.w), 0., -sin(iB.w)); float a = cos(iB.z), b = sin(iB.z); vP = vP * a + cross(k, vP) * b + k * dot(k, vP) * (1. - a); vN = vN * a + cross(k, vN) * b + k * dot(k, vN) * (1. - a); vP.y += .06 * b; } vP += iA.xyz; vC = aCol.rgb; vUv = aUv; vK = vec2(aCol.a * 255., aNor.w); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const FS = /* glsl */ `in vec3 vP, vN, vC; in vec2 vUv, vK; uniform sampler2D uSigns; uniform sampler2DArray uGroundC, uBarkC; uniform float uCan; uniform vec3 uEye; uniform float uGoL;
void main() {
  int k = int(vK.x + .5); vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (!gl_FrontFacing) N = -N;
  // wire mesh: threads near by, a grey veil further off
  if (k == 10) { float dc = distance(vP, cameraPosition); vec2 q = vec2(vUv.x + vUv.y, vUv.x - vUv.y) / .075, f = abs(fract(q) - .5); float line = max(f.x, f.y), wd = fwidth(q.x) + fwidth(q.y); float veil = mix(step(.44, line), .16, smoothstep(.35, 1.1, wd)); if (abs(fract(vUv.y / 1.03) - .5) > .485) veil = 1.; if (ign(gl_FragCoord.xy) > veil * (1. - .5 * smoothstep(60., 300., dc))) discard; }
  vec3 c = pow(vC, vec3(2.2)); float gl = .15, rough = .5, met = 0., ao = vK.y; vec3 em = vec3(0.); vec2 uv = vUv * 32. - 16.;
  if (k == 1 || k == 10) { met = 1.; rough = .34; float g = vn(vP.xz * 3. + vP.y * 5.) * .5 + vn(vP.zy * 17.) * .5; c *= .72 + .5 * g; c = mix(c, vec3(.10, .055, .03), smoothstep(.72, .95, vn(vP.xz * 1.3 + vP.y * 7.) * .7 + g * .4) * .5); }
  else if (k == 2 || k == 3) { if (k == 3) c = texture(uSigns, vUv).rgb * .62; float re = pow(sat(dot(V, normalize(uEye - vP))), 40.); em = c * uNight * re * 1.6 * sat(dot(N, V)); gl = .3; }
  else if (k == 4) { gl = 1.; rough = .06; } else if (k == 5) em = c * mix(.55, 6., uNight); else if (k == 11) { em = c * 5. * uGoL; c *= .15; }
  else if (k == 6) { vec3 t = texture(uGroundC, vec3(uv, 2.)).rgb; c *= t * 5.2; c = mix(c, vec3(.05, .08, .02), .6 * smoothstep(.55, .8, vn(vP.xz * 1.9 + vP.y))); }
  else if (k == 7) { float g = vn(vec2(uv.x * 70., uv.y * 5.)) * .5 + vn(vec2(uv.x * 9., uv.y * 90.)) * .5; c *= .68 + .62 * g; }
  else if (k == 8) { vec2 q = uv * vec2(14., 10.); q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q); c *= (.7 + .6 * h21(floor(q))) * (.55 + .45 * smoothstep(0., .22, f.y)) * (.7 + .3 * smoothstep(0., .06, f.x)); gl = .4; rough = .3; c = mix(c, vec3(.05, .075, .02), .5 * smoothstep(.6, .85, vn(vP.xz * .9))); }
  if (k != 4 && k != 5) c *= mix(1., k == 1 || k == 3 ? .9 : .68, uWet); if (k == 0) { float dirt = smoothstep(.9, .0, vP.y * 0. + ao) ; c *= 1. - .25 * dirt; }
  float up = 2., vis = skyVis(vP, up), sh = uSunC.r > .001 ? sunShadow(vP, N) * (uShOn > .5 ? 1. : dapple(vP, up)) : 0.; vec3 L = ambient(N, vis) * ao + uSunC * sh * sat(dot(N, uSunD)) + lamps(vP, N, .1); vec3 R = reflect(-V, N); float f = pow(1. - sat(dot(N, V)), 5.);
  vec3 en = mix(mix(uGnd * .5, uSkyH, smoothstep(-.3, .3, R.y)), uSkyZ, sat(R.y)) * (vis * .85 + .1); en = mix(en, en * (.35 + .9 * vn(R.xz * 5. + R.y * 7. + vP.xz * .15)), cover(vP.xz)); vec3 F = met > .5 ? c : vec3(.04 + f * .9) * gl; vec3 o = c * L * (1. - met) + en * F * (1. + met * .6) * mix(1., .35, rough * (1. - met)) * ao + uSunC * sh * ggx(N, normalize(V + uSunD), rough) * F * .25 + em; if (k == 1) o += c * L * .35;
  oC = vec4(safe(fogged(o, vP)), 1.);
}`;
interface Inst { x: number; y: number; z: number; r: number; g: number; b: number }
export class Props {
  group = new THREE.Group(); mat!: THREE.ShaderMaterial; geo: Record<string, THREE.BufferGeometry> = {}; private kit = new Set<string>(); private mat2: THREE.ShaderMaterial | null = null; side: Trackside | null = null; private twin = new Map<THREE.Mesh, THREE.Mesh>(); casters = new THREE.Group(); private shMat: THREE.ShaderMaterial | null = null; lampsAt: { x: number; y: number; z: number }[] = []; /** what a car runs into: each thing's own outline */ solids = new Solids(); eye = { value: new THREE.Vector3() }; /** the start lamps */ go = { value: 0 }; reach = 1; private rows: Record<string, Inst[]> = {};
  constructor(private w: World) {}
  async load(tex: { groundC: THREE.Texture; barkC: THREE.Texture }) {
    const other = this.w.single; const [bin0, info0, signs, bin1, info1, boards] = await Promise.all([get('props.bin').then((r) => r.arrayBuffer()), get('props.json').then((r) => r.json()), shared('signs.webp', { srgb: true, aniso: 8 }), other ? get('kit.bin').then((r) => r.arrayBuffer()) : null, other ? get('kit.json').then((r) => r.json()) : {}, other ? shared('boards.webp', { srgb: true, aniso: 8 }) : null]);
    const make = (t: THREE.Texture) => mat({ name: 'props', vs: VS, fs: FS, side: THREE.DoubleSide, u: { uSigns: { value: t }, uGroundC: { value: tex.groundC }, uBarkC: { value: tex.barkC }, uCan: { value: 1 }, uEye: this.eye, uGoL: this.go } }); this.mat = make(signs); if (boards) this.mat2 = make(boards); for (const k of Object.keys(info1 as object)) this.kit.add(k);
    this.shMat = mat({ name: 'propShadow', vs: VS.replace('gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);', 'gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);'), fs: `in vec2 vK; void main() { if (vK.x > 9.5) discard; oC = vec4(1.); }`, side: THREE.DoubleSide });
    for (const [bin, info] of [[bin0, info0], [bin1, info1]] as [ArrayBuffer, object][])
    for (const [k, l] of Object.entries(info as Record<string, { off: number; v: number; i: number }>)) {
      const N = l.v, dv = new DataView(bin, l.off), P = new Float32Array(N * 3), n = new Int8Array(N * 4), c = new Uint8Array(N * 4), uv = new Uint16Array(N * 2); for (let i = 0; i < N; i++) { const o = i * 20; for (let q = 0; q < 3; q++) { P[i * 3 + q] = dv.getInt16(o + q * 2, true) / 1000; n[i * 4 + q] = dv.getInt8(o + 8 + q); c[i * 4 + q] = dv.getUint8(o + 12 + q); } n[i * 4 + 3] = dv.getUint8(o + 11) >> 1; c[i * 4 + 3] = dv.getUint8(o + 15); uv[i * 2] = dv.getUint16(o + 16, true); uv[i * 2 + 1] = dv.getUint16(o + 18, true); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aNor', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, l.off + N * 20, l.i), 1)); g.computeBoundingSphere(); this.geo[k] = g;
    }
    if (other) { const t = this.side = new Trackside(this.w, this.put.bind(this), this.mat2!); if (this.w.place.kind === 'track') t.circuit(); t.country(); t.walls(); for (const m of t.meshes) { this.group.add(m); this.shade(m); } } else this.place(); this.flush();
  }
  /** a prop faces a driver travelling along (tx, tz): its own -Y in Blender (game +z) looks back at them */
  private put(k: string, x: number, y: number, z: number, r: number, g = 0, b = 0) { (this.rows[k] ??= []).push({ x, y, z, r, g, b }); }
  private place() {
    const w = this.w; const face = (tx: number, tz: number) => Math.atan2(-tx, -tz);
    for (const r of w.roads) {
      const wrap = (i: number) => r.closed ? (i + r.n) % r.n : Math.max(0, Math.min(r.n - 1, i));
      for (const [rail, sg] of [[r.railL, -1], [r.railR, 1]] as const) for (let i = 0; i < r.n - 2; i += 2) { if (!rail[i] || !rail[wrap(i + 2)]) continue; const d = (ROAD_W + .78) * sg, a = w.at(r, i * r.len / (r.closed ? r.n : r.n - 1), d), b = w.at(r, (i + 2) * r.len / (r.closed ? r.n : r.n - 1), d), L = Math.hypot(b.x - a.x, b.z - a.z); const dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
        // modelled along +Y (game -z), its face toward -X: on the left side it runs the other way
        if (sg > 0) this.put('rail', a.x, a.y, a.z, Math.atan2(-dx, -dz), -(b.y - a.y) / 4); else this.put('rail', b.x, b.y, b.z, Math.atan2(dx, dz), (b.y - a.y) / 4); }
      const clear = (i: number, d: number) => { const q = w.at(r, i * STEP, d); for (const o of w.roads) if (o !== r) { const h = w.near(q.x, q.z, 10, o.id); if (h && Math.abs(h.d) < ROAD_W + 1.2) return false; } return true; };
      const sg = (k: string, i: number, d: number, dir: number, turn = 0) => { if (!clear(i, d)) return; const q = w.at(r, i * STEP, d); this.put(k, q.x, w.height(q.x, q.z), q.z, face(q.tx * dir, q.tz * dir) + turn); };
      let last = -999; for (let i = 0; i < r.n; i++) { const k = r.k[i]; if (Math.abs(k) > 1 / 125 && i - last > 9) { const out = -Math.sign(k); for (const dir of [1, -1]) { const right = k * dir > 0; sg(right ? 'chevR' : 'chevL', i, out * (ROAD_W + 2.3), dir, 0); } last = i; } }
      let lw = -999; for (let i = 60; i < r.n - 60; i++) { const ahead = Math.abs(r.k[wrap(i + 48)]) > 1 / 75 && Math.abs(r.k[i]) < 1 / 200, back = Math.abs(r.k[wrap(i - 48)]) > 1 / 75 && Math.abs(r.k[i]) < 1 / 200; if (i - lw < 90) continue; if (ahead) { sg('warnCurve', i, ROAD_W + 2.0, 1); lw = i; } else if (back) { sg('warnCurve', i, -(ROAD_W + 2.0), -1); lw = i; } }
      for (let i = 250; i < r.n; i += 610) { sg(hash(i, r.id) < .5 ? 'warnSlip' : 'warnDeer', i, ROAD_W + 1.9, 1); sg(hash(i, r.id + 3) < .5 ? 'warnDeer' : 'warnSlip', i + 130, -(ROAD_W + 1.9), -1); }
      for (let i = 100; i < r.n; i += 500) sg('kmstone', i, ROAD_W + 1.4, 1, 0);
      for (let i = 0; i < r.n; i += 20) for (const s of [-1, 1]) if (!(s < 0 ? r.railL : r.railR)[i]) sg('marker', i, s * (ROAD_W + 1.1), 1);
    }
    const g = w.roads[0]; const nearest = (x: number, z: number) => w.near(x, z, 160, 0)!;
    const v = nearest(VILLAGE.x, VILLAGE.z); { const a = w.at(g, v.s - 200, ROAD_W + 2), b = w.at(g, v.s + 200, -(ROAD_W + 2)); this.put('town', a.x, a.y, a.z, face(a.tx, a.tz)); this.put('town', b.x, b.y, b.z, face(-b.tx, -b.tz)); }
    const house = (k: string, s: number, d: number, turn = 0) => { const q = w.at(g, s, d), s2 = Math.sign(d); const hx = k === 'chaletB' ? 6 : k === 'chapel' ? 3.6 : 4.8, hz = k === 'chapel' ? 6 : 5; let y = 1e9; for (const [a, b] of [[0, 0], [hx, hz], [-hx, hz], [hx, -hz], [-hx, -hz]]) y = Math.min(y, w.height(q.x + a, q.z + b)); const r = Math.atan2(q.tz * s2, -q.tx * s2) + turn; this.put(k, q.x, y + .25, q.z, r); };
    const ks = ['chaletA', 'chaletB', 'chaletC', 'barn']; for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) { if (i === 1 && s > 0) { house('chapel', v.s + i * 29, 21); continue; } const h = hash(i + 50, s + 9); if (h < .12) continue; house(ks[Math.floor(hash(i + 9, s + 31) * 3.999)], v.s + i * 29 + h * 8, s * (15.5 + h * 7), (h - .5) * .25); if (hash(i, s + 77) > .45) house(ks[Math.floor(hash(i + 3, s + 5) * 3.999)], v.s + i * 30 + 9, s * (39 + h * 12), (h - .5) * .7); }
    for (let i = -6; i <= 6; i++) { const s = i & 1 ? 1 : -1, q = w.at(g, v.s + i * 27 + 6, s * (ROAD_W + 1.5)); this.put('lamp', q.x, q.y, q.z, s > 0 ? Math.atan2(-q.tx, -q.tz) : Math.atan2(q.tx, q.tz)); const e = w.at(g, v.s + i * 27 + 6, s * (ROAD_W - .1)); this.lampsAt.push({ x: e.x, y: q.y + 6.4, z: e.z }); }
    const m = nearest(MEADOW.x, MEADOW.z); { const a = w.at(g, m.s - 30, ROAD_W + 2.4), b = w.at(g, m.s + 30, -(ROAD_W + 2.4)); this.put('pas', a.x, a.y, a.z, face(a.tx, a.tz)); this.put('pas', b.x, b.y, b.z, face(-b.tx, -b.tz)); } house('barn', m.s + 60, 26); house('chaletA', m.s - 70, -24); house('chaletC', m.s - 95, 30, .3);
    const l = nearest(1430, 640); if (l) { const a = w.at(g, l.s - 420, ROAD_W + 2), b = w.at(g, l.s + 420, -(ROAD_W + 2)); this.put('lake', a.x, a.y, a.z, face(a.tx, a.tz)); this.put('lake', b.x, b.y, b.z, face(-b.tx, -b.tz)); }
    // hay-meadow fences by the village and the pass
    for (const [c, R] of [[v.s, 215], [m.s, 190]] as const) for (let s = -R; s < R; s += 4) for (const sd of [-1, 1]) { if (c === v.s && Math.abs(s) < 175) continue; const a = w.at(g, c + s, sd * 9.4), b = w.at(g, c + s + 4, sd * 9.4); if (w.near(a.x, a.z, 9, 1) || hash(Math.round(c + s) >> 5, sd) < .25) continue; const ya = w.height(a.x, a.z), yb = w.height(b.x, b.z), dx = b.x - a.x, dz = b.z - a.z; this.put('fence', a.x, ya, a.z, Math.atan2(-dx, -dz), -(yb - ya) / 4); }
    for (let i = 0; i < 26; i++) { const r = w.roads[i % 3], s = hash(i, 5) * r.len, sd = hash(i, 8) < .5 ? -1 : 1, q = w.at(r, s, sd * 9.6); if (w.wood(q.x, q.z) > .5 && !w.near(q.x, q.z, 9)) continue; this.put('logpile', q.x, w.height(q.x, q.z), q.z, Math.atan2(q.tx, q.tz)); }
  }
  /** big things throw shadows too */
  private shade(m: THREE.Mesh) { const c = new THREE.Mesh(m.geometry, this.shMat!); c.matrixAutoUpdate = false; c.visible = false; this.casters.add(c); this.twin.set(m, c); }
  dispose() { for (const g of [this.group]) g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); for (const k in this.geo) this.geo[k].dispose(); this.mat.dispose(); this.mat2?.dispose(); this.shMat?.dispose(); }
  private flush() { for (const k in this.rows) this.instance(k, this.rows[k]); this.rows = {}; }
  instance(k: string, L: Inst[], parent = this.group) {
    const cells = new Map<string, Inst[]>(); for (const i of L) { const c = `${Math.floor(i.x / 256)},${Math.floor(i.z / 256)}`; let l = cells.get(c); if (!l) cells.set(c, l = []); l.push(i); } const out: THREE.Mesh[] = []; const src = this.geo[k], own = parent, shapes = this.solids.shapeOf(k, src.attributes.position.array, src.index!.array);
    for (const l of cells.values()) { const g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); const A = new Float32Array(l.length * 4), B = new Float32Array(l.length * 4); const bb = new THREE.Box3(), p = new THREE.Vector3(); l.forEach((i, n) => { A.set([i.x, i.y, i.z, i.r], n * 4); B.set([i.g, i.b, 0, 0], n * 4); bb.expandByPoint(p.set(i.x, i.y, i.z)); }); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = l.length; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += src.boundingSphere!.radius + src.boundingSphere!.center.length() + 1; const m = new THREE.Mesh(g, this.kit.has(k) ? this.mat2! : this.mat); m.matrixAutoUpdate = false; m.userData.r = src.boundingSphere!.radius; if (parent === this.group && src.boundingSphere!.radius > 1.2) this.shade(m); parent.add(m); out.push(m); if (shapes.length) l.forEach((i, n) => this.solids.add(k, shapes, i.x, i.y, i.z, i.r, own, (s) => { A[n * 4] = i.x + s.dx; A[n * 4 + 1] = i.y + s.h; A[n * 4 + 2] = i.z + s.dz; B[n * 4 + 2] = s.tilt; B[n * 4 + 3] = s.az; for (const q of ['iA', 'iB']) (g.attributes[q] as THREE.InstancedBufferAttribute).needsUpdate = true; })); } return out;
  }
  /** small things are not worth drawing half a kilometre off */
  cull(px: number, pz: number) { for (const m of this.group.children as THREE.Mesh[]) { const s = m.geometry.boundingSphere!, d = Math.hypot(s.center.x - px, s.center.z - pz) - s.radius; m.visible = d < 90 + m.userData.r * 95 * this.reach; const c = this.twin.get(m); if (c) c.visible = d < 95; } }
}
