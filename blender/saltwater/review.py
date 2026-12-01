# Render every building alone (EEVEE) into renders/review_<name>.png for a quick look.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib, buildings
import bpy
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
names = [a for a in argv if not a.startswith('--')] or list(buildings.BUILDERS)
eng = 'CYCLES' if '--cycles' in argv else 'BLENDER_EEVEE'
for n in names:
    lib.reset()
    o = buildings.BUILDERS[n]()
    buildings.stats([o])
    bb = [o.matrix_world @ lib.V(c) for c in o.bound_box]
    lo = lib.V((min(p.x for p in bb), min(p.y for p in bb), min(p.z for p in bb)))
    hi = lib.V((max(p.x for p in bb), max(p.y for p in bb), max(p.z for p in bb)))
    c = (lo + hi) / 2
    size = max(hi.x - lo.x, hi.z - lo.z, (hi.y - lo.y))
    lib.preview(os.path.join(lib.SRC, 'renders', f'review_{n}.png'), c, size * 1.25 + 8, yaw=0.5, pitch=0.15, lens=30, res=(960, 640), samples=48, engine=eng)
