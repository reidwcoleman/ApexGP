import * as THREE from 'three';

/**
 * The road: an endless highway generated ahead of the rider. The centreline is sampled every SAMPLE m
 * (position, heading, height); everything on and beside it is addressed in road coordinates (s along,
 * d across: + to the right when facing +s). Scenery is built in chunks of CHUNK samples whose vertices
 * are local to the chunk, so float precision holds however far the ride goes.
 */
export const SAMPLE = 4;
export const CHUNK = 48; // samples per chunk (192 m)

export interface Lane { d: number; dir: 1 | -1 }
export interface Line { d: number; w: number; dash: number; yellow: number }
export interface Layout {
  kind: 'divided' | 'twoway';
  lanes: Lane[];
  lines: Line[];
  edge: number; // asphalt half width
  barrier: boolean;
  rail: number; // guardrail offset (both sides)
  laneW: number;
}

export const LAYOUTS: Record<Layout['kind'], Layout> = {
  divided: {
    kind: 'divided', laneW: 3.7,
    lanes: [{ d: 3.35, dir: 1 }, { d: 7.05, dir: 1 }, { d: 10.75, dir: 1 }, { d: -3.35, dir: -1 }, { d: -7.05, dir: -1 }, { d: -10.75, dir: -1 }],
    lines: [
      { d: 1.5, w: 0.15, dash: 0, yellow: 1 }, { d: -1.5, w: 0.15, dash: 0, yellow: 1 },
      { d: 5.2, w: 0.15, dash: 1, yellow: 0 }, { d: -5.2, w: 0.15, dash: 1, yellow: 0 },
      { d: 8.9, w: 0.15, dash: 1, yellow: 0 }, { d: -8.9, w: 0.15, dash: 1, yellow: 0 },
      { d: 12.6, w: 0.2, dash: 0, yellow: 0 }, { d: -12.6, w: 0.2, dash: 0, yellow: 0 },
    ],
    edge: 15.6, barrier: true, rail: 16.4,
  },
  twoway: {
    kind: 'twoway', laneW: 3.7,
    lanes: [{ d: 1.95, dir: 1 }, { d: 5.65, dir: 1 }, { d: -1.95, dir: -1 }, { d: -5.65, dir: -1 }],
    lines: [
      { d: 0.12, w: 0.11, dash: 0, yellow: 1 }, { d: -0.12, w: 0.11, dash: 0, yellow: 1 },
      { d: 3.8, w: 0.15, dash: 1, yellow: 0 }, { d: -3.8, w: 0.15, dash: 1, yellow: 0 },
      { d: 7.5, w: 0.2, dash: 0, yellow: 0 }, { d: -7.5, w: 0.2, dash: 0, yellow: 0 },
      { d: 99, w: 0, dash: 0, yellow: 0 }, { d: 99, w: 0, dash: 0, yellow: 0 },
    ],
    edge: 10.0, barrier: false, rail: 10.9,
  },
};

// ------------------------------------------------------------------ noise

export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, seed: number): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash(i + seed * 57.3) * (1 - u) + hash(i + 1 + seed * 57.3) * u;
}
export function fbm1(x: number, seed: number, oct = 4): number {
  let a = 0, amp = 0.5, f = 1;
  for (let o = 0; o < oct; o++) { a += amp * (vnoise(x * f, seed + o * 13) * 2 - 1); f *= 2.03; amp *= 0.5; }
  return a;
}
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}

// ------------------------------------------------------------------ the centreline

export class Centerline {
  x: number[] = [0];
  y: number[] = [0];
  z: number[] = [0];
  h: number[] = [0]; // heading: tangent = (sin h, 0, -cos h)
  k: number[] = [0];
  private segLeft = 0;
  private segK = 0;
  private curK = 0;
  private r: () => number;
  constructor(public seed: number, public twisty = 1) {
    this.r = rng(seed);
    this.segLeft = 600 / SAMPLE; // a straight start
    this.ensure(4000);
  }
  get length() { return (this.x.length - 1) * SAMPLE; }
  ensure(s: number) {
    while (this.length < s + 10) {
      if (this.segLeft <= 0) {
        const r = this.r();
        const straight = r < 0.38;
        const radius = 700 + this.r() * 2600 / this.twisty;
        this.segK = straight ? 0 : (this.r() < 0.5 ? -1 : 1) / radius;
        this.segLeft = (straight ? 200 + this.r() * 700 : 250 + this.r() * 650) / SAMPLE;
      }
      this.segLeft--;
      // ease the curvature toward the segment's (clothoid-ish transitions)
      this.curK += (this.segK - this.curK) * 0.03;
      const i = this.x.length - 1;
      const h = this.h[i] + this.curK * SAMPLE;
      const s = (i + 1) * SAMPLE;
      const y = fbm1(s / 900, this.seed + 7, 3) * 26 + fbm1(s / 260, this.seed + 3, 2) * 3;
      this.h.push(h);
      this.k.push(this.curK);
      this.x.push(this.x[i] + Math.sin(h) * SAMPLE);
      this.z.push(this.z[i] - Math.cos(h) * SAMPLE);
      this.y.push(y);
    }
  }
  /** fills out (position at (s, d)), returns heading */
  at(s: number, d: number, out: THREE.Vector3): number {
    const f = Math.max(0, s / SAMPLE);
    const i = Math.min(Math.floor(f), this.x.length - 2);
    const t = f - i;
    const h = this.h[i] + (this.h[i + 1] - this.h[i]) * t;
    const x = this.x[i] + (this.x[i + 1] - this.x[i]) * t;
    const z = this.z[i] + (this.z[i + 1] - this.z[i]) * t;
    const y = this.y[i] + (this.y[i + 1] - this.y[i]) * t;
    out.set(x + Math.cos(h) * d, y, z + Math.sin(h) * d);
    return h;
  }
  heightAt(s: number) {
    const f = Math.max(0, s / SAMPLE), i = Math.min(Math.floor(f), this.x.length - 2), t = f - i;
    return this.y[i] + (this.y[i + 1] - this.y[i]) * t;
  }
  slopeAt(s: number) {
    const f = Math.max(0, s / SAMPLE), i = Math.min(Math.floor(f), this.x.length - 2);
    return (this.y[i + 1] - this.y[i]) / SAMPLE;
  }
  curvAt(s: number) {
    const f = Math.max(0, s / SAMPLE), i = Math.min(Math.floor(f), this.x.length - 2);
    return this.k[i + 1];
  }
}

// ------------------------------------------------------------------ materials

export interface WorldMats {
  road: THREE.MeshStandardMaterial;
  ground: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  sign: THREE.MeshStandardMaterial;
  lamp: THREE.MeshStandardMaterial;
  reflector: THREE.MeshStandardMaterial;
  roadU: { [k: string]: THREE.IUniform };
}

export function makeMaterials(layout: Layout, tex: { asphalt: THREE.Texture; asphaltN: THREE.Texture; grass: THREE.Texture; grassN: THREE.Texture; concrete: THREE.Texture; signs: THREE.Texture }): WorldMats {
  const roadU: { [k: string]: THREE.IUniform } = {
    uAsph: { value: tex.asphalt },
    uLines: { value: layout.lines.map((l) => new THREE.Vector4(l.d, l.w, l.dash, l.yellow)) },
    uLanes: { value: [0, 1, 2, 3, 4, 5].map((i) => (layout.lanes[i] ? layout.lanes[i].d : 999)) },
    uEdge: { value: layout.edge },
    uWet: { value: 0 }, uRain: { value: 0 }, uRainT: { value: 0 },
    uLamp: { value: 0 },
    uLampD: { value: layout.barrier ? 0 : layout.rail + 1.5 },
    uRum: { value: new THREE.Vector3(layout.barrier ? 12.6 : 7.5, layout.barrier ? 1.5 : 0, layout.barrier ? 1 : 0) },
    uRPM: { value: 0.2 },
    uRL: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) },
    uRC: { value: Array.from({ length: 24 }, () => new THREE.Vector3()) },
    uRN: { value: 0 },
  };
  const road = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, normalMap: tex.asphaltN, normalScale: new THREE.Vector2(1.25, 1.25), envMapIntensity: 1.0 });
  road.defines = { USE_UV: '' };
  road.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, roadU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uAsph; uniform vec4 uLines[8]; uniform float uLanes[6]; uniform float uEdge; uniform float uWet; uniform float uRain; uniform float uRainT; uniform float uLamp; uniform float uLampD; uniform vec3 uRum; uniform float uRPM; uniform vec4 uRL[24]; uniform vec3 uRC[24]; uniform int uRN;
varying vec3 vWp;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n21(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float roadMark; float roadRough;`)
      .replace('#include <map_fragment>', `
{
  float s = vUv.x, d = vUv.y, ad = abs(d);
  vec2 tuv = vec2(d, s) / 3.6;
  vec3 a = texture2D(uAsph, tuv).rgb;
  vec3 a2 = texture2D(uAsph, tuv * 0.21 + 0.37).rgb;
  vec3 a3 = texture2D(uAsph, tuv * 3.7 + 0.11).rgb;
  vec3 base = mix(a, a2, 0.35) * (0.82 + 0.36 * dot(a3, vec3(0.333)));
  float lum = dot(base, vec3(0.333));
  base = mix(vec3(lum), base, 0.55) * vec3(0.96, 0.95, 0.92) * 0.78;
  // large-scale: resurfaced strips, darker sealed patches with a seam, sun-faded areas
  float big = n21(vec2(s / 60.0, d / 9.0));
  float patchy = smoothstep(0.62, 0.66, n21(vec2(s / 35.0 + 3.1, floor(d / 3.7))));
  float seam = smoothstep(0.66, 0.645, n21(vec2(s / 35.0 + 3.1, floor(d / 3.7)))) * patchy;
  base *= 0.88 + big * 0.24;
  base = mix(base, base * vec3(0.66, 0.66, 0.68), patchy * 0.65);
  // wheel paths: polished and darker in each lane, an oil stain line between them
  float wear = 0.0, oil = 0.0;
  for (int i = 0; i < 6; i++) {
    float x = d - uLanes[i];
    wear += exp(-pow((abs(x) - 0.82) / 0.32, 2.0));
    oil += exp(-pow(x / 0.32, 2.0));
  }
  float oilN = 0.55 + 0.45 * n21(vec2(s / 2.3, d * 1.7));
  base *= 1.0 - wear * 0.12 - oil * 0.16 * oilN;
  // skid marks now and then
  float skid = step(0.86, n21(vec2(floor(s / 40.0), 7.0))) * smoothstep(0.0, 4.0, mod(s, 40.0)) * smoothstep(26.0, 14.0, mod(s, 40.0));
  float sk = 0.0;
  for (int i = 0; i < 6; i++) { float x = d - uLanes[i] + 0.2 * sin(s * 0.08 + float(i)); sk += exp(-pow((abs(x) - 0.78) / 0.09, 2.0)); }
  base *= 1.0 - skid * sk * 0.45;
  // tar snakes (crack sealant): glossy black ribbons
  float cn = n21(vec2(s / 7.0, d / 2.5)) + 0.25 * n21(vec2(s / 1.3, d / 0.9));
  float crack = smoothstep(0.035, 0.0, abs(cn - 0.62)) * step(0.5, n21(vec2(s / 40.0, d / 5.0 + 9.0)));
  base = mix(base, vec3(0.012), crack * 0.85);
  // painted lines (worn, beaded)
  float m = 0.0; vec3 mc = vec3(0.8);
  float fw = max(fwidth(d), 0.002);
  for (int i = 0; i < 8; i++) {
    vec4 L = uLines[i];
    float e = smoothstep(L.y * 0.5 + fw, L.y * 0.5 - fw, abs(d - L.x));
    float dash = L.z > 0.5 ? smoothstep(0.255, 0.245, fract(s / 12.0)) * smoothstep(0.0, 0.006, fract(s / 12.0)) : 1.0;
    float k = e * dash;
    if (k > m) { m = k; mc = L.w > 0.5 ? vec3(0.7, 0.5, 0.1) : vec3(0.82); }
  }
  float worn = 0.5 + 0.5 * smoothstep(0.15, 0.7, n21(vec2(s / 1.7, d * 9.0))) * (0.7 + 0.3 * n21(vec2(s * 6.0, d * 40.0)));
  m *= worn * (1.0 - wear * 0.3);
  // raised pavement markers between the dashes (retroreflective)
  float rpm = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 L = uLines[i];
    if (L.z < 0.5) continue;
    vec2 q = vec2(d - L.x, mod(s, 12.0) - 7.5);
    rpm = max(rpm, smoothstep(0.07, 0.05, max(abs(q.x), abs(q.y))));
  }
  // rumble strips: milled grooves outside the edge line (and inside the median line)
  float rz = smoothstep(uRum.x + 0.25, uRum.x + 0.3, ad) * smoothstep(uRum.x + 0.75, uRum.x + 0.7, ad);
  rz += uRum.z * smoothstep(uRum.y - 0.75, uRum.y - 0.7, ad) * smoothstep(uRum.y - 0.25, uRum.y - 0.3, ad);
  float groove = rz * smoothstep(0.35, 0.65, abs(fract(s / 0.3) * 2.0 - 1.0));
  base *= 1.0 - groove * 0.35;
  // the shoulder edge: loose gravel and dirt where the asphalt meets the verge
  float edge = smoothstep(uEdge - 0.7, uEdge, ad);
  base = mix(base, vec3(0.07, 0.062, 0.052) * (0.7 + 0.6 * n21(vec2(s * 3.0, d * 5.0))), edge * 0.75);
  roadMark = max(m, rpm);
  // aggregate: stones in the mix catch the light at grazing angles
  float agg = step(0.965, h21(floor(vec2(s, d) * 55.0))) * 0.6;
  roadRough = mix(0.86 - wear * 0.2 - agg * 0.35 - crack * 0.4, 0.5, m) + groove * 0.05 - uWet * (0.58 - wear * 0.12);
  // standing water: puddles in the dips and along the wheel ruts once it has rained long enough
  float pud = smoothstep(0.6, 0.68, n21(vec2(s * 0.07, d * 0.3)) + 0.12 * n21(vec2(s * 0.6, d * 2.0))) * smoothstep(0.35, 0.85, uWet) * (1.0 - m * 0.6);
  roadRough = mix(roadRough, 0.02, pud);
  // rain landing: rings spreading in the water (near the eye only, they alias further out)
  float camD = length(cameraPosition - vWp);
  if (uRain > 0.01 && camD < 30.0) {
    float ring = 0.0;
    for (int k = 0; k < 2; k++) {
      vec2 rp = vec2(s, d) * (2.6 + float(k) * 1.9) + float(k) * 7.3;
      vec2 ci = floor(rp), cf = fract(rp) - 0.5;
      float ph = fract(uRainT * (1.1 + 0.4 * float(k)) + h21(ci));
      float r = length(cf - (vec2(h21(ci + 1.7), h21(ci + 3.1)) - 0.5) * 0.5);
      ring += smoothstep(0.035, 0.0, abs(r - ph * 0.42)) * (1.0 - ph) * step(h21(ci + 9.1), uRain);
    }
    roadRough = mix(roadRough, 0.45, clamp(ring, 0.0, 1.0) * max(pud, uWet * 0.5) * (1.0 - smoothstep(10.0, 30.0, camD)));
  }
  roadRough = clamp(roadRough, 0.02, 1.0);
  base *= 1.0 - pud * 0.3;
  base = mix(base, mc, m);
  base = mix(base, vec3(0.85, 0.85, 0.8), rpm);
  base *= 1.0 - uWet * 0.38;
  // overhead lamps: pools of light every 50 m along the poles
  float lp = 0.0;
  if (uLamp > 0.0) {
    float ss = mod(s + 25.0, 50.0) - 25.0;
    float dd = ad - uLampD - 3.0;
    lp = exp(-(ss * ss) / 120.0 - (dd * dd) / 60.0) + 0.04 * exp(-(dd * dd) / 300.0);
  }
  diffuseColor.rgb *= base;
  totalEmissiveRadiance += base * lp * uLamp * vec3(1.0, 0.7, 0.4) * 2.6 * (1.0 + uWet * 1.5 * (1.0 - roadRough));
  totalEmissiveRadiance += vec3(1.0, 0.95, 0.8) * rpm * uRPM * 1.4;
  // car lamps on the road: glossy reflections (long streaks on a wet road) and a little spill
  vec3 V = normalize(cameraPosition - vWp);
  float a2r = pow(mix(0.42, 0.16, uWet) * (0.6 + roadRough * 0.6), 2.0);
  for (int i = 0; i < 24; i++) {
    if (i >= uRN) break;
    vec3 Lp = uRL[i].xyz - vWp;
    float dist2 = dot(Lp, Lp);
    vec3 Ld = Lp * inversesqrt(dist2);
    vec3 H = normalize(Ld + V);
    float nh = max(H.y, 0.0);
    float dd2 = nh * nh * (a2r - 1.0) + 1.0;
    float D = a2r / (3.14159 * dd2 * dd2);
    float F = 0.04 + 0.96 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float spill = 0.6 / (1.0 + dist2 * 0.5);
    totalEmissiveRadiance += uRC[i] * uRL[i].w * (D * F * (0.35 + uWet * 1.6) * max(Ld.y, 0.0) / (1.0 + dist2 * 0.004) + spill * base * max(Ld.y, 0.0));
  }
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roadRough, 0.06, 1.0);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>');
    // emissive after map: move the emissive declaration earlier so the block above can add to it
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', '').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nvec3 totalEmissiveRadiance = emissive;');
  };

  const ground = new THREE.MeshStandardMaterial({ color: 0x5e6450, roughness: 1, map: tex.grass, normalMap: tex.grassN });
  ground.defines = { USE_UV: '' };
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.88, map: tex.concrete });
  const steel = new THREE.MeshStandardMaterial({ color: 0xa9adb0, roughness: 0.45, metalness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2c2d, roughness: 0.7 });
  const sign = new THREE.MeshStandardMaterial({ map: tex.signs, roughness: 0.55, emissive: 0xffffff, emissiveMap: tex.signs, emissiveIntensity: 0 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffb36a, emissiveIntensity: 0 });
  const reflector = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0 });
  return { road, ground, concrete, steel, dark, sign, lamp, reflector, roadU };
}

// ------------------------------------------------------------------ signs (fictional places)

const PLACES = ['Harlow', 'Kestrel Falls', 'Ashby', 'Millbrook', 'Dunmore', 'Calder', 'Westvale', 'Orrin', 'Fenwick', 'Larkspur', 'Bramwell', 'Corvin', 'Halbrook', 'Easton Ridge', 'Pell City', 'Norwood', 'Grayling', 'Stowe Hill', 'Redmond Gap', 'Quarry Rd'];
export const SIGN_ROWS = 8;
export function makeSignAtlas(): THREE.CanvasTexture {
  const W = 1024, H = 256 * SIGN_ROWS;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const r = rng(99);
  for (let i = 0; i < SIGN_ROWS; i++) {
    const y0 = i * 256;
    g.fillStyle = '#0d5a34';
    g.fillRect(0, y0, W, 256);
    g.strokeStyle = '#e8ece8';
    g.lineWidth = 7;
    g.beginPath(); g.roundRect(10, y0 + 10, W - 20, 236, 18); g.stroke();
    g.fillStyle = '#eef2ee';
    const a = PLACES[Math.floor(r() * PLACES.length)], b = PLACES[Math.floor(r() * PLACES.length)];
    g.font = '600 78px "Barlow", "Arial Narrow", sans-serif';
    g.textBaseline = 'middle';
    if (i % 3 === 0) {
      g.fillText(`EXIT ${10 + Math.floor(r() * 80)}`, 40, y0 + 64);
      g.font = '600 92px "Barlow", "Arial Narrow", sans-serif';
      g.fillText(a, 40, y0 + 160);
      g.font = '600 70px "Barlow", sans-serif';
      g.fillText(`${1 + Math.floor(r() * 2)} MILE`, W - 290, y0 + 160);
    } else {
      g.font = '600 84px "Barlow", "Arial Narrow", sans-serif';
      g.fillText(a, 40, y0 + 78);
      g.fillText(b, 40, y0 + 182);
      g.textAlign = 'right';
      g.fillText(String(3 + Math.floor(r() * 40)), W - 40, y0 + 78);
      g.fillText(String(20 + Math.floor(r() * 90)), W - 40, y0 + 182);
      g.textAlign = 'left';
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ------------------------------------------------------------------ geometry helpers

class Builder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  geometry(computeNormals = false) {
    // wind every triangle to face the way its vertices' normals say (the sweeps mirror their axes)
    const P = this.pos, N = this.nor, I = this.idx;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * (N[a] + N[b] + N[c]) + ny * (N[a + 1] + N[b + 1] + N[c + 1]) + nz * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { I[t + 1] = c / 3; I[t + 2] = b / 3; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    if (computeNormals) g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.idx.length === 0; }
}

/** a 2D profile (d offset, height) swept along the road between samples i0..i1 */
function sweep(b: Builder, cl: Centerline, i0: number, i1: number, origin: THREE.Vector3, prof: [number, number][], d0: number, side: 1 | -1, uScale = 1) {
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), N = new THREE.Vector3();
  const rows: number[][] = [];
  for (let i = i0; i <= i1; i++) {
    const s = i * SAMPLE;
    const row: number[] = [];
    let acc = 0;
    for (let j = 0; j < prof.length; j++) {
      const [pd, ph] = prof[j];
      const h = cl.at(s, d0 + pd * side, P);
      P.y += ph; P.sub(origin);
      // normal from the profile segment
      const [qd, qh] = prof[Math.min(j + 1, prof.length - 1)];
      const [rd, rh] = prof[Math.max(j - 1, 0)];
      const td = (qd - rd) * side, th = qh - rh;
      const len = Math.hypot(td, th) || 1;
      const nd = -th / len * side, ny = td / len * side;
      N.set(Math.cos(h) * nd, ny, Math.sin(h) * nd).normalize();
      if (j > 0) acc += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
      row.push(b.vert(P, N, s * uScale, acc));
      void Q;
    }
    rows.push(row);
  }
  for (let r = 0; r < rows.length - 1; r++)
    for (let j = 0; j < prof.length - 1; j++) {
      if (side > 0) b.quad(rows[r][j], rows[r + 1][j], rows[r + 1][j + 1], rows[r][j + 1]);
      else b.quad(rows[r][j], rows[r][j + 1], rows[r + 1][j + 1], rows[r + 1][j]);
    }
}

function boxAt(b: Builder, center: THREE.Vector3, size: [number, number, number], heading: number, uvScale = 1) {
  const [w, h, d] = size;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  // local axes: right r=(cos,0,sin), fwd f=(sin,0,-cos), up
  const ax = (lx: number, ly: number, lz: number, out: THREE.Vector3) => out.set(center.x + cos * lx + sin * lz, center.y + ly, center.z + sin * lx - cos * lz);
  const faces: [number[], number[]][] = [
    [[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]],
  ];
  const P = new THREE.Vector3(), N = new THREE.Vector3();
  for (const [n, u] of faces) {
    const nv = new THREE.Vector3(...(n as [number, number, number]));
    const uv = new THREE.Vector3(...(u as [number, number, number]));
    const vv = new THREE.Vector3().crossVectors(nv, uv);
    const half = [w / 2, h / 2, d / 2];
    const ext = (v: THREE.Vector3) => Math.abs(v.x) * half[0] + Math.abs(v.y) * half[1] + Math.abs(v.z) * half[2];
    const en = ext(nv), eu = ext(uv), ev = ext(vv);
    N.set(cos * nv.x + sin * nv.z, nv.y, sin * nv.x - cos * nv.z);
    const ids: number[] = [];
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = nv.x * en + uv.x * eu * su + vv.x * ev * sv;
      const ly = nv.y * en + uv.y * eu * su + vv.y * ev * sv;
      const lz = nv.z * en + uv.z * eu * su + vv.z * ev * sv;
      ax(lx, ly, lz, P);
      ids.push(b.vert(P, N, (su * eu + eu) * uvScale, (sv * ev + ev) * uvScale));
    }
    b.quad(ids[0], ids[1], ids[2], ids[3]);
  }
}

// ------------------------------------------------------------------ chunks

export interface TreeSlot { x: number; y: number; z: number; scale: number; row: number; rot: number }

export interface ChunkObjects { group: THREE.Group; trees: TreeSlot[]; lamps: THREE.Vector3[]; bridgeAt: number | null; gantryAt: number | null }

export class Chunk {
  group = new THREE.Group();
  trees: TreeSlot[] = [];
  lamps: THREE.Vector3[] = [];
  /** solid things the rider can hit: [sFrom, sTo, dFrom, dTo] */
  solids: [number, number, number, number][] = [];
  constructor(public index: number) {}
  dispose() {
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.group.removeFromParent();
  }
}

/** ground height beyond the asphalt: a shallow ditch, then rolling land (relative to the road) */
export function groundOffset(s: number, d: number, edge: number, seed: number) {
  const a = Math.abs(d) - edge;
  if (a <= 0) return -0.05;
  const side = d > 0 ? 1 : -1;
  const ditch = -0.9 * Math.exp(-Math.pow((a - 6) / 3.2, 2));
  const rise = Math.max(0, a - 10);
  const slope = (fbm1(s / 420 + side * 11, seed + 21, 3) * 0.5 + 0.18) * rise * 0.32;
  const roll = fbm1(s / 140 + side * 5, seed + 33, 3) * Math.min(1, rise / 30) * 7;
  return ditch + slope + roll - 0.05 * Math.min(1, a);
}

const GROUND_D = [0, 2, 5, 8, 11, 15, 22, 32, 46, 66, 95, 140, 210, 320, 480, 700];

export function buildChunk(cl: Centerline, layout: Layout, mats: WorldMats, index: number, seed: number): Chunk {
  const ch = new Chunk(index);
  const i0 = index * CHUNK, i1 = i0 + CHUNK;
  cl.ensure((i1 + 2) * SAMPLE);
  const origin = new THREE.Vector3();
  cl.at(i0 * SAMPLE, 0, origin);
  ch.group.position.copy(origin);
  const P = new THREE.Vector3(), N = new THREE.Vector3(0, 1, 0);
  const r = rng(seed * 7919 + index * 104729);

  // road surface: rows across at the line positions for crisp normals
  {
    const b = new Builder();
    const cols: number[] = [];
    for (let d = -layout.edge; d <= layout.edge + 1e-6; d += layout.edge / 6) cols.push(d);
    for (let i = i0; i <= i1; i++) {
      const s = i * SAMPLE;
      for (const d of cols) {
        cl.at(s, d, P); P.sub(origin);
        b.vert(P, N, s, d);
      }
    }
    const n = cols.length;
    for (let r0 = 0; r0 < CHUNK; r0++) for (let j = 0; j < n - 1; j++) b.quad(r0 * n + j, (r0 + 1) * n + j, (r0 + 1) * n + j + 1, r0 * n + j + 1);
    const g = b.geometry();
    g.computeTangents?.();
    const m = new THREE.Mesh(g, mats.road);
    m.receiveShadow = true;
    m.name = 'road';
    ch.group.add(m);
  }

  // ground on both sides
  for (const side of [1, -1] as const) {
    const b = new Builder();
    const ds = GROUND_D.map((g) => side * (layout.edge + g));
    for (let i = i0; i <= i1; i += 2) {
      const s = i * SAMPLE;
      for (const d of ds) {
        cl.at(s, d, P);
        P.y += groundOffset(s, d, layout.edge, seed);
        P.sub(origin);
        b.vert(P, N, s / 6, d / 6);
      }
    }
    const n = ds.length, rows = CHUNK / 2;
    for (let r0 = 0; r0 < rows; r0++)
      for (let j = 0; j < n - 1; j++) {
        if (side > 0) b.quad(r0 * n + j, (r0 + 1) * n + j, (r0 + 1) * n + j + 1, r0 * n + j + 1);
        else b.quad(r0 * n + j, r0 * n + j + 1, (r0 + 1) * n + j + 1, (r0 + 1) * n + j);
      }
    const g = b.geometry(true);
    const m = new THREE.Mesh(g, mats.ground);
    m.receiveShadow = true;
    ch.group.add(m);
  }

  // median barrier (jersey profile)
  const conc = new Builder();
  const steel = new Builder();
  const dark = new Builder();
  const refl = new Builder();
  const lampB = new Builder();
  if (layout.barrier) {
    const prof: [number, number][] = [[-0.3, 0], [-0.28, 0.08], [-0.2, 0.25], [-0.1, 0.82], [0.1, 0.82], [0.2, 0.25], [0.28, 0.08], [0.3, 0]];
    sweep(conc, cl, i0, i1, origin, prof, 0, 1, 1 / 3);
    ch.solids.push([i0 * SAMPLE, i1 * SAMPLE, -0.35, 0.35]);
  }
  // guardrails: W-beam on posts
  for (const side of [1, -1] as const) {
    if (!layout.barrier && side < 0) {
      // two-way roads: a rail on the oncoming side too
    }
    const d0 = layout.rail * side;
    const beam: [number, number][] = [[0, 0.5], [-0.06, 0.56], [0, 0.62], [-0.06, 0.68], [0, 0.75]];
    sweep(steel, cl, i0, i1, origin, beam.map(([a, h]) => [a, h] as [number, number]), d0, side);
    for (let i = i0; i < i1; i += 1) {
      if (i % 1 !== 0) continue;
      const s = i * SAMPLE + 2;
      const h = cl.at(s, d0 + side * 0.12, P);
      P.y += 0.38; P.sub(origin);
      boxAt(dark, P, [0.1, 0.8, 0.15], h);
      if (i % 5 === 0) { // reflector on every fifth post
        cl.at(s, d0 - side * 0.05, P); P.y += 0.64; P.sub(origin);
        boxAt(refl, P, [0.06, 0.08, 0.02], h);
      }
    }
    ch.solids.push([i0 * SAMPLE, i1 * SAMPLE, side > 0 ? d0 - 0.1 : d0 - 0.3, side > 0 ? d0 + 0.3 : d0 + 0.1]);
  }

  // light poles (on the median for divided roads, on the right otherwise) every 50 m
  for (let s = Math.ceil((i0 * SAMPLE) / 50) * 50; s < i1 * SAMPLE; s += 50) {
    const sides: (1 | -1)[] = layout.barrier ? [1] : [1];
    for (const side of sides) {
      const dp = layout.barrier ? 0 : (layout.rail + 1.5) * side;
      const h = cl.at(s, dp, P);
      P.sub(origin);
      const base = P.clone();
      boxAt(steel, base.clone().setY(base.y + 5.5), [0.18, 11, 0.18], h);
      const arms = layout.barrier ? [1, -1] : [-side];
      for (const a of arms) {
        const arm = new THREE.Vector3();
        cl.at(s, dp + a * 1.6, arm); arm.sub(origin); arm.y = base.y + 10.9;
        boxAt(steel, arm, [3.2, 0.12, 0.12], h);
        const head = new THREE.Vector3();
        cl.at(s, dp + a * 3.0, head); head.sub(origin); head.y = base.y + 10.8;
        boxAt(dark, head, [0.7, 0.16, 0.3], h);
        cl.at(s, dp + a * 3.0, head); head.sub(origin); head.y = base.y + 10.7;
        boxAt(lampB, head, [0.55, 0.04, 0.22], h);
        ch.lamps.push(head.clone().add(origin));
      }
    }
  }

  // delineator posts on the right shoulder every 40 m
  for (let s = Math.ceil((i0 * SAMPLE) / 40) * 40; s < i1 * SAMPLE; s += 40) {
    for (const side of [1, -1]) {
      const h = cl.at(s, (layout.edge - 0.6) * side, P);
      P.y += 0.6; P.sub(origin);
      boxAt(conc, P, [0.1, 1.2, 0.1], h);
      P.y += 0.42;
      boxAt(refl, P.clone().addScaledVector(new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)), -0.055), [0.07, 0.12, 0.01], h);
    }
  }

  // an overpass every few km, a sign gantry between them
  const sMid = (i0 + CHUNK / 2) * SAMPLE;
  if (index > 2 && r() < 0.16) {
    const h = cl.at(sMid, 0, P);
    P.sub(origin);
    const span = layout.edge + 14;
    const deckY = P.y + 6.2;
    const c = new THREE.Vector3(P.x, deckY + 0.6, P.z);
    boxAt(conc, c, [span * 2 + 20, 1.2, 12], h, 0.4);
    // parapets
    for (const z of [-5.8, 5.8]) {
      const pp = c.clone().addScaledVector(new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)), z);
      pp.y += 1.15;
      boxAt(conc, pp, [span * 2 + 20, 1.1, 0.35], h, 0.4);
    }
    // girders underneath
    for (const z of [-4, -1.3, 1.3, 4]) {
      const gp = c.clone().addScaledVector(new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)), z);
      gp.y -= 0.95;
      boxAt(conc, gp, [span * 2 + 20, 0.8, 0.5], h, 0.4);
    }
    // piers + abutments
    const piers = layout.barrier ? [0, span - 1.5, -(span - 1.5)] : [span - 1.5, -(span - 1.5)];
    for (const d of piers) {
      cl.at(sMid, d, P); P.sub(origin);
      const hh = deckY - P.y;
      for (const z of [-3.6, 3.6]) {
        const q = P.clone().addScaledVector(new THREE.Vector3(Math.sin(h), 0, -Math.cos(h)), z);
        q.y += hh / 2 - 0.2;
        boxAt(conc, q, [1.1, hh, 1.1], h, 0.4);
      }
      const cap = P.clone(); cap.y = deckY - 0.5;
      boxAt(conc, cap, [1.5, 0.9, 9.5], h, 0.4);
      ch.solids.push([sMid - 4.2, sMid + 4.2, d - 0.7, d + 0.7]);
    }
    for (const side of [1, -1]) {
      cl.at(sMid, side * (span + 6), P); P.sub(origin);
      const hh = deckY - P.y + 1;
      const q = P.clone(); q.y += hh / 2 - 1;
      boxAt(conc, q, [12, hh, 13], h, 0.4);
    }
  } else if (index > 1 && r() < 0.22) {
    const h = cl.at(sMid, 0, P);
    P.sub(origin);
    const legs = layout.barrier ? [layout.rail + 0.8, 0] : [layout.rail + 0.8, -(layout.rail + 0.8)];
    const span0 = layout.barrier ? -0.2 : -(layout.rail + 0.8);
    const span1 = layout.rail + 0.8;
    for (const d of legs) {
      cl.at(sMid, d, P); P.sub(origin);
      const q = P.clone(); q.y += 4;
      boxAt(steel, q, [0.4, 8, 0.4], h);
      ch.solids.push([sMid - 0.4, sMid + 0.4, d - 0.4, d + 0.4]);
    }
    const mid = (span0 + span1) / 2;
    cl.at(sMid, mid, P); P.sub(origin); P.y = (cl.heightAt(sMid) - origin.y) + 7.6;
    for (const dy of [-0.5, 0.5]) boxAt(steel, P.clone().setY(P.y + dy), [span1 - span0, 0.16, 0.16], h);
    // two signs hanging off the truss, front faces toward the oncoming rider (-s)
    const signs = layout.barrier ? [[4.5, 6.5], [10.6, 5.5]] : [[2.5, 5.2], [-2.5, 5.2]];
    const row0 = Math.floor(r() * SIGN_ROWS);
    signs.forEach(([d, w], k) => {
      const c = new THREE.Vector3();
      cl.at(sMid - 0.3, d, c); c.sub(origin); c.y = cl.heightAt(sMid) - origin.y + 6.9;
      signQuad(ch, c, w, w * 0.25, h, (row0 + k) % SIGN_ROWS, mats.sign);
    });
  }

  for (const [b, m] of [[conc, mats.concrete], [steel, mats.steel], [dark, mats.dark], [refl, mats.reflector], [lampB, mats.lamp]] as const) {
    if (b.empty) continue;
    const mesh = new THREE.Mesh(b.geometry(), m);
    mesh.castShadow = m !== mats.lamp && m !== mats.reflector;
    mesh.receiveShadow = true;
    ch.group.add(mesh);
  }

  // trees: a dense band each side, gaps here and there
  const rows = { broad: [0, 1, 2, 4], fir: [5, 6, 7, 8], shrub: [9, 10, 11] };
  for (const side of [1, -1] as const) {
    const fieldGap = fbm1((i0 * SAMPLE) / 700 + side * 3, seed + 55, 2) > 0.18; // open fields sometimes
    for (let k = 0; k < 120; k++) {
      const s = (i0 + r() * CHUNK) * SAMPLE;
      const near = r() < 0.55;
      let d = layout.edge + (near ? 16 + r() * 26 : 40 + r() * 140);
      if (fieldGap && d < 120 && r() < 0.85) continue;
      d *= side;
      cl.at(s, d, P);
      P.y += groundOffset(s, d, layout.edge, seed) - 0.3;
      const fir = r() < 0.55;
      const shrub = !fir && r() < 0.25 && Math.abs(d) < layout.edge + 30;
      const list = shrub ? rows.shrub : fir ? rows.fir : rows.broad;
      const row = list[Math.floor(r() * list.length)];
      const scale = shrub ? 0.9 + r() * 0.8 : 0.65 + r() * 0.55;
      ch.trees.push({ x: P.x, y: P.y, z: P.z, scale, row, rot: r() * Math.PI * 2 });
    }
  }
  return ch;
}

function signQuad(ch: Chunk, c: THREE.Vector3, w: number, h: number, heading: number, row: number, mat: THREE.Material) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // canvas rows run top-down and the texture is flipped: row i spans v (R-1-i .. R-i) / R
  for (let i = 0; i < uv.count; i++) uv.setY(i, (SIGN_ROWS - 1 - row + uv.getY(i)) / SIGN_ROWS);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(c);
  // plane faces +z; the rider looks along (sin h, 0, -cos h), so the sign must face the opposite way
  m.rotation.y = -heading;
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.12), new THREE.MeshStandardMaterial({ color: 0x6d7174, roughness: 0.5, metalness: 0.6 }));
  back.position.copy(c);
  back.rotation.y = -heading;
  back.translateZ(-0.07);
  ch.group.add(m, back);
}
