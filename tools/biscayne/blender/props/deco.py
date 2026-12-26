"""Six lifeguard towers of our own for the beach, in the spirit of the painted huts of Miami Beach.  blender -b --python deco.py -- [name]      +z looks out to sea"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from hard import *
boards = lambda m, c, r=.6: m.mat(c, BOARDS, 0, r, 0, 0)
def deck(m, w, d, y, rail, post='#e9e4d6', ramp=1, trim='#ffffff', cut=None):
    """pilings, planks, a ramp down to the landward side and railings; the hut stands on it"""
    boards(m, post, .7); [m.box((x, y / 2 - .3, z), (.16, y + .6, .16), .012) for x in (-w / 2 + .15, 0, w / 2 - .15) for z in (-d / 2 + .15, d / 2 - .15)]; [m.box((0, y - .14, z), (w, .2, .08), .008) for z in (-d / 2 + .05, d / 2 - .05)]; [m.box((x, y - .14, 0), (.08, .2, d), .008) for x in (-w / 2 + .05, w / 2 - .05)]
    if m.lod == 0:
        for s in (-1, 1): m.push((s * (w / 2 - .15), y * .45, 0), RX(24)); m.box((0, 0, 0), (.04, .12, d * .98), .004); m.pop()
        k = int(d / .15); [m.mat(V(.80, .74, .64) * (.86 + .14 * ((i * 7) % 5) / 4), WOOD, 0, .75) and m.box((0, y, -d / 2 + (i + .5) * d / k), (w, .04, d / k - .012), .004) for i in range(k)]
    else: m.mat('#c9baa0', DECK, 0, .75); m.box((0, y, 0), (w, .04, d), 0)
    L = y * 2.6; a = math.degrees(math.atan2(y, L)); m.mat('#c9baa0', WOOD, 0, .8); m.push((w * .28 * ramp, y / 2, -d / 2 - L / 2), RX(-a)); m.box((0, 0, 0), (1.15, .05, math.hypot(y, L)), .005); boards(m, rail, .5)
    if m.lod < 2: [m.box((x, .95, 0), (.07, .05, math.hypot(y, L)), .01) for x in (-.55, .55)]; [m.box((x, .48, z), (.06, .96, .06), .008) for x in (-.55, .55) for z in (-L * .45, 0, L * .45)]
    m.pop(); boards(m, rail, .5); e = .06
    for (x0, z0), (x1, z1) in (((-w / 2 + e, -d / 2 + e), (-w / 2 + e, d / 2 - e)), ((-w / 2 + e, d / 2 - e), (w / 2 - e, d / 2 - e)), ((w / 2 - e, d / 2 - e), (w / 2 - e, -d / 2 + e)), ((-w / 2 + e, -d / 2 + e), (w * .28 * ramp - .62, -d / 2 + e)), ((w * .28 * ramp + .62, -d / 2 + e), (w / 2 - e, -d / 2 + e))):
        L2 = math.hypot(x1 - x0, z1 - z0)
        if L2 < .3: continue
        an = math.degrees(math.atan2(-(z1 - z0), x1 - x0)); m.push(((x0 + x1) / 2, y, (z0 + z1) / 2), RY(an)); [m.box((0, h, 0), (L2, .05 if h < .9 else .06, .05 if h < .9 else .11), .008) for h in ((.35, .66, .97) if m.lod < 2 else (.6, .97))]; n = max(1, round(L2 / 1.1)); [m.box((-L2 / 2 + i * L2 / n, .48, 0), (.08, 1.0, .08), .008) for i in range(n + 1)]; m.pop()
def window(m, w, h, at, a, frame, shut=None, open_=38):
    m.push(at, RY(a)); glass(m, '#0d161b'); m.box((0, 0, 0), (w, h, .03), 0); boards(m, frame, .5); [m.box((0, s * h / 2, .015), (w + .14, .07, .07), .008) for s in (-1, 1)]; [m.box((s * w / 2, 0, .015), (.07, h, .07), .008) for s in (-1, 1)]; m.box((0, 0, .02), (.03, h, .03), 0)
    if shut: m.push((0, h / 2 + .05, .05), RX(-open_)); boards(m, shut, .5); m.box((0, -h / 2, .0), (w + .1, h, .035), .006); m.pop(); m.lod == 0 and [m.rod((s * w * .45, -h / 2, .04), (s * w * .45, h / 2 + .05 - h * math.cos(math.radians(open_)) * .95, .05 + h * math.sin(math.radians(open_)) * .95), .012, 5) for s in (-1, 1)]
    m.pop()
def kit(m, y, w, d, n, flagc='#f7d117', top=5.2):
    """what hangs on every tower: name boards, flag, torpedo buoys, paddle board"""
    paint(m, '#e8e8e4', .3); fx = -w / 2 + .1; fz = d / 2 - .12; m.rod((fx, y, fz), (fx, top, fz), .028, 7); k = {0: 9, 1: 5, 2: 3}[m.lod]; W = np.zeros((3, k, 4)); W[..., 1] = .8; W[..., 2] = 18 / 255; W[..., 3] = np.linspace(0, .9, k); m.lay = CLOTH; m.grid([[(fx + .03 + .8 * i / (k - 1), top - .05 - .26 * j, fz) for i in range(k)] for j in range(3)], two=True, w=W, col=np.broadcast_to(hexc(flagc), (3, k, 3)))
    if m.lod < 2:
        plastic(m, '#d8331f', .35)
        for i in range(2): m.push((w / 2 - .02, y + .72, d * .1 + i * .3), RZ(8)); m.lathe([(0, -.36), (.05, -.33), (.075, -.2), (.08, 0), (.075, .2), (.05, .33), (0, .36)], 12); m.pop()
        m.push((w / 2 + .11, y - .1, -d * .3), RZ(-7) @ RY(90)); q = [(.28 * math.sin(math.pi * t) ** .6 * s, -1.0 + 3.0 * t) for s, t in [(1, t) for t in np.linspace(.02, .98, 9)] + [(-1, t) for t in np.linspace(.98, .02, 9)]]; paint(m, '#f3f1e8', .2); m.prism([(a, b * .82 + .2) for a, b in q], .08, b=.02); paint(m, '#d8331f', .2); m.box((0, .7, 0), (.3, .18, .085), .02); m.pop()
def flatroof(m, w, d, y, c, trim, over=.35, th=.16): boards(m, trim, .45); m.box((0, y, 0), (w + over * 2, th, d + over * 2), .02); boards(m, c, .5); m.box((0, y + th / 2 + .02, 0), (w + over * 2 - .1, .05, d + over * 2 - .1), .01)
def hut(m, w, d, y, h, c, stripes=None, corner=None):
    if stripes:
        k = max(4, int(w / .3))
        for i in range(k):
            boards(m, (c, stripes)[i % 2]); [m.box((-w / 2 + (i + .5) * w / k, y + h / 2, s * (d / 2 - .03)), (w / k, h, .06), 0) for s in (-1, 1)]; [m.box((s * (w / 2 - .03), y + h / 2, -d / 2 + (i + .5) * d / k), (.06, h, d / k), 0) for s in (-1, 1)]
    else: boards(m, c); m.box((0, y + h / 2, 0), (w, h, d), .01)
    if corner: boards(m, corner, .45); [m.box((sx * w / 2, y + h / 2, sz * d / 2), (.14, h, .14), .012) for sx in (-1, 1) for sz in (-1, 1)]
def board(m, n, w, h, at, R=None): plate(m, n, rect(w, h), at, R, th=.03, back='#ffffff')
def tower(name, f): 
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not only or any(name.startswith(o) for o in only): make(name, built(f), 3, box=(2.0, 4.5, 2.0), mass=5000, rays=20, reach=1.6)
def t0(m):  # the drum: a round hut, three-storey hat, sunrise colours
    y = 1.35; deck(m, 4.2, 4.2, y, '#f6f1e2'); boards(m, '#f59a23'); m.lathe([(1.38, y), (1.38, y + .75)], 24, crease=60); boards(m, '#f9c23c'); m.lathe([(1.38, y + .75), (1.38, y + 1.6)], 24); boards(m, '#ee5d6c'); m.lathe([(1.38, y + 1.6), (1.38, y + 2.35)], 24)
    for i in range(3): r = 1.9 - i * .5; boards(m, ('#f6f1e2', '#ee5d6c', '#f9c23c')[i], .4); m.lathe([(0, y + 2.35 + i * .3), (r - .05, y + 2.35 + i * .3), (r, y + 2.4 + i * .3), (r, y + 2.55 + i * .3), (r - .05, y + 2.6 + i * .3), (0, y + 2.65 + i * .3)], 28)
    boards(m, '#2aa6a1', .4); m.lathe([(.12, y + 3.2), (.05, y + 4.4), (0, y + 4.45)], 10); [m.box((0, y + 3.45 + i * .22, 0), (.5 - i * .1, .05, .06), .01) for i in range(4)]
    for a in (0, 62, -62, 180): m.push((0, 0, 0), RY(a)); window(m, .82, .85, (0, y + 1.45, 1.38), 0, '#f6f1e2', '#2aa6a1' if a != 180 else None); m.pop()
    board(m, 'guard', 1.5, .28, (0, y + 2.47, 1.92)); board(m, 'st2', .5, .36, (0, .95, 2.16)); kit(m, y, 4.2, 4.2, 0, top=4.6)
def t1(m):  # the little lighthouse
    y = 1.3; deck(m, 4.4, 4.0, y, '#c8202c'); w = 2.7; b = 5
    for i in range(b): boards(m, '#f4f2ea' if i % 2 else '#c8202c'); k = 1 - i * .035; m.box((0, y + (i + .5) * .47, 0), (w * k, .475, w * k), 0)
    flatroof(m, 2.4, 2.4, y + 2.42, '#f4f2ea', '#1d4e89', .4); boards(m, '#f4f2ea', .4); m.lathe([(.62, y + 2.5), (.62, y + 2.95)], 8, crease=30); glow(m, 'cabin', '#ffe7a8'); m.lathe([(.5, y + 2.95), (.5, y + 3.55)], 8, crease=30); boards(m, '#1d4e89', .4); [m.box((.55 * math.cos(i * math.pi / 4), y + 3.25, .55 * math.sin(i * math.pi / 4)), (.05, .62, .05), 0) for i in range(8)]; m.lathe([(.78, y + 3.53), (.74, y + 3.62), (.12, y + 4.05), (.05, y + 4.4), (0, y + 4.42)], 8, crease=30)
    for a in (0, 90, -90, 180): m.push((0, 0, 0), RY(a)); window(m, 1.2 if a != 180 else .8, .8, (0, y + 1.42, w / 2 * .93), 0, '#1d4e89', '#f4f2ea' if a != 180 else None); m.pop()
    board(m, 'guard', 1.7, .3, (0, y + 2.42, 1.62)); board(m, 'st1', .5, .36, (0, .9, 2.06)); kit(m, y, 4.4, 4.0, 1, '#d62828', 4.7)
def t2(m):  # cabana stripes under a barrel roof
    y = 1.35; deck(m, 4.4, 4.2, y, '#fbf6ec'); hut(m, 2.9, 2.6, y, 2.05, '#f7a6b8', '#fbf6ec', '#19a7a8'); n = 13 if m.lod == 0 else 7; a = np.linspace(-1.12, 1.12, n); boards(m, '#19a7a8', .45); R = 2.0; P = np.stack([np.stack([np.sin(a) * R, y + 1.22 + np.cos(a) * R * .72, np.full(n, z)], 1) for z in (-1.85, 1.85)], 0); m.grid(P, flip=False, two=True); boards(m, '#fbf6ec', .4); [m.tube(p, .055, 6) for p in P]
    boards(m, '#f7a6b8'); [m.prism([(math.sin(t) * R * .93, y + 1.2 + math.cos(t) * R * .7) for t in np.linspace(1.0, -1.0, 11)], .06, (0, 0, z), b=0) for z in (-1.27, 1.27)]; m.push((0, y + 2.32, 1.31), RX(90)); boards(m, '#f9d65c', .4); m.lathe([(.32, 0), (.32, .04), (.2, .06), (0, .065)], 20); m.pop()
    for a_ in (0, 90, -90, 180): m.push((0, 0, 0), RY(a_)); window(m, 1.35 if a_ == 0 else 1.0, .85, (0, y + 1.25, 1.31 if a_ in (0, 180) else 1.46), 0, '#19a7a8', '#fbf6ec' if a_ != 180 else None); m.pop()
    board(m, 'guard', 1.5, .28, (0, y + .5, 1.34)); board(m, 'st4', .5, .36, (0, .95, 2.16)); kit(m, y, 4.4, 4.2, 2, top=4.7)
def t3(m):  # the saucer: 1950s space age
    y = 1.5; deck(m, 4.0, 4.0, y, '#b9e05a'); boards(m, '#6b4fa3')
    n = 12; m.lathe([(1.05, y), (1.45, y + 2.0)], n, crease=20); boards(m, '#b9e05a', .4); m.lathe([(1.02, y), (1.1, y + .3), (1.13, y + .3), (1.13, y + .36), (1.1, y + .36)], n, crease=20); glass(m, '#0d161b'); m.lathe([(1.27, y + .95), (1.45, y + 1.72)], n, crease=20); boards(m, '#f4f2ea', .4); [m.rod((1.27 * math.cos(i / n * 6.283), y + .93, 1.27 * math.sin(i / n * 6.283)), (1.46 * math.cos(i / n * 6.283), y + 1.74, 1.46 * math.sin(i / n * 6.283)), .035, 5) for i in range(n)]
    paint(m, '#ff7a3d', .3); m.lathe([(1.3, y + 1.98), (2.2, y + 2.14), (2.32, y + 2.22), (2.2, y + 2.3), (1.2, y + 2.62), (.55, y + 2.72)], 32, crease=60); paint(m, '#f4f2ea', .3); m.lathe([(2.33, y + 2.19), (2.345, y + 2.22), (2.33, y + 2.25)], 32); boards(m, '#6b4fa3', .4); m.lathe([(.55, y + 2.7), (.5, y + 3.0), (0, y + 3.12)], 16, crease=60); steel(m); m.rod((0, y + 3.05, 0), (0, y + 4.1, 0), .025, 6); [m.lathe([(0, -r), (r * .7, -r * .7), (r, 0), (r * .7, r * .7), (0, r)], 12, at=(0, y + 3.5 + i * .3, 0)) for i, r in enumerate((.13, .09, .06))]
    [m.lathe([(0, -.05), (.05, 0), (0, .05)], 8, at=(2.0 * math.cos(i / 10 * 6.283), y + 2.09, 2.0 * math.sin(i / 10 * 6.283))) or None for i in range(10 if m.lod == 0 else 0)]; board(m, 'guard', 1.5, .28, (0, y + .6, 1.34), RX(11)); board(m, 'st3', .5, .36, (0, 1.05, 2.06)); kit(m, y, 4.0, 4.0, 3, '#3aa655', 5.0)
def t4(m):  # butterfly roof, night blue with stars
    y = 1.3; deck(m, 4.6, 4.0, y, '#ffffff'); hut(m, 3.0, 2.5, y, 2.1, '#1e4fa3', None, '#ffffff'); star = lambda r: [(r * (1 if i % 2 == 0 else .42) * math.sin(i * math.pi / 5), r * (1 if i % 2 == 0 else .42) * math.cos(i * math.pi / 5)) for i in range(10)][::-1]
    for s, c in ((1, '#f4364c'), (-1, '#f4364c')): m.push((s * .98, y + 2.42, 0), RZ(s * 13)); boards(m, c, .45); m.box((0, 0, 0), (2.1, .14, 3.5), .02); boards(m, '#ffffff', .45); m.box((0, -.09, 0), (2.0, .05, 3.4), .01); m.pop()
    boards(m, '#ffffff', .4); [m.prism(star(r), .03, (x, yy, 1.27)) for x, yy, r in ((-1.15, y + 1.75, .2), (1.15, y + 1.75, .2), (-1.2, y + .4, .16), (1.2, y + .4, .16))]; [m.prism(star(.24), .03, (s * 1.52, y + 1.7, z), RY(90 * s)) for s in (-1, 1) for z in (-.85, .85)]
    for a in (0, 90, -90, 180): m.push((0, 0, 0), RY(a)); window(m, 1.4 if a == 0 else .95, .85, (0, y + 1.25, 1.26 if a in (0, 180) else 1.51), 0, '#ffffff', '#f4364c' if a != 180 else None); m.pop()
    board(m, 'guard', 1.7, .32, (0, y + .5, 1.29)); board(m, 'st5', .5, .36, (0, .9, 2.06)); kit(m, y, 4.6, 4.0, 4, '#d62828', 4.8)
def t5(m):  # steep gable with a sunburst, lime and coral
    y = 1.35; deck(m, 4.2, 4.2, y, '#ff6f59'); hut(m, 2.8, 2.6, y, 1.95, '#c6e377', None, '#fff7e8'); hy = y + 1.95; [m.prism([(-1.4, hy), (1.4, hy), (0, hy + 1.25)], .06, (0, 0, z), b=0) for z in (-1.27, 1.27)] if boards(m, '#fff7e8') else 0
    for i in range(7): a = math.radians(20 + i * 23.3); boards(m, '#ffb43a' if i % 2 else '#ff6f59', .4); r = .95; m.prism([(0, 0), (r * math.cos(a - .15), r * math.sin(a - .15)), (r * math.cos(a + .15), r * math.sin(a + .15))], .03, (0, hy + .04, 1.32), b=0)
    L = math.hypot(1.75, 1.56)
    for s in (-1, 1): m.push((s * .86, hy + .53, 0), RZ(-s * 41.7)); boards(m, '#1c9c94', .5); m.box((0, 0, 0), (L, .1, 3.6), .015); m.lod == 0 and [m.box((q, .06, 0), (.03, .03, 3.6), 0) for q in np.linspace(-L / 2 + .1, L / 2 - .1, 8)]; m.pop()
    boards(m, '#fff7e8', .4); m.box((0, hy + 1.32, 0), (.16, .1, 3.7), .02)
    for a in (0, 90, -90, 180): m.push((0, 0, 0), RY(a)); window(m, 1.2, .85, (0, y + 1.2, 1.31 if a in (0, 180) else 1.41), 0, '#fff7e8', '#ff6f59' if a != 180 else None); m.pop()
    board(m, 'guard', 1.5, .28, (0, y + .45, 1.34)); board(m, 'st0', .5, .36, (0, .95, 2.16)); kit(m, y, 4.2, 4.2, 5, top=4.9)
for i, f in enumerate((t0, t1, t2, t3, t4, t5)): tower(f'lifeguard_{i}', f)
