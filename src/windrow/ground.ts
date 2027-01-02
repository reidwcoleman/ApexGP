import * as THREE from 'three';
import { ROOT } from './root';
import { GLSL_LAWN, GLSL_LIGHT, U, Uniforms } from './light';
import { HALF, gridLines, shore } from './world';

const T = new THREE.TextureLoader(), BASE = ROOT;
export const waits: Promise<unknown>[] = [];
export function load(path: string, o: { srgb?: boolean; repeat?: boolean; aniso?: number } = {}) { let done!: () => void; waits.push(new Promise<void>((r) => (done = r))); const t = T.load(BASE + path, done, undefined, () => { console.error('missing', path); done(); }); t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.aniso ?? 8; return t; }
const scans: Record<string, THREE.Texture> = {}; export const scan = (n: string, k: 'c' | 'n') => (scans[n + k] ??= load(`tex/${n}_${k}.webp`, { srgb: k === 'c' }));

/** several scans in one layered picture: a shader may only hold sixteen */
function layers(names: string[], k: 'c' | 'n') { const N = 1024, d = new Uint8Array(N * N * 4 * names.length), t = new THREE.DataArrayTexture(d, N, N, names.length); t.colorSpace = k === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; waits.push(Promise.all(names.map(async (n, i) => { const b = await createImageBitmap(await (await fetch(`${BASE}tex/${n}_${k}.webp`)).blob(), { resizeWidth: N, resizeHeight: N, colorSpaceConversion: 'none' }), c = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true })!; c.translate(0, N); c.scale(1, -1); c.drawImage(b, 0, 0); d.set(c.getImageData(0, 0, N, N).data, i * N * N * 4); })).then(() => { t.needsUpdate = true; })); return t; }
/** one surface from the garden to the skyline: half a metre between points in the garden, tens of metres on the fells */
export function land(G: Float32Array) {
  const side = gridLines();
  const n = side.length, P = new Float32Array(n * n * 3), I = new Uint32Array((n - 1) * (n - 1) * 6), C = 10, step = Math.ceil((n - 1) / C); for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) { const X = side[k], Z = side[j]; P[i * 3] = X; P[i * 3 + 1] = G[i]; P[i * 3 + 2] = Z; }
  const parts: [number, number][] = []; let q = 0; /* in a hundred squares, so that only those in view are drawn */ for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) { const from = q; for (let j = cj * step; j < Math.min(n - 1, (cj + 1) * step); j++) for (let k = ci * step; k < Math.min(n - 1, (ci + 1) * step); k++) { const a = j * n + k; I[q++] = a; I[q++] = a + n; I[q++] = a + 1; I[q++] = a + 1; I[q++] = a + n; I[q++] = a + n + 1; } if (q > from) parts.push([from, q - from]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeVertexNormals(); const K = ['gravel', 'flag', 'soil', 'shore', 'thatch', 'fell'], u: Uniforms = { ...U, uC: { value: layers(K, 'c') }, uN: { value: layers(K.slice(0, 4), 'n') } };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vW,vN; void main(){ vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: /* glsl */`
precision highp sampler2DShadow; precision highp sampler2DArray;
${GLSL_LIGHT}
${GLSL_LAWN}
uniform sampler2DArray uC,uN; varying vec3 vW,vN;
/* the scan twice, turned and at another size, so that no tile shows */
vec4 pick(sampler2DArray t,float i,vec2 p){ vec2 q=mat2(.8,.6,-.6,.8)*p*.37+.21; float k=smoothstep(.35,.65,texture(uNoise,p*.05).r); return mix(texture(t,vec3(p,i)),texture(t,vec3(q,i)),k*.8); }
void main(){
  vec3 D=uEye-vW; float d=length(D); vec3 V=D/d,N=normalize(vN); vec2 p=vW.xz,uv=mapUv(p); float in_=smoothstep(0.,2.,HALF-max(abs(p.x),abs(p.y)));
  vec4 z=texture(uZone,uv),k=texture(uKinds,uv); float H=texture(uCutH,uv).r*.6; vec4 L=texture(uCutD,uv); vec2 lean=L.xy*2.-1.; float clip=texture(uClip,uv).r,cut=step(H+.002,.58)*in_,sd=(z.r*2.-1.)*2.; float wild=mix(.8,z.b,in_);
  float sun=shadowA(vW,2.6,d<22.?6:4,fract(52.98*fract(dot(floor(gl_FragCoord.xy),vec2(.0671,.00584)))))*cloudAt(p); sun*=mix(1.,shadowB(vW+vec3(0,.01,0),1.6),step(d,40.));
  vec3 c,n=N; float rough=.9,ao=1.,thru=0.;
  // ---- turf, as it looks from too far to see blades; close by it is only the dark between them
  float det=1.-smoothstep(6.,26.,d); vec3 th=texture(uC,vec3(p*.62,4.)).rgb; float lum=dot(th,vec3(.3,.6,.1)); vec3 tf=turf(p,wild,cut,clip*in_);
  float grain=texture(uNoise,p*1.9).r*.5+texture(uNoise,p*.53).g*.5; float fine=texture(uNoise,p*7.3).b;
  float fuzz=(grain-.5)*mix(.55,.95,wild*(1.-cut))+(fine-.5)*.5*(1.-smoothstep(10.,60.,d)); tf*=1.+fuzz; tf*=stripe(D,lean*cut*.95);
  float nearK=smoothstep(3.,34.,d); float st=clamp(z.g*.6/.35,0.,1.)*(1.-cut); ao=mix(mix(.30,.13,st),mix(.92,.80,st),nearK);
  tf=mix(tf*mix(.9,1.25,lum*2.2),tf,nearK); tf=mix(tf,th*vec3(.55,.5,.36),(1.-nearK)*.35); thru=nearK;
  // the cut edge throws its shadow on the ground too
  if(d<30.){ float occ=0.; for(int i=1;i<5;i++){ float q=float(i)*.07; vec2 u2=mapUv(p+normalize(uSun.xz+1e-4)*q); float hh=min(texture(uZone,u2).g*.55,texture(uCutH,u2).r*.57); occ+=clamp((hh-.03-q*uSun.y/max(length(uSun.xz),.05))*14.,0.,1.)*.4; } sun*=1.-min(occ,.85)*(1.-nearK)*in_; }
  vec3 cG=tf,nG=normalize(N+vec3(fuzz*.25,0.,(fine-.5)*.3)*(1.-smoothstep(20.,120.,d)));
  // ---- fields and fells beyond the walls
  float slope=1.-N.y,out_=1.-in_; if(out_>0.||vW.y>20.){ vec3 f1=texture(uC,vec3(p*.021,5.)).rgb,f2=texture(uC,vec3(p*.0037+.3,5.)).rgb; vec3 nz=texture(uNoise,p*.0016).rgb,ny=texture(uNoise,p*.0073).rgb; float al=vW.y; float hi=smoothstep(30.,170.,al+(nz.r-.5)*150.);
    vec3 past=mix(vec3(.066,.118,.022),vec3(.104,.135,.034),ny.r)*(.75+.5*ny.g); vec3 heath=mix(vec3(.108,.092,.030),vec3(.070,.088,.028),smoothstep(.35,.65,nz.g+(ny.b-.5)*.5)); heath=mix(heath,vec3(.060,.040,.030),smoothstep(.58,.72,ny.g*.6+nz.b*.4)*.6); vec3 rock=mix(vec3(.105,.102,.098),vec3(.17,.165,.155),ny.b); float rk=smoothstep(.20,.42,slope+(ny.r-.5)*.30+(f1.r-.3)*.3)*smoothstep(20.,120.,al); vec3 far=mix(mix(past,heath,hi),rock,rk)*(.55+1.5*dot(mix(f1,f2,.45),vec3(.4,.5,.1))*1.5);
    float wl=abs(fract((p.x*.8+p.y*.3+30.*(nz.r-.5))/210.)-.5)*210.; float w2=abs(fract((p.y*.9-p.x*.25+40.*(nz.g-.5))/170.)-.5)*170.; float wall=(1.-smoothstep(.8,1.6+d*.0012,min(wl,w2)))*(1.-hi)*smoothstep(150.,260.,length(p)); far=mix(far,vec3(.13,.125,.115),wall*.75); cG=mix(cG,far,out_); nG=normalize(mix(nG,normalize(N+vec3(f1.r-.3,0.,f2.g-.3)*.7*hi),out_)); ao=mix(ao,1.,out_); thru*=mix(1.,.5,out_); }
  c=cG; n=nG;
  // ---- gravel, flags, earth, the shingle of the shore
  float e=(texture(uC,vec3(p*.9,0.)).g-.45)*.5; vec3 ns; float w;
  w=smoothstep(.35,.65,k.b+e*.5); if(w>0.){ vec3 q=pick(uC,2.,p*.55).rgb; q=mix(vec3(dot(q,vec3(.33))),q,.62)*.36; ns=pick(uN,2.,p*.55).rgb; c=mix(c,q,w); n=normalize(mix(n,normalize(N+vec3(ns.x-.5,0.,.5-ns.y)*1.5),w)); ao=mix(ao,1.,w); thru*=1.-w; rough=mix(rough,ns.z,w); }
  w=smoothstep(.35,.65,k.r+e); if(w>0.){ vec3 q=pick(uC,0.,p*.62).rgb*vec3(.98,.99,1.02); float rut=texture(uNoise,p*.09).g; ns=pick(uN,0.,p*.62).rgb; c=mix(c,q*(.72+.5*rut),w); n=normalize(mix(n,normalize(N+vec3(ns.x-.5,0.,.5-ns.y)*1.7),w)); ao=mix(ao,1.,w); thru*=1.-w; rough=mix(rough,.9,w); }
  w=smoothstep(.4,.6,k.g); if(w>0.){ vec2 q2=p*.42; vec3 q=texture(uC,vec3(q2,1.)).rgb*1.35; ns=texture(uN,vec3(q2,1.)).rgb; float moss=smoothstep(.52,.2,dot(q,vec3(.33)))*smoothstep(.4,.6,texture(uNoise,p*.21).b); q=mix(q,vec3(.06,.09,.02),moss*.6); c=mix(c,q,w); n=normalize(mix(n,normalize(N+vec3(ns.x-.5,0.,.5-ns.y)*1.5),w)); ao=mix(ao,1.,w); thru*=1.-w; rough=mix(rough,ns.z,w); }
  float sh=max(k.a*in_,(1.-smoothstep(.3,.75,vW.y))*out_); w=smoothstep(.35,.65,sh+e*.6); if(w>0.){ vec3 q=pick(uC,3.,p*.5).rgb*.52; float wet=1.-smoothstep(.02,.14,vW.y); q*=mix(1.,.42,wet); ns=pick(uN,3.,p*.5).rgb; c=mix(c,q,w); n=normalize(mix(n,normalize(N+vec3(ns.x-.5,0.,.5-ns.y)*1.6),w)); ao=mix(ao,1.,w); thru*=1.-w; rough=mix(rough,mix(.85,.3,wet),w); }
  // the dark under the machine, and under walls
  vec2 mm=p-uMower.xy; float mf=dot(mm,uMower.zw),ms=dot(mm,vec2(uMower.w,-uMower.z)); ao*=1.-.72*smoothstep(.75,.35,abs(ms))*smoothstep(-.65,-.2,mf)*smoothstep(1.8,1.4,mf); ao*=mix(1.,.55+.45*smoothstep(0.,.35,z.a*1.5),in_);
  float nl=dot(n,uSun),back=pow(clamp(dot(-V,uSun)*.5+.5,0.,1.),3.); vec3 amb=skyLight(n); float dif=mix(max(nl,0.),clamp((nl+.35)/1.35,0.,1.)*.62+.10,thru);
  vec3 o=c*amb*ao+uSunCol*sun*(c*dif*mix(mix(1.,ao,.6),1.,nearK)+c*vec3(1.75,1.55,.42)*(.20+1.45*back)*.34*thru); vec3 h=normalize(V+uSun); float a2=rough*rough; a2*=a2; float nh=max(dot(n,h),0.),q=nh*nh*(a2-1.)+1.; o+=uSunCol*sun*max(nl,0.)*.04*min(a2/(q*q)*.25,6.)*(1.-thru);
  gl_FragColor=vec4(tidy(air(o,vW)),1.);
}` }); const all = new THREE.Group(); for (const [from, count] of parts) { const c = new THREE.BufferGeometry(); c.setAttribute('position', g.attributes.position); c.setAttribute('normal', g.attributes.normal); c.setIndex(new THREE.BufferAttribute(I.slice(from, from + count), 1)); const box = new THREE.Box3(), v = new THREE.Vector3(); for (let i = from; i < from + count; i++) box.expandByPoint(v.fromArray(P, I[i] * 3)); c.boundingBox = box; c.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const o = new THREE.Mesh(c, m); o.renderOrder = 3; all.add(o); } return all;
}

export function sky() {
  const m = new THREE.ShaderMaterial({ uniforms: { ...U }, depthWrite: false, depthTest: true, side: THREE.BackSide, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 q=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=q.xyww; }', fragmentShader: `precision highp sampler2DShadow;\n${GLSL_LIGHT}\nvarying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyPic(vec3(d.x,max(d.y,.0),d.z)); float s=dot(d,uSun); c+=uSunCol*(smoothstep(.99994,.99997,s)*60.+pow(max(s,0.),1400.)*1.6+pow(max(s,0.),90.)*.10); float h=exp(-max(d.y,0.)*16.); float g=pow(max(s,0.),6.); c=mix(c,mix(uFogA,uFogB,g*.85+.12),h*clamp(uFog.x*900.+uFog.z*90.,0.,.86)); gl_FragColor=vec4(c,1.); }` }); const q = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); q.frustumCulled = false; q.renderOrder = 9; return q;
}

/** the lake: a real mirror picture of the far shore and the trees, broken up by ripples, clear in the shallows */
export class Lake {
  mesh: THREE.Mesh; rt = new THREE.WebGLRenderTarget(800, 450, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, samples: 0 }); private cam = new THREE.PerspectiveCamera(); private m = new THREE.Matrix4(); private u: Uniforms; frame = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), s: number[] = []; for (let i = -40; i <= 40; i++) s.push(Math.sign(i) * (Math.abs(i) / 40) ** 2.2 * 1400); const P: number[] = [], I: number[] = []; for (const z of s) for (const x of s) P.push(x - 20, 0, z + 120); const n = s.length; for (let j = 0; j < n - 1; j++) for (let k = 0; k < n - 1; k++) { const a = j * n + k; let any = false; for (const q of [a, a + 1, a + n, a + n + 1]) if (shore(P[q * 3], P[q * 3 + 2]) < 30) any = true; if (any) I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    this.u = { ...U, uMir: { value: this.rt.texture }, uMirM: { value: this.m }, c_shore: { value: scan('shore', 'c') } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: /* glsl */`
precision highp sampler2DShadow;
${GLSL_LIGHT}
uniform sampler2D uMir,c_shore; uniform highp sampler2D uLand; uniform mat4 uMirM; varying vec3 vW;
vec2 rip(vec2 p,float s,float v){ vec2 a=texture(uNoise,p*s+uTime*v*uWind.xy).xy,b=texture(uNoise,mat2(.6,.8,-.8,.6)*p*s*1.3-uTime*v*.8*uWind.xy+.4).yz; return a+b-1.; }
void main(){ vec3 D=uEye-vW; float d=length(D); vec3 V=D/d; vec2 p=vW.xz; float calm=smoothstep(.3,.62,texture(uNoise,p*.0042+uTime*.0011).r)*.75+.25; calm*=.35+uWind.z; vec2 r=rip(p,.9,.05)*.030*exp(-d*.03)+rip(p,.23,.035)*.040*exp(-d*.006)+rip(p,.045,.012)*.035; r*=calm; vec3 n=normalize(vec3(r.x,1.,r.y));
  float gz=clamp(V.y*6.,.25,1.); vec4 q=uMirM*vec4(vW,1.); vec2 uv=q.xy/q.w*.5+.5; vec2 off=n.xz*vec2(.55,1.5)*gz; vec3 R=vec3(0.); R+=texture(uMir,clamp(uv+off,.001,.999)).rgb*.5; R+=texture(uMir,clamp(uv+off*1.7+vec2(0.,.004),.001,.999)).rgb*.25; R+=texture(uMir,clamp(uv+off*.4-vec2(0.,.004),.001,.999)).rgb*.25;
  float f=.02+.98*pow(1.-clamp(dot(n,V),0.,1.),5.); vec2 l=(p+${HALF.toFixed(1)})/${(2 * HALF).toFixed(1)}; float dep=all(lessThan(abs(l-.5),vec2(.499)))?max(0.,-texture(uLand,l).r):5.; float path=dep/max(V.y,.12); vec3 tr=exp(-path*vec3(1.25,.62,.72)); float sun=shadowA(vW,3.,6,.3)*cloudAt(p); vec2 rf=p-V.xz/max(V.y,.2)*dep*.4+r*dep*3.; vec3 bed=texture(c_shore,rf*.5).rgb*.20; float ca=texture(uNoise,rf*.55+uTime*.03).r*texture(uNoise,rf*.7-uTime*.025).g; bed*=1.+2.2*smoothstep(.22,.42,ca)*sun*exp(-dep*1.5); vec3 amb=skyLight(vec3(0.,1.,0.)); vec3 under=bed*(amb+uSunCol*sun*uSun.y)*tr+vec3(.010,.026,.024)*(amb+uSunCol*sun*.5*uSun.y)*(1.-tr.g);
  vec3 h=normalize(V+uSun); float sp=pow(max(dot(normalize(vec3(r.x*2.2,1.,r.y*2.2)),h),0.),900.)*9.; vec3 c=mix(under,R,f)+uSunCol*sun*sp*f*3.; float edge=smoothstep(0.,.035,dep+texture(uNoise,p*.6+uTime*.05).r*.02-.008); gl_FragColor=vec4(air(c,vW),edge); }`, transparent: true })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
  }
  private box = new THREE.Box3(new THREE.Vector3(-330, -1, 44), new THREE.Vector3(300, .5, 425)); private fr = new THREE.Frustum(); seen(c: THREE.PerspectiveCamera) { return this.fr.setFromProjectionMatrix(this.m2.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).intersectsBox(this.box); } private m2 = new THREE.Matrix4();
  /** draws the mirror picture: what stands on the far side and along the shore, seen from under the water */
  reflect(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    if (this.frame++ % 2) return; const c = this.cam; c.fov = cam.fov; c.aspect = cam.aspect; c.near = .3; c.far = cam.far; const p = cam.position, f = new THREE.Vector3(); cam.getWorldDirection(f); c.up.set(0, 1, 0); c.position.set(p.x, -p.y, p.z); c.lookAt(p.x + f.x, -p.y - f.y, p.z + f.z); /* the picture is upside down: turn it with the matrix instead of the up vector */ c.updateMatrixWorld(); c.updateProjectionMatrix(); this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const was = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false)); const eye = U.uEye.value.clone(); U.uEye.value.copy(c.position); const old = r.getRenderTarget(); clipUnder.value = 1; r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(old); clipUnder.value = 0; U.uEye.value.copy(eye); hide.forEach((o, i) => (o.visible = was[i]));
  }
}
export const clipUnder = { value: 0 };
