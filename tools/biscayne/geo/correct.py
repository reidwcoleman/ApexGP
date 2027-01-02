"""After buildings.py: facts put right that neither OSM nor the rules know (heights and kinds of single houses, one tower made of stacked glass boxes), and which walls stand on a shopping street (`shop` per wall).
Changes public/biscayne/geo/buildings.binz in place; running it twice does no harm.   assets-src/biscayne/venv/bin/python tools/biscayne/geo/correct.py"""
import os, sys, json, math; sys.path.insert(0, 'tools/biscayne')
import numpy as np, bx
G = os.environ.get('GEO_OUT', 'public/biscayne/geo/'); F = G + 'buildings.binz'; a, m = bx.read(F); a = {k: np.array(v) for k, v in a.items()}; T = {n: i for i, n in enumerate(m['types'])}; Z = m['zones']; nm = m['names']; st = a['start']; n = len(st) - 1; P = a['pts'].reshape(-1, 2)
mid = np.array([P[st[i]:st[i + 1]].mean(0) for i in range(n)]); area = np.array([abs(np.dot(q[:, 0], np.roll(q[:, 1], -1)) - np.dot(q[:, 1], np.roll(q[:, 0], -1))) / 2 for q in (P[st[i]:st[i + 1]] for i in range(n))])
H, B, TY, FL = a['height'], a['base'], a['type'], a['floors']; done = 0
def put(i, t=None, h=None, f=None):
    global done; done += 1
    if t: TY[i] = T[t]
    if h: H[i] = h
    if f: FL[i] = f
ISLES = {Z.index(k) for k in ('star_island', 'palm_island', 'venetian', 'sunset_isles')}
for i in range(n):
    if TY[i] == T.get('garden_wall'): continue
    if a['zone'][i] in ISLES and H[i] < 17 and B[i] < 6.5 and area[i] > 62 and m['types'][TY[i]] in ('house', 'villa', 'walkup', 'mimo', 'shopfront', 'warehouse', 'deco_hotel', 'med_revival'):          # nothing but villas there: two storeys, seldom three
        k = int(a['seed'][i]) % 100; TY[i] = T['villa']; big = area[i] > 260; nf = 1 if H[i] < 5 and area[i] < 150 else 3 if big and k < 7 else 2; FL[i] = nf; H[i] = (3.9, 7.5, 10.6)[nf - 1] + k * .009; done += 1; continue
    name = nm.get(str(i), ''); h = float(H[i]); t = m['types'][TY[i]]; z = Z[a['zone'][i]]
    if name == 'Waldorf Towers Hotel': put(i, 'deco_hotel', 12.5, 3)
    elif name == 'Waldorf Astoria Miami Beach' and h > 45: put(i, 'hotel_slab', 42, 13)
    elif 'Bass Museum' in name: put(i, None, min(h, 11), 2)
    elif math.hypot(mid[i][0] + 2958, mid[i][1] + 365) < 14 and 22 < h < 30: put(i, 'civic', 23)
    elif name == 'One Brickell Square' and h > 150: put(i, 'glass_tower', 118, 28)
    elif name == 'Four Seasons Hotel & Tower': put(i, 'glass_tower')
    elif 'International Place Heliport' in name: put(i, 'glass_tower')
    elif 'Miami Plaza' in name or '701 Brickell' in name or name in ('1050 Brickell Avenue',): put(i, 'glass_tower') if name == '701 Brickell Avenue' else None
    elif t == 'kiosk' and h > 9 and 'Freedom' not in name: put(i, 'condo_tower' if h > 60 else 'civic')
    elif t == 'shopfront' and h > 20: put(i, 'garage')
    elif t in ('walkup', 'mimo') and h > 21 and area[i] > 250: put(i, 'hotel_slab')
    elif t == 'deco_hotel' and h > 21 and z != 'ocean_drive' and area[i] > 250 and a['seed'][i] % 3: put(i, 'hotel_slab')
# the stacked glass boxes on Biscayne Boulevard: nine of them, each pushed out over the last one
w = [int(k) for k, v in nm.items() if v.startswith('Waldor') and 'Residences' in v and not m.get('stacked')]
if w:
    i = w[0]; q = P[st[i]:st[i + 1]]; c = q.mean(0); e = q[1] - q[0]; ang = math.atan2(e[1], e[0]); R = np.random.RandomState(4); s0 = 0.5 * min(math.sqrt(area[i]), 37); b0 = float(B[i]); tot = 318.0; k = 9; hh = (tot - b0) / k; rings = []
    for j in range(k):
        s = s0 * (1.02 - .018 * j); o = np.array([[math.cos(ang), math.sin(ang)], [-math.sin(ang), math.cos(ang)]]).T @ (np.array([(1, .6), (-.8, -.9), (.9, -.7), (-1, .8), (.7, 1), (-.9, -.6), (1, -.9), (-.7, .9), (.3, -.2)][j]) * 2.5); g = np.array([(-s, -s), (-s, s), (s, s), (s, -s)]); rot = np.array([[math.cos(ang), -math.sin(ang)], [math.sin(ang), math.cos(ang)]]); r = g @ rot.T + c + o
        if (lambda p: sum(p[x][1] * p[(x + 1) % 4][0] - p[x][0] * p[(x + 1) % 4][1] for x in range(4)))(r) < 0: r = r[::-1]
        rings.append((r, b0 + j * hh))
    H[i] = .5  # (what stood there: a low plinth now)
    B[i] = b0; TY[i] = T['roof_canopy'] if False else TY[i]
    P = np.r_[P, np.concatenate([r for r, _ in rings])].astype('f4'); st = np.r_[st, st[-1] + 4 * np.arange(1, k + 1)].astype('u4'); N = k
    def more(key, v): a[key] = np.concatenate([a[key], np.array(v, dtype=a[key].dtype)])
    a['pts'] = P; a['start'] = st; more('base', [b for _, b in rings]); more('height', [hh] * k); more('floors', [round(hh / 3.6)] * k); more('type', [T['glass_tower']] * k); more('seed', [int(a['seed'][i])] * k); more('zone', [a['zone'][i]] * k); more('roof', [a['roof'][i]] * k); more('tile', [a['tile'][i]] * k); more('front', [2] * (4 * k)); more('gap', [30.] * (4 * k))
    for j in range(k): nm[str(n + j)] = 'Stacked Tower'
    m['stacked'] = 1; n += k; H, B, TY, FL = a['height'], a['base'], a['type'], a['floors']; done += k
# doors stand on the pavement: the foot of a house is the height of the real ground before its street walls (it was up to 0.7 m under it)
from shapely import STRtree, points, polygons
T256 = {}; moved = 0; want = {}
for i in range(n):
    if B[i] > 6.5: continue
    for k in range(st[i], st[i + 1]):
        q = k + 1 if k + 1 < st[i + 1] else st[i]; e = P[q].astype(float) - P[k]; L = math.hypot(*e)
        if a['front'][k] < 2 or L < 1.5: continue
        for t in ((.5,) if L < 8 else (.12, .5, .88)): x, z = P[k] + e * t + np.array([-e[1], e[0]]) / L * .7; want.setdefault((int(x // 256), int(z // 256)), []).append((i, x, z))
seen = {}
for (ix, iz), l in want.items():
    f = f'{G}g_{ix}_{iz}.binz'
    if not os.path.exists(f): continue
    g, _ = bx.read(f); v = g['pos'].reshape(-1, 3).astype(float); I = g['idx'].reshape(-1, 3).astype(int); I = I[np.asarray(g['kind']) != 10]; tri = v[I]; tr = STRtree(polygons(tri[:, :, [0, 2]])); l = np.array(l); q, j = tr.query(points(l[:, 1] - ix * 256, l[:, 2] - iz * 256), predicate='intersects')
    for r, c in zip(q, j):
        A, C, D = tri[c]; ux, uz, vx, vz = C[0] - A[0], C[2] - A[2], D[0] - A[0], D[2] - A[2]; det = ux * vz - uz * vx
        if abs(det) < 1e-9: continue
        wx, wz = l[r, 1] - ix * 256 - A[0], l[r, 2] - iz * 256 - A[2]; y = A[1] + (wx * vz - wz * vx) / det * (C[1] - A[1]) + (ux * wz - uz * wx) / det * (D[1] - A[1]); i = int(l[r, 0])
        if abs(y - B[i]) < 1.3: k = (i, int(r) + (ix * 1000 + iz) * 100000); seen[k] = max(seen.get(k, -99), y)
by = {}
for (i, _), y in seen.items(): by.setdefault(i, []).append(y)
for i, y in by.items():
    b = float(np.quantile(y, .85)) + .015
    if abs(b - B[i]) > .02: H[i] = max(1.5, H[i] + B[i] - b); B[i] = b; moved += 1
print('feet set on the pavement:', moved)
# shopping streets
S = json.load(open(G + 'map.json' if os.path.exists(G + 'map.json') else 'public/biscayne/geo/map.json'))['streets']; SHOP = ('Washington Avenue', 'Collins Avenue', 'Lincoln Road', 'Española Way', 'Alton Road', '5th Street', 'Flagler', 'Northeast 1st Street', 'Southeast 1st Street', 'Northeast 2nd Avenue', 'Southeast 2nd Avenue', 'Northeast 1st Avenue', 'Southeast 1st Avenue', 'Northeast 3rd Avenue', 'Northeast 2nd Street', 'Northeast 3rd Street', 'North Miami Avenue', 'South Miami Avenue', 'Biscayne Boulevard', 'Brickell Avenue', 'Brickell Plaza', 'Northwest 2nd Avenue', 'Southwest 8th Street', 'Southeast 8th Street', 'Southwest 7th Street', 'Ocean Drive', '17th Street', 'Northwest 23rd Street', 'Northwest 24th Street', 'Northwest 25th Street', 'Northwest 3rd Avenue', 'Southeast 10th Street', 'Southwest 10th Street', 'West Avenue', '41st Street', 'Northwest 20th Street')
sg = []
for s in S:
    if not any(s['name'] == k or (k == 'Flagler' and 'Flagler' in s['name']) or (k == 'Lincoln Road' and s['name'].startswith(k)) for k in SHOP): continue
    q = s['pts']; sg += [(*q[i][:2], *q[i + 1][:2]) for i in range(len(q) - 1)]
sg = np.array(sg, float); shop = np.zeros(len(P), 'u1'); P = P.astype(float)
for i in range(n):
    if B[i] > 6.5: continue
    for k in range(st[i], st[i + 1]):
        if a['front'][k] < 2: continue
        q = k + 1 if k + 1 < st[i + 1] else st[i]; e = P[q] - P[k]; L = math.hypot(*e)
        if L < 2.4: continue
        nx, nz = -e[1] / L, e[0] / L; c = (P[k] + P[q]) / 2; d = sg[:, 2:] - sg[:, :2]; u = np.clip(((c - sg[:, :2]) * d).sum(1) / np.maximum((d * d).sum(1), 1e-6), 0, 1); v = sg[:, :2] + d * u[:, None] - c; r = np.hypot(v[:, 0], v[:, 1]); j = int(r.argmin())
        if r[j] < 34 and v[j] @ (nx, nz) > .75 * r[j]: shop[k] = 1
a['shop'] = shop; print('put right', done, 'walls on shopping streets', int(shop.sum()), 'of', int((a['front'] >= 2).sum()), 'buildings', n)
bx.write(F, a, m, small=dict(pts=1 / 64, start='delta', base=1 / 128, height=1 / 32, roof='delta', tile='delta', gap=1 / 8))
