"""Hard-surface kit for the IRONCLAD spacecraft.

Hull: a smooth lofted body from superellipse sections (monotone-cubic interpolated along the length,
arc-length parametrised around), so silhouettes curve instead of facet. Every other piece is laid onto
a hull in its (y, s) surface coordinates: raised armour plates with real seams and chamfers, kitbash in
the gaps (pipes, vents, tanks, radiator fins, hatches, RCS quads, sensor domes), lit window rows, decals.
Pieces are built into one bmesh with material "roles" so a ship becomes one mesh that bakes to one atlas."""
import bpy, bmesh, math, random, bisect
from mathutils import Vector, Matrix

TAU = 2 * math.pi

# ------------------------------------------------------------------ interpolation

def _pchip(xs, ys):
    n = len(xs)
    if n == 1:
        return lambda x: ys[0]
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        x = min(max(x, xs[0]), xs[-1])
        i = min(n - 2, max(0, bisect.bisect_right(xs, x) - 1))
        t = (x - xs[i]) / h[i]
        t2, t3 = t * t, t * t * t
        return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
                + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1])
    return f


class Hull:
    """keys: [(y, half_width, top_height, bottom_depth, z_centre, n_top, n_bottom[, x_centre])].
    n = superellipse exponent (2 round, 4 rounded box, 8 nearly square). Surface coords: y along the
    hull, s around it in [0,1): 0 = +x side, .25 = top centre, .5 = -x side, .75 = belly."""

    def __init__(self, keys, x0=0.0):
        ks = sorted(tuple(k) + ((x0,) if len(k) < 8 else ()) for k in keys)
        self.ys = [k[0] for k in ks]
        self.f = [_pchip(self.ys, [k[j] for k in ks]) for j in range(1, 8)]
        self.y0, self.y1 = self.ys[0], self.ys[-1]
        self._cache = {}

    def sec(self, y):
        w, ht, hb, zc, nt, nb, x0 = (f(y) for f in self.f)
        return max(w, 0.005), max(ht, 0.005), max(hb, 0.005), zc, max(nt, 1.2), max(nb, 1.2), x0

    def _table(self, y):
        key = round(y, 4)
        t = self._cache.get(key)
        if t:
            return t
        w, ht, hb, zc, nt, nb, x0 = self.sec(y)

        def raw(a):
            c, s = math.cos(a), math.sin(a)
            n = nt if s >= 0 else nb
            e = 2.0 / n
            return (w * math.copysign(abs(c) ** e, c), (ht if s >= 0 else hb) * math.copysign(abs(s) ** e, s))
        quads = []
        N = 48
        for q in range(4):
            angs = [(q + i / N) * math.pi / 2 for i in range(N + 1)]
            pts = [raw(a) for a in angs]
            cum = [0.0]
            for i in range(N):
                cum.append(cum[-1] + math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]))
            L = cum[-1] or 1e-6
            quads.append(([c / L for c in cum], pts, L))
        t = (quads, zc, x0)
        if len(self._cache) > 20000:
            self._cache.clear()
        self._cache[key] = t
        return t

    def perimeter(self, y):
        return sum(q[2] for q in self._table(y)[0])

    def pt(self, y, s, off=0.0):
        quads, zc, x0 = self._table(y)
        s = s % 1.0
        q = min(3, int(s * 4))
        f = s * 4 - q
        cum, pts, _ = quads[q]
        i = min(len(cum) - 2, max(0, bisect.bisect_right(cum, f) - 1))
        k = (f - cum[i]) / max(1e-9, cum[i + 1] - cum[i])
        x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k
        z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k
        p = Vector((x0 + x, y, zc + z))
        if off:
            p += self.nrm(y, s) * off
        return p

    def frame(self, y, s):
        """point, outward normal, tangent along the hull (+y), tangent around (+s)."""
        e = 0.002
        ya, yb = max(self.y0, y - 0.02), min(self.y1, y + 0.02)
        p = self.pt(y, s)
        ts = (self.pt(y, s + e) - self.pt(y, s - e))
        ty = (self.pt(yb, s) - self.pt(ya, s))
        if ts.length < 1e-9:
            ts = Vector((0, 0, 1))
        if ty.length < 1e-9:
            ty = Vector((0, 1, 0))
        n = ty.cross(ts)
        if n.length < 1e-9:
            n = Vector((math.cos(s * TAU), 0, math.sin(s * TAU)))
        n.normalize()
        ty = (ty - n * ty.dot(n)).normalized()
        ts.normalize()
        return p, n, ty, ts

    def nrm(self, y, s):
        return self.frame(y, s)[1]

    def matrix(self, y, s, off=0.0, spin=0.0):
        """local frame for a piece: x around, y along, z out."""
        p, n, ty, ts = self.frame(y, s)
        x = ty.cross(n).normalized()
        M = Matrix((x, ty, n)).transposed().to_4x4()
        M.translation = p + n * off
        if spin:
            M = M @ Matrix.Rotation(spin, 4, 'Z')
        return M


# ------------------------------------------------------------------ kit (one bmesh, material roles)

class Kit:
    def __init__(self, roles):
        """roles: list of materials; pieces reference them by index or name."""
        self.bm = bmesh.new()
        self.mats = list(roles)
        self.index = {m.name: i for i, m in enumerate(self.mats)}

    def role(self, r):
        if isinstance(r, int):
            return r
        if hasattr(r, 'name'):
            if r.name not in self.index:
                self.index[r.name] = len(self.mats); self.mats.append(r)
            return self.index[r.name]
        return self.index[r]

    def merge(self, sb, M=None, role=None, smooth=True):
        """Copy a small bmesh in, transformed. Faces keep their own material index unless role is given."""
        M = M or Matrix.Identity(4)
        flip = M.to_3x3().determinant() < 0
        vm = {}
        nv = self.bm.verts.new
        for v in sb.verts:
            vm[v] = nv(M @ v.co)
        r = self.role(role) if role is not None else None
        for f in sb.faces:
            vs = [vm[v] for v in f.verts]
            if flip:
                vs.reverse()
            try:
                nf = self.bm.faces.new(vs)
            except ValueError:
                continue
            nf.material_index = r if r is not None else f.material_index
            nf.smooth = smooth and f.smooth
        sb.free()

    def to_object(self, name, sharp=34):
        me = bpy.data.meshes.new(name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(sharp))
        return o


# ------------------------------------------------------------------ primitive builders (small bmesh, centred / base on z=0)

def _orient_out(bm, centre=None):
    c = centre if centre is not None else sum((v.co for v in bm.verts), Vector()) / max(1, len(bm.verts))
    for f in bm.faces:
        if f.normal.length and f.normal.dot(f.calc_center_median() - c) < 0:
            f.normal_flip()


def box(sx, sy, sz, bev=0.0, z0=None, mi=0):
    """box of full size (sx, sy, sz); base at z0 (default centred)."""
    sb = bmesh.new()
    bmesh.ops.create_cube(sb, size=1.0)
    bmesh.ops.scale(sb, vec=(sx, sy, sz), verts=sb.verts)
    if bev > 0:
        bmesh.ops.bevel(sb, geom=list(sb.edges), offset=min(bev, 0.45 * min(sx, sy, sz)), offset_type='OFFSET',
                        segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
    if z0 is not None:
        bmesh.ops.translate(sb, vec=(0, 0, z0 + sz / 2), verts=sb.verts)
    for f in sb.faces:
        f.material_index = mi
    return sb


def cyl(r1, r2, h, seg=16, z0=0.0, mi=0, cap=True, axis='z'):
    sb = bmesh.new()
    bmesh.ops.create_cone(sb, cap_ends=cap, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
    bmesh.ops.translate(sb, vec=(0, 0, z0 + h / 2), verts=sb.verts)
    if axis == 'y':
        bmesh.ops.rotate(sb, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'), verts=sb.verts)
    elif axis == 'x':
        bmesh.ops.rotate(sb, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=sb.verts)
    for f in sb.faces:
        f.material_index = mi
    return sb


def sphere(r, seg=16, rings=8, mi=0, sz=1.0):
    sb = bmesh.new()
    bmesh.ops.create_uvsphere(sb, u_segments=seg, v_segments=rings, radius=r)
    if sz != 1.0:
        bmesh.ops.scale(sb, vec=(1, 1, sz), verts=sb.verts)
    for f in sb.faces:
        f.material_index = mi
    return sb


def torus(R_, r, seg=24, rseg=8, mi=0):
    """ring in the XY plane."""
    sb = bmesh.new()
    rings = []
    for i in range(seg):
        a = i / seg * TAU
        ring = []
        for j in range(rseg):
            b = j / rseg * TAU
            rr = R_ + r * math.cos(b)
            ring.append(sb.verts.new((rr * math.cos(a), rr * math.sin(a), r * math.sin(b))))
        rings.append(ring)
    for i in range(seg):
        a, b = rings[i], rings[(i + 1) % seg]
        for j in range(rseg):
            k = (j + 1) % rseg
            f = sb.faces.new((a[j], b[j], b[k], a[k]))
            f.material_index = mi
    sb.normal_update()
    for f in sb.faces:
        c = f.calc_center_median()
        ax = Vector((c.x, c.y, 0)).normalized() * R_
        if f.normal.dot(c - ax) < 0:
            f.normal_flip()
    return sb


def tube(path, r, seg=8, mi=0):
    """a pipe along a polyline of Vectors (local), open ends capped."""
    sb = bmesh.new()
    rings = []
    for i, p in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = t.orthogonal().normalized(); b = t.cross(a)
        rings.append([sb.verts.new(p + (a * math.cos(k / seg * TAU) + b * math.sin(k / seg * TAU)) * r) for k in range(seg)])
    for ra, rb in zip(rings, rings[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            sb.faces.new((ra[k], ra[j], rb[j], rb[k])).material_index = mi
    sb.faces.new(list(reversed(rings[0]))).material_index = mi
    sb.faces.new(rings[-1]).material_index = mi
    sb.normal_update()
    for i, f in enumerate(sb.faces):
        c = f.calc_center_median()
        # nearest path point
        q = min(path, key=lambda p: (p - c).length)
        if f.normal.dot(c - q) < 0 and len(f.verts) == 4:
            f.normal_flip()
    return sb


def join(*sbs):
    out = bmesh.new()
    for sb in sbs:
        if isinstance(sb, tuple):
            sb, M = sb
        else:
            M = Matrix.Identity(4)
        vm = {v: out.verts.new(M @ v.co) for v in sb.verts}
        flip = M.to_3x3().determinant() < 0
        for f in sb.faces:
            vs = [vm[v] for v in f.verts]
            if flip:
                vs.reverse()
            try:
                nf = out.faces.new(vs); nf.material_index = f.material_index; nf.smooth = f.smooth
            except ValueError:
                pass
        sb.free()
    return out


def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=None):
    M = Matrix.Translation((x, y, z)) @ (Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X'))
    if s is not None:
        if isinstance(s, (int, float)):
            s = (s, s, s)
        M = M @ Matrix.Diagonal((*s, 1))
    return M


# ------------------------------------------------------------------ hull surfaces

def hull_mesh(H, rings=48, seg=64, y0=None, y1=None, cap0=True, cap1=True, mi=0, cluster=0.5, cap_mi=None):
    """the hull skin. rings cluster toward the ends (curvature lives there)."""
    y0 = H.y0 if y0 is None else y0
    y1 = H.y1 if y1 is None else y1
    sb = bmesh.new()
    ys = []
    for i in range(rings + 1):
        t = i / rings
        t = (1 - cluster) * t + cluster * (0.5 - 0.5 * math.cos(math.pi * t))
        ys.append(y0 + (y1 - y0) * t)
    R_ = [[sb.verts.new(H.pt(y, j / seg)) for j in range(seg)] for y in ys]
    for a, b in zip(R_, R_[1:]):
        for j in range(seg):
            k = (j + 1) % seg
            sb.faces.new((a[j], b[j], b[k], a[k])).material_index = mi
    cm = mi if cap_mi is None else cap_mi
    if cap0:
        sb.faces.new(R_[0]).material_index = cm
    if cap1:
        sb.faces.new(list(reversed(R_[-1]))).material_index = cm
    sb.normal_update()
    # orient against the hull axis
    for f in sb.faces:
        c = f.calc_center_median()
        w, ht, hb, zc, nt, nb, x0 = H.sec(c.y)
        d = c - Vector((x0, c.y, zc))
        if len(f.verts) > 4:
            d = Vector((0, -1 if abs(c.y - y0) < abs(c.y - y1) else 1, 0))
        if f.normal.dot(d) < 0:
            f.normal_flip()
    return sb


def patch(H, y0, y1, s0, s1, off=0.0, thick=0.1, ch=None, mi=0, step=0.45, sstep=None):
    """A raised plate conforming to the hull over [y0,y1]x[s0,s1] (s may wrap), with chamfered top edges."""
    ch = thick * 0.6 if ch is None else ch
    sb = bmesh.new()
    per = H.perimeter((y0 + y1) / 2)
    arc = (s1 - s0) * per
    nv = max(2, int(abs(y1 - y0) / step) + 1)
    nu = max(2, int(arc / (sstep or step * 0.6)) + 1)
    dsy = min(ch, (y1 - y0) * 0.3)
    dss = min(ch / max(per, 1e-3), (s1 - s0) * 0.3)

    def grid(ya, yb, sa, sbb, o):
        return [[sb.verts.new(H.pt(ya + (yb - ya) * i / (nv - 1), sa + (sbb - sa) * j / (nu - 1), o)) for j in range(nu)] for i in range(nv)]
    top = grid(y0 + dsy, y1 - dsy, s0 + dss, s1 - dss, off + thick)
    bot = grid(y0, y1, s0, s1, off)
    for i in range(nv - 1):
        for j in range(nu - 1):
            sb.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1])).material_index = mi
    loops_t = [row[0] for row in top] + top[-1][1:] + [row[-1] for row in reversed(top)][1:] + list(reversed(top[0]))[1:-1]
    loops_b = [row[0] for row in bot] + bot[-1][1:] + [row[-1] for row in reversed(bot)][1:] + list(reversed(bot[0]))[1:-1]
    n = len(loops_t)
    for k in range(n):
        a, b = k, (k + 1) % n
        try:
            sb.faces.new((loops_b[a], loops_b[b], loops_t[b], loops_t[a])).material_index = mi
        except ValueError:
            pass
    sb.normal_update()
    return sb


def _nearest_s(H, y, c, s0, s1, n=12):
    best, bs = 1e9, s0
    for i in range(n + 1):
        s = s0 + (s1 - s0) * i / n
        d = (H.pt(y, s) - c).length
        if d < best:
            best, bs = d, s
    return bs


def plates(K, H, y0, y1, s0, s1, ny, ns, mi, gap=0.06, off=0.0, thick=0.08, skip=0.12, rnd=None, jitter=0.25,
           trench=None, holes=None, raise_var=0.5, xf=None):
    """Lay a grid of armour plates; return list of open cells (y0,y1,s0,s1) for kitbash.
    trench: list of (s_centre, s_halfwidth) strips kept open along the full length."""
    rnd = rnd or random.Random(1)
    per = H.perimeter((y0 + y1) / 2)
    gs = gap / max(per, 1e-3)
    # irregular cut lines
    ycuts = [y0] + sorted(y0 + (y1 - y0) * (i + (rnd.random() - 0.5) * jitter) / ny for i in range(1, ny)) + [y1]
    scuts = [s0] + sorted(s0 + (s1 - s0) * (j + (rnd.random() - 0.5) * jitter) / ns for j in range(1, ns)) + [s1]
    open_cells = []
    for i in range(ny):
        j = 0
        while j < ns:
            span = 1
            if j + 1 < ns and rnd.random() < 0.3:
                span = 2
            a0, a1 = scuts[j], scuts[min(ns, j + span)]
            b0, b1 = ycuts[i], ycuts[i + 1]
            j += span
            cell = (b0 + gap / 2, b1 - gap / 2, a0 + gs / 2, a1 - gs / 2)
            # carve trenches
            pieces = [(cell[2], cell[3])]
            for (tc, tw) in (trench or []):
                nxt = []
                for (p0, p1) in pieces:
                    if p1 <= tc - tw or p0 >= tc + tw:
                        nxt.append((p0, p1))
                    else:
                        if p0 < tc - tw - gs:
                            nxt.append((p0, tc - tw))
                        if p1 > tc + tw + gs:
                            nxt.append((tc + tw, p1))
                        open_cells.append((cell[0], cell[1], max(p0, tc - tw), min(p1, tc + tw), H))
                pieces = nxt
            for (p0, p1) in pieces:
                if rnd.random() < skip:
                    open_cells.append((cell[0], cell[1], p0, p1, H))
                    continue
                t = thick * (1 + (rnd.random() - 0.5) * raise_var)
                if (cell[1] - cell[0]) < 0.08 or (p1 - p0) * per < 0.08:
                    continue
                r_ = rnd.choice(mi) if isinstance(mi, (list, tuple)) else mi
                K.merge(patch(H, cell[0], cell[1], p0, p1, off=off, thick=t, mi=0), xf, role=r_)
                # a few plates get a second, smaller doubler plate
                if rnd.random() < 0.18 and (cell[1] - cell[0]) > 0.8:
                    m0 = cell[0] + (cell[1] - cell[0]) * 0.2; m1 = cell[1] - (cell[1] - cell[0]) * 0.2
                    q0 = p0 + (p1 - p0) * 0.2; q1 = p1 - (p1 - p0) * 0.2
                    K.merge(patch(H, m0, m1, q0, q1, off=off + t, thick=t * 0.5, mi=0), xf, role=r_)
    if holes is not None:
        holes.extend(open_cells)
    return open_cells


# ------------------------------------------------------------------ kitbash

def greeble_piece(kind, s, rnd, dark=1, metal=2, light=None):
    """One kit piece in a local frame (x around, y along, z out), base on z=0, roughly s across."""
    if kind == 'boxes':
        parts = []
        h = 0
        for k in range(1 + rnd.randint(0, 2)):
            sx = s * (0.5 + rnd.random() * 0.6) * (0.7 ** k); sy = s * (0.6 + rnd.random() * 0.9) * (0.75 ** k); sz = s * (0.1 + rnd.random() * 0.2)
            parts.append((box(sx, sy, sz, bev=sz * 0.2, z0=h, mi=dark if k % 2 == 0 else metal), T((rnd.random() - 0.5) * s * 0.2, (rnd.random() - 0.5) * s * 0.2, 0)))
            h += sz
        return join(*parts)
    if kind == 'pipes':
        n = 2 + rnd.randint(0, 3); r = s * (0.04 + rnd.random() * 0.04); L = s * (1.5 + rnd.random() * 2.5)
        parts = [(cyl(r, r, L, 8, mi=metal, axis='y'), T(x=(k - (n - 1) / 2) * r * 2.6, y=-L / 2, z=r * 1.1)) for k in range(n)]
        for b in range(2 + int(L / s)):
            parts.append((box(n * r * 2.8, r * 1.2, r * 2.6, z0=0, mi=dark), T(y=-L / 2 + (b + 0.5) * L / (2 + int(L / s)))))
        return join(*parts)
    if kind == 'vent':
        w, l = s * (0.5 + rnd.random() * 0.4), s * (0.7 + rnd.random() * 0.6)
        parts = [(box(w, l, s * 0.08, bev=s * 0.02, z0=0, mi=dark), Matrix.Identity(4))]
        n = 4 + rnd.randint(0, 5)
        for k in range(n):
            parts.append((box(w * 0.86, l / n * 0.45, s * 0.03, z0=0, mi=metal), T(y=-l / 2 + (k + 0.5) * l / n, z=s * 0.07, rx=0.5)))
        return join(*parts)
    if kind == 'tank':
        r = s * (0.18 + rnd.random() * 0.12); L = s * (0.8 + rnd.random())
        return join((cyl(r, r, L, 16, mi=metal, axis='y'), T(y=-L / 2, z=r)), (sphere(r, 16, 8, mi=metal), T(y=-L / 2, z=r)), (sphere(r, 16, 8, mi=metal), T(y=L / 2, z=r)),
                    (box(r * 2.2, r * 0.6, r, z0=0, mi=dark), T(y=-L * 0.3)), (box(r * 2.2, r * 0.6, r, z0=0, mi=dark), T(y=L * 0.3)))
    if kind == 'dome':
        r = s * (0.18 + rnd.random() * 0.15)
        return join((cyl(r * 1.3, r * 1.4, r * 0.4, 16, mi=dark), Matrix.Identity(4)), (sphere(r, 16, 8, mi=metal, sz=0.7), T(z=r * 0.4)))
    if kind == 'fins':
        n = 4 + rnd.randint(0, 6); h = s * (0.2 + rnd.random() * 0.3); l = s * (0.6 + rnd.random() * 0.6)
        parts = [(box(n * s * 0.09, l, s * 0.05, z0=0, mi=dark), Matrix.Identity(4))]
        for k in range(n):
            parts.append((box(s * 0.025, l * 0.95, h, z0=s * 0.05, mi=metal), T(x=(k - (n - 1) / 2) * s * 0.09)))
        return join(*parts)
    if kind == 'hatch':
        w, l = s * (0.4 + rnd.random() * 0.4), s * (0.5 + rnd.random() * 0.5)
        return join((box(w, l, s * 0.05, bev=s * 0.015, z0=0, mi=metal), Matrix.Identity(4)),
                    (cyl(s * 0.03, s * 0.03, w * 0.3, 8, mi=dark, axis='x'), T(x=-w * 0.15, y=-l / 2 + s * 0.04, z=s * 0.05)),
                    (box(w * 0.3, s * 0.04, s * 0.03, z0=s * 0.05, mi=dark), T(y=l / 2 - s * 0.08)))
    if kind == 'rcs':
        b = s * 0.25
        parts = [(box(b, b, b * 0.6, bev=b * 0.1, z0=0, mi=dark), Matrix.Identity(4))]
        for ax, rot in ((Vector((1, 0, 0)), T(rz=-math.pi / 2)), (Vector((-1, 0, 0)), T(rz=math.pi / 2)), (Vector((0, 1, 0)), T())):
            parts.append((cyl(b * 0.12, b * 0.2, b * 0.25, 8, mi=metal), T(x=ax.x * b * 0.5, y=ax.y * b * 0.5, z=b * 0.3) @ T(rx=-math.pi / 2) @ rot))
        return join(*parts)
    if kind == 'conduit':
        L = s * (1.2 + rnd.random() * 2); r = s * 0.05
        path = [Vector((0, -L / 2, 0)), Vector((0, -L / 2 + r * 3, r * 2)), Vector((0, L / 2 - r * 3, r * 2)), Vector((0, L / 2, 0))]
        return tube(path, r, 8, mi=metal)
    return box(s * 0.4, s * 0.4, s * 0.1, z0=0, mi=dark)


KINDS = ('boxes', 'boxes', 'boxes', 'pipes', 'pipes', 'vent', 'vent', 'tank', 'dome', 'fins', 'fins', 'hatch', 'rcs', 'conduit')


def scatter(K, H, cells, density, size, rnd, roles, kinds=KINDS, off=0.0, max_n=4000, along=True, xf=None):
    """Fill open cells with kit pieces aligned to the hull. roles: (dark, metal)."""
    dark, metal = K.role(roles[0]), K.role(roles[1])
    n_total = 0
    for cell in cells:
        y0, y1, s0, s1 = cell[:4]
        HH = cell[4] if len(cell) > 4 else H
        per = HH.perimeter((y0 + y1) / 2)
        area = abs(y1 - y0) * abs(s1 - s0) * per
        n = int(area * density + rnd.random())
        for _ in range(n):
            if n_total >= max_n:
                return
            y = y0 + (y1 - y0) * (0.12 + 0.76 * rnd.random())
            s = s0 + (s1 - s0) * (0.12 + 0.76 * rnd.random())
            w_avail = min(abs(y1 - y0), abs(s1 - s0) * per)
            sz = min(size * (0.5 + rnd.random()), w_avail * 0.8)
            if sz < 0.03:
                continue
            k = rnd.choice(kinds)
            sb = greeble_piece(k, sz, rnd, dark=dark, metal=metal)
            M = HH.matrix(y, s, off, spin=0 if along else rnd.choice((0, math.pi / 2)))
            if not along and rnd.random() < 0.5:
                M = M @ T(rz=math.pi / 2)
            K.merge(sb, (xf @ M) if xf is not None else M)
            n_total += 1


def windows(K, H, y0, y1, s, mi, rnd, size=0.06, gap=0.05, off=0.0, prob=0.7, run=(3, 9), tall=1.4, rows=1, row_gap=None):
    """Lit window rows along the hull at surface coordinate s."""
    per = H.perimeter((y0 + y1) / 2)
    row_gap = row_gap or size * 2.2
    for r in range(rows):
        sr = s + r * row_gap / per
        y = y0
        while y < y1:
            n = rnd.randint(*run)
            lit = rnd.random() < prob
            for k in range(n):
                if y > y1:
                    break
                if lit and rnd.random() < 0.9:
                    K.merge(box(size, size * 0.7, size * tall * 0.5, z0=0, mi=0), H.matrix(y, sr, off - size * 0.2), role=mi)
                y += size + gap
            y += (size + gap) * rnd.randint(1, 4)


def text_bm(txt, size, depth=0.004, mi=0):
    """Flat extruded lettering in the local XY plane, reading along +X, facing +Z."""
    cu = bpy.data.curves.new('Decal', 'FONT')
    cu.body = txt
    cu.size = size
    cu.extrude = depth
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    ob = bpy.data.objects.new('DecalTmp', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    sb = bmesh.new(); sb.from_mesh(me)
    bmesh.ops.translate(sb, vec=(0, 0, depth), verts=sb.verts)
    for f in sb.faces:
        f.material_index = mi; f.smooth = False
    bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)
    return sb


def decal(K, H, txt, y, s, size, mi, off=0.0, rot=0.0):
    """Lettering laid on the hull, reading along the hull (+y) unless rotated."""
    sb = text_bm(txt, size)
    M = H.matrix(y, s, off + 0.004) @ T(rz=math.pi / 2 + rot)
    K.merge(sb, M, role=mi, smooth=False)


# ------------------------------------------------------------------ wings

def wing(span, root, tip, sweep, t_root, t_tip, mi=0, stations=5, seg=14, twist=0.0, dihedral=0.0, side=1, f0=0.0, f1=1.0):
    """Tapered wing with a NACA-style section. Root chord centred on y=0 at x=0; LE moves by `sweep`
    (+ = swept back) at the tip; dihedral = tip height. Returns a convex small bmesh."""
    sb = bmesh.new()
    secs = []
    for k in range(stations):
        f = f0 + (f1 - f0) * k / (stations - 1)
        x = side * span * f
        c = root + (tip - root) * f
        yle = -root / 2 + sweep * f
        z = dihedral * f
        t = t_root + (t_tip - t_root) * f
        ring = []
        for i in range(seg):
            u = i / seg
            # around the section: upper surface LE->TE then lower TE->LE
            xx = (1 - math.cos(math.pi * (2 * u if u < 0.5 else 2 - 2 * u))) / 2
            yt = 5 * t * (0.2969 * math.sqrt(max(xx, 0)) - 0.126 * xx - 0.3516 * xx ** 2 + 0.2843 * xx ** 3 - 0.1036 * xx ** 4)
            zz = yt if u < 0.5 else -yt
            ring.append(sb.verts.new((x, yle + xx * c, z + zz * c)))
        secs.append(ring)
    for a, b in zip(secs, secs[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            sb.faces.new((a[i], a[j], b[j], b[i])).material_index = mi
    sb.faces.new(secs[0]).material_index = mi
    sb.faces.new(list(reversed(secs[-1]))).material_index = mi
    sb.normal_update()
    # orient: away from the chord line of that station
    for f in sb.faces:
        c = f.calc_center_median()
        fx = min(1, max(0, abs(c.x) / max(span, 1e-6)))
        cl = Vector((c.x, c.y, dihedral * fx))
        d = c - cl
        if len(f.verts) > 4:
            d = Vector((side * (1 if abs(fx - f1) < abs(fx - f0) else -1), 0, 0))
        if f.normal.dot(d) < 0:
            f.normal_flip()
    return sb


# ------------------------------------------------------------------ engines

def engine(K, M, r, length, roles, petals=0, glow_mat=None, name=None, parent=None, rings=3):
    """Engine nozzle pointing +y (exhaust toward +y) at matrix M. roles: dict hull/dark/metal/heat.
    Returns the separate glow object (named `name`) for the game to animate."""
    h, dk, mt, ht = (K.role(roles[k]) for k in ('hull', 'dark', 'metal', 'heat'))
    # housing with banding
    K.merge(cyl(r * 1.12, r * 1.18, length * 0.55, 32, mi=h, cap=False, axis='y'), M @ T(y=-length * 0.1))
    for k in range(rings):
        K.merge(cyl(r * 1.22, r * 1.22, length * 0.06, 32, mi=mt, axis='y'), M @ T(y=-length * 0.05 + k * length * 0.16))
    # the bell: outer heat-tinted, inner dark
    K.merge(cyl(r * 1.15, r * 1.05, length * 0.5, 32, mi=ht, cap=False, axis='y'), M @ T(y=length * 0.45))
    K.merge(cyl(r * 0.98, r * 0.92, length * 0.5, 32, mi=dk, cap=False, axis='y'), M @ T(y=length * 0.45) @ T(s=(1, 1, 1)) @ T(rz=0))
    K.merge(torus(r * 1.1, r * 0.06, 32, 6, mi=ht), M @ T(y=length * 0.95, rx=math.pi / 2))
    # inner: no fan face. A dark liner with cooling rings, an injector plate ringed with ports, a short plug
    for k in range(4):
        K.merge(torus(r * (0.9 - k * 0.025), r * 0.022, 32, 5, mi=mt), M @ T(y=length * (0.82 - k * 0.12), rx=math.pi / 2))
    K.merge(cyl(r * 0.86, r * 0.86, length * 0.03, 32, mi=dk, axis='y'), M @ T(y=length * 0.28))
    for ring, n in ((0.62, 18), (0.36, 10)):
        for k in range(n):
            a = k / n * TAU
            K.merge(cyl(r * 0.05, r * 0.05, length * 0.04, 8, mi=mt, axis='y'), M @ T(math.cos(a) * r * ring, length * 0.3, math.sin(a) * r * ring))
    K.merge(cyl(r * 0.2, r * 0.05, length * 0.3, 16, mi=dk, axis='y'), M @ T(y=length * 0.31))
    # bolt ring and nozzle actuators on the housing
    for k in range(24):
        a = k / 24 * TAU
        K.merge(cyl(r * 0.035, r * 0.035, length * 0.03, 6, mi=mt, axis='y'), M @ T(math.cos(a) * r * 1.2, length * 0.17, math.sin(a) * r * 1.2))
    for k in range(4):
        a = k / 4 * TAU + math.pi / 4
        p0 = Vector((math.cos(a) * r * 1.22, length * 0.05, math.sin(a) * r * 1.22))
        p1 = Vector((math.cos(a) * r * 1.2, length * 0.62, math.sin(a) * r * 1.2))
        K.merge(tube([p0, p1], r * 0.05, 8, mi=mt), M)
        K.merge(cyl(r * 0.08, r * 0.08, length * 0.12, 8, mi=dk, axis='y'), M @ T(p0.x, length * 0.05, p0.z))
    if petals:
        for k in range(petals):
            a = k / petals * TAU
            K.merge(box(r * 2 * math.pi / petals * 0.92, length * 0.45, r * 0.05, z0=0, mi=ht),
                    M @ T(y=length * 0.95) @ T(ry=a) @ T(z=r * 1.05) @ T(rx=-0.12) @ T(y=length * 0.2))
    if glow_mat is not None:
        g = cyl(r * 0.9, r * 0.9, length * 0.02, 32, axis='y')
        me = bpy.data.meshes.new(name); g.to_mesh(me); g.free()
        me.materials.append(glow_mat)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        o.matrix_world = M @ T(y=length * 0.26)
        if parent:
            mw = o.matrix_world.copy(); o.parent = parent; o.matrix_world = mw
        return o
    return None


def lights_row(K, pts, r, mi):
    for p in pts:
        K.merge(sphere(r, 10, 5, mi=mi), T(*p))
