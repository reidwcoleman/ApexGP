/**
 * Engine-wide performance patches, loaded first by every game's entry (import '../core/perf').
 *
 * 1. Transparent double-sided materials draw in ONE pass. three draws such a material twice (back faces,
 *    then front) and flips `material.side` with `needsUpdate = true` around each pass, so every one of
 *    them makes the renderer re-derive its shader parameters (getParameters / getProgram) twice per draw,
 *    every frame. Profiled on Saltwater and Wobble Mania that was 15-20 % of the main thread with a slow
 *    CPU. One pass is three's own advice for flat transparent things (hair cards, foliage, decals, glass);
 *    a material that really needs back-then-front sorting sets `userData.twoPass = true`.
 *
 * 2. Shadow casters of different kinds get their own depth material. three draws every shadow with ONE
 *    shared depth material; when plain, instanced (with or without instance colours), skinned and morphing
 *    meshes take turns, that material's shader variant no longer matches and is re-derived at each switch.
 *    Measured on Wobble Mania: 6 % -> 1.5 % of the main thread. Only casters whose shadow needs nothing
 *    of their own material (no alpha-tested map, alpha map, displacement or alpha-to-coverage) take part;
 *    the rest keep three's own per-material copies. An object's own customDepthMaterial always wins.

 */
import * as THREE from 'three';

/** each patch can be switched off at runtime, for A/B measurements (window.__perf in the console) */
export const perfFlags = { singlePass: true, depthKinds: true };
(window as unknown as { __perf: typeof perfFlags }).__perf = perfFlags;

const proto = THREE.Material.prototype as unknown as Record<string, unknown>;
if (!Object.getOwnPropertyDescriptor(proto, 'forceSinglePass')) {
  Object.defineProperty(proto, 'forceSinglePass', {
    configurable: true,
    get(this: THREE.Material) {
      return perfFlags.singlePass && this.userData?.twoPass !== true;
    },
    // (three's constructor and copy() assign false; the choice is userData.twoPass)
    set() {},
  });
}

const depthByKind = new Map<string, THREE.MeshDepthMaterial>();
const objProto = THREE.Object3D.prototype as unknown as Record<string, unknown>;
if (!Object.getOwnPropertyDescriptor(objProto, 'customDepthMaterial')) {
  Object.defineProperty(objProto, 'customDepthMaterial', {
    configurable: true,
    get(this: THREE.Object3D & { _cdm?: THREE.Material; isMesh?: boolean }) {
      if (this._cdm !== undefined || !this.isMesh || !perfFlags.depthKinds) return this._cdm;
      const o = this as unknown as THREE.Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean; isBatchedMesh?: boolean; instanceColor?: unknown; morphTexture?: unknown };
      const ms = (Array.isArray(o.material) ? o.material : [o.material]) as (THREE.MeshStandardMaterial | undefined)[];
      for (const m of ms) if (!m || (m.alphaTest > 0 && (m.map || m.alphaMap)) || m.displacementMap || m.alphaToCoverage || (m.clippingPlanes && m.clippingPlanes.length)) return undefined;
      const g = o.geometry;
      const key = (o.isInstancedMesh ? 'I' + (o.instanceColor ? 'c' : '') + (o.morphTexture ? 'm' : '') : o.isSkinnedMesh ? 'S' : o.isBatchedMesh ? 'B' : 'P') + (g && g.morphAttributes && g.morphAttributes.position ? '+m' + (g.morphAttributes.normal ? 'n' : '') : '');
      let d = depthByKind.get(key);
      if (!d) depthByKind.set(key, (d = new THREE.MeshDepthMaterial()));
      return d;
    },
    set(this: { _cdm?: THREE.Material }, v: THREE.Material | undefined) {
      this._cdm = v;
    },
  });
}

/**
 * Pools of instanced meshes (people, props, flags) sit in the scene with nothing in them most of the time,
 * and many can't be frustum culled (their copies move, so their bounds go stale): each was still a whole
 * draw a frame (program, uniforms, the call itself), in every pass: Apex GP drew ~60 empty ones a frame.
 * An instanced mesh with no copies is skipped. Called once on each game's renderer.
 */
export function skipEmptyInstances(r: THREE.WebGLRenderer): void {
  const draw = r.renderBufferDirect;
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if ((object as THREE.InstancedMesh).isInstancedMesh && (object as THREE.InstancedMesh).count === 0) return;
    return draw.call(this, camera, scene, geometry, material, object, group);
  };
}

/**
 * The scene's world matrices, skipping what's hidden. three walks every object every frame, visible or not:
 * soldiers out of sight, unused levels of detail, pools waiting to be used. A hidden subtree is left as it is
 * and given a full refresh when it's shown again. Objects with their own updateMatrixWorld (skinned meshes,
 * cameras) get theirs. (Apex GP's renderer does the same; code that reads a hidden object's position uses
 * getWorldPosition/updateWorldMatrix, which still work.)
 */
const baseUpdate = THREE.Object3D.prototype.updateMatrixWorld;
const stale = new WeakSet<THREE.Object3D>();
export function updateVisibleWorld(o: THREE.Object3D, force = false): void {
  if (o.updateMatrixWorld !== baseUpdate) {
    o.updateMatrixWorld(force);
    return;
  }
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate || o.parent === null) {
      if (o.parent === null) o.matrixWorld.copy(o.matrix);
      else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const kids = o.children;
  for (let i = 0; i < kids.length; i++) {
    const c = kids[i];
    if (!c.visible && !(c as THREE.Bone).isBone) {
      stale.add(c);
      continue;
    }
    // (a whole group that never moves, its matrices already worked out)
    if (c.userData.still === true) continue;
    updateVisibleWorld(c, stale.delete(c) || force);
  }
}

export {};
