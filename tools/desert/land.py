"""The desert itself: canyon country laid round the trail. Ledges of sandstone, buttes, a canyon to jump, a slot to ride, mesas out to the horizon,
and everything people brought: take-offs of planks, flags, a start hut, a finish. Runs inside Blender (blender/venice/build.py) or by itself to look at the shape:
    assets-src/venice/venv/bin/python tools/desert/land.py --plot out.png"""
import numpy as np, json, math, os, sys, random
H_ = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H_ + '/../venice')
import cv2
from scipy.spatial import cKDTree, Delaunay
from scipy.ndimage import gaussian_filter, map_coordinates
from mesh import Mesh, M, Frame, box, tube, fquad
B = H_ + '/../../assets-src/desert/build/'; C = np.load(B + 'course.npz'); p, h, z, o, kind, kw, slr = C['p'], C['h'], C['z'], C['o'], C['kind'], C['kw'], C['sl']; J = json.loads(str(C['jumps'])); fin = float(C['fin']); DS = .2; W = 6.; ND = o.shape[1]; D = np.linspace(W, -W, ND); n = len(p); nrm = np.c_[-np.sin(h), np.cos(h)]; tan = np.c_[np.cos(h), np.sin(h)]
rng = np.random.default_rng(21); R = random.Random(4); I = lambda s: int(min(n - 1, max(0, round(s / DS)))); at = lambda s, d=0.: p[I(s)] + nrm[I(s)] * d
gs = lambda s, d=0.: float(z[I(s)] + np.interp(-d, -D, o[I(s)])); JN = {j['name']: j for j in J}; slot = slr > 1
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(X, Y, cell, seed, oct=4, ridge=False):
    r = np.random.default_rng(seed); G = r.random((256, 256)).astype(np.float32); v = np.zeros(X.shape, np.float32); a = 1.; t = 0
    for k in range(oct):
        f = 2 ** k / cell; ca, sa = math.cos(.6 + k * 1.1), math.sin(.6 + k * 1.1); u, w = (X * ca - Y * sa) * f + 37.7 * k + 1000, (X * sa + Y * ca) * f + 91.3 * k + 1000; iu, iw = np.floor(u), np.floor(w); fu, fw = u - iu, w - iw; q = map_coordinates(G, [iw + fw * fw * (3 - 2 * fw), iu + fu * fu * (3 - 2 * fu)], order=1, mode='grid-wrap'); q = np.abs(q * 2 - 1) if ridge else q; v += a * q; t += a; a *= .5
    return v / t
# ---- the layers of stone: soft ones weather back to a slope, hard ones stand as walls
bed = np.cumsum(np.r_[0, np.random.default_rng(8).uniform(3.2, 9.5, 400)]) - 900
def ledge(Z):
    i = np.clip(np.searchsorted(bed, Z) - 1, 0, len(bed) - 2); t = (Z - bed[i]) / (bed[i + 1] - bed[i]); hard = np.random.default_rng(3).uniform(.55, .82, len(bed))[i]; u = np.where(t < hard, t / hard * .22, .22 + (t - hard) / (1 - hard) * .78); return bed[i] + u * (bed[i + 1] - bed[i])
from scipy.ndimage import gaussian_filter1d as g1
MG = 420; lo, hi = p.min(0) - MG, p.max(0) + MG; drop = z.min(); plain = drop - 46
def region(X, Y):
    """the lie of the land for miles: a broken valley floor a long way down, and the mesas on the other side of it"""
    Z = plain + (noise(X, Y, 900, 6, 5) - .5) * 90 + (noise(X, Y, 260, 7, 4, True) - .3) * -34; r = np.hypot(X - p[n // 2, 0], Y - p[n // 2, 1]); far = sm(760, 1500, r)
    m = noise(X, Y, 1500, 9, 4); k = sm(.55, .60, m) * 170 + sm(.62, .66, m) * 190; k2 = sm(.60, .63, noise(X, Y, 620, 12, 3)) * 120; return Z + far * (k + k2) + sm(1700, 4200, r) * sm(.44, .56, noise(X, Y, 2600, 14, 3)) * 620
g = 2.; gx = np.arange(lo[0], hi[0], g); gy = np.arange(lo[1], hi[1], g); X, Y = np.meshgrid(gx, gy); T = cKDTree(p); dist, idx = T.query(np.c_[X.ravel(), Y.ravel()]); dist = dist.reshape(X.shape); idx = idx.reshape(X.shape); dv = np.stack([X, Y], -1) - p[idx]; sd = (dv * nrm[idx]).sum(-1)
gap = np.zeros(n, bool); CG = JN['Canyon gap']; gap[I(CG['s'] - 1):I(CG['s'] + CG['gap'] + 1)] = True; BG = JN['The big one']; gap[I(BG['s'] - 1):I(BG['s'] + BG['gap'] + 1)] = True
zs = np.interp(np.arange(n), np.flatnonzero(~C['air']), z[~C['air']]); base = np.where(gap, zs, z); base = np.array([base[max(0, i - 12):i + 13].mean() for i in range(n)]); OE = o.copy(); OE[gap] = 0
E = base[idx] + map_coordinates(OE, [idx.ravel(), ((W - np.clip(sd, -W, W)) / (2 * W) * (ND - 1)).ravel()], order=1, mode='nearest').reshape(sd.shape); REG = region(X, Y)
# the mountain: a long smooth line down it, and from that line the ground climbs on one side and falls away on the other
ax = g1(p, 40 / DS, axis=0, mode='nearest'); az = g1(zs, 22 / DS, mode='nearest'); ML, MR = g1(C['ml'], 9 / DS, mode='nearest'), g1(C['mr'], 9 / DS, mode='nearest'); TA = cKDTree(ax[::5]); an = np.gradient(ax, axis=0); an /= np.linalg.norm(an, axis=1, keepdims=True); an = np.c_[-an[:, 1], an[:, 0]]
def mountain():
    """every stretch of the trail says how high the land beside it is; near ones are heard loudest, so one flows into the next"""
    k = np.arange(0, n, 40); q = 4; x, y = X[::q, ::q], Y[::q, ::q]; A = np.zeros(x.shape); Wt = np.zeros(x.shape)
    for i in k:
        dx, dy = x - ax[i, 0], y - ax[i, 1]; d = np.sqrt(dx * dx + dy * dy) + 1e-6; c = (dx * an[i, 0] + dy * an[i, 1]) / d; f = .5 + .5 * np.clip(c * 1.5, -1, 1); m = MR[i] + (ML[i] - MR[i]) * f * f * (3 - 2 * f); L = np.where(m > 0, 125., 260.); w = 1 / (d * d + 60.) ** 3.2; A += w * (az[i] + m * L * (1 - np.exp(-d / L))); Wt += w
    return RegularGridInterpolator((gy[::q], gx[::q]), A / Wt, bounds_error=False, fill_value=None, method='linear')(np.c_[Y.ravel(), X.ravel()]).reshape(X.shape)
from scipy.interpolate import RegularGridInterpolator
Zm = gaussian_filter(mountain(), 2); Zm += (noise(X, Y, 190, 44, 3) - .5) * 58 * sm(15, 90, dist) * sm(1200, 1900, idx * DS)
from scipy.sparse import coo_matrix, diags, linalg as sl
def ease(E, fix, q=5):
    """the smoothest sheet through what is fixed (a soap film)"""
    e, f = E[::q, ::q].copy(), fix[::q, ::q].copy(); ny, nx = e.shape; N = nx * ny; f[[0, -1]] = 1; f[:, [0, -1]] = 1; k = np.arange(N).reshape(ny, nx); fr = f.ravel().astype(bool); r_, c_ = [], []
    for a, b in ((k[:, :-1], k[:, 1:]), (k[:-1], k[1:])):
        for u, w in ((a, b), (b, a)): r_.append(u.ravel()); c_.append(w.ravel())
    r_, c_ = np.concatenate(r_), np.concatenate(c_); m = ~fr[r_]; A = coo_matrix((-np.ones(m.sum()), (r_[m], c_[m])), (N, N)).tocsr(); dg = np.where(fr, 1, np.bincount(r_[m], minlength=N)); s = sl.spsolve((A + diags(dg)).tocsc(), np.where(fr, e.ravel(), 0)).reshape(ny, nx)
    return RegularGridInterpolator((gy[::q], gx[::q]), s, bounds_error=False, fill_value=None)(np.c_[Y.ravel(), X.ravel()]).reshape(X.shape)
KK = ease(np.where(dist < 11, E - Zm, 0), (dist < 11) | (dist > 110)); Z = Zm + KK * sm(125, 60, dist)
# close by: a wall of rock over the uphill side of the ledge, and nothing at all under the other
up_ = np.where(sd > 0, ML[idx], MR[idx]); hw = np.clip((noise(X, Y, 34, 51, 3) - .30) * 46, 0, 21) * sm(.75, .95, up_); hd = (4 + 20 * noise(X, Y, 30, 52, 3)) * sm(-.75, -1.0, up_)
wob = (noise(X, Y, 11, 53, 3) - .5) * 5.; Z += hw * sm(7.6, 11.5, dist + np.maximum(wob, -1.2)) * sm(120, 30, dist) - hd * sm(7.2, 13., dist + wob) * sm(150, 40, dist)
outer = np.minimum.reduce([X - lo[0], hi[0] - X, Y - lo[1], hi[1] - Y]); Z = np.maximum(Z, REG) + 6 * np.exp(-np.abs(Z - REG) / 9); far_ = sm(12, 70, dist); Z += far_ * ((noise(X, Y, 118, 30, 4, True) - .33) * -62 * sm(20, 110, dist) + (noise(X, Y, 70, 31, 5, True) - .32) * -20 + (noise(X, Y, 30, 32, 4) - .5) * 9)
Z = Z + sm(8, 24, dist) * (ledge(Z + (noise(X, Y, 60, 50, 2) - .5) * 5) - Z) * .85; Z = Z * (1 - sm(230, 0, outer)) + sm(230, 0, outer) * (REG + .9 * (ledge(REG) - REG)); near = sm(6., 9.2, dist); Z = E * (1 - near) + Z * near
def gorge(Z, s0, L, deep, wide, floor, reach, lead=0.):
    """a canyon across the way: straight-sided, with ledges, wandering off to both sides"""
    c = at(s0 + L / 2); a, b = tan[I(s0)], nrm[I(s0)]; t = (X - c[0]) * b[0] + (Y - c[1]) * b[1]; u = (X - c[0]) * a[0] + (Y - c[1]) * a[1] - np.sin(np.abs(t) / 42) * np.clip(np.abs(t) - 8, 0, 60) * .28; w = L / 2 * (.96 + np.clip(np.abs(t) - 6, 0, 400) * .012) + (noise(X, Y, 14, 60, 3) - .5) * 5 * sm(5, 14, np.abs(t)); x = np.abs(u) / w; prof = np.where(x < .5, sm(.12, .5, x) * .16, .16 + .84 * sm(.5, 1.0, x)); f = floor - np.clip(np.abs(t), 0, 200) * .03 + (noise(X, Y, 12, 61, 3) - .5) * 2.2; other = sm(9, 26, dist) + (np.abs(idx - I(s0 + L / 2)) < int((L / 2 + 26) / DS)); k = np.clip(other, 0, 1) * sm(reach, reach * .72, np.abs(t)); new = np.minimum(Z, f + (Z - f) * prof); new = new + k * sm(6, 14, np.abs(t)) * (ledge(new) - new) * .7; return np.where(x < 1.05, Z * (1 - k) + np.minimum(new, Z) * k, Z)
Z = gorge(Z, CG['s'], CG['gap'], 26, 0, z[I(CG['s'] + CG['gap'] / 2)] - .5, 230); Z = gorge(Z, BG['s'], BG['gap'], 8, 0, z[I(BG['s'] + BG['gap'] / 2)] - .4, 90)
ZI = RegularGridInterpolator((gy, gx), Z, bounds_error=False, fill_value=None); zat = lambda x, y: float(ZI((y, x)))
if '--plot' in sys.argv:
    gyy, gxx = np.gradient(Z, g); L = np.clip((.55 + (-gxx * -.55 + -gyy * .45)) / np.sqrt(1 + gxx ** 2 + gyy ** 2), 0, 1.2); im = np.dstack([L * 120, L * 165, L * 235]); im = np.clip(im, 0, 255).astype(np.uint8)[::-1].copy(); q_ = np.c_[(p[:, 0] - lo[0]) / g, len(gy) - (p[:, 1] - lo[1]) / g].astype(int)
    for i in range(0, n - 5, 5): cv2.line(im, tuple(map(int, q_[i])), tuple(map(int, q_[i + 5])), (60, 255, 60), 1)
    cv2.imwrite(sys.argv[-1], cv2.resize(im, None, fx=1.6, fy=1.6)); print('grid', Z.shape, 'heights', Z.min().round(), Z.max().round(), 'steep', (np.hypot(gxx, gyy) > 1).mean().round(3)); sys.exit()

# ---- the ground as a net: fine beside the trail, wider and wider away from it
m = Mesh(); WH = (255, 255, 255); mid = lambda ix: (ix > 2) & (ix < n - 3); PT = []
for step, r0, r1 in ((1., 0, 17), (2., 17, 46), (4., 46, 120), (8., 120, 280), (16., 280, 1e9)):
    a, b = np.meshgrid(np.arange(lo[0] + 3, hi[0] - 3, step), np.arange(lo[1] + 3, hi[1] - 3, step)); q_ = np.c_[a.ravel(), b.ravel()]; q_ = q_ + rng.uniform(-.28, .28, q_.shape) * step; d_, i_ = T.query(q_); PT.append(q_[(d_ >= r0) & (d_ < r1) & ((d_ > 6.55) | (~mid(i_) & (d_ > 1.2)))])
ei = np.arange(0, n, 4); PT.append(p[ei] + nrm[ei] * W); PT.append(p[ei] - nrm[ei] * W)
for step, r1 in ((40., 2000), (150., 8000)):
    a, b = np.meshgrid(np.arange(-r1, r1, step), np.arange(-r1, r1, step)); q_ = np.c_[a.ravel(), b.ravel()] + p[n // 2] + rng.uniform(-.3, .3, (a.size, 2)) * step; ins = (q_ > lo + 4).all(1) & (q_ < hi - 4).all(1); r_ = np.hypot(*(q_ - p[n // 2]).T); PT.append(q_[~ins & (r_ < r1) & ((step < 100) | (r_ > 1950))])
Q = np.vstack(PT); d_, i_ = T.query(Q); s_ = ((Q - p[i_]) * nrm[i_]).sum(1); rgn = region(Q[:, 0], Q[:, 1]).astype(float); zq = ZI(np.c_[Q[:, 1], Q[:, 0]]); inside = (Q > lo).all(1) & (Q < hi).all(1); zq = np.where(inside, zq, rgn + .9 * (ledge(rgn) - rgn)); on = (np.abs(np.abs(s_) - W) < .02) & (d_ < W + .02); zq = np.where(on, z[i_] + np.where(s_ > 0, o[i_, 0], o[i_, -1]), zq)
F = Delaunay(Q).simplices; c_ = Q[F].mean(1); d_, i_ = T.query(c_); F = F[(d_ > 5.92) | ~mid(i_)]; a, b, c = (Q[F[:, k]] for k in range(3)); cr = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); F = np.where((cr > 0)[:, None], F, F[:, ::-1]); V = np.c_[Q, zq]
def normals(V, F): fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V); [np.add.at(N, F[:, k], fn) for k in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
def put(V, N, U, F, mat, tint, lm=None, tints=None):
    k0 = m.k; m.add(V.tolist(), N.tolist(), U.tolist(), mat, tint, F.tolist(), lm)
    if tints is not None: m.t[k0:] = [tuple(q) for q in tints.tolist()]
put(V, normals(V, F), Q % 32, F, 'ground', (*WH, 0.)); print('ground', len(F))
# ---- the trail
SR = []; sl_i = np.flatnonzero(slot); s0_, s1_ = sl_i[0], sl_i[-1]; dj = np.abs(np.diff(z, append=z[-1]) - np.r_[np.diff(z, append=z[-1])[1:], 0]) > .10; rows = sorted(set(range(0, n, 2)) | set(np.flatnonzero(np.diff(z) < -.16).tolist()) | set((np.flatnonzero(np.diff(z) < -.16) + 1).tolist()) | {n - 1}); wood = kind == 1
ZZ = z[:, None] + o; ZZ = ZZ - np.where(wood[:, None] & (np.abs(D) < 2.15), .16, 0); XY = p[:, None] + nrm[:, None] * D[None, :, None]; SV = np.dstack([XY, ZZ]); du = np.gradient(SV, axis=0); dvv = -np.gradient(SV, axis=1); SN = np.cross(du, dvv); SN /= np.maximum(np.linalg.norm(SN, axis=2, keepdims=True), 1e-9); SN = np.where(SN[..., 2:] < 0, -SN, SN); FL = float(noise(np.array([[1.]]), np.array([[1.]]), 5, 1)[0, 0])
for a0 in range(0, len(rows) - 1, 90):
    rr = rows[a0:a0 + 91]; ln = (rr[-1] - rr[0]) * DS; ch, sx, sy = m.chart(ln, 2 * W, .095); V_ = SV[rr].reshape(-1, 3); N_ = SN[rr].reshape(-1, 3); sg_ = np.repeat(np.array(rr) * DS, ND); dg_ = np.tile(D, len(rr)); q_ = np.arange(len(rr) * ND).reshape(len(rr), ND); f = []
    for i in range(len(rr) - 1):
        for j in range(ND - 1):
            if slot[rr[i]] and slot[rr[i + 1]] and min(abs(D[j]), abs(D[j + 1])) > 2.65: continue
            a, b, c, d = q_[i, j], q_[i, j + 1], q_[i + 1, j + 1], q_[i + 1, j]; f += [(a, b, c), (a, c, d)]
    kk = np.repeat(np.array([kind[r] for r in rr]), ND); w_ = sm(np.repeat(kw[rr], ND) + .75, np.repeat(kw[rr], ND) - .25, np.abs(dg_)) * np.where(kk == 8, .45, np.where(kk == 7, .6, 1.)); put(V_, N_, np.c_[dg_, sg_ - np.floor(sg_[0] / 32) * 32], np.array(f), 'ground', (*WH, 0), [(ch, (s - rr[0] * DS) * sx, (W - d) * sy) for s, d in zip(sg_, dg_)], np.c_[np.full((len(V_), 3), 255.), .30 + .70 * w_])
for sd, j_ in ((1, 0), (-1, ND - 1)):      # (a hem along both edges, tucked under the country, so no light shows through the join)
    r_ = np.array(rows[::2]); a = SV[r_, j_]; b = a.copy(); b[:, :2] += nrm[r_] * sd * .35; b[:, 2] -= .45; V_ = np.concatenate([a, b]); k_ = len(r_); f = []
    for i in range(k_ - 1): f += [(i, i + 1, i + 1 + k_), (i, i + 1 + k_, i + k_)] if sd < 0 else [(i, i + 1 + k_, i + 1), (i, i + k_, i + 1 + k_)]
    f = np.array(f); put(V_, np.concatenate([SN[r_, j_]] * 2), np.zeros((2 * k_, 2)), f, 'ground', (*WH, 0)); put(V_, np.concatenate([SN[r_, j_]] * 2), np.zeros((2 * k_, 2)), f[:, ::-1], 'ground', (*WH, 0))
# ---- the slot: walls worn into waves by the floods that cut it
for sd in (1, -1):
    ii = np.arange(s0_, s1_ + 1, 2); nr = 24
    for a0 in range(0, len(ii) - 1, 80):
        jj = ii[a0:a0 + 81]; s_ = jj * DS; ends = np.minimum(sm(0, 9, (jj - s0_) * DS), sm(0, 9, (s1_ - jj) * DS)); Hs = np.maximum((9.4 + 2.2 * (noise(s_, s_ * 0 + 9 * sd, 13, 70, 2) - .5)) * ends, .3); vv = np.linspace(0, 1, nr); S_, VV = np.meshgrid(s_, vv, indexing='ij'); HH = VV * Hs[:, None]; low = noise(S_ + HH * .55, HH * 2.2 + 40 * sd, 5.2, 71, 3) - .5; wav = noise(S_ * .6 + HH * .3, HH * 3.4 + 9 * sd, 2.1, 72, 2) - .5
        dd_ = 2.62 + (1.15 * (low + .5) + .22 * wav - .30 * np.sin(np.pi * np.clip(VV * 1.1, 0, 1))) * np.clip(HH / 1.2, .1, 1) + 1.25 * VV ** 4; dd_ = np.maximum(dd_, 2.5) ; ix = jj[:, None] * np.ones(nr, int)[None]; base_ = z[ix] + np.array([[np.interp(-min(x, 2.7) * sd, -D, o[i]) for x in r] for i, r in zip(jj, dd_[:, :1])]); PX = p[ix] + nrm[ix] * (dd_ * sd)[..., None]; G_ = np.dstack([PX, base_ + HH - .05])
        e6 = np.dstack([p[jj] + nrm[jj] * W * sd, ]).reshape(-1, 2); top = np.c_[e6, z[jj] + o[jj, 0 if sd > 0 else -1]]; m1 = G_[:, -1] * .5 + top * .5; m1[:, 2] += .35; G_ = np.concatenate([G_, m1[:, None], top[:, None]], 1); K = nr + 2; ch, sx, sy = m.chart((jj[-1] - jj[0]) * DS, 13., .11); hh_ = np.r_[vv * 11, 12., 13.]; f = []; q_ = np.arange(len(jj) * K).reshape(len(jj), K)
        for i in range(len(jj) - 1):
            for j in range(K - 1): a, b, c, d = q_[i, j], q_[i + 1, j], q_[i + 1, j + 1], q_[i, j + 1]; f += [(a, b, c), (a, c, d)] if sd > 0 else [(a, c, b), (a, d, c)]
        V_ = G_.reshape(-1, 3); f = np.array(f); put(V_, normals(V_, f), np.c_[np.repeat(s_, K) % 32, np.tile(hh_, len(jj))], f, 'ground', (*WH, 0), [(ch, (s - s_[0]) * sx, h1 * sy) for s in s_ for h1 in hh_])
# ---- stones
RK = np.load(B + 'rocks.npz'); LY = dict(rockA=9, rockB=10, rockC=11); cnt = {}
def slope(x, y): e = 1.; return math.hypot(zat(x + e, y) - zat(x - e, y), zat(x, y + e) - zat(x, y - e)) / 2 / e
def stone(k, x, y, size, sink=.25, tilt=.25, red=1.):
    P, N, U, F_ = (RK[f'{k}_{q}'] for q in 'pnuf'); s = size / np.ptp(P[:, :2], 0).max(); a, b, c = R.uniform(0, 6.28), R.gauss(0, tilt), R.gauss(0, tilt); ca, sa, cb, sb, cc, sc_ = math.cos(a), math.sin(a), math.cos(b), math.sin(b), math.cos(c), math.sin(c); M_ = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cb, -sb], [0, sb, cb]]) @ np.array([[cc, 0, sc_], [0, 1, 0], [-sc_, 0, cc]]); V_ = (P * s) @ M_.T; v = R.uniform(.78, 1.05); V_ = V_ + [x, y, zat(x, y) - sink * size * .45]; put(V_, N @ M_.T, U * 32, F_, 'rock', (min(255, 255 * v), 214 * v, 184 * v, LY[k[:5]] / 255)); cnt[k] = cnt.get(k, 0) + 1
def spots(num, r0, r1, bias=1.5):
    k = 0
    while k < num:
        i = R.randrange(20, n - 20); d = (r0 + (r1 - r0) * R.random() ** bias) * R.choice((-1, 1)); x, y = p[i] + nrm[i] * d; q_ = T.query((x, y))[0]
        if q_ >= r0 * .98 and not (gap[i] and q_ < 9) and not (slot[i] and q_ < 7): k += 1; yield i, float(x), float(y), float(q_)
for i, x, y, q_ in spots(2300, 6.3, 30, 2.): stone('rockB2', x, y, R.uniform(.18, .85) * (1 if q_ > 7.5 else .6), .3)
for i, x, y, q_ in spots(330, 8., 48, 1.6): stone(R.choice(('rockA1', 'rockB1')), x, y, min(R.uniform(.9, 3.4), (q_ - 6) * .9))
for i, x, y, q_ in spots(64, 9., 20, 1.3): stone(R.choice(('rockA0', 'rockB0')), x, y, min(R.uniform(1.8, 4.6), (q_ - 6) * .95))
for i, x, y, q_ in spots(46, 24, 100, 1.1): stone('rockC1', x, y, min(R.uniform(12, 22), (q_ - 8) * .9), .5, .06)
for i, x, y, q_ in spots(9, 17, 26, 1.): stone('rockC0', x, y, min(R.uniform(12, 19), (q_ - 6.5) * .95), .45, .05)
def beside(num, r0, r1, want):      # on one side only: over the drop, or under the wall
    k = 0
    for _ in range(num * 30):
        i = R.randrange(150, n - 150); sd_ = R.choice((-1, 1)); m_ = (C['ml'] if sd_ > 0 else C['mr'])[i]; d = R.uniform(r0, r1); x, y = p[i] + nrm[i] * d * sd_
        if want(m_) and not gap[i] and not slot[i] and T.query((x, y))[0] > r0 * .97: k += 1; yield i, float(x), float(y), d
        if k >= num: return
for i, x, y, q_ in beside(330, 5.7, 7.6, lambda m_: m_ < -.8): stone(R.choice(('rockA1', 'rockB1', 'rockB0')), x, y, R.uniform(.7, 1.5) + max(0, q_ - 6) * 1.1, .35)
for i, x, y, q_ in beside(150, 7.6, 12, lambda m_: m_ > .8): stone(R.choice(('rockA0', 'rockB0', 'rockC1')), x, y, min(R.uniform(2.5, 7), (q_ - 5.8) * 1.5), .4, .12)
for i, x, y, q_ in beside(60, 13, 26, lambda m_: abs(m_) > .8): stone('rockC1', x, y, R.uniform(8, 17), .5, .08)
def loose(num, r0, r1, z0_, z1_):      # what lies about on the edge of the trail itself: small enough to roll over
    P, N, U, F_ = (RK[f'rockB2_{q}'] for q in 'pnuf')
    for _ in range(num):
        i = R.randrange(120, n - 20); d = R.uniform(r0, r1) * R.choice((-1, 1))
        if gap[i] or wood[i] or C['air'][i] or (slot[i] and abs(d) > 2.4): continue
        sz = z0_ + (z1_ - z0_) * R.random() ** 2.2; a = R.uniform(0, 6.28); M_ = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); x, y = p[i] + nrm[i] * d; v = R.uniform(.75, 1.05); put((P * sz / 2.4) @ M_.T + [x, y, z[i] + np.interp(-d, -D, o[i]) - sz * .1], N @ M_.T, U * 32, F_, 'rock', (255 * v if v < 1 else 255, 206 * v, 172 * v, 10 / 255))
loose(2600, 2.0, 3.6, .05, .20); loose(2200, 2.6, 5.9, .08, .34); print('stones', cnt)
# ---- what grows here
CARD = dict(tall=(1, 0, 0, 2.41, .12), sage=(1, 1, 0, 1.0, .13), grass=(1, 0, 1, .58, .0), green=(1, 1, 1, 1.12, .11), juniper=(2, 0, 0, 4.28, .15), gold=(2, 1, 0, 1.0, .13), dead=(2, 0, 1, 2.05, .05), oak=(2, 1, 1, 3.03, .1))
def plant(k, x, y, zz, sc_, tint, cards=3):
    ly, cx, cy_, S_, sink = CARD[k]; S_ *= sc_; a0 = R.uniform(0, 3.14); e = .004; u0, u1, v0, v1 = cx * .5 + e, cx * .5 + .5 - e, .5 * (1 - cy_) + e, .5 * (1 - cy_) + .5 - e
    if R.random() < .5: u0, u1 = u1, u0
    for q in range(cards):
        a = a0 + q * math.pi / cards; c, s = math.cos(a) * S_ / 2, math.sin(a) * S_ / 2; g_ = [(x - c, y - s, zz - sink * sc_), (x + c, y + s, zz - sink * sc_), (x + c, y + s, zz + S_ - sink * sc_), (x - c, y - s, zz + S_ - sink * sc_)]; nn = (s * .5, -c * .5, 1.2); l = math.sqrt(sum(v * v for v in nn)); nn = tuple(v / l for v in nn); uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]; T_ = (*tint, ly / 255); m.add(g_, nn, uv, 'plant', T_, [(0, 1, 2), (0, 2, 3), (0, 2, 1), (0, 3, 2)])
def tone(a, b): t_ = R.random(); v = R.uniform(.85, 1.1); return tuple(min(255, (p_ + (q_ - p_) * t_) * v) for p_, q_ in zip(a, b))
def grow(k, num, r0, r1, bias, size, ta, tb, cards, steep):
    c = 0
    for i, x, y, q_ in spots(num, r0, r1, bias):
        if slope(x, y) > steep: continue
        zz = zat(x, y) if q_ > 6 else z[i] + np.interp(-((np.array((x, y)) - p[i]) @ nrm[i]), -D, o[i])
        if q_ < 6 and (C['air'][i] or wood[i] or slot[i]): continue
        plant(k, x, y, zz, R.uniform(*size), tone(ta, tb), cards); c += 1
    cnt[k] = c
grow('grass', 5200, 2.5, 30, 1.7, (.7, 1.7), (255, 226, 150), (236, 200, 128), 2, 1.3); grow('sage', 19000, 2.55, 66, 1.75, (.55, 1.25), (250, 236, 176), (226, 222, 176), 3, 1.35); grow('green', 3200, 3.2, 70, 1.6, (.7, 1.5), (250, 240, 184), (220, 218, 170), 3, 1.3); grow('gold', 6000, 2.6, 60, 1.7, (.45, 1.05), (255, 236, 190), (240, 214, 160), 3, 1.35); grow('tall', 170, 7.5, 70, 1.4, (.5, 1.05), (220, 224, 190), (190, 205, 170), 3, 1.15); grow('juniper', 260, 9.5, 130, 1.3, (.7, 1.5), (225, 236, 190), (190, 206, 160), 3, 1.15); grow('oak', 130, 8.5, 110, 1.3, (.7, 1.5), (225, 230, 180), (200, 205, 160), 3, 1.15); print('plants', cnt)
exec(open(H_ + '/built.py').read())
out = lambda a, t: np.array(a, dtype=t); hi_ = np.concatenate([np.full(n_, d, np.uint8) for n_, d in m.hi]); S5 = np.arange(0, n) * DS
np.savez(B + 'city.npz', p=out(m.p, np.float32), n=out(m.n, np.float32), uv=out(m.uv, np.float32), t=out(m.t, np.float32), m=out(m.m, np.uint8), lm=out(m.lm, np.float32), i=out(m.i, np.int32), hi=hi_, charts=out(m.charts, np.int32), line=np.c_[p, np.where(C['air'], zs + 1.6, z)][np.minimum(n - 1, (np.arange(int((n - 1) * DS / .5) + 1) * 2.5).round().astype(int))], wv=np.array([[0., 0], [.01, 0], [0, .01]]), wt=np.array([[0, 1, 2]]), top=np.full(n, np.nan), base=z, s=S5)
json.dump(dict(crowd=SPOTS), open(H_ + '/../../public/desert/spots.json', 'w'), separators=(',', ':')); print('all', 'verts', m.k, 'tris', len(m.i), 'charts', len(m.charts), 'texels', round(sum(a * b for a, b in m.charts) / 1e6, 2), 'crowd', len(SPOTS))
