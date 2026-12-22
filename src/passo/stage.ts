import * as THREE from 'three';
import { World } from './world';
import { U, mat, textureArray, texture } from './lit';
import { Terrain, verges } from './terrain';
import { RoadMesh } from './road';
import { Props } from './props';
import { Flora } from './flora';
import { Fx } from './fx';
import { Pipeline } from './pipeline';
import { canopyStrip } from './strip';
import { setShadowVP } from './carmesh';

/** everything on screen but the cars and the words */
export interface Quality { id: string; scale: number; steps: number; shadows: boolean; shadowEvery: number; far: number; low: number; near: number; taa: boolean; blur: boolean; bloom: boolean }
export const QUALITY: Record<string, Quality> = {
  high: { id: 'high', scale: 1, steps: 28, shadows: true, shadowEvery: 2, far: 640, low: 46, near: 1, taa: true, blur: true, bloom: true },
  medium: { id: 'medium', scale: .85, steps: 20, shadows: true, shadowEvery: 3, far: 520, low: 34, near: .75, taa: true, blur: true, bloom: true },
  low: { id: 'low', scale: .62, steps: 12, shadows: false, shadowEvery: 4, far: 400, low: 22, near: .45, taa: true, blur: false, bloom: true },
};
export class Stage {
  w!: World; terrain!: Terrain; road!: RoadMesh; props!: Props; flora!: Flora; fx!: Fx; pipe: Pipeline; r: THREE.WebGLRenderer; cam = new THREE.PerspectiveCamera(58, 1.6, .3, 6500); q = QUALITY.high;
  constructor(canvas: HTMLCanvasElement) { this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false, alpha: false }); this.r.setPixelRatio(1); this.pipe = new Pipeline(this.r); }
  async load(on: (k: number, s: string) => void) {
    on(.04, 'Reading the map'); await new Promise((r) => setTimeout(r, 20)); const w = this.w = new World(); on(.22, 'Laying the ground');
    const G = ['floor', 'moss', 'rock', 'gravel', 'asphalt'].map((n) => `forest/ground_${n}_`); const [groundC, groundN, barkC, barkN, cloud] = await Promise.all([textureArray(G.map((g) => g + 'c.webp'), true), textureArray(G.map((g) => g + 'n.webp'), false), textureArray(['forest/bark_beech_c.webp', 'forest/bark_spruce_c.webp'], true, 4), textureArray(['forest/bark_beech_n.webp', 'forest/bark_spruce_n.webp'], false, 4), texture('sky.webp', { wrap: true })]); cloud.wrapT = THREE.ClampToEdgeWrapping; U.uCloud.value = cloud;
    const tex = { groundC, groundN, barkC, barkN }; const p = this.pipe; this.terrain = new Terrain(w, tex); on(.4, 'Rolling the asphalt'); await new Promise((r) => setTimeout(r)); p.scene.add(this.terrain.group, verges(w, this.terrain.mat)); this.road = new RoadMesh(w, tex); p.road.add(this.road.group); p.roadU = this.road.u; on(.55, 'Putting up the rails'); await new Promise((r) => setTimeout(r)); this.props = new Props(w); await this.props.load(tex); p.scene.add(this.props.group); on(.68, 'Growing the wood');
    this.flora = new Flora(w); await this.flora.load(tex); this.flora.uShVP = p.shVP; this.flora.shMat.uniforms.uShVP = p.shVP; setShadowVP(p.shVP); this.flora.bake(this.r); p.scene.add(this.flora.group); p.casters.add(this.flora.casters); U.uStrip.value = canopyStrip(this.r, this.flora); on(.86, 'Waiting for rain'); this.fx = new Fx(); p.fx.add(this.fx.group); p.fxU = this.fx.u;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 16), mat({ name: 'sky', side: THREE.BackSide, depthWrite: false, vs: `out vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = p.xyww; }`, fs: `in vec3 vD; void main() { vec3 d = normalize(vD); vec3 c = skyCol(d); c = mix(uFogC + uSunC * .045 * pow(sat(dot(d, uSunD)), 5.), c, smoothstep(-.02, .20, d.y)); oC = vec4(safe(c), 1.); }` })); sky.frustumCulled = false; sky.renderOrder = 50; p.scene.add(sky);
  }
  quality(q: Quality) { this.q = q; const p = this.pipe; p.scale = q.scale; p.steps = q.steps; p.shadowEvery = q.shadowEvery; p.taa = q.taa; p.blur = q.blur ? 1 : 0; p.bloomOn = q.bloom; if (this.flora?.impMat) { this.flora.far = q.far; this.flora.impMat.uniforms.uFar.value = q.far; this.flora.lowR = q.low; this.flora.near = q.near; } }
  resize() { const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio || 1, 1.5); let W = w * k, H = h * k; const cap = 2.1e6; const s = Math.min(1, Math.sqrt(cap / (W * H))); W = Math.round(W * s); H = Math.round(H * s); this.r.setSize(W, H, false); this.cam.aspect = w / h; this.pipe.resize(W, H); }
  prime(x: number, z: number) { this.terrain.update(x, z, true); const c = this.cam; void c; }
  behind: ((r: THREE.WebGLRenderer) => void) | null = null;
  frame(dt: number, vel: THREE.Vector3, prime = false) { const c = this.cam; c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); this.terrain.update(c.position.x, c.position.z, prime); this.props.cull(c.position.x, c.position.z); this.props.eye.value.copy(c.position); this.flora.update(c, U.uShOn.value > .5 && this.pipe.shadowDue(1), prime); this.fx.update(dt, c.position, vel, this.w.height(c.position.x, c.position.z)); U.uFog.value.z = this.w.nature(c.position.x, c.position.z); if (this.behind) this.behind(this.r); this.pipe.render(c, dt); }
}
