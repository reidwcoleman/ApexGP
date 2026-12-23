"""A football player in full kit, modelled round the CC0 base body (Quaternius Universal Base Characters) in its T-pose.
blender -b --python blender/hardcount/player.py -- [preview]   -> /tmp-like build folder: player.blend ; then bake.py makes the game files
Parts: 0 jersey 1 pants 2 sock 3 shoe 4 skin 5 glove 6 helmet 7 facemask 8 strap/pads 9 visor 10 sole 11 undershirt 12 belt 13 official's cap 14 the rest of the head (officials) 15 eyes"""
import bpy,bmesh,math,os,sys,numpy as np
from mathutils import Vector,Matrix,noise
A=os.path.expanduser('~/ApexGP/assets-src/'); OUT=os.path.expanduser('~/ApexGP/assets-src/hardcount/'); os.makedirs(OUT,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=A+'UBC/Universal Base Characters[Standard]/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf')
C=bpy.context; S=C.scene; col=S.collection
for o in list(bpy.data.objects):
    if o.name.startswith(('Icosphere','Eyebrows')): bpy.data.objects.remove(o)
body=bpy.data.objects['SuperHero_Male']; arm=bpy.data.objects['Armature']; eyes=next(o for o in bpy.data.objects if o.name.startswith('Eyes'))
def act(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o
act(body); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); [body.modifiers.remove(m) for m in list(body.modifiers)]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
act(eyes); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); [eyes.modifiers.remove(m) for m in list(eyes.modifiers)]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); EV=np.array([v.co for v in eyes.data.vertices]); print('eyes',EV.min(0),EV.max(0),len(EV))
bpy.data.objects.remove(arm); V=np.array([v.co for v in body.data.vertices]); print('body',V.min(0),V.max(0)); hd=V[V[:,2]>1.62]; print('head',hd.min(0),hd.max(0)); ft=V[V[:,2]<.1]; print('foot',ft.min(0),ft.max(0))
# only body vertices joined: weld seams
bm=bmesh.new(); bm.from_mesh(body.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(body.data); bm.free()
def cut(name,keep,infl=0.,src=body):
    o=src.copy(); o.data=src.data.copy(); o.name=name; col.objects.link(o); bm=bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if not keep(f.calc_center_median())],context='FACES'); bm.normal_update()
    if infl:
        d={v:v.normal*(infl(v.co) if callable(infl) else infl) for v in bm.verts}
        for v,k in d.items(): v.co+=k
    bm.to_mesh(o.data); bm.free(); return o
def slab(name,cuts,infl=0.,keep=None,src=body,fill=False):
    """the part of the body between planes (point, normal pointing out), with clean edges"""
    o=src.copy(); o.data=src.data.copy(); o.name=name; col.objects.link(o); bm=bmesh.new(); bm.from_mesh(o.data)
    if keep: bmesh.ops.delete(bm,geom=[f for f in bm.faces if not keep(f.calc_center_median())],context='FACES')
    for p,n in cuts: bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=p,plane_no=n,clear_outer=True)
    bm.normal_update(); d={v:v.normal*(infl(v.co) if callable(infl) else infl) for v in bm.verts}
    for v,k in d.items(): v.co+=k
    if fill: bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(o.data); bm.free(); return o
up=lambda z:((0,0,z),(0,0,1)); dn=lambda z:((0,0,z),(0,0,-1))
def ball(c,r,rot=(0,0,0),seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,location=c,rotation=rot); o=C.object; o.scale=r; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return o
def join(l,name): 
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in l]; C.view_layer.objects.active=l[0]; bpy.ops.object.join(); o=C.object; o.name=name; return o
def mod(o,t,**k):
    m=o.modifiers.new(t,t); [setattr(m,a,b) for a,b in k.items()]; act(o); bpy.ops.object.modifier_apply(modifier=m.name)
def smooth(o): act(o); bpy.ops.object.shade_smooth()
S_=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
# ---- shoulder pads and torso: one solid the shirt hangs on
tor=slab('tor',[up(1.53),dn(.86),((.42,0,0),(1,0,0)),((-.42,0,0),(-1,0,0))],.006,fill=True); pads=[tor,ball((0,-.074,1.385),(.18,.074,.135)),ball((0,-.05,1.27),(.15,.092,.13)),ball((0,.112,1.405),(.17,.072,.14)),ball((0,.0,1.12),(.155,.112,.2))]
for s in(-1,1):
    pads+=[ball((s*.228,.035,1.492),(.112,.13,.068),(0,s*.32,0)),ball((s*.118,.03,1.505),(.135,.14,.052),(0,s*.14,0)),ball((s*.098,-.072,1.39),(.1,.062,.105),(.1,0,0)),ball((s*.1,.118,1.4),(.115,.062,.128),(-.08,0,0)),ball((s*.315,.045,1.468),(.088,.082,.07))]
pad=join(pads,'pad'); mod(pad,'REMESH',mode='VOXEL',voxel_size=.011); mod(pad,'SMOOTH',factor=.6,iterations=14)
jer=pad.copy(); jer.data=pad.data.copy(); jer.name='jersey'; col.objects.link(jer); bm=bmesh.new(); bm.from_mesh(jer.data); bm.normal_update()
for v in bm.verts: v.co+=v.normal*.009*S_(.985,1.035,v.co.z)
def keepj(c):
    n=Vector((c.x/.088,(c.y-.032)/.098)); return not(n.length<1 and c.z>1.47)
bmesh.ops.delete(bm,geom=[f for f in bm.faces if not keepj(f.calc_center_median())],context='FACES'); lp=max((c for c in [bm]),key=lambda b:1)
[bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=p_,plane_no=n_,clear_outer=True) for p_,n_ in((( 0,0,.978),(0,0,-1)),((.374,0,1.46),(1,0,.12)),((-.374,0,1.46),(-1,0,.12)))]
bm.to_mesh(jer.data); bm.free(); act(jer); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose(); bpy.ops.object.mode_set(mode='OBJECT')
mod(jer,'REMESH',mode='VOXEL',voxel_size=.011) if False else None
# cloth: a little too big at the waist and arms, held at the collar, so it folds where shirts fold
vg=jer.vertex_groups.new(name='pin')
for v in jer.data.vertices:
    n=Vector((v.co.x/.088,(v.co.y-.032)/.098)).length; w=max(S_(1.45,1.05,n) if v.co.z>1.46 else 0,S_(1.012,.992,v.co.z),S_(.352,.372,abs(v.co.x))*.75); vg.add([v.index],w,'REPLACE')
mod(jer,'SUBSURF',levels=1,render_levels=1)
pc=pad.modifiers.new('c','COLLISION'); pad.collision.thickness_outer=.004; pad.collision.cloth_friction=12
cl=jer.modifiers.new('cloth','CLOTH'); s=cl.settings; s.quality=4; s.mass=.22; s.tension_stiffness=18; s.compression_stiffness=9; s.shear_stiffness=6; s.bending_stiffness=.035; s.vertex_group_mass='pin'; s.pin_stiffness=1; s.use_pressure=False; s.shrink_min=-.07; cl.collision_settings.distance_min=.004; cl.collision_settings.collision_quality=1; cl.collision_settings.use_self_collision=False
S.frame_start=1;S.frame_end=36; cl.point_cache.frame_start=1; cl.point_cache.frame_end=36
import time; t0=time.time()
for f in range(1,37):
    S.frame_set(f)
    if f%6==0: print('cloth',f,round(time.time()-t0),'s',flush=True)
act(jer); bpy.ops.object.modifier_apply(modifier='cloth'); mod(jer,'SMOOTH',factor=.3,iterations=1)
z=np.array([v.co for v in jer.data.vertices]); print('jersey',len(z),z.min(0),z.max(0))
# ---- pants: tight, with thigh and knee pads under them and creases behind the knee and at the hip
def pant(c):
    k=.0065; ax=abs(c.x); fr=S_(.03,-.05,c.y-.03)
    k+=.013*math.exp(-(((ax-.125)/.052)**4+((c.z-.76)/.085)**4))*fr; k+=.015*math.exp(-(((ax-.114)/.05)**4+((c.z-.525)/.058)**4))*S_(.05,-.03,c.y)
    k+=.012*math.exp(-(((ax-.17)/.05)**2+((c.z-1.0)/.05)**2)); return k
pan=slab('pants',[up(.99),dn(.462)],pant,keep=lambda c:abs(c.x)<.3); mod(pan,'SUBSURF',levels=2,render_levels=2)
for v in pan.data.vertices:
    c=v.co; w=.35+.9*math.exp(-((c.z-.6)/.05)**2)*S_(0,.06,c.y)+.9*math.exp(-((c.z-.9)/.06)**2)+.5*S_(.5,.46,c.z); q=Vector((c.x*9,c.y*9,c.z*34)); v.co+=v.normal*(noise.noise(q)*.0034+noise.noise(q*2.1)*.0014)*w
sock=slab('sock',[up(.485),dn(.07)],.0035,keep=lambda c:abs(c.x)<.3); mod(sock,'SUBSURF',levels=1,render_levels=1)
# ---- cleats
sh=[]
for s in(-1,1):
    f=slab('f',[up(.112)],.0075,keep=lambda c,s=s:c.x*s>0 and c.z<.2,fill=True); mod(f,'REMESH',mode='VOXEL',voxel_size=.006); mod(f,'SMOOTH',factor=.7,iterations=9)
    for v in f.data.vertices:
        c=v.co
        if c.z<.016: c.z=.016
    sh.append(f)
shoe=join(sh,'shoe'); sole=[]
for s in(-1,1):
    f=cut('g',lambda c,s=s:c.x*s>0 and c.z<.05,.002,shoe)
    for v in f.data.vertices: v.co.z=.0125+(v.co.z-.016)*.18; v.co+=Vector((v.normal.x,v.normal.y,0))*.004
    sole.append(f); cx=s*.114
    for (dx,dy) in((-.03,-.09),(.03,-.09),(-.034,-.05),(.034,-.05),(-.024,.075),(.024,.075),(0,-.118)):
        bpy.ops.mesh.primitive_cone_add(vertices=6,radius1=.0055,radius2=.0085,depth=.014,location=(cx+dx,dy,.006)); sole.append(C.object)
sole=join(sole,'sole')
# ---- arms, hands, neck and face
skin=[slab('s',[((s*.725,0,0),(s,0,0)),((s*.30,0,0),(-s,0,0))]) for s in(-1,1)]+[cut('n',lambda c:c.z>1.44 and abs(c.x)<.12 and not(c.z>1.60 and (c.y>.0 or abs(c.x)>.074)) and c.z<1.775)]; skin=join(skin,'skin'); glove=join([slab('g',[((s*.694,0,0),(-s,0,0))],.0024) for s in(-1,1)],'glove'); mod(glove,'SUBSURF',levels=1,render_levels=1)
under=slab('under',[up(1.545),dn(1.38)],.0045,keep=lambda c:abs(c.x)<.16)
# ---- helmet: shell, face opening, ear flaps
hx,hy,hz=0,.006,1.722
def shell(u,w):  # u round (0 front), w up
    ca,sa=math.cos(w),math.sin(w); x=math.sin(u)*ca; y=-math.cos(u)*ca; z=sa; rx=.121;ry=.150 if y>0 else .138;rz=.128 if z>0 else .125
    p=2.35; n=(abs(x)**p+abs(y)**p+abs(z)**p)**(1/p); x/=n;y/=n;z/=n; 
    if z<0: k=1-.10*(-z)**1.5*(1 if y>0 else .4); x*=k; y*=k
    return Vector((hx+x*rx,hy+y*ry,hz+z*rz))
bm=bmesh.new(); NU,NW=96,56; g=[[bm.verts.new(shell(2*math.pi*i/NU,-1.02+(math.pi/2+1.02)*j/NW)) for i in range(NU)] for j in range(NW)]; top=bm.verts.new((hx,hy,hz+.128))
for j in range(NW-1):
    for i in range(NU): bm.faces.new((g[j][i],g[j][(i+1)%NU],g[j+1][(i+1)%NU],g[j+1][i]))
for i in range(NU): bm.faces.new((g[-1][i],g[-1][(i+1)%NU],top))
def hole(c): # the face, and the curve under the ears
    x,y,z=abs(c.x),c.y-hy,c.z-hz
    if y<-.018 and z<.036-.0*x and z>-.2:
        lim=-.030-.018*S_(-.06,.02,z)-.03*S_(-.055,-.1,z); 
        if y<lim: return True
    if z<-.098+.0*y and y<.04: return z<-.108
    if y>=.04 and z<-.072-.03*S_(.12,.04,y): return True
    return False
bmesh.ops.delete(bm,geom=[f for f in bm.faces if hole(f.calc_center_median())],context='FACES')
for f in [f for f in bm.faces]:   # ear holes
    c=f.calc_center_median()
    if ((c.y-hy-.012)/.013)**2+((c.z-hz+.036)/.015)**2<1 and abs(c.x)>.08: bm.faces.remove(f)
me=bpy.data.meshes.new('helmet'); bm.to_mesh(me); bm.free(); hel=bpy.data.objects.new('helmet',me); col.objects.link(hel); act(hel); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose(); bpy.ops.mesh.normals_make_consistent(); bpy.ops.object.mode_set(mode='OBJECT')
mod(hel,'SMOOTH',factor=.5,iterations=3)
for v in hel.data.vertices: # raised centre ridge and the two channels of a modern shell
    x,z,y=abs(v.co.x),v.co.z-hz,v.co.y-hy
    if z>.02: k=S_(.02,.07,z); v.co.z+=.0035*k*math.exp(-(x/.03)**4)-.003*k*math.exp(-((x-.045)/.009)**2)*S_(-.12,-.04,y)
mod(hel,'SOLIDIFY',thickness=.011,offset=-1); mod(hel,'BEVEL',width=.0022,segments=2,limit_method='ANGLE',angle_limit=.9)
# ---- facemask: steel bars
def tube(pts,r,name='bar',cyc=False):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=3; cu.resolution_u=8; sp=cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for p,q in zip(sp.bezier_points,pts): p.co=q; p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,cu); col.objects.link(o); act(o); bpy.ops.object.convert(target='MESH'); return C.object
Y=lambda x,b:hy-b+(x/.118)**2*.066
bars=[]
for z,b,w in((1.668,.196,.112),(1.640,.202,.111),(1.612,.200,.104)): bars.append(tube([(x,Y(x,b),z+(.012*(abs(x)/.11)**2 if z>1.63 else .018*(abs(x)/.11)**2)) for x in(-w,-w*.72,-w*.36,0,w*.36,w*.72,w)],.0043))
for s in(-1,1): bars+=[tube([(s*.119,hy-.050,1.735),(s*.122,hy-.080,1.71),(s*.112,Y(.112,.196),1.681),(s*.108,Y(.108,.202),1.645),(s*.098,Y(.098,.200),1.628)],.0043),tube([(s*.041,Y(.041,.196)+.001,1.670),(s*.040,Y(.04,.203),1.64),(s*.036,Y(.036,.2),1.613)],.004),tube([(s*.076,Y(.076,.196),1.672),(s*.074,Y(.074,.203),1.645),(s*.068,Y(.068,.2),1.618)],.004)]
mask=join(bars,'mask')
strap=[]
for s in(-1,1): strap.append(tube([(s*.112,hy-.012,1.655),(s*.088,hy-.055,1.618),(s*.045,hy-.098,1.592),(0,hy-.112,1.588)],.0045,'st'))
strap.append(ball((0,hy-.104,1.592),(.034,.02,.021))); strap=join(strap,'strap')
# visor: a curved sheet behind the bars
bm=bmesh.new(); N=16; r=[[bm.verts.new((x:=(-1+2*i/N)*.108,hy-.137+(x/.118)**2*.082+(.008 if j==0 else 0),1.756-.06*j/4)) for i in range(N+1)] for j in range(5)]
for j in range(4):
    for i in range(N): bm.faces.new((r[j][i],r[j+1][i],r[j+1][i+1],r[j][i+1]))
me=bpy.data.meshes.new('visor'); bm.normal_update(); bm.to_mesh(me); bm.free(); vis=bpy.data.objects.new('visor',me); col.objects.link(vis)
belt=slab('belt',[up(1.004),dn(.958)],.0225,keep=lambda c:abs(c.x)<.3); mod(belt,'SMOOTH',factor=.5,iterations=4); mod(belt,'SOLIDIFY',thickness=.006,offset=0)
# ---- an official's head: hair at the back, a white cap
skull=cut('sk',lambda c:c.z>1.595 and (c.z>1.77 or c.y>-.004 or abs(c.x)>.07)); 
bm=bmesh.new(); NU=36; g=[]
for j in range(9):
    w=j/8*math.pi/2; g.append([bm.verts.new((math.sin(2*math.pi*i/NU)*.101*math.cos(w)**.8,.0-math.cos(2*math.pi*i/NU)*.122*math.cos(w)**.8,1.735+.098*math.sin(w))) for i in range(NU)])
for j in range(8):
    for i in range(NU): bm.faces.new((g[j][i],g[j][(i+1)%NU],g[j+1][(i+1)%NU],g[j+1][i]))
pr=None
for j in range(6):
    t=j/5; row=[bm.verts.new((x:=(-1+2*i/14)*.085*(1-.25*t*t),-.118+(x/.101)**2*.055-.075*t*(1-(x/.1)**2*.5),1.739-.016*t-.9*x*x*(1+t))) for i in range(15)]
    if pr: [bm.faces.new((pr[i],pr[i+1],row[i+1],row[i])) for i in range(14)]
    pr=row
bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); me=bpy.data.meshes.new('cap'); bm.normal_update(); bm.to_mesh(me); bm.free(); cap=bpy.data.objects.new('cap',me); col.objects.link(cap); act(cap); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(); bpy.ops.object.mode_set(mode='OBJECT'); mod(cap,'SOLIDIFY',thickness=.003,offset=0)
parts=dict(jersey=(jer,0),pants=(pan,1),sock=(sock,2),shoe=(shoe,3),skin=(skin,4),glove=(glove,5),helmet=(hel,6),mask=(mask,7),strap=(strap,8),visor=(vis,9),sole=(sole,10),under=(under,11),belt=(belt,12),cap=(cap,13),skull=(skull,14),eyes=(eyes,15))
bpy.data.objects.remove(pad)
for n,(o,i) in parts.items():
    smooth(o); o['part']=i; a=o.data.attributes.new('part','FLOAT','POINT'); a.data.foreach_set('value',[float(i)]*len(o.data.vertices)); print(n,len(o.data.vertices),len(o.data.polygons))
body.hide_render=True; body.hide_viewport=False
COL={0:(.06,.2,.14),1:(.75,.72,.62),2:(.9,.9,.88),3:(.05,.05,.05),4:(.5,.3,.2),5:(.85,.85,.83),6:(.03,.12,.09),7:(.6,.42,.15),8:(.9,.9,.9),9:(.05,.05,.07),10:(.8,.8,.8),11:(.05,.05,.05),12:(.05,.05,.05),13:(.9,.9,.9),14:(.1,.07,.05),15:(.9,.9,.9)}
for n,(o,i) in parts.items():
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*COL[i],1); b.inputs['Roughness'].default_value=.18 if i in(6,9) else .35 if i==7 else .7
    if i==6: b.inputs['Coat Weight'].default_value=1
    if i==4: m=body.data.materials[0]
    o.data.materials.clear(); o.data.materials.append(m)
bpy.ops.wm.save_as_mainfile(filepath=OUT+'player.blend')
def view(path,cams,res=(1600,1100)):
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.55,.62,.7,1);bg.inputs[1].default_value=.7
    for e,r in((3.6,(.7,.2,.6)),(1.2,(1.0,-.4,-2.2))): l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN'));l.data.energy=e;l.data.angle=.05;l.rotation_euler=r;col.objects.link(l)
    S.render.engine='BLENDER_EEVEE';S.render.resolution_x,S.render.resolution_y=res;S.view_settings.view_transform='AgX'
    for i,(loc,tgt,sc) in enumerate(cams):
        c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));col.objects.link(c);S.camera=c;c.data.type='ORTHO';c.data.ortho_scale=sc;c.location=loc;c.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();S.render.filepath=path+f'{i}.png';bpy.ops.render.render(write_still=True)
P='/private/tmp/claude-501/s/262836539225/scratchpad/pl'
for o in(cap,skull): o.hide_render=True
view(P,[((-1.6,-3,1.5),(0,0,.95),2.1),((1.8,2.6,1.6),(0,0,.95),2.1),((-.5,-1.2,1.75),(0,0,1.62),.62),((0,-3,1.15),(0,0,1.15),.95)],(900,800))
