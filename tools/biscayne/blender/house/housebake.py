"""Light that stays: Cycles counts for every corner. Eight numbers, 0..1, stored as square roots:
 0 sky: share of an open sky's light (outside: with what the ground throws back, 1 = nothing in the way; in the room: light of the windows after all its bounces, x ROOMGAIN)
 1..4 light of the sun after its first bounce, at 8, 11, 14 and 17 o'clock (room only)   5 ceiling bulb   6 lamp at the bed   7 television"""
from base import *
FL = L['floor']; SUN = [(8, (1, .30, .10)), (11, (.35, 1, .55)), (14, (-.50, 1, .50)), (17, (-1, .32, .10))]; GAIN = dict(sky=12., sun=90., lamp=1.)
yaw = L['yaw']; loc = lambda d: V(d[0] * math.cos(yaw) - d[2] * math.sin(yaw), d[1], d[0] * math.sin(yaw) + d[2] * math.cos(yaw))      # world -> the house's axes
bl = lambda p: (p[0], -p[2], p[1])
LAMPS = {8: ((1.95, FL + 2.0, 1.86), .03), 5: ((.42, FL + 2.30, 1.20), .035), 6: ((-1.35, FL + 1.10, 3.85), .03), 7: ((-2.28, FL + .82, -3.68), .16)}
def nudge(d):
    """light is counted a little way in from every corner: a corner where one timber is let into another lies inside it, and would be black"""
    P, F = d['p'], d['f']; c = P[F].mean(1); a = np.zeros_like(P); n = np.zeros(len(P))
    for i in range(3): np.add.at(a, F[:, i], c); np.add.at(n, F[:, i], 1)
    to = np.where(n[:, None] > 0, a / np.maximum(n, 1)[:, None], P) - P; l = np.linalg.norm(to, axis=1); return P + to * (np.minimum(.05, .3 * l) / np.maximum(l, 1e-9))[:, None]
def run(parts, sp):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.samples = max(sp, 1); c.use_denoising = False; c.max_bounces = 8; c.diffuse_bounces = 7; c.transparent_max_bounces = 12; c.sample_clamp_indirect = 4
    try: P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'METAL'; P.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in P.devices]; c.device = 'GPU'
    except Exception as e: print('no metal', e)
    mt = bpy.data.materials.new('w'); mt.use_nodes = True; n = mt.node_tree; b = n.nodes['Principled BSDF']; a = n.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'alb'; n.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; mt.use_backface_culling = False
    ob = {}; leave = {'far', 'porch1', 'glass', 'door_glass', 'door_mesh', 'fence', 'decal', 'letters'}
    for k, d in parts.items():
        d['light'] = np.ones((len(d['p']), 8)) * [[.7] + [0] * 7]
        if k == 'decal':          # (flat marks lie on one another: baked they would shade each other black. Open sky, less under the house)
            P = d['p']; u = (np.abs(P[:, 0] - .1) < 3.4) & (P[:, 2] > -6.4) & (P[:, 2] < 4.3); d['light'][:, 0] = np.where(u, .42, .95)
        if k in leave: continue
        e = dict(d); e['p'] = nudge(d) + np.array(d['at']); o = to_blender(k, e); o.data.materials.append(mt); ob[k] = o
    if not sp: return
    gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.46, .42, .34, 1); gm.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, -.02)); gr = bpy.context.object; gr.data.materials.append(gm)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1)
    def bake(names, i, scale, passes, div=False, add=False):
        bpy.ops.object.select_all(action='DESELECT'); 
        for k in names: ob[k].select_set(True); bpy.context.view_layer.objects.active = ob[k]
        t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter=passes, target='VERTEX_COLORS')
        for k in names:
            a = ob[k].data.color_attributes['bake']; v = np.empty(len(a.data) * 4); a.data.foreach_get('color', v); v = v.reshape(-1, 4)[:, :3].mean(1) * scale
            if div: ny = parts[k]['n'][:, 1]; v = v / ((1 + ny) / 2 + .44 * (1 - ny) / 2); v = np.clip(v, 0, None) ** .84      # (an eye under a porch at noon sees more than the sum says)
            parts[k]['light'][:, i] = v if not add else parts[k]['light'][:, i] + v
        print(i, names[:3], '%.1f s' % (time.time() - t), 'mean %.3f most %.3f' % (np.mean(np.concatenate([parts[k]['light'][:, i] for k in names])), np.percentile(np.concatenate([parts[k]['light'][:, i] for k in names]), 99)), flush=True)
    import time; rooms = [k for k in ob if parts[k]['room']]; outs = [k for k in ob if not parts[k]['room']]
    leaves = ['fridge_door', 'wardrobe_l', 'wardrobe_r']
    def both(i, *a, **k):
        """the cupboards' insides with their doors off, then the doors in their places"""
        for n in leaves: ob[n].hide_render = True
        bake([n for n in rooms if n not in leaves], i, *a, **k)
        for n in leaves: ob[n].hide_render = False
        bake(leaves, i, *a, **k); lo = .45 * parts['room']['light'][:, i].mean()
        for n in leaves: parts[n]['light'][:, i] = np.maximum(parts[n]['light'][:, i], lo)      # (their insides are only seen when they stand open)
    # outside: the bath door ajar etc. do not matter; pelicans and laundry shade the ground too little to count
    bg.inputs[1].default_value = 1; bake(outs, 0, 1., {'DIRECT', 'INDIRECT'}, True)
    # the room: the screen door lets light through, the wooden door stands open an hour a day: baked shut, with the bath door open
    ob['door_screen'].hide_render = True; c.samples = sp * 2; both(0, GAIN['sky'], {'DIRECT', 'INDIRECT'}); bg.inputs[1].default_value = 0
    sd = bpy.data.lights.new('sun', 'SUN'); so = bpy.data.objects.new('sun', sd); bpy.context.collection.objects.link(so); sd.angle = .02; sd.energy = 1
    from mathutils import Vector
    for i, (h, d) in enumerate(SUN): d = unit(loc(V(*d))); so.rotation_mode = 'QUATERNION'; so.rotation_quaternion = Vector(bl(d)).to_track_quat('Z', 'Y'); both(1 + i, GAIN['sun'], {'INDIRECT'})
    sd.energy = 0; so.hide_render = True
    for i, (p, r) in LAMPS.items():
        if i == 7: l = bpy.data.lights.new('l', 'AREA'); l.size = .42; l.size_y = .32; l.shape = 'RECTANGLE'; l.energy = 4 * math.pi
        else: l = bpy.data.lights.new('l', 'POINT'); l.shadow_soft_size = r; l.energy = 4 * math.pi ** 2 * (.4 if i == 8 else 1.)      # (the bath's bulb is weak: in that white box it glared)
        o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = bl(p)
        if i == 7: o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(bl((0, 0, -1))).to_track_quat('Z', 'Y')      # (an area lamp shines along its -z)
        both(5 if i == 8 else i, GAIN['lamp'], {'DIRECT', 'INDIRECT'}, add=i == 5); bpy.data.objects.remove(o)
    for k, d in parts.items():
        if k not in leave and k != 'probes': smooth(d, {'room': 7, 'stuff': 3, 'curtain': 4}.get(k, 2)); cloth(d) if k == 'stuff' else None
def smooth(d, n):
    """what chance has left: every corner takes the mean of its neighbours on the same face, n times"""
    k = np.round(np.c_[d['p'] * 1000, d['n'] * 3]).astype(int); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.ravel(); m = inv.max() + 1; f = inv[d['f']]; e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; e = np.r_[e, e[:, ::-1]]; c = np.bincount(inv, minlength=m); q = np.bincount(e[:, 0], minlength=m); l = np.stack([np.bincount(inv, d['light'][:, i], m) / c for i in range(8)], 1)
    for _ in range(n): l = l * .4 + .6 * np.where(q[:, None] > 0, np.stack([np.bincount(e[:, 0], l[e[:, 1], i], m) for i in range(8)], 1) / np.maximum(q, 1)[:, None], l)
    d['light'] = l[inv]
def cloth(d, n=3):
    """the sheet: smoothed over its neighbours whichever way its creases face, or its light lies on it in grey clouds"""
    at = np.abs(d['par'][:, 2] - .001) < 1e-4
    if not at.any(): return
    k = np.round(d['p'] * 1000).astype(int); _, inv = np.unique(k[at], axis=0, return_inverse=True); inv = inv.ravel(); m = inv.max() + 1; to = np.full(len(at), -1); to[at] = inv
    f = to[d['f']]; f = f[(f >= 0).all(1)]; e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; e = np.r_[e, e[:, ::-1]]; c = np.bincount(inv, minlength=m); q = np.bincount(e[:, 0], minlength=m)
    l = np.stack([np.bincount(inv, d['light'][at][:, i], m) for i in range(d['light'].shape[1])], 1) / c[:, None]
    for _ in range(n): l = l * .4 + .6 * np.where(q[:, None] > 0, np.stack([np.bincount(e[:, 0], l[e[:, 1], i], m) for i in range(l.shape[1])], 1) / np.maximum(q, 1)[:, None], l)
    d['light'][at] = l[inv]
def means(parts):
    """how light the air of the room is: for people who stand in it"""
    d = parts['room']; m = (np.abs(d['p'][:, 0]) < 3) & (d['p'][:, 1] < 5.3); return [float(v) for v in d['light'][m].mean(0)]
import time
