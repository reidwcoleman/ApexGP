"""Things people wear and carry, modelled here from curves and turned shapes: sunglasses (three), cap, panama, sun hat, phone, cup, handbag, shopping bag, beach towels.
   Head things are measured from the middle between the eyes (each head shifts and scales them to fit); hand things are put into the right palm of the bind pose, once per sex.
   writes piece/extra/<name>.binz and public/biscayne/people/t/extras_x{c,n,m}.webp      python extras.py"""
import os, json, sys
from isl import *; from PIL import Image, ImageDraw, ImageFilter
OUT = SRC + '/piece/extra'; T = ROOT + '/public/biscayne/people/t'; os.makedirs(OUT, exist_ok=True); SK = {s: json.load(open(f'{SRC}/raw/skel_{s}.json'))['bind'] for s in 'fm'}; rng = np.random.default_rng(4)
# ---- one picture for all: x0 y0 x1 y1 in 1024
R = dict(black=(0, 0, 128, 128), tort=(128, 0, 256, 128), lens=(256, 0, 384, 128), gold=(384, 0, 512, 128), white=(512, 0, 768, 256), straw=(0, 256, 512, 512), band=(768, 0, 1024, 64), screen=(768, 64, 896, 320), phone=(896, 64, 1024, 320), paper=(0, 512, 256, 768), sleeve=(256, 512, 512, 640), lid=(256, 640, 384, 768), leather=(512, 256, 768, 512), towel=(512, 512, 1024, 1024), kraft=(0, 768, 256, 1024), cloth=(256, 768, 512, 1024), rubber=(384, 640, 512, 768), strap=(0, 128, 512, 192), web=(0, 192, 512, 256))
def atlas():
    c = np.full((1024, 1024, 3), .5, np.float32); h = np.zeros((1024, 1024), np.float32); g = np.full((1024, 1024), .3, np.float32); d = np.zeros((1024, 1024), np.float32); n = rng.random((1024, 1024)).astype(np.float32); from scipy import ndimage as nd; soft = nd.gaussian_filter(n, 3); soft = (soft - soft.mean()) / soft.std()
    def put(k, col, gl, dy=0): x0, y0, x1, y1 = R[k]; s = (slice(y0, y1), slice(x0, x1)); c[s] = np.array(col); g[s] = gl; d[s] = dy; return s, np.mgrid[y0:y1, x0:x1]
    put('black', (.045, .045, .05), .5); s, _ = put('tort', (.24, .12, .05), .52); m = np.clip(soft[s] * .5 + .5, 0, 1)[..., None]; c[s] = c[s] * m + np.array((.05, .03, .02)) * (1 - m); s, (y, x) = put('lens', (.13, .10, .08), .9); c[s] *= (1.0 + .9 * (y - R['lens'][1]) / 128)[..., None]; put('gold', (.72, .56, .3), .6); put('rubber', (.62, .62, .61), .42, 1)
    s, (y, x) = put('white', (.82, .82, .81), .1, 1); w = np.sin(x * np.pi / 2) * .5 + np.sin(y * np.pi / 2) * .5; h[s] = w * .02; c[s] *= (1 + .02 * soft[s])[..., None]; s2, _ = put('cloth', (.82, .82, .81), .1, 1); h[s2] = h[s]; c[s2] = c[s]
    s, (y, x) = put('straw', (.80, .66, .43), .16); a = ((x // 8 + y // 8) % 2).astype(np.float32); u = np.where(a > 0, np.sin((x % 8) / 8 * np.pi), np.sin((y % 8) / 8 * np.pi)); h[s] = u; c[s] *= (.62 + .42 * u + .06 * soft[s])[..., None]; put('band', (.05, .05, .055), .15)
    s, (y, x) = put('screen', (.02, .025, .03), .85); yy = (y - 64) / 256; c[s] = np.stack([.10 + .25 * yy, .16 + .16 * np.sin(yy * 3), .32 - .1 * yy], -1); im = Image.fromarray((c[s] * 255).astype(np.uint8)); q = ImageDraw.Draw(im); [q.rounded_rectangle((12 + (k % 2) * 40, 22 + k * 30, 74 + (k % 2) * 40, 44 + k * 30), 7, fill=(235, 238, 242) if k % 2 else (70, 150, 235)) for k in range(6)]; q.rectangle((0, 0, 127, 5), fill=(8, 8, 9)); q.rectangle((0, 250, 127, 255), fill=(8, 8, 9)); q.rectangle((0, 0, 4, 255), fill=(8, 8, 9)); q.rectangle((123, 0, 127, 255), fill=(8, 8, 9)); c[s] = np.asarray(im, np.float32) / 255
    s, _ = put('phone', (.09, .10, .12), .6); im = Image.fromarray((c[s] * 255).astype(np.uint8)); q = ImageDraw.Draw(im); q.rounded_rectangle((12, 12, 60, 60), 12, fill=(38, 40, 46)); [q.ellipse(b, fill=(6, 6, 8), outline=(90, 90, 96)) for b in ((17, 17, 35, 35), (37, 37, 55, 55), (37, 17, 55, 35))]; c[s] = np.asarray(im, np.float32) / 255
    put('paper', (.86, .85, .82), .18, 0); s, (y, x) = put('sleeve', (.42, .27, .15), .1); h[s] = np.sin(x * np.pi / 4) * .6; c[s] *= (1 + .08 * np.sin(x * np.pi / 4))[..., None]; put('lid', (.07, .07, .075), .5); s, _ = put('leather', (.62, .61, .60), .42, 1); l = nd.gaussian_filter(n[s], 1.6); l = (l - l.mean()) / l.std(); h[s] = -np.maximum(l, .2) * .5; s, _ = put('kraft', (.80, .79, .77), .12, 1); c[s] *= (1 + .02 * soft[s])[..., None]
    s, (y, x) = put('towel', (.93, .92, .89), .02, 0); b = ((y - 512) // 64) % 2; c[s] = np.where(b[..., None] > 0, np.array((.20, .47, .60)), c[s]); d[s] = b; f = nd.gaussian_filter(n[s], .8); f = (f - f.mean()) / f.std(); h[s] = f * .8; c[s] *= (1 + .06 * f)[..., None]
    # padded strap (its length runs across the picture, once round it is the height): a dyed mesh with two seams; and the black webbing it hangs on
    s, (y, x) = put('strap', (.60, .60, .60), .10, 1); yy = (y - 128) / 64.; mesh = np.sin(x * np.pi / 2) * np.sin(y * np.pi / 2); h[s] = mesh * .25; c[s] *= (1 + .10 * mesh + .03 * soft[s])[..., None]
    for e in (.085, .415): q = np.exp(-((yy - e) * 64 / 1.1) ** 2); st = ((x % 8) < 5) * q; h[s] -= q * .9; c[s] *= (1 - .45 * q)[..., None]; c[s] += (st * .28)[..., None]
    out_ = np.clip((abs(yy - .25) - .20) / .03, 0, 1); c[s] *= (1 - .55 * out_)[..., None]
    s, (y, x) = put('web', (.045, .046, .05), .22); r = np.sin(x * np.pi / 2.0 + ((y // 4) % 2) * np.pi); h[s] = r * .45; c[s] *= (1 + .35 * r)[..., None]; yy = (y - 192) / 64.; c[s] *= (1 + .8 * np.exp(-((abs(yy - .25) - .19) * 64 / 1.5) ** 2))[..., None]
    gx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * .30 + .5; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * -.30 + .5; G = lambda a, z=1024: np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).resize((z, z), 2)); Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(T + '/extras_xc.webp', quality=86, method=6); Image.fromarray(np.hstack([G(gx), G(gy)])).save(T + '/extras_xn.webp', quality=36, method=6); Image.fromarray(np.hstack([G(g, 512), 0 * G(g, 512), G(d, 512)])).save(T + '/extras_xm.webp', quality=70, method=6)
# ---- shapes: lists of (points, faces, uv 0..1, region)
class Mesh:
    def __init__(s): s.P, s.U, s.F = [], [], []; s.n = 0
    def grid(s, P, reg, flip=False, uv=None, face=None):
        """face: a function of a point telling which way is out there; decides the winding"""
        P = np.asarray(P, float); a, b = P.shape[:2]
        if face is not None: q = P[:-1, :-1].reshape(-1, 3); n = np.cross((P[:-1, 1:] - P[:-1, :-1]).reshape(-1, 3), (P[1:, 1:] - P[:-1, :-1]).reshape(-1, 3)); flip = (n * face(q)).sum() < 0
        v, u = np.meshgrid(np.linspace(0, 1, a), np.linspace(0, 1, b), indexing='ij'); u, v = (uv if uv else (u, v)); x0, y0, x1, y1 = R[reg]; m = 3; s.P.append(P.reshape(-1, 3)); s.U.append(np.c_[(x0 + m + u.ravel() * (x1 - x0 - 2 * m)) / 1024, (y0 + m + v.ravel() * (y1 - y0 - 2 * m)) / 1024]); f = []
        for i in range(a - 1):
            for j in range(b - 1): q = [i * b + j, i * b + j + 1, (i + 1) * b + j + 1, (i + 1) * b + j]; q = q[::-1] if flip else q; f += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        s.F.append(np.array(f) + s.n); s.n += a * b; return s
    def sweep(s, path, w, h, reg, up=(0, 1, 0), closed=False, k=8, taper=None, along=False):
        """a rounded bar along a path: w across, h along `up`"""
        path = np.asarray(path, float); n = len(path); t = np.gradient(path, axis=0) if not closed else np.roll(path, -1, 0) - np.roll(path, 1, 0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12; U = np.broadcast_to(np.array(up, float), path.shape) if np.ndim(up) == 1 else np.asarray(up, float); S = np.cross(t, U); S /= np.linalg.norm(S, axis=1)[:, None] + 1e-12; U = np.cross(S, t); a = np.linspace(0, 2 * np.pi, k + 1); e = .55; cx, cy = np.sign(np.cos(a)) * abs(np.cos(a)) ** e / 2, np.sign(np.sin(a)) * abs(np.sin(a)) ** e / 2; tp = np.ones(n) if taper is None else np.asarray(taper); G = path[:, None] + S[:, None] * (cx[None, :, None] * w * tp[:, None, None]) + U[:, None] * (cy[None, :, None] * h * tp[:, None, None])
        if closed: G = np.r_[G, G[:1]]
        mid = G[:, :-1].mean(1); tt = np.meshgrid(np.linspace(0, 1, k + 1), np.linspace(0, 1, len(G))); s.grid(G, reg, uv=(tt[1], tt[0]) if along else None, face=lambda q: q - np.repeat(mid[:-1], k, 0))
        if not closed:
            for e_, d in ((0, -t[0]), (-1, t[-1])): c = G[e_].mean(0); s.grid(np.stack([np.broadcast_to(c, G[e_].shape), G[e_]]), reg, face=lambda q: np.broadcast_to(d, q.shape))
        return s
    def turn(s, prof, reg, n=28, sx=1, sz=1, fn=None, uv=None, flip=False, face=None):
        """a profile (radius, height) turned round the upright axis"""
        a = np.linspace(0, 2 * np.pi, n + 1); pr = np.asarray(prof, float); G = np.stack([pr[:, :1] * np.sin(a)[None] * sx, np.repeat(pr[:, 1:2], n + 1, 1), pr[:, :1] * np.cos(a)[None] * sz], -1); G = fn(G) if fn else G; return s.grid(G, reg, uv=uv, flip=flip, face=face)
    def out(s, name, bone, xf=None, sex='', angle=.6, weights=None, light=None, **meta):
        P, U, F = np.concatenate(s.P), np.concatenate(s.U), np.concatenate(s.F); 
        if xf is not None: P = xf(P)
        n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); ok = np.linalg.norm(n, axis=1) > 1e-12; F, n = F[ok], n[ok]; u = n / np.linalg.norm(n, axis=1)[:, None]
        # smooth where the faces meet gently, hard edges elsewhere: every corner its own normal, then equal corners joined
        K = np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel(); at = [[] for _ in range(K.max() + 1)]
        for i, f in enumerate(F):
            for q in f: at[K[q]].append(i)
        C, N, X = [], [], []
        for i, f in enumerate(F):
            for q in f: l = np.array(at[K[q]]); l = l[u[l] @ u[i] > angle]; v = n[l].sum(0); C.append(P[q]); N.append(v / np.linalg.norm(v)); X.append(U[q])
        C, N, X = map(np.array, (C, N, X)); _, first, inv = np.unique(np.c_[np.round(C, 5), np.round(N, 2), np.round(X, 5)], axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); C, N, X = C[first], N[first], X[first]; I = inv.astype(np.uint32); T3 = I.reshape(-1, 3); m = len(C); tg = np.zeros((m, 3)); e1, e2 = C[T3[:, 1]] - C[T3[:, 0]], C[T3[:, 2]] - C[T3[:, 0]]; d1, d2 = X[T3[:, 1]] - X[T3[:, 0]], X[T3[:, 2]] - X[T3[:, 0]]; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; tt = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) * np.sign(r)[:, None]; sg = np.zeros(m)
        for k in range(3): np.add.at(tg, T3[:, k], tt); np.add.at(sg, T3[:, k], np.sign(r))
        tg -= N * (tg * N).sum(1)[:, None]; bad = np.linalg.norm(tg, axis=1) < 1e-9; alt = np.cross(N, np.where(abs(N[:, 1:2]) > .9, [1., 0, 0], [0., 1, 0])); tg = np.where(bad[:, None], alt, tg); tg /= np.linalg.norm(tg, axis=1)[:, None] + 1e-9; b = np.zeros((m, 4), np.uint8); b[:, 0] = IX[bone]; b[:, 1] = meta.get('slot') == 'hat'; w = np.zeros((m, 4), np.float32); w[:, 0] = 1
        if weights is not None: b, w = weights(C)
        bx.write(f'{OUT}/{name}.binz', {'pos': C.astype(np.float32), 'nrm': N.astype(np.float32), 'tan': np.c_[tg, np.where(sg < 0, -1, 1)].astype(np.float32), 'uv': X.astype(np.float32), 'si': b, 'sw': w, 'idx': I, 'cut': np.zeros(m, np.uint8), 'ao': np.full(m, 255, np.uint8) if light is None else np.clip(light(C, N) * 255, 0, 255).astype(np.uint8), 'tex': np.full(m, 9, np.uint8)}, {'sex': sex, **meta}); print(name, 'tris', len(T3), 'size mm', ((C.max(0) - C.min(0)) * 1000).round().tolist())
def lensline(w, h, e, cx, cy, slant=0, n=30): a = np.linspace(0, 2 * np.pi, n, endpoint=False); x, y = np.sign(np.cos(a)) * abs(np.cos(a)) ** e * w / 2, np.sign(np.sin(a)) * abs(np.sin(a)) ** e * h / 2; return np.c_[x + cx, y * (1 - slant * x / w) + cy]
def glasses(name, w, h, e, cy, reg, bar, slant, top=None):
    wrap = lambda q: np.c_[q[:, 0], q[:, 1], .031 - 2.6 * np.maximum(abs(q[:, 0]) - .012, 0) ** 2 - q[:, 1] * .12]; M = Mesh()
    for s in (1, -1):
        L = lensline(w, h, e, .0318, cy, slant); L[:, 0] *= s; rim = wrap(L); M.sweep(rim if s > 0 else rim[::-1], bar, bar * 1.25, reg, up=(0, 0, 1), closed=True, k=8); c = L.mean(0); rings = np.stack([wrap(c + (L - c) * k) + np.array([0, 0, .0015 * (1 - k * k)]) for k in (1, .7, .35, .01)]); rings = np.concatenate([rings, rings[:, :1]], 1); v = (rings[..., 1] - L[:, 1].min()) / np.ptp(L[:, 1]); M.grid(rings, 'lens', flip=s < 0, uv=(np.full(v.shape, .5), 1 - v)); M.grid(rings - np.array([0, 0, .002]), 'lens', flip=s > 0, uv=(np.full(v.shape, .5), 1 - v))
        x0 = .0318 + w / 2; y0 = cy + h * .28; z0 = wrap(np.array([[x0, y0]]))[0, 2]; p = np.array([[x0 - .003, y0, z0], [x0 + .004, y0 + .001, z0 - .004], [x0 + .0085, y0 + .001, z0 - .018], [.0705, y0 - .001, -.03], [.0735, y0 - .004, -.065], [.0745, y0 - .009, -.092], [.0735, y0 - .024, -.108], [.072, y0 - .038, -.114]]); p[:, 0] *= s; M.sweep(p, .0022 if bar > .003 else .0014, .0058 if bar > .003 else .0025, reg, up=(0, 1, 0), k=6)
    b = np.linspace(-1, 1, 7); M.sweep(wrap(np.c_[b * .0115, cy + h * .2 + .004 * (1 - b * b)]) + [0, 0, .0015], bar, bar * 1.2, reg, up=(0, 1, 0), k=6)
    if top: M.sweep(wrap(np.c_[b * .012, cy + h * .46 + 0 * b]) + [0, 0, .001], bar, bar, reg, up=(0, 1, 0), k=6)
    M.out(name, 'Head', slot='glasses')
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lining(M, C, rx, rz, cut):
    # closes the hat from inside just where the head is cut off (the slope is the one of `cap` in material.ts), so nobody sees through it from below
    a = np.linspace(0, 2 * np.pi, 33); G = np.stack([np.c_[np.sin(a) * rx * r, 0 * a, C[2] + np.cos(a) * rz * r] for r in (1, .6, .01)]); G[..., 1] = cut + .0070 - .12 * G[..., 2]; M.grid(G, 'cloth', face=lambda q: np.broadcast_to([0., -1, 0], q.shape))
def cap():
    # crown: a dome over the head, lower at the back; six panels; a curved peak
    C = np.array([0, 0, -.072]); rx, rz, top = .0815, .103, .128; M = Mesh(); n = 36; a = np.linspace(0, 2 * np.pi, n + 1); k = np.linspace(0, 1, 11); base = .030 + .008 * np.cos(a)
    G = np.zeros((11, n + 1, 3)); 
    for i, t in enumerate(k): f = np.cos(t * np.pi / 2) ** .62; seam = 1 - .012 * np.exp(-((np.mod(a / (2 * np.pi) * 6 + .5, 1) - .5) / .05) ** 2) * f; G[i] = np.c_[np.sin(a) * rx * f * seam, base + (top - base) * np.sin(t * np.pi / 2) ** 1.05, C[2] + np.cos(a) * rz * f * seam]
    G[0] = G[0] * [1, 1, 1]; away = lambda q: q - np.array([0, .04, C[2]]); M.grid(G, 'white', face=away); I = np.stack([G[0] + 0, (G[0] - C * [0, 0, 1]) * [.965, 1, .965] + C * [0, 0, 1] + [0, .012, 0]]); M.grid(I, 'white', face=lambda q: -away(q) * [1, 0, 1]); lining(M, C, rx * .975, rz * .975, .040); b = np.linspace(-1.02, 1.02, 21); r = np.linspace(0, 1, 6); inner = np.c_[np.sin(b) * rx * .985, .0335 + .008 * np.cos(b), C[2] + np.cos(b) * rz * .985]; out_ = np.c_[np.sin(b * .93) * (rx * 1.02), inner[:, 1] - .003 - .021 * abs(b / 1.02) ** 2 * (1 - abs(b / 1.02) ** 8), C[2] + rz + .070 * np.clip(1 - abs(b / 1.02) ** 3.2, 0, 1) ** .55 - (.105 * (1 - np.cos(b * .93)) - .105 * (1 - np.cos(b)) * abs(b / 1.02) ** 4)]
    B = inner[None] * (1 - r[:, None, None]) + out_[None] * r[:, None, None]; B[..., 1] += .004 * np.sin(r * np.pi)[:, None]; upw = lambda q: np.broadcast_to([0., 1, 0], q.shape); M.grid(B, 'cloth', face=upw); M.grid(B - [0, .0028, 0], 'cloth', face=lambda q: -upw(q)); M.grid(np.stack([B[-1], B[-1] - [0, .0028, 0]]), 'cloth', face=away); M.turn([[.0005, .1315], [.005, .1305], [.0068, .128], [.0068, .1262]], 'white', 10, fn=lambda g: g + C, face=away); M.out('cap', 'Head', slot='hat', cut=.040, angle=.5)
def brimhat(name, brim, crown, droop, reg, waves, band, ribbon='band', curl=0.):
    C = np.array([0, 0, -.074]); M = Mesh(); rx, rz = .086, .106; prof = [(1 + brim / rx, .040 - droop), (1 + brim / rx * .66, .042 - droop * .45), (1 + brim / rx * .33, .045 - droop * .12), (1.02, .048), (1.0, .052), (.985, .075), (.95, crown - .016), (.88, crown - .004), (.72, crown), (.4, crown - .004), (.01, crown - .006)]
    def fn(g):
        a = np.arctan2(g[..., 0], g[..., 2]); q = np.hypot(g[..., 0] / rx, g[..., 2] / rz); up = smooth(1.05, 1.6, q); g[..., 1] += up * (waves * np.sin(a * 3 + 1) + waves * .6 * np.sin(a * 5) - .010 * np.cos(2 * a)); g[..., 1] += curl * smooth(1.1, 1.75, q) * np.sin(a) ** 2; pin = smooth(crown - .03, crown, g[..., 1]) * (q < 1); g[..., 1] -= pin * .014 * np.exp(-(g[..., 0] / .02) ** 2) * (name in ('panama', 'cowboy')); return g + C
    lining(M, C, rx * .98, rz * .98, .05); away = lambda q: (q - C - [0, .03, 0]) * [.2, 1, .2] + [0, .02, 0]; M.turn(prof, reg, 40, rx, rz, fn, face=lambda q: np.where((np.hypot(q[:, 0] / rx, (q[:, 2] - C[2]) / rz) > 1.03)[:, None], [0, 1., 0], (q - C - [0, .04, 0]))); low = [(p, y - .0022) for p, y in prof[:4]] + [(.985, .046), (.96, .07)]; M.turn(low, reg, 40, rx, rz, fn, face=lambda q: np.broadcast_to([0., -1, 0], q.shape)); M.turn([(1.012, .0495), (1.02, .053), (1.008, .072), (.992, .075)], ribbon, 40, rx, rz, fn, face=lambda q: (q - C) * [1, 0, 1]); M.out(name, 'Head', slot='hat', cut=.05, angle=.4)
OUTC = lambda q: q
def palm(s):
    B = SK[s]; p = lambda b: np.array(B[IX[b]]['p']); h = p('R_Hand'); f = p('R_Finger2') - h; f /= np.linalg.norm(f); k = p('R_Finger1') - p('R_Finger4'); k -= f * (k @ f); k /= np.linalg.norm(k); n = np.cross(f, k); th = p('R_Finger02') - h; n = n if n @ th > 0 else -n; return h, f, k, n  # wrist, along the fingers, toward the thumb, out of the palm
def box(M, sx, sy, sz, regs, r=.006, k=4):
    """rounded box: a superellipse outline extruded with soft edges; regs: front, back, side"""
    a = np.linspace(0, 2 * np.pi, 41); q = min(r / min(sx, sy) * 4, 1); o = np.c_[np.clip(np.cos(a) * 1.42, -1, 1) * (sx / 2), np.clip(np.sin(a) * 1.42, -1, 1) * (sy / 2)]; e = min(sz, r) * .3; o2 = o * (1 - 2 * e / np.array([sx, sy])); L = lambda o, z: np.c_[o, np.full(len(o), z)]; M.grid(np.stack([L(o2, sz / 2), L(o, sz / 2 - e), L(o, -sz / 2 + e), L(o2, -sz / 2)]), regs[2], face=lambda q: q)
    for z, reg, fl in ((sz / 2, regs[0], False), (-sz / 2, regs[1], True)): G = np.stack([L(o2 * t, z) for t in (1, .5, .01)]); M.grid(G, reg, face=lambda q, z=z: np.broadcast_to([0., 0, z], q.shape), uv=(G[..., 0] / sx + .5 if not fl else .5 - G[..., 0] / sx, .5 - G[..., 1] / sy))
    return M
def hand():
    for s in 'fm':
        h, f, k, n = palm(s); z = 1 if s == 'm' else .93
        c = h + f * .105 * z + n * .026 + k * .012; u = f * .86 + k * .5; u /= np.linalg.norm(u); w = np.cross(u, n); M = box(Mesh(), .074, .152, .0085, ('screen', 'phone', 'black')); M.out('phone_' + s, 'R_Hand', lambda P: c + P[:, :1] * w + P[:, 1:2] * u + P[:, 2:] * n, s, slot='phone', angle=.5)
        c2 = h + f * .088 * z + n * .046 - k * .02; M = Mesh(); M.turn([(.001, -.055), (.028, -.055), (.0285, -.053), (.0325, -.012)], 'paper', 24, face=OUTC); M.turn([(.0322, -.016), (.0338, -.016), (.0368, .022), (.0352, .022)], 'sleeve', 24, face=OUTC); M.turn([(.0345, .018), (.0385, .055)], 'paper', 24, face=OUTC); M.turn([(.0402, .053), (.0405, .058), (.0385, .063), (.036, .0645), (.034, .0605), (.001, .0605)], 'lid', 24, face=OUTC); up = k * .96 + f * -.1; up /= np.linalg.norm(up); e1 = np.cross(up, n); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, up); M.out('cup_' + s, 'R_Hand', lambda P: c2 + P[:, :1] * e1 + P[:, 1:2] * up + P[:, 2:] * e2, s, slot='cup', angle=.5)
        g = h + f * .098 * z + n * .022; side = np.cross(f, k)
        def bag(name, W, H, D, drop, reg, top, flare):
            M = Mesh(); ys = np.linspace(0, 1, 7); a = np.linspace(0, 2 * np.pi, 33); G = []
            for t in ys: ww, dd = W * (1 + flare * (1 - t)), D * (1 - top * t); e = .35; G.append(np.c_[np.sign(np.cos(a)) * abs(np.cos(a)) ** e * ww / 2 * (1 + .01 * np.sin(t * 9)), np.full(33, -drop - H * (1 - t)), np.sign(np.sin(a)) * abs(np.sin(a)) ** e * dd / 2 * (1 + .12 * np.sin(np.pi * t))])
            G = np.array(G); M.grid(G, reg, face=lambda q: q * [1, 0, 1]); M.grid(np.stack([G[0] * [.01, 1, .01], G[0]]), reg, face=lambda q: np.broadcast_to([0., -1, 0], q.shape)); M.grid(np.stack([G[-1] * [.01, 1, .01], G[-1]]), reg, face=lambda q: np.broadcast_to([0., 1, 0], q.shape))
            for q in (1, -1): b = np.linspace(0, np.pi, 15); M.sweep(np.c_[np.cos(b) * W * .2, -drop + np.sin(b) * (drop + .004) - .004 * 0, np.full(15, q * (D * (1 - top) * .42)) * np.cos(np.clip(np.sin(b), 0, 1) * 1.45)], .006 if reg == 'leather' else .003, .010 if reg == 'leather' else .003, reg, up=(0, 0, 1), k=6)
            M.out(f'{name}_{s}', 'R_Hand', lambda P: g + P[:, :1] * n * 0 + P[:, :1] * k - P[:, 1:2] * f + P[:, 2:] * n, s, slot='bag', angle=.35)
        bag('handbag', .27, .19, .11, .115, 'leather', .55, .10); bag('shopper', .23, .28, .10, .11, 'kraft', .25, .0)
def towels():
    for s in 'fm':
        hip = np.array(SK[s][IX['Pelvis']]['p']); 
        for nm in ('back', 'front'):
            M = Mesh(); u, v = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(-1, 1, 25)); w = .004 * np.sin(u * 5 + v * 7) + .003 * np.sin(v * 17 + 1) + .003 * np.sin(u * 11); h = v * .92 - .02; w = (w + .009); plane = -(.105 - w + .0349 * h) / .9994 if nm == 'back' else (.115 - w + .1045 * h) / .9945; G = np.stack([u * .40, hip[1] + h, hip[2] + plane], -1)  # (flat on the ground in the poses 'lie_back' and 'lie_front' of anims.mjs); M.grid(G, 'towel', flip=nm == 'front'); M.grid(G, 'towel', flip=nm == 'back'); M.out(f'towel_{nm}_{s}', 'Bip01', None, s, slot='towel')
load_piece = lambda f: bx.read(f'{SRC}/piece/{f}.binz')[0]
# ---- skirts (with a tank or a tee in the same colour: a sundress) and backpacks
def smoothmax(P, zc, th, y, dy=.03, da=.22):
    a, r = np.arctan2(P[:, 0], P[:, 2] - zc), np.hypot(P[:, 0], P[:, 2] - zc); o = np.zeros(len(th))
    for i, t in enumerate(th): k = (abs(P[:, 1] - y) < dy) & (abs(np.angle(np.exp(1j * (a - t)))) < da); o[i] = np.percentile(r[k], 96) if k.any() else np.nan
    g = np.isnan(o); o[g] = np.interp(th[g], th[~g], o[~g]) if (~g).any() else .15; return o
def skirts():
    """fitted at the waist over every top that is worn with one, and hung from the same bones as those tops (mostly the spine up there: hung from the pelvis alone the band stood off the body in every pose)"""
    from scipy import ndimage as nd
    T = [(lambda a: a['pos'][(a['tex'] == 0) & (abs(a['pos'][:, 0]) < .23) & (a['pos'][:, 1] < 1.14)])(load_piece(n + '_top')) for n in ('Female_Adult_08', 'Sports_Female_02', 'Female_Party_01', 'Female_Adult_17')]; B = load('Sports_Female_01')[0]['pos']; B = B[(abs(B[:, 0]) < .23) & (B[:, 1] > .78) & (B[:, 1] < 1.14)]; zc = -.036; n = 72; th = np.linspace(-np.pi, np.pi, n, endpoint=False); sm = lambda v: nd.gaussian_filter1d(v, 2.2, mode='wrap')
    def body(y):  # (the outline of all of them together, and of the slimmest)
        l = [smoothmax(P, zc, th, max(y, .955), .022, .16) for P in T] + [smoothmax(B, zc, th, max(y, .875), .022, .16)]; return sm(np.max(l, 0)), sm(np.min(l, 0))
    def weights(C):
        y = C[:, 1]; left = np.clip((C[:, 0] + .14) / .28, 0, 1); thigh = smooth(.97, .80, y); sp = np.interp(y, [.88, .93, .97, 1.0, 1.03, 1.06], [0, .08, .24, .45, .68, .92]); calf = smooth(.62, .34, y) * .55; lo = y < .80
        w0 = np.c_[left * thigh, (1 - left) * thigh, (1 - thigh) * (1 - sp), (1 - thigh) * sp]; w1 = np.c_[left * (1 - calf), (1 - left) * (1 - calf), left * calf, (1 - left) * calf]
        i0, i1 = (np.tile(np.uint8([IX[b] for b in l]), (len(C), 1)) for l in (('L_Thigh', 'R_Thigh', 'Pelvis', 'Spine'), ('L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf'))); return np.where(lo[:, None], i1, i0), np.where(lo[:, None], w1, w0).astype(np.float32)
    # folds of uneven width: how far each point of the round stands out (+1) or lies back (-1)
    wave = lambda a, k, t: (lambda b: np.sin(b * k + .6 + .35 * t) + .38 * np.sin(b * (2 * k - 3) + 2 + t) + .25 * np.sin(b * 3 + 1))(a + .22 * np.sin(2 * a + 1) + .13 * np.sin(3 * a + 2.2))
    for name, hem, flare, folds, amp in (('skirt', .60, .050, 8, .0145), ('skirt_long', .30, .082, 9, .019), ('skirt_slim', .56, .012, 0, 0)):
        ys = np.r_[1.060, 1.050, 1.034, 1.016, np.linspace(.996, .86, 6), np.linspace(.83, hem, 11 if hem < .5 else 8)]; G = []; run = np.zeros(n)
        for i, y in enumerate(ys):
            big, small = body(y); r = small + (big - small) * [0, .30, .55, .8][i] + [-.014, -.004, .002, .004][i] if i < 4 else big + .0045; r = np.minimum(r, small + (big - small) * smooth(1.055, .935, y) + .0045); run = np.maximum(run * (y < .95), r); t = max(0, (.97 - y) / (.97 - hem)); R_ = run + flare * t ** .8 * (1 - .22 * np.cos(th * 2)); w = wave(th, folds, t) if folds else 0 * th; R_ = R_ + amp * t ** .75 * w; G.append(np.c_[np.sin(th) * R_, y + .007 * w * t * bool(folds), np.cos(th) * R_ + zc])
        G = np.array(G); G = np.concatenate([G, G[:, :1]], 1); out_ = lambda q: (q - [0, 0, zc]) * [1, 0, 1]; M = Mesh(); uv = lambda g: (np.broadcast_to(np.linspace(0, 1, n + 1), g.shape[:2]), np.clip((1.05 - g[..., 1]) / 1.55, 0, 1)); M.grid(G, 'cloth', face=out_, uv=uv(G)); I = G[-6:] - (G[-6:] - [0, 0, zc]) * [.012, 0, .012]; M.grid(I, 'cloth', face=lambda q: -out_(q), uv=uv(I))
        def light(C, N): t = np.clip((.97 - C[:, 1]) / (.97 - hem), 0, 1); a = np.arctan2(C[:, 0], C[:, 2] - zc); v = 1 - .36 * t ** .6 * np.clip(.45 - .55 * wave(a, folds, t), 0, 1) if folds else np.ones(len(C)); v = v * (1 - .30 * np.exp(-((C[:, 1] - 1.036) / .009) ** 2)); inn = (N * out_(C)).sum(1) < 0; return np.where(inn, v * .55, v)
        M.out(name + '_f', 'Pelvis', None, 'f', angle=.2, weights=weights, light=light, slot='skirt', zone='legs', hem=hem)
def backpack():
    from scipy.spatial import cKDTree
    for s, src, k in (('m', 'Male_Adult_09', 1.), ('f', 'Female_Adult_08', .955)):
        a = load(src)[0]; P, N = a['pos'], a['nrm']; q = (P[:, 1] > 1.0 * k) & (P[:, 1] < 1.56 * k) & (abs(P[:, 0]) < .24); P, N = P[q], N[q]; T = cKDTree(P); back = P[(abs(P[:, 0]) < .12) & (abs(P[:, 1] - 1.36 * k) < .06)][:, 2].min(); M = Mesh(); sg = lambda x, e: np.sign(x) * abs(x) ** e
        def pod(c, sx, sy, sz, e=.42, top=0):
            u, v = np.meshgrid(np.linspace(-np.pi, np.pi, 33), np.linspace(-np.pi / 2, np.pi / 2, 17)); y = sg(np.sin(v), e); w = 1 - .16 * top * np.clip(y, 0, 1) ** 3; G = np.stack([sg(np.cos(v), e) * sg(np.sin(u), e) * sx / 2 * w, y * sy / 2, sg(np.cos(v), e) * sg(np.cos(u), e) * sz / 2 * w], -1) + c; M.grid(G, 'cloth', face=lambda q: q - c)
        c = np.array([0, 1.27 * k, back - .062]); pod(c, .285 * k, .43 * k, .135, top=1); pod(c + [0, -.07, -.075], .235 * k, .22 * k, .06); M.sweep([[-.03, 1.475 * k, back - .02], [-.022, 1.50 * k, back - .03], [.022, 1.50 * k, back - .03], [.03, 1.475 * k, back - .02]], .012, .008, 'band', up=(0, 0, 1), k=6)
        zy = lambda c, sx, sy, sz, y0, z: np.array([[np.sin(a) * sx / 2 * 1.005, c[1] + y0 + np.cos(a) * sy, z + c[2] - sz / 2 * (1 - .55 * abs(np.sin(a)) ** 6)] for a in np.linspace(-1.45, 1.45, 23)])
        M.sweep(zy(c, .235 * k, .10 * k, .135, .085 * k, -.0015), .007, .003, 'web', up=(0, 0, 1), k=6, along=True); M.sweep(zy(c + [0, -.07, -.075], .19 * k, .045 * k, .06, .035 * k, -.0015), .007, .003, 'web', up=(0, 0, 1), k=6, along=True)
        for x in (1, -1):
            w = np.array([[.075, 1.45, -.13], [.085, 1.49, -.08], [.09, 1.50, -.03], [.098, 1.485, .02], [.105, 1.44, .08], [.112, 1.38, .10], [.125, 1.30, .10], [.145, 1.23, .06], [.16, 1.18, 0], [.15, 1.14, -.06], [.125, 1.12, -.10]]) * [x, k, 1]; d, i = T.query(w, 4); p = P[i].mean(1); nn = N[i].mean(1); nn /= np.linalg.norm(nn, axis=1)[:, None]; p = p + nn * .0135; p = np.r_[p[:1] * .25 + p[:1] * .75, p]; p[0] = [x * .07, 1.44 * k, back - .02]; p = np.r_[p, [[x * .11, 1.10 * k, back - .03]]]; nn = np.r_[nn[:1], nn, nn[-1:]]
            t = np.linspace(0, len(p) - 1, 44); from scipy.interpolate import make_interp_spline as sp; p2 = sp(np.arange(len(p)), p, 2)(t); n2 = sp(np.arange(len(p)), nn, 1)(t); n2 /= np.linalg.norm(n2, axis=1)[:, None]
            # a padded, dyed strap down to the ribs; there a buckle, and black webbing from it to the foot of the pack, with a loose end hanging
            c1 = 27; tp = np.clip(np.minimum(np.arange(c1 + 1) / 3 + .55, (c1 - np.arange(c1 + 1)) / 4 + .55), 0, 1); M.sweep(p2[:c1 + 1], .056 * k, .011, 'strap', up=n2[:c1 + 1], k=12, taper=tp, along=True)
            M.sweep(p2[c1 - 3:] + n2[c1 - 3:] * .0015, .024, .0030, 'web', up=n2[c1 - 3:], k=6, along=True); M.sweep(p2[3:12] + n2[3:12] * .0062, .022, .0022, 'web', up=n2[3:12], k=6, along=True)
            d_ = p2[c1 + 1] - p2[c1 - 1]; d_ /= np.linalg.norm(d_); b_ = p2[c1] + n2[c1] * .005; M.sweep(np.array([b_ - d_ * .014, b_ - d_ * .005, b_ + d_ * .005, b_ + d_ * .014]), .034, .0065, 'black', up=np.repeat(n2[c1:c1 + 1], 4, 0), k=8)
            e_ = b_ + d_ * .012 + n2[c1] * .003; M.sweep(np.array([e_, e_ + [0, -.03, 0] + n2[c1] * .004, e_ + [x * .004, -.065, 0] + n2[c1] * .003, e_ + [x * .006, -.10, 0]]), .021, .0022, 'web', up=np.repeat(n2[c1:c1 + 1], 4, 0), k=6, along=True)
        def wt(C): b = np.zeros((len(C), 4), np.uint8); b[:, 0], b[:, 1] = IX['Spine2'], IX['Spine1']; h = smooth(1.36 * k, 1.16 * k, C[:, 1]) * .65; h = np.where(C[:, 2] < back - .005, .3, h); w_ = np.zeros((len(C), 4), np.float32); w_[:, 0], w_[:, 1] = 1 - h, h; return b, w_
        M.out('backpack_' + s, 'Spine2', None, s, angle=.4, weights=wt, slot='back')
def headphones():
    M = Mesh(); a = np.linspace(-1.42, 1.42, 25); M.sweep(np.c_[np.sin(a) * .0885, .022 + np.cos(a) * .110, -.078 - .01 * np.cos(a)], .020, .007, 'black', up=np.c_[np.sin(a), np.cos(a), 0 * a], k=8)
    for x in (1, -1):
        R_ = np.array([[0, 0, 1.], [0, 1, 0], [1, 0, 0]]); f = lambda g, x=x: np.stack([x * (.078 + g[..., 1]), -.014 + g[..., 0] * 1.18, -.090 + g[..., 2]], -1); o = lambda q, x=x: (q - [x * .088, -.014, -.090]); M.turn([(.001, -.002), (.030, -.002), (.036, .004), (.035, .012)], 'black', 22, fn=f, face=o); M.turn([(.035, .012), (.033, .021), (.026, .025), (.001, .026)], 'white', 22, fn=f, face=o)
    M.out('headphones', 'Head', slot='hat', cut=9, angle=.5)
def onbody(src, P, off):
    from scipy.spatial import cKDTree
    a = load(src)[0]; q, N = a['pos'], a['nrm']; k = (q[:, 1] > 1.2) & (abs(q[:, 0]) < .16); T = cKDTree(q[k]); d, i = T.query(P, 5); n = N[k][i].mean(1); n /= np.linalg.norm(n, axis=1)[:, None]; b = q[k][i].mean(1); h = np.maximum(((P - b) * n).sum(1), 0); return b + n * off, n
def jewels():
    for s, src, y0, r, w in (('m', 'Male_Adult_09', 1.545, .075, .0042), ('f', 'Female_Adult_08', 1.475, .066, .0022)):
        a = np.linspace(0, 2 * np.pi, 41)[:-1]; P = np.c_[np.sin(a) * r, y0 - (.135 if s == 'm' else .095) * ((1 + np.cos(a)) / 2) ** 1.6, np.cos(a) * r * .95 - .012]; Q, n = onbody(src, P, .0035); Q[:, 1] = P[:, 1] * .6 + Q[:, 1] * .4; M = Mesh(); M.sweep(Q, w, w, 'gold', up=n, closed=True, k=5); wt = lambda C: (np.tile(np.uint8([IX['Spine2'], IX['Neck'], 0, 0]), (len(C), 1)), np.c_[1 - .55 * smooth(y0 - .05, y0, C[:, 1]), .55 * smooth(y0 - .05, y0, C[:, 1]), 0 * C[:, 1], 0 * C[:, 1]].astype(np.float32)); M.out('chain_' + s, 'Spine2', None, s, angle=.3, weights=wt, slot='chain')
        B = SK[s]; p = lambda b: np.array(B[IX[b]]['p']); d = p('L_Hand') - p('L_Forearm'); d /= np.linalg.norm(d); th = p('L_Finger01') - p('L_Hand'); u = th - d * (th @ d); u /= np.linalg.norm(u); v = np.cross(d, u); c = p('L_Hand') - d * .022; k = 1 if s == 'm' else .86; g = np.linspace(0, 2 * np.pi, 25)[:-1]; ring = c + np.outer(np.cos(g) * .0305 * k, u) + np.outer(np.sin(g) * .0235 * k, v); out_ = ring - c; out_ /= np.linalg.norm(out_, axis=1)[:, None]; M = Mesh(); M.sweep(ring, .018 * k, .0035, 'black', up=out_, closed=True, k=6); back_ = v if (v @ (p('L_Finger2') - p('L_Finger0'))) * 0 + v[1] > 0 else -v; f = lambda q: c + back_ * (.0255 * k + q[:, 1:2]) + d * q[:, :1] + np.cross(back_, d) * q[:, 2:]; F = Mesh(); F.turn([(.019 * k, -.002), (.0195 * k, .005), (.017 * k, .0075)], 'gold', 20, face=OUTC); F.turn([(.017 * k, .0072), (.001, .0072)], 'screen', 20, face=lambda q: np.broadcast_to([0., 1, 0], q.shape))
        for P_, U_, F_ in zip(F.P, F.U, F.F): M.P.append(f(P_)); M.U.append(U_); M.F.append(F_ + M.n)
        M.n += F.n; M.out('watch_' + s, 'L_Forearm', None, s, angle=.4, slot='watch')
def boots():
    s = 'm'; B = SK[s]; p = lambda b: np.array(B[IX[b]]['p']); M = Mesh()
    for x, S in ((1, 'L'), (-1, 'R')):
        a, b = p(S + '_Calf'), p(S + '_Foot'); ys = np.array([.085, .115, .15, .20, .26, .32, .365, .372, .372]); r = np.array([.062, .058, .058, .061, .066, .071, .074, .0755, .070]); th = np.linspace(0, 2 * np.pi, 21); G = []
        for y, q in zip(ys, r): t = (y - b[1]) / (a[1] - b[1]); c = b + (a - b) * max(t, 0) + [0, 0, -.012 - .012 * np.sin(np.clip(t, 0, 1) * 3.1) + (.012 if y < .12 else 0)]; G.append(np.c_[c[0] + np.sin(th) * q * .93, np.full(21, y), c[2] + np.cos(th) * q * 1.06])
        mid = np.array(G).mean((0, 1)); M.grid(np.array(G), 'rubber', face=lambda q, m=mid: (q - m) * [1, 0, 1]); I = np.array([g * 1. for g in G[-1:-4:-1]]); I[1:, :, 1] -= .05 * np.arange(1, 3)[:, None]; M.grid(I, 'black', face=lambda q, m=mid: (m - q) * [1, 0, 1])
    wt = lambda C: (np.where(C[:, :1] > 0, np.uint8([IX['L_Calf'], IX['L_Foot'], 0, 0])[None], np.uint8([IX['R_Calf'], IX['R_Foot'], 0, 0])[None]), np.c_[smooth(.085, .14, C[:, 1]), 1 - smooth(.085, .14, C[:, 1]), 0 * C[:, 1], 0 * C[:, 1]].astype(np.float32)); M.out('boots_m', 'L_Calf', None, 'm', angle=.4, weights=wt, slot='boots', zone='shoes')
def rod():
    for s in 'fm':
        h, f, k, n = palm(s); g = h + f * .095 + n * .024; ax = k + f * .62; ax /= np.linalg.norm(ax); t = np.r_[-.30, -.28, -.05, .12, .14, np.linspace(.2, 2.15, 9)]; r = np.r_[.010, .013, .012, .012, .006, np.linspace(.0052, .0012, 9)]; bend = np.maximum(t - .5, 0) ** 2 * .035; P = g + np.outer(t, ax) + np.outer(bend, f); M = Mesh(); M.sweep(P[:5], .026, .026, 'black', up=n, k=8, taper=r[:5] / .013); M.sweep(P[4:], .0125, .0125, 'phone', up=n, k=6, taper=r[4:] / .0062); c = g + ax * .17 - f * .045; M.sweep(np.array([c - n * .022, c - n * .012, c + n * .012, c + n * .022]), .048, .048, 'gold', up=ax, k=14); M.sweep(np.array([g + ax * .165, c]), .01, .01, 'black', up=n, k=6); M.sweep(np.array([c + n * .024, c + n * .026 - ax * .03, c + n * .045 - ax * .032]), .006, .006, 'black', up=ax, k=6); M.out('rod_' + s, 'R_Hand', None, s, slot='rod', angle=.4)
if __name__ == '__main__': atlas(); headphones(); jewels(); boots(); rod(); brimhat('bucket', .042, .112, .034, 'white', .004, True, 'cloth'); brimhat('cowboy', .088, .128, .010, 'straw', .002, True, 'band', .034); skirts(); backpack(); glasses('shades_square', .0505, .036, .62, -.001, 'black', .0036, .10); glasses('shades_round', .046, .041, .92, -.003, 'tort', .0030, 0); glasses('shades_pilot', .052, .043, .74, -.005, 'gold', .0013, .28, top=True); cap(); brimhat('panama', .058, .118, .006, 'straw', .003, True); brimhat('sunhat', .125, .112, .022, 'straw', .008, True); hand(); towels()
