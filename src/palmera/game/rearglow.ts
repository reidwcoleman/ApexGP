// Tail and brake lights light the road behind a car at night: a faint red wash behind every car with
// its lights on, a stronger one while it brakes. It brightens what is there in proportion to it
// (dst x (1 + src)), like the headlight pools, so it reads on the tarmac and not as a floating sheet.
import * as THREE from 'three';

function glowMat(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRg;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRg = position.xz * 2.0;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRg;')
      .replace(
        '#include <opaque_fragment>',
        `{
  // v = +1 at the bumper, -1 at the far end: brightest just behind the car, spreading a little as it fades
  float v = vRg.y, w = mix(0.55, 1.0, (1.0 - v) * 0.5);
  float side = 1.0 - smoothstep(0.35 * w, w, abs(vRg.x));
  float along = pow(clamp((v + 1.0) * 0.5, 0.0, 1.0), 2.2) * smoothstep(1.0, 0.86, v);
  outgoingLight = diffuseColor.rgb * side * along;
}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'palmera-rearglow-v1';
  return m;
}

/** a unit patch on the ground (x across, z along; +z toward the car) */
export const rearGlowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export const tailGlowMat = glowMat();
export const brakeGlowMat = glowMat();

/** strengths for the night (0 by day) */
export function setRearGlow(night: number) {
  const k = Math.max(0, Math.min(1, (night - 0.1) / 0.6));
  tailGlowMat.color.setRGB(1.4 * k, 0.07 * k, 0.05 * k);
  brakeGlowMat.color.setRGB(6 * k, 0.28 * k, 0.16 * k);
}
