import * as THREE from 'three';

/** Times of day. Dusk is the look of the clip this game was made from: a flat white overcast, the land
 *  nearly black, colour drained, tail lights the brightest thing on the road. */
export type TimeId = 'dusk' | 'night' | 'overcast' | 'golden';

export interface Look {
  zenith: string; horizon: string; ground: string; glow: string;
  sunDir: [number, number, number]; sunCol: string; sunI: number;
  hemiSky: string; hemiGround: string; hemiI: number;
  fog: string; fogD: number;
  exposure: number; clouds: number; cloudCol: string;
  lamps: number; headlight: number; carLights: number; wet: number;
  grade: { sat: number; contrast: number; lift: [number, number, number]; gain: [number, number, number] };
  treeTint: string; groundCol: string; bloom: number;
}

export const LOOKS: Record<TimeId, Look> = {
  dusk: {
    zenith: '#7d8389', horizon: '#d9d6d1', ground: '#3a3a38', glow: '#e8ddd0',
    sunDir: [0.2, 0.08, -0.98], sunCol: '#ffe2c4', sunI: 0.5,
    hemiSky: '#c9ccd0', hemiGround: '#3b3934', hemiI: 1.35,
    fog: '#b9b8b5', fogD: 0.0011,
    exposure: 0.95, clouds: 0.95, cloudCol: '#c6c4c1',
    lamps: 0.0, headlight: 0.0, carLights: 1, wet: 0.15,
    grade: { sat: 0.72, contrast: 1.1, lift: [0.0, 0.004, 0.01], gain: [1.0, 0.99, 0.97] },
    treeTint: '#6c7262', groundCol: '#4f5444', bloom: 0.9,
  },
  overcast: {
    zenith: '#8a96a3', horizon: '#dfe3e6', ground: '#4b4d48', glow: '#f2f2ee',
    sunDir: [0.4, 0.5, -0.6], sunCol: '#fff6ea', sunI: 0.9,
    hemiSky: '#dfe5ea', hemiGround: '#4c4a42', hemiI: 1.9,
    fog: '#cbd1d6', fogD: 0.0008,
    exposure: 1.0, clouds: 0.8, cloudCol: '#d8dcdf',
    lamps: 0, headlight: 0, carLights: 0.35, wet: 0,
    grade: { sat: 0.8, contrast: 1.08, lift: [0, 0, 0.005], gain: [1, 1, 1] },
    treeTint: '#8a9474', groundCol: '#69734f', bloom: 0.6,
  },
  golden: {
    zenith: '#5d7fae', horizon: '#f3c48f', ground: '#4a3c30', glow: '#ffb46a',
    sunDir: [-0.35, 0.09, -0.93], sunCol: '#ffbf80', sunI: 3.2,
    hemiSky: '#a9b9d4', hemiGround: '#4a3a2c', hemiI: 1.0,
    fog: '#d9b08c', fogD: 0.0009,
    exposure: 0.95, clouds: 0.35, cloudCol: '#f0c8a0',
    lamps: 0, headlight: 0, carLights: 0.8, wet: 0,
    grade: { sat: 0.85, contrast: 1.12, lift: [0.01, 0.005, 0.0], gain: [1.04, 1.0, 0.92] },
    treeTint: '#7c7d5a', groundCol: '#6f6a48', bloom: 1.0,
  },
  night: {
    zenith: '#05070b', horizon: '#1b1f27', ground: '#050505', glow: '#2a2622',
    sunDir: [0.3, 0.5, -0.8], sunCol: '#8ea4c8', sunI: 0.06,
    hemiSky: '#3a4458', hemiGround: '#151310', hemiI: 0.6,
    fog: '#14171c', fogD: 0.0013,
    exposure: 1.55, clouds: 0.6, cloudCol: '#20242a',
    lamps: 1, headlight: 1, carLights: 1.4, wet: 0.45,
    grade: { sat: 0.7, contrast: 1.1, lift: [0.0, 0.003, 0.008], gain: [1.0, 0.98, 0.95] },
    treeTint: '#3a3e36', groundCol: '#2e3226', bloom: 1.25,
  },
};

export class Sky {
  mesh: THREE.Mesh;
  u: { [k: string]: THREE.IUniform };
  constructor() {
    this.u = {
      uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 0.1, -1) }, uSunCol: { value: new THREE.Color() }, uClouds: { value: 0.8 }, uCloudCol: { value: new THREE.Color() },
      uTime: { value: 0 }, uNight: { value: 0 }, uDisc: { value: 18 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uZen, uHor, uGnd, uGlow, uSun, uSunCol, uCloudCol; uniform float uClouds, uTime, uNight, uDisc;
        varying vec3 vDir;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=0., w=.5; for(int i=0;i<6;i++){ a+=w*n(p); p=p*2.03+vec2(1.7,9.2); w*=.5; } return a; }
        void main(){
          vec3 d = normalize(vDir);
          float y = d.y;
          vec3 col = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.55));
          col = mix(col, uGnd, smoothstep(0.0, -0.06, y));
          float sd = max(dot(d, normalize(uSun)), 0.0);
          col += uGlow * pow(sd, 6.0) * 0.35 * (1.0 - uClouds * 0.5);
          col += uSunCol * pow(sd, mix(900.0, 6000.0, uNight)) * uDisc * (1.0 - uClouds);
          // a cloud deck: projected onto a plane, thinning to the horizon
          if (y > 0.0) {
            vec2 cp = d.xz / (y + 0.06) * 1.6 + vec2(uTime * 0.004, 0.0);
            float c = fbm(cp);
            float cov = smoothstep(1.0 - uClouds - 0.15, 1.0 - uClouds + 0.45, c);
            vec3 cc = uCloudCol * (0.8 + 0.35 * fbm(cp * 2.0 + 4.0)) + uGlow * pow(sd, 4.0) * 0.25;
            col = mix(col, cc, cov * smoothstep(0.0, 0.18, y) * 0.92);
          }
          // stars at night
          if (uNight > 0.5 && y > 0.05) { vec2 g = floor(d.xz / (y + 0.2) * 220.0); col += vec3(smoothstep(0.996, 1.0, h(g))) * 0.5 * (1.0 - uClouds * 0.8); }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }
  apply(l: Look, night: boolean) {
    this.u.uZen.value.set(l.zenith); this.u.uHor.value.set(l.horizon); this.u.uGnd.value.set(l.ground); this.u.uGlow.value.set(l.glow);
    this.u.uSun.value.set(...l.sunDir).normalize(); this.u.uSunCol.value.set(l.sunCol); this.u.uClouds.value = l.clouds; this.u.uCloudCol.value.set(l.cloudCol);
    this.u.uNight.value = night ? 1 : 0;
    this.u.uDisc.value = night ? 1.6 : 18;
  }
}
