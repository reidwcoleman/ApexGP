"""Shared by the people tools: load a raw avatar, split it into islands (triangles joined by shared corners in space AND texture)."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(__file__) + '/..'); import bx
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ROOT = os.path.abspath(os.path.dirname(__file__) + '/../../..'); SRC = ROOT + '/assets-src/biscayne/people'
BONES = __import__('json').load(open(SRC + '/raw/skel_f.json'))['bones']; IX = {b: i for i, b in enumerate(BONES)}
def load(n):
    r = bx.read(f'{SRC}/raw/{n}.binz'); a = r[1] if isinstance(r, tuple) else r; return r
def comps(idx, keys):
    """component number of each triangle; keys: rows, equal rows are the same corner"""
    _, k = np.unique(keys, axis=0, return_inverse=True); t = k.ravel()[idx.reshape(-1, 3)]; n = k.max() + 1
    g = coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), shape=(n, n)); _, lab = connected_components(g, directed=False)
    c = lab[t[:, 0]]; _, c = np.unique(c, return_inverse=True); return c.ravel()
