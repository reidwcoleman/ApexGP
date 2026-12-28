"""assets-src/biscayne/life/stage/*.npz (tools/biscayne/blender/life/stage.py) -> public/biscayne/life/stage.binz.  assets-src/biscayne/venv/bin/python tools/biscayne/life/stage_pack.py"""
import sys, os, glob, numpy as np; sys.path.insert(0, 'tools/biscayne'); import bx
A, S, tot = {}, {}, 0
for f in sorted(glob.glob('assets-src/biscayne/life/stage/*.npz')):
    k = os.path.basename(f)[:-4]; d = np.load(f); T = d['i'].reshape(-1); u, first, inv = np.unique(T, return_index=True, return_inverse=True); order = np.argsort(first); new = np.empty(len(u), int); new[order] = np.arange(len(u)); T = new[inv]; o = u[order]      # corners in the order they are first used
    if k[:-1] in ('broom', 'rake', 'blowtube', 'drill', 'guitar', 'paddle', 'crate', 'rod'): d = {**d}; d['m'] = d['m'].copy(); d['m'][:, 0] = 9      # (in the hands: src/biscayne/life/gear.ts `hold`)
    A[k + 'p'] = d['p'][o].astype('f4'); A[k + 'n'] = np.clip(np.round(d['n'][o] * 127), -127, 127).astype('i1'); A[k + 'c'] = np.clip(d['c'][o], 0, 255).astype('u1'); A[k + 'm'] = np.clip(d['m'][o], 0, 255).astype('u1'); A[k + 'h'] = d['h'][o].astype('f4'); A[k + 'i'] = T.astype('u4'); S.update({k + 'p': (.0005,) * 3, k + 'n': 'delta', k + 'c': 'delta', k + 'm': 'delta', k + 'h': (.0005,) * 4, k + 'i': 'mesh'}); tot += len(T) // 3
bx.write('public/biscayne/life/stage.binz', A, small=S); print(len(A) // 6, 'levels', tot, 'triangles', os.path.getsize('public/biscayne/life/stage.binz') // 1000, 'KB')
