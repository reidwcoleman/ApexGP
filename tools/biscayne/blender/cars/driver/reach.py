"""Shoulder to wrist in the cabin, exactly as src/biscayne/cars/arms.ts does it: for clothes that are sewn and settled in the pose they are seen in"""
import os, sys, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from rig import *
def rx(a): c, s = np.cos(a), np.sin(a); m = np.eye(4); m[1:3, 1:3] = [[c, -s], [s, c]]; return m
def rz(a): c, s = np.cos(a), np.sin(a); m = np.eye(4); m[:2, :2] = [[c, -s], [s, c]]; return m
def tr(*v): m = np.eye(4); m[:3, 3] = v; return m
def basis(a, b): x = un(a); y = un(b - x * (b @ x)); return np.stack([x, y, np.cross(x, y)], 1)
def swing(a, b): a, b = un(a), un(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def quat(R): from scipy.spatial.transform import Rotation as Q; return Q.from_matrix(R)
def drive(H, B, phi=.30, hub=(.365, .795, .262), tilt=.3665, R=.181, sh=(.550, .805, -.35), pole=(.50, -1, -.10)):
    from scipy.spatial.transform import Rotation as Q, Slerp
    W = tr(*hub) @ rx(tilt) @ rz(phi) @ tr(R, 0, 0) @ B; S, E, Wr = H[IX['upper']], H[IX['fore0']], H[IX['hand']]; w = (W @ np.r_[Wr, 1])[:3]; sh = np.array(sh, float); lu, lf = np.linalg.norm(E - S), np.linalg.norm(Wr - E); d = w - sh; L = np.linalg.norm(d); most = (lu + lf) * .955
    if L > most: sh = sh + d / L * (L - most); L = most
    d = un(w - sh); x = (lu * lu - lf * lf + L * L) / (2 * L); y = np.sqrt(max(0, lu * lu - x * x)); p = np.array(pole, float); p = un(p - d * (p @ d)); e = sh + d * x + p * y; hr = np.cross(E - S, Wr - E); hp = np.cross(e - sh, w - e); M = np.tile(np.eye(4), (len(NAMES), 1, 1))
    def put(R, a, b): m = np.eye(4); m[:3, :3] = R; m[:3, 3] = b - R @ a; return m
    M[0] = put(basis(e - sh, hp) @ basis(E - S, hr).T, S, sh); R0 = basis(w - e, hp) @ basis(Wr - E, hr).T; Rh = W[:3, :3]; R3 = swing(Rh @ un(Wr - E), w - e) @ Rh; sl = Slerp([0, 1], Q.from_matrix([R0, R3])); [M.__setitem__(1 + i, put(sl(i / 3).as_matrix(), E, e)) for i in range(4)]; M[5] = W; tw = np.degrees((Q.from_matrix(R3) * Q.from_matrix(R0).inv()).magnitude()); ben = np.degrees(np.arccos(np.clip(un(e - sh) @ un(w - e), -1, 1))); wri = np.degrees(np.arccos(np.clip(un(w - e) @ (Rh @ un(Wr - E)), -1, 1)))
    return M, dict(sh=sh.round(3), e=e.round(3), w=w.round(3), twist=tw.round(), elbow=ben.round(), wrist=wri.round())
def whole(M, h, x):  # the fingers go on from the hand
    Q = h.quats(x)
    for j in range(6, len(NAMES)): B = np.eye(4); R = Q.get(j, np.eye(3)); B[:3, :3] = R; B[:3, 3] = h.H[j] - R @ h.H[j]; M[j] = M[PARENT[j]] @ B
    return M
if __name__ == '__main__':
    h = Hand(); a = np.load(A + 'arm1.npz')
    for phi in (.1, .3, .5): M, i = drive(h.H, a['Bm'], phi); print(phi, i)
    for ang in (-1.2, -.6, .6, 1.2): M, i = drive(h.H, a['Bm'], .3 + ang); print('turn', ang, i)
