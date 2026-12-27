"""Photographs models flat, for leaf cards and far-away pictures.  blender -b --python shoot.py -- cards [name ...]   (bake.py uses shoot() for whole trees)
Everything handed to shoot() lies in picture axes: x right, y up, z toward the eye."""
import bpy, sys, os, json, math; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import palms

def shoot(groups, box, size, out, ao=.12, samples=24, dark=.42):
    """groups: [{p, n, t(uv, v down), c(rgb, squared = linear), f, img: path, clip: bool}]; box = (x0, y0, x1, y1) seen; writes out.png (sRGB colour + alpha) and out_n.png (normal xy, translucency in b)"""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 64; sc.cycles.max_bounces = 1; sc.cycles.pixel_filter_type = 'BOX'; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Standard'; sc.render.dither_intensity = 0
    w = bpy.data.worlds.new('w'); sc.world = w; cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; x0, y0, x1, y1 = box; cam.ortho_scale = max(x1 - x0, y1 - y0); co = bpy.data.objects.new('c', cam); co.location = ((x0 + x1) / 2, (y0 + y1) / 2, 60); cam.clip_end = 200; sc.collection.objects.link(co); sc.camera = co; mats = []
    for g in groups:
        me = bpy.data.meshes.new('m'); f = g['f']; me.from_pydata(g['p'].tolist(), [], f.tolist()); uv = me.uv_layers.new(name='uv'); q = g['t'][f.ravel()].copy(); q[:, 1] = 1 - q[:, 1]; uv.data.foreach_set('uv', q.ravel().astype(np.float32)); n = g['n'].copy(); n[n[:, 2] < 0] *= -1
        for nm, a in (('col', np.clip(g['c'][:, :3], 0, 4) ** 2), ('nor', np.c_[n[:, :2] * .5 + .5, g.get('thin', np.ones(len(n)))])): at = me.attributes.new(nm, 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.asarray(a, np.float32).ravel())
        ob = bpy.data.objects.new('o', me); sc.collection.objects.link(ob); m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new; im = N('ShaderNodeTexImage'); im.image = bpy.data.images.load(g['img'], check_existing=True); im.extension = g.get('ext', 'EXTEND'); at = N('ShaderNodeAttribute'); at.attribute_name = 'col'; mul = N('ShaderNodeVectorMath'); mul.operation = 'MULTIPLY'; L(im.outputs['Color'], mul.inputs[0]); L(at.outputs['Vector'], mul.inputs[1]); a_ = N('ShaderNodeAmbientOcclusion'); a_.inputs['Distance'].default_value = ao; a_.samples = 6; r = N('ShaderNodeMapRange'); r.inputs[3].default_value = dark; L(a_.outputs['AO'], r.inputs[0]); m2 = N('ShaderNodeVectorMath'); m2.operation = 'SCALE'; L(mul.outputs[0], m2.inputs[0]); L(r.outputs[0], m2.inputs['Scale']); em = N('ShaderNodeEmission'); L(m2.outputs[0], em.inputs['Color']); an = N('ShaderNodeAttribute'); an.attribute_name = 'nor'; tr = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader'); out_ = N('ShaderNodeOutputMaterial'); L(tr.outputs[0], mx.inputs[1]); L(em.outputs[0], mx.inputs[2]); L(mx.outputs[0], out_.inputs['Surface'])
        if g.get('clip'): L(im.outputs['Alpha'], mx.inputs[0])
        else: mx.inputs[0].default_value = 1
        me.materials.append(m); mats.append((nt, an, em, m2))
    sc.render.filepath = out + '.png'; bpy.ops.render.render(write_still=True); sc.view_settings.view_transform = 'Raw'
    for nt, an, em, m2 in mats: nt.links.new(an.outputs['Vector'], em.inputs['Color'])
    sc.cycles.samples = 8; sc.render.filepath = out + '_n.png'; bpy.ops.render.render(write_still=True)

LV = json.load(open(BUILD + '/leaves.json')) if os.path.exists(BUILD + '/leaves.json') else None
class Twig:
    """a flat-ish spray of scanned leaves on thin stems"""
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.g = {'leaves.png': [[], [], [], [], [], 0], 'palmbase.png': [[], [], [], [], [], 0]}
    def put(s, img, P, N, T, C, F, thin=1): g = s.g[img]; g[0].append(P); g[1].append(N); g[2].append(T); g[3].append(np.c_[np.broadcast_to(np.asarray(C, float), (len(P), 3)), np.full(len(P), thin)]); g[4].append(np.asarray(F) + g[5]); g[5] += len(P)
    def leaf(s, at, d, size, kind, tint=(1, 1, 1), wide=1., tilt=.6, roll=None, z=0, vary=.1):
        """one leaf from `at` along d (angle in the picture); tilt = how far it may turn away from us"""
        r = s.r; ids = LV['sets'][kind]; i, asp = ids[int(r.integers(0, len(ids)))] if roll is None else ids[roll]; w = size * asp * wide; R = rot((0, 0, 1), d - math.pi / 2) @ rot((0, 1, 0), r.normal(0, tilt)) @ rot((1, 0, 0), r.normal(-.1, tilt * .8)); P, T, N = [], [], []
        for v in range(4):
            for u in (-1, 0, 1): q = v / 3; P.append((u * w / 2, q * size, -.12 * size * q * q + abs(u) * .1 * size)); T.append(((i % 8 * 256 + 6 + (u + 1) / 2 * 244) / 2048, (i // 8 * 256 + 6 + (1 - q) * 244) / (256 * LV['rows']))); N.append(unit(V(-u * .35, .24 * q, 1)))
        F = [f for v in range(3) for u in range(2) for f in ((v * 3 + u, v * 3 + u + 1, v * 3 + u + 3), (v * 3 + u + 1, v * 3 + u + 4, v * 3 + u + 3))]; s.put('leaves.png', np.array(P) @ R.T + np.r_[at[:2], (at[2] if len(at) > 2 else 0) + z], np.array(N) @ R.T, np.array(T), np.asarray(tint, float) * np.clip(r.normal(1, vary), .5, 1.4), F)
    def stem(s, path, r0, r1, look='brown', tint=(1, 1, 1)):
        m = Mesh(0); n = len(path); m.tube(np.array([np.r_[p[:2], p[2] if len(p) > 2 else 0] for p in path]), np.linspace(r0, r1, n), 5, False); d = m.done(); sx, sy = palms.STEM[look]; s.put('palmbase.png', d['p'], d['n'], np.stack([(sx + 10 + np.mod(d['t'][:, 1] * 900, 480)) / 2048, (sy + 6 + np.mod(d['t'][:, 0] * 200, 44)) / 2048], 1), tint, d['f'], 0)
    def shoot_(s, at, ang, L, n, size, kind, stem=.004, curl=0, look='brown', leafang=52, **kw):
        """a shoot with n leaves, left and right in turn"""
        P = [np.array(at, float)]; a = ang
        for i in range(10): a += curl / 10 + s.r.normal(0, .05); P.append(P[-1] + V(math.cos(a), math.sin(a), s.r.normal(0, .15)) * L / 10)
        P = np.array(P); s.stem(P, stem, stem * .4, look)
        for i in range(n): t = (i + .8) / n * 10; j = min(9, int(t)); p = P[j] + (P[j + 1] - P[j]) * (t - j); d = P[j + 1] - P[j]; aa = math.atan2(d[1], d[0]); sd = 1 if i % 2 else -1; sz = size * (1 - .35 * (i / n) ** 3) * s.r.normal(1, .13); s.leaf(p, aa + sd * math.radians(leafang + s.r.normal(0, 14)) * (1 - .7 * (i == n - 1)), sz, kind, z=s.r.normal(.01, .02), **kw)
        return P
    def done(s):
        o = []
        for k, g in s.g.items():
            if g[5]: c = np.concatenate(g[3]); o.append(dict(p=np.concatenate(g[0]), n=np.concatenate(g[1]), t=np.concatenate(g[2]), c=c[:, :3], thin=c[:, 3], f=np.concatenate(g[4]), img=f'{BUILD}/{k}', clip=k == 'leaves.png'))
        return o
def spray(seed, kind, size, shoots, per, L=.42, tint=(1, 1, 1), look='brown', curl=.5, **kw):
    """a card one metre high: a main stem from the bottom middle with side shoots"""
    t = Twig(seed); r = t.r; main = [V(0, .01, 0)]; a = math.pi / 2
    for i in range(12): a += r.normal(0, .07); main.append(main[-1] + V(math.cos(a), math.sin(a), 0) * .072)
    main = np.array(main); t.stem(main, .009, .003, look)
    for i in range(shoots): q = (i + .6) / shoots * 11; j = int(q); p = main[j] + (main[j + 1] - main[j]) * (q - j); sd = 1 if i % 2 else -1; h = i / shoots; t.shoot_(np.r_[p[:2], r.normal(0, .03)], math.pi / 2 - sd * math.radians(74 - 42 * h + r.normal(0, 8)), L * (1.05 - .5 * h ** 2) * r.normal(1, .1), per, size, kind, curl=sd * curl * r.uniform(.3, 1), look=look, tint=tint, **kw)
    t.shoot_(main[-1], math.pi / 2, L * .28, max(3, per // 2), size, kind, look=look, tint=tint, **kw); return t
def flower(t, at, r0, col, n=5, core=(1.3, 1.1, .3)):
    for i in range(n): a = i / n * 2 * math.pi + t.r.random(); t.leaf(np.r_[at[:2], .06], a, r0, 'pale', tint=col, wide=1.05, tilt=.25)
    t.stem([np.r_[at[:2], .1], np.r_[at[:2] + V(.3, .4)[:2] * r0, .14]], .006, .004, 'pale', core)
def blades(seed, n, hmin, hmax, w, tint, spread=.42, look='young', heads=0, arch=1.):
    """a tuft of grass, one metre wide and high"""
    m = Mesh(0); r = np.random.default_rng(seed); sx, sy = palms.STRIP[look]
    for i in range(n):
        x = r.normal(0, spread * .45); a = math.pi / 2 - x * 1.1 + r.normal(0, .16); h = r.uniform(hmin, hmax); p = V(np.clip(x, -.44, .44), 0, r.normal(0, .1)); P, k = [p], (r.normal(0, .5) + (.5 if x < 0 else -.5)) * arch
        for j in range(5): a += k / 5 * (j / 3); p = p + V(math.cos(a), math.sin(a), 0) * h / 5; P.append(p)
        P = np.array(P); T = unit(np.gradient(P, axis=0)); W = np.stack([-T[:, 1], T[:, 0], 0 * T[:, 0]], 1) * (w * r.uniform(.6, 1.2) * np.array([.8, 1, 1, .85, .55, .05]))[:, None]; row = r.integers(0, 3); u = (sx + 20 + np.linspace(0, 480, 6)) / 2048; c = np.asarray(tint) * r.uniform(.7, 1.15) * np.linspace(.55, 1.05, 6)[:, None]
        m.raw(np.stack([P - W, P + W], 1).reshape(-1, 3), np.stack([unit(V(0, .1, 1) - W * 40), unit(V(0, .1, 1) + W * 40)], 1).reshape(-1, 3), np.stack([np.repeat(u, 2), np.tile([(sy + 3 + row * 20) / 2048, (sy + 17 + row * 20) / 2048], 6)], 1), [f for j in range(5) for f in ((2 * j, 2 * j + 1, 2 * j + 2), (2 * j + 1, 2 * j + 3, 2 * j + 2))], col=np.repeat(c, 2, 0))
        if i < heads:
            hx = 1 if P[-1][0] > P[0][0] else -1
            for q in range(44): b = P[-1] + V(hx * (.012 * (1 - (q / 44)) + .05 * math.sin((1 - q / 44) * 1.6)) + r.normal(0, .009), .02 - q * .0052 - .05 * (1 - q / 44), .02 + r.random() * .01); an = r.normal(0, .7); dx, dy = math.sin(an), math.cos(an); m.raw([b + V(-dy * .0045, dx * .0045, 0), b + V(dy * .0045, -dx * .0045, 0), b + V(dx, -dy, 0) * .019, b - V(dx, -dy, 0) * .004], [(0, .2, 1)] * 4, [((1536 + 200) / 2048, 90 / 2048)] * 4, [(0, 1, 2), (0, 1, 3)], col=V(1.0, .90, .72) * r.uniform(.75, 1.1), w=(0, 0, 0, 0), lay=0)
    d = m.done(); return [dict(p=d['p'], n=d['n'], t=d['t'], c=d['c'], f=d['f'], img=BUILD + '/palmbase.png')]
def flat_palm(kind, look='green', seed=2):
    """a frond pressed flat, seen from above: rib along x"""
    m = Mesh(0); r = np.random.default_rng(seed)
    if kind == 'fan': palms.fan(m, r, (0, 0, 0), 0, 0, 0, look=look, droop=0 if look == 'green' else .15)
    else: palms.frond(m, kind, r, (0, 0, 0), 0, 0, 0, droop=0 if look == 'green' else .25, open_=.3, look=look)
    d = m.done(); return [dict(p=np.stack([d['p'][:, 0], -d['p'][:, 2], d['p'][:, 1]], 1), n=np.stack([d['n'][:, 0], -d['n'][:, 2], d['n'][:, 1]], 1), t=d['t'], c=d['c'], f=d['f'], img=BUILD + '/palmbase.png', thin=(d['t'][:, 1] < 62 / 2048) * 1.)]
def bigleaf(kind):
    """bird of paradise and agave blades, lying along x, 4:1"""
    m = Mesh(0); r = np.random.default_rng(3); n = 41; t = np.linspace(0, 1, n); w = {'bop': .5 * np.sin(np.pi * np.clip(t * .97 + .02, 0, 1)) ** .62 * (1 - .15 * t), 'agave': .36 * (1 - t ** 2.2) * (.75 + .5 * np.sin(np.pi * np.clip(t * 1.2, 0, 1)) * .6)}[kind]; sx, sy = palms.STRIP['green']; G, U, C = [], [], []
    for v in np.linspace(-1, 1, 25): tear = (r.random(n) < .1) * .12 if kind == 'bop' and abs(v) > .9 else 0; G.append(np.stack([t * 4, v * (w - tear), .25 * abs(v) ** 1.3 * w + .012 * np.sin(t * 160 + abs(v) * 14) * (kind == 'bop')], 1)); U.append(np.stack([(sx + 20 + t * 440) / 2048, np.full(n, (sy + 11 + 7 * np.sin(v * 9)) / 2048)], 1)); base = V(.95, 1.05, .85) if kind == 'bop' else V(1.02, 1.12, 1.35); edge = abs(v) > .93; mid = abs(v) < .05; C.append(np.broadcast_to(base * (1.35 if mid and kind == 'bop' else 1.25 if edge and kind == 'agave' else 1) * (.92 + .1 * np.sin(t * 160 + abs(v) * 14)[:, None]), (n, 3)))
    m.grid(np.stack(G, 1), np.stack(U, 1), col=np.stack(C, 1), flip=False); d = m.done(); return [dict(p=d['p'], n=d['n'], t=d['t'], c=d['c'], f=d['f'], img=BUILD + '/palmbase.png')]
def bougain():
    t = spray(5, '004', .085, 14, 11, L=.48, tint=(.98, 1, .9))
    for i in range(260):
        a, q = t.r.random() * 6.28, t.r.random() ** .5; c = V(math.cos(a) * .42 * q, .5 + math.sin(a) * .44 * q)
        for j in range(3): t.leaf(np.r_[c, .05 + t.r.random() * .1], j * 2.09 + a, .048, 'pale', tint=V(1.16, .40, .88) * t.r.uniform(.8, 1.12), tilt=.55)
    return t
def hibiscus():
    t = spray(6, '004', .13, 14, 8, L=.46, tint=(1.05, 1.02, 1))
    for p in ((-.22, .62), (.2, .78), (.1, .36), (-.12, .25)): flower(t, V(*p), .1, V(1.16, .24, .30))
    return t
def ixora():
    t = spray(7, '022g', .11, 14, 10, L=.46, tint=(.84, .82, .76))
    for i in range(7):
        c = V(t.r.uniform(-.3, .3), t.r.uniform(.4, .92))
        for j in range(46): a, q = t.r.random() * 6.28, t.r.random() ** .5 * .075; t.leaf(np.r_[c + V(math.cos(a), math.sin(a)) * q, .1 + .04 * (1 - q * 13)], a, .024, 'pale', tint=V(1.2, .42, .28) * t.r.uniform(.8, 1.15), tilt=.4)
    return t
def clump(seed, kind, leaf, npts=260, step=.036, per=2, look='brown', tint=(1, 1, 1), wide=1., tilt=.7, vary=.13, r0=.0065, shape=.5, gap=.0, whorl=3, spread=52, stalk=.0):
    """a card one metre high that is one ragged mass of twigs and leaves: the twigs grow toward free light as in trees.py, so no two sprigs lie the same way"""
    t = Twig(seed); r = t.r; ph = r.random(4) * 6; P = []
    while len(P) < npts:
        a, q = r.random() * 6.283, r.random() ** .5; e = 1 + .13 * math.sin(a * 3 + ph[0]) + .10 * math.sin(a * 5 + ph[1]) + .07 * math.sin(a * 9 + ph[2]); p = V(math.sin(a) * q * .43 * e, .52 + math.cos(a) * q * .44 * e, r.normal(0, .05) * (1 - q * .6))
        if p[1] > .03 and abs(p[0]) < .49 and p[1] < .985 and math.sin(p[0] * 13 + ph[3]) * math.cos(p[1] * 11 + ph[1]) > -1.05 + gap: P.append(p)
    live = np.array(P); N = [V(0, .0, 0) + V(0, .04, 0) * i for i in range(4)]; par = [-1, 0, 1, 2]
    for _ in range(80):
        if not len(live): break
        A = np.array(N); d = np.linalg.norm(live[:, None] - A[None], axis=2); j = d.argmin(1); use = d[np.arange(len(live)), j] < .5
        for k in np.unique(j[use]): v = unit(live[use & (j == k)] - A[k]).sum(0); N.append(A[k] + unit(unit(v) + r.normal(0, .16, 3) * V(1, 1, .4)) * step); par.append(int(k))
        B = np.array(N[len(A):]); live = live[(np.linalg.norm(live[:, None] - B[None], axis=2) > step * 1.5).all(1)] if len(B) else live[:0]
    N = np.array(N); par = np.array(par); kids = [[] for _ in N]; w = np.ones(len(N))
    for i in range(len(N) - 1, 0, -1): w[par[i]] += w[i]; kids[par[i]].append(i)
    rad = r0 * (w / w.max()) ** .45; st = [(0, -1)]
    while st:
        i, f = st.pop(); L = ([f] if f >= 0 else []) + [i]
        while kids[L[-1]]: k = sorted(kids[L[-1]], key=lambda q: -w[q]); st += [(q, L[-1]) for q in k[1:]]; L.append(k[0])
        if len(L) > 1: t.stem(N[L], rad[L[1]], rad[L[-1]] * .6, look)
    for i in range(3, len(N)):
        if w[i] > 9: continue
        d = N[i] - N[par[i]]; aa = math.atan2(d[1], d[0]); tip = not kids[i]; m = whorl + per if tip else per
        for q in range(m): sd = 1 if (q + i) % 2 else -1; o = math.radians(r.uniform(-70, 70) if tip else sd * (spread + r.normal(0, 18))); t.leaf(N[i] + d * r.uniform(-.5, .5), aa + o, leaf * r.normal(1, .16), kind, z=r.normal(.012, .03), tint=tint, wide=wide, tilt=tilt, vary=vary)
    return t
def poinciana(seed=31, flowers=330):
    """royal poinciana: feathers of tiny leaflets, and in summer whole tufts of orange-red flowers over them"""
    t = Twig(seed); r = t.r; heads = []   # (tufts with clear air between them: filled to its corners, the card itself could be seen)
    for _ in range(400):
        a, q = r.random() * 6.28, r.random() ** .5; p = V(math.cos(a) * q * .36, .52 + math.sin(a) * q * .36, .06)
        if len(heads) < 13 and all(np.hypot(*(p - h)[:2]) > .165 for h in heads): heads.append(p)
    for i in range(20 if flowers else 30):
        h = heads[i % len(heads)]; a = math.atan2(h[1] - .3, h[0]) + r.normal(0, .9); x, y = h[0] - math.cos(a) * .06, h[1] - math.sin(a) * .06; L = r.uniform(.13, .22); P = np.array([V(x, y, -.05) + V(math.cos(a), math.sin(a), 0) * L * q for q in np.linspace(0, 1, 8)]); t.stem(P, .0022, .0012, 'green')
        for q in range(1, 9):
            for sd in (-1, 1):
                b = P[0] + (P[-1] - P[0]) * q / 9; aa = a + sd * math.radians(58); l = L * .42 * math.sin(math.pi * (q + 1.2) / 11) + .02
                for u in range(5): c = b + V(math.cos(aa), math.sin(aa), 0) * l * (u + .5) / 5; [t.leaf(c, aa + s2 * 1.0, .040, '022g', tint=(.50, .60, .42), wide=.62, tilt=.35, z=.0) for s2 in (-1, 1)]
    main = [V(0, .01, 0)]
    for i in range(10): main.append(main[-1] + V(r.normal(0, .02), .07, 0))
    t.stem(np.array(main), .010, .004, 'brown')
    for k in range(11 if flowers else 0):
        c = heads[k % len(heads)]; t.stem(np.array([main[min(9, int(c[1] * 7))], c]), .0035, .002, 'brown')
        for j in range(flowers // 11):
            a, q = r.random() * 6.28, r.random() ** .5 * .098; o = c + V(math.cos(a) * q * 1.2, math.sin(a) * q * .9, r.uniform(0, .06)) + V(r.normal(0, .016), r.normal(0, .016), 0); col = V(1.45, .23, .11) * r.uniform(.78, 1.15); [t.leaf(o, b * 1.257 + a, .034, 'pale', tint=col, wide=.8, tilt=.6) for b in range(5)]
    return t
def mossy():
    """Spanish moss: a grey curtain of threads, hung from the top edge"""
    t = Twig(41); r = t.r
    for i in range(190):
        x = r.normal(0, .16); L = r.uniform(.25, .97) * (1 - abs(x) * 1.3); p = V(np.clip(x, -.45, .45), .995, r.normal(0, .03)); P = [p]
        for q in range(9): p = p + V(r.normal(0, .014) - x * .02, -L / 9, r.normal(0, .01)); P.append(p)
        t.stem(np.array(P), .0055, .003, 'pale', V(.98, 1.03, 1.18) * r.uniform(.75, 1.08))
        for q in range(1, 9):
            if r.random() < .6: b = P[q]; a = -math.pi / 2 + r.choice([-1, 1]) * r.uniform(.3, 1.); t.stem(np.array([b, b + V(math.cos(a), math.sin(a), 0) * r.uniform(.03, .08)]), .0035, .002, 'pale', V(.94, 1.0, 1.15) * r.uniform(.75, 1.08))
    return t
def fernleaf():
    """a sword fern frond, lying along x, 4:1"""
    t = Twig(51); r = t.r; t.stem(np.array([V(q * 3.95, 0, 0) for q in np.linspace(0, 1, 12)]), .022, .008, 'green')
    for i in range(62):
        q = (i + .5) / 62; l = .47 * min(1, q * 7 + .3) * (1 - q ** 2.6) + .03
        for sd in (-1, 1): t.leaf(V(q * 3.95, 0, 0), sd * math.radians(82 - 14 * q + r.normal(0, 3)), l * r.normal(1, .05), '022g', tint=V(.98, 1.16, .74) * r.uniform(.85, 1.1), wide=.50, tilt=.12)
    return t
def croton():
    """croton: long stiff leaves, green when young, then yellow, orange and wine red, all on one twig"""
    t = Twig(61); r = t.r; C = [V(.92, .16, .14), V(1.15, .55, .14), V(1.2, .95, .22), V(.42, .62, .16), V(.62, .10, .14), V(.36, .55, .18)]
    for i in range(7): x = (i - 3) * .09; t.stem(np.array([V(x * .3, .0, 0), V(x, .45, 0), V(x * 1.5, .8, 0)]), .008, .004, 'brown')
    for i in range(110):
        x = r.uniform(-.34, .34); y = r.uniform(.12, .80); a = math.pi / 2 - x * 2.4 + r.normal(0, .55); t.leaf(V(x, y, r.uniform(-.05, .08)), a, r.uniform(.15, .23), 'pale', tint=C[int(r.integers(0, 6))] * r.uniform(.75, 1.1), wide=.36, tilt=.45)
    return t
SQ = (-.5, 0, .5, 1)
CARDS = {**{k: (0, palms.CARD[k], lambda k=k: flat_palm(k.replace('dead', ''), 'dead' if 'dead' in k else 'green'), None) for k in palms.CARD},
    'oak_n': (2, (0, 0, 1024, 1024), lambda: clump(1, '022g', .048, 1150, .0205, per=3, whorl=2, tint=(.92, .88, .86), wide=.60, tilt=.75, gap=.1, r0=.0055, vary=.17).done(), SQ), 'ficus_n': (2, (1024, 0, 2048, 1024), lambda: clump(3, '022g', .066, 440, .031, per=4, whorl=4, tint=(.72, .70, .74), wide=1.0, tilt=.6, gap=.05).done(), SQ),
    'gumbo_n': (2, (0, 1024, 1024, 2048), lambda: clump(4, '024', .064, 420, .031, per=4, whorl=3, tint=(.84, .80, .80), wide=.72, tilt=.6, look='orange', gap=.12).done(), SQ), 'grape_n': (2, (1024, 1024, 2048, 2048), lambda: clump(9, 'grape', .15, 60, .062, per=1, whorl=2, tilt=.62, vary=.1, look='brown', r0=.009, gap=.45, spread=62).done(), SQ),
    'oak_f': (1, (0, 0, 512, 512), lambda: clump(21, '022g', .034, 1650, .0158, per=3, whorl=2, tint=(.92, .88, .86), wide=.68, tilt=.75, gap=.1, r0=.0045, vary=.17).done(), SQ), 'oak_g': (1, (512, 0, 1024, 512), lambda: clump(22, '022g', .034, 1600, .0158, per=3, whorl=2, tint=(.95, .89, .84), wide=.68, tilt=.75, gap=.18, r0=.0045, vary=.17).done(), SQ),
    'ficus_f': (1, (1024, 0, 1536, 512), lambda: clump(23, '022g', .042, 800, .023, per=4, whorl=4, tint=(.72, .70, .74), gap=.08, r0=.005).done(), SQ), 'gumbo_f': (1, (1536, 0, 2048, 512), lambda: clump(24, '024', .042, 760, .023, per=4, whorl=3, tint=(.84, .80, .80), wide=.75, look='orange', gap=.12, r0=.005).done(), SQ),
    'grape_f': (1, (0, 512, 512, 1024), lambda: clump(29, 'grape', .115, 95, .05, per=1, whorl=2, tilt=.65, gap=.5, r0=.006).done(), SQ), 'bougain': (1, (512, 512, 1024, 1024), lambda: bougain().done(), SQ), 'hibiscus': (1, (1024, 512, 1536, 1024), lambda: hibiscus().done(), SQ), 'hedge': (1, (1536, 512, 2048, 1024), lambda: clump(8, '022g', .075, 260, .036, per=5, whorl=4, tint=(.80, .84, .70), wide=1.1, tilt=.6, gap=-.2).done(), SQ),
    'poinciana': (0, (1024, 1248, 1536, 1760), lambda: poinciana().done(), SQ), 'feather': (0, (1536, 1248, 2048, 1760), lambda: poinciana(32, 0).done(), SQ), 'moss': (0, (0, 1764, 280, 2044), lambda: mossy().done(), SQ), 'fern': (0, (1024, 1776, 2048, 2032), lambda: fernleaf().done(), (0, -.5, 4, .5)),
    'croton': (0, (290, 1776, 546, 2032), lambda: croton().done(), SQ),
    'grass': (1, (0, 1024, 512, 1536), lambda: blades(1, 210, .35, .95, .009, (.92, 1, .85)), SQ), 'ixora': (1, (512, 1024, 1024, 1536), lambda: ixora().done(), SQ), 'seaoats': (1, (1024, 1024, 1536, 1536), lambda: blades(3, 85, .4, .93, .0055, (1.85, 1.62, 1.75), heads=26), SQ), 'liriope': (1, (1536, 1024, 2048, 1536), lambda: blades(4, 118, .42, .93, .0082, (.78, .86, .68), .62, arch=1.9), SQ),
    'bop': (1, (0, 1536, 1024, 1792), lambda: bigleaf('bop'), (0, -.5, 4, .5)), 'agave': (1, (0, 1792, 1024, 2048), lambda: bigleaf('agave'), (0, -.5, 4, .5))}
if __name__ == '__main__' and 'cards' in sys.argv:
    want = sys.argv[sys.argv.index('cards') + 1:]
    for n, (layer, b, f, box) in CARDS.items():
        if want and n not in want: continue
        if box is None:  # fronds fill their strip exactly the way palms.py lays the cards
            if 'fan' in n: PL, BL = 1.35, 1.05; c = PL / (PL + BL * .55) * (PL + BL * .55) + .28 * BL; h = BL * 256 / 252; box = (c - h * .92, -h, c + h * .92, h)
            else: sp = palms.SPEC[n.replace('dead', '')]; L = sp['L']; pad = 6 / 2036 * L; hz = sp['ll'] * ((b[3] - b[1]) / (b[3] - b[1] - 8)); box = (.02 * L - pad, -hz, L * 1.0 + pad, hz)
        W, H = (b[2] - b[0]) * 1, (b[3] - b[1]) * 1; sx = (box[3] - box[1]) / (box[2] - box[0]) * W / H; g = f()
        for q in g: q['p'] = q['p'].copy(); q['p'][:, 1] /= sx  # square dots for the camera, whatever the shape of the place on the picture
        shoot(g, (box[0], box[1] / sx, box[2], box[3] / sx), (W, H), f'{BUILD}/card_{n}'); print('card', n, flush=True)
    json.dump([dict(name=k, layer=v[0], box=v[1]) for k, v in CARDS.items()], open(BUILD + '/cards.json', 'w'))
