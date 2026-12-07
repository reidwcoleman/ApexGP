import * as THREE from 'three';
import { ARENA } from '../sim/arena.ts';

/**
 * The ends behind the goals: each team's supporters with flares burning in the lower tier (a hot
 * magnesium glow that flickers) and their smoke, in the team's colour, rolling up out of the crowd and
 * drifting off on the wind. All of it animated in the vertex shader from a seed per particle: no work
 * on the CPU after it's built. More of it when the play is near a goal (excite).
 */

const BLUE = new THREE.Color(0.25, 0.5, 1.0);
const ORANGE = new THREE.Color(1.0, 0.45, 0.12);

export interface Ultras {
  group: THREE.Group;
  update(t: number, day: number, excite: number): void;
}

/** offsets of the lower tier (behind the wall, outward) and its height there (see stands()) */
const O0 = 700;
const Z0 = 120;
const O1 = 3600;
const Z1 = 2000;
const zAt = (o: number) => Z0 + ((o - O0) / (O1 - O0)) * (Z1 - Z0);

export function ultras(): Ultras {
  const grp = new THREE.Group();
  const uT = { value: 0 };
  const uDay = { value: 1 };
  const uEx = { value: 0 };
  const uH = { value: 900 };
  // the flares: a few per end, spread through the lower tier behind the goal
  const flares: number[] = [];
  const fcol: number[] = [];
  const fseed: number[] = [];
  const emit: [number, number, number, number][] = [];
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const x = (k / 6 - 0.5) * 2600 + (r() - 0.5) * 260;
      const o = 1000 + r() * 1300;
      const y = side * (ARENA.Y + o);
      const z = zAt(o) + 60;
      flares.push(x, y, z);
      fcol.push(1.0, 0.25 + r() * 0.15, 0.12);
      fseed.push(r() * 100);
      emit.push([x, y, z, side]);
    }
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(flares, 3));
  fg.setAttribute('color', new THREE.Float32BufferAttribute(fcol, 3));
  fg.setAttribute('seed', new THREE.Float32BufferAttribute(fseed, 1));
  const fm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: { uT, uEx, uH },
    vertexShader: `uniform float uT; uniform float uEx; uniform float uH; attribute float seed; varying vec3 vC; varying float vA;
      void main(){
        // each flare lights, burns a while, and goes out; more of them burning when it's tense
        float cyc = fract(uT / 26.0 + seed * 0.137);
        float on = smoothstep(0.0, 0.02, cyc) * (1.0 - smoothstep(0.5 + 0.4 * uEx, 0.55 + 0.4 * uEx, cyc));
        float flick = 0.75 + 0.25 * sin(uT * 31.0 + seed * 7.0) * sin(uT * 17.0 + seed * 3.0);
        vA = on * flick;
        vC = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vA > 0.01 ? 2.2 * projectionMatrix[1][1] * uH / -mv.z : 0.0;
      }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
        float core = exp(-r * r * 18.0) * 6.0 + exp(-r * r * 3.5) * 0.9;
        gl_FragColor = vec4(mix(vC, vec3(1.0, 0.85, 0.75), exp(-r * r * 30.0)) * core * vA, 1.0); }`,
  });
  const fp = new THREE.Points(fg, fm);
  fp.frustumCulled = false;
  fp.renderOrder = 7;
  grp.add(fp);

  // the smoke: puffs born at the flares (and through the crowd round them), rising, spreading, drifting
  const N = 90;
  const sp: number[] = [];
  const sd: number[] = [];
  const sc: number[] = [];
  for (const [x, y, z, side] of emit) {
    const team = side < 0 ? BLUE : ORANGE;
    for (let k = 0; k < N; k++) {
      sp.push(x + (r() - 0.5) * 300, y + (r() - 0.5) * 300 * Math.sign(y), z);
      sd.push(r(), r(), r(), 0);
      sc.push(team.r, team.g, team.b);
    }
  }
  // (each puff carries its flare's seed so it only rises while that flare burns)
  for (let i = 0; i < emit.length; i++) for (let k = 0; k < N; k++) sd[(i * N + k) * 4 + 3] = fseed[i];
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  sg.setAttribute('seed', new THREE.Float32BufferAttribute(sd, 4));
  sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  const sm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    uniforms: { uT, uDay, uEx, uH },
    vertexShader: `uniform float uT; uniform float uDay; uniform float uEx; uniform float uH; attribute vec4 seed; varying vec3 vC; varying float vA; varying float vR; varying float vHot;
      void main(){
        float life = 9.0 + 5.0 * seed.x;
        float age = fract(uT / life + seed.y);
        // its flare's cycle at the moment this puff was born: no smoke from a flare that's out
        float born = uT - age * life;
        float cyc = fract(born / 26.0 + seed.w * 0.137);
        float on = smoothstep(0.0, 0.03, cyc) * (1.0 - smoothstep(0.5 + 0.4 * uEx, 0.6 + 0.4 * uEx, cyc));
        // up, slowing as it cools, out on the wind, spreading
        vec3 p = position;
        float rise = (1.0 - exp(-age * 1.6)) * (1700.0 + 900.0 * seed.z);
        vec2 wind = vec2(0.85, 0.5) * age * age * 1400.0;
        vec2 wob = vec2(sin(age * 5.0 + seed.x * 20.0), cos(age * 4.0 + seed.z * 20.0)) * 160.0 * age;
        p += vec3(wind + wob, rise);
        float size = 180.0 + 900.0 * pow(age, 0.8);
        vA = on * smoothstep(0.0, 0.06, age) * (1.0 - smoothstep(0.25, 1.0, age)) * 0.13;
        vHot = (1.0 - smoothstep(0.0, 0.25, age)) * on;
        vC = color;
        vR = seed.x * 6.2832;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vA > 0.002 ? min(size * 0.01 * projectionMatrix[1][1] * uH / -mv.z, 512.0) : 0.0;
      }`,
    fragmentShader: `uniform float uDay; varying vec3 vC; varying float vA; varying float vR; varying float vHot;
      float h(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
      void main(){
        vec2 d = gl_PointCoord - 0.5;
        float c = cos(vR), s = sin(vR);
        d = mat2(c, -s, s, c) * d;
        float r = length(d) * 2.0;
        if (r > 1.0) discard;
        // a billow: soft round edge broken up by lumps
        float lump = n(d * 4.0 + vR) * 0.65 + n(d * 9.0 - vR) * 0.35;
        float a = (1.0 - smoothstep(0.0, 1.0, r + (lump - 0.5) * 0.35)) * vA;
        // lit by day; at night by the floodlights from above and the flare's red glow from below
        vec3 lit = vC * mix(0.32, 0.75, uDay) + vec3(0.1, 0.1, 0.12) * uDay;
        lit += vec3(1.0, 0.3, 0.12) * vHot * (1.6 - uDay);
        lit *= 0.9 + 0.2 * lump;
        gl_FragColor = vec4(lit, a);
      }`,
  });
  const spts = new THREE.Points(sg, sm);
  spts.frustumCulled = false;
  spts.renderOrder = 7;
  grp.add(spts);
  // (the points' size is in world units: they need the drawing buffer's height)
  const vs = new THREE.Vector2();
  spts.onBeforeRender = fp.onBeforeRender = (rd) => {
    uH.value = rd.getDrawingBufferSize(vs).y * 0.5;
  };
  return {
    group: grp,
    update(t, day, ex) {
      uT.value = t;
      uDay.value = day;
      uEx.value += (Math.min(1, ex) - uEx.value) * 0.02;
    },
  };
}
