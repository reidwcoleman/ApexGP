# Venice, in Blender: builds the city (tools/venice/city.py runs in here), then has Cycles trace its light.
#   blender -b -P blender/venice/build.py -- [build] [bake SAMPLES] [save]
# Written to assets-src/venice/build/light.npz: for every lightmap page and every corner of the small parts, the light over pi
# from the sky and all the bounces, and apart from it how much of the sun arrives.
import bpy, sys, os, math, time, runpy
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); PL = os.environ.get('PLACE', 'venice'); B = f'{ROOT}/assets-src/{PL}/build'; PUB = f'{ROOT}/public/{PL}/'; sys.path.insert(0, ROOT + '/assets-src/venice/blpy'); sys.path.insert(0, ROOT + '/tools/venice'); A = sys.argv[sys.argv.index('--') + 1:]
import warnings; warnings.filterwarnings('ignore'); T0 = time.time(); log = lambda *a: print(f'[{time.time() - T0:6.1f}]', *a, flush=True)
if 'build' in A: sys.argv = sys.argv[:1]; runpy.run_path(ROOT + ('/tools/venice/city.py' if PL == 'venice' else f'/tools/{PL}/land.py'), run_name='city'); log('city built')
if 'bake' not in A and 'save' not in A: sys.exit()
import cv2
from mesh import MATS
PAGE = 2048; PAD = 2; SPP = int(A[A.index('bake') + 1]) if 'bake' in A else 16
import json; K = json.load(open(PUB + 'sky.json')); SUN_AZ, SUN_E = K.get('az', 218.), np.array(K.get('sun', [6.3, 5.55, 4.55]))
z = np.load(B + '/city.npz'); p, n, uv, tint, mat, lm, idx, ch = (z[k] for k in ('p', 'n', 'uv', 't', 'm', 'lm', 'i', 'charts'))
# ---- lightmap pages
order = np.argsort(-ch[:, 1] * 4096 - ch[:, 0]); at = np.zeros((len(ch), 3), int); pg = x = y = rh = 0
for c in order:
    w, h = ch[c] + 2 * PAD
    if x + w > PAGE: x = 0; y += rh; rh = 0
    if y + h > PAGE: pg += 1; x = y = rh = 0
    at[c] = (pg, x + PAD, y + PAD); x += w; rh = max(rh, h)
NP = pg + 1; ci = lm[:, 0].astype(int); on = ci >= 0; page = np.where(on, at[ci, 0], -1); luv = np.where(on[:, None], (at[ci, 1:] + lm[:, 1:]) / PAGE, 0); log('pages', NP, 'filled', (ch[:, 0] * ch[:, 1]).sum() / PAGE ** 2 / NP)
# ---- what colour things are, for the light they throw on each other
LIN = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); MEAN = {}
for k in MATS:
    f = f'{ROOT}/assets-src/{PL}/surf/{k}_c.png'; MEAN[k] = LIN(cv2.imread(f)[::4, ::4, ::-1] / 255.).mean((0, 1)) if os.path.exists(f) else np.array(dict(iron=(.6, .6, .6), glass=(.05, .05, .06), shop=(.25, .2, .15), sign=(.5, .4, .35), gold=(.8, .6, .3), copper=(.3, .5, .42), dark=(.03, .03, .03), leaf=(.8, .8, .8), plant=(.055, .10, .03) if PL == 'venice' else (.13, .13, .07), ground=(.40, .20, .10), rock=(.30, .17, .10), rust=(.3, .2, .15), planks=(.35, .27, .19), lampglass=(.7, .6, .6)).get(k, (.5, .5, .5)))
MM = np.array([MEAN[k] for k in MATS]); col = np.clip(MM[mat] * LIN(tint[:, :3] / 255.) * np.where(mat == MATS.index('masegni'), 1.35, 1.)[:, None], 0, .85)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'METAL'
cy.device = 'GPU'; cy.max_bounces = 6; cy.diffuse_bounces = 6; cy.use_adaptive_sampling = False; cy.sample_clamp_indirect = 6; cy.use_denoising = False
def nmat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; b = t.nodes.new('ShaderNodeBsdfDiffuse'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(a.outputs['Color'], b.inputs['Color']); t.links.new(b.outputs[0], o.inputs[0]); return m
PLANT = MATS.index('plant')
def mesh(name, pos, ix, c, nor, m, luv=None, al=None):
    me = bpy.data.meshes.new(name); k, f = len(pos), len(ix) // 3; me.vertices.add(k); me.vertices.foreach_set('co', pos.astype(np.float32).ravel()); me.loops.add(f * 3); me.loops.foreach_set('vertex_index', ix.astype(np.int32)); me.polygons.add(f); me.polygons.foreach_set('loop_start', np.arange(f, dtype=np.int32) * 3); me.update()
    a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.hstack([c, np.ones((k, 1)) if al is None else al[:, None]]).astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(f, bool)); me.normals_split_custom_set_from_vertices(nor.tolist())
    if luv is not None: u = me.uv_layers.new(name='lm'); u.data.foreach_set('uv', luv[ix].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m); return o
tp = page[idx[:, 0]]; pages = []
for k in range(NP):
    t = idx[tp == k]; u, inv = np.unique(t, return_inverse=True); m = nmat(f'page{k}'); im = bpy.data.images.new(f'lm{k}', PAGE, PAGE, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'; ti = m.node_tree.nodes.new('ShaderNodeTexImage'); ti.image = im; m.node_tree.nodes.active = ti; pages.append((mesh(f'page{k}', p[u], inv.ravel(), col[u], n[u], m, luv[u]), im))
t = idx[tp < 0]; u, inv = np.unique(t, return_inverse=True); TH = nmat('thing'); nt_ = TH.node_tree; at_ = next(q for q in nt_.nodes if q.type == 'ATTRIBUTE'); di_ = next(q for q in nt_.nodes if q.type == 'BSDF_DIFFUSE'); ou_ = next(q for q in nt_.nodes if q.type == 'OUTPUT_MATERIAL'); tr_ = nt_.nodes.new('ShaderNodeBsdfTransparent'); mx_ = nt_.nodes.new('ShaderNodeMixShader'); nt_.links.new(at_.outputs['Alpha'], mx_.inputs[0]); nt_.links.new(tr_.outputs[0], mx_.inputs[1]); nt_.links.new(di_.outputs[0], mx_.inputs[2]); nt_.links.new(mx_.outputs[0], ou_.inputs[0]); cy.transparent_max_bounces = 6; things = mesh('things', p[u], inv.ravel(), col[u], n[u], TH, None, np.where(mat[u] == PLANT, .5, 1.))
# (the light on small parts is read at three spots well inside every face: a corner is only where one box stands against the next)
F = t; Pf = p[F]; mid = Pf.mean(1, keepdims=True); fn = np.cross(Pf[:, 1] - Pf[:, 0], Pf[:, 2] - Pf[:, 0]); area = np.linalg.norm(fn, axis=1); fn /= np.maximum(area, 1e-12)[:, None]; SP = mid + (Pf - mid) * .6 + fn[:, None] * .004; spots = mesh('spots', SP.reshape(-1, 3), np.arange(len(F) * 3), np.full((len(F) * 3, 3), .5), n[F].reshape(-1, 3), nmat('spot'))
for k in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(spots, 'visible_' + k, False)
# (and in the air along the course, at the height of the bars, on six small cards and a seventh that faces the sun: how the bike and the hands are lit)
el, az = math.radians(K['el']), math.radians(SUN_AZ); SDN = np.array([math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el)])
LN = z['line']; hd = np.gradient(LN[:, :2], axis=0); hd /= np.linalg.norm(hd, axis=1, keepdims=True); hi = np.array([np.nanmax([z['top'][min(len(z['s']) - 1, i * 10)], LN[i, 2] if i > 112 or PL != 'venice' else 11]) for i in range(len(LN))]); DIR = np.array([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0], SDN], float); PP, PN = [], []
for i in range(0, len(LN), 2):
    for d in (1., 0., -1.):
        o = np.array([LN[i, 0] - hd[i, 1] * d, LN[i, 1] + hd[i, 0] * d, hi[i] + 1.05])
        for q in DIR: u = np.cross(q, [.3, .5, .81]); u /= np.linalg.norm(u); w_ = np.cross(q, u); PP += [o + q * .02 + u * .015, o + q * .02 - u * .008 + w_ * .013, o + q * .02 - u * .008 - w_ * .013]; PN += [q] * 3
NS = len(F) * 3; probes = mesh('probes', np.array(PP), np.arange(len(PP)), np.full((len(PP), 3), .5), np.array(PN), nmat('probe'))
for k in ('diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(probes, 'visible_' + k, False)
wl = mesh('water', np.c_[z['wv'], np.full(len(z['wv']), -.95)], z['wt'].ravel(), np.tile([[.05, .085, .07]], (len(z['wv']), 1)), np.tile([[0, 0, 1.]], (len(z['wv']), 1)), TH)
# ---- the sky and the sun
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(B + '/sky.hdr'); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], bg.inputs[0])
lu = (.5 - K['u']) * 360; mp.inputs['Rotation'].default_value[2] = math.radians(lu - SUN_AZ); w.cycles.sampling_method = 'MANUAL'; w.cycles.sample_map_resolution = 512
from mathutils import Vector
el, az = math.radians(K['el']), math.radians(SUN_AZ); SD = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el))); s = bpy.data.lights.new('sun', 'SUN'); s.energy = SUN_E.max(); s.color = (SUN_E / SUN_E.max()).tolist(); s.angle = math.radians(.9); sun = bpy.data.objects.new('sun', s); sc.collection.objects.link(sun); sun.rotation_mode = 'QUATERNION'; sun.rotation_quaternion = SD.to_track_quat('Z', 'Y')
if 'save' in A: bpy.ops.wm.save_as_mainfile(filepath=B + '/city.blend'); log('saved .blend')
if 'bake' not in A: sys.exit()
bk = sc.render.bake; bk.use_pass_color = False; bk.margin = PAD + 1; bk.margin_type = 'EXTEND'
def bake(o, spp, direct, indirect, vert):
    for q in sc.objects: q.select_set(q == o)
    bpy.context.view_layer.objects.active = o; cy.samples = spp; bk.use_pass_direct = direct; bk.use_pass_indirect = indirect; bk.target = 'VERTEX_COLORS' if vert else 'IMAGE_TEXTURES'; bpy.ops.object.bake(type='DIFFUSE')
def world(on): bg.inputs[1].default_value = 1. if on else 0.
out = {}
for q in (spots, probes): ca = q.data.attributes.new('bk', 'FLOAT_COLOR', 'CORNER'); q.data.color_attributes.active_color = ca; q.data.attributes.active_color = ca

def run(tag, todo):
    """todo: (sky, sun, direct, indirect, samples), added up"""
    L = [0.] * len(pages); Vv = [0., 0.]
    for sky, on, d, i, spp in todo:
        world(sky); sun.hide_render = not on
        for k, (o, im) in enumerate(pages): bake(o, spp, d, i, False); a = np.empty(PAGE * PAGE * 4, np.float32); im.pixels.foreach_get(a); L[k] = L[k] + a.reshape(PAGE, PAGE, 4)[..., :3]
        for k, o in enumerate((spots, probes)): bake(o, spp * (1 + 3 * k), d, i, True); a = np.empty(len(o.data.loops) * 4, np.float32); o.data.attributes['bk'].data.foreach_get('color', a); Vv[k] = Vv[k] + a.reshape(-1, 4)[:, :3]
        log(tag, sky, on, spp)
    out['L' + tag] = np.stack(L).astype(np.float16); out['V' + tag] = Vv[0].astype(np.float16); out['P' + tag] = Vv[1].reshape(-1, 3, 7, 3, 3).mean(3).astype(np.float16)
run('A', [(True, False, True, True, SPP), (False, True, False, True, SPP)]); run('S', [(False, True, True, False, max(8, SPP // 4))])
np.savez(B + '/light.npz', page=page.astype(np.int16), luv=luv.astype(np.float32), F=F.astype(np.int32), area=area.astype(np.float32), sund=np.array(SD), **out); log('done')
