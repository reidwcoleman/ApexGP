"""How thirty-odd years by the sea went over the pickup's paint -> public/biscayne/cars/mule_wear.webp. Five views of the body laid out on one sheet (left, right, top, front, rear; `at` in src/biscayne/cars/patina.ts has the same numbers).
r = how thick the rust blisters stand (the shader draws the single blisters; 1 = a hole), only where water stands: arch lips, rocker behind the front wheel, cab corners, bed front seam, tailgate's lower edge, windscreen's foot, chips on the hood's nose
g = where the lacquer is gone, as a signed distance to its torn edge: .5 = the edge, above = gone, 1 = 4 cm inside (top view only: it never lets go on upright sheet)
b = what rain has drawn down: rust water under the blisters, dirt under mouldings
    heavy.sh cpu <cars venv>/python mule/patina.py     (after pack.py: it looks at mule_shaded.npz)"""
import sys, os, numpy as np; H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, '..'))
import kit as K; from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh; from PIL import Image; from scipy.ndimage import gaussian_filter, distance_transform_edt
W, HH = 1536, 1860; S = 1536 / 5.5; Z1, Y1, X1 = 2.60, 1.868, 1.022 # dots a metre, the corner every view starts from
VIEW = dict(left=(0, 0, 1536, 424), right=(0, 424, 1536, 424), top=(0, 848, 1536, 584), front=(0, 1432, 584, 424), rear=(592, 1432, 584, 424)); D = np.load(K.SRC + '/mule_shaded.npz'); keep = np.isin(D['mat'], [K.M['paint'], K.M['paint2']]); P = D['P'][keep]; sc = rs.EmbreeScene(); TriangleMesh(sc, P)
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
def arch(zc, hw, top): return np.array([(zc - hw, .30), (zc - hw, .50), (zc - hw * .80, top - .025), (zc - hw * .42, top), (zc + hw * .42, top), (zc + hw * .80, top - .025), (zc + hw, .50), (zc + hw, .30)]) # as in body.py
ARCHF, ARCHR = arch(1.68, .465, .802), arch(-1.68, .495, .822)
def seg_dist(line, q):
    a, b = line[:-1], line[1:]; d = b - a; t = np.clip(((q[..., None, :] - a) * d).sum(-1) / np.maximum((d * d).sum(-1), 1e-12), 0, 1); return np.linalg.norm(q[..., None, :] - (a + t[..., None] * d), axis=-1).min(-1)
def spots(y, z, L): # [(z, y, radius z, radius y)]: single places
    o = 0
    for zc, yc, a, b in L: o = np.maximum(o, sm(1.25, .6, np.hypot((z - zc) / a, (y - yc) / b)))
    return o
out = np.zeros((HH, W, 3), np.float32); total = rusted = gone_n = top_n = 0
for name, (x0, y0, w, h) in VIEW.items():
    u, v = np.meshgrid((np.arange(w) + .5) / S, (np.arange(h) + .5) / S); sg = 1 if name == 'left' else -1
    if name in ('left', 'right'): o = np.stack([np.full_like(u, sg * 1.6), Y1 - v, Z1 - u], -1); d = (-sg, 0, 0)
    elif name == 'top': o = np.stack([X1 - v, np.full_like(u, 2.6), Z1 - u], -1); d = (0, -1, 0)
    else: s = 1 if name == 'front' else -1; o = np.stack([X1 - u, Y1 - v, np.full_like(u, s * 3.6)], -1); d = (0, 0, -s)
    o = o.reshape(-1, 3).astype(np.float32); dd = np.broadcast_to(np.array(d, np.float32), o.shape).copy(); dist = sc.run(o, dd, query='DISTANCE').reshape(h, w); hit = dist < 20; off, idx = distance_transform_edt(~hit, return_indices=True); dist = dist[idx[0], idx[1]]; Q = o.reshape(h, w, 3) + dist[..., None] * np.array(d)
    x, y, z = Q[..., 0], Q[..., 1], Q[..., 2]; y = y + .025 * np.clip((1.45 - z) / 3.15, 0, 1) * np.clip((x + .95) / 1.9, 0, 1) # (the tired springs: heights as the body was drawn)
    edge = distance_transform_edt(hit) / S # metres to where the sheet ends in this view
    mid, fine, col, wide = fbm(Q, 7, 3, 2), fbm(Q, 24, 3, 3), fbm(Q * np.array([1, .08, 1]), 24, 3, 5), fbm(Q, 2.3, 3, 1)
    r = np.zeros((h, w)); g = np.zeros((h, w)); b = np.zeros((h, w))
    if name in ('left', 'right'):
        q = np.stack([z, y], -1); dr, df = seg_dist(ARCHR, q), seg_dist(ARCHF, q)
        r = np.maximum(r, .80 * sm(.040, .006, dr) * sm(.34, .68, mid * .6 + wide * .4) * (y < .92)) # the rear lips: salt mud sits in the fold
        r = np.maximum(r, .52 * sm(.030, .006, df) * sm(.55, .80, mid) * (y < .90))
        r = np.maximum(r, .84 * sm(.60, .50, y) * sm(.42, .66, z) * sm(1.24, 1.12, z) * sm(.25, .65, mid)) # the rocker behind the front wheel
        r = np.maximum(r, .88 * sm(.70, .52, y) * sm(.10, .03, np.abs(z + .20)) * sm(.20, .55, mid)) # the cab's corner
        r = np.maximum(r, .66 * sm(.60, .52, y) * sm(.20, .12, np.abs(z + .02)) * sm(.45, .75, mid)) # sill below the door's rear
        r = np.maximum(r, .72 * sm(.030, .008, np.abs(z + .325)) * sm(1.0, .62, y) * sm(.35, .70, mid)) # the bed's front seam
        r = np.maximum(r, .62 * sm(.070, .02, np.abs(z + 2.70)) * sm(.66, .52, y) * sm(.45, .75, mid)) # the tail's lower corner
        if name == 'left': r = np.maximum(r, spots(y, z, [(-.205, .556, .016, .011), (-.190, .598, .008, .010), (-.214, .628, .006, .006), (-.198, .522, .012, .006)]) * 1.0) # eaten through
    elif name == 'front':
        r = np.maximum(r, .70 * sm(.028, .006, np.abs(y - 1.128)) * sm(.66, .84, fine * .7 + mid * .3) * (np.abs(x) < .86)) # stone chips on the hood's nose
    elif name == 'rear':
        r = np.maximum(r, .86 * sm(.772, .735, y) * sm(.695, .715, y) * sm(.38, .70, mid * .7 + wide * .3) * (np.abs(x) < .83)) # tailgate's lower edge
        r = np.maximum(r, .70 * sm(.66, .54, y) * sm(.30, .70, np.abs(x)) * sm(.55, .80, mid)) # the sill's ends, behind the wheels
        r = np.maximum(r, .62 * sm(.028, .006, np.abs(np.abs(x) - .835)) * sm(1.0, .70, y) * sm(.45, .75, mid))
    else:
        r = np.maximum(r, .78 * sm(.022, .006, np.abs(z - .945 + .06 * (x / .83) ** 2)) * (y < 1.21) * (np.abs(x) < .83) * sm(.45, .72, mid)) # the windscreen's foot
        r = np.maximum(r, .74 * sm(.05, .012, np.abs(z - 2.425)) * sm(.68, .84, fine * .7 + mid * .3) * (np.abs(x) < .86) * (y < 1.19))
        r = np.maximum(r, .68 * sm(.030, .008, np.abs(z + .325)) * (np.abs(x) > .80) * sm(.45, .70, mid) * (y < 1.23))
        # ---- where the lacquer has let go. A field with a ragged zero line, drawn out of shape by noise of three sizes
        Qw = Q + np.stack([fbm(Q, 3.1, 3, 11) - .5, np.zeros((h, w)), fbm(Q, 3.1, 3, 12) - .5], -1) * .24 + np.stack([fbm(Q, 13, 2, 13) - .5, np.zeros((h, w)), fbm(Q, 13, 2, 14) - .5], -1) * .06
        xw, zw = Qw[..., 0], Qw[..., 2]; isl, rem = fbm(Qw, 3.6, 3, 21), fbm(Qw, 6.5, 3, 22); ell = lambda cx, cz, a, c: 1 - np.hypot((xw - cx) / a, (zw - cz) / c)
        hood = (z > .985) & (z < 2.47) & (np.abs(x) < .872) & (y > 1.05); roof = (z > -.27) & (z < .31) & (y > 1.6); rail = (z < -.30) & (z > -2.75) & (np.abs(x) > .80) & (y > 1.12) & (y < 1.25); cowl = (z > .90) & (z <= .985) & (y > 1.12) & (y < 1.22) & (np.abs(x) < .9)
        core = np.maximum(ell(.06, 1.66, .50, .56), ell(-.22, 2.02, .30, .28)) # (the middle of the hood, where the engine baked it from below as well)
        core = np.maximum(core, ell(.40, 1.20, .22, .30)); gh = (core + .9 * (wide - .5) > 0) | ((isl > .77) & (np.abs(xw) < .74) & (zw > 1.04) & (zw < 2.30)); gh &= ~((rem > .80) & (core < .55))
        rf = np.maximum((zw - .11) / .10, ell(-.08, -.02, .56, .24)); gr = (rf + .7 * (wide - .5) > 0) | (isl > .76); gr &= ~(rem > .80)
        gl = (wide * .5 + mid * .5) > .36
        gone = np.where(hood, gh, False) | np.where(roof, gr, False) | np.where(rail, gl, False) | (cowl & (mid > .3))
        sd = np.where(gone, distance_transform_edt(gone), -(distance_transform_edt(~gone) - 1)) / S; g = np.clip(.5 + sd / .08, 0, 1)
        gone_n += int((gone & hit & (hood | roof)).sum()); top_n += int((hit & (hood | roof)).sum()); print('lacquer gone: hood %.2f roof %.2f rails %.2f' % tuple((gone & hit & k).sum() / max((hit & k).sum(), 1) for k in (hood, roof, rail)), flush=True)
    r = np.clip(r + .10 * (fine - .5) * (r > .05), 0, 1)
    if name != 'top': # runs: what is rusty bleeds downward, 5-20 cm, in threads
        k = sm(.55, .80, r); c = np.zeros(w); thread = sm(.30, .72, col)
        for j in range(h): c = np.maximum(c * np.exp(-1 / (S * (.035 + .10 * thread[j]))), k[j]); b[j] = c
        b = gaussian_filter(b, (1.5, .7)) * (.10 + 1.15 * thread)
        if name in ('left', 'right'):
            below = lambda y0, l: sm(y0 - l, y0 - .006, y) * (y < y0) # streaks under a ledge
            b = np.maximum(b, .40 * sm(.66, .86, col) * below(1.185, .24) * sm(.4, .6, wide) + .50 * sm(.62, .84, col) * below(.655, .14) + .30 * sm(.55, .80, col) * sm(.62, .46, y))
    near = off < 10; r, b = r * near, b * near # (off the sheet nothing is ever looked at, only what lies at its very edge)
    if '--look' in sys.argv:
        k = np.stack([r, g, b], -1); base = np.where(hit[..., None], .42 + .25 * ((Q[..., 1:2] * 10) % 1 < .5), .0) * np.ones(3); a_ = np.clip(np.maximum(np.maximum(r, b), sm(.45, .55, g)), 0, 1)[..., None]; col_ = np.where((r > b)[..., None], np.array([1, .35, .1]), np.array([.2, .4, 1])); col_ = np.where((g > .5)[..., None], np.array([.95, .95, .8]), col_)
        Image.fromarray(((base * (1 - a_) + col_ * a_) * 255).astype(np.uint8)).save(os.path.join(os.environ['SHOW'], 'w_%s.png' % name))
    out[y0:y0 + h, x0:x0 + w] = np.stack([r, g, np.clip(b, 0, 1)], -1); total += int(hit.sum()); rusted += int(((r > .62) & hit).sum()); print(name, 'rust %.4f' % ((r > .62) & hit).mean(), flush=True)
print('rusty share of the outer sheet: %.2f %%' % (100 * rusted / total))
im = Image.fromarray((out * 255 + .5).clip(0, 255).astype(np.uint8)); im.save(K.OUT + '/mule_wear.webp', quality=88, method=6); print(os.path.getsize(K.OUT + '/mule_wear.webp') // 1000, 'KB')
