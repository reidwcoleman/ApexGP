import * as THREE from 'three';
import { Effect, EffectAttribute } from 'postprocessing';

/**
 * Weather that changes as you ride. A state machine drifts between clear, cloudy, drizzle, rain,
 * storm and fog (or holds one, when the player picks it), blending over ~25 s. What it drives:
 *   clouds: an overcast deck closing over the real sky, less sun, less sky light;
 *   rain:   falling streaks around the rider (stretched by the bike's own speed), spray off every
 *           car's tyres, drops on the visor that the wind drags up and out, a hiss in the helmet;
 *   wetness: the road soaks up (and slowly dries) after the rain, darker, glossier, puddled, and the
 *           tyres lose grip with it; drivers slow down and turn their lights on;
 *   fog:    a thick haze;
 *   wind:   gusts that shove the bike off its line;
 *   storm:  lightning (sky and world flash, thunder after the light by the strike's distance).
 */

export type WeatherId = 'clear' | 'cloudy' | 'drizzle' | 'rain' | 'storm' | 'fog';
export type WeatherPick = 'dynamic' | WeatherId;
export interface WState { clouds: number; rain: number; fog: number; wind: number }
export const WSTATES: Record<WeatherId, WState & { name: string }> = {
  clear: { name: 'Clear', clouds: 0.1, rain: 0, fog: 0.05, wind: 0.15 },
  cloudy: { name: 'Cloudy', clouds: 0.72, rain: 0, fog: 0.15, wind: 0.35 },
  drizzle: { name: 'Drizzle', clouds: 0.86, rain: 0.3, fog: 0.3, wind: 0.3 },
  rain: { name: 'Rain', clouds: 0.95, rain: 0.7, fog: 0.42, wind: 0.5 },
  storm: { name: 'Storm', clouds: 1, rain: 1, fog: 0.55, wind: 0.95 },
  fog: { name: 'Fog', clouds: 0.6, rain: 0, fog: 1, wind: 0.08 },
};
const NEXT: Record<WeatherId, WeatherId[]> = {
  clear: ['cloudy', 'cloudy', 'fog', 'clear'],
  cloudy: ['clear', 'drizzle', 'rain', 'fog'],
  drizzle: ['rain', 'cloudy', 'rain', 'clear'],
  rain: ['storm', 'drizzle', 'cloudy', 'storm'],
  storm: ['rain', 'rain', 'drizzle'],
  fog: ['cloudy', 'clear', 'drizzle'],
};

export class Weather {
  cur: WState = { ...WSTATES.cloudy };
  from: WState = { ...WSTATES.cloudy };
  to: WState = { ...WSTATES.cloudy };
  id: WeatherId = 'cloudy';
  pick: WeatherPick = 'dynamic';
  blend = 1; blendDur = 25; hold = 80;
  wetness = 0; visor = 0;
  flash = 0; private nextStrike = 10; private thunderAt: { t: number; loud: number }[] = [];
  gust = 0; private gustPhase = Math.random() * 100;
  time = 0;
  onChange: ((id: WeatherId) => void) | null = null;
  onThunder: ((loud: number) => void) | null = null;

  reset(pick: WeatherPick, start: WeatherId) {
    this.pick = pick;
    this.id = pick === 'dynamic' ? start : pick;
    this.cur = { ...WSTATES[this.id] };
    this.from = { ...this.cur }; this.to = { ...this.cur };
    this.blend = 1;
    this.hold = 50 + Math.random() * 40;
    this.wetness = this.cur.rain > 0.2 ? Math.min(1, this.cur.rain * 1.1) : 0;
    this.visor = 0;
    this.thunderAt = [];
  }
  private go(id: WeatherId) {
    this.from = { ...this.cur };
    this.to = { ...WSTATES[id] };
    this.id = id;
    this.blend = 0;
    this.blendDur = 18 + Math.random() * 14;
    this.hold = 55 + Math.random() * 60;
    this.onChange?.(id);
  }
  update(dt: number, speed: number) {
    this.time += dt;
    if (this.pick === 'dynamic') {
      this.hold -= dt;
      if (this.hold <= 0 && this.blend >= 1) { const opts = NEXT[this.id]; this.go(opts[Math.floor(Math.random() * opts.length)]); }
    } else if (this.id !== this.pick) this.go(this.pick);
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendDur);
      const k = this.blend * this.blend * (3 - 2 * this.blend);
      for (const key of ['clouds', 'rain', 'fog', 'wind'] as const) this.cur[key] = this.from[key] + (this.to[key] - this.from[key]) * k;
    }
    // the road soaks up quickly and dries slowly (faster with sun and wind)
    const r = this.cur.rain;
    if (r > 0.05) this.wetness = Math.min(1, this.wetness + r * dt * 0.05);
    else this.wetness = Math.max(0, this.wetness - dt * (0.004 + (1 - this.cur.clouds) * 0.006 + this.cur.wind * 0.003));
    // the visor: drops land in proportion to rain and speed; the wind clears them a little
    this.visor += (Math.min(1, r * (0.6 + speed / 60)) - this.visor) * Math.min(1, dt * 0.7);
    // gusts: slow swells with sharp edges
    this.gustPhase += dt;
    const swell = Math.sin(this.gustPhase * 0.37) * 0.6 + Math.sin(this.gustPhase * 1.13 + 2) * 0.3 + Math.sin(this.gustPhase * 2.9) * 0.1;
    this.gust = this.cur.wind * Math.max(0, swell) * Math.sign(Math.sin(this.gustPhase * 0.05) + 0.3);
    // lightning in a storm: a double strike, the thunder later by the distance
    this.flash = Math.max(0, this.flash - dt * 5);
    const stormy = Math.max(0, (r - 0.8) / 0.2) * this.cur.clouds;
    if (stormy > 0.2) {
      this.nextStrike -= dt * stormy;
      if (this.nextStrike <= 0) {
        this.nextStrike = 5 + Math.random() * 14;
        const dist = 0.6 + Math.random() * 4; // km
        this.flash = 1.2 / Math.sqrt(dist);
        setTimeout(() => { this.flash = Math.max(this.flash, 0.8 / Math.sqrt(dist)); }, 90 + Math.random() * 140);
        this.thunderAt.push({ t: this.time + dist * 2.9, loud: Math.min(1, 1.6 / dist) });
      }
    }
    for (let i = this.thunderAt.length - 1; i >= 0; i--) if (this.time >= this.thunderAt[i].t) { this.onThunder?.(this.thunderAt[i].loud); this.thunderAt.splice(i, 1); }
  }
}

// ------------------------------------------------------------------ rain streaks around the camera

export class RainFX {
  mesh: THREE.InstancedMesh;
  u = { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -9, 0) }, uT: { value: 0 }, uBox: { value: new THREE.Vector3(44, 26, 44) }, uLen: { value: 0.4 }, uA: { value: 0 }, uCol: { value: new THREE.Color(0.7, 0.72, 0.75) }, uFlash: { value: 0 } };
  constructor(count: number) {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, -0.5, 0);
    const off = new Float32Array(count * 3);
    for (let i = 0; i < off.length; i++) off[i] = Math.random();
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform vec3 uCam, uVel, uBox; uniform float uT, uLen;
        attribute vec3 aOff; varying float vA; varying float vY;
        void main(){
          vec3 rel = aOff * uBox + uVel * uT * (0.85 + aOff.x * 0.3) - uCam;
          vec3 w = uCam + (fract(rel / uBox) - 0.5) * uBox;
          vec3 dir = normalize(uVel);
          vec3 toCam = normalize(cameraPosition - w);
          vec3 side = normalize(cross(dir, toCam));
          float len = uLen * (0.7 + aOff.y * 0.6);
          float d = length(cameraPosition - w);
          vec3 p = w + dir * position.y * -len + side * position.x * max(0.006, d * 0.0035);
          vA = smoothstep(1.5, 4.0, d) * (1.0 - smoothstep(12.0, 21.0, d));
          vY = position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uA, uFlash; uniform vec3 uCol; varying float vA; varying float vY;
        void main(){ float a = uA * vA * (0.4 + 0.6 * (1.0 + vY)); gl_FragColor = vec4(uCol * (1.0 + uFlash * 6.0), a); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    const I = new THREE.Matrix4();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, I);
  }
  update(t: number, cam: THREE.Vector3, bikeVel: THREE.Vector3, rain: number, wind: THREE.Vector3, light: THREE.Color, flash: number) {
    this.u.uCam.value.copy(cam);
    this.u.uT.value = t;
    // rain falls at ~9 m/s; relative to the rider it streams past at the bike's speed
    this.u.uVel.value.set(wind.x - bikeVel.x, -9, wind.z - bikeVel.z);
    const rel = this.u.uVel.value.length();
    this.u.uLen.value = Math.min(1.2, 0.3 + rel * 0.016);
    this.u.uA.value = Math.min(0.6, rain * 0.7) / (1 + Math.max(0, rel - 10) / 22);
    this.u.uCol.value.copy(light);
    this.u.uFlash.value = flash;
    this.mesh.count = Math.round(this.mesh.instanceMatrix.count * Math.min(1, rain * 1.2));
    this.mesh.visible = rain > 0.02;
  }
}

// ------------------------------------------------------------------ tyre spray off the cars

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number }
export class SprayFX {
  mesh: THREE.InstancedMesh;
  private puffs: Puff[] = [];
  private aA: THREE.InstancedBufferAttribute;
  private M = new THREE.Matrix4();
  color = new THREE.Color(0.6, 0.62, 0.65);
  constructor(private max: number) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.aA = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    g.setAttribute('aA', this.aA);
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grd; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: { uMap: { value: tex }, uCol: { value: this.color }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0.001 }, fogNear: { value: 1 }, fogFar: { value: 1000 } },
      vertexShader: `attribute float aA; varying vec2 vUv; varying float vA;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vA = aA;
          vec3 c = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float s = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
          vec4 mvPosition = viewMatrix * vec4(c, 1.0); mvPosition.xy += position.xy * s;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uCol; varying vec2 vUv; varying float vA;
        #include <fog_pars_fragment>
        void main(){ float a = texture2D(uMap, vUv).a * vA; gl_FragColor = vec4(uCol, a);
          #include <fog_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 4;
  }
  emit(x: number, y: number, z: number, vx: number, vz: number, n: number) {
    for (let i = 0; i < n && this.puffs.length < this.max; i++)
      this.puffs.push({ x: x + (Math.random() - 0.5) * 0.6, y: y + Math.random() * 0.2, z: z + (Math.random() - 0.5) * 0.6, vx: vx * 0.65 + (Math.random() - 0.5) * 2, vy: 0.6 + Math.random() * 1.4, vz: vz * 0.65 + (Math.random() - 0.5) * 2, age: 0, life: 0.7 + Math.random() * 0.7, size: 0.5 + Math.random() * 0.5 });
  }
  update(dt: number, amount: number) {
    const a = this.aA.array as Float32Array;
    let k = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      if (p.age > p.life) { this.puffs.splice(i, 1); continue; }
      const drag = Math.exp(-dt * 2.2);
      p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag - 0.6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.age / p.life;
      const s = p.size * (1 + u * 4);
      this.M.makeScale(s, s, s).setPosition(p.x, p.y, p.z);
      this.mesh.setMatrixAt(k, this.M);
      a[k] = amount * 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u);
      k++;
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aA.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ the visor: the helmet's brow and the water on it

const VISOR_FRAG = /* glsl */ `
uniform float uWater, uTime, uSpeed, uBrow;
float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec3 drops(vec2 uv, float scale, float speed, float t, float density, float seed) {
  // returns (offset.xy, coverage): drops sit in cells; at speed the air stretches them and drags them up the visor
  float stretch = 1.0 + speed / 22.0;
  vec2 p = uv * vec2(1.78, 1.0) * scale;
  p.y = p.y / stretch - t * (0.08 + speed * 0.035);
  vec2 cell = floor(p), f = fract(p) - 0.5;
  float life = floor(t * 0.35 + h1(cell + seed) * 4.0);
  if (h1(cell + seed + life * 1.37) > density) return vec3(0.0);
  vec2 c = (vec2(h1(cell + 3.1 + seed), h1(cell + 7.7 + seed)) - 0.5) * 0.5;
  float rad = 0.1 + 0.16 * h1(cell + 1.3 + seed);
  vec2 d = (f - c) / rad;
  d.y *= 1.0 + 0.25 * step(0.0, -d.y);   // a heavier bottom, like a bead of water
  float l = length(d);
  float m = smoothstep(1.0, 0.82, l);
  return vec3(d * m, m);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 col = inputColor.rgb;
  if (uWater > 0.01) {
    vec3 A = drops(uv, 7.0, uSpeed, uTime, uWater * 0.16, 0.0);
    vec3 B = drops(uv + 0.31, 13.0, uSpeed, uTime * 1.2, uWater * 0.26, 5.0);
    vec3 C = drops(uv + 0.67, 24.0, uSpeed, uTime * 1.4, uWater * 0.34, 9.0);
    vec3 D = A.z > 0.0 ? A : B.z > 0.0 ? B : C;
    float sc = A.z > 0.0 ? 0.06 : B.z > 0.0 ? 0.035 : 0.02;
    if (D.z > 0.0) {
      // each drop is a little lens: the view through it is flipped and squeezed, its rim dark, a glint on top
      vec3 through = texture2D(inputBuffer, clamp(uv - D.xy * sc, 0.001, 0.999)).rgb;
      float l = length(D.xy);
      through *= 1.0 - 0.45 * smoothstep(0.55, 0.95, l);
      through += vec3(0.9) * smoothstep(0.35, 0.0, length(D.xy - vec2(-0.3, 0.45))) * 0.35;
      col = mix(col, through, D.z);
    }
  }
  // the helmet's brow at the top of the visor
  float top = smoothstep(0.92, 1.0, uv.y + 0.03 * sin(uv.x * 3.14159));
  col *= 1.0 - uBrow * top * 0.8;
  outputColor = vec4(col, inputColor.a);
}`;

export class VisorEffect extends Effect {
  constructor() {
    super('Visor', VISOR_FRAG, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([
        ['uWater', new THREE.Uniform(0)], ['uTime', new THREE.Uniform(0)], ['uSpeed', new THREE.Uniform(0)], ['uBrow', new THREE.Uniform(0.85)],
      ]),
    });
  }
}
