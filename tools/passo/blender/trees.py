"""Trees and undergrowth grown in Blender's Python: trunks that taper and flare, limbs that reach for light, and sprays
from the leaf atlas at the twigs. Three levels of detail a tree; the game photographs its own far-off cards from these.

Vertex, 20 bytes: position i16 x3 (mm) + pad, normal i8 x3 + AO u8, uv u16 x2 (0..32), then u8 x4: kind, sway, phase, tint.
kind: 0 leaf card (atlas uv), 1 beech bark, 2 spruce bark, 3 rock, 4 cut wood. Z up here, y up in the game: (x, y, z) -> (x, z, -y).
"""
import math, random, struct, json, os
import bpy, bmesh
from mathutils import Vector, Matrix, Quaternion, noise
UP = Vector((0, 0, 1)); GA = 2.399963

class G:
    def __init__(self): self.v, self.t = [], []
    def vert(self, p, n, uv, kind, sway=0.0, phase=0.0, tint=0.5, ao=1.0): self.v.append((Vector(p), Vector(n).normalized(), uv, kind, sway, phase, tint, ao)); return len(self.v) - 1
    def quad(self, a, b, c, d): self.t += [(a, b, c), (a, c, d)]

    def limb(self, pts, rad, kind, seg, sway=None, phase=0.0, ao=None, vrep=1.0, flare=None):
        """a tapered tube along points; bark wraps round it"""
        n = len(pts); prev = None; t0 = (pts[1] - pts[0]).normalized(); u = t0.orthogonal().normalized(); L = 0.0; rings = []; k0 = max(1, round(2 * math.pi * rad[0] / 0.9))
        for i, p in enumerate(pts):
            t = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized(); u = (u - t * u.dot(t)).normalized(); w = t.cross(u)
            if i: L += (p - pts[i - 1]).length
            ring = []
            for k in range(seg + 1):
                a = 2 * math.pi * k / seg; d = u * math.cos(a) + w * math.sin(a); r = rad[i] * (flare(i, a) if flare else 1)
                ring.append(self.vert(p + d * r, d, (k / seg * k0, 8 + L * vrep), kind, sway(p) if sway else 0, phase, 0.5, ao(p) if ao else 1))
            if rings:
                for k in range(seg): self.quad(rings[-1][k], rings[-1][k + 1], ring[k + 1], ring[k])
            rings.append(ring)

    def spray(self, p, d, size, cell, roll, r, crown, sway, phase, ao, droop=0.18, width=1.0, blend=0.72, segs=2):
        """a card of leaves from p along d, bending under its weight; lit as part of the crown's surface"""
        d = d.normalized(); x = d.cross(UP); x = x.normalized() if x.length > 0.05 else Vector((1, 0, 0)); x = Quaternion(d, roll) @ x; nn = x.cross(d); cx, cy = cell % 4, cell // 4; tint = r.random(); ids = []
        if r.random() < 0.5: m0, m1 = 0.985, 0.015
        else: m0, m1 = 0.015, 0.985
        for i in range(segs + 1):
            t = i / segs; c = p + d * size * t - UP * droop * size * t * t
            for sx, uu in ((-0.5, m0), (0.5, m1)):
                q = c + x * sx * size * width - nn * abs(sx) * size * 0.10; cn = (q - crown[0]); cn = Vector((cn.x / crown[1], cn.y / crown[1], cn.z / crown[2])); f = nn if nn.dot(cn) > 0 else -nn
                n = (cn.normalized() * blend + f * (1 - blend)) if cn.length > 1e-3 else f; dep = min(1.0, cn.length)
                ids.append(self.vert(q, n, ((cx + uu) / 4, (cy + 1 - (0.01 + 0.98 * t)) / 4), 0, sway, phase, tint, ao * (0.26 + 0.74 * dep ** 1.8)))
        for i in range(segs): self.quad(ids[2 * i], ids[2 * i + 1], ids[2 * i + 3], ids[2 * i + 2])

def bez(a, b, c, n): return [a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t * t for t in (i / n for i in range(n + 1))]

def broadleaf(seed, H, bole, R, lod, lean=0.0, cells=(0, 1, 2, 3), limbs=17, low=0.0):
    """a forest beech: a clean grey bole, then a crown that is all reaching limbs"""
    r = random.Random(seed); g = G(); dens = (4.1, 1.35, 0.32)[lod]; big = (0.60, 0.98, 1.8)[lod]; seg = (10, 7, 5)[lod]
    ax, ay = r.uniform(0, 6.3), r.uniform(0, 6.3); trunk = []; N = 12 if lod == 0 else 7
    for i in range(N + 1):
        t = i / N; trunk.append(Vector((math.sin(t * 3 + ax) * 0.25 * t * H / 12 + lean * t * t * 3, math.sin(t * 2.6 + ay) * 0.25 * t * H / 12, H * 0.94 * t)))
    r0 = H * 0.0135; rad = [r0 * (1 - 0.86 * (i / N) ** 0.9) for i in range(N + 1)]; ph = [r.uniform(0, 6.3) for _ in range(3)]
    trunk.insert(1, trunk[0].lerp(trunk[1], 0.16)); rad.insert(1, r0 * 1.05); trunk.insert(2, trunk[0].lerp(trunk[2], 0.45)); rad.insert(2, r0 * 0.99); trunk[0] = trunk[0] - UP * 0.35
    fl = lambda i, a: 1 + (0.62 if i == 0 else 0.16 if i == 1 else 0.0) * (0.55 + 0.45 * math.sin(a * 5 + ph[0]) + 0.2 * math.sin(a * 3 + ph[1]))
    sway = lambda p: min(1, max(0, p.z / H)) ** 2 * 0.55
    crownc = Vector((trunk[-1].x * 0.7, trunk[-1].y * 0.7, H * (bole + (1 - bole) * 0.52))); crown = (crownc, R * 1.02, H * (1 - bole) * 0.56); shade = lambda p: 0.45 + 0.55 * (1 - min(1, max(0, (p.z / H - bole * 0.6) / 0.35))) if p.z > H * bole * 0.6 else 1.0
    g.limb(trunk, rad, 1, seg, sway, 0, shade, 1.0, fl)
    def at(z):
        for a, b in zip(trunk, trunk[1:]):
            if a.z <= z <= b.z: return a.lerp(b, (z - a.z) / max(1e-6, b.z - a.z))
        return trunk[-1]
    def tips(path, w, phase, dep, sz):
        # sprays at the outer part of a limb, alternate sides, and one at the end
        n = max(1, round((3 + 2 * dep) * dens * r.uniform(0.8, 1.2)))
        for k in range(n):
            t = 1 - 0.70 * (k / max(1, n - 1)) if n > 1 else 0.85; i = min(len(path) - 2, int(t * (len(path) - 1))); p = path[i].lerp(path[i + 1], t * (len(path) - 1) - i); d = (path[i + 1] - path[i]).normalized()
            a = (0 if k == 0 else (1 if k % 2 else -1) * r.uniform(0.5, 1.2)); d = Quaternion(UP, a) @ d; d.z = d.z * 0.5 + r.uniform(-0.22, 0.34); p = p + Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-.6, .8))) * (0.42 if lod < 2 else 0)
            g.spray(p, d, sz * r.uniform(0.82, 1.2) * big, r.choice(cells), r.uniform(-0.9, 0.9), r, crown, 0.35 + 0.45 * dep, phase, 1.0, r.uniform(0.08, 0.26), 1.0)
    for k in range(limbs):
        t = (k + 0.5) / limbs; z = H * (bole + (0.93 - bole) * t ** 0.9) if k >= low else H * bole * r.uniform(0.55, 0.95); a = GA * k + r.uniform(-.35, .35); prof = math.sin(math.pi * min(0.97, 0.16 + 0.80 * t)) ** 0.75; Lh = R * prof * r.uniform(0.82, 1.12); rise = Lh * (0.35 + 0.85 * t) * r.uniform(0.8, 1.2)
        if k < low: Lh, rise = R * r.uniform(0.75, 1.0), R * r.uniform(-0.02, 0.16)
        p0 = at(z); dirh = Vector((math.cos(a), math.sin(a), 0)); path = bez(p0, p0 + dirh * Lh * 0.5 + UP * rise * 0.72, p0 + dirh * Lh + UP * rise * 0.92, 6 if lod == 0 else 3); w = r0 * (0.36 - 0.2 * t); ph1 = r.uniform(0, 6.3)
        if lod < 2 or k % 2 == 0: g.limb(path, [w * (1 - 0.8 * i / (len(path) - 1)) for i in range(len(path))], 1, (5, 4, 3)[lod], lambda p: 0.2 + sway(p) * 0.6, ph1, lambda p: 0.5)
        m = 5 if lod == 0 else 4 if lod == 1 else 2
        for j in range(m):
            u = 0.32 + 0.6 * (j + r.random() * 0.5) / m; i = min(len(path) - 2, int(u * (len(path) - 1))); q = path[i].lerp(path[i + 1], u * (len(path) - 1) - i); sg = 1 if j % 2 else -1; b = a + sg * r.uniform(0.55, 1.05); Ls = Lh * (0.62 - 0.32 * u) * r.uniform(0.8, 1.2) + 0.5; dh = Vector((math.cos(b), math.sin(b), 0)); sp = bez(q, q + dh * Ls * 0.5 + UP * Ls * 0.28, q + dh * Ls + UP * Ls * r.uniform(0.1, 0.42), 3)
            if lod == 0: g.limb(sp, [w * 0.42 * (1 - 0.75 * i / 3) for i in range(4)], 1, 3, lambda p: 0.35, ph1 + j, lambda p: 0.5)
            tips(sp, w, ph1 + j, 0.6, 1.55)
        tips(path, w, ph1, 0.9, 1.7)
    for k in range(max(1, round(7 * dens))): a = GA * k; g.spray(trunk[-1] - UP * r.uniform(0, H * 0.08), Vector((math.cos(a), math.sin(a), r.uniform(0.4, 1.4))), 1.8 * big, r.choice(cells), r.uniform(-.8, .8), r, crown, 0.7, k, 1.0, 0.1)
    return g

def conifer(seed, H, bare, R, lod, cells=(4, 5, 6, 7)):
    """a spruce: whorls of boughs that sag and lift at the tip, dead stubs on the lower stem"""
    r = random.Random(seed); g = G(); seg = (9, 6, 5)[lod]; N = 6; ax = r.uniform(0, 6.3); trunk = [Vector((math.sin(i / N * 2.5 + ax) * 0.12 * i / N, math.cos(i / N * 2.1 + ax) * 0.12 * i / N, H * i / N)) for i in range(N + 1)]; r0 = H * 0.0125; trunk[0].z = -0.3
    trunk.insert(1, trunk[0].lerp(trunk[1], 0.12)); rad = [r0 * 1.35, r0 * 1.02] + [r0 * (1 - 0.95 * (i / N)) for i in range(1, N + 1)]; sway = lambda p: min(1, max(0, p.z / H)) ** 2 * 0.5; crown = (Vector((0, 0, H * (bare + (1 - bare) * 0.33))), R * 0.95, H * (1 - bare) * 0.62)
    g.limb(trunk, rad, 2, seg, sway, 0, lambda p: 0.55 if p.z > H * bare else 0.95, 1.0)
    step = (0.56, 0.95, 1.7)[lod]; z = H * bare; k = 0; per = (6, 5, 4)[lod]; wide = (0.62, 0.78, 1.05)[lod]
    while z < H - 0.5:
        t = (z / H - bare) / (1 - bare); L = max(0.45, R * (1 - t) ** 0.82 * (0.55 + 0.45 * min(1, t / 0.12))) 
        for j in range(per):
            a = 2 * math.pi * j / per + k * 0.9 + r.uniform(-.28, .28); l = L * r.uniform(0.78, 1.14); el = -0.30 + 0.75 * t + r.uniform(-.1, .1); d = Vector((math.cos(a), math.sin(a), el)); p = Vector((0, 0, z + r.uniform(-.2, .2))); c = r.choice(cells); ph = r.uniform(0, 6.3); ao = 0.62 + 0.38 * t
            for roll in ((0.42, -0.42) if lod < 2 else (r.choice((-0.35, 0.35)),)): g.spray(p, d, l * 1.05, c, roll + r.uniform(-.12, .12), r, crown, 0.3 + 0.4 * (l / R), ph, ao, -0.10 if t < 0.75 else 0.0, wide * (1.0 if l > 1.5 else 1.25), 0.62)
        z += step * (1 - 0.35 * t); k += 1
    g.spray(Vector((0, 0, H - 1.5)), UP, 1.7, 5, 0, r, crown, 0.6, 0, 1, 0, 0.5); g.spray(Vector((0, 0, H - 1.5)), UP, 1.7, 5, 1.57, r, crown, 0.6, 0, 1, 0, 0.5)
    if lod == 0:
        for j in range(16):
            a = r.uniform(0, 6.3); zz = H * bare * r.uniform(0.25, 1.0); p = Vector((0, 0, zz)); d = Vector((math.cos(a), math.sin(a), r.uniform(-.3, .1))); g.limb([p, p + d * r.uniform(0.5, 1.5)], [0.018, 0.005], 2, 3, None, 0, lambda p: 0.7)
    return g

def bush(seed, H, R, lod, cells=(10, 11)):
    r = random.Random(seed); g = G(); crown = (Vector((0, 0, H * 0.42)), R, H * 0.62); n = (9, 6, 4)[lod]; big = (1.0, 1.35, 1.8)[lod]
    for k in range(n):
        a = GA * k + r.uniform(-.3, .3); s = r.uniform(0.35, 1.0); e = Vector((math.cos(a) * R * s * .8, math.sin(a) * R * s * .8, H * (1.02 - 0.45 * s))); path = bez(Vector((math.cos(a) * .1, math.sin(a) * .1, -0.1)), Vector((e.x * .3, e.y * .3, e.z * .7)), e, 4)
        if lod < 2: g.limb(path, [0.022, 0.018, 0.013, 0.009, 0.004], 1, 4, None, 0, lambda p: 0.5)
        for j in range((6, 4, 2)[lod]): t = 0.3 + 0.7 * j / (6, 4, 2)[lod]; i = min(3, int(t * 4)); p = path[i].lerp(path[i + 1], t * 4 - i); b = a + r.uniform(-1.4, 1.4); g.spray(p, Vector((math.cos(b), math.sin(b), r.uniform(0.0, 0.9))), 1.0 * big * r.uniform(.8, 1.2), r.choice(cells), r.uniform(-.8, .8), r, crown, 0.45, k + j, 1.0, 0.2)
    return g

def fern(seed, S, n):
    r = random.Random(seed); g = G(); crown = (Vector((0, 0, -0.2)), S, S)
    for k in range(n): a = GA * k + r.uniform(-.3, .3); s = S * r.uniform(0.75, 1.15); g.spray(Vector((0, 0, 0)), Vector((math.cos(a), math.sin(a), r.uniform(0.65, 1.15))), s, r.choice((8, 9)), r.uniform(-.25, .25), r, crown, 0.35, k, 0.95, 0.62, 0.62, 0.5, 4)
    return g

def tuft(seed, S, n, cells, spread=0.12, hgt=1.0):
    r = random.Random(seed); g = G(); crown = (Vector((0, 0, -0.3 * S)), S, S)
    for k in range(n): a = math.pi * k / n + r.uniform(-.2, .2); o = Vector((r.uniform(-spread, spread), r.uniform(-spread, spread), -0.03)); lean = r.uniform(-.25, .25); g.spray(o, Vector((-math.sin(a) * lean, math.cos(a) * lean, 1)), S * r.uniform(.8, 1.15) * hgt, r.choice(cells), a, r, crown, 0.3, k, 1.0, 0.0, 1.0 / hgt, 0.85, 2)
    return g

def rock(seed, size, sub, flat=0.62):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); o = Vector((seed * 7.1, seed * 3.3, 1.7))
    planes = [Vector((noise.random_unit_vector())) for _ in range(9)] if False else None; r = random.Random(seed); planes = [(Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(), r.uniform(0.55, 0.9)) for _ in range(11)]
    for v in bm.verts:
        p = v.co.copy()
        for n, d in planes:
            e = p.dot(n) - d
            if e > 0: p -= n * e * 0.88
        p *= 1 + 0.16 * noise.fractal(p * 1.6 + o, 0.9, 2.1, 4); v.co = Vector((p.x * size, p.y * size * 0.8, p.z * size * flat))
    bm.normal_update(); g = G(); ids = [g.vert(v.co, v.normal, (0, 0), 3, 0, 0, r.random() * 0, 0.55 + 0.45 * min(1, max(0, v.co.z / (size * flat) + 0.6))) for v in bm.verts]; g.t = [tuple(ids[v.index] for v in f.verts) for f in bm.faces]; bm.free(); return g

def log(seed, L, rad, seg):
    r = random.Random(seed); g = G(); pts = [Vector((L * (i / 5 - .5), math.sin(i * 1.3 + seed) * .06, rad * 0.8 + math.sin(i * 2.1) * .02)) for i in range(6)]; g.limb(pts, [rad * (1 - .06 * i) for i in range(6)], 2, seg, None, 0, lambda p: 0.55 + .45 * min(1, p.z / rad / 1.6))
    for e, s in ((0, -1), (5, 1)):
        c = g.vert(pts[e], (s, 0, 0), (0.5, 0.5), 4); rr = rad * (1 - .06 * e); ring = [g.vert(pts[e] + Vector((0, math.cos(a) * rr, math.sin(a) * rr)), (s, 0, 0), (0.5 + math.cos(a) * .5, 0.5 + math.sin(a) * .5), 4) for a in (2 * math.pi * k / seg for k in range(seg + 1))]
        for k in range(seg): g.t.append((c, ring[k], ring[k + 1]) if s > 0 else (c, ring[k + 1], ring[k]))
    return g

def stump(seed, rad, h, seg=12):
    r = random.Random(seed); g = G(); f = [r.uniform(0, 6.3) for _ in range(2)]; fl = lambda i, a: 1 + (0.8, 0.28, 0.0)[i] * (0.5 + 0.5 * math.sin(a * 5 + f[0])); g.limb([Vector((0, 0, -.15)), Vector((0, 0, h * .3)), Vector((0, 0, h))], [rad, rad, rad * .95], 2, seg, None, 0, lambda p: 0.6 + .4 * min(1, p.z / h), 1.0, fl)
    c = g.vert((0, 0, h + .01), UP, (0.5, 0.5), 4); ring = [g.vert((math.cos(a) * rad * .95, math.sin(a) * rad * .95, h), UP, (0.5 + math.cos(a) * .5, 0.5 + math.sin(a) * .5), 4) for a in (2 * math.pi * k / seg for k in range(seg + 1))]
    for k in range(seg): g.t.append((c, ring[k], ring[k + 1]))
    return g

def pack(g):
    c = lambda v, l, h: max(l, min(h, int(round(v)))); b = bytearray()
    for p, n, uv, kind, sway, ph, tint, ao in g.v:
        b += struct.pack('<hhhhbbbBHHBBBB', c(p.x * 1000, -32767, 32767), c(p.z * 1000, -32767, 32767), c(-p.y * 1000, -32767, 32767), 0, c(n.x * 127, -127, 127), c(n.z * 127, -127, 127), c(-n.y * 127, -127, 127), c(ao * 255, 0, 255), c(uv[0] / 32 * 65535, 0, 65535), c(uv[1] / 32 * 65535, 0, 65535), kind, c(sway * 255, 0, 255), int(ph / 6.2832 * 255) & 255, c(tint * 255, 0, 255))
    ix = struct.pack(f'<{len(g.t) * 3}H', *[i for t in g.t for i in t]); return bytes(b), ix + b'\0' * (-len(ix) % 4)

def build(OUT):
    P = []; blob = bytearray()
    def add(id, kind, h, r, lods):
        L = []
        for g in lods: assert len(g.v) < 65536, id; v, i = pack(g); L.append(dict(off=len(blob), v=len(g.v), i=len(g.t) * 3)); blob.extend(v); blob.extend(i)
        P.append(dict(id=id, kind=kind, h=h, r=r, lods=L)); print(id, [(l['v'], l['i'] // 3) for l in L])
    for id, sd, H, bole, R, kw in (('beech_a', 1, 25, 0.40, 5.6, {}), ('beech_b', 2, 28, 0.48, 5.2, {}), ('beech_c', 3, 21, 0.27, 6.4, dict(low=4, limbs=19)), ('beech_d', 9, 23, 0.34, 6.0, dict(low=2, lean=0.5))): add(id, 'tree', H, R, [broadleaf(sd, H, bole, R, l, **kw) for l in (0, 1, 2)])
    for id, sd, H, bare, R in (('spruce_a', 4, 29, 0.24, 3.7), ('spruce_b', 5, 24, 0.10, 3.5), ('spruce_c', 6, 13, 0.03, 2.5)): add(id, 'tree', H, R, [conifer(sd, H, bare, R, l) for l in (0, 1, 2)])
    for id, sd, H, R in (('hazel_a', 7, 3.4, 1.9), ('hazel_b', 8, 2.3, 1.5)): add(id, 'bush', H, R, [bush(sd, H, R, l) for l in (0, 1, 2)])
    add('fern_a', 'low', 0.8, 0.9, [fern(1, 0.95, 9), fern(1, 1.0, 5)]); add('fern_b', 'low', 0.6, 0.7, [fern(2, 0.7, 7), fern(2, 0.75, 4)])
    add('grass_a', 'low', 0.55, 0.4, [tuft(1, 0.58, 4, (12,)), tuft(1, 0.62, 2, (12,))]); add('grass_b', 'low', 0.7, 0.4, [tuft(2, 0.72, 4, (13, 12)), tuft(2, 0.75, 2, (13,))]); add('herb_a', 'low', 0.7, 0.4, [tuft(3, 0.75, 4, (14,), 0.2), tuft(3, 0.8, 2, (14,))]); add('herb_b', 'low', 0.8, 0.4, [tuft(4, 0.85, 4, (15, 14), 0.2), tuft(4, 0.9, 2, (15,))])
    for i, (s, f) in enumerate(((0.55, 0.7), (1.1, 0.6), (2.1, 0.75))): add(f'rock_{"abc"[i]}', 'rock', s * f, s, [rock(i + 1, s, 4 if i else 3, f), rock(i + 1, s, 2, f)])
    add('log', 'rock', 0.6, 2.4, [log(1, 4.6, 0.27, 12), log(1, 4.6, 0.27, 6)]); add('stump', 'rock', 0.6, 0.6, [stump(1, 0.33, 0.55), stump(1, 0.33, 0.55, 7)])
    open(f'{OUT}/flora.binz', 'wb').write(__import__('gzip').compress(bytes(blob), 9, mtime=0)); json.dump(P, open(f'{OUT}/flora.json', 'w'), separators=(',', ':')); print('flora', len(blob) // 1024, 'KB')
