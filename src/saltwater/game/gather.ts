import * as THREE from 'three';
import type { Game } from './game';
import type { AiDriver } from './traffic';
import { LITE } from '../lite/lite';

/**
 * "Everyone to the end of the street": said in the chat, every person about (and the traffic) comes running to the far
 * end of the street you are looking down, and stands there dancing until you do something about it. "boom" does it for you.
 */
export class Gather {
  at: THREE.Vector3 | null = null;
  private t = 0;
  private mark: THREE.Mesh;

  constructor(private g: Game) {
    this.mark = new THREE.Mesh(
      new THREE.CylinderGeometry(9, 9, 60, 48, 1, true).translate(0, 30, 0),
      new THREE.ShaderMaterial({
        uniforms: { uK: { value: 1 } },
        vertexShader: 'varying float vY; void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uK; varying float vY; void main() { gl_FragColor = vec4(vec3(1.0, 0.16, 0.6) * pow(1.0 - vY, 3.0) * 0.4 * uK, 1.0); }',
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    this.mark.visible = false;
    this.mark.frustumCulled = false;
    g.d.scene.add(this.mark);
  }

  /** the far end of the street you're looking down (a way off, so you can stand back) */
  private spot(): THREE.Vector3 {
    const g = this.g, m = g.d.city.map, P = g.player.pos;
    const lx = -Math.sin(g.camYaw), lz = -Math.cos(g.camYaw);
    const far = LITE ? 62 : 78;
    let best: THREE.Vector3 | null = null, bs = Infinity;
    for (const r of m.roads) {
      if (r.bridge) continue;
      const L = Math.hypot(r.x1 - r.x0, r.z1 - r.z0) || 1;
      let dx = (r.x1 - r.x0) / L, dz = (r.z1 - r.z0) / L;
      const s = THREE.MathUtils.clamp((P.x - r.x0) * dx + (P.z - r.z0) * dz, 0, L);
      const off = Math.hypot(P.x - (r.x0 + dx * s), P.z - (r.z0 + dz * s));
      if (off > 130) continue;
      let room = L - s;
      if (dx * lx + dz * lz < 0) {
        dx = -dx;
        dz = -dz;
        room = s;
      }
      // near you, and the way you're looking, and long enough to have an end
      const go = Math.min(far, room - 4);
      if (go < 34) continue;
      const score = off + (1 - (dx * lx + dz * lz)) * 90 + (far - go) * 0.5;
      if (score >= bs) continue;
      bs = score;
      const x = r.x0 + ((r.x1 - r.x0) / L) * s + dx * go, z = r.z0 + ((r.z1 - r.z0) / L) * s + dz * go;
      best = new THREE.Vector3(x, 0, z);
    }
    return best ?? new THREE.Vector3(P.x + lx * far, 0, P.z + lz * far);
  }

  start(): number {
    const g = this.g;
    this.end();
    const at = (this.at = this.spot());
    this.t = 100;
    this.mark.position.copy(at);
    this.mark.visible = true;
    g.peds.gather = { x: at.x, z: at.z };
    g.peds.rally(LITE ? 18 : 40);
    // the traffic too: whoever is near comes over and stops
    let n = 0;
    for (const v of [...g.traffic.cars].sort((a, b) => a.pos.distanceTo(at) - b.pos.distanceTo(at))) {
      const ai = v.ai as AiDriver | null;
      if (!ai || ai.dest || n >= (LITE ? 4 : 9) || v.health <= 0) continue;
      ai.dest = { x: at.x, z: at.z, arrived: false, runReds: true };
      ai.cruise = 19;
      n++;
    }
    return Math.round(Math.hypot(at.x - g.player.pos.x, at.z - g.player.pos.z));
  }

  boom() {
    const at = this.at;
    if (!at) return false;
    this.g.arsenal.insane.nukeAt(at, 0.6);
    this.end();
    return true;
  }

  end() {
    if (!this.at) return;
    this.at = null;
    this.mark.visible = false;
    this.g.peds.gather = null;
    for (const v of this.g.traffic.cars) {
      const ai = v.ai as AiDriver | null;
      if (ai?.dest?.runReds) ai.dest = undefined;
    }
  }

  update(dt: number) {
    if (!this.at) return;
    this.t -= dt;
    const P = this.g.player.pos, c = this.g.d.camera.position;
    // (a beacon from far off, out of the way when you come close)
    (this.mark.material as THREE.ShaderMaterial).uniforms.uK.value = THREE.MathUtils.smoothstep(Math.hypot(c.x - this.at.x, c.z - this.at.z), 24, 60);
    if (this.t <= 0 || Math.hypot(P.x - this.at.x, P.z - this.at.z) > 190) this.end();
  }
  blips() {
    return this.at ? [{ x: this.at.x, z: this.at.z, kind: 'crowd' as const }] : [];
  }
}
