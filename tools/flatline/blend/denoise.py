# the speckle taken out of the baked light with Blender's own denoiser: blender -b -P denoise.py -- WORK   (L0.npy, L1.npy in and out)
import bpy, sys, os, numpy as np
W = sys.argv[sys.argv.index('--') + 1]; sc = bpy.context.scene
for n in [k for k in ('L0', 'L1', 'N0') if os.path.exists(f'{W}/{k}.npy') and (k == 'N0') == ('--night' in sys.argv)]:
    a = np.load(f'{W}/{n}.npy').astype(np.float32); H, Wd = a.shape[:2]
    im = bpy.data.images.new(n, Wd, H, float_buffer=True); im.pixels.foreach_set(np.concatenate([a, np.ones((H, Wd, 1), np.float32)], -1).ravel()); im.update()
    g = bpy.data.node_groups.new('c' + n, 'CompositorNodeTree'); g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); sc.compositing_node_group = g
    i, d, o = g.nodes.new('CompositorNodeImage'), g.nodes.new('CompositorNodeDenoise'), g.nodes.new('NodeGroupOutput'); i.image = im; g.links.new(i.outputs['Image'], d.inputs['Image']); g.links.new(d.outputs[0], o.inputs[0])
    r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = Wd, H, 100; r.use_compositing = True; r.engine = 'CYCLES'; sc.cycles.samples = 1; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = f'{W}/{n}_d.exr'
    if not sc.camera: c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c
    bpy.ops.render.render(write_still=True)
    q = bpy.data.images.load(f'{W}/{n}_d.exr'); b = np.empty(H * Wd * 4, np.float32); q.pixels.foreach_get(b); b = b.reshape(H, Wd, 4)[..., :3]; print('DENOISED', n, a.mean(), b.mean(), np.abs(a - b).mean()); np.save(f'{W}/{n}.npy', b.astype(np.float16))
