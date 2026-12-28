"""Lanes for cars: every lane of every road, junction turns as smooth curves, who waits for whom, signals and stops; then the pavement graph.
Runs twice:  lanes.py plan  right after roads.py (so that regions.py can put asphalt under every lane), and  lanes.py  after mesh.py: heights are read from the finished triangles and
public/biscayne/geo/net.binz is written."""
from base import *
from roads import SPEED, num
import networkx as nx
D = load('roads'); E, C, P = D['E'], D['C'], D['P']; CL = {n: i for i, c in enumerate(C) for n in c['nodes']}
for e in E: e['L'] = cum(e['p'])[-1]
R2 = lambda a: (a + np.pi) % (2 * np.pi) - np.pi
def heading(p): d = p[-1] - p[0]; return np.arctan2(d[1], d[0])          # plan angle, clockwise seen from above (x east, z south): + turns right

def turns_of(e, fwd):
    """allowed movements per lane, left to right in the direction of travel: sets of 'l','s','r' or None if not said"""
    t = e['t']; n = e['f'] if fwd else e['b']; s = t.get('turn:lanes:forward' if fwd else 'turn:lanes:backward') or (t.get('turn:lanes') if e['one'] and fwd else None)
    if not s: return [None] * n
    o = []
    for x in s.split('|'):
        q = {'l' if 'left' in y and 'merge' not in y else 'r' if 'right' in y and 'merge' not in y else 's' if y in ('through', 'none', '') or 'merge' in y else 'u' for y in x.split(';')} - {'u'}; o.append(q or {'l'})
    return o if len(o) == n else [None] * n

def bez(p0, h0, p1, h1, n=None):
    """smooth curve between two poses (angles in the plan)"""
    d = p1 - p0; L = np.hypot(*d); u0, u1 = np.array([np.cos(h0), np.sin(h0)]), np.array([np.cos(h1), np.sin(h1)]); turn = abs(R2(h1 - h0)); k0 = k1 = L / 3
    if turn > .15:
        det = u0[0] * u1[1] - u0[1] * u1[0]
        if abs(det) > .05:
            a = (d[0] * u1[1] - d[1] * u1[0]) / det; b = (d[0] * u0[1] - d[1] * u0[0]) / -det * -1; b = (u0[0] * d[1] - u0[1] * d[0]) / det
            if a > .5 and b > .5: f = 4 / 3 * np.tan(turn / 4) / np.tan(turn / 2) if turn < 2.8 else .6; k0, k1 = min(a * max(f, .4), L * .8), min(b * max(f, .4), L * .8)
    a, b, c, e = p0, p0 + u0 * k0, p1 - u1 * k1, p1; t = np.linspace(0, 1, 60)[:, None]; q = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * e; s = cum(q); L = s[-1]; n = n or max(2, int(np.ceil(L / (1.6 if turn > .35 else 4.)))) + 1; return at(q, np.linspace(0, L, n), s)

def soft(q, R=5.6):
    """a line whose sharp corners are opened to about R metres; its ends stay"""
    c = cum(q); n = max(4, int(c[-1])); p = at(q, np.linspace(0, c[-1], n + 1), c); ds = c[-1] / n
    for _ in range(70):
        l = np.zeros_like(p); l[1:-1] = (p[:-2] + p[2:]) / 2 - p[1:-1]; k = np.hypot(*l[:, :2].T) * 2 / ds ** 2; m = np.convolve(k > 1 / R, np.ones(5), 'same') > 0
        if not m[1:-1].any(): break
        p = p + l * (m * .5)[:, None]
    keep = [0]
    for i in range(1, len(p) - 1):
        a, d = p[keep[-1], :2], p[i + 1, :2] - p[keep[-1], :2]; w = p[keep[-1] + 1:i + 1, :2] - a
        if np.abs(d[0] * w[:, 1] - d[1] * w[:, 0]).max() / max(np.hypot(*d), 1e-6) > .07 or np.hypot(*(p[i + 1, :2] - a)) > 4.2: keep.append(i)
    return p[keep + [len(p) - 1]]
def zebra(t):
    """how a mapped crossing is painted: None, 'lines', 'ladder', 'brick'"""
    m = t.get('crossing:markings', ''); k = t.get('crossing', '')
    if t.get('footway') != 'crossing' or t.get('highway') != 'footway' or t.get('bridge') or m == 'no' or k == 'unmarked' or not m and k not in ('marked', 'traffic_signals', 'uncontrolled', 'zebra'): return None
    if 'surface' in m: return 'brick'
    if m == 'lines' or 'dashes' in m or 'dots' in m: return 'lines'
    return 'ladder'          # what Florida paints at lights and across main roads
def main():
    XW = [LineString(w['p']) for w in ways if len(w['p']) > 1 and zebra(w['t'])]; XT = STRtree(XW)
    inc = {}
    for i, e in enumerate(E): e['ix'] = i; inc.setdefault(e['c0'], []).append((i, 0)); inc.setdefault(e['c1'], []).append((i, 1))
    ntag = {n['id']: n['t'] for n in nodes if 'highway' in n['t']}; names = sorted({e['name'] for e in E}); nid = {n: i for i, n in enumerate(names)}
    # how far every leg must stop short of its junction
    trim = {}
    for ci, l in inc.items():
        legs = [(i, k) for i, k in l if not E[i]['inner']]; simple = len(legs) == 2 and len(C[ci]['nodes']) == 1
        for i, k in legs:
            e = E[i]; L = e['L']
            if simple and len(l) == 2 or len(l) == 1:
                o = [E[j] for j, kk in legs if j != i]; same = o and len(o[0]['off']) == len(e['off']) and abs(o[0]['off'][0] - e['off'][0]) < .4; trim[i, k] = (min(7. if len(l) == 1 else 5. if same else 14., L * .36),) * 2; continue
            if e['cls'] <= 1: v = min(10., L * .3); trim[i, k] = (v, v); continue
            oth = [LineString(E[j]['p'][:, :2]).buffer(max(E[j]['wl'], E[j]['wr']), quad_segs=2) for j, kk in l if (j, kk) != (i, k) and j != i]; U = unary_union(oth) if oth else Polygon(); s = np.arange(0, min(32, L * .46), 1.); q = at(e['p'], s if k == 0 else L - s)
            half = (e['wl'] + e['wr']) / 2; d = shapely.distance(U, shapely.points(q[:, :2])) if oth else np.full(len(s), 9.); far = np.flatnonzero(d < min(half * .55, 3.5)); v = (s[far[-1]] + 1.5) if len(far) else 1.
            v = min(max(v, 4.5), L * .42); w = v
            ids = e['n'] if k == 0 else e['n'][::-1]; ls = LineString(e['p'][:, :2])          # the stop line is before a mapped crossing
            for nd, raw in zip(ids[1:9], (e['raw'] if k == 0 else e['raw'][::-1])[1:9]):
                if ntag.get(nd, {}).get('highway') == 'crossing':
                    s0 = ls.project(Point(raw)); s0 = s0 if k == 0 else L - s0
                    if s0 < v + 9: w = max(w, min(s0 + 2.9, L * .45))
                    break
            for m_ in (range(e['b'] + e['c'], len(e['off'])) if k else range(e['b'])):          # .. and wherever one is painted across an arriving lane
                l_ = LineString(at(np.c_[side(e['p'][:, :2], e['off'][m_])], np.linspace(0, 1, 60) * cum(side(e['p'][:, :2], e['off'][m_]))[-1]))
                for x_ in XT.query(l_, predicate='intersects'):
                    for g_ in shapely.get_parts(l_.intersection(XW[x_])):
                        s0 = ls.project(g_.centroid); s0 = s0 if k == 0 else L - s0
                        if s0 < v + 11: w = max(w, min(s0 + 2.8, L * .46))
            trim[i, k] = (v, w)                      # (where lanes that leave begin, where lanes that arrive stop)
    LN = []                                          # lanes: p, kind, cls, road, w, ...
    def lane_line(e, off, fwd, a, b):
        q = cut(np.c_[e['p'][:, :2], e['e']], a, max(b, a + .5)); xy = side(q, off); q = np.c_[xy, q[:, 2]]; c = cum(q); n = max(1, int(np.ceil(c[-1] / 4.))); h = np.unwrap(np.arctan2(*np.diff(at(q, np.linspace(0, c[-1], max(2, int(c[-1] / 2)) + 1), c)[:, :2], axis=0).T)); q = soft(q) if c[-1] > 6 and len(h) > 2 and np.abs(h[2:] - h[:-2]).max() > .62 else at(q, np.linspace(0, c[-1], n + 1), c); return q if fwd else q[::-1]
    byleg = {}
    for i, e in enumerate(E):
        if e['inner']: continue
        n = e['f'] + e['b'] + e['c']; off = e['off']; L = e['L']
        sp = num(e['t'].get('maxspeed')); sp = min(sp, 65) * .44704 if sp else SPEED[e['cls']] * (.8 if e['hw'].endswith('_link') and e['cls'] > 1 else 1)
        for fwd in (True, False):
            idx = list(range(e['b'] + e['c'], n)) if fwd else list(range(e['b'] - 1, -1, -1)); ids = []; ka, kb = (0, 1) if fwd else (1, 0)
            for m, k in enumerate(idx):
                a = trim[i, 0][0 if fwd else 1]; b = L - trim[i, 1][1 if fwd else 0]; ids.append(len(LN)); LN.append(dict(q=lane_line(e, off[k], fwd, a, b), kind=0, cls=e['cls'], road=nid[e['name']], w=e['lw'], v=sp, edge=i, fwd=fwd, m=m, nx=[], sig=-1, stop=0, left=-1, right=-1, turn=None))
            for m, t in enumerate(turns_of(e, fwd)): LN[ids[m]]['allow'] = t
            for x, y in zip(ids[:-1], ids[1:]): LN[x]['right'] = y; LN[y]['left'] = x
            byleg[i, ka, 'out'] = ids; byleg[i, kb, 'in'] = ids            # out of the cluster at the start, into it at the end
    # control of every cluster
    sigs = []; X = []
    tl = [(n['id'], n['p']) for n in nodes if n['t'].get('highway') == 'traffic_signals' or n['t'].get('crossing') == 'traffic_signals' and n['t'].get('highway') == 'crossing']; tlid = {i for i, _ in tl if ntag[i].get('highway') == 'traffic_signals'}
    ctrl = {}
    for ci, l in inc.items():
        legs = [(i, k) for i, k in l if not E[i]['inner']]; real = len(legs) >= 3; s = False; stops = {}
        for i, k in l:
            e = E[i]; ids, raw = (e['n'], e['raw']) if k == 0 else (e['n'][::-1], e['raw'][::-1]); c = cum(raw)
            for nd, d in zip(ids, c):
                t = ntag.get(nd, {})
                if d > 40 or d > c[-1] * .6 and d > 12: break
                if nd in tlid and e['cls'] >= 1: s = True
                if t.get('highway') == 'stop' and d < 30 and not E[i]['inner']:
                    dr = t.get('direction'); toward = (dr == 'forward') == (k == 1) if dr in ('forward', 'backward') else True
                    if toward: stops[i, k] = 1
                    if t.get('stop') == 'all': stops['all'] = 1
        if not real: ctrl[ci] = ('sig', stops) if s and len(legs) == 2 else ('none', {}); continue
        ctrl[ci] = ('sig' if s else 'stop', stops)
    groups = 0
    for ci, l in inc.items():
        cl = C[ci]; legs = [(i, k) for i, k in l if not E[i]['inner']]; mode, stops = ctrl[ci]
        if not legs: continue
        # possible ways through the cluster, along its inner roads
        G = nx.DiGraph(); G.add_nodes_from(cl['nodes'])
        for i, k in l:
            e = E[i]
            if e['inner']:
                G.add_edge(e['n0'], e['n1'])
                if e['b']: G.add_edge(e['n1'], e['n0'])
        IN = []; OUT = []
        for i, k in legs:
            e = E[i]; nd = e['n0'] if k == 0 else e['n1']; a = byleg.get((i, k, 'in'), []); b = byleg.get((i, k, 'out'), [])
            pq = at(e['p'], [0, min(12, e['L'])] if k == 0 else [e['L'], max(0, e['L'] - 12)])[:, :2]; ang = heading(pq)            # pointing away from the junction
            if a: IN.append((i, k, nd, a, R2(ang + np.pi)))
            if b: OUT.append((i, k, nd, b, ang))
        major = min(E[i]['cls'] for i, k in legs); axes = []; conn = []
        for (i, k, nd, L_, h) in IN:
            reach = nx.descendants(G, nd) | {nd}; ex = []
            for (j, kk, nd2, O_, h2) in OUT:
                if j == i and kk == k or nd2 not in reach: continue
                t = np.degrees(R2(h2 - h)); ex.append((t, j, kk, O_))
            if not ex:
                own = [(j, kk, O_) for (j, kk, nd2, O_, h2) in OUT if j == i and kk == k]
                if own and len(legs) == 1: conn.append((L_[0], own[0][2][0], 'x' if isinstance(nd, tuple) and nd[0] == 'x' else 'u', i, k))          # ('x': the map ends here)          # end of the road: turn round
                continue
            ex.sort(); simple = len(ex) == 1; st = min(ex, key=lambda x: abs(x[0])); cat = {}
            for x in ex:
                c = 's' if x is st and abs(x[0]) < 50 or simple else 'l' if x[0] < 0 else 'r'
                if abs(x[0]) > 160 and not simple: continue
                cat.setdefault(c, []).append(x)
            n = len(L_); allow = [LN[a].get('allow') for a in L_]
            if any(a is None for a in allow):
                allow = [set() for _ in L_]
                if 's' in cat:
                    for a in allow: a.add('s')
                    if 'l' in cat: allow[0].add('l')
                    if 'r' in cat: allow[-1].add('r')
                elif 'l' in cat and 'r' in cat:
                    for m in range(n): allow[m] |= {'l'} if m < n / 2 - .25 else {'r'}
                    if n == 1: allow[0] = {'l', 'r'}
                else:
                    for a in allow: a |= set(cat)
            else:
                allow = [set(a) & set(cat) for a in allow]
                for c in cat:
                    if not any(c in a for a in allow): allow[0 if c == 'l' else -1 if c == 'r' else n // 2].add(c)
                for m, a in enumerate(allow):
                    if not a: a.add('s' if 's' in cat else 'l' if m < n / 2 and 'l' in cat else next(iter(cat)))
            made = {}
            for c, xs in cat.items():
                src = [m for m in range(n) if c in allow[m]]
                for x in xs:
                    O_ = x[3]; no = len(O_)
                    if c == 'l': pr = [(m, min(q, no - 1)) for q, m in enumerate(src)]
                    elif c == 'r': pr = [(m, max(no - 1 - q, 0)) for q, m in enumerate(src[::-1])]
                    else:          # straight on: the lanes that lie best in line, in order
                        pe = np.array([LN[L_[m]]['q'][-1][:2] for m in src]); po = np.array([LN[o]['q'][0][:2] for o in O_]); u = np.array([np.cos(h), np.sin(h)]); w = np.array([-u[1], u[0]]); a, b = pe @ w, po @ w; k0 = min(range(-(no - 1), len(src)), key=lambda sft: sum(abs(a[q] - b[np.clip(q - sft, 0, no - 1)]) + (3 if not 0 <= q - sft < no else 0) for q in range(len(src)))); pr = [(m, int(np.clip(q - k0, 0, no - 1))) for q, m in enumerate(src)]
                        have = {o for _, o in pr}
                        for o in range(no):
                            if o not in have: pr.append((min(pr, key=lambda z: abs(z[1] - o))[0], o)) if len(cat) == 1 or simple else None
                    for m, o in pr: conn.append((L_[m], O_[o], c if not (simple and len(legs) == 2) else 'g', i, k))
        # signals: two streets take turns; lanes that only turn left get a phase of their own on wide roads
        gid = {}
        if mode == 'sig' and IN:
            ax = []
            for (i, k, nd, L_, h) in IN:
                for A in ax:
                    if min(abs(R2(h - A['h'])), abs(R2(h - A['h'] - np.pi))) < .7: A['m'].append((i, k)); break
                else: ax.append(dict(h=h, m=[(i, k)]))
            sigs_g = []; cyc = []
            for A in ax:
                g = groups; groups += 1; sigs_g.append(g); wide = 0
                for i, k in A['m']: gid[i, k] = g; wide = max(wide, len(byleg[i, k, 'in']))
                lo = [ln for i, k in A['m'] for ln in byleg[i, k, 'in'] if LN[ln].get('allow') and LN[ln]['allow'] == {'l'}] if len(ax) > 1 else []
                if lo:
                    gl = groups; groups += 1; sigs_g.append(gl); cyc += [[9, [gl]], [4, []]]
                    for x in lo: LN[x]['sig'] = gl
                    A['left'] = gl
                mc = min(E[i]['cls'] for i, _ in A['m']); cyc += [[28 if mc <= 2 else 22 if mc == 3 else 15, [g]], [4.5, []]]
            if len(ax) == 1: cyc += [[14, []]]          # only a crossing for people
            for (i, k, nd, L_, h) in IN:
                for x in L_:
                    if LN[x]['sig'] < 0: LN[x]['sig'] = gid[i, k]
            sigs.append(dict(c=ci, groups=sigs_g, cycle=cyc, offset=round(float((cl['p'][0] * .06 + cl['p'][1] * .05) % 60), 1), legs={(i, k): (A['m'].index((i, k)), gid[i, k], A.get('left', -1)) for A in ax for i, k in A['m']}))
        elif mode == 'stop' and len(IN) > 1:
            st = {(a, b) for a, b, *_ in IN if (a, b) in stops}
            if 'all' in stops: st = {(a, b) for a, b, *_ in IN}
            if not st and major >= 2 and len({E[i]['cls'] for i, k, *_ in IN}) > 1:
                st = {(i, k) for i, k, *_ in IN if E[i]['cls'] > major and E[i]['t'].get('junction') != 'roundabout'}
            elif not st and major >= 4 and len(IN) >= 3 and not any(E[i]['t'].get('junction') == 'roundabout' for i, k, *_ in IN): st = {(a, b) for a, b, *_ in IN}
            for i, k in st:
                for x in byleg[i, k, 'in']: LN[x]['stop'] = 1
        roundabout = any(E[i]['t'].get('junction') == 'roundabout' for i, k in legs); mine = []
        for a, o, c, i, k in conn:
            pa, po = LN[a]['q'], LN[o]['q']; h0 = heading(pa[-2:, :2]); h1 = heading(po[:2, :2])
            if c in 'ux': q = uturn(pa[-1], po[0], h0)
            else: q = bez(pa[-1, :2], h0, po[0, :2], h1); q = np.c_[q, np.linspace(pa[-1, 2], po[0, 2], len(q))]
            tn = abs(R2(h1 - h0)); Lq = cum(q)[-1]; rad = Lq / max(tn, .02); v = min((LN[a]['v'] + LN[o]['v']) / 2, max(3.2, np.sqrt(2.6 * rad)))
            pri = (0 if mode == 'sig' else 4 if LN[a]['stop'] else 0) + (0 if c in 'sg' else 1 if c == 'r' else 2) + (3 if LN[a]['cls'] == 5 else 0); pri += 2 if roundabout and E[i]['t'].get('junction') != 'roundabout' else 0; pri += 2.5 if major <= 1 and E[i]['hw'].endswith('_link') else 0
            x = len(LN); LN.append(dict(q=q, kind=0 if c == 'g' else 1, cls=max(LN[a]['cls'], LN[o]['cls']), road=LN[a]['road'], w=LN[a]['w'], v=v, nx=[o], sig=-1, stop=0, left=-1, right=-1, turn=c, frm=a, pri=pri, h0=h0, c=ci)); LN[a]['nx'].append(x)
            if c == 'x': LN[x]['loop'] = 1
            if c != 'g': mine.append(x)
        gs = [LineString(LN[x]['q'][:, :2]) for x in mine]
        for x in range(len(mine)):
            A = LN[mine[x]]; A['yield'] = []
            for y in range(len(mine)):
                B2 = LN[mine[y]]
                if x == y or A['frm'] == B2['frm'] or gs[x].distance(gs[y]) > 1.9: continue
                if mode == 'sig' and LN[A['frm']]['sig'] != LN[B2['frm']]['sig'] and abs(np.sin(A['h0'] - B2['h0'])) > .6: continue
                right = 0 < np.sin(B2['h0'] - A['h0'] + np.pi)      # equal rank: who comes from the right goes first
                if A['pri'] > B2['pri'] or A['pri'] == B2['pri'] and B2['nx'] != A['nx'] and np.sin(R2(B2['h0'] - A['h0'])) < -.3: A['yield'].append(mine[y])
    print('lanes', len(LN), 'signals', len(sigs), 'groups', groups)
        # the edge of the map: who drives out comes back in on the nearest road (meta.loops: let cars vanish and appear there)
    outs, ins_ = [], []
    for e in E:
        for nd, k in ((e['n0'], 0), (e['n1'], 1)):
            if isinstance(nd, tuple) and nd[0] == 'x' and e['one']: i = E.index(e) if False else e['ix']; (ins_ if k == 0 else outs).append(byleg[i, k, 'out' if k == 0 else 'in'])
    pos = lambda l, end: LN[l[len(l) // 2]]['q'][end][:2]; pairs = set()
    for o in outs: pairs.add((outs.index(o), int(np.argmin([np.hypot(*(pos(o, -1) - pos(i, 0))) for i in ins_]))))
    for j, i in enumerate(ins_):
        if not any(b == j for _, b in pairs): pairs.add((int(np.argmin([np.hypot(*(pos(o, -1) - pos(i, 0))) for o in outs])), j))
    for a, b in pairs:
        o, i = outs[a], ins_[b]
        for m, x in enumerate(o):
            y = i[min(m, len(i) - 1)]; q = uturn(LN[x]['q'][-1], LN[y]['q'][0], heading(LN[x]['q'][-2:, :2])); LN.append(dict(q=q, kind=1, cls=LN[x]['cls'], road=LN[x]['road'], w=3., v=8., nx=[y], sig=-1, stop=0, left=-1, right=-1, turn='x', frm=x, loop=1)); LN[x]['nx'].append(len(LN) - 1)
        for y in i[len(o):]: q = uturn(LN[o[-1]]['q'][-1], LN[y]['q'][0], heading(LN[o[-1]]['q'][-2:, :2])); LN.append(dict(q=q, kind=1, cls=LN[y]['cls'], road=LN[y]['road'], w=3., v=8., nx=[y], sig=-1, stop=0, left=-1, right=-1, turn='x', frm=o[-1], loop=1)); LN[o[-1]]['nx'].append(len(LN) - 1)
    LN, sigs, groups = strong(LN, sigs, groups); save('net0', (LN, sigs, names)); save('lines', [(l['q'], l['cls'], l.get('c')) for l in LN if 'loop' not in l])
def finish():
    from sample import World
    LN, sigs, names = load('net0'); W = World(); heights(LN, W); write(LN, sigs, names, W)

def strong(LN, sigs, groups):
    """keeps only lanes from which every other kept lane can be reached"""
    G = nx.DiGraph(); G.add_nodes_from(range(len(LN)))
    for i, l in enumerate(LN):
        for n in l['nx']: G.add_edge(i, n)
        for s in (l['left'], l['right']):
            if s >= 0 and cum(l['q'])[-1] > 25: G.add_edge(i, s)
    keep = max(nx.strongly_connected_components(G), key=len); km = lambda s: sum(cum(LN[i]['q'])[-1] for i in s) / 1000
    print('strongly connected: %d of %d lanes, %.1f of %.1f km' % (len(keep), len(LN), km(keep), km(range(len(LN))))); lost = {}
    for i in set(range(len(LN))) - keep:
        if LN[i]['kind'] == 0 and 'edge' in LN[i]: k = E[LN[i]['edge']]['name'] or str(LN[i]['cls']); lost[k] = lost.get(k, 0) + cum(LN[i]['q'])[-1]
    print('lost most:', [(k, round(v)) for k, v in sorted(lost.items(), key=lambda x: -x[1])[:24]]); mp = {o: n for n, o in enumerate(sorted(keep))}; out = []
    for o in sorted(keep):
        l = LN[o]; l['nx'] = [mp[n] for n in l['nx'] if n in mp]; l['left'] = mp.get(l['left'], -1); l['right'] = mp.get(l['right'], -1); l['yield'] = [mp[n] for n in l.get('yield', []) if n in mp]; l['frm'] = mp.get(l.get('frm'), -1); out.append(l)
    n = 0
    for i in range(len(out)):            # a lane whose own way on was dropped joins its neighbour's
        l = out[i]
        if l['nx']: continue
        for s in (l['left'], l['right']):
            if s >= 0 and out[s]['nx']:
                c = out[out[s]['nx'][0]]; y = c['nx'][0] if c['kind'] == 1 or 'turn' in c and c['turn'] else out[s]['nx'][0]; t = out[y]; q = bez(l['q'][-1, :2], heading(l['q'][-2:, :2]), t['q'][0, :2], heading(t['q'][:2, :2])); q = np.c_[q, np.linspace(l['q'][-1, 2], t['q'][0, 2], len(q))]; out.append(dict(q=q, kind=1, cls=l['cls'], road=l['road'], w=l['w'], v=min(l['v'], 8.), nx=[y], sig=-1, stop=0, left=-1, right=-1, turn='s', frm=i, c=c.get('c'))); out[-1]['yield'] = [out[s]['nx'][0]]; l['nx'] = [len(out) - 1]; n += 1; break
    print('lane ends mended', n, 'still open', sum(not l['nx'] for l in out)); return out, sigs, groups
def heights(LN, W):
    """from the triangles, never from the plan"""
    miss = 0
    for l in LN:
        g = land_h(*l['q'][:, :2].T) + l['q'][:, 2]; y, k, _ = W.at(l['q'][:, 0], l['q'][:, 1], g); bad = ~np.isfinite(y) | (np.abs(y - g) > 1.2); miss += bad.sum() if 'loop' not in l else 0; y = np.where(bad, g - .1, y); l['p'] = np.c_[l['q'][:, 0], y, l['q'][:, 1]]
    print('lane points without ground', miss)
def walks(W):
    """pavements, crossings, paths: the mapped footways joined into one graph"""
    F = [w for w in ways if w['t'].get('highway') in ('footway', 'path', 'pedestrian', 'cycleway', 'steps') and len(w['p']) > 1 and not w['t'].get('tunnel') and w['t'].get('indoor') != 'yes' and w['t'].get('access') not in ('private', 'no') and num(w['t'].get('layer'), 0) == 0 and not w['t'].get('bridge')]
    G = nx.Graph()
    for w in F:
        t = w['t']; f = t.get('footway'); k = 1 if f in ('crossing', 'traffic_island') else 0 if f == 'sidewalk' else 2; wd = num(t.get('width')) or {0: 2.4, 1: 2.8, 2: 2.6}[k]
        if t.get('highway') == 'pedestrian' or 'Promenade' in t.get('name', '') or 'walk' in t.get('name', '').lower(): wd = 5.; k = 2
        for a, b, p, q in zip(w['n'][:-1], w['n'][1:], w['p'][:-1], w['p'][1:]):
            L = np.hypot(*(q - p)); m = max(1, int(np.ceil(L / 25))) if k != 1 else 1; prev = a; G.add_node(a, p=p); G.add_node(b, p=q)
            for j in range(1, m + 1):
                nd = b if j == m else (a, b, j); G.add_node(nd, p=p + (q - p) * j / m); G.add_edge(prev, nd, w=wd, k=k); prev = nd
    shore = load('shore'); rnd = np.random.default_rng(3)
    # people walk along the water: a line on the wet sand joined to the paths that reach the beach
    for l in shapely.get_parts(shapely.line_merge(shore) if shore.length else shore):
        if l.length < 300: continue
        s = np.arange(0, l.length, 24.); q = shapely.get_coordinates(l.interpolate(s)); q2 = shapely.get_coordinates(l.interpolate(np.minimum(s + 2, l.length))); u = q2 - q; n = np.c_[-u[:, 1], u[:, 0]]; n /= np.maximum(np.hypot(*n.T), 1e-6)[:, None]; sg = -1 if LAND.contains(Point(q[5] - n[5] * 8)) else 1; pv = None
        for i, (a, b) in enumerate(zip(q, n)):
            nd = ('b', id(l) % 997, i); G.add_node(nd, p=a + sg * b * 9)
            if pv is not None: G.add_edge(pv, nd, w=8., k=3)
            pv = nd
    bn = [n for n in G if isinstance(n, tuple) and n[0] == 'b']; bp = np.array([G.nodes[n]['p'] for n in bn]); from scipy.spatial import cKDTree
    if len(bn):
        t = cKDTree(bp)
        for n in [n for n in G if G.degree(n) == 1 and not (isinstance(n, tuple) and n[0] == 'b')]:
            d, j = t.query(G.nodes[n]['p'])
            if d < 130: G.add_edge(n, bn[j], w=4., k=3)
    keep = [c for c in nx.connected_components(G) if sum(np.hypot(*(G.nodes[a]['p'] - G.nodes[b]['p'])) for a, b in G.subgraph(c).edges) > 120]; G = G.subgraph(set().union(*keep)); N = list(G); ix = {n: i for i, n in enumerate(N)}; p = np.array([G.nodes[n]['p'] for n in N]); ok = (p[:, 0] > B[0]) & (p[:, 0] < B[2]) & (p[:, 1] > B[1]) & (p[:, 1] < B[3])
    pv = polys(unary_union([g for n, g in load('plan') if n in ('sidewalk', 'paver', 'path')])).buffer(-.55); pv = polys(unary_union([q for q in parts(pv) if q.area > 2])); pt = STRtree(parts(pv)); y, kd, _ = W.at(p[:, 0], p[:, 1], land_h(*p.T)); cross_ = {N[i] for i in ()}; ends_ = {a for a, b, d in G.edges(data=True) if d['k'] == 1} | {b for a, b, d in G.edges(data=True) if d['k'] == 1}; moved = 0
    for i, n in enumerate(N):          # mapped lines that run on the asphalt are drawn over to the pavement beside them
        if not ok[i] or kd[i] not in (0, 8, 6, 3) or isinstance(n, tuple) and n[0] == 'b' or G.degree(n) and all(d['k'] == 1 for *_, d in G.edges(n, data=True)): continue
        j = pt.nearest(Point(p[i])); q = np.array(shapely.shortest_line(pt.geometries[j], Point(p[i])).coords[0])
        if np.hypot(*(q - p[i])) < 7: p[i] = q; moved += 1
    y, _, _ = W.at(p[:, 0], p[:, 1], land_h(*p.T)); print('walk corners moved to the pavement', moved); ok &= np.isfinite(y); ed = [(ix[a], ix[b], d['w'], d['k']) for a, b, d in G.edges(data=True) if ok[ix[a]] and ok[ix[b]]]; print('walk nodes', ok.sum(), 'edges', len(ed), 'parts', len(keep)); return p, np.where(ok, y, 0), ed

def write(LN, sigs, names, W):
    wp, wy, we = walks(W); used = {l['sig'] for l in LN} - {-1}; ls = np.r_[0, np.cumsum([len(l['p']) for l in LN])]; ns = np.r_[0, np.cumsum([len(l['nx']) for l in LN])]; ys = np.r_[0, np.cumsum([len(l['yield']) for l in LN])]; sg = [s for s in sigs if used & set(s['groups'])]
    # a crossing belongs to the approach it lies across
    lt = STRtree([LineString(l['p'][:, [0, 2]]) for l in LN]); sigl = {}
    stopat = [(l['p'][-1][[0, 2]], l['sig']) for l in LN if l['sig'] >= 0]; sp = np.array([a for a, _ in stopat]); sgi = np.array([b for _, b in stopat]); from scipy.spatial import cKDTree; tt = cKDTree(sp); leftg = {v[2]: v[1] for s in sigs for v in s['legs'].values() if v[2] >= 0}; wsig, wsig2 = [], []; back = {b: a for a, b in leftg.items()}
    for a, b, w, k in we:
        g = -1
        if k == 1:
            m = (wp[a] + wp[b]) / 2; u = wp[b] - wp[a]; d, j = tt.query(m, k=6, distance_upper_bound=22); cand = [int(x) for x in np.atleast_1d(j) if x < len(sp) and abs((sp[x] - m) @ u) / (np.hypot(*u) + 1e-6) < np.hypot(*u) / 2 + 9 and np.hypot(*(sp[x] - m)) < 20]
            if cand: g = int(sgi[cand[0]]); g = leftg.get(g, g)
        wsig.append(g); wsig2.append(back.get(g, -1))
    f4 = lambda a, q=128: (np.round(np.array(a, float) * q) / q).astype('f4'); sc = [C[s['c']]['p'] for s in sg]
    bx.write(OUT + 'net.binz', dict(lp=f4(np.concatenate([l['p'] for l in LN]), 256), ls=ls.astype('u4'), kind=np.array([l['kind'] for l in LN], 'u1'), speed=f4([l['v'] for l in LN], 32), left=np.array([l['left'] for l in LN], 'i4'), right=np.array([l['right'] for l in LN], 'i4'), road=np.array([l['road'] for l in LN], 'u2'), cls=np.array([l['cls'] for l in LN], 'u1'), width=f4([l['w'] for l in LN], 32), ns=ns.astype('u4'), nx=np.array([n for l in LN for n in l['nx']], 'u4'), sig=np.array([l['sig'] for l in LN], 'i4'), stop=np.array([l['stop'] for l in LN], 'u1'), ys=ys.astype('u4'), yx=np.array([n for l in LN for n in l['yield']], 'u4'),
        sx=f4([(p[0], land_h(*p), p[1]) for p in sc]).reshape(-1, 3), wp=f4(np.c_[wp[:, 0], wy, wp[:, 1]]), we=np.array([(a, b) for a, b, *_ in we], 'u4'), ww=f4([w for _, _, w, _ in we], 8), wk=np.array([k for *_, k in we], 'u1'), wsig=np.array(wsig, 'i4'), wsig2=np.array(wsig2, 'i4')), dict(streets=names, loops=[i for i, l in enumerate(LN) if 'loop' in l], signals=[dict(groups=s['groups'], cycle=s['cycle'], offset=s['offset']) for s in sg]), small=dict(lp=1 / 256, ls='delta', left='delta', right='delta', ns='delta', nx='delta', sig='delta', ys='delta', yx='delta', wp=1 / 128, we='delta', wsig='delta', wsig2='delta'))
    save('net', dict(LN=LN, sigs=sg, names=names)); print('signals used', len(sg), 'crossings with lights', sum(w >= 0 for w in wsig), 'net.binz %.2f MB' % (os.path.getsize(OUT + 'net.binz') / 1e6))
if __name__ == '__main__': main() if 'plan' in sys.argv else finish()
