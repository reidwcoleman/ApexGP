"""every material in its own loud colour, with a legend: blender -b -P matsheet.py -- in.glb out.jpg [hide regex] [cams as in look2]"""
import bpy, sys, re, colorsys, subprocess, json, numpy as np
from mathutils import Vector
a = sys.argv[sys.argv.index('--') + 1:]; f, out = a[:2]; hide = a[2] if len(a) > 2 else ''; cams = a[3] if len(a) > 3 else '0.5,0.75,0.14,0,0,0,42;0.5,-0.75,0.14,0,0,0,42;-1,0.0,0.05,0,0,0,40;0.45,0.95,0.05,0,0.3,0,70;0.45,-0.95,0.05,0,-0.3,0,70;0.1,0.35,0.35,0,0,0,40'
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); sc = bpy.context.scene; P = []; names = {}
for m in bpy.data.materials: i = len(names); names[m.name] = i; c = colorsys.hsv_to_rgb(i * .381966 % 1, .45 + .55 * ((i * 7) % 3) / 2, .35 + .65 * ((i * 5) % 4) / 3); m.diffuse_color = (*c, 1)
for o in sc.objects:
    if o.type == 'MESH':
        ms = ','.join(s.material.name for s in o.material_slots if s.material); o.hide_render = bool(hide and re.search(hide, o.name + '|' + ms))
        if not o.hide_render: P += [o.matrix_world @ Vector(v) for v in o.bound_box]
P = np.array(P); lo, hi = P.min(0), P.max(0); mid = (lo + hi) / 2; L = max(hi - lo); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.clip_start = L / 3000; cam.data.clip_end = L * 50; sc.collection.objects.link(cam); sc.camera = cam; ax = (hi - lo)[0] > (hi - lo)[1]
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.show_cavity = True; sc.render.resolution_x, sc.render.resolution_y = 1000, 620; fs = []
for i, c in enumerate(cams.split(';')):
    v = [float(x) for x in c.split(',')]; q = lambda a: Vector(mid + (np.array([a[1], -a[0], a[2]]) if ax else np.array(a)) * L); e, t = q(v[:3]), q(v[3:6]); cam.data.lens = v[6]; cam.location = e; cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'/tmp/ms_{i}.png'; bpy.ops.render.render(write_still=True); fs.append(sc.render.filepath)
json.dump({m.name: list(m.diffuse_color)[:3] for m in bpy.data.materials}, open('/tmp/ms.json', 'w'))
subprocess.run(['python3', '-c', '''
import json,sys
from PIL import Image,ImageDraw
L=json.load(open("/tmp/ms.json")); F=sys.argv[2:]; S=Image.new("RGB",(2000,620*((len(F)+1)//2)+22*((len(L)+4)//5)),(255,255,255))
for i,f in enumerate(F): S.paste(Image.open(f).convert("RGB"),(1000*(i%2),620*(i//2)))
d=ImageDraw.Draw(S); y=620*((len(F)+1)//2); g=lambda c:int(255*(12.92*c if c<=.0031308 else 1.055*c**(1/2.4)-.055))
for i,(n,c) in enumerate(L.items()): x=400*(i%5); d.rectangle((x,y+22*(i//5),x+40,y+22*(i//5)+18),fill=tuple(map(g,c))); d.text((x+46,y+22*(i//5)+4),n[:50],fill=(0,0,0))
S.save(sys.argv[1],quality=88)''', out] + fs)
