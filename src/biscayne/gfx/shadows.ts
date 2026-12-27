import * as THREE from 'three/webgpu';
import { vec4 } from 'three/tsl';
import { eset, eget, EI, label } from './core';
/** The sun's (or moon's) shadows: four square maps of growing size around the player, in one array texture. Near ones are drawn often, far ones in turn; each keeps the place it was drawn from,
 *  so a map that waits stays correct. Beyond them the city map (city.ts) knows how high the shadow of the skyline reaches. */
export const LAYER = { /** in the main picture and shadows, never in the player's reflections */ main: 3, /** only in reflections (simple stand-ins) */ reflect: 2, /** only as a shadow caster */ shadow: 4 };
const HALF = [11, 38, 130, 430], EVERY = [1, 1, 3, 9], /** by moonlight, between lamps, nobody sees that a shade is a frame old */ MOON = [2, 3, 6, 18], DEPTH = 700;
export class Shadows {
  map: THREE.RenderTarget; depth: THREE.DepthTexture; cams: THREE.OrthographicCamera[] = []; private mat = new THREE.NodeMaterial(); private n = 0; private sun = new THREE.Vector3(); private i = 0; private done = [0, 0, 0, 0]; drawn = 0; calls = [0, 0, 0, 0];
  constructor(public size: number, public count = 4, private slow = 1) {
    this.map = new THREE.RenderTarget(size, size, { depth: 4, format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as any); (this.map as any).useArrayDepthTexture = true;
    const d = this.depth = new THREE.DepthTexture(size, size, THREE.FloatType, undefined, undefined, undefined, THREE.LinearFilter, THREE.LinearFilter, undefined, undefined, 4); d.name = 'sun.shadow'; d.compareFunction = THREE.GreaterEqualCompare; this.map.depthTexture = d;
    const m = this.mat; m.name = 'shadow'; m.colorNode = vec4(0, 0, 0, 1); (m as any).isShadowPassMaterial = true; m.blending = THREE.NoBlending; m.fog = false;
    for (let i = 0; i < 4; i++) { const c = new THREE.OrthographicCamera(-HALF[i], HALF[i], HALF[i], -HALF[i], 0, DEPTH); c.layers.enable(LAYER.main); c.layers.enable(LAYER.shadow); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; this.cams.push(c); }
  }
  /** `at` = the middle of interest, `fwd` = where the camera looks (flat) */
  update(r: THREE.WebGPURenderer, scene: THREE.Scene, at: THREE.Vector3, fwd: THREE.Vector3, light: THREE.Vector3, /** no light now, but a stroke may come: the maps wait for it, one a frame */ wait = false) {
    if (light.y < .01 || (!wait && eget('LIGHTCOL').x + eget('LIGHTCOL').y < 1e-4)) return; this.n++; const jump = this.sun.angleTo(light) > .0012; if (jump) this.sun.copy(light); this.drawn = 0; const moon = wait || eget('SUNTOA').w > .99, E = moon ? MOON : EVERY;
    // which maps this frame: the nearest always, the others in turn, all when the light has jumped
    for (let i = 0; i < this.count; i++) { const age = this.n - this.done[i], big = this.sun.angleTo(light) > .0012 || this.done[i] === 0; if (!(jump && i < 2) && !big && age < E[i] * this.slow && !(jump && age > 1)) continue; if (moon && !big && this.drawn > 0) break; /* one a frame */ if (i > 1 && this.drawn > (big ? 9 : 2)) continue; this.draw(r, scene, i, at, fwd); this.done[i] = this.n; this.drawn++; }
  }
  /** builds the shadow programs of what is visible in the scene now, into the last map (it is drawn anew right after) */
  warm(r: THREE.WebGPURenderer, scene: THREE.Scene) { const at = new THREE.Vector3(), i = this.count - 1; this.all = true; this.draw(r, scene, i, at, at); this.all = false; this.done[i] = 0; }
  private all = false; private draw(r: THREE.WebGPURenderer, scene: THREE.Scene, i: number, at: THREE.Vector3, fwd: THREE.Vector3) {
    const c = this.cams[i], h = HALF[i], L = this.sun, tex = 2 * h / this.size, m = c.matrixWorld, z = L, up = Math.abs(L.y) > .995 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    const p = new THREE.Vector3().copy(at).addScaledVector(fwd, h * .62); const px = Math.round(p.dot(x) / tex) * tex, py = Math.round(p.dot(y) / tex) * tex, pz = Math.round(p.dot(z) / 8) * 8 + DEPTH * .55; // whole texels: the edges do not crawl
    m.makeBasis(x, y, z); m.setPosition(new THREE.Vector3().addScaledVector(x, px).addScaledVector(y, py).addScaledVector(z, pz)); c.matrixWorldInverse.copy(m).invert(); c.near = 0; c.far = DEPTH;
    if ((c as any)._reversedDepth !== (r as any).reversedDepthBuffer || c.coordinateSystem !== r.coordinateSystem) { (c as any)._reversedDepth = (r as any).reversedDepthBuffer; c.coordinateSystem = r.coordinateSystem; } c.updateProjectionMatrix();
    const small = tex * 1.6; this.i = 0; const st = { o: scene.overrideMaterial, f: r.getRenderObjectFunction(), t: r.getRenderTarget() };
    scene.overrideMaterial = this.mat; r.setRenderObjectFunction(((o: any, s: any, cam: any, g: any, mt: any, gr: any, ln: any, cl: any, pid: any) => { if (o.castShadow !== true) return; if (mt.shadowSide === null) mt.shadowSide = mt.side; /* what the sun sees, not the back of it: no light creeps in where a thing stands on the ground */ const b = g.boundingSphere; if (b && !this.all && !o.isInstancedMesh && !o.isBatchedMesh && !o.isSkinnedMesh && b.radius * o.matrixWorld.getMaxScaleOnAxis() < small) return; this.i++; (r as any).renderObject(o, s, cam, g, mt, gr, ln, cl, pid); }) as any);
    label.now = 'shadow ' + i; r.setRenderTarget(this.map, i); r.render(scene, c); label.now = ''; scene.overrideMaterial = st.o; r.setRenderObjectFunction(st.f as any); r.setRenderTarget(st.t); this.calls[i] = this.i;
    // three rows: world -> 0..1 across the map and depth; the last holds texel size, depth range, half width
    const v = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements, k = 'C' + i;
    eset(k, v[0] * .5, v[4] * .5, v[8] * .5, v[12] * .5 + .5); eset(k + '1', -v[1] * .5, -v[5] * .5, -v[9] * .5, .5 - v[13] * .5); eset(k + '2', v[2], v[6], v[10], v[14]); eset(k + '3', tex, DEPTH, h, i < this.count ? 1 : 0);
  }
}
void EI;
