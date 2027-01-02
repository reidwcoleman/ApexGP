"""our own tyre: turned from a profile with real grooves. x = across, wheel axis = x"""
import numpy as np, kit as K
def tyre(R, r, w, seg=112, grooves=True, side=1):
    """R outer radius, r rim radius, w width"""
    h = R - r; hw = w / 2; G = []; sh = .012
    tw = hw * .84; n = 4; tread = []
    if grooves:
        gw = w * .042; xs = np.linspace(-tw * .62, tw * .62, n); last = -tw
        for g in xs: tread += [(last, 0), (g - gw / 2, 0), (g - gw / 2 + .0012, -.0065), (g + gw / 2 - .0012, -.0065)]; last = g + gw / 2
        tread += [(last, 0), (tw, 0)]
    else: tread = [(-tw, 0), (0, 0), (tw, 0)]
    crown = lambda x: -.006 * (abs(x) / tw) ** 2.4
    prof = [(-hw * .80, r - .004), (-hw * .86, r + .006), (-hw * .985, r + h * .28), (-hw, r + h * .48), (-hw * .975, r + h * .74), (-hw * .925, R - .013)] + [(x, R + d + crown(x)) for x, d in tread]; prof += [(-x, y) for x, y in prof[:6]][::-1]
    prof = np.array(prof); m = len(prof); a = np.linspace(0, 2 * np.pi, seg + 1); V = np.stack([np.repeat(prof[:, 0][None], seg + 1, 0), prof[:, 1][None] * np.cos(a)[:, None], prof[:, 1][None] * np.sin(a)[:, None]], -1)
    # normals of the profile: smooth on the sides, flat faces in the grooves
    d = np.diff(prof, axis=0); fn = np.stack([-d[:, 1], d[:, 0]], 1); fn /= np.linalg.norm(fn, axis=1, keepdims=True); T, N = [], []
    def pn(j, e):  # normal at end e of profile edge j
        k = j - 1 if e == 0 else j + 1
        if 0 <= k < len(fn) and fn[k] @ fn[j] > .72: v = fn[k] + fn[j]; return v / np.linalg.norm(v)
        return fn[j]
    for j in range(m - 1):
        n0, n1 = pn(j, 0), pn(j, 1); q = lambda n: np.stack([np.full(seg + 1, n[0]), n[1] * np.cos(a), n[1] * np.sin(a)], -1); A, B = q(n0), q(n1); i = np.arange(seg)
        T.append(np.stack([V[i, j], V[i + 1, j], V[i + 1, j + 1]], 1)); N.append(np.stack([A[i], A[i + 1], B[i + 1]], 1)); T.append(np.stack([V[i, j], V[i + 1, j + 1], V[i, j + 1]], 1)); N.append(np.stack([A[i], B[i + 1], B[i]], 1))
    P, N = np.concatenate(T), np.concatenate(N); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); bad = (f * N.mean(1)).sum(1) < 0; P[bad] = P[bad][:, ::-1]; N[bad] = N[bad][:, ::-1]
    return K.soup(P, N, K.M['tyre'])
def tube(r0, r1, x0, x1, seg, mat, col=(.5,) * 4):
    """a plain ring (disc edge, barrel)"""
    a = np.linspace(0, 2 * np.pi, seg + 1); i = np.arange(seg); c = lambda x, r: np.stack([np.full(seg + 1, x), r * np.cos(a), r * np.sin(a)], -1); A, B = c(x0, r0), c(x1, r1); P = np.concatenate([np.stack([A[i], A[i + 1], B[i + 1]], 1), np.stack([A[i], B[i + 1], B[i]], 1)]); d = np.array([x1 - x0, r1 - r0]); n = np.array([-d[1], d[0]]) / np.linalg.norm(d); q = np.stack([np.full(seg + 1, n[0]), n[1] * np.cos(a), n[1] * np.sin(a)], -1); N = np.concatenate([np.stack([q[i], q[i + 1], q[i + 1]], 1), np.stack([q[i], q[i + 1], q[i]], 1)]); return K.soup(P, N, K.M[mat], col)
def disc(r0, r1, x, t=.03, seg=72):
    """a brake disc and its hat; the holes are drawn by the shader"""
    return K.join([tube(r0, r1, x + t / 2, x + t / 2, seg, 'disc'), flip(tube(r0, r1, x - t / 2, x - t / 2, seg, 'disc')), tube(r1, r1, x - t / 2, x - .004, seg, 'disc'), tube(r1, r1, x + .004, x + t / 2, seg, 'disc'), tube(r1 - .008, r1 - .008, x - .006, x + .006, seg, 'dark'), tube(r0, r0 * .92, x + t / 2, x + t / 2 + .035, 48, 'dark'), tube(0, r0 * .92, x + t / 2 + .035, x + t / 2 + .035, 48, 'dark')])
def flip(s): r = dict(s); r['P'] = s['P'][:, ::-1]; r['N'] = -s['N'][:, ::-1]; return r
