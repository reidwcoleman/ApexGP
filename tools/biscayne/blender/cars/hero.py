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
        rules=[(r'roadster\.(038|039|042|071|077|079)_', None, 'drop'), (r'roadster\.(056|057)_', None, 'drop'), (r'roadster\.(014|009|010|008)_', None, 'drop'), (r'roadster\.050_', None, 'reverse')], plate=(.565, -2.262, 0), core=[(-.66, .66, .16, .18, -1.8, 1.7), (-.55, .55, .16, .55, 1.0, 1.9), (-.5, .5, .16, .55, -1.95, -1.0), (-.78, .78, .695, .712, -1.78, -.92), (-.70, .70, .2, .70, -.95, -.92)]),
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
def seals(bd, mats=('glass',), out=.0035, into=.0075, up=.0016):
    """rubber round every pane: a low ridge along the open edges of the glass"""
    g = K.take(bd, np.isin(bd['mat'], [K.M[m] for m in mats])); _, iv = np.unique(np.round(g['P'].reshape(-1, 3) / .0005).astype(np.int64), axis=0, return_inverse=True); iv = iv.reshape(-1, 3); n = iv.max() + 1; V = np.zeros((n, 3)); V[iv.ravel()] = g['P'].reshape(-1, 3); N = np.zeros((n, 3)); np.add.at(N, iv.ravel(), g['N'].reshape(-1, 3)); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    E = np.concatenate([iv[:, [0, 1]], iv[:, [1, 2]], iv[:, [2, 0]]]); O = np.concatenate([iv[:, 2], iv[:, 0], iv[:, 1]]); k = np.sort(E, 1); key = k[:, 0] * n + k[:, 1]; u, c = np.unique(key, return_counts=True); one = np.isin(key, u[c == 1]) & (E[:, 0] != E[:, 1]); E, O = E[one], O[one]
    e = V[E[:, 1]] - V[E[:, 0]]; l = np.linalg.norm(e, axis=1); ok = l > .0004; E, O, e = E[ok], O[ok], e[ok] / l[ok, None]; w = V[O] - V[E[:, 0]]; w -= e * (w * e).sum(1, keepdims=True); w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-9); W = np.zeros((n, 3)); [np.add.at(W, E[:, j], w) for j in (0, 1)]; W /= np.maximum(np.linalg.norm(W, axis=1, keepdims=True), 1e-9)
    a, b = E[:, 0], E[:, 1]; T, M = [], []; L = [(-out, .0002, -.75), (-out * .2, up, -.15), (into * .55, up, .15), (into, .0002, .75)]; at = lambda i, q: V[i] + W[i] * q[0] + N[i] * q[1]; no = lambda i, q: (lambda v: v / np.linalg.norm(v, axis=1, keepdims=True))(N[i] + W[i] * q[2])
    for p, q in zip(L, L[1:]):
        A, B, C, D = at(a, p), at(b, p), at(b, q), at(a, q); T += [np.stack([A, B, C], 1), np.stack([A, C, D], 1)]; M += [np.stack([no(a, p), no(b, p), no(b, q)], 1), np.stack([no(a, p), no(b, q), no(a, q)], 1)]
    P, Q = np.concatenate(T), np.concatenate(M); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); bad = (f * Q.mean(1)).sum(1) < 0; P[bad] = P[bad][:, ::-1]; Q[bad] = Q[bad][:, ::-1]; print('   seals', len(P)); return K.clean(K.soup(P, Q, K.M['rubber']))
def pipe(x, y, z, r, t=.0055, deep=.17, seg=44):
    """an exhaust tip: rolled lip, heat-tinted outside, soot inside, black at the end. z = its mouth (behind the car = smaller)"""
    a = np.linspace(0, 2 * np.pi, seg + 1); steel, tint, lip, soot, black = (.62, .61, .60, .24), (.50, .47, .52, .26), (.66, .64, .62, .20), (.17, .16, .155, .72), (.05, .05, .05, .95)
    prof = [(r, z + .16, steel, 'genm'), (r, z + .05, tint, 'genm'), (r, z + .006, lip, 'genm'), (r - t * .25, z + .0012, lip, 'genm'), (r - t * .5, z, lip, 'genm'), (r - t * .75, z + .0012, lip, 'genm'), (r - t, z + .006, soot, 'gen'), (r - t, z + .035, soot, 'gen'), (r - t, z + .11, black, 'gen'), (0, z + deep, black, 'gen')]; out = []
    R = np.array([p[0] for p in prof]); Z = np.array([p[1] for p in prof]); d = np.stack([np.diff(R), np.diff(Z)], 1); fn = np.stack([-d[:, 1], d[:, 0]], 1); fn /= np.linalg.norm(fn, axis=1, keepdims=True)
    def nn(j, e): k = j - 1 if e == 0 else j + 1; v = fn[j] + (fn[k] if 0 <= k < len(fn) and fn[k] @ fn[j] > .3 else 0); return v / np.linalg.norm(v)
    ring = lambda i: np.stack([x + R[i] * np.cos(a), y + R[i] * np.sin(a), np.full(seg + 1, Z[i])], 1)
    for j in range(len(prof) - 1):
        A, B, i = ring(j), ring(j + 1), np.arange(seg); q = lambda n: np.stack([n[0] * np.cos(a), n[0] * np.sin(a), np.full(seg + 1, n[1])], 1); NA, NB = q(nn(j, 0)), q(nn(j, 1)); ca, cb = prof[j][2], prof[j + 1][2]; s = K.soup(np.concatenate([np.stack([A[i], A[i + 1], B[i + 1]], 1), np.stack([A[i], B[i + 1], B[i]], 1)]), np.concatenate([np.stack([NA[i], NA[i + 1], NB[i + 1]], 1), np.stack([NA[i], NB[i + 1], NB[i]], 1)]), K.M[prof[j + 1][3] if j > 4 else 'genm']); s['col'][:seg] = np.array([ca, ca, cb]); s['col'][seg:] = np.array([ca, cb, cb]); out.append(s)
    s = K.join(out); f = np.cross(s['P'][:, 1] - s['P'][:, 0], s['P'][:, 2] - s['P'][:, 0]); bad = (f * s['N'].mean(1)).sum(1) < 0
    for k in ('P', 'N', 'col'): s[k][bad] = s[k][bad][:, ::-1]
    return K.clean(s)
def sooty(bd, box, c):
    """the inside of a pipe that came with the model: soot. box as in B, c = its axis (|x|, y)"""
    m = bd['P'].mean(1); n = bd['N'].mean(1); k = box(m) & np.isin(bd['mat'], [K.M['satin'], K.M['chrome'], K.M['dark']]) & (((np.abs(m[:, 0]) - c[0]) * n[:, 0] * np.sign(m[:, 0]) + (m[:, 1] - c[1]) * n[:, 1]) < -.0004); bd['mat'][k] = K.M['gen']; bd['col'][k] = (.15, .143, .14, .78); print('   soot on', int(k.sum())); return bd
def doormirrors(o=(.898, .888, .470), foot=(.728, .766, .520), a=.108, b=.062, d=.092, nu=56, nv=18):
    """a pair of door mirrors for a car that came without: a painted shell like half an egg, a black rim, the glass 7 mm inside it, a painted blade that runs into the door. o = middle of the opening, foot = where it stands on the door (m, left side)"""
    from numpy import sin, cos; U = np.linspace(0, 2 * np.pi, nu + 1); e = 2 / 2.7; sq = lambda c: np.sign(c) * np.abs(c) ** e; out = []
    def skin(R, mat, tube=True): # rows of points [rows, nu + 1, 3] -> smooth faces
        n = np.cross(np.gradient(R, axis=1), np.gradient(R, axis=0)); n[:, 0] = n[:, -1] = n[:, 0] + n[:, -1]; l = np.linalg.norm(n, axis=2, keepdims=True); n = np.where(l < 1e-9, 0, n / np.maximum(l, 1e-9)); n = -n if tube and (n * (R - R[:, :-1].mean(1, keepdims=True))).sum() < 0 else n
        q = lambda A: np.concatenate([np.stack([A[:-1, :-1], A[:-1, 1:], A[1:, 1:]], 2).reshape(-1, 3, 3), np.stack([A[:-1, :-1], A[1:, 1:], A[1:, :-1]], 2).reshape(-1, 3, 3)]); P, N = q(R), q(n); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); bad = (f * N.sum(1)).sum(1) < 0; P[bad], N[bad] = P[bad][:, ::-1], N[bad][:, ::-1]; z = np.abs(N).sum(2) < .5; fn = f / np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-12); fn[bad] *= -1; N[z] = np.repeat(fn[:, None], 3, 1)[z]; out.append(K.soup(P, N, K.M[mat]))
    def ring(k, z, dx=0., dy=0.): # the outline, a little drawn out toward the car's outside and flat below
        x, y = a * k * sq(cos(U)), b * k * sq(sin(U)); y = np.where(y < 0, y * .86, y) + .10 * x; return np.stack([x + dx, y + dy, np.full_like(x, z) - .16 * x], 1)
    T = np.sin(np.linspace(0, np.pi / 2, nv)); shell = np.stack([ring((1 - t ** 2.3) ** .5, d * t, -.020 * t, -.004 * t) for t in T]); skin(shell, 'paint')
    skin(np.stack([ring(1, 0), ring(.985, -.004), ring(.955, -.0045), ring(.935, -.001), ring(.925, .007)]), 'gloss', False); g = ring(.93, .006); c = g[:-1].mean(0); m = np.stack([np.broadcast_to(c, g.shape), g]); n = np.array([-.16, 0, -1.]) / np.hypot(1, .16); P = np.stack([m[0][:-1], m[1][:-1], m[1][1:]], 1); f = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); w = (f @ n) < 0; P[w] = P[w][:, ::-1]; out.append(K.soup(P, np.broadcast_to(n, P.shape), K.M['mirror']))
    A, B = np.array(foot) - o, np.array([-.040, -.036, .050]); V = np.linspace(0, 1, 9); mid = A + (B - A) * V[:, None] + np.array([.012, -.012, 0]) * np.sin(V * np.pi)[:, None]; ax = np.array([.25, .97, 0]); ax /= np.linalg.norm(ax); th = .0105 + .006 * np.abs(V * 2 - 1) ** 2; ch = .034 + .016 * (1 - V) ** 2
    skin(np.stack([p + np.outer(sq(sin(U)) * t, ax) + np.outer(cos(U) * h, [0, 0, 1]) for p, t, h in zip(mid, th, ch)]), 'paint'); s = K.moved(K.join(out), np.eye(3), o); return K.join([s, K.mirrored(s)])
def extra(id, bd):
    """what the models lack (z still as in the source: the middle of the length is 0)"""
    if id == 'fulgor': # its exhaust had fourteen corners and shone inside
        for x in (.1355, .263): bd = K.take(bd, ~(B(ax=(x - .058, x + .058), y=(.335, .452), z=(-2.6, -1.6))(bd['P'].mean(1)) & (bd['mat'] == K.M['satin'])))
        bd = K.join([bd] + [pipe(s * x, .394, -2.234 + ZC[id], .0498) for x in (.1355, .263) for s in (1, -1)])
    if id == 'marea': bd = K.take(bd, ~(B(ax=(0, .06), y=(.70, .79), z=(-2.03, -1.93))(bd['P'].mean(1)) & (bd['mat'] == K.M['satin']))) # (scraps of bright metal behind the rear grille, which looked like a badge)
    if id == 'marea': bd = sooty(bd, B(ax=(.45, .74), y=(.26, .46), z=(-2.4, -1.72)), (.585, .345))
    return K.join([bd, seals(bd)] + ([doormirrors()] if id == 'brisa' else []))
ZC = dict(fulgor=-.162, marea=-.144, brisa=.005) # (= -ahead)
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
    bd = K.clean(K.join([s for s, _ in body])); y, z, t = C['plate']; bd = K.join([bd, plate_mesh(y, z, t)] + ([K.boxes(C['core'])] if 'core' in C else [])); bd = extra(id, bd); bd['P'][..., 2] -= zc; v = bd['P'].reshape(-1, 3); info.update(width=float(np.ptp(v[np.repeat(bd['mat'] == K.M['paint'], 3) & (v[:, 1] < (.76 if id == 'brisa' else 9))][:, 0]))) # (without its painted mirrors)
    info.update(height=float(v[:, 1].max()), box=[v.min(0).tolist(), v.max(0).tolist()])
    full = [bd]
    for a in 'FR':
        for sg in (1, -1):
            for s in (W[a][0], W[a][1], TY.tyre(W[a][2], W[a][3], W[a][4], 48, False)): q = K.moved(s, np.diag([1, 1, 1]) if sg > 0 else np.diag([-1, 1, -1]), (sg * cen[a][0], cen[a][1], cen[a][2] - zc)); q = dict(q, part=np.full(len(q['P']), 1, np.uint8)); full.append(q)
    whole = K.join(full); print('ALL', len(whole['P']), {K.MATS[m]: int(n) for m, n in zip(*np.unique(bd['mat'], return_counts=True))}, flush=True); return C, info, bd, W, cen, zc, whole
def crevice(sh, P, N, mt, reach=.012, eps=.0004):
    """1 = open, 0 = down in a panel gap: what lies within two fingers. The long rays of the general shade look out of a gap nearly unhindered, so gaps came out as pale lines"""
    k = np.isin(mt, [K.M[m] for m in ('paint', 'gloss', 'carbon')]); o = np.ones(len(P), np.float32); T = P.reshape(-1, 3, 3); big = np.repeat(np.linalg.norm(T - np.roll(T, -1, 1), axis=2).max(1) > np.where((T[..., 2].mean(1) < -1.55) & ('brisa' in sys.argv), .014, .035), 3); _, iv = np.unique(np.round(P / .0005).astype(np.int64), axis=0, return_inverse=True); iv = iv.ravel(); far = np.zeros(iv.max() + 1, bool); far[iv[big]] = True; k &= ~far[iv] # (a corner of a big face would smear its black across the panel)
    a = sh.at(P[k], N[k], reach, eps); o[k] = np.clip((a - .52) / .36, .04, 1); print('   gap corners', int((o < .5).sum())); return o
LO = '--lo' in sys.argv # only the coarser levels, the finest stays as it is
PAINT = {K.M['paint'], K.M['paint2']}; PANES = {K.M['glass'], K.M['clear']}; GROUPS = [PAINT, set(range(len(K.MATS))) - PAINT - PANES, PANES] # (red and amber lenses are as good as opaque: drawn with the solid things)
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
    C, info, bd, W, cen, zc, whole = build(id); sh = K.Shade(whole['P'], False, whole['mat']); v = sh.seen(bd, ('paint', 'glass', 'clear', 'plate')); print(id, 'hidden faces', int((~v).sum())); bd = K.take(bd, v); whole = K.take(whole, sh.seen(whole)); sh = K.Shade(whole['P'], True, whole['mat']); bd = K.shaded(bd, sh); mt = np.repeat(bd['mat'], 3); gap = crevice(sh, bd['P'].reshape(-1, 3), bd['N'].reshape(-1, 3), mt); a0 = bd['ao'].ravel(); a0 = np.where((mt == K.M['paint']) & (gap > .9), np.maximum(a0, .46), a0) * gap; bd['ao'] = a0.reshape(-1, 3, 1).astype(np.float32); # (open paint never gets blacker than that: the shade of a splitter beside it lay on it like soot)
    sc = 3.2; hi, lo = {}, {}
    for a in 'FR': spin, still, *r = W[a]; ws = K.Shade(np.concatenate([spin['P'], still['P']]), False); W[a] = (K.take(spin, ws.seen(spin)), K.take(still, ws.seen(still)), *r)
    for lv, (nb, nw, ns) in enumerate([(135000, 15000, 3000), ((15000, 7500, 4500, 5500), 3000, 600), ((4600, 0, 0, 5000), 700, 60)]):
        F = K.coarse if lv else K.simplify; far = K.take(bd, bd['mat'] != K.M['rubber']) if lv else bd; b, e = lesser(K.alike(far) if lv == 2 else far, nb, (0, .012, .03)[lv], (.0008, .006, .02)[lv]) if lv else ((bd, 0) if LO else K.budget(bd, nb, 0, f=F, hi=.0008)); T = hi if lv == 0 else lo; T[f'body{lv}'] = K.pack(b, sc, None, .8, GROUPS, ao=None if lv == 0 else (lambda P, N, m, _: sh.at(P, N, .8))); print(id, 'body', lv, len(b['P']), 'error %.2f mm' % (e * 1000), flush=True)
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
