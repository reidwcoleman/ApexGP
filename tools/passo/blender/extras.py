"""Number plates and the cloud dome.  blender -b -P tools/passo/blender/extras.py   -> public/passo/cars/plates.webp, sky.webp"""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
import forest as F
from forest import Mesh, shoot, save, srgb, fft_noise, ss
OUT = os.path.join(F.ROOT, 'public', 'passo'); FN = '/System/Library/Fonts/Supplemental/'
def plates():
    bpy.ops.wm.read_factory_settings(use_empty=True); m = Mesh(); W = (.74, .74, .72); K = (.012, .012, .013); B = (.008, .07, .36)
    def poly(p, c, z): m.add([(a, b, z) for a, b in p], [tuple(range(len(p)))], c)
    def text(t, s, x, y, c, z=.03, sx=1.0, font='DIN Condensed Bold.ttf'):
        q = bpy.data.curves.new('t', 'FONT'); q.body = t; q.size = s; q.align_x = 'CENTER'; q.align_y = 'CENTER'; q.font = bpy.data.fonts.load(FN + font, check_existing=True); o = bpy.data.objects.new('t', q); bpy.context.scene.collection.objects.link(o); g = bpy.context.evaluated_depsgraph_get(); g.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(g), depsgraph=g); bpy.data.objects.remove(o); m.add([(x + v.co.x * sx, y + v.co.y, z) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], c)
    for i, t in enumerate(('PN 714 RA', 'BZ 208 KD', 'TN 562 FL', 'BL 930 ST', 'VR 415 GM', 'UD 677 PX', 'MI 384 NE', 'TO 159 CV')):
        x, y = (i % 2) * 4.64, (3 - i // 2) * 1.16; r = lambda a, b, c, d: [(x + a, y + b), (x + c, y + b), (x + c, y + d), (x + a, y + d)]
        poly(r(0, 0, 4.64, 1.16), K, 0); poly(r(.035, .035, 4.605, 1.125), W, .01); poly(r(.035, .035, .40, 1.125), B, .02); poly(r(4.24, .035, 4.605, 1.125), B, .02); text(t, 1.22, x + 2.32, y + .60, K, sx=1.18); text('I', .30, x + .22, y + .28, W, font='Arial Bold.ttf')
        for k in range(12): a = k * math.pi / 6; cx, cy = x + .22 + math.cos(a) * .115, y + .78 + math.sin(a) * .115; poly([(cx + math.cos(b) * .022, cy + math.sin(b) * .022) for b in (math.pi * 2 * j / 5 for j in range(5))], (.85, .6, .02), .03)
        poly([(x + 4.42 + math.cos(b) * .10, y + .78 + math.sin(b) * .10) for b in (math.pi * 2 * j / 20 for j in range(20))], (.75, .5, .02), .03)
    o = m.ob(); p = shoot([o], 1024, 512, 4.64, 2.32, 9.28, 16, ['col']); save(f'{OUT}/cars/plates.webp', srgb(p['col'][..., :3]), 90)
def sky():
    n = 1024; a = fft_noise(n, 1.75, 1, 300, 51); b = fft_noise(n, 1.5, 3, 400, 52); W, H = 2048, 512; U, V = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); th = (U - .5) * 2 * np.pi; el = V * np.pi / 2; y = np.sin(el); r = np.cos(el) / (y + .16) * .16
    def samp(t, k, ox=0.0): x, z = (np.cos(th) * r * k + ox) % 1 * n, (np.sin(th) * r * k) % 1 * n; i, j = x.astype(int), z.astype(int); f, g = x - i, z - j; A = lambda p, q: t[q % n, p % n]; return (A(i, j) * (1 - f) + A(i + 1, j) * f) * (1 - g) + (A(i, j + 1) * (1 - f) + A(i + 1, j + 1) * f) * g
    d = samp(a, .75) * .75 + samp(b, 1.6) * .35; d2 = samp(a, .75, .02) * .75 + samp(b, 1.6, .02) * .35; dens = ss(-1.9, 1.9, d); lit = np.clip(.62 + (d - d2) * .9 - .28 * dens + .12 * samp(b, 3.1), 0, 1); save(f'{OUT}/sky.webp', np.dstack([dens, lit, lit]).astype(np.float32), 90)
plates(); sky()
