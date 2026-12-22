# Kickplate's gear: the safe and the drill on it, the rover, and everything that is thrown, stuck up or stood on the floor.
# blender -b -P tools/kickplate/blend/gear.py -- [name ...] [--sheet DIR]
# What stands on a floor stands on y = 0; what goes on a wall has its back at z = 0 and looks along +z.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
sheetdir = argv.pop(argv.index('--sheet') + 1) if '--sheet' in argv else None
only = [a for a in argv if not a.startswith('--')]
clear()
steel = Mat('#4a4e52', .4, 1, wear=.7, grime=.7, bare='#b2b4b6'); dark = Mat('#26282a', .5, 1, wear=.5, grime=.7, bare='#85888a')
bright = Mat('#a3a6a8', .26, 1, wear=.2, grime=.5); poly = Mat('#222426', .64, 0, wear=.35, bare='#4d5052'); rubber = Mat('#161718', .93, 0, grime=.6)
green = Mat('#33463d', .5, .2, wear=.65, grime=.75, bare='#8d9490'); yellow = Mat('#c58a1c', .5, 0, wear=.6, grime=.7, bare='#8c8a84'); red = Mat('#a32c1f', .45, 0, wear=.3)
olive = Mat('#4d5540', .6, 0, wear=.4, bare='#7d8370'); brass = Mat('#a87c3c', .3, 1, wear=.2); glass = Mat('#101c22', .06, 0, grime=.2); wire = Mat('#80827f', .42, 1, grime=.5); clay = Mat('#b9a883', .8, 0, grime=.5); tape = Mat('#7e8488', .55, .3)
paper = Mat('#d7d2c2', .85, 0, grime=.4)
def bolts(p, pts, r=.012, axis='z', m=bright):
    for q in pts: p.put(lathe([(r, 0), (r, r * .55), (r * .7, r * .8)], axis, q, 6), m, r * .08, 1)

def safe():
    """oxblood and brass: nothing else in either building looks like it"""
    p = Part('safe'); green = Mat('#6d1f1a', .42, .15, wear=.6, grime=.7, bare='#a39a8c')
    body = cut(box((.62, .8, .58), (0, .43, -.02)), box((.53, .69, .06), (0, .43, .262))); p.put(body, green, .016, 3)
    for x in (-.25, .25):
        for z in (-.24, .2): p.put(cyl(.035, .034, 'y', (x, .017, z), 18), dark, .004)
    p.put(box((.515, .675, .05), (0, .43, .262)), green, .01, 3)
    p.put(prism(rrect(.42, .58, .03, 0, .43), .006, 'z', .289), brass, .002, 1); p.put(prism(rrect(.405, .565, .026, 0, .43), .008, 'z', .2905), green, .002, 1)
    for y in (.2, .43, .66): p.put(cyl(.021, .13, 'y', (-.285, y, .272), 18), steel, .003)
    # the dial, its numbers' ring, and the wheel
    p.put(lathe([(.062, 0), (.062, .01), (.054, .014), (.034, .016), (.032, .036), (.026, .04)], 'z', (.05, .53, .294), 40), bright, .001, 1)
    for k in range(20):
        a = k * math.pi / 10; p.put(box((.0022, .009, .002), (.05 + math.sin(a) * .049, .53 + math.cos(a) * .049, .3085), (0, 0, -math.degrees(a))), dark)
    p.put(torus((.05, .34, .345), .066, .0095, 'z'), bright, soft=True); p.put(lathe([(.03, 0), (.022, .02), (.018, .054), (.024, .06), (.02, .068)], 'z', (.05, .34, .294), 28), bright, .001, 1)
    for k in range(5):
        a = k * math.pi * .4; p.put(tube([(.05 + math.sin(a) * .016, .34 + math.cos(a) * .016, .35), (.05 + math.sin(a) * .064, .34 + math.cos(a) * .064, .345)], .0065, 10), bright, soft=True)
    p.put(prism(rrect(.17, .044, .006, .02, .71), .004, 'z', .296), brass, .001, 1)
    bolts(p, [(x, y, .286) for x in (-.232, .232) for y in (.12, .74)], .009)
    p.put(box((.5, .02, .46), (0, .836, -.02)), green, .008, 2)
    return p
def torus(at, R, r, axis='z', seg=36, n=10):
    pts = []
    for k in range(seg):
        a = 2 * math.pi * k / seg; c, s = math.cos(a) * R, math.sin(a) * R
        pts.append({'z': (at[0] + c, at[1] + s, at[2]), 'y': (at[0] + c, at[1], at[2] + s), 'x': (at[0], at[1] + c, at[2] + s)}[axis])
    return tube(pts, r, n, True, 1)

def drill():
    """clamped on the safe's door: a frame on magnets, a motor on a slide, a tray under it. Its bit is a part of its own"""
    p = Part('drill')
    for x in (-.15, .15):
        for y in (.24, .6): p.put(cyl(.036, .032, 'z', (x, y, .312), 24), dark, .004); p.put(cyl(.026, .012, 'z', (x, y, .334), 20), red, .002)
        p.put(bar((x - .014, .2, .336), (x + .014, .64, .36)), yellow, .003)
    for y in (.25, .59): p.put(bar((-.165, y - .013, .358), (.165, y + .013, .38)), yellow, .003)
    for x in (-.055, .055): p.put(cyl(.0105, .36, 'z', (x, .42, .55), 18), bright, .001, 1)
    p.put(prism(rrect(.17, .13, .02, 0, .42), .05, 'z', .4), dark, .004); p.put(prism(rrect(.16, .12, .02, 0, .42), .03, 'z', .72), dark, .004)
    m = lathe([(.05, .47), (.062, .48), (.062, .6), (.056, .61), (.056, .665), (.045, .69), (.028, .695)], 'z', (0, .42, 0), 36); cut(m, *[bar((-.07, .418 + s * .05 - .002, .5 + k * .017), (.07, .422 + s * .05 + .002, .507 + k * .017)) for k in range(6) for s in (1, -1)]); p.put(m, yellow, .0016, 1)
    p.put(lathe([(.034, .43), (.034, .455), (.045, .475)], 'z', (0, .42, 0), 28), steel, .001, 1)
    p.put(prism(rrect(.1, .075, .01, .0, .52), .11, 'z', .57), poly, .005, 3); p.put(prism(rrect(.07, .032, .004, 0, .5625), .002, 'y', .5), glass) if False else None
    p.put(box((.072, .004, .05), (0, .559, .57)), glass, .001, 1)
    p.put(cyl(.008, .012, 'y', (.034, .562, .6), 14), red, .001, 1)
    p.put(tube([(.045, .53, .6), (.12, .5, .62), (.16, .36, .55), (.19, .16, .46), (.22, .02, .5), (.3, .012, .58)], .009, 10), rubber, soft=True)
    p.put(box((.2, .1, .13), (.36, .055, .62), (0, 18, 0)), poly, .012, 3); p.put(tube([(.31, .1, .6), (.33, .15, .61), (.4, .15, .64), (.42, .1, .645)], .007, 10), rubber, soft=True)
    p.put(tube([(-.055, .5, .62), (-.12, .56, .6), (-.155, .6, .5), (-.15, .6, .37)], .005, 8), rubber, soft=True)
    tray = [(-.09, .13), (.09, .13), (.1, .16), (.094, .16), (.085, .136), (-.085, .136), (-.094, .16), (-.1, .16)]; p.put(prism(tray, .12, 'z', .4), steel, .001, 1)
    b = Part('drill_bit'); pts = []
    b.put(cyl(.0075, .13, 'z', (0, .42, .355), 16), bright)
    for h in (0, math.pi): b.put(tube([(math.cos(h + t * .75) * .0085, .42 + math.sin(h + t * .75) * .0085, .295 + t * .0055) for t in range(20)], .0036, 6, False, 1), bright, soft=True)
    b.put(prism(rrect(.05, .05, .012, 0, .42), .024, 'z', .425), steel, .003)
    return [p, b]

def rover():
    p = Part('rover')
    out = [(-.105, .055), (-.1, .04), (.085, .04), (.112, .062), (.1, .098), (.03, .108), (-.085, .102)]
    p.put(prism(out, .1, 'x'), poly, .006, 3); p.put(prism([(-.07, .1), (.055, .104), (.03, .118), (-.05, .116)], .078, 'x'), olive, .004, 2)
    for x in (-.052, .052): p.put(prism([(-.09, .07), (.08, .07), (.094, .082), (-.095, .082)], .005, 'x', x), tape, .001, 1)
    # the eye in front, its hood, and two little lamps
    p.put(lathe([(.027, .08), (.027, .112), (.023, .118), (.021, .112), (.02, .106)], 'z', (0, .076, 0), 30), dark, .001, 1); p.put(ball(.0205, (0, .076, .098), 22, (1, 1, .7)), glass, soft=True)
    for x in (-.037, .037): p.put(lathe([(.0075, .1), (.009, .108), (.006, .109)], 'z', (x, .064, 0), 16), bright); p.put(ball(.006, (x, .064, .107), 12), Mat('#fff4d8', .2, 0), soft=True)
    p.put(tube([(-.03, .11, -.075), (-.034, .16, -.085), (-.036, .225, -.092)], .0022, 8), dark, soft=True); p.put(ball(.0045, (-.036, .227, -.092), 10), rubber, soft=True)
    p.put(box((.05, .008, .03), (.0, .117, -.045)), dark, .002, 1); p.put(cyl(.004, .004, 'y', (.012, .122, -.045), 10), red)
    for x in (-1, 1):
        for z in (-.068, .068): p.put(cyl(.008, .03, 'x', (x * .058, .043, z), 14), steel)
    w = Part('rover_wheel')
    tyre = lathe([(.03, -.017), (.041, -.016), (.044, -.008), (.044, .008), (.041, .016), (.03, .017)], 'x', (0, 0, 0), 30)
    cut(tyre, *[move(box((.014, .007, .0065), (s * .013, .0425, 0)), (0, 0, 0), (k * 24 + (12 if s > 0 else 0), 0, 0)) for k in range(15) for s in (1, -1)]); w.put(tyre, rubber)
    w.put(lathe([(.029, -.014), (.031, -.012), (.031, .012), (.029, .014)], 'x', (0, 0, 0), 26), tape, .001, 1); w.put(lathe([(.011, -.019), (.011, .019)], 'x', (0, 0, 0), 14), dark, .002, 1)
    return [p, w]

def frag():
    p = Part('frag')
    b = lathe([(.014, -.033), (.024, -.03), (.031, -.018), (.0325, 0), (.03, .018), (.021, .03), (.013, .034)], 'y', (0, 0, 0), 32)
    cut(b, *[torus((0, y, 0), .0335, .0016, 'y', 32, 6) for y in (-.012, .004, .018)]); p.put(b, olive, .0008, 1)
    p.put(cyl(.0115, .02, 'y', (0, .041, 0), 20), dark, .0015, 1); p.put(prism([(-.008, .05), (.012, .05), (.024, .038), (.034, -.012), (.031, -.012), (.02, .034), (.01, .045), (-.008, .045)], .012), steel, .001, 1); p.put(torus((.014, .044, 0), .01, .0013, 'x', 24, 6), bright, soft=True)
    return p
def stun():
    p = Part('stun')
    b = lathe([(.02, -.05), (.021, -.048), (.021, .046), (.02, .048)], 'y', (0, 0, 0), 32); cut(b, *[move(cyl(.0052, .06, 'x', (0, y, 0), 14), (0, 0, 0), (0, k * 60, 0)) for y in (-.028, 0, .028) for k in range(3)]); p.put(b, dark, .0008, 1)
    p.put(cyl(.0145, .092, 'y', (0, 0, 0), 20), Mat('#c9ccd0', .3, 1)); p.put(lathe([(.0225, -.057), (.0225, -.05), (.02, -.048)], 'y', (0, 0, 0), 6), dark, .001, 1); p.put(lathe([(.0225, .046), (.0225, .053), (.0125, .056), (.0115, .068)], 'y', (0, 0, 0), 24), dark, .001, 1)
    p.put(prism([(-.008, .073), (.012, .073), (.025, .06), (.032, .0), (.029, .0), (.021, .056), (.01, .067), (-.008, .067)], .012), steel, .001, 1); p.put(torus((.014, .066, 0), .01, .0013, 'x', 24, 6), bright, soft=True)
    return p
def can():
    p = Part('can')
    p.put(lathe([(.028, -.062), (.031, -.06), (.031, .054), (.028, .058), (.012, .06)], 'y', (0, 0, 0), 34), tape, .001, 1); p.put(cyl(.0314, .02, 'y', (0, .02, 0), 34), Mat('#cfd3d4', .6, 0)); p.put(cyl(.0314, .008, 'y', (0, -.03, 0), 34), olive)
    p.put(cyl(.0115, .018, 'y', (0, .067, 0), 18), dark, .001, 1); p.put(prism([(-.008, .08), (.014, .08), (.032, .066), (.041, .0), (.038, .0), (.028, .061), (.012, .074), (-.008, .074)], .012), steel, .001, 1)
    for k in range(4): p.put(cyl(.0035, .003, 'y', (math.cos(k * 1.571) * .02, .0585, math.sin(k * 1.571) * .02), 10), dark)
    return p
def puck():
    p = Part('puck')
    p.put(lathe([(.056, 0), (.06, .004), (.06, .018), (.052, .027), (.03, .029)], 'z', (0, 0, 0), 40), poly, .002, 2)
    for k in range(6): a = k * math.pi / 3; p.put(box((.017, .006, .02), (math.cos(a) * .058, math.sin(a) * .058, .011), (0, 0, math.degrees(a) + 90)), yellow, .0015, 1)
    p.put(prism(rrect(.042, .024, .003, 0, .006), .005, 'z', .031), dark, .001, 1); p.put(cyl(.005, .006, 'z', (.012, -.018, .031), 14), red, .001, 1); p.put(tube([(-.03, -.02, .026), (-.036, .0, .034), (-.028, .022, .026)], .0022, 8), red, soft=True)
    return p
def eye():
    p = Part('eye')
    p.put(lathe([(.03, 0), (.034, .003), (.034, .01), (.026, .015)], 'z', (0, 0, 0), 32), rubber, .001, 1); p.put(ball(.03, (0, 0, .032), 28), poly, soft=True); p.put(lathe([(.014, .055), (.016, .062), (.012, .066), (.011, .06)], 'z', (0, 0, 0), 26), dark); p.put(ball(.0112, (0, 0, .057), 18, (1, 1, .6)), glass, soft=True); p.put(ball(.003, (.0, .02, .054), 10), red, soft=True)
    return p
def cam():
    """one of the building's own: a dome on a bracket, up a wall or a post"""
    p = Part('cam')
    p.put(box((.09, .12, .018), (0, .02, .0)), paper, .004, 2); p.put(tube([(0, .03, .0), (0, .05, .05), (0, .035, .1)], .014, 14), paper, soft=True)
    p.put(lathe([(.03, .03), (.058, .024), (.062, .004), (.058, .0)], 'y', (0, 0, .11), 36), paper, .002, 2); d = lathe([(.05, .001), (.049, -.016), (.04, -.035), (.024, -.046), (.006, -.05)], 'y', (0, 0, .11), 36); p.put(d, glass, soft=True)
    return p
def jam():
    p = Part('jam')
    p.put(box((.2, .15, .13), (0, .095, 0)), olive, .012, 3); p.put(box((.17, .11, .012), (0, .1, .066)), poly, .003, 2)
    for k in range(6): p.put(box((.05, .004, .004), (-.045, .07 + k * .011, .0735)), dark)
    p.put(lathe([(.017, 0), (.015, .012), (.013, .013)], 'z', (.03, .125, .071), 24), bright, .001, 1); p.put(lathe([(.017, 0), (.015, .012), (.013, .013)], 'z', (.03, .075, .071), 24), bright, .001, 1); p.put(cyl(.005, .005, 'z', (.066, .14, .073), 12), red)
    for x, l in ((-.07, .26), (-.025, .32), (.02, .32), (.065, .26)): p.put(lathe([(.009, .165), (.009, .185), (.0055, .19), (.0045, .165 + l), (.003, .168 + l)], 'y', (x, 0, -.02), 16), rubber, .0005, 1)
    p.put(tube([(-.075, .165, .04), (-.06, .2, .04), (.06, .2, .04), (.075, .165, .04)], .006, 10), rubber, soft=True)
    for x in (-.08, .08): p.put(box((.03, .022, .12), (x, .011, 0)), rubber, .004, 2)
    return p
def trap():
    """on a door frame, its beam along +z"""
    p = Part('trap')
    p.put(box((.075, .13, .05), (0, 0, .025)), olive, .006, 3); p.put(box((.06, .04, .004), (0, -.03, .052)), yellow, .001, 1)
    for y in (.02, .045): p.put(cyl(.012, .016, 'z', (0, y, .056), 20), dark, .001, 1); p.put(ball(.0085, (0, y, .062), 14, (1, 1, .5)), red if y < .03 else glass, soft=True)
    for y in (-.052, .056): p.put(cyl(.005, .004, 'z', (.026, y, .051), 10), bright)
    p.put(tube([(-.037, -.04, .02), (-.055, -.02, .02), (-.05, .03, .02), (-.037, .04, .02)], .003, 8), red, soft=True)
    return p
def lance():
    """a burning lance: a frame of clay-packed channel round a hose of thermite, on four magnets"""
    p = Part('lance')
    for a, b in (((-.4, -.62), (-.4, .62)), ((.4, -.62), (.4, .62)), ((-.4, .62), (.4, .62)), ((-.4, -.62), (.4, -.62))):
        x0, x1, y0, y1 = min(a[0], b[0]) - .022, max(a[0], b[0]) + .022, min(a[1], b[1]) - .022, max(a[1], b[1]) + .022
        p.put(bar((x0, y0, 0), (x1, y1, .034)), steel, .004, 2); p.put(bar((x0 + .009, y0 + .009, .03), (x1 - .009, y1 - .009, .044)), clay, .004, 2)
    for x in (-.4, .4):
        for y in (-.62, .62): p.put(cyl(.038, .03, 'z', (x, y, .05), 24), dark, .004, 2); p.put(cyl(.02, .01, 'z', (x, y, .068), 18), yellow, .002, 1)
    p.put(bar((-.4, -.02, .008), (.4, .02, .026)), steel, .003, 1); p.put(box((.2, .15, .06), (0, 0, .05)), yellow, .008, 3); p.put(box((.1, .04, .004), (-.03, .035, .081)), glass, .001, 1); p.put(cyl(.012, .012, 'z', (.06, .035, .085), 18), red, .001, 1)
    p.put(tube([(-.1, -.02, .05), (-.22, -.06, .055), (-.32, -.3, .05), (-.38, -.55, .05)], .007, 10), rubber, soft=True); p.put(tube([(.1, .02, .05), (.24, .06, .055), (.32, .32, .05), (.38, .56, .05)], .007, 10), rubber, soft=True)
    return p
def charge(name='charge', w=.38, h=.72):
    p = Part(name)
    fr = [(-w, -h), (w, -h), (w, h), (-w, h)]
    p.put(tube([(x, y, .018) for x, y in fr], .014, 12, True, 1), clay, soft=True); p.put(tube([(x * .985, y * .99, .032) for x, y in fr], .004, 8, True, 1), red, soft=True)
    for x, y in fr: p.put(box((.09, .05, .012), (x * .93, y * .95, .026), (0, 0, 45 if x * y < 0 else -45)), tape, .002, 1)
    for y in ((-h * .33, h * .33) if h > .5 else (0,)): p.put(box((w * 2, .024, .004), (0, y, .01)), tape, .001, 1)
    p.put(box((.11, .07, .034), (0, 0, .024)), poly, .005, 2); p.put(cyl(.006, .006, 'z', (.034, .018, .043), 12), red); p.put(tube([(-.05, .01, .03), (-w * .6, h * .3, .03), (-w, h * .5, .028)], .0035, 8), red, soft=True)
    return p
def barb():
    p = Part('barb'); r = random.Random(5)
    for c in range(3):
        pts, n = [], 150
        for k in range(n):
            a = k * .42 + c * 2.1; x = (k / n - .5) * 1.7; z = (c - 1) * .42 + math.sin(k * .05 + c) * .07
            pts.append((x + r.uniform(-.008, .008), .19 + math.sin(a) * .18, z + math.cos(a) * .18))
        p.put(tube(pts, .0032, 5, False, 1), wire, soft=True)
        for k in range(2, n, 2):
            q = Vector(pts[k]); d = Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))).normalized() * .017
            if q.y > .02: p.put(tube([q - d, q + d], .0014, 4, False, 1), wire, soft=True)
    return p
def cover():
    """stands along x, looks along z"""
    p = Part('cover')
    pl = prism([(-.6, .03), (.6, .03), (.6, .98), (.5, 1.1), (-.5, 1.1), (-.6, .98)], .022, 'z', 0); cut(pl, bar((-.2, .84, -.1), (.2, .93, .1))); p.put(pl, dark, .003, 2)
    p.put(bar((-.215, .828, -.022), (.215, .942, -.013)), glass, .002, 1)
    for x in (-.54, .54): p.put(bar((x - .022, .05, -.034), (x + .022, .97, -.01)), steel, .004, 2)
    for y in (.16, .7): p.put(bar((-.52, y - .024, -.034), (.52, y + .024, -.01)), steel, .004, 2)
    for x in (-.4, .4):
        p.put(tube([(x, .68, -.03), (x, .3, -.2), (x, .02, -.3)], .013, 12, False, 1), steel, soft=True); p.put(box((.1, .02, .1), (x, .01, -.3)), rubber, .004, 2); p.put(box((.12, .03, .1), (x, .015, 0)), rubber, .004, 2)
    p.put(tube([(-.12, .45, -.03), (-.12, .47, -.08), (.12, .47, -.08), (.12, .45, -.03)], .01, 12), rubber, soft=True)
    bolts(p, [(x, y, .011) for x in (-.54, .54) for y in (.12, .4, .68, .94)] + [(x, y, .011) for x in (-.3, 0, .3) for y in (.16, .7)], .012)
    p.put(prism([(-.56, .36), (.56, .36), (.56, .4), (-.56, .4)], .002, 'z', .0125), yellow)
    return p
def reader():
    """Juno's, in the left hand: a paddle with a screen; the grip at the origin, the screen towards -z"""
    p = Part('reader')
    p.put(prism(rrect(.034, .11, .012, 0, -.03), .026, 'z'), rubber, .005, 3); p.put(prism(rrect(.13, .1, .012, 0, .075), .026, 'z'), poly, .005, 3); p.put(box((.108, .074, .003), (0, .08, -.0135)), glass, .001, 1)
    for k in range(3): p.put(cyl(.005, .004, 'z', (-.03 + k * .03, .034, -.0145), 12), red if not k else tape, .0006, 1)
    p.put(lathe([(.03, .013), (.034, .02), (.03, .028), (.012, .024)], 'z', (0, .078, 0), 30), dark, .001, 1)
    return p

def tin():
    """a power-up: a hard case with corner guards, a carrying handle and two latches. Its band is white: the game lights it in the colour of what is inside"""
    p = Part('tin'); shell = Mat('#2b2f31', .55, 0, wear=.5, grime=.4, bare='#7c8184'); band = Mat('#e8e6df', .5, 0, grime=.2)
    p.put(box((.42, .15, .26), (0, .085, 0)), shell, .018, 3); p.put(box((.42, .09, .26), (0, .215, 0)), shell, .018, 3)
    p.put(box((.428, .022, .268), (0, .166, 0)), band, .003, 1)
    for x in (-.198, .198):
        for z in (-.118, .118): p.put(box((.05, .25, .05), (x, .135, z)), dark, .01, 2)
    for x in (-.11, .11): p.put(box((.05, .075, .014), (x, .165, .134)), bright, .003, 2); p.put(box((.034, .02, .012), (x, .14, .143)), steel, .002, 1)
    p.put(tube([(-.075, .258, 0), (-.066, .3, 0), (.066, .3, 0), (.075, .258, 0)], .011, 10), rubber, soft=True)
    for x in (-.075, .075): p.put(box((.03, .012, .04), (x, .262, 0)), steel, .002, 1)
    return p
def leg():
    """the boot that goes through a wall, seen by whoever's it is: the sole at the origin looking along -z, the shin going back along +z"""
    p = Part('leg'); cloth = Mat('#3a4038', .95, 0, grime=.5); hide = Mat('#2a241f', .6, 0, wear=.5, grime=.6, bare='#5d5147')
    p.put(prism([(-.052, 0), (-.05, .1), (-.036, .2), (.0, .245), (.036, .2), (.044, .1), (.042, 0), (.0, -.03)], .026, 'z', .012), rubber, .005, 2)
    for k in range(7): p.put(box((.08, .012, .012), (-.004, -.005 + k * .034, -.004)), rubber, .002, 1)
    p.put(lathe([(.044, .02), (.05, .05), (.047, .1), (.02, .125)], 'z', (-.002, .165, 0), 24), hide, .003, 2)
    p.put(capsule((0, .13, .07), (0, .03, .085), .045, .05), hide, soft=True); p.put(capsule((0, .025, .06), (0, .04, .22), .05, .052), hide, soft=True)
    p.put(lathe([(.057, .2), (.06, .215), (.06, .25), (.056, .26)], 'z', (0, .04, 0), 26), hide, .002, 1)
    for k in range(5): p.put(tube([(-.028, .1 - k * .004, .045 + k * .034), (0, .118 - k * .009, .05 + k * .034), (.028, .1 - k * .004, .045 + k * .034)], .0032, 6), tape, soft=True)
    p.put(lathe([(.062, .25), (.072, .27), (.078, .36), (.086, .5), (.098, .72)], 'z', (0, .042, 0), 26), cloth, .002, 1)
    for z in (.275, .3, .33): p.put(torus((0, .042, z), .071 + (z - .275) * .1, .0055, 'z', 26, 8), cloth, soft=True)
    return p

todo = dict(safe=safe, drill=drill, rover=rover, frag=frag, stun=stun, can=can, puck=puck, eye=eye, cam=cam, jam=jam, trap=trap, lance=lance, charge=charge, pop=lambda: charge('pop', .26, .34), barb=barb, cover=cover, reader=reader, tin=tin, leg=leg)
parts = []
for k, f in todo.items():
    if only and k not in only: continue
    g = f(); g = g if isinstance(g, list) else [g]
    for q in g: q.near = [o for r in g if r is not q for o, *_ in r.items]
    for q in g:
        for o, *_ in q.items: aside(o)
    parts += g
    print('MADE', k, flush=True)
if sheetdir:
    os.makedirs(sheetdir, exist_ok=True)
    main = [Part(k) for k in todo if not only or k in only]
    for m in main:
        for q in parts:
            if q.name.split('_')[0] == m.name: m.items += q.items
    sheet(main, os.path.join(sheetdir, 's'), (.55, .45, 1), cell=(520, 400))
if '--sheetonly' not in sys.argv: pack(parts, 'public/kickplate/gear' if not only else os.path.join(sheetdir or '/tmp', 'part'), ao_reach=.09)
