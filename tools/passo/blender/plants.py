"""What grows in Passo Nero's other places, with the same tools and leaf atlas as its own wood (trees.py):
umbrella pine, cypress, olive, date palm, field oak, poplar, scrub, saguaro, agave, marram.
blender -b -P tools/passo/blender/plants.py  ->  public/passo/forest/plants.binz / plants.json"""
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import trees as T
from trees import G, Vector, Quaternion, UP, GA, bez, broadleaf, bush, tuft, pack
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'public', 'passo', 'forest')); V = Vector

def bole(g, H, r0, bend, seg, kind, r, N=8, taper=.45, flare=.5):
    ax = r.uniform(0, 6.3); pts = [V((math.cos(ax) * bend * (i / N) ** 1.6, math.sin(ax) * bend * (i / N) ** 1.6, H * i / N)) for i in range(N + 1)]; pts[0].z = -.35; g.limb(pts, [r0 * (1 + (flare if i == 0 else 0)) * (1 - taper * i / N) for i in range(N + 1)], kind, seg, lambda p: min(1, max(0, p.z / H)) ** 2 * .3, 0, lambda p: .9); return pts

def pinea(seed, H, R, lod):
    """umbrella pine: a bare stem that forks high up, and one flat dark cloud on top"""
    r = random.Random(seed); g = G(); seg = (9, 6, 4)[lod]; pts = bole(g, H * .66, H * .024, H * .07, seg, 2, r); top = pts[-1]; cz = H * .86; crown = (V((top.x, top.y, cz - H * .07)), R * 1.02, H * .19); n = (13, 10, 7)[lod]; big = (1.15, 1.6, 2.5)[lod]
    for k in range(n):
        a = GA * k; d = (.35 + .65 * ((k + .5) / n) ** .5) * R * .86; e = V((top.x + math.cos(a) * d, top.y + math.sin(a) * d, cz - H * .02 * r.random() - (d / R) ** 2 * H * .05)); path = bez(top - UP * r.uniform(0, H * .05), top.lerp(e, .45) + UP * H * .03, e, 5); 
        if lod < 2 or k % 2: g.limb(path, [H * .011 * (1 - .13 * i) for i in range(6)], 2, (5, 4, 3)[lod], None, k, lambda p: .5)
        for j in range((11, 6, 2)[lod]): b = r.uniform(0, 6.3); q = r.uniform(.1, 1) ** .5 * R * .40; p = V((e.x + math.cos(b) * q, e.y + math.sin(b) * q, e.z + r.uniform(-.02, .05) * H)); g.spray(p, V((math.cos(b), math.sin(b), r.uniform(.15, 1.2))), r.uniform(1.1, 1.6) * big, r.choice((4, 5, 6, 7)), r.uniform(-.9, .9), r, crown, .4, k + j, 1.0, .05, 1.0, .8)
    for j in range((60, 24, 7)[lod]): b = GA * j; q = ((j + .5) / (60, 24, 7)[lod]) ** .5 * R * .95; g.spray(V((top.x + math.cos(b) * q, top.y + math.sin(b) * q, cz + H * .045 * (1 - (q / R) ** 2))), V((math.cos(b), math.sin(b), r.uniform(.3, 1.1))), r.uniform(1.0, 1.5) * big, r.choice((4, 5, 6, 7)), r.uniform(-.9, .9), r, crown, .4, j, 1.0, .04, 1.0, .85)
    return g

def cypress(seed, H, R, lod):
    r = random.Random(seed); g = G(); bole(g, H * .9, H * .012, .1, (7, 5, 4)[lod], 2, r); crown = (V((0, 0, H * .42)), R * .95, H * .62); n = (230, 90, 26)[lod]; big = (.95, 1.4, 2.4)[lod]
    for k in range(n):
        t = ((k + .5) / n); z = H * (.035 + .93 * t); w = R * min(1, (t * 5.5 + .35)) * (1 - max(0, (t - .30) / .70) ** 1.6) + .06; a = GA * k; p = V((math.cos(a) * w * .55, math.sin(a) * w * .55, z)); g.spray(p, V((math.cos(a) * .42, math.sin(a) * .42, 1)), r.uniform(.9, 1.35) * big * (1 - .3 * t), r.choice((4, 5, 6, 7)), r.uniform(-.7, .7), r, crown, .25 * t + .1, k, 1.0, .02, .62, .85)
    return g

def olive(seed, H, R, lod):
    r = random.Random(seed); g = G(); seg = (9, 6, 4)[lod]; n = (5, 4, 3)[lod]; crown = (V((0, 0, H * .62)), R, H * .42); big = (.95, 1.35, 2.1)[lod]
    pts = bole(g, H * .28, H * .055, .25, seg, 1, r, 4, .15, .5)
    for k in range(n):
        a = GA * k + r.random(); e = V((math.cos(a) * R * .62, math.sin(a) * R * .62, H * r.uniform(.62, .82))); path = bez(pts[-1] - UP * .1, pts[-1].lerp(e, .4) + UP * H * .1, e, 5); g.limb(path, [H * .03 * (1 - .15 * i) for i in range(6)], 1, seg - 2, None, k, lambda p: .55)
    m = (120, 48, 12)[lod]
    for k in range(m):
        a = GA * k; y = 1 - 1.55 * (k + .5) / m; q = math.sqrt(max(0, 1 - y * y)); f = r.uniform(.55, .95); p = V((math.cos(a) * q * R * f, math.sin(a) * q * R * f, H * .62 + y * H * .36 * f)); g.spray(p, V((math.cos(a) * q, math.sin(a) * q, y * .6 + .25)), r.uniform(.8, 1.2) * big, r.choice((10, 11)), r.uniform(-.9, .9), r, crown, .4, k, 1.0, .15, 1.0, .75)
    return g

def palm(seed, H, S, lod):
    """date palm: a leaning stem ringed with old frond stubs, a fountain of fronds"""
    r = random.Random(seed); g = G(); pts = bole(g, H, .19, H * .05, (9, 6, 5)[lod], 2, r, 9, .12, .55); top = pts[-1]; crown = (top - UP * S * .5, S, S * .95); n = (34, 22, 12)[lod]
    for k in range(n):
        a = GA * k; t = k / n; el = 1.35 - 2.0 * t ** 1.1; g.spray(top + UP * .1, V((math.cos(a), math.sin(a), el)), S * r.uniform(.9, 1.08), r.choice((8, 9)), r.uniform(-.18, .18), r, crown, .5, k, .95, .55 + .25 * t, (.30, .34, .42)[lod], .45, (5, 4, 3)[lod])
    if lod == 0:
        for k in range(26): a = GA * k; p = top - UP * (.15 + .05 * k); g.limb([p, p + V((math.cos(a) * .34, math.sin(a) * .34, .22))], [.05, .03], 2, 3, None, 0, lambda p: .6)
    return g

def saguaro(seed, H, lod):
    r = random.Random(seed); g = G(); seg = (18, 10, 6)[lod]; rib = lambda i, a: 1 + (.10 * math.cos(a * 9) if lod == 0 else 0)
    def arm(pts, w): n = len(pts); g.limb(pts, [w * (.86 if i == 0 else 1.0 if i < n - 2 else .82 if i == n - 2 else .12) for i in range(n)], 3, seg, None, 0, lambda p: .8, 1.0, rib)
    arm([V((0, 0, z)) for z in (-.3, H * .3, H * .6, H * .85, H * .97, H)], H * .040)
    for k in range(r.choice((2, 3))):
        a = r.uniform(0, 6.3); z = H * r.uniform(.34, .55); d = V((math.cos(a), math.sin(a), 0)); L = H * r.uniform(.22, .40); o = H * .13; arm([V((0, 0, z)), d * o * .7 + UP * (z + .03 * H), d * o + UP * (z + .10 * H), d * o + UP * (z + L * .7), d * o + UP * (z + L * .95), d * o + UP * (z + L)], H * .030)
    return g

def agave(seed, S, n):
    r = random.Random(seed); g = G(); crown = (V((0, 0, -.3)), S, S)
    for k in range(n): a = GA * k; g.spray(V((0, 0, 0)), V((math.cos(a), math.sin(a), r.uniform(.35, 1.6))), S * r.uniform(.8, 1.1), 12, 0, r, crown, .05, k, .95, .12, .42, .4, 2)
    return g

P = []; blob = bytearray()
def add(id, kind, h, r, lods):
    L = []
    for g in lods: assert len(g.v) < 65536, id; v, i = pack(g); L.append(dict(off=len(blob), v=len(g.v), i=len(g.t) * 3)); blob.extend(v); blob.extend(i)
    P.append(dict(id=id, kind=kind, h=h, r=r, lods=L)); print(id, [(l['v'], l['i'] // 3) for l in L])
R3 = (0, 1, 2)
add('pine_a', 'tree', 15, 5.6, [pinea(1, 15, 5.4, l) for l in R3]); add('pine_b', 'tree', 12, 4.8, [pinea(5, 12, 4.6, l) for l in R3]); add('cypress', 'tree', 13, 1.5, [cypress(2, 13, 1.25, l) for l in R3]); add('olive', 'tree', 6, 3.2, [olive(3, 6, 2.9, l) for l in R3])
add('palm_a', 'tree', 13, 4.2, [palm(4, 9.5, 3.9, l) for l in R3]); add('palm_b', 'tree', 9.5, 4.0, [palm(6, 6, 3.7, l) for l in R3])
add('oak', 'tree', 16, 8.0, [broadleaf(11, 16, .17, 7.6, l, limbs=22, low=5) for l in R3]); add('poplar', 'tree', 24, 2.8, [broadleaf(12, 24, .10, 2.7, l, limbs=26) for l in R3]); add('birch', 'tree', 17, 3.6, [broadleaf(13, 17, .22, 3.4, l, limbs=18) for l in R3])
add('scrub_a', 'bush', 1.7, 1.6, [bush(21, 1.7, 1.5, l) for l in R3]); add('scrub_b', 'bush', 1.1, 1.3, [bush(22, 1.1, 1.2, l) for l in R3]); add('saguaro_a', 'tree', 6.4, 1.3, [saguaro(1, 6.2, l) for l in R3]); add('saguaro_b', 'tree', 4.8, 1.1, [saguaro(4, 4.6, l) for l in R3])
add('agave', 'low', .9, .9, [agave(1, .85, 13), agave(1, .9, 7)]); add('marram_a', 'low', .9, .6, [tuft(31, .95, 5, (12, 13), .22), tuft(31, 1.0, 2, (13,), .2)]); add('marram_b', 'low', .6, .5, [tuft(32, .62, 4, (13, 12), .25), tuft(32, .66, 2, (12,), .2)])
open(f'{OUT}/plants.binz', 'wb').write(__import__('gzip').compress(bytes(blob), 9, mtime=0)); json.dump(P, open(f'{OUT}/plants.json', 'w'), separators=(',', ':')); print('plants', len(blob) // 1024, 'KB')
