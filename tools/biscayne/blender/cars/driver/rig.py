"""Joints, weights and grips of the driver's left arm (arm0.npz of skin.py -> arm1.npz). Frame from here on: x to the driver's left, y up, z ahead, metres (a man of 1.79 m)."""
import os, sys, math, time, numpy as np; from scipy.optimize import minimize
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from skin import A, un
SC = 1.065; turn = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
FN = ['point', 'middle', 'ring', 'pink']; NAMES = ['upper', 'fore0', 'fore1', 'fore2', 'fore3', 'hand', 'thumb1', 'thumb2', 'thumb3'] + [f + k for f in FN[:2] for k in '123'] + ['palm'] + [f + k for f in FN[2:] for k in '123']; IX = {n: i for i, n in enumerate(NAMES)}
PAR = {n: -1 for n in NAMES}; PAR.update({'fore0': 'upper', 'fore1': 'fore0', 'fore2': 'fore0', 'fore3': 'fore0', 'hand': 'fore3', 'thumb1': 'hand', 'thumb2': 'thumb1', 'thumb3': 'thumb2', 'palm': 'hand'}); [PAR.update({f + '1': 'hand' if f in FN[:2] else 'palm', f + '2': f + '1', f + '3': f + '2'}) for f in FN]; PARENT = [IX[PAR[n]] if PAR[n] != -1 else -1 for n in NAMES]
def load():
    d = np.load(A + 'arm0.npz'); V = turn(d['V1']) * SC; N = turn(d['N1']); J = {k[2:]: turn(d[k]) * SC for k in d.files if k.startswith('J_')}; F, fs = d['F1'], d['fs1']
    own = lambda *s: np.unique(F[np.isin(fs, s)]); cen = lambda a, b: V[np.intersect1d(own(a), own(b))].mean(0)
    ring = V[own(12)]; low = ring[ring[:, 1] < np.percentile(ring[:, 1], 6)].mean(0); J['hand'] = cen(12, 9) + un(J['middle1'] - cen(12, 9)) * .004; el = cen(12, 21); J['fore0'] = el + np.array([0, .005, -.012]); up = V[own(21)]; J['upper'] = np.array([.155, 1.352, .0]) * SC; J['thumb1'] = J['hand'] + un(J['thumb2'] - J['hand']) * np.linalg.norm(J['thumb2'] - J['hand']) * .30 + un(J['thumb2'] - J['middle1']) * .003; J['palm'] = J['hand'] + (J['ring1'] + J['pink1'] - 2 * J['hand']) * .5 * .12
    # knuckles lie under the back of the hand, not in the middle of the flesh: pull them out toward it a little
    return d, V, N, J
def weigh(d, V, J):
    F, fs = d['F1'], d['fs1']; n = len(V); W = np.zeros((n, len(NAMES))); sets = {'point': (76, 77, 78, 79), 'middle': (72, 73, 74, 75), 'ring': (68, 69, 70, 71), 'pink': (64, 65, 66, 67), 'thumb': (80, 81, 82, 83)}; mem = {k: np.isin(np.arange(n), np.unique(F[np.isin(fs, s)])) for k, s in sets.items()}; hand = np.isin(np.arange(n), np.unique(F[~np.isin(fs, (12, 21))])); axis = un(J['hand'] - J['fore0'])
    # the forearm turns about itself bit by bit from elbow to wrist
    L = np.linalg.norm(J['hand'] - J['fore0']); s = (V - J['fore0']) @ axis / L; k = np.clip((s - .12) / .83, 0, 1) * 3; fore = np.stack([np.clip(1 - np.abs(k - i), 0, 1) for i in range(4)], 1); ax2 = un(J['fore0'] - J['upper']); bis = un(ax2 + axis); g = ss(-.035, .035, (V - J['fore0']) @ bis); g[hand] = 1; W[:, 0] = 1 - g; W[:, 1:5] = fore * g[:, None]
    hx = un(J['middle1'] - J['hand']); h = ss(-.020, .014, (V - J['hand']) @ un(hx + axis)); W[:, 1:5] *= (1 - h)[:, None]
    # fingers: g(k) = has this place gone beyond joint k
    def past(f, i, w): a = J[f + str(i)]; b = J[f + (str(i + 1) if i < 3 else 'tip')]; c = J[f + str(i - 1)] if i > 1 else (J['hand'] if f != 'thumb' else J['hand']); return ss(-w, w, (V - a) @ un(un(a - c) + un(b - a)))
    lat = np.stack([np.linalg.norm((V - J[f + '1']) - np.outer((V - J[f + '1']) @ un(J[f + '2'] - J[f + '1']), un(J[f + '2'] - J[f + '1'])), axis=1) for f in FN], 1); share = np.exp(-(lat / .0075) ** 2 * .5); share /= share.sum(1, keepdims=True) + 1e-9
    for i, f in enumerate(FN):
        for j, o in enumerate(FN):
            if i != j: share[mem[o] & ~mem[f], i] = 0
        share[mem[f] & ~np.any([mem[o] for o in FN if o != f], axis=0)] = np.eye(4)[i]
    rest = h.copy(); # thumb first: its ball moves with the bone in it
    a, b = J['thumb1'], J['thumb2']; q = np.clip((V - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1.0)[:, None]; dt = np.linalg.norm(V - a - q * (b - a), axis=1); a2, b2 = J['hand'], J['point1']; q2 = np.clip((V - a2) @ (b2 - a2) / ((b2 - a2) @ (b2 - a2)), 0, 1)[:, None]; di = np.linalg.norm(V - a2 - q2 * (b2 - a2), axis=1); ball = ss(-.45, .55, (di - dt) / (di + dt + .004) * 1.6) * ss(-.002, .022, (V - a) @ un(b - a)); ball[mem['thumb']] = np.maximum(ball[mem['thumb']], 1); [ball.__setitem__(mem[f], 0) for f in FN]
    t2, t3 = past('thumb', 2, .010), past('thumb', 3, .0065); t2 *= np.where(mem['thumb'], 1, ball); t3 *= mem['thumb']; W[:, IX['thumb1']] = rest * ball * (1 - t2); W[:, IX['thumb2']] = rest * ball * t2 * (1 - t3); W[:, IX['thumb3']] = rest * ball * t3; rest *= 1 - ball
    pal = np.zeros(n)
    for i, f in enumerate(FN):
        g1, g2, g3 = past(f, 1, .012), past(f, 2, .0068), past(f, 3, .0055); w = rest * share[:, i]; W[:, IX[f + '1']] = w * g1 * (1 - g2); W[:, IX[f + '2']] = w * g1 * g2 * (1 - g3); W[:, IX[f + '3']] = w * g1 * g2 * g3; r = w * (1 - g1); (pal.__iadd__(r) if i > 1 else W[:, IX['hand']].__iadd__(r))
    along = ss(.15, .75, (V - J['hand']) @ hx / np.linalg.norm(J['middle1'] - J['hand'])); W[:, IX['palm']] = pal * along; W[:, IX['hand']] += pal * (1 - along); W /= W.sum(1, keepdims=True); 
    # smooth over the mesh, then keep four
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]); E = np.concatenate([E, E[:, ::-1]]); deg = np.bincount(E[:, 0], minlength=n)[:, None]
    for _ in range(3): S = np.zeros_like(W); np.add.at(S, E[:, 0], W[E[:, 1]]); W = .5 * W + .5 * S / deg
    o = np.argsort(-W, 1)[:, 4:]; np.put_along_axis(W, o, 0, 1); W /= W.sum(1, keepdims=True); return W, E, deg
def rot(ax, a): x, y, z = ax; c, s = math.cos(a), math.sin(a); C = 1 - c; return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
class Hand:
    def __init__(s):
        s.d, s.V, s.N, s.J = load(); s.W, s.E, s.deg = weigh(s.d, s.V, s.J); J = s.J; s.H = np.array([J[n] if n in J else (J['fore0'] + (J['hand'] - J['fore0']) * (.12 + .83 * int(n[4]) / 3) if n.startswith('fore') else J['hand']) for n in NAMES])
        s.f = un((J['point1'] + J['pink1']) / 2 - J['hand']); a = J['point1'] - J['pink1']; s.a = un(a - s.f * (a @ s.f)); s.n = np.cross(s.f, s.a); bent = J['middletip'] - J['middle1']; s.sign = 1 if bent @ s.n > 0 else -1; s.n = s.n * s.sign; s.F0 = np.stack([s.f, s.a, s.n], 1)  # fingers, thumb side, out of the palm
        s.flex = {f: un(np.cross(un(J[f + '2'] - J[f + '1']), s.n)) for f in FN}; s.side = {f: s.n for f in FN}
        td = un(J['thumb3'] - J['thumb2']); s.t1 = un(np.cross(td, s.n)); s.t2 = s.n; s.t3 = td; s.tf = un(np.cross(un(J['thumb3'] - J['thumb2']), un(s.a * -1 + s.n * .6)))
        s.ids = {}; hv = s.W[:, 5:].sum(1) > .5; s.hand = np.where(hv)[0]
    def quats(s, x):
        """x: 4 fingers x (spread, bend1, bend2, bend3), thumb (5), palm (1) -> rotation of each joint in the resting frame"""
        Q = {}
        for i, f in enumerate(FN): sp, b1, b2, b3 = x[i * 4:i * 4 + 4]; Q[IX[f + '1']] = rot(s.side[f], sp) @ rot(s.flex[f], b1); Q[IX[f + '2']] = rot(s.flex[f], b2); Q[IX[f + '3']] = rot(s.flex[f], b3)
        t = x[16:21]; Q[IX['thumb1']] = rot(s.t1, t[0]) @ rot(s.t2, t[1]) @ rot(s.t3, t[2]); Q[IX['thumb2']] = rot(s.tf, t[3]); Q[IX['thumb3']] = rot(s.tf, t[4]); Q[IX['palm']] = rot(s.f, x[21]); return Q
    def mats(s, Q, root=None):
        M = np.zeros((len(NAMES), 4, 4)); M[:] = np.eye(4)
        if root is not None: M[:6] = root
        for j in range(6, len(NAMES)): B = np.eye(4); R = Q.get(j, np.eye(3)); B[:3, :3] = R; B[:3, 3] = s.H[j] - R @ s.H[j]; M[j] = M[PARENT[j]] @ B
        return M
    def move(s, M, ix, V=None): h = np.c_[(s.V if V is None else V)[ix], np.ones(len(ix))]; B = (s.W[ix] @ M[:, :3].reshape(len(M), 12)).reshape(-1, 3, 4); return (B @ h[:, :, None])[:, :, 0]
# ---- the rim, seen by the left hand: x = out from the hub, y = along the rim toward twelve o'clock, z = away from the driver; origin in the middle of the tube
def rim(R, ra, rb): 
    def f(p): q = np.hypot(p[:, 0] + R, p[:, 1]) - R; k = np.hypot(q / ra, p[:, 2] / rb) + 1e-9; g = np.hypot(q / ra ** 2, p[:, 2] / rb ** 2) + 1e-9; return k * (k - 1) / g
    return f
def solve(h, sdf, f, n, at, x0, w, it=400, say=''):
    J = h.J; ids = h.hand; rng = np.random.default_rng(1); W = h.W; pads = {}
    for k in ('thumb', *FN):  # the soft side of each bone's tip half
        v = ids[W[ids, IX[k + '3']] > .75]; nn = h.N[v] @ (h.n if k != 'thumb' else un(h.n * .5 + h.a * -1 + 0)); c = h.V[v][nn > .5]; pads[k + '3'] = v[nn > .55]
        if k != 'thumb': v = ids[W[ids, IX[k + '2']] > .75]; pads[k + '2'] = v[h.N[v] @ h.n > .6]; v = ids[W[ids, IX[k + '1']] > .75]; pads[k + '1'] = v[h.N[v] @ h.n > .6]
    v = ids[(W[ids, IX['hand']] + W[ids, IX['palm']]) > .7]; q = (h.V[v] - J['hand']) @ h.f / np.linalg.norm(J['middle1'] - J['hand']); pads['palm'] = v[(h.N[v] @ h.n > .6) & (q > .45) & (q < 1.05)]
    keys = list(pads); sel = np.unique(np.concatenate([ids[::2], *pads.values()])); at_ = {k: np.searchsorted(sel, pads[k]) for k in keys}; f = un(np.array(f, float)); n = np.array(n, float); n = un(n - f * (n @ f)); a = np.cross(n, f) * h.sign; R0 = np.stack([f, a, n], 1) @ h.F0.T; mid = J['middle1'] * .55 + J['ring1'] * .45 - h.f * .012 + h.n * .012
    lo = np.array([-.25, -.35, -.05, -.05] * 4); hi = np.array([.25, 1.45, 1.85, 1.15] * 4)
    def root(y): v = y[:3]; an = np.linalg.norm(v); R = (rot(v / an, an) if an > 1e-9 else np.eye(3)) @ R0; B = np.eye(4); B[:3, :3] = R; B[:3, 3] = np.array(at) + y[3:6] * .02 - R @ mid; return B
    def cost(y):
        x = y[6:]; M = h.mats(h.quats(x), root(y)); P = h.move(M, sel); d = sdf(P); c = w.get('deep', 9e4) * (np.clip(-.0004 - d, 0, None) ** 2).sum()
        for k in keys: dd = np.sort(d[at_[k]])[:max(6, len(at_[k]) // 3)]; c += w['touch'].get(k, w['touch'].get(k[-1], .0)) * 4e5 * (np.clip(dd - .0002, 0, None) ** 2).mean()
        c += 6 * (y[:3] ** 2).sum() * w.get('turn', 1) + .02 * (y[3:6] ** 2).sum(); u = x[:16]; c += 60 * (np.clip(lo - u, 0, None) ** 2 + np.clip(u - hi, 0, None) ** 2).sum() + .25 * ((u - x0[:16]) ** 2).sum() + .9 * (u[::4] ** 2).sum() + .8 * ((x[16:21] - x0[16:21]) ** 2).sum() + 3 * (x[21] - x0[21]) ** 2
        T = [[(M[IX[g + '1'], :3] @ np.r_[(J[g + '1'] + J[g + '2']) / 2, 1]), (M[IX[g + '2'], :3] @ np.r_[J[g + '2'], 1]), (M[IX[g + '2'], :3] @ np.r_[(J[g + '2'] + J[g + '3']) / 2, 1]), (M[IX[g + '3'], :3] @ np.r_[J[g + '3'], 1]), (M[IX[g + '3'], :3] @ np.r_[J[g + 'tip'] * .6 + J[g + '3'] * .4, 1])] for g in FN]
        for i in range(3): e = min(np.linalg.norm(p - q) for p in T[i][1:] for q in T[i + 1][1:]); c += 9e4 * max(0, .0158 - e) ** 2; e2 = np.linalg.norm(np.array(T[i]) - np.array(T[i + 1]), axis=1); c += 2.5e3 * (np.clip(.0165 - e2, 0, None) ** 2).sum() + 6e2 * (np.clip(e2 - .021, 0, None) ** 2).sum()
        if 'tip' in w: tp = M[IX['thumb3'], :3] @ np.r_[J['thumbtip'], 1]; c += w.get('tipk', 1.5e3) * (np.array(w['tipw']) * (tp - np.array(w['tip'])) ** 2).sum()
        b = u.reshape(4, 4); c += .6 * (np.diff(b[:, 1]) ** 2).sum() + .5 * (np.diff(b[:, 2]) ** 2).sum() + .9 * ((b[:, 3] - .55 * b[:, 2]) ** 2).sum(); return c
    y = np.r_[np.zeros(6), x0]; t = time.time(); r = minimize(cost, y, method='L-BFGS-B', options=dict(maxiter=it, maxfun=it * 40, eps=2e-4)); y = r.x; M = h.mats(h.quats(y[6:]), root(y)); d = sdf(h.move(M, ids)); print(say, 'cost', round(cost(np.r_[np.zeros(6), x0]), 2), '->', round(r.fun, 3), f'{time.time() - t:.0f}s deepest {d.min() * 1000:.1f} mm', 'bends', np.degrees(y[6:22]).round().reshape(4, 4).tolist(), 'thumb', np.degrees(y[22:27]).round().tolist(), 'turned', y[:3].round(2), flush=True); return y[6:], root(y), M
if __name__ == '__main__':
    h = Hand(); print({k: v.round(3).tolist() for k, v in h.J.items()}); print('f', h.f, 'a', h.a, 'n', h.n, h.sign); bad = (h.W.sum(1) < .999).sum(); print('weights', bad, len(h.V)); X0 = np.array([.0, .75, 1.0, .5] * 4 + [0, 0, 0, .1, .2] + [.08], float)
    T = {'1': .25, '2': .7, '3': 1., 'palm': 1.2, 'thumb3': .5}
    x, B, M = solve(h, rim(.181, .0158, .0172), (.15, .72, .66), (-.75, 0, .66), (.0158 + .004, 0, -.004), X0, dict(touch=T), say='grip'); np.savez(A + 'grip_try.npz', P=h.move(M, np.arange(len(h.V))), F=h.d['F1'], x=x, B=B, M=M)
