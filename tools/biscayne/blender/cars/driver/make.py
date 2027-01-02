"""Grips of the hand on thin and thick rims, what the flesh does in them, and the file the game reads: arms.npz here, driver.binz by pack()."""
import os, sys, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from rig import *; from rig import rim
def mush(h, P, n=14):  # flesh keeps its shape over the joints: the smoothed skin gives the frame, the detail of the resting skin is laid back onto it
    def smooth(X):
        for _ in range(n): S = np.zeros_like(X); np.add.at(S, h.E[:, 0], X[h.E[:, 1]]); X = .5 * X + .5 * S / h.deg
        return X
    F = h.d['F1']
    def frames(X):
        fn = np.cross(X[F[:, 2]] - X[F[:, 0]], X[F[:, 3]] - X[F[:, 1]]); N = np.zeros_like(X); [np.add.at(N, F[:, i], fn) for i in range(4)]; N = un(N); e = X[h.one] - X; T = un(e - N * (e * N).sum(1, keepdims=True)); return np.stack([T, np.cross(N, T), N], 2)
    a, b = smooth(h.V.copy()), smooth(P.copy()); D = np.einsum('nji,nj->ni', frames(a), h.V - a); return b + np.einsum('nij,nj->ni', frames(b), D)
def normals(F, X): fn = np.cross(X[F[:, 2]] - X[F[:, 0]], X[F[:, 3]] - X[F[:, 1]]); N = np.zeros_like(X); [np.add.at(N, F[:, i], fn) for i in range(4)]; return un(N)
def press(h, P, sdf, it=10):  # what would lie inside the rim is pressed flat onto it, and the flesh beside it gives way
    P = P.copy(); eps = 1e-5
    for k in range(it):
        d = sdf(P); g = np.stack([(sdf(P + np.eye(3)[i] * eps) - d) / eps for i in range(3)], 1); mv = np.clip(.0001 - d, 0, None)[:, None] * g; mv[h.W[:, 5:].sum(1) < .3] = 0; 
        for _ in range(3 if k < it - 2 else 0): S = np.zeros_like(mv); np.add.at(S, h.E[:, 0], mv[h.E[:, 1]]); S /= h.deg; mv = np.where(np.linalg.norm(mv, axis=1, keepdims=True) > np.linalg.norm(S, axis=1, keepdims=True), mv, S * .8)
        P += mv
    return P
if __name__ == '__main__':
    h = Hand(); h.one = np.zeros(len(h.V), int); h.one[h.E[:, 0]] = h.E[:, 1]; T = {'1': .3, '2': .7, '3': 1., 'palm': 1.6, 'thumb3': .6}; X0 = np.array([.0, .72, .95, .5] * 4 + [.0, .0, 0, .15, .25] + [.08], float); G = {}
    def grip(ra, rb, x0, say): return solve(h, rim(.18, ra, rb), (.30, .42, .85), (-.8, 0, .55), ((ra + .0052) * .97, 0, -(rb + .0052) * .52), x0, dict(touch=T, tip=(-ra - .0125, .046, -.013), tipw=(1.4, .25, 1)), say=say)
    x, B, M = grip(.0162, .0178, X0, 'mid'); G['mid'] = (x, B, M); G['thin'] = grip(.0140, .0152, x, 'thin'); G['thick'] = grip(.0186, .0208, x, 'thick')
    full = np.arange(len(h.V)); sdf = rim(.18, .0162, .0178); L = h.move(M, full); Q = press(h, mush(h, L), sdf); keep = h.W[:, 5:].sum(1)[:, None]; Q = L + (Q - L) * ss(.02, .5, keep); print('flesh moved by up to', np.abs(Q - L).max() * 1000, 'mm, left inside', sdf(Q).min() * 1000)
    Bm = (h.W @ M[:, :3].reshape(len(M), 12)).reshape(-1, 3, 4); inv = np.linalg.inv(Bm[:, :, :3]); dP = np.einsum('nij,nj->ni', inv, Q - Bm[:, :, 3]) - h.V; F = h.d['F1']; N0 = normals(F, h.V); N1 = normals(F, Q); dN = un(np.einsum('nji,nj->ni', Bm[:, :, :3], N1)) - N0  # (normals come back by the transpose of the way out)
    pose = {'grip0': G['thin'][0], 'grip1': G['thick'][0], 'open': np.array([-.06, .22, .40, .22, 0, .26, .46, .25, .05, .32, .50, .27, .12, .38, .52, .28, .10, .10, .15, .08, .10, .05]), 'flat': np.array([-.05, .02, .12, .08, 0, .04, .13, .08, .04, .08, .16, .1, .1, .12, .2, .1, .15, .1, .1, 0, .05, 0]), 'point': np.array([0, .22, .22, .12, 0, .85, 1.15, .6, 0, .95, 1.2, .65, 0, 1.0, 1.2, .6, -.05, -.25, .5, .35, .5, .1]), 'cup': np.array([-.08, .42, .62, .32, 0, .45, .66, .34, .04, .5, .66, .34, .1, .52, .62, .3, .1, -.15, .4, .15, .25, .12])}
    np.savez(A + 'arm1.npz', V=h.V, N=N0, W=h.W, H=h.H, dP=dP, dN=dN, Q=Q, F=F, B0=G['thin'][1], B1=G['thick'][1], Bm=B, Mm=M, f=h.f, a=h.a, n=h.n, J_tip=h.J['pointtip'], **{'x_' + k: v for k, v in pose.items()})
