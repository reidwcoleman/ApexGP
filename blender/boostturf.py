# Boostball's turf: a square of real mown grass, every blade modelled, seen from straight above and lit by a
# soft sky, rendered to one seamless tile the pitch's shaders read in place of a noise.
#   blender -b --factory-startup --python blender/boostturf.py -- <folder>     -> <folder>/turf_rgb.png
#   python3 tools/boost/turftile.py <folder>                                   -> public/boost/turf.webp
import bpy, sys, math
import numpy as np
out = sys.argv[sys.argv.index('--') + 1]
SIZE, PX = 320.0, 1024            # cm across the tile (the pitch's own scale), pixels
rng = np.random.default_rng(7)
N = 118000

# where the blades stand: a jittered grid, so there's no bald spot and no clump big enough to be seen repeating
k = int(math.sqrt(N))
gx, gy = np.meshgrid(np.arange(k), np.arange(k))
px = ((gx.ravel() + rng.random(k * k)) / k) * SIZE
py = ((gy.ravel() + rng.random(k * k)) / k) * SIZE
n = k * k


def wave(x, y, seed, octs=((3, 1.0), (7, 0.7), (13, 0.5))):
    """soft noise that repeats with the tile"""
    r = np.random.default_rng(seed)
    v = np.zeros_like(x)
    for f, a in octs:
        for _ in range(4):
            u, w, p = r.integers(-f, f + 1), r.integers(-f, f + 1), r.random() * 6.283
            v += a * np.sin((u * x + w * y) / SIZE * 6.28318 + p)
    return v / 4


# each blade: which way it lies (mostly the mower's way, turned a little from tuft to tuft), how long, how wide
tuft = wave(px, py, 3, ((9, 1.0), (17, 1.0), (29, 0.8)))
ang = math.pi / 2 + tuft * 0.75 + rng.normal(0, 0.62, n)
ang[rng.random(n) < 0.14] = rng.random() * 6.283
stray = rng.random(n) < 0.16
ang[stray] = rng.random(stray.sum()) * 6.28318
length = 7.4 * (0.6 + 0.7 * rng.random(n)) * (1 + 0.18 * wave(px, py, 5, ((11, 1.0), (23, 1.0))))
width = 0.82 * (0.7 + 0.65 * rng.random(n))
lean = np.clip(0.72 + rng.normal(0, 0.24, n), 0.15, 1.25)       # radians off upright at the tip
T = np.array([0.0, 0.34, 0.68, 1.0])
W = np.array([0.8, 1.0, 0.74, 0.05])
dx, dy = np.cos(ang), np.sin(ang)
verts = np.zeros((n, 8, 3), np.float32)
X, Z = np.zeros(n), np.zeros(n)
for j, t in enumerate(T):
    if j:
        a = lean * (T[j] + T[j - 1]) / 2 * 1.35
        s = (T[j] - T[j - 1]) * length
        X = X + np.sin(a) * s
        Z = Z + np.cos(a) * s
    for q, sd in enumerate((-1, 1)):
        # (a blade is folded along its middle: one half tips toward the light)
        verts[:, j * 2 + q, 0] = px + dx * X - dy * sd * width * W[j] / 2
        verts[:, j * 2 + q, 1] = py + dy * X + dx * sd * width * W[j] / 2
        verts[:, j * 2 + q, 2] = Z + sd * width * 0.16
# colour: every blade its own green, a paler tip, some yellowing, the odd straw one
g = rng.random(n)
base = np.stack([0.20 + 0.10 * g, 0.44 + 0.16 * g, 0.075 + 0.03 * g], 1)
yel = (rng.random(n) < 0.16)[:, None]
base = np.where(yel, base * [1.42, 1.1, 0.8], base)
blu = (rng.random(n) < 0.2)[:, None]
base = np.where(blu, base * [0.78, 0.92, 1.25], base)
dead = (rng.random(n) < 0.022)[:, None]
base = np.where(dead, [0.62, 0.52, 0.27], base)
cols = np.zeros((n, 8, 4), np.float32)
cols[..., 3] = 1
for j, t in enumerate(T):
    f = (0.62 + 0.5 * t)
    for q in (0, 1):
        cols[:, j * 2 + q, :3] = base * f * (1.0 + (0.14 if q else -0.1)) + np.array([0.05, 0.05, 0.02]) * max(0, t - 0.6)

# copies of what hangs over an edge, so the tile meets itself
parts = [(verts, cols)]
for ox in (-1, 0, 1):
    for oy in (-1, 0, 1):
        if ox == oy == 0:
            continue
        m = np.ones(n, bool)
        pad = 14
        if ox:
            m &= (px < pad) if ox > 0 else (px > SIZE - pad)
        if oy:
            m &= (py < pad) if oy > 0 else (py > SIZE - pad)
        parts.append((verts[m] + np.array([ox * SIZE, oy * SIZE, 0], np.float32), cols[m]))
V = np.concatenate([p[0] for p in parts]).reshape(-1, 3)
C = np.concatenate([p[1] for p in parts]).reshape(-1, 4)
m = len(V) // 8
quad = np.array([[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 7, 6]])
F = (np.arange(m)[:, None, None] * 8 + quad[None]).reshape(-1)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
me = bpy.data.meshes.new('grass')
me.vertices.add(len(V))
me.vertices.foreach_set('co', V.ravel())
me.loops.add(len(F))
me.loops.foreach_set('vertex_index', F)
me.polygons.add(len(F) // 4)
me.polygons.foreach_set('loop_start', np.arange(0, len(F), 4))
me.update(calc_edges=True)
a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
a.data.foreach_set('color', C.ravel())
ob = bpy.data.objects.new('grass', me)
sc.collection.objects.link(ob)


def mat(name, build):
    mt = bpy.data.materials.new(name)
    mt.use_nodes = True
    nt = mt.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(build(nt), o.inputs['Surface'])
    return mt


def leaf(nt):
    c = nt.nodes.new('ShaderNodeVertexColor')
    c.layer_name = 'Col'
    d, tr, gl = nt.nodes.new('ShaderNodeBsdfDiffuse'), nt.nodes.new('ShaderNodeBsdfTranslucent'), nt.nodes.new('ShaderNodeBsdfGlossy')
    gl.inputs['Roughness'].default_value = 0.42
    for q in (d, tr):
        nt.links.new(c.outputs['Color'], q.inputs['Color'])
    m1, m2 = nt.nodes.new('ShaderNodeMixShader'), nt.nodes.new('ShaderNodeMixShader')
    m1.inputs[0].default_value, m2.inputs[0].default_value = 0.35, 0.05
    nt.links.new(d.outputs[0], m1.inputs[1])
    nt.links.new(tr.outputs[0], m1.inputs[2])
    nt.links.new(m1.outputs[0], m2.inputs[1])
    nt.links.new(gl.outputs[0], m2.inputs[2])
    return m2.outputs[0]


def soil(nt):
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    d.inputs['Color'].default_value = (0.05, 0.06, 0.02, 1)
    return d.outputs[0]


gm = bpy.data.meshes.new('soil')
gm.from_pydata([(-60, -60, 0), (SIZE + 60, -60, 0), (SIZE + 60, SIZE + 60, 0), (-60, SIZE + 60, 0)], [], [(0, 1, 2, 3)])
go = bpy.data.objects.new('soil', gm)
sc.collection.objects.link(go)
leafM, soilM = mat('leaf', leaf), mat('soil', soil)
me.materials.append(leafM)
gm.materials.append(soilM)

cam = bpy.data.cameras.new('c')
cam.type = 'ORTHO'
cam.ortho_scale = SIZE
cam.clip_end = 1000
co = bpy.data.objects.new('c', cam)
co.location = (SIZE / 2, SIZE / 2, 300)
sc.collection.objects.link(co)
sc.camera = co
w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.85, 0.93, 1, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.7
sun = bpy.data.lights.new('s', 'SUN')
sun.energy, sun.angle = 2.6, 0.5
so = bpy.data.objects.new('s', sun)
so.rotation_euler = (0.55, 0.35, 0)
sc.collection.objects.link(so)

sc.render.engine = 'CYCLES'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'
    pr.get_devices()
    for d in pr.devices:
        d.use = True
    sc.cycles.device = 'GPU'
except Exception as e:
    print('cpu', e)
sc.cycles.samples = 40
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 4
sc.render.resolution_x = sc.render.resolution_y = PX
sc.view_settings.view_transform = 'Raw'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_depth = '16'
sc.render.filepath = f'{out}/turf_rgb.png'
bpy.ops.render.render(write_still=True)
print('turf done', m, 'blades')
