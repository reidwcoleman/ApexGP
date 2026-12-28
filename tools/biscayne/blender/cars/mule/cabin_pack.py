"""mule_cabin.npz (cabin.py) -> public/biscayne/cars/cabin_mule.binz.   heavy.sh cpu <cars venv>/python mule/cabin_pack.py"""
import sys, os, numpy as np; H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(H, '..')]
import kit as K; from places import *
D = np.load(K.SRC + '/mule_cabin.npz'); S = {}; AT = np.array(AT); E = np.eye(3)
for k in sorted({f.split('.')[0] for f in D.files}): s = K.soup(D[k + '.P'], D[k + '.N'], np.array([K.M[m] for m in D[k + '.m']]), uv=D[k + '.U']); s['col'] = D[k + '.C'].astype(np.float32); S[k] = K.clean(s)
c, s_ = np.cos(TILT), np.sin(TILT); T = np.array([[1, 0, 0], [0, c, -s_], [0, s_, c]]); room, col, own = ('fix', 'seats', 'doorL', 'doorR', 'crankL', 'crankR'), ('lever', 'stalk'), ('wheel', 'mirror', 'needle', 'small', 'charm')
sh = K.Shade(np.concatenate([S[k]['P'] for k in ('fix', 'seats', 'doorL', 'doorR')]), ground=False, rays=48)
for k in room: S[k] = K.shaded(S[k], sh, .20)
ws = K.Shade(np.concatenate([S[k]['P'] for k in ('wheel', 'lever', 'stalk')]), ground=False, rays=48)
for k in ('wheel', *col): S[k] = K.shaded(S[k], ws, .05)
for k in ('fix', 'seats', 'doorL', 'doorR', 'wheel'): n = len(S[k]['P']); S[k] = K.simplify(S[k], .00022 if k != 'wheel' else .00006); print(k, n, '->', len(S[k]['P']))
G = [set(range(len(K.MATS))) - K.GLASS, K.GLASS]; out = {}; off = lambda s: K.moved(s, E, -AT)
for k in room: out[k] = K.pack(off(S[k]), 1.2, None, groups=G)
for k in col: out[k] = K.pack(K.moved(S[k], T, np.array(WHEEL) - AT), 1.2, None, groups=G) # (they stand on the column: here in the cabin's frame)
for k in own: out[k] = K.pack(S[k], .3, None, groups=G)
fine = lambda s: K.take(s, ~np.isin(s['mat'], [K.M['stitch'], K.M['icon']])); far = K.join([fine(off(S[k])) for k in ('fix', 'seats', 'doorL', 'doorR')]); b, e = K.budget(K.crumbs(far, .06), 7600, 0, .002, hi=.05, f=K.coarse); out['lo'] = K.pack(b, 1.2, None, groups=G); b, e2 = K.budget(K.crumbs(fine(S['wheel']), .03), 1300, 0, .001, hi=.01, f=K.coarse); out['wheello'] = K.pack(b, .3, None, groups=G); print('lo', e, e2)
for k, (a, m) in out.items(): q = 128. if k in own else 256.; a['n'] = np.clip(np.round(a['n'] / q) * q, -32512, 32512).astype(np.int16); a['m'][:, 1] = np.clip(np.round(a['m'][:, 1] / 6.) * 6, 0, 255); a['p'] = np.clip(np.round(a['p'] / 2.) * 2, -32766, 32766).astype(np.int16)
cab = lambda p: [round(float(v), 4) for v in np.array(p) - AT]; fr = lambda x, y, z: cab(T @ np.array([x, y, z]) + WHEEL); n = np.array(DIALN); n = n / np.linalg.norm(n); up = np.array([0, 1., 0]) - n * n[1]; up /= np.linalg.norm(up); right = np.cross(up, n); dial = lambda x, y, h=.0052: dict(at=cab(np.array(DIALC) + right * x + up * y + n * h), n=n.round(5).tolist(), up=up.round(5).tolist())
K.save(K.OUT + '/cabin_mule.binz', out, dict(tinted=1, wheel=cab(WHEEL), tilt=TILT, eye=cab(EYE), hip=cab(HIP), mirror=[0, .075, .055], dials=[dial(-DIALX, 0), *[dial(DIALX + sx * .024, sy * .020) for sx, sy in ((-1, 1), (1, 1), (-1, -1), (1, -1))]], horn=fr(0, 0, -.006), selector=fr(-.192, .063, .042), radio=cab((-.105, 1.106, .570)), gas=cab(GASP), brake=cab(BRKP), column=cab(WHEEL), axis=(T @ np.array([0, 0, 1.])).round(5).tolist(), cranks=[cab((.853, .905, .345)), cab((-.853, .905, .345))]))
