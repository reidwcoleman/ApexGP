"""What stands beside Passo Nero's circuits and in its other places: stands with people in them, pits, tower, lights, tyre walls,
houses, a lighthouse, a big wheel.   blender -b -P tools/passo/blender/track.py -> public/passo/kit.bin / kit.json  (vertex as in props.py)
Everything is modelled with its face toward -Y (the game turns that toward the road), length along X. Faces of kind 3 take boards.webp."""
import os, sys
D0 = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D0); exec(open(os.path.join(D0, 'props.py')).read().split('bpy.ops.wm.read_factory_settings')[0].replace('__file__', repr(os.path.join(D0, 'props.py'))))
q0 = random.Random(9); CON = (.42, .41, .39); WHT = (.56, .555, .54); DRK = (.045, .048, .052); STL = (.30, .31, .32); GLS = (.03, .04, .05); TER = (.36, .125, .06)
CLO = [(.40, .05, .045), (.52, .51, .49), (.05, .075, .18), (.05, .05, .055), (.50, .36, .08), (.08, .17, .10), (.36, .18, .08), (.20, .21, .23), (.45, .24, .25), (.13, .24, .36), (.10, .10, .11), (.42, .40, .36), (.16, .15, .15)]; SKN = [(.52, .32, .22), (.40, .23, .14), (.20, .11, .07), (.60, .40, .29)]
def bcell(i, w=1.0): return (i % 4 / 4 + .002, i // 4 / 8 + .002, .25 * w - .004, .125 - .004)
def board(p, c, w, h, cell, n=(0, -1, 0)):
    """a picture on a flat board facing n (one of the four sides)"""
    x, y, z = c; nx, ny, _ = n; ax = Vector((-ny, nx, 0)); o = Vector((nx, ny, 0)) * .004; P4 = [Vector((x, y, z)) + o + ax * u * w + UPV * v * h for u, v in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))]; u0, v0, uw, vh = cell; p.face(P4, (1, 1, 1), 3, [(u0, v0 + vh), (u0 + uw, v0 + vh), (u0 + uw, v0), (u0, v0)])
UPV = Vector((0, 0, 1))
def person(p, x, y, z, sit=True):
    c = q0.choice(CLO); s = q0.choice(SKN); w = q0.uniform(.36, .44); h = .62 if sit else .95; b = q0.uniform(-.05, .05); z += 0 if sit else .45
    A = [(x - w / 2, y - .12), (x + w / 2, y - .12), (x + w * .42, y + .12), (x - w * .42, y + .12)]; T4 = [Vector((a * .9 + x * .1 + b, c2, z + h)) for a, c2 in A]; B4 = [Vector((a, c2, z)) for a, c2 in A]
    for i in range(4): j = (i + 1) % 4; p.face([B4[i], B4[j], T4[j], T4[i]], c, 0)
    p.face(T4, c, 0); hx = x + b; hr = .105
    H4 = [Vector((hx + dx * hr, y - .02 + dy * hr, z + h)) for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; U4 = [v + UPV * .25 for v in H4]; hat = q0.choice((s, s, (.07, .045, .03), (.62, .6, .55), (.62, .05, .04)))
    for i in range(4): j = (i + 1) % 4; p.face([H4[i], H4[j], U4[j], U4[i]], s if i == 0 else hat, 0)
    p.face(U4, hat, 0)
def stand(rows=14, W=10., roof=True, full=.86):
    p = P(); rd, rh = .82, .44; y0 = 0; base = 1.7; p.box((0, y0 + .1, base / 2 - .3), (W, .2, base + .6), CON, 0); board(p, (0, y0, base * .5), W - .1, .95, bcell(q0.randrange(16)))
    for i in range(rows):
        y, z = y0 + .2 + i * rd, base + i * rh; p.face([(-W / 2, y, z), (W / 2, y, z), (W / 2, y + rd, z), (-W / 2, y + rd, z)], CON, 0); p.face([(-W / 2, y + rd, z), (W / 2, y + rd, z), (W / 2, y + rd, z + rh), (-W / 2, y + rd, z + rh)], tuple(c * .8 for c in CON), 0)
        p.box((0, y + .52, z + .22), (W - 1.3, .34, .05), (.10, .16, .30) if (i // 5) % 2 == 0 else (.42, .42, .42)); n = int((W - 1.3) / .52)
        for k in range(n):
            if q0.random() < full: person(p, -W / 2 + .9 + k * .52 + q0.uniform(-.05, .05), y + .50, z + .24, q0.random() < .85)
    ye, ze = y0 + .2 + rows * rd, base + rows * rh; p.box((0, ye + .1, ze / 2), (W, .18, ze + 1.6), tuple(c * .9 for c in CON), 0); p.tube((-W / 2, y0 + .12, base + .95), (W / 2, y0 + .12, base + .95), .03, .03, STL, 1, 6)
    for x in (-W / 2, 0, W / 2): p.tube((x, y0 + .12, base), (x, y0 + .12, base + .95), .025, .025, STL, 1, 5)
    if roof:
        zr = ze + 4.6; p.prism([(ye + 1.2, zr), (y0 - .6, zr + .9), (y0 - .6, zr + 1.15), (ye + 1.2, zr + .3)], 'x', -W / 2, W / 2, (.34, .35, .36), 1); p.box((0, y0 - .62, zr + .98), (W, .08, .7), DRK, 0)
        for x in (-W / 2 + .1, W / 2 - .1): p.tube((x, ye - .2, 0), (x, ye - .2, zr + .2), .16, .14, STL, 1, 8); p.tube((x, ye - .2, zr - 1.6), (x, y0 + 3.6, zr + .55), .08, .07, STL, 1, 6)
    else:
        for x in (-W / 2, 0): p.tube((x, ye, ze), (x, ye, ze + 4.2), .035, .03, WHT, 1, 5); p.face([(x, ye, ze + 4.1), (x + 1.7, ye + .15, ze + 4.0), (x + 1.7, ye + .1, ze + 3.0), (x, ye, ze + 3.1)], q0.choice(CLO), 0); p.face([(x, ye, ze + 3.1), (x + 1.7, ye + .1, ze + 3.0), (x + 1.7, ye + .15, ze + 4.0), (x, ye, ze + 4.1)], q0.choice(CLO), 0)
    return p
def pit(W=12.):
    """two garages below, glass above, a terrace on the roof"""
    p = P(); p.box((0, 6, 2.1), (W, 12, 4.4), WHT, 0); 
    for s in (-1, 1):
        x = s * W / 4; p.box((x, -.02, 1.6), (W / 2 - 1.0, .1, 3.2), (.018, .018, .02), 0); p.box((x, -.09, 3.08), (W / 2 - 1.4, .04, .10), (1, .96, .88), 5); board(p, (x, -.10, 3.75), 3.4, .85, bcell(24 + (s > 0)))
        p.box((x - 1.2, -.6, .5), (.7, .6, 1.0), q0.choice(CLO), 0, .03); p.box((x + 1.5, -.3, .8), (.5, .5, 1.6), DRK, 0, .03); [person(p, x + q0.uniform(-1.8, 1.8), -1.2 + q0.uniform(-.4, .4), 0, False) for _ in range(2)]
    p.box((0, 5.4, 4.45), (W, 13.4, .3), WHT, 0); p.box((0, 6, 6.2), (W, 10.6, 3.2), GLS, 4)
    for i in range(7): p.box((-W / 2 + W * i / 6, .66, 6.2), (.10, .16, 3.2), WHT, 0)
    p.box((0, 5.6, 7.95), (W, 13.0, .35), WHT, 0); p.box((0, -.86, 7.95), (W, .1, .5), (.62, .16, .05), 0)
    for z in (5.15, 5.6): p.tube((-W / 2, -1.2, z), (W / 2, -1.2, z), .025, .025, STL, 1, 5)
    for i in range(5): p.tube((-W / 2 + W * i / 4, -1.2, 4.6), (-W / 2 + W * i / 4, -1.2, 5.6), .025, .025, STL, 1, 5)
    for i in range(12): person(p, q0.uniform(-W / 2 + .4, W / 2 - .4), -.6 + q0.uniform(-.2, .4), 4.6, False)
    return p
def tower(c=WHT, n=6):
    p = P(); p.box((0, 5, n * 1.7), (8, 8, n * 3.4), c, 0, .05)
    for i in range(n): p.box((0, 5, i * 3.4 + 2.2), (8.12, 8.12, 1.7), GLS, 4); [p.box((x, .94, i * 3.4 + 2.2), (.12, .1, 1.7), c, 0) for x in (-3, -1, 1, 3)]
    p.box((0, 5, n * 3.4 + 1.7), (11, 11, 3.0), GLS, 4); p.box((0, 5, n * 3.4 + 3.4), (12, 12, .5), c, 0, .08); p.box((0, 5, n * 3.4 + .1), (12, 12, .4), c, 0, .08); p.tube((0, 5, n * 3.4 + 3.6), (0, 5, n * 3.4 + 10), .12, .04, STL, 1, 7); board(p, (0, .99, n * 3.4 - .9), 7.6, 1.9, bcell(8)); return p
def lights(W=20.):
    """the start: a truss over the road, five pairs of lamps"""
    p = P()
    for x in (-W / 2, W / 2):
        for dx in (-.25, .25):
            for dy in (-.25, .25): p.tube((x + dx, dy, -.4), (x + dx, dy, 7.4), .045, .045, STL, 1, 7)
        for i in range(10): z = i * .74; p.tube((x - .25, -.25, z), (x + .25, -.25, z + .74), .022, .022, STL, 1, 5); p.tube((x + .25, .25, z), (x - .25, .25, z + .74), .022, .022, STL, 1, 5)
    for z in (6.2, 7.4):
        for dy in (-.3, .3): p.tube((-W / 2, dy, z), (W / 2, dy, z), .05, .05, STL, 1, 7)
    n = int(W / 1.2)
    for i in range(n): x = -W / 2 + W * i / n; [p.tube((x, dy, 6.2), (x + W / n / 2, dy, 7.4), .022, .022, STL, 1, 5) for dy in (-.3, .3)]; [p.tube((x + W / n / 2, dy, 7.4), (x + W / n, dy, 6.2), .022, .022, STL, 1, 5) for dy in (-.3, .3)]
    for k in range(5):
        x = (k - 2) * 1.15; p.box((x, -.48, 5.75), (.62, .3, 1.25), DRK, 0, .03)
        for z in (5.45, 6.05): p.tube((x, -.64, z), (x, -.67, z), .2, .2, (.75, .03, .02), 11, 14)
    for s in (-1, 1): board(p, (s * W * .30, -.38, 6.8), 5.6, 1.15, bcell(8 if s < 0 else 0)); board(p, (s * W * .30, .38, 6.8), 5.6, 1.15, bcell(3 if s < 0 else 9), (0, 1, 0))
    return p
def tyres(W=4.):
    p = P(); n = 6; pitch = W / n
    for r2 in range(2):
        for k in range(n):
            x = -W / 2 + pitch * (k + .5) + (pitch / 2 if r2 else 0) - (pitch / 4); y = .36 + r2 * .56
            for z in range(3): R1 = .325; z0 = z * .33; p.tube((x, y, z0 + .015), (x, y, z0 + .09), R1 - .05, R1, (.022, .022, .024), 0, 10); p.tube((x, y, z0 + .09), (x, y, z0 + .24), R1, R1, (.030, .030, .032), 0, 10); p.tube((x, y, z0 + .24), (x, y, z0 + .315), R1, R1 - .05, (.022, .022, .024), 0, 10)
    p.box((0, .02, .55), (W, .03, .92), (.70, .69, .66), 0); 
    for k in range(4): p.box((-W / 2 + W / 4 * (k + .25), .0, .55), (W / 8, .025, .92), (.55, .03, .025), 0)
    return p
def hut():
    p = P(); p.box((0, 1.0, .3), (2.6, 2.2, .9), CON, 0, .02); p.box((0, 1.9, 1.7), (2.6, .1, 2.0), (.66, .30, .04), 0); [p.box((s * 1.28, 1.0, 1.7), (.08, 2.0, 2.0), (.66, .30, .04), 0) for s in (-1, 1)]; p.box((0, .9, 2.85), (3.0, 2.8, .12), WHT, 0, .02); p.tube((-1.2, -.1, .7), (1.2, -.1, .7), .03, .03, STL, 1, 5); p.tube((-1.2, -.1, 1.2), (1.2, -.1, 1.2), .03, .03, STL, 1, 5); p.box((0, -.18, 1.6), (.7, .06, .5), DRK, 0, .02)
    for x in (-.6, .5): person(p, x, .7, .75, False)
    return p
def mast(H=26.):
    p = P(); p.tube((0, 0, -.5), (0, 0, H), .34, .16, STL, 1, 12); p.box((0, 0, H), (4.6, .3, .2), STL, 1); p.box((0, 0, H + 1.1), (4.6, .3, .2), STL, 1)
    for z in (H, H + 1.1):
        for i in range(5): x = -1.9 + i * .95; p.box((x, -.24, z + .30), (.72, .30, .62), DRK, 0, .03); p.box((x, -.41, z + .30), (.60, .03, .50), (1, .95, .84), 5)
    return p
def pole(H=9.):
    p = P(); p.tube((0, 0, -.4), (0, 0, H), .11, .06, STL, 1, 8); p.tube((0, 0, H), (0, -1.8, H + .35), .05, .04, STL, 1, 6); p.box((0, -1.9, H + .35), (.26, .6, .1), DRK, 0, .02); p.box((0, -1.9, H + .29), (.2, .5, .02), (1, .86, .62), 5); return p
def brake(i): p = P(); board(p, (0, 0, 1.15), 1.5, .8, bcell(16 + i)); p.box((0, .05, 1.15), (1.56, .06, .86), (.7, .7, .68), 0); [p.tube((x, .1, -.3), (x, .1, 1.5), .03, .03, STL, 1, 6) for x in (-.55, .55)]; return p
def hoard(i): p = P(); board(p, (0, 0, .72), 5.9, 1.2, bcell(i)); p.box((0, .06, .72), (5.96, .07, 1.26), (.5, .5, .5), 0); [p.tube((x, .12, -.4), (x, .5, 1.2), .03, .03, STL, 1, 5) for x in (-2.6, 0, 2.6)]; return p
def bridge(W=36.):
    p = P(); board(p, (0, -1.02, 6.7), W * .7, 1.8, bcell(12)); board(p, (0, 1.02, 6.7), W * .7, 1.8, bcell(5), (0, 1, 0)); p.box((0, 0, 6.7), (W, 2.0, 2.0), (.62, .62, .60), 0, .05); p.box((0, 0, 7.9), (W + .2, 2.4, .2), DRK, 0); p.box((0, 0, 5.65), (W, 2.2, .2), DRK, 0)
    for s in (-1, 1): p.box((s * W / 2, 0, 3.4), (1.4, 2.6, 8.4), CON, 0, .05)
    return p
def truck(c): p = P(); p.box((0, 0, 2.35), (12.5, 2.5, 2.9), c, 0, .05); p.box((0, 0, .85), (12.2, 2.3, .25), DRK, 0); p.box((7.6, 0, 1.9), (2.2, 2.4, 2.9), c, 0, .15); p.box((8.72, 0, 2.5), (.05, 2.1, 1.0), GLS, 4); [p.tube((x, y, .5), (x, y + s * .3, .5), .5, .5, (.02, .02, .022), 0, 12) for x in (-4.6, -3.4, 5.6, 8.2) for y, s in ((-1.25, 1), (1.25, -1))]; board(p, (0, -1.26, 2.5), 8, 2.0, bcell(8)); board(p, (0, 1.26, 2.5), 8, 2.0, bcell(1), (0, 1, 0)); return p
def marquee(): 
    p = P(); [p.tube((x, y, 0), (x, y, 2.6), .05, .05, WHT, 0, 6) for x in (-4, 0, 4) for y in (-3, 3)]
    for x in (-2, 2): a = Vector((x, 0, 4.4)); c = [Vector((x - 2, -3, 2.6)), Vector((x + 2, -3, 2.6)), Vector((x + 2, 3, 2.6)), Vector((x - 2, 3, 2.6))]; [p.face([c[i], c[(i + 1) % 4], a], WHT, 0) for i in range(4)]
    return p

def villa(W, D, st, wall, seed, roof='hip'):
    """a Mediterranean house: lime-washed walls, small deep windows with shutters, clay tiles, a pergola or a loggia"""
    q = random.Random(seed); p = P(); H = 3.1 * st; p.box((0, 0, H / 2 - .8), (W, D, H + 1.6), wall, 0, .04); p.box((0, 0, -.2), (W + .16, D + .16, 1.6), (.40, .36, .29), 6, .03); sh = q.choice(((.06, .16, .13), (.10, .20, .30), (.28, .10, .05), (.32, .33, .28)))
    def win(c, n, w=.95, h=1.45, door=False):
        nx, ny = n; ax = Vector((-ny, nx, 0)); N = Vector((nx, ny, 0)); c = Vector(c)
        def b(o, along, dep, up, col, kind=0): s = (abs(ax.x) * along + abs(N.x) * dep, abs(ax.y) * along + abs(N.y) * dep, up); p.box(tuple(c + o), s, col, kind)
        b(Vector(), w + .24, .06, h + .24, tuple(min(.85, k * 1.12) for k in wall)); lit = q.random() < .3; b(N * .02, w, .06, h, (1, .66, .34) if lit else GLS, 5 if lit else 4); b(N * .04, .05, .06, h, (.5, .48, .42)); b(N * .04, w, .06, .05, (.5, .48, .42))
        if not door: [b(ax * s * (w * .75) + N * .03, w * .48, .07, h + .08, sh, 7) for s in (-1, 1)]; b(N * .06 - UPV * (h / 2 + .13), w + .5, .22, .08, (.46, .42, .35), 6)
    n = max(2, round(W / 2.8)); m = max(1, round(D / 3.2))
    for f in range(st):
        for i in range(n): x = -W / 2 + W * (i + .5) / n; [win((x, s * D / 2, f * 3.1 + 1.75), (0, s), door=(f == 0 and i == n // 2 and s < 0), h=1.45 if not (f == 0 and i == n // 2 and s < 0) else 2.3) for s in (-1, 1)]
        for i in range(m): y = -D / 2 + D * (i + .5) / m; [win((s * W / 2, y, f * 3.1 + 1.75), (s, 0)) for s in (-1, 1)]
    ov = .55
    if roof == 'hip':
        e = H; h = min(W, D) * .22; a, b2 = W / 2 + ov, D / 2 + ov; rl = max(0, W / 2 - D / 2); c = [(-a, -b2, e), (a, -b2, e), (a, b2, e), (-a, b2, e)]; r1, r2 = (-rl, 0, e + h), (rl, 0, e + h); uv = lambda f: [(v[0] / 4, v[1] / 4 + v[2] / 2) for v in f]
        for f in ((c[0], c[1], r2, r1), (c[1], c[2], r2), (c[2], c[3], r1, r2), (c[3], c[0], r1)): N = (Vector(f[1]) - Vector(f[0])).cross(Vector(f[2]) - Vector(f[1])); al = 0 if abs(N.y) > abs(N.x) else 1; p.face(f, TER, 8, [(v[al] / 4 + 8, (v[1 - al]) / 4 + 8) for v in f])
        p.box((0, 0, e - .09), (W + 2 * ov, D + 2 * ov, .16), (.44, .38, .30), 0); p.box((W * .25, D * .1, e + h), (.6, .6, 1.3), wall, 0, .02)
    else: p.box((0, 0, H + .35), (W + .1, D + .1, .8), wall, 0, .03); p.box((W * .2, D * .15, H + 1.5), (2.4, 2.2, 2.6), wall, 0, .03); [p.tube((x, -D * .3, H + .6), (x, -D * .3, H + 2.8), .05, .05, WOOD2, 7, 6) for x in (-W * .4, 0)]
    if q.random() < .7:
        for x in (-W * .35, 0, W * .35): p.tube((x, -D / 2 - 2.4, -.8), (x, -D / 2 - 2.4, 2.5), .12, .12, (.55, .52, .46), 6, 8)
        for i in range(8): x = -W * .4 + W * .8 * i / 7; p.box((x, -D / 2 - 1.3, 2.6), (.1, 2.9, .12), WOOD2, 7)
    return p
def lighthouse():
    p = P(); p.tube((0, 0, -1), (0, 0, 3), 4.4, 4.2, (.55, .52, .46), 6, 20); 
    for i in range(6): p.tube((0, 0, 3 + i * 3.2), (0, 0, 6.2 + i * 3.2), 2.9 - i * .19, 2.9 - (i + 1) * .19, WHT if i % 2 == 0 else (.50, .05, .035), 0, 24)
    z = 22.2; p.tube((0, 0, z), (0, 0, z + .35), 2.6, 2.6, DRK, 0, 24); p.tube((0, 0, z + .35), (0, 0, z + 2.8), 1.25, 1.25, (1, .85, .5), 5, 12); p.tube((0, 0, z + 2.8), (0, 0, z + 4.2), 1.7, .15, (.50, .05, .035), 0, 20)
    for k in range(16): a = k * .3927; p.tube((2.45 * math.cos(a), 2.45 * math.sin(a), z + .3), (2.45 * math.cos(a), 2.45 * math.sin(a), z + 1.35), .03, .03, STL, 1, 4); p.tube((2.45 * math.cos(a), 2.45 * math.sin(a), z + 1.35), (2.45 * math.cos(a + .3927), 2.45 * math.sin(a + .3927), z + 1.35), .03, .03, STL, 1, 4)
    p.box((7, 2, 1.5), (7, 6, 4.4), WHT, 0, .04); p.box((7, 2, 3.8), (7.6, 6.6, .3), TER, 0); [p.box((x, -1.04, 1.8), (.9, .06, 1.2), GLS, 4) for x in (5.2, 7, 8.8)]; return p
def flats(st=7, W=26.):
    p = P(); p.box((0, 6, st * 1.5), (W, 11, st * 3), (.66, .64, .59), 0)
    for f in range(st):
        z = f * 3 + 1.6; p.box((0, .47, z), (W - 1, .06, 1.9), GLS, 4); p.box((0, -.3, z - 1.25), (W, 1.7, .18), WHT, 0); p.box((0, -1.1, z - .75), (W, .05, .9), (.45, .50, .52), 0); [p.box((-W / 2 + W * i / 6, -.2, z), (.14, 1.5, 2.9), WHT, 0) for i in range(7)]
    p.box((0, 6, st * 3 + .9), (W * .3, 5, 2.2), (.6, .58, .54), 0); return p
def pavilion():
    p = P(); p.box((0, 3, .5), (16, 10, .25), WOOD2, 7); [p.tube((x, y, -2), (x, y, .5), .13, .13, WOOD2, 7, 6) for x in (-7, -2.4, 2.4, 7) for y in (-1.6, 3, 7.6)]; p.box((0, 4.4, 2.2), (13, 6, 3.2), (.60, .66, .68), 7, .02); p.box((0, 1.36, 2.1), (11.5, .08, 2.2), GLS, 4); p.box((0, 3.6, 4.0), (15, 9, .25), WHT, 0)
    for x in (-5, -1.5, 2, 5.5): p.tube((x, -.6, .6), (x, -.6, 3.0), .04, .04, WHT, 0, 6); a = Vector((x, -.6, 3.2)); c = [Vector((x + 1.3 * math.cos(k * 1.0472), -.6 + 1.3 * math.sin(k * 1.0472), 2.75)) for k in range(6)]; col = q0.choice(CLO); [p.face([c[k], c[(k + 1) % 6], a], col if k % 2 else WHT, 0) for k in range(6)]
    return p
def wheel(R=24.):
    p = P(); C = Vector((0, 0, R + 4)); W2 = (.72, .72, .70)
    for s in (-1, 1):
        for x in (-R * .42, R * .42): p.tube((x, s * 3.2, -.5), (0, s * 1.3, C.z), .42, .32, W2, 0, 8)
        for k in range(32): a, b = k * math.pi / 16, (k + 1) * math.pi / 16; A = C + Vector((math.cos(a) * R, s * 1.1, math.sin(a) * R)); B = C + Vector((math.cos(b) * R, s * 1.1, math.sin(b) * R)); p.tube(A, B, .16, .16, W2, 0, 6); (p.tube(C + Vector((0, s * 1.1, 0)), A, .07, .07, W2, 0, 4) if k % 2 == 0 else None)
    p.tube(C - Vector((0, 1.8, 0)), C + Vector((0, 1.8, 0)), .9, .9, STL, 1, 14)
    for k in range(16): a = k * math.pi / 8 + .2; c = C + Vector((math.cos(a) * R, 0, math.sin(a) * R - 1.5)); p.box(tuple(c), (1.9, 1.7, 2.0), ((.62,.05,.04),(.70,.69,.66),(.05,.09,.28),(.72,.50,.06),(.10,.28,.14))[k % 5], 0, .12); p.box(tuple(c + UPV * .2), (1.94, 1.74, .8), GLS, 4)
    return p
def boat(L=11.): 
    p = P(); n = 8; P2 = [(-L / 2 + L * i / n, 1.7 * math.sin(math.pi * min(1, (i / n) * .55 + .45)) ** .8 if i < n else .05) for i in range(n + 1)]
    top = [Vector((x, y, 1.2 + .35 * (i / n) ** 2)) for i, (x, y) in enumerate(P2)] ; tb = [Vector((v.x, -v.y, v.z)) for v in top]; lo = [Vector((v.x * .92, v.y * .55, -.3)) for v in top]; lb = [Vector((v.x, -v.y, v.z)) for v in lo]
    for i in range(n): p.face([lo[i], lo[i + 1], top[i + 1], top[i]][::-1], WHT, 0); p.face([lb[i], lb[i + 1], tb[i + 1], tb[i]], WHT, 0); p.face([top[i], top[i + 1], tb[i + 1], tb[i]], WOOD2, 7)
    p.face([lo[0], top[0], tb[0], lb[0]], WHT, 0); p.box((-.8, 0, 1.75), (4, 1.7, .8), WHT, 0, .1); p.tube((.6, 0, 1.2), (.6, 0, 14.5), .08, .05, STL, 1, 6); p.face([(.5, .02, 2.6), (-4.6, .02, 2.5), (.5, .02, 14)], (.78, .77, .73), 0); p.face([(.5, -.02, 14), (-4.6, -.02, 2.5), (.5, -.02, 2.6)], (.78, .77, .73), 0); return p

bpy.ops.wm.read_factory_settings(use_empty=True)
ALL = dict(standA=stand(14), standB=stand(8, 10., False), pit=pit(), tower=tower(), lights=lights(), tyres=tyres(), hut=hut(), mast=mast(), pole=pole(), b150=brake(0), b100=brake(1), b50=brake(2), bridge=bridge(), truckA=truck((.60, .10, .05)), truckB=truck((.08, .12, .22)), truckC=truck((.70, .69, .66)), marquee=marquee(),
    villaA=villa(9, 8, 2, (.72, .66, .54), 1), villaB=villa(12, 8.5, 2, (.70, .50, .36), 2), villaC=villa(8, 7, 3, (.74, .71, .64), 3), villaD=villa(10, 9, 1, (.74, .72, .67), 4, 'flat'), lighthouse=lighthouse(), flats=flats(), pavilion=pavilion(), wheel=wheel(), boat=boat(), **{f'ad{i}': hoard(i) for i in range(16)})
blob = bytearray(); info = {}
for k, p in ALL.items():
    v, i, nv, ni = pack(p); assert nv < 65536, k; info[k] = dict(off=len(blob), v=nv, i=ni); blob += v + i; print(k, nv, ni // 3, end=' | ')
open(f'{OUT}/kit.bin', 'wb').write(blob); json.dump(info, open(f'{OUT}/kit.json', 'w'), separators=(',', ':')); print('\nkit', len(blob) // 1024, 'KB')
