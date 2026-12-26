"""What every car goes through after its faces are sorted: simplify by one geometric error everywhere, shade (AO) by ray casting, pack as BX.
A face soup S = dict(P (n,3,3) f32, N, mat (n,) u8, col (n,3,4) 0..1 (sRGB colour + roughness), uv (n,3,2), part (n,) u8)."""
import sys, os, numpy as np, meshoptimizer as mo
from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
import ctypes as _c; from meshoptimizer import simplifier as _ms
_f = _ms.lib.meshopt_simplifyWithAttributes; _p = _c.c_void_p; _f.restype = _c.c_size_t; _f.argtypes = [_c.POINTER(_c.c_uint), _c.POINTER(_c.c_uint), _c.c_size_t, _c.POINTER(_c.c_float), _c.c_size_t, _c.c_size_t, _c.POINTER(_c.c_float), _c.c_size_t, _c.POINTER(_c.c_float), _c.c_size_t, _c.POINTER(_c.c_ubyte), _c.c_size_t, _c.c_float, _c.c_uint, _c.POINTER(_c.c_float)]  # (the package forgets to say)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); import bx
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..')); SRC = ROOT + '/assets-src/biscayne/cars'; OUT = ROOT + '/public/biscayne/cars'
# the order is known to src/biscayne/cars/mats.ts: add at the end only
MATS = 'paint paint2 glass clear chrome satin dark gloss plastic rubber tyre rim disc caliper carbon leather suede reflector low high drl brake tail left right reverse plate gen genm tex grille cloth screen sirenR sirenB skin mirror redglass amber under texpaint glow stitch rim2 lens decal rev icon'.split(); M = {k: i for i, k in enumerate(MATS)}
GLASS = {M['glass'], M['clear'], M['redglass'], M['amber']}
def soup(P, N, mat, col=(.5, .5, .5, .5), uv=None, part=0):
    n = len(P); c = np.empty((n, 3, 4), np.float32); c[:] = col; m = np.empty(n, np.uint8); m[:] = mat; p = np.empty(n, np.uint8); p[:] = part
    return dict(P=np.asarray(P, np.float32), N=np.asarray(N, np.float32), ao=np.ones((n, 3, 1), np.float32), mat=m, col=c, uv=np.zeros((n, 3, 2), np.float32) if uv is None else np.asarray(uv, np.float32), part=p)
def join(L): return {k: np.concatenate([s[k] for s in L]) for k in L[0]}
def take(s, k): return {a: v[k] for a, v in s.items()}
def mirrored(s): r = {k: v.copy() for k, v in s.items()}; r['P'][..., 0] *= -1; r['N'][..., 0] *= -1; return {k: (v[:, ::-1] if v.ndim == 3 else v) for k, v in r.items()}
def moved(s, R, t=(0, 0, 0)): r = dict(s); R = np.asarray(R, np.float32); r['P'] = s['P'] @ R.T + np.asarray(t, np.float32); r['N'] = s['N'] @ R.T; return r
def clean(s):
    a = np.linalg.norm(np.cross(s['P'][:, 1] - s['P'][:, 0], s['P'][:, 2] - s['P'][:, 0]), axis=1); return take(s, (a > 1e-11) & np.isfinite(s['P']).all((1, 2)))
def weld(s, q=1e-5):
    """corners -> (vertex rows, index)"""
    n = len(s['P']); K = np.concatenate([np.round(s['P'].reshape(-1, 3) / q), np.round(s['N'].reshape(-1, 3) * 60), np.round(s['uv'].reshape(-1, 2) * 4096), np.round(s['col'].reshape(-1, 4) * 255), np.repeat(s['mat'], 3)[:, None], np.repeat(s['part'], 3)[:, None]], 1).astype(np.int32)
    K = np.ascontiguousarray(K); _, f, inv = np.unique(K.view(np.dtype((np.void, K.dtype.itemsize * K.shape[1]))).ravel(), return_index=True, return_inverse=True); return f, inv.astype(np.uint32)
def simplify(s, err, nw=.35):
    """keeps a subset of the vertices (so normals, colours stay true); err in metres"""
    if err <= 0 or not len(s['P']): return s
    f, ix = weld(s); P = s['P'].reshape(-1, 3)[f].copy(); A = np.concatenate([s['N'].reshape(-1, 3)[f], s['uv'].reshape(-1, 2)[f] * (np.repeat(s['mat'], 3)[f][:, None] == M['tex']), s['ao'].reshape(-1, 1)[f]], 1).astype(np.float32).copy(); W = np.array([nw * .02] * 3 + [.4, .4] + [.012], np.float32); size = float(np.ptp(P, axis=0).max())
    # each material by itself, so that borders between materials stay put
    out = []; m = s['mat'][np.arange(len(ix) // 3)].astype(int) * 256 + s['part']; T = ix.reshape(-1, 3)
    for k in np.unique(m):
        t = T[m == k].ravel().astype(np.uint32); d = np.zeros(len(t), np.uint32); n = mo.simplify_with_attributes(d, t, P, A, W, target_index_count=0, target_error=err, options=mo.SIMPLIFY_ERROR_ABSOLUTE); d = d[:n]; out.append(d)
    I = np.concatenate(out); c = f[I]; tri = c.reshape(-1, 3)
    fl = lambda a: a.reshape(-1, a.shape[-1])[c].reshape(-1, 3, a.shape[-1]); g = lambda a: a[tri[:, 0] // 3]
    return clean(dict(P=fl(s['P']), N=fl(s['N']), ao=fl(s['ao']), mat=g(s['mat']), col=fl(s['col']), uv=fl(s['uv']), part=g(s['part'])))
def unite(s, deg=24):
    """one normal per place where the old ones nearly agree (sources split them by a degree or two, and every split is a seam that simplifying must respect), and no colour or picture: for paint"""
    P = s['P']; A = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); _, iv = np.unique(np.round(P.reshape(-1, 3) / .0004).astype(np.int32), axis=0, return_inverse=True); iv = iv.ravel(); N = s['N'].reshape(-1, 3); w = np.repeat(A, 3) + 1e-9; o = np.argsort(iv, kind='stable'); st = np.searchsorted(iv[o], np.arange(iv.max() + 2)); n = np.diff(st); R = np.zeros_like(N); lim = np.cos(np.radians(deg))
    for j in range(int(min(n.max(), 40))): ok = n[iv] > j; g = o[np.minimum(st[iv] + j, len(o) - 1)]; m = ok & ((N[g] * N).sum(1) > lim); R[m] += N[g[m]] * w[g[m], None]
    R /= np.maximum(np.linalg.norm(R, axis=1, keepdims=True), 1e-12); return dict(s, N=R.reshape(-1, 3, 3).astype(np.float32), col=np.full_like(s['col'], .5), uv=np.zeros_like(s['uv']))
# far levels: things that look alike join, so that their seams may go
ALIKE = {'dark': 'gloss', 'plastic': 'gloss', 'carbon': 'gloss', 'grille': 'gloss', 'under': 'gloss', 'mirror': 'satin', 'chrome': 'satin', 'reflector': 'satin', 'drl': 'low', 'rubber': 'gloss', 'leather': 'gloss', 'suede': 'gloss', 'stitch': 'gloss', 'cloth': 'gloss', 'clear': 'glass', 'brake': 'tail', 'redglass': 'tail'}
def alike(s): r = dict(s); m = s['mat'].copy(); [m.__setitem__(s['mat'] == M[a], M[b]) for a, b in ALIKE.items()]; r['mat'] = m; return r
def coarse(s, err, q=.0006):
    """like simplify, but seams in normals and colour do not hold it back: joined by place only, small loose bits go; each corner then takes the old normal that suits its face"""
    out = []; key = s['mat'].astype(int) * 256 + s['part']
    for k in np.unique(key):
        t = take(s, key == k); c = t['P'].reshape(-1, 3); g = np.round(c / q).astype(np.int32); _, f, iv = np.unique(g, axis=0, return_index=True, return_inverse=True); I = iv.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].ravel().astype(np.uint32)
        if not len(I): continue
        V = c[f].copy(); d = np.zeros(len(I), np.uint32); n = mo.simplify(d, I, V, target_index_count=0, target_error=float(err), options=mo.SIMPLIFY_ERROR_ABSOLUTE | mo.SIMPLIFY_PRUNE); d = d[:n].reshape(-1, 3)
        if not n: continue
        P = V[d]; fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        o = np.argsort(iv, kind='stable'); st = np.searchsorted(iv[o], np.arange(len(f) + 1)); N0 = t['N'].reshape(-1, 3); best = np.full((len(d), 3), -9.); pick = np.zeros((len(d), 3), np.int64); cnt = np.diff(st)
        for j in range(int(min(12, cnt.max()))):
            at = st[d] + np.minimum(j, cnt[d] - 1); cand = o[at]; sc = (N0[cand] * fn[:, None]).sum(-1); b = sc > best; best[b] = sc[b]; pick[b] = cand[b]
        N = N0[pick]; N = np.where((best < .3)[..., None], fn[:, None], N); w = pick[:, 0] // 3
        out.append(dict(P=P, N=N.astype(np.float32), ao=t['ao'].reshape(-1, 1)[pick], mat=t['mat'][w], col=t['col'].reshape(-1, 4)[pick], uv=t['uv'].reshape(-1, 2)[pick], part=t['part'][w]))
    return clean(join(out)) if out else take(s, slice(0, 0))
def sloppy(s, tris):
    """the last resort: a coarse shell with about that many triangles"""
    out = []; key = s['mat'].astype(int) * 256 + s['part']; tot = len(s['P'])
    for k in np.unique(key):
        t = take(s, key == k); c = t['P'].reshape(-1, 3).astype(np.float32).copy(); I = np.arange(len(c), dtype=np.uint32); d = np.zeros(len(I), np.uint32); n = mo.simplify_sloppy(d, I, c, target_index_count=max(12, int(tris * 3 * len(t['P']) / tot)), target_error=1.); d = d[:n]
        if n: P = c[d].reshape(-1, 3, 3); w = d[::3] // 3; out.append(dict(P=P, N=t['N'].reshape(-1, 3)[d].reshape(-1, 3, 3), ao=t['ao'].reshape(-1, 1)[d].reshape(-1, 3, 1), mat=t['mat'][w], col=t['col'].reshape(-1, 4)[d].reshape(-1, 3, 4), uv=t['uv'].reshape(-1, 2)[d].reshape(-1, 3, 2), part=t['part'][w]))
    return clean(join(out)) if out else take(s, slice(0, 0))
def crumbs(s, size):
    """throws away loose bits smaller than `size` (for far levels)"""
    if not len(s['P']) or size <= 0: return s
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    q = np.round(s['P'].reshape(-1, 3) * 5000).astype(np.int32); _, iv = np.unique(q, axis=0, return_inverse=True); t = iv.reshape(-1, 3); n = iv.max() + 1; _, l = cc(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (n, n)), directed=False); L = l[t[:, 0]]; k = L.max() + 1; lo, hi = np.full((k, 3), 9e9), np.full((k, 3), -9e9)
    for c in range(3): np.minimum.at(lo, L, s['P'][:, c]); np.maximum.at(hi, L, s['P'][:, c])
    return take(s, np.linalg.norm(hi - lo, axis=1)[L] > size)
def comps(s, tol=5000):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    q = np.round(s['P'].reshape(-1, 3) * tol).astype(np.int32); _, iv = np.unique(q, axis=0, return_inverse=True); t = iv.reshape(-1, 3); n = iv.max() + 1; return cc(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (n, n)), directed=False)[1][t[:, 0]]
def budget(s, tris, crumb=0, lo=0., hi=.12, drop=(), f=None, shell=False):
    """smallest error that brings s under `tris` triangles"""
    s = take(s, ~np.isin(s['mat'], [M[d] for d in drop])) if drop else s; s = crumbs(s, crumb)
    if len(s['P']) <= tris: return s, 0.
    f = f or simplify; a, b, best = lo, hi, None
    for _ in range(8):
        m = (a + b) / 2 if a > 0 else b / 8; r = f(s, m)
        if len(r['P']) > tris: a = m
        else: b = m; best = (r, m)
        if best and len(best[0]['P']) > tris * .93: break
    if best: return best
    r = f(s, hi); return (sloppy(r, tris) if shell else r), hi
def boxes(L, mat='under'):
    """plain dark boxes [(x0, x1, y0, y1, z0, z1)] to stop the eye inside hollow bodies"""
    out = []
    for x0, x1, y0, y1, z0, z1 in L:
        V = np.array([[x, y, z] for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], np.float32)
        for q, n in (((0, 1, 3, 2), (-1, 0, 0)), ((4, 6, 7, 5), (1, 0, 0)), ((0, 4, 5, 1), (0, -1, 0)), ((2, 3, 7, 6), (0, 1, 0)), ((0, 2, 6, 4), (0, 0, -1)), ((1, 5, 7, 3), (0, 0, 1))):
            a, b, c, d = V[list(q)]; P = np.array([[a, b, c], [a, c, d]]); f = np.cross(b - a, c - a); P = P if f @ n > 0 else P[:, ::-1]; out.append(soup(P, np.broadcast_to(np.array(n, np.float32), (2, 3, 3)).copy(), M[mat]))
    return join(out)
class Shade:
    """how much of the sky a point sees, 1 = all; glass lets light through"""
    def __init__(s, P, ground=True, mats=None, rays=64):
        if mats is not None: P = P[~np.isin(mats, list(GLASS))]
        if ground: P = np.concatenate([P, np.array([[[-9, 0, -9], [9, 0, 9], [9, 0, -9]], [[-9, 0, -9], [-9, 0, 9], [9, 0, 9]]], np.float32)])
        s.sc = rs.EmbreeScene(); TriangleMesh(s.sc, P.astype(np.float32))
        g = (1 + 5 ** .5) / 2; n = rays; i = np.arange(n) + .5; r = np.sqrt(i / n); a = 2 * np.pi * i / g; s.d = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1).astype(np.float32)
    def at(s, P, N, reach=.7, eps=.0025):
        up = np.where(np.abs(N[:, 1:2]) < .9, np.array([[0, 1, 0]], np.float32), np.array([[1, 0, 0]], np.float32)); T = np.cross(up, N); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); B = np.cross(N, T); o = np.zeros(len(P), np.float32)
        for d in s.d:
            D = (T * d[0] + B * d[1] + N * d[2]).astype(np.float32); h = s.sc.run((P + N * eps).astype(np.float32), D, query='DISTANCE'); o += np.where(h < reach, 1 - (np.minimum(h, reach) / reach) ** 1.5 * .8, 0)
        return 1 - o / len(s.d)
    def seen(s, S, keep=()):
        """faces that some ray from outside can reach (glass is open)"""
        c, n = S['P'].mean(1), S['N'].mean(1); n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); up = np.where(np.abs(n[:, 1:2]) < .9, np.array([[0, 1, 0]], np.float32), np.array([[1, 0, 0]], np.float32)); T = np.cross(up, n); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); B = np.cross(n, T); ok = np.isin(S['mat'], [M[k] for k in keep]); g = S['P'][:, 0] * .6 + c * .4
        for o in (c, g):
            for d in s.d:
                k = ~ok
                if not k.any(): break
                D = (T[k] * d[0] + B[k] * d[1] + n[k] * d[2]).astype(np.float32); h = s.sc.run((o[k] + n[k] * .002).astype(np.float32), D, query='DISTANCE'); ok[np.flatnonzero(k)[h > 20]] = True
        A = np.linalg.norm(np.cross(S['P'][:, 1] - S['P'][:, 0], S['P'][:, 2] - S['P'][:, 0]), axis=1) / 2; k = np.flatnonzero(~ok & (A > .0008)) # a big face may have its middle under a strip or a rib and still be seen beside it: asked at many more places
        for i in range(1, 25):
            if not len(k): break
            u, v = (i * .7548777) % 1, (i * .5698403) % 1; u, v = (1 - u, 1 - v) if u + v > 1 else (u, v); o = S['P'][k, 0] * (1 - u - v) + S['P'][k, 1] * u + S['P'][k, 2] * v; hit = np.zeros(len(k), bool)
            for d in s.d[::3]: D = (T[k] * d[0] + B[k] * d[1] + n[k] * d[2]).astype(np.float32); hit |= s.sc.run((o + n[k] * .002).astype(np.float32), D, query='DISTANCE') > 20
            ok[k[hit]] = True; k = k[~hit]
        return ok
def shaded(s, sh, reach=.8):
    """works out the shade at every corner of the full model, before anything is simplified"""
    f, iv = weld(s); a = sh.at(s['P'].reshape(-1, 3)[f], s['N'].reshape(-1, 3)[f], reach); return dict(s, ao=a[iv].reshape(-1, 3, 1).astype(np.float32))
def straight(s, lim=.82, paint=.55):
    """after simplifying, a big face may hang on a corner of a rolled edge and take its odd normal: those corners get the area-weighted normal of the faces around them"""
    P, N = s['P'], s['N'].copy(); c = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); A = np.linalg.norm(c, axis=1); f = c / np.maximum(A, 1e-12)[:, None]; _, iv = np.unique(np.round(P.reshape(-1, 3) / .0008).astype(np.int32), axis=0, return_inverse=True); iv = iv.ravel(); n = len(iv); face = np.repeat(np.arange(len(P)), 3); o = np.argsort(iv, kind='stable'); st = np.searchsorted(iv[o], np.arange(iv.max() + 2))
    bad = np.flatnonzero(((N * f[:, None]).sum(2).ravel() < np.where(np.isin(s['mat'][face], [M['paint'], M['paint2']]), paint, lim)) & (A[face] > 1e-9)); R = N.reshape(-1, 3)
    for i in bad: g = face[o[st[iv[i]]:st[iv[i] + 1]]]; me = f[face[i]]; g = g[(f[g] @ me) > .75]; v = (f[g] * A[g, None]).sum(0); R[i] = v / max(np.linalg.norm(v), 1e-12) if len(g) else me
    return dict(s, N=R.reshape(-1, 3, 3))
def fill(s, box, longest=.9, mat='paint'):
    """closes small holes in the paint inside a box (x0, x1, y0, y1, z0, z1): where a badge sat, or a slit the maker left"""
    k = np.flatnonzero(s['mat'] == M[mat]); P = s['P'][k].astype(np.float64); u, iv = np.unique(np.round(P.reshape(-1, 3) / .0006).astype(np.int64), axis=0, return_inverse=True); iv = iv.reshape(-1, 3); V = np.zeros((len(u), 3)); V[iv.ravel()] = P.reshape(-1, 3); N = np.zeros((len(u), 3)); np.add.at(N, iv.ravel(), s['N'][k].reshape(-1, 3))
    E = {}
    for f in iv:
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            if (b, a) in E: del E[(b, a)]
            elif a != b: E[(a, b)] = 1
    lo, hi = np.array(box[::2]), np.array(box[1::2]); nxt = {}
    for a, b in E:
        if (V[a] > lo).all() and (V[a] < hi).all(): nxt.setdefault(b, a) # the hole runs the other way round
    out, seen = [], set()
    for st in list(nxt):
        L, c = [], st
        while c in nxt and c not in seen: seen.add(c); L.append(c); c = nxt[c]
        if c != st or len(L) < 3: continue
        Q = V[L]; per = np.linalg.norm(Q - np.roll(Q, -1, 0), axis=1).sum()
        if per > longest: continue
        m = Q.mean(0); n = N[L].sum(0); n /= max(np.linalg.norm(n), 1e-9); [out.append([m, Q[i], Q[(i + 1) % len(L)]]) for i in range(len(L))]; print('  filled a hole of', len(L), 'edges, round %.2f' % per, m.round(2)); out_n = n
    if not out: return s
    T = np.array(out, np.float32); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9); return join([s, soup(T, np.repeat(g[:, None], 3, 1).astype(np.float32), M[mat])])
def smooth(s, deg=32, mats=('paint',)):
    """new normals for a model that came with flat ones: round where faces meet softly, sharp at creases"""
    k = np.isin(s['mat'], [M[m] for m in mats]); P = s['P'][k]; c = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); A = np.linalg.norm(c, axis=1); f = c / np.maximum(A, 1e-12)[:, None]; _, iv = np.unique(np.round(P.reshape(-1, 3) / .0008).astype(np.int32), axis=0, return_inverse=True); iv = iv.ravel(); face = np.repeat(np.arange(len(P)), 3)
    o = np.argsort(iv, kind='stable'); st = np.searchsorted(iv[o], np.arange(iv.max() + 2)); n = np.diff(st); R = np.zeros((len(iv), 3), np.float32); lim = np.cos(np.radians(deg))
    for j in range(int(min(n.max(), 40))): # the j-th face at each corner's place
        ok = n[iv] > j; g = face[o[np.minimum(st[iv] + j, len(o) - 1)]]; w = ok & ((f[g] * f[face]).sum(1) > lim); R[w] += f[g[w]] * A[g[w], None]
    l = np.linalg.norm(R, axis=1, keepdims=True); R = np.where(l > 1e-12, R / np.maximum(l, 1e-12), f[face]); N = s['N'].copy(); N[k] = R.reshape(-1, 3, 3); return dict(s, N=N)
def soft(s, sh, reach=.9):
    """shade for a model with big faces: looked up a hand's breadth inside each face and averaged by area, so that the black of a panel gap stays in the gap"""
    P, N = s['P'], s['N']; c = P.mean(1, keepdims=True); d = c - P; l = np.linalg.norm(d, axis=2, keepdims=True); Q = P + d * np.minimum(.45, .14 / np.maximum(l, 1e-6)); a = sh.at(Q.reshape(-1, 3), N.reshape(-1, 3), reach); big = np.flatnonzero(l.ravel() > .3)
    if len(big):
        for r in (.3, .7): a[big] = np.maximum(a[big], sh.at((P + d * r).reshape(-1, 3)[big], N.reshape(-1, 3)[big], reach) * .95)
    w = np.repeat(np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) + 1e-9, 3)
    k = np.concatenate([np.round(P.reshape(-1, 3) / .0008), np.round(N.reshape(-1, 3) * 6), np.repeat(s['mat'], 3)[:, None]], 1).astype(np.int32); _, iv = np.unique(k, axis=0, return_inverse=True); iv = iv.ravel(); m = np.bincount(iv, a * w) / np.bincount(iv, w); return dict(s, ao=m[iv].reshape(-1, 3, 1).astype(np.float32))
def octa(N): a = N / np.maximum(np.abs(N).sum(1, keepdims=True), 1e-9); x, y = a[:, 0].copy(), a[:, 1].copy(); k = a[:, 2] < 0; x[k], y[k] = (1 - np.abs(a[k, 1])) * np.where(a[k, 0] >= 0, 1, -1), (1 - np.abs(a[k, 0])) * np.where(a[k, 1] >= 0, 1, -1); return np.clip(np.round(np.stack([x, y], 1) * 32767), -32767, 32767).astype(np.int16)
def planes(a):
    """differences from row to row, folded to small numbers, bytes of the same weight together: gzip likes that"""
    w = a.dtype.itemsize; U = {1: np.uint8, 2: np.uint16, 4: np.uint32}[w]; a = a.reshape(len(a), -1).astype(U); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), U)); S = {1: np.int8, 2: np.int16, 4: np.int32}[w]; i = d.astype(S); z = ((i << 1) ^ (i >> (w * 8 - 1))).astype(U); return np.ascontiguousarray(z.T).view(np.uint8).reshape(a.shape[1], len(a), w).transpose(0, 2, 1).ravel()
def pack(s, scale, shade=None, reach=.7, groups=None, ao=None):
    """-> arrays (packed) + meta. groups: list of sets of materials, each gets its own run of triangles (heroes: paint, rest, glass)"""
    f, ix = weld(s); P, N = s['P'].reshape(-1, 3)[f], s['N'].reshape(-1, 3)[f]; mt = np.repeat(s['mat'], 3)[f]; pt = np.repeat(s['part'], 3)[f]; A = ao(P, N, mt, pt) if ao else shade.at(P, N, reach) if shade else s['ao'].reshape(-1)[f]; T = ix.reshape(-1, 3); fm = s['mat']; gr = groups or [set(range(len(MATS))) - GLASS, GLASS]; I, run = [], []
    for g in gr:
        t = T[np.isin(fm, list(g))].ravel().astype(np.uint32); d = np.zeros_like(t)
        if len(t): mo.optimize_vertex_cache(d, t, vertex_count=len(P))
        I.append(d); run.append([int(sum(len(x) for x in I[:-1])), int(len(d))])
    I = np.concatenate(I); u, first = np.unique(I, return_index=True); order = u[np.argsort(first)]; re = np.zeros(len(P), np.uint32); re[order] = np.arange(len(order)); I = re[I]; o = order
    c = np.clip(np.round(s['col'].reshape(-1, 4)[f][o] * 255), 0, 255).astype(np.uint8); uv = np.clip(np.round(s['uv'].reshape(-1, 2)[f][o] * 65535), 0, 65535).astype(np.uint16); p = np.clip(np.round(P[o] / scale * 32767), -32767, 32767).astype(np.int16)
    return dict(p=p, n=octa(N[o]), u=uv, c=c, m=np.stack([mt[o], np.clip(np.round(A[o] * 255), 0, 255), pt[o]], 1).astype(np.uint8), i=I.astype(np.uint32).reshape(-1, 1)), dict(v=len(o), i=len(I), run=run, scale=scale)
def save(path, meshes, meta):
    """meshes: {name: (arrays, meta)}"""
    A, L = {}, {}
    for k, (a, m) in meshes.items():
        L[k] = m
        for q, v in a.items(): A[f'{k}.{q}'] = planes(v)
    bx.write(path, A, dict(meta, meshes=L)); print('WROTE', path, os.path.getsize(path) // 1000, 'KB', {k: m['i'] // 3 for k, (a, m) in meshes.items()}, flush=True)
