import * as THREE from 'three';
import type { Human } from '../entities/human';
import type { Arsenal } from './arsenal';
import { reach, hold } from './arsenal';

/**
 * A gun in somebody else's hands: the Kings, your crew, the officers. Call `pose` after they have moved and been
 * animated; the arms are brought onto the gun, up and aimed at a point, or down across the body.
 */
export type Kind = 'pistol' | 'carbine' | 'smg' | 'shotgun';
const UP = new THREE.Vector3(0, 1, 0);

export class Armed {
  private gun: THREE.Group | null = null;
  private up = 0;
  private kick = 0;
  private dir = new THREE.Vector3(0, -0.6, 0.8);

  constructor(readonly h: Human, readonly kind: Kind) {}

  fired() {
    this.kick = 1;
  }

  /** where the shot leaves from */
  muzzle(out = new THREE.Vector3()) {
    if (!this.gun) return out.copy(this.h.pos).setY(this.h.pos.y + 1.4);
    return out.copy(this.gun.position).addScaledVector(this.dir, this.kind === 'pistol' ? 0.2 : 0.5);
  }

  pose(dt: number, scene: THREE.Scene, arsenal: Arsenal, aim: THREE.Vector3 | null, cam: THREE.Vector3) {
    const h = this.h, P = h.person;
    this.gun ??= arsenal.spare(this.kind);
    const g = this.gun;
    if (!g) return;
    const on = h.alive && h.state !== 'down' && h.state !== 'car' && h.root.visible && !!h.root.parent && !h.rag && !!P.bones.Bip01_R_UpperArm && cam.distanceToSquared(h.pos) < 70 * 70;
    if (!on) {
      g.removeFromParent();
      return;
    }
    if (!g.parent) scene.add(g);
    h.root.updateMatrixWorld(true);
    this.up += ((aim ? 1 : 0) - this.up) * Math.min(1, dt * 9);
    this.kick = Math.max(0, this.kick - dt * 8);
    const fwd = new THREE.Vector3(Math.sin(h.heading), 0, Math.cos(h.heading));
    const sR = P.worldOf('Bip01_R_UpperArm', new THREE.Vector3()), sL = P.worldOf('Bip01_L_UpperArm', new THREE.Vector3());
    const want = fwd.clone().multiplyScalar(0.75).addScaledVector(UP, -0.65).normalize();
    if (aim) want.lerp(aim.clone().sub(sR).normalize(), this.up).normalize();
    this.dir.lerp(want, 1 - Math.exp(-dt * 18)).normalize();
    const dir = this.dir, right = new THREE.Vector3().crossVectors(dir, UP).normalize();
    const pistol = this.kind === 'pistol', grip = new THREE.Vector3(), back = this.kick * 0.07;
    if (pistol) grip.copy(sR).add(sL).multiplyScalar(0.5).addScaledVector(dir, 0.44 - back).addScaledVector(UP, -0.07);
    else grip.copy(sR).addScaledVector(dir, 0.22 - back).addScaledVector(UP, -0.1).addScaledVector(right, -0.04);
    const gd = dir.clone().addScaledVector(UP, this.kick * 0.12).normalize(), side = new THREE.Vector3().crossVectors(UP, gd).normalize(), gup = new THREE.Vector3().crossVectors(gd, side).normalize();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, gup, gd));
    g.position.copy(grip);
    g.updateMatrixWorld(true);
    const L = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(g.quaternion);
    reach(P, 'R', new THREE.Vector3(-0.038, -0.03, -0.05).applyMatrix4(g.matrixWorld), right);
    hold(P, 'R', L(0.8, 0, 0.6).normalize(), L(0, -1, 0), 1);
    const z = pistol ? -0.04 : this.kind === 'smg' ? 0.16 : 0.26;
    reach(P, 'L', new THREE.Vector3(0.045, pistol ? -0.06 : -0.052, z - 0.02).applyMatrix4(g.matrixWorld), right.clone().negate());
    hold(P, 'L', L(-0.62, -0.08, 0.78).normalize(), L(0, pistol ? -0.5 : 0, -1).normalize(), pistol ? 0.9 : 0.72);
  }

  dispose() {
    this.gun?.removeFromParent();
    this.gun = null;
  }
}
