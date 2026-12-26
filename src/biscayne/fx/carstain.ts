import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx, Mover } from '../ctx';
import type { CarView } from '../cars/api';
import { LAYER } from '../gfx/shadows';
import { bloodColor } from './blood';
const { float, mix, normalGeometry, positionGeometry, saturate, smoothstep, texture, transformNormalToView, uniform, varying, vec2 } = TSL as any;
/** Spatter on the player's car. The nose, bonnet and windscreen are rolled out flat into one small picture (across the car; from the sill over the bumper and the bonnet to the roof), the program paints the drops into it, and the car's own
 *  skin is drawn once more over itself with that picture, bent and dented as it is (it borrows the skin's `positionNode`). Nothing is drawn while the car is clean. Rain washes it off, `repair()` and another car take it away. */
const W = 512, H = 832, WIDE = 2.4, LONG = 3.9, SCALE = 3.2, R = Math.random;
export class CarStain {
  /** the windscreen has had its blow from a body */ cracked = false; private cv: HTMLCanvasElement | null = null; private g!: CanvasRenderingContext2D; private tex!: THREE.CanvasTexture; private wash = uniform(0); private age = uniform(0); private nose = uniform(2.5); private pairs: { of: THREE.Mesh; is: THREE.Mesh }[] = []; private on: CarView | null = null; private soiled = false; private fresh = 0; private inv = new THREE.Matrix4(); private p = new THREE.Vector3(); private mended = new WeakSet<object>();
  constructor(private c: Ctx) {}
  get dirty() { return this.soiled; }
  private open() { if (this.cv) return; const cv = this.cv = document.createElement('canvas'); cv.width = W; cv.height = H; this.g = cv.getContext('2d')!; this.wipe(); const t = this.tex = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = false; }
  private wipe() { const g = this.g; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighten'; }
  /** a second skin for this car */
  private dress(v: CarView) {
    this.strip(); this.on = v; this.nose.value = v.spec.ahead + v.spec.length / 2; const mats = new Map<THREE.Material, THREE.Material>(), body = (v as any).body as THREE.Object3D | undefined; if (!body) return; const list: THREE.Mesh[] = []; for (const o of body.children) if ((o as THREE.Mesh).isMesh && /\.(body[012]|far)\.[012]$/.test(o.name)) list.push(o as THREE.Mesh);
    for (const o of list) { const src = o.material as any; let m = mats.get(src) as any; if (!m) { const glass = /\.2$/.test(o.name), P = varying(positionGeometry.xyz.mul(SCALE)), N = varying(normalGeometry), at = vec2(P.x.div(WIDE).add(.5), this.nose.sub(P.z).add(P.y).div(LONG)), T = texture(this.tex, at).r, a = saturate(T.sub(this.wash.mul(.9))), here = smoothstep(1, .97, at.y).mul(smoothstep(-.55, -.2, N.z.add(N.y)));
        m = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, side: glass ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }); m.positionNode = src.positionNode; m.colorNode = bloodColor(smoothstep(.35, 1, a), this.age); m.opacityNode = saturate(a.mul(1.9)).mul(here).mul(mix(float(.94), float(.86), this.age)); m.roughnessNode = mix(float(.14), float(.6), this.age); m.specularIntensityNode = float(.4); m.metalnessNode = float(0); m.normalNode = transformNormalToView(N); m.name = 'blood.car'; mats.set(src, m); }
      const x = new THREE.Mesh(o.geometry, m); x.name = 'blood.' + o.name; x.layers.set(LAYER.main); x.renderOrder = 5; x.visible = false; x.receiveShadow = true; x.userData.noReflect = true; body.add(x); this.pairs.push({ of: o, is: x }); }
    if (!this.mended.has(v)) { this.mended.add(v); const was = v.repair; v.repair = () => { was.call(v); if (this.on === v) this.clean(); }; }
  }
  private strip() { for (const q of this.pairs) { q.is.removeFromParent(); q.is.dispatchEvent({ type: 'dispose' } as never); } this.pairs.length = 0; this.on = null; }
  clean() { this.cracked = false; if (!this.soiled) return; this.soiled = false; this.wipe(); this.tex.needsUpdate = true; this.wash.value = 0; this.age.value = 0; for (const q of this.pairs) q.is.visible = false; }
  /** blood at a world point of the car that struck him, k 0..1 */
  splat(by: Mover, x: number, y: number, z: number, k: number) {
    const P = this.c.sys.player, v = P?.view as CarView | undefined; if (!v || by !== P.me || k < .03) return; this.open(); if (this.on !== v) { this.clean(); this.dress(v); } const body = (v as any).body as THREE.Object3D | undefined; if (!body) return; body.updateWorldMatrix(true, false); const p = this.p.set(x, y, z).applyMatrix4(this.inv.copy(body.matrixWorld).invert()), nose = this.nose.value as number, sx = W / WIDE, sy = H / LONG, X = (Math.max(-.95, Math.min(.95, p.x)) / WIDE + .5) * W, Y = Math.max(.1, Math.min(3.6, nose - p.z + p.y)) * sy, g = this.g, back = Math.min(1, P.sim.speed / 14);
    if (this.wash.value as number > .3) { this.wipe(); this.wash.value = 0; } this.soiled = true; this.age.value = Math.min(this.age.value as number, .15);
    const ink = (q: number) => { const n = Math.round(Math.min(1, q) * 255); return `rgb(${n},${n},${n})`; }, drop = (a: number, b: number, r: number, l: number, turn: number, q: number) => { g.save(); g.translate(a, b); g.rotate(turn); for (const [s, u] of [[1, .6], [.62, 1]]) { g.fillStyle = ink(q * u); g.beginPath(); g.ellipse(0, 0, Math.max(.6, r * s), Math.max(.6, l * s), 0, 0, 7); g.fill(); } g.restore(); };
    /* where he touched: smudged by cloth, never a clean blot */ const n0 = Math.round(3 + 9 * k); for (let i = 0; i < n0; i++) { const a = X + (R() + R() - 1) * .17 * sx, b = Y + (R() + R() - 1) * .15 * sy, l = (.03 + .10 * R()) * sy * (.5 + k); for (let q = 0; q < 14; q++) { const o = (R() - .5) * l * .9; g.strokeStyle = ink(.10 + R() * .42 * (.4 + k)); g.lineWidth = .8 + R() * 2.6; g.beginPath(); g.moveTo(a + o, b - l * (.3 + R() * .5)); g.quadraticCurveTo(a + o + (R() - .5) * 9, b, a + o + (R() - .5) * 12, b + l * (.4 + R() * (.6 + back))); g.stroke(); } }
    /* and drops that the wind drew backwards over bonnet and glass */ const n = Math.round(24 + 190 * k); for (let i = 0; i < n; i++) { const a = R() * 6.283, d = R() ** 1.8 * (.25 + .85 * k), dx = Math.sin(a) * d * .8, dy = Math.cos(a) * d + back * d * .7, big = R() ** 5, r = (.0012 + .0085 * big) * sx, l = r * (1 + back * (1 + 3 * R()) * (d + .2)); drop(X + dx * sx, Y + dy * sy, r, l * sy / sx, -Math.atan2(dx * .5, dy + .15), .5 + .5 * R()); if (big > .30 && R() < .6) { g.strokeStyle = ink(.62); g.lineWidth = Math.max(1, r * .7); g.beginPath(); g.moveTo(X + dx * sx, Y + dy * sy); g.lineTo(X + dx * sx + (R() - .5) * 5, Y + dy * sy + (back > .4 ? 1 : -1) * (.03 + R() * .10) * sy); g.stroke(); } } this.fresh = 1;
  }
  update(dt: number, rain: number) {
    if (!this.soiled) return; const v = this.c.sys.player?.view as CarView | undefined; if (v !== this.on) { this.clean(); this.strip(); return; } if (this.fresh) { this.fresh = 0; this.tex.needsUpdate = true; } this.age.value = Math.min(1, (this.age.value as number) + dt / 110); this.wash.value = (this.wash.value as number) + rain * dt / 42; if (this.wash.value as number > 1.1) { this.clean(); return; } for (const q of this.pairs) q.is.visible = q.of.visible;
  }
}
