"""Buildings: footprints from OpenStreetMap (gaps from the county), heights, kinds, what every wall faces.  -> public/biscayne/geo/buildings.binz"""
from base import *
from regions import num0
from roads import num
from zones import zone_of, IDS
import photo
TYPES = ['deco_hotel', 'med_revival', 'mimo', 'walkup', 'shopfront', 'house', 'villa', 'condo_tower', 'glass_tower', 'hotel_slab', 'garage', 'warehouse', 'civic', 'roof_canopy', 'kiosk', 'arena', 'construction', 'garden_wall', 'stilt_house', 'trailer', 'marina_shed']
KNOWN = {'Panorama Tower': 265, 'Four Seasons Hotel': 240, 'Southeast Financial Center': 233, 'Aston Martin Residences': 249, 'Miami Tower': 191, 'Brickell World Plaza': 148, 'Marquis': 207, 'Wells Fargo Center': 197, '900 Biscayne': 198, 'Brickell City Centre': 30, 'One Thousand Museum': 216, 'Freedom Tower': 78, 'Stephen P. Clark': 155, 'Waldord Astoria': 300, 'Kaseya Center': 42, 'Espirito Santo': 148, '701 Brickell': 137, 'Brickell Flatiron': 224, 'Paramount Miami Worldcenter': 213, 'Biscayne Tower': 150, 'Miami-Dade County Courthouse': 110, 'Continuum': 130, 'Portofino Tower': 148, 'Fontainebleau': 45, 'Frost Museum': 24, 'Loews': 58}
# houses of the mainland without any height in OSM, judged from the aerial photograph (shadow and lean): x, z, metres, kind
EYE = [(-2606, -1268, 12, 11), (-3660, 260, 14, 12), (-3037, -2185, 16, 10), (-2856, -1456, 24, 4), (-3121, -1445, 20, 10), (-2937, 1117, 165, 7), (-2904, 223, 30, 8), (-2747, -2385, 100, 7), (-3107, -507, 25, 10), (-3073, 1618, 45, 9), (-3152, -364, 180, 7), (-3035, 1364, 187, 7), (-3389, 1754, 40, 9), (-3150, -426, 110, 7), (-2982, 232, 22, 4), (-2892, -47, 300, 8), (-2944, 1538, 12, 10), (-3789, 1574, 28, 7), (-3113, -1349, 22, 12), (-2932, 1850, 160, 9), (-2977, -2698, 24, 3),
    (-3477, 1542, 35, 10), (-3178, 828, 130, 7), (-3159, 1919, 30, 10), (-2957, -2536, 13, 10), (-3300, 1427, 224, 7), (-3721, 1892, 42, 9), (-3373, 1524, 36, 10), (-2943, 1625, 14, 10), (-3703, -565, 11, 11), (-3115, 816, 140, 16), (-3006, 1285, 130, 8), (-3604, 1131, 75, 9), (-3266, 1563, 90, 8), (-3357, 2313, 60, 7), (-3685, 59, 18, 3), (-3496, 1253, 95, 9), (-3824, 1653, 32, 7), (-3455, 1441, 8, 4), (-3070, -2530, 22, 10), (-3425, 443, 75, 8), (-3188, 1031, 28, 10), (-3385, 365, 30, 8), (-2838, -2755, 60, 7), (-3766, 1958, 32, 7), (-2605, -2440, 48, 10), (-2946, 365, 24, 8), (-2451, -57, 9, 4),
    (-2398, 1181, 8, 10), (-3742, 653, 14, 10), (-3255, -495, 180, 7), (-2942, 318, 24, 4), (-3057, 877, 40, 9), (-3192, -513, 26, 16), (-3783, 1368, 20, 16), (-3593, 443, 8, 4), (-3555, 579, 10, 11), (-2501, 1083, 14, 3), (-3304, -244, 110, 7), (-3117, -196, 16, 4), (-3851, 1884, 24, 7), (-3087, -508, 45, 9), (-3062, -2706, 26, 3), (-3067, 349, 36, 8), (-2572, -2387, 110, 7), (-3019, 279, 28, 8), (-3200, 1898, 100, 8), (-2981, 274, 26, 8), (-3099, 1947, 120, 7), (-2866, -2317, 24, 3), (-3372, 1474, 40, 7)]
def key_house(b, use, h, r):
    """kind, height to the eaves and floors of a house in the Keys, from what FEMA says it is, its size and its height over all"""
    g, a = b['g'], b['g'].area; e = np.array(shapely.oriented_envelope(g).exterior.coords)[:3] if g.geom_type == 'Polygon' else np.array(shapely.oriented_envelope(g.convex_hull).exterior.coords)[:3]; L, W = sorted(np.hypot(*np.diff(e, axis=0).T))[::-1]; c = g.centroid; bt = b['t'].get('building', 'yes'); yard = min(np.hypot(c.x + 2530, c.y - 6290), np.hypot(c.x + 1560, c.y - 5310)); h = h or 0; occ, u = use
    if bt == 'roof': return 13, 3.2, 1
    if a < 26: return 14, 2.8, 1
    if occ in ('Assembly', 'Education') or u == 'Emergency Response' or b['t'].get('amenity') in ('place_of_worship', 'school', 'fire_station') or bt in ('church', 'school'): return 12, float(np.clip(h, 4.5, 9)), 1
    if yard < 190 and a > 330 and occ != 'Residential': return 20, float(np.clip(h, 8.5, 12)), 1
    if u == 'Manufactured Home' or a < 92 and L / max(W, 1) > 2.35 and h < 5: return 19, 2.9, 1
    if occ == 'Commercial' or bt in ('commercial', 'retail', 'office'): return (4, float(np.clip(h, 4.2, 7.2)), 1 if h < 6.4 else 2) if u != 'Parking' and u != 'Personal and Repair Services' or a < 160 else (11, float(np.clip(h, 4.6, 7.5)), 1)
    if occ in ('Industrial', 'Utility and Misc') or u == 'General Services' and a > 220: return 11, float(np.clip(h, 4.6, 8)), 1
    if a > 420 and (u in ('Multi - Family Dwelling', 'Temporary Lodging', 'Institutional Dormitory') or bt in ('hotel', 'apartments')) or a > 700: n = 3 if h > 10 else 2 if h > 6 else 1; return 3, n * 3.1 + .5, n
    if (h > 6.1 or not h and r < .4) and a > 48: return 18, float(np.clip((h or 7.4) - 1.7, 5.3, 7.9)), 2
    n = 2 if h > 7.6 else 1; return 5, float(np.clip((h or 4.8) - 1.4, 3., 3.9 if n == 1 else 6.4)), n
def split_holes(p):
    """rings only: a footprint with a courtyard is cut in two through the courtyard"""
    if not p.interiors: return [p]
    c = Polygon(p.interiors[0]).centroid; x0, z0, x1, z1 = p.bounds; o = []
    cuts = (shapely.box(x0 - 1, z0 - 1, x1 + 1, c.y), shapely.box(x0 - 1, c.y, x1 + 1, z1 + 1)) if z1 - z0 > x1 - x0 else (shapely.box(x0 - 1, z0 - 1, c.x, z1 + 1), shapely.box(c.x, z0 - 1, x1 + 1, z1 + 1))
    for b in cuts:
        for q in parts(polys(p.intersection(b))):
            if q.area > 6: o += split_holes(q)
    return o
def tidy(p):
    q = p.simplify(.25); q = q if q.is_valid and q.area > .7 * p.area else p; return q
def main():
    R = load('regions'); recs = []
    def rec(g, t, part=False):
        g = polys(shapely.make_valid(g))
        if g.is_empty: return
        lv, h = num(t.get('building:levels')), num(t.get('height') or t.get('building:height')); mh = num(t.get('min_height')); ml = num(t.get('building:min_level')); recs.append(dict(g=g, t=t, h=h, lv=lv, base=mh if mh is not None else ml * 3.4 if ml else 0., part=part, name=t.get('name') or ''))
    for w in ways:
        t = w['t']; a = area(w)
        if a is None: continue
        if 'building' in t and t['building'] != 'no' and num0(t.get('layer')) >= 0 and t.get('location') != 'underground': rec(a, t)
        elif 'building:part' in t and t['building:part'] != 'no': rec(a, t, True)
    for r in rels:
        if 'building' in r['t'] and r['t']['building'] != 'no': rec(r['poly'], r['t'])
    # parts replace the outline they stand in; what they leave open becomes the podium
    pt = [r for r in recs if r['part']]; tr = STRtree([r['g'] for r in pt]); out = []
    for r in recs:
        if r['part'] or r['t'].get('building') == 'lifeguard_tower': continue
        j = [k for k in tr.query(r['g'], predicate='intersects') if pt[k]['g'].intersection(r['g']).area > .5 * pt[k]['g'].area]
        if j:
            U = unary_union([pt[k]['g'] for k in j if pt[k]['base'] < 3]); left = polys(r['g'].difference(U.buffer(.2)))
            for k in j:
                pt[k]['used'] = 1; pt[k]['name'] = pt[k]['name'] or r['name']
                if pt[k]['h'] is None and pt[k]['lv'] is None: pt[k]['h'], pt[k]['lv'] = r['h'], r['lv']
                pt[k]['t'] = {**r['t'], **pt[k]['t']}
            hs = [pt[k]['h'] or (pt[k]['lv'] or 3) * 3.4 for k in j]
            if left.area > max(25, .06 * r['g'].area): out.append({**r, 'g': left, 'h': min(min(hs), r['h'] or 99, 24.), 'lv': None})
        else: out.append(r)
    out += [r for r in pt if 'used' in r]
    # the county's footprints where OSM has nothing
    cb = json.load(open(SRC + 'houses_all.json'))['features']; tr = STRtree([r['g'] for r in out]); near = polys(R['road'].buffer(1)); shapely.prepare(near); add = 0
    kf = [f for f in cb if 'keys' in f['properties']]; kg = [polys(shapely.make_valid(shapely.transform(shapely.from_geojson(json.dumps(f['geometry'])), lambda c: np.c_[(c[:, 0] - LON0) * KX, -(c[:, 1] - LAT0) * KZ]))) for f in kf]; kt = STRtree(kg)
    for f in cb:
        g = polys(shapely.make_valid(shapely.transform(shapely.from_geojson(json.dumps(f['geometry'])), lambda c: np.c_[(c[:, 0] - LON0) * KX, -(c[:, 1] - LAT0) * KZ])))
        if g.area < (14 if 'keys' in f['properties'] else 60) or len(tr.query(g, predicate='intersects')) or near.intersects(g): continue
        add += 1; hh = f['properties'].get('HEIGHT') or 0; out.append(dict(g=g, t={'building': 'yes'}, h=hh * .3048 if hh > 6 else None, lv=None, base=0., part=False, name=''))
    print('county added', add)
    rk = np.random.default_rng(77); nk = {}
    for r in out:          # the Keys: what stands on the lot of the house, or is far too big for one, is gone; all others get their kind
        c = r['g'].centroid
        if c.y < 4300: continue
        if r['g'].distance(KEY['lot']) < 6 or KEY['cut'].contains(c) is False: r['gone'] = 1; continue
        j = kt.query(r['g'], predicate='intersects'); j = max(j, key=lambda k: kg[k].intersection(r['g']).area, default=None); pr = kf[j]['properties'] if j is not None else {}; r['kt'] = key_house(r, (pr.get('occ'), pr.get('use')), r['h'] or pr.get('h'), rk.random()); r['h'], r['lv'] = r['kt'][1], None; nk[TYPES[r['kt'][0]]] = nk.get(TYPES[r['kt'][0]], 0) + 1
    out = [r for r in out if 'gone' not in r]; print('houses of the Keys', nk)
    # judged by eye; and towers whose outline is the whole block: a garage podium with a slimmer tower on it
    tr = STRtree([r['g'] for r in out]); eye = {}
    for x, z, h, k in EYE:
        for j in tr.query(Point(x, z).buffer(6), predicate='intersects')[:1]: out[j]['h'] = out[j]['h'] or h; eye[j] = k; out[j]['eye'] = k
    more = []; split = 0
    for r in out:
        h = max([v for k, v in KNOWN.items() if k.lower() in r['name'].lower() and v > 100] + [r['h'] or (r['lv'] or 0) * 3.35]); a = r['g'].area
        if r['part'] or r['base'] or h < 52 or a < 2300 or r['t'].get('building') in ('parking', 'stadium'): more.append(r); continue
        q = np.array(shapely.oriented_envelope(max(parts(r['g']), key=lambda p: p.area)).exterior.coords)[:4]; u, v = q[1] - q[0], q[2] - q[1]
        if np.hypot(*u) < np.hypot(*v): u, v = v, -u
        L, W = np.hypot(*u), np.hypot(*v); u, v = u / L, v / W; c = np.array(r['g'].representative_point().coords[0]) * .35 + q.mean(0) * .65; l, w = min(L * .74, 58 if h < 180 else 48), min(W * .72, 31 if h < 180 else 38); t = Polygon([c + u * l / 2 * i + v * w / 2 * j for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]).intersection(r['g']); t = max(parts(polys(t)), key=lambda p: p.area, default=None)
        if t is None or t.area < 350: more.append(r); continue
        split += 1; pod = float(np.clip(h * .17, 13, 34)); more += [{**r, 'h': pod, 'lv': None, 'eye': 10 if r['t'].get('building') != 'office' else 4, 'name': ''}, {**r, 'g': t, 'h': h, 'base': pod - .1, 'part': True}]
    out = more; print('towers on podiums', split)
    # single rings on land
    B_ = []
    for r in out:
        for p in parts(r['g']):
            p = Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > 14])
            if p.area < 12 or not LAND.buffer(8).contains(p.centroid): continue
            for q in split_holes(p): q = tidy(q); B_.append({**r, 'g': q, 'a': q.area}) if q.area >= 9 else None
    G = [b['g'] for b in B_]; tr = STRtree(G); dead = set()
    for i, j in zip(*tr.query(G, predicate='intersects')):
        if i >= j or i in dead or j in dead: continue
        a, b = B_[i], B_[j]; v = G[i].intersection(G[j]).area
        if v < 1: continue
        s, l = (i, j) if G[i].area < G[j].area else (j, i)
        if v > .6 * G[s].area and B_[s]['base'] < 3 and not (B_[s]['h'] or 0) > (B_[l]['h'] or 0) + 4: dead.add(s)
    B_ = [b for i, b in enumerate(B_) if i not in dead]
    # streets that run below a house: the house keeps its legs beside the lanes and goes on 5.6 m above them
    lanes = unary_union([LineString(q[:, :2]).buffer(2.1, cap_style='flat') for q, *_ in load('lines') if q[:, 2].max() < 1]); shapely.prepare(lanes); mono = STRtree([LineString(w['p']) for w in ways if w['t'].get('railway') in ('monorail', 'subway')]); o = []; cutn = 0
    for b in B_:
        g = b['g']
        if b['t'].get('building') == 'train_station' and len(mono.query(g.buffer(4), predicate='intersects')): b['base'] = 5.8; b['h'] = 12.2; b['t'] = {**b['t'], 'building:part': 'roof'}; o.append(b); continue          # platforms of the elevated lines
        v = g.intersection(lanes).area if b['base'] < 5 and lanes.intersects(g) else 0
        if v < 1.: o.append(b); continue
        cutn += 1; h = b['h'] or (b['lv'] or 0) * 3.5; on = b['t'].get('building') == 'roof'
        if on: b['base'] = max(b['base'], 5.); b['h'] = max(h, 5.8); o.append(b); continue
        for p in parts(polys(g.difference(lanes))): o.append({**b, 'g': tidy(p), 'a': p.area}) if p.area > 12 else None
        if h > 9: o += [{**b, 'g': tidy(p), 'a': p.area, 'base': 5.6} for p in parts(polys(g.intersection(lanes))) if p.area > 6]
    B_ = o; print('houses over streets', cutn); G = [b['g'] for b in B_]; tr = STRtree(G); cx = np.array([g.representative_point().coords[0] for g in G]); zn = zone_of(cx[:, 0], cx[:, 1]); rnd = np.random.default_rng(7); shops = STRtree([Point(n['p']) for n in nodes if 'shop' in n['t'] or n['t'].get('amenity') in ('restaurant', 'cafe', 'bar', 'fast_food', 'bank', 'pharmacy', 'nightclub')])
    # heights
    given = np.array([b['h'] if b['h'] else (b['lv'] * (3.6 if b['lv'] < 5 else 3.35) + 1 if b['lv'] else np.nan) for b in B_], float)
    for i, b in enumerate(B_):
        for k, v in KNOWN.items():
            if k.lower() in b['name'].lower() and not b['part'] and not b['base'] and (np.isnan(given[i]) or given[i] < v * .6) and b['a'] > 300: print('height by name', b['name'], given[i], '->', v); given[i] = v
    print('heights given', np.isfinite(given).sum(), 'of', len(B_)); ctr = STRtree(shapely.points(cx)); H = given.copy()
    for i in np.flatnonzero(np.isnan(given)):
        j = ctr.query(Point(cx[i]), predicate='dwithin', distance=70); j = j[np.isfinite(given[j])]; a = B_[i]['a']; z = IDS[zn[i]]; bt = B_[i]['t'].get('building'); r = rnd.random()
        if bt == 'roof' or bt in ('shed', 'garage', 'garages', 'service') or a < 40: H[i] = 3.2 + r; continue
        like = [given[k] for k in j if .45 < B_[k]['a'] / a < 2.2 and given[k] < 40]
        H[i] = float(np.median(like)) if len(like) > 2 else {'star_island': 8.5, 'palm_island': 8, 'venetian': 7.5, 'sunset_isles': 8, 'south_beach': 8.2, 'ocean_drive': 11, 'south_pointe': 9, 'downtown': 13, 'brickell': 11}.get(z, 6.) * (.85 + .4 * r)
        if bt in ('detached', 'house'): H[i] = min(H[i], 8.6)
    H = np.maximum(H, np.array([b['base'] for b in B_]) + 2.4); H = np.clip(H, 2.6, 270)
    ty = np.zeros(len(B_), 'u1'); n5 = xz(25.7743, 0)[1]; n23 = xz(25.7995, 0)[1]
    A = photo.rgb(); roof = np.zeros((len(B_), 3), 'u1')
    for i, b in enumerate(B_):
        x0, z0, x1, z1 = G[i].bounds; g = G[i].buffer(-1.2); g = G[i] if g.is_empty else g; xs, zs = np.meshgrid(np.arange(x0, x1, .7), np.arange(z0, z1, .7)); m = shapely.contains_xy(g, xs.ravel(), zs.ravel()); r, c = photo.px(xs.ravel()[m], zs.ravel()[m]); roof[i] = np.median(A[r, c], 0) if len(r) else (190, 188, 182)
    red = (roof[:, 0].astype(int) - roof[:, 2] > 38)
    for i, b in enumerate(B_):
        t, h, a, z, nm, r = b['t'], H[i] - b['base'], b['a'], IDS[zn[i]], b['name'].lower(), rnd.random(); bt = t.get('building', 'yes'); shop = len(shops.query(G[i].buffer(3), predicate='intersects')); x, zz = cx[i]; c = None; res = bt in ('apartments', 'residential') or 'condo' in nm
        beach = z in ('ocean_drive', 'south_beach', 'south_pointe')
        if 'kt' in b: c = b['kt'][0]
        elif 'eye' in b: c = b['eye'] if h < 200 or b['eye'] != 10 else 7
        elif bt == 'roof' or t.get('building:part') == 'roof': c = 13
        elif bt == 'construction' or 'construction' in t: c = 16
        elif bt in ('parking', 'garages') or t.get('amenity') == 'parking' or 'garage' in nm or 'parking' in nm: c = 10
        elif bt in ('kiosk', 'shed', 'toilets', 'service') or a < 32: c = 14
        elif bt in ('stadium', 'arena') or 'kaseya center' in nm or 'arena' in nm: c = 15
        elif bt in ('school', 'church', 'university', 'museum', 'train_station', 'civic', 'public', 'hospital', 'government', 'cruise_terminal') or t.get('amenity') in ('school', 'place_of_worship', 'courthouse', 'library', 'police', 'theatre', 'townhall', 'cruise_terminal') or 'museum' in nm or 'convention center' in nm: c = 12
        elif x > 1100 and zz > 1300 and x < 2700: c = 7 if h > 26 else 1          # Fisher Island
        elif h > 38: c = 7 if (res or beach or z in ('edgewater', 'brickell_key', 'venetian') or (bt != 'office' and r < .55 and 'plaza' not in nm and 'center' not in nm and 'tower' not in nm)) else 9 if bt == 'hotel' or 'hotel' in nm else 8
        elif bt in ('house', 'detached') or z in ('star_island', 'palm_island', 'venetian', 'sunset_isles') and h < 14: c = 6 if a > 330 or z in ('star_island', 'palm_island') and a > 150 else 5
        elif bt in ('industrial', 'warehouse') or z == 'port' and a > 200 or z in ('wynwood', 'overtown') and a > 700 and h < 12: c = 11
        elif beach and n23 - 60 < zz < n5 and h < 40:
            esp = -1132 < zz < -1068 and x > 2590          # Española Way, the 'Spanish village' of 1925
            if esp or red[i] and r < .7: c = 1
            elif x > xz(0, -80.1345)[0]: c = 0 if h > 7 or z == 'ocean_drive' else 4 if shop else 0
            elif x > xz(0, -80.1395)[0]: c = 4 if shop and h < 10 else 3 if r < .7 else 0
            else: c = 9 if h > 24 else 4 if shop else 3 if r < .75 else 2
        elif beach: c = 9 if h > 22 else 0 if r < .3 and x > 2450 else 2 if r < .42 else 4 if shop else 3
        elif h > 20: c = 9 if bt == 'hotel' or 'hotel' in nm else 7 if res or r < .5 else 8
        elif shop or bt in ('retail', 'commercial', 'office') or z in ('downtown', 'bayfront'): c = 4
        elif a < 260: c = 5
        elif a > 1500: c = 4 if h < 8 else 10 if r < .3 else 9 if r < .55 else 3
        else: c = 3 if r < .75 else 2
        ty[i] = c
    # walls: anticlockwise from above, what they face
    level = R['road']; shapely.prepare(level); rd = load('roads')['E']; big = STRtree([LineString(e['p'][:, :2]) for e in rd]); rank = np.array([e['cls'] for e in rd]); pts, start, front, gap = [], [0], [], []; hs = H
    for i, b in enumerate(B_):
        p = np.array(G[i].exterior.coords)[:-1]; ar = (p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum(); p = p[::-1] if ar > 0 else p; pts.append(p); start.append(start[-1] + len(p))
    P = np.concatenate(pts); own = np.repeat(np.arange(len(B_)), np.diff(start)); nx_ = np.concatenate([np.roll(p, -1, 0) for p in pts]); d = nx_ - P; L = np.hypot(*d.T); u = d / np.maximum(L, 1e-6)[:, None]; nrm = np.c_[-u[:, 1], u[:, 0]]        # outward for this winding
    base = np.array([b['base'] for b in B_]); gaps = []
    for f in (.25, .5, .75):
        o = P + d * f; ray = shapely.linestrings(np.stack([o + nrm * .05, o + nrm * 60], 1)); a, j = tr.query(ray, predicate='intersects'); k = (own[a] != j) & (hs[j] > base[own[a]] + 2) & (base[j] < base[own[a]] + 3); a, j = a[k], j[k]; dist = shapely.distance(shapely.points(o[a]), shapely.intersection(ray[a], np.array(G)[j])); g = np.full(len(P), 60.); np.minimum.at(g, a, dist); gaps.append(g)
    gap = np.median(gaps, 0); o = (P + nx_) / 2; ray = shapely.linestrings(np.stack([o, o + nrm * np.minimum(gap, 22)[:, None]], 1)); st = shapely.intersects(level, ray); front = np.where(gap < 1.5, 0, 1); front[st & (gap > 5)] = 2
    i2 = np.flatnonzero(front == 2); e2 = big.query_nearest(shapely.points(o[i2] + nrm[i2] * 8), all_matches=False)[1]; rk = rank[e2] - L[i2] / 80; best = {}
    for i, k, l in zip(i2, rk, L[i2]):
        if l > 2.5: best[own[i]] = min(best.get(own[i], 99), k)
    for i, k in zip(i2, rk):
        if k <= best.get(own[i], -9) + .3: front[i] = 3
    yb = np.array([min(land_h(*p.T)) for p in pts]) - .05; fl = np.clip(np.round((H - base) / np.where(np.isin(ty, (4, 8, 11, 12)), 4., np.where(H > 40, 3.3, 3.45))), 1, 90)
    for i, b in enumerate(B_):
        if 'kt' in b: fl[i] = b['kt'][2]
        elif b['lv'] and not b['part']: fl[i] = np.clip(b['lv'], 1, 90)
    roof_, front_, gap_, seeds = roof, front, gap, rnd.integers(0, 65535, len(B_)).astype('u2'); nb = len(B_)
    # garden walls of the villas (work/yards.pkl): one thin house for every straight piece, its street side first.  floors: 1 = a gate at its left end (seen from the street), 2 = at its right end, 4 = low wall with rails
    Y = load('yards'); gp = np.array([g[:2] for g in Y['gates']]).reshape(-1, 2); W = []
    for c, kind, v in Y['walls']:
        c = c[::-1] if level.distance(Point(side(c, -.5)[len(c) // 2])) > level.distance(Point(side(c, .5)[len(c) // 2])) else c          # street on the left of the line
        c = shapely.get_coordinates(LineString(c).simplify(.3)); a_, b_ = side(c, 0), side(c, .28); m = len(c) - 1
        for k in range(m):
            if np.hypot(*(c[k + 1] - c[k])) < 1.2: continue
            q = np.array([a_[k], a_[k + 1], b_[k + 1], b_[k]]); ar = (q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum(); lo, hi = (np.hypot(*(gp - c[j]).T).min() < 1.3 if len(gp) else False for j in (k, k + 1))
            if ar > 0: q = q[[1, 0, 3, 2]]; lo, hi = hi, lo
            W.append((q, 1 * lo + 2 * hi + 4 * kind, (v * 7919 + 13) % 65535))
    if W:
        Q_ = np.array([w[0] for w in W]); m = len(W); wz = zone_of(*Q_.mean(1).T); wy = land_h(*Q_.reshape(-1, 2).T).reshape(m, 4).min(1) - .02; P = np.concatenate([P, Q_.reshape(-1, 2)]); start = start + [start[-1] + 4 * (k + 1) for k in range(m)]; f8 = lambda a, b: np.concatenate([a, b]); yb, base, H, fl, ty, zn, roof_, front_, gap_, seeds, cx = f8(yb, wy), f8(base, np.zeros(m)), f8(H, np.full(m, 1.9)), f8(fl, [w[1] for w in W]), f8(ty, np.full(m, 17, 'u1')), f8(zn, wz), f8(roof_, np.full((m, 3), 225, 'u1')), f8(front_, np.tile([2, 1, 1, 1], m)), f8(gap_, np.full(4 * m, 20.)), f8(seeds, np.array([w[2] for w in W], 'u2')), f8(cx, Q_.mean(1)); G = list(G) + [Polygon(q) for q in Q_]; print('garden walls', m)
    names = {int(i): b['name'] for i, b in enumerate(B_) if b['name'] and (H[i] > 60 or ty[i] in (12, 15))}
    bx.write(OUT + 'buildings.binz', dict(pts=(np.round(P * 64) / 64).astype('f4'), start=np.array(start, 'u4'), base=(np.round((yb + base) * 128) / 128).astype('f4'), height=(np.round((H - base) * 32) / 32).astype('f4'), floors=fl.astype('u1'), type=ty, seed=seeds, zone=zn.astype('u1'), roof=roof_, tile=np.floor(cx / T).astype('i2'), front=front_.astype('u1'), gap=(np.round(gap_ * 8) / 8).astype('f4')), dict(types=TYPES, zones=IDS, names=names), small=dict(pts=1 / 64, start='delta', base=1 / 128, height=1 / 32, roof='delta', tile='delta', gap=1 / 8))
    save('buildings', dict(G=G, H=H, base=yb + base, type=ty, zone=zn)); print('buildings', nb, 'walls', len(P), 'types', {TYPES[k]: int((ty == k).sum()) for k in range(len(TYPES))}, 'fronts', np.bincount(front), 'tallest', sorted(zip(H[:nb].round(), [b['name'] for b in B_]))[-14:], os.path.getsize(OUT + 'buildings.binz') / 1e6, 'MB')
if __name__ == '__main__': main(); import runpy; runpy.run_path('tools/biscayne/geo/correct.py')  # (single houses put right, walls on shopping streets marked)
