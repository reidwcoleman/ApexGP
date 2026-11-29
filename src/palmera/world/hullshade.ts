// Where a hull sits in calm water the water round it goes dark: the hull's shadow, its own dark
// reflection, the shade under its flare. Without it the boats looked pasted onto bright water. A soft
// hull-shaped patch laid on the water that darkens what is there (water x (1 - a)), under the moored
// boats and under each boat you can drive.
import * as THREE from 'three';

let geo: THREE.BufferGeometry | null = null;
let mat: THREE.MeshBasicMaterial | null = null;

/** a unit patch on the water (x across the hull, z along it), centred on the boat */
export function hullShadeGeo(): THREE.BufferGeometry {
  if (!geo) geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return geo;
}

export function hullShadeMat(): THREE.MeshBasicMaterial {
  if (mat) return mat;
  mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  // the hull's plan worked out in the shader from the patch's own coordinates (u across, v along, bow
  // at +v): it used to come from a canvas texture whose alpha never reached the screen, so the boats
  // sat on unshaded water after all
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHs;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHs = position.xz * 2.0;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHs;')
      .replace(
        '#include <opaque_fragment>',
        `{
  float u = vHs.x, v = vHs.y;
  // full amidships, narrowing to the bow (+v) more than the stern
  float hw = v > 0.0 ? sqrt(max(0.0, 1.0 - pow(v, 2.2))) : sqrt(max(0.0, 1.0 - pow(-v, 6.0)));
  float r = length(vec2(u / max(0.05, hw), v * 0.35));
  diffuseColor.a = max(0.0, (1.0 - smoothstep(0.45, 1.0, abs(u) / max(0.05, hw))) * (1.0 - smoothstep(0.8, 1.0, abs(v))) * 0.72 * (1.0 - 0.25 * min(1.0, r)));
}
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'palmera-hullshade-v2';
  return mat;
}
