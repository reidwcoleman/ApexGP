"""The shade of the two far levels of a fleet car (l2, l3), carried over from the level before them (l1).
Their few big faces lie some centimetres inside the real skin. Rays cast from there against the full car hit that skin at once: the paint came out with a tenth to a quarter of its light, and from 48 m on
white and silver cars stood in the street as black ones. So each corner takes the mean of what the finer sheet has round it: same material, looking the same way.
  assets-src/biscayne/cars/venv/bin/python tools/biscayne/blender/cars/far_shade.py [sort ...]   (all sorts without a name; may run again; fleet.py calls it after each sort). Then tools/biscayne/first.py"""
import glob, os, re, sys, numpy as np
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../../../..'); sys.path[:0] = [HERE, ROOT + '/tools/biscayne']
import bx
W = {'p': (3, 2), 'n': (2, 2), 'u': (2, 2), 'c': (4, 1), 'm': (3, 1), 'i': (1, 4)}
def flat(b, n, k):
    c, w = W[k]; b = b.reshape(c, w, n).astype(np.int64); z = sum(b[:, y] << (8 * y) for y in range(w)); return np.cumsum((z >> 1) ^ -(z & 1), axis=1).T & ((1 << 8 * w) - 1)
def folded(a): # one byte per component: the same as kit.planes()
    a = a.astype(np.uint8); i = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.uint8)).astype(np.int8); return np.ascontiguousarray(((i << 1) ^ (i >> 7)).astype(np.uint8).T).ravel()
def mesh(A, M, k):
    q, n = M[k], M[k]['v']; s16 = lambda a: a.astype(np.uint16).astype(np.int16).astype(np.float64) / 32767; P = s16(flat(A[k + '.p'], n, 'p')) * q['scale']; o = s16(flat(A[k + '.n'], n, 'n')); z = 1 - np.abs(o).sum(1); N = np.c_[o, z]; b = z < 0; sg = np.where(o >= 0, 1, -1); N[b, 0] = (1 - np.abs(o[b, 1])) * sg[b, 0]; N[b, 1] = (1 - np.abs(o[b, 0])) * sg[b, 1]
    return P, N / np.linalg.norm(N, axis=1, keepdims=True), flat(A[k + '.m'], n, 'm'), flat(A[k + '.i'], q['i'], 'i')[:, 0].reshape(-1, 3)
def lend(fine, far, per=2600, seed=4):
    """-> shade 0..255 per corner of `far`"""
    P, N, m, T = fine; r = np.random.default_rng(seed); a = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) / 2; t = np.repeat(np.arange(len(T)), np.maximum(1, np.ceil(a * per)).astype(int)); u = r.random((len(t), 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]; w = np.c_[1 - u.sum(1), u]; at = lambda x: (x[T[t]] * w[..., None]).sum(1); S, SN, sa, sm = at(P), at(N), at(m[:, 1:2].astype(float))[:, 0], m[T[t, 0], 0]
    Q, QN, qm, F = far; tri = Q[F]; c = tri.mean(1, keepdims=True); d = c - tri; l = np.linalg.norm(d, axis=2, keepdims=True); at_ = (tri + d * np.minimum(.45, .14 / np.maximum(l, 1e-6))).reshape(-1, 3); area = np.repeat(np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) + 1e-9, 3); iv = F.ravel(); o = np.zeros(len(iv)); mat = qm[iv, 0]
    for k in np.unique(mat):
        i = np.flatnonzero(mat == k); s = np.flatnonzero(sm == k); s = s if len(s) else np.arange(len(sm)); n = min(48, len(s)); D, j = cKDTree(S[s]).query(at_[i], k=n, workers=-1); D, j = D.reshape(len(i), n), s[j.reshape(len(i), n)]; g = np.exp(-(D / .10) ** 2) + 1e-6 / (1 + D); same = (SN[j] * QN[iv[i]][:, None]).sum(2) > .5; same[~same.any(1)] = True; g = g * same; o[i] = (sa[j] * g).sum(1) / g.sum(1)
    n = len(Q); return np.clip(np.round(np.bincount(iv, o * area, n) / np.maximum(np.bincount(iv, area, n), 1e-12)), 0, 255).astype(np.uint8)
def run(path):
    A, meta = bx.read(path); M = meta['meshes']; fine = mesh(A, M, 'l1'); say = []
    for k in ('l2', 'l3'):
        far = mesh(A, M, k); m = far[2].copy(); p = m[:, 0] < 2; was = m[p, 1].mean(); m[:, 1] = lend(fine, far); say.append(f'{k} paint {was:.0f} -> {m[p, 1].mean():.0f}'); A[k + '.m'] = folded(m)
    before = os.path.getsize(path); bx.write(path, A, meta); p = fine[2][:, 0] < 2; print(os.path.basename(path), f'l1 paint {fine[2][p, 1].mean():.0f};', ', '.join(say), f'{(os.path.getsize(path) - before) / 1000:+.1f} KB')
if __name__ == '__main__':
    D = ROOT + '/public/biscayne/cars'; L = [f'{D}/f_{a}.binz' for a in sys.argv[1:]] or [f for f in sorted(glob.glob(D + '/f_*.binz')) if not re.search(r'_0\.binz$', f)]
    for f in L: run(f)
