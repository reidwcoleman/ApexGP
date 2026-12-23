"""Greenery, leaf by leaf: eight sprays modelled in Blender and photographed flat, with their cut-out and the way every leaf faces.
  blender -b -P blender/venice/plants.py   -> assets-src/venice/surf/plantsA_c.png, plantsB_c.png (with alpha), plantsA_n.png, plantsB_n.png"""
import bpy, os, sys, math
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); sys.path.insert(0, ROOT + '/assets-src/venice/blpy'); import cv2
OUT = ROOT + '/assets-src/venice/surf/'; TMP = ROOT + '/assets-src/venice/build/'; N = 512; rng = np.random.default_rng(5); U = rng.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = 48; cy.use_denoising = False; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = d.type == 'METAL'
cy.device = 'GPU'; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = N; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.; cam.location = (0, 0, 5)
def mat(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0], o.inputs[0])
    if kind == 'col':
        a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .09; ao.samples = 16; mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .86; t.links.new(a.outputs['Color'], mx.inputs[6]); g = t.nodes.new('ShaderNodeGamma'); g.inputs[1].default_value = .8; t.links.new(ao.outputs['Color'], g.inputs[0]); t.links.new(g.outputs[0], mx.inputs[7]); t.links.new(mx.outputs[2], e.inputs[0])
    else:
        g = t.nodes.new('ShaderNodeNewGeometry'); a = t.nodes.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = a.inputs[2].default_value = (.5, .5, .5); t.links.new(g.outputs['Normal'], a.inputs[0]); t.links.new(a.outputs[0], e.inputs[0])
    return m
MC, MN = mat('col'), mat('nor')
class Pile:
    def __init__(s): s.v, s.f, s.c, s.k = [], [], [], 0
    def add(s, v, f, c): s.v.append(v); s.f.append(np.asarray(f) + s.k); s.c.append(np.broadcast_to(c, (len(v), 3))); s.k += len(v)
def polar(rad, th, veins, rings=5):
    """a leaf drawn round its stalk: rad(angle) its edge, veins: angles where a pale line runs out"""
    P = [(0, 0, 0)]; V = [1.]; F = []; n = len(th)
    for j in range(1, rings + 1):
        for a, r in zip(th, rad): q = r * j / rings; P.append((math.sin(a) * q, math.cos(a) * q, 0)); V.append(max(math.exp(-(abs(a - v) * q / .016) ** 2) for v in veins))
    for i in range(n - 1): F.append((0, 1 + i, 2 + i))
    for j in range(rings - 1):
        for i in range(n - 1): a = 1 + j * n + i; F += [(a, a + n, a + n + 1), (a, a + n + 1, a + 1)]
    return np.array(P), np.array(F), np.array(V)
def ivyleaf():
    lob = [(-2.0, .52), (-1.02, .80), (0, 1.06), (1.02, .80), (2.0, .52)]; th = np.unique(np.r_[np.linspace(-2.75, 2.75, 45), [l[0] for l in lob]]); rad = np.array([max(l * max(0, 1 - (abs(a - c) / .72) ** 1.35) ** .55 for c, l in lob) for a in th]); rad = np.maximum(rad, .36 * np.cos(np.clip(th / 1.9, -1.5, 1.5)) + .20); return polar(rad, th, [l[0] for l in lob])
def oval(w=.30, tip=1.25, n=9, side=5):
    t = np.linspace(0, 1, n); wd = w * np.sin(np.pi * t ** (1 / tip)) ** .85; P, V, F = [], [], []; k = 2 * side + 1
    for a, b in zip(t, wd):
        for j in range(k): q = j / side - 1; P.append((q * b, a, 0)); V.append(max(math.exp(-(q * b / .02) ** 2), .5 * math.exp(-((a * 7 - abs(q) * 1.6) % 1 - .5) ** 2 / .012)))
    for i in range(n - 1):
        for j in range(k - 1): a = i * k + j; F += [(a, a + 1, a + k + 1), (a, a + k + 1, a + k)]
    return np.array(P), np.array(F), np.array(V)
def disc(lobes=7, notch=.12): th = np.linspace(-2.95, 2.95, 43); rad = .55 * (1 + notch * np.cos(th * lobes)); return polar(rad, th, list(np.linspace(-2.4, 2.4, lobes)), 4)
IVY, OVAL, LONG, DISC, PETAL = ivyleaf(), oval(), oval(.17, 1.4), disc(), oval(.42, .9, 6, 3)
def rot(yaw, tilt, roll):
    cz, sz = math.cos(yaw), math.sin(yaw); Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]); c, s = math.cos(tilt), math.sin(tilt); X = np.array([[1, 0, 0], [0, c, -s], [0, s, c]]); c, s = math.cos(roll), math.sin(roll); Y = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); return Z @ X @ Y
def leaf(p, L, at, size, yaw, col, tilt=0., roll=0., curl=.25, vein=.45, gloss=None):
    v, f, k = L; w = v.copy(); w[:, 2] = -curl * (w[:, 1] - .3) ** 2 * .9 - abs(w[:, 0]) * curl * .45 + np.sin(w[:, 0] * 9 + w[:, 1] * 7) * .018; w = (rot(yaw, tilt, roll) @ (w * size).T).T + at; c = np.array(col)[None] * (1 + U(-.05, .05, (len(v), 1))) * (1 - .22 * np.clip(np.hypot(v[:, 0], v[:, 1]) - .3, 0, 1))[:, None]; c = c + (np.array([.42, .50, .24]) * .55 - c) * (k * vein)[:, None]; p.add(w, f, np.clip(c, 0, 1))
def stem(p, pts, r0, r1, col, k=6):
    pts = np.array(pts, float); n = len(pts); P = []; F = []
    for i, q in enumerate(pts):
        d = pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]; d /= np.linalg.norm(d) + 1e-9; x = np.cross(d, [0, 0, 1.]); x /= np.linalg.norm(x) + 1e-9; y = np.cross(d, x); r = r0 + (r1 - r0) * i / (n - 1); P += [q + (x * math.cos(a) + y * math.sin(a)) * r for a in np.arange(k) / k * 2 * math.pi]
    for i in range(n - 1):
        for j in range(k): a, b = i * k + j, i * k + (j + 1) % k; F += [(a, b, b + k), (a, b + k, a + k)]
    p.add(np.array(P), F, np.array(col))
green = lambda a, b: np.array(a) + (np.array(b) - np.array(a)) * U(0, 1) ** 1.4
IG = lambda: green((.030, .068, .022), (.125, .215, .045)); BARK = (.10, .072, .048)
def ivy_patch():
    p = Pile()
    for i in range(9): a = U(0, 6.28); q = [np.array([math.cos(a), math.sin(a), 0]) * .43 * t + np.array([math.sin(t * 5 + i), math.cos(t * 4 + i), 0]) * .03 + [0, 0, .01] for t in np.linspace(0, 1, 9)]; stem(p, q, .005, .002, BARK)
    for i in range(430):
        a = U(0, 6.28); e = .40 + .06 * math.sin(a * 3 + 1) + .045 * math.sin(a * 7); r = e * math.sqrt(U(0, 1)); z = .02 + .10 * (1 - (r / .47) ** 2) * U(.2, 1); leaf(p, IVY, (math.cos(a) * r, math.sin(a) * r, z), U(.026, .052), U(-.9, .9) + math.pi, IG(), U(-.5, .35), U(-.45, .45))
    return p
def ivy_strand():
    p = Pile()
    for i in range(11):
        x = -.33 + .066 * i + U(-.02, .02); ln = U(.35, .95); pts = [np.array([x + math.sin(t * 6 + i) * .025 * t, .49 - t * ln, .02 + .02 * math.sin(t * 9 + i)]) for t in np.linspace(0, 1, 14)]; stem(p, pts, .0035, .001, BARK)
        for t in np.arange(0, 1, .020 / ln * .8): q = pts[min(12, int(t * 13))] + (pts[min(13, int(t * 13) + 1)] - pts[min(12, int(t * 13))]) * ((t * 13) % 1); s = -1 if U(0, 1) < .5 else 1; z = U(.55, 1) * (1 - .5 * t); leaf(p, IVY, q + [s * .018 + U(-.01, .01), 0, U(.01, .06)], .044 * z, math.pi + s * U(.2, 1.0), IG(), U(-.4, .4), U(-.4, .4))
    return p
def branch(lf, col, n=12, per=26, size=(.05, .085), spread=.46, fl=None):
    p = Pile()
    for i in range(n):
        a = i / n * 6.283 + U(-.2, .2); ln = spread * U(.72, 1.02); pts = [np.array([math.cos(a + t * .3) * ln * t, math.sin(a + t * .3) * ln * t, .10 * t * (1 - t)]) for t in np.linspace(0, 1, 9)]; stem(p, pts, .006, .0015, BARK)
        for j in range(per): t = U(.12, 1.); q = pts[int(t * 7.99)] + [U(-.035, .035), U(-.035, .035), U(.0, .09)]; leaf(p, lf, q, U(*size), a - math.pi / 2 + U(-1.1, 1.1), col(), U(-.55, .3), U(-.5, .5))
    for i in range(90): r = .3 * math.sqrt(U(0, 1)); a = U(0, 6.28); leaf(p, lf, (math.cos(a) * r, math.sin(a) * r, U(.05, .13)), U(*size), U(0, 6.28), col(), U(-.6, .4), U(-.5, .5))
    if fl: fl(p)
    return p
def creeper():      # Virginia creeper on the turn: five leaflets to a leaf, green into wine red
    p = Pile()
    for i in range(140):
        a = U(0, 6.28); r = (.36 + .06 * math.sin(a * 4)) * math.sqrt(U(0, 1)); c = np.array([math.cos(a) * r, math.sin(a) * r, U(.01, .11)]); y = math.pi + U(-.7, .7); k = U(0, 1); red = green((.20, .018, .022), (.42, .055, .03)) if k < .42 else green((.05, .10, .025), (.17, .20, .05)); s = U(.045, .075)
        for q, w in ((-1.5, .62), (-.75, .88), (0, 1), (.75, .88), (1.5, .62)): leaf(p, OVAL, c, s * w * 1.25, y + q, red * U(.85, 1.15), U(-.4, .2), U(-.3, .3))
    return p
def wisteria():
    p = Pile()
    for i in range(60):
        x = U(-.4, .4); y = U(.10, .44); a = math.pi + U(-1.2, 1.2); d = np.array([-math.sin(a), math.cos(a), 0]); L = U(.12, .2); c = np.array([x, y, U(.0, .1)]); g = green((.06, .125, .025), (.20, .29, .07)); pts = [c + d * L * t for t in np.linspace(0, 1, 4)]; stem(p, pts, .002, .001, (.12, .15, .05), 4)
        for t in np.linspace(.15, 1, 6):
            for s in (-1, 1): leaf(p, LONG, c + d * L * t, .062, a + s * 1.05, g * U(.85, 1.15), U(-.4, .3), U(-.3, .3))
    for i in range(15):
        x = -.40 + .8 * (i + .5) / 15 + U(-.03, .03); y = U(.05, .32); L = U(.26, .44)
        for j in range(120):
            t = U(0, 1) ** .8; r = .040 * (1 - t) ** .6 + .006; a = U(0, 6.28); c = np.array([x + math.cos(a) * r, y - t * L, .08 + math.sin(a) * r]); v = green((.27, .17, .46), (.60, .48, .80)) * (.8 + .3 * t); leaf(p, PETAL, c, U(.014, .022), U(0, 6.28), v, U(-.7, .7), U(-.7, .7), .5, 0)
    return p
def geranium():
    p = Pile()
    for i in range(170): x = U(-.44, .44); y = -.36 + .42 * U(0, 1) * (1 - (x / .5) ** 2 * .5); leaf(p, DISC, (x, y, U(0, .10)), U(.05, .085), U(-.8, .8) + (math.pi if U(0, 1) < .5 else 0), green((.045, .11, .025), (.15, .25, .06)), U(-.6, .5), U(-.5, .5))
    for i in range(26):
        x = U(-.42, .42); y = -.10 + U(0, .36) * (1 - (x / .5) ** 2 * .6); stem(p, [(x * .9, -.25, .03), (x * .97, (y - .25) / 2, .07), (x, y, .11)], .0028, .0022, (.12, .18, .06), 5); c = green((.50, .012, .018), (.78, .05, .05)) if i % 5 else green((.62, .12, .25), (.80, .30, .42))
        for j in range(34): a, r = U(0, 6.28), .042 * math.sqrt(U(0, 1)); leaf(p, PETAL, (x + math.cos(a) * r, y + math.sin(a) * r * .85, .12 + .035 * (1 - (r / .042) ** 2)), U(.017, .025), U(0, 6.28), c * U(.75, 1.15), U(-.5, .5), U(-.5, .5), .4, 0)
    return p
def bougain(p):
    for i in range(64):
        a = U(0, 6.28); r = .42 * math.sqrt(U(0.02, 1)); c = np.array([math.cos(a) * r, math.sin(a) * r, U(.10, .16)])
        for j in range(U(4, 9).astype(int) if hasattr(U(4, 9), 'astype') else int(U(4, 9))):
            q = c + [U(-.03, .03), U(-.03, .03), U(0, .02)]; y = U(0, 6.28); v = green((.42, .012, .16), (.74, .06, .36)); [leaf(p, PETAL, q, .034, y + k * 2.094, v * U(.85, 1.15), .55, 0, .3, .15) for k in range(3)]
def weeds():
    p = Pile()
    for i in range(210):
        x = U(-.42, .42) * U(.4, 1); h = U(.15, .82) * (1 - (x / .5) ** 2 * .6); b = U(-.28, .28); c = green((.07, .12, .03), (.27, .30, .10)); w = U(.004, .009); n = 8; P, F = [], []
        for k in range(n): t = k / (n - 1); q = np.array([x + b * t * t, -.49 + h * t * (1 - .15 * abs(b) * t), U(0, .001) + .08 * (i / 210)]); P += [q - [w * (1 - t) + .0006, 0, 0], q + [w * (1 - t) + .0006, 0, .002]]; F += [(2 * k, 2 * k + 1, 2 * k + 3), (2 * k, 2 * k + 3, 2 * k + 2)] if k < n - 1 else []
        p.add(np.array(P), F, c)
    for i in range(110): x = U(-.36, .36); leaf(p, OVAL, (x, -.47 + U(0, .26) * (1 - (x / .5) ** 2), U(.06, .13)), U(.06, .12), U(-1.4, 1.4), green((.06, .12, .025), (.18, .27, .07)), U(-.5, .4), U(-.4, .4))
    for i in range(26): x = U(-.35, .35); y = U(-.15, .25); stem(p, [(x * .8, -.45, .1), (x, y, .13)], .002, .0014, (.16, .2, .08), 4); [leaf(p, PETAL, (x, y, .135), .022, k * 1.257, (.82, .80, .72) if i % 3 else (.80, .62, .08), .1, 0, .2, 0) for k in range(5)]
    return p
LEAFY = lambda: green((.035, .078, .020), (.150, .225, .055)); SHEETS = dict(plantsA=[ivy_patch, ivy_strand, lambda: branch(OVAL, LEAFY, 13, 30), creeper], plantsB=[wisteria, geranium, lambda: branch(OVAL, LEAFY, 11, 20, (.04, .065), .46, bougain), weeds])
def shoot(p, f):
    me = bpy.data.meshes.new('p'); V, F, C = np.vstack(p.v), np.vstack(p.f), np.vstack(p.c); me.from_pydata(V.tolist(), [], F.tolist()); a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.update(); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); R = []
    for m, s in ((MC, 48), (MN, 24)): me.materials.clear(); me.materials.append(m); cy.samples = s; sc.render.filepath = f'{TMP}{f}_{m.name}.png'; bpy.ops.render.render(write_still=True); R.append(cv2.imread(sc.render.filepath, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535)
    bpy.data.objects.remove(o); print('PLANT', f, len(F), 'faces  cover', R[0][..., 3].mean().round(2)); return R
def bleed(c, a):       # colour runs on under the cut-out, so that far-off copies do not get dark rims
    w = a.copy(); q = c * a[..., None]
    for s in (2, 4, 8, 16, 32, 64): b, bw = cv2.GaussianBlur(q, (0, 0), s), cv2.GaussianBlur(w, (0, 0), s); k = np.clip(1 - w, 0, 1); q = q + b / np.maximum(bw, 1e-4)[..., None] * (np.clip(bw * 20, 0, 1) * k)[..., None]; w = np.clip(w + np.clip(bw * 20, 0, 1) * k, 0, 1)
    return q / np.maximum(w, 1e-4)[..., None]
for name, L in SHEETS.items():
    C, NN = np.zeros((2 * N, 2 * N, 4), np.float32), np.zeros((2 * N, 2 * N, 3), np.float32)
    for i, fn in enumerate(L):
        c, n = shoot(fn(), f'{name}{i}'); a = c[..., 3]; al = np.clip(a, 1e-4, 1)[..., None]; rgb = bleed(np.clip(c[..., :3], 0, 1), a); rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055); m = np.zeros((N, N), np.float32); m[6:-6, 6:-6] = 1; y, x = (i // 2) * N, (i % 2) * N; C[y:y + N, x:x + N] = np.dstack([rgb, a * cv2.GaussianBlur(m, (0, 0), 2)]); nn = bleed(np.clip(n[..., :3], 0, 1), a); NN[y:y + N, x:x + N] = np.dstack([np.full((N, N), .55, np.float32), nn[..., 1], nn[..., 2]])
    cv2.imwrite(f'{OUT}{name}_c.png', (np.clip(C, 0, 1) * 255 + .5).astype(np.uint8)); cv2.imwrite(f'{OUT}{name}_n.png', (np.clip(NN, 0, 1) * 255 + .5).astype(np.uint8))
A, B = (cv2.imread(f'{OUT}{k}_c.png', -1) for k in ('plantsA', 'plantsB')); X = np.hstack([A, B]).astype(np.float32); al = X[..., 3:] / 255; cv2.imwrite(TMP + 'plants_sheet.jpg', X[..., :3] * al + np.array([150, 170, 190]) * (1 - al)); print('done')
