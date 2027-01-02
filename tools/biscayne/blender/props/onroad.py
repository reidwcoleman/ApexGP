"""What stands on asphalt that should not, or hangs above the ground: counts per kind in extra.binz, fore.binz, things.binz and keys.binz (where lifts, wrecks, racked boats and what stands on a shelf hang or float by intent).   venv python onroad.py"""
import sys, os; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne', ROOT + '/tools/biscayne/geo']; import bx, numpy as np
from sample import World; W = World()
for fn in ('props/extra.binz', 'props/fore.binz', 'geo/things.binz', 'props/keys.binz'):
    for k, v in bx.read(f'{ROOT}/public/biscayne/{fn}')[0].items():
        if k in ('wire', 'ac_roof', 'yacht', 'boat', 'pool', 'parked', 'k_lift', 'k_wreck', 'k_workboat', 'k_racked') or v.ndim != 2 or v.shape[1] < 4 or not len(v): continue
        y, kd, _ = W.at(v[:, 0].astype(float), v[:, 2].astype(float), v[:, 1].astype(float) + .2); bad = np.isin(kd, (0, 6, 8)); off = np.isfinite(y) & (np.abs(y - v[:, 1]) > .12); print(f'{fn[:5]} {k:16s}{len(v):6d}  on asphalt {bad.sum():5d}  off the ground {off.sum():5d}')
