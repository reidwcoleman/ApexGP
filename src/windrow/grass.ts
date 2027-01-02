import * as THREE from 'three';
import { GLSL_LAWN, GLSL_LIGHT, U } from './light';
import { HALF, Land, rng } from './world';

/**
 * Every blade near you is a real one: bent, lit, shadowed, moved by the wind and cut off by the mower. Eight rings of tiles (1 to 6 m) hold blades in a
 * random order of importance; with distance the least important ones go and the others get wider, so there is no seam anywhere.
 */
const WANT = (d: number) => 2350 * Math.min(1, (4 / Math.max(d, .01)) ** 1.85);
const RINGS = ([[1, 4, 0, 4], [1, 3, 4, 5.6], [1, 3, 5.6, 7.8], [1.5, 2, 7.8, 10.5], [2, 2, 10.5, 14.5], [3, 2, 14.5, 21], [4, 2, 21, 30], [5, 2, 30, 46]] as const).map(([size, rows, near, far]) => ({ size, rows, near, far, density: Math.ceil(WANT(near)) }));
function tile(size: number, rows: number, count: number, seed: number) {
  const r = rng(seed), per = rows * 2, A = new Uint16Array(count * per * 4), B = new Uint8Array(count * per * 4), I: number[] = [], n = Math.ceil(Math.sqrt(count)), order = Array.from({ length: n * n }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let b = 0; b < count; b++) { const c = order[b], x = (c % n + r()) / n, z = (Math.floor(c / n) + r()) / n, rank = b / count, q1 = r(), q2 = r(); for (let k = 0; k < per; k++) { const i = b * per + k; A.set([x * 65535, z * 65535, rank * 65535, q1 * 65535], i * 4); B.set([Math.floor(k / 2) / (rows - 1) * 255, (k & 1) * 255, q2 * 255, r() * 0 + ((b * 97) & 255)], i * 4); } for (let k = 0; k < rows - 1; k++) { const o = b * per + k * 2; I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aP', new THREE.BufferAttribute(A, 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(B, 4, true)); g.setIndex(new THREE.BufferAttribute(count * per > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); void size; return g;
}
const VS = /* glsl */`
precision highp sampler2DShadow;
attribute vec4 aP,aB,aT; uniform float uSize,uNear,uFar,uDens,uMore; uniform float uTop;
${GLSL_LIGHT.replace(/gl_FragCoord\.xy/g, 'vec2(0.)')}
${GLSL_LAWN}
centroid varying vec3 vW,vN,vAmb,vCol; centroid varying vec4 vK,vAir; /* along the blade, sun here, tip colour, across */
void main(){
  float rank=aP.z,q1=aP.w,q2=aB.z,t=aB.x,side=aB.y*2.-1.; vec2 p=aP.xy; if(aT.z>.5)p=p.yx; if(aT.w>.5)p.x=1.-p.x; p=aT.xy+p*uSize;
  gl_Position=vec4(2.,2.,2.,1.); vW=vN=vAmb=vCol=vec3(0.); vK=vAir=vec4(0.);
  float d=distance(p,uEye.xz),want=2350.*min(1.,pow(4./max(d,.01),1.85))*uMore; if(rank*uDens>want||d<uNear-uSize*0.||d>uFar+2.)return;
  if(d<uNear||d>=uFar)return;
  vec2 uv=mapUv(p); vec4 z=texture(uZone,uv); float sd=(z.r*2.-1.)*2.; if(sd<.008+.05*q1-.03)return;
  float wild=z.b,stand=z.g*.6*(.70+.60*q2),H=texture(uCutH,uv).r*.6; vec4 L=texture(uCutD,uv); vec2 lean=L.xy*2.-1.; float clip=texture(uClip,uv).r; float cut=step(H+.002,.58);
  float seed=step(.915,fract(q1*7.13+.31))*wild*(1.-cut)*step(uSize,2.5); stand*=1.+seed*.55; float h=cut>.5?min(stand,H*(.90+.17*q2)):stand; float blunt=cut*step(H*.9,stand);
  // the machine itself: what stands under it bows down and forward
  vec2 m=p-uMower.xy; vec2 fw=uMower.zw; float mf=dot(m,fw),ms=dot(m,vec2(fw.y,-fw.x)); float under=step(abs(ms),.42)*step(-.35,mf)*step(mf,1.72); float front=smoothstep(.32,0.,abs(mf-1.78))*step(abs(ms),.5); h=mix(h,min(h,.13),max(under,front*.5)); if(under>0.||front>0.){ lean=mix(lean,fw,max(under,front*.7)); }
  float press=L.z*(1.-.35*q2); h*=1.-.45*press*step(.08,h);
  float a=q1*6.2832; vec2 own=vec2(cos(a),sin(a)); float tallness=clamp(h/.35,0.,1.);
  // wind: gusts cross the garden as waves, tall grass swings, a mown lawn only shivers
  vec2 w=uWind.xy; float gust=texture(uNoise,p*.011-w*uTime*.045).r; gust=smoothstep(.34,.72,gust); float fl=sin(uTime*(3.1+q2*2.)+a+dot(p,w)*2.)*.5+.5; float blow=uWind.z*(gust*.85+.15)*(.55+.45*fl)*(.10+.95*tallness);
  // the blades' own wind, round the deck
  float dk=uBlades*exp(-dot(m-fw*.45,m-fw*.45)*1.1); blow+=dk*.5*(.5+.5*sin(uTime*41.+a*3.)); 
  vec2 bend=own*(.26+.42*q2)*(1.-.6*cut)+lean*(cut*.62+press*1.3)+w*blow; float bl=length(bend); bend*=min(1.,1.25/max(bl,1e-3)); bl=min(bl,1.25);
  float s=t*(1.-.0*blunt); float lie=.25*bl; vec3 dir=normalize(vec3(bend.x*(.25+.95*s),1.,bend.y*(.25+.95*s))); vec3 c=vec3(0.,h*s*(1.-.30*bl*s),0.); c.xz=bend*h*s*(.30+.62*s); 
  // width: a real blade close by; never thinner than a dot on the screen; wider as its neighbours drop out
  float keep=clamp(want/2350.,0.,1.); float wd=mix(.0018,.0028,q2)*(1.+.55*wild)*(1.+.3*cut); wd*=pow(1./max(keep/uMore,.004),.62); wd=max(wd,uPix*d*.55); wd*=smoothstep(want/uDens,want/uDens-.12,rank);
  float prof=mix(1.-.93*pow(s,2.2),1.-.30*s,blunt); if(seed>.5)prof=s>.62?.95*(1.15-s)+.25:.34; wd*=prof;
  // turned a little towards the eye, so that no blade is ever a hairline
  vec3 base=vec3(p.x,landAt(p)-.006,p.y); vec3 toEye=uEye-base-c; vec2 acr=vec2(-sin(a),cos(a)); vec2 eyeA=normalize(vec2(-toEye.z,toEye.x)+1e-4); acr=normalize(mix(acr*sign(dot(acr,eyeA)+1e-4),eyeA,clamp(.35+d*.05,0.,.85))); vec3 W=base+c+vec3(acr.x,0.,acr.y)*wd*side;
  vec3 n=normalize(cross(vec3(acr.x,0.,acr.y),dir)); n=normalize(n+vec3(acr.x,0.,acr.y)*side*.55); if(n.y<0.)n=-n; 
  // shadows: trees and house; the machine; and the standing grass along the cut edge
  float sun=shadowA(base+vec3(0.,h*s,0.),2.2,uSize<2.5?3:2,q1)*cloudAt(p); if(d<11.)sun*=shadowB(base+vec3(0.,h*s+.01,0.),1.5);
  if(uSize<2.5&&cut>.5){ float top=h*s+.005,occ=0.; vec2 st=uSun.xz/max(uSun.y,.12); for(int i=1;i<5;i++){ float q=float(i)*.055; vec2 pp=p+normalize(uSun.xz+1e-4)*q*1.0; vec2 u2=mapUv(pp); float zz=texture(uZone,u2).g*.6*.9,hh=min(zz,texture(uCutH,u2).r*.6*.95); float ray=top+q/max(length(st),.05); occ+=clamp((hh-ray)*14.,0.,1.)*.45; } float self=.0; sun*=1.-clamp(occ,0.,.88); }
  float canopy=max(h,.03); float deep=mix(.16,1.,smoothstep(0.,1.,pow(s,mix(.85,1.5,tallness)))); deep=mix(deep,1.,smoothstep(8.,40.,d)*.45);
  float um=smoothstep(.62,.42,abs(ms))*smoothstep(-.5,-.2,mf)*smoothstep(1.75,1.5,mf); deep*=1.-.75*um;
  vec3 col=turf(p,wild,cut,clip); float v1=fract(q1*13.7+q2*3.1),v2=fract(q1*5.3+q2*11.7); col*=mix(vec3(.72,.78,.62),vec3(1.30,1.20,1.25),v1); col=mix(col,vec3(.21,.175,.075),step(.965-.03*wild,v2)*.7); if(seed>.5)col=mix(col,vec3(.19,.165,.085),smoothstep(.5,.75,s));
  // cut ends are pale; clippings lie on top, already drying
  col=mix(col,vec3(.17,.20,.085),blunt*smoothstep(.72,1.,s)*.55); float lies=step(1.-clip*.30,fract(q2*9.1+q1*2.3))*cut; if(lies>.5){ W=base+vec3(own.x,0.,own.y)*(t-.5)*.075+vec3(acr.x,0.,acr.y)*side*wd*.8; W.y+=h*.92+.012*q2; n=normalize(vec3(own.y*.3,1.,own.x*.3)); col=mix(vec3(.150,.185,.060),vec3(.215,.205,.095),q1); deep=1.; }
  col*=stripe(toEye,lean*(cut*.9+press*.5)*step(.1,length(lean)));
  vAmb=skyLight(normalize(mix(n,vec3(0.,1.,0.),.55)))*deep*mix(1.,.72,cut*0.); vN=n; vW=W; vCol=col; vK=vec4(s,sun*mix(1.,deep,.72),wild,side); vec3 a0=air(vec3(0.),W); vAir=vec4(a0,clamp(air(vec3(1.),W).g-a0.g,0.,1.)); gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);
}`;
const FS = /* glsl */`
precision highp sampler2DShadow;
${GLSL_LIGHT}
centroid varying vec3 vW,vN,vAmb,vCol; centroid varying vec4 vK,vAir;
void main(){
  vec3 V=normalize(uEye-vW),n=normalize(vN+vec3(0.,1e-4,0.)); float nl=dot(n,uSun),back=clamp(dot(-V,uSun)*.5+.5,0.,1.); back*=back*back; vec3 c=vCol*(1.-.10*abs(vK.w));
  // light falls on a blade, and light comes through it: yellower, and strongest looking into the sun
  float dif=clamp((abs(nl)+.35)/1.35,0.,1.)*.62+.10; vec3 thr=c*vec3(1.75,1.55,.42)*(.20+1.45*back)*(.25+.75*vK.x);
  vec3 h=normalize(V+uSun); float sh=abs(dot(n,h)),s4=sh*sh*sh*sh; float sp=s4*s4*.018; s4*=s4*s4*s4; sp+=s4*s4*.05; float fr=1.-clamp(dot(n,V),0.,1.); fr*=fr*fr*fr;
  vec3 o=c*vAmb*.92+uSunCol*vK.y*(c*dif+thr*.55+vec3(sp))+vAmb*fr*.035; gl_FragColor=vec4(tidy(o*vAir.a+vAir.rgb),1.);
}`;
export class Grass {
  group = new THREE.Group(); private rings: { mesh: THREE.Mesh; inst: THREE.InstancedBufferAttribute; r: typeof RINGS[0]; g: THREE.InstancedBufferGeometry }[] = []; more = { value: 1 }; private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private bx = new THREE.Box3(); tiles = 0;
  constructor(private land: Land) {
    for (const [i, r] of RINGS.entries()) { const g = tile(r.size, r.rows, Math.round(r.density * r.size * r.size), 9 + i), inst = new THREE.InstancedBufferAttribute(new Float32Array(900 * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', inst); g.instanceCount = 0;
      const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uSize: { value: r.size }, uNear: { value: r.near }, uFar: { value: r.far }, uDens: { value: r.density }, uMore: this.more }, side: THREE.DoubleSide }); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 1; this.group.add(mesh); this.rings.push({ mesh, inst, r, g }); }
  }
  /** which tiles can be seen; near ones first, so that they hide the rest early */
  update(cam: THREE.PerspectiveCamera) {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const ex = cam.position.x, ez = cam.position.z; this.tiles = 0;
    for (const { inst, r, g } of this.rings) { const S = r.size, L: number[][] = [], n = Math.ceil(r.far / S) + 1, ci = Math.floor(ex / S), cj = Math.floor(ez / S);
      for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { const x = i * S, z = j * S; if (x < -HALF || z < -HALF || x + S > HALF || z + S > HALF) continue; const nx = Math.max(x - ex, 0, ex - x - S), nz = Math.max(z - ez, 0, ez - z - S), d = Math.hypot(nx, nz), fx = Math.max(Math.abs(x - ex), Math.abs(x + S - ex)), fz = Math.max(Math.abs(z - ez), Math.abs(z + S - ez)); if (d > r.far || Math.hypot(fx, fz) < r.near) continue; if (this.land.grass(x + S / 2, z + S / 2) < -S * .75) continue; const y = this.land.h(x + S / 2, z + S / 2); this.bx.min.set(x - .3, y - S * .12 - .1, z - .3); this.bx.max.set(x + S + .3, y + S * .12 + .65, z + S + .3); if (!this.fr.intersectsBox(this.bx)) continue; const k = (i * 73856093 ^ j * 19349663) >>> 3; L.push([d, x, z, k & 1, (k >> 1) & 1]); }
      L.sort((a, b) => a[0] - b[0]); const c = Math.min(L.length, 900); for (let i = 0; i < c; i++) { const q = L[i]; inst.setXYZW(i, q[1], q[2], q[3], q[4]); } inst.needsUpdate = true; g.instanceCount = c; this.tiles += c; }
  }
}
