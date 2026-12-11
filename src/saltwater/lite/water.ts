import * as THREE from 'three';
import { L, L_GLSL } from './lite';
import { shared } from '../render/kitMaterial';

/** the sea, lightly: two sliding reads of the wave map, the sky mirrored by its colour alone, the shallows and the foam */
export function liteWater(normal: THREE.Texture, shore: THREE.Texture, rect: THREE.Vector4, beachX: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...L, uTime: shared.uTime, uNight: shared.uNight, tN: { value: normal }, tShore: { value: shore }, uRect: { value: rect }, uBeachX: { value: beachX } },
    vertexShader: 'varying vec3 vW;\nvoid main() { vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */ `
${L_GLSL}
uniform sampler2D tN, tShore;
uniform vec4 uRect;
uniform float uBeachX;
varying vec3 vW;
void main() {
  vec3 V = vW - cameraPosition;
  float dist = length(V);
  V /= dist;
  vec2 p = vW.xz;
  vec4 a = texture2D(tN, p * 0.0125 + vec2(uTime * 0.006, uTime * 0.0035));
  vec4 b = texture2D(tN, mat2(0.94, -0.34, 0.34, 0.94) * p * 0.047 + vec2(uTime * 0.017, -uTime * 0.006));
  vec2 n2 = (a.xy + b.xy * 1.3 - 1.15) * mix(0.4, 0.14, smoothstep(40.0, 350.0, dist));
  vec3 N = normalize(vec3(n2.x, 1.0, -n2.y));
  vec3 R = reflect(V, N);
  float nv = clamp(-dot(V, N), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  float sd = texture2D(tShore, (p - uRect.xy) / uRect.zw).r * 255.0;
  // turquoise over the sand off the beach, deep further out, green-blue in the bay
  bool sea = vW.x > uBeachX - 60.0 && abs(vW.z) < 560.0;
  float off = sea ? max(0.0, vW.x - (uBeachX - 41.5)) : 9999.0;
  if (sea) sd = min(sd, off * 1.2);
  vec3 c = mix(vec3(0.075, 0.3, 0.26), vec3(0.006, 0.045, 0.055), smoothstep(1.0, 16.0, off));
  c = mix(c, vec3(0.004, 0.022, 0.034), smoothstep(30.0, 160.0, off));
  if (vW.x < 380.0) c = vec3(0.008, 0.04, 0.045);
  c *= uSun * max(uSunDir.y, 0.0) + uUp;
  vec3 sky = mix(uHaze, uZenith * 1.15, 0.55 + 0.45 * smoothstep(0.0, 0.5, abs(R.y)));
  // (waves far off stand up to you and mirror the dark of the sky above, not the bright line along the horizon)
  c = mix(c, sky * 0.8, F * mix(0.8, 0.42, smoothstep(30.0, 300.0, dist)));
  float s = max(dot(R, uSunDir), 0.0);
  s *= s; s *= s; s *= s; s *= s; s *= s; s *= s;
  c += uSun * s * 0.8;
  float swell = sin(vW.x * 0.25 + vW.z * 0.05 - uTime * 1.6) * 0.5 + 0.5;
  float foam = smoothstep(1.2 + swell * 2.2, 0.0, sd) * smoothstep(0.25, 0.55, b.a) + smoothstep(2.0, 0.0, abs(sd - 9.0 - swell * 4.0)) * smoothstep(0.5, 0.75, a.a) * 0.5;
  c = mix(c, (uSun * max(uSunDir.y, 0.0) + uUp) * 0.6, clamp(foam, 0.0, 0.85));
  float fog = dist * uHazeD;
  c = mix(uHaze, c, exp(-fog * fog) * (1.0 - 0.35 * smoothstep(400.0, 3000.0, dist)));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
