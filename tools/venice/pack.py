"""City + its light -> what the browser loads. Runs after blender/venice/build.py; pack.mjs squeezes the result."""
import numpy as np, json, os, cv2, sys
H = os.path.dirname(os.path.abspath(__file__)); PL = os.environ.get('PLACE', 'venice'); B = f'{H}/../../assets-src/{PL}/build/'; OUT = f'{H}/../../public/{PL}/'; CELL = 24. if PL == 'venice' else 32.
sys.path.insert(0, H); from mesh import MATS
z = np.load(B + 'city.npz'); L = np.load(B + 'light.npz'); p, n, uv, t, m, i, hi = (z[k] for k in ('p', 'n', 'uv', 't', 'm', 'i', 'hi')); page, luv, F, area = L['page'], L['luv'], L['F'], L['area']; NV = len(p); SCALE, POW = 5., 1 / 2.4
import json as J; SUN_E = np.array(J.load(open(OUT + 'sky.json')).get('sun', [6.3, 5.55, 4.55])) / np.pi
enc = lambda a: np.clip(np.clip(a / SCALE, 0, 1) ** POW * 255 + .5, 0, 255).astype(np.uint8)
def split(T, S):       # the sky and the bounces, and how much of the sun gets there
    T, S = T.astype(np.float32), S.astype(np.float32); v = (S / SUN_E).mean(-1); return T, np.clip(v, 0, 1)
def smooth(a):
    """takes the grain out of the traced light: judged on how bright, not how much brighter, so dark corners come clean too"""
    g = np.log(np.maximum(a.mean(-1), 0) + .004).astype(np.float32); c = a / np.maximum(a.mean(-1, keepdims=True), 1e-5); c = np.stack([cv2.blur(c[..., k], (9, 9)) for k in range(3)], -1)
    for d, sc, ss in ((9, .5, 2.4), (9, .28, 3.)): g = cv2.bilateralFilter(g, d, sc, ss)
    return np.maximum(np.exp(g) - .004, 0)[..., None] * c / np.maximum(c.mean(-1, keepdims=True), 1e-5)
# corners: the average of the faces that meet there, by size
a, s = split(L['VA'], L['VS']); w = np.repeat(np.sqrt(np.maximum(area, 1e-6)), 3); ix = F.ravel(); W = np.bincount(ix, w, NV); amb = np.stack([np.bincount(ix, w * a[:, k], NV) for k in range(3)], 1) / np.maximum(W, 1e-9)[:, None]; sv = np.bincount(ix, w * s, NV) / np.maximum(W, 1e-9)
light = np.c_[enc(amb), np.clip(sv * 255 + .5, 0, 255).astype(np.uint8)]
# pages
PG = len(L['LA']); 
for k in range(PG):
    a, s = split(L['LA'][k], L['LS'][k]); a = smooth(a); im = enc(a)[..., ::-1]
    for q, f, sz in ((88, '', 2048), (80, '_low', 1024)):
        r = im if sz == 2048 else cv2.resize(im, (sz, sz), interpolation=cv2.INTER_AREA); sm = np.clip(s * 255 + .5, 0, 255).astype(np.uint8); sm = sm if sz == 2048 else cv2.resize(sm, (sz, sz), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'{OUT}lm{k}{f}.webp', r, [cv2.IMWRITE_WEBP_QUALITY, q]); cv2.imwrite(f'{OUT}sun{k}{f}.webp', sm, [cv2.IMWRITE_WEBP_QUALITY, q])
# what a lean machine can do without: thin bars, tubes, leaves, small mouldings, not windows or doors
F3 = p[i]; ar = np.linalg.norm(np.cross(F3[:, 1] - F3[:, 0], F3[:, 2] - F3[:, 0]), axis=1) / 2; big = np.isin(m[i[:, 0]], [MATS.index(k) for k in ('glass', 'shop', 'gate', 'sign', 'plaster', 'brick', 'lampglass', 'plant', 'ground', 'rock')]); hi = ((hi == 1) & ~big & (ar < .055)).astype(np.uint8); print('small faces', int(hi.sum()), 'of', len(hi))
# axes: x east, y up, z south; pieces of 24 m
P = np.c_[p[:, 0], p[:, 2], -p[:, 1]]; N = np.c_[n[:, 0], n[:, 2], -n[:, 1]]; c = P[i].mean(1); wide = np.linalg.norm(F3[:, 1] - F3[:, 0], axis=1); kl = np.where(wide > 34, 2, np.where(wide > 6.5, 1, 0)) if PL != 'venice' else np.zeros(len(i), int); cs = CELL * np.array([1., 4., 32.])[kl]; key = (np.floor(c[:, 0] / cs).astype(int) + 1000) * 4096 + np.floor(c[:, 2] / cs).astype(int) + 1000 + kl * (1 << 26); o = np.lexsort((hi, key)); i, hi, key = i[o], hi[o], key[o]
keep = None
if os.path.exists(B + 'unseen.npy') and '--all' not in sys.argv: pass
u, st = np.unique(key, return_index=True); en = np.r_[st[1:], len(i)]; V, I, C = [], [], []; vo = io = 0
u8 = lambda a: np.clip(a, 0, 255).astype(np.uint8)
for a0, a1 in zip(st, en):
    q = i[a0:a1]; vid, inv = np.unique(q, return_inverse=True); inv = inv.reshape(-1, 3); first = np.zeros(len(vid), int); pv = P[vid]; cen = np.round((pv.min(0) + pv.max(0)) / 2, 2); r = np.abs(pv - cen).max()
    sc = 500. if r < 65 else 32700 / r
    uu = uv[vid]; tr = np.floor(uu[q0 := np.arange(len(vid))] * 0); base = np.full((len(vid), 2), 1e9); np.minimum.at(base, inv.ravel(), np.repeat(uu[inv].min(1), 3, 0)); shift = np.floor(uu / 32) * 32; big = np.abs(uu).max(1) > 120
    if big.any():    # far along a street: come back by whole tiles, a face at a time
        fs = np.floor(uu[inv].min(1) / 32) * 32; sh = np.zeros((len(vid), 2)); sh[inv.ravel()] = np.repeat(fs, 3, 0); uu = uu - sh
    rec = np.zeros(len(vid), dtype=[('p', '<i2', 3), ('m', '<i2'), ('n', 'i1', 4), ('uv', '<i2', 2), ('lm', '<u2', 2), ('l', 'u1', 4), ('t', 'u1', 4)])
    rec['p'] = np.round((pv - cen) * sc); rec['m'] = m[vid]; rec['n'][:, :3] = np.round(N[vid] / np.maximum(np.linalg.norm(N[vid], axis=1, keepdims=True), 1e-6) * 127); rec['n'][:, 3] = page[vid]; rec['uv'] = np.clip(np.round(uu * 256), -32767, 32767); rec['lm'] = np.round(luv[vid] * 65535); rec['l'] = light[vid]
    tt = t[vid]; rec['t'] = u8(np.c_[tt[:, :3], tt[:, 3] * 255 + .5]); lo = int((hi[a0:a1] == 0).sum()); V.append(rec); I.append(inv.astype(np.uint32)); C.append(dict(c=[round(float(x), 2) for x in cen], s=float(1 / sc), v=[vo, len(vid)], i=[io, len(q) * 3, lo * 3], b=[round(float(x), 2) for x in (*pv.min(0), *pv.max(0))])); vo += len(vid); io += len(q) * 3
np.concatenate(V).tofile(B + 'city.v'); np.concatenate([a.ravel() for a in I]).astype(np.uint32).tofile(B + 'city.i')
json.dump(dict(chunks=C, nv=vo, ni=io, mats=MATS, pages=PG, scale=SCALE, pow=POW, sun=[float(L['sund'][0]), float(L['sund'][2]), -float(L['sund'][1])], sunE=SUN_E.tolist()), open(OUT + 'city.json', 'w'), separators=(',', ':'))
w = z['wv']; np.r_[np.array([len(w), z['wt'].size], np.uint32).view(np.float32), np.c_[w[:, 0], -w[:, 1]].astype(np.float32).ravel()].tofile(B + 'water.f'); z['wt'].astype(np.uint32).tofile(B + 'water.i')
if 'PA' in L.files:      # probes along the line: every metre, three across; six ways of looking (+x -x up down south north), then the sun
    a = L['PA'].astype(np.float32); s = split(L['PA'], L['PS'])[1][:, :, 6]; np.concatenate([enc(a[:, :, :6]).reshape(len(a), 3, 18), np.clip(s * 255, 0, 255).astype(np.uint8)[..., None]], -1).tofile(OUT + 'probes.bin')
# surfaces
if '--tex' in sys.argv:
    T = f'{H}/../../assets-src/{PL}/surf'
    if PL == 'venice': from atlas import OUT as T
    names = ['plaster', 'worn', 'brick', 'istrian', 'masegni', 'roof', 'planks', 'ply', 'paint', 'gate', 'rust', 'algae', 'cloth', '_shopA', '_shopB', '_signs', '_race', '_clock', 'plantsA', 'plantsB']
    if PL != 'venice': names = ['sand', 'dirt', 'gravel', 'sandstone', 'cliff', 'rough', 'planks', 'ply', 'paint', 'rockA', 'rockB', 'rockC', 'cloth', '_race', 'plantsA', 'plantsB']
    for nme in names:
        for k in 'cn':
            f = f'{T}/{nme}_{k}.png' if nme[0] != '_' else f'{T}/{nme}.png'
            if nme[0] == '_' and k == 'n': continue
            im = cv2.imread(f, cv2.IMREAD_UNCHANGED if nme[:6] == 'plants' else 1)
            for sz, d in ((1024, ''), (512, 'low/')): os.makedirs(f'{OUT}t/{d}', exist_ok=True); cv2.imwrite(f'{OUT}t/{d}{nme.strip("_")}_{k}.webp', im if sz == 1024 else cv2.resize(im, (sz, sz), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82 if k == 'c' else 86])
print('verts', vo, 'tris', io // 3, 'chunks', len(C))
