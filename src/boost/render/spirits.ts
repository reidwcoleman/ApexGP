/**
 * What flies round over the pitch in the two arenas that aren't Neo Tokyo with its dragons: over the castle a
 * pair of great koi, blue and orange, with their young behind them; over the jungle two feathered serpents.
 * Like the dragons they're modelled straight (blender/boostsakura.py, boostmaps.py dragon()): x runs back from
 * the nose as a share of the length, y and z are metres out from the spine; here each is bent along the path
 * it flies. Colour says what's what: r 0 body, 0.2 belly, 0.5 horn, 0.6 wing, 0.7 fin or feather, 0.9 whisker, 1 eye.
 * Unlike the dragons they're lit by the hour (it's day here), and shine by themselves at night.
 */
import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';

export type Spirit = { team: 0 | 1; ph: number; size: number; rx: number; ry: number; z: number };

export function spirits(group: THREE.Group, model: THREE.BufferGeometry, kind: 'koi' | 'serpent', len: number, U: Record<string, THREE.IUniform>, list: Spirit[]): void {
  const geo = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(model.attributes)) if (k !== 'aId') geo.setAttribute(k, a);
  geo.setIndex(model.index);
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => [s.team, s.ph, s.size, s.z])), 4));
  geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => [s.rx, s.ry])), 2));
  geo.instanceCount = list.length;
  const koi = kind === 'koi', lean = chromebook();
  const mat = new THREE.ShaderMaterial({
    name: 'world-' + kind,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    defines: { LEN: len.toFixed(2), ...(koi ? { KOI: '' } : {}), ...(lean ? { BB_GRADE: '' } : {}) },
    uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec4 aCol, iA; attribute vec2 iB;
      uniform float uT;
      varying vec3 vN, vW; varying vec2 vU; varying vec4 vP;
      vec3 way(float a){
        float r = 1.0 + 0.05 * sin(a * 5.0 + iA.y);
        return vec3(cos(a) * iB.x * r, sin(a) * iB.y * r, iA.w + 4.0 * sin(a * 2.0 + iA.y) + 1.6 * sin(a * 7.0 - uT * 0.7));
      }
      void main(){
        float s = position.x, k = iA.z, R = 0.5 * (iB.x + iB.y);
        float part = aCol.r * aCol.r;
        vP = vec4(part, aCol.b * aCol.b, s, iA.x); vU = uv;
        float a = uT * ${koi ? '0.17' : '0.24'} + iA.y - s * LEN * k / R;
        vec3 c = way(a), T = normalize(way(a + 0.012) - way(a - 0.012));
        vec3 side = normalize(cross(vec3(-cos(a) * 0.3, -sin(a) * 0.3, 1.0), T)), up = cross(T, side);
        vec2 q = position.yz;
        #ifdef KOI
        // (swimming: the bend runs back along it, wider toward the tail; the fins trail and ripple)
        float ph = uT * 2.1 / sqrt(k) - s * 5.0 + iA.y * 3.0;
        c += side * sin(ph) * (0.12 + s * s) * 1.9 * k;
        if (part > 0.6 && part < 0.8) q += vec2(sin(ph - vP.y * 2.2), 0.45 * cos(ph * 0.8 - vP.y * 2.0)) * vP.y * 0.95;
        #else
        c += side * sin(uT * 1.1 - s * 11.0) * 1.2 + up * cos(uT * 0.9 - s * 9.0) * 0.8;
        if (part > 0.55 && part < 0.65) q.y += abs(q.x) * (0.1 + 0.42 * sin(uT * 1.9 + iA.y));
        else if (part > 0.65 && part < 0.95) q += vec2(sin(uT * 4.0 + s * 80.0 + q.y), cos(uT * 3.4 + s * 60.0)) * 0.1 * length(q) * vP.y;
        #endif
        vec3 p = c + (side * q.x + up * q.y) * k;
        vN = mat3(modelMatrix) * (side * normal.y + up * normal.z - T * normal.x);
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT, uEx, uHaze, uNight; uniform vec3 uSunDir, uSunCol, uSky, uGnd; uniform sampler2D uNoise;
      varying vec3 vN, vW; varying vec2 vU; varying vec4 vP;
      void main(){
        vec3 v = cameraPosition - vW;
        float d = length(v);
        v /= d;
        vec3 n = normalize(vN);
        if (dot(n, v) < 0.0) n = -n;
        float rim = 1.0 - max(dot(n, v), 0.0);
        rim *= rim;
        float part = vP.x, tip = vP.y, a = 0.96;
        vec3 team = mix(vec3(0.015, 0.16, 0.95), vec3(1.0, 0.19, 0.01), vP.w), hot = mix(vec3(0.25, 0.75, 1.0), vec3(1.0, 0.62, 0.16), vP.w);
        vec3 pearl = vec3(0.93, 0.92, 0.9), gold = vec3(1.0, 0.62, 0.16), c;
        // scales, laid like tiles
        vec2 q = vec2(vU.x * ${koi ? '1.9' : '1.35'}, vU.y * ${koi ? '20.0' : '14.0'});
        q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 f = fract(q) - vec2(0.0, 0.5);
        float edge = smoothstep(0.5, 0.8, length(f * vec2(0.9, 1.05))) * clamp(1.5 - fwidth(q.x) * 2.0, 0.0, 1.0);
        float glow = 0.35;
        #ifdef KOI
        // white, with the team's colour laid over its back in great patches
        float up_ = smoothstep(-0.55, 0.15, sin(vU.y * 6.2831853));
        float pat = texture2D(uNoise, vec2(vU.x * 0.0085 + vP.w * 0.37, abs(vU.y - 0.25) * 0.09)).r;
        if (part < 0.1) {
          c = mix(pearl, team, smoothstep(0.47, 0.51, pat + 0.1 * up_ - 0.02) * up_);
          c = mix(c, c * 0.45 + gold * 0.25, edge * 0.8);
          c = mix(c, pearl, smoothstep(0.1, 0.02, vP.z) * 0.4);
        } else if (part < 0.8) {
          // (fins: silk, coloured at the root, fine rays to the edge)
          float rays = 0.72 + 0.28 * abs(sin(vU.y * 44.0));
          c = mix(mix(team, hot, 0.25), pearl, smoothstep(0.1, 0.85, tip)) * rays;
          c = mix(c, hot * 1.3, smoothstep(0.9, 1.0, tip));
          a = mix(0.92, 0.5, tip);
          glow = 0.55;
        } else if (part < 0.95) c = gold;
        else c = vU.x < 0.5 ? vec3(0.005) : gold;
        #else
        if (part < 0.1) {
          // green and gold, banded in the team's colour
          float band = abs(fract(vP.z * 13.0) - 0.5) * 2.0;
          float back = smoothstep(-0.1, 0.75, sin(vU.y * 6.2831853));
          c = mix(vec3(0.006, 0.2, 0.13), vec3(0.015, 0.42, 0.27), 0.5 + 0.5 * sin(vU.x * 0.9 + vU.y * 9.0));
          // (its back in the team's colour, in long diamonds)
          c = mix(c, team, smoothstep(0.5, 0.58, back * (0.55 + 0.6 * band)));
          c = mix(c, gold, max(edge * 0.4, 1.0 - smoothstep(0.0, 0.05, abs(back * (0.55 + 0.6 * band) - 0.5))));
        } else if (part < 0.35) c = mix(gold * 0.75, vec3(0.9, 0.72, 0.4), smoothstep(0.35, 0.5, abs(fract(vU.x * 0.8) - 0.5)));
        else if (part < 0.55) c = vec3(0.95, 0.9, 0.75);
        else if (part < 0.95) {
          // feathers: green at the quill, a bar of the team's colour, gold, a white tip
          c = mix(vec3(0.01, 0.42, 0.22), team, smoothstep(0.3, 0.36, tip));
          c = mix(c, gold, smoothstep(0.66, 0.7, tip));
          c = mix(c, vec3(0.95), smoothstep(0.9, 0.93, tip));
          c *= 0.7 + 0.3 * abs(sin(vU.y * 21.0));
          glow = 0.6;
        } else { c = hot * 2.0; glow = 3.0; }
        #endif
        vec3 L = uSunCol * (0.25 + 0.75 * max(dot(n, uSunDir), 0.0)) + mix(uGnd, uSky, 0.5 + 0.5 * n.y);
        vec3 h = normalize(v + uSunDir);
        vec3 o = c * L + uSunCol * pow(max(dot(n, h), 0.0), 60.0) * 0.6;
        // its own light: soft by day, the whole of it at night, a pulse running back from the head
        float pulse = 1.0 + 1.3 * smoothstep(0.09, 0.0, abs(fract(vP.z - uT * 0.3) - 0.5));
        o += (c * c * glow + hot * rim * 0.8) * mix(0.3, 1.7, uNight) * pulse * (1.0 + uEx);
        float k = exp(-d * uHaze * 0.6);
        gl_FragColor = vec4(o * a * k, a * k);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 4;
  m.userData.grand = true;
  group.add(m);
}
