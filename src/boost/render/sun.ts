import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { SunLightShadow } from 'three/examples/jsm/lights/SunLightShadow.js';

/**
 * The sun (or the light rings at night) with two shadow maps side by side: a sharp one that goes where the
 * camera looks, a centimetre and a half to the texel, and one over the whole field. (One map for the whole
 * field left a car's shadow on the wall in steps as wide as a hand.) Where a spot is in the sharp one it's
 * read from there alone, blending into the other over the sharp one's edge.
 */

/** half the width of the sharp map, metres */
const NEAR = 15;
/** and how far ahead of the camera its middle is */
const AHEAD = 11;

const M = new THREE.Matrix4(), DIR = new THREE.Vector3(), UP = new THREE.Vector3(), C = new THREE.Vector3(), O = new THREE.Vector3();

interface Cascades {
  _cameras: THREE.OrthographicCamera[];
  _matrices: THREE.Matrix4[];
  _frustums: THREE.Frustum[];
  _viewports: THREE.Vector4[];
  _cascadeData: THREE.Vector4[];
  _updateMatrix(c: THREE.Camera, m: THREE.Matrix4, f: THREE.Frustum, v: THREE.Vector4): void;
}

class FieldShadow extends SunLightShadow {
  /** half the width of the map over the whole field, metres */
  field = 66;
  updateMatrices(light: THREE.Light, view?: THREE.Camera): void {
    if (!view) return;
    const s = this as unknown as Cascades;
    const inset = (Math.ceil(this.radius) + 1) / this.mapSize.x;
    DIR.setFromMatrixPosition(light.matrixWorld).normalize();
    UP.set(0, 1, 0);
    if (Math.abs(DIR.y) > 0.99) UP.set(0, 0, 1);
    M.lookAt(DIR, O.set(0, 0, 0), UP);
    const inv = M.clone().transpose();
    for (let i = 0; i < 2; i++) {
      s._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
      const half = i === 0 ? NEAR : this.field;
      if (i === 0) {
        view.getWorldDirection(C);
        C.multiplyScalar(AHEAD).add(O.setFromMatrixPosition(view.matrixWorld));
        // (what's lit is on the ground more often than up where the camera is)
        C.y = Math.max(0, C.y - 1.5);
      } else C.set(0, 0, 0);
      // (moved a whole texel at a time, or the edges crawl)
      const tx = (2 * half) / (this.mapSize.x * (1 - 2 * inset));
      C.applyMatrix4(inv);
      C.x = Math.round(C.x / tx) * tx;
      C.y = Math.round(C.y / tx) * tx;
      C.applyMatrix4(M);
      const c = s._cameras[i];
      c.position.copy(C).addScaledVector(DIR, 150);
      c.quaternion.setFromRotationMatrix(M);
      c.left = c.bottom = -half;
      c.right = c.top = half;
      c.near = 20;
      c.far = 320;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      s._updateMatrix(c, s._matrices[i], s._frustums[i], s._viewports[i]);
      s._cascadeData[i].set(-1e10, 1e10, 1e10, 0);
    }
  }
}

/** three's walk through the cascades by distance, swapped for: the sharp map where it reaches */
function patchChunk(): void {
  const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k];
  const a = src.indexOf('float shadow = 1.0;', src.indexOf('float getSunShadow('));
  const b = src.indexOf('return shadow;', a);
  if (a < 0 || b < 0) return console.warn('[boost] shadow chunk has changed: cascades left as three has them');
  THREE.ShaderChunk[k] =
    src.slice(0, a) +
    /* glsl */ `
      vec4 nearC = sunShadowMatrix[ cascadeOffset ] * shadowWorldPosition;
      vec2 nearE = min( nearC.xy, vec2( 0.5, 1.0 ) - nearC.xy ) * vec2( 2.0, 1.0 );
      float nearK = nearC.z > 0.0 && nearC.z < 1.0 ? smoothstep( 0.012, 0.07, min( nearE.x, nearE.y ) ) : 0.0;
      float shadow = 1.0;
      if ( nearK < 1.0 ) shadow = getShadow( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowIntensity, sunLightShadow.shadowBias, sunLightShadow.shadowRadius, sunShadowMatrix[ cascadeOffset + 1 ] * shadowWorldPosition );
      if ( nearK > 0.0 ) shadow = mix( shadow, getShadow( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowIntensity, sunLightShadow.shadowBias, sunLightShadow.shadowRadius * 1.6, nearC ), nearK );
      ` +
    src.slice(b);
}

export function fieldSun(size: number): THREE.DirectionalLight {
  patchChunk();
  const l = new SunLight(0xffffff, 1) as unknown as THREE.DirectionalLight;
  const sh = new FieldShadow();
  sh.mapSize.set(size, size);
  sh.bias = -0.0004;
  sh.normalBias = 0.02;
  sh.radius = 2.2;
  (l as unknown as { shadow: FieldShadow }).shadow = sh;
  l.castShadow = true;
  return l;
}
/** the map over the whole field made wide enough for a low sun */
export const fieldSpan = (l: THREE.DirectionalLight, half: number): void => void ((l.shadow as unknown as FieldShadow).field = half);
