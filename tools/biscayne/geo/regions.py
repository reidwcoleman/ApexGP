"""Cuts the plan of the city into regions: roads with rounded kerbs, lots, medians, pavements, grass, sand...; and collects the raised roads into 'sheets' (sets of deck pieces that never cross each other).
Result: work/regions.pkl"""
from base import *
import networkx as nx
D = load('roads'); E, C, P = D['E'], D['C'], D['P']; CL = {n: i for i, c in enumerate(C) for n in c['nodes']}
QS = 6
def ribbon(p, wl, wr):
    """wl, wr: numbers, or arrays per point"""
    if np.ndim(wl) == 0 and np.ndim(wr) == 0:
        l = LineString(p[:, :2]); g = [l.buffer(w * s, single_sided=True, join_style='mitre', mitre_limit=2) for w, s in ((wr, 1), (wl, -1)) if w > .01]; return polys(unary_union([shapely.make_valid(q) for q in g]))
    a, b = side(p, np.broadcast_to(wr, len(p))), side(p, -np.broadcast_to(wl, len(p))); q = shapely.polygons([[a[i], a[i + 1], b[i + 1], b[i]] for i in range(len(p) - 1)]); return polys(unary_union(shapely.make_valid(q)))
def poly_of(e, a=None, b=None, more=0.):
    p, wl, wr = e['p'], e['W'][0], e['W'][1]; c = cum(p)
    if a is None: a, b = 0, c[-1]
    s = np.unique(np.r_[a, c[(c > a + .01) & (c < b - .01)], [x for x in e['Ws'] if a < x < b], b]); q = at(p, s, c); return ribbon(q, np.interp(s, e['Ws'], wl) + more, np.interp(s, e['Ws'], wr) + more)

def tapers():
    """width along every edge; where a road just goes on with another width the kerb moves over gradually"""
    inc = {}
    for i, e in enumerate(E): inc.setdefault(e['n0'], []).append((i, 0)); inc.setdefault(e['n1'], []).append((i, 1))
    for e in E: L = cum(e['p'])[-1]; e['L'] = L; k = min(14., L * .45); e['Ws'] = np.array([0, k, L - k, L]); e['W'] = [np.full(4, e['wl']), np.full(4, e['wr'])]
    for nd, l in inc.items():
        if len(l) != 2: continue
        (i, a), (j, b) = l
        if i == j: continue
        f = lambda e, end, right: e['W'][1 if right else 0]
        for rt in (0, 1):
            wa, wb = f(E[i], a, rt), f(E[j], b, rt if a != b else 1 - rt); ia, ib = (0, 3)[a], (0, 3)[b]; m = min(wa[1], wb[1]) if E[i]['cls'] > 1 else (wa[1] + wb[1]) / 2; wa[ia] = m; wb[ib] = m
    return inc

def fillets(inc):
    """round the corners between neighbouring legs of a junction"""
    out = []
    for nd, l in inc.items():
        if len(l) < 2: continue
        legs = []
        for i, end in l:
            e = E[i]; L = e['L']; s = [0, min(3, L)] if end == 0 else [L, max(L - 3, 0)]; q = at(e['p'], s); u = q[1, :2] - q[0, :2]; legs.append((np.arctan2(u[1], u[0]), i, end))
        legs.sort(); ga = []; rad = min(min(E[i]['wl'], E[i]['wr']) for _, i, _ in legs); pt = Point(P[nd]); g = [pt.buffer(rad, quad_segs=5)]
        if len(l) == 1: continue
        for k in range(len(legs)):
            a, b = legs[k], legs[(k + 1) % len(legs)]
            if len(legs) == 2 and k == 1: break
            for x, y in ([(a, b)] if len(legs) > 2 else [(a, b), (b, a)]):
                ang = np.degrees((y[0] - x[0]) % (2 * np.pi)); ea, eb = E[x[1]], E[y[1]]
                if not 24 < ang < 158: continue
                if min(ea['cls'], eb['cls']) == 0: continue
                R = 3.5 if 5 in (ea['cls'], eb['cls']) else 8. if max(ea['cls'], eb['cls']) <= 2 else 6.5 if max(ea['cls'], eb['cls']) == 3 else 5.
                if ea['inner'] or eb['inner']: R = 1.6
                f = lambda l: poly_of(E[l[1]], *((0, min(34, E[l[1]]['L'])) if l[2] == 0 else (max(0, E[l[1]]['L'] - 34), E[l[1]]['L'])))
                al = 5 in (ea['cls'], eb['cls']); U = unary_union([f(x), f(y)]); c = U.buffer(R, quad_segs=QS).buffer(-R, quad_segs=QS).difference(U); ring = lambda e: e['t'].get('junction') == 'roundabout'; lg = x if ring(eb) and not ring(ea) else y if ring(ea) and not ring(eb) else None
                if lg and (not E[lg[1]]['one'] or (lg is x) == (lg[2] == 0)):          # where a street opens into a circle its outer kerb runs in one long bend, no pinch and no corner (on the side of the island between the ways in and out it stays as it was)
                    c2 = polys(U.buffer(18, quad_segs=16).buffer(-18, quad_segs=16).difference(U)); c = unary_union([c] + [q for q in parts(c2) if q.area < 16])
                mid = (x[0] + np.radians(ang) / 2); far = pt.buffer(R * 2.2 + 26)
                for q in parts(polys(c)):
                    v = np.array(q.representative_point().coords[0]) - P[nd]
                    if q.area > .02 and q.within(far) and abs((np.arctan2(v[1], v[0]) - mid + np.pi) % (2 * np.pi) - np.pi) < np.radians(ang / 2 + 8): (ga if al else g).append(q)
        out.append((nd, unary_union(g), unary_union(ga)))
    return out

SOLID = 3.4          # lower than this a raised road is a filled ramp with walls, higher it stands on columns
def pieces():
    o = []
    for i, e in enumerate(E):
        if e['e'].max() <= 0: continue
        c, h = cum(e['p']), e['e']; f = lambda s: np.interp(s, c, h); b = [0, c[-1]]
        for lev in (.012, SOLID):
            for k in range(len(c) - 1):
                if (h[k] > lev) != (h[k + 1] > lev): b.append(c[k] + (lev - h[k]) / (h[k + 1] - h[k]) * (c[k + 1] - c[k]) if lev == SOLID else (c[k] if h[k] <= lev else c[k + 1]))
        b = np.unique(np.round(b, 3)); b = b[np.r_[True, np.diff(b) > .4]]; b[-1] = c[-1]; cuts = []
        for x, y in zip(b[:-1], b[1:]): cuts += list(np.linspace(x, y, max(1, int(np.ceil((y - x) / 36))) + 1)[:-1])
        cuts.append(c[-1])
        for x, y in zip(cuts[:-1], cuts[1:]):
            m = max(f(x), f(y), f((x + y) / 2))
            if m <= .012: continue
            p = np.c_[cut(e['p'], x, y)]; s = cum(p) + x; walk = 1.9 if e['cls'] >= 2 and e['cls'] < 5 and not e['hw'].startswith('trunk') and not e['hw'].endswith('link') else 0
            onland = LAND.contains(LineString(p)) if len(p) > 1 else True
            o.append(dict(edge=i, a=x, b=y, p=p, e=f(s), solid=m <= SOLID + .01 and onland, road=poly_of(e, x, y), poly=poly_of(e, x, y, walk) if walk else None, walk=walk, hw=(e['wl'] + e['wr']) / 2, wl=e['wl'] + max(walk, .3), wr=e['wr'] + max(walk, .3), n0=e['n0'] if x == 0 else None, n1=e['n1'] if y >= c[-1] - .01 else None))
            if o[-1]['poly'] is None: o[-1]['poly'] = poly_of(e, x, y, .3)
    return o
def sheets(pc):
    tree = STRtree([p['poly'] for p in pc]); join = []; conf = set(); wide = [p['poly'].buffer(1.6, quad_segs=2) for p in pc]; a, b = tree.query(wide, predicate='intersects'); lines = [LineString(p['p'][:, :2]) for p in pc]; cs = [cum(p['p']) for p in pc]
    for i, j in zip(a, b):
        if i >= j: continue
        inter = pc[i]['poly'].intersection(pc[j]['poly'])
        if inter.area < .5:          # not over each other, but touching at different heights: a wall belongs between them
            inter = wide[i].intersection(wide[j])
            if inter.area < .04: continue
            q = inter.representative_point(); hi, hj = (np.interp(lines[k].project(q), cs[k], pc[k]['e']) for k in (i, j))
            if abs(hi - hj) > .9 and not ({pc[i]['n0'], pc[i]['n1']} & {pc[j]['n0'], pc[j]['n1']} - {None}): conf.add((i, j))
            continue
        q = inter.representative_point(); hi, hj = (np.interp(lines[k].project(q), cs[k], pc[k]['e']) for k in (i, j)); same = pc[i]['edge'] == pc[j]['edge']; share = {pc[i]['n0'], pc[i]['n1']} & {pc[j]['n0'], pc[j]['n1']} - {None}
        if same or share or abs(hi - hj) < .9: join.append((inter.area, i, j))
        else: conf.add((i, j))
    # pieces that lie side by side become one group, the largest overlaps first, but never two that cross at different heights
    grp = {i: i for i in range(len(pc))}; mem = {i: [i] for i in grp}; foe = {i: set() for i in grp}
    for i, j in conf: foe[i].add(j); foe[j].add(i)
    for _, i, j in sorted(join, reverse=True):
        a, b = grp[i], grp[j]
        if a == b or any(foe[k] & set(mem[b]) for k in mem[a]): continue
        a, b = (a, b) if len(mem[a]) > len(mem[b]) else (b, a)
        for k in mem.pop(b): grp[k] = a; mem[a].append(k)
    CG = {}; bad = 0
    for i, j in conf:
        if grp[i] == grp[j]: bad += 1; continue
        CG.setdefault(grp[i], set()).add(grp[j]); CG.setdefault(grp[j], set()).add(grp[i])
    soft = {}; ends = {}
    for i, p in enumerate(pc):
        for k in ((p['edge'], round(p['a'], 2)), (p['edge'], round(p['b'], 2)), p['n0'], p['n1']):
            if k is not None: ends.setdefault(k, []).append(i)
    for l in ends.values():
        for i in l:
            for j in l:
                if grp[i] != grp[j]: soft.setdefault(grp[i], set()).add(grp[j])
    col = {}
    for g0 in sorted(set(grp.values()), key=lambda g: -len(CG.get(g, ()))):
        st = [g0]
        while st:
            g = st.pop(0)
            if g in col: continue
            no = {col[x] for x in CG.get(g, ()) if x in col}; pref = [col[x] for x in soft.get(g, ()) if x in col and col[x] not in no]; col[g] = pref[0] if pref else next(k for k in range(99) if k not in no); st += [x for x in soft.get(g, ()) if x not in col]
    for i, p in enumerate(pc): p['sheet'] = col[grp[i]]
    print('deck pieces', len(pc), 'crossing pairs', len(conf), 'in one group', bad, 'sheets', max(col.values()) + 1)

def first(p, o, L=4.):
    """the metres of deck piece o that begin where p ends"""
    q = np.c_[o['p'][:, :2], o['e']]; d = [min(np.hypot(*(q[k, :2] - p['p'][m, :2])) for m in (0, -1)) for k in (0, -1)]; q = q if d[0] <= d[1] else q[::-1]; q = cut(q, 0, min(L, cum(q[:, :2])[-1])); return q[:, :2], q[:, 2], (o['wl'], o['wr']) if d[0] <= d[1] else (o['wr'], o['wl'])
def main():
    inc = tapers(); F = fillets(inc); pc = pieces(); sheets(pc)
    raised = {}
    for i, p in enumerate(pc):
        for n in (p['n0'], p['n1']):
            if n is not None: raised.setdefault(n, []).append(i)
    ends = [Point(P[nd]).buffer((3.4 if 'sandy' in E[l[0][0]]['t'] else 6.) if 'keys' in E[l[0][0]]['t'] else 7.6 if E[l[0][0]]['cls'] >= 4 else 8.5, quad_segs=6) for nd, l in inc.items() if len(l) == 1 and not E[l[0][0]]['one'] and 3 <= E[l[0][0]]['cls'] <= 4 and BOX.buffer(-30).contains(Point(P[nd]))]
    blds = unary_union([a for a in areas(lambda t: 'building' in t and t['building'] not in ('roof', 'no') and not t.get('min_height') and not t.get('building:min_level')) if not a.is_empty]); shapely.prepare(blds)
    ends = [d for d in ends if d.intersection(blds).area < 4]; gfil = []
    alley = []
    for nd, g, ga in F:
        if not ga.is_empty: alley.append(ga)
        if all(E[i]['cls'] == 5 for i, _ in inc[nd]): alley.append(g); continue
        if nd in raised: p = pc[raised[nd][0]]; p.setdefault('corner', []).append(g)
        else: gfil.append(g)
    up = {}
    for p in pc: up.setdefault(p['edge'], []).append((p['a'], p['b']))
    ground = []
    for i, e in enumerate(E):
        L = e['L']; a = 0.
        for x, y in up.get(i, []) + [(L, L)]:
            if x - a > .02: (ground if e['cls'] < 5 else alley).append(poly_of(e, a, x))
            a = y
    # asphalt under every lane and every turn, whatever the mapped lines say
    pt = STRtree([p['poly'] for p in pc]); pl = [LineString(p['p'][:, :2]) for p in pc]; pcum = [cum(p['p']) for p in pc]; astray = 0
    low = []
    for q, cls, ci in load('lines'):
        if q[:, 2].max() <= .012: low.append(LineString(q[:, :2]).buffer(1.32, quad_segs=3)); (ground if cls < 5 else alley).append(LineString(q[:, :2]).buffer(1.32, quad_segs=3)); continue
        c = cum(q[:, :2]); n = max(1, int(np.ceil(c[-1] / 4)))
        for a, b in zip(np.linspace(0, c[-1], n + 1)[:-1], np.linspace(0, c[-1], n + 1)[1:]):
            r = cut(q, a, b); g = LineString(r[:, :2]).buffer(1.32, quad_segs=2); m = at(q, [(a + b) / 2], c)[0]; near = [(abs(np.interp(pl[j].project(Point(m[:2])), pcum[j], pc[j]['e']) - m[2]), j) for j in pt.query(Point(m[:2]).buffer(4), predicate='intersects')]; near = sorted(x for x in near if x[0] < 1.1)
            if r[:, 2].min() <= .02: ground.append(g)
            if near:          # only what the decks around do not cover already
                have = unary_union([pc[j]['poly'] for _, j in near]); rest = polys(g.difference(have))
                if rest.area > .02: pc[near[0][1]].setdefault('fil', []).append(rest); pc[near[0][1]].setdefault('rim', []).append(polys(rest.buffer(.31, quad_segs=2).difference(have)))
            elif r[:, 2].max() > .3: astray += 1
            for _, j in near: pc[j].setdefault('lane', []).append(g.buffer(-.12))
    print('stretches of lane that belong to no deck', astray)
    # where a deck goes on in another sheet there is no parapet between the two
    ends_ = {}
    for i, p in enumerate(pc):
        for k in ((p['edge'], round(p['a'], 2)), (p['edge'], round(p['b'], 2)), p['n0'], p['n1']):
            if k is not None: ends_.setdefault(k, []).append(i)
    for l in ends_.values():
        for i in l:
            for j in l:
                if pc[i]['sheet'] != pc[j]['sheet']: pc[i].setdefault('lane', []).append(pc[j]['poly'].buffer(.35)); pc[i].setdefault('next', []).append(j)
    road = polys(unary_union(ground + gfil + ends)); road = polys(road.buffer(.35, join_style='mitre').buffer(-.35, join_style='mitre')).simplify(.03); road = polys(road.buffer(.8, quad_segs=3).buffer(-1.6, quad_segs=3).buffer(.8, quad_segs=3)).simplify(.03); holes = [h for p in parts(road) for h in p.interiors if Polygon(h).area < 5]
    road = polys(unary_union([road] + [Polygon(h) for h in holes]))
    S = {}
    for p in pc:
        s = S.setdefault(p['sheet'], dict(solid=[], open=[], road=[], line=[], lane=[])); s['lane'] += p.get('lane', []); s['solid' if p['solid'] else 'open'].append(p['poly']); s['road'].append(p['road']); s['line'].append((p['p'], p['e'], (p['wl'], p['wr']))); s['line'] += [first(p, pc[j]) for j in p.get('next', [])]          # (heights run on into the next sheet)
        for g in p.get('fil', []): s['road'].append(g)
        for g in p.get('rim', []): s['solid' if p['solid'] else 'open'].append(g)
        for g in p.get('corner', []): s['solid' if p['solid'] else 'open'].append(g.buffer(.31, quad_segs=2)); s['road'].append(g)
    for s in S.values():
        s['lane'] = polys(unary_union(s['lane'])) if s['lane'] else Polygon(); s['road'].append(s['lane'].intersection(unary_union(s['solid'] + s['open'])))
        sol = polys(unary_union(s['solid'])) if s['solid'] else Polygon(); op = polys(unary_union(s['open'])) if s['open'] else Polygon(); even = lambda g: polys(polys(g.buffer(.12, join_style='mitre').buffer(-.24, join_style='mitre').buffer(.12, join_style='mitre')).simplify(.05)); full = even(polys(unary_union([sol, op]))); op = polys(even(op).intersection(full)) if not op.is_empty else op; s['solid'] = polys(full.difference(op)) if not sol.is_empty else sol; s['solid'] = polys(unary_union([p for p in parts(s['solid']) if p.area > .3])); s['open'] = op; s['road'] = even(polys(unary_union(s['road'])))
    low = polys(unary_union(low))
    for s in S.values(): s['solid'] = polys(s['solid'].difference(low)) if not s['solid'].is_empty else s['solid']          # no ramp stands on a street below it
    solids = polys(unary_union([s['solid'] for s in S.values()])); print('road km2', road.area / 1e6, 'solid', solids.area / 1e6, 'open', sum(s['open'].area for s in S.values()) / 1e6, flush=True)
    for s in S.values():          # pavement and parapets of a ramp give way to the streets on the ground beside it
        if not s['solid'].is_empty: s['solid'] = polys(s['solid'].difference(road.difference(s['road'])))
    solids = polys(unary_union([s['solid'] for s in S.values()])); road = polys(road.difference(solids)).intersection(LAND.union(road.buffer(-.1)))
    land = polys(unary_union([LAND, solids]))
    # service ways, lots
    keep = lambda t: t.get('indoor') != 'yes' and not t.get('tunnel') and num0(t.get('layer')) == 0
    live = shapely.multilinestrings([LineString(q[:, :2]) for q, *_ in load('lines')]).simplify(2); shapely.prepare(live)
    sv = [w for w in ways if w['t'].get('highway') == 'service' and len(w['p']) > 1 and keep(w['t']) and not w['t'].get('bridge') and live.distance(LineString(w['p'])) < 70]
    svc = unary_union([LineString(smooth_line(w['p'], 4)).buffer(2.9 if w['t'].get('service') == 'parking_aisle' else 2.6 if w['t'].get('oneway') == 'yes' or w['t'].get('service') == 'driveway' else 3., quad_segs=4) for w in sv]); svc = polys(unary_union([svc] + alley)); svc = polys(svc.union(road).buffer(2.5, quad_segs=6).buffer(-2.5, quad_segs=6)).intersection(svc.buffer(4)).difference(blds.buffer(.15, join_style='mitre').difference(unary_union(alley)))
    lots = unary_union([a for a in areas(lambda t: t.get('amenity') == 'parking' and t.get('parking', 'surface') == 'surface' and 'building' not in t and num0(t.get('layer')) == 0) if a.area > 80]); lots = polys(lots.difference(blds.buffer(1.2, join_style='mitre')).difference(road.buffer(1.8, quad_segs=3)))
    svc = polys(svc.intersection(land).difference(solids)); by_ = road.buffer(4.5, quad_segs=2); svc = polys(polys(unary_union([polys(svc.simplify(.07)).intersection(by_), polys(svc.simplify(.145)).difference(by_)])).buffer(.02, join_style='mitre').buffer(-.02, join_style='mitre')); svc = polys(unary_union([p for p in parts(polys(svc.difference(road))) if p.area > 6])); lots = polys(lots.intersection(land).difference(solids).simplify(.12).difference(unary_union([road, svc]))); lots = polys(unary_union([p for p in parts(lots) if p.area > 25]))
    level = polys(unary_union([road, svc, lots]))
    med = polys(unary_union([p for p in parts(polys(road.buffer(5.5, quad_segs=2, join_style='mitre').buffer(-5.5, quad_segs=2, join_style='mitre').difference(level))) if p.area > 1.5 and p.buffer(-.15).area > 0 and p.area / p.length > .5 and road.boundary.intersection(p.buffer(.05)).length > p.length * .8]))
    import yards; svc = yards.make(road, svc, lots, blds, land, load('lines')); svc = polys(svc.difference(polys(unary_union([road, solids]))))          # car parks in bays, the villas' grounds (work/yards.pkl)
    lots = polys(lots.difference(svc))
    save('regions', dict(road=road, svc=svc, lots=lots, med=med, land=land, solids=solids, S=S, pc=pc, blds=blds, W=[(e['Ws'], e['W']) for e in E]))
    print('km2: svc %.3f lots %.3f med %.3f' % (svc.area / 1e6, lots.area / 1e6, med.area / 1e6))
def num0(v):
    try: return float(v or 0)
    except ValueError: return 0
if __name__ == '__main__':
    import time; t = time.time(); main(); print(round(time.time() - t, 1), 's')
