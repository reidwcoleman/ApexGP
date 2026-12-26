"""Pictures to look at: draw.py [x z size name ...]   the finished files from above, beside the aerial photograph -> shots/geo_<name>.jpg"""
from base import *
import glob, photo
from PIL import Image, ImageDraw
COL = {0: (72, 74, 78), 1: (176, 172, 164), 2: (205, 200, 190), 3: (236, 232, 222), 4: (108, 142, 74), 5: (236, 222, 188), 6: (104, 104, 108), 7: (206, 170, 140), 8: (98, 102, 116), 9: (150, 128, 98), 10: (70, 170, 200), 11: (200, 184, 150), 12: (150, 110, 76), 13: (190, 180, 172), 14: (126, 158, 96)}
PAINT = [(245, 245, 245), (240, 190, 40), (60, 170, 90), (170, 80, 60), (60, 100, 220)]; TH = dict(palm_coconut=(20, 120, 60), palm_royal=(20, 140, 80), palm_sabal=(40, 130, 60), palm_date=(60, 140, 50), oak=(30, 90, 30), seagrape=(70, 110, 40), fig=(20, 70, 30), bush=(90, 150, 70), hedge=(60, 110, 50), parked=(30, 60, 200), signal=(255, 0, 0), sign_stop=(200, 0, 0), lamp_street=(255, 240, 80), lamp_deco=(255, 200, 80), lamp_highway=(255, 255, 160), cafe=(200, 60, 160), umbrella=(240, 90, 120), lounger=(255, 255, 255), lifeguard=(255, 120, 0), yacht=(255, 255, 255), boat=(230, 230, 250), busstop=(0, 200, 200), pool=(0, 200, 240), cruise_ship=(250, 250, 255), container=(200, 90, 40), crane=(240, 160, 0))
def picture(cx, cz, size, px, lanes=True, things=True, ss=2):
    n = int(size * px * ss); s = px * ss; im = Image.new('RGB', (n, n), (58, 112, 140)); d = ImageDraw.Draw(im); x0, z0 = cx - size / 2, cz - size / 2; f = lambda p: [((a - x0) * s, (b - z0) * s) for a, b in p]; tris = []; pn = []
    for g in glob.glob(OUT + 'g_*.binz'):
        ix, iz = map(int, os.path.basename(g)[2:-5].split('_'))
        if ix * T > x0 + size + 60 or ix * T + T < x0 - 60 or iz * T > z0 + size + 60 or iz * T + T < z0 - 60: continue
        a, _ = bx.read(g); o = (ix * T, 0, iz * T); p = a['pos'] + o; i = a['idx'].reshape(-1, 3); q = p[i]; nn = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); up = nn[:, 1] > 1e-6; tris.append((q[up], a['kind'][up])); m = a['mpos'].reshape(-1, 3) + o; j = a['midx'].reshape(-1, 3); pn.append((m[j], a['mcol'][j[:, 0]] if len(j) else np.zeros(0, int)))
    Q = np.concatenate([t[0] for t in tris]); K = np.concatenate([t[1] for t in tris]).astype(int); M = np.concatenate([t[0] for t in pn]); C = np.concatenate([t[1] for t in pn]); allq = np.concatenate([Q, M]); nq = len(Q); y = allq[:, :, 1].mean(1); y[nq:] += .25; o = np.argsort(y, kind='stable')          # (paint is drawn over the triangles it lies on)
    base = np.array([land_h(*q.mean(0)[[0, 2]]) for q in Q[:0]])
    for k in o:
        q = allq[k][:, [0, 2]]
        if q[:, 0].max() < x0 or q[:, 0].min() > x0 + size or q[:, 1].max() < z0 or q[:, 1].min() > z0 + size: continue
        d.polygon(f(q), fill=COL[K[k]] if k < nq else PAINT[C[k - nq]])
    a, _ = bx.read(OUT + 'buildings.binz'); P, st = a['pts'].reshape(-1, 2), a['start']
    for i in np.argsort(a['height']):
        q = P[st[i]:st[i + 1]]
        if q[:, 0].max() < x0 or q[:, 0].min() > x0 + size or q[:, 1].max() < z0 or q[:, 1].min() > z0 + size: continue
        c = a['roof'].reshape(-1, 3)[i]; d.polygon(f(q), fill=tuple(int(v) for v in c), outline=(40, 40, 60)); fr = a['front'][st[i]:st[i + 1]]
        if px >= 2:
            for j in range(len(q)):
                if fr[j] >= 2: d.line(f([q[j], q[(j + 1) % len(q)]]), fill=(255, 90, 0) if fr[j] == 3 else (255, 180, 0), width=ss)
    if things and os.path.exists(OUT + 'things.binz'):
        t, _ = bx.read(OUT + 'things.binz')
        for k, v in t.items():
            c = TH.get(k, (120, 60, 160)); r = {'oak': 3.4, 'fig': 4.5, 'seagrape': 2.6}.get(k, 1.9 if 'palm' in k else .5 if k not in ('bush', 'lifeguard', 'cafe', 'umbrella') else 1.1)
            for x, y_, z, yw, sc, sd in v:
                if not (x0 < x < x0 + size and z0 < z < z0 + size) or k == 'ac_roof': continue
                if k in ('cruise_ship', 'container', 'crane', 'parked', 'yacht', 'boat', 'busstop', 'lounger', 'hedge', 'fence'):
                    hl, hw = {'parked': (2.3, .95), 'yacht': (11 * sc, 2.8 * sc), 'boat': (4.2 * sc, 1.4 * sc), 'busstop': (.8, 1.9), 'lounger': (.95, .35), 'hedge': (.4, sc / 2), 'fence': (.06, sc / 2), 'cruise_ship': (150 * sc, 19 * sc), 'container': (6.1, 1.22), 'crane': (30, 12)}[k]; u = np.array([np.sin(yw), np.cos(yw)]); w = np.array([-u[1], u[0]]); o = np.array([x, z]); d.polygon(f([o + u * hl - w * hw, o + u * hl + w * hw, o - u * hl + w * hw, o - u * hl - w * hw]), fill=c, outline=(20, 20, 40))
                elif k == 'signal': u = np.array([-np.cos(yw), np.sin(yw)]); d.line(f([(x, z), (x + u[0] * sc, z + u[1] * sc)]), fill=c, width=2 * ss)
                else: rr = r * (sc if k in ('oak', 'fig', 'seagrape') or 'palm' in k else 1); d.ellipse([(x - rr - x0) * s, (z - rr - z0) * s, (x + rr - x0) * s, (z + rr - z0) * s], outline=c if rr > 1.5 else None, fill=None if rr > 1.5 else c, width=ss)
    if lanes:
        a, _ = bx.read(OUT + 'net.binz'); p, ls = a['lp'].reshape(-1, 3), a['ls']
        for i in range(len(ls) - 1):
            q = p[ls[i]:ls[i + 1]][:, [0, 2]]
            if q[:, 0].max() < x0 or q[:, 0].min() > x0 + size or q[:, 1].max() < z0 or q[:, 1].min() > z0 + size: continue
            d.line(f(q), fill=((0, 220, 255), (255, 0, 255))[a['kind'][i]] if a['sig'][i] < 0 else (0, 255, 90), width=1); os.environ.get('IDS') and d.text(f(q[len(q) // 2:][:1])[0], str(i), fill=(255, 255, 0))
    return im.resize((int(size * px),) * 2, Image.LANCZOS)
SPOTS = [('ocean', 2930, -420, 190), ('collins16', 3010, -1290, 190), ('alton5', 1950, 330, 260), ('brickell_bridge', -2990, 850, 330), ('i95_i395', -3700, -950, 420), ('macarthur_w', -2350, -950, 420), ('venetian', 400, -1550, 300), ('star', 1080, 150, 300), ('bayfront', -2700, 250, 330), ('marina', 1950, 760, 300)]
def pair(n, x, z, size, w=900, **k):
    a = picture(x, z, size, w / size, **k); b = photo.crop(x - size / 2, z - size / 2, x + size / 2, z + size / 2, w / size); o = Image.new('RGB', (w * 2 + 8, w)); o.paste(a, (0, 0)); o.paste(b, (w + 8, 0)); o.save(f'shots/geo_{n}.jpg', quality=88); print('shots/geo_%s.jpg' % n, flush=True)
TYC = [(255, 120, 170), (240, 150, 60), (120, 210, 220), (250, 220, 120), (170, 90, 200), (200, 200, 190), (255, 255, 255), (90, 140, 230), (30, 60, 140), (60, 170, 170), (110, 110, 110), (150, 100, 60), (220, 50, 50), (90, 220, 90), (0, 120, 0), (0, 0, 0), (255, 140, 0)]
def overview(px=.45):
    """the whole map: ground, houses by kind, zones, starting places -> shots/geo_map.jpg"""
    from PIL import ImageFont
    w, h = int((B[2] - B[0]) * px), int((B[3] - B[1]) * px); im = Image.new('RGB', (w, h), (58, 112, 140)); d = ImageDraw.Draw(im); f = lambda p: [((a - B[0]) * px, (b - B[1]) * px) for a, b in p]; late = []
    for g in glob.glob(OUT + 'g_*.binz'):
        ix, iz = map(int, os.path.basename(g)[2:-5].split('_')); a, _ = bx.read(g); q = (a['pos'] + (ix * T, 0, iz * T))[a['idx'].reshape(-1, 3)]; up = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])[:, 1] > .15; q, k = q[up], a['kind'][up]; hi = q[:, :, 1].mean(1) > 4
        for t, c in zip(q[~hi], k[~hi]): d.polygon(f(t[:, [0, 2]]), fill=COL[int(c)])
        late += list(zip(q[hi], k[hi]))
    a, _ = bx.read(OUT + 'buildings.binz'); P, st = a['pts'], a['start']
    for i in range(len(st) - 1): d.polygon(f(P[st[i]:st[i + 1]]), fill=TYC[a['type'][i]])
    for t, c in late: d.polygon(f(t[:, [0, 2]]), fill=(COL[int(c)][0] + 30,) * 3)
    m = json.load(open(OUT + 'map.json')); ft = ImageFont.load_default(15)
    for z in m['zones']: p = f(z['poly']); d.line(p + p[:1], fill=(255, 255, 0), width=2); d.text(np.mean(p, 0).tolist(), z['id'], fill=(255, 255, 0), font=ft)
    for q in m['places']: x, y = f([(q['x'], q['z'])])[0]; d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(255, 0, 0)); d.line([x, y, x + 14 * np.sin(q['yaw']), y + 14 * np.cos(q['yaw'])], fill=(255, 0, 0), width=3); d.text((x + 6, y), q['id'], fill=(255, 255, 255), font=ft)
    im.save('shots/geo_map.jpg', quality=90); print('shots/geo_map.jpg', im.size)
if __name__ == '__main__':
    os.makedirs('shots', exist_ok=True); v = sys.argv[1:]
    if not v: overview(); [pair(*s) for s in SPOTS]
    elif v[0] == 'map': overview()
    elif not v[0].lstrip('-').replace('.', '').isdigit(): [pair(*s) for s in SPOTS if s[0] in v]
    else: [pair(v[i + 3], float(v[i]), float(v[i + 1]), float(v[i + 2]), 1000) for i in range(0, len(v), 4)]
