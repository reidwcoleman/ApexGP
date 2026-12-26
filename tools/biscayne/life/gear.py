"""What people have with them that the people part does not draw: two dogs, a rented scooter, a longboard, a rain umbrella. Modelled here from round cones and turned shapes.
assets-src/biscayne/venv/bin/python tools/biscayne/life/gear.py  ->  public/biscayne/life/gear.binz
Per corner: pos f32x3 (metres, +z ahead, y up, 0 = ground), nrm i8x3, col u8x4 (sRGB, roughness), part u8x4 (what moves with it: 0 nothing, 1-4 legs FL FR RL RR, 5 head, 6 tail, 7 front wheel, 8 rear wheel; how much 0..255; takes the owner's colour 0/255; spare)"""
import sys, numpy as np; sys.path.insert(0, 'tools/biscayne'); import bx
from scipy import ndimage as nd
rnd = np.random.default_rng(4); OUT = {}; META = {}

def rcone(P, a, b, ra, rb):
    """distance to a capsule whose radius goes from ra to rb"""
    a, b = np.array(a, float), np.array(b, float); u = b - a; t = np.clip(((P - a) @ u) / (u @ u + 1e-9), 0, 1); return np.linalg.norm(P - a - t[..., None] * u, axis=-1) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)

def nets(F, o, s):
    """naive surface nets of a sampled field"""
    S = F < 0; X, Y, Z = np.array(F.shape) - 1; c = np.stack([S[i:i + X, j:j + Y, k:k + Z] for i in (0, 1) for j in (0, 1) for k in (0, 1)], -1); m = c.any(-1) & ~c.all(-1); ix = -np.ones((X, Y, Z), int); cells = np.argwhere(m); ix[m] = np.arange(len(cells)); acc = np.zeros((len(cells), 3)); n = np.zeros(len(cells)); C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for a in range(8):
        for b in range(a + 1, 8):
            d = np.abs(np.array(C[a]) - C[b]);
            if d.sum() != 1: continue
            fa = F[tuple((cells + C[a]).T)]; fb = F[tuple((cells + C[b]).T)]; hit = (fa < 0) != (fb < 0); t = np.where(hit, fa / (fa - fb + 1e-12), 0)[:, None]; acc += np.where(hit[:, None], np.array(C[a]) + (np.array(C[b]) - C[a]) * t, 0); n += hit
    V = (cells + acc / n[:, None]) * s + o; Q = []
    for ax in range(3):
        e = np.zeros(3, int); e[ax] = 1; u, v = np.roll(e, 1), np.roll(e, 2); g = np.argwhere(S[tuple(slice(0, d - q) for d, q in zip(F.shape, e))] != S[tuple(slice(q, d) for d, q in zip(F.shape, e))]); g = g[(g[:, (ax + 1) % 3] > 0) & (g[:, (ax + 2) % 3] > 0)]; g = g[(g < np.array(F.shape) - 1).all(1)]
        a, b, c_, d = (ix[tuple((g - q).T)] for q in (0 * e, u, u + v, v)); ins = S[tuple(g.T)]; q = np.stack([a, b, c_, d], 1); q = np.where(ins[:, None], q, q[:, ::-1]); Q.append(q[(q >= 0).all(1)])
    Q = np.concatenate(Q); return V, np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])

def dog(name, s, leg, fat, fur, muzzle, ear, tail, vox, coat):
    """s = size; leg, fat, fur = lengths and thickness against a labrador"""
    L = .40 * leg; y = lambda h: h - .40 + L                                    # everything above the legs moves with their length
    body = [((0, y(.415), .20), (0, y(.43), -.10), .137 * fat, .112 * fat), ((0, y(.43), -.10), (0, y(.45), -.27), .112 * fat, .118 * fat), ((0, y(.40), .245), (0, y(.44), .24), .095 * fat, .10 * fat)]
    head = [((0, y(.47), .27), (0, y(.60), .405), .10 * fat, .072 * fat), ((0, y(.655), .45), (0, y(.66), .475), .073 + fur * .5, .07 + fur * .4), ((0, y(.64), .52), (0, y(.622), .52 + .115 * muzzle), .046 + fur * .3, .032 + fur * .25), ((0, y(.60), .50), (0, y(.598), .52 + .09 * muzzle), .03, .022)]
    ears = [((q * .058, y(.705), .45), (q * .094, y(.705 - .085 * ear), .462), .017 + fur * .3, .021 + fur * .5) for q in (-1, 1)]; tl = [((0, y(.505), -.35), (0, y(.55), -.47), .031 + fur, .024 + fur), ((0, y(.55), -.47), (0, y(.55) + .10 * tail, -.47 - .09 * (2 - tail)), .024 + fur, .012 + fur)]
    k = leg; legs = []
    for q, x in ((1, .078), (2, -.078)): legs += [(q, ((x * .8, L * 1.0, .20), (x, .27 * k, .165), .062 * fat, .036 + fur * .6)), (q, ((x, .27 * k, .165), (x, .10 * k, .19), .034 + fur * .6, .024 + fur * .6)), (q, ((x, .10 * k, .19), (x, .028, .205), .024 + fur * .6, .027 + fur * .3)), (q, ((x, .026, .205), (x, .024, .235), .027 + fur * .2, .023 + fur * .2))]
    for q, x in ((3, .074), (4, -.074)): legs += [(q, ((x * .8, L * 1.04, -.26), (x, .275 * k, -.205), .08 * fat, .05 + fur * .6)), (q, ((x, .275 * k, -.205), (x, .15 * k, -.325), .047 + fur * .6, .026 + fur * .6)), (q, ((x, .15 * k, -.325), (x, .03, -.30), .025 + fur * .6, .027 + fur * .3)), (q, ((x, .026, -.30), (x, .024, -.268), .027 + fur * .2, .023 + fur * .2))]
    def field(P):
        d = np.full(P.shape[:-1], 9.)
        for g, kk in ((body, .05), (head, .045), (ears, .014), (tl, .03), ([c for _, c in legs], .03)):
            for c in g: d = smin(d, rcone(P, *c), kk)
        return d
    res = []
    for lod, v in enumerate((vox, vox * 2.1)):
        lo, hi = np.array([-.2, -.02, -.72]), np.array([.2, y(.82), .72]); g = np.stack(np.meshgrid(*[np.arange(a, b, v) for a, b in zip(lo, hi)], indexing='ij'), -1); F = field(g); N3 = nd.gaussian_filter(rnd.normal(size=F.shape), 1.1 if lod == 0 else .8); F += N3 / N3.std() * fur * .22; V, T = nets(F, lo, v); e = 1e-3; n = np.stack([field(V + np.eye(3)[i] * e) - field(V - np.eye(3)[i] * e) for i in range(3)], -1); n += np.stack([nd.map_coordinates(N3, ((V + np.eye(3)[i] * v * .7) - lo).T / v, order=1) - nd.map_coordinates(N3, ((V - np.eye(3)[i] * v * .7) - lo).T / v, order=1) for i in range(3)], -1) / N3.std() * fur * .05 / e * 1e-3 * 1.5; n /= np.linalg.norm(n, axis=1, keepdims=True)
        a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; flip = (np.cross(b - a, c - a) * (n[T[:, 0]] + n[T[:, 1]])).sum(1) < 0; T[flip] = T[flip][:, ::-1]
        # which bone: legs below the body, head from the neck on, tail
        D = {q: np.min([rcone(V, *cc) for qq, cc in legs if qq == q], 0) for q in (1, 2, 3, 4)}; near = np.stack([D[q] for q in (1, 2, 3, 4)], 1); part = near.argmin(1) + 1; w = np.clip((L * .98 - V[:, 1]) / (.17 * leg), 0, 1) * (near.min(1) < np.min([rcone(V, *cc) for cc in body], 0) + .02); hd = np.clip((V[:, 2] - .30) / .11, 0, 1) * np.clip((V[:, 1] - y(.48)) / .08, 0, 1); tw = np.clip((-.36 - V[:, 2]) / .07, 0, 1) * (V[:, 1] > y(.44)); part = np.where(hd > w, 5, np.where(tw > w, 6, part)); w = np.maximum(np.maximum(w, hd), tw)
        # the coat
        f = nd.gaussian_filter(rnd.normal(size=F.shape), (.8, 1.6, 2.2)); f = nd.map_coordinates(f / f.std(), (V - lo).T / v, order=1); C = np.tile(np.array(coat[0], float), (len(V), 1)); belly = np.clip(-n[:, 1] * 1.4, 0, 1) * (V[:, 1] > .1); C += (np.array(coat[1], float) - C) * np.clip(belly + np.clip((.10 - V[:, 1]) / .06, 0, 1) * .8, 0, 1)[:, None]; back = np.clip(n[:, 1] * 1.2 - .1, 0, 1)[:, None]; C += (np.array(coat[2], float) - C) * back * .7; muz = np.clip((V[:, 2] - .55) / .06, 0, 1)[:, None] * (V[:, 1] > y(.5))[:, None]; C += (np.array(coat[3], float) - C) * muz * .8; C *= (1 + .045 * f)[:, None]; ro = np.full(len(V), 200)
        def dot(p, r, col, rough): k_ = np.linalg.norm(V - np.array(p), axis=1) < r; C[k_] = col; ro[k_] = rough
        dot((0, y(.632), .55 + .115 * muzzle), .021 + .012 * lod, (22, 18, 18), 70); [dot((q * .042, y(.682), .513), .0135 + .008 * lod, (14, 10, 9), 30) for q in (-1, 1)]
        ce = np.linalg.norm(V[:, :2] - np.array([0, y(.535)]), axis=1); neck = np.abs((V - np.array([0, y(.545), .335])) @ np.array([0, .69, .72])) < .013 + .008 * lod; col = neck & (hd > .05) & (V[:, 1] > y(.44)); own = np.zeros(len(V)); own[col] = 255; C[col] = 235; ro[col] = 110; del ce
        res.append((V * s, n, C, ro, part, w * 255, own, T))
    for lod, r in enumerate(res): put(name, lod, *r)

def put(name, lod, V, n, C, ro, part, w, own, T):
    k = f'{name}{lod}'; OUT[k + 'p'] = (V.astype('f4'), 3); OUT[k + 'n'] = (np.clip(np.round(n * 127), -127, 127).astype('i1'), 3); OUT[k + 'c'] = (np.clip(np.c_[C, ro], 0, 255).astype('u1'), 4); OUT[k + 'm'] = (np.c_[part, w, own, 0 * w].astype('u1'), 4); OUT[k + 'i'] = (T.astype('u4').ravel(), 1); print(k, len(V), 'corners', len(T), 'triangles', np.round(V.min(0), 2), np.round(V.max(0), 2)); META[k] = len(T)

class Mesh:
    """hard things from tubes, turned shapes and boxes"""
    def __init__(s): s.v, s.n, s.c, s.r, s.p, s.o, s.t, s.k = [], [], [], [], [], [], [], 0; s.col, s.rough, s.part, s.own = (40, 42, 45), 110, 0, 0
    def grid(s, P, close=False, flip=False):
        P = np.asarray(P, float); a, b = P.shape[:2]; du = np.gradient(P, axis=0) if a > 2 else np.repeat((P[1:] - P[:1]), 2, 0); dv = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) if close else np.gradient(P, axis=1); n = np.cross(dv, du); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9; n = -n if flip else n; i = np.arange(a * b).reshape(a, b); j = np.roll(i, -1, 1) if close else None
        A, B = (i, j) if close else (i[:, :-1], i[:, 1:]); q = np.stack([A[:-1], B[:-1], B[1:], A[1:]], -1).reshape(-1, 4); q = q[:, ::-1] if not flip else q; s.add(P.reshape(-1, 3), n.reshape(-1, 3), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
    def add(s, V, n, T):
        # outside is where the normals point
        a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; f = (np.cross(b - a, c - a) * n[T].sum(1)).sum(1) < 0; T = T.copy(); T[f] = T[f][:, ::-1]; m = len(V); s.v.append(V); s.n.append(n); s.c.append(np.tile(s.col, (m, 1))); s.r.append(np.full(m, s.rough)); s.p.append(np.full(m, s.part)); s.o.append(np.full(m, s.own)); s.t.append(T + s.k); s.k += m
    def tube(s, P, r, n=8):
        P = np.asarray(P, float); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); u = np.cross(d, [0, 0, 1.]); bad = np.linalg.norm(u, axis=1) < .1; u[bad] = np.cross(d[bad], [1., 0, 0]); u /= np.linalg.norm(u, axis=1, keepdims=True); w = np.cross(d, u); a = np.arange(n) / n * 2 * np.pi; r = np.broadcast_to(np.asarray(r, float), len(P)); R = u[:, None] * np.cos(a)[None, :, None] + w[:, None] * np.sin(a)[None, :, None]; G = P[:, None] + R * r[:, None, None]; i = np.arange(len(P) * n).reshape(len(P), n); j = np.roll(i, -1, 1); q = np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4); s.add(G.reshape(-1, 3), R.reshape(-1, 3), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
    def box(s, c, b, r=0):
        c, h = np.array(c, float), np.array(b, float) / 2
        for ax in range(3):
            for g in (-1, 1):
                n = np.zeros(3); n[ax] = g; u, v = np.eye(3)[(ax + 1) % 3], np.eye(3)[(ax + 2) % 3]; V = np.array([c + n * h + (u * a) * h + (v * d) * h for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); s.add(V, np.tile(n, (4, 1)), np.array([[0, 1, 2], [0, 2, 3]]))
    def wheel(s, c, R, w, n=20):
        """axle along x"""
        prof = [(0, w * .45), (R * .55, w * .5), (R * .85, w * .5), (R, w * .22), (R, -w * .22), (R * .85, -w * .5), (R * .55, -w * .5), (0, -w * .45)]; a = np.arange(n + 1) / n * 2 * np.pi; s.grid([[(c[0] + x, c[1] + r * np.cos(t), c[2] + r * np.sin(t)) for t in a] for r, x in prof])
    def out(s, name): put(name, 0, np.concatenate(s.v), np.concatenate(s.n), np.concatenate(s.c), np.concatenate(s.r), np.concatenate(s.p), np.full(s.k, 255), np.concatenate(s.o), np.concatenate(s.t))

lab = ((176, 152, 120), (204, 190, 166), (150, 122, 90), (164, 136, 104)); dog('labrador', 1.0, 1.0, 1.0, .004, 1.0, 1.0, 1.0, .017, lab)
white = ((226, 220, 208), (236, 232, 224), (214, 204, 188), (228, 220, 206)); dog('terrier', .62, .72, 1.22, .022, .62, .8, 1.7, .018, white)

m = Mesh(); m.col, m.rough = (34, 36, 38), 120; m.box((0, .125, -.02), (.155, .045, .60)); m.col = (22, 22, 23); m.rough = 225; m.box((0, .150, -.04), (.135, .006, .50)); m.own = 255; m.col, m.rough = (235, 235, 235), 90; m.tube([(0, .17, .37), (0, .66, .345), (0, 1.15, .315)], .023, 10); m.box((0, .118, -.29), (.12, .05, .12)); m.own = 0; m.col, m.rough = (30, 31, 33), 100; m.tube([(0, .14, .30), (0, .19, .36), (0, .25, .36)], .03, 8); m.tube([(-.04, .10, .40), (-.04, .20, .37), (.04, .20, .37), (.04, .10, .40)], .012, 6); t = np.linspace(-1, 1, 9); m.tube(np.stack([t * .23, 1.165 - .0 * t, .31 - .03 * t ** 2], 1), .013, 8); m.col, m.rough = (18, 18, 18), 210
for q in (-1, 1): m.tube([(q * .15, 1.165, .298), (q * .245, 1.165, .277)], .018, 8)
m.col, m.rough = (200, 204, 206), 60; m.box((0, 1.195, .325), (.07, .04, .05)); m.col = (250, 250, 240); m.box((0, 1.10, .345), (.035, .03, .02)); m.col = (170, 14, 14); m.box((0, .135, -.355), (.05, .022, .012)); m.col, m.rough = (24, 24, 25), 215; m.part = 7; m.wheel((0, .108, .41), .108, .05); m.part = 8; m.wheel((0, .108, -.33), .108, .05); m.out('scooter')

m = Mesh(); m.col, m.rough = (150, 104, 62), 90; z = np.linspace(-1, 1, 21); wid = .112 * np.sqrt(np.clip(1 - np.abs(z) ** 7, 0, 1)) + .002; bend = .10 + .022 * z ** 2 + .035 * np.clip(np.abs(z) - .82, 0, 1) * 5; x = np.linspace(-1, 1, 5)
m.own = 0; m.grid([[(b * w, y - .006 * b * b * -1, a * .48) for b in x] for a, w, y in zip(z, wid, bend)]); m.col, m.rough = (24, 24, 25), 235; m.grid([[(b * w, y + .011 + .006 * b * b, a * .48) for b in x] for a, w, y in zip(z, wid, bend)], flip=True); m.col = (170, 120, 76); [m.grid([[(q * w, y + h, a * .48) for h in (.006, .017)] for a, w, y in zip(z, wid, bend)], flip=q < 0) for q in (-1, 1)]
for zc, p in ((.30, 7), (-.30, 8)):
    m.part = 0; m.col, m.rough = (150, 153, 156), 80; m.box((0, .075, zc), (.05, .05, .07)); m.tube([(-.12, .052, zc), (.12, .052, zc)], .009, 6); m.own = 255; m.col, m.rough = (240, 240, 240), 100
    for q in (-1, 1): m.wheel((q * .098, .035, zc), .035, .045, 12)
    m.own = 0
m.out('board')

m = Mesh(); m.own = 255; m.col, m.rough = (235, 235, 235), 150; R, H = .53, .24; N = 8; prof = np.linspace(0, 1, 6)      # the hand is at 0,0,0
rim = []; G = []
for u in prof:
    row = []
    for i in range(N):
        a0, a1 = i / N * 2 * np.pi, (i + 1) / N * 2 * np.pi
        for q in np.linspace(0, 1, 5)[:-1]: sag = 1 - .10 * u * 4 * q * (1 - q); r = R * np.sin(u * 1.25) / np.sin(1.25); row.append(((np.cos(a0) * (1 - q) + np.cos(a1) * q) * r * sag, .50 + H * (np.cos(u * 1.25) - np.cos(1.25)) / (1 - np.cos(1.25)) - .012 * u * 4 * q * (1 - q), (np.sin(a0) * (1 - q) + np.sin(a1) * q) * r * sag))
    G.append(row)
m.grid(G, close=True); m.col = (190, 190, 190); m.grid(np.array(G) - [0, .004, 0], close=True, flip=True); m.own = 0; m.col, m.rough = (60, 62, 64), 70; m.tube([(0, -.1, 0), (0, .78, 0)], .006, 6); m.col, m.rough = (28, 24, 22), 140; m.tube([(0, .06, 0), (0, -.10, 0), (0, -.13, .02), (0, -.12, .045)], .013, 7); m.col = (90, 92, 95)
for i in range(N): a = i / N * 2 * np.pi; m.tube([(0, .715, 0), (np.cos(a) * R * .55, .665, np.sin(a) * R * .55), (np.cos(a) * R * .98, .498, np.sin(a) * R * .98)], .003, 3)
m.out('umbrella')
bx.write('public/biscayne/life/gear.binz', {k: v[0].reshape(-1, v[1]) if v[1] > 1 else v[0] for k, v in OUT.items()}, META)
import os; print(os.path.getsize('public/biscayne/life/gear.binz') / 1e3, 'KB')
