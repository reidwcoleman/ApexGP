# Kickplate's guns, hands and gear: made-up designs. blender -b -P tools/kickplate/blend/arms.py -- [name ...] [--sheet DIR]
# A gun points along +z with its grip at the origin; the shooter's right is -x. Parts called x_mag, x_bolt, x_pump move.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
sheetdir = argv.pop(argv.index('--sheet') + 1) if '--sheet' in argv else None
only = [a for a in argv if not a.startswith('--')]
clear()

steel = Mat('#3b3e42', .42, 1, wear=.75, grime=.75, bare='#a9abad'); park = Mat('#2c2e30', .55, 1, wear=.55, grime=.8, bare='#8d8f91')
bolt = Mat('#8f9193', .28, 1, wear=.3); poly = Mat('#232426', .66, 0, wear=.35, grime=.7, bare='#4b4d50'); rubber = Mat('#1a1b1c', .92, 0, grime=.7)
tan = Mat('#7d6b4f', .62, 0, wear=.4, grime=.75, bare='#a8977a'); olive = Mat('#4d5443', .64, 0, wear=.4, grime=.75, bare='#79806c')
brass = Mat('#a9793a', .3, 1); red = Mat('#7a2a22', .5, 0); glass = Mat('#18252b', .08, 0, grime=.3)
walnut = Mat('#5a3620', .48, 0, wear=.45, grime=.7, bare='#8a5c38')
parts = []
def grain(p):
    """walnut: long figure along the stock"""
    a = noise.noise(Vector((p.x * 26, p.y * 60, p.z * 5))) * .5 + noise.noise(Vector((p.x * 90, p.y * 260, p.z * 11))) * .5
    k = .5 + a * .75
    return [lin('#3f2413')[i] * (1 - k) + lin('#7d4f2c')[i] * k for i in range(3)]

def rail(z0, z1, y, w=.021):
    """a slotted rail"""
    n = round((z1 - z0) / .01)
    base = bar((-w * .36, y - .004, z0), (w * .36, y + .003, z1))
    teeth = [prism([(-w / 2, y + .0055), (-w * .36, y + .002), (w * .36, y + .002), (w / 2, y + .0055), (w * .42, y + .0085), (-w * .42, y + .0085)], .0055, 'z', z0 + (k + .5) * (z1 - z0) / n) for k in range(n)]
    return join(base, *teeth)

def screw(at, r=.003, axis='x', h=.002):
    s = cyl(r, h, axis, at, 14)
    d = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]
    k = sum(1 for _ in [0]) and (1 if at[{'x': 0, 'y': 1, 'z': 2}[axis]] >= 0 else -1)
    return cut(s, cyl(r * .5, h, axis, [at[i] + d[i] * k * h * .6 for i in range(3)], 6))

def pistolgrip(p, m=poly, k=1.):
    o = prism(smooth_pts([(-.017, .024), (.019, .024), (.014, .004), (.0165, -.012), (.0075, -.032), (.0095, -.05), (-.002, -.088), (-.03, -.09), (-.041, -.082), (-.034, -.05), (-.026, -.02), (-.03, .004)], 60), .029)
    bevel(o, .0085, 4, 50)
    lines = [bar((s * .0128 if s > 0 else -.0155, -.018 - i * .0068, -.034 - i * .0012), (.0155 if s > 0 else -.0128, -.0152 - i * .0068, .008 - i * .001)) for s in (1, -1) for i in range(9)]
    cut(o, *lines)
    p.put(scale(o, (k, k, k)), m)

def trigger(p, k=1., m=steel):
    g = prism([(.012, .026), (.012, .02), (.02, -.006), (.032, -.0165), (.056, -.0175), (.068, -.008), (.072, .026), (.0685, .026), (.0655, -.0055), (.0545, -.0145), (.033, -.0135), (.0235, -.0045), (.0165, .021), (.0165, .026)], .012)
    p.put(scale(g, (k, k, k)), m, .0012, 1)
    t = prism(smooth_pts([(.036, .028), (.044, .028), (.0425, .012), (.0465, .002), (.0425, -.0085), (.0395, -.007), (.0405, .002), (.0375, .012)], 24), .007)
    p.put(scale(t, (k, k, k)), bolt if m is steel else steel, .001, 1)

def dotsight(p, y, z):
    body = prism(rrect(.05, .046, .011, 0, y + .032), .036, 'z', z)
    cut(body, prism(rrect(.0375, .034, .007, 0, y + .0325), .06, 'z', z), bar((-.03, y + .052, z - .011), (.03, y + .06, z + .011)))
    p.put(body, park, .0016)
    p.put(prism([(z - .03, y - .001), (z + .03, y - .001), (z + .026, y + .013), (z - .026, y + .013)], .03), park, .0016)
    for s in (1, -1): p.put(cyl(.0055, .006, 'x', (s * .0175, y + .005, z - .012 * s), 14), steel, .0008, 1)
    p.put(cut(cyl(.0075, .009, 'x', (-.0285, y + .03, z), 20), *[box((.02, .0012, .002), (-.029, y + .03 + math.sin(a) * .0078, z + math.cos(a) * .0078)) for a in [i * math.pi / 5 for i in range(10)]]), park, .0005, 1)
    p.put(prism(rrect(.006, .012, .002, .0, y + .012), .008, 'z', z + .021), glass)

# ------------------------------------------------------------------ Corrie 5, a carbine
def carbine():
    p = Part('carbine')
    up = prism([(-.092, .054), (.166, .054), (.166, .084), (.158, .0905), (-.082, .0905), (-.094, .08)], .036)
    cut(up, bar((-.03, .0605, .038), (-.0145, .0795, .098)))
    p.put(up, steel, .0022)
    p.put(prism([(.032, .057), (.024, .064), (.024, .076), (.031, .0795), (.031, .082), (.018, .077), (.018, .062), (.028, .055)], .007, 'x', -.0205), steel, .001, 1)   # the shell deflector
    low = prism([(-.08, .055), (.142, .055), (.148, .03), (.138, .004), (.066, .004), (.06, .024), (.005, .026), (-.03, .022), (-.078, .034)], .031)
    cut(low, bar((-.0125, -.02, .078), (.0125, .04, .13)), *[bar((s * .0155 - .0016, .012 + i * .008, .082), (s * .0155 + .0016, .0155 + i * .008, .128)) for s in (1, -1) for i in range(3)])
    p.put(low, steel, .0024)
    for z, y in ((-.062, .046), (.13, .047), (.012, .034), (.05, .036)):
        for s in (1, -1): p.put(cyl(.0034, .0012, 'x', (s * .0158, y, z), 14), bolt, .0003, 1)
    p.put(box((.005, .0055, .021), (.0168, .037, -.012), (18, 0, 0)), park, .001); p.put(cyl(.0052, .004, 'x', (.0166, .037, -.02), 16), park, .0006, 1)
    p.put(box((.004, .011, .009), (-.0168, .036, .066)), park, .001); p.put(box((.0035, .024, .01), (.0166, .04, .067), (-10, 0, 0)), park, .001)
    p.put(join(bar((-.012, .0845, -.104), (.012, .0915, -.08)), box((.03, .0065, .01), (0, .088, -.106))), park, .0012)
    # the fore-end: eight-sided, with long slots on five sides
    hg = prism([(-.021, .046), (-.012, .036), (.012, .036), (.021, .046), (.021, .078), (.013, .088), (-.013, .088), (-.021, .078)], .262, 'z', .299)
    cut(hg, cyl(.0145, .3, 'z', (0, .062, .3), 24), *[prism(rrect(.036, .0085, .004, .205 + k * .048, .062), .06, 'x') for k in range(5)], *[prism(rrect(.0085, .036, .004, 0, .205 + k * .048), .02, 'y', .036) for k in range(5)],
        *[box((.012, .0065, .03), (s * .0185, .0835, .205 + k * .048), (0, 0, s * 42)) for s in (1, -1) for k in range(5)])
    p.put(hg, tan, .0018)
    p.put(lathe([(.0165, .158), (.0185, .16), (.0185, .172), (.0165, .174)], 'z', (0, .062, 0), 20), park)
    p.put(rail(-.075, .425, .0925), park)
    p.put(lathe([(.0095, .15), (.0095, .4), (.0082, .405), (.0082, .52)], 'z', (0, .062, 0), 24), steel)
    p.put(prism([(.44, .046), (.468, .046), (.468, .078), (.462, .083), (.446, .083), (.44, .078)], .022), park, .002)
    mb = lathe([(.0095, .512), (.0125, .516), (.0125, .556), (.0112, .56)], 'z', (0, .062, 0), 24)
    p.put(cut(mb, cyl(.0048, .03, 'z', (0, .062, .555), 16), *[box((.04, .0055, .007), (0, .064, .526 + k * .0115), (0, 0, a)) for k in range(3) for a in (0, 0)][::2], *[box((.0045, .02, .007), (0, .0735, .526 + k * .0115)) for k in range(3)]), park, .0007, 1)
    # the stock, on its tube
    p.put(lathe([(.0165, -.104), (.0165, -.098), (.0128, -.096), (.0128, -.25)], 'z', (0, .07, 0), 22), park)
    st = prism([(-.168, .09), (-.19, .1), (-.3, .1), (-.306, .092), (-.306, -.03), (-.296, -.034), (-.272, -.026), (-.2, .04), (-.168, .046)], .034)
    cut(st, prism([(-.21, .05), (-.284, .05), (-.284, -.004)], .06), prism(rrect(.03, .008, .003, -.236, .088), .06), cyl(.0128, .2, 'z', (0, .07, -.2), 22))
    p.put(st, poly, .0045, 3)
    pad = prism(smooth_pts([(-.306, .1), (-.317, .098), (-.32, .06), (-.318, .0), (-.314, -.034), (-.305, -.034), (-.305, .03)], 42), .034)
    p.put(cut(pad, *[bar((-.03, -.02 + k * .013, -.33), (.03, -.0155 + k * .013, -.3145)) for k in range(9)]), rubber, .002)
    p.put(tube([(-.004, .034, -.298), (-.004, .022, -.262), (.004, .022, -.262), (.004, .034, -.298)], .0022, 8, True), steel, soft=True)
    pistolgrip(p); trigger(p); dotsight(p, .099, .06)
    fg = lathe([(.0135, 0), (.0165, .006), (.0155, .03), (.0175, .06), (.0165, .074), (.012, .08)], 'y', (0, -.044, .395), 22)
    p.put(cut(fg, *[torus((0, -.036 + k * .009, .395), .0185, .0018) for k in range(6)]), poly)
    m = Part('carbine_mag')
    pts = smooth_pts([(.079, .022), (.129, .022), (.131, -.04), (.14, -.09), (.154, -.132), (.107, -.146), (.093, -.1), (.083, -.045)], 48)
    b = bevel(prism(pts, .0235), .003, 3, 50)
    cut(b, *[prism([(.086 + j * .0145, .0), (.09 + j * .0145, .0), (.0965 + j * .0145, -.06), (.112 + j * .0145, -.118), (.108 + j * .0145, -.118), (.092 + j * .0145, -.06)], .003, 'x', s * .0117) for s in (1, -1) for j in range(3)])
    m.put(b, poly)
    m.put(prism([(.104, -.142), (.158, -.127), (.1615, -.136), (.1045, -.1535)], .027), poly, .002)
    c = Part('carbine_bolt')
    c.put(bar((-.0172, .0615, .036), (-.0085, .0785, .1)), bolt, .0015); c.put(cyl(.0042, .02, 'x', (-.026, .071, .032), 16), park, .001, 1)
    return [p, m, c]

def torus(at, R, r, axis='y', seg=26):
    pts = [(math.cos(2 * math.pi * k / seg) * R, math.sin(2 * math.pi * k / seg) * R) for k in range(seg)]
    return tube([{'y': (at[0] + a, at[1], at[2] + b), 'z': (at[0] + a, at[1] + b, at[2]), 'x': (at[0], at[1] + a, at[2] + b)}[axis] for a, b in pts], r, 8, True, 1)

# ------------------------------------------------------------------ Wasp 9, a tube of a submachine gun
def smg():
    p = Part('smg')
    rec = lathe([(.018, -.094), (.0215, -.09), (.0215, .17), (.0235, .172), (.0235, .19)], 'z', (0, .062, 0), 32)
    cut(rec, box((.02, .017, .052), (-.0215, .066, .085)), box((.02, .0055, .1), (-.02, .08, .06)), *[box((.0022, .012, .0035), (0, .0825, -.08 + k * .008)) for k in range(0)])
    p.put(rec, steel, .001, 1)
    p.put(cut(lathe([(.0165, -.106), (.0195, -.104), (.0195, -.092)], 'z', (0, .062, 0), 26), *[box((.003, .05, .02), (math.sin(a) * .0205, .062 + math.cos(a) * .0205, -.1), (0, 0, -math.degrees(a))) for a in [k * math.pi / 5 for k in range(10)]]), park)
    low = prism([(-.07, .047), (.096, .047), (.098, .028), (.09, .02), (-.03, .02), (-.066, .03)], .032)
    p.put(low, poly, .003, 3)
    well = prism(rrect(.034, .046, .005, 0, .118), .05, 'y', .022)
    p.put(cut(well, box((.021, .09, .034), (0, .02, .118)), *[box((.003, .004, .03), (s * .017, .008 + k * .008, .118)) for s in (1, -1) for k in range(4)]), steel, .0015)
    sh = lathe([(.0235, .19), (.0275, .194), (.0275, .312), (.025, .316)], 'z', (0, .062, 0), 32)
    cut(sh, cyl(.0215, .2, 'z', (0, .062, .25), 26), *[cyl(.0062, .08, 'x', (0, 0, 0), 16) if False else move(cyl(.0062, .08, 'x', (0, 0, 0), 16), (0, .062, .212 + k * .0205), (0, 0, a + (k % 2) * 22.5)) for k in range(5) for a in (0, 45, 90, 135)])
    p.put(sh, park, .0008, 1)
    p.put(lathe([(.0088, .18), (.0088, .33), (.0105, .331), (.0105, .344), (.009, .346)], 'z', (0, .062, 0), 22), steel)
    p.put(cut(prism([(.29, .086), (.306, .086), (.303, .1), (.296, .1)], .006), box((.002, .02, .02), (.004, .11, .3))), park, .0008, 1)
    p.put(rail(-.03, .13, .0865), park)
    wire = [(.0165, .058, -.085), (.0165, .06, -.24), (.0165, .058, -.286), (.0165, .045, -.297), (.0165, -.045, -.303), (.0125, -.056, -.303), (-.0125, -.056, -.303), (-.0165, -.045, -.303), (-.0165, .045, -.297), (-.0165, .058, -.286), (-.0165, .06, -.24), (-.0165, .058, -.085)]
    p.put(tube(wire, .0042, 12, False, 4), steel, soft=True)
    p.put(cut(prism(rrect(.036, .1, .008, 0, -.005), .01, 'z', -.305), *[bar((-.03, -.045 + k * .012, -.32), (.03, -.0405 + k * .012, -.3085)) for k in range(8)]), rubber, .002)
    p.put(prism(rrect(.05, .03, .008, 0, .058), .014, 'z', -.09), park, .002)
    for z, y in ((-.05, .036), (.02, .03), (.07, .034)):
        for s in (1, -1): p.put(screw((s * .0165, y, z)), bolt)
    p.put(box((.004, .005, .018), (.0172, .034, -.012), (-20, 0, 0)), park, .001)
    pistolgrip(p); trigger(p, m=park); dotsight(p, .094, .045)
    m = Part('smg_mag')
    b = bar((-.0095, -.16, .102), (.0095, .02, .134)); bevel(b, .0025, 2)
    cut(b, *[bar((s * .0095 - .001, -.14, .11 + k * .011), (s * .0095 + .001, -.03, .114 + k * .011)) for s in (1, -1) for k in range(2)])
    m.put(b, steel); m.put(bar((-.0115, -.167, .0995), (.0115, -.157, .1365)), park, .0018)
    c = Part('smg_bolt')
    c.put(cyl(.0165, .056, 'z', (0, .0625, .085), 22), bolt, .001, 1); c.put(cyl(.0048, .034, 'x', (-.03, .08, .055), 16), park, .0012, 1)
    return [p, m, c]

# ------------------------------------------------------------------ Harrow 12, a pump gun in walnut
def shotgun():
    p = Part('shotgun')
    r = prism([(-.082, .044), (-.06, .032), (.12, .026), (.135, .03), (.135, .088), (.126, .092), (-.03, .092), (-.062, .084), (-.084, .066)], .037)
    cut(r, bar((-.03, .056, .018), (-.012, .08, .09)), bar((-.012, .015, .0), (.012, .034, .092)))
    p.put(r, steel, .0032, 3)
    p.put(lathe([(.0118, .125), (.0118, .598), (.0126, .6), (.0126, .622)], 'z', (0, .074, 0), 26), steel)
    b = p.items[-1][0]; cut(b, cyl(.0092, .06, 'z', (0, .074, .61), 20))
    p.put(rail(.02, .12, .0935, .017), park)
    p.put(lathe([(.0128, .125), (.0128, .51), (.0142, .512), (.0142, .536), (.0128, .54)], 'z', (0, .045, 0), 24), steel)
    p.put(cut(prism(rrect(.034, .063, .015, 0, .0605), .014, 'z', .506), cyl(.0119, .05, 'z', (0, .074, .5), 24), cyl(.0129, .05, 'z', (0, .045, .5), 24)), park, .0012)
    p.put(prism([(.604, .085), (.616, .085), (.614, .0955), (.606, .0955)], .005), park, .0008, 1); p.put(ball(.0024, (0, .0965, .61), 12), brass, soft=True)
    st = prism(smooth_pts([(-.07, .086), (-.074, .05), (-.05, .03), (-.066, -.004), (-.094, -.012), (-.12, .006), (-.2, -.014), (-.33, -.05), (-.342, -.044), (-.348, .058), (-.336, .068), (-.2, .066), (-.12, .07)], 104), .04)
    bevel(st, .013, 5, 50)
    cut(st, *[box((.0016, .03, .0012), (s * .0202, .012, -.066 - k * .0062), (a, 0, 0)) for s in (1, -1) for k in range(7) for a in (38, -38)])
    p.put(st, walnut, tint=grain)
    p.put(prism(smooth_pts([(-.341, .069), (-.36, .064), (-.366, .01), (-.358, -.052), (-.338, -.054), (-.346, .0)], 36), .037), rubber, .004, 3)
    trigger(p)
    for z, y in ((-.02, .05), (.075, .044)):
        for s in (1, -1): p.put(screw((s * .019, y, z), .0036), bolt)
    p.put(bar((.0185, .036, -.028), (.0235, .082, .09)), poly, .0014)
    for k in range(5):
        z = -.014 + k * .0236
        p.put(lathe([(.0098, .032), (.0098, .044), (.0093, .045), (.0093, .096), (.0082, .099)], 'y', (.0335, 0, z), 18), red); p.put(lathe([(.0106, .028), (.0106, .031), (.0099, .032), (.0099, .044)], 'y', (.0335, 0, z), 18), brass)
        p.put(cut(prism(rrect(.0245, .021, .006, .033, z), .012, 'y', .062), cyl(.0098, .04, 'y', (.0335, .06, z), 18)), rubber)
    m = Part('shotgun_pump')
    f = lathe([(.0165, .24), (.0225, .246), (.0238, .26), (.0238, .385), (.021, .398), (.0165, .4)], 'z', (0, .045, 0), 30)
    scale(f, (1, 1, 1)); cut(f, *[torus((0, .045, .262 + k * .0125), .025, .0024, 'z') for k in range(10)], cyl(.0133, .3, 'z', (0, .045, .32), 24))
    m.put(f, walnut, tint=grain)
    m.put(join(bar((-.0155, .042, .12), (-.0135, .05, .25)), bar((.0135, .042, .12), (.0155, .05, .25))), steel)
    b = Part('shotgun_bolt'); b.put(bar((-.0168, .057, .016), (-.006, .079, .088)), bolt, .0015)
    return [p, m, b]

# ------------------------------------------------------------------ Lantern 7, a long rifle in a thumbhole stock
def dmr():
    p = Part('dmr')
    st = prism(smooth_pts([(-.342, .076), (-.24, .078), (-.13, .08), (-.09, .056), (.0, .052), (.2, .052), (.36, .054), (.392, .048), (.388, .03), (.3, .02), (.16, .014), (.06, .018), (.0, .012), (-.012, -.03), (-.024, -.082), (-.052, -.086), (-.07, -.07), (-.078, -.03), (-.13, -.026), (-.22, -.034), (-.338, -.06), (-.35, -.05), (-.352, .06)], 150), .042)
    bevel(st, .011, 4, 50)
    cut(st, bevel(prism(smooth_pts([(-.072, .036), (-.12, .04), (-.142, .024), (-.134, .002), (-.09, -.004), (-.068, .012)], 36), .1), .003, 1), bar((-.0165, .04, -.09), (.0165, .1, .17)), cyl(.0135, .4, 'z', (0, .066, .3), 22), bar((-.013, -.03, .078), (.013, .06, .152)),
        *[prism(rrect(.04, .007, .003, .21 + k * .055, .037), .004, 'x', s * .021) for s in (1, -1) for k in range(3)])
    p.put(st, olive)
    p.put(prism([(-.34, .073), (-.2, .077), (-.2, .092), (-.21, .098), (-.33, .096), (-.34, .09)], .03), olive, .005, 3)
    for z in (-.3, -.235):
        for s in (1, -1): p.put(cyl(.007, .004, 'x', (s * .0212, .06, z), 18), park, .001, 1)
    r = prism([(-.096, .05), (.164, .05), (.164, .086), (.156, .0945), (-.09, .0945), (-.1, .084)], .0335)
    cut(r, bar((-.03, .066, .028), (-.0125, .084, .096)), bar((-.0045, .09, -.09), (.0045, .1, -.04)))
    p.put(r, steel, .003, 3)
    fl = lathe([(.0165, .16), (.0165, .19), (.0118, .25), (.0105, .68), (.0112, .684)], 'z', (0, .072, 0), 30)
    cut(fl, *[capsule((math.sin(a) * .0142, .072 + math.cos(a) * .0142, .3), (math.sin(a) * .0135, .072 + math.cos(a) * .0135, .62), .0042, .0042, 10) for a in [k * math.pi / 3 for k in range(6)]])
    p.put(fl, steel)
    mb = lathe([(.0112, .67), (.0152, .674), (.0152, .728), (.0135, .732)], 'z', (0, .072, 0), 26)
    p.put(cut(mb, cyl(.0055, .04, 'z', (0, .072, .725), 16), *[box((.05, .016, .008), (0, .072, .69 + k * .0145), (-18, 0, 0)) for k in range(3)]), park, .001, 1)
    p.put(rail(-.075, .15, .0975), park)
    sc = lathe([(.0195, -.142), (.0212, -.14), (.0212, -.094), (.0185, -.086), (.0152, -.066), (.0152, .1), (.0185, .122), (.0245, .14), (.0245, .214), (.0232, .216)], 'z', (0, .137, 0), 34)
    p.put(cut(sc, cyl(.0215, .02, 'z', (0, .137, .216), 30), cyl(.0175, .014, 'z', (0, .137, -.142), 30), *[box((.0024, .05, .036), (math.sin(a) * .0222, .137 + math.cos(a) * .0222, -.117), (0, 0, -math.degrees(a))) for a in [k * math.pi / 9 for k in range(18)]]), park, .0006, 1)
    p.put(cyl(.0216, .002, 'z', (0, .137, .2065), 30), glass); p.put(cyl(.0176, .002, 'z', (0, .137, -.1355), 30), glass)
    for at, ax in (((0, .158, .018), 'y'), ((-.021, .137, .018), 'x'), ((.02, .137, .018), 'x')):
        t = cyl(.0105, .015, ax, at, 26)
        p.put(t, park, .0012, 1)
    for z in (-.035, .072):
        q = prism([(-.0185, .104), (.0185, .104), (.0185, .112), (.0205, .122), (.0205, .15), (.012, .1565), (-.012, .1565), (-.0205, .15), (-.0205, .122), (-.0185, .112)], .017, 'z', z)
        p.put(cut(q, cyl(.0152, .05, 'z', (0, .137, z), 28)), park, .0014)
        for s in (1, -1): p.put(screw((s * .0205, .14, z), .0026), bolt)
    p.put(cut(prism(smooth_pts([(-.348, .084), (-.366, .078), (-.372, .02), (-.364, -.058), (-.344, -.062), (-.35, .01)], 40), .038), *[bar((-.03, -.045 + k * .013, -.38), (.03, -.04 + k * .013, -.3665)) for k in range(9)]), rubber, .003)
    p.put(join(tube([(.012, .02, .34), (.013, .012, .36), (.013, .008, .56)], .0052, 10), tube([(-.012, .02, .34), (-.013, .012, .36), (-.013, .008, .56)], .0052, 10)), park, soft=True)   # the legs, folded
    for s in (1, -1): p.put(cyl(.0085, .02, 'z', (s * .013, .008, .568), 16), rubber, .002)
    trigger(p)
    m = Part('dmr_mag'); m.put(cut(bar((-.0118, -.036, .08), (.0118, .036, .15)), *[bar((s * .0118 - .0012, -.024, .09 + k * .018), (s * .0118 + .0012, .012, .099 + k * .018)) for s in (1, -1) for k in range(3)]), park, .0022); m.put(bar((-.0135, -.042, .077), (.0135, -.034, .153)), park, .002)
    b = Part('dmr_bolt'); b.put(cyl(.0095, .08, 'z', (-.0105, .075, .06), 20), bolt, .001, 1); b.put(tube([(-.016, .076, .02), (-.03, .072, .018), (-.044, .058, .014)], .0042, 10), bolt, soft=True); b.put(ball(.0085, (-.048, .054, .0125), 16), park, soft=True)
    return [p, m, b]

# ------------------------------------------------------------------ Finch .45
def pistol():
    p = Part('pistol')
    pistolgrip(p, poly, 1.)
    fr = prism([(-.04, .034), (-.026, .018), (.02, .018), (.066, .017), (.146, .021), (.15, .026), (.15, .042), (-.036, .042)], .0265)
    cut(fr, *[bar((-.02, .017, .092 + k * .0125), (.02, .0225, .097 + k * .0125)) for k in range(3)], *[bar((s * .0133 - .0014, .03, .08), (s * .0133 + .0014, .034, .145)) for s in (1, -1)])
    p.put(fr, poly, .002)
    trigger(p, .92, poly)
    p.put(lathe([(.0072, .08), (.0072, .152), (.0066, .154)], 'z', (0, .0585, 0), 22), bolt); cut(p.items[-1][0], cyl(.0056, .02, 'z', (0, .0585, .15), 16))
    p.put(box((.003, .005, .022), (.0142, .039, .002)), park, .0008, 1); p.put(cyl(.0042, .003, 'x', (.0142, .008, .022), 14), park, .0006, 1); p.put(cyl(.0028, .0285, 'x', (0, .03, .036), 12), steel)
    s = Part('pistol_bolt')
    sl = prism([(-.0128, .043), (.0128, .043), (.0128, .066), (.0092, .0745), (-.0092, .0745), (-.0128, .066)], .19, 'z', .055)
    cut(sl, box((.02, .02, .036), (-.0085, .069, .056)), cyl(.0078, .06, 'z', (0, .0585, .14), 20), *[box((.0024, .026, .0024), (q * .0131, .058, -.032 + k * .0052), (12, 0, 0)) for q in (1, -1) for k in range(7)], *[box((.0024, .02, .0024), (q * .0131, .056, .118 + k * .0052), (12, 0, 0)) for q in (1, -1) for k in range(4)], prism([(.151, .04), (.151, .05), (.143, .04)], .05))
    s.put(sl, steel, .0011)
    s.put(bar((-.0068, .063, .041), (.004, .0732, .071)), bolt, .0008, 1)
    s.put(prism([(.128, .074), (.142, .074), (.139, .0805), (.133, .0805)], .0042), park, .0006, 1)
    s.put(cut(prism([(-.038, .074), (-.022, .074), (-.025, .081), (-.036, .081)], .02), box((.0042, .008, .03), (0, .082, -.03))), park, .0008, 1)
    for x in (-.0062, .0062): s.put(cyl(.0013, .001, 'z', (x, .0785, -.0376), 10), Mat('#e8e6d8', .5))
    m = Part('pistol_mag'); m.put(prism([(-.045, -.084), (.002, -.089), (.0035, -.098), (-.046, -.0935)], .026), poly, .002)
    return [p, s, m]

# ------------------------------------------------------------------ hands, in gloves, with a sleeve
glove, pad, cloth = Mat('#4b473a', .9, 0, grime=.8), Mat('#232421', .72, 0, wear=.25, grime=.7, bare='#45463f'), Mat('#4c5442', .95, 0, grime=.75)
def weave(p):
    k = .86 + .2 * noise.noise(p * 40) + (.1 if (int(p.x * 900) + int(p.y * 900) + int(p.z * 900)) % 2 else 0)
    return [c * k for c in cloth.color]
def hide(p):
    k = .9 + .35 * noise.noise(p * 60) + .15 * noise.noise(p * 260)
    return [c * k for c in glove.color]
def arm(p, a, b, r0, r1):
    """a sleeve pushed up into folds"""
    A, B = Vector(a), Vector(b); d = (B - A); L = d.length; d.normalize(); x = d.orthogonal().normalized(); y = d.cross(x)
    v, f, S, N = [], [], 44, 60
    for i in range(N + 1):
        t = i / N; r = r0 + (r1 - r0) * t ** .8
        for s in range(S):
            q = 2 * math.pi * s / S; c = A + d * (t * L) + (x * math.cos(q) + y * math.sin(q)) * r
            w = noise.noise(Vector((c.x * 16, c.y * 16, c.z * 16))) * .0055 + math.sin(t * 34 + 2.2 * math.sin(q + t * 3) + 3 * noise.noise(c * 9)) * .0024 * (1 - .5 * t)
            v.append(c + (x * math.cos(q) + y * math.sin(q)) * (w - (.004 if i == 0 else 0)))
    for i in range(N):
        for s in range(S): f.append((i * S + s, i * S + (s + 1) % S, (i + 1) * S + (s + 1) % S, (i + 1) * S + s))
    f.append(list(range(S)))
    p.put(raw(v, f), cloth, tint=weave, soft=True)
def hand(side):
    p = Part('hand_r' if side > 0 else 'hand_l'); c = []
    cap = lambda *q: c.append(capsule(*q))
    if side > 0:
        c.append(ball(1, (-.027, -.034, -.027), 24, (.0185, .045, .034)))
        cap((-.03, -.004, -.047), (-.004, .018, -.032), .0155, .0125)
        for y, r in ((-.018, .0102), (-.0395, .0103), (-.06, .0095)):
            cap((-.03, y + .002, -.006), (-.0235, y, .028), r * 1.08, r); cap((-.0235, y, .028), (.013, y - .0015, .0305), r, r * .95); cap((.013, y - .0015, .0305), (.0235, y - .003, .009), r * .95, r * .84)
        cap((-.032, .006, -.01), (-.0262, .0155, .026), .0108, .0098); cap((-.0262, .0155, .026), (-.0095, .013, .0425), .0098, .0086)   # the finger on the trigger
        cap((-.002, .02, -.036), (.0205, .014, -.014), .0122, .0104); cap((.0205, .014, -.014), (.0245, .008, .006), .0104, .0088)
        cap((-.031, -.048, -.05), (-.05, -.088, -.115), .027, .0285)
        p.near = []
        knuck, w0, w1, e = [(-.0385, -.018, .006), (-.0385, -.039, .006), (-.0375, -.059, .004)], (-.045, -.078, -.098), (-.05, -.088, -.114), (-.125, -.215, -.39)
    else:
        c.append(ball(1, (.011, -.031, -.004), 24, (.033, .0175, .044)))
        for z, r in ((-.033, .0096), (-.0115, .0103), (.011, .0106), (.0325, .01)):
            cap((.008, -.033, z), (-.0255, -.0195, z + .003), r * 1.1, r); cap((-.0255, -.0195, z + .003), (-.0285, .003, z + .0035), r, r * .95); cap((-.0285, .003, z + .0035), (-.0235, .019, z + .004), r * .95, r * .82)
        cap((.032, -.024, -.016), (.0345, -.002, .012), .0142, .0112); cap((.0345, -.002, .012), (.0305, .014, .034), .0112, .0092)
        cap((.024, -.036, -.03), (.05, -.072, -.094), .026, .0285)
        knuck, w0, w1, e = [(-.004, -.0445, -.034), (-.004, -.0452, -.0115), (-.004, -.0455, .011), (-.004, -.0445, .0325)], (.045, -.065, -.08), (.05, -.073, -.096), (.165, -.215, -.36)
    p.put(fuse(c, .0017, 10, .5, 9000), glove, tint=hide, soft=True)
    for k in knuck: p.put(ball(1, k, 16, (.004, .0085, .0095) if side > 0 else (.0095, .004, .0085)), pad, soft=True)
    W0, W1 = Vector(w0), Vector(w1); d = (W1 - W0).normalized()
    cuff = lathe([(.0295, -.012), (.0318, -.0105), (.0325, .0), (.0318, .0105), (.0295, .012)], 'z', (0, 0, 0), 30)
    cuff.data.transform(Matrix.Translation(W0) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    p.put(cuff, pad, soft=True)
    arm(p, W0 + d * .012, e, .0335, .052)
    return [p]

# ------------------------------------------------------------------ what people wear (in the stance the people are built in: facing +z)
kit, web, hard = Mat('#c9c4b6', .95, 0, grime=.85), Mat('#7e7a70', .9, 0, grime=.8), Mat('#bdb9ac', .7, 0, wear=.5, grime=.8, bare='#e8e4d6')
def stitch(p):
    k = .88 + .14 * noise.noise(p * 30) + .08 * noise.noise(p * 200); return [c * k for c in kit.color]
def helmet():
    p = Part('helmet'); cx, cy, cz = 0, 1.735, .024
    def shell(R, y0, z=0):
        o = ball(1, (cx, cy, cz + z), 44, R)
        cut(o, bar((-.3, 1., -.3), (.3, y0, .3)))
        return o
    s = shell((.121, .112, .147), 1.70)
    # cut up over the ears, and higher in front than behind
    cut(s, *[cyl(.052, .12, 'x', (q * .125, 1.694, .018), 30) for q in (1, -1)], box((.4, .06, .2), (0, 1.692, .15), (-9, 0, 0)))
    cut(s, scale(ball(1, (0, 0, 0), 40, (.113, .105, .139)), (1, 1, 1)) if False else ball(1, (cx, cy - .001, cz), 40, (.114, .105, .14)))
    p.put(s, hard, .0014, 1)
    r = [(-.1165, 1.70 + .012, -.105), (-.121, 1.752, .02), (-.112, 1.748, .085)]
    for q in (1, -1):
        rl = prism([(-.085, 1.752), (.075, 1.758), (.08, 1.768), (.06, 1.778), (-.06, 1.774), (-.088, 1.764)], .01, 'x', q * .1195)
        p.put(cut(rl, prism([(-.07, 1.7605), (.06, 1.766), (.06, 1.7695), (-.07, 1.765)], .005, 'x', q * .1245)), web, .002)
        for z in (-.05, .04): p.put(cyl(.004, .003, 'x', (q * .1255, 1.763 + z * .03, z + .008), 12), pad)
        p.put(tube([(q * .108, 1.71, .075), (q * .088, 1.655, .072), (q * .045, 1.618, .085), (0, 1.612, .092)], .0042, 8), web, soft=True); p.put(tube([(q * .11, 1.70, -.045), (q * .1, 1.665, .02), (q * .085, 1.65, .07)], .0042, 8), web, soft=True)
        # ear cups
        e = lathe([(.026, -.013), (.034, -.008), (.035, .002), (.03, .011), (.02, .014)], 'x', (0, 0, 0), 26); scale(e, (q, 1.12, .92)); p.put(move(e, (q * .108, 1.708, .02)), pad, soft=True)
    m = prism([(-.022, 1.768), (.022, 1.768), (.018, 1.806), (-.018, 1.806)], .012, 'z', .158); move(m, (0, 0, 0)); p.put(m, pad, .003)
    p.put(prism(rrect(.05, .075, .006, 0, .0), .004, 'y', 1.8475), web)
    return [p]
def vest():
    p = Part('vest')
    def plate(z, d, top, bot, w, face):
        """a plate in its cover, bent round the chest"""
        out = [(-w * .5, top - .075), (-w * .36, top), (w * .36, top), (w * .5, top - .075), (w * .5, bot + .02), (w * .45, bot), (-w * .45, bot), (-w * .5, bot + .02)]
        o = prism(out, d, 'z', 0); bevel(o, .011, 3, 40)
        for ax in 'xy':
            bm = bmesh.new(); bm.from_mesh(o.data)
            for k in range(1, 12):
                pos = (-w / 2 + w * k / 12, 0, 0) if ax == 'x' else (0, bot + (top - bot) * k / 12, 0)
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=pos, plane_no=(1, 0, 0) if ax == 'x' else (0, 1, 0))
            bm.to_mesh(o.data); bm.free()
        return o
    def bend(o, z, face):
        for v in o.data.vertices:
            x, y = v.co.x, v.co.y
            v.co.z = z + face * (v.co.z * face - x * x * 1.15 - max(0, y - 1.36) ** 2 * 1.6 + (noise.noise(v.co * 14) * .004))
        o.data.update(); return o
    p.put(bend(plate(0, .04, 1.462, 1.12, .3, 1), .128, 1), kit, tint=stitch, soft=True)
    p.put(bend(plate(0, .044, 1.47, 1.1, .32, -1), -.142, -1), kit, tint=stitch, soft=True)
    for k in range(5):   # webbing across the front and the back
        for z, f, w in ((.15, 1, .285), (-.166, -1, .3)):
            y = 1.15 + k * .036
            if y > 1.34: continue
            t = join(*[box((w / 10, .023, .003), (-w / 2 + w * (j + .5) / 10, y, 0)) for j in range(10)]); p.put(bend(t, z, f), web, soft=True)
    def pouch(x, y, w, h, d, flap=True):
        z = .152 - x * x * 1.15
        o = prism(rrect(w, h, .008, x, y), d, 'z', z + d / 2 - .002, .93); p.put(o, kit, .005, 2, tint=stitch)
        if flap:
            p.put(prism([(z - .002, y + h * .5 + .004), (z + d + .001, y + h * .5 - .002), (z + d + .004, y + h * .12), (z + d - .001, y + h * .12), (z + d - .004, y + h * .44), (z, y + h * .5)], w * .98, 'x', x), kit, .0015, 1, tint=stitch); p.put(box((w * .32, .02, .004), (x, y + h * .16, z + d + .003)), web, .001, 1)
    for x in (-.093, 0, .093): pouch(x, 1.196, .082, .145, .034)
    pouch(-.085, 1.35, .075, .09, .024); p.put(box((.1, .045, .004), (.07, 1.392, .146), (0, 0, 0)), web, .001, 1)
    # the radio, with its wire
    p.put(prism(rrect(.05, .1, .006, -.158, 1.29), .034, 'z', .075), pad, .003); p.put(cyl(.0035, .13, 'y', (-.17, 1.4, .075), 10), pad); p.put(cyl(.007, .02, 'y', (-.148, 1.348, .075), 14), pad)
    p.put(tube([(-.148, 1.35, .08), (-.13, 1.42, .1), (-.09, 1.44, .122)], .003, 8), pad, soft=True)
    for s in (1, -1):
        p.put(tube([(s * .092, 1.45, .105), (s * .098, 1.505, .055), (s * .1, 1.522, -.02), (s * .098, 1.5, -.085), (s * .092, 1.452, -.13)], .011, 12, False, 6), kit, tint=stitch, soft=True); [setattr(v.co, 'x', s * .097 + (v.co.x - s * .097) * 2.3) for v in p.items[-1][0].data.vertices]
        sd = [bar((s * .148 - .014, 1.13 + k * .052, -.12), (s * .148 + .014, 1.168 + k * .052, .1)) for k in range(3)]
        for q in sd:
            for v in q.data.vertices: v.co.x += s * (.032 - (v.co.z + .01) ** 2 * 3.2)
            p.put(q, web, .003)
    p.put(prism(rrect(.21, .2, .02, 0, 1.27), .05, 'z', -.2, .9), kit, .012, 3, tint=stitch); p.put(tube([(-.03, 1.45, -.172), (0, 1.476, -.182), (.03, 1.45, -.172)], .006, 8), web, soft=True)
    return [p]
def holster():
    p = Part('holster')
    p.put(prism([(-.045, .86), (.04, .86), (.03, .72), (-.0, .705), (-.03, .72)], .034, 'x', -.168), pad, .006, 3); p.put(prism([(-.05, .9), (-.012, .9), (-.006, .845), (-.034, .845)], .026, 'x', -.168), poly, .004)
    for y in (.75, .82): p.put(torus((-.09, y, .0), .096, .008, 'y'), web, soft=True); 
    for o, *_ in p.items[2:]: scale(o, (1, 1, 1))
    p2 = Part('belt'); H = p; p = p2
    b = lathe([(.168, .93), (.171, .934), (.171, .968), (.168, .972)], 'y', (0, 0, 0), 40); scale(b, (1, 1, .74)); p.put(b, web, soft=True)
    for x, z in ((.13, .09), (.158, .045)): p.put(prism(rrect(.05, .085, .008, 0, .945), .03, 'z', 0), kit, .005, 2, tint=stitch); move(p.items[-1][0], (x, 0, z), (0, 55 if x < .15 else 78, 0))
    return [H, p2]

if LITE: _rail = rail; rail = lambda z0, z1, y, w=.021: bar((-w / 2, y - .004, z0), (w / 2, y + .007, z1))
todo = dict(carbine=carbine, smg=smg, shotgun=shotgun, dmr=dmr, pistol=pistol, hand_r=lambda: hand(1), hand_l=lambda: hand(-1), helmet=helmet, vest=vest, holster=holster)
for k, f in todo.items():
    if only and k not in only: continue
    got = f()
    for q in got: q.near = [o for r in got if r is not q for o, *_ in r.items]
    parts += got
if sheetdir:
    os.makedirs(sheetdir, exist_ok=True)
    main = [Part(k) for k in todo if not only or k in only]
    for m in main:
        for q in parts:
            if q.name == m.name or (q.name.split('_')[0] == m.name and m.name in ('carbine', 'smg', 'shotgun', 'dmr', 'pistol')): m.items += q.items
    sheet(main, os.path.join(sheetdir, 's'), (-1, .32, .55))
if LITE: parts = [q for q in parts if q.name.split('_')[0] in ('carbine', 'smg', 'shotgun', 'dmr', 'pistol')]
if '--sheetonly' not in sys.argv: pack(parts, 'public/kickplate/arms_lite' if LITE else 'public/kickplate/arms' if not only else os.path.join(sheetdir or '/tmp', 'part'))
