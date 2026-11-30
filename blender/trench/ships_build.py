"""Build + weather + bake + export the IRONCLAD spacecraft.
blender -b --factory-startup --python blender/ironclad/ships_build.py -- [kestrel lancer requiem sentinel] [--preview] [--nobake]"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import lib, realism as RZ, kit, ships as SH
from mathutils import Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.environ.get('SHIPS_OUT') or os.path.join(ROOT, 'public', 'ironclad', 'models')
PREV = os.path.expanduser('~/Ironclad/render/preview')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = '--preview' in argv
BAKE = '--nobake' not in argv
DRACO = '--nodraco' not in argv
only = [a for a in argv if not a.startswith('--')]

def export(name, root):
    bpy.ops.object.select_all(action='DESELECT')
    def rec(o):
        o.select_set(True)
        for c in o.children: rec(c)
    rec(root)
    p = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_animations=False, export_apply=False,
                              export_image_format='WEBP', export_image_quality=86, export_draco_mesh_compression_enable=DRACO, export_draco_mesh_compression_level=6,
                              export_draco_position_quantization=16, export_draco_normal_quantization=12, export_draco_texcoord_quantization=14, export_cameras=False, export_lights=False)
    print('EXPORTED', p, os.path.getsize(p) // 1024, 'KB', flush=True)

def preview(name, target, dist, views=((-35, 12), (145, 18))):
    """space-lit turntable stills: hard sun, cool rim, faint planet fill, dark sky."""
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.eevee.taa_render_samples = 32
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.012, 0.014, 0.02, 1); bg.inputs[1].default_value = 1.0
    sun = bpy.data.objects.new('S', bpy.data.lights.new('S', 'SUN')); lib.link(sun); sun.data.energy = 5; sun.rotation_euler = (math.radians(55), math.radians(10), math.radians(40))
    rim = bpy.data.objects.new('Rim', bpy.data.lights.new('Rim', 'SUN')); lib.link(rim); rim.data.energy = 2.0; rim.data.color = (0.55, 0.7, 1.0); rim.rotation_euler = (math.radians(-60), 0, math.radians(200))
    fill = bpy.data.objects.new('Fill', bpy.data.lights.new('Fill', 'SUN')); lib.link(fill); fill.data.energy = 0.6; fill.data.color = (1.0, 0.7, 0.5); fill.rotation_euler = (math.radians(180), 0, 0)
    cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); lib.link(cam); cam.data.lens = 40; sc.camera = cam
    os.makedirs(PREV, exist_ok=True)
    t = Vector(target)
    for i, (az, el) in enumerate(views):
        a, e = math.radians(az), math.radians(el)
        cam.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
        cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(PREV, f'{name}_{i}.jpg'); sc.render.image_settings.file_format = 'JPEG'
        bpy.ops.render.render(write_still=True)

def reset():
    lib.reset(); lib._MATS.clear()

def kestrel():
    reset()
    root, body, glows, ramp, gear = SH.build_kestrel('Ship')
    SH.finish(root, body, 'Ship', 4096, stripe=None, scorch=(1, 8.5, 2.5), scale=5.0, bake=BAKE)
    for o, n in ((gear, 'ShipGear'), (ramp, 'ShipRamp')):
        SH_weather(o, 2.0)
        if BAKE: RZ.bake(o, n, 512)
    if PREVIEW: preview('kestrel', (0, -1, 3), 32)
    export('ship', root)

def SH_weather(o, scale):
    for slot in o.material_slots:
        m = slot.material
        if m and not any(k in m.name for k in SH.KIND_SKIP):
            RZ.weather(m, 'bare' if any(k in m.name for k in SH.KIND_BARE) else 'paint', scale=scale)

def lancer():
    reset()
    root, body = SH.build_lancer('Lancer')
    SH.finish(root, body, 'Lancer', 2048, scorch=(1, 3.0, 1.2), scale=2.5, bake=BAKE)
    if PREVIEW: preview('lancer', (0, -0.5, 0), 15)
    export('lancer', root)

def wren():
    reset()
    root, body = SH.build_wren('Wren')
    SH.finish(root, body, 'Wren', 2048, scorch=(1, 3.6, 1.2), scale=2.5, bake=BAKE)
    if PREVIEW: preview('wren', (0, -0.5, 0), 15)
    export('wren', root)

def requiem():
    reset()
    root, body, glows, projs = SH.build_requiem('Requiem')
    SH.finish(root, body, 'Requiem', 4096, scorch=(1, 22.0, 5.0), scale=10.0, bake=BAKE)
    if PREVIEW: preview('requiem', (0, -2, 1), 85, views=((-50, 18), (130, 22)))
    export('requiem', root)

def speeder():
    reset()
    root, body = SH.build_speeder('Speeder')
    SH.finish(root, body, 'Speeder', 1024, scorch=(1, 1.2, 0.5), scale=1.2, bake=BAKE, nav=False)
    if PREVIEW: preview('speeder', (0, -0.6, 0.7), 7)
    export('speeder', root)

def sentinel():
    reset()
    root, body, glows = SH.build_sentinel('Sentinel')
    SH.finish(root, body, 'Sentinel', 2048, scale=8.0, bake=BAKE)
    if PREVIEW: preview('sentinel', (0, 0, 0.5), 38)
    export('sentinel', root)

jobs = {'kestrel': kestrel, 'lancer': lancer, 'wren': wren, 'requiem': requiem, 'sentinel': sentinel, 'speeder': speeder}
for k, fn in jobs.items():
    if not only or k in only:
        print('BUILD', k, flush=True); fn()
