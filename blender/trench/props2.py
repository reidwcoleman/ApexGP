"""IRONCLAD props v2: hand-built adobe homes with repairs and clutter, wind-trap condensers, cargo,
fuel drums, Dominion barricades/walls/bunkers/towers with panelling and kitbash. Same names and
footprints as lib.build_props (the game places and collides them by name). Glowing parts stay separate
objects (unbaked) so the game can still find and animate them."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
import lib
from lib import R, mat, link, deform
import kit
from kit import Hull, Kit, T, box, cyl, sphere, torus, tube, hull_mesh, patch, plates, scatter, wing

PI = math.pi
YZ = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # local y -> world +z, local z -> world -y
GLOW = ('RedGlow', 'PanelLight', 'EngineGlow', 'PsiGlow', 'TealGlow', 'Canopy', 'RedSlit')


def rbox(sx, sy, sz, r=0.15, z0=None):
    return box(sx, sy, sz, bev=min(sx, sy, sz) * r, z0=z0)


def put(out, name, kits, coll=None):
    """kits: list of (Kit, label). Each Kit becomes a child mesh; glow materials are split off by the caller."""
    root = bpy.data.objects.new(name, None); link(root, coll)
    for i, K in enumerate(kits):
        if not K.bm.faces:
            continue
        o = K.to_object(f'{name}_{i}', sharp=40)
        o.parent = root
    out[name] = root
    return root


def glow_obj(out_root, name, sb, m):
    me = bpy.data.meshes.new(name); sb.to_mesh(me); sb.free(); me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = out_root
    return o


def lumpy(sb, amt, scale, seed=0):
    """hand-made irregularity: displace verts with low-frequency noise"""
    off = Vector((seed * 3.7, seed * 1.3, seed * 2.1))
    for v in sb.verts:
        n = noise.noise(v.co * scale + off)
        v.co += v.co.normalized() * n * amt if v.co.length > 1e-6 else Vector()
    return sb


def dome(r, h, seg=40, rings=16):
    sb = bmesh.new()
    bmesh.ops.create_uvsphere(sb, u_segments=seg, v_segments=rings * 2, radius=1.0)
    bmesh.ops.delete(sb, geom=[v for v in sb.verts if v.co.z < -0.02], context='VERTS')
    for v in sb.verts:
        v.co = Vector((v.co.x * r, v.co.y * r, max(0.0, v.co.z) * h))
    return sb


def build_props(coll=None):
    M = lib.M()
    adobe, adobe_d = M['adobe'], M['adobe_dark']
    rust, metal, cloth = M['rust'], M['metal'], M['cloth']
    panel, panel_l, gun = M['panel'], M['panel_lt'], M['gun']
    wood = mat('Wood', (0.24, 0.15, 0.08), 0.0, 0.85)
    crate = M['crate']
    out = {}
    rnd = random.Random(5)

    # ---------------- Crate: military crate with a steel frame, latches, handles and a stencil band
    K = Kit([crate, metal, gun, M['red']])
    K.merge(rbox(1.0, 1.0, 1.0, 0.04, z0=0.05), role=crate)
    for sx in (-1, 1):
        for sy in (-1, 1):
            K.merge(rbox(0.08, 0.08, 1.1, 0.2, z0=0.0), T(sx * 0.52, sy * 0.52, 0), role=metal)
    for z in (0.05, 1.05):
        for a in (0, PI / 2):
            K.merge(rbox(1.12, 0.08, 0.08, 0.2), T(0, 0, z, rz=a) @ T(0, 0.52, 0), role=metal)
            K.merge(rbox(1.12, 0.08, 0.08, 0.2), T(0, 0, z, rz=a) @ T(0, -0.52, 0), role=metal)
    for a in range(4):
        K.merge(rbox(0.22, 0.05, 0.07, 0.3), T(0, 0, 0.75, rz=a * PI / 2) @ T(0, -0.53, 0), role=gun)
        K.merge(rbox(0.5, 0.012, 0.12), T(0, 0, 0.45, rz=a * PI / 2) @ T(0, -0.506, 0), role=M['red'])
    put(out, 'Crate', [K], coll)

    # ---------------- CrateLong: ribbed cargo container with corner castings and doors
    K = Kit([panel_l, panel, gun, metal])
    K.merge(rbox(2.5, 1.1, 1.1, 0.03, z0=0.05), role=panel_l)
    for k in range(9):
        x = -1.15 + k * 0.29
        K.merge(rbox(0.06, 1.14, 1.08, 0.2, z0=0.06), T(x, 0, 0), role=panel)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for z in (0.0, 1.06):
                K.merge(rbox(0.14, 0.14, 0.14, 0.15, z0=z), T(sx * 1.2, sy * 0.5, 0), role=gun)
        K.merge(rbox(0.04, 0.04, 0.95, 0.3, z0=0.1), T(1.27, sx * 0.2, 0), role=metal)
    put(out, 'CrateLong', [K], coll)

    # ---------------- Barrel: ribbed fuel drum with rims, bung caps and a dent
    K = Kit([rust, metal, gun])
    K.merge(cyl(0.37, 0.37, 1.04, 32, z0=0.03), role=rust)
    for z in (0.03, 1.05):
        K.merge(torus(0.37, 0.022, 32, 6), T(0, 0, z), role=metal)
    for z in (0.37, 0.71):
        K.merge(torus(0.375, 0.016, 32, 6), T(0, 0, z), role=rust)
    K.merge(cyl(0.05, 0.05, 0.03, 12, z0=1.07), T(0.18, 0.08, 0), role=gun)
    K.merge(cyl(0.035, 0.035, 0.025, 12, z0=1.07), T(-0.2, -0.05, 0), role=gun)
    put(out, 'Barrel', [K], coll)

    # ---------------- Barricade: angled Dominion shield plate on braced feet, firing slit, glow strip
    K = Kit([panel_l, panel, gun])
    K.merge(rbox(2.6, 0.18, 1.15, 0.12, z0=0.0), T(0, 0, 0, rx=R(-12)), role=panel_l)
    K.merge(rbox(2.2, 0.05, 0.9, 0.2, z0=0.12), T(0, -0.11, 0, rx=R(-12)), role=panel)
    K.merge(rbox(0.9, 0.08, 0.08, 0.3), T(-0.5, -0.07, 0.92, rx=R(-12)), role=gun)
    for x in (-1.0, 0.0, 1.0):
        K.merge(rbox(0.12, 0.8, 0.12, 0.2, z0=0.0), T(x, 0.25, 0), role=gun)
        K.merge(rbox(0.1, 0.1, 0.8, 0.2, z0=0.0), T(x, 0.45, 0, rx=R(35)), role=gun)
    root = put(out, 'Barricade', [K], coll)
    glow_obj(root, 'Barricade_glow', rbox(0.25, 0.04, 0.06, 0.3), M['redglow']).matrix_world = T(1.0, -0.2, 0.95, rx=R(-12))

    # ---------------- Condenser: wind-trap water condenser (squat tank, turbine vanes, pipes, ladder)
    K = Kit([metal, rust, gun, panel])
    TK = Hull([(0.0, 0.5, 0.5, 0.5, 0, 2.2, 2.2), (0.12, 0.52, 0.52, 0.52, 0, 2.2, 2.2), (1.7, 0.46, 0.46, 0.46, 0, 2.2, 2.2), (2.0, 0.3, 0.3, 0.3, 0, 2.2, 2.2), (2.1, 0.12, 0.12, 0.12, 0, 2.2, 2.2)])
    Mv = YZ
    K.merge(hull_mesh(TK, rings=20, seg=40), Mv, role=rust)
    plates(K, TK, 0.15, 1.65, 0.0, 1.0, 4, 6, [rust, metal], gap=0.025, thick=0.025, skip=0.1, rnd=rnd, xf=Mv)
    for z in (0.1, 0.9, 1.6):
        K.merge(torus(0.53, 0.03, 40, 6), T(0, 0, z), role=gun)
    K.merge(cyl(0.07, 0.07, 2.0, 12, z0=2.05), role=metal)
    for k in range(3):
        a = k / 3 * 2 * PI
        K.merge(rbox(0.04, 0.55, 1.3, 0.3, z0=2.45), T(0, 0, 0, rz=a) @ T(0, 0.3, 0) @ T(rz=0.5), role=panel)
    K.merge(cyl(0.12, 0.0, 0.25, 12, z0=3.75), role=metal)
    K.merge(torus(0.2, 0.03, 20, 6), T(0, 0, 2.4), role=gun)
    K.merge(tube([Vector((0.45, 0.1, 0.4)), Vector((0.7, 0.1, 0.35)), Vector((0.7, 0.1, 0.05)), Vector((1.1, 0.1, 0.05))], 0.05, 8), role=gun)
    K.merge(rbox(0.3, 0.22, 0.35, 0.15, z0=0.6), T(0.5, -0.1, 0), role=panel)
    for k in range(7):
        K.merge(cyl(0.012, 0.012, 0.32, 6, axis='x'), T(-0.52, 0.0, 0.25 + k * 0.25) @ T(0, 0, 0), role=gun)
    for y in (-0.15, 0.15):
        K.merge(cyl(0.015, 0.015, 1.9, 6, z0=0.1), T(-0.55, y, 0), role=gun)
    root = put(out, 'Condenser', [K], coll)
    glow_obj(root, 'Condenser_lamp', kit.sphere(0.05, 10, 5), M['light']).location = (0, 0, 4.02)

    # ---------------- Hut: hand-plastered adobe dome, deep doorway, windows, vent, scrap repairs, pipes
    def hut(name, tall=False):
        K = Kit([adobe, adobe_d, rust, metal, wood, cloth])
        if not tall:
            d = lumpy(dome(3.2, 2.9, 56, 20), 0.12, 0.6, 3)
            K.merge(d, role=adobe)
            K.merge(lumpy(cyl(3.3, 3.25, 0.35, 56, cap=False), 0.06, 0.9, 4), role=adobe_d)
            # entrance vault
            V = Hull([(0.0, 0.85, 1.35, 0.01, 0.95, 2.0, 8.0), (1.3, 0.8, 1.25, 0.01, 0.95, 2.0, 8.0)])
            Mv = T(0, -2.6, 0) @ Matrix(((1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
            K.merge(lumpy(hull_mesh(V, rings=6, seg=32), 0.04, 1.4, 5), Mv, role=adobe)
            K.merge(rbox(1.0, 0.12, 1.75, 0.05, z0=0.0), T(0, -3.92, 0), role=adobe_d)
            K.merge(rbox(1.5, 0.22, 0.14, 0.2), T(0, -3.95, 1.85), role=wood)
            for x in (-0.62, 0.62):
                K.merge(rbox(0.12, 0.22, 1.85, 0.2, z0=0.0), T(x, -3.95, 0), role=wood)
            K.merge(cyl(0.38, 0.45, 0.55, 20, z0=2.55), T(1.1, 0.7, 0), role=adobe)
            K.merge(cyl(0.3, 0.3, 0.08, 20, z0=3.1), T(1.1, 0.7, 0), role=rust)
            for (a, z) in ((40, 1.4), (150, 1.3), (230, 1.5)):
                p = Vector((math.sin(R(a)) * 3.0, -math.cos(R(a)) * 3.0, z))
                K.merge(rbox(0.55, 0.25, 0.45, 0.2), T(p.x, p.y, p.z, rz=R(a)), role=adobe_d)
                K.merge(rbox(0.62, 0.1, 0.06, 0.2), T(p.x, p.y, p.z + 0.27, rz=R(a)) @ T(0, -0.12, 0), role=wood)
            # scrap-metal repair patches and a pipe run
            for (a, z, w, h) in ((110, 1.0, 0.9, 0.7), (200, 2.0, 0.7, 0.6), (300, 0.7, 1.1, 0.6)):
                n = Vector((math.sin(R(a)), -math.cos(R(a)), 0.25 * (z / 2.9))).normalized()
                p = Vector((n.x * 3.05 * math.cos(math.asin(min(0.95, z / 2.9))), n.y * 3.05 * math.cos(math.asin(min(0.95, z / 2.9))), z))
                K.merge(rbox(w, 0.03, h, 0.1), T(p.x, p.y, p.z, rz=R(a)), role=rust)
            K.merge(tube([Vector((2.3, 1.6, 0.1)), Vector((2.5, 1.75, 0.8)), Vector((2.0, 1.4, 2.0)), Vector((1.3, 0.9, 2.6))], 0.06, 8), role=metal)
        else:
            T1 = lumpy(cyl(2.2, 2.5, 4.4, 48, z0=0.0), 0.08, 0.8, 7)
            K.merge(T1, role=adobe)
            K.merge(lumpy(dome(2.25, 1.3, 48, 14), 0.06, 0.9, 8), T(0, 0, 4.4), role=adobe)
            for z in (1.5, 3.0):
                K.merge(lumpy(cyl(2.42 - z * 0.06, 2.42 - z * 0.06, 0.18, 48, z0=z), 0.03, 1.2, 9), role=adobe_d)
            K.merge(rbox(1.1, 0.4, 2.0, 0.1, z0=0.0), T(0, -2.35, 0), role=adobe_d)
            K.merge(rbox(1.5, 0.3, 0.14, 0.2), T(0, -2.45, 2.05), role=wood)
            for (a, z) in ((30, 3.3), (150, 2.2), (260, 3.4), (330, 1.4)):
                p = Vector((math.sin(R(a)) * 2.15, -math.cos(R(a)) * 2.15, z))
                K.merge(rbox(0.5, 0.3, 0.55, 0.2), T(p.x, p.y, p.z, rz=R(a)), role=adobe_d)
            # balcony awning
            K.merge(rbox(1.8, 1.0, 0.05, 0.1), T(1.1, -1.9, 3.1, rx=R(10), rz=R(-30)), role=cloth)
            for x in (0.5, 1.8):
                K.merge(cyl(0.035, 0.035, 0.9, 8, z0=2.2), T(x, -2.4, 0, rz=R(-30)), role=wood)
            K.merge(tube([Vector((1.6, -1.4, 0.1)), Vector((1.9, -1.7, 2.0)), Vector((1.8, -1.6, 4.0)), Vector((1.2, -1.0, 4.9))], 0.05, 8), role=metal)
        return K
    put(out, 'Hut', [hut('Hut')], coll)
    put(out, 'HutTall', [hut('HutTall', True)], coll)

    # ---------------- Awning: sagging cloth on poles with guy ropes
    K = Kit([cloth, wood, rust])
    def sheet(u, v):
        return ((u - 0.5) * 3.2, (v - 0.5) * 2.2, 2.6 + 0.2 * (v - 0.5) - 0.18 * math.sin(u * PI) * math.sin(v * PI) + 0.02 * noise.noise(Vector((u * 8, v * 8, 1))))
    sb = lib.bm_grid(16, 12, sheet); bmesh.ops.solidify(sb, geom=list(sb.faces), thickness=0.01)
    K.merge(sb, role=cloth)
    for x in (-1.55, 1.55):
        for y in (-1.05, 1.05):
            K.merge(cyl(0.045, 0.04, 2.6 + 0.2 * (y / 1.05) * 0.5, 8, z0=0.0), T(x, y, 0), role=wood)
        K.merge(tube([Vector((x, -1.05, 2.5)), Vector((x * 1.25, -1.9, 0.02))], 0.008, 4), role=rust)
    put(out, 'Awning', [K], coll)

    # ---------------- Dominion architecture: panelled hulls built from boxy superellipse sections
    def boxhull(L, w, h, n=9.0):
        return Hull([(0.0, w, h / 2, h / 2, h / 2, n, n), (L, w, h / 2, h / 2, h / 2, n, n)])
    Xalong = Matrix(((0, 1, 0, 0), (-1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))  # local y -> world x

    K = Kit([panel, panel_l, gun, metal])
    H = boxhull(8.0, 3.0, 4.0)
    Mb = T(-4.0, 0, 0) @ Xalong
    K.merge(hull_mesh(H, rings=4, seg=48), Mb, role=panel)
    plates(K, H, 0.1, 7.9, -0.12, 0.12, 6, 2, [panel, panel_l], gap=0.05, thick=0.06, skip=0.12, rnd=rnd, xf=Mb)
    plates(K, H, 0.1, 7.9, 0.38, 0.62, 6, 2, [panel, panel_l], gap=0.05, thick=0.06, skip=0.12, rnd=rnd, xf=Mb)
    K.merge(patch(H, -0.1, 8.1, 0.15, 0.35, off=0.0, thick=0.3, step=0.6), Mb, role=panel_l)
    K.merge(rbox(3.0, 0.3, 3.0, 0.05, z0=0.0), T(0, -3.05, 0), role=panel_l)
    for x in (-1.6, 1.6):
        K.merge(rbox(0.25, 0.4, 3.3, 0.15, z0=0.0), T(x, -3.1, 0), role=gun)
    scatter(K, H, [(0.5, 7.5, 0.16, 0.34)], 0.25, 0.9, rnd, (gun, metal), xf=Mb)
    root = put(out, 'Bunker', [K], coll)
    glow_obj(root, 'Bunker_light', rbox(2.6, 0.06, 0.12, 0.2), M['light']).location = (0, -3.22, 3.2)
    glow_obj(root, 'Bunker_red', rbox(0.5, 0.06, 0.15, 0.2), M['redglow']).location = (2.6, -3.04, 3.6)

    K = Kit([panel, panel_l, gun, metal])
    H = boxhull(8.0, 0.5, 5.0)
    K.merge(hull_mesh(H, rings=4, seg=40), T(-4.0, 0, 0) @ Xalong, role=panel)
    for sc in (0.0, 0.5):
        plates(K, H, 0.05, 7.95, sc - 0.1, sc + 0.1, 5, 3, [panel, panel_l], gap=0.05, thick=0.05, skip=0.08, rnd=rnd, xf=T(-4.0, 0, 0) @ Xalong)
    K.merge(patch(H, -0.05, 8.05, 0.18, 0.32, off=0.0, thick=0.35, step=0.8), T(-4.0, 0, 0) @ Xalong, role=panel_l)
    for x in (-3.7, 0.0, 3.7):
        K.merge(rbox(0.6, 1.2, 5.2, 0.1, z0=0.0), T(x, 0, 0), role=panel_l)
    root = put(out, 'Wall', [K], coll)
    glow_obj(root, 'Wall_light', rbox(1.2, 0.06, 0.12, 0.2), M['light']).location = (-1.5, -0.55, 4.2)

    K = Kit([panel, panel_l, gun, metal, M['glass']])
    TWR = Hull([(0.0, 1.6, 1.6, 1.6, 0.0, 8.0, 8.0), (8.6, 1.35, 1.35, 1.35, 0.0, 8.0, 8.0)])
    K.merge(hull_mesh(TWR, rings=6, seg=40), YZ, role=panel)
    plates(K, TWR, 0.2, 8.4, 0.0, 1.0, 6, 8, [panel, panel_l], gap=0.05, thick=0.06, skip=0.15, rnd=rnd, xf=YZ)
    K.merge(rbox(4.2, 4.2, 1.8, 0.08, z0=8.7), role=panel_l)
    K.merge(rbox(4.0, 4.0, 0.5, 0.05, z0=9.5), role=M['glass'])
    K.merge(rbox(4.4, 4.4, 0.25, 0.1, z0=10.0), role=panel)
    K.merge(cyl(0.04, 0.02, 1.6, 6, z0=10.2), T(1.5, 1.5, 0), role=metal)
    for z in range(1, 8):
        K.merge(cyl(0.015, 0.015, 0.7, 6, axis='x'), T(0, -1.62, z * 1.0), role=gun)
    root = put(out, 'Tower', [K], coll)
    glow_obj(root, 'Tower_beacon', kit.sphere(0.2, 10, 5), M['redglow']).location = (0, 0, 10.6)

    # ---------------- keep v1 gameplay props that the game animates by material
    v1 = lib.build_props(coll)
    for k in ('Generator', 'TurretBase', 'TurretHead', 'Door', 'Lamp', 'Antenna', 'Probe', 'Wreck', 'Rock0', 'Rock1', 'Rock2', 'Rock3', 'Rock4'):
        out[k] = v1[k]
    for k, o in v1.items():
        if k not in out or out[k] is not o:
            for c in list(o.children):
                bpy.data.objects.remove(c, do_unlink=True)
            bpy.data.objects.remove(o, do_unlink=True)
    return out
