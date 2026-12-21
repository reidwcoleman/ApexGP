"""Passo Nero's wood, modelled in Blender from nothing.

  blender -b -P tools/passo/blender/forest.py -- atlas     leaf sprays, boughs, fronds, tufts: modelled leaf by leaf, photographed flat
  blender -b -P tools/passo/blender/forest.py -- ground    tileable ground: forest floor, moss verge, rock, gravel, asphalt; and two barks
  blender -b -P tools/passo/blender/forest.py -- trees     the trees and undergrowth as game meshes

Writes public/passo/forest/{leaf_c,leaf_n,ground_*,bark_*}.webp and flora.bin / flora.json.
"""
import bpy, bmesh, numpy as np, math, random, sys, os, json, struct
from mathutils import Vector, Matrix, Quaternion, noise
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')); OUT = os.path.join(ROOT, 'public', 'passo', 'forest'); os.makedirs(OUT, exist_ok=True)
R = random.Random(7)

# ------------------------------------------------------------------ meshes with a colour on every corner
class Mesh:
    def __init__(self): self.V, self.F, self.C = [], [], []
    def add(self, V, F, c, M=None):
        b = len(self.V)
        for v in V: self.V.append(tuple(M @ Vector(v)) if M else tuple(v))
        for f in F: self.F.append(tuple(b + i for i in f))
        self.C += (c if isinstance(c, list) else [c] * len(V))
    def ob(self, name='m'):
        me = bpy.data.meshes.new(name); me.from_pydata(self.V, [], self.F); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.array([(*c[:3], 1) for c in self.C], np.float32).ravel()); me.shade_smooth()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def tint(c, k, r=R):
    v = 1 + r.uniform(-k, k); return tuple(max(0, x * v * (1 + r.uniform(-k, k) * 0.35)) for x in c)

def leaf(m, M, L, W, col, fold=0.25, curl=0.15, shape='beech', r=R):
    """one leaf along +Y from the origin, folded on its midrib, curling at the tip"""
    n = 7; prof = dict(beech=[0.02, 0.55, 0.92, 1.0, 0.86, 0.52, 0.0], hazel=[0.05, 0.75, 1.0, 1.0, 0.92, 0.6, 0.0], lance=[0.05, 0.6, 0.9, 1.0, 0.8, 0.45, 0.0])[shape]
    V, C = [], []
    for i in range(n):
        t = i / (n - 1); y = L * t; z = -curl * L * t * t; w = W * 0.5 * prof[i] * (1 + 0.05 * math.sin(i * 2.7))
        V += [(-w, y, z + fold * w), (0, y, z), (w, y, z + fold * w)]
        rib = tuple(x * 1.35 + 0.02 for x in col); C += [col, rib, tuple(x * 0.93 for x in col)]
    F = []
    for i in range(n - 1):
        a = i * 3; F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    m.add(V, F, C, M)

def stick(m, a, b, r0, r1, col, seg=5):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); v = d.cross(u); V = []
    for p, r in ((a, r0), (b, r1)):
        for k in range(seg): t = 2 * math.pi * k / seg; V.append(p + (u * math.cos(t) + v * math.sin(t)) * r)
    m.add(V, [(k, (k + 1) % seg, seg + (k + 1) % seg, seg + k) for k in range(seg)], col)

def look(p, d, roll, up=Vector((0, 0, 1))):
    """a frame at p whose Y runs along d"""
    y = Vector(d).normalized(); x = y.cross(up); x = x.normalized() if x.length > 1e-4 else Vector((1, 0, 0)); z = x.cross(y)
    return Matrix.Translation(p) @ Matrix((x, y, z)).transposed().to_4x4() @ Matrix.Rotation(roll, 4, 'Y')

# ---- the sprays: each built in a 1 x 1 cell, stem at the bottom middle, growing up (+Y), facing +Z
def broad_spray(m, r, green, leaves=30, shape='beech', size=0.19, spread=0.42, bare=0.0):
    twig = (0.10, 0.075, 0.05)
    def branch(p, d, L, w, depth):
        n = 5; q = Vector(p); dirn = Vector(d).normalized()
        for i in range(n):
            e = q + dirn * L / n; stick(m, q, e, w * (1 - i / n * 0.6), w * (1 - (i + 1) / n * 0.6), twig); q = e
            dirn = (dirn + Vector((r.uniform(-.16, .16), r.uniform(-.05, .1), r.uniform(-.12, .12)))).normalized()
            for sg in (-1, 1):
                if r.random() < bare or i == 0 and depth == 0: continue
                a = sg * r.uniform(0.7, 1.15); dd = Vector((dirn.x * math.cos(a) + dirn.y * math.sin(a), dirn.y * math.cos(a) - dirn.x * math.sin(a), r.uniform(-.25, .35)))
                if abs(q.x) > spread or q.y > 0.93: continue
                s = size * r.uniform(0.72, 1.12); leaf(m, look(q, dd, r.uniform(-.5, .5)), s, s * 0.62, tint(green, 0.28, r), 0.3 * r.uniform(0.3, 1), r.uniform(0.02, 0.3), shape, r)
        s = size * 1.05; leaf(m, look(q, dirn, r.uniform(-.4, .4)), s, s * 0.6, tint(green, 0.2, r), 0.2, 0.12, shape, r)
    branch((0, 0.01, 0), (r.uniform(-.1, .1), 1, 0), 0.76, 0.008, 0)
    for y, sg in ((0.12, 1), (0.2, -1), (0.32, 1), (0.42, -1), (0.55, 1), (0.6, -1)):
        branch((0, y, 0), (sg * r.uniform(0.75, 1.1), r.uniform(0.45, 0.9), r.uniform(-.2, .2)), r.uniform(0.28, 0.42) * (1.05 - y * 0.55), 0.005, 1)

def beech_spray(m, r, green):
    """an open beech branch end: a zigzag stem, side twigs with air between them, leaves in two ranks"""
    twig = (0.10, 0.075, 0.05)
    def shoot_(p, d, L, w, ls, sub):
        n = max(3, int(L / (ls * 0.62))); q = Vector(p); d = Vector(d).normalized(); a0 = math.atan2(d.x, d.y); z = r.uniform(-.02, .02) * (1 if sub else 6)
        for i in range(n):
            t = (i + 1) / n; a0 += r.uniform(-.09, .09); zz = 0.10 * (1 if i % 2 else -1); d = Vector((math.sin(a0 + zz), math.cos(a0 + zz), 0)); e = q + d * L / n; e.z = z; stick(m, q, e, w * (1 - i / n * .7), w * (1 - t * .7), twig, 4); q = e; sg = 1 if i % 2 else -1
            if sub and 0 < i < n - 1 and r.random() < 0.94: a = a0 + sg * r.uniform(0.62, 0.92); f = 1 - 0.62 * abs(t - 0.38) / 0.62; shoot_(q, (math.sin(a), math.cos(a), 0), r.uniform(0.30, 0.42) * f, w * .55, ls * r.uniform(.85, 1.05), sub - 1)
            if sub and t < 0.55 or abs(q.x) > 0.46 or q.y > 0.95: continue
            a = a0 + sg * r.uniform(0.7, 1.05); s = ls * r.uniform(.8, 1.18) * (0.8 + 0.35 * math.sin(math.pi * t)); leaf(m, look(q + Vector((0, 0, r.uniform(-.01, .01))), (math.sin(a), math.cos(a), r.uniform(-.28, .22)), r.uniform(-.6, .6)), s, s * .58, tint(green, .42, r), .3 * r.uniform(.2, 1), r.uniform(.02, .35), 'beech', r)
        s = ls * 1.05; leaf(m, look(q, d, r.uniform(-.3, .3)), s, s * .56, tint(green, .3, r), .2, .12, 'beech', r)
    shoot_((0, 0.01, 0), (r.uniform(-.06, .06), 1, 0), 0.90, 0.007, r.uniform(0.088, 0.10), 1)

def fir_bough(m, r, green):
    twig = (0.13, 0.085, 0.05)
    def shoot(p, d, L, w, n, sub):
        q = Vector(p); dirn = Vector(d).normalized(); st = L / n
        for i in range(n):
            e = q + dirn * st; stick(m, q, e, w * (1 - i / n * .7), w * (1 - (i + 1) / n * .7), twig, 4)
            for k in range(7):
                a = r.uniform(0, 2 * math.pi); t = r.random(); b = q.lerp(e, t); side = dirn.orthogonal().normalized(); side = Quaternion(dirn, a) @ side
                nd = (dirn * 0.75 + side * 1.0 + Vector((0, 0, 0.25))).normalized(); ln = r.uniform(0.030, 0.044)
                g = tint(green, 0.3, r); x = nd.cross(Vector((0, 0, 1))); x = (x.normalized() if x.length > 1e-3 else Vector((1, 0, 0))) * 0.0026
                m.add([b - x, b + x, b + nd * ln + x * 0.4, b + nd * ln - x * 0.4], [(0, 1, 2, 3)], g)
            q = e; dirn = (dirn + Vector((r.uniform(-.05, .05), r.uniform(-.03, .03), r.uniform(-.04, .04)))).normalized()
            if sub and i > 0 and i < n - 1:
                for sg in (-1, 1):
                    f = 1 - i / n; a = sg * r.uniform(0.75, 1.0); dd = Vector((dirn.x * math.cos(a) + dirn.y * math.sin(a), dirn.y * math.cos(a) - dirn.x * math.sin(a), r.uniform(-.1, .1)))
                    shoot(q, dd, 0.46 * (0.25 + 0.85 * f) * (1 if sub > 1 else .55) * r.uniform(0.8, 1.05), w * 0.55, max(3, int(9 * f) + 2), sub - 1)
    shoot((0, 0.01, 0), (0, 1, 0), 0.95, 0.010, 13, 2)

def fern(m, r, green):
    q = Vector((0, 0.0, 0)); n = 26; dirn = Vector((r.uniform(-.06, .06), 1, 0))
    for i in range(n):
        t = i / n; e = q + dirn.normalized() * 0.96 / n; stick(m, q, e, 0.007 * (1 - t) + 0.001, 0.007 * (1 - t) + 0.001, (0.16, 0.17, 0.06), 4); q = e; dirn.x += r.uniform(-.02, .02)
        if i < 3: continue
        Lp = 0.46 * math.sin(math.pi * min(1, (t * 0.92 + 0.12))) ** 0.8 * (1 - t * 0.35)
        for sg in (-1, 1):
            a = sg * (1.25 - 0.35 * t); k = max(4, int(Lp * 34)); p = Vector(q); d = Vector((math.sin(a), math.cos(a), 0.05))
            for j in range(k):
                u = j / k; p2 = p + d * Lp / k; d.y += 0.012
                for s2 in (-1, 1):
                    b = a + s2 * 1.2; w = 0.062 * (1 - u) ** 0.7 + 0.006
                    leaf(m, look(p, (math.sin(b), math.cos(b), 0.05), 0), w, w * 0.42, tint(green, 0.22, r), 0.15, 0.1, 'lance', r)
                p = p2

def tuft(m, r, green, n=80, hay=0.25):
    for i in range(n):
        x = r.gauss(0, 0.10); h = r.uniform(0.45, 0.96); lean = x * 2.2 + r.uniform(-.28, .28); w = r.uniform(0.006, 0.012); g = tint((0.33, 0.30, 0.13) if r.random() < hay else green, 0.3, r)
        V, C = [], []
        for k in range(8):
            t = k / 7; px = x + lean * h * t * t * 0.6; V += [(px - w * (1 - t), h * t * (1 - 0.18 * abs(lean) * t), 0.02 * i / n), (px + w * (1 - t), h * t * (1 - 0.18 * abs(lean) * t), 0.02 * i / n + 0.004)]; s = 0.45 + 0.75 * t; C += [tuple(c * s for c in g)] * 2
        m.add(V, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(7)], C)

def herb(m, r, green, flower=None):
    for i in range(9):
        x = r.uniform(-.12, .12); h = r.uniform(0.5, 0.92); lean = r.uniform(-.3, .3) + x * 1.8; q = Vector((x, 0, 0)); N = 8
        for k in range(N):
            e = Vector((x + lean * h * ((k + 1) / N) ** 1.6, h * (k + 1) / N, 0)); stick(m, q, e, 0.005, 0.004, (0.16, 0.2, 0.08), 4); q = e
            if k > 0:
                for sg in (-1, 1): s = r.uniform(0.08, 0.15) * (1.15 - k / N * 0.6); leaf(m, look(q, (sg, r.uniform(-.2, .5), r.uniform(-.2, .4)), r.uniform(-.4, .4)), s, s * 0.55, tint(green, 0.25, r), 0.3, 0.3, 'hazel', r)
        if flower and r.random() < 0.7:
            for k in range(14): p = q + Vector((r.gauss(0, 0.022), r.gauss(0, 0.012), 0.01)); m.add([p + Vector((a, b, 0)) for a, b in ((-.007, -.007), (.007, -.007), (.007, .007), (-.007, .007))], [(0, 1, 2, 3)], tint(flower, 0.15, r))

BEECH, BEECH2, FIR, FERN, GRASS, HAZEL = (0.075, 0.165, 0.028), (0.105, 0.205, 0.035), (0.028, 0.075, 0.026), (0.085, 0.185, 0.035), (0.10, 0.185, 0.04), (0.07, 0.15, 0.03)
def cells():
    """the atlas, 4 x 4"""
    out = []
    for i in range(16):
        m = Mesh(); r = random.Random(100 + i)
        if i < 4: beech_spray(m, r, BEECH2 if i & 1 else BEECH)
        elif i < 8: fir_bough(m, r, FIR if i & 1 else tuple(x * 1.25 for x in FIR))
        elif i < 10: fern(m, r, FERN if i & 1 else tuple(x * 0.85 for x in FERN))
        elif i < 12: broad_spray(m, r, HAZEL, shape='hazel', size=0.23)
        elif i < 14: tuft(m, r, GRASS, hay=0.15 + 0.4 * (i & 1))
        elif i == 14: herb(m, r, (0.06, 0.14, 0.035))
        else: herb(m, r, (0.09, 0.17, 0.05), (0.75, 0.72, 0.66))
        out.append(m)
    return out

# ------------------------------------------------------------------ photographing flat: colour, and the surface's lean
def flat_material(kind):
    mt = bpy.data.materials.new(kind); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0], o.inputs[0])
    if kind == 'col':
        a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; nt.links.new(a.outputs[0], e.inputs[0])
    elif kind == 'nor':
        g = nt.nodes.new('ShaderNodeNewGeometry'); s = nt.nodes.new('ShaderNodeVectorMath'); s.operation = 'MULTIPLY_ADD'; s.inputs[1].default_value = (0.5,) * 3; s.inputs[2].default_value = (0.5,) * 3
        nt.links.new(g.outputs['Normal'], s.inputs[0]); nt.links.new(s.outputs[0], e.inputs[0])
    elif kind == 'ao':
        a = nt.nodes.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = 0.09; a.samples = 4; nt.links.new(a.outputs['AO'], e.inputs[0])
    elif kind == 'hgt':
        g = nt.nodes.new('ShaderNodeNewGeometry'); s = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -0.12; mr.inputs[2].default_value = 0.12; nt.links.new(g.outputs['Position'], s.inputs[0]); nt.links.new(s.outputs[2], mr.inputs[0]); nt.links.new(mr.outputs[0], e.inputs[0])
    return mt

def shoot(obs, w, h, cx, cy, sw, spp, kinds):
    """orthographic pictures from above as float arrays (linear, straight alpha)"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 4; sc.render.film_transparent = True; sc.cycles.pixel_filter_type = 'GAUSSIAN'
    sc.render.resolution_x, sc.render.resolution_y = w, h; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
    if sc.camera is None:
        c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(c); sc.camera = c; c.data.type = 'ORTHO'; c.data.clip_end = 50
    sc.camera.location = (cx, cy, 10); sc.camera.rotation_euler = (0, 0, 0); sc.camera.data.ortho_scale = sw * max(1, h / w); out = {}
    for k in kinds:
        mt = flat_material(k)
        for o in obs: o.data.materials.clear(); o.data.materials.append(mt)
        p = os.path.join(bpy.app.tempdir, k + '.exr'); sc.render.filepath = p; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1].copy(); bpy.data.images.remove(im)
        al = np.maximum(a[..., 3:4], 1e-4); a[..., :3] = a[..., :3] / al; out[k] = a
    return out

srgb = lambda x: np.where(x <= 0.0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - 0.055)
def save(path, a, q=90):
    h, w = a.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=a.shape[2] == 4); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'STRAIGHT' if a.shape[2] == 4 else 'NONE'
    px = np.ones((h, w, 4), np.float32); px[..., :a.shape[2]] = np.clip(a[::-1], 0, 1); im.pixels.foreach_set(px.ravel()); im.filepath_raw = path; im.file_format = 'WEBP'; im.save(filepath=path, quality=q); print('saved', os.path.basename(path), os.path.getsize(path) // 1024, 'KB')

def bleed(c, a, n=40):
    """push the leaves' colour out under the clear part, so no dark rim shows in the mips"""
    c = c * (a > 0.5)[..., None]; w = (a > 0.5).astype(np.float32); f = c.copy(); fw = w.copy()
    for _ in range(n):
        s = sum(np.roll(f, d, ax) for d in (1, -1) for ax in (0, 1)); sw = sum(np.roll(fw, d, ax) for d in (1, -1) for ax in (0, 1)); new = (fw == 0) & (sw > 0)
        f[new] = s[new] / sw[new][:, None]; fw[new] = 1
    mean = c.sum((0, 1)) / max(1, w.sum()); f[fw == 0] = mean; return f

def do_atlas():
    bpy.ops.wm.read_factory_settings(use_empty=True); N = 512; obs = []
    for i, m in enumerate(cells()):
        o = m.ob(f'c{i}'); o.scale = (0.94, 0.94, 0.94); o.location = ((i % 4) + 0.5, 3 - i // 4 + 0.015, 0); obs.append(o)
    p = shoot(obs, 4 * N, 4 * N, 2, 2, 4, 6, ['col', 'nor', 'ao'])
    a = p['col'][..., 3]; ao = p['ao'][..., :1]; col = p['col'][..., :3] * (0.45 + 0.55 * ao); C = np.zeros((4 * N, 4 * N, 4), np.float32); No = np.zeros((4 * N, 4 * N, 3), np.float32)
    n = p['nor'][..., :3]; back = n[..., 2] < 0.5; n[back] = 1 - n[back]
    for y in range(4):
        for x in range(4):
            s = (slice(y * N, y * N + N), slice(x * N, x * N + N)); C[s][..., :3] = srgb(bleed(col[s], a[s])); No[s] = bleed(n[s], a[s])
    C[..., 3] = a; save(f'{OUT}/leaf_c.webp', C, 88); save(f'{OUT}/leaf_n.webp', No, 82)

# ------------------------------------------------------------------ ground that tiles
def fft_noise(n, beta, lo, hi, seed, stretch=(1, 1)):
    """tileable noise with a falling spectrum between lo and hi cycles a tile, about 0, unit spread"""
    g = np.random.default_rng(seed); f = np.fft.fftfreq(n) * n; X, Y = np.meshgrid(f * stretch[0], f * stretch[1]); k = np.hypot(X, Y); amp = np.where((k >= lo) & (k <= hi), np.maximum(k, 1e-6) ** -beta, 0)
    z = np.real(np.fft.ifft2(amp * np.exp(2j * np.pi * g.random((n, n))))); return ((z - z.mean()) / z.std()).astype(np.float32)

def cells_noise(n, k, seed, metric=2):
    """tileable cellular noise: (distance to nearest, to second, id)"""
    g = np.random.default_rng(seed); P = (np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1) + g.random((k, k, 2))) / k; ids = g.random((k, k)); u = (np.arange(n) + 0.5) / n; X, Y = np.meshgrid(u, u); cx, cy = (X * k).astype(int), (Y * k).astype(int)
    d1 = np.full((n, n), 9.0); d2 = d1.copy(); i1 = np.zeros((n, n))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            a, b = (cx + dx) % k, (cy + dy) % k; q = P[b, a]; ex = np.abs(X - q[..., 0]); ey = np.abs(Y - q[..., 1]); ex = np.minimum(ex, 1 - ex); ey = np.minimum(ey, 1 - ey); d = np.hypot(ex, ey) * k
            near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); i1 = np.where(near, ids[b, a], i1); d1 = np.where(near, d, d1)
    return d1.astype(np.float32), d2.astype(np.float32), i1.astype(np.float32)

def normals(h, tile):
    """height (m) over a tile (m) -> packed normal; picture y runs down"""
    n = h.shape[0]; px = tile / n; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * px); z = 1 / np.sqrt(dx * dx + dy * dy + 1); return np.stack([-dx * z * .5 + .5, -dy * z * .5 + .5, z], -1)

def warp(a, sx, sy, k):
    n = a.shape[0]; Y, X = np.mgrid[0:n, 0:n]; return a[(Y + sy * k).astype(int) % n, (X + sx * k).astype(int) % n]

mixc = lambda a, b, t: np.asarray(a, np.float32) * (1 - t[..., None]) + np.asarray(b, np.float32) * t[..., None]
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def litter(T, n, seed, leaves, needles, twigs, moss, base, basecol, palette):
    """a tile of forest floor: a rough bed (heights base, colours basecol) with fallen leaves, needles, twigs and moss cushions strewn on it, wrapping at the edges"""
    r = random.Random(seed); g = 200; idx = (np.arange(g + 1) * n // g) % n; H = base[np.ix_(idx, idx)]; CC = basecol[np.ix_(idx, idx)]; m = Mesh()
    V = [((i / g - 0.5) * T, (0.5 - j / g) * T, float(H[j, i])) for j in range(g + 1) for i in range(g + 1)]; F = [(j * (g + 1) + i, (j + 1) * (g + 1) + i, (j + 1) * (g + 1) + i + 1, j * (g + 1) + i + 1) for j in range(g) for i in range(g)]
    m.add(V, F, [tuple(CC[j, i]) for j in range(g + 1) for i in range(g + 1)]); hz = lambda x, y: float(H[int((0.5 - y / T) % 1 * g), int((x / T + 0.5) % 1 * g)])
    def wrap(x, y, rad, fn):
        for ox in ((0, -T) if x > T / 2 - rad else (0, T) if x < -T / 2 + rad else (0,)):
            for oy in ((0, -T) if y > T / 2 - rad else (0, T) if y < -T / 2 + rad else (0,)): fn(x + ox, y + oy)
    for _ in range(twigs):
        x, y, a, L = r.uniform(-T / 2, T / 2), r.uniform(-T / 2, T / 2), r.uniform(0, 6.3), r.uniform(0.08, 0.34); z = hz(x, y) + 0.008; c = tint((0.075, 0.05, 0.033), 0.4, r); w = r.uniform(0.002, 0.006); k = r.uniform(-.3, .3)
        def f(X, Y):
            p = Vector((X, Y, z))
            for j in range(4): aa = a + k * j; e = p + Vector((math.cos(aa), math.sin(aa), 0)) * L / 4; stick(m, p, e, w, w * .9, c, 5); p = e
        wrap(x, y, L, f)
    for _ in range(leaves):
        x, y, a = r.uniform(-T / 2, T / 2), r.uniform(-T / 2, T / 2), r.uniform(0, 6.3); s = r.uniform(0.045, 0.085); z = hz(x, y) + r.uniform(0.002, 0.018); c = tint(r.choice(palette), 0.35, r); el, ro, cu = r.uniform(-.25, .3), r.uniform(-.5, .5), r.uniform(-.3, .45); fo = r.uniform(-.4, .5)
        wrap(x, y, s, lambda X, Y: leaf(m, look((X, Y, z), (math.cos(a), math.sin(a), el), ro), s, s * .64, c, fo, cu, 'beech', r))
    for _ in range(needles):
        x, y, a = r.uniform(-T / 2, T / 2), r.uniform(-T / 2, T / 2), r.uniform(0, 6.3); s = r.uniform(0.012, 0.022); z = hz(x, y) + r.uniform(0.003, 0.02); c = tint((0.11, 0.06, 0.03), 0.45, r)
        d = Vector((math.cos(a), math.sin(a), 0)) * s; e = Vector((-d.y, d.x, 0)).normalized() * 0.0011; p = Vector((x, y, z)); m.add([p - e, p + e, p + d + e, p + d - e], [(0, 1, 2, 3)], c)
    for _ in range(moss):
        # a moss cushion: hundreds of tiny upright shoots seen from above
        x, y = r.uniform(-T / 2, T / 2), r.uniform(-T / 2, T / 2); rad = r.uniform(0.05, 0.16)
        for _ in range(int(rad * rad * 9000)):
            a, q = r.uniform(0, 6.3), rad * math.sqrt(r.random()); X, Y = x + q * math.cos(a), y + q * math.sin(a); X = (X + T / 2) % T - T / 2; Y = (Y + T / 2) % T - T / 2; z = hz(X, Y) + 0.012 + 0.03 * (1 - (q / rad) ** 2); c = tint((0.075, 0.13, 0.018), 0.4, r); s = r.uniform(0.006, 0.013); b = r.uniform(0, 6.3)
            for k in range(3): aa = b + k * 2.09; m.add([(X, Y, z), (X + math.cos(aa - .35) * s, Y + math.sin(aa - .35) * s, z - .004), (X + math.cos(aa + .35) * s, Y + math.sin(aa + .35) * s, z - .004)], [(0, 1, 2)], c)
    return m

def photo_ground(name, m, T, n, hgain=1.0):
    bpy.ops.wm.read_factory_settings(use_empty=True); o = m.ob(); p = shoot([o], n, n, 0, 0, T, 10, ['col', 'nor', 'ao', 'hgt']); ao = p['ao'][..., :1]
    c = p['col'][..., :3] * (0.35 + 0.65 * ao); out(name, c, p['nor'][..., :3], p['hgt'][..., 0])

def out(name, c, n, h):
    """colour sRGB; second sheet: normal x, y and height"""
    h = (h - np.percentile(h, 1)) / max(1e-6, np.percentile(h, 99) - np.percentile(h, 1)); save(f'{OUT}/ground_{name}_c.webp', srgb(c), 84); save(f'{OUT}/ground_{name}_n.webp', np.dstack([n[..., 0], n[..., 1], h]), 84)

def do_ground(which):
    n = 1024; np.random.seed(3)
    if 'floor' in which:
        T = 2.4; b = fft_noise(n, 1.7, 1, 40, 1) * 0.014; e = fft_noise(n, 1.2, 4, 300, 2); c = mixc((0.030, 0.020, 0.013), (0.065, 0.042, 0.025), ss(-1, 1.5, e))
        photo_ground('floor', litter(T, n, 11, 1500, 5000, 90, 7, b, c, [(0.19, 0.085, 0.035), (0.13, 0.062, 0.03), (0.24, 0.13, 0.05), (0.09, 0.05, 0.028), (0.17, 0.12, 0.045)]), T, n)
    if 'moss' in which:
        T = 2.0; b = fft_noise(n, 1.9, 1, 30, 5) * 0.022; e = fft_noise(n, 1.0, 3, 200, 6); c = mixc((0.035, 0.045, 0.012), (0.075, 0.105, 0.022), ss(-1, 1.2, e)); m = litter(T, n, 12, 110, 900, 30, 60, b, c, [(0.17, 0.085, 0.035), (0.21, 0.13, 0.05)])
        r = random.Random(5)
        for _ in range(5200):
            x, y, a, s = r.uniform(-T / 2, T / 2), r.uniform(-T / 2, T / 2), r.uniform(0, 6.3), r.uniform(0.03, 0.085); q = tint((0.085, 0.15, 0.03), 0.4, r)
            for ox in (0, -T if x > 0 else T):
                p = Vector((x + ox, y, 0.03)); d = Vector((math.cos(a), math.sin(a), 0.4)) * s; e2 = Vector((-d.y, d.x, 0)).normalized() * 0.0018; m.add([p - e2, p + e2, p + d * .6 + e2 * .7, p + d * .6 - e2 * .7, p + d + Vector((0, 0, -.02))], [(0, 1, 2, 3), (3, 2, 4)], q)
        photo_ground('moss', m, T, n)
    if 'rock' in which:
        T = 5.0; d1, d2, i = cells_noise(n, 7, 3); e1, e2, j = cells_noise(n, 19, 4); f = fft_noise(n, 1.35, 2, 400, 8, (1, 0.45)); g = fft_noise(n, 0.9, 20, 500, 9); wx, wy = fft_noise(n, 1.5, 2, 90, 41), fft_noise(n, 1.5, 2, 90, 42); d1, d2, i = (warp(q, wx, wy, 26) for q in (d1, d2, i)); e1, e2, j = (warp(q, wx, wy, 15) for q in (e1, e2, j)); crack = 1 - ss(0.0, 0.10, d2 - d1); cr2 = 1 - ss(0, 0.09, e2 - e1)
        h = i * 0.20 + j * 0.05 + f * 0.035 + g * 0.004 - crack * 0.09 - cr2 * 0.03; ly = ss(-0.6, 1.4, f + (i - .5)); c = mixc((0.105, 0.100, 0.092), (0.215, 0.205, 0.185), ly) * (0.82 + 0.3 * j[..., None]); c = c * (1 - 0.7 * np.maximum(crack, cr2 * .7))[..., None]
        ms = ss(0.3, 1.3, fft_noise(n, 1.3, 2, 120, 10) + crack * .8); c = mixc(c, (0.055, 0.085, 0.022), np.zeros_like(ms)) * (1 - ms[..., None] * .75) + np.array((0.05, 0.08, 0.02)) * ms[..., None] * .75 * (0.7 + 0.3 * g[..., None].clip(-1, 1)); out('rock', c.astype(np.float32), normals(h, T), h)
    if 'gravel' in which:
        T = 1.6; h = np.zeros((n, n), np.float32); c = np.full((n, n, 3), 0.05, np.float32) * np.array((1.1, 0.95, 0.75))
        for k, s, sd in ((26, 0.022, 1), (44, 0.014, 2), (80, 0.008, 3)):
            d1, d2, i = cells_noise(n, k, sd); dome = np.sqrt(np.clip(1 - (d1 / (0.42 + 0.2 * i)) ** 2, 0, 1)); hh = dome * s * (0.6 + 0.8 * i); up = hh > h; h = np.maximum(h, hh); t = (i * 7.13) % 1; q = mixc((0.13, 0.125, 0.115), (0.27, 0.25, 0.215), t) * (0.45 + 0.55 * dome[..., None]); c = np.where((up & (dome > 0))[..., None], q, c)
        g = fft_noise(n, 1, 10, 500, 6); out('gravel', (c * (1 + 0.12 * g[..., None])).astype(np.float32), normals(h + g * .0004, T), h)
    if 'asphalt' in which:
        # rolled stone in bitumen: worn stone faces proud, black binder between, hairline cracks
        T = 1.5; h = np.zeros((n, n), np.float32); c = np.full((n, n, 3), 0.017, np.float32); 
        for k, s, sd in ((110, 0.0026, 11), (170, 0.0018, 12), (240, 0.0011, 13)):
            d1, d2, i = cells_noise(n, k, sd); flat = np.clip((0.62 - d1) * 3.2, 0, 1); hh = flat * s * (0.55 + 0.6 * i); up = (hh > h) & (flat > 0.05); h = np.maximum(h, hh); t = (i * 9.7) % 1; q = mixc((0.030, 0.030, 0.031), (0.088, 0.085, 0.080), t ** 2.2) * (0.6 + 0.4 * flat[..., None]); c = np.where(up[..., None], q, c)
        g = fft_noise(n, 1.0, 2, 60, 15); c *= (1 + 0.14 * g[..., None]); out('asphalt', c.astype(np.float32), normals(h, T), h)
    if 'bark' in which:
        N = 512
        # beech: smooth grey skin, fine rings, lenticels, blotches of lichen
        f = fft_noise(n, 1.2, 2, 200, 21, (1, 0.35))[:, :]; g = fft_noise(n, 1.5, 1, 40, 22); l = fft_noise(n, 0.6, 30, 260, 23, (0.5, 2.2)); h = f * .0015 + np.minimum(0, -(ss(1.3, 2.2, l))) * .003; c = mixc((0.105, 0.100, 0.085), (0.235, 0.230, 0.205), ss(-1.6, 1.6, g + f * .5)); c = c * (1 - .45 * ss(1.2, 2.2, l))[..., None]; li = ss(0.9, 1.6, fft_noise(n, 1.1, 3, 90, 24)); c = c * (1 - li[..., None] * .6) + np.array((0.16, 0.19, 0.12)) * li[..., None] * .6; nb = normals(h, 1.0); save(f'{OUT}/bark_beech_c.webp', srgb(c), 84); save(f'{OUT}/bark_beech_n.webp', nb, 84)
        # spruce: thin red-brown plates with dark gaps
        d1, d2, i = cells_noise(n, 13, 31); e1, e2, j = cells_noise(n, 37, 32); w = fft_noise(n, 1.4, 2, 200, 33); wx, wy = fft_noise(n, 1.4, 2, 120, 43, (1, .5)), fft_noise(n, 1.4, 2, 120, 44); d1, d2, i = (warp(q, wx, wy, 22) for q in (d1, d2, i)); e1, e2, j = (warp(q, wx, wy, 14) for q in (e1, e2, j)); gap = 1 - ss(0.02, 0.2, d2 - d1 + w * .03); g2 = 1 - ss(0, 0.14, e2 - e1); h = i * .010 + j * .003 - gap * .012 - g2 * .003 + w * .0012; c = mixc((0.085, 0.060, 0.045), (0.205, 0.150, 0.115), np.clip(i * .7 + j * .4, 0, 1)); c = c * (1 - .72 * gap - .22 * g2).clip(0.1, 1)[..., None]; save(f'{OUT}/bark_spruce_c.webp', srgb(c.astype(np.float32)), 84); save(f'{OUT}/bark_spruce_n.webp', normals(h, 1.0), 84)

if 'atlas' in ARGS: do_atlas()
if 'ground' in ARGS: do_ground(ARGS[ARGS.index('ground') + 1].split(',') if len(ARGS) > ARGS.index('ground') + 1 else ['floor', 'moss', 'rock', 'gravel', 'asphalt', 'bark'])
if 'trees' in ARGS:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import trees; trees.build(OUT)
