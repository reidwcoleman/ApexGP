"""The rest of the plan: pavements, paths, grass, beach, courts, pools around the roads of regions.py; every place gets exactly one label.  Result: work/plan.pkl, a list of (label, polygon) without overlaps."""
from base import *
from regions import num0
from scipy import ndimage as nd
import photo, cv2
def raster_polys(mask, x0, z0, s, tol=.6, least=14):
    """outlines of a mask as polygons"""
    o = []; cs, h = cv2.findContours(mask.astype('u1'), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if h is None: return Polygon()
    f = lambda c: c[:, 0, :].astype(float) * s + (x0, z0)
    for i, c in enumerate(cs):
        if h[0][i][3] >= 0 or len(c) < 4: continue
        hs = []; k = h[0][i][2]
        while k >= 0:
            if len(cs[k]) > 6: hs.append(f(cs[k]))
            k = h[0][k][0]
        p = polys(shapely.make_valid(Polygon(f(c), hs)))
        if p.area > least: o.append(p)
    return polys(unary_union(o)).simplify(tol)
CH = 1024.          # worked on in squares, several at a time: far faster than the whole plan at once (the squares' borders are tile borders anyway)
def gather():
    """everything the plan is made of, for the whole map"""
    from zones import ZONES; from yards import ISLES
    R = load('regions'); Y = load('yards'); road, svc, lots, med, land, solids = (R[k] for k in ('road', 'svc', 'lots', 'med', 'land', 'solids'))
    pools = [a for a in areas(lambda t: t.get('leisure') == 'swimming_pool' and num0(t.get('layer')) == 0 and t.get('indoor') != 'yes') if a.area > 8] + Y['pools']
    foot = lambda t, *k: t.get('highway') in ('footway', 'path', 'cycleway', 'pedestrian', 'steps') and num0(t.get('layer')) == 0 and not t.get('tunnel') and t.get('indoor') != 'yes' and not t.get('bridge')
    F = [w for w in ways if foot(w['t']) and len(w['p']) > 1]; sub = ('sidewalk', 'crossing', 'traffic_island')
    near_sea = shoreline().buffer(140); shapely.prepare(near_sea); on_sand = lambda w: w['t'].get('surface') in ('sand', 'dirt', 'ground', 'unpaved', 'grass') or w['t']['highway'] == 'path' and w['t'].get('surface') is None and near_sea.contains(Point(w['p'][len(w['p']) // 2]))          # (trodden tracks are no pavement)
    plaza = [area(w) for w in F if w['t']['highway'] == 'pedestrian' and area(w) is not None] + [LineString(w['p']).buffer(7) for w in F if w['t']['highway'] == 'pedestrian' and area(w) is None]
    prom = [LineString(w['p']).buffer(2.4) for w in F if ('walk' in w['t'].get('name', '').lower() or w['t'].get('name', '') == 'Lummus Park Promenade') and w['t'].get('footway') != 'sidewalk']
    V = photo.ndvi(); H_ = V.shape[0] // 2; veg = np.zeros((H_, V.shape[1] // 2), bool); a0 = max(0, int(B[1] - photo.Z0) - 40)
    for r in range(a0, H_, 1500):          # (in strips: the whole picture at once takes a gigabyte)
        a, b = max(r - 12, 0), min(r + 1512, H_); v = nd.uniform_filter(np.array(V[a * 2:b * 2:2, ::2]).astype('f4'), 3); veg[r:min(r + 1500, H_)] = nd.binary_opening(nd.median_filter((v > 142).astype('u1'), 5), iterations=1)[r - a:r - a + 1500]
    return dict(isles=[ZONES[k] for k in ISLES], front=[ZONES['ocean_drive']], road=[road], svc=[svc], lots=[lots], med=[med], land=[land], solids=[solids], blds=[R['blds']], pools=pools, court=[a for a in areas(lambda t: t.get('leisure') == 'pitch' and t.get('sport') in ('tennis', 'basketball', 'pickleball', 'volleyball', 'handball') and t.get('surface') not in ('sand', 'grass'))], walk=[LineString(w['p']).buffer(1.5, quad_segs=3) for w in F if w['t'].get('footway') in sub], other=[LineString(w['p']).buffer(1.25, quad_segs=3) for w in F if w['t'].get('footway') not in sub and w['t']['highway'] != 'pedestrian' and not on_sand(w)], paver=prom + plaza,
        sand=areas(lambda t: t.get('natural') in ('beach', 'sand') and t.get('golf') is None), grass=areas(lambda t: t.get('landuse') == 'grass' or t.get('leisure') in ('garden',) or t.get('natural') in ('scrub', 'wood', 'heath')), park=areas(lambda t: t.get('leisure') in ('park', 'playground', 'dog_park') or t.get('landuse') == 'recreation_ground'),
        dirt=areas(lambda t: t.get('landuse') in ('construction', 'brownfield')), ballast=[LineString(w['p']).buffer(2.3, cap_style='flat') for w in ways if w['t'].get('railway') == 'rail' and not w['t'].get('bridge') and num0(w['t'].get('layer')) == 0 and len(w['p']) > 1]), veg
zone = lambda *b: shapely.box(*b)
DENSE = unary_union([zone(2280, -1450, 3200, 1500), zone(-3700, -1300, -2250, 2700), zone(-3700, 300, -2300, 2700)])
def square(k):
    """the labels of one square: every place gets the first label that wants it"""
    bx0 = shapely.box(k[0] * CH, k[1] * CH, k[0] * CH + CH, k[1] * CH + CH); big = bx0.buffer(24, join_style='mitre'); I = {}
    for n, (g, t) in SRCS.items(): q = t.query(big, predicate='intersects'); I[n] = polys(unary_union([polys(shapely.intersection(g[j], big)) for j in q])) if len(q) else Polygon()
    if I['land'].is_empty: return []
    road, solids = I['road'], I['solids']; level = polys(unary_union([road, I['svc'], I['lots']])); live = polys(unary_union([road, solids]).simplify(1).buffer(28, quad_segs=2)); shapely.prepare(live); out = []; rest = polys(I['land'].intersection(bx0).difference(polys(unary_union([level, solids]))))
    def lab(name, g, least=1.2, thin=.12):
        nonlocal rest
        g = polys(polys(g).intersection(rest)); q = [p for p in parts(g) if p.area > least and p.area / p.length > thin]
        if q: g = polys(unary_union(q)); out.append((name, g)); rest = polys(rest.difference(g))
    def coarse(g):      # full detail beside the roads, less where nobody drives
        o = []
        for p in parts(g):
            if live.intersects(p): o.append(p if p.area > 24 else None)
            elif p.area > 90: o.append(polys(p.simplify(3)))
        return polys(unary_union([p for p in o if p is not None]))
    keys = k[1] * CH >= 4096; lot = KEY['lot'].buffer(1.5)
    if keys: lab('sand', lot.intersection(road.buffer(200)) if not road.is_empty else lot, .5, 0); lab('dirt', road.buffer(1.7, quad_segs=2), .2, 0)          # (no kerbs: a strip of crushed coral beside the asphalt; the lot of the house is sand)
    else: lab('kerb', polys(road.buffer(.16, quad_segs=3, join_style='mitre').difference(road)), .01, 0)
    lab('median', I['med'], 1, .02); lab('pool', I['pools'].difference(I['blds'].buffer(.3))); lab('court', I['court'])
    # city pavements: from the kerb to the mapped pavement and 1.5 m beyond, to the house fronts in the dense quarters
    sw = I['walk']; near = polys(road.union(solids).buffer(5.2, quad_segs=3)); band = unary_union([road.buffer(4.2, quad_segs=3).intersection(DENSE), sw.intersection(near)]); fronts = I['blds'].buffer(2.6, join_style='mitre').intersection(road.buffer(9, quad_segs=3)).intersection(DENSE)
    lab('sidewalk', polys(unary_union([band, sw, fronts.difference(I['isles'])])).buffer(.5, join_style='mitre').buffer(-.5, join_style='mitre').simplify(.2), 1.5); lab('paver', I['paver'].simplify(.05)); lab('path', I['other'].simplify(.06))
    r0, c0 = int(big.bounds[1] - photo.Z0), int(big.bounds[0] - photo.X0); r1, c1 = r0 + int(CH + 48), c0 + int(CH + 48); a, b = max(r0, 0), max(c0, 0); veg = raster_polys(VEG[a:max(r1, 0), b:max(c1, 0)], b + photo.X0, a + photo.Z0, 1., 1.2, 24) if r1 > 0 and c1 > 0 else Polygon()
    lab('sand', I['sand'].difference(veg)); inland = polys(veg.union(I['grass']).union(polys(I['park'].difference(I['sand'])))); lab('ballast', I['ballast']); lab('grass', coarse(inland), 4); lab('dirt', I['dirt'], 20)
    # what is left between the pavement along the kerb and the pavement along the house fronts is pavement too, not a strip of something else in its middle
    bare = polys(rest.difference(I['blds'].buffer(.05, join_style='mitre'))); slit = polys(bare.difference(polys(bare.buffer(-2.7, join_style='mitre').buffer(2.8, join_style='mitre')))).intersection(road.buffer(11, quad_segs=3)).intersection(DENSE); lab('sidewalk', slit, .3, 0)
    # the villas stand on paved terraces in lawns, the hotels of Ocean Drive on paved forecourts: no bare concrete there
    lab('paver', unary_union([I['isles'].intersection(unary_union([I['blds'].buffer(2.6, join_style='mitre'), I['pools'].buffer(1.7, join_style='mitre')])), I['front']]), 1.5); lab('grass', I['isles'], 1.5, .05); out.append(('dirt' if keys else 'concrete', rest)); return out
def main():
    global SRCS, VEG
    import multiprocessing as mp
    S, VEG = gather(); SRCS = {}
    for n, g in S.items(): g = [p for x in g for p in parts(polys(x))]; g = [q for p in g for q in quarter(p)]; SRCS[n] = (g, STRtree(g))
    ks = [(i, j) for i in range(int(B[0] // CH), int(B[2] // CH) + 1) for j in range(int(B[1] // CH), int(B[3] // CH) + 1)]; res = {}
    with mp.get_context('fork').Pool(4) as p:
        for l in p.imap_unordered(square, ks):
            for n, g in l: res.setdefault(n, []).extend(parts(g))
    out = [(n, shapely.multipolygons(res[n]) if n in res else MultiPolygon()) for n in ('kerb', 'median', 'pool', 'court', 'sidewalk', 'paver', 'path', 'sand', 'ballast', 'grass', 'dirt', 'concrete')]; print({n: round(g.area / 1e6, 3) for n, g in out}); save('plan', out)
def quarter(p):
    """big polygons in handy pieces"""
    if shapely.get_num_coordinates(p) < 2500: return [p]
    x0, z0, x1, z1 = p.bounds; m = np.round((x0 + x1) / 512) * 256 if x1 - x0 > z1 - z0 else np.round((z0 + z1) / 512) * 256; h = [shapely.box(x0 - 1, z0 - 1, m, z1 + 1), shapely.box(m, z0 - 1, x1 + 1, z1 + 1)] if x1 - x0 > z1 - z0 else [shapely.box(x0 - 1, z0 - 1, x1 + 1, m), shapely.box(x0 - 1, m, x1 + 1, z1 + 1)]
    if max(x1 - x0, z1 - z0) < 300: return [p]
    return [q for b in h for c in parts(polys(p.intersection(b))) for q in quarter(c)]
if __name__ == '__main__':
    import time; t = time.time(); main(); print(round(time.time() - t, 1), 's')
