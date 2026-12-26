"""GLB -> list of triangle soups in world space (numpy only). Part: name, mat (glTF material dict), P (n,3,3), N (n,3,3), UV (n,3,2)"""
import json, struct, io, numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
class Part:
    def __init__(s, **k): s.__dict__.update(k)
    def cut(s, keep, **k): d = {a: (v[keep] if isinstance(v, np.ndarray) and len(v) == len(s.P) else v) for a, v in s.__dict__.items()}; d.update(k); return Part(**d)
class Glb:
    def __init__(s, path):
        b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.g = json.loads(b[20:20 + n]); s.bin = b[28 + n:]; s._img = {}
    def acc(s, i):
        a = s.g['accessors'][i]; v = s.g['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0); z = np.dtype(t).itemsize * c
        r = np.frombuffer(s.bin, t, a['count'] * c, o).reshape(-1, c) if st in (0, z) else np.lib.stride_tricks.as_strided(np.frombuffer(s.bin, np.uint8, st * (a['count'] - 1) + z, o), (a['count'], z), (st, 1)).copy().view(t).reshape(-1, c)
        return r.astype(np.float32) / np.iinfo(t).max if a.get('normalized') else r
    def image(s, tex):
        """texture index -> uint8 RGBA"""
        from PIL import Image
        i = s.g['textures'][tex]['source']
        if i not in s._img: v = s.g['bufferViews'][s.g['images'][i]['bufferView']]; o = v.get('byteOffset', 0); s._img[i] = np.array(Image.open(io.BytesIO(s.bin[o:o + v['byteLength']])).convert('RGBA'))
        return s._img[i]
    def parts(s):
        g, out = s.g, []
        def walk(i, M):
            n = g['nodes'][i]
            if 'matrix' in n: L = np.array(n['matrix'], float).reshape(4, 4).T
            else:
                L = np.eye(4); x, y, z, w = n.get('rotation', (0, 0, 0, 1)); L[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get('scale', (1, 1, 1))); L[:3, 3] = n.get('translation', (0, 0, 0))
            M = M @ L
            if 'mesh' in n:
                me = g['meshes'][n['mesh']]
                for p in me['primitives']:
                    if p.get('mode', 4) != 4: continue
                    at = p['attributes']; V = s.acc(at['POSITION']).astype(float) @ M[:3, :3].T + M[:3, 3]; ix = s.acc(p['indices']).ravel().astype(np.int64) if 'indices' in p else np.arange(len(V)); T = ix[:len(ix) // 3 * 3].reshape(-1, 3)
                    if np.linalg.det(M[:3, :3]) < 0: T = T[:, ::-1]
                    P = V[T]
                    if 'NORMAL' in at: N = (s.acc(at['NORMAL']).astype(float) @ np.linalg.inv(M[:3, :3]))[T]
                    else: N = np.repeat(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])[:, None], 3, 1)
                    N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-20); UV = s.acc(at['TEXCOORD_0'])[T].astype(np.float32) if 'TEXCOORD_0' in at else np.zeros((len(T), 3, 2), np.float32)
                    m = g['materials'][p['material']] if 'material' in p else {'name': '-'}; out.append(Part(name=(n.get('name') or '') + '/' + (me.get('name') or ''), mat=m, mn=m.get('name', '-'), P=P.astype(np.float32), N=N.astype(np.float32), UV=UV))
            for c in n.get('children', []): walk(c, M)
        for r in g['scenes'][g.get('scene', 0)]['nodes']: walk(r, np.eye(4))
        return out
