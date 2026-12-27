"""Pictures of every tree from six sides for the far distance: 12 cells across (two trees a row), a row for every two trees, 256 x 256 dots each.  blender -b --python bake.py ; then pack.py far"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import json, glob, shoot
names = sorted(os.path.basename(f)[:-4] for f in glob.glob(BUILD + '/*.npz') if os.path.basename(f).startswith(('palm_', 'tree_'))); G, info = {}, {}; CW, CH = 256, 256; ROWS = (len(names) + 1) // 2
for k, n in enumerate(names):
    z = np.load(f'{BUILD}/{n}.npz'); lv = '0'; p, nn, t, c, w, f, a = [z[x + lv].astype(float) for x in 'pntcwfa'];  # (the finest level: all levels have the same outline, and its many small sprays make a finer crown than the large ones of level 2)
    f = f.astype(int); lay = np.round(c[:, 3] * 255).astype(int); c = c.copy(); c[(lay > 1) & (lay < 8), :3] *= np.sqrt(1 - .42 * np.clip((p[(lay > 1) & (lay < 8), 1:2] - 2.6) / 3.4, 0, 1)) if n.startswith('tree_') else 1; hw = np.hypot(p[:, 0], p[:, 2]).max() * 1.02;   # (limbs in the shade of their own crown, as in mats.ts)
    H = p[:, 1].max() * 1.01; col, row = k % 2 * 6, k // 2; info[n] = [col, row, round(float(hw), 3), round(float(H), 3)]
    for i in range(6):
        an = i / 6 * 2 * math.pi; d, r = V(math.sin(an), 0, math.cos(an)), V(math.cos(an), 0, -math.sin(an)); P = np.stack([(col + i + .5 + (p @ r) / hw * .5) * CW, (ROWS - row - 1 + p[:, 1] / H) * CH, p @ d * 1.0], 1); N = np.stack([nn @ r, nn[:, 1], nn @ d], 1); P[:, 2] *= CH / H; P[:, 1] = np.maximum(P[:, 1], (ROWS - 1 - row) * CH + .6)   # (what is under the ground stays out of the row below; the trunk above it stays whole)
        for l in np.unique(lay):
            fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); thin = (np.abs(fn @ d) < np.linalg.norm(fn, axis=1) * .24) & (l in (1, 8, 10))   # (sprays seen from their edge would stand out as needles: mats.ts leaves them out as well)
            m = ~thin & (lay[f[:, 0]] == l); fl = f[m]; u, inv = np.unique(fl, return_inverse=True)
            if len(u): G.setdefault(l, []).append((P[u], N[u], t[u], c[u, :3] * np.sqrt(a[u] * .45 + .55)[:, None], inv.reshape(-1, 3), np.full(len(u), float(l < 2 or l in (8, 10)))))
NI = lambda l: f'{ROOT}/public/biscayne/props/leafn{ {8: 2, 10: 0}.get(l, l) }.webp'
gs = []
for l, L in G.items():
    o = np.cumsum([0] + [len(x[0]) for x in L]); gs.append(dict(p=np.concatenate([x[0] for x in L]) / 100, n=np.concatenate([x[1] for x in L]), t=np.concatenate([x[2] for x in L]), c=np.concatenate([x[3] for x in L]), f=np.concatenate([x[4] + o[i] for i, x in enumerate(L)]), thin=np.concatenate([x[5] for x in L]), img=f'{BUILD}/leaf{ {8: 2, 10: 0}.get(l, l) }.png' if l < 2 or l in (8, 10) else f'{BUILD}/bark_{6 if l == 9 else l - 2}.png', clip=l < 2 or l in (8, 10), ext='EXTEND' if l < 2 or l in (8, 10) else 'REPEAT', nimg=NI(l) if l in (1, 8, 10) else None))
shoot.shoot(gs, (0, 0, 12 * CW / 100, ROWS * CH / 100), (12 * CW, ROWS * CH), BUILD + '/far', ao=.32, dark=.16, samples=32); json.dump(info, open(BUILD + '/far.json', 'w')); print('far', info)
