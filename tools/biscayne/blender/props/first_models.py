"""Models one by one, and small copies of the pictures, so that the game begins with what stands near.   venv python first_models.py [pics]     (10 s; after every pack.py, bake or change of a picture)
  props/{plants,things,plants0}.binz -> props/m/<kind>.binz (each its own file, the same format), props/m/common.binz (what stands nearly everywhere, COMMON), props/m0/<kind>.binz (the finest level of plants, after the first frame), props/kinds.json (size, posts, lamps of every kind: enough to place it)
  props/s/*.webp: the pictures at half their size; leaves and far trees begin with their own small levels (leafm, farm), which are there anyway"""
import sys, os, json, glob; ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')); sys.path[:0] = [ROOT + '/tools/biscayne']; import bx, numpy as np
P = ROOT + '/public/biscayne/props/'
#: within reach at 8 and more of 13 places all over the map (ctx.sys.props.stream.here())
COMMON = 'sign_name ac_big ac_unit bush_areca bush_ixora bush_liriope bush_seagrape bush_croton bush_green bush_bougain palm_sabal_a palm_sabal_b lamp_cobra tuft signal_6 signal_9 signal_ped hydrant plant_agave plant_bop sign_stop sign_speed boat_sail yacht_m bench_a bench_c bench_d planter_long bin bin_b meter hoop bush_ham_a bush_ham_b bush_ham_e bush_ham_f plant_tall_a plant_tall_b plant_tall_c'.split()
def diff(a, planes=False):
    d = np.ascontiguousarray(np.diff(a, axis=0, prepend=a[:1] * 0).T); return d.view(np.uint8).reshape(d.shape[1] * d.shape[0], -1).reshape(d.shape[0], d.shape[1], 2).transpose(0, 2, 1).copy().ravel() if planes else d.copy().ravel()   # (the same as in pack.py)
def undo(d, s, t, planes=False):
    n = len(d) // (2 * s if planes else s); a = d.reshape(s, 2, n).transpose(0, 2, 1).copy().view(np.int16).reshape(s, n) if planes else d.reshape(s, n); return np.cumsum(a.astype(np.int64), axis=1).astype(t).T
def kinds(fn):
    a, m = bx.read(P + fn); V = len(a['c'].reshape(-1)) // 4; A = dict(p=undo(a['p'], 3, np.int16, True), n=a['n'].reshape(4, V).T, t=undo(a['t'], 2, np.int16), c=a['c'].reshape(V, 4), w=undo(a['w'], 4, np.uint8)); f = undo(a['f'], 1, np.uint16); v = i = 0
    for name, q in m['models'].items():
        nv, ni = sum(l['nv'] for l in q['lods'] if l), sum(l['ni'] for l in q['lods'] if l); yield name, q, {**{k: x[v:v + nv] for k, x in A.items()}, 'f': f[i:i + ni]}; v += nv; i += ni
def write(fn, L):
    cat = lambda q: np.concatenate([x[2][q] for x in L]); bx.write(fn, dict(p=diff(cat('p'), True), n=cat('n').T.copy().ravel(), t=diff(cat('t')), c=np.ascontiguousarray(cat('c')), w=diff(cat('w')), f=diff(cat('f'))), dict(models={n: q for n, q, _ in L})); return os.path.getsize(fn)
for d in ('m', 'm0', 's'): os.makedirs(P + d, exist_ok=True)
for f in glob.glob(P + 'm/*') + glob.glob(P + 'm0/*'): os.remove(f)
PIC = {}; EIGHT = {}
def eight(lay, box):
    """a card of leaves is a square whose corners hold nothing (half of it is clear): the square cut to an eight-sided piece that just holds the leaves, 0..1 across the card, in order of angle; and the share of the square it covers"""
    key = (lay, *box)
    if key in EIGHT: return EIGHT[key]
    from PIL import Image
    if lay not in PIC: PIC[lay] = np.asarray(Image.open(f'{P}leaf{ {1: 1, 8: 2}[lay]}.webp').convert('RGBA'))[..., 3]
    A = PIC[lay]; n = A.shape[0]; x0, y0, x1, y1 = [int(round(v * n)) for v in box]; m = A[max(0, y0):y1, max(0, x0):x1] > 70; h, w = m.shape; y, x = np.nonzero(m); pad = .012; x = (x + .5) / w; y = (y + .5) / h
    a0, a1, b0, b1 = max(0, x.min() - pad), min(1, x.max() + pad), max(0, y.min() - pad), min(1, y.max() + pad); out = []
    for cx, cy, sx, sy in ((a0, b0, 1, 1), (a1, b0, -1, 1), (a1, b1, -1, -1), (a0, b1, 1, -1)):   # each corner: the largest triangle without a leaf in it
        dx, dy = (x - cx) * sx, (y - cy) * sy; best = (0, 0, 0); half = min(.49 * (a1 - a0), .49 * (b1 - b0))
        for t in np.linspace(.12, 1.45, 60):
            c = (dx * np.cos(t) + dy * np.sin(t)).min() - pad
            if c > 0: p, q = min(c / np.cos(t), half), min(c / np.sin(t), half); best = max(best, (p * q, p, q))
        _, p, q = best; pts = [(cx, cy + sy * q), (cx + sx * p, cy)]; out += pts if sx * sy > 0 else pts[::-1]
    out = np.array(out); area = abs(np.sum(out[:, 0] * np.roll(out[:, 1], -1) - np.roll(out[:, 0], -1) * out[:, 1])) / 2; EIGHT[key] = (out, area); return EIGHT[key]
SAVED = [0, 0]
def tight(q, a):
    """all cards of leaves of a model cut to their eight sides: the same nine corners and eight triangles, moved in on the card's own (bent) face"""
    a = {k: v.copy() for k, v in a.items()}; v0 = i0 = 0
    for l in q['lods']:
        if not l: continue
        nv, F = l['nv'], a['f'][i0:i0 + l['ni']].reshape(-1, 3).astype(int); C = a['c'][v0:v0 + nv, 3]; T = a['t'][v0:v0 + nv] * (l['ts'] / 32767) + np.array(l['t']); up = list(range(nv))
        def top(i):
            while up[i] != i: up[i] = up[up[i]]; i = up[i]
            return i
        for t in F: r = top(t[0]); up[top(t[1])] = r; up[top(t[2])] = r
        sets = {}
        for t in F: sets.setdefault(top(t[0]), []).append(t)
        for tr in sets.values():
            ids = np.unique(np.array(tr)); lay = int(C[ids[0]])
            if len(ids) != 9 or len(tr) != 8 or lay not in (1, 8): continue
            lo, hi = T[ids].min(0), T[ids].max(0); uv = (T[ids] - lo) / (hi - lo); mid = int(np.argmin(np.abs(uv - .5).sum(1)))
            if np.abs(uv[mid] - .5).max() > .1 or lo.min() < -.001 or hi.max() > 1.001: continue
            oct8, area = eight(lay, tuple(np.round(np.r_[lo, hi], 3))); rim = [k for k in range(9) if k != mid]; ang = lambda z: np.arctan2(z[:, 1] - .5, z[:, 0] - .5); rim = [rim[k] for k in np.argsort(ang(uv[rim]))]; o8 = oct8[np.argsort(ang(oct8))]
            sh = min(range(8), key=lambda s: np.abs(np.roll(o8, s, 0) - uv[rim]).sum()); new = uv.copy(); new[rim] = np.roll(o8, sh, 0); at = {int(g): k for k, g in enumerate(ids)}; W = np.zeros((9, 9))
            for k in rim:   # where the new corner lies on the old face
                best = None
                for t in tr:
                    A, B, D = (uv[at[int(z)]] for z in t); M = np.array([B - A, D - A]).T
                    if abs(np.linalg.det(M)) < 1e-6: continue
                    s, r = np.linalg.solve(M, new[k] - A); m = min(s, r, 1 - s - r)
                    if best is None or m > best[0]: best = (m, t, (1 - s - r, s, r))
                for z, w in zip(best[1], best[2]): W[k, at[int(z)]] += w
            W[mid, mid] = 1; g = ids + v0
            for key in ('p', 'n', 't', 'c', 'w'):
                old = a[key][g].astype(float); x = np.round(W @ old); info = np.iinfo(a[key].dtype); x = np.clip(x, info.min, info.max)
                if key == 'c': x[:, 3] = old[:, 3]
                if key == 'w': x[:, 2] = old[:, 2]   # (which limb it belongs to is a number, not a measure)
                a[key][g] = x.astype(a[key].dtype)
            SAVED[0] += 1; SAVED[1] += area
        v0 += nv; i0 += l['ni']
    return a
near = [(n, q, tight(q, a)) for n, q, a in kinds('plants.binz')] + [*kinds('things.binz')]; info = {}
for n, q, a in near: info[n] = {k: v for k, v in q.items() if k != 'lods'}; info[n]['levels'] = len(q['lods'])
fine = [(n, write(f'{P}m0/{n}.binz', [(n, q, tight(q, a))])) for n, q, a in kinds('plants0.binz')]; print('cards cut', SAVED[0], 'to', round(SAVED[1] / max(1, SAVED[0]), 3), 'of the square;', {k: round(v[1], 2) for k, v in EIGHT.items()})
for n, _ in fine: info[n]['fine'] = 1
for n in COMMON: info[n]['common'] = 1
def narrow():
    """the far pictures: how wide the card must be at its foot, half way, at .78 and at the top (rows of corners in scatter.ts FarField) to hold the tree from all six sides. A palm's card was empty for two thirds: air costs as much as leaves"""
    from PIL import Image
    cells = json.load(open(P + 'far.json')); A = np.asarray(Image.open(P + 'far.webp').convert('RGBA'))[..., 3]; n = A.shape[1] // 12; Y = np.array([0, .5, .78, 1]); G = np.linspace(.05, 1, 39); tot = 0
    for name, (cx, cy, *_) in cells.items():
        m = np.max([A[int(cy) * n:(int(cy) + 1) * n, (int(cx) + i) * n:(int(cx) + i + 1) * n] for i in range(6)], axis=0) > 46; x = np.abs((np.arange(n) + .5) / n * 2 - 1); need = np.where(m, x, 0).max(1)[::-1]; need = np.where(need > 0, np.minimum(1, need + .05), 0); y = (np.arange(n) + .5) / n
        fits = lambda k: np.array([[all((g + (h - g) * (y[s] - Y[k]) / (Y[k + 1] - Y[k])) >= need[s] - 1e-9) for h in G] for g in G]) if (s := (y >= Y[k]) & (y < Y[k + 1])) is not None else 0
        cost = np.zeros(len(G)); back = []
        for k in range(3): c = np.where(fits(k), cost[:, None] + (G[:, None] + G[None]) / 2 * (Y[k + 1] - Y[k]), 9); back.append(c.argmin(0)); cost = c.min(0)
        j = int(cost.argmin()); tot += cost[j]; w = [j]
        for b in back[::-1]: w.append(int(b[w[-1]]))
        info[name]['wide'] = [round(float(G[i]), 3) for i in w[::-1]]
    print('far cards: on average', round(tot / len(cells), 2), 'of the full card;', {k: info[k]['wide'] for k in list(cells)[:24:5]})
narrow()
json.dump(info, open(P + 'kinds.json', 'w'), separators=(',', ':')); own = [(write(f'{P}m/{n}.binz', [(n, q, a)]), n) for n, q, a in near if n not in COMMON]
print('common', write(P + 'm/common.binz', [x for x in near if x[0] in COMMON]) // 1024, 'KB; own', len(own), sum(o[0] for o in own) // 1024, 'KB, largest', [f'{n} {s // 1024}' for s, n in sorted(own, reverse=True)[:14]], '; finest', sum(s for _, s in fine) // 1024, 'KB; kinds.json', os.path.getsize(P + 'kinds.json') // 1024, 'KB')
if 'pics' in sys.argv or not glob.glob(P + 's/*'):
    from PIL import Image
    for f, q in (('bark', 70), ('barkn', 70), ('hard', 70), ('hardn', 72), ('signs', 66), ('ads', 62)):
        im = Image.open(f'{P}{f}.webp'); print(f, im.size, im.mode, end=' '); im = im.resize((im.width // 2, im.height // 2), Image.BOX); im.save(f'{P}s/{f}.webp', quality=q, method=6, exact=True, alpha_quality=80); print(os.path.getsize(f'{P}s/{f}.webp') // 1024, 'KB')
