import * as THREE from 'three';
import type { Input } from './sim/car.ts';
import { V3 } from './sim/math.ts';
import type { CarView } from './render/car.ts';
import type { FX } from './render/fx.ts';
import { buildPodium, PODIUM_H } from './render/podium.ts';

/**
 * The winners' show at the end of a match: the winning team's cars on lit stands in front of the goal they were
 * shooting at, the best player's in the middle and furthest forward, paper and fireworks coming down. They hop, flip
 * and fire their jets; yours does it when you press jump or boost. Each machine puts on its own, so there's
 * nothing to send.
 */
interface Act { i: number; x: number; y: number; yaw: number; z: number; vz: number; flip: number; kind: number; next: number; jets: number; prev: boolean }
const GRAV = 1150, HOP = 520;
const stands: ReturnType<typeof buildPodium>[] = [];
const Z = new THREE.Vector3(0, 0, 1), AX = new THREE.Vector3();

export class Party {
  t = 0;
  private acts: Act[] = [];
  private cheer = 0;
  private q = new THREE.Quaternion();
  constructor(private field: THREE.Object3D, private views: CarView[], winners: number[], readonly team: number, private me: number, private fx: FX, private sound: (kind: 'jump' | 'flip') => void) {
    const sy = this.sy;
    // (winners: the best first; the middle, then either side of it)
    winners.forEach((i, k) => {
      const side = k === 0 ? 0 : (k % 2 ? -1 : 1) * Math.ceil(k / 2);
      const n = winners.length % 2 ? 0 : 0.5;
      const x = (side + n) * 330;
      this.acts.push({ i, x, y: sy * (2600 + Math.abs(side) * 120), yaw: -sy * (Math.PI / 2) + (x === 0 ? 0.42 : -Math.sign(x) * 0.34), z: 0, vz: 0, flip: 0, kind: 0, next: 0.9 + k * 0.35 + Math.random() * 0.5, jets: 0, prev: false });
      const st = (stands[k] ??= buildPodium());
      st.group.position.set(x, this.acts[k].y, 0);
      st.group.visible = true;
      field.add(st.group);
    });
  }
  private get sy(): number {
    return this.team === 0 ? 1 : -1;
  }
  /** who stands where, left to right as the camera sees them */
  get order(): number[] {
    return [...this.acts].sort((a, b) => (a.x - b.x) * this.sy).map((a) => a.i);
  }

  update(dt: number, time: number, mine: Input): { i: number; pos: V3; q: THREE.Quaternion }[] {
    this.t += dt;
    if (this.t > this.cheer) {
      this.cheer = this.t + 3.4;
      this.fx.celebrate(this.team, this.sy);
    }
    const jets: { i: number; pos: V3; q: THREE.Quaternion }[] = [];
    for (let i = 0; i < this.views.length; i++) if (!this.acts.some((a) => a.i === i)) this.views[i].group.visible = false;
    this.acts.forEach((a, k) => {
      const v = this.views[a.i];
      if (!v) return;
      const air = a.z > 0 || a.vz > 0;
      let hop = false, flip = false, boost = false;
      if (a.i === this.me) {
        hop = mine.jump && !a.prev && !air;
        flip = mine.jump && !a.prev && air && a.flip === 0;
        a.prev = mine.jump;
        boost = mine.boost;
        // (the stick turns it on its stand)
        a.yaw -= mine.steer * dt * 3.2;
      } else {
        if (!air && this.t > a.next) {
          hop = true;
          a.next = this.t + 1.1 + Math.random() * 1.5;
          a.kind = Math.random() < 0.45 ? 1 : 0;
          if (Math.random() < 0.4) a.jets = this.t + 0.7;
        }
        flip = air && a.kind === 1 && a.flip === 0 && a.vz < 300;
        boost = this.t < a.jets;
      }
      if (hop) {
        a.vz = HOP;
        this.sound('jump');
      }
      if (flip) {
        a.flip = 1e-3;
        a.vz = Math.max(a.vz, 400);
        this.sound('flip');
      }
      if (air || hop) {
        a.vz -= GRAV * dt;
        a.z += a.vz * dt;
        if (a.z <= 0) a.z = a.vz = a.flip = 0;
      }
      if (a.flip > 0) a.flip = Math.min(1, a.flip + dt / 0.62);
      const up = a.z > 0;
      const g = v.group;
      g.visible = true;
      g.position.set(a.x, a.y, v.rest + PODIUM_H + a.z);
      g.quaternion.setFromAxisAngle(Z, a.yaw);
      const turn = a.flip * a.flip * (3 - 2 * a.flip) * Math.PI * 2;
      // (the flips: over its nose, or round its length)
      if (turn > 0) g.quaternion.multiply(this.q.setFromAxisAngle(k % 2 ? AX.set(1, 0, 0) : AX.set(0, 1, 0), turn));
      // (a lean back on its springs going up, forward coming down)
      if (up) g.quaternion.multiply(this.q.setFromAxisAngle(AX.set(0, 1, 0), THREE.MathUtils.clamp(-a.vz / 4200, -0.13, 0.13)));
      v.show(time, dt, up, boost, { x: 0, y: 0, z: a.vz });
      v.showTag(false);
      stands[k].update(time + k);
      if (boost) jets.push({ i: a.i, pos: new V3(g.position.x, g.position.y, g.position.z), q: g.quaternion });
    });
    return jets;
  }

  private far(aspect: number): number {
    return (400 + 135 * this.acts.length) * Math.max(1, 1.6 / aspect);
  }
  /** how far apart they stand on the screen, in hundredths of its height (the names go under them) */
  apart(aspect: number): number {
    return (330 / (2 * this.far(aspect) * Math.tan(THREE.MathUtils.degToRad(23)))) * 100;
  }

  /** the camera: in low past the winner's nose, then back and round to take them all in, and drifting after that */
  shot(aspect: number): { pos: V3; look: V3; fov: number } {
    const sy = this.sy;
    const k = THREE.MathUtils.smootherstep(this.t, 0, 3.4);
    const far = this.far(aspect);
    const a = THREE.MathUtils.lerp(-0.95, 0.2, k) + Math.sin(Math.max(0, this.t - 3.4) * 0.22) * 0.22 * k;
    const d = THREE.MathUtils.lerp(330, far, k);
    const y = sy * 2600;
    return { pos: new V3(Math.sin(a) * d, y - sy * Math.cos(a) * d, THREE.MathUtils.lerp(64, 172, k)), look: new V3(0, y + sy * 60 * k, THREE.MathUtils.lerp(62, 84, k)), fov: THREE.MathUtils.lerp(54, 46, k) };
  }

  end(): void {
    for (const s of stands) this.field.remove(s.group);
  }
}
