import * as THREE from 'three';
import { mat, texture, U, get } from './lit';

/** the cars as tools/passo/blender/real.py packs them: paint under lacquer with rain standing on it, glass you can see through, lamps, rubber */
export interface CarInfo { L: number; wb: number; ax: number; rw: [number, number]; track: [number, number]; tw: [number, number]; lift: number; lods: Lump[]; wheels: Lump[][] }
export interface Lump { off: number; v: number; i: number }
const VS = /* glsl */ `
in float aMat, aAO; in vec2 aOct, aUv; in vec4 aCol; out vec3 vP, vN, vL, vW; out vec2 vUv; out vec4 vC; flat out int vM; out float vA; uniform mat4 uCar;
#ifdef WHEEL
in vec4 iS, iT;
#endif
#ifdef SHADOW
uniform mat4 uShVP;
#endif
void main() {
  vec3 n = vec3(aOct, 1. - abs(aOct.x) - abs(aOct.y)); float t = max(-n.z, 0.); n.xy += mix(vec2(t), vec2(-t), step(0., n.xy)); n = normalize(n); float m = aMat; bool st = m > 63.; if (st) m -= 64.; vec3 p = position; vW = p; vC = aCol * aCol;
  #ifdef WHEEL
  if (!st) { float a = iS.w * iT.y, c = cos(a), s = sin(a); p.yz = mat2(c, s, -s, c) * p.yz; n.yz = mat2(c, s, -s, c) * n.yz; } else if (iT.y < 0.) { p.z = -p.z; n.z = -n.z; }
  float ca = cos(iT.x), sa = sin(iT.x); float cb = cos(iT.z), sb = sin(iT.z); p.xy = mat2(cb, sb, -sb, cb) * p.xy; n.xy = mat2(cb, sb, -sb, cb) * n.xy; p = vec3(p.x * ca + p.z * sa, p.y, -p.x * sa + p.z * ca); n = vec3(n.x * ca + n.z * sa, n.y, -n.x * sa + n.z * ca); p += iS.xyz;
  #endif
  vL = p; vec4 w = uCar * vec4(p, 1.); vP = w.xyz; vN = mat3(uCar) * n; vUv = aUv; vM = int(m + .5); vA = aAO;
  #ifdef SHADOW
  gl_Position = uShVP * w;
  #else
  gl_Position = projectionMatrix * viewMatrix * w;
  #endif
}`;
const FS = /* glsl */ `
in vec3 vP, vN, vL, vW; in vec4 vC; in vec2 vUv; flat in int vM; in float vA; uniform sampler2D uSkin, uPlates; uniform vec3 uPaint, uPaint2; uniform vec4 uRoad, uState, uFinish; uniform float uCan, uSee, uCut, uTR; uniform mat4 uCar;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), Ng = N; if (!gl_FrontFacing) N = -N; vec3 T = normalize(vec3(uRoad.z, 0., uRoad.w)); float vis = skyVis(vP, vL.y + .4), ao = vA; int k = vM; float dc = distance(vP, cameraPosition), near = 1. - smoothstep(9., 26., dc);
  vec3 c = vec3(.02), em = vec3(0.), F0 = vec3(.04); float rough = .5, coat = 0., met = 0.; bool glass = false; float gap = 1.;
  // from the driver's seat only the bonnet is the outside car's business
  if (uCut > .5 && vL.z < .86) discard;
  if (k == 0) {
    vec3 pq = vL * 620.; float fl = h21(floor(pq.xy) + floor(pq.z) * 7.), face = pow(sat(dot(Ng, V)), 1.6); vec3 orange = vec3(vn(vL.zy * 95.) - .5, vn(vL.xz * 95. + 4.) - .5, vn(vL.xy * 95. + 9.) - .5) * near; N = normalize(N + mat3(uCar) * orange * .006);
    float sparkle = step(.93, fl) * near * pow(sat(dot(N, V)), 3.) * (1. - smoothstep(3., 8., dc)); c = mix(uPaint2, uPaint, face) * (1. + (fl - .5) * .22 * uFinish.x * near * (1. - smoothstep(4., 10., dc)) + sparkle * .5 * uFinish.x); met = uFinish.x * .55; rough = uFinish.y; coat = 1.;
    // what the road throws up: a film of grime low down and on the tail
    float gr = smoothstep(.55, .14, vL.y + .12 * vn(vL.zy * 7.)) * .55 + smoothstep(-1.95, -2.3, vL.z) * .12; gr *= .35 + .65 * vn(vL.zy * vec2(9., 14.) + vL.x * 4.); c = mix(c, vec3(.075, .066, .055), gr * uFinish.z); coat *= 1. - gr * uFinish.z * .7; rough = mix(rough, .6, gr * uFinish.z);
  }
  else if (k == 1) { c = vec3(.008); rough = .2; coat = .9; } else if (k == 2) { c = vec3(.017); rough = .62; } else if (k == 3) { c = vec3(.72, .71, .70); met = 1.; rough = .14; } else if (k == 4) { c = vec3(.055); met = .6; rough = .45; }
  else if (k == 5 || k == 18) {
    // the tyre: grooves, sipes and blocks cut in light, a ribbed shoulder, raised letters nobody can read at speed
    c = vec3(.014 + .008 * uWet); rough = mix(.82, .36, uWet);
    #ifdef WHEEL
    float r = length(vW.yz) / uTR, an = atan(vW.y, vW.z) / 6.2831853; if (r > .955) { float g = abs(fract(vW.x * 26.) - .5), sp = abs(fract(an * 70. + abs(vW.x) * 9.) - .5); float cutg = min(smoothstep(.03, .09, g), mix(1., smoothstep(.03, .10, sp), .8)); c *= .25 + .75 * cutg; ao *= .4 + .6 * cutg; } else if (r > .80) { float rib = smoothstep(.915, .925, r) * step(.3, fract(an * 180.)); vec2 lt = vec2(fract(an * 3.) * 22., (r - .83) / .055); float le = step(0., lt.y) * step(lt.y, 1.) * step(lt.x, 9.) * step(.38, h21(floor(vec2(lt.x * 3., lt.y * 4.)))); c *= 1. + .6 * rib * .5 + .9 * le; }
    #endif
  }
  else if (k == 6) { em = vec3(1., .055, .022) * (3.4 + 5.5 * uState.x) * uState.y; c = vec3(.10, .004, .003); coat = 1.; } else if (k == 15) { em = vec3(1., .04, .015) * (.30 * uState.y + 9. * uState.x); c = vec3(.16, .006, .004); coat = 1.; }
  else if (k == 7) { float fac = .55 + .45 * step(.5, fract(vL.x * 90.)) * step(.5, fract(vL.y * 90.)); em = vec3(1., .97, .90) * (1.1 + 9. * uState.z) * fac; c = vec3(.5); met = .8; rough = .15; coat = 1.; } else if (k == 13) { em = vec3(1., .32, .02) * uState.w * 5.; c = vec3(.35, .10, .01); } else if (k == 14) { c = vec3(.45); coat = 1.; em = vec3(1., .95, .85) * .5 * uState.y; }
  else if (k == 8) glass = true; else if (k == 9) { c = texture(uPlates, (vec2(mod(uFinish.w, 2.), floor(uFinish.w / 2.)) + vec2(vUv.x, 1. - vUv.y)) / vec2(2., 4.)).rgb; rough = .35; coat = .4; em = c * .22 * uState.y; }
  else if (k == 10) { c = vec3(.68, .67, .65); met = 1.; rough = .22; } else if (k == 11) { c = vec3(.42, .02, .012); rough = .35; coat = .7; } else if (k == 12) { c = vec3(.16, .16, .17); met = 1.; rough = .26; coat = .3; } else if (k == 16) { c = vec3(.006); rough = .9; } else if (k == 17) { c = vec3(.36, .35, .34); met = 1.; rough = .30; } else if (k == 19) { vec2 q = (abs(Ng.y) > .6 ? vL.xz : abs(Ng.x) > .6 ? vL.zy : vL.xy) * 220.; float w = step(.5, fract((floor(q.x) + floor(q.y)) * .25)); c = vec3(.010 + .014 * mix(.5, w, near)); rough = .3; coat = 1.; }
  else if (k == 20 || k == 21) { c = vC.rgb; rough = vC.a; if (k == 21) met = 1.; else coat = smoothstep(.45, .2, rough) * .6; }
  else if (k == 22) { vec4 t = texture(uSkin, vUv); vec3 lt = pow(t.rgb, vec3(2.2)); c = lt * .7; coat = 1.; rough = .18; em = lt * (.35 + 2.2 * uState.x) * uState.y + vec3(1., .05, .02) * t.a * (2.6 + 7. * uState.x) * uState.y; }
  else if (k == 23) { c = pow(texture(uSkin, vUv).rgb, vec3(2.2)); rough = .45; met = .3; }
  // rain standing on the paint and glass: beads that catch the light, streaks drawn back along the sides
  if ((coat > .3 || glass) && uWet > .3 && near > .02) { vec3 q = vL * 62.; vec2 u = abs(Ng.y) > .5 ? q.xz : abs(Ng.x) > .6 ? q.zy : q.xy; vec2 cl = floor(u), f = fract(u) - .5; float h = h21(cl); vec2 o = f - (vec2(h, h21(cl + 5.)) - .5) * .5; float r = length(o * (1. + .4 * h)) / (.10 + .28 * h * h); float bead = smoothstep(1., .75, r) * step(.42, h) * near * uWet * (1. - smoothstep(.0, 1., fwidth(u.x) * .8)); vec3 tb = normalize(abs(Ng.y) > .5 ? vec3(o.x, 0., o.y) + 1e-4 : abs(Ng.x) > .6 ? vec3(0., o.y, o.x) + 1e-4 : vec3(o.x, o.y, 0.) + 1e-4); N = normalize(N + mat3(uCar) * tb * bead * r * .62); }
  bool lens = k == 24;
  if ((glass && uSee > .01) || lens) { float f0 = .06 + .94 * pow(1. - sat(abs(dot(N, V))), 5.), keep = lens ? .22 + .6 * f0 : mix(1., .50 + .5 * f0, uSee); if (ign(gl_FragCoord.xy + float(k) * 11.) > keep) discard; if (lens) { c = vec3(.02); coat = 1.; rough = .1; } }
  float nv = sat(dot(N, V)); vec3 R = reflect(-V, N); float f5 = pow(1. - nv, 5.); float can = uCan; vec3 gnd = (uGnd * .5 + uSkyH * .10) * (.4 + .6 * vis); float sh = uSunC.r > .001 ? sunShadow(vP, Ng) * (uShOn > .5 ? 1. : dapple(vP, vL.y)) : 0.; float under = smoothstep(.0, .5, ao);
  if (glass) {
    // dark cabin behind; headrests and the far light just readable
    vec3 in1 = vec3(.006, .007, .008) * (uSkyZ.g + .2) + uSkyH * .022 * smoothstep(.92, 1.1, vL.y) * (.6 + .4 * vn(vL.xz * 5.)); vec3 e = envCol(R, .03, can, T, uRoad.x + vL.z, uRoad.y - vL.x, gnd); float f = .045 + .955 * f5; oC = vec4(safe(fogged(in1 + e * f * 1.55 * gap + uSunC * sh * ggx(N, normalize(V + uSunD), .07) * .06 * f + lamps(vP, N, 0.) * .01, vP)), 1.); return;
  }
  vec3 L = ambient(N, vis) * ao + uSunC * sh * sat(dot(N, uSunD)) + lamps(vP, N, .1); vec3 Fm = mix(F0, c, met); vec3 o = c * (1. - met * .8) * L * gap; vec3 e1 = envCol(R, max(rough, .12), can, T, uRoad.x + vL.z, uRoad.y - vL.x, gnd); o += e1 * (Fm + (1. - Fm) * f5 * (1. - rough)) * mix(under, 1., .2) * (met > .5 ? 1. : .55) * gap; o += uSunC * sh * ggx(N, normalize(V + uSunD), max(rough, .15)) * Fm * .25;
  if (coat > 0.) { vec3 e2 = envCol(R, .02, can, T, uRoad.x + vL.z, uRoad.y - vL.x, gnd); float f = (.045 + .70 * f5) * coat; o = o * (1. - f) + e2 * f * mix(under, 1., .25) * mix(gap, 1., .3) + uSunC * sh * ggx(N, normalize(V + uSunD), .09) * .07 * coat; }
  oC = vec4(safe(fogged(o + em, vP)), 1.);
}`;

export interface CarKit { info: CarInfo; body: (THREE.BufferGeometry | null)[]; wheels: (THREE.BufferGeometry[] | null)[]; skin: THREE.Texture | null; hi: () => Promise<void> }
const kits = new Map<string, Promise<CarKit>>(); let plates: Promise<THREE.Texture> | null = null;
export async function unzip(p: string) { const r = await get(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; }
/** 20 bytes a vertex: position i16 x3 (1/8000 m), material, shade, normal (octahedral) i16 x2, uv u16 x2, colour and roughness u8 x4 (square-rooted) */
export function decode(bin: ArrayBuffer, l: Lump) {
  const N = l.v, B = new THREE.InterleavedBuffer(new Int16Array(bin.slice(l.off, l.off + N * 20)), 10), raw = B.array.buffer as ArrayBuffer, U8 = new THREE.InterleavedBuffer(new Uint8Array(raw), 20), U16 = new THREE.InterleavedBuffer(new Uint16Array(raw), 10); const P = new Float32Array(N * 3), A = B.array; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = A[i * 10 + k] / 8000;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aMat', new THREE.InterleavedBufferAttribute(U8, 1, 6)); g.setAttribute('aAO', new THREE.InterleavedBufferAttribute(U8, 1, 7, true)); g.setAttribute('aOct', new THREE.InterleavedBufferAttribute(B, 2, 4, true)); g.setAttribute('aUv', new THREE.InterleavedBufferAttribute(U16, 2, 6, true)); g.setAttribute('aCol', new THREE.InterleavedBufferAttribute(U8, 4, 16, true)); const I = new Uint32Array(bin.slice(l.off + N * 20, l.off + N * 20 + l.i * 4)); g.setIndex(new THREE.BufferAttribute(N < 65536 ? new Uint16Array(I) : I, 1)); return g;
}
const SHEETS = new Set(['corvara', 'brenner']);
export function carKit(id: string) { let k = kits.get(id); if (!k) kits.set(id, k = (async () => { const [info, bin, skin] = await Promise.all([get(`cars/${id}.json`).then((r) => r.json()) as Promise<CarInfo>, unzip(`cars/${id}.binz`), SHEETS.has(id) ? texture(`cars/${id}.webp`, { aniso: 8 }) : null]); let going: Promise<void> | null = null;
  const kit: CarKit = { info, skin, body: info.lods.map((l, i) => i ? decode(bin, l) : null), wheels: info.wheels.map((w, i) => i ? w.map((l) => decode(bin, l)) : null), hi: () => going ??= unzip(`cars/${id}_hi.binz`).then((b) => { kit.body[0] = decode(b, info.lods[0]); kit.wheels[0] = info.wheels[0].map((l) => decode(b, l)); }) }; return kit; })()); k.catch(() => kits.delete(id)); return k; }

export const PAINTS: { id: string; name: string; c: string; c2: string; metal: number }[] = [
  { id: 'arancio', name: 'Arancio Alba', c: '#d2601a', c2: '#8f2f08', metal: .7 }, { id: 'blu', name: 'Blu Notte', c: '#16406f', c2: '#071a33', metal: .9 }, { id: 'verde', name: 'Verde Abete', c: '#11493a', c2: '#051c16', metal: .8 }, { id: 'giallo', name: 'Giallo Larice', c: '#d79208', c2: '#8a4a02', metal: .25 }, { id: 'rosso', name: 'Rosso Corsa', c: '#a3100c', c2: '#4a0303', metal: .3 }, { id: 'grigio', name: 'Grigio Dolomia', c: '#7d8288', c2: '#363a40', metal: .95 }, { id: 'bianco', name: 'Bianco Neve', c: '#c9c8c3', c2: '#8e8d89', metal: .2 }, { id: 'nero', name: 'Nero Passo', c: '#141518', c2: '#050506', metal: .8 }, { id: 'viola', name: 'Viola Genziana', c: '#43226e', c2: '#1a0a33', metal: .9 },
];
let shMatU: { value: THREE.Matrix4 } = { value: new THREE.Matrix4() };
export const setShadowVP = (u: { value: THREE.Matrix4 }) => { shMatU = u; };

export class CarMesh {
  /** how near (m) the finest and the middle level are used */
  static reach = [13, 38];
  group = new THREE.Group(); caster = new THREE.Group(); u: Record<string, THREE.IUniform>; private bodies: THREE.Mesh[] = []; private wh: { m: THREE.Mesh[]; s: THREE.InstancedBufferAttribute; t: THREE.InstancedBufferAttribute }[] = []; private shB!: THREE.Mesh; private shW: THREE.Mesh[] = []; matrix = new THREE.Matrix4(); spin = [0, 0]; lod = 0; info: CarInfo;
  private kit: CarKit; private mats!: THREE.Material[]; hasHi = false;
  constructor(kit: CarKit, plate: THREE.Texture, paint: string, plateNo = 0) {
    this.kit = kit; this.info = kit.info; this.u = { uSee: { value: 0 }, uCut: { value: 0 }, uTR: { value: kit.info.rw[1] }, uCar: { value: this.matrix }, uSkin: { value: kit.skin }, uPlates: { value: plate }, uPaint: { value: new THREE.Color() }, uPaint2: { value: new THREE.Color() }, uRoad: { value: new THREE.Vector4(0, 0, 0, 1) }, uState: { value: new THREE.Vector4(0, 1, 0, 0) }, uFinish: { value: new THREE.Vector4(.6, .3, .8, plateNo) }, uCan: { value: 1 }, uShVP: shMatU }; this.paint(paint);
    const mb = mat({ name: 'car', vs: VS, fs: FS, u: this.u, side: THREE.DoubleSide }), mw = mat({ name: 'wheel', vs: VS, fs: FS, u: this.u, side: THREE.DoubleSide, defines: { WHEEL: 1 } }), sf = 'void main() { oC = vec4(1.); }', sb = mat({ name: 'carSh', vs: VS, fs: sf, u: this.u, side: THREE.DoubleSide, defines: { SHADOW: 1 } }), sw = mat({ name: 'wheelSh', vs: VS, fs: sf, u: this.u, side: THREE.DoubleSide, defines: { SHADOW: 1, WHEEL: 1 } });
    this.mats = [mb, mw]; this.bodies = kit.body.map((g) => g ? this.add(g, mb, this.group) : null as unknown as THREE.Mesh); this.shB = this.add(kit.body[2]!, sb, this.caster);
    for (let a = 0; a < 2; a++) { const s = new THREE.InstancedBufferAttribute(new Float32Array(8), 4), t = new THREE.InstancedBufferAttribute(new Float32Array(8), 4); s.setUsage(THREE.DynamicDrawUsage); t.setUsage(THREE.DynamicDrawUsage); this.wh.push({ m: kit.wheels.map((w) => w ? this.add(this.inst(w[a], s, t), mw, this.group) : null as unknown as THREE.Mesh), s, t }); this.shW.push(this.add(this.wh[a].m[2].geometry, sw, this.caster)); }
    this.pick(1); if (kit.body[0]) this.finest();
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Group) { const e = new THREE.Mesh(g, m); e.frustumCulled = false; e.matrixAutoUpdate = false; p.add(e); return e; }
  private inst(w: THREE.BufferGeometry, s: THREE.InstancedBufferAttribute, t: THREE.InstancedBufferAttribute) { const g = new THREE.InstancedBufferGeometry(); g.index = w.index; for (const k in w.attributes) g.setAttribute(k, w.attributes[k]); g.setAttribute('iS', s); g.setAttribute('iT', t); g.instanceCount = 2; return g; }
  /** bring in the finest level: only the cars seen close need it */
  async finest() { if (this.hasHi) return; await this.kit.hi(); if (this.hasHi) return; this.hasHi = true; this.bodies[0] = this.add(this.kit.body[0]!, this.mats[0], this.group); this.wh.forEach((w, a) => { w.m[0] = this.add(this.inst(this.kit.wheels[0]![a], w.s, w.t), this.mats[1], this.group); }); this.pick(this.lod); }
  paint(id: string) { const p = PAINTS.find((q) => q.id === id) ?? PAINTS[0]; (this.u.uPaint.value as THREE.Color).set(p.c); (this.u.uPaint2.value as THREE.Color).set(p.c2); (this.u.uFinish.value as THREE.Vector4).x = p.metal; }
  private pick(l: number) { this.lod = l; const q = this.hasHi ? l : Math.max(1, l); this.bodies.forEach((b, i) => { if (b) b.visible = i === q; }); for (const w of this.wh) w.m.forEach((b, i) => { if (b) b.visible = i === q; }); }
  /** pose: matrix already set; wheels: steer, spin per axle, how far each wheel sits from its rest height */
  update(cam: THREE.Vector3, steer: number, roll: number[], drop: number[], max = 0) {
    const e = this.matrix.elements, d = Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z), l = Math.max(max, d < CarMesh.reach[0] ? 0 : d < CarMesh.reach[1] ? 1 : 2); if (l !== this.lod) this.pick(l); const f = this.info;
    for (let a = 0; a < 2; a++) { const S = this.wh[a].s.array as Float32Array, T = this.wh[a].t.array as Float32Array; for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1; S.set([sg * f.track[a], f.rw[a] + f.lift + (drop[a * 2 + (i ? 0 : 1)] ?? 0), f.ax + (a ? -1 : 1) * f.wb / 2, roll.length > 2 ? roll[a * 2 + (i ? 0 : 1)] : roll[a]], i * 4); const st = a ? 0 : -steer; T.set([st + (sg > 0 ? Math.PI : 0), sg > 0 ? -1 : 1, .012, 0], i * 4); } this.wh[a].s.needsUpdate = this.wh[a].t.needsUpdate = true; }
    void U;
  }
}
export async function plateSheet() { return plates ??= texture('cars/plates.webp', { srgb: true, aniso: 8 }); }
