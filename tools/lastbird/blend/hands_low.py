# The gloves with a fifth of the corners, for a small computer: blender -b -P tools/lastbird/blend/hands_low.py
import bpy, json, gzip, numpy as np
D = 'public/lastbird/'; J = json.load(open(D + 'arms.json')); B = gzip.open(D + 'arms.binz').read(); out, meta = bytearray(), {}
for k in ('hand_r', 'hand_l'):
    q = J[k]; n = q['n']; lo, hi = np.array(q['lo']), np.array(q['hi']); g = lambda a, t, w: np.frombuffer(B, t, n * w, q[a]).reshape(-1, w)
    p = lo + g('p', '<u2', 4)[:, :3] / 65535 * (hi - lo); c = g('c', 'u1', 4); r = g('r', 'u1', 4); i = np.frombuffer(B, '<u4' if q['wide'] else '<u2', q['i'], q['idx']).reshape(-1, 3)
    u, inv = np.unique(np.round(p, 5), axis=0, return_inverse=True); inv = inv.ravel(); first = np.zeros(len(u), int); first[inv] = np.arange(n); t = inv[i]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    me = bpy.data.meshes.new(k); me.from_pydata(u.tolist(), [], t.tolist()); ob = bpy.data.objects.new(k, me); bpy.context.scene.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = .2; d = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(d).to_mesh(); e.calc_loop_triangles(); e.shade_smooth()
    P = np.array([v.co for v in e.vertices]); N = np.array([v.normal for v in e.vertices]); T = np.array([x.vertices for x in e.loop_triangles], np.uint16); near = np.concatenate([((u[None] - P[a:a + 400, None]) ** 2).sum(-1).argmin(1) for a in range(0, len(P), 400)]); near = first[near]
    lo, hi = P.min(0), P.max(0); w = len(P); x = {'n': w, 'i': T.size, 'wide': False, 'lo': lo.tolist(), 'hi': hi.tolist()}
    for a, v in (('p', np.pad(np.round((P - lo) / (hi - lo) * 65535), ((0, 0), (0, 1))).astype('<u2')), ('nor', np.pad(np.round(N * 127), ((0, 0), (0, 1))).astype('i1')), ('c', c[near]), ('r', r[near]), ('idx', T)):
        while len(out) % 4: out.append(0)
        x[a] = len(out); out.extend(v.tobytes())
    meta[k] = x; print('HANDS', k, T.shape[0], 'tris')
gzip.GzipFile(D + 'arms_hands.binz', 'wb', 9, mtime=0).write(out); json.dump(meta, open(D + 'arms_hands.json', 'w'), separators=(',', ':'))
