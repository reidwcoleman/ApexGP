"""Real car models (openly licensed: tools/passo/cars.sources.json says whose) -> Passo Nero's own car files.

  blender -b -P tools/passo/blender/real.py -- corvara [--view /abs/prefix]

Turned nose to +Y and set on the ground at true length; makers' badges, names and plates taken off; every face sorted
into the game's materials; wheels lifted off and centred; three levels of detail that keep the first one's normals;
shade baked in; packed 20 bytes a vertex (carlib's 16 + colour and roughness for the plain materials)."""
import sys, os, json, math, re, struct
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import carlib as C
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')); SRC = os.path.join(ROOT, 'assets-src', 'passo', 'cars'); OUT = os.path.join(ROOT, 'public', 'passo', 'cars')
ARGS = sys.argv[sys.argv.index('--') + 1:]; ID = ARGS[0]; VIEW = ARGS[ARGS.index('--view') + 1] if '--view' in ARGS else None
from carpack import MATS, M, pack, tree_of
G = lambda r, g, b, ro, me=0: ('genm' if me else 'gen', (r, g, b, ro))
BLACK, SATIN = G(.012, .012, .013, .55), G(.02, .02, .021, .4)
CFG = dict(
    corvara=dict(L=4.50, nose=-1, axle=('Cylinder.000_', 'Cylinder.000_'), front='Cylinder.001_', drop=r'^Plane_0|^boot\.011|^boot\.007|^Plane\.00[56]|^boot\.003',
        mats={'paint': 'paint', 'plastic': 'plastic', 'silver': 'dark', 'full_black': BLACK, 'window': 'glass', 'glass': 'clear', 'lights': 'head', 'tex_shiny': ('texl', 0), 'rubber': 'rubber', 'Material.001': 'accent'}, wheel={'silver': 'rim', 'plastic': 'dark'}, parts=[(r'^bumper_front.*_\d', 'silver', 'chrome'), (r'^Plane\.003', None, 'chrome'), (r'^Plane\.004', None, 'plastic')], cells=['tex_shiny']),
    kaido=dict(L=4.36, nose=-1, axle=('Object_14|Object_15|Object_18|Object_13', 'Object_16|Object_17|Object_18|Object_13'), wheelparts='Object_1[45678]$', drop=r'^$',
        mats={'280z_CarPaint': 'paint', '280z_Carbon': 'carbon', '280z_Windows': 'glass', '280z_Plastic': 'plastic', '280z_Chrome': 'chrome', '280z_Blackout': BLACK, '280z_Headlight_lamp': 'head', '280z_Brake_lamp': 'stop', '280z_Reverse_lamp': 'reverse', '280z_Turnsignal_lamp': 'amber', '280z_Lens': ('texl', 0), '280z_Textures': SATIN, '280z_Brakes': 'disc', 'SSR_Rim': 'rim', 'SSR_Tire': 'rubber'}, wheel={}, parts=[], cells=['280z_Lens']),
    brenner=dict(L=4.74, nose=1, axle=('Front Left Wheel|Front Left Brake|Front Right Wheel|Front Brake', 'Rear Left Wheel|Rear Left Brake|Rear Right Wheel|Rear Right Brake'), wheelparts='(Front|Rear) (Left|Right) (Wheel|Brake)|Front Brake Caliper', drop=r'^5\.2L|^Engine B|^Radiator|Bolts|License|^Hood_Engine|^Hood_Gray|^Hood_Badge|^boot_ok_Badge|^boot_ok_Chrome|^Hood_Chrome|^boot_ok_Leather|^Steering Wheel_Stickers|^Interior Stitching_Stitch',
        mats={'Body_Color': 'paint', 'Painted_Black': 'gloss', 'Black': BLACK, 'Black_Metal': 'plastic', 'Dark_Metal': 'dark', 'Aluminium': G(.42, .43, .42, .42, 1), 'Chrome': 'chrome', 'Glass': 'glass', 'Lights_Glass': 'clear', 'Taillights': 'tail', 'Brake_Lights': 'stop', 'Rear_Lights_Housing': ('texl', 0), 'Low_Beams': 'head', 'High_Beams': 'head', 'Day_Lights': 'head', 'Right_Indicator__Blinker': 'amber', 'Left_Indicator__Blinker': 'amber', 'Reverse_Lights': 'reverse', 'Splitter': 'carbon', 'Grille': ('tex', 1), 'Leather': G(.045, .018, .012, .62), 'Dashboard_Put_any_color_you_want_even_leather': G(.02, .02, .021, .7), 'Headliner_any_color_you_want': G(.02, .02, .02, .9), 'Carpet': G(.014, .014, .015, .95), 'Alcantara': G(.03, .03, .03, .95), 'Mirror': 'chrome', 'Brake_Disc': ('tex', 2), 'Chassis': 'accent', 'Tire_Treads': 'rubber', 'Tire_Sidewall': 'tyreside', 'Rim_White': 'rim', 'Tire_Valve': BLACK, 'Badge': 'chrome', 'Screen': BLACK, 'Gauges': BLACK, 'Interior_Trim': 'carbon'}, wheel={'Painted_Black': 'rim', 'Badge': 'dark'}, parts=[], cells=['Rear_Lights_Housing', 'Grille', 'Brake_Disc']),
    falco=dict(L=4.46, nose=1, axle=('car_wheel_F', 'car_wheel_B'), wheelparts='car_wheel', drop=r'shadow|^clearcoat',
        mats={'car_body': ('mask', 0), 'car_glass': 'glass', 'car_tire': 'rubber'}, wheel={'car_body': 'rim'}, parts=[(r'^car_brake', None, 'accent')], cells=[]),
)[ID]

# ------------------------------------------------------------------ in
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{ID}.glb'); sc = bpy.context.scene
def image_of(m, sock='Base Color'):
    for n in (m.node_tree.nodes if m and m.node_tree else []):
        if n.type == 'BSDF_PRINCIPLED':
            q = [n.inputs[sock]]; seen = 0
            while q and seen < 40:
                s = q.pop(0); seen += 1
                for l in s.links:
                    if l.from_node.type == 'TEX_IMAGE': return l.from_node.image
                    q += list(l.from_node.inputs)
def px(im): a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
def samp(a, uv): h, w = a.shape[:2]; x = (np.mod(uv[:, 0], 1) * w).astype(int) % w; y = (np.mod(uv[:, 1], 1) * h).astype(int) % h; return a[y, x]
class Part: pass
parts = []; cells = {}; spin = Matrix.Rotation(math.pi, 4, 'Z') if CFG['nose'] < 0 else Matrix.Identity(4)
for o in list(sc.objects):
    if o.type != 'MESH' or re.search(CFG['drop'], o.name): continue
    me = o.data; m = o.material_slots[0].material; mn = m.name; T = spin @ o.matrix_world; n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); R = np.array(T); co = co.reshape(-1, 3) @ R[:3, :3].T + R[:3, 3]
    me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', t); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); NM = np.linalg.inv(R[:3, :3]).T; cn = cn.reshape(-1, 3) @ NM.T; cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-9)
    uv = np.zeros((len(me.loops), 2), np.float32)
    if me.uv_layers: u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); uv = u.reshape(-1, 2)
    if np.linalg.det(R[:3, :3]) < 0: t = t.reshape(-1, 3)[:, ::-1].ravel()
    p = Part(); p.name = o.name; p.mn = mn; p.P = co[lv[t]].reshape(-1, 3, 3); p.N = cn[t].reshape(-1, 3, 3); p.UV = uv[t].reshape(-1, 3, 2); p.iswheel = bool(re.search(CFG.get('wheelparts', CFG['axle'][0] + '|' + CFG.get('front', 'zzz')), o.name)); parts.append(p)
    if mn in CFG['cells'] and mn not in cells: cells[mn] = (px(image_of(m)), px(image_of(m, 'Emission Color')) if image_of(m, 'Emission Color') else None)
    if ID == 'falco' and mn == 'car_body' and 'falco' not in cells: ims = sorted((i for i in bpy.data.images if i.size[0]), key=lambda i: i.name); print('IMAGES', [(i.name, tuple(i.size)) for i in ims]); cells['falco'] = 1

A = np.concatenate([p.P.reshape(-1, 3) for p in parts]); lo, hi = A.min(0), A.max(0); k = CFG['L'] / (hi[1] - lo[1]); W = np.concatenate([p.P.reshape(-1, 3) for p in parts if p.iswheel]); gz = W[:, 2].min(); cx = (lo[0] + hi[0]) / 2; cy = (lo[1] + hi[1]) / 2; off = np.array([cx, cy, gz], np.float32)
for p in parts: p.P = (p.P - off) * k
hi2 = (hi - off) * k; print('SIZE', ((hi - lo) * k).round(3), 'tris', sum(len(p.P) for p in parts))

# ------------------------------------------------------------------ what each face is made of
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
if ID == 'falco':
    import glob; raw = os.path.join(SRC, 'falco_tex'); dif = px(bpy.data.images.load(f'{raw}/d_3.png')); spc = px(bpy.data.images.load(f'{raw}/d_4.png'))
def sort(p, wheel):
    n = len(p.P); mat = np.zeros(n, np.int32); col = np.full((n, 3, 4), .5, np.float32); uv = np.zeros((n, 3, 2), np.float32); d = CFG['wheel'].get(p.mn) if wheel else None
    if d is None:
        d = CFG['mats'].get(p.mn, BLACK)
        for rx, mm, v in CFG['parts']:
            if re.search(rx, p.name) and (mm is None or mm == p.mn): d = v
    if isinstance(d, str): mat[:] = M[d]
    elif d[0] in ('gen', 'genm'): mat[:] = M[d[0]]; col[:] = np.array(d[1])
    elif d[0] in ('texl', 'tex'): mat[:] = M[d[0]]; c = d[1]; q = np.clip(np.mod(p.UV, 1.0000001), .002, .998); uv[..., 0] = (q[..., 0] + c % 2) / 2; uv[..., 1] = (1 - q[..., 1] + c // 2) / 2
    elif d[0] == 'mask':
        cu = p.UV.mean(1); s = samp(spc, cu); f = samp(dif, cu); green = (s[:, 1] > s[:, 0] * 1.35) & (s[:, 1] > .2); mat[:] = np.where(green, M['paint'], M['gen']); cv = lin(samp(dif, p.UV.reshape(-1, 2))[:, :3]).reshape(n, 3, 3); col[..., :3] = np.maximum(cv, .008); col[..., 3] = .38
        ctr = p.P.mean(1); red = (f[:, 0] > .45) & (f[:, 1] < .35); mat[red & (ctr[:, 1] < -1.6)] = M['tail']; bright = (f[:, :3].min(1) > .55) & (ctr[:, 1] > 1.2); mat[bright] = M['head']
    if p.mn == '280z_Lens':
        c = samp(cells['280z_Lens'][0], p.UV.mean(1)); y = p.P.mean(1)[:, 1]; red = (c[:, 0] > .6) & (c[:, 1] < .32); amb = (c[:, 0] > .6) & (c[:, 1] >= .32) & (c[:, 2] < .4); mat[:] = np.where(red, M['tail'], np.where(amb, M['amber'], np.where(y > 0, M['head'], M['reverse'])))
    if ID == 'falco' and p.mn == 'car_glass': y = p.P.mean(1); mat[y[:, 1] < -1.5] = M['tail']; mat[y[:, 1] > 1.35] = M['head']
    return mat, col, uv
for p in parts: p.mat, p.col, p.uv = sort(p, p.iswheel)

# ------------------------------------------------------------------ simplify, keeping the first normals
def make(P, name): # weld corners into a mesh
    q = np.round(P.reshape(-1, 3) * 20000).astype(np.int64); u, inv = np.unique(q, axis=0, return_inverse=True); return u.astype(np.float32) / 20000, inv.reshape(-1, 3)
def simplify(P, ratio):
    if ratio >= .999 or len(P) < 24: return P
    v, f = make(P, 's'); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; me = bpy.data.meshes.new('s'); me.from_pydata(v.tolist(), [], f.tolist()); me.validate(); o = bpy.data.objects.new('s', me); sc.collection.objects.link(o); md = o.modifiers.new('d', 'DECIMATE'); md.ratio = ratio; md.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); e = o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); t = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', t); c = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', c); r = c.reshape(-1, 3)[t].reshape(-1, 3, 3).copy(); bpy.data.objects.remove(o); return r
def reduce(p, ratio):
    """one part at a lower count: normals, colours and uvs come from the nearest corner of the full part that faces the same way"""
    if ratio >= .999: return p.P, p.N, p.mat, p.col, p.uv
    P = simplify(p.P, ratio)
    if not len(P): return p.P[:0], p.N[:0], p.mat[:0], p.col[:0], p.uv[:0]
    fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12); CP = p.P.reshape(-1, 3); CN = p.N.reshape(-1, 3); q = np.round(CP * 20000).astype(np.int64); q = np.concatenate([q, np.round(CN * 20).astype(np.int64)], 1); _, ui = np.unique(q, axis=0, return_index=True); kd = KDTree(len(ui))
    for i, j in enumerate(ui): kd.insert(CP[j], i)
    kd.balance(); N = np.empty_like(P); pick = np.zeros((len(P), 3), np.int64); memo = {}
    for i in range(len(P)):
        for c in range(3):
            key = P[i, c].tobytes(); L = memo.get(key)
            if L is None: L = memo[key] = [ui[j] for _, j, _ in kd.find_n(P[i, c], 9)]
            best, bs = L[0], -9
            for r, j in enumerate(L):
                s = float(CN[j] @ fn[i]) - r * .03
                if s > bs: best, bs = j, s
            pick[i, c] = best; N[i, c] = CN[best] if bs > .25 else fn[i]
    face = pick[:, 0] // 3; uv = p.uv.reshape(-1, 2)[pick]; return P, N, p.mat[face], p.col.reshape(-1, 4)[pick], uv

def level(ps, budget):
    tot = sum(len(p.P) for p in ps); k = min(1, budget / tot)
    if k < 1: # small parts keep more
        w = [len(p.P) ** .72 for p in ps]; s = budget / sum(w); r = [min(1, a * s / len(p.P)) for a, p in zip(w, ps)]
    else: r = [1] * len(ps)
    r = [1 if hasattr(p, 'keep') and len(p.P) < 9000 and budget > 20000 else q for p, q in zip(ps, r)]; R = [reduce(p, q) for p, q in zip(ps, r)]; return [np.concatenate([x[i] for x in R]) for i in range(5)]

body = [p for p in parts if not p.iswheel]; wh = [p for p in parts if p.iswheel]; info = dict(L=CFG['L'], v=2, lift=0); rw, track, tw, ys, wheels = [], [], [], [], []
for a in (0, 1):
    ps = []
    for p in wh:
        if not re.search(CFG['axle'][a], p.name): continue
        c = p.P.mean(1); keep = c[:, 0] > 0
        if ID == 'corvara': keep &= c[:, 1] < 0
        if ID == 'kaido': keep &= (c[:, 1] > 0) if a == 0 else (c[:, 1] < 0)
        if not keep.any(): continue
        q = Part(); q.name = p.name; q.P, q.N, q.mat, q.col, q.uv = p.P[keep], p.N[keep], p.mat[keep], p.col[keep], p.uv[keep]; q.stat = bool(re.search('Brake Caliper', p.name)) or p.mn == 'Material.001'; ps.append(q)
    ty = np.concatenate([q.P[np.isin(q.mat, [M['rubber'], M['tyreside']])].reshape(-1, 3) for q in ps]); l, h = ty.min(0), ty.max(0); c = (l + h) / 2; r = float(h[2] - l[2]) / 2; ps = [q for q in ps if len(q.P)]
    for q in ps: q.P = q.P - c.astype(np.float32)
    if ID == 'corvara' and a == 0: f = np.concatenate([p.P.reshape(-1, 3) for p in wh if re.search(CFG['front'], p.name) and p.mn == 'rubber']); f = f[f[:, 0] > 0]; c = (f.min(0) + f.max(0)) / 2; c[0] = f[:, 0].mean() if False else .775
    rw.append(round(r, 4)); track.append(round(float(c[0]), 4)); tw.append(round(float(h[0] - l[0]), 4)); ys.append(float(c[1])); wheels.append(ps); print('AXLE', a, 'r %.3f track %.3f y %.3f' % (r, c[0], c[1]), sum(len(q.P) for q in ps))
info.update(rw=rw, track=track, tw=tw, wb=round(ys[0] - ys[1], 4), ax=round((ys[0] + ys[1]) / 2, 4), lods=[], wheels=[])
class _S: pass
skin = BVHTree.FromPolygons(np.concatenate([p.P for p in body]).reshape(-1, 3).tolist(), [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(sum(len(p.P) for p in body))])
class Skin:
    def rear(s, x, z): h = skin.ray_cast(Vector((x, -4, z)), Vector((0, 1, 0))); return h[0], (h[1] if h[1] is not None and h[1].y < 0 else (-h[1] if h[1] is not None else None))
def add(o, m, uvb=None):
    me = o.data; me.calc_loop_triangles(); V = np.array([v.co[:] for v in me.vertices], np.float32); t = np.array([l.vertices[:] for l in me.loop_triangles]); q = Part(); q.name = 'ours'; q.P = V[t]; n = np.cross(q.P[:, 1] - q.P[:, 0], q.P[:, 2] - q.P[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); q.N = np.repeat(n[:, None], 3, 1).astype(np.float32); q.mat = np.full(len(t), M[m], np.int32); q.col = np.full((len(t), 3, 4), .5, np.float32); q.uv = np.zeros((len(t), 3, 2), np.float32); q.keep = 1
    if uvb: q.uv[..., 0] = (q.P[..., 0] - uvb[0]) / uvb[2] + .5; q.uv[..., 1] = (q.P[..., 2] - uvb[1]) / uvb[3] + .5
    body.append(q); bpy.data.objects.remove(o)
def plate(z):
    y = min((Skin().rear(x, z + dz)[0] or Vector((0, 9, 0))).y for x in (-.25, -.12, 0, .12, .25) for dz in (-.05, 0, .05)) - .012; add(C.prism(C.rrect(0, z, .532, .122, .012), 'y', y, y + .03, .003), 'plastic'); add(C.prism(C.rrect(0, z, .52, .11, .008), 'y', y - .0015, y + .001), 'plate', (0, z, .52, .11))
FT = '/System/Library/Fonts/Supplemental/'
if ID == 'corvara': plate(.455); add(C.text(Skin(), 'CORVARA', .058, 0, .655, font=FT + 'Futura.ttc', spacing=1.55, thick=.004), 'chrome'); add(C.text(Skin(), 'T4', .036, 0, .598, font=FT + 'Futura.ttc', thick=.003), 'chrome')
if ID == 'kaido': plate(.575)
if ID == 'brenner': plate(.445); add(C.text(Skin(), 'BRENNER', .042, 0, .715, font=FT + 'Futura.ttc', spacing=1.5, thick=.003), 'chrome')
if ID == 'falco': plate(.40)
import gzip
buf = bytearray(); hi = bytearray(); tree = tree_of(level(body, 60000)[0]); keepview = None
for li, (nb, nw) in enumerate([(CFG.get('hi', 190000), 26000), (42000, 7000), (9000, 1500)]):
    L = level(body, nb); keepview = keepview or L; v, ix, nv, ni = pack(L, tree); info['lods'].append(dict(off=len(buf), v=nv, i=ni)); buf += v + ix; row = []
    for a in (0, 1):
        Lw = level(wheels[a], nw); stp = [q for q in wheels[a] if q.stat]; rest = [q for q in wheels[a] if not q.stat]; A1 = level(rest, nw); B1 = level(stp, 900 if li else 5000) if stp and li < 2 else None; st = np.zeros(len(A1[0]) + (len(B1[0]) if B1 else 0), bool); st[len(A1[0]):] = True; LL = [np.concatenate([x, y]) for x, y in zip(A1, B1)] if B1 else A1; tr = BVHTree.FromPolygons(LL[0].reshape(-1, 3).tolist(), [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(LL[0]))]); v, ix, nv, ni = pack(LL, tr, st, .12); row.append(dict(off=len(buf), v=nv, i=ni)); buf += v + ix
    if li == 0: hi, buf = buf, bytearray()
    info['wheels'].append(row); print('LOD', li, info['lods'][-1], [w['i'] // 3 for w in row])
open(f'{OUT}/{ID}.binz', 'wb').write(gzip.compress(bytes(buf), 9)); open(f'{OUT}/{ID}_hi.binz', 'wb').write(gzip.compress(bytes(hi), 9)); json.dump(info, open(f'{OUT}/{ID}.json', 'w')); print('BYTES', len(buf), len(hi), os.path.getsize(f'{OUT}/{ID}.binz'), os.path.getsize(f'{OUT}/{ID}_hi.binz'))

# the sheet of pictures: 2 x 2 cells, colour + how much it glows
S = np.zeros((2048, 2048, 4), np.float32); S[..., 3] = 0
for i, n in enumerate(CFG['cells']):
    c, e = cells[n]; g = np.linspace(0, 1, 1024, endpoint=False); y, x = np.meshgrid(g, g, indexing='ij'); uv = np.stack([x.ravel(), 1 - y.ravel() - 1e-6], 1); im = samp(c, uv).reshape(1024, 1024, 4).copy(); im[..., 3] = samp(e, uv).reshape(1024, 1024, 4)[..., :3].max(-1) if e is not None else 0
    if ID == 'corvara': im[:700, :, :3] = np.minimum(im[:700, :, :3], .03) # the maker's crest and name
    y0, x0 = (i // 2) * 1024, (i % 2) * 1024; S[y0:y0 + 1024, x0:x0 + 1024] = im
if CFG['cells']: im = bpy.data.images.new('sheet', 2048, 2048, alpha=True); im.pixels.foreach_set(S[::-1].ravel()); im.filepath_raw = f'/tmp/passo_{ID}.png'; im.file_format = 'PNG'; im.save()

# ------------------------------------------------------------------ a look at it
if VIEW:
    for o in list(sc.objects): bpy.data.objects.remove(o)
    cols = dict(paint=(.7, .16, .02), glass=(.02, .03, .04), chrome=(.8, .8, .8), rim=(.6, .6, .6), head=(1, 1, .8), tail=(1, 0, 0), stop=(1, 0, .1), amber=(1, .4, 0), reverse=(.9, .9, 1), clear=(.3, .6, .8), texl=(.8, 0, .4), tex=(.3, .3, .1), accent=(.9, .8, 0), disc=(.5, .5, .55), plastic=(.03, .03, .03), gloss=(.01, .01, .01), dark=(.12, .12, .14), carbon=(.05, .05, .07), gen=(.02, .08, .02), genm=(.2, .3, .3))
    P, N, mat = keepview[:3]; me = bpy.data.meshes.new('b'); me.from_pydata(P.reshape(-1, 3).tolist(), [], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(P))])
    for n in MATS: m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*cols.get(n, (.1, .1, .1)), 1); b.inputs['Roughness'].default_value = .3; me.materials.append(m)
    me.polygons.foreach_set('material_index', mat); me.normals_split_custom_set(N.reshape(-1, 3).tolist()); sc.collection.objects.link(bpy.data.objects.new('b', me))
    for a in (0, 1):
        for sg in (1, -1):
            L = level(wheels[a], 26000); mw = bpy.data.meshes.new('w'); mw.from_pydata(L[0].reshape(-1, 3).tolist(), [], [(3 * i, 3 * i + 1, 3 * i + 2) for i in range(len(L[0]))]); [mw.materials.append(m) for m in me.materials]; mw.polygons.foreach_set('material_index', L[2]); mw.normals_split_custom_set(L[1].reshape(-1, 3).tolist()); o = bpy.data.objects.new('w', mw); o.location = (sg * track[a], ys[a], rw[a]); o.rotation_euler = (0, 0, 0 if sg > 0 else math.pi); sc.collection.objects.link(o)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.7, .75, .8, 1); sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.6, .3, .5); sc.collection.objects.link(sun); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 8; sc.render.resolution_x, sc.render.resolution_y = 860, 520
    for i, (e, t, l) in enumerate([((2.6, -4.2, 1.5), (0, -.6, .6), 45), ((-2.6, 4.2, 1.2), (0, .6, .55), 45), ((0, -4.6, .9), (0, 0, .65), 60), ((4.8, 0, .9), (0, 0, .62), 38)]): cam.data.lens = l; cam.location = e; cam.rotation_euler = (Vector(t) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{VIEW}_{i}.png'; bpy.ops.render.render(write_still=True)
