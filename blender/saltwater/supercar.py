# Saltwater supercars: two original designs built at a much higher fidelity than the street cars.
#   stiletto  mid-engine, cab-forward canopy, side intakes, glass engine cover, fixed wing
#   tarpon    front-engine GT, long bonnet, fastback, ducktail
# The body is a loft of 30-point sections at 120 stations whose outline is driven by keyed curves
# (underside, hips, shoulder crease, fender crowns, bonnet valley, the canopy blended in and out
# of the deck), materials assigned per section band before a subdivision pass, wheel arches cut
# with booleans. Lights, intakes, vents, mesh grilles and shut lines are projected onto the
# finished surface (BVH ray casts), so they follow its curvature.
# Frame (as cars.py): z up, metres, nose at -Y, centred on the wheelbase, ground at z=0.
#   blender -b --python blender/saltwater/supercar.py -- [stiletto tarpon] [--preview]
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from lib import MB, V, material
import bpy, bmesh
import cars

UP = V((0, 0, 1))
lib.MAT_SPECS.update({
    'carbon': (None, 1, (0.035, 0.036, 0.04), 0.28, 0.15),
    'carbonm': (None, 1, (0.05, 0.05, 0.055), 0.55, 0.1),
    'caliper': (None, 1, (0.95, 0.68, 0.04), 0.3, 0.1),
    'titanium': (None, 1, (0.55, 0.5, 0.56), 0.22, 1.0),
    'ceramic': (None, 1, (0.22, 0.22, 0.23), 0.55, 0.6),
    'alcantara': (None, 1, (0.03, 0.03, 0.032), 0.95, 0.0),
    'stitch': (None, 1, (0.9, 0.62, 0.05), 0.6, 0.0),
    'mesh': (None, 1, (0.012, 0.012, 0.014), 0.7, 0.2),
    'engine': (None, 1, (0.12, 0.12, 0.13), 0.4, 0.8),
    'plenum': (None, 1, (0.7, 0.05, 0.04), 0.3, 0.3),
    'led': (None, 1, (1.0, 0.98, 0.95), 0.1, 0.0),
    'housing': (None, 1, (0.02, 0.02, 0.025), 0.15, 0.6),
    'sidewall': (None, 1, (0.03, 0.03, 0.033), 0.85, 0.0),
    'letter': (None, 1, (0.6, 0.6, 0.6), 0.6, 0.0),
})
lib.LIGHT_GROUP.update({'led': 1})


def keyed(keys):
    return cars.keyed(keys)


# ------------------------------------------------------------------------------------ designs
SUPERS = {
    'stiletto': dict(
        name='Stiletto', L=4.62, W=2.04, wb=2.70, fo=1.02, wr=0.358, tw=0.31, roofz=1.14,
        zb=[(0, 0.16), (0.03, 0.115), (0.25, 0.098), (0.72, 0.098), (0.88, 0.13), (0.965, 0.24), (1, 0.36)],
        hw=[(0, 0.64), (0.02, 0.82), (0.06, 0.93), (0.13, 0.98), (0.222, 1.0), (0.31, 0.975), (0.47, 0.95), (0.6, 0.965), (0.8, 1.0), (0.93, 0.975), (1, 0.88)],
        zhip=[(0, 0.27), (0.06, 0.38), (0.222, 0.5), (0.4, 0.45), (0.6, 0.47), (0.8, 0.56), (0.95, 0.58), (1, 0.56)],
        zsh=[(0, 0.4), (0.05, 0.56), (0.13, 0.72), (0.222, 0.815), (0.3, 0.77), (0.42, 0.75), (0.6, 0.83), (0.8, 0.925), (0.94, 0.92), (1, 0.84)],
        wsh=[(0, 0.6), (0.05, 0.84), (0.222, 0.955), (0.4, 0.88), (0.6, 0.9), (0.8, 0.975), (0.95, 0.94), (1, 0.84)],
        zd=[(0, 0.39), (0.05, 0.49), (0.15, 0.58), (0.28, 0.66), (0.6, 0.82), (0.85, 0.9), (0.95, 0.9), (1, 0.84)],
        wd=[(0, 0.52), (0.222, 0.58), (0.5, 0.6), (0.8, 0.64), (1, 0.62)],
        g=[(0, 0), (0.28, 0), (0.43, 1), (0.6, 1), (0.88, 0)],
        zr=[(0, 1.06), (0.3, 1.06), (0.48, 1.14), (0.62, 1.11), (0.88, 0.95), (1, 0.95)],
        wrf=[(0, 0.5), (0.3, 0.5), (0.48, 0.56), (0.66, 0.52), (1, 0.5)],
        wg=0.8, intake=(0.56, 0.73, 0.1), engine_glass=(0.63, 0.86), wing=True, roof_black=False,
        caliper='caliper', exhaust='center', badge='STILETTO'),
    'tarpon': dict(
        name='Tarpon GT', L=4.72, W=1.99, wb=2.78, fo=0.9, wr=0.355, tw=0.29, roofz=1.24,
        zb=[(0, 0.17), (0.03, 0.12), (0.25, 0.11), (0.75, 0.11), (0.9, 0.14), (0.97, 0.24), (1, 0.36)],
        hw=[(0, 0.66), (0.02, 0.83), (0.06, 0.93), (0.19, 1.0), (0.32, 0.975), (0.5, 0.955), (0.66, 0.975), (0.79, 1.0), (0.93, 0.98), (1, 0.92)],
        zhip=[(0, 0.28), (0.07, 0.41), (0.19, 0.5), (0.45, 0.46), (0.79, 0.56), (1, 0.56)],
        zsh=[(0, 0.44), (0.05, 0.6), (0.19, 0.8), (0.3, 0.76), (0.45, 0.78), (0.62, 0.84), (0.79, 0.9), (0.94, 0.9), (1, 0.86)],
        wsh=[(0, 0.62), (0.05, 0.86), (0.19, 0.955), (0.45, 0.9), (0.79, 0.975), (1, 0.9)],
        zd=[(0, 0.43), (0.05, 0.56), (0.2, 0.7), (0.42, 0.76), (0.75, 0.86), (0.92, 0.89), (1, 0.87)],
        wd=[(0, 0.55), (0.2, 0.6), (0.5, 0.62), (1, 0.62)],
        g=[(0, 0), (0.43, 0), (0.55, 1), (0.71, 1), (0.93, 0)],
        zr=[(0, 1.2), (0.45, 1.2), (0.6, 1.24), (0.74, 1.18), (0.93, 0.92), (1, 0.92)],
        wrf=[(0, 0.52), (0.45, 0.52), (0.6, 0.57), (0.75, 0.52), (1, 0.48)],
        wg=0.79, intake=None, engine_glass=None, wing=False, roof_black=False, gills=True,
        caliper='plenum', exhaust='quad', badge='TARPON', bonnet_vents=True),
    'vortex': dict(
        name='Vortex', L=4.78, W=2.08, wb=2.76, fo=1.06, wr=0.36, tw=0.33, roofz=1.08,
        zb=[(0, 0.15), (0.03, 0.11), (0.25, 0.092), (0.72, 0.092), (0.88, 0.125), (0.965, 0.23), (1, 0.34)],
        hw=[(0, 0.62), (0.02, 0.8), (0.06, 0.92), (0.13, 0.98), (0.222, 1.0), (0.31, 0.97), (0.47, 0.94), (0.6, 0.96), (0.8, 1.0), (0.93, 0.98), (1, 0.9)],
        zhip=[(0, 0.25), (0.06, 0.36), (0.222, 0.48), (0.4, 0.43), (0.6, 0.45), (0.8, 0.54), (0.95, 0.56), (1, 0.54)],
        zsh=[(0, 0.38), (0.05, 0.54), (0.13, 0.7), (0.222, 0.79), (0.3, 0.75), (0.42, 0.73), (0.6, 0.81), (0.8, 0.9), (0.94, 0.9), (1, 0.82)],
        wsh=[(0, 0.6), (0.05, 0.84), (0.222, 0.955), (0.4, 0.88), (0.6, 0.9), (0.8, 0.975), (0.95, 0.94), (1, 0.84)],
        zd=[(0, 0.37), (0.05, 0.47), (0.15, 0.56), (0.28, 0.64), (0.6, 0.8), (0.85, 0.88), (0.95, 0.88), (1, 0.82)],
        wd=[(0, 0.52), (0.222, 0.58), (0.5, 0.6), (0.8, 0.64), (1, 0.62)],
        g=[(0, 0), (0.27, 0), (0.42, 1), (0.58, 1), (0.86, 0)],
        zr=[(0, 1.0), (0.3, 1.0), (0.47, 1.08), (0.61, 1.05), (0.86, 0.92), (1, 0.92)],
        wrf=[(0, 0.5), (0.3, 0.5), (0.47, 0.55), (0.66, 0.5), (1, 0.48)],
        wg=0.8, intake=(0.55, 0.74, 0.12), engine_glass=(0.63, 0.86), wing=True, roof_black=True,
        caliper='caliper', exhaust='center', badge='VORTEX'),
}
ALL = list(SUPERS)


def ss(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


# ------------------------------------------------------------------------------------ body loft
def build_body(sp):
    L, W = sp['L'], sp['W']
    h = W / 2
    f = {k: keyed(sp[k]) for k in ('zb', 'hw', 'zhip', 'zsh', 'wsh', 'zd', 'wd', 'g', 'zr', 'wrf')}
    y0 = -sp['fo'] - sp['wb'] / 2
    ax = [sp['fo'] / L, (sp['fo'] + sp['wb']) / L]
    it = sp.get('intake')

    def dent(t, z):
        """the side intake scoop: a sharp leading edge, fading towards the rear wheel"""
        if not it:
            return 0.0
        t0, t1, dmax = it
        if not (t0 < t < t1):
            return 0.0
        u = (t - t0) / (t1 - t0)
        along = ss(u / 0.12) * (1 - ss((u - 0.35) / 0.65))
        zc, zh = f['zhip'](t) + 0.02, 0.2
        across = max(0.0, 1 - ((z - zc) / zh) ** 2)
        return dmax * along * across

    N = 64 if lib.LOD else 120
    # band index of each section point (for materials): 0 underside, 1 lower body, 2 upper body,
    # 3 greenhouse side / deck, 4 roof / deck centre
    BAND = [0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]
    rings, gs, ts = [], [], []
    for i in range(N + 1):
        tt = i / N
        # bunch stations towards the ends, where the shape changes fastest
        t = 0.5 - 0.5 * math.cos(math.pi * tt) if False else tt
        t = tt + 0.035 * math.sin(2 * math.pi * tt)  # slightly denser at the nose and tail
        t = max(0.0, min(1.0, t))
        ts.append(t)
        zb = f['zb'](t)
        hw = f['hw'](t) * h
        zhip = f['zhip'](t)
        zsh = f['zsh'](t)
        wsh = f['wsh'](t) * h
        zd = f['zd'](t)
        wd = f['wd'](t) * h
        g = ss(f['g'](t))
        gs.append(g)
        zr = f['zr'](t)
        wr = f['wrf'](t) * h
        wg = sp['wg'] * h
        sk = 0.045  # sill tuck
        lower = [
            (0.0, zb), (hw * 0.7, zb), (hw * 0.85, zb + 0.008), (hw * 0.9 - sk, zb + 0.05),
            (hw * 0.95 - dent(t, zb + 0.16), zb + 0.16), (hw * 0.988 - dent(t, (zb + zhip) / 2 + 0.05), (zb + zhip) / 2 + 0.05),
            (hw - dent(t, zhip), zhip), (wsh + (hw - wsh) * 0.45 - dent(t, (zhip + zsh) / 2) * 0.6, (zhip + zsh) / 2),
            (wsh, zsh - 0.03), (wsh * 0.975, zsh),
        ]
        # outside the cabin: fender crown down into the bonnet / deck valley and across
        crown = min(zsh + 0.012, zsh)
        deck = [(wsh * 0.9, crown - 0.006), (wd + (wsh * 0.9 - wd) * 0.35, (crown + zd) / 2 + 0.01), (wd, zd + 0.008), (wd * 0.55, zd + 0.018), (wd * 0.25, zd + 0.022), (0.0, zd + 0.024)]
        # inside it: window base on the shoulder, tumblehome side glass, roof rail, roof
        cab = [(wg, max(zsh, zd) + 0.02), (wg - (wg - wr) * 0.45, max(zsh, zd) + 0.02 + (zr - max(zsh, zd)) * 0.55), (wr, zr - 0.05), (wr * 0.8, zr - 0.012), (wr * 0.4, zr - 0.002), (0.0, zr)]
        top = [(d[0] + (c[0] - d[0]) * g, d[1] + (c[1] - d[1]) * g) for d, c in zip(deck, cab)]
        side = lower + top
        ring = side + [(-y, z) for (y, z) in reversed(side[1:-1])]
        s = y0 + t * L
        rings.append([V((x, s, z)) for (x, z) in ring])
    K = len(rings[0])
    nside = 16
    # material per face: decided from the band of the section point and where the canopy is
    eg = sp.get('engine_glass')

    def face_mat(i, k):
        t = (ts[i] + ts[i + 1]) / 2
        g = (gs[i] + gs[i + 1]) / 2
        kk = k if k < nside else (K - k - 1)
        kk = min(kk, nside - 1)
        b = BAND[kk]
        if b == 0:
            return 'plastic'
        if g > 0.12 and kk >= 10:
            tA, tR0, tR1 = sp['g'][1][0], sp['g'][2][0] + 0.012, sp['g'][3][0]
            roofc = 'blackgloss' if sp.get('roof_black') else 'paint'
            if t < tR0:  # windscreen wrapping round, a slim A pillar at its foot
                return 'cglass' if kk >= 11 else ('blackgloss' if g > 0.5 else 'paint')
            if t < tR1:  # roof over side glass
                return roofc if kk >= 12 else 'cglass'
            # behind the cabin: buttresses either side of the rear deck
            if eg and eg[0] < t < eg[1] and kk >= 13:
                return 'cglass'
            if not eg:  # front-engined: a fastback rear window, paint around it
                return 'cglass' if kk >= 12 and t < tR1 + 0.12 and g > 0.3 else 'paint'
            return 'blackgloss' if kk in (10, 11) and g > 0.45 else 'paint'
        if eg and eg[0] < t < eg[1] and kk >= 13 and g <= 0.12:
            return 'cglass'
        return 'paint'

    bm = bmesh.new()
    vr = [[bm.verts.new(p) for p in ring] for ring in rings]
    keys = ['paint', 'cglass', 'blackgloss', 'plastic']
    for i in range(N):
        for k in range(K):
            l = (k + 1) % K
            fc = bm.faces.new([vr[i][k], vr[i + 1][k], vr[i + 1][l], vr[i][l]])
            fc.material_index = keys.index(face_mat(i, k))
    # end caps: two inset rings and a centre, like the street cars
    def inset(ring, dy, sc):
        cen = sum((v.co for v in ring), V()) / K
        return [bm.verts.new(V((cen.x + (v.co.x - cen.x) * sc, v.co.y + dy, cen.z + (v.co.z - cen.z) * sc))) for v in ring]
    for end, sgn in ((vr[0], -1), (vr[-1], 1)):
        r1 = inset(end, sgn * 0.02, 0.93)
        r2 = inset(end, sgn * 0.035, 0.5)
        for a, b in ((end, r1), (r1, r2)):
            for k in range(K):
                l = (k + 1) % K
                fc = bm.faces.new([a[l], a[k], b[k], b[l]] if sgn < 0 else [a[k], a[l], b[l], b[k]])
                fc.material_index = 0
        c = bm.verts.new(sum((v.co for v in r2), V()) / K)
        for k in range(K):
            l = (k + 1) % K
            fc = bm.faces.new([r2[l], r2[k], c] if sgn < 0 else [r2[k], r2[l], c])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # creases: the hip line, the shoulder and the sill hold their edge through the subdivision
    cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
    sharp = {6: 0.85, 9: 0.9, 3: 0.6, 8: 0.4}
    for i in range(N):
        for k, cv in sharp.items():
            for kk in (k, K - k):
                e = bm.edges.get([vr[i][kk % K], vr[i + 1][kk % K]])
                if e:
                    e[cl] = cv
    for ring in (vr[0], vr[-1]):
        for k in range(K):
            e = bm.edges.get([ring[k], ring[(k + 1) % K]])
            if e:
                e[cl] = 0.7
    me = bpy.data.meshes.new('sbody')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('sbody', me)
    bpy.context.scene.collection.objects.link(o)
    for kname in keys:
        o.data.materials.append(material(kname, f'car.{kname}'))
    if not lib.LOD:
        sub = o.modifiers.new('sub', 'SUBSURF')
        sub.levels = sub.render_levels = 1
        cars.apply_mods(o)
    for p in o.data.polygons:
        p.use_smooth = True
    return o, f, y0


# ------------------------------------------------------------------------------------ projection
class Surf:
    """ray casts against the finished body, for things that sit on its surface"""

    def __init__(self, body):
        from mathutils.bvhtree import BVHTree
        dg = bpy.context.evaluated_depsgraph_get()
        self.bvh = BVHTree.FromObject(body, dg)

    def hit(self, p, d, off=0.0, reach=3.0):
        d = V(d).normalized()
        h, n, _, _ = self.bvh.ray_cast(V(p) - d * reach, d, reach * 2)
        if h is None:
            return None, None
        return h + n * off, n

    def decal(self, mb, c, u, v, d, su, sv, mask, off, mat, nu=12, nv=6, warp=None):
        """a grid on the plane (c, u, v), each point thrown along d onto the body; mask(a, b)
        with a, b in -1..1 trims the outline"""
        c, u, v, d = V(c), V(u), V(v), V(d)
        P = {}
        for i in range(nu + 1):
            for j in range(nv + 1):
                a, b = -1 + 2 * i / nu, -1 + 2 * j / nv
                if warp:
                    a, b = warp(a, b)
                q, n = self.hit(c + u * (a * su) + v * (b * sv), d, off)
                if q is not None:
                    P[i, j] = (q, n)
        for i in range(nu):
            for j in range(nv):
                q = [P.get((i, j)), P.get((i + 1, j)), P.get((i + 1, j + 1)), P.get((i, j + 1))]
                if None in q:
                    continue
                a, b = -1 + 2 * (i + 0.5) / nu, -1 + 2 * (j + 0.5) / nv
                if not mask(a, b):
                    continue
                nrm = sum((x[1] for x in q), V())
                mb.quad(*[x[0] for x in q], mat, nrm=nrm, uvs=[(i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)])
        return P

    def line(self, mb, pts, d, w, mat, off=0.003):
        """a thin strip following points thrown onto the body (shut lines, creases)"""
        hs = []
        for p in pts:
            q, n = self.hit(p, d, off)
            hs.append((q, n))
        for (a, na), (b, nb) in zip(hs, hs[1:]):
            if a is None or b is None:
                continue
            tdir = (b - a).normalized()
            s1 = na.cross(tdir).normalized() * (w / 2)
            s2 = nb.cross(tdir).normalized() * (w / 2)
            mb.quad(a - s1, b - s2, b + s2, a + s1, mat, nrm=na + nb)


ell = lambda r=1.0: (lambda a, b: a * a + b * b < r)
rect = lambda: (lambda a, b: True)


def rrect(rx=0.3, ry=0.3):
    def m(a, b):
        x, y = abs(a), abs(b)
        if x < 1 - rx or y < 1 - ry:
            return True
        return ((x - (1 - rx)) / rx) ** 2 + ((y - (1 - ry)) / ry) ** 2 < 1
    return m


# ------------------------------------------------------------------------------------ details
def dress(mb, S, sp, f, y0):
    L, W = sp['L'], sp['W']
    h = W / 2
    y1 = y0 + L
    T = lambda t: y0 + t * L
    zb, zsh, zd, zhip = f['zb'], f['zsh'], f['zd'], f['zhip']
    hwm = lambda t: f['hw'](t) * h
    FRONT, BACK = V((0, 1, 0)), V((0, -1, 0))
    for s in (-1, 1):
        # ---- headlights: a slim swept housing on the nose corner, an LED blade and two lenses
        tc = 0.075
        c = V((s * h * 0.66, T(tc), zsh(tc) - 0.04))
        u = V((s * 0.94, 0.34, 0)).normalized()
        dl = V((-s * 0.15, 0.75, -0.65)).normalized()
        vv = V((0, 0.55, 0.83)).normalized()
        sw = lambda a, b: (a, b * (0.55 + 0.45 * (a + 1) / 2) + 0.35 * (a + 1) / 2 - 0.2)
        S.decal(mb, c, u, vv, dl, 0.3, 0.07, rect(), 0.004, 'housing', 16, 4, warp=sw)
        S.decal(mb, c, u, vv, dl, 0.28, 0.07, rect(), 0.007, 'led', 16, 1, warp=lambda a, b: (a, 0.62 + 0.38 * (a + 1) / 2 + b * 0.09))
        if not lib.LOD:
            for k in (-0.45, 0.25):
                q, n = S.hit(c + u * (k * 0.29) - V((0, 0, 0.018)), V((-s * 0.1, 0.55, -0.83)), 0.006)
                if q is not None:
                    mb.cyl(q, 0.032, 0.006, 'chrome', n=12)
                    mb.cyl(q + V((0, 0, 0.006)), 0.022, 0.003, 'light', n=10)
        # ---- front corner intakes: mesh, a carbon vane across
        cz = (zb(0.0) + zhip(0.0)) / 2 + 0.03
        S.decal(mb, V((s * h * 0.6, y0, cz)), V((s, 0, 0)), UP, FRONT, 0.2, 0.085, rect(), 0.004, 'mesh', 12, 5)
        if not lib.LOD:
            S.line(mb, [V((s * h * (0.42 + 0.36 * k / 6), y0, cz + 0.01)) for k in range(7)], FRONT, 0.018, 'carbon', 0.012)
        # ---- door shut line, a flush handle slot, the side mirror
        td0, td1 = (0.36, 0.56) if sp['name'] == 'Stiletto' else (0.47, 0.68)
        side = V((-s, 0, 0))
        if not lib.LOD:
            pts = []
            for k in range(9):
                pts.append(V((s * 2, T(td0) + 0.02 * math.sin(k / 8 * math.pi), zb(td0) + 0.08 + (zsh(td0) - zb(td0) - 0.08) * k / 8)))
            S.line(mb, pts, side, 0.006, 'seam')
            pts = [V((s * 2, T(td0 + (td1 - td0) * k / 10), zb(td0) + 0.08)) for k in range(11)]
            S.line(mb, pts, side, 0.006, 'seam')
            pts = []
            for k in range(9):
                pts.append(V((s * 2, T(td1) - 0.05 * k / 8, zb(td1) + 0.08 + (zsh(td1) - zb(td1) - 0.08) * k / 8)))
            S.line(mb, pts, side, 0.006, 'seam')
            S.decal(mb, V((s * 2, T(td1) - 0.22, zsh(td1) - 0.12)), V((0, 1, 0)), UP, side, 0.08, 0.012, rrect(0.5, 0.9), 0.003, 'blackgloss', 6, 1)
        tm = (sp['g'][1][0] + sp['g'][2][0]) / 2 + 0.03
        q, n = S.hit(V((s * 2, T(tm), zsh(tm) + 0.03)), side, 0.0)
        if q is not None:
            arm = q + V((s * 0.11, -0.04, 0.07))
            mb.tube([q + V((0, 0, 0.01)), arm], 0.016, 'carbon', n=6)
            from mathutils import Matrix
            pod = MB()
            prof = [(0.0, -0.11), (0.03, -0.1), (0.045, -0.06), (0.05, 0.0), (0.045, 0.04), (0.02, 0.07), (0.0, 0.075)]
            cars.lathe(pod, [(r_, x_) for (r_, x_) in prof], 'paint', n=16)
            M = Matrix.Translation(arm + V((s * 0.08, 0.0, 0.0))) @ Matrix.Rotation(0.0 if s > 0 else math.pi, 4, 'Z') @ Matrix.Diagonal((1.0, 1.0, 0.85, 1.0))
            mb.extend(pod, M)
            g0 = arm + V((s * 0.08, 0.052, 0.0))
            mb.poly([g0 + V((s * math.cos(a) * 0.085, 0, math.sin(a) * 0.038)) for a in [2 * math.pi * k / 14 for k in range(14)]][::(1 if s > 0 else -1)], 'cglass')
        # ---- carbon side skirt
        if not lib.LOD:
            pts = [V((s * 2, T(0.25 + 0.5 * k / 12), zb(0.5) + 0.05)) for k in range(13)]
            S.line(mb, pts, side, 0.05, 'carbon', 0.012)
        # ---- the side intake: mesh in the scoop, a carbon strake through it
        it = sp.get('intake')
        if it:
            t0, t1, dmax = it
            tm_ = t0 + (t1 - t0) * 0.3
            S.decal(mb, V((s * 2, T(tm_), zhip(tm_) + 0.02)), V((0, 1, 0)), UP, side, (t1 - t0) * L * 0.26, 0.15, rect(), 0.004, 'mesh', 16, 8, warp=lambda a, b: (a, b * (1.0 - 0.55 * (a + 1) / 2) - 0.2 * (a + 1) / 2))
            if not lib.LOD:
                S.line(mb, [V((s * 2, T(t0 + 0.01 + (t1 - t0) * 0.6 * k / 8), zhip(t0) + 0.04)) for k in range(9)], side, 0.03, 'carbon', 0.02)
        if sp.get('gills'):
            for k in range(3):
                t = 0.3 + k * 0.018
                S.decal(mb, V((s * 2, T(t), zhip(t) + 0.1)), V((0, 1, 0.35)).normalized(), UP, side, 0.008, 0.11, rect(), 0.004, 'housing', 1, 4)
        # ---- tail lights: a slim red bar along the deck edge, wrapping the corners
        tt = 0.995
        S.decal(mb, V((s * h * 0.55, y1, zsh(0.97) - 0.08)), V((s, 0, 0)), UP, BACK, h * 0.42, 0.028, rect(), 0.004, 'housing', 16, 2)
        S.decal(mb, V((s * h * 0.55, y1, zsh(0.97) - 0.08)), V((s, 0, 0)), UP, BACK, h * 0.41, 0.014, rect(), 0.007, 'lightr', 16, 1)
        S.decal(mb, V((s * h * 0.86, y1, zsh(0.97) - 0.08)), V((s, 0, 0)), UP, BACK, 0.03, 0.026, rect(), 0.008, 'lightrev', 2, 1)
        S.decal(mb, V((s * h * 0.62, y1, zb(1.0) + 0.17)), V((s, 0, 0)), UP, BACK, 0.25, 0.08, rect(), 0.004, 'mesh', 10, 4)
    # ---- centre: lower grille, splitter, bonnet vents, badge
    S.decal(mb, V((0, y0, (zb(0.0) + zhip(0.0)) / 2 + 0.02)), V((1, 0, 0)), UP, FRONT, h * 0.32, 0.06, rect(), 0.004, 'mesh', 14, 4)
    zs = zb(0.03) + 0.005
    mb.boxp(-h * 0.8, y0 - 0.025, zs - 0.018, h * 0.8, y0 + 0.32, zs + 0.004, 'carbon', bottom=True)
    for s in (-1, 1):
        mb.boxp(s * h * 0.8 - 0.004, y0 - 0.02, zs - 0.018, s * h * 0.8 + 0.004, y0 + 0.2, zs + 0.04, 'carbon')
    if sp.get('bonnet_vents') or sp['name'] == 'Stiletto':
        for s in (-1, 1):
            t = 0.14
            S.decal(mb, V((s * h * 0.32, T(t), 2)), V((s * 0.3, 1, 0)).normalized(), V((1, 0, 0)), -UP, 0.16, 0.06, rrect(0.5, 0.5), 0.004, 'mesh', 8, 3)
    # rear: diffuser with fins, exhausts, badge, plate
    zr0 = zb(1.0)
    mb.boxp(-h * 0.78, y1 - 0.45, zr0 - 0.14, h * 0.78, y1 + 0.03, zr0 - 0.12, 'carbon', bottom=True)
    for k in range(7):
        x = -h * 0.6 + k * h * 1.2 / 6
        mb.boxp(x - 0.006, y1 - 0.4, zr0 - 0.12, x + 0.006, y1 + 0.03, zr0 + 0.04, 'carbon')
    if sp['exhaust'] == 'center':
        for s in (-1, 1):
            mb.tube([V((s * 0.11, y1 - 0.25, zr0 + 0.12)), V((s * 0.11, y1 + 0.04, zr0 + 0.12))], 0.055, 'titanium', n=16, caps=False)
            mb.cyl((s * 0.11, y1 + 0.0, zr0 + 0.12 - 0.05), 0.04, 0.1, 'mesh', n=12) if False else None
            mb.poly([V((s * 0.11 + math.cos(a) * 0.047, y1 + 0.03, zr0 + 0.12 + math.sin(a) * 0.047)) for a in [2 * math.pi * k / 14 for k in range(14)]], 'mesh')
    else:
        for s in (-1, 1):
            for dx in (0.0, 0.12):
                x = s * (h * 0.62 + dx)
                mb.tube([V((x, y1 - 0.25, zr0 + 0.07)), V((x, y1 + 0.03, zr0 + 0.07))], 0.045, 'titanium', n=14, caps=False)
                mb.poly([V((x + math.cos(a) * 0.038, y1 + 0.02, zr0 + 0.07 + math.sin(a) * 0.038)) for a in [2 * math.pi * k / 12 for k in range(12)]], 'mesh')
    if not lib.LOD:
        lib.text_mesh(mb, sp['badge'], V((0, y1 + 0.012, zsh(0.97) - 0.17)), (-1, 0, 0), 0.06, 'chrome', depth=0.006, font='/System/Library/Fonts/Supplemental/Futura.ttc')
        S.decal(mb, V((0, y1, zr0 + 0.36)), V((1, 0, 0)), UP, BACK, 0.26, 0.065, rect(), 0.008, 'plate', 2, 1)
        q, n = S.hit(V((0, y1, zr0 + 0.36)), BACK, 0.011)
        if q is not None:
            lib.text_mesh(mb, 'SWT 001', V((0, q.y, zr0 + 0.335)), (-1, 0, 0), 0.07, 'plateink', depth=0.003)
    # ---- wing (mid-engine): carbon blade on swan-neck struts; else a ducktail lip
    if sp.get('wing'):
        tw0 = 0.955
        zw = zsh(tw0) + 0.15
        prof = [(0.0, 0.0), (0.06, 0.018), (0.16, 0.022), (0.27, 0.01), (0.3, 0.0), (0.16, -0.006), (0.05, -0.006)]
        for s0, s1 in ((-h * 0.86, h * 0.86),):
            for k in range(len(prof)):
                a, b = prof[k], prof[(k + 1) % len(prof)]
                p = lambda pr, x: V((x, T(tw0) - 0.1 + pr[0], zw + pr[1] - pr[0] * 0.12))
                mb.quad(p(a, s0), p(b, s0), p(b, s1), p(a, s1), 'carbon', nrm=V((0, -(b[1] - a[1]), (b[0] - a[0]))) if True else None)
            for x in (s0, s1):
                mb.poly([V((x, T(tw0) - 0.1 + pr[0], zw + pr[1] - pr[0] * 0.12)) for pr in prof], 'carbon')
            for s in (-1, 1):
                mb.boxp(s * h * 0.86 - 0.004, T(tw0) - 0.12, zw - 0.045, s * h * 0.86 + 0.004, T(tw0) + 0.22, zw + 0.035, 'carbon')
        for s in (-1, 1):
            x = s * h * 0.42
            mb.tube([V((x, T(tw0) + 0.02, zsh(tw0) - 0.02)), V((x, T(tw0) + 0.06, zw - 0.08)), V((x, T(tw0) + 0.02, zw + 0.03))], 0.018, 'carbon', n=6)
    else:
        t = 0.985
        q, n = S.hit(V((0, T(t), 3)), -UP, 0)
        if q is not None:
            for k in range(10):
                x0_, x1_ = -h * 0.78 + k * h * 1.56 / 10, -h * 0.78 + (k + 1) * h * 1.56 / 10
                q0, _ = S.hit(V(((x0_ + x1_) / 2, T(t) - 0.03, 3)), -UP, 0)
                if q0 is not None:
                    mb.quad(V((x0_, T(t) - 0.05, q0.z - 0.005)), V((x1_, T(t) - 0.05, q0.z - 0.005)), V((x1_, T(t) + 0.035, q0.z + 0.028)), V((x0_, T(t) + 0.035, q0.z + 0.028)), 'paint', nrm=V((0, -0.3, 1)))
                    mb.quad(V((x0_, T(t) + 0.035, q0.z + 0.028)), V((x1_, T(t) + 0.035, q0.z + 0.028)), V((x1_, T(t) + 0.035, q0.z - 0.03)), V((x0_, T(t) + 0.035, q0.z - 0.03)), 'paint', nrm=V((0, 1, 0)))
    # ---- engine under the glass cover: V12 banks, red plenums, carbon airbox
    eg = sp.get('engine_glass')
    if eg and not lib.LOD:
        ta, tb_ = T(eg[0]), T(eg[1])
        ze = zd((eg[0] + eg[1]) / 2) - 0.25
        mb.boxp(-0.5, ta + 0.05, ze - 0.2, 0.5, tb_ - 0.05, ze, 'engine')
        for s in (-1, 1):
            mb.boxp(s * 0.4 - 0.13, ta + 0.1, ze, s * 0.4 + 0.13, tb_ - 0.12, ze + 0.12, 'plenum')
            for k in range(6):
                yy = ta + 0.15 + k * (tb_ - ta - 0.3) / 5
                mb.tube([V((s * 0.26, yy, ze + 0.07)), V((s * 0.08, yy, ze + 0.12))], 0.022, 'titanium', n=6)
        mb.boxp(-0.08, ta + 0.1, ze, 0.08, tb_ - 0.1, ze + 0.16, 'carbon')
        # louvres across the glass
        for k in range(7):
            t = eg[0] + (eg[1] - eg[0]) * (0.1 + 0.8 * k / 6)
            q, n = S.hit(V((0, T(t), 3)), -UP, 0.0)
            if q is not None:
                mb.boxp(-0.34, T(t) - 0.01, q.z - 0.004, 0.34, T(t) + 0.01, q.z + 0.012, 'carbon')


def cabin(mb, sp, f, y0):
    """a cockpit seen through the canopy: carbon buckets with Alcantara and stitching, a flat-bottom
    wheel, a floating screen, the tunnel with its switches"""
    L, W = sp['L'], sp['W']
    T = lambda t: y0 + t * L
    ta = sp['g'][1][0] + 0.06
    tb = sp['g'][3][0] - 0.05
    e = max(f['zsh']((ta + tb) / 2), f['zd']((ta + tb) / 2)) - 0.02
    zf = f['zb'](0.5) + 0.0  # the floor: a supercar seats you on the tub, hips ~0.27 m up
    cw = W / 2 * 0.72
    # the driver sits just behind where the roof begins; the dash and wheel are set from there
    seat_y = T(sp['g'][2][0]) + 0.05
    ya = seat_y - 0.62  # steering wheel at ya + 0.42
    yb = T(tb)
    gk = keyed(sp['g'])
    zc = lambda t: f['zd'](t) + ss(gk(t)) * (f['zr'](t) - f['zd'](t))  # canopy centre height
    # floor, tunnel, firewall
    mb.boxp(-cw, ya, zf, cw, yb, zf + 0.03, 'alcantara')
    mb.boxp(-0.13, ya, zf, 0.13, seat_y + 0.5, zf + 0.26, 'carbon')
    mb.boxp(-cw, yb - 0.04, zf, cw, yb, e + 0.05, 'alcantara')
    # dash
    dz = min(e - 0.04, zc((ya - 0.1 - y0) / L) - 0.06)
    mb.boxp(-cw, ya - 0.1, dz - 0.24, cw, ya + 0.25, dz, 'alcantara')
    mb.boxp(-cw, ya + 0.24, dz - 0.012, cw, ya + 0.255, dz + 0.002, 'stitch')
    mb.boxp(-0.13, ya + 0.22, dz - 0.16, 0.13, ya + 0.26, dz - 0.02, 'screen')
    for s in (-1, 1):
        sx = s * cw * 0.5
        sy = seat_y
        # bucket: shell, cushion, back with a harness slot, side bolsters
        z0 = zf
        mb.boxp(sx - 0.25, sy, z0, sx + 0.25, sy + 0.5, z0 + 0.1, 'carbon')
        mb.boxp(sx - 0.2, sy + 0.02, z0 + 0.1, sx + 0.2, sy + 0.46, z0 + 0.15, 'alcantara')
        for b in (-1, 1):
            mb.boxp(sx + b * 0.21 - 0.04, sy, z0 + 0.1, sx + b * 0.21 + 0.04, sy + 0.48, z0 + 0.22, 'alcantara')
        btop = min(e + 0.3, f['zr']((sy + 0.66 - y0) / L) - 0.14)
        bk = [V((sx - 0.25, sy + 0.46, z0 + 0.1)), V((sx + 0.25, sy + 0.46, z0 + 0.1)), V((sx + 0.23, sy + 0.66, btop)), V((sx - 0.23, sy + 0.66, btop))]
        off = V((0, 0.06, 0))
        mb.quad(*bk, 'alcantara', nrm=V((0, -1, 0.3)))
        mb.quad(*[p + off for p in bk[::-1]], 'carbon', nrm=V((0, 1, -0.3)))
        for i_, j_ in ((0, 3), (1, 2)):
            mb.quad(bk[i_], bk[j_], bk[j_] + off, bk[i_] + off, 'carbon')
        mb.quad(bk[3], bk[2], bk[2] + off, bk[3] + off, 'carbon', nrm=UP)
        mb.box((sx, sy + 0.61, btop - 0.1), (0.07, 0.02, 0.05), 'blackgloss')
        mb.boxp(sx - 0.005, sy + 0.05, z0 + 0.155, sx + 0.005, sy + 0.45, z0 + 0.158, 'stitch')
        # door card
        x = s * (cw + 0.02)
        mb.quad(V((x, ya, zf)), V((x, yb, zf)), V((x, yb, e + 0.02)), V((x, ya, e + 0.02)), 'carbon', nrm=V((-s, 0, 0)))
        mb.boxp(min(x, x - s * 0.06), ya + 0.6, e - 0.2, max(x, x - s * 0.06), ya + 1.0, e - 0.16, 'alcantara')
    # steering wheel (driver on the left: +X facing -Y), flat bottom, yellow top marker
    sw = V((cw * 0.5, ya + 0.42, dz - 0.02))
    r = 0.17
    pts = []
    for k in range(25):
        a = 2 * math.pi * k / 24
        z = math.sin(a) * r
        z = max(z, -r * 0.72)
        pts.append(sw + V((math.cos(a) * r, -z * 0.35, z * 0.94)))
    mb.tube(pts, 0.02, 'alcantara', n=6, caps=False)
    mb.tube([sw + V((-0.012, -0.1 * 0.35, r * 0.94 - 0.002)), sw + V((0.012, -0.1 * 0.35, r * 0.94 - 0.002))], 0.022, 'stitch', n=6)
    for a in (0, math.pi, -math.pi / 2):
        mb.tube([sw, sw + V((math.cos(a) * r * 0.85, math.sin(a) * r * 0.3, math.sin(a) * r * 0.8))], 0.014, 'carbon', n=5)
    mb.cyl(sw + V((0, 0.03, 0)), 0.055, 0.03, 'carbon', n=12)
    mb.box(sw + V((0, 0.12, 0.1)), (0.24, 0.02, 0.1), 'screen')  # cluster
    mb.tube([sw + V((0, 0.03, 0)), sw + V((0, 0.3, -0.03))], 0.03, 'carbon', n=6)
    # headliner
    # headliner under the roof only (ahead of it is the windscreen)
    r0, r1 = sp['g'][2][0] + 0.02, sp['g'][3][0] - 0.02
    for k in range(6):
        t0_, t1_ = r0 + (r1 - r0) * k / 6, r0 + (r1 - r0) * (k + 1) / 6
        z0_, z1_ = f['zr'](t0_) - 0.07, f['zr'](t1_) - 0.07
        w_ = f['wrf']((t0_ + t1_) / 2) * W / 2 * 0.85
        mb.quad(V((-w_, T(t0_), z0_)), V((-w_, T(t1_), z1_)), V((w_, T(t1_), z1_)), V((w_, T(t0_), z0_)), 'alcantara', nrm=-UP)


def cut_arches(o, sp, centres):
    """a cylinder per wheel, only as deep as the wheel well (one across the car would cut the
    bonnet between the fenders)"""
    W = sp['W']
    for (y, r) in centres:
        for s in (-1, 1):
            depth = sp['tw'] + 0.36
            bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=r, depth=depth, location=(s * (W / 2 + 0.18 - depth / 2), y, sp['wr']), rotation=(0, math.pi / 2, 0))
            c = bpy.context.active_object
            m = o.modifiers.new('arch', 'BOOLEAN')
            m.operation = 'DIFFERENCE'
            m.solver = 'EXACT'
            m.object = c
            cars.apply_mods(o)
            bpy.data.objects.remove(c)
    # the cutter's faces (the inside of the wells) arrive with an empty material slot
    for i, m in enumerate(o.data.materials):
        if m is None:
            o.data.materials[i] = material('plastic', 'car.plastic')


def arch_liners(mb, sp, centres):
    W = sp['W']
    for (y, r) in centres:
        n = 24
        for side in (-1, 1):
            x0, x1 = side * (W / 2 - 0.03), side * (W / 2 - sp['tw'] - 0.08)
            for k in range(n):
                a0, a1 = math.pi * k / n, math.pi * (k + 1) / n
                p = lambda a, x: V((x, y + math.cos(a) * r, sp['wr'] + math.sin(a) * r * 0.99))
                mb.quad(p(a0, x0), p(a1, x0), p(a1, x1), p(a0, x1), 'plastic', nrm=-V((0, math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2))))
                c0 = V((x1, y, sp['wr'] - 0.08))
                mb.poly([c0, p(a0, x1), p(a1, x1)], 'plastic')
                mb.poly([c0, p(a1, x1), p(a0, x1)], 'plastic')


def build_super(name, key):
    sp = SUPERS[key]
    body, f, y0 = build_body(sp)
    yfa, yra = -sp['wb'] / 2, sp['wb'] / 2
    ar = sp['wr'] + 0.035
    cut_arches(body, sp, [(yfa, ar), (yra, ar)])
    S = Surf(body)
    mb = MB()
    dress(mb, S, sp, f, y0)
    arch_liners(mb, sp, [(yfa, ar - 0.008), (yra, ar - 0.008)])
    if not lib.LOD:
        cabin(mb, sp, f, y0)
    else:
        ta, tb = sp['g'][1][0] + 0.05, sp['g'][3][0] - 0.03
        e = f['zsh']((ta + tb) / 2)
        mb.boxp(-sp['W'] * 0.36, y0 + ta * sp['L'], f['zb'](0.5) + 0.1, sp['W'] * 0.36, y0 + tb * sp['L'], e + 0.15, 'interior')
    mats = {k: material(k, f'car.{k}') for k in {x[1] for x in mb.faces}}
    det = mb.build(name + '_det', mats)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    det.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = name
    glass = cars.split_material(body, 'car.cglass', name + '_glass')
    track = sp['W'] / 2 - sp['tw'] / 2 - 0.02
    ta = sp['g'][1][0]
    meta = dict(wheels=[[-track, yfa], [track, yfa], [-track, yra], [track, yra]], wr=sp['wr'], L=sp['L'], W=sp['W'],
                H=sp['roofz'], wb=sp['wb'], seat=[sp['W'] / 2 * 0.72 * 0.5, y0 + sp['g'][2][0] * sp['L'] + 0.05 + 0.25, f['zb'](0.5) + 0.02])
    body['car_json'] = json.dumps(meta)
    return body, glass


# ------------------------------------------------------------------------------------ wheels
def build_wheel(name, key):
    """a 20-inch forged centre-lock wheel: low-profile tyre with lettered sidewall and tread, ten
    split spokes, drilled carbon-ceramic disc, a six-piston caliper. Axle along X, face at +X."""
    sp = SUPERS[key]
    r = sp['wr']
    tw = sp['tw']
    h = tw / 2
    rr = r - 0.1  # rim radius: a 9 cm sidewall
    mb = MB()
    n = 18 if lib.LOD else 48
    tyre = [(rr, -h * 0.94), (rr + 0.015, -h), (r - 0.03, -h * 0.98), (r - 0.008, -h * 0.88), (r, -h * 0.65), (r, h * 0.65), (r - 0.008, h * 0.88), (r - 0.03, h * 0.98), (rr + 0.015, h), (rr, h * 0.94)]
    cars.lathe(mb, tyre, 'rubber', n=n)
    if not lib.LOD:
        # tread: four circumferential grooves and angled blocks
        for gx in (-0.3, -0.1, 0.1, 0.3):
            for k in range(n):
                a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
                x0, x1 = h * gx - 0.008, h * gx + 0.008
                rg = r + 0.0015
                p = lambda x, a: V((x, math.cos(a) * rg, math.sin(a) * rg))
                mb.quad(p(x0, a0), p(x1, a0), p(x1, a1), p(x0, a1), 'tread', nrm=V((0, math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2))))
        # sidewall lettering ring (outer face)
        for k in range(10):
            a = 2 * math.pi * k / 10
            c = V((h + 0.002, math.cos(a) * (rr + 0.045), math.sin(a) * (rr + 0.045)))
            t = V((0, -math.sin(a), math.cos(a)))
            rad = V((0, math.cos(a), math.sin(a)))
            mb.quad(c - t * 0.05 - rad * 0.006, c + t * 0.05 - rad * 0.006, c + t * 0.05 + rad * 0.006, c - t * 0.05 + rad * 0.006, 'sidewall', nrm=V((1, 0, 0)))
    # rim barrel and lip
    cars.lathe(mb, [(rr, h * 0.94), (rr - 0.012, h * 0.97), (rr - 0.02, h * 0.55), (rr - 0.025, -h * 0.8), (rr - 0.008, -h * 0.94)][::-1], 'rim', n=n)
    cars.lathe(mb, [(rr - 0.012, h * 0.97), (rr - 0.04, h * 0.9)], 'rim', n=n)
    # spokes: five pairs, each a tapered blade from hub to lip, set back from the face
    hub = 0.075
    zf = h * 0.86
    for k in range(5):
        for dk in (-0.13, 0.13):
            a = 2 * math.pi * k / 5 + dk
            a2 = 2 * math.pi * k / 5 + dk * 0.35
            c0 = V((zf - 0.035, math.cos(a2) * hub, math.sin(a2) * hub))
            c1 = V((zf - 0.005, math.cos(a) * (rr - 0.04), math.sin(a) * (rr - 0.04)))
            t = V((0, -math.sin(a), math.cos(a)))
            w0, w1 = 0.022, 0.012
            depth = V((-0.03, 0, 0))
            q = [c0 - t * w0, c0 + t * w0, c1 + t * w1, c1 - t * w1]
            mb.quad(*q, 'rim', nrm=V((1, 0, 0)))
            mb.quad(*[x + depth for x in q[::-1]], 'rim', nrm=V((-1, 0, 0)))
            for i in range(4):
                mb.quad(q[i], q[(i + 1) % 4], q[(i + 1) % 4] + depth, q[i] + depth, 'rim')
    mb.cyl((zf - 0.05, 0, 0), hub + 0.012, 0.05, 'rim', n=16) if False else None
    cars.lathe(mb, [(0.0, zf + 0.012), (0.035, zf + 0.012), (0.05, zf), (hub + 0.01, zf - 0.04)][::-1], 'rim', n=16)
    if not lib.LOD:
        # centre-lock nut: hexagon with a red safety pin
        for k in range(6):
            a0, a1 = 2 * math.pi * k / 6, 2 * math.pi * (k + 1) / 6
            p = lambda a, x: V((x, math.cos(a) * 0.045, math.sin(a) * 0.045))
            mb.quad(p(a0, zf + 0.012), p(a1, zf + 0.012), p(a1, zf + 0.04), p(a0, zf + 0.04), 'titanium', nrm=V((0, math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2))))
        mb.poly([V((zf + 0.04, math.cos(2 * math.pi * k / 6) * 0.045, math.sin(2 * math.pi * k / 6) * 0.045)) for k in range(6)], 'titanium')
        mb.box(V((zf + 0.045, 0, 0.02)), (0.01, 0.01, 0.03), 'lightr')
    # disc: a ring with drilled holes, a dark bell
    dr = rr - 0.035
    cars.lathe(mb, [(0.1, 0.0), (dr, 0.0), (dr, 0.034), (0.1, 0.034)], 'ceramic', n=n)
    if not lib.LOD:
        for k in range(36):
            a = 2 * math.pi * k / 36
            for rad in (dr * 0.72, dr * 0.86):
                aa = a + (0.08 if rad > dr * 0.8 else 0)
                c = V((0.035, math.cos(aa) * rad, math.sin(aa) * rad))
                mb.poly([c + V((0, math.cos(b) * 0.007, math.sin(b) * 0.007)) for b in [2 * math.pi * j / 6 for j in range(6)]], 'mesh')
    cars.lathe(mb, [(0.06, 0.02), (0.11, 0.02), (0.11, 0.08), (0.06, 0.1)], 'carbon', n=16)
    # caliper: a block over the top-rear of the disc, coloured, with a script
    cal = sp.get('caliper', 'caliper')
    for k in range(9):
        a0 = math.radians(55 + k * 7)
        a1 = math.radians(55 + (k + 1) * 7)
        for (x0, x1) in ((-0.03, 0.0), (0.035, 0.075)):
            ri, ro = dr - 0.07, dr + 0.012
            p = lambda a, rad, x: V((x, math.cos(a) * rad, math.sin(a) * rad))
            mb.quad(p(a0, ro, x0), p(a1, ro, x0), p(a1, ro, x1), p(a0, ro, x1), cal, nrm=V((0, math.cos(a0), math.sin(a0))))
            mb.quad(p(a0, ri, x1), p(a1, ri, x1), p(a1, ri, x0), p(a0, ri, x0), cal, nrm=-V((0, math.cos(a0), math.sin(a0))))
            mb.quad(p(a0, ri, x1 if x0 > 0 else x0), p(a1, ri, x1 if x0 > 0 else x0), p(a1, ro, x1 if x0 > 0 else x0), p(a0, ro, x1 if x0 > 0 else x0), cal, nrm=V((1 if x0 > 0 else -1, 0, 0)))
    mats = {k: material(k, f'car.{k}') for k in {x[1] for x in mb.faces}}
    return mb.build(name, mats)


# ------------------------------------------------------------------------------------ preview
if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = [a for a in argv if not a.startswith('--')] or ALL
    lib.reset()
    for i, n in enumerate(names):
        b, g = build_super(n, n)
        sp = SUPERS[n]
        tris = sum(len(p.vertices) - 2 for p in b.data.polygons)
        print('STATS', n, tris, 'tris')
        w = build_wheel(n + '_wheel', n)
        print('STATS', n + '_wheel', sum(len(p.vertices) - 2 for p in w.data.polygons), 'tris')
        wh = json.loads(b['car_json'])['wheels']
        for k, (x, y) in enumerate(wh):
            o = w if k == 0 else w.copy()
            if k:
                o.data = w.data
                bpy.context.scene.collection.objects.link(o)
            o.location = (x, y, sp['wr'])
            o.rotation_euler = (0, 0, math.pi if x < 0 else 0)
        # paint it for the preview
        m = bpy.data.materials.get('car.paint')
        if m:
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.02, 0.09, 0.32, 1) if n == 'stiletto' else (0.55, 0.02, 0.02, 1)
            m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.18
        if '--preview' in argv:
            out = os.path.join(lib.SRC, 'renders')
            for tag, yaw, pitch, dist in (('f', 0.62, 0.12, 7.0), ('r', math.pi - 0.62, 0.12, 7.0), ('s', math.pi / 2, 0.04, 7.2), ('c', 0.95, 0.3, 4.2)):
                lib.preview(os.path.join(out, f'sc{tag}_{n}.png'), lib.V((0, 0, 0.55)), dist, yaw=yaw, pitch=pitch, lens=45, res=(1000, 620), samples=48, engine='BLENDER_EEVEE')
        if i < len(names) - 1:
            lib.reset()
