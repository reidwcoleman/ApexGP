"""Original IRONCLAD spacecraft, v2: smooth superellipse hulls under layered armour plating with real seams,
kitbash in the trenches, detailed engines, lit windows, markings (kit.py), then weathered and baked (realism.py).
Kestrel (Kael's gunship), Lancer (Dominion interceptor), Wren (Concord fighter), Requiem (battlecruiser),
Sentinel (Concord frigate). Nose toward -Y, up +Z."""
import bpy, math, random
from mathutils import Vector, Matrix
import lib
from lib import R, mat, link
import realism as RZ
import kit
from kit import Hull, Kit, T, box, cyl, sphere, torus, tube, wing, hull_mesh, patch, plates, scatter, windows, decal, engine

PI = math.pi


def empty(name, parent=None, loc=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); link(e)
    e.parent = parent; e.location = loc
    return e


def heat_mat():
    # burnished titanium nozzle metal, straw-to-blue heat tint
    return mat('HeatMetal', (0.42, 0.33, 0.27), 1.0, 0.28)


def pilot(K, M, roles, s=1.0, helmet=(0.12, 0.13, 0.15)):
    """a seated pilot facing -y at hip origin M: ejection seat, flight suit, helmet with a tinted visor, a lit console."""
    suit, seat, dark, lamp = (K.role(roles[k]) for k in ('suit', 'seat', 'dark', 'lamp'))
    hm = K.role(mat('PilotHelmet', helmet, 0.2, 0.35))
    S = M @ T(s=s)
    K.merge(box(0.52, 0.12, 0.85, bev=0.03, mi=seat), S @ T(0, 0.2, 0.32, rx=-0.18))
    K.merge(box(0.3, 0.1, 0.2, bev=0.03, mi=seat), S @ T(0, 0.3, 0.82, rx=-0.18))
    K.merge(box(0.5, 0.5, 0.1, bev=0.03, mi=seat), S @ T(0, -0.05, -0.05))
    for sx in (-1, 1):
        K.merge(box(0.06, 0.4, 0.3, bev=0.02, mi=seat), S @ T(sx * 0.29, 0.02, 0.1))
    K.merge(box(0.42, 0.26, 0.5, bev=0.08, mi=suit), S @ T(0, 0.06, 0.32, rx=-0.15))
    for sx in (-1, 1):
        K.merge(sphere(0.09, 12, 6, mi=suit), S @ T(sx * 0.21, 0.08, 0.53))
        K.merge(tube([Vector((sx * 0.22, 0.06, 0.5)), Vector((sx * 0.22, -0.12, 0.28)), Vector((sx * 0.12, -0.34, 0.3))], 0.045, 8, mi=suit), S)
        K.merge(tube([Vector((sx * 0.1, -0.05, 0.02)), Vector((sx * 0.1, -0.45, 0.05)), Vector((sx * 0.1, -0.55, -0.35))], 0.06, 8, mi=suit), S)
    K.merge(cyl(0.05, 0.05, 0.08, 10, mi=suit), S @ T(0, 0.05, 0.6))
    K.merge(sphere(0.125, 18, 10, mi=hm), S @ T(0, 0.04, 0.76))
    K.merge(box(0.2, 0.06, 0.09, bev=0.03, mi=dark), S @ T(0, -0.07, 0.75, rx=0.1))
    K.merge(box(0.03, 0.2, 0.02, mi=dark), S @ T(0, 0.06, 0.885))
    # console and stick
    K.merge(box(0.6, 0.24, 0.16, bev=0.03, mi=dark), S @ T(0, -0.72, 0.42, rx=0.5))
    for x in (-0.15, 0.15):
        K.merge(box(0.18, 0.012, 0.1, mi=lamp), S @ T(x, -0.79, 0.47, rx=0.5))
    K.merge(cyl(0.02, 0.02, 0.3, 8, mi=dark), S @ T(0, -0.35, 0.0))


def nav_lights(root, body, name):
    """aviation lights: red to port (+x), green to starboard (-x), white strobes top and tail. Separate objects so the game can blink them."""
    vs = [body.matrix_world @ v.co for v in body.data.vertices]
    if not vs:
        return
    L = max(v.y for v in vs) - min(v.y for v in vs)
    r = max(0.045, L * 0.0035)
    spots = [('NavRedLight', max(vs, key=lambda v: v.x), (1, 0, 0)), ('NavGreenLight', min(vs, key=lambda v: v.x), (-1, 0, 0)),
             ('StrobeLight', max(vs, key=lambda v: v.z), (0, 0, 1)), ('StrobeLight', max(vs, key=lambda v: v.y), (0, 1, 0))]
    cols = {'NavRedLight': (1.0, 0.06, 0.03), 'NavGreenLight': (0.05, 1.0, 0.25), 'StrobeLight': (1.0, 1.0, 1.0)}
    for i, (mn, v, d) in enumerate(spots):
        m = bpy.data.materials.get(mn) or mat(mn, cols[mn], 0.0, 0.3, emit=cols[mn], emit_str=40.0)
        sb = sphere(r, 12, 6)
        me = bpy.data.meshes.new(f'{name}Nav{i}'); sb.to_mesh(me); sb.free(); me.materials.append(m)
        o = bpy.data.objects.new(f'{name}Nav{i}', me); bpy.context.scene.collection.objects.link(o)
        o.location = v + Vector(d) * r * 0.6
        mw = o.matrix_world.copy(); o.parent = root; o.matrix_world = mw


def split_glass(root, j, name):
    """canopy glass becomes its own see-through object so the pilot shows."""
    gi = [i for i, sl in enumerate(j.material_slots) if sl.material and sl.material.name.startswith('Canopy')]
    if not gi:
        return
    bpy.ops.object.select_all(action='DESELECT'); j.select_set(True); bpy.context.view_layer.objects.active = j
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT')
    for i in gi:
        j.active_material_index = i; bpy.ops.object.material_slot_select()
    bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    g = [o for o in bpy.context.selected_objects if o != j][0]
    g.name = name + 'Glass'
    mw = g.matrix_world.copy(); g.parent = root; g.matrix_world = mw
    keep = [sl.material for sl in g.material_slots if sl.material and sl.material.name.startswith('Canopy')]
    g.data.materials.clear()
    for m in keep: g.data.materials.append(m)
    for poly in g.data.polygons: poly.material_index = 0


def common():
    M = lib.M()
    glass = M['glass']
    bsdf = glass.node_tree.nodes.get('Principled BSDF')
    if bsdf: bsdf.inputs['Alpha'].default_value = 0.32; bsdf.inputs['Roughness'].default_value = 0.04
    glass.surface_render_method = 'BLENDED' if hasattr(glass, 'surface_render_method') else None
    return dict(metal=M['metal'], gun=M['gun'], glass=glass, heat=heat_mat(), lamp=M['light'], red=M['redglow'],
                engine=M['engine'], green=mat('GreenGlow', (0.1, 1.0, 0.3), 0.0, 0.3, emit=(0.1, 1.0, 0.35), emit_str=10.0),
                window=mat('WindowLight', (1.0, 0.86, 0.62), 0.0, 0.4, emit=(1.0, 0.82, 0.55), emit_str=7.0),
                blueglow=mat('BlueGlow', (0.5, 0.75, 1.0), 0.0, 0.3, emit=(0.35, 0.65, 1.0), emit_str=9.0))


def canopy_frames(K, G, y0, y1, ribs, role, w=0.06, t=0.03):
    """frame bars over a glass hull: centre line, two side lines, cross ribs, sills."""
    per = G.perimeter((y0 + y1) / 2)
    ds = w / per / 2
    for sc in (0.25, 0.135, 0.365):
        K.merge(patch(G, y0, y1, sc - ds, sc + ds, off=0.0, thick=t, ch=t * 0.3, step=0.3), role=role)
    for yr in ribs:
        K.merge(patch(G, yr - w / 2, yr + w / 2, 0.02, 0.48, off=0.0, thick=t, ch=t * 0.3, step=0.3, sstep=0.12), role=role)
    for s0, s1 in ((0.0, 0.035), (0.465, 0.5)):
        K.merge(patch(G, y0, y1, s0, s1, off=0.0, thick=t * 1.4, ch=t * 0.3, step=0.3), role=role)


def gun_barrel(K, M, L, r, roles, rings=4, brake=True):
    """barrel pointing -y from M's origin: shroud, cooling rings, muzzle brake."""
    g, d = K.role(roles[0]), K.role(roles[1])
    K.merge(cyl(r * 1.8, r * 1.8, L * 0.35, 16, mi=d, axis='y'), M @ T(y=-L * 0.35))
    K.merge(cyl(r, r, L, 14, mi=g, axis='y'), M @ T(y=-L))
    for k in range(rings):
        K.merge(cyl(r * 1.45, r * 1.45, L * 0.03, 14, mi=d, axis='y'), M @ T(y=-L * (0.42 + k * 0.08)))
    if brake:
        K.merge(cyl(r * 1.6, r * 1.5, L * 0.12, 14, mi=g, axis='y'), M @ T(y=-L * 1.02))
        for k in range(3):
            K.merge(box(r * 3.4, L * 0.012, r * 0.6, mi=d), M @ T(y=-L * (0.94 + k * 0.03)))


# ======================================================================== Kestrel

def build_kestrel(name='Ship'):
    C = common()
    hull = mat('KestrelHull', (0.52, 0.5, 0.46), 0.45, 0.5)
    plate = mat('KestrelPlate', (0.44, 0.43, 0.4), 0.5, 0.48)
    plate2 = mat('KestrelPlateB', (0.36, 0.35, 0.33), 0.5, 0.5)
    rust = mat('KestrelRust', (0.46, 0.18, 0.07), 0.35, 0.6)
    under = mat('KestrelUnder', (0.06, 0.06, 0.065), 0.8, 0.55)
    decal_m = mat('KestrelDecal', (0.78, 0.74, 0.64), 0.0, 0.6)
    K = Kit([hull, plate, plate2, rust, under, C['metal'], C['gun'], C['glass'], C['heat'], C['lamp'], C['red'], C['green'], decal_m])
    rnd = random.Random(7)
    root = empty(name)
    RO = dict(hull=hull, dark=under, metal=C['metal'], heat=C['heat'])
    holes = []

    # --- fuselage
    F = Hull([(-11.2, 0.7, 0.5, 0.55, 2.85, 2.6, 3.0), (-10.3, 1.6, 1.05, 1.05, 2.9, 3.2, 4.5), (-8.0, 2.3, 1.4, 1.3, 2.95, 3.6, 5.5),
              (-3.0, 2.7, 1.62, 1.38, 3.0, 3.8, 6.0), (3.0, 2.8, 1.66, 1.42, 3.05, 3.8, 6.0), (7.6, 2.6, 1.52, 1.38, 3.05, 3.6, 6.0),
              (9.6, 2.25, 1.3, 1.25, 3.0, 3.4, 5.5)])
    K.merge(hull_mesh(F, rings=60, seg=72, mi=K.role(under), cap_mi=K.role(hull)))   # skin dark (shows in the seams), caps painted
    K.merge(patch(F, -11.2, -9.9, 0.0, 1.0, thick=0.1, step=0.3), role=hull)          # nose cone
    plates(K, F, -9.85, 9.5, 0.07, 0.43, 14, 6, [plate, plate, plate2, hull], gap=0.07, thick=0.1, skip=0.08, rnd=rnd, trench=[(0.25, 0.013)], holes=holes)
    plates(K, F, -9.85, 9.5, -0.07, 0.07, 16, 3, [plate, plate2, hull], gap=0.07, thick=0.1, skip=0.1, rnd=rnd, trench=[(0.0, 0.006)], holes=holes)
    plates(K, F, -9.85, 9.5, 0.43, 0.57, 16, 3, [plate, plate2, hull], gap=0.07, thick=0.1, skip=0.1, rnd=rnd, trench=[(0.5, 0.006)], holes=holes)
    plates(K, F, -9.85, 9.5, 0.57, 0.93, 11, 4, [plate2, hull], gap=0.06, thick=0.07, skip=0.05, rnd=rnd, holes=holes)
    # faded livery panels across the shoulders
    for y0, y1 in ((-3.6, -2.5), (-2.35, -1.6)):
        K.merge(patch(F, y0, y1, 0.09, 0.2, off=0.1, thick=0.03), role=rust)
        K.merge(patch(F, y0, y1, 0.3, 0.41, off=0.1, thick=0.03), role=rust)

    # --- offset cockpit pod and canopy
    CP = Hull([(-12.6, 0.3, 0.26, 0.3, 3.7, 2.4, 3.0), (-11.7, 0.85, 0.45, 0.6, 3.75, 2.8, 3.5), (-9.0, 1.05, 0.7, 0.72, 3.9, 3.0, 4.0),
               (-6.0, 0.9, 0.72, 0.62, 3.8, 3.0, 4.0), (-4.6, 0.5, 0.4, 0.4, 3.7, 3.0, 4.0)], x0=-1.6)
    K.merge(hull_mesh(CP, rings=40, seg=56), role=hull)
    plates(K, CP, -9.2, -4.8, 0.0, 1.0, 5, 9, [plate, hull], gap=0.05, thick=0.06, skip=0.0, rnd=rnd)
    CG = Hull([(-12.45, 0.25, 0.22, 0.05, 3.85, 2.3, 2.0), (-11.4, 0.72, 0.68, 0.05, 3.95, 2.5, 2.0), (-9.8, 0.84, 0.74, 0.05, 4.05, 2.8, 2.0),
               (-8.9, 0.62, 0.5, 0.05, 4.05, 3.0, 2.0)], x0=-1.6)
    K.merge(hull_mesh(CG, rings=24, seg=48), role=C['glass'])
    canopy_frames(K, CG, -12.35, -8.95, (-11.3, -10.1), role=under, w=0.07, t=0.035)
    PR = dict(suit=mat('KaelSuit', (0.16, 0.15, 0.13), 0.1, 0.8), seat=mat('SeatLeather', (0.12, 0.08, 0.06), 0.0, 0.7), dark=under, lamp=C['lamp'])
    pilot(K, T(-1.6, -10.25, 3.78), PR, s=1.0, helmet=(0.5, 0.52, 0.54))

    # --- nacelles, intakes, pylons, engines
    glows = []
    for sx, s in ((1, 'L'), (-1, 'R')):
        N = Hull([(-1.4, 0.95, 0.95, 0.95, 2.2, 2.3, 2.3), (0.0, 1.3, 1.25, 1.25, 2.2, 2.6, 2.6), (7.0, 1.38, 1.3, 1.3, 2.2, 2.8, 2.8),
                  (9.6, 1.22, 1.15, 1.15, 2.2, 2.6, 2.6)], x0=sx * 4.3)
        K.merge(hull_mesh(N, rings=40, seg=48, cap0=False), role=under)
        plates(K, N, -1.2, 9.4, 0.0, 1.0, 10, 9, [plate, plate2, hull], gap=0.06, thick=0.08, skip=0.12, rnd=rnd, holes=holes)
        # intake: lip, fan face, guide vanes
        K.merge(torus(0.9, 0.12, 40, 8, mi=0), T(sx * 4.3, -1.42, 2.2, rx=PI / 2), role=hull)
        K.merge(cyl(0.88, 0.88, 0.05, 32, mi=0, axis='y'), T(sx * 4.3, -0.9, 2.2), role=under)
        K.merge(cyl(0.22, 0.05, 0.5, 16, mi=0, axis='y'), T(sx * 4.3, -1.35, 2.2), role=C['metal'])
        for k in range(16):
            K.merge(box(0.05, 0.08, 0.66, z0=0.2), T(sx * 4.3, -0.98, 2.2) @ T(ry=k / 16 * 2 * PI) @ T(rz=0.35), role=C['metal'])
        for k in (-1, 1):
            K.merge(box(1.7, 0.06, 0.05), T(sx * 4.3, -1.3, 2.2 + k * 0.35), role=under)
        # pylon + upper strake to the fuselage
        K.merge(box(1.9, 6.6, 0.62, bev=0.1), T(sx * 3.4, 4.2, 2.55), role=plate)
        K.merge(wing(1.6, 7.5, 5.5, 1.6, 0.05, 0.05, side=sx, stations=3), T(sx * 2.6, 4.4, 3.65, ry=-sx * 0.25), role=hull)
        # engine nozzle
        g = engine(K, T(sx * 4.3, 9.45, 2.2), 0.95, 1.7, RO, petals=0, glow_mat=C['engine'], name=f'{name}Eng{s}Glow', parent=root)
        glows.append(g)
        # winglet + weapon pod + heavy cannon
        K.merge(wing(3.3, 3.6, 2.0, 1.0, 0.09, 0.07, side=sx, stations=4), T(sx * 2.4, -4.2, 3.35), role=plate)
        P = Hull([(-6.8, 0.16, 0.16, 0.16, 3.35, 2.4, 2.4), (-6.2, 0.4, 0.42, 0.4, 3.35, 2.6, 2.6), (-2.6, 0.46, 0.48, 0.46, 3.35, 2.8, 2.8),
                  (-1.6, 0.3, 0.3, 0.3, 3.35, 2.6, 2.6)], x0=sx * 6.0)
        K.merge(hull_mesh(P, rings=24, seg=32), role=under)
        plates(K, P, -6.4, -1.8, 0.0, 1.0, 5, 6, [plate, hull], gap=0.04, thick=0.05, skip=0.0, rnd=rnd)
        gun_barrel(K, T(sx * 6.0, -6.75, 3.35), 2.6, 0.085, (C['gun'], under))
        # pod tip light
        K.merge(sphere(0.07, 10, 5), T(sx * 6.5, -4.0, 3.35), role=C['green'] if sx > 0 else C['red'])

    # --- dorsal turret
    zt = 4.68
    K.merge(cyl(1.0, 1.05, 0.22, 40), T(0.6, -1.0, zt), role=under)
    K.merge(torus(0.98, 0.05, 40, 6), T(0.6, -1.0, zt + 0.22), role=C['metal'])
    K.merge(sphere(0.78, 32, 16, sz=0.62), T(0.6, -1.0, zt + 0.28), role=plate)
    K.merge(box(0.9, 0.5, 0.18, bev=0.05), T(0.6, -1.45, zt + 0.55), role=under)
    for b in (-0.2, 0.2):
        gun_barrel(K, T(0.6 + b, -1.65, zt + 0.55), 2.4, 0.07, (C['gun'], under), rings=3)
    # sensor dish, antennae, aft blister
    K.merge(cyl(0.12, 0.12, 0.4, 12), T(-1.3, 6.0, 4.55), role=C['metal'])
    K.merge(cyl(0.78, 0.12, 0.26, 32, cap=False), T(-1.3, 6.0, 4.95) @ T(rx=-0.4, ry=0.35), role=hull)
    K.merge(cyl(0.04, 0.01, 0.7, 8), T(-1.3, 6.0, 4.95) @ T(rx=-0.4, ry=0.35), role=C['metal'])
    for i, (x, y, h) in enumerate(((1.4, 6.6, 1.5), (1.05, 7.3, 1.9), (-0.4, 7.9, 1.2))):
        K.merge(cyl(0.035, 0.012, h, 6), T(x, y, 4.55), role=under)
        K.merge(cyl(0.07, 0.07, 0.08, 8), T(x, y, 4.6), role=C['metal'])
    K.merge(sphere(0.05, 8, 4), T(1.05, 7.3, 4.55 + 1.9), role=C['red'])
    # spine trench + open panels: kitbash
    scatter(K, F, holes[:], 2.2, 0.42, rnd, (under, C['metal']))
    # RCS quads at the corners
    for (y, s_) in ((-9.2, 0.08), (-9.2, 0.42), (8.6, 0.08), (8.6, 0.42), (-9.0, 0.0), (8.8, 0.5)):
        K.merge(kit.greeble_piece('rcs', 0.5, rnd, dark=K.role(under), metal=K.role(C['metal'])), F.matrix(y, s_, 0.1))
    # markings
    decal(K, F, 'KV-7', -7.2, 0.02, 0.42, decal_m, off=0.1)
    decal(K, F, 'KV-7', -7.2, 0.48, 0.42, decal_m, off=0.1, rot=PI)
    decal(K, F, '07', 5.0, 0.25, 0.7, decal_m, off=0.1, rot=-PI / 2)
    # tail lamp + rear bay frame and light (seen when the ramp drops)
    K.merge(box(3.0, 0.12, 0.16, bev=0.03), T(0, 9.64, 4.34), role=under)
    for x in (-1.42, 1.42):
        K.merge(box(0.14, 0.12, 2.75, bev=0.03), T(x, 9.64, 3.0), role=under)
    # cargo bay seen through the dropped ramp: dark bulkhead, ribs, three lamp strips
    K.merge(box(2.6, 0.01, 2.5), T(0, 9.605, 2.95), role=under)
    for x in (-0.9, -0.3, 0.3, 0.9):
        K.merge(box(0.08, 0.04, 2.3), T(x, 9.62, 2.95), role=C['metal'])
    for z in (4.0, 3.1, 2.2):
        K.merge(box(1.9, 0.02, 0.05), T(0, 9.64, z), role=C['lamp'])
    K.merge(kit.greeble_piece('pipes', 0.9, rnd, dark=K.role(under), metal=K.role(C['metal'])), T(-0.6, 9.61, 2.6, rx=-PI / 2, rz=PI / 2))
    K.merge(sphere(0.08, 10, 5), T(0, 9.7, 4.52), role=C['lamp'])
    # aft face: vents, a hatch, armour cheeks
    for (x, z, k) in ((-1.95, 3.6, 'vent'), (1.95, 3.6, 'vent'), (-1.95, 2.3, 'fins'), (1.95, 2.3, 'fins'), (0, 4.0, 'hatch')):
        if k == 'hatch':
            continue
        K.merge(kit.greeble_piece(k, 0.8, rnd, dark=K.role(under), metal=K.role(C['metal'])), T(x, 9.68, z, rx=-PI / 2))
    for x in (-1.95, 1.95):
        K.merge(box(1.0, 0.12, 2.9, bev=0.05), T(x, 9.62, 2.95), role=plate2)
    body = K.to_object(name + 'Hull')
    body.parent = root

    # --- landing gear (one object)
    G = Kit([under, C['metal'], C['gun'], plate])
    for (x, y, tall) in ((0.0, -8.3, 1.65), (3.0, 5.0, 1.62), (-3.0, 5.0, 1.62)):
        top = tall
        G.merge(box(0.9, 1.3, 0.12, bev=0.03), T(x, y, top - 0.05), role=under)                       # bay frame
        G.merge(box(0.08, 1.2, 0.8, bev=0.02), T(x + 0.5, y, top - 0.45, ry=0.25), role=plate)         # door
        G.merge(box(0.08, 1.2, 0.8, bev=0.02), T(x - 0.5, y, top - 0.45, ry=-0.25), role=plate)
        G.merge(cyl(0.17, 0.17, top * 0.55, 16, z0=top * 0.42), T(x, y), role=under)                   # oleo
        G.merge(cyl(0.1, 0.1, top * 0.5, 16, z0=0.18), T(x, y), role=C['metal'])                         # piston
        G.merge(box(0.08, 0.5, 0.06, bev=0.01), T(x, y - 0.18, top * 0.42, rx=0.9), role=under)           # torque links
        G.merge(box(0.08, 0.5, 0.06, bev=0.01), T(x, y - 0.18, top * 0.28, rx=-0.9), role=under)
        G.merge(box(1.05, 1.3, 0.14, bev=0.04, z0=0.0), T(x, y), role=under)                           # foot pad
        G.merge(box(0.7, 0.9, 0.08, bev=0.02, z0=0.14), T(x, y), role=C['metal'])
        G.merge(tube([Vector((x + 0.2, y + 0.1, top - 0.1)), Vector((x + 0.22, y + 0.12, top * 0.6)), Vector((x + 0.14, y + 0.05, 0.4))], 0.025, 6), role=C['gun'])
    gear = G.to_object(name + 'Gear')
    gear.parent = root
    root['gear'] = [gear.name]

    # --- rear ramp on its hinge
    hinge = empty(name + 'RampHinge', root, (0, 9.62, 1.65))
    Rk = Kit([plate, under, C['metal']])
    Rk.merge(box(2.6, 0.22, 2.6, bev=0.04, z0=0.0), T(0, 0.11, 0), role=plate)
    for k in range(6):
        Rk.merge(box(2.3, 0.06, 0.08), T(0, -0.02, 0.3 + k * 0.38), role=under)
    for x in (-1.0, 1.0):
        Rk.merge(cyl(0.07, 0.07, 0.4, 10, axis='x'), T(x - 0.2, 0.1, 0.05), role=C['metal'])
    ramp = Rk.to_object(name + 'Ramp')
    ramp.parent = hinge
    return root, [body], glows, ramp, gear


# ======================================================================== Lancer (Dominion interceptor)

def build_lancer(name='Lancer'):
    C = common()
    hull = mat('LancerHull', (0.1, 0.098, 0.105), 0.6, 0.42)
    plate = mat('LancerPlate', (0.17, 0.165, 0.175), 0.6, 0.44)
    under = mat('LancerUnder', (0.035, 0.035, 0.04), 0.7, 0.5)
    red = mat('LancerRed', (0.42, 0.035, 0.025), 0.2, 0.5)
    decal_m = mat('LancerDecal', (0.7, 0.68, 0.62), 0.0, 0.6)
    K = Kit([hull, plate, under, C['metal'], C['gun'], C['glass'], C['heat'], red, C['red'], decal_m])
    rnd = random.Random(21)
    root = empty(name)
    RO = dict(hull=hull, dark=under, metal=C['metal'], heat=C['heat'])
    holes = []
    F = Hull([(-5.8, 0.05, 0.05, 0.05, 0.0, 2.2, 2.2), (-4.8, 0.3, 0.26, 0.24, 0.02, 2.3, 2.6), (-3.0, 0.55, 0.46, 0.36, 0.06, 2.5, 3.0),
              (-0.5, 0.72, 0.58, 0.45, 0.08, 2.8, 3.4), (2.4, 0.9, 0.48, 0.42, 0.04, 3.4, 3.6), (4.0, 0.85, 0.4, 0.4, 0.0, 3.8, 3.8)])
    K.merge(hull_mesh(F, rings=56, seg=56), role=under)
    K.merge(patch(F, -5.8, -4.4, 0.0, 1.0, thick=0.03, step=0.2, sstep=0.08), role=hull)
    plates(K, F, -4.35, 3.95, 0.06, 0.44, 13, 4, [hull, plate], gap=0.03, thick=0.035, skip=0.06, rnd=rnd, trench=[(0.25, 0.012)], holes=holes)
    plates(K, F, -4.35, 3.95, -0.06, 0.06, 13, 2, [hull, plate], gap=0.03, thick=0.035, skip=0.05, rnd=rnd, holes=holes)
    plates(K, F, -4.35, 3.95, 0.44, 0.56, 13, 2, [hull, plate], gap=0.03, thick=0.035, skip=0.05, rnd=rnd, holes=holes)
    plates(K, F, -4.35, 3.95, 0.56, 0.94, 10, 3, [hull, plate], gap=0.03, thick=0.03, skip=0.04, rnd=rnd, holes=holes)
    # bubble canopy with a single bow frame
    CG = Hull([(-3.75, 0.08, 0.06, 0.05, 0.36, 2.2, 2.0), (-2.9, 0.3, 0.3, 0.05, 0.42, 2.2, 2.0), (-1.6, 0.36, 0.38, 0.05, 0.46, 2.2, 2.0),
               (-0.45, 0.22, 0.2, 0.05, 0.46, 2.2, 2.0)])
    K.merge(hull_mesh(CG, rings=28, seg=40), role=C['glass'])
    K.merge(patch(CG, -2.6, -2.52, 0.02, 0.48, thick=0.025, ch=0.006, step=0.1, sstep=0.05), role=under)
    pilot(K, T(0, -1.7, -0.05), dict(suit=mat('LegionFlightSuit', (0.05, 0.05, 0.055), 0.2, 0.6), seat=under, dark=under, lamp=C['red']), s=0.92, helmet=(0.06, 0.06, 0.065))
    for s0, s1 in ((0.0, 0.03), (0.47, 0.5)):
        K.merge(patch(CG, -3.6, -0.5, s0, s1, thick=0.03, ch=0.01, step=0.2), role=under)
    # dorsal spine behind the canopy
    SP = Hull([(-0.7, 0.18, 0.16, 0.1, 0.52, 3.0, 3.0), (1.5, 0.24, 0.16, 0.1, 0.5, 3.0, 3.0), (3.7, 0.2, 0.08, 0.1, 0.42, 3.0, 3.0)])
    K.merge(hull_mesh(SP, rings=16, seg=24), role=plate)
    # side intakes
    for sx in (1, -1):
        IN = Hull([(-1.7, 0.22, 0.24, 0.26, -0.06, 5.0, 5.0), (-0.6, 0.3, 0.3, 0.32, -0.08, 5.0, 5.0), (2.6, 0.28, 0.28, 0.3, -0.06, 5.0, 5.0)], x0=sx * 0.8)
        K.merge(hull_mesh(IN, rings=20, seg=32, cap0=False), role=hull)
        plates(K, IN, -1.5, 2.5, 0.0, 1.0, 6, 6, [hull, plate], gap=0.025, thick=0.025, skip=0.0, rnd=rnd)
        K.merge(box(0.4, 0.05, 0.46), T(sx * 0.8, -1.62, -0.06), role=under)
        for k in range(4):
            K.merge(box(0.4, 0.06, 0.018), T(sx * 0.8, -1.58, -0.24 + k * 0.12), role=C['metal'])
        K.merge(box(0.5, 0.07, 0.05, bev=0.01), T(sx * 0.8, -1.72, 0.2), role=plate)
    # wings: forward-swept, red outer panels, armoured tip blades with cannons
    for sx, s in ((1, 'L'), (-1, 'R')):
        W = T(sx * 0.7, 0.3, -0.05)
        K.merge(wing(4.6, 2.8, 1.1, -1.2, 0.075, 0.06, side=sx, stations=6, dihedral=-0.25, f1=0.78), W, role=hull)
        K.merge(wing(4.6, 2.8, 1.1, -1.2, 0.075, 0.06, side=sx, stations=3, dihedral=-0.25, f0=0.78), W, role=red)
        # wing root fairing + panel ribs on top
        K.merge(wing(1.4, 3.6, 2.6, -0.2, 0.08, 0.075, side=sx, stations=3), T(sx * 0.6, 0.6, 0.0), role=plate)
        for k in range(3):
            f = 0.2 + k * 0.2
            x = sx * (0.7 + 4.6 * f); c = 2.8 + (1.1 - 2.8) * f; yl = 0.3 - 1.4 + (-1.2) * f
            K.merge(box(0.04, c * 0.8, 0.02), T(x, yl + c * 0.5, -0.05 - 0.25 * f + 0.075 * c * 0.48), role=under)
        tx, tz = sx * 5.32, -0.3
        K.merge(box(0.12, 1.8, 1.05, bev=0.03), T(tx, -1.75, tz, ry=sx * 0.12), role=plate)
        K.merge(box(0.16, 1.2, 0.2, bev=0.03), T(tx, -1.9, tz + 0.15), role=under)
        gun_barrel(K, T(tx, -2.5, tz + 0.15), 1.9, 0.05, (C['gun'], under), rings=3)
        # missiles under the wing
        for mx in (2.1, 3.1):
            px = sx * mx
            K.merge(box(0.08, 0.9, 0.16, bev=0.02), T(px, -0.6, -0.27 - 0.05 * mx / 4.6), role=under)
            K.merge(cyl(0.075, 0.075, 1.2, 12, axis='y'), T(px, -1.1, -0.42), role=plate)
            K.merge(cyl(0.075, 0.005, 0.25, 12, axis='y'), T(px, -1.1, -0.42, rz=PI), role=red)
            for k in range(4):
                K.merge(box(0.22, 0.2, 0.01), T(px, 0.0, -0.42, ry=k * PI / 4), role=under)
        # canted twin fins + tailerons
        K.merge(wing(1.15, 1.7, 0.7, 0.9, 0.06, 0.05, side=1, stations=3), T(sx * 0.62, 2.5, 0.35, ry=-(PI / 2 - sx * 0.38)), role=plate)
        K.merge(wing(1.3, 1.2, 0.55, 0.55, 0.05, 0.05, side=sx, stations=3), T(sx * 0.9, 3.4, -0.08), role=hull)
        # engine with turkey feathers
        g = engine(K, T(sx * 0.46, 3.85, 0.0), 0.34, 0.95, RO, petals=12, glow_mat=C['red'], name=f'{name}Glow{s}', parent=root)
        # dominion glyph on the fin: a ring and three spikes
        Mf = T(sx * 0.62, 2.5, 0.35, ry=-(PI / 2 - sx * 0.38)) @ T(0.6, 0.9, 0.035 * sx)
        K.merge(torus(0.16, 0.025, 20, 4), Mf @ T(rz=0, s=(1, 1, 0.3)), role=red)
        for k in range(3):
            K.merge(box(0.04, 0.22, 0.02), Mf @ T(rz=k * 2 * PI / 3) @ T(y=0.22), role=red)
    # chin guns
    for b in (-0.22, 0.22):
        gun_barrel(K, T(b, -3.6, -0.3), 1.0, 0.04, (C['gun'], under), rings=2, brake=False)
    scatter(K, F, holes, 6.0, 0.22, rnd, (under, C['metal']))
    decal(K, F, 'D-114', 1.0, 0.03, 0.18, decal_m, off=0.035)
    decal(K, F, 'D-114', 1.0, 0.47, 0.18, decal_m, off=0.035, rot=PI)
    body = K.to_object(name + 'Hull'); body.parent = root
    return root, [body]


# ======================================================================== Wren (Concord fighter, the player's wingmen)

def build_wren(name='Wren'):
    C = common()
    hull = mat('WrenHull', (0.62, 0.62, 0.6), 0.35, 0.45)
    plate = mat('WrenPlate', (0.52, 0.52, 0.51), 0.4, 0.45)
    under = mat('WrenUnder', (0.06, 0.065, 0.07), 0.7, 0.5)
    blue = mat('WrenBlue', (0.06, 0.16, 0.42), 0.3, 0.45)
    decal_m = mat('WrenDecal', (0.05, 0.08, 0.2), 0.0, 0.6)
    K = Kit([hull, plate, under, C['metal'], C['gun'], C['glass'], C['heat'], blue, C['blueglow'], decal_m])
    rnd = random.Random(33)
    root = empty(name)
    RO = dict(hull=hull, dark=under, metal=C['metal'], heat=C['heat'])
    holes = []
    F = Hull([(-6.0, 0.05, 0.05, 0.05, 0.0, 2.2, 2.2), (-4.6, 0.34, 0.28, 0.25, 0.02, 2.4, 2.6), (-2.2, 0.6, 0.5, 0.4, 0.06, 2.6, 3.0),
              (1.0, 0.78, 0.55, 0.48, 0.06, 3.0, 3.4), (3.8, 0.72, 0.46, 0.45, 0.04, 3.0, 3.0), (4.6, 0.6, 0.42, 0.42, 0.0, 2.8, 2.8)])
    K.merge(hull_mesh(F, rings=56, seg=56), role=under)
    K.merge(patch(F, -6.0, -4.6, 0.0, 1.0, thick=0.03, step=0.2, sstep=0.08), role=blue)
    plates(K, F, -4.55, 4.5, 0.06, 0.44, 13, 4, [hull, hull, plate], gap=0.03, thick=0.035, skip=0.05, rnd=rnd, trench=[(0.25, 0.01)], holes=holes)
    plates(K, F, -4.55, 4.5, -0.06, 0.06, 13, 2, [hull, plate], gap=0.03, thick=0.035, skip=0.04, rnd=rnd, holes=holes)
    plates(K, F, -4.55, 4.5, 0.44, 0.56, 13, 2, [hull, plate], gap=0.03, thick=0.035, skip=0.04, rnd=rnd, holes=holes)
    plates(K, F, -4.55, 4.5, 0.56, 0.94, 10, 3, [plate, hull], gap=0.03, thick=0.03, skip=0.03, rnd=rnd, holes=holes)
    K.merge(patch(F, -3.9, -3.5, 0.0, 1.0, off=0.035, thick=0.02, step=0.2, sstep=0.08), role=blue)   # nose band
    CG = Hull([(-3.7, 0.08, 0.06, 0.05, 0.38, 2.2, 2.0), (-2.7, 0.32, 0.34, 0.05, 0.44, 2.2, 2.0), (-1.2, 0.36, 0.38, 0.05, 0.48, 2.2, 2.0),
               (0.0, 0.2, 0.2, 0.05, 0.48, 2.2, 2.0)])
    K.merge(hull_mesh(CG, rings=28, seg=40), role=C['glass'])
    K.merge(patch(CG, -2.3, -2.22, 0.02, 0.48, thick=0.025, ch=0.006, step=0.1, sstep=0.05), role=under)
    pilot(K, T(0, -1.3, 0.0), dict(suit=mat('ConcordSuit', (0.55, 0.36, 0.12), 0.0, 0.7), seat=under, dark=under, lamp=C['blueglow']), s=0.95, helmet=(0.75, 0.76, 0.78))
    for s0, s1 in ((0.0, 0.03), (0.47, 0.5)):
        K.merge(patch(CG, -3.6, -0.05, s0, s1, thick=0.03, ch=0.01, step=0.2), role=under)
    SP = Hull([(-0.1, 0.18, 0.18, 0.1, 0.52, 3.0, 3.0), (2.6, 0.22, 0.14, 0.1, 0.5, 3.0, 3.0), (4.4, 0.16, 0.06, 0.1, 0.42, 3.0, 3.0)])
    K.merge(hull_mesh(SP, rings=16, seg=24), role=plate)
    for sx, s in ((1, 'L'), (-1, 'R')):
        # cranked delta wing, blue outer panel
        W = T(sx * 0.55, 1.6, -0.08)
        K.merge(wing(4.0, 4.6, 0.9, 3.2, 0.05, 0.045, side=sx, stations=6, dihedral=0.15, f1=0.72), W, role=hull)
        K.merge(wing(4.0, 4.6, 0.9, 3.2, 0.05, 0.045, side=sx, stations=3, dihedral=0.15, f0=0.72), W, role=blue)
        K.merge(wing(1.0, 0.9, 0.4, 0.5, 0.05, 0.05, side=sx, stations=3), T(sx * 0.5, -2.4, 0.05), role=hull)   # canard
        # wingtip cannon pod
        P = Hull([(1.6, 0.06, 0.06, 0.06, 0.0, 2.2, 2.2), (2.0, 0.14, 0.14, 0.14, 0.0, 2.4, 2.4), (3.4, 0.14, 0.14, 0.14, 0.0, 2.4, 2.4),
                  (3.7, 0.09, 0.09, 0.09, 0.0, 2.2, 2.2)], x0=sx * 4.58)
        Mtip = T(0, 0, 0.07)
        K.merge(hull_mesh(P, rings=14, seg=20), Mtip, role=plate)
        gun_barrel(K, T(sx * 4.58, 1.7, 0.07), 2.0, 0.035, (C['gun'], under), rings=2)
        K.merge(sphere(0.04, 8, 4), T(sx * 4.58, 3.75, 0.07), role=C['blueglow'])
        # side engines
        engine(K, T(sx * 0.66, 4.0, 0.22), 0.17, 0.5, RO, petals=0, glow_mat=C['blueglow'], name=f'{name}Glow{s}', parent=root)
        K.merge(cyl(0.2, 0.2, 2.2, 20, axis='y'), T(sx * 0.66, 1.9, 0.22), role=plate)
    # main engine
    engine(K, T(0, 4.5, 0.02), 0.44, 1.0, RO, petals=14, glow_mat=C['blueglow'], name=f'{name}GlowC', parent=root)
    # single fin with a blue band
    Mfin = T(0, 2.9, 0.42, ry=-PI / 2)
    K.merge(wing(1.5, 2.0, 0.8, 1.3, 0.06, 0.05, side=1, stations=4, f1=0.7), Mfin, role=plate)
    K.merge(wing(1.5, 2.0, 0.8, 1.3, 0.06, 0.05, side=1, stations=3, f0=0.7), Mfin, role=blue)
    scatter(K, F, holes, 6.0, 0.2, rnd, (under, C['metal']))
    decal(K, F, 'C-27', 0.6, 0.03, 0.2, decal_m, off=0.035)
    decal(K, F, 'C-27', 0.6, 0.47, 0.2, decal_m, off=0.035, rot=PI)
    body = K.to_object(name + 'Hull'); body.parent = root
    return root, [body]


# ======================================================================== Requiem (battlecruiser)

def build_requiem(name='Requiem'):
    """~600 m long; units are metres / 10 (x10 in game). Keeps the anchors the game uses:
    Projector0..3 (shield domes), Reactor (hangar core), hangar under the keel at y=2, turrets at (+-2.2, -16+4.2k)."""
    C = common()
    hull = mat('RequiemHull', (0.2, 0.2, 0.205), 0.55, 0.5)
    plate = mat('RequiemPlate', (0.27, 0.265, 0.265), 0.55, 0.5)
    plate2 = mat('RequiemPlateB', (0.16, 0.155, 0.16), 0.55, 0.5)
    under = mat('RequiemUnder', (0.035, 0.035, 0.04), 0.65, 0.55)
    decal_m = mat('RequiemDecal', (0.5, 0.48, 0.45), 0.0, 0.6)
    K = Kit([hull, plate, plate2, under, C['metal'], C['gun'], C['heat'], C['window'], C['red'], C['lamp'], decal_m])
    rnd = random.Random(99)
    root = empty(name)
    RO = dict(hull=hull, dark=under, metal=C['metal'], heat=C['heat'])
    holes = []
    PL = [plate, plate, plate2, hull]

    # keel
    KE = Hull([(-21.0, 3.2, 2.3, 2.2, 0.0, 5.0, 5.0), (-14.0, 3.6, 2.6, 2.4, 0.0, 5.0, 5.0), (18.0, 3.4, 2.6, 2.4, 0.0, 5.0, 5.0), (26.0, 3.0, 2.4, 2.2, 0.0, 5.0, 5.0)])
    K.merge(hull_mesh(KE, rings=90, seg=80, cluster=0.2, mi=K.role(under), cap_mi=K.role(hull)))
    plates(K, KE, -20.5, 25.5, 0.06, 0.44, 22, 6, PL, gap=0.09, thick=0.16, skip=0.12, rnd=rnd, trench=[(0.25, 0.012), (0.12, 0.006), (0.38, 0.006)], holes=holes)
    plates(K, KE, -20.5, 25.5, 0.56, 0.94, 18, 5, PL, gap=0.09, thick=0.14, skip=0.1, rnd=rnd, trench=[(0.75, 0.015)], holes=holes)
    for sc in (0.0, 0.5):
        plates(K, KE, -20.5, 25.5, sc - 0.06, sc + 0.06, 22, 2, PL, gap=0.09, thick=0.16, skip=0.08, rnd=rnd, trench=[(sc, 0.008)], holes=holes)
    # hammerhead prow
    PR = Hull([(-31.2, 2.4, 0.9, 0.9, 0.2, 3.0, 3.0), (-30.0, 7.5, 1.4, 1.2, 0.3, 5.5, 5.5), (-28.5, 9.3, 1.6, 1.4, 0.3, 6.0, 6.0),
               (-24.5, 9.6, 1.9, 1.6, 0.4, 6.0, 6.0), (-22.0, 6.5, 2.1, 1.8, 0.3, 5.0, 5.0), (-19.0, 3.5, 2.2, 2.0, 0.2, 5.0, 5.0)])
    K.merge(hull_mesh(PR, rings=60, seg=96, cluster=0.3, mi=K.role(under), cap_mi=K.role(hull)))
    plates(K, PR, -30.8, -19.3, 0.04, 0.46, 9, 10, PL, gap=0.09, thick=0.15, skip=0.12, rnd=rnd, trench=[(0.25, 0.006)], holes=holes)
    plates(K, PR, -30.8, -19.3, 0.54, 0.96, 7, 8, PL, gap=0.09, thick=0.12, skip=0.1, rnd=rnd, holes=holes)
    for sc in (0.0, 0.5):
        plates(K, PR, -30.8, -19.3, sc - 0.04, sc + 0.04, 9, 1, PL, gap=0.09, thick=0.15, skip=0.05, rnd=rnd, holes=holes)
    K.merge(patch(PR, -31.2, -30.85, 0.0, 1.0, thick=0.15, step=0.6, sstep=0.6), role=hull)
    # prow superstructure
    PT = Hull([(-30.0, 1.6, 0.6, 0.3, 1.9, 3.0, 3.0), (-26.0, 2.6, 0.8, 0.3, 2.2, 4.0, 4.0), (-22.0, 2.8, 0.8, 0.3, 2.4, 4.0, 4.0), (-20.0, 2.0, 0.5, 0.3, 2.3, 3.0, 3.0)])
    K.merge(hull_mesh(PT, rings=30, seg=48), role=plate)
    plates(K, PT, -29.8, -20.2, 0.04, 0.46, 5, 4, PL, gap=0.07, thick=0.1, skip=0.1, rnd=rnd, holes=holes)
    # flank sponsons
    for sx in (1, -1):
        FL = Hull([(-16.0, 1.1, 1.0, 1.0, -0.4, 4.0, 4.0, sx * 4.5), (-12.0, 1.6, 1.4, 1.4, -0.4, 5.0, 5.0, sx * 4.6), (8.0, 1.7, 1.6, 1.7, -0.5, 5.0, 5.0, sx * 4.9),
                   (17.0, 1.9, 1.8, 1.9, -0.6, 5.0, 5.0, sx * 5.4), (20.8, 1.5, 1.4, 1.5, -0.6, 4.0, 4.0, sx * 5.5)])
        K.merge(hull_mesh(FL, rings=50, seg=48, cluster=0.2, mi=K.role(under), cap_mi=K.role(hull)))
        plates(K, FL, -15.6, 20.2, 0.0, 1.0, 16, 6, PL, gap=0.08, thick=0.12, skip=0.14, rnd=rnd, trench=[((0.0 if sx > 0 else 0.5), 0.02)], holes=holes)
        # window rows along the outboard face
        sw = 0.0 if sx > 0 else 0.5
        for k, ds in enumerate((-0.07, -0.035, 0.035, 0.07)):
            windows(K, FL, -14.5, 19.0, sw + ds, C['window'], rnd, size=0.09, gap=0.08, off=0.12, prob=0.55, rows=1)
        # radiator fin banks between sponson and keel
        for yy in (-6.0, 4.0, 13.0):
            for k in range(14):
                K.merge(box(0.9, 0.05, 0.9, bev=0.01), T(sx * 3.75, yy + k * 0.22, 0.4), role=C['metal'])
            K.merge(box(1.1, 3.2, 0.12), T(sx * 3.75, yy + 1.45, -0.1), role=under)
        # sponson cannons
        for yy in (-12.0, 0.0, 10.0):
            K.merge(cyl(0.6, 0.7, 0.3, 24), T(sx * 4.6, yy, 1.18), role=under)
            K.merge(box(0.9, 1.3, 0.45, bev=0.08), T(sx * 4.6, yy, 1.6), role=plate)
            for b in (-0.2, 0.2):
                gun_barrel(K, T(sx * 4.6 + b, yy - 0.6, 1.65), 2.0, 0.06, (C['gun'], under), rings=2)
    # keel windows (several decks)
    for sc in (0.0, 0.5):
        for ds in (-0.05, -0.025, 0.025, 0.05):
            windows(K, KE, -19.5, 25.0, sc + ds, C['window'], rnd, size=0.09, gap=0.08, off=0.16, prob=0.45)
    for sc in (0.0, 0.5):
        for ds in (-0.025, 0.0, 0.025):
            windows(K, PR, -29.5, -20.0, sc + ds, C['window'], rnd, size=0.09, gap=0.08, off=0.15, prob=0.5)
    # dorsal terraces
    TE = Hull([(-17.0, 0.6, 0.2, 0.3, 2.6, 3.0, 3.0), (-12.0, 1.4, 0.5, 0.3, 2.7, 3.5, 3.0), (0.0, 1.7, 1.0, 0.3, 2.8, 4.0, 3.0), (9.0, 1.75, 1.6, 0.3, 2.8, 4.5, 3.0), (12.5, 1.5, 1.6, 0.3, 2.8, 4.5, 3.0)])
    T2 = Hull([(-6.0, 0.4, 0.2, 0.3, 3.4, 3.0, 3.0), (0.0, 1.0, 0.5, 0.3, 3.6, 4.0, 3.0), (9.0, 1.2, 1.4, 0.3, 4.0, 4.5, 3.0), (12.0, 1.0, 1.4, 0.3, 4.0, 4.0, 3.0)])
    K.merge(hull_mesh(T2, rings=30, seg=40, mi=K.role(plate), cap_mi=K.role(plate)))
    plates(K, T2, -5.6, 11.8, 0.04, 0.46, 8, 3, PL, gap=0.06, thick=0.07, skip=0.12, rnd=rnd, holes=holes)
    for sc in (0.03, 0.47):
        windows(K, T2, -3.0, 11.0, sc, C['window'], rnd, size=0.08, gap=0.07, off=0.0, prob=0.6)
    K.merge(hull_mesh(TE, rings=40, seg=48), role=plate)
    plates(K, TE, -16.6, 12.3, 0.04, 0.46, 14, 4, PL, gap=0.07, thick=0.08, skip=0.15, rnd=rnd, holes=holes)
    for sc in (0.02, 0.48):
        windows(K, TE, -13.0, 12.0, sc, C['window'], rnd, size=0.08, gap=0.07, off=0.0, prob=0.6, rows=2)
    # command tower + bridge
    TN = Hull([(11.6, 0.9, 3.6, 0.5, 4.6, 4.0, 3.0), (13.5, 1.3, 3.8, 0.5, 4.7, 4.5, 3.0), (17.2, 1.4, 3.6, 0.5, 4.6, 4.5, 3.0), (18.6, 1.0, 3.0, 0.5, 4.4, 4.0, 3.0)])
    K.merge(hull_mesh(TN, rings=24, seg=48), role=hull)
    plates(K, TN, 12.0, 18.3, 0.0, 1.0, 6, 8, PL, gap=0.07, thick=0.1, skip=0.1, rnd=rnd, holes=holes)
    BR = Hull([(10.0, 1.0, 0.45, 0.45, 8.4, 3.0, 3.0), (11.4, 3.2, 0.8, 0.7, 8.5, 5.0, 5.0), (15.5, 4.2, 0.9, 0.75, 8.5, 6.0, 6.0), (17.6, 2.4, 0.7, 0.6, 8.4, 4.0, 4.0)])
    K.merge(hull_mesh(BR, rings=30, seg=64), role=under)
    plates(K, BR, 10.6, 16.8, 0.05, 0.45, 5, 6, PL, gap=0.06, thick=0.09, skip=0.06, rnd=rnd, holes=holes)
    plates(K, BR, 10.6, 16.8, 0.55, 0.95, 4, 4, PL, gap=0.06, thick=0.09, skip=0.06, rnd=rnd, holes=holes)
    for ds in (-0.012, 0.012):
        windows(K, BR, 10.7, 16.6, 0.0 + ds, C['window'], rnd, size=0.08, gap=0.06, off=0.0, prob=0.85)
        windows(K, BR, 10.7, 16.6, 0.5 + ds, C['window'], rnd, size=0.08, gap=0.06, off=0.0, prob=0.85)
    for side in (1, -1):
        for k in range(9):
            f = k / 8
            K.merge(box(0.2, 0.05, 0.22), T(side * (0.5 + f * 2.6), 10.25 + f * 1.25, 8.55, rz=side * 0.45), role=C['window'])
    # masts and dishes on the tower
    for (x, y, h) in ((0.0, 15.0, 3.2), (0.9, 16.0, 2.2), (-0.9, 16.2, 2.6)):
        K.merge(cyl(0.08, 0.03, h, 8), T(x, y, 9.3), role=C['metal'])
        for k in range(3):
            K.merge(box(0.6 - k * 0.15, 0.04, 0.04), T(x, y, 9.7 + k * h * 0.25), role=C['metal'])
        K.merge(sphere(0.07, 8, 4), T(x, y, 9.3 + h), role=C['red'])
    K.merge(cyl(1.0, 0.2, 0.3, 32, cap=False), T(2.6, 14.5, 9.5, rx=-0.5), role=hull)
    K.merge(cyl(1.0, 0.2, 0.3, 32, cap=False), T(-2.6, 14.5, 9.5, rx=-0.5, rz=0.4), role=hull)
    # ventral fin under the forward keel
    K.merge(wing(2.6, 11.0, 6.0, 4.5, 0.05, 0.05, side=1, stations=4), T(0, -12.0, -2.2, ry=PI / 2), role=plate)
    K.merge(wing(2.6, 11.0, 6.0, 4.5, 0.05, 0.05, side=1, stations=2, f0=0.9), T(0, -12.0, -2.2, ry=PI / 2), role=hull)
    # engine block + six main engines + four auxiliaries
    EB = Hull([(17.5, 3.4, 2.6, 2.4, 0.0, 6.0, 6.0), (24.0, 4.6, 3.4, 3.2, 0.0, 6.0, 6.0), (26.3, 4.5, 3.3, 3.1, 0.0, 6.0, 6.0)])
    K.merge(hull_mesh(EB, rings=24, seg=80, mi=K.role(under), cap_mi=K.role(hull)))
    plates(K, EB, 17.8, 26.1, 0.0, 1.0, 6, 16, PL, gap=0.09, thick=0.15, skip=0.12, rnd=rnd, holes=holes)
    glows = []
    for k in range(6):
        a = k / 6 * 2 * PI + PI / 6
        x, z = math.cos(a) * 3.0, math.sin(a) * 2.2
        glows.append(engine(K, T(x, 26.2, z), 1.3, 2.4, RO, petals=0, glow_mat=C['engine'], name=f'{name}Eng{k}Glow', parent=root))
    for (x, z) in ((0, 0), (0, 2.6), (0, -2.6)):
        glows.append(engine(K, T(x, 26.2, z), 0.6, 1.4, RO, petals=0, glow_mat=C['engine'], name=f'{name}EngA{len(glows)}Glow', parent=root))
    # dorsal turrets (decor; the game adds live ones at the same spots)
    for k in range(8):
        for sx in (1, -1):
            x, y, z = sx * 2.2, -16 + k * 4.2, 2.6
            K.merge(cyl(0.48, 0.58, 0.22, 24), T(x, y, z), role=under)
            K.merge(box(0.8, 1.0, 0.36, bev=0.08), T(x, y + 0.05, z + 0.38), role=plate)
            K.merge(box(0.6, 0.4, 0.2, bev=0.05), T(x, y - 0.4, z + 0.42), role=under)
            for b in (-0.14, 0.14):
                gun_barrel(K, T(x + b, y - 0.55, z + 0.44), 1.3, 0.045, (C['gun'], under), rings=2)
    # hangar mouth under the keel
    K.merge(box(4.6, 6.6, 0.3, bev=0.06), T(0, 2.0, -2.48), role=under)
    for k in range(9):
        K.merge(box(4.4, 0.08, 0.16), T(0, -1.0 + k * 0.75, -2.62), role=C['metal'])
    for x in (-2.15, 2.15):
        for k in range(10):
            K.merge(box(0.12, 0.3, 0.06), T(x, -0.9 + k * 0.65, -2.66), role=(C['lamp'] if k % 2 == 0 else under))
    # running lights
    for k in range(12):
        K.merge(sphere(0.12, 10, 5), T((k % 2 * 2 - 1) * 3.4, -18 + k * 3.6, 2.5), role=C['red'])
    for (x, y, z) in ((9.6, -26.5, 0.3), (-9.6, -26.5, 0.3), (0, 26.0, 3.5)):
        K.merge(sphere(0.18, 10, 5), T(x, y, z), role=C['red'])
    # kitbash everywhere the plating is open, in three sizes
    scatter(K, KE, [h for h in holes], 0.9, 0.9, rnd, (under, C['metal']), max_n=900)
    scatter(K, KE, [h for h in holes], 2.4, 0.4, rnd, (under, C['metal']), max_n=1800)
    # markings
    decal(K, KE, 'RQ-01', -10.0, 0.02, 1.2, decal_m, off=0.16)
    decal(K, KE, 'RQ-01', -10.0, 0.48, 1.2, decal_m, off=0.16, rot=PI)
    body = K.to_object(name + 'Hull'); body.parent = root
    # hangar glow (its own object; the reactor sits behind it)
    hk = Kit([C['lamp']])
    hk.merge(box(3.9, 5.9, 0.08), T(0, 2.0, -2.66), role=0)
    hang = hk.to_object(name + 'Hangar'); hang.parent = root
    # shield projector domes (game objectives)
    projs = []
    Mglow = lib.M()['glow']
    for i, (x, y) in enumerate(((-6.5, -26.0), (6.5, -26.0), (-4.6, 8.0), (4.6, 8.0))):
        p = empty(f'Projector{i}', root, (x, y, 2.4 if i < 2 else 2.0))
        pk = Kit([under, C['metal'], Mglow])
        pk.merge(cyl(1.15, 1.35, 0.45, 32, z0=-0.45), role=0)
        pk.merge(torus(1.05, 0.08, 40, 6), T(z=0.02), role=1)
        for k in range(8):
            pk.merge(box(0.18, 0.4, 0.7, bev=0.03), T(rz=k * PI / 4) @ T(y=1.05, z=0.05), role=0)
        dome = pk.to_object(f'Projector{i}Base'); dome.parent = p; dome.location = (0, 0, 0)
        dk = Kit([Mglow])
        dk.merge(sphere(0.9, 32, 16, sz=0.7), role=0)
        d = dk.to_object(f'Projector{i}Dome'); d.parent = p
        projs.append(p)
    reactor = empty('Reactor', root, (0, 2, -2.2))
    rk = Kit([C['engine']]); rk.merge(sphere(0.8, 24, 12), role=0)
    rc = rk.to_object('ReactorCore'); rc.parent = reactor
    return root, [body], glows, projs


# ======================================================================== Sentinel (Concord frigate)

def build_sentinel(name='Sentinel'):
    C = common()
    hull = mat('SentinelHull', (0.7, 0.7, 0.69), 0.35, 0.42)
    plate = mat('SentinelPlate', (0.6, 0.6, 0.6), 0.35, 0.44)
    blue = mat('SentinelBlue', (0.07, 0.17, 0.42), 0.3, 0.45)
    under = mat('SentinelUnder', (0.07, 0.075, 0.08), 0.6, 0.5)
    decal_m = mat('SentinelDecal', (0.05, 0.08, 0.22), 0.0, 0.6)
    K = Kit([hull, plate, blue, under, C['metal'], C['gun'], C['heat'], C['window'], C['red'], C['lamp'], decal_m, C['blueglow']])
    rnd = random.Random(55)
    root = empty(name)
    RO = dict(hull=hull, dark=under, metal=C['metal'], heat=C['heat'])
    holes = []
    PL = [hull, hull, plate]
    H = Hull([(-13.2, 0.12, 0.12, 0.16, 0.0, 2.4, 2.4), (-10.5, 1.2, 0.6, 0.7, 0.05, 3.0, 3.4), (-5.0, 2.4, 1.05, 1.1, 0.12, 3.2, 4.0),
              (3.0, 3.0, 1.3, 1.3, 0.18, 3.5, 4.5), (8.0, 3.0, 1.35, 1.3, 0.2, 3.6, 4.5), (10.6, 2.6, 1.2, 1.15, 0.15, 3.5, 4.5)])
    K.merge(hull_mesh(H, rings=64, seg=80, mi=K.role(under), cap_mi=K.role(hull)))
    K.merge(patch(H, -13.2, -11.6, 0.0, 1.0, thick=0.1, step=0.3), role=blue)
    plates(K, H, -11.5, 10.4, 0.05, 0.45, 13, 5, PL, gap=0.06, thick=0.1, skip=0.08, rnd=rnd, trench=[(0.25, 0.008), (0.15, 0.004), (0.35, 0.004)], holes=holes)
    plates(K, H, -11.5, 10.4, 0.55, 0.95, 10, 4, PL, gap=0.06, thick=0.1, skip=0.06, rnd=rnd, holes=holes)
    for sc in (0.0, 0.5):
        plates(K, H, -11.5, 10.4, sc - 0.05, sc + 0.05, 13, 2, PL, gap=0.06, thick=0.1, skip=0.06, rnd=rnd, holes=holes)
    # Concord blue bands
    for yb in (-9.2, -8.6):
        K.merge(patch(H, yb, yb + 0.35, 0.0, 1.0, off=0.1, thick=0.03, step=0.4, sstep=0.3), role=blue)
    for sc in (0.17, 0.33):
        K.merge(patch(H, -11.0, 6.0, sc - 0.012, sc + 0.012, off=0.1, thick=0.03, step=0.5), role=blue)
    for sc in (0.0, 0.5):
        for ds in (-0.04, -0.02, 0.02, 0.04):
            windows(K, H, -10.0, 9.5, sc + ds, C['window'], rnd, size=0.08, gap=0.07, off=0.1, prob=0.55)
    # bow blades
    for sx in (1, -1):
        K.merge(wing(2.6, 6.0, 1.6, 4.2, 0.05, 0.05, side=sx, stations=4), T(sx * 2.4, -2.5, 0.0), role=hull)
        K.merge(wing(2.6, 6.0, 1.6, 4.2, 0.05, 0.05, side=sx, stations=2, f0=0.85), T(sx * 2.4, -2.5, 0.0), role=blue)
        K.merge(sphere(0.06, 8, 4), T(sx * 5.0, 1.4, 0.02), role=C['red'] if sx < 0 else C['lamp'])
    # engine sponsons on pylons
    glows = []
    for sx, s in ((1, 'L'), (-1, 'R')):
        N = Hull([(-1.0, 0.5, 0.5, 0.5, -0.7, 2.4, 2.4), (1.0, 0.95, 0.95, 0.95, -0.7, 2.6, 2.6), (9.5, 1.05, 1.05, 1.05, -0.7, 2.8, 2.8), (11.0, 0.95, 0.95, 0.95, -0.7, 2.6, 2.6)], x0=sx * 4.1)
        K.merge(hull_mesh(N, rings=40, seg=48, mi=K.role(under), cap_mi=K.role(hull)))
        plates(K, N, -0.8, 10.8, 0.0, 1.0, 7, 6, PL + [blue], gap=0.06, thick=0.08, skip=0.1, rnd=rnd, holes=holes)
        g = engine(K, T(sx * 4.1, 10.9, -0.7), 0.78, 1.4, RO, petals=0, glow_mat=C['blueglow'], name=f'{name}Eng{s}Glow', parent=root)
        glows.append(g)
        windows(K, N, 1.0, 9.0, 0.0 if sx > 0 else 0.5, C['window'], rnd, size=0.07, gap=0.06, off=0.08, prob=0.5)
    for x in (-1.3, 1.3):
        glows.append(engine(K, T(x, 10.5, 0.2), 0.85, 1.5, RO, petals=0, glow_mat=C['blueglow'], name=f'{name}EngC{0 if x < 0 else 1}Glow', parent=root))
    # dorsal tower and bridge
    TW = Hull([(1.0, 0.4, 0.6, 0.3, 1.5, 3.0, 3.0), (3.5, 0.9, 1.4, 0.3, 1.6, 4.0, 3.0), (7.0, 1.0, 1.6, 0.3, 1.7, 4.0, 3.0), (8.6, 0.7, 1.3, 0.3, 1.6, 3.5, 3.0)])
    K.merge(hull_mesh(TW, rings=24, seg=48), role=hull)
    plates(K, TW, 1.2, 8.4, 0.0, 1.0, 5, 6, PL, gap=0.05, thick=0.07, skip=0.1, rnd=rnd, holes=holes)
    BR = Hull([(3.0, 0.5, 0.25, 0.25, 3.35, 3.0, 3.0), (4.0, 1.6, 0.38, 0.32, 3.4, 4.5, 4.5), (6.8, 1.8, 0.4, 0.34, 3.4, 4.5, 4.5), (7.8, 1.2, 0.32, 0.28, 3.35, 3.5, 3.5)])
    K.merge(hull_mesh(BR, rings=24, seg=48), role=plate)
    for ds in (-0.01, 0.01):
        windows(K, BR, 3.4, 7.4, 0.0 + ds, C['window'], rnd, size=0.07, gap=0.05, off=0.0, prob=0.9)
        windows(K, BR, 3.4, 7.4, 0.5 + ds, C['window'], rnd, size=0.07, gap=0.05, off=0.0, prob=0.9)
    for side in (1, -1):
        for k in range(6):
            f = k / 5
            K.merge(box(0.16, 0.05, 0.15), T(side * (0.25 + f * 1.25), 3.2 + f * 0.75, 3.42, rz=side * 0.5), role=C['window'])
    for (x, y, h) in ((0.0, 6.8, 1.6), (0.5, 7.2, 1.0)):
        K.merge(cyl(0.05, 0.02, h, 8), T(x, y, 3.7), role=C['metal'])
        K.merge(sphere(0.05, 8, 4), T(x, y, 3.7 + h), role=C['red'])
    # twin dorsal turrets
    for (x, y) in ((0, -7.0), (0, -3.2), (1.5, 0.0), (-1.5, 0.0)):
        z = H.pt(y, 0.25).z + 0.08
        K.merge(cyl(0.45, 0.55, 0.2, 24), T(x, y, z - 0.1), role=under)
        K.merge(box(0.75, 0.95, 0.32, bev=0.07), T(x, y, z + 0.26), role=plate)
        for b in (-0.13, 0.13):
            gun_barrel(K, T(x + b, y - 0.5, z + 0.28), 1.3, 0.045, (C['gun'], under), rings=2)
    scatter(K, H, holes, 2.0, 0.4, rnd, (under, C['metal']), max_n=1400)
    decal(K, H, 'CFS SENTINEL', -6.0, 0.02, 0.5, decal_m, off=0.1)
    decal(K, H, 'CFS SENTINEL', -6.0, 0.48, 0.5, decal_m, off=0.1, rot=PI)
    body = K.to_object(name + 'Hull'); body.parent = root
    return root, [body], glows


# ======================================================================== finishing

KIND_SKIP = ('Glow', 'Light', 'Canopy', 'Glass', 'Engine', 'Window')
KIND_BARE = ('GunMetal', 'Metal', 'HeatMetal', 'Under')


def finish(root, body, name, size=2048, stripe=None, scorch=None, scale=6.0, bake=True, nav=True):
    """Join the hull pieces, weather every material and bake one atlas."""
    meshes = [o for o in body if o.type == 'MESH']
    for o in meshes:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    j = RZ.join(meshes, name + 'Body') if len(meshes) > 1 else meshes[0]
    j.name = name + 'Body'
    j.parent = root
    for slot in j.material_slots:
        m = slot.material
        if not m or any(k in m.name for k in KIND_SKIP):
            continue
        kind = 'bare' if any(k in m.name for k in KIND_BARE) else 'paint'
        RZ.weather(m, kind, scale=scale, grime=0.7, wear=0.5, dust=0.2, stripe=stripe if 'Plate' in m.name else None, scorch=scorch)
    split_glass(root, j, name)
    if nav: nav_lights(root, j, name)
    print('  faces', len(j.data.polygons), flush=True)
    if bake:
        RZ.bake(j, name, size)
    return j


# ======================================================================== Speeder bike (Maro's, and the Legion's)

def build_speeder(name='Speeder'):
    """hover bike, nose -y, ground at z=0, rider's hips at (0, 0.2, 1.0)."""
    C = common()
    hull = mat('SpeederHull', (0.46, 0.36, 0.25), 0.3, 0.5)
    plate = mat('SpeederPlate', (0.55, 0.5, 0.42), 0.35, 0.45)
    under = mat('SpeederUnder', (0.07, 0.065, 0.06), 0.7, 0.5)
    rust = mat('SpeederRust', (0.42, 0.16, 0.06), 0.2, 0.6)
    seat = mat('SeatLeather', (0.14, 0.09, 0.06), 0.0, 0.7)
    K = Kit([hull, plate, under, rust, seat, C['metal'], C['gun'], C['heat']])
    rnd = random.Random(77)
    root = empty(name)
    RO = dict(hull=hull, dark=under, metal=C['metal'], heat=C['heat'])
    F = Hull([(-2.0, 0.04, 0.04, 0.04, 0.72, 2.2, 2.2), (-1.5, 0.2, 0.16, 0.14, 0.74, 2.6, 2.6), (-0.6, 0.28, 0.22, 0.2, 0.78, 3.0, 3.0),
              (0.5, 0.3, 0.2, 0.24, 0.8, 3.0, 3.4), (1.3, 0.3, 0.2, 0.24, 0.8, 3.0, 3.4), (1.75, 0.26, 0.2, 0.22, 0.8, 3.0, 3.0)])
    K.merge(hull_mesh(F, rings=40, seg=40), role=under)
    plates(K, F, -1.85, 1.7, 0.05, 0.45, 8, 3, [hull, plate], gap=0.012, thick=0.012, skip=0.06, rnd=rnd)
    plates(K, F, -1.2, 1.7, 0.55, 0.95, 5, 2, [under, hull], gap=0.012, thick=0.012, skip=0.1, rnd=rnd)
    K.merge(patch(F, -1.45, -1.2, 0.08, 0.42, off=0.012, thick=0.008), role=rust)
    # forward steering vanes on struts
    for sx in (1, -1):
        V = Hull([(-3.3, 0.03, 0.03, 0.03, 0.62, 2.2, 2.2), (-3.0, 0.08, 0.12, 0.1, 0.62, 2.6, 2.6), (-2.2, 0.08, 0.16, 0.12, 0.62, 2.8, 2.8),
                  (-1.7, 0.05, 0.1, 0.08, 0.62, 2.4, 2.4)], x0=sx * 0.42)
        K.merge(hull_mesh(V, rings=16, seg=20), role=hull)
        K.merge(box(0.36, 0.06, 0.04, bev=0.01), T(sx * 0.24, -2.1, 0.66, ry=sx * 0.2), role=under)
        K.merge(box(0.36, 0.06, 0.04, bev=0.01), T(sx * 0.24, -1.85, 0.7, ry=sx * 0.2), role=under)
        K.merge(box(0.02, 0.5, 0.18, bev=0.005), T(sx * 0.5, -2.5, 0.62), role=plate)
        # foot pegs and repulsor pads under the body
        K.merge(box(0.2, 0.12, 0.04, bev=0.01), T(sx * 0.34, 0.15, 0.55), role=C['metal'])
        K.merge(cyl(0.13, 0.13, 0.05, 20), T(sx * 0.16, -0.8, 0.52), role=C['heat'])
        K.merge(cyl(0.13, 0.13, 0.05, 20), T(sx * 0.16, 1.1, 0.53), role=C['heat'])
        # handlebar grips
        K.merge(tube([Vector((0, -0.55, 1.02)), Vector((sx * 0.22, -0.5, 1.07)), Vector((sx * 0.33, -0.42, 1.06))], 0.02, 8), role=C['gun'])
        K.merge(cyl(0.028, 0.028, 0.12, 10, axis='x'), T(sx * 0.33 + (0 if sx > 0 else -0.12), -0.42, 1.06), role=seat)
    # cowl, windscreen frame, instrument pod
    K.merge(box(0.36, 0.5, 0.12, bev=0.04), T(0, -0.75, 0.98, rx=0.25), role=plate)
    K.merge(box(0.3, 0.04, 0.16, bev=0.02), T(0, -0.98, 1.08, rx=0.5), role=C['glass'])
    K.merge(box(0.14, 0.1, 0.06, bev=0.02), T(0, -0.62, 1.07), role=under)
    # saddle
    K.merge(box(0.34, 0.7, 0.1, bev=0.04), T(0, 0.3, 1.0), role=seat)
    K.merge(box(0.3, 0.12, 0.12, bev=0.04), T(0, 0.7, 1.05), role=seat)
    # twin blaster under the nose
    for sx in (1, -1):
        K.merge(cyl(0.03, 0.03, 0.6, 10, axis='y'), T(sx * 0.12, -1.9, 0.6), role=C['gun'])
    # cargo box and antenna
    K.merge(box(0.42, 0.36, 0.22, bev=0.03), T(0, 1.15, 1.02), role=hull)
    K.merge(cyl(0.008, 0.004, 0.7, 6), T(0.18, 1.3, 1.1), role=C['metal'])
    scatter(K, F, [(-0.5, 1.5, 0.6, 0.9)], 3.0, 0.08, rnd, (under, C['metal']))
    # engine
    g = engine(K, T(0, 1.75, 0.8), 0.2, 0.45, RO, petals=10, glow_mat=C['engine'], name=f'{name}Glow', parent=root)
    body = K.to_object(name + 'Hull'); body.parent = root
    return root, [body]
