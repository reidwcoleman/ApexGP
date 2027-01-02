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
s = H(True); room(s); add('room', s, most=.27); s = H(True); furnish(s); fridge(s); life(s); s.p += inn.p; s.n += inn.n; s.t += inn.t; s.c += inn.c; s.w += inn.w; s.f += [f + s.nv for f in inn.f]; s.nv += inn.nv; add('stuff', s, most=.32); add('porcelain', s.porcelain, most=.07)      # (the glaze: corners close enough that its light has no grey clouds)
def take(a, b, kind):
    """faces of one sort go into a piece of their own (curtains: light comes through them)"""
    d = parts[a]; m = d['par'][d['f'][:, 0], 3] == KIND[kind]; parts[b] = {**{k: (v.copy() if hasattr(v, 'copy') else v) for k, v in d.items()}, 'f': d['f'][m]}; d['f'] = d['f'][~m]
take('stuff', 'curtain', 'curtain')
for n, (m, at) in {**doors(), **wardrobe_doors(), 'fridge_door': fridge_door(), 'fan': fan()}.items(): add(n, m, at, .2 if m.room else None)
s = H(); far(s); add('far', s)
print('built %.0f s' % (time.time() - t0), {k: len(d['f']) for k, d in parts.items()}, sum(len(d['f']) for d in parts.values()))
s = H(); words(s); add('letters', s)      # (out of the bake: paint 2 mm proud of the boards would shade their corners black)
# little cubes at points of the room's air: what each face of one gets is what a man standing there gets from that side (sys/house.ts lights him by it)
PX, PY, PZ = np.linspace(-2.7, 2.7, 7), np.array([FL + .75, FL + 1.25, FL + 1.85]), np.linspace(-3.8, 3.8, 9); E = .018; s = H(True); s.m(CONC, '#808080')
for py in PY:
    for pz in PZ:
        for px in PX:
            for ax in range(3):
                for sg in (1, -1):
                    n = np.zeros(3); n[ax] = sg; u = np.roll(n, 1) * sg; v = np.cross(n, u); o = V(px, py, pz) + (n - u - v) * E; s.rect(tuple(o), tuple(u * 2 * E), tuple(v * 2 * E), 1, 1)
add('probes', s)
import housebake as bake; bake.run(parts, SP)
def probes():
    d = parts.pop('probes'); per = len(d['p']) // (len(PX) * len(PY) * len(PZ) * 6); q = d['light'].reshape(-1, 6, per, 8).mean(2)      # (in the order made: height, then z, then x; faces +x -x +y -y +z -z)
    print('probes', len(q), 'sky by face', [round(float(v), 3) for v in q[:, :, 0].mean(0)])
    return {'x': [float(PX[0]), float(PX[-1]), len(PX)], 'y': [float(v) for v in PY], 'z': [float(PZ[0]), float(PZ[-1]), len(PZ)], 'e': [round(float(v), 4) for v in q.ravel()]}
PROBES = probes()
d = parts['door_screen']; l = d['light']; l[:, 0] = np.maximum(l[:, 0], np.median(l[d['n'][:, 2] < -.5, 0]))      # (baked shut, a hand from the front door, its inner face stored black; it stands open all day with that face to the porch)
def onto(a, b):
    """the paint of the words takes the light of the boards it lies on and goes into their piece: no draw call of its own"""
    d, e = parts.pop(a), parts[b]; P = e['p']; q = np.flatnonzero((e['n'][:, 2] > .95) & (np.abs(P[:, 2] - Z1 - .015) < .03) & (e['c'][:, 3].round() == SIDING))
    w = 1 / (((d['p'][:, None, :2] - P[q][None, :, :2]) ** 2).sum(2) + 1e-3) ** 2; d['light'] = (w @ e['light'][q]) / w.sum(1)[:, None]
    e['f'] = np.r_[e['f'], d['f'] + len(P)]
    for k in ('p', 'n', 't', 'c', 'par', 'light'): e[k] = np.r_[e[k], d[k]]
onto('letters', 'ext')
def partition():
    """the bathroom's two thin walls and its lid cast a shadow, the rest of the room does not (it would cost and shade nothing): without it the sun came in at the bathroom window, through both walls, and lay on the floor by the sofa as a white blot. They go into the furniture's piece, which casts one; their light stays the room's"""
    d, e = parts['room'], parts['stuff']; x, y, z = d['p'].T; bx_, bz = L['bath']['x'], L['bath']['z']
    at = (y > FL + .02) & (y < FL + 2.45) & (((np.abs(x - bx_ - .03) < .13) & (z > bz - .14)) | ((np.abs(z - bz + .05) < .08) & (x > bx_ - .07))); m = at[d['f']].all(1); used = np.unique(d['f'][m]); to = np.zeros(len(at), int); to[used] = np.arange(len(used)) + len(e['p'])
    e['f'] = np.r_[e['f'], to[d['f'][m]]]; d['f'] = d['f'][~m]
    for k in ('p', 'n', 't', 'c', 'par', 'light'): e[k] = np.r_[e[k], d[k][used]]
    print('partition: triangles', int(m.sum()))
partition()
r = quant(parts, ROOT + '/public/biscayne/house/house.binz', {'art': PIC['art'], 'layers': PIC['n'], 'tiles': len(SIZE), 'room': bake.means(parts), 'posts': posts, 'gain': [bake.GAIN['sky'], bake.GAIN['sun']], 'probes': PROBES}); print('file: corners, faces, KB', r, '%.0f s' % (time.time() - t0))
