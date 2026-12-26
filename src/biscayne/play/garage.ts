import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { LIGHT, PAINTS } from '../cars/api';
import type { Ctx } from '../ctx';
import { nits } from '../gfx/surface';
import type { Held } from './input';
const { Fn, abs, atan, float, length, mix, positionLocal, smoothstep, vec3, fract, step } = TSL as any;
/** The garage is a round deck moored in the bay in front of Downtown: the car turns slowly on it with the skyline behind */
const AT = { x: -2380, z: 520, y: 1.15 };
export class Garage {
  on = false; private g: THREE.Group | null = null; private disc!: THREE.Mesh; private turn = 2.4; private az = 1.95; private el = .13; private d = 7.6; private vaz = 0; private lamps: { remove(): void }[] = []; private back: { x: number; y: number; z: number; yaw: number } | null = null; private idle = 9; private zoom = 0;
  constructor(private c: Ctx, private p: any) {}
  private build() {
    const g = this.g = new THREE.Group(), R = 8, stone = (ring: boolean) => { const m = new THREE.MeshPhysicalNodeMaterial(); const P = positionLocal.xz, r = length(P), n = (TSL as any).mx_noise_float, chips = smoothstep(.32, .5, n(vec3(P.x.mul(38), 0, P.y.mul(38)))), chip2 = smoothstep(.36, .5, n(vec3(P.x.mul(61).add(9), 3, P.y.mul(61)))); m.colorNode = Fn(() => { const c = mix(vec3(.60, .58, .54), vec3(.25, .33, .33), chips.mul(.8)).toVar(); c.assign(mix(c, vec3(.62, .40, .30), chip2.mul(.7))); if (ring) { const k = abs(fract(r.sub(3.5).div(.24)).sub(.5)).mul(.24), band = step(3.5, r).mul(step(r, 4.22)); c.assign(mix(c, vec3(.03, .23, .22), smoothstep(.035, .03, k).mul(band))); c.mulAssign(mix(float(1), float(.45), smoothstep(.02, .012, abs(r.sub(3.3))))); c.mulAssign(mix(float(1), float(.6), smoothstep(.008, .003, abs(fract(atan(P.y, P.x).mul(12 / 6.2832)).sub(.5)).mul(r).mul(.52)).mul(step(4.3, r)))); } return c; })(); m.roughnessNode = float(.34); m.clearcoat = .35; m.clearcoatRoughness = .12; return m; };
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(R, R, .5, 96), stone(true)); deck.position.y = -.25; deck.receiveShadow = deck.castShadow = true; g.add(deck); const skirt = new THREE.Mesh(new THREE.CylinderGeometry(R - .35, R - .5, 1.6, 64, 1, true), new THREE.MeshStandardNodeMaterial({ color: 0x2b2f30, roughness: .8 })); skirt.position.y = -1.2; g.add(skirt);
    this.disc = new THREE.Mesh(new THREE.CylinderGeometry(3.28, 3.28, .03, 96), stone(false)); this.disc.position.y = .012; this.disc.receiveShadow = true; g.add(this.disc);
    const glow = new THREE.MeshStandardNodeMaterial({ color: 0x222222, roughness: .5 }); glow.emissiveNode = vec3(1, .84, .62).mul(nits(1300)); const rim = new THREE.Mesh(new THREE.TorusGeometry(R + .012, .018, 6, 160).rotateX(Math.PI / 2), glow); rim.position.y = -.1; g.add(rim);
    const steel = new THREE.MeshStandardNodeMaterial({ color: 0xc8ccce, roughness: .28, metalness: 1 }); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; if (Math.abs(Math.sin(a / 2)) < .2) continue; const m = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .42, 8), steel); m.position.set(Math.cos(a) * (R - .14), .21, Math.sin(a) * (R - .14)); m.castShadow = true; g.add(m); }
    for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * Math.PI * 2, x = Math.cos(a) * 6.6, z = Math.sin(a) * 6.6; this.spots.push([x, z]); const f = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, .05, 16), glow); f.position.set(x, .03, z); g.add(f); }
    g.position.set(AT.x, AT.y, AT.z); g.traverse((o) => { o.frustumCulled = true; }); this.c.scene.add(g);
  }
  private spots: [number, number][] = [];
  async enter() { const s = this.p.sim; this.back = { x: s.x, y: s.y, z: s.z, yaw: s.yaw }; if (!this.g) this.build(); this.g!.visible = true; for (const [x, z] of this.spots) this.lamps.push(this.c.lamps.add({ x: AT.x + x, y: AT.y + .3, z: AT.z + z, r: 1, g: .88, b: .74, power: 420, reach: 12, night: true, dir: [-x / 6.6 * .9, .42, -z / 6.6 * .9, .2] })); this.on = true; this.d = 9.4; this.place(); this.p.view?.inside(false); await new Promise((r) => setTimeout(r, 700)); }
  async leave() { this.on = false; if (this.g) this.g.visible = false; for (const l of this.lamps) l.remove(); this.lamps = []; const b = this.back; if (b) await this.p.put(b.x, b.z, b.yaw, b.y); }
  private place() { const f = this.c.focus; f.x = AT.x; f.z = AT.z; f.y = AT.y; f.vx = f.vz = 0; const v = this.p.view, sp = this.p.spec; if (!v) return; const a = this.turn; this.disc.rotation.y = a; v.set({ x: AT.x - Math.sin(a) * sp.ahead, y: AT.y + .028, z: AT.z - Math.cos(a) * sp.ahead, yaw: a, pitch: 0, roll: 0, susp: [0, 0, 0, 0], steer: [-.28, -.28, 0, 0], spin: [0, 0, 0, 0], hand: -.4, lights: LIGHT.drl, brake: 0, speed: 0, rpm: 0, gear: 0, throttle: 0, dirt: .02, wing: 0 }); }
  update(dt: number, mx: number, my: number, wheel: number, h: Held) {
    if (!this.on) return; const dx = mx * .005 + h.lookX * dt * 2, dy = my * .004 + h.lookY * dt; if (dx || dy) this.idle = 0; else this.idle += dt; this.vaz = dx ? -dx / Math.max(dt, .001) * .5 : this.vaz * Math.exp(-dt * 3); this.az += dx ? -dx : this.vaz * dt; this.el = Math.max(.02, Math.min(.9, this.el + dy)); this.zoom = Math.max(-1.8, Math.min(5, this.zoom + wheel * .5)); this.turn += dt * .14; this.place(); this.d += (6.6 + this.zoom - this.d) * (1 - Math.exp(-dt * 2.2));
    const cam = this.c.camera, y = AT.y + .55, c = Math.cos(this.el), wide = cam.aspect > 1.2 ? 1.25 : 0; cam.position.set(AT.x + Math.sin(this.az) * c * this.d, y + Math.sin(this.el) * this.d, AT.z + Math.cos(this.az) * c * this.d); cam.up.set(0, 1, 0); const to = new THREE.Vector3(-Math.sin(this.az), 0, -Math.cos(this.az)); cam.lookAt(AT.x + to.z * wide, y + (wide ? 0 : -.5), AT.z - to.x * wide); if (cam.fov !== 38 || cam.near !== .12) { cam.fov = 38; cam.near = .12; cam.updateProjectionMatrix(); }
  }
  paints() { return Object.entries(PAINTS); }
}
