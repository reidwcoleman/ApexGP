# What is carried and picked up: the blade, the launcher and its rocket, a bouncer's shield, the hook, and the power-ups' shapes.
#   blender -b -P tools/flatline/blend/extra.py      out: public/flatline/extra.binz + .json (no light picture to match: make it as often as you like)
import os, sys
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'arena.py')).read()
cut = lambda a, b: src[src.index(a):src.index(b)]
import bpy, bmesh, json, math, gzip, random
import numpy as np
from mathutils import Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; OUT = 'public/flatline'; PX = 1
exec(cut('class Kit:', 'LAMPS = []')); exec(cut('PARTS = {}', 'def bottle(k):')); exec(cut('def grab(o, lm):', "tris = 0\n").replace("META = {'parts': {}, 'px': PX}", "META = {'parts': {}}"))
WARM, RED, AMBER, AQUA = (1, .55, .24), (1, .03, .05), (1, .42, .1), (.05, .75, .85)
GLOW = {}; COL = {}   # (every stuff is only a name here: look.ts knows what it looks like)
def finish(name, bm):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38)); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o

def katana():
    """held upright: the guard at the origin's height + .15, its edge to +z"""
    n = 26; L = .78
    def at(t): return Vector((0, .17 + L * t, -.055 * t * t))
    def blade(m, z0, z1, w, tip=True):
        bm = bmesh.new(); R = []
        for i in range(n):
            t = i / (n - 1); p = at(t); k = 1 if t < .93 else max(.02, 1 - ((t - .93) / .07) ** 1.6); e0, e1 = z0, z0 + (z1 - z0) * k
            R.append([bm.verts.new((x * w, p.y, p.z + z)) for x, z in ((0, e1), (.5, e0 + (e1 - e0) * .55), (.5, e0), (-.5, e0), (-.5, e0 + (e1 - e0) * .55))])
        for a, b in zip(R, R[1:]):
            for j in range(5): bm.faces.new((a[j], a[(j + 1) % 5], b[(j + 1) % 5], b[j]))
        bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put(m, bm)
    blade('mirror', -.014, .017, .0075); blade('neonred', -.0168, -.0135, .0045)
    cyl('brass', 0, .152, 0, .041, .009, n=32, bev=.003); cyl('brass', 0, .16, 0, .019, .022, n=18); cyl('dark', 0, -.13, 0, .0165, .282, n=16)
    for i in range(12):
        y = -.115 + i * .0215
        for s in (-1, 1): tube('leather', [(s * 0.0155 * math.cos(a), y + s * .5 * (a / math.pi - .5) * .021, .0155 * math.sin(a) * 1.05) for a in (j / 8 * math.tau for j in range(9))], .0036, 5)
    cyl('brass', 0, -.142, 0, .0185, .018, n=18)
def rocket():
    """along +z, the grip at the origin"""
    cyl('paint', 0, .07, -.42, .062, .74, 'z', 32); cyl('cream', 0, .07, .32, .062, .1, 'z', 32); cyl('paint', 0, .07, .42, .064, .12, 'z', 32, .092); cyl('dark', 0, .07, .535, .079, .006, 'z', 32, bev=0); cyl('dark', 0, .07, -.47, .058, .06, 'z', 28)
    for z in (-.36, -.12, .12, .3): cyl('brass', 0, .07, z, .0665, .016, 'z', 32)
    for i in range(3): cyl('cream', 0, .07, -.3 + i * .16, .0628, .03, 'z', 32, bev=0)
    box('dark', 0, -.09, -.005, .032, .1, .046, .01); box('dark', 0, -.02, .03, .026, .03, .12, .008); tube('steel', [(0, -.012, .035), (0, -.045, .04), (0, -.05, .075), (0, -.012, .09)], .0045, 6); cyl('dark', 0, -.07, .24, .019, .085, n=16); box('dark', 0, .125, .02, .02, .04, .1, .005); box('glow', 0, .168, .055, .008, .006, .008, 0)
    for x in (-.018, .018): box('dark', x, .16, .06, .004, .03, .02, .002)
    box('dark', 0, .186, .06, .04, .004, .02, .002); soft('dark', 0, -.03, -.36, .05, .1, .1, .02, .004)
def shell():
    cyl('paint', 0, 0, -.12, .034, .2, 'z', 20); cyl('cream', 0, 0, .08, .034, .09, 'z', 20, .004); cyl('brass', 0, 0, -.135, .02, .03, 'z', 14, .03)
    for i in range(4): a = i / 4 * math.tau; bm = bmesh.new(); f = [bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)) for r, z in ((.03, -.03), (.075, -.12), (.075, -.15), (.03, -.13))]; bm.faces.new(f); bm.faces.new([bm.verts.new(v.co) for v in reversed(f)]); put('cream', bm)
def shield():
    """facing +z, its middle at the origin"""
    w, h, r = .66, 1.24, .62
    def sheet(m, x0, x1, y0, y1, z, n=14, th=.012):
        bm = bmesh.new(); R = []
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n; c = math.sqrt(max(0, 1 - (x / r) ** 2)) * r - r; R.append([bm.verts.new((x, y, c + z + d)) for y, d in ((y0, 0), (y1, 0), (y1, th), (y0, th))])
        for a, b in zip(R, R[1:]):
            for j in range(4): bm.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
        bm.faces.new(R[0][::-1]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); put(m, bm)
    sheet('dark', -w / 2, w / 2, -h / 2, .24, 0); sheet('dark', -w / 2, w / 2, .47, h / 2, 0); sheet('dark', -w / 2, -.23, .24, .47, 0, 3); sheet('dark', .23, w / 2, .24, .47, 0, 3); sheet('canopy', -.23, .23, .24, .47, .002, 10, .006)
    for y in (-h / 2, h / 2 - .02): sheet('steel', -w / 2, w / 2, y, y + .02, -.004, 14, .02)
    for y, t in ((-.02, 'NOT'), (-.22, 'TONIGHT')): text('cream', t, .17 if len(t) < 5 else .145, .004, '/System/Library/Fonts/Supplemental/Impact.ttf', 0, y, .014)
    tube('dark', [(-.1, .05, -.02), (-.1, .05, -.09), (.1, .05, -.09), (.1, .05, -.02)], .012)
def hook():
    cyl('steel', 0, 0, -.05, .012, .1, 'z', 12); cyl('brass', 0, 0, -.06, .018, .022, 'z', 14)
    for i in range(3): a = i / 3 * math.tau; tube('steel', [(math.cos(a) * q, math.sin(a) * q, z) for q, z in ((.004, .045), (.03, .07), (.055, .05), (.066, .01))], .007, 7)
def slab_of(m, pts, d, bev=.03):
    bm = bmesh.new(); a = [bm.verts.new((x, y, -d / 2)) for x, y in pts]; f = bm.faces.new(a); e = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, d), verts=[v for v in e['geom'] if isinstance(v, bmesh.types.BMVert)]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6], offset=bev, segments=3, profile=.6, affect='EDGES', clamp_overlap=True); put(m, bm)
def bigbeat(): slab_of('boost', [(.0165 * 16 * math.sin(t) ** 3 * 1.0, .0165 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + .03) for t in (i / 40 * math.tau for i in range(40))], .13, .03)
def livewire(): slab_of('boost', [(.05, .32), (-.17, -.04), (-.02, -.04), (-.08, -.33), (.18, .07), (.02, .07), (.16, .32)], .1, .02)
def overdose(): cyl('boost', 0, -.02, 0, .1, .2, n=28); ball('boost', 0, .18, 0, .1, n=28); cyl('cream', 0, -.2, 0, .1, .18, n=28, bev=0); ball('cream', 0, -.2, 0, .1, n=28)
def clear(): t = .1; l = .27; slab_of('boost', [(-t, l), (t, l), (t, t), (l, t), (l, -t), (t, -t), (t, -l), (-t, -l), (-t, -t), (-l, -t), (-l, t), (-t, t)], .13, .03)
for n, f in (('katana', katana), ('rocket', rocket), ('shell', shell), ('shield', shield), ('hook', hook), ('bigbeat', bigbeat), ('livewire', livewire), ('overdose', overdose), ('clear', clear)): part(n, f)
t = 0
for name, k in PARTS.items():
    for m, b in k.bm.items(): o = finish(m, b); g = grab(o, False); t += len(g[3]) // 3; pack(f'{name}/{m}', *g); bpy.data.objects.remove(o)
with gzip.GzipFile(f'{OUT}/extra.binz', 'wb', 9, mtime=0) as f: f.write(BIN)
json.dump(META, open(f'{OUT}/extra.json', 'w'), separators=(',', ':')); print('PACKED extra', len(META['parts']), 'parts', t, 'tris', os.path.getsize(f'{OUT}/extra.binz') // 1024, 'KB')
