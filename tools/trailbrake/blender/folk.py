"""The people on the banks: Reid's own sculpted human (~/Humans/out/human.glb) put into the poses people stand and sit in, dressed, and thinned to two levels of detail.
blender -b -P folk.py -> public/trailbrake/props/folk.bin.gz (same layout as props.bin.gz: folk0..5 near, folk0f..5f far, marshals, marshalsf)"""
import bpy,bmesh,json,gzip,struct,os,random,math,numpy as np; from mathutils import Vector as Vec,Matrix
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))); random.seed(7); W=np.array
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.expanduser('~/Humans/out/human.glb')); D=bpy.data; sc=bpy.context.scene; arm=[o for o in D.objects if o.type=='ARMATURE'][0]; arm.animation_data_clear()
K=['skin','hair','top','leg','calf','shoe','sleeve']; MT=[D.materials.new(k) for k in K]
def part(name,cls,keep=lambda c:True,puff=lambda c:0.):
    o=D.objects[name]; me=o.data; mw=o.matrix_world; me.materials.clear(); [me.materials.append(m) for m in MT]; b=bmesh.new(); b.from_mesh(me); b.normal_update(); C={f:mw@f.calc_center_median() for f in b.faces}
    for f in b.faces: f.material_index=K.index(cls(C[f]))
    mv=[(v,v.normal*puff(mw@v.co)) for v in b.verts]
    for v,d in mv: v.co+=d
    bmesh.ops.delete(b,geom=[f for f in b.faces if not keep(C[f])],context='FACES'); b.to_mesh(me); b.free(); return o
top=D.objects['Top']; zt=min((top.matrix_world@v.co).z for v in top.data.vertices)
hairy=lambda c:c.z>1.755-max(0,(c.y+.02))*1.35 and c.z>1.585 and not(abs(c.x)>.068 and c.z<1.70)
body=part('Body',lambda c:'hair' if hairy(c) else 'shoe' if c.z<.105 else 'calf' if c.z<.52 else 'leg' if c.z<1.0 and abs(c.x)<.24 else 'skin',lambda c:not(.99<c.z<1.44 and abs(c.x)<.165) and not(.68<c.z<1.0 and abs(c.x)<.21),lambda c:.016 if hairy(c) else .009 if c.z<.105 else .013 if c.z<.95 and abs(c.x)<.22 else 0.)
part('Top',lambda c:'top' if abs(c.x)<.21 else 'sleeve',puff=lambda c:.006+.017*max(0,min(1,(1.10-c.z)/.10)) if abs(c.x)<.21 else .008); part('Bottom',lambda c:'leg',puff=lambda c:.010)
for o in list(D.objects):
    if o.name not in('Body','Top','Bottom') and o!=arm: D.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT'); [D.objects[n].select_set(True) for n in('Body','Top','Bottom')]; bpy.context.view_layer.objects.active=D.objects['Body']; bpy.ops.object.join(); H=D.objects['Body']
if H.data.shape_keys: H.shape_key_clear()
def thin(o,n): d=o.modifiers.new('d','DECIMATE'); d.ratio=min(1,n/sum(len(p.vertices)-2 for p in o.data.polygons)); return d
LODS=(1700,320); HS=[]
for n in LODS:
    o=H.copy(); o.data=H.data.copy(); sc.collection.objects.link(o); d=thin(o,n); o.modifiers.move(len(o.modifiers)-1,0); bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d'); gi={g.index:g.name for g in o.vertex_groups}; hw=W([sum(g.weight*(1. if gi[g.group]=='head' else .55 if gi[g.group]=='neck' else 0) for g in v.groups) for v in o.data.vertices]); HS.append((o,np.clip(hw,0,1))); print('# base',len(o.data.polygons))
PB=arm.pose.bones; mw=arm.matrix_world.copy(); iw=mw.inverted()
def aim(b,ch,d):
    """turn a bone so that it points along d"""
    bpy.context.view_layer.update(); p=PB[b]; h=mw@p.head; q=(mw@PB[ch].head-h).rotation_difference(Vec(d)); p.matrix=iw@(Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h))@mw@p.matrix
def turn(b,ax,a): bpy.context.view_layer.update(); p=PB[b]; h=mw@p.head; p.matrix=iw@(Matrix.Translation(h)@Matrix.Rotation(a,4,ax)@Matrix.Translation(-h))@mw@p.matrix
def arms(l,r):
    for s,(u,f) in(('_L',l),('_R',r)):
        k=1 if s=='_L' else -1; aim('upperarm'+s,'forearm'+s,(u[0]*k,u[1],u[2])); aim('forearm'+s,'hand'+s,(f[0]*k,f[1],f[2]))
DOWN=((.16,.03,-1),(.10,-.22,-1)); POSE=dict(
 loose=(DOWN,DOWN),folded=(((.30,-.16,-1),(-1,-.62,.18)),((.30,-.16,-1),(-1,-.70,.02))),hips=(((.72,.22,-1),(-.72,-.30,-.62)),((.72,.22,-1),(-.72,-.30,-.62))),phone=(((.16,-.62,-.72),(-.30,-.62,.92)),((.16,-.62,-.72),(-.30,-.62,.92))),
 shade=(DOWN,((.62,-.62,.12),(-.80,-.12,.62))),point=(DOWN,((.30,-1,-.02),(.05,-1,.05))),cheer=(((.50,-.15,1),(.05,-.22,1)),((.55,-.10,.9),(.10,-.25,1))),pockets=(((.34,.20,-1),(-.10,-.42,-1)),((.34,.20,-1),(-.10,-.42,-1))),drink=(DOWN,((.22,-.42,-1),(-.10,-1,.42))),clap=(((.14,-.42,-1),(-.42,-1,.42)),((.14,-.42,-1),(-.42,-1,.42))),lap=(((.18,-.34,-1),(-.20,-1,-.10)),((.18,-.34,-1),(-.20,-1,-.10))))
lib={}
# where the arms go when a person moves: sips, waves, claps, points along the track
MOVE=dict(loose=(DOWN,((.12,-.10,-1),(.02,-.50,-1))),folded=(((.33,-.20,-1),(-1,-.66,.24)),((.33,-.20,-1),(-1,-.74,.08))),hips=(((.66,.26,-1),(-.66,-.34,-.70)),((.72,.22,-1),(-.72,-.30,-.62))),phone=(((.18,-.70,-.60),(-.28,-.60,1.0)),((.18,-.70,-.60),(-.28,-.60,1.0))),shade=(DOWN,((.60,-.66,.20),(-.80,-.16,.54))),point=(DOWN,((.10,-1,.06),(-.25,-1,.10))),cheer=(((.40,-.42,.55),(.15,-.42,1)),((.35,-.42,.5),(.10,-.45,1))),pockets=(((.32,.16,-1),(-.10,-.42,-1)),((.38,.22,-1),(-.10,-.42,-1))),drink=(DOWN,((.20,-.62,-.80),(-.42,-.72,.95))),clap=(((.10,-.46,-1),(-.60,-1,.42)),((.10,-.46,-1),(-.60,-1,.42))),lap=(((.20,-.30,-1),(-.20,-1,-.02)),((.18,-.34,-1),(-.26,-1,.06))))
QUICK={'clap','cheer'}; POSE['clap']=(((.22,-.40,-1),(-.10,-1,.40)),((.22,-.40,-1),(-.10,-1,.40)))
def pose(name,sit):
    if (name,sit) in lib: return lib[name,sit]
    for p in PB: p.matrix_basis=Matrix()
    turn('chest','X',random.uniform(-.02,.08)); turn('head','Z',random.uniform(-.12,.12)); turn('head','X',random.uniform(-.05,.12)); arms(*POSE[name]); w=random.uniform(.04,.12); st=random.uniform(-.10,.10)
    for s,k in(('_L',1),('_R',-1)):
        if sit: aim('thigh'+s,'calf'+s,(k*.20,-1,-.02)); aim('calf'+s,'foot'+s,(k*.02,random.uniform(-.25,.12),-1)); aim('foot'+s,'toe'+s,(k*.15,-1,-.28))
        else: aim('thigh'+s,'calf'+s,(k*w,-.05+k*st,-1)); aim('calf'+s,'foot'+s,(k*w*.6,.05+k*st*.5,-1)); aim('foot'+s,'toe'+s,(k*.28,-1,-.36))
    def grab():
        bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); o=[]
        for h,_ in HS: e=h.evaluated_get(dg); q=e.to_mesh(); q.calc_loop_triangles(); o.append((W([h.matrix_world@v.co for v in q.vertices]),W([v.normal for v in q.vertices]),W([t.vertices for t in q.loop_triangles]),W([t.material_index for t in q.loop_triangles])))
        return o
    a=grab(); hb=mw@PB['head'].head; arms(*MOVE[name]); b=grab(); out=[]
    for li,((V,N,T,M),(V2,*_)) in enumerate(zip(a,b)): d=V2-V; f=V[:,2].min(); V[:,2]-=f; o=W([*V[V[:,2]<.12,:2].mean(0),0]) if not sit else W([0,0,0]); out.append((V-o,N,T,M,d,HS[li][1],W([hb.x,hb.y])-o[:2]))
    lib[name,sit]=out; return out
def g22(c): return [min(1,max(0,x))**(1/2.2) for x in c]
CL=[(.60,.60,.58),(.42,.03,.03),(.03,.07,.22),(.05,.05,.055),(.09,.20,.10),(.55,.38,.06),(.16,.28,.42),(.30,.30,.30),(.38,.16,.05),(.17,.10,.16),(.62,.52,.40),(.12,.32,.34)]; LG=[(.035,.05,.10),(.02,.02,.022),(.27,.21,.13),(.10,.10,.10),(.06,.085,.15)]; SK=[(.52,.31,.21),(.42,.24,.15),(.17,.09,.055),(.58,.37,.27),(.30,.17,.10)]; HR=[(.03,.02,.015),(.09,.05,.025),(.26,.17,.08),(.30,.29,.28),(.015,.012,.01)]; SH=[(.5,.5,.5),(.04,.04,.045),(.12,.09,.07)]
def M_hair(T,M): return np.unique(T[M==1])
def ball(n):
    b=bmesh.new(); bmesh.ops.create_icosphere(b,subdivisions=n,radius=1); o=(W([v.co for v in b.verts]),W([[v.index for v in f.verts] for f in b.faces])); b.free(); return o
BALL=(ball(3),ball(1))
class Crowd:
    def __init__(s): s.L=[([],[],[],[],[],[]),([],[],[],[],[],[])]
    def add(s,li,V,N,C,T,A=None,B2=None): v,n,c,t,qa,qb=s.L[li]; qa.append(np.zeros((len(V),4)) if A is None else W(A,float)); qb.append(np.zeros((len(V),4)) if B2 is None else W(B2,float)); k=sum(map(len,v)); v.append(W(V,float)); n.append(W(N,float)); c.append(W(C,float)); t.append(W(T)+k)
    def box(s,c,sz,col,rough=.7,rz=0,only=None):
        b=bmesh.new(); bmesh.ops.create_cube(b,size=1); bmesh.ops.triangulate(b,faces=b.faces[:]); m=Matrix.Translation(c)@Matrix.Rotation(rz,4,'Z')@Matrix.Diagonal((*sz,1)); V=[];N=[];T=[]
        for f in b.faces: n=Matrix.Rotation(rz,3,'Z')@f.normal; k=len(V); V+=[m@v.co for v in f.verts]; N+=[n]*3; T.append((k,k+1,k+2))
        for li in(0,1) if only is None else (only,): s.add(li,V,N,[[*g22(col),rough,0]]*len(V),T)
        b.free()
    def person(s,x,y,rz,name,sit=False,z=0.,top=None,leg=None,shorts=None,hat=None,skin=None):
        LO=pose(name,sit); she=top is None and random.random()<.42; h=random.gauss(.915 if she else .985,.035); w=random.gauss(.93 if she else 1.02,.05); top=top or random.choice(CL); leg=leg or random.choice(LG); skin=skin or random.choice(SK); hair=random.choice(HR); shorts=random.random()<.5 if shorts is None else shorts; long=random.random()<.22; hat=random.choice(CL) if hat is None and random.random()<.38 else hat
        col=[skin,hat or hair,top,leg,skin if shorts else leg,random.choice(SH),top if long or random.random()<.75 else skin]; R3=Matrix.Rotation(rz+math.pi,3,'Z'); R=W(R3)
        pid=random.random()
        for li,(V,N,T,M,DV,HW,HP) in enumerate(LO):
            k=T.ravel(); key=k*8+np.repeat(M,3); u,inv=np.unique(key,return_inverse=True); vi,mi=u//8,u%8; P=V[vi]*[w*h,w*h,h]; hz=V[M_hair(T,M)]; hc=hz.mean(0); Q=N[vi]; ro=W([.55,.8,.9,.88,.6 if shorts else .88,.6,.9]); C=np.c_[W([g22(c) for c in col])[mi],ro[mi],np.zeros(len(mi))]; P=P+[0,0,(.0 if not sit else 0)]; P[:,0]*=1-(.10*np.clip(1-np.abs(V[vi][:,2]-hc[2]+.36)/.14,0,1) if she else 0); hp=(W([HP[0]*w*h,HP[1]*w*h,0])@R.T+[x,y,0]); ex=lambda k,wt:(np.c_[np.zeros((k,3)),np.full(k,pid)],np.c_[np.full(k,hp[0]),np.full(k,hp[1]),np.broadcast_to(wt,(k,)),np.full(k,float(name in QUICK))]); AA,BB=ex(len(P),HW[vi]); AA[:,:3]=(DV[vi]*[w*h,w*h,h])@R.T; s.add(li,P@R.T+[x,y,z],Q@R.T,C,inv.reshape(-1,3),AA,BB)
            if she: b=BALL[li]; q=b[0]*[.088,.066,.150]; q[:,1]+=np.clip(-q[:,2],0,1)*.12; s.add(li,(q+[hc[0],hc[1]+.050,hc[2]-.075])*[w*h,w*h,h]@R.T+[x,y,z],b[0]@R.T,[[*g22(hair),.5,0]]*len(q),b[1],*ex(len(q),1.))
            if hat and li==0:   # a peak on the cap
                hd=P[mi==1]; c=W([hd[:,0].mean(),hd[:,1].min(),hd[:,2].max()-.055]); a=np.linspace(-1.15,1.15,7); rim=[(c[0]+.075*math.sin(q),c[1]+.030-.085*math.cos(q),c[2]-.012*math.cos(q)) for q in a]; V2=W([(c[0],c[1]+.035,c[2]+.012)]+rim); T2=[(0,i+1,i+2) for i in range(6)]+[(0,i+2,i+1) for i in range(6)]; s.add(0,V2@R.T+[x,y,z],W([[0,0,1.]]*8),[[*g22(hat),.85,0]]*8,T2,*ex(8,1.))
        if sit: a=R3@Vec((0,.05,0)); s.box((x+a.x,y+a.y,z+.40),(.50,.46,.03),(.04,.10,.26),rz=rz); a=R3@Vec((0,.29,0)); s.box((x+a.x,y+a.y,z+.66),(.50,.03,.46),(.04,.10,.26),rz=rz); [s.box((x+(R3@Vec((p,q,0))).x,y+(R3@Vec((p,q,0))).y,z+.20),(.022,.022,.40),(.45,.45,.46),.4,only=0) for p in(-.23,.23) for q in(-.16,.27)]
ST=['folded','hips','phone','loose','shade','pockets','drink','point','cheer','clap']; A={}
for g in range(6):
    c=A['folk%d'%g]=Crowd(); n=6 if g<4 else 5; rows=random.sample(ST,min(n,len(ST)))
    for i in range(n): sit=g in(1,3) and i%6!=2; c.person((i-(n-1)/2)*random.uniform(.70,.92),random.uniform(-.55,.55) if not sit else random.uniform(-.15,.15),random.uniform(-.55,.55)*(.4 if sit else 1),random.choice(['lap','drink','clap']) if sit else rows[i],sit)
    if g in(1,3): c.box((2.5,.3,.18),(.55,.36,.36),(.05,.14,.38),.4); c.box((2.5,.3,.38),(.57,.38,.05),(.7,.7,.68))
c=A['marshals']=Crowd(); O=(.72,.20,.03); c.person(-.5,.3,.1,'hips',z=.52,top=O,leg=O,shorts=False,hat=(.7,.7,.68)); c.person(.45,.2,-.2,'folded',z=.52,top=O,leg=O,shorts=False,hat=(.72,.20,.03))
head={}; blob=bytearray()
def put(a): blob.extend(b'\0'*(-len(blob)%4)); o=len(blob); blob.extend(a.tobytes()); return [o,int(a.size)]
for n,c in A.items():
    for li,sf in((0,''),(1,'f')):
        V,N,C,T,QA,QB=[np.concatenate(q) for q in c.L[li]]; QA=QA[:,[0,2,1,3]]*[1,1,-1,1]; QB=QB*[1,-1,1,1]; V=V[:,[0,2,1]]*[1,1,-1]; N=N[:,[0,2,1]]*[1,1,-1]; assert len(V)<65535; head[n+sf]=dict(p=put(np.round(V*1000).astype('<i2')),n=put(np.round(N*127).clip(-127,127).astype('i1')),c=put(np.round(C*255).clip(0,255).astype('u1')),f=put(T.ravel().astype('<u2')),a=put(np.round(QA*32767).clip(-32767,32767).astype('<i2')),b2=put(np.round(QB*1000).astype('<i2')),b=[V.min(0).round(2).tolist(),V.max(0).round(2).tolist()]); print('#',n+sf,len(T),'triangles',head[n+sf]['b'])
h=json.dumps(head,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); f=R+'/public/trailbrake/props/folk.bin.gz'; open(f,'wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(blob),9)); print('#',os.path.getsize(f)//1024,'KB')
