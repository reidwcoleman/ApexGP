"""Fans for the stands, photographed from the scanned Rocketbox people (MIT): 14 people, four poses each (standing, clapping, both arms up, one arm up), a little from below as the field sees them.
for i in 0 1 2; do blender -b --python blender/hardcount/crowd.py -- $i 3 & done -> assets-src/hardcount/fans/*.png, then tools/hardcount/pictures.py packs them"""
import bpy,math,os,sys
from mathutils import Matrix,Vector
G=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['0','1']; I,N=int(G[0]),int(G[1])
A=os.path.expanduser('~/ApexGP/assets-src/rocketbox/'); O=os.path.expanduser('~/ApexGP/assets-src/hardcount/fans/'); os.makedirs(O,exist_ok=True)
P=['Male_Adult_01','Male_Adult_05','Male_Adult_07','Male_Adult_08','Male_Adult_10','Male_Adult_12','Male_Adult_14','Male_Adult_16','Delivery_Male_01','Female_Adult_01','Female_Adult_02','Female_Adult_04','Female_Adult_05','Male_Adult_15']
for k,n in enumerate(P):
    if k%N!=I: continue
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=A+f'avatars/{n}/{n}.fbx'); S=bpy.context.scene; arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); mesh=[o for o in bpy.data.objects if o.type=='MESH']; g='f' if n.startswith('F') else 'm'
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=(.8,.88,1,1);b.inputs[1].default_value=.85
    for e,r in((2.6,(.75,.25,.5)),(1.,(1.1,-.3,-1.))): l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN'));l.data.energy=e;l.rotation_euler=r;S.collection.objects.link(l)
    S.render.engine='BLENDER_EEVEE';S.render.film_transparent=True;S.render.resolution_x,S.render.resolution_y=160,256;S.view_settings.view_transform='Standard'; c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(c);S.camera=c;c.data.type='ORTHO';c.data.ortho_scale=2.32
    # stand him easily, then put his arms where a crowd's arms go: each bone turned about its own joint until it points the right way
    old=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=A+f"anims/{g}_{'idle_breathe_01' if k%2 else 'idle_neutral_03'}.max.fbx"); new=[o for o in bpy.data.objects if o not in old]; src=next(o for o in new if o.type=='ARMATURE'); ac=src.animation_data.action; arm.animation_data_create(); arm.animation_data.action=ac
    try: arm.animation_data.action_slot=src.animation_data.action_slot
    except Exception: pass
    for o in new: o.hide_render=True
    r=ac.frame_range; S.frame_set(int(r[0]+(r[1]-r[0])*.3)); bpy.context.view_layer.update(); PB=arm.pose.bones; keep={b.name:b.matrix_basis.copy() for b in PB}; arm.animation_data.action=None
    for b in PB: b.matrix_basis=keep[b.name]
    bpy.context.view_layer.update(); W=lambda q:arm.matrix_world@PB['Bip01 '+q].head; hd=W('Pelvis'); ft=min((arm.matrix_world@PB[q].tail).z for q in('Bip01 L Foot','Bip01 R Foot')); L=W('L Thigh')-W('R Thigh'); L.z=0; L.normalize(); U=Vector((0,0,1)); F=L.cross(U); an=math.atan2(L.y,L.x); F=Vector((math.sin(an),-math.cos(an),0))
    def aim(b,ch,l,u,f):
        s=1 if b[0]=='L' else -1; d=(L*l*s+U*u+F*f).normalized(); h,t=W(b),W(ch); q=(t-h).rotation_difference(d).to_matrix().to_4x4(); PB['Bip01 '+b].matrix=arm.matrix_world.inverted()@(Matrix.Translation(h)@q@Matrix.Translation(-h)@(arm.matrix_world@PB['Bip01 '+b].matrix)); bpy.context.view_layer.update()
    j=lambda n:((k*37+n*53)%17)/17-.5
    def side(c,up,fo): aim(c+' UpperArm',c+' Forearm',*up); aim(c+' Forearm',c+' Hand',*fo); 
    down=((.16,-1,.02),(.06,-1,.28)); clap=((.3,-.75,.5),(-.62,.42,.62)); high=lambda n:((.5+.3*j(n),.85,.15),(.02+.3*j(n+1),1,.12)); hip=((.62,-.75,-.12),(-.62,-.5,.25)); shout=((.55,-.45,.6),(-.62,.85,.1))
    sets=[(hip if k%5==2 else down,down),(clap,clap),(high(1),high(3)),(high(5),[down,shout,clap][k%3])]
    for i,(l,r) in enumerate(sets):
        for b in PB: b.matrix_basis=keep[b.name]
        bpy.context.view_layer.update(); side('L',*l); side('R',*r)
        c.location=(hd.x+F.x*6,hd.y+F.y*6,ft+1.0-.9); c.rotation_euler=(math.pi/2+.15,0,an); S.render.filepath=O+f'{k}_{i}.png'; bpy.ops.render.render(write_still=True)
