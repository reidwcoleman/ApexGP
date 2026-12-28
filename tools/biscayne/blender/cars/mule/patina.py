"""How forty summers by the sea went over the pickup's paint -> public/biscayne/cars/mule_wear.webp. Five views of the body laid out on one sheet (left, right, top, front, rear; `at` in src/biscayne/cars/patina.ts has the same numbers).
r = rust (shows from .5 on, with the shader's finer noise added), g = worn through to the primer, b = brown runs and grime that rain has drawn down from it
    heavy.sh cpu <cars venv>/python mule/patina.py     (after pack.py: it looks at mule_shaded.npz)"""
import sys, os, numpy as np; H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, '..'))
import kit as K; from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; from PIL import Image; from scipy.ndimage import gaussian_filter, distance_transform_edt
W, HH = 1536, 1860; S = 1536 / 5.376; Z1, Y1, X1 = 2.505, 1.868, 1.022 # dots a metre, the corner every view starts from
VIEW = dict(left=(0, 0, 1536, 424), right=(0, 424, 1536, 424), top=(0, 848, 1536, 584), front=(0, 1432, 584, 424), rear=(592, 1432, 584, 424)); D = np.load(K.SRC + '/mule_shaded.npz'); keep = np.isin(D['mat'], [K.M['paint'], K.M['paint2']]); P, N, AO = D['P'][keep], D['N'][keep], D['ao'][keep]; sc = rs.EmbreeScene(); TriangleMesh(sc, P)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rng = np.random.default_rng(11); LAT = rng.random((64, 64, 64), np.float32)
def noise(Q, f, seed=0):
    q = Q * f + seed * 7.31; i = np.floor(q).astype(np.int32); t = q - i; t = t * t * (3 - 2 * t); o = 0
    for n in range(8): a, b, c = n & 1, n >> 1 & 1, n >> 2; o = o + (t[..., 0] if a else 1 - t[..., 0]) * (t[..., 1] if b else 1 - t[..., 1]) * (t[..., 2] if c else 1 - t[..., 2]) * LAT[(i[..., 0] + a) & 63, (i[..., 1] + b) & 63, (i[..., 2] + c) & 63]
    return o
def fbm(Q, f, n, seed=0, k=.55): # 0..1, middle .5
    o, w, s = 0, 1, 0
    for j in range(n): o = o + w * noise(Q, f * 2.03 ** j, seed + j); s += w; w *= k
    return np.clip((o / s - .5) * 1.9 + .5, 0, 1)
out = np.zeros((HH, W, 3), np.float32)
for name, (x0, y0, w, h) in VIEW.items():
    u, v = np.meshgrid((np.arange(w) + .5) / S, (np.arange(h) + .5) / S); sg = 1 if name == 'left' else -1
    if name in ('left', 'right'): o = np.stack([np.full_like(u, sg * 1.6), Y1 - v, Z1 - u], -1); d = (-sg, 0, 0)
    elif name == 'top': o = np.stack([X1 - v, np.full_like(u, 2.6), Z1 - u], -1); d = (0, -1, 0)
    else: s = 1 if name == 'front' else -1; o = np.stack([X1 - u, Y1 - v, np.full_like(u, s * 3.4)], -1); d = (0, 0, -s)
    o = o.reshape(-1, 3).astype(np.float32); dd = np.broadcast_to(np.array(d, np.float32), o.shape).copy(); dist = sc.run(o, dd, query='DISTANCE').reshape(h, w); hit = dist < 20; idx = distance_transform_edt(~hit, return_distances=False, return_indices=True); dist = dist[idx[0], idx[1]]; Q = o.reshape(h, w, 3) + dist[..., None] * np.array(d); depth = dist
    x, y, z = Q[..., 0], Q[..., 1], Q[..., 2]; bulge = np.clip((gaussian_filter(depth, 5) - depth) * 260, -1, 1) # an edge that stands out is rubbed first
    big, mid, fine, col = fbm(Q, 1.7, 4, 1), fbm(Q, 5.5, 4, 2), fbm(Q, 21, 3, 3), fbm(Q * np.array([1, .08, 1]), 26, 3, 5)
    r = np.zeros((h, w)); g = np.zeros((h, w)); side = name in ('left', 'right')
    if side:
        low = sm(.70, .47, y); r += .60 * low * (.45 + 1.1 * mid); r += .34 * sm(.56, .47, y) # the sill's edge and what stands behind the wheels: water lies in there
        for zw in (1.55, -1.55): a = np.hypot(z - zw, y - .385); ring = np.exp(-((a - .470) / .024) ** 2) * (y < 1.0); r += ring * (.30 + .62 * mid) * (1.15 if zw < 0 else .9); r += .38 * sm(.16, .03, np.abs(a - .50)) * sm(.75, .55, y) * mid; g += ring * .35
        r += .52 * np.exp(-((y - 1.690) / .020) ** 2) * (z < .45) * (.4 + 1.1 * mid) # the gutter
        r += .42 * np.exp(-((y - .712) / .010) ** 2) * sm(.52, .72, mid) # under the bright strip
        for zg in (.862, -.348, -.578): r += .40 * np.exp(-((z - zg) / .010) ** 2) * sm(.45, .75, mid) * (y < 1.19)
        g += .66 * sm(1.09, 1.165, y) * (y < 1.21) * sm(.36, .70, big * .6 + mid * .4 + .12 * (z < -.6)); g += .60 * sm(.60, .80, mid * .55 + big * .45) # shoulder burnt off; patches
        g += .75 * sm(.30, .16, np.hypot((z + 1.72) / 1.5, (y - 1.09) / .5) + .10 * (fine - .5)) * (name == 'left') * sm(.3, .6, mid) + .8 * sm(.26, .12, np.hypot((z - .32) / 1.2, (y - .86) / 1.3) + .14 * (fine - .5)) * (name == 'right') # filler somebody never painted over
    elif name == 'top':
        hood, rf, bed = z > .85, (z < .5) & (y > 1.6), (z < -.6) & (y < 1.0)
        g += np.where(hood, .95 * sm(1.05, .15, np.hypot((x - .1) / .75, (z - 1.75) / .72) + .7 * (big - .5) + .5 * (mid - .5)), 0); r += np.where(hood, .56 * sm(.95, .1, np.hypot((x + .15) / .5, (z - 1.62) / .45) + .9 * (mid - .5)) * (.55 + .7 * fine), 0); r += np.where(hood, .45 * np.exp(-((np.abs(x) - .668) / .008) ** 2) * mid, 0); r += np.where(hood, .5 * sm(2.24, 2.31, z) * mid, 0)
        e = np.minimum(np.minimum(.742 - np.abs(x), .43 - z), z + .52); g += np.where(rf, .85 * sm(.38, .62, big * .55 + mid * .45), 0); r += np.where(rf, .62 * sm(.055, .0, e) * (.35 + 1.0 * mid) + .72 * sm(.62, .80, big * .5 + mid * .5) + .10 * sm(.5, .8, fine), 0); r += np.where(bed, .30 + .30 * mid, 0); g += np.where(bed, .55, 0); rail = (z < -.6) & (y > 1.0) & (np.abs(x) > .78); g += np.where(rail, .85 * sm(.30, .60, mid), 0); r += np.where(rail, .46 * sm(.55, .8, mid) + .30 * sm(.815, .79, np.abs(x)), 0)
    elif name == 'front':
        r += .55 * sm(.72, .66, y) * mid * 1.3 + .42 * sm(1.075, 1.11, y) * mid + .5 * np.exp(-((np.hypot(np.maximum(np.abs(x) - .713, 0), y - .886) - .139) / .010) ** 2) * mid; g += .5 * sm(.58, .76, mid) + .55 * sm(.62, .74, fine) * sm(.4, .6, big) # stone chips
    else:
        lowg = np.abs(y - .668) < .035; r += .75 * lowg * (.35 + mid) + .60 * sm(.64, .54, y) * (.4 + mid) + .45 * np.exp(-((np.abs(x) - .757) / .012) ** 2) * mid + .50 * np.exp(-((y - .752) / .012) ** 2) * (np.abs(x) < .66) * mid * 1.3; g += .70 * sm(1.13, 1.17, y) * mid * 1.4 + .62 * sm(.54, .78, big * .4 + mid * .6)
    r += .23 * np.clip(bulge, 0, 1) * mid; g += .42 * np.clip(bulge, 0, 1) * (.4 + mid); r += .62 * sm(.735, .86, mid * .62 + fine * .38) * sm(.25, .6, big) # lone blisters
    r += .16 * (fine - .5) + .14 * (mid - .5); g += .26 * (fine - .5) + .12 * (mid - .5); r = np.clip(r, 0, 1); g = np.clip(np.maximum(g, r * 1.0 - .02), 0, 1); b = np.zeros((h, w))
    if name != 'top': # runs: what is rusty bleeds downward, in streaks
        k = sm(.42, .60, r); c = np.zeros(w); f = np.exp(-1 / (S * .16))
        for j in range(h): c = np.maximum(c * f, k[j]); b[j] = c
        b = gaussian_filter(b, (3, .6)) * (.25 + 1.0 * sm(.35, .75, col)) * .85 + .35 * sm(.62, .85, col) * sm(1.2, .5, y)
    else: b = gaussian_filter(sm(.42, .60, r), 5) * .8 + .35 * sm(.5, .8, mid)
    out[y0:y0 + h, x0:x0 + w] = np.stack([r, g, np.clip(b, 0, 1)], -1); print(name, 'rusty %.3f primer %.3f' % ((r[hit] > .5).mean(), (g[hit] > .5).mean()), flush=True)
im = Image.fromarray((out * 255 + .5).clip(0, 255).astype(np.uint8)); im.save(K.OUT + '/mule_wear.webp', quality=82, method=5); print(os.path.getsize(K.OUT + '/mule_wear.webp') // 1000, 'KB')
