"""What grows by itself in the Keys (wild.py plants it; docs/biscayne/PROPS.md "Wild").  blender -b --python wilds.py -- [name ...]
  bush_ham_a..f  a piece of the edge of a hardwood hammock, 5 to 7 m wide: thin stems, one closed dark mass of leaves to the ground, dead twigs, a curtain of vine on two, a grey dead crown on one
  bush_man_a..c  5 m of red mangrove edge on its prop roots          plant_thatch_a/b  thatch palms          climb_vine_a  a vine over two metres of fence
  plant_tall_a..c uncut grass      plant_weed_a..c flat weeds, seedlings, creeping vine      plant_dead_a..c  a fallen limb, dry fronds, driftwood
All face +z (wild.py turns that side to the road). Leaves are our own sprays (shoot.py); in the heart of a mass they are dark (openness .1) and at its rim light, and their light looks outward,
so that against the sky it is one body and no confetti. Far level: a few large cards that make the outline."""
import sys, os, math; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import palms, shoot
from shrubs import sprig, smooth, tussock

LEAF = dict(grape=('grape_f',), gumbo=('gumbo_f',), ficus=('ficus_f',), oak=('oak_f', 'oak_g'), man=('hedge',))
FARLEAF = dict(grape='grape_n', gumbo='gumbo_n', ficus='ficus_n', oak='oak_n', man='ficus_n')
#: tints are squared by the material: these give leaves of sRGB #4F5B38 to #6E7547, never the fresh green of a lawn
TINT = dict(grape=V(.86, .84, .86), gumbo=V(.82, .80, .86), ficus=V(.90, .86, .90), oak=V(.90, .87, .90), man=V(.80, .82, .82))
YELLOW, BROWN = V(1.35, 1.10, .60), V(1.10, .82, .60)
GREY, PALE, COPPER, DEAD = V(.86, .83, .78), V(1.0, .96, .88), V(.84, .70, .58), V(.80, .78, .74)

def tube(m, path, r0, r1, col, lay=7, sides=6):
    """a stem or branch (lay: 7 smooth grey bark, 6 gumbo, 5 rough)"""
    if len(path) < 2: return
    m.lay = lay; l = m.lod; m.lod = 0; s = sides if l == 0 else 4 if l == 1 else 3
    m.tube(path, np.linspace(r0, r1, len(path)), s, False, w=(0, 0, 0, 0)); m.c[-1][:, :3] = col; m.lod = l; m.lay = 0
def bez(a, b, c, n=5): t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c

def twigs(m, rng, start, d, L, r, col, depth=2):
    """a dead or bare limb that forks"""
    d = unit(d); mid = start + d * L * .55 + rng.normal(0, L * .15, 3); end = start + d * L + rng.normal(0, L * .12, 3); tube(m, bez(start, mid, end, 4 if depth else 3), r, r * .45, col, sides=5 if r > .03 else 3)
    if depth:
        for i in range(2 if depth > 1 else 3):
            t = rng.uniform(.4, .95); p = bez(start, mid, end, 11)[int(t * 10)]; twigs(m, rng, p, d + rng.normal(0, .75, 3) + V(0, .2, 0), L * rng.uniform(.4, .65), r * .42, col, depth - 1)

class Mass:
    """a mass of leaves made of pads; knows how deep in it a point lies"""
    def __init__(s, pads): s.pads = pads   # (centre, radius, kind)
    def depth(s, p):
        """0 at the rim or outside .. 1 in the heart"""
        return max(float(np.clip(1.25 - np.linalg.norm((p - c) / (r, r * .9, r)) , 0, 1)) for c, r, _ in s.pads)

def finish(m, H, mass=None, low=.82, back=.12):
    """openness: darker at the foot, in the heart and behind; never black: by day the shaded foot is about a quarter as bright as the sunlit crown"""
    d = m.done(); P = d['p']; lay = np.round(d['c'][:, 3] * 255); y = smooth(-.1, H * .55, P[:, 1]); a = low + (1 - low) * y
    if mass is not None:
        deep = np.zeros(len(P))
        for c, r, _ in mass.pads: deep = np.maximum(deep, np.clip(1.3 - np.linalg.norm((P - c) / (r, r, r), axis=1), 0, 1))
        a = a * (1 - .27 * smooth(.05, .85, deep)) * (1 - back + back * smooth(-1.4, .6, P[:, 2]))
    a = np.where((lay >= 5) & (lay <= 7), np.maximum(a, .62), a)   # (bare wood in the shade is grey-brown, not charcoal)
    d['a'] = np.where(lay == 4, .95, np.clip(a, .46, 1))
    if mass is not None: d['f'] = d['f'][np.argsort(-np.floor(d['p'][d['f']].mean(1)[:, 2] / .9), kind='stable')]   # (the road's side is drawn first: what lies behind it is then not shaded at all)
    return d

def leaves(m, rng, mass, n, size, out_bias=V(0, .15, .5), stray=.06, small=1., full=False):
    """sprays on the outer side of every pad, most where the pad looks out, up and to the front"""
    tot = sum(r * r for _, r, _ in mass.pads)
    for c, r, kind in mass.pads:
        k = max(2, int(round(n * r * r / tot)))
        for i in range(k):
            y = 1 - 1.55 * ((i + rng.random()) / k); a = i * 2.39996 + rng.normal(0, .3); q = math.sqrt(max(0, 1 - y * y)); o = V(math.cos(a) * q, y, math.sin(a) * q)
            if not full and o[2] < -.35 and rng.random() < .8: o[2] *= -.6   # (a hammock's back is against the wood)
            z = size * rng.uniform(.75, 1.2); p = c + o * V(r, r * .9, r) * rng.uniform(.62, .98)
            d = unit(o * .75 + rng.normal(0, .55, 3) + V(0, -.18, 0)); nm = LEAF[kind][int(rng.integers(0, len(LEAF[kind])))]; u = rng.random()
            tint = TINT[kind] * rng.uniform(.82, 1.14) * (YELLOW if u < stray * .5 else BROWN if u < stray else 1)
            root = p - d * z * .55; root[1] = max(root[1], -.05); face = unit(o + out_bias + rng.normal(0, .45, 3))
            sprig(m, root, d, face, z * small, nm, tint, rng.random(), droop=.25 * rng.random(), lean=.72, light=unit(o + V(0, .35, .25)), sway=.28, flip=rng.random() < .5, rows=[3, 3, 2][min(m.lod, 2)])

def core(m, rng, mass, n=3, tint=V(.66, .68, .62), top=4, rows=3):
    """the dark inside: big dense clumps crossed in the middle of every pad, so no sky comes through low down, and the rim stays ragged (closed bodies showed as black blocks)"""
    N = len(mass.pads)
    for k, (c, r, kind) in enumerate(mass.pads):
        high = k >= N - top; size = r * (1.35 if high else 2.0)
        for i in range(max(1, n - 1) if high else n):
            a = i * math.pi / n + rng.normal(0, .25); o = V(math.sin(a), .12, math.cos(a)); d = unit(V(rng.normal(0, .3), 1, rng.normal(0, .18))); z = size * rng.uniform(.9, 1.12)
            sprig(m, c - d * z * .52 + V(rng.normal(0, .12), 0, -.12), d, o, z, FARLEAF[kind], tint * rng.uniform(.85, 1.12), rng.random(), lean=.45, light=unit(o * .6 + V(0, .6, .2)), sway=.12, rows=rows, flip=rng.random() < .5)

def far_cards(m, rng, mass, H, cards, rows=4):
    """the outline at a distance: a few large clumps turned to the front and the sides"""
    for i, (c, z, kind, turn) in enumerate(cards):
        o = V(math.sin(turn), .1, math.cos(turn)); d = unit(V(rng.normal(0, .12), 1, rng.normal(0, .1))); u = rng.random()
        sprig(m, c - d * z * .5, d, o, z, FARLEAF[kind], TINT[kind] * rng.uniform(.85, 1.08), rng.random(), lean=.55, light=unit(o + V(0, .6, 0)), sway=.2, rows=rows, flip=u < .5)

def hammock(name, seed, H, W, kinds, vine=False, deadtop=False, openfoot=False):
    """the pads stand in three rows: a skirt on the ground, the middle, a ragged top. openfoot: the lowest 0.8 m is bare, stems and litter show under it"""
    rng = np.random.default_rng(seed); pads = []
    top = lambda x: H * (.72 + .22 * math.sin(x * 1.7 + seed) + .10 * math.sin(x * 4.1 + seed * 2.3)) * (1 - .22 * (2 * x / W) ** 4)
    for i in range(5):
        x = -W / 2 + (i + .5) * W / 5 + rng.normal(0, .18); y_ = rng.uniform(.62, .95); z_ = rng.uniform(.0, .55); r = rng.uniform(.78, .98)
        if openfoot: r *= .74; y_ = .86 + r + rng.uniform(0, .25)
        pads.append((V(x, y_, z_), r, kinds[int(rng.integers(0, len(kinds)))]))
    for i in range(4): x = -W / 2 + (i + .5) * W / 4 + rng.normal(0, .25); h = top(x); pads.append((V(x, h * rng.uniform(.42, .56), rng.uniform(-.25, .45)), rng.uniform(1.0, 1.35) * (H / 6) ** .5, kinds[int(rng.integers(0, len(kinds)))]))
    for i in range(4):
        x = -W / 2 + (i + .5) * W / 4 + rng.normal(0, .3); h = top(x); r = rng.uniform(.75, 1.15) * (H / 6) ** .5; pads.append((V(x, h - r * .8, rng.uniform(-.5, .3)), r, kinds[int(rng.integers(0, len(kinds)))]))
    mass = Mass(pads); Htop = max(c[1] + r for c, r, _ in pads)
    stems = []
    for i in range(int(rng.integers(9, 13))):   # (many thin crooked stems, mostly upright, grey-brown in the shade: thick pale slanting ones read as thrown lumber)
        x = -W / 2 + rng.uniform(.4, W - .4); a = V(x, -.15, rng.uniform(-.2, .9)); c = V(x + rng.normal(0, .40), top(x) * rng.uniform(.55, .80), rng.uniform(-.7, .3)); b = (a + c) / 2 + rng.normal(0, .34, 3) * V(1, .3, 1); r = rng.uniform(.020, .048) * (2.1 if i == 0 else 1)
        stems.append((bez(a, b, c, 6), r, COPPER * .85 if (i == 1 and 'gumbo' in kinds) else GREY * rng.uniform(.60, .96), 6 if i == 1 and 'gumbo' in kinds else 7))
    if openfoot:   # (more stems where they are seen, some right at the front)
        for i in range(7):
            x = -W / 2 + (i + .5) * (W - .6) / 7 + .3 + rng.normal(0, .25); a = V(x, -.15, rng.uniform(.2, 1.0)); c = V(x + rng.normal(0, .5), rng.uniform(1.6, 2.6), rng.uniform(-.1, .6)); b = (a + c) / 2 + rng.normal(0, .28, 3) * V(1, .3, 1)
            stems.append((bez(a, b, c, 6), rng.uniform(.022, .042), GREY * rng.uniform(.62, .98), 7))
    # every crown at the top is carried by its own trunk from the ground, at every distance: without it a tall one hung in the air over the lower leaves
    r2 = np.random.default_rng(seed + 700); trunks = []
    for c, r, _ in pads[9:]:
        a = V(c[0] + r2.normal(0, .30), -.15, r2.uniform(-.45, .25)); e = c + V(0, r * .35, -.10); b = (a + e) / 2 + r2.normal(0, .26, 3) * V(1, .3, 1); trunks.append((bez(a, b, e, 7), r2.uniform(.045, .075), GREY * r2.uniform(.62, .92)))
    if deadtop: a = V(W * .12 + .15, -.15, -.15); e = V(W * .12, H * .62, -.1); trunks.append((bez(a, (a + e) / 2 + V(.14, 0, .05), e, 7), .125, DEAD * .95))
    lift = .95 if openfoot else 0
    cards = [(c * V(1.0, 1, 1) + V(0, 0, .25), r * 2.45, k, rng.normal(0, .55)) for c, r, k in pads[5:]] + [(V(-W * .28, .95 + lift, .5), 2.1, kinds[0], -.3), (V(W * .24, .9 + lift, .55), 2.2, kinds[-1], .25)]
    lv = []
    for lod in (0, 1, 2):
        rng = np.random.default_rng(seed + 100); m = Mesh(lod)
        for k, (path, r, col) in enumerate(trunks): dry = deadtop and k == len(trunks) - 1; tube(m, path[::[1, 2, 3][lod]], r, r * (.78 if dry else .45), col, 5 if dry else 7, 7)
        if lod < 2:
            core(m, rng, mass, n=3 if lod == 0 else 2)
            for k, (path, r, col, lay) in enumerate(stems):
                if lod and k > 4 and not (openfoot and k >= len(stems) - 5): continue
                tube(m, path, r, r * .45, col, lay, 7 if r > .06 else 4)
                if lod == 0:
                    for j in range(2): p = path[2 + j * 2]; tube(m, bez(p, p + rng.normal(0, .5, 3) + V(0, .5, 0), p + rng.normal(0, .8, 3) + V(0, 1.0, .2), 4), r * .35, r * .15, col, lay, 4)
            for i in range(9 if lod == 0 else 3):   # dead twigs poke out of the front
                c, r, _ = pads[int(rng.integers(0, len(pads)))]; o = unit(rng.normal(0, 1, 3) * V(1, .6, .4) + V(0, .1, .9)); p = c + o * r * .55
                twigs(m, rng, p, o + V(0, rng.uniform(-.7, .9), 0), r * rng.uniform(.55, .95), .010, DEAD * rng.uniform(.55, .85), 1 if lod == 0 else 0)
            leaves(m, rng, mass, 205 if lod == 0 else 80, .86 if lod == 0 else 1.30)
            for c, r, kind in pads[9:]:   # young shoots stand out of the crown: no two tops the same round
                for j in range(int(rng.integers(1, 5)) if lod == 0 else 1):
                    d = unit(V(rng.normal(0, .38), 1, rng.normal(0, .3))); o = unit(V(rng.normal(0, .5), .2, 1)); z = rng.uniform(.62, 1.15) * (1 if lod == 0 else 1.35)
                    sprig(m, c + V(rng.normal(0, r * .45), r * rng.uniform(.5, .8), rng.normal(0, r * .3)), d, o, z, LEAF[kind][int(rng.integers(0, len(LEAF[kind])))], TINT[kind] * rng.uniform(.9, 1.12), rng.random(), lean=.6, light=unit(o + V(0, .8, .2)), sway=.42, flip=rng.random() < .5, rows=2 if lod else 3)
            if vine:
                for j in range(8 if lod == 0 else 4):   # (strands that wander and branch, small leaves of many turns: no hanging columns)
                    x = rng.uniform(-W * .44, W * .44); y = top(x) * rng.uniform(.55, .85); z = rng.uniform(.75, 1.1); tint = V(.78, .80, .70) * rng.uniform(.80, 1.12) * (YELLOW if rng.random() < .08 else 1); drift = rng.normal(0, .16)
                    while y > rng.uniform(1.0 if openfoot else .3, 1.9):
                        s = rng.uniform(.24, .46) * (1 if lod == 0 else 1.6); x += drift + rng.normal(0, .10); o = unit(V(rng.normal(0, .8), .25, 1))
                        sprig(m, V(x, y, z + rng.normal(0, .14)), V(rng.normal(0, .7), -1, rng.normal(0, .2)), o, s, 'ficus_f', tint, rng.random(), droop=.3, lean=.7, light=V(0, .5, .85), sway=.5, rows=2 if lod else 3); y -= s * rng.uniform(.45, .80)
            if deadtop:
                base = V(W * .12, H * .62, -.1)
                for i in range(3): twigs(m, rng, base + V(i * .05 - .05, -.12, 0), V(-.5 + i * .5, 1.0, .15), H * rng.uniform(.34, .46), .075, DEAD * 1.06, 2 if lod == 0 else 1)
        else:
            core(m, rng, mass, n=2, tint=V(.70, .73, .66), rows=2)   # (crossed clumps to the ground: a closed body showed as a black block from the air and from afar)
            far_cards(m, rng, mass, H, cards[4:8], rows=2)
            for c, r, k in pads[5:]:   # lids: from above a crown is closed too
                a = rng.random() * 6.283; d = V(math.cos(a), .10, math.sin(a)); z = r * 2.75
                sprig(m, c + V(0, r * .45, 0) - d * z * .5, d, V(0, 1, .2), z, FARLEAF[k], TINT[k] * rng.uniform(.80, 1.0), rng.random(), lean=.3, light=unit(V(0, 1, .3)), sway=.15, rows=2, flip=rng.random() < .5)
            if deadtop: twigs(m, rng, V(W * .12, H * .62, -.1), V(-.2, 1, .1), H * .42, .09, DEAD, 1)
        lv.append(finish(m, Htop, mass if lod < 2 else None, .82))
    save(name, lv, dict(kind='plant', wide=W))

def mangrove(name, seed, H, W=5.):
    """leaf mass from half a metre up, under it the arching roots; the roots reach below the ground, into the water"""
    rng = np.random.default_rng(seed); pads = []
    for i in range(4): x = -W / 2 + (i + .5) * W / 4 + rng.normal(0, .15); pads.append((V(x, rng.uniform(1.15, 1.45), rng.uniform(-.1, .4)), rng.uniform(.72, .95), 'man'))
    for i in range(4): x = -W / 2 + (i + .5) * W / 4 + rng.normal(0, .3); r = rng.uniform(.6, .9); pads.append((V(x, max(1.6, H * rng.uniform(.72, 1.0) - r), rng.uniform(-.45, .25)), r, 'man'))
    mass = Mass(pads); Htop = max(c[1] + r for c, r, _ in pads)
    lv = []
    for lod in (0, 1, 2):
        rng = np.random.default_rng(seed + 100); m = Mesh(lod)
        stems = [V(-W * .3 + i * W * .2, rng.uniform(.8, 1.3), rng.uniform(-.2, .2)) for i in range(4)]
        for k, s in enumerate(stems):
            if lod < 2: tube(m, bez(s, s + V(rng.normal(0, .3), .7, 0), s + V(rng.normal(0, .6), 1.5, rng.normal(0, .3)), 5), .06, .025, V(.80, .68, .55))
            for i in range([7, 4, 3][lod]):   # prop roots: out, up a little, and down into the mud
                a = i * 2.39996 + k + rng.normal(0, .3); o = V(math.cos(a), 0, math.sin(a) * .8); R = rng.uniform(.45, 1.15); y = rng.uniform(.35, 1.0) * s[1]; p0 = V(s[0], y, s[2]); p2 = V(s[0], -.45, s[2]) + o * R; p1 = p0 + o * R * .75 + V(0, .22, 0)
                tube(m, bez(p0, p1, p2, [7, 4, 3][lod]), .030 if lod < 2 else .045, .016 if lod < 2 else .03, V(.76, .62, .50) * rng.uniform(.8, 1.15), sides=5)
        if lod < 2:
            core(m, rng, mass, 3 if lod == 0 else 2, V(.60, .66, .58), 0); leaves(m, rng, mass, 190 if lod == 0 else 76, .70 if lod == 0 else 1.05, stray=.07, full=True, out_bias=V(0, .25, 0))
        else:
            far_cards(m, rng, mass, H, [(c + V(0, .05, .2), r * 2.4, 'man', rng.normal(0, .5)) for c, r, _ in pads])
        lv.append(finish(m, Htop, mass if lod < 2 else None, .66, 0.))
    save(name, lv, dict(kind='plant', wide=W))

def fanquad(m, rng, at, az, el, size, look, tint):
    """a whole fan as one bent square of its picture (the far level)"""
    x0, y0, x1, y1 = palms.CARD[look]; d = V(math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)); side = unit(np.cross(d, V(0, 1, 0))); up = unit(np.cross(side, d)); g = np.linspace(-.5, .5, 3); q = np.linspace(0, 1, 3)
    P = np.array([[at + d * size * b + side * size * a - V(0, 1, 0) * size * .35 * b * b + up * .02 for b in q] for a in g]); T = np.array([[((x0 + 8 + (a + .5) * (x1 - x0 - 16)) / 2048, (y1 - 8 - b * (y1 - y0 - 16)) / 2048) for b in q] for a in g])
    m.lay = 10; m.grid(P, T, w=np.zeros((3, 3, 4)), col=np.broadcast_to(tint, (3, 3, 3)), N=np.broadcast_to(unit(up + d * .4 + V(0, .4, 0)), (3, 3, 3))); m.lay = 0   # (10: the palms' picture, cut out along its leaves; on 0 the square stays whole)

def thatch(name, seed, H):
    """Thrinax: a thin grey trunk, a round head of stiff fans, a few dead ones hanging"""
    lv = []; small = H < 2.4; n, dead, k = (9, 2, .42) if small else (11, 2, .55); top = V(.05 * H, H - (.55 if small else .75), 0)
    for lod in (0, 1, 2):
        m = Mesh(lod); way = bez(V(0, -.2, 0), V(-.04, top[1] * .5, .03), top + V(0, .1, 0), 6 if lod < 2 else 4); r = np.linspace(.07 if small else .085, .055, len(way))
        w = np.zeros((len(way), 4)); w[:, 0] = np.clip(way[:, 1] / top[1], 0, 1); m.lay = 4; l = m.lod; m.lod = 0; m.tube(way, r, [9, 6, 4][lod], False, w=w); m.c[-1][:, :3] = V(.94, .91, .86); m.lod = l; m.lay = 0   # (w: the head is moved with the stem's top, by the wind and by each plant's own height; a stem without it stood apart from its leaves)
        cnt = [n, n + 1, 6][lod]
        for i in range(cnt):
            rr = np.random.default_rng(seed * 131 + i); a = (i + .5) / cnt; az = i * 2.39996 + rr.normal(0, .15); at = top + V(math.cos(az) * .07, .16 - .32 * a, math.sin(az) * .07); el = math.radians(78 - 112 * a)
            if lod < 2: m.lod = [1, 2][lod]; palms.fan(m, rr, at, az, el, math.radians(22 + 30 * a), k=k * rr.uniform(.85, 1.1), tint=V(.84, .86, .80)); m.lod = lod
            else: fanquad(m, rr, at, az, el * .8, k * 2.2, 'fan', V(.88, .88, .82))
        for i in range(dead if lod < 2 else 1):
            rr = np.random.default_rng(seed * 77 + i); az = rr.random() * 6.28; at = top + V(math.cos(az) * .08, -.2 - .06 * i, math.sin(az) * .08)
            if lod < 2: m.lod = [1, 2][lod]; palms.fan(m, rr, at, az, math.radians(-58 - 14 * rr.random()), math.radians(20), k=k * .82, look='dead', tint=V(.94, .90, .84)); m.lod = lod
            else: fanquad(m, rr, at, az, -1.1, k * 1.7, 'fandead', V(.92, .88, .82))
        d = m.done(); d['a'] = np.clip(.45 + .55 * smooth(top[1] - .5, top[1] + .5, d['p'][:, 1]), 0, 1); bark = np.round(d['c'][:, 3] * 255) == 4; d['a'] = np.where(bark, .95 - .3 * smooth(top[1] - .5, top[1], d['p'][:, 1]), d['a']); lv.append(d)
    save(name, lv, dict(kind='plant'))

def tall(name, seed, H):
    """a clump nobody cuts: green at the foot, straw above, some stalks with their seed"""
    lv = []
    for lod in (0, 1, 2):
        m = Mesh(lod); rng = np.random.default_rng(seed)
        for i in range([21, 11, 6][lod]):
            a = i * 2.39996 + rng.normal(0, .3); q = ((i + .5) / [21, 11, 6][lod]) ** .6; o = V(math.cos(a), 0, math.sin(a)); straw = i % 3 != 0
            z = H * rng.uniform(.62, 1.12) * (1.0 if straw else .7) * [1, 1.08, 1.18][lod]
            sprig(m, o * q * .17 + V(0, -.03, 0), V(0, 1, 0) + o * .55 * q, unit(o + V(0, .2, 0) + rng.normal(0, .3, 3)), z, 'seaoats' if straw else 'grass', V(.63, .64, .68) * rng.uniform(.85, 1.12) if straw else V(.92, .86, .72) * rng.uniform(.85, 1.1), rng.random(), droop=.55 * (.3 + q), lean=.6, sway=.8, pinch=.34, light=unit(o * .5 + V(0, 1, 0)), flip=rng.random() < .5, rows=[4, 3, 2][lod])
        d = m.done(); d['a'] = np.clip(.45 + .55 * smooth(0, H * .7, d['p'][:, 1]), 0, 1); lv.append(d)
    save(name, lv, dict(kind='plant'))

def weed(name, seed, kind, card, tint, H):
    """rosettes pressed to the ground, a seedling or two, runners"""
    lv = []
    for lod in (0, 1, 2):
        m = Mesh(lod); rng = np.random.default_rng(seed)
        spots = [V(rng.normal(0, .26), 0, rng.normal(0, .22)) for _ in range(5)]
        for k, p in enumerate(spots[:[5, 3, 2][lod]]):
            for i in range([3, 2, 1][lod]):
                a = i * 2.2 + k + rng.normal(0, .4); o = V(math.cos(a), 0, math.sin(a)); z = rng.uniform(.18, .34) * [1, 1.25, 1.8][lod]
                sprig(m, p + V(0, .012 + .02 * rng.random(), 0), o + V(0, .16, 0), V(0, 1, 0), z, card, tint * rng.uniform(.82, 1.12), rng.random(), lean=.8, light=V(0, 1, 0), sway=.1, rows=[3, 2, 2][lod], flip=rng.random() < .5)
        if lod < 2:
            for i in range([2, 1][lod]):
                a = rng.random() * 6.28; P = [V(0, .015, 0)]
                for j in range(4): a += rng.normal(0, .5); P.append(P[-1] + V(math.cos(a) * .13, rng.normal(0, .004), math.sin(a) * .13))
                m.lay = 7; l = m.lod; m.lod = 0; m.tube(np.array(P), .006, 3, False, w=(0, 0, 0, 0)); m.c[-1][:, :3] = V(.80, .66, .46); m.lod = l; m.lay = 0
            for i in range(2 - lod): p = spots[i] * .7; sprig(m, p, V(rng.normal(0, .25), 1, rng.normal(0, .25)), V(rng.normal(), .2, 1), H * rng.uniform(.8, 1.2), card, tint * 1.05, rng.random(), lean=.6, sway=.5, rows=3)
        d = m.done(); d['a'] = np.clip(.55 + 2.0 * d['p'][:, 1], 0, 1); lv.append(d)
    save(name, lv, dict(kind='plant'))

def dead(name, seed, what):
    lv = []
    for lod in (0, 1, 2):
        m = Mesh(lod); rng = np.random.default_rng(seed)
        if what == 'limb':
            tube(m, np.array([V(-1.1, .05, .1), V(-.5, .10, -.05), V(.1, .07, .02), V(.7, .13, -.1), V(1.15, .05, .05)][::1 if lod == 0 else 2]), .065, .028, V(.66, .62, .56), 5, 7)
            for i in range([7, 4, 1][lod]): p = V(-.9 + i * .28, .09, .02); twigs(m, rng, p, V(rng.normal(0, .6), rng.uniform(.1, .7), rng.choice([-1, 1])), rng.uniform(.25, .65), .022, V(.62, .58, .52), 1 if lod == 0 else 0)
        elif what == 'frond':
            for i in range([3, 2, 1][lod]):
                m.lod = [1 if i < 2 else 3, 3, 3][lod]; palms.fan(m, rng, V(rng.normal(0, .25), .07 + .03 * i, rng.normal(0, .2)), i * 2.1 + .4, math.radians(rng.uniform(1, 7)), math.radians(9), k=rng.uniform(.34, .46), look='dead', tint=V(.96, .90, .80) * rng.uniform(.85, 1.1), droop=.1) if m.lod < 3 else fanquad(m, rng, V(rng.normal(0, .25), .06 + .03 * i, rng.normal(0, .2)), i * 2.1 + .4, math.radians(4), rng.uniform(.62, .85), 'fandead', V(.96, .90, .80) * rng.uniform(.85, 1.1)); m.lod = lod
        else:   # driftwood and boards' ends, bleached
            for i in range([6, 4, 2][lod]):
                a = rng.random() * 6.28; o = V(math.cos(a), 0, math.sin(a)); c = V(rng.normal(0, .35), .045 + .02 * (i % 3), rng.normal(0, .3)); L = rng.uniform(.25, .8)
                tube(m, bez(c - o * L / 2, c + V(rng.normal(0, .1), .05, rng.normal(0, .1)), c + o * L / 2, 4 if lod == 0 else 3), rng.uniform(.028, .065), rng.uniform(.018, .04), V(.92, .88, .82) * rng.uniform(.75, 1.08), 5, 6)
        d = m.done(); d['a'] = np.clip(.5 + 3.0 * d['p'][:, 1], 0, 1); d['w'][:, 1] = 0; lv.append(d)   # (it lies: no wind)
    save(name, lv, dict(kind='plant'))

def climb(name, seed):
    """a vine that has taken two metres of fence: leaves on both sides, sagging over the top"""
    lv = []
    for lod in (0, 1, 2):
        m = Mesh(lod); rng = np.random.default_rng(seed)
        for i in range([66, 26, 9][lod]):
            s = -1 if i % 2 else 1; x = ((i * .618034) % 1 - .5) * 1.9; y = rng.uniform(.1, 1.22) ** .8 * (1 - .18 * math.sin(x * 3 + seed) ** 2); z = rng.uniform(.34, .55) * [1, 1.35, 2.1][lod]; d = unit(V(rng.normal(0, .8), rng.uniform(-.8, .5), s * .25)); face = V(rng.normal(0, .3), .35, s)
            sprig(m, V(x, y, s * .06) - d * z * .35, d, face, z, 'ficus_f' if i % 3 else 'gumbo_f', V(.90, .88, .80) * rng.uniform(.82, 1.14) * (BROWN if rng.random() < .05 else 1), rng.random(), droop=.3, lean=.7, light=unit(V(0, .5, s)), sway=.2, rows=[3, 2, 2][lod], flip=rng.random() < .5)
        for i in range(3 if lod == 0 else 0): tube(m, bez(V(-.8 + i * .7, -.05, 0), V(-.5 + i * .5, .6, .04), V(-.6 + i * .6 + rng.normal(0, .3), 1.15, 0), 6), .012, .006, V(.72, .60, .46), 7, 4)
        d = m.done(); d['a'] = np.clip(.35 + .65 * smooth(0, 1.1, d['p'][:, 1]), 0, 1); lv.append(d)
    save(name, lv, dict(kind='plant', len=2))

HAM = dict(a=(1, 5.2, 6.0, ('grape', 'gumbo'), {}), b=(2, 6.0, 5.5, ('gumbo', 'ficus'), {}), c=(3, 6.8, 6.5, ('oak', 'gumbo', 'grape'), dict(vine=True)),
           d=(4, 7.4, 6.0, ('gumbo', 'oak'), {}), e=(5, 5.6, 6.8, ('ficus', 'grape'), dict(vine=True, openfoot=True)), f=(6, 6.4, 5.6, ('oak', 'ficus'), dict(deadtop=True)))

if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; want = lambda n: not only or any(n.startswith(o) for o in only)
    for k, (seed, H, W, kinds, kw) in HAM.items():
        if want('bush_ham_' + k): hammock('bush_ham_' + k, seed * 17, H, W, kinds, **kw)
    for k, seed, H in (('a', 5, 2.8), ('b', 8, 3.5), ('c', 13, 3.9)):
        if want('bush_man_' + k): mangrove('bush_man_' + k, seed * 7, H)
    if want('plant_thatch_a'): thatch('plant_thatch_a', 3, 1.6)
    if want('plant_thatch_b'): thatch('plant_thatch_b', 9, 3.5)
    for k, seed, H in (('a', 2, .55), ('b', 7, .72), ('c', 11, .9)):
        if want('plant_tall_' + k): tall('plant_tall_' + k, seed, H)
    if want('plant_weed_a'): weed('plant_weed_a', 4, 'broad', 'hedge', V(1.45, 1.32, 1.02), .22)
    if want('plant_weed_b'): weed('plant_weed_b', 9, 'fine', 'ficus_f', V(1.55, 1.38, 1.0), .30)
    if want('plant_weed_c'): weed('plant_weed_c', 15, 'round', 'grape_f', V(1.40, 1.28, 1.0), .20)
    if want('plant_dead_a'): dead('plant_dead_a', 3, 'limb')
    if want('plant_dead_b'): dead('plant_dead_b', 6, 'frond')
    if want('plant_dead_c'): dead('plant_dead_c', 12, 'drift')
    if want('climb_vine_a'): climb('climb_vine_a', 5)
