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

FONT = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf') if os.path.exists('/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf') else None
paint = Mat('#b9b7ae', .7, 0, grime=.9); paintr = Mat('#a8281c', .6, 0); anod = Mat('#26282b', .44, 1, wear=.5, grime=.8, bare='#8b8d8f'); cera = Mat('#2f3236', .5, 1, wear=.5, grime=.8, bare='#9a9c9e')
def words(p, t, size, at, side=1, m=None):
    """cut into the side of a gun, and filled with paint. side 1: read from +x (the left side), -1: from -x"""
    if LITE: return
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = .00012; c.resolution_u = 2; c.font = FONT or c.font; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
    me.transform(Matrix.Translation(at) @ Matrix(((0, 0, side, 0), (0, 1, 0, 0), (-side, 0, 0, 0), (0, 0, 0, 1)))); p.put(o, m or paint)
def oval(w0, w1, y0, y1, yc, r, n=8):
    """a receiver from the end: a tube above, narrowing to its feet. Points (x, y)"""
    arc = [(math.sin(t) * r, yc + math.cos(t) * r) for t in [math.radians(28 + 105 * i / n) for i in range(n + 1)]]
    R = [(w1, y1), (w1, yc + math.cos(math.radians(28)) * r + .0004)] + arc + [(w0, y0 + .004), (w0 - .0015, y0)]
    return [(-x, y) for x, y in reversed(R)] + R
def stock(p, m, z=-.15, drop=0):
    """a stock that slides on its tube"""
    b = prism([(z, .0805), (z - .086, .0825), (z - .0965, .0775), (z - .0975, .0), (z - .0965, -.054), (z - .0865, -.056), (z - .0735, -.03), (z - .058, -.004), (z - .04, .0145), (z - .012, .029), (z, .036)], .031); cut(b, prism(rrect(.03, .017, .006, z - .06, .034), .06), *[bar((s * .0155 - .0016, .0655, z - .078), (s * .0155 + .0016, .0685, z - .012)) for s in (1, -1)], *[bar((s * .0155 - .0016, .052, z - .078), (s * .0155 + .0016, .055, z - .012)) for s in (1, -1)]); p.put(b, m, .0042, 3)
    for s in (1, -1): p.put(capsule((s * .0165, .0605, z - .074), (s * .0165, .0605, z - .016), .0062, .0062, 14), m, soft=True)   # the wells for batteries
    p.put(cut(prism([(z - .0955, .0835), (z - .1035, .0815), (z - .108, .07), (z - .1095, .01), (z - .108, -.048), (z - .104, -.0565), (z - .0955, -.0585)], .034), *[bar((-.03, -.046 + k * .0115, z - .125), (.03, -.0415 + k * .0115, z - .1045)) for k in range(11)]), rubber, .003, 2)
    p.put(prism([(z - .012, .03), (z - .05, .012), (z - .052, .006), (z - .008, .024)], .012), black, .0015); p.put(cyl(.0055, .034, 'x', (0, .018, z - .078), 16), black, .0006, 1)
def guard(z0, z1, R=.0205, y=.062, n=8, sides=(0, 45, 90, 135, 180, 225, 270), pitch=.0385, top=True):
    """a slim fore-end, slotted all round"""
    o = prism([(math.cos(a) * R * 1.03, y + math.sin(a) * R * 1.03) for a in [math.radians(22.5 + i * 45) for i in range(8)]], z1 - z0, 'z', (z0 + z1) / 2); bevel(o, .0042, 3, 30); k = int((z1 - z0 - .016) / pitch); c = [cyl(R - .0042, z1 - z0 + .02, 'z', (0, y, (z0 + z1) / 2), 28)]
    for d in sides:
        a = math.radians(d - 90)
        for i in range(k): zz = z0 + .008 + pitch * (i + .5); c.append(xform(prism(rrect(.0265, .0074, .0036, zz, 0), .013, 'x', R), Matrix.Translation((0, y, 0)) @ Matrix.Rotation(a, 4, 'Z')))
    return cut(o, *c)
def xform(b, m): b.data.transform(m); return b
def prongs(z0, z1, r, y=.062, n=3, inner=.0056):
    o = lathe([(r * .86, z0), (r, z0 + .003), (r, z1 - .001), (r * .9, z1)], 'z', (0, y, 0), 30); return cut(o, cyl(inner, z1 - z0, 'z', (0, y, (z0 + z1) / 2 + .012), 18), *[xform(box((.0042, r * 2.6, z1 - z0 - .012)), Matrix.Translation((0, y, (z0 + z1) / 2 + .009)) @ Matrix.Rotation(math.radians(k * 360 / n + 30), 4, 'Z') @ Matrix.Translation((0, r * 1.3, 0))) for k in range(n)])

def ar():
    """Halyard 556"""
    p = Part('ar'); RAIL['ar'] = [.1012, .02]
    # the upper: a tube on feet, flat on top for its rail
    up = prism(oval(.0148, .0098, .0495, .0915, .0655, .0176), .236, 'z', .033); cut(up, bar((-.03, .0585, .036), (-.0125, .0755, .1)), cyl(.0132, .5, 'z', (0, .0645, 0), 26)); p.put(up, anod, .0013, 2)
    p.put(rail(-.083, .15, .0925), black); p.put(rail(.1535, .4435, .0925), black)
    p.put(cut(bar((-.0175, .0555, .0325), (-.0145, .0785, .1035)), bar((-.03, .0585, .036), (-.01, .0755, .1))), anod, .0006, 1)   # the lip round the port
    p.put(box((.0016, .0165, .0655), (-.0192, .0485, .068), (0, 0, -18)), black, .0005, 1); p.put(cyl(.0015, .07, 'z', (-.0178, .0566, .068), 8), bolt); p.put(box((.0022, .005, .012), (-.0205, .0452, .052), (0, 0, -18)), black, .0004, 1)   # its dust cover, down
    p.put(prism([(.033, .0562), (.0205, .0585), (.0195, .0745), (.033, .0795)], .0085, 'x', -.0188), anod, .0016, 2)                 # the shell deflector
    p.put(tube([(-.0145, .0665, .018), (-.0225, .0665, -.0035)], .0068, 18), anod, soft=True); p.put(tube([(-.0222, .0665, -.003), (-.0266, .0665, -.0142)], .0078, 20), black, soft=True); p.put(tube([(-.0262, .0665, -.0135), (-.0274, .0665, -.0165)], .0062, 20), bolt, soft=True)   # the forward assist
    # the charging handle, with a latch each side
    p.put(bar((-.0062, .0815, -.098), (.0062, .0885, -.07)), black, .0008, 1); t = prism([(-.0235, .0808), (.0235, .0808), (.0245, .0845), (.0235, .0886), (-.0235, .0886), (-.0245, .0845)], .0105, 'z', -.0945); p.put(t, black, .0012, 2)
    for s in (1, -1): p.put(cut(prism([(s * .0135, .0802), (s * .0285, .0802), (s * .0292, .0892), (s * .0135, .0892)][::s], .0092, 'z', -.0855), *[box((.0012, .02, .0018), (s * (.0235 + k * .002), .0847, -.0805)) for k in range(3)]), black, .0009, 1)
    # the lower, its magazine well flared and ribbed
    low = prism([(-.084, .0505), (.139, .0505), (.1415, .046), (.1405, .0), (.1435, -.0075), (.0635, -.0075), (.0655, .0), (.0622, .0205), (.056, .0235), (.006, .0262), (-.03, .0225), (-.05, .0285), (-.084, .0345)], .0262); cut(low, bar((-.0118, -.03, .0735), (.0118, .047, .1345)), bar((-.0045, .02, .018), (.0045, .047, .058))); p.put(low, anod, .0019, 3)
    for s in (1, -1):
        wl = prism([(.071, .0365), (.0715, .006), (.0765, -.0035), (.131, -.0035), (.1345, .006), (.1345, .0365)], .0026, 'x', s * .0138); cut(wl, *[xform(box((.01, .0021, .05)), Matrix.Translation((s * .0155, .0055 + k * .0052, .103)) @ Matrix.Rotation(math.radians(-18), 4, 'X')) for k in range(5)]); p.put(wl, anod, .0008, 2)
        for z, y, r in ((-.066, .0425, .0042), (.127, .0438, .0042), (.0105, .0335, .0026), (.0395, .0345, .0026)): p.put(cyl(r, .0016, 'x', (s * .0137, y, z), 18), bolt if r < .003 else black, .0004, 1); p.put(cyl(r * .5, .0019, 'x', (s * .0137, y, z), 8), black)
    p.put(cyl(.0058, .004, 'x', (.0148, .0345, -.0165), 20), black, .0006, 1); p.put(box((.0042, .0062, .0225), (.0172, .0362, -.0085), (14, 0, 0)), black, .0011, 2); p.put(cyl(.0048, .0022, 'x', (-.0142, .0345, -.0165), 18), black, .0004, 1)   # the selector
    p.put(prism(smooth_pts([(.0615, .0445), (.0675, .0452), (.0685, .034), (.0668, .0255), (.0605, .026), (.06, .035)], 20), .0036, 'x', .0152), black, .0008, 1); p.put(cut(box((.0036, .011, .0135), (.0162, .0405, .0655)), *[box((.002, .001, .02), (.0181, .037 + k * .0022, .0655)) for k in range(4)]), black, .0006, 1)   # the bolt catch
    p.put(cyl(.0052, .0036, 'x', (-.0148, .0305, .0665), 18), black, .0005, 1); fe = prism([(.059, .0245), (.0715, .0245), (.0715, .0365), (.059, .0365)], .002, 'x', -.0138); p.put(fe, anod, .0005, 1)   # the magazine's button
    words(p, 'HALYARD', .0062, (.0154, .0232, .103)); words(p, 'CAL 5.56  MULTI', .0026, (.0154, .0178, .103)); words(p, 'MS 004417', .0028, (.0133, .0425, .0285)); words(p, 'SAFE', .0027, (.0133, .0425, -.0265)); words(p, 'FIRE', .0027, (.0133, .0285, -.0045), 1, paintr); words(p, 'KNAPP & OSEI ARMS', .0027, (-.0154, .0212, .103), -1)
    pistolgrip(p, poly); trigger(p, .98, black)
    # the tube behind, its nut and plate, and the stock
    p.put(lathe([(.0125, -.1), (.0165, -.0985), (.0165, -.0865), (.0155, -.085)], 'z', (0, .0645, 0), 30), anod); p.put(cut(lathe([(.0168, -.1055), (.0168, -.0995)], 'z', (0, .0645, 0), 30), *[xform(box((.004, .006, .02)), Matrix.Translation((math.cos(a) * .0172, .0645 + math.sin(a) * .0172, -.1025))) for a in [k * math.pi / 3 for k in range(6)]]), black, .0005, 1); p.put(prism(rrect(.034, .04, .01, 0, .058), .0032, 'z', -.0975), black, .0006, 1); p.put(torus((.0205, .049, -.0975), .0058, .0016, 'z', 18), black, soft=True)
    p.put(cyl(.0143, .14, 'z', (0, .0645, -.17), 28), black, .0008, 1); stock(p, poly, -.146)
    # the fore-end, the barrel in it, and what is at the end of that
    p.put(guard(.1535, .4435), fde, .0006, 1); p.put(bar((-.0085, .08, .1535), (.0085, .0895, .4435)), fde, .0008, 1); p.put(lathe([(.0192, .146), (.0205, .148), (.0205, .1525), (.0185, .1535)], 'z', (0, .062, 0), 28), black); [p.put(screw((s * .0132, .0478, z), .0023), bolt) for s in (1, -1) for z in (.163, .176)]
    p.put(lathe([(.0092, .15), (.0092, .43), (.0078, .434), (.0078, .487)], 'z', (0, .062, 0), 26), blued); p.put(prongs(.4835, .531, .0111), black, .0005, 1); p.put(cyl(.0096, .0035, 'z', (0, .062, .4825), 6), bolt, .0005, 1)
    # sights folded down, a lamp, its lead and the clip that holds it
    for z, s in ((-.066, 1), (.43, -1)): p.put(prism([(z - .0135, .099), (z + .0135, .099), (z + .012, .106), (z + .002, .1085), (z - .012, .1075)], .0215), black, .0012, 2); p.put(cyl(.0024, .025, 'x', (0, .1035, z - s * .009), 12), bolt)
    q = Part('x_lamp'); q.put(prism([(.0, -.006), (.045, -.006), (.045, .004), (.0, .004)], .008, 'x', 0), black, .001); q.put(lathe([(.0088, -.012), (.0098, -.01), (.0098, .04), (.0128, .047), (.0128, .066), (.0118, .068)], 'z', (-.0125, 0, 0), 26), anod); q.put(cyl(.0108, .002, 'z', (-.0125, 0, .067), 24), glass); q.put(tube([(-.0125, .002, -.012), (-.01, .009, -.026), (-.002, .0145, -.045), (.002, .0155, -.075)], .0019, 8), rubber, soft=True)
    m = Part('ar_mag'); pts = smooth_pts([(.0745, .03), (.1335, .03), (.1338, -.03), (.139, -.09), (.1505, -.148), (.0945, -.1595), (.0805, -.1), (.0752, -.03)], 72); b = bevel(prism(pts, .0228), .0032, 3, 50); c = []
    for s in (1, -1):
        c += [prism([(.0835 + k * .0125, -.022), (.0875 + k * .0125, -.022), (.0885 + k * .0125, -.06), (.0935 + k * .0127, -.1), (.1015 + k * .0125, -.135), (.0975 + k * .0125, -.1358), (.0895 + k * .0127, -.1), (.0845 + k * .0125, -.06)], .003, 'x', s * .0117) for k in range(4)]
    m.put(cut(b, *c, prism(rrect(.006, .05, .0028, .1265, -.078), .004, 'x', .0117)), fde); m.put(prism([(.0905, -.155), (.1515, -.1425), (.1545, -.1545), (.1535, -.1615), (.0935, -.1735), (.0905, -.166)], .0268), black, .0022, 2); [m.put(capsule((0, .0325 - k * .0008, .0815), (0, .0325, .1265), .0046, .0026, 12), brass, soft=True) for k in range(1)]; words(m, '30', .007, (.01155, -.112, .1235))
    c = Part('ar_bolt'); cb = cyl(.0118, .066, 'z', (0, .0645, .0685), 26); c.put(cut(cb, bar((-.0125, .0605, .078), (-.0085, .0685, .093))), bolt, .0006, 1); [c.put(box((.0012, .0028, .0022), (-.0114, .0605 + k * .0036, .047), (0, 0, 0)), black) for k in range(3)]
    return [p, m, c, q]

def dmr_():
    """Warden 762: long, heavy and slow to fire; the carbine of Kickplate's armoury with a rifle's barrel and a deep magazine"""
    global tan
    was = tan; globals()['tan'] = cera; ps = carbine(); globals()['tan'] = was; RAIL['dmr'] = [.1012, .03]
    for q in ps: q.name = q.name.replace('carbine', 'dmr')
    p = ps[0]; p.put(lathe([(.0098, .5), (.0098, .6), (.0092, .604)], 'z', (0, .062, 0), 26), blued); mb = prism(rrect(.027, .024, .006, 0, .062), .06, 'z', .632); p.put(cut(mb, cyl(.0062, .05, 'z', (0, .062, .655), 16), *[box((.05, .0115, .0075), (0, .062, .614 + k * .0155), (-18, 0, 0)) for k in range(3)]), black, .0013, 2)
    for s in (1, -1): p.put(tube([(s * .012, .036, .43), (s * .016, .03, .41), (s * .0175, .029, .27)], .0046, 10), black, soft=True); p.put(cyl(.007, .018, 'z', (s * .0175, .029, .262), 14), rubber, .0015)
    words(p, 'WARDEN', .0072, (.0162, .0425, .035)); words(p, 'CAL 7.62', .003, (.0162, .0355, .035)); words(p, 'MS 000219', .003, (-.0162, .0425, .025), -1); return ps

def lmg():
    """Capstan 556: fed from a belt in a soft box"""
    p = Part('lmg'); RAIL['lmg'] = [.1215, .0]
    rc = prism([(-.118, .03), (-.1, .024), (.178, .024), (.186, .034), (.186, .078), (-.118, .078)], .037); cut(rc, bar((-.03, .04, .03), (-.0155, .058, .105)), *[bar((s * .0185 - .0016, .032, -.095 + 0), (s * .0185 + .0016, .036, .165)) for s in (1, -1)]); p.put(rc, cera, .0024, 3)
    cv = prism([(-.1, .0785), (.152, .0785), (.152, .094), (.14, .109), (-.082, .109), (-.1, .099)], .0385); cut(cv, *[bar((s * .0193 - .0018, .0865, -.07 + k * .034), (s * .0193 + .0018, .0985, -.048 + k * .034)) for s in (1, -1) for k in range(6)]); p.put(cv, cera, .0042, 3); p.put(rail(-.078, .136, .1125), black); [p.put(cyl(.0046, .043, 'x', (0, .0845, z), 16), black, .0006, 1) for z in (.146,)]; p.put(box((.046, .007, .014), (0, .092, -.094)), black, .0014, 2)
    p.put(prism([(.02, .063), (.112, .063), (.112, .0765), (.02, .0765)], .02, 'x', .024), cera, .002, 2)   # the tray where the belt goes in (+x)
    for i in range(9): a = i / 8; p.put(capsule((.0305 + a * .018 - a * a * .002, .0745 - a * a * .066, .045), (.0305 + a * .018 - a * a * .002, .0745 - a * a * .066, .0885), .0046, .0046, 10), brass, soft=True); p.put(capsule((.0305 + a * .018 - a * a * .002, .0745 - a * a * .066, .0885), (.0305 + a * .018 - a * a * .002, .0745 - a * a * .066, .101), .0032, .0008, 8), Mat('#7d4a2a', .35, 1), soft=True); p.put(box((.0085, .0102, .011), (.0305 + a * .018, .0745 - a * a * .066, .058)), black, .0012, 1)
    hg = prism([(-.024, .03), (-.014, .022), (.014, .022), (.024, .03), (.024, .062), (.019, .07), (-.019, .07), (-.024, .062)], .19, 'z', .285); cut(hg, cyl(.017, .3, 'z', (0, .062, .3), 24), *[prism(rrect(.026, .0085, .004, .212 + k * .036, .046), .06) for k in range(5)]); p.put(hg, poly, .0026, 2)
    bl = lathe([(.0135, .18), (.0135, .24), (.0118, .245), (.0112, .56), (.0122, .562), (.0122, .575)], 'z', (0, .066, 0), 28); p.put(cut(bl, *[cyl(.0032, .22, 'z', (math.sin(a) * .0135, .066 + math.cos(a) * .0135, .41), 12) for a in [k * math.pi / 4 for k in range(8)]]), blued); p.put(prongs(.572, .622, .0125, .066, 5, .0062), black, .0005, 1)
    sh = lathe([(.0205, .2), (.022, .202), (.022, .378), (.0205, .38)], 'z', (0, .066, 0), 30); cut(sh, cyl(.019, .3, 'z', (0, .066, .3), 26), bar((-.03, .03, .19), (.03, .066, .39)), *[xform(prism(rrect(.019, .0066, .0032, .222 + k * .027, 0), .012, 'x', .0215), Matrix.Translation((0, .066, 0)) @ Matrix.Rotation(a, 4, 'Z')) for k in range(6) for a in [math.radians(d) for d in (35, 75, 105, 145)]]); p.put(sh, black, .0005, 1)   # the heat shield
    p.put(tube([(-.0, .09, .2), (-.016, .116, .208), (-.021, .131, .222), (-.021, .1345, .25), (-.021, .1345, .3)], .0042, 10), black, soft=True); p.put(capsule((-.021, .1345, .238), (-.021, .1345, .318), .0095, .0095, 18), poly, soft=True)   # the handle for the barrel
    p.put(lathe([(.0085, .36), (.0085, .5), (.0105, .503), (.0105, .52)], 'z', (0, .038, 0), 18), blued); [p.put(tube([(s * .012, .03, .5), (s * .019, .019, .48), (s * .021, .016, .3)], .0052, 10), black, soft=True) for s in (1, -1)]; [p.put(box((.014, .008, .022), (s * .021, .016, .29)), rubber, .002, 2) for s in (1, -1)]
    p.put(prism([(.535, .078), (.55, .078), (.546, .112), (.54, .112)], .006), black, .0008, 1); [p.put(prism([(.534, .078), (.552, .078), (.552, .118), (.546, .118)], .0022, 'x', s * .0085), black, .0005, 1) for s in (1, -1)]
    st = prism(smooth_pts([(-.116, .074), (-.2, .08), (-.262, .08), (-.27, .07), (-.272, -.03), (-.26, -.036), (-.235, -.01), (-.19, .018), (-.14, .03), (-.116, .032)], 64), .034); cut(st, prism(rrect(.05, .02, .008, -.205, .048), .06)); p.put(st, poly, .005, 3); p.put(cut(prism(smooth_pts([(-.268, .082), (-.28, .076), (-.284, .02), (-.281, -.034), (-.266, -.038)], 40), .037), *[bar((-.03, -.028 + k * .0125, -.3), (.03, -.0235 + k * .0125, -.2785)) for k in range(8)]), rubber, .003)
    pistolgrip(p, poly, 1.02); trigger(p, 1, black); [p.put(screw((s * .0192, y, z), .0036), bolt) for s in (1, -1) for z, y in ((-.1, .05), (.012, .034), (.12, .034), (.17, .06))]; words(p, 'CAPSTAN', .0085, (.0188, .05, -.04)); words(p, 'CAL 5.56  LINKED', .0032, (.0188, .0415, -.04)); words(p, 'DO NOT OPEN HOT', .0034, (-.0196, .102, .03), -1, paintr)
    m = Part('lmg_mag');  m.put(prism(rrect(.06, .08, .012, .014, -.022), .076, 'z', .076), Mat('#4b4838', .95, 0, grime=.85), .006, 3); m.put(prism(rrect(.064, .012, .004, .014, .014), .08, 'z', .076), black, .0015, 2); [m.put(box((.0035, .076, .012), (.014 + s * .0305, -.022, .076 + k * .022)), black, .0008, 1) for s in (1, -1) for k in (-1, 1)]; m.put(box((.02, .01, .004), (.014, -.045, .1155)), black, .001, 1); words(m, '100', .012, (.0446, -.03, .076))
    b = Part('lmg_bolt'); b.put(bar((-.0178, .0415, .032), (-.006, .0565, .102)), bolt, .001); b.put(tube([(-.0185, .034, .14), (-.034, .034, .142)], .0042, 10), black, soft=True); b.put(cyl(.0062, .016, 'x', (-.04, .034, .142), 16), black, .0015)
    return [p, m, b]

# ------------------------------------------------------------------ what can be bolted on. Muzzles sit at the end of the barrel (their own z 0), grips hang from the fore-end (their own y 0)
def x_():
    a = Part('x_quiet'); b = lathe([(.0145, -.03), (.0178, -.027), (.0178, .145), (.0168, .15)], 'z', (0, 0, 0), 36); cut(b, cyl(.0058, .03, 'z', (0, 0, .145), 18), *[cyl(.0024, .088, 'z', (math.cos(k * math.pi / 5) * .0184, math.sin(k * math.pi / 5) * .0184, .074), 12) for k in range(10)]); a.put(b, anod, .0004, 1); a.put(lathe([(.0184, -.012), (.0188, -.011), (.0188, .002), (.0184, .003)], 'z', (0, 0, 0), 36), black); words(a, 'QUIET 55', .0068, (.0181, .0, .012))
    c = Part('x_brake'); b = prism(rrect(.029, .0265, .0065, 0, 0), .062, 'z', .012); c.put(cut(b, cyl(.0062, .05, 'z', (0, 0, .03), 18), *[box((.06, .0125, .0082), (0, .001, -.004 + k * .0162), (-16, 0, 0)) for k in range(3)], *[cyl(.0021, .03, 'y', (sx, .014, -.002 + k * .0162), 10) for k in range(3) for sx in (-.005, .005)]), black, .0013, 2)
    v = Part('x_post'); v.put(prism([(-.022, -.006), (.022, -.006), (.02, .003), (-.02, .003)], .021), black, .0012, 2); g = lathe([(.0135, 0), (.0125, -.014), (.0118, -.03), (.0128, -.062), (.0138, -.074), (.0112, -.0785)], 'y', (0, -.005, 0), 28); v.put(cut(g, *[torus((0, -.02 - k * .0078, 0), .0135, .0012, 'y', 22) for k in range(6)]), poly, soft=True)
    w = Part('x_stop'); o = prism(smooth_pts([(-.048, -.003), (.05, -.003), (.052, -.01), (.03, -.03), (.014, -.041), (-.002, -.036), (-.03, -.016), (-.05, -.01)], 50), .0235); w.put(cut(o, *[bar((s * .0118 - .0014, -.03 + k * .0052, -.02), (s * .0118 + .0014, -.0272 + k * .0052, .024)) for s in (1, -1) for k in range(4)]), poly, .0045, 3)
    l = Part('x_laser'); b = prism(rrect(.03, .021, .0035, 0, .0135), .062, 'z', 0); l.put(cut(b, cyl(.0042, .01, 'z', (-.0075, .0165, .031), 16), cyl(.0042, .01, 'z', (.0075, .0165, .031), 16), cyl(.0024, .01, 'z', (0, .0085, .031), 12)), fde, .0014, 2); [l.put(cyl(.004, .0012, 'z', (x, .0165, .0285), 16), glass) for x in (-.0075, .0075)]; l.put(cyl(.0052, .005, 'y', (.006, .0255, -.012), 18), black, .0006, 1); l.put(cyl(.0042, .006, 'x', (.0165, .014, .008), 14), black, .0006, 1); l.put(prism([(-.02, -.002), (.02, -.002), (.02, .004), (-.02, .004)], .024), black, .001); words(l, 'LASER', .0045, (.0153, .0185, -.012)); l.put(tube([(0, .0125, -.03), (.002, .011, -.044), (.007, .004, -.06), (.012, -.004, -.085)], .002, 8), rubber, soft=True)
    f = Part('x_drum'); d = lathe([(.03, -.0195), (.041, -.018), (.041, .018), (.03, .0195)], 'x', (0, -.095, .112), 44); f.put(cut(d, *[xform(box((.06, .004, .03)), Matrix.Translation((0, -.095 + math.sin(a) * .046, .112 + math.cos(a) * .046)) @ Matrix.Rotation(-a, 4, 'X')) for a in [k * math.pi / 8 for k in range(16)]]), poly, .0015, 2); f.put(prism([(.076, .03), (.1325, .03), (.133, -.06), (.0805, -.06)], .0228), poly, .0025, 2); f.put(cyl(.018, .042, 'x', (0, -.095, .112), 30), black, .002, 2); words(f, '60', .012, (.0212, -.095, .112))
    n = Part('x_drone'); hull = prism([(-.11, -.012), (-.085, -.03), (.07, -.032), (.115, -.01), (.1, .016), (.02, .03), (-.08, .024)], .1); n.put(hull, cera, .01, 3); n.put(prism([(-.06, .024), (.02, .028), (.01, .04), (-.05, .038)], .06), black, .004, 2); n.put(ball(.021, (0, -.034, .082), 22), black, soft=True); n.put(cyl(.0105, .008, 'z', (0, -.034, .101), 20), glass)
    for sx in (1, -1):
        for sz in (1, -1): n.put(tube([(sx * .04, .004, sz * .05), (sx * .115, .016, sz * .1), (sx * .165, .02, sz * .135)], .0085, 12), cera, soft=True); n.put(lathe([(.016, .012), (.018, .016), (.018, .036), (.012, .042)], 'y', (sx * .165, 0, sz * .135), 24), black); n.put(torus((sx * .165, .03, sz * .135), .083, .0045, 'y', 40), black, soft=True); [n.put(box((.158, .0012, .012), (sx * .165, .046, sz * .135), (0, a, 8)), black) for a in (20, 110)]
    n.put(lathe([(.0075, -.02), (.0075, .15), (.0098, .152), (.0098, .175)], 'z', (0, -.056, .05), 18), blued); n.put(box((.03, .03, .07), (0, -.056, .0)), black, .004, 2); [n.put(tube([(s * .045, -.028, -.05), (s * .065, -.075, -.055), (s * .065, -.078, .05), (s * .045, -.03, .045)], .0042, 8), black, soft=True) for s in (1, -1)]; words(n, 'SPARROW', .018, (.0508, -.004, .005)); n.put(box((.006, .004, .012), (0, .042, -.04)), paintr)
    return [a, c, v, w, l, f, n]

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
todo = dict(ar=ar, dmr=dmr_, lmg=lmg, x=x_, ak=ak, smg=smg, shotgun=shotgun_, sniper=sniper, pistol=pistol, s_dot=s_dot, s_holo=s_holo, s_prism=s_prism, s_scope=s_scope, hand_r=lambda: hand2(1), hand_l=lambda: hand2(-1), helmet=helmet, vest=vest)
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
