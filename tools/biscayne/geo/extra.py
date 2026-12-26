"""water.json, map.json (tiles, streets, zones, starting places), skyvis.webp, the aerial photograph."""
from base import *
from zones import ZONES, NAMES, zone_of, IDS
from PIL import Image
import photo
def ring(g, tol=.4): return [[round(x, 1), round(z, 1)] for x, z in np.array(g.simplify(tol).coords)[:-1]]
def main():
    tiles = load('tiles'); sea = polys(BOX.buffer(2600).difference(LAND)); W = [dict(ring=ring(p.exterior), hole=False) for p in parts(sea) if p.area > 40] + [dict(ring=ring(Polygon(h).exterior), hole=True) for p in parts(sea) if p.area > 40 for h in p.interiors if Polygon(h).area > 20]
    shore = max(shapely.get_parts(shapely.line_merge(load('shore'))), key=lambda g: g.length); json.dump(dict(polys=[w['ring'] for w in W if not w['hole']] + [dict(hole=True, ring=w['ring']) for w in W if w['hole']], beach=[[round(x, 1), round(z, 1)] for x, z in shore.simplify(.5).coords]), open(OUT + 'water.json', 'w'), separators=(',', ':'))
    D = load('roads'); E = D['E']; st = {}
    for e in E: st.setdefault((e['name'], e['cls']), []).append(LineString(e['p'][:, :2]))
    streets = []
    for (n, c), l in st.items():
        g = shapely.line_merge(shapely.union_all(l))
        for q in shapely.get_parts(g): streets.append(dict(name=n, pts=[[round(x, 1), round(z, 1)] for x, z in q.simplify(.5).coords], cls=c))
    zones = [dict(id=i, name=n, poly=ring(max(parts(ZONES[i]), key=lambda p: p.area).exterior, 2)) for i, n in NAMES if not ZONES[i].is_empty]
    LN = load('net')['LN']; names = load('net')['names']; cand = [l for l in LN if l['kind'] == 0 and 'edge' in l and cum(l['q'])[-1] > 14]
    WANT = [('ocean_drive_10', 'Ocean Drive & 10th St', 25.7804, -80.1310, 'Ocean Drive', 'N'), ('ocean_drive_5', 'Ocean Drive & 5th St', 25.7748, -80.1318, 'Ocean Drive', 'N'), ('ocean_drive_13', 'Ocean Drive & 13th St', 25.7845, -80.1300, 'Ocean Drive', 'N'), ('collins_8', 'Collins Avenue & 8th St', 25.7785, -80.1325, 'Collins Avenue', 'N'), ('collins_16', 'Collins Avenue & 16th St', 25.7888, -80.1300, 'Collins Avenue', 'S'), ('collins_21', 'Collins Avenue & 21st St', 25.7965, -80.1285, 'Collins Avenue', 'S'), ('washington_10', 'Washington Avenue & 10th St', 25.7805, -80.1335, 'Washington Avenue', 'N'), ('washington_15', 'Washington Avenue & Española Way', 25.7868, -80.1322, 'Washington Avenue', 'S'), ('lincoln_washington', 'Lincoln Road East', 25.7905, -80.1300, 'Lincoln Road', 'E'), ('alton_lincoln', 'Alton Road & Lincoln Road', 25.7910, -80.1413, 'Alton Road', 'S'), ('alton_10', 'Alton Road & 10th St', 25.7812, -80.1418, 'Alton Road', 'S'), ('west_ave', 'West Avenue', 25.7830, -80.1432, 'West Avenue', 'N'), ('meridian', 'Meridian Avenue', 25.7830, -80.1365, 'Meridian Avenue', 'N'), ('fifth', '5th Street', 25.7743, -80.1370, '5th Street', 'W'), ('south_pointe', 'South Pointe Drive', 25.7672, -80.1355, 'South Pointe Drive', 'E'), ('ocean_south', 'South of Fifth', 25.7710, -80.1335, 'Ocean Drive', 'N'), ('dade', 'Dade Boulevard', 25.7935, -80.1390, 'Dade Boulevard', 'W'), ('convention', 'Convention Center', 25.7945, -80.1340, 'Convention Center Drive', 'N'),
        ('macarthur_east', 'MacArthur Causeway, westbound', 25.7715, -80.1480, 'MacArthur Causeway', 'W'), ('macarthur_mid', 'MacArthur Causeway, cruise ships', 25.7775, -80.1650, 'MacArthur Causeway', 'W'), ('macarthur_west', 'Watson Island', 25.7840, -80.1770, 'MacArthur Causeway', 'E'), ('star_island', 'Star Island', 25.7760, -80.1500, 'Star Island Drive', 'N'), ('palm_island', 'Palm Island', 25.7795, -80.1600, 'Palm Avenue', 'W'), ('hibiscus', 'Hibiscus Island', 25.7820, -80.1600, None, 'W'), ('venetian_1', 'Venetian Way, Rivo Alto', 25.7915, -80.1570, 'Venetian Way', 'W'), ('venetian_2', 'Venetian Way, San Marco', 25.7905, -80.1690, 'Venetian Way', 'W'), ('sunset', 'Sunset Islands', 25.7990, -80.1450, None, 'N'),
        ('biscayne_bayfront', 'Biscayne Boulevard & Bayfront Park', 25.7755, -80.1880, 'Biscayne Boulevard', 'N'), ('biscayne_museum', 'Biscayne Boulevard & Museum Park', 25.7840, -80.1893, 'Biscayne Boulevard', 'S'), ('flagler', 'Flagler Street', 25.7741, -80.1920, 'East Flagler Street', 'E'), ('ne1', 'NE 1st Street', 25.7752, -80.1915, 'Northeast 1st Street', 'W'), ('miami_ave', 'Miami Avenue', 25.7800, -80.1935, 'North Miami Avenue', 'S'), ('brickell_ave', 'Brickell Avenue', 25.7620, -80.1915, 'Brickell Avenue', 'N'), ('brickell_bridge', 'Brickell Avenue Bridge', 25.7685, -80.1898, 'Brickell Avenue', 'N'), ('mary_brickell', 'South Miami Avenue', 25.7655, -80.1935, 'South Miami Avenue', 'S'), ('brickell_bay', 'Brickell Bay Drive', 25.7600, -80.1890, 'Brickell Bay Drive', 'N'), ('brickell_key', 'Brickell Key', 25.7685, -80.1852, 'Brickell Key Drive', 'E'), ('i95', 'Interstate 95', 25.7800, -80.1990, 'I 95', 'N'), ('i395', 'I-395', 25.7868, -80.1930, 'I 395', 'E'), ('overtown', 'Overtown', 25.7860, -80.1990, 'Northwest 3rd Avenue', 'N'), ('edgewater', 'Edgewater', 25.7985, -80.1880, None, 'N'), ('wynwood', 'Wynwood', 25.7995, -80.1985, 'Northwest 2nd Avenue', 'N'), ('port', 'Port Boulevard', 25.7785, -80.1800, 'Port Boulevard', 'E'), ('little_havana', 'Little Havana', 25.7655, -80.2060, 'Southwest 8th Street', 'E')]
    DIR = dict(N=(0, -1), S=(0, 1), E=(1, 0), W=(-1, 0)); places = []; mids = np.array([at(l['q'][:, :2], [min(8, cum(l['q'])[-1] / 2)])[0] for l in cand]); dirs = np.array([l['q'][-1][:2] - l['q'][0][:2] for l in cand]); dirs /= np.hypot(*dirs.T)[:, None]; ln = np.array([names[l['road']] for l in cand]); outer = np.array([l['right'] < 0 for l in cand])
    for i, n, la, lo, street, d in WANT:
        c = np.array(xz(la, lo)); far = np.hypot(*(mids - c).T); cs = dirs @ np.array(DIR[d]); s = far + np.where(cs > .6, 0, 150) + np.where(ln == street, 0, 400 if street else 0) + np.where(outer, 6, 0); k = int(s.argmin()); l = cand[k]
        if ln[k] != street and street: print('place: no lane of', street, 'near', n, '->', ln[k])
        q = at(np.c_[l['p'][:, [0, 2]], l['p'][:, 1]], [min(8, cum(l['q'])[-1] / 2), min(9, cum(l['q'])[-1] / 2 + 1)]); v = q[1] - q[0]; z = IDS[zone_of(q[0, 0], q[0, 1])[0]]; places.append(dict(id=i, name=n, x=round(float(q[0, 0]), 2), z=round(float(q[0, 1]), 2), y=round(float(q[0, 2]), 2), yaw=round(float(np.arctan2(v[0], v[1])), 3), zone=z))
        if far[k] > 120: print('place far away', n, round(far[k]))
    json.dump(dict(origin=[LAT0, LON0], bounds=[round(b, 2) for b in B], tile=T, tiles=tiles, streets=streets, zones=zones, places=places), open(OUT + 'map.json', 'w'), separators=(',', ':'))
    aerial(tiles); skyvis(); s = {f: os.path.getsize(OUT + f) for f in os.listdir(OUT)}; ae = sum(v for f, v in s.items() if f.startswith('aer')); print('places', len(places), 'aerial MB %.1f' % (ae / 1e6), 'all else MB %.1f' % ((sum(s.values()) - ae) / 1e6), {f: round(v / 1e6, 2) for f, v in s.items() if v > 3e5})
def aerial(tiles):
    A = photo.rgb(); r0, c0 = photo.px(B[0], B[1]); r1, c1 = photo.px(B[2], B[3]); w = 4096; h = round(w * (B[3] - B[1]) / (B[2] - B[0])); Image.fromarray(np.array(A[r0:r1:2, c0:c1:2])).resize((w, h), Image.LANCZOS).save(OUT + 'aerial_0.webp', quality=80, method=6)
    BD = load('buildings'); have = {tuple(np.floor(np.array(g.centroid.coords[0]) / 1024).astype(int)) for g in BD['G']}
    for ix, iz in have:
        r0, c0 = photo.px(ix * 1024, iz * 1024); im = np.zeros((2048, 2048, 3), 'u1'); a, b = max(iz * 1024, B[1]), min(iz * 1024 + 1024, B[3]); c, d = max(ix * 1024, B[0]), min(ix * 1024 + 1024, B[2]); r1, c1 = photo.px(c, a); r2, c2 = photo.px(d, b); im[r1 - (iz * 1024 - photo.Z0) * 2:, c1 - (ix * 1024 - photo.X0) * 2:][:r2 - r1, :c2 - c1] = A[r1:r2, c1:c2]; Image.fromarray(im).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}aer_{ix}_{iz}.webp', quality=62, method=6)
def skyvis():
    """how much sky one sees at four heights: 24 directions marched through a height map of the houses"""
    from PIL import ImageDraw
    S = 2.; w, h = int((B[2] - B[0]) / S), int((B[3] - B[1]) / S); im = Image.new('F', (w, h), 0.); d = ImageDraw.Draw(im); BD = load('buildings'); D = load('regions')
    for i in np.argsort(BD['H']): d.polygon([((x - B[0]) / S, (z - B[1]) / S) for x, z in BD['G'][i].exterior.coords], fill=float(BD['H'][i]))
    H = np.array(im); wh, ww = int(round((B[3] - B[1]) / 8)), int(round((B[2] - B[0]) / 8)); zz, xx = np.mgrid[0:wh, 0:ww] * 4 + 2; out = []
    for lev in (1, 8, 25, 60):
        vis = np.zeros((wh, ww))
        for k in range(24):
            a = 2 * np.pi * (k + .5) / 24; tn = np.zeros((wh, ww)); r = 1.5
            while r < 150: rr = (zz + np.sin(a) * r).astype(int).clip(0, h - 1); cc = (xx + np.cos(a) * r).astype(int).clip(0, w - 1); tn = np.maximum(tn, (H[rr, cc] - lev) / (r * S)); r = r * 1.16 + .5
            vis += 1 - np.sin(np.arctan(tn)) ** 1.
        here = H[zz.clip(0, h - 1), xx.clip(0, w - 1)]; v = vis / 24; out.append(np.where(here > lev + 1, v * .8, v))
    a = np.minimum(np.round(np.stack(out, -1).clip(0, 1) * 64) * 4, 255).astype('u1'); Image.fromarray(a, 'RGBA').save(OUT + 'skyvis.webp', lossless=True, exact=True); print('skyvis', a.shape)
if __name__ == '__main__': main()
