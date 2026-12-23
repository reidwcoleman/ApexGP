"""The people at the fences: Microsoft Rocketbox avatars (MIT) thinned out in Blender, with loops of their own cheering, clapping and
filming as bone matrices.   blender -b -P blender/venice/people.py  -> public/venice/people.binz, people.json, t/people/*.webp"""
import bpy, bmesh, os, json, struct, gzip, math, sys
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); RB = ROOT + '/public/models/rocketbox/'; sys.path.insert(0, ROOT + '/assets-src/venice/blpy'); import cv2
WHO = [('Male_Adult_08', 'cheer3', .4), ('Female_Adult_01', 'cheer4', 1.), ('Male_Adult_10', 'clap', 1.2), ('Female_Adult_03', 'clap', 1.5), ('Male_Adult_05', 'cheer5', 1.), ('Female_Adult_17', 'cheer3', .2), ('Male_Adult_16', 'photo', 2.5), ('Business_Male_05', 'cheer4', 2.), ('Female_Adult_08', 'wave', .8), ('Male_Adult_12', 'cheer', 2.), ('Female_Adult_05', 'cheer5', 2.), ('Male_Adult_02', 'wave', .1)]
FR, SEC = 24, 2.6; COMP = {5126: ('<f4', 4), 5123: ('<u2', 2), 5121: ('u1', 1), 5122: ('<i2', 2), 5120: ('i1', 1), 5125: ('<u4', 4)}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
def glb(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); return j, b[20 + n + 8:]
def acc(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t, s = COMP[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or s * c; raw = np.frombuffer(B, np.uint8, st * (a['count'] - 1) + s * c, o); ix = np.arange(a['count'])[:, None] * st + np.arange(s * c); d = raw[ix].copy().view(t).reshape(a['count'], c).astype(np.float64); return d / {'<i2': 32767, 'i1': 127, '<u2': 65535, 'u1': 255}[t] if a.get('normalized') else d
def anims(g):
    b = open(RB + f'anims_{g}.bin', 'rb').read(); jl = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + jl]); o = 8 + jl; nt, nq, npp = struct.unpack('<III', b[o:o + 12]); o += 12; T = np.frombuffer(b, '<u2', nt, o); o += nt * 2; Q = np.frombuffer(b, '<i2', nq, o); o += nq * 2; return h, T, Q, np.frombuffer(b[o:o + npp * 4], '<f4')
def qm(q): x, y, z, w = q / np.linalg.norm(q); return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
AN = {g: anims(g) for g in 'mf'}; out, info, bones, at = [], [], [], 0; os.makedirs(ROOT + '/public/venice/t/people', exist_ok=True)
for name, clip, t0 in WHO:
    j, B = glb(RB + name + '.glb'); g = 'f' if 'Female' in name else 'm'; h, T, Q, PP = AN[g]; nodes = j['nodes']; sk = j['skins'][0]; jn = sk['joints']; IB = acc(j, B, sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); par = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; pr = j['meshes'][0]['primitives'][0]; at_ = pr['attributes']; P, N, UV, JT, WT = (acc(j, B, at_[k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')); I = acc(j, B, pr['indices']).astype(int).ravel()
    mn = next((n for n in nodes if 'mesh' in n), {}); sc_ = np.array(mn.get('scale', [1, 1, 1])); tr = np.array(mn.get('translation', [0, 0, 0])); 
    c = next(c for c in h['clips'] if c['name'] == clip); trk = {h['bones'][b]: (T[to:to + n] / 1000, Q[qo:qo + n * 4].reshape(-1, 4) / 32767) for b, n, to, qo in c['tracks']}
    def pose(t):
        W = {}
        def world(i):
            if i in W: return W[i]
            n = nodes[i]; M = np.eye(4); q = np.array(n.get('rotation', [0, 0, 0, 1.]))
            if n.get('name') in trk: tt, qq = trk[n['name']]; k = min(max(np.searchsorted(tt, t) - 1, 0), max(len(tt) - 2, 0)); a = qq[k]; b = qq[min(k + 1, len(qq) - 1)]; b = b if a @ b > 0 else -b; u = np.clip((t - tt[k]) / max(tt[min(k + 1, len(tt) - 1)] - tt[k], 1e-6), 0, 1); q = a * (1 - u) + b * u
            M[:3, :3] = qm(q); M[:3, 3] = n.get('translation', [0, 0, 0]); W[i] = world(par[i]) @ M if i in par else M; return W[i]
        return np.array([world(i) @ IB[k] for k, i in enumerate(jn)])
    F = [pose(min(c['duration'] - .01, t0 + SEC * f / FR)) for f in range(FR + 6)]
    for f in range(FR):      # the end runs into the beginning
        M = F[f] if f >= 6 else F[f] * (f / 6) + F[FR + f] * (1 - f / 6) if FR + f < len(F) else F[f]; bones.append(M[:, :3, :].reshape(-1, 4))
    # thinned, keeping its picture and its joints
    me = bpy.data.meshes.new(name); V = P * sc_ + tr if P.max() < 1.01 and sc_[0] != 1 else P; me.from_pydata(V.tolist(), [], I.reshape(-1, 3).tolist()); uvl = me.uv_layers.new(); uvl.data.foreach_set('uv', UV[[l.vertex_index for l in me.loops]].ravel()); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); md = o.modifiers.new('d', 'DECIMATE'); md.ratio = .42; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); L = np.array([t.loops[:] for t in e.loop_triangles]).ravel(); lv = np.array([l.vertex_index for l in e.loops]); vv = np.array([v.co[:] for v in e.vertices]); uu = np.array([u.uv[:] for u in e.uv_layers[0].data])
    from mathutils.kdtree import KDTree
    kd = KDTree(len(V)); [kd.insert(v, i) for i, v in enumerate(V)]; kd.balance(); near = np.array([kd.find(v)[1] for v in vv]); key = np.round(np.c_[lv[L], uu[L] * 4096]).astype(int); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = lv[L][fi]; src = near[vi]
    rec = np.zeros(len(vi), dtype=[('p', '<f4', 3), ('n', 'i1', 4), ('u', '<f2', 2), ('j', 'u1', 4), ('w', 'u1', 4)]); rec['p'] = vv[vi]; rec['n'][:, :3] = np.round(N[src] * 127); rec['u'] = uu[L][fi]; rec['j'] = JT[src]; w = WT[src]; w = w / w.sum(1, keepdims=True); rec['w'] = np.round(w * 255); b = rec.tobytes() + inv.ravel().astype('<u2').tobytes(); b += b'\0' * (-len(b) % 4); info.append(dict(n=len(vi), i=len(inv), at=at)); at += len(b); out.append(b); print('WHO', name, len(vi), len(inv) // 3, V.max(0).round(2))
    im = cv2.imread(RB + name + '_c.webp'); cv2.imwrite(f'{ROOT}/public/venice/t/people/{len(info) - 1}.webp', cv2.resize(im, (1024, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 78])
M = np.array(bones).astype('<f2'); json.dump(dict(who=info, frames=FR, sec=SEC, bones=len(jn), at=at), open(ROOT + '/public/venice/people.json', 'w')); open(ROOT + '/public/venice/people.binz', 'wb').write(gzip.compress(b''.join(out) + M.tobytes(), 9)); print('PEOPLE', M.shape, os.path.getsize(ROOT + '/public/venice/people.binz') // 1024, 'KB')
