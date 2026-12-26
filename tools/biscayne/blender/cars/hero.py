"""The player's cars: source GLB -> public/biscayne/cars/<id>.binz (+ _hi).   python hero.py fulgor [marea brisa] [--look]
Sorts every face into the game's materials (kit.MATS), takes makers' badges off, lifts the wheels out, own tyres and plate, four levels, shade."""
import sys, os, re, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, glb, tyre as TY
G = lambda r, g, b, ro=.5, me=0: ('genm' if me else 'gen', (r, g, b, ro)); BLACK = G(.05, .05, .052, .6)
B = lambda **k: (lambda c: np.all([(c[:, 'xyz'.index(a[-1])] if a[0] != 'a' else np.abs(c[:, 'xyz'.index(a[-1])])) >= lo for a, (lo, hi) in k.items()] + [(c[:, 'xyz'.index(a[-1])] if a[0] != 'a' else np.abs(c[:, 'xyz'.index(a[-1])])) <= hi for a, (lo, hi) in k.items()], axis=0))  # B(ax=(0,.3), y=(.5,.6)): |x|, y, z within
CFG = dict(
    fulgor=dict(src='d76b9488', yaw=180, L=4.87, wheel=r'Material\.(011|020|042|025)$', still=r'Material\.042$', rimx=1.075,
        mats={'Material.012': 'paint', 'Material.002': 'carbon', 'Material.003': 'satin', 'Material.004': 'glass', 'Material.008': 'clear', 'Material.005': 'low', 'Material.007': 'gloss', 'Material.009': 'tail', 'Material.010': 'reflector', 'Material.011': 'rim', 'Material.020': 'disc', 'Material.042': 'caliper', 'Material.013': 'gloss', 'Material.016': 'mirror', 'Material.017': 'under', 'Material.018': 'grille', 'Material.029': 'drop', 'Material.001': 'under', 'Lamborghini-text-logo-1440x900': 'drop', 'Material.025': 'drop'},
        rules=[(r'Material\.003$', B(ax=(.2, .55), y=(.30, .36), z=(2.2, 2.9)), 'drop'), (r'Material\.003$', B(ax=(0, .42), y=(.42, .62), z=(2.05, 2.5)), 'drop'), (r'Material\.003$', B(ax=(0, .4), y=(.72, .9), z=(-2.5, -2.2)), 'drop'), (r'Material\.003$', B(ax=(.85, 1.2), y=(.38, .7), z=(1.6, 2.4)), 'amber'), (r'Material\.003$', B(ax=(.85, 1.2), y=(.55, .8), z=(-2.45, -1.8)), 'redglass'), (r'Material\.009$', B(ax=(0, .5)), 'brake'), (r'Material\.013$', B(z=(1.6, 2.5), ax=(0, .2)), 'drop'), (r'Material\.018$', B(z=(-1.2, 1.0)), 'drop', 1), (r'Material\.(002|003|010|013|016|017|025)$', B(ax=(0, .74), y=(.28, .98), z=(-.95, 1.0)), 'drop', 1)], plate=(.605, -2.345, 0), core=[(-.98, .98, .5, .84, -2.05, -1.98), (-.62, .62, .14, .8, -2.05, -.95), (-.70, .70, .13, .15, -1.95, 1.9), (-.6, .6, .14, .5, 1.6, 2.1)]),
    marea=dict(src='869feee8', yaw=0, L=4.53, wheel=r'Object_(28|40|153|19|31|155|21|33|147|23|24|35|36|149|150|151|26|38|157|159)/', still=r'brake-caliper|MetalStain', wheels='rear', fz=1.19, fx=.835, fw=.255,
        mats={'car-paint-v2': 'paint', 'McLaren.black': 'gloss', 'plastic.black': 'gloss', '2x_Twill_Carbon_Fibre': 'carbon', '2x_Twill_Carbon_Fibre.001': 'carbon', '2x_Twill_Carbon_Fibre.002': 'gloss', 'Glass_ext': 'glass', 'glass': 'glass', 'Leather_BK_glossy': 'drop', 'Leather_BK_glossy.001': 'drop', 'Metal-gray-smaller.001': 'satin', 'MetalStainlessSteelBrushedElongated005_2K': 'satin', 'Plastic_int_matt': 'drop', 'backights.emissions': 'tail', 'backights.off': 'redglass', 'brake-caliper-paint': 'caliper', 'floor.black': 'under', 'glass.headlights': 'reflector', 'headights.emissions': 'low', 'metal-dark-gray': 'dark', 'mirrors': 'mirror', 'tire-low': 'drop'},
        disc=(.085, .205, -.03), wheelmats={'metal-dark-gray': 'drop', 'Metal-gray-smaller.001': 'rim', 'MetalStainlessSteelBrushedElongated005_2K': 'satin'},
        rules=[(r'Object_(12|14)/', None, 'drop'), (r'Object_79/', None, 'gloss'), (r'Glass_ext', B(ax=(.5, 1), y=(.4, .72), z=(1.5, 2.1)), 'clear'), (r'Object_81/', None, 'clear'), (r'Object_81/', B(z=(-9, 9)), 'clear'), (r'Object_62/', None, 'amber'), (r'Object_87/', None, 'brake'), (r'Object_72/', None, 'plastic'), (r'Object_16[1357]/', None, 'plastic')], plate=(.475, -2.232, 0), core=[(-.8, .8, .16, .62, -2.0, -1.75), (-.55, .55, .16, .76, -1.9, -.9), (-.66, .66, .15, .17, -1.8, 1.75), (-.55, .55, .15, .5, 1.5, 1.95)]),
    brisa=dict(src='1fbf29e2', yaw=0, L=4.6, wheel=r'TR\.DEF-Wheel|_Sidewall_|_Thread_|_Brake Disc_', still=r'calipers',
        mats={'car_main_paint': 'paint', 'Metal_-_Black_rough': 'gloss', 'carbon_fibre': 'carbon', 'Glass_mid_tint': 'glass', 'Glass_rear_lights_main': 'redglass', 'Glass_Clear': 'clear', 'Glass_Tint_max': 'glass', 'interior': 'suede', 'seats': 'leather', 'mirror': 'mirror', 'Brake_Disc': 'disc', 'calipers': 'caliper', 'chrome': 'satin', 'headlights_AHO': 'drl', 'headlights_main': 'low', 'Glass_Amber': 'amber', 'Glass_rear_lights_DHO': 'tail', 'non_lustrous_metal': 'plastic', 'ior_1': 'brake', 'indicator_left': 'left', 'indicator_right': 'right', 'licence_plate_light': 'reverse', 'grill': 'grille', 'Rims': 'rim', 'Sidewall': 'drop', 'Thread': 'drop'},
        wheelmats={'Metal_-_Black_rough': 'dark', 'mirror': 'drop'},
        rules=[(r'roadster\.(038|039|042|071|077|079)_', None, 'drop'), (r'roadster\.(056|057)_', None, 'drop'), (r'roadster\.(014|009|010|008)_', None, 'drop'), (r'roadster\.050_', None, 'reverse')], plate=(.565, -2.262, 0), core=[(-.66, .66, .16, .18, -1.8, 1.7), (-.55, .55, .16, .55, 1.0, 1.9), (-.5, .5, .16, .55, -1.95, -1.0)]),
)
def rot(deg): a = np.radians(deg); return np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
def middles(p):
    l = K.comps(dict(P=p.Q), 3000); k = l.max() + 1; lo, hi = np.full((k, 3), 9e9), np.full((k, 3), -9e9); [(np.minimum.at(lo[:, a], l, p.Q[..., a].min(1)), np.maximum.at(hi[:, a], l, p.Q[..., a].max(1))) for a in range(3)]; return ((lo + hi) / 2)[l]
def spec(p, C, c, wheel):
    """-> material number and colour for each face of a part"""
    n = len(p.P); mat = np.full(n, -1); col = np.full((n, 3, 4), .5, np.float32); d0 = (C.get('wheelmats', {}).get(p.mn) if wheel else None) or C['mats'].get(p.mn, BLACK); L = [(np.ones(n, bool), d0)]
    for rx, box, d, *whole in C['rules']: # `whole`: judged by the middle of each loose piece, not face by face
        if re.search(rx, p.name + '|' + p.mn) and not wheel: L.append((box(middles(p) if whole else c) if box else np.ones(n, bool), d))
    for k, d in L:
        if d == 'drop': mat[k] = -1
        elif isinstance(d, str): mat[k] = K.M[d]
        else: mat[k] = K.M[d[0]]; col[k] = d[1]
    return mat, col
def plate_mesh(y, z, tilt, w=.305, h=.152):
    X = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]; a = np.radians(tilt); R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]); out = []
    for s, dz, m in ((1, 0, 'plate'), (1.075, .0035, 'gloss')):
        P = np.array([[x * s, v * s, dz] for x, v in X]) @ R.T + (0, y, z); q = np.array([[P[0], P[2], P[1]], [P[0], P[3], P[2]]]); uv = np.array([[1, 0], [0, 0], [0, 1], [1, 1]], float); u = np.array([[uv[0], uv[2], uv[1]], [uv[0], uv[3], uv[2]]]); u[..., 0] = u[..., 0]; out.append(K.soup(q, np.repeat((R @ np.array([0, 0, -1.]))[None, None], 2, 0).repeat(3, 1), K.M[m], uv=u))
    return K.join(out)
def build(id):
    C = CFG[id]; g = glb.Glb(f'{K.SRC}/glb/{C["src"]}.glb'); ps = g.parts(); R = rot(C['yaw']); pa = [p for p in ps if C['mats'].get(p.mn) == 'paint']; A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T; Q = np.concatenate([p.P.reshape(-1, 3) for p in pa]) @ R.T; lo, hi = A.min(0), A.max(0); k = C['L'] / (hi[2] - lo[2]); o = np.array([(Q[:, 0].min() + Q[:, 0].max()) / 2, lo[1], (lo[2] + hi[2]) / 2]); body, wh = [], []
    for p in ps:
        P = ((p.P @ R.T - o) * k).astype(np.float32); N = (p.N @ R.T).astype(np.float32); c = P.mean(1); p.Q = P; w = bool(re.search(C['wheel'], p.name + '|' + p.mn)); m, col = spec(p, C, c, w); keep = m >= 0
        if keep.any(): s = K.soup(P[keep], N[keep], m[keep], col[keep]); (wh if w else body).append((s, bool(re.search(C['still'], p.name + '|' + p.mn))))
        if w and re.search(r'tire|Sidewall|Thread|Material\.025', p.mn): wh.append((K.soup(P, N, K.M['tyre']), 'tyre'))
    # wheels: the left side ones, centred
    info = dict(id=id, L=C['L']); W = {}; cen = {}
    for a, sg in (('R', -1), ('F', 1)):
        src = 'R' if C.get('wheels') == 'rear' else a; ss = -1 if src == 'R' else 1; q = lambda s: K.take(s, (s['P'].mean(1)[:, 0] > 0) & (s['P'].mean(1)[:, 2] * ss > 0)); T = K.join([q(s) for s, t in wh if t == 'tyre']); v = T['P'].reshape(-1, 3); l, h = v.min(0), v.max(0); ce = (l + h) / 2; r = float(h[1] - l[1]) / 2; w = float(h[0] - l[0]); rin = float(np.percentile(np.hypot(v[:, 1] - ce[1], v[:, 2] - ce[2]), 1)); cen[a] = [float(ce[0]), r, float(ce[2]) if src == a else C['fz']]; f = 1.
        spin = K.join([q(s) for s, t in wh if t is False]); still = K.join([q(s) for s, t in wh if t is True]); spin = spin if 'disc' not in C else K.join([spin, K.moved(TY.disc(*C['disc']), np.eye(3), ce)]); spin, still = K.moved(spin, np.eye(3), -ce), K.moved(still, np.eye(3), -ce)
        if src != a: f = C['fw'] / w; S = np.diag([f, 1, 1]); spin, still = K.moved(spin, S), K.moved(still, S); w = C['fw']; cen[a][0] = C['fx']
        rimx = float(spin['P'].reshape(-1, 3)[np.isin(np.repeat(spin['mat'], 3), [K.M['rim']])][:, 0].max()); W[a] = (spin, still, r, rin, w, rimx); print(id, a, 'R %.3f rim %.3f w %.3f x %.3f z %.3f rim face %.3f' % (r, rin, w, *cen[a][::2], rimx), len(spin['P']), len(still['P']))
    zc = (cen['F'][2] + cen['R'][2]) / 2; info.update(wheelbase=cen['F'][2] - cen['R'][2], track=[2 * cen['F'][0], 2 * cen['R'][0]], wheelR=[cen['F'][1], cen['R'][1]], tyreW=[W['F'][4], W['R'][4]], ahead=-zc)
    bd = K.clean(K.join([s for s, _ in body])); y, z, t = C['plate']; bd = K.join([bd, plate_mesh(y, z, t)] + ([K.boxes(C['core'])] if 'core' in C else [])); bd['P'][..., 2] -= zc; v = bd['P'].reshape(-1, 3); info.update(width=float(np.ptp(v[np.repeat(bd['mat'] == K.M['paint'], 3)][:, 0])), height=float(v[:, 1].max()), box=[v.min(0).tolist(), v.max(0).tolist()])
    full = [bd]
    for a in 'FR':
        for sg in (1, -1):
            for s in (W[a][0], W[a][1], TY.tyre(W[a][2], W[a][3], W[a][4], 48, False)): q = K.moved(s, np.diag([1, 1, 1]) if sg > 0 else np.diag([-1, 1, -1]), (sg * cen[a][0], cen[a][1], cen[a][2] - zc)); q = dict(q, part=np.full(len(q['P']), 1, np.uint8)); full.append(q)
    whole = K.join(full); print('ALL', len(whole['P']), {K.MATS[m]: int(n) for m, n in zip(*np.unique(bd['mat'], return_counts=True))}, flush=True); return C, info, bd, W, cen, zc, whole
LO = '--lo' in sys.argv # only the coarser levels, the finest stays as it is
PAINT = {K.M['paint'], K.M['paint2']}; GROUPS = [PAINT, set(range(len(K.MATS))) - PAINT - K.GLASS, K.GLASS]
SMOOTH = [K.M[m] for m in ('gloss', 'carbon', 'glass')]; LAMPS = [K.M[m] for m in ('clear', 'reflector', 'low', 'high', 'drl', 'brake', 'tail', 'left', 'right', 'redglass', 'amber')]
def lesser(bd, n, crumb, hi):
    """a coarser body, n = triangles for (paint, black lacquer and glass, lamps, the rest). Smooth sheets by themselves: there a big face must not hang on a corner of a panel gap and take its turned normal (that showed as dents), so they are simplified by their normals first; lamps keep every small part; the rest by place only"""
    out, errs, left = [], [], np.ones(len(bd['P']), bool); f = lambda w: (lambda s, m: K.simplify(s, m, w))
    for mats, m, w, one in ((list(PAINT), n[0], 1.8, True), (SMOOTH, n[1], 1.2, True), (LAMPS, n[2], .35, False)):
        if not m: continue
        k = np.isin(bd['mat'], mats); left &= ~k; t = K.take(bd, k); q = (t['mat'] == K.M['reflector']) & (t['P'][..., 2].max(1) < 0); t['P'][q] += t['N'][q] * .004 # (the bowls of the tail lamps lie on black that is about to move by a millimetre)
        p, e = K.budget(K.unite(t) if one else t, m, 0, .0003, hi=hi, f=f(w)); p, e = (p, e) if len(p['P']) <= m * 1.1 else K.budget(t, m, 0, f=K.coarse, hi=hi); out.append(p); errs.append(e)
    r, e = K.budget(K.take(bd, left), n[3], crumb, f=K.coarse, hi=hi); print('   paint, lacquer, lamps, rest:', [len(p['P']) for p in out + [r]], ['%.1f mm' % (q * 1000) for q in errs + [e]]); return K.straight(K.join(out + [r])), max(errs + [e])
def run(id):
    C, info, bd, W, cen, zc, whole = build(id); sh = K.Shade(whole['P'], False, whole['mat']); v = sh.seen(bd, ('paint', 'glass', 'clear', 'plate')); print(id, 'hidden faces', int((~v).sum())); bd = K.take(bd, v); whole = K.take(whole, sh.seen(whole)); sh = K.Shade(whole['P'], True, whole['mat']); bd = K.shaded(bd, sh); sc = 3.2; hi, lo = {}, {}
    for a in 'FR': spin, still, *r = W[a]; ws = K.Shade(np.concatenate([spin['P'], still['P']]), False); W[a] = (K.take(spin, ws.seen(spin)), K.take(still, ws.seen(still)), *r)
    for lv, (nb, nw, ns) in enumerate([(135000, 15000, 3000), ((15000, 7500, 4500, 5500), 3000, 600), ((4600, 0, 0, 5000), 700, 60)]):
        F = K.coarse if lv else K.simplify; b, e = lesser(K.alike(bd) if lv == 2 else bd, nb, (0, .012, .03)[lv], (.0008, .006, .02)[lv]) if lv else ((bd, 0) if LO else K.budget(bd, nb, 0, f=F, hi=.0008)); T = hi if lv == 0 else lo; T[f'body{lv}'] = K.pack(b, sc, None if lv == 0 else sh, .8, GROUPS); print(id, 'body', lv, len(b['P']), 'error %.2f mm' % (e * 1000), flush=True)
        for a in 'FR':
            spin, still, r, rin, w, rimx = W[a]; ty = TY.tyre(r, rin, w, (112, 56, 28)[lv], lv == 0); s, e = K.budget(K.alike(spin) if lv == 2 else spin, nw, (0, .004, .01)[lv], f=F, hi=(.0008, .004, .02)[lv]); s = K.join([s, ty, TY.tube(rin + .004, rin + .004, -w * .42, w * .42, (64, 32, 16)[lv], 'dark')]); ws = K.Shade(np.concatenate([s['P'], still['P']]), False); T[f'wheel{a}{lv}'] = K.pack(s, .5, ws, .25, GROUPS); q, _ = K.budget(still, ns, f=F, hi=.03); T[f'cal{a}{lv}'] = K.pack(q, .5, ws, .25, GROUPS)
    f, e = K.budget(K.alike(whole), 3300, .12, hi=.06, f=K.coarse, shell=True); lo['far'] = K.pack(f, sc, sh, .8, GROUPS); print('far', len(f['P']), e)
    info['lamps'] = {k: lampspots(bd, m) for k, m in (('head', 'low'), ('tail', 'tail'))}; m = dict(info, wheels={a: [cen[a][0], cen[a][1], cen[a][2] - zc] for a in 'FR'})
    LO or K.save(f'{K.OUT}/{id}_hi.binz', hi, m); K.save(f'{K.OUT}/{id}.binz', lo, m); json.dump(m, open(f'{K.SRC}/{id}.json', 'w'), indent=1); print(json.dumps({k: v for k, v in m.items()}))
def lampspots(s, m):
    c = s['P'][s['mat'] == K.M[m]].mean(1)
    if not len(c): return []
    l = c[c[:, 0] > 0]; q = l.mean(0).round(3).tolist(); return [q, [-q[0], q[1], q[2]]]
if __name__ == '__main__':
    ids = [a for a in sys.argv[1:] if a[0] != '-']
    for id in ids:
        if '--look' in sys.argv:
            import shot; C, info, bd, W, cen, zc, whole = build(id); s = K.take(whole, ~np.isin(whole['mat'], [K.M['glass'], K.M['clear']])); shot.sheet(f'{K.SRC}/look/h_{id}.jpg', s['P'], s['N'], s['mat'].astype(int), K.MATS); print(info)
        else: run(id)
