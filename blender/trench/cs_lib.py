"""Story films for IRONCLAD, rendered in EEVEE from the same builders as the game models.
blender -b --factory-startup --python blender/cutscenes.py -- <film> [shot ...] [--preview] [--still]
Each shot is built fresh and rendered to render/films/<film>/<shot>/####.png; post/films.sh assembles them."""
import bpy, sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
import lib
from lib import R, Vector, noise
from mathutils import Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'public', 'ironclad')
RENDER = os.path.expanduser('~/Ironclad/render')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = '--preview' in argv
STILL = '--still' in argv
args = [a for a in argv if not a.startswith('--')]
FILM = args[0] if args else 'prologue'
ONLY = args[1:]
FPS = 24
W, H = (640, 360) if PREVIEW else (1280, 720)

# ------------------------------------------------------------------ helpers

def scene_base(sky='late', strength=1.0, rot=0.0, sun_az=235, sun_el=30, sun_color=(1.0, 0.85, 0.68), sun_power=4.0, haze=0, haze_color=(0.9, 0.7, 0.55)):
    lib.reset(); lib._MATS.clear()
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.fps = FPS
    sc.eevee.taa_render_samples = 8 if PREVIEW else 16
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    try:
        sc.eevee.volumetric_end = 900
        sc.eevee.volumetric_tile_size = '8'
        sc.eevee.use_shadows = True
    except Exception:
        pass
    w = bpy.data.worlds.new('World'); sc.world = w
    w.use_nodes = True
    nt = w.node_tree; N = nt.nodes
    bg = N['Background']
    if sky:
        env = N.new('ShaderNodeTexEnvironment')
        env.image = bpy.data.images.load(os.path.join(PUB, 'sky', {'late': 'qwantani_late_afternoon_puresky.hdr', 'dusk': 'qwantani_dusk_2_puresky.hdr'}[sky]))
        mp = N.new('ShaderNodeMapping'); tc = N.new('ShaderNodeTexCoord')
        mp.inputs['Rotation'].default_value = (0, 0, rot)
        nt.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], env.inputs['Vector'])
        nt.links.new(env.outputs['Color'], bg.inputs['Color'])
    else:
        # starfield
        tc = N.new('ShaderNodeTexCoord'); vo = N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 420
        ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[1].position = 0.035
        ramp.color_ramp.elements[0].color = (1, 1, 1, 1); ramp.color_ramp.elements[1].color = (0, 0, 0, 1)
        nt.links.new(tc.outputs['Generated'], vo.inputs['Vector']); nt.links.new(vo.outputs['Distance'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    if haze > 0:
        vs = N.new('ShaderNodeVolumeScatter')
        vs.inputs['Density'].default_value = haze
        vs.inputs['Color'].default_value = (*haze_color, 1)
        nt.links.new(vs.outputs['Volume'], N['World Output'].inputs['Volume'])
    if sun_power > 0:
        sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
        lib.link(sun)
        sun.data.energy = sun_power
        sun.data.color = sun_color
        sun.data.angle = R(1.2)
        az, el = R(sun_az), R(sun_el)
        d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
        sun.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    return sc

def camera(lens=40, fstop=0):
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    lib.link(cam)
    cam.data.lens = lens
    cam.data.clip_end = 5000
    bpy.context.scene.camera = cam
    if fstop:
        cam.data.dof.use_dof = True
        cam.data.dof.aperture_fstop = fstop
    return cam

def look(cam, f, pos, target, lens=None, focus=None):
    pos, target = Vector(pos), Vector(target)
    cam.location = pos
    cam.rotation_euler = (target - pos).to_track_quat('-Z', 'Y').to_euler()
    cam.keyframe_insert('location', frame=f)
    cam.keyframe_insert('rotation_euler', frame=f)
    if lens:
        cam.data.lens = lens
        cam.data.keyframe_insert('lens', frame=f)
    if focus is not None and cam.data.dof.use_dof:
        cam.data.dof.focus_distance = (target - pos).length if focus is True else focus
        cam.data.keyframe_insert('dof.focus_distance', frame=f)

def key(obj, f, loc=None, rot=None, scale=None):
    obj = obj._top if hasattr(obj, '_top') else obj
    if loc is not None:
        obj.location = loc; obj.keyframe_insert('location', frame=f)
    if rot is not None:
        obj.rotation_euler = rot; obj.keyframe_insert('rotation_euler', frame=f)
    if scale is not None:
        obj.scale = scale if hasattr(scale, '__len__') else (scale,) * 3; obj.keyframe_insert('scale', frame=f)

def smooth_keys():
    for a in bpy.data.actions:
        try:
            for fc in a.fcurves:
                for k in fc.keyframe_points:
                    k.interpolation = 'BEZIER'
                    k.easing = 'AUTO'
        except Exception:
            pass

def nla(rig, action, start, repeat=1, speed=1.0, blend_in=0, name=None):
    rig = rig._rig if hasattr(rig, '_rig') else rig
    ad = rig.animation_data or rig.animation_data_create()
    ad.action = None
    tr = ad.nla_tracks.new()
    st = tr.strips.new(name or action.name, int(start), action)
    try:
        if action.slots:
            st.action_slot = action.slots[0]
    except Exception:
        pass
    st.scale = (FPS / lib.FPS) / speed
    st.repeat = repeat
    st.blend_in = blend_in
    st.extrapolation = 'HOLD' if start <= 1 else 'HOLD_FORWARD'
    return st

def engines_off():
    m = bpy.data.materials.get('EngineGlow')
    if m:
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.05

def import_glb(name):
    """Import a game GLB (baked, textured). Returns (roots, new_objects, new_actions)."""
    ob0, ac0 = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PUB, 'models', name + '.glb'))
    new = [o for o in bpy.data.objects if o not in ob0]
    acts = [a for a in bpy.data.actions if a not in ac0]
    roots = [o for o in new if o.parent is None]
    for o in roots:
        if o.rotation_mode != 'XYZ':
            e = o.matrix_basis.to_euler('XYZ')
            o.rotation_mode = 'XYZ'
            o.rotation_euler = e
    for o in new:
        if o.animation_data:
            for t in list(o.animation_data.nla_tracks):
                o.animation_data.nla_tracks.remove(t)
            o.animation_data.action = None
    return roots, new, acts

def _rig_from(new, acts):
    rig = next(o for o in new if o.type == 'ARMATURE')
    for pb in rig.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    out = {}
    for a in acts:
        base = a.name.split('.')[0].split('_')[0]
        for k in ('Idle', 'Walk', 'Run', 'Jet', 'Death', 'Hit', 'Gesture', 'Pulse', 'Happy', 'Sleep'):
            if a.name.startswith(k):
                out.setdefault(k, a)
    rig.animation_data_create()
    top = rig
    while top.parent:
        top = top.parent
    # hold the import in an empty so shots can key it freely
    holder = bpy.data.objects.new(rig.name + 'Holder', None)
    bpy.context.scene.collection.objects.link(holder)
    top.parent = holder
    top.location = (0, 0, 0)
    top.rotation_mode = 'XYZ'
    top.rotation_euler = (0, 0, 0)
    return rig, holder, out

def actor(kind, loc=(0, 0, 0), yaw=0.0):
    roots, new, acts = import_glb(kind)
    rig, top, out = _rig_from(new, acts)
    top.location = loc
    top.rotation_euler = (0, 0, yaw)
    return _Wrap(top, rig), out

class _Wrap:
    """Lets shot code treat an (empty -> armature) import like one object."""
    def __init__(self, top, rig):
        object.__setattr__(self, '_top', top); object.__setattr__(self, '_rig', rig)
    def __getattr__(self, k):
        if k in ('pose', 'animation_data', 'animation_data_create', 'data', 'children'):
            return getattr(self._rig, k)
        return getattr(self._top, k)
    def __setattr__(self, k, v):
        setattr(self._top, k, v)

def pose_action(rig, name, seconds, fn, loop=False):
    r = rig._rig if isinstance(rig, _Wrap) else rig
    act = lib.key_action(r, name, seconds, fn, loop)
    r.animation_data.action = None
    return act

def pip(loc=(0, 0, 0), yaw=0.0, scale=1.25):
    roots, new, acts = import_glb('pip')
    rig, top, out = _rig_from(new, acts)
    top.scale = (scale,) * 3
    top.location = loc
    top.rotation_euler = (0, 0, yaw)
    return _Wrap(top, rig), out

def ship_glb(name='ship'):
    roots, new, acts = import_glb(name)
    return roots[0], {o.name: o for o in new}

def props_glb():
    roots, new, acts = import_glb('props')
    return {o.name: o for o in roots}

def emit_mat(name, color, strength, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes
    for n in list(N):
        if n.type != 'OUTPUT_MATERIAL':
            N.remove(n)
    em = N.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*color, 1); em.inputs['Strength'].default_value = strength
    out = N['Material Output']
    if alpha < 1:
        tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); mx.inputs['Fac'].default_value = alpha
        nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            m.blend_method = 'BLEND'
    else:
        nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m

def hologram(obj, color=(0.25, 0.65, 1.0)):
    obj = obj._top if hasattr(obj, '_top') else obj
    m = emit_mat('Holo', color, 3.0, 0.55)
    # scanlines: wave texture drives strength
    nt = m.node_tree; N = nt.nodes
    em = [n for n in N if n.type == 'EMISSION'][0]
    tc = N.new('ShaderNodeTexCoord'); wv = N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 60
    wv.wave_type = 'BANDS'; wv.bands_direction = 'Z'
    mr = N.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 1.5; mr.inputs['To Max'].default_value = 5.0
    nt.links.new(tc.outputs['Object'], wv.inputs['Vector']); nt.links.new(wv.outputs['Fac'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], em.inputs['Strength'])
    def apply(o):
        if o.type == 'MESH':
            o.data.materials.clear(); o.data.materials.append(m)
        for c in o.children:
            apply(c)
    apply(obj)
    return m

def volume_puff(loc, r, density=0.6, color=(0.55, 0.45, 0.36), name='Puff'):
    bm = lib.bm_ico(1.0, 2)
    o = lib.obj_from_bm(name, bm, None, smooth=True, sharp=0)
    o.location = loc; o.scale = (r, r, r)
    m = bpy.data.materials.new(name + 'M'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes
    N.remove(N['Principled BSDF'])
    pv = N.new('ShaderNodeVolumePrincipled'); pv.inputs['Color'].default_value = (*color, 1)
    # soft spherical falloff * noise
    tc = N.new('ShaderNodeTexCoord'); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.5
    ln = N.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 1.0; mr.inputs['From Max'].default_value = 0.2
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    mul2 = N.new('ShaderNodeMath'); mul2.operation = 'MULTIPLY'; mul2.inputs[1].default_value = density
    nt.links.new(tc.outputs['Object'], ln.inputs[0]); nt.links.new(ln.outputs['Value'], mr.inputs['Value'])
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    nt.links.new(mr.outputs['Result'], mul.inputs[0]); nt.links.new(nz.outputs['Fac'], mul.inputs[1])
    nt.links.new(mul.outputs[0], mul2.inputs[0]); nt.links.new(mul2.outputs[0], pv.inputs['Density'])
    nt.links.new(pv.outputs[0], N['Material Output'].inputs['Volume'])
    o.data.materials.append(m)
    return o, m

def point_light(loc, color, energy, radius=0.3):
    L = bpy.data.objects.new('PL', bpy.data.lights.new('PL', 'POINT'))
    lib.link(L); L.location = loc; L.data.color = color; L.data.energy = energy; L.data.shadow_soft_size = radius
    return L

# ------------------------------------------------------------------ terrain set

def ground_mat(sand=(0.62, 0.4, 0.24), rockA=(0.48, 0.22, 0.11), rockB=(0.7, 0.45, 0.28)):
    m = bpy.data.materials.new('Ground'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; Lk = nt.links.new
    P = N['Principled BSDF']
    geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); Lk(geo.outputs['Normal'], sep.inputs[0])
    tc = N.new('ShaderNodeTexCoord')
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.08; nz.inputs['Detail'].default_value = 6
    Lk(tc.outputs['Object'], nz.inputs['Vector'])
    slope = N.new('ShaderNodeMapRange'); slope.inputs['From Min'].default_value = 0.72; slope.inputs['From Max'].default_value = 0.9
    add = N.new('ShaderNodeMath'); add.operation = 'ADD'
    sub = N.new('ShaderNodeMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = 0.5
    sc_ = N.new('ShaderNodeMath'); sc_.operation = 'MULTIPLY'; sc_.inputs[1].default_value = 0.2
    Lk(nz.outputs['Fac'], sub.inputs[0]); Lk(sub.outputs[0], sc_.inputs[0])
    Lk(sep.outputs['Z'], add.inputs[0]); Lk(sc_.outputs[0], add.inputs[1]); Lk(add.outputs[0], slope.inputs['Value'])
    # strata on rock
    wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Z'; wv.inputs['Scale'].default_value = 0.11
    wv.inputs['Distortion'].default_value = 9; wv.inputs['Detail'].default_value = 4
    Lk(tc.outputs['Object'], wv.inputs['Vector'])
    rc = N.new('ShaderNodeMix'); rc.data_type = 'RGBA'
    rc.inputs['A'].default_value = (*rockA, 1); rc.inputs['B'].default_value = (*rockB, 1)
    Lk(wv.outputs['Fac'], rc.inputs['Factor'])
    # grain
    nz2 = N.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 3.0; nz2.inputs['Detail'].default_value = 10
    Lk(tc.outputs['Object'], nz2.inputs['Vector'])
    gm = N.new('ShaderNodeMix'); gm.data_type = 'RGBA'; gm.blend_type = 'MULTIPLY'; gm.inputs['Factor'].default_value = 0.5
    Lk(rc.outputs['Result'], gm.inputs['A']); Lk(nz2.outputs['Color'], gm.inputs['B'])
    sd = N.new('ShaderNodeMix'); sd.data_type = 'RGBA'; sd.blend_type = 'MULTIPLY'; sd.inputs['Factor'].default_value = 0.25
    sd.inputs['A'].default_value = (*sand, 1); Lk(nz.outputs['Color'], sd.inputs['B'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    Lk(slope.outputs['Result'], mx.inputs['Factor']); Lk(gm.outputs['Result'], mx.inputs['A']); Lk(sd.outputs['Result'], mx.inputs['B'])
    Lk(mx.outputs['Result'], P.inputs['Base Color'])
    P.inputs['Roughness'].default_value = 0.93
    # bump: sand ripples + rock grain
    wr = N.new('ShaderNodeTexWave'); wr.inputs['Scale'].default_value = 0.9; wr.inputs['Distortion'].default_value = 14; wr.inputs['Detail'].default_value = 3
    Lk(tc.outputs['Object'], wr.inputs['Vector'])
    bmix = N.new('ShaderNodeMix'); bmix.data_type = 'FLOAT'
    Lk(slope.outputs['Result'], bmix.inputs['Factor']); Lk(nz2.outputs['Fac'], bmix.inputs['A']); Lk(wr.outputs['Fac'], bmix.inputs['B'])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.18; bump.inputs['Distance'].default_value = 0.08
    Lk(bmix.outputs['Result'], bump.inputs['Height']); Lk(bump.outputs['Normal'], P.inputs['Normal'])
    return m

def canyon_height(x, y, path, width=14, wallH=36, basins=()):
    best = 1e9
    for i in range(len(path) - 1):
        a, b = Vector(path[i]), Vector(path[i + 1])
        d = b - a
        t = max(0, min(1, (Vector((x, y)) - a).dot(d) / d.length_squared))
        best = min(best, (a + d * t - Vector((x, y))).length)
    o = best - (width + 6 * noise.noise(Vector((x * 0.017, y * 0.017, 3))))
    for bx, by, br in basins:
        o = min(o, math.hypot(x - bx, y - by) - br)
    floor = 1.0 * noise.fractal(Vector((x * 0.025, y * 0.025, 0.5)), 0.6, 2.0, 3)
    if o <= 0:
        return floor
    k = min(1, o / 10)
    rise = wallH * (1 - math.exp(-o / 13))
    step = 6.0
    t = rise / step; ft = math.floor(t); fr = t - ft
    s = max(0, min(1, (fr - 0.72) / 0.28)); s = s * s * (3 - 2 * s)
    rise = step * (ft + s)
    rise += 3.5 * noise.fractal(Vector((x * 0.07, y * 0.07, 1.5)), 0.6, 2.0, 5) * k
    rise += 2.4 * (1 - abs(noise.noise(Vector((x * 0.16, y * 0.16, 2.5))))) * k
    if o > 70:
        rise += 24 * min(1, (o - 70) / 90) * max(0, noise.noise(Vector((x * 0.004, y * 0.004, 9))) * 2 + 0.2)
    return floor + rise * min(1, o / 3)

def build_canyon(path, size=520, res=2.0, center=(0, 0), basins=(), wallH=36, width=14, mat=None):
    n = int(size / res)
    cx, cy = center
    def f(u, v):
        x = cx + (u - 0.5) * size; y = cy + (v - 0.5) * size
        return (x, y, canyon_height(x, y, path, width, wallH, basins))
    bm = lib.bm_grid(n, n, f)
    o = lib.obj_from_bm('Canyon', bm, mat or ground_mat(), smooth=True, sharp=0)
    # far skirt
    def g(u, v):
        x = cx + (u - 0.5) * 3000; y = cy + (v - 0.5) * 3000
        return (x, y, canyon_height(x, y, path, width, wallH, basins) - 2.0)
    bm2 = lib.bm_grid(90, 90, g)
    inner = [f for f in bm2.faces if all(abs(v.co.x - cx) < size / 2 - 20 and abs(v.co.y - cy) < size / 2 - 20 for v in f.verts)]
    import bmesh as _bm
    _bm.ops.delete(bm2, geom=inner, context='FACES')
    o2 = lib.obj_from_bm('Far', bm2, o.data.materials[0], smooth=True, sharp=0)
    return o, lambda x, y: canyon_height(x, y, path, width, wallH, basins)

def scatter_rocks(hfn, path, n=80, seed=3, area=200, center=(0, 0)):
    random.seed(seed)
    gm = bpy.data.materials.get('Ground')
    for i in range(n):
        for _ in range(40):
            x = center[0] + (random.random() - 0.5) * area; y = center[1] + (random.random() - 0.5) * area
            h = hfn(x, y)
            grad = abs(hfn(x + 1.5, y) - h) + abs(hfn(x, y + 1.5) - h)
            if 0.6 < grad < 2.5 and h < hfn(0, y) + 6:
                break
        else:
            continue
        s = 0.4 + random.random() * 2.2
        bm = lib.rock(random.randint(0, 999), s)
        o = lib.obj_from_bm('Rock', bm, gm, smooth=True, sharp=0)
        o.location = (x, y, h - 0.3 * s)
        o.rotation_euler = (0, 0, random.random() * 6.28)

def prop_at(props, name, loc, rot=0, scale=1.0):
    src = props[name]
    root = bpy.data.objects.new(name + 'I', None); lib.link(root)
    for c in src.children:
        o = c.copy(); lib.link(o); o.parent = root
    root.location = loc; root.rotation_euler = (0, 0, rot); root.scale = (scale,) * 3
    return root

def hide_props_src(props):
    for o in props.values():
        o.location = (0, 0, -500)

# ------------------------------------------------------------------ poses for the films

def kael_wrist(t):
    k = min(1.0, t / 0.6); e = k * k * (3 - 2 * k)
    b = 2 * math.pi * t / 3
    return {'upperarm.L': (R(-62) * e, 0, R(-22) * e), 'forearm.L': (R(-75) * e, R(0), R(40) * e), 'hand.L': (R(-10) * e, 0, 0),
            'head': (R(14) * e, 0, R(-18) * e), 'chest': (0.01 * math.sin(b), 0, 0), 'cape': (R(6), 0, 0),
            'upperarm.R': (0, 0, R(6)), 'thigh.L': (0, 0, R(2)), 'thigh.R': (0, 0, R(-2))}

def kael_aim(t):
    return {'upperarm.R': (R(-88), 0, R(-6)), 'forearm.R': (R(-4), 0, 0), 'head': (R(-4), 0, R(-6)), 'chest': (0, 0, R(-10)),
            'upperarm.L': (R(-10), 0, R(-8)), 'cape': (R(6), 0, 0), 'thigh.L': (R(-8), 0, R(4)), 'thigh.R': (R(8), 0, R(-4)), 'shin.R': (R(6), 0, 0)}

def kael_kneel(t):
    k = min(1.0, t / 1.0); e = k * k * (3 - 2 * k)
    return {'loc': (0, 0, -0.45 * e), 'thigh.R': (R(-95) * e, 0, 0), 'shin.R': (R(100) * e, 0, 0), 'foot.R': (R(-5) * e, 0, 0),
            'thigh.L': (R(-20) * e, 0, 0), 'shin.L': (R(110) * e, 0, 0), 'foot.L': (R(-60) * e, 0, 0),
            'spine': (R(10) * e, 0, 0), 'head': (R(-25) * e, 0, 0), 'upperarm.L': (R(-40) * e, 0, R(-10) * e), 'forearm.L': (R(-60) * e, 0, 0),
            'cape': (R(20) * e, 0, 0)}

def kreel_crawl(t):
    b = 2 * math.pi * t / 1.6
    return {'loc': (0, 0, -0.62), 'hips': (R(-70), 0, 0), 'spine': (R(-5), 0, 0), 'head': (R(-35), 0, 0),
            'upperarm.L': (R(-80) + 0.3 * math.sin(b), 0, R(-10)), 'upperarm.R': (R(-80) - 0.3 * math.sin(b), 0, R(10)),
            'forearm.L': (R(-20), 0, 0), 'forearm.R': (R(-20), 0, 0), 'thigh.L': (R(-40) + 0.2 * math.sin(b), 0, 0), 'thigh.R': (R(-40) - 0.2 * math.sin(b), 0, 0),
            'shin.L': (R(60), 0, 0), 'shin.R': (R(60), 0, 0), 'cape': (R(60), 0, 0)}

def kreel_kneel_up(t):
    return {'loc': (0, 0, -0.55), 'thigh.L': (R(-90), 0, 0), 'shin.L': (R(95), 0, 0), 'thigh.R': (R(-10), 0, 0), 'shin.R': (R(105), 0, 0),
            'foot.R': (R(-60), 0, 0), 'head': (R(-10), 0, 0), 'upperarm.L': (R(-30), 0, R(-15)), 'upperarm.R': (R(-30), 0, R(15)),
            'forearm.L': (R(-60), 0, R(30)), 'forearm.R': (R(-60), 0, R(-30)), 'cape': (R(25), 0, 0)}

def holo_talk(t):
    b = 2 * math.pi * t / 2.0
    return {'head': (0.04 * math.sin(b), 0, 0.06 * math.sin(b * 0.5)), 'upperarm.R': (R(-30) + 0.15 * math.sin(b), 0, R(10)),
            'forearm.R': (R(-50), 0, 0), 'chest': (0.02 * math.sin(b), 0, 0)}

