"""Build every game model and export GLBs to public/models.
blender -b --factory-startup --python blender/assets.py -- [only] [--preview]"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import importlib, lib, realism as RZ
importlib.reload(lib)
import chars
# v2 characters (chars.py) replace the v1 builders; rig, joints and animations are unchanged
lib.build_hunter, lib.build_legion, lib.build_villager, lib.build_officer = chars.build_hunter, chars.build_legion, chars.build_villager, chars.build_officer
BAKE = '--nobake' not in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'public', 'ironclad')
RENDER = os.path.expanduser('~/Ironclad/render')
OUT = os.environ.get('SHIPS_OUT') or os.path.join(PUB, 'models')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = '--preview' in argv
only = [a for a in argv if not a.startswith('--')]

def select_tree(objs):
    bpy.ops.object.select_all(action='DESELECT')
    def rec(o):
        o.select_set(True)
        for c in o.children:
            rec(c)
    for o in objs:
        rec(o)

def export(name, objs, anims=True):
    select_tree(objs)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True,
                              export_animations=anims, export_animation_mode='ACTIONS',
                              export_force_sampling=True, export_apply=False, export_yup=True,
                              export_cameras=False, export_lights=False, export_image_format='WEBP', export_image_quality=88)
    print('EXPORTED', path, os.path.getsize(path) // 1024, 'KB')

def preview(name, target_h=1.9, dist=3.6, action=None, frame=1, center_z=None):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 720, 900
    sc.eevee.taa_render_samples = 16
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('W'); sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.3, 0.26, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    cz = center_z if center_z is not None else target_h * 0.55
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); lib.link(cam)
    cam.location = (dist * 0.32, -dist * 0.62, cz + 0.2)
    d = Vector((0, 0, cz)) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 50
    sc.camera = cam
    for loc, e in (((3, -3, 5), 900), ((-4, 1, 3), 300), ((0, 4, 3), 500)):
        L = bpy.data.objects.new('L', bpy.data.lights.new('L', 'AREA')); lib.link(L)
        L.location = loc; L.data.energy = e; L.data.size = 3
        L.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.frame_set(frame)
    sc.render.filepath = os.path.join(RENDER, 'preview', name + '.png')
    bpy.ops.render.render(write_still=True)
    # a close three-quarter back view too (the game camera sits behind the shoulder)
    cam.location = (-dist * 0.35, dist * 0.45, cz + 0.35)
    cam.rotation_euler = (Vector((0, 0, cz + 0.1)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(RENDER, 'preview', name + '_back.png')
    bpy.ops.render.render(write_still=True)


KINDS = {
    'hunter': {'Starsteel': 'armor', 'StarsteelDark': 'armor', 'Copper': 'armor', 'FlightSuit': 'cloth', 'Leather': 'leather', 'Boots': 'leather',
               'Poncho': 'cloth', 'GunMetal': 'bare', 'Visor': 'skip', 'TealGlow': 'skip'},
    'legion': {'Boots': 'leather', 'LegionArmor': 'armor', 'LegionPlate': 'armor', 'BodyGlove': 'cloth', 'Tabard': 'cloth', 'GunMetal': 'bare', 'RedSlit': 'skip'},
    'villager': {'Cloth': 'cloth', 'ClothDark': 'cloth', 'Leather': 'leather', 'RustMetal': 'bare', 'Visor': 'skip'},
    'warlord': {'OfficerGrey': 'cloth', 'StarsteelDark': 'armor', 'GunMetal': 'bare', 'Copper': 'armor', 'Boots': 'leather', 'WalkerDark': 'armor', 'WarlordRed': 'cloth', 'RedGlow': 'skip'},
    'marshal': {'PilotBlue': 'cloth', 'MarshalNavy': 'cloth', 'Leather': 'leather', 'GunMetal': 'bare', 'Copper': 'armor', 'VestWhite': 'cloth', 'Boots': 'leather', 'Visor': 'skip'},
    'pip': {'PipFur': 'fur', 'PipFurTip': 'fur', 'PipNose': 'leather', 'PipEye': 'skip', 'PipPupil': 'skip', 'PsiGlow': 'skip'},
    '*': {'WalkerPaint': 'paint', 'WalkerDark': 'armor', 'GunMetal': 'bare', 'Metal': 'bare', 'RustMetal': 'bare', 'WarlordRed': 'paint',
          'Adobe': 'leather', 'AdobeDark': 'leather', 'Wood': 'leather', 'Cloth': 'cloth', 'ClothDark': 'cloth', 'CrateGreen': 'paint', 'DominionPanel': 'paint',
          'DominionLight': 'paint', 'Sandstone': 'leather', 'RedGlow': 'skip', 'PanelLight': 'skip', 'EngineGlow': 'skip', 'Canopy': 'skip',
          'PsiGlow': 'skip', 'TealGlow': 'skip', '*': 'paint'},
}

def realize(obj, kinds, scale, name, size):
    RZ.weather_object(obj, kinds, scale=scale, grime=0.55, wear=0.5, dust=0.3)
    if BAKE:
        RZ.bake(obj, name, size)

def join_children(parent, name):
    GLOW = ('RedGlow', 'PanelLight', 'EngineGlow', 'PsiGlow', 'TealGlow', 'Canopy', 'RedSlit')
    ms = [c for c in parent.children if c.type == 'MESH' and not (c.data.materials and c.data.materials[0] and c.data.materials[0].name in GLOW)]
    if not ms:
        return None
    if len(ms) == 1:
        return ms[0]
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms:
        o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    j.name = name
    return j

def humanoid(kind, arms='free'):
    lib.reset(); lib._MATS.clear()
    rig, body = lib.build_humanoid(kind)
    acts = lib.humanoid_actions(rig, arms)
    realize(body, KINDS[kind], 0.6, kind, 2048 if kind == 'hunter' else 1024)
    if PREVIEW:
        preview(kind)
    export(kind, [rig])

jobs = {
    'hunter': lambda: humanoid('hunter'),
    'legion': lambda: humanoid('legion', 'rifle'),
    'villager': lambda: humanoid('villager'),
    'warlord': lambda: humanoid('warlord'),
    'marshal': lambda: humanoid('marshal'),
}

def grogu():
    lib.reset(); lib._MATS.clear()
    rig, body, acts = lib.build_pip()
    realize(body, KINDS['pip'], 0.25, 'pip', 1024)
    if PREVIEW:
        preview('pip', 0.4, 1.0, center_z=0.18)
    export('pip', [rig])
jobs['pip'] = grogu


def walker():
    lib.reset(); lib._MATS.clear()
    w = lib.build_walker()
    pivots = [o for o in bpy.data.objects if o.type == 'EMPTY' and o.name.startswith('Walker')]
    for pv in pivots:
        j = join_children(pv, pv.name + 'Mesh')
        if j:
            realize(j, KINDS['*'], 3.0, pv.name, 512 if 'Head' not in pv.name else 1024)
    if PREVIEW:
        preview('walker', 9, 16, center_z=4.5)
    export('walker', [w], anims=False)
jobs['walker'] = walker

def props():
    lib.reset(); lib._MATS.clear()
    import props2
    out = props2.build_props()
    for k, root in out.items():
        if k.startswith('Rock'):
            continue
        j = join_children(root, k + 'Mesh')
        big = k in ('Hut', 'HutTall', 'Bunker', 'Wall', 'Tower', 'Door')
        realize(j, KINDS['*'], 3.0 if big else 1.2, 'prop_' + k, 1024 if big else 512)
    if PREVIEW:
        for i, (k, o) in enumerate(out.items()):
            o.location = ((i % 6) * 9 - 22, (i // 6) * 9, 0)
        preview('props', 4, 60, center_z=2)
        for o in out.values():
            o.location = (0, 0, 0)
    export('props', list(out.values()), anims=False)
jobs['props'] = props

os.makedirs(OUT, exist_ok=True)
for k, fn in jobs.items():
    if not only or k in only:
        fn()
