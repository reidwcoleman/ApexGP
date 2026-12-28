"""mule_body.npz (body.py) -> public/biscayne/cars/mule.binz, mule_hi.binz: hidden faces out, shade at every corner, four levels of detail. Same steps as hero.py, whose functions it uses.
    heavy.sh cpu <cars venv>/python mule/pack.py [--lo]
Each corner's third number is loose part + 16 x door (1 left, 2 right): cars/hero.ts takes it apart (`split`)"""
import sys, os, json, numpy as np; H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, '..'))
import kit as K, tyre as TY, hero as HR; K.unite = lambda s, deg=0: s # (the paint's corners carry rust and wear, and their normals are clean)
D = np.load(K.SRC + '/mule_body.npz'); LO = '--lo' in sys.argv; HR.LO = LO; E = np.eye(3)
def get(n): s = K.soup(D[n + '.P'], D[n + '.N'], np.array([K.M[m] for m in D[n + '.m']]), uv=D[n + '.U']); s['col'] = D[n + '.C'].astype(np.float32); d = D[n + '.d']; s['part'] = ((d >> 4) + 16 * (d & 15)).astype(np.uint8); return K.clean(s)
ZA, R, RIN, TW, XF, XR = 1.55, .365, .1955, .205, .82, .80; bd, wheel, still, c0, c1 = (get(n) for n in ('body', 'wheel', 'still', 'cap0', 'cap1')); full = [bd]
for x, z, cap in ((XF, ZA, c0), (-XF, ZA, None), (XR, -ZA, c1), (-XR, -ZA, c0)):
    for s in (wheel, still, TY.tyre(R, RIN, TW, 48, False), cap):
        if s is not None: q = K.moved(s, E if x > 0 else np.diag([-1, 1, -1]), (x, R, z)); full.append(dict(q, part=np.full(len(q['P']), 1, np.uint8)))
whole = K.join(full); print('ALL', len(whole['P']), flush=True); v = bd['P'].reshape(-1, 3); sheet = np.repeat(np.isin(bd['mat'], [K.M['paint'], K.M['paint2']]), 3); lo_, hi_ = v[(v[:, 1] < 1.9) & (np.abs(v[:, 0]) < 1.0)].min(0), v[(v[:, 1] < 1.9) & (np.abs(v[:, 0]) < 1.0)].max(0)
info = dict(id='mule', L=float(hi_[2] - lo_[2]), wheelbase=2 * ZA, track=[2 * XF, 2 * XR], wheelR=[R, R], tyreW=[TW, TW], ahead=float(hi_[2] + lo_[2]) / 2, width=float(np.ptp(v[sheet][:, 0])), height=float(v[sheet][:, 1].max()), box=[lo_.tolist(), hi_.tolist()], split=1, doors=[[.925, .8, .862], [-.925, .8, .862]], open=1.15, wheels=dict(F=[XF, R, ZA], R=[XR, R, -ZA]))
sh = K.Shade(whole['P'], False, whole['mat']); k = sh.seen(bd, ('paint', 'paint2', 'glass', 'clear', 'plate')) | (bd['part'] >= 16); print('hidden faces', int((~k).sum()), flush=True); bd = K.take(bd, k); whole = K.take(whole, sh.seen(whole)); sh = K.Shade(whole['P'], True, whole['mat']); bd = K.shaded(bd, sh); mt = np.repeat(bd['mat'], 3); gap = HR.crevice(sh, bd['P'].reshape(-1, 3), bd['N'].reshape(-1, 3), mt); a0 = bd['ao'].ravel(); bd['ao'] = (np.where((mt == K.M['paint']) & (gap > .9), np.maximum(a0, .30), a0) * gap).reshape(-1, 3, 1).astype(np.float32)
np.savez(K.SRC + '/mule_shaded.npz', **bd)
G = HR.GROUPS; hi, lo = {}, {}; sc = 3.2
for lv, (nb, nw) in enumerate([(150000, 11000), ((17000, 3000, 4500, 9000), 3200), ((5200, 0, 0, 5200), 900)]):
    F = K.coarse if lv else K.simplify; far = K.take(bd, bd['mat'] != K.M['rubber']) if lv == 2 else bd; b, e = HR.lesser(K.alike(far) if lv == 2 else far, nb, (0, .012, .03)[lv], (.0008, .006, .02)[lv]) if lv else ((bd, 0) if LO else K.budget(bd, nb, 0, f=F, hi=.0008)); T = hi if lv == 0 else lo; T[f'body{lv}'] = K.pack(b, sc, None, .8, G, ao=None if lv == 0 else (lambda P, N, m, _: sh.at(P, N, .8))); print('body', lv, len(b['P']), 'error %.2f mm' % (e * 1000), flush=True)
    s, e = K.budget(K.alike(wheel) if lv == 2 else wheel, nw, (0, .004, .01)[lv], f=F, hi=(.0005, .004, .02)[lv]); s = K.join([s, TY.tyre(R, RIN, TW, (112, 56, 28)[lv], lv == 0)]); ws = K.Shade(np.concatenate([s['P'], still['P']]), False); T[f'wheelF{lv}'] = K.pack(s, .5, ws, .25, G); q, _ = K.budget(still, (400, 200, 60)[lv], f=F, hi=.03); T[f'calF{lv}'] = K.pack(q, .5, ws, .25, G)
    for n, c in (('capA', c0), ('capB', c1)): q, _ = K.budget(c, (4000, 900, 160)[lv], f=F, hi=(.0002, .002, .008)[lv]); T[n + str(lv)] = K.pack(q, .5, None, .25, G)
f, e = K.budget(K.alike(whole), 3600, .12, hi=.06, f=K.coarse, shell=True); lo['far'] = K.pack(f, sc, sh, .8, G); print('far', len(f['P']), e)
info['lamps'] = {k: HR.lampspots(bd, m) for k, m in (('head', 'low'), ('tail', 'tail'))}
LO or K.save(f'{K.OUT}/mule_hi.binz', hi, info); K.save(f'{K.OUT}/mule.binz', lo, info); json.dump(info, open(f'{K.SRC}/mule.json', 'w'), indent=1); print(json.dumps(info))
