"""Shared words of the street furniture: texture layers (hardpics.py paints them), glow numbers (mats.ts reads them), paints, plates with pictures."""
from kit import *
import json
PAINT, GALV, IRON, CONC, WOOD, PLASTIC, CLOTH, RUBBER, STEEL, RUST, BOARDS, WEAVE, AGGR, LOUVRE, DECK, MESH = range(16); SIGN, NAMES, AD, NAMES2 = 32, 33, 34, 35
G = dict(none=0, lamp=1, red=2, yellow=3, green=4, hand=5, walk=6, ad=7, cabin=8, navred=9, navgreen=10, anchor=11, screen=12, pool=13, glass=14, cloth=15, tail=16, bulb=17)
AT = json.load(open(BUILD + '/signs.json')); UV = lambda n: [v / 2048 for v in AT[n]]
galv = lambda m, c='#b9bdbe', r=.42: m.mat(c, GALV, .85, r, 0, 0); alu = lambda m, c='#c9ccce', r=.36: m.mat(c, STEEL, .9, r, 0, 0); iron = lambda m, c='#1d2a26', r=.45: m.mat(c, IRON, .1, r, 0, 0); paint = lambda m, c, r=.38, own=0: m.mat(c, PAINT, .0, r, 0, own); plastic = lambda m, c, r=.45, own=0: m.mat(c, PLASTIC, 0, r, 0, own); conc = lambda m, c='#b8b2a6', r=.85: m.mat(c, CONC, 0, r, 0, 0); wood = lambda m, c='#a5794c', r=.6: m.mat(c, WOOD, 0, r, 0, 0); rubber = lambda m, c='#1c1c1d', r=.8: m.mat(c, RUBBER, 0, r, 0, 0); steel = lambda m, c='#d6d8da', r=.22: m.mat(c, STEEL, 1, r, 0, 0); cloth = lambda m, c, own=0, r=.9: m.mat(c, CLOTH, 0, r, 0, own); glass = lambda m, c='#0c1216', r=.05: m.mat(c, PLASTIC, .35, r, 0, 0); pane = lambda m, c='#a9c4bd': m.mat(c, PLASTIC, .2, .04, G['glass'], 0)
glow = lambda m, name, c='#ffffff': m.mat(c, PLASTIC, 0, .35, G[name], 0)
def rect(w, h, x=0, y=0): return [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]
def rrect(w, h, r, n=4): o = []; [o.append((sx * (w / 2 - r) + r * math.cos(a0 + i / n * math.pi / 2), sy * (h / 2 - r) + r * math.sin(a0 + i / n * math.pi / 2))) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, math.pi * 1.5)) for i in range(n + 1)]; return o
def ngon(n, r, a=0): return [(r * math.cos(a + i / n * 2 * math.pi), r * math.sin(a + i / n * 2 * math.pi)) for i in range(n)]
def picture(m, uv, poly, at=(0, 0, 0), R=None, lay=SIGN, code=0, rough=.42, col=(1, 1, 1)):
    """a flat outline facing +z that shows a piece of one of the pictures"""
    q = np.array(poly, float); lo, hi = q.min(0), q.max(0); t = np.stack([uv[0] + (q[:, 0] - lo[0]) / (hi - lo)[0] * (uv[2] - uv[0]), uv[3] - (q[:, 1] - lo[1]) / (hi - lo)[1] * (uv[3] - uv[1])], 1); tr = ear(q); c = np.cross(q[tr[0][1]] - q[tr[0][0]], q[tr[0][2]] - q[tr[0][0]]); tr = tr if c > 0 else tr[:, ::-1]; P = np.c_[q, 0 * q[:, 0]]; N = np.repeat([[0, 0, 1.]], len(q), 0)
    if R is not None: P, N = P @ R.T, N @ R.T
    m.raw(P + np.asarray(at, float), N, t, tr, col=col, w=(0, rough, code / 255, 0), lay=lay)
def plate(m, name, poly, at, R=None, th=.003, back='#a9adae', two=False, uv=None, lay=SIGN, code=0):
    R = np.eye(3) if R is None else R; galv(m, back, .5); m.prism(poly, th, at, R, b=0); f = R @ V(0, 0, th / 2 + .0012); picture(m, uv or UV(name), poly, np.asarray(at) + f, R, lay, code)
    if two: picture(m, uv or UV(name), poly, np.asarray(at) - f, R @ RY(180), lay, code)
def upost(m, h, y0=-.3):
    """the green-grey steel U channel American signs stand on"""
    galv(m, '#8d948f', .55); q = [(-.03, .012), (-.022, .012), (-.014, -.02), (.014, -.02), (.022, .012), (.03, .012), (.03, .017), (.018, .017), (.010, -.015), (-.010, -.015), (-.018, .017), (-.03, .017)]
    if m.lod: m.box((0, (h + y0) / 2, 0), (.05, h - y0, .03), 0)
    else: m.prism(q, h - y0, (0, (h + y0) / 2, -.02), RX(-90), b=0)
def bolts(m, pts, r=.012, h=.01, up=(0, 1, 0)):
    if m.lod: return
    for p in pts: m.push(p, None if up == (0, 1, 0) else RX(90)); m.lathe([(r, 0), (r, h * .6), (r * .7, h), (0, h)], 6); m.pop()
def make(name, f, lods=3, **meta): save(name, [f(Mesh(i)) or None for i in range(lods)], dict(kind='thing', **{k: v for k, v in meta.items() if k not in ('reach', 'rays')}), rays=meta.get('rays', 18), reach=meta.get('reach', .6))
def built(g):
    """decorator: a function that fills a mesh returns it"""
    def f(m, *a, **k): g(m, *a, **k); return m
    return f
