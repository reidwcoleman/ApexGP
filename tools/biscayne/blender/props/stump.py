"""What is left of a street tree that came down: sawn off knee high, the cut grey with rings and a crack. blender -b --python stump.py"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
out = []
for lod in (0, 1, 2):
    m = Mesh(lod); n = [16, 10, 7][lod]; rng = np.random.default_rng(5); th = np.linspace(0, 2 * np.pi, n + 1); lob = 1 + .07 * np.sin(th * 3 + 1) + .05 * np.sin(th * 5 + 2); hs = [(-.12, .50), (.02, .40), (.10, .31), (.24, .265), (.40, .255)][::1 if lod == 0 else 2]; P, N, U = [], [], []
    for h, r in hs: k = 1 + (lob - 1) * (1 + 3 * max(0, .3 - h)); P.append(np.stack([np.cos(th) * r * k, np.full(n + 1, h) + (.05 * np.cos(th - .6) if h > .3 else 0), np.sin(th) * r * k], 1)); N.append(np.stack([np.cos(th), np.full(n + 1, .5 * max(0, .2 - h) / .2), np.sin(th)], 1)); U.append(np.stack([th / 6.28318, np.full(n + 1, h * .6)], 1))
    m.grid(np.stack(P), np.stack(U), N=np.stack(N), w=np.zeros((len(hs), n + 1, 4)), col=np.broadcast_to(V(.80, .78, .74), (len(hs), n + 1, 3)), flip=False); m.c[-1][:, 3] = 5 / 255
    top = P[-1]; c = top[:-1].mean(0) + V(.02, .004, -.02); Q = np.vstack([c[None], c + (top[:-1] - c) * .94 + V(0, .006, 0), top[:-1]]); q = n; F = [(0, 1 + (i + 1) % q, 1 + i) for i in range(q)] + [f for i in range(q) for f in ((1 + i, 1 + (i + 1) % q, 1 + q + i), (1 + (i + 1) % q, 1 + q + (i + 1) % q, 1 + q + i))]
    m.raw(Q, np.tile(V(0, 1, 0), (len(Q), 1)), Q[:, [0, 2]] * .5 + .3, F, col=np.vstack([[V(.80, .74, .66)], np.tile(V(1., .95, .86), (q, 1)), np.tile(V(.8, .76, .7), (q, 1))]), w=(0, 0, 0, 0), lay=7); out.append(m)
save('stump', out, dict(kind='plant'), rays=10, reach=.5)
