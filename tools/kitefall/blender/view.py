"""look at parts without the game: blender -b -P tools/kitefall/blender/view.py -- out.png module part[:turn[:height[:lod]]] ...   (four to a row)"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import importlib
a=sys.argv[sys.argv.index('--')+1:]; bpy=__import__('bpy'); bpy.ops.wm.read_factory_settings(use_empty=True)
from kitlib import *
import kitlib
for m in a[1].split('+'): importlib.import_module(m)
def srgb(c): return tuple(((v/12.92) if v<=.04045 else ((v+.055)/1.055)**2.4) for v in(((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255))
TINT=int(os.environ.get('TINT','d8402c'),16); MT={}
def mat(i):
    if i in MT: return MT[i]
    s=SLOTS[i]; m=bpy.data.materials.new(s['n']+'_v'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; c=srgb(TINT if s['t'] and s['c']==0xffffff else s['c']); b.inputs['Base Color'].default_value=(*c,1); b.inputs['Metallic'].default_value=s['metal']; b.inputs['Roughness'].default_value=.12 if s['n'] in('cpaint','cglass') else .6
    if s['glow']: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=s['glow']
    MT[i]=m; return m
from mathutils import Euler
sc=bpy.context.scene; n=len(a)-2; cols=min(n,int(os.environ.get('COLS','4'))); rows=-(-n//cols); gap=float(os.environ.get('GAP','6'))
R=Matrix.Rotation(pi/2,4,'X')
for q,w in enumerate(a[2:]):
    w=w.split(':'); P=PARTS[w[0]]; ob=[]; L=P.far if len(w)>3 and w[3]=='1' else P.near
    if w[0].startswith('car') and w[0][3:].isdigit():
        C=PARTS['cw'+w[0][3:]]; d={'car1':'SQ','car2':'EM','car3':'ME'}[w[0]]; d=getattr(importlib.import_module('cars'),d); W=importlib.import_module('cars').keys(d['W'])
        for z,r in zip(d['ax'],d['rad']):
            for s in(1,-1): M=Matrix.Translation((s*(W(z)-.145),r,z))@Matrix.Rotation(0 if s>0 else pi,4,'Y')@Matrix.Scale(r/.36,4); L=L+[([M@v for v in o[0]],[M.to_3x3().normalized()@v for v in o[1]],*o[2:]) for o in(C.far if len(w)>3 and w[3]=='1' else C.near)]
    g=bpy.data.objects.new('g',None); sc.collection.objects.link(g); g.location=((q%cols)*gap,0,-(q//cols)*gap*.72); g.rotation_mode='QUATERNION'; g.rotation_quaternion=(Matrix.Rotation(float(w[2]) if len(w)>2 and w[2] else .28,3,'X')@Matrix.Rotation(float(w[1]) if len(w)>1 and w[1] else .6,3,'Z')).to_quaternion()
    for i,o in enumerate(L):
        me=bpy.data.meshes.new('m'); me.from_pydata([tuple(R@v) for v in o[0]],[],o[3]); me.materials.append(mat(o[4])); me.shade_smooth(); me.normals_split_custom_set_from_vertices([tuple(R.to_3x3()@v) for v in o[1]]); x=bpy.data.objects.new('o',me); sc.collection.objects.link(x); x.parent=g
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=max(cols*gap,rows*gap*.72*1.0*(16/9 if False else 1)); cy=float(os.environ.get('CY','.6')); cam.location=((cols-1)*gap/2,-40,-(rows-1)*gap*.72/2+cy); cam.rotation_euler=(pi/2,0,0)
for e,r,c in((3.2,(.7,.2,.5),(1,.96,.9)),(1.0,(1.0,0,-1.2),(.8,.9,1))): l=bpy.data.objects.new('l',bpy.data.lights.new('l','SUN')); l.data.energy=e; l.data.color=c; l.rotation_euler=r; sc.collection.objects.link(l)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree; t=nt.nodes.new('ShaderNodeTexGradient'); tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,-pi/2,0); mp.inputs['Location'].default_value=(.5,0,0); rp=nt.nodes.new('ShaderNodeValToRGB'); e=rp.color_ramp.elements; e[0].color=(.12,.12,.13,1); e[0].position=.46; e[1].color=(.75,.85,1,1); e[1].position=.54
nt.links.new(tc.outputs['Generated'],mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'],t.inputs['Vector']); nt.links.new(t.outputs[-1],rp.inputs[0]); nt.links.new(rp.outputs[0],nt.nodes['Background'].inputs[0])
sc.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.eevee.taa_render_samples=16; k=1700/ (cols*gap); sc.render.resolution_x=1700; sc.render.resolution_y=int(rows*gap*.72*k); sc.view_settings.view_transform='Standard'; sc.render.filepath=a[0]; bpy.ops.render.render(write_still=True)
for q in a[2:]: o=PARTS[q.split(':')[0]]; print(q,'tris',sum(len(l[3]) for l in o.near),'far',sum(len(l[3]) for l in o.far))
