import * as THREE from 'three';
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
  /** where the ball will come down: a ring on the ground the size of the ball, and a second ring
   * closing in on it as the ball drops (it meets the first as the ball lands) */
  readonly landing: THREE.Mesh;
  private landA = 0;
  private uHit = { value: 0 };
  private uCol = { value: new THREE.Color(1, 1, 1) };
  private uT = { value: 0 };
  /** 0…1 how fast it's going (the seams and the rim burn brighter) */
  private uSpd = { value: 0 };

  constructor() {
    const pts = panelCentres();
    // (a solid, satin ball: grey panels that read at any distance, not a chrome mirror)
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.42, roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.15 });
    const uPts = { value: pts };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPts = uPts;
      sh.uniforms.uHit = this.uHit;
      sh.uniforms.uCol = this.uCol;
      sh.uniforms.uT = this.uT;
      sh.uniforms.uSpd = this.uSpd;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = normalize(position);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDir;\nuniform vec3 uPts[32];\nuniform float uHit;\nuniform vec3 uCol;\nuniform float uT;\nuniform float uSpd;\nfloat bbH;\nfloat bbAO;')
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
          // even grey panels (a hair lighter and darker by turns, so the pattern reads as it rolls),
          // a soft bevel round each, crisp dark seams between
          float alt = fract(float(bi) * 0.618034);
          float e = b1 - b2;
          // the relief (metres, for the bump below): each panel puffed up like a pillow, falling
          // into a deep groove at every seam; a shallow step round the inset band
          float fe = fwidth(e);
          float relief = 1.0 - smoothstep(0.003, 0.012, fe);
          // (the pillow from the distance to the panel's centre, so it rounds evenly; the groove from the seam)
          float cen = clamp((b1 - 0.925) / 0.075, 0.0, 1.0);
          float pillow = 1.0 - (1.0 - cen) * (1.0 - cen);
          bbH = (0.014 * pillow - 0.012 * (1.0 - smoothstep(0.0, 0.014, e)) + 0.0015 * smoothstep(0.035, 0.05, e)) * relief;
          // (dirt and shadow down in the grooves)
          bbAO = mix(0.55, 1.0, smoothstep(0.006, 0.045, e));
          vec3 base = vec3(0.56, 0.575, 0.6) * (0.9 + 0.16 * alt);
          // brushed: fine streaks round each panel's centre
          float brush = fract(sin(floor(dot(d, ay) * 900.0) * 12.9898) * 43758.5453);
          base *= 1.0 - 0.05 * brush * (1.0 - smoothstep(0.3, 1.2, length(fwidth(hp))));
          base *= 1.0 - comb * 0.09;
          base = mix(base, base * 1.2, inset);
          base *= bbAO;
          diffuseColor.rgb = mix(base, vec3(0.045, 0.05, 0.058), seam);
          `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // energy running along the seams: pulses racing round the ball after a hit, a steady
          // shimmer at speed
          float flow = pow(0.5 + 0.5 * sin(dot(d, vec3(0.6, 0.5, 0.62)) * 22.0 - uT * 9.0), 6.0);
          float seamE = seam * (0.12 + 3.2 * uHit + uSpd * 1.4 + flow * (1.6 * uHit + 0.9 * uSpd));
          totalEmissiveRadiance += uCol * (seamE * 0.8 + inset * (0.6 * uHit + 0.25 * uSpd) + pent * 0.1 * uSpd);
          // a rim of the last toucher's light round the silhouette
          float rimV = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
          totalEmissiveRadiance += uCol * rimV * (0.3 * uSpd + 0.6 * uHit);`,
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.7, seam);\nroughnessFactor = mix(roughnessFactor, 0.55, comb * 0.6);')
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
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL.R, 96, 64), mat);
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
      blending: THREE.AdditiveBlending,
      uniforms: { uA: { value: 0 }, uK: { value: 1 }, uT: this.uT },
      vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uA; uniform float uK; uniform float uT; varying vec2 vU;
        void main(){
          float d = length(vU);
          float aa = fwidth(d) * 1.5;
          // the ball's footprint (a third of the quad): a crisp ring, a faint fill, a soft glow round it
          float r0 = 0.33;
          float ring = 1.0 - smoothstep(0.03, 0.03 + aa, abs(d - r0));
          float fill = (1.0 - smoothstep(r0 - aa, r0, d)) * (0.2 + 0.08 * sin(uT * 6.0));
          float glow = exp(-pow((d - r0) / 0.09, 2.0)) * 0.45;
          // the closing ring: out at the edge while the ball's up high, on the footprint as it lands
          float rc = r0 + (0.97 - r0) * uK;
          float close = (1.0 - smoothstep(0.02, 0.02 + aa, abs(d - rc))) * 0.85;
          // tick marks round the footprint
          float ang = atan(vU.y, vU.x);
          float ticks = step(0.86, abs(cos(ang * 4.0))) * (1.0 - smoothstep(0.0, 0.03 + aa, abs(d - (r0 + 0.08)))) * 0.8;
          vec3 c = vec3(0.9, 1.0, 0.55);
          float a = (ring + fill + glow + close + ticks) * uA;
          gl_FragColor = vec4(c * a * 1.7, a);
        }`,
    });
    lm.polygonOffset = true;
    lm.polygonOffsetFactor = -3;
    this.landing = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lm);
    this.landing.renderOrder = 4;
    this.landing.frustumCulled = false;
    this.landing.scale.setScalar(BALL.R * 3);
    this.landing.visible = false;
    // a soft fresnel halo that shows when it's moving fast
    const halo = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uCol: this.uCol },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uK; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), 2.5); gl_FragColor = vec4(uCol * f * uK * 1.5, f*uK); }`,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(BALL.R * 1.07, 32, 24), halo);
    this.glow.renderOrder = 7;
  }

  /** the landing spot (sim cm) and how long till it lands (s); show false fades it out */
  land(x: number, y: number, t: number, show: boolean, dt: number): void {
    this.landA += ((show ? 1 : 0) - this.landA) * Math.min(1, dt * (show ? 8 : 12));
    this.landing.visible = this.landA > 0.01;
    if (!this.landing.visible) return;
    if (show) this.landing.position.set(x, y, 2.5);
    const u = (this.landing.material as THREE.ShaderMaterial).uniforms;
    u.uA.value = this.landA * 0.9;
    u.uK.value = Math.min(1, Math.max(0, t / 1.6));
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
    const edge = THREE.MathUtils.smoothstep(sdf(pos.x, pos.y, 40), 20, 160);
    (this.shadow.material as THREE.ShaderMaterial).uniforms.uA.value = (0.62 - Math.min(0.32, h / 4000)) * edge;
    this.uHit.value = Math.max(0, this.uHit.value - dt * 1.6);
    this.uT.value += dt;
    this.uSpd.value += (THREE.MathUtils.smoothstep(speed, 1800, 4500) - this.uSpd.value) * Math.min(1, dt * 6);
    (this.glow.material as THREE.ShaderMaterial).uniforms.uK.value = THREE.MathUtils.smoothstep(speed, 2500, 5000) * 0.9 + this.uHit.value * 0.4;
  }
}
