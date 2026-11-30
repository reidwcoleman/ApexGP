"""IRONCLAD story films, rendered in EEVEE from the baked game models.
blender -b --factory-startup --python blender/ironclad/cutscenes.py -- <film> [shot ...] [--preview] [--still]
Films: prologue, interlude, taken, finale, ending, keyart. Dialogue + timing live in films.py."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cs_lib import *

# ------------------------------------------------------------------ shared sets

PRO_PATH = [(0, -120), (0, -40), (0, 0), (8, 60), (0, 140), (0, 240)]
PRO_BASINS = [(0, 0, 26)]

def desert(sky_rot=2.2, sun_az=235, sun_el=24, power=4.5, strength=0.9, sky='late', sun_color=(1.0, 0.85, 0.68)):
    sc = scene_base(sky, strength, sky_rot, sun_az=sun_az, sun_el=sun_el, sun_power=power, sun_color=sun_color)
    ground, hfn = build_canyon(PRO_PATH, 520, 2.0, (0, 40), PRO_BASINS, 38, 13)
    scatter_rocks(hfn, PRO_PATH, 60, 5, 120, (0, 10))
    return sc, hfn

def landed_ship(hfn, loc=(0, 0), yaw=180, ramp=True):
    root, n = ship_glb('ship')
    root.location = (loc[0], loc[1], hfn(*loc) + 0.3)
    root.rotation_euler = (0, 0, R(yaw))
    if ramp and 'ShipRampHinge' in n:
        n['ShipRampHinge'].rotation_euler = (R(-128), 0, 0)
    engines_off()
    return root, n

def gate_set(sun_power=5.0):
    sc = scene_base('dusk', 0.3, 0.6, sun_az=300, sun_el=8, sun_color=(1.0, 0.55, 0.3), sun_power=sun_power)
    path = [(0, -120), (0, 0), (0, 60)]
    ground, hfn = build_canyon(path, 360, 2.0, (0, 0), (), 40, 12, ground_mat((0.45, 0.28, 0.18), (0.35, 0.15, 0.08), (0.5, 0.3, 0.2)))
    props = props_glb()
    hide_props_src(props)
    gz = hfn(0, 20)
    prop_at(props, 'Wall', (-9.5, 20, hfn(-9.5, 20) - 0.2))
    prop_at(props, 'Wall', (9.5, 20, hfn(9.5, 20) - 0.2))
    door = prop_at(props, 'Door', (0, 20, gz - 0.1), 0, 1.0)
    prop_at(props, 'Tower', (-16, 22, hfn(-16, 22) - 0.2)); prop_at(props, 'Tower', (16, 22, hfn(16, 22) - 0.2))
    prop_at(props, 'Lamp', (-4, 16, gz), R(180)); prop_at(props, 'Lamp', (4, 16, gz), R(180))
    for x in (-4, 4):
        point_light((x, 15.4, gz + 2.8), (1.0, 0.8, 0.6), 300, 0.3)
    scatter_rocks(hfn, path, 40, 9, 80, (0, -10))
    return sc, hfn, props, door

def arena_set(sky='dusk', rot=0.6, sun_az=300, sun_el=6, sun_color=(1.0, 0.5, 0.28), power=4.0, strength=0.35):
    sc = scene_base(sky, strength, rot, sun_az=sun_az, sun_el=sun_el, sun_color=sun_color, sun_power=power)
    path = [(0, -160), (0, 0), (0, 60)]
    ground, hfn = build_canyon(path, 420, 2.0, (0, 0), [(0, 0, 70)], 42, 11, ground_mat((0.5, 0.32, 0.21), (0.4, 0.18, 0.1), (0.58, 0.36, 0.24)))
    props = props_glb()
    hide_props_src(props)
    for name, x, y, r in (('Bunker', -40, 20, R(30)), ('Bunker', 44, 30, R(-20)), ('Tower', -30, 45, 0), ('CrateLong', 10, -8, R(20)), ('Crate', -8, 6, 0.3),
                          ('Generator', -26, -12, 0), ('Barricade', 14, 18, R(60)), ('Lamp', -12, -4, 0), ('Lamp', 16, 2, 0)):
        prop_at(props, name, (x, y, hfn(x, y) - 0.1), r)
    return sc, hfn, props

def wreck(hfn, x=0, y=10):
    roots, new, acts = import_glb('walker')
    w = roots[0]
    n = {o.name: o for o in new}
    gz = hfn(x, y)
    w.rotation_euler = (0, R(76), R(200))
    w.location = (x, y, gz + 0.9)
    n['WalkerHipL'].rotation_euler = (R(-25), 0, 0); n['WalkerKneeL'].rotation_euler = (R(40), 0, 0)
    n['WalkerHipR'].rotation_euler = (R(20), 0, 0); n['WalkerKneeR'].rotation_euler = (R(-35), 0, 0)
    for k in ('WalkerSlit', 'WalkerEye'):
        if k in n:
            n[k].hide_render = True
    bpy.context.view_layer.update()
    head = n['WalkerHead'].matrix_world.translation.copy()
    smokes = []
    for i in range(4):
        o, m = volume_puff((head.x + (i - 1.5) * 0.8, head.y, gz + 2.5 + i * 3.5), 2.5 + i * 1.4, 0.55, (0.06, 0.055, 0.05), f'WSmoke{i}')
        smokes.append(o)
    point_light((head.x + 0.6, head.y - 1.5, gz + 2.2), (1.0, 0.45, 0.15), 1500, 0.6)
    return w, gz, smokes

def stars_sky(strength=1.0):
    sc = scene_base(None, strength, 0, sun_az=70, sun_el=8, sun_power=6)
    return sc

def flash_light(loc, color, f0, peak, length=10, radius=1.0):
    L = point_light(loc, color, 0, radius)
    L.data.energy = 0; L.data.keyframe_insert('energy', frame=max(1, f0 - 1))
    L.data.energy = peak; L.data.keyframe_insert('energy', frame=f0 + 1)
    L.data.energy = 0; L.data.keyframe_insert('energy', frame=f0 + length)
    return L

def fireball(loc, f0, size=1.5, name='Fire', smoke=True, strength=6):
    fb = lib.obj_from_bm(name, lib.bm_ico(1, 3), emit_mat(name + 'M', (1.0, 0.35, 0.06), strength), smooth=True, sharp=0)
    fb.location = loc
    key(fb, max(1, f0 - 1), scale=0.0); key(fb, f0 + 3, scale=size); key(fb, f0 + 12, scale=0.0)
    if smoke:
        sm, smm = volume_puff(loc, size, 0.7, (0.07, 0.06, 0.05), name + 'Smoke')
        key(sm, max(1, f0 - 1), scale=0.01); key(sm, f0 + 4, scale=size * 1.4); key(sm, f0 + 60, scale=size * 3.5)
    return fb

def copper_ring(name='Ring'):
    m = lib.mat('RingCopper', (0.75, 0.42, 0.22), 1.0, 0.28)
    o = lib.obj_from_bm(name, lib.bm_torus(0.035, 0.008, 32, 8), m, smooth=True, sharp=0)
    cord = lib.obj_from_bm(name + 'Cord', lib.bm_cyl(0.002, 0.002, 0.25, 6), lib.M()['leather'], smooth=True, sharp=0)
    cord.parent = o; cord.location = (0, 0, 0.14)
    return o

# ------------------------------------------------------------------ PROLOGUE: The Contract

def p_space():
    sc = stars_sky()
    planet = lib.obj_from_bm('Planet', lib.bm_sphere(1, 96, 48), None, smooth=True, sharp=0)
    planet.scale = (900,) * 3; planet.location = (0, 1400, -700)
    m = bpy.data.materials.new('PlanetM'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; P = N['Principled BSDF']
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3; nz.inputs['Detail'].default_value = 12
    cr = N.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements
    e[0].position = 0.35; e[0].color = (0.32, 0.14, 0.06, 1); e[1].position = 0.7; e[1].color = (0.85, 0.55, 0.3, 1)
    nt.links.new(nz.outputs['Fac'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], P.inputs['Base Color'])
    P.inputs['Roughness'].default_value = 0.9
    planet.data.materials.append(m)
    ship, n = ship_glb('ship')
    if 'ShipGear' in n:
        n['ShipGear'].hide_render = True
    cam = camera(32)
    f0, f1 = 1, 6 * FPS
    # drops out of a jump: streaks in, brakes hard past the camera
    key(ship, f0, loc=(-60, -900, 40), rot=(R(-4), R(-14), R(-10)), scale=(1, 30, 1))
    key(ship, 8, loc=(-30, -120, 12), scale=(1, 1, 1))
    key(ship, f1, loc=(14, 240, -40), rot=(R(-10), R(-6), R(-4)))
    flash_light((-30, -120, 14), (0.7, 0.85, 1.0), 6, 400000, 14, 4)
    look(cam, f0, (8, -70, 10), (-20, -40, 8))
    look(cam, f1, (6, -60, 6), (10, 180, -30))
    return f0, f1

def p_descent():
    sc, hfn = desert()
    ship, n = ship_glb('ship')
    cam = camera(32)
    f0, f1 = 1, 6 * FPS
    key(ship, f0, loc=(60, -260, 140), rot=(R(-10), R(8), R(30)))
    key(ship, int(f1 * 0.6), loc=(10, -90, 60), rot=(R(-6), R(4), R(8)))
    key(ship, f1, loc=(2, -20, 26), rot=(R(-2), 0, R(2)))
    gc = hfn(-4, 26)
    look(cam, f0, (-4, 26, gc + 1.8), (60, -260, 140))
    look(cam, f1, (-4.5, 24, gc + 1.6), (2, -20, 26))
    tc = cam.constraints.new('TRACK_TO'); tc.target = ship; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    return f0, f1

def p_landing():
    sc, hfn = desert()
    ship, n = ship_glb('ship')
    hinge = n.get('ShipRampHinge')
    gz = hfn(0, 0)
    cam = camera(28, 5.6)
    f0, f1 = 1, int(7 * FPS)
    key(ship, f0, loc=(0, 4, gz + 16), rot=(R(-3), 0, R(180)))
    key(ship, int(3.4 * FPS), loc=(0, 0, gz + 0.3), rot=(0, 0, R(180)))
    if hinge:
        key(hinge, int(3.8 * FPS), rot=(0, 0, 0)); key(hinge, int(6 * FPS), rot=(R(-128), 0, 0))
    for i in range(7):
        a = i / 7 * 6.28
        o, m = volume_puff((math.cos(a) * 6, math.sin(a) * 9, gz + 1.0), 2.0, 0.0, name=f'Dust{i}')
        dens = m.node_tree.nodes['Math.001']
        for fr, v in ((int(2.0 * FPS), 0.0), (int(3.4 * FPS), 0.9), (int(7 * FPS), 0.0)):
            dens.inputs[1].default_value = v; dens.inputs[1].keyframe_insert('default_value', frame=fr)
        key(o, int(2.0 * FPS), loc=(math.cos(a) * 5, math.sin(a) * 7, gz + 0.8), scale=1.5)
        key(o, int(7 * FPS), loc=(math.cos(a) * 16, math.sin(a) * 20, gz + 3.5), scale=7)
    gc = hfn(-13, -17)
    look(cam, f0, (-13, -17, gc + 3.2), (0, 0, gz + 8), focus=True)
    look(cam, f1, (-11, -15, gc + 1.7), (0, -2, gz + 2.5), focus=True)
    return f0, f1

def p_ramp():
    sc, hfn = desert()
    gz = hfn(0, 0)
    landed_ship(hfn)
    kael, ka = actor('hunter', (0, -6.2, gz + 1.9), R(0))
    p, pa = pip((0.9, -5.4, gz + 3.2), R(0))
    f0, f1 = 1, int(7 * FPS)
    nla(kael, ka['Walk'], 1, repeat=8)
    key(kael, f0, loc=(0, -8.0, gz + 1.95)); key(kael, int(2.6 * FPS), loc=(0, -10.6, gz + 0.3)); key(kael, f1, loc=(0, -16.5, gz + 0.1))
    nla(p, pa['Idle'], 1, repeat=10)
    key(p, int(1.2 * FPS), loc=(0.7, -7.6, gz + 3.0)); key(p, f1, loc=(-0.9, -15.6, gz + 1.9))
    point_light((0, -8.5, gz + 2.5), (1.0, 0.85, 0.7), 400, 1)
    cam = camera(45, 2.8)
    look(cam, f0, (3.5, -21, gz + 1.4), (0, -8, gz + 2.0), focus=True)
    look(cam, f1, (2.6, -22, gz + 1.5), (0, -16, gz + 1.6), focus=True)
    return f0, f1

def p_holo():
    sc, hfn = desert(2.6)
    gz = hfn(0, -17)
    landed_ship(hfn)
    kael, ka = actor('hunter', (0, -17, gz), R(10))
    nla(kael, pose_action(kael, 'Wrist', 26, kael_wrist), 1)
    p, pa = pip((-0.85, -17.4, gz + 1.95), R(-30))
    nla(p, pa['Idle'], 1, repeat=10)
    holt, ha = actor('marshal', (0, 0, 0), 0)
    nla(holt, pose_action(holt, 'HoloTalk', 26, holo_talk), 1)
    hologram(holt)
    holt.scale = (0.16,) * 3
    holt.location = (0.18, -17.62, gz + 1.36)
    holt.rotation_euler = (0, 0, R(150))
    point_light((0.18, -17.65, gz + 1.5), (0.3, 0.6, 1.0), 6, 0.05)
    cam = camera(50, 2.4)
    f0, f1 = 1, int(25 * FPS)
    look(cam, f0, (1.4, -15.0, gz + 1.75), (0.1, -17.7, gz + 1.45), focus=True)
    look(cam, int(12.5 * FPS), (1.1, -15.7, gz + 1.6), (0.15, -17.6, gz + 1.45), focus=True)
    look(cam, int(12.5 * FPS) + 1, (-1.4, -19.4, gz + 1.55), (0.0, -17.2, gz + 1.6), lens=45, focus=True)
    look(cam, f1, (-1.2, -19.0, gz + 1.6), (0.0, -17.2, gz + 1.65), focus=True)
    return f0, f1

def p_pip():
    sc, hfn = desert(2.6)
    gz = hfn(0, -17)
    kael, ka = actor('hunter', (0, -17, gz), R(10))
    nla(kael, ka['Idle'], 1, repeat=4)
    p, pa = pip((-0.85, -17.4, gz + 1.95), R(-20))
    nla(p, pa['Idle'], 1)
    nla(p, pa['Happy'], int(3.4 * FPS), repeat=1)
    key(p, 1, rot=(0, 0, R(-30))); key(p, int(2 * FPS), rot=(0, 0, R(40)))
    cam = camera(70, 1.8)
    f0, f1 = 1, int(7 * FPS)
    look(cam, f0, (-1.0, -18.6, gz + 2.05), (-0.85, -17.4, gz + 2.2), focus=True)
    look(cam, f1, (-1.05, -18.4, gz + 2.1), (-0.85, -17.4, gz + 2.25), focus=True)
    return f0, f1

def p_walkoff():
    sc, hfn = desert(2.2)
    gz = hfn(6, -6)
    landed_ship(hfn)
    kael, ka = actor('hunter', (6, -12, gz), R(180))
    p, pa = pip((5.2, -12, gz + 1.9), R(180))
    f0, f1 = 1, int(8.5 * FPS)
    nla(kael, ka['Walk'], 1, repeat=10); nla(p, pa['Idle'], 1, repeat=10)
    key(kael, f0, loc=(6.5, -13, hfn(6.5, -13))); key(kael, f1, loc=(7.5, 2.5, hfn(7.5, 2.5)))
    key(p, f0, loc=(5.6, -13.4, hfn(6.5, -13) + 1.9)); key(p, f1, loc=(6.6, 2.1, hfn(7.5, 2.5) + 1.9))
    for i in range(3):
        volume_puff((10 + i * 4, 150, hfn(10, 150) + 10 + i * 9), 8 + i * 3, 0.3, (0.12, 0.1, 0.09), f'Smoke{i}')
    cam = camera(40, 3.2)
    gc = hfn(9, 12)
    look(cam, f0, (9.5, 12, gc + 1.4), (6.5, -12, gz + 1.6), focus=True)
    look(cam, f1, (9.3, 11, gc + 1.5), (7.4, 1, gz + 1.7), focus=True)
    return f0, f1

PROLOGUE = [('space', p_space), ('descent', p_descent), ('landing', p_landing), ('ramp', p_ramp), ('holo', p_holo), ('pip', p_pip), ('walkoff', p_walkoff)]

# ------------------------------------------------------------------ INTERLUDE: The Mesa Gate

def i_gatewide():
    sc, hfn, props, door = gate_set()
    gz = hfn(0, -10)
    kael, ka = actor('hunter', (0, -30, hfn(0, -30)), R(180))
    p, pa = pip((-0.8, -30, hfn(0, -30) + 1.9), R(180))
    f0, f1 = 1, int(6 * FPS)
    nla(kael, ka['Walk'], 1, repeat=8); nla(p, pa['Idle'], 1, repeat=8)
    key(kael, f0, loc=(0, -34, hfn(0, -34))); key(kael, f1, loc=(0, -26, hfn(0, -26)))
    key(p, f0, loc=(-0.8, -34.4, hfn(0, -34) + 1.9)); key(p, f1, loc=(-0.8, -26.4, hfn(0, -26) + 1.9))
    cam = camera(30)
    look(cam, f0, (2, -52, gz + 3), (0, 10, gz + 6))
    look(cam, f1, (1.5, -46, gz + 2.5), (0, 10, gz + 5))
    return f0, f1

def i_kreelholo():
    sc, hfn, props, door = gate_set()
    gz = hfn(0, -20)
    kael, ka = actor('hunter', (0, -22, gz), R(180))
    nla(kael, ka['Idle'], 1, repeat=8)
    p, pa = pip((-0.8, -22.3, gz + 1.9), R(180))
    nla(p, pa['Idle'], 1, repeat=8)
    probe = prop_at(props, 'Probe', (0, -14, gz + 6), R(180), 1.1)
    f0, f1 = 1, int(17 * FPS)
    key(probe, f0, loc=(0, -12, gz + 9)); key(probe, int(2 * FPS), loc=(0.3, -16, gz + 3.6)); key(probe, f1, loc=(0.2, -16.2, gz + 3.7))
    kreel, kacts = actor('warlord', (0, 0, 0), 0)
    nla(kreel, pose_action(kreel, 'Talk', 18, holo_talk), 1)
    hologram(kreel, (1.0, 0.18, 0.08))
    kreel.location = (0.2, -16.8, gz)
    kreel.scale = (1.05, 1.05, 0.01); key(kreel, int(2.4 * FPS), scale=(1.05, 1.05, 0.01)); key(kreel, int(2.9 * FPS), scale=(1.05, 1.05, 1.05))
    beam = lib.obj_from_bm('Beam', lib.bm_cyl(0.05, 0.9, 1.6, 24, cap=False), emit_mat('BeamM', (1, 0.3, 0.2), 2.0, 0.2), smooth=True, sharp=0)
    beam.location = (0.2, -16.6, gz + 2.8); beam.rotation_euler = (R(180), 0, 0)
    point_light((0.2, -17, gz + 1.5), (1.0, 0.25, 0.15), 40, 0.5)
    cam = camera(38, 3.5)
    look(cam, f0, (4.2, -27.5, gz + 1.7), (0, -16, gz + 2.5), focus=True)
    look(cam, int(9 * FPS), (3.0, -26.5, gz + 1.6), (0, -16.6, gz + 1.5), focus=True)
    look(cam, int(9 * FPS) + 1, (-1.6, -14.2, gz + 1.5), (0.2, -16.8, gz + 1.5), lens=50, focus=True)
    look(cam, f1, (-1.4, -14.6, gz + 1.45), (0.2, -16.8, gz + 1.5), focus=True)
    return f0, f1

def i_kaelno():
    sc, hfn, props, door = gate_set()
    gz = hfn(0, -22)
    kael, ka = actor('hunter', (0, -22, gz), R(180))
    nla(kael, ka['Idle'], 1, repeat=3)
    nla(kael, pose_action(kael, 'Aim', 6, kael_aim), int(1.4 * FPS), blend_in=6)
    point_light((0.4, -20.5, gz + 2), (1.0, 0.25, 0.15), 60, 0.5)
    cam = camera(85, 2.0)
    f0, f1 = 1, int(4 * FPS)
    look(cam, f0, (-0.5, -19.6, gz + 1.7), (0, -22, gz + 1.72), focus=True)
    look(cam, f1, (-0.6, -19.9, gz + 1.7), (0, -22, gz + 1.72), focus=True)
    return f0, f1

def i_pulse():
    sc, hfn, props, door = gate_set()
    gz = hfn(0, -22)
    kael, ka = actor('hunter', (0, -22, gz), R(180))
    nla(kael, pose_action(kael, 'Aim', 6, kael_aim), 1)
    p, pa = pip((-0.8, -22.3, gz + 1.9), R(180))
    nla(p, pa['Pulse'], int(0.8 * FPS))
    probe = prop_at(props, 'Probe', (0.3, -16, gz + 3.6), R(180), 1.1)
    f0, f1 = 1, int(5 * FPS)
    hit = int(1.3 * FPS)
    key(probe, hit, loc=(0.3, -16, gz + 3.6), rot=(0, 0, R(180)))
    key(probe, hit + 30, loc=(4, -6, gz + 1.0), rot=(R(200), R(90), R(180)))
    key(probe, hit + 31, scale=1.1); key(probe, hit + 32, scale=0.0)
    ring = lib.obj_from_bm('Ring', lib.bm_torus(1.0, 0.04, 64, 8), emit_mat('RingM', (0.4, 1.0, 0.9), 12, 0.8), smooth=True, sharp=0)
    ring.location = (-0.8, -22.3, gz + 1.9); ring.rotation_euler = (R(90), 0, 0)
    key(ring, hit - 4, scale=0.01); key(ring, hit + 12, scale=14)
    for fr, v in ((hit - 5, True), (hit - 4, False), (hit + 13, True)):
        ring.hide_render = v; ring.keyframe_insert('hide_render', frame=fr)
    flash_light((-0.8, -22, gz + 2), (0.4, 1.0, 0.9), hit - 4, 2500, 12, 0.2)
    fireball((4, -6, gz + 1.0), hit + 31, 1.0)
    flash_light((4, -6.5, gz + 2), (1.0, 0.5, 0.2), hit + 31, 20000, 20, 1)
    cam = camera(32, 4)
    look(cam, f0, (-2, -27, gz + 1.8), (0, -17, gz + 2.8), focus=True)
    look(cam, f1, (-1.8, -26.5, gz + 1.9), (2, -10, gz + 2.2), focus=True)
    return f0, f1

def i_gateopen():
    sc, hfn, props, door = gate_set()
    gz = hfn(0, 0)
    kael, ka = actor('hunter', (0, -6, hfn(0, -6)), R(180))
    nla(kael, ka['Idle'], 1, repeat=6)
    p, pa = pip((-0.8, -6.3, hfn(0, -6) + 1.9), R(180))
    nla(p, pa['Idle'], 1, repeat=6)
    f0, f1 = 1, int(7 * FPS)
    dz = door.location.z
    key(door, f0, loc=(0, 20, dz)); key(door, int(1.0 * FPS), loc=(0, 20, dz)); key(door, f1, loc=(0, 20, dz + 5.5))
    for i, x in enumerate((-4, -1.5, 1.5, 4, -2.8, 2.8)):
        s, sa = actor('legion', (x, 25 + (i // 4) * 3, hfn(x, 25)), R(0))
        nla(s, sa['Idle'], 1, repeat=4)
    point_light((0, 34, hfn(0, 34) + 4), (1.0, 0.6, 0.4), 20000, 3)
    cam = camera(35, 4)
    look(cam, f0, (2.5, -11.5, gz + 1.2), (0, 18, gz + 3.5), focus=12)
    look(cam, f1, (2.0, -10.5, gz + 1.1), (0, 18, gz + 2.5), focus=16)
    return f0, f1

INTERLUDE = [('gatewide', i_gatewide), ('kreelholo', i_kreelholo), ('kaelno', i_kaelno), ('pulse', i_pulse), ('gateopen', i_gateopen)]

# ------------------------------------------------------------------ TAKEN

def t_beam():
    sc, hfn, props = arena_set()
    w, gz0, smokes = wreck(hfn, 8, 22)
    gz = hfn(0, 0)
    sh, n = ship_glb('lancer')
    sh.scale = (1.6,) * 3
    f0, f1 = 1, int(6 * FPS)
    key(sh, f0, loc=(2, 6, gz + 13), rot=(R(4), 0, R(10)))
    key(sh, f1, loc=(2, 6.5, gz + 13.6), rot=(R(2), 0, R(14)))
    beam = lib.obj_from_bm('Tractor', lib.bm_cyl(2.6, 0.5, 12, 32, cap=False), emit_mat('TractorM', (1.0, 0.25, 0.12), 3.0, 0.22), smooth=True, sharp=0)
    beam.location = (2, 6, gz + 6.5)
    point_light((2, 6, gz + 4), (1.0, 0.25, 0.1), 3000, 1.0)
    p, pa = pip((2, 6, gz + 1.8), 0)
    nla(p, pa['Pulse'], 1)
    key(p, f0, loc=(2, 6, gz + 1.8)); key(p, f1, loc=(2, 6, gz + 9.5))
    kael, ka = actor('hunter', (-6, -14, hfn(-6, -14)), R(160))
    nla(kael, ka['Run'], 1, repeat=10, speed=1.0)
    key(kael, f0, loc=(-6, -16, hfn(-6, -16))); key(kael, f1, loc=(-1.5, -1.5, hfn(-1.5, -1.5)))
    cam = camera(30, 6)
    look(cam, f0, (-12, -22, gz + 1.4), (1, 4, gz + 6), focus=22)
    look(cam, f1, (-10, -19, gz + 1.6), (1, 4, gz + 8), focus=18)
    return f0, f1

def t_reach():
    sc, hfn, props = arena_set()
    gz = hfn(0, 0)
    sh, n = ship_glb('lancer')
    sh.scale = (1.6,) * 3
    f0, f1 = 1, int(4 * FPS)
    key(sh, f0, loc=(2, 6.5, gz + 13.6), rot=(R(2), 0, R(14)))
    key(sh, f1, loc=(4, 14, gz + 30), rot=(R(-25), 0, R(20)))
    kael, ka = actor('hunter', (0.5, 3, gz), R(150))
    nla(kael, ka['Jet'], 1, repeat=5)
    key(kael, f0, loc=(0.5, 3, gz + 0.5)); key(kael, int(2.2 * FPS), loc=(1.2, 4.8, gz + 6.5)); key(kael, f1, loc=(1.3, 5.0, gz + 4.0))
    point_light((1, 4, gz + 3), (1.0, 0.25, 0.1), 2000, 1.0)
    cam = camera(24, 0)
    look(cam, f0, (3.5, 0.5, gz + 0.6), (1.5, 5, gz + 9))
    look(cam, f1, (3.4, 0.6, gz + 0.6), (2.5, 9, gz + 16))
    return f0, f1

def t_sky():
    sc, hfn, props = arena_set(strength=0.3)
    gz = hfn(0, 0)
    req, n = ship_glb('requiem')
    req.scale = (10,) * 3
    req.location = (-300, 1400, 650); req.rotation_euler = (R(4), R(-6), R(70))
    sh, n2 = ship_glb('lancer')
    sh.scale = (1.6,) * 3
    f0, f1 = 1, int(5.5 * FPS)
    key(sh, f0, loc=(4, 14, gz + 30), rot=(R(-25), 0, R(20)))
    key(sh, f1, loc=(-80, 500, 300), rot=(R(-20), 0, R(40)))
    cam = camera(35)
    look(cam, f0, (2, -10, gz + 1.7), (-60, 600, 300))
    look(cam, f1, (2, -10, gz + 1.7), (-150, 900, 420))
    return f0, f1

def t_alone():
    sc, hfn, props = arena_set()
    w, gz0, smokes = wreck(hfn, 8, 22)
    gz = hfn(0, 0)
    kael, ka = actor('hunter', (0, 0, gz), R(170))
    nla(kael, pose_action(kael, 'Wrist', 20, kael_wrist), 1)
    holt, ha = actor('marshal', (0, 0, 0), 0)
    nla(holt, pose_action(holt, 'HoloTalk', 20, holo_talk), 1)
    hologram(holt)
    holt.scale = (0.16,) * 3
    holt.location = (-0.18 + 0.36 * 0, -0.62 * -1 + 0, gz + 1.36)
    holt.location = (0.16, 0.6, gz + 1.36)
    holt.rotation_euler = (0, 0, R(-20))
    point_light((0.16, 0.62, gz + 1.5), (0.3, 0.6, 1.0), 6, 0.05)
    cam = camera(45, 2.2)
    f0, f1 = 1, int(16 * FPS)
    look(cam, f0, (-8, 9, gz + 2.5), (0, 0, gz + 1.4), focus=True)
    look(cam, int(7 * FPS), (-6, 7.5, gz + 2.0), (0, 0, gz + 1.4), focus=True)
    look(cam, int(7 * FPS) + 1, (1.6, 2.6, gz + 1.6), (0.1, 0.4, gz + 1.5), lens=55, focus=True)
    look(cam, f1, (1.4, 2.3, gz + 1.6), (0.1, 0.4, gz + 1.55), focus=True)
    return f0, f1

def t_launch():
    sc, hfn, props = arena_set()
    gz = hfn(-20, -40)
    ship, n = ship_glb('ship')
    f0, f1 = 1, int(6 * FPS)
    key(ship, f0, loc=(-20, -40, gz + 0.3), rot=(0, 0, R(160)))
    key(ship, int(1.8 * FPS), loc=(-20, -40, gz + 7), rot=(R(-6), 0, R(165)))
    key(ship, f1, loc=(60, 260, gz + 240), rot=(R(-40), 0, R(175)))
    if 'ShipGear' in n:
        n['ShipGear'].hide_render = True; n['ShipGear'].keyframe_insert('hide_render', frame=int(1.5 * FPS))
        n['ShipGear'].hide_render = False; n['ShipGear'].keyframe_insert('hide_render', frame=f0)
    gc = hfn(4, -60)
    cam = camera(26)
    look(cam, f0, (4, -60, gc + 1.5), (-20, -40, gz + 4))
    look(cam, f1, (4, -60, gc + 1.5), (-20, -40, gz + 4))
    tc = cam.constraints.new('TRACK_TO'); tc.target = ship; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    return f0, f1

TAKEN = [('beam', t_beam), ('reach', t_reach), ('sky', t_sky), ('alone', t_alone), ('launch', t_launch)]

# ------------------------------------------------------------------ FINALE: The Choir (inside the Requiem)

def choir_set():
    sc = scene_base(None, 0.02, 0, sun_power=0)
    M = lib.M()
    dark = lib.mat('ChoirDark', (0.05, 0.05, 0.055), 0.6, 0.45)
    plate = lib.mat('ChoirPlate', (0.14, 0.135, 0.14), 0.6, 0.4)
    floor = lib.obj_from_bm('Floor', lib.bm_cyl(32, 32, 0.6, 64), plate, smooth=True, sharp=30); floor.location = (0, 0, -0.3)
    grate = lib.obj_from_bm('Grate', lib.bm_cyl(6, 6, 0.65, 48), dark, smooth=True, sharp=30); grate.location = (0, 0, -0.28)
    for k in range(36):
        a = k / 36 * 2 * math.pi
        o = lib.obj_from_bm(f'Wall{k}', lib.bm_box(2.6, 1.4, 34, 0.1), dark if k % 2 else plate, smooth=True, sharp=30)
        o.location = (math.cos(a) * 31, math.sin(a) * 31, 17); o.rotation_euler = (0, 0, a)
        if k % 3 == 0:
            l = lib.obj_from_bm(f'WallLight{k}', lib.bm_box(0.2, 0.6, 24, 0.02), M['redglow'], smooth=True, sharp=30)
            l.location = (math.cos(a) * 30, math.sin(a) * 30, 14); l.rotation_euler = (0, 0, a)
    ceil = lib.obj_from_bm('Ceil', lib.bm_cyl(33, 33, 0.6, 64), dark, smooth=True, sharp=30); ceil.location = (0, 0, 34)
    # the Choir: a giant ring of emitters hanging over the pit
    ring = lib.obj_from_bm('ChoirRing', lib.bm_torus(13, 1.1, 96, 16), plate, smooth=True, sharp=0); ring.location = (0, 0, 16)
    emit_c = emit_mat('ChoirEmit', (1.0, 0.15, 0.08), 8)
    for k in range(24):
        a = k / 24 * 2 * math.pi
        e = lib.obj_from_bm(f'Emitter{k}', lib.bm_cyl(0.5, 0.08, 3.0, 12), plate, smooth=True, sharp=30)
        e.location = (math.cos(a) * 13, math.sin(a) * 13, 14.2); e.rotation_euler = (math.sin(a) * R(-40), math.cos(a) * R(40), 0)
        g = lib.obj_from_bm(f'EmitGlow{k}', lib.bm_sphere(0.3, 12, 6), emit_c, smooth=True, sharp=0)
        g.location = (math.cos(a) * 12.2, math.sin(a) * 12.2, 13.0)
    col_m = emit_mat('Column', (1.0, 0.2, 0.1), 2.5, 0.25)
    column = lib.obj_from_bm('Column', lib.bm_cyl(1.6, 1.6, 34, 48, cap=False), col_m, smooth=True, sharp=0); column.location = (0, 0, 17)
    console = lib.obj_from_bm('Console', lib.bm_box(3.0, 1.2, 1.1, 0.1), plate, smooth=True, sharp=30); console.location = (-9, -6, 0.55)
    scr = lib.obj_from_bm('Screen', lib.bm_box(1.6, 0.05, 0.5), emit_mat('ScreenM', (1, 0.3, 0.15), 0.6), smooth=True, sharp=30)
    scr.location = (-9, -5.35, 1.4); scr.rotation_euler = (R(-20), 0, 0)
    # catwalk from the door
    cw = lib.obj_from_bm('Catwalk', lib.bm_box(3, 26, 0.3, 0.05), plate, smooth=True, sharp=30); cw.location = (0, -18, 0.15)
    for c in (1.0, 0.85):
        pass
    key_red = point_light((0, 0, 8), (1.0, 0.2, 0.1), 0, 3)
    rim = point_light((0, -24, 6), (1.0, 0.5, 0.3), 3000, 3)
    top = point_light((0, 0, 30), (0.6, 0.7, 1.0), 2000, 6)
    return dict(ring=ring, column=column, col_m=col_m, emit_c=emit_c, key=key_red)

def _turn(objs, f0, f1):
    """Colour change of the Choir from Kreel's red to Pip's teal across f0..f1."""
    for m in (objs['col_m'], objs['emit_c']):
        em = [n for n in m.node_tree.nodes if n.type == 'EMISSION'][0]
        em.inputs['Color'].default_value = (1.0, 0.2, 0.1, 1); em.inputs['Color'].keyframe_insert('default_value', frame=f0)
        em.inputs['Color'].default_value = (0.3, 1.0, 0.9, 1); em.inputs['Color'].keyframe_insert('default_value', frame=f1)
    L = objs['key']
    L.data.color = (1.0, 0.2, 0.1); L.data.keyframe_insert('color', frame=f0)
    L.data.color = (0.3, 1.0, 0.9); L.data.keyframe_insert('color', frame=f1)

def f_chamber():
    objs = choir_set()
    objs['key'].data.energy = 8000
    p, pa = pip((0, 0, 6), 0)
    nla(p, pa['Pulse'], 1)
    key(p, 1, loc=(0, 0, 5.6)); key(p, int(7 * FPS), loc=(0, 0, 6.2))
    key(objs['ring'], 1, rot=(0, 0, 0)); key(objs['ring'], int(7 * FPS), rot=(0, 0, R(12)))
    cam = camera(24)
    f0, f1 = 1, int(7 * FPS)
    look(cam, f0, (0, -29, 2.0), (0, 0, 12))
    look(cam, f1, (0, -21, 3.0), (0, 0, 9))
    return f0, f1

def f_kreel():
    objs = choir_set()
    objs['key'].data.energy = 8000
    p, pa = pip((0, 0, 6), 0); nla(p, pa['Pulse'], 1)
    kreel, ka = actor('warlord', (-9, -7.2, 0), R(-40))
    nla(kreel, pose_action(kreel, 'Talk', 12, holo_talk), 1)
    cam = camera(50, 2.4)
    f0, f1 = 1, int(9 * FPS)
    look(cam, f0, (-12, -10.5, 1.6), (-9, -7.2, 1.6), focus=True)
    look(cam, f1, (-11.6, -10.2, 1.7), (-9, -7.2, 1.65), focus=True)
    return f0, f1

def f_enter():
    objs = choir_set()
    objs['key'].data.energy = 8000
    p, pa = pip((0, 0, 6), 0); nla(p, pa['Pulse'], 1)
    kael, ka = actor('hunter', (0, -26, 0.3), R(180))
    nla(kael, ka['Walk'], 1, repeat=3)
    nla(kael, pose_action(kael, 'Aim', 8, kael_aim), int(3.2 * FPS), blend_in=8)
    key(kael, 1, loc=(0, -27, 0.3)); key(kael, int(3.2 * FPS), loc=(0, -22.5, 0.3)); key(kael, int(7 * FPS), loc=(0, -22.3, 0.3))
    kreel, kr = actor('warlord', (-9, -7.2, 0), R(30))
    nla(kreel, kr['Idle'], 1, repeat=4)
    cam = camera(32, 3)
    f0, f1 = 1, int(7 * FPS)
    look(cam, f0, (2.5, -14, 1.2), (0, -25, 1.6), focus=True)
    look(cam, f1, (2.3, -15, 1.3), (0, -22.5, 1.7), focus=True)
    return f0, f1

def kael_token(t):
    k = min(1.0, t / 1.2); e = k * k * (3 - 2 * k)
    return {'upperarm.R': (R(-15) * (1 - e), 0, R(6)), 'upperarm.L': (R(-70) * e, 0, R(-10) * e), 'forearm.L': (R(-60) * e, 0, R(20) * e),
            'hand.L': (R(-10) * e, 0, 0), 'head': (R(-8), 0, R(-6) * e), 'cape': (R(6), 0, 0)}

def f_token():
    objs = choir_set()
    objs['key'].data.energy = 8000
    kael, ka = actor('hunter', (0, -22.3, 0.3), R(180))
    nla(kael, pose_action(kael, 'Token', 18, kael_token), 1)
    ring = copper_ring()
    bpy.context.view_layer.update()
    rig = kael._rig if hasattr(kael, '_rig') else kael
    ring.parent = rig; ring.parent_type = 'BONE'; ring.parent_bone = 'hand.L'
    ring.location = (0, 0.12, 0); ring.rotation_euler = (R(90), 0, 0)
    p, pa = pip((0, 0, 6), 0); nla(p, pa['Pulse'], 1)
    cam = camera(60, 2.0)
    f0, f1 = 1, int(14 * FPS)
    look(cam, f0, (-1.6, -19.8, 1.7), (0, -22.3, 1.7), focus=True)
    look(cam, int(7 * FPS), (-1.3, -20.4, 1.65), (0.1, -22.3, 1.55), focus=True)
    look(cam, int(7 * FPS) + 1, (0.8, -24.6, 1.4), (0, 0, 5.5), lens=40, focus=True)
    look(cam, f1, (0.7, -24.2, 1.45), (0, 0, 6.0), focus=True)
    return f0, f1

def f_turn():
    objs = choir_set()
    objs['key'].data.energy = 9000
    f0, f1 = 1, int(7 * FPS)
    _turn(objs, int(0.5 * FPS), int(3 * FPS))
    p, pa = pip((0, 0, 6), 0)
    nla(p, pa['Pulse'], 1); nla(p, pa['Happy'], int(3 * FPS))
    key(p, 1, loc=(0, 0, 6)); key(p, f1, loc=(0, -2, 4.5))
    kreel, kr = actor('warlord', (-6, -5, 0), R(130))
    nla(kreel, kr['Death'], int(3.5 * FPS), speed=0.8)
    key(kreel, int(3.5 * FPS), loc=(-6, -5, 0)); key(kreel, int(4.6 * FPS), loc=(-8.5, -7.5, 0))
    for k in range(6):
        fireball((math.cos(k) * 13, math.sin(k) * 13, 14), int(3.4 * FPS) + k * 4, 1.2, f'RingFire{k}')
    flash_light((0, 0, 10), (0.4, 1.0, 0.9), int(3 * FPS), 200000, 30, 4)
    cam = camera(30, 0)
    look(cam, f0, (6, -18, 2), (0, 0, 9))
    look(cam, f1, (8, -16, 2.5), (-3, -3, 6))
    return f0, f1

def f_escape():
    objs = choir_set()
    objs['key'].data.energy = 6000
    _turn(objs, 1, 2)
    kael, ka = actor('hunter', (0, -10, 0.3), R(0))
    nla(kael, ka['Run'], 1, repeat=6)
    key(kael, 1, loc=(0, -10, 0.3)); key(kael, int(5 * FPS), loc=(0, -26, 0.3))
    p, pa = pip((0.4, -10, 1.4), R(0)); nla(p, pa['Idle'], 1, repeat=4)
    key(p, 1, loc=(0.5, -10.2, 1.45)); key(p, int(5 * FPS), loc=(0.5, -26.2, 1.45))
    for k in range(7):
        a = k * 1.3
        fireball((math.cos(a) * 20, math.sin(a) * 20 - 4, 3 + k * 3), 4 + k * 12, 1.8, f'Esc{k}')
        flash_light((math.cos(a) * 20, math.sin(a) * 20 - 4, 4 + k * 3), (1.0, 0.5, 0.2), 4 + k * 12, 60000, 18, 2)
    cam = camera(28)
    f0, f1 = 1, int(5 * FPS)
    look(cam, f0, (1.5, -31, 1.4), (0, -10, 1.8))
    look(cam, f1, (2.5, -33, 1.6), (0, -24, 1.8))
    return f0, f1

def f_breakup():
    sc = stars_sky()
    point_light((300, -500, 200), (0.7, 0.8, 1.0), 4e6, 30)
    req, n = ship_glb('requiem')
    req.scale = (10,) * 3
    req.location = (0, 0, 0); req.rotation_euler = (0, 0, R(30))
    ship, sn = ship_glb('ship')
    if 'ShipGear' in sn:
        sn['ShipGear'].hide_render = True
    f0, f1 = 1, int(8 * FPS)
    key(ship, f0, loc=(5, 20, -30), rot=(R(10), 0, R(200)))
    key(ship, int(3 * FPS), loc=(60, -140, -60), rot=(R(15), 0, R(210)))
    key(ship, f1, loc=(260, -700, -60), rot=(R(10), 0, R(215)))
    for k in range(10):
        pos = (math.sin(k * 2.1) * 50, -250 + k * 55, math.cos(k * 1.7) * 18 + 10)
        fireball(pos, 6 + k * 9, 18 + (k % 3) * 8, f'Boom{k}', smoke=False, strength=20)
        flash_light(pos, (1.0, 0.55, 0.25), 6 + k * 9, 4e7, 22, 20)
    # the new star blooms where the Choir was
    star = lib.obj_from_bm('NewStar', lib.bm_ico(1, 4), emit_mat('NewStarM', (0.5, 1.0, 0.95), 60), smooth=True, sharp=0)
    star.location = (-260, 700, 40)
    halo = lib.obj_from_bm('Halo', lib.bm_ico(1, 3), emit_mat('HaloM', (0.4, 1.0, 0.9), 3, 0.12), smooth=True, sharp=0)
    halo.location = (-260, 700, 40)
    key(halo, int(5.5 * FPS), scale=0.0); key(halo, int(6.6 * FPS), scale=160); key(halo, f1, scale=120)
    key(star, int(5.5 * FPS), scale=0.0); key(star, int(6.5 * FPS), scale=40); key(star, f1, scale=30)
    flash_light((-200, 500, 60), (0.5, 1.0, 0.95), int(5.6 * FPS), 3e8, 40, 30)
    cam = camera(30)
    look(cam, f0, (420, -900, 140), (0, -100, 0))
    look(cam, f1, (440, -980, 150), (0, -60, 0))
    return f0, f1

FINALE = [('chamber', f_chamber), ('kreel', f_kreel), ('enter', f_enter), ('token', f_token), ('turn', f_turn), ('escape', f_escape), ('breakup', f_breakup)]

# ------------------------------------------------------------------ ENDING: The Foundling Star (Dusthaven at dawn)

def village(hfn):
    props = props_glb(); hide_props_src(props)
    for name, x, y, r in (('Hut', -30, 160, R(80)), ('Hut', 28, 150, R(-70)), ('HutTall', -18, 198, R(150)), ('Hut', 24, 196, R(-140)),
                          ('Condenser', -6, 150, 0), ('Condenser', 8, 165, 0), ('Awning', -12, 160, R(10)), ('Crate', -8, 172, 0.2), ('Wreck', 2, 186, 2.1)):
        prop_at(props, name, (x, y, hfn(x, y) - 0.1), r)
    return props

VPATH = [(0, 100), (0, 170), (30, 235)]

def dawn_set():
    sc = scene_base('late', 0.5, 4.2, sun_az=95, sun_el=5, sun_color=(1.0, 0.6, 0.35), sun_power=4.5)
    ground, hfn = build_canyon(VPATH, 420, 2.0, (0, 170), [(0, 170, 46)], 36, 12)
    village(hfn)
    star = lib.obj_from_bm('NewStar', lib.bm_ico(1, 3), emit_mat('NewStarM', (0.6, 1.0, 0.95), 40), smooth=True, sharp=0)
    star.location = (-120, 600, 260); star.scale = (5, 5, 5)
    glare = lib.obj_from_bm('Glare', lib.bm_ico(1, 3), emit_mat('GlareM', (0.5, 1.0, 0.95), 2.0, 0.08), smooth=True, sharp=0)
    glare.location = star.location; glare.scale = (30, 30, 30)
    return sc, hfn

def e_dawn():
    sc, hfn = dawn_set()
    for i, (x, y) in enumerate(((-6, 166), (-3, 168), (3, 167), (6, 165), (-1, 170))):
        v, va = actor('villager', (x, y, hfn(x, y)), R(170))
        nla(v, va['Idle'], 1, repeat=3)
    cam = camera(26)
    f0, f1 = 1, int(6 * FPS)
    gc = hfn(4, 150)
    look(cam, f0, (4, 150, gc + 1.2), (-40, 400, 120))
    look(cam, f1, (4, 152, gc + 1.4), (-60, 500, 160))
    return f0, f1

def e_maro():
    sc, hfn = dawn_set()
    gz = hfn(0, 168)
    maro, ma = actor('villager', (-1, 169, gz), R(200))
    nla(maro, ma['Gesture'], int(0.8 * FPS)); nla(maro, ma['Idle'], 1, repeat=4)
    kael, ka = actor('hunter', (1.5, 167, gz), R(30))
    nla(kael, ka['Idle'], 1, repeat=4)
    p, pa = pip((2.3, 167.2, gz + 1.9), R(10)); nla(p, pa['Idle'], 1, repeat=4)
    cam = camera(42, 2.4)
    f0, f1 = 1, int(8 * FPS)
    look(cam, f0, (3.5, 164.5, gz + 1.6), (-1, 169, gz + 1.55), focus=True)
    look(cam, f1, (3.2, 164.8, gz + 1.6), (-1, 169, gz + 1.55), focus=True)
    return f0, f1

def e_holt():
    sc, hfn = dawn_set()
    gz = hfn(1.5, 167)
    kael, ka = actor('hunter', (1.5, 167, gz), R(200))
    nla(kael, pose_action(kael, 'Wrist', 12, kael_wrist), 1)
    holt, ha = actor('marshal', (0, 0, 0), 0)
    nla(holt, pose_action(holt, 'HoloTalk', 12, holo_talk), 1)
    hologram(holt)
    holt.scale = (0.16,) * 3
    holt.location = (1.68, 167.6, gz + 1.36); holt.rotation_euler = (0, 0, R(-30))
    point_light((1.68, 167.62, gz + 1.5), (0.3, 0.6, 1.0), 6, 0.05)
    cam = camera(50, 2.4)
    f0, f1 = 1, int(9 * FPS)
    look(cam, f0, (3.6, 169.5, gz + 1.7), (1.6, 167.4, gz + 1.45), focus=True)
    look(cam, f1, (3.3, 169.2, gz + 1.65), (1.6, 167.4, gz + 1.45), focus=True)
    return f0, f1

def kael_tie(t):
    k = min(1.0, t / 1.0); e = k * k * (3 - 2 * k)
    b = math.sin(t * 6) * 0.05 * e
    return {'upperarm.L': (R(-60) * e, 0, R(-20) * e), 'forearm.L': (R(-70) * e + b, 0, R(30) * e), 'upperarm.R': (R(-55) * e, 0, R(25) * e),
            'forearm.R': (R(-70) * e - b, 0, R(-30) * e), 'head': (R(20) * e, 0, 0), 'spine': (R(8) * e, 0, 0)}

def e_ring():
    sc, hfn = dawn_set()
    gz = hfn(1.5, 167)
    kael, ka = actor('hunter', (1.5, 167, gz), R(200))
    nla(kael, pose_action(kael, 'Tie', 10, kael_tie), 1)
    p, pa = pip((1.62, 166.62, gz + 1.25), R(20))
    nla(p, pa['Happy'], int(3.5 * FPS), repeat=2); nla(p, pa['Idle'], 1)
    ring = copper_ring(); ring.location = (1.66, 166.68, gz + 1.36); ring.rotation_euler = (R(80), 0, R(20)); ring.scale = (1.4,) * 3
    key(ring, 1, loc=(1.6, 166.9, gz + 1.75)); key(ring, int(3 * FPS), loc=(1.66, 166.62, gz + 1.33))
    cam = camera(70, 1.6)
    f0, f1 = 1, int(7 * FPS)
    look(cam, f0, (2.4, 165.5, gz + 1.5), (1.62, 166.62, gz + 1.45), focus=True)
    look(cam, f1, (2.3, 165.6, gz + 1.5), (1.62, 166.62, gz + 1.45), focus=True)
    return f0, f1

def e_depart():
    sc, hfn = dawn_set()
    gz = hfn(-14, 140)
    ship, n = ship_glb('ship')
    f0, f1 = 1, int(10 * FPS)
    key(ship, f0, loc=(-14, 140, gz + 0.3), rot=(0, 0, R(160)))
    key(ship, int(2.0 * FPS), loc=(-14, 140, gz + 8), rot=(R(-4), 0, R(165)))
    key(ship, f1, loc=(-110, 560, 240), rot=(R(-25), 0, R(170)))
    if 'ShipGear' in n:
        n['ShipGear'].hide_render = False; n['ShipGear'].keyframe_insert('hide_render', frame=f0)
        n['ShipGear'].hide_render = True; n['ShipGear'].keyframe_insert('hide_render', frame=int(1.6 * FPS))
    for i, (x, y) in enumerate(((-4, 166), (0, 168), (4, 165))):
        v, va = actor('villager', (x, y, hfn(x, y)), R(160))
        nla(v, va['Gesture'], 1 + i * 10, repeat=3)
    gc = hfn(6, 170)
    cam = camera(28)
    look(cam, f0, (6, 172, gc + 1.4), (-14, 140, gz + 4))
    look(cam, f1, (6, 172, gc + 1.4), (-14, 140, gz + 4))
    tc = cam.constraints.new('TRACK_TO'); tc.target = ship; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'
    return f0, f1

ENDING = [('dawn', e_dawn), ('maro', e_maro), ('holt', e_holt), ('ring', e_ring), ('depart', e_depart)]

# ------------------------------------------------------------------ key art

def keyart():
    sc, hfn = desert(1.2, sun_az=212, sun_el=11, power=6.5, strength=0.55, sun_color=(1.0, 0.6, 0.35))
    gz = hfn(2, 20)
    kael, ka = actor('hunter', (2, 20, gz), R(150))
    nla(kael, pose_action(kael, 'Hero', 4, lambda t: {'head': (R(-6), 0, R(-25)), 'chest': (0, 0, R(-8)), 'upperarm.R': (R(-6), 0, R(10)),
        'cape': (R(25), 0, R(-8)), 'thigh.L': (R(-14), 0, R(6)), 'shin.L': (R(10), 0, 0), 'thigh.R': (R(8), 0, R(-5))}), 1)
    p, pa = pip((1.05, 20.2, gz + 1.5), R(165)); nla(p, pa['Idle'], 1)
    ship, n = landed_ship(hfn, (-16, -2), 140)
    cam = camera(30, 4.0)
    point_light((4.5, 24, gz + 2.5), (0.6, 0.75, 1.0), 120, 2.0)
    point_light((0.5, 17, gz + 2.6), (1.0, 0.6, 0.3), 400, 0.8)
    look(cam, 1, (3.9, 24.6, gz + 1.0), (0.6, 19.4, gz + 2.1), lens=35, focus=5.0)
    return 1, 1

FILMS = {'prologue': PROLOGUE, 'interlude': INTERLUDE, 'taken': TAKEN, 'finale': FINALE, 'ending': ENDING, 'keyart': [('keyart', keyart)]}

def render_shot(film, name, fn):
    f0, f1 = fn()
    smooth_keys()
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = f0, f1
    sc.eevee.taa_render_samples = 8 if PREVIEW else 12
    if film == 'keyart':
        sc.render.resolution_x, sc.render.resolution_y = (960, 540) if PREVIEW else (1920, 1080)
        sc.eevee.taa_render_samples = 8 if PREVIEW else 48
        sc.frame_set(1)
        os.makedirs(os.path.join(PUB, 'art'), exist_ok=True)
        sc.render.filepath = os.path.join(PUB, 'art', 'keyart.jpg')
        bpy.ops.render.render(write_still=True)
        return
    out = os.path.join(RENDER, 'films', film, name)
    os.makedirs(out, exist_ok=True)
    if STILL:
        for f in (f0, (f0 + f1) // 2, f1):
            sc.frame_set(f)
            sc.render.filepath = os.path.join(RENDER, 'stills', f'{film}_{name}_{f:04d}.jpg')
            bpy.ops.render.render(write_still=True)
        return
    sc.render.filepath = os.path.join(out, '')
    bpy.ops.render.render(animation=True)

for name, fn in FILMS[FILM]:
    if ONLY and name not in ONLY:
        continue
    print('SHOT', FILM, name, flush=True)
    render_shot(FILM, name, fn)
