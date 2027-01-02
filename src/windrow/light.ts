import * as THREE from 'three';
import { HALF } from './world';
import { LEAN } from './root';
import { GLSL_LEAN } from './lean/glsl';

/** One set of numbers shared by everything that is drawn: the time, the sun, the sky's light, the shadows, the mown state of the lawn. */
const v4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w), tex = null as THREE.Texture | null;
export const U = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3() }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uBounce: { value: new THREE.Vector3() }, uYaw: { value: 0 },
  uSky: { value: tex }, uFogA: { value: new THREE.Vector3() }, uFogB: { value: new THREE.Vector3() }, uFog: { value: v4() /* density, falloff, mist over the lake, its height */ },
  uShA: { value: tex }, uShAM: { value: new THREE.Matrix4() }, uShB: { value: tex }, uShBM: { value: new THREE.Matrix4() }, uShR: { value: new THREE.Vector2(1, 1) },
  uZone: { value: tex }, uKinds: { value: tex }, uLand: { value: tex }, uCutH: { value: tex }, uCutD: { value: tex }, uClip: { value: tex }, uNoise: { value: tex },
  uWind: { value: new THREE.Vector3(.8, .6, .5) /* direction, strength */ }, uMower: { value: v4(0, 0, 0, 1) /* x z sin cos */ }, uBlades: { value: 0 }, uCloud: { value: .6 }, uMowY: { value: 0 }, uClear: { value: .3 }, uPix: { value: .001 /* width of a pixel at one metre */ }, uEye: { value: new THREE.Vector3() }, uExp: { value: 1 /* light renderer only */ },
};
export type Uniforms = Record<string, { value: unknown }>;

/** the sun's share of light at a place: trees and house (one big map, drawn when the light changes), mower (a small map, every frame), clouds */
export const GLSL_LIGHT = LEAN ? GLSL_LEAN : /* glsl */`
uniform float uTime,uYaw,uCloud,uPix,uBlades,uMowY; uniform vec3 uSun,uSunCol,uBounce,uFogA,uFogB,uWind,uEye; uniform vec3 uSH[9]; uniform vec4 uFog,uMower; uniform vec2 uShR;
uniform highp sampler2DShadow uShA,uShB; uniform mat4 uShAM,uShBM; uniform sampler2D uNoise,uSky;
float cloudAt(vec2 p){ vec2 q=p*.0035+uTime*uWind.xy*.0016; float n=texture(uNoise,q).r*.65+texture(uNoise,q*2.7+.3).g*.35; return mix(1.,smoothstep(.36,.58,n)*.72+.28,uCloud); }
float shadowTap(highp sampler2DShadow m,vec3 s){ return texture(m,s); }
float shadowB(vec3 w,float r){ vec4 s=uShBM*vec4(w,1.); vec3 c=s.xyz*.5+.5; if(any(lessThan(c.xy,vec2(.01)))||any(greaterThan(c.xy,vec2(.99)))||c.z>1.)return 1.; c.z-=.0012; float e=uShR.y*r,a=0.; a+=texture(uShB,c+vec3(e,e*.4,0)); a+=texture(uShB,c+vec3(-e*.4,e,0)); a+=texture(uShB,c+vec3(-e,-e*.4,0)); a+=texture(uShB,c+vec3(e*.4,-e,0)); return a*.25; }
/* soft edges: a turning disc of taps, and a little sway so that leaf shadows are alive */
float shadowA(vec3 w,float r,int n,float j){ float g=sin(uTime*1.1+w.x*.35)*.5+sin(uTime*1.73+w.z*.4)*.5; w.xz+=uWind.xy*g*.035*uWind.z; vec4 s=uShAM*vec4(w,1.); vec3 c=s.xyz*.5+.5; if(any(lessThan(c.xy,vec2(.002)))||any(greaterThan(c.xy,vec2(.998)))||c.z>1.)return 1.; c.z-=.0005; float a=0.; for(int i=0;i<n;i++){ float f=(float(i)+.5)/float(n),t=float(i)*2.39996+j*6.2832; a+=texture(uShA,c+vec3(vec2(cos(t),sin(t))*sqrt(f)*r*uShR.x,0.)); } return a/float(n); }
float sunAt(vec3 w){ return shadowA(w,2.4,6,fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584)))))*shadowB(w,1.3)*cloudAt(w.xz); }
vec3 skyLight(vec3 n){ float c=cos(uYaw),s=sin(uYaw); vec3 q=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); vec3 e=uSH[0]*.282095+(2./3.)*.488603*(uSH[1]*q.y+uSH[2]*q.z+uSH[3]*q.x)+.25*(uSH[4]*1.092548*q.x*q.y+uSH[5]*1.092548*q.y*q.z+uSH[6]*.315392*(3.*q.z*q.z-1.)+uSH[7]*1.092548*q.x*q.z+uSH[8]*.546274*(q.x*q.x-q.y*q.y)); return max(e,0.)+uBounce*(.5-.5*n.y); }
vec3 skyPic(vec3 d){ float u=atan(d.x,d.z)*.15915494+uYaw*.15915494,v=acos(clamp(d.y,-1.,1.))*.31830989; vec3 e=textureGrad(uSky,vec2(u,1.-v/.56),vec2(0.),vec2(0.)).rgb; return e*e*e*12.; }
vec3 tidy(vec3 c){ return vec3(c.r>0.?min(c.r,60.):0.,c.g>0.?min(c.g,60.):0.,c.b>0.?min(c.b,60.):0.); }
/* air: thin everywhere, thicker low over the water in the morning; it glows towards the sun */
vec3 air(vec3 c,vec3 w){ vec3 d=w-uEye; float L=length(d); vec3 v=d/L; float k=uFog.y,a=(1.-exp(-k*max(d.y,-400.)))/(abs(d.y)<.01?k:d.y)*exp(-k*max(uEye.y,0.)); a=abs(d.y)<.01?exp(-k*max(uEye.y,0.)):a/k; float t=uFog.x*L*clamp(a,0.,1.); float m=uFog.z*L*exp(-max(min(w.y,uEye.y),0.)/uFog.w)*smoothstep(20.,160.,L+w.z*.6); float f=1.-exp(-(t+m)); float s=pow(max(dot(v,uSun),0.),6.); return mix(c,mix(uFogA,uFogB,s*.85+.12),f); }
`;
/** what the lawn is like at a place; shared by the blades and by the ground under them, so that one runs into the other */
export const GLSL_LAWN = /* glsl */`
uniform sampler2D uZone,uKinds,uCutH,uCutD,uClip; uniform highp sampler2D uLand;
const float HALF=${HALF.toFixed(1)};
vec2 mapUv(vec2 p){ return p/(2.*HALF)+.5; }
float landAt(vec2 p){ vec2 q=(p+HALF)/(2.*HALF); return texture(uLand,(q*704.+.5)/705.).r; }
/* colour of the turf: big soft differences, clover-dark and dry patches, and what mowing does to it */
vec3 turf(vec2 p,float wild,float cut,float clip){ vec3 a=texture(uNoise,p*.013).rgb,b=texture(uNoise,p*.11+.37).rgb; float m=a.r*.6+b.g*.4; vec3 c=mix(vec3(.050,.104,.0165),vec3(.078,.128,.0225),smoothstep(.3,.7,m)); c=mix(c,vec3(.122,.128,.040),smoothstep(.56,.80,a.g*.55+b.r*.45)*(.35+.3*wild)); c=mix(c,vec3(.040,.100,.022),smoothstep(.60,.74,b.b)*.5*(1.-wild)); c=mix(c,c*vec3(1.22,1.07,1.05),wild*.55); c=mix(c,c*vec3(1.10,1.16,1.05)+vec3(.006,.007,.002),cut); c=mix(c,vec3(.118,.150,.045),clamp(clip,0.,1.)*.42); return c; }
/* the stripes: laid-over grass is light where it leans away from you and dark where it leans towards you */
float stripe(vec3 toEye,vec2 lean){ float l=length(toEye.xz); return 1.-clamp(dot(toEye.xz/max(l,1e-3),lean),-1.,1.)*(.36*smoothstep(0.,.7,l)); }
`;

/** three's own materials, lit by the same sun, shadows and air */
export function lit<T extends THREE.Material>(m: T, o: { sway?: boolean; clipY?: boolean; key?: string; vert?: string; frag?: string; head?: string; /** changes diffuseColor; vL is the place on the thing itself */ col?: string; /** more declarations for the fragment side */ head2?: string; uniforms?: Uniforms } = {}): T {
  const before = m.onBeforeCompile; m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r); Object.assign(s.uniforms, U, o.uniforms ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vL;uniform float uTime;uniform vec3 uWind;' + (o.head ?? '')).replace('#include <project_vertex>', `${o.vert ?? ''}\n#include <project_vertex>\nvec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nvW=(modelMatrix*wp_).xyz; vL=position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vL;' + (o.head2 ?? '') + GLSL_LIGHT).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.col ?? '')).replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunAt(vW);')).replace('#include <opaque_fragment>', `${o.frag ?? ''}\n#include <opaque_fragment>\ngl_FragColor.rgb=air(gl_FragColor.rgb,vW);`);
  }; m.customProgramCacheKey = () => 'lit' + (o.key ?? '') + (o.vert ?? '').length + (o.frag ?? '').length + (o.col ?? ''); return m;
}

/** the two shadow maps */
export class Shadows {
  a = this.target(4096); b = this.target(1024); camA = new THREE.OrthographicCamera(-90, 90, 90, -90, 1, 420); camB = new THREE.OrthographicCamera(-3, 3, 3, -3, 1, 40); dirty = true;
  constructor() { U.uShA.value = this.a.depthTexture; U.uShB.value = this.b.depthTexture; }
  private target(n: number) { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, colorSpace: THREE.NoColorSpace, format: THREE.RedFormat, type: THREE.UnsignedByteType }); const d = t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return t; }
  private aim(c: THREE.OrthographicCamera, x: number, y: number, z: number, far: number, n: number, m: THREE.Matrix4) { const s = U.uSun.value, size = c.right * 2 / n; c.up.set(0, 0, 1); if (Math.abs(s.z) > .95) c.up.set(1, 0, 0); c.position.set(x, y, z).addScaledVector(s, far); c.lookAt(x, y, z); c.updateMatrixWorld(); /* whole texels only, or the edges crawl */ const p = new THREE.Vector3(x, y, z).applyMatrix4(c.matrixWorldInverse.copy(c.matrixWorld).invert()); const dx = Math.round(p.x / size) * size - p.x, dy = Math.round(p.y / size) * size - p.y; void dx; void dy; c.updateProjectionMatrix(); m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); }
  /** everything that stands still */
  still(r: THREE.WebGLRenderer, scene: THREE.Scene) { this.aim(this.camA, 0, 2, 0, 200, 4096, U.uShAM.value); U.uShR.value.x = 1 / 4096; this.draw(r, scene, this.camA, this.a); this.dirty = false; }
  moving(r: THREE.WebGLRenderer, scene: THREE.Scene, x: number, y: number, z: number) { this.aim(this.camB, x, y, z, 18, 1024, U.uShBM.value); U.uShR.value.y = 1 / 1024; this.draw(r, scene, this.camB, this.b); }
  private draw(r: THREE.WebGLRenderer, scene: THREE.Scene, c: THREE.Camera, t: THREE.WebGLRenderTarget) { const old = r.getRenderTarget(); r.setRenderTarget(t); r.clear(true, true, false); r.render(scene, c); r.setRenderTarget(old); }
}
