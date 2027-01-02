# The guns, the sights and the hands of Last Bird Out: made-up designs.  blender -b -P tools/lastbird/blend/guns.py -- [name ...] [--lite] [--sheet DIR]
# A gun points along +z with its grip at the origin; the shooter's right is -x. Parts called x_mag, x_bolt, x_pump move. A sight is
# built on top of a rail (its own y 0) and looked through along z. The shapes' tools, and a few of the pieces, are Kickplate's.
import sys, os
K = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kickplate/blend'); sys.path.insert(0, K); __file__ = os.path.join(K, 'arms.py')
src = open(__file__).read(); exec(compile(src[:src.index('if LITE: _rail = rail')], __file__, 'exec'))
black = Mat('#1d1f21', .5, 1, wear=.6, grime=.8, bare='#8b8d8f'); blued = Mat('#24272b', .38, 1, wear=.5, grime=.8, bare='#9a9c9e'); fde = Mat('#8a7455', .6, 0, wear=.4, grime=.8, bare='#b3a07c'); ply = Mat('#6b3a1c', .42, 0, wear=.5, grime=.75, bare='#a06f42'); bake_ = Mat('#4d2414', .4, 0, wear=.35, grime=.7, bare='#7c4528'); lens = Mat('#20160c', .04, 0); hazard = Mat('#b3481b', .5, 0, wear=.3)
RAIL = {}   # where a sight goes: [y of the rail's top, z]
_dot = dotsight
def dotsight(p, y, z): pass
def plies(p): k = .5 + .5 * math.sin((p.y * .9 + p.x * .25) * 1500); n = noise.noise(Vector((p.x * 40, p.y * 40, p.z * 8))) * .25; return [lin('#54290f')[i] * (1 - k) + lin('#8d5226')[i] * k * (1 + n) for i in range(3)]
def irons(p, y, z0, z1, h=.03):
    """folding sights, up: a post in a ring of steel, and a hole to look through"""
    for z in (z0, z1): p.put(prism([(z - .014, y - .002), (z + .014, y - .002), (z + .011, y + .01), (z - .011, y + .01)], .022), black, .0012)
    p.put(prism([(z1 - .003, y + .008), (z1 + .003, y + .008), (z1 + .0015, y + h), (z1 - .0015, y + h)], .0022), black); [p.put(prism([(z1 - .004, y + .008), (z1 + .004, y + .008), (z1 + .004, y + h + .004), (z1 - .004, y + h + .004)], .002, 'x', s * .0085), black) for s in (1, -1)]
    r = cut(lathe([(.0035, -.0015), (.008, -.0015), (.008, .0015), (.0035, .0015)], 'z', (0, y + h, z0), 24, True)); p.put(r, black); p.put(box((.006, h - .014, .003), (0, y + .008 + (h - .014) / 2, z0)), black)

def ar():
    """Halyard 556"""
    global tan
    was = tan; globals()['tan'] = fde; ps = carbine(); globals()['tan'] = was; RAIL['ar'] = [.1012, .03]
    for q in ps: q.name = q.name.replace('carbine', 'ar')
    p = ps[0]; p.put(prism([(.17, .062), (.2, .062), (.205, .072), (.2, .082), (.17, .082)], .012, 'x', -.03), poly, .002); p.put(cyl(.0085, .05, 'z', (-.032, .072, .215), 18), black, .001); p.put(cyl(.0078, .002, 'z', (-.032, .072, .241), 18), lens)   # a lamp on the side
    return ps

def ak():
    """Volk 762"""
    p = Part('ak'); RAIL['ak'] = [.1, .005]
    r = prism([(-.1, .03), (-.06, .024), (.145, .024), (.15, .03), (.15, .066), (-.1, .066)], .032); cut(r, bar((-.0125, .0, .052), (.0125, .05, .12)), bar((-.03, .05, .02), (-.0125, .064, .1))); p.put(r, blued, .002)
    for z in (-.08, -.05, .03, .135):
        for s in (1, -1): p.put(cyl(.0028, .0012, 'x', (s * .0162, .036, z), 12), bolt)
    cov = prism([(-.098, .066), (.128, .066), (.128, .079), (.118, .089), (-.084, .089), (-.096, .08)], .031); p.put(cov, blued, .0055, 3); [p.put(bar((-.0158, .0685, -.06 + i * .028), (.0158, .0705, -.052 + i * .028)), blued, .0006, 1) for i in range(6)]
    p.put(prism([(-.015, .0885), (.06, .0885), (.06, .0965), (-.015, .0965)], .024), black, .0012); p.put(rail(-.06, .075, .0925), black)
    p.put(bar((-.0205, .047, -.03), (-.0165, .053, .092)), blued, .001); p.put(box((.006, .007, .018), (-.0215, .05, .09)), blued, .001)   # the long lever
    p.put(prism([(.128, .046), (.172, .05), (.172, .094), (.16, .1), (.136, .1), (.128, .09)], .03), blued, .002); p.put(box((.014, .006, .05), (0, .1005, .15), (-6, 0, 0)), blued, .001); p.put(box((.016, .012, .004), (0, .104, .127)), blued, .0006)
    hg = prism(smooth_pts([(.172, .038), (.2, .034), (.3, .038), (.338, .046), (.338, .07), (.172, .072)], 42), .044); cut(hg, *[capsule((s * .025, .05, .205 + k * .034), (s * .025, .056, .222 + k * .034), .0045, .0045, 10) for s in (1, -1) for k in range(4)]); p.put(hg, ply, .006, 3, tint=plies)
    up = prism([(.176, .075), (.336, .075), (.334, .097), (.18, .099)], .03); p.put(up, ply, .008, 3, tint=plies); p.put(prism([(.332, .042), (.348, .042), (.348, .098), (.332, .098)], .036), blued, .003)
    p.put(lathe([(.0078, .3), (.0078, .52)], 'z', (0, .066, 0), 22), blued); p.put(lathe([(.0088, .33), (.0088, .4), (.0105, .402), (.0105, .43)], 'z', (0, .09, 0), 20), blued)
    p.put(prism([(.395, .056), (.425, .056), (.43, .075), (.436, .101), (.408, .101)], .02), blued, .002)
    fs = prism([(.462, .054), (.49, .054), (.488, .08), (.482, .108), (.47, .108), (.464, .08)], .017); p.put(cut(fs, box((.03, .016, .012), (0, .084, .476))), blued, .0016); p.put(cyl(.0016, .022, 'y', (0, .112, .476), 10), blued); [p.put(box((.0025, .022, .012), (s * .008, .114, .476)), blued, .0008, 1) for s in (1, -1)]
    mb = lathe([(.0115, .515), (.0125, .518), (.0125, .565), (.0105, .57)], 'z', (0, .066, 0), 24); p.put(cut(mb, cyl(.0062, .03, 'z', (0, .066, .562), 16), box((.05, .009, .009), (0, .068, .53)), box((.05, .009, .009), (0, .068, .548))), blued, .0008, 1); p.put(cyl(.0028, .29, 'z', (0, .046, .42), 10), bolt)
    st = prism([(-.098, .063), (-.098, .03), (-.13, .02), (-.2, .0), (-.304, -.044), (-.318, -.046), (-.318, .05), (-.308, .053), (-.2, .058)], .036); p.put(st, ply, .0075, 3, tint=plies); p.put(prism([(-.316, .052), (-.326, .05), (-.33, -.046), (-.318, -.05)], .037), blued, .0015)
    gp = prism(smooth_pts([(-.018, .026), (.016, .026), (.012, -.01), (.002, -.06), (-.012, -.088), (-.042, -.082), (-.036, -.05), (-.026, -.01)], 50), .028); cut(gp, *[bar((s * .0125 if s > 0 else -.015, -.02 - i * .0075, -.04), (.015 if s > 0 else -.0125, -.0172 - i * .0075, .01)) for s in (1, -1) for i in range(7)]); p.put(gp, bake_, .007, 3)
    p.put(prism([(.012, .026), (.012, .02), (.022, -.008), (.034, -.016), (.056, -.016), (.068, -.006), (.072, .026), (.0685, .026), (.0655, -.004), (.0545, -.013), (.035, -.013), (.025, -.006), (.0155, .021), (.0155, .026)], .016), blued, .001, 1); p.put(prism(smooth_pts([(.036, .028), (.044, .028), (.0425, .012), (.0465, .002), (.0425, -.0085), (.0395, -.007), (.0405, .002), (.0375, .012)], 24), .007), bolt, .001, 1); p.put(prism([(.07, .026), (.078, .026), (.08, -.006), (.074, -.008)], .014), blued, .001)
    m = Part('ak_mag'); pts = smooth_pts([(.056, .03), (.116, .03), (.124, -.03), (.145, -.09), (.176, -.14), (.136, -.166), (.1, -.115), (.074, -.05)], 64); b = bevel(prism(pts, .0235), .003, 2, 50); cut(b, *[prism([(.07 + j * .014, -.004), (.074 + j * .014, -.004), (.086 + j * .014, -.06), (.112 + j * .0145, -.115), (.13 + j * .012, -.142), (.125 + j * .012, -.144), (.106 + j * .0145, -.115), (.081 + j * .014, -.06)], .003, 'x', s * .0117) for s in (1, -1) for j in range(3)]); m.put(b, bake_); m.put(prism([(.132, -.162), (.18, -.135), (.184, -.142), (.136, -.17)], .026), blued, .0015)
    c = Part('ak_bolt'); c.put(bar((-.0165, .0515, .022), (-.006, .063, .098)), bolt, .0012); c.put(tube([(-.014, .057, .09), (-.032, .058, .092), (-.04, .062, .092)], .0044, 10), bolt, soft=True)
    return [p, m, c]

def smg():
    """Skua 9"""
    p = Part('smg'); RAIL['smg'] = [.1, .0]
    up = prism([(-.1, .05), (.17, .05), (.17, .082), (.16, .0905), (-.09, .0905), (-.102, .08)], .036); cut(up, bar((-.03, .06, .03), (-.0145, .078, .08)), *[prism(rrect(.02, .006, .0028, .115 + k * .028, .074), .06) for k in range(2)]); p.put(up, black, .0035, 3)
    low = prism([(-.088, .052), (.118, .052), (.12, .03), (.112, -.012), (.064, -.012), (.06, .022), (.005, .024), (-.03, .02), (-.085, .032)], .031); cut(low, bar((-.0125, -.03, .072), (.0125, .04, .106)), *[bar((s * .0155 - .0014, -.006 + i * .0075, .074), (s * .0155 + .0014, -.0025 + i * .0075, .104)) for s in (1, -1) for i in range(4)]); p.put(low, poly, .003, 3)
    hg = prism([(-.02, .044), (-.012, .034), (.012, .034), (.02, .044), (.02, .08), (.012, .088), (-.012, .088), (-.02, .08)], .13, 'z', .235); cut(hg, cyl(.0145, .2, 'z', (0, .062, .24), 22), *[prism(rrect(.028, .0085, .004, .196 + k * .038, .061), .06) for k in range(3)], *[prism(rrect(.0085, .028, .004, 0, .196 + k * .038), .02, 'y', .034) for k in range(3)]); p.put(hg, black, .0018)
    p.put(rail(-.09, .295, .0925), black); p.put(lathe([(.008, .17), (.008, .318)], 'z', (0, .062, 0), 22), blued); can = lathe([(.0165, .304), (.0185, .306), (.0185, .36), (.017, .364)], 'z', (0, .062, 0), 28); p.put(cut(can, cyl(.0062, .03, 'z', (0, .062, .358), 16), *[box((.05, .007, .007), (0, .062, .322 + k * .0125), (0, 0, a)) for k in range(3) for a in (0, 90)]), black, .0008, 1)
    for s in (1, -1): p.put(tube([(s * .0125, .07, -.1), (s * .0125, .07, -.24), (s * .0125, .064, -.27)], .0048, 10), black, soft=True); p.put(box((.004, .022, .012), (s * .0168, .036, -.02), (-14, 0, 0)), black, .001)
    bp = prism([(-.262, .088), (-.28, .09), (-.288, .08), (-.288, -.03), (-.276, -.034), (-.266, .03)], .034); p.put(bp, poly, .004, 3); p.put(cut(prism(smooth_pts([(-.286, .09), (-.296, .084), (-.298, .03), (-.294, -.032), (-.285, -.032)], 34), .034), *[bar((-.03, -.02 + k * .013, -.31), (.03, -.0155 + k * .013, -.293)) for k in range(8)]), rubber, .002); p.put(box((.03, .03, .012), (0, .068, -.106)), black, .002)
    p.put(box((.004, .012, .01), (.0166, .034, .058)), hazard, .001); p.put(cyl(.005, .003, 'x', (-.0165, .034, .052), 14), black, .0005, 1)
    pistolgrip(p, poly); trigger(p, m=black); fg = prism([(.196, .035), (.232, .035), (.23, .012), (.222, -.004), (.206, -.004), (.2, .012)], .026); p.put(fg, poly, .005, 3)
    m = Part('smg_mag'); b = bevel(prism(smooth_pts([(.074, .03), (.104, .03), (.106, -.05), (.114, -.13), (.118, -.168), (.086, -.172), (.08, -.11), (.074, -.04)], 48), .0215), .0025, 2, 50); cut(b, *[bar((s * .0108 - .0012, -.15 + 0 * k, .083 + k * .011), (s * .0108 + .0012, -.03, .0865 + k * .011)) for s in (1, -1) for k in range(2)]); m.put(b, poly); m.put(prism([(.083, -.166), (.122, -.161), (.124, -.172), (.084, -.178)], .025), black, .002)
    c = Part('smg_bolt'); c.put(bar((-.0165, .0605, .031), (-.008, .0775, .079)), bolt, .0015); c.put(cyl(.0045, .018, 'x', (.026, .08, .115), 14), black, .001, 1)
    return [p, m, c]

def shotgun_():
    """Bosun 12"""
    global walnut, grain
    w, g = walnut, grain; globals()['walnut'] = poly; globals()['grain'] = lambda p: poly.color; ps = shotgun(); globals()['walnut'], globals()['grain'] = w, g; RAIL['shotgun'] = [.1, .05]; p = ps[0]; p.put(rail(-.02, .12, .0925, .019), black)
    p.put(lathe([(.0135, .595), (.0165, .598), (.0165, .635), (.0145, .638)], 'z', (0, .074, 0), 24), black); return ps

def sniper():
    """Longline 338: a bolt gun in a skeleton of aluminium"""
    p = Part('sniper'); RAIL['sniper'] = [.1065, .03]
    ch = prism([(-.1, .05), (-.08, .028), (-.02, .022), (.0, .024), (.06, .024), (.066, .004), (.16, .004), (.168, .028), (.46, .03), (.468, .038), (.468, .06), (-.1, .06)], .038); cut(ch, *[prism(rrect(.04, .008, .0036, .215 + k * .052, .044), .06) for k in range(5)], bar((-.0145, -.02, .075), (.0145, .05, .153))); p.put(ch, fde, .003, 3)
    fe = prism([(-.023, .032), (-.016, .026), (.016, .026), (.023, .032), (.023, .066), (.018, .074), (-.018, .074), (-.023, .066)], .28, 'z', .33); cut(fe, cyl(.0165, .4, 'z', (0, .07, .33), 24), *[prism(rrect(.04, .0095, .0044, .22 + k * .055, .048), .07) for k in range(5)]); p.put(fe, fde, .002)
    r = lathe([(.0185, -.1), (.019, -.098), (.019, .17), (.0178, .172)], 'z', (0, .072, 0), 36); cut(r, box((.03, .02, .085), (-.0155, .078, .06)), cyl(.0098, .1, 'z', (0, .072, -.08), 20)); p.put(r, black, .0008, 1)
    p.put(rail(-.085, .165, .098), black); fl = lathe([(.0155, .165), (.0155, .21), (.0128, .28), (.0115, .72), (.0122, .724)], 'z', (0, .072, 0), 30); cut(fl, *[capsule((math.sin(a) * .0148, .072 + math.cos(a) * .0148, .33), (math.sin(a) * .0142, .072 + math.cos(a) * .0142, .66), .0042, .0042, 10) for a in [k * math.pi / 3 for k in range(6)]]); p.put(fl, blued)
    mb = prism(rrect(.034, .026, .006, 0, .072), .075, 'z', .755); p.put(cut(mb, cyl(.0062, .05, 'z', (0, .072, .785), 16), *[box((.06, .014, .0095), (0, .072, .735 + k * .0185), (-20, 0, 0)) for k in range(3)]), black, .0015)
    # the stock: a beam, a cheek rest and a butt that wind in and out
    p.put(prism([(-.1, .058), (-.1, .034), (-.3, .03), (-.3, .052)], .026), fde, .004, 3); p.put(prism([(-.13, .078), (-.27, .078), (-.276, .086), (-.27, .094), (-.14, .094), (-.128, .088)], .034), poly, .006, 3); [p.put(cyl(.004, .03, 'y', (0, .066, z), 12), bolt) for z in (-.17, -.235)]; bt = prism([(-.296, .088), (-.322, .09), (-.326, -.06), (-.312, -.064), (-.3, -.03), (-.296, .02)], .034); cut(bt, prism(rrect(.016, .05, .005, -.311, -.01), .06)); p.put(bt, fde, .003, 3); p.put(cut(prism(smooth_pts([(-.322, .092), (-.34, .086), (-.345, .02), (-.34, -.062), (-.324, -.066)], 38), .038), *[bar((-.03, -.045 + k * .013, -.36), (.03, -.04 + k * .013, -.339)) for k in range(9)]), rubber, .003)
    for s in (1, -1): p.put(cyl(.009, .006, 'x', (s * .0155, .042, -.28), 20), black, .001); p.put(tube([(s * .014, .024, .42), (s * .02, .016, .4), (s * .022, .012, .24)], .0052, 10), black, soft=True); p.put(cyl(.008, .022, 'z', (s * .022, .012, .232), 14), rubber, .002); [p.put(screw((s * .019, .05, z), .0032), bolt) for z in (-.04, .03, .17)]
    pistolgrip(p, poly); trigger(p, m=black)
    m = Part('sniper_mag'); m.put(cut(bar((-.0135, -.052, .078), (.0135, .036, .15)), *[bar((s * .0135 - .0012, -.04, .088 + k * .018), (s * .0135 + .0012, .0, .097 + k * .018)) for s in (1, -1) for k in range(3)]), black, .0022); m.put(bar((-.015, -.06, .075), (.015, -.05, .153)), poly, .002)
    b = Part('sniper_bolt'); b.put(cyl(.0095, .17, 'z', (0, .072, -.03), 20), bolt, .001, 1); b.put(cyl(.012, .03, 'z', (0, .072, -.118), 20), black, .0015); b.put(tube([(-.006, .074, -.02), (-.03, .064, -.022), (-.046, .046, -.024)], .0048, 10), bolt, soft=True); b.put(ball(.0115, (-.052, .038, -.0245), 18), black, soft=True)
    return [p, m, b]

# ------------------------------------------------------------------ sights
def ring(a, R, r, z0, z1, m, p, seg=36, bev=0.): p.put(lathe([(r, z0), (R, z0), (R, z1), (r, z1)], 'z', a, seg, True), m, bev, 1)
def foot(p, z0, z1, h, w=.026):
    p.put(prism([(z0, -.002), (z1, -.002), (z1, .004), (z1 - .006, h), (z0 + .006, h), (z0, .004)], w), black, .0015); [p.put(box((.006, .012, .016), (-w / 2 - .004, .003, z)), black, .0012) for z in ((z0 + z1) / 2,)]; p.put(cyl(.005, .008, 'x', (-w / 2 - .007, .003, (z0 + z1) / 2), 6), steel, .0006, 1)
def s_dot():
    """a tube of a red dot: 24 mm to look through"""
    p = Part('s_dot'); a = (0, .032, 0); foot(p, -.026, .026, .02); ring(a, .0172, .0142, -.033, .033, black, p); ring(a, .0186, .0142, -.034, -.024, black, p); ring(a, .0186, .0142, .024, .034, black, p); p.put(cyl(.0085, .012, 'x', (-.0215, .034, .004), 20), black, .0012, 1); p.put(cyl(.0068, .008, 'y', (0, .052, .006), 18), black, .001, 1)
    for s in (-1, 1): p.put(tube([(s * .0188, .03, .03), (s * .023, .012, .0), (s * .0188, .03, -.03)], .0011, 6), rubber, soft=True)
    return [p]
def s_holo():
    """a window in a box"""
    p = Part('s_holo'); b = prism([(-.045, -.002), (.04, -.002), (.04, .014), (-.045, .014)], .034); p.put(b, black, .003, 2); hood = prism(rrect(.046, .044, .007, 0, .036), .046, 'z', .014); cut(hood, prism(rrect(.0365, .031, .004, 0, .0365), .08, 'z', .014)); p.put(hood, black, .0018); p.put(prism(rrect(.03, .014, .004, 0, .018), .03, 'z', -.026), black, .002); [p.put(cyl(.0035, .003, 'z', (x, .019, -.042), 14), rubber, .0005, 1) for x in (-.008, .008)]; [p.put(screw((s * .0235, .05, .026), .0026), bolt) for s in (1, -1)]; p.put(box((.006, .014, .02), (-.02, .004, -.02)), black, .0012); p.put(box((.0482, .006, .012), (0, .02, .02)), hazard, .001)
    return [p]
def s_prism():
    """a short scope, 3.5 times"""
    p = Part('s_prism'); a = (0, .036, 0); foot(p, -.032, .034, .02, .024); body = prism([(-.03, .018), (.046, .018), (.054, .026), (.054, .05), (.046, .057), (-.022, .055), (-.03, .048)], .034); cut(body, cyl(.0125, .2, 'z', a, 28)); p.put(body, black, .005, 3); ring(a, .0172, .0132, -.058, -.028, black, p, bev=.001); ring(a, .0188, .0132, -.06, -.05, rubber, p); ring(a, .0195, .0155, .048, .072, black, p, bev=.001); p.put(cyl(.0068, .012, 'x', (-.022, .036, .012), 18), black, .001, 1); p.put(cyl(.0068, .01, 'y', (0, .06, .012), 18), black, .001, 1); p.put(prism([(.0, .056), (.03, .056), (.028, .0605), (.002, .0605)], .004), hazard, .0008, 1)
    return [p]
def s_scope():
    """the long one, 8 times"""
    p = Part('s_scope'); a = (0, .042, 0)
    for z in (-.035, .055): q = prism([(-.0175, -.002), (.0175, -.002), (.0175, .008), (.0135, .018), (.021, .034), (.021, .05), (.012, .061), (-.012, .061), (-.021, .05), (-.021, .034), (-.0135, .018), (-.0175, .008)], .02, 'z', z); cut(q, cyl(.0172, .05, 'z', (0, .042, z), 28)); p.put(q, black, .0015); [p.put(screw((s * .021, .045, z), .0028), bolt) for s in (1, -1)]
    p.put(lathe([(.0135, -.118), (.0168, -.112), (.0168, .09), (.0195, .112), (.0262, .134), (.0262, .222), (.024, .224), (.024, .136), (.0135, .1)], 'z', a, 40, True), black, .0008, 1)
    p.put(lathe([(.0162, -.168), (.0222, -.17), (.0222, -.128), (.0186, -.118), (.0162, -.118)], 'z', a, 40, True), black, .0008, 1); [p.put(torus((0, .042, -.166 + k * .006), .0224, .0013, 'z', 30), rubber, soft=True) for k in range(4)]
    for at, ax in (((0, .068, .012), 'y'), ((-.026, .042, .012), 'x'), ((.0245, .042, .012), 'x')): t = cyl(.0125, .02, ax, at, 28); p.put(cut(t, *[box(((.0016, .04, .0016) if ax == 'y' else (.04, .0016, .0016)), (at[0] + (math.cos(u) * .0127 if ax == 'y' else 0), at[1] + (0 if ax == 'y' else math.cos(u) * .0127), at[2] + math.sin(u) * .0127)) for u in [k * math.pi / 9 for k in range(18)]]), black, .0008, 1)
    return [p]

# ------------------------------------------------------------------ hands, in gloves cut for it
glove, pad, cloth = Mat('#33352f', .88, 0, grime=.85), Mat('#17181a', .6, 0, wear=.3, grime=.7, bare='#3c3d3f'), Mat('#3a4046', .95, 0, grime=.8)
tanpad = Mat('#6d5b41', .85, 0, grime=.8)
def hide(p): k = .86 + .3 * noise.noise(p * 70) + .12 * noise.noise(p * 300); return [c * k for c in glove.color]
def weave(p):
    a = noise.noise(p * 13) * .6 + noise.noise(p * 31) * .4; q = '#2a2f35' if a < -.08 else '#4a5056' if a > .16 else '#383e44'; k = .9 + .15 * noise.noise(p * 60); return [c * k for c in lin(q)]
_hand = hand
def hand2(side):
    """the same grip as ever, in finer clay: shaped knuckles, a hard guard over them, seams down the fingers, a strap at the wrist"""
    was = fuse; globals()['fuse'] = lambda c, v, it, f, t: was(c, .0012, 6, .5, 22000); p = _hand(side)[0]; globals()['fuse'] = was; keep = []
    for it in p.items:
        keep.append(it)
    p.items = keep; N = 1 if side > 0 else -1
    if side > 0:
        g = [(-.041, -.014, .004), (-.0418, -.036, .005), (-.041, -.058, .002)]; p.put(tube([(-.0385, -.002, -.006), *g, (-.038, -.07, -.006)], .0052, 10), pad, soft=True); [p.put(ball(1, q, 14, (.0052, .0088, .0098)), pad, soft=True) for q in g]
        for y in (-.018, -.0395, -.06): p.put(box((.0035, .011, .018), (-.0315, y, .019), (0, 24, 0)), pad, .0012, 2)
    else:
        g = [(-.002, -.0478, -.034), (-.002, -.0488, -.0115), (-.002, -.049, .011), (-.002, -.0478, .0325)]; p.put(tube([(.002, -.045, -.046), *g, (.002, -.045, .044)], .005, 10), pad, soft=True); [p.put(ball(1, q, 14, (.0098, .0052, .0092)), pad, soft=True) for q in g]
        for z in (-.033, -.0115, .011, .0325): p.put(box((.017, .0035, .0115), (-.0215, -.0325, z + .0015), (0, 0, -34)), pad, .0012, 2)
    return [p]

if LITE: _rail = rail; rail = lambda z0, z1, y, w=.021: bar((-w / 2, y - .004, z0), (w / 2, y + .007, z1)); torus = lambda *a, **k: cyl(.002, .002, 'z', a[0], 6)
todo = dict(ar=ar, ak=ak, smg=smg, shotgun=shotgun_, sniper=sniper, pistol=pistol, s_dot=s_dot, s_holo=s_holo, s_prism=s_prism, s_scope=s_scope, hand_r=lambda: hand2(1), hand_l=lambda: hand2(-1), helmet=helmet)
if LITE: [todo.pop(k) for k in ('hand_r', 'hand_l')]
for k, f in todo.items():
    if only and k not in only: continue
    got = f()
    for q in got: q.near = [o for r in got if r is not q for o, *_ in r.items]
    parts += got
if sheetdir:
    os.makedirs(sheetdir, exist_ok=True); main = [Part(k) for k in todo if not only or k in only]
    for m in main:
        for q in parts:
            if q.name == m.name or (not m.name.startswith(('s_', 'hand')) and q.name.split('_')[0] == m.name): m.items += q.items
    sheet(main, os.path.join(sheetdir, 's'), (-1, .32, .55))
if '--sheetonly' not in sys.argv: pack(parts, 'public/lastbird/' + ('arms_low' if LITE else 'arms') if not only else os.path.join(sheetdir or '/tmp', 'part')); print('RAIL', json.dumps(RAIL))
