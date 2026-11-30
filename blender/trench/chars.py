"""IRONCLAD characters v2: anatomical lofted bodies (kit.Hull per bone), armour plates fitted to them with
real seams and chamfers, shaped helmets, cloth with folds and thickness, straps, pouches and kit.
Same rig/joints as lib.humanoid_joints, so every animation still applies. Original designs."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
import lib
from lib import R, mat, deform, bm_grid
import kit
from kit import Hull, Kit, T, box, cyl, sphere, torus, tube, hull_mesh, patch

PI = math.pi


def frame(a, b, front=None):
    """bone frame: local y along a->b, local z toward the front (-Y world), x = y cross z."""
    d = (b - a).normalized()
    f = front.copy() if front is not None else Vector((0, -1, 0))
    if abs(d.dot(f)) > 0.85:
        f = Vector((0, 0, 1))
    f = (f - d * f.dot(d)).normalized()
    x = d.cross(f).normalized()
    M = Matrix((x, d, f)).transposed().to_4x4()
    M.translation = a
    return M, (b - a).length


class Body:
    """One Kit per bone; finish() turns each into a part of P rigidly bound to that bone."""

    def __init__(self, P, mats):
        self.P, self.mats, self.kits = P, list(mats), {}

    def K(self, bone):
        if bone not in self.kits:
            self.kits[bone] = Kit(list(self.mats))
        return self.kits[bone]

    def seg(self, bone, a, b, keys, role, front=None, cap0=True, cap1=True, rings=18, segs=28):
        """loft a limb/torso segment from a to b; keys use fractions of the length for y."""
        M, L = frame(a, b, front)
        H = Hull([(f * L, *rest) for f, *rest in keys])
        self.K(bone).merge(hull_mesh(H, rings=rings, seg=segs, cap0=cap0, cap1=cap1, cluster=0.3), M, role=role)
        return H, M, L

    def plate(self, bone, H, M, y0, y1, s0, s1, role, off=0.004, thick=0.012, ch=None):
        self.K(bone).merge(patch(H, y0, y1, s0, s1, off=off, thick=thick, ch=ch if ch is not None else thick * 0.5, step=0.03, sstep=0.02), M, role=role)

    def put(self, bone, sb, M, role=None):
        self.K(bone).merge(sb, M, role=role)

    def finish(self):
        for bone, K in self.kits.items():
            if not K.bm.faces:
                continue
            o = K.to_object(f'{self.P.name}_{bone}', sharp=40)
            o.vertex_groups.new(name=bone).add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
            self.P.objs.append(o)


def roundbox(sx, sy, sz, r=0.3):
    """softened box (bevel + one smoothing pass)"""
    sb = box(sx, sy, sz, bev=min(sx, sy, sz) * r)
    return sb


# ------------------------------------------------------------------ shared anatomy

def torso(B, J, role, bulk=1.0, chest=1.0, front=None):
    """pelvis, waist, ribcage and chest across the hips/spine/chest bones."""
    a = Vector((0, 0, 0.9)); b = Vector((0, 0, 1.585))
    k = bulk
    keys = [(0.00, 0.14 * k, 0.09, 0.1, 0.0, 2.6, 2.6), (0.12, 0.165 * k, 0.105, 0.118, 0.0, 3.0, 3.0), (0.3, 0.148 * k, 0.095, 0.1, 0.004, 3.0, 3.0),
            (0.5, 0.158 * k, 0.108 * chest, 0.1, 0.008, 3.0, 3.0), (0.7, 0.182 * k, 0.125 * chest, 0.108, 0.01, 3.2, 3.0), (0.84, 0.19 * k, 0.112 * chest, 0.104, 0.005, 3.2, 3.0),
            (0.92, 0.13 * k, 0.07, 0.085, 0.0, 2.8, 2.8), (1.0, 0.065, 0.055, 0.06, 0.0, 2.3, 2.3)]
    M, L = frame(a, b)
    H = Hull([(f * L, *r) for f, *r in keys])
    cuts = (('hips', 0.0, 0.32), ('spine', 0.3, 0.62), ('chest', 0.6, 1.0))
    for bone, f0, f1 in cuts:
        B.K(bone).merge(hull_mesh(H, rings=14, seg=36, y0=f0 * L, y1=f1 * L, cap0=f0 == 0, cap1=f1 == 1, cluster=0.0), M, role=role)
    return H, M, L


LIMB = {
    'upperarm': [(0.0, 0.062, 0.06, 0.058, 0, 2.3, 2.3), (0.15, 0.064, 0.062, 0.06, 0.004, 2.3, 2.3), (0.5, 0.05, 0.054, 0.05, 0.004, 2.3, 2.3), (0.92, 0.044, 0.045, 0.046, 0, 2.3, 2.3), (1.0, 0.04, 0.04, 0.042, 0, 2.3, 2.3)],
    'forearm': [(0.0, 0.043, 0.044, 0.044, 0, 2.3, 2.3), (0.25, 0.05, 0.048, 0.046, 0.003, 2.3, 2.3), (0.85, 0.036, 0.034, 0.034, 0, 2.3, 2.3), (1.0, 0.033, 0.03, 0.03, 0, 2.3, 2.3)],
    'thigh': [(0.0, 0.088, 0.09, 0.09, 0, 2.4, 2.4), (0.25, 0.086, 0.088, 0.08, 0.006, 2.4, 2.4), (0.75, 0.066, 0.065, 0.06, 0.004, 2.4, 2.4), (1.0, 0.054, 0.055, 0.052, 0, 2.4, 2.4)],
    'shin': [(0.0, 0.054, 0.05, 0.056, 0, 2.4, 2.4), (0.25, 0.056, 0.048, 0.07, -0.006, 2.4, 2.4), (0.75, 0.04, 0.04, 0.042, 0, 2.4, 2.4), (1.0, 0.036, 0.036, 0.04, 0, 2.4, 2.4)],
}


def limbs(B, J, role, thick=1.0, skip=()):
    out = {}
    for s in ('L', 'R'):
        for part in ('upperarm', 'forearm', 'thigh', 'shin'):
            if part in skip:
                continue
            bone = f'{part}.{s}'
            a, b = J[bone]
            ext = 0.03 if part in ('upperarm', 'thigh') else 0.015
            d = (b - a).normalized()
            keys = [(f, w * thick, ht * thick, hb * thick, zc, nt, nb) for f, w, ht, hb, zc, nt, nb in LIMB[part]]
            out[bone] = B.seg(bone, a - d * ext, b + d * 0.01, keys, role)
    return out


def glove(B, J, s, role, cuff=None):
    """gloved hand: palm, four-finger block curled slightly, thumb, cuff"""
    bone = f'hand.{s}'
    sx = 1 if s == 'L' else -1
    a, b = J[bone]
    M, L = frame(a, b)
    B.put(bone, roundbox(0.05, 0.075, 0.028, 0.35), M @ T(0, 0.04, 0.0), role)
    B.put(bone, roundbox(0.048, 0.06, 0.024, 0.4), M @ T(0, 0.095, 0.006, rx=0.35), role)
    B.put(bone, roundbox(0.018, 0.045, 0.02, 0.4), M @ T(-sx * 0.028, 0.035, 0.018, rz=sx * 0.5, rx=0.4), role)
    if cuff is not None:
        B.put(bone, cyl(0.038, 0.034, 0.03, 16, axis='y'), M @ T(0, -0.012, 0), cuff)


def boot(B, J, s, role, sole, h=0.55):
    """boot shaft over the lower shin plus a shaped boot on the foot bone"""
    a, b = J[f'shin.{s}']
    d = (b - a).normalized()
    B.seg(f'shin.{s}', a.lerp(b, 1 - h), b + d * 0.01, [(0, 0.05, 0.05, 0.062, 0, 2.6, 2.6), (0.4, 0.048, 0.047, 0.058, 0, 2.6, 2.6), (1.0, 0.044, 0.046, 0.05, 0, 2.6, 2.6)], role)
    fa, fb = J[f'foot.{s}']
    heel = fa + Vector((0, 0.06, -0.05)); toe = fb + Vector((0, -0.03, -0.0))
    H, M, L = B.seg(f'foot.{s}', heel, toe, [(0.0, 0.042, 0.06, 0.03, 0.01, 3.0, 4.0), (0.35, 0.048, 0.07, 0.032, 0.0, 3.0, 4.0), (0.75, 0.05, 0.045, 0.03, -0.01, 3.0, 4.0), (1.0, 0.03, 0.025, 0.025, -0.01, 2.6, 3.0)], role, front=Vector((0, 0, 1)))
    B.plate(f'foot.{s}', H, M, 0.0, L, 0.62, 0.88, sole, off=0.0, thick=0.014)
    return H, M, L


def belt(B, TH, TM, TL, y, w, role, buckle=None, pouches=(), pouch_role=None):
    fy = y * TL
    B.plate('hips', TH, TM, fy - w / 2, fy + w / 2, 0.0, 1.0, role, off=0.004, thick=0.01)
    if buckle is not None:
        B.put('hips', roundbox(0.05, 0.012, 0.04, 0.3), TM @ TH.matrix(fy, 0.25, 0.016), buckle)
    for s_ in pouches:
        B.put('hips', roundbox(0.06, 0.045, 0.07, 0.3), TM @ TH.matrix(fy - 0.01, s_, 0.03) @ T(rx=0.0), pouch_role or role)
        B.put('hips', box(0.062, 0.01, 0.02), TM @ TH.matrix(fy + 0.03, s_, 0.056), role)


def cloth_sheet(fn, nu, nv, thick=0.006):
    sb = bm_grid(nu, nv, fn)
    bmesh.ops.remove_doubles(sb, verts=sb.verts, dist=1e-5)
    bmesh.ops.solidify(sb, geom=list(sb.faces), thickness=thick)
    for f in sb.faces:
        f.smooth = True
    return sb


def folds(u, v, seed, amt):
    return amt * (noise.noise(Vector((u * 9 + seed, v * 3, seed))) * 0.7 + noise.noise(Vector((u * 23 + seed, v * 7, 1 + seed))) * 0.3)


# ------------------------------------------------------------------ Kael Varr

def build_hunter(P, J, mt):
    S_, D_, Cu = mt['steel'], mt['steel_dark'], mt['copper']
    B = Body(P, [mt['suit'], S_, D_, Cu, mt['leather'], mt['boots'], mt['poncho'], mt['visor'], mt['teal'], mt['gun']])
    hz = J['head'][0].z
    TH, TM, TL = torso(B, J, mt['suit'], 1.02)
    L_ = limbs(B, J, mt['suit'])
    # --- chest: split pectoral plates, abdomen bands, back plate, collar
    for s0, s1 in ((0.1, 0.244), (0.256, 0.4)):
        B.plate('chest', TH, TM, 0.6 * TL, 0.86 * TL, s0, s1, S_, off=0.006, thick=0.016)
    B.plate('chest', TH, TM, 0.6 * TL, 0.61 * TL, 0.12, 0.38, Cu, off=0.022, thick=0.004)
    for k, (f0, f1) in enumerate(((0.43, 0.5), (0.36, 0.425))):
        B.plate('spine', TH, TM, f0 * TL, f1 * TL, 0.14 + k * 0.01, 0.36 - k * 0.01, S_, off=0.005, thick=0.012)
    B.plate('chest', TH, TM, 0.58 * TL, 0.86 * TL, 0.6, 0.9, D_, off=0.006, thick=0.014)
    B.plate('chest', TH, TM, 0.88 * TL, 0.95 * TL, 0.0, 1.0, D_, off=0.004, thick=0.012)
    # --- belt with pouches and a buckle; holster
    belt(B, TH, TM, TL, 0.2, 0.05, mt['leather'], buckle=Cu, pouches=(0.08, 0.15, 0.35, 0.42, 0.62, 0.88), pouch_role=mt['leather'])
    # --- arms: layered pauldrons (heavier left), vambraces with copper bands, elbow cops, gloves
    for s in ('L', 'R'):
        H, M, L = L_[f'upperarm.{s}']
        out = 0.5 if s == 'L' else 0.0
        big = 1.0 if s == 'L' else 0.75
        B.plate(f'upperarm.{s}', H, M, -0.0, 0.1 + 0.06 * big, out - 0.2 * big, out + 0.2 * big, S_, off=0.012, thick=0.016)
        B.plate(f'upperarm.{s}', H, M, 0.09, 0.15 + 0.05 * big, out - 0.17 * big, out + 0.17 * big, S_, off=0.008, thick=0.012)
        B.plate(f'upperarm.{s}', H, M, 0.0, 0.012, out - 0.18 * big, out + 0.18 * big, Cu, off=0.03, thick=0.004)
        H, M, L = L_[f'forearm.{s}']
        B.plate(f'forearm.{s}', H, M, 0.3 * L, 0.95 * L, 0.0, 1.0, S_, off=0.004, thick=0.012)
        for f in (0.33, 0.92):
            B.plate(f'forearm.{s}', H, M, f * L - 0.008, f * L + 0.008, 0.0, 1.0, Cu, off=0.016, thick=0.004)
        B.put(f'forearm.{s}', sphere(0.034, 16, 8, sz=0.6), M @ H.matrix(0.02, 0.75, 0.0), D_)
        glove(B, J, s, mt['leather'], cuff=mt['leather'])
        # thigh plates, knee cops, shin guards, boots
        H, M, L = L_[f'thigh.{s}']
        B.plate(f'thigh.{s}', H, M, 0.2 * L, 0.78 * L, 0.12, 0.38, S_, off=0.005, thick=0.014)
        B.plate(f'thigh.{s}', H, M, 0.2 * L, 0.78 * L, (0.95 if s == 'L' else 0.45), (1.05 if s == 'L' else 0.55), mt['leather'], off=0.004, thick=0.008)
        H, M, L = L_[f'shin.{s}']
        B.plate(f'shin.{s}', H, M, -0.02, 0.12 * L, 0.1, 0.4, S_, off=0.008, thick=0.016)
        B.plate(f'shin.{s}', H, M, 0.16 * L, 0.5 * L, 0.12, 0.38, S_, off=0.012, thick=0.014)
        boot(B, J, s, mt['boots'], mt['gun'])
    # holster on the right thigh
    H, M, L = L_['thigh.R']
    B.put('thigh.R', roundbox(0.035, 0.16, 0.06, 0.3), M @ H.matrix(0.3 * L, 0.0, 0.03), mt['leather'])
    B.plate('thigh.R', H, M, 0.15 * L, 0.2 * L, 0.0, 1.0, mt['leather'], off=0.003, thick=0.008)
    # wrist launcher on the left gauntlet
    H, M, L = L_['forearm.L']
    B.put('forearm.L', roundbox(0.04, 0.09, 0.03, 0.3), M @ H.matrix(0.6 * L, 0.5, 0.016), D_)
    B.put('forearm.L', box(0.02, 0.03, 0.006), M @ H.matrix(0.6 * L, 0.5, 0.032), mt['teal'])
    # --- jetpack
    jp = T(0, 0.12, 1.36)
    B.put('chest', roundbox(0.2, 0.07, 0.28, 0.25), jp, D_)
    JH = Hull([(0.0, 0.05, 0.05, 0.05, 0, 2.3, 2.3), (0.04, 0.07, 0.07, 0.07, 0, 2.5, 2.5), (0.24, 0.068, 0.068, 0.068, 0, 2.5, 2.5), (0.28, 0.045, 0.045, 0.045, 0, 2.3, 2.3)])
    Mj = T(0, 0.2, 1.16) @ Matrix.Rotation(PI / 2, 4, 'X')  # local y -> world +z
    B.put('chest', hull_mesh(JH, rings=14, seg=28), Mj, S_)
    for k in range(3):
        B.put('chest', patch(JH, 0.06 + k * 0.09, 0.08 + k * 0.09, 0.0, 1.0, off=0.0, thick=0.004, step=0.02, sstep=0.02), Mj, Cu if k == 0 else D_)
    B.put('chest', cyl(0.06, 0.07, 0.05, 24, axis='z', z0=-0.05), T(0, 0.2, 1.16), mt['gun'])
    B.put('chest', cyl(0.048, 0.048, 0.006, 20, z0=-0.056), T(0, 0.2, 1.16), mt['teal'])
    for sx in (1, -1):
        B.put('chest', roundbox(0.012, 0.13, 0.2, 0.3), T(sx * 0.11, 0.2, 1.33, rz=sx * 0.15), S_)
        B.put('chest', box(0.03, 0.03, 0.12), T(sx * 0.12, 0.13, 1.42), D_)
    B.put('chest', cyl(0.005, 0.005, 0.2, 6), T(-0.07, 0.17, 1.58), D_)
    # --- helmet: shaped shell, horizontal visor slit, brow, crest, ear cans, rangefinder
    a = Vector((0, 0, hz - 0.045)); bb = Vector((0, 0, hz + 0.27))
    HH, MH, LH = B.seg('head', a, bb, [(0.0, 0.08, 0.1, 0.062, 0.012, 2.4, 2.4), (0.16, 0.112, 0.13, 0.112, 0.004, 2.5, 2.5), (0.45, 0.124, 0.138, 0.128, 0.0, 2.6, 2.6),
                                         (0.72, 0.12, 0.13, 0.124, 0.0, 2.4, 2.4), (0.9, 0.09, 0.09, 0.1, 0.0, 2.2, 2.2), (1.0, 0.02, 0.02, 0.02, 0.0, 2.0, 2.0)], S_, rings=24, segs=40)
    yv = 0.5 * LH
    B.plate('head', HH, MH, yv - 0.016, yv + 0.016, 0.25 - 0.17, 0.25 + 0.17, mt['visor'], off=-0.004, thick=0.006, ch=0.001)
    B.plate('head', HH, MH, yv + 0.017, yv + 0.04, 0.25 - 0.2, 0.25 + 0.2, D_, off=0.0, thick=0.008)
    B.plate('head', HH, MH, yv - 0.04, yv - 0.019, 0.25 - 0.12, 0.25 + 0.12, D_, off=0.0, thick=0.006)
    B.plate('head', HH, MH, yv - 0.003, yv + 0.003, 0.25 - 0.13, 0.25 + 0.13, mt['teal'], off=0.0035, thick=0.001, ch=0.0)
    B.plate('head', HH, MH, 0.0, 0.3 * LH, 0.12, 0.38, D_, off=0.0, thick=0.006)
    for k in range(4):
        B.put('head', box(0.05, 0.004, 0.005), MH @ HH.matrix(0.07 * LH + k * 0.012, 0.25, 0.007), Cu)
    B.plate('head', HH, MH, 0.6 * LH, 0.97 * LH, 0.245, 0.255, Cu, off=0.0, thick=0.012)
    for s_ in (0.0, 0.5):
        B.put('head', cyl(0.038, 0.034, 0.02, 24, axis='z'), MH @ HH.matrix(0.42 * LH, s_, 0.0), D_)
        B.put('head', cyl(0.018, 0.018, 0.006, 16, axis='z', z0=0.02), MH @ HH.matrix(0.42 * LH, s_, 0.0), Cu)
    B.put('head', cyl(0.004, 0.003, 0.18, 6, axis='z'), MH @ HH.matrix(0.55 * LH, 0.5, 0.02) @ T(rx=-0.3, ry=-0.4), D_)
    # --- cowl/poncho with folds and a ragged hem; rolled hood; half cape off the right shoulder
    def cowl(u, v):
        a_ = u * 2 * PI
        fold = 1 + 0.06 * math.sin(a_ * 11) * v + folds(u, v, 3, 0.05) * v
        r = (0.19 + 0.1 * v) * fold
        x = r * math.sin(a_) * 1.2
        y = -r * math.cos(a_) * 0.86 + 0.01
        hem = 0.03 * math.sin(u * 2 * PI * 9) + 0.02 * math.sin(u * 2 * PI * 4 + 1) + 0.015 * noise.noise(Vector((u * 40, 0, 0)))
        z = 1.565 - v * (0.15 + 0.045 * (1 + math.cos(a_)) + hem * v)
        return (x, y, z)
    B.put('chest', cloth_sheet(cowl, 96, 8, 0.006), Matrix.Identity(4), mt['poncho'])
    B.put('chest', torus(0.105, 0.035, 32, 10), T(0, 0.045, 1.56, rx=R(20), s=(1.2, 1.0, 1.0)), mt['poncho'])

    def cape(u, v):
        w = 0.22 + 0.07 * v
        x = (u - 0.5) * 2 * w - 0.04
        y = 0.25 + 0.04 * math.cos((u - 0.5) * 3) + 0.05 * v + folds(u, v, 7, 0.03) * v
        hem = 0.05 * math.sin(u * 23) * v ** 3 + 0.02 * noise.noise(Vector((u * 30, 2, 0))) * v
        return (x, y, 1.47 - (0.64 + hem) * v)
    B.put('cape', cloth_sheet(cape, 22, 16, 0.006), Matrix.Identity(4), mt['poncho'])
    # --- long-barrel blaster in the right hand
    h = J['hand.R'][0]
    g = Vector((h.x, h.y - 0.01, h.z - 0.09))
    B.put('hand.R', roundbox(0.03, 0.045, 0.12, 0.3), T(g.x, g.y - 0.03, g.z - 0.04), mt['gun'])
    B.put('hand.R', cyl(0.026, 0.026, 0.05, 10, axis='z'), T(g.x, g.y - 0.035, g.z - 0.095), Cu)
    B.put('hand.R', cyl(0.012, 0.01, 0.2, 14, axis='z', z0=-0.2), T(g.x, g.y - 0.04, g.z - 0.1), mt['gun'])
    for k in range(3):
        B.put('hand.R', cyl(0.016, 0.016, 0.01, 14, axis='z'), T(g.x, g.y - 0.04, g.z - 0.17 - k * 0.04), mt['gun'])
    B.put('hand.R', roundbox(0.026, 0.09, 0.04, 0.3), T(g.x, g.y + 0.025, g.z + 0.01, rx=R(-18)), mt['leather'])
    B.put('hand.R', cyl(0.01, 0.01, 0.08, 10, axis='z', z0=-0.12), T(g.x, g.y - 0.068, g.z - 0.04), D_)
    B.finish()
    return P


# ------------------------------------------------------------------ Legion trooper

def build_legion(P, J, mt):
    A, Bm = mt['legion'], mt['legion_lt']
    B = Body(P, [mt['bodyglove'], A, Bm, mt['slit'], mt['gun'], mt['tabard'], mt['boots']])
    hz = J['head'][0].z
    TH, TM, TL = torso(B, J, mt['bodyglove'])
    L_ = limbs(B, J, mt['bodyglove'], 0.97)
    # heavy angular cuirass in front/back halves with a glowing seam, ribbed abdomen
    B.plate('chest', TH, TM, 0.58 * TL, 0.88 * TL, 0.06, 0.44, A, off=0.01, thick=0.022)
    B.plate('chest', TH, TM, 0.58 * TL, 0.88 * TL, 0.56, 0.94, A, off=0.01, thick=0.02)
    B.plate('chest', TH, TM, 0.6 * TL, 0.84 * TL, 0.246, 0.254, mt['slit'], off=0.033, thick=0.002, ch=0.0)
    for k in range(3):
        B.plate('spine', TH, TM, (0.34 + k * 0.075) * TL, (0.4 + k * 0.075) * TL, 0.12, 0.38, Bm, off=0.006, thick=0.012)
    B.plate('chest', TH, TM, 0.88 * TL, 0.96 * TL, 0.0, 1.0, Bm, off=0.004, thick=0.016)
    belt(B, TH, TM, TL, 0.2, 0.06, Bm, buckle=mt['slit'], pouches=(0.1, 0.4, 0.6, 0.9), pouch_role=A)
    # tabards front and back
    for yy, sg in ((-0.15, -1), (0.15, 1)):
        def tab(u, v, yy=yy, sg=sg):
            return ((u - 0.5) * 0.2 * (1 - 0.12 * v), yy + sg * 0.02 * v + folds(u, v, 5 + yy, 0.012) * v, 1.04 - 0.5 * v)
        B.put('hips', cloth_sheet(tab, 6, 10, 0.005), Matrix.Identity(4), mt['tabard'])
    for s in ('L', 'R'):
        H, M, L = L_[f'upperarm.{s}']
        out = 0.5 if s == 'L' else 0.0
        B.plate(f'upperarm.{s}', H, M, -0.01, 0.2, out - 0.26, out + 0.26, A, off=0.014, thick=0.02)
        B.plate(f'upperarm.{s}', H, M, 0.0, 0.01, out - 0.24, out + 0.24, mt['slit'], off=0.036, thick=0.002, ch=0.0)
        B.plate(f'upperarm.{s}', H, M, 0.12, 0.24, out - 0.2, out + 0.2, Bm, off=0.01, thick=0.014)
        H, M, L = L_[f'forearm.{s}']
        B.plate(f'forearm.{s}', H, M, 0.2 * L, 0.92 * L, 0.0, 1.0, Bm, off=0.005, thick=0.014)
        glove(B, J, s, mt['bodyglove'], cuff=A)
        H, M, L = L_[f'thigh.{s}']
        B.plate(f'thigh.{s}', H, M, 0.15 * L, 0.8 * L, 0.06, 0.44, A, off=0.006, thick=0.016)
        H, M, L = L_[f'shin.{s}']
        B.plate(f'shin.{s}', H, M, -0.02, 0.14 * L, 0.06, 0.44, Bm, off=0.012, thick=0.018)
        B.plate(f'shin.{s}', H, M, 0.16 * L, 0.62 * L, 0.04, 0.46, A, off=0.014, thick=0.016)
        boot(B, J, s, mt['boots'], mt['gun'])
    # egg helmet: brow, cheek guards, vertical red slit, chin rebreather, side fins
    a = Vector((0, 0, hz - 0.05)); bb = Vector((0, 0, hz + 0.28))
    HH, MH, LH = B.seg('head', a, bb, [(0.0, 0.07, 0.1, 0.06, 0.02, 2.2, 2.2), (0.18, 0.11, 0.135, 0.11, 0.008, 2.4, 2.4), (0.5, 0.122, 0.14, 0.128, 0.0, 2.4, 2.4),
                                         (0.78, 0.11, 0.12, 0.12, 0.0, 2.3, 2.3), (1.0, 0.02, 0.02, 0.02, 0.0, 2.0, 2.0)], A, rings=24, segs=40)
    B.plate('head', HH, MH, 0.3 * LH, 0.72 * LH, 0.243, 0.257, mt['slit'], off=0.0, thick=0.004, ch=0.0)
    B.plate('head', HH, MH, 0.6 * LH, 0.78 * LH, 0.1, 0.4, Bm, off=0.0, thick=0.01)
    for s0, s1 in ((0.05, 0.2), (0.3, 0.45)):
        B.plate('head', HH, MH, 0.05 * LH, 0.5 * LH, s0, s1, Bm, off=0.0, thick=0.01)
    B.put('head', cyl(0.034, 0.028, 0.05, 18, axis='z'), MH @ HH.matrix(0.12 * LH, 0.25, 0.0) @ T(rx=0.3), Bm)
    for k in range(3):
        B.put('head', box(0.04, 0.004, 0.004), MH @ HH.matrix(0.1 * LH + k * 0.01, 0.25, 0.05), mt['gun'])
    for s_ in (0.0, 0.5):
        B.put('head', roundbox(0.012, 0.16, 0.04, 0.3), MH @ HH.matrix(0.7 * LH, s_, 0.0) @ T(rx=0.2), Bm)
    # rifle held across the body (on the chest bone, like v1)
    rx, ry, rz = -0.1, -0.33, 1.2
    Mr = T(rx, ry, rz, rx=R(-4), rz=R(4))
    B.put('chest', roundbox(0.04, 0.34, 0.07, 0.2), Mr, mt['gun'])
    B.put('chest', cyl(0.018, 0.016, 0.3, 14, axis='y'), Mr @ T(0.01, -0.47, 0.012), mt['gun'])
    B.put('chest', cyl(0.026, 0.026, 0.06, 14, axis='y'), Mr @ T(0.01, -0.2, 0.012), mt['gun'])
    B.put('chest', box(0.008, 0.2, 0.008), Mr @ T(-0.022, 0.0, 0.02), mt['slit'])
    B.put('chest', roundbox(0.022, 0.03, 0.09, 0.2), Mr @ T(0, 0.07, -0.06, rx=R(15)), mt['gun'])
    B.put('chest', roundbox(0.03, 0.14, 0.05, 0.2), Mr @ T(0, 0.22, -0.01), mt['gun'])
    B.put('chest', roundbox(0.03, 0.08, 0.03, 0.2), Mr @ T(0, -0.05, 0.05), mt['gun'])
    B.finish()
    return P


# ------------------------------------------------------------------ villagers of Dusthaven

def build_villager(P, J, mt, hood_color='cloth'):
    cl = mt[hood_color]
    B = Body(P, [cl, mt['cloth_dark'], mt['leather'], mt['rust'], mt['visor']])
    hz = J['head'][0].z
    TH, TM, TL = torso(B, J, mt['cloth_dark'], 0.98)
    L_ = limbs(B, J, cl, 1.15, skip=('thigh',))
    for s in ('L', 'R'):
        glove(B, J, s, mt['leather'], cuff=cl)
        boot(B, J, s, mt['leather'], mt['leather'], h=0.35)
        H, M, L = L_[f'forearm.{s}']
        for f in (0.35, 0.55, 0.75):
            B.plate(f'forearm.{s}', H, M, f * L, f * L + 0.02, 0.0, 1.0, mt['cloth_dark'], off=0.003, thick=0.004)
    # long robe: upper body on the chest, skirt on the hips (falls to the shins)
    RU = Hull([(0.0, 0.2, 0.14, 0.14, 0, 2.8, 2.8), (0.25, 0.21, 0.14, 0.13, 0.0, 3.0, 3.0), (0.4, 0.17, 0.11, 0.1, 0.0, 2.8, 2.8), (0.47, 0.08, 0.07, 0.07, 0.0, 2.3, 2.3)])
    Mu, _ = frame(Vector((0, 0, 1.1)), Vector((0, 0, 1.6)))
    B.put('chest', hull_mesh(RU, rings=16, seg=40), Mu, cl)
    def skirt(u, v):
        a_ = u * 2 * PI
        r = 0.2 + 0.11 * v + folds(u, v, 11, 0.03) * v
        return (r * math.sin(a_) * 1.05, -r * math.cos(a_) * 0.85, 1.12 - 0.84 * v + 0.02 * math.sin(a_ * 5) * v)
    B.put('hips', cloth_sheet(skirt, 64, 10, 0.008), Matrix.Identity(4), cl)
    B.plate('hips', TH, TM, 0.2 * TL, 0.27 * TL, 0.0, 1.0, mt['leather'], off=0.07, thick=0.012)
    # sash and a bag
    def sash(u, v):
        t_ = v
        return (0.17 - 0.34 * t_ + (u - 0.5) * 0.06, -0.15 - 0.02 * math.sin(t_ * PI), 1.48 - 0.42 * t_)
    B.put('chest', cloth_sheet(sash, 3, 12, 0.006), Matrix.Identity(4), mt['rust'])
    B.put('hips', roundbox(0.12, 0.06, 0.13, 0.3), T(-0.22, 0.02, 0.98), mt['leather'])
    # hood, face wrap, goggles
    a = Vector((0, 0, hz - 0.04)); bb = Vector((0, 0, hz + 0.26))
    HH, MH, LH = B.seg('head', a, bb, [(0.0, 0.085, 0.09, 0.08, 0.0, 2.4, 2.4), (0.4, 0.105, 0.115, 0.11, 0.0, 2.4, 2.4), (0.8, 0.095, 0.1, 0.105, 0.0, 2.3, 2.3), (1.0, 0.02, 0.02, 0.02, 0.0, 2.0, 2.0)], mt['cloth_dark'], rings=18, segs=32)
    HD = Hull([(-0.06, 0.13, 0.13, 0.16, -0.01, 2.2, 2.2), (0.12, 0.14, 0.14, 0.15, 0.0, 2.3, 2.3), (0.26, 0.12, 0.12, 0.13, -0.02, 2.2, 2.2), (0.33, 0.03, 0.03, 0.04, -0.02, 2.0, 2.0)])
    # hood: open at the front (skip s in the face window)
    for s0, s1 in ((0.38, 1.12),):
        B.put('head', patch(HD, -0.06, 0.33, s0, s1, off=0.0, thick=0.008, step=0.03, sstep=0.02), MH, cl)
    B.put('head', patch(HD, 0.18, 0.33, 0.1, 0.4, off=0.0, thick=0.008, step=0.03, sstep=0.02), MH, cl)
    B.plate('head', HH, MH, 0.02 * LH, 0.42 * LH, 0.08, 0.42, mt['cloth_dark'], off=0.012, thick=0.01)
    for s_ in (0.2, 0.3):
        B.put('head', cyl(0.024, 0.022, 0.02, 16, axis='z'), MH @ HH.matrix(0.55 * LH, s_, 0.004), mt['rust'])
        B.put('head', cyl(0.018, 0.018, 0.004, 16, axis='z', z0=0.02), MH @ HH.matrix(0.55 * LH, s_, 0.004), mt['visor'])
    B.plate('head', HH, MH, 0.53 * LH, 0.58 * LH, 0.0, 1.0, mt['leather'], off=0.003, thick=0.004)
    B.finish()
    return P


# ------------------------------------------------------------------ officers: Kreel (warlord) and Holt (marshal)

def build_officer(P, J, mt, helmet='warlord'):
    hz = J['head'][0].z
    if helmet == 'warlord':
        U, A, Bm = mt['officer'], mt['walker_dark'], mt['steel_dark']
        B = Body(P, [U, A, Bm, mt['boots'], mt['redglow'], mt['red'], mt['gun'], mt['copper']])
        TH, TM, TL = torso(B, J, U, 1.05, 1.05)
        L_ = limbs(B, J, U, 1.05)
        # black plate armour, layered and spiked, glowing chest core
        B.plate('chest', TH, TM, 0.56 * TL, 0.9 * TL, 0.04, 0.46, A, off=0.012, thick=0.024)
        B.plate('chest', TH, TM, 0.56 * TL, 0.9 * TL, 0.54, 0.96, A, off=0.012, thick=0.022)
        for k in range(4):
            B.plate('spine', TH, TM, (0.3 + k * 0.07) * TL, (0.36 + k * 0.07) * TL, 0.1, 0.4, Bm, off=0.008, thick=0.014)
        B.put('chest', roundbox(0.06, 0.02, 0.06, 0.3), TM @ TH.matrix(0.74 * TL, 0.25, 0.036), mt['redglow'])
        B.plate('chest', TH, TM, 0.9 * TL, 1.0 * TL, 0.0, 1.0, A, off=0.012, thick=0.04)
        belt(B, TH, TM, TL, 0.2, 0.06, Bm, buckle=mt['redglow'], pouches=(0.1, 0.4, 0.6, 0.9), pouch_role=A)
        for s in ('L', 'R'):
            H, M, L = L_[f'upperarm.{s}']
            out = 0.5 if s == 'L' else 0.0
            for k in range(3):
                B.plate(f'upperarm.{s}', H, M, -0.02 + k * 0.06, 0.1 + k * 0.06, out - 0.28 + k * 0.03, out + 0.28 - k * 0.03, A, off=0.022 - k * 0.006, thick=0.018)
            for k in range(3):
                B.put(f'upperarm.{s}', cyl(0.016, 0.0, 0.09, 10, axis='z'), M @ H.matrix(0.02 + k * 0.03, out, 0.035) @ T(rx=-0.2), A)
            H, M, L = L_[f'forearm.{s}']
            B.plate(f'forearm.{s}', H, M, 0.15 * L, 0.95 * L, 0.0, 1.0, A, off=0.006, thick=0.016)
            glove(B, J, s, mt['boots'], cuff=A)
            H, M, L = L_[f'thigh.{s}']
            B.plate(f'thigh.{s}', H, M, 0.1 * L, 0.85 * L, 0.0, 0.5, A, off=0.008, thick=0.018)
            H, M, L = L_[f'shin.{s}']
            B.plate(f'shin.{s}', H, M, -0.03, 0.62 * L, 0.0, 0.5, A, off=0.016, thick=0.02)
            boot(B, J, s, mt['boots'], mt['gun'])
        # crowned helmet: tall shell, glowing visor band, swept horns and a centre spike
        a = Vector((0, 0, hz - 0.05)); bb = Vector((0, 0, hz + 0.31))
        HH, MH, LH = B.seg('head', a, bb, [(0.0, 0.08, 0.1, 0.07, 0.02, 2.2, 2.2), (0.2, 0.115, 0.13, 0.12, 0.006, 2.6, 2.6), (0.55, 0.125, 0.14, 0.13, 0.0, 2.6, 2.6),
                                             (0.82, 0.1, 0.11, 0.12, -0.01, 2.4, 2.4), (1.0, 0.03, 0.03, 0.03, -0.02, 2.0, 2.0)], A, rings=24, segs=40)
        B.plate('head', HH, MH, 0.44 * LH, 0.5 * LH, 0.12, 0.38, mt['redglow'], off=0.0, thick=0.004, ch=0.0)
        B.plate('head', HH, MH, 0.52 * LH, 0.62 * LH, 0.08, 0.42, Bm, off=0.0, thick=0.012)
        B.plate('head', HH, MH, 0.05 * LH, 0.4 * LH, 0.1, 0.4, Bm, off=0.0, thick=0.01)
        for s_ in (0.0, 0.5):
            B.put('head', cyl(0.022, 0.0, 0.22, 12, axis='z'), MH @ HH.matrix(0.78 * LH, s_, -0.01) @ T(rx=-0.6), A)
        B.put('head', cyl(0.018, 0.0, 0.16, 12, axis='z'), MH @ HH.matrix(0.92 * LH, 0.25, -0.01) @ T(rx=0.25), A)
        # long red mantle with heavy folds
        def cape(u, v):
            w = 0.27 + 0.15 * v
            return ((u - 0.5) * 2 * w, 0.18 + 0.05 * math.cos((u - 0.5) * 3) + 0.07 * v + folds(u, v, 13, 0.05) * v + 0.02 * math.sin(u * 30) * v,
                    1.5 - 1.28 * v + 0.02 * noise.noise(Vector((u * 25, 4, 0))) * v)
        B.put('cape', cloth_sheet(cape, 28, 20, 0.008), Matrix.Identity(4), mt['red'])
        B.put('chest', torus(0.14, 0.03, 32, 8), T(0, 0.08, 1.52, rx=0.3, s=(1.3, 1.0, 1.0)), mt['red'])
    else:
        navy = mat('MarshalNavy', (0.03, 0.045, 0.085), 0.0, 0.72)
        U, Wt, Bl = navy, mt['white'], navy
        B = Body(P, [U, Wt, mt['boots'], mt['visor'], mt['gun'], mt['leather'], mt['copper']])
        TH, TM, TL = torso(B, J, U, 0.97, 1.02)
        L_ = limbs(B, J, U, 0.95)
        # Concord marshal: white chest armour over a blue flight suit, shoulder boards, gear harness
        B.plate('chest', TH, TM, 0.58 * TL, 0.88 * TL, 0.08, 0.42, Wt, off=0.008, thick=0.016)
        B.plate('chest', TH, TM, 0.58 * TL, 0.88 * TL, 0.58, 0.92, Wt, off=0.008, thick=0.014)
        B.plate('chest', TH, TM, 0.7 * TL, 0.72 * TL, 0.08, 0.42, U, off=0.026, thick=0.003, ch=0.0)
        B.put('chest', roundbox(0.035, 0.008, 0.045, 0.3), TM @ TH.matrix(0.78 * TL, 0.32, 0.026), mt['copper'])
        belt(B, TH, TM, TL, 0.2, 0.05, mt['leather'], buckle=mt['copper'], pouches=(0.12, 0.38, 0.62), pouch_role=mt['leather'])
        for s in ('L', 'R'):
            H, M, L = L_[f'upperarm.{s}']
            out = 0.5 if s == 'L' else 0.0
            B.plate(f'upperarm.{s}', H, M, -0.01, 0.12, out - 0.2, out + 0.2, Wt, off=0.01, thick=0.012)
            H, M, L = L_[f'forearm.{s}']
            B.plate(f'forearm.{s}', H, M, 0.55 * L, 0.95 * L, 0.0, 1.0, mt['leather'], off=0.004, thick=0.008)
            glove(B, J, s, mt['boots'], cuff=mt['boots'])
            H, M, L = L_[f'thigh.{s}']
            B.plate(f'thigh.{s}', H, M, 0.3 * L, 0.5 * L, 0.3 if s == 'L' else 0.8, 0.7 if s == 'L' else 1.2, mt['leather'], off=0.004, thick=0.008)
            H, M, L = L_[f'shin.{s}']
            B.plate(f'shin.{s}', H, M, -0.02, 0.1 * L, 0.12, 0.38, Wt, off=0.008, thick=0.012)
            boot(B, J, s, mt['boots'], mt['gun'], h=0.62)
        H, M, L = L_['thigh.R']
        B.put('thigh.R', roundbox(0.032, 0.14, 0.055, 0.3), M @ H.matrix(0.3 * L, 0.0, 0.03), mt['leather'])
        # flight helmet with a wraparound tinted visor and a blue crest stripe
        a = Vector((0, 0, hz - 0.03)); bb = Vector((0, 0, hz + 0.27))
        HH, MH, LH = B.seg('head', a, bb, [(0.0, 0.085, 0.09, 0.08, -0.005, 2.3, 2.3), (0.25, 0.115, 0.125, 0.12, 0.0, 2.4, 2.4), (0.55, 0.122, 0.132, 0.13, 0.0, 2.4, 2.4),
                                             (0.82, 0.105, 0.11, 0.115, -0.005, 2.3, 2.3), (1.0, 0.02, 0.02, 0.02, -0.01, 2.0, 2.0)], Wt, rings=24, segs=40)
        B.plate('head', HH, MH, 0.28 * LH, 0.6 * LH, 0.07, 0.43, mt['visor'], off=0.0, thick=0.008, ch=0.002)
        B.plate('head', HH, MH, 0.6 * LH, 0.66 * LH, 0.05, 0.45, U, off=0.0, thick=0.01)
        B.plate('head', HH, MH, 0.66 * LH, 1.0 * LH, 0.235, 0.265, U, off=0.0, thick=0.006)
        B.plate('head', HH, MH, 0.0, 0.26 * LH, 0.12, 0.38, U, off=0.0, thick=0.008)
        for s_ in (0.0, 0.5):
            B.put('head', cyl(0.036, 0.032, 0.02, 24, axis='z'), MH @ HH.matrix(0.42 * LH, s_, 0.0), U)
        B.put('head', cyl(0.004, 0.003, 0.14, 6, axis='z'), MH @ HH.matrix(0.5 * LH, 0.0, 0.02) @ T(rx=-0.3), mt['gun'])
    B.finish()
    return P
