"""The driver's place. Taken from this owner's own Passo Nero (tools/passo/blender/cockpit.py, built in Blender from nothing: dash, vents, console, door cards, seats, wheel),
brought up to a modern supercar: no pillars or roof (each car has its own), no gear lever, one wide digital panel instead of five dials.  -> public/biscayne/cars/cabin.binz"""
import os, sys, gzip, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import kit as K
R = os.path.expanduser('~/ApexGP-passo/public/passo/cars/'); D = np.dtype([('p', '<i2', 3), ('m', 'u1'), ('a', 'u1'), ('n', '<i2', 2), ('u', '<u2', 2), ('c', 'u1', 4)]); raw = gzip.open(R + 'cockpit.binz').read(); J = json.load(open(R + 'cockpit.json'))
OLD = 'paint gloss plastic chrome dark rubber tail head glass plate letter accent rim amber reverse stop well disc tyreside carbon gen genm texl tex clear leather stitch suede gauge screen mirror glove cloth knit led icon rev'.split()
NEW = dict(chrome='satin', accent='caliper', well='under', letter='satin', rim='satin', clear='clear', led='glow', knit='cloth', glove='leather', texl='gloss', head='gloss', stop='gloss')
def octinv(o):
    o = o / 32767.; x, y = o[:, 0].copy(), o[:, 1].copy(); z = 1 - abs(x) - abs(y); k = z < 0; a, b = x[k].copy(), y[k].copy(); x[k] = (1 - abs(b)) * np.where(a >= 0, 1, -1); y[k] = (1 - abs(a)) * np.where(b >= 0, 1, -1); n = np.stack([x, y, z], 1); return n / np.linalg.norm(n, axis=1, keepdims=True)
def part(k):
    v = J['parts'][k]; V = np.frombuffer(raw, D, v['v'], v['off']); I = np.frombuffer(raw, '<u4', v['i'], v['off'] + v['v'] * 20).reshape(-1, 3); m = V['m'] & 63; name = np.array([K.M[NEW.get(n, n)] if NEW.get(n, n) in K.M else K.M['plastic'] for n in OLD]); s = K.soup((V['p'] / 8000.)[I], octinv(V['n'].astype(float))[I], name[m[I[:, 0]]], (V['c'] / 255.)[I], (V['u'] / 65535.)[I]); s['ao'] = (V['a'] / 255.)[I][..., None].astype(np.float32); s['old'] = m[I[:, 0]].copy(); return s
def quad(c, w, h, tilt, mat, u0=0., u1=1., nx=1):
    """faces the driver (-z), leaning back by tilt"""
    a = np.radians(tilt); up = np.array([0, np.cos(a), np.sin(a)]); n = np.array([0, np.sin(a), -np.cos(a)]); x = np.array([-1., 0, 0]); c = np.array(c); q = [c - x * w / 2 - up * h / 2, c + x * w / 2 - up * h / 2, c + x * w / 2 + up * h / 2, c - x * w / 2 + up * h / 2]; uv = [(u0, 0), (u1, 0), (u1, 1), (u0, 1)]; P = np.array([[q[0], q[1], q[2]], [q[0], q[2], q[3]]]); f = np.cross(P[0, 1] - P[0, 0], P[0, 2] - P[0, 0]); i = [0, 1, 2] if f @ n > 0 else [0, 2, 1]; U = np.array([[uv[0], uv[1], uv[2]], [uv[0], uv[2], uv[3]]]); return K.soup(P[:, i], np.broadcast_to(n, (2, 3, 3)).copy(), K.M[mat], uv=U[:, i])
fix = part('fix'); L = K.comps(fix, 4000); n = L.max() + 1; lo, hi = np.full((n, 3), 9.), np.full((n, 3), -9.)
for c in range(3): np.minimum.at(lo[:, c], L, fix['P'][..., c].min(1)); np.maximum.at(hi[:, c], L, fix['P'][..., c].max(1))
old = np.zeros(n, int); old[L] = fix['old']; tris = np.bincount(L, minlength=n)
glass = (hi[:, 1] > 1.0) | (np.abs(lo[:, 0]).clip(0) > .79) | (hi[:, 0] > .79) | (hi[:, 2] < -.8); inmir = (lo[:, 1] > 1.07) & (np.abs(lo[:, 0]) < .13) & (hi[:, 0] < .13) & (lo[:, 2] > .1) & (hi[:, 1] < 1.215)
dial = (old == OLD.index('gauge')) | ((tris == 864) & (old == OLD.index('genm')) & (lo[:, 1] > .8) & (lo[:, 2] > .33)) | ((old == OLD.index('led')) & (lo[:, 1] > .84) & (hi[:, 1] < .97) & (lo[:, 0] > .14) & (hi[:, 0] < .59) & (lo[:, 2] > .33) & (tris < 200))
drop = glass | inmir | dial; mirror = K.take(fix, inmir[L]); fix = K.take(fix, ~drop[L]); scr = fix['mat'] == K.M['screen']
fix['uv'][scr, :, 0] = .5 + fix['uv'][scr, :, 0] * .5; rv = fix['mat'] == K.M['rev']; fix['uv'][rv, :, 0] = np.clip((.52 - fix['P'][rv][..., 0]) / .31, 0, 1)
c = (.365, .893, .366); fix = K.join([{k: v for k, v in fix.items() if k != 'old'}, quad((c[0], c[1], c[2] + .004), .425, .128, 14, 'gloss'), quad(c, .40, .112, 14, 'screen', 0, .5)]); P = fix['P']; print('fix', len(P), P.min((0, 1)).round(2), P.max((0, 1)).round(2)); mirror.pop('old')
seats, wheel = part('seats'), part('wheel'); seats.pop('old'); wheel.pop('old'); out = {}; G = [set(range(len(K.MATS))) - K.GLASS, K.GLASS]
mc = mirror['P'].reshape(-1, 3); mc = (mc.min(0) + mc.max(0)) / 2; mirror = K.moved(mirror, np.eye(3), -mc)
for k, s, sc in (('fix', fix, 1.2), ('seats', seats, 1.2), ('wheel', wheel, .3), ('mirror', mirror, .3)): out[k] = K.pack(s, sc, None, groups=G)
b, e = K.budget(K.crumbs(K.alike(K.join([fix, K.crumbs(seats, .05)])), .06), 9000, 0, .002, hi=.02, f=K.coarse); out['lo'] = K.pack(b, 1.2, None, groups=G); b, e2 = K.budget(K.crumbs(wheel, .03), 1500, 0, .001, hi=.01, f=K.coarse); out['wheello'] = K.pack(b, .3, None, groups=G); print('lo', e, e2)
K.save(K.OUT + '/cabin.binz', out, dict(wheel=J['wheel'], eye=J['eye'], screen=dict(w=.40, h=.112), mirror=[0, .04, 0]))
