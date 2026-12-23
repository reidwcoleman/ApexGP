"""Everything on a car that isn't its skin, made with Blender: turned, swept, lofted and cut pieces, bevelled; wheels, tyres, brakes, lamps, seats, dashboards. Coordinates as in carkit (nose at -z); the scene root stands it up for the pictures."""
import bpy,bmesh,math,os,sys,json,numpy as np
from mathutils import Vector as Vec,Matrix; from mathutils.bvhtree import BVHTree
import carkit as K
# name: kind in the game, colour (as seen), roughness, metal
MATS={'paint':('paint',(.72,.05,.04),.35,0),'paintdark':('paint',(.72,.05,.04),.4,0),'paint2':('paint2',(.05,.05,.05),.35,0),'black':('solid',(0.115,0.115,0.11845),.55,0),'gloss':('solid',(.045,.045,.05),.12,0),'rubber':('solid',(.105,.105,.107),.75,0),'tyre':('solid',(.135,.135,.137),.86,0),'tyretext':('solid',(.24,.24,.24),.8,0),'dark':('solid',(.05,.05,.052),.8,0),'liner':('solid',(0.085,0.085,0.08755),.95,0),'carbon':('carbon',(.10,.10,.105),.28,0),'mesh':('mesh',(.08,.08,.082),.5,0),
 'alu':('solid',(.72,.72,.73),.32,1),'alub':('solid',(.86,.86,.87),.14,1),'chrome':('solid',(.93,.93,.94),.05,1),'steel':('solid',(.55,.54,.53),.38,1),'disc':('disc',(.58,.57,.56),.3,.95),'discc':('disc',(.36,.36,.37),.45,.3),'hole':('solid',(.03,.03,.03),.9,0),'iron':('solid',(.30,.29,.28),.6,.8),'gun':('solid',(.26,.26,.27),.34,.85),'satin':('solid',(.115,.115,.12),.4,.5),'gold':('solid',(.78,.62,.36),.3,1),'magn':('solid',(.62,.55,.42),.4,.9),'exh':('solid',(.62,.57,.52),.25,1),'brass':('solid',(.65,.5,.3),.35,1),
 'calY':('solid',(.93,.72,.08),.28,0),'calR':('solid',(.75,.05,.04),.28,0),'calK':('solid',(.1,.1,.1),.35,0),'red':('solid',(.72,.05,.04),.35,0),'white':('solid',(.9,.9,.88),.4,0),'orange':('solid',(.95,.42,.05),.14,0),'amber':('solid',(.80,.36,.03),.12,0),'plastic':('solid',(0.235,0.235,0.24205),.6,0),'dash':('solid',(0.225,0.225,0.23175),.78,0),'leather':('solid',(0.2,0.2,0.206),.62,0),'alcan':('solid',(0.185,0.185,0.19055),.95,0),'cloth':('solid',(0.25,0.25,0.2575),.95,0),'belt':('solid',(.6,.06,.05),.8,0),'beltk':('solid',(0.13,0.13,0.1339),.8,0),'wood':('solid',(.42,.24,.13),.35,0),'tan':('solid',(.47,.32,.20),.64,0),'gauge':('solid',(0.03,0.03,0.0309),.3,0),'dial':('solid',(.88,.88,.86),.5,0),'needle':('solid',(.95,.25,.08),.4,0),'screen':('solid',(.03,.05,.07),.08,0),
 'glass':('glass',(.02,.025,.024),.03,0),'glassd':('glassd',(.01,.01,.012),.03,0),'lens':('lens',(.8,.84,.86),.03,0),'red_l':('lampr',(.45,.01,.012),.1,0),'refl':('solid',(.92,.92,.92),.26,.9),'bulb':('led',(1,.98,.94),.2,0),'smoke':('glassd',(.02,.02,.022),.03,0),'mirror':('mirror',(.75,.8,.85),.02,1),'plate':('solid',(.85,.85,.82),.4,0),'num':('solid',(.02,.02,.02),.5,0)}
GAUGES=[]; DISP=[]; MIRR=[]; LEVER=[]; WARP=[None]; RIM=[.18]   # dials whose needles move, screens that show things, mirrors, the gear lever; WARP: slides the whole body along itself
DROP=[0.]; HAND=['body']; SW=[]   # HAND: where loose pieces go ('sw': they turn with the steering wheel); SW: its middle and axle
RAW={}; OBJ=[]; ROOT=None; COL={}
def lin(c): return tuple(((x+.055)/1.055)**2.4 if x>.04045 else x/12.92 for x in c)
def start(paint=(.72,.05,.04),paint2=(.05,.05,.05)):
    global ROOT
    bpy.ops.wm.read_factory_settings(use_empty=True); OBJ.clear(); COL.clear(); RAW.clear(); [L.clear() for L in(GAUGES,DISP,MIRR,LEVER)]; ROOT=bpy.data.objects.new('car',None); ROOT.rotation_euler=(math.pi/2,0,0); bpy.context.scene.collection.objects.link(ROOT)
    for k in('paint','paintdark'): MATS[k]=(*MATS[k][:1],paint,*MATS[k][2:])
    MATS['paint2']=('paint2',paint2,.35,0)
def mat(n):
    m=bpy.data.materials.get(n)
    if m: return m
    kind,c,r,me=MATS[n]; m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=next((q for q in nt.nodes if q.type=='BSDF_PRINCIPLED'),None)
    b.inputs['Base Color'].default_value=(*lin(c),1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=me
    if kind.startswith('paint'): b.inputs['Coat Weight'].default_value=1; b.inputs['Coat Roughness'].default_value=.03; b.inputs['Roughness'].default_value=.45
    if kind in('glass','glassd','lens'):
        o=next(q for q in nt.nodes if q.type=='OUTPUT_MATERIAL'); t=nt.nodes.new('ShaderNodeBsdfTransparent'); x=nt.nodes.new('ShaderNodeMixShader'); f=nt.nodes.new('ShaderNodeLayerWeight'); f.inputs[0].default_value=.12; a=nt.nodes.new('ShaderNodeMath'); a.operation='ADD'; a.use_clamp=True; a.inputs[1].default_value={'glass':.30,'glassd':.8,'lens':.02}[kind]; nt.links.new(f.outputs[1],a.inputs[0]); nt.links.new(a.outputs[0],x.inputs[0]); nt.links.new(t.outputs[0],x.inputs[1]); nt.links.new(b.outputs[0],x.inputs[2]); nt.links.new(x.outputs[0],o.inputs[0]); b.inputs['Coat Weight'].default_value=1
    if kind=='lampr': b.inputs['Emission Color'].default_value=(1,.01,.01,1); b.inputs['Emission Strength'].default_value=.12; b.inputs['Coat Weight'].default_value=1
    if kind=='led': b.inputs['Emission Color'].default_value=(1,.97,.9,1); b.inputs['Emission Strength'].default_value=1.2
    if kind=='mesh':
        w=nt.nodes.new('ShaderNodeTexVoronoi'); w.inputs['Scale'].default_value=90; w.feature='DISTANCE_TO_EDGE'; g=nt.nodes.new('ShaderNodeNewGeometry'); g2=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(g2.outputs['Object'],w.inputs['Vector']); q=nt.nodes.new('ShaderNodeMath'); q.operation='LESS_THAN'; q.inputs[1].default_value=.13; nt.links.new(w.outputs[0],q.inputs[0]); nt.links.new(q.outputs[0],b.inputs['Alpha'])
    return m
def link(o,g,mir=False,at=None,rot=None):
    c=COL.get(g)
    if c is None: c=COL[g]=bpy.data.collections.new(g); bpy.context.scene.collection.children.link(c)
    c.objects.link(o); o.parent=ROOT; o['g']=g; o['mir']=bool(mir)
    if rot is not None: o.rotation_euler=[math.radians(q) for q in rot]
    if at is not None: o.location=at
    OBJ.append(o); return o
def smooth(me,ang):
    me.shade_smooth()
    if ang<180: me.set_sharp_from_angle(angle=math.radians(ang))
def mods(o,bevel=0,seg=2,sub=0,ang=35,solid=0):
    if solid: m=o.modifiers.new('s','SOLIDIFY'); m.thickness=solid; m.offset=0
    if bevel: m=o.modifiers.new('b','BEVEL'); m.width=bevel; m.segments=seg; m.limit_method='ANGLE'; m.angle_limit=math.radians(ang); m.harden_normals=True; m.use_clamp_overlap=True
    if sub: m=o.modifiers.new('u','SUBSURF'); m.levels=m.render_levels=sub
def obj(V,F,m,g='body',bevel=0,seg=2,sub=0,ang=35,mir=False,at=None,rot=None,N=None,solid=0,clean=True):
    if g=='body': g=HAND[0]
    me=bpy.data.meshes.new('p'); A_=np.asarray(V,'f4'); F_=np.asarray(F) if isinstance(F,np.ndarray) else None
    if F_ is not None and F_.ndim==2: n,k=F_.shape; me.vertices.add(len(A_)); me.vertices.foreach_set('co',A_.ravel()); me.loops.add(n*k); me.loops.foreach_set('vertex_index',F_.astype('i4').ravel()); me.polygons.add(n); me.polygons.foreach_set('loop_start',np.arange(0,n*k,k,dtype='i4')); me.update(calc_edges=True)
    else: me.from_pydata([tuple(map(float,v)) for v in V],[],[tuple(map(int,f)) for f in F])
    me.materials.append(mat(m)) if isinstance(m,str) else [me.materials.append(mat(q)) for q in m]
    if clean and N is None:
        b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(me); b.free()
    smooth(me,180 if (bevel or sub) else ang); o=bpy.data.objects.new('p',me)
    if N is not None: me.shade_smooth(); me.normals_split_custom_set_from_vertices([tuple(map(float,n)) for n in N])
    mods(o,bevel,seg,sub,ang,solid); return link(o,g,mir,at,rot)
def skins(m):
    """near, middle and far versions of a skin: grooves, then dark lines, then nothing"""
    out=m.build(); skin(out,'skin0'); keep={k:dict(v) for k,v in m.act.items()}; m.act.setdefault('gap',{}).update(depth=0.,mat='hole'); RAW['skin1']={k:K.mirror(v) for k,v in m.build(tilt=0).items()}; m.act['gap'].update(mat='paint'); RAW['skin2']={k:K.mirror(v) for k,v in m.build(tilt=0).items()}; m.act=keep; return out
def skin(out,g='body'):
    for k,p in out.items(): V,N,F=K.mirror(p); obj(V,F,k,g,N=N)
def grid(P,cu=False,cv=False):
    a,b=P.shape[:2]; i=np.arange(a*b).reshape(a,b); 
    if cu: i=np.r_[i,i[:1]]
    if cv: i=np.c_[i,i[:,:1]]
    return P.reshape(-1,3),np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4)
def loft(S,m,g='body',caps=True,closed=True,**k):
    """sections, each the same number of points"""
    S=np.asarray(S,float); V,F=grid(S,cv=closed); F=[tuple(f) for f in F]; n=S.shape[1]; L=len(S)
    if caps and closed: F+=[tuple(range(n))[::-1],tuple(range((L-1)*n,L*n))]
    return obj(V,F,m,g,**k)
def lathe(pf,m,g='body',seg=64,a0=0,a1=360,**k):
    """(radius, x) turned about the x axis"""
    pf=np.asarray(pf,float); full=abs(a1-a0)>=359.9; a=np.radians(np.linspace(a0,a1,seg+(0 if full else 1),endpoint=not full)); P=np.stack([np.stack([np.full(len(pf),0)+pf[:,1],pf[:,0]*np.cos(t),pf[:,0]*np.sin(t)],1) for t in a]); V,F=grid(P,cu=full); return obj(V,F,m,g,**k)
def box(sz,m,g='body',at=(0,0,0),bevel=.004,taper=(1,1),**k):
    x,y,z=[q/2 for q in sz]; tx,tz=taper; V=[(-x,-y,-z),(x,-y,-z),(x,-y,z),(-x,-y,z),(-x*tx,y,-z*tz),(x*tx,y,-z*tz),(x*tx,y,z*tz),(-x*tx,y,z*tz)]; return obj(V,[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],m,g,at=at,bevel=bevel,**k)
def tube(P,r,m,g='body',seg=12,n=None,closed=False,squash=1,**k):
    """a round bar along a smooth path; r a number or one per point"""
    P=np.asarray(P,float); n=n or max(8,int(K.chord(P)[-1]/.02)); Q=K.cspline(P,n,closed) if len(P)>2 else np.linspace(P[0],P[1],2); R=np.interp(np.linspace(0,1,len(Q)),np.linspace(0,1,np.size(r)),np.atleast_1d(r)); T=np.gradient(Q,axis=0) if not closed else np.roll(Q,-1,0)-np.roll(Q,1,0); T/=np.linalg.norm(T,axis=1)[:,None]; u=np.cross(T[0],[0,1,0.01]); u/=np.linalg.norm(u); S=[]; a=np.linspace(0,2*np.pi,seg,endpoint=False)
    for q,t,rr in zip(Q,T,R): u=u-t*(u@t); u/=np.linalg.norm(u); v=np.cross(t,u); S.append(q+rr*(np.cos(a)[:,None]*u+squash*np.sin(a)[:,None]*v))
    S=np.array(S)
    if closed: V,F=grid(S,cu=True,cv=True); return obj(V,F,m,g,ang=180,**k)
    return loft(S,m,g,ang=60,**k)
def plate(C,t,m,g='body',plane='side',bevel=.002,seg=2,at=(0,0,0),rot=None,mir=False,ang=50):
    """a flat piece with holes: first outline is the edge, the rest are holes. plane side: (z,y), front: (x,y), top: (x,z). thickness t"""
    if g in('side','front','top'): plane,g=g,'body'
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=max(0,t/2-bevel); cu.bevel_depth=bevel; cu.bevel_resolution=seg-1; cu.offset=-bevel
    for P in C:
        P=np.asarray(P,float); a=((P[:,0]*np.roll(P[:,1],-1)-np.roll(P[:,0],-1)*P[:,1]).sum()); s=cu.splines.new('POLY'); s.points.add(len(P)-1); s.use_cyclic_u=True
        for q,p in zip(s.points,P): q.co=(p[0],p[1],0,1)
    o=bpy.data.objects.new('c',cu); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    V=np.array([v.co for v in me.vertices]); F=[tuple(p.vertices) for p in me.polygons]; X={'side':lambda v:np.c_[v[:,2],v[:,1],v[:,0]],'front':lambda v:np.c_[v[:,0],v[:,1],v[:,2]],'top':lambda v:np.c_[v[:,0],v[:,2],v[:,1]]}[plane](V); return obj(X,F,m,g,at=at,rot=rot,mir=mir,ang=ang)
def aim(o,at,d,up=(0,1,0)):
    """turns a piece made along +x to point along d"""
    x=Vec(d).normalized(); u=Vec(up); z=x.cross(u).normalized(); y=z.cross(x); m=Matrix((x,y,z)).transposed().to_4x4(); m.translation=Vec(at); o.matrix_local=m; return o
LAST=[None]
class Skin:
    """a finished skin to throw things at"""
    def __init__(s,out):
        LAST[0]=s; L=[K.mirror(v) for v in out.values()]; V,N,F=K.join(L); s.t=BVHTree.FromPolygons([Vec(v) for v in V],[tuple(map(int,f)) for f in F])
    def hit(s,p,view):
        a,b=p; o,d={'side':((3,b,a),(-1,0,0)),'left':((-3,b,a),(1,0,0)),'top':((b,3,a),(0,-1,0)),'front':((a,b,-4),(0,0,1)),'rear':((a,b,4),(0,0,-1))}[view]; h=s.t.ray_cast(Vec(o),Vec(d)); 
        if h[0] is None: return None
        n=np.array(h[1]); n=n if n@np.array(d)<0 else -n; return np.array(h[0]),n
FONT={}
def text(s,size,m,sk=None,at=(0,0),view='side',rot=0,g='body',font='/System/Library/Fonts/Supplemental/Arial Bold.ttf',up=.0008,width=1.,sheer=0,mir=False,put=None,sub=.02):
    """lettering laid on the skin (or mapped by put(u,v)->point,normal)"""
    f=FONT.get(font) or bpy.data.fonts.load(font); FONT[font]=f
    try: f.name
    except ReferenceError: f=FONT[font]=bpy.data.fonts.load(font)
    cu=bpy.data.curves.new('t','FONT'); cu.body=s; cu.size=size/.716; cu.font=f; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.resolution_u=5; cu.shear=sheer; o=bpy.data.objects.new('t',cu); bpy.context.scene.collection.objects.link(o); me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    b=bmesh.new(); b.from_mesh(me); bmesh.ops.triangulate(b,faces=b.faces)
    for _ in range(4):
        e=[q for q in b.edges if q.calc_length()>sub]
        if not e: break
        bmesh.ops.subdivide_edges(b,edges=e,cuts=1); bmesh.ops.triangulate(b,faces=b.faces)
    b.verts.ensure_lookup_table(); W=np.array([v.co[:2] for v in b.verts]); F=np.array([[v.index for v in q.verts] for q in b.faces]); b.free(); c,q=math.cos(math.radians(rot)),math.sin(math.radians(rot)); u,v=W[:,0]*width*c-W[:,1]*q,W[:,0]*width*q+W[:,1]*c; fl={'side':-1,'left':1,'front':-1,'rear':1,'top':1}[view]; V=[];N=[]
    for a,h in zip(u,v):
        r=put(a,h) if put else sk.hit((at[0]+fl*a,at[1]+h) if view!='top' else (at[0]-h,at[1]+a),view)
        if r is None: r=(V[-1] if V else np.zeros(3),N[-1] if N else np.array([0,1,0])); V.append(r[0]);N.append(r[1]); continue
        V.append(r[0]+r[1]*up); N.append(r[1])
    V=np.array(V);N=np.array(N); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); k=(fn*N[F[:,0]]).sum(1)<0; F[k]=F[k][:,::-1]; return obj(V,F,m,g,N=N,mir=mir)
# ---- running gear. wheels lie on the x axis, outside face at +x
def tyre(g,R,rim,w,tread='sport',letters=('SPORT CUP','265/35 ZR20'),bulge=1.0):
    W=w/2; h=R-rim; s=.004; side=[(rim-.004,-W*.80),(rim+.004,-W*.90),(rim+h*.10,-W*.955),(rim+h*.16,-W*.985),(rim+h*.2,-W*.965),(rim+h*.45,-W*1.0*bulge),(rim+h*.7,-W*.985*bulge),(R-h*.12-.006,-W*.93),(R-.008,-W*.86),(R-.0022,-W*.77)]
    gr=dict(sport=[-.5,-.17,.17,.5],slick=[],road=[-.55,-.2,.2,.55],old=[-.6,-.35,-.12,.12,.35,.6])[tread]; T=[]; gw=.0045 if tread!='old' else .0032
    for q in gr: c=q*W; T+=[(R,c-gw-.001),(R-.0012,c-gw),(R-.0072,c-gw*.8),(R-.0072,c+gw*.8),(R-.0012,c+gw),(R,c+gw+.001)]
    pf=side+T+[(a,-b) for a,b in side[::-1]]; lathe(pf,'tyre',g,seg=112,ang=50)
    if tread in('sport','road','old'):   # sipes: short dark cuts across the shoulders
        V=[];F=[]; n=dict(sport=44,road=60,old=72)[tread]
        for sgn in(-1,1):
            for i in range(n):
                a=i/n*2*np.pi+(.03 if sgn>0 else 0); q=[]
                for t in np.linspace(0,1,5):
                    x=sgn*W*(.52+.34*t); r=R+.0004 if t<.72 else R+.0006-.0075*((t-.72)/.28)**1.6; an=a+t*.055; d=.0016/R; q.append([(x,r*np.cos(an-d),r*np.sin(an-d)),(x,r*np.cos(an+d),r*np.sin(an+d))])
                for j in range(4): k=len(V); V+=[*q[j],*q[j+1]]; F.append((k,k+1,k+3,k+2))
        obj(V,F,'hole',g,clean=False)
    if letters:
        rr=rim+h*.60
        for i,t in enumerate(letters):
            a0=math.pi*i
            def put(u,v,a0=a0): r=rr+v; a=a0+u/rr; x=W*bulge*(1.0-.55*((r-(rim+h*.55))/h)**2); return np.array([x,r*math.cos(a),-r*math.sin(a)]),np.array([1.,0,0])
            text(t,h*.24,'tyretext',g=g,put=put,up=.0006,view='rear')
def rim(g,r,w,m='satin',lip='alu',depth=.02,face=None,lipw=.012):
    """the barrel: r bead radius, face: how far in from the outer edge the spokes join"""
    W=w/2; lathe([(r+.007,W-.001),(r+.009,W-.004),(r+.004,W-.012),(r-.010,W-.020),(r-.017,W-.055),(r-.022,W*.2),(r-.030,-W*.35),(r-.016,-W+.03),(r-.004,-W+.012),(r+.008,-W+.003),(r+.008,-W),(r-.004,-W+.001),(r-.022,-W+.03),(r-.036,-W*.35),(r-.028,W*.2),(r-.024,W-.055),(r-.016,W-.018),(r-.006,W-.004),(r+.002,W),(r+.007,W-.001)],m,g,seg=96,ang=30)
    if lip: lathe([(r+.0072,W+.0004),(r+.001,W+.0012),(r-lipw,W-.0035),(r-lipw-.004,W-.012)],lip,g,seg=96,ang=60)
def spokes(g,n,prof,m,twin=0,pockets=0,bevel=.0035,seg=2,phase=0,skew=0,ang=30):
    """prof: [(radius, half width, front x, thickness[, sideways offset])...]. twin: degrees between the two of a pair"""
    P=np.array([p if len(p)>4 else (*p,0) for p in prof],float); q=np.linspace(0,1,14); c=np.linspace(0,1,len(P)); Q=np.stack([K.pchip(c,P[:,j],q) for j in range(5)],1)
    for i in range(n):
        for tw in ((-1,1) if twin else (0,)):
            a=2*np.pi*i/n+phase+tw*math.radians(twin)/2; S=[]
            for (r,h,x,t,o),u in zip(Q,q):
                o=o*(tw or 1)+skew*u; pts=[(-h*.72,x),(h*.72,x),(h,x-t*.35),(h*.78,x-t),(-h*.78,x-t),(-h,x-t*.35)]; b=[]
                for y,xx in pts: y=y+o; b.append((xx,r*math.cos(a)-y*math.sin(a),r*math.sin(a)+y*math.cos(a)))
                S.append(b)
            loft(S,m,g,bevel=bevel,seg=seg,ang=ang)
def disc(g,r,x,m='disc',hat=.09,holes=True,t=.034,hatm='gun'):
    lathe([(hat+.012,x),(r-.001,x),(r,x-.001),(r,x-t*.36),(r-.012,x-t*.36),(r-.012,x-t*.64),(r,x-t*.64),(r,x-t+.001),(r-.001,x-t),(hat+.012,x-t)],m,g,seg=72,ang=30); lathe([(.0,x+.032),(hat-.012,x+.032),(hat,x+.026),(hat+.004,x+.002),(hat+.014,x+.001)],hatm,g,seg=48,ang=30)
    if holes:
        V=[];F=[]
        for i in range(36):
            for j in range(3): a=2*np.pi*(i+j*.33)/36; rr=hat+.03+(r-hat-.045)*(j/2); k=len(V); V+=[(x+.0006,rr*math.cos(a)+.0042*math.cos(b),rr*math.sin(a)+.0042*math.sin(b)) for b in np.linspace(0,2*np.pi,7)[:-1]]; F.append(tuple(range(k,k+6)))
        obj(V,F,'hole',g,clean=False)
def caliper(g,r,x,m='calY',a=0,span=62,w=.125,h=.072,name=None):
    """hugs the disc's edge at angle a (degrees, 0 = up, towards the back positive)"""
    S=[]; A=np.radians(np.linspace(a-span/2,a+span/2,15))
    for i,t in enumerate(A):
        e=min(1,.55+min(i,14-i)*.22); ri,ro=r-h*.92,r+.026*e; x0,x1=x-.017-w/2*e,x-.017+w/2*e; b=.012; p=[(ri,x0+b),(ri,x1-b*1.6),(ri+b,x1),(ro-b*1.8,x1),(ro,x1-b*2),(ro,x0+b*2),(ro-b*1.8,x0),(ri+b,x0)]; S.append([(xx,rr*math.cos(t),rr*math.sin(t)) for rr,xx in p])
    loft(S,m,g,bevel=.0025,ang=25)
    if name:
        rr=r-h*.36
        def put(u,v): th=math.radians(a)-u/rr; q=rr+v; return np.array([x-.017+w/2,q*math.cos(th),q*math.sin(th)]),np.array([1.,0,0])
        text(name,.017,'white' if m!='calY' else 'num',g=g,put=put,up=.0012,view='rear')
def lugs(g,n,rc,x,r=.0105,m='steel'):
    for i in range(n): a=2*np.pi*i/n+math.pi/n; lathe([(0,.016),(r*.72,.016),(r,.012),(r*1.05,-.006)],m,g,seg=6,ang=20,at=(x,rc*math.cos(a),rc*math.sin(a)))
def centrelock(g,x,m='red',r=.036):
    lathe([(0,x+.012),(r*.45,x+.012),(r*.5,x+.016),(r*.62,x+.016),(r*.68,x+.02),(r*.95,x+.02),(r,x+.014),(r*1.18,x+.004),(r*1.25,x-.02)],m,g,seg=48,ang=25); lathe([(0,x+.0135),(r*.42,x+.0135),(r*.46,x+.011)],'black',g,seg=24)
    for i in range(6): a=i*math.pi/3; box((.012,r*.32,r*.22),m,g,at=(x+.016,r*.83*math.cos(a),r*.83*math.sin(a)),rot=(math.degrees(a),0,0),bevel=.0015)
# ---- cabin
def seat(at,m='alcan',m2='leather',shell='carbon',g='body',h=.86,w=.52,rake=14,harness='belt',bucket=True,mir=False):
    """a bucket seat; at: hip point on the floor (x,y,z)"""
    q=math.radians(rake); n=17; S=[]; Y=[0,.03,.12,.25,.38,.50,.60,.68,.76,.82,.86]; hw=[.40,.46,.50,.50,.52,.54,.52,.36,.29,.27,.20]; wing=[.05,.09,.12,.13,.13,.14,.10,.035,.045,.05,.02]
    t=np.linspace(-1,1,n)
    for y,a,b in zip(Y,hw,wing): y*=h/.86; a*=w/.52/2; S.append([(at[0]+a*u,at[1]+.13+y*math.cos(q)+.0,at[2]+.16+y*math.sin(q)-b*abs(u)**3.2) for u in t])
    loft(S,m,g,closed=False,caps=False,sub=1,solid=.045,mir=mir); S2=[]
    for z,yy,a,b in[(-.36,.185,.22,.035),(-.33,.205,.24,.05),(-.2,.17,.25,.09),(-.05,.135,.25,.10),(.1,.12,.25,.11),(.2,.15,.24,.12)]: S2.append([(at[0]+a*w/.52*u,at[1]+yy+b*abs(u)**3,at[2]+z) for u in t])
    loft(S2,m2,g,closed=False,caps=False,sub=1,solid=.06,mir=mir)
    if shell:
        B=[[(p[0]*1.0+(p[0]-at[0])*.06,p[1]-.0,p[2]+.040) for p in s] for s in S[:7]]; loft(B,shell,g,closed=False,caps=False,sub=1,solid=.012,mir=mir)
    if harness:
        for sx in(-.085,.085): tube([(at[0]+sx*.9,at[1]+.13+.66*h/.86*math.cos(q),at[2]+.17+.66*math.sin(q)),(at[0]+sx,at[1]+.42,at[2]+.13),(at[0]+sx*.7,at[1]+.26,at[2]+.02)],.024,harness,g,seg=6,squash=.12,mir=mir)
def wheel(at,r=.18,m='alcan',tilt=22,g='sw',sp=3,hub='black',flat=.0,badge=None,thick=.0165,mark='calY',spoke='satin'):
    c=np.array(at,float); q=math.radians(tilt); U=np.array([0,math.cos(q),-math.sin(q)]); X=np.array([1.,0,0]); A=np.cross(X,U); SW[:]=[c.tolist(),A.tolist()]; RIM[0]=r
    def p(a,rr,d=0): y=math.cos(a)*rr; y=max(y,-r*(1-flat)); return c+X*math.sin(a)*rr+U*y-A*-d
    tube([p(a,r) for a in np.linspace(0,2*np.pi,36,endpoint=False)],thick,m,g,n=72,closed=True)
    if mark: tube([p(a,r) for a in np.linspace(-.06,.06,5)],thick*1.04,mark,g,n=6)
    for i in range(sp):
        a={3:[math.pi/2,-math.pi/2,math.pi],4:[1.2,-1.2,2.2,-2.2],2:[math.pi/2,-math.pi/2]}[sp][i]; tube([p(a,.03,-.02),p(a,r*.6,-.012),p(a,r*.98)],[.026,.017,.013],spoke,g,squash=.4,n=8)
    b=lathe([(0,.018),(r*.22,.018),(r*.30,.010),(r*.32,-.02),(r*.25,-.03)],hub,g,seg=32,ang=40); b.matrix_local=Matrix.Translation(Vec(c))@Matrix([[*map(float,(A[0],X[0],U[0]))],[*map(float,(A[1],X[1],U[1]))],[*map(float,(A[2],X[2],U[2]))]]).to_4x4(); tube([c-A*.0,c+A*-.0+np.array([0,-.10,-.28])],.028,'black')
def gauge(at,r,tilt=20,marks=11,a=.35,red=0,g='body',bez='gloss',face='gauge',dig=True,role=None,top=8,step=1,nums=True,unit=''):
    """a round instrument facing back"""
    q=math.radians(tilt); U=np.array([0,math.cos(q),math.sin(q)*-1]); X=np.array([1.,0,0]); Nn=np.array([0,math.sin(q),math.cos(q)]); c=np.array(at,float); P=lambda x,y,d=0:c+X*x+U*y+Nn*d
    th=np.linspace(0,2*np.pi,40,endpoint=False); obj([P(r*math.cos(t),r*math.sin(t)) for t in th],[tuple(range(40))],face,g); tube([P(r*math.cos(t),r*math.sin(t),.004) for t in th],r*.05,bez,g,n=48,closed=True)
    if role:
        marks=int(round(top/step))+1; GAUGES.append(dict(p=c.tolist(),u=U.tolist(),n=Nn.tolist(),r=r,role=role,top=top))
        pt=lambda w,s,x0,y0,h: label(w,h,lambda u,v:P(x0+u,y0+v,.0012),'dial',g)
        if nums:
            for i in range(marks):
                t=math.radians(225-270*i/(marks-1)); pt('%g'%(i*step),0,r*.60*math.cos(t),r*.60*math.sin(t),r*(.20 if marks<12 else .16))
        if unit: pt(unit,0,0,-r*.34,r*.13)
    V=[];F=[]
    for i in range(marks*2-1):
        t=math.radians(225-270*i/(marks*2-2)); L=.80 if i%2==0 else .87; w=.018 if i%2==0 else .010; d=np.array([math.cos(t),math.sin(t)]); e=np.array([-d[1],d[0]]); k=len(V)
        for l,s in((L,-1),(L,1),(.95,1),(.95,-1)): z=d*r*l+e*s*r*w; V.append(P(z[0],z[1],.001))
        F.append((k,k+1,k+2,k+3))
    obj(V,F,'dial',g,clean=False)
    if role: return
    t=math.radians(225-270*a); d=np.array([math.cos(t),math.sin(t)]); e=np.array([-d[1],d[0]])*r*.022; z=d*r*.82; obj([P(*(-d*r*.15+e),.003),P(*(-d*r*.15-e),.003),P(*(z-e*.4),.003),P(*(z+e*.4),.003)],[(0,1,2,3)],'needle',g,clean=False)
def label(w,h,put,m,g='body',font='/System/Library/Fonts/Supplemental/Arial Bold.ttf'):
    """flat lettering, centred, put(u,v) gives the place"""
    cu=bpy.data.curves.new('t','FONT'); cu.body=w; cu.font=bpy.data.fonts.load(font,check_existing=True); cu.size=h/.72; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.resolution_u=2; o=bpy.data.objects.new('t',cu); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    return obj([put(v.co[0],v.co[1]) for v in me.vertices],[tuple(p.vertices) for p in me.polygons],m,g,clean=False)
def display(at,w,h,tilt,kind='dash'):
    """a screen the game draws on"""
    q=math.radians(tilt); U=[0,math.cos(q),-math.sin(q)]; N=[0,math.sin(q),math.cos(q)]; DISP.append(dict(p=(np.array(at,float)+np.array(N)*.001).tolist(),u=U,n=N,w=w,h=h,kind=kind))
# ---- pictures and handing over
def studio(hdr,res=(1280,720),samples=40):
    s=bpy.context.scene; s.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',d.type=='METAL') for d in p.devices]; s.cycles.device='GPU'; s.cycles.samples=samples; s.cycles.use_denoising=True; s.cycles.max_bounces=8; s.cycles.transparent_max_bounces=16; s.render.resolution_x,s.render.resolution_y=res; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; e=w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(hdr); w.node_tree.links.new(e.outputs[0],w.node_tree.nodes['Background'].inputs[0]); w.node_tree.nodes['Background'].inputs[1].default_value=.9
    me=bpy.data.meshes.new('fl'); me.from_pydata([(-40,-40,0),(40,-40,0),(40,40,0),(-40,40,0)],[],[(0,1,2,3)]); m=bpy.data.materials.new('floor'); m.use_nodes=True; b=next(q for q in m.node_tree.nodes if q.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(.16,.16,.16,1); b.inputs['Roughness'].default_value=.7; me.materials.append(m); o=bpy.data.objects.new('fl',me); s.collection.objects.link(o)
def shot(path,eye,to,lens=50):
    s=bpy.context.scene; c=bpy.data.cameras.new('c'); c.lens=lens; c.clip_start=.02; o=bpy.data.objects.new('c',c); s.collection.objects.link(o); f=lambda p:Vec((p[0],-p[2],p[1])); o.location=f(eye); o.rotation_euler=(f(to)-f(eye)).to_track_quat('-Z','Y').to_euler(); s.camera=o; s.render.filepath=path; s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=92; bpy.ops.render.render(write_still=True)
def show_all(W):
    """for the pictures only: wheels put on all four corners, right-hand pieces mirrored"""
    for o in list(OBJ):
        g=o['g']; 
        if g in('skin1','skin2'): o.hide_render=True
        if g in('wf','wr','hf','hr'):
            for sx in(1,-1):
                q=o.copy() if sx<0 else o; 
                if sx<0: bpy.context.scene.collection.objects.link(q)
                x,y,z=W[g[1]]; q.matrix_local=Matrix.Translation((sx*x,y,z))@Matrix.Diagonal((sx,1,1,1))@o.get('m0',None) if False else Matrix.Translation((sx*x,y,z))@Matrix.Diagonal((sx,1,1,1))@Matrix(MW[o.name])
        elif o['mir']: q=o.copy(); bpy.context.scene.collection.objects.link(q); q.matrix_local=Matrix.Diagonal((-1,1,1,1))@o.matrix_local
MW={}
def export(path,info):
    """every piece as plain triangles: position, normal, colour, kind"""
    wz=WARP[0] or (lambda z:z); mv=lambda p:[p[0],p[1]-DROP[0],float(wz(np.array([p[2]]))[0])]
    info.update(gauges=[dict(a,p=mv(a['p'])) for a in GAUGES],disp=[dict(a,p=mv(a['p'])) for a in DISP],mirrors=[mv(a) for a in MIRR],lever=mv(LEVER[0]) if LEVER else None,rim=RIM[0])
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); G={}
    for o in OBJ:
        MW[o.name]=[list(r) for r in o.matrix_local]; e=o.evaluated_get(dg); me=e.to_mesh(); me.calc_loop_triangles(); n=len(me.loop_triangles)
        if not n: continue
        V=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',V); V=V.reshape(-1,3); L=np.empty(n*3,'i4'); me.loop_triangles.foreach_get('loops',L); vi=np.empty(len(me.loops),'i4'); me.loops.foreach_get('vertex_index',vi); cn=np.empty(len(me.loops)*3,'f4'); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3); mi=np.empty(n,'i4'); me.loop_triangles.foreach_get('material_index',mi); M=np.array(o.matrix_local); P=V[vi[L]]@M[:3,:3].T+M[:3,3]; N=cn[L]@np.linalg.inv(M[:3,:3]); N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
        for k in np.unique(mi):
            nm=o.material_slots[k].material.name if len(o.material_slots) else 'black'; s=np.repeat(mi==k,3); p,q=P[s],N[s]; p=p-np.array([0,DROP[0] if o['g'] in('body','sw','skin0') else 0,0],'f4'); 
            if WARP[0] and o['g'] in('body','sw','skin0','skin1','skin2'): p=np.c_[p[:,:2],wz(p[:,2])]
            G.setdefault((o['g'],nm),[]).append((p,q))
            if o['mir']: p=p.reshape(-1,3,3)[:,::-1].reshape(-1,3)*[-1,1,1]; q=q.reshape(-1,3,3)[:,::-1].reshape(-1,3)*[-1,1,1]; G[(o['g'],nm)].append((p,q))
        e.to_mesh_clear()
    for g,L in RAW.items():
        for m,(v,n,f) in L.items(): v=np.c_[v[:,:2],wz(v[:,2])] if WARP[0] else v; G[(g,m)]=[((v-np.array([0,DROP[0],0]))[f].reshape(-1,3),n[f].reshape(-1,3))]
    if SW: info['sw']=[mv(SW[0]),SW[1]]
    A={}; J=[]
    for i,((g,m),L) in enumerate(G.items()): A[f'v{i}']=np.concatenate([a for a,_ in L]).astype('f4'); A[f'n{i}']=np.concatenate([b for _,b in L]).astype('f4'); J.append((g,m,*MATS[m])); 
    A['j']=np.array(json.dumps(dict(parts=J,info=info))); np.savez(path,**A); return sum(len(A[f'v{i}'])//3 for i in range(len(J)))
