"""Realism pass for IRONCLAD models: panelled + greebled hulls, weathered procedural materials
(panel lines, grime in crevices, chipped edges, scratches, dust, streaks, scorch) and a Cycles bake
of all of it into texture atlases (colour, roughness, metal, normal, emission) for the game."""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, noise

BAKED = os.path.expanduser('~/Ironclad/render/baked')

# ------------------------------------------------------------------ geometry detail

def panelize(obj, frac=0.45, depth=0.025, inset=0.04, seed=1, min_area=0.05):
    """Inset a share of faces and push them in/out: armour plates and hatches."""
    random.seed(seed)
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me)
    faces = [f for f in bm.faces if f.calc_area() > min_area and random.random() < frac]
    if faces:
        res = bmesh.ops.inset_individual(bm, faces=faces, thickness=inset, depth=0, use_even_offset=True)
        for f in faces:
            d = depth * (1 if random.random() < 0.5 else -1) * (0.5 + random.random())
            for v in f.verts:
                v.co += f.normal * d
    bm.to_mesh(me); bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(35))
    return obj

def _piece(bm, kind, size, rnd):
    """One greeble in its own frame: x along the face tangent, z along the normal."""
    s = size
    if kind == 'box':
        r = bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = s * (0.4 + rnd.random()), s * (0.3 + rnd.random() * 0.8), s * (0.08 + rnd.random() * 0.25)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=r['verts'])
        bmesh.ops.translate(bm, vec=(0, 0, sz / 2), verts=r['verts'])
        return r['verts']
    if kind == 'pipe':
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=s * 0.06, radius2=s * 0.06, depth=s * (1 + rnd.random() * 2))
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=r['verts'])
        bmesh.ops.translate(bm, vec=(0, 0, s * 0.07), verts=r['verts'])
        return r['verts']
    if kind == 'cyl':
        h = s * (0.1 + rnd.random() * 0.3)
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=s * (0.15 + rnd.random() * 0.2), radius2=s * 0.15, depth=h)
        bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=r['verts'])
        return r['verts']
    if kind == 'vent':
        out = []
        n = 3 + rnd.randint(0, 4)
        for i in range(n):
            r = bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(bm, vec=(s * 0.08, s * 0.7, s * 0.06), verts=r['verts'])
            bmesh.ops.translate(bm, vec=((i - n / 2) * s * 0.14, 0, s * 0.03), verts=r['verts'])
            out += r['verts']
        return out
    return []

def greeble(obj, density=0.3, size=0.35, seed=3, min_area=0.12, kinds=('box', 'box', 'pipe', 'cyl', 'vent'), material=None, name=None, max_items=900):
    """Scatter kit pieces over the faces of obj (in obj's local space); returns the new object."""
    rnd = random.Random(seed)
    src = obj.data
    bm = bmesh.new()
    count = 0
    for p in src.polygons:
        if count >= max_items:
            break
        if p.area < min_area or rnd.random() > density:
            continue
        n = p.normal.copy()
        vs = [src.vertices[i].co for i in p.vertices]
        t = (vs[1] - vs[0]).normalized()
        b = n.cross(t).normalized()
        M = Matrix((t, b, n)).transposed().to_4x4()
        for _ in range(1 + int(rnd.random() * min(4, p.area / (size * size) * 0.6))):
            # random point on the polygon
            a, c = rnd.random(), rnd.random()
            if a + c > 1:
                a, c = 1 - a, 1 - c
            i = rnd.randint(1, len(vs) - 2) if len(vs) > 3 else 1
            pt = vs[0] + (vs[i] - vs[0]) * a + (vs[i + 1] - vs[0]) * c
            k = rnd.choice(kinds)
            sz = size * (0.5 + rnd.random()) * min(1.0, math.sqrt(p.area) * 0.8)
            before = set(bm.verts)
            verts = _piece(bm, k, sz, rnd)
            rot = Matrix.Rotation(rnd.choice((0, math.pi / 2)), 4, 'Z')
            bmesh.ops.transform(bm, matrix=Matrix.Translation(pt) @ M @ rot, verts=verts)
            count += 1
    me = bpy.data.meshes.new((name or obj.name) + 'Greeble')
    bm.to_mesh(me); bm.free()
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(30))
    g = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(g)
    g.parent = obj.parent
    g.matrix_world = obj.matrix_world.copy()
    if material:
        me.materials.append(material)
    elif obj.data.materials:
        me.materials.append(obj.data.materials[0])
    return g

# ------------------------------------------------------------------ weathered materials

def _n(nt, t, **kw):
    n = nt.nodes.new(t)
    for k, v in kw.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n

def weather(m, kind='paint', scale=1.0, grime=0.6, wear=0.6, dust=0.35, stripe=None, scorch=None):
    """Rebuild a lib.mat material as a rich procedural surface. kind: paint, bare, armor, cloth, leather, fur, skin, rubber.
    scale: real-world size of the object (detail density), stripe: (rgb, axis, centre, width) livery band."""
    if m.get('weathered'):
        return m
    m['weathered'] = kind
    nt = m.node_tree; L = nt.links.new
    P = nt.nodes.get('Principled BSDF')
    base = tuple(P.inputs['Base Color'].default_value)[:3]
    metal = P.inputs['Metallic'].default_value
    rough = P.inputs['Roughness'].default_value
    s = 1.0 / scale
    tc = _n(nt, 'ShaderNodeTexCoord')
    obj = tc.outputs['Object']
    geo = _n(nt, 'ShaderNodeNewGeometry')
    # --- shared masks
    nz = _n(nt, 'ShaderNodeTexNoise', **{'Scale': 3.0 * s, 'Detail': 8.0, 'Roughness': 0.6}); L(obj, nz.inputs['Vector'])
    fine = _n(nt, 'ShaderNodeTexNoise', **{'Scale': 40.0 * s, 'Detail': 6.0}); L(obj, fine.inputs['Vector'])
    ao = _n(nt, 'ShaderNodeAmbientOcclusion', **{'Distance': 0.25 * scale ** 0.5}); ao.samples = 16
    inv_ao = _n(nt, 'ShaderNodeMath', operation='SUBTRACT'); inv_ao.inputs[0].default_value = 1.0; L(ao.outputs['AO'], inv_ao.inputs[1])
    gm = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(inv_ao.outputs[0], gm.inputs[0]); L(nz.outputs['Fac'], gm.inputs[1])
    gmask = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.02, 'From Max': 0.35, 'To Min': 0.0, 'To Max': grime}); L(gm.outputs[0], gmask.inputs['Value'])
    # streaks running down from crevices (stretched noise)
    smap = _n(nt, 'ShaderNodeMapping'); smap.inputs['Scale'].default_value = (9.0 * s, 9.0 * s, 0.6 * s); L(obj, smap.inputs['Vector'])
    st = _n(nt, 'ShaderNodeTexNoise', **{'Scale': 2.0, 'Detail': 4.0}); L(smap.outputs[0], st.inputs['Vector'])
    stm = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.55, 'From Max': 0.75, 'To Max': grime * (0.5 if kind in ('paint', 'bare', 'armor') else 0.1)}); L(st.outputs['Fac'], stm.inputs['Value'])
    gsum = _n(nt, 'ShaderNodeMath', operation='ADD', use_clamp=True); L(gmask.outputs[0], gsum.inputs[0]); L(stm.outputs[0], gsum.inputs[1])
    # edges: bevel normal vs true normal
    bev = _n(nt, 'ShaderNodeBevel', **{'Radius': 0.015 * scale ** 0.5}); bev.samples = 8
    dot = _n(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(bev.outputs['Normal'], dot.inputs[0]); L(geo.outputs['Normal'], dot.inputs[1])
    edge = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.985, 'From Max': 0.9, 'To Min': 0, 'To Max': 1}); L(dot.outputs['Value'], edge.inputs['Value'])
    ew = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(edge.outputs['Result'], ew.inputs[0]); L(nz.outputs['Fac'], ew.inputs[1])
    ewm = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.25, 'From Max': 0.45, 'To Max': wear}); L(ew.outputs[0], ewm.inputs['Value'])
    # scratches: thin stretched noise
    scm = _n(nt, 'ShaderNodeMapping'); scm.inputs['Scale'].default_value = (60.0 * s, 3.0 * s, 3.0 * s); scm.inputs['Rotation'].default_value = (0.3, 0.7, 0.4); L(obj, scm.inputs['Vector'])
    sc = _n(nt, 'ShaderNodeTexNoise', **{'Scale': 1.0, 'Detail': 2.0}); L(scm.outputs[0], sc.inputs['Vector'])
    scr = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.62, 'From Max': 0.66, 'To Max': wear * (0.7 if kind in ('paint', 'bare', 'armor') else 0.0)}); L(sc.outputs['Fac'], scr.inputs['Value'])
    worn = _n(nt, 'ShaderNodeMath', operation='MAXIMUM'); L(ewm.outputs[0], worn.inputs[0]); L(scr.outputs[0], worn.inputs[1])
    # dust on upward faces
    sep = _n(nt, 'ShaderNodeSeparateXYZ'); L(geo.outputs['Normal'], sep.inputs[0])
    up = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.55, 'From Max': 0.95, 'To Max': dust}); L(sep.outputs['Z'], up.inputs['Value'])
    dm = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(up.outputs['Result'], dm.inputs[0]); L(nz.outputs['Fac'], dm.inputs[1])
    # --- panels: 3D voronoi cells, lines at the cell edges, per-panel tint
    # rectilinear plating: grid lines on each axis, faded where the face is perpendicular to that axis
    gsc = _n(nt, 'ShaderNodeVectorMath', operation='MULTIPLY'); gsc.inputs[1].default_value = (1.4 * s, 0.7 * s, 1.4 * s); L(obj, gsc.inputs[0])
    gsep = _n(nt, 'ShaderNodeSeparateXYZ'); L(gsc.outputs['Vector'], gsep.inputs[0])
    nsep = _n(nt, 'ShaderNodeSeparateXYZ'); L(geo.outputs['Normal'], nsep.inputs[0])
    lines = []
    for ax in ('X', 'Y', 'Z'):
        fr = _n(nt, 'ShaderNodeMath', operation='PINGPONG'); fr.inputs[1].default_value = 0.5; L(gsep.outputs[ax], fr.inputs[0])
        ln_ = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.0, 'From Max': 0.018, 'To Min': 1.0, 'To Max': 0.0}); L(fr.outputs[0], ln_.inputs['Value'])
        na = _n(nt, 'ShaderNodeMath', operation='ABSOLUTE'); L(nsep.outputs[ax], na.inputs[0])
        nw = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.6, 'From Max': 0.9, 'To Min': 1.0, 'To Max': 0.0}); L(na.outputs[0], nw.inputs['Value'])
        lm = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(ln_.outputs['Result'], lm.inputs[0]); L(nw.outputs['Result'], lm.inputs[1])
        lines.append(lm)
    mx1 = _n(nt, 'ShaderNodeMath', operation='MAXIMUM'); L(lines[0].outputs[0], mx1.inputs[0]); L(lines[1].outputs[0], mx1.inputs[1])
    mx2 = _n(nt, 'ShaderNodeMath', operation='MAXIMUM'); L(mx1.outputs[0], mx2.inputs[0]); L(lines[2].outputs[0], mx2.inputs[1])
    line = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(mx2.outputs[0], line.inputs[0]); line.inputs[1].default_value = 1.0
    line.outputs[0].name = 'Result'
    snap = _n(nt, 'ShaderNodeVectorMath', operation='FLOOR'); L(gsc.outputs['Vector'], snap.inputs[0])
    vor2 = _n(nt, 'ShaderNodeTexWhiteNoise'); vor2.noise_dimensions = '3D'; L(snap.outputs['Vector'], vor2.inputs['Vector'])
    panel_kinds = kind in ('paint', 'bare', 'armor')
    # --- colour
    col = _n(nt, 'ShaderNodeRGB'); col.outputs[0].default_value = (*base, 1)
    c = col.outputs[0]
    if stripe:
        rgb, axis, cen, wid = stripe
        sxyz = _n(nt, 'ShaderNodeSeparateXYZ'); L(obj, sxyz.inputs[0])
        d = _n(nt, 'ShaderNodeMath', operation='SUBTRACT'); d.inputs[1].default_value = cen; L(sxyz.outputs[axis], d.inputs[0])
        a_ = _n(nt, 'ShaderNodeMath', operation='ABSOLUTE'); L(d.outputs[0], a_.inputs[0])
        band = _n(nt, 'ShaderNodeMapRange', **{'From Min': wid, 'From Max': wid * 0.92, 'To Min': 0, 'To Max': 1}); L(a_.outputs[0], band.inputs['Value'])
        bandn = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(band.outputs['Result'], bandn.inputs[0])
        fade = _n(nt, 'ShaderNodeMapRange', **{'From Min': 0.3, 'From Max': 0.6, 'To Min': 0.35, 'To Max': 1.0}); L(nz.outputs['Fac'], fade.inputs['Value']); L(fade.outputs['Result'], bandn.inputs[1])
        sm = _n(nt, 'ShaderNodeMix', data_type='RGBA'); sm.inputs['B'].default_value = (*rgb, 1)
        L(bandn.outputs[0], sm.inputs['Factor']); L(c, sm.inputs['A']); c = sm.outputs['Result']
    if panel_kinds:
        tint = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); tint.inputs['Factor'].default_value = 0.18
        L(c, tint.inputs['A']); L(vor2.outputs['Color'], tint.inputs['B'])
        # remap so tint brightens as often as it darkens
        c2 = _n(nt, 'ShaderNodeMix', data_type='RGBA'); c2.inputs['Factor'].default_value = 0.6; L(c, c2.inputs['A']); L(tint.outputs['Result'], c2.inputs['B'])
        c = c2.outputs['Result']
        ln = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); ln.inputs['B'].default_value = (0.25, 0.24, 0.22, 1)
        L(line.outputs[0], ln.inputs['Factor']); L(c, ln.inputs['A']); c = ln.outputs['Result']
    if kind == 'cloth':
        w1 = _n(nt, 'ShaderNodeTexWave', **{'Scale': 260 * s, 'Distortion': 1.0}); w1.bands_direction = 'X'; L(obj, w1.inputs['Vector'])
        w2 = _n(nt, 'ShaderNodeTexWave', **{'Scale': 260 * s, 'Distortion': 1.0}); w2.bands_direction = 'Y'; L(obj, w2.inputs['Vector'])
        weave = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(w1.outputs['Fac'], weave.inputs[0]); L(w2.outputs['Fac'], weave.inputs[1])
        cv = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); cv.inputs['Factor'].default_value = 0.25
        L(c, cv.inputs['A']); L(nz.outputs['Color'], cv.inputs['B']); c = cv.outputs['Result']
    if kind == 'fur':
        fz = _n(nt, 'ShaderNodeTexNoise', **{'Scale': 220 * s, 'Detail': 3.0}); L(obj, fz.inputs['Vector'])
        cv = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); cv.inputs['Factor'].default_value = 0.35
        L(c, cv.inputs['A']); L(fz.outputs['Color'], cv.inputs['B']); c = cv.outputs['Result']
    # grime + dust + wear
    gc = _n(nt, 'ShaderNodeMix', data_type='RGBA'); gc.inputs['B'].default_value = (0.05, 0.04, 0.03, 1); L(gsum.outputs[0], gc.inputs['Factor']); L(c, gc.inputs['A']); c = gc.outputs['Result']
    dc = _n(nt, 'ShaderNodeMix', data_type='RGBA'); dc.inputs['B'].default_value = (0.42, 0.33, 0.23, 1); L(dm.outputs[0], dc.inputs['Factor']); L(c, dc.inputs['A']); c = dc.outputs['Result']
    if scorch:
        axis, start, length = scorch
        sx2 = _n(nt, 'ShaderNodeSeparateXYZ'); L(obj, sx2.inputs[0])
        sr = _n(nt, 'ShaderNodeMapRange', **{'From Min': start, 'From Max': start + length, 'To Min': 0, 'To Max': 0.85}); L(sx2.outputs[axis], sr.inputs['Value'])
        sm2 = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(sr.outputs['Result'], sm2.inputs[0]); L(nz.outputs['Fac'], sm2.inputs[1])
        sc2 = _n(nt, 'ShaderNodeMix', data_type='RGBA'); sc2.inputs['B'].default_value = (0.02, 0.018, 0.016, 1); L(sm2.outputs[0], sc2.inputs['Factor']); L(c, sc2.inputs['A']); c = sc2.outputs['Result']
    bare_col = (0.58, 0.57, 0.55, 1) if kind in ('paint', 'armor', 'bare') else (min(1, base[0] * 1.6 + 0.08), min(1, base[1] * 1.6 + 0.07), min(1, base[2] * 1.6 + 0.06), 1)
    wc = _n(nt, 'ShaderNodeMix', data_type='RGBA'); wc.inputs['B'].default_value = bare_col; L(worn.outputs[0], wc.inputs['Factor']); L(c, wc.inputs['A']); c = wc.outputs['Result']
    # AO baked into albedo (soft)
    aoc = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); aoc.inputs['Factor'].default_value = 0.55
    L(c, aoc.inputs['A']); L(ao.outputs['Color'], aoc.inputs['B']); c = aoc.outputs['Result']
    L(c, P.inputs['Base Color'])
    # --- roughness + metal
    r = _n(nt, 'ShaderNodeMapRange', **{'To Min': max(0.05, rough - 0.12), 'To Max': min(1, rough + 0.12)}); L(fine.outputs['Fac'], r.inputs['Value'])
    rg = _n(nt, 'ShaderNodeMix', data_type='FLOAT'); rg.inputs['B'].default_value = 0.95; L(gsum.outputs[0], rg.inputs['Factor']); L(r.outputs['Result'], rg.inputs['A'])
    rw = _n(nt, 'ShaderNodeMix', data_type='FLOAT'); rw.inputs['B'].default_value = 0.32; L(worn.outputs[0], rw.inputs['Factor']); L(rg.outputs['Result'], rw.inputs['A'])
    L(rw.outputs['Result'], P.inputs['Roughness'])
    if kind in ('paint', 'armor'):
        mw = _n(nt, 'ShaderNodeMix', data_type='FLOAT'); mw.inputs['A'].default_value = metal; mw.inputs['B'].default_value = 1.0
        L(worn.outputs[0], mw.inputs['Factor']); L(mw.outputs['Result'], P.inputs['Metallic'])
    # --- normal: panel seams, fine grain, scratches, weave
    h = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); h.inputs[1].default_value = -1.0 if panel_kinds else 0.0; L(line.outputs[0], h.inputs[0])
    h2 = _n(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); L(fine.outputs['Fac'], h2.inputs[0]); h2.inputs[1].default_value = 0.25 if kind not in ('paint', 'bare') else 0.12; L(h.outputs[0], h2.inputs[2])
    hgt = h2.outputs[0]
    if kind == 'cloth':
        hw = _n(nt, 'ShaderNodeMath', operation='ADD'); L(hgt, hw.inputs[0]); L(weave.outputs[0], hw.inputs[1]); hgt = hw.outputs[0]
    if kind == 'fur':
        hw = _n(nt, 'ShaderNodeMath', operation='ADD'); L(hgt, hw.inputs[0]); L(fz.outputs['Fac'], hw.inputs[1]); hgt = hw.outputs[0]
    bump = _n(nt, 'ShaderNodeBump', **{'Strength': 0.45 if kind in ('cloth', 'fur') else 0.35, 'Distance': 0.01 * scale ** 0.5}); L(hgt, bump.inputs['Height'])
    if P.inputs['Normal'].is_linked:
        L(P.inputs['Normal'].links[0].from_socket, bump.inputs['Normal'])
    L(bump.outputs['Normal'], P.inputs['Normal'])
    return m

def weather_object(obj, kinds, scale=1.0, **kw):
    """kinds: dict material-name -> kind (or 'skip'); default 'paint'."""
    for slot in obj.material_slots:
        m = slot.material
        if not m or not m.use_nodes:
            continue
        k = kinds.get(m.name, kinds.get('*', 'paint'))
        if k == 'skip':
            continue
        weather(m, k, scale, **kw)

# ------------------------------------------------------------------ bake to textures

def _cycles(samples=24):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
        print('  bake devices:', [(d.name, d.type, d.use) for d in prefs.devices], flush=True)
    except Exception as e:
        print('  bake device setup failed', e, flush=True)
    sc.cycles.samples = samples
    sc.render.bake.margin = 3
    sc.render.bake.use_clear = True

def _img(name, size, data=False, alpha=False):
    im = bpy.data.images.get(name)
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new(name, size, size, alpha=alpha, float_buffer=False)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im

def _principled(m):
    return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)

def _output(m):
    return next((n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None) or \
        next((n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL'), None)

def bake(obj, name, size=2048, samples=None, glow_strength=6.0):
    samples = samples or int(os.environ.get('BAKE_SAMPLES', '24'))
    import time; t0 = time.time()
    """Bake every material on obj into one atlas and swap in a single textured material."""
    os.makedirs(BAKED, exist_ok=True)
    _cycles(samples)
    me = obj.data
    # UVs
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name='UVMap')
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True); bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    # tight margins: ships carry thousands of small kit islands, fixed per-island gaps would eat the atlas
    bpy.ops.uv.smart_project(angle_limit=math.radians(55), island_margin=0.0005, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    try:
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(margin=max(0.0006, 3.0 / size), rotate=True, margin_method='FRACTION', shape_method='AABB')
    except Exception as e:
        print('  uv pack failed', e, flush=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    mats = [s.material for s in obj.material_slots if s.material]
    for m in mats:
        m.use_nodes = True
    imgs = {'col': _img(name + '_col', size), 'rough': _img(name + '_rough', size, True), 'metal': _img(name + '_metal', size, True),
            'nor': _img(name + '_nor', size, True), 'emit': _img(name + '_emit', size // 2)}
    has_emit = False
    for m in mats:
        P = _principled(m)
        if P and P.inputs['Emission Strength'].default_value > 0.01 and not P.inputs['Emission Strength'].is_linked:
            has_emit = True

    def target(key):
        for m in mats:
            nt = m.node_tree
            t = nt.nodes.get('__bake') or nt.nodes.new('ShaderNodeTexImage')
            t.name = '__bake'
            t.image = imgs[key]
            # emission atlas is half size: give it its own UV-agnostic node (same UVs)
            nt.nodes.active = t

    def emit_trick(socket_name, key, fallback=None):
        saved = []
        for m in mats:
            nt = m.node_tree; P = _principled(m); O = _output(m)
            if not O:
                continue
            old = O.inputs['Surface'].links[0].from_socket if O.inputs['Surface'].is_linked else None
            E = nt.nodes.new('ShaderNodeEmission'); E.name = '__emit'
            if P is None:
                E.inputs['Color'].default_value = fallback or (0, 0, 0, 1)
            elif socket_name == 'Emission':
                s = P.inputs['Emission Strength'].default_value
                ec = P.inputs['Emission Color'].default_value
                k = min(1.0, s / glow_strength) if s > 0.01 else 0.0
                E.inputs['Color'].default_value = (ec[0] * k, ec[1] * k, ec[2] * k, 1)
            else:
                inp = P.inputs[socket_name]
                if inp.is_linked:
                    nt.links.new(inp.links[0].from_socket, E.inputs['Color'])
                else:
                    v = inp.default_value
                    E.inputs['Color'].default_value = (v, v, v, 1) if isinstance(v, float) else tuple(v)
            nt.links.new(E.outputs[0], O.inputs['Surface'])
            saved.append((m, O, old, E))
        target(key)
        bpy.ops.object.bake(type='EMIT')
        for m, O, old, E in saved:
            if old:
                m.node_tree.links.new(old, O.inputs['Surface'])
            m.node_tree.nodes.remove(E)

    emit_trick('Base Color', 'col')
    emit_trick('Metallic', 'metal')
    target('rough'); bpy.ops.object.bake(type='ROUGHNESS')
    target('nor'); bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
    if has_emit:
        emit_trick('Emission', 'emit')
    for k, im in imgs.items():
        if k == 'emit' and not has_emit:
            continue
        im.filepath_raw = os.path.join(BAKED, f'{im.name}.png')
        im.file_format = 'PNG'
        im.save()
    # one baked material
    bm = bpy.data.materials.new(name + 'Baked'); bm.use_nodes = True
    nt = bm.node_tree; P = nt.nodes['Principled BSDF']
    def tex(key, x):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = imgs[key]; t.location = (-500, x)
        return t
    nt.links.new(tex('col', 300).outputs['Color'], P.inputs['Base Color'])
    nt.links.new(tex('rough', 0).outputs['Color'], P.inputs['Roughness'])
    nt.links.new(tex('metal', -300).outputs['Color'], P.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tex('nor', -600).outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], P.inputs['Normal'])
    if has_emit:
        nt.links.new(tex('emit', -900).outputs['Color'], P.inputs['Emission Color'])
        P.inputs['Emission Strength'].default_value = glow_strength
    # keep the transparent / double-sided behaviour of cloth parts
    bm.use_backface_culling = False
    me.materials.clear()
    me.materials.append(bm)
    bpy.context.scene.render.engine = 'BLENDER_EEVEE'
    print(f'  baked {name} {size}px x{samples} in {time.time() - t0:.0f}s', flush=True)
    return bm

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o
