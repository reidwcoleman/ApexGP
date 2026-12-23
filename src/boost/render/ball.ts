import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import { sdf } from '../sim/arena.ts';
import { BALL } from '../sim/ball.ts';

/**
 * The ball, as the real game's looks: three stitched panels round its middle, dark mesh bands between them with a
 * light in a four-winged bracket on each, a three-armed bracket round a light at either pole. Its surface
 * (which way it faces, how pale, how deep in shade, how far it stands out) is one small picture of a twelfth of it,
 * worked out by tools/boost/ballmap.py; the shader folds every direction into that twelfth, so the ball costs two
 * look-ups. The raised parts are really raised (the sphere's corners are moved out), and the lights are drawn from
 * their own circles, sharp at any size.
 */
const blank = (r: number, g: number, b: number) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const MAPS = { uBallN: { value: blank(200, 170, 200) as THREE.Texture }, uBallC: { value: blank(150, 255, 128) as THREE.Texture } };
/** fetch the ball's pictures (once, before the first match) */
export async function loadBall(base: string): Promise<void> {
  const small = chromebook() ? '_s' : '';
  await Promise.all((['n', 'c'] as const).map(async (k) => {
    const t = await new THREE.TextureLoader().loadAsync(`${base}ball_${k}${small}.webp`);
    t.flipY = false;
    t.anisotropy = chromebook() ? 2 : 8;
    MAPS[k === 'n' ? 'uBallN' : 'uBallC'].value = t;
  }));
}

/** a direction folded into the twelfth of the ball that's drawn (x the middle of a panel, z the pole); bbUn turns
 * a direction from there back again */
const FOLD_GLSL = /* glsl */ `
vec3 bbS; float bbR;
const vec2 BB_L = vec2(0.8660254, -0.5);
vec3 bbFold(vec3 d){
  bbS = vec3(1.0, d.y < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0);
  vec3 q = d * bbS;
  float k = dot(q.xy, BB_L);
  bbR = k < 0.0 ? 1.0 : 0.0;
  q.xy -= 2.0 * k * bbR * BB_L;
  bbS.x = q.y < 0.0 ? -1.0 : 1.0;
  q.y *= bbS.x;
  return q;
}
vec3 bbUn(vec3 n){ n.y *= bbS.x; n.xy -= 2.0 * dot(n.xy, BB_L) * bbR * BB_L; n.yz *= bbS.yz; return n; }
vec2 bbUv(vec3 q){ float b = q.y / 0.8660254, a = q.x - 0.5 * b; return vec2(a, q.z) / (a + b + q.z); }`;

export class BallView {
  readonly mesh: THREE.Mesh;
  readonly glow: THREE.Mesh;
  /** the shadow straight under the ball on the floor (the real game's read for aerials), whatever the light */
  readonly shadow: THREE.Mesh;
  /** the ring on the floor straight under the ball while it's in the air (it moves with the ball):
   * the ball's footprint, a soft shadow inside it, and a fainter ring that spreads with the height */
  readonly marker: THREE.Mesh;
  private markA = 0;
  private uT = { value: 0 };
  /** Heatseeker: 0…1 how hot (eased), and whether it's locked on at all (eased 0…1) */
  private uHeat = { value: 0 };
  private uHeatOn = { value: 0 };
  private heatWant = 0;
  private heatOnWant = 0;
  /** the halo round it when it's hot */
  private uHalo = { value: new THREE.Color(1, 1, 1) };

  constructor() {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.6, envMapIntensity: 1.0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, MAPS, { uT: this.uT, uHeat: this.uHeat, uHeatOn: this.uHeatOn });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vDir; uniform sampler2D uBallC;\n${FOLD_GLSL}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = normalize(position);\ntransformed *= 0.95 + 0.1 * textureLod(uBallC, bbUv(bbFold(vDir)), BB_LOD).b;');
      // (the corners follow the shape, the pictures its detail)
      sh.vertexShader = `#define BB_LOD ${chromebook() ? '2.5' : '3.0'}\n${sh.vertexShader}`;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vDir; uniform sampler2D uBallN, uBallC; uniform mat3 normalMatrix; uniform float uT, uHeat, uHeatOn;
          float bbA, bbAO, bbLamp;
          ${FOLD_GLSL}`)
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 bq = bbFold(normalize(vDir));
          vec2 buv = bbUv(bq);
          vec3 bc = texture2D(uBallC, buv).rgb;
          bbA = bc.r * bc.r;
          bbAO = bc.g;
          // the lights: a big one in each bracket, small ones in its housing, and what they throw round them
          float bx = dot(bq.xy, -BB_L), by = dot(bq.xy, vec2(0.5, 0.8660254));
          float dl = min(length(bq.xy) - 0.103, by > 0.5 ? length(vec2(bx, bq.z)) - 0.086 : 9.0);
          float ds = min(length(bq.xy - vec2(0.2, 0.0)), by > 0.5 ? length(vec2(bx, bq.z - 0.176)) : 9.0) - 0.0155;
          float bw = fwidth(dl) + 0.002;
          bbLamp = max(1.0 - smoothstep(-bw, bw, dl), 0.8 * (1.0 - smoothstep(-bw, bw, ds)));
          float spill = exp(-max(dl, 0.0) * 26.0) * 0.55 + exp(-max(ds, 0.0) * 60.0) * 0.12;
          diffuseColor.rgb = bbA * mix(vec3(1.0), vec3(1.0, 0.985, 0.915), smoothstep(0.13, 0.28, bbA)) * bbAO;
          // Heatseeker: the shell scorches toward charcoal as it heats
          diffuseColor.rgb *= 1.0 - uHeatOn * (0.25 + 0.45 * uHeat);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec3 lampC = vec3(0.8, 0.95, 1.0);
          totalEmissiveRadiance += lampC * (bbLamp * (2.6 + 1.6 * smoothstep(0.0, -0.09, dl)) + spill * (1.0 - bbLamp) * (0.05 + bbA));
          // Heatseeker: the lights and every hollow molten, ember orange going white-hot, a slow boil crawling
          // over it, the rim burning
          if (uHeatOn > 0.001) {
            float hk = uHeat;
            vec3 lava = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.62, 0.18), smoothstep(0.0, 0.6, hk));
            lava = mix(lava, vec3(1.0, 0.92, 0.75), smoothstep(0.65, 1.0, hk));
            vec3 d = normalize(vDir);
            float boil = 0.55 + 0.45 * sin(dot(d, vec3(4.1, 3.3, 5.2)) * 3.0 + uT * (3.0 + 5.0 * hk)) * sin(dot(d, vec3(-2.7, 5.1, 1.9)) * 4.0 - uT * 2.3);
            float rimV = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
            float deep = smoothstep(0.92, 0.45, bbAO);
            totalEmissiveRadiance = mix(totalEmissiveRadiance, lava * bbLamp * 4.0, uHeatOn);
            totalEmissiveRadiance += lava * (deep * (0.9 + 4.0 * hk) * (0.6 + 0.6 * boil) + (1.0 - smoothstep(0.1, 0.24, bbA)) * hk * 0.5 * boil + rimV * (0.6 + 1.8 * hk)) * uHeatOn;
          }`,
        )
        // (the pale panels matt, the brackets satin, the housings glossy)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = bbA < 0.05 ? 0.34 : mix(0.5, 0.66, smoothstep(0.12, 0.28, bbA));')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normalMatrix * bbUn(texture2D(uBallN, buv).xyz * 2.0 - 1.0));')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= bbAO;\nreflectedLight.indirectSpecular *= bbAO;\nreflectedLight.directSpecular *= bbAO;');
    };
    // (Chromebook mode: a coarser sphere, still round at any size it's seen)
    this.mesh = new THREE.Mesh(chromebook() ? new THREE.SphereGeometry(BALL.R, 60, 40) : new THREE.SphereGeometry(BALL.R, 168, 112), mat);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    const sm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uA: { value: 0.6 } },
      vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uA; varying vec2 vU; void main(){ float d = length(vU); float k = 1.0 - smoothstep(0.55, 1.0, d); gl_FragColor = vec4(0.0, 0.0, 0.0, k * uA); }`,
    });
    sm.polygonOffset = true;
    sm.polygonOffsetFactor = -2;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sm);
    this.shadow.renderOrder = 3;
    const lm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uA: { value: 0 }, uH: { value: 0 }, uT: this.uT },
      vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uA; uniform float uH; uniform float uT; varying vec2 vU;
        void main(){
          float d = length(vU);
          float aa = fwidth(d) * 1.25;
          // the ball's footprint (r0 of the quad): a crisp light ring, a fine dark line either side of it
          // so it reads on bright turf and on snow alike, and a soft shadow filling it, deeper the lower
          // the ball is
          float r0 = 0.5;
          // the shadow: soft, darkest at the middle, deeper the lower the ball is
          float fill = pow(1.0 - smoothstep(0.0, r0, d), 1.4) * mix(0.3, 0.12, uH);
          // the footprint ring: crisp and bright, a soft glow either side, a fine dark edge outside it
          float ring = 1.0 - smoothstep(0.026, 0.026 + aa, abs(d - r0));
          float glow = exp(-pow((d - r0) / 0.07, 2.0)) * 0.35;
          float edge = (1.0 - smoothstep(0.05, 0.05 + aa, abs(d - r0 - 0.03))) * 0.35;
          // the height ring: out toward the edge as the ball climbs, onto the footprint as it comes down
          float rh = r0 + (0.94 - r0) * uH;
          float hk = smoothstep(0.03, 0.12, uH);
          float hr = (1.0 - smoothstep(0.016, 0.016 + aa, abs(d - rh))) * hk * 0.7;
          float hg = exp(-pow((d - rh) / 0.05, 2.0)) * hk * 0.18;
          // (a slow shimmer runs round the ring)
          float sh = 0.88 + 0.12 * sin(atan(vU.y, vU.x) * 2.0 - uT * 2.4);
          float lit = max(ring * sh, max(hr, max(glow, hg)));
          vec3 white = vec3(0.92, 0.97, 1.0) * mix(1.3, 1.0, uH);
          float a = max(lit, max(edge, fill));
          vec3 col = white * (lit / max(a, 1e-3));
          a *= uA;
          gl_FragColor = vec4(col, a);
        }`,
    });
    lm.polygonOffset = true;
    lm.polygonOffsetFactor = -3;
    this.marker = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lm);
    this.marker.renderOrder = 4;
    this.marker.frustumCulled = false;
    // (the quad's r0 = 0.5 is the footprint: a little wider than the ball, so it reads from the car)
    this.marker.scale.setScalar((BALL.R * 1.2) / 0.5);
    this.marker.visible = false;
    // Heatseeker's halo
    const halo = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uCol: this.uHalo },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uK; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), 2.5); gl_FragColor = vec4(uCol * f * uK * 1.5, f*uK); }`,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(BALL.R * 1.07, chromebook() ? 20 : 32, chromebook() ? 14 : 24), halo);
    this.glow.renderOrder = 7;
  }

  private drawn = 0;
  /** the halo has something to show */
  lit = true;

  /** the ring under the ball: call after update() each frame; show false fades it out */
  mark(show: boolean, dt: number): void {
    const p = this.mesh.position;
    const h = Math.max(0, p.z - BALL.R);
    // (only while it's off the floor, and on the flat: it fades out where the floor curves into the walls)
    const k = show ? THREE.MathUtils.smoothstep(h, 25, 90) * floorEdge(p.x, p.y) : 0;
    this.markA += (k - this.markA) * Math.min(1, dt * (k > this.markA ? 10 : 14));
    this.marker.visible = this.markA > 0.01;
    if (!this.marker.visible) return;
    // (above the grass blades, which grow ~12 cm; Chromebook mode has none)
    this.marker.position.set(p.x, p.y, chromebook() ? 2.5 : 14);
    const u = (this.marker.material as THREE.ShaderMaterial).uniforms;
    u.uA.value = this.markA;
    u.uH.value = Math.min(1, h / 1600);
  }

  /** Heatseeker: on = locked on to a goal, level 0…1 how hot (both eased in update()) */
  setHeat(on: boolean, level: number): void {
    this.heatOnWant = on ? 1 : 0;
    this.heatWant = level;
  }

  update(pos: THREE.Vector3, quat: THREE.Quaternion, dt: number): void {
    this.mesh.position.copy(pos);
    this.mesh.quaternion.copy(quat);
    this.glow.position.copy(pos);
    // darker and tighter near the floor, wider and fainter up high
    const h = Math.max(0, pos.z - BALL.R);
    this.shadow.position.set(pos.x, pos.y, 1.5);
    this.shadow.scale.setScalar(BALL.R * (0.95 + Math.min(0.6, h / 2500)));
    // (on the flat floor only: it fades out where the floor curves up into the walls)
    const edge = floorEdge(pos.x, pos.y);
    (this.shadow.material as THREE.ShaderMaterial).uniforms.uA.value = (0.45 - Math.min(0.25, h / 4000)) * edge;
    this.uT.value += dt;
    this.uHeatOn.value += (this.heatOnWant - this.uHeatOn.value) * Math.min(1, dt * 3);
    this.uHeat.value += (this.heatWant - this.uHeat.value) * Math.min(1, dt * 2.5);
    const hk = this.uHeatOn.value;
    this.uHalo.value.setRGB(1.0, 0.36 + 0.4 * this.uHeat.value, 0.08 + 0.3 * this.uHeat.value * this.uHeat.value);
    (this.glow.material as THREE.ShaderMaterial).uniforms.uK.value = hk * (0.35 + 0.65 * this.uHeat.value);
    // (out, it isn't drawn at all; the first frames keep it, so its shader is ready when it's wanted)
    if (this.drawn < 40) this.drawn++;
    this.lit = hk > 0.004 || this.drawn < 40;
  }
}

/** 1 over the flat floor, fading to 0 where it curves up into a wall (the distance to the walls, read
 * halfway up, where they stand upright and the floor and the ceiling are both well away) */
function floorEdge(x: number, y: number): number {
  return THREE.MathUtils.smoothstep(sdf(x, y, 1000), 240, 380);
}
