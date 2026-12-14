"""Splitline's traffic cars, modelled in Blender.

  blender -b -P tools/splitline/blender/cars.py -- [--only sedan] [--preview /path/prefix]

Each car is built the way a modeller would: a quad cage lofted through shaped sections along the car's
plan and profile, windows and lamps inset with their seals and bezels, subdivided smooth, the wheel arches
cut out of the solid, shut lines and bumper seams scored in, a recessed grille and intake, proper wheels
(treaded tyre, barrel, twin spokes, hub and nuts, disc and caliper), mirrors and handles. Ambient
occlusion is ray-traced per vertex, three levels of detail are decimated from the full model, and
everything is written to public/splitline/cars/cars.bin + cars.json in the game's own compact layout
(16 bytes a vertex: position int16 x3 at 1/8000 m, normal int8 x3, colour (sRGB) uint8 x3).

Blender: X across, Y forward (the nose), Z up. The game: x across, y up, z forward: (x, y, z) = (-X, Z, Y).
"""
import bpy, bmesh, math, json, struct, sys, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
arg = lambda k: ARGS[ARGS.index(k) + 1] if k in ARGS else None
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'splitline', 'cars')

SPECS = {
    'sedan': dict(L=4.78, W=1.84, H=1.44, wb=2.82, rw=0.33, gc=0.19, hood=0.92, belt=0.98, deck=1.0, cowl=0.4, wsTop=0.12, roofEnd=-0.3, rearBase=-0.62, taperF=0.2, taperR=0.12, shuts=[0.34, -0.06, -0.47], axle=0.06),
    'hatch': dict(L=4.1, W=1.77, H=1.47, wb=2.6, rw=0.32, gc=0.18, hood=0.94, belt=1.0, deck=1.0, cowl=0.46, wsTop=0.16, roofEnd=-0.62, rearBase=-0.93, taperF=0.2, taperR=0.1, shuts=[0.4, -0.05, -0.5], axle=0.05, tumble=0.16),
    'suv': dict(L=4.72, W=1.92, H=1.7, wb=2.78, rw=0.375, gc=0.25, hood=1.1, belt=1.14, deck=1.14, cowl=0.44, wsTop=0.2, roofEnd=-0.7, rearBase=-0.95, taperF=0.16, taperR=0.08, shuts=[0.38, -0.04, -0.48], axle=0.04, tumble=0.13),
    'pickup': dict(L=5.65, W=2.0, H=1.86, wb=3.55, rw=0.4, gc=0.28, hood=1.2, belt=1.22, deck=1.2, cowl=0.5, wsTop=0.3, roofEnd=-0.02, rearBase=-0.1, taperF=0.12, taperR=0.03, shuts=[0.46, 0.2, -0.1], axle=0.1, tumble=0.12),
    'van': dict(L=5.05, W=1.94, H=1.76, wb=3.0, rw=0.345, gc=0.19, hood=1.0, belt=1.06, deck=1.06, cowl=0.66, wsTop=0.36, roofEnd=-0.78, rearBase=-0.96, taperF=0.2, taperR=0.06, shuts=[0.5, 0.12, -0.42], axle=0.1, tumble=0.11),
    'coupe': dict(L=4.52, W=1.86, H=1.32, wb=2.7, rw=0.345, gc=0.15, hood=0.84, belt=0.92, deck=0.94, cowl=0.3, wsTop=0.02, roofEnd=-0.22, rearBase=-0.72, taperF=0.24, taperR=0.16, shuts=[0.26, -0.28], axle=0.04, tumble=0.21),
    'wagon': dict(L=4.86, W=1.85, H=1.48, wb=2.84, rw=0.335, gc=0.18, hood=0.92, belt=0.99, deck=0.99, cowl=0.44, wsTop=0.17, roofEnd=-0.74, rearBase=-0.94, taperF=0.2, taperR=0.08, shuts=[0.38, -0.02, -0.44], axle=0.06),
}

srgb = lambda h: tuple(((c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4) for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255))
# what each surface is: (the game's material group, colour, preview metallic, preview roughness)
SUB = {
    'paint': ('paint', srgb(0xffffff), 0.3, 0.3), 'glass': ('glass', srgb(0xffffff), 0.0, 0.03),
    'tyre': ('matte', srgb(0x1a1a1a), 0, 0.9), 'trim': ('matte', srgb(0x0e0e0f), 0, 0.6), 'dark': ('matte', srgb(0x08080a), 0, 0.9),
    'plate': ('matte', srgb(0xd4d4cc), 0, 0.5), 'box': ('matte', srgb(0xe9e9e4), 0, 0.45), 'tape': ('matte', srgb(0xb01712), 0, 0.5), 'caliper': ('matte', srgb(0x9a1512), 0, 0.5), 'seam': ('matte', srgb(0x050506), 0, 0.9),
    'rim': ('metal', srgb(0xc4c8cd), 0.8, 0.35), 'disc': ('metal', srgb(0x74777b), 1, 0.4), 'chrome': ('metal', srgb(0xdfe2e5), 1, 0.15), 'lens': ('metal', srgb(0x1c1e22), 0.6, 0.1),
    'head': ('lamp', srgb(0xfff2dc), 0.5, 0.1), 'tail': ('lamp', srgb(0xff1a0a), 0.5, 0.1), 'amber': ('lamp', srgb(0xff8a00), 0.5, 0.1),
}
SUBS = list(SUB)
MI = {k: i for i, k in enumerate(SUBS)}
GROUPS = ['paint', 'glass', 'matte', 'metal', 'lamp']


def sstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def qe(u, r):
    return 1.0 if u >= r else math.sqrt(max(0.0, 1 - (1 - u / r) ** 2))


class Lines:
    """the car's lines along its length (y): plan half-width, underside, shoulder, top, and the section there"""

    def __init__(s, S):
        s.S = S
        s.h = S['L'] / 2
        s.yF = S['wb'] / 2 + S['axle']; s.yR = -S['wb'] / 2 + S['axle']; s.ar = S['rw'] + 0.06
        s.yC = S['cowl'] * s.h; s.yWT = S['wsTop'] * s.h; s.yRE = S['roofEnd'] * s.h; s.yRB = S['rearBase'] * s.h
        s.cowlZ = S['belt'] + 0.03; s.roofZ = S['H'] - 0.03

    def plan(s, y):
        S, h = s.S, s.h
        taper = 1 - 0.6 * S['taperF'] * sstep(0.3 * h, h, y) ** 1.5 - 0.6 * S['taperR'] * sstep(0.35 * h, h, -y) ** 1.5
        return S['W'] / 2 * taper * min(0.7 + 0.3 * qe(h - y, 0.55), 0.76 + 0.24 * qe(y + h, 0.45))

    def top(s, y):
        S, h = s.S, s.h
        if y >= s.yC:
            t = (y - s.yC) / (h - s.yC); z = s.cowlZ + (S['hood'] - s.cowlZ) * t + 0.03 * math.sin(math.pi * t)
        elif y >= s.yWT:
            t = (s.yC - y) / (s.yC - s.yWT); z = s.cowlZ + (s.roofZ - s.cowlZ) * (1 - (1 - t) ** 1.75)
        elif y >= s.yRE:
            m = (s.yWT + s.yRE) / 2; hw = max(0.1, (s.yWT - s.yRE) / 2); z = s.roofZ + 0.03 * (1 - ((y - m) / hw) ** 2)
        elif y >= s.yRB:
            t = (s.yRE - y) / (s.yRE - s.yRB); z = s.roofZ - (s.roofZ - S['deck'] - 0.02) * t ** 1.55
        else:
            t = (s.yRB - y) / (s.yRB + h); z = S['deck'] + 0.02 - 0.04 * t
        return z - S['hood'] * 0.2 * (1 - qe(h - y, 0.32)) - S['deck'] * 0.15 * (1 - qe(y + h, 0.24))

    def floor(s, y):
        return s.S['gc'] + 0.17 * (1 - qe(s.h - y, 0.5)) + 0.21 * (1 - qe(y + s.h, 0.42))

    def belt(s, y):
        zt = s.top(y)
        k = max(sstep(s.yC - 0.08, s.yC + 0.3, y), sstep(s.yRB + 0.08, s.yRB - 0.25, y))
        return min(s.S['belt'] + (zt - 0.035 - s.S['belt']) * k, zt - 0.035)

    def ring(s, y):
        S = s.S
        w, zF = s.plan(y), s.floor(y)
        zB = max(s.belt(y), zF + 0.14); zT = max(s.top(y), zB + 0.035)
        hG = zT - zB; c = min(1.0, max(0.0, (hG - 0.05) / 0.2))
        tum = S.get('tumble', 0.17) * min(1.0, hG / max(0.2, S['H'] - S['belt'] - 0.06))
        wS = w - 0.095; wR = wS - 0.02 - tum
        p = [(0, zF), (w - 0.17, zF), (w - 0.05, zF + 0.055), (w - 0.008, zF + 0.19), (w, zF + (zB - zF) * 0.52), (w - 0.012, zB - 0.13), (w - 0.045, zB - 0.03), (wS, zB + 0.006)]
        hoodX = [0.985, 0.86, 0.66, 0.42, 0.2, 0]
        cabX = [wS - 0.012, wS - 0.012 - tum * 0.5, wR, wR - 0.075, wR * 0.52, 0]
        cabZ = [zB + 0.03, zB + 0.03 + (hG - 0.1) * 0.52, zT - 0.07, zT - 0.018, zT + 0.014, zT + 0.022]
        for k in range(6):
            xh = wS * hoodX[k]; zh = zB + 0.006 + (zT - zB - 0.006) * (1 - (xh / wS) ** 2.6)
            p.append((xh + (cabX[k] - xh) * c, zh + (cabZ[k] - zh) * c))
        return p, c


def new_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    for k in SUBS:
        me.materials.append(MATS[k])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def evaluated(ob):
    """the object with its modifiers applied, as a new bmesh"""
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    bm = bmesh.new(); bm.from_mesh(me)
    ev.to_mesh_clear()
    return bm


def add_box(bm, size, at, mat, rot=None, bevel=0.0):
    r = bmesh.ops.create_cube(bm, size=1.0)
    vs = r['verts']
    bmesh.ops.scale(bm, vec=Vector(size), verts=vs)
    fs = list({f for v in vs for f in v.link_faces})
    if bevel > 0:
        es = list({e for v in vs for e in v.link_edges})
        rb = bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=2, affect='EDGES', profile=0.5)
        vs = rb['verts']; fs = rb['faces'] + [f for f in fs if f.is_valid]
        fs = list({f for v in vs for f in v.link_faces})
    if rot is not None:
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot, verts=vs)
    bmesh.ops.translate(bm, vec=Vector(at), verts=vs)
    for f in fs:
        f.material_index = MI[mat]
    return vs


def add_cyl(bm, r1, r2, depth, at, mat, axis='X', seg=24, caps=True):
    r = bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth)
    vs = r['verts']
    if axis == 'X':
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=vs)
    elif axis == 'Y':
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=vs)
    bmesh.ops.translate(bm, vec=Vector(at), verts=vs)
    for f in {f for v in vs for f in v.link_faces}:
        f.material_index = MI[mat]
    return vs


def build_wheel(R, tw, lod=0):
    """a wheel on the X axis, its outer face toward +X"""
    bm = bmesh.new()
    rr = R * 0.67
    if lod == 2:
        add_cyl(bm, R, R, tw, (0, 0, 0), 'tyre', seg=12)
        add_cyl(bm, rr, rr, tw + 0.004, (0, 0, 0), 'rim', seg=10)
        return bm
    if lod >= 3:
        # far: an eight-sided tyre and a disc for the wheel's face
        add_cyl(bm, R, R, tw, (0, 0, 0), 'tyre', seg=8)
        add_cyl(bm, rr, rr, 0.002, (tw / 2 + 0.003, 0, 0), 'rim', seg=6)
        return bm
    # the tyre's section: bead, sidewall, shoulder, a tread with three grooves
    half = [(rr, tw / 2 - 0.012), (rr + (R - rr) * 0.45, tw / 2 + 0.006), (R - 0.03, tw / 2 + 0.002), (R - 0.008, tw / 2 - 0.02), (R, tw / 2 - 0.04)]
    tread = []
    for gx in ((0.052, 0.0) if lod == 0 else ()):
        tread += [(R, gx + 0.007), (R - 0.006, gx + 0.005), (R - 0.006, gx - 0.005 if gx else 0.0)]
        if gx:
            tread += [(R, gx - 0.007)]
    prof = half + tread
    prof = prof + [(r, -x) for r, x in reversed(prof[:-1])]
    vs = [bm.verts.new((x, 0, r)) for r, x in prof]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(1, 0, 0), angle=math.tau, steps=(28, 14)[lod], use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for f in bm.faces:
        f.material_index = MI['tyre']
    # the rim: barrel with a lip, a dished centre, five pairs of spokes, the hub and its nuts
    n0 = len(bm.verts)
    bar = [(rr + 0.004, tw / 2 - 0.008), (rr - 0.012, tw / 2 - 0.016), (rr - 0.02, tw / 2 - 0.05), (rr - 0.024, -tw / 2 + 0.03), (rr + 0.004, -tw / 2 + 0.01)]
    bv = [bm.verts.new((x, 0, r)) for r, x in bar]
    be = [bm.edges.new((bv[i], bv[i + 1])) for i in range(len(bv) - 1)]
    bmesh.ops.spin(bm, geom=bv + be, cent=(0, 0, 0), axis=(1, 0, 0), angle=math.tau, steps=(22, 12)[lod], use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for f in bm.faces:
        if f.material_index != MI['tyre'] or all(v.index >= n0 or v.index < 0 for v in f.verts):
            pass
    bm.verts.index_update()
    for f in bm.faces:
        if all((Vector((0, v.co.y, v.co.z)).length < rr + 0.005) for v in f.verts):
            f.material_index = MI['rim']
    xf = tw / 2 - 0.045
    for k in range(5):
        for dk in ((-0.13, 0.13) if lod == 0 else (0.0,)):
            a = k * math.tau / 5 + dk
            m = Matrix.Rotation(a, 3, 'X')
            # a spoke from the hub out to the barrel, leaning out a little and narrowing
            r = bmesh.ops.create_cube(bm, size=1.0)
            sv = r['verts']
            for v in sv:
                t = v.co.z + 0.5
                v.co = Vector((v.co.x * 0.022 + xf - 0.02 + 0.03 * t * (1 - t) * 4 * 0 + (0.012 if t < 0.5 else -0.006), v.co.y * (0.034 - 0.012 * t) * (1 if lod == 0 else 2.2), 0.05 + t * (rr - 0.065)))
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=m, verts=sv)
            for f in {f for v in sv for f in v.link_faces}:
                f.material_index = MI['rim']
    add_cyl(bm, 0.062, 0.052, 0.05, (xf - 0.005, 0, 0), 'rim', seg=20)
    if lod:
        add_cyl(bm, rr * 0.8, rr * 0.8, 0.022, (0.0, 0, 0), 'disc', seg=14)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return bm
    add_cyl(bm, 0.026, 0.022, 0.012, (xf + 0.024, 0, 0), 'chrome', seg=14)
    for k in range(5):
        a = k * math.tau / 5 + 0.3
        add_cyl(bm, 0.008, 0.008, 0.014, (xf + 0.022, 0.04 * math.cos(a), 0.04 * math.sin(a)), 'chrome', seg=6)
    # the brake: a disc behind the spokes, a caliper over its top front
    add_cyl(bm, rr * 0.8, rr * 0.8, 0.022, (0.0, 0, 0), 'disc', seg=32)
    add_cyl(bm, rr * 0.34, rr * 0.34, 0.05, (0.012, 0, 0), 'dark', seg=16)
    add_box(bm, (0.06, 0.13, 0.07), (0.0, rr * 0.5, rr * 0.5), 'caliper', rot=Matrix.Rotation(-math.pi / 4, 3, 'X'), bevel=0.008)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def join(dst, src, mat=None, mirror=False):
    me = bpy.data.meshes.new('tmp'); src.to_mesh(me)
    if mat is not None:
        me.transform(mat)
    n = len(dst.faces)
    dst.from_mesh(me)
    bpy.data.meshes.remove(me)
    if mirror:
        dst.faces.ensure_lookup_table()
        bmesh.ops.reverse_faces(dst, faces=dst.faces[n:])


def cut(bm, co, no, pred=None):
    """score the skin along a plane (only the faces pred picks, by their centres)"""
    fs = [f for f in bm.faces if pred is None or pred(f.calc_center_median())]
    geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector(co), plane_no=Vector(no))


def build_car(name, S, lod=0):
    Ln = Lines(S)
    h, W = Ln.h, S['W']
    notch = S['rearBase'] > -0.8
    tall = not notch
    shuts = [s * h for s in S['shuts'][1:]]

    # ---- the cage
    ys = []
    for u in ((0, 0.035, 0.1, 0.2, 0.34, 0.5), (0, 0.06, 0.2, 0.45), (0, 0.12, 0.4))[lod]:
        ys += [h - u, -h + u]
    ys += [Ln.yC, Ln.yC - 0.07, Ln.yWT, Ln.yWT + 0.1, Ln.yRE, Ln.yRE - 0.1, Ln.yRB, Ln.yRB + 0.07]
    for sy in shuts:      # a pillar's width each side of a door shut
        ys += [sy - 0.055, sy + 0.055]
    y = -h + 0.72
    while y < h - 0.72:
        ys.append(y); y += (0.2, 0.45, 0.6)[lod]
    ys.sort()
    Y = []
    for y in ys:
        if -h <= y <= h and (not Y or y - Y[-1] > 0.045):
            Y.append(y)
    bm = bmesh.new()
    rings, cab = [], []
    for y in Y:
        p, c = Ln.ring(y); cab.append(c)
        rings.append([bm.verts.new(((1 if j < 14 else -1) * p[j if j < 14 else 26 - j][0], y, p[j if j < 14 else 26 - j][1])) for j in range(26)])
    glass, lamps = [], []
    for i in range(len(Y) - 1):
        ym = (Y[i] + Y[i + 1]) / 2; cabin = min(cab[i], cab[i + 1])
        for j in range(26):
            k = j if j < 13 else 25 - j
            kind = 'paint'
            if k == 0:
                kind = 'dark'
            elif 5 <= k <= 6 and ym > h - 0.3:
                kind = 'head'
            elif 5 <= k <= (7 if tall else 6) and ym < -h + 0.26:
                kind = 'tail'
            elif k in (8, 9) and cabin > 0.3:
                pillar = any(abs(ym - s) < 0.05 and Ln.yRE + 0.15 < s < Ln.yWT - 0.2 for s in shuts)
                rear = ym < Ln.yRE - 0.05 if notch else ym < Ln.yRB + 0.34
                kind = 'paint' if pillar or rear else 'glass'
            elif k >= 11 and cabin > 0.12 and ((Ln.yWT < ym < Ln.yC - 0.03) or (Ln.yRB + 0.03 < ym < Ln.yRE)):
                kind = 'glass'
            f = bm.faces.new((rings[i][j], rings[i][(j + 1) % 26], rings[i + 1][(j + 1) % 26], rings[i + 1][j]))
            f.material_index = MI[kind]
            if kind == 'glass':
                glass.append(f)
            elif kind in ('head', 'tail'):
                lamps.append(f)
    for ring, sg in ((rings[0], -1), (rings[-1], 1)):
        f = bm.faces.new(ring)
        r = bmesh.ops.poke(bm, faces=[f])
        r['verts'][0].co.y += sg * 0.04
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # windows sit in their rubbers, lamps in their bezels
    if lod < 2:
        r = bmesh.ops.inset_region(bm, faces=glass, thickness=0.02, depth=-0.007, use_even_offset=True, use_boundary=True)
        for f in r['faces']:
            f.material_index = MI['trim']
        bmesh.ops.inset_region(bm, faces=lamps, thickness=0.004, depth=-0.002, use_even_offset=True, use_boundary=True)
    cage = new_obj(name + '_cage', bm); bm.free()
    if lod < 2:
        cage.modifiers.new('sub', 'SUBSURF').levels = 1

    # ---- the wheel arches, cut from the solid
    cb = bmesh.new()
    for yc in (Ln.yF, Ln.yR):
        for sg in (1, -1):
            add_cyl(cb, Ln.ar, Ln.ar, 0.62, (sg * (Ln.plan(yc) - 0.14), yc, S['rw']), 'dark', seg=(48, 24, 12)[lod])
    cutter = new_obj(name + '_cut', cb); cb.free()
    cutter.hide_render = True
    bo = cage.modifiers.new('arch', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.object = cutter; bo.solver = 'EXACT'
    bm = evaluated(cage)
    bpy.data.objects.remove(cage); bpy.data.objects.remove(cutter)

    # ---- seams and the face, scored into the dense skin
    P, T = MI['paint'], MI['seam']
    seam_y = ([s * h for s in S['shuts']] + [h - 0.52, -h + 0.46]) if lod == 0 else []
    for y in seam_y:
        flank = lambda c: abs(c.x) > W * 0.3 and c.z < S['belt'] + 0.08
        cut(bm, (0, y - 0.0035, 0), (0, 1, 0), flank); cut(bm, (0, y + 0.0035, 0), (0, 1, 0), flank)
    hood_y = Ln.yC + 0.05
    if lod == 0:
        bonnet = lambda c: c.z > S['hood'] - 0.3 and abs(c.y - hood_y) < 0.3
        cut(bm, (0, hood_y - 0.0035, 0), (0, 1, 0), bonnet); cut(bm, (0, hood_y + 0.0035, 0), (0, 1, 0), bonnet)
    zN, fN, wN = Ln.belt(h - 0.02), Ln.floor(h - 0.02), Ln.plan(h)
    zT, fT, wT = Ln.belt(-h + 0.02), Ln.floor(-h + 0.02), Ln.plan(-h)
    lampF = (zN - 0.14, zN - 0.045); lampR = (zT - (0.2 if tall else 0.15), zT - 0.03)
    ends = lambda c: abs(c.y) > h - 0.3
    if lod < 2:
        for z in (*lampF, zN - 0.165, *lampR, fN + 0.05, fN + 0.17):
            cut(bm, (0, 0, z), (0, 0, 1), ends)
        for x in (wN * 0.52, wN * 0.62, wN * 0.75, wT * 0.42, wT * 0.56):
            cut(bm, (x, 0, 0), (1, 0, 0), ends); cut(bm, (-x, 0, 0), (1, 0, 0), ends)
    bm.faces.ensure_lookup_table(); bm.normal_update()
    grille, intake = [], []
    for f in bm.faces:
        if f.material_index != P:
            continue
        c = f.calc_center_median(); n = f.normal; ax = abs(c.x)
        on_seam = lambda y: abs(c.y - y) < 0.0034
        flank = abs(n.x) > 0.6 and Ln.floor(c.y) + 0.07 < c.z < Ln.belt(c.y) - 0.012
        if flank and any(on_seam(y) for y in seam_y):
            f.material_index = T
        elif lod == 0 and on_seam(hood_y) and n.z > 0.6:
            f.material_index = T
        elif n.y > 0.55 and c.y > h - 0.2:
            if lampF[0] < c.z < lampF[1]:
                if ax > wN * 0.62:
                    f.material_index = MI['head']
                elif ax < wN * 0.52:
                    grille.append(f)
            elif zN - 0.165 < c.z < lampF[0] and ax > wN * 0.75:
                f.material_index = MI['amber']
            elif fN + 0.05 < c.z < fN + 0.17 and ax < wN * 0.75:
                intake.append(f)
        elif n.y < -0.55 and c.y < -h + 0.2 and lampR[0] < c.z < lampR[1]:
            if ax > wT * 0.56:
                f.material_index = MI['tail']
            elif ax > wT * 0.42:
                f.material_index = MI['amber']
    for fs, d in ((grille, -0.022), (intake, -0.03)):
        if fs:
            r = bmesh.ops.inset_region(bm, faces=fs, thickness=0.006, depth=d, use_even_offset=True, use_boundary=True)
            for f in fs + r['faces']:
                f.material_index = MI['dark']
    # ---- fittings
    if lod == 0:
        for k in range(4):
            add_box(bm, (wN * 0.98, 0.012, 0.01), (0, h + 0.012, lampF[0] + 0.014 + k * 0.022), 'chrome' if k in (0, 3) else 'trim')
        add_box(bm, (0.31, 0.012, 0.105), (0, h + 0.035, (lampF[0] + fN + 0.17) / 2), 'plate', bevel=0.003)
        add_box(bm, (0.31, 0.012, 0.105), (0, -h - 0.034, (zT + fT) / 2 + 0.03), 'plate', bevel=0.003)
        add_box(bm, (0.46, 0.012, 0.014), (0, -h - 0.034, (zT + fT) / 2 + 0.105), 'chrome')
        add_box(bm, (wT * 1.4, 0.03, 0.09), (0, -h - 0.004, fT + 0.07), 'trim', bevel=0.01)
        add_cyl(bm, 0.036, 0.036, 0.11, (wT * 0.72, -h + 0.02, fT + 0.06), 'chrome', axis='Y', seg=14)
        add_cyl(bm, 0.029, 0.029, 0.112, (wT * 0.72, -h + 0.018, fT + 0.06), 'dark', axis='Y', seg=14)
        for sg in (1, -1):
            p, _ = Ln.ring(Ln.yC - 0.12)
            mx, mz = p[7]
            add_box(bm, (0.2, 0.075, 0.11), (sg * (mx + 0.15), Ln.yC - 0.12, mz + 0.085), 'paint', bevel=0.03)
            add_box(bm, (0.11, 0.05, 0.03), (sg * (mx + 0.05), Ln.yC - 0.12, mz + 0.05), 'trim', bevel=0.008)
            add_box(bm, (0.17, 0.006, 0.085), (sg * (mx + 0.15), Ln.yC - 0.16, mz + 0.085), 'chrome')
            for k in range(len(S['shuts']) - 1):
                y = S['shuts'][k] * h - 0.2
                p, _ = Ln.ring(y)
                add_box(bm, (0.022, 0.16, 0.026), (sg * (p[5][0] + 0.004), y, p[5][1] + 0.03), 'chrome', bevel=0.007)
        add_box(bm, (0.26, 0.02, 0.016), (0, Ln.yRE - 0.09, Ln.top(Ln.yRE - 0.09) + 0.012), 'tail')
        add_box(bm, (0.035, 0.14, 0.05), (0, Ln.yRE + 0.18, Ln.top(Ln.yRE + 0.18) + 0.035), 'trim', bevel=0.012)
        for sg in (1, -1):
            add_box(bm, (0.5, 0.02, 0.012), (sg * 0.3, Ln.yC - 0.03, Ln.top(Ln.yC - 0.03) + 0.018), 'trim', rot=Matrix.Rotation(sg * 0.1, 3, 'Z'))
        if name == 'pickup':
            y0, y1 = -h + 0.2, Ln.yRB - 0.14
            add_box(bm, ((Ln.plan(-h * 0.5) - 0.15) * 2, y1 - y0, 0.03), (0, (y0 + y1) / 2, Ln.top((y0 + y1) / 2) + 0.01), 'dark')
        if name in ('suv', 'wagon', 'van'):
            ym = (Ln.yWT + Ln.yRE) / 2; p, _ = Ln.ring(ym)
            for sg in (1, -1):
                add_box(bm, (0.03, (Ln.yWT - Ln.yRE) * 0.84, 0.026), (sg * p[11][0], ym, p[11][1] + 0.03), 'trim', bevel=0.008)
    elif lod == 1:
        add_box(bm, (0.31, 0.012, 0.105), (0, h + 0.035, (lampF[0] + fN + 0.17) / 2), 'plate')
        add_box(bm, (0.31, 0.012, 0.105), (0, -h - 0.034, (zT + fT) / 2 + 0.03), 'plate')
        for sg in (1, -1):
            p, _ = Ln.ring(Ln.yC - 0.12)
            add_box(bm, (0.2, 0.075, 0.11), (sg * (p[7][0] + 0.15), Ln.yC - 0.12, p[7][1] + 0.085), 'paint')
        if name == 'pickup':
            y0, y1 = -h + 0.2, Ln.yRB - 0.14
            add_box(bm, ((Ln.plan(-h * 0.5) - 0.15) * 2, y1 - y0, 0.03), (0, (y0 + y1) / 2, Ln.top((y0 + y1) / 2) + 0.01), 'dark')
    # ---- wheels
    tw = 0.245 if name in ('suv', 'pickup') else 0.225
    wheel = build_wheel(S['rw'], tw, lod)
    for yc in (Ln.yF, Ln.yR):
        x = Ln.plan(yc) - tw / 2 - 0.02
        join(bm, wheel, Matrix.Translation((x, yc, S['rw'])))
        join(bm, wheel, Matrix.Translation((-x, yc, S['rw'])) @ Matrix.Scale(-1, 4, (1, 0, 0)), mirror=True)
    wheel.free()
    bm.normal_update()
    return bm


def build_far(name, S):
    """the car far down the road: the same lines through nine stations and a seven-sided half section, no cut arches"""
    Ln = Lines(S)
    h = Ln.h
    notch = S['rearBase'] > -0.8
    tall = not notch
    ys = sorted([h, h - 0.14, h - 0.5, Ln.yC, Ln.yWT, (Ln.yWT + Ln.yRE) / 2, Ln.yRE, Ln.yRB, -h + 0.5, -h + 0.14, -h])
    Y = []
    for y in ys:
        if not Y or y - Y[-1] > 0.12:
            Y.append(y)
    K = [0, 1, 5, 7, 8, 10, 11, 13]          # which of the section's 14 points are kept
    n = len(K) * 2 - 2                        # the ring: both sides, the keel and the crown shared
    def pt(p, j):
        return (p[K[j]][0], p[K[j]][1]) if j < len(K) else (-p[K[n - j]][0], p[K[n - j]][1])
    bm = bmesh.new()
    rings, cab = [], []
    for y in Y:
        p, c = Ln.ring(y); cab.append(c)
        rings.append([bm.verts.new((pt(p, j)[0], y, pt(p, j)[1])) for j in range(n)])
    for i in range(len(Y) - 1):
        ym = (Y[i] + Y[i + 1]) / 2; cabin = min(cab[i], cab[i + 1])
        for j in range(n):
            a = j if j < len(K) - 1 else n - 1 - j          # the interval, counted from the keel on either side
            k0, k1 = K[a], K[a + 1]
            kind = 'paint'
            if k0 == 0:
                kind = 'dark'
            elif k0 == 5 and ym > h - 0.3:
                kind = 'head'
            elif k0 == 5 and ym < -h + 0.3:
                kind = 'tail'
            elif k0 == 8 and cabin > 0.3 and not (ym < Ln.yRE - 0.05 if notch else ym < Ln.yRB + 0.34):
                kind = 'glass'
            elif k0 >= 10 and k1 >= 13 and (cab[i] + cab[i + 1]) / 2 > 0.12 and ((Ln.yWT < ym < Ln.yC - 0.03) or (Ln.yRB + 0.03 < ym < Ln.yRE)):
                kind = 'glass'
            f = bm.faces.new((rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j]))
            f.material_index = MI[kind]
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    tw = 0.245 if name in ('suv', 'pickup') else 0.225
    wheel = build_wheel(S['rw'], tw, 3)
    for yc in (Ln.yF, Ln.yR):
        x = Ln.plan(yc) - tw / 2 + 0.01
        join(bm, wheel, Matrix.Translation((x, yc, S['rw'])))
        join(bm, wheel, Matrix.Translation((-x, yc, S['rw'])) @ Matrix.Scale(-1, 4, (1, 0, 0)), mirror=True)
    wheel.free()
    bm.normal_update()
    return bm


def build_truck(lod=0):
    """an articulated lorry: a long-nosed tractor with a sleeper and a roof fairing, and a 46 ft box trailer"""
    bm = bmesh.new()
    far = lod >= 3
    bv = 0.0 if lod >= 2 else 1.0
    def B(size, at, mat, bevel=0.0, rot=None):
        if far and max(size) < 0.9:      # (far down the road only the big shapes show)
            return None
        return add_box(bm, size, at, mat, rot=rot, bevel=bevel * bv)
    # ---- the tractor (the nose at y = 10.25)
    B((2.38, 0.22, 0.34), (0, 10.12, 0.72), 'chrome', 0.05)                                   # bumper
    B((1.86, 1.95, 1.0), (0, 9.15, 1.5), 'paint', 0.16)                                       # hood
    B((2.3, 0.9, 0.5), (0, 9.2, 1.05), 'paint', 0.1)                                          # fenders
    B((1.2, 0.05, 0.82), (0, 10.14, 1.5), 'chrome', 0.02)                                     # the grille's surround
    B((1.06, 0.05, 0.68), (0, 10.16, 1.5), 'dark')
    if lod == 0:
        for k in range(7):
            B((1.04, 0.02, 0.022), (0, 10.19, 1.2 + k * 0.1), 'chrome')
    for sg in (1, -1):
        B((0.32, 0.06, 0.2), (sg * 0.84, 10.13, 1.42), 'head', 0.03)
        B((0.2, 0.05, 0.07), (sg * 0.84, 10.13, 1.25), 'amber')
    B((2.42, 1.55, 1.95), (0, 7.4, 2.05), 'paint', 0.14)                                      # cab
    B((2.2, 0.06, 0.78), (0, 8.16, 2.52), 'glass', rot=Matrix.Rotation(-0.2, 3, 'X'))         # windscreen
    for sg in (1, -1):
        B((0.04, 0.86, 0.62), (sg * 1.2, 7.55, 2.55), 'glass')
        B((0.03, 0.9, 0.012), (sg * 1.215, 7.55, 2.2), 'seam')
        B((0.06, 0.12, 0.55), (sg * 1.5, 8.05, 2.5), 'chrome', 0.02)                          # mirrors
        B((0.3, 0.04, 0.04), (sg * 1.36, 8.05, 2.74), 'trim'); B((0.3, 0.04, 0.04), (sg * 1.36, 8.05, 2.28), 'trim')
        add_cyl(bm, 0.33, 0.33, 1.9, (sg * 1.02, 6.5, 0.78), 'chrome', axis='Y', seg=(20, 12, 8, 6)[lod])   # fuel tanks
        B((0.5, 1.2, 0.07), (sg * 1.05, 7.75, 0.55), 'chrome')                                # steps
        if not far:
            add_cyl(bm, 0.08, 0.08, 2.9, (sg * 1.12, 4.78, 2.6), 'chrome', axis='Z', seg=(14, 8, 6)[lod])  # stacks
    B((2.5, 1.85, 2.6), (0, 5.75, 2.36), 'paint', 0.16)                                       # sleeper
    B((2.46, 2.6, 0.5), (0, 6.2, 3.62), 'paint', 0.2, Matrix.Rotation(-0.16, 3, 'X'))         # roof fairing
    B((0.95, 9.6, 0.26), (0, 5.3, 0.9), 'dark')                                               # frame
    B((1.2, 1.1, 0.12), (0, 2.25, 1.12), 'dark')                                              # fifth wheel
    # ---- the trailer
    y0, y1 = -10.25, 3.95
    B((2.55, y1 - y0, 2.72), (0, (y0 + y1) / 2, 2.64), 'box', 0.03)
    B((2.5, y1 - y0 - 0.2, 0.14), (0, (y0 + y1) / 2, 1.2), 'dark')
    if lod == 0:
        for k in range(int((y1 - y0) / 0.61)):
            y = y0 + 0.4 + k * 0.61
            for sg in (1, -1):
                B((0.016, 0.05, 2.6), (sg * 1.281, y, 2.66), 'box')
        for sg in (1, -1):                                                                     # the doors' lock rods and hinges
            for x in (0.25, 0.85):
                add_cyl(bm, 0.018, 0.018, 2.5, (sg * x, y0 - 0.02, 2.6), 'chrome', axis='Z', seg=8)
        B((0.02, 0.02, 2.66), (0, y0 - 0.006, 2.64), 'seam')
        # conspicuity tape along the sills and across the back
        n = int((y1 - y0 - 0.4) / 0.28)
        for k in range(n):
            for sg in (1, -1):
                B((0.006, 0.28, 0.05), (sg * 1.279, y0 + 0.34 + k * 0.28, 1.33), 'tape' if k % 2 else 'plate')
        for k in range(8):
            B((0.3, 0.006, 0.05), (-1.05 + k * 0.3, y0 - 0.004, 1.33), 'tape' if k % 2 else 'plate')
    if lod < 2:
        B((2.3, 0.1, 0.1), (0, y0 + 0.08, 0.62), 'trim'); B((0.08, 0.1, 0.6), (0.8, y0 + 0.08, 0.95), 'trim'); B((0.08, 0.1, 0.6), (-0.8, y0 + 0.08, 0.95), 'trim')
        for sg in (1, -1):
            B((0.1, 0.1, 0.95), (sg * 0.9, 2.7, 0.68), 'trim'); B((0.22, 0.22, 0.03), (sg * 0.9, 2.7, 0.2), 'trim')   # landing gear
            for yy in (-9.75, 0.75):
                B((0.62, 0.02, 0.55), (sg * 0.98, yy, 0.55), 'trim')                           # mud flaps
            B((0.07, 0.03, 0.05), (sg * 1.2, y1 + 0.01, 3.9), 'amber'); B((0.07, 0.03, 0.05), (sg * 1.2, y0 - 0.01, 3.9), 'tail')
    for sg in (1, -1):
        B((0.36, 0.04, 0.12), (sg * 0.95, y0 - 0.012, 1.12), 'tail', 0.02)
        B((0.12, 0.04, 0.12), (sg * 0.66, y0 - 0.012, 1.12), 'amber')
    B((0.31, 0.012, 0.105), (0, y0 - 0.014, 1.1), 'plate')
    # ---- wheels: steer axle, two driven pairs, the trailer's tandem (all but the steer axle are twins)
    R, tw = 0.52, 0.27
    wheel = build_wheel(R, tw * (2.1 if far else 1), min(3, lod + 1))     # (twenty of them: one level coarser than a car's)
    for yc, dual in ((9.05, False), (2.95, True), (1.6, True), (-7.7, True), (-8.98, True)):
        for x in ((0.92,) if far else (1.06, 0.76) if dual else (1.06,)):
            join(bm, wheel, Matrix.Translation((x, yc, R)))
            join(bm, wheel, Matrix.Translation((-x, yc, R)) @ Matrix.Scale(-1, 4, (1, 0, 0)), mirror=True)
    wheel.free()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    return bm


def occlusion(bm, bvh):
    """ray-traced ambient occlusion per vertex, 0 dark .. 1 open"""
    dirs = []
    N = 20
    for i in range(N):
        u = (i + 0.5) / N; ph = i * 2.399963
        r = math.sqrt(u); dirs.append(Vector((r * math.cos(ph), r * math.sin(ph), math.sqrt(1 - u))))
    out = []
    for v in bm.verts:
        n = v.normal if v.normal.length > 0 else Vector((0, 0, 1))
        t = n.orthogonal().normalized(); b = n.cross(t)
        o = v.co + n * 0.006
        occ = 0.0
        for d in dirs:
            w = t * d.x + b * d.y + n * d.z
            if w.z < -0.02 and o.z + w.z * (o.z / max(1e-3, -w.z)) <= 0 and o.z / -w.z < 0.7:
                occ += 1 - (o.z / -w.z) / 0.7; continue   # the road
            hit = bvh.ray_cast(o, w, 0.7)
            if hit[0] is not None:
                occ += 1 - hit[3] / 0.7
        out.append(1 - occ / N)
    return out


def pack(bm, ao, blob, scale=8000):
    """split by material group, weld by (vertex, normal, colour), append to the blob; returns the parts' table"""
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update(); bm.verts.index_update()
    cosT = math.cos(math.radians(42))
    parts = []
    for gi, g in enumerate(GROUPS):
        verts, index, idx = {}, [], []
        for f in bm.faces:
            sub = SUBS[min(f.material_index, len(SUBS) - 1)]
            if SUB[sub][0] != g:
                continue
            col = SUB[sub][1]
            for v in f.verts:
                n = Vector((0, 0, 0))
                for f2 in v.link_faces:
                    if f2.normal.dot(f.normal) > cosT:
                        n += f2.normal * f2.calc_area()
                n = n.normalized() if n.length > 1e-9 else f.normal
                a = 1.0 if g == 'lamp' else (0.3 + 0.7 * ao[v.index])
                c = tuple(int(round(255 * min(1, max(0, x * a)) ** (1 / 2.2))) for x in col)
                nq = (int(round(n.x * 127)), int(round(n.y * 127)), int(round(n.z * 127)))
                key = (v.index, nq, c)
                if key not in verts:
                    verts[key] = len(index)
                    p = v.co
                    index.append(struct.pack('<4h4b4B', int(round(-p.x * scale)), int(round(p.z * scale)), int(round(p.y * scale)), 0, -nq[0], nq[2], nq[1], 0, c[0], c[1], c[2], 255))
                idx.append(verts[key])
        if not idx:
            continue
        i32 = len(index) > 65535
        while len(blob) % 4:
            blob.append(0)
        off = len(blob)
        blob += b''.join(index)
        ioff = len(blob)
        blob += struct.pack('<%d%s' % (len(idx), 'I' if i32 else 'H'), *idx)
        parts.append(dict(kind=g, v=len(index), i=len(idx), off=off, ioff=ioff, i32=i32))
    return parts


def preview(bm, path):
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            bpy.data.objects.remove(o)
    ob = new_obj('show', bm)
    for p in ob.data.polygons:
        p.use_smooth = True
    g = bmesh.new(); bmesh.ops.create_grid(g, x_segments=1, y_segments=1, size=30)
    gm = bpy.data.meshes.new('ground'); g.to_mesh(gm); g.free()
    go = bpy.data.objects.new('ground', gm); bpy.context.scene.collection.objects.link(go)
    gm.materials.append(MATS['_road'])
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 900, 500
    cam = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    cam.data.lens = 55; sc.camera = cam
    big = max(v.co.y for v in bm.verts) > 5
    for tag, pos in (('a', (3.6, 6.2, 1.5)), ('b', (-3.4, -6.4, 1.6))):
        if big:
            pos = (pos[0] * 2.6, pos[1] * 2.9, 3.4)
        cam.location = pos
        d = Vector((0, 0, 0.62)) - Vector(pos)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{path}_{tag}.png'
        bpy.ops.render.render(write_still=True)


# ------------------------------------------------------------------ run
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
MATS = {}
for k, (grp, col, metal, rough) in SUB.items():
    m = bpy.data.materials.new(k); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = (0.55, 0.57, 0.6) if k == 'paint' else (0.01, 0.012, 0.014) if k == 'glass' else col
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = 0.6 if k == 'glass' else metal; b.inputs['Roughness'].default_value = rough
    if grp == 'lamp':
        b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = 0.6
    if k == 'paint':
        b.inputs['Coat Weight'].default_value = 1.0
    MATS[k] = m
m = bpy.data.materials.new('_road'); m.use_nodes = True
m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.07, 0.07, 0.07, 1)
MATS['_road'] = m
w = bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world = w
w.use_nodes = True
nt = w.node_tree; sky = nt.nodes.new('ShaderNodeTexSky')
nt.links.new(sky.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = 0.25

only = arg('--only'); prev = arg('--preview')
blobs = [bytearray(), bytearray()]; man = dict(scale=8000, files=['cars0.bin', 'cars.bin'], types={})
TRUCK = dict(L=20.5, W=2.55, H=4.0)
for name, S in list(SPECS.items()) + [('semi', TRUCK)]:
    if only and name != only:
        continue
    lods, bvh = [], None
    sc = 3000 if name == 'semi' else 8000
    for li in range(4):
        lb = build_truck(li) if name == 'semi' else build_far(name, S) if li == 3 else build_car(name, S, li)
        if li == 0:
            tb = lb.copy(); bmesh.ops.triangulate(tb, faces=tb.faces)
            bvh = BVHTree.FromBMesh(tb)
        lb.normal_update(); lb.verts.index_update()
        ao = occlusion(lb, bvh)
        if prev and li == int(arg('--plod') or 0):
            preview(lb, f'{prev}_{name}')
        parts = pack(lb, ao, blobs[0 if li == 0 else 1], sc)
        for p in parts:
            p['bin'] = 0 if li == 0 else 1
        lods.append(parts)
        print(f'[cars] {name} L{li}: {sum(p["i"] for p in parts) // 3} tris, {sum(p["v"] for p in parts)} verts', flush=True)
        lb.free()
    man['types'][name] = dict(L=S['L'], W=S['W'], H=S['H'], scale=sc, lods=lods)
if not only:
    os.makedirs(OUT, exist_ok=True)
    for f, b in zip(man['files'], blobs):
        open(os.path.join(OUT, f), 'wb').write(b)
    json.dump(man, open(os.path.join(OUT, 'cars.json'), 'w'))
    print(f'[cars] wrote {len(blobs[0]) // 1024} KB + {len(blobs[1]) // 1024} KB')
