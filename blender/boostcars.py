# Boostball's six car bodies, modelled the way the genre's cars are: one smooth subdivision-surface
# shell per car. A low cage is lofted through cross sections (floor, rocker, belt, shoulder, then
# either the deck's crown or the greenhouse: glass base, roof edge, roof crown), the greenhouse
# faces are inset as one wraparound canopy so a crisp frame runs round the glass, the shoulder lines
# are creased, and Catmull-Clark rounds the rest into full, glossy panels with swollen haunches over
# the wheels. The arches are cut out and lipped, and the lights, grille, vents and rear fascia are
# shells lifted off the body's own surface (the body intersected with a prism), so they sit flush on
# its curves. Original designs, one per hitbox class; wheels and nozzles stay in the game's rig (the
# nozzles' and antenna's mounts are exported as empties: b<k>_jet0 (+y), b<k>_jet1, b<k>_ant).
# Car frame = the game's: x forward, y left, z up, centimetres (uu).
#   blender -b --python blender/boostcars.py  ->  public/boost/cars.glb
import os, math
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'boost', 'cars.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
MATS = {}
for name in ('paint', 'glass', 'carbon', 'accent', 'grille', 'head', 'tail', 'cut'):
    MATS[name] = bpy.data.materials.new(name)
GROUPS = ('paint', 'glass', 'carbon', 'accent', 'grille', 'head', 'tail')


def link(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    SC.collection.objects.link(o)
    me.materials.append(MATS[mat])
    o['mat'] = mat
    return o


def apply(o):
    for m in list(o.modifiers):
        with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
            bpy.ops.object.modifier_apply(modifier=m.name)


def bevel(o, w, seg=3, angle=35):
    m = o.modifiers.new('bev', 'BEVEL')
    m.width = w
    m.segments = seg
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.use_clamp_overlap = True


def boolean(o, cutter, op, keep=False):
    m = o.modifiers.new('b', 'BOOLEAN')
    m.object = cutter
    m.operation = op
    m.solver = 'EXACT'
    apply(o)
    if not keep:
        bpy.data.objects.remove(cutter)


def hull(name, pts, mat):
    bm = bmesh.new()
    vs = [bm.verts.new(Vector(p)) for p in pts]
    bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link(name, bm, mat)


def box(name, x0, x1, y0, y1, z0, z1, mat, bev=0.8, seg=2):
    o = hull(name, [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], mat)
    if bev:
        bevel(o, bev, seg, 50)
    return o


def tube(name, a, b, r, mat, seg=10):
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
    rot = d.normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ rot, verts=bm.verts)
    return link(name, bm, mat)


def cyl_y(name, x, z, r, y0, y1, mat='cut', seg=64):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=abs(y1 - y0))
    bmesh.ops.transform(bm, matrix=Matrix.Translation((x, (y0 + y1) / 2, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), verts=bm.verts)
    return link(name, bm, mat)


def prism(name, poly, axis, a0, a1):
    """a prism from a 2D polygon: axis 'x' -> poly in (y, z); 'y' -> (x, z); 'z' -> (x, y); from a0 to a1 along the axis"""
    bm = bmesh.new()

    def P(u, v, a):
        return {'x': (a, u, v), 'y': (u, a, v), 'z': (u, v, a)}[axis]
    lo = [bm.verts.new(P(u, v, a0)) for (u, v) in poly]
    hi = [bm.verts.new(P(u, v, a1)) for (u, v) in poly]
    n = len(poly)
    bm.faces.new(lo)
    bm.faces.new(list(reversed(hi)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link(name, bm, 'cut')


def copy(o, name):
    c = o.copy()
    c.data = o.data.copy()
    c.name = name
    SC.collection.objects.link(c)
    return c


def shell(body, name, mat, poly, axis, a0, a1, thick=0.35):
    """the part of the body's surface inside a prism, lifted off it as a thin shell (lights, vents, grille)"""
    c = copy(body, name)
    boolean(c, prism(name + '_p', poly, axis, a0, a1), 'INTERSECT')
    cut = [i for i, m in enumerate(c.data.materials) if m and m.name == 'cut']
    bm = bmesh.new()
    bm.from_mesh(c.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in cut], context='FACES')
    # (the intersection can turn faces inward: each one faces the way the body does there)
    flips = 0
    for f in bm.faces:
        f.material_index = 0
        ok, loc, n, i = body.closest_point_on_mesh(f.calc_center_median())
        if ok and f.normal.dot(n) < 0:
            f.normal_flip()
            flips += 1
    if flips:
        print('shell', name, 'flipped', flips, 'of', len(bm.faces))
    bm.to_mesh(c.data)
    bm.free()
    c.data.materials.clear()
    c.data.materials.append(MATS[mat])
    c['mat'] = mat
    if len(c.data.polygons) == 0:
        return c
    s = c.modifiers.new('sol', 'SOLIDIFY')
    s.thickness = thick
    s.offset = 1.0
    s.use_even_offset = False
    s.use_quality_normals = True
    apply(c)
    return c


# ------------------------------------------------------------------ the cage
# a section: x, floor z, belt half width and z (the widest line), shoulder half width and z, then
# either the deck's centre height (a number) or the greenhouse: (glass base w, z, roof edge w, z, roof centre z)
def half_ring(s):
    x, zb, ws, zs, wd, zd, top = s
    pts = [(0.0, zb), (ws * 0.8, zb), (ws * 0.985, zb + 0.42 * (zs - zb)), (ws, zs), (wd, zd)]
    if isinstance(top, tuple):
        wg, zg, wr, zr, zt = top
        pts += [(wg, zg), (wr, zr), (wr * 0.55, zr + 0.74 * (zt - zr)), (0.0, zt)]
    else:
        zc = top
        dz = lambda y: zc + (zd - zc) * (y / wd) ** 2
        pts += [(wd * f, dz(wd * f)) for f in (0.8, 0.55, 0.28)] + [(0.0, zc)]
    return pts


def cage(name, secs, crease_sh=0.8):
    """the body cage: rings round each section (bottom centre, up the left side, over the top, down the right)"""
    bm = bmesh.new()
    rings = []
    for s in secs:
        h = half_ring(s)
        full = [(s[0], y, z) for (y, z) in h] + [(s[0], -y, z) for (y, z) in reversed(h[1:-1])]
        rings.append([bm.verts.new(p) for p in full])
    N = len(rings[0])        # 16: index j (0..8) is the left side's point j, 16 - j the right's
    cab = [isinstance(s[6], tuple) for s in secs]
    glass = []
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(N):
            k = (j + 1) % N
            f = bm.faces.new((r0[j], r1[j], r1[k], r0[k]))
            # the strip's half-ring index (0..7) on either side
            hs = j if j < 8 else 15 - j
            if (hs == 5 and (cab[i] or cab[i + 1])) or (hs in (6, 7) and cab[i] != cab[i + 1]):
                glass.append(f)
    # the end caps: a flat face inset once (so the corners round and the face stays flat)
    caps = [bm.faces.new(list(reversed(rings[0]))), bm.faces.new(rings[-1])]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for c in caps:
        bmesh.ops.inset_region(bm, faces=[c], thickness=2.2, depth=0, use_even_offset=True)
    # the canopy: inset as one region so a frame of paint runs round all the glass
    for f in glass:
        f.material_index = 1
    r = bmesh.ops.inset_region(bm, faces=glass, thickness=1.1, depth=-0.35, use_even_offset=True)
    for f in r['faces']:
        f.material_index = 0
    # creases: the shoulder lines, the edges of the glass
    cr = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    for i in range(len(rings) - 1):
        for j, w in ((4, crease_sh), (12, crease_sh), (3, crease_sh * 0.75), (13, crease_sh * 0.75), (2, 0.35), (14, 0.35)):
            e = bm.edges.get((rings[i][j], rings[i + 1][j]))
            if e:
                e[cr] = w
    # the nose and tail faces' edges
    for r in (rings[0], rings[-1]):
        for a, b in zip(r, r[1:] + r[:1]):
            e = bm.edges.get((a, b))
            if e:
                e[cr] = 0.45
    gset = set(f for f in bm.faces if f.material_index == 1)
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) == 2 and ((lf[0] in gset) != (lf[1] in gset)):
            e[cr] = 0.8
    o = link(name, bm, 'paint')
    o.data.materials.append(MATS['glass'])
    m = o.modifiers.new('sub', 'SUBSURF')
    m.levels = 3
    m.render_levels = 3
    m.quality = 3
    apply(o)
    return o


def surf(o, origin, d):
    """the body's surface along a ray (object space)"""
    ok, p, n, i = o.ray_cast(Vector(origin), Vector(d))
    return (p, n) if ok else (None, None)


def lip_ring(body, name, wx, wz, R, s, mat):
    """a flared lip round an arch, following the body's side"""
    bm = bmesh.new()
    seg = 40
    sec = [(0.0, -0.2), (1.5, 0.3), (1.9, 2.2), (0.6, 3.0), (-0.6, 2.8)]   # (outward, radial)
    rows = []
    for i in range(seg + 1):
        a = math.radians(-10 + 200 * i / seg)
        ax, az = wx + math.cos(a) * R, wz + math.sin(a) * R
        p, _ = surf(body, (ax + math.cos(a) * 1.2, s * 120, az + math.sin(a) * 1.2), (0, -s, 0))
        if p is None:
            rows.append(None)
            continue
        yb = p.y
        d = Vector((math.cos(a), 0, math.sin(a)))
        rows.append([bm.verts.new((ax + d.x * rad, yb + s * o, az + d.z * rad)) for (o, rad) in sec])
    runs, cur = [], []
    for r in rows:
        if r is None:
            if len(cur) > 1:
                runs.append(cur)
            cur = []
        else:
            cur.append(r)
    if len(cur) > 1:
        runs.append(cur)
    for run in runs:
        for va, vb in zip(run, run[1:]):
            for i in range(len(sec)):
                j = (i + 1) % len(sec)
                bm.faces.new((va[i], va[j], vb[j], vb[i]))
        bm.faces.new(run[0])
        bm.faces.new(list(reversed(run[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link(name, bm, mat)


def empty(name, p):
    e = bpy.data.objects.new(name, None)
    e.location = p
    SC.collection.objects.link(e)
    return e


def mirror_poly(pts):
    """a polygon in (y, z) given for the left side, as is (callers mirror by passing s)"""
    return pts


# ------------------------------------------------------------------ the genre's stance
# The genre's battle-cars are big wheels at the corners with a narrow car between them: the tyres sit
# out flush with the bodywork, a fender pod swells over each one, the body pinches in at the doors and
# under the cab (so the cab is narrow, the roof well inboard of the fenders), and the hood sits low
# between the front fenders. rlify() reshapes each car's sections that way before the cage is built.
# The game draws the wheels WHEEL_OUT further out than the specs' track (carmodel.ts, same number).
WHEEL_OUT = 5.5


def rlify(c):
    wfx, wrx = c['wf'][0], c['wr'][0]
    # (each fender just covers its pushed-out tyre, the tyre standing out past its lip)
    fen = {wfx: c["wf"][3] + WHEEL_OUT + c["wf"][4] / 2 - 1.5, wrx: c["wr"][3] + WHEEL_OUT + c["wr"][4] / 2 - 1.5}
    waist = c.get("waist", 0.2)
    out = []
    for s in c['secs']:
        x, zb, ws, zs, wd, zd, top = s
        pf = math.exp(-((x - wfx) / 19) ** 2)
        pr = math.exp(-((x - wrx) / 21) ** 2)
        pod = max(pf, pr)
        F = fen[wfx] if pf >= pr else fen[wrx]
        # between the axles the body pinches in; past them (nose, tail) it tapers less
        k = 1 - (waist if wrx < x < wfx else waist * 0.45) * (1 - pod)
        ws2 = (ws * k) * (1 - pod) + max(ws, F) * pod
        r = ws2 / ws
        # (the shoulder follows the side, a touch further in at the pods so each fender reads as a swell)
        wd2 = wd * r * (1 - 0.06 * pod)
        if isinstance(top, tuple):
            wg, zg, wr_, zr, zt = top
            # the cab: narrowed more than the body under it, so its sides lean in hard
            kc = min(1.0, r) * 0.9
            top2 = (min(wg * kc, wd2 - 1.5), zg, wr_ * kc * 0.97, zr, zt)
        else:
            top2 = top
            # ahead of the cab, the hood dips between the front fenders
            if x > wrx and pf > 0.25 and not c.get('truck'):
                top2 = min(top, zd - 2.6 * pf)
        out.append((x, zb, ws2, zs, wd2, zd, top2))
    c['secs'] = out
    c['wf'] = (c['wf'][0], c['wf'][1], c['wf'][2], c['wf'][3] + WHEEL_OUT, c['wf'][4])
    c['wr'] = (c['wr'][0], c['wr'][1], c['wr'][2], c['wr'][3] + WHEEL_OUT, c['wr'][4])
    return c


def build(k, c):
    c = rlify(dict(c))
    secs = c['secs']
    x0, x1 = secs[0][0], secs[-1][0]
    body = cage(f'b{k}_body', secs, c.get('crease', 0.55))
    # ---- the wheel arches
    for (wx, wr, wz, tr, ww) in (c['wf'], c['wr']):
        for s in (1, -1):
            yin = tr - ww / 2 - 3.5
            boolean(body, cyl_y(f'b{k}_arch', wx, wz, wr + 3.6, s * yin, s * 70), 'DIFFERENCE')
    for cb in c.get('carve', []):
        boolean(body, box(f'b{k}_carve', *cb, 'cut', bev=0), 'DIFFERENCE')
    # the cutter's slot and any faces it left (the wells' walls) go to paint (the shader darkens the wells)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    names = [m.name if m else '' for m in body.data.materials]
    for f in bm.faces:
        if names[f.material_index] == 'cut':
            f.material_index = names.index('paint')
    bm.to_mesh(body.data)
    bm.free()
    objs = []
    add = objs.append
    bpy.context.view_layer.update()

    # ---- arch lips
    for (wx, wr, wz, tr, ww) in (c['wf'], c['wr']):
        for s in (1, -1):
            add(lip_ring(body, f'b{k}_lip', wx, wz, wr + 3.6, s, c.get('lipMat', 'carbon')))

    def side_y(x, z, s=1):
        p, _ = surf(body, (x, s * 120, z), (0, -s, 0))
        return abs(p.y) if p else None

    def front_x(y, z):
        p, _ = surf(body, (200, y, z), (-1, 0, 0))
        return p.x if p else x1

    def back_x(y, z):
        p, _ = surf(body, (-200, y, z), (1, 0, 0))
        return p.x if p else x0

    def top_z(x, y):
        p, _ = surf(body, (x, y, 200), (0, 0, -1))
        return p.z if p else 0

    # ---- front: headlights, grille, a splitter, fog lamps
    for s in (1, -1):
        hp = [(s * y, z) for (y, z) in c['head']]
        add(shell(body, f'b{k}_head', 'head', hp, 'x', x1 - c.get('headDepth', 14), x1 + 20, 0.45))
        if 'headTrim' in c:
            add(shell(body, f'b{k}_htrim', 'carbon', [(s * y, z) for (y, z) in c['headTrim']], 'x', x1 - c.get('headDepth', 14) - 1, x1 + 20, 0.25))
    add(shell(body, f'b{k}_grille', 'grille', c['grille'], 'x', x1 - 16, x1 + 20, 0.3))
    if 'mouth' in c:
        add(shell(body, f'b{k}_mouth', 'carbon', c['mouth'], 'x', x1 - 18, x1 + 20, 0.2))
    # the splitter: a dark blade under the nose
    zb = secs[-2][1]
    wn = side_y(x1 - 10, zb + 3) or 30
    sp = hull(f'b{k}_splitter', [(x, s * w, z) for (x, w) in ((x1 - 18, wn - 1), (front_x(0, zb + 2) + 2.2, wn * 0.82)) for z in (zb - 1.6, zb + 0.6) for s in (1, -1)], 'carbon')
    bevel(sp, 0.5, 2, 40)
    add(sp)

    # ---- rear: a dark fascia carrying the nozzles, tail lamps, a finned diffuser
    jy, jz = c['jet']
    fas = c.get('fascia', (jy + 9.5, jz - 7.5, jz + 7))
    add(shell(body, f'b{k}_fascia', 'carbon', [(-fas[0], fas[1]), (fas[0], fas[1]), (fas[0], fas[2]), (-fas[0], fas[2])], 'x', x0 - 20, x0 + 12, 0.3))
    def grow(poly, d):
        cy = sum(p[0] for p in poly) / len(poly)
        cz = sum(p[1] for p in poly) / len(poly)
        out = []
        for (y, z) in poly:
            v = Vector((y - cy, z - cz))
            out.append((y + v.normalized().x * d, z + v.normalized().y * d))
        return out
    for s in (1, -1):
        tp = [(s * y, z) for (y, z) in c['tail']]
        add(shell(body, f'b{k}_tailtrim', 'carbon', grow(tp, 1.6), 'x', x0 - 20, x0 + c.get('tailDepth', 12), 0.25))
        add(shell(body, f'b{k}_tail', 'tail', tp, 'x', x0 - 20, x0 + c.get('tailDepth', 12), 0.5))
    if 'tailbar' in c:
        tb = c['tailbar']
        add(shell(body, f'b{k}_tailbar', 'tail', [(-tb[0], tb[1]), (tb[0], tb[1]), (tb[0], tb[2]), (-tb[0], tb[2])], 'x', x0 - 20, x0 + 8, 0.4))
    zbr = secs[1][1]
    wt = side_y(x0 + 8, zbr + 3) or 30
    bx = back_x(0, zbr + 2)
    add(box(f'b{k}_diffuser', bx - 1.5, bx + 16, -wt + 5, wt - 5, zbr - 1.4, zbr + 2.5, 'carbon', 0.5))
    for i in range(5):
        y = -wt * 0.5 + i * wt * 0.25
        add(box(f'b{k}_fin', bx - 2.2, bx + 12, y - 0.45, y + 0.45, zbr - 1.2, zbr + 5.5, 'carbon', 0.2))
    for s in (1, -1):
        p, _ = surf(body, (-200, s * jy, jz), (1, 0, 0))
        jx = p.x if p else x0
        add(empty(f'b{k}_jet{0 if s > 0 else 1}', (jx - 0.5, s * jy, jz)))

    # ---- sides: an intake ahead of the rear wheel, a vent behind the front, dark sills
    for s in (1, -1):
        if 'intake' in c:
            add(shell(body, f'b{k}_intake', 'carbon', [(x, z) for (x, z) in c['intake']], 'y', s * 20, s * 70, 0.3))
        if 'vent' in c:
            add(shell(body, f'b{k}_vent', 'carbon', [(x, z) for (x, z) in c['vent']], 'y', s * 20, s * 70, 0.3))
        xs0 = c['wr'][0] + c['wr'][1] + 4.5
        xs1 = c['wf'][0] - c['wf'][1] - 4.5
        sill = secs[len(secs) // 2][1]
        add(shell(body, f'b{k}_sill', 'carbon', [(xs0, sill - 3), (xs1, sill - 3), (xs1, sill + c.get('sillH', 4.5)), (xs0, sill + c.get('sillH', 4.5) + 1)], 'y', s * 20, s * 70, 0.5))
    # ---- hood vents
    for (vx0, vx1, vy0, vy1) in c.get('hoodvents', []):
        for s in (1, -1):
            add(shell(body, f'b{k}_hvent', 'carbon', [(vx0, s * vy0), (vx1, s * vy0 * 0.9), (vx1, s * vy1 * 0.95), (vx0, s * vy1)], 'z', top_z((vx0 + vx1) / 2, s * vy0) - 6, 80, 0.25))

    # ---- each car's own piece
    def deck(x, y=0):
        return top_z(x, y)
    if 'wing' in c:
        wx0, wx1, wz, span = c['wing']
        bl = hull(f'b{k}_wing', [p for (x, z) in ((wx0, wz + 0.4), (wx0 + 1.5, wz + 2.6), (wx1, wz + 1.2), (wx1 - 1, wz - 0.2)) for p in ((x, span, z), (x, -span, z))], 'accent')
        bevel(bl, 0.5, 2, 30)
        add(bl)
        for s in (1, -1):
            ep = hull(f'b{k}_plate', [(x, s * y, z) for (x, z) in ((wx0 - 2.5, wz - 3.5), (wx0 - 1.5, wz + 5), (wx1 + 1.5, wz + 2.5), (wx1 + 2, wz - 2.5)) for y in (span - 0.3, span + 0.9)], 'carbon')
            bevel(ep, 0.3, 2, 40)
            add(ep)
            sy = s * span * 0.42
            xm = (wx0 + wx1) / 2
            st = hull(f'b{k}_strut', [(x, sy + dy, z) for (x, z) in ((xm + 3, deck(xm + 3, sy) - 1.5), (xm - 3, deck(xm - 3, sy) - 1.5), (xm, wz + 0.5), (xm - 3.5, wz + 0.5)) for dy in (-0.6, 0.6)], 'carbon')
            bevel(st, 0.25, 2, 40)
            add(st)
    if 'duck' in c:
        dx0, dx1, lift = c['duck']
        rows = []
        for i in range(9):
            y = -1 + 2 * i / 8
            rows.append(y)
        pts = []
        for x in (dx0, dx1):
            for yf in (-1, 1):
                w = (side_y(x, deck(x, 0) - 3) or 30) * 0.86
                z = deck(x, yf * w * 0.9)
                pts += [(x, yf * w, z - 1.0), (x, yf * w, z + (lift if x == dx0 else 0.4))]
        dk = hull(f'b{k}_duck', pts, 'accent')
        bevel(dk, 0.6, 2, 30)
        add(dk)
    if 'fins' in c:
        fx0, fx1, fzt, fy = c['fins']
        for s in (1, -1):
            y = s * fy
            add(hull(f'b{k}_tfin', [(fx0, y - 0.6, deck(fx0, y) - 1), (fx0, y + 0.6, deck(fx0, y) - 1), (fx1, y - 0.6, deck(fx1, y) - 1), (fx1, y + 0.6, deck(fx1, y) - 1),
                                    (fx0 + 1, y - 0.45, fzt), (fx0 + 1, y + 0.45, fzt), (fx0 + 7, y - 0.35, fzt - 1.5)], 'accent'))
    if 'scoop' in c:
        sx0, sx1, h, sw = c['scoop']
        zs = deck((sx0 + sx1) / 2)
        sc = hull(f'b{k}_scoop', [p for s in (1, -1) for p in ((sx0, s * sw, zs - 1.5), (sx1, s * sw * 0.8, zs - 1.5), (sx0 + 1, s * sw * 0.9, zs + h), (sx1 - 6, s * sw * 0.7, zs + 0.6))], 'paint')
        bevel(sc, 1.2, 3, 30)
        add(sc)
        add(box(f'b{k}_scoopmouth', sx0 - 0.4, sx0 + 1.4, -sw * 0.8, sw * 0.8, zs + 0.3, zs + h - 1.0, 'grille', 0.3))
    if c.get('truck'):
        g0 = c['rollbar']
        Wc, zB, zR = c['rb']
        for s in (1, -1):
            add(tube(f'b{k}_rb', (g0, s * (Wc - 2), zB - 2), (g0 + 3, s * (Wc - 4), zR), 1.6, 'carbon', 12))
            add(tube(f'b{k}_rbd', (g0 + 3, s * (Wc - 4), zR), (g0 - 20, s * (Wc - 4), zB - 1), 1.2, 'carbon', 10))
        add(tube(f'b{k}_rbt', (g0 + 3, Wc - 4, zR), (g0 + 3, -(Wc - 4), zR), 1.6, 'carbon', 12))
        lb = c['lightbar']
        add(box(f'b{k}_lightbar', lb[0], lb[0] + 3.5, -lb[1], lb[1], lb[2] + 0.8, lb[2] + 2.8, 'head', 0.4))
        add(box(f'b{k}_lbhouse', lb[0] - 1, lb[0] + 4.5, -lb[1] - 0.6, lb[1] + 0.6, lb[2] - 0.2, lb[2] + 1.0, 'carbon', 0.3))
        fz = secs[-1][5]
        for s in (1, -1):
            add(tube(f'b{k}_bb', (x1 + 2.5, s * 22, zb + 2), (x1 + 2.5, s * 22, fz + 1), 1.6, 'carbon', 12))
            add(tube(f'b{k}_bbs', (x1 + 2.5, s * 22, fz + 1), (x1 - 3, s * 22, fz + 1), 1.4, 'carbon', 10))
        add(tube(f'b{k}_bbt', (x1 + 2.5, 22, fz + 1), (x1 + 2.5, -22, fz + 1), 1.6, 'carbon', 12))
        add(tube(f'b{k}_bbm', (x1 + 2.5, 22, zb + 7), (x1 + 2.5, -22, zb + 7), 1.4, 'carbon', 12))
    # the antenna's root: on the deck behind the cabin, to one side
    ax = c.get('ant', x0 + 9)
    add(empty(f'b{k}_ant', (ax, 18, deck(ax, 18))))

    # ---- split the body by material and join everything by group, named b<k>_<group>
    bm = bmesh.new()
    bm.from_mesh(body.data)
    names = [m.name for m in body.data.materials]
    gl = [f for f in bm.faces if names[f.material_index] == 'glass']
    gb = bmesh.new()
    gverts = {}
    for f in gl:
        vs = []
        for v in f.verts:
            if v not in gverts:
                gverts[v] = gb.verts.new(v.co)
            vs.append(gverts[v])
        gb.faces.new(vs)
    bmesh.ops.delete(bm, geom=gl, context='FACES_ONLY')
    for f in bm.faces:
        f.material_index = 0
    bm.to_mesh(body.data)
    bm.free()
    body.data.materials.clear()
    body.data.materials.append(MATS['paint'])
    body['mat'] = 'paint'
    gobj = link(f'b{k}_glassbody', gb, 'glass')
    add(body)
    add(gobj)

    groups = {}
    empties = []
    for o in objs:
        if o.type != 'MESH':
            empties.append(o)
            continue
        apply(o)
        if len(o.data.polygons):
            groups.setdefault(o['mat'], []).append(o)
    out = list(empties)
    for mat, os_ in groups.items():
        if len(os_) > 1:
            with bpy.context.temp_override(active_object=os_[0], selected_objects=os_, selected_editable_objects=os_):
                bpy.ops.object.join()
        o = os_[0]
        o.name = f'b{k}_{mat}'
        o.data.name = o.name
        # thin the dense subdivided surfaces (they stay smooth: the shading carries the curves)
        ratio = {'paint': 0.5, 'glass': 0.5, 'carbon': 0.4, 'head': 0.45, 'tail': 0.45, 'grille': 0.4}.get(mat)
        if ratio and len(o.data.polygons) > 600:
            d = o.modifiers.new('dec', 'DECIMATE')
            d.ratio = ratio
            d.use_collapse_triangulate = True
            apply(o)
        with bpy.context.temp_override(active_object=o, selected_objects=[o], selected_editable_objects=[o], object=o):
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40 if mat in ('paint', 'glass') else 34))
        apply(o)
        out.append(o)
        print('car', k, mat, len(o.data.polygons))
    bb = [Vector(v) for o in out if o.type == 'MESH' and o['mat'] == 'paint' for v in [o.matrix_world @ vv.co for vv in o.data.vertices]]
    if bb:
        print('car', k, 'paint bbox x %.1f..%.1f y %.1f..%.1f z %.1f..%.1f' % (min(v.x for v in bb), max(v.x for v in bb), min(v.y for v in bb), max(v.y for v in bb), min(v.z for v in bb), max(v.z for v in bb)))
    return out


def C(wg, zg, wr, zr, zt):
    return (wg, zg, wr, zr, zt)


CARS = [
    # 0 Striker: the all-rounder. Tall bubble canopy, a short sloping nose, swollen haunches over big
    # rear tyres, a blade wing on struts
    dict(
        secs=[
            (-48.8, -2.5, 37, 11, 33.5, 21, 19.5),
            (-46.6, -7.2, 43, 12, 40.5, 26, 20.5),
            (-41, -8.5, 45.5, 13, 43, 28.5, 21),
            (-33, -8.5, 46, 13.5, 43.5, 29, C(33, 26.5, 26, 36, 37.5)),
            (-21, -8.5, 44, 13.5, 41, 27, C(34.5, 26, 28, 40, 41.6)),
            (-6, -8.5, 40, 13, 37, 26, C(35, 25.5, 28.5, 41, 42.6)),
            (8, -8.5, 39.5, 12.5, 36.5, 25.5, C(35, 25.2, 27, 39.5, 41)),
            (28, -8.5, 42.5, 11.5, 40, 23, 21),
            (42, -8.5, 45, 10.5, 42, 22.5, 18.5),
            (56, -8.5, 44.5, 9.5, 41, 20.5, 16.5),
            (66, -8, 41, 8, 36.5, 16.5, 14),
            (72, -6.5, 36, 6.5, 30.5, 12.5, 11),
            (75.2, -3, 28, 4.5, 22.5, 9, 8.5),
        ],
        wf=(51.3, 14.5, -2.5, 33.5, 12.5), wr=(-33.8, 17.5, 0.5, 34.5, 15.5), jet=(12, 12),
        head=[(13, 9.5), (27, 11.6), (31, 9.2), (16, 6.6)], headTrim=[(11.5, 10.3), (28.5, 12.8), (33, 9.6), (31, 7.6), (14, 5.6)],
        grille=[(-12, -4.5), (12, -4.5), (14, 4.2), (-14, 4.2)], mouth=[(-17, -6), (17, -6), (19, 5.4), (-19, 5.4)],
        tail=[(21, 19.5), (35.5, 19.5), (36.5, 14.5), (25, 15)], tailbar=(19, 20.4, 21.2),
        intake=[(-12, 2), (4, 4.5), (4, 9.5), (-14, 7)], vent=[(31.5, 1), (35.5, 1.5), (34, 9), (30, 8.5)],
        hoodvents=[(40, 50, 8, 16)], wing=(-49, -39.5, 35.5, 37), ant=-41),
    # 1 Mako: a long low muscle coupe. Long hood with a power bulge and a scoop, the cab set back, a
    # fastback, a ducktail
    dict(
        secs=[
            (-55.4, -4, 37, 9, 33, 16.5, 16),
            (-53.2, -8.5, 43, 10, 39.5, 20, 18),
            (-46, -9.5, 44.5, 10.5, 41.5, 22.5, 19),
            (-34, -9.5, 45, 10.5, 42, 23, C(35.5, 21.5, 25, 27.5, 28.6)),
            (-22, -9.5, 43, 10.5, 40, 21.5, C(36, 20.5, 27.5, 32, 33.2)),
            (-4, -9.5, 40.5, 10, 38, 20.5, C(35.5, 19.8, 27, 32.4, 33.6)),
            (16, -9.5, 41.5, 9.5, 39, 19.5, 19),
            (32, -9.5, 43, 9, 40.5, 18.5, 19.5),
            (48, -9.5, 44, 8, 41.5, 17.5, 17.5),
            (62, -9.5, 42.5, 7, 38, 14.5, 14),
            (71, -9, 37.5, 5.5, 31.5, 11, 10.5),
            (75.3, -5, 30, 3, 24, 7.5, 7.5),
        ],
        wf=(50.3, 14, -3.1, 35, 12.5), wr=(-34.8, 15.5, -1.6, 36, 15), jet=(12, 9.6), crease=0.7,
        head=[(16, 7.6), (31, 8.4), (33.5, 6.2), (18, 5.6)], headTrim=[(14.5, 8.4), (32, 9.4), (35, 6.4), (33, 4.8), (16.5, 4.6)],
        grille=[(-13.5, -5.4), (13.5, -5.4), (14.5, 4.2), (-14.5, 4.2)],
        tail=[(9, 15.4), (36, 15.2), (37, 11.4), (10, 12.2)],
        intake=[(-14, -1), (2, 1), (2, 6.5), (-16, 4.5)], vent=[(30, -1), (34, -0.5), (33, 7.5), (29, 7)],
        scoop=(24, 44, 4.2, 8.5), duck=(-55.4, -47, 2.2), lipMat='carbon', ant=-44),
    # 2 Stingray: a flat wide wedge, a small canopy, enormous rear tyres under towering haunches, a
    # low wide wing
    dict(
        secs=[
            (-59, -6, 38, 6, 34, 15.5, 14),
            (-56.8, -10, 44, 7, 41, 20.5, 16.5),
            (-50, -11.5, 45.5, 7.5, 43, 24, 17.5),
            (-39, -11.5, 46, 7.5, 43.5, 25, 18),
            (-31, -11.5, 45, 7.5, 42.5, 24, C(29, 17.5, 20, 22.5, 23.4)),
            (-19, -11.5, 43, 7, 40, 20.5, C(31, 16, 22.5, 25.8, 27)),
            (-4, -11.5, 40, 6.5, 37, 17, C(31.5, 15, 22, 26, 27.2)),
            (17, -11.5, 41, 5.5, 38, 13, 11.5),
            (33, -11.5, 42.5, 4, 40, 12, 9),
            (48, -11.5, 43, 2.5, 40.5, 11, 7.2),
            (62, -11.5, 41.5, 0.5, 37.5, 7, 4.6),
            (71, -11, 37.5, -2, 31.5, 3, 1.6),
            (76.2, -8, 30, -5, 24, -1, -1.4),
        ],
        wf=(50, 14.5, -4.2, 36, 12), wr=(-35.4, 19, 0.3, 37, 18), jet=(12, 5.4),
        head=[(15, 0.2), (32, 1.2), (34.5, -1.2), (17, -1.8)], headTrim=[(13.5, 0.9), (33, 2.2), (36, -0.8), (34, -2.6), (15, -2.6)],
        grille=[(-13, -7.5), (13, -7.5), (15, -3.6), (-15, -3.6)],
        tail=[(22, 16.5), (39, 16), (40, 11.5), (24, 12.5)], tailbar=(20, 17.2, 18),
        intake=[(-16, -4), (2, -2), (2, 3.5), (-18, 1.5)],
        hoodvents=[(36, 47, 7, 15)], wing=(-60, -51, 22, 42.5), ant=-48),
    # 3 Viper: a long pointed nose, a forward canopy, waisted flanks, a tall wing
    dict(
        secs=[
            (-56.8, -5, 35, 8, 31, 15, 14),
            (-54.4, -9.5, 41, 9, 37.5, 19, 15.5),
            (-46, -11, 42.5, 9.5, 39.5, 22, 16.5),
            (-37, -11, 42.5, 9.5, 39.5, 22.5, 17),
            (-26, -11, 40.5, 9, 37, 20.5, C(32, 17.2, 21, 24.5, 25.5)),
            (-11, -11, 37.5, 8.5, 34, 18, C(32, 16, 25, 28.2, 29.4)),
            (8, -11, 37, 8, 33.5, 17.5, C(31.5, 15.6, 23, 27, 28.2)),
            (32, -11, 39.5, 7, 36.5, 17.5, 13.5),
            (46, -11, 41.5, 6, 38.5, 18.5, 11.5),
            (58, -11, 40, 4.5, 35, 14, 8.5),
            (68, -11, 33, 2.5, 26, 9, 5),
            (76, -10, 22, 0, 15, 4.5, 2.5),
            (81, -7, 12, -2.5, 8, 1, 0.5),
        ],
        wf=(51.5, 15.5, -2.9, 33, 12.5), wr=(-35.8, 17, -1.4, 34, 15), jet=(11, 7.6),
        head=[(8, 3.4), (22, 9.2), (25, 7), (10, 1.6)], headTrim=[(6.5, 4.0), (23, 10.4), (27, 7.4), (25, 5.2), (8.5, 0.6)],
        grille=[(-6.5, -7.2), (6.5, -7.2), (7.5, -2.5), (-7.5, -2.5)],
        tail=[(17, 14), (34, 13.8), (35, 9.6), (19, 10.4)],
        intake=[(-14, -2), (2, 0.5), (2, 6), (-16, 3.5)], vent=[(31, -1), (35, -0.5), (34, 7), (30, 6.5)],
        hoodvents=[(38, 50, 7, 14)], wing=(-57, -48, 27, 36), ant=-45),
    # 4 Comet: a sleek fastback coupe, the roof running long and low to a short tail, twin fins
    dict(
        secs=[
            (-53.2, -3, 36, 11, 32, 18.5, 18),
            (-50.8, -7.2, 42, 12, 38.5, 22.5, 20),
            (-44, -8.5, 43.5, 12.5, 40.5, 24.5, 21),
            (-31, -8.5, 44, 12.5, 41, 25, C(34.5, 22.5, 23, 29.5, 30.6)),
            (-13, -8.5, 41, 12, 37.5, 23.5, C(35, 22, 28, 38, 39.4)),
            (6, -8.5, 39.5, 11.5, 36.5, 22.5, C(35, 21.4, 28, 39.5, 40.8)),
            (32, -8.5, 41.5, 10.5, 39, 21, 19),
            (46, -8.5, 43, 9.5, 40.5, 20.5, 17),
            (60, -8.5, 42, 8.5, 37.5, 16.5, 14),
            (70, -8, 37, 6.5, 31, 12.5, 11),
            (76.4, -6, 30, 4.5, 23.5, 8.5, 7.5),
            (79.8, -2.5, 20, 2.5, 13, 4.5, 4.5),
        ],
        wf=(51.3, 14.5, -2.5, 33, 12.5), wr=(-34, 17, 0, 34, 15), jet=(12, 11.6),
        head=[(9, 7.5), (22, 11.1), (25, 8.7), (11, 5.7)], headTrim=[(7.5, 8.2), (23.5, 12.3), (27, 9.1), (25, 7.1), (9.5, 4.7)],
        grille=[(-9, -5), (9, -5), (10, 3.5), (-10, 3.5)],
        tail=[(8, 20.5), (35, 20), (36, 16.2), (9, 17)],
        intake=[(-13, 1), (3, 3), (3, 8.5), (-15, 6)], vent=[(31.5, 0.5), (35.5, 1), (34, 8.5), (30, 8)],
        fins=(-52, -38, 32.5, 26), ant=-42),
    # 5 Bulldog: a tall armoured truck. Slab sides, an upright cab, a bed with a roll bar, a light bar,
    # a push bar on the nose
    dict(
        secs=[
            (-52.4, -2, 36, 12, 34, 23, 23),
            (-50.6, -5.2, 40, 13, 38.5, 26, 26),
            (-14, -6, 40.5, 13, 39.5, 26.5, 26.5),
            (-11.5, -6, 40.5, 13, 39.5, 26.5, C(36.5, 27.8, 33, 45, 46)),
            (13, -6, 40.5, 13, 39.5, 26.5, C(36.5, 27.6, 33.5, 45.4, 46.4)),
            (28, -6, 40.5, 12.5, 39.5, 26, 25.5),
            (42, -6, 41, 12, 40, 24, 23),
            (62, -6, 41, 11, 40, 21, 20.5),
            (70, -5, 40, 10, 38, 18.5, 18),
            (74.4, -2, 37, 8, 34, 14, 14),
        ],
        wf=(51.3, 17, -1.8, 32, 14), wr=(-33.8, 17, -1.8, 32, 15), jet=(12, 10.2), crease=0.85,
        head=[(17, 10), (31, 10.5), (31, 5.5), (17, 5.5)], headTrim=[(15.5, 11.5), (32.5, 12), (32.5, 4), (15.5, 4)],
        grille=[(-14, 2), (14, 2), (14, 11), (-14, 11)],
        tail=[(28, 20), (36, 20), (36, 10), (28, 10)],
        carve=[(-49.5, -15.5, -35.5, 35.5, 13, 40)], truck=True, waist=0.05, rollbar=-16, rb=(37, 27, 44),
        lightbar=(6, 26, 46.5), vent=[(30.5, 3), (35, 3), (35, 12), (30.5, 12)], sillH=5, ant=-46, lipMat='carbon'),
]

allobjs = []
ONLY = os.environ.get('BB_ONLY')
for k, c in enumerate(CARS):
    if ONLY is None or str(k) in ONLY.split(','):
        allobjs += build(k, c)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action='DESELECT')
for o in allobjs:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_yup=False, export_apply=True,
                          export_materials='NONE', export_texcoords=False, export_normals=True)
print('wrote', OUT, os.path.getsize(OUT))
