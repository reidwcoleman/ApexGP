"""Venetian house fronts: plaster worn back to the brick, Istrian stone round every opening, dark green shutters, shops below."""
import math
from mesh import Frame, fquad, box, tube, lathe
PAL = [(206, 142, 112), (218, 166, 116), (224, 198, 154), (200, 128, 104), (230, 212, 180), (210, 156, 130), (190, 116, 92), (222, 184, 132), (212, 186, 160), (234, 222, 198), (198, 146, 114), (220, 174, 146), (204, 112, 86), (224, 192, 122), (226, 206, 176), (214, 172, 150)]
SHUT = [(34, 62, 44), (30, 52, 40), (44, 70, 52), (74, 50, 34), (92, 62, 40), (54, 74, 66), (36, 44, 40), (120, 116, 104)]
STONE = (222, 217, 204); IRON = (30, 31, 32)
def style(r, H, comm=False, grand=False):
    s = dict(tint=r.choice(PAL), kind='brick' if r.random() < .16 else 'plaster', peel=min(1, max(0, r.gauss(.42, .2))), shut=r.choice(SHUT), shutters=r.random() < .82, stone=(lambda k: tuple(int(c * k * r.uniform(.985, 1.01)) for c in STONE))(r.uniform(.84, 1.02)),
             bay=r.uniform(2.15, 3.0), ww=r.uniform(.84, 1.05), wh=r.uniform(1.35, 1.7), arch=r.random() < .14, gothic=grand and r.random() < .6, comm=comm, grand=grand, box=r.random() < .62, plinth=r.uniform(.5, 1.0), sash=r.choice([(228, 224, 214), (70, 48, 34), (200, 196, 186), (40, 56, 46)]))
    gy = sum(s['tint']) / 3; s['tint'] = tuple(min(255, max(0, int((gy + (c - gy) * .82) * r.uniform(.93, 1.05)))) for c in s['tint']); g = r.uniform(3.35, 3.9) if comm else r.uniform(2.9, 3.6); fl = [g]; left = H - g
    n = max(1, round(left / r.uniform(2.9, 3.3))); fl += [left / n] * n; s['floors'] = fl
    return s
def panel(m, f, u0, u1, v0, v1, holes, mat, tint, cell, w=0.):
    """a flat wall with holes in it, all one patch of light"""
    H = [(max(u0, a), min(u1, b), max(v0, c), min(v1, d)) for a, b, c, d in holes]; H = [h for h in H if h[1] - h[0] > .01 and h[3] - h[2] > .01]
    ch, sx, sy = m.chart(u1 - u0, v1 - v0, cell); vs = sorted({v0, v1, *(h[2] for h in H), *(h[3] for h in H)})
    for a, b in zip(vs, vs[1:]):
        if b - a < 1e-4: continue
        c = (a + b) / 2; row = sorted((h[0], h[1]) for h in H if h[2] < c < h[3]); x = u0; seg = []
        for p, q in row:
            if p > x: seg.append((x, p))
            x = max(x, q)
        if x < u1: seg.append((x, u1))
        for p, q in seg: fquad(m, f, p, q, a, b, w, mat, tint, None, [(ch, (u - u0) * sx, (v - v0) * sy) for u, v in ((p, a), (q, a), (q, b), (p, b))])
def reveal(m, f, u0, u1, v0, v1, d, mat, tint):
    P = f.P
    m.quad(P(u0, v0, 0), P(u0, v0, -d), P(u0, v1, -d), P(u0, v1, 0), mat, tint, None, None, (*f.t, 0)); m.quad(P(u1, v0, -d), P(u1, v0, 0), P(u1, v1, 0), P(u1, v1, -d), mat, tint, None, None, (-f.t[0], -f.t[1], 0))
    m.quad(P(u0, v1, -d), P(u1, v1, -d), P(u1, v1, 0), P(u0, v1, 0), mat, tint, None, None, (0, 0, -1)); m.quad(P(u0, v0, 0), P(u1, v0, 0), P(u1, v0, -d), P(u0, v0, -d), mat, tint, None, None, (0, 0, 1))
def arch(m, f, u0, u1, v0, v1, w, mat, tint, d=.12, k=7, point=0., rim=None):
    """fills the corners over a round (or pointed) head, and gives the head its underside"""
    c = (u0 + u1) / 2; R = (u1 - u0) / 2; h = v1 - v0; pts = []
    for i in range(2 * k + 1):
        t = math.pi * (1 - i / (2 * k)); x = math.cos(t); y = math.sin(t)
        if point: y = (1 - abs(x) ** 1.55) ** .8 * .72 + .28 * max(0, 1 - abs(x) * 2.4) ** 1.3; y = min(1, y)
        pts.append((c + R * x, v0 + h * y))
    N = f.N()
    for a, b in zip(pts, pts[1:]):
        corner = (u0, v1) if (a[0] + b[0]) / 2 < c else (u1, v1)
        m.add([f.P(*a, w), f.P(*b, w), f.P(*corner, w)], N, [a, b, corner], mat, tint, [(0, 1, 2)])
        m.quad(f.P(*b, w), f.P(*a, w), f.P(*a, w - d), f.P(*b, w - d), mat, tint)
    m.add([f.P(u0, v1, w), f.P(*pts[k], w), f.P(u1, v1, w)], N, [(u0, v1), pts[k], (u1, v1)], mat, tint, [(0, 1, 2)])
    if rim:
        rw, rp, rt = rim
        for a, b in zip(pts, pts[1:]):
            def out(p): x, y = p[0] - c, p[1] - v0; l = math.hypot(x, y * R / h) or 1; return (p[0] + x / l * rw, p[1] + y * R / h / l * rw)
            A, B = out(a), out(b); m.quad(f.P(*a, w + rp), f.P(*b, w + rp), f.P(*B, w + rp), f.P(*A, w + rp), 'istrian', rt, [a, b, B, A], None, N); m.quad(f.P(*A, w + rp), f.P(*B, w + rp), f.P(*B, w), f.P(*A, w), 'istrian', rt)
def glass(m, f, u0, u1, v0, v1, w, sash, seed, det, bars=2):
    fquad(m, f, u0, u1, v0, v1, w, 'glass', (*(200, 200, 200), seed), [(0, 0), (u1 - u0, 0), (u1 - u0, v1 - v0), (0, v1 - v0)])
    if det:
        c = (u0 + u1) / 2; t = .035; fquad(m, f, c - .035, c + .035, v0, v1, w + .03, 'paint', (*sash, 0))
        if bars < 0: return
        for a, b in ((u0, u0 + .055), (u1 - .055, u1)): fquad(m, f, a, b, v0, v1, w + .025, 'paint', (*sash, 0))
        for a, b in ((v0, v0 + .06), (v1 - .055, v1)): fquad(m, f, u0, u1, a, b, w + .025, 'paint', (*sash, 0))
        for i in range(1, bars + 1): v = v0 + (v1 - v0) * i / (bars + 1); fquad(m, f, u0, u1, v - .014, v + .014, w + .02, 'paint', (*sash, 0))
CELL = dict(ivy=(5, 0), strand=(5, 1), bush=(5, 2), creeper=(5, 3), wisteria=(6, 0), geranium=(6, 1), bougain=(6, 2), weeds=(6, 3))      # which picture, which quarter of it (blender/venice/plants.py)
def cuv(kind): lay, k = CELL[kind]; x, y = (k % 2) * .5, 1 - (k // 2) * .5; return lay / 255, [(x, y - .5), (x + .5, y - .5), (x + .5, y), (x, y)]
def card(m, f, u, v, w, size, kind, tint, spin=0., turn=0., tip=0.):
    """one spray against a wall: spin in its own plane, turn left or right, tip its head out"""
    lay, uv = cuv(kind); h = size / 2; c, s = math.cos(spin), math.sin(spin); P = []
    for a, b in ((-h, -h), (h, -h), (h, h), (-h, h)): x, y = a * c - b * s, a * s + b * c; P.append(f.P(u + x * math.cos(turn), v + y * math.cos(tip), max(.012, w + x * math.sin(turn) + (y + h) * math.sin(tip) * .6)))
    m.quad(*P, 'plant', (*tint, lay), uv, None, (f.n[0] * .92, f.n[1] * .92, .39))
def stand(m, p, ang, size, kind, tint, n=None, lean=0.):
    """one spray standing free, to be seen from both sides"""
    lay, uv = cuv(kind); h = size / 2; t = (math.cos(ang), math.sin(ang)); o = (-t[1], t[0]); P = [(p[0] + t[0] * a - o[0] * b * math.sin(lean), p[1] + t[1] * a - o[1] * b * math.sin(lean), p[2] + b * math.cos(lean)) for a, b in ((-h, -h), (h, -h), (h, h), (-h, h))]
    n1 = n or (-o[0] * .8, -o[1] * .8, .6); n2 = n or (o[0] * .8, o[1] * .8, .6); m.quad(*P, 'plant', (*tint, lay), uv, None, n1); m.quad(P[1], P[0], P[3], P[2], 'plant', (*tint, lay), [uv[1], uv[0], uv[3], uv[2]], None, n2)
def flowers(m, f, u0, u1, v, r):
    box(m, f, u0, u1, v, v + .16, .05, .24, 'roof', (190, 110, 80), 'FLRB')
    k = r.choice(['geranium', 'geranium', 'geranium', 'bougain']); n = max(2, round((u1 - u0) / .36))
    for i in range(n): u = u0 + (u1 - u0) * (i + .5) / n; g = r.uniform(.85, 1.1); t = (int(230 * g), int(232 * g), int(215 * g)); card(m, f, u, v + .30, .17, .58, k, t, 0, r.uniform(-.3, .3), .15); card(m, f, u + r.uniform(-.1, .1), v + .02, .26, r.uniform(.45, .75), 'strand', t, 0, r.uniform(-.3, .3), .05) if r.random() < .7 else None
    return
    for i in range(int((u1 - u0) * 17)):
        u = r.uniform(u0 - .04, u1 + .04); h = r.uniform(.05, .3); w = r.uniform(.05, .33); s = r.uniform(.05, .1); a = r.uniform(-.9, .9); hang = r.random() < .3; vv = v + .14 + (-h if hang else h * .6); w = .26 if hang else w; g = r.uniform(.6, 1.15); t = c if r.random() < .4 else tuple(int(q * g) for q in (70, 104, 48))
        p = f.P(u, vv, w); dx, dy = f.t[0] * math.cos(a) + f.n[0] * math.sin(a), f.t[1] * math.cos(a) + f.n[1] * math.sin(a); q = r.uniform(-.6, .6)
        m.quad((p[0] - dx * s, p[1] - dy * s, p[2] - s + q * .03), (p[0] + dx * s, p[1] + dy * s, p[2] - s), (p[0] + dx * s + f.n[0] * s * q, p[1] + dy * s + f.n[1] * s * q, p[2] + s), (p[0] - dx * s + f.n[0] * s * q, p[1] - dy * s + f.n[1] * s * q, p[2] + s), 'leaf', (*t, 0), [(0, 0), (1, 0), (1, 1), (0, 1)])
def window(m, f, u, v, w, h, s, r, det, kind='rect'):
    """an opening with everything round it; det 2 full, 1 plain"""
    u0, u1, v1 = u - w / 2, u + w / 2, v + h; st = (*s['stone'], 0); d = .2; seed = r.random(); top = v1
    if det == 1:        # a long way off: flat, but every part of it there
        fr = .13; fquad(m, f, u0 - fr, u1 + fr, v - .1, v1 + fr, .03, 'istrian', st); fquad(m, f, u0, u1, v, v1, .04, 'glass', (120, 120, 120, seed), [(0, 0), (w, 0), (w, h), (0, h)]); box(m, f, u0 - fr - .05, u1 + fr + .05, v - .11, v, 0, .14, 'istrian', st, 'FTB')
        if s['shutters'] and kind != 'gothic':
            for a, b in (((u0 - fr - w / 2, u0 - fr), (u1 + fr, u1 + fr + w / 2)) if r.random() < .75 else ((u0, u1),)): fquad(m, f, a, b, v, v1, .07, 'paint', (*s['shut'], .5))
        if kind == 'gothic' or s['grand']: box(m, f, u0 - fr, u1 + fr, v1 + fr, v1 + fr + .1, 0, .12, 'istrian', st, 'FB')
        return
    full = det >= 2
    if kind != 'rect':
        rise = w / 2 if kind == 'arch' else w * .72; arch(m, f, u0, u1, v1 - rise, v1, .0, 'istrian' if kind == 'gothic' else s['kind'], (*s['tint'], s['peel']) if kind != 'gothic' else st, .2, 5 if full else 3, 1 if kind == 'gothic' else 0, (.14, .05, st)); top = v1 - rise
    reveal(m, f, u0, u1, v, v1, d, 'istrian', st); glass(m, f, u0, u1, v, v1, -d, s['sash'], seed, True, 2 if full else -1)
    fr = .13; ed = 'FLR' if full else 'F'; box(m, f, u0 - fr, u0, v, top, 0, .05, 'istrian', st, ed); box(m, f, u1, u1 + fr, v, top, 0, .05, 'istrian', st, ed)
    if kind == 'rect': box(m, f, u0 - fr, u1 + fr, v1, v1 + fr, 0, .055, 'istrian', st, 'FLRTB' if full else 'FB'); (box(m, f, u0 - fr - .05, u1 + fr + .05, v1 + fr, v1 + fr + .07, 0, .12, 'istrian', st) if full and s['grand'] else None)
    box(m, f, u0 - fr - .05, u1 + fr + .05, v - .11, v, 0, .15, 'istrian', st, 'FLRTB' if full else 'FTB')
    if kind == 'gothic' and full: lathe(m, f.P(u, v1 + .12, .05), [(0, .0), (.07, .05), (.05, .14), (.1, .2), (.0, .42)], 'istrian', st, 6)
    if s['shutters'] and kind != 'gothic':
        c = (*s['shut'], .5); q = r.random(); lw = w / 2; hv = top + (0 if kind == 'rect' else 0)
        if q < .72:     # folded back against the wall
            for a, b in ((u0 - fr - lw + .02, u0 - fr + .02), (u1 + fr - .02, u1 + fr + lw - .02)): o = r.uniform(.055, .1); box(m, f, a, b, v + .01, hv, o - .035, o, 'paint', c, 'FLRTB' if full else 'FLR')
        elif q < .9: fquad(m, f, u0, u1, v, v1, -.05, 'paint', c); box(m, f, u - .01, u + .01, v, v1, -.05, -.03, 'paint', tuple(int(x * .5) for x in s['shut']) + (0,), 'F')
        else:           # half closed, standing out from the wall
            a = r.uniform(.5, 1.2)
            for k, e in ((u0, -1), (u1, 1)):
                e2 = (k + e * math.cos(a) * lw, math.sin(a) * lw + .05); P = f.P; A, B, C, D = P(k, v, .05), P(e2[0], v, e2[1]), P(e2[0], hv, e2[1]), P(k, hv, .05); uvq = [(0, v), (lw, v), (lw, hv), (0, hv)]
                m.quad(A, B, C, D, 'paint', c, uvq); m.quad(B, A, D, C, 'paint', c, uvq)
    if s['box'] and full and r.random() < .75: flowers(m, f, u0 - .05, u1 + .05, v - .02, r)
def balcony(m, f, u0, u1, v, s, r, stone=True):
    st = (*s['stone'], 0); d = .8; box(m, f, u0, u1, v - .16, v, 0, d, 'istrian', st, 'FLRTB')
    for u in (u0 + .25, u1 - .25): box(m, f, u - .09, u + .09, v - .5, v - .16, 0, .55, 'istrian', st, 'FLRB')
    if stone:
        box(m, f, u0, u1, v + .84, v + .97, d - .2, d, 'istrian', st, 'FKLRTB'); [box(m, f, a, b, v + .84, v + .97, 0, d - .2, 'istrian', st, 'LRTB') for a, b in ((u0, u0 + .18), (u1 - .18, u1))]; n = max(3, int((u1 - u0) / .2))
        for i in range(n + 1): u = u0 + .09 + (u1 - u0 - .18) * i / n; lathe(m, f.P(u, v, d - .1), [(.05, 0), (.03, .12), (.065, .3), (.03, .62), (.05, .84)], 'istrian', st, 5)
    else:
        for w in (d,): tube(m, f.P(u0, v + .95, w), f.P(u1, v + .95, w), .018, 'iron', IRON, 5)
        for u in (u0, u1): tube(m, f.P(u, v + .95, 0), f.P(u, v + .95, d), .018, 'iron', IRON, 5)
        n = int((u1 - u0) / .12)
        for i in range(n + 1): u = u0 + (u1 - u0) * i / n; tube(m, f.P(u, v, d - .01), f.P(u, v + .95, d - .01), .008, 'iron', IRON, 4)
def lamp(m, f, u, v):
    """the pink glass lantern on its iron arm"""
    P = f.P; pts = [P(u, v, 0), P(u, v + .28, .16), P(u, v + .36, .4), P(u, v + .3, .62)]
    for a, b in zip(pts, pts[1:]): tube(m, a, b, .016, 'iron', IRON, 5)
    tube(m, P(u, v - .25, 0), P(u, v + .26, .3), .011, 'iron', IRON, 5); box(m, f, u - .05, u + .05, v - .32, v + .12, 0, .025, 'iron', IRON, 'FLRTB')
    c = P(u, v - .3, .62); lathe(m, c, [(.07, 0), (.15, .36)], 'lampglass', (240, 214, 206), 6); lathe(m, c, [(.17, .36), (.13, .44), (.05, .52), (.03, .6), (0, .63)], 'iron', IRON, 6); lathe(m, c, [(0, -.06), (.05, -.03), (.08, 0)], 'iron', IRON, 6)
    for k in range(6): t = k / 6 * 6.2832; tube(m, (c[0] + math.cos(t) * .07, c[1] + math.sin(t) * .07, c[2]), (c[0] + math.cos(t) * .152, c[1] + math.sin(t) * .152, c[2] + .36), .007, 'iron', IRON, 4)
def sign(m, f, u, v, w, h, layer, uv, off=.02, tint=(255, 255, 255)):
    a, b, c, d = uv; box(m, f, u - w / 2, u + w / 2, v - h / 2, v + h / 2, 0, off, 'istrian', (90, 90, 90, 0), 'LRTB'); fquad(m, f, u - w / 2, u + w / 2, v - h / 2, v + h / 2, off, 'sign', (*tint, layer / 255), [(a, b), (c, b), (c, d), (a, d)])
def shop(m, f, u0, u1, v1, s, r, atlas, det):
    """a glazed front set back between stone piers, goods behind the glass, its name above, an awning now and then"""
    st = (*s['stone'], 0); pw = .2; w = u1 - u0; d = .28; dark = r.choice([(38, 30, 26), (24, 44, 36), (60, 22, 22), (28, 32, 44), (70, 52, 36)])
    reveal(m, f, u0, u1, .0, v1, d, 'istrian', st); box(m, f, u0 - pw, u0, 0, v1, 0, .06, 'istrian', st, 'FLR'); box(m, f, u1, u1 + pw, 0, v1, 0, .06, 'istrian', st, 'FLR'); box(m, f, u0 - pw - .04, u1 + pw + .04, v1, v1 + .24, 0, .09, 'istrian', st)
    dw = min(1., w * .36) if w > 2 else 0; side = r.random() < .5; du0, du1 = (u0, u0 + dw) if side else (u1 - dw, u1); wu0, wu1 = (u0 + dw, u1) if side else (u0, u1 - dw); fh = .42
    box(m, f, wu0, wu1, 0, fh, -d, -d + .05, 'paint', (*dark, 0), 'FT'); lay, uv = r.choice(atlas['shops']); a, b, c, e = uv; ww = wu1 - wu0; vh = v1 - fh - .3; asp = ww / vh; tw = (c - a) * min(1, asp / 1.0); o = a + (c - a - tw) * r.random()
    fquad(m, f, wu0, wu1, fh, fh + vh, -d, 'shop', (255, 255, 255, lay / 255), [(o, b), (o + tw, b), (o + tw, e), (o, e)]); box(m, f, u0, u1, v1 - .3, v1, -d, -d + .07, 'paint', (*dark, 0), 'FB')
    for u in (wu0, wu1): box(m, f, u - .04, u + .04, 0, v1, -d, -d + .07, 'paint', (*dark, 0), 'FLR')
    if ww > 1.9: box(m, f, (wu0 + wu1) / 2 - .025, (wu0 + wu1) / 2 + .025, fh, v1 - .3, -d, -d + .05, 'paint', (*dark, 0), 'FLR')
    if dw: glass(m, f, du0, du1, .3, v1 - .3, -d + .01, dark, r.random(), det > 1, 1); box(m, f, du0, du1, 0, .3, -d, -d + .04, 'paint', (*dark, 0), 'F')
    q = r.random(); lay, uv = r.choice(atlas['names'])
    if q < .55: sign(m, f, (u0 + u1) / 2, v1 + .52, min(w, 2.6), min(w, 2.6) * .16, lay, uv, .05)
    if .35 < q < .72 and det > 1:
        ct = r.choice([(150, 32, 34), (232, 224, 204), (30, 76, 58), (196, 150, 60), (40, 56, 92)]); out = r.uniform(.75, 1.0); vt = v1 + .2; P = f.P; a0, a1 = u0 - .15, u1 + .15; stripe = r.choice([0, .5]); tl = (*ct, stripe)
        uv = [(a0, 0), (a1, 0), (a1, 1.1), (a0, 1.1)]; m.quad(P(a0, vt - .42, out), P(a1, vt - .42, out), P(a1, vt, .06), P(a0, vt, .06), 'cloth', tl, uv); m.quad(P(a1, vt - .43, out), P(a0, vt - .43, out), P(a0, vt - .01, .06), P(a1, vt - .01, .06), 'cloth', tl, [uv[1], uv[0], uv[3], uv[2]])
        n = int((a1 - a0) / .22)
        for i in range(n): a, b = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n; m.quad(P(a, vt - .62, out), P(b, vt - .62, out), P(b, vt - .42, out), P(a, vt - .42, out), 'cloth', tl, [(a, -.2), (b, -.2), (b, 0), (a, 0)]); m.quad(P(b, vt - .62, out - .005), P(a, vt - .62, out - .005), P(a, vt - .42, out - .005), P(b, vt - .42, out - .005), 'cloth', tl, [(b, -.2), (a, -.2), (a, 0), (b, 0)])
def door(m, f, u, w, h, s, r, det):
    st = (*s['stone'], 0); u0, u1 = u - w / 2, u + w / 2; ar = r.random() < .4; c = r.choice([(52, 34, 24), (30, 52, 40), (70, 44, 28), (24, 28, 34), (96, 30, 26)])
    if ar: arch(m, f, u0, u1, h - w / 2, h, 0, s['kind'], (*s['tint'], s['peel']), .26, 5, 0, (.16, .06, st))
    reveal(m, f, u0, u1, 0, h, .26, 'istrian', st); top = h - w / 2 if ar else h; box(m, f, u0 - .16, u0, 0, top, 0, .06, 'istrian', st, 'FLR'); box(m, f, u1, u1 + .16, 0, top, 0, .06, 'istrian', st, 'FLR')
    if not ar: box(m, f, u0 - .16, u1 + .16, h, h + .18, 0, .07, 'istrian', st)
    tr = min(h - .45, top); mat = 'gate' if r.random() < .5 else 'paint'; tt = (235, 225, 215, 0) if mat == 'gate' else (*c, 0); fquad(m, f, u0, u1, 0, tr, -.26, mat, tt); glass(m, f, u0, u1, tr, h, -.25, c, r.random(), False); box(m, f, u0, u1, tr - .03, tr + .05, -.26, -.2, 'paint', (*c, 0), 'FTB'); box(m, f, u - .01, u + .01, 0, tr, -.26, -.24, 'dark', (20, 16, 14), 'F')
    if det > 1:
        for a, b in ((u0 + .08, u - .08), (u + .08, u1 - .08)):
            for v0, v1 in ((.15, .85), (1., tr - .15)): box(m, f, a, b, v0, v1, -.26, -.235, mat, tt, 'FLRTB')
        lathe(m, f.P(u + .07, 1.05, -.24), [(.0, -.03), (.03, 0), (0, .03)], 'gold', (196, 160, 80), 6); box(m, f, u1 + .24, u1 + .36, 1.2, 1.42, 0, .02, 'gold', (190, 160, 90), 'FLRTB'); box(m, f, u0 - .1, u1 + .1, 0, .12, 0, .22, 'istrian', st, 'FLRT')
def grate(m, f, u, v, w, h, s, r):
    st = (*s['stone'], 0); u0, u1 = u - w / 2, u + w / 2; reveal(m, f, u0, u1, v, v + h, .2, 'istrian', st); fquad(m, f, u0, u1, v, v + h, -.2, 'glass', (120, 120, 120, r.random()), [(0, 0), (w, 0), (w, h), (0, h)])
    for a in ((u0 - .12, u0, v - .1, v + h + .12), (u1, u1 + .12, v - .1, v + h + .12)): box(m, f, *a, 0, .05, 'istrian', st, 'FLR')
    box(m, f, u0 - .12, u1 + .12, v + h, v + h + .12, 0, .05, 'istrian', st); box(m, f, u0 - .12, u1 + .12, v - .12, v, 0, .1, 'istrian', st)
    for i in range(1, 6): x = u0 + w * i / 6; tube(m, f.P(x, v, -.03), f.P(x, v + h, -.03), .011, 'iron', IRON, 4)
    for i in range(1, 5): y = v + h * i / 5; tube(m, f.P(u0, y, -.03), f.P(u1, y, -.03), .009, 'iron', IRON, 4)
def cornice(m, f, H, s, r, det):
    st = (*s['stone'], 0); L = f.L; box(m, f, -.02, L + .02, H - .3, H - .16, 0, .1, 'istrian', st, 'FB'); box(m, f, -.04, L + .04, H - .06, H + .04, 0, .3, 'istrian', st, 'FLRB')
    if det > 1:
        n = max(1, int(L / .55)); [box(m, f, (i + .5) * L / n - .07, (i + .5) * L / n + .07, H - .2, H - .06, 0, .25, 'istrian', st, 'FB') for i in range(n)]
    if det < 2: return
    P, k = f.P, 3       # gutter
    for i in range(k):
        a, b = math.pi * (1 + i / k), math.pi * (1 + (i + 1) / k); q = lambda t: (.4 + math.cos(t) * .075, H + .08 + math.sin(t) * .075); (w0, v0), (w1, v1) = q(a), q(b); m.quad(P(0, v0, w0), P(0, v1, w1), P(L, v1, w1), P(L, v0, w0), 'iron', (96, 70, 56)); m.quad(P(L, v0, w0), P(L, v1, w1), P(0, v1, w1), P(0, v0, w0), 'iron', (60, 46, 40))
def ivy(m, f, u, v, w, h, r):
    """a creeper hanging down a wall: thick at the top, a few strands lower"""
    for i in range(int(w * h * 62)):
        k = r.random() ** 1.6; du = r.gauss(0, .5) * w * .5 * (1 - k * .55) + math.sin(k * 5 + u) * .12; y = v - k * h; s = r.uniform(.045, .095); a = r.uniform(-1, 1); q = r.uniform(-.5, .9); g = r.uniform(.5, 1.15); t = tuple(int(x * g) for x in r.choice([(62, 92, 40), (50, 80, 38), (84, 104, 48), (96, 92, 44)])); p = f.P(u + du, y, r.uniform(.02, .13))
        dx, dy = f.t[0] * math.cos(a) + f.n[0] * math.sin(a) * .5, f.t[1] * math.cos(a) + f.n[1] * math.sin(a) * .5
        m.quad((p[0] - dx * s, p[1] - dy * s, p[2] - s), (p[0] + dx * s, p[1] + dy * s, p[2] - s), (p[0] + dx * s + f.n[0] * s * q, p[1] + dy * s + f.n[1] * s * q, p[2] + s), (p[0] - dx * s + f.n[0] * s * q, p[1] - dy * s + f.n[1] * s * q, p[2] + s), 'leaf', (*t, 0), [(0, 0), (1, 0), (1, 1), (0, 1)])
def clutter(m, f, H, g, holes, s, r, bare=False):
    """what gathers on a wall in four hundred years: pipes, cables, meter boxes, vents, a window somebody bricked up"""
    L = f.L; P = f.P; st = (*s['stone'], 0); m.detail = 1
    free = lambda a, b, c, d: a > .1 and b < L - .1 and not any(a < h[1] + .22 and b > h[0] - .22 and c < h[3] + .22 and d > h[2] - .15 for h in holes)
    if bare and L > 2:        # blind walls still had windows once
        n = max(1, int(L / 3.1))
        for i in range(n):
            for y in (1.5, g + .9, g + 4.):
                if r.random() < .55 or y + 1.5 > H: continue
                c = (i + .5) * L / n + r.uniform(-.3, .3); w, h = r.uniform(.7, 1.), r.uniform(.9, 1.45)
                if not free(c - w / 2, c + w / 2, y, y + h): continue
                fquad(m, f, c - w / 2, c + w / 2, y, y + h, .006, 'brick' if r.random() < .6 else 'worn', (222, 206, 190, 0)); [box(m, f, a, b, y - .1, y + h + .12, 0, .05, 'istrian', st, 'FLR') for a, b in ((c - w / 2 - .12, c - w / 2), (c + w / 2, c + w / 2 + .12))]; box(m, f, c - w / 2 - .12, c + w / 2 + .12, y + h, y + h + .12, 0, .055, 'istrian', st); box(m, f, c - w / 2 - .16, c + w / 2 + .16, y - .12, y, 0, .11, 'istrian', st); holes.append((c - w / 2, c + w / 2, y, y + h))
    if L > 1.4 and r.random() < .62:      # the gas: along at arm's reach overhead, down where a kitchen wanted it
        y = min(g - .22, 3.) + r.uniform(-.1, .1); c = r.choice([(196, 170, 74), (150, 146, 138), (118, 112, 104), (176, 120, 92)]); w = .06; tube(m, P(0, y, w), P(L, y, w), .017, 'iron', c, 6)
        for i in range(int(L / 1.3) + 1): u = min(L - .03, .1 + i * 1.3); box(m, f, u - .015, u + .015, y - .03, y + .03, 0, .08, 'iron', IRON, 'FLRTB')
        u = r.uniform(.2, max(.25, L - .2))
        if free(max(.11, u - .05), min(L - .11, u + .05), .5, y): tube(m, P(u, .75, w), P(u, y, w), .014, 'iron', c, 6); box(m, f, u - .05, u + .05, .72, .86, .02, .10, 'iron', c, 'FLRTB')
    if L > 1.2:               # cables: a bundle that sags between its clips, a box where they meet
        y = g + r.uniform(.05, .5); k = max(2, int(L / .9)); col = r.choice([(24, 24, 24), (60, 58, 54), (188, 184, 172)])
        for q in range(r.choice([1, 2, 3])):
            o = q * .028 + r.uniform(0, .01); pts = [P(L * i / (k * 2), y + o - (.035 * r.uniform(.4, 1.5) if i % 2 else 0), .035) for i in range(k * 2 + 1)]; [tube(m, a, b, .0075, 'iron', col, 4) for a, b in zip(pts, pts[1:])]
        if r.random() < .6: u = r.uniform(.2, L - .2); box(m, f, u - .09, u + .09, y - .10, y + .10, 0, .075, 'paint', (188, 186, 176, 0)); tube(m, P(u, y - .10, .03), P(u + r.uniform(-.1, .1), max(1., y - r.uniform(.6, 2.2)), .03), .008, 'iron', col, 4)
    for _ in range(int(L / 2.2) + 1):
        q = r.random(); u = r.uniform(.25, max(.3, L - .25))
        if q < .22 and free(u - .24, u + .24, .7, 1.35): box(m, f, u - .21, u + .21, .78, 1.32, 0, .05, 'paint', (*r.choice([(176, 172, 160), (120, 128, 120), (150, 118, 90)]), 0)); box(m, f, u + .13, u + .16, 1.02, 1.08, .05, .065, 'iron', IRON); box(m, f, u - .24, u + .24, 1.32, 1.35, 0, .06, 'istrian', st)
        elif q < .5:
            y = r.uniform(.45, 3.2); w = r.uniform(.07, .12)
            if free(u - w, u + w, y - w, y + w): box(m, f, u - w, u + w, y - w, y + w, 0, .014, 'iron', r.choice([(200, 196, 186), (120, 96, 70)]), 'FLRTB'); [box(m, f, u - w * .8, u + w * .8, y - w * .7 + i * w * .35, y - w * .58 + i * w * .35, .014, .019, 'dark', (14, 13, 12), 'F') for i in range(5)]
        elif q < .60 and H > g + 2.6:
            y = g + r.uniform(1.0, 1.7)
            if free(u - .45, u + .45, y, y + .6): box(m, f, u - .40, u + .40, y, y + .55, .10, .38, 'paint', (206, 204, 196, 0)); fquad(m, f, u - .34, u + .10, y + .06, y + .49, .383, 'dark', (26, 27, 28)); [box(m, f, u - .34, u + .10, y + .08 + i * .055, y + .092 + i * .055, .383, .39, 'iron', (190, 188, 180), 'FTB') for i in range(8)]; [box(m, f, u + a - .02, u + a + .02, y - .05, y, 0, .38, 'iron', IRON) for a in (-.3, .3)]; tube(m, P(u + .3, y, .12), P(u + .34, max(.4, y - 2.2), .03), .013, 'iron', (200, 198, 190), 5)
        elif q < .72:
            y = r.uniform(1.6, 2.6); 
            if free(u - .02, u + .02, y, y + .1): tube(m, P(u, y, 0), P(u, y + .02, .10), .009, 'iron', IRON, 5); tube(m, P(u, y + .02, .10), P(u, y + .08, .11), .009, 'iron', IRON, 5)
    if r.random() < (.22 if bare else .10) and L > 2.4 and H > 5: ivy(m, f, r.uniform(.8, L - .8), min(H - .4, g + r.uniform(1.5, 4)), r.uniform(1.0, 2.2), r.uniform(1.6, 3.2), r)
    m.detail = 0
def front(*a, **k): f = front_(*a, **k); return f
def front_(m, a, b, H, s, r, det, cell, atlas, z0=0., clear=(), canal=False, blind=False):
    """one wall of one house. clear: stretches of u (from, to) kept free of anything that sticks out at the bottom"""
    f = Frame(a, b, z0); L = f.L; mat = s['kind']; tint = (*s['tint'], s['peel']) if mat == 'plaster' else (255, 246, 238, s['peel'])
    if L < .35 or blind:
        panel(m, f, 0, L, 0, H, [], mat, tint, cell)
        if L > .35 and det: cornice(m, f, H, s, r, 1)
        if L > 1.2 and det > 1 and not canal: clutter(m, f, H, s['floors'][0], [], s, r, True)
        return f
    m.detail = 0; holes, todo = [], []; f.holes = holes; floors = s['floors']; g = floors[0]; n = max(1, int(L / s['bay'])); step = L / n; tight = L < 1.6; low = det > 1 and not canal
    # ground floor
    if not tight:
        if s['comm'] and det and not canal:
            k = max(1, round(L / r.uniform(2.9, 3.8))); sw = L / k
            for i in range(k):
                c = (i + .5) * sw; w = min(3., sw - .75)
                if w < .9: continue
                if r.random() < .12: w = 1.05; todo.append((door, (c, w, 2.5, s, r, det))); holes.append((c - w / 2, c + w / 2, 0, 2.5))
                else: v1 = min(g - .8, r.uniform(2.55, 2.8)); todo.append((shop, (c - w / 2, c + w / 2, v1, s, r, atlas, det))); holes.append((c - w / 2, c + w / 2, 0, v1))
        else:
            for i in range(n):
                c = (i + .5) * step; q = r.random()
                if q < .3 and step > 1.7: w = r.uniform(1., 1.25); h = r.uniform(2.3, 2.6); todo.append((door, (c, w, h, s, r, det))); holes.append((c - w / 2, c + w / 2, 0, h))
                elif q < .72: w = r.uniform(.6, .9); h = r.uniform(.7, 1.15); v = r.uniform(1.35, 1.7); todo.append((grate, (c, v, w, h, s, r))) if det > 1 else todo.append((window, (c, v, w, h, s, r, 1))); holes.append((c - w / 2, c + w / 2, v, v + h))
    v = g
    for j, fh in enumerate(floors[1:]):
        noble = s['grand'] and j == 0; kind = 'gothic' if s['gothic'] and j < 2 else 'arch' if s['arch'] and j == 0 else 'rect'; h = min(fh - .95, s['wh'] * (1.35 if noble else 1 if j < len(floors) - 2 else .78)); w = s['ww'] * (1.1 if noble else 1)
        if not tight or L > 1.25:
            for i in range(n):
                if r.random() < .1: continue
                c = (i + .5) * step; y = v + (.45 if noble else .82); todo.append((window, (c, y, w, h, s, r, (2 if y < 7 else 1.5) if det > 1 else 1, kind))); holes.append((c - w / 2, c + w / 2, y, y + h))
            if det > 1 and j == 0 and n >= 3 and r.random() < (.6 if s['grand'] else .12): i = n // 2; todo.append((balcony, ((i - .1) * step, (i + 1.1) * step, v + .4, s, r, r.random() < .7)))
        v += fh
    split = g if det > 1 else None; vs = [0, split, H] if split else [0, H]
    for k, (p, q) in enumerate(zip(vs, vs[1:])): panel(m, f, 0, L, p, q, holes, mat, tint, cell if k == 0 else cell * 2)
    m.detail = 1
    for fn, args in todo: fn(m, f, *args)
    m.detail = 0; cornice(m, f, H, s, r, det)
    if det > 1 and not canal and L > 1.2: clutter(m, f, H, g, list(holes), s, r, len(holes) < 2)
    if det > 1:
        st = (*s['stone'], 0); free = [(0, L)]
        for h in sorted(x for x in holes if x[2] == 0): free = [q for a, b in free for q in ((a, min(b, h[0] - .17)), (max(a, h[1] + .17), b)) if q[1] - q[0] > .1]
        for a, b in free: box(m, f, a, b, 0, s['plinth'], 0, .045, 'istrian', st, 'FLRT')
        if r.random() < .5: box(m, f, 0, L, g - .06, g + .08, 0, .07, 'istrian', st)
        m.detail = 1
        if r.random() < .75: u = .12 if r.random() < .5 else L - .12; tube(m, f.P(u, .25, .1), f.P(u, H - .1, .1), .045, 'iron', r.choice([(112, 66, 48), (70, 74, 72), (120, 116, 108)]), 7); [box(m, f, u - .07, u + .07, y, y + .03, 0, .15, 'iron', IRON, 'FLRTB') for y in (1.8, 5, 8.2) if y < H]
        for y in (g + .3 + r.random() * .4,) + ((g + 3.5 + r.random(),) if r.random() < .5 else ()):   # wires
            k = max(2, int(L / 1.6)); pts = [f.P(L * i / k, y + (.03 if i % 2 else 0) - .02 * r.random(), .03) for i in range(k + 1)]; [tube(m, p, q, .008, 'iron', r.choice([(26, 26, 26), (150, 146, 138)]), 4) for p, q in zip(pts, pts[1:])]
        for _ in range(int(L / 4)):   # iron ties that hold the floors to the wall
            u, y = r.uniform(.3, L - .3), g + r.choice([0, 1, 2]) * floors[-1] - .1
            if y < H - .5 and not any(h[0] - .2 < u < h[1] + .2 and h[2] - .4 < y < h[3] + .4 for h in holes): box(m, f, u - .02, u + .02, y - .3, y + .3, 0, .05, 'iron', IRON, 'FLR')
        if r.random() < .16 and L > 3: u = r.uniform(1, L - 1); y = g + .3; box(m, f, u - .4, u + .4, y + 2.1, y + 2.65, .1, .4, 'paint', (214, 212, 206, 0), 'FLRTB'); lathe(m, f.P(u, y + 2.375, .405), [(0, .0)], 'iron', IRON, 3) if 0 else None
        m.detail = 0
    return f
