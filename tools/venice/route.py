"""The racing line through the real streets: least-cost path that likes the middle of the alley, smoothed."""
import numpy as np, cv2, heapq, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import osm
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import unary_union
R = .2                                    # raster cell
X0, Y0, X1, Y1 = -420., -500., 340., 180.
W, H = int((X1 - X0) / R), int((Y1 - Y0) / R)
def px(p): return ((p[0] - X0) / R, (p[1] - Y0) / R)
def polys(g): return [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon']
def raster(gs, img, v):
    for g in gs:
        for q in polys(g):
            cv2.fillPoly(img, [np.round(np.array([px(p) for p in q.exterior.coords]) * 16).astype(np.int32)], v, shift=4)
            for i in q.interiors: cv2.fillPoly(img, [np.round(np.array([px(p) for p in i.coords]) * 16).astype(np.int32)], 0, shift=4)
def city():
    d = osm.load()
    d['water'] = [r for r in d['water'] if r['t'].get('name') != 'Laguna di Venezia']
    d['buildings'] = [b for b in d['buildings'] if b['t'].get('building') not in ('roof',) and b['t'].get('layer', '0') in ('0',) or 'height' in b['t']]
    return d
# hand-picked points through the streets (the way between them is found): (x, y)
VIA = [(-283, -20), (-262, -25), (-235, -8), (-205, 8), (-170, 22), (-150, 48), (-130, 70), (-105, 92), (-70, 62), (-45, 45), (-14, 21),
       (0, 9.5), (26, -11), (45, -28), (66, -45), (72, -72), (95, -85), (126, -97), (139, -104), (155, -113), (168, -121), (167, -135), (185, -139),
       (203, -142), (219, -146), (214, -160), (207, -172), (192, -205), (205, -216), (199, -228), (200, -243), (200, -258), (190, -272), (205, -300), (222, -335), (236, -361), (255, -400), (262, -425)]
VIA = [(-346, 2), (-318, -9), (-292, -17), (-263, -24.5), (-235, -7.5), (-205, 8.5), (-180, 21), (-160, 40), (-138, 67), (-124, 90), (-106, 105), (-78, 82), (-52, 56), (-32, 38),
       (-24.8, 31), (-16.7, 24.2), (2.5, 8.1), (21.5, -7.8), (29, -14.2), (45, -28), (66, -45), (63, -64), (75, -76), (95, -84.6), (126, -97.3), (139, -103), (155, -117), (167, -122), (166, -134), (185, -139),
       (201, -140.5), (219, -146.3), (214.5, -160), (207.5, -170), (192, -203), (188, -211.5), (201, -228), (200, -243), (200, -257), (191, -271), (205, -300), (222, -334), (236.5, -361), (250, -391), (262, -422), (270, -445), (276, -466)]
# legs that may cross water or go under/over a building, and how wide the way is there
CARVE = [((-346, 2), (-292, -17), 1.6), ((-26, 32), (30, -15), 2.2), ((120, -95), (142, -104), 1.5), ((198, -139.6), (220.5, -147), 1.6), ((217, -153), (205, -176), 1.6), ((231, -350), (240, -368), 2.0)]
def free_mask(d):
    m = np.full((H, W), 255, np.uint8)
    raster([r['poly'] for r in d['water']], m, 0)
    raster([r['poly'] for r in d['buildings']], m, 0)
    raster([LineString(c[:2]).buffer(c[2]) for c in CARVE], m, 255)
    return m
def trace(d, pull=1.6):
    m = free_mask(d); dt = cv2.distanceTransform(m, cv2.DIST_L2, 5) * R
    cost = np.where(dt > .3, 1 + 3. / np.clip(dt, .3, pull) ** 1.5, 60.)
    out = []
    def snap(p):
        if any(LineString(c[:2]).distance(Point(p)) < 1 for c in CARVE): return p
        x, y = map(int, px(p)); n = 14; yy, xx = np.mgrid[-n:n + 1, -n:n + 1]
        v = np.minimum(dt[y - n:y + n + 1, x - n:x + n + 1], 1.8) - np.hypot(xx, yy) * R * .25
        i = np.argmax(v); return (p[0] + xx.flat[i] * R, p[1] + yy.flat[i] * R)
    via = [snap(p) for p in VIA]
    for a, b in zip(via, via[1:]):
        (ax, ay), (bx, by) = px(a), px(b); ax, ay, bx, by = map(int, (ax, ay, bx, by)); pad = 60
        x0, x1, y0, y1 = max(0, min(ax, bx) - pad), min(W, max(ax, bx) + pad), max(0, min(ay, by) - pad), min(H, max(ay, by) + pad)
        c = cost[y0:y1, x0:x1]; h, w = c.shape; D = np.full(h * w, 1e18); P = np.full(h * w, -1); s, g = (ay - y0) * w + ax - x0, (by - y0) * w + bx - x0
        D[s] = 0; q = [(0, s)]; cf = c.ravel()
        while q:
            e, u = heapq.heappop(q)
            if u == g: break
            if e > D[u]: continue
            uy, ux = divmod(u, w)
            for dx, dy, l in ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414), (2, 1, 2.236), (1, 2, 2.236), (-2, 1, 2.236), (-1, 2, 2.236), (2, -1, 2.236), (1, -2, 2.236), (-2, -1, 2.236), (-1, -2, 2.236)):
                X, Y = ux + dx, uy + dy
                if 0 <= X < w and 0 <= Y < h:
                    v = Y * w + X; n = e + l * (cf[u] + cf[v]) / 2
                    if n < D[v]: D[v] = n; P[v] = u; heapq.heappush(q, (n, v))
        path = [g]
        while path[-1] != s: path.append(P[path[-1]])
        for u in path[::-1][(1 if out else 0):]:
            uy, ux = divmod(u, w); out.append((X0 + (ux + x0 + .5) * R, Y0 + (uy + y0 + .5) * R))
    return np.array(out), m, dt
def resample(p, step=.5):
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; s = np.arange(0, L[-1], step)
    return np.c_[np.interp(s, L, p[:, 0]), np.interp(s, L, p[:, 1])]
def smooth(p, sig):
    k = np.exp(-.5 * (np.arange(-4 * sig, 4 * sig + 1) / sig) ** 2); k /= k.sum(); n = len(k) // 2
    q = np.vstack([2 * p[0] - p[n:0:-1], p, 2 * p[-1] - p[-2:-n - 2:-1]])
    return np.c_[np.convolve(q[:, 0], k, 'valid'), np.convolve(q[:, 1], k, 'valid')]
def line(d):
    """relaxed: as straight as the walls allow (a string pulled tight, pushed off anything nearer than `keep`)"""
    p, m, dt = trace(d); p = smooth(resample(p), 4)
    gy, gx = np.gradient(cv2.GaussianBlur(dt, (0, 0), 1.5))
    for k in range(400):
        q = p.copy(); lap = np.zeros_like(p); lap[2:-2] = (p[1:-3] + p[3:-1]) * 2 / 3 - (p[:-4] + p[4:]) / 6 - p[2:-2]
        q += lap * .5; q[1:-1] += ((p[:-2] + p[2:]) / 2 - p[1:-1]) * .35
        ix = np.clip(((q[:, 0] - X0) / R).astype(int), 0, W - 1); iy = np.clip(((q[:, 1] - Y0) / R).astype(int), 0, H - 1)
        push = np.clip(1.5 - dt[iy, ix], 0, 1.5) * .25; g = np.c_[gx[iy, ix], gy[iy, ix]]; g /= np.maximum(np.hypot(*g.T), 1e-3)[:, None]
        q += g * push[:, None]; q[0], q[-1] = p[0], p[-1]; p = q
        if k % 40 == 39: p = resample(p)
    p = resample(smooth(p, 3))
    for _ in range(300):              # no bend tighter than about 4.5 m: the corners of the houses give way instead
        h = np.unwrap(np.arctan2(*np.gradient(p, axis=0).T[::-1])); k = np.abs(np.gradient(h)) / .5; k = np.convolve(k, np.ones(5) / 5, 'same')
        w = np.convolve((k > 1 / 4.8).astype(float), np.ones(9) / 9, 'same'); w[:3] = w[-3:] = 0
        if w.max() == 0: break
        q = p.copy(); q[1:-1] += ((p[:-2] + p[2:]) / 2 - p[1:-1]) * (w[1:-1, None] * .9); p = q
    return resample(smooth(resample(p), 2)), m, dt
