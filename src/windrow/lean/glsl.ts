/** The same words as GLSL_LIGHT in ../light.ts, said in a tenth of the time: one shadow tap, air and sky worked out per corner, and `tidy` already gives the colour for the screen (the film curve of ../stage.ts, fitted to within 1/255). */
export const GLSL_LEAN = /* glsl */`
uniform float uTime,uYaw,uCloud,uPix,uBlades,uMowY,uExp; uniform vec3 uSun,uSunCol,uBounce,uFogA,uFogB,uWind,uEye; uniform vec3 uSH[9]; uniform vec4 uFog,uMower; uniform vec2 uShR;
uniform highp sampler2DShadow uShA,uShB; uniform mat4 uShAM,uShBM; uniform sampler2D uNoise;
float cloudAt(vec2 p){ return mix(1.,smoothstep(.36,.58,textureLod(uNoise,p*.0045+uTime*uWind.xy*.0018,0.).r)*.72+.28,uCloud); }
float shade1(highp sampler2DShadow m,vec3 c){ float i=step(max(abs(c.x-.5),abs(c.y-.5)),.498)*step(c.z,1.); return mix(1.,texture(m,c),i); }
float shadowA(vec3 w,float r,int n,float j){ vec3 c=(uShAM*vec4(w,1.)).xyz*.5+.5; c.z-=.0009; return shade1(uShA,c); }
float shadowB(vec3 w,float r){ vec3 c=(uShBM*vec4(w,1.)).xyz*.5+.5; c.z-=.0018; return shade1(uShB,c); }
float sunAt(vec3 w){ return shadowA(w,1.,1,0.); }
vec3 skyLight(vec3 n){ float c=cos(uYaw),s=sin(uYaw); vec3 q=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); vec3 e=uSH[0]*.282095+.3257353*(uSH[1]*q.y+uSH[2]*q.z+uSH[3]*q.x)+.25*(uSH[4]*1.092548*q.x*q.y+uSH[5]*1.092548*q.y*q.z+uSH[6]*.315392*(3.*q.z*q.z-1.)+uSH[7]*1.092548*q.x*q.z+uSH[8]*.546274*(q.x*q.x-q.y*q.y)); return max(e,0.)+uBounce*(.5-.5*n.y); }
/* for solid things: the formula dips to nothing opposite the sun, the real sky does not */
vec3 skyOn(vec3 n){ return max(skyLight(n),uSH[0]*.282095*.62); }
/* the air between: rgb to add, a to multiply by */
vec4 airAt(vec3 w){ vec3 d=w-uEye; float L=max(length(d),1e-3),k=uFog.y,y=abs(d.y)<.01?.01:d.y; float a=(1.-exp(-k*max(y,-400.)))/(y*k)*exp(-k*max(uEye.y,0.)); float t=uFog.x*L*clamp(a,0.,1.),m=uFog.z*L*exp(-max(min(w.y,uEye.y),0.)/uFog.w)*smoothstep(20.,160.,L+w.z*.6),f=1.-exp(-(t+m)); float s=max(dot(d/L,uSun),0.); s*=s*s; s*=s; return vec4(mix(uFogA,uFogB,s*.85+.12)*f,1.-f); }
vec3 air(vec3 c,vec3 w){ vec4 a=airAt(w); return c*a.a+a.rgb; }
vec3 tidy(vec3 c){ const vec3 W=vec3(.2126,.7152,.0722); c*=uExp; float l=dot(c,W); c=max(l+(c-l)*.8889,0.); vec3 s=sqrt(c); c=s*(5.0648*s+.7098)/(s*(4.3973*s+1.9288)+1.)-.0398; l=dot(c,W); return clamp(l+(c-l)*1.4623,0.,1.); }
`;
export const TURF = /* glsl */`
vec2 mapUv(vec2 p){ return p/176.+.5; }
/* the colour of uncut grass; what cutting does to it is added per dot */
vec3 turf0(vec2 p,float wild){ vec3 a=textureLod(uNoise,p*.013,0.).rgb,b=textureLod(uNoise,p*.11+.37,1.).rgb; float m=a.r*.6+b.g*.4; vec3 c=mix(vec3(.050,.104,.0165),vec3(.078,.128,.0225),smoothstep(.3,.7,m)); c=mix(c,vec3(.122,.128,.040),smoothstep(.56,.80,a.g*.55+b.r*.45)*(.35+.3*wild)); c=mix(c,vec3(.040,.100,.022),smoothstep(.60,.74,b.b)*.5*(1.-wild)); return mix(c,c*vec3(1.22,1.07,1.05),wild*.55); }
vec3 turf1(vec3 c,float cut,float clip){ c=mix(c,c*vec3(1.10,1.16,1.05)+vec3(.006,.007,.002),cut); return mix(c,vec3(.118,.150,.045),min(clip,1.)*.42); }
float stripe(vec3 toEye,vec2 lean){ float l=length(toEye.xz); return 1.-clamp(dot(toEye.xz/max(l,1e-3),lean),-1.,1.)*(.36*smoothstep(0.,.7,l)); }
/* fields and fells */
vec3 fell(vec2 p,float al,float slope,out float hi){ vec3 nz=textureLod(uNoise,p*.0016,0.).rgb,ny=textureLod(uNoise,p*.0073,0.).rgb; hi=smoothstep(30.,170.,al+(nz.r-.5)*150.); vec3 past=mix(vec3(.066,.118,.022),vec3(.104,.135,.034),ny.r)*(.75+.5*ny.g),heath=mix(vec3(.108,.092,.030),vec3(.070,.088,.028),smoothstep(.35,.65,nz.g+(ny.b-.5)*.5)); heath=mix(heath,vec3(.060,.040,.030),smoothstep(.58,.72,ny.g*.6+nz.b*.4)*.6); vec3 rock=mix(vec3(.105,.102,.098),vec3(.17,.165,.155),ny.b); return mix(mix(past,heath,hi),rock,smoothstep(.20,.42,slope+(ny.r-.5)*.30)*smoothstep(20.,120.,al)); }
`;
