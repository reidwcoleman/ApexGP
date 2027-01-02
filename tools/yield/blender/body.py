"""One car from its numbers: panels, glass, lamps, cabin, engine bay, and the physics nodes out of the same surfaces."""
import math, numpy as np, kit as K
from kit import A, Plan, Tub, House, pchip, panel, rounded, box, cyl, tube, lathe, sheet, pillow, rot, sstep, unit
import nodes as ND

def wide(f, L):
    """the surface all the way round: negative parameters are the right side, and it closes at the tail"""
    def g(a, q):
        a = np.asarray(a, float); a = (a + L) % (2 * L) - L; P = np.array(f(np.abs(a), q)); P[..., 0] *= np.where(a < 0, -1, 1); return P
    return g
def both(half):
    """a polygon from its left half, listed from the middle below to the middle above"""
    h = A(half, float); return np.vstack([h, (h * [-1, 1])[::-1]])
def line(f, a, b, n=10): t = np.linspace(0, 1, n); return f(a + (b - a) * t)

def build(S):
    K.reset(); hc, cr = pchip(S['top']), pchip(S['crown']); W = S['W'] / 2
    H = lambda x, z: hc(z) - cr(z) * np.abs(np.asarray(x) / W) ** 2.4
    plan = Plan(S['plan']); ZF, ZR, RW = S['axles'][0], S['axles'][1], S['wheel'][0]; RA = S.get('arch', RW + .055); YW = S.get('wheelY', RW)
    fl = S.get('flare', .012)
    def extra(x, y, z, nx, nz):
        o = 0
        for zc, k in ((ZF, 1), (ZR, 1)):
            d = np.hypot(z - zc, y - YW) - RA; o = o + fl * np.exp(-(np.maximum(d, 0) / .055) ** 2) * nx ** 2
        return o + (S['crease'](x, y, z) * nx ** 2 if 'crease' in S else 0)
    tub = Tub(plan, H, S['side'], S['front'], S['rear'], S.get('roll', .05), extra); TL = plan.len; T2 = wide(tub, TL)
    rc = pchip(S['roof']); rx = S.get('roofX', .58); R = lambda x, z: rc(z) - S.get('roofCrown', .045) * np.abs(np.asarray(x) / rx) ** 2.2
    hs = House(Plan(S['waist']), Plan(S['rail']), H, R, S.get('bulge', .018), S.get('railR', .045)); HL = hs.len; G2 = wide(hs, HL)
    C = A([0, .6, 0]); az = lambda z, y=.6: tub.mark(z=z, y=y); ax = lambda x, y=.6, rear=False: tub.mark(x=x, y=y, rear=rear); qt = lambda a: tub.qtop(a)
    P2 = S.get('paint2', 'paint'); bt = S.get('bottom', .22); D = S['doors']; kind = S['kind']
    def arch(zc, r=RA, lo=None, n=18, back=True):
        """the wheel opening as (a, q) points from the rear foot over to the front foot"""
        lo = bt if lo is None else lo; t0 = math.asin(max(-1, (lo - YW) / r)); th = np.linspace(math.pi - t0, t0, n); z = zc + np.cos(th) * r; y = YW + np.sin(th) * r; return A([(az(z_, y_), y_) for z_, y_ in zip(z, y)])
    def vline(pts):   # a shut line given as (z, y) on the flank
        return A([(az(z, min(y, tub.top(az(z, .6)) - .05)), y) for z, y in pts])
    INFO = dict(name=S['name'], tub=tub, house=hs, H=H, R=R, S=S)

    # ============================================================ nose
    ab = az(S['bumperZ'], .5); L = S['lamp']; aF = arch(ZF)
    lx, lz, lb, lo_ = L['x'], L['z'], L['low'], L.get('lowOut', L['low'])      # lamp: inner x, outer z on the flank, its lower edge inside and outside
    a0, a1 = ax(lx, .6), az(lz, .62); top_ = lambda a: qt(a)
    if not L.get('box'): ab = max(ab, a1)
    if L.get('box'):    # a lamp that is a shape of its own in the face
        lampP = rounded([(a0, L['low']), (a1, lo_), (a1 - L.get('slant', 0), L['high']), (a0, L['high'])], L.get('r', .03))
    else: lampP = np.vstack([[(a0, lb)], [(a1, lo_)], [(a, top_(a)) for a in np.linspace(a1 + L.get('slant', -.05), a0 + L.get('slantIn', 0), 8)]])
    f0 = aF[-1]; lowF = S.get('lipF', bt)
    if L.get('box'):
        upper = [(a, top_(a)) for a in np.linspace(ab, 0, 16)]; bump = [(0, lowF)] + [(a, lowF) for a in np.linspace(.15, f0[0] - .12, 8)] + [(f0[0], f0[1])] + [tuple(p) for p in aF[::-1][1:] if p[1] < S['bumperY'] and p[0] < az(ZF, .5)][:12] + [(ab, S['bumperY'])] + upper[0:]
        bholes = [lampP, (lampP * [-1, 1])]
        fend_front = [(ab, S['bumperY'])] + [(ab, top_(ab))]
    else:
        low_edge = [(a, np.interp(a, [a0, a1], [lb, lo_])) for a in np.linspace(min(ab, a1), a0, 8)]; ups = [(a0, v) for v in np.linspace(lb, top_(a0), 4)[1:]]
        bump = [(0, lowF)] + [(a, lowF) for a in np.linspace(.15, f0[0] - .12, 8)] + [(f0[0], f0[1])] + [tuple(p) for p in aF[::-1][1:] if p[1] < S['bumperY'] and p[0] < az(ZF, .5)] + low_edge + ups + [(a, top_(a)) for a in np.linspace(a0, 0, 10)[1:]]; bholes = []
        yb = np.interp(ab, [a0, a1], [lb, lo_]); fend_front = [(ab, yb)] + [(a1, lo_), (a1 + L.get('slant', -.05), top_(a1 + L.get('slant', -.05)))]
    for g in S['grilles']: bholes.append(rounded([(-ax(g['x0'], g['y0']), g['y0']), (ax(g['x0'], g['y0']), g['y0']), (ax(g['x1'], g['y1']), g['y1']), (-ax(g['x1'], g['y1']), g['y1'])], g.get('r', .03)))
    for g in S.get('vents', []):
        v = rounded([(ax(g[0], .4), g[2]), (ax(g[1], .4), g[2]), (ax(g[1], .4) - .02, g[3]), (ax(g[0], .4) + .01, g[3])], .02); bholes += [v, v * [-1, 1]]; panel('bumperF', T2, K.inset(v, -.01), 'plastic', off=-.05, back=None, edge=False, out=C); panel('bumperF', T2, K.inset(v * [-1, 1], -.01), 'plastic', off=-.05, back=None, edge=False, out=C)
    bm = S.get('bumperMat', 'paint')
    split = S.get('splitY')
    if split:   # a bumper of its own (steel or plastic) with the painted face above it
        sp = [p for p in bump if p[1] <= split + 1e-6]; half = [p for p in sp] + [(a, split) for a in np.linspace(sp[-1][0], 0, 14)]; panel('bumperF', T2, both(half), bm, [h for h in bholes if h[:, 1].mean() < split], out=C, off=S.get('bumpOut', .0), lip=.05)
        up = [(a, split) for a in np.linspace(0, ab, 12)] + [p for p in bump if p[1] > split and p[0] <= ab + .2]; panel('nose', T2, both(up), 'paint', [h for h in bholes if h[:, 1].mean() > split], out=C)
    else: panel('bumperF', T2, both(bump), bm, bholes, out=C, lip=.03)
    for g in S['grilles']:
        hole = rounded([(-ax(g['x0'], g['y0']), g['y0']), (ax(g['x0'], g['y0']), g['y0']), (ax(g['x1'], g['y1']), g['y1']), (-ax(g['x1'], g['y1']), g['y1'])], g.get('r', .03)); part = g.get('part', 'bumperF'); panel(part, T2, K.inset(hole, -.012), 'under', off=-.075, back=None, edge=False, out=C)
        n = g.get('bars', 5); m = g.get('mat', 'gloss')
        for i in range(n):
            y = g['y0'] + (g['y1'] - g['y0']) * (i + .5) / n; xa = np.interp(y, [g['y0'], g['y1']], [g['x0'], g['x1']]) - .006; e = ax(xa, y); q = np.linspace(-e, e, 26); p = T2(q, np.full(26, y)); p[:, 2] -= .018; rb = g.get('barR', .0065)
            if g.get('mesh'): tube(part, p, rb, m, 5, False)
            else: sheet(part, lambda u, v, p=p, q=q: np.stack([np.interp(u, q, p[:, 0]), y + (v - .5) * g.get('barH', .018), np.interp(u, q, p[:, 2]) - .05 * np.abs(v - .35)], -1), q, np.linspace(0, 1, 4), m, flip=False, two=m)
        if g.get('mesh') or g.get('posts'):
            for x in np.linspace(-g['x0'] + .03, g['x0'] - .03, g.get('posts', 24)): a = ax(abs(x), g['y0']) * np.sign(x + 1e-9); p = T2(np.full(4, a), np.linspace(g['y0'] + .006, g['y1'] - .006, 4)); p[:, 2] -= .022; tube(part, p, g.get('barR', .004), m, 5, False)
        if g.get('frame'): o = K.resample(K.inset(hole, -.002), .03); p = T2(o[:, 0], o[:, 1]); p[:, 2] += .003; tube(part, np.vstack([p, p[:1]]), g.get('frameR', .008), g['frame'], 8, False)
    if S.get('badge', 1): p = T2(0., S.get('badgeY', .66)); cyl('bumperF' if not split else 'nose', p - [0, 0, .01], p + [0, 0, .010], .036, 'chrome', 24); cyl('bumperF' if not split else 'nose', p + [0, 0, .008], p + [0, 0, .013], .027, 'gloss', 24)
    # lamps
    for sg, pn in ((1, 'lampL'), (-1, 'lampR')):
        q = lampP * [sg, 1]; panel(pn, T2, q, 'lens', gap=.002, back=None, out=C, lip=.004, rim='gloss'); panel(pn, T2, K.inset(q, .004), 'reflector' if L.get('bright') else 'gloss', off=-.062, back=None, edge=False, out=C)
        o = K.resample(K.inset(q, .004), .03); m = len(o); X, N = K.surf(T2, o); N = N * np.sign((N * (X - C)).sum(1))[:, None]; i = np.arange(m); j = (i + 1) % m; B_ = X - N * .062; cn = X.mean(0); nn = unit(cn - X); w = np.vstack([np.stack([i, j, j + m], 1), np.stack([i, j + m, i + m], 1)])
        fn = np.cross(np.vstack([X, B_])[w[:, 1]] - np.vstack([X, B_])[w[:, 0]], np.vstack([X, B_])[w[:, 2]] - np.vstack([X, B_])[w[:, 0]]); s_ = (fn * nn[w[:, 0] % m]).sum(1) < 0; w[s_] = w[s_][:, ::-1]; K.add(pn, np.vstack([X - N * .003, B_]), np.vstack([nn, nn]), w, 'gloss')
        for (px, py, r, *k) in L['bulbs']:
            a = ax(px, py); p = T2(sg * a, py); d = A([0, 0, 1.]); c = p - d * (.035 + r * .55); kind_ = k[0] if k else 'proj'
            if kind_ == 'round': lathe(pn, c - d * .012, d, [(0, .012), (.006, r * .5), (.022, r * .86), (.040, r)], 'reflector', 28); pillow(pn, c + d * .012, (.03, .03, .03), 'bulb', k=2, n=8); lathe(pn, c, d, [(.030, r + .004), (.036, r + .007), (.030, r + .010)], 'chrome', 28)
            else: lathe(pn, c - d * .02, d, [(0, r + .012), (.030, r + .012), (.034, r + .006), (.030, r)], 'gloss', 24); lathe(pn, c - d * .02, d, [(.045, .0005), (.040, r * .55), (.026, r)], 'bulb', 24)
        for (x0, x1, y0, y1, m_) in L.get('strips', []):
            u = np.linspace(ax(x0, y0), (ax(x1, y1) if x1 <= W * .93 else a1 - .03), 16) * sg; v = np.linspace(y0, y1, 16); p, n = K.surf(T2, np.stack([u, v], 1)); n *= np.sign((n * (p - C)).sum(1))[:, None]; tube(pn, p - n * .02, .0065, m_, 6, False)
    # ============================================================ wings
    top_f = [(a, top_(a)) for a in np.linspace(fend_front[-1][0], az(D[0][0], .9), 20)]; drop = vline(S['doorLine'])        # the shut line in front of the front door, top to bottom
    wing = [(drop[-1][0], bt + .01)] + [tuple(p) for p in aF] + fend_front + top_f[1:-1] + [(drop[0][0], top_(drop[0][0]))] + [tuple(p) for p in drop[1:-1]]
    wing = [wing[0]] + [p for i, p in enumerate(wing[1:]) if not (p[1] < S['bumperY'] and p[0] < az(ZF, .5))]
    for sg, pn in ((1, 'fenderL'), (-1, 'fenderR')): panel(pn, T2, A(wing) * [sg, 1], 'paint', out=C, lip=.022)
    for sg, pn in ((1, 'fenderL'), (-1, 'fenderR')): liner(pn, sg, ZF, YW, RA, W, S)
    # bonnet
    ck = S.get('cowlGap', .035); lo = hs.lo; cz = lambda x: np.interp(np.abs(x), lo.x[:lo.x.argmax()], lo.z[:lo.x.argmax()]) + ck; ae = np.linspace(0, TL * .5, 400); E = tub.edge(ae); k = E[:, 2] > cz(np.minimum(E[:, 0], lo.x.max() * .999)); ed = E[k][::6, [0, 2]]
    xs = ed[-1, 0]; half = [tuple(p) for p in ed] + [(x, cz(x)) for x in np.linspace(xs, 0, 14)]; hood = lambda x, z: np.stack([x, H(x, z) + S['bonnet'](x, z) if 'bonnet' in S else H(x, z), z], -1)
    panel('hood', hood, both(half)[:-1] if False else both(half), 'paint', out=(0, -9, 0), lip=.025, back='inner', thick=.018)
    for s in (1, -1):    # the pressed frame under it
        tube('hood', [(s * xs * .25, float(H(.2, cz(.2) + .1)) - .05, cz(.2) + .08), (s * xs * .55, float(H(xs * .55, (cz(0) + ed[0, 1]) / 2)) - .055, (cz(0) + ed[0, 1]) / 2), (s * xs * .25, float(H(.2, ed[0, 1] - .14)) - .06, ed[0, 1] - .14)], .014, 'inner', 6)
    INFO['hood'] = (hood, ed, cz)
    # the black tray in front of the glass, with the wipers
    tray = both([(0, float(cz(0)) + .004), *[(x, float(cz(x)) + .004) for x in np.linspace(.1, xs * .99, 10)], (xs * .99, float(cz(xs * .99)) - .05), *[(x, float(cz(x)) - ck - .03) for x in np.linspace(xs * .97, 0, 10)]]); panel('body', lambda x, z: np.stack([x, H(x, z) - .012, z], -1), tray, 'plastic', out=(0, -9, 0), back=None, gap=0)
    for x0, x1 in ((.52, -.06), (-.05, -.62)):
        p0 = A([x0, float(H(x0, cz(x0))) + .002, float(cz(x0)) - .02]); u0, u1 = np.sign(x1) * hs.lo.a[np.searchsorted(hs.lo.x[:400], min(abs(x1), .7))] / hs.lo.len * HL if x1 else 0, 0; us = np.linspace(x1, x1 + .55, 8); p, n = K.surf(G2, np.stack([us, np.linspace(.035, .05, 8)], 1)); n *= np.sign(n[:, 2])[:, None]; tube('body', p + n * .012, .006, 'plastic', 6, False); tube('body', [p0, p[4] + n[4] * .03, p[4] + n[4] * .016], .007, 'plastic', 6)

    # ============================================================ doors
    h = hs.h; G = S['glass']; vt, vb = h - G.get('top', .075), G.get('low', .012); frm = G.get('frame', .032); uA = G['uA']; nD = len(D); G.setdefault('uC', hs.mark(G['uCz']) if 'uCz' in G else 0); ue = [uA] + [hs.mark(d[1]) for d in D[:-1]] + [G['uC']]; dpoly = []
    for i, (z0, z1) in enumerate(D):
        rear_line = S['rearLine'] if i == nD - 1 else None; names = ('doorFL', 'doorFR') if i == 0 else ('doorRL', 'doorRR')
        fr = drop if i == 0 else vline([(z0, y) for y in np.linspace(1.0, bt, 9)]); rr = vline(rear_line) if rear_line else vline([(z1, y) for y in np.linspace(1.0, bt, 9)]); s0 = S.get('sillY', .30)
        fr, rr = [A([p for p in q if p[1] > s0 + .02]) for q in (fr, rr)]; fb, rb_ = np.interp(s0, [0, 9], [0, 0]), 0
        poly = [(fr[0][0], top_(fr[0][0]))] + [tuple(p) for p in fr[1:]] + [(fr[-1][0], s0)] + [(rr[-1][0], s0)] + [tuple(p) for p in rr[::-1][:-1]] + [(rr[0][0], top_(rr[0][0]))] + [(a, top_(a)) for a in np.linspace(rr[0][0], fr[0][0], 10)[1:-1]]
        dpoly.append(A(poly)); u0, u1 = ue[i], ue[i + 1]; sl = G.get('slantC', 0) if i == nD - 1 else 0
        fp = [(u0, 0), (u1, 0), (u1 - sl, vt), (u0, vt)]; gp = rounded([(u0 + frm, vb), (u1 - frm, vb), (u1 - sl - frm, vt - frm * .9), (u0 + frm, vt - frm * .9)], [.01, .01, .03, .03])
        for sg, pn in zip((1, -1), names):
            panel(pn, T2, A(poly) * [sg, 1], 'paint', out=C, lip=.045, thick=.02, back='inner'); panel(pn, G2, A(fp) * [sg, 1], G.get('mat', 'gloss'), [gp * [sg, 1]], out=(0, 1.1, 0), lip=.03, thick=.022, back='dash', h=.05)
            panel('glass_' + pn, G2, K.inset(gp, -.006) * [sg, 1], 'glass', off=-.006, back=None, edge=False, out=(0, 1.1, 0), h=.08)
            # handle
            zh = (z1 + .17) if i < 1 or nD == 1 else z1 + .24; ah = az(zh, .8); yh = float(tub.top(ah)) - .135; u = np.linspace(-.085, .085, 8); p, n = K.surf(T2, np.stack([(ah + u) * sg, np.full(8, yh)], 1)); n *= np.sign(n[:, 0] * sg)[:, None]; w = np.r_[.004, .026, .030, .031, .031, .030, .026, .004][:, None]; tube(pn, p + n * w, .010, S.get('handle', 'paint'), 8, False)
            panel(pn, T2, rounded([((ah - .06) * sg, yh - .02), ((ah + .06) * sg, yh - .02), ((ah + .06) * sg, yh + .02), ((ah - .06) * sg, yh + .02)], .018), 'gloss', off=.0008, back=None, edge=False, out=C)
            card(pn, sg, tub, poly, z0, z1, i, S)
            if i == 0: mirror_(pn, sg, G2, hs, u0, S)
        if i < nD - 1 or nD == 1: pass
    INFO['ue'], INFO['vt'] = ue, vt
    # ============================================================ the shell: pillars, roof rails, roof, quarters
    gw = G['ws']; gb = G['bl']; vw = h - G.get('header', .035); vbk = h - G.get('headerR', .05); e5 = .0053; sl = G.get('slantC', 0)
    if kind == 'pickup' or kind == 'sedan' or kind == 'coupe':
        ring = [(0, vw)] + [(u, vw) for u in np.linspace(.1, gw[1], 6)] + [(gw[0], 0), (uA, 0), (uA, vt), *[(u, vt) for u in np.linspace(uA, ue[-1] - sl, 12)[1:]], (ue[-1], 0), (HL - gb[0], 0), (HL - gb[1], vbk), *[(u, vbk) for u in np.linspace(HL - gb[1], HL + e5, 6)[1:]]] + [(u, h) for u in np.linspace(HL + e5, 0, 60)]
        RG = A(ring); panel('body', G2, np.vstack([RG, (RG * [-1, 1])[::-1]]), 'paint', out=(0, 1.1, 0), lip=.03, thick=.03, back='dash', gap=.0025)
    else:
        ring = [(0, vw)] + [(u, vw) for u in np.linspace(.1, gw[1], 6)] + [(gw[0], 0), (uA, 0), (uA, vt), *[(u, vt) for u in np.linspace(uA, ue[-1] - sl, 12)[1:]], (ue[-1], 0), (HL - gb[2], 0), (HL - gb[3], h)] + [(u, h) for u in np.linspace(HL - gb[3], 0, 50)[1:]]
        RG = A(ring); panel('body', G2, np.vstack([RG, (RG * [-1, 1])[::-1]]), 'paint', out=(0, 1.1, 0), lip=.03, thick=.03, back='dash')
    def pane(poly, name, off=-.005, brd=.03):
        p = A(poly); panel(name, G2, p, 'glass', off=off, back=None, edge=False, out=(0, 1.1, 0), h=.07, gap=.002)
        panel('body' if name != 'glassR' or kind not in ('hatch', 'van') else 'trunk', G2, K.inset(p, -.004), 'gloss', [K.inset(p, brd)], off=off - .002, back='gloss', thick=.003, edge=False, out=(0, 1.1, 0), h=.05)
    pane(rounded(both([(0, .004), *[(u, .004) for u in np.linspace(.15, gw[0] - .006, 6)], *[(np.interp(t, [0, 1], [gw[0], gw[1]]) - .006, .004 + (vw - .008) * t) for t in np.linspace(0, 1, 5)[1:]], *[(u, vw - .004) for u in np.linspace(gw[1] - .006, 0, 6)[1:]]]), .0), 'glassF')
    roofp = hs.edge(np.linspace(0, HL, 120))[:, [0, 2]]; rf = lambda x, z: np.stack([x, R(x, z) + (S['roofRib'](x, z) if 'roofRib' in S else 0), z], -1); panel('body', rf, both(roofp[1:-1]), S.get('roofMat', 'paint'), out=(0, -9, 0), back='white', thick=.035, gap=.0005, edge=True, lip=.03)
    # quarter panel, tail
    tail(S, INFO, dict(tub=tub, T2=T2, hs=hs, G2=G2, TL=TL, HL=HL, C=C, az=az, ax=ax, top_=top_, arch=arch, H=H, W=W, ZR=ZR, YW=YW, RA=RA, bt=bt, rr=vline(S['rearLine'] if kind != 'pickup' else [(S['bedZ'], y) for y in np.linspace(1.1, .30, 8)]), pane=pane, ue=ue, h=h, lo=lo, R=R, RW=RW))
    # sills
    s0 = S.get('sillY', .30); sa = [(drop[-1][0], s0 - .003)] + [(arch(ZR)[0][0], s0 - .003)]
    aR = arch(ZR, lo=bt); aF2 = arch(ZF, lo=bt); sil = [(aF2[0][0] + .004, bt + .012), (aF2[0][0] + .03, s0 - .002), (aR[-1][0] - .03, s0 - .002), (aR[-1][0] - .004, bt + .012), (aR[-1][0] - .01, bt - .03), (aF2[0][0] + .01, bt - .03)]
    for sg in (1, -1): panel('body', T2, A(sil) * [sg, 1], S.get('sillMat', 'plastic'), out=C, lip=.06, off=-.004)
    cabin(S, INFO, W, H, R, ZF, ZR, hs); bay(S, INFO, W, H, ZF, RW, tub)
    N = ND.nodes(S, INFO, dict(tub=tub, hs=hs, H=H, R=R, W=W, ZF=ZF, ZR=ZR, RW=RW, YW=YW, az=az, ax=ax, hood=hood, cz=cz, ue=ue, vt=vt, dpoly=dpoly, TL=TL, HL=HL, top=tub.top, RA=RA, S=S)); INFO['nodes'] = N
    return INFO

def liner(part, sg, zc, yw, ra, W, S):
    """the plastic lining of a wheel arch"""
    th = np.linspace(-.12, math.pi + .12, 22); xo, xi = W - .045, W - .36
    sheet(part, lambda u, v: np.stack([sg * v, yw + np.sin(u) * (ra + .02), zc + np.cos(u) * (ra + .02)], -1), th, np.linspace(xi, xo, 4), 'plastic', flip=sg > 0, two='plastic')
def card(pn, sg, tub, poly, z0, z1, i, S):
    """inside of a door: trim, armrest, pocket, speaker"""
    p = A(poly); a0, a1 = p[:, 0].min() + .06, p[:, 0].max() - .06
    if i == len(S['doors']) - 1 and len(S['doors']) > 1: a1 -= .14
    y0, y1 = .36, float(tub.top((a0 + a1) / 2)) - .015
    f = lambda a, q: tub(np.abs(a), q) * [sg, 1, 1] - np.stack([sg * (.055 + .025 * sstep(.0, .05, np.minimum(np.abs(q - .36), np.abs(q - y1)))), 0 * q, 0 * q], -1); panel(pn, f, rounded([(a0, y0), (a1, y0), (a1, y1), (a0, y1)], .05), 'dash', out=(sg * 3, .6, 0), back=None, h=.09, lip=.03)
    m = tub(A([(a0 + a1) / 2]), A([.66]))[0]; x = sg * (m[0] - .105); box(pn, (x, .665, (z0 + z1) / 2 - .05), (.07, .05, min(.55, (z0 - z1) * .55)), 'cloth', .02); box(pn, (x + sg * .015, .46, (z0 + z1) / 2), (.04, .11, (z0 - z1) * .5), 'dash', .015); cyl(pn, (x + sg * .025, .48, z0 - .2), (x - sg * .002, .48, z0 - .2), .075, 'plastic', 20); tube(pn, [(x, .80, (z0 + z1) / 2 + .2), (x - sg * .02, .80, (z0 + z1) / 2 + .16), (x - sg * .02, .80, (z0 + z1) / 2 + .1), (x, .80, (z0 + z1) / 2 + .06)], .007, 'chrome', 6)
def mirror_(pn, sg, G2, hs, u0, S):
    p = G2(sg * (u0 + .075), .07); c = p + [sg * .135, .035, .02]; big = S.get('mirror', (.19, .125, .085)); pillow(pn, c, big, 'paint', k=3.4, n=12); pillow(pn, c - [0, .0, .018], (big[0] * .96, big[1] * .9, big[2] * .8), 'plastic', k=4, n=10)
    box(pn, c - [0, 0, big[2] / 2 + .002], (big[0] * .84, big[1] * .76, .006), 'chrome', .002); tube(pn, [p + [0, -.02, 0], p + [sg * .05, -.005, .01], c - [sg * .05, .03, 0]], .014, 'plastic', 8)

def tail(S, INFO, E):
    """behind the last door: sedan and coupe (boot lid), hatch and van (tailgate)"""
    tub, T2, hs, G2, TL, HL, C, az, ax, top_, arch, H, W, ZR, YW, RA, bt, rr, pane, ue, h, lo = [E[k] for k in 'tub T2 hs G2 TL HL C az ax top_ arch H W ZR YW RA bt rr pane ue h lo'.split()]
    kind = S['kind']; G = S['glass']; gb = G['bl']; B = S['tail']; aR = arch(ZR); yB = B['bumperY']; RL = B['lamp']; sh = lambda P: A(P) - [TL, 0]      # (the tail is cut with 0 at its middle)
    T3 = lambda a, q: T2(np.asarray(a) + TL, q) * [1, 1, 1]
    xl = B['lidX']; aL = lambda y: TL - ax(xl, y, True); aL_ = TL - ax(xl, .8, True)      # the lid's edge: metres from the middle of the tail
    lf = TL - az(RL['z'], RL['y0']); y0, y1 = RL['y0'], RL['y1']; back = lambda d: TL - d
    boxy = RL.get('box')
    topq = [(a, top_(a)) for a in np.linspace(rr[0][0], back(aL_), 26)]
    below = [(a, yB) for a in np.linspace(back(aL_), az(S['tail']['bumperZ'], yB - .03), 10)]; ft = [tuple(p) for p in aR if p[1] <= yB][:0]
    archr = [tuple(p) for p in aR]; archu = [p for p in archr if True]
    # rear foot of the arch to the bumper line, over the wheel, down to the sill, up the door line
    back_arch = [p for p in archr if p[0] > az(ZR, .6) and p[1] < yB]; over = [p for p in archr if p not in back_arch]
    if boxy: q = topq + [(back(aL_), yB)] + below[1:]; lampP = A([(back(RL['x0']) if RL['x0'] is not None else back(aL_), y0), (back(lf) - 0, y0), (back(lf), y1), (back(RL['x0']) if RL['x0'] is not None else back(aL_), y1)]); lampP = rounded(lampP, RL.get('r', .03)); holes = [lampP]
    else: q = topq + [(back(aL_), y1)] + [(back(lf) + RL.get('slant', .03), y1), (back(lf), y0)] + [(back(aL_), y0)] + below; lampP = A([(back(aL_), y0), (back(lf), y0), (back(lf) + RL.get('slant', .03), y1), (back(aL_), y1)]); holes = []
    s0_ = S.get('sillY', .30); ft_ = [p for p in over if p[0] < az(ZR, .6) and p[1] < s0_]; over = [p for p in over if p not in ft_] + ([(ft_[0][0], s0_)] if ft_ else [])
    q = q + over + [(az(rr_z(S), .3), bt + .02)][:0] + [tuple(p) for p in rr[::-1] if p[1] > S.get('sillY', .3) + .01][:-1]
    bed = kind == 'pickup'; 
    for sg in (1, -1): panel('body' if not bed else 'bed', T2, A(q) * [sg, 1], 'paint', [p_ * [sg, 1] for p_ in holes], out=C, lip=.03)
    for sg in (1, -1): liner('body' if not bed else 'bed', sg, ZR, YW, RA, W, S)
    for sg, pn in ((1, 'tailL'), (-1, 'tailR')):
        l = (lampP) * [sg, 1]; panel(pn, T2, l, 'red', gap=.002, back=None, out=C, lip=.03, rim='gloss'); cA = l.mean(0); inn = K.inset(l, .016); panel(pn, T2, inn, 'red', off=.004, back=None, out=C, lip=.006)
        hgt = y1 - y0
        for m_, fy, fw in (('amber', .74, .22), ('rev', .26, .20)): lx = np.sort([back(aL_) if not boxy else lampP[:, 0].max(), back(lf)]); d = lx[1] - lx[0]; z0_ = lx[0] + d * .22; z1_ = lx[1] - d * .12; yy = y0 + hgt * fy; panel(pn, T2, A([(z0_, yy - hgt * fw / 2), (z1_, yy - hgt * fw / 2), (z1_, yy + hgt * fw / 2), (z0_, yy + hgt * fw / 2)]) * [sg, 1], m_, off=.0055, back=None, out=C, lip=.004)
    # bumper
    half = [(0, B['low'])] + [(d, B['low']) for d in np.linspace(.15, TL - aR[0][0] - .1, 8)] + [(TL - p[0], p[1]) for p in back_arch[::-1][::-1]] + [(TL - a, yB) for a, _ in below[::-1]] + [(d, yB) for d in np.linspace(aL_, 0, 8)[1:]]
    fb = lambda d, y: T2(TL - np.asarray(d), y); hl = []; PL = B.get('plate')
    if PL and PL[2] == 'bumper': hl.append(rounded(both([(0, PL[0]), (.27, PL[0]), (.27, PL[1]), (0, PL[1])]), .02))
    panel('bumperR', fb, both(half), S.get('bumperMat', 'paint'), hl, out=C, lip=.03, off=S.get('bumpOut', 0))
    dz = rounded(both([(0, B['low'] + .01), (.50, B['low'] + .01), (.46, B['low'] + .10), (0, B['low'] + .10)]), .02); panel('bumperR', fb, dz, 'plastic', off=.003 + S.get('bumpOut', 0), back=None, out=C)
    for sg in (1, -1):
        if B.get('pipes', 1): p = fb(sg * B.get('pipeX', .52), B['low'] + .035); lathe('body', p + [0, 0, .10], (0, 0, -1), [(0, .028), (.115, .030), (.117, .034), (.110, .037), (0, .036)], 'chrome', 20)
        p = fb(sg * .62, B['low'] + .15); panel('bumperR', fb, rounded([(sg * .56, B['low'] + .135), (sg * .74, B['low'] + .135), (sg * .74, B['low'] + .165), (sg * .56, B['low'] + .165)], .01), 'red', off=.002 + S.get('bumpOut', 0), back=None, out=C)
    def plate(part, f, y0, y1, off): panel(part, f, rounded([(-.155, y0), (.155, y0), (.155, y1), (-.155, y1)], .012), 'plate', off=off, back=None, out=C, lip=.004)
    if bed: INFO['tailq'] = None; pickup_bed(S, INFO, E, T2, fb, aL_, yB); return
    Hs = lambda x, z: np.stack([x, H(x, z), z], -1)
    if kind in ('sedan', 'coupe'):
        k0 = lo.x.argmax(); bz = lambda x: np.interp(-np.abs(x), -lo.x[k0:], lo.z[k0:]) - S.get('deckGap', .03); ae = np.linspace(TL * .5, TL, 400); X = tub.edge(ae); k = X[:, 2] < bz(np.minimum(X[:, 0], lo.x.max() * .999)); ed = X[k][::5, [0, 2]]; k2 = ed[:, 0] < 99; ed = ed[k2]
        xs = ed[0, 0]; dk = [(x, bz(x)) for x in np.linspace(0, xs, 12)] + [tuple(p) for p in ed]; dk[-1] = (0, dk[-1][1]); spoil = S.get('spoiler', 0); lp = lambda x, z: np.stack([x, H(x, z) + spoil * sstep(ed[-1, 1] + .22, ed[-1, 1] + .01, z) * (1 - .6 * (np.abs(x) / .8) ** 4), z], -1)
        panel('trunk', lp, both(dk), 'paint', out=(0, -9, 0), lip=.03, thick=.02)
        face = [(0, yB + .004)] + [(d, yB + .004) for d in np.linspace(.1, aL_, 6)] + [(aL_, y) for y in np.linspace(yB, float(top_(back(aL_))), 6)[1:]] + [(d, top_(TL - d)) for d in np.linspace(aL_, 0, 8)]; hs_ = [hl2 for hl2 in []]
        ff = lambda d, y: fb(d, y) + np.stack([0 * y, spoil * sstep(float(top_(TL)) - .09, float(top_(TL)) - .0, y), 0 * y], -1)
        panel('trunk', ff, both(face), 'paint', out=C, lip=.03, thick=.02)
        if PL and PL[2] == 'lid': panel('trunk', fb, rounded(both([(0, PL[0] - .02), (.26, PL[0] - .02), (.24, PL[1] + .03), (0, PL[1] + .03)]), .02), 'gloss', off=.0008, back=None, edge=False, out=C); plate('trunk', fb, PL[0], PL[1], .004)
        else: panel('bumperR', fb, rounded(both([(0, PL[0] - .0), (.27, PL[0]), (.27, PL[1]), (0, PL[1])]), .01), 'plastic', off=-.02, back=None, edge=False, out=C); plate('bumperR', fb, PL[0] + .02, PL[1] - .02, -.012)
        p = fb(0., B.get('badgeY', yB + .31)); cyl('trunk', p + [0, 0, .005], p - [0, 0, .010], .034, 'chrome', 24)
        if B.get('bar'): e = aL_ - .01; u = np.linspace(-e, e, 24); pp, n = K.surf(fb, np.stack([u, np.full(24, B['bar'])], 1)); n *= -np.sign(n[:, 2])[:, None]; tube('trunk', pp + n * .003, .009, B.get('barMat', 'chrome'), 8, False)
        vbk = h - G.get('headerR', .05); w_ = lambda P: A(P) + [0, 0]; t = np.linspace(0, 1, 5); L_ = [(HL - u, .004) for u in np.linspace(0, gb[0] - .006, 6)] + [(HL - (gb[0] + (gb[1] - gb[0]) * s - .006), .004 + (vbk - .008) * s) for s in t[1:]] + [(HL - u, vbk - .004) for u in np.linspace(gb[1] - .006, 0, 6)[1:]]
        back3 = lambda d, v: G2(HL - np.asarray(d), v); g = both([(HL - u, v) for u, v in L_]); panel('glassR', back3, g, 'glass', off=-.005, back=None, edge=False, out=(0, 1.1, 0), h=.07); panel('body', back3, K.inset(g, -.004), 'gloss', [K.inset(g, .03)], off=-.007, back='gloss', thick=.003, edge=False, out=(0, 1.1, 0), h=.05)
        sheet('body', lambda x, z: np.stack([x, H(x, z) - .02, z], -1), np.linspace(-.62, .62, 8), np.linspace(float(bz(0)) + .0, float(bz(0)) + .30, 4), 'dash', flip=False, two='dash')
        INFO['deck'] = (lp, ed, bz, fb, aL_)
    else:   # a tailgate: the lower face, the pillars beside the glass, the spoiler above it
        face = [(0, yB + .004)] + [(d, yB + .004) for d in np.linspace(.1, aL_, 6)] + [(aL_, y) for y in np.linspace(yB, float(top_(back(aL_))), 6)[1:]] + [(d, top_(TL - d)) for d in np.linspace(aL_, 0, 8)]; panel('trunk', fb, both(face), 'paint', out=C, lip=.03, thick=.02)
        back3 = lambda d, v: G2(HL - np.asarray(d), v); vbk = h - G.get('headerR', .07); g = rounded(both([(0, .03), (gb[0], .03), (gb[1], vbk), (0, vbk)]), .03); gate = both([(0, 0), (gb[2] - .004, 0), (gb[3] - .004, h), (0, h)]); panel('trunk', back3, gate, 'paint', [K.inset(g, -.002)], out=(0, 1.1, 0), lip=.03, thick=.03, back='dash'); panel('glassR', back3, g, 'glass', off=-.005, back=None, edge=False, out=(0, 1.1, 0), h=.07); panel('trunk', back3, K.inset(g, -.004), 'gloss', [K.inset(g, .03)], off=-.007, back='gloss', thick=.003, edge=False, out=(0, 1.1, 0), h=.05)
        if PL[2] == 'lid': panel('trunk', fb, rounded(both([(0, PL[0] - .02), (.26, PL[0] - .02), (.24, PL[1] + .03), (0, PL[1] + .03)]), .02), 'gloss', off=.0008, back=None, edge=False, out=C); plate('trunk', fb, PL[0], PL[1], .004)
        else: panel('bumperR', fb, rounded(both([(0, PL[0] - .0), (.27, PL[0]), (.27, PL[1]), (0, PL[1])]), .01), 'plastic', off=-.02, back=None, edge=False, out=C); plate('bumperR', fb, PL[0] + .02, PL[1] - .02, -.012)
        p = fb(0., float(top_(TL)) - .12); cyl('trunk', p + [0, 0, .005], p - [0, 0, .010], .034, 'chrome', 24)
        if S.get('wing'):
            e = hs.edge(A([HL - .001]))[0]; w = S['wing']; sheet('trunk', lambda x, v: np.stack([x, e[1] + .012 - .10 * (np.abs(x) / .62) ** 3 * .25 - v * .035 + .02 * np.sin(v * 3.1), e[2] + .06 - v * w + .05 * (np.abs(x) / .6) ** 4], -1), np.linspace(-.52, .52, 18), np.linspace(0, 1, 7), 'paint', flip=False, two='gloss')
        INFO['deck'] = (None, None, None, fb, aL_)
def rr_z(S): return S['rearLine'][-1][0]

def pickup_bed(S, INFO, E, T2, fb, aL_, yB):
    tub, H, W, TL, top_, C, ZR, YW, RA, hs, G2, HL, h = [E[k] for k in 'tub H W TL top_ C ZR YW RA hs G2 HL h'.split()]; B = S['tail']; PL = B['plate']; G = S['glass']; gb = G['bl']; zf = S['bedZ']; zb = float(tub.edge(A([TL]))[0][2]) + .03; yt = float(top_(TL * .8)); yf = .62
    face = [(0, yB + .004)] + [(d, yB + .004) for d in np.linspace(.1, aL_, 6)] + [(aL_, y) for y in np.linspace(yB, float(top_(TL - aL_)), 6)[1:]] + [(d, top_(TL - d)) for d in np.linspace(aL_, 0, 8)]; panel('trunk', fb, both(face), 'paint', out=C, lip=.05, thick=.04)
    panel('trunk', fb, rounded(both([(0, (yB + yt) / 2 - .07), (.50, (yB + yt) / 2 - .07), (.50, (yB + yt) / 2 + .07), (0, (yB + yt) / 2 + .07)]), .03), 'paint', off=.006, back=None, out=C, lip=.01); p = fb(0., yt - .09); box('trunk', p + [0, 0, .0], (.20, .055, .03), 'plastic', .01)
    panel('bumperR', fb, rounded(both([(0, PL[0]), (.20, PL[0]), (.20, PL[1]), (0, PL[1])]), .01), 'plastic', off=S.get('bumpOut', 0) + .002, back=None, out=C); panel('bumperR', fb, rounded(both([(0, PL[0] + .015), (.15, PL[0] + .015), (.15, PL[1] - .015), (0, PL[1] - .015)]), .01), 'plate', off=S.get('bumpOut', 0) + .005, back=None, out=C)
    xi = W - .20; xw = .56
    for i in range(int(xi * 2 / .11)): x = -xi + .055 + i * .11; box('bed', (x, yf, (zf + zb) / 2), (.07, .022, zf - zb - .01), 'inner', .006)
    box('bed', (0, yf - .015, (zf + zb) / 2), (2 * xi, .02, zf - zb), 'inner', .002)
    for s in (1, -1):
        box('bed', (s * (xi + .012), (yf + yt) / 2 - .01, (zf + zb) / 2), (.024, yt - yf, zf - zb), 'inner', .006); box('bed', (s * (xi + .055), yt - .012, (zf + zb) / 2 + .08), (.13, .03, zf - zb - .16), 'plastic', .01)
        box('bed', (s * (xi - .10), yf + .10, ZR), (.22, .20, RA * 1.9), 'inner', .05, taper=(.9, .72))
    box('bed', (0, (yf + yt) / 2, zf - .015), (2 * xi, yt - yf + .02, .03), 'inner', .008)
    panel('bed', T2, [(tub.mark(z=zf, y=.6), .40), (tub.mark(z=zf - .01, y=.6), .40), (tub.mark(z=zf - .01, y=.6), .9), (tub.mark(z=zf, y=.6), .9)], 'paint', out=C) if False else None
    vbk = h - G.get('headerR', .05); back3 = lambda d, v: G2(HL - np.asarray(d), v); g = rounded(both([(0, .05), (gb[0] - .006, .05), (gb[1] - .006, vbk - .004), (0, vbk - .004)]), .03); panel('glassR', back3, g, 'glass', off=-.005, back=None, edge=False, out=(0, 1.1, 0), h=.07); panel('body', back3, K.inset(g, -.03), 'gloss', [K.inset(g, .025)], off=-.007, back='gloss', thick=.003, edge=False, out=(0, 1.1, 0), h=.05)
    rl = S['rearLine']; az_ = lambda z, y: tub.mark(z=z, y=y); s0 = S.get('sillY', .3); zk = zf + .03
    for sg in (1, -1): panel('body', T2, A([(az_(z, min(y, .8)), y if k else float(top_(az_(z, .8)))) for k, (z, y) in enumerate(rl) if y > s0] + [(az_(zk, .5), s0 - .05), (az_(zk, .8), float(top_(az_(zk, .8))))]) * [sg, 1], 'paint', out=C, lip=.03)
    zc = float(hs.lo.z[-1]) + .0; box('body', (0, .66, zc + .02), (2 * W - .18, .70, .04), 'paint', .015)
    INFO['deck'] = (None, None, None, fb, aL_)

def seat(part, x, z, mat, y=.34, w=.50, lean=22, head=True):
    R = rot(-lean); up = R[1]; pillow(part, (x, y, z), (w, .15, .52), mat, R=rot(-7), k=3.4); [pillow(part, (x + s * w * .44, y + .035, z + .01), (.10, .15, .50), mat, R=rot(-7), k=2.8, n=10) for s in (1, -1)]
    c = A([x, y + .04, z - .24]); pillow(part, c + up * .30, (w * .96, .62, .13), mat, R=R, k=3.6); [pillow(part, c + up * .28 + R[2] * .045 + [s * w * .43, 0, 0], (.10, .50, .13), mat, R=R, k=2.8, n=10) for s in (1, -1)]
    pillow(part, c + up * .28 - R[2] * .035, (w * .9, .58, .10), 'dash', R=R, k=4, n=10)
    if head: pillow(part, c + up * .70 + R[2] * .01, (.27, .18, .11), mat, R=R, k=3); [cyl(part, c + up * .56 + [s * .06, 0, 0], c + up * .66 + [s * .06, 0, 0], .007, 'chrome', 8) for s in (1, -1)]
    box(part, (x, y - .13, z), (w * .8, .12, .44), 'plastic', .02); tube(part, [c + up * .52 + [np.sign(x) * w * .4, 0, .05], c + up * .2 + [0, 0, .11], (x - np.sign(x) * w * .42, y + .09, z - .18)], .018, 'belt', 4) if head == 9 else None
def cabin(S, INFO, W, H, R, ZF, ZR, hs):
    c = S['cabin']; zf = c['firewall']; zd = c['dash']; fy = c.get('floor', .22); zs = c['seat']; m = c.get('cloth', 'cloth'); wi = W - .13; zr = c['back']; xs = c.get('seatX', .37)
    fl = lambda x, z: np.stack([x, fy + .16 * np.exp(-(x / .13) ** 4) + .32 * sstep(zf - .28, zf, z), z], -1); sheet('body', fl, np.linspace(-wi, wi, 27), np.linspace(zr - .05, zf, 24), 'carpet', flip=True, two='under')
    sheet('body', lambda x, y: np.stack([x, y, zf + .02 * np.cos(x * 9)], -1), np.linspace(-wi, wi, 10), np.linspace(fy + .28, float(H(.0, zf)) - .03, 6), 'dash', flip=True, two='inner')
    for s in (1, -1):
        box('body', (s * (W - .115), fy + .05, (zf + zr) / 2), (.11, .15, zf - zr), 'inner', .03)      # sill
        yt_ = float(H(.82, c['hinge'])) - .075; box('body', (s * (W - .115), (yt_ + .28) / 2, c['hinge']), (.085, yt_ - .28, .11), 'inner', .02)                 # hinge pillar
        if 'bpillar' in c:
            z = c['bpillar']; yt_ = float(H(.82, z)) - .07; box('body', (s * (W - .135), (yt_ + .26) / 2, z), (.07, yt_ - .26, .15), 'dash', .025); u = hs.mark(z); p = A([hs(u, v) for v in np.linspace(.0, hs.h - .07, 5)]); p = p * [s, 1, 1] - [s * .045, 0, 0]; tube('body', p, .032, 'dash', 8, False); tube('body', [p[3], p[1] - [s * .03, 0, -.02], (s * (W - .2), .55, z + .06), (s * (W - .2), .36, z + .05)], .012, 'belt', 4)
    # dashboard
    yd = float(H(0, zd)) - .035; prof = bsp([(0, .16), (.02, -.02), (-.04, -.16), (.02, -.24), (.10, -.34), (.16, -.40)])      # (height, towards the driver)
    def dash(x, t): i = t * (len(prof) - 1); py = np.interp(i, np.arange(len(prof)), prof[:, 0]); pz = np.interp(i, np.arange(len(prof)), prof[:, 1]); hood = .035 * np.exp(-((x - xs) / .17) ** 4) * sstep(.25, .45, t) * sstep(.75, .55, t); return np.stack([x, yd - py * .0 - DY(t) + hood, zd + DZ(t) + hood * -.6], -1)
    DY = pchip([(0, .0), (.35, -.005), (.5, .012), (.6, .06), (.75, .16), (.9, .25), (1, .33)]); DZ = pchip([(0, .20), (.35, -.02), (.5, -.10), (.6, -.125), (.75, -.10), (.9, -.06), (1, .04)]); sheet('body', dash, np.linspace(-wi, wi, 40), np.linspace(0, 1, 26), 'dash', flip=True, two='dash')
    for s in (-wi + .12, -.10, .10, wi - .12): box('body', (s, yd - .075, zd - .122), (.15 if abs(s) > .2 else .12, .06, .02), 'gloss', .008); [box('body', (s, yd - .060 - k * .014, zd - .133), (.13 if abs(s) > .2 else .10, .004, .004), 'plastic', .001) for k in range(3)]
    box('body', (0, yd + .015, zd - .10), (.30, .15, .016), 'gloss', .006, R=rot(8)); box('body', (xs, yd - .02, zd - .115), (.27, .09, .012), 'gloss', .005, R=rot(18)); box('body', (0, yd - .20, zd - .125), (.24, .05, .02), 'gloss', .006); [cyl('body', (k * .085, yd - .20, zd - .13), (k * .085, yd - .20, zd - .155), .018, 'alloy', 16) for k in (-1, 0, 1)]
    box('body', (0, fy + .19, (zd + zs) / 2 - .18), (.21, .17, .95), 'dash', .035); cyl('body', (0, fy + .27, zs + .22), (0, fy + .37, zs + .20), .009, 'chrome', 8); pillow('body', (0, fy + .40, zs + .195), (.05, .07, .05), 'gloss', k=2.4, n=8); box('body', (0, fy + .31, zs - .16), (.17, .07, .28), m, .025)
    wc = A([xs, yd - .07, zd - .30]); wr = rot(-24)
    th = np.linspace(0, 2 * math.pi, 37); ring = wc + .185 * (np.cos(th)[:, None] * wr[0] + np.sin(th)[:, None] * wr[1]); tube('steer', ring, .0155, 'dash', 8, False); pillow('steer', wc + wr[2] * .005, (.17, .12, .06), 'dash', R=wr, k=3, n=10); cyl('steer', wc - wr[2] * .026, wc - wr[2] * .032, .022, 'chrome', 16)
    for a in (0, math.pi, -math.pi / 2): d = math.cos(a) * wr[0] + math.sin(a) * wr[1]; tube('steer', [wc + d * .06, wc + d * .175], .014, 'gloss', 6, False)
    cyl('body', wc + wr[2] * .03, wc + wr[2] * .24 - [0, .02, 0], .035, 'dash', 14); INFO['wheelC'] = (wc, wr[2])
    [tube('body', [wc + wr[2] * .06 + [s * .03, 0, 0], wc + wr[2] * .05 + [s * .17, .01, 0]], .007, 'plastic', 6, False) for s in (1, -1)]
    for k, x in ((0, xs - .12), (1, xs - .01)): box('body', (x, fy + .17, zf - .24), (.07 if k == 0 else .05, .075 if k == 0 else .11, .02), 'plastic', .008, R=rot(35)); tube('body', [(x, fy + .2, zf - .23), (x, fy + .36, zf - .12)], .008, 'steel', 6, False)
    for s in (1, -1): seat('body', s * xs, zs, m, fy + .22)
    if 'rear' in c:
        z = c['rear']; w = W * 2 - .42; pillow('body', (0, fy + .22, z), (w, .17, .52), m, R=rot(-6), k=5); Rr = rot(-24); cc = A([0, fy + .26, z - .24]); pillow('body', cc + Rr[1] * .28, (w, .60, .14), m, R=Rr, k=5); [pillow('body', cc + Rr[1] * .63 + [x, 0, 0], (.25, .14, .10), m, R=Rr, k=3, n=10) for x in (-.42, .42)]; [box('body', cc + Rr[1] * .28 + Rr[2] * .068 + [x, 0, 0], (.006, .5, .01), 'dash', .002, R=Rr) for x in (-.2, .2)]
    z = float(hs.hi.z[0]) + .02; box('body', (0, float(R(0, z)) - .11, z + .07), (.22, .06, .02), 'plastic', .01); cyl('body', (0, float(R(0, z)) - .04, z + .05), (0, float(R(0, z)) - .09, z + .07), .008, 'plastic', 8)
    for s in (1, -1): box('body', (s * .30, float(R(.3, z - .12)) - .046, z - .13), (.36, .012, .13), 'white', .005, R=rot(-4))
    # under and behind
    zt = S['tailZ'] + .12
    if S['kind'] != 'pickup':
        ty = .40; sheet('body', lambda x, z: np.stack([x, ty + .02 * np.sin(z * 30) * 0 + .0 * x, z], -1), np.linspace(-wi + .04, wi - .04, 10), np.linspace(zt, zr + .02, 10), 'carpet', flip=True, two='under'); sheet('body', lambda x, y: np.stack([x, y, zr + .0 * x], -1), np.linspace(-wi, wi, 6), np.linspace(fy, ty, 3), 'under', flip=False, two='under')
        box('body', (0, .52, zt + .06), (1.34, .32, .03), 'inner', .01); box('bumperR', (0, .47, zt + .0), (1.16, .10, .06), 'steel', .01)
        for s in (1, -1): sheet('body', lambda z, y: np.stack([s * (W - .17) + 0 * z, y, z], -1), np.linspace(zt + .22, ZR - .42, 5), np.linspace(.38, .86, 4), 'carpet', flip=s < 0, two='inner'); box('body', (s * (W - .25), .60, ZR), (.22, .42, .74), 'carpet', .09, taper=(.8, .7)); box('body', (s * .46, .31, (ZR + zt) / 2 + .1), (.08, .09, abs(ZR - zt) - .05), 'under', .01)
    else:
        for s in (1, -1): box('bed', (s * .44, .47, (S['bedZ'] + zt) / 2 + .1), (.07, .14, S['bedZ'] - zt + .25), 'under', .01)
        for z in np.linspace(S['bedZ'] - .15, zt + .05, 5): box('bed', (0, .52, z), (.9, .06, .07), 'under', .01)
        box('bumperR', (0, .50, zt - .03), (1.3, .10, .06), 'steel', .01)
    box('body', (.0, .25, ZR + .62), (.86, .17, .46), 'plastic', .05); tube('body', [(.10, .24, zf + .1), (.13, .20, zf - .5), (.16, .19, 0), (.18, .19, ZR + .9), (.34, .22, ZR + .35), (.42, .34, ZR), (.45, .30, zt + .25)], .028, 'rust', 10); cyl('body', (.15, .19, .15), (.15, .19, -.35), .065, 'rust', 16); [cyl('body', (s * .40, .30, zt + .32), (s * .40, .30, zt + .05), .095, 'rust', 18) for s in ((1, -1) if S['tail'].get('pipes', 1) else (1,))]
    if S.get('drive') != 'fwd': cyl('driveshaft', (0, .26, zf - .35), (0, .26, ZR + .18), .036, 'steel', 12)
    pillow('diff', (0, .29, ZR), (.30, .24, .30), 'alloy' if S.get('drive') != 'fwd' else 'steel', k=2.6, n=10)
def bsp(p): return K.bspline(p, 40)
def bay(S, INFO, W, H, ZF, RW, tub):
    c = S['cabin']; zf = c['firewall']; E = S['engine']; zn = S['noseZ']; zr = zn - .30; top = float(H(.60, ZF)) - .03; xr = .44
    for s in (1, -1):
        box('rail' + 'RL'[s > 0], (s * xr, .43, (zf + zn - .20) / 2), (.085, .13, zn - .20 - zf), 'inner', .012); sheet('body', lambda z, y: np.stack([s * (.56 + .05 * sstep(.45, .75, y)), y, z], -1), np.linspace(zf, zr + .02, 10), np.linspace(.44, float(H(.6, zr)) - .11, 6), 'inner', flip=s > 0, two='under')
        cyl('body', (s * .575, .52, ZF - .02), (s * .575, top - .09, ZF - .02), .105, 'inner', 22, r2=.095); cyl('body', (s * .575, top - .095, ZF - .02), (s * .575, top - .078, ZF - .02), .05, 'steel', 16); [cyl('body', (s * .575 + .065 * math.cos(t), top - .09, ZF - .02 + .065 * math.sin(t)), (s * .575 + .065 * math.cos(t), top - .074, ZF - .02 + .065 * math.sin(t)), .009, 'steel', 6) for t in (.5, 2.6, 4.7)]
        sheet('body', lambda x, z, s=s: np.stack([x, H(x, z) - .10, z], -1), np.linspace(s * .60, s * .735, 3), np.linspace(zf, zr - .05, 10), 'inner', flip=s < 0, two='under')
    f = 'core'; box(f, (0, float(H(.35, zr)) - .11, zr), (1.0, .045, .06), 'plastic', .01); box(f, (0, .26, zr), (1.0, .05, .05), 'under', .01); [box(f, (s * .52, .50, zr), (.05, .50, .05), 'under', .01) for s in (1, -1)]
    box('radiator', (0, .48, zr - .02), (.78, .40, .035), 'under', .006); [box('radiator', (0, .30 + i * .0155, zr + .0), (.74, .004, .006), 'alloy', .001) for i in range(24)]; [box('radiator', (s * .395, .48, zr - .02), (.03, .41, .05), 'plastic', .008) for s in (1, -1)]
    lathe('radiator', (0, .48, zr - .075), (0, 0, 1), [(0, .175), (.035, .178), (.035, .170), (0, .168)], 'plastic', 30); [box('radiator', (.09 * math.cos(t), .48 + .09 * math.sin(t), zr - .06), (.14, .035, .008), 'plastic', .003, R=rot(20, 0, math.degrees(t))) for t in np.linspace(0, 2 * math.pi, 8)[:-1]]
    box('bumperF', (0, .47, zn - .155), (1.24, .115, .065), 'alloy', .012); [cyl('bumperF', (s * xr, .45, zn - .30), (s * xr, .45, zn - .17), .045, 'steel', 12) for s in (1, -1)]; box('bumperF', (0, .52, zn - .10), (1.1, .07, .05), 'white', .02)
    # engine
    cx, cy, cz = E['at']; w, hh, l = E['size']; e = 'engine'; tr = E.get('across', True)
    box(e, (cx, cy - .05, cz), (w, hh * .62, l), 'alloy', .02); box(e, (cx, cy - hh * .42, cz), (w * .9, hh * .22, l * .8), 'steel', .03, taper=(1, 1)); box(e, (cx, cy + hh * .32, cz), (w * .94, hh * .22, l * .72), 'alloy', .015)
    box(e, (cx, cy + hh * .46, cz), (w * .90, .055, l * .62), 'plastic', .02); [box(e, (cx + (k - 1.5) * w * .2 if tr else cx, cy + hh * .46 + .03, cz if tr else cz + (k - 1.5) * l * .15), (w * .10 if tr else w * .5, .012, l * .5 if tr else l * .08), 'gloss', .005) for k in range(4)]; box(e, (cx, cy + hh * .46 + .032, cz + (l * .22 if tr else 0)), (.16, .008, .035), 'chrome', .002)
    for k in range(4):
        if tr: x = cx + (k - 1.5) * w * .2; tube(e, [(x, cy + hh * .30, cz + l * .36), (x, cy + hh * .34, cz + l * .62), (x, cy + hh * .05, cz + l * .74)], .019, 'plastic', 8); tube(e, [(x, cy + hh * .22, cz - l * .36), (x, cy + hh * .12, cz - l * .55), (x * .6 + cx * .4, cy - hh * .25, cz - l * .55)], .016, 'rust', 8)
        else: [tube(e, [(cx + s * w * .3, cy + hh * .25, cz + (k - 1.5) * l * .2), (cx + s * w * .55, cy + hh * .15, cz + (k - 1.5) * l * .2), (cx + s * w * .55, cy - hh * .25, cz + (k - 1.5) * l * .14)], .017, 'rust', 8) for s in (1, -1)]
    if tr: box(e, (cx, cy + hh * .02, cz + l * .76), (w * .86, .10, .10), 'plastic', .035)
    d = A([1., 0, 0]) if tr else A([0, 0, 1.]); o = A([cx, cy, cz]) + d * ((w if tr else l) / 2); pr = (0, -.05, 0) if tr else (0, -.05, 0)
    for q, r in (((0, -.12, .0), .075), ((0, .05, .11), .05), ((0, .10, -.08), .045), ((0, -.04, .17), .035)): p = o + (A(q) if tr else A([q[2], q[1], 0])); cyl(e, p, p + d * .03, r, 'steel', 20); cyl(e, p + d * .01, p + d * .022, r + .004, 'rubber', 20)
    p = o + (A([-.07, .06, .15]) if tr else A([.17, .06, -.07])); cyl(e, p - d * .05, p + d * .03, .06, 'alloy', 18)
    g = A([cx, cy, cz]) - d * ((w if tr else l) / 2); pillow('gearbox', g - d * .13 - [0, .07, 0], (.30, .34, .34) if tr else (.30, .30, .42), 'alloy', k=3.2, n=12); tr or cyl('gearbox', g - d * .25 - [0, .07, 0], g - d * .55 - [0, .07, 0], .085, 'alloy', 16, r2=.06)
    bx = -.44 if E.get('battery', 1) > 0 else .44; box('body', (bx, top - .22, zf + .22), (.17, .19, .24), 'plastic', .012); [cyl('body', (bx, top - .125, zf + .22 + s * .08), (bx, top - .105, zf + .22 + s * .08), .012, 'steel', 10) for s in (1, -1)]; box('body', (bx, top - .124, zf + .30), (.05, .02, .05), 'red', .006)
    box('body', (-bx, top - .20, zf + .36), (.16, .15, .20), 'white', .03); cyl('body', (-bx, top - .125, zf + .36), (-bx, top - .10, zf + .36), .028, 'gloss', 16); cyl('body', (.36, top - .17, zf + .02), (.36, top - .17, zf + .14), .115, 'gloss', 24); cyl('body', (.36, top - .17, zf + .14), (.36, top - .17, zf + .26), .03, 'alloy', 12)
    box('body', (-bx * .95, float(H(.5, zr - .1)) - .20, zr - .16), (.24, .17, .22), 'plastic', .03); tube('body', [(-bx * .8, top - .2, zr - .26), (-bx * .5, top - .16, zr - .36), (cx, top - .14, zr - .38)], .038, 'plastic', 12); tube('radiator', [(.30, .64, zr - .05), (.26, .66, zr - .14), (cx + .15, cy + .12, cz + l * .5)], .019, 'rubber', 10); tube('radiator', [(-.30, .33, zr - .05), (-.26, .33, zr - .14), (cx - .15, cy - .12, cz + l * .5)], .019, 'rubber', 10)
    box('body', (0, .245, (ZF + zr) / 2), (.92, .012, zr - ZF + .3), 'plastic', .004); box('body', (0, .255, ZF - .05), (.90, .07, .16), 'under', .02)
