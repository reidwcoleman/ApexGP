import * as THREE from 'three';

/**
 * The attackers' rovers as they are seen: a low four-wheeled box with a camera on its nose and a small light. One mesh a
 * rover the host has told of; a dead one sits on its side with the light out.
 */
const SHELL = new THREE.MeshStandardMaterial({ color: 0x2b2f2c, roughness: 0.6, metalness: 0.25 });
const TYRE = new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.9 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.15, metalness: 0.6 });
const LIT = new THREE.MeshBasicMaterial({ color: 0x55d6ff });
const OUT = new THREE.MeshBasicMaterial({ color: 0x0a1418 });

export function roverModel(): { g: THREE.Group; led: THREE.Mesh } {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.26), SHELL);
  body.position.y = 0.075;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.14), SHELL);
  deck.position.set(0, 0.12, 0.02);
  const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.04, 12), GLASS);
  cam.rotation.x = Math.PI / 2;
  cam.position.set(0, 0.11, -0.13);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), LIT);
  led.position.set(0.05, 0.11, -0.13);
  g.add(body, deck, cam, led);
  const wheel = new THREE.CylinderGeometry(0.05, 0.05, 0.035, 14);
  for (const [x, z] of [[-0.12, -0.09], [0.12, -0.09], [-0.12, 0.09], [0.12, 0.09]]) {
    const w = new THREE.Mesh(wheel, TYRE);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.05, z);
    g.add(w);
  }
  g.traverse((o) => {
    (o as THREE.Mesh).castShadow = true;
  });
  return { g, led };
}

export interface RoverState {
  id: number;
  s: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  dead: boolean;
}

export class Rovers {
  readonly list = new Map<number, RoverState & { mesh: THREE.Group; led: THREE.Mesh; tx: number; ty: number; tz: number; tyaw: number }>();
  constructor(private scene: THREE.Object3D) {}

  /** the host's list: id, owner, x, y, z, yaw, dead for each; the ones it no longer has go */
  set(flat: number[], hide: number) {
    const seen = new Set<number>();
    for (let k = 0; k + 6 < flat.length; k += 7) {
      const [id, s, x, y, z, yaw, dead] = flat.slice(k, k + 7);
      seen.add(id);
      let r = this.list.get(id);
      if (!r) {
        const { g, led } = roverModel();
        this.scene.add(g);
        r = { id, s, x, y, z, yaw, dead: false, mesh: g, led, tx: x, ty: y, tz: z, tyaw: yaw };
        g.position.set(x, y, z);
        this.list.set(id, r);
      }
      Object.assign(r, { s, tx: x, ty: y, tz: z, tyaw: yaw });
      if (dead && !r.dead) {
        r.mesh.rotation.z = 1.3;
        r.led.material = OUT;
      }
      r.dead = !!dead;
    }
    for (const [id, r] of this.list) if (!seen.has(id)) {
      this.scene.remove(r.mesh);
      this.list.delete(id);
    }
    this.hide(hide);
  }

  /** the one being driven from here is not drawn over its own camera */
  hide(id: number) {
    for (const r of this.list.values()) r.mesh.visible = r.id !== id;
  }

  /** each one eased towards where it was last said to be */
  update(dt: number) {
    const k = Math.min(1, dt * 12);
    for (const r of this.list.values()) {
      if (r.dead) continue;
      r.x += (r.tx - r.x) * k;
      r.y += (r.ty - r.y) * k;
      r.z += (r.tz - r.z) * k;
      r.yaw += Math.atan2(Math.sin(r.tyaw - r.yaw), Math.cos(r.tyaw - r.yaw)) * k;
      r.mesh.position.set(r.x, r.y, r.z);
      r.mesh.rotation.y = r.yaw;
    }
  }

  /** a round from o that stopped at each point of e (six numbers a point): the rovers it went through */
  shot(o: THREE.Vector3, e: number[], out: number[]) {
    for (let k = 0; k + 2 < e.length; k += 6) {
      const dx = e[k] - o.x, dy = e[k + 1] - o.y, dz = e[k + 2] - o.z;
      const l2 = dx * dx + dy * dy + dz * dz || 1;
      for (const r of this.list.values()) {
        if (r.dead || out.includes(r.id)) continue;
        const t = Math.min(1, Math.max(0, ((r.x - o.x) * dx + (r.y + 0.08 - o.y) * dy + (r.z - o.z) * dz) / l2));
        if (Math.hypot(o.x + dx * t - r.x, o.y + dy * t - r.y - 0.08, o.z + dz * t - r.z) < 0.2) out.push(r.id);
      }
    }
  }

  reset() {
    for (const r of this.list.values()) this.scene.remove(r.mesh);
    this.list.clear();
  }
}
