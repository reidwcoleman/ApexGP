# What is round Kickplate's two buildings, and the windows hung in them. Used by props.py.
from lib import *
R = random.Random(23)
class Set:
    def __init__(s): s.items = []
    def put(s, o, m, bev=0., seg=2, tint=None, soft=False):
        if bev: bevel(o, bev, seg)
        s.items.append((aside(thin(o) if m.key != 'leaf' else o), m, tint, soft)); return o
    def b(s, x0, x1, y0, y1, z0, z1, m, bev=0., seg=1): return s.put(bar((min(x0, x1), y0, min(z0, z1)), (max(x0, x1), y1, max(z0, z1))), m, bev, seg)
M = lambda c, r=.8, k='plain', **q: Mat(c, r, 0, k, q.get('wear', .15), q.get('grime', .85), q.get('bare'))
iron, glass, white = Mat('#1d2022', .5, .3, 'arm', .3, .8, '#5a5e60'), Mat('#1c262b', .05, 0, 'arm', 0, .2), M('#ddd8ca', .5, 'arm', wear=.2)
stone, brickc, lead = M('#cbbfa6', .9, 'conc'), M('#8e4c36', .95, 'brick'), M('#4a4d50', .7, 'arm')

def window(w, h, trim, plan):
    """a sash window: two frames, one before the other, with bars; centred on the way it stands in"""
    s = Set(); m = M(trim, .45, 'arm', wear=.25, bare='#a89878') if plan == 'tannery' else M('#4a3322', .5, 'arm', wear=.35, bare='#8a6a48')
    s.b(-w / 2, w / 2, -h / 2, -h / 2 + .03, -.05, .05, m); s.b(-w / 2, w / 2, h / 2 - .03, h / 2, -.05, .05, m)
    for k in (-1, 1): s.b(k * w / 2, k * (w / 2 - .03), -h / 2, h / 2, -.05, .05, m)
    n = max(1, round(w / .62)) if plan == 'tannery' else max(2, round(w / .5))
    for z, y0, y1 in ((-.018, -h / 2 + .03, .022), (.018, -.022, h / 2 - .03)):
        a = w / 2 - .03; s.b(-a, a, y0, y0 + .044, z - .017, z + .017, m, .003); s.b(-a, a, y1 - .044, y1, z - .017, z + .017, m, .003)
        for k in (-1, 1): s.b(k * a, k * (a - .044), y0, y1, z - .017, z + .017, m, .003)
        for k in range(1, n): x = -a + 2 * a * k / n; s.b(x - .009, x + .009, y0 + .04, y1 - .04, z - .012, z + .012, m)
        if plan == 'lodge': y = (y0 + y1) / 2; s.b(-a + .04, a - .04, y - .009, y + .009, z - .012, z + .012, m)
    s.put(lathe([(.012, 0), (.016, .008), (.006, .02)], 'z', (0, .02, .036), 12), Mat('#b08a45', .3, 1), soft=True)
    return s.items

def lamppost(s, x, z):
    p = lambda pr, m=iron, seg=16: s.put(lathe(pr, 'y', (x, 0, z), seg), m, soft=True)
    p([(.15, 0), (.15, .12), (.12, .2), (.1, .62), (.085, .7), (.06, .78), (.048, 1.3), (.04, 3.1), (.055, 3.16), (.035, 3.24), (.03, 3.4)]); s.b(x - .3, x + .3, 2.98, 3.01, z - .012, z + .012, iron)
    p([(.04, 3.4), (.13, 3.46), (.2, 3.86), (.21, 3.88), (.1, 4.02), (.05, 4.06), (.02, 4.16)], iron, 4); p([(.12, 3.48), (.185, 3.84)], M('#e8e0c4', .2, 'arm'), 4)
def tree(s, x, z, h=6.5, seed=0):
    """a street tree: boughs that fork, and leaves in clouds at their ends"""
    r = random.Random(seed); bark = Mat('#5d5146', .95, 0, 'plain', .1, .8); ends = []
    def grow(a, d, l, t, n):
        b = a + d * l; m = (a + b) / 2 + Vector((r.uniform(-1, 1), 0, r.uniform(-1, 1))) * l * .06
        q = tube([a, m, b], t, 7 if n > 1 else 5, False, 3); L = len(q.data.vertices)
        for i, v in enumerate(q.data.vertices): v.co = b + (v.co - b) * 1 if i < 0 else v.co
        s.put(q, bark, soft=True)
        if n == 0: ends.append(b); return
        for k in range(3 if n > 1 else 2):
            e = (d + Vector((r.gauss(0, .62), r.uniform(-.05, .35), r.gauss(0, .62)))).normalized(); grow(b, e, l * r.uniform(.6, .78), t * .62, n - 1)
    grow(Vector((x, 0, z)), Vector((0, 1, 0)), h * .36, .11, 3)
    bm = bmesh.new()
    for e in ends:
        for k in range(46):
            v = Vector((r.gauss(0, 1), r.gauss(0, .8), r.gauss(0, 1))); c = e + v * .42; a = Vector((r.gauss(0, 1), r.gauss(.8, .6), r.gauss(0, 1))).normalized(); b = a.orthogonal().normalized(); b = Matrix.Rotation(r.random() * 6.28, 3, a) @ b; q = a.cross(b); l = r.uniform(.06, .11)
            bm.faces.new([bm.verts.new(c + b * l), bm.verts.new(c + q * l * .6), bm.verts.new(c - b * l), bm.verts.new(c - q * l * .6)])
    me = bpy.data.meshes.new('leaves'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('leaves', me); bpy.context.scene.collection.objects.link(o)
    def green(p): k = .62 + .5 * max(0, min(1, (p.y - h * .5) / (h * .5))) + noise.noise(p * 2.2) * .3; return [max(0, c * k) for c in lin('#6a7a34')]
    s.put(o, Mat('#6a7a34', .75, 0, 'leaf', 0, .3), tint=green, soft=True)
def wheel(s, x, y, z, r, k):
    s.put(lathe([(r * .52, -.09), (r * .86, -.095), (r * .98, -.075), (r, -.04), (r, .04), (r * .98, .075), (r * .86, .095), (r * .52, .09)], 'x', (x, y, z), 34), Mat('#17181a', .9, 0, 'arm', 0), soft=True)
    o = cut(lathe([(.02, -.05), (r * .58, -.05), (r * .62, .08), (r * .57, .085), (r * .5, .05), (r * .2, .035), (r * .14, .062), (.02, .064)], 'x', (0, 0, 0), 30), *[cyl(r * .085, .4, 'x', (0, math.sin(a) * r * .36, math.cos(a) * r * .36), 10) for a in [q * math.pi / 5 for q in range(10)]]); scale(o, (k, 1, 1)); s.put(move(o, (x, y, z)), Mat('#a4a8a8', .35, .9, 'arm', .2))
def car(s, x, z, rot, paint):
    """a small family hatchback, parked"""
    t = Set(); L, Wd = 3.95, 1.66; c = Mat(paint, .22, .15, 'arm', .05, .75, '#8a8c88')
    # across it: a list of stations along z, each a half outline (x out, y up)
    prof = [(-L / 2, .42, .78, .9, .62), (-L / 2 + .06, .32, .86, 1.0, .74), (-L / 2 + .42, .24, .9, 1.42, .8), (-.95, .2, .93, 1.45, .82), (.1, .2, .94, 1.44, .83), (.62, .2, .94, 1.36, .82), (1.12, .22, .93, 1.0, .8), (1.6, .26, .88, .92, .77), (L / 2 - .08, .32, .74, .8, .7), (L / 2, .42, .64, .7, .56)]
    v, f = [], []; K = 13
    for zz, y0, yb, yt, hw in prof:   # sill, shoulder, roof
        half = [(hw * .92, y0), (hw * .99, y0 + .1), (hw * 1.0, (y0 + yb) / 2), (hw * .985, yb - .04), (hw * .955, yb), (hw * (.955 - .2 * min(1, (yt - yb) / .5)), yb + (yt - yb) * .86), (hw * (.86 - .24 * min(1, (yt - yb) / .5)), yt - .008)]
        ring = half + [(0, yt + .012)] + [(-a, b) for a, b in half[::-1]]; v += [(a, b, zz) for a, b in ring]; K = len(ring)
    for i in range(len(prof) - 1):
        for k in range(K): f.append((i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k))
    f += [list(range(K)), list(range((len(prof) - 1) * K, len(prof) * K))]
    o = raw(v, f); m = o.modifiers.new('s', 'SUBSURF'); m.levels = 2; bake(o)
    for zz in (-1.22, 1.2): cut(o, cyl(.36, 3, 'x', (0, .31, zz), 30))
    t.put(o, c, soft=True)
    tree_ = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [list(f.vertices) for f in o.data.polygons])
    def lay(poly, axis, m, off=.004, sub=5):
        """a pane laid on the bodywork: a flat outline thrown at it from the side, front or back"""
        q = prism(poly, .002, 'x' if axis == 'x' else 'z'); bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.delete(bm, geom=[g for g in bm.faces if abs((g.normal.x if axis == 'x' else g.normal.z)) < .5 or (g.calc_center_median().x if axis == 'x' else g.calc_center_median().z) < 0], context='FACES'); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=sub, use_grid_fill=True); return bm
    def throw(bm, sgn, axis, m, off=.004):
        for w in bm.verts:
            a = Vector((sgn * 3, w.co.y, w.co.z)) if axis == 'x' else Vector((w.co.x, w.co.y, sgn * 4)); h = tree_.ray_cast(a, Vector((-sgn, 0, 0)) if axis == 'x' else Vector((0, 0, -sgn)))
            w.co = h[0] + h[1] * off if h[0] is not None else a * .2
        q = new('pane', bm); t.put(q, m, soft=True)
    for sg in (1, -1):
        for poly in ([(.02, .96), (.82, .955), (.52, 1.33), (.02, 1.36)], [(-.06, .96), (-.06, 1.36), (-.84, 1.35), (-.84, .955)], [(-.92, .955), (-.92, 1.34), (-1.32, 1.3), (-1.46, 1.0)]): throw(lay(poly, 'x', glass), sg, 'x', glass)
        for za in (.9, -.02, -.88): throw(lay([(za, .34), (za + .006, .34), (za + .006, .94), (za, .94)], 'x', iron, sub=3), sg, 'x', Mat('#101112', .8, 0, 'arm', 0), .001)
        for za in (.12, -.78): t.put(bar((sg * .81, .86, za), (sg * .855, .885, za + .16)), c, .008, 2)
        t.put(ball(1, (sg * .87, .99, .66), 14, (.09, .058, .045)), c, soft=True); throw(lay([(.6 * sg, .6), (.38 * sg, .56), (.36 * sg, .7), (.62 * sg, .74)], 'z', glass, sub=3), 1, 'z', Mat('#8d9494', .08, .4, 'arm', 0)); throw(lay([(.66 * sg, .74), (.5 * sg, .74), (.5 * sg, .98), (.62 * sg, .98)], 'z', glass, sub=3), -1, 'z', Mat('#7a1712', .12, 0, 'arm', 0))
        for zz in (-1.22, 1.2): wheel(t, sg * .73, .305, zz, .305, sg)
    throw(lay([(-.6, .98), (.6, .98), (.52, 1.32), (-.52, 1.32)], 'z', glass), 1, 'z', glass); throw(lay([(-.5, 1.02), (.5, 1.02), (.44, 1.32), (-.44, 1.32)], 'z', glass), -1, 'z', glass)
    throw(lay([(-.3, .44), (.3, .44), (.3, .54), (-.3, .54)], 'z', glass, sub=2), 1, 'z', Mat('#15171a', .7, 0, 'arm', 0)); throw(lay([(-.24, .5), (.24, .5), (.24, .6), (-.24, .6)], 'z', glass, sub=2), -1, 'z', white)
    for o, m, ti, so in t.items: s.items.append((move(o, (x, 0, z), (0, rot, 0)), m, ti, so))

def house(s, u, w, floors, seed, P):
    """one of a terrace. P(u0, u1, y0, y1, d0, d1) puts a box in it: u along the street, d back from its front"""
    r = random.Random(seed); wall = M(r.choice(['#8e4c36', '#7d4433', '#9a5f45', '#a0806a', '#86503f']), .95, r.choice(['brick', 'brick2'])); top = floors * 3.05 + .45; tr = M(r.choice(['#d9d3c4', '#cfc6b2', '#e4e0d4']), .6, 'arm', wear=.3); n = max(2, round(w / 2.2)); dr = r.randrange(n); ww, wh = .98, 1.5
    xs = [u + w * (k + .5) / n for k in range(n)]; e = [u] + [v for x in xs for v in (x - ww / 2, x + ww / 2)] + [u + w]
    for a, b in zip(e[::2], e[1::2]): P(a, b, 0, top, 0, .35, wall)
    P(u, u + w, 0, .34, -.03, .02, M('#7f7a6e', .95, 'conc'))
    for f in range(floors):
        for k, x in enumerate(xs):
            door = f == 0 and k == dr; y0 = 0 if door else f * 3.05 + .95; y1 = 2.55 if door else y0 + wh; prev = 0 if f == 0 else (f - 1) * 3.05 + .95 + wh if not (f == 1 and k == dr) else 2.55
            if not door: P(x - ww / 2, x + ww / 2, prev, y0, 0, .35, wall)
            if f == floors - 1: P(x - ww / 2, x + ww / 2, y1, top, 0, .35, wall)
            P(x - ww / 2 - .12, x + ww / 2 + .12, y1 - .02, y1 + .2, -.025, .2, stone, .008)
            if door:
                P(x - ww / 2, x + ww / 2, 0, .16, -.28, .3, stone, .01); c = M(r.choice(['#2e4a3f', '#5b2a24', '#2b3a52', '#1f2326', '#6a5a3a']), .35, 'arm', wear=.2); P(x - ww / 2, x + ww / 2, 2.12, 2.18, .1, .2, tr); P(x - ww / 2, x + ww / 2, 2.18, y1, .16, .17, glass)
                P(x - ww / 2 + .05, x + ww / 2 - .05, .16, 2.12, .15, .2, c, .004)
                for a, b, q, t in ((-.36, -.04, .36, .98), (.04, .36, .36, .98), (-.36, -.04, 1.12, 1.96), (.04, .36, 1.12, 1.96)): P(x + a, x + b, q, t, .138, .15, c, .008)
                P(x + .3, x + .34, 1.02, 1.06, .1, .15, Mat('#b08a45', .3, 1)); P(x - .1, x + .1, 1.0, 1.035, .135, .15, Mat('#b08a45', .3, 1))
                for q in (-1, 1): P(x + q * ww / 2, x + q * (ww / 2 - .06), .16, y1, .08, .22, tr)
            else:
                P(x - ww / 2 - .08, x + ww / 2 + .08, y0 - .09, y0, -.07, .2, stone, .008); P(x - ww / 2, x + ww / 2, y0, y1, .2, .21, glass)
                for a, b, q, t, d in ((-ww / 2, -ww / 2 + .06, y0, y1, .1), (ww / 2 - .06, ww / 2, y0, y1, .1), (-ww / 2, ww / 2, y0, y0 + .07, .1), (-ww / 2, ww / 2, y1 - .06, y1, .1), (-ww / 2, ww / 2, y0 + wh / 2 - .025, y0 + wh / 2 + .025, .12), (-.012, .012, y0, y1, .14)): P(x + a, x + b, q, t, d, .2, tr)
                if r.random() < .75: c = M(r.choice(['#b9b2a0', '#8a7f6c', '#a3937f', '#6f7a78', '#c9c4b6']), .95, 'cloth'); q = r.random(); [P(x + s_ * ww / 2, x + s_ * (ww / 2 - .2 - q * .14), y0 + .05, y1, .23, .25, c) for s_ in (-1, 1)] if q < .6 else P(x - ww / 2, x + ww / 2, y1 - .3 - q * .6, y1, .23, .24, c)
                P(x - ww / 2, x + ww / 2, y0, y1, .5, .52, M('#17130f', .95))
    P(u, u + w, top, top + .16, -.12, .35, stone, .01); P(u, u + w, top - .16, top, -.06, .3, stone, .01); P(u - .0, u + w, top + .1, top + .18, -.2, -.1, lead, .01)
    P(u + .1, u + .17, 0, top + .1, -.1, -.03, lead); [P(u + .085, u + .185, y, y + .05, -.115, -.02, lead) for y in (1, 3.2, 5.4) if y < top]
    return top
def terrace(s, ax, c, out, a, b, seed):
    u, n = a, 0; r = random.Random(seed)
    def P(u0, u1, y0, y1, d0, d1, m, bev=0.):
        p, q = c + out * d0, c + out * d1; s.b(*((u0, u1, y0, y1, p, q) if ax == 0 else (p, q, y0, y1, u0, u1)), m, bev)
    while u < b - 4:
        w = min(b - u, 5 + r.randrange(3) * 1.1); fl = 2 + (r.random() > .45); top = house(s, u, w, fl, seed * 100 + n, P)
        # a slate roof back from the gutter, party walls standing through it, and stacks with pots
        d, h = 7, 2.7; pts = [(c - out * .15, top + .14), (c + out * d / 2, top + h), (c + out * d, top + .14)]; o = prism(pts, w, 'x' if ax == 0 else 'z', u + w / 2) if ax == 0 else prism(pts, w, 'z', u + w / 2); s.put(o, M('#5a5d62', .8, 'slate'))
        P(u, u + .22, top, top + .5, -.05, d, brickc); wl = M('#7d4a38', .95, 'brick2')
        for a_ in (u + .01, u + w - .21): P(a_, a_ + .2, 0, top + .1, .36, d - .02, wl)
        for a_ in (u + .02, u + w - .06): q = prism([(c + out * .1, top + .1), (c + out * d / 2, top + h - .05), (c + out * (d - .1), top + .1)], .05, 'x' if ax == 0 else 'z', a_); s.put(q, wl)
        P(u - .35, u + .65, top + h - 1.3, top + h + .9, d / 2 - .3, d / 2 + .4, brickc); P(u - .4, u + .7, top + h + .9, top + h + 1.0, d / 2 - .35, d / 2 + .45, stone)
        for k in range(3): x = u - .15 + k * .3; z = c + out * (d / 2 + .05); s.put(lathe([(.09, 0), (.1, .05), (.075, .1), (.07, .42), (.09, .46), (.06, .46)], 'y', (x, top + h + 1, z) if ax == 0 else (z, top + h + 1, x), 10), M('#a8593c', .9, 'plain'), soft=True)
        u += w; n += 1

def text(s, words, size, at, m, rot=(0, 0, 0), depth=.02):
    c = bpy.data.curves.new('t', 'FONT'); c.body = words; c.size = size; c.extrude = depth / 2; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = 1.12; c.resolution_u = 3
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    q = bpy.data.objects.new('text', me); bpy.context.scene.collection.objects.link(q); s.put(move(q, at, rot), m)

def trimmings(s, D):
    """stone round a brick building's windows and doors, its cornice, and the pipes down it"""
    W, Dp = D['W'], D['D']
    for w in D['ways']:
        if not w['outer']: continue
        c, u0, u1, v0, v1 = w['c'], w['u0'], w['u1'], w['v0'], w['v1']; k = -1 if c < 1 else 1; f = c + k * .15
        def B(a, b, y0, y1, d0, d1, m, e=.008): p, q = f + k * d0, f + k * d1; s.b(*((a, b, y0, y1, p, q) if w['ax'] == 2 else (p, q, y0, y1, a, b)), m, e)
        B(u0 - .16, u1 + .16, v1 + .09, v1 + .32, -.05, .035, stone); m = (u0 + u1) / 2; B(m - .1, m + .1, v1 + .07, v1 + .38, -.05, .06, stone)
        if w['window']: B(u0 - .14, u1 + .14, v0 - .15, v0 - .036, -.05, .1, stone)
        else: B(u0 - .3, u1 + .3, v0 - .02, v0 + .02, 0, .45, stone)
    for y0, y1, d in ((2.94, 3.08, .05), (3.08, 3.16, .09), (6.05, 6.2, .06), (6.2, 6.34, .16), (6.34, 6.46, .26), (6.46, 6.62, .06)):
        s.b(-.15 - d, W + .15 + d, y0, y1, -.15 - d, -.1, stone, .01); s.b(-.15 - d, W + .15 + d, y0, y1, Dp + .1, Dp + .15 + d, stone, .01); s.b(-.15 - d, -.1, y0, y1, -.15, Dp + .15, stone, .01); s.b(W + .1, W + .15 + d, y0, y1, -.15, Dp + .15, stone, .01)
    for x in (-.15, W + .15):
        for z in (-.15, Dp + .15):
            for k in range(19): a, b = (.38, .24) if k % 2 else (.24, .38); s.b(x - .025 if x < 0 else x - a, x + a if x < 0 else x + .025, .34 + k * .3, .62 + k * .3, z - .025 if z < 0 else z - b, z + b if z < 0 else z + .025, stone, .01)
    for x in (0, W):
        for z in (0, Dp): s.b(*((x - .15, x) if x < 1 else (x, x + .15)), 0, 6.45, *((z - .15, z) if z < 1 else (z, z + .15)), brickc)
    for x, z in ((7.95, -.15), (13.1, -.15), (12.3, Dp + .15), (.6, Dp + .15)):
        k = -1 if z < 0 else 1; s.put(cyl(.045, 6.1, 'y', (x, 3.1, z + k * .09), 14), lead, soft=True); s.b(x - .13, x + .13, 5.95, 6.12, z + k * .01, z + k * .2, lead, .01)
        for y in (.4, 2.2, 4.2): s.b(x - .07, x + .07, y, y + .04, z, z + k * .15, lead)
    for x, z in ((5, 4), (16.5, 11)): s.b(x, x + 1.5, 6.4, 7.9, z, z + .7, brickc); s.b(x - .06, x + 1.56, 7.9, 8.02, z - .06, z + .76, stone, .01); [s.put(lathe([(.1, 0), (.11, .05), (.08, .1), (.075, .42), (.1, .46), (.06, .46)], 'y', (x + .3 + k * .45, 8.02, z + .35), 12), M('#a8593c', .9), soft=True) for k in range(3)]

def tannery(D):
    W, Dp = D['W'], D['D']; s = Set(); far = Set()
    trimmings(s, D)
    s.b(8.2, 12.8, 2.5, 2.93, -.24, -.15, M('#21332c', .4, 'arm', wear=.25), .008); s.b(8.14, 12.86, 2.93, 3.0, -.34, -.15, M('#21332c', .4, 'arm', wear=.25), .01); text(s, 'TANNERY ROW  AUCTIONS', .23, (10.5, 2.715, -.245), Mat('#c9a24a', .35, .8, 'arm', .1), (0, 180, 0))
    for x in (9.55, 11.45): s.put(tube([(x, 2.3, -.15), (x, 2.36, -.3), (x, 2.3, -.42)], .012, 8), iron, soft=True); s.put(lathe([(.03, .27), (.1, .2), (.085, 0), (.03, -.03)], 'y', (x, 2.0, -.42), 4), iron); s.put(lathe([(.082, .18), (.07, .01)], 'y', (x, 2.0, -.42), 4), M('#e8dfbe', .15, 'arm'))
    pave, kerb, road = M('#9a948a', .95, 'slab'), M('#8a867d', .95, 'conc'), M('#4e4d4b', .95, 'asphalt')
    s.b(-21, 43, -.1, .02, -3.2, -.15, pave); s.b(-21, 43, -.1, .02, -19, -16, pave); s.b(-21, 43, -.12, -.015, -16, -3.35, road)
    for k in range(64): x = -21 + k; s.b(x + .006, x + .994, -.12, .035, -3.36, -3.2, kerb, .012); s.b(x + .006, x + .994, -.12, .035, -16, -15.84, kerb, .012)
    line = M('#cfccc0', .9)
    for k in range(16): s.b(-20 + k * 4, -18.2 + k * 4, -.016, -.0135, -9.75, -9.65, line)
    for z in (-3.6, -3.75): s.b(-21, 43, -.016, -.0135, z, z + .07, M('#c9a63a', .9))
    # the lane and the yard: setts with a gully, a wall round the yard with a gate in it
    s.b(-21, 43, -.12, -.005, -.15, 36, M('#77726a', .95, 'cobble'))
    s.b(-13.6, 36, 0, 2.5, 26.6, 26.95, brickc); s.b(-13.7, 36, 2.5, 2.62, 26.54, 27.01, stone, .01); [s.b(x, x + .5, 0, 2.8, 26.5, 27.05, brickc) or s.b(x - .05, x + .55, 2.8, 2.92, 26.45, 27.1, stone, .01) for x in range(-13, 36, 7)]
    s.b(3, 6.4, .06, 2.4, 26.45, 26.6, M('#2f4a40', .6, 'wood', wear=.4)); 
    for y in (.4, 2.0): s.b(3, 6.4, y, y + .12, 26.4, 26.46, M('#2f4a40', .6, 'wood', wear=.4), .005)
    terrace(far, 0, -19, -1, -37, 62, 1); terrace(far, 0, 38, 1, -30, 55, 2); terrace(far, 1, -21, -1, -19, 38, 3); terrace(far, 1, 43, 1, -19, 38, 4)
    for x, z in ((-8, -3.7), (6.9, -3.75), (22, -3.7), (-1, -15.4), (14, -15.4), (29, -15.4), (28.5, 16)): lamppost(s, x, z - (.0 if z > -10 else .3) + (.9 if z > -5 and z < 0 else 0))
    cars = Set()
    for x, z, r, c in ((-8.4, -14.7, 90, '#6d2a24'), (-2.6, -14.75, 90, '#c9c8c0'), (9.8, -14.7, -90, '#2f4a5c'), (20.8, -14.7, 90, '#5a6a5c'), (27.4, -5, 90, '#b7a77c'), (32.5, 12, 0, '#3a3d42')): car(cars, x, z, r, c)
    green = Set()
    for i, (x, z) in enumerate(((-12, -17.4), (3, -17.4), (18, -17.4), (33, -17.4), (-9.5, 20), (31, 22))): tree(green, x, z, 6.2 + (i % 3) * .7, i + 1)
    # odds and ends: a pillar box, bins, a bench, pallets, drums
    red = Mat('#8e1f1a', .3, .1, 'arm', .15, .8, '#5a5a5a'); s.put(lathe([(.23, 0), (.23, .1), (.2, .12), (.2, 1.32), (.24, 1.36), (.24, 1.42), (.16, 1.5), (.02, 1.53)], 'y', (14.4, .02, -2.7), 28), red, soft=True); s.b(14.27, 14.53, 1.16, 1.2, -2.93, -2.88, iron)
    for k, (x, z) in enumerate(((20.9, 16.1), (21.7, 16.15), (1.6, 16.2))): c = Mat(['#3a3f42', '#2f4a3a', '#3a3f42'][k], .6, 0, 'arm', .2); o = prism(rrect(.56, .62, .05, x, z), .96, 'y', .56, 1.14); s.put(o, c); s.put(prism(rrect(.66, .72, .06, x, z), .07, 'y', 1.08), c, .02, 2); [s.put(cyl(.1, .06, 'x', (x + q * .24, .1, z + .28), 16), iron) for q in (1, -1)]
    pal = M('#a5895e', .95, 'wood', wear=.3)
    for j in range(4):
        for k in range(6): s.b(23.6 + k * .17, 23.74 + k * .17, .13 + j * .15, .15 + j * .15, 17.6, 18.6, pal); 
        for k in range(3): s.b(23.6, 24.6, .02 + j * .15, .13 + j * .15, 17.6 + k * .45, 17.7 + k * .45, pal)
    for x, z in ((25.4, 18), (25.95, 18.35)): s.put(lathe([(.27, 0), (.29, .02), (.28, .28), (.295, .3), (.28, .32), (.28, .57), (.295, .59), (.28, .61), (.28, .85), (.29, .88), (.02, .87)], 'y', (x, 0, z), 26), Mat('#2f5a7a', .5, .3, 'arm', .6, .9, '#7a4a2a'), soft=True)
    return [('street', s.items, None), ('terrace', far.items, None), ('cars', cars.items, None), ('trees', green.items, None)]

def pine(seed, h):
    """a spruce: whorls of drooping boughs, each a spray of needles"""
    r = random.Random(seed); s = Set(); s.put(lathe([(.17, -.2), (.14, .4), (.09, h * .5), (.02, h)], 'y', (0, 0, 0), 9), Mat('#4a3a2c', .95, 0, 'plain', .1), soft=True); bm = bmesh.new(); y = h * .12
    while y < h - .1:
        t = (y - h * .12) / (h * .88); L = (1 - t) ** .85 * h * .235 + .12; n = max(5, int(10 - t * 4)); a0 = r.random() * 6.28
        for k in range(n):
            a = a0 + k * 6.283 / n + r.uniform(-.2, .2); l = L * r.uniform(.78, 1.12); d = Vector((math.cos(a), 0, math.sin(a))); sd = Vector((-d.z, 0, d.x)); segs = 4; p0 = Vector((0, y, 0))
            q = [p0 + d * l * i / segs + Vector((0, -l * .34 * (i / segs) ** 1.5 + .05 * l * (i / segs) ** 4 * 2, 0)) for i in range(segs + 1)]
            for i in range(segs):
                w0, w1 = l * .2 * (1 - (i / segs) * .75), l * .2 * (1 - ((i + 1) / segs) * .8)
                for e in (1, -1):   # each side of the bough hangs, its edge ragged
                    m = (q[i] + q[i + 1]) / 2; tip = m + sd * e * (w0 + w1) * .75 * r.uniform(.8, 1.25) + d * l * .1 + Vector((0, -l * .1, 0))
                    bm.faces.new([bm.verts.new(v) for v in (q[i], q[i + 1], q[i + 1] + sd * e * w1 * .7 + Vector((0, -l * .05, 0)), tip, q[i] + sd * e * w0 * .6 + Vector((0, -l * .05, 0)))])
        y += h * .038 * (1.15 - t * .5)
    me = bpy.data.meshes.new('needles'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('needles', me); bpy.context.scene.collection.objects.link(o)
    def green(p): e = min(1, math.hypot(p.x, p.z) / (h * .2)); k = .35 + .75 * e + noise.noise(p * 3) * .25; return [max(0, c * k) for c in lin('#33452c')]
    s.put(o, Mat('#33452c', .85, 0, 'leaf', 0, .2), tint=green, soft=True); return s.items

def lodge(D):
    W, Dp = D['W'], D['D']; s = Set(); beam, clad, slate, rock = M('#4a3220', .85, 'wood', wear=.35), M('#6b4a2c', .9, 'planks'), M('#54575c', .85, 'slate'), M('#8d867a', .95, 'stone'); trim_ = M('#3d2a1b', .7, 'wood', wear=.3)
    # the roof: two slopes with their eaves, the gables filled in, rafters' ends showing
    e, rise, y = 1.1, 4.0, 6.5; mid = Dp / 2; k_ = rise / (mid + .15)
    for sg in (1, -1):
        z = lambda q: mid - sg * (mid + .15) * q; f = lambda q: (z(1) - sg * e * 0 if q > 1 else z(q)); eave = (z(1) - sg * e, y - e * k_); ridge = (mid, y + rise); n = Vector((k_, 1)).normalized() * .16
        o = prism([(eave[0], eave[1]), (ridge[0], ridge[1]), (ridge[0], ridge[1] + .2), (eave[0] - sg * .06, eave[1] + .2)], W + 2 * .95, 'x', W / 2); s.put(o, slate)
        s.put(prism([(eave[0], eave[1] - .03), (ridge[0], ridge[1] - .03), (ridge[0], ridge[1]), (eave[0], eave[1])], W + 2 * .9, 'x', W / 2), M('#7a5a38', .9, 'planks'))
        for i in range(28): x = -.75 + i * (W + 1.5) / 27; s.put(prism([(eave[0] + sg * .04, eave[1] - .17), (z(1) + sg * .4, y + .4 * k_ - .17), (z(1) + sg * .4, y + .4 * k_ - .03), (eave[0] + sg * .04, eave[1] - .03)], .09, 'x', x), beam)
        for x in (-.95, W + .95): s.put(prism([(eave[0] - sg * .08, eave[1] - .1), (ridge[0], ridge[1] - .1), (ridge[0], ridge[1] + .24), (eave[0] - sg * .08, eave[1] + .24)], .06, 'x', x), trim_)
        s.put(tube([(-1, eave[1] + .03, eave[0] - sg * .1), (W + 1, eave[1] + .03, eave[0] - sg * .1)], .07, 10, False, 1), Mat('#4a3a30', .5, .6, 'arm', .3), soft=True)
    for x in (0, W): s.put(prism([(-.15, y - .3), (Dp + .15, y - .3), (Dp + .15, y), (mid, y + rise - .06), (-.15, y)], .3, 'x', x), clad); s.b(x - .22 if x < 1 else x + .15, x - .15 if x < 1 else x + .22, y + .9, y + 1.9, mid - .5, mid + .5, trim_); s.b(x - .23 if x < 1 else x + .16, x - .16 if x < 1 else x + .23, y + .98, y + 1.82, mid - .42, mid + .42, glass)
    s.b(-.6, W + .6, 6.42, 6.5, -.6, Dp + .6, M('#7a5a38', .9, 'planks'))
    s.b(-.55, -.13, 0, 6.6, 3.7, 5.3, rock, .03); s.b(-.55, .95, 6.45, 11.6, 3.7, 5.3, rock, .03);   # (indoors it is the hearth's own)
    s.b(-.65, 1.05, 11.6, 11.75, 3.6, 5.4, stone, .02); [s.put(lathe([(.13, 0), (.14, .06), (.1, .12), (.09, .5), (.12, .55), (.07, .55)], 'y', (.2, 11.75, z), 14), M('#a8593c', .9), soft=True) for z in (4.1, 4.9)]
    # log ends crossing at the corners, beams at the floor, a stone sill, surrounds
    for x in (0, W):
        for z in (0, Dp):
            for j in range(20): l = .22 if j % 2 else .1; yy = 1.05 + j * .27; (s.put(cyl(.115, .5, 'x', (x + (-.3 if x < 1 else .3), yy, z), 14), M('#6b4a2c', .9, 'wood', wear=.3), soft=False) if j % 2 else s.put(cyl(.115, .5, 'z', (x, yy, z + (-.3 if z < 1 else .3)), 14), M('#6b4a2c', .9, 'wood', wear=.3)))
    for a in ((-.24, W + .24, .88, .98, -.24, -.12), (-.24, W + .24, .88, .98, Dp + .12, Dp + .24), (-.24, -.12, .88, .98, -.2, Dp + .2), (W + .12, W + .24, .88, .98, -.2, Dp + .2)): s.b(*a, stone, .015)
    for w in D['ways']:
        if not w['outer']: continue
        c, u0, u1, v0, v1 = w['c'], w['u0'], w['u1'], w['v0'], w['v1']; k = -1 if c < 1 else 1; f = c + k * .15
        def B(a, b, y0, y1, d0, d1, m, e_=.006): p, q = f + k * d0, f + k * d1; s.b(*((a, b, y0, y1, p, q) if w['ax'] == 2 else (p, q, y0, y1, a, b)), m, e_)
        B(u0 - .2, u1 + .2, v1 + .085, v1 + .25, -.02, .07, trim_)
        if w['window'] and u1 - u0 > 1.1 and w['ax'] == 2 and v0 < 2 and c < 1:   # shutters, thrown back
            sh = M('#3f5a4a', .6, 'planks', wear=.4)
            for a, b in ((u0 - .16 - (u1 - u0) / 2, u0 - .12), (u1 + .12, u1 + .16 + (u1 - u0) / 2)): B(a, b, v0, v1, .01, .05, sh); [B(a + .04, b - .04, yy, yy + .09, .05, .07, trim_) for yy in (v0 + .15, v1 - .25)]
    for x in (0, W):   # the corners between the walls' ends
        for z in (0, Dp): X, Z = (x - .15, x) if x < 1 else (x, x + .15), (z - .15, z) if z < 1 else (z, z + .15); s.b(X[0], X[1], 0, .9, Z[0], Z[1], rock); s.b(X[0], X[1], .9, 6.45, Z[0], Z[1], clad)
    # the porch's posts under the balcony, and braces
    for x in (3.1, 5.7, 8.3):
        s.b(x - .08, x + .08, 0, 3.1, -1.6, -1.44, beam, .01); s.b(x - .14, x + .14, 0, .3, -1.66, -1.38, stone, .015)
        for q in (1, -1):
            if 3 < x + q * .7 < 8.5: s.put(prism([(x, 2.3), (x + q * .7, 3.0), (x + q * .58, 3.08), (x, 2.48)], .07, 'z', -1.52), beam)
    s.b(3, 8.4, 2.96, 3.12, -1.62, -1.5, beam, .01); [s.b(x - .05, x + .05, 2.96, 3.12, -1.5, -.1, beam) for x in (3.6, 4.7, 5.8, 6.9, 8)]
    for x in (9.85, 11.3): s.b(x - .06, x + .06, 0, 3.1, Dp + 1.26, Dp + 1.38, beam, .01)
    # a lantern by the door and by the back one
    for x, yy, z, k in ((11.05, 2.0, -.15, -1), (11.4, 5.1, Dp + .15, 1), (8.3, 2.0, Dp + .15, 1)): s.put(tube([(x, yy + .3, z), (x, yy + .34, z + k * .16), (x, yy + .26, z + k * .24)], .01, 8), iron, soft=True); s.put(lathe([(.02, .24), (.1, .17), (.08, 0), (.03, -.02)], 'y', (x, yy, z + k * .24), 6), iron); s.put(lathe([(.082, .15), (.07, .01)], 'y', (x, yy, z + k * .24), 6), M('#ffd890', .15, 'arm'))
    # the ground: grass that gives way to earth under the trees, a gravel drive, stepping stones; and the lake
    def height(x, z):
        d = max(-x - 9, x - W - 9, -z - 11, 0); shore = z - (Dp + 8.6 + 1.4 * math.sin(x * .21) + noise.noise(Vector((x * .3, 0, 3)))); q = max(0, d) ** 1.2 * .05 + noise.noise(Vector((x * .09, z * .09, 1))) * min(1, d / 6) * 1.2; return q - max(0, min(1, shore / 7)) ** 1.1 * 2.2 - .004
    drive = lambda x, z: abs(x - 10.4 - max(0, -z - 6) * .28) < 3 + noise.noise(Vector((x * .6, z * .6, 0))) * .5 and z < -.2
    out_ = lambda x, z: not (0 < x < W and 0 < z < Dp)
    # one sheet, finer towards the house; what it is made of (grass, earth, gravel) goes from one to the next in the game
    def line(a, b, lo, hi, fine):
        out = [lo]
        while out[-1] < hi: q = out[-1]; out.append(min(hi, q + fine + max(0, max(a - q, q - b) - 6) * .13))
        return out
    xs, zs = line(0, W, -46, 68, .45), line(0, Dp, -52, 40, .45); v = [(x, height(x, z), z) for x in xs for z in zs]; f = []; nz = len(zs)
    for i in range(len(xs) - 1):
        for j in range(nz - 1):
            if out_((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2): f.append((i * nz + j, i * nz + j + 1, (i + 1) * nz + j + 1, (i + 1) * nz + j))
    o = raw(v, f); bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); bmesh.ops.reverse_faces(bm, faces=[q for q in bm.faces if q.normal.y < 0]); bm.to_mesh(o.data); bm.free()
    gm = Mat('#6f7a48', 1, 0, 'ground', 0, 0); fade = lambda t: max(0, min(1, t))
    def mix(q):
        x, z = q.x, q.z; edge = 3 + noise.noise(Vector((x * .6, z * .6, 0))) * .5 - abs(x - 10.4 - max(0, -z - 6) * .28); g = fade(edge / .5 + .5) * fade((-z - .2) / .3 + .5)
        n_ = noise.noise(Vector((x * .16, z * .16, 7))) + noise.noise(Vector((x * .7, z * .7, 3))) * .3; e_ = fade((-.2 - n_ + max(-x - 3, x - W - 3, -z - 9, 0) * .045) / .35 + .5); e_ = max(e_, fade((z - Dp - 7.2 + noise.noise(Vector((x * .5, 1, 1))) * .8) / 1.2)); return (e_ * (1 - g), g)
    gm.mix = mix; s.put(o, gm, tint=lambda q: [.6 * (.8 + noise.noise(q * .45) * .3 + noise.noise(q * 2.3) * .1)] * 3, soft=True)
    for k in range(7): a = 18 + k * 1.15; s.put(move(prism([(math.cos(q) * R.uniform(.32, .45), math.sin(q) * R.uniform(.26, .36)) for q in [i * math.pi / 4 for i in range(8)]], .06, 'y'), (12.2 + math.sin(k) * .15, .012, a), (0, k * 31, 0)), M('#8f897c', .9, 'flags'), .012, 1)
    wat = Set(); wat.b(-120, 142, -1.0, -.62, 19, 190, Mat('#1a2a30', .06, 0, 'water', 0, 0))
    jet = M('#7a6a54', .95, 'planks', wear=.3)
    for k in range(48): z = 24 + k * .24; s.b(11.6, 13.4, .16, .2, z, z + .225, jet)
    for k in range(6):
        for x in (11.65, 13.35): s.put(cyl(.085, 3, 'y', (x, -.72 + (.0 if k % 2 else .28), 24.3 + k * 2.2), 12), M('#5a4a38', .95, 'wood'), soft=True)
    # hills over the water
    v, f = [], []; N = 150
    for i in range(N + 1):
        a = -.35 + (math.pi + .7) * i / N; r = 172; x, z = 10 + math.cos(a) * r, 20 + math.sin(a) * r; h = 9 + 17 * (noise.noise(Vector((a * 2.2, 3, 0))) + .55) + 5 * noise.noise(Vector((a * 9, 1, 0))) + 1.4 * noise.noise(Vector((a * 60, 0, 0))); v += [(x, -3, z), (x, max(2, h), z)]
    for i in range(N): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    hills = Set(); hills.put(raw(v, f), Mat('#3b4252', 1, 0, 'far', 0, 0), soft=True)
    # the woods: a few trees, set again and again
    got = [('lodge_out', s.items, None), ('lake', wat.items, None), ('hills', hills.items, None)]; put = [[], [], []]; tries = 0
    while sum(map(len, put)) < 105 and tries < 4000:
        tries += 1; x, z = R.uniform(-44, 66), R.uniform(-50, 24)
        if (-14.5 < x < W + 14.5 and -18 < z < 40) or abs(x - 10.4 - max(0, -z - 6) * .28) < 5 or height(x, z) < -.3: continue
        if any(math.hypot(x - q[0], z - q[2]) < 2.6 for p in put for q in p): continue
        put[R.randrange(3)].append([round(x, 2), round(height(x, z), 2), round(z, 2), round(R.uniform(.75, 1.3), 2), round(R.uniform(0, 6.28), 2)])
    for x, z in ((-8, -6), (-9.5, 3), (-7.5, 14), (27.5, -7), (29.5, 14), (-4, -13), (20, -14.5), (33, 2)): put[R.randrange(3)].append([x, 0, z, round(R.uniform(.8, 1.1), 2), round(R.uniform(0, 6), 2)])
    for k, h in enumerate((9.5, 12, 7.5)): got.append((f'pine{k}', pine(k + 5, h), put[k]))
    # bracken and grass by the walls and under the trees
    bm = bmesh.new()
    for k in range(1500 if LITE else 6500):
        x, z = R.uniform(-12, W + 12), R.uniform(-14, Dp + 9)
        if (-.5 < x < W + .5 and -2 < z < Dp + 1.6) or drive(x, z) or abs(x - 12.2) < .8 and z > Dp or noise.noise(Vector((x * .35, z * .35, 2))) < .05: continue
        y0 = height(x, z)
        if y0 < -.5: continue
        for j in range(5): a = R.uniform(0, 6.28); l = R.uniform(.1, .3); d = Vector((math.cos(a), 0, math.sin(a))); q = Vector((-d.z, 0, d.x)) * .012; b = Vector((x, y0, z)) + d * .04; bm.faces.new([bm.verts.new(w) for w in (b - q, b + q, b + d * l * .5 + Vector((0, l, 0)))])
    me = bpy.data.meshes.new('blades'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('blades', me); bpy.context.scene.collection.objects.link(o); s.put(o, Mat('#76804a', .9, 0, 'leaf', 0, 0), tint=lambda q: [c * (.5 + min(1, max(0, q.y) * 3.4)) for c in lin('#76804a')], soft=True)
    return got

def outside(D): return tannery(D) if D['id'] == 'tannery' else lodge(D)
