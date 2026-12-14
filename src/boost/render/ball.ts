import * as THREE from 'three';
import { chromebook } from '../../core/chromebook';
import { sdf } from '../sim/arena.ts';
import { BALL } from '../sim/ball.ts';

/**
 * The ball: a truncated-icosahedron panel layout found per pixel (the nearest of the 12 icosahedron
 * vertices and 20 face centres gives the pentagons and hexagons), brushed silver panels with a dark
 * inset hex, glowing seams that flare on every hit and take the colour of the last team to touch it.
 */

function panelCentres(): THREE.Vector3[] {
  const ico = new THREE.IcosahedronGeometry(1, 0);
  const p = ico.attributes.position as THREE.BufferAttribute;
  const verts: THREE.Vector3[] = [];
  const key = (v: THREE.Vector3) => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
  const seen = new Set<string>();
  const faces: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i);
    const b = new THREE.Vector3().fromBufferAttribute(p, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    faces.push(a.clone().add(b).add(c).normalize());
    for (const v of [a, b, c]) {
      const k = key(v);
      if (!seen.has(k)) {
        seen.add(k);
        verts.push(v.clone().normalize());
      }
    }
  }
  return [...verts, ...faces];
}

export class BallView {
  readonly mesh: THREE.Mesh;
  readonly glow: THREE.Mesh;
  /** the shadow straight under the ball on the floor (the real game's read for aerials), whatever the light */
  readonly shadow: THREE.Mesh;
  /** the ring on the floor straight under the ball while it's in the air (it moves with the ball):
   * the ball's footprint, a soft shadow inside it, and a fainter ring that spreads with the height */
  readonly marker: THREE.Mesh;
  private markA = 0;
  private uHit = { value: 0 };
  private uCol = { value: new THREE.Color(1, 1, 1) };
  private uT = { value: 0 };
  /** 0…1 how fast it's going (the seams and the rim burn brighter) */
  private uSpd = { value: 0 };
  /** Heatseeker: 0…1 how hot (eased), and whether it's locked on at all (eased 0…1) */
  private uHeat = { value: 0 };
  private uHeatOn = { value: 0 };
  private heatWant = 0;
  private heatOnWant = 0;
  /** the halo's own colour (the toucher's, or embers when it's hot) */
  private uHalo = { value: new THREE.Color(1, 1, 1) };

  constructor() {
    const pts = panelCentres();
    // (a moulded composite shell with gunmetal plates: per-pixel colour, metalness and roughness below)
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.25, envMapIntensity: 1.0 });
    mat.userData.keepCoat = true;
    const uPts = { value: pts };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPts = uPts;
      sh.uniforms.uHit = this.uHit;
      sh.uniforms.uCol = this.uCol;
      sh.uniforms.uT = this.uT;
      sh.uniforms.uSpd = this.uSpd;
      sh.uniforms.uHeat = this.uHeat;
      sh.uniforms.uHeatOn = this.uHeatOn;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = normalize(position);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDir;\nuniform vec3 uPts[32];\nuniform float uHit;\nuniform vec3 uCol;\nuniform float uT;\nuniform float uSpd;\nuniform float uHeat;\nuniform float uHeatOn;\nfloat bbH;\nfloat bbAO;\nfloat bbPlate;\nfloat bbWear;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 d = normalize(vDir);
          float b1 = -2.0, b2 = -2.0; int bi = 0;
          for (int i = 0; i < 32; i++) { float k = dot(d, uPts[i]); if (k > b1) { b2 = b1; b1 = k; bi = i; } else if (k > b2) { b2 = k; } }
          float seam = 1.0 - smoothstep(0.004, 0.02, b1 - b2);
          float inset = smoothstep(0.004, 0.02, b1 - b2) * (1.0 - smoothstep(0.035, 0.05, b1 - b2));
          float pent = bi < 12 ? 1.0 : 0.0;
          // a fine honeycomb pressed into every panel, laid out in the panel's own plane
          vec3 pc = uPts[0];
          for (int i = 0; i < 32; i++) if (i == bi) pc = uPts[i];
          vec3 ax = normalize(cross(pc, abs(pc.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 ay = cross(pc, ax);
          vec2 hp = vec2(dot(d, ax), dot(d, ay)) * 26.0;
          vec2 hs = vec2(1.0, 1.7320508);
          vec2 ha = mod(hp, hs) - hs * 0.5;
          vec2 hb = mod(hp - hs * 0.5, hs) - hs * 0.5;
          vec2 hg = dot(ha, ha) < dot(hb, hb) ? ha : hb;
          hg = abs(hg);
          float hexE = 0.5 - max(dot(hg, normalize(hs)), hg.x);
          float comb = (1.0 - smoothstep(0.03, 0.09, hexE)) * (1.0 - smoothstep(0.6, 1.4, length(fwidth(hp))));
          // the panel: an off-white moulded shell, and on it a raised gunmetal plate the panel's own
          // shape (an iso-line of the distance to the seam), its edge chamfered so it catches the light
          float e = b1 - b2;
          float fe = fwidth(e);
          float relief = 1.0 - smoothstep(0.003, 0.012, fe);
          float pw = 0.052;
          bbPlate = smoothstep(pw - 0.002 - fe, pw + 0.002 + fe, e);
          float chamfer = smoothstep(pw - 0.006, pw, e) * (1.0 - smoothstep(pw, pw + 0.008, e));
          // the relief (metres, for the bump): the shell domes gently to the seam's groove, the plate
          // stands proud of it with a bevel, the honeycomb pressed faintly into the plate
          float cen = clamp((b1 - 0.925) / 0.075, 0.0, 1.0);
          float dome = 1.0 - (1.0 - cen) * (1.0 - cen);
          bbH = (0.006 * dome - 0.014 * (1.0 - smoothstep(0.0, 0.016, e)) + 0.006 * smoothstep(pw - 0.008, pw + 0.004, e) - 0.0005 * comb * bbPlate) * relief;
          // dirt settled in the grooves and round the foot of each plate
          bbAO = mix(0.42, 1.0, smoothstep(0.004, 0.04, e)) * (1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.012, abs(e - pw + 0.008))) * (1.0 - bbPlate));
          // wear: a broad scuffed patchiness, finer scratches on the plates (world-fixed on the ball)
          float w1 = fract(sin(dot(floor(d * 18.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float w2 = fract(sin(dot(floor(d * 140.0), vec3(39.346, 11.135, 83.155))) * 24634.6345);
          float near = 1.0 - smoothstep(0.25, 1.0, length(fwidth(hp)));
          bbWear = (w1 * 0.6 + w2 * 0.4 * near);
          float alt = fract(float(bi) * 0.618034);
          vec3 shell = vec3(0.86, 0.87, 0.9) * (0.97 + 0.04 * alt) * (1.0 - 0.05 * bbWear);
          vec3 plateC = mix(vec3(0.3, 0.31, 0.34), vec3(0.16, 0.165, 0.18), pent) * (1.0 + 0.1 * w2 * near) * (1.0 - 0.06 * comb);
          vec3 base = mix(shell, plateC, bbPlate);
          base = mix(base, vec3(0.92, 0.93, 0.95), chamfer * 0.55 * (1.0 - bbPlate * 0.5));
          base *= bbAO;
          diffuseColor.rgb = mix(base, vec3(0.03, 0.032, 0.038), seam);
          // Heatseeker: the shell scorches toward charcoal as it heats
          diffuseColor.rgb *= 1.0 - uHeatOn * (0.25 + 0.45 * uHeat);
          `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // energy running along the seams: pulses racing round the ball after a hit, a steady
          // shimmer at speed
          float flow = pow(0.5 + 0.5 * sin(dot(d, vec3(0.6, 0.5, 0.62)) * 22.0 - uT * 9.0), 6.0);
          float seamE = seam * (0.3 + 3.2 * uHit + uSpd * 1.4 + flow * (1.6 * uHit + 0.9 * uSpd));
          totalEmissiveRadiance += uCol * (seamE * 0.8 + inset * (0.6 * uHit + 0.25 * uSpd) + pent * 0.1 * uSpd);
          // a rim of the last toucher's light round the silhouette
          float rimV = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
          totalEmissiveRadiance += uCol * rimV * (0.3 * uSpd + 0.6 * uHit);
          // Heatseeker: molten seams and cracks through the plates, ember orange going white-hot, a
          // slow boil crawling over it, the rim burning
          if (uHeatOn > 0.001) {
            float hk = uHeat;
            vec3 lava = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.62, 0.18), smoothstep(0.0, 0.6, hk));
            lava = mix(lava, vec3(1.0, 0.92, 0.75), smoothstep(0.65, 1.0, hk));
            float boil = 0.55 + 0.45 * sin(dot(d, vec3(4.1, 3.3, 5.2)) * 3.0 + uT * (3.0 + 5.0 * hk)) * sin(dot(d, vec3(-2.7, 5.1, 1.9)) * 4.0 - uT * 2.3);
            float cracks = comb * bbPlate * (0.4 + 1.6 * hk) * boil;
            float molten = seam * (1.4 + 5.0 * hk) * (0.75 + 0.25 * flow) + inset * (0.5 + 2.0 * hk) + cracks + (1.0 - bbPlate) * hk * 0.5 * boil;
            totalEmissiveRadiance += lava * molten * uHeatOn;
            totalEmissiveRadiance += lava * rimV * (0.6 + 1.8 * hk) * uHeatOn;
          }`,
        )
        // the shell satin, the plates polished metal (scuffed), the seams matte
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.46 + 0.12 * bbWear, 0.42 + 0.14 * bbWear, bbPlate);\nroughnessFactor = mix(roughnessFactor, 0.8, seam);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(0.05, 0.5, bbPlate) * (1.0 - seam);')
        // the relief as a bump: screen-space slopes of bbH (three's bump mapping, inlined)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            vec3 sp = -vViewPosition;
            vec3 sx = dFdx(sp), sy = dFdy(sp);
            vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
            float det = dot(sx, r1) * faceDirection;
            vec3 gr = sign(det) * (dFdx(bbH) * r1 + dFdy(bbH) * r2);
            normal = normalize(abs(det) * normal - gr);
          }`,
        )
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal = normal;\n#endif')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= bbAO;\nreflectedLight.indirectSpecular *= mix(1.0, bbAO, 0.7);');
    };
    // (Chromebook mode: a coarser sphere, still round at any size it's seen; the panels are per pixel)
    this.mesh = new THREE.Mesh(chromebook() ? new THREE.SphereGeometry(BALL.R, 48, 32) : new THREE.SphereGeometry(BALL.R, 96, 64), mat);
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
    // a soft fresnel halo that shows when it's moving fast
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

  hit(power: number, team: number): void {
    this.uHit.value = Math.min(1, 0.3 + power / 3000);
    this.uCol.value.set(team === 0 ? 0x4aa0ff : team === 1 ? 0xff8a30 : 0xffffff);
  }

  update(pos: THREE.Vector3, quat: THREE.Quaternion, speed: number, dt: number): void {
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
    this.uHit.value = Math.max(0, this.uHit.value - dt * 1.6);
    this.uT.value += dt;
    this.uSpd.value += (THREE.MathUtils.smoothstep(speed, 1800, 4500) - this.uSpd.value) * Math.min(1, dt * 6);
    this.uHeatOn.value += (this.heatOnWant - this.uHeatOn.value) * Math.min(1, dt * 3);
    this.uHeat.value += (this.heatWant - this.uHeat.value) * Math.min(1, dt * 2.5);
    const hk = this.uHeatOn.value;
    // the halo: the toucher's colour, turning to embers as it heats
    this.uHalo.value.copy(this.uCol.value).lerp(tHalo.setRGB(1.0, 0.36 + 0.4 * this.uHeat.value, 0.08 + 0.3 * this.uHeat.value * this.uHeat.value), hk);
    (this.glow.material as THREE.ShaderMaterial).uniforms.uK.value = Math.max(THREE.MathUtils.smoothstep(speed, 2500, 5000) * 0.9 + this.uHit.value * 0.4, hk * (0.35 + 0.65 * this.uHeat.value));
  }
}

const tHalo = new THREE.Color();

/** 1 over the flat floor, fading to 0 where it curves up into a wall (the distance to the walls, read
 * halfway up, where they stand upright and the floor and the ceiling are both well away) */
function floorEdge(x: number, y: number): number {
  return THREE.MathUtils.smoothstep(sdf(x, y, 1000), 240, 380);
}
