/** What moves inside a car: the driver's arms and legs, the needles, the screens, and the mirrors */
import * as THREE from 'three'
import type { Gfx } from './gfx.ts'
import type { Car } from './car.ts'
export type Piece = [string, THREE.BufferGeometry]
export interface Cabin { sw?: number[][]; gauges?: { p: number[]; u: number[]; n: number[]; r: number; role: string; top: number }[]; disp?: { p: number[]; u: number[]; n: number[]; w: number; h: number; kind: string }[]; mirrors?: number[][]; lever?: number[] | null; rim?: number }
export interface Man { lods: Record<string, Piece[]>[]; UA: number; FA: number; TH: number; SH: number; wrist: number[] }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const mir = new Map<THREE.BufferGeometry, THREE.BufferGeometry>()
/** the left hand is the right one in a looking glass */
function mirrored(g: THREE.BufferGeometry) { let m = mir.get(g); if (m) return m; m = g.clone(); for (const k of ['position', 'normal']) { const a = m.attributes[k] as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)) } const I = m.index!; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, a) } mir.set(g, m); return m }
const B = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V()
/** lay a limb from a to b, its +x along the bone, `side` pointing roughly where z should */
function lay(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, side: THREE.Vector3, L: number) { t1.subVectors(b, a); const l = t1.length() || 1; t1.divideScalar(l); t2.crossVectors(side, t1).normalize(); t3.crossVectors(t1, t2); o.position.copy(a); o.quaternion.setFromRotationMatrix(B.makeBasis(t1, t2, t3)); o.scale.set(l / L, 1, 1) }
/** where the elbow or knee goes for a reach from a to b, bending towards `pole` */
function joint(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, out: THREE.Vector3) { const d = t1.subVectors(b, a), l = cl(d.length(), .05, l1 + l2 - .002); d.normalize(); const x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); t2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(a).addScaledVector(d, x).addScaledVector(t2, h) }
export class Driver {
  root = new THREE.Group(); parts: Record<string, THREE.Group[]> = {}; shift = 0; hold = 0; H = [new THREE.Matrix4(), new THREE.Matrix4()]; q = new THREE.Quaternion(); near = 0; look = 0
  constructor(man: Man, M: Record<string, THREE.Material>, public eye: THREE.Vector3, public cab: Cabin, public c: Car, shade: THREE.Material) {
    void shade; const mk = (n: string, side: number) => { const g = new THREE.Group(); man.lods.forEach((L, li) => { const s = new THREE.Group(); s.name = 'l' + li; for (const [k, geo] of L[n] ?? []) { const q = new THREE.Mesh(side < 0 && n === 'hand' ? mirrored(geo) : geo, M['d_' + k] ?? M[k] ?? M.d_solid); q.castShadow = li === man.lods.length - 1 || li === 0; q.receiveShadow = li === 0; s.add(q) } g.add(s) }); this.root.add(g); (this.parts[n] ??= []).push(g) }
    this.man = man; mk('head', 1); mk('torso', 1); for (const n of ['ua', 'fa', 'hand', 'thigh', 'shin']) { mk(n, 1); mk(n, -1) }
    const e = eye, hipY = Math.max(.15, e.y - .64); this.hip = V(e.x, hipY, e.z + .10); this.parts.head[0].position.copy(e).add(V(0, -.012, .0)); this.sh = V(e.x, e.y - .205, e.z + .085); const T = this.parts.torso[0]; T.position.copy(this.sh); const lean = Math.atan2(this.hip.z - this.sh.z - .05, this.sh.y - hipY); T.rotation.x = -lean * .9 - .06
  }
  man: Man; hip: THREE.Vector3; sh: THREE.Vector3; el = V(); a = V(); b = V(); w = V()
  detail(d: number, inside: boolean) { const n = d < 5.5 || inside ? 0 : 1, f = inside || d < 7 ? 0 : d < 26 ? 1 : 2; if (n !== this.near || inside !== this.was || f !== this.far) { this.near = n; this.was = inside; this.far = f; for (const k in this.parts) for (const g of this.parts[k]) { g.children.forEach((s, i) => { s.visible = i === n }); g.visible = !(inside && (k === 'head' || k === 'torso')) && !(f > 0 && (k === 'thigh' || k === 'shin')) && !(f > 1 && k !== 'head' && k !== 'torso') } } } was?: boolean; far = -1
  update(dt: number, turn: number) {
    const c = this.c, cab = this.cab; if (!cab.sw) return; const [p, ax] = cab.sw, A = V(ax[0], ax[1], ax[2]).normalize(), X = V(1, 0, 0), U = V().crossVectors(A, X).normalize(), R = cab.rim ?? .18, man = this.man
    this.look += (cl(-c.steer * .38, -.4, .4) - this.look) * Math.min(1, dt * 5); const hd = this.parts.head[0]; hd.rotation.set(cl(c.ay * .03, -.06, .06), this.look, cl(-c.ax * .06, -.12, .12), 'YXZ')
    // hands stay on the rim up to about a hundred degrees, then let it slide through
    const lim = c.s.id === 'f1' ? 6 : 1.85, th = lim * Math.tanh(turn / lim); if (cab.lever && c.shiftT > 0) this.hold = .10; else this.hold -= dt; const go = cab.lever && this.hold > 0 ? 1 : 0; this.shift += (go - this.shift) * Math.min(1, dt * (go ? 17 : 10))
    for (const i of [0, 1]) { const sg = i ? -1 : 1, f = (i ? Math.PI - .16 : .16) + th, rad = t1.copy(X).multiplyScalar(Math.cos(f)).addScaledVector(U, Math.sin(f)).clone(), tan = V().crossVectors(A, rad), bx = rad.clone().multiplyScalar(sg), by = tan.clone().multiplyScalar(sg), hand = this.parts.hand[i]
      hand.position.set(p[0], p[1], p[2]).addScaledVector(rad, R); hand.quaternion.setFromRotationMatrix(B.makeBasis(bx, by, A))
      if (i === 0 && this.shift > .01 && cab.lever) { const L = cab.lever, k = this.shift * this.shift * (3 - 2 * this.shift); hand.position.lerp(this.a.set(L[0] + .004, L[1] - .012, L[2]), k); hand.position.z += Math.sin(k * Math.PI) * .05; this.q.setFromRotationMatrix(B.makeBasis(V(.80, .1, .59).normalize(), V(-.08, .995, -.06).normalize(), V(-.594, 0, .80).normalize())); hand.quaternion.slerp(this.q, k) }
      // the grip rolls round the rim so that the wrist follows the arm
      { const f0 = this.w.set(man.wrist[0] * sg, 0, man.wrist[2]).applyQuaternion(hand.quaternion), yy = V(0, 1, 0).applyQuaternion(hand.quaternion), to = V(this.sh.x + sg * .30, this.sh.y - .26, this.sh.z - .10).sub(hand.position); to.addScaledVector(yy, -to.dot(yy)); const an = Math.atan2(t3.crossVectors(f0, to).dot(yy), f0.dot(to)); this.q.setFromAxisAngle(yy, cl(an * .8, -.75, .75)); hand.quaternion.premultiply(this.q) }
      this.w.set(man.wrist[0] * sg, man.wrist[1], man.wrist[2]).applyQuaternion(hand.quaternion).add(hand.position); const S = this.a.set(this.sh.x + sg * .195, this.sh.y - .055, this.sh.z + .005), far = this.w.distanceTo(S) - (man.UA + man.FA - .012); if (far > 0) S.addScaledVector(this.b.subVectors(this.w, S).normalize(), Math.min(far, .16)); joint(S, this.w, man.UA, man.FA, this.b.set(sg * .62, -1, .30), this.el)
      lay(this.parts.ua[i], S, this.el, this.b.set(sg, .3, 0), man.UA); lay(this.parts.fa[i], this.el, this.w, this.b.set(sg, .5, 0), man.FA)
      // feet: right on the throttle or the brake, left resting or on the clutch
      const br = c.brk > .04 && c.thr < .05, push = i === 0 ? (br ? c.brk : c.thr) : c.shiftT > 0 && cab.lever ? 1 : 0, hp = this.a.set(this.hip.x + sg * .092, this.hip.y + .02, this.hip.z), ft = this.w.set(this.hip.x + (i === 0 ? (br ? .035 : .135) : -.15), Math.max(.10, this.hip.y - .10), this.hip.z - .735 - push * .045); joint(hp, ft, man.TH, man.SH, this.b.set(sg * .28, 1, .1), this.el); lay(this.parts.thigh[i], hp, this.el, this.b.set(sg, 0, 0), man.TH); lay(this.parts.shin[i], this.el, ft, this.b.set(sg, 0, 0), man.SH) }
  }
}
/** needles that swing with the engine and the road */
export class Dials {
  g = new THREE.Group(); N: { o: THREE.Object3D; role: string; top: number; v: number }[] = []
  constructor(cab: Cabin, m: THREE.Material, hub: THREE.Material) { for (const d of cab.gauges ?? []) { const o = new THREE.Group(), r = d.r, s = new THREE.Shape([[-.17, -.030], [-.17, .030], [.80, .010], [.80, -.010]].map(([a, b]) => new THREE.Vector2(a * r, b * r))), q = new THREE.Mesh(new THREE.ShapeGeometry(s), m), h = new THREE.Mesh(new THREE.CylinderGeometry(r * .085, r * .10, r * .05, 18).rotateX(Math.PI / 2), hub), X = V(1, 0, 0), U = V(d.u[0], d.u[1], d.u[2]), n = V(d.n[0], d.n[1], d.n[2]), f = new THREE.Group(); f.position.set(d.p[0], d.p[1], d.p[2]).addScaledVector(n, .0032); f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, U, n)); o.add(q); f.add(o, h); this.g.add(f); this.N.push({ o, role: d.role, top: d.top, v: 0 }) } }
  update(c: Car, dt: number) {
    for (const n of this.N) { const k = n.role, s = c.s, t = k === 'tach' ? c.rpm / 1000 / n.top : k === 'speed' ? (c.speed * 3.6) / n.top : k === 'fuel' ? Math.min(1, c.fuel / 45) : k === 'temp' ? .46 + .05 * c.thr : k === 'press' ? .22 + .5 * Math.min(1, c.rpm / s.shift) : k === 'boost' ? .15 + .7 * c.boost : k === 'clock' ? (performance.timeOrigin / 432e5) % 1 : .5
      n.v += (cl(t, 0, 1.03) - n.v) * Math.min(1, dt * (k === 'tach' ? 24 : 9)); n.o.rotation.z = ((225 - 270 * n.v) * Math.PI) / 180 }
  }
}
export interface Info { time: string; last: string; delta: string; lap: string }
/** the screens: drawn like the real thing's, a dozen times a second */
export class Screens {
  g = new THREE.Group(); S: { x: CanvasRenderingContext2D; t: THREE.CanvasTexture; kind: string; w: number; h: number }[] = []; n = 0
  constructor(cab: Cabin, gain: number) { for (const d of cab.disp ?? []) { const cv = document.createElement('canvas'); cv.width = d.kind === 'leds' ? 480 : 512; cv.height = Math.max(16, Math.round((cv.width * d.h) / d.w)); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map: t }); m.color.setScalar(gain); const q = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), m), n = V(d.n[0], d.n[1], d.n[2]); q.position.set(d.p[0], d.p[1], d.p[2]); q.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(d.u[0], d.u[1], d.u[2]), n)); this.g.add(q); this.S.push({ x: cv.getContext('2d')!, t, kind: d.kind, w: cv.width, h: cv.height }) } }
  update(c: Car, I: Info, mph: boolean) {
    if (this.n++ % 4) return; const gear = c.want < 0 ? 'R' : String(c.want), v = String(Math.round(c.speed * (mph ? 2.23694 : 3.6))), rv = c.rpm / c.s.shift, F = (x: CanvasRenderingContext2D, px: number, w = 700) => { x.font = `${w} ${Math.round(px)}px "Barlow Condensed","Arial Narrow",sans-serif` }
    for (const s of this.S) { const x = s.x, w = s.w, h = s.h; x.fillStyle = '#04070a'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'
      if (s.kind === 'leds') { const n = 15, on = Math.round(cl((rv - .80) / .20, 0, 1) * n), fl = rv > 1.005 && ((c.time * 16) | 0) % 2; for (let i = 0; i < n; i++) { x.fillStyle = i < on && !fl ? (i < 5 ? '#3cff62' : i < 10 ? '#ff3a28' : '#5a78ff') : '#101418'; x.beginPath(); x.arc(((i + .5) * w) / n, h / 2, Math.min(h * .42, w / n * .36), 0, 7); x.fill() } s.t.needsUpdate = true; continue }
      if (s.kind === 'info') { const L: [string, string][] = [['Lap', I.lap], ['Time', I.time], ['Last', I.last], ['Gap', I.delta || '–']]; L.forEach(([a, b], i) => { const y = h * (.15 + i * .235); x.textAlign = 'left'; F(x, h * .15, 500); x.fillStyle = '#7f95a5'; x.fillText(a, w * .05, y); x.textAlign = 'right'; F(x, h * .20); x.fillStyle = i === 3 && I.delta ? (I.delta[0] === '+' ? '#ff6a4d' : '#59e07c') : '#eef4f7'; x.fillText(b, w * .60, y) })
        c.w.forEach((q, i) => { const k = (q.core - c.s.tyre.hot) / c.s.tyre.range, X = w * (i & 1 ? .87 : .71), Y = h * (i < 2 ? .28 : .74); x.fillStyle = `hsl(${cl(120 - k * 110, 0, 215)} 60% 42%)`; x.fillRect(X - w * .055, Y - h * .17, w * .11, h * .34); x.fillStyle = '#fff'; x.textAlign = 'center'; F(x, h * .15); x.fillText(String(Math.round(q.core)), X, Y) }); s.t.needsUpdate = true; continue }
      x.fillStyle = '#16202a'; x.fillRect(0, 0, w, h * .12); x.fillStyle = rv > .97 ? '#ff4030' : '#d9f03c'; x.fillRect(0, 0, w * cl((rv - .3) / .7, 0, 1), h * .12); x.textAlign = 'center'; F(x, h * .86); x.fillStyle = '#fff'; x.fillText(gear, w * .5, h * .60)
      F(x, h * .32); x.fillText(v, w * .17, h * .36); F(x, h * .13, 500); x.fillStyle = '#7f95a5'; x.fillText(mph ? 'mph' : 'km/h', w * .17, h * .56); x.fillText(I.lap, w * .17, h * .84); x.fillStyle = '#eef4f7'; F(x, h * .20); x.fillText(I.time, w * .82, h * .32); x.fillStyle = I.delta[0] === '+' ? '#ff6a4d' : '#59e07c'; F(x, h * .24); x.fillText(I.delta || '', w * .82, h * .58); x.fillStyle = '#c9a53a'; F(x, h * .15, 500); x.fillText('Fuel ' + c.fuel.toFixed(0), w * .82, h * .84); s.t.needsUpdate = true }
  }
  dispose() { for (const s of this.S) s.t.dispose() }
}
/** mirrors: one look backwards, which each glass shows the part of that its own angle would */
export class Mirrors {
  rt: THREE.WebGLRenderTarget; cam = new THREE.PerspectiveCamera(33, 3, .3, 2500); m: THREE.ShaderMaterial; n = 0; every: number; ready = false
  constructor(g: Gfx) {
    const w = [384, 512, 768, 1024][g.tier]; this.every = [5, 3, 2, 2][g.tier]; this.cam.far = [380, 900, 2500, 2500][g.tier]; this.cam.updateProjectionMatrix(); this.rt = new THREE.WebGLRenderTarget(w, Math.round(w / 3), { type: THREE.HalfFloatType, samples: g.tier > 1 ? 4 : 0 }); this.rt.texture.minFilter = this.rt.texture.magFilter = THREE.LinearFilter
    this.m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: this.rt.texture }, pv: { value: new THREE.Matrix4() }, C: { value: [V(), V(), V()] }, N: { value: [V(0, 0, 1), V(0, 0, 1), V(0, 0, 1)] }, K: { value: V() } }, vertexShader: 'varying vec3 w; varying float s; void main(){ s=position.x; vec4 q=modelMatrix*vec4(position,1.); w=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }',
      fragmentShader: 'varying vec3 w; varying float s; uniform sampler2D t; uniform mat4 pv; uniform vec3 C[3]; uniform vec3 N[3]; uniform vec3 K; void main(){ vec3 c,n; float k; if(s<-.42){ c=C[0]; n=N[0]; k=K.x; } else if(s>.42){ c=C[1]; n=N[1]; k=K.y; } else { c=C[2]; n=N[2]; k=K.z; } vec3 o=w-c; o-=n*dot(o,n); vec3 r=reflect(normalize(w-cameraPosition),normalize(n+o*k)); vec4 q=pv*vec4(r,0.); vec2 u=q.xy/max(q.w,.001)*.5+.5; vec3 e=texture2D(t,clamp(u,.003,.997)).rgb*vec3(.80,.84,.86); gl_FragColor=vec4(e,1.); }' })
  }
  render(g: Gfx, c: Car, cab: Cabin, body: THREE.Object3D, hide: THREE.Object3D[]) {
    const m = body.matrixWorld, E = g.cam.position, L = cab.mirrors ?? [], U = this.m.uniforms, back = V(0, 0, 1).transformDirection(m), right = V(1, 0, 0).transformDirection(m), up = V(0, 1, 0).transformDirection(m), f1 = c.s.id === 'f1'
    for (const p of L) { const i = p[0] < -.42 ? 0 : p[0] > .42 ? 1 : 2, w = (U.C.value as THREE.Vector3[])[i].set(p[0], p[1], p[2]).applyMatrix4(m), d = back.clone().addScaledVector(right, i === 2 ? 0 : i ? .13 : -.13).addScaledVector(up, i === 2 ? -.035 : -.045).normalize(), v = w.clone().sub(E).normalize(); (U.N.value as THREE.Vector3[])[i].copy(d.sub(v).normalize()) } (U.K.value as THREE.Vector3).set(f1 ? 1.6 : .75, f1 ? 1.6 : .75, 0)
    if (this.ready && this.n++ % this.every) return; const k = this.cam, z = (c.w[0].z + c.w[2].z) / 2; void z; k.position.setFromMatrixPosition(m).addScaledVector(back, c.s.len / 2 - .15).addScaledVector(up, Math.min(1.02, c.s.hgt * .86)); k.up.copy(up); k.lookAt(t1.copy(k.position).add(back).addScaledVector(up, -.02)); k.updateMatrixWorld(); const R = new THREE.Matrix4().extractRotation(k.matrixWorldInverse); (U.pv.value as THREE.Matrix4).multiplyMatrices(k.projectionMatrix, R)
    const was = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false }); const r = g.r, a = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(g.scene, k); r.setRenderTarget(null); r.shadowMap.autoUpdate = a; hide.forEach((o, i) => { o.visible = was[i] }); this.ready = true
  }
  dispose() { this.rt.dispose(); this.m.dispose() }
}
