import * as THREE from 'three';
import { World } from './world';
import { survey, type Place } from './places';
import { U, mat, textureArray, texture, get } from './lit';
import { useBaked } from './hits';
import { Terrain, verges } from './terrain';
import { RoadMesh } from './road';
import { Props } from './props';
import { Flora } from './flora';
import { Fx } from './fx';
import { Pipeline } from './pipeline';
import { canopyStrip, stripRT } from './strip';
import { setShadowVP } from './carmesh';
import { LEAN } from './lean';

/** everything on screen but the cars and the words */
export interface Quality { id: string; scale: number; steps: number; shadows: boolean; shadowEvery: number; far: number; low: number; near: number; taa: boolean; blur: boolean; bloom: boolean; ao: boolean }
export const QUALITY: Record<string, Quality> = {
  high: { id: 'high', scale: 1, steps: 28, shadows: true, shadowEvery: 2, far: 640, low: 46, near: 1, taa: true, blur: true, bloom: true, ao: true },
  medium: { id: 'medium', scale: .85, steps: 20, shadows: true, shadowEvery: 3, far: 520, low: 34, near: .75, taa: true, blur: true, bloom: true, ao: true },
  low: { id: 'low', scale: .62, steps: 12, shadows: false, shadowEvery: 4, far: 400, low: 22, near: .45, taa: true, blur: false, bloom: true, ao: false },
};
export class Stage {
  w!: World; terrain!: Terrain; road!: RoadMesh; props!: Props; flora!: Flora; fx!: Fx; pipe: Pipeline; r: THREE.WebGLRenderer; cam = new THREE.PerspectiveCamera(58, 1.6, .3, 6500); q = QUALITY.high;
  constructor(canvas: HTMLCanvasElement) { this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: LEAN, alpha: false }); this.r.setPixelRatio(1); this.pipe = new Pipeline(this.r); }
  private gone: (() => void)[] = []; private first = true;
  /** build a place, taking the last one down first */
  async load(on: (k: number, s: string) => void, place: Place) {
    const rest = () => new Promise((r) => setTimeout(r, 12)); on(.04, 'Reading the map'); await rest(); const p = this.pipe; for (const f of this.gone.splice(0)) f(); const G = place.ground.map((n) => `forest/ground_${n}_`);
    const tex0 = Promise.all([textureArray(G.map((g) => g + 'c.webp'), true), LEAN ? textureArray([], false, 1, 1) : textureArray(G.map((g) => g + 'n.webp'), false), textureArray(['forest/bark_beech_c.webp', 'forest/bark_spruce_c.webp'], true, 4), LEAN ? textureArray([], false, 1, 1) : textureArray(['forest/bark_beech_n.webp', 'forest/bark_spruce_n.webp'], false, 4)]); const out0 = get('hits.json').then((r) => r.json()).then(useBaked).catch(() => { /* worked out on the spot then */ }); const track = place.track ? await survey(place.track) : undefined; const w = this.w = new World(place, track); on(.22, 'Laying the ground'); await rest();
    await out0; const T4 = await tex0, [groundC, groundN, barkC, barkN] = T4, tex = { groundC, groundN, barkC, barkN }; const scene = new THREE.Group(), road = new THREE.Group(); scene.matrixAutoUpdate = road.matrixAutoUpdate = false;
    this.terrain = new Terrain(w, tex); on(.4, 'Rolling the asphalt'); await rest(); const vg = verges(w, this.terrain.mat); scene.add(this.terrain.group, vg); this.road = new RoadMesh(w, tex); road.add(this.road.group); p.roadU = this.road.u; on(.55, w.single ? 'Building the stands' : 'Putting up the rails'); await rest(); const props = this.props = new Props(w); await props.load(tex); scene.add(props.group); on(.68, w.place.green ? 'Planting' : 'Growing the wood'); await rest();
    const fl = this.flora = new Flora(w); await fl.load(tex); fl.keep = props.side?.keep ?? null; fl.uShVP = p.shVP; fl.shMat.uniforms.uShVP = p.shVP; setShadowVP(p.shVP); fl.bake(this.r); scene.add(fl.group); const cast = new THREE.Group(); cast.add(fl.casters, props.casters); if (!LEAN) U.uStrip.value = canopyStrip(this.r, fl); const strip = LEAN ? null : stripRT!; on(.86, 'Waiting for the light'); p.scene.add(scene); p.road.add(road); p.casters.add(cast); p.still = cast;
    this.gone.push(() => { p.scene.remove(scene); p.road.remove(road); p.casters.remove(cast); for (const g of [scene, road]) g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); for (const t of T4) t.dispose(); strip?.dispose(); U.uCover.value?.dispose(); fl.dispose(); props.dispose(); this.terrain.mat.dispose(); this.road.mat.dispose(); this.road.lake.dispose(); });
    if (this.first) { this.first = false; this.fx = new Fx(); p.fx.add(this.fx.group); p.fxU = this.fx.u; const sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 16), mat({ name: 'sky', side: THREE.BackSide, depthWrite: false, vs: `out vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = p.xyww; }`, lfs: `in vec3 vD; void main() { vec3 d = normalize(vD); oC = vec4(mix(uHazeC, skyCol(d), smoothstep(-.01, .11, d.y)), 1.); }`, fs: `in vec3 vD; void main() { vec3 d = normalize(vD); vec3 c = skyCol(d); c = mix(mix(uFogC, skyAt(vec3(d.x, .035, d.z), 5.), .8), c, smoothstep(-.02, .10, d.y)); oC = vec4(safe(c), 1.); }` })); sky.frustumCulled = false; sky.renderOrder = 50; p.scene.add(sky); }
    { const d = this.road.u.uDust.value as THREE.Vector3; this.fx.u.uDust.value.copy(d).multiplyScalar(w.place.ground[3] === 'red' || w.place.ground[3] === 'sand' || w.place.ground[3] === 'desert' ? 1 : .8); }
    this.quality(this.q);
  }
  /** the photographed skies, fetched as they are wanted */
  private skies = new Map<string, Promise<THREE.Texture>>();
  async sky(id: string) { let t = this.skies.get(id); if (!t) { this.skies.set(id, t = texture(`sky/${id}.webp`, { wrap: true, width: LEAN ? 1024 : this.q.id === 'low' ? 2048 : 0 }).then((q) => { q.wrapT = THREE.ClampToEdgeWrapping; q.magFilter = THREE.LinearFilter; return q; })); t.catch(() => this.skies.delete(id)); } const now = U.uCloud.value = await t; /* the two last used are kept, older ones let go */ this.skies.delete(id); this.skies.set(id, t); for (const [k, o] of [...this.skies].slice(0, -2)) { this.skies.delete(k); o.then((q) => q !== now && q.dispose()); } }
  quality(q: Quality) { this.q = q; const p = this.pipe; p.scale = q.scale; p.steps = q.steps; p.shadowEvery = q.shadowEvery; if (!LEAN) { p.taa = q.taa; p.blur = q.blur ? 1 : 0; p.bloomOn = q.bloom; p.ao = q.ao; } p.mirror = q.id !== 'low'; p.mirrorEvery = q.id === 'medium' ? 2 : 1; p.rich = q.id !== 'low'; if (this.flora?.impMat) { this.flora.far = q.far; this.flora.impMat.uniforms.uFar.value = q.far; this.flora.lowR = q.low; this.flora.near = q.near; this.props.reach = q.id === 'low' ? .45 : q.id === 'medium' ? .7 : 1; } }
  /** the lean way, on a machine whose processor is what holds it back: the woods and the trackside end sooner */
  thin(k: number) { const f = [1, .75, .55][k] ?? 1, q = this.q; if (!this.flora?.impMat) return; this.flora.far = q.far * f; this.flora.impMat.uniforms.uFar.value = q.far * f; this.flora.lowR = q.low * (k ? .6 : 1); this.props.reach = .45 * (k ? .5 + .5 * f : 1); }
  resize() { const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio || 1, LEAN ? 1 : 1.5); let W = w * k, H = h * k; const cap = LEAN ? 1.05e6 : 2.1e6; const s = Math.min(1, Math.sqrt(cap / (W * H))); W = Math.round(W * s); H = Math.round(H * s); if (!LEAN) this.r.setSize(W, H, false); this.cam.aspect = w / h; this.pipe.resize(W, H); }
  prime(x: number, z: number) { this.terrain.update(x, z, true); const c = this.cam; void c; }
  behind: ((r: THREE.WebGLRenderer) => void) | null = null;
  frame(dt: number, vel: THREE.Vector3, prime = false) { const c = this.cam; c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); this.terrain.update(c.position.x, c.position.z, prime); this.props.cull(c.position.x, c.position.z); this.props.eye.value.copy(c.position); this.flora.update(c, U.uShOn.value > .5 && !LEAN && this.pipe.shadowDue(1), prime); this.fx.update(dt, c.position, vel, this.w.height(c.position.x, c.position.z)); U.uFog.value.z = this.w.nature(c.position.x, c.position.z); if (this.behind) this.behind(this.r); this.pipe.render(c, dt); }
}
