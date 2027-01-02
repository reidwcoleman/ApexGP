"""Roads as a graph: which OSM ways a car may use, their cross sections (lanes, parking, kerb to kerb), junction clusters, and how high every point is above the land.
Result: work/roads.pkl { E: edges, N: nodes, C: clusters }.
An edge: p (x,z smoothed), n0 n1 (node ids), f b c (lanes forward, backward, shared turn lane), off (offset of every lane from the line, right is +), wl wr (kerb to the left and right),
 pl pr (parking lane width), cls, name, oneway, bridge, layer, e (height above the land at every point of p), city (has pavements on its bridges)."""
from base import *
import re, networkx as nx
R = dict(motorway=0, motorway_link=1, trunk=2, trunk_link=2, primary=2, primary_link=2, secondary=3, secondary_link=3, tertiary=3, tertiary_link=3, residential=4, unclassified=4, living_street=4, service=5)
SPEED = [24.6, 15.6, 17.9, 15.6, 11.2, 5.5]
num = lambda s, d=None: (float(m.group()) if (m := re.search(r'[\d.]+', str(s or ''))) else d)

def usable(w):
    t = w['t']; h = t.get('highway')
    if h == 'construction' and t.get('name') == 'North Cruise Boulevard': t['highway'] = h = 'tertiary'          # finished since
    if h not in R or len(w['p']) < 2: return False
    if 'Fisher Island' in t.get('name', ''): return False
    if t.get('name') in ('Port Boulevard', 'East Port Boulevard') and h != 'service': return True
    if t.get('tunnel') == 'building_passage' and h != 'service' and cum(w['p'])[-1] < 35: return t.get('access') is None          # a street below a building
    if t.get('tunnel') in ('yes', 'building_passage', 'passage') or t.get('indoor') == 'yes' or num(t.get('layer'), 0) < 0 or t.get('area') == 'yes': return False
    if h == 'service' and not (t.get('service') == 'alley' or (t.get('name') and t.get('service') is None)): return False
    if h == 'service' and (t.get('access') in ('private', 'no', 'customers') or num(t.get('layer'), 0) != 0): return False
    if t.get('access') in ('private', 'no'):          # the gated islands are open in the game; Fisher Island and the container yards are not
        x, z = w['p'].mean(0); return h != 'service' and -2600 < x < 2100 and z < 700 and not (z > 250 + (x + 900) * .43 and x > -2300)
    return True

def cross_section(t):
    h = t['highway']; cls = R[h]; one = t.get('oneway') in ('yes', '1', '-1', 'true') or t.get('junction') == 'roundabout' or h.startswith('motorway'); n = num(t.get('lanes'))
    if one: f, b, c = int(n or {0: 3, 1: 1}.get(cls, 1)), 0, 0
    else:
        n = int(n or 2); f, b = num(t.get('lanes:forward')), num(t.get('lanes:backward')); c = int(num(t.get('lanes:both_ways'), 0))
        if f is None and b is None: c = c or (1 if n in (3, 5, 7) else 0); f = b = max(1, (n - c) // 2)
        else: f = int(f if f is not None else max(1, n - c - b)); b = int(b if b is not None else max(1, n - c - f))
    return max(1, int(f)), int(b), c, one

def clipped(w, box=BOX.buffer(-1.5, join_style='mitre')):
    """the pieces of a way inside the map; new ends get the id ('x', way, k)"""
    x0, z0, x1, z1 = box.bounds; p, n = w['p'], w['n']; ins = (p[:, 0] > x0) & (p[:, 0] < x1) & (p[:, 1] > z0) & (p[:, 1] < z1)
    if ins.all(): return [w]
    out, cur, ids = [], [], []
    def edge(a, b):
        ts = [t for ax, v in ((0, x0), (0, x1), (1, z0), (1, z1)) if abs(b[ax] - a[ax]) > 1e-9 and 0 < (t := (v - a[ax]) / (b[ax] - a[ax])) < 1]; return a + (b - a) * min(ts)
    for i in range(len(p)):
        if ins[i]:
            if not cur and i: cur, ids = [edge(p[i], p[i - 1])], [('x', w['id'], i)]
            cur.append(p[i]); ids.append(n[i])
        elif cur: cur.append(edge(p[i - 1], p[i])); ids.append(('x', w['id'], i)); out.append({**w, 'p': np.array(cur), 'n': ids}); cur, ids = [], []
    if len(cur) > 1: out.append({**w, 'p': np.array(cur), 'n': ids})
    return out
def build():
    W = [q for w in ways if usable(w) for q in clipped(w)]; use = {}
    for w in W:
        assert len(w['n']) == len(w['p'])
        for i, k in enumerate(w['n']): use[k] = use.get(k, 0) + (2 if i in (0, len(w['n']) - 1) else 1)
    P = {}; E = []
    for w in W:
        t = w['t']; p, n = w['p'], w['n']
        if t.get('oneway') == '-1': p, n = p[::-1], n[::-1]
        f, b, c, one = cross_section(t); cls = R[t['highway']]; i0 = 0
        for i in range(1, len(n)):
            if use[n[i]] < 2 and i < len(n) - 1: continue
            if i > i0:
                q = p[i0:i + 1]
                if cum(q)[-1] > .3:
                    P[n[i0]] = q[0]; P[n[i]] = q[-1]
                    E.append(dict(p=q, n=list(n[i0:i + 1]), f=f, b=b, c=c, one=one, cls=cls, hw=t['highway'], name=t.get('name') or t.get('ref') or '', bridge=t.get('bridge') not in (None, 'no'), layer=int(num(t.get('layer'), 1 if t.get('bridge') not in (None, 'no') else 0)), t=t, way=w['id']))
            i0 = i
    # join the pieces of one road that OSM splits for tags we do not use
    key = lambda e: (e['f'], e['b'], e['c'], e['one'], e['cls'], e['name'], e['bridge'], e['layer'], e['t'].get('turn:lanes'), e['t'].get('turn:lanes:forward'), e['t'].get('turn:lanes:backward'), e['t'].get('junction'), e['t'].get('placement'), e['t'].get('cycleway:right'), e['t'].get('piece'))
    inc = {}
    for i, e in enumerate(E): inc.setdefault(e['n'][0], []).append(i); inc.setdefault(e['n'][-1], []).append(i)
    for k in list(inc):
        l = inc[k]
        if len(l) != 2 or l[0] == l[1]: continue
        a, b = E[l[0]], E[l[1]]
        if key(a) != key(b): continue
        ia, ib = l
        if a['n'][-1] != k: a, b, ia, ib = b, a, ib, ia
        if a['n'][-1] != k or b['n'][0] != k: continue
        if a['n'][0] == b['n'][-1]: continue
        a['p'] = np.concatenate([a['p'], b['p'][1:]]); a['n'] = a['n'] + b['n'][1:]; b['dead'] = True; o = inc[b['n'][-1]]; o[o.index(ib)] = ia; inc[k] = []
    E = [e for e in E if 'dead' not in e]
    while True:          # alleys that lead nowhere are only surface
        deg = {}
        for e in E:
            for k in (e['n'][0], e['n'][-1]): deg[k] = deg.get(k, 0) + 1
        o = [e for e in E if not ((e['cls'] == 5 or e['bridge']) and not any(isinstance(k, tuple) for k in (e['n'][0], e['n'][-1])) and 1 in (deg[e['n'][0]], deg[e['n'][-1]]))]
        if len(o) == len(E): break
        E = o
    for e in E: e['n0'], e['n1'] = e['n'][0], e['n'][-1]; e['raw'] = e['p']; e['p'] = loop(smooth_line(e['p'], 7.)); e['L'] = cum(e['p'])[-1]
    return E, P

def widths(E):
    """kerb positions: what the mapped pavements and house fronts beside the road leave room for"""
    SW = [w for w in ways if w['t'].get('footway') == 'sidewalk' and len(w['p']) > 1]; seg = np.concatenate([np.stack([w['p'][:-1], w['p'][1:]], 1) for w in SW]); tsw = STRtree(shapely.linestrings(seg)); gsw = tsw.geometries; dsw = seg[:, 1] - seg[:, 0]; dsw /= np.maximum(np.hypot(*dsw.T), 1e-6)[:, None]
    bl = [a for a in areas(lambda t: 'building' in t and t['building'] not in ('roof', 'no') and num(t.get('min_height'), 0) < 3)]; tb = STRtree([p.exterior for a in bl for p in parts(a)])
    rs = np.concatenate([np.stack([e['p'][:-1], e['p'][1:]], 1) for e in E]); own = np.concatenate([np.full(len(e['p']) - 1, i) for i, e in enumerate(E)]); tr = STRtree(shapely.linestrings(rs))
    O, D, I, Sd = [], [], [], []
    for i, e in enumerate(E):
        L = e['L']; s = np.arange(min(14, L / 2), max(L - 13, L / 2 + .1), 9.); q = at(e['p'], s); u = at(e['p'], np.minimum(s + 1, L)) - at(e['p'], np.maximum(s - 1, 0)); u /= np.hypot(*u.T)[:, None]; n = np.c_[-u[:, 1], u[:, 0]]
        for sg in (1, -1): O.append(q); D.append(n * sg); I.append(np.full(len(q), i)); Sd.append(np.full(len(q), sg))
    O, D, I, Sd = map(np.concatenate, (O, D, I, Sd)); ray = shapely.linestrings(np.stack([O + D * .3, O + D * 26], 1)); o = shapely.points(O)
    def first(tree, ok=None):
        a, b = tree.query(ray, predicate='intersects'); k = np.ones(len(a), bool) if ok is None else ok(a, b); a, b = a[k], b[k]; d = shapely.distance(o[a], shapely.intersection(ray[a], tree.geometries[b])); r = np.full(len(O), np.nan); np.fmin.at(r, a, d); return r
    dS = first(tsw, lambda a, b: abs((D[a] * dsw[b]).sum(1)) < .35); dB = first(tb); dR = first(tr, lambda a, b: own[b] != I[a])
    med, byname = {}, {}
    for i, e in enumerate(E):
        for sg in (1, -1):
            k = (I == i) & (Sd == sg); s = dS[k]; s = np.where(dR[k] < s, np.nan, s); r = dR[k]
            med[i, sg] = (np.nanmedian(s) if np.isfinite(s).mean() > .3 else np.nan, np.nanpercentile(dB[k], 15) if np.isfinite(dB[k]).any() else 99, np.nanmedian(r) if np.isfinite(r).mean() > .5 else np.nan)
            if np.isfinite(med[i, sg][0]): byname.setdefault((e['name'], e['one'], e['f'] + e['b'] + e['c'], sg if e['one'] else 0), []).append((med[i, sg][0], e['L']))
    for i, e in enumerate(E):
        t = e['t']; cls = e['cls']; LW = num(t.get('lw')) if t.get('lw') else 3.6 if cls <= 1 else 3.05 if cls == 4 else 2.9 if cls == 5 else 3.3; n = e['f'] + e['b'] + e['c']
        if e['cls'] == 2 and e['hw'].startswith('trunk'): LW = 3.5
        if cls == 5 and not e['one']: LW = 2.7
        half = n * LW / 2; shift = 0.; m = re.match(r'(right_of|left_of|middle_of):(\d+)', t.get('placement', ''))
        if m and e['one']: k = int(m.group(2)); x = {'right_of': k, 'left_of': k - 1, 'middle_of': k - .5}[m.group(1)] * LW; shift = half - x     # the mapped line is x metres from the left edge of the lanes
        e['off'] = [-half + LW * (k + .5) + shift for k in range(n)]; e['lw'] = LW; kerb = {}
        for sg in (1, -1):
            sw, bd, rd = med[i, sg]; lanes = half + shift * sg; bike = 1.5 if (t.get('cycleway') == 'lane' or t.get('cycleway:right') == 'lane' or t.get('cycleway:both') == 'lane') and (sg == 1 or not e['one']) and cls >= 2 else 0; park = 0.
            dual = e['one'] and np.isfinite(rd) and rd < 24 and not np.isfinite(sw)
            if not np.isfinite(sw) and not dual and (l := byname.get((e['name'], e['one'], n, sg if e['one'] else 0))): sw = float(np.median([a for a, _ in l]))
            room = min(sw - 1.5 if np.isfinite(sw) else 99, bd - 1.6)
            if cls <= 1: extra = (1.2 if sg == -1 else 2.6) if cls == 0 else (.8 if sg == -1 else 1.6); bike = 0
            elif dual: extra = .5
            else:
                if cls >= 3 or (cls == 2 and not e['hw'].startswith('trunk')):
                    if e['hw'].endswith('link') or e['bridge'] or cls == 5: pass
                    elif np.isfinite(sw): park = 2.3 if room - lanes - bike > 1.9 else 0
                    elif cls == 4 and not e['one']: park = 2.1 if room - lanes > 3.2 and room < 40 else 0
                extra = .35 if cls < 5 else .1
            w = lanes + extra + bike + park
            if np.isfinite(sw) and cls >= 2 and .3 < room - w < 1.3: w = room - .25          # a little more width where the kerb is known to be further out
            e['pr' if sg == 1 else 'pl'] = park; e['br' if sg == 1 else 'bl'] = bike; kerb[sg] = max(lanes + (.1 if cls == 5 else .2), min(w, max(room + .9, lanes + .2)))
            if kerb[sg] < lanes + extra + bike + park - .8: e['pr' if sg == 1 else 'pl'] = 0
        if 'keys' in t:          # no kerbs, no parking bays: a paved shoulder on the highway, elsewhere the asphalt just ends
            ex = {2: 1.7, 3: .35}.get(cls, .15); lf = 1.1 if e['bridge'] else .5; kerb = {1: half + shift + (2.4 if e['bridge'] else ex), -1: half - shift + (lf if e['one'] else ex)}; e['pr'] = e['pl'] = e['br'] = e['bl'] = 0
        if e['name'] == 'Ocean Drive' and e['one'] and n == 1 and at(e['p'], [e['L'] / 2])[0][1] < 300:
            # one lane south beside the terraces, then the green two-way cycle track, then parked cars on the park side
            e['off'] = [1.95]; kerb = {1: max(kerb[1] - .1, 3.9), -1: 4.95}; e['pr'] = 0; e['pl'] = 2.2; e['br'] = 0; e['bl'] = 2.4; e['green'] = 1
        e['wr'], e['wl'] = kerb[1], kerb[-1]; e['sw'] = (med[i, -1][0], med[i, 1][0])

def spread(E):
    """the mapped lines of two carriageways sometimes lie closer together than their lanes are wide: both move outward by half of what is missing"""
    G = [LineString(e['p']) for e in E]; tr = STRtree(G); n = 0
    for i, e in enumerate(E):
        if not e['one'] or not 2 <= e['cls'] <= 4 or e['t'].get('junction') == 'roundabout' or e['L'] < 14: continue
        for j in tr.query(G[i].buffer(9), predicate='intersects'):
            o = E[j]
            if j <= i or not o['one'] or not 2 <= o['cls'] <= 4 or o['layer'] != e['layer'] or o['t'].get('junction') == 'roundabout' or o['L'] < 14: continue
            s = np.arange(1, e['L'] - 1, 3.); q = at(e['p'], s); u = at(e['p'], s + .5) - at(e['p'], s - .5); t = np.array([G[j].project(Point(a)) for a in q]); v = at(o['p'], t + .5) - at(o['p'], t - .5); r = at(o['p'], t) - q; u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]; v /= np.maximum(np.hypot(*v.T), 1e-6)[:, None]
            left = r[:, 0] * u[:, 1] - r[:, 1] * u[:, 0]; k = ((u * v).sum(1) < -.93) & (t > 1) & (t < o['L'] - 1) & (np.abs((r * u).sum(1)) < 1); need = (e['lw'] / 2 - e['off'][0]) + (o['lw'] / 2 - o['off'][0]) + .25 - left; k &= (left > 0) & (need > .2)
            if k.sum() < 3: continue
            m = min(float(np.percentile(need[k], 80)) / 2, 1.6); n += 1
            for a in (e, o): a['off'] = [x + m for x in a['off']]; a['wr'] += m; a['wl'] = max(a['wl'] - m, a['lw'] / 2 - a['off'][0] + .1)
            print('  apart by %.2f' % m, e['name'], o['name'], q[k][0].round().tolist())
    print('carriageways moved apart', n)

def clusters(E):
    """nodes that are really one junction (the four crossings of two divided roads) are joined"""
    deg = {}
    for e in E: deg[e['n0']] = deg.get(e['n0'], 0) + 1; deg[e['n1']] = deg.get(e['n1'], 0) + 1
    G = nx.Graph(); G.add_nodes_from(deg); P = {}
    for e in E: P[e['n0']] = e['p'][0]; P[e['n1']] = e['p'][-1]
    for i, e in enumerate(E):
        e['inner'] = False
        if e['L'] < 30 and 2 <= e['cls'] <= 4 and e['t'].get('junction') != 'roundabout' and deg[e['n0']] >= 3 and deg[e['n1']] >= 3 and not (e['bridge'] and e['L'] > 24): G.add_edge(e['n0'], e['n1'], i=i, L=e['L'])
    C, of = [], {}
    for comp in nx.connected_components(G):
        H = G.subgraph(comp).copy()
        while True:                      # never let a cluster grow over 45 m
            split = [c for c in nx.connected_components(H) if max(np.ptp([P[k][0] for k in c]), np.ptp([P[k][1] for k in c])) > 46]
            if not split: break
            a, b, _ = max(H.subgraph(split[0]).edges(data='L'), key=lambda x: x[2]); H.remove_edge(a, b)
        for c in nx.connected_components(H):
            for k in c: of[k] = len(C)
            C.append(dict(nodes=list(c), p=np.mean([P[k] for k in c], 0), deg=sum(deg[k] for k in c)))
    for e in E: e['c0'], e['c1'] = of[e['n0']], of[e['n1']]; e['inner'] = e['c0'] == e['c1'] and e['L'] < 46 and e['n0'] != e['n1']
    return C, P

# ---- heights
CENTRE = LineString(KEY['centre']); CHANNEL = 1010.          # metres along it
WATER_CLEAR = [('MacArthur', 11.5), ('Port Boulevard', 11.), ('I 395', 6.), ('Venetian', 2.2), ('Brickell Key', 3.5), ('Brickell Avenue', 6.5), ('Miami Avenue', 5.5), ('Flagler', 5.5), ('Southwest', 5.5), ('Northwest', 5.5), ('I 95', 15.), ('Overseas', 4.4), ('Rickenbacker', 2.6), ('', 1.6)]
def heights(E):
    """Height above the land by a linear program: stay low, keep clearances, slopes and bends within limits. Unknowns every ~12 m along every road that can leave the ground."""
    from scipy.optimize import linprog; from scipy.sparse import coo_matrix
    G = nx.Graph(); src = set()
    for i, e in enumerate(E):
        a, b = e['n0'], e['n1']
        if not G.has_edge(a, b) or G[a][b]['w'] > e['L']: G.add_edge(a, b, w=e['L'])
        if e['bridge'] or e['cls'] <= 1: src |= {a, b}
    d = nx.multi_source_dijkstra_path_length(G, src, cutoff=260, weight='w'); mob = [i for i, e in enumerate(E) if e['bridge'] or e['cls'] <= 1 or min(d.get(e['n0'], 999), d.get(e['n1'], 999)) < 230]
    vid, idx = {}, 0; nv = 0; S = {}; fixed = set()
    mob = [i for i in mob if E[i]['cls'] < 5]; ms = set(mob)          # (alleys stay on the ground)
    for i in mob:
        e = E[i]; m = max(1, int(np.ceil(e['L'] / 12))); ids = []
        for k in range(m + 1):
            if k in (0, m):
                nd = e['n0'] if k == 0 else e['n1']
                if nd not in vid: vid[nd] = nv; nv += 1
                ids.append(vid[nd])
            else: ids.append(nv); nv += 1
        s = np.linspace(0, e['L'], m + 1); S[i] = (np.array(ids), s, at(e['p'], s))
    for i, e in enumerate(E):
        if i not in ms:
            for nd in (e['n0'], e['n1']):
                if nd in vid: fixed.add(vid[nd])
    rows, cols, vals, rhs = [], [], [], []; cost = [0.] * nv; ub = [None] * nv; lb = [0.] * nv
    for v in fixed: ub[v] = 0.
    def var(c, u=None): cost.append(c); ub.append(u); lb.append(0.); return len(cost) - 1
    def le(terms, r):
        k = len(rhs); rhs.append(r)
        for v, a in terms: rows.append(k); cols.append(v); vals.append(a)
    shapely.prepare(LAND); COAST = LAND.boundary; shapely.prepare(COAST)
    for i in mob:
        ids, s, p = S[i]; e = E[i]; ds = s[1] - s[0]; g = .055 if e['cls'] <= 2 else .06; onland = shapely.contains_xy(LAND, p[:, 0], p[:, 1])
        for k in range(len(ids)):
            cost[ids[k]] += ds * (.0006 if e['bridge'] else .02)
        for a, b in zip(ids[:-1], ids[1:]):
            q = var(400.); t = var(.35); le([(a, 1), (b, -1), (q, -1)], g * ds); le([(b, 1), (a, -1), (q, -1)], g * ds); le([(a, 1), (b, -1), (t, -1)], 0); le([(b, 1), (a, -1), (t, -1)], 0)
        for a, b, c in zip(ids[:-2], ids[1:-1], ids[2:]):
            q = var(60.); k = ds * ds / 700.; le([(a, 1), (b, -2), (c, 1), (q, -1)], k); le([(a, -1), (b, 2), (c, -1), (q, -1)], k)
        if e['bridge']:                    # over water: room for boats
            want = next(v for n, v in WATER_CLEAR if n in e['name']); far = shapely.distance(COAST, shapely.points(p)) if want > 7 else None
            low = 'keys' in e['t']; clear_ = lambda k: 4.4 + 10.6 * np.exp(-((CENTRE.project(Point(p[k])) - CHANNEL) / 190) ** 2)          # (our long bridge: low over the shallows, 15 m over the one channel for boats)
            c = s; mid = [k for k in range(len(ids)) if not onland[k]]
            for k in mid:
                # full clearance only away from the banks, where the slope allows it
                q = var(4.); le([(ids[k], -1), (q, -1)], -(clear_(k) if low else want if far is None else min(want, 1.8 + .042 * far[k])))
            if not mid and e['L'] > 60 and e['cls'] <= 1:
                for k in range(1, len(ids) - 1): q = var(3.); le([(ids[k], -1), (q, -1)], -6.7)
    # junctions are flat: the first dozen metres of every street that meets another
    legs = {}
    for e in E: legs[e['c0']] = legs.get(e['c0'], 0) + (not e['inner']); legs[e['c1']] = legs.get(e['c1'], 0) + (not e['inner'])
    for i in mob:
        e = E[i]; ids, s, p = S[i]
        if e['cls'] < 2 or e['hw'].endswith('_link') and e['cls'] == 2: continue
        if e['inner']: pr = list(zip(ids[:-1], ids[1:]))
        else: pr = ([(ids[0], ids[1])] if legs[e['c0']] > 2 and len(ids) > 2 else []) + ([(ids[-1], ids[-2])] if legs[e['c1']] > 2 and len(ids) > 2 else [])
        for a, b in pr: q = var(14.); le([(a, 1), (b, -1), (q, -1)], .02); le([(b, 1), (a, -1), (q, -1)], .02)
    # smooth through nodes where one road simply goes on
    at_node = {}
    for i in mob:
        ids, s, p = S[i]; at_node.setdefault(E[i]['n0'], []).append((ids[1], s[1], i, p[1] - p[0])); at_node.setdefault(E[i]['n1'], []).append((ids[-2], s[1], i, p[-2] - p[-1]))
    for nd, l in at_node.items():
        for x in range(len(l)):
            for y in range(x):
                a, da, ia, ua = l[x]; c, dc, ic, uc = l[y]; cs = (ua @ uc) / (np.hypot(*ua) * np.hypot(*uc) + 1e-9)
                if cs < -.85: q = var(60.); k = max(da, dc, 6) / 700. * 2; le([(a, 1 / da), (vid[nd], -1 / da - 1 / dc), (c, 1 / dc), (q, -1)], k); le([(a, -1 / da), (vid[nd], 1 / da + 1 / dc), (c, -1 / dc), (q, -1)], k)
    # clearance where roads cross without meeting
    tree = STRtree([LineString(e['p']) for e in E]); lines = tree.geometries; pairs = 0
    from collections import Counter
    hop = {}
    for e in E:
        if e['L'] < 45 or e['name'] and e['bridge'] and e['L'] < 120: hop.setdefault(e['c0'], set()).add(e['c1']); hop.setdefault(e['c1'], set()).add(e['c0'])
    odd = Counter(); cross = set(); note = {}
    for i in mob:
        e = E[i]
        if not (e['bridge'] or e['layer'] > 0): continue
        band = lines[i].buffer(e['wr'] + 1)
        for j in tree.query(band, predicate='intersects'):
            o = E[j]
            if j == i or {e['n0'], e['n1']} & {o['n0'], o['n1']} or (o['layer'], o['bridge']) > (e['layer'], e['bridge']): continue
            if not lines[i].crosses(lines[j]):          # pieces of one road, or neighbours at a junction, are no crossing
                if {e['c0'], e['c1']} & {o['c0'], o['c1']} or hop.get(e['c0'], set()) & {o['c0'], o['c1']} or hop.get(e['c1'], set()) & {o['c0'], o['c1']}: continue
            if o['layer'] == e['layer'] and o['bridge'] == e['bridge']:
                if not lines[i].crosses(lines[j]): continue
                if i < j: odd[e['name'], o['name']] += 1
                if (e['cls'], i) > (o['cls'], j): continue
            cross.add((i, int(j))); ids, s, p = S[i]; d = shapely.distance(lines[j], shapely.points(p)); w = (o['wl'] + o['wr']) / 2 + 7
            near = [k for k in range(len(ids)) if d[k] < w] or [int(np.argmin(d))]
            for k in near:
                q = var(70.); terms = [(ids[k], -1), (q, -1)]
                if j in S:
                    u = lines[j].project(Point(p[k])) / S[j][1][1]; jj = min(int(u), len(S[j][0]) - 2); u -= jj; terms += [(S[j][0][jj], 1 - u), (S[j][0][jj + 1], u)]
                le(terms, -6.75); pairs += 1; note[q] = ('low', e['name'], o['name'], *p[k].round())
    # roads that lie side by side share one deck: the same height wherever their surfaces touch
    ties = 0; at_cross = {}          # edge -> (ends of the edge it crosses, where)
    for i, j in cross:
        if lines[i].crosses(lines[j]):
            q = np.array(lines[i].intersection(lines[j]).representative_point().coords[0])
            for a, b in ((i, j), (j, i)): at_cross.setdefault(a, []).append(({E[b]['n0'], E[b]['n1']}, q))
    for i in mob:
        e = E[i]; ids, s, p = S[i]; hw = (e['wl'] + e['wr']) / 2
        for j in tree.query(lines[i].buffer(hw + 13), predicate='intersects'):
            o = E[j]
            if j == i or j not in S or (i, j) in cross or (j, i) in cross: continue
            share = {e['n0'], e['n1']} & {o['n0'], o['n1']}
            if not share and (o['layer'], o['bridge']) != (e['layer'], e['bridge']) and max(e['cls'], o['cls']) > 1 and not ({e['c0'], e['c1']} & {o['c0'], o['c1']}): continue
            ido, so, po = S[j]; w = hw + (o['wl'] + o['wr']) / 2 + .6; d = shapely.distance(lines[j], shapely.points(p))
            if not share and not (e['bridge'] and o['bridge']) and max(e['cls'], o['cls']) > 1 and not ({e['c0'], e['c1']} & {o['c0'], o['c1']}): continue
            xs = [c for c in at_cross.get(i, []) if c[0] & {o['n0'], o['n1']}] + [c for c in at_cross.get(j, []) if c[0] & {e['n0'], e['n1']}]
            for k in range(len(ids)):
                if d[k] > w or any(np.hypot(*(p[k] - c[1])) < 50 for c in xs): continue
                u = lines[j].project(Point(p[k])) / so[1]; jj = min(int(u), len(ido) - 2); u -= jj
                if (u < .02 and jj == 0 or u > .98 and jj == len(ido) - 2) and not (share and d[k] < .1): continue          # beyond its end
                a = p[min(k + 1, len(p) - 1)] - p[max(k - 1, 0)]; b = po[jj + 1] - po[jj]; cs = abs(a @ b) / (np.hypot(*a) * np.hypot(*b) + 1e-9)
                if cs < .8: continue
                v = po[jj] + b * u - p[k]; sd = (e['wr'] if a[0] * v[1] - a[1] * v[0] > 0 else e['wl']) + (o['wr'] if b[0] * -v[1] + b[1] * v[0] > 0 else o['wl'])
                if d[k] > sd + .15: continue          # side by side, but not touching
                ties += 1; q = var(45.); le([(ids[k], 1), (ido[jj], u - 1), (ido[jj + 1], -u), (q, -1)], .01); le([(ids[k], -1), (ido[jj], 1 - u), (ido[jj + 1], u), (q, -1)], .01)
    print('ties', ties)
    n = len(cost); A = coo_matrix((vals, (rows, cols)), (len(rhs), n)).tocsr(); r = linprog(cost, A, rhs, bounds=list(zip(lb, ub)), method='highs'); print('heights:', r.message, 'unknowns', nv, 'rows', len(rhs), 'crossings', pairs, 'same-layer crossings', odd.most_common(12))
    miss = sorted(((round(float(r.x[v]), 2), *t) for v, t in note.items() if r.x[v] > .3), reverse=True); print('too low under a bridge:', len(miss), miss[:40])
    x = r.x[:nv]
    # what is left between decks that touch (up to a hand's breadth) is shared out
    link = []
    for i in mob:
        e = E[i]; ids, s, p = S[i]; hw = (e['wl'] + e['wr']) / 2
        for j in tree.query(lines[i].buffer(hw + 13), predicate='intersects'):
            if j == i or j not in S: continue
            o = E[j]; ido, so, po = S[j]; w = hw + (o['wl'] + o['wr']) / 2 + .8; d = shapely.distance(lines[j], shapely.points(p)); L = lines[j].length
            for k in np.flatnonzero(d < w):
                u = lines[j].project(Point(p[k]))
                if u < .5 or u > L - .5: continue
                u /= so[1]; jj = min(int(u), len(ido) - 2); u -= jj
                if abs((1 - u) * x[ido[jj]] + u * x[ido[jj + 1]] - x[ids[k]]) < 1.3: link.append((ids[k], ido[jj], ido[jj + 1], u))
    lk = np.array(link); a, b, c = lk[:, :3].astype(int).T; u = lk[:, 3]; hold = np.array(sorted(fixed), int); cnt = np.bincount(a, minlength=nv); al = np.concatenate([S[i][0][:-2] for i in mob if len(S[i][0]) > 2]); am = np.concatenate([S[i][0][1:-1] for i in mob if len(S[i][0]) > 2]); ar = np.concatenate([S[i][0][2:] for i in mob if len(S[i][0]) > 2])
    for _ in range(40):
        t = np.bincount(a, (1 - u) * x[b] + u * x[c], nv); x = np.where(cnt > 0, .5 * x + .5 * t / np.maximum(cnt, 1), x); x[am] += .12 * (x[al] - 2 * x[am] + x[ar]); x[hold] = 0
    print('touching decks still apart by', np.percentile(np.abs((1 - u) * x[b] + u * x[c] - x[a]), [50, 95, 99, 100]).round(3)); x[x < .012] = 0
    for i, e in enumerate(E):
        if i in S: ids, s, p = S[i]; c = cum(e['p']); s2 = np.unique(np.r_[c, s]) if x[ids].max() > 0 else c; e['p'] = at(e['p'], s2, c); e['e'] = np.interp(s2, s, x[ids])
        else: e['e'] = np.zeros(len(e['p']))
    sl = [(np.abs(np.diff(e['e'])) / np.maximum(np.diff(cum(e['p'])), .5)).max() for e in E if e['L'] > 6]; print('steepest', np.sort(sl)[-12:].round(3), 'highest', max(e['e'].max() for e in E))

if __name__ == '__main__':
    import time; t0 = time.time()
    E, P = build(); print('edges', len(E), 'km', sum(e['L'] for e in E) / 1000, round(time.time() - t0, 1)); widths(E); spread(E); print('widths', round(time.time() - t0, 1)); C, P = clusters(E); print('clusters', len(C), 'inner', sum(e['inner'] for e in E)); heights(E); print(round(time.time() - t0, 1))
    for n in ('Ocean Drive', 'Collins Avenue', 'Washington Avenue', 'Alton Road', 'Lincoln Road', '10th Street', 'Euclid Avenue', 'Brickell Avenue', 'Biscayne Boulevard', 'MacArthur Causeway', 'Northeast 1st Street'):
        l = sorted((e for e in E if e['name'] == n), key=lambda e: -e['L'])[:3]
        for e in l: print(n, e['f'], e['b'], e['c'], 'wl %.1f wr %.1f' % (e['wl'], e['wr']), 'park', e['pl'], e['pr'], 'sw', np.round(e['sw'], 1), 'L', round(e['L']), 'e', e['e'].max().round(1))
    save('roads', dict(E=E, C=C, P=P))
