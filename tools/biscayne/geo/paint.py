"""Looks over all paint on the roads after marks.py: zebra crossings that lie on each other, lines that jump sideways where one piece of street meets the next, paint that is not on asphalt.  python tools/biscayne/geo/paint.py [how many of the worst to list]"""
from base import *
from sample import World
def main(top=10):
    R, run_, col = load('paint'); W = World(); st = np.r_[0, np.flatnonzero(np.diff(run_)) + 1]; en = np.r_[st[1:], len(R)] - 1; ok = en > st; st, en = st[ok], en[ok]; mid = (R[:, [0, 1]] + R[:, [3, 4]]) / 2; w = np.hypot(*(R[st][:, [0, 1]] - R[st][:, [3, 4]]).T); near = lambda x: np.round(x).astype(int).tolist()
    Z = [LineString(z).buffer(1.6, cap_style='flat') for z in load('zebras')]; t = STRtree(Z); a, b = t.query(Z, predicate='intersects'); a, b = a[a < b], b[a < b]; ar = np.array([Z[i].intersection(Z[j]).area for i, j in zip(a, b)]); k = np.argsort(-ar); print('zebras', len(Z), 'on each other', int((ar > .2).sum())); [print('   %.1f m2' % ar[i], near(Z[a[i]].intersection(Z[b[i]]).centroid.coords[0])) for i in k[:top] if ar[i] > .2]
    # the ends of the long thin lines
    L = np.hypot(*(mid[en] - mid[st]).T); k = (w < .2) & (L > 2.4); P0, P1 = np.r_[mid[st[k]], mid[en[k]]], np.r_[mid[st[k] + 1], mid[en[k] - 1]]; u = P0 - P1; u /= np.maximum(np.hypot(*u.T), 1e-6)[:, None]; c = np.r_[col[st[k]], col[st[k]]]; y = np.r_[R[st[k], 2], R[en[k], 2]]
    from scipy.spatial import cKDTree; pr = cKDTree(P0).query_pairs(9., output_type='ndarray'); pr = np.r_[pr, pr[:, ::-1]]; i, j = pr.T; v = P0[j] - P0[i]; f = (v * u[i]).sum(1); s = np.abs(v[:, 0] * u[i, 1] - v[:, 1] * u[i, 0]); face = ((u[i] * u[j]).sum(1) < -.9) & (c[i] == c[j]) & (f > -.6) & (np.abs(y[i] - y[j]) < 1); on = np.zeros(len(P0), bool); on[i[face & (s < .3)]] = True; bad = face & (s > .4) & (s < 2.6) & (f < 5) & ~on[i] & ~on[j]; g = {}
    for x, m, q in sorted(zip(s[bad], i[bad], P0[i[bad]].tolist()), reverse=True): g.setdefault((round(q[0] / 12), round(q[1] / 12)), (x, q))
    print('places where a line jumps', len(g)); [print('   %.2f m' % x, near(q)) for x, q in sorted(g.values(), reverse=True)[:top]]
    # points along every strip, 15 cm in from its edges
    n = np.maximum(2, (np.hypot(*(mid[1:] - mid[:-1]).T) / .4).astype(int)); same = run_[1:] == run_[:-1]; q = np.concatenate([R[m] + (R[m + 1] - R[m]) * np.linspace(0, 1, n[m])[:, None] for m in np.flatnonzero(same)]); out = np.zeros(len(q), bool)
    for h in (0, 3): yy, kd, _ = W.at(q[:, h], q[:, h + 1], q[:, h + 2]); out |= ~(np.isfinite(yy) & np.isin(kd, (0, 6, 8)) & (np.abs(yy - q[:, h + 2]) < .1))
    g = {}
    for x, z in (q[out][:, :2] / 6).round().astype(int).tolist(): g[x, z] = g.get((x, z), 0) + 1
    print('points off the asphalt', int(out.sum()), 'of', len(q), 'in', len(g), 'places'); [print('   %d' % v, [k[0] * 6, k[1] * 6]) for k, v in sorted(g.items(), key=lambda x: -x[1])[:top]]
if __name__ == '__main__': main(int(sys.argv[1]) if len(sys.argv) > 1 else 10)
