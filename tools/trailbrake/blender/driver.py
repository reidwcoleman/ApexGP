"""the driver: helmet, suit, belts, and arms in pieces the game can bend. blender -b -P driver.py -- [shots] -> assets-src/trailbrake/build/driver.npz
Pieces sit on their own origins. head: at the eyes, facing -z. torso: at the middle of the shoulders. ua, fa: along +x from the joint. hand: the right one, holding a rim that runs up y, x away from the wheel's middle, z towards the driver.
thigh, shin: along +x from the joint. The left side is the right one mirrored."""
import sys,os,math; H=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[H,H+'/cars']
import bpy,bmesh,numpy as np,carkit as K,parts as P
UA,FA,TH,SH=.285,.262,.43,.42
P.MATS.update({'suit':('suit',(.10,.12,.20),.82,0),'suit2':('suit2',(.8,.8,.8),.8,0),'glove':('solid',(.17,.17,.178),.62,0),'grip':('solid',(.62,.10,.08),.92,0),'helm':('helm',(.9,.9,.9),.16,0),'visor':('glassd',(.02,.02,.022),.04,0),'pad':('solid',(.10,.10,.105),.95,0),'seam':('solid',(.42,.42,.43),.80,0),'boot':('solid',(.10,.10,.105),.7,0)})
P.start(); W=np.array; ONLY=os.environ.get('SIM')
def blob(parts,m,g,voxel=.0025,smooth=5,faces=6000,wr=None,push=None):
    """balls and sausages melted together into one skin: parts are (points, radii)"""
    bm=bmesh.new()
    for pts,rad in parts:
        pts=np.atleast_2d(W(pts,float)); rad=np.broadcast_to(np.asarray(rad,float),(len(pts),)); n=max(2,int(np.linalg.norm(np.diff(pts,axis=0),axis=1).sum()/(rad.min()*.35))+2) if len(pts)>1 else 1
        if len(pts)>1: t=np.linspace(0,len(pts)-1,n); Q=np.stack([np.interp(t,range(len(pts)),pts[:,k]) for k in range(3)],1); Rr=np.interp(t,range(len(pts)),rad)
        else: Q,Rr=pts,rad
        for q,r in zip(Q,Rr): bmesh.ops.create_icosphere(bm,subdivisions=2,radius=float(r),matrix=P.Matrix.Translation(P.Vec(q)))
    me=bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('b',me); bpy.context.scene.collection.objects.link(o)
    a=o.modifiers.new('r','REMESH'); a.mode='VOXEL'; a.voxel_size=voxel; b=o.modifiers.new('s','SMOOTH'); b.iterations=smooth; b.factor=.6; d=o.modifiers.new('d','DECIMATE'); dg=bpy.context.evaluated_depsgraph_get(); n=len(o.evaluated_get(dg).to_mesh().polygons)*2; d.ratio=min(1,faces/max(n,1)); dg=bpy.context.evaluated_depsgraph_get(); q=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); V=W([v.co for v in q.vertices]); F=[tuple(p.vertices) for p in q.polygons]
    if push is not None: V=V+W([v.normal for v in q.vertices])*push(V)[:,None]
    if wr is not None: V=wr(V)
    return P.obj(V,F,m,g,ang=180,clean=False)
def sleeve(prof,m,g,seed,amp=.0032,n=70,k=44,flat=1.,bend=None):
    """a cloth tube along +x: prof (x, radius); folds bunch where bend says"""
    rng=np.random.default_rng(seed); x=np.linspace(prof[0][0],prof[-1][0],n); r=K.pchip(W([p[0] for p in prof]),W([[p[1]] for p in prof]),x)[:,0]; a=np.linspace(0,2*np.pi,k,endpoint=False); fo=np.zeros((n,k)); L=prof[-1][0]-prof[0][0]
    for _ in range(26):
        c,ph,w,s,tw=rng.uniform(prof[0][0],prof[-1][0]),rng.uniform(0,6.28),rng.uniform(.006,.016),rng.uniform(.4,1),rng.uniform(-.02,.02)
        d=(x[:,None]-c-tw*np.cos(a-ph)[None]*1.6)/w; fo+=s*np.exp(-d*d)*(.35+.65*np.clip(np.cos(a-ph),0,1))[None]
    if bend is not None: fo*=np.array([bend(q) for q in x])[:,None]
    R=r[:,None]+fo*amp-amp*.6; S=[np.c_[np.full(k,x[i]),R[i]*np.sin(a)*flat,R[i]*np.cos(a)] for i in range(n)]; return P.loft(S,m,g,caps=True,ang=180)
def cloth(prof,m,g,seed,slack=.16,n=96,k=72,loose=.006,frames=40,bunch=0.):
    """a real sleeve: a tube of cloth cut too long for the arm in it, pushed together until it folds by itself. prof (x, radius) is the arm; bunch>0 gathers the slack at the far end, <0 at the near one"""
    import hashlib; key=hashlib.md5(repr((prof,seed,slack,n,k,loose,frames,3)).encode()).hexdigest()[:10]; fn=os.path.join(H,'../../../assets-src/trailbrake/build/cloth_%s_%s.npz'%(g,key))   # simulated once, then kept
    if ONLY and ONLY!=g: return
    if os.path.exists(fn): q=np.load(fn); return P.obj(q['V'],[tuple(f) for f in q['F'].tolist()],m,g,ang=180,clean=False)
    rng=np.random.default_rng(seed); x0,x1=prof[0][0],prof[-1][0]; L=x1-x0; xs=W([p[0] for p in prof]); rs=W([p[1] for p in prof]); a=np.linspace(0,2*np.pi,k,endpoint=False); Lc=L*(1+slack); u=np.linspace(0,1,n); mid=(x0+x1)/2; f=lambda x:np.interp(x,xs,rs)
    X=mid+(u-.5)*Lc; rr=f(x0+u*L)+loose*np.clip(np.minimum(u,1-u)*9,0,1); ns=sum(rng.uniform(.3,1)*np.sin(np.outer(u*rng.uniform(4,11)*6.28,np.ones(k))+rng.integers(1,4)*a[None]+rng.uniform(0,6.28)) for _ in range(9))*.00045; R=rr[:,None]+ns
    V=np.stack([np.repeat(X[:,None],k,1),R*np.sin(a),R*np.cos(a)],-1).reshape(-1,3); Fq=[(i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k,(i+1)*k+j) for i in range(n-1) for j in range(k)]
    me=bpy.data.meshes.new('c'); me.from_pydata(V.tolist(),[],Fq); o=bpy.data.objects.new('c',me); sc=bpy.context.scene; sc.collection.objects.link(o); v=o.vertex_groups.new(name='pin'); v.add(list(range(2*k))+list(range((n-2)*k,n*k)),1.,'REPLACE')
    o.shape_key_add(name='b'); q=o.shape_key_add(name='in'); T=V.copy(); T[:,0]=mid+(np.repeat(u,k)-.5)*L; 
    for i,c in enumerate(T): q.data[i].co=c
    sc.frame_start=1; sc.frame_end=frames; q.value=0; q.keyframe_insert('value',frame=1); q.value=1; q.keyframe_insert('value',frame=int(frames*.7))
    A=np.linspace(x0-.03,x1+.03,40); arm=[np.c_[np.full(28,x),(f(x)-.0035)*np.sin(np.linspace(0,6.2832,28,endpoint=False)),(f(x)-.0035)*np.cos(np.linspace(0,6.2832,28,endpoint=False))] for x in A]; am=bpy.data.meshes.new('a'); am.from_pydata(np.concatenate(arm).tolist(),[],[(i*28+(j+1)%28,i*28+j,(i+1)*28+j,(i+1)*28+(j+1)%28) for i in range(39) for j in range(28)]); ao=bpy.data.objects.new('a',am); sc.collection.objects.link(ao); am.update(); am.flip_normals() if am.polygons[0].normal.dot(am.polygons[0].center-P.Vec((am.polygons[0].center.x,0,0)))<0 else None; ao.modifiers.new('k','COLLISION'); ao.collision.thickness_outer=.002; ao.collision.cloth_friction=9
    d=o.modifiers.new('cl','CLOTH'); t=d.settings; t.quality=5; t.mass=.22; t.tension_stiffness=t.compression_stiffness=26; t.shear_stiffness=7; t.bending_stiffness=.10; t.tension_damping=t.compression_damping=8; t.bending_damping=.6; t.vertex_group_mass='pin'; t.pin_stiffness=1; t.effector_weights.gravity=.12; d.collision_settings.distance_min=.0016; d.collision_settings.use_self_collision=True; d.collision_settings.self_distance_min=.0018; d.collision_settings.collision_quality=2; d.point_cache.frame_start=1; d.point_cache.frame_end=frames
    for fr in range(1,frames+1): sc.frame_set(fr)
    sb=o.modifiers.new('s','SUBSURF'); sb.levels=1; q=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V=W([v.co for v in q.vertices]); F2=[tuple(p.vertices) for p in q.polygons]; bpy.data.objects.remove(o); bpy.data.objects.remove(ao); r0=np.hypot(V[:,1],V[:,2]); print('  cloth',g,len(V),'radius %.4f..%.4f'%(r0.min(),r0.max()),'folds %.1f mm'%(1000*(r0-np.interp(V[:,0],xs,rs)).std()))
    assert r0.max()<rs.max()+.035 and np.isfinite(V).all(); np.savez(fn,V=V.astype('f4'),F=W(F2)); return P.obj(V,F2,m,g,ang=180,clean=False)
# sleeves
near=lambda c,w:(lambda x:.35+1.0*math.exp(-((x-c)/w)**2))
cloth([(-.014,.047),(.02,.0495),(.07,.0480),(.14,.0430),(.21,.0375),(.255,.0350),(.268,.0345)],'suit','fa',3,.17)
cloth([(-.02,.060),(.03,.063),(.09,.0595),(.17,.054),(.25,.050),(.299,.0475)],'suit','ua',5,.15); P.plate([K.rounded([(.060,-.026),(.060,.026),(.120,.026),(.120,-.026)],.005)],.002,'suit2','ua',at=(0,0,.0645),plane='front')
cloth([(-.03,.089),(.05,.091),(.18,.081),(.32,.069),(.44,.061)],'suit','thigh',7,.12,loose=.009); cloth([(-.02,.061),(.08,.059),(.20,.052),(.33,.041),(.40,.037)],'suit','shin',9,.15)
blob([([(.40,0,0),(.435,.010,0)],[.040,.042]),([(.440,.0,-.01),(.445,.06,-.012),(.448,.125,-.014)],[.043,.041,.034])],'boot','shin',.004,5,1500)
if ONLY: sys.exit()
# hand: a glove closed round a 33 mm rim
rk=.0165; f=[]
for i,(y,s) in enumerate(((.034,1.0),(.0125,1.06),(-.009,1.0),(-.029,.86))):
    q=[(58,.040),(28,.0365),(-10,.0335),(-55,.0315),(-100,.0300),(-145,.0290),(-185,.0285)]; q=q[:len(q)-(i==3)]; f.append(([(r*math.cos(math.radians(a)),y+.004*math.sin(math.radians(a)),r*math.sin(math.radians(a))) for a,r in q],[.0118*s,.0116*s,.0108*s,.0103*s,.0098*s,.0094*s,.0086*s][:len(q)]))
wrist=W([.046,-.046,.098]); palm=[([(.040*math.cos(1.0),y,.040*math.sin(1.0)+.001),(.040,y*.55-.018,.060),wrist+[0,y*.30,0]],[.0135,.0165,.020]) for y in(.034,.0125,-.009,-.029)]
thumb=[([wrist+[-.010,.014,-.016],(.026,.012,.054),(.006,.034,.040),(-.008,.054,.031)],[.0165,.0165,.0128,.0098])]
def creases(V):
    """leather creased where the fingers bend, and soft rumples across the back of the hand"""
    a=np.degrees(np.arctan2(V[:,2],V[:,0])); rad=np.hypot(V[:,0],V[:,2]); out=np.clip((rad-.030)/.008,0,1); d=np.zeros(len(V))
    for j,(c,w) in enumerate(((44,3.0),(36,2.4),(-22,2.6),(-30,2.2),(-15,2.0),(-92,3.),(-101,2.6))): d-=.00105*np.exp(-((a-c-6*np.sin(V[:,1]*170+j))/w)**2)*out
    b=np.clip((V[:,2]-.045)/.02,0,1); q=V@W([[60,210,30],[-90,120,150],[180,40,-120]]).T; d+=b*(.0007*np.sin(q[:,0]*1.6+2*np.sin(q[:,1]*.7))+.0005*np.sin(q[:,1]*2.1+q[:,2]))
    return d
blob(f+palm+thumb,'glove','hand',.00125,5,15000,push=creases)
# the seams of a racing glove run along the outside of the fingers, over the knuckles and down the back
for i,(y,s) in enumerate(((.034,1.0),(.0125,1.06),(-.009,1.0),(-.029,.86))):
    for sg in(-1,1):
        Q=[(58,.040,.0118),(28,.0365,.0116),(-10,.0335,.0108),(-55,.0315,.0103),(-100,.0300,.0098),(-140,.0290,.0094)]; pt=[(( r+rr*s*.70)*math.cos(math.radians(a)),y+sg*rr*s*.60,(r+rr*s*.70)*math.sin(math.radians(a))) for a,r,rr in Q]; P.tube(pt,.00075,'seam','hand',seg=5,n=60)
blob([([(.040*math.cos(1.0)+.004,y,.040*math.sin(1.0)+.007),(.045,y*.7-.010,.056)],[.0106,.0092]) for y in(.034,.0125,-.009,-.029)],'pad','hand',.0018,5,2200)   # padded backs of the knuckles
P.lathe([(.0,-.004),(.031,-.004),(.0350,.002),(.0362,.010),(.0360,.022),(.034,.026),(.028,.027)],'glove','hand',seg=40).matrix_local=P.Matrix.Translation(P.Vec(wrist))@P.Vec((1,0,0)).rotation_difference(P.Vec((.36,-.44,.82))).to_matrix().to_4x4()
P.lathe([(.0355,.006),(.0378,.008),(.0378,.018),(.0355,.020)],'suit2','hand',seg=40).matrix_local=P.Matrix.Translation(P.Vec(wrist))@P.Vec((1,0,0)).rotation_difference(P.Vec((.36,-.44,.82))).to_matrix().to_4x4()
blob([(wrist+[.004,-.005,.010],.0365)],'suit','hand',.004,2,700)   # closes the glove whichever way the wrist bends
# torso: chest, shoulders, collar, belts
S=[]
for y,w,d,z in((-.52,.155,.110,.02),(-.44,.160,.118,.018),(-.34,.165,.122,.012),(-.24,.182,.128,.006),(-.14,.200,.130,.004),(-.06,.198,.118,.008),(-.01,.165,.098,.014),(.030,.110,.080,.018),(.060,.074,.068,.014),(.085,.066,.063,.010)):
    o=K.oval(0,0,w,d,0,2.5,56); S.append(np.c_[o[:,0],np.full(56,y),o[:,1]+z])
P.loft(S,'suit','torso',ang=180); P.loft([np.c_[K.oval(0,0,w,d,0,2.2,48)[:,0],np.full(48,y),K.oval(0,0,w,d,0,2.2,48)[:,1]+.010] for y,w,d in((.055,.077,.071),(.062,.080,.074),(.098,.074,.069),(.102,.068,.063))],'suit2','torso',caps=False,ang=60)
for sx in(-1,1):
    blob([([(sx*.150,-.045,.010),(sx*.196,-.050,.010)],[.066,.064])],'suit','torso',.005,6,1200)
    q=[(sx*.072,.052,.105),(sx*.088,.040,.02),(sx*.092,.000,-.085),(sx*.088,-.10,-.128),(sx*.070,-.22,-.130),(sx*.045,-.36,-.118)]; P.tube(q,.026,'belt','torso',n=44,seg=8,squash=.10); P.box((.050,.034,.008),'steel','torso',at=(sx*.079,-.170,-.1335),bevel=.003)
P.lathe([(0,.016),(.026,.015),(.034,.009),(.036,-.004)],'steel','torso',at=(0,-.385,-.117),rot=(0,90,0),seg=28)
P.loft([[(sx*.105,.045,.075),(sx*.118,.020,.0),(sx*.108,-.045,-.090),(sx*.080,-.040,-.095),(sx*.082,.028,.0),(sx*.075,.055,.075)] for sx in(1,)],'dark','torso') if 0 else None
# head restraint collar behind the helmet
P.loft([[(r*math.sin(a),y,.012+r*.95*math.cos(a)) for r,y in((.100,.050),(.112,.056),(.112,.128),(.104,.134),(.099,.128))] for a in np.linspace(-1.35,1.35,25)],'carbon','torso',ang=40)
# helmet: half a shell, mirrored; the eye port is cut into it
n1,n2=150,96; ph=np.linspace(0,np.pi,n1); el=np.radians(np.linspace(-62,90,n2)); G=np.empty((n1,n2,3))
for i,a in enumerate(ph):
    ce,se=np.cos(el),np.sin(el); fr=max(0,math.cos(a)); chin=fr**1.6*np.exp(-((np.degrees(el)+34)/17)**2)*.026; A,B,C=.128,.142,.152
    G[i,:,0]=A*math.sin(a)*ce**.88; G[i,:,1]=B*np.sign(se)*np.abs(se)**.96+.012; G[i,:,2]=-(C*math.cos(a)*ce**.85*(1+.02*fr))-chin+.045
G[0,:,0]=G[-1,:,0]=0; G[:,-1,0]=0; m=K.Mesh(G); fz=lambda V:V[:,2]<.02
port=[(-.4,.047),(.098,.045),(.118,.028),(.122,.0),(.112,-.030),(.088,-.046),(-.4,-.052)]; q=K.rounded(port,[0,.02,.02,.02,.02,.02,0])
m.cut('gasket',K.rounded((np.array(port)-[0,0])*[1.045,1.13],[0,.02,.02,.02,.02,.02,0]),'front',fz,depth=.0025,mat='gloss',wall='gloss'); m.cut('visor',q,'front',fz,depth=-.0012,mat='visor',wall='gloss')
m.cut('band',K.rounded([(-.4,.083),(.0,.083),(.06,.079),(.4,.060),(.4,.046),(.06,.064),(0,.068),(-.4,.068)],0),'front',lambda V:V[:,1]>.03,depth=0.,mat='suit2'); m.cut('vent',K.rounded([(-.03,-.104),(.022,-.104),(.028,-.090),(-.03,-.090)],[0,.004,.004,0]),'front',fz,depth=.008,mat='black',wall='black')
for k,v in m.build().items(): q=K.mirror(v); P.obj(q[0],q[2],{'paint':'helm'}.get(k,k),'head',N=q[1])
P.lathe([(0,.006),(.012,.006),(.015,.002),(.016,-.004)],'gloss','head',at=(.126,.004,.022),seg=26,mir=True); P.loft([[(x,.128-x*x*2.2,.118),(x,.150-x*x*2.6,.172),(x,.146-x*x*2.6,.174),(x,.112-x*x*2.2,.128)] for x in np.linspace(-.062,.062,13)],'helm','head',ang=50)
P.loft([np.c_[K.oval(0,0,r,r*1.12,0,2,40)[:,0],np.full(40,y),K.oval(0,0,r,r*1.12,0,2,40)[:,1]+.030] for y,r in((-.150,.052),(-.115,.082),(-.095,.094))],'pad','head',ang=60)
info=dict(UA=UA,FA=FA,TH=TH,SH=SH,wrist=wrist.tolist(),wheel=[]); n=P.export(os.path.join(H,'../../../assets-src/trailbrake/build/driver.npz'),info); print('BUILT driver',n)
if '--' in sys.argv and len(sys.argv)>sys.argv.index('--')+1:
    off={'head':(0,.62,0),'torso':(0,.36,.05),'ua':(.45,.45,0),'fa':(.45,.25,0),'hand':(-.55,.45,-.2),'thigh':(.45,.9,0),'shin':(-1.0,.9,0)}
    for o in list(bpy.data.objects):
        if o.get('g') in off:
            k=6 if o['g']=='hand' and 0 else 1
            if o['mir']: q=o.copy(); bpy.context.scene.collection.objects.link(q); q.matrix_local=P.Matrix.Translation(off[o['g']])@P.Matrix.Diagonal((-1,1,1,1))@o.matrix_local
            o.matrix_local=P.Matrix.Translation(off[o['g']])@o.matrix_local
    P.tube([(-.55,.35,-.2),(-.55,.55,-.2)],.0165,'alcan'); P.studio(H+'/../../../assets-src/trailbrake/raw/ph/sky/kloofendal_48d_partly_cloudy_puresky.hdr',(760,520),14)
    P.shot('/tmp/r_drv_0.jpg',(.5,.75,-1.4),(0,.48,0),50); P.shot('/tmp/r_drv_1.jpg',(-.42,.58,.25),(-.53,.45,-.17),50); P.shot('/tmp/r_drv_2.jpg',(-.15,.55,-.55),(-.54,.44,-.17),60); P.shot('/tmp/r_drv_3.jpg',(1.0,.75,1.3),(.45,.5,0),45)
