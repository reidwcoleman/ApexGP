"""The hall: a timber-ribbed roof over two steep tiers, a hanging scoreboard, benches, the scorer's table and the hoop units; shade baked per corner.
blender -b --python blender/backiron/arena.py [-- folder for pictures]  -> public/backiron/arena.binz   (in the file: x along the floor, y up, z across)"""
import bpy,bmesh,math,os,sys,json,struct,gzip,numpy as np
from mathutils import Vector
sys.stdout.reconfigure(line_buffering=True); OUT=os.path.dirname(os.path.abspath(__file__)).rsplit('/blender',1)[0]+'/public/backiron/'; PV=sys.argv[-1] if '--' in sys.argv else ''
bpy.ops.wm.read_factory_settings(use_empty=True); C=bpy.context; S=C.scene; col=S.collection; HX,HZ,RC=18.6,11.9,3.6; MESH={}
def ring(d,n1=12,n2=8,nc=7):
    hx,hz,r=HX+d,HZ+d,RC+d; P=[]; arc=lambda cx,cz,a0:[(cx+r*math.cos(a0+math.pi/2*i/nc),cz+r*math.sin(a0+math.pi/2*i/nc)) for i in range(nc)]
    X,Z=hx-r,hz-r; P+=[(-X+2*X*i/n1,-hz) for i in range(n1)]+arc(X,-Z,-math.pi/2)+[(hx,-Z+2*Z*i/n2) for i in range(n2)]+arc(X,Z,0)+[(X-2*X*i/n1,hz) for i in range(n1)]+arc(-X,Z,math.pi/2)+[(-hx,Z-2*Z*i/n2) for i in range(n2)]+arc(-X,-Z,math.pi); return P
N=len(ring(0))
def quad(m,*p):
    if m not in MESH: MESH[m]=bmesh.new()
    bm=MESH[m]; bm.faces.new([bm.verts.new((q[0],-q[2],q[1])) for q in p])
def strip(m,d0,y0,d1,y1,up=True):
    A,B=ring(d0),ring(d1)
    for i in range(N): j=(i+1)%N; q=[(A[i][0],y0,A[i][1]),(A[j][0],y0,A[j][1]),(B[j][0],y1,B[j][1]),(B[i][0],y1,B[i][1])]; quad(m,*(q[::-1] if up else q))
def box(m,x0,x1,y0,y1,z0,z1):
    v=lambda i:(x1 if i&1 else x0,y1 if i&2 else y0,z1 if i&4 else z0)
    for q in((0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)): quad(m,*[v(i) for i in q])
def bar(m,a,b,w,h=None,upv=(0,1,0)):
    a,b=Vector(a),Vector(b); d=(b-a).normalized(); u=d.cross(Vector(upv)); u=(Vector((1,0,0)) if u.length<1e-3 else u.normalized()); t=u.cross(d).normalized()*(h or w)/2; u=u*w/2; P=[a+u+t,a-u+t,a-u-t,a+u-t]; Q=[p+(b-a) for p in P]
    for i in range(4): j=(i+1)%4; quad(m,P[i],Q[i],Q[j],P[j])
    quad(m,*P); quad(m,*Q[::-1])
def tube(m,pts,r,n=8):
    R=[]
    for i,p in enumerate(pts):
        p=Vector(p); d=(Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(i-1,0)])).normalized(); u=d.cross(Vector((0,1,0))); u=u.normalized() if u.length>1e-3 else Vector((1,0,0)); t=u.cross(d); R.append([p+(u*math.cos(k*2*math.pi/n)+t*math.sin(k*2*math.pi/n))*r for k in range(n)])
    for a,b in zip(R,R[1:]):
        for k in range(n): j=(k+1)%n; quad(m,a[k],b[k],b[j],a[j])
# ---- floor beyond the boards, the boards (LED) and the lower tier
g=[(-HX-1,0,-HZ-1),(-HX-1,0,HZ+1),(HX+1,0,HZ+1),(HX+1,0,-HZ-1)]; quad('floor',*g)
strip('led',0,.02,0,.92,False); strip('rail',0,.92,.12,.92); strip('conc',.12,.92,1.0,.92); D,Y=.86,.33; R1=15; y=1.0
for r in range(R1): d=1.0+r*D; strip('riser',d,y-(Y if r else .1),d,y,False); strip('tread',d,y,d+D,y); y+=Y
d1=1.0+R1*D; yb=y-Y; strip('conc',d1,yb,d1+2.6,yb); strip('dark',d1+2.6,yb,d1+2.6,yb+2.9,False); strip('wood',d1+.7,yb+2.9,d1+2.6,yb+2.9,False); strip('ribbon',d1+.7,yb+2.9,d1+.7,yb+3.75,False)
U0=d1+.7; yu=yb+3.75; strip('rail',U0,yu,U0+.14,yu); strip('conc',U0+.14,yu,U0+1.0,yu); y=yu+.12; Y2=.52; R2=13
for r in range(R2): d=U0+1.0+r*D; strip('riser',d,y-(Y2 if r else .12),d,y,False); strip('tread',d,y,d+D,y); y+=Y2
DU=U0+1.0+R2*D; yt=y-Y2; strip('dark',DU+1.4,yt,DU+1.4,yt+2.2,False); strip('conc',DU,yt,DU+1.4,yt); strip('slat',DU+1.4,yt+2.2,DU+1.4,yt+7,False)
# aisles: lit steps cut through both tiers
A0,A1=ring(1.0),ring(d1); B0,B1=ring(U0+1),ring(DU); AIS=[k for k in range(0,N,4)]
# ---- roof: laminated timber ribs across the hall, purlins between them, a dark deck above
W=HZ+DU+1.4; L=HX+DU+1.4; top=yt+7; rise=6.5; rib=lambda t:(top+rise*(1-t*t))
for k in range(-6,7):
    x=k*L/6.5; pts=[(x,rib(t),t*W) for t in np.linspace(-1,1,25)]
    for a,b in zip(pts,pts[1:]): bar('beam',a,b,.55,1.25,(0,1,0))
    for t in np.linspace(-.84,.84,9):
        if k<6: bar('beam2',(x,rib(t)+.5,t*W),(x+L/6.5,rib(t)+.5,t*W),.22,.34)
T=np.linspace(-1,1,25)
for a,b in zip(T,T[1:]): quad('deck',(-L-1,rib(a)+.8,a*W),(L+1,rib(a)+.8,a*W),(L+1,rib(b)+.8,b*W),(-L-1,rib(b)+.8,b*W))
for s in(-1,1): quad('dark',*[(s*(L+.6),0,-W),(s*(L+.6),0,W),(s*(L+.6),top+rise+1,W),(s*(L+.6),top+rise+1,-W)][::s])
# light rigs: two long trusses each side, lamps aimed at the floor
yl=yt+4.6
for z in(-10.5,-5.2,5.2,10.5):
    for dz in(-.25,.25): bar('steel',(-17,yl,z+dz),(17,yl,z+dz),.07); bar('steel',(-17,yl+.5,z),(17,yl+.5,z),.07)
    for i in range(35): bar('steel',(-17+i,yl,z-.25 if i&1 else z+.25),(-16.5+i,yl+.5,z),.035)
    for i in range(-5,6): x=i*3.1; bar('steel',(x,yl+.5,z),(x,yl+6,z),.025) if i%2==0 else 0; box('steel',x-.42,x+.42,yl-.42,yl-.08,z-.24,z+.24); quad('lamp',(x-.36,yl-.43,z-.19),(x+.36,yl-.43,z-.19),(x+.36,yl-.43,z+.19),(x-.36,yl-.43,z+.19))
# ---- the scoreboard: four leaning screens, a ring below
yc=yt+1.2; a,b,h=3.6,2.5,2.5; BOARD=[a,b,h,yc]
for sx,sz in((0,1),(0,-1),(1,0),(-1,0)):
    if sz: q=[(-a*sz,yc,b*sz*.9),(a*sz,yc,b*sz*.9),(a*sz,yc+h,b*sz*1.12),(-a*sz,yc+h,b*sz*1.12)]; quad('screen' if sz>0 else 'screenb',*q)
    else: q=[(a*sx*.93+sx*.12,yc,b*sx*.86),(a*sx*.93+sx*.12,yc,-b*sx*.86),(a*sx*1.03+sx*.12,yc+h,-b*sx),(a*sx*1.03+sx*.12,yc+h,b*sx)]; quad('screenc' if sx>0 else 'screend',*q)
box('steel',-a-.1,a+.1,yc+h,yc+h+.35,-b*1.14,b*1.14); box('dark',-a*.92,a*.92,yc-.05,yc+h,-b*.86,b*.86); box('steel',-a*.8,a*.8,yc-.3,yc-.05,-b*.75,b*.75)
for x in(-2.8,2.8):
    for z in(-1.8,1.8): bar('steel',(x,yc+h,z),(x,yc+14,z),.05)
# ---- banners, benches, the table
for i in range(8): x=-14+i*4; quad('banner',(x-.75,yl+.2,-13.6),(x+.75,yl+.2,-13.6),(x+.75,yl+3,-13.6),(x-.75,yl+3,-13.6)); quad('banner',(x+.75,yl+.2,-13.62),(x-.75,yl+.2,-13.62),(x-.75,yl+3,-13.62),(x+.75,yl+3,-13.62))
box('table',-3.6,3.6,0,.74,9.55,10.15); quad('tablefront',(3.6,.04,9.54),(-3.6,.04,9.54),(-3.6,.72,9.54),(3.6,.72,9.54)); box('dark',-3.7,3.7,.74,.79,9.5,10.25)
for i in range(6): x=-3+i*1.2; box('dark',x-.22,x+.22,.79,1.08,9.78,9.81); box('chair',x-.23,x+.23,.42,.47,10.45,10.9); box('chair',x-.23,x+.23,.47,.92,10.88,10.93)
for s in(-1,1):
    for i in range(12): x=s*(5.0+i*.66); box('chair',x-.27,x+.27,.40,.47,9.7,10.2); box('chair',x-.27,x+.27,.47,.95,10.18,10.25); box('steel',x-.24,x-.2,0,.4,9.75,10.15); box('steel',x+.2,x+.24,0,.4,9.75,10.15)
# ---- one hoop unit, drawn at the +x end; the game turns a copy round for the other
X0=14.325-1.219; box('hpad',16.7,18.3,.0,.62,-.62,.62); box('hpad',16.55,16.95,.3,2.15,-.36,.36); bar('hsteel',(17.3,.5,0),(16.6,2.75,0),.26,.34,(1,0,0)); bar('hsteel',(16.65,2.72,0),(X0+.32,3.32,0),.2,.26); bar('hsteel',(17.7,.6,.0),(15.7,3.02,0),.09)
for z in(-.55,.55): bar('hsteel',(X0+.34,3.32,0),(X0+.07,3.82,z),.055); bar('hsteel',(X0+.34,3.32,0),(X0+.07,3.0,z),.055)
box('hsteel',X0+.045,X0+.12,3.0,3.42,-.2,.2); f=.05; W_,lo,hi=.915,2.896,3.963
for q in((lo,lo+f,-W_,W_),(hi-f,hi,-W_,W_),(lo,hi,-W_,-W_+f),(lo,hi,W_-f,W_)): box('hframe',X0,X0+.05,*q)
box('hpad',X0-.02,X0+.07,lo-.05,lo+.012,-W_-.02,W_+.02)
for s in(-1,1): box('hpad',X0-.02,X0+.07,lo-.05,lo+.33,*sorted((s*W_,s*(W_+.025))))
quad('hglass',(X0,lo,-W_),(X0,lo,W_),(X0,hi,W_),(X0,hi,-W_)); box('hlamp',X0-.004,X0+.0,hi-.035,hi-.015,-W_+.05,W_-.05)
RX=14.325-1.6; R=.2286+.009; tube('ring',[(RX+R*math.cos(t),3.048,R*math.sin(t)) for t in np.linspace(0,2*math.pi,49)],.009,8); box('ring',RX+R-.006,X0,3.012,3.052,-.075,.075); box('ring',X0-.012,X0,2.93,3.06,-.09,.09)
for s in(-1,1): tube('ring',[(RX+R*.86,3.036,s*R*.5),(X0-.01,2.96,s*.07)],.007,6)
o=[]
for m,bm in MESH.items(): me=bpy.data.meshes.new(m); bm.to_mesh(me); bm.free(); x=bpy.data.objects.new(m,me); col.objects.link(x); o.append(x)
S.render.engine='CYCLES'; S.cycles.samples=16; w=bpy.data.worlds.new('w'); S.world=w; w.light_settings.distance=7
try: p=C.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; S.cycles.device='GPU'
except Exception as e: print(e)
S.render.bake.target='VERTEX_COLORS'
for x in o: x.data.color_attributes.new('ao','FLOAT_COLOR','CORNER'); m=bpy.data.materials.new(x.name); m.use_nodes=True; x.data.materials.append(m)
# one object, one pass: a face's material says which part it came from
bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in o]; C.view_layer.objects.active=o[0]; names=[x.name for x in o]; bpy.ops.object.join(); J=C.object; bpy.ops.object.bake(type='AO'); print('shaded'); buf=b'';H={}
me=J.data; me.calc_loop_triangles(); co=np.array([v.co for v in me.vertices]); ao=np.array([c.color[0] for c in me.color_attributes['ao'].data]); lp=np.array([l.vertex_index for l in me.loops]); nl=np.zeros((len(lp),3))
for f in me.polygons:
    for l in f.loop_indices: nl[l]=f.normal
tri=np.array([t.loops[:] for t in me.loop_triangles]); tm=np.array([t.material_index for t in me.loop_triangles])
for mi,mt in enumerate(me.materials):
    nm=mt.name; T_=tri[tm==mi]
    if not len(T_): continue
    use,inv=np.unique(T_.ravel(),return_inverse=True); sc=1000 if nm[0]=='h' or nm=='ring' else 500; q=co[lp[use]]; assert abs(q).max()*sc<32767,(nm,abs(q).max())
    P=np.round(np.stack([q[:,0],q[:,2],-q[:,1]],1)*sc).astype('<i2'); q=nl[use]; K=np.concatenate([np.round(np.stack([q[:,0],q[:,2],-q[:,1]],1)*127),np.round(np.clip(ao[use],0,1)*127)[:,None]],1).astype('<i2'); uq,iv=np.unique(np.concatenate([P,K],1),axis=0,return_inverse=True); ix=iv.ravel()[inv.ravel()].astype('<u4'); h={'s':sc}
    for key,arr in(('p',uq[:,:3].astype('<i2')),('n',uq[:,3:].astype('i1')),('i',ix)): buf+=b'\0'*(-len(buf)%4); h[key]=[len(buf),int(arr.size)]; buf+=arr.tobytes()
    H[nm]=h
print(sorted(H)); assert set(H)==set(names),set(names)-set(H)
info=dict(HX=HX,HZ=HZ,RC=RC,n=N,lower=[1.0,D,1.0,Y,R1],upper=[U0+1.0,D,yu+.12,Y2,R2],lampY=yl,board=BOARD,parts=H); j=json.dumps(info).encode(); j+=b' '*(-len(j)%4); d=gzip.compress(struct.pack('<I',len(j))+j+buf,9); open(OUT+'arena.binz','wb').write(d); print(len(d)//1024,'KB',sum(h['i'][1] for h in H.values())//3,'triangles, top',round(yt,1),'roof',round(top+rise,1),'half width',round(W,1),round(L,1)); print('FINISHED')
