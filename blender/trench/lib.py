"""Shared Blender builders for IRONCLAD: materials, rigid-part rigs, characters,
the ship, the walker and the props. Used by assets.py (GLB export for the game) and
cutscenes.py (rendered story scenes), so the game and the films use the same models."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler, Quaternion, noise

FPS = 30
R = math.radians

# ---------------------------------------------------------------- scene utils

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.objects, bpy.data.actions, bpy.data.armatures):
        for b in list(c):
            c.remove(b)

def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj

# ---------------------------------------------------------------- materials

_MATS = {}

def mat(name, color=(0.5, 0.5, 0.5), metal=0.0, rough=0.5, emit=None, emit_str=0.0,
        coat=0.0, alpha=1.0, double=False, spec=0.5):
    if name in _MATS:
        return _MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Specular IOR Level'].default_value = spec
    if coat:
        p.inputs['Coat Weight'].default_value = coat
        p.inputs['Coat Roughness'].default_value = 0.08
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1)
        p.inputs['Emission Strength'].default_value = emit_str
    if alpha < 1:
        p.inputs['Alpha'].default_value = alpha
    m.use_backface_culling = not double
    m.diffuse_color = (*color, 1)
    _MATS[name] = m
    return m

def M():
    """The palette, made on first use."""
    return dict(
        steel=mat('Starsteel', (0.3, 0.295, 0.285), 1.0, 0.3),
        steel_dark=mat('StarsteelDark', (0.14, 0.14, 0.145), 1.0, 0.4),
        copper=mat('Copper', (0.72, 0.4, 0.22), 1.0, 0.33),
        suit=mat('FlightSuit', (0.035, 0.04, 0.035), 0.0, 0.86),
        leather=mat('Leather', (0.06, 0.035, 0.02), 0.0, 0.6),
        poncho=mat('Poncho', (0.075, 0.05, 0.032), 0.0, 0.97, double=True),
        visor=mat('Visor', (0.004, 0.006, 0.007), 0.3, 0.05, spec=1.0),
        teal=mat('TealGlow', (0.2, 1.0, 0.85), 0.0, 0.3, emit=(0.2, 1.0, 0.85), emit_str=6.0),
        gun=mat('GunMetal', (0.035, 0.035, 0.038), 0.85, 0.42),
        legion=mat('LegionArmor', (0.075, 0.075, 0.085), 0.55, 0.36),
        legion_lt=mat('LegionPlate', (0.2, 0.2, 0.22), 0.6, 0.38),
        bodyglove=mat('BodyGlove', (0.012, 0.012, 0.013), 0.0, 0.62),
        tabard=mat('Tabard', (0.28, 0.025, 0.02), 0.0, 0.9, double=True),
        slit=mat('RedSlit', (1.0, 0.12, 0.05), 0.0, 0.3, emit=(1.0, 0.1, 0.04), emit_str=14.0),
        fur=mat('PipFur', (0.68, 0.5, 0.34), 0.0, 0.95),
        fur_tip=mat('PipFurTip', (0.52, 0.42, 0.62), 0.0, 0.9),
        eye=mat('PipEye', (0.95, 0.55, 0.08), 0.0, 0.05, emit=(1.0, 0.5, 0.05), emit_str=0.6, spec=1.0),
        pupil=mat('PipPupil', (0.004, 0.003, 0.003), 0.0, 0.03, spec=1.0),
        nose=mat('PipNose', (0.35, 0.18, 0.22), 0.0, 0.4),
        glow=mat('PsiGlow', (0.45, 1.0, 0.95), 0.0, 0.3, emit=(0.35, 1.0, 0.9), emit_str=9.0),
        hull=mat('Hull', (0.5, 0.5, 0.49), 0.85, 0.48),
        hull_dark=mat('HullDark', (0.16, 0.16, 0.17), 0.7, 0.55),
        engine=mat('EngineGlow', (1.0, 0.7, 0.4), 0.0, 0.2, emit=(1.0, 0.55, 0.25), emit_str=3.0),
        glass=mat('Canopy', (0.02, 0.03, 0.035), 0.4, 0.06, spec=1.0),
        walker=mat('WalkerPaint', (0.2, 0.2, 0.21), 0.45, 0.5),
        walker_dark=mat('WalkerDark', (0.08, 0.08, 0.085), 0.5, 0.55),
        red=mat('WarlordRed', (0.42, 0.03, 0.02), 0.0, 0.55, double=True),
        redglow=mat('RedGlow', (1.0, 0.1, 0.05), 0.0, 0.3, emit=(1.0, 0.08, 0.03), emit_str=10.0),
        adobe=mat('Adobe', (0.42, 0.29, 0.18), 0.0, 0.95),
        adobe_dark=mat('AdobeDark', (0.26, 0.17, 0.1), 0.0, 0.95),
        cloth=mat('Cloth', (0.45, 0.36, 0.26), 0.0, 0.97, double=True),
        cloth_dark=mat('ClothDark', (0.24, 0.18, 0.13), 0.0, 0.97, double=True),
        rust=mat('RustMetal', (0.36, 0.25, 0.17), 0.6, 0.7),
        metal=mat('Metal', (0.42, 0.43, 0.44), 0.9, 0.45),
        crate=mat('CrateGreen', (0.2, 0.24, 0.18), 0.3, 0.6),
        panel=mat('DominionPanel', (0.11, 0.105, 0.11), 0.4, 0.45),
        panel_lt=mat('DominionLight', (0.3, 0.28, 0.27), 0.4, 0.42),
        light=mat('PanelLight', (1, 0.95, 0.85), 0.0, 0.3, emit=(1.0, 0.9, 0.75), emit_str=6.0),
        rock=mat('Sandstone', (0.5, 0.31, 0.19), 0.0, 0.92),
        officer=mat('OfficerGrey', (0.2, 0.21, 0.21), 0.0, 0.75),
        boots=mat('Boots', (0.02, 0.02, 0.02), 0.2, 0.3),
        pilot=mat('PilotBlue', (0.08, 0.16, 0.32), 0.0, 0.7),
        white=mat('VestWhite', (0.8, 0.8, 0.78), 0.0, 0.6),
    )

# ---------------------------------------------------------------- mesh primitives (bmesh)

def _xf(bm, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    m = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm

def bm_box(sx, sy, sz, bevel=0.0, seg=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, affect='EDGES', profile=0.5)
    return bm

def bm_cyl(r1, r2, depth, seg=16, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth)
    return bm

def bm_sphere(r, seg=24, rings=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    return bm

def bm_ico(r, sub=3):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    return bm

def bm_torus(R_, r, seg=24, rseg=8):
    bm = bmesh.new()
    verts = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        ring = []
        for j in range(rseg):
            b = 2 * math.pi * j / rseg
            ring.append(bm.verts.new(((R_ + r * math.cos(b)) * math.cos(a), (R_ + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
        verts.append(ring)
    for i in range(seg):
        for j in range(rseg):
            a, b = verts[i][j], verts[(i + 1) % seg][j]
            c, d = verts[(i + 1) % seg][(j + 1) % rseg], verts[i][(j + 1) % rseg]
            bm.faces.new((a, b, c, d))
    return bm

def bm_between(a, b, r1, r2, seg=14):
    """Tapered cylinder from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bm_cyl(r1, r2, d.length, seg)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    m = Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm

def bm_grid(nx, ny, fn):
    """Grid surface: fn(u, v) -> (x, y, z) for u, v in [0, 1]."""
    bm = bmesh.new()
    vs = [[bm.verts.new(fn(i / nx, j / ny)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
    return bm

def deform(bm, fn):
    for v in bm.verts:
        v.co = Vector(fn(v.co.copy()))
    return bm

# ---------------------------------------------------------------- objects

def obj_from_bm(name, bm, material=None, smooth=True, sharp=38, coll=None):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    if material:
        me.materials.append(material)
    if smooth:
        me.shade_smooth()
        if sharp:
            me.set_sharp_from_angle(angle=R(sharp))
    ob = bpy.data.objects.new(name, me)
    link(ob, coll)
    return ob

class Parts:
    """Collects rigid parts, each bound 100% to one bone, then joins them into one skinned mesh."""
    def __init__(self, name):
        self.name = name
        self.objs = []

    def add(self, bm, material, bone=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, sharp=38):
        _xf(bm, loc, rot, scale)
        ob = obj_from_bm(f'{self.name}_p{len(self.objs)}', bm, material, smooth, sharp)
        if bone:
            ob.vertex_groups.new(name=bone).add(list(range(len(ob.data.vertices))), 1.0, 'REPLACE')
        self.objs.append(ob)
        return ob

    def join(self, armature=None):
        bpy.ops.object.select_all(action='DESELECT')
        for o in self.objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = self.objs[0]
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = self.name
        ob.data.name = self.name
        if armature:
            ob.parent = armature
            mod = ob.modifiers.new('Armature', 'ARMATURE')
            mod.object = armature
        return ob

# ---------------------------------------------------------------- humanoid rig

def humanoid_joints(h=1.0, wide=1.0):
    """Joint positions for a ~1.8 m figure facing -Y (left = +X). h scales height, wide the shoulders."""
    s = h
    J = {
        'hips': ((0, 0, 0.98), (0, 0, 1.10)),
        'spine': ((0, 0, 1.10), (0, 0, 1.30)),
        'chest': ((0, 0, 1.30), (0, 0, 1.50)),
        'neck': ((0, 0, 1.50), (0, 0, 1.585)),
        'head': ((0, 0, 1.585), (0, 0, 1.80)),
        'cape': ((0, 0.17, 1.47), (0, 0.2, 1.0)),
    }
    for side, sx in (('L', 1), ('R', -1)):
        J[f'upperarm.{side}'] = ((sx * 0.205 * wide, 0, 1.455), (sx * 0.225 * wide, 0, 1.17))
        J[f'forearm.{side}'] = ((sx * 0.225 * wide, 0, 1.17), (sx * 0.235 * wide, 0, 0.925))
        J[f'hand.{side}'] = ((sx * 0.235 * wide, 0, 0.925), (sx * 0.235 * wide, 0, 0.83))
        J[f'thigh.{side}'] = ((sx * 0.1, 0, 0.965), (sx * 0.1, 0, 0.53))
        J[f'shin.{side}'] = ((sx * 0.1, 0, 0.53), (sx * 0.1, 0.02, 0.1))
        J[f'foot.{side}'] = ((sx * 0.1, 0.02, 0.1), (sx * 0.1, -0.13, 0.03))
    J = {k: (Vector(a) * s, Vector(b) * s) for k, (a, b) in J.items()}
    return J

PARENT = {
    'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck', 'cape': 'chest',
    'upperarm.L': 'chest', 'upperarm.R': 'chest', 'forearm.L': 'upperarm.L', 'forearm.R': 'upperarm.R',
    'hand.L': 'forearm.L', 'hand.R': 'forearm.R', 'thigh.L': 'hips', 'thigh.R': 'hips',
    'shin.L': 'thigh.L', 'shin.R': 'thigh.R', 'foot.L': 'shin.L', 'foot.R': 'shin.R',
}

def make_armature(name, joints, parents):
    arm = bpy.data.armatures.new(name + 'Rig')
    ob = bpy.data.objects.new(name + 'Rig', arm)
    link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for k, (a, b) in joints.items():
        e = arm.edit_bones.new(k)
        e.head, e.tail = a, b
        e.roll = 0
        eb[k] = e
    for k, p in parents.items():
        if k in eb and p in eb:
            eb[k].parent = eb[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob

# ---------------------------------------------------------------- animation keying

def key_action(rig, name, seconds, pose_fn, loop=True):
    """pose_fn(t) -> {bone: (rx, ry, rz) armature-axis euler relative to parent, 'loc': (dx,dy,dz) for hips}."""
    rig.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data.action = act
    n = max(2, round(seconds * FPS))
    prev = {}
    bones = rig.pose.bones
    for f in range(n + 1):
        t = (f % n if loop else f) / FPS
        pose = pose_fn(t)
        for pb in bones:
            e = pose.get(pb.name, (0, 0, 0))
            B = pb.bone.matrix_local.to_3x3()
            Q = Euler(e, 'XYZ').to_matrix()
            q = (B.inverted() @ Q @ B).to_quaternion()
            if pb.name in prev and prev[pb.name].dot(q) < 0:
                q.negate()
            prev[pb.name] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f + 1)
            if pb.name == 'hips':
                d = Vector(pose.get('loc', (0, 0, 0)))
                pb.location = B.inverted() @ d
                pb.keyframe_insert('location', frame=f + 1)
    for pb in bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    return act

def S(x):
    return math.sin(x)

def C(x):
    return math.cos(x)

def _arms_free(p, swing, elbow):
    return {
        'upperarm.L': (swing * S(p), 0, R(-4)), 'upperarm.R': (-swing * S(p), 0, R(4)),
        'forearm.L': (-elbow - 0.15 * max(0, -S(p)), 0, 0), 'forearm.R': (-elbow - 0.15 * max(0, S(p)), 0, 0),
    }

def _arms_rifle():
    # Rifle is mounted on the chest bone; the arms reach for it.
    return {
        'upperarm.R': (R(-28), R(0), R(-22)), 'forearm.R': (R(-78), R(0), R(28)), 'hand.R': (R(-10), 0, R(10)),
        'upperarm.L': (R(-52), R(0), R(28)), 'forearm.L': (R(-50), R(0), R(-48)), 'hand.L': (R(-10), 0, 0),
    }

def _legs(p, A, knee, lift):
    d = {}
    for side, ph in (('L', p), ('R', p + math.pi)):
        th = -A * S(ph)
        kn = knee * (0.15 + 0.85 * max(0.0, S(ph + 1.6)) ** 1.5) + lift * max(0.0, -C(ph)) * 0
        d[f'thigh.{side}'] = (th - 0.05, 0, 0)
        d[f'shin.{side}'] = (kn, 0, 0)
        d[f'foot.{side}'] = (-(th + kn) * 0.55 + 0.05, 0, 0)
    return d

def humanoid_actions(rig, arms='free'):
    """Idle / Walk / Run / Jet / Death / Hit / Gesture for a humanoid rig."""
    acts = {}

    def upper(base, p=0, swing=0.0, elbow=0.25):
        if arms == 'rifle':
            base.update(_arms_rifle())
        else:
            base.update(_arms_free(p, swing, elbow))
        return base

    def idle(t):
        b = 2 * math.pi * t / 3.0
        d = {'chest': (0.015 * S(b), 0, 0), 'head': (0.02 * S(b + 1), 0.0, 0.05 * S(b * 0.5)),
             'spine': (0.01, 0, 0), 'loc': (0, 0, -0.004 * (1 + S(b)))}
        d['thigh.L'] = (0.0, 0, R(2)); d['thigh.R'] = (0.0, 0, R(-2))
        d['cape'] = (R(4) + 0.03 * S(b), 0, 0)
        upper(d, 0, 0, 0.18)
        if arms != 'rifle':
            d['upperarm.L'] = (0.02 * S(b), 0, R(-6)); d['upperarm.R'] = (0.02 * S(b), 0, R(6))
        return d
    acts['Idle'] = key_action(rig, 'Idle', 3.0, idle)

    def gait(T, A, knee, swing, elbow, lean, bob):
        def f(t):
            p = 2 * math.pi * t / T
            d = _legs(p, A, knee, 0)
            d['spine'] = (lean * 0.5, 0, 0.06 * S(p))
            d['chest'] = (lean * 0.5, 0, -0.1 * S(p))
            d['head'] = (-lean * 0.8, 0, 0.04 * S(p))
            d['hips'] = (0, 0, -0.08 * S(p))
            d['loc'] = (0, 0, -bob * 0.5 + bob * C(2 * p))
            d['cape'] = (R(10) + lean * 1.2 + 0.05 * S(2 * p), 0, 0.04 * S(p))
            return upper(d, p, swing, elbow)
        return f
    acts['Walk'] = key_action(rig, 'Walk', 1.1, gait(1.1, 0.42, 0.75, 0.35, 0.3, R(4), 0.02))
    acts['Run'] = key_action(rig, 'Run', 0.68, gait(0.68, 0.78, 1.45, 0.75, 1.3, R(14), 0.045))

    def jet(t):
        b = 2 * math.pi * t / 1.0
        d = {'thigh.L': (R(-20) + 0.04 * S(b), 0, R(4)), 'thigh.R': (R(-8) + 0.04 * S(b + 1), 0, R(-4)),
             'shin.L': (R(40), 0, 0), 'shin.R': (R(24), 0, 0), 'foot.L': (R(30), 0, 0), 'foot.R': (R(30), 0, 0),
             'spine': (R(6), 0, 0), 'cape': (R(45) + 0.12 * S(b * 2), 0, 0.08 * S(b * 3))}
        upper(d, 0, 0, 0.4)
        if arms != 'rifle':
            d['upperarm.L'] = (R(-10), 0, R(-25)); d['upperarm.R'] = (R(-10), 0, R(25))
        return d
    acts['Jet'] = key_action(rig, 'Jet', 1.0, jet)

    def death(t):
        k = min(1.0, t / 0.9)
        e = k * k * (3 - 2 * k)
        land = max(0.0, min(1.0, (t - 0.75) / 0.15))
        d = {'hips': (R(-80) * e, 0, R(10) * e), 'loc': (0, 0.25 * e, -0.82 * e),
             'spine': (R(-10) * e, 0, 0), 'chest': (R(-8) * e, 0, 0), 'head': (R(-25) * e + R(8) * land, 0, R(20) * e),
             'thigh.L': (R(-50) * e, 0, R(8) * e), 'thigh.R': (R(-30) * e, 0, R(-10) * e),
             'shin.L': (R(60) * e, 0, 0), 'shin.R': (R(20) * e, 0, 0), 'cape': (R(30) * e, 0, 0)}
        if arms == 'rifle':
            d.update({kk: tuple(x * (1 - e) for x in v) for kk, v in _arms_rifle().items()})
        d['upperarm.L'] = tuple(a + b for a, b in zip(d.get('upperarm.L', (0, 0, 0)), (R(-30) * e, 0, R(-60) * e)))
        d['upperarm.R'] = tuple(a + b for a, b in zip(d.get('upperarm.R', (0, 0, 0)), (R(-50) * e, 0, R(70) * e)))
        return d
    acts['Death'] = key_action(rig, 'Death', 1.2, death, loop=False)

    def hit(t):
        k = math.sin(min(1.0, t / 0.3) * math.pi)
        d = {'spine': (R(-12) * k, 0, R(6) * k), 'chest': (R(-8) * k, 0, 0), 'head': (R(-14) * k, 0, 0)}
        return upper(d, 0, 0, 0.2)
    acts['Hit'] = key_action(rig, 'Hit', 0.3, hit, loop=False)

    def gesture(t):
        k = math.sin(min(1.0, t / 2.0) * math.pi)
        d = idle(t)
        if arms != 'rifle':
            d['upperarm.L'] = (R(-55) * k, 0, R(-10) * k)
            d['forearm.L'] = (R(-50) * k, 0, 0)
            d['head'] = (R(4) * k, 0, R(10) * k)
        return d
    acts['Gesture'] = key_action(rig, 'Gesture', 2.0, gesture, loop=False)
    rig.animation_data.action = acts['Idle']
    return acts

# ---------------------------------------------------------------- body helpers

def limb(P, J, bone, r1, r2, material, inset=0.0):
    a, b = J[bone]
    d = (b - a).normalized()
    P.add(bm_between(a + d * inset, b - d * inset, r1, r2, 14), material, bone, sharp=60)

def _subsurf(ob, levels=1):
    m = ob.modifiers.new('Sub', 'SUBSURF'); m.levels = levels; m.render_levels = levels
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier='Sub')
    return ob

def plate(P, sx, sy, sz, material, bone, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.25, sub=2, curve=0.0):
    """Rounded armour plate: beveled box smoothed by subdivision, optionally curved around Z."""
    bm = bm_box(sx, sy, sz, min(sx, sy, sz) * bevel, 1)
    if curve:
        deform(bm, lambda c: (c.x, c.y + curve * (c.x / max(sx, 1e-3)) ** 2 * sx, c.z))
    ob = P.add(bm, material, bone, loc, rot, smooth=True, sharp=0)
    _subsurf(ob, sub)
    return ob

def _helmet_hunter():
    """Rounded helmet, slightly long front-to-back, with a lower jaw guard that juts forward."""
    bm = bm_sphere(1.0, 40, 20)
    def f(c):
        x, y, z = c
        if z < 0:
            r = math.hypot(x, y) or 1e-6
            x, y = x / r * (0.96 + 0.04 * r), y / r * (0.96 + 0.04 * r)
            z = max(z, -0.2) * 1.3
        x *= 0.118; y *= 0.14; z *= 0.15
        if y < -0.1 and z < -0.0:
            y -= 0.03 * min(1, -z / 0.1)   # jaw juts forward
        return (x, y, z)
    return deform(bm, f)

def _visor_band(r=0.128, half=72, h=0.038, zc=0.0):
    def f(u, v):
        a = math.radians(-half + 2 * half * u)
        return (r * 0.88 * math.sin(a), -r * math.cos(a), zc + (v - 0.5) * h * (1 - 0.35 * abs(u - 0.5) * 2))
    bm = bm_grid(18, 2, f)
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.006)
    return bm

def build_hunter(P, J, mt):
    hz = J['head'][0].z
    S_ = mt['steel']
    # flight suit
    P.add(bm_box(0.32, 0.21, 0.19, 0.04), mt['suit'], 'hips', (0, 0, 0.99))
    P.add(bm_cyl(0.15, 0.165, 0.24, 18), mt['suit'], 'spine', (0, 0.0, 1.2), scale=(1, 0.78, 1))
    P.add(bm_cyl(0.17, 0.2, 0.22, 18), mt['suit'], 'chest', (0, 0.0, 1.39), scale=(1, 0.72, 1))
    P.add(bm_cyl(0.2, 0.12, 0.08, 18), mt['suit'], 'chest', (0, 0.0, 1.535), scale=(1, 0.72, 1))
    P.add(bm_cyl(0.058, 0.055, 0.1, 12), mt['suit'], 'neck', (0, 0, 1.55))
    for s, sx in (('L', 1), ('R', -1)):
        limb(P, J, f'upperarm.{s}', 0.062, 0.052, mt['suit'])
        limb(P, J, f'forearm.{s}', 0.05, 0.043, mt['suit'])
        limb(P, J, f'thigh.{s}', 0.088, 0.066, mt['suit'])
        limb(P, J, f'shin.{s}', 0.062, 0.05, mt['suit'], 0.02)
        a, b = J[f'shin.{s}']
        P.add(bm_between(a.lerp(b, 0.5), b, 0.064, 0.06, 16), mt['leather'], f'shin.{s}', sharp=60)
        plate(P, 0.1, 0.26, 0.085, mt['leather'], f'foot.{s}', (sx * 0.1, -0.05, 0.05), bevel=0.3, sub=1)
        P.add(bm_box(0.105, 0.27, 0.025, 0.008), mt['boots'], f'foot.{s}', (sx * 0.1, -0.05, 0.012))
        h = J[f'hand.{s}'][0]
        plate(P, 0.055, 0.085, 0.1, mt['leather'], f'hand.{s}', (h.x, h.y, h.z - 0.05), bevel=0.3, sub=1)
        plate(P, 0.05, 0.075, 0.055, mt['leather'], f'hand.{s}', (h.x, h.y - 0.012, h.z - 0.115), (R(12), 0, 0), bevel=0.3, sub=1)
        # layered pauldrons: big on the left, small on the right
        u0 = J[f'upperarm.{s}'][0]
        big = 1.0 if s == 'L' else 0.72
        plate(P, 0.15 * big, 0.17 * big, 0.04, S_, f'upperarm.{s}', (u0.x + sx * 0.03, 0, u0.z + 0.01), (0, sx * R(28), 0), curve=0.0)
        plate(P, 0.13 * big, 0.15 * big, 0.035, S_, f'upperarm.{s}', (u0.x + sx * 0.06, 0, u0.z - 0.06), (0, sx * R(48), 0))
        P.add(bm_box(0.14 * big, 0.005, 0.012), mt['copper'], f'upperarm.{s}', (u0.x + sx * 0.03, -0.083 * big, u0.z + 0.012), (0, sx * R(28), 0))
        # gauntlets with copper bands
        fa, fb = J[f'forearm.{s}']
        ob = P.add(bm_between(fa.lerp(fb, 0.28), fa.lerp(fb, 0.95), 0.058, 0.05, 18), S_, f'forearm.{s}', sharp=0)
        for k in (0.32, 0.9):
            P.add(bm_between(fa.lerp(fb, k - 0.02), fa.lerp(fb, k + 0.02), 0.061, 0.06, 18), mt['copper'], f'forearm.{s}', sharp=0)
        # thigh, knee, greave
        ta, tb = J[f'thigh.{s}']
        plate(P, 0.12, 0.035, 0.22, S_, f'thigh.{s}', ta.lerp(tb, 0.5) + Vector((sx * 0.02, -0.078, 0)), (R(-3), 0, sx * R(-12)))
        sa, sb = J[f'shin.{s}']
        plate(P, 0.1, 0.05, 0.1, S_, f'shin.{s}', sa + Vector((0, -0.055, 0.0)), bevel=0.45)
        plate(P, 0.095, 0.035, 0.26, S_, f'shin.{s}', sa.lerp(sb, 0.42) + Vector((0, -0.06, 0)), (R(4), 0, 0))
    # breastplate + abdomen plates + copper trim
    bp = bm_sphere(1, 32, 16)
    deform(bp, lambda c: (c.x, min(c.y, -0.25), c.z))
    P.add(bp, S_, 'chest', (0, 0.0, 1.41), scale=(0.2, 0.17, 0.14), sharp=0)
    P.add(bm_box(0.24, 0.01, 0.012), mt['copper'], 'chest', (0, -0.168, 1.36))
    for i, z in enumerate((1.25, 1.17)):
        plate(P, 0.2 - i * 0.03, 0.03, 0.07, S_, 'spine', (0, -0.13, z), (R(4), 0, 0))
    # neck guard
    P.add(bm_cyl(0.09, 0.075, 0.06, 20), mt['steel_dark'], 'neck', (0, 0.0, 1.52))
    # belt, pouches, holster, drop sash
    P.add(bm_cyl(0.174, 0.174, 0.06, 24), mt['leather'], 'hips', (0, 0, 1.06), scale=(1, 0.72, 1))
    for a in (-55, -30, 30, 55, 160, 200):
        x, y = 0.172 * math.sin(R(a)), -0.127 * math.cos(R(a))
        plate(P, 0.05, 0.035, 0.06, mt['leather'], 'hips', (x, y, 1.04), (0, 0, R(-a)), bevel=0.3, sub=1)
    P.add(bm_box(0.012, 0.02, 0.04), mt['copper'], 'hips', (0, -0.13, 1.06))
    plate(P, 0.06, 0.06, 0.15, mt['leather'], 'thigh.R', (-0.18, 0.0, 0.85), bevel=0.3, sub=1)
    def sash(u, v):
        return (0.12 + (u - 0.5) * 0.16, -0.135 - 0.01 * v, 1.02 - 0.42 * v - 0.03 * math.sin(u * 7) * v)
    P.add(bm_grid(4, 6, sash), mt['poncho'], 'thigh.L', sharp=0)
    # shoulder cowl/poncho draped over chest and back, ragged hem
    def cowl(u, v):
        a = u * 2 * math.pi
        fold = 1 + 0.07 * math.sin(a * 11) * v
        r = (0.19 + 0.09 * v) * fold
        x = r * math.sin(a) * 1.18
        y = -r * math.cos(a) * 0.84
        hem = 0.035 * math.sin(u * 2 * math.pi * 9) + 0.025 * math.sin(u * 2 * math.pi * 4 + 1)
        z = 1.565 - v * (0.15 + 0.04 * (1 + math.cos(a)) + hem * v)
        if -0.1 < y < 0.0 and abs(x) < 0.1:
            y -= 0.0
        return (x, y + 0.01, z)
    cb = bm_grid(48, 6, cowl)
    bmesh.ops.remove_doubles(cb, verts=cb.verts, dist=1e-4)
    P.add(cb, mt['poncho'], 'chest', sharp=0)
    # rolled hood on the back of the neck
    hood = bm_torus(0.1, 0.035, 24, 10)
    P.add(hood, mt['poncho'], 'chest', (0, 0.04, 1.56), (R(20), 0, 0), (1.2, 1.0, 1.0), sharp=0)
    # back cape: half length, hangs from the right shoulder
    def cape(u, v):
        w = 0.22 + 0.06 * v
        x = (u - 0.5) * 2 * w - 0.04
        y = 0.24 + 0.04 * math.cos((u - 0.5) * 3) + 0.06 * v
        hem = 0.05 * math.sin(u * 23) * v ** 3
        return (x, y + 0.015 * math.sin(u * 9) * v, 1.47 - (0.62 + hem) * v)
    P.add(bm_grid(10, 12, cape), mt['poncho'], 'cape', sharp=0)
    # jetpack: single central thruster pod with side fins
    plate(P, 0.2, 0.1, 0.3, mt['steel_dark'], 'chest', (0, 0.17, 1.36))
    P.add(bm_cyl(0.07, 0.07, 0.32, 22), S_, 'chest', (0, 0.25, 1.35), sharp=0)
    P.add(bm_cyl(0.07, 0.04, 0.06, 22), mt['copper'], 'chest', (0, 0.25, 1.54), sharp=0)
    P.add(bm_cyl(0.05, 0.075, 0.08, 22), mt['gun'], 'chest', (0, 0.25, 1.15), sharp=0)
    P.add(bm_cyl(0.045, 0.045, 0.01, 18), mt['teal'], 'chest', (0, 0.25, 1.108))
    for sx in (1, -1):
        plate(P, 0.012, 0.14, 0.2, S_, 'chest', (sx * 0.115, 0.27, 1.3), (0, 0, sx * R(10)), bevel=0.4, sub=1)
    P.add(bm_cyl(0.006, 0.006, 0.18, 8), mt['steel_dark'], 'chest', (-0.08, 0.2, 1.6))
    # helmet
    hel = P.add(_helmet_hunter(), S_, 'head', (0, 0, hz + 0.115), sharp=0)
    P.add(_visor_band(0.133, 62, 0.036), mt['visor'], 'head', (0, 0, hz + 0.135), sharp=0)
    P.add(_visor_band(0.137, 50, 0.004), mt['teal'], 'head', (0, 0, hz + 0.114), sharp=0)
    # brow ridge and crest fin
    P.add(_visor_band(0.141, 66, 0.016), mt['steel_dark'], 'head', (0, 0, hz + 0.162), sharp=0)
    crest = bm_box(0.014, 0.2, 0.03, 0.005)
    deform(crest, lambda c: (c.x, c.y, c.z + 0.02 * (1 - (c.y / 0.1) ** 2)))
    P.add(crest, mt['copper'], 'head', (0, -0.01, hz + 0.262), (R(-6), 0, 0))
    # jaw vents
    for k in range(4):
        P.add(bm_box(0.05, 0.006, 0.006), mt['steel_dark'], 'head', (0, -0.162 + 0.006 * k, hz + 0.07 - 0.016 * k), (R(-20), 0, 0))
    # ear cans with an antenna on the right
    for sx in (1, -1):
        P.add(bm_cyl(0.04, 0.036, 0.02, 20), mt['steel_dark'], 'head', (sx * 0.118, -0.0, hz + 0.12), (0, R(90), 0), sharp=0)
        P.add(bm_cyl(0.02, 0.02, 0.008, 14), mt['copper'], 'head', (sx * 0.13, -0.0, hz + 0.12), (0, R(90), 0))
    P.add(bm_cyl(0.004, 0.004, 0.2, 6), mt['steel_dark'], 'head', (-0.13, 0.02, hz + 0.21), (R(-15), 0, 0))
    # left gauntlet: wrist launcher
    fa, fb = J['forearm.L']
    plate(P, 0.04, 0.06, 0.1, mt['steel_dark'], 'forearm.L', fa.lerp(fb, 0.6) + Vector((0.02, -0.05, 0)), bevel=0.3, sub=1)
    P.add(bm_box(0.02, 0.008, 0.02), mt['teal'], 'forearm.L', fa.lerp(fb, 0.6) + Vector((0.02, -0.081, 0.02)))
    # long-barrel revolver blaster in the right hand (barrel along -Z at rest, grip toward +Y)
    h = J['hand.R'][0]
    g = Vector((h.x, h.y - 0.01, h.z - 0.09))
    plate(P, 0.032, 0.04, 0.12, mt['gun'], 'hand.R', g + Vector((0, -0.03, -0.04)), bevel=0.25, sub=1)
    P.add(bm_cyl(0.026, 0.026, 0.05, 8), mt['copper'], 'hand.R', g + Vector((0, -0.035, -0.07)), sharp=30)
    P.add(bm_cyl(0.012, 0.01, 0.2, 12), mt['gun'], 'hand.R', g + Vector((0, -0.04, -0.2)))
    P.add(bm_cyl(0.016, 0.016, 0.025, 12), mt['gun'], 'hand.R', g + Vector((0, -0.04, -0.3)))
    plate(P, 0.028, 0.09, 0.04, mt['leather'], 'hand.R', g + Vector((0, 0.025, 0.01)), (R(-18), 0, 0), bevel=0.3, sub=1)
    P.add(bm_cyl(0.01, 0.01, 0.08, 10), mt['steel_dark'], 'hand.R', g + Vector((0, -0.068, -0.08)))
    return P

def _helmet_legion():
    """Smooth egg helmet with a forward chin filter."""
    bm = bm_sphere(1.0, 36, 18)
    def f(c):
        x, y, z = c
        if z < 0:
            z *= 1.25
        x *= 0.12; y *= 0.14 - 0.012 * max(0, -c.y) * 0; z *= 0.16
        if y < -0.08:
            x *= 1.0 - 0.25 * (-(y + 0.08) / 0.06)
        return (x, y, z)
    return deform(bm, f)

def build_legion(P, J, mt):
    hz = J['head'][0].z
    A, B = mt['legion'], mt['legion_lt']
    P.add(bm_box(0.3, 0.2, 0.18, 0.03), mt['bodyglove'], 'hips', (0, 0, 0.99))
    P.add(bm_cyl(0.145, 0.16, 0.24, 18), mt['bodyglove'], 'spine', (0, 0, 1.2), scale=(1, 0.78, 1))
    P.add(bm_cyl(0.165, 0.19, 0.22, 18), mt['bodyglove'], 'chest', (0, 0, 1.39), scale=(1, 0.74, 1))
    P.add(bm_cyl(0.055, 0.05, 0.1, 12), mt['bodyglove'], 'neck', (0, 0, 1.55))
    # angular cuirass
    plate(P, 0.36, 0.12, 0.26, A, 'chest', (0, -0.08, 1.4), (R(-4), 0, 0), bevel=0.3, curve=-0.04)
    plate(P, 0.3, 0.08, 0.24, A, 'chest', (0, 0.1, 1.4), bevel=0.3)
    P.add(bm_box(0.02, 0.01, 0.2), mt['slit'], 'chest', (0, -0.146, 1.4))
    plate(P, 0.24, 0.05, 0.1, B, 'spine', (0, -0.12, 1.22), bevel=0.3)
    P.add(bm_cyl(0.178, 0.178, 0.07, 24), B, 'hips', (0, 0, 1.06), scale=(1, 0.72, 1))
    # tabard
    def tab(u, v):
        return ((u - 0.5) * 0.2 * (1 - 0.15 * v), -0.14 - 0.03 * v, 1.04 - 0.5 * v)
    P.add(bm_grid(4, 8, tab), mt['tabard'], 'hips', sharp=0)
    def tab2(u, v):
        return ((u - 0.5) * 0.22, 0.13 + 0.03 * v, 1.04 - 0.45 * v)
    P.add(bm_grid(4, 8, tab2), mt['tabard'], 'hips', sharp=0)
    for s, sx in (('L', 1), ('R', -1)):
        limb(P, J, f'upperarm.{s}', 0.055, 0.048, mt['bodyglove'])
        limb(P, J, f'forearm.{s}', 0.046, 0.04, mt['bodyglove'])
        limb(P, J, f'thigh.{s}', 0.085, 0.064, mt['bodyglove'])
        limb(P, J, f'shin.{s}', 0.06, 0.05, mt['bodyglove'], 0.02)
        u0, u1 = J[f'upperarm.{s}']
        plate(P, 0.16, 0.17, 0.05, A, f'upperarm.{s}', (u0.x + sx * 0.03, 0, u0.z), (0, sx * R(35), 0), bevel=0.3)
        P.add(bm_box(0.15, 0.006, 0.01), mt['slit'], f'upperarm.{s}', (u0.x + sx * 0.03, -0.087, u0.z), (0, sx * R(35), 0))
        fa, fb = J[f'forearm.{s}']
        P.add(bm_between(fa.lerp(fb, 0.2), fa.lerp(fb, 0.85), 0.056, 0.048, 8), B, f'forearm.{s}', sharp=30)
        ta, tb = J[f'thigh.{s}']
        plate(P, 0.13, 0.04, 0.24, A, f'thigh.{s}', ta.lerp(tb, 0.5) + Vector((sx * 0.02, -0.078, 0)), (R(-3), 0, 0))
        sa, sb = J[f'shin.{s}']
        P.add(bm_between(sa.lerp(sb, 0.05), sa.lerp(sb, 0.85), 0.072, 0.06, 8), A, f'shin.{s}', sharp=30)
        plate(P, 0.1, 0.26, 0.08, A, f'foot.{s}', (sx * 0.1, -0.05, 0.045), bevel=0.3, sub=1)
        h = J[f'hand.{s}'][0]
        P.add(bm_box(0.05, 0.075, 0.1, 0.02), mt['bodyglove'], f'hand.{s}', (h.x, h.y, h.z - 0.05))
    # helmet: dark egg, single vertical red slit, chin filter
    P.add(_helmet_legion(), A, 'head', (0, 0, hz + 0.11), sharp=0)
    P.add(bm_box(0.016, 0.01, 0.1, 0.004), mt['slit'], 'head', (0, -0.138, hz + 0.13))
    P.add(bm_cyl(0.035, 0.03, 0.05, 16), B, 'head', (0, -0.12, hz + 0.03), (R(70), 0, 0), sharp=30)
    for sx in (1, -1):
        P.add(bm_box(0.012, 0.18, 0.04, 0.004), B, 'head', (sx * 0.1, 0.0, hz + 0.2), (0, sx * R(-20), 0))
    # rifle on the chest bone, held across the body pointing forward
    rx, ry, rz = -0.1, -0.33, 1.2
    rot = (R(-4), 0, R(4))
    plate(P, 0.04, 0.34, 0.07, mt['gun'], 'chest', (rx, ry, rz), rot, bevel=0.2, sub=1)
    P.add(bm_cyl(0.018, 0.016, 0.28, 12), mt['gun'], 'chest', (rx + 0.01, ry - 0.3, rz + 0.012), (R(86), 0, R(4)))
    P.add(bm_box(0.008, 0.2, 0.008), mt['slit'], 'chest', (rx - 0.022, ry - 0.05, rz + 0.02), rot)
    P.add(bm_box(0.022, 0.03, 0.09, 0.006), mt['gun'], 'chest', (rx, ry + 0.07, rz - 0.06), (R(15), 0, 0))
    P.add(bm_box(0.03, 0.14, 0.05, 0.006), mt['gun'], 'chest', (rx, ry + 0.22, rz - 0.01), rot)
    return P

def build_villager(P, J, mt, hood_color='cloth'):
    hz = J['head'][0].z
    cl = mt[hood_color]
    P.add(bm_cyl(0.2, 0.3, 0.75, 20), cl, 'hips', (0, 0, 0.62), scale=(1, 0.85, 1), sharp=0)
    P.add(bm_cyl(0.17, 0.2, 0.45, 20), cl, 'spine', (0, 0, 1.25), scale=(1, 0.78, 1), sharp=0)
    P.add(bm_cyl(0.2, 0.12, 0.12, 18), cl, 'chest', (0, 0, 1.5), scale=(1, 0.8, 1))
    P.add(bm_sphere(0.1, 18, 10), mt['cloth_dark'], 'head', (0, -0.01, hz + 0.1), scale=(0.95, 1.05, 1.1))
    hood = bm_sphere(1, 20, 10)
    deform(hood, lambda c: (c.x, c.y if c.y > -0.3 else -0.3 + (c.y + 0.3) * 0.2, c.z))
    P.add(hood, cl, 'head', (0, 0.01, hz + 0.11), scale=(0.125, 0.135, 0.15), sharp=0)
    for sx in (1, -1):
        P.add(bm_sphere(0.022, 12, 6), mt['visor'], 'head', (sx * 0.035, -0.095, hz + 0.13), scale=(1, 0.5, 1))
    P.add(bm_box(0.11, 0.02, 0.025, 0.005), mt['rust'], 'head', (0, -0.09, hz + 0.13))
    for s, sx in (('L', 1), ('R', -1)):
        limb(P, J, f'upperarm.{s}', 0.07, 0.065, cl)
        limb(P, J, f'forearm.{s}', 0.065, 0.075, cl)
        h = J[f'hand.{s}'][0]
        P.add(bm_box(0.05, 0.07, 0.09, 0.02), mt['leather'], f'hand.{s}', (h.x, h.y, h.z - 0.05))
        limb(P, J, f'shin.{s}', 0.055, 0.05, mt['cloth_dark'], 0.02)
        P.add(bm_box(0.1, 0.24, 0.07, 0.025), mt['leather'], f'foot.{s}', (sx * 0.1, -0.05, 0.04))
    P.add(bm_cyl(0.205, 0.205, 0.05, 20), mt['leather'], 'spine', (0, 0, 1.08), scale=(1, 0.8, 1))
    return P

def build_officer(P, J, mt, helmet='warlord'):
    hz = J['head'][0].z
    U = mt['officer'] if helmet == 'warlord' else mt['pilot']
    P.add(bm_box(0.32, 0.21, 0.19, 0.04), U, 'hips', (0, 0, 0.99))
    P.add(bm_cyl(0.15, 0.165, 0.24, 18), U, 'spine', (0, 0, 1.2), scale=(1, 0.78, 1))
    P.add(bm_cyl(0.17, 0.2, 0.22, 18), U, 'chest', (0, 0, 1.39), scale=(1, 0.72, 1))
    P.add(bm_cyl(0.2, 0.12, 0.08, 18), U, 'chest', (0, 0, 1.535), scale=(1, 0.72, 1))
    P.add(bm_cyl(0.058, 0.055, 0.1, 12), U, 'neck', (0, 0, 1.55))
    for s, sx in (('L', 1), ('R', -1)):
        limb(P, J, f'upperarm.{s}', 0.062, 0.052, U)
        limb(P, J, f'forearm.{s}', 0.05, 0.043, U)
        limb(P, J, f'thigh.{s}', 0.088, 0.066, U)
        limb(P, J, f'shin.{s}', 0.062, 0.05, mt['boots'], 0.02)
        plate(P, 0.1, 0.26, 0.085, mt['boots'], f'foot.{s}', (sx * 0.1, -0.05, 0.05), bevel=0.3, sub=1)
        h = J[f'hand.{s}'][0]
        P.add(bm_box(0.055, 0.08, 0.1, 0.02), mt['boots'], f'hand.{s}', (h.x, h.y, h.z - 0.05))
    P.add(bm_cyl(0.172, 0.172, 0.06, 24), mt['boots'], 'hips', (0, 0, 1.06), scale=(1, 0.72, 1))
    if helmet == 'warlord':
        # black spiked armour, horned crown helmet, red mantle
        for s, sx in (('L', 1), ('R', -1)):
            u0 = J[f'upperarm.{s}'][0]
            plate(P, 0.2, 0.2, 0.05, mt['walker_dark'], f'upperarm.{s}', (u0.x + sx * 0.04, 0, u0.z + 0.02), (0, sx * R(25), 0))
            for k in range(3):
                P.add(bm_cyl(0.018, 0.0, 0.09, 8), mt['walker_dark'], f'upperarm.{s}', (u0.x + sx * 0.06, -0.05 + k * 0.05, u0.z + 0.07), (0, sx * R(30), 0))
        plate(P, 0.34, 0.08, 0.26, mt['walker_dark'], 'chest', (0, -0.11, 1.4), curve=-0.05)
        P.add(bm_box(0.05, 0.02, 0.05, 0.01), mt['redglow'], 'chest', (0.0, -0.16, 1.44))
        hb = bm_sphere(1, 32, 16)
        deform(hb, lambda c: (c.x * 0.125, c.y * 0.14, c.z * (0.17 if c.z > 0 else 0.19)))
        P.add(hb, mt['walker_dark'], 'head', (0, 0, hz + 0.11), sharp=0)
        P.add(_visor_band(0.142, 40, 0.012), mt['redglow'], 'head', (0, 0, hz + 0.13), sharp=0)
        for sx in (1, -1):
            horn = bm_cyl(0.025, 0.0, 0.2, 10)
            P.add(horn, mt['walker_dark'], 'head', (sx * 0.11, 0.0, hz + 0.27), (0, sx * R(35), 0))
        P.add(bm_cyl(0.02, 0.0, 0.14, 10), mt['walker_dark'], 'head', (0, -0.04, hz + 0.3))
        def cape(u, v):
            w = 0.26 + 0.14 * v
            return ((u - 0.5) * 2 * w, 0.17 + 0.05 * math.cos((u - 0.5) * 3) + 0.06 * v, 1.5 - 1.25 * v)
        P.add(bm_grid(10, 12, cape), mt['red'], 'cape', sharp=0)
    else:
        # Concord marshal: white vest + visored helmet
        P.add(bm_box(0.3, 0.05, 0.28, 0.02), mt['white'], 'chest', (0, -0.12, 1.36))
        P.add(bm_sphere(1, 24, 12), mt['white'], 'head', (0, 0, hz + 0.11), scale=(0.13, 0.145, 0.15))
        P.add(bm_box(0.18, 0.03, 0.08, 0.02), mt['visor'], 'head', (0, -0.13, hz + 0.1))
        P.add(bm_box(0.03, 0.27, 0.03, 0.01), mt['pilot'], 'head', (0, 0.0, hz + 0.255))
    return P

def build_humanoid(kind, name=None, coll=None):
    mt = M()
    name = name or kind.capitalize()
    J = humanoid_joints(1.0 if kind != 'villager' else 0.95, 1.06 if kind == 'hunter' else 1.0)
    rig = make_armature(name, J, PARENT)
    P = Parts(name)
    {'hunter': build_hunter, 'legion': build_legion, 'villager': build_villager,
     'warlord': lambda P, J, mt: build_officer(P, J, mt, 'warlord'),
     'marshal': lambda P, J, mt: build_officer(P, J, mt, 'marshal')}[kind](P, J, mt)
    body = P.join(rig)
    return rig, body

# ---------------------------------------------------------------- Pip, the floating foundling

PIP_J = {
    'body': ((0, 0, 0.0), (0, 0, 0.14)),
    'head': ((0, 0, 0.14), (0, 0, 0.3)),
    'ant.L': ((0.04, -0.01, 0.31), (0.09, -0.03, 0.45)),
    'ant.R': ((-0.04, -0.01, 0.31), (-0.09, -0.03, 0.45)),
    'ear.L': ((0.085, 0.0, 0.25), (0.15, 0.02, 0.31)),
    'ear.R': ((-0.085, 0.0, 0.25), (-0.15, 0.02, 0.31)),
    'paw.L': ((0.06, -0.06, 0.1), (0.07, -0.1, 0.04)),
    'paw.R': ((-0.06, -0.06, 0.1), (-0.07, -0.1, 0.04)),
    'tail': ((0, 0.09, 0.05), (0, 0.22, 0.12)),
}
PIP_P = {'head': 'body', 'ant.L': 'head', 'ant.R': 'head', 'ear.L': 'head', 'ear.R': 'head',
         'paw.L': 'body', 'paw.R': 'body', 'tail': 'body'}

def fluff(r, seed, amt=0.12, seg=40, rings=20):
    bm = bm_sphere(1, seg, rings)
    off = Vector((seed * 3.1, seed * 1.7, seed * 2.3))
    def f(c):
        n = noise.noise(c * 4.0 + off) * 0.5 + noise.noise(c * 9.0 + off) * 0.35
        return c * r * (1 + amt * n)
    return deform(bm, f)

def build_pip(name='Pip'):
    mt = M()
    J = {k: (Vector(a), Vector(b)) for k, (a, b) in PIP_J.items()}
    rig = make_armature(name, J, PIP_P)
    P = Parts(name)
    P.add(fluff(1, 1, 0.1), mt['fur'], 'body', (0, 0.01, 0.09), scale=(0.11, 0.105, 0.1), sharp=0)
    P.add(fluff(1, 2, 0.09), mt['fur'], 'head', (0, -0.01, 0.22), scale=(0.105, 0.098, 0.092), sharp=0)
    # muzzle + nose + mouth
    P.add(bm_sphere(1, 20, 10), mt['fur'], 'head', (0, -0.085, 0.195), scale=(0.045, 0.03, 0.03), sharp=0)
    P.add(bm_sphere(0.011, 12, 6), mt['nose'], 'head', (0, -0.114, 0.205), scale=(1.3, 0.8, 0.9), sharp=0)
    # big amber eyes with pupils
    for sx in (1, -1):
        P.add(bm_sphere(0.034, 24, 12), mt['eye'], 'head', (sx * 0.045, -0.076, 0.238), scale=(1.0, 0.75, 1.1), sharp=0)
        P.add(bm_sphere(0.019, 16, 8), mt['pupil'], 'head', (sx * 0.044, -0.098, 0.239), scale=(1.0, 0.5, 1.25), sharp=0)
        P.add(bm_torus(0.034, 0.006, 24, 6), mt['fur_tip'], 'head', (sx * 0.045, -0.074, 0.238), (R(90), 0, 0), (1, 1.1, 1), sharp=0)
    # rounded ears with lavender tips
    for s, sx in (('L', 1), ('R', -1)):
        a, b = J[f'ear.{s}']
        e = bm_sphere(1, 16, 8)
        q = (b - a)
        P.add(e, mt['fur'], f'ear.{s}', a.lerp(b, 0.45), (0, sx * R(-40), 0), (0.05, 0.016, 0.035), sharp=0)
        P.add(bm_sphere(1, 12, 6), mt['fur_tip'], f'ear.{s}', a.lerp(b, 0.85), (0, sx * R(-40), 0), (0.025, 0.017, 0.022), sharp=0)
        # antennae: thin curved stalks with feather fronds and glowing tips
        a2, b2 = J[f'ant.{s}']
        mid = a2.lerp(b2, 0.55) + Vector((0, 0.03, 0))
        P.add(bm_between(a2, mid, 0.006, 0.005, 8), mt['fur_tip'], f'ant.{s}', sharp=0)
        P.add(bm_between(mid, b2, 0.005, 0.003, 8), mt['fur_tip'], f'ant.{s}', sharp=0)
        for k in range(5):
            t = 0.35 + k * 0.13
            p0 = a2.lerp(b2, t) + Vector((0, 0.02 * math.sin(t * 3), 0))
            P.add(bm_between(p0, p0 + Vector((sx * 0.025, 0.006, 0.012)), 0.004, 0.001, 6), mt['fur_tip'], f'ant.{s}', sharp=0)
        P.add(bm_sphere(0.014, 12, 6), mt['glow'], f'ant.{s}', b2, sharp=0)
        # paws
        pa, pb = J[f'paw.{s}']
        P.add(bm_between(pa, pb, 0.02, 0.018, 10), mt['fur'], f'paw.{s}', sharp=0)
        P.add(bm_sphere(0.02, 12, 6), mt['fur_tip'], f'paw.{s}', pb, scale=(1, 1.2, 0.8), sharp=0)
        # tiny hind feet
        P.add(bm_sphere(0.026, 12, 6), mt['fur_tip'], 'body', (sx * 0.05, -0.05, 0.0), scale=(1, 1.4, 0.6), sharp=0)
    # fluffy tail
    ta, tb = J['tail']
    tl = fluff(1, 5, 0.18, 20, 10)
    q = (tb - ta)
    P.add(tl, mt['fur'], 'tail', ta.lerp(tb, 0.5), (R(-60), 0, 0), (0.04, 0.04, 0.09), sharp=0)
    P.add(fluff(1, 6, 0.18, 16, 8), mt['fur_tip'], 'tail', tb, (R(-60), 0, 0), (0.035, 0.035, 0.04), sharp=0)
    # belly glow ring (Pip floats)
    P.add(bm_torus(0.06, 0.006, 32, 6), mt['glow'], 'body', (0, 0, -0.03), sharp=0)
    body = P.join(rig)
    acts = pip_actions(rig)
    return rig, body, acts

def pip_actions(rig):
    acts = {}
    def idle(t):
        b = 2 * math.pi * t / 2.4
        tw = max(0.0, math.sin(2 * math.pi * t / 2.4 * 2)) ** 10
        return {'head': (0.05 * S(b), 0, 0.15 * S(b * 0.5)), 'body': (0.03 * S(b), 0, 0),
                'ant.L': (0.12 * S(b + 0.5), 0, 0.1 * S(b)), 'ant.R': (0.12 * S(b + 1.2), 0, -0.1 * S(b + 0.4)),
                'ear.L': (0, R(10) * tw, 0), 'ear.R': (0, -R(6) * tw, 0),
                'paw.L': (R(-10) + 0.1 * S(b), 0, 0), 'paw.R': (R(-10) + 0.1 * S(b + 2), 0, 0),
                'tail': (0.2 * S(b * 1.5), 0, 0.35 * S(b))}
    acts['Idle'] = key_action(rig, 'Idle', 2.4, idle)
    def pulse(t):
        k = min(1.0, t / 0.3)
        e = k * k * (3 - 2 * k)
        sh = 0.03 * S(t * 70) * e
        return {'paw.L': (R(-80) * e, 0, R(-20) * e), 'paw.R': (R(-80) * e, 0, R(20) * e),
                'head': (R(-8) * e + sh, 0, 0), 'body': (R(-10) * e, 0, 0),
                'ant.L': (R(-30) * e, 0, R(-30) * e), 'ant.R': (R(-30) * e, 0, R(30) * e),
                'ear.L': (0, R(-25) * e, 0), 'ear.R': (0, R(25) * e, 0), 'tail': (R(40) * e, 0, 0)}
    acts['Pulse'] = key_action(rig, 'Pulse', 1.2, pulse, loop=False)
    def happy(t):
        b = 2 * math.pi * t / 0.5
        return {'body': (0, 0, 0.1 * S(b)), 'head': (R(-8), 0, 0.15 * S(b)),
                'ant.L': (0.25 * S(b * 2), 0, 0), 'ant.R': (0.25 * S(b * 2 + 1), 0, 0),
                'paw.L': (R(-70) + 0.3 * S(b), 0, 0), 'paw.R': (R(-70) - 0.3 * S(b), 0, 0),
                'tail': (0.3, 0, 0.6 * S(b * 2))}
    acts['Happy'] = key_action(rig, 'Happy', 1.5, happy)
    def sleep(t):
        b = 2 * math.pi * t / 4.0
        return {'head': (R(25) + 0.03 * S(b), 0, R(10)), 'body': (R(10) + 0.02 * S(b), 0, 0),
                'ant.L': (R(50), 0, R(-20)), 'ant.R': (R(50), 0, R(20)), 'ear.L': (0, R(-20), 0), 'ear.R': (0, R(20), 0),
                'paw.L': (R(-40), 0, 0), 'paw.R': (R(-40), 0, 0), 'tail': (R(-30), 0, R(60))}
    acts['Sleep'] = key_action(rig, 'Sleep', 4.0, sleep)
    rig.animation_data.action = acts['Idle']
    return acts

# ---------------------------------------------------------------- the ship (gunship)

def build_ship(name='Ship'):
    mt = M()
    root = bpy.data.objects.new(name, None); link(root)
    def add(bm, m, nm, parent=root, **kw):
        _xf(bm, **kw)
        o = obj_from_bm(f'{name}{nm}', bm, m)
        o.parent = parent
        return o
    # fuselage: lofted body, nose toward -Y
    def fus(u, v):
        y = -9 + u * 17.0
        a = v * 2 * math.pi
        w = 1.55 * (0.45 + 0.55 * math.sin(min(1, (u + 0.08) * 1.7) * math.pi / 2)) * (1 - 0.15 * u)
        h = 1.25 * (0.4 + 0.6 * math.sin(min(1, (u + 0.08) * 1.6) * math.pi / 2))
        x = w * math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a))
        z = h * math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) + 0.1 * u
        return (x, y, z + 2.6)
    bm = bm_grid(28, 24, fus)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    add(bm, mt['hull'], 'Fuselage')
    # cockpit canopy
    can = bm_sphere(1, 24, 12)
    add(can, mt['glass'], 'Canopy', loc=(0, -6.8, 3.35), scale=(0.95, 1.9, 0.6))
    add(bm_box(2.2, 4.0, 0.25, 0.08), mt['hull_dark'], 'Spine', loc=(0, 1.0, 3.95))
    # wings + nacelles
    for sx, nm in ((1, 'L'), (-1, 'R')):
        add(bm_box(3.6, 4.6, 0.35, 0.1), mt['hull'], 'Wing' + nm, loc=(sx * 3.0, 3.6, 2.4), rot=(0, sx * R(-8), 0))
        nac = bm_cyl(1.05, 1.05, 7.5, 24)
        add(nac, mt['hull'], 'Nacelle' + nm, loc=(sx * 4.6, 3.8, 2.75), rot=(R(90), 0, 0))
        add(bm_cyl(1.12, 1.12, 0.6, 24), mt['hull_dark'], 'Intake' + nm, loc=(sx * 4.6, 0.2, 2.75), rot=(R(90), 0, 0))
        add(bm_cyl(0.78, 0.78, 0.2, 24), mt['engine'], 'Glow' + nm, loc=(sx * 4.6, 7.62, 2.75), rot=(R(90), 0, 0))
        add(bm_cyl(0.95, 0.85, 0.5, 24), mt['hull_dark'], 'Nozzle' + nm, loc=(sx * 4.6, 7.4, 2.75), rot=(R(90), 0, 0))
        for k in range(4):
            add(bm_box(0.06, 5.5, 0.06), mt['hull_dark'], f'Panel{nm}{k}', loc=(sx * 4.6 + math.cos(k * 1.57) * 1.06, 3.8, 2.75 + math.sin(k * 1.57) * 1.06))
        # landing legs
        add(bm_box(0.25, 0.25, 1.7), mt['hull_dark'], 'Leg' + nm, loc=(sx * 4.4, 4.5, 0.95))
        add(bm_box(0.9, 1.2, 0.15, 0.05), mt['hull_dark'], 'Foot' + nm, loc=(sx * 4.4, 4.5, 0.08))
    add(bm_box(0.3, 0.3, 1.6), mt['hull_dark'], 'LegN', loc=(0, -5.0, 1.0))
    add(bm_box(0.8, 0.8, 0.15, 0.05), mt['hull_dark'], 'FootN', loc=(0, -5.0, 0.08))
    # guns under the nose
    for sx in (1, -1):
        add(bm_cyl(0.09, 0.09, 1.6, 12), mt['gun'], f'Gun{sx}', loc=(sx * 0.7, -8.0, 1.9), rot=(R(90), 0, 0))
    # rear ramp, hinged at the bottom of the tail
    hinge = bpy.data.objects.new(name + 'RampHinge', None); link(hinge)
    hinge.parent = root; hinge.location = (0, 7.6, 1.7)
    r = bm_box(2.0, 0.15, 2.4, 0.04)
    _xf(r, (0, 0, 1.2))
    o = obj_from_bm(name + 'Ramp', r, mt['hull_dark']); o.parent = hinge
    add(bm_box(2.1, 0.4, 2.5, 0.04), mt['hull'], 'Tail', loc=(0, 7.9, 2.9))
    add(bm_box(1.6, 0.1, 1.6), mt['light'], 'Bay', loc=(0, 7.3, 2.7))
    hinge.rotation_euler = (0, 0, 0)
    return root

# ---------------------------------------------------------------- scout walker (boss)

def build_walker(name='Walker'):
    mt = M()
    root = bpy.data.objects.new(name, None); link(root)
    def piv(nm, parent, loc):
        e = bpy.data.objects.new(f'{name}{nm}', None); link(e)
        e.parent = parent; e.location = loc
        return e
    def add(bm, m, nm, parent, **kw):
        _xf(bm, **kw)
        o = obj_from_bm(f'{name}{nm}', bm, m); o.parent = parent
        return o
    pelvis = piv('Pelvis', root, (0, 0, 6.2))
    add(bm_box(1.4, 1.1, 0.8, 0.1), mt['walker_dark'], 'Hip', pelvis)
    add(bm_cyl(0.3, 0.3, 0.8, 16), mt['walker'], 'Neck', pelvis, loc=(0, 0, 0.7))
    head = piv('Head', pelvis, (0, 0, 1.1))
    # rounded armoured pod with a single glowing red sensor band and two arm cannons
    pod = bm_sphere(1, 40, 20)
    deform(pod, lambda c: (c.x * 1.35, c.y * 1.55 * (1.0 + 0.12 * max(0, -c.y)), c.z * (1.05 if c.z > 0 else 0.8)))
    o = add(pod, mt['walker'], 'Cab', head, loc=(0, 0, 1.0))
    _subsurf(o, 1)
    add(_visor_band(1.62, 48, 0.22), mt['redglow'], 'Slit', head, loc=(0, 0, 1.15), scale=(0.86, 1.0, 1.0))
    add(_visor_band(1.68, 54, 0.12), mt['walker_dark'], 'Brow', head, loc=(0, 0, 1.38), scale=(0.86, 1.0, 1.0))
    add(bm_cyl(0.5, 0.42, 0.25, 24), mt['walker_dark'], 'Hatch', head, loc=(0, 0.2, 2.05))
    add(bm_box(0.12, 1.8, 0.08, 0.03), mt['red'], 'Stripe', head, loc=(0, 0.0, 2.04))
    for sx in (1, -1):
        sh = add(bm_sphere(0.45, 20, 10), mt['walker_dark'], f'Shoulder{sx}', head, loc=(sx * 1.45, 0.0, 0.9))
        add(bm_box(0.5, 1.9, 0.5, 0.08), mt['walker'], f'Arm{sx}', head, loc=(sx * 1.7, -0.6, 0.75))
        add(bm_cyl(0.13, 0.13, 1.4, 14), mt['gun'], f'Barrel{sx}a', head, loc=(sx * 1.6, -2.1, 0.85), rot=(R(90), 0, 0))
        add(bm_cyl(0.13, 0.13, 1.4, 14), mt['gun'], f'Barrel{sx}b', head, loc=(sx * 1.8, -2.1, 0.62), rot=(R(90), 0, 0))
        add(bm_box(0.3, 0.6, 0.6, 0.06), mt['walker_dark'], f'Mag{sx}', head, loc=(sx * 1.7, 0.2, 0.35))
        for k in range(3):
            add(bm_cyl(0.07, 0.07, 0.5, 8), mt['gun'], f'Vent{sx}{k}', head, loc=(sx * 0.5 + sx * k * 0.18, 1.45, 1.4), rot=(R(-30), 0, 0))
    add(bm_sphere(0.1, 12, 6), mt['redglow'], 'Eye', head, loc=(0, -1.68, 1.15))
    # legs: hip -> thigh (forward-down) -> knee -> shin (back-down) -> ankle -> foot
    for sx, s in ((1, 'L'), (-1, 'R')):
        hip = piv('Hip' + s, pelvis, (sx * 0.95, 0, 0))
        add(bm_cyl(0.35, 0.35, 0.5, 16), mt['walker_dark'], 'HipJ' + s, hip, rot=(0, R(90), 0))
        add(bm_box(0.42, 0.5, 3.1, 0.06), mt['walker'], 'Thigh' + s, hip, loc=(sx * 0.2, 0, -1.55))
        knee = piv('Knee' + s, hip, (sx * 0.2, 0, -3.1))
        add(bm_cyl(0.3, 0.3, 0.55, 16), mt['walker_dark'], 'KneeJ' + s, knee, rot=(0, R(90), 0))
        add(bm_box(0.36, 0.42, 2.9, 0.06), mt['walker'], 'Shin' + s, knee, loc=(0, 0, -1.45))
        add(bm_box(0.12, 0.12, 2.4), mt['metal'], 'Piston' + s, knee, loc=(0, 0.3, -1.3))
        ank = piv('Ankle' + s, knee, (0, 0, -2.9))
        add(bm_cyl(0.22, 0.22, 0.45, 14), mt['walker_dark'], 'AnkJ' + s, ank, rot=(0, R(90), 0))
        add(bm_box(1.1, 1.7, 0.28, 0.06), mt['walker_dark'], 'Foot' + s, ank, loc=(0, -0.25, -0.18))
        for k in (-1, 0, 1):
            add(bm_box(0.3, 0.6, 0.16, 0.04), mt['walker'], f'Toe{s}{k}', ank, loc=(k * 0.38, -1.25, -0.24), rot=(0, 0, k * R(-14)))
    return root

# ---------------------------------------------------------------- props

def rock(seed, r=1.0):
    random.seed(seed)
    bm = bm_ico(1.0, 4)
    off = Vector((random.random() * 50, random.random() * 50, random.random() * 50))
    sx, sy, sz = 0.8 + random.random() * 0.6, 0.8 + random.random() * 0.6, 0.55 + random.random() * 0.4
    def f(c):
        n = noise.fractal(c * 1.3 + off, 0.6, 2.1, 4)
        strata = 0.04 * math.sin(c.z * 14 + noise.noise(c * 2 + off) * 2)
        k = 1 + 0.35 * n + strata
        p = c * k
        p.z = max(p.z, -0.35)
        return (p.x * sx * r, p.y * sy * r, p.z * sz * r)
    return deform(bm, f)

def build_props(coll=None):
    mt = M()
    out = {}
    def put(nm, parts):
        root = bpy.data.objects.new(nm, None); link(root, coll)
        for bm, m, kw in parts:
            _xf(bm, **kw)
            o = obj_from_bm(f'{nm}_{len(root.children)}', bm, m, coll=coll); o.parent = root
        out[nm] = root
        return root
    put('Crate', [(bm_box(1.1, 1.1, 1.1, 0.06), mt['crate'], dict(loc=(0, 0, 0.55))),
                  (bm_box(1.14, 0.2, 1.14, 0.03), mt['metal'], dict(loc=(0, 0, 0.55))),
                  (bm_box(0.3, 1.12, 0.1, 0.02), mt['red'], dict(loc=(0.3, 0, 1.0)))])
    put('CrateLong', [(bm_box(2.6, 1.2, 1.2, 0.06), mt['panel_lt'], dict(loc=(0, 0, 0.6))),
                      (bm_box(2.64, 1.24, 0.12, 0.03), mt['panel'], dict(loc=(0, 0, 0.9))),
                      (bm_box(0.3, 1.26, 0.6, 0.02), mt['panel'], dict(loc=(0.8, 0, 0.55)))])
    put('Barrel', [(bm_cyl(0.38, 0.38, 1.1, 20), mt['rust'], dict(loc=(0, 0, 0.55))),
                   (bm_cyl(0.4, 0.4, 0.06, 20), mt['metal'], dict(loc=(0, 0, 0.9))),
                   (bm_cyl(0.4, 0.4, 0.06, 20), mt['metal'], dict(loc=(0, 0, 0.2)))])
    put('Barricade', [(bm_box(2.6, 0.5, 1.1, 0.08), mt['panel_lt'], dict(loc=(0, 0, 0.55))),
                      (bm_box(2.0, 0.55, 0.12, 0.02), mt['panel'], dict(loc=(0, 0, 0.8))),
                      (bm_box(0.2, 0.56, 0.3, 0.02), mt['redglow'], dict(loc=(1.1, 0, 0.9)))])
    put('Condenser', [(bm_cyl(0.32, 0.22, 3.4, 16), mt['metal'], dict(loc=(0, 0, 1.7))),
                      (bm_cyl(0.42, 0.42, 0.5, 16), mt['rust'], dict(loc=(0, 0, 0.25))),
                      (bm_cyl(0.12, 0.12, 1.6, 10), mt['metal'], dict(loc=(0, 0, 4.1))),
                      (bm_box(1.6, 0.06, 0.12), mt['metal'], dict(loc=(0, 0, 3.2))),
                      (bm_box(0.06, 1.6, 0.12), mt['metal'], dict(loc=(0, 0, 3.6))),
                      (bm_box(0.3, 0.2, 0.4, 0.03), mt['rust'], dict(loc=(0.3, 0, 1.2))),
                      (bm_sphere(0.06, 8, 4), mt['light'], dict(loc=(0, 0, 4.95)))])
    def dome(r, h):
        bm = bm_sphere(1, 32, 16)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.05], context='VERTS')
        return deform(bm, lambda c: (c.x * r, c.y * r, max(0, c.z) * h))
    put('Hut', [(dome(3.2, 2.9), mt['adobe'], dict()),
                (bm_box(1.5, 1.4, 2.1, 0.15), mt['adobe'], dict(loc=(0, -2.9, 1.05))),
                (bm_box(1.0, 0.2, 1.7, 0.05), mt['adobe_dark'], dict(loc=(0, -3.6, 0.85))),
                (bm_cyl(0.35, 0.4, 0.5, 14), mt['adobe'], dict(loc=(1.2, 0.8, 2.7))),
                (bm_cyl(0.5, 0.5, 0.1, 16), mt['rust'], dict(loc=(-1.0, 1.0, 2.75), rot=(R(20), 0, 0)))])
    put('HutTall', [(bm_cyl(2.2, 2.5, 4.4, 24), mt['adobe'], dict(loc=(0, 0, 2.2))),
                    (dome(2.2, 1.2), mt['adobe'], dict(loc=(0, 0, 4.4))),
                    (bm_box(1.2, 0.5, 2.0, 0.1), mt['adobe_dark'], dict(loc=(0, -2.3, 1.0))),
                    (bm_box(0.6, 0.3, 0.5, 0.05), mt['adobe_dark'], dict(loc=(1.2, -1.9, 3.2), rot=(0, 0, R(-30))))])
    put('Awning', [(bm_box(3.2, 2.2, 0.04), mt['cloth'], dict(loc=(0, 0, 2.6), rot=(R(8), 0, 0))),
                   (bm_cyl(0.05, 0.05, 2.6, 8), mt['rust'], dict(loc=(1.5, -1.0, 1.3))),
                   (bm_cyl(0.05, 0.05, 2.6, 8), mt['rust'], dict(loc=(-1.5, -1.0, 1.3)))])
    put('Bunker', [(bm_box(8, 6, 4, 0.2), mt['panel'], dict(loc=(0, 0, 2))),
                   (bm_box(8.4, 6.4, 0.5, 0.1), mt['panel_lt'], dict(loc=(0, 0, 4.1))),
                   (bm_box(3.0, 0.3, 3.0, 0.05), mt['panel_lt'], dict(loc=(0, -3.05, 1.5))),
                   (bm_box(2.6, 0.32, 0.12), mt['light'], dict(loc=(0, -3.06, 3.2))),
                   (bm_box(0.5, 0.32, 0.15), mt['redglow'], dict(loc=(2.6, -3.06, 3.6)))])
    put('Wall', [(bm_box(8, 1.0, 5, 0.1), mt['panel'], dict(loc=(0, 0, 2.5))),
                 (bm_box(8.1, 1.2, 0.4, 0.05), mt['panel_lt'], dict(loc=(0, 0, 5.0))),
                 (bm_box(0.6, 1.1, 5.0, 0.05), mt['panel_lt'], dict(loc=(3.7, 0, 2.5))),
                 (bm_box(1.2, 1.05, 0.12), mt['light'], dict(loc=(-1.5, 0, 4.2)))])
    put('Tower', [(bm_box(3, 3, 9, 0.1), mt['panel'], dict(loc=(0, 0, 4.5))),
                  (bm_box(4.2, 4.2, 1.8, 0.15), mt['panel_lt'], dict(loc=(0, 0, 9.6))),
                  (bm_box(4.25, 4.25, 0.3), mt['glass'], dict(loc=(0, 0, 9.8))),
                  (bm_sphere(0.2, 10, 5), mt['redglow'], dict(loc=(0, 0, 10.8)))])
    put('Generator', [(bm_cyl(1.3, 1.5, 0.6, 24), mt['panel'], dict(loc=(0, 0, 0.3))),
                      (bm_cyl(0.6, 0.6, 3.0, 20), mt['engine'], dict(loc=(0, 0, 2.0))),
                      (bm_cyl(1.0, 1.0, 0.3, 24), mt['panel_lt'], dict(loc=(0, 0, 3.6))),
                      (bm_box(0.25, 0.25, 3.3), mt['panel'], dict(loc=(0.85, 0, 1.9))),
                      (bm_box(0.25, 0.25, 3.3), mt['panel'], dict(loc=(-0.85, 0, 1.9))),
                      (bm_box(0.25, 0.25, 3.3), mt['panel'], dict(loc=(0, 0.85, 1.9))),
                      (bm_box(0.25, 0.25, 3.3), mt['panel'], dict(loc=(0, -0.85, 1.9)))])
    put('TurretBase', [(bm_cyl(0.9, 1.1, 1.2, 20), mt['panel'], dict(loc=(0, 0, 0.6))),
                       (bm_cyl(0.6, 0.6, 0.4, 20), mt['panel_lt'], dict(loc=(0, 0, 1.3)))])
    put('TurretHead', [(bm_box(1.3, 1.4, 0.9, 0.12), mt['panel_lt'], dict(loc=(0, 0, 0.45))),
                       (bm_cyl(0.09, 0.09, 1.6, 10), mt['gun'], dict(loc=(0.3, -1.2, 0.45), rot=(R(90), 0, 0))),
                       (bm_cyl(0.09, 0.09, 1.6, 10), mt['gun'], dict(loc=(-0.3, -1.2, 0.45), rot=(R(90), 0, 0))),
                       (bm_box(0.5, 0.05, 0.15), mt['redglow'], dict(loc=(0, -0.71, 0.65)))])
    put('Door', [(bm_box(6, 1.2, 6, 0.1), mt['panel_lt'], dict(loc=(0, 0, 3))),
                 (bm_box(5.0, 1.25, 0.3), mt['panel'], dict(loc=(0, 0, 2))),
                 (bm_box(5.0, 1.25, 0.3), mt['panel'], dict(loc=(0, 0, 4))),
                 (bm_box(0.6, 1.3, 0.3), mt['redglow'], dict(loc=(0, 0, 5.5)))])
    put('Lamp', [(bm_cyl(0.08, 0.1, 3.0, 10), mt['panel'], dict(loc=(0, 0, 1.5))),
                 (bm_box(0.5, 0.3, 0.2, 0.03), mt['panel_lt'], dict(loc=(0, -0.15, 3.0))),
                 (bm_box(0.42, 0.26, 0.05), mt['light'], dict(loc=(0, -0.15, 2.89)))])
    put('Antenna', [(bm_cyl(0.06, 0.03, 6, 8), mt['metal'], dict(loc=(0, 0, 3))),
                    (bm_cyl(0.6, 0.05, 0.3, 16), mt['metal'], dict(loc=(0, 0, 5.4), rot=(R(30), 0, 0)))])
    probe = [(bm_sphere(0.45, 24, 12), mt['walker_dark'], dict(loc=(0, 0, 0))),
             (bm_sphere(0.09, 12, 6), mt['redglow'], dict(loc=(0, -0.42, 0.05))),
             (bm_sphere(0.06, 10, 5), mt['redglow'], dict(loc=(0.18, -0.38, -0.1))),
             (bm_cyl(0.2, 0.25, 0.3, 16), mt['walker_dark'], dict(loc=(0, 0, 0.45)))]
    for k in range(5):
        a = k / 5 * 2 * math.pi
        probe.append((bm_between((0.2 * math.cos(a), 0.2 * math.sin(a), -0.3), (0.35 * math.cos(a), 0.35 * math.sin(a), -1.4), 0.025, 0.012, 6), mt['metal'], dict()))
    put('Probe', probe)
    for i in range(5):
        put(f'Rock{i}', [(rock(11 + i * 7, 1.0), mt['rock'], dict())])
    # speeder wreck (cover)
    put('Wreck', [(bm_box(3.6, 1.4, 0.7, 0.2), mt['rust'], dict(loc=(0, 0, 0.35), rot=(R(-8), R(14), R(10)))),
                  (bm_cyl(0.35, 0.3, 1.2, 14), mt['hull_dark'], dict(loc=(-1.3, 0.2, 0.5), rot=(0, R(80), 0))),
                  (bm_box(1.2, 1.0, 0.5, 0.1), mt['metal'], dict(loc=(1.0, 0.0, 0.8), rot=(0, R(30), 0)))])
    return out
