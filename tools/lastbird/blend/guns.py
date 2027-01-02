# The guns, the sights and the hands of Last Bird Out: made-up designs.  blender -b -P tools/lastbird/blend/guns.py -- [name ...] [--lite] [--sheet DIR]
# A gun points along +z with its grip at the origin; the shooter's right is -x. Parts called x_mag, x_bolt, x_pump move. A sight is
# built on top of a rail (its own y 0) and looked through along z. The shapes' tools, and a few of the pieces, are Kickplate's.
import sys, os
K = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kickplate/blend'); sys.path.insert(0, K); __file__ = os.path.join(K, 'arms.py')
src = open(__file__).read(); exec(compile(src[:src.index('if LITE: _rail = rail')], __file__, 'exec'))
black = Mat('#1d1f21', .5, 1, wear=.6, grime=.8, bare='#8b8d8f'); blued = Mat('#24272b', .38, 1, wear=.5, grime=.8, bare='#9a9c9e'); fde = Mat('#8a7455', .6, 0, wear=.4, grime=.8, bare='#b3a07c'); ply = Mat('#6b3a1c', .42, 0, wear=.5, grime=.75, bare='#a06f42'); bake_ = Mat('#4d2414', .4, 0, wear=.35, grime=.7, bare='#7c4528'); lens = Mat('#20160c', .04, 0); hazard = Mat('#b3481b', .5, 0, wear=.3)
# (finishes: a coat on metal is no mirror, only what is rubbed off it is; blued steel is)
for m_, c_, r_ in ((steel, '#2f3134', .5), (park, '#2b2d2f', .58), (black, '#2a2c2e', .52)): m_.color, m_.rough, m_.metal, m_.cls = lin(c_), r_, 0., 0
blued.color, blued.rough, blued.metal, blued.cls = lin('#4b5057'), .34, .9, 0; bolt.color, bolt.rough, bolt.cls = lin('#b9b8b4'), .26, 4; poly.color = lin('#2c2d2e'); rubber.color = lin('#202122'); fde.color = lin('#8f7a59')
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
paint = Mat('#b9b7ae', .7, 0, grime=.9); paintr = Mat('#a8281c', .6, 0); anod = Mat('#26282b', .44, 1, wear=.5, grime=.8, bare='#8b8d8f'); cera = Mat('#4a4d50', .5, 0, grime=.85); anod.color, anod.rough, anod.metal, anod.cls, cera.cls = lin('#2e3033'), .46, 0., 0, 0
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

def ar(D=False):
    """Halyard 556; and (D) Warden 762, longer, grey, with a raised cheek and a box of bigger rounds"""
    global anod, fde
    if D: was = anod, fde; anod, fde = cera, poly
    try: return ar_(D)
    finally:
        if D: anod, fde = was
def ar_(D):
    nm = 'dmr' if D else 'ar'; Z = .5195 if D else .4435; p = Part(nm); RAIL[nm] = [.1012, .03 if D else .02]
    # the upper: a tube on feet, flat on top for its rail
    up = prism(oval(.0148, .0098, .0495, .0915, .0655, .0176), .236, 'z', .033); cut(up, bar((-.03, .0585, .036), (-.0125, .0755, .1)), cyl(.0132, .5, 'z', (0, .0645, 0), 26)); p.put(up, anod, .0013, 2)
    p.put(rail(-.083, .15, .0925), black); p.put(rail(.1535, Z, .0925), black)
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
    words(p, 'WARDEN' if D else 'HALYARD', .0062, (.0154, .0232, .103)); words(p, 'CAL 7.62  MULTI' if D else 'CAL 5.56  MULTI', .0026, (.0154, .0178, .103)); words(p, 'MS 000219' if D else 'MS 004417', .0028, (.0133, .0425, .0285)); words(p, 'SAFE', .0027, (.0133, .0425, -.0265)); words(p, 'FIRE', .0027, (.0133, .0285, -.0045), 1, paintr); words(p, 'KNAPP & OSEI ARMS', .0027, (-.0154, .0212, .103), -1)
    pistolgrip(p, poly); trigger(p, .98, black)
    # the tube behind, its nut and plate, and the stock
    p.put(lathe([(.0125, -.1), (.0165, -.0985), (.0165, -.0865), (.0155, -.085)], 'z', (0, .0645, 0), 30), anod); p.put(cut(lathe([(.0168, -.1055), (.0168, -.0995)], 'z', (0, .0645, 0), 30), *[xform(box((.004, .006, .02)), Matrix.Translation((math.cos(a) * .0172, .0645 + math.sin(a) * .0172, -.1025))) for a in [k * math.pi / 3 for k in range(6)]]), black, .0005, 1); p.put(prism(rrect(.034, .04, .01, 0, .058), .0032, 'z', -.0975), black, .0006, 1); p.put(torus((.0205, .049, -.0975), .0058, .0016, 'z', 18), black, soft=True)
    p.put(cyl(.0143, .14, 'z', (0, .0645, -.17), 28), black, .0008, 1); stock(p, poly, -.146)
    if D: p.put(prism([(-.156, .084), (-.226, .084), (-.235, .09), (-.228, .0985), (-.168, .0985), (-.156, .0925)], .03), poly, .0055, 3); [p.put(cyl(.0035, .016, 'y', (0, .08, z), 14), bolt) for z in (-.176, -.212)]; p.put(cyl(.0062, .036, 'x', (0, .073, -.194), 20), black, .0008, 1)
    for z in (-.05, .022, .094): p.put(box((.0302, .0009, .0009), (0, .0502, z)), black)   # where the two halves meet
    for s in (1, -1): p.put(tube([(s * .0143, .036, -.072), (s * .0195, .033, -.0745), (s * .0195, .026, -.0745), (s * .0143, .0235, -.072)], .0014, 8), bolt, soft=True)   # a loop for a sling
    # the fore-end, the barrel in it, and what is at the end of that
    p.put(guard(.1535, Z), fde, .0006, 1); p.put(bar((-.0085, .08, .1535), (.0085, .0895, Z)), fde, .0008, 1); p.put(lathe([(.0192, .146), (.0205, .148), (.0205, .1525), (.0185, .1535)], 'z', (0, .062, 0), 28), black); [p.put(screw((s * .0132, .0478, z), .0023), bolt) for s in (1, -1) for z in (.163, .176)]
    p.put(lathe([(.0092, .15), (.0092, Z - .0135), (.0078, Z - .0095), (.0078, .487 if not D else .604)], 'z', (0, .062, 0), 26), blued)
    if not D: p.put(prongs(.4835, .531, .0111), black, .0005, 1); p.put(cyl(.0096, .0035, 'z', (0, .062, .4825), 6), bolt, .0005, 1)
    else: mb = prism(rrect(.027, .024, .006, 0, .062), .06, 'z', .632); p.put(cut(mb, cyl(.0062, .05, 'z', (0, .062, .655), 16), *[box((.05, .0115, .0075), (0, .062, .614 + k * .0155), (-18, 0, 0)) for k in range(3)]), black, .0013, 2); p.put(lathe([(.0102, .588), (.0102, .601)], 'z', (0, .062, 0), 22), black)
    # sights folded down, a lamp, its lead and the clip that holds it
    for z, s in ((-.066, 1), (Z - .0135, -1)): p.put(prism([(z - .0135, .099), (z + .0135, .099), (z + .012, .106), (z + .002, .1085), (z - .012, .1075)], .0215), black, .0012, 2); p.put(cyl(.0024, .025, 'x', (0, .1035, z - s * .009), 12), bolt)
    q = Part('x_lamp'); q.put(prism([(.0, -.006), (.045, -.006), (.045, .004), (.0, .004)], .008, 'x', 0), black, .001); q.put(lathe([(.0088, -.012), (.0098, -.01), (.0098, .04), (.0128, .047), (.0128, .066), (.0118, .068)], 'z', (-.0125, 0, 0), 26), anod); q.put(cyl(.0108, .002, 'z', (-.0125, 0, .067), 24), glass); q.put(tube([(-.0125, .002, -.012), (-.01, .009, -.026), (-.002, .0145, -.045), (.002, .0155, -.075)], .0019, 8), rubber, soft=True)
    if D:
        m = Part('dmr_mag'); m.put(bar((-.0112, -.02, .0745), (.0112, .032, .1335)), anod, .001); b = bevel(prism(smooth_pts([(.0715, -.009), (.1375, -.009), (.1378, -.05), (.1425, -.112), (.0745, -.124), (.0716, -.06)], 60), .0268), .0034, 3, 50)
        m.put(cut(b, *[prism([(.08 + k * .0135, -.02), (.0855 + k * .0135, -.02), (.0875 + k * .0135, -.108), (.082 + k * .0135, -.109)], .003, 'x', s * .0136) for s in (1, -1) for k in range(4)]), poly); m.put(prism([(.071, -.118), (.1455, -.1055), (.1475, -.1135), (.0725, -.1275)], .0295), black, .002, 2); m.put(capsule((0, .0325, .081), (0, .0325, .127), .0056, .003, 12), brass, soft=True); words(m, '20', .008, (.01345, -.085, .127))
        c = Part('dmr_bolt'); c.put(cut(cyl(.0118, .066, 'z', (0, .0645, .0685), 26), bar((-.0125, .0605, .078), (-.0085, .0685, .093))), bolt, .0006, 1); return [p, m, c]
    m = Part('ar_mag'); pts = smooth_pts([(.0745, .03), (.1335, .03), (.1338, -.03), (.139, -.09), (.1505, -.148), (.0945, -.1595), (.0805, -.1), (.0752, -.03)], 72); b = bevel(prism(pts, .0228), .0032, 3, 50); c = []
    for s in (1, -1):
        c += [prism([(.0835 + k * .0125, -.022), (.0875 + k * .0125, -.022), (.0885 + k * .0125, -.06), (.0935 + k * .0127, -.1), (.1015 + k * .0125, -.135), (.0975 + k * .0125, -.1358), (.0895 + k * .0127, -.1), (.0845 + k * .0125, -.06)], .003, 'x', s * .0117) for k in range(4)]
    m.put(cut(b, *c, prism(rrect(.006, .05, .0028, .1265, -.078), .004, 'x', .0117)), fde); m.put(prism([(.0905, -.155), (.1515, -.1425), (.1545, -.1545), (.1535, -.1615), (.0935, -.1735), (.0905, -.166)], .0268), black, .0022, 2); [m.put(capsule((0, .0325 - k * .0008, .0815), (0, .0325, .1265), .0046, .0026, 12), brass, soft=True) for k in range(1)]; words(m, '30', .007, (.01155, -.112, .1235))
    c = Part('ar_bolt'); cb = cyl(.0118, .066, 'z', (0, .0645, .0685), 26); c.put(cut(cb, bar((-.0125, .0605, .078), (-.0085, .0685, .093))), bolt, .0006, 1); [c.put(box((.0012, .0028, .0022), (-.0114, .0605 + k * .0036, .047), (0, 0, 0)), black) for k in range(3)]
    return [p, m, c, q]

def dmr_(): return ar(True)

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
    for s in (1,): p.put(cut(prism([(-.05, .05), (.055, .05), (.05, .066), (.035, .0935), (-.03, .0935), (-.045, .066)], .0045, 'x', .0192), *[prism(rrect(.022, .012, .004, z, .074), .03, 'x', .0192) for z in (-.014, .018)]), black, .0008, 1); p.put(prism([(-.045, .046), (.05, .046), (.05, .057), (-.045, .057)], .006, 'x', .0178), black, .0012); [p.put(screw((.0215, .056, z), .0032), bolt) for z in (-.035, .003, .04)]; p.put(box((.022, .0045, .09), (.01, .0918, .002)), black, .0006, 1)
    for s in (1, -1): [p.put(ball(1, (s * .0161, y, z), 12, (.0012, .0026, .0026)), blued, soft=True) for z, y in ((-.092, .057), (-.092, .04), (.118, .058), (.14, .058), (.142, .042), (.05, .03))]; p.put(prism(smooth_pts([(.05, .03), (.122, .03), (.126, .036), (.118, .0415), (.056, .0415), (.046, .036)], 30), .0012, 'x', s * .0163), blued, .0005, 1)   # pressed in over the magazine
    p.put(cyl(.0062, .004, 'x', (-.0182, .05, -.03), 20), blued, .0008, 1); p.put(prism([(-.1035, .0735), (-.0965, .0715), (-.0965, .0815), (-.1025, .0815)], .012), bolt, .0008, 1); words(p, 'VOLK 762', .0046, (.0163, .0345, -.072)); words(p, 'K 4471', .0036, (.0163, .0475, .147)); [words(p, t, .0036, (-.0163, y, -.072), -1) for t, y in (('AB', .0565), ('OD', .0435))]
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
    for s in (1, -1): p.put(cut(prism([(-.084, .056), (.108, .056), (.104, .0625), (-.08, .0625)], .0022, 'x', s * .0184), *[bar((s * .0184 - .003, .05, -.07 + k * .0125), (s * .0184 + .003, .07, -.0655 + k * .0125)) for k in range(6)]), black, .0006, 1); [p.put(cyl(.0034, .0016, 'x', (s * .0183, .0855 - .037 * j, z), 16), bolt, .0003, 1) for z, j in ((-.082, 0), (.155, 0), (-.07, 1), (.1, 1), (-.006, 1))]
    p.put(bar((.0168, .0765, .03), (.0186, .0835, .128)), black, .0006, 1); p.put(cut(prism([(-.108, .088), (-.092, .088), (-.09, .052), (-.108, .05)], .0385), *[bar((-.03, .056 + k * .0062, -.12), (.03, .0588 + k * .0062, -.1065)) for k in range(5)]), black, .0022, 2); words(p, 'SKUA 9', .0068, (.0183, .0722, -.045)); words(p, 'CAL 9 MM   SB 1180', .0026, (.0183, .0668, -.045)); words(p, 'SAFE', .0026, (.0157, .046, -.034)); words(p, 'FIRE', .0026, (.0157, .027, -.008), 1, paintr)
    for z, q in ((-.072, 1), (.28, -1)): p.put(prism([(z - .0125, .099), (z + .0125, .099), (z + .011, .105), (z, .1072), (z - .011, .106)], .02), black, .0012, 2); p.put(cyl(.0022, .0235, 'x', (0, .1028, z - q * .008), 12), bolt)
    p.put(box((.004, .012, .01), (.0166, .034, .058)), hazard, .001); p.put(cyl(.005, .003, 'x', (-.0165, .034, .052), 14), black, .0005, 1)
    pistolgrip(p, poly); trigger(p, m=black); fg = prism([(.196, .035), (.232, .035), (.23, .012), (.222, -.004), (.206, -.004), (.2, .012)], .026); p.put(fg, poly, .005, 3)
    m = Part('smg_mag'); b = bevel(prism(smooth_pts([(.074, .03), (.104, .03), (.106, -.05), (.114, -.13), (.118, -.168), (.086, -.172), (.08, -.11), (.074, -.04)], 48), .0215), .0025, 2, 50); cut(b, *[bar((s * .0108 - .0012, -.15 + 0 * k, .083 + k * .011), (s * .0108 + .0012, -.03, .0865 + k * .011)) for s in (1, -1) for k in range(2)]); m.put(b, poly); m.put(prism([(.083, -.166), (.122, -.161), (.124, -.172), (.084, -.178)], .025), black, .002)
    c = Part('smg_bolt'); c.put(bar((-.0165, .0605, .031), (-.008, .0775, .079)), bolt, .0015); c.put(cyl(.0045, .018, 'x', (.026, .08, .115), 14), black, .001, 1)
    return [p, m, c]

def shotgun_():
    """Bosun 12"""
    global walnut, grain
    w, g = walnut, grain; globals()['walnut'] = poly; globals()['grain'] = lambda p: poly.color; ps = shotgun(); globals()['walnut'], globals()['grain'] = w, g; RAIL['shotgun'] = [.1, .05]; p = ps[0]; p.put(rail(-.02, .12, .0925, .019), black)
    for s in (1, -1): [p.put(cyl(.0042, .0022, 'x', (s * .0188, y, z), 18), bolt, .0004, 1) for y, z in ((.04, -.03), (.042, .075))]; [p.put(cut(cyl(.0042, .0026, 'x', (s * .0189, y, z), 18), box((.006, .0012, .01), (s * .0202, y, z), (35, 0, 0))), black, .0003, 1) for y, z in ((.04, .105),)]
    p.put(bar((-.0178, .0575, .02), (-.0115, .0785, .088)), bolt, .0012); p.put(tube([(-.0165, .068, .074), (-.03, .0685, .076)], .0042, 12), bolt, soft=True); p.put(ball(.0062, (-.031, .0685, .0762), 16), black, soft=True)
    p.put(cut(prism([(-.0836, .046), (-.064, .034), (-.064, .084), (-.0845, .067)], .0385), *[bar((-.03, .046 + k * .0052, -.1), (.03, .0482 + k * .0052, -.0815)) for k in range(4)]), steel, .002, 2); p.put(cyl(.0046, .012, 'y', (0, .0905, -.045), 18), black, .0012, 2); words(p, 'BOSUN 12', .0075, (.0187, .0655, .03)); words(p, '12 GA  3 IN', .0032, (.0187, .0575, .03)); words(p, 'MARINE ARMS WORKS', .0028, (-.0187, .0495, .035), -1)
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

def pistol():
    """Petrel 9"""
    p = Part('pistol'); RAIL['pistol'] = [.0815, 0]
    g = prism(smooth_pts([(-.02, .03), (.02, .03), (.0145, .006), (.0165, -.012), (.0085, -.034), (.0095, -.05), (-.001, -.0885), (-.0335, -.0895), (-.042, -.08), (-.0345, -.05), (-.0265, -.022), (-.0285, .0), (-.039, .0155), (-.05, .024), (-.05, .03), (-.034, .033)], 84), .0285); bevel(g, .0075, 4, 50); cut(g, prism(smooth_pts([(-.012, -.006), (.004, -.014), (.0, -.072), (-.02, -.074), (-.028, -.05), (-.018, -.02)], 30), .0016, 'x', .0146), prism(smooth_pts([(-.012, -.006), (.004, -.014), (.0, -.072), (-.02, -.074), (-.028, -.05), (-.018, -.02)], 30), .0016, 'x', -.0146), *[bar((-.008, -.022 - k * .0062, .002 - k * .0008), (.008, -.0195 - k * .0062, .03)) for k in range(8)], *[bar((-.007, -.03 - k * .006, -.06), (.007, -.0278 - k * .006, -.0305 - k * .0022)) for k in range(8)]); p.put(g, poly)
    fr = prism([(-.046, .0285), (-.03, .024), (.02, .018), (.07, .017), (.148, .0205), (.153, .026), (.153, .0415), (-.046, .0415)], .0268); cut(fr, *[bar((-.02, .015, .09 + k * .0125), (.02, .0218, .0955 + k * .0125)) for k in range(4)], *[bar((s * .0134 - .0016, .0285, .082), (s * .0134 + .0016, .0335, .148)) for s in (1, -1)], *[bar((s * .0134 - .0008, .0375, -.03), (s * .0134 + .0008, .0382, .14)) for s in (1, -1)]); p.put(fr, poly, .0016, 2)
    gd = prism([(.013, .024), (.0165, .006), (.0225, -.008), (.032, -.0155), (.062, -.0165), (.071, -.011), (.0735, .0), (.0705, .02), (.067, .02), (.0692, .0), (.067, -.0078), (.06, -.0122), (.034, -.0115), (.0265, -.0058), (.021, .007), (.0175, .024)], .0135); p.put(gd, poly, .0016, 2); p.put(prism(smooth_pts([(.036, .026), (.0455, .026), (.0435, .012), (.047, .002), (.0425, -.0085), (.0392, -.007), (.0405, .002), (.0372, .012)], 26), .0078), black, .0014, 2); p.put(prism(smooth_pts([(.0418, .012), (.0447, .0115), (.0482, .0015), (.0452, -.005), (.0438, -.004), (.0452, .0015)], 18), .003), bolt, .0005, 1)
    p.put(prism(smooth_pts([(-.012, .0335), (.018, .0325), (.03, .0335), (.03, .038), (.012, .0395), (-.012, .0405)], 24), .0026, 'x', .0146), black, .0008, 1); p.put(prism([(.034, .0305), (.046, .0305), (.046, .0365), (.034, .0365)], .0302), black, .0008, 1); p.put(cyl(.0046, .0304, 'x', (0, .0075, .0195), 18), black, .0008, 1); [p.put(cyl(.0024, .0276, 'x', (0, y, z), 14), black, .0003, 1) for y, z in ((.0265, .0105), (.0275, .06), (.0255, -.026))]
    hm = prism(smooth_pts([(-.046, .038), (-.04, .046), (-.0445, .0535), (-.0505, .0635), (-.0565, .0645), (-.0585, .0595), (-.0535, .0525), (-.0515, .044)], 34), .0074); cut(hm, cyl(.0024, .03, 'x', (0, .0592, -.0535), 14), *[bar((-.01, .0598 + k * .0014, -.0605), (.01, .0604 + k * .0014, -.0572)) for k in range(3)]); p.put(hm, black, .0009, 2)
    p.put(lathe([(.0073, .08), (.0073, .1535), (.0066, .1552)], 'z', (0, .0585, 0), 30), bolt); cut(p.items[-1][0], cyl(.0054, .03, 'z', (0, .0585, .15), 22)); p.put(cyl(.0042, .05, 'z', (0, .0468, .125), 18), black); words(p, 'PB 77120', .0026, (.0135, .0255, .0585))
    s = Part('pistol_bolt'); sl = prism([(-.0133, .0425), (.0133, .0425), (.0133, .0655), (.0112, .0722), (.0078, .0752), (-.0078, .0752), (-.0112, .0722), (-.0133, .0655)], .196, 'z', .053)
    cut(sl, box((.02, .021, .037), (-.0085, .0695, .057)), cyl(.0079, .07, 'z', (0, .0585, .14), 26), cyl(.0048, .05, 'z', (0, .0468, .14), 18), *[box((.0026, .034, .0026), (q * .0134, .059, -.0375 + k * .0052), (14, 0, 0)) for q in (1, -1) for k in range(8)], *[box((.0026, .034, .0026), (q * .0134, .059, .108 + k * .0052), (14, 0, 0)) for q in (1, -1) for k in range(6)], prism([(.153, .04), (.153, .0515), (.1435, .04)], .05), *[bar((-.0062 + k * .0031, .0744, -.0), (-.0062 + k * .0031 + .0012, .078, .036)) for k in range(5)], *[bar((-.0062 + k * .0031, .0744, .078), (-.0062 + k * .0031 + .0012, .078, .128)) for k in range(5)], bar((-.004, .0435, -.05), (.004, .066, -.0395)), *[prism([(q * .0143, .066), (q * .0143, .0785), (q * .0068, .0785)][::int(q)], .03, 'z', .148) for q in (1, -1)]); s.put(sl, steel, .0011, 2)
    s.put(cut(bar((-.0072, .0595, .0395), (.0052, .0738, .0745)), bar((-.0076, .0715, .0395), (.006, .075, .046))), bolt, .0008, 1); s.put(bar((-.0138, .0605, .018), (-.0118, .0645, .0385)), black, .0005, 1); s.put(box((.0078, .0195, .0012), (0, .0548, -.0452)), black, .0004, 1); s.put(cyl(.0022, .0012, 'z', (0, .0605, -.0458), 14), bolt)
    s.put(prism([(.134, .0745), (.1465, .0745), (.1445, .0822), (.1365, .0822)], .0036), black, .0005, 1); s.put(cyl(.0013, .0008, 'z', (0, .0797, .1361), 12), Mat('#cfe0b0', .4)); s.put(cut(prism([(-.0405, .0745), (-.0215, .0745), (-.0235, .0815), (-.032, .0828), (-.0405, .0828)], .0222), box((.0038, .0088, .04), (0, .0832, -.031)), *[bar((-.02, .0757 + k * .0016, -.0415), (.02, .0763 + k * .0016, -.0399)) for k in range(3)]), black, .0008, 2); [s.put(cyl(.0014, .0009, 'z', (x, .0797, -.0406), 14), Mat('#e8e6d8', .5)) for x in (-.0062, .0062)]; words(s, 'PETREL 9', .0058, (.0133, .0605, .058)); words(s, 'KNAPP & OSEI ARMS', .0025, (.0133, .0545, .058)); words(s, 'CAL 9 MM', .0026, (-.0133, .0478, .058), -1)
    m = Part('pistol_mag'); m.put(bar((-.0105, -.086, -.03), (.0105, .03, -.002)), bolt, .0015); k = prism([(-.0455, -.0885), (-.0015, -.0875), (.0015, -.0925), (-.0005, -.0985), (-.0445, -.1)], .0305); m.put(k, poly, .0032, 3); m.put(capsule((0, .0335, -.026), (0, .0345, -.004), .0046, .003, 12), brass, soft=True)
    return [p, s, m]

# ------------------------------------------------------------------ sights
def collar(a, r, R, z0, z1, m, p, back=True, ridges=0, seg=56):
    """a round end one looks into: rolled over outside, stepping in like a well's wall"""
    k = (R - r); q = [(R - k * .28, z0), (R - k * .08, z0 + .0005), (R, z0 + .002)]; i = [(r, z0 + .0075), (r + k * .16, z0 + .0072), (r + k * .16, z0 + .0052), (r + k * .32, z0 + .005), (r + k * .32, z0 + .0031), (r + k * .48, z0 + .0029), (r + k * .5, z0 + .0006)]
    pts = i + q + [(R, z1 - .0008), (R - .0008, z1), (r, z1)]
    if not back: pts = [(x, z0 + z1 - z) for x, z in reversed(pts)]
    o = lathe(pts, 'z', a, seg, True)
    if ridges: cut(o, *[box((.0011, .003, (z1 - z0) * .7), (a[0] + math.cos(t) * R, a[1] + math.sin(t) * R, a[2] + (z0 + z1) / 2), (0, 0, math.degrees(t) - 90)) for t in [j * 2 * math.pi / ridges for j in range(ridges)]])
    p.put(o, m)
def foot(p, z0, z1, h, w=.0285, top=.019):
    """a clamp on the rail: two jaws, a waist with a hole through it, two bolts and a lever to throw"""
    L = z1 - z0; c = (z0 + z1) / 2; x = w / 2
    b = prism([(-x, .0052), (-x, -.0015), (-.0137, -.0068), (-.0116, -.0068), (-.0109, -.0012), (.0109, -.0012), (.0116, -.0068), (.0137, -.0068), (x, -.0015), (x, .0052), (x - .0022, .0078), (-x + .0022, .0078)], L, 'z', c); cut(b, *[bar((-.03, -.01, z - .0016), (.03, -.0038, z + .0016)) for z in [z0 + L * k / 5 for k in range(1, 5)]], bar((-.0022, .0005, z0 - .01), (.0022, .012, z0 + .0016)), bar((-.0022, .0005, z1 - .0016), (.0022, .012, z1 + .01))); p.put(b, anod, .0008, 2)
    t = top / 2; r = prism([(-t - .0015, .0072), (t + .0015, .0072), (t - .0022, .0072 + (h - .0072) * .3), (t - .0022, .0072 + (h - .0072) * .62), (t + .0006, h + .001), (-t - .0006, h + .001), (-t + .0022, .0072 + (h - .0072) * .62), (-t + .0022, .0072 + (h - .0072) * .3)], L * .8, 'z', c); cut(r, *([prism(rrect(L * .34, (h - .0072) * .48, .002, c, .0072 + (h - .0072) * .48), .05)] if h > .015 else []), *[bar((-.03, .0092 + k * .0026, z0 + L * .1 - .004), (.03, .0102 + k * .0026, z0 + L * .1 + .0008)) for k in range(int((h - .0095) / .0026))]); p.put(r, anod, .0007, 2)
    for z in (c - L * .27, c + L * .27): p.put(cyl(.0044, .0042, 'x', (-x - .0016, .0016, z), 6), black, .0005, 1); p.put(cyl(.0026, .0068, 'x', (-x - .002, .0016, z), 14), bolt, .0004, 1); p.put(cut(cyl(.0042, .0026, 'x', (x + .0008, .0016, z), 20), box((.003, .0013, .012), (x + .0022, .0016, z), (30, 0, 0))), black, .0004, 1)
    p.put(prism(smooth_pts([(c - L * .3, -.0024), (c - L * .22, -.0042), (c + L * .2, -.0036), (c + L * .36, -.0012), (c + L * .3, .0012), (c - L * .22, .0022)], 26), .0026, 'x', -x - .0054), black, .0007, 1)
def turret(p, at, ax, r, l, n=18):
    d = {'x': 0, 'y': 1}[ax]; sg = 1 if at[d] >= 0 else -1; t = cut(cyl(r, l, ax, at, 32), *[box(((.0013, l * 1.0, .0013) if ax == 'y' else (l * 1.0, .0013, .0013)), tuple(at[i] + (math.cos(u) * r if i == (0 if ax == 'y' else 1) else math.sin(u) * r if i == 2 else sg * l * .22) for i in range(3))) for u in [k * 2 * math.pi / n for k in range(n)]]); p.put(t, black, .0006, 1)
    e = [*at]; e[d] += sg * (l / 2 + .0002); p.put(cut(cyl(r * .72, .0012, ax, tuple(e), 28), box((.02, .0012, .0014) if ax == 'y' else (.0012, .02, .0014), tuple(e[i] + (sg * .0006 if i == d else 0) for i in range(3)))), anod, .0003, 1)
def s_dot():
    """a tube of a red dot: 24 mm to look through"""
    p = Part('s_dot'); a = (0, .032, 0); foot(p, -.022, .022, .0165); p.put(cut(lathe([(.0143, -.03), (.0172, -.03), (.0172, .031), (.0143, .031)], 'z', a, 56, True), *[torus((0, .032, z), .0174, .0005, 'z', 56) for z in (-.0225, -.0195, .0195, .0225)]), anod); collar(a, .0143, .0192, -.0375, -.026, rubber, p); collar(a, .0143, .0188, .0255, .0375, anod, p, False)
    sd = prism(rrect(.026, .02, .004, .003, .032), .009, 'x', -.0195); p.put(sd, anod, .0012, 2); turret(p, (-.0262, .033, .004), 'x', .0088, .0085, 20); p.put(prism(rrect(.018, .016, .003, .004, 0), .006, 'y', .0505) if False else cyl(.0082, .006, 'y', (0, .0502, .004), 28), anod, .0008, 1); turret(p, (0, .0555, .004), 'y', .0066, .006, 14); [p.put(screw((s * .0175, .032 + q * .0045, -.014 + 0 * q), .0016), bolt) for s in (1,) for q in (1, -1)]; words(p, 'PINPOINT', .0038, (.0174, .0305, .006))
    for s in (-1, 1): p.put(tube([(s * .0188, .0285, .032), (s * .0205, .02, .018), (s * .0205, .02, -.014), (s * .0192, .0275, -.03)], .0011, 8), rubber, soft=True)
    return [p]
def s_holo():
    """a window in a box"""
    p = Part('s_holo'); foot(p, -.03, .03, .0085, .029, .022)
    b = prism([(-.0455, .0085), (.039, .0085), (.039, .0155), (.033, .0172), (-.012, .0172), (-.016, .0205), (-.042, .0205), (-.0465, .0172)], .0325); cut(b, *[bar((s * .01625 - .0011, .0112, -.04 + k * .006), (s * .01625 + .0011, .0158, -.0375 + k * .006)) for s in (1, -1) for k in range(5)]); p.put(b, anod, .0017, 2)
    hood = prism(rrect(.0455, .0435, .0068, 0, .0362), .047, 'z', .014); cut(hood, prism(rrect(.0365, .031, .004, 0, .0365), .08, 'z', .014), bar((-.03, .053, .0), (.03, .062, .006)), bar((-.03, .053, .022), (.03, .062, .028)), *[prism(rrect(.02, .0075, .003, .016, y), .0032, 'x', s * .0228) for s in (1, -1) for y in (.029, .041)]); p.put(hood, anod, .0014, 2)
    p.put(cut(prism(rrect(.0395, .034, .005, 0, .0365), .0035, 'z', -.0085), prism(rrect(.0352, .0298, .0036, 0, .0365), .02, 'z', -.0085)), black, .0006, 1)   # a lip round the glass
    p.put(prism(rrect(.027, .0092, .003, 0, .0158), .0022, 'z', -.0462), rubber, .0009, 2); [p.put(prism(rrect(.0085, .0058, .0024, x, .0158), .0026, 'z', -.0472), rubber, .0009, 2) for x in (-.0068, .0068)]; [p.put(prism([(x - .0016, .0158 - .0011 * d), (x + .0016, .0158 - .0011 * d), (x, .0158 + .0015 * d)][::d], .0004, 'z', -.0486), paint) for x, d in ((-.0068, 1), (.0068, -1))]
    for s in (1, -1): [p.put(cut(cyl(.0027, .0024, 'x', (s * .0236, y, z), 20), box((.002, .0011, .008), (s * .0248, y, z), (40 * z / .03, 0, 0))), bolt, .0003, 1) for y, z in ((.05, .031), (.05, -.003), (.0225, .031))]
    p.put(lathe([(.0078, .036), (.0078, .0435), (.0066, .0448)], 'z', (-.0055, .0128, 0), 24), black); p.put(tube([(-.0135, .0135, .038), (-.019, .012, .03), (-.018, .0115, .02)], .0009, 8), rubber, soft=True); words(p, 'RINGLIGHT', .0042, (.0229, .0205, .012)); words(p, 'CLASS 2 LASER', .0021, (-.0165, .0186, -.029), -1, paint); p.put(box((.0462, .0036, .009), (0, .0188, .0215)), hazard, .0008, 1)
    return [p]
def s_prism():
    """a short scope, 3.5 times"""
    p = Part('s_prism'); a = (0, .036, 0); foot(p, -.027, .029, .0175)
    body = prism([(-.0165, .021), (-.0115, .0172), (.0115, .0172), (.0165, .021), (.0178, .034), (.0165, .0465), (.0105, .053), (-.0105, .053), (-.0165, .0465), (-.0178, .034)], .07, 'z', .012); cut(body, cyl(.0125, .2, 'z', a, 30), *[bar((s * .0178 - .0013, .0285, -.01 + k * .0066), (s * .0178 + .0013, .0425, -.0068 + k * .0066)) for s in (1, -1) for k in (5, 6)]); p.put(body, anod, .0022, 3)
    p.put(lathe([(.0133, -.053), (.0156, -.053), (.0156, -.034), (.0168, -.0305), (.0168, -.022), (.0133, -.022)], 'z', a, 56, True), anod); collar(a, .0134, .0192, -.0645, -.0485, rubber, p, True, 30); p.put(lathe([(.0155, .045), (.0172, .045), (.0188, .051), (.0188, .066), (.0155, .066)], 'z', a, 56, True), anod); collar(a, .0158, .0202, .0615, .075, anod, p, False)
    turret(p, (-.0218, .036, .014), 'x', .0076, .009); turret(p, (0, .0565, .014), 'y', .0076, .008); p.put(cut(prism([(.022, .052), (.046, .052), (.044, .0572), (.024, .0572)], .0068), prism([(.024, .0555), (.044, .0555), (.044, .06), (.024, .06)], .0042)), anod, .0006, 1); p.put(capsule((0, .0562, .026), (0, .0562, .042), .0017, .0017, 12), hazard, soft=True); [p.put(screw((s * .0173, .024, z), .0019), bolt) for s in (1, -1) for z in (-.016, .04)]; words(p, 'PRISM 3.5x', .0044, (.0176, .0355, .005))
    return [p]
def s_scope():
    """the long one, 8 times"""
    p = Part('s_scope'); a = (0, .042, 0)
    for z in (-.035, .055):
        q = prism([(-.0175, .0052), (-.0175, -.0015), (-.0137, -.0068), (-.0116, -.0068), (-.0109, -.0012), (.0109, -.0012), (.0116, -.0068), (.0137, -.0068), (.0175, -.0015), (.0175, .0052), (.0118, .016), (.0195, .031), (.0212, .034), (.0212, .05), (.0118, .0605), (-.0118, .0605), (-.0212, .05), (-.0212, .034), (-.0195, .031), (-.0118, .016)], .02, 'z', z); cut(q, cyl(.0172, .05, 'z', (0, .042, z), 40), bar((-.03, .0415, z - .02), (.03, .0425, z + .02)), prism(rrect(.011, .006, .0025, z, .0125), .05)); p.put(q, anod, .0012, 2); [p.put(cut(cyl(.0024, .003, 'y', (s * .0188, .0515, z + u), 16), cyl(.0012, .004, 'y', (s * .0188, .0535, z + u), 6)), bolt, .0003, 1) for s in (1, -1) for u in (-.006, .006)]; p.put(cyl(.0044, .005, 'x', (-.0198, .0016, z), 6), black, .0005, 1)
    p.put(lathe([(.0135, -.118), (.0168, -.112), (.0168, .09), (.0195, .112), (.0262, .134), (.0262, .212), (.024, .214), (.024, .136), (.0135, .1)], 'z', a, 56, True), anod); collar(a, .024, .0278, .206, .2265, black, p, False, 0, 64)
    p.put(lathe([(.0165, -.152), (.0205, -.152), (.0205, -.131), (.0186, -.118), (.0165, -.118)], 'z', a, 56, True), anod); collar(a, .0164, .0232, -.1735, -.1455, rubber, p, True, 36, 72); p.put(cut(lathe([(.0168, -.1165), (.0204, -.1155), (.0204, -.1005), (.0168, -.0995)], 'z', a, 48, True), *[box((.0016, .003, .02), (math.cos(t) * .0206, .042 + math.sin(t) * .0206, -.108), (0, 0, math.degrees(t) - 90)) for t in [k * math.pi / 15 for k in range(30)]]), black); p.put(box((.004, .0075, .005), (-.0125, .0605, -.108), (0, 0, 32)), black, .0012, 2)
    p.put(prism(rrect(.034, .036, .008, 0, .042), .036, 'z', .012), anod, .003, 3); turret(p, (0, .0695, .012), 'y', .0125, .019, 26); turret(p, (-.0265, .042, .012), 'x', .0118, .018, 24); turret(p, (.026, .042, .012), 'x', .0128, .016, 24); [words(p, str(k * 2), .0032, (.0264 + .0001, .042 + math.sin(u) * .0165, .012 + math.cos(u) * .0165)) for k, u in ()]; words(p, 'LONGVIEW 8x50', .0055, (.0263, .042, .172)); words(p, 'MADE BY KNAPP & OSEI', .0026, (.0263, .0355, .172))
    return [p]

# ------------------------------------------------------------------ hands, in gloves cut for it
glove, pad, cloth, palm = Mat('#45463c', .9, 0, grime=.9), Mat('#232426', .62, 0, grime=.8), Mat('#3a4046', .95, 0, grime=.8), Mat('#3b372f', .74, 0, grime=.9)
def weave(p):
    a = noise.noise(p * 13) * .6 + noise.noise(p * 31) * .4; q = '#2a2f35' if a < -.08 else '#4a5056' if a > .16 else '#383e44'; k = .9 + .15 * noise.noise(p * 60); return [c * k for c in lin(q)]
def sm(a, b, x): t = max(0., min(1., (x - a) / (b - a))); return t * t * (3 - 2 * t)
def finger(p, pts, rad, knee=None, seg=26, step=.00125, hood=True):
    """one finger of a glove through its joints: a seam down each side, a moulded pad on the back of each bone, creases where it bends"""
    P = [Vector(q) for q in pts]; n = len(P); Q, J = [], []
    for i in range(n - 1):
        p0, p1, p2, p3 = (P[min(n - 1, max(0, i + j - 1))] for j in range(4)); m = 24; J.append(len(Q))
        for k in range(m): t = k / m; h = .5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3); Q.append(h.lerp(p1.lerp(p2, t), .45))   # (bones are straight: most of the bend is at the joint)
    Q.append(P[-1]); J.append(len(Q) - 1); S = [0.]
    for i in range(1, len(Q)): S.append(S[-1] + (Q[i] - Q[i - 1]).length)
    Lj = [S[j] for j in J]; T = S[-1]; N = int((T + rad[-1]) / step); mid = sum(P, Vector()) / n; mid = mid + (mid - (P[0] + P[-1]) / 2) * -1.2; v, f, col = [], [], []
    def at(s):
        for i in range(1, len(S)):
            if s <= S[i] or i == len(S) - 1: d = Q[i] - Q[i - 1]; return Q[i - 1] + d * ((s - S[i - 1]) / max(1e-9, S[i] - S[i - 1])), (Q[min(len(Q) - 1, i + 3)] - Q[max(0, i - 4)]).normalized()
    up = None
    for i in range(N + 1):
        s = (T + rad[-1] * .62) * i / N; c, t = at(s); o = c - mid; o = (o - t * o.dot(t)).normalized(); up = o if up is None else (up * .6 + o * .4); up = (up - t * up.dot(t)).normalized(); w = t.cross(up)
        k = next((j for j in range(len(Lj) - 1) if s <= Lj[j + 1]), len(Lj) - 2); u = min(1., (s - Lj[k]) / (Lj[k + 1] - Lj[k])); r = rad[k] + (rad[k + 1] - rad[k]) * u; e = (T + rad[-1] * .62) - s; cap_ = math.sqrt(max(.0, 1 - max(0., 1 - e / (r * .95)) ** 2)) if e < r * .95 else 1.
        for q in range(seg):
            a = 2 * math.pi * q / seg; ca, sa = math.cos(a), math.sin(a); back_ = ca; h = 0.
            for j in Lj[1:-1]:
                g = s - j; h += .0007 * math.exp(-(g / .006) ** 2) * (.4 + .6 * max(0, ca)); h -= .0013 * math.exp(-(g / .0014) ** 2) * sm(.1, -.7, ca); h -= .0008 * (math.exp(-((g - .0042) / .001) ** 2) + math.exp(-((g + .0042) / .001) ** 2)) * sm(.1, -.6, ca); h += .0004 * math.sin(g * 2400) * math.exp(-(g / .006) ** 2) * sm(.2, .8, ca)
            pd = 0.
            if hood:
                for j in range(len(Lj) - 1): pd = max(pd, sm(Lj[j] + .0042, Lj[j] + .0058, s) * sm(Lj[j + 1] - (.0042 if j < len(Lj) - 2 else -.001), Lj[j + 1] - (.0058 if j < len(Lj) - 2 else .0006), s)) if j or len(Lj) < 4 else 0
                pd *= sm(.42, .56, ca)
            h += .0014 * pd; sd = abs(abs(math.atan2(sa, ca)) - 1.72) * r; h += (.0005 * math.exp(-(sd / .0008) ** 2) * (.7 + .3 * math.sin(s * 2900)) - .0005 * math.exp(-((sd - .0017) / .0006) ** 2)) * (1 - pd)
            R = (r + h) * cap_; x = c + (up * ca * R * .97 + w * sa * R * 1.05); x = x + (x - c).normalized() * noise.noise(x * 210) * .00035 if R > .001 else x; v.append(x)
            ins = sm(-.1, -.3, ca); k_ = .9 + .22 * noise.noise(x * 120); base = [glove.color[z] * (1 - ins) + palm.color[z] * ins for z in range(3)]; base = [base[z] * (1 - pd) + pad.color[z] * pd for z in range(3)]; st = 1 - .5 * math.exp(-(sd / .0011) ** 2) * (1 - pd); col.append([z * k_ * st for z in base])
    for i in range(N):
        for q in range(seg): f.append((i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + (q + 1) % seg, (i + 1) * seg + q))
    f.append(list(range(seg))[::-1]); f.append([N * seg + q for q in range(seg)]); o = raw(v, f); K = {tuple(round(z, 6) for z in a): c for a, c in zip([x[:] for x in v], col)}; p.put(o, glove, tint=lambda q: K.get(tuple(round(z, 6) for z in q), glove.color), soft=True)
def hand2(side):
    """a glove made for work: every finger its own, a hard guard over the knuckles, a strap at the wrist"""
    p = Part('hand_r' if side > 0 else 'hand_l'); p.near = []; c = []
    if side > 0:
        W = Vector((-.033, -.046, -.052)); K = []
        for y, r in ((-.0175, .0101), (-.0385, .0102), (-.0585, .0094)):
            finger(p, [(-.0335, y + .003, -.016), (-.0285, y + .001, .0255), (.0105, y - .0005, .0335), (.0235, y - .002, .0085)], [r * 1.12, r * 1.03, r * .96, r * .84]); K.append(Vector((-.0315, y + .002, -.008)))
        finger(p, [(-.0325, .003, -.02), (-.0275, .0135, .0215), (-.0085, .0135, .0435), (.0055, .0118, .0425)], [.0113, .0101, .0092, .0082]); K.append(Vector((-.031, .005, -.014)))
        finger(p, [(-.02, .008, -.05), (-.001, .0225, -.036), (.0195, .0165, -.014), (.0238, .0095, .0045)], [.0145, .0124, .0106, .0094])
        c += [capsule(W, k, .0135, .0118, 18) for k in K] + [capsule((-.03, -.04, -.045), (-.012, .012, -.045), .0165, .0135, 18), ball(1, (-.027, -.036, -.026), 24, (.0155, .032, .024)), capsule((-.031, -.048, -.05), (-.046, -.08, -.1), .0235, .0262, 20)]
        out = Vector((-1, .0, .15)).normalized(); row = [k + out * .0116 for k in (K[3], K[0], K[1], K[2])]; w0, w1, e = (-.044, -.076, -.0945), (-.05, -.088, -.114), (-.125, -.215, -.39); along = Vector((0, 0, 1))
    else:
        K = []
        for z, r in ((-.0325, .0094), (-.0115, .0101), (.01, .0103), (.031, .0098)):
            finger(p, [(.013, -.0335, z - .001), (-.0225, -.0255, z + .002), (-.0295, .0035, z + .0035), (-.0235, .0195, z + .004)], [r * 1.14, r * 1.04, r * .95, r * .83]); K.append(Vector((.006, -.034, z)))
        finger(p, [(.027, -.034, -.03), (.0325, -.0205, -.012), (.0352, .0, .014), (.031, .0135, .0345)], [.0155, .0136, .0112, .0097]); W = Vector((.03, -.046, -.046))
        c += [capsule(W, k, .0145, .0118, 18) for k in K] + [ball(1, (.016, -.031, -.012), 24, (.022, .014, .032)), capsule((.027, -.041, -.038), (.047, -.068, -.088), .0235, .0262, 20)]
        out = Vector((-.1, -1, 0)).normalized(); row = [k + out * .0112 for k in K]; w0, w1, e = (.0445, -.0645, -.079), (.05, -.073, -.096), (.165, -.215, -.36); along = Vector((-1, 0, 0))
    o = fuse(c, .0013, 7, .5, 9000); N0 = [v.normal.copy() for v in o.data.vertices]
    for v, n in zip(o.data.vertices, N0): v.co += n * (noise.noise(v.co * 70) * .0009 + noise.noise(v.co * 190) * .0003)
    def skin(q):
        k = .9 + .22 * noise.noise(q * 120); i = sm(.1, -.25, (q - (K[1] + K[2]) / 2 + out * .006).dot(out) / .012); return [(glove.color[z] * (1 - i) + palm.color[z] * i) * k for z in range(3)]
    p.put(o, glove, tint=skin, soft=True)
    # the guard: a shell a knuckle, ribbed, on a strip that joins them
    ax = (row[-1] - row[0]).normalized(); fw = out.cross(ax); fw = fw if fw.dot(along) > 0 else -fw; M = Matrix((fw, out, ax)).transposed().to_4x4()
    for q in row:
        s = prism(smooth_pts([(-.0115, -.004), (-.0105, .0012), (-.004, .0046), (.004, .0044), (.0105, .0005), (.0115, -.004)], 30), .0172, 'z', 0); cut(s, *[box((.0016, .003, .0105), (x, .0052 - abs(x) * .25, 0)) for x in (-.005, -.0015, .002)]); bevel(s, .002, 3, 40); s.data.transform(Matrix.Translation(q) @ M); p.put(s, pad)
    b = prism([(-.0055, -.0045), (.0055, -.0045), (.0045, .0016), (-.0045, .0016)], (row[-1] - row[0]).length, 'z', 0); b.data.transform(Matrix.Translation((row[0] + row[-1]) / 2) @ M); p.put(b, pad, .0008, 1)
    W0, W1 = Vector(w0), Vector(w1); d = (W1 - W0).normalized(); tr = Matrix.Translation(W0) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for z0, z1, R, m in ((-.014, .012, .0288, glove), (-.0085, .0075, .0304, pad)): cf = lathe([(R - .003, z0), (R - .0006, z0 + .0004), (R, z0 + .0016), (R, z1 - .0016), (R - .0006, z1 - .0004), (R - .003, z1)], 'z', (0, 0, 0), 48); cf.data.transform(tr); p.put(cf, m, soft=True)
    tb = prism(rrect(.03, .0135, .003, 0, 0), .0022, 'y', .0306); tb = bevel(tb, .0008, 2)
    for v in tb.data.vertices: a = v.co.x / .0306; r_ = v.co.y; v.co.x, v.co.y = math.sin(a) * r_, math.cos(a) * r_
    tb.data.transform(tr @ Matrix.Rotation(math.radians(-140 if side > 0 else 120), 4, 'Z')); p.put(tb, pad)
    if side < 0:   # a diver's watch over the cuff
        w = Matrix.Translation(W0 + d * .034) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(math.radians(150), 4, 'Z')
        q = lathe([(.0352, -.0105), (.0368, -.0098), (.0368, .0098), (.0352, .0105)], 'z', (0, 0, 0), 48, True); q.data.transform(w); p.put(q, rubber, soft=True)
        for prof, m in (([(.019, .034), (.0195, .035), (.0195, .0445), (.0182, .046), (.0162, .0463), (.0162, .034)], black), ([(.0161, .034), (.0161, .0452)], Mat('#0a0c0e', .1, 0))): q = lathe(prof, 'y', (0, 0, 0), 48); q.data.transform(w); p.put(q, m, soft=m is not black)
        for k in range(12): a = k * math.pi / 6; q = box((.0009, .0004, .0032 if k % 3 else .005), (0, 0, .0128)); q.data.transform(w @ Matrix.Translation((0, .0454, 0)) @ Matrix.Rotation(a, 4, 'Y')); p.put(q, paint)
        for a, l in ((50, .0075), (-62, .011)): q = box((.0009, .0004, l), (0, 0, l / 2)); q.data.transform(w @ Matrix.Translation((0, .0455, 0)) @ Matrix.Rotation(math.radians(a), 4, 'Y')); p.put(q, paint)
    arm(p, W0 + d * .012, e, .0335, .052)
    return [p]

if LITE:   # (round things in fewer sides, and no knurling: nobody sees it at that size)
    import lib as _lib; _la = _lib.lathe; _lib.lathe = lathe = lambda prof, axis='z', at=(0, 0, 0), seg=28, ring=False: _la(prof, axis, at, min(seg, 16), ring); _cap = _lib.capsule; _lib.capsule = capsule = lambda a, b, r1, r2, seg=14: _cap(a, b, r1, r2, 8); _bl = _lib.ball; _lib.ball = ball = lambda r, at=(0, 0, 0), seg=20, k=(1, 1, 1): _bl(r, at, min(seg, 26 if 'helmet' in only else 10), k)
    def turret(p, at, ax, r, l, n=18): p.put(cyl(r, l, ax, at, 12), black)
    _co = collar; collar = lambda a, r, R, z0, z1, m, p, back=True, ridges=0, seg=56: p.put(lathe([(r, z0), (R, z0), (R, z1), (r, z1)], 'z', a, 16, True), m)
    def screw(at, r=.003, axis='x', h=.002): return cyl(r, h, axis, at, 6)
if LITE: _rail = rail; rail = lambda z0, z1, y, w=.021: bar((-w / 2, y - .004, z0), (w / 2, y + .007, z1)); torus = lambda *a, **k: cyl(.002, .002, 'z', a[0], 6)
todo = dict(ar=ar, dmr=dmr_, lmg=lmg, x=x_, ak=ak, smg=smg, shotgun=shotgun_, sniper=sniper, pistol=pistol, s_dot=s_dot, s_holo=s_holo, s_prism=s_prism, s_scope=s_scope, hand_r=lambda: hand2(1), hand_l=lambda: hand2(-1), helmet=helmet, vest=vest)
if LITE: [todo.pop(k) for k in ('hand_r', 'hand_l')]
outdir = argv[argv.index('--out') + 1] if '--out' in argv else None; only = [k for k in only if k in todo]; exec(compile(open(os.path.join(os.path.dirname(K), '../lastbird/blend/finish.py')).read(), 'finish.py', 'exec'))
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
if outdir: pack(parts, outdir); print('RAIL', json.dumps(RAIL))
