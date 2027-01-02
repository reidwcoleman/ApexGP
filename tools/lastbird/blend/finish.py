# How the arms are finished and packed (run inside guns.py). Each corner of each face knows: what it is made of, whether it is on a
# real edge (the narrow faces a bevel leaves, which hands and slings rub bare), and how much of the light it is kept from.
CLS = dict(coat=0, poly=1, wood=2, rubber=3, steel=4, brass=5, paint=6, glove=7, cloth=8, pad=9)
def kind_of(m):
    for n, k in (('poly', 'poly'), ('fde', 'poly'), ('bake_', 'poly'), ('ply', 'wood'), ('walnut', 'wood'), ('rubber', 'rubber'), ('bolt', 'steel'), ('steel', 'coat'), ('brass', 'brass'), ('paint', 'paint'), ('paintr', 'paint'), ('glass', 'paint'), ('lens', 'paint'), ('hazard', 'paint'), ('glove', 'glove'), ('cloth', 'cloth'), ('pad', 'pad'), ('palm', 'pad')):
        if globals().get(n) is m: return CLS[k]
    return getattr(m, 'cls', CLS['coat'] if m.metal > .5 else CLS['paint'])
def pack(parts, path, ao_reach=.045, rays=40, split=40):
    out, info, at, total = [], {}, 0, 0
    def put(a):
        nonlocal at
        b = a.tobytes(); pad = (4 - at % 4) % 4; out.append(b'\0' * pad + b); o = at + pad; at = o + len(b); return o
    rnd = random.Random(7); sph = []
    for k in range(rays): y = 1 - (k + .5) / rays; r = math.sqrt(1 - y * y); a = k * 2.39996; sph.append((r * math.cos(a), r * math.sin(a), y))
    for part in parts:
        P, N, C, R, A, idx = [], [], [], [], [], []; av, af = [], []
        for o, *_ in part.items + [(q, 0) for q in getattr(part, 'near', [])]:
            b = len(av); av += [v.co.copy() for v in o.data.vertices]; af += [[b + i for i in p.vertices] for p in o.data.polygons]
        tree = BVHTree.FromPolygons(av, af); reach = .02 if part.name.startswith('hand') else ao_reach
        for o, m, tint, soft in part.items:
            bm = bmesh.new(); bm.from_mesh(o.data)
            if not bm.faces: bm.free(); continue
            if not soft: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            whole = sum(f.calc_area() for f in bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='EAR_CLIP'); torn = sum(1 for e in bm.edges if len(e.link_faces) != 2)
            if not soft and torn: print(f'HOLE {part.name}: {torn} open edges')
            if abs(sum(f.calc_area() for f in bm.faces) - whole) > whole * .004 + 1e-7: print(f'LOST {part.name}: {whole:.6f}')
            edge = {}; la = bm.faces.layers.float.new('e')
            if not soft:
                for f in bm.faces:   # how tight the turn is across the face: its bends over its width
                    L = max(e.calc_length() for e in f.edges); w = 2 * f.calc_area() / max(L, 1e-9); t = 0
                    for e in f.edges:
                        if len(e.link_faces) == 2 and e.calc_length() > L * .55 and e.is_convex: t = max(t, e.calc_face_angle(0))
                    edge[f] = max(0., min(1., (t / max(w, 2e-4) - 200) / 380))
                for f in bm.faces: f[la] = edge[f]
                if not LITE:   # (long faces cut across every 22 mm, for the shade to fall where it does)
                    zs = [v.co.z for v in bm.verts]
                    for f in bm.faces: f[la] = edge[f]
                    for k in range(math.ceil(min(zs) / .022), math.floor(max(zs) / .022) + 1): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=(0, 0, k * .022 + .0003), plane_no=(0, 0, 1))
                    bmesh.ops.triangulate(bm, faces=bm.faces); edge = {f: f[la] for f in bm.faces}
                bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) == 2 and (e.calc_face_angle(0) > math.radians(split) or (e.calc_face_angle(0) > math.radians(24) and max(f[la] for f in e.link_faces) < .15))])
                edge = {f: f[bm.faces.layers.float['e']] for f in bm.faces} if not LITE else {f: 0 for f in bm.faces}
            bm.normal_update(); seen = {}; cls = kind_of(m)
            for i, v in enumerate(bm.verts): v.index = i
            vals = []
            for v in bm.verts:
                n = Vector()
                for f in v.link_faces: n += f.normal * f.calc_area()
                n = n.normalized() if n.length > 0 else v.normal; p = v.co; t = n.orthogonal().normalized(); b = n.cross(t); j = rnd.random() * 6.283; cj, sj = math.cos(j), math.sin(j); hit = 0.
                for x, y, z in sph:
                    d = t * (x * cj - y * sj) + b * (x * sj + y * cj) + n * z; h = tree.ray_cast(p + n * reach * .02, d, reach)
                    if h[0] is not None: hit += 1 - h[3] / reach
                vals.append((tuple(p), tuple(n), 1 - min(1, hit / rays * 1.5), tint(p) if tint else m.color))
            for f in bm.faces:
                e = edge.get(f, 0); q = int(e * 4 + .5)
                for l in f.loops:
                    k = (l.vert.index, q); i = seen.get(k)
                    if i is None:
                        p, n, ao, c = vals[l.vert.index]; i = seen[k] = len(P); g = 1 - (1 - ao) * m.grime; P.append(p); N.append(n); C.append([min(1, max(0, v * g)) for v in c]); A.append(ao); R.append((min(1, m.rough + (1 - ao) * .15), m.metal, q / 4, cls / 10))
                    idx.append(i)
            bm.free()
        P, N, C, R, A = (np.array(a, float) for a in (P, N, C, R, A)); lo, hi = P.min(0), P.max(0); n = len(P)
        p16 = np.zeros((n, 4), np.uint16); p16[:, :3] = np.round((P - lo) / np.maximum(hi - lo, 1e-9) * 65535); n8 = np.zeros((n, 4), np.int8); n8[:, :3] = np.round(N * 127)
        c8 = np.zeros((n, 4), np.uint8); c8[:, :3] = np.round(np.sqrt(C) * 255); c8[:, 3] = np.round(A * 255); r8 = np.round(np.clip(R, 0, 1) * 255).astype(np.uint8); ix = np.array(idx, np.uint32 if n > 65535 else np.uint16)
        info[part.name] = dict(n=n, i=len(idx), wide=n > 65535, lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), p=put(p16), nor=put(n8), c=put(c8), r=put(r8), idx=put(ix)); total += len(idx) // 3
        print(f'PART {part.name:12} {len(idx) // 3:6} triangles {n:6} points')
    open(path + '.raw', 'wb').write(b''.join(out)); open(path + '.json', 'w').write(json.dumps(info)); print('PACKED', total)
