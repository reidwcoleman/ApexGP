# Lays a sculpt's surface out flat for painting: blender -b -P unwrap.py -- in.bin out.bin   (called by cast.mjs)
# in: uint32 points, triangles; float32 xyz; uint32 corners; float32 how much finer than the rest each triangle is to be painted
# Pieces are grown over neighbouring triangles that face much the same way, small ones are given to a neighbour, each is laid flat as seen from
# its front, and Blender packs them.
import bpy, sys, heapq, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
b = open(src, 'rb').read(); n, t = (int(v) for v in np.frombuffer(b, np.uint32, 2)); o = 8
P = np.frombuffer(b, np.float32, n * 3, o).reshape(-1, 3).astype(np.float64); o += n * 12
I = np.frombuffer(b, np.uint32, t * 3, o).reshape(-1, 3).astype(np.int64); o += t * 12
S = np.frombuffer(b, np.float32, t, o)
e1 = P[I[:, 1]] - P[I[:, 0]]; e2 = P[I[:, 2]] - P[I[:, 0]]; C = np.cross(e1, e2); A = np.linalg.norm(C, axis=1) + 1e-14; N = C / A[:, None]
edge = {}; near = [[] for _ in range(t)]
for f in range(t):
    for k in range(3):
        a, c = int(I[f, k]), int(I[f, (k + 1) % 3]); key = (a, c) if a < c else (c, a); q = edge.get(key)
        if q is None: edge[key] = f
        else: w = float(np.linalg.norm(P[a] - P[c])); near[f].append((q, w)); near[q].append((f, w))
Nl = N.tolist(); Al = A.tolist(); of = [-1] * t; charts = []
def grow(limit, free):
    for s in free:
        if of[s] >= 0: continue
        c = len(charts); m = [Nl[s][k] * Al[s] for k in range(3)]; L = [s]; of[s] = c; h = []
        def push(f):
            for g, _ in near[f]:
                if of[g] < 0: l = (m[0] ** 2 + m[1] ** 2 + m[2] ** 2) ** 0.5 or 1; heapq.heappush(h, (1 - (Nl[g][0] * m[0] + Nl[g][1] * m[1] + Nl[g][2] * m[2]) / l, g))
        push(s)
        while h:
            _, g = heapq.heappop(h)
            if of[g] >= 0: continue
            l = (m[0] ** 2 + m[1] ** 2 + m[2] ** 2) ** 0.5 or 1
            if (Nl[g][0] * m[0] + Nl[g][1] * m[1] + Nl[g][2] * m[2]) / l < limit: continue
            of[g] = c; L.append(g)
            for k in range(3): m[k] += Nl[g][k] * Al[g]
            push(g)
        charts.append([L, np.array(m)])
grow(0.56, np.argsort(-A).tolist())
# the small ones go to whichever neighbour they share most with, so long as they can still be seen from its front
for limit, small in ((0.4, 60), (0.25, 40), (0.16, 24)):
    for c in sorted(range(len(charts)), key=lambda c: len(charts[c][0])):
        L, m = charts[c]
        if not L or len(L) > small: continue
        w = {}
        for f in L:
            for g, d in near[f]:
                if of[g] != c: w[of[g]] = w.get(of[g], 0) + d
        for q, _ in sorted(w.items(), key=lambda v: -v[1]):
            a = charts[q][1] + m; a = a / (np.linalg.norm(a) or 1)
            if (N[L] @ a).min() > limit and (N[charts[q][0]] @ a).min() > min(limit, 0.3):
                for f in L: of[f] = q
                charts[q][0] += L; charts[q][1] = charts[q][1] + m; charts[c][0] = []; break
uv = np.zeros((t, 3, 2)); k = 0
for L, m in charts:
    if not L: continue
    z = m / (np.linalg.norm(m) or 1); x = np.cross([0, 1, 0] if abs(z[1]) < 0.9 else [0, 0, 1], z); x /= np.linalg.norm(x); y = np.cross(z, x); q = P[I[L]]
    U = np.stack([q @ x, q @ y], -1) * float(S[L[0]])
    U -= U.reshape(-1, 2).min(0); uv[L] = U + [(k % 64) * 1.1, (k // 64) * 1.1]; k += 1
uv *= 0.05
for q in list(bpy.data.objects): bpy.data.objects.remove(q)
me = bpy.data.meshes.new('m'); me.vertices.add(t * 3); me.vertices.foreach_set('co', P[I].astype(np.float32).ravel())
# (each piece its own mesh island: points are shared inside a piece and nowhere else)
me.loops.add(t * 3); me.loops.foreach_set('vertex_index', np.arange(t * 3, dtype=np.int32)); me.polygons.add(t); me.polygons.foreach_set('loop_start', np.arange(0, t * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
me.uv_layers.new(); me.uv_layers.active.data.foreach_set('uv', uv.astype(np.float32).ravel())
import bmesh
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); first = {}; swap = {}
for f in range(t):
    for j in range(3):
        key = (of[f], int(I[f, j])); v = bm.verts[f * 3 + j]
        if key in first: swap[v] = first[key]
        else: first[key] = v
bmesh.ops.weld_verts(bm, targetmap=swap); lay = bm.loops.layers.uv.active
tag = bm.faces.layers.int.new('was')
bm.to_mesh(me); same = len(me.polygons) == t; bm.free()
assert same, 'welding lost a face'
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=0.003, shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
r = np.empty(t * 6, np.float32); me.uv_layers.active.data.foreach_get('uv', r)
# (welding may start a face from another of its corners: put each back to begin where it did)
vi = np.empty(t * 3, np.int32); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi].reshape(t, 3, 3)
r = r.reshape(t, 3, 2); want = P[I].astype(np.float32); best = np.argmin([np.abs(np.roll(co, -s, 1) - want).sum((1, 2)) for s in range(3)], 0); fix = np.stack([np.roll(r, -s, 1) for s in range(3)])[best, np.arange(t)]
assert np.abs(np.stack([np.roll(co, -s, 1) for s in range(3)])[best, np.arange(t)] - want).max() < 1e-4, 'faces were put in another order'
open(out, 'wb').write(np.clip(fix, 0, 1).astype(np.float32).tobytes()); print('pieces', k)
