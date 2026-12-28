"""What the life of the streets is played with: bicycles, strollers, brooms, a guitar, a domino table, food trucks, a street works site ...
blender -b --python tools/biscayne/blender/life/stage.py -- [name ...] [--look --shoot out.png] (--look: only draws what is there; built and drawn in one go Blender falls over its fonts)   ->  assets-src/biscayne/life/stage/<name>.npz ; pack: tools/biscayne/life/stage_pack.py"""
import bpy, sys, os, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from kit import Kit, PI
from mathutils import Matrix, Euler, Vector
ROOT = os.path.abspath(HERE + '/../../../..'); OUT = ROOT + '/assets-src/biscayne/life/stage/'; F = ROOT + '/assets-src/biscayne/buildings/fonts/'; os.makedirs(OUT, exist_ok=True); MODELS = {}
RUB, STEEL, BLACK, WHITE, ALU, WOOD = 0x1b1b1c, 0x9a9da0, 0x202124, 0xeceae4, 0xc3c6c8, 0xa87848
def model(f): MODELS[f.__name__] = f; return f
rnd = np.random.default_rng(7)
def face(x, y, z, way):
    """a picture plane whose letters look towards 'way' (+x, -x, +z, -z)"""
    r = {'+z': 0, '-z': PI, '+x': PI / 2, '-x': -PI / 2}[way]; return Matrix.Translation((x, y, z)) @ Matrix.Rotation(r, 4, 'Y')

def wheel(k, c, R, part, r=.019, spokes=14, rim=ALU):
    h = (c[1], c[2], 0, 0); k.set(RUB, 215, 0, part, h); k.ring(c, R - r, r, 32, 8, flat=.9); k.set(rim, 70, 0, part, h); k.ring(c, R - r * 2.5, .010, 32, 4); k.set(STEEL, 70, 0, part, h); k.cyl((c[0] - .045, c[1], c[2]), (c[0] + .045, c[1], c[2]), .022, n=8)
    if k.l == 0:
        for i in range(spokes): a = i / spokes * 2 * PI; k.tube([(c[0] + (.03 if i % 2 else -.03), c[1] + .02 * math.cos(a), c[2] + .02 * math.sin(a)), (c[0], c[1] + (R - .05) * math.cos(a + .12), c[2] + (R - .05) * math.sin(a + .12))], .0016, 3)
@model
def bike(k):
    """a city hire bicycle: crank axle at z 0, its owner's colour on the frame"""
    R = .335; fz, bz = .625, -.455; wheel(k, (0, R, fz), R, 7); wheel(k, (0, R, bz), R, 8)
    k.set(0xe8e8e8, 70, 255); k.tube([(0, .80, .445), (0, .50, .28), (0, .30, .03)], [.028, .032, .030], 10); k.tube([(0, .29, 0), (0, .60, -.10)], .022, 10); k.tube([(0, .905, .43), (0, .78, .462)], .026, 10)
    for x in (-1, 1): k.tube([(x * .045, .30, -.02), (x * .062, .33, bz)], .011, 6); k.tube([(x * .03, .60, -.11), (x * .062, .345, bz)], .009, 6); k.tube([(x * .05, .74, .475), (x * .055, .335, fz)], .013, 7)
    k.set(0xe8e8e8, 80, 255); k.ring((0, R, fz), R + .028, .004, 26, 4, arc=(-1.15, 1.2), flat=9); k.ring((0, R, bz), R + .028, .004, 26, 4, arc=(-1.9, 1.0), flat=9)       # mudguards
    k.set(STEEL, 60); k.cyl((0, .60, -.10), (0, .86, -.185), .0125, n=8); k.set(BLACK, 190); k.slab([(-.02, -.13), (.02, -.13), (.035, 0), (.095, .10), (.08, .14), (-.08, .14), (-.095, .10), (-.035, 0)], .05, M=Matrix.Translation((0, .895, -.205)) @ Matrix.Rotation(-PI / 2, 4, 'X') @ Matrix.Rotation(PI, 4, 'Z') @ Matrix.Rotation(PI, 4, 'Z'), bevel=.018)
    k.set(0x34363a, 110); k.tube([(0, .90, .43), (0, 1.0, .46)], .016, 8); k.tube([(.31, 1.055, .335), (.24, 1.06, .42), (.08, 1.01, .47), (-.08, 1.01, .47), (-.24, 1.06, .42), (-.31, 1.055, .335)], .0115, 8); k.set(BLACK, 210); [k.tube([(x * .315, 1.055, .325), (x * .262, 1.059, .40)], .0165, 8) for x in (-1, 1)]
    # basket before the bars, lamps, bell, chain guard, lock
    k.set(0x2a2c30, 130); k.box((0, .985, .60), (.36, .015, .24)); [k.box((x * .18, 1.06, .60), (.012, .15, .24)) for x in (-1, 1)]; k.box((0, 1.06, .72), (.36, .15, .012)); k.box((0, 1.04, .485), (.36, .11, .012)); k.set(0xfff6df, 60, glow=255); k.box((0, .93, .725), (.05, .035, .02)); k.set(0xe01818, 60, glow=200); k.box((0, .62, -.80), (.045, .03, .015)); k.set(0xe8e8e8, 80, 255)
    k.slab([(-.02, -.02), (.10, .06), (.10, .09), (-.44, .10), (-.46, .04), (-.42, -.01)], .03, M=Matrix.Translation((-.055, .29, 0)) @ Matrix.Rotation(-PI / 2, 4, 'Y') if False else Matrix.Translation((-.06, .29, 0)) @ Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))), bevel=.01)
    H = (.29, 0, 0, 0); k.set(STEEL, 60, 0, 10, H); k.cyl((-.075, .29, 0), (.075, .29, 0), .018, n=8); k.tube([(.075, .29, 0), (.085, .455, 0)], .011, 6); k.tube([(-.075, .29, 0), (-.085, .125, 0)], .011, 6); k.cyl((-.048, .29, 0), (-.054, .29, 0), .085, n=20)
    k.set(BLACK, 200, 0, 11, (.29, 0, .165, 0)); k.box((.135, .455, 0), (.09, .022, .085)); k.set(BLACK, 200, 0, 11, (.29, 0, -.165, 0)); k.box((-.135, .125, 0), (.09, .022, .085))
@model
def stroller(k):
    """whoever pushes it stands at z 0"""
    k.set(0x2c2e33, 90); [k.tube([(x * .24, 1.0, .40), (x * .245, .78, .62), (x * .24, .30, 1.10)], .012, 8) for x in (-1, 1)]; [k.tube([(x * .245, .62, .78), (x * .25, .16, .60)], .012, 8) for x in (-1, 1)]; k.set(BLACK, 210); k.tube([(.24, 1.0, .40), (.20, 1.03, .385), (-.20, 1.03, .385), (-.24, 1.0, .40)], .017, 8)
    for x in (-1, 1): k.set(RUB, 210, 0, 8, (.13, .60, 0, 0)); k.ring((x * .27, .13, .60), .115, .017, 22, 7); k.set(0x8a8d90, 80, 0, 8, (.13, .60, 0, 0)); k.ring((x * .27, .13, .60), .10, .006, 16, 4); [k.tube([(x * .27, .13, .60), (x * .27, .13 + .10 * math.cos(a), .60 + .10 * math.sin(a))], .006, 4) for a in np.arange(5) * 1.2566]; k.set(RUB, 210, 0, 7, (.09, 1.13, 0, 0)); k.ring((x * .20, .09, 1.13), .072, .018, 18, 7); k.set(0x8a8d90, 80, 0, 7, (.09, 1.13, 0, 0)); k.cyl((x * .20 - .015, .09, 1.13), (x * .20 + .015, .09, 1.13), .06, n=10); k.set(0x2c2e33, 90); k.tube([(x * .20, .15, 1.13), (x * .23, .32, 1.09)], .012, 6)
    # the seat, a bundle in it, the hood, the net below
    k.set(0x3a3d44, 225); a = np.linspace(-1, 1, 7); k.sheet([[(x * .20, y + .03 * x * x, z) for x in a] for y, z in ((.98, .60), (.74, .70), (.56, .80), (.52, .98), (.46, 1.12))]); k.set(0xe8e2d4, 235); k.ball((0, .63, .88), .16, 10, (1, .55, 1.25)); k.set(0xc98f72, 150); k.ball((.01, .775, .735), .074, 10); k.set(0xeef0f0, 220); k.ball((.01, .795, .722), .078, 9, (1, .85, 1)); k.set(0x3a3d44, 225)
    k.set(0xe0e0e0, 220, 255); k.sheet([[(x * (.235 - .015 * abs(math.sin(t))), .74 + .30 * math.sin(t) * (1 - .16 * x * x), .78 - .27 * math.cos(t)) for x in a] for t in np.linspace(.42, 2.25, 8)]); [k.sheet([[(x * (.20 + .035 * q), .74 + .30 * math.sin(t) * (1 - .16) * q + .02, .78 - .27 * math.cos(t) * q) for q in (0.05, 1)] for t in np.linspace(.42, 2.25, 6)]) for x in (-1, 1)]
    k.set(0x3a3d44, 225); k.sheet([[(x * .21, y + .02 * x * x, z) for x in a] for y, z in ((.36, .60), (.24, .64), (.22, .95), (.30, 1.05))]); k.set(0xdfe3e6, 60); k.cyl((.27, .80, .55), (.27, .98, .53), .032, n=10); k.set(0x4a7fae, 200); k.box((-.10, .32, .80), (.18, .14, .20), .03)
@model
def suitcase(k):
    """rolls behind him on two wheels, leaning: he is at z .55, the grip at .72"""
    k.at(0, .035, 0, rx=.62); k.set(0xe0e0e0, 90, 255); k.box((0, .33, 0), (.40, .56, .22), .035); k.set(0x26282b, 130); [k.box((x, .33, 0), (.012, .565, .226), .004, fine=True) for x in (-.13, 0, .13)]; k.set(STEEL, 60); [k.tube([(x, .60, -.09), (x, 1.02, -.09)], .008, 5) for x in (-.10, .10)]; k.set(BLACK, 190); k.box((0, 1.03, -.09), (.24, .03, .035)); k.home(); k.set(RUB, 200, 0, 8, (.035, 0, 0, 0)); [k.cyl((x - .015, .035, 0), (x + .015, .035, 0), .035, n=12) for x in (-.16, .16)]
@model
def broom(k):
    """along +y from the floor to the end of the stick, bristles below"""
    k.set(0xb98a55, 130); k.cyl((0, .10, 0), (0, 1.40, 0), .0125, n=8); k.set(0xc02a22, 110); k.box((0, .095, 0), (.46, .045, .065), .012); k.set(0x2f3338, 235); k.box((0, .04, 0), (.45, .075, .055), .004); k.set(0x555a60, 235); [k.box((x, .03, .0), (.02, .06, .066), 0, fine=True) for x in np.linspace(-.21, .21, 9)]
@model
def rake(k): k.set(ALU, 80); k.cyl((0, .05, 0), (0, 1.55, 0), .0135, n=8); k.box((0, .05, 0), (.80, .10, .012), .003); k.set(0x26282b, 160); [k.box((x, .01, 0), (.025, .03, .02), 0, fine=True) for x in np.linspace(-.38, .38, 18)]
@model
def blowtube(k):
    """from the nozzle (0) to the hand (1.18)"""
    k.set(0x202225, 130); k.cyl((0, 0, 0), (0, .32, 0), .036, .042, n=12, caps=False); k.cyl((0, .32, 0), (0, .95, 0), .042, .048, n=12); k.set(0xe8792a, 110); k.cyl((0, .33, 0), (0, .37, 0), .050, n=12); k.set(0x202225, 170); k.tube([(0, .95, 0), (0, 1.10, -.02), (.02, 1.26, -.16), (.10, 1.32, -.34)], .043, 10); k.tube([(0, 1.02, .04), (0, 1.09, .10), (0, 1.19, .10), (0, 1.22, .03)], .014, 6)
@model
def blowpack(k):
    """on his back: straps at z 0, the fan housing behind; y 0 = small of the back"""
    k.set(0x26282b, 160); k.box((0, .16, -.05), (.30, .42, .045), .02); k.set(0xe8792a, 100); k.turn([(0, -.07), (.13, -.07), (.165, -.02), (.165, .04), (.12, .08), (0, .085)], (0, .12, -.16), 20, 'z'); k.box((.0, .33, -.15), (.26, .15, .17), .03); k.set(0xe9e6dc, 120); k.box((0, -.03, -.16), (.22, .10, .12), .025); k.set(0x26282b, 140); k.ring((0, .12, -.255), .07, .006, 16, 4, 'z', fine=True) if False else None; k.cyl((.10, .02, -.12), (.17, -.02, -.10), .045, n=10)
@model
def drill(k):
    """a pneumatic hammer along +y: the bit at 0, the bar at 1.0"""
    k.set(0x8b8e90, 90); k.cyl((0, 0, 0), (0, .34, 0), .012, .017, n=8); k.cyl((0, .34, 0), (0, .44, 0), .040, n=10); k.set(0xd8a51c, 110); k.cyl((0, .44, 0), (0, .80, 0), .058, .052, n=14, bevel=.008); k.set(0x3a3c40, 120); k.cyl((0, .80, 0), (0, .93, 0), .064, .05, n=12); k.tube([(-.25, 1.0, 0), (-.12, .99, 0), (0, .95, 0), (.12, .99, 0), (.25, 1.0, 0)], .017, 8); k.set(BLACK, 220); [k.cyl((x * .14, .995, 0), (x * .26, 1.0, 0), .023, n=8) for x in (-1, 1)]; k.set(0xb23020, 200); k.tube([(-.06, .86, .03), (-.22, .72, .16), (-.34, .30, .34), (-.42, .03, .62), (-.7, .025, 1.3), (-.9, .025, 2.2)], .016, 6)
@model
def guitar(k):
    """along +y: the middle of the body at 0, the head at .70; strings towards +z"""
    t = np.linspace(0, 2 * PI, 56 if k.l == 0 else 16, endpoint=False); R = lambda a: (.172 - .028 * math.cos(a) - .032 * math.cos(2 * a) if True else 0); O = [(R(a) * math.sin(a) * 1.10, -.02 + R(a) * 1.28 * math.cos(a) * 1.0) for a in t]
    O = [(x * (.80 if y > .04 else 1.0) * (1 - .16 * math.exp(-((y - .035) / .05) ** 2)), y) for x, y in O]; k.set(0x7a3f1c, 60); k.slab(O, .096, bevel=.004); k.set(0x2a1710, 70); k.slab([(x * .985, y * .985) for x, y in O], .004, M=Matrix.Translation((0, 0, .0495)), bevel=0); k.set(0xb98147, 70); k.slab([(x * .955, y * .955) for x, y in O], .004, M=Matrix.Translation((0, 0, .0505)), bevel=0)
    k.set(0x3a2416, 90); k.cyl((0, .045, .0528), (0, .045, .0533), .058, n=26); k.set(0xc8a878, 90); k.cyl((0, .045, .0530), (0, .045, .0536), .053, n=26, fine=True); k.set(0x15100d, 160); k.cyl((0, .045, .0533), (0, .045, .0539), .047, n=26); k.set(0x24140d, 80); k.slab([(.05, .035), (.085, .01), (.10, -.045), (.07, -.085), (.045, -.06), (.052, -.01)], .0012, M=Matrix.Translation((0, 0, .0530)), bevel=0, fine=True); k.set(0x2a1a12, 90); k.box((0, -.115, .056), (.13, .022, .010)); k.box((0, .37, .058), (.050, .47, .014), .004); k.set(0x6b3a1e, 80); k.box((0, .38, .040), (.046, .44, .030), .010); k.box((0, .665, .042), (.075, .15, .016), .006, rot=(-.22, 0, 0)); k.set(0xd8dadc, 40); [k.box((x, y, .036), (.022, .012, .012), .003, fine=True) for x in (-.046, .046) for y in (.625, .665, .705)]; [k.box((x, .255, .0665), (.0013 + .0004 * i, .74, .0012), 0, fine=True) for i, x in enumerate(np.linspace(.0165, -.0165, 6))]; k.set(0x9c9a92, 60); [k.box((0, .60 - .60 * (1 - 2 ** (-f / 12)), .0653), (.046, .0018, .0010), 0, fine=True) for f in range(1, 15)]
    k.set(0x1c1c1e, 220); k.tube([(-.10, -.21, -.03), (-.27, .06, -.17), (-.10, .40, -.22), (.03, .50, .0)], .010, 5)
@model
def amp(k):
    k.set(0x1e1f21, 215); k.box((0, .21, 0), (.40, .42, .23), .012); k.set(0x8a7a5c, 235); k.box((0, .185, .114), (.35, .30, .012), .003); k.set(0xb9bcbe, 80); k.box((0, .375, .115), (.36, .045, .012), .003); k.set(BLACK, 120); [k.cyl((x, .375, .118), (x, .375, .134), .010, n=8, fine=True) for x in np.linspace(-.14, .10, 6)]; k.set(0xff2a18, 60, glow=255); k.box((.15, .375, .122), (.008, .008, .006), 0); k.set(0x26282b, 200); k.tube([(-.08, .42, 0), (-.05, .455, 0), (.05, .455, 0), (.08, .42, 0)], .010, 6); k.tube([(.12, .37, .14), (.25, .02, .35), (.1, .008, .8), (-.3, .008, 1.0)], .004, 4, fine=True)
@model
def case(k):
    """an open guitar case with what people gave"""
    def shell(y0, M, inner):
        O = [(-.21, -.44), (.21, -.44), (.235, -.25), (.17, -.02), (.185, .12), (.10, .24), (.075, .66), (-.075, .66), (-.10, .24), (-.185, .12), (-.17, -.02), (-.235, -.25)]; k.set(0x1d1b1a, 190); k.slab(O, .055, M=M @ Matrix.Translation((0, 0, .028)), bevel=.012); k.set(inner, 240); k.slab([(x * .90, y * .95 + .004) for x, y in O], .012, M=M @ Matrix.Translation((0, 0, .0555)), bevel=0)
    L = Matrix.Rotation(-PI / 2, 4, 'X'); shell(0, L, 0x7c1d2a); shell(0, Matrix.Translation((.24, .02, 0)) @ Matrix.Rotation(-1.92, 4, 'Z') @ Matrix.Rotation(PI, 4, 'Z') @ L @ Matrix.Translation((-.24, 0, 0)) if False else Matrix.Translation((.235, .035, 0)) @ Matrix.Rotation(1.95 - PI, 4, 'Z') @ Matrix.Translation((.235, 0, 0)) @ L, 0x7c1d2a)
    r = np.random.default_rng(3)
    for i in range(16): k.set([0x9db38a, 0xb7c3a2, 0x8fa57e][i % 3], 200); a = r.random() * 6; k.box((r.normal() * .08, .066 + .004 * (i % 4), -.05 + r.normal() * .16), (.062, .002, .145), 0, rot=(r.normal() * .12, a, r.normal() * .12))
    k.set(0xd8b45a, 60); [k.cyl((x, .066, z), (x, .069, z), .011, n=8, fine=True) for x, z in r.normal(size=(12, 2)) * [.09, .18]]
@model
def domino(k):
    """a fixed table in the park with four seats .64 m from its middle"""
    k.set(0x8f9490, 190); k.cyl((0, 0, 0), (0, .70, 0), .055, n=12); k.cyl((0, 0, 0), (0, .02, 0), .20, n=16); k.set(0x9c5a2c, 90); k.box((0, .725, 0), (.90, .05, .90), .02); k.set(0x2f6b45, 150); k.box((0, .752, 0), (.78, .008, .78), .002); k.set(0x9c5a2c, 90); [k.box((x * .415, .765, z * .415), (.83 if x == 0 else .05, .03, .83 if z == 0 else .05), .008) for x, z in ((0, 1), (0, -1), (1, 0), (-1, 0))]
    r = np.random.default_rng(12); k.set(0xf0ece0, 60); x, z, d = -.20, -.10, 0; W = []
    for i in range(15):
        W.append((x, z, d)); x += [.052, 0, -.052][d % 3] if d != 1 else 0; z += .052 if d == 1 else 0
        if i in (6, 8): d += 1
    for x, z, d in W: k.box((x, .762, z), (.050, .010, .025) if d != 1 else (.025, .010, .050), .002)
    for q in range(4):
        a = q * PI / 2; c, s = math.cos(a), math.sin(a)
        for i in range(6): u, v = -.09 + i * .028, .335; k.box((u * c + v * s, .772, v * c - u * s), (.025, .048, .010) if q % 2 == 0 else (.010, .048, .025), .002)
        k.set(0x8f9490, 190); k.cyl((.64 * s, 0, .64 * c), (.64 * s, .42, .64 * c), .035, n=10); k.set(0x9c5a2c, 100); k.cyl((.64 * s, .42, .64 * c), (.64 * s, .455, .64 * c), .175, n=20, bevel=.012); k.set(0xf0ece0, 60)
    k.set(0xdedede, 90); k.cyl((.33, .757, .30), (.33, .83, .30), .026, .032, n=10); k.set(0x5a3420, 80); k.cyl((.33, .822, .30), (.33, .826, .30), .029, n=10); k.set(0x22262c, 100); k.box((-.32, .765, -.33), (.07, .012, .14), .004)
@model
def crate(k): k.set(0xb98d5e, 225); k.box((0, .165, 0), (.42, .33, .33), .004); k.set(0xd9c08e, 110); k.box((0, .1655, 0), (.056, .3345, .334), .001); k.set(0xf2f0ea, 160); k.box((.10, .24, .1665), (.11, .08, .002), 0, fine=True)
@model
def handtruck(k):
    """boxes on a hand truck, tilted back to whoever pushes it (z 0)"""
    k.set(0xc4342a, 100); k.at(0, .13, .62, rx=-.42); [k.tube([(x * .18, -.02, 0), (x * .18, 1.02, 0), (x * .13, 1.12, -.06)], .014, 8) for x in (-1, 1)]; k.tube([(-.13, 1.12, -.06), (.13, 1.12, -.06)], .016, 8); [k.box((0, y, 0), (.36, .03, .012)) for y in (.18, .45, .72)]; k.box((0, -.02, .13), (.38, .012, .27)); k.set(0xb98d5e, 225); k.box((0, .17, .19), (.44, .35, .34), .006); k.set(0xae8250, 225); k.box((.01, .50, .18), (.42, .29, .32), .006); k.set(0xc49a6a, 225); k.box((-.02, .77, .17), (.36, .23, .28), .006); k.set(0xd9c08e, 110); k.box((0, .17, .19), (.055, .354, .345), 0); k.box((-.02, .77, .17), (.05, .234, .285), 0); k.home()
    for x in (-1, 1): k.set(RUB, 210, 0, 8, (.13, .60, 0, 0)); k.ring((x * .22, .13, .60), .10, .030, 20, 8); k.set(0xd8d8d8, 90, 0, 8, (.13, .60, 0, 0)); k.cyl((x * .22 - .018, .13, .60), (x * .22 + .018, .13, .60), .08, n=10)
@model
def barrow(k):
    """a cleaner's bin on two wheels with a broom, a bag and gloves; he pushes at z 0"""
    k.at(0, .10, .60, rx=-.16); k.set(0xd0d0d0, 150, 255); k.box((0, .46, 0), (.46, .86, .50), .03); k.box((0, .90, .0), (.52, .05, .57), .02); k.set(0x232528, 170); k.box((0, .925, .01), (.44, .02, .46), .01); k.box((0, .80, -.30), (.42, .03, .06), .012); k.set(0xefefef, 235); k.box((0, .925, .02), (.40, .05, .42), .02); k.set(0xb98a55, 130); k.cyl((.27, .25, .12), (.27, 1.55, .10), .012, n=7); k.set(0xc9a24e, 235); k.box((.27, 1.60, .10), (.05, .24, .20), .012); k.set(0xffffff, 120); k.text('KEEP IT', .085, face(0, .62, .252, '+z'), font=F + 'Oswald.ttf'); k.text('MAGIC', .11, face(0, .51, .252, '+z'), font=F + 'Oswald.ttf'); k.home()
    for x in (-1, 1): k.set(RUB, 210, 0, 8, (.12, .42, 0, 0)); k.ring((x * .24, .12, .42), .095, .025, 20, 8); k.set(0x44474b, 120, 0, 8, (.12, .42, 0, 0)); k.cyl((x * .24 - .015, .12, .42), (x * .24 + .015, .12, .42), .08, n=10)
@model
def paddle(k):
    """STOP / SLOW on a pole, along +y"""
    k.set(0xd8dadc, 110); k.cyl((0, 0, 0), (0, 1.78, 0), .016, n=8); O = [(.23 * math.cos(PI / 8 + i * PI / 4) / math.cos(PI / 8), .23 * math.sin(PI / 8 + i * PI / 4) / math.cos(PI / 8)) for i in range(8)]
    k.set(0xf4f4f0, 130); k.slab(O, .012, M=Matrix.Translation((0, 2.0, 0)), bevel=0); k.set(0xb3161c, 110); k.slab([(x * .92, y * .92) for x, y in O], .002, M=Matrix.Translation((0, 2.0, .0075)), bevel=0); k.set(0xef7d1a, 110); k.slab([(x * .92, y * .92) for x, y in O], .002, M=Matrix.Translation((0, 2.0, -.0075)), bevel=0); k.set(0xffffff, 120); k.text('STOP', .165, face(0, 2.0, .009, '+z'), font=F + 'Oswald.ttf'); k.set(0x111111, 120); k.text('SLOW', .155, face(0, 2.0, -.009, '-z'), font=F + 'Oswald.ttf')
def stripes(k, y, w, h, z, n):
    k.set(0xf2f0ea, 110); k.box((0, y, z), (w, h, .022), .003); k.set(0xee6a14, 100); s = w / n
    for i in range(n):
        x = -w / 2 + (i + .1) * s
        for q in (-1, 1): k.slab([(x, -h / 2), (x + s * .5, -h / 2), (x + s * .5 + min(h * .7, s * .4), h / 2), (x + min(h * .7, s * .4), h / 2)], .002, M=Matrix.Translation((0, y, z + q * .0125)), bevel=0)
@model
def barricade(k):
    for y in (.45, .85, 1.25): stripes(k, y, 1.5, .20, .0, 6)
    k.set(0xd9dbdc, 130); [k.box((x, .72, 0), (.05, 1.44, .035)) for x in (-.62, .62)]; [k.box((x, .03, 0), (.06, .06, .95)) for x in (-.62, .62)]; k.set(0x7d6b50, 235); [k.box((x, .10, z), (.22, .10, .34), .03) for x in (-.62, .62) for z in (-.33, .33)]; k.set(0x303236, 130); k.box((-.62, 1.47, 0), (.09, .06, .06)); k.set(0xffa21a, 60, glow=254); k.cyl((-.62, 1.56, -.03), (-.62, 1.56, .03), .075, n=14)
@model
def cone(k): k.set(0x202124, 220); k.box((0, .02, 0), (.37, .04, .37), .012); k.set(0xef5a14, 130); k.turn([(.135, .03), (.125, .05), (.035, .70), (.028, .715), (0, .716)], n=16); k.set(0xf4f4f0, 90); k.turn([(.0945, .285), (.0745, .425)], n=16); k.turn([(.0615, .515), (.0495, .595)], n=16)
@model
def arrow(k):
    """the lamp board behind a closed lane, on its little trailer; it looks to -z, at who comes"""
    k.set(0xe08a12, 120); k.box((0, .42, .10), (1.10, .10, 1.4), .02); k.tube([(0, .42, .8), (0, .40, 1.9)], .04, 8); k.box((0, .62, .10), (.70, .34, .62), .02); [k.box((x * .55, 1.1, -.35), (.07, 1.5, .07)) for x in (-1, 1)]; k.box((0, 2.32, -.35), (2.3, 1.15, .07), .02); k.set(0x131415, 160); k.box((0, 2.32, -.392), (2.2, 1.05, .02), .004)
    for x in (-1, 1): k.set(RUB, 210); k.ring((x * .72, .30, .12), .23, .075, 22, 8); k.set(0xd8d8d8, 90); k.cyl((x * .72 - .05, .30, .12), (x * .72 + .05, .30, .12), .17, n=14); k.set(0xe08a12, 120); k.box((x * .72, .66, .12), (.24, .03, .80), .01)
    # the arrow points to -x seen from the front of the board: to the left of who drives towards +z
    for u, v in [(-.85 + i * .24, 0) for i in range(8)] + [(.62, .20), (.40, .38), (.62, -.20), (.40, -.38)]: k.set(0xffa81e, 60, glow=253); k.cyl((u, 2.32 + v, -.41), (u, 2.32 + v, -.402), .055, n=12)
    k.set(0x22252a, 60); k.box((0, 3.02, -.1), (1.2, .03, .8), .006, rot=(-.3, 0, 0))
@model
def dig(k):
    """an opened piece of road: broken edge, grey sand, a pipe, what came out of it beside it"""
    r = np.random.default_rng(5); w, d = 1.15, 1.7; n = 40 if k.l == 0 else 18; O = []
    for i in range(n): a = i / n * 2 * PI; q = 1 / max(abs(math.cos(a)) / w, abs(math.sin(a)) / d); O.append((math.cos(a) * q * (1 + r.normal() * .02), math.sin(a) * q * (1 + r.normal() * .02)))
    k.set(0x5d564a, 245); k.slab(O, .006, M=Matrix.Translation((0, .012, 0)) @ Matrix.Rotation(-PI / 2, 4, 'X'), bevel=0); k.set(0x3a352d, 250); k.slab([(x * .72, y * .72) for x, y in O], .004, M=Matrix.Translation((0, .018, 0)) @ Matrix.Rotation(-PI / 2, 4, 'X'), bevel=0); k.set(0x2468a8, 130); k.tube([(-.25, .055, -1.15), (.1, .05, 1.15)], .045, 10)
    k.set(0x2b2b2d, 245)
    for i in range(46 if k.l == 0 else 16): a = r.random() * 6.28; q = 1 / max(abs(math.cos(a)) / w, abs(math.sin(a)) / d) * r.uniform(.86, 1.12); s = r.uniform(.05, .17); k.box((math.cos(a) * q, .02 + s * .2, math.sin(a) * q), (s, s * .5, s * .8), 0, rot=tuple(r.normal(size=3) * .5))
    G = []
    for i in range(12): G.append([(1.95 + (j / 11 - .5) * 1.7, .01 + .52 * max(0, math.cos(min(1, math.hypot((i / 11 - .5) * 2, (j / 11 - .5) * 2)) * PI / 2)) ** 1.1 * r.uniform(.85, 1.1), (i / 11 - .5) * 2.4) for j in range(12)])
    k.set(0x9c8c70, 250); k.sheet(G, thick=0); k.set(0x6e6250, 250)
    for i in range(26 if k.l == 0 else 8): a, q = r.random() * 6.28, r.uniform(.2, 1.15); s = r.uniform(.05, .13); k.box((1.95 + math.cos(a) * q * .85, .5 * math.cos(min(1, q) * PI / 2) + .02, math.sin(a) * q * 1.2), (s, s * .7, s), 0, rot=tuple(r.normal(size=3)))
@model
def compressor(k):
    k.set(0xe2b01a, 90); k.box((0, .92, 0), (1.25, .80, 1.95), .06); k.box((0, .46, .2), (.9, .12, 2.5), .02); k.tube([(0, .46, 1.3), (0, .44, 2.3)], .045, 8); k.set(0x26282b, 160); k.box((.628, .95, -.2), (.012, .45, .9), .002); k.box((-.628, .95, -.2), (.012, .45, .9), .002); [k.box((.635, .78 + i * .075, -.2), (.012, .03, .86), 0, fine=True) for i in range(6)]; [k.box((-.635, .78 + i * .075, -.2), (.012, .03, .86), 0, fine=True) for i in range(6)]; k.cyl((.35, 1.32, -.6), (.35, 1.55, -.6), .035, n=8); k.set(0x202124, 120); k.text('AIR 185', .17, face(.64, 1.18, .55, '+x'), font=F + 'Oswald.ttf'); k.text('AIR 185', .17, face(-.64, 1.18, .55, '-x'), font=F + 'Oswald.ttf')
    for x in (-1, 1): k.set(RUB, 210); k.ring((x * .76, .32, -.1), .235, .08, 22, 8); k.set(0xd8d8d8, 90); k.cyl((x * .76 - .06, .32, -.1), (x * .76 + .06, .32, -.1), .17, n=14); k.set(0xe2b01a, 90); k.box((x * .76, .70, -.1), (.24, .03, .85), .01)
    k.set(0xff3020, 60, glow=160); [k.box((x * .5, .62, -1.0), (.12, .07, .03)) for x in (-1, 1)]
@model
def fruitcart(k):
    """green coconuts and mangos under a parasol; he stands behind it at z -.75, customers before it"""
    k.set(0xf2ead8, 110); k.box((0, .55, 0), (1.55, .56, .78), .02); k.set(0xe0e0e0, 110, 255); k.box((0, .86, 0), (1.62, .06, .86), .015); k.box((0, .52, .395), (1.44, .40, .012), .004); k.set(0x1f7a3a, 120); k.text('COCO FRÍO', .235, face(0, .56, .404, '+z'), font=F + 'Lobster-Regular.ttf'); k.set(0xe5432c, 120); k.text('mango · guarapo · piña', .088, face(0, .39, .404, '+z'), font=F + 'Oswald.ttf')
    for x in (-1, 1): k.set(0x33363a, 150); k.ring((x * .82, .31, .05), .29, .016, 26, 7); [k.tube([(x * .82, .31, .05), (x * .82, .31 + .28 * math.cos(a), .05 + .28 * math.sin(a))], .006, 4) for a in np.arange(8) * PI / 4]; k.tube([(x * .60, .30, -.36), (x * .60, .02, -.36)], .018, 6)
    r = np.random.default_rng(4)
    for i in range(26): k.set([0x5b8f34, 0x6fa03c, 0x4d7f33, 0x86a548][i % 4], 130); k.ball((-.52 + (i % 7) * .135 + r.normal() * .012, .96 + (.13 if i > 17 else 0), -.24 + ((i % 18) // 7) * .16 + (.08 if i > 17 else 0)), .078, 9, (1, 1.12, 1))
    for i in range(18): k.set([0xe89a2a, 0xd9652a, 0xc9b030][i % 3], 120); k.ball((.44 + (i % 4) * .085, .925 + .055 * (i // 12), -.22 + ((i % 12) // 4) * .11), .046, 8, (1, .85, 1.3))
    k.set(0xdfe7ea, 60); [k.cyl((.45 + i * .075, .89, .22), (.45 + i * .075, 1.02, .22), .030, .036, n=10) for i in range(4)]; k.set(0xffffff, 90); k.box((.10, 1.0, -.30), (.34, .22, .20), .02); k.set(0xb8bcc0, 80); k.cyl((-.1, .55, -.05), (-.1, 2.5, -.05), .021, n=8)
    N = 8
    for i in range(N):
        a0, a1 = i / N * 2 * PI, (i + 1) / N * 2 * PI; k.set(0xe0e0e0 if i % 2 else 0xf6f3ea, 210, 255 if i % 2 else 0); G = []
        for u in np.linspace(0, 1, 5): G.append([(-.1 + 1.28 * u * math.cos(a0 + (a1 - a0) * q) * (1 - .10 * u * 4 * q * (1 - q)), 2.52 - .42 * u ** 1.35 - .02 * u * 4 * q * (1 - q), -.05 + 1.28 * u * math.sin(a0 + (a1 - a0) * q) * (1 - .10 * u * 4 * q * (1 - q))) for q in np.linspace(0, 1, 5)])
        G.append([(p[0], p[1] - .11, p[2]) for p in G[-1]]); k.sheet(G, thick=.006)
@model
def mat(k): k.set(0xdedede, 225, 255); k.box((0, .006, 0), (.62, .010, 1.75), .003)
@model
def wheelchair(k):
    """a powered chair: the seat .52 high, who sits in it at z 0"""
    k.set(0xd8d8d8, 80, 255); k.box((0, .27, -.02), (.46, .20, .62), .04); k.set(0x26282b, 200); k.box((0, .475, -.02), (.48, .07, .48), .025); k.box((0, .80, -.27), (.46, .58, .06), .025, rot=(-.12, 0, 0)); [k.box((x * .27, .70, -.02), (.055, .03, .34), .012) for x in (-1, 1)]; [k.tube([(x * .27, .69, -.18), (x * .27, .40, -.18)], .013, 6) for x in (-1, 1)]; k.box((0, .115, .50), (.36, .02, .26), .008); k.tube([(0, .25, .28), (0, .12, .46)], .02, 6); k.set(0x303236, 100); k.box((-.27, .735, .15), (.05, .05, .08), .01); k.cyl((-.27, .75, .16), (-.27, .81, .165), .008, n=6)
    for x in (-1, 1): k.set(RUB, 205, 0, 8, (.17, .02, 0, 0)); k.ring((x * .29, .17, .02), .13, .040, 22, 8); k.set(0xb8bbbd, 80, 0, 8, (.17, .02, 0, 0)); k.cyl((x * .29 - .025, .17, .02), (x * .29 + .025, .17, .02), .10, n=12)
    for x in (-1, 1): [(k.set(RUB, 205, 0, p, (.075, z, 0, 0)), k.cyl((x * .22 - .02, .075, z), (x * .22 + .02, .075, z), .075, n=12)) for z, p in ((.36, 7), (-.36, 7))]
@model
def bellcart(k):
    """a hotel's brass luggage cart, pushed from z 0"""
    k.set(0xd2a243, 45); [k.tube([(x * .30, .24, .46), (x * .30, 1.55, .46), (x * .15, 1.80, .55), (0, 1.86, .62)], .017, 8) for x in (-1, 1)]; [k.tube([(x * .30, .24, 1.36), (x * .30, 1.55, 1.36), (x * .15, 1.80, 1.27), (0, 1.86, 1.2)], .017, 8) for x in (-1, 1)]; k.tube([(0, 1.86, .60), (0, 1.86, 1.22)], .017, 8); k.box((0, .215, .91), (.66, .05, 1.06), .015); k.set(0x7c1d2a, 240); k.box((0, .245, .91), (.60, .02, 1.0), .004)
    for x in (-1, 1):
        for z, p in ((.52, 8), (1.30, 7)): k.set(RUB, 200, 0, p, (.095, z, 0, 0)); k.cyl((x * .24 - .02, .095, z), (x * .24 + .02, .095, z), .095, n=16)
    k.set(0x24304a, 120); k.box((-.10, .53, .72), (.24, .55, .40), .03); k.set(0x9a2f2f, 120); k.box((.17, .49, .74), (.22, .47, .36), .03); k.set(0xc9a27a, 160); k.box((0, .42, 1.14), (.50, .33, .30), .04); k.set(0x2f5d50, 200); k.box((-.02, .72, 1.12), (.42, .25, .26), .08); k.set(0x1d1d1f, 220); k.box((0, .92, .74), (.44, .20, .30), .08)
def truck(k, body, belt, name, sub, menu, font, awn):
    """a food truck, nose to +z, sells to its right (-x, the pavement). The floor behind the window is .62 high"""
    L0, L1 = -2.55, 1.75; W = 1.10; y0, y1 = .42, 2.62; wz, ww, wy0, wy1 = -.55, 2.7, 1.28, 2.18
    k.set(body, 60)                                                                                       # the box, with the opening
    k.box((W, (y0 + y1) / 2, (L0 + L1) / 2), (.05, y1 - y0, L1 - L0), .02); k.box((0, y1, (L0 + L1) / 2), (2 * W + .05, .06, L1 - L0), .025); k.box((0, (y0 + y1) / 2, L0), (2 * W, y1 - y0, .05), .02); k.box((0, y0, (L0 + L1) / 2), (2 * W, .06, L1 - L0), .01); k.box((0, 2.46, L1), (2 * W, .34, .05), .02)
    a, b = wz - ww / 2, wz + ww / 2; k.box((-W, (y0 + wy0) / 2, (L0 + L1) / 2), (.05, wy0 - y0, L1 - L0), .01); k.box((-W, (wy1 + y1) / 2, (L0 + L1) / 2), (.05, y1 - wy1, L1 - L0), .01); k.box((-W, (wy0 + wy1) / 2, (L0 + a) / 2), (.05, wy1 - wy0, a - L0), 0); k.box((-W, (wy0 + wy1) / 2, (L1 + b) / 2), (.05, wy1 - wy0, L1 - b), 0)
    # the cab
    prof = [(1.75, .42), (3.02, .42), (3.10, .62), (3.08, 1.02), (2.78, 1.16), (2.28, 2.20), (1.75, 2.42)]; Z = Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))); k.slab(prof, 2 * W - .06, M=Z, bevel=.05); k.set(0x0c0f12, 20); k.slab([(2.776, 1.205), (2.318, 2.158), (2.28, 2.14), (2.74, 1.19)], 2 * W - .30, M=Z, bevel=0); [k.slab([(1.86, 1.20), (2.62, 1.20), (2.24, 2.02), (1.86, 2.10)], .012, M=Matrix.Translation((x * (W - .03), 0, 0)) @ Z, bevel=0) for x in (-1, 1)]
    k.set(0x232528, 150); k.box((0, .50, 3.12), (2.0, .20, .12), .03); k.box((0, .82, 3.085), (1.1, .22, .03), .01); k.box((0, .46, L0 - .08), (2.0, .14, .12), .03); [k.box((x * 1.28, 1.42, 2.50), (.16, .30, .09), .03) for x in (-1, 1)]; k.set(0xfff4d8, 40, glow=150); [k.box((x * .80, .84, 3.09), (.30, .19, .03), .02) for x in (-1, 1)]; k.set(0xd01818, 60, glow=150); [k.box((x * .95, .95, L0 - .03), (.12, .26, .03), .01) for x in (-1, 1)]
    k.set(belt, 60); [k.box((x * (W + .027), .98, (L0 + L1) / 2), (.006, .24, L1 - L0 - .04), 0) for x in (-1, 1)]; k.box((W + .028, 1.95, -.4), (.006, .7, 3.6), 0); k.box((0, 1.9, L0 - .028), (1.7, .7, .006), 0)
    # wheels
    for x in (-1, 1):
        for z in (2.30, -1.55): k.set(0x141415, 230); k.cyl((x * (W - .20), .43, z), (x * (W + .029), .43, z), .455, n=26); k.set(RUB, 215); k.ring((x * (W - .035), .38, z), .27, .11, 26, 10); k.set(0xc9cbcc, 80); k.cyl((x * (W - .10), .38, z), (x * (W + .042), .38, z), .20, .19, n=20, bevel=.012); k.set(0x55585b, 110); k.cyl((x * (W + .042), .38, z), (x * (W + .062), .38, z), .075, .06, n=12); [k.cyl((x * (W + .040), .38 + .13 * math.cos(a), z + .13 * math.sin(a)), (x * (W + .048), .38 + .13 * math.cos(a), z + .13 * math.sin(a)), .014, n=6, fine=True) for a in np.arange(6) * PI / 3]
    # inside: light, a back wall with shelves, hood, grill; counter, flap, menus, bulbs, a jar for tips
    k.set(0xe9e6dc, 120, glow=95); k.box((W - .10, 1.65, wz), (.02, 1.5, ww + .3), 0); k.box((0, wy1 + .32, wz), (1.9, .02, ww + .2), 0); k.set(0xb9bcbf, 70); k.box((W - .32, 1.15, wz), (.45, .10, ww), .01); k.box((W - .38, 2.02, wz + .4), (.55, .36, 1.3), .03); k.box((W - .24, 1.62, wz - .8), (.26, .03, .9), .004); k.set(0xffd9a0, 90, glow=235); k.box((0, wy1 + .30, wz), (.12, .03, ww * .7), .01)
    r = np.random.default_rng(6)
    for i in range(10): k.set([0xd23c28, 0xe8b020, 0x3f8f4a, 0xf0ece0, 0x8a4a28][i % 5], 90); k.cyl((W - .24, 1.64, wz - 1.18 + i * .085), (W - .24, 1.64 + r.uniform(.12, .20), wz - 1.18 + i * .085), .034, n=9)
    k.set(0xc3c6c8, 60); k.box((-W - .17, wy0 - .02, wz), (.36, .035, ww), .008); [k.tube([(-W - .03, wy0 - .26, wz + z), (-W - .30, wy0 - .04, wz + z)], .010, 5) for z in (-1.0, 0, 1.0)]
    k.set(awn, 200); G = [[(-W - .02 - u * 1.02, wy1 + .14 + u * .06, z) for z in np.linspace(a, b, 9)] for u in (0, .5, 1)]; k.sheet(G, thick=.035); k.set(0x9da0a3, 70); [k.tube([(-W - .03, wy1 - .55, z), (-W - .90, wy1 + .16, z)], .010, 6) for z in (a + .05, b - .05)]
    k.set(0xf4f1e8, 140); k.box((-W - .034, 1.76, b + .42), (.012, .92, .62), .004); k.set(0x17181a, 170); k.box((-W - .041, 1.76, b + .42), (.006, .84, .54), 0)
    for i, t in enumerate(menu): k.set(0xf4f1e8 if i else 0xffc53a, 130, glow=40); k.text(t, .068 if i else .092, face(-W - .046, 2.10 - i * .095, b + .42, '-x'), font=F + 'Oswald.ttf', fine=i > 0)
    k.set(0xffffff, 90); k.text(name, .52 if len(name) < 10 else .46, face(W + .032, 1.98, -.4, '+x'), font=F + font); k.text(sub, .15, face(W + .032, 1.68, -.4, '+x'), font=F + 'Oswald.ttf'); k.text(name, .33 if len(name) < 10 else .31, face(-W - .031, 2.44, wz, '-x'), font=F + font); k.text(name, .30 if len(name) < 10 else .26, face(0, 1.92, L0 - .033, '-z'), font=F + font); k.text(sub, .10, face(-W - .031, 1.0, wz, '-x'), font=F + 'Oswald.ttf')
    P = [(-W - 1.0, wy1 + .20 - .10 * math.sin(PI * ((i / 12) * 3 % 1)), a + (b - a) * i / 12) for i in range(13)]; k.set(0x1d1d1f, 200); k.tube(P, .004, 3, fine=True); k.set(0xffd28a, 60, glow=255); [k.ball((p[0], p[1] - .035, p[2]), .028, 6) for p in P]
    k.set(0xdfe7ea, 40); k.cyl((-W - .20, wy0, wz - .9), (-W - .20, wy0 + .20, wz - .9), .055, n=12); k.set(0xc02a22, 90); [k.cyl((-W - .16, wy0, wz + .2 + i * .09), (-W - .16, wy0 + .17, wz + .2 + i * .09), .025, .018, n=8) for i in range(2)]; k.set(0xf2c12a, 90); k.cyl((-W - .16, wy0, wz + .38), (-W - .16, wy0 + .17, wz + .38), .025, .018, n=8); k.set(0xf6f4ee, 200); k.box((-W - .18, wy0 + .05, wz + .75), (.13, .09, .13), .01)
    k.set(0xb4b7ba, 100); k.box((.35, y1 + .17, -1.6), (.75, .30, .85), .05); k.cyl((-.3, y1, .2), (-.3, y1 + .42, .2), .14, n=14); k.cyl((-.3, y1 + .42, .2), (-.3, y1 + .50, .2), .22, .16, n=14)
@model
def truck_frita(k): truck(k, 0xf1e7d2, 0xc22e22, 'La Frita Volante', 'CUBAN BURGERS · PAN CON BISTEC · BATIDOS', ['FRITAS', 'CLÁSICA 9', 'DOBLE 12', 'A CABALLO 13', 'PAN C/ BISTEC 12', 'PAPITAS 4', 'BATIDO 6', 'COLADA 3'], 'Lobster-Regular.ttf', 0xc22e22)
@model
def truck_arepa(k): truck(k, 0x18a0a0, 0xf2b632, 'AREPA MÍA', 'AREPAS · CACHAPAS · TEQUEÑOS', ['AREPAS', 'REINA 10', 'PABELLÓN 12', 'QUESO 8', 'PERNIL 12', 'CACHAPA 11', 'TEQUEÑOS 7', 'PAPELÓN 4'], 'Bungee-Regular.ttf', 0xf2b632)
@model
def truck_taco(k): truck(k, 0x23262b, 0xe5478a, 'TACO SÍ SÍ', 'BIRRIA · AL PASTOR · BAJA FISH', ['TACOS', 'BIRRIA 5', 'PASTOR 4', 'CARNITAS 4', 'BAJA FISH 6', 'ELOTE 5', 'HORCHATA 4', 'JAMAICA 4'], 'Righteous-Regular.ttf', 0xe5478a)
@model
def golfcart(k):
    """the neighbourhood runabout of the Keys: seat .78 high, driver at x .30, z 0"""
    R = .23
    for x in (-1, 1):
        for z, p in ((.95, 7), (-.72, 8)): k.set(RUB, 215, 0, p, (R, z, 0, 0)); k.ring((x * .50, R, z), .145, .085, 22, 8); k.set(0xd8dadc, 60, 0, p, (R, z, 0, 0)); k.cyl((x * .50 - .06, R, z), (x * .50 + .07, R, z), .12, n=14)
    Z = Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))); k.set(0xe0e0e0, 55, 255); k.slab([(.62, .34), (.66, .74), (.95, .80), (1.22, .66), (1.28, .40), (1.18, .34), (1.18, .30), (.72, .30)], 1.10, M=Z, bevel=.05); k.slab([(-1.12, .40), (-1.12, .70), (-.42, .72), (-.18, .56), (-.18, .34), (-.46, .34), (-.98, .34)], 1.10, M=Z, bevel=.05); k.set(0x2a2c30, 170); k.box((0, .30, .24), (1.02, .06, .92), .01); k.set(0xf1eee4, 170); k.box((0, .725, -.10), (1.02, .11, .50), .04); k.box((0, 1.04, -.36), (1.02, .40, .10), .04, rot=(-.12, 0, 0)); k.box((0, .78, -.78), (.98, .10, .46), .04); k.box((0, .58, -1.18), (.98, .05, .34), .02)
    k.set(0x26282b, 120); [k.tube([(x * .52, .74, .80), (x * .52, 1.86, .46)], .016, 6) for x in (-1, 1)]; [k.tube([(x * .52, .70, -.96), (x * .52, 1.86, -.82)], .016, 6) for x in (-1, 1)]; k.tube([(.30, .74, .62), (.30, 1.02, .40)], .016, 6); k.ring((.30, 1.05, .37), .165, .014, 22, 6, 'z'); k.set(0xf6f4ee, 110); k.box((0, 1.90, -.20), (1.20, .06, 1.70), .03); k.set(0xfff4d8, 40, glow=150); [k.box((x * .40, .60, 1.245), (.16, .09, .03), .02) for x in (-1, 1)]; k.set(0xd01818, 60, glow=150); [k.box((x * .46, .60, -1.125), (.10, .08, .02), .01) for x in (-1, 1)]; k.set(0x9fb4bd, 20); k.box((0, 1.36, .62), (1.0, .02, .02), 0)
@model
def rod(k):
    """a fishing rod along +y from the butt (0) to the tip, the reel below"""
    k.set(0x2a2a2c, 190); k.cyl((0, 0, 0), (0, .34, 0), .014, n=8); k.set(0x6a4a30, 120); k.cyl((0, .34, 0), (0, .46, 0), .012, n=8); k.set(0x1c2a3a, 70); k.tube([(0, .46, 0), (0, 1.3, 0), (0, 2.15, .05)], [.0075, .005, .002], 6); k.set(0xb9bcbe, 60); k.cyl((-.025, .40, -.05), (.03, .40, -.05), .030, n=12); k.tube([(.03, .40, -.05), (.05, .40, -.09)], .005, 5); [k.ring((0, y, -.01), .010, .0015, 8, 4, 'y', ) for y in (.8, 1.2, 1.6, 1.95)] if k.l == 0 else None
@model
def cooler(k): k.set(0xe0e0e0, 110, 255); k.box((0, .17, 0), (.60, .32, .34), .03); k.set(0xf4f4f0, 110); k.box((0, .355, 0), (.62, .07, .36), .02); k.set(0x9a9da0, 100); k.tube([(-.32, .28, 0), (-.34, .40, 0)], .010, 5) ; k.tube([(.32, .28, 0), (.34, .40, 0)], .010, 5)
@model
def bucket(k): k.set(0xf0efe8, 120); k.turn([(0, .008), (.115, .008), (.12, .01), (.145, .36), (.15, .37), (.142, .37), (.112, .03), (0, .03)], n=20); k.set(0x4d6f78, 40); k.turn([(0, .24), (.132, .24)], n=16); k.set(0x9a9da0, 90); k.tube([(-.148, .34, 0), (-.13, .22, .10), (0, .16, .16), (.13, .22, .10), (.148, .34, 0)], .003, 4, fine=True)

av = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; shoot = av[av.index('--shoot') + 1] if '--shoot' in av else None; names = [a for a in av if a in MODELS] or list(MODELS); bpy.ops.wm.read_factory_settings(use_empty=True)
for n in [] if '--look' in av else names:
    tri = []
    for lod in (0, 1): k = Kit(lod); MODELS[n](k); d = k.done(); np.savez(f'{OUT}{n}{lod}.npz', **d); tri.append(len(d['i']))
    print(n, 'triangles', tri, 'corners', len(d['p']), 'box', d['p'].min(0).round(2), d['p'].max(0).round(2))
if shoot:                                                                                                 # a sheet of all, in a plain daylight
    from math import ceil
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x, sc.render.resolution_y = 1900, 1200; sc.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    mt = bpy.data.materials.new('m'); mt.use_nodes = True; nt = mt.node_tree; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; nt.links.new(at.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color']); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = .5; lod = 1 if '--far' in av else 0; Y2Z = Matrix.Rotation(PI / 2, 4, 'X'); x = 0; rows = []; row = 0; zoff = 0; mx = 0; big = 0
    for n in names:
        d = np.load(f'{OUT}{n}{lod}.npz'); me = bpy.data.meshes.new(n); me.from_pydata(d['p'].tolist(), [], d['i'].tolist()); a = me.color_attributes.new('c', 'BYTE_COLOR', 'POINT'); C = np.c_[d['c'][:, :3] / 255, np.ones(len(d['p']))]; own = d['m'][:, 2] > 128; C[own, :3] *= [.45, .75, .85]; a.data.foreach_set('color_srgb', C.astype('f4').ravel()); me.normals_split_custom_set_from_vertices(d['n'].tolist()); me.materials.append(mt); o = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(o); sz = d['p'].max(0) - d['p'].min(0); r = max(sz[0], sz[2]) / 2 + .25
        if x + 2 * r > 14: x = 0; row += big + .3; big = 0
        o.matrix_world = Matrix.Translation((x + r, row + r, 0)) @ Matrix.Rotation(float(os.environ.get('SPIN', .7)), 4, 'Z') @ Y2Z @ Matrix.Translation((-(d['p'].max(0)[0] + d['p'].min(0)[0]) / 2, 0, -(d['p'].max(0)[2] + d['p'].min(0)[2]) / 2)); x += 2 * r; big = max(big, 2 * r); mx = max(mx, x)
    H = row + big; bpy.ops.mesh.primitive_plane_add(size=80); bpy.context.object.data.materials.append(bpy.data.materials.new('g')); su = bpy.data.lights.new('s', 'SUN'); su.energy = 3.2; so = bpy.data.objects.new('s', su); so.rotation_euler = (.7, .2, .5); bpy.context.collection.objects.link(so); cd = bpy.data.cameras.new('c'); cd.lens = 60; co = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(co); sc.camera = co; D = max(mx, H * 1.75) * 1.75; T = Vector((mx / 2, H / 2, .2)); co.location = T + Vector((0, -D * .72, D * .62)); co.rotation_euler = (T - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.abspath(shoot); bpy.ops.render.render(write_still=True)
