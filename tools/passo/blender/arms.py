"""The driver's arms: bumstrum's 'First Person arms' (CC BY 4.0, Sketchfab e3c42c05b22944e5839deb8e003f0987; hands/dl.py brings the GLB).
One arm (the right is its mirror), smoothed once, with its joints, and the hands' poses found by closing every finger until its skin
touches what it holds.  blender -b -P tools/passo/blender/arms.py -- [--view /abs/prefix]   -> public/passo/cars/arms.binz, .json, arms_c/n/r.webp"""
import bpy, sys, time, functools, builtins, os, json, math, gzip, numpy as np
from mathutils import Matrix, Vector, Quaternion
T0 = time.time(); print = lambda *a: builtins.print(f'{time.time() - T0:.1f}s', *a, flush=True)
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(H, '..', '..', '..')); SRC = f'{ROOT}/assets-src/passo/hands/e3c42c05.glb'; OUT = f'{ROOT}/public/passo/cars'
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; VIEW = ARGS[ARGS.index('--view') + 1] if '--view' in ARGS else None
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=SRC); sc = bpy.context.scene
arm = next(o for o in sc.objects if o.type == 'ARMATURE'); ob = next(o for o in sc.objects if o.type == 'MESH' and not o.name.startswith('Ico')); K = .0106   # centimetres, and a grown man's hands
J = ['arm', 'elbow', 'wrist', 'thumb1', 'thumb2', 'thumb3', 'point1', 'point2', 'point3', 'middle1', 'middle2', 'middle3', 'palm', 'ring1', 'ring2', 'ring3', 'pink1', 'pink2', 'pink3']; PAR = [-1, 0, 1, 2, 3, 4, 2, 6, 7, 2, 9, 10, 2, 12, 13, 14, 12, 16, 17]
bone = lambda n: next(b for b in arm.data.bones if b.name.startswith('L_' + n + '_')); HEAD = np.array([list(arm.matrix_world @ bone(n).head_local) for n in J]) * K
names = {g.index: g.name for g in ob.vertex_groups}
# weld the seams the file split, smooth once, keep the left half
Mw = ob.matrix_world.copy(); ob.modifiers.clear(); ob.parent = None; ob.matrix_world = Matrix(); me = ob.data; me.transform(Mw); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.002); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
md = ob.modifiers.new('s', 'SUBSURF'); md.levels = 1; md.uv_smooth = 'PRESERVE_BOUNDARIES'; bpy.ops.object.modifier_apply(modifier='s'); me = ob.data
for p in me.polygons: p.use_smooth = True
P0 = np.array([v.co[:] for v in me.vertices]) * K; NV = len(P0); W = np.zeros((NV, len(J))); idx = {}
for i, n in names.items():
    q = n.split('_')
    if q[0] == 'L' and q[1] in J: idx[i] = J.index(q[1])
    elif q[0] == 'L': idx[i] = {'thumb4': 5, 'point4': 8, 'middle4': 11, 'ring4': 15, 'pink4': 18}.get(q[1], 0)
    elif n.startswith('chest'): idx[i] = 0
for v in me.vertices:
    for g in v.groups:
        if g.group in idx: W[v.index, idx[g.group]] += g.weight
s = W.sum(1, keepdims=True); W = W / np.maximum(s, 1e-9)
def skin(Q, P=None): # joint rotations (3x3, in the resting frame) -> skin matrices
    M = np.zeros((len(J), 4, 4))
    for j, p in enumerate(PAR):
        A = np.eye(4); R = Q.get(j); 
        if R is not None: A[:3, :3] = R; A[:3, 3] = HEAD[j] - R @ HEAD[j]
        M[j] = A if p < 0 else M[p] @ A
    return M
def move(M, ix): h = np.c_[P0[ix], np.ones(len(ix))]; B = (W[ix] @ M[:, :3].reshape(len(J), 12)).reshape(-1, 3, 4); return (B @ h[:, :, None])[:, :, 0]
def rot(ax, a): ax = ax / np.linalg.norm(ax); c, s = math.cos(a), math.sin(a); X = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + s * X + (1 - c) * X @ X
un = lambda v: v / np.linalg.norm(v)
left = P0[:, 0] > 0; ix = {n: J.index(n) for n in J}; hd = lambda n: HEAD[ix[n]]
a = un(hd('point1') - hd('pink1')); f = (hd('point1') + hd('pink1')) / 2 - hd('wrist'); f = un(f - a * (f @ a)); n = np.cross(f, a); bent = hd('middle3') - hd('middle1'); n = n if bent @ n > 0 else -n
print('palm faces', n, 'fingers', f, 'thumb side', a, 'flip', bent @ n)
HF = np.stack([a, f, n], 1)                                  # the hand's own axes: thumb side, fingers, out of the palm
FL = {k: un(np.cross(un(hd(k + '3') - hd(k + '1')), n)) for k in ('point', 'middle', 'ring', 'pink')}; tdir = un(hd('thumb3') - hd('thumb1'))
@functools.lru_cache(None)
def _near(js, k): q = np.where(left & (W[:, list(js)].sum(1) > k))[0]; return q[::max(1, len(q) // 260)]
near = lambda js, k=.35: _near(tuple(js), k)
def place(R, at): A = np.eye(4); A[:3, :3] = R; A[:3, 3] = at; return A
def hold(sdf, R, start, push, rest, thumb): # R turns the resting hand; start puts the hollow of the palm; push is the way it closes in
    base = lambda d: place(R, start + push * d - R @ PALM); on = lambda M, j: sdf(move(M, j)); palm = near([ix['wrist'], ix['palm'], ix['point1'], ix['middle1'], ix['ring1'], ix['pink1']], .6)
    def full(Q, d): M = skin(Q); return base(d) @ M
    lo = -.12
    for d in np.arange(-.12, .10, .001):
        if on(full({}, d), palm).min() < -.0025: break
        lo = d
    Q = {}; got = {}
    for k in ('point', 'middle', 'ring', 'pink'):
        ang = [rest, rest, rest * .6]
        def setk(): 
            for q in range(3): Q[ix[k + str(q + 1)]] = rot(FL[k], ang[q])
        for q in range(3):
            js = [ix[k + str(q2 + 1)] for q2 in range(q, 3)] if q < 2 else [ix[k + '3']]; own = near([ix[k + str(q + 1)]], .5); top = (1.45, 1.75, 1.15)[q]
            hit = False
            while ang[q] < top:
                ang[q] += .025; setk()
                if on(full(Q, lo), own).min() < -.0006: ang[q] -= .025; hit = True; break
                if q == 0 and on(full(Q, lo), near(js, .5)).min() < -.010: hit = True; break
            if not hit: ang[q] = (.62, .50, .30)[q]     # nothing there to hold: an easy bend
            setk()
        got[k] = [round(math.degrees(x)) for x in ang]
    # the thumb: wherever it can lie on the thing without sinking in, its pad towards it
    tv = near([ix['thumb1'], ix['thumb2'], ix['thumb3']], .5); pad = near([ix['thumb3']], .8); rng = np.random.default_rng(3); side = un(np.cross(tdir, n)); axs = [side, n, tdir]; best = (1e9, None); x = np.array(thumb, float); st = .35
    def cost(x):
        Q2 = {**Q, ix['thumb1']: rot(side, x[0]) @ rot(n, x[1]) @ rot(tdir, x[2]), ix['thumb2']: rot(side, x[3]), ix['thumb3']: rot(side, x[4])}; M = full(Q2, lo); s = sdf(move(M, tv)); sp = np.sort(sdf(move(M, pad)))[:40]; return (np.clip(-.0008 - s, 0, None) ** 2).sum() * 3e5 + (np.clip(sp, 0, None) ** 2).mean() * 9e4 + .10 * ((x - np.array(thumb)) ** 2).sum() + 4 * np.clip(np.abs(x) - 1.0, 0, None).sum(), Q2
    c, q2 = cost(x)
    for it in range(700):
        y = x + rng.normal(0, st, 5) * (rng.random(5) < .5); cy, qy = cost(y)
        if cy < c: x, c, q2 = y, cy, qy
        elif it % 40 == 39: st *= .8
    Q = q2; print('  fingers', got, 'thumb', np.degrees(x).round(), 'left over', round(c, 3)); return Q, full(Q, lo), base(lo)
PALM = hd('middle1') * .62 + hd('ring1') * .38 - f * .010 + n * .016
# ---- the wheel's rim: at nine o'clock, axes x = out from the hub, y = along the rim (up), z = away from the driver
RR, RW = .181, (.0158, .0178)
def rim(p): q = np.hypot(p[:, 0] + RR, p[:, 1]) - RR; return (np.hypot(q / RW[0], p[:, 2] / RW[1]) - 1) * RW[0]
def frame(A, F): A = un(A); F = un(F - A * (F @ A)); return np.stack([A, F, np.cross(F, A)], 1) @ (np.stack([a, f, np.cross(f, a)], 1).T)   # A: where the thumb side goes, F: where the fingers point
gA, gF = np.array([-.06, .97, -.20]), np.array([.62, .06, .78]); R = frame(gA, gF); nn = R @ n; print('RIM palm to', nn); grip, Mg, Bg = hold(rim, R, -nn * .02, nn, -.12, (0, 0, 0, 0, 0))
# ---- the knob: a ball on a stalk, its middle at the origin; x left, y up, z forward (seen by the LEFT hand, mirrored: thumb side towards the driver, away from the middle = -x)
KR = .0245
def knob(p): b = np.sqrt((p[:, 0]) ** 2 + (p[:, 1] / 1.06) ** 2 + p[:, 2] ** 2) - KR; st = np.maximum(np.hypot(p[:, 0], p[:, 2]) - .0065, p[:, 1]); return np.minimum(b, st)
R = frame(np.array([-.78, .10, -.50]), np.array([-.42, -.42, .82])); nn = R @ n; print('KNOB palm to', nn); shift, Mk, Bk = hold(knob, R, -nn * .02, nn, -.10, (0, 0, 0, 0, 0))
# ---- out
quat = lambda R: [round(x, 5) for x in (lambda q: (q.x, q.y, q.z, q.w))(Matrix(R.tolist()).to_quaternion())]; I3 = np.eye(3); loose = {ix[k + str(q)]: rot(FL[k], v) for k, L in (('point', (-.10, .05, .05)), ('middle', (.0, .12, .08)), ('ring', (.08, .18, .10)), ('pink', (.12, .22, .12))) for q, v in zip((1, 2, 3), L)}
flick = dict(grip); [flick.__setitem__(ix['point' + str(q)], rot(FL['point'], v)) for q, v in zip((1, 2, 3), (.50, .22, .12))]
pose = lambda Q: [quat(Q.get(j, I3)) for j in range(len(J))]; fl = lambda M: [round(float(x), 6) for x in M.T.reshape(-1)]
me.calc_loop_triangles(); lt = [t for t in me.loop_triangles if all(left[v] for v in t.vertices)]; L = np.array([t.loops[:] for t in lt]).reshape(-1); lv = np.array([l.vertex_index for l in me.loops]); uv = np.array([u.uv[:] for u in me.uv_layers[0].data]); vn = np.array([v.normal[:] for v in me.vertices]); v = lv[L]; U = uv[L]; U[:, 1] = 1 - U[:, 1]
top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9); tb = np.floor(tw * 255 + .5).astype(int); tb[:, 0] += 255 - tb.sum(1)
D = np.dtype([('p', '<i2', 3), ('z', '<i2'), ('n', '<i2', 2), ('u', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4)]); A = np.zeros(len(v), D); C0 = (P0[left].max(0) + P0[left].min(0)) / 2; SC = 60000
N = vn[v]; g = N / np.abs(N).sum(1, keepdims=True); ox, oy = g[:, 0].copy(), g[:, 1].copy(); m = g[:, 2] < 0; ox[m], oy[m] = (1 - np.abs(g[m, 1])) * np.where(g[m, 0] >= 0, 1, -1), (1 - np.abs(g[m, 0])) * np.where(g[m, 1] >= 0, 1, -1)
A['p'] = np.round((P0[v] - C0) * SC); A['n'] = np.round(np.stack([ox, oy], 1) * 32767); A['u'] = np.clip(np.round(U * 65535), 0, 65535); A['j'] = top[v]; A['w'] = np.clip(tb[v], 0, 255); assert np.abs((P0[v] - C0) * SC).max() < 32767, np.abs((P0[v] - C0) * SC).max()
raw = A.view(np.uint8).reshape(len(A), D.itemsize); _, first, inv = np.unique(raw.view(np.dtype((np.void, D.itemsize))).ravel(), return_index=True, return_inverse=True); buf = A[first].tobytes() + inv.astype('<u2').tobytes(); assert len(first) < 65536
json.dump(dict(v=len(first), i=len(inv), c=[round(float(x), 6) for x in C0], s=SC, joints=[[round(float(x), 6) for x in h] for h in HEAD], parent=PAR, poses=dict(grip=pose(grip), knob=pose(shift), loose=pose(loose), flick=pose(flick)), rim=fl(Bg), knob=fl(Bk), kr=KR), open(f'{OUT}/arms.json', 'w')); open(f'{OUT}/arms.binz', 'wb').write(gzip.compress(buf, 9)); print('ARM', len(first), 'points', len(inv) // 3, 'triangles', os.path.getsize(f'{OUT}/arms.binz'), 'bytes')
if VIEW:
    mat = ob.data.materials[0]; sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; bg = sc.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.8, .87, 1, 1); bg.inputs[1].default_value = 1.1; ld = bpy.data.lights.new('l', 'SUN'); ld.energy = 3.5; lo = bpy.data.objects.new('l', ld); lo.rotation_euler = (.5, .5, 0); sc.collection.objects.link(lo); ob.hide_render = True; sc.view_settings.view_transform = 'Standard'
    def inst(M, at): q = np.arange(NV); P = move(M, q) + at; m2 = ob.data.copy(); m2.vertices.foreach_set('co', P.reshape(-1).astype(np.float32)); m2.update(); o = bpy.data.objects.new('p', m2); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; import bmesh; bm = bmesh.new(); bm.from_mesh(m2); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[x for x in bm.verts if not left[x.index]], context='VERTS'); bm.to_mesh(m2); bm.free()
    gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.5, .12, .04, 1)
    inst(Mg, np.array([0, 0, 0])); bpy.ops.mesh.primitive_torus_add(major_radius=RR, minor_radius=.0168, major_segments=96, minor_segments=24, location=(-RR, 0, 0)); bpy.context.object.data.materials.append(gm)
    inst(Mk, np.array([1., 0, 0])); bpy.ops.mesh.primitive_uv_sphere_add(radius=KR, location=(1, 0, 0), segments=48, ring_count=24); bpy.context.object.data.materials.append(gm)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .01; cam.data.lens = 60; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 8; sc.render.resolution_x = sc.render.resolution_y = 560
    for i, (c, d) in enumerate([((0, 0, 0), (-.2, .35, -1)), ((0, 0, 0), (1, .3, -.5)), ((0, 0, 0), (-.5, .2, 1)), ((1, 0, 0), (-.15, .7, -.75)), ((1, 0, 0), (-1, .5, .1)), ((1, 0, 0), (.3, .4, 1))]): c = Vector(c); d = Vector(d).normalized(); cam.location = c + d * .40; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{VIEW}_{i}.png'; bpy.ops.render.render(write_still=True)
