"""The edge of the land: a raised coping of concrete along every quay and sea wall (what Miami has built since the high tides of 2016), a barrier where a street runs beside the water.
Both are real triangles in the tiles and walls for the cars.  mesh.pkl, walls.binz -> the same"""
from base import *
from mesh import merge
def along(l, dl, dh):
    """a wall along the line l (land on its right): dl = [(metres inland, metres up)] outline from the water side over the top to the land side"""
    p = shapely.get_coordinates(l)
    if len(p) < 2: return None
    p = dedup(p, .02)
    if len(p) < 2 or cum(p)[-1] < 1.2: return None
    c = cum(p); s = np.unique(np.round(np.r_[c, np.linspace(0, c[-1], max(1, int(c[-1] / 9)) + 1)], 3)); s = s[np.r_[True, np.diff(s) > .05]]; p = at(p, s, c); y = land_h(p[:, 0], p[:, 1]); n, m = len(p), len(dl); R = [np.c_[side(p, a)[:, 0], y + b, side(p, a)[:, 1]] for a, b in dl]; P, I, N_ = [], [], []; b0 = 0
    for k in range(m - 1):          # every face has its own corners: hard edges
        a, b = R[k], R[k + 1]; P.append(np.concatenate([a, b])); i = np.arange(n - 1); f = np.concatenate([np.c_[i, i + n, i + 1], np.c_[i + 1, i + n, i + n + 1]]); q = P[-1]; g = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]]); nn = np.zeros_like(q)
        for v in range(3): np.add.at(nn, f[:, v], g)
        up, out = dl[k + 1][1] - dl[k][1], dl[k + 1][0] - dl[k][0]; want = np.array([-up, out]); u = np.gradient(p, axis=0); u /= np.maximum(np.hypot(*u.T), 1e-9)[:, None]; rt = np.c_[-u[:, 1], u[:, 0]]; w = np.tile(np.c_[rt[:, 0] * want[0], np.full(n, want[1]), rt[:, 1] * want[0]], (2, 1)); fl = (nn * w).sum(1).mean() < 0; I.append((f[:, ::-1] if fl else f) + b0); nn = -nn if fl else nn; N_.append(nn / np.maximum(np.linalg.norm(nn, axis=1), 1e-9)[:, None]); b0 += len(q)
    for e in (0, n - 1):          # ends
        q = np.array([R[k][e] for k in range(m)]); f = np.array([(0, k, k + 1) for k in range(1, m - 1)]); u = p[1] - p[0] if e == 0 else p[-2] - p[-1]; w = -np.array([u[0], 0, u[1]]); g = np.cross(q[f[0, 1]] - q[0], q[f[0, 2]] - q[0]); f = f if g @ w > 0 else f[:, ::-1]; P.append(q); I.append(f + b0); N_.append(np.tile(w / np.linalg.norm(w), (m, 1))); b0 += m
    mid = side(p, sum(a for a, _ in dl) / m); return dict(pos=np.concatenate(P), nrm=np.concatenate(N_), idx=np.concatenate(I)), np.c_[mid[:-1], mid[1:], y[:-1] - .1, y[:-1] + max(b for _, b in dl)]
COPING = [(.02, -.3), (.02, .38), (.05, .42), (.39, .42), (.42, .38), (.42, -.05)]
CAPSTONE = [(.02, -.3), (.02, .13), (.05, .16), (.42, .16), (.45, .13), (.45, -.05)]          # low sea walls along the canals of the Keys
BARRIER = [(.75, -.1), (.86, .30), (.92, .84), (1.10, .84), (1.16, .30), (1.27, -.1)]
def main():
    RG = load('regions'); tiles = load('mesh'); a, meta = bx.read(OUT + 'walls.binz'); shore = load('shore'); pc = RG['pc']; decks = polys(unary_union([p['poly'] for p in pc])).buffer(.5); docks = load('docks').buffer(.9); road = RG['road']; box = BOX.buffer(-2)
    inner = polys(INNER) if not INNER.is_empty else Polygon(); no = polys(unary_union([decks, docks, shore.buffer(16)])); bld = RG['blds'].buffer(.3)
    from shapely.geometry.polygon import orient
    nw, nt, tot, wide = [], 0, [0., 0.], polys(LAND.simplify(.12))
    near = polys(road.buffer(9, quad_segs=3)); tight = polys(road.buffer(1.35, quad_segs=2)); lanes = shapely.multilinestrings([LineString(q[:, :2]) for q, c, *_ in load('lines')]).buffer(2.4, quad_segs=2)
    pondside = inner.buffer(1.); banks = load('soft').buffer(1.2)          # (natural banks of the Keys carry nothing)
    for poly in parts(wide):
        for ring in [poly.exterior, *poly.interiors]:
            r = LineString(shapely.get_coordinates(orient(poly, -1.).exterior) if ring is poly.exterior else shapely.get_coordinates(ring)[::1])          # turned below so that land is on the right
            q = shapely.get_coordinates(r)
            if len(q) < 4: continue
            l = int(np.hypot(*np.diff(q, axis=0).T).argmax()); m = (q[l] + q[l + 1]) / 2; d = q[l + 1] - q[l]; d = d / np.hypot(*d); right = m + np.array([-d[1], d[0]]) * .05
            if not poly.contains(Point(right)): r = LineString(q[::-1])
            pond = pondside.contains(r) or r.length < 400 and ring is not poly.exterior
            keys = r.centroid.y > 4300; g = r.intersection(box).difference(no).difference(bld)
            if keys: g = g.difference(banks)
            street = g.intersection(near).difference(tight); quiet = g.difference(near.buffer(-.2))
            for kind, geom, prof in ((1, street, BARRIER), (0, quiet, COPING)) if not keys else ((0, g.difference(tight), CAPSTONE),):
                if pond and kind == 0: continue
                geom = geom.difference(lanes) if kind else geom
                for piece in shapely.get_parts(shapely.line_merge(geom) if geom.geom_type == 'MultiLineString' else geom):
                    if piece.geom_type != 'LineString' or piece.length < (4 if kind else 2.5): continue
                    # line_merge may turn a piece round
                    c = shapely.get_coordinates(piece); k = len(c) // 2; e = c[k] - c[k - 1]; e = e / max(np.hypot(*e), 1e-9); t = (c[k] + c[k - 1]) / 2 + np.array([-e[1], e[0]]) * .06
                    if not poly.contains(Point(t)): piece = LineString(c[::-1])
                    # one tile at a time
                    x0, z0, x1, z1 = piece.bounds
                    for ix in range(int(x0 // T), int(x1 // T) + 1):
                        for iz in range(int(z0 // T), int(z1 // T) + 1):
                            if (ix, iz) not in tiles: continue
                            b = shapely.box(ix * T, iz * T, ix * T + T, iz * T + T)
                            for h in shapely.get_parts(piece.intersection(b)):
                                if h.geom_type != 'LineString' or h.is_empty: continue
                                o = along(h, prof, 0)
                                if o is None: continue
                                ms, w = o; ms['kind'] = np.full(len(ms['idx']), 3, 'u1'); nt += len(ms['idx']); merge(tiles, (ix, iz), ms); nw.append(w); tot[kind] += h.length
    f = lambda v: (np.round(np.array(v) * 64) / 64).astype('f4').reshape(-1, 6); w = f(np.concatenate([a['walls'].reshape(-1, 6), *nw])); lt = STRtree([LineString(q[:, :2]) for q, *_ in load('lines')]); lq = [q for q, *_ in load('lines')]
    # what still stands across a lane is taken away: ends of parapets between two decks
    i, j = lt.query(shapely.linestrings(w[:, :4].reshape(-1, 2, 2)), predicate='dwithin', distance=.95); out = set(); cut_ = []
    for x, l in zip(i, j):
        c = np.array(shapely.shortest_line(lt.geometries[l], shapely.linestrings(w[x, :4].reshape(2, 2))).coords); y = land_h(*c[0]) + np.interp(lt.geometries[l].project(Point(c[0])), cum(lq[l][:, :2]), lq[l][:, 2]) - .13
        if w[x, 5] > y + .15 and w[x, 4] < y + 1.4: out.add(int(x)); cut_.append((*c[0], y))
    print('walls taken off lanes', len(out), [np.round(c, 1).tolist() for c in cut_[:12]]); w = w[np.setdiff1d(np.arange(len(w)), sorted(out))]; gone = 0
    for x, z, y in cut_:
        for ix, iz in {(int((x + dx) // T), int((z + dz) // T)) for dx in (-3, 3) for dz in (-3, 3)}:
            m = tiles.get((ix, iz))
            if m is None: continue
            c = m['pos'][m['idx']]; lo, hi = c[:, :, 1].min(1), c[:, :, 1].max(1); d = np.hypot(c[:, :, 0] - x, c[:, :, 2] - z).min(1); k = (m['kind'] == 3) & (d < 1.5) & (hi > y + .12) & (lo > y - .4) & (hi < y + 1.5); gone += k.sum(); m['idx'], m['kind'] = m['idx'][~k], m['kind'][~k]
    print('coping %.1f km, barrier %.1f km, triangles %d, wall triangles off lanes %d' % (tot[0] / 1000, tot[1] / 1000, nt, gone)); save('mesh', tiles); bx.write(OUT + 'walls.binz', dict(walls=w, posts=a['posts']), meta, small=dict(walls=1 / 64, posts=1 / 64))
if __name__ == '__main__': main()
