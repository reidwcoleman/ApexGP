"""Builds the city round the course: python city.py -> assets-src/venice/build/city.npz (then light.cpp bakes it, pack.py ships it)."""
import math, os, random, sys, time, json
import numpy as np, cv2, shapely, mapbox_earcut as earcut
from shapely.geometry import LineString, Polygon, Point, box as sbox
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import course, route, facade as fa, atlas as atl
from mesh import Mesh, Frame, fquad, box, tube, lathe, M
BUILD = os.path.join(route.osm.HERE, '../../assets-src/venice/build'); os.makedirs(BUILD, exist_ok=True)
TUN = [(714.5, 732.5, 2.95), (967.3, 976.3, 5.3)]; A = atl.meta(); m = Mesh(); T0 = time.time()
C, W, KEEP, GEO, SIDE = course.write(); P, NR, HD, S = C['p'], C['nrm'], C['h'], C['S']; LINE = LineString(P); LOW = LineString(P[112:])
def log(*a): print(f'{time.time() - T0:5.1f}s', *a, flush=True)
def at(s, d=0): i = min(len(P) - 2, max(0, int(s * 2))); t = s * 2 - i; q = P[i] * (1 - t) + P[i + 1] * t; n = NR[i] * (1 - t) + NR[i + 1] * t; return (q[0] + n[0] * d, q[1] + n[1] * d)
def zb(s): return float(C['base'][min(len(S) - 1, max(0, int(s / course.DS)))]) if s > 57 else 0.
def tri2(poly):
    """triangles over a polygon with holes"""
    rings = [np.array(poly.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in poly.interiors]; v = np.vstack(rings)[:, :2]; t = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; cr = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); t[cr < 0] = t[cr < 0][:, ::-1]; return v, t[np.abs(cr) > 1e-6]
polys = lambda g: [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > .02]
def ccw(q): return shapely.geometry.polygon.orient(q, 1.)
# ---------------------------------------------------------------- the houses
corr = {i: LineString(P[int(a * 2):int(b * 2) + 1]).buffer(course.HALF + .06, cap_style=2) for i, (a, b, _) in enumerate(TUN)}
SPECIAL = {138800932, 410344923, 138803888, 206333242, 138803915}      # built by hand (sights.py)
houses = []
for b in C['d']['buildings']:
    q = b['poly']; dl = q.distance(LINE)
    if dl > 330 or q.area < 6: continue
    t = b['t']; name = t.get('name', ''); c = q.representative_point()
    if 250 < c.x < 266 and -442 < c.y < -425 or 236 < c.x < 252 and -445 < c.y < -428: continue            # the bell tower and its loggia
    if t.get('height') == '0.2': continue
    houses.append(dict(poly=q, t=t, d=dl, id=b['id'], name=name))
for h in houses:
    if h['id'] == 410344943: q = LINE.intersection(h['poly']); log('clock tower from', [round(LINE.project(Point(c)), 1) for c in (q.coords if q.geom_type == 'LineString' else [])][::max(1, len(q.coords) - 1)])
log('houses', len(houses), 'near', sum(h['d'] < 30 for h in houses))
HT = {}
for h in houses:
    r = random.Random(h['id']); t = h['t']; H = None
    try: H = float(str(t.get('height', '')).split()[0].replace(',', '.'))
    except Exception: pass
    if H is None and t.get('building:levels'):
        try: H = float(t['building:levels']) * 3.15 + 1.2
        except Exception: pass
    c = h['poly'].centroid; H = H if H and H > 3 else r.gauss(12.6, 1.7); H = min(max(H, 6.5), 30 if h['name'] else 17.5)
    if h['poly'].distance(LineString(P[:112])) < 1.7: H = 11.0 if h['poly'].distance(LineString(P[86:112])) > 1.7 else 10.95
    elif h['poly'].distance(LineString(P[:100])) < 14: H = min(H, r.uniform(9.5, 12.5))
    if h['id'] == 410344943: H = 17.5
    h['H'] = H
# what can be seen from the bike
R = route.R; mask = np.zeros((route.H, route.W), np.uint8); route.raster([h['poly'] for h in houses], mask, 1); route.raster([LineString(P[112:]).buffer(1.35)], mask, 0)
lab = np.full((route.H, route.W), -1, np.int32); edges = []
def cut(h):
    q = h['poly']; h['tun'] = [i for i in corr if q.intersection(corr[i]).area > 1]; k = LineString(P[112:]).buffer(course.HALF, cap_style=2); full = q; q = q.difference(k) if q.intersects(k) else q
    h['cut'] = [ccw(g.simplify(.1)) for g in polys(q) if g.area > 3]; h['full'] = full
for i, h in enumerate(houses):
    cut(h)
    for j, g in enumerate(h['cut']):
        a = list(g.exterior.coords)
        for u, v in zip(a, a[1:]):
            edges.append((i, j, u, v)); cv2.line(lab, *[tuple(int(round(x)) for x in route.px(p)) for p in (u, v)], len(edges) - 1, 2)
seen = np.full(len(edges), 1e9)
def look(eyes, far, n):
    an = np.linspace(0, 2 * np.pi, n, endpoint=False); dx, dy = np.cos(an), np.sin(an); x = np.repeat(eyes[:, 0], n); y = np.repeat(eyes[:, 1], n); dx = np.tile(dx, len(eyes)); dy = np.tile(dy, len(eyes)); live = np.arange(len(x)); d = 0
    while d < far and len(live):
        d += .2; ix = ((x[live] + dx[live] * d - route.X0) / R).astype(int); iy = ((y[live] + dy[live] * d - route.Y0) / R).astype(int); ok = (ix > 1) & (iy > 1) & (ix < route.W - 2) & (iy < route.H - 2); live, ix, iy = live[ok], ix[ok], iy[ok]; hit = mask[iy, ix] > 0
        for ox, oy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)): l = lab[iy[hit] + oy, ix[hit] + ox]; g = l >= 0; np.minimum.at(seen, l[g], d)
        live = live[~hit]
look(P[114:2100:3], 55, 360); look(P[868:900:6], 330, 1440); look(P[1960:2150:10], 300, 1440); log('walls', len(edges), 'seen', (seen < 1e8).sum())
near = np.array([LOW.distance(LineString([u, v])) for _, _, u, v in edges]); start = LineString(P[:112]); FR = []; comm = [(100, 400), (476, 545), (855, 968)]
def is_comm(mid): s = LINE.project(Point(mid)); return any(a < s < b for a, b in comm) and LINE.distance(Point(mid)) < 9
def roof(polyg, H, r, det):
    """hipped tile roof with an overhanging eave, drawn in from the edges a ring at a time"""
    over = .38; sl = r.uniform(.34, .42); lv = [0]; q0 = polyg.buffer(over, join_style=2, mitre_limit=2.); g = q0
    if q0.geom_type != 'Polygon': q0 = max(q0.geoms, key=lambda a: a.area); g = q0
    q0 = Polygon(q0.exterior)
    ring = np.array(q0.exterior.coords); eA, eB = ring[:-1], ring[1:]; eD = eB - eA; eL = np.maximum(np.hypot(*eD.T), 1e-6); eD /= eL[:, None]; tint = (*[int(v * r.uniform(.86, 1.05)) for v in (232, 226, 220)], 0); step = 1.35 if det else 2.6; d = 0; cur = q0; zt = H + .05
    inner = [Polygon(i) for i in polyg.interiors if Polygon(i).area > 3]
    while True:
        nx = q0.buffer(-(d + step), join_style=2, mitre_limit=2.); flat = d > 6.5
        if nx.area < .4 or flat: nx = None
        band = cur if nx is None else cur.difference(nx)
        if inner: band = band.difference(unary_union(inner))
        for b in polys(band):
            v, t = tri2(b); pts = v; de = np.abs((pts[:, None, 0] - eA[None, :, 0]) * eD[None, :, 1] - (pts[:, None, 1] - eA[None, :, 1]) * eD[None, :, 0]); al = (pts[:, None, 0] - eA[None, :, 0]) * eD[None, :, 0] + (pts[:, None, 1] - eA[None, :, 1]) * eD[None, :, 1]; out = np.maximum(np.maximum(-al, al - eL[None]), 0); dist = np.hypot(de, out).min(1); dist = np.minimum(dist, d if flat or (nx is None and False) else 99)
            for a, bb, c in t:
                cc = (pts[a] + pts[bb] + pts[c]) / 3; q = np.abs((cc[0] - eA[:, 0]) * eD[:, 1] - (cc[1] - eA[:, 1]) * eD[:, 0]); o = (cc[0] - eA[:, 0]) * eD[:, 0] + (cc[1] - eA[:, 1]) * eD[:, 1]; k = int(np.argmin(np.hypot(q, np.maximum(np.maximum(-o, o - eL), 0)))); ps = [(pts[i][0], pts[i][1], zt + sl * dist[i]) for i in (a, bb, c)]
                e1, e2 = np.subtract(ps[1], ps[0]), np.subtract(ps[2], ps[0]); n = np.cross(e1, e2); n = tuple(n / (np.linalg.norm(n) or 1)); uv = [((p[0] - eA[k][0]) * eD[k][0] + (p[1] - eA[k][1]) * eD[k][1], ((p[0] - eA[k][0]) * -eD[k][1] + (p[1] - eA[k][1]) * eD[k][0]) * 1.07) for p in ps]
                m.add(ps, n, uv, 'roof', tint, [(0, 1, 2)])
        if nx is None: break
        d += step; cur = nx
    for a, b in zip(eA, eB): f = Frame(a, b); m.quad(f.P(0, zt - .07), f.P(f.L, zt - .07), f.P(f.L, zt), f.P(0, zt), 'roof', tint, [(0, 0), (f.L, 0), (f.L, .07), (0, .07)]); m.quad(f.P(f.L, zt - .07, 0), f.P(0, zt - .07, 0), f.P(0, zt - .02, -over - .1), f.P(f.L, zt - .02, -over - .1), 'gate', (190, 170, 150, 0))
    # chimneys, aerials, a terrace on stilts
    n = max(1, int(polyg.area / 60)) if det else (1 if r.random() < .6 else 0); x0, y0, x1, y1 = polyg.bounds
    for _ in range(n):
        for _ in range(8):
            x, y = r.uniform(x0, x1), r.uniform(y0, y1); dd = polyg.exterior.distance(Point(x, y))
            if polyg.contains(Point(x, y)) and dd > .5 and start.distance(Point(x, y)) > 2.6: break
        else: continue
        z = zt + min(dd + over, 6.5) * sl - .4; hh = r.uniform(1.6, 2.9); w = r.uniform(.28, .42); f = Frame((x - w, y - w), (x + w, y - w), z); br = r.random() < .5; mt, tt = ('brick', (255, 240, 230, .3)) if br else ('plaster', (*r.choice(fa.PAL), .5)); [box(m, Frame(a, b, z), 0, 2 * w, 0, hh, 0, 0, mt, tt, 'F') for a, b in (((x - w, y - w), (x + w, y - w)), ((x + w, y - w), (x + w, y + w)), ((x + w, y + w), (x - w, y + w)), ((x - w, y + w), (x - w, y - w)))]
        lathe(m, (x, y, z + hh), [(w * 1.1, 0), (w * 2.1, .75), (w * 2.1, .85), (w * 1.5, .98), (0, 1.12)], mt, tt, 10)
    if polyg.area > 62 and r.random() < (.50 if det else .22) and start.distance(polyg) < 150:
        q = polyg.buffer(-2.4); q = q.representative_point() if q.area > .5 else None
        if q is not None and start.distance(q) > 4.2: k = int(np.argmax(eL)); ALT.append((q.x, q.y, zt + min(polyg.exterior.distance(q) + over, 6.5) * sl + .75, math.atan2(eD[k][1], eD[k][0])))
    if det and r.random() < .5:
        x, y = polyg.representative_point().coords[0]
        if start.distance(Point(x, y)) > 2: z = zt + 1; tube(m, (x, y, z), (x, y, z + 2.8), .02, 'iron', (120, 120, 120), 5); [tube(m, (x - .5 + .06 * k, y, z + 2.2 + k * .12), (x + .5 - .06 * k, y, z + 2.2 + k * .12), .008, 'iron', (150, 150, 150), 4) for k in range(5)]
nf = [0, 0, 0]; ei = 0; ALT = []
for i, h in enumerate(houses):
    r = random.Random(h['id'] * 7 + 1); H = h['H']; mids = [edges[k] for k in range(ei, ei + sum(len(g.exterior.coords) - 1 for g in h['cut']))]; anyseen = False; ids = range(ei, ei + len(mids)); ei += len(mids); grand = h['poly'].area > 380 and r.random() < .55; st = fa.style(r, H, False, grand)
    if h['id'] in SPECIAL: continue
    dstart = h['poly'].distance(start); vis = [k for k in ids if seen[k] < 1e8]
    for k in ids:
        _, _, u, v = edges[k]; mid = ((u[0] + v[0]) / 2, (u[1] + v[1]) / 2); L = math.dist(u, v); intun = any(corr[q].buffer(.25).contains(Point(mid)) for q in h['tun'])
        if intun:
            for q in h['tun']:
                if corr[q].buffer(.25).contains(Point(mid)): fa.front(m, u, v, TUN[q][2], dict(st, peel=.7), r, 0, .07, A, blind=True); break
            continue
        if seen[k] < 1e8 or dstart < 22 or near[k] < 3.4:
            dn = near[k]; det = 2 if dn < 7 and seen[k] < 45 else 1; cell = .08 if dn < 5 else .15 if dn < 16 else .34; cm = is_comm(mid) and dn < 6; s2 = dict(st, comm=cm); s2['floors'] = fa.style(random.Random(h['id']), H, cm, grand)['floors']; wet = C['d'] and False
            FR.append((fa.front(m, u, v, H, s2, r, det, cell, A), det, H, dn)); nf[det] += 1
        elif seen[k] >= 1e8 and (dstart < 90 or min((seen[q] for q in ids), default=1e9) < 1e8): m.quad((*u, 0), (*v, 0), (*v, H), (*u, H), st['kind'], (*st['tint'], .5)); nf[0] += 1
    if vis or dstart < 230 or h['d'] < 40:
        R0 = [ccw(g) for g in (polys(h['full']) if h['tun'] else h['cut'])]
        for g in R0:
            if g.area > 5: roof(g, H, r, 1 if dstart < 40 else 0)
    for q in h['tun']:       # the house carried over the street
        z0 = TUN[q][2]; g = ccw(h['full']); ex = list(g.exterior.coords); zone = LineString(P[int(TUN[q][0] * 2) - 6:int(TUN[q][1] * 2) + 6]).buffer(course.HALF + .02, cap_style=2)
        for u, v in zip(ex, ex[1:]):
            x = LineString([u, v]).intersection(zone)
            if x.geom_type != 'LineString' or x.length < 1: continue
            a, b = x.coords[0], x.coords[-1]; f = Frame(a, b, z0)
            if (b[0] - a[0]) * (v[0] - u[0]) + (b[1] - a[1]) * (v[1] - u[1]) < 0: a, b = b, a; f = Frame(a, b, z0)
            hh = H - z0; hl = []; c = f.L / 2; s2 = dict(st, box=False)
            if q == 0:
                for y in (.6, 3.7):
                    if y + 1.5 < hh: hl.append((c - .45, c + .45, y, y + 1.5)); fa.window(m, f, c, y, .9, 1.5, s2, r, 2)
                box(m, f, 0, f.L, -.02, .22, -.1, .06, 'gate', (150, 130, 110, 0))
            fa.panel(m, f, 0, f.L, 0, hh, hl, st['kind'], (*st['tint'], st['peel']) if st['kind'] == 'plaster' else (255, 246, 238, st['peel']), .1); fa.cornice(m, f, hh, st, r, 1)
        a, b = int(TUN[q][0] * 2) - 1, int(TUN[q][1] * 2) + 1
        for k in range(a, b): m.quad((*at(k / 2, 1.5), z0 + .2), (*at(k / 2 + .5, 1.5), z0 + .2), (*at(k / 2 + .5, -1.5), z0 + .2), (*at(k / 2, -1.5), z0 + .2), 'gate', (170, 150, 135, 0))
        if q == 0:
            for s in np.arange(TUN[q][0] + .3, TUN[q][1], .62):
                f = Frame(at(s, 1.4), at(s, -1.4)); box(m, f, 0, f.L, z0, z0 + .2, -.08, .08, 'gate', (150, 128, 108, 0), 'FKB')
log('fronts', nf, 'verts', m.k)
# ---------------------------------------------------------------- the ground
water = unary_union([w['poly'] for w in C['d']['water']] + [sbox(262, -900, 900, -505)]); built = unary_union([g for h in houses for g in h['cut']] + [corr[i] for i in ()]); region = LOW.buffer(60).union(sbox(90, -470, 330, -330)); land = region.difference(built).difference(water)
legs = [(56, 87), (87, 208), (208, 299), (299, 519), (519, 547), (547, 654), (654, 666), (666, 681), (681, 733), (733, 804), (804, 838), (838, 872), (872, 981), (981, 1079)]; rest = land; pieces = []
for a, b in legs:
    lz = LineString(P[int(a * 2):int(b * 2) + 1]); z = lz.buffer(7 if a < 981 else 60, cap_style=2, join_style=2); p = rest.intersection(z); rest = rest.difference(z); q = P[int(b * 2)] - P[int(a * 2)]; pieces.append((p, math.atan2(q[1], q[0]), a >= 981))
pieces.append((rest, .72, False)); bridgecut = unary_union([LineString(P[806:954]).buffer(11, cap_style=2), LineString(P[1482:1524]).buffer(1.75, cap_style=2)])
for p, ang, piazza in pieces:
    p = p.difference(LineString(P[850:918]).buffer(11, cap_style=2)); ca, sa = math.cos(ang), math.sin(ang)
    for g in polys(p):
        x0, y0, x1, y1 = g.bounds; cs = 12.
        for gx in np.arange(math.floor(x0 / cs) * cs, x1, cs):
            for gy in np.arange(math.floor(y0 / cs) * cs, y1, cs):
                for q in polys(g.intersection(sbox(gx, gy, gx + cs, gy + cs))):
                    if q.area < .01: continue
                    dn = q.distance(LOW); cell = .068 if dn < 3 else .15 if dn < 12 else .5; a0, b0, a1, b1 = q.bounds; ch, sx, sy = m.chart(a1 - a0, b1 - b0, cell); v, t = tri2(q)
                    m.add([(x, y, 0.) for x, y in v], (0, 0, 1.), [(x * ca + y * sa, -x * sa + y * ca) for x, y in v], 'masegni', (255, 255, 255, 1. if piazza else 0.), [tuple(k) for k in t], [(ch, (x - a0) * sx, (y - b0) * sy) for x, y in v])
# bands of white stone where one street gives way to the next, and down the Piazza
for a, b in legs[1:-1]:
    i = int(a * 2); ln = LineString([at(a, 6), at(a, -6)]).intersection(land)
    for g in getattr(ln, 'geoms', [ln]):
        if g.geom_type == 'LineString' and g.distance(Point(P[i])) < 1: f = Frame(g.coords[0], g.coords[-1]); m.quad(f.P(0, .004, .15), f.P(f.L, .004, .15), f.P(f.L, .004, -.15), f.P(0, .004, -.15), 'istrian', (205, 202, 194, 0))
pz = Polygon([(232, -366), (262, -350), (262, -440), (282, -470), (268, -470), (245, -424), (120, -440)]).intersection(land)
for k in range(-6, 14):
    q = np.array([238., -366.]) + np.array([-.863, -.505]) * k * 9.; e = np.array([.42, -.907]); ln = LineString([q - e * 5, q + e * 130]).intersection(land.intersection(sbox(100, -466, 300, -355)))
    for g in getattr(ln, 'geoms', [ln]):
        if g.geom_type == 'LineString' and g.length > 2:
            n = max(1, int(g.length / 4))
            for i in range(n): f = Frame(g.interpolate(i / n, True).coords[0], g.interpolate((i + 1) / n, True).coords[0]); m.quad(f.P(0, .006, .2), f.P(f.L, .006, .2), f.P(f.L, .006, -.2), f.P(0, .006, -.2), 'istrian', (228, 226, 218, 0))
# canal walls: stone lip, brick, and the green line the tide leaves
wb = water.intersection(LINE.buffer(140)); WATER = polys(water.intersection(LINE.buffer(420)).union(sbox(255, -900, 700, -505)))
for g in polys(wb):
    for ring in [g.exterior, *g.interiors]:
        a = list(ring.coords); hole = ring is not g.exterior; sgn = 1 if shapely.geometry.LinearRing(a).is_ccw != hole else -1
        for u, v in zip(a, a[1:]):
            if LOW.distance(LineString([u, v])) > 120: continue
            if sgn > 0: u, v = v, u
            L = math.dist(u, v); n = max(1, int(L / 5))
            for i in range(n):
                p0 = tuple(u[k] + (v[k] - u[k]) * i / n for k in (0, 1)); p1 = tuple(u[k] + (v[k] - u[k]) * (i + 1) / n for k in (0, 1)); f = Frame(p0, p1)
                if Point(f.P(f.L / 2, 0, .3)[:2]).distance(water) > .01: f = Frame(p1, p0)
                if near is not None and LOW.distance(Point(p0)) < 90: fquad(m, f, 0, f.L, -.95, -.0, .0, 'brick', (230, 220, 210, .9)); fquad(m, f, 0, f.L, -.3, .02, .05, 'istrian', (220, 216, 206, 0)); m.quad(f.P(0, .02, .05), f.P(f.L, .02, .05), f.P(f.L, .02, -.4), f.P(0, .02, -.4), 'istrian', (216, 212, 202, 0)) if built.distance(Point(f.P(f.L / 2, 0, -.25)[:2])) > .05 else None
                fquad(m, f, 0, f.L, -2.2, -.7, .02, 'algae', (200, 215, 180, 0))
log('ground', m.k)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dress.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'green.py')).read())
log('all', 'verts', m.k, 'tris', len(m.i), 'charts', len(m.charts), 'texels', sum(a * b for a, b in m.charts) / 1e6)
out = lambda a, t: np.array(a, dtype=t); hi = np.concatenate([np.full(n, d, np.uint8) for n, d in m.hi])
wv, wt, k = [], [], 0
for q in WATER: v, t = tri2(q.simplify(.05)); wv.append(v); wt.append(t + k); k += len(v)
np.savez(f'{BUILD}/city.npz', p=out(m.p, np.float32), n=out(m.n, np.float32), uv=out(m.uv, np.float32), t=out(m.t, np.float32), m=out(m.m, np.uint8), lm=out(m.lm, np.float32), i=out(m.i, np.int32), hi=hi, charts=out(m.charts, np.int32), line=np.c_[P, [zb(i / 2) for i in range(len(P))]], wv=np.vstack(wv), wt=np.vstack(wt), top=C['top'], base=C['base'], s=S)
json.dump(dict(crowd=SPOTS['crowd']), open(route.osm.HERE + '/../../public/venice/spots.json', 'w'), separators=(',', ':')); log('saved')
