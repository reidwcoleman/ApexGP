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
  /** where the ball will come down: a ring on the ground the size of the ball, and a second ring
   * closing in on it as the ball drops (it meets the first as the ball lands) */
  readonly landing: THREE.Mesh;
  /** a column of light standing on the landing spot while the ball's up (seen from any angle) */
  readonly landBeam: THREE.Mesh;
  /** a pin floating over the spot, drawn over everything, a steady size on screen wherever it is */
  readonly landPin: THREE.Sprite;
  private landA = 0;
  private uHit = { value: 0 };
  private uCol = { value: new THREE.Color(1, 1, 1) };
  private uT = { value: 0 };
  /** 0…1 how fast it's going (the seams and the rim burn brighter) */
  private uSpd = { value: 0 };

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
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDir;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDir = normalize(position);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vDir;\nuniform vec3 uPts[32];\nuniform float uHit;\nuniform vec3 uCol;\nuniform float uT;\nuniform float uSpd;\nfloat bbH;\nfloat bbAO;\nfloat bbPlate;\nfloat bbWear;')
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
          vec3 shell = vec3(0.80, 0.81, 0.83) * (0.97 + 0.05 * alt) * (1.0 - 0.06 * bbWear);
          vec3 plateC = mix(vec3(0.2, 0.21, 0.235), vec3(0.13, 0.135, 0.15), pent) * (1.0 + 0.1 * w2 * near) * (1.0 - 0.06 * comb);
          vec3 base = mix(shell, plateC, bbPlate);
          base = mix(base, vec3(0.92, 0.93, 0.95), chamfer * 0.55 * (1.0 - bbPlate * 0.5));
          base *= bbAO;
          diffuseColor.rgb = mix(base, vec3(0.03, 0.032, 0.038), seam);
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
      uniforms: { uA: { value: 0 }, uK: { value: 1 }, uT: this.uT },
      vertexShader: `varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uA; uniform float uK; uniform float uT; varying vec2 vU;
        void main(){
          float d = length(vU);
          float aa = fwidth(d) * 1.2;
          // the ball's footprint (r0 of the quad): a thick bright ring with a dark outline either side,
          // over a dark backing, so it reads on bright turf and on snow alike
          float r0 = 0.28;
          float ring = 1.0 - smoothstep(0.034, 0.034 + aa, abs(d - r0));
          float ringO = 1.0 - smoothstep(0.062, 0.062 + aa, abs(d - r0));
          float back = (1.0 - smoothstep(r0 + 0.05, r0 + 0.2, d)) * 0.4;
          // the closing ring: out at the edge while the ball's up high, closing onto the footprint
          float rc = r0 + (0.94 - r0) * uK;
          float close = 1.0 - smoothstep(0.026, 0.026 + aa, abs(d - rc));
          float closeO = 1.0 - smoothstep(0.048, 0.048 + aa, abs(d - rc));
          // four arrows pointing in, just outside the footprint
          float ang = atan(vU.y, vU.x);
          float aq = abs(mod(ang + 0.7854, 1.5708) - 0.7854);
          float ar = (d - (r0 + 0.09)) / 0.13;
          float arrow = step(0.0, ar) * step(ar, 1.0) * (1.0 - smoothstep(0.32 * ar - aa * 4.0, 0.32 * ar, aq));
          // a centre dot, pulsing faster as it comes down
          float pulse = 0.6 + 0.4 * sin(uT * mix(16.0, 6.0, uK));
          float dotC = (1.0 - smoothstep(0.055, 0.055 + aa, d)) * pulse;
          float bright = max(max(ring, close), max(arrow, dotC));
          float dark = max(back, max(ringO, closeO) * 0.8);
          // about to land: the whole marker flashes up
          float soon = 1.0 - smoothstep(0.0, 0.2, uK);
          vec3 lit = vec3(1.0, 0.9, 0.25) * (1.25 + 0.6 * soon * (0.5 + 0.5 * sin(uT * 24.0)));
          vec3 col = mix(vec3(0.02, 0.02, 0.03), lit, bright);
          float a = max(dark, bright) * uA;
          gl_FragColor = vec4(col, a);
        }`,
    });
    lm.polygonOffset = true;
    lm.polygonOffsetFactor = -3;
    this.landing = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lm);
    this.landing.renderOrder = 4;
    this.landing.frustumCulled = false;
    this.landing.scale.setScalar(BALL.R / 0.28);
    this.landing.visible = false;
    {
      const bg = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
      bg.rotateX(Math.PI / 2);
      bg.translate(0, 0, 0.5);
      const bm = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uA: { value: 0 }, uT: this.uT },
        vertexShader: `varying float vH; varying vec3 vN; varying vec3 vV; void main(){ vH = position.z; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uA; uniform float uT; varying float vH; varying vec3 vN; varying vec3 vV;
          void main(){
            // brightest down the middle of the column as seen, fading up its height, light running up it
            float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
            float up = pow(1.0 - vH, 1.6) * smoothstep(0.0, 0.03, vH);
            float run = 0.75 + 0.25 * sin(vH * 30.0 - uT * 8.0);
            float a = core * up * run * uA;
            gl_FragColor = vec4(vec3(1.0, 0.85, 0.25) * a * 1.4, a);
          }`,
      });
      this.landBeam = new THREE.Mesh(bg, bm);
      this.landBeam.scale.set(34, 34, 700);
      this.landBeam.renderOrder = 6;
      this.landBeam.frustumCulled = false;
      this.landBeam.visible = false;
    }
    {
      // the pin: a fat yellow chevron pointing down at the spot, outlined in black, with a soft glow
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d')!;
      const glow = x.createRadialGradient(64, 56, 4, 64, 56, 62);
      glow.addColorStop(0, 'rgba(255,220,80,0.55)');
      glow.addColorStop(1, 'rgba(255,220,80,0)');
      x.fillStyle = glow;
      x.fillRect(0, 0, 128, 128);
      x.beginPath();
      x.moveTo(20, 30);
      x.lineTo(64, 104);
      x.lineTo(108, 30);
      x.lineTo(82, 30);
      x.lineTo(64, 62);
      x.lineTo(46, 30);
      x.closePath();
      x.lineJoin = 'round';
      x.lineWidth = 10;
      x.strokeStyle = 'rgba(8,8,12,0.95)';
      x.stroke();
      x.fillStyle = '#ffe14a';
      x.fill();
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      this.landPin = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false }));
      this.landPin.renderOrder = 30;
      this.landPin.frustumCulled = false;
      this.landPin.visible = false;
    }
    // a soft fresnel halo that shows when it's moving fast
    const halo = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uCol: this.uCol },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uK; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(max(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0), 2.5); gl_FragColor = vec4(uCol * f * uK * 1.5, f*uK); }`,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(BALL.R * 1.07, chromebook() ? 20 : 32, chromebook() ? 14 : 24), halo);
    this.glow.renderOrder = 7;
  }

  /** the landing spot (sim cm) and how long till it lands (s); show false fades it out */
  land(x: number, y: number, t: number, show: boolean, dt: number): void {
    this.landA += ((show ? 1 : 0) - this.landA) * Math.min(1, dt * (show ? 8 : 12));
    this.landing.visible = this.landA > 0.01;
    if (!this.landing.visible) {
      this.landBeam.visible = false;
      this.landPin.visible = false;
      return;
    }
    // the pin bobs over the spot (the caller sizes it for the camera)
    this.landPin.visible = true;
    this.landPin.position.set(this.landing.position.x, this.landing.position.y, 230 + Math.sin(this.uT.value * 5) * 22);
    (this.landPin.material as THREE.SpriteMaterial).opacity = this.landA;
    // (above the grass blades, which grow ~12 cm; Chromebook mode has none)
    if (show) this.landing.position.set(x, y, chromebook() ? 2.5 : 14);
    const u = (this.landing.material as THREE.ShaderMaterial).uniforms;
    u.uA.value = this.landA;
    u.uK.value = Math.min(1, Math.max(0, t / 1.6));
    // the column: only while the ball's a good way off landing, shrinking as it comes down
    const bk = this.landA * THREE.MathUtils.smoothstep(t, 0.12, 0.5);
    this.landBeam.visible = bk > 0.01;
    if (this.landBeam.visible) {
      if (show) this.landBeam.position.set(this.landing.position.x, this.landing.position.y, 0);
      this.landBeam.scale.z = 250 + 650 * Math.min(1, t / 2);
      (this.landBeam.material as THREE.ShaderMaterial).uniforms.uA.value = bk * 1.1;
    }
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
