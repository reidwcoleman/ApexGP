"""The leaf pictures.  venv python leafpics.py strips   -> build/palmbase.png (blades and stalks drawn dot by dot) and build/leaves.png (scanned leaves, one per 256 cell)
then blender shoot.py cards -> build/card_*.png, then   leafpics.py pack -> public/biscayne/props/leaf{0,1}.webp + leafn{0,1}.webp"""
import sys, os, json, numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); SRC = ROOT + '/assets-src/biscayne/props'; B = SRC + '/build'; OUT = os.environ.get('OUT', ROOT + '/public/biscayne/props'); os.makedirs(B, exist_ok=True)
rng = np.random.default_rng(4)
def noise(h, w, sy, sx): n = nd.gaussian_filter(rng.normal(size=(h, w)), (sy, sx), mode='wrap'); return n / n.std()
def strips():
    im = np.zeros((2048, 2048, 3)); nm = np.zeros((2048, 2048, 2))
    cols = [((112, 128, 60), (134, 144, 78), (148, 138, 70)), ((70, 90, 42), (98, 114, 58), (146, 126, 64)), ((160, 142, 66), (178, 160, 86), (140, 100, 54)), ((152, 122, 86), (170, 142, 104), (112, 86, 60))]  # blade, middle vein, tip
    for k, (a, v, t) in enumerate(cols):
        for r in range(3):
            y0 = 2 + r * 20; H = 18; X, Y = np.meshgrid(np.arange(512) / 511, np.linspace(-1, 1, H)); f = noise(H, 512, .6, 60) * .06 + noise(H, 512, 2, 14) * .05 + noise(H, 512, 5, 90) * .06; vein = np.exp(-(Y / .13) ** 2); tip = np.clip((X - rng.uniform(.8, .93)) / .1, 0, 1) ** 1.5 * (.85 if k < 2 else .5); edge = np.clip(np.abs(Y) - .7, 0, 1) * (.35 if k else .2)
            c = np.array(a)[None, None] * (1 + f)[..., None]; c = c + (np.array(v) - c) * (vein * .75)[..., None]; c = c + (np.array(t) - c) * np.clip(tip + edge * (noise(H, 512, 2, 20) > .8), 0, 1)[..., None]
            if k < 2: sp = noise(H, 512, 1.5, 2.5) > 2.6; c[sp] = c[sp] * .6 + np.array((130, 100, 50)) * .4
            c = c * (.86 + .14 * (1 - np.abs(Y)))[..., None]; o = slice(y0 - 1, y0 + H + 1); im[o, k * 512:(k + 1) * 512] = np.pad(c, ((1, 1), (0, 0), (0, 0)), 'edge'); 
    for k, a in enumerate([(118, 132, 62), (122, 92, 62), (190, 146, 62), (176, 172, 116)]):
        f = noise(56, 512, 1.2, 40) * .07 + noise(56, 512, 8, 60) * .07 + noise(56, 512, .8, .8) * .02; im[66:122, k * 512:(k + 1) * 512] = np.array(a) * (1 + f)[..., None]; im[62:66] = im[66]; im[122:126] = im[121]
    Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(B + '/palmbase.png')
    # scanned leaves, cut out, stood on their stalk (stalk at the bottom), 8 across
    cells = []; name = {}
    for s in ('022', '024', '004', '023', '002'):
        d = SRC + '/acg/' + s; g = lambda k: [f for f in os.listdir(d) if k in f][0]; c = np.asarray(Image.open(f"{d}/{g('_Color')}").convert('RGB')); a = np.asarray(Image.open(f"{d}/{g('_Opacity')}").convert('L')); n = np.asarray(Image.open(f"{d}/{g('_NormalGL')}").convert('RGB')); lab, k = nd.label(a > 100); name[s] = []
        for i, sl in enumerate(nd.find_objects(lab)):
            if (lab[sl] == i + 1).sum() < 3000: continue
            m = np.where(lab[sl] == i + 1, a[sl], 0); q = np.dstack([c[sl], m]); q2 = np.dstack([n[sl], m]); 
            if s == '023': q, q2 = np.rot90(q, 1 if sl[1].start < 500 else 1), np.rot90(q2, 1)
            name[s].append((len(cells), q.shape[1] / q.shape[0])); cells.append((Image.fromarray(q).resize((248, 248), Image.LANCZOS), Image.fromarray(q2).resize((248, 248), Image.LANCZOS)))
    name['pale'] = []; name['022g'] = [name['022'][i] for i in (1, 2, 3, 5)] * 5 + [name['022'][0], name['022'][4]]  # petals: the heart leaves bleached white, to be dyed; and mostly the healthy ones of 022
    for i, asp in name['023']:
        q = np.asarray(cells[i][0]).astype(float).copy(); g = q[..., :3].mean(2); g = np.clip((g / g[q[..., 3] > 200].mean() - 1) * .8 + 1, .4, 1.3) * 165; q[..., :3] = g[..., None]; name['pale'].append((len(cells), asp)); cells.append((Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)), cells[i][1]))
    name['grape'] = []
    for q in range(7): name['grape'].append((len(cells), 1.12)); cells.append(grapeleaf(q))
    G = name['grape']; name['grape'] = [G[i] for i in (0, 1, 2, 3, 4)] * 5 + [G[6]] * 2 + [G[5]]   # now and then a young one, seldom a dying one
    n = len(cells); R = (n + 7) // 8; S = Image.new('RGBA', (2048, 256 * R)); N = Image.new('RGBA', (2048, 256 * R))
    for i, (a, b) in enumerate(cells): S.paste(a, (i % 8 * 256 + 4, i // 8 * 256 + 4)); N.paste(b, (i % 8 * 256 + 4, i // 8 * 256 + 4))
    S.save(B + '/leaves.png'); N.save(B + '/leaves_n.png'); json.dump({'rows': R, 'sets': name}, open(B + '/leaves.json', 'w')); bg = Image.new('RGB', S.size, (120, 120, 160)); bg.paste(S, (0, 0), S); bg.save(B + '/leaves_look.jpg'); print(n, {k: len(v) for k, v in name.items()})
def grapeleaf(q, S=248):
    """a leaf of the seagrape, drawn: round, leathery, pale veins that run red toward the stalk; stalk at the bottom"""
    r = np.random.default_rng(40 + q); X, Y = np.meshgrid((np.arange(S * 2) + .5) / S - 1, 1 - (np.arange(S * 2) + .5) / S); a = np.arctan2(X, Y + .05); R = np.hypot(X, Y + .05); wob = sum(r.normal(0, .012) * np.sin(a * k + r.random() * 6) for k in range(2, 9)); edge = (.95 + wob) * (1 - .24 * np.exp(-((np.abs(a) - np.pi) / .30) ** 2)); D = edge - R; al = np.clip(D * S * .9, 0, 1)
    n1 = nd.gaussian_filter(r.normal(size=X.shape), 26); n1 /= n1.std(); n2 = nd.gaussian_filter(r.normal(size=X.shape), 3); n2 /= n2.std(); t = Y + .72; ax = np.abs(X); mid = np.exp(-(X / (.016 + .018 * np.clip(.8 - t * .5, 0, 1))) ** 2) * (t > 0) * (D > .02); side = np.zeros_like(X)
    for k in range(6): y0 = .02 + k * .24 + r.normal(0, .01); c = t - y0 - ax * (.95 - .10 * k) + .32 * ax ** 2; side = np.maximum(side, np.exp(-(c / (.013 + .010 * np.clip(1 - ax, 0, 1))) ** 2) * np.clip(1.15 - ax * .9, 0, 1) * np.clip(D * 9, 0, 1))
    net = nd.gaussian_filter(np.abs(nd.gaussian_filter(r.normal(size=X.shape), 7)), 1); net = np.clip(1 - net / net.mean() * 1.4, 0, 1); v = np.maximum(mid, side * .8)
    old = q == 5; young = q == 6; base = np.array((148, 116, 62) if old else (134, 146, 66) if young else (92, 116, 66)) * (1 + r.normal(0, .05)); red = np.array((160, 62, 52)); vein = np.array((196, 188, 128)); c = base * (1 + .07 * n1 + .03 * n2)[..., None]; c = c * (1 + .10 * net)[..., None]; vc = vein + (red - vein) * np.clip(1.0 - t * .75, 0, 1)[..., None] * (.85 if not young else 1); c = c + (vc - c) * (v * .8)[..., None]; c = c + (np.array((150, 120, 60)) - c) * (np.clip(1 - D * 26, 0, 1) * .55)[..., None]
    sp = nd.gaussian_filter(r.normal(size=X.shape), 3.5); sp = sp / sp.std() > (2.1 if old else 3.0); c[sp] = c[sp] * .35 + np.array((70, 44, 28)) * .65
    h = -.55 * v + .10 * n1 * .3 + .05 * net - .25 * np.clip(1 - D * 6, 0, 1) + .12 * (X ** 2); h = nd.gaussian_filter(h, 1.2); gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 7, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 7; N = np.dstack([-gx, -gy, np.ones_like(gx)]); N /= np.linalg.norm(N, axis=2, keepdims=True); f = lambda z: Image.fromarray(np.clip(np.dstack([z, al * 255]), 0, 255).astype(np.uint8)).resize((S, S), Image.LANCZOS); return f(c), f((N * .5 + .5) * 255)
def bleed(rgb, a, n=24):
    """push the leaf colour out under the clear dots, or small pictures of it get dark rims"""
    i = nd.distance_transform_edt(a < 128, return_distances=False, return_indices=True); return rgb[i[0], i[1]]
def pack():
    base = np.asarray(Image.open(B + '/palmbase.png').convert('RGB')); cards = json.load(open(B + '/cards.json'))
    for L in (0, 1, 2):
        col = np.zeros((2048, 2048, 4), np.uint8); nor = np.full((2048, 2048, 3), 128, np.uint8)
        if L == 0: col[:126, :, :3] = base[:126]; col[:126, :, 3] = 255; nor[:126, :, 2] = 255; nor[62:126, :, 2] = 30
        for c in cards:
            if c['layer'] != L: continue
            x0, y0, x1, y1 = c['box']; q = np.asarray(Image.open(f"{B}/card_{c['name']}.png").convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS)); n = np.asarray(Image.open(f"{B}/card_{c['name']}_n.png").convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS))
            if c['name'].startswith('mat_'):   # the closed skin of hedges: no holes. In place of them it has a height, so that it comes and goes leaf by leaf (mats.ts `there`), and less light comes through than through single leaves
                l = nd.gaussian_filter(q[..., :3].mean(2).astype(float), 1.2); q = q.copy(); q[..., 3] = 205 + 50 * np.clip((l - l.mean()) / l.std() * .28 + .5, 0, 1); n = n.copy(); n[..., 2] = n[..., 2] * .45
            col[y0:y1, x0:x1, :3] = bleed(q[..., :3], q[..., 3]); col[y0:y1, x0:x1, 3] = q[..., 3]; nor[y0:y1, x0:x1] = bleed(n[..., :3], q[..., 3])
        Image.fromarray(col).save(f'{OUT}/leaf{L}.webp', quality=84 if L < 1 else 80, alpha_quality=92 if L < 2 else 85, method=6); Image.fromarray(nor).resize((1024, 1024), Image.BOX).save(f'{OUT}/leafn{L}.webp', quality=82, method=6)
        bg = Image.new('RGB', (2048, 2048), (125, 130, 160)); im = Image.fromarray(col); bg.paste(im, (0, 0), im); bg.save(f'{B}/look_leaf{L}.jpg', quality=88); im.save(f'{B}/leaf{L}.png'); print(L, os.path.getsize(f'{OUT}/leaf{L}.webp') // 1024, 'KB', os.path.getsize(f'{OUT}/leafn{L}.webp') // 1024, 'KB')
{'strips': strips, 'pack': pack}[sys.argv[1]]()
