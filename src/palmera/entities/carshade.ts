// The ground under a car is dark: the body and floorpan shut out the sky, most of all under the middle
// and round the tyres. The sun's shadow falls off to one side (and is gone in shade, at dusk or on an
// overcast day), so without this the cars sat on the street as if pasted on. A soft boxy patch laid on
// the ground under each car that darkens what is there (ground x (1 - a)).
import * as THREE from 'three';

let geo: THREE.BufferGeometry | null = null;
let mat: THREE.MeshBasicMaterial | null = null;

/** a unit patch on the ground (x across the car, z along it) */
export function carShadeGeo(): THREE.BufferGeometry {
  if (!geo) geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return geo;
}

export function carShadeMat(): THREE.MeshBasicMaterial {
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
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCsh;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCsh = position.xz * 2.0;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCsh;')
      .replace(
        '#include <opaque_fragment>',
        `{
  vec2 q = abs(vCsh);
  // boxy (a car's footprint), soft at the rim, deepest under the floorpan
  float d = pow(pow(q.x, 5.0) + pow(q.y, 5.0), 0.2);
  // the footprint ends about d = 0.62: full shade inside it, spreading a soft half-metre past the body
  float f = 1.0 - smoothstep(0.5, 1.0, d);
  diffuseColor.a = f * f * 0.62;
}
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'palmera-carshade-v2';
  return mat;
}
