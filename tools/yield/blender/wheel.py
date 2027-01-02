"""a wheel at the origin, its axis along x, the outside towards +x: tyre, rim, brake"""
import numpy as np, math, kit as K
from kit import A, lathe, cyl, box, rot
def wheel(R, W, rim, style, n=44):
    w = W / 2; r = rim; s = .80
    prof = [(-w * .62, r - .006), (-w * .80, r + .004), (-w * .97, r + (R - r) * .38), (-w * 1.0, r + (R - r) * .62), (-w * .93, R - .022), (-w * .80, R - .006), (-w * .60, R), (0, R + .001), (w * .60, R), (w * .80, R - .006), (w * .93, R - .022), (w * 1.0, r + (R - r) * .62), (w * .97, r + (R - r) * .38), (w * .80, r + .004), (w * .62, r - .006)]
    lathe('tyre', (0, 0, 0), (1, 0, 0), K.bspline(prof, 40), 'rubber', n, sharp=80)
    # the tread: blocks with grooves between, and raised rings on the wall
    for g in (-.36, .0, .36): lathe('tyre', (g * w, 0, 0), (1, 0, 0), [(-.0055, R + .0006), (0, R + .0009), (.0055, R + .0006)], 'gloss', n)
    if K.LO < 1.5:
        for s in (1, -1):
            for i in range(54): a = i / 54 * 2 * math.pi; d = A([0, math.cos(a), math.sin(a)]); t = A([0, -math.sin(a), math.cos(a)]); c = d * (R - .0034) + [s * w * .72, 0, 0]; box('tyre', c, (w * .36, .0085, .021), 'rubber', .002, R=A([[1, 0, 0], d, t]))
            lathe('tyre', (0, 0, 0), (s, 0, 0), [(w * .985, r + (R - r) * .40), (w * 1.012, r + (R - r) * .43), (w * 1.012, r + (R - r) * .47), (w * .995, r + (R - r) * .50)], 'rubber', n); lathe('tyre', (0, 0, 0), (s, 0, 0), [(w * .97, r + (R - r) * .76), (w * .995, r + (R - r) * .775), (w * .965, r + (R - r) * .80)], 'rubber', n)
    lathe('wheel', (0, 0, 0), (1, 0, 0), [(-w * .78, r + .003), (-w * .74, r - .012), (-w * .2, r - .028), (w * .5, r - .030), (w * .72, r - .012), (w * .80, r + .006), (w * .74, r + .008)][::-1], 'rim', n); lathe('wheel', (0, 0, 0), (1, 0, 0), [(-w * .78, r + .002), (w * .76, r + .002)], 'rim', n)
    x1 = w * .62; hub = .062
    if style[0] == 'steel':      # a pressed steel wheel, black, with its holes
        lathe('wheel', (0, 0, 0), (1, 0, 0), [(w * .30, r - .02), (w * .18, r * .78), (w * .22, r * .62), (w * .46, r * .44), (w * .44, r * .25), (w * .40, .02)][::-1], style[1], n, sharp=70); m = style[2]
        for i in range(m): a = i / m * 2 * math.pi; c = A([w * .205, math.cos(a) * r * .70, math.sin(a) * r * .70]); cyl('wheel', c - [.002, 0, 0], c + [.006, 0, 0], r * .095, 'gloss', 14)
        cyl('wheel', (w * .36, 0, 0), (w * .58, 0, 0), .040, 'chrome', 20, r2=.034)
    else:
        m, wid, twin, mat = style[1], style[2], style[3], style[4]
        for i in range(m):
            for d in ((-twin, twin) if twin else (0,)):
                a = i / m * 2 * math.pi; L = 12; t = np.linspace(0, 1, L); rr = hub * .6 + (r - .014 - hub * .6) * t; ang = a + d * (.35 + .65 * t); xx = x1 - .012 + .020 * np.sin(t * 2.4) - .030 * t ** 3; ww = (wid * (1 - .35 * np.sin(t * math.pi * .9)) + .012 * np.exp(-((1 - t) / .10) ** 2)) / 2; dp = .030 - .012 * t
                dr = np.stack([0 * ang, np.cos(ang), np.sin(ang)], 1); tg = np.stack([0 * ang, -np.sin(ang), np.cos(ang)], 1); c = dr * rr[:, None] + np.stack([xx, 0 * xx, 0 * xx], 1); e = A([1., 0, 0]); q = [c - tg * ww[:, None] - e * dp[:, None], c - tg * ww[:, None] * .98 - e * .005, c - tg * (ww[:, None] * .82), c + tg * (ww[:, None] * .82), c + tg * ww[:, None] * .98 - e * .005, c + tg * ww[:, None] - e * dp[:, None]]; ns = [-tg, -tg * .9 + e * .4, e - tg * .25, e + tg * .25, tg * .9 + e * .4, tg]
                P = np.stack(q, 1); N = np.stack(ns, 1); k = 6; I, J = np.meshgrid(np.arange(L - 1), np.arange(k - 1), indexing='ij'); u = (I * k + J).ravel(); T = np.vstack([np.stack([u, u + k, u + k + 1], 1), np.stack([u, u + k + 1, u + 1], 1)]); fn = np.cross(P.reshape(-1, 3)[T[:, 1]] - P.reshape(-1, 3)[T[:, 0]], P.reshape(-1, 3)[T[:, 2]] - P.reshape(-1, 3)[T[:, 0]]); f_ = (fn * N.reshape(-1, 3)[T[:, 0]]).sum(1) < 0; T[f_] = T[f_][:, ::-1]; K.add('wheel', P, K.unit(N), T, mat)
        lathe('wheel', (0, 0, 0), (1, 0, 0), [(x1 + .004, .0), (x1 + .004, .026), (x1 - .002, .030), (x1 - .010, hub), (x1 - .05, hub + .006)], mat, 28); cyl('wheel', (x1, 0, 0), (x1 + .010, 0, 0), .026, 'gloss', 24)
    for i in range(5): a = i / 5 * 2 * math.pi + .3; c = A([w * .44 if style[0] == 'steel' else x1 - .016, math.cos(a) * .052, math.sin(a) * .052]); cyl('wheel', c, c + [.016, 0, 0], .009, 'steel', 6)
    b = r * .80; lathe('wheel', (0, 0, 0), (1, 0, 0), [(-.010, .05), (-.010, b), (.010, b), (.010, .05)][::-1], 'disc', 40); cyl('wheel', (-.02, 0, 0), (.03, 0, 0), .07, 'steel', 20)
    # the brake caliper does not turn: its own part
    for t in np.linspace(-.35, .35, 5): c = A([0, math.sin(t + 2.6) * b * .88, math.cos(t + 2.6) * b * .88]); box('caliper', c, (.075, .055, .055), style[-1] if style[-1] in K.MAT and style[0] != 'steel' else 'steel', .012, R=rot(math.degrees(-(t + 2.6))))
