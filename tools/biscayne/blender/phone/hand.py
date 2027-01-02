"""The phone in the driver's right hand, as one picture with a hole for the screen (play/ui/phone.ts lays its own page into it).
The hand is the driver's (public/biscayne/cars/driver.*, see tools/biscayne/blender/cars/driver; body: Human Base Meshes, Blender Studio, CC0), its fingers closed until they touch the phone.
  tools/biscayne/heavy.sh blender blender -b -P tools/biscayne/blender/phone/hand.py -- <out dir> [day|night|both] [quick]   -> hand_day.png, hand_night.png, screen.json (the four corners of the screen, 0..1 of the picture); then finish.py"""
import bpy, sys, os, json, gzip, math, functools, numpy as np
from mathutils import Matrix, Vector
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; WHAT = A[1] if len(A) > 1 else 'both'; QUICK = 'quick' in A; os.makedirs(OUT, exist_ok=True)
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..')); CARS = f'{ROOT}/public/biscayne/cars'
sys.path.insert(0, f'{ROOT}/tools/biscayne'); import bx; AR, META = bx.read(f'{CARS}/driver.binz'); RIG = META['rig']; J = RIG['names']; PAR = RIG['parent']; HEAD = np.array(RIG['joints']); NJ = len(J)
skin_ = AR['arm.m'] == 0; ids = np.where(skin_)[0]; back = np.full(len(skin_), -1); back[ids] = np.arange(len(ids)); I = back[AR['arm.i'].astype(int).reshape(-1, 3)]; I = I[(I >= 0).all(1)]; P0 = AR['arm.p'][ids] / 32767 * META['arm']['s'] + np.array(META['arm']['c']); UV = AR['arm.u'][ids] / 65535
# seams of the unwrapping split points: joined again, so that the skin is smooth across them
_, first, inv = np.unique(np.round(P0 * 4e4).astype(int), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); NV = len(first); P0 = P0[first]; W = np.zeros((NV, NJ)); jj = AR['arm.j'][ids][first].astype(int); ww = AR['arm.w'][ids][first] / 255
for k in range(4): np.add.at(W, (np.arange(NV), jj[:, k]), ww[:, k])
def skin(Q):
    M = np.zeros((NJ, 4, 4))
    for j, p in enumerate(PAR):
        X = np.eye(4); R = Q.get(j)
        if R is not None: X[:3, :3] = R; X[:3, 3] = HEAD[j] - R @ HEAD[j]
        M[j] = X if p < 0 else M[p] @ X
    return M
def move(M, ix): h = np.c_[P0[ix], np.ones(len(ix))]; B = (W[ix] @ M[:, :3].reshape(NJ, 12)).reshape(-1, 3, 4); return (B @ h[:, :, None])[:, :, 0]
def rot(ax, a): ax = ax / np.linalg.norm(ax); c, s = math.cos(a), math.sin(a); X = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + s * X + (1 - c) * X @ X
un = lambda v: v / np.linalg.norm(v); ix = {n: J.index(n) for n in J}; hd = lambda n: HEAD[ix[n]]
a, f, n = (np.array(RIG[k]) for k in 'afn')
FL = {k: un(np.cross(un(hd(k + '3') - hd(k + '1')), n)) for k in ('point', 'middle', 'ring', 'pink')}; tdir = un(hd('thumb3') - hd('thumb1')); side = un(np.cross(tdir, n))
@functools.lru_cache(None)
def near(js, k): q = np.where(W[:, [ix[x] for x in js]].sum(1) > k)[0]; return q[::max(1, len(q) // 300)]
# ---- the phone: middle of its slab at the origin, x right, y up, z to the eye. This is worked out for a LEFT hand and mirrored at the end
PW, PH, PT, PR = .0715, .1450, .0084, .0095
def box(p): q = np.abs(p) - np.array([PW / 2 - PR, PH / 2 - PR, 0]); r = np.hypot(np.clip(q[:, 0], 0, None), np.clip(q[:, 1], 0, None)) + np.minimum(np.maximum(q[:, 0], q[:, 1]), 0) - PR; e = .0036; d = np.stack([r + e, np.abs(p[:, 2]) - PT / 2 + e], 1); return np.hypot(np.clip(d[:, 0], 0, None), np.clip(d[:, 1], 0, None)) + np.minimum(d.max(1), 0) - e
HOLD = dict(turn=-40, roll=28, at=[.004, -.050, -.030], rest=.2, spread=dict(point=-12, middle=-6), tops=dict(middle=[.6, 1.75, 1.15]), tip=[-.033, .004, .013])   # found by trying: two fingertips at the left edge, one under it, the thumb along the right
def frame(X, F): X = un(X); F = un(F - X * (F @ X)); return np.stack([X, F, np.cross(F, X)], 1) @ (np.stack([a, f, np.cross(f, a)], 1).T)
G = json.load(open(os.environ['POSE'])) if os.environ.get('POSE') else HOLD
turn = G.get('turn', -34); roll = G.get('roll', 20); at = np.array(G.get('at', [-.020, -.034, -.030])); rest = G.get('rest', -.15); tops = G.get('tops', {}); thumb = np.array(G.get('thumb', [0, 0, 0, 0, 0]), float)
# fingers up, thumb to the left, palm to the eye; then the hand leans over (turn, degrees about z) and rolls round its own length so that the ball of the thumb lies against the edge
Rz = rot(np.array([0, 0, 1.]), math.radians(turn)); X, F = Rz @ np.array([-1., 0, 0]), Rz @ np.array([0, 1., 0]); Rr = rot(F, math.radians(roll)); X = Rr @ X; pitch = rot(X, math.radians(G.get('pitch', 0))); X, F = X, pitch @ F; R = frame(X, F); nn = R @ n; print('palm looks', nn.round(2))
PALM = hd('middle1') * .5 + hd('ring1') * .5 - f * .030 + n * .012; base = np.eye(4); base[:3, :3] = R
def put(d): b = base.copy(); b[:3, 3] = at + np.array([0, 0, d]) - R @ PALM; return b
palm = near(('hand', 'palm', 'point1', 'middle1', 'ring1', 'pink1', 'thumb1'), .6); lo = -.05
for d in np.arange(-.05, .05, .0005):
    if box(move(put(d) @ skin({}), palm)).min() < -.0015: break
    lo = d
lo += G.get('press', 0); print('palm at', round(float(lo), 4)); Q = {}
for k in ('point', 'middle', 'ring', 'pink'):
    ang = [rest, rest, rest * .6]; spread = rot(n, math.radians(G.get('spread', {}).get(k, 0)))
    def setk():
        for q in range(3): Q[ix[k + str(q + 1)]] = rot(FL[k], ang[q]) @ (spread if q == 0 else np.eye(3))
    for q in range(3):
        own = near((k + str(q + 1),), .5); rest_ = near(tuple(k + str(m + 1) for m in range(q, 3)), .5); top = tops.get(k, (1.45, 1.75, 1.15))[q]
        while ang[q] < top:
            ang[q] += .02; setk(); M = put(lo) @ skin(Q)
            if box(move(M, own)).min() < -.0004 or box(move(M, rest_)).min() < (-.004 if q == 0 else -.0008): ang[q] -= .02; break
        setk()
    print(k, [round(math.degrees(x)) for x in ang])
tv = near(('thumb1', 'thumb2', 'thumb3'), .5); pad = near(('thumb3',), .8); rng = np.random.default_rng(3); aim = np.array(G.get('tip', [-PW / 2 + .001, .012, PT / 2 + .006])); x = thumb.copy(); st = .35
tip = np.where(W[:, ix['thumb3']] > .9)[0]; tip = tip[np.argsort(-(P0[tip] @ tdir))[:60]]
def cost(x):
    Q2 = {**Q, ix['thumb1']: rot(side, x[0]) @ rot(n, x[1]) @ rot(tdir, x[2]), ix['thumb2']: rot(side, x[3]), ix['thumb3']: rot(side, x[4])}; M = put(lo) @ skin(Q2); s = box(move(M, tv)); t = move(M, tip).mean(0)
    return (np.clip(-.0006 - s, 0, None) ** 2).sum() * 3e5 + ((t - aim) ** 2).sum() * 3e4 + (np.clip(np.sort(s)[:20], 0, None) ** 2).mean() * 4e4 + .15 * (x ** 2).sum() + 6 * np.clip(np.abs(x) - .9, 0, None).sum() + 6 * max(0, -x[3] - .15) + 6 * max(0, -x[4] - .25), Q2
c, q2 = cost(x)
for it in range(1500):
    y = x + rng.normal(0, st, 5) * (rng.random(5) < .5); cy, qy = cost(y)
    if cy < c: x, c, q2 = y, cy, qy
    elif it % 60 == 59: st *= .8
Q = q2; print('thumb', np.degrees(x).round(), 'left over', round(float(c), 3))
P = move(put(lo) @ skin(Q), np.arange(NV))
# flesh keeps its shape over the joints: the smoothed skin gives the frame, the detail of the resting skin is laid back onto it
TR = inv[I]; TR = TR[(TR[:, 0] != TR[:, 1]) & (TR[:, 1] != TR[:, 2]) & (TR[:, 0] != TR[:, 2])]; ED = np.unique(np.sort(np.concatenate([TR[:, [0, 1]], TR[:, [1, 2]], TR[:, [2, 0]]]), 1), axis=0); ED = np.concatenate([ED, ED[:, ::-1]]); DG = np.bincount(ED[:, 0], minlength=NV).clip(1)[:, None]; ONE = np.zeros(NV, int); ONE[ED[:, 0]] = ED[:, 1]
def soft(X):
    for _ in range(12): S = np.zeros_like(X); np.add.at(S, ED[:, 0], X[ED[:, 1]]); X = .5 * X + .5 * S / DG
    return X
def frames(X): fn = np.cross(X[TR[:, 1]] - X[TR[:, 0]], X[TR[:, 2]] - X[TR[:, 0]]); N_ = np.zeros_like(X); [np.add.at(N_, TR[:, i], fn) for i in range(3)]; nz = lambda q: q / np.linalg.norm(q, axis=1, keepdims=True).clip(1e-12); N_ = nz(N_); e = X[ONE] - X; T_ = nz(e - N_ * (e * N_).sum(1, keepdims=True)); return np.stack([T_, np.cross(N_, T_), N_], 2)
a0, b0 = soft(P0.copy()), soft(P.copy()); P = b0 + np.einsum('nij,nj->ni', frames(b0), np.einsum('nji,nj->ni', frames(a0), P0 - a0))
# what would lie inside the phone gives way
for _ in range(6): d_ = box(P); g_ = np.stack([(box(P + np.eye(3)[i] * 1e-5) - d_) / 1e-5 for i in range(3)], 1); P += np.clip(.0001 - d_, 0, .0015)[:, None] * g_
print('sunk', int((box(P) < -.001).sum()), 'deepest mm', round(float(box(P).min() * 1000), 2)); P[:, 0] *= -1   # now it is the right hand
# ---- Blender
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; me = bpy.data.meshes.new('hand'); tri = inv[I][:, ::-1]; me.from_pydata(P.tolist(), [], tri.tolist()); ob = bpy.data.objects.new('hand', me); sc.collection.objects.link(ob)
u = me.uv_layers.new(); u.data.foreach_set('uv', np.c_[UV[:, 0], 1 - UV[:, 1]][I[:, ::-1].reshape(-1)].reshape(-1)); me.validate(); [setattr(p, 'use_smooth', True) for p in me.polygons]
import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
sub = ob.modifiers.new('s', 'SUBSURF'); sub.render_levels = sub.levels = 0 if QUICK else 1
def mat(name, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m, b, m.node_tree
def pic(t, name, colour): e = t.nodes.new('ShaderNodeTexImage'); e.image = bpy.data.images.load(f'{CARS}/{name}'); e.image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; return e
# the skin's second picture holds three planes one under the other: slope across, slope along, roughness
im_ = bpy.data.images.load(f'{CARS}/driver_n.webp'); im_.colorspace_settings.name = 'Non-Color'; w_, h_ = im_.size; px = np.empty(w_ * h_ * 4, np.float32); im_.pixels.foreach_get(px); px = px.reshape(h_, w_, 4)[:, :, 0]; h3 = h_ // 3; pl = [px[h_ - (k + 1) * h3:h_ - k * h3] for k in range(3)]
def made(name, r, g, b): i_ = bpy.data.images.new(name, w_, h3, float_buffer=True); i_.colorspace_settings.name = 'Non-Color'; q_ = np.stack([r, g, b, np.ones_like(r)], 2).astype(np.float32); i_.pixels.foreach_set(q_.reshape(-1)); i_.pack(); return i_
sx_, sy_ = pl[0] * 2 - 1, pl[1] * 2 - 1; ln = np.sqrt(sx_ ** 2 + sy_ ** 2 + 1); NRM = made('nrm', sx_ / ln * .5 + .5, sy_ / ln * .5 + .5, .5 / ln + .5); RGH = made('rgh', pl[2], pl[2], pl[2]); COL = bpy.data.images.load(f'{CARS}/driver_c.webp')
def pic(t, im): e = t.nodes.new('ShaderNodeTexImage'); e.image = im; return e
m, b, t = mat('hand', Roughness=.48, Subsurface_Weight=.5, Subsurface_Scale=.0045); b.inputs['Subsurface Radius'].default_value = (1, .36, .22); L = t.links; c = pic(t, COL); L.new(pic(t, RGH).outputs[0], b.inputs['Roughness']); mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[0].default_value = .5; L.new(c.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (.33, .172, .105, 1); L.new(mx.outputs[2], b.inputs['Base Color'])   # (the pieces of the skin picture differ a little in colour: drawn together, and a shade more sun)
nm = t.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = 1.; L.new(pic(t, NRM).outputs[0], nm.inputs[1]); no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 1500; no.inputs['Detail'].default_value = 4; oc = t.nodes.new('ShaderNodeTexCoord'); L.new(oc.outputs['Object'], no.inputs['Vector']); bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .10; bu.inputs['Distance'].default_value = .0004; L.new(no.outputs[0], bu.inputs['Height']); L.new(nm.outputs[0], bu.inputs['Normal']); L.new(bu.outputs[0], b.inputs['Normal']); me.materials.append(m)
# the phone: a slab with round corners, a plate of glass with a rim, a slot to hear and one below, the eye of the camera, keys at the side
def slab(name, w, h, z0, z1, r, e, m, at=(0, 0)):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; sp = cu.splines.new('POLY'); pts = []
    for cx, cy, s in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 1), (-w / 2 + r, -h / 2 + r, 2), (w / 2 - r, -h / 2 + r, 3)):
        for i in range(17): t_ = (s + i / 16) * math.pi / 2; k = 2.6; X, Y = math.cos(t_), math.sin(t_); pts.append((cx + math.copysign(abs(X) ** (2 / k), X) * r, cy + math.copysign(abs(Y) ** (2 / k), Y) * r))
    sp.points.add(len(pts) - 1); sp.use_cyclic_u = True
    for q, p in zip(sp.points, pts): q.co = (p[0], p[1], 0, 1)
    cu.extrude = max(1e-6, (z1 - z0) / 2 - e); cu.bevel_depth = e; cu.bevel_resolution = 5; cu.offset = -e; o = bpy.data.objects.new(name, cu); o.location = (at[0], at[1], (z0 + z1) / 2); sc.collection.objects.link(o); cu.materials.append(m); return o
body, _, _ = mat('body', Base_Color=(.15, .155, .205, 1), Metallic=.55, Roughness=.34); front, _, _ = mat('front', Base_Color=(.135, .138, .182, 1), Roughness=.18, Coat_Weight=.7, Coat_Roughness=.05); dark, _, _ = mat('dark', Base_Color=(.004, .004, .006, 1), Roughness=.25); glass, gb, gt = mat('glass', Base_Color=(.004, .004, .006, 1), Roughness=.05); lens, _, _ = mat('lens', Base_Color=(.006, .009, .02, 1), Roughness=.05)
Z = PT / 2; slab('body', PW, PH, -Z, Z - .0007, PR, .0030, body); slab('front', PW - .0024, PH - .0024, Z - .0012, Z, PR - .0012, .0004, front); SW, SH, SY = .0652, .1205, .0018; slab('screen', SW, SH, Z - .0008, Z + .00006, .0006, .00002, glass, (0, SY)); slab('ear', .0112, .0021, Z - .0004, Z + .00008, .00104, .00002, dark, (0, PH / 2 - .0056)); slab('cam', .0022, .0022, Z - .0004, Z + .0001, .0011, .00004, lens, (.0084, PH / 2 - .0056)); slab('home', .0072, .0027, Z - .0004, Z + .00008, .0012, .00002, dark, (0, -PH / 2 + .0063))
for y, h in ((.040, .010), (.022, .016)): o = slab('key', .0010, h, -.0013, .0013, .0004, .0003, body, (PW / 2 + .0002, y))
# the eye: the phone leans to the right and back a little, as one holds it
root = bpy.data.objects.new('root', None); sc.collection.objects.link(root)
for o in list(sc.objects):
    if o is not root: o.parent = root
root.rotation_euler = (math.radians(-17), math.radians(-9), math.radians(-7.5))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (.004, -.0135, .44); cam.data.lens = 70; cam.data.clip_start = .01; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36
RX, RY = (560, 660) if QUICK else (1120, 1320); sc.render.resolution_x, sc.render.resolution_y = RX, RY; sc.render.film_transparent = True; cam.data.lens = 36 / (.196) * .44; bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view
q = [world_to_camera_view(sc, cam, root.matrix_world @ Vector((sx * SW / 2, SY + sy * SH / 2, Z))) for sx, sy in ((-1, 1), (1, 1), (1, -1), (-1, -1))]; corners = [[round(v.x, 5), round(1 - v.y, 5)] for v in q]; bq = [world_to_camera_view(sc, cam, root.matrix_world @ Vector((sx * PW / 2, sy * PH / 2, Z))) for sx, sy in ((-1, 1), (1, 1), (1, -1), (-1, -1))]; print('SCREEN', corners); json.dump(dict(screen=corners, body=[[round(v.x, 5), round(1 - v.y, 5)] for v in bq], ratio=RX / RY, size=[SW, SH]), open(f'{OUT}/screen.json', 'w'))
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24 if QUICK else 220; sc.cycles.use_denoising = True; sc.cycles.device = 'GPU'
try: p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]
except Exception as ex: sc.cycles.device = 'CPU'; print('cpu', ex)
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; w = sc.world = bpy.data.worlds.new('w'); w.use_nodes = True; bg = w.node_tree.nodes['Background']
def light(name, at, size, power, col, to=(0, 0, 0)): d = bpy.data.lights.new(name, 'AREA'); d.size = size; d.energy = power; d.color = col; o = bpy.data.objects.new(name, d); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); return o
for when in (['day', 'night'] if WHAT == 'both' else [WHAT]):
    for o in [o for o in sc.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
    if when == 'day': bg.inputs[0].default_value = (.62, .76, 1, 1); bg.inputs[1].default_value = .55; light('sun', (-.75, .75, .55), .05, 16.0, (1, .90, .76)); light('sky', (.5, .7, .6), .9, 3.0, (.75, .87, 1)); light('shade', (0, .5, -.1), .4, .8, (.8, .9, 1)); sc.view_settings.exposure = .25
    else: bg.inputs[0].default_value = (.12, .16, .34, 1); bg.inputs[1].default_value = .16; light('street', (-.55, .55, .35), .25, 1.5, (1, .60, .30)); light('neon', (.6, .15, .1), .3, 1.3, (.35, .55, 1)); light('page', (.0, .0, .12), .07, .10, (.80, .88, 1), (.02, -.08, -.02)).visible_glossy = False; sc.view_settings.exposure = .1
    sc.render.filepath = f'{OUT}/hand_{when}.png'; bpy.ops.render.render(write_still=True)
