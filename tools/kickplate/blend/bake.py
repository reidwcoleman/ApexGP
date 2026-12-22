# The light in a building, traced by Cycles and written down for the game: a picture for its walls, floors and ceilings
# (light_<id>.webp) and a colour for every corner of what stands in it (glow_<id>.binz).
#   blender -b -P tools/kickplate/blend/bake.py -- DIR [samples]     DIR: what plan.mjs wrote; props_<id> must be packed
# What is written is the light that falls on a place over pi, without the sun's own beam: that, and its shadow, are the
# game's. Its bounce is in here.
import bpy, sys, os, json, gzip, math, time
import numpy as np
D = sys.argv[sys.argv.index('--') + 1]; SAMPLES = int((sys.argv[sys.argv.index('--') + 2:] or [256])[0])
OUT = 'public/kickplate'; P = json.load(open(f'{D}/plan.json')); ID = P['id']
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = True
cy.device = 'GPU'; cy.samples = SAMPLES; cy.max_bounces = 10; cy.diffuse_bounces = 8; cy.use_adaptive_sampling = False; cy.sample_clamp_indirect = 12; cy.use_denoising = False

def node_mat(name, twoside=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; b = t.nodes.new('ShaderNodeBsdfDiffuse'); o = t.nodes.new('ShaderNodeOutputMaterial')
    t.links.new(a.outputs['Color'], b.inputs['Color']); t.links.new(b.outputs[0], o.inputs[0]); return m
def mesh(name, pos, idx, col, nor=None, m=None):
    me = bpy.data.meshes.new(name); n, f = len(pos), len(idx) // 3
    me.vertices.add(n); me.vertices.foreach_set('co', pos.astype(np.float32).ravel()); me.loops.add(f * 3); me.loops.foreach_set('vertex_index', idx.astype(np.int32)); me.polygons.add(f); me.polygons.foreach_set('loop_start', np.arange(f, dtype=np.int32) * 3); me.polygons.foreach_set('loop_total', np.full(f, 3, np.int32)); me.update()
    a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.hstack([np.minimum(col, .92), np.ones((n, 1))]).astype(np.float32).ravel())
    if nor is not None: me.polygons.foreach_set('use_smooth', np.ones(f, bool)); me.normals_split_custom_set_from_vertices(nor.tolist())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m or WALL); return o
WALL = node_mat('wall'); THING = node_mat('thing')

# ---- the building
J = json.load(open(f'{D}/shell.json')); raw = open(f'{D}/shell.bin', 'rb').read(); n = J['n']
f32 = np.frombuffer(raw, np.float32, n * 8); pos, col, lm = f32[:n * 3].reshape(n, 3), f32[n * 3:n * 6].reshape(n, 3), f32[n * 6:].reshape(n, 2); idx = np.frombuffer(raw, np.uint32, J['i'], n * 32)
tri = idx.reshape(-1, 3); on = lm[tri[:, 0], 0] > 1.5
def part(mask, name):
    t = tri[mask]; u, inv = np.unique(t, return_inverse=True); return mesh(name, pos[u], inv.ravel(), col[u]), u, inv.ravel()
shell, u, inv = part(on, 'shell'); part(~on, 'trim')
uv = shell.data.uv_layers.new(name='lm'); uv.data.foreach_set('uv', (lm[u] - 2)[inv].astype(np.float32).ravel())

# ---- what stands in it and round it
Q = json.load(open(f'{OUT}/props_{ID}.json')); B = gzip.open(f'{OUT}/props_{ID}.binz').read(); things = []; allp = []; sheets = []
for name, q in Q.items():
    if name.startswith('win') or name in ('hills', 'lake'): continue
    N = q['n']; lo, hi = np.array(q['lo']), np.array(q['hi']); p = np.frombuffer(B, np.uint16, N * 4, q['p']).reshape(N, 4)[:, :3] / 65535 * (hi - lo) + lo
    no = np.frombuffer(B, np.int8, N * 4, q['nor']).reshape(N, 4)[:, :3] / 127.; no /= np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-6); c = (np.frombuffer(B, np.uint8, N * 4, q['c']).reshape(N, 4)[:, :3] / 255.) ** 2; ix = np.frombuffer(B, np.uint32 if q['wide'] else np.uint16, q['i'], q['idx'])
    if q.get('at'):
        o = mesh(name, p, ix, c, no, THING)
        o.hide_render = True
        for x, y, z, s, r in q['at']:
            k = bpy.data.objects.new(name, o.data); sc.collection.objects.link(k); k.location = (x, y, z); k.scale = (s, s, s); k.rotation_euler = (0, r, 0)
    else: allp.append((name, p, ix, c, no)); hang = [(a, n_) for k_, a, n_ in q.get('g', []) if k_ in ('drape', 'leaf')]; sheets.append(np.zeros(len(ix) // 3, bool) if not hang else np.isin(np.arange(len(ix) // 3), np.concatenate([np.arange(a // 3, (a + n_) // 3) for a, n_ in hang])))
# (all of it one thing: Cycles gets the scene ready once for it, not once for each)
info, at, ii = {}, 0, []
for name, p, ix, c, no in allp: info[name] = [at, len(p)]; ii.append(ix.astype(np.int64) + at); at += len(p)
IX = np.concatenate(ii); NO = np.concatenate([a[4] for a in allp]); PO = np.concatenate([a[1] for a in allp])
things = mesh('things', PO, IX, np.concatenate([a[3] for a in allp]), NO, THING)
# where the light on them is read: three spots well inside every face. A corner is just where one box stands against the next
F = IX.reshape(-1, 3); mid = PO[F].mean(1, keepdims=True); SP = mid + (PO[F] - mid) * .55; fn = np.cross(PO[F[:, 1]] - PO[F[:, 0]], PO[F[:, 2]] - PO[F[:, 0]]); AR = np.linalg.norm(fn, axis=1); fn /= np.maximum(AR, 1e-12)[:, None]
SP = SP + fn[:, None] * .0012; turn = np.zeros(len(F), bool); o_ = 0
for (name, p, ix, c, no), sh in zip(allp, sheets):   # (a curtain is one sheet: read the side that looks into the room; a leaf, the side that looks up)
    n_ = len(ix) // 3; to = (np.array([(p[:, 0].min() + p[:, 0].max()) / 2, 50 if name in ('trees', 'grounds', 'lodge_out') else 0, (p[:, 2].min() + p[:, 2].max()) / 2]) - mid[o_:o_ + n_, 0]); to[:, 1] = to[:, 1] if to[0, 1] > 20 else 0; turn[o_:o_ + n_] = sh & ((fn[o_:o_ + n_] * to).sum(1) < 0); o_ += n_
SP = SP - fn[:, None] * .0024 * turn[:, None, None]; order = np.arange(len(F) * 3).reshape(-1, 3); order[turn] = order[turn][:, [0, 2, 1]]; sn = NO[F].copy(); sn[turn] *= -1
spots = mesh('spots', SP.reshape(-1, 3), order.ravel(), np.full((len(F) * 3, 3), .5), sn.reshape(-1, 3), THING)
for k in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(spots, 'visible_' + k, False)

# ---- the light: the photographed sky, the sun, the lamps
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']
img = bpy.data.images.load(os.path.abspath(f'{OUT}/sky_{ID}.webp')); img.colorspace_settings.name = 'Non-Color'; K = json.load(open(f'{OUT}/skies.json'))[ID]
def math_(op, a, b=None):
    q = t.nodes.new('ShaderNodeMath'); q.operation = op
    for k, v in enumerate((a, b)):
        if v is None: continue
        if isinstance(v, (int, float)): q.inputs[k].default_value = v
        else: t.links.new(v, q.inputs[k])
    return q.outputs[0]
tc = t.nodes.new('ShaderNodeTexCoord'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Generated'], sp.inputs[0]); X, Y, Z = sp.outputs
U = math_('ADD', math_('DIVIDE', math_('ARCTAN2', Z, X), 2 * math.pi), .5); el = math_('DIVIDE', math_('ARCSINE', Y), math.pi); V = math_('MAXIMUM', math_('SUBTRACT', 1, math_('DIVIDE', math_('SUBTRACT', .5, el), .54)), .002)
cb = t.nodes.new('ShaderNodeCombineXYZ'); t.links.new(U, cb.inputs[0]); t.links.new(V, cb.inputs[1]); tx = t.nodes.new('ShaderNodeTexImage'); tx.image = img; tx.extension = 'EXTEND'; t.links.new(cb.outputs[0], tx.inputs[0])
sq = t.nodes.new('ShaderNodeVectorMath'); sq.operation = 'MULTIPLY'; t.links.new(tx.outputs[0], sq.inputs[0]); t.links.new(tx.outputs[0], sq.inputs[1]); t.links.new(sq.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = K
w.cycles.sampling_method = 'MANUAL'; w.cycles.sample_map_resolution = 1024
from mathutils import Vector
s = bpy.data.lights.new('sun', 'SUN'); E = max(P['sunC']); s.energy = E; s.color = [c / E for c in P['sunC']]; s.angle = math.radians(.8); sun = bpy.data.objects.new('sun', s); sc.collection.objects.link(sun); sun.rotation_mode = 'QUATERNION'; sun.rotation_quaternion = Vector((P['sun']['x'], P['sun']['y'], P['sun']['z'])).to_track_quat('Z', 'Y')
lamps = []
for l in P['lamps']:
    if l['look'] == 'shade':   # (some of it gets out under the rim, to the walls)
        e = max(l['r'], l['g'], l['b']); q = bpy.data.lights.new('lamp', 'POINT'); q.energy = 4 * math.pi ** 2 * e * .3; q.color = (l['r'] / e, l['g'] / e, l['b'] / e); q.shadow_soft_size = .05; o = bpy.data.objects.new('lamp', q); sc.collection.objects.link(o); o.location = (l['x'], l['y'] - .1, l['z']); lamps.append(o)
    at = [(l['x'] + k * .28, l['y'], l['z']) for k in range(-2, 3)] if l['look'] == 'tube' else [(l['x'], l['y'], l['z'])]
    for a in at:
        q = bpy.data.lights.new('lamp', 'POINT'); e = max(l['r'], l['g'], l['b']); q.energy = 4 * math.pi ** 2 * e / len(at) * (1.35 if l['look'] == 'shade' else 1); q.color = (l['r'] / e, l['g'] / e, l['b'] / e); q.shadow_soft_size = .03 if l['look'] != 'fire' else .16
        o = bpy.data.objects.new('lamp', q); sc.collection.objects.link(o); o.location = a; lamps.append(o)

for x, y, z in json.load(open(f'{D}/sconces.json')):
    q = bpy.data.lights.new('lamp', 'POINT'); q.energy = 5.5; q.color = (1, .72, .42); q.shadow_soft_size = .03; o = bpy.data.objects.new('lamp', q); sc.collection.objects.link(o); o.location = (x, y, z); lamps.append(o)

# ---- bake
bk = sc.render.bake; bk.margin = 6; bk.margin_type = 'EXTEND'; bk.use_pass_color = False; bk.use_clear = True
def two(fn):
    """everything but the sun; then the sun's bounce alone; together"""
    sun.hide_render = True; bk.use_pass_direct = bk.use_pass_indirect = True; a = fn()
    sun.hide_render = False; bg.inputs[1].default_value = 0; [setattr(o, 'hide_render', True) for o in lamps]; bk.use_pass_direct = False; b = fn()
    bg.inputs[1].default_value = K; [setattr(o, 'hide_render', False) for o in lamps]; return a + b
def pick(o): [q.select_set(False) for q in bpy.context.selected_objects]; o.select_set(True); bpy.context.view_layer.objects.active = o
t0 = time.time(); Wd, Ht = J['w'], J['h']; im = bpy.data.images.new('bake', Wd, Ht, float_buffer=True, alpha=False); nd = WALL.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; WALL.node_tree.nodes.active = nd
def walls():
    pick(shell); bpy.ops.object.bake(type='DIFFUSE', target='IMAGE_TEXTURES', uv_layer='lm'); px = np.empty(Wd * Ht * 4, np.float32); im.pixels.foreach_get(px); return px.reshape(Ht, Wd, 4)[..., :3].copy()
px = two(walls); print(f'BAKE walls {Wd}x{Ht} in {time.time() - t0:.0f} s, mean {px.mean():.3f}')

def denoise(a):
    src = bpy.data.images.new('src', Wd, Ht, float_buffer=True, alpha=False); src.colorspace_settings.name = 'Non-Color'; src.pixels.foreach_set(np.dstack([a, np.ones((Ht, Wd))]).astype(np.float32).ravel()); src.filepath_raw = f'{D}/raw.exr'; src.file_format = 'OPEN_EXR'; src.save()
    q = bpy.data.scenes.new('dn'); q.render.resolution_x, q.render.resolution_y, q.render.resolution_percentage = Wd, Ht, 100; ng = bpy.data.node_groups.new('c', 'CompositorNodeTree'); q.compositing_node_group = ng
    i = ng.nodes.new('CompositorNodeImage'); i.image = bpy.data.images.load(f'{D}/raw.exr'); d = ng.nodes.new('CompositorNodeDenoise'); ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); g = ng.nodes.new('NodeGroupOutput'); ng.links.new(i.outputs['Image'], d.inputs['Image']); ng.links.new(d.outputs[0], g.inputs[0])
    q.render.image_settings.file_format = 'OPEN_EXR'; q.render.image_settings.color_depth = '32'; q.render.filepath = f'{D}/dn.exr'; q.render.use_compositing = True; q.render.use_sequencer = False; q.render.dither_intensity = 0; q.view_settings.view_transform = 'Standard'
    with bpy.context.temp_override(scene=q, window=None): bpy.ops.render.render(write_still=True, scene='dn')
    r = bpy.data.images.load(f'{D}/dn.exr'); r.colorspace_settings.name = 'Non-Color'; o = np.empty(Wd * Ht * 4, np.float32); r.pixels.foreach_get(o); return o.reshape(Ht, Wd, 4)[..., :3]
dn = denoise(px); print('BAKE denoised, mean', round(float(dn.mean()), 3)); np.save(f'{D}/light.npy', dn.astype(np.float16))

t0 = time.time(); me = spots.data; N = len(PO); M = len(me.vertices); a = me.attributes.new('glow', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a
def corners():
    pick(spots); bpy.ops.object.bake(type='DIFFUSE', target='VERTEX_COLORS'); c = np.empty(M * 4, np.float32); me.attributes['glow'].data.foreach_get('color', c); return c.reshape(M, 4)[:, :3].copy()
q = two(corners)
# a corner is lit as the spots round it are; those that landed inside something else say nothing
w = np.repeat(AR, 3) + 1e-9; lum = q.mean(1); top = np.zeros(N); np.maximum.at(top, IX, lum); w = np.where(lum < top[IX] * .04, w * 1e-4, w); ws = np.bincount(IX, w, N); g = np.stack([np.bincount(IX, q[:, i] * w, N) for i in range(3)], 1) / np.maximum(ws, 1e-20)[:, None]
# and shares with those beside it that face the same way: takes the grain out
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); k = np.maximum(0, (NO[e[:, 0]] * NO[e[:, 1]]).sum(1) - .6) * 1.25 * (np.linalg.norm(PO[e[:, 0]] - PO[e[:, 1]], axis=1) < .5)
for _ in range(2):
    w_ = 1 + np.bincount(e[:, 0], k, N); g = np.stack([g[:, i] + np.bincount(e[:, 0], g[e[:, 1], i] * k, N) for i in range(3)], 1) / w_[:, None]
print(f'BAKE {M} spots in {time.time() - t0:.0f} s, mean {g.mean():.3f}, dark {(g.max(1) < .002).mean():.3f}')
KG = min(8., float(np.percentile(g, 99.7))); rng = np.random.default_rng(1)
open(f'{OUT}/glow_{ID}.binz', 'wb').write(gzip.compress((np.sqrt(np.clip(g / KG, 0, 1)) * 255 + .5).clip(1, 255).astype(np.uint8).tobytes(), 9, mtime=0))
KL = float(np.percentile(dn, 99.9)); np.save(f'{D}/light8.npy', (np.sqrt(np.clip(dn / KL, 0, 1)) * 255 + rng.random(dn.shape) - .5).clip(0, 255).round().astype(np.uint8)[::-1])
json.dump({'light': round(KL, 4), 'glow': round(KG, 4), 'at': info}, open(f'{OUT}/bake_{ID}.json', 'w')); print('BAKE done', KL, KG)
