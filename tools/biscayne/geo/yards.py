"""What lies beside the streets and is not mapped: car parks laid out in bays with kerbed islands, and the grounds of the villas on the islands (paved drives, garden walls with gates, pools, landings).
Called by regions.py; result: work/yards.pkl  { rows, isl, sep, isl_pts, sep_pts, drive, walls, gates, pools, docks, palms }
 rows: bays side by side  x z (outer corner of the first, at the aisle)  ux uz (along the row)  nx nz (into the bay)  n (how many)"""
from base import *
W_, D_, HALF = 2.6, 5.3, 3.05           # a bay, and half an aisle
ISLES = ('star_island', 'palm_island', 'venetian', 'sunset_isles')
def boxes(o, u, n, i, w=W_, d=D_, a=0., b=0.):
    """bays number i of a row that begins at o: a, b = how much is left free at the sides and in front"""
    i = np.asarray(i, float)[:, None]; q = [o + u * (i * w + a) + n * b, o + u * (i * w + w - a) + n * b, o + u * (i * w + w - a) + n * d, o + u * (i * w + a) + n * d]; return shapely.polygons(np.stack(q, 1))
def car_parks(road, svc, lots, blds, lines):
    """bays along the mapped aisles; where none are mapped, rows of our own"""
    ais = [w for w in ways if w['t'].get('service') == 'parking_aisle' and len(w['p']) > 1]; ground = polys(unary_union([lots.buffer(.02), svc])); lane = shapely.multilinestrings([LineString(q[:, :2]) for q, c, *_ in lines]).buffer(1.9, quad_segs=2); rows, isl, pts, taken = [], [], [], []; tot = 0
    aline = [LineString(smooth_line(w['p'], 4)) for w in ais]; allais = polys(unary_union([l.buffer(HALF - .25, quad_segs=3) for l in aline])); room = polys(lots.difference(unary_union([blds.buffer(1., join_style='mitre'), lane, road.buffer(.35), allais]))); at_ = STRtree(aline)
    def keep(o, u, n, ok):
        """runs of good bays; the ends of long rows and every so many bays are islands"""
        nonlocal tot
        i = 0
        while i < len(ok):
            if not ok[i]: i += 1; continue
            j = i
            while j < len(ok) and ok[j]: j += 1
            m = j - i
            if m >= 3:
                cut_ = {i, j - 1} if m >= 9 else set()
                if m >= 24: k = int(np.ceil((m - 1) / 13)); cut_ |= {i + int(round((m - 1) * t / k)) for t in range(1, k)}
                for c in sorted(cut_): a, b, f, e = o + u * (c * W_ + .22), o + u * (c * W_ + W_ - .22), .35, D_ + .02; isl.append(Polygon([a + n * (f + .55), a + u * .55 + n * f, b - u * .55 + n * f, b + n * (f + .55), b + n * e, a + n * e])); pts.append(o + u * (c + .5) * W_ + n * 2.9)
                s = i
                for c in sorted(cut_) + [j]:
                    if c > s: rows.append((*(o + u * s * W_), *u, *n, c - s)); tot += c - s
                    s = c + 1
            i = j
    def fits(region, o, u, n, k): return shapely.contains(region, boxes(o, u, n, np.arange(k), a=.03, b=.06))
    lp = parts(room); shapely.prepare(room); free = STRtree([]); 
    def clash(b):
        """bays that lie on others laid before"""
        out = np.zeros(len(b), bool)
        if taken: t = STRtree(np.concatenate(taken)); q, j = t.query(b, predicate='intersects'); g = shapely.area(shapely.intersection(b[q], t.geometries[j])) > .05; out[q[g]] = True
        return out
    for l in sorted(aline, key=lambda l: -l.length):
        p = shapely.get_coordinates(l.simplify(.45))
        for a, b in zip(p[:-1], p[1:]):
            L = np.hypot(*(b - a)); k = int(L // W_)
            if k < 2: continue
            u = (b - a) / L; o = a + u * (L - k * W_) / 2
            for sg in (1, -1):
                n = np.array([-u[1], u[0]]) * sg; ok = fits(room, o + n * HALF, u, n, k)
                if not ok.any(): continue
                bx_ = boxes(o + n * HALF, u, n, np.arange(k), a=.03, b=.06); ok &= ~clash(bx_); taken.append(bx_[ok]) if ok.any() else None; keep(o + n * HALF, u, n, ok)
    n1 = tot; used = unary_union([polys(unary_union(np.concatenate(taken))).buffer(.05)] + [allais.buffer(.2)]); rest = polys(room.difference(used)); drv = polys(unary_union([ground, road.buffer(.6)])); shapely.prepare(drv); done = 0
    for p in parts(polys(rest.buffer(-1.2).buffer(1.2))):
        if p.area < 130: continue
        near = drv.intersection(p.buffer(9)).difference(used.difference(allais.buffer(.3))); shapely.prepare(near); e = shapely.oriented_envelope(p); q = shapely.get_coordinates(e)[:4]; best = (0, None); c_ = shapely.get_coordinates(p.simplify(.6).exterior); ed = np.diff(c_, axis=0); ed = ed[np.argsort(-np.hypot(*ed.T))[:3]]; dirs = []
        for d_ in (q[1] - q[0], *ed):          # along the yard, or along one of its long sides; both ways round
            for d_ in (d_, np.array([-d_[1], d_[0]])):
                d_ = d_ / max(np.hypot(*d_), 1e-6)
                if all(abs(d_ @ x) < .998 for x in dirs): dirs.append(d_)
        q = c_
        for u in dirs:
            n = np.array([-u[1], u[0]]); s, t = q @ u, q @ n; L, H = np.ptp(s), np.ptp(t); k = int(L // W_)
            if k < 2 or H < D_: continue
            base = u * s.min() + n * t.min(); mod = 2 * D_ + 2 * HALF
            for off in np.arange(-HALF * 2, D_ + .1, .7):
                sets, cnt = [], 0
                for r in range(-1, int(H // mod) + 2):
                    y = off + r * mod          # rows: [y, y + D) look up to the aisle at y + D, [y + D + aisle ...) look down
                    for yy, m in ((y + D_, -1), (y + D_ + 2 * HALF, 1)):
                        if yy < -.5 or yy > H + .5: continue
                        o, nn = base + n * yy + u * (L - k * W_) / 2, n * m; b = boxes(o, u, nn, np.arange(k), a=.03, b=.06); ok = shapely.contains(p, b); 
                        if not ok.any(): continue
                        ok &= shapely.contains(near, boxes(o, u, -nn, np.arange(k), d=4.6, a=.1, b=.05))
                        if ok.any(): sets.append((o, nn, ok, b)); cnt += ok.sum()
                if cnt > best[0]: best = (cnt, (u, sets))
        if best[1] is None: continue
        u, sets = best[1]; done += 1
        for o, nn, ok, b in sets: ok = ok & ~clash(b); taken.append(b[ok]) if ok.any() else None; keep(o, u, nn, ok)
    print('car parks: bays along aisles', n1, 'others', tot - n1, 'in', done, 'yards, rows', len(rows), 'islands', len(isl))
    # an aisle beside a street: the ground between the two is a kerbed strip with palms
    al = [l for l in aline if l.distance(road) < 9]; close = polys(unary_union([l.buffer(HALF + .1, quad_segs=3) for l in al])); own = polys(unary_union([LineString(smooth_line(w['p'], 4)).buffer(3.4, quad_segs=2) for w in ways if w['t'].get('highway') == 'service' and w['t'].get('service') != 'parking_aisle' and len(w['p']) > 1]))
    zeb = unary_union([LineString(w['p']).buffer(2.2) for w in ways if w['t'].get('footway') == 'crossing' and len(w['p']) > 1])
    # (the mouth of an aisle, where its line runs on to the street, stays open)
    mouths = unary_union([Point(p).buffer(7.5) for l in al for p in (l.coords[0], l.coords[-1]) if road.distance(Point(p)) < 3.5] + [Point(0, 0).buffer(.1)])
    g = polys(svc.intersection(unary_union([l.buffer(11) for l in al])).difference(unary_union([close, road.buffer(.12), lane, own, zeb, mouths, lots.buffer(.3)]))); g = polys(g.buffer(-.75).buffer(.72)); sep = [polys(p.simplify(.1)) for p in parts(g) if p.area > 14]; sp = []
    for p in sep:
        q = shapely.get_coordinates(shapely.oriented_envelope(p))[:4]; d = q[1] - q[0] if np.hypot(*(q[1] - q[0])) > np.hypot(*(q[2] - q[1])) else q[2] - q[1]; L = np.hypot(*d); d = d / L; c = np.array(p.centroid.coords[0])
        for s in np.arange(-L / 2 + 3.5, L / 2 - 3, 12.5):
            cut_ = LineString([c + d * s - np.array([-d[1], d[0]]) * 12, c + d * s + np.array([-d[1], d[0]]) * 12]).intersection(p)
            if cut_.length > 1.7: sp.append(cut_.interpolate(.5, normalized=True).coords[0])
    print('strips between street and aisle', len(sep), round(sum(p.area for p in sep)), 'm2')
    return rows, isl, pts, sep, sp
def grounds(road, svc, blds, land):
    """the islands of the rich: every villa gets a paved drive, a wall or a hedge to the street with gate posts, a pool and a landing"""
    from zones import ZONES
    D = load('roads'); E = D['E']; Z = polys(unary_union([ZONES[k] for k in ISLES])); shapely.prepare(Z); shapely.prepare(road); rnd = np.random.default_rng(31)
    V = [p for p in parts(blds) if p.area > 120 and Z.contains(p.centroid)]; vt = STRtree(V); allb = STRtree(parts(blds)); st = [(i, LineString(e['p'][:, :2])) for i, e in enumerate(E) if e['cls'] in (3, 4) and e['e'].max() < .05 and not e['inner'] and Z.contains(Point(at(e['p'][:, :2], [cum(e['p'])[-1] / 2])[0]))]; sl = STRtree([l for _, l in st]); redge = shapely.get_parts(shapely.get_rings(shapely.get_parts(polys(road.intersection(Z.buffer(30)))))); rt = STRtree(redge)
    if not len(redge) or not st: return Polygon(), [], [], [], [], [], []          # (only the south is built)
    pools0 = polys(unary_union([a for a in areas(lambda t: t.get('leisure') == 'swimming_pool') if Z.contains(a.centroid)] + areas(lambda t: t.get('leisure') == 'pitch'))); has = svc.intersection(Z.buffer(10)); drives = []; hasn = 0
    for k, v in enumerate(V):
        c = np.array(v.centroid.coords[0]); r = redge[rt.nearest(v)]; ln = shapely.shortest_line(v, r); a, b = np.array(ln.coords); d = ln.length
        if not 3.5 < d < 55 or len(allb.query(LineString([a + (b - a) * .03, b]), predicate='crosses')): continue
        if has.distance(v) < 6 or has.intersects(ln.buffer(4)): hasn += 1; continue
        m = 0.
        u = (b - a) / d; t = np.array([-u[1], u[0]]) * (1 if rnd.random() < .5 else -1); q = v.exterior; best = None          # the drive runs past the front door: a little to one side of the shortest way
        for off in (4., 2.5, 0, -2.5, -4.):
            l = LineString([b + u * .6 + t * off, a - u * 1.2 + t * off]); g = l.buffer(1.85, cap_style='flat')
            if pools0.distance(g) < 1 or road.intersection(g).area > 6 or sum(x.intersection(g).area for x in parts(blds)[:0]) > 1: continue
            if len(allb.query(g.difference(v.buffer(.3)), predicate='intersects')) > 1: continue
            best = g; break
        if best is None: continue
        s = min(d * .5, 5.); f = Point(*(a + u * s)).buffer(min(4.6, d * .42), quad_segs=5) if d > 12 else Polygon(); drives.append(polys(unary_union([best, f])))
    dr = polys(unary_union(drives)).difference(road).difference(blds.buffer(.2)).intersection(land.buffer(-1.5)); dr = polys(unary_union([p for p in parts(dr) if p.area > 14 and p.distance(road) < .6]))
    allsv = polys(unary_union([dr, svc])); shapely.prepare(allsv); shore = LAND.boundary
    # the street front of every villa: a wall, rails between posts, or a hedge
    walls, gates, palms, hedges = [], [], [], []; inl = land.buffer(-1.6); shapely.prepare(inl); nb = blds.buffer(1.1); shapely.prepare(nb); rb = road.buffer(2.4); shapely.prepare(rb); sb = allsv.buffer(.55); shapely.prepare(sb); ped = polys(unary_union([LineString(w['p']).buffer(1.9) for w in ways if w['t'].get('highway') in ('footway', 'path', 'cycleway') and len(w['p']) > 1 and Z.intersects(LineString(w['p']))])); shapely.prepare(ped); pb = pools0.buffer(.6); shapely.prepare(pb)
    for i, l in st:
        e = E[i]; L = l.length
        if L < 8: continue
        s = np.arange(.5, L, 1.); q = at(e['p'][:, :2], s); u = at(e['p'][:, :2], np.minimum(s + .5, L)) - at(e['p'][:, :2], np.maximum(s - .5, 0)); u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]
        for sg, wd in ((1, e['wr']), (-1, e['wl'])):
            n = np.c_[-u[:, 1], u[:, 0]] * sg; p = q + n * (wd + 3.5); ok = shapely.contains_xy(inl, *p.T) & ~shapely.contains_xy(rb, *p.T) & ~shapely.contains_xy(nb, *p.T) & ~shapely.contains_xy(ped, *p.T) & ~shapely.contains_xy(pb, *p.T); open_ = shapely.contains_xy(sb, *p.T); g = shapely.points(p + n * 7); j, dist = vt.query_nearest(g, return_distance=True, all_matches=False); own = np.full(len(p), -1); own[j[0]] = np.where(dist < 52, j[1], -1); own[~ok] = -1
            k = np.flatnonzero(own >= 0)
            if len(k): cr = shapely.linestrings(np.stack([p[k], shapely.get_coordinates(shapely.centroid(np.array(V)[own[k]]))], 1)); own[k[shapely.intersects(road, cr)]] = -1
            # palms in the grass strip before the wall, evenly spaced, both sides
            for a in np.arange(4.5 + (7.2 if sg < 0 else 0), L - 4, 14.4): x = at(q + n * (wd + 1.55), [a], s)[0]; palms.append((*x, i))
            a = 0
            while a < len(p):
                if own[a] < 0 or open_[a]: a += 1; continue
                b = a
                while b + 1 < len(p) and own[b + 1] == own[a] and not open_[b + 1]: b += 1
                if b - a >= 2:
                    v = int(own[a]); h = np.sin(v * 12.9898 + 4.1) * 43758.5453 % 1; kind = 0 if h < .5 else 1 if h < .74 else 2; c = p[a:b + 1]; c = shapely.get_coordinates(LineString(c).simplify(.12))
                    if kind == 2: hedges.append(c)
                    else: walls.append((c, kind, v))
                    for x, y in ((a - 1, a), (b + 1, b)):          # posts of the gate where a drive goes through
                        if 0 <= x < len(p) and open_[x] and kind < 2: gates.append((*p[y], *(u[y] if x > y else -u[y]), *n[y], kind, v))
                a = b + 1
    # pools and landings on the water side
    pools, docks = [], []; pl = polys(unary_union([pools0.buffer(1)])); block = [pl, allsv.buffer(1.5), road.buffer(4), blds.buffer(2.2)]; block = polys(unary_union(block)); shapely.prepare(block); pier = unary_union([LineString(w['p']) for w in ways if w['t'].get('man_made') == 'pier'])
    for k, v in enumerate(V):
        ln = shapely.shortest_line(v, shore); d = ln.length
        if not 5 < d < 60: continue
        a, b = np.array(ln.coords); u = (b - a) / d; t = np.array([-u[1], u[0]])
        if pools0.distance(v) > 14 and d > 10.5:
            for o in (0, 4, -4, 8, -8):
                w2, h2 = (2.2, 5.) if v.area > 220 else (1.8, 3.8); c = a + u * (3.4 + w2) + t * o; q = Polygon([c + t * h2 * i + u * w2 * j for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
                if not block.intersects(q) and inl.contains(q.buffer(1.)) and all(q.distance(r) > 6 for r in pools): pools.append(q); break
        if d < 45 and (docks == [] or min(np.hypot(*(b - x[0])) for x in docks) > 17) and pier.distance(Point(b)) > 14 and not shapely.intersects(road, LineString([a + u * .2, b])) and road.distance(Point(b)) > 14: docks.append((b, u, 7. + 4 * ((k * 7) % 3) / 2))
    print('grounds: villas', len(V), 'drives', len(drives), 'had one', hasn, 'walls', len(walls), 'gate posts', len(gates), 'hedges', len(hedges), 'pools', len(pools), 'landings', len(docks), 'palms', len(palms)); return dr, walls, gates, hedges, palms, pools, docks
def make(road, svc, lots, blds, land, lines):
    rows, isl, pts, sep, sp = car_parks(road, svc, lots, blds, lines); dr, walls, gates, hedges, palms, pools, docks = grounds(road, svc, blds, land)
    from zones import ZONES
    Z = polys(unary_union([ZONES[k] for k in ISLES])); own = polys(svc.intersection(Z).difference(polys(unary_union([LineString(q[:, :2]).buffer(3.2, quad_segs=2) for q, c, *_ in lines if c >= 5]))))          # (mapped drives of the islands are paved too, alleys stay asphalt)
    svc = polys(unary_union([svc, dr])); land_ = []
    for b, u, L in docks: t = np.array([-u[1], u[0]]); a = b - u * .6; e = b + u * L; land_.append(unary_union([LineString([a, e]).buffer(.9, cap_style='flat'), LineString([e - t * 4.6, e + t * 4.6]).buffer(1., cap_style='flat')]))
    save('yards', dict(rows=np.array(rows), isl=polys(unary_union(isl)), sep=polys(unary_union(sep)), isl_pts=np.array(pts), sep_pts=np.array(sp).reshape(-1, 2), drive=polys(unary_union([own, dr])), walls=walls, gates=gates, hedges=hedges, palms=palms, pools=pools, docks=land_)); return svc
if __name__ == '__main__':
    import time; t = time.time(); R = load('regions'); make(R['road'], R['svc'], R['lots'], R['blds'], R['land'], load('lines')); print(round(time.time() - t, 1), 's')
