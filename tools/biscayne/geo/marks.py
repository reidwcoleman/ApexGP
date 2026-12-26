"""Paint on the roads (lane lines, stop lines, crossings, arrows, parking bays), laid 7 mm over the triangles, and the tile files: public/biscayne/geo/g_<ix>_<iz>.binz"""
from base import *
from sample import World
from lanes import turns_of, zebra
from order import order
import glob
D = load('roads'); E = D['E']; RG = load('regions'); W_ = RG['W']
for e, (ws, w) in zip(E, W_): e['Ws'], e['W'] = ws, w; e['L'] = cum(e['p'])[-1]
WHITE, YELLOW, GREEN, BRICK, BLUE = range(5); UP = .008
import numba as nb
@nb.njit(cache=True)
def thin(R, st):
    """rows (left x z y, right x z y) of every strip that are needed to stay within 4 cm in plan and 3 mm in height"""
    keep = np.zeros(len(R), np.bool_)
    for s in range(len(st) - 1):
        a, b = st[s], st[s + 1] - 1; keep[a] = keep[b] = True; stack = [(a, b)]
        while stack:
            i, j = stack.pop(); w = 1.; m = -1; L = np.hypot(R[j, 0] - R[i, 0], R[j, 1] - R[i, 1])
            for k in range(i + 1, j):
                t = np.hypot(R[k, 0] - R[i, 0], R[k, 1] - R[i, 1]) / max(L, 1e-6)
                for h in (0, 3):
                    e = max(abs(R[i, h + 2] + (R[j, h + 2] - R[i, h + 2]) * t - R[k, h + 2]) / .003, np.hypot(R[i, h] + (R[j, h] - R[i, h]) * t - R[k, h], R[i, h + 1] + (R[j, h + 1] - R[i, h + 1]) * t - R[k, h + 1]) / .04)
                    if e > w: w = e; m = k
            if m >= 0: keep[m] = True; stack.append((i, m)); stack.append((m, j))
    return keep
class Paint:
    """collects strips: rows of left/right points with a height hint"""
    def __init__(s): s.p, s.i, s.c, s.n = [], [], [], 0; s.rows, s.rc = [], []
    def strip(s, p, w, col, off=0.):
        """p: x, z, height above land; w: width; off: metres to the right"""
        c = cum(p[:, :2]); L = c[-1]
        if L < .05: return
        t = np.unique(np.round(np.r_[c, np.linspace(0, L, int(np.ceil(L / 1.5)) + 1)], 3)); p = at(p, t, c); s.rows.append(np.c_[side(p, off - w / 2), p[:, 2], side(p, off + w / 2), p[:, 2]]); s.rc.append(col)
    def settle(s, W):
        """lays the strips on the triangles and leaves out the rows that are not needed"""
        n = np.array([len(r) for r in s.rows]); R = np.concatenate(s.rows); st = np.r_[0, np.cumsum(n)]; ok = np.ones(len(R), bool)
        for h in (0, 3): near = land_h(R[:, h], R[:, h + 1]) + R[:, h + 2]; y, kd, _ = W.at(R[:, h], R[:, h + 1], near); ok &= np.isfinite(y) & np.isin(kd, (0, 8, 6)) & (np.abs(y - near) < 1.); R[:, h + 2] = np.where(np.isfinite(y), y, near)
        # a strip is cut where it leaves the road
        sid = np.repeat(np.arange(len(n)), n); brk = np.r_[True, (sid[1:] != sid[:-1]) | (ok[1:] != ok[:-1])]; run_ = np.cumsum(brk) - 1; cnt = np.bincount(run_); good = ok & (cnt[run_] > 1); R, sid, run_ = R[good], sid[good], run_[good]; st = np.r_[0, np.flatnonzero(np.diff(run_)) + 1, len(R)]; k = thin(R, st); print('paint rows', len(R), 'kept', k.sum()); R, sid, run_ = R[k], sid[k], run_[k]
        a = np.flatnonzero(run_[1:] == run_[:-1]) * 2; idx = np.concatenate([np.c_[a, a + 2, a + 1], np.c_[a + 1, a + 2, a + 3]]); pos = np.empty((len(R) * 2, 3)); pos[0::2] = R[:, [0, 2, 1]]; pos[1::2] = R[:, [3, 5, 4]]; col = np.repeat(np.array(s.rc, 'u1')[sid], 2)
        q = np.concatenate(s.p); near = land_h(*q[:, :2].T) + q[:, 2]; y, kd, _ = W.at(q[:, 0], q[:, 1], near); g = np.isfinite(y) & np.isin(kd, (0, 8, 6)); i = np.concatenate(s.i); i = i[g[i].all(1)]; return np.concatenate([pos, np.c_[q[:, 0], y, q[:, 1]]]), np.concatenate([idx, i + len(pos)]), np.r_[col, np.concatenate(s.c)]
    def shape(s, pts, tris, e, col): s.p.append(np.c_[pts, np.full(len(pts), e)]); s.i.append(np.array(tris) + s.n); s.c.append(np.full(len(pts), col, 'u1')); s.n += len(pts)
P = Paint()
def swing(e, s, off, to0, to1, reach=16.):
    """offset at distance s along e of a line that has to meet another one at the ends (to0, to1: offset there, None = nothing to meet)"""
    o = np.full(len(s), float(off)); r = min(reach, e['L'] * .45); f = lambda x: (1 - np.clip(x / r, 0, 1)) ** 2 * (1 + 2 * np.clip(x / r, 0, 1))
    if to0 is not None: o += (to0 - off) * f(s)
    if to1 is not None: o += (to1 - off) * f(e['L'] - s)
    return o
def spaced(t, e=.05): t = np.sort(t); k = np.r_[True, np.diff(t) > e]; k[-1] = True; k[-2] = k[-2] and t[-1] - t[-2] > e or len(t) < 3; return t[k]          # (two places a hair apart give a line without a direction: that folded the paint into arrowheads)
def unfold(q, c):
    """a line beside a sharp bend must not run back: points that would are left out"""
    for _ in range(12):
        if len(q) < 3: return q, c
        d, u = np.diff(q[:, :2], axis=0), np.diff(c[:, :2], axis=0); bad = np.flatnonzero((d * u).sum(1) < .05 * np.hypot(*u.T) ** 2)
        if not len(bad): return q, c
        k = np.ones(len(q), bool); i = bad[0]; k[i if i > 0 else 1] = False; q, c = q[k], c[k]
    return q, c
def runv(e, a, b, ss, oo, w, col, dash=None):
    """like run, for a line whose distance from the middle changes: oo at the places ss"""
    if b - a < .5: return
    q = np.c_[e['p'][:, :2], e['e']]
    for x, y in ([(a, b)] if dash is None else [(x, x + dash[0]) for x in np.arange(a + 1, b - dash[0], dash[1])]): c = cut(q, x, y); t_ = spaced(np.r_[cum(c[:, :2]), np.arange(0, y - x, 2.), y - x]); c = at(c, t_); l, c = unfold(side(c, np.interp(x + t_, ss, oo)), c); P.strip(np.c_[l, c[:, 2]], w, col)
def edge_lines(W, inc, C):
    """the line on the left of every one-way carriageway: it meets that of the next piece, and where the other carriageway runs right beside it with nothing between them, both become one double line in the middle.
    -> { edge: (places, distances, [(place, how wide the free space is)]) }"""
    o = {}; near = lambda e: (e['one'] and not e['inner'] and e['cls'] <= 4 and e['t'].get('junction') != 'roundabout' and e['L'] > 4)
    lf = lambda e: e['off'][0] - e['lw'] / 2 - .1; rt = lambda e: e['off'][-1] + e['lw'] / 2 + .1
    for i, e in enumerate(E):
        if not near(e): continue
        s = np.linspace(0, e['L'], max(3, int(e['L'] / 2) + 1)); to = [[None, None], [None, None]]
        for q_, (c, k_) in enumerate(((e['c0'], 0), (e['c1'], 1))):
            l = [(j, kk) for j, kk in inc[c] if j != i]
            if len(l) == 1 and len(C[c]['nodes']) == 1 and l[0][1] != k_ and near(E[l[0][0]]):
                for r_, f in enumerate((lf, rt)): m = (f(e) + f(E[l[0][0]])) / 2; to[r_][q_] = m if abs(m - f(e)) < 2.6 else None
        o[i] = [s, swing(e, s, lf(e), *to[0]), swing(e, s, rt(e), *to[1])]
    sg, own = [], []
    for i, (s, l, _) in o.items(): e = E[i]; q = at(np.c_[e['p'][:, :2], e['e']], s); p = side(q, l); sg.append(np.c_[p[:-1], p[1:], q[:-1, 2]]); own += [i] * (len(p) - 1)
    sg, own = np.concatenate(sg), np.array(own); ok = np.hypot(sg[:, 2] - sg[:, 0], sg[:, 3] - sg[:, 1]) > .05; sg, own = sg[ok], own[ok]; tr = STRtree(shapely.linestrings(sg[:, :4].reshape(-1, 2, 2))); out = {}; pairs = 0
    for i, (s, l, r) in o.items():
        e = E[i]; q = at(np.c_[e['p'][:, :2], e['e']], s); p = side(q, l); u = np.gradient(q[:, :2], axis=0); u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]; nl = np.c_[u[:, 1], -u[:, 0]]; gap = np.full(len(s), np.nan); a, j = tr.query(shapely.points(p), predicate='dwithin', distance=9.); d = sg[j, 2:4] - sg[j, :2]; L2 = np.maximum((d * d).sum(1), 1e-9); t = (((p[a] - sg[j, :2]) * d).sum(1) / L2).clip(0, 1); f = sg[j, :2] + d * t[:, None]; v = f - p[a]; al = np.abs((v * u[a]).sum(1)); g = (v * nl[a]).sum(1)
        ok = (own[j] != i) & ((d * u[a]).sum(1) / np.sqrt(L2) < -.9) & (np.abs(sg[j, 4] - q[a, 2]) < .7) & (al < 1.2) & (g > -2.5)
        for x, y in zip(a[ok], g[ok]):
            if np.isnan(gap[x]) or abs(y) < abs(gap[x]): gap[x] = y
        k = np.flatnonzero(np.isfinite(gap) & (gap > .5))
        if len(k):          # a kerb or a wall between them: they keep apart
            for f_ in (.3, .5, .7): m = p[k] + nl[k] * gap[k, None] * f_; nr = land_h(*m.T) + q[k, 2]; y, kd, _ = W.at(m[:, 0], m[:, 1], nr); gap[k[~(np.isfinite(y) & np.isin(kd, (0, 8)) & (np.abs(y - nr) < .6))]] = np.nan
        wt = np.where(np.isfinite(gap), np.clip((2.6 - np.nan_to_num(gap)) / 1., 0, 1), 0); sh = np.where(np.isfinite(gap), np.nan_to_num(gap) / 2 - .1, 0) * wt
        if wt.any():
            from scipy.ndimage import gaussian_filter1d; pairs += 1; one = np.where(np.isfinite(gap) | True, 1., 0); have = np.isfinite(gap).astype(float); fill = np.interp(np.arange(len(sh)), np.flatnonzero(have), sh[have > 0]) if have.any() else sh; far = np.array([min(abs(x - y) for y in np.flatnonzero(have)) for x in range(len(sh))]) * (s[1] - s[0]); sh = gaussian_filter1d(fill * np.clip(1 - far / 14, 0, 1), 5. / max(s[1] - s[0], .5) / 2, mode='nearest')
        out[i] = (s, l - sh, r, [(x, w) for x, w in zip(s, gap) if np.isfinite(w) and w > 2.])
    print('carriageways that share a double line', pairs); return out
def run(e, a, b, off, w, col, dash=None, step=7., to=(None, None)):
    """a line along edge e between a and b"""
    if b - a < .5: return
    q = np.c_[e['p'][:, :2], e['e']]
    if dash is None: spans = [(a, b)]
    else: on, per = dash; s = np.arange(a + 1, b - on, per); spans = [(x, x + on) for x in s]
    for x, y in spans:
        c = cut(q, x, y)
        if to != (None, None): t_ = spaced(np.r_[cum(c[:, :2]), np.arange(0, y - x, 2.), y - x]); c = at(c, t_); l, c = unfold(side(c, swing(e, x + t_, off, *to)), c); P.strip(np.c_[l, c[:, 2]], w, col); continue
        if len(c) > 1: l, c = unfold(side(c, off), c); P.strip(np.c_[l, c[:, 2]], w, col)
ARROW = {'s': ([(-.07, 0), (.07, 0), (.07, 1.9), (-.07, 1.9), (-.3, 1.9), (.3, 1.9), (0, 2.9)], [(0, 1, 2), (0, 2, 3), (4, 5, 6)]), 'r': ([(-.07, 0), (.07, 0), (.07, 1.2), (-.07, 1.35), (.45, 1.75), (.45, 1.9), (.45, 1.45), (.45, 2.2), (1., 1.83)], [(0, 1, 2), (0, 2, 3), (3, 2, 4), (3, 4, 5), (6, 8, 7)])}
def arrow(e, fwd, s, off, kinds):
    q = at(np.c_[e['p'][:, :2], e['e']], [s, s + (.5 if fwd else -.5)]); u = q[1, :2] - q[0, :2]; u /= max(np.hypot(*u), 1e-6); n = np.array([-u[1], u[0]]); o = q[0, :2] + n * (off if fwd else -off)
    for k in kinds: pts, tr = ARROW['s' if k == 's' else 'r']; m = -1 if k == 'l' else 1; P.shape([o + n * x * m * 1.15 + u * y * 1.25 for x, y in pts], tr, q[0, 2], WHITE)
def main():
    W = World(); net = load('net'); ends = {}
    for l in net['LN']:
        if 'edge' in l: ends.setdefault((l['edge'], l['fwd']), []).append(l)
    from lanes import C
    inc = {}
    for i, e in enumerate(E): inc.setdefault(e['c0'], []).append((i, 0)); inc.setdefault(e['c1'], []).append((i, 1))
    # the clear part of every edge: from the junction edge to the junction edge
    kerb_ = STRtree([p.boundary for p in parts(polys(unary_union([RG['road'], RG['solids']])))]); near_kerb = lambda q: kerb_.geometries[kerb_.nearest(Point(q))].distance(Point(q))
    EL = edge_lines(W, inc, C)
    for i, e in enumerate(E):
        if e['inner'] or e['cls'] == 5: continue
        L = e['L']; ab = []
        for c, k in ((e['c0'], 0), (e['c1'], 1)):
            l = inc[c]
            if len(l) <= 2 and len(C[c]['nodes']) == 1: ab.append(0. if len(l) == 2 else 6.); continue
            U = unary_union([LineString(E[j]['p'][:, :2]).buffer(max(E[j]['wl'], E[j]['wr']) + .6, quad_segs=2) for j, kk in l if j != i]); s = np.arange(0, min(36, L * .48), .7); d = shapely.distance(U, shapely.points(at(e['p'][:, :2], s if k == 0 else L - s))); f = np.flatnonzero(d < (.1 if e['cls'] <= 1 else min(2.5, (e['wl'] + e['wr']) * .3))); ab.append((s[f[-1]] + 1) if len(f) else 0.)
        a, b = ab[0], L - ab[1]; f_, b_ = ends.get((i, True), []), ends.get((i, False), []); lp = LineString(e['p'][:, :2]); endf = [lp.project(Point(l['q'][-1][:2])) for l in f_]; endb = [lp.project(Point(l['q'][-1][:2])) for l in b_]
        if endf and (f_[0]['stop'] or f_[0]['sig'] >= 0): b = min(b, max(endf))
        if endb and (b_[0]['stop'] or b_[0]['sig'] >= 0): a = max(a, min(endb))
        if b - a < 2: continue
        n = e['f'] + e['b'] + e['c']; off = np.array(e['off']); lw = e['lw']; nb = e['b']; mw = e['cls'] <= 1; loc = e['cls'] == 4 and e['one'] is False and n == 2
        # where the street only goes on with another number of lanes, its middle line does not jump
        mid_ = lambda e_: (e_['off'][e_['b'] - 1] + e_['off'][e_['b'] + e_['c']]) / 2 if e_['b'] and not e_['c'] else None; to = [None, None]
        if not e['one'] and not e['c']:
            for q_, (c, k_) in enumerate(((e['c0'], 0), (e['c1'], 1))):
                l = [(j, kk) for j, kk in inc[c] if j != i]
                if len(l) == 1 and len(C[c]['nodes']) == 1 and not E[l[0][0]]['one'] and mid_(E[l[0][0]]) is not None: m_ = mid_(E[l[0][0]]); m_ = m_ if l[0][1] != k_ else -m_; d_ = (mid_(e) + m_) / 2; to[q_] = d_ if abs(d_ - mid_(e)) < 2.2 else None
        for k in range(1, n):
            x = (off[k - 1] + off[k]) / 2
            if k == nb and not e['c'] and not e['one']: [run(e, a, b, x + o_, .1, YELLOW, to=tuple(None if t_ is None else t_ + o_ for t_ in to)) for o_ in (-.1, .1)]
            elif e['c'] and k in (nb, nb + e['c']): sg = 1 if k == nb else -1; run(e, a, b, x - .1 * sg, .1, YELLOW); run(e, a, b, x + .1 * sg, .1, YELLOW, (3, 9))
            else:
                sig = f_ and f_[0]['sig'] >= 0 if k > nb else b_ and b_[0]['sig'] >= 0; sol = 22 if sig and b - a > 50 else 0
                if k > nb: run(e, a, b - sol, x, .12 if mw else .1, WHITE, (3, 9)); run(e, b - sol, b, x, .1, WHITE) if sol else None
                else: run(e, a + sol, b, x, .1, WHITE, (3, 9)); run(e, a, a + sol, x, .1, WHITE) if sol else None
        left, right = off[0] - lw / 2, off[-1] + lw / 2
        if mw or e['hw'].startswith('trunk'): runv(e, a, b, EL[i][0], EL[i][2], .13, WHITE) if i in EL else run(e, a, b, right + .1, .13, WHITE); runv(e, a, b, EL[i][0], EL[i][1], .13, YELLOW) if i in EL else run(e, a, b, left - .1, .13, YELLOW if e['one'] else WHITE)
        elif e['one'] and not e['pl'] and e['cls'] <= 3: runv(e, a, b, EL[i][0], EL[i][1], .1, YELLOW) if i in EL else run(e, a, b, left - .05, .1, YELLOW)
        if i in EL and e['cls'] <= 3:          # free ground between two carriageways: slanting bars
            q0 = np.c_[e['p'][:, :2], e['e']]; nx_ = 0.
            for s_, g_ in EL[i][3]:
                if not a + 2 < s_ < b - 4 or s_ < nx_: continue
                nx_ = s_ + 7.; k_ = min(g_ * .7, 4.); o_ = np.interp(s_, EL[i][0], EL[i][1]); o2 = np.interp(min(s_ + k_, L), EL[i][0], EL[i][1]); A_, B_ = at(q0, [s_, min(s_ + 1, L)]), at(q0, [min(s_ + k_, L - .5), min(s_ + k_ + .5, L)]); pa, pb = side(A_, o_ - .15)[0], side(B_, o2 - g_ / 2)[0]; P.strip(np.array([[*pa, A_[0, 2]], [*pb, B_[0, 2]]]), .3, YELLOW)
        for sg, park, bike, edge in ((1, e['pr'], e.get('br', 0), right), (-1, e['pl'], e.get('bl', 0), left)):
            if bike and e.get('green'): run(e, a, b, edge + sg * bike / 2, bike - .3, GREEN); run(e, a, b, edge + sg * bike / 2, .1, YELLOW, (1.5, 4.5))
            if bike: run(e, a, b, edge + sg * .05, .12, WHITE); run(e, a, b, edge + sg * (bike - .05), .1, WHITE)
            if park:
                x = edge + sg * bike
                for s in np.arange(a + 7, b - 6, 6.7):
                    q = at(np.c_[e['p'][:, :2], e['e']], [s, s + .3]); u = q[1, :2] - q[0, :2]; u /= np.hypot(*u); nn = np.array([-u[1], u[0]]) * sg; o = q[0, :2] + nn * abs(x)
                    if near_kerb(o + nn * park) > 1.: continue
                    P.strip(np.array([[*o, q[0, 2]], [*(o + nn * 1.), q[0, 2]], [*(o + nn * (park - .2)), q[0, 2]]]), .1, WHITE); P.strip(np.array([[*(o - u * .5), q[0, 2]], [*(o + u * .5), q[0, 2]]]), .1, WHITE)
        for fwd, ls, es in ((True, f_, endf), (False, b_, endb)):
            if not ls: continue
            if ls[0]['stop'] or ls[0]['sig'] >= 0:
                s = es[0] + (.35 if fwd else -.35); q = at(np.c_[e['p'][:, :2], e['e']], [s, s + .2]); u = q[1, :2] - q[0, :2]; u /= max(np.hypot(*u), 1e-6); nn = np.array([-u[1], u[0]]); o = sorted(off[nb + e['c']:] if fwd else off[:nb]); x0, x1 = o[0] - lw / 2 + .2, o[-1] + lw / 2 - .1; t = np.linspace(x0, x1, max(2, int((x1 - x0) / .9) + 1)); P.strip(np.c_[q[0, :2] + nn * t[:, None], np.full(len(t), q[0, 2])], .6 if e['cls'] < 4 else .45, WHITE)
            tg = turns_of(e, fwd); idx = list(range(nb + e['c'], n)) if fwd else list(range(nb - 1, -1, -1))
            for m, k in enumerate(idx):
                if tg[m] and (tg[m] != {'s'} or len(idx) > 2 and e['cls'] <= 2 and any(x and x != {'s'} for x in tg)):
                    for back in (10, 32):
                        s = (es[0] - back) if fwd else (es[0] + back)
                        if a + 3 < s < b - 3: arrow(e, fwd, s, off[k] * (1 if fwd else 1), tg[m])
    # crossings
    road = RG['road']; shapely.prepare(road); nz = 0; es_ = np.concatenate([np.stack([e['p'][:-1, :2], e['p'][1:, :2]], 1) for e in E if e['cls'] < 5]); es_ = es_[np.hypot(*(es_[:, 1] - es_[:, 0]).T) > .5]; et = STRtree(shapely.linestrings(es_))
    for w in ways:
        t = w['t']
        zb = zebra(t)
        if zb is None or len(w['p']) < 2: continue
        m = t.get('crossing:markings', ''); k = t.get('crossing', '')
        g = LineString(w['p']).intersection(road)
        for l in (g.geoms if hasattr(g, 'geoms') else [g]):
            if l.geom_type != 'LineString' or l.length < 2.5: continue
            nz += 1; p = np.array(l.coords); L = cum(p)[-1]; mk = lambda s: np.c_[at(p, s), np.zeros(len(s))]
            brick = 'surface' in m or (m == '' and p[0, 0] > 2300 and k == 'marked')
            if brick: s = np.linspace(.25, L - .25, max(2, int(L / 1.) + 1)); [P.strip(mk(s), 1.45, BRICK, o) for o in (-.72, .72)]
            if zb == 'ladder' and not brick:          # bars of 0.6 m that lie the way the cars go
                s = np.arange(.6 + (L - .6) % 1.2 / 2, L - .3, 1.2); q, q2 = at(p, s), at(p, s + .1); u = q2 - q; u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]; nn = np.c_[-u[:, 1], u[:, 0]]; j_ = et.nearest(Point(at(p, [L / 2])[0])); v_ = shapely.get_coordinates(et.geometries[j_]); v_ = v_[1] - v_[0]; v_ = v_ / max(np.hypot(*v_), 1e-6); cs_ = nn[0] @ v_; nn = np.tile(v_ * np.sign(cs_) / max(abs(cs_), .6), (len(q), 1)) if abs(cs_) > .75 else nn
                for a, b in zip(q, nn): P.strip(np.array([[*(a - b * 1.45), 0], [*a, 0], [*(a + b * 1.45), 0]]), .58, WHITE)
            if 'zebra' not in m: s = np.linspace(.2, L - .2, max(2, int(L / .95) + 1)); [P.strip(mk(s), .28, WHITE, o) for o in (-1.6, 1.6)]
    pos, idx, col = P.settle(W); pos[:, 1] += UP; print('paint: triangles', len(idx), 'crossings', nz)
    n = (pos[idx[:, 1], 0] - pos[idx[:, 0], 0]) * (pos[idx[:, 2], 2] - pos[idx[:, 0], 2]) - (pos[idx[:, 1], 2] - pos[idx[:, 0], 2]) * (pos[idx[:, 2], 0] - pos[idx[:, 0], 0]); idx[n > 0] = idx[n > 0][:, ::-1]; c = pos[idx].mean(1); tk = np.floor(c[:, [0, 2]] / T).astype(int); tiles = load('mesh')
    for f in glob.glob(OUT + 'g_*.binz'): os.remove(f)
    # distance across and along the nearest road, for wear and tyre marks
    seg = np.concatenate([np.c_[e['p'][:-1, :2], e['p'][1:, :2], cum(e['p'])[:-1]] for e in E if e['cls'] < 5]); tr = STRtree(shapely.linestrings(seg[:, :4].reshape(-1, 2, 2))); size = 0; tiles_out = []; by = {}; BAY = bays(W)
    for i, k in enumerate(map(tuple, tk)): by.setdefault(k, []).append(i)
    for (ix, iz), m in sorted(tiles.items()):
        o = np.array([ix * T, 0, iz * T]); ps, id_, kd = m['pos'], m['idx'], m['kind']; ps, id_, kd, nr = order(ps, id_, kd, m['nrm']); ps = o + q16(ps - o).astype(float); rd = np.zeros((len(ps), 2)); v = np.unique(id_[np.isin(kd, (0, 8))])
        if len(v): j = tr.nearest(shapely.points(ps[v][:, [0, 2]])); s = seg[j]; u = s[:, 2:4] - s[:, :2]; l = np.maximum(np.hypot(*u.T), 1e-6); u /= l[:, None]; d = ps[v][:, [0, 2]] - s[:, :2]; rd[v] = np.c_[d[:, 0] * -u[:, 1] + d[:, 1] * u[:, 0], (d * u).sum(1) + s[:, 4]]
        a = dict(pos=q16(ps - o), idx=id_.ravel().astype('u4'), kind=kd, nrm=np.round(nr * 127).astype('i1'), road=(np.round(rd * [16, 4]) / [16, 4]).astype('f4')); i = by.get((ix, iz), [])
        mi = idx[i]; mv, mj = np.unique(mi, return_inverse=True); mp, mj, _, mc = order((pos[mv] - o).reshape(-1, 3), mj.reshape(-1, 3), np.zeros(len(mi), 'u1'), col[mv]); a.update(mpos=(np.round(mp * [128, 1024, 128]) / [128, 1024, 128]).astype('f4').reshape(-1, 3), midx=mj.ravel().astype('u4'), mcol=mc); f = f'{OUT}g_{ix}_{iz}.binz'; a.update(bays=np.array(BAY[ix, iz], 'f4')) if (ix, iz) in BAY else None; bx.write(f, a, dict(tile=[ix, iz]), small=dict(bays=(1 / 64, 1 / 64, 1 / 64, 1 / 4096, 1, 1), pos=(1 / 128, 1 / 512, 1 / 128), idx='mesh', nrm='delta', road=(1 / 16, 1 / 4), mpos=(1 / 128, 1 / 1024, 1 / 128), midx='mesh')); size += os.path.getsize(f); tiles_out.append([int(ix), int(iz)])
    save('tiles', tiles_out); print('tiles', len(tiles_out), 'MB %.2f' % (size / 1e6), 'triangles', sum(len(m['idx']) for m in tiles.values()), 'paint', len(idx))
def bays(W):
    """the lines of the car parks, as rows (ground/worker.ts draws them): x y z local to the tile, yaw of the row, side of the bays, how many lines"""
    o = {}; n_ = 0
    for r in load('yards')['rows']:
        a, u, n, m = r[:2], r[2:4], r[4:6], int(r[6]) + 1; p = a + u * np.arange(m)[:, None] * 2.6 + n * 2.65; y, kd, _ = W.at(p[:, 0], p[:, 1], land_h(*p.T)); t = np.floor(p / T).astype(int); g = np.isfinite(y) & np.isin(kd, (0, 6)); i = 0; sd = 1. if n @ np.array([-u[1], u[0]]) > 0 else -1.; yw = np.arctan2(u[0], u[1])
        while i < m:
            j = i + 1
            while j < m and (t[j] == t[i]).all() and g[j] == g[i]: j += 1
            if g[i]: k = tuple(int(v) for v in t[i]); q = a + u * i * 2.6 - np.array(k) * T; o.setdefault(k, []).append((q[0], y[i], q[1], yw, sd, j - i)); n_ += j - i
            i = j
    print('lines of bays', n_); return o
def q16(p): return (np.round(p * [128, 512, 128]) / [128, 512, 128]).astype('f4')
if __name__ == '__main__': main()
