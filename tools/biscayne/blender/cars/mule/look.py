"""Quick pictures of the built pieces without the game (Eevee, a grey studio): blender -b --python look.py -- <npz> <out.jpg> "x,y,z,lx,ly,lz,fov;..." [parts]
With CHROME=1 everything that is sheet becomes a mirror in a striped room: the stripes must run straight and unbroken along the flank from lamp to lamp."""
import bpy, sys, os, numpy as np, math
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; D = np.load(a[0]); out = a[1]; cams = [[float(v) for v in c.split(',')] for c in a[2].split(';')]; want = a[3].split(',') if len(a) > 3 and a[3] else None
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
COL = dict(paint=(.10, .33, .36), paint2=(.72, .67, .52), glass=(.1, .12, .12), chrome=(.6, .6, .6), rubber=(.02, .02, .02), under=(.02, .02, .02), grille=(.02, .02, .02), tail=(.4, .01, .01), brake=(.5, .01, .01), left=(.7, .3, .03), right=(.7, .3, .03), amber=(.7, .3, .03), redglass=(.4, .01, .01), reverse=(.6, .6, .6), clear=(.6, .65, .7), reflector=(.7, .7, .7), low=(.8, .8, .7), mirror=(.8, .8, .8), tyre=(.03, .03, .03), leather=(.2, .1, .05), plastic=(.03, .03, .03), satin=(.5, .5, .5), cloth=(.1, .1, .1), dark=(.015, .015, .015))
def mat(name, c, ro=.5, me=0): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = me; return m
CHROME = os.environ.get('CHROME') == '1'
def mesh(name, P, N, m, C, M=None):
    if M is not None: P, N = P @ M[0].T + M[1], N @ M[0].T
    n = len(P); me = bpy.data.meshes.new(name); me.from_pydata(P.reshape(-1, 3).tolist(), [], np.arange(n * 3).reshape(-1, 3).tolist()); ks = sorted(set(m)); idx = np.zeros(n, int)
    for i, k in enumerate(ks):
        if k in ('gen', 'genm', 'texpaint', 'skin') or want == ['cabin'] and k in ('leather', 'cloth', 'stitch'):
            mm = bpy.data.materials.new(k); mm.use_nodes = True; b = mm.node_tree.nodes['Principled BSDF']; at = mm.node_tree.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; mm.node_tree.links.new(at.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .6; b.inputs['Metallic'].default_value = 1. if k == 'genm' else 0
        else: mm = mat(k, COL.get(k, (.3, .3, .3)), .12 if k in ('chrome', 'glass', 'clear', 'mirror') else .35, 1 if k in ('chrome', 'satin', 'mirror', 'reflector') else 0)
        if CHROME and k in ('paint', 'paint2'): mm = mat('c' + k, (.9, .9, .9), .0, 1)
        me.materials.append(mm); idx[m == k] = i
    me.polygons.foreach_set('material_index', idx); at = me.color_attributes.new('c', 'BYTE_COLOR', 'CORNER'); at.data.foreach_set('color_srgb', C.reshape(-1, 4).astype(np.float32).ravel()); me.normals_split_custom_set(N.reshape(-1, 3).tolist()) if not os.environ.get('NOCN') else None; [setattr(p_, 'use_smooth', False) for p_ in me.polygons] if os.environ.get('NOCN') else None; o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
names = sorted({f.split('.')[0] for f in D.files}); G = lambda k, M=None, sel=None: (lambda s: mesh(k, D[k + '.P'][s], D[k + '.N'][s], D[k + '.m'][s], D[k + '.C'][s], M))(np.ones(len(D[k + '.P']), bool) if sel is None else sel)
if want == ['cabin']:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import places as L; c_, s_ = math.cos(L.TILT), math.sin(L.TILT); T3 = np.array([[1, 0, 0], [0, c_, -s_], [0, s_, c_]]); W0 = np.array(L.WHEEL)
    for k in names: G(k, {'wheel': (T3, W0), 'lever': (T3, W0), 'stalk': (T3, W0), 'mirror': (np.eye(3), np.array([0, 1.60, .50])), 'charm': (np.eye(3), np.array([-.02, 1.565, .505])), 'needle': (np.eye(3), np.array([L.DIALC[0] + L.DIALX, L.DIALC[1], L.DIALC[2] - .01])), 'small': (np.eye(3), np.array(L.DIALC))}.get(k))
    B = np.load(os.path.join(os.path.dirname(a[0]), 'mule_body.npz')); D2, D = D, B; q = np.isin(B['body.m'], ['paint', 'paint2', 'rubber', 'chrome', 'gen', 'texpaint']); G('body', None, q)
elif want: [G(k) for k in want if k in names]
else:
    G('body'); f = np.diag([-1., 1, -1]); I = np.eye(3)
    for i, (x, z) in enumerate(((.825, 1.68), (-.825, 1.68), (.81, -1.68), (-.81, -1.68))):
        M = (I if x > 0 else f, np.array([x, .365, z])); G('wheel', M); G('still', M); c = ('cap0', None, 'cap1', 'cap0')[i]
        if c: G(c, M)
        G('tyre' if z > 0 else 'tyreR', M)
if not CHROME: bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0), rotation=(-math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(mat('g', (.18, .18, .18), .8))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[1], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0]); e = rp.color_ramp.elements; e[0].color = (.12, .11, .10, 1); e[0].position = .0; e[1].color = (.35, .5, .8, 1); e[1].position = .9; q = e.new(.06); q.color = (.9, .9, .88, 1); bg.inputs[1].default_value = .8
if CHROME: # a room striped all round: level bands below and above, the horizon white
    e = rp.color_ramp.elements; [e.remove(e[-1]) for _ in range(len(e) - 1)]; rp.color_ramp.interpolation = 'CONSTANT'; e[0].position = 0; e[0].color = (.02, .02, .02, 1)
    for i in range(1, 30): q = e.new(i / 30); q.color = (.9, .9, .9, 1) if i % 2 else (.02, .02, .02, 1)
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -.55; mr.inputs[2].default_value = .55; nt.links.new(sp.outputs[1], mr.inputs[0]); nt.links.new(mr.outputs[0], rp.inputs[0]); bg.inputs[1].default_value = 1.
s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.2; s.angle = .01; o = bpy.data.objects.new('s', s); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((-.55, -.75, -.6)).to_track_quat('-Z', 'Y'); sc.collection.objects.link(o)
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.clip_start = .02; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 24; sc.render.resolution_x, sc.render.resolution_y = 1200, 750; sc.render.image_settings.file_format = 'JPEG'; sc.view_settings.view_transform = 'AgX'
for i, (x, y, z, lx, ly, lz, fov) in enumerate(cams):
    p, l = Vector((x, y, z)), Vector((lx, ly, lz)); d = (l - p).normalized(); r = d.cross(Vector((0, 1, 0))).normalized(); u = r.cross(d); from mathutils import Matrix
    co.matrix_world = Matrix(((r.x, u.x, -d.x, p.x), (r.y, u.y, -d.y, p.y), (r.z, u.z, -d.z, p.z), (0, 0, 0, 1))); cam.angle = math.radians(fov); sc.render.filepath = f'{out}.{i}.jpg'; bpy.ops.render.render(write_still=True)
