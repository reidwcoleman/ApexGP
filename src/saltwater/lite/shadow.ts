import * as THREE from 'three';
import { L } from './lite';

/**
 * The city's shadows on the ground. Seen along the sun's rays, every building and tree is pressed flat onto the street
 * into one picture from above (1 = shade), which the ground, the cars and the people look up. It is redrawn as you move
 * and as the sun does, a few pieces a frame into a second picture that then takes over, so no frame pays for it.
 */
const HALF = 230, SIZE = 1024, STEP = 45, PER_FRAME = 14;

const VS = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uAt;
void main() {
  vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  p = modelMatrix * p;
  vec2 q = p.xz - uSunDir.xz / max(uSunDir.y, 0.1) * max(p.y, 0.0);
  gl_Position = vec4((q - uAt.xy) / uAt.z, 0.0, 1.0);
}`;

export class GroundShadow {
  private rt = [0, 1].map(() => new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RedFormat }));
  private back = 0;
  private scene = new THREE.Scene();
  private cam = new THREE.Camera();
  private items: { m: THREE.InstancedMesh; x: number; z: number; r: number }[] = [];
  private queue: THREE.InstancedMesh[] | null = null;
  private at = new THREE.Vector3(1e9, 0, HALF);
  private sun = new THREE.Vector3();
  private next = { uSunDir: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector3() } };

  /** casters: instanced pieces of the city, each with its middle and the reach of its shadow */
  constructor(private r: THREE.WebGLRenderer, casters: { mesh: THREE.InstancedMesh; x: number; z: number; r: number }[]) {
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', uniforms: this.next, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false });
    for (const c of casters) {
      const m = new THREE.InstancedMesh(c.mesh.geometry, mat, 1);
      m.instanceMatrix = c.mesh.instanceMatrix;
      m.count = c.mesh.count;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.matrixWorldAutoUpdate = false;
      this.items.push({ m, x: c.x, z: c.z, r: c.r });
    }
    this.scene.matrixWorldAutoUpdate = false;
  }

  /** once a frame, before it is drawn */
  update(focus: THREE.Vector3, sun: THREE.Vector3, now = false) {
    if (!this.queue) {
      const moved = Math.max(Math.abs(focus.x - this.at.x), Math.abs(focus.z - this.at.y));
      if (moved < STEP && this.sun.dot(sun) > 0.9998) return;
      const u = this.next;
      u.uSunDir.value.copy(sun);
      u.uAt.value.set(focus.x, focus.z, HALF);
      this.queue = this.items.filter((i) => Math.abs(i.x - focus.x) < HALF + i.r && Math.abs(i.z - focus.z) < HALF + i.r).map((i) => i.m);
      const was = this.r.getRenderTarget();
      this.r.setRenderTarget(this.rt[this.back]);
      this.r.setClearColor(0x000000, 1);
      this.r.clear(true, false, false);
      this.r.setRenderTarget(was);
    }
    const part = this.queue.splice(0, now ? 1e4 : PER_FRAME);
    if (part.length) {
      this.scene.children = part;
      const was = this.r.getRenderTarget(), auto = this.r.autoClear;
      this.r.autoClear = false;
      this.r.setRenderTarget(this.rt[this.back]);
      this.r.render(this.scene, this.cam);
      this.r.setRenderTarget(was);
      this.r.autoClear = auto;
    }
    if (this.queue.length) return;
    // done: this picture takes over
    this.queue = null;
    const a = this.next.uAt.value;
    this.at.copy(a);
    this.sun.copy(this.next.uSunDir.value);
    L.tShadow.value = this.rt[this.back].texture;
    L.uShadow.value.copy(a);
    // (the shadows belong to the sun they were drawn with; the light's own angle hardly differs)
    this.back ^= 1;
  }
}
