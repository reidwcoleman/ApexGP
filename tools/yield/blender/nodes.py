"""The skeleton the physics runs on: nodes (mass points) sampled from the sheet metal, beams between them, and the
triangles other things collide with. Strengths live in src/yield/sim/build.ts; here is only what is joined to what."""
import numpy as np, math
from kit import A, unit
class Net:
    def __init__(s): s.P, s.M, s.G, s.Z, s.nm, s.B, s.T, s.att, s.seen = [], [], [], [], {}, [], [], [], set(); s.tag = {}
    def add(s, name, p, m, g, z):
        i = len(s.P); s.P.append([float(v) for v in p]); s.M.append(m); s.G.append(g); s.Z.append(z); s.nm[name] = i; return i
    def beam(s, i, j, c):
        k = (min(i, j), max(i, j))
        if i != j and k not in s.seen: s.seen.add(k); s.B.append([k[0], k[1], c])
    def net(s, ids, r, cls, least=6):
        P = A(s.P); ids = list(ids)
        for i in ids:
            d = np.linalg.norm(P[ids] - P[i], axis=1); o = np.argsort(d)
            for n, j in enumerate(o[1:]):
                if d[j] < r or n < least: s.beam(i, ids[j], cls(i, ids[j]) if callable(cls) else cls)
    def tie(s, name, xs, ys, cls, r=.5, n=3, strength=1.):
        """a joint that lets go as one: every node of xs to its n nearest in ys"""
        P = A(s.P); bs = []
        for i in xs:
            d = np.linalg.norm(P[ys] - P[i], axis=1); o = [k for k in np.argsort(d)[:n] if d[k] < r]
            for k in o: bs.append([i, int(ys[k])])
        s.att.append(dict(name=name, cls=cls, k=strength, beams=bs))
    def quads(s, g, out, tag=None):
        """a grid of node ids -> triangles facing away from `out`"""
        P = A(s.P)
        for r in range(len(g) - 1):
            for c in range(len(g[0]) - 1):
                t0 = len(s.T); tg = tag[c] if isinstance(tag, (list, tuple)) else tag
                q = [g[r][c], g[r][c + 1], g[r + 1][c + 1], g[r + 1][c]]
                for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                    if len(set(t)) < 3: continue
                    a, b, d = P[list(t)]; n = np.cross(b - a, d - a); s.T.append(list(t) if n @ ((a + b + d) / 3 - A(out)) > 0 else [t[0], t[2], t[1]])
                if tg: s.tag.update({k: tg for k in range(t0, len(s.T))})

def nodes(S, I, E):
    N = Net(); tub, hs, H, R, W, ZF, ZR, RW, YW, az, ax, hood, cz, ue, vt, TL, HL, top = [E[k] for k in 'tub hs H R W ZF ZR RW YW az ax hood cz ue vt TL HL top'.split()]
    c = S['cabin']; zf, zh, zr, fy = c['firewall'], c['hinge'], c['back'], c.get('floor', .22); zb = c.get('bpillar', (zh + zr) / 2); zn, zt = S['noseZ'], S['tailZ']; RA = E['RA']; kind = S['kind']; MS = S['mass']; C = A([0, .6, 0]); truck = kind == 'pickup'
    side = lambda z, y, d=.012: tub(A([az(z, min(y, .75))]), A([y]))[0] - [d, 0, 0]
    both = lambda f: [f(1), f(-1)]
    # ------------------------------------------------ the shell
    wi = W - .12; fs = [zf - .05, (zf + zb) / 2 + .1, zb, (zb + zr) / 2 - .05, zr]; gf = []
    for k, z in enumerate(fs): gf.append([N.add(f'fl{k}{j}', (x, fy + (.0 if abs(x) > .5 else .02), z), 1, 'b', 'cell') for j, x in enumerate((wi, .30, -.30, -wi))])
    sillO = [[N.add(f'si{k}{"LR"[s < 0]}', side(z, .30) * [s, 1, 1], 1, 'b', 'cell') for k, z in enumerate((zh - .06, zb, max(zr, ZR + RA + .06)))] for s in (1, -1)]
    yc = float(H(0, zf)) - .03; cow = [N.add(f'co{j}', (x, float(H(x, zf + .02)) - .035, zf + .03), 1, 'b', 'cell') for j, x in enumerate((.68, .24, -.24, -.68))]; fw = [N.add(f'fw{j}', (x, .58, zf), 1, 'b', 'cell') for j, x in enumerate((.58, 0, -.58))]
    hp = [[N.add(f'hp{k}{"LR"[s < 0]}', (s * (W - .10), y, zh), 1, 'b', 'cell') for k, y in enumerate((.48, .84))] for s in (1, -1)]
    zz = [float(hs.hi.z[0]) - .03, zb, float(hs.hi.z[-1]) + .04]; roof = []; xh = lambda z: float(np.interp(-z, -hs.hi.z[hs.hi.x.argmax() - 1:], hs.hi.x[hs.hi.x.argmax() - 1:])) if z < hs.hi.z[hs.hi.x.argmax()] else float(np.interp(z, hs.hi.z[:hs.hi.x.argmax()][::-1], hs.hi.x[:hs.hi.x.argmax()][::-1]))
    if kind == 'van' : zz = [zz[0], zb, (zb + zz[2]) / 2 - .1, zz[2]]
    for k, z in enumerate(zz): e = min(max(xh(z) - .03, .40), 9); roof.append([N.add(f'ro{k}{j}', (x, float(R(x, z)) - .02, z), 1, 'b', 'roof') for j, x in enumerate((e, e * .36, -e * .36, -e))])
    bp = []
    for s in (1, -1): q = hs(hs.mark(zb, .1), .08) * [s, 1, 1]; bp.append([N.add(f'bp0{"LR"[s < 0]}', (s * (W - .10), .56, zb), 1, 'b', 'cell'), N.add(f'bp1{"LR"[s < 0]}', q - [s * .03, .03, 0], 1, 'b', 'cell')])
    ap = [N.add(f'ap{"LR"[s < 0]}', hs(ue[0] - .03, hs.h * .5) * [s, 1, 1] - [s * .015, 0, 0], 1, 'b', 'roof') for s in (1, -1)]
    zg = float(hs.lo.z[-1]); cb = [N.add(f'cb{"LR"[s < 0]}', hs(hs.mark(S['cbZ'], .03) if 'cbZ' in S else min(ue[-1] + .05, HL - .2), .03) * [s, 1, 1] - [s * .03, .02, 0], 1, 'b', 'cell') for s in (1, -1)]
    shelf = [N.add(f'sh{j}', (x, float(H(x, zg)) - .035, zg + .02), 1, 'b', 'cell' if kind != 'sedan' else 'tail') for j, x in enumerate((.50, 0, -.50))]; sb = [N.add(f'sb{j}', (x, .58, zr), 1, 'b', 'cell') for j, x in enumerate((wi, 0, -wi))]
    xr = .44; rails = []; zc = zn - .30
    for s in (1, -1): rails.append([N.add(f'ra{k}{"LR"[s < 0]}', (s * xr, .43, z), 1, 'b', 'rail') for k, z in enumerate((zf + .12, ZF - .02, (ZF + zc) / 2 + .02, zc + .06))])
    ur = [[N.add(f'ur{k}{"LR"[s < 0]}', (s * .66, float(H(.66, z)) - .12, z), 1, 'b', 'rail') for k, z in enumerate((ZF + .05, zc + .04))] for s in (1, -1)]; st = [N.add(f'stF{"LR"[s < 0]}', (s * .575, float(H(.575, ZF)) - .08, ZF - .02), 1, 'b', 'cell') for s in (1, -1)]
    # the rear: boot floor, rails, tail panel
    yb_ = .41; zq = zt + .10; rear = []
    for s in (1, -1): rear.append([N.add(f're{k}{"LR"[s < 0]}', (s * .46, .36, z), 1, 'b', 'rail2') for k, z in enumerate((ZR + .30, ZR - .05, (ZR + zq) / 2, zq))])
    strt = float(min(.86, H(0, ZR) - .10)) if not truck else .74
    st += [N.add(f'stR{"LR"[s < 0]}', (s * .55, strt, ZR - .02), 1, 'b', 'cell') for s in (1, -1)]
    sub = lambda k: {0: 1, 1: -1, 2: 1, 3: -1}[k]; picks = []; tw = S['wheel'][1]; xw = W - tw / 2 - S.get('tuck', .022); INF = dict(wheels=[])
    for k in range(4):
        s = sub(k); z = (ZF, ZR)[k // 2]; i_ = S.get('armIn', .36)
        picks.append([N.add(f'p{n}{k}', (s * x, y, z + d), 1, 'b', 'sub') for n, x, y, d in (('a', i_, YW - .085, .17), ('b', i_, YW - .085, -.17), ('c', .50, YW + .17, .13), ('d', .50, YW + .17, -.13), ('r', i_, YW - .045, -.135 if k < 2 else .135))])
    skin = []
    if not truck:
        for s in (1, -1):
            g = []
            zs = (min(E['ZR'] + RA * .55, rz(S, .8) - .10), ZR, ZR - RA * .75, zt + .16)
            g.append([N.add(f'q0{k}{"LR"[s < 0]}', side(z, min(float(top(az(z, .7))) - .035, 1.1)) * [s, 1, 1], 1, 'b', 'skin') for k, z in enumerate(zs)])
            g.append([N.add(f'q1{k}{"LR"[s < 0]}', side(z, .74 if k < 3 else .76) * [s, 1, 1], 1, 'b', 'skin') for k, z in enumerate(zs)]); g.append([N.add(f'q2{"LR"[s < 0]}', side(ZR - RA - .05, .56) * [s, 1, 1], 1, 'b', 'skin')]); skin.append(g)
        tp = [[N.add(f'tp{k}{j}', (x, y, zq + (.0 if y < .6 else -.01)), 1, 'b', 'tail') for j, x in enumerate((.66, .22, -.22, -.66))] for k, y in enumerate((.42, .70))]
    if kind in ('hatch', 'van'):
        gp = []       # the frame of the tailgate
        for s in (1, -1): q = [hs(HL - E['S']['glass']['bl'][2] + .03 - (E['S']['glass']['bl'][2] - E['S']['glass']['bl'][3]) * 0, .03) if 0 else None]
    b = [i for i, g in enumerate(N.G) if g == 'b']
    rank = dict(skin=0, tail=1, roof=2, rail=3, rail2=3, sub=4, cell=5); nm = {0: 'skin', 1: 'tail', 2: 'roof', 3: 'rail', 4: 'sub', 5: 'cell'}
    def bc(i, j):
        a, d = sorted((N.Z[i], N.Z[j]), key=lambda z: rank[z]); return nm[rank[a]] if a != 'sub' else 'sub'
    N.net(b, S.get('reach', .60), bc, 7)
    for s in (0, 1):    # long members: the rails end to end, sills, roof rails, pillars
        L = lambda *a: [N.beam(a[i], a[i + 1], 'cell') for i in range(len(a) - 1)]
        L(sillO[s][0], sillO[s][1], sillO[s][2]); N.beam(sillO[s][0], sillO[s][2], 'cell'); e = (0, 3)[s]
        for k in range(len(zz) - 1): N.beam(roof[k][e], roof[k + 1][e], 'cell')
        N.beam(cow[e], ap[s], 'roof'); N.beam(ap[s], roof[0][e], 'roof'); N.beam(cow[e], roof[0][e], 'roof'); N.beam(hp[s][1], roof[0][e], 'roof'); N.beam(bp[s][1], roof[1][e], 'cell'); N.beam(bp[s][0], roof[1][e], 'cell'); N.beam(cb[s], roof[-1][e], 'roof'); N.beam(cb[s], roof[1][e], 'roof'); N.beam(bp[s][1], roof[0][e], 'roof'); N.beam(bp[s][1], roof[-1][e], 'roof'); N.beam(hp[s][1], roof[1][e], 'roof'); N.beam(shelf[(0, 2)[s]], roof[-1][e], 'roof')
        N.beam(hp[s][1], bp[s][0], 'cell') ; N.beam(hp[s][0], bp[s][1], 'cell'); N.beam(rails[s][0], rails[s][2], 'rail'); N.beam(rails[s][1], rails[s][3], 'rail'); N.beam(rear[s][0], rear[s][2], 'rail'); N.beam(rear[s][1], rear[s][3], 'rail'); N.beam(rear[s][0], rear[s][3], 'rail'); N.beam(rails[s][0], hp[s][0], 'cell'); N.beam(rails[s][0], gf[0][(1, 2)[s]], 'cell')
    for k in range(len(zz)): N.beam(roof[k][0], roof[k][3], 'roof'); N.beam(roof[k][0], roof[k][2], 'roof'); N.beam(roof[k][1], roof[k][3], 'roof')
    for k in range(len(fs)): N.beam(gf[k][0], gf[k][3], 'cell')
    N.beam(rails[0][3], rails[1][3], 'rail'); N.beam(rails[0][1], rails[1][1], 'sub'); N.beam(st[0], st[1], 'rail'); N.beam(cow[0], cow[3], 'cell'); N.beam(bp[0][1], bp[1][1], 'roof'); N.beam(roof[0][0], roof[1][3], 'roof'); N.beam(roof[0][3], roof[1][0], 'roof')
    for k in range(4):   # each corner's mounts hold to the rails, the tower and the floor
        q = picks[k]; r_ = (rails if k < 2 else rear)[k % 2]; o = (rails if k < 2 else rear)[1 - k % 2]
        for i in q:
            for j in q + picks[k ^ 1] + r_[:3] + [st[k]] + o[:2]: N.beam(i, j, 'sub')
        for j in r_[:3]: N.beam(st[k], j, 'sub')
        N.beam(st[k], (cow if k < 2 else cb)[(0, 3)[k % 2] if k < 2 else k % 2], 'cell')
    # the collision skin of the shell
    N.quads(roof, C); N.quads([list(r) for r in gf], (0, 1, 0))
    for s in (0, 1):
        e = (0, 3)[s]; N.quads([[cow[e], hp[s][1], bp[s][1], cb[s]], [roof[0][e], roof[0][e], roof[1][e], roof[-1][e]]], C, [None, 'glass_doorF' + 'LR'[s], ('glass_doorR' + 'LR'[s]) if len(S['doors']) > 1 else None]); N.quads([[sillO[s][0], sillO[s][1], sillO[s][2]], [gf[0][e], gf[2][e], gf[4][e]]], (0, 1, 0))
        if not truck: N.quads([[cb[s], *skin[s][0][1:]], [skin[s][0][0], *skin[s][1][1:]]], C); N.quads([[skin[s][1][2], skin[s][1][3]], [skin[s][2][0], tp[0][e]]], C)
    N.quads([cow, roof[0]], C, 'glassF'); N.quads([[shelf[0], shelf[1], shelf[2]], [roof[-1][0], roof[-1][1], roof[-1][3]]], C, 'glassR')
    if not truck: N.quads([tp[0], tp[1]], C)
    # ------------------------------------------------ bonnet
    _, ed, cz = I['hood']; fi = ed[:, 0].argmax(); zx = lambda x: float(np.interp(x, ed[:fi, 0], ed[:fi, 1])); xe = lambda z: float(np.interp(-z, -ed[:, 1], ed[:, 0])); zB = float(cz(0)) + .03; g = []; zA_ = zx(.5)
    for r, t in enumerate((0, .34, .68, 1)):
        row = []
        for j, f in enumerate((1, .36, -.36, -1)):
            z = zx(min(abs(f) * .62, .9)) - .03 if r == 0 else (zA_ - .02) + (zB - zA_ + .02) * t; x = f * (.62 if r == 0 else xe(z) - .025); z = max(z, float(cz(x)) + .02) if r == 3 else z; row.append(N.add(f'ho{r}{j}', (x, float(H(x, z)) - .006, z), 1, 'hood', 'panel'))
        g.append(row)
    hb = [N.add(f'hb{k}', (x, float(H(x, z)) - .085, z), 1, 'hood', 'panel') for k, (x, z) in enumerate(((.33, zA_ - .18), (-.33, zA_ - .18), (.33, zB + .14), (-.33, zB + .14)))]; hg = [i for r in g for i in r]; N.net(hg + hb, .52, 'panel', 6); N.quads(g, C)
    N.tie('hoodHingeL', [g[3][0]], cow + st[:2] + [hp[0][1]], 'hinge', .6, 3); N.tie('hoodHingeR', [g[3][3]], cow + st[:2] + [hp[1][1]], 'hinge', .6, 3)
    # ------------------------------------------------ core (radiator frame) and engine
    co = [N.add(f'cr{k}', p, 1, 'core', 'core') for k, p in enumerate(((.54, float(H(.5, zc)) - .15, zc), (-.54, float(H(.5, zc)) - .15, zc), (.50, .26, zc), (-.50, .26, zc), (0, float(H(0, zc)) - .15, zc), (0, .26, zc)))]; N.net(co, .9, 'core', 5); N.quads([[co[0], co[4], co[1]], [co[2], co[5], co[3]]], C)
    N.tie('coreL', [co[0], co[2]], rails[0][2:] + [ur[0][1]], 'bolt', .7, 3, 1.6); N.tie('coreR', [co[1], co[3]], rails[1][2:] + [ur[1][1]], 'bolt', .7, 3, 1.6)
    N.tie('hoodLatch', [g[0][1], g[0][2]], co, 'latch', .8, 3)
    cx, cy, czz = S['engine']['at']; w, hh, l = S['engine']['size']; en = [N.add(f'en{k}', (cx + sx * w / 2 * .9, cy + sy * hh / 2 * .9, czz + sz * l / 2 * .9), 1, 'engine', 'engine') for k, (sx, sy, sz) in enumerate([(a, b_, d) for a in (1, -1) for b_ in (1, -1) for d in (1, -1)])]
    gx = [N.add(f'gb{k}', p, 1, 'engine', 'engine') for k, p in enumerate(((cx - w / 2 - .22, cy - .1, czz), (cx - w / 2 - .15, cy - .22, czz - .1)) if S['engine'].get('across', True) else ((cx, cy - .06, czz - l / 2 - .5), (cx, cy - .2, czz - l / 2 - .3)))]; eg = en + gx; N.net(eg, 2, 'engine', 9)
    N.tie('mountL', [en[0], en[2], en[1]], rails[0] + picks[0][:2], 'mount', .9, 3); N.tie('mountR', [en[4], en[6], en[5]], rails[1] + picks[1][:2], 'mount', .9, 3); N.tie('mountB', gx, picks[0][:2] + picks[1][:2] + fw + gf[0][1:3] + gf[1][1:3], 'mount', 1.2, 4)
    N.quads([[en[0], en[1]], [en[4], en[5]]], (cx, cy, czz)); N.quads([[en[1], en[3]], [en[5], en[7]]], (cx, cy, czz))
    # ------------------------------------------------ doors
    nD = len(S['doors']); doors = []
    for i, (z0, z1) in enumerate(S['doors']):
        for s, pn in zip((1, -1), (('dFL', 'dFR') if i == 0 else ('dRL', 'dRR'))):
            last = i == nD - 1; G = []
            for r, y in enumerate((None, .62, .36)):
                zz0 = dl(S, y or .9) - .03 if i == 0 else z0 - .03; zz1 = (rz(S, y or .9) if last else z1) + .03; row = []
                for k, t in enumerate((0, .5, 1)): z = zz0 + (zz1 - zz0) * t; yy = y or float(top(az(z, .7))) - .035; row.append(N.add(f'{pn}{r}{k}', side(z, yy) * [s, 1, 1], 1, pn, 'door'))
                G.append(row)
            inn = [N.add(f'{pn}i{k}', (s * (W - .115), y, z0 + (rz(S, y) - z0 if last else z1 - z0) * t), 1, pn, 'door') for k, (y, t) in enumerate(((.80, .2), (.80, .8), (.44, .2), (.44, .8)))]
            fr = [N.add(f'{pn}f{k}', hs(u, vt - .02) * [s, 1, 1] - [s * .012, 0, 0], 1, pn, 'door') for k, u in enumerate((ue[i] + .05, ue[i + 1] - .05 - (S['glass'].get('slantC', 0) if last else 0)))]
            al = [q for r in G for q in r] + inn + fr; N.net(al, .62, 'door', 6); N.beam(fr[0], fr[1], 'door'); [N.beam(f, q, 'door') for f in fr for q in G[0] + inn[:2]]; N.quads(G, C); N.quads([[fr[0], fr[0], fr[1]], G[0]], C, 'glass_door' + pn[1:])
            sd = 0 if s > 0 else 1; A_ = ([hp[sd][0], hp[sd][1], sillO[sd][0], gf[0][(0, 3)[sd]], cow[(0, 3)[sd]]] if i == 0 else [bp[sd][0], bp[sd][1], sillO[sd][1], gf[2][(0, 3)[sd]]]); B_ = [bp[sd][0], bp[sd][1], sillO[sd][1], gf[2][(0, 3)[sd]]] if not last or nD == 1 and 'bpillar' in c and abs(c['bpillar'] - z1) < .2 else [cb[sd], sb[(0, 2)[sd]], sillO[sd][2], gf[4][(0, 3)[sd]]]
            N.tie(f'{pn}hinge', [G[0][0], G[1][0], inn[0], inn[2]], A_, 'hinge', .8, 3, 1.3); N.tie(f'{pn}latch', [G[1][2], inn[1]], B_, 'latch', .8, 3, 1.3)
            N.tie(f'{pn}stop', al, [hp[sd][0], hp[sd][1], bp[sd][0], bp[sd][1], *sillO[sd], roof[0][(0, 3)[sd]], roof[1][(0, 3)[sd]], roof[-1][(0, 3)[sd]], cb[sd], gf[1][(0, 3)[sd]], gf[2][(0, 3)[sd]], gf[3][(0, 3)[sd]]], 'support', .75, 3)
    # ------------------------------------------------ wings
    for s, pn in ((1, 'fL'), (-1, 'fR')):
        sd = 0 if s > 0 else 1; z0 = dl(S, .8) + .03; z1 = S['lamp']['z'] - .02 if not S['lamp'].get('box') else S['bumperZ'] - .03; zs = np.linspace(z0, z1, 4); t_ = [N.add(f'{pn}t{k}', side(z, float(top(az(z, .6))) - .03) * [s, 1, 1], 1, pn, 'panel') for k, z in enumerate(zs)]
        lo = [N.add(f'{pn}l{k}', side(z, y) * [s, 1, 1], 1, pn, 'panel') for k, (z, y) in enumerate(((ZF - RA - .06, .30), (ZF - RA - .07, .55), (ZF - .22, YW + RA + .02), (ZF + .22, YW + RA + .02), (ZF + RA + .03, .52)))]; inn = [N.add(f'{pn}i{k}', P_ + A([-s * .13, -.04, 0]), 1, pn, 'panel') for k, P_ in enumerate((A(N.P[t_[0]]), A(N.P[t_[1]]), A(N.P[t_[3]])))]
        al = t_ + lo + inn; N.net(al, .50, 'panel', 5); N.quads([t_, [lo[1], lo[2], lo[3], lo[4]]], C); N.T.append(tri(N, lo[0], lo[1], t_[0], C)); ho = ur[sd] + [st[sd], rails[sd][3]]
        N.tie(f'{pn}bolt1', [inn[2], t_[3]], ho + [co[sd]], 'bolt', .6, 3); N.tie(f'{pn}bolt2', [inn[1], lo[3]], ho, 'bolt', .6, 3); N.tie(f'{pn}bolt3', [inn[0], lo[0], lo[1]], [hp[sd][0], hp[sd][1], sillO[sd][0], cow[(0, 3)[sd]], st[sd]], 'bolt', .7, 3)
        E.setdefault('wing', {})[pn] = (t_, lo, inn)
    N.tie('hoodRest', hg[4:12] + hb, ur[0] + ur[1] + st[:2] + co[:2] + [co[4]], 'support', .6, 3)
    N.tie('hoodEngine', hb + [g[1][1], g[1][2], g[2][1], g[2][2]], [en[0], en[1], en[4], en[5]], 'support', .6, 3)
    # ------------------------------------------------ bumpers
    def bumper(pn, fz, fx, yy, zbeam, ybeam, rails_, out):
        cols = [-1, -.66, -.33, 0, .33, .66, 1]; G = []
        for r, y in enumerate(yy): G.append([N.add(f'{pn}{r}{k}', fx(f, y), 1, pn, 'bumper') for k, f in enumerate(cols)])
        br = [N.add(f'{pn}b{k}', (x, ybeam, zbeam), 1, pn, 'beam') for k, x in enumerate((-.56, -.19, .19, .56))]; N.net([q for r in G for q in r] + br, .50, lambda i, j: 'beam' if N.Z[i] == N.Z[j] == 'beam' else 'bumper', 6); N.beam(br[0], br[2], 'beam'); N.beam(br[1], br[3], 'beam'); N.beam(br[0], br[3], 'beam'); N.quads(G, C)
        for r in G: [N.beam(r[k], r[k + 2], 'bumper') for k in range(5)]; N.beam(r[0], br[0], 'bumper'); N.beam(r[6], br[3], 'bumper')
        for r in G: N.beam(r[0], br[1], 'bumper'); N.beam(r[6], br[2], 'bumper')
        N.tie(pn + 'mountR', br[:2], rails_[1], 'mountB', .9, 3); N.tie(pn + 'mountL', br[2:], rails_[0], 'mountB', .9, 3); return G, br
    aA = az(ZF + RA + .05, .45); aB = TL - az(ZR - RA - .05, .45); sgn = lambda f: 1 if f >= 0 else -1; bo = S.get('bumpOut', 0)
    gf_ = lambda f, y: tub(A([abs(f) ** .9 * aA]), A([y]))[0] * [sgn(f), 1, 1] - [0, 0, .012]; gr_ = lambda f, y: tub(A([TL - abs(f) ** .9 * aB]), A([y]))[0] * [sgn(f), 1, 1] + [0, 0, .012]
    yt_ = float(top(0)) - .05; rowsF = (max(S.get('lipF', .22) + .05, .27), .48, yt_) if S.get('splitY') is None and yt_ > .56 else (max(S.get('lipF', .22) + .05, .27), (S.get('splitY') or .58) - .03)
    bf, bfb = bumper('bF', 1, gf_, rowsF, zn - .155, .47, [rails[0][2:], rails[1][2:]], C); B = S['tail']; br, brb = bumper('bR', -1, gr_, (B['low'] + .05, B['bumperY'] - .04), zt + .06, .47, [rear[0][2:] + ([tp[0][0], tp[0][1]] if not truck else []), rear[1][2:] + ([tp[0][3], tp[0][2]] if not truck else [])], C)
    N.tie('bFsupport', [q for r in bf for q in r] , co + bfb, 'support', .5, 3); N.tie('bFclipL', [bf[-1][6], bf[0][6]], E['wing']['fL'][1] + [rails[0][3]], 'clip', .6, 3); N.tie('bFclipR', [bf[-1][0], bf[0][0]], E['wing']['fR'][1] + [rails[1][3]], 'clip', .6, 3)
    N.tie('bFtop', bf[-1][2:5], co, 'clip', .6, 3)
    if S.get('splitY'):  # the painted face above a truck's bumper
        ns = [[N.add(f'no{r}{k}', tub(A([abs(x)]), A([y]))[0] * [sgn(x), 1, 1] - [0, 0, .012], 1, 'nose', 'panel') for k, x in enumerate((-.86, -.43, 0, .43, .86))] for r, y in enumerate((S['splitY'] + .05, yt_))]; al = ns[0] + ns[1]; N.net(al, .6, 'panel', 6); N.quads(ns, C); N.tie('noseL', [ns[0][4], ns[1][4], ns[1][3]], co + ur[0] + rails[0][3:], 'bolt', .7, 3); N.tie('noseR', [ns[0][0], ns[1][0], ns[1][1]], co + ur[1] + rails[1][3:], 'bolt', .7, 3); N.tie('noseS', al, co, 'support', .6, 2)
    # ------------------------------------------------ boot lid, tailgate, bed
    lp, edk, bz, fb, aL = I['deck']; yL = B['bumperY'] + .05; yT = float(top(TL)) - .035; face = lambda r, y: [N.add(f'tr{r}{k}', A(fb(x, y)) + [0, 0, .012], 1, 'trunk', 'panel') for k, x in enumerate((aL - .03, aL * .34, -aL * .34, -aL + .03))]
    if kind in ('sedan', 'coupe'):
        za, ze = float(bz(0)) - .03, float(edk[:, 1].min()) + .05; G = [[N.add(f'tk{r}{k}', (x, float(H(x, z)) - .008, z), 1, 'trunk', 'panel') for k, x in enumerate((aL + .05, .24, -.24, -aL - .05))] for r, z in enumerate((za, (za + ze) / 2))]; G += [face(0, yT), face(1, yL)]; kb = [N.add(f'tb{k}', (x, float(H(x, (za + ze) / 2)) - .09, (za + ze) / 2), 1, 'trunk', 'panel') for k, x in enumerate((.3, -.3))]
        al = [q for r in G for q in r] + kb; N.net(al, .52, 'panel', 6); N.quads(G, C); N.tie('trunkHinge', [G[0][0], G[0][3]], shelf + cb + [st[2], st[3], skin[0][0][0], skin[1][0][0]], 'hinge', .7, 3); N.tie('trunkLatch', [G[3][1], G[3][2]], tp[0] + tp[1], 'latch', .6, 3); N.tie('trunkRest', al, [skin[s][0][k] for s in (0, 1) for k in (1, 2, 3)] + tp[1], 'support', .5, 3)
    elif kind in ('hatch', 'van'):
        gb = S['glass']['bl']; vb = hs.h; bk = lambda r, d, v: [N.add(f'tr{r}{k}', hs(HL - abs(x), v) * [sgn(x), 1, 1] + [0, 0, .012], 1, 'trunk', 'panel') for k, x in enumerate((d, d * .34, -d * .34, -d))]; G = [bk(3, gb[3] - .05, vb * .93), bk(2, (gb[2] + gb[3]) / 2 - .04, vb * .45), face(0, yT), face(1, yL)]; kb = [N.add(f'tb{k}', A(fb(x, .8)) + [0, 0, .11], 1, 'trunk', 'panel') for k, x in enumerate((.4, -.4))]
        al = [q for r in G for q in r] + kb; N.net(al, .58, 'panel', 6); N.quads(G, C); N.tie('trunkHinge', [G[0][0], G[0][1], G[0][2], G[0][3]], roof[-1], 'hinge', .6, 3, 1.3); N.tie('trunkLatch', [G[3][1], G[3][2]], tp[0] + tp[1], 'latch', .6, 3); N.tie('trunkRest', al, [skin[s][r][3] for s in (0, 1) for r in (0, 1)] + tp[1] + cb, 'support', .7, 3)
    else:
        bw = W - .05; zfb = S['bedZ'] - .03; zsb = (zfb, ZR + RA * .9, ZR - RA * .2, zt + .14); gL = []
        for s in (1, -1): gL.append([[N.add(f'bd{r}{k}{"LR"[s < 0]}', side(z, y) * [s, 1, 1], 1, 'bed', 'bed') for k, z in enumerate(zsb)] for r, y in enumerate((float(top(TL * .75)) - .03, .66))])
        fb_ = [[N.add(f'bf{r}{k}', (x, .61, z), 1, 'bed', 'bed') for k, x in enumerate((.42, -.42))] for r, z in enumerate((zfb, ZR, zt + .14))]; fw_ = [N.add(f'bw{k}', (x, .92, zfb), 1, 'bed', 'bed') for k, x in enumerate((.42, -.42))]; lo = [[N.add(f'bl{k}{"LR"[s < 0]}', side(z, .40) * [s, 1, 1], 1, 'bed', 'bed') for k, z in enumerate((zfb, zt + .2))] for s in (1, -1)]
        al = [q for s in gL for r in s for q in r] + [q for r in fb_ for q in r] + fw_ + lo[0] + lo[1]; N.net(al, .80, 'bed', 7); N.quads(fb_, (0, 0, ZR)); N.quads([[gL[0][0][0], *fw_, gL[1][0][0]], [gL[0][1][0], *fb_[0], gL[1][1][0]]], (0, .8, ZR))
        for s in (0, 1): N.quads(gL[s], (0, .7, ZR)); N.T.append(tri(N, gL[s][1][0], gL[s][1][1], lo[s][0], C)); N.T.append(tri(N, gL[s][1][2], gL[s][1][3], lo[s][1], C)); N.tie(f'bedBolt{s}', [fb_[0][s], fb_[1][s], fb_[2][s], gL[s][1][1]], rear[s] + [picks[2 + s][0], picks[2 + s][2], gf[4][1 + s]], 'bolt', .8, 4, 3.); N.tie(f'bedRest{s}', [fb_[1][s], fb_[2][s], gL[s][1][2]], [st[2 + s], rear[s][2]], 'support', .8, 2)
        G = [face(0, yT), face(1, yL)]; kb = [N.add(f'tb{k}', A(fb(x, (yT + yL) / 2)) + [0, 0, .07], 1, 'trunk', 'panel') for k, x in enumerate((.4, -.4))]; al2 = G[0] + G[1] + kb; N.net(al2, .8, 'panel', 7); N.quads(G, C); ends = [gL[0][0][3], gL[0][1][3], gL[1][0][3], gL[1][1][3], *fb_[2]]
        N.tie('trunkHinge', [G[1][0], G[1][3], G[1][1], G[1][2]], ends, 'hinge', .7, 3); N.tie('trunkLatch', [G[0][0], G[0][3]], ends, 'latch', .6, 2)
    if not truck:
        for sd, k_, nm_ in ((0, 6, 'L'), (1, 0, 'R')): N.tie('bRclip' + nm_, [br[0][k_], br[1][k_]], [skin[sd][2][0], skin[sd][1][2], skin[sd][1][3], skin[sd][1][1]], 'clip', .8, 3); N.tie('bRtop' + nm_, [br[1][k_ - 1 if k_ else 1]], [skin[sd][1][3], tp[1][(0, 3)[sd]], tp[0][(0, 3)[sd]]], 'clip', .8, 3)
    else:
        for sd, k_, nm_ in ((0, 6, 'L'), (1, 0, 'R')): N.tie('bRclip' + nm_, [br[0][k_], br[1][k_]], [lo[sd][1], gL[sd][1][2], gL[sd][1][3]], 'clip', .9, 3)
    # ------------------------------------------------ wheels: uprights and arms
    for k in range(4):
        s = sub(k); z = (ZF, ZR)[k // 2]; m = S.get('hub', 9.5); u = [N.add(f'k{n}{k}', p, m, 'hub%d' % k, 'hub') for n, p in (('l', (s * (xw - .07), YW - .125, z + .01)), ('u', (s * (xw - .12), YW + .17, z - .01)), ('t', (s * (xw - .08), YW - .05, z + (-.15 if k < 2 else .15))), ('o', (s * (xw + .085), YW + .01, z + (.05 if k < 2 else -.05))))]
        for i in range(4): [N.beam(u[i], u[j], 'hub') for j in range(i)]
        q = picks[k]; N.att += [dict(name=f'armL{k}', cls='arm', k=1, beams=[[u[0], q[0]], [u[0], q[1]]]), dict(name=f'armU{k}', cls='armU', k=1, beams=[[u[1], q[2]], [u[1], q[3]]]), dict(name=f'tie{k}', cls='tierod', k=1, beams=[[u[2], q[4]]]), dict(name=f'strut{k}', cls='strut', k=1, beams=[[u[0], st[k]]])]
        INF['wheels'].append(dict(c=[s * xw, YW, z], r=RW, w=tw, hub=u, strut=[u[0], st[k]], rack=q[4], tie=u[2], arms=[[u[0], q[0]], [u[0], q[1]], [u[1], q[2]], [u[1], q[3]], [u[2], q[4]]], drive=(S.get('drive', 'fwd') in ('fwd', 'awd')) if k < 2 else S.get('drive', 'fwd') in ('rwd', 'awd')))
    # ------------------------------------------------ masses
    G_ = A(N.G); M = np.zeros(len(G_)); heavy = dict(cell=1., rail=1.25, rail2=1.25, sub=1.5, roof=.72, skin=.55, tail=.7)
    for g in dict.fromkeys(N.G):
        i = np.where(G_ == g)[0]
        if g.startswith('hub'): M[i] = A(N.M)[i]; continue
        w_ = A([heavy.get(N.Z[k], 1.) for k in i]); M[i] = MS[g if g in MS else g[0] + g[1:] if g in MS else {'dFL': 'doorF', 'dFR': 'doorF', 'dRL': 'doorR', 'dRR': 'doorR', 'fL': 'fender', 'fR': 'fender'}.get(g, 'nose')] * w_ / w_.sum()
    for n_, m_ in S.get('ballast', {}).items(): M[N.nm[n_]] += m_
    up = S.get('lift', 0)
    for p in N.P: p[1] += up
    for w in INF['wheels']: w['c'][1] += up
    INF.update(groups=N.G, zones=N.Z, pos=[[round(v, 4) for v in p] for p in N.P], mass=[round(float(m), 3) for m in M], names=list(N.nm), beams=N.B, joints=N.att, tris=N.T, panes=[[k, v] for k, v in N.tag.items()], steer=dict(rack=S.get('rack', .075)),
        glass=dict(glassF=[cow[0], cow[3], roof[0][0], roof[0][3]], glassR=([shelf[0], shelf[2], roof[-1][0], roof[-1][3]] if kind in ('sedan', 'coupe', 'pickup') else [N.nm['tr20'], N.nm['tr23'], N.nm['tr30'], N.nm['tr33']]), **{'glass_door' + p: [N.nm[f'd{p}00'], N.nm[f'd{p}02'], N.nm[f'd{p}f0'], N.nm[f'd{p}f1']] for p in (('FL', 'FR', 'RL', 'RR')[:2 * nD])}), eye=[c.get('seatX', .37), fy + .22 + .74 + up, c['seat'] - .02], engine=eg, rad=co, tank=[gf[4][1], gf[4][2], rear[0][0], rear[1][0]])
    return INF
def tri(N, a, b, c, out): p = A([N.P[i] for i in (a, b, c)]); return [a, b, c] if np.cross(p[1] - p[0], p[2] - p[0]) @ (p.mean(0) - A(out)) > 0 else [a, c, b]
def rz(S, y): p = A(S['rearLine']); return float(np.interp(-y, -p[:, 1], p[:, 0]))
def dl(S, y): p = A(S['doorLine']); return float(np.interp(-y, -p[:, 1], p[:, 0]))
