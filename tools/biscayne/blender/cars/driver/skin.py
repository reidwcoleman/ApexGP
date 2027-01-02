"""The driver's left arm and hand out of body<level>.npz: mesh (level 1), joints, weights, and its pictures baked from level 3 and painted: arm.npz, arm_c.png (colour), arm_n.png (slope x, y, roughness). Hand on the left half of the sheet, forearm on the right.
Frame: metres, as the body stands (x to its left, y back, z up)."""
import os, numpy as np; from scipy.interpolate import LinearNDInterpolator; from scipy.ndimage import gaussian_filter as G, distance_transform_edt, map_coordinates; from PIL import Image, ImageDraw
A = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../../assets-src/biscayne/hands')) + '/'; un = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def region(L):
    d = np.load(A + f'body{L}.npz'); q = d['lt'] == 4; F = d['lv'][d['ls'][q][:, None] + np.arange(4)]; T = d['uv'][d['ls'][q][:, None] + np.arange(4)].astype(float); V = d['V'].astype(float); c = V[F].mean(1); u = T.reshape(len(T), -1, 2); k = (u[..., 0].min(1) > 1.99) & (u[..., 0].max(1) < 4.01) & (u[..., 1].min(1) > 1.99) & (u[..., 1].max(1) < 3.01) & (c[:, 0] > .1) & (c[:, 2] > .65); F, T, fs = F[k], T[k] - 2, d['fs'][q][k]
    n = np.zeros_like(V); f = d['lv'][d['ls'][q][:, None] + np.arange(4)]; fn = np.cross(V[f[:, 2]] - V[f[:, 0]], V[f[:, 3]] - V[f[:, 1]]); [np.add.at(n, f[:, i], fn) for i in range(4)]; used, inv = np.unique(F, return_inverse=True); return V[used], un(n)[used], inv.reshape(F.shape), T, fs
def corners(V, F, T):  # points of the chip: one for each pair (place, picture place)
    key = np.concatenate([F.reshape(-1, 1), np.round(T.reshape(-1, 2) * 8192).astype(int)], 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return u[:, 0], T.reshape(-1, 2)[first], inv.reshape(F.shape)
def tris(Q): return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
def tangents(P, N, U, I):
    e1, e2 = P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]; a, b = U[I[:, 1]] - U[I[:, 0]], U[I[:, 2]] - U[I[:, 0]]; r = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; t = (e1 * b[:, 1:2] - e2 * a[:, 1:2]) * np.sign(r)[:, None]; T = np.zeros_like(P); [np.add.at(T, I[:, i], t) for i in range(3)]; T = un(T - N * (T * N).sum(1, keepdims=True)); s = np.zeros(len(P)); [np.add.at(s, I[:, i], np.sign(r)) for i in range(3)]; return T, np.where(s >= 0, 1., -1.)
if __name__ == '__main__':
    V1, N1, F1, T1, fs1 = region(1); V3, N3, F3, T3, fs3 = region(3); cv, cu, cf = corners(V1, F1, T1); I1 = tris(cf); print('level 1', len(V1), 'corners', len(cv), 'triangles', len(I1), '| level 3', len(V3)); Tn, sg = tangents(V1[cv], N1[cv], cu, I1)
    # ---- joints: where the painted parts of the sculpture meet
    P = {k: V3[np.unique(F3[fs3 == k])] for k in np.unique(fs3)}
    def meet(a, b): i = np.intersect1d(np.unique(F3[fs3 == a]), np.unique(F3[fs3 == b])); return V3[i].mean(0)
    fingers = dict(point=(76, 77, 78, 79), middle=(72, 73, 74, 75), ring=(68, 69, 70, 71), pink=(64, 65, 66, 67)); ratio = dict(point=1.72, middle=1.68, ring=1.62, pink=1.75); J = {}
    for k, (a, b, c, tip) in fingers.items(): pip, dip = meet(a, b), meet(b, c); J[k + '2'], J[k + '3'] = pip, dip; root = meet(a, 9); J[k + '1'] = pip + un(root - pip) * np.linalg.norm(pip - dip) * ratio[k]; J[k + 'tip'] = P[tip].mean(0)
    J['thumb2'], J['thumb3'], J['thumbtip'] = meet(80, 81), meet(81, 82), P[83].mean(0); wrist = P[9][P[9][:, 2] > np.percentile(P[9][:, 2], 97)].mean(0); print('hand set top', wrist, {k: v.round(4) for k, v in J.items()})
    np.savez(A + 'arm0.npz', V1=V1, N1=N1, F1=F1, T1=T1, fs1=fs1, cv=cv, cu=cu, cf=cf, Tn=Tn, sg=sg, **{'J_' + k: v for k, v in J.items()})
    # ---- pictures: place, normals of both levels at every dot
    W, H = 2048, 1024; X, Y = np.meshgrid((np.arange(W) + .5) / H, 1 - (np.arange(H) + .5) / H); c3, u3, f3 = corners(V3, F3, T3); q = LinearNDInterpolator(u3, np.c_[V3[c3], N3[c3]], fill_value=0); from scipy.spatial import cKDTree
    out = np.zeros((H, W, 6), np.float32); [out.__setitem__(slice(i, i + 128), q(X[i:i + 128], Y[i:i + 128])) for i in range(0, H, 128)]; q1 = LinearNDInterpolator(cu, np.c_[N1[cv], Tn, sg], fill_value=0); o1 = np.zeros((H, W, 7), np.float32); [o1.__setitem__(slice(i, i + 128), q1(X[i:i + 128], Y[i:i + 128])) for i in range(0, H, 128)]
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); [d.polygon([(a * H, (1 - b) * H) for a, b in t], fill=255) for t in T1]; mask = np.asarray(im) > 0; np.savez(A + 'bake.npz', P=out[..., :3], N=out[..., 3:], N1=o1[..., :3], T1=o1[..., 3:6], s=o1[..., 6], mask=mask)
