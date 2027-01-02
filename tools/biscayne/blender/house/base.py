"""The mason's tools for the house (runs inside Blender): meshes in the house's own metres (see src/biscayne/house/layout.json), furniture from Poly Haven, baked light, writing the file.
Per corner: p, n, uv, colour (a factor on the picture, up to 4) + layer, and four numbers: roughness factor (1 = as scanned), metal, wear (how much paint has gone), sort of surface (KIND)"""
import bpy, os, sys, json, math, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../../../..'); sys.path[:0] = [ROOT + '/tools/biscayne/blender/props', ROOT + '/tools/biscayne', HERE]
import kit, bx
from kit import V, unit, rot, RX, RY, RZ
SRC = ROOT + '/assets-src/biscayne/house/'; L = json.load(open(ROOT + '/src/biscayne/house/layout.json')); PIC = json.load(open(SRC + 'build/cells.json')); MEAN = np.array(PIC['mean'])
WOOD, SIDING, FLOOR, LINO, TIN, CONC, PLY, TILE, CLOTH, PANEL, TABLE, SAND = range(12); ART = PIC['artLayer']; SIZE = [1.15, 1.6, 2.0, 1.25, 1.5, 2.2, 1.2, 1.35, .45, 1.9, .9, 1.4]
KIND = dict(plain=0, cloth=1, screen=2, glass=3, glow=4, tv=5, paint=6, tarp=7, line=8, rust=9, curtain=10, plaid=11, hex=12, tile=13)
lin = lambda c: ((np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255 + .055) / 1.055) ** 2.4
rng = np.random.default_rng(7)

class H(kit.Mesh):
    def __init__(s, room=False): super().__init__(0); s.room = room; s.tint = V(1, 1, 1); s.par = V(1, 0, 0, 0); s.edge = None
    def m(s, lay, col=None, rough=1., metal=0., wear=0., kind='plain'):
        """col = the colour it should have on average (hex), whatever the scan's own"""
        s.lay = lay; s.tint = V(1, 1, 1) if col is None else np.minimum(lin(col) / (MEAN[lay] if lay < len(SIZE) else 1), 4); s.par = V(rough, metal, wear, KIND[kind]); return s
    def raw(s, P, N, T, F, col=None, w=None, lay=None):
        T = np.asarray(T, float).reshape(-1, 2); l = s.lay if lay is None else lay
        if l < len(SIZE) and not getattr(s, 'keep', False): T = T / SIZE[l]
        s.col = s.tint; super().raw(P, N, T, F, col=col, w=w, lay=l); s.c[-1][:, 3] = l
    def art(s, name, c, w, h, R=None, bend=0., kind='plain', rough=1., two=False):
        """a paper of our own sheet, its middle at c, in the plane x,y looking along +z before R"""
        x, y, a, b = PIC['art'][name]; s.m(ART, None, rough, kind=kind); g = 5; u = np.linspace(0, 1, g); P = np.array([[(i - .5) * w, (.5 - j) * h, bend * ((2 * i - 1) ** 2 * (j ** 2))] for i in u for j in u]).reshape(g, g, 3); T = np.array([[x + i * a, y + j * b] for i in u for j in u]).reshape(g, g, 2)
        R = np.eye(3) if R is None else R; P = P @ R.T + np.asarray(c); s.grid(P, uv=T, flip=False, two=two); return s
    def board(s, a, b, w, t, up=(0, 1, 0), ch=.003, seg=1, sag=0., ends=True, along=True):
        """a sawn timber from a to b, w across, t thick along `up`; the grain runs along it, every board from another place of the scan"""
        a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; l = np.linalg.norm(d); d = d / l; u = np.asarray(up, float); u = unit(u - d * (u @ d)); v = np.cross(d, u); h, k = w / 2, t / 2; c = min(ch, k * .5, h * .5); o = rng.random(2) * 3
        # a slat or a plank under 5 cm thick is four flat faces; a timber has its corners taken off
        ring = [(-h, k, 0, 1), (h, k, 0, 1), (h, k, 1, 0), (h, -k, 1, 0), (h, -k, 0, -1), (-h, -k, 0, -1), (-h, -k, -1, 0), (-h, k, -1, 0)] if min(w, t) <= .05 else [(-h + c, k, 0, 1), (h - c, k, 0, 1), (h, k - c, 1, 0), (h, -k + c, 1, 0), (h - c, -k, 0, -1), (-h + c, -k, 0, -1), (-h, -k + c, -1, 0), (-h, k - c, -1, 0)]
        sides = [i for i in range(8) if math.hypot(ring[(i + 1) % 8][0] - ring[i][0], ring[(i + 1) % 8][1] - ring[i][1]) > 1e-6]
        per = np.r_[0, np.cumsum([math.hypot(ring[(i + 1) % 8][0] - ring[i][0], ring[(i + 1) % 8][1] - ring[i][1]) for i in range(8)])]; P, N, T, F = [], [], [], []
        for q in range(seg + 1):
            f = q / seg; m = a + d * l * f - V(0, 1, 0) * sag * 4 * f * (1 - f)
            for i in range(9): x, y, nx, ny = ring[i % 8]; P.append(m + v * x + u * y); N.append(v * nx + u * ny); T.append((per[i] + o[0], l * f + o[1]) if along else (l * f + o[1], per[i] + o[0]))
            if q: F += [f_ for i in sides for f_ in ((q * 9 - 9 + i, q * 9 - 8 + i, q * 9 + i), (q * 9 - 8 + i, q * 9 + 1 + i, q * 9 + i))]
        P, F = np.array(P), np.array(F); n0 = np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]); F = F if n0 @ N[0] > 0 else F[:, ::-1]; s.raw(P, N, T, F)
        if ends:
            for q, sg in ((0, -1), (seg, 1)):
                keep_ = [0, 1, 3, 5] if min(w, t) <= .05 else list(range(8)); r = P[q * 9:q * 9 + 8][keep_]; f = np.array([(0, i, i + 1) for i in range(1, len(keep_) - 1)]); n0 = np.cross(r[1] - r[0], r[2] - r[0]); f = f if (n0 @ d) * sg > 0 else f[:, ::-1]; s.raw(r, np.repeat([d * sg], len(keep_), 0), [(ring[i_][0] * .3 + o[0], ring[i_][1] * .3) for i_ in keep_], f)
        return s
    def rect(s, o, u, v, nu=1, nv=1, uv0=(0, 0), swap=False, f=None):
        """a flat piece from corner o along u and v, looking along u x v; f(P) may bend it"""
        o, u, v = (np.asarray(k, float) for k in (o, u, v)); I, J = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); P = o + I[..., None] * u + J[..., None] * v; T = np.stack([I * np.linalg.norm(u) + uv0[0], J * np.linalg.norm(v) + uv0[1]], 2); T = T[..., ::-1] if swap else T; n = unit(np.cross(u, v)); q = (I * 0).astype(int); i, j = np.meshgrid(np.arange(nu), np.arange(nv), indexing='ij'); q = (i * (nv + 1) + j).ravel(); F = np.r_[np.stack([q, q + nv + 1, q + 1], 1), np.stack([q + 1, q + nv + 1, q + nv + 2], 1)]
        P = f(P) if f else P; N = np.repeat([n], P.shape[0] * P.shape[1], 0) if f is None else None
        if f is not None: du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); N = unit(np.cross(du, dv)).reshape(-1, 3)
        s.raw(P.reshape(-1, 3), N, T.reshape(-1, 2), F); return s
    def cushion(s, c, size, R=None, puff=.5, n=9, noise=.0, k=5.):
        """a stuffed box: superellipsoid, its cloth in metres"""
        hx, hy, hz = np.asarray(size, float) / 2; R = np.eye(3) if R is None else R; seed = rng.random(3) * 9
        for ax in range(3):
            for sg in (-1, 1):
                a, b = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n), indexing='ij'); q = np.zeros((n, n, 3)); q[..., ax] = sg; q[..., (ax + 1) % 3] = a; q[..., (ax + 2) % 3] = b; r = (np.abs(q) ** k).sum(2) ** (-1 / k); p = q * r[..., None]; w = V(hx, hy, hz); P = p * w; P[..., 1] += noise * np.sin(p[..., 0] * 5 + seed[0]) * np.cos(p[..., 2] * 4 + seed[1]) * hy; N = unit(np.sign(p) * np.abs(p) ** (k - 1) / w); T = np.stack([a * w[(ax + 1) % 3], b * w[(ax + 2) % 3]], 2) if ax != 0 else np.stack([b * w[2], a * w[1]], 2); T = T if ax != 1 else np.stack([b * w[0], a * w[2]], 2)
                s.grid(P @ R.T + np.asarray(c, float), uv=T, N=(N @ R.T), flip=False); f = s.f[-1]; P0 = s.p[-1]; t = f[0] - (s.nv - n * n); nn = np.cross(P0[t[1]] - P0[t[0]], P0[t[2]] - P0[t[0]]); m = n * n // 2; s.f[-1] = f if nn @ s.n[-1][t[0]] > 0 else f[:, ::-1]
        return s
    def model(s, name, at, yaw=0., k=1., tris=None, tint=(1, 1, 1), R=None, only=None, skip=(), rough=1., wear=0.):
        """something from Poly Haven, brought down to `tris`; its skin lies in one of our sheets"""
        d = load(name, int(tris * .72) if s.room and tris else tris, only, skip); A = RY(math.degrees(yaw)) if R is None else R; k = np.broadcast_to(np.asarray(k, float), (3,)); s.push(at, None); P = d['p'] * k @ A.T; N = unit(d['n'] / k) @ A.T
        for q, f in d['f'].items():
            c = PIC['cells'].get(name + ('' if q == 0 else f'#{q}'))
            if c is None: s.m(10, '#202428', .4)
            else: s.lay = c['l']; s.tint = np.asarray(tint, float); s.par = V(rough, d['metal'].get(q, 0), wear, 0)
            u, inv = np.unique(f, return_inverse=True); T = d['t'][u] * 1.
            if c: T = (T % 1.0001 * .992 + .004) * c['s'] + V(c['x'], c['y'])
            s.keep = True; s.raw(P[u], N[u], T, inv.reshape(-1, 3)); s.keep = False
        s.pop(); return s
    def out(s): d = s.done(); d['par'] = d.pop('w'); d['room'] = s.room; return d
kit.hexc = lambda c: lin(c) if isinstance(c, str) else np.asarray(c, float)

_got = {}
def load(name, tris, only=None, skip=()):
    key = (name, tris, only, tuple(skip))
    if key in _got: return _got[key]
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}mod/{name}/{name}.gltf'); obs = [o for o in bpy.data.objects if o not in old]; me = [o for o in obs if o.type == 'MESH' and (not only or any(w in o.name for w in only.split('|'))) and not any(w in o.name for w in skip)]; tot = sum(len(o.data.polygons) for o in me); dg = None; out = dict(p=[], n=[], t=[], f={}, metal={}); nv = 0
    for o in me:
        ratio = 1 if not tris or tot <= tris else tris / tot
        if ratio < 1: q = o.modifiers.new('d', 'DECIMATE'); q.ratio = ratio
        dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); M = np.array(o.matrix_world); nl = len(e.loops); vi = np.empty(nl, int); e.loops.foreach_get('vertex_index', vi); co = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; n = np.empty(nl * 3); e.corner_normals.foreach_get('vector', n); n = unit(n.reshape(-1, 3) @ np.linalg.inv(M[:3, :3])); uv = np.zeros(nl * 2); e.uv_layers and e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); uv[:, 1] = 1 - uv[:, 1]
        t = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('loops', t); t = t.reshape(-1, 3); mi = np.empty(len(t), int); e.loop_triangles.foreach_get('material_index', mi); P = co[vi]; key_ = np.round(np.c_[P * 4000, n * 30, uv * 4000]).astype(int); _, first, inv = np.unique(key_, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); out['p'].append(P[first][:, [0, 2, 1]] * V(1, 1, -1)); out['n'].append(n[first][:, [0, 2, 1]] * V(1, 1, -1)); out['t'].append(uv[first])
        for k in np.unique(mi):
            slot = o.material_slots[k].material if k < len(o.material_slots) else None; q = next((int(c.partition('#')[2] or 0) for c, v in PIC['cells'].items() if c.partition('#')[0] == name and slot and v['mat'] == slot.name.partition('.')[0]), 0 if k == 0 else 99); f = inv[t[mi == k]] + nv; out['f'].setdefault(q, []).append(f); c = PIC['cells'].get(name + ('' if q == 0 else f'#{q}')); out['metal'][q] = 0 if not c else (1 if c['metal'] > .55 else 0 if c['metal'] < .15 else c['metal'])
        nv += len(first); o.to_mesh_clear() if False else None
    out = dict(p=np.concatenate(out['p']), n=np.concatenate(out['n']), t=np.concatenate(out['t']), f={k: np.concatenate(v) for k, v in out['f'].items()}, metal=out['metal'])
    for o in obs: bpy.data.objects.remove(o, do_unlink=True)
    _got[key] = out; return out

def split(d, most):
    """no edge longer than `most`: the baked light lives in the corners"""
    k = ('p', 'n', 't', 'c', 'par')
    for _ in range(9):
        f = d['f']; p = d['p']; e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; long = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1) > most
        if not long.any(): break
        s = np.sort(e, 1); u, inv = np.unique(s[long], axis=0, return_inverse=True); nv = len(p); mid = np.full(len(e), -1); mid[long] = nv + inv.ravel()
        for q in k: d[q] = np.r_[d[q], (d[q][u[:, 0]] + d[q][u[:, 1]]) / 2]
        n = len(f); a, b, c = mid[:n], mid[n:2 * n], mid[2 * n:]; new = []; cnt = (a >= 0) * 1 + (b >= 0) * 2 + (c >= 0) * 4
        for m in range(8):
            w = cnt == m; F = f[w]; A, B_, C = a[w], b[w], c[w]; x, y, z = F.T if len(F) else ([], [], [])
            if not len(F): continue
            S = lambda *t: new.append(np.stack(t, 1))
            if m == 0: new.append(F)
            elif m == 1: S(x, A, z); S(A, y, z)
            elif m == 2: S(y, B_, x); S(B_, z, x)
            elif m == 4: S(z, C, y); S(C, x, y)
            elif m == 3: S(A, y, B_); S(x, A, B_); S(x, B_, z)
            elif m == 6: S(B_, z, C); S(y, B_, C); S(y, C, x)
            elif m == 5: S(C, x, A); S(z, C, A); S(z, A, y)
            else: S(x, A, C); S(A, y, B_); S(C, B_, z); S(A, B_, C)
        d['f'] = np.concatenate(new)
    return d

def to_blender(name, d):
    me = bpy.data.meshes.new(name); P = d['p'][:, [0, 2, 1]] * V(1, -1, 1); me.vertices.add(len(P)); me.vertices.foreach_set('co', P.ravel()); F = d['f']; me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F)) * 3); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.update(); me.normals_split_custom_set_from_vertices((d['n'][:, [0, 2, 1]] * V(1, -1, 1)).tolist())
    lay = d['c'][:, 3].round().astype(int); col = np.clip(d['c'][:, :3] * MEAN[np.minimum(lay, len(MEAN) - 1)] * np.where(lay[:, None] >= len(SIZE), .28, 1), .01, .85); a = me.color_attributes.new('alb', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(P))].ravel()); a = me.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def quant(parts, file, meta):
    """all parts in one file; numbers in steps, differences (see bx.py)"""
    a = {}; info = {}; v = f = 0; A = {k: [] for k in ('p', 'n', 't', 'c', 'm', 'l', 'k')}; I = []
    for name, d in parts.items():
        F = d['f']; cl = []; size = {'stuff': 1.3, 'room': 2.1, 'ext': 2.6, 'junk': 1.6, 'litter': 4, 'shore': 3, 'roof': 3, 'dock': 5, 'porch0': 2.6, 'porch1': 2.6, 'yard': 3}.get(name)
        if size:          # squares of the floor, two storeys: only those in view are drawn (gfx/parts.ts)
            P = d['p'][F]; c = P.mean(1); k = np.floor(c[:, 0] / size) * 10000 + np.floor(c[:, 2] / size) * 10 + (c[:, 1] > L['floor'] + 1.3); o = np.argsort(k, kind='stable'); F, k, P = F[o], k[o], P[o]; st = np.flatnonzero(np.r_[True, k[1:] != k[:-1]]); en = np.r_[st[1:], len(k)]
            for a_, b_ in zip(st, en): q = P[a_:b_].reshape(-1, 3); cl.append([int(a_) * 3, int(b_ - a_) * 3, *np.floor(q.min(0) * 100).astype(int).tolist(), *np.ceil(q.max(0) * 100).astype(int).tolist()])
        u, first, inv = np.unique(F.ravel(), return_index=True, return_inverse=True); order = np.argsort(first); rank = np.empty(len(u), int); rank[order] = np.arange(len(u)); w = u[order]; F = rank[inv.ravel()].reshape(-1, 3)
        A['p'].append(np.round(d['p'][w] * 1000).astype('i4')); A['n'].append(np.round(unit(d['n'][w]) * 63).astype('i1')); lay = d['c'][w, 3].round(); T = d['t'][w].copy(); A['t'].append(np.round(T * 1024 * np.where(lay[:, None] >= len(SIZE), 4, .5)).astype('i4')); A['c'].append(np.c_[np.round(np.sqrt(np.clip(d['c'][w, :3] / 4, 0, 1)) * 255), lay].astype('u1')); P = d['par'][w]; A['m'].append(np.c_[np.round(P[:, 0].clip(0, 2) * 127), np.round(P[:, 1:3].clip(0, 1) * 255), P[:, 3].round()].astype('u1'))
        l = d.get('light', np.ones((len(d['p']), 8)))[w]; q = np.round(np.sqrt(np.clip(l, 0, 1)) * 255).astype('u1'); A['l'].append(q[:, :4]); A['k'].append(q[:, 4:]); I.append(F.ravel().astype('u4') + v); info[name] = {'v': v, 'nv': len(w), 'i': f, 'ni': F.size, 'at': d.get('at', [0, 0, 0]), 'room': bool(d.get('room')), **({'cl': cl} if cl else {})}; v += len(w); f += F.size
    arr = {k: np.concatenate(x) for k, x in A.items()}; arr['p'] = arr['p'].astype('i4'); arr['i'] = np.concatenate(I)[:, None]
    small = {**{k: 'delta' for k in A}, 'i': 'mesh'}; bx.write(file, arr, {**meta, 'parts': info}, small=small); return v, f // 3, os.path.getsize(file) >> 10
