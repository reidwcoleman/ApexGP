"""Everything of the driver into public/biscayne/cars/driver.binz: `arm` (skin, sleeve, watch in one mesh), `legs` (trousers, shoes, shirt). Per corner: place, normal, picture place, joints, weights, what it is made of; the arm also how its flesh gives way in a grip (gp, gn) and the direction of its picture (tan)."""
import os, sys, numpy as np; D = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [D, os.path.abspath(D + '/../../..')]; from rig import *; import bx; from scipy.spatial.transform import Rotation as Q
OUT = os.path.abspath(A + '../../../public/biscayne/cars') + '/'
def quads(F): return np.stack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]], 1).reshape(-1, 3)
def part(P, N, I, J, W, uv=None, mat=0, tan=None, gp=None, gn=None):
    n = len(P); z = lambda k: np.zeros((n, k)); return dict(P=P, N=N, I=I, J=J, W=W, uv=z(2) if uv is None else uv, mat=np.broadcast_to(np.asarray(mat, float), (n,)).copy(), tan=z(4) if tan is None else tan, gp=z(3) if gp is None else gp, gn=z(3) if gn is None else gn)
def join(ps):
    o = {k: np.concatenate([p[k] for p in ps]) for k in ps[0] if k != 'I'}; b = np.cumsum([0] + [len(p['P']) for p in ps]); o['I'] = np.concatenate([p['I'] + b[i] for i, p in enumerate(ps)]); return o
def top4(W): o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); b = np.floor(w * 255 + .5).astype(int); b[:, 0] += 255 - b.sum(1); return o.astype(np.uint8), np.clip(b, 0, 255).astype(np.uint8)
def put(m, name, S, arrays, small, meta):
    _, first, inv = np.unique(m['I'].reshape(-1), return_index=True, return_inverse=True); seen = np.argsort(first); rank = np.empty(len(seen), int); rank[seen] = np.arange(len(seen)); pts = _[seen]; assert np.ptp(m['P'], axis=0).max() < 1.6, (name, 'flew apart', np.ptp(m['P'], axis=0)); I = rank[inv].reshape(-1, 3); g = lambda k: m[k][pts]; c = (g('P').max(0) + g('P').min(0)) / 2; s = np.abs(g('P') - c).max() * 1.0001
    E = dict(p=np.round((g('P') - c) / s * 32767).astype(np.int16), n=np.round(g('N') * 127).astype(np.int8), u=np.round(np.clip(g('uv'), 0, 1) * 65535).astype(np.uint16), j=g('J'), w=g('W'), m=np.round(g('mat')).astype(np.uint8)[:, None], i=I.reshape(-1, 1).astype(np.uint16 if len(pts) < 65536 else np.uint32))
    if np.abs(m['tan']).max() > 0: E['t'] = np.round(g('tan') * 127).astype(np.int8); E['gp'] = np.round(np.clip(g('gp') / .02, -1, 1) * 32767).astype(np.int16); E['gn'] = np.round(np.clip(g('gn') / 2, -1, 1) * 127).astype(np.int8)
    for k, v in E.items(): arrays[f'{name}.{k}'] = v; small[f'{name}.{k}'] = 'mesh' if k == 'i' else 'delta'
    meta[name] = dict(c=c.round(6).tolist(), s=float(s), v=len(pts), i=int(I.size)); print(name, len(pts), 'points', len(I), 'triangles')
def grid(P, closed=True):  # rings x round -> places, normals, triangles
    r, a = P.shape[:2]; i, j = np.meshgrid(np.arange(r - 1), np.arange(a if closed else a - 1), indexing='ij'); q = lambda u, v: u * a + v % a; F = np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], -1).reshape(-1, 4); V = P.reshape(-1, 3); fn = np.cross(V[F[:, 2]] - V[F[:, 0]], V[F[:, 3]] - V[F[:, 1]]); N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(4)]; return V, un(N), quads(F)
if __name__ == '__main__':
    h = Hand(); a = np.load(A + 'arm1.npz'); d = np.load(A + 'arm0.npz'); cv, cu, I = d['cv'], d['cu'], quads(d['cf']); arrays, small, meta = {}, {}, {}; uv = np.stack([cu[:, 0] / 2, 1 - cu[:, 1]], 1); tan = np.c_[turn(d['Tn']), d['sg']]; s = (h.V - h.H[IX['fore0']]) @ (h.H[IX['hand']] - h.H[IX['fore0']]) / ((h.H[IX['hand']] - h.H[IX['fore0']]) ** 2).sum()
    see = s[cv][I].max(1) > .10 if os.path.exists(A + 'cloth_out.npz') else np.ones(len(I), bool); j, w = top4(h.W[cv]); ps = [part(h.V[cv], a['N'][cv], I[see], j, w, uv, 0, tan, a['dP'][cv], a['dN'][cv])]
    n0 = None
    try: from sewn import more; extra, legs = more(h, a, part, grid, quads, top4)
    except ImportError: extra, legs = [], None
    m = join(ps + extra); put(m, 'arm', 0, arrays, small, meta); own = m['mat'][m['I'][:, 0]]; meta['arm']['watch'] = int((own < 2).sum() * 3)
    if legs: put(legs[0], 'legs', 0, arrays, small, meta); meta['legsRig'] = legs[1]
    quat = lambda x: [[round(float(v), 5) for v in Q.from_matrix(h.quats(x).get(k, np.eye(3))).as_quat()] for k in range(6, len(NAMES))]; col = lambda M: [round(float(v), 6) for v in M.T.reshape(-1)]
    meta['rig'] = dict(names=NAMES, parent=PARENT, joints=np.round(h.H, 6).tolist(), pose={k[2:]: quat(a[k]) for k in a.files if k.startswith('x_')}, hold=[dict(ra=.0140, rb=.0152, root=col(a['B0'])), dict(ra=.0186, rb=.0208, root=col(a['B1']))], f=h.f.tolist(), a=h.a.tolist(), n=h.n.tolist(), tip=h.J['pointtip'].tolist(), palm=(h.J['middle1'] * .6 + h.J['hand'] * .4 + h.n * .014).tolist())
    bx.write(OUT + 'driver.binz', arrays, meta, small=small); print(os.path.getsize(OUT + 'driver.binz'), 'bytes')
