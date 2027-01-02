"""Builds small street things piece by piece: every piece is a bmesh with a bevel and soft edges by angle, thrown into one big list of corners.
+z ahead, +y up, +x to the left of whoever holds or pushes it, 0 = ground, metres. Per corner as in tools/biscayne/life/gear.py, and besides: a hinge (y, z) for what turns, and how much it glows.
Level 1 (far) is built again with fewer sides, without bevels and without what is marked fine."""
import bpy, bmesh, math, numpy as np
from mathutils import Matrix, Vector, Euler
PI = math.pi

def srgb(h): return (h >> 16 & 255, h >> 8 & 255, h & 255)

class Kit:
    def __init__(s, lod): s.l = lod; s.P, s.N, s.C, s.M, s.H, s.T = [], [], [], [], [], []; s.k = 0; s.set(0x808080, 120); s.X = Matrix.Identity(4)
    def set(s, col, rough=120, own=0, part=0, hinge=(0, 0, 0, 0), glow=0): s.a = (srgb(col) if isinstance(col, int) else col, rough, own, part, hinge, glow); return s
    def n(s, k): return k if s.l == 0 else max(3, round(k * .45))
    def at(s, x=0, y=0, z=0, rx=0, ry=0, rz=0): s.X = Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'YXZ' if False else 'XYZ').to_matrix().to_4x4(); return s
    def home(s): s.X = Matrix.Identity(4); return s
    # ---- one finished bmesh into the list
    def put(s, bm, bevel=0, seg=2, angle=40, M=None, limit=None):
        if bevel and s.l == 0:
            e = [q for q in bm.edges if len(q.link_faces) == 2 and q.calc_face_angle(0) > math.radians(30)]
            if e: bmesh.ops.bevel(bm, geom=e, offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        if M is not None: bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        bmesh.ops.transform(bm, matrix=s.X, verts=bm.verts); bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if limit is None else None
        me = bpy.data.meshes.new('q'); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); me.calc_loop_triangles(); L = len(me.loops)
        if L:
            vi = np.empty(L, int); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.array([tuple(q.vector) for q in me.corner_normals]); T = np.array([tuple(t.loops) for t in me.loop_triangles], int)
            key = np.c_[co[vi].round(5), nr.round(2)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); s.raw(co[vi][first], nr[first], inv[T])
        bpy.data.meshes.remove(me)
    def raw(s, V, N, T): T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; c, r, own, part, h, g = s.a; m = len(V); s.P.append(V); s.N.append(N); s.C.append(np.tile((*c, r), (m, 1))); s.M.append(np.tile((part, 255, own, g), (m, 1))); s.H.append(np.tile(h, (m, 1))); s.T.append(T + s.k); s.k += m
    # ---- pieces
    def box(s, c, d, bevel=.008, rot=None, fine=False):
        if fine and s.l: return
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=d, verts=bm.verts); M = Matrix.Translation(c); M = M @ Euler(rot).to_matrix().to_4x4() if rot else M; s.put(bm, min(bevel, min(d) * .45), M=M)
    def cyl(s, a, b, r, r2=None, n=12, caps=True, fine=False, bevel=0):
        if fine and s.l: return
        a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=caps, segments=s.n(n), radius1=r, radius2=r if r2 is None else r2, depth=d.length); s.put(bm, bevel, M=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    def tube(s, pts, r, n=8, fine=False, closed=False):
        """round bar along points, bent parts softened"""
        if fine and s.l: return
        P = [Vector(p) for p in pts]; n = s.n(n)
        if len(P) > 2 and s.l == 0 and not closed:
            Q = [P[0]]
            for i in range(1, len(P) - 1):
                a, b, c = P[i - 1], P[i], P[i + 1]; k = min(.35, .06 / max(.01, (b - a).length)); q = min(.35, .06 / max(.01, (c - b).length)); A, C = b.lerp(a, k), b.lerp(c, q); Q += [A, A.lerp(b, .5).lerp(b.lerp(C, .5), .5), C]
            P = Q + [P[-1]]
        m = len(P); V = []; up = Vector((.13, .27, .95)).normalized()
        for i, p in enumerate(P):
            d = (P[(i + 1) % m] - P[i - 1]) if closed else (P[min(m - 1, i + 1)] - P[max(0, i - 1)]); d.normalize(); u = d.cross(up)
            if u.length < .05: u = d.cross(Vector((1, 0, 0)))
            u.normalize(); w = d.cross(u); V.append([p + (u * math.cos(k / n * 2 * PI) + w * math.sin(k / n * 2 * PI)) * (r if not isinstance(r, (list, tuple)) else r[min(i, len(r) - 1)]) for k in range(n)])
        bm = bmesh.new(); W = [[bm.verts.new(q) for q in R] for R in V]
        for i in range(m if closed else m - 1):
            for k in range(n): bm.faces.new([W[i][k], W[i][(k + 1) % n], W[(i + 1) % m][(k + 1) % n], W[(i + 1) % m][k]])
        if not closed: bm.faces.new(W[0][::-1]); bm.faces.new(W[-1])
        s.put(bm, angle=50)
    def ring(s, c, R, r, n=28, m=8, axis='x', arc=(0, 2 * PI), flat=1.0):
        """a tyre or a hoop; axis = what it turns round"""
        n = max(10, s.n(n)); m = max(4, s.n(m)); full = arc[1] - arc[0] > 6.2; bm = bmesh.new(); W = []
        for i in range(n if full else n + 1):
            t = arc[0] + (arc[1] - arc[0]) * i / n; row = []
            for k in range(m):
                q = k / m * 2 * PI; R2 = R + math.cos(q) * r; h = math.sin(q) * r * flat; p = (h, R2 * math.cos(t), R2 * math.sin(t)); p = p if axis == 'x' else (p[1], p[0], p[2]) if axis == 'y' else (p[1], p[2], p[0]); row.append(bm.verts.new((c[0] + p[0], c[1] + p[1], c[2] + p[2])))
            W.append(row)
        for i in range(n):
            if not full and i + 1 > n: break
            for k in range(m): a, b = W[i], W[(i + 1) % len(W)]; bm.faces.new([a[k], a[(k + 1) % m], b[(k + 1) % m], b[k]])
        s.put(bm, angle=50)
    def ball(s, c, r, n=12, sq=(1, 1, 1), fine=False):
        if fine and s.l: return
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=max(5, s.n(n)), v_segments=max(4, s.n(n) // 2 + 1), radius=r); s.put(bm, M=Matrix.Translation(c) @ Matrix.Diagonal((*sq, 1)), angle=80)
    def turn(s, prof, c=(0, 0, 0), n=20, axis='y'):
        """a turned shape: [(radius, height), ...]"""
        n = max(6, s.n(n)); bm = bmesh.new(); W = []
        for r, h in prof: W.append([bm.verts.new((r * math.cos(k / n * 2 * PI), h, r * math.sin(k / n * 2 * PI))) for k in range(n)] if r > 1e-4 else [bm.verts.new((0, h, 0))])
        for a, b in zip(W, W[1:]):
            for k in range(n):
                f = [a[k % len(a)], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k % len(b)]]; f = list(dict.fromkeys(f))
                if len(f) > 2: bm.faces.new(f)
        M = Matrix.Translation(c); M = M if axis == 'y' else M @ Matrix.Rotation(PI / 2, 4, 'X' if axis == 'z' else 'Z'); s.put(bm, M=M, angle=38)
    def slab(s, outline, d, M=None, bevel=.004, fine=False):
        """an outline in x, y with thickness d along z (its middle at 0)"""
        if fine and s.l: return
        bm = bmesh.new(); v = [bm.verts.new((x, y, -d / 2)) for x, y in outline]; f = bm.faces.new(v); r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, d), verts=[q for q in r['geom'] if isinstance(q, bmesh.types.BMVert)]); s.put(bm, bevel, M=M)
    def sheet(s, G, two=True, thick=.004):
        """a skin through rows of points"""
        bm = bmesh.new(); W = [[bm.verts.new(p) for p in R] for R in G]
        for a, b in zip(W, W[1:]):
            for k in range(len(a) - 1): bm.faces.new([a[k], a[k + 1], b[k + 1], b[k]])
        if thick: bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
        s.put(bm, angle=60)
    def text(s, t, size, M, depth=.004, font=None, fine=False, align='CENTER'):
        """letters in the x, y plane of M, their face towards +z"""
        if fine and s.l: return
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = t; cu.size = size; cu.align_x = align; cu.align_y = 'CENTER'; cu.extrude = 0; cu.resolution_u = 2 if s.l == 0 else 1
        if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
        o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o); bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.translate(bm, vec=(0, 0, depth), verts=bm.verts)
        for f in bm.faces:
            if f.normal.z < 0: f.normal_flip()
        s.put(bm, M=M, limit=1); bpy.data.objects.remove(o)
    def done(s): return dict(p=np.concatenate(s.P), n=np.concatenate(s.N), c=np.concatenate(s.C), m=np.concatenate(s.M), h=np.concatenate(s.H), i=np.concatenate(s.T))
