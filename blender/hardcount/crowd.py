"""Fans for the stands, photographed from the scanned Rocketbox people (MIT): 14 people, four moments each (standing, clapping, two of cheering), a little from below as the field sees them.
blender -b --python blender/hardcount/crowd.py -> assets-src/hardcount/fans/*.png, then tools/hardcount/pictures.py packs them"""
import bpy,math,os
A=os.path.expanduser('~/ApexGP/assets-src/rocketbox/'); O=os.path.expanduser('~/ApexGP/assets-src/hardcount/fans/'); os.makedirs(O,exist_ok=True)
P=['Male_Adult_01','Male_Adult_05','Male_Adult_07','Male_Adult_08','Male_Adult_10','Male_Adult_12','Male_Adult_14','Male_Adult_16','Delivery_Male_01','Female_Adult_01','Female_Adult_02','Female_Adult_04','Female_Adult_05','Male_Adult_15']
for k,n in enumerate(P):
    if all(os.path.exists(O+f'{k}_{i}.png') for i in range(4)): continue
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=A+f'avatars/{n}/{n}.fbx'); S=bpy.context.scene; arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); mesh=[o for o in bpy.data.objects if o.type=='MESH']; g='f' if n.startswith('F') else 'm'
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=(.8,.88,1,1);b.inputs[1].default_value=.85
    for e,r in((2.6,(.75,.25,.5)),(1.,(1.1,-.3,-1.))): l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN'));l.data.energy=e;l.rotation_euler=r;S.collection.objects.link(l)
    S.render.engine='BLENDER_EEVEE';S.render.film_transparent=True;S.render.resolution_x,S.render.resolution_y=160,256;S.view_settings.view_transform='Standard'; c=bpy.data.objects.new('c',bpy.data.cameras.new('c'));S.collection.objects.link(c);S.camera=c;c.data.type='ORTHO';c.data.ortho_scale=2.32
    for i,(a,f) in ((-1,('idle_breathe_01',.3)),*enumerate((('idle_breathe_01' if k%2 else 'idle_neutral_03',.3),('claphands_01',.42),('cheer_01' if k%3 else 'cheer_03',.4),('cheer_03' if k%2 else 'cheer_04',.55)))):
        old=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=A+f'anims/{g}_{a}.max.fbx'); new=[o for o in bpy.data.objects if o not in old]; src=next(o for o in new if o.type=='ARMATURE'); ac=src.animation_data.action; arm.animation_data_create(); arm.animation_data.action=ac
        try: arm.animation_data.action_slot=src.animation_data.action_slot
        except Exception: pass
        for o in new: o.hide_render=True
        if i<0 or os.path.exists(O+f'{k}_{i}.png'): continue
        r=ac.frame_range; S.frame_set(int(r[0]+(r[1]-r[0])*f)); bpy.context.view_layer.update(); hd=arm.matrix_world@arm.pose.bones['Bip01 Pelvis'].head; ft=min((arm.matrix_world@arm.pose.bones[q].tail).z for q in('Bip01 L Foot','Bip01 R Foot')); d=arm.matrix_world.to_3x3()@arm.pose.bones['Bip01 L Thigh'].head-arm.matrix_world.to_3x3()@arm.pose.bones['Bip01 R Thigh'].head; an=math.atan2(d.y,d.x); fx,fy=math.sin(an),-math.cos(an)
        c.location=(hd.x+fx*6,hd.y+fy*6,ft+1.0-.9); c.rotation_euler=(math.pi/2+.15,0,an); S.render.filepath=O+f'{k}_{i}.png'; bpy.ops.render.render(write_still=True)
