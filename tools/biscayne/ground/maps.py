"""What the ground's shaders need to know beyond the triangles, from the geo builder's work files (assets-src/biscayne/geo/work):
 lines.binz   road edges, edges between hard and soft ground, lanes: straight pieces sorted by tile (the loader paints distance maps from them)
 decals.binz  covers, grates, patches, cracks, laid out once for the whole city
 shore.json   where the sea begins at every z of the ocean beach
 water.webp   colour of the water from the aerial photograph without boats, wakes and land (rgb), and how deep it is (alpha: 255 = shore, 0 = 80 m out and more)
Run: tools/biscayne/heavy.sh cpu assets-src/biscayne/venv/bin/python tools/biscayne/ground/maps.py [lines decals shore water]"""
import os, sys
sys.path[:0] = ['tools/biscayne/geo', 'tools/biscayne']
from base import *
DST = os.environ.get('GROUND_OUT', 'public/biscayne/ground/'); os.makedirs(DST, exist_ok=True); T = 256
def segs(g):
    """edges with the inside on their left (x to the right, z up)"""
    from shapely.geometry.polygon import orient
    o = []
    for q in shapely.get_parts(shapely.get_rings([orient(p, 1.) for p in shapely.get_parts(g)])): c = shapely.get_coordinates(q); o.append(np.c_[c[:-1], c[1:]])
    return np.concatenate(o)
def by_tile(s, tiles, extra=None):
    """each piece belongs to the tile of its middle; long ones are cut"""
    L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]); k = np.maximum(np.ceil(L / 60).astype(int), 1); i = np.repeat(np.arange(len(s)), k); j = np.concatenate([np.arange(n) for n in k]) if len(k) else i; t0, t1 = (j / k[i])[:, None], ((j + 1) / k[i])[:, None]; a, b = s[i, :2], s[i, 2:4]; r = np.c_[a + (b - a) * t0, a + (b - a) * t1]
    c = np.floor((r[:, :2] + r[:, 2:]) / 2 / T).astype(int); key = {t: n for n, t in enumerate(tiles)}; q = np.array([key.get((x, z), -1) for x, z in c]); ok = q >= 0; o = np.argsort(q[ok], kind='stable'); st = np.searchsorted(q[ok][o], np.arange(len(tiles) + 1)); return r[ok][o].astype('f4'), st.astype('u4'), (extra[i][ok][o] if extra is not None else None)
def whole(g):
    """without the hair-thin slits where two regions meet: both of their edges lie on one line, no dot could tell which side it is on, and the gutter's concrete was drawn in loops all over the junction"""
    cl = g.buffer(.1, join_style='mitre', mitre_limit=2).buffer(-.1, join_style='mitre', mitre_limit=2); thin = lambda q: q.area < .12 * q.length / 2
    add = [p.buffer(.01) for p in shapely.get_parts(cl.difference(g)) if p.geom_type == 'Polygon' and p.length > 1]; g = polys(unary_union([g, *add])); n = 0; o = []
    for p in shapely.get_parts(g): h = [r for r in p.interiors if not thin(shapely.Polygon(r))]; n += len(p.interiors) - len(h); o.append(shapely.Polygon(p.exterior, h))
    print('slits closed', len(add), 'thin holes', n); return unary_union(o)
def lines():
    tiles = [tuple(t) for t in json.load(open(OUT + 'map.json'))['tiles']]; R, plan = load('regions'), dict(load('plan')); road = whole(polys(unary_union([R['road'], R['solids']]))).simplify(.03)
    edge = segs(road); soft = segs(polys(unary_union([plan[k] for k in ('grass', 'sand', 'dirt', 'ballast', 'median')])).simplify(.25))[:, [2, 3, 0, 1]]; print('edges', len(edge), len(soft))
    n, meta = bx.read(OUT + 'net.binz'); P, S = n['lp'], n['ls']; rows, ex = [], []; g = land_h(P[:, 0], P[:, 2])
    for l in range(len(S) - 1):
        p = P[S[l]:S[l + 1]]
        if len(p) < 2 or n['cls'][l] > 4: continue
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]; low = (p[:, 1] - g[S[l]:S[l + 1]]) < 2.6; stop = n['sig'][l] >= 0 or n['stop'][l] == 1
        # keep only the corners a lane really has
        q = p[:, [0, 2]]; keep = [0]
        for i in range(1, len(q) - 1):
            a = q[keep[-1]]; u = q[i + 1] - a; w = q[i] - a
            if abs(u[0] * w[1] - u[1] * w[0]) / max(np.hypot(*u), 1e-6) > .05 or d[i] - d[keep[-1]] > 14 or low[i] != low[keep[-1]]: keep.append(i)
        keep.append(len(q) - 1)
        for a, b in zip(keep[:-1], keep[1:]):
            if low[a]: rows.append([*q[a], *q[b]]); br = lambda x: np.clip(1 - (d[-1] - x) / 45, 0, 1) if stop else 0.; ex.append([br(d[a]) * 255, br(d[b]) * 255, 255 if n['kind'][l] == 1 else 0])
    e, es, _ = by_tile(edge, tiles); s, ss, _ = by_tile(soft, tiles); a, as_, x = by_tile(np.array(rows), tiles, np.array(ex)); q, q2 = (1 / 32,) * 4, (1 / 8,) * 4
    # quays and banks: walls for whoever swims against them
    b = segs(LAND.simplify(.4)); m = (b[:, :2] + b[:, 2:]) / 2; k = (m[:, 0] > B[0] + 1) & (m[:, 0] < B[2] - 1) & (m[:, 1] > B[1] + 1) & (m[:, 1] < B[3] - 1); sh = np.array(json.load(open(OUT + 'water.json'))['beach']); st_ = LineString(sh).buffer(15); shapely.prepare(st_); k &= ~shapely.contains_xy(st_, *m.T); b, m = b[k], m[k]; sea = np.c_[b, np.full(len(b), -4.), land_h(m[:, 0], m[:, 1]) - .06].astype('f4')
    bx.write(DST + 'lines.binz', dict(edge=e, edgeStart=es, soft=s, softStart=ss, lane=a, laneStart=as_, laneInfo=x.astype('u1'), sea=sea), dict(tiles=tiles), small=dict(edge=q, soft=q2, lane=q2, sea=(1 / 32,) * 6)); print('lines', len(e), len(s), len(a), os.path.getsize(DST + 'lines.binz') / 1e6, 'MB')
COVER, STORM, COVER2, BOXLID, GRATE, PATCH, DAMAGE, SEAL, SEAL2, CRACK, SLABLID, CRACK2, BIKE, CHEVRON, STREAKS, SPRAY = range(16)   # (the last four: decals2.py)
def decals():
    from sample import World
    W = World(); E = load('roads')['E']; rng = np.random.default_rng(11); rows = []; road = load('regions')['road']; shapely.prepare(road); inner = road.buffer(-.9); shapely.prepare(inner)
    def put(x, z, near, yaw, sx, sz, t, seed=None): rows.append((x, z, near, yaw, sx, sz, t, rng.random() if seed is None else seed))
    for i, e in enumerate(E):
        L = cum(e['p'][:, :2])[-1]
        if e['cls'] == 5 or L < 8: continue
        q = np.c_[e['p'][:, :2], e['e']]; wl, wr = e['wl'], e['wr']; high = np.max(e['e']) > 1.5; bad = np.clip(rng.beta(1.6, 2.6) * (1.1 if e['cls'] >= 3 else .7), 0, 1); off = np.array(e['off']); lw = e['lw']
        def at_(s, o): a = at(q, [s, min(s + .5, L)]) if s + .5 < L else at(q, [s - .5, s]); u = a[1, :2] - a[0, :2]; u = u / max(np.hypot(*u), 1e-6); c = at(q, [s])[0]; return c[0] - u[1] * o, c[1] + u[0] * o, c[2], np.arctan2(u[0], u[1])
        def spots(gap, lo=4): s = lo + rng.random() * gap; o = []; 
        def every(gap):
            s = rng.random() * gap + 3
            while s < L - 3: yield s; s += gap * rng.uniform(.5, 1.6)
        if high:      # bridges only get tyre-worn cracks and small patches
            for s in every(60): x, z, y, a = at_(s, rng.uniform(-max(wl - 1.5, 0), max(wr - 1.5, .01))); put(x, z, y, a, rng.uniform(.5, 1.2), rng.uniform(.8, 2.5), PATCH)
            continue
        for s in every(46): x, z, y, a = at_(s, rng.choice(off) + rng.choice([-.1, .1, lw / 2 - .7])); put(x, z, y, a + rng.random() * .6, .72, .72, rng.choice([COVER, COVER, STORM, COVER2]))
        for s in every(38 / (.25 + bad)):
            o = rng.choice(off) + rng.normal() * .6; w = rng.uniform(.8, 2.4); x, z, y, a = at_(s, o); put(x, z, y, a, w, w * rng.uniform(.7, 2.4), PATCH if rng.random() < .8 else DAMAGE)
        if rng.random() < .35 * (.4 + bad) and L > 25:      # a trench for a pipe: along the lane, or right across the street
            s = rng.uniform(6, L - 12)
            if rng.random() < .5:
                o = rng.choice(off) + rng.uniform(-1, 1); n = int(min((L - s - 5) / 4, rng.integers(2, 7))); 
                for k in range(n): x, z, y, a = at_(s + k * 3.9, o); put(x, z, y, a, .75, 4., PATCH, .37)
            else:
                k0 = -wl + .8
                while k0 < wr - .8: w = min(3., wr - .5 - k0); x, z, y, a = at_(s, k0 + w / 2); put(x, z, y, a, w + .02, .8, PATCH, .41); k0 += w
        for s in every(15 / (.12 + bad)):
            seam = rng.random() < .6 and len(off) > 1; o = (rng.choice(off) + lw / 2 if seam else rng.uniform(-max(wl - 2, 0), max(wr - 2, .01))); x, z, y, a = at_(s, o); w = rng.uniform(2.6, 4.); put(x, z, y, a + (np.pi / 2 if seam or rng.random() < .3 else 0) + rng.normal() * .05, w, w, rng.choice([SEAL, SEAL2]) if rng.random() < .55 else rng.choice([CRACK, CRACK2]))
        for sg, w in ((1, wr), (-1, wl)):
            for s in every(70): x, z, y, a = at_(s, sg * (w - .36)); put(x, z, y, a + np.pi / 2, 1.25, .72, GRATE)
            for s in every(34): x, z, y, a = at_(s, sg * (w + rng.uniform(.8, 1.4))); put(x, z, y, a, .62, .62, rng.choice([BOXLID, SLABLID]))
    # Dec 26: bicycles and chevrons on the green lanes, tyres' streaks before the lights, what pipe men spray
    green = []
    for ix, iz in json.load(open(OUT + 'map.json'))['tiles']:
        g, _ = bx.read(f'{OUT}g_{ix}_{iz}.binz')
        if 'midx' in g and len(g['midx']): t_ = np.asarray(g['midx']).reshape(-1, 3); t_ = t_[np.asarray(g['mcol'])[t_[:, 0]] == 2]; p = np.asarray(g['mpos'], float).reshape(-1, 3)[:, [0, 2]] + (ix * 256, iz * 256); a = p[t_]; green.append(a[np.abs((a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0])) > .002])
    green = np.concatenate(green); GT = STRtree(shapely.polygons(np.concatenate([green, green[:, :1]], 1))); on = lambda x, z: len(GT.query(Point(x, z), predicate='intersects')) > 0; n_, _ = bx.read(OUT + 'net.binz'); P_, S_ = n_['lp'].astype(float), n_['ls'].astype(int); had = []
    for l in range(len(S_) - 1):
        p = P_[S_[l]:S_[l + 1]]
        if n_['kind'][l] or n_['cls'][l] > 4 or len(p) < 3 or p[:, 1].max() > 5: continue
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]; w = float(n_['width'][l])
        def lane(s): a, b = (np.array([np.interp(v, d, p[:, k]) for k in range(3)]) for v in (max(s - .5, 0), min(s + .5, d[-1]))); u = (b - a)[[0, 2]]; return (a + b) / 2, u / max(np.hypot(*u), 1e-6)
        s = 9 + rng.random() * 6
        while s < d[-1] - 6:
            c, u = lane(s); s += 2.5; hit = False
            for sg in (1, -1):
                n = np.array([-u[1], u[0]]) * sg; e = [on(*(c[[0, 2]] + n * (w / 2 + v))) for v in (.4, 1.2, 1.9, 2.3)]
                if not all(e[:2]): continue
                two = all(e); q = c[[0, 2]] + n * (w / 2 + (.72 if two else .95))
                if any((q[0] - h[0]) ** 2 + (q[1] - h[1]) ** 2 < 17 ** 2 for h in had): continue
                had.append(q); 
                for o, back in ((0, sg < 0), (1.25, sg > 0)) if two else ((0, False),):
                    f = -u if back else u; v = q + n * o; ya = np.arctan2(f[0], f[1]) + np.pi; put(v[0], v[1], 0, ya, .92, 1.75, BIKE, 0.); put(v[0] + f[0] * 2.0, v[1] + f[1] * 2.0, 0, ya, .85, 1.3, CHEVRON, 0.)
        if (n_['sig'][l] >= 0 and rng.random() < .55) or rng.random() < .03:
            c, u = lane(max(d[-1] - rng.uniform(4.5, 9), 1)); q = c[[0, 2]] + np.array([-u[1], u[0]]) * rng.normal() * .25; put(q[0], q[1], 0, np.arctan2(u[0], u[1]) + rng.normal() * .03, 2.05, rng.uniform(5, 9), STREAKS, 0.)
        if rng.random() < .16: c, u = lane(rng.random() * d[-1]); q = c[[0, 2]] + np.array([-u[1], u[0]]) * rng.uniform(-.2, w / 2); put(q[0], q[1], 0, rng.random() * 6.28, 1.25, 1.25, SPRAY, 0.)
    r = np.array(rows, float); y, k, _ = W.at(r[:, 0], r[:, 1], land_h(r[:, 0], r[:, 1]) + r[:, 2]); t = r[:, 6]; side_ = np.isin(t, (BOXLID, SLABLID)); half = np.hypot(r[:, 4], r[:, 5]) / 2
    ok = np.isfinite(y) & np.where(side_, np.isin(k, (2, 1, 7)), np.isin(k, (0, 8)))
    ed = STRtree(shapely.linestrings(segs(polys(road)).reshape(-1, 2, 2))); near_ = shapely.distance(ed.geometries[ed.nearest(shapely.points(r[:, :2]))], shapely.points(r[:, :2])); ok &= (t != GRATE) | (near_ < .62)          # (grates belong at a kerb, not where two carriageways meet)
    # nothing may hang over the kerb: every corner has to lie on the same sort of ground
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        c, s = np.cos(r[:, 3]), np.sin(r[:, 3]); dx, dz = a * r[:, 4] / 2, b * r[:, 5] / 2; X, Z = r[:, 0] + c * dx + s * dz, r[:, 1] - s * dx + c * dz; yy, kk, _ = W.at(X, Z, np.nan_to_num(y)); loose = np.isin(t, (SEAL, SEAL2, CRACK, CRACK2, STREAKS)); ok &= loose | (np.isfinite(yy) & (np.abs(yy - y) < .09) & np.where(side_, np.isin(kk, (2, 1, 7)), np.isin(kk, (0, 8))))
    r[:, 2] = np.nan_to_num(y); r = r[ok]; tk = np.floor(r[:, :2] / T).astype(int); tiles = [tuple(v) for v in json.load(open(OUT + 'map.json'))['tiles']]; key = {v: n for n, v in enumerate(tiles)}; q = np.array([key.get(tuple(v), 9999) for v in tk]); r = r[q < 9999]; q = q[q < 9999]; o = np.argsort(q, kind='stable'); r = r[o]; q = q[o]; st = np.searchsorted(q, np.arange(len(tiles) + 1)).astype('u4')
    r[:, 3] = np.mod(r[:, 3], 2 * np.pi); bx.write(DST + 'decals.binz', dict(p=r[:, :3].astype('f4'), s=r[:, 3:6].astype('f4'), t=r[:, 6].astype('u1'), seed=(r[:, 7] * 255).astype('u1'), start=st), dict(tiles=tiles), small=dict(p=(1 / 32, 1 / 32, 1 / 16), s=(1 / 64, 1 / 64, 1 / 64))); print('decals', len(r), 'of', len(rows), np.bincount(r[:, 6].astype(int)), os.path.getsize(DST + 'decals.binz') / 1e6)
def shore():
    b = np.array(json.load(open(OUT + 'water.json'))['beach']); o = np.argsort(b[:, 1]); b = b[o]; zs = np.arange(-3000, 1304, 4.); x = np.interp(zs, b[:, 1], b[:, 0]); from scipy.ndimage import gaussian_filter1d; x = gaussian_filter1d(x, 1.2, mode='nearest'); json.dump(dict(z0=-3000, dz=4, x=[round(float(v), 2) for v in x]), open(DST + 'shore.json', 'w'), separators=(',', ':')); print('shore', len(x), x.min(), x.max(), 'monotone', (np.diff(b[:, 1]) > 0).all())
def boats():
    """rounds for the boats that are under way: along the shores of every open stretch of water, clear of land, bridges, docks and moorings -> boats.json { loops: [[x, z, x, z ...], ...] } (a point every 24 m)"""
    RG = load('regions'); th, _ = bx.read(OUT + 'things.binz'); no = [LAND.buffer(38), load('docks').buffer(30), unary_union([p['poly'] for p in RG['pc']]).buffer(16)]; w = polys(BOX.buffer(-60).difference(polys(unary_union(no)))); moor = np.concatenate([th[k][:, [0, 2]] for k in ('boat', 'yacht')]); mt = STRtree(shapely.points(moor)); out = []
    for p in sorted(parts(polys(w.buffer(-14).buffer(14))), key=lambda p: -p.area)[:9]:
        for inset in (22, 70):
            for q in parts(polys(p.buffer(-inset))):
                if q.exterior.length < 900: continue
                r = polys(Polygon(q.exterior).buffer(-24, quad_segs=6).buffer(24, quad_segs=6)); 
                for u in parts(r):
                    l = u.exterior; n = int(l.length / 24); s = np.arange(n) * l.length / n; c = shapely.get_coordinates(l.interpolate(s)); from scipy.ndimage import gaussian_filter1d; c = gaussian_filter1d(c, 1.2, axis=0, mode='wrap'); near = np.array([len(mt.query(Point(a).buffer(13), predicate='intersects')) for a in c]); wet = shapely.contains_xy(w, *c.T)
                    if n > 30 and wet.all() and (near > 0).mean() < .04: out.append([round(float(v), 1) for a in c for v in a]); print('  round', round(l.length), 'moorings near', int((near > 0).sum()), c[0].round().tolist())
    json.dump(dict(loops=out), open(DST + 'boats.json', 'w'), separators=(',', ':')); print('boats: rounds', len(out), os.path.getsize(DST + 'boats.json') // 1024, 'KB')
WX, WZ, WS = (-4900, -2850), (5100, 3150), 4.9
def water():
    """land, boats, wakes and shadows of towers go; what is left is spread under them"""
    from PIL import Image; from scipy import ndimage as nd; import photo, cv2
    W, H = 2048, 1228; a = np.array(photo.rgb()[::2, ::2]); a = cv2.resize(a, (W * 2, H * 2), interpolation=cv2.INTER_AREA); hh, ww = H * 2, W * 2; m = np.ones((hh, ww), 'u1'); sx, sz = ww / 10000, hh / 6000
    f = lambda g: [np.round((shapely.get_coordinates(r) - (-4900, -2850)) * (sx, sz)).astype(np.int32) for r in shapely.get_parts(shapely.get_rings(shapely.get_parts(g)))]
    land = np.zeros((hh, ww), 'u1'); cv2.fillPoly(land, f(LAND), 1); dist = cv2.distanceTransform(1 - land, cv2.DIST_L2, 5) / sx; c = a.astype('f4'); lum = c.mean(2); med = cv2.medianBlur(cv2.resize(a, (ww // 4, hh // 4), interpolation=cv2.INTER_AREA), 9).astype('f4'); med = cv2.resize(med, (ww, hh), interpolation=cv2.INTER_CUBIC); sat = c.max(2) - c.min(2)
    bad = (land > 0) | (np.abs(c - med).max(2) > 20) | (sat < 26) | (c[..., 0] > c[..., 2] + 14); bad = cv2.dilate(bad.astype('u1'), np.ones((5, 5), 'u1')) > 0; ocean = np.zeros_like(bad)
    w = (~bad).astype('f4'); c = np.where(bad[..., None], 0, c); out = np.zeros_like(c); have = np.zeros((hh, ww), 'f4')
    for s in (2, 5, 12, 30, 80, 200):      # holes are filled from their surroundings, near ones first
        d = cv2.GaussianBlur(w, (0, 0), s); q = cv2.GaussianBlur(c, (0, 0), s) / np.maximum(d, 1e-6)[..., None]; t = np.clip(d * (6 if s < 100 else 1e4), 0, 1) * (1 - have); out += q * t[..., None]; have += t
    k = cv2.GaussianBlur(w, (0, 0), 1.5)[..., None]; c = c + 0; out = np.where(w[..., None] > 0, c * k + out * (1 - k), out)
    # the two flights of the photograph differ east of x = 3300 in the south: carried over smoothly
    im = cv2.resize(out, (W, H), interpolation=cv2.INTER_AREA); al = 255 - np.clip(cv2.resize(dist.astype('f4'), (W, H)), 0, 80) / 80 * 255; al = np.maximum(al, 3)          # (where the picture is wholly transparent the packer throws its colours away)
    slow = cv2.GaussianBlur(im, (0, 0), 14); lu = im.mean(2, keepdims=True) / np.maximum(slow.mean(2, keepdims=True), 1); im = np.where(lu < .82, slow * .86, np.where(lu > 1.3, slow * 1.25, im)); im = cv2.GaussianBlur(im, (0, 0), 1.2)          # blots left by shadows of ships and bridges
    Image.fromarray(np.dstack([im, al]).clip(0, 255).astype('u1'), 'RGBA').save(DST + 'water.webp', quality=84, method=6, alpha_quality=90, exact=True); Image.fromarray(im.clip(0, 255).astype('u1')).save('assets-src/biscayne/ground/water.jpg'); print('water', os.path.getsize(DST + 'water.webp') / 1e6)
if __name__ == '__main__':
    for n in sys.argv[1:] or ['lines', 'decals', 'shore', 'water', 'boats']: globals()[n]()
