"""Step 2: raw avatars -> pieces (head, hair cards, top, legs, feet, hat, kit) and textures.
   python build.py [names...]   writes assets-src/biscayne/people/piece/<avatar>_<piece>.binz (+ piece/<avatar>.json) and public/biscayne/people/t/<avatar>_{b,h}{c,n,m}.webp, _k (hair), _x (hat/kit)
   Colour is a normal webp; normal map x|y lie side by side in one grey picture (colour pictures halve the chroma, which ruins normals); masks too: gloss | skin | dye."""
import os, sys, json, time
from isl import *; from roster import *
from PIL import Image; from scipy import ndimage as nd
OUT = ROOT + '/public/biscayne/people/t'; PC = SRC + '/piece'; os.makedirs(OUT, exist_ok=True); os.makedirs(PC, exist_ok=True)
TEX = 1024; Q = dict(c=80, n=44, m=48, k=72)
leg = [i for i, b in enumerate(BONES) if any(k in b for k in ('Thigh', 'Calf', 'Foot', 'Toe'))]; ARM = [i for i, b in enumerate(BONES) if any(k in b for k in ('UpperArm', 'Forearm', 'Hand', 'Finger'))]; HAND = [i for i, b in enumerate(BONES) if 'Hand' in b or 'Finger' in b]
SK = {s: json.load(open(f'{SRC}/raw/skel_{s}.json'))['bind'] for s in 'fm'}
sexof = lambda n: 'f' if 'Female' in n else 'm'
def neck(s):  # the plane where heads come off: a point and the way up along the neck
    a, b = np.array(SK[s][IX['Neck']]['p']), np.array(SK[s][IX['Head']]['p']); d = (b - a) / np.linalg.norm(b - a); return a + d * (.026 if s == 'm' else .024), d
def srgb2lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def lab(rgb):  # linear rgb -> CIE Lab
    X = rgb @ np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]).T / np.array([.9505, 1, 1.089]); f = np.where(X > .008856, np.cbrt(np.maximum(X, 1e-9)), 7.787 * X + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def pic(n, kind):
    d = f'{SRC}/avatars/{n}'; f = [x for x in os.listdir(d) if x.endswith(f'_{kind}.png')]; return Image.open(f'{d}/{f[0]}') if f else None
def fill(img, cov):  # spread the edge colours over the empty parts, so that small mips do not turn black
    i = nd.distance_transform_edt(~cov, return_distances=False, return_indices=True); return img[tuple(i)]
def raster(uv, tri, vals, size):
    """vals (per vertex, k columns) spread over the texture; returns picture and coverage"""
    k = vals.shape[1]; im = np.zeros((size, size, k), np.float32); cov = np.zeros((size, size), bool); P = uv * size - .5
    for t in tri:
        a, b, c = P[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - .5).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + .5).astype(int); x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0: continue
        d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); u = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / d; v = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / d; e = .6 / np.sqrt(abs(d)); m = (u > -e) & (v > -e) & (u + v < 1 + e)
        if m.any(): im[Y[m], X[m]] = (1 - u[m] - v[m])[:, None] * vals[t[0]] + u[m][:, None] * vals[t[1]] + v[m][:, None] * vals[t[2]]; cov[Y[m], X[m]] = True
    return im, cov
def cut(V, T, s, planes):
    """split triangles along s = plane, so that every triangle lies on one side. V: columns of vertex data (floats), s: distance per vertex"""
    for pl in planes:
        out = []; new = {}; V = list(V); s = list(s)
        def mid(i, j):
            k = (min(i, j), max(i, j))
            if k not in new: a, b = k; t = (pl - s[a]) / (s[b] - s[a]); new[k] = len(V); V.append(V[a] * (1 - t) + V[b] * t); s.append(pl)
            return new[k]
        for t in T:
            d = [s[i] - pl for i in t]; up = [x > 1e-6 for x in d]; dn = [x < -1e-6 for x in d]
            if not (any(up) and any(dn)): out.append(t); continue
            r = []
            for k in range(3):
                i, j = t[k], t[(k + 1) % 3]; r.append(i)
                if (d[k] > 1e-6 and d[(k + 1) % 3] < -1e-6) or (d[k] < -1e-6 and d[(k + 1) % 3] > 1e-6): r.append(mid(i, j))
            for side in (1, -1):
                p = [i for i in r if (s[i] - pl) * side > -1e-6]
                for k in range(1, len(p) - 1): out.append((p[0], p[k], p[k + 1]))
        T = np.array(out); V = np.array(V); s = np.array(s)
    return V, T, s
# ---- necks: every head and every top meet on one common surface, the mean of all necks: radius by angle and height
BAND = .045
def neckpolar(p, s): c, d = neck(s); e1 = np.array([1., 0, 0]); e2 = np.cross(d, e1); q = p - c; return q @ d, np.arctan2(q @ e1, q @ e2), np.hypot(q @ e1, q @ e2)
def mainhead(a, mats):  # triangles of the face-and-neck island
    idx, tri = a['idx'].reshape(-1, 3), a['tri']; h = np.where(tri == mats.index('head'))[0]; l = comps(idx[h], np.c_[np.round(a['pos'], 4), np.round(a['uv'], 4)]); return h[l == np.bincount(l).argmax()]
def canon():
    f = SRC + '/neck.npz'
    if os.path.exists(f): z = np.load(f); return {s: z[s] for s in 'fm'}
    r = {}
    for s in 'fm':
        acc = []
        for n in sorted(set(HEADS + TOPS)):
            if sexof(n) != s: continue
            a, m = load(n); t = a['idx'].reshape(-1, 3)[mainhead(a, m['mats'])]; bc = np.array([(i, j, 1 - i - j) for i in np.linspace(0, 1, 7) for j in np.linspace(0, 1, 7) if i + j <= 1.001]); p = (a['pos'][t][:, None] * bc[None, :, :, None]).sum(2).reshape(-1, 3); h, th, R = neckpolar(p, s); k = (abs(h) < .05) & (R < .105); g = np.full((21, 72), np.nan); hi, ti = np.clip(((h[k] + .05) / .005).round().astype(int), 0, 20), ((th[k] + np.pi) / (2 * np.pi) * 72).astype(int) % 72
            su, ct = np.zeros((21, 72)), np.zeros((21, 72)); np.add.at(su, (hi, ti), R[k]); np.add.at(ct, (hi, ti), 1); g = np.where(ct > 0, su / np.maximum(ct, 1), np.nan); acc.append(g)
        g = np.nanmedian(np.array(acc), 0); bad = np.isnan(g); i = nd.distance_transform_edt(np.tile(bad, (1, 3)), return_distances=False, return_indices=True); g = np.tile(g, (1, 3))[tuple(i)]; g = nd.gaussian_filter(g, (1.2, 1.5))[:, 72:144]; g = (g + g[:, (71 - np.arange(72)) % 72]) / 2; r[s] = g; print('neck', s, 'radius', g[10].min().round(3), g[10].max().round(3))
    np.savez(f, **r); return r
def toneck(p, s, C):
    h, th, R = neckpolar(p, s); g = C[s]; v = nd.map_coordinates(np.tile(g, (1, 3)), [np.clip((h + .05) / .005, 0, 20), (th + np.pi) / (2 * np.pi) * 72 - .5 + 72], order=1, mode='nearest'); k = np.clip((.038 - abs(h)) / .024, 0, 1); k = k * k * (3 - 2 * k) * (R < .11); c, d = neck(s); q = p - c; ax = (q @ d)[:, None] * d; rad = q - ax; return c + ax + rad * (1 + k * (v / np.maximum(R, 1e-4) - 1))[:, None]
# ---- vertex light: how much of the sky each corner sees (skin folds, under the chin, inside sleeves)
def occlusion(P, N, T):
    from scipy.spatial import cKDTree
    c = P[T].mean(1); nn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); A = np.linalg.norm(nn, axis=1) / 2; nn /= np.maximum(A * 2, 1e-12)[:, None]; tr = cKDTree(c); out = np.ones(len(P))
    for i, l in enumerate(tr.query_ball_point(P + N * .004, .28)):  # discs instead of rays (Bunnell): smooth and quick
        l = np.array(l, int)
        if not len(l): continue
        v = c[l] - P[i] - N[i] * .004; d2 = (v * v).sum(1) + 1e-7; v /= np.sqrt(d2)[:, None]; e = np.clip((v * N[i]).sum(1), 0, 1) * np.clip(-(v * nn[l]).sum(1) * 1.0, 0, 1) * (1 - 1 / np.sqrt(1 + A[l] / np.pi / d2)); out[i] = max(0, 1 - e.sum() * 1.25)
    return out
def skinmodel(L, seed):
    x = L[seed]; m = np.median(x, 0); k = np.linalg.norm((x - m) / [18, 7, 8], axis=1) < 1.3; x = x[k]; return x.mean(0), np.maximum(x.std(0), [7, 2.4, 2.8])
SKINPARTS = json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/skinparts.json'))
def build(n, C):
    t0 = time.time(); s = sexof(n); a, m = load(n); mats = m['mats']; pos, nrm, uv, si, sw = a['pos'].astype(float), a['nrm'].astype(float), a['uv'].astype(float).copy(), a['si'], a['sw']; uv[:, 1] = 1 - uv[:, 1]; uv = np.clip(uv, 0, 1); idx = a['idx'].reshape(-1, 3); tri = a['tri']; shapes = [k for k in a if k.startswith('m_')]; info = {'name': n, 'sex': s, 'pieces': {}}
    W = np.zeros((len(pos), 55)); np.add.at(W, (np.arange(len(pos))[:, None], si), sw); W[:, 0] *= (W.sum(1) < .5) | (W[:, 0] > .3)
    isl = comps(a['idx'], np.c_[np.round(pos, 4), np.round(uv, 4)]); piece = np.empty(len(idx), object); mh = mainhead(a, mats)
    for l in range(isl.max() + 1):
        t = np.where(isl == l)[0]; v = np.unique(idx[t]); w = W[v].sum(0); L = w[leg].sum() / max(w[1:].sum(), 1e-9); mt = mats[tri[t[0]]]
        piece[t] = 'hair' if mt == 'opacity' else 'head' if mt == 'head' else 'hat' if mt in ('helmet', 'hat') else 'kit' if mt in ('equipment', 'tools', 'pistol') else 'feet' if L > .9 and pos[v, 1].max() < .21 else 'legs' if L > .5 else 'top'
    # ---------- textures
    def tex(kind, mat):
        c, nn, sp = pic(n, kind + '_color'), pic(n, kind + '_normal'), pic(n, kind + '_specular'); T = idx[tri == mats.index(mat)]; at, cov = raster(uv, T, np.c_[pos, W[:, leg].sum(1), W[:, HAND].sum(1), W[:, ARM].sum(1), W[:, IX['Head']] + W[:, IX['LEye']] + W[:, IX['REye']]], TEX)
        col = np.asarray(c.convert('RGB').resize((TEX, TEX), Image.LANCZOS), np.float32) / 255; nr = np.asarray(nn.convert('RGB').resize((TEX, TEX), Image.LANCZOS), np.float32) / 255; g = np.asarray(sp.convert('L').resize((TEX, TEX), Image.LANCZOS), np.float32) / 255; return fill(col, cov), fill(nr, cov), fill(g, cov), at, cov
    save = {}; gray = lambda l, sz: Image.fromarray(np.clip(np.hstack([np.asarray(Image.fromarray(np.float32(x)).resize((sz, sz), Image.BOX)) for x in l]) * 255 + .5, 0, 255).astype(np.uint8), 'L')
    hc, hn, hg, hat_, hcov = tex('head', 'head'); hl = srgb2lin(hc); hL = lab(hl); eye = np.array(SK[s][IX['LEye']]['p']); hx, hy, hz = hat_[..., 0], hat_[..., 1], hat_[..., 2]
    if True:
        faceisl, fc = raster(uv, idx[mh], pos, TEX); cheek = fc & (abs(abs(hx) - .038) < .012) & (abs(hy - (eye[1] - .035)) < .012) & (hz > eye[2] - .03); fore = fc & (abs(hx) < .03) & (abs(hy - (eye[1] + .035)) < .008) & (hz > eye[2] - .02); nk = fc & (hy < eye[1] - .13) & (hz > eye[2] - .09); sm, ss = skinmodel(hL, cheek | fore)
        top = (hy > eye[1] + .075) | ((hz < eye[2] - .15) & (hy > eye[1] - .03)); hr = np.median(hL[hcov & top], 0); hs = np.maximum(hL[hcov & top].std(0), [6, 3, 4]); d1 = (((hL - sm) / ss / [1.6, 1.5, 1.5]) ** 2).sum(-1); d2 = (((hL - hr) / hs) ** 2).sum(-1); bald = np.linalg.norm((hr - sm) / [22, 9, 10]) < .9
        # hair: like the crown's colour rather than the cheek's; or simply much darker than skin (brows, beard); never the middle of the face unless dark
        dark = np.clip((sm[0] * .62 - hL[..., 0]) / (sm[0] * .2), 0, 1) * np.clip(1.4 - np.clip(hL[..., 1] - sm[1] - 5, 0, 99) / 8, 0, 1); inface = fc & (hz > eye[2] - .055) & (hy < eye[1] + .042) & (abs(hx) < .062); like = 1 / (1 + np.exp(np.clip((d2 - d1) * .7, -30, 30))); hair = np.where(inface, dark, np.maximum(like, dark)); hair = np.where(hy < eye[1] - .11, np.where(hz > eye[2] - .1, dark * (.6 if s == 'm' else 0), hair), hair)
        if bald: hair = dark
        else: hair = np.where(fc & ((hz < eye[2] - .135) if s == 'f' else (hz < eye[2] - .145)) & (hy > eye[1] - (.09 if s == 'f' else .02)), 1, hair)  # the back of the head is hair whatever its colour
        ear = (abs(hx) > .062) & (hy < eye[1] + .03) & (hy > eye[1] - .05) & (hz > eye[2] - .13) & fc; hair = np.where(ear & (d1 < 14), 0, hair); other = hcov & ~fc  # other islands: hair pieces, eyes, teeth
        eyeuv = np.zeros_like(fc); v_eye = W[:, IX['LEye']] + W[:, IX['REye']] > .5; ei, ec = raster(uv, idx[(tri == mats.index('head')) & v_eye[idx].all(1)], pos, TEX); inner = np.zeros_like(fc); mouth = (tri == mats.index('head')) & ~np.isin(np.arange(len(tri)), mh) & (pos[idx][:, :, 2].min(1) > eye[2] - .09) & (pos[idx][:, :, 1].max(1) < eye[1] - .035) & (abs(pos[idx][:, :, 0]).max(1) < .045); mi, mc = raster(uv, idx[mouth], pos, TEX)
        hair = np.where(other & ~ec & ~mc, np.clip(1.35 - d1 / 9 if False else np.ones_like(hair), 0, 1), hair); hair[ec | mc] = 0; hair = fill(hair.astype(np.float32), hcov); hair = nd.gaussian_filter(nd.median_filter(hair, 3), .8); hair = fill(hair, hcov); skin = np.clip(1 - hair, 0, 1); skin[(ec | mc) & ~fc] = 0  # (masks are spread over the empty parts first, or the blur would draw a line along every seam)
        w = (hair > .8) & hcov & (other | top); info['hair'] = hl[w].mean(0).round(4).tolist() if w.sum() > 500 and not bald else None; info['bald'] = bool(bald); info['skin'] = np.median(hl[cheek | fore], 0).round(4).tolist(); info['neck'] = np.median(hl[nk & (skin > .7)], 0).round(4).tolist() if (nk & (skin > .7)).sum() > 200 else info['skin']
        if n != 'Sports_Female_01':  # hair tips and straps painted on the chest would show up under another head: skin over them
            cc, up_ = neck(s); D_ = (hat_[..., :3] - cc) @ up_; lim = .012 if s == 'f' else -.012; sm0 = nd.gaussian_filter(hL[..., 0], 9); fine_ = (abs(hL[..., 0] - sm0) > 3.2) | (abs(hL[..., 1] - nd.gaussian_filter(hL[..., 1], 9)) > 3.5); bad = nd.binary_dilation(fc & (D_ < -.03) & fine_, iterations=3) & fc & (D_ < -.024) if s == 'f' else np.zeros_like(fc); bad |= nd.binary_dilation(fc & (D_ < lim - .004) & (hair > .12), iterations=4) & fc & (D_ < lim); keepc = fc & ~bad; 
            if bad.any():
                sm_ = np.stack([nd.gaussian_filter(np.where(keepc, hc[..., i], 0), 14) / np.maximum(nd.gaussian_filter(keepc.astype(np.float32), 14), 1e-3) for i in range(3)], -1); far_ = fill(hc, keepc); w_ = nd.gaussian_filter(bad.astype(np.float32), 2)[..., None]; hc = hc * (1 - w_) + np.where(nd.gaussian_filter(keepc.astype(np.float32), 14)[..., None] > .02, sm_, far_) * w_; hn = hn * (1 - w_) + np.array([.5, .5, 1.]) * w_; skin = np.where(bad, 1, skin); hair = np.where(bad, 0, hair)
        if n in HEADS or n in TOPS: save['hc'], save['hn'], save['hm'] = Image.fromarray((hc * 255 + .5).astype(np.uint8)), gray([hn[..., 0], hn[..., 1]], TEX), gray([hg, skin, hair], 512)
    if n in TOPS:
        c, nr, g, at, cov = tex('body', 'body'); lin = srgb2lin(c); L = lab(lin); hand = cov & (at[..., 4] > .8); sm2, ss2 = skinmodel(L, hand); d = np.sqrt((((L - sm2) / ss2 / [2.2, 1.6, 1.6]) ** 2).sum(-1)); sk = np.clip((2.6 - d) / 1.0, 0, 1); y, x = at[..., 1], abs(at[..., 0]); parts = SKINPARTS.get(n, {}); Lg, Ar = at[..., 3], at[..., 5]
        ok = at[..., 4] > .6  # hands always may be skin; the rest as the table says: 'arm': bare up to |x|, 'chest': skin above y, 'leg': [y0, y1] bare, 'foot', 'all'
        if parts.get('arm'): ok |= (Ar > .5) & (x > parts['arm'])
        if parts.get('chest'): ok |= (Ar < .6) & (y > parts['chest'])
        if parts.get('leg'): ok |= (Lg > .4) & (y > parts['leg'][0]) & (y < parts['leg'][1])
        if parts.get('foot'): ok |= (Lg > .5) & (y < .16)
        if parts.get('all'): ok |= True
        sk = np.where(at[..., 4] > .985, np.maximum(sk, .0 if parts.get('gloves') else (d < 6) * 1.), sk) * ok; sk = fill(nd.gaussian_filter(nd.median_filter(fill(sk.astype(np.float32), cov), 5), .9), cov); dye = np.zeros_like(sk); im2, _ = raster(uv, idx[np.isin(piece, ['legs'])], np.ones((len(pos), 1)), TEX); ft, _ = raster(uv, idx[piece == 'feet'], np.ones((len(pos), 1)), TEX)
        for nm, z in (('top', cov & (im2[..., 0] < .5) & (ft[..., 0] < .5)), ('legs', cov & (im2[..., 0] > .5)), ('feet', cov & (ft[..., 0] > .5))):
            q = z & (sk < .2)
            if q.sum() < 400: info[nm] = None; continue
            ab = L[q]; h, e = np.histogramdd(ab[:, 1:], bins=[np.arange(-60, 80, 5), np.arange(-70, 90, 5)]); h = nd.gaussian_filter(h, 1); i = np.unravel_index(h.argmax(), h.shape); cen = np.array([e[0][i[0]] + 2.5, e[1][i[1]] + 2.5]); near = np.linalg.norm(ab[:, 1:] - cen, axis=1) < 11; Lm = np.median(ab[near, 0]); tol = max(15, 1.5 * ab[near, 0].std() + 8); r = np.exp(-(np.maximum(np.linalg.norm(L[..., 1:] - cen, axis=-1) - 9, 0) / 7) ** 2) * np.exp(-(np.maximum(abs(L[..., 0] - Lm) - tol * 1.3, 0) / 10) ** 2); dye = np.where(z, r * (1 - sk), dye); w = q & (r > .5); info[nm] = {'col': lin[w].mean(0).round(4).tolist(), 'share': round(float(w.sum() / q.sum()), 2)}
        dye = fill(nd.gaussian_filter(fill(dye.astype(np.float32), cov), .8), cov); bare = cov & (sk > .7) & (at[..., 4] < .3); bare = bare if bare.sum() > 3000 else hand & (sk > .6); info['hand'] = np.median(lin[bare], 0).round(4).tolist() if bare.sum() > 100 else info['skin']; save['bc'], save['bn'], save['bm'] = Image.fromarray((c * 255 + .5).astype(np.uint8)), gray([nr[..., 0], nr[..., 1]], TEX), gray([g, fill(sk, cov), fill(dye, cov)], 512)
        dbg = c * .55 + .45 * np.stack([sk, dye, 0 * sk], -1); info['_dbg'] = 1; Image.fromarray((np.clip(dbg, 0, 1) * 255).astype(np.uint8)).resize((512, 512)).save(f'{PC}/{n}_dbgb.jpg')
    Image.fromarray((np.clip(hc * .55 + .45 * np.stack([skin, 0 * skin, hair], -1), 0, 1) * 255).astype(np.uint8)).resize((512, 512)).save(f'{PC}/{n}_dbgh.jpg')
    if 'opacity' in mats and n in HEADS:
        o = pic(n, 'opacity_color').convert('RGBA'); h = np.asarray(o, np.float32) / 255; al = h[..., 3]; rgb = fill(h[..., :3], al > .35); K = 1024 if n in ('Female_Party_01', 'Female_Party_02', 'Sports_Male_03') else 768; r8 = np.asarray(Image.fromarray((rgb * 255 + .5).astype(np.uint8)).resize((K, K), Image.LANCZOS)); a8 = np.asarray(Image.fromarray((al * 255).astype(np.uint8)).resize((K, K), Image.LANCZOS)); save['k'] = Image.fromarray(r8); save['ka'] = Image.fromarray(a8); big = al > .8; info['cards'] = srgb2lin(h[big][:, :3]).mean(0).round(4).tolist()
    for kind, mt in (('x', next((x for x in mats if x in ('helmet', 'hat', 'equipment')), None)),):
        if mt and n in TOPS: c, nr, g, at, cov = tex(mt, mt); save['xc'], save['xn'], save['xm'] = Image.fromarray((c * 255 + .5).astype(np.uint8)).resize((512, 512), Image.LANCZOS), gray([nr[..., 0], nr[..., 1]], 512), gray([g, 0 * g, 0 * g + (mt == 'helmet')], 256)
    size = 0
    for k, im in save.items(): f = f'{OUT}/{n}_{k}.webp'; im.save(f + '.tmp', 'WEBP', alpha_quality=60, quality=(30 if k == 'ka' else Q[k[-1] if k not in ('k', 'ka') else 'k']) - (14 if k in ('hc', 'hn') and n not in HEADS else 0), method=6); os.replace(f + '.tmp', f); size += os.path.getsize(f)
    # ---------- pieces
    c0, up = neck(s); cols = np.c_[pos, nrm, uv, W] ; sh = np.hstack([a[k] for k in shapes]); cols = np.c_[cols, sh]; D = (pos - c0) @ up; hv = nd.map_coordinates(skin, [uv[:, 1] * TEX, uv[:, 0] * TEX], order=1, mode='nearest')
    ao = occlusion(pos, nrm, idx[~np.isin(piece, ['hair', 'hat', 'kit'])]); cols = np.c_[cols, ao]
    ismain = np.zeros(len(idx), bool); ismain[mh] = True
    # loose bits of chest and shoulder in the head's picture go with the top, or they would follow the head to other bodies
    d1v = nd.map_coordinates(d1, [uv[:, 1] * TEX, uv[:, 0] * TEX], order=1, mode='nearest'); chest = np.zeros(len(idx), bool)
    for l in np.unique(isl[(piece == 'head') & ~ismain]):
        t = np.where(isl == l)[0]; v = np.unique(idx[t])
        if D[v].mean() < -.015 and W[v, IX['Head']].mean() < .5 and (n == 'Sports_Female_01' or np.median(d1v[v]) < 16): chest[t] = True; piece[t] = 'chest'
    def put(name, V, T, sd, flag, texid):
        u, inv = np.unique(T.ravel(), return_inverse=True); V = V[u]; T = inv.reshape(-1, 3); P = V[:, :3]; N = V[:, 3:6]; N = N / np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None]; w = V[:, 8:63]; o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= np.maximum(ww.sum(1), 1e-9)[:, None]; o = np.where(ww > 0, o, 0)
        # tangents from the texture's u direction
        tg = np.zeros_like(P); A = T[:, 0]; B = T[:, 1]; Cc = T[:, 2]; e1, e2 = P[B] - P[A], P[Cc] - P[A]; d1, d2 = V[B, 6:8] - V[A, 6:8], V[Cc, 6:8] - V[A, 6:8]; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; ok = abs(r) > 1e-12; tt = np.where(ok[:, None], (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * np.sign(r)[:, None], 0); hand_ = np.zeros(len(P))
        for q in (A, B, Cc): np.add.at(tg, q, tt); np.add.at(hand_, q, np.sign(r))
        tg -= N * (tg * N).sum(1)[:, None]; ln = np.linalg.norm(tg, axis=1); alt = np.cross(N, [0, 1, .01]); tg = np.where(ln[:, None] > 1e-9, tg / np.maximum(ln, 1e-9)[:, None], alt / np.maximum(np.linalg.norm(alt, axis=1), 1e-6)[:, None])
        arr = {'pos': P.astype(np.float32), 'nrm': N.astype(np.float32), 'tan': np.c_[tg, np.where(hand_ < 0, -1, 1)].astype(np.float32), 'uv': V[:, 6:8].astype(np.float32), 'si': o.astype(np.uint8), 'sw': ww.astype(np.float32), 'idx': T.astype(np.uint32).ravel(), 'cut': np.where(flag[u], np.clip(128 + sd[u] / .06 * 127, 1, 255), 0).astype(np.uint8), 'ao': (np.clip(V[:, -1], 0, 1) * 255).astype(np.uint8), 'tex': texid[u].astype(np.uint8)}
        if name == 'head': arr['shape'] = V[:, 63:-1].astype(np.float32)
        bx.write(f'{PC}/{n}_{name}.binz', arr, {'shapes': [k[2:] for k in shapes]}, 5); info['pieces'][name] = {'v': len(P), 't': len(T), 'y0': round(float(P[:, 1].min()), 3), 'y1': round(float(P[:, 1].max()), 3)}
    T = idx[mh]; V2, T2, s2 = cut(cols, [tuple(t) for t in T], D, [-.012, 0, .012]); hv2 = nd.map_coordinates(skin, [V2[:, 7] * TEX, V2[:, 6] * TEX], order=1, mode='nearest'); isk = (hv2[T2].mean(1) > .4); lo, hi = s2[T2].min(1), s2[T2].max(1); far = np.hypot(*(V2[T2].mean(1)[:, [0, 2]] - c0[[0, 2]]).T) > .16; V2[:, :3] = toneck(V2[:, :3], s, C)
    # below the cut only hair that hangs from the head stays with it; painted necklaces and strings belong to the chest
    hang = ~isk & (V2[T2][:, :, 8 + IX['Head']].mean(1) > .5); H = (hi > -.0119) | hang; Tp = (lo < .0119) & ~hang
    if n in HEADS:  # hair that hangs below the cut stays with the head: its corners are doubled and carry no cut
        r = idx[(piece == 'head') & ~ismain]; low = hang & (lo < .0119); O = len(V2); T3 = np.r_[T2[H & ~low], T2[H & low] + O, r + 2 * O]; put('head', np.r_[V2, V2, cols], T3, np.r_[s2, s2, D], np.r_[np.ones(O, bool), np.zeros(O + len(cols), bool)], np.ones(2 * O + len(cols)))
    if n in TOPS:
        b = idx[piece == 'top']; k = idx[piece == 'kit'] if n != 'Construction_Male_03' else idx[:0]; O = len(V2); put('top', np.r_[V2, cols, cols, cols], np.r_[T2[Tp], idx[chest] + O + 2 * len(cols), b + O, k + O + len(cols)], np.r_[s2, D, D, D], np.r_[np.ones(O, bool), np.zeros(2 * len(cols), bool), np.ones(len(cols), bool)], np.r_[np.ones(O), np.zeros(len(cols)), np.full(len(cols), 2), np.ones(len(cols))]); z = np.zeros(len(cols), bool)
        for nm in ('legs', 'feet'):
            if (piece == nm).any(): put(nm, cols, idx[piece == nm], D, z, np.zeros(len(cols)))
        if (piece == 'hat').any(): put('hat', cols, idx[piece == 'hat'], D, z, np.full(len(cols), 2))
    if n in HEADS and (piece == 'hair').any():
        # lashes and brows are the small cards near the eyes: they keep their own colour
        hp = idx[piece == 'hair']; l = comps(hp.ravel(), np.round(pos, 4)); lash = np.zeros(len(cols), bool)
        for q in range(l.max() + 1):
            v = np.unique(hp[l == q])
            if pos[v, 1].min() > eye[1] - .03 and pos[v, 1].max() < eye[1] + .03 and np.ptp(pos[v, 0]) < .05 and pos[v, 2].min() > eye[2] - .02: lash[v] = True
        put('hair', cols, hp, D, np.zeros(len(cols), bool), np.where(lash, 4, 3))
    hd = pos[idx[mh]].reshape(-1, 3); sk_ = hd[hd[:, 1] > eye[1] + .02]; allh = pos[np.unique(idx[piece == 'head'])]; e = allh[(abs(allh[:, 1] - eye[1]) < .012) & (allh[:, 2] > eye[2] - .1)]; nose = hd[(abs(hd[:, 0]) < .006) & (abs(hd[:, 1] - (eye[1] - .012)) < .012)]
    pc = lambda P, k, q, d: float(np.percentile(P[k], q)) if k.any() else d  # (long fringes hide some of these spots)
    info['fit'] = {'crown': float(sk_[:, 1].max()), 'back': float(sk_[:, 2].min()), 'front': pc(hd[:, 2], (abs(hd[:, 0]) < .03) & (abs(hd[:, 1] - eye[1] - .05) < .02), 100, eye[2] + .02), 'side': pc(abs(hd[:, 0]), (abs(hd[:, 1] - eye[1]) < .02) & (abs(hd[:, 2] - eye[2] + .08) < .03), 90, .075), 'top': pc(abs(hd[:, 0]), abs(hd[:, 1] - eye[1] - .05) < .015, 98, .075), 'nose': [eye[1] - .012, pc(hd[:, 2], (abs(hd[:, 0]) < .008) & (abs(hd[:, 1] - (eye[1] - .012)) < .014), 100, eye[2] + .015)]}
    json.dump(info, open(f'{PC}/{n}.json', 'w')); print(n, f'{time.time() - t0:.1f}s', f'{size // 1024} KB', {k: (v['t'], v['y0'], v['y1']) for k, v in info['pieces'].items()}, 'bald' if bald else '', flush=True)
if __name__ == '__main__':
    C = canon()
    for n in sys.argv[1:] or sorted(set(HEADS + TOPS)): build(n, C)
