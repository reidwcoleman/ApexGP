"""A basketball player in full kit, modelled round the CC0 base body (Quaternius Universal Base Characters) in its T-pose.
blender -b --python blender/backiron/player.py -- [preview folder]   -> assets-src/backiron/player.blend, then bake.py
Parts: 0 jersey 1 shorts 2 sock 3 shoe 4 skin 5 sole 6 hair (short) 7 hair (tied up) 8 beard 9 eyes 10 brows 11 sleeve 12 headband"""
import bpy,bmesh,math,os,sys,time,numpy as np; T0=time.time(); sys.stdout.reconfigure(line_buffering=True)
from mathutils import Vector,noise
A=os.path.expanduser('~/ApexGP/assets-src/'); OUT=A+'backiron/'; os.makedirs(OUT,exist_ok=True); U=A+'UBC/Universal Base Characters[Standard]/'; PV=(sys.argv[sys.argv.index('--')+1:] or [''])[0] if '--' in sys.argv else ''
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=U+'Base Characters/Godot - UE/Superhero_Male_FullBody.gltf'); C=bpy.context; S=C.scene; col=S.collection
def act(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o
def free(o): act(o); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); [o.modifiers.remove(m) for m in list(o.modifiers)]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return o
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
body=bpy.data.objects['SuperHero_Male']; arm=bpy.data.objects['Armature']; face=[o for o in bpy.data.objects if o.name.startswith(('Eyebrows','Eyes'))]; [free(o) for o in [body]+face]
bpy.data.objects.remove(arm); print('face parts',[(o.name,len(o.data.vertices)) for o in face]); bm=bmesh.new(); bm.from_mesh(body.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(body.data); bm.free()
S_=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
def slab(name,cuts,infl=0.,keep=None,src=body,fill=False):
    o=src.copy(); o.data=src.data.copy(); o.name=name; col.objects.link(o); bm=bmesh.new(); bm.from_mesh(o.data)
    if keep: bmesh.ops.delete(bm,geom=[f for f in bm.faces if not keep(f.calc_center_median())],context='FACES')
    for p,n in cuts: bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=p,plane_no=n,clear_outer=True)
    bm.normal_update(); d={v:v.normal*(infl(v.co) if callable(infl) else infl) for v in bm.verts}
    for v,k in d.items(): v.co+=k
    if fill: bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(o.data); bm.free(); return o
up=lambda z:((0,0,z),(0,0,1)); dn=lambda z:((0,0,z),(0,0,-1))
def join(l,name): bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in l]; C.view_layer.objects.active=l[0]; len(l)>1 and bpy.ops.object.join(); o=C.object; o.name=name; return o
def mod(o,t,**k): m=o.modifiers.new(t,t); [setattr(m,a,b) for a,b in k.items()]; act(o); bpy.ops.object.modifier_apply(modifier=m.name)
def folds(o,f):
    """cloth hung by hand: each point goes out along its normal by f(place, round the limb, noise)"""
    me=o.data; d=[]
    for v in me.vertices: d.append(v.normal*f(v.co,lambda x,y,z:noise.noise(Vector((v.co.x*x,v.co.y*y,v.co.z*z)))))
    for v,k in zip(me.vertices,d): v.co+=k
    mod(o,'SMOOTH',factor=.35,iterations=2); print('hung',o.name,len(me.vertices),round(time.time()-T0,1),'s')
from mathutils.bvhtree import BVHTree
from mathutils.geometry import convex_hull_2d
body.data.calc_loop_triangles(); SKIN=BVHTree.FromPolygons([v.co.copy() for v in body.data.vertices],[tuple(t.vertices) for t in body.data.loop_triangles])
def trim(o,keep,relax=14):
    bm=bmesh.new(); bm.from_mesh(o.data)
    if keep: bmesh.ops.delete(bm,geom=[f for f in bm.faces if not keep(f.calc_center_median())],context='FACES'); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    for _ in range(relax):
        q={}
        for v in bm.verts:
            n=[e.other_vert(v).co for e in v.link_edges if e.is_boundary]
            if len(n)==2: q[v]=v.co*.4+(n[0]+n[1])*.3
        for v,c in q.items(): v.co=c
    bm.to_mesh(o.data); bm.free()
BV=np.array([v.co for v in body.data.vertices])
def outline(z,leg):
    q=BV[(abs(BV[:,2]-z)<.016)&((BV[:,0]*leg>0) if leg else (abs(BV[:,0])<.19))][:,:2]; h=[q[i] for i in convex_hull_2d([tuple(p) for p in q])]; c=np.mean(h,0); a=np.array([math.atan2(p[1]-c[1],p[0]-c[0]) for p in h]); return c,np.array(h),a
def reach(H,a):
    c,h,_=H; d=np.array([math.cos(a),math.sin(a)]); best=0
    for i in range(len(h)):
        p,q=h[i]-c,h[(i+1)%len(h)]-c; e=q-p; den=d[0]*e[1]-d[1]*e[0]
        if abs(den)<1e-9: continue
        t=(p[0]*e[1]-p[1]*e[0])/den; u=(p[0]*d[1]-p[1]*d[0])/den
        if t>best and -1e-6<=u<=1+1e-6: best=t
    return best
def bridge(o,amount,split):
    '''cloth spans the hollows of a body instead of following them: each slice goes out to the line drawn tight round it'''
    memo={}
    for v in o.data.vertices:
        k=amount(v.co)
        if k<=0: continue
        leg=0 if v.co.z>split else (1 if v.co.x>0 else -1); key=(round(v.co.z,2),leg)
        if key not in memo: memo[key]=outline(*key)
        c=memo[key][0]; x,y=v.co.x-c[0],v.co.y-c[1]; r=math.hypot(x,y) or 1e-6; R=reach(memo[key],math.atan2(y,x))
        if R>r: g=1+(R/r-1)*k; v.co.x=c[0]+x*g; v.co.y=c[1]+y*g
    mod(o,'SMOOTH',factor=.5,iterations=5)
def hang(o,times,gap):
    '''lose the muscles, then push anything that sank back outside the skin'''
    mod(o,'SMOOTH',factor=.5,iterations=times)
    for v in o.data.vertices:
        c,n,i,d=SKIN.find_nearest(v.co); g=gap(v.co); k=(v.co-c).dot(n)
        if k<g: v.co=v.co+n*(g-k)
    mod(o,'SMOOTH',factor=.5,iterations=3)
# ---- the vest: hangs from the shoulders, deep armholes, scooped neck
def vest(c):
    ax=abs(c.x)
    if c.z>1.30 and ax>.158+.030*S_(1.46,1.36,c.z): return False
    n=Vector((c.x/.092,(c.y-.02)/.105)).length; return not(c.z>1.455-.055*S_(.0,-.1,c.y) and n<1.02)
jer=slab('jersey',[up(1.56),dn(.885)],lambda c:.010+.016*S_(1.3,1.0,c.z),keep=lambda c:abs(c.x)<.27); mod(jer,'SUBSURF',levels=2,render_levels=2); trim(jer,vest); bridge(jer,lambda c:.92*S_(1.36,1.22,c.z),0); hang(jer,26,lambda c:.007+.012*S_(1.32,1.05,c.z))
def fj(c,n):
    low=S_(1.40,1.05,c.z); side=S_(.05,.15,abs(c.x)); pull=math.sin((c.z*1.0+abs(c.x)*1.15)*78+n(6,6,6)*3)   # drawn from the armpit across to the waist
    return low*(.004+.0085*n(21,21,5.5)+.004*n(40,40,11))+.0028*pull*side*S_(1.02,1.12,c.z)*S_(1.36,1.24,c.z)+.007*math.exp(-((c.z-.955)/.035)**2)*(1+.8*n(17,17,14))
folds(jer,fj)
# ---- shorts: wide legs down to the knee
def wide(c): return .012+.042*S_(.98,.56,c.z)
sho=slab('shorts',[up(1.005),dn(.545)],wide,keep=lambda c:abs(c.x)<.32)
for v in sho.data.vertices:
    if v.co.z<.80 and abs(v.co.x)<.012: v.co.x=math.copysign(.012,v.co.x or 1)
mod(sho,'SUBSURF',levels=2,render_levels=2); bridge(sho,lambda c:1,.80); hang(sho,12,lambda c:.010+.030*S_(.98,.60,c.z)); trim(sho,None,6)
def fs(c,n):
    k=S_(.95,.60,c.z); cx=math.copysign(.114,c.x); th=math.atan2(c.y+.036,c.x-cx); return k*(.011*math.sin(th*7+n(5,5,3)*4)+.010*n(16,16,4)+.004*n(34,34,9))+.004*math.sin(c.z*150)*S_(.965,.985,c.z)
folds(sho,fs)
sock=slab('sock',[up(.27),dn(.06)],.0038,keep=lambda c:abs(c.x)<.3); mod(sock,'SUBSURF',levels=1,render_levels=1)
sh=[];so=[]
for s in(-1,1):
    f=slab('f',[up(.158)],lambda c:.0095+.004*S_(.10,.15,c.z)+.004*S_(-.05,-.12,c.y),keep=lambda c,s=s:c.x*s>0 and c.z<.24,fill=True); mod(f,'REMESH',mode='VOXEL',voxel_size=.006); mod(f,'SMOOTH',factor=.6,iterations=7)
    for v in f.data.vertices:
        if v.co.y<-.03 and v.co.z<.09: v.co.z=.02+max(0,v.co.z-.02)*(1+.28*S_(-.03,-.11,v.co.y))
        v.co.z=max(v.co.z,.022)
    sh.append(f); P=[v.co for v in f.data.vertices if v.co.z<.06]; H=[P[i] for i in convex_hull_2d([(p.x,p.y) for p in P])]; H=[Vector((p.x,p.y)) for p in H]; L=[0]
    for i in range(len(H)): L.append(L[-1]+(H[(i+1)%len(H)]-H[i]).length)
    R=[]
    for k in range(56): t=L[-1]*k/56; i=max(j for j in range(len(H)) if L[j]<=t); R.append(H[i].lerp(H[(i+1)%len(H)],(t-L[i])/max(1e-6,L[i+1]-L[i])))
    for _ in range(3): R=[(R[k-1]+R[k]*2+R[(k+1)%56])/4 for k in range(56)]
    m=sum(R,Vector((0,0)))/56; waist=lambda p:1-.05*math.exp(-((p.y-.005)/.03)**2); bm=bmesh.new(); rows=[[bm.verts.new((m.x+(p.x-m.x)*waist(p)*g,m.y+(p.y-m.y)*g,z)) for p in R] for g,z in((.96,.001),(1.015,.006),(1.03,.016),(1.025,.026),(.985,.031))]
    for r in range(4):
        for k in range(56): bm.faces.new((rows[r][k],rows[r][(k+1)%56],rows[r+1][(k+1)%56],rows[r+1][k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[4]); me=bpy.data.meshes.new('so'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('so',me); col.objects.link(o); so.append(o)
shoe=join(sh,'shoe'); sole=join(so,'sole')
skin=join([slab('a',[((s*.10,0,0),(-s,0,0))],keep=lambda c,s=s:c.x*s>.10 and c.z>1.2) for s in(-1,1)]+[slab('n',[dn(1.36)],keep=lambda c:abs(c.x)<=.135 and c.z>1.36)]+[slab('l',[up(.64),dn(.24)],keep=lambda c:abs(c.x)<.3)],'skin')
sleeve=slab('sleeve',[((.31,0,0),(-1,0,0)),((.66,0,0),(1,0,0))],.0028,keep=lambda c:c.x>.2 and c.z>1.2); band=slab('band',[up(1.742),dn(1.708)],.006,keep=lambda c:c.z>1.6 and abs(c.x)<.12); mod(band,'SUBSURF',levels=1,render_levels=1)
def hair(f,n):
    was=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=U+'Hairstyles/Origin at 0/FBX (Unity)/'+f+'.fbx'); new=[o for o in bpy.data.objects if o not in was]; ms=[free(o) for o in new if o.type=='MESH']; [bpy.data.objects.remove(o) for o in new if o.type!='MESH']; o=join(ms,n); V=np.array([v.co for v in o.data.vertices]); print(n,V.min(0).round(3),V.max(0).round(3)); return o
hs,hb,bd=hair('Hair_Buzzed','hairA'),hair('Hair_Buns','hairB'),hair('Hair_Beard','beard'); H=np.array([v.co for v in body.data.vertices if v.co.z>1.6]); print('head',H.min(0).round(3),H.max(0).round(3))
eyes=[o for o in face if o.name.startswith('Eyes')]; brow=[o for o in face if o.name.startswith('Eyebrows')]
parts=dict(jersey=(jer,0),shorts=(sho,1),sock=(sock,2),shoe=(shoe,3),skin=(skin,4),sole=(sole,5),hairA=(hs,6),hairB=(hb,7),beard=(bd,8),eyes=(join(eyes,'eyes'),9),brows=(join(brow,'brows'),10),sleeve=(sleeve,11),band=(band,12))
COL={0:(.07,.13,.32),1:(.07,.13,.32),2:(.85,.85,.85),3:(.8,.8,.8),5:(.9,.9,.88),6:(.02,.015,.012),7:(.02,.015,.012),8:(.02,.015,.012),9:(.8,.8,.8),10:(.02,.015,.012),11:(.03,.03,.03),12:(.9,.9,.9)}
lt=bpy.data.images.load(U+'Base Characters/Textures/T_Superhero_Male_Ligh.png'); sm=body.data.materials[0]; nt=sm.node_tree
for n in nt.nodes:
    if n.type=='TEX_IMAGE' and n.image and 'Dark' in n.image.name: print('skin picture',n.image.name); n.image=lt
for n,(o,i) in parts.items():
    act(o); bpy.ops.object.shade_smooth(); o['part']=i; a=o.data.attributes.new('part','FLOAT','POINT'); a.data.foreach_set('value',[float(i)]*len(o.data.vertices)); print(n,len(o.data.vertices),len(o.data.polygons))
    if i in(4,9): continue
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*COL[i],1); b.inputs['Roughness'].default_value=.7; o.data.materials.clear(); o.data.materials.append(m)
body.hide_render=True; bpy.ops.wm.save_as_mainfile(filepath=OUT+'player.blend')
if PV:
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.6,.63,.7,1);bg.inputs[1].default_value=.6
    for e,r in((3.4,(.7,.2,.6)),(1.2,(1.,-.4,-2.2))): l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN'));l.data.energy=e;l.rotation_euler=r;col.objects.link(l)
    hb.hide_render=True; S.render.engine='BLENDER_EEVEE'; S.render.resolution_x,S.render.resolution_y=640,800; S.view_settings.view_transform='AgX'
    for i,(loc,tgt,sc) in enumerate([((-1.6,-3,1.4),(0,0,.95),2.15),((1.8,2.6,1.5),(0,0,.95),2.15),((-.35,-1.2,1.72),(0,0,1.62),.5),((-.8,-2,.5),(0,0,.42),1.05)]):
        c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));col.objects.link(c);S.camera=c;c.data.type='ORTHO';c.data.ortho_scale=sc;c.location=loc;c.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();S.render.filepath=f'{PV}/pl{i}.png';bpy.ops.render.render(write_still=True)
