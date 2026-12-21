import * as THREE from 'three';

/**
 * The uplink as it is seen: a small hard case with an aerial. Nothing while someone carries it; lying on its side where
 * its carrier fell; standing with the aerial up and a light that blinks, faster towards the end, once it is planted.
 */
export class UplinkView {
  readonly group = new THREE.Group();
  private led: THREE.MeshBasicMaterial;
  private glow: THREE.Sprite;
  private body: THREE.Group;
  private blink = 0;

  constructor(scene: THREE.Object3D) {
    const caseMat = new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.55, metalness: 0.2, emissive: 0x0a0b0c });
    const trim = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.35, metalness: 0.8, emissive: 0x111214 });
    const tape = new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.6, emissive: 0x1a1406 });
    this.body = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.26), caseMat);
    box.position.y = 0.075;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.02, 0.27), trim);
    lid.position.y = 0.155;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.372, 0.03, 0.05), tape);
    band.position.set(0, 0.1, 0.07);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 12, Math.PI), trim);
    handle.position.set(0, 0.165, 0);
    const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.34, 6), trim);
    aerial.position.set(0.13, 0.33, -0.08);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0x3fd07a }));
    screen.position.set(-0.07, 0.11, 0.1305);
    this.led = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), this.led);
    led.position.set(0.12, 0.13, 0.131);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3b30, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.glow.scale.setScalar(0.35);
    this.glow.position.copy(led.position);
    this.body.add(box, lid, band, handle, aerial, screen, led, this.glow);
    for (const o of this.body.children) if (o instanceof THREE.Mesh) o.castShadow = true;
    this.group.add(this.body);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** where it is (null: carried, or not in this round) and whether it is planted */
  set(at: [number, number, number] | null, planted: boolean) {
    this.group.visible = !!at;
    if (!at) return;
    this.group.position.set(at[0], at[1] + 0.01, at[2]);
    // dropped, it lies on its side
    this.body.rotation.set(planted ? 0 : Math.PI / 2, 0, 0);
    this.body.position.y = planted ? 0 : 0.13;
  }

  /** the light, from how long the upload has left (seconds; <0: not planted). True when it should beep now */
  update(dt: number, left: number): boolean {
    if (!this.group.visible || left < 0) {
      this.led.color.setHex(0x551410);
      (this.glow.material as THREE.SpriteMaterial).opacity = 0;
      return false;
    }
    const every = left < 10 ? 0.3 : left < 20 ? 0.6 : 1;
    this.blink += dt;
    const beep = this.blink >= every;
    if (beep) this.blink = 0;
    const on = this.blink < 0.12;
    this.led.color.setHex(on ? 0xff4a3a : 0x551410);
    (this.glow.material as THREE.SpriteMaterial).opacity = on ? 0.85 : 0;
    return beep;
  }
}
