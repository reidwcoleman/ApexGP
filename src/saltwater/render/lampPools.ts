import * as THREE from 'three';

/**
 * Street lamps at night: a soft warm pool of light on the ground under every lamp, drawn as one instanced,
 * additive, flat disc each. This replaced six real point lights: a scene light costs every lit pixel of every
 * material a loop iteration, even at zero intensity in daylight (they were ~16 ms of an M1's frame).
 */
export class LampPools {
  readonly mesh: THREE.InstancedMesh;
  private readonly mat: THREE.MeshBasicMaterial;

  constructor(lamps: THREE.Vector3[], groundY: (x: number, z: number) => number) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.62)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true });
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, this.mat, Math.max(1, lamps.length));
    const m = new THREE.Matrix4();
    lamps.forEach((l, i) => {
      // (just over the kerb height, so the sidewalk half of the pool isn't cut off by the kerb)
      const y = Math.max(0, groundY(l.x, l.z)) + 0.17;
      const r = 13 + (i % 3);
      m.makeScale(r, 1, r).setPosition(l.x, y, l.z);
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.count = lamps.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    this.mesh.renderOrder = 3;
    this.mesh.castShadow = this.mesh.receiveShadow = false;
    // (left visible until the first update, so the loading screen compiles its shader too)
  }

  /** 0 by day, up to full at night */
  update(night: number) {
    const k = THREE.MathUtils.clamp((night - 0.25) * 2, 0, 1);
    this.mesh.visible = k > 0.01;
    this.mat.color.setRGB(1.0, 0.66, 0.36).multiplyScalar(0.55 * k);
  }
}
