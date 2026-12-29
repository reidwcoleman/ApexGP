"""Builds the house, bakes its light, writes public/biscayne/house/house.binz.   heavy.sh blender blender -b --python house.py -- [bake samples, 0 = none]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from outside import *
import time
SP = int(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv else 0; t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); parts = {}
def mend(d):
    """a corner where a sheet comes to a point has no way it faces: it takes that of its faces (without it, black pits on every rock)"""
    P, F, N = d['p'], d['f'], d['n']; bad = np.linalg.norm(N, axis=1) < .5
    if not bad.any(): return d
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); a = np.zeros_like(P)
    for i in range(3): np.add.at(a, F[:, i], fn)
    l = np.linalg.norm(a, axis=1); a[l < 1e-12] = (0, 1, 0); d['n'] = N.copy(); d['n'][bad] = a[bad] / np.maximum(np.linalg.norm(a[bad], axis=1), 1e-12)[:, None]; return d
def add(name, m, at=(0, 0, 0), most=None): d = mend(m.out()); d = mend(split(d, most)) if most else d; d['at'] = [float(v) for v in at]; parts[name] = d
s = H(); siding(s); g = H(); inn = H(True); windows(s, g, inn); lane_gable(s, POLE); frame_under(s); print('siding, windows, frame', s.nv); slab(s); always(s); wash_line(s); mesh = H(); fence(s, mesh); add('ext', s, most=1.5); add('fence', mesh); s = H(); under(s); add('junk', s, most=1.4); s = H(); shore(s); add('shore', s, most=2.5); s = H(); litter(s); add('litter', s); add('glass', g)
s = H(); decals(s); add('decal', s, most=1.6);
s = H(); roof(s, True, False); add('roof', s, most=1.6); s = H(); tarp(s); add('tarp', s)
for n in (0, 1): s = H(); porch(s, n); add(f'porch{n}', s)
s = H(); posts = dock(s); add('dock', s); s = H(); yard(s); add('yard', s, most=1.4); s = H(); laundry(s); add('laundry', s); s = H(); skiff(s); add('skiff', s, (L['dock']['x'] + 1.75, -1.42, L['dock']['z1'] + 4.1))
s = H(); [pelican(s, posts[i], a) for i, a in ((15, 2.6), (10, 1.2), (5, -2.2))]; add('pelicans', s)
s = H(True); room(s); add('room', s, most=.27); s = H(True); furnish(s); fridge(s); life(s); s.p += inn.p; s.n += inn.n; s.t += inn.t; s.c += inn.c; s.w += inn.w; s.f += [f + s.nv for f in inn.f]; s.nv += inn.nv; add('stuff', s, most=.32)
def take(a, b, kind):
    """faces of one sort go into a piece of their own (curtains: light comes through them)"""
    d = parts[a]; m = d['par'][d['f'][:, 0], 3] == KIND[kind]; parts[b] = {**{k: (v.copy() if hasattr(v, 'copy') else v) for k, v in d.items()}, 'f': d['f'][m]}; d['f'] = d['f'][~m]
take('stuff', 'curtain', 'curtain')
for n, (m, at) in {**doors(), **wardrobe_doors(), 'fridge_door': fridge_door(), 'fan': fan()}.items(): add(n, m, at, .2 if m.room else None)
s = H(); far(s); add('far', s)
print('built %.0f s' % (time.time() - t0), {k: len(d['f']) for k, d in parts.items()}, sum(len(d['f']) for d in parts.values()))
import housebake as bake; bake.run(parts, SP)
r = quant(parts, ROOT + '/public/biscayne/house/house.binz', {'art': PIC['art'], 'layers': PIC['n'], 'tiles': len(SIZE), 'room': bake.means(parts), 'posts': posts, 'gain': [bake.GAIN['sky'], bake.GAIN['sun']]}); print('file: corners, faces, KB', r, '%.0f s' % (time.time() - t0))
