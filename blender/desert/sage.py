# Sagebrush and the dry brush that grows with it, made leaf by leaf and photographed on to the plant cards in place of four plants that do not grow in canyon country.
#   blender -b -P blender/desert/sage.py    (after props.py; then bake with --tex)
import bpy, os, math, sys
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); sys.path.insert(0, ROOT + '/assets-src/venice/blpy'); import cv2
A = ROOT + '/assets-src/desert/'; N = 512; src = open(ROOT + '/blender/desert/props.py').read(); sc = None
i = src.index('def fresh():'); exec(src[i:src.index('def load(')]); i = src.index('def setup():'); exec(src[i:src.index('def card(')]); i = src.index('def bleed('); exec(src[i:src.index('SH = dict(')])
def bush(seed, wide, high, stems, leaves, ll, lw, top, low, dry, twig, spike=0., bare=.0):
    """stems fanned out of one root, each a plume of small leaves pressed upwards; pale outside, dark within"""
    r = np.random.default_rng(seed); V, F, C = [], [], []
    def quad(a, b, w, side, c0, c1): k = len(V); V.extend([a - side * w, a + side * w, b + side * w * .5, b - side * w * .5]); F.append((k, k + 1, k + 2, k + 3)); C.extend([c0, c0, c1, c1])
    for s in range(stems):
        az = r.uniform(0, 2 * np.pi); sp = r.uniform(0, 1) ** .55; tip = np.array([math.cos(az) * sp * wide / 2, math.sin(az) * sp * wide / 2, high * (math.sqrt(max(0, 1 - (sp * .93) ** 2)) * r.uniform(.72, 1.06) + .10)]); root = tip * np.array([.10, .10, 0]) + [0, 0, .0]; mid = np.array([tip[0] * .62, tip[1] * .62, tip[2] * .40]); P = [((1 - t) ** 2) * root + 2 * t * (1 - t) * mid + t * t * tip for t in np.linspace(0, 1, 9)]
        for a, b in zip(P, P[1:]): d = (b - a) / np.linalg.norm(b - a); sd = np.cross(d, [math.sin(az + 1), math.cos(az), .3]); sd /= np.linalg.norm(sd); quad(a, b, .0042 * wide / .8, sd, twig, twig); quad(a, b, .0042 * wide / .8, np.cross(d, sd), twig, twig)
        if r.random() < bare: continue
        tone = r.uniform(.78, 1.16); yellow = r.random() < dry
        for q in range(leaves):
            t = r.uniform(.34, 1.) ** .8; j = min(7, int(t * 8)); p = P[j] + (P[j + 1] - P[j]) * (t * 8 - j); d = P[j + 1] - P[j]; d /= np.linalg.norm(d); o = r.normal(0, 1, 3); o -= d * o.dot(d); o /= np.linalg.norm(o); up = d * r.uniform(.5, 1.2) + o * r.uniform(.35, .9) + np.array([0, 0, .5]); up /= np.linalg.norm(up); L = ll * r.uniform(.6, 1.25) * (1 + spike * max(0, t - .8) * 4); sd = np.cross(up, r.normal(0, 1, 3)); sd /= np.linalg.norm(sd); out = np.clip(np.linalg.norm(p / [wide / 2, wide / 2, high]) * 1.05, 0, 1) ** 2.2
            c = (np.array(low) * (1 - out) + np.array(top) * out) * tone * r.uniform(.85, 1.12); c = c * (.6, 1, .4) * 0 + (np.array([.46, .37, .19]) * tone * (.45 + .55 * out) if yellow else c); quad(p, p + up * L, lw * r.uniform(.7, 1.2), sd, c * .82, c)
    return np.array(V), F, np.clip(np.array(C), 0, 1)
def photo(V, F, C, S, sink=.012):
    fresh(); setup(); me = bpy.data.meshes.new('b'); me.from_pydata(V.tolist(), [], F); ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel()); o = bpy.data.objects.new('b', me); sc.collection.objects.link(o); m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; me.materials.append(m); out_ = nt.nodes['Material Output']; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; out = []
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = S; cam.clip_end = 100; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.location = (0, -30, S / 2 - S * sink); co.rotation_euler = (math.pi / 2, 0, 0); sun = bpy.data.lights.new('s', 'SUN'); sun.energy = .9; so = bpy.data.objects.new('s', sun); sc.collection.objects.link(so); so.rotation_euler = (.5, 0, .3)
    for pas in 'cn':
        if pas == 'c': e = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(at.outputs[0], e.inputs[0])
        else:
            e = nt.nodes.new('ShaderNodeEmission'); g = nt.nodes.new('ShaderNodeNewGeometry'); vt = nt.nodes.new('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'; ma = nt.nodes.new('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = (.5, .5, -.5); ma.inputs[2].default_value = (.5, .5, .5); nt.links.new(g.outputs['Normal'], vt.inputs[0]); nt.links.new(vt.outputs[0], ma.inputs[0]); nt.links.new(ma.outputs[0], e.inputs[0])
        nt.links.new(e.outputs[0], out_.inputs[0]); cy.samples = 96 if pas == 'c' else 32; f = A + f'build/card_{pas}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); out.append(cv2.imread(f, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535)
    print('CARD cover', out[0][..., 3].mean().round(2)); return out
G, GL, TW = (.47, .50, .37), (.12, .13, .075), np.array([.20, .15, .11])
JOBS = [('plantsA', 1, bush(3, .92, .56, 300, 120, .030, .0036, G, GL, .05, TW), 1.0), ('plantsA', 3, bush(5, 1.05, .86, 330, 120, .036, .0040, (.42, .47, .34), GL, .10, TW, .6), 1.12), ('plantsB', 1, bush(8, .92, .60, 300, 80, .034, .0030, (.52, .45, .25), (.16, .12, .06), .75, TW, .8), 1.0), ('plantsB', 2, bush(11, 1.0, .62, 420, 9, .02, .0024, (.40, .34, .26), (.2, .16, .12), .3, np.array([.36, .30, .25]), 0., .55), 1.05)]
for name, i, (V, F, C), S in JOBS:
    c, nr = photo(V, F, C, S); a = c[..., 3]; al = np.clip(a, 1e-4, 1)[..., None]; rgb = bleed(np.clip(c[..., :3] / al, 0, 1), a); rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055); y, x = (i // 2) * N, (i % 2) * N; m = np.zeros((N, N), np.float32); m[3:, 3:-3] = 1; nn = bleed(np.clip(nr[..., :3] / al, 0, 1), a)
    im = cv2.imread(f'{A}surf/{name}_c.png', -1); im[y:y + N, x:x + N] = (np.clip(np.dstack([rgb, a * m]), 0, 1) * 255 + .5).astype(np.uint8); cv2.imwrite(f'{A}surf/{name}_c.png', im)
    im = cv2.imread(f'{A}surf/{name}_n.png', -1); im[y:y + N, x:x + N] = (np.clip(np.dstack([im[y:y + N, x:x + N, 0] / 255., nn[..., 1], nn[..., 2]]), 0, 1) * 255 + .5).astype(np.uint8); cv2.imwrite(f'{A}surf/{name}_n.png', im)
X = np.hstack([cv2.imread(f'{A}surf/{k}_c.png', -1) for k in ('plantsA', 'plantsB')]).astype(np.float32); al = X[..., 3:] / 255; cv2.imwrite(A + 'build/plants_sheet.jpg', X[..., :3] * al + np.array([150, 170, 200]) * (1 - al)); print('done')
