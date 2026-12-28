"""Step 2b: heads. New faces from two or three photographed ones (all share one texture layout: a mixture is nobody's portrait), one skull per sex under the hair, skin of one measured tone, scalps cleared of photographed hair so that hair.py and the shader can grow any style on them.
   python faces.py [names...]  after build.py. Writes piece/face/<name>_head.binz + .json, t/<name>_h{c,n,m}.webp; also t/chest_{f,m}_h* (neck and chest of every top)
   Mask picture: gloss | brows and beard | hairline: how far inside the hair (128 = on the line, 32 a centimetre)"""
from build import *
from scipy.spatial import cKDTree
FD = PC + '/face'; os.makedirs(FD, exist_ok=True)
#: whose triangles, ears, eyes and teeth all have (many of the others carry a bulk of hair behind the ears)
BASE = {'f': 'Female_Adult_11', 'm': 'Male_Adult_08'}
#: the tone every picture of skin is brought to (linear); the shader multiplies by wanted / T0
T0 = np.array([.420, .245, .165]); N = 1024
F_, FP, FB, FS, M_, MB, MS = 'Female_Adult_', 'Female_Party_', 'Business_Female_', 'Sports_Female_', 'Male_Adult_', 'Business_Male_', 'Sports_Male_'
#: name: shape from (weights), skin from (the first gives pores and lines), age 0..1, how dark people of this face are (0 any fair .. 1 deep)
FACES = {
 'f_ana': ([(FB + '01', .6), (FP + '02', .4)], [(FP + '02', .5), (FB + '01', .5)], .2, .55), 'f_bea': ([(F_ + '11', .65), (F_ + '15', .35)], [(F_ + '11', .6), (F_ + '15', .4)], .2, .3), 'f_cam': ([(F_ + '01', .5), (FS + '01', .5)], [(F_ + '01', .6), (FS + '01', .4)], .1, .05),
 'f_dot': ([(F_ + '02', 1)], [(F_ + '02', .6), (M_ + '03', .4)], 1, .1), 'f_eva': ([(F_ + '02', .5), (FB + '04', .5)], [(F_ + '02', .55), (FB + '04', .45)], .6, .15), 'f_fay': ([(F_ + '15', .6), (F_ + '17', .4)], [(F_ + '15', .6), (F_ + '17', .4)], .15, .15),
 'f_gia': ([('Medical_Female_01', .6), (FB + '01', .4)], [('Medical_Female_01', .6), (F_ + '11', .4)], .25, .45), 'f_hua': ([(FS + '02', .7), (F_ + '11', .3)], [(F_ + '11', .5), ('Medical_Female_01', .5)], .15, .15), 'f_ivy': ([(FB + '04', .3), (F_ + '03', .7)], [(FB + '04', .6), (F_ + '15', .4)], .15, .2),
 'f_joy': ([(F_ + '12', .6), (F_ + '17', .4)], [(F_ + '17', .6), (FS + '01', .4)], .1, .05), 'f_kat': ([(F_ + '13', .7), (F_ + '01', .3)], [(FS + '01', .6), (F_ + '17', .4)], .15, .05), 'f_lia': ([(F_ + '15', .4), (FP + '01', .6)], [(F_ + '15', .5), (F_ + '01', .5)], .2, .25),
 'f_mia': ([(FP + '02', .7), (FB + '01', .3)], [(FP + '02', .7), (FB + '01', .3)], .15, .8), 'f_nia': ([(FB + '01', .75), ('Medical_Female_01', .25)], [(FB + '01', .6), (FP + '02', .4)], .3, .95), 'f_oda': ([(F_ + '02', .6), (F_ + '15', .4)], [(F_ + '02', .5), (MB + '07', .3), (FB + '04', .2)], .85, .2), 'f_pam': ([(FB + '04', .6), (F_ + '08', .4)], [(FB + '04', .5), (F_ + '01', .5)], .4, .1),
 'm_abe': ([(M_ + '08', .6), (MS + '04', .4)], [(MS + '04', .6), (M_ + '08', .4)], .2, .15), 'm_bo': ([(M_ + '02', .5), (M_ + '20', .5)], [(M_ + '20', .6), (M_ + '02', .4)], .2, .2), 'm_cy': ([(M_ + '01', .5), (MB + '01', .5)], [(MB + '01', .5), (M_ + '01', .5)], .2, .1),
 'm_dan': ([(M_ + '03', .8), ('Security_Male_01', .2)], [(M_ + '03', 1)], .95, .1), 'm_eli': ([(M_ + '14', .7), (MB + '03', .3)], [(M_ + '14', .8), (MB + '03', .2)], .65, .1), 'm_foy': ([(MB + '07', .8), (M_ + '03', .2)], [(MB + '07', .8), (M_ + '03', .2)], 1, .15),
 'm_gus': ([(MB + '05', .5), ('Construction_Male_08', .5)], [('Construction_Male_08', .6), (MB + '05', .4)], .3, .6), 'm_hal': ([(M_ + '12', .6), ('Construction_Male_03', .4)], [(M_ + '12', .6), ('Construction_Male_03', .4)], .3, 1), 'm_ike': ([(M_ + '04', .7), (MS + '03', .3)], [(M_ + '04', 1)], .25, .75),
 'm_jin': ([(M_ + '10', .5), (M_ + '09', .5)], [(M_ + '10', .5), (M_ + '09', .5)], .2, .2), 'm_ken': ([(MS + '01', .5), (M_ + '16', .5)], [(MS + '01', .7), (M_ + '16', .3)], .2, .1), 'm_lou': ([(M_ + '16', .7), (M_ + '11', .3)], [(M_ + '16', .6), (M_ + '11', .4)], .15, .05),
 'm_max': ([('Police_Male_06', .6), (M_ + '11', .4)], [(M_ + '11', .5), ('Police_Male_06', .5)], .3, .1), 'm_ned': ([('Police_Male_01', .4), (M_ + '17', .6)], [('Police_Male_01', 1)], .45, .5), 'm_oz': ([(MS + '03', .5), (MB + '05', .5)], [(MB + '05', .6), (MS + '03', .4)], .25, .65), 'm_pit': ([(MB + '03', .5), (MB + '06', .5)], [(MB + '06', .6), (MB + '03', .4)], .4, .2), 'm_ray': ([(M_ + '12', .5), (MB + '05', .5)], [(M_ + '12', .5), (MB + '05', .5)], .5, .9),
 'player': ([(M_ + '08', .45), ('Police_Male_04', .30), (MS + '01', .25)], [('Police_Male_04', .45), (MS + '04', .55)], .35, .2),
}
EY = {s: np.array(SK[s][IX['LEye']]['p']) for s in 'fm'}; CEN = {s: np.array([0, EY[s][1] + .028, EY[s][2] - .083]) for s in 'fm'}
#: the hairline: angle round the skull from the forehead (deg), height over the eyes (m)
LINE = {'m': [(0, .066), (18, .066), (32, .069), (42, .062), (50, .050), (57, .034), (62, .012), (66, -.008), (71, -.026), (83, -.028), (88, -.018), (92, .008), (98, .021), (108, .020), (117, .002), (124, -.030), (140, -.056), (158, -.067), (180, -.069)],
        'f': [(0, .062), (18, .061), (32, .060), (43, .053), (52, .040), (60, .026), (67, .006), (73, -.012), (84, -.012), (91, .006), (98, .019), (108, .018), (117, .000), (124, -.028), (140, -.054), (158, -.063), (180, -.061)]}
def hairline(P, s):
    """metres inside (+) or outside (-) the hair"""
    q = P - CEN[s]; th = np.abs(np.arctan2(q[:, 0], q[:, 2])); y = P[:, 1] - EY[s][1]; a = np.radians([l[0] for l in LINE[s]]); h = np.array([l[1] for l in LINE[s]]); t = np.linspace(0, np.pi, 400); from scipy.interpolate import PchipInterpolator as Pc
    c = Pc(a, h); B = np.c_[t * .088, c(t)]; d, _ = cKDTree(B).query(np.c_[th * .088, y]); return d * np.sign(y - c(th))
def maps(n):  # position and normal of a head's skin over the texture
    a, m = load(n); idx = a['idx'].reshape(-1, 3); uv = a['uv'].astype(float).copy(); uv[:, 1] = 1 - uv[:, 1]; mh = mainhead(a, m['mats']); im, cov = raster(uv, idx[mh], np.c_[a['pos'], a['nrm']], N); return fill(im, cov), cov
def cached(n):
    f = f'{SRC}/raw/map_{n}.npz'
    if not os.path.exists(f): p, c = maps(n); np.savez(f, p=p.astype(np.float32), c=c)
    z = np.load(f); return z['p'], z['c']
SKULL = {'m': ['Business_Male_07', M_ + '14', MB + '05', M_ + '12', M_ + '16', MS + '01', MS + '04'], 'f': [F_ + '15', F_ + '02', FB + '04', 'Medical_Female_01', F_ + '11', F_ + '17', FS + '01']}
def sph(P, s): q = P - CEN[s]; R = np.linalg.norm(q, axis=1); return np.arctan2(q[:, 0], q[:, 2]), np.arcsin(np.clip(q[:, 1] / np.maximum(R, 1e-9), -1, 1)), R
def skull():
    f = SRC + '/skull.npz'
    if os.path.exists(f): z = np.load(f); return {s: z[s] for s in 'fm'}
    r = {}
    for s in 'fm':
        acc = []
        for n in SKULL[s]:
            p, c = cached(n); th, ph, R = sph(p[c][:, :3].astype(float), s); g = np.full((60, 120), np.nan); i, j = ((ph / np.pi + .5) * 59.99).astype(int), ((th / 2 / np.pi + .5) * 119.99).astype(int); su, ct = np.zeros(g.shape), np.zeros(g.shape); np.add.at(su, (i, j), R); np.add.at(ct, (i, j), 1); g[ct > 0] = (su / np.maximum(ct, 1))[ct > 0]; acc.append(g)
        g = np.nanpercentile(np.array(acc), 35, 0); bad = np.isnan(g); i = nd.distance_transform_edt(np.tile(bad, (1, 3)), return_distances=False, return_indices=True); g = np.tile(g, (1, 3))[tuple(i)]; g = nd.gaussian_filter(g, (1.6, 1.8))[:, 120:240]; r[s] = (g + g[:, ::-1]) / 2
    np.savez(f, **r); return r
def onskull(P, s, S, off=0.):
    th, ph, R = sph(P, s); g = np.tile(S[s], (1, 3)); v = nd.map_coordinates(g, [(ph / np.pi + .5) * 60 - .5, (th / 2 / np.pi + .5) * 120 - .5 + 120], order=1, mode='nearest'); return CEN[s] + (P - CEN[s]) * ((v + off) / np.maximum(R, 1e-6))[:, None]
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
G = lambda im, s, w=None: (nd.gaussian_filter(im, (s, s) + (0,) * (im.ndim - 2)) if w is None else nd.gaussian_filter(im * (w[..., None] if im.ndim > 2 else w), (s, s) + (0,) * (im.ndim - 2)) / np.maximum(nd.gaussian_filter(w, s), 1e-3)[(...,) + (None,) * (im.ndim - 2)])
def big(n, kind, sz=N):
    im = pic(n, kind); return np.asarray(im.convert('RGB' if 'spec' not in kind else 'L').resize((sz, sz), Image.LANCZOS), np.float32) / 255
def skinonly(n):
    """a face's picture as skin of the tone T0: photographed hair on scalp, forehead and nape painted over, light and shade of the photograph taken out, colour (red cheeks, nose, ears) kept"""
    s = sexof(n); cov = cached(n)[1]; P = cached(BASE[s])[0][..., :3].astype(float); c = big(n, 'head_color'); lin = np.maximum(srgb2lin(c), 2e-4); L = lab(lin); e = EY[s]; y, x, z = P[..., 1] - e[1], abs(P[..., 0]), P[..., 2] - e[2]
    h = hairline(P.reshape(-1, 3), s).reshape(N, N); cheek = cov & (abs(x - .038) < .013) & (abs(y + .035) < .013) & (z > -.03); sm, ss = skinmodel(L, cheek); ear = (x > .050) & (y < .021) & (((y + .012) / .042) ** 2 + ((z + .092) / .031) ** 2 < 1.12)
    off = np.sqrt((((L - sm) / ss / [2.4, 2.0, 2.0]) ** 2).sum(-1)); feature = (y < .042) & (y > -.105) & (x < .058) & (z > -.05)  # brows, eyes, nose, mouth, beard stay
    stray = (off > 2.2) & (L[..., 0] < sm[0] - 5) & ~feature & ~ear & (y > -.10); stray = nd.binary_dilation(nd.binary_opening(stray, iterations=1), iterations=5) & ~feature & ~ear
    nape = (z < -.13) & (y < -.03); inn = (h > -.007) & ~ear; bad = (inn | stray | (nape & (off > 1.6))) & cov; bad |= cov & (y < -.09) & (abs(L[..., 1] - sm[1]) > 22); bad |= nd.binary_dilation(cov & (y < -.088) & (L[..., 0] < sm[0] - 15), iterations=6) & cov  # (inside the hair, strands beyond it, coloured cloth at the chest)
    good = cov & ~bad; W = good.astype(np.float32); ll = np.log(lin); feat = np.clip((off - 1.2) / 1.5, 0, 1) * feature; Wf = W * (1 - feat).astype(np.float32); wide = G(ll, 60, Wf); far_ = fill(ll, good & (Wf > .5)); lf = np.where((nd.gaussian_filter(Wf, 60) > .02)[..., None], wide, far_); near = G(ll, 20, Wf); near = np.where((nd.gaussian_filter(Wf, 20) > .05)[..., None], near, lf)
    gl, nl = lf.mean(-1, keepdims=True), near.mean(-1, keepdims=True); d = ll - near; shade = nl - gl; chroma = (near - nl) - (lf - gl); tone = (lf - gl) - np.median((lf - gl)[good], 0)
    out = d * 1.0 + shade * .22 + chroma * np.where(ear, .45, .85)[..., None] + tone * np.where(ear, .15, .5)[..., None]; rng = np.random.default_rng(3); gr = nd.gaussian_filter(rng.normal(size=(N, N)), 1.1); gr = gr / gr.std() * .022 + (lambda q: q / q.std() * .03)(nd.gaussian_filter(rng.normal(size=(N, N)), 9)); k = nd.gaussian_filter(bad.astype(np.float32), 2.5)[..., None]; k = np.maximum(k, bad[..., None] * 1.); out = out * (1 - k) + gr[..., None] * k
    # one tone: the middle of cheeks, forehead, neck and chest together is T0
    m = good & (feat < .05); out -= np.median(out[m], 0); out = fill(out, nd.binary_erosion(cov, iterations=5) & ~nd.binary_dilation(cov & (y < -.088) & (L[..., 0] < sm[0] - 15), iterations=8)); bare = lambda a: a; dark = np.clip((np.median(L[cheek][:, 0]) * .70 - L[..., 0]) / 14, 0, 1) * feature * ((y > .004) | (y < -.045)) * np.clip(1.5 - np.clip(L[..., 1] - sm[1] - 4, 0, 99) / 8, 0, 1) * (np.hypot(x / .036, (y + .072) / .012) > 1)
    nr = big(n, 'head_normal'); hp = ll.mean(-1); hp = np.clip(nd.gaussian_filter(hp, .7) - nd.gaussian_filter(hp, 5), -.2, .2); gx, gy = np.roll(hp, 1, 1) - np.roll(hp, -1, 1), np.roll(hp, -1, 0) - np.roll(hp, 1, 0); nr = nr[..., :2] * 2 - 1; nr = nr * 1.15 + np.stack([gx, gy], -1) * 1.6 * (1 - dark[..., None] * .5); nr = nr * (1 - k)
    g = big(n, 'head_specular'); g = g if g.ndim == 2 else g[..., 0]; g = g * (1 - k[..., 0]) + np.median(g[cheek]) * k[..., 0]; g = np.clip(g / max(np.median(g[cheek]), .02) * .30, 0, 1); return dict(col=out.astype(np.float32), dark=dark.astype(np.float32), nr=nr.astype(np.float32), g=g.astype(np.float32), h=h.astype(np.float32), cov=cov, P=P, raw=c)
SO = {}
def so(n):
    if n not in SO: SO[n] = skinonly(n)
    return SO[n]
def enc(l): return np.where(l <= .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-6) ** (1 / 2.4) - .055)
def picture(name, tex, chest=False):
    A = [so(n) for n, _ in tex]; w = [k for _, k in tex]; mid = sum(k * nd.gaussian_filter(a['col'], (3, 3, 0)) for a, k in zip(A, w)); hi = A[0]['col'] - nd.gaussian_filter(A[0]['col'], (3, 3, 0)); col = mid + hi * 1.12; dark = np.maximum(A[0]['dark'] * .8, sum(k * a['dark'] for a, k in zip(A, w))); nr = A[0]['nr'] * .7 + .3 * sum(k * a['nr'] for a, k in zip(A, w)); g = sum(k * a['g'] for a, k in zip(A, w)); cov = A[0]['cov']; s_ = sexof(tex[0][0]); E0 = so(BASE[s_]); Pb = E0['P']; er = ((Pb[..., 1] - EY[s_][1] + .012) / .044) ** 2 + ((Pb[..., 2] - EY[s_][2] + .092) / .033) ** 2; ke = (nd.gaussian_filter(((er < 1.25) & (Pb[..., 1] - EY[s_][1] < .021) & (abs(Pb[..., 0]) > .050) & E0['cov']).astype(np.float32), 4))[..., None]; col = col * (1 - ke) + E0['col'] * ke; nr = nr * (1 - ke) + E0['nr'] * ke  # (ears: always the ones that belong to these triangles)
    lin = T0 * np.exp(np.clip(col, -3.2, .75)); im = enc(np.clip(lin, 0, 1)); raw = A[0]['raw']; out = np.where(cov[..., None], im, raw) if not chest else im; out = np.where((cov | (~cov & (np.indices((N, N))[0] > N * .56) & (np.indices((N, N))[1] < N * .37)))[..., None], out, fill(im, cov)); h = A[0]['h']
    ce = nd.binary_erosion(cov, iterations=9 if chest else 1); isl_ = (np.indices((N, N))[0] > N * .56) & (np.indices((N, N))[1] < N * .37) & ~cov & (not chest); keep = ce | isl_; out = np.where(isl_[..., None], raw, out); out = np.where(keep[..., None], out, fill(out, ce)); nr = np.where(keep[..., None], nr, 0) * (1 if not chest else np.clip(nd.distance_transform_edt(cov) / 14 - .6, 0, 1)[..., None]); gray = lambda l, sz: Image.fromarray(np.clip(np.hstack([np.asarray(Image.fromarray(np.float32(x)).resize((sz, sz), Image.BOX)) for x in l]) * 255 + .5, 0, 255).astype(np.uint8), 'L')
    save = dict(hc=(Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)), 84), hn=(gray([nr[..., 0] * .5 + .5, nr[..., 1] * .5 + .5], N), 60), hm=(gray([fill(g, cov), dark, np.clip(fill(h, cov) * 100 * 32 / 255 + .5, 0, 1)], 512), 62)); sz = 0
    for k, (im_, q) in save.items(): f = f'{OUT}/{name}_{k}.webp'; im_.save(f + '.tmp', 'WEBP', quality=q, method=6); os.replace(f + '.tmp', f); sz += os.path.getsize(f)
    return sz
def subdivide(V, T):
    """every triangle into four, new corners pushed out onto the round that the normals tell of (PN triangles)"""
    e = {}; add = []; O = len(V)
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in e: p, q = V[k[0]], V[k[1]]; m = (p + q) / 2; d = q[:3] - p[:3]; m[:3] += (np.dot(d, p[3:6]) * -p[3:6] * -1 - np.dot(d, q[3:6]) * -q[3:6] * -1) / 8 * -1 * -1; n = m[3:6]; m[3:6] = n / max(np.linalg.norm(n), 1e-9); e[k] = O + len(add); add.append(m)
        return e[k]
    out = []
    for a, b, c in T: x, y, z = mid(a, b), mid(b, c), mid(c, a); out += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
    return np.r_[V, np.array(add)], np.array(out)
def lashes(V, T, s, age):
    """two rows of lashes for each eye, grown from the very edge of the lids: they shut with them"""
    from hair import REG; e = EY[s]; out, tri = [], []; O = 0; x0, x1, y0, y1 = REG['lash']; mv = V[:, 63:66]; far_ = np.linalg.norm(mv, axis=1)
    for sx in (1, -1):
        c0 = e * [sx, 1, 1]; near_ = np.where((np.linalg.norm(V[:, :3] - c0, axis=1) < .034) & (far_ > .0015) & (V[:, 2] > e[2]))[0]
        if len(near_) < 6: print('no lids found'); continue
        q = V[near_]; m = far_[near_]; X = q[:, 0] * sx; bins = np.linspace(X.min(), X.max(), 10); edge = []  # the edge of the upper lid is what goes furthest when the eye shuts; where it lands is the lower lid
        for a, b in zip(bins, bins[1:]):
            c = np.where((X >= a - 1e-6) & (X <= b + 1e-6))[0]
            if len(c): edge.append(near_[c[m[c].argmax()]])
        edge = np.unique(edge); tr = cKDTree(V[:, :3])
        for up in (1, 0):
            w = edge if up else np.unique(tr.query(V[edge, :3] + mv[edge] * 1.0)[1]); w = w[np.argsort(V[w, 0] * sx)]; w = w[np.r_[True, np.diff(V[w, 0]) * sx > 5e-4]]; P = V[:, :3]; first = np.arange(len(V)); n = 11; xs = np.linspace(P[w[0], 0], P[w[-1], 0], n); up = int(up); q = np.stack([np.interp(xs * sx, P[w, 0] * sx, V[first[w], i]) for i in range(V.shape[1])], -1); L = (.0072 if s == 'f' else .0056) * (1 - .25 * age) * (1 if up else .5) * (.55 + .45 * np.sin(np.linspace(.25, 2.7, n))); d = unit_(np.c_[(q[:, 0] - c0[0]) * .8, np.full(n, .10 if up else -.35) * .02, np.full(n, .020)]); rows = []
            for r, t in enumerate((0, .55, 1)): z = q.copy(); z[:, :3] = q[:, :3] + d * (L * t)[:, None] + np.outer(L * t * t * (.55 if up else -.25), [0, 1, 0]); z[:, 3:6] = unit_(np.c_[d[:, 0] * .3, np.full(n, .8), d[:, 2]]); z[:, 6] = (x0 + 2 + np.linspace(0, 1, n) * (x1 - x0 - 4)) / 1024; z[:, 7] = (y0 + 2 + t * (y1 - y0 - 4)) / 1024; z[:, -1] = .8; rows.append(z)
            out.append(np.concatenate(rows)); g = np.arange(3 * n).reshape(3, n) + O; tri.append(np.stack([g[:-1, :-1], g[1:, :-1], g[:-1, 1:], g[:-1, 1:], g[1:, :-1], g[1:, 1:]], -1).reshape(-1, 3)); O += 3 * n
    return np.concatenate(out), np.concatenate(tri)
unit_ = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def head(name, C, S):
    t0 = time.time(); geo, tex, age, deep = FACES[name]; s = sexof(geo[0][0]); A = BASE[s]; geo = [(A, 0.), *geo]; a, m = load(A); mats = m['mats']; idx = a['idx'].reshape(-1, 3); uv = a['uv'].astype(float).copy(); uv[:, 1] = 1 - uv[:, 1]; uv = np.clip(uv, 0, 1); pos, nrm = a['pos'].astype(float), a['nrm'].astype(float); shapes = [k for k in a if k.startswith('m_')]; W = np.zeros((len(pos), 55)); np.add.at(W, (np.arange(len(pos))[:, None], a['si']), a['sw']); e = EY[s]
    mh = mainhead(a, mats); v = np.unique(idx[mh]); at = [uv[v, 1] * N - .5, uv[v, 0] * N - .5]; samp = lambda im: np.stack([nd.map_coordinates(im[..., i], at, order=1, mode='nearest') for i in range(im.shape[-1])], -1); w0 = geo[0][1]; tot = pos[v] * w0; tn = nrm[v] * w0
    for n, k in geo[1:]: q = samp(cached(n)[0]); own = samp(cached(A)[0]); d = q - own; ln = np.linalg.norm(d[:, :3], axis=1); earish = (abs(pos[v][:, 0]) > .060) & (pos[v][:, 2] < e[2] - .03) & (pos[v][:, 1] > e[1] - .08) & (pos[v][:, 1] < e[1] + .05); d *= np.where(earish, 1 - smooth(.005, .010, ln), 1 - smooth(.022, .032, ln))[:, None]; tot += (pos[v] + d[:, :3]) * k; tn += (nrm[v] + d[:, 3:]) * k
    shift = tot - pos[v]; new = pos.copy(); new[v] = tot; nn = nrm.copy(); nn[v] = tn / np.maximum(np.linalg.norm(tn, axis=1), 1e-6)[:, None]
    # one skull under all hair
    h = hairline(new[v], s); w = smooth(-.012, .014, h) * (1 - ((abs(new[v][:, 0]) > .066) & (h < .004))); sk = onskull(new[v], s, S, .0); new[v] = new[v] * (1 - w[:, None]) + sk * w[:, None]
    K = np.unique(np.round(pos[v], 5), axis=0, return_inverse=True)[1].ravel(); T = np.searchsorted(v, idx[mh]); fn = np.cross(new[v][T[:, 1]] - new[v][T[:, 0]], new[v][T[:, 2]] - new[v][T[:, 0]]); acc = np.zeros((K.max() + 1, 3)); [np.add.at(acc, K[T[:, k]], fn) for k in range(3)]; ng = acc[K]; ng /= np.maximum(np.linalg.norm(ng, axis=1), 1e-9)[:, None]; nn[v] = nn[v] * (1 - w[:, None]) + ng * w[:, None]; nn[v] /= np.maximum(np.linalg.norm(nn[v], axis=1), 1e-9)[:, None]
    # eyes and mouth: with the lips and lids they belong to
    r = np.where((a['tri'] == mats.index('head')) & ~np.isin(np.arange(len(idx)), mh))[0]; isl = comps(idx[r], np.c_[np.round(pos, 4), np.round(uv, 4)]); keep = []; eyes = W[:, IX['LEye']] + W[:, IX['REye']] > .5; tr = cKDTree(pos[v]); lip = v[(abs(pos[v][:, 0]) < .02) & (abs(pos[v][:, 1] - e[1] + .072) < .008) & (pos[v][:, 2] > e[2] - .02)]; dl = shift[np.searchsorted(v, lip)].mean(0) if len(lip) else np.zeros(3)
    for l in range(isl.max() + 1):
        t = r[isl == l]; q = np.unique(idx[t])
        if eyes[q].all(): keep.append(t); near_ = tr.query(pos[q].mean(0), 40)[1]; dz = np.median(shift[near_], 0)[2]; new[q, 2] += dz
        elif abs(pos[q, 0]).max() < .045 and pos[q, 1].max() < e[1] - .035 and pos[q, 1].min() > e[1] - .125 and pos[q, 2].min() > e[2] - .095: keep.append(t); new[q] += dl
    rest = idx[np.concatenate(keep)] if keep else idx[:0]; ao = occlusion(new, nn, np.r_[idx[mh], rest]); cols = np.c_[new, nn, uv, W, np.hstack([a[k] for k in shapes]), ao]; c0, up = neck(s); D = (new - c0) @ up
    def put(nm, V, T, sd, flag, texid):
        u, inv = np.unique(T.ravel(), return_inverse=True); V = V[u]; T = inv.reshape(-1, 3); P = V[:, :3]; Nn = V[:, 3:6] / np.maximum(np.linalg.norm(V[:, 3:6], axis=1), 1e-6)[:, None]; w = V[:, 8:63]; o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= np.maximum(ww.sum(1), 1e-9)[:, None]; o = np.where(ww > 0, o, 0); tg = np.zeros_like(P); X, Y, Z = T.T; e1, e2 = P[Y] - P[X], P[Z] - P[X]; d1, d2 = V[Y, 6:8] - V[X, 6:8], V[Z, 6:8] - V[X, 6:8]; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; tt = np.where((abs(r) > 1e-12)[:, None], (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * np.sign(r)[:, None], 0); hd = np.zeros(len(P))
        for q in (X, Y, Z): np.add.at(tg, q, tt); np.add.at(hd, q, np.sign(r))
        tg -= Nn * (tg * Nn).sum(1)[:, None]; ln = np.linalg.norm(tg, axis=1); alt = np.cross(Nn, [0, 1, .01]); tg = np.where(ln[:, None] > 1e-9, tg / np.maximum(ln, 1e-9)[:, None], alt / np.maximum(np.linalg.norm(alt, axis=1), 1e-6)[:, None])
        arr = {'pos': P.astype(np.float32), 'nrm': Nn.astype(np.float32), 'tan': np.c_[tg, np.where(hd < 0, -1, 1)].astype(np.float32), 'uv': V[:, 6:8].astype(np.float32), 'si': o.astype(np.uint8), 'sw': ww.astype(np.float32), 'idx': T.astype(np.uint32).ravel(), 'cut': np.where(flag[u], np.clip(128 + sd[u] / .06 * 127, 1, 255), 0).astype(np.uint8), 'ao': (np.clip(V[:, -1], 0, 1) * 255).astype(np.uint8), 'tex': texid[u].astype(np.uint8)}
        if nm == 'head': arr['shape'] = V[:, 63:-1].astype(np.float32); arr['line'] = hairline(P.astype(float), s).astype(np.float32)
        bx.write(f'{FD}/{name}_{nm}.binz', arr, {'shapes': [k[2:] for k in shapes]}, 5); info['pieces'][nm] = {'v': len(P), 't': len(T), 'y0': round(float(P[:, 1].min()), 3), 'y1': round(float(P[:, 1].max()), 3)}
    info = {'name': name, 'sex': s, 'pieces': {}, 'age': age, 'deep': deep}; V2, T2, s2 = cut(cols, [tuple(t) for t in idx[mh]], D, [-.012, 0]); V2[:, :3] = toneck(V2[:, :3], s, C); hi = s2[T2].max(1); T2 = T2[hi > -.0119]
    if name == 'player': fl = np.r_[np.zeros(len(V2)), np.ones(0)]; n0 = len(V2); V2c = np.c_[V2, s2]; V3, T3 = subdivide(V2c, T2); V2, s2, T2 = V3[:, :-1], V3[:, -1], T3; R2, r2 = subdivide(cols, rest); cols = R2; D = (cols[:, :3] - c0) @ up; rest = r2
    O = len(V2); put('head', np.r_[V2, cols], np.r_[T2, rest + O], np.r_[s2, D], np.r_[np.ones(O, bool), np.zeros(len(cols), bool)], np.ones(O + len(cols)))
    LV, LT = lashes(V2, T2, s, age); put('hair', LV, LT, np.zeros(len(LV)), np.zeros(len(LV), bool), np.full(len(LV), 4))
    hd = V2[:, :3]; fr = (abs(hd[:, 0]) < .03) & (abs(hd[:, 1] - e[1] - .05) < .02); nose = (abs(hd[:, 0]) < .008) & (abs(hd[:, 1] - (e[1] - .012)) < .014); info['fit'] = {'crown': float(hd[:, 1].max()), 'back': float(hd[:, 2].min()), 'front': float(hd[fr, 2].max()), 'side': float(np.percentile(abs(hd[(abs(hd[:, 1] - e[1]) < .02) & (abs(hd[:, 2] - e[2] + .08) < .03), 0]), 90)), 'top': float(np.percentile(abs(hd[abs(hd[:, 1] - e[1] - .05) < .015, 0]), 98)), 'nose': [e[1] - .012, float(hd[nose, 2].max())]}
    sz = picture(name, tex); json.dump(info, open(f'{FD}/{name}.json', 'w')); print(name, f'{time.time() - t0:.1f}s', sz // 1024, 'KB', info['pieces'], flush=True)
def one(n):
    if n == 'chest_f': return picture(n, [(F_ + '15', .4), (F_ + '01', .3), (F_ + '11', .3)], True)
    if n == 'chest_m': return picture(n, [(MS + '01', .4), (M_ + '08', .3), (MS + '04', .3)], True)
    head(n, canon(), skull())
if __name__ == '__main__':
    names = sys.argv[1:] or [*FACES, 'chest_f', 'chest_m']; skull()
    if len(names) == 1: one(names[0])
    else:
        from multiprocessing import Pool
        with Pool(4) as p: p.map(one, names, 1)
