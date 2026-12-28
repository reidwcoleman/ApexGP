"""Triangles.  Ground: one constrained triangulation per tile through the lines of all regions, so neighbours share their corners exactly; heights by formula at the corners; a step between two regions becomes a wall
(kerb, ramp wall, sea wall).  Bridges: one more triangulation per sheet, with underside, parapets and columns.   Result: work/mesh.pkl { tile: arrays } (markings are added by marks.py, which writes the files)."""
from base import *
import triangle
from regions import ribbon
KIND = dict(asphalt=0, concrete=1, sidewalk=2, curb=3, grass=4, sand=5, parking=6, paver=7, bridge=8, dirt=9, water=10, wetsand=11, wood=12, path=13, median=14)
KERB, CAP, SLAB, RAIL = .15, 3.2, 1.05, .82          # (KERB: see also kerb() in base.py, which goes to nothing in the Keys)

def segs_of(g):
    """all edges of polygons or lines as Nx2x2"""
    o = []
    for q in np.atleast_1d(shapely.get_parts(shapely.get_rings(shapely.get_parts(g)) if g.geom_type in ('Polygon', 'MultiPolygon') else shapely.get_parts(g))):
        c = shapely.get_coordinates(q)
        if len(c) > 1: o.append(np.stack([c[:-1], c[1:]], 1))
    return np.concatenate(o) if o else np.zeros((0, 2, 2))
def node(geoms, keep=False, C=1024.):
    """every line cut where it meets another and at the tile borders, all on the 1/128 m grid.  Worked on in blocks (one union of everything takes three times as long); a line belongs to the block of its middle.
    keep: the tile borders themselves stay in as lines"""
    c = np.concatenate([segs_of(g) for g in geoms if not g.is_empty]); long = np.abs(c[:, 0] - c[:, 1]).max(1) > 200; q = [c[~long]]
    for a, b in c[long]: k = int(np.ceil(np.abs(a - b).max() / 200)); t = np.linspace(0, 1, k + 1)[:, None]; p = np.round((a + (b - a) * t) * Q) / Q; q.append(np.stack([p[:-1], p[1:]], 1))
    c = np.concatenate(q); g = np.unique(np.floor(c.reshape(-1, 2) / C).astype(int), axis=0); out = []; lo, hi = c.min(1), c.max(1); M = 40.
    for i, j in g:
        m = (hi[:, 0] >= i * C - M) & (lo[:, 0] <= i * C + C + M) & (hi[:, 1] >= j * C - M) & (lo[:, 1] <= j * C + C + M); k = np.arange(0, C + 1, T); x0, z0, x1, z1 = i * C - M, j * C - M, i * C + C + M, j * C + C + M
        b = np.concatenate([[[(i * C + v, z0), (i * C + v, z1)] for v in k], [[(x0, j * C + v), (x1, j * C + v)] for v in k]]); s = segs_of(shapely.unary_union(shapely.linestrings(np.concatenate([c[m], b])), grid_size=1 / Q)); w = np.floor(s.mean(1) / C).astype(int); w = (w[:, 0] == i) & (w[:, 1] == j)
        if not keep: w &= ~(np.abs(s / T - np.round(s / T)) < 1e-9).all(1).any(1)
        out.append(s[w])
    s = np.concatenate(out); return s[np.hypot(*(s[:, 0] - s[:, 1]).T) > 1e-6]
def tiles_of(s): m = (s[:, 0] + s[:, 1]) / 2; return np.floor(m / T).astype(int)
def cdt(s, box=None, grid=0):
    """constrained Delaunay triangles of the segments -> vertices, triangles (counter-clockwise seen from above: x east, z south, so clockwise in the plane)"""
    p = s.reshape(-1, 2); extra = []
    if box is not None:
        x0, z0, x1, z1 = box; on = [p[np.abs(p[:, a] - v) < 1e-9] for a, v in ((0, x0), (0, x1), (1, z0), (1, z1))]; b = []
        for q, a, v in zip(on, (0, 0, 1, 1), (x0, x1, z0, z1)):
            o = 1 - a; lo, hi = ((z0, z1) if a == 0 else (x0, x1)); c = np.unique(np.r_[lo, q[:, o], hi, np.linspace(lo, hi, 5)]); c = c[np.r_[True, np.diff(c) > 1e-6]]; r = np.empty((len(c), 2)); r[:, a] = v; r[:, o] = c; b.append(np.stack([r[:-1], r[1:]], 1))
        b = np.concatenate(b); p = np.concatenate([p, b.reshape(-1, 2)])
        if grid: g = np.arange(grid / 2, T, grid); extra = np.stack(np.meshgrid(g + x0 + .013, g + z0 + .017), -1).reshape(-1, 2)
    k = np.round(p * Q * 2).astype(np.int64); u, first, inv = np.unique(k[:, 0] * 2 ** 32 + k[:, 1], return_index=True, return_inverse=True); v = p[first]; e = np.sort(inv.reshape(-1, 2), 1); e = np.unique(e[e[:, 0] != e[:, 1]], axis=0)
    if len(extra): v = np.concatenate([v, extra])
    org = v.mean(0); r = triangle.triangulate(dict(vertices=v - org, segments=e.astype('i4')), 'pc'); V, F = r['vertices'] + org, r['triangles']
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; ar = (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]; F = F[np.abs(ar) > 1e-6]; ar = ar[np.abs(ar) > 1e-6]; F = np.where((ar > 0)[:, None], F[:, ::-1], F); return V, F       # up-facing

def missing(s, V, F):
    """input lines that the triangulation does not hold"""
    if not len(s): return 0
    k = lambda p: np.round(p * Q * 2).astype(np.int64) @ np.array([1 << 32, 1]); kv = k(V); o = np.argsort(kv); f = lambda p: o[np.searchsorted(kv[o], k(p)).clip(0, len(o) - 1)]; a, b = f(s[:, 0]), f(s[:, 1]); e = lambda a, b: np.minimum(a, b) * len(V) + np.maximum(a, b); have = np.unique(np.concatenate([e(F[:, 0], F[:, 1]), e(F[:, 1], F[:, 2]), e(F[:, 2], F[:, 0])])); w = e(a, b); border = (np.abs(s / T - np.round(s / T)) < 1e-9).all(1).any(1); return int((~np.isin(w[(a != b) & ~border], have)).sum())
class Near:
    """distance to the nearest of many segments"""
    def __init__(s, seg): s.t = STRtree(shapely.linestrings(seg))
    def __call__(s, p, far=60.):
        d = np.full(len(p), far); i, r = s.t.query_nearest(shapely.points(p), max_distance=far, return_distance=True, all_matches=False); d[i[0]] = r; return d

class Lift:
    """height above the land of one sheet at any point near it, from the centre lines of its pieces"""
    def __init__(s, line):
        a = [np.c_[p[:-1, :2], p[1:, :2], e[:-1], e[1:], np.full(len(e) - 1, w[0]), np.full(len(e) - 1, w[1])] for p, e, w in line]; s.d = np.concatenate(a); s.t = STRtree(shapely.linestrings(s.d[:, :4].reshape(-1, 2, 2)))
    def __call__(s, p):
        i, j = s.t.query(shapely.points(p).tolist(), predicate='dwithin', distance=14.); d = s.d[j]; q = p[i]; u = d[:, 2:4] - d[:, :2]; L = np.maximum(np.hypot(*u.T), 1e-6); v = q - d[:, :2]; al = (v * u).sum(1) / L; la = (u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]) / L; t = np.clip(al / L, 0, 1); hw = np.where(la > 0, d[:, 7], d[:, 6]); r = np.abs(la); out_ = np.maximum(r - hw, 0) + np.maximum(np.maximum(-al, al - L), 0); w = 1 / (out_ + .06 * r / hw + .004) ** 6; h = d[:, 4] + (d[:, 5] - d[:, 4]) * t
        # only pieces that agree with the nearest one count: never a mean of two levels
        o = np.lexsort((-w, i)); f = np.r_[True, np.diff(i[o]) > 0]; lead = np.zeros(len(p)); lead[i[o][f]] = h[o][f]; w = 1 / (out_ + .25 * r / hw + .1) ** 2 * np.clip((.8 - np.abs(h - lead[i])) / .3, 0, 1)          # (soft, so that decks a hand's breadth apart in height flow into each other)
        n = np.bincount(i, w * h, len(p)); m = np.bincount(i, w, len(p)); out = np.where(m > 0, n / np.maximum(m, 1e-30), np.nan)
        if np.isnan(out).any(): k = np.isnan(out); jj = s.t.nearest(shapely.points(p[k])); out[k] = (s.d[jj, 4] + s.d[jj, 5]) / 2
        return out

def cross_lines(line, reach):
    """lines across a deck at every point of its centre line, so that the mesh can follow its bends in height; and the centre line itself"""
    o = []
    def rdp(q, i, j, k):        # only the points the profile needs: 6 cm in plan, 1 cm in height
        if j - i < 2: return
        a, d = q[i], q[j] - q[i]; r = q[i + 1:j] - a; dist = np.linalg.norm(r - np.outer(r @ d / max(d @ d, 1e-9), d), axis=1); m = int(dist.argmax())
        if dist[m] > .06: k.add(i + 1 + m); rdp(q, i, i + 1 + m, k); rdp(q, i + 1 + m, j, k)
    for p, e, hw in line: k = {0, len(p) // 2, len(p) - 1}; rdp(np.c_[p[:, :2], e * 6], 0, len(p) - 1, k); o.append(LineString(p[sorted(k), :2])); a, b = side(p, reach + hw[1]), side(p, -reach - hw[0]); o += [LineString([a[i], b[i]]) for i in sorted(k)]
    return unary_union(o)

def ramps(road):
    """dropped kerbs where mapped crossings meet the kerb: point, direction along the kerb, direction away from the road"""
    b = segs_of(road); t = STRtree(shapely.linestrings(b)); o = []; seen = STRtree([])
    X = [LineString(w['p']) for w in ways if w['t'].get('footway') == 'crossing' and len(w['p']) > 1]
    i, j = t.query(np.array(X), predicate='intersects'); shapely.prepare(road)
    for a, k in zip(i, j):
        q = X[a].intersection(t.geometries[k])
        if q.geom_type != 'Point': continue
        d = b[k, 1] - b[k, 0]; L = np.hypot(*d)
        if L < .3: continue
        d = d / L; n = np.array([-d[1], d[0]]); q = np.array(q.coords[0])
        if road.contains(Point(q + n * .3)): n = -n
        if road.contains(Point(q + n * 1.5)) or any(np.hypot(*(q - r[:2])) < 4 for r in o[-40:]): continue
        o.append((*q, *d, *n))
    return np.array(o)
class Drop:
    def __init__(s, r): from scipy.spatial import cKDTree; s.r = r; s.t = cKDTree(r[:, :2])
    def __call__(s, p):
        out = np.zeros(len(p))
        for i, l in enumerate(s.t.query_ball_point(p, 2.6)):
            for k in l: r = s.r[k]; v = p[i] - r[:2]; a, d = abs(v @ r[2:4]), v @ r[4:6]; out[i] = max(out[i], np.clip((1.35 - max(d - .17, 0)) / 1.35, 0, 1) * np.clip((2. - a) / .9, 0, 1) if d > -.3 else 0)
        return out

def main():
    import time; t0 = time.time(); say = lambda *a: print(*a, round(time.time() - t0, 1), 's', flush=True)
    R = load('regions'); plan = load('plan'); road, svc, lots, solids, S = (R[k] for k in ('road', 'svc', 'lots', 'solids', 'S')); level = road; flush = polys(unary_union([svc, lots])); allopen = {s: d['open'] for s, d in S.items()}
    # the ocean side: beach profile and sea bed
    shore = shoreline(); save('shore', shore); print('shore km', shore.length / 1000)
    seabed = polys(shore.buffer(95, quad_segs=3).difference(R['land'])).intersection(shapely.box(2500, B[1], B[2], 1650)); dshore = Near(segs_of(shore)); contours = [shore.buffer(d, quad_segs=2).boundary for d in (9, 22, 45)]
    # the natural banks of the Keys: up out of the water over 8 m, and a flat bed that falls slowly away outside
    soft = soft_shore(); save('soft', soft); bed2 = polys(soft.buffer(24, quad_segs=2).difference(LAND)).simplify(.3); dsoft = Near(segs_of(soft)) if soft.length else (lambda p, far=60.: np.full(len(p), far)); contours += [soft.buffer(d, quad_segs=2).boundary.simplify(.25) for d in (2.2, 5.5, 9)]; wetland = KEY['mang'].union(polys(KEY['lag'].intersection(LAND))); shapely.prepare(wetland)
    ug = polys(unary_union([level, solids] + [allopen[s].intersection(S[s]['solid'].buffer(20)) for s in S if not S[s]['solid'].is_empty])); crown_g = Near(segs_of(ug)); inner = ug.buffer(-CAP, quad_segs=2, join_style='mitre').simplify(.1)
    rmp = ramps(road); drop = Drop(rmp); rl = []
    for x, z, tx, tz, nx, nz in rmp:
        q = lambda a, d: (x + tx * a + nx * d, z + tz * a + nz * d); rl += [LineString([q(-1.1, -.0), q(-1.1, 1.52), q(1.1, 1.52), q(1.1, -.0)]), LineString([q(-2., 0), q(-2, .17), q(-1.1, 1.52)]), LineString([q(2., 0), q(2, .17), q(1.1, 1.52)])]
    say('kerb ramps', len(rmp))
    # where a driveway or alley meets a street the kerb is dropped over 2 m, with flared sides
    mouth = polys(svc.intersection(road.union(solids).buffer(2., quad_segs=2))).intersection(polys(road.buffer(2.6, quad_segs=2))); droad = Near(segs_of(road)); flare = polys(polys(svc.intersection(road.buffer(1.9, quad_segs=2))).buffer(1.1, quad_segs=2).difference(level.union(solids)).difference(svc)).intersection(road.buffer(2., quad_segs=2)); mb = mouth.buffer(.012); shapely.prepare(mb)
    lift = {s: Lift(d['line']) for s, d in S.items()}; rail = {}; full = {}
    onroad = level.buffer(.3)
    for s, d in S.items():
        full[s] = polys(unary_union([d['solid'], d['open']])); edge = full[s].boundary.difference(level.buffer(.45)); rail[s] = polys(polys(edge.buffer(.29, cap_style='flat', join_style='mitre')).intersection(full[s]).difference(d['lane']))
        rail[s] = polys(unary_union([p for p in parts(rail[s]) if p.area > 1.1]))          # (no stubs left standing between two lanes)
    # dunes behind the beach (the green between the promenade and the sand), and hollows in the sand: a net of lines gives them corners to stand on
    pl_ = dict(plan); wide = shore.buffer(215, quad_segs=4); shapely.prepare(wide); dunes = polys(unary_union([p for p in parts(pl_['grass']) if p.area > 60 and p.distance(shore) < 150 and p.bounds[0] > 2500 and p.bounds[3] < 1300 and wide.contains(p)])); sands = polys(polys(pl_['sand']).intersection(wide)).intersection(shapely.box(2500, -3000, 5000, 1300))
    net_ = lambda g, d: Polygon() if g.is_empty else shapely.multilinestrings([LineString([(a, g.bounds[1]), (a + (g.bounds[3] - g.bounds[1]) * .21, g.bounds[3])]) for a in np.arange(g.bounds[0] - (g.bounds[3] - g.bounds[1]) * .21, g.bounds[2], d)] + [LineString([(g.bounds[0], b), (g.bounds[2], b - (g.bounds[2] - g.bounds[0]) * .21)]) for b in np.arange(g.bounds[1], g.bounds[3] + (g.bounds[2] - g.bounds[0]) * .21, d)]).intersection(g.buffer(-.5))
    nd_, ns_ = Near(segs_of(dunes)), Near(segs_of(sands)); shapely.prepare(dunes); shapely.prepare(sands); wav = lambda p, *w: sum(a * np.sin(p[:, 0] * x + p[:, 1] * z + o) for a, x, z, o in w)
    def mounds(V):
        h = np.zeros(len(V)); i = np.flatnonzero(shapely.contains_xy(dunes, *V.T)); p = V[i]; k = np.clip((nd_(p, 12.) - .3) / 6.5, 0, 1); h[i] = k * k * (3 - 2 * k) * np.clip(.95 + wav(p, (.32, .11, .23, 0), (.24, -.31, .17, 2), (.16, .52, .43, 4)), .25, 1.7)
        i = np.flatnonzero(shapely.contains_xy(sands, *V.T)); p = V[i]; k = np.clip((ns_(p, 20.) - .5) / 9, 0, 1) * np.clip((dshore(p) - 9) / 14, 0, 1); h[i] = k * wav(p, (.07, .14, .09, 1), (.055, -.21, .27, 0), (.045, .38, -.16, 3), (.03, .5, .61, 5)); return h
    Y = load('yards'); isl, sep, drive = Y['isl'].simplify(.02), Y['sep'], Y['drive']; ring = lambda g: polys(g.difference(g.buffer(-.15, join_style='mitre')))          # kerbed islands in car parks, paved drives
    beachy = polys(unary_union([g for n, g in plan if n in ('sand', 'grass', 'concrete', 'path', 'paver', 'dirt')] + [seabed, bed2])).intersection(unary_union([shore.buffer(95), soft.buffer(24)]))
    geoms = [g for _, g in plan] + [isl, sep, ring(isl), ring(sep), polys(drive.intersection(svc)), road, svc, lots, mouth, flare, seabed, bed2, inner.boundary.intersection(level.union(solids))] + [shapely.unary_union(rl).difference(level).difference(flush)] + [c.intersection(beachy) for c in contours] + [net_(dunes, 3.4), net_(sands, 7.)]
    for s, d in S.items():
        if d['solid'].is_empty: continue
        geoms += [d['solid'], d['road'].boundary.intersection(d['solid']), rail[s].boundary.intersection(d['solid']), cross_lines(d['line'], .6).intersection(d['solid'])]
    s = node(geoms); save('segs', s); ti = tiles_of(s); say('ground lines', len(s)); keys = {}
    for i, k in enumerate(map(tuple, ti)): keys.setdefault(k, []).append(i)
    span = [(i, j) for i in range(int(B[0] // T), int(B[2] // T) + 1) for j in range(int(B[1] // T), int(B[3] // T) + 1)]; shapely.prepare(R['land']); Vs, Fs, Ks, n = [], [], [], 0; lost = 0
    for k in span:
        if k not in keys and not R['land'].contains(Point((k[0] + .5) * T, (k[1] + .5) * T)): continue
        V, F = cdt(s[keys.get(k, [])], (k[0] * T, k[1] * T, k[0] * T + T, k[1] * T + T), 64); Vs.append(V); Fs.append(F + n); Ks.append(np.full(len(F), len(Vs) - 1)); n += len(V); lost += missing(s[keys.get(k, [])], V, F)
    if lost: print('LINES LOST', lost)
    names = [k for k in span if k in keys or R['land'].contains(Point((k[0] + .5) * T, (k[1] + .5) * T))]; V, F, K = np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ks); c = V[F].mean(1); say('triangles', len(F))
    kind, cls = np.full(len(F), 255, 'u1'), np.full(len(F), -1); todo = np.ones(len(F), bool)
    def label(g, kd, cl):
        if g.is_empty: return
        shapely.prepare(g); i = np.flatnonzero(todo); i = i[shapely.contains_xy(g, c[i, 0], c[i, 1])]; kind[i] = kd; cls[i] = cl; todo[i] = False
    for s_, d in S.items():
        if d['solid'].is_empty: continue
        label(rail[s_].intersection(d['solid']), 3, 12 + s_ * 3); label(d['road'].intersection(d['solid']), 0, 10 + s_ * 3); label(d['solid'], 2, 11 + s_ * 3)
    label(road, 0, 0); [(label(ring(g), 3, k), label(g, 14, k)) for g, k in ((sep, 3), (isl, 4)) if not g.is_empty]; label(drive.intersection(svc), 7, 1); label(svc, 0, 1); label(lots, 6, 1); PK = dict(kerb=3, median=14, pool=10, court=13, sidewalk=2, paver=7, path=13, sand=5, grass=4, concrete=1, ballast=9, dirt=9)
    for nm, g in plan: label(g, PK[nm], 2 if nm == 'pool' else 1)
    label(unary_union([seabed, bed2]), 5, 1); say('unlabelled on land', shapely.contains_xy(R['land'], *c[todo].T).sum() if todo.any() else 0)
    wet = (kind == 5) & (dshore(c) < 7) | (kind == 5) & ~shapely.contains_xy(R['land'], *c.T); kind[wet] = 11
    ok = ~todo; F, K, kind, cls = F[ok], K[ok], kind[ok], cls[ok]
    # heights
    L = land_h(*V.T); dk = crown_g(V, 8.); crown = .02 * np.minimum(dk, CAP); ds = dshore(V, 200.); inland = shapely.contains_xy(R['land'], *V.T) | (ds < .02); prof = np.where(inland, .02 + np.minimum(.085 * ds, 1.53) + np.maximum(ds - 18, 0) * .035, -.055 * ds); base = np.where(ds < 199, np.minimum(L, prof), L); db = dsoft(V, 30.); on = shapely.contains_xy(R['land'], *V.T) | (db < .02); rr = np.where(shapely.contains_xy(road, *V.T), 0, droad(V, 6.)); k_ = np.clip((rr - .8) / 4, 0, 1); bank = np.minimum(base, np.where(on, .04 + .158 * db, -.07 * db)); base = np.where((db < 29) & key_(V[:, 1]), np.where(on, base + (bank - base) * k_, bank), base); w = shapely.contains_xy(wetland, *V.T); base[w] = np.minimum(base[w], .34 + .1 * np.sin(V[w, 0] * .21) * np.sin(V[w, 1] * .17))          # (mangroves stand in mud)
    base = base + mounds(V); KB = kerb(V[:, 1]); dr = drop(V); i = np.flatnonzero(shapely.contains_xy(mb, *V.T)); dr[i] = np.maximum(dr[i], np.clip(1 - droad(V[i], 3.) / 2., 0, 1))
    def height(cl, vi):
        p = V[vi]
        if cl == 0: return base[vi] - KB[vi] + crown[vi]
        if cl == 1: return base[vi] - np.maximum(KB[vi] - .012, 0) * dr[vi]
        if cl == 2: return base[vi] - .22
        if cl in (3, 4): return base[vi] + (.075 if cl == 3 else .13)
        s_ = (cl - 10) // 3; w = (cl - 10) % 3; e = lift[s_](p); return L[vi] + e + (-KB[vi] + crown[vi] if w == 0 else 0 if w == 1 else np.clip(e * 1.6, 0.012, RAIL))
    M = assemble(V, F, K, kind, cls, height, len(names), lambda a, b: -2.6); tiles = {names[i]: m for i, m in enumerate(M)}; say('ground done')
    save('ground', (tiles, full, rail))
    decks(S, full, rail, lift, level, solids, R, tiles, L, say); save('mesh0', tiles); save('walls', np.concatenate(WALLS))
    print('tiles', len(tiles), 'triangles', sum(len(m['idx']) for m in tiles.values()), 'vertices', sum(len(m['pos']) for m in tiles.values()))

WALLS = []          # for collisions: x0 z0 x1 z1 y0 y1 of parapets and ramp walls
def assemble(V, F, K, kind, cls, height, nt, floor, under=None, skip=None):
    """tops, and a wall wherever the height steps; floor(a, b): how deep the wall goes at an open edge"""
    nv = len(V); key = (cls.astype(np.int64)[:, None] * nv + F); u, inv = np.unique(key, return_inverse=True); inv = inv.reshape(-1, 3); y = np.empty(len(u))
    for cl in np.unique(cls): i = u // nv == cl; y[i] = height(cl, u[i] % nv)
    y = np.round(y * 512) / 512; look = lambda cl, v: y[np.searchsorted(u, cl * nv + v)]
    P = [np.c_[V[u % nv, 0], y, V[u % nv, 1]]]; I = [inv]; KD = [kind]; TK = [K]; base = len(u); vt = None
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); tri = np.tile(np.arange(len(F)), 3); a, b = e.min(1), e.max(1); o = np.lexsort((b, a)); a, b, tri, e = a[o], b[o], tri[o], e[o]; same = np.r_[(a[1:] == a[:-1]) & (b[1:] == b[:-1]), False]
    i = np.flatnonzero(same); t1, t2 = tri[i], tri[i + 1]; m = cls[t1] != cls[t2]; i, t1, t2 = i[m], t1[m], t2[m]; p, q = e[i, 0], e[i, 1]       # t1 has the edge as p -> q
    h1p, h1q, h2p, h2q = look(cls[t1], p), look(cls[t1], q), look(cls[t2], p), look(cls[t2], q); m = np.maximum(abs(h1p - h2p), abs(h1q - h2q)) > .004; up = (h1p + h1q) > (h2p + h2q)
    def quads(p, q, tp, tq, bp, bq, kd, tk):
        """walls seen from the right of p -> q (outside of the triangle that owns the edge)"""
        nonlocal base
        n = len(p)
        if not n: return
        # corners are shared along a wall as long as it keeps its direction (to 45 degrees)
        xy = lambda v, h: np.c_[V[v, 0], h, V[v, 1]]; X = np.concatenate([xy(p, tp), xy(q, tq), xy(p, bp), xy(q, bq)]); d = V[q] - V[p]; bk = np.round(np.arctan2(d[:, 1], d[:, 0]) / (np.pi / 4)) % 8; key = np.round(np.c_[X * [256, 512, 256], np.tile(bk, 4), np.tile(tk, 4)]).astype(np.int64); _, f, j = np.unique(key, axis=0, return_index=True, return_inverse=True); P.append(X[f]); j = j.ravel() + base; A, B_, C_, D_ = j[:n], j[n:2 * n], j[2 * n:3 * n], j[3 * n:]; I.append(np.concatenate([np.c_[A, C_, B_], np.c_[B_, C_, D_]])); KD.append(np.tile(kd, 2)); TK.append(np.tile(tk, 2)); base += len(f)
    w = m & (np.minimum(np.abs(h1p - h2p), np.abs(h1q - h2q)) > .42) & ((cls[t1] >= 10) | (cls[t2] >= 10)); WALLS.append(np.c_[V[p[w]], V[q[w]], np.minimum(np.minimum(h1p, h2p), np.minimum(h1q, h2q))[w], np.maximum(np.maximum(h1p, h2p), np.maximum(h1q, h2q))[w]])
    s = m & up; wk = lambda x, y, h: np.where(((cls[x] >= 10) | (cls[y] >= 10)) & (h > .2), 3, np.where(np.minimum(cls[x], cls[y]) == 2, 1, 3)).astype('u1'); quads(p[s], q[s], h1p[s], h1q[s], h2p[s], h2q[s], wk(t1[s], t2[s], h1p[s] - h2p[s]), K[t1[s]])
    s = m & ~up; quads(q[s], p[s], h2q[s], h2p[s], h1q[s], h1p[s], wk(t1[s], t2[s], h2p[s] - h1p[s]), K[t1[s]])
    lone = ~same & ~np.r_[False, same[:-1]]; i = np.flatnonzero(lone); p, q, t1 = e[i, 0], e[i, 1], tri[i]; mid = (V[p] + V[q]) / 2; onb = ((np.abs(V[p] / T - np.round(V[p] / T)) < 1e-7) & (np.abs(V[q] / T - np.round(V[q] / T)) < 1e-7) & (np.round(V[p] / T) == np.round(V[q] / T))).any(1); g = ~onb
    if skip is not None: g &= ~skip(mid, p, q)
    p, q, t1 = p[g], q[g], t1[g]; hp, hq = look(cls[t1], p), look(cls[t1], q); fp, fq = (floor(p, q), floor(q, p)); s = (hp > fp + .05) | (hq > fq + .05) if np.ndim(fp) else np.maximum(hp, hq) > -1.5; quads(p[s], q[s], hp[s], hq[s], np.broadcast_to(fp, len(p))[s], np.broadcast_to(fq, len(p))[s], np.full(s.sum(), 3 if under is not None else 1, 'u1'), K[t1[s]])
    if under is not None: WALLS.append(np.c_[V[p], V[q], np.minimum(hp, hq) - RAIL, np.maximum(hp, hq)])
    if under is not None:      # the underside of a deck
        uv, iv = np.unique(F, return_inverse=True); P.append(np.c_[V[uv, 0], under(uv), V[uv, 1]]); I.append(iv.reshape(-1, 3)[:, ::-1] + base); KD.append(np.full(len(F), 3, 'u1')); TK.append(K); base += len(uv)
    P, I, KD, TK = map(np.concatenate, (P, I, KD, TK)); nr = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, I[:, k], nr)
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; flat = np.zeros(len(P), bool); flat[:len(u)] = u // nv == 1; N[flat & (N[:, 1] > .997)] = (0, 1, 0); out = []
    for t in range(nt):
        i = I[TK == t]; k = KD[TK == t]; v, j = np.unique(i, return_inverse=True); out.append(dict(pos=P[v], nrm=N[v], idx=j.reshape(-1, 3), kind=k))
    return out
def merge(tiles, k, m):
    if k not in tiles: tiles[k] = m; return
    a = tiles[k]; m['idx'] = m['idx'] + len(a['pos']); tiles[k] = {n: np.concatenate([a[n], m[n]]) for n in a}

def decks(S, full, rail, lift, level, solids, R, tiles, L_, say):
    D = load('roads')['E']; rnd = np.random.default_rng(4)
    for s_, d in S.items():
        if d['open'].is_empty: continue
        op = d['open']; U = polys(unary_union([full[s_], level.intersection(full[s_].buffer(20))])); near = Near(segs_of(U)); inner = U.buffer(-CAP, quad_segs=2, join_style='mitre').simplify(.1).boundary.intersection(op)
        s = node([op, d['road'].boundary.intersection(op), rail[s_].boundary.intersection(op), inner, cross_lines(d['line'], .6).intersection(op)], keep=True)          # (with the tile borders, so that every tile owns its triangles)
        V, F = cdt(s); c = V[F].mean(1); shapely.prepare(op); ok = shapely.contains_xy(op, *c.T); F, c = F[ok], c[ok]
        kind, cls = np.full(len(F), 2, 'u1'), np.full(len(F), 1); g = d['road']; shapely.prepare(g); m = shapely.contains_xy(g, *c.T); kind[m] = 8; cls[m] = 0; g = rail[s_]; shapely.prepare(g); m = shapely.contains_xy(g, *c.T); kind[m] = 3; cls[m] = 2
        tk = np.floor(c / T).astype(int); names, K = np.unique(tk, axis=0, return_inverse=True); K = K.ravel(); L = land_h(*V.T); e = lift[s_](V); cr = .02 * np.minimum(near(V, 8.), CAP); KB = kerb(V[:, 1]); H = lambda cl, v: L[v] + e[v] + (-KB[v] + cr[v] if cl == 0 else 0 if cl == 1 else np.clip(e[v] * 1.6, .012, RAIL)); bot = L + e - KERB - SLAB
        so = d['solid']; joined = unary_union([so, level]).buffer(.06) if not so.is_empty else level.buffer(.06); shapely.prepare(joined)
        def skip(mid, p, q): return shapely.contains_xy(joined, *mid.T) & ((e[p] < .1) | shapely.contains_xy(so.buffer(.06), *mid.T))
        for n, m in zip(names, assemble(V, F, K, kind, cls, H, len(names), lambda a, b: bot[a], lambda v: bot[v], skip)): merge(tiles, tuple(map(int, n)), m)
    say('decks'); piers(S, lift, level, solids, R, tiles, say)

def box(c, u, hl, hw, y0, y1, kind=3):
    """an upright box: centre, direction, half length and width"""
    n = np.array([-u[1], u[0]]); q = [c + u * a * hl + n * b * hw for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; P, N, I = [], [], []
    for k in range(4):
        a, b = q[k], q[(k + 1) % 4]; m = (a + b) / 2 - c; m = m / np.hypot(*m); j = len(P); P += [(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])]; N += [(m[0], 0, m[1])] * 4; I += [(j, j + 1, j + 2), (j, j + 2, j + 3)]
    for y, s in ((y0, -1), (y1, 1)):
        j = len(P); P += [(a[0], y, a[1]) for a in q]; N += [(0, s, 0)] * 4; I += [(j, j + 1, j + 2), (j, j + 2, j + 3)]
    P, N, I = np.array(P), np.array(N, float), np.array(I); g = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); f = (g * N[I[:, 0]]).sum(1) < 0; I[f] = I[f][:, ::-1]; return dict(pos=P, nrm=N, idx=I, kind=np.full(len(I), kind, 'u1'))
def piers(S, lift, level, solids, R, tiles, say):
    """columns with a cap beam every ~26 m, moved along where a road runs below"""
    pc = R['pc']; shapely.prepare(level); shapely.prepare(R['land']); tall = [p for p in pc if not p['solid']]; trees = STRtree([p['poly'] for p in tall]); n = 0; clear = level.buffer(1.1).union(solids.buffer(.5)); shapely.prepare(clear); hold = {}; last = {}
    for p in tall:
        L = cum(p['p'])[-1]; hold.setdefault((p['edge']), []).append(p)
    for l in hold.values():
        nxt = 9.
        for p in l:
            c = cum(p['p']); 
            while nxt < c[-1] + p['a']:
                s = nxt - p['a']
                if s < 0: nxt += 6; continue
                q, e = at(p['p'], [s], c)[0][:2], np.interp(s, c, p['e']); u = at(p['p'], [min(s + 1, c[-1])], c)[0][:2] - at(p['p'], [max(s - 1, 0)], c)[0][:2]; u /= np.hypot(*u); v = np.array([-u[1], u[0]])
                if e < 2.6: nxt += 8; continue
                g = land_h(*q); top = g + e - KERB - SLAB; w = p['hw'] * 2; k = max(1, int(round(w / 7))); off = [0] if k == 1 else list(np.linspace(-w / 2 + 1.7, w / 2 - 1.7, k)); cs = [q + v * o for o in off]; wet = not R['land'].contains(Point(q))
                bad = any(clear.contains(Point(x)) for x in cs) or any(tall[j]['sheet'] != p['sheet'] and np.interp(0, [0], [tall[j]['e'].mean()]) < e - 1 for j in trees.query(Point(q).buffer(1.5), predicate='intersects'))
                if bad: nxt += 4; continue
                key = q[1] > 3300 and wet; top -= 1.25 if key else 0          # (our long bridge has a box girder under its deck: rail.py)
                ms = [box(q, v, w / 2 - .3, .75, top - 1.1, top + .02)] + [box(x, u, .62 if not wet else .8, .62 if not wet else .8, (g - .3) if not wet else -4., top - 1.05) for x in cs]; n += len(cs)
                for m in ms: merge(tiles, tuple(np.floor(q / T).astype(int).tolist()), m)
                for x in cs: last.setdefault('posts', []).append((*x, .8, g - .3, top))
                nxt += 26 if not wet else 30 if key else 22
    save('piers', np.array(last.get('posts', []))); say('columns', n)
if __name__ == '__main__': main()
