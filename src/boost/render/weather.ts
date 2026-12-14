import * as THREE from 'three';
import { uDay } from './arena.ts';

/**
 * Rain: streaks, each a drop smeared along its fall over a thirtieth of a second (the way an eye or a
 * camera sees it), thin as a pixel far off, lit grey by day and glinting white in the floodlights at
 * night. One layer wrapped round the camera (a full box of rain always in front of it), one over the
 * whole bowl for depth (the far stands seen through sheets of it). A storm's drops come faster and
 * slanted on the wind, which gusts. Worked in the arena's own frame (cm, z up), like the snow.
 */
export function rainfall(uT: { value: number }, lean: boolean): { group: THREE.Group; set: (amt: number, storm: number) => void; uFlash: { value: number } } {
  const grp = new THREE.Group();
  const uCam = { value: new THREE.Vector3() };
  const uH = { value: 900 };
  const uAmt = { value: 1 };
  const uStorm = { value: 0 };
  const uFlash = { value: 0 };
  const layer = (n: number, box: [number, number, number], near: boolean) => {
    // four corners a drop: (across −1/1, along 0 tail … 1 head)
    const corner = new Float32Array(n * 8);
    const pos = new Float32Array(n * 12);
    const seed = new Float32Array(n * 4);
    const idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const px = Math.random(), py = Math.random(), pz = Math.random(), s = Math.random();
      for (let k = 0; k < 4; k++) {
        corner[i * 8 + k * 2] = k & 1 ? 1 : -1;
        corner[i * 8 + k * 2 + 1] = k & 2 ? 1 : 0;
        pos.set([px, py, pz], i * 12 + k * 3);
        seed[i * 4 + k] = s;
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const B = `vec3(${box.map((v) => v.toFixed(1)).join(', ')})`;
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: uT, uDayR: uDay, uCam, uH, uAmt, uStorm, uFlash },
      transparent: true,
      depthWrite: false,
      fog: false,
      // (a streak's quad faces whichever way it falls across the screen)
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec2 corner; attribute float seed;
        uniform float uTime; uniform vec3 uCam; uniform float uH; uniform float uAmt; uniform float uStorm;
        varying float vA; varying vec2 vC;
        void main(){
          vec3 B = ${B};
          // (only as many drops as the weather calls for: the rest sit out)
          if (seed > uAmt) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vA = 0.0; return; }
          // the fall (cm/s), and the wind: steady in rain, strong and gusting in a storm
          float gust = 0.6 + 0.4 * sin(uTime * 0.31 + position.x * 3.0) * sin(uTime * 0.17 + 1.7);
          vec3 vel = vec3(vec2(0.8, 0.6) * mix(90.0, 520.0 * gust, uStorm), -(820.0 + 260.0 * seed) * mix(1.0, 1.25, uStorm));
          vec3 drift = vel * uTime;
          ${near
            ? 'vec3 p = uCam + (fract(position + drift / B - uCam / B) - 0.5) * B;'
            : 'vec3 p = vec3((fract(position.xy + drift.xy / B.xy) - 0.5) * B.xy, fract(position.z + drift.z / B.z) * B.z);'}
          // the streak: from where it was a 30th of a second ago to where it is
          vec3 tail = p - vel * ${near ? '0.03' : '0.045'};
          vec4 a = modelViewMatrix * vec4(tail, 1.0);
          vec4 b = modelViewMatrix * vec4(p, 1.0);
          vec4 mv = mix(a, b, corner.y);
          float d = max(-mv.z, 0.05);
          vec2 sd = b.xy / max(-b.z, 0.05) - a.xy / max(-a.z, 0.05);
          vec2 dir = length(sd) > 1e-6 ? normalize(sd) : vec2(0.0, 1.0);
          // a drop is a few mm across: drawn at least a pixel wide, fainter for it
          float px = 2.0 * d / (projectionMatrix[1][1] * uH);
          float w = max(${near ? '0.0035' : '0.006'}, px * 0.75);
          mv.xy += vec2(-dir.y, dir.x) * corner.x * w;
          gl_Position = projectionMatrix * mv;
          vA = clamp(${near ? '0.0035' : '0.006'} / w, 0.25, 1.0) * smoothstep(0.25, 1.2, d)
            ${near ? '* (1.0 - smoothstep(14.0, 22.0, d))' : '* smoothstep(18.0, 26.0, d) * smoothstep(0.0, 150.0, p.z)'};
          vC = corner;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uDayR; uniform float uFlash;
        varying float vA; varying vec2 vC;
        void main(){
          // brightest at the head, fading up the streak, soft across it
          float a = vA * (1.0 - abs(vC.x)) * smoothstep(0.0, 0.7, vC.y) * ${near ? '0.42' : '0.3'};
          if (a < 0.004) discard;
          vec3 c = mix(vec3(0.62, 0.68, 0.8), vec3(0.78, 0.82, 0.88), uDayR) * (1.0 + uFlash * 2.5);
          gl_FragColor = vec4(c, a);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return mesh;
  };
  const near = layer(lean ? 3500 : 14000, [2600, 2600, 1800], true);
  const far = layer(lean ? 4000 : 16000, [15000, 18000, 4800], false);
  grp.add(far, near);
  const vs = new THREE.Vector2();
  near.onBeforeRender = (rd, _s, cam) => {
    uCam.value.set(cam.position.x * 100, -cam.position.z * 100, cam.position.y * 100);
    uH.value = rd.getDrawingBufferSize(vs).y * 0.5;
  };
  far.onBeforeRender = (rd) => {
    uH.value = rd.getDrawingBufferSize(vs).y * 0.5;
  };
  return {
    group: grp,
    set(amt, storm) {
      uAmt.value = amt;
      uStorm.value = storm;
    },
    uFlash,
  };
}

/** a strike: when, where round the horizon (three's azimuth), how far (thunder's delay), its shape */
export interface Strike {
  t: number;
  az: number;
  dist: number;
  seed: number;
  /** the flicker: the times (after t) of its return strokes */
  pulses: number[];
}

/**
 * The storm's lightning: a strike every 5–15 s (now and then two close together), each a bright
 * flash and two or three flickers of return strokes, the bolt itself showing for a moment; the
 * thunder after it, later the further away it was.
 */
export class Lightning {
  private next = 3 + Math.random() * 4;
  strike: Strike | null = null;
  /** at t (s): the light of it now (sky and arena, 0…), the bolt's brightness, and a new strike
   * this frame (for the thunder) */
  update(t: number, on: boolean): { flash: number; bolt: number; fresh: Strike | null } {
    if (!on) {
      this.next = t + 3 + Math.random() * 4;
      this.strike = null;
      return { flash: 0, bolt: 0, fresh: null };
    }
    let fresh: Strike | null = null;
    if (t >= this.next || this.next - t > 30) {
      const n = 1 + Math.floor(Math.random() * 3);
      const pulses = [0];
      for (let i = 1; i < n; i++) pulses.push(pulses[i - 1] + 0.06 + Math.random() * 0.14);
      fresh = this.strike = { t, az: Math.random() * Math.PI * 2, dist: 0.3 + Math.random() * 0.7, seed: 1 + Math.random() * 50, pulses };
      this.next = t + (Math.random() < 0.2 ? 1.2 + Math.random() * 1.5 : 5 + Math.random() * 10);
    }
    const s = this.strike;
    if (!s) return { flash: 0, bolt: 0, fresh };
    const dt = t - s.t;
    let flash = 0;
    for (const p of s.pulses) if (dt >= p) flash = Math.max(flash, Math.exp(-(dt - p) / 0.07));
    // (a far strike lights the sky less)
    flash *= 1.2 - s.dist * 0.6;
    const bolt = dt < s.pulses[s.pulses.length - 1] + 0.12 ? Math.min(1, flash * 1.4) : 0;
    if (dt > 2) this.strike = null;
    return { flash, bolt, fresh };
  }
}
