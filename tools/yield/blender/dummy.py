"""The crash-test dummy: eight pieces, each along +y from its first joint (0) to its second, z ahead. Writes public/yield/dummy.gz. Run: blender -b -P tools/yield/blender/dummy.py -- [picture.png]"""
import bpy, bmesh, math, json, gzip, sys, os
from mathutils import Vector, Matrix
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
SKIN, JOINT, VEST, MARK, BLACK, SHOE = (.80, .36, .10), (.045, .045, .05), (.86, .47, .06), (.88, .84, .74), (.012, .012, .013), (.03, .03, .033)
bpy.ops.wm.read_factory_settings(use_empty=True)
OUT = {}
def loft(rings, seg=20, cap=True):
    """rings: (y, half width, half depth, x, z, squareness)"""
    bm = bmesh.new(); R = []
    for y, a, b, x, z, q in rings:
        r = []
        for i in range(seg):
            t = i / seg * 2 * math.pi; c, s = math.cos(t), math.sin(t); e = 2 / q; r.append(bm.verts.new((x + a * math.copysign(abs(c) ** e, c), y, z + b * math.copysign(abs(s) ** e, s))))
        R.append(r)
    for u, v in zip(R, R[1:]):
        for i in range(seg): bm.faces.new((u[i], u[(i + 1) % seg], v[(i + 1) % seg], v[i]))
    if cap: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def ball(c, r, seg=16, sc=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg * 2 // 3, radius=r, matrix=Matrix.Translation(c) @ Matrix.Diagonal((*sc, 1))); return bm
def piece(name, parts, sub=1):
    obs = []
    for bm, col, rough, s in parts:
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o['col'] = col; o['ro'] = rough
        if s: m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = s
        for p in me.polygons: p.use_smooth = True
        obs.append(o)
    OUT[name] = obs
def quarters(c, r, n, ny=7):
    """the target on a dummy's head: four quarters, black and yellow"""
    out = []; n = Vector(n).normalized(); u = n.cross(Vector((0, 1, 0))).normalized(); w = u.cross(n)
    for k in range(4):
        bm = bmesh.new(); o = bm.verts.new(c); a = [bm.verts.new(Vector(c) + (u * math.cos(t) + w * math.sin(t)) * r - n * .006) for t in [(k + i / ny) * math.pi / 2 for i in range(ny + 1)]]
        for p, q in zip(a, a[1:]): bm.faces.new((o, p, q))
        out.append((bm, BLACK if k % 2 else MARK, .45, 0))
    return out
# head: 0 = base of the neck, its crown at .29
head = loft([(.085, .045, .050, 0, .020, 2), (.10, .060, .072, 0, .034, 2.2), (.135, .070, .092, 0, .022, 2.3), (.18, .077, .100, 0, .008, 2.2), (.225, .078, .100, 0, .000, 2.1), (.265, .066, .084, 0, -.004, 2), (.288, .038, .048, 0, -.006, 2)])
nose = loft([(.135, .010, .010, 0, .118, 2), (.150, .014, .016, 0, .118, 2), (.175, .009, .010, 0, .110, 2), (.195, .006, .006, 0, .102, 2)], 10)
neck = [(loft([(y, .047, .047, 0, .004, 2), (y + .014, .047, .047, 0, .004, 2)], 18), JOINT, .7, 1) for y in (-.01, .012, .034, .056)] + [(loft([(-.02, .034, .034, 0, .004, 2), (.10, .034, .034, 0, .010, 2)], 14), (.5, .5, .52), .35, 0)]
seam = loft([(.196, .0795, .1025, 0, .0055, 2.15), (.201, .0795, .1025, 0, .0045, 2.15)], 28)
eyes = [(ball((s * .030, .188, .094), .0085, 10, (1.25, .8, .6)), BLACK, .2, 0) for s in (1, -1)]
piece('head', [(head, SKIN, .55, 1), (nose, SKIN, .55, 1), (seam, JOINT, .6, 0)] + neck + eyes + quarters((.0835, .190, -.005), .027, (1, 0, 0)) + quarters((-.0835, .190, -.005), .027, (-1, 0, 0)) + quarters((0, .245, .0925), .021, (0, .38, 1)))
# torso: 0 = waist, 1 = base of the neck at .41
tor = loft([(-.03, .125, .090, 0, .02, 2.6), (.03, .140, .100, 0, .02, 2.6), (.13, .155, .112, 0, .012, 2.8), (.24, .172, .118, 0, .004, 2.8), (.32, .170, .105, 0, -.006, 2.8), (.375, .135, .075, 0, -.014, 2.5), (.405, .070, .052, 0, -.012, 2)], 24)
ribs = [(loft([(y, w, d, 0, z, 2.8), (y + .008, w, d, 0, z, 2.8)], 28), JOINT, .6, 0) for y, w, d, z in ((.085, .1525, .1105, .0155), (.16, .1655, .1185, .0095), (.235, .1755, .1215, .0045))]
piece('torso', [(tor, VEST, .7, 1)] + ribs + quarters((.085, .285, .117), .030, (.12, .1, 1)) + quarters((-.085, .285, .117), .030, (-.12, .1, 1)) + [(ball((s * .185, .335, -.012), .058, 14), JOINT, .5, 0) for s in (1, -1)])
# hips: across, from the right joint to the left, .26 apart; here y runs up from the hips to the waist
piece('hips', [(loft([(-.085, .120, .088, 0, .01, 2.6), (-.03, .165, .108, 0, .008, 2.8), (.03, .160, .105, 0, .008, 2.8), (.075, .130, .092, 0, .012, 2.6)], 22), (.10, .105, .115), .8, 1)])
def limb(name, L, a, m, b, col, extra=(), q=2.0, bow=0):
    piece(name, [(loft([(.035, a * .72, a * .72, 0, 0, q), (.06, a, a, 0, 0, q), (L * .36, m, m * 1.04, 0, bow, q), (L - .065, b, b, 0, 0, q), (L - .04, b * .74, b * .74, 0, 0, q)], 16), col, .55, 1), (ball((0, L, 0), b * .98, 14), JOINT, .45, 0), (loft([(.0, a * .55, a * .55, 0, 0, 2), (L, b * .55, b * .55, 0, 0, 2)], 10), (.5, .5, .52), .35, 0)] + list(extra))
limb('arm', .296, .050, .052, .040, SKIN)
hand = [(loft([(.262, .020, .026, 0, 0, 2.6), (.285, .019, .040, 0, .004, 3), (.325, .018, .043, 0, .006, 3), (.350, .017, .038, 0, .010, 3)], 14), SKIN, .6, 1)] + [(loft([(.338, .012, .0105, -.004, z, 2), (.366, .012, .0105, -.016, z, 2), (.384, .0115, .010, -.038, z, 2), (.376, .010, .009, -.056, z, 2)], 8), SKIN, .6, 1) for z in (-.026, -.004, .018, .040)] + [(loft([(.285, .012, .012, -.008, .044, 2), (.312, .011, .011, -.024, .060, 2), (.332, .009, .009, -.036, .060, 2)], 8), SKIN, .6, 1)]
limb('fore', .283, .042, .044, .030, SKIN, hand)
limb('thigh', .439, .082, .080, .056, SKIN, [], 2.1, .008)
shoe = [(loft([(.340, .046, .060, 0, .008, 2.4), (.372, .050, .085, 0, .030, 2.8), (.405, .052, .140, 0, .070, 3), (.428, .052, .146, 0, .074, 3.2)], 18), SHOE, .6, 1), (loft([(.424, .054, .149, 0, .074, 3.2), (.438, .054, .149, 0, .074, 3.2)], 18), (.5, .48, .44), .8, 0)]
limb('shin', .344, .056, .060, .040, SKIN, shoe, 2.1, -.010)
dg = bpy.context.evaluated_depsgraph_get(); data = {}
for k, obs in OUT.items():
    P, N, C, I = [], [], [], []
    for o in obs:
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); base = len(P) // 3; nm = me.vertex_normals
        for v in me.vertices: P += [round(x, 4) for x in v.co]; N += [round(x, 3) for x in nm[v.index].vector]; C += [*o['col'], o['ro']]
        for t in me.loop_triangles: I += [base + i for i in t.vertices]
    data[k] = {'p': P, 'n': N, 'c': [round(x, 3) for x in C], 'i': I}
with gzip.open(ROOT + '/public/yield/dummy.gz', 'wt') as f: json.dump(data, f, separators=(',', ':'))
print('dummy', {k: len(v['i']) // 3 for k, v in data.items()}, os.path.getsize(ROOT + '/public/yield/dummy.gz') // 1024, 'KB')
if '--' in sys.argv and sys.argv[sys.argv.index('--') + 1:]:
    pose = {'head': [(0, 1.38, 0)], 'torso': [(0, .97, 0)], 'hips': [(0, .90, 0)], 'arm': [(s * .2, 1.30, 0, math.pi) for s in (1, -1)], 'fore': [(s * .2, 1.0, 0, math.pi) for s in (1, -1)], 'thigh': [(s * .1, .86, 0, math.pi) for s in (1, -1)], 'shin': [(s * .1, .42, 0, math.pi) for s in (1, -1)]}
    for k, obs in OUT.items():
        for j, p in enumerate(pose[k]):
            for o in obs:
                q = o if j == 0 else o.copy();
                if j: bpy.context.collection.objects.link(q)
                m = Matrix.Translation(p[:3]) @ (Matrix.Diagonal((1, -1, 1, 1)) if len(p) > 3 else Matrix()); q.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'X') @ m
        for o in obs:
            mt = bpy.data.materials.new('m'); mt.use_nodes = True; b = mt.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*o['col'], 1); b.inputs['Roughness'].default_value = o['ro']; o.data.materials.append(mt)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.render.resolution_x, s.render.resolution_y = 900, 900; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .55, .6, 1)
    try: pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(d, 'use', True) for d in pr.devices]; s.cycles.device = 'GPU'
    except Exception: pass
    l = bpy.data.lights.new('l', 'SUN'); l.energy = 3; lo = bpy.data.objects.new('l', l); lo.rotation_euler = (.8, .2, .5); bpy.context.collection.objects.link(lo); c = bpy.data.cameras.new('c'); c.lens = 62; co = bpy.data.objects.new('c', c); co.location = (1.7, -3.0, 1.5); co.rotation_euler = (Vector((0, 0, .95)) - co.location).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(co); s.camera = co; s.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
