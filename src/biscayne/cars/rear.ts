import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import type { Ctx } from '../ctx';
import { W, label } from '../gfx/core';
import { ENV_WGSL, lightNodes } from '../gfx/light';
import { LAYER } from '../gfx/shadows';
const { uniform, uniformArray, texture, vec2, vec3, vec4, cameraPosition, positionWorld, normalize, reflect, saturate, mix, abs, max, smoothstep, float, int } = TSL as any;
/** What the mirrors show. One wide, small picture backwards from the tail of the player's car, every third frame and only in the driver's seat; every mirror works out for itself which part of it the driver sees (reflected ray -> place in that picture),
 *  so the inner mirror and both door mirrors come from one drawing. The sky behind comes from the engine's sky picture. */
const WIDE = 1024, HIGH = 288;
const SKY = () => W('fn rearSky(t: texture_2d<f32>, s: sampler, d: vec3f) -> vec3f { return envLevel(t, s, normalize(vec3f(d.x, max(d.y, 0.012), d.z)), 0, 0.0).rgb; }', [ENV_WGSL]);
export class RearView {
  rt = new THREE.RenderTarget(WIDE, HIGH, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); cam = new THREE.PerspectiveCamera(26, WIDE / HIGH, .4, 500);
  on = uniform(0); private vp = uniform(new THREE.Matrix4()); /** middle and facing of each mirror, world: 0 inner, 1 left, 2 right */ at = [0, 1, 2].map(() => new THREE.Vector4()); face = [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0)); private uAt = uniformArray(this.at as any, 'vec4') as any; private uFace = uniformArray(this.face as any, 'vec4') as any; private n = 0; calls = 0; ready = false;
  constructor() { this.rt.texture.name = 'rear'; this.cam.layers.enable(LAYER.reflect); this.cam.matrixAutoUpdate = false; }
  /** light that comes out of a mirror, rgb + 1 where there is a picture. which = number node 0..2 */
  look(which: any) {
    if (!lightNodes) return vec4(0); /* the plain engine (no WebGPU) has no sky picture */
    const P = positionWorld, k = int(which).toVar(), c = this.uAt.element(k), f = this.uFace.element(k), N = normalize(f.xyz.add(P.sub(c.xyz).mul(f.w))), R = normalize(reflect(P.sub(cameraPosition), N)), q = this.vp.mul(vec4(P.add(R.mul(26)), 1)), uv = vec2(q.x.div(q.w).mul(.5).add(.5), q.y.div(q.w).mul(-.5).add(.5));
    const t = texture(this.rt.texture, uv.clamp(.002, .998)), sky = SKY()({ t: lightNodes.atlas, s: lightNodes.atlasS, d: R }), edge = max(abs(uv.x.sub(.5)), abs(uv.y.sub(.5))), inside = smoothstep(.5, .47, edge).mul(q.w.greaterThan(0).select(1, 0)); // the glass is a little green and takes a sixth of the light
    return vec4(mix(sky.mul(.35), t.rgb.add(sky.mul(saturate(float(1).sub(t.a)))), inside).mul(vec3(.80, .84, .82)), this.on); }
  /** eye = the driver's; body = the car's body matrix; mirrors = middles of the mirrors in body space or null. head = where the first person's picture is really taken from, body space (cameras.ts leans 8 cm forward and 3 cm down): the inner mirror hangs half a metre before it, and set for the old place it showed 5 degrees too high, only sky */
  aim(eye: THREE.Vector3, body: THREE.Matrix4, mirrors: (THREE.Vector3 | null)[], head: THREE.Vector3) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), h = head.clone().applyMatrix4(body), out = [[0, .019, -1, 0], [.20, -.035, -1, .10], [-.27, -.035, -1, .42]]; mirrors.forEach((m, i) => { if (!m) return; a.copy(m).applyMatrix4(body); this.at[i].set(a.x, a.y, a.z, 0); b.set(out[i][0], out[i][1], out[i][2]).normalize().transformDirection(body); a.subVectors(i ? eye : h, a).normalize().add(b).normalize(); this.face[i].set(a.x, a.y, a.z, out[i][3]); }); }
  /** draws the picture (every third call) */
  draw(c: Ctx, body: THREE.Matrix4, tail: number) {
    const eng = c.sys.engine, r = c.renderer; if (!eng?.lighting || (this.n++ % 3 && this.ready)) return; const k = this.cam; k.matrix.copy(body).multiply(new THREE.Matrix4().makeTranslation(0, 1.12, tail)); k.matrix.decompose(k.position, k.quaternion, k.scale); k.scale.set(1, 1, 1); k.matrix.compose(k.position, k.quaternion, k.scale); k.updateMatrixWorld(true); k.matrixWorldInverse.copy(k.matrixWorld).invert(); // (a camera looks along -z: backwards)
    const q = k.position, st = { f: r.getRenderObjectFunction(), a: r.getClearAlpha() }; eng.lighting.capture = true; r.setClearColor(0x000000, 0); this.calls = 0;
    r.setRenderObjectFunction(((o: any, s: any, cam: any, g: any, mt: any, gr: any, ln: any, cl: any, pid: any) => { if (o.userData.noReflect) return; if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere, inst = o.isInstancedMesh || o.isBatchedMesh || g.isInstancedBufferGeometry || o.isSkinnedMesh; if (!inst) { const m = o.matrixWorld.elements, x = m[0] * b.center.x + m[4] * b.center.y + m[8] * b.center.z + m[12] - q.x, y = m[1] * b.center.x + m[5] * b.center.y + m[9] * b.center.z + m[13] - q.y, z = m[2] * b.center.x + m[6] * b.center.y + m[10] * b.center.z + m[14] - q.z; if (b.radius * o.matrixWorld.getMaxScaleOnAxis() < Math.hypot(x, y, z) * .012) return; } this.calls++; (r as any).renderObject(o, s, cam, g, mt, gr, ln, cl, pid); }) as any);
    const was = label.now; label.now = 'rear'; r.setRenderTarget(this.rt); r.render(c.scene, k); r.setRenderTarget(null); label.now = was; r.setRenderObjectFunction(st.f as any); r.setClearColor(0x000000, st.a); eng.lighting.capture = false; this.vp.value.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse); this.ready = true; this.on.value = 1;
  }
}
/** middles of the mirrors that belong to the body, body space: [inner, left, right], from the corners of the mirror material */
export function mirrorSpots(geo: THREE.BufferGeometry, scale: number, id: number): (THREE.Vector3 | null)[] {
  const p = geo.attributes.position, k = geo.attributes.kind, box = [0, 1, 2].map(() => new THREE.Box3()), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { if (Math.round(k.getX(i) * 255) !== id) continue; v.set(p.getX(i), p.getY(i), p.getZ(i)).multiplyScalar(scale); box[Math.abs(v.x) < .4 ? 0 : v.x > 0 ? 1 : 2].expandByPoint(v); }
  return box.map((b) => (b.isEmpty() ? null : b.getCenter(new THREE.Vector3())));
}
