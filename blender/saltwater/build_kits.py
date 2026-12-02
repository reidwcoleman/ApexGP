# Build, bake and export every Saltwater kit:
#   blender -b --python blender/saltwater/build_kits.py -- [buildings] [cars] [props] [--fast]
import sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib, buildings, cars, props
import bpy
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'saltwater', 'kits')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
which = [a for a in argv if not a.startswith('--')] or ['buildings', 'cars', 'props']
fast = '--fast' in argv
samples = 16 if fast else 64


def finish(kind, objs, ao_objs, res):
    if ao_objs:
        lib.bake_ao(ao_objs, kind, res=res, samples=samples)
        for o in ao_objs:
            lib.save_ao(o, os.path.join(OUT, 'ao'))
    lib.export_kit(objs, os.path.join(OUT, f'{kind}.swk'))


if 'buildings' in which:
    lib.reset()
    objs = [f() for f in buildings.BUILDERS.values()]
    buildings.stats(objs)
    finish('buildings', objs, objs, 1024)
if 'buildings' in which or 'lod' in which:
    # far LODs: the same buildings without the small detail, sharing the hi-res AO layout is not
    # possible (different meshes), so they get their own small AO bake
    lib.reset()
    lib.LOD = True
    objs = []
    for n, f in buildings.BUILDERS.items():
        o = f()
        o.name = n + '_lod'
        objs.append(o)
    buildings.stats(objs)
    finish('buildings_lod', objs, objs, 256)
    lib.LOD = False
if 'cars' in which:
    lib.reset()
    objs, ao = [], []
    for i, n in enumerate(cars.ALL):
        base, extra = cars.VARIANTS.get(n, (n, {}))
        b, g = cars.build_car(n, base, extra)
        w = cars.build_wheel(f'{n}_wheel', cars.CARS[base], style={'sports': 2, 'coupe': 1, 'police': 0}.get(n, i % 3))
        objs += [b] + ([g] if g else []) + [w]
        ao.append(b)
    # far versions: no cabin, trim or tread, the body without the smoothing pass (no AO of their own)
    lib.LOD = True
    for i, n in enumerate(cars.ALL):
        base, extra = cars.VARIANTS.get(n, (n, {}))
        b, g = cars.build_car(n + '_lod', base, extra)
        w = cars.build_wheel(f'{n}_wheel_lod', cars.CARS[base], style={'sports': 2, 'coupe': 1, 'police': 0}.get(n, i % 3))
        objs += [b] + ([g] if g else []) + [w]
    lib.LOD = False
    # supercars: their own builder (supercar.py), the same object naming
    import supercar
    for n in supercar.ALL:
        b, g = supercar.build_super(n, n)
        w = supercar.build_wheel(f'{n}_wheel', n)
        objs += [b] + ([g] if g else []) + [w]
        ao.append(b)
    lib.LOD = True
    for n in supercar.ALL:
        b, g = supercar.build_super(n + '_lod', n)
        w = supercar.build_wheel(f'{n}_wheel_lod', n)
        objs += [b] + ([g] if g else []) + [w]
    lib.LOD = False
    finish('cars', objs, ao, 512)
if 'props' in which:
    lib.reset()
    objs = [f() for f in props.BUILDERS.values()]
    lib.LOD = True
    for n in ('palm_royal', 'palm_coco', 'palm_coco2', 'palm_sabal', 'shrub', 'seagrape'):
        o = props.BUILDERS[n]()
        o.name = n + '_lod'
        objs.append(o)
    lib.LOD = False
    big = [o for o in objs if o.name in ('busstop', 'lifeguard', 'signal', 'streetlight', 'bench')]
    finish('props', objs, big, 256)
print('DONE')
