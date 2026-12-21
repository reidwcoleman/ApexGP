"""The sheet each car's skin wears, drawn inside Blender with numpy: R glass, G black trim (seals, screens' ceramic edge),
B height (0.5 flush; shut lines sink, handles stand proud). 4096 x 2048, laid out as cars.py uv_of() expects."""
import bpy, numpy as np, math

W, H = 4096, 2048
class Sheet:
    def __init__(self):
        self.a = np.zeros((H, W, 3), np.float32); self.a[..., 2] = 0.5
        # view -> (pixels of (u, v) metres, px per metre)
        self.views = dict(side=(lambda y, z: ((y + 2.5) * 409.6, 573 - z * 409.6), 409.6, (0, 0, 2048, 573)),
                          top=(lambda y, x: ((y + 2.5) * 409.6, 573 + (x + 1) * 409.5), 409.6, (0, 573, 2048, 1392)),
                          front=(lambda x, z: ((x + 1) * 480, 2016 - z * 480), 480, (0, 1392, 960, 2048)),
                          rear=(lambda x, z: (2048 + (x + 1) * 1024, 1434 - z * 1024), 1024, (2048, 0, 4096, 1434)))

    def _sdf(self, view, pts, closed, pad):
        f, k, (bx0, by0, bx1, by1) = self.views[view]; P = np.array([f(*p) for p in pts], np.float32); r = pad * k + 3
        x0, y0 = np.maximum(np.floor(P.min(0) - r), (bx0, by0)).astype(int); x1, y1 = np.minimum(np.ceil(P.max(0) + r), (bx1, by1)).astype(int)
        if x1 <= x0 or y1 <= y0: return None
        X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); d = np.full(X.shape, 1e9, np.float32); ins = np.zeros(X.shape, bool)
        Q = P if not closed else np.vstack([P, P[:1]])
        for a, b in zip(Q[:-1], Q[1:]):
            e = b - a; L = max(1e-9, float(e @ e)); t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1]) / L, 0, 1)
            d = np.minimum(d, (X - a[0] - t * e[0]) ** 2 + (Y - a[1] - t * e[1]) ** 2)
            if closed and a[1] != b[1]: ins ^= ((a[1] > Y) != (b[1] > Y)) & (X < (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]) + a[0])
        d = np.sqrt(d); return (slice(y0, y1), slice(x0, x1)), np.where(ins, -d, d), k

    def fill(self, view, pts, ch, v=1.0, grow=0.0):
        r = self._sdf(view, pts, True, max(0, grow) + 0.01)
        if r: s, d, k = r; m = np.clip(0.5 - (d - grow * k), 0, 1); self.a[s][..., ch] = self.a[s][..., ch] * (1 - m) + v * m
    def line(self, view, pts, w=0.004, depth=0.5, ch=2, closed=False, v=0.0):
        r = self._sdf(view, pts, closed, w * 2)
        if not r: return
        s, d, k = r; d = np.abs(d)
        if ch == 2: self.a[s][..., 2] = np.minimum(self.a[s][..., 2], 0.5 - depth * np.exp(-(d / (w * k * 0.62)) ** 2))
        else: self.a[s][..., ch] = np.maximum(self.a[s][..., ch], np.clip(w * k / 2 - d + 0.5, 0, 1) * v)
    def bump(self, view, pts, h=0.3, soft=0.012):
        r = self._sdf(view, pts, True, soft * 2)
        if r: s, d, k = r; self.a[s][..., 2] += h * np.clip(0.5 - d / (soft * k), 0, 1)
    def save(self, path, scale=1.0):
        im = bpy.data.images.new('sheet', W, H, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
        px = np.ones((H, W, 4), np.float32); px[..., :3] = np.clip(self.a[::-1], 0, 1); im.pixels.foreach_set(px.ravel())
        im.filepath_raw = path; im.file_format = 'WEBP'; im.save(filepath=path, quality=88)


def smooth(pts, closed=True, n=10, corners=()):
    """Catmull-Rom through the points; indices in `corners` stay sharp"""
    m = len(pts); out = []
    for i in range(m if closed else m - 1):
        p = [pts[(i + j) % m] if closed else pts[min(m - 1, max(0, i + j))] for j in (-1, 0, 1, 2)]
        if i in corners: p[0] = p[1]
        if (i + 1) % m in corners: p[3] = p[2]
        for k in range(n):
            t = k / n; out.append(tuple(0.5 * (2 * p[1][a] + (p[2][a] - p[0][a]) * t + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t + (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t ** 3) for a in (0, 1)))
    if not closed: out.append(pts[-1])
    return out

def mirror(P): return P + [(a, -b) for a, b in P[::-1] if abs(b) > 1e-6]

def paint(s, path):
    S = Sheet()
    # glass: a rubber seal round it, the ceramic edge inside
    d = smooth(s['dlo'], corners=s.get('dloCorners', ())); S.fill('side', d, 1, 1, 0.017); S.fill('side', d, 0, 1, 0); S.line('side', d, 0.005, 0.35, closed=True)
    for y, lean in s.get('dloSplit', ()):
        zs = [0.90, 1.22]; S.line('side', [(y - lean, zs[0]), (y + lean, zs[1])], s.get('pillar', 0.05), ch=1, v=1.0); 
        r = S._sdf('side', [(y - lean, zs[0]), (y + lean, zs[1])], False, 0.05); sl, dd, k = r; S.a[sl][..., 0] *= np.clip((dd - s.get('pillar', 0.05) * k / 2) + 0.5, 0, 1)
    for k in ('screen', 'backlight'):
        if k not in s: continue
        g = smooth(mirror(s[k])); S.fill('top', g, 1, 1, 0.016); S.fill('top', g, 0, 1, 0.0); S.line('top', g, 0.005, 0.35, closed=True)
    for v, pts, *o in s.get('shut', ()):
        c = o[0] if o else False; P = smooth(pts, c); S.line(v, P, 0.0042, 0.5, closed=c)
        if v in ('top', 'rear', 'front') and any(abs(p[1] if v == 'top' else p[0]) > 1e-6 for p in pts):
            S.line(v, [(a, -b) if v == 'top' else (-a, b) for a, b in P], 0.0042, 0.5, closed=c)
    for v, pts in s.get('black', ()):
        S.fill(v, pts, 1, 1)
    for v, pts, h in s.get('raise', ()): S.bump(v, pts, h)
    S.save(path)
