import * as THREE from 'three';
import { mat, url, texture, U } from './lit';

/** the cars as Blender left them (tools/passo/blender/cars.py): paint under lacquer with rain standing on it, glass, lamps, rubber */
export interface CarInfo { L: number; wb: number; ax: number; rw: [number, number]; track: [number, number]; tw: [number, number]; lift: number; lods: { off: number; v: number; i: number }[]; wheels: { off: number; v: number; i: number }[][] }
const VS = /* glsl */ `
in float aMat, aAO; in vec2 aOct, aUv; out vec3 vP, vN, vL; out vec2 vUv; flat out int vM; out float vA; uniform mat4 uCar;
#ifdef WHEEL
in vec4 iS, iT;
#endif
#ifdef SHADOW
uniform mat4 uShVP;
#endif
void main() {
  vec3 n = vec3(aOct, 1. - abs(aOct.x) - abs(aOct.y)); float t = max(-n.z, 0.); n.xy += mix(vec2(t), vec2(-t), step(0., n.xy)); n = normalize(n); float m = aMat; bool st = m > 63.; if (st) m -= 64.; vec3 p = position;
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
in vec3 vP, vN, vL; in vec2 vUv; flat in int vM; in float vA; uniform sampler2D uSkin, uPlates; uniform vec3 uPaint, uPaint2; uniform vec4 uRoad, uState, uFinish; uniform float uCan; uniform mat4 uCar;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), Ng = N; if (!gl_FrontFacing) N = -N; vec3 T = normalize(vec3(uRoad.z, 0., uRoad.w)); float vis = skyVis(vP, vL.y + .4), ao = vA; int k = vM; float dc = distance(vP, cameraPosition), near = 1. - smoothstep(9., 26., dc);
  vec3 c = vec3(.02), em = vec3(0.), F0 = vec3(.04); float rough = .5, coat = 0., met = 0.; bool glass = false; float gap = 1.;
  if (k == 0) {
    vec3 s = texture(uSkin, vUv).rgb; vec2 px = 1. / vec2(4096., 2048.); float hx = texture(uSkin, vUv + vec2(px.x * 1.4, 0.)).b - texture(uSkin, vUv - vec2(px.x * 1.4, 0.)).b, hy = texture(uSkin, vUv + vec2(0., px.y * 1.4)).b - texture(uSkin, vUv - vec2(0., px.y * 1.4)).b;
    vec3 dpx = dFdx(vP), dpy = dFdy(vP); vec2 du = dFdx(vUv), dv = dFdy(vUv); float det = du.x * dv.y - du.y * dv.x; if (abs(det) > 1e-14 && s.r < .5) { vec3 tU = normalize((dpx * dv.y - dpy * du.y) * sign(det)), tV = normalize((dpy * du.x - dpx * dv.x) * sign(det)); N = normalize(N - (tU * hx + tV * hy) * 1.5 * (1. - smoothstep(12., 40., dc))); }
    gap = mix(1., .16, sat((.5 - s.b) * 2.4)); float fl = h21(floor(vL.xy * 900.) + floor(vL.z * 900.)); float face = pow(sat(dot(Ng, V)), 1.6); c = mix(uPaint2, uPaint, face) * (1. + (fl - .5) * .5 * uFinish.x * near); met = uFinish.x * .55; rough = uFinish.y; coat = 1.;
    if (s.g > .5) { c = vec3(.014); met = 0.; rough = .28; coat = .55; } if (s.r > .5) { glass = true; }
    // what the road throws up: a film of grime low down and on the tail
    float gr = smoothstep(.62, .12, vL.y + .12 * vn(vL.zy * 7.)) * .55 + smoothstep(-1.9, -2.3, vL.z) * .16; gr *= .35 + .65 * vn(vL.zy * vec2(9., 14.) + vL.x * 4.); if (!glass) { c = mix(c, vec3(.075, .066, .055), gr * uFinish.z); coat *= 1. - gr * uFinish.z * .7; rough = mix(rough, .6, gr * uFinish.z); }
  }
  else if (k == 1) { c = vec3(.008); rough = .2; coat = .9; } else if (k == 2) { c = vec3(.017); rough = .62; } else if (k == 3) { c = vec3(.72, .71, .70); met = 1.; rough = .14; } else if (k == 4) { c = vec3(.055); met = .6; rough = .45; }
  else if (k == 5 || k == 18) { c = vec3(.012 + .010 * uWet); rough = mix(.8, .34, uWet); if (k == 18) c *= 1.25; }
  else if (k == 6) { em = vec3(1., .055, .022) * (3.4 + 5.5 * uState.x) * uState.y; c = vec3(.10, .004, .003); coat = 1.; } else if (k == 15) { em = vec3(1., .04, .015) * (.30 * uState.y + 9. * uState.x); c = vec3(.16, .006, .004); coat = 1.; }
  else if (k == 7) { em = vec3(1., .97, .90) * (2. + 9. * uState.z); c = vec3(.5); coat = 1.; } else if (k == 13) { em = vec3(1., .32, .02) * uState.w * 5.; c = vec3(.35, .10, .01); } else if (k == 14) { c = vec3(.45); coat = 1.; em = vec3(1., .95, .85) * .5 * uState.y; }
  else if (k == 8) glass = true; else if (k == 9) { c = texture(uPlates, (vec2(mod(uFinish.w, 2.), floor(uFinish.w / 2.)) + vec2(vUv.x, 1. - vUv.y)) / vec2(2., 4.)).rgb; rough = .35; coat = .4; em = c * .22 * uState.y; }
  else if (k == 10) { c = vec3(.68, .67, .65); met = 1.; rough = .22; } else if (k == 11) { c = vec3(.42, .02, .012); rough = .35; coat = .7; } else if (k == 12) { c = vec3(.16, .16, .17); met = 1.; rough = .26; coat = .3; } else if (k == 16) { c = vec3(.006); rough = .9; } else if (k == 17) { c = vec3(.36, .35, .34); met = 1.; rough = .30; } else if (k == 19) { float w = step(.5, fract((vL.x + vL.y) * 60.)) ; c = vec3(.010 + .012 * w); rough = .3; coat = 1.; }
  // rain standing on the paint and glass: beads that catch the light, streaks drawn back along the sides
  if ((coat > .3 || glass) && uWet > .3 && near > .02) { vec3 q = vL * 62.; vec2 u = abs(Ng.y) > .5 ? q.xz : abs(Ng.x) > .6 ? q.zy : q.xy; vec2 cl = floor(u), f = fract(u) - .5; float h = h21(cl); vec2 o = f - (vec2(h, h21(cl + 5.)) - .5) * .5; float r = length(o * (1. + .4 * h)) / (.10 + .28 * h * h); float bead = smoothstep(1., .75, r) * step(.42, h) * near * uWet * (1. - smoothstep(.0, 1., fwidth(u.x) * .8)); vec3 tb = normalize(abs(Ng.y) > .5 ? vec3(o.x, 0., o.y) + 1e-4 : abs(Ng.x) > .6 ? vec3(0., o.y, o.x) + 1e-4 : vec3(o.x, o.y, 0.) + 1e-4); N = normalize(N + mat3(uCar) * tb * bead * r * .62); }
  float nv = sat(dot(N, V)); vec3 R = reflect(-V, N); float f5 = pow(1. - nv, 5.); float can = uCan; vec3 gnd = (uGnd * .5 + uSkyH * .10) * (.4 + .6 * vis); float sh = uSunC.r > .001 ? sunShadow(vP, Ng) * (uShOn > .5 ? 1. : dapple(vP, vL.y)) : 0.; float under = smoothstep(.0, .5, ao);
  if (glass) {
    // dark cabin behind; headrests and the far light just readable
    vec3 in1 = vec3(.006, .007, .008) * (uSkyZ.g + .2) + uSkyH * .022 * smoothstep(.92, 1.1, vL.y) * (.6 + .4 * vn(vL.xz * 5.)); vec3 e = envCol(R, .03, can, T, uRoad.x + vL.z, uRoad.y - vL.x, gnd); float f = .045 + .955 * f5; oC = vec4(safe(fogged(in1 + e * f * 1.55 * gap + uSunC * sh * ggx(N, normalize(V + uSunD), .07) * .06 * f + lamps(vP, N, 0.) * .01, vP)), 1.); return;
  }
  vec3 L = ambient(N, vis) * ao + uSunC * sh * sat(dot(N, uSunD)) + lamps(vP, N, .1); vec3 Fm = mix(F0, c, met); vec3 o = c * (1. - met * .8) * L * gap; vec3 e1 = envCol(R, max(rough, .12), can, T, uRoad.x + vL.z, uRoad.y - vL.x, gnd); o += e1 * (Fm + (1. - Fm) * f5 * (1. - rough)) * mix(under, 1., .2) * (met > .5 ? 1. : .55) * gap; o += uSunC * sh * ggx(N, normalize(V + uSunD), max(rough, .15)) * Fm * .25;
  if (coat > 0.) { vec3 e2 = envCol(R, .02, can, T, uRoad.x + vL.z, uRoad.y - vL.x, gnd); float f = (.045 + .70 * f5) * coat; o = o * (1. - f) + e2 * f * mix(under, 1., .25) * mix(gap, 1., .3) + uSunC * sh * ggx(N, normalize(V + uSunD), .09) * .07 * coat; }
  oC = vec4(safe(fogged(o + em, vP)), 1.);
}`;

export interface CarKit { info: CarInfo; body: THREE.BufferGeometry[]; wheels: THREE.BufferGeometry[][]; skin: THREE.Texture }
const kits = new Map<string, Promise<CarKit>>(); let meta: Promise<Record<string, CarInfo>> | null = null; let plates: Promise<THREE.Texture> | null = null;
function decode(bin: ArrayBuffer, l: { off: number; v: number; i: number }) {
  const N = l.v, dv = new DataView(bin, l.off), P = new Float32Array(N * 3), M = new Uint8Array(N), A = new Uint8Array(N), O = new Int16Array(N * 2), T = new Uint16Array(N * 2); for (let i = 0; i < N; i++) { const o = i * 16; for (let k = 0; k < 3; k++) P[i * 3 + k] = dv.getInt16(o + k * 2, true) / 8000; M[i] = dv.getUint8(o + 6); A[i] = dv.getUint8(o + 7); O[i * 2] = dv.getInt16(o + 8, true); O[i * 2 + 1] = dv.getInt16(o + 10, true); T[i * 2] = dv.getUint16(o + 12, true); T[i * 2 + 1] = dv.getUint16(o + 14, true); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 1)); g.setAttribute('aAO', new THREE.BufferAttribute(A, 1, true)); g.setAttribute('aOct', new THREE.BufferAttribute(O, 2, true)); g.setAttribute('aUv', new THREE.BufferAttribute(T, 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin.slice(l.off + N * 16, l.off + N * 16 + l.i * 4)), 1)); return g;
}
export function carKit(id: string) { let k = kits.get(id); if (!k) kits.set(id, k = (async () => { meta ??= fetch(url('cars/cars.json')).then((r) => r.json()); const [m, bin, skin] = await Promise.all([meta, fetch(url(`cars/${id}.bin`)).then((r) => r.arrayBuffer()), texture(`cars/${id}.webp`, { aniso: 8 })]); const info = m[id]; return { info, skin, body: info.lods.map((l) => decode(bin, l)), wheels: info.wheels.map((w) => w.map((l) => decode(bin, l))) }; })()); return k; }

export const PAINTS: { id: string; name: string; c: string; c2: string; metal: number }[] = [
  { id: 'arancio', name: 'Arancio Alba', c: '#e2701f', c2: '#a8390a', metal: .7 }, { id: 'blu', name: 'Blu Notte', c: '#16406f', c2: '#071a33', metal: .9 }, { id: 'verde', name: 'Verde Abete', c: '#11493a', c2: '#051c16', metal: .8 }, { id: 'giallo', name: 'Giallo Larice', c: '#d79208', c2: '#8a4a02', metal: .25 }, { id: 'rosso', name: 'Rosso Corsa', c: '#a3100c', c2: '#4a0303', metal: .3 }, { id: 'grigio', name: 'Grigio Dolomia', c: '#7d8288', c2: '#363a40', metal: .95 }, { id: 'bianco', name: 'Bianco Neve', c: '#c9c8c3', c2: '#8e8d89', metal: .2 }, { id: 'nero', name: 'Nero Passo', c: '#141518', c2: '#050506', metal: .8 }, { id: 'viola', name: 'Viola Genziana', c: '#43226e', c2: '#1a0a33', metal: .9 },
];
let shMatU: { value: THREE.Matrix4 } = { value: new THREE.Matrix4() };
export const setShadowVP = (u: { value: THREE.Matrix4 }) => { shMatU = u; };

export class CarMesh {
  group = new THREE.Group(); caster = new THREE.Group(); u: Record<string, THREE.IUniform>; private bodies: THREE.Mesh[] = []; private wh: { m: THREE.Mesh[]; s: THREE.InstancedBufferAttribute; t: THREE.InstancedBufferAttribute }[] = []; private shB!: THREE.Mesh; private shW: THREE.Mesh[] = []; matrix = new THREE.Matrix4(); spin = [0, 0]; lod = 0; info: CarInfo;
  constructor(kit: CarKit, plate: THREE.Texture, paint: string, plateNo = 0) {
    this.info = kit.info; this.u = { uCar: { value: this.matrix }, uSkin: { value: kit.skin }, uPlates: { value: plate }, uPaint: { value: new THREE.Color() }, uPaint2: { value: new THREE.Color() }, uRoad: { value: new THREE.Vector4(0, 0, 0, 1) }, uState: { value: new THREE.Vector4(0, 1, 0, 0) }, uFinish: { value: new THREE.Vector4(.6, .3, .8, plateNo) }, uCan: { value: 1 }, uShVP: shMatU }; this.paint(paint);
    const mb = mat({ name: 'car', vs: VS, fs: FS, u: this.u, side: THREE.DoubleSide }), mw = mat({ name: 'wheel', vs: VS, fs: FS, u: this.u, side: THREE.DoubleSide, defines: { WHEEL: 1 } }), sf = 'void main() { oC = vec4(1.); }', sb = mat({ name: 'carSh', vs: VS, fs: sf, u: this.u, side: THREE.DoubleSide, defines: { SHADOW: 1 } }), sw = mat({ name: 'wheelSh', vs: VS, fs: sf, u: this.u, side: THREE.DoubleSide, defines: { SHADOW: 1, WHEEL: 1 } });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Group) => { const e = new THREE.Mesh(g, m); e.frustumCulled = false; e.matrixAutoUpdate = false; p.add(e); return e; }; this.bodies = kit.body.map((g) => add(g, mb, this.group)); this.shB = add(kit.body[kit.body.length - 1], sb, this.caster);
    for (let a = 0; a < 2; a++) { const s = new THREE.InstancedBufferAttribute(new Float32Array(8), 4), t = new THREE.InstancedBufferAttribute(new Float32Array(8), 4); s.setUsage(THREE.DynamicDrawUsage); t.setUsage(THREE.DynamicDrawUsage); const ms = kit.wheels.map((w) => { const g = new THREE.InstancedBufferGeometry(); g.index = w[a].index; for (const k in w[a].attributes) g.setAttribute(k, w[a].attributes[k]); g.setAttribute('iS', s); g.setAttribute('iT', t); g.instanceCount = 2; return add(g, mw, this.group); }); this.wh.push({ m: ms, s, t }); this.shW.push(add(ms[ms.length - 1].geometry, sw, this.caster)); }
    this.pick(0);
  }
  paint(id: string) { const p = PAINTS.find((q) => q.id === id) ?? PAINTS[0]; (this.u.uPaint.value as THREE.Color).set(p.c); (this.u.uPaint2.value as THREE.Color).set(p.c2); (this.u.uFinish.value as THREE.Vector4).x = p.metal; }
  private pick(l: number) { this.lod = l; this.bodies.forEach((b, i) => { b.visible = i === Math.min(l, this.bodies.length - 1); }); for (const w of this.wh) w.m.forEach((b, i) => { b.visible = i === Math.min(l, w.m.length - 1); }); }
  /** pose: matrix already set; wheels: steer, spin per axle, how far each wheel sits from its rest height */
  update(cam: THREE.Vector3, steer: number, roll: [number, number], drop: number[], max = 0) {
    const e = this.matrix.elements, d = Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z), l = Math.max(max, d < 15 ? 0 : d < 42 ? 1 : 2); if (l !== this.lod) this.pick(l); const f = this.info;
    for (let a = 0; a < 2; a++) { const S = this.wh[a].s.array as Float32Array, T = this.wh[a].t.array as Float32Array; for (let i = 0; i < 2; i++) { const sg = i ? 1 : -1; S.set([sg * f.track[a], f.rw[a] + f.lift + (drop[a * 2 + (i ? 0 : 1)] ?? 0), f.ax + (a ? -1 : 1) * f.wb / 2, roll[a]], i * 4); const st = a ? 0 : -steer; T.set([st + (sg > 0 ? Math.PI : 0), sg > 0 ? -1 : 1, .012, 0], i * 4); } this.wh[a].s.needsUpdate = this.wh[a].t.needsUpdate = true; }
    void U;
  }
}
export async function plateSheet() { return plates ??= texture('cars/plates.webp', { srgb: true, aniso: 8 }); }
