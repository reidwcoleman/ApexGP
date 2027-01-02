"""mule_body.npz (body.py) -> public/biscayne/cars/mule.binz, mule_hi.binz: hidden faces out, shade at every corner, four levels of detail. Same steps as hero.py, whose functions it uses.
    heavy.sh cpu <cars venv>/python mule/pack.py [--lo]
Each corner's third number is loose part + 16 x door (1 left, 2 right): cars/hero.ts takes it apart (`split`)"""
import sys, os, json, numpy as np; H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, '..'))
import kit as K, hero as HR; K.unite = lambda s, deg=0: s # (the paint's corners carry rust and wear, and their normals are clean)
D = np.load(K.SRC + '/mule_body.npz'); LO = '--lo' in sys.argv; HR.LO = LO; E = np.eye(3)
def get(n): s = K.soup(D[n + '.P'], D[n + '.N'], np.array([K.M[m] for m in D[n + '.m']]), uv=D[n + '.U']); s['col'] = D[n + '.C'].astype(np.float32); d = D[n + '.d']; s['part'] = ((d >> 4) + 16 * (d & 15)).astype(np.uint8); return K.clean(s)
ZA, R, TW, XF, XR = 1.68, .365, .235, .825, .81; bd, wheel, still, c0, c1, tyre, tyreR = (get(n) for n in ('body', 'wheel', 'still', 'cap0', 'cap1', 'tyre', 'tyreR')); full = [bd] # (the rear tyres are of another tread)
for x, z, cap in ((XF, ZA, c0), (-XF, ZA, None), (XR, -ZA, c1), (-XR, -ZA, c0)):
    for s in (wheel, still, K.budget(tyre if z > 0 else tyreR, 1400, .004, f=K.coarse, hi=.02)[0], cap):
        if s is not None: q = K.moved(s, E if x > 0 else np.diag([-1, 1, -1]), (x, R, z)); full.append(dict(q, part=np.full(len(q['P']), 1, np.uint8)))
whole = K.join(full); print('ALL', len(whole['P']), flush=True); v = bd['P'].reshape(-1, 3); sheet = np.repeat(np.isin(bd['mat'], [K.M['paint'], K.M['paint2']]), 3); lo_, hi_ = v[(v[:, 1] < 1.9) & (np.abs(v[:, 0]) < 1.0)].min(0), v[(v[:, 1] < 1.9) & (np.abs(v[:, 0]) < 1.0)].max(0)
info = dict(id='mule', L=float(hi_[2] - lo_[2]), wheelbase=2 * ZA, track=[2 * XF, 2 * XR], wheelR=[R, R], tyreW=[TW, TW], ahead=float(hi_[2] + lo_[2]) / 2, width=float(np.ptp(v[sheet][:, 0])), height=float(v[sheet][:, 1].max()), box=[lo_.tolist(), hi_.tolist()], split=1, doors=[[.93, .8, .93], [-.93, .8, .93]], open=1.12, wheels=dict(F=[XF, R, ZA], R=[XR, R, -ZA]))
sh = K.Shade(whole['P'], False, whole['mat']); k = sh.seen(bd, ('paint', 'paint2', 'glass', 'clear', 'plate')) | (bd['part'] >= 16); print('hidden faces', int((~k).sum()), flush=True); bd = K.take(bd, k); whole = K.take(whole, sh.seen(whole)); sh = K.Shade(whole['P'], True, whole['mat']); bd = K.shaded(bd, sh); mt = np.repeat(bd['mat'], 3); gap = HR.crevice(sh, bd['P'].reshape(-1, 3), bd['N'].reshape(-1, 3), mt); a0 = bd['ao'].ravel(); front = (bd['P'].reshape(-1, 3)[:, 2] > 2.42) & (np.abs(bd['P'].reshape(-1, 3)[:, 0]) < .935) # (the face is one upright sheet: a corner hard against a moulding or the bumper must not throw its shade across it)
Q = bd['P'].reshape(-1, 3); gatef = (Q[:, 2] < -2.66) & (np.abs(Q[:, 0]) < .71) & (Q[:, 1] > .76) & (Q[:, 1] < 1.10) # (the pressed field and its name: letters 6 mm proud throw no pool of shade round themselves)
front = front | gatef
bd['ao'] = (np.where((mt == K.M['paint']) & (gap > .9), np.maximum(a0, np.where(front, .64, .30)), a0) * np.where(front & (mt == K.M["paint"]), np.maximum(gap, .72), gap)).reshape(-1, 3, 1).astype(np.float32)
grille = (Q[:, 2] > 2.40) & (np.abs(Q[:, 0]) < .52) & (Q[:, 1] > .84) & (Q[:, 1] < 1.052) & (bd['N'].reshape(-1, 3)[:, 2] > .3) & (mt == K.M['gen']) # (bars that stand in daylight, not in the hole behind them)
bd['ao'] = np.where(grille.reshape(-1, 3, 1), np.maximum(bd['ao'], .62), bd['ao']).astype(np.float32)
traps = lambda P: (np.abs(P[:, 0]) < .835) & (P[:, 1] > .775) & (P[:, 1] < 1.45) & (P[:, 2] > -.70) & (P[:, 2] < -.355) # (the two traps: open wire, the daylight goes through them)
bd['ao'] = np.where((traps(Q) & np.isin(mt, [K.M['gen']])).reshape(-1, 3, 1), np.maximum(bd['ao'], .78), bd['ao']).astype(np.float32)
np.savez(K.SRC + '/mule_shaded.npz', **bd)
def seen(P, N, m, r=.8): a = sh.at(P, N, r); a = np.where(traps(P) & np.isin(m, [K.M['gen']]), np.maximum(a, .78), a); side_ = (np.abs(P[:, 0]) > .84) & (np.abs(N[:, 0]) > .35) & (P[:, 1] > .55); a = np.where(np.isin(m, [K.M['paint'], K.M['paint2']]), np.maximum(a, np.where(side_ | (P[:, 2] > 2.2) | (P[:, 1] > 1.2), .70, .42)), a); a = np.where((P[:, 2] > 2.40) & (np.abs(P[:, 0]) < .52) & (P[:, 1] > .84) & (P[:, 1] < 1.052) & (N[:, 2] > .3), np.maximum(a, .62), a); return np.where((P[:, 2] < -2.66) & (np.abs(P[:, 0]) < .71) & (P[:, 1] > .76) & (P[:, 1] < 1.10), np.maximum(a, .80), a)   # (the same for the coarser levels: on their long triangles a dark corner beside a letter became a smear across the gate)
Bc = bd['P'].mean(1); badge = (np.abs(Bc[:, 0]) > .80) & (Bc[:, 1] > .940) & (Bc[:, 1] < 1.010) & (Bc[:, 2] > 1.000) & (Bc[:, 2] < 1.200) & ~np.isin(bd['mat'], [K.M['paint'], K.M['paint2']]); cage = traps(Bc) & (bd['mat'] == K.M['gen']); keep = badge | cage; print('badge', int(badge.sum()), 'traps', int(cage.sum()))
G = HR.GROUPS; hi, lo = {}, {}; sc = 3.2
for lv, (nb, nw, nt) in enumerate([(120000, 4200, 8800), ((18000, 2600, 4200, 7800), 1100, 1900), ((3600, 0, 0, 3600), 240, 460)]):
    F = K.coarse if lv else K.simplify; far = K.take(bd, bd['mat'] != K.M['rubber']) if lv == 2 else K.take(bd, ~keep) if lv == 1 else bd; b, e = HR.lesser(K.alike(far) if lv == 2 else far, nb, (0, .012, .03)[lv], (.0008, .006, .02)[lv]) if lv else ((bd, 0) if LO else K.budget(bd, nb, 0, f=F, hi=.0008));
    b = K.join([b, K.take(bd, keep)]) if lv == 1 else b # (the chase view's level: the name on the wing is read there and the traps' wires are all of them; thinned, the traps were a bare frame)
    T = hi if lv == 0 else lo; T[f'body{lv}'] = K.pack(b, sc, None, .8, G, ao=None if lv == 0 else (lambda P, N, m, _: seen(P, N, m))); print('body', lv, len(b['P']), 'error %.2f mm' % (e * 1000), flush=True)
    rim_, e = K.budget(K.alike(wheel) if lv == 2 else wheel, nw, (0, .004, .01)[lv], f=F, hi=(.0006, .004, .02)[lv]); q, _ = K.budget(still, (400, 200, 60)[lv], f=F, hi=.03)
    for A_, ty in (('F', tyre), ('R', tyreR)):
        t_, e = K.budget(ty, nt, (0, .006, .012)[lv], f=K.coarse if lv else K.simplify, hi=(.0022, .008, .03)[lv]); t_ = t_ if len(t_['P']) <= nt * 1.15 else K.budget(ty, nt, .006, f=K.coarse, hi=.02)[0]
        s = K.join([rim_, t_]); ws = K.Shade(np.concatenate([s['P'], still['P']]), False); T[f'wheel{A_}{lv}'] = K.pack(s, .5, ws, .25, G); T[f'cal{A_}{lv}'] = K.pack(q, .5, ws, .25, G); print('wheel', A_, lv, len(s['P']), flush=True)
    for n, c in (('capA', c0), ('capB', c1)): q, _ = K.budget(c, (1300, 500, 100)[lv], f=F, hi=(.0004, .002, .008)[lv]); T[n + str(lv)] = K.pack(q, .5, None, .25, G)
f, e = K.budget(K.alike(whole), 3600, .12, hi=.06, f=K.coarse, shell=True); lo['far'] = K.pack(f, sc, None, .8, G, ao=lambda P, N, m, _: seen(P, N, m)); print('far', len(f['P']), e)
info['lamps'] = {k: HR.lampspots(bd, m) for k, m in (('head', 'low'), ('tail', 'tail'))}
LO or K.save(f'{K.OUT}/mule_hi.binz', hi, info); K.save(f'{K.OUT}/mule.binz', lo, info); json.dump(info, open(f'{K.SRC}/mule.json', 'w'), indent=1); print(json.dumps(info))
