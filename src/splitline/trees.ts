import * as THREE from 'three';
import type { TreeSlot } from './road';
import type { TreeKit } from '../world/env/treeproto.ts';
import { createTreeUniforms, impostorMaterial, setLeafFill, TREE_FADE, treeDepthMaterial, treeMaterial, weatherUniforms, type TreeUniforms } from './treemat';

/**
 * The tree lines: ApexGP's scanned trees (public/trees, Poly Haven scans baked by tools/bake_trees.mjs).
 *
 *   near   real 3D trees, trunk, limbs and hundreds of leaf-spray cards each, for every tree within
 *          ~105 m of the camera: one BatchedMesh, three levels of detail by distance, moving in the
 *          wind, lit through their leaves, and casting shadows (a second batch of the coarse level
 *          drawn into the sun's shadow map only);
 *   far    every tree as a camera-facing card showing the scan's baked views (8 around, blended),
 *          relit from baked normals with the same lights, so the hand-over does not show.
 *
 * A tree dissolves between the two with a dither over TREE_FADE seconds. Trees come and go with the
 * road's chunks: set() takes the whole list again, and the near pool follows its trees to their new
 * places in it.
 */
type Slot = TreeSlot & { _i?: number; _g?: number; _e?: Entry | null; _tint?: THREE.Color };
interface Entry { slot: Slot | null; id: number; sid: number; lod: number; leaving: number; shade: boolean }

const R_IN = 105, R_OUT = 118, R_SHADE = 78;
const LOD_AT = [34, 68];
const fadeCode = (flag: number, dirIn: number, t0: number) => flag + 3 * dirIn + 6 * (t0 > 0 ? Math.max(1, Math.round(t0 * 60)) : 0);

/**
 * A stray pixel of these shaders comes out NaN now and then (a degenerate leaf card seen edge-on); the
 * bloom's blur then spreads it over the whole frame, which goes black. Such a pixel is painted as leaf
 * shade instead.
 */
function guard<M extends THREE.Material>(mat: M): M {
  const obc = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    obc.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ float nn = gl_FragColor.r + gl_FragColor.g + gl_FragColor.b; if ( isnan( nn ) || isinf( nn ) ) gl_FragColor.rgb = vec3( 0.03, 0.04, 0.02 ); gl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 40.0 ) ); }');
  };
  return mat;
}

export class Trees {
  group = new THREE.Group();
  u: TreeUniforms = createTreeUniforms();
  wind = weatherUniforms.uWind.value;
  wet = weatherUniforms.uWetness;
  private imp: THREE.Mesh;
  private iPos: THREE.InstancedBufferAttribute; private iInfo: THREE.InstancedBufferAttribute; private iTint: THREE.InstancedBufferAttribute; private iFade: THREE.InstancedBufferAttribute;
  private bm: THREE.BatchedMesh | null = null;
  private sm: THREE.BatchedMesh | null = null;
  private geoIds: number[][] = [];
  private pool: Entry[] = [];
  private free: Entry[] = [];
  private slots: Slot[] = [];
  private gen = 0;
  private conifer: boolean[];

  constructor(private max: number, private kit: TreeKit, near: number) {
    this.conifer = kit.protos.map((p) => p.id.startsWith('fir') || p.id.startsWith('spruce'));
    // ---- far: impostor cards
    const base = new THREE.InstancedBufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    base.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    base.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    base.setIndex([0, 1, 2, 0, 2, 3]);
    const dyn = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.iPos = dyn(4); this.iInfo = dyn(4); this.iTint = dyn(3); this.iFade = dyn(2);
    base.setAttribute('iPos', this.iPos); base.setAttribute('iInfo', this.iInfo); base.setAttribute('iTint', this.iTint); base.setAttribute('iFade', this.iFade);
    base.instanceCount = 0;
    base.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.imp = new THREE.Mesh(base, guard(impostorMaterial(kit, this.u)));
    this.imp.frustumCulled = false;
    this.imp.receiveShadow = false;
    this.imp.renderOrder = 1;
    this.group.add(this.imp);

    // ---- near: the 3D trees and their shadow casters
    if (near > 0) {
      let V = 0, I = 0, sV = 0, sI = 0;
      for (const p of kit.protos) {
        for (const g of p.lods) { V += g.attributes.position.count; I += g.index!.count; }
        const g = p.lods[p.lods.length - 1];
        sV += g.attributes.position.count; sI += g.index!.count;
      }
      const mat = treeMaterial(kit, this.u);
      guard(mat);
      const b = new THREE.BatchedMesh(near, V, I, mat);
      this.geoIds = kit.protos.map((p) => p.lods.map((g) => b.addGeometry(g)));
      const sb = new THREE.BatchedMesh(near, sV, sI, mat);
      const shadeIds = kit.protos.map((p) => sb.addGeometry(p.lods[p.lods.length - 1]));
      // (a BatchedMesh builds its draw list per camera in onBeforeRender: the shadow batch draws nothing
      // for the camera and builds its real list for the sun)
      sb.onBeforeRender = function () { (this as unknown as { _multiDrawCount: number })._multiDrawCount = 0; };
      sb.onBeforeShadow = function (renderer, _o, _c, shadowCamera, geometry, depthMaterial) {
        THREE.BatchedMesh.prototype.onBeforeRender.call(this, renderer, null as unknown as THREE.Scene, shadowCamera, geometry, depthMaterial, null as unknown as THREE.Group);
      };
      const m = new THREE.Matrix4(), c = new THREE.Vector4(1, 1, 1, fadeCode(1, 1, 0));
      for (let k = 0; k < near; k++) {
        const id = b.addInstance(this.geoIds[0][0]);
        b.setMatrixAt(id, m); b.setColorAt(id, c as unknown as THREE.Color); b.setVisibleAt(id, false);
        const sid = sb.addInstance(shadeIds[0]);
        sb.setMatrixAt(sid, m); sb.setVisibleAt(sid, false);
        const e: Entry = { slot: null, id, sid, lod: 0, leaving: 0, shade: false };
        this.pool.push(e); this.free.push(e);
      }
      (this as unknown as { shadeIds: number[] }).shadeIds = shadeIds;
      b.perObjectFrustumCulled = true; b.sortObjects = true; b.castShadow = false; b.receiveShadow = true; b.frustumCulled = false; b.renderOrder = -1;
      // (receiveShadow as the batch above: it shares that material, and a differing flag re-resolves the program at every switch)
      sb.perObjectFrustumCulled = true; sb.sortObjects = false; sb.castShadow = true; sb.receiveShadow = true; sb.frustumCulled = false;
      sb.customDepthMaterial = treeDepthMaterial(kit, this.u);
      this.group.add(b, sb);
      this.bm = b; this.sm = sb;
    }
  }

  /** the light on the leaves: where the sun is, and how much of the light is direct sun (0..1) */
  light(sunDir: THREE.Vector3, sunShare: number) {
    this.u.uSunW.value.copy(sunDir);
    setLeafFill(this.u, sunShare);
  }

  /** take the whole list of trees again (a chunk came or went) */
  set(list: TreeSlot[]) {
    const slots = list as Slot[];
    const n = Math.min(slots.length, this.max);
    const P = this.iPos.array as Float32Array, F = this.iInfo.array as Float32Array, T = this.iTint.array as Float32Array, D = this.iFade.array as Float32Array;
    const gen = ++this.gen;
    for (let i = 0; i < n; i++) {
      const t = slots[i];
      t._i = i; t._g = gen;
      if (!t._tint) {
        // no two trees quite the same green: some yellower, some bluer, some in the shade of the wood
        const h = Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453, r = h - Math.floor(h), r2 = (r * 7.13) % 1;
        const v = 0.8 + r * 0.38;
        t._tint = new THREE.Color(v * (0.95 + r2 * 0.16), v * (1.0 + (1 - r2) * 0.05), v * (0.86 + r * 0.12));
      }
      P[i * 4] = t.x; P[i * 4 + 1] = t.y; P[i * 4 + 2] = t.z; P[i * 4 + 3] = t.scale;
      F[i * 4] = t.row; F[i * 4 + 1] = (t.rot * 3.7) % 1 > 0.5 ? 1 : 0; F[i * 4 + 2] = this.conifer[t.row] ? 2 : 1; F[i * 4 + 3] = t.rot;
      T[i * 3] = t._tint.r; T[i * 3 + 1] = t._tint.g; T[i * 3 + 2] = t._tint.b;
      const e = t._e;
      // (a tree standing in 3D keeps its card hidden)
      D[i * 2] = 0; D[i * 2 + 1] = e && !e.leaving ? 0 : 1;
    }
    for (let i = n; i < slots.length; i++) { slots[i]._i = -1; slots[i]._g = gen; }
    // 3D trees whose chunk has gone
    for (const e of this.pool) if (e.slot && (e.slot._g !== gen || (e.slot._i ?? -1) < 0)) this.release(e);
    (this.imp.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.iPos.needsUpdate = this.iInfo.needsUpdate = this.iTint.needsUpdate = this.iFade.needsUpdate = true;
    this.slots = slots;
  }

  private release(e: Entry) {
    if (!e.slot) return;
    e.slot._e = null; e.slot = null; e.leaving = 0;
    this.bm!.setVisibleAt(e.id, false);
    if (e.shade) { this.sm!.setVisibleAt(e.sid, false); e.shade = false; }
    this.free.push(e);
  }

  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private S = new THREE.Vector3(); private Pv = new THREE.Vector3(); private C = new THREE.Vector4();
  private UP = new THREE.Vector3(0, 1, 0);
  /** once a frame: the clock, and which trees stand in 3D round the camera */
  update(cam: THREE.Vector3, time: number) {
    const u = this.u;
    u.uTime.value = time;
    u.uFrame.value = (u.uFrame.value + 1) % 64;
    u.uShade.value.set(cam.x, cam.z, R_SHADE - 14, R_SHADE - 3);
    const bm = this.bm, sm = this.sm;
    if (!bm || !sm) return;
    const D = this.iFade.array as Float32Array;
    let fadeDirty = false;
    const n = Math.min(this.slots.length, this.max);
    for (let i = 0; i < n; i++) {
      const t = this.slots[i];
      const dx = t.x - cam.x, dz = t.z - cam.z, d2 = dx * dx + dz * dz;
      let e = t._e ?? null;
      if (!e) {
        if (d2 > R_IN * R_IN || !this.free.length) continue;
        // stands up in 3D: its card dissolves out as the tree dissolves in
        e = this.free.pop()!;
        e.slot = t; t._e = e; e.leaving = 0;
        const d = Math.sqrt(d2);
        e.lod = d < LOD_AT[0] ? 0 : d < LOD_AT[1] ? 1 : 2;
        this.Q.setFromAxisAngle(this.UP, t.rot);
        const flip = (t.rot * 3.7) % 1 > 0.5 ? -1 : 1;
        this.S.set(t.scale * flip, t.scale * (0.94 + ((t.rot * 13.7) % 1) * 0.12), t.scale);
        this.M.compose(this.Pv.set(t.x, t.y, t.z), this.Q, this.S);
        bm.setGeometryIdAt(e.id, this.geoIds[t.row][e.lod]);
        bm.setMatrixAt(e.id, this.M);
        bm.setColorAt(e.id, this.C.set(t._tint!.r, t._tint!.g, t._tint!.b, fadeCode(this.conifer[t.row] ? 2 : 1, 1, time)) as unknown as THREE.Color);
        bm.setVisibleAt(e.id, true);
        sm.setGeometryIdAt(e.sid, (this as unknown as { shadeIds: number[] }).shadeIds[t.row]);
        sm.setMatrixAt(e.sid, this.M);
        D[i * 2] = time; D[i * 2 + 1] = 0; fadeDirty = true;
      } else if (e.leaving) {
        if (time - e.leaving > TREE_FADE) this.release(e);
        continue;
      } else if (d2 > R_OUT * R_OUT) {
        // back to a card
        e.leaving = time;
        bm.setColorAt(e.id, this.C.set(t._tint!.r, t._tint!.g, t._tint!.b, fadeCode(this.conifer[t.row] ? 2 : 1, 0, time)) as unknown as THREE.Color);
        D[i * 2] = time; D[i * 2 + 1] = 1; fadeDirty = true;
        if (e.shade) { sm.setVisibleAt(e.sid, false); e.shade = false; }
        continue;
      } else {
        const d = Math.sqrt(d2);
        const want = d < LOD_AT[0] - (e.lod === 0 ? -4 : 0) ? 0 : d < LOD_AT[1] - (e.lod <= 1 ? -5 : 0) ? 1 : 2;
        if (want !== e.lod) { e.lod = want; bm.setGeometryIdAt(e.id, this.geoIds[t.row][want]); }
      }
      const sh = d2 < R_SHADE * R_SHADE;
      if (sh !== e.shade) { e.shade = sh; sm.setVisibleAt(e.sid, sh); }
    }
    if (fadeDirty) this.iFade.needsUpdate = true;
  }
}
