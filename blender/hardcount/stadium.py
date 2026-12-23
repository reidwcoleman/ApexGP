"""The ground: two decks round a football field, open at one end, a roof over the sides carrying the lights, boxes, video boards, benches; shade baked per corner.
blender -b --python blender/hardcount/stadium.py [-- look]  -> public/hardcount/stadium.binz   (game axes in the file: x right, y up, z along the field)"""
import bpy,bmesh,math,os,sys,json,struct,gzip,random,numpy as np
from mathutils import Vector
OUT=os.path.dirname(os.path.abspath(__file__)).rsplit('/blender',1)[0]+'/public/hardcount/'; bpy.ops.wm.read_factory_settings(use_empty=True); C=bpy.context; S=C.scene; col=S.collection; random.seed(4)
HX,HZ,RC=33.0,63.0,15.0
def ring(d,n1=7,n2=16,nc=9):
    """points round the field, d metres out from the wall; starts at the open end's middle (-z) and goes round"""
    hx,hz,r=HX+d,HZ+d,RC+d; P=[]
    def arc(cx,cz,a0): return [(cx+r*math.cos(a0+math.pi/2*i/nc),cz+r*math.sin(a0+math.pi/2*i/nc)) for i in range(nc+1)]
    P+=[((hx-r)*i/n1,-hz) for i in range(n1)]; P+=arc(hx-r,-hz+r,-math.pi/2); P+=[(hx,-hz+r+(2*hz-2*r)*i/n2) for i in range(1,n2)]; P+=arc(hx-r,hz-r,0); P+=[(hx-r-(2*hx-2*r)*i/(2*n1),hz) for i in range(1,2*n1)]; P+=arc(-hx+r,hz-r,math.pi/2); P+=[(-hx,hz-r-(2*hz-2*r)*i/n2) for i in range(1,n2)]; P+=arc(-hx+r,-hz+r,math.pi); P+=[(-hx+r+(hx-r)*i/n1,-hz) for i in range(1,n1)]; return P
N=len(ring(0)); MESH={}
def obj(m):
    if m not in MESH: MESH[m]=bmesh.new()
    return MESH[m]
def quad(m,a,b,c,d):
    bm=obj(m); bm.faces.new([bm.verts.new((p[0],-p[2],p[1])) for p in(a,b,c,d)])
def strip(m,d0,y0,d1,y1,lo=0,hi=None,flip=False):
    A,B=ring(d0),ring(d1); hi=N if hi is None else hi
    for i in range(lo,hi):
        i%=N; j=(i+1)%N; q=[(A[i][0],y0,A[i][1]),(B[i][0],y1,B[i][1]),(B[j][0],y1,B[j][1]),(A[j][0],y0,A[j][1])]; quad(m,*(q if flip else q[::-1]))
def box(m,x0,x1,y0,y1,z0,z1,ry=0,at=None):
    c,s=math.cos(ry),math.sin(ry); f=lambda x,y,z:(at[0]+x*c+z*s,y,at[1]-x*s+z*c) if at else (x,y,z); v=lambda i:f(x1 if i&1 else x0,y1 if i&2 else y0,z1 if i&4 else z0)
    for q in((0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)): quad(m,*[v(i) for i in q][::-1])
def bar(m,a,b,w):
    a,b=Vector(a),Vector(b); d=(b-a); L=d.length; d/=L; u=d.cross(Vector((0,1,0))); u=(Vector((1,0,0)) if u.length<1e-3 else u.normalized())*w/2; t=d.cross(u).normalized()*w/2; P=[a+u+t,a-u+t,a-u-t,a+u-t]; Q=[p+d*L for p in P]
    for i in range(4): j=(i+1)%4; quad(m,P[i],P[j],Q[j],Q[i])
# ---- bowl
strip('pad',0,0,0,1.25,flip=True); strip('conc',0,1.25,.35,1.25,flip=False); strip('conc',.35,1.25,1.0,1.25)
R1,Y1=31,.40; y=1.45
for r in range(R1): d=1.0+r*.82; strip('riser',d,y-.42 if r else 1.25,d,y,flip=True); strip('tread',d,y,d+.82,y); y+=Y1
DL=1.0+R1*.82; yb=y-Y1
strip('dark',DL,yb,DL,yb+3.1,flip=True); strip('conc',DL-1.6,yb+3.1,DL,yb+3.1,flip=True); strip('ribbon',DL-1.6,yb+3.1,DL-1.6,yb+4.2,flip=True); strip('glass',DL-1.4,yb+4.2,DL-1.4,yb+7.1,flip=True); strip('conc',DL-3.2,yb+7.1,DL-1.4,yb+7.1,flip=True)
U0=DL-3.2; yu=yb+7.1; LO,HI=7+5,N-(7+5)     # the upper deck leaves the -z end open
strip('ribbon',U0,yu,U0,yu+1.15,LO,HI,True); y=yu+1.35; strip('conc',U0,yu+1.15,U0+.6,yu+1.15,LO,HI)
R2,Y2=29,.62
for r in range(R2): d=U0+.6+r*.84; strip('riser',d,y-.64 if r else yu+1.15,d,y,LO,HI,True); strip('tread',d,y,d+.84,y,LO,HI); y+=Y2
DU=U0+.6+R2*.84; yt=y-Y2; strip('conc',DU,yt,DU,yt+2.4,LO,HI,True); strip('conc',DU,0,DU,yt+2.4,LO,HI,False)
strip('conc',U0,yu,DU,yu+1.0,LO,HI,True)  # under the deck
for e in(LO,HI): # end walls of the upper deck
    A=[ring(d)[e%N] for d in(U0,DU)]; q=[(A[0][0],yu,A[0][1]),(A[1][0],yu,A[1][1]),(A[1][0],yt+1,A[1][1]),(A[0][0],yu+1.3,A[0][1])]; quad('conc',*q); quad('conc',*q[::-1])
strip('conc',DL-1.4,yb+7.1,DL+4,yb+7.1,HI,N+LO); strip('conc',DL+4,0,DL+4,yb+7.1,HI,N+LO)
# ---- roof on both sides, with trusses and the lights along its lip
ZR=66; yr=yt+9
for s in(-1,1):
    xi=s*(HX+U0+7); xo=s*(HX+DU+3)
    for k in range(12):
        z0,z1=-ZR+k*11,-ZR+(k+1)*11; f=lambda x,z:(x,yr+3.2*(1-((x-xi)/(xo-xi)))+.0*z,z); q=[f(xi,z0),f(xo,z0),f(xo,z1),f(xi,z1)]
        if s<0: q=q[::-1]
        quad('roof',*q); quad('roofu',*[(a,b-.5,c) for a,b,c in q[::-1]])
    for k in range(13):
        z=-ZR+k*11; bar('steel',(xi,yr+1.4,z),(xo,yr-1.2,z),.45); bar('steel',(xi,yr+3.0,z),(xo,yr-.1,z),.45)
        for j in range(6): t0,t1=j/6,(j+.5)/6; X=lambda t:xi+(xo-xi)*t; bar('steel',(X(t0),yr+3.0-3.1*t0,z),(X(t1),yr+1.4-2.6*t1,z),.22); bar('steel',(X(t1),yr+1.4-2.6*t1,z),(X((j+1)/6),yr+3.0-3.1*(j+1)/6,z),.22)
        bar('steel',(xo,0,z),(xo,yr,z),.9)
    bar('steel',(xi,yr+3.0,-ZR),(xi,yr+3.0,ZR),.6); bar('steel',(xi,yr+.7,-ZR),(xi,yr+.7,ZR),.4)
    for k in range(-5,6):
        z=k*11.6; box('steel',xi-.5,xi+.5,yr-.9,yr+.7,z-4.1,z+4.1)
        for a in range(8):
            for b in range(2): zz=z-3.6+a*1.03; yy=yr-.62+b*.75; x=xi-s*.56; n=.0; q=[(x,yy-.28,zz-.4),(x,yy-.28,zz+.4),(x-s*.0,yy+.28,zz+.4),(x,yy+.28,zz-.4)]; quad('lamp',*(q if s>0 else q[::-1]))
# ---- video boards
def board(z,y,w,h,f):
    box('steel',-w/2-.8,w/2+.8,y-.8,y+h+.8,z-(1.6 if f<0 else .1),z+(.1 if f<0 else 1.6)); zz=z+f*-.0+(.16 if f<0 else -.16); q=[(-w/2,y,zz),(w/2,y,zz),(w/2,y+h,zz),(-w/2,y+h,zz)]; quad('screen',*(q if f<0 else [(-a,b,c) for a,b,c in q]))
board(-(HZ+DL+3),20.5,46,15,-1)
for x in(-20,-7,7,20): bar('steel',(x,0,-(HZ+DL+4.4)),(x,21,-(HZ+DL+4.4)),1.3)
board(HZ+DU-3,yt+3.5,34,9.5,1)
for x in(-14,0,14): bar('steel',(x,yt-3,HZ+DU-1.6),(x,yt+5,HZ+DU-1.6),.8)
# ---- tunnel, sidelines
for sx in(-1,1):
    x=sx*HX; box('dark',x-.06,x+.06,0,2.9,57-13,57-9); box('conc',x-.3,x+.3,2.9,3.4,43.6,48.4)
    for k in(-1,1):
        z=k*9.5; X=sx*30.2; box('bench',X-.25,X+.25,.42,.5,z-6,z+6); box('bench',X+sx*.22-.04,X+sx*.22+.04,.62,1.05,z-6,z+6); [box('steel',X-.2,X+.2,0,.42,z+q-.05,z+q+.05) for q in(-5.5,-2,2,5.5)]
        for q in(-7.2,7.2): box('table',X-.35,X+.35,.0,.78,z+q-.9,z+q+.9); [box('cooler',X-.18,X+.18,.78,1.28,z+q+u-.2,z+q+u+.2) for u in(-.5,.1)]
        box('kit',sx*31.6-.4,sx*31.6+.4,0,1.1,z+1.5,z+3.2); box('kit',sx*31.6-.4,sx*31.6+.4,0,1.1,z-3.6,z-2.0)
    z=26; X=sx*30.8; bar('steel',(X,0,z-1.1),(X,2.7,z-1.1),.07); bar('steel',(X,0,z+1.1),(X,2.7,z+1.1),.07); bar('steel',(X,2.7,z-1.1),(X,2.7,z+1.1),.07); quad('net',(X,.2,z-1.1),(X,.2,z+1.1),(X,2.7,z+1.1),(X,2.7,z-1.1))
# ---- town beyond the open end
for i in range(90):
    a=random.uniform(-1.15,1.15); r=random.uniform(230,620); x=math.sin(a)*r; z=-math.cos(a)*r-60; h=random.choice([10,14,18,24,34,52,78,110]) *random.uniform(.7,1.2)*(1.2 if abs(a)<.35 else .6); w,dp=random.uniform(14,34),random.uniform(14,30); box('town',-w/2,w/2,-2,h,-dp/2,dp/2,random.uniform(0,1.5),(x,z))
o=[]
for m,bm in MESH.items(): bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0005) if m in('tread','riser') and False else None; me=bpy.data.meshes.new(m); bm.to_mesh(me); bm.free(); x=bpy.data.objects.new(m,me); col.objects.link(x); o.append(x)
# ---- shade: how much sky each corner sees
gr=bpy.data.meshes.new('g'); gr.from_pydata([(-400,-700,-.02),(400,-700,-.02),(400,700,-.02),(-400,700,-.02)],[],[(0,1,2,3)]); g=bpy.data.objects.new('ground',gr); col.objects.link(g); S.render.engine='CYCLES'; S.cycles.samples=48; w=bpy.data.worlds.new('w'); S.world=w; w.light_settings.distance=26
try: p=C.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; S.cycles.device='GPU'
except Exception as e: print(e)
S.render.bake.target='VERTEX_COLORS'
for x in o:
    x.data.color_attributes.new('ao','FLOAT_COLOR','CORNER'); m=bpy.data.materials.new(x.name); m.use_nodes=True; x.data.materials.append(m)
bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in o]; C.view_layer.objects.active=o[0]; bpy.ops.object.bake(type='AO')
buf=b'';H={}
for x in o:
    me=x.data; me.calc_loop_triangles(); co=np.array([v.co for v in me.vertices]); a=np.array([c.color[0] for c in me.color_attributes['ao'].data]); lp=np.array([l.vertex_index for l in me.loops]); nl=np.zeros((len(lp),3))
    for f in me.polygons:
        for l in f.loop_indices: nl[l]=f.normal
    sc=20 if x.name=='town' else 200; q=co[lp]; P=np.round(np.stack([q[:,0],q[:,2],-q[:,1]],1)*sc).astype('<i2'); n=np.round(np.stack([nl[:,0],nl[:,2],-nl[:,1]],1)*127).astype('i1'); K=np.concatenate([n,(np.clip(a,0,1)*127).astype('i1')[:,None]],1); key=np.concatenate([P,K],1); uq,iv=np.unique(key,axis=0,return_inverse=True); ix=iv.ravel()[np.array([t.loops[:] for t in me.loop_triangles])].ravel().astype('<u4'); h={'s':sc}
    for k,arr in(('p',uq[:,:3].astype('<i2')),('n',uq[:,3:].astype('i1')),('i',ix)): buf+=b'\0'*(-len(buf)%4); h[k]=[len(buf),int(arr.size)]; buf+=arr.tobytes()
    H[x.name]=h; print(x.name,len(uq),len(ix)//3,'shade',a.mean().round(2))
info=dict(HX=HX,HZ=HZ,RC=RC,n=N,lower=[1.0,.82,1.45,Y1,R1],upper=[U0+.6,.84,yu+1.35,Y2,R2],lo=LO,hi=HI,roof=[HX+U0+7,yr],parts=H); j=json.dumps(info).encode(); j+=b' '*(-len(j)%4); d=gzip.compress(struct.pack('<I',len(j))+j+buf,9); open(OUT+'stadium.binz','wb').write(d); print(len(d)//1024,'KB')
