"""The course laid over the streets: decks, kickers, stairs, berms, widths. s = metres along the line, d = metres to its left.
Writes public/venice/course.json, which both the game's physics and the Blender build read, so what is seen is what is ridden."""
import json, os, sys
import numpy as np, cv2
from scipy.interpolate import PchipInterpolator
from shapely.geometry import LineString, Polygon, Point, MultiLineString
from shapely.ops import unary_union
from shapely import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import route
OUT = os.path.join(route.osm.HERE, '../../public/venice/course.json')
DS = .05
# surface kinds: 0 paving, 1 wood, 2 Istrian stone (steps), 3 plywood
D = []        # decks: (s0, s1, left, right, surface, [(s, z)...])
def deck(l, r, k, *pts): D.append((pts[0][0], pts[-1][0], l, r, k, pts))
# --- the roofs, and the way down from them
deck(1.5, 1.5, 1, (0, 17.4), (6, 17.4), (9, 16.7), (13, 15.35), (16, 15.1), (18.5, 15.55), (19.6, 15.95))
deck(1.5, 1.5, 1, (24.4, 14.9), (27, 13.9), (30, 13.25), (33, 13.1), (35.5, 13.35), (38, 13.1), (41, 12.9), (43, 13.0), (44.5, 13.25))
deck(1.7, 1.7, 1, (47.6, 12.85), (51, 12.4), (54, 11.5), (58, 9.5), (64, 5.75), (70, 2.35), (74, .8), (78, .1), (80, 0))
# --- Ruga: first kicker over the crossing, rollers, a table, a drop
deck(1.05, 1.05, 3, (117.5, 0), (119, .14), (120.6, .5), (121.8, .86))
deck(1.05, 1.05, 3, (124.8, .86), (127.5, .42), (130, .08), (131.5, 0))
deck(1.1, 1.1, 3, (168, 0), (170, .42), (172, .04), (174, .46), (176, .04), (178, .5), (180.4, .02), (181, 0))
deck(1.15, 1.15, 1, (226, 0), (228, .3), (230.5, 1.05), (231.6, 1.45))
deck(1.15, 1.15, 1, (234.2, 1.46), (237.5, .85), (241.5, .2), (244.5, 0))
deck(1.3, 1.3, 1, (255, 0), (257, .22), (259, .74), (261, 1.22), (263, 1.58), (265, 1.8), (267, 1.92), (268.5, 1.97))
deck(1.3, 1.3, 1, (271.4, 1.42), (275, .75), (278.5, .12), (281, 0))
# --- Ruga dei Oresi: rollers and a double, then the climb onto the Rialto
deck(1.2, 1.2, 3, (318, 0), (320.2, .5), (322.4, .05), (324.6, .52), (326.8, .05), (329, .5), (331.6, .02), (332.4, 0))
deck(1.2, 1.2, 1, (351, 0), (353, .28), (355.4, 1.0), (356.6, 1.4))
deck(1.2, 1.2, 1, (359, 1.42), (363, .78), (367, .18), (370, 0))
# (over the bridge's steps on the way up, a kicker at the top, and the landing half way down)
deck(1.4, 1.4, 1, (398, 0), (401, .35), (406, 1.45), (420, 4.35), (430, 6.05), (434, 6.5), (438, 6.6))
deck(1.4, 1.4, 1, (441, 6.62), (443, 6.75), (445.4, 7.15), (446.6, 7.42))
deck(1.4, 1.4, 1, (449.4, 6.7), (452.2, 5.7), (456, 4.4), (460, 3.45), (463, 2.78))
# --- Calle dei Stagneri and the leap over Rio de la Fava
deck(.95, .95, 3, (578, 0), (580, .16), (582, .55), (583, .8))
deck(.95, .95, 3, (585.4, .82), (588, .4), (590.8, .06), (592, 0))
deck(1.05, 1.05, 1, (609.5, 0), (612, .3), (615, 1.15), (617, 1.95), (618.2, 2.5))
deck(1.5, 1.5, 1, (623.6, 2.45), (627.4, 1.45), (631.5, .5), (635, .06), (637, 0))
# --- the little bridge: up over it, off its far side
deck(1.15, 1.15, 1, (739.5, 0), (742, .55), (746, 1.5), (748.6, 1.98), (750, 2.22))
deck(1.2, 1.2, 1, (752, 2.2), (755.2, 1.55), (759, .75), (763, .17), (766, 0))
# --- Piscina San Zulian
deck(1.2, 1.2, 3, (776, 0), (778, .45), (780, .05), (782, .5), (784, .05), (786, .5), (788.4, .02), (789, 0))
# --- Campiello: a hip in the open
deck(1.2, 1.2, 3, (818, 0), (820, .3), (822.2, .95))
deck(1.6, 1.6, 3, (824.8, .92), (828, .38), (831.5, 0))
# --- Marzaria dell'Orologio: step up to the high road, the length of it, and off the end
deck(1.15, 1.15, 1, (894, 0), (896, .25), (899, 1.2), (900.4, 1.75))
deck(1.15, 1.15, 1, (902.6, 1.7), (906, 1.5), (909, 1.5), (911, 1.92), (913, 1.5), (915, 1.92), (917, 1.5), (921, 1.5), (922.6, 1.68))
deck(1.15, 1.15, 1, (925, 1.55), (928.4, .75), (932, .14), (934.5, 0))
# --- out through the clock tower into the Piazza
deck(1.6, 1.6, 1, (982, 0), (985, .4), (989, 1.75), (991, 2.6))
deck(2.2, 2.2, 1, (996.6, 2.62), (1001, 1.5), (1006.5, .35), (1010, .03), (1011.5, 0))
# stone steps under foot: (s0, s1, z0, z1, how many)
STEPS = [(405, 437, 0, 6.4, 56), (446, 475.5, 6.4, 0, 52), (742.5, 749.2, 0, 1.9, 12), (753.2, 760.4, 1.9, 0, 12)]
# berms: (s0, s1, how high at the outer wall, side the bank is on: +1 left)
BERMS = [(79, 96, 1.3, -1), (287, 306, 1.4, 1), (512, 527, 1.0, 1), (539, 555, 1.25, -1), (661, 671.5, .95, 1), (673.5, 688, .95, -1), (727, 738.5, 1.0, 1), (797, 811, 1.1, -1),
         (832.5, 843, .95, -1), (843.5, 853, .95, 1), (865, 878, 1.15, -1)]
ROOF = 11.           # the tiles under the first decks
CHECK = [96, 200, 312, 440, 560, 642, 739, 812, 884, 965]
FINISH, HALF = 1020., 1.3
def build():
    d = route.city(); p, m, dt = route.line(d); n = len(p); h = np.unwrap(np.arctan2(*np.gradient(p, axis=0).T[::-1])); nrm = np.c_[-np.sin(h), np.cos(h)]
    S = np.arange(0, (n - 1) * .5, DS); N = len(S)
    base = np.zeros(N); surf = np.zeros(N, int)
    for a, b, z0, z1, k in STEPS:
        i = (S >= a) & (S < b); t = (S[i] - a) / (b - a) * k; q = np.floor(t) + (1 if z1 > z0 else 0); base[i] = z0 + (z1 - z0) * np.clip(q / k, 0, 1); surf[i] = 2
    for (a, b, z0, z1, k), (a2, *_r) in zip(STEPS[::2], STEPS[1::2]): i = (S >= b) & (S < a2); base[i] = z1; surf[i] = 2
    base[S < 57] = ROOF; surf[S < 57] = 4
    top = np.full(N, np.nan); L = np.zeros(N); Rr = np.zeros(N); ds = np.zeros(N, int)
    for a, b, l, r, k, pts in D:
        i = (S >= a - 1e-6) & (S <= b + 1e-6); f = PchipInterpolator(*np.array(pts, float).T); top[i] = f(np.clip(S[i], a, b)); L[i], Rr[i], ds[i] = l, r, k
    bank = np.zeros(N)
    for a, b, z, side in BERMS:
        i = (S >= a) & (S <= b); t = (S[i] - a) / (b - a); e = np.clip(np.minimum(t, 1 - t) / .3, 0, 1); bank[i] = side * z * (e * e * (3 - 2 * e))
    # the houses give way where the street is too narrow to ride
    corr = LineString(p[100:]).buffer(HALF, cap_style=2); roofs = LineString(p[:120]).buffer(1.9)
    house = []
    for b in d['buildings']:
        q = b['poly']
        if q.distance(LineString(p)) < 260:
            c = q.difference(corr) if q.intersects(corr) else q
            for g in route.polys(c):
                g = g.simplify(.12)
                if g.area > 4 and g.geom_type == 'Polygon': house.append((g, b))
    return dict(p=p, h=h, nrm=nrm, S=S, base=base, surf=surf, top=top, L=L, R=Rr, ds=ds, bank=bank, house=house, d=d)
def walls(c, r=16.):
    """what stops a bike: house fronts, water's edge railings and race barriers, as segments (x0, y0, x1, y1, top, kind)"""
    line = LineString(c['p'][96:]); geo = unary_union([g for g, _ in c['house']]); water = unary_union([w['poly'] for w in c['d']['water']])
    near = line.buffer(r); out = []
    def add(g, top, kind):
        for q in getattr(g, 'geoms', [g]):
            if q.geom_type != 'LineString': continue
            a = list(q.coords)
            for u, v in zip(a, a[1:]):
                if np.hypot(u[0] - v[0], u[1] - v[1]) > .03: out.append((*u, *v, top, kind))
    # race barriers: the edge of a band round the line, wherever it is open to somewhere else
    band = unary_union([LineString(c['p'][a:b]).buffer(w, cap_style=2, join_style=1) for a, b, w in ZONES]); band = band.union(LineString(c['p'][100:2080]).buffer(1.7))
    keep = band.difference(geo); g = keep.geoms if hasattr(keep, 'geoms') else [keep]; keep = max(g, key=lambda q: q.intersection(line).length)
    add(geo.boundary.intersection(keep.buffer(.4)), 12, 0)
    fence = keep.exterior.difference(geo.buffer(.12)); bridge = unary_union([LineString(c['p'][a:b]).buffer(5) for a, b in ((806, 956), (1226, 1262), (1482, 1524))])
    add(fence.difference(bridge), 1.1, 1)
    for a, b, w in ((808, 954, 2.35), (1482, 1522, 1.6)):   # parapets / shop fronts on the bridges
        for s in (-1, 1): add(LineString(c['p'][a:b] + c['nrm'][a:b] * s * w), 1.1, 2)
    return out, keep, geo, water
# how far the race may spread from the line, half-metre indices: (from, to, metres)
ZONES = [(110, 190, 7.5), (190, 480, 2.6), (480, 580, 3.4), (560, 625, 6.5), (625, 806, 2.4), (950, 1025, 4.2), (1025, 1085, 6.5), (1085, 1110, 4.), (1110, 1245, 1.6), (1254, 1300, 4.6), (1300, 1450, 2.2), (1450, 1485, 2.2),
         (1520, 1590, 2.6), (1590, 1625, 2.6), (1625, 1685, 5.5), (1685, 1760, 3.), (1760, 1950, 2.6), (1950, 1975, 3.2), (1975, 2158, 5.5)]
def write(c=None):
    c = c or build(); w, keep, geo, water = walls(c); p, S = c['p'], c['S']; pts = [Point(q) for q in p]
    wet = np.array([water.contains(q) for q in pts]); wet[:96] = False
    r2 = lambda a, k=2: [round(float(v), k) for v in a]
    s2 = lambda a: [None if np.isnan(v) else round(float(v), 3) for v in a]
    # clearance to either side of the line (walls and barriers), for the bot, the berms and the camera
    segs = [LineString([q[:2], q[2:4]]) for q in w]; tree = STRtree(segs); side = []
    for q, nn in zip(p, c['nrm']):
        row = []
        for s in (1, -1):
            ray = LineString([q, q + nn * s * 9]); hit = [q0.distance(Point(q)) for q0 in (segs[i].intersection(ray) for i in tree.query(ray)) if not q0.is_empty]; row.append(min(hit) if hit else 9)
        side.append(row)
    side = np.array(side); side[:96] = 1.5
    # how wide each berm is: never wider than the street, and never changing suddenly, or its face has a step in it that throws the bike
    bw = np.full(len(side), 2.)
    for a, b, z, sd in BERMS:
        i0, i1 = int(a * 2), int(b * 2) + 1; w0 = np.pad(np.minimum(4.5, side[i0:i1 + 1, 0 if sd > 0 else 1]), 8, mode='edge')
        lo = np.array([w0[max(0, i - 4):i + 5].min() for i in range(len(w0))]); bw[i0:i1 + 1] = np.convolve(lo, np.ones(9) / 9, 'same')[8:-8]
    for k, (a, b, l, r, m_, pts) in enumerate(D):       # ramps in the street go from wall to wall, or near enough
        if a > 100 and not 397 < a < 460 and not 735 < a < 755:
            i0, i1 = int(a * 2), int(b * 2) + 2; l, r = (float(max(w, min(2.3, side[i0:i1, q].min() - .12))) for q, w in ((0, l), (1, r))); D[k] = (a, b, l, r, m_, pts); i = (S >= a - 1e-6) & (S <= b + 1e-6); c['L'][i], c['R'][i] = l, r
    c['bw'] = bw
    out = dict(step=.5, ds=DS, line=[r2((x, -y), 3) for x, y in p], left=r2(side[:, 0]), right=r2(side[:, 1]), base=s2(c['base']), top=s2(c['top']), dl=r2(c['L']), dr=r2(c['R']), surf=[int(v) for v in np.where(np.isnan(c['top']), c['surf'], c['ds'])],
               bank=r2(c['bank'], 3), bw=r2(bw, 3), wet=[int(v) for v in wet], walls=[[*r2((a, -b, e, -f), 3), t, k] for a, b, e, f, t, k in w], check=CHECK, finish=FINISH)
    os.makedirs(os.path.dirname(OUT), exist_ok=True); json.dump(out, open(OUT, 'w'), separators=(',', ':')); print('walls', len(w), 'wet at', [i / 2 for i in np.flatnonzero(np.diff(wet.astype(int)))], os.path.getsize(OUT) // 1024, 'KB'); return c, w, keep, geo, side
if __name__ == '__main__': write()
