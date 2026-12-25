"""BX files (see src/biscayne/bx.ts). write('x.binz', {'pos': (float32 array Nx3), ...}, meta={...}); read('x.binz') -> (arrays, meta)"""
import gzip, json, struct, numpy as np
N = {'float32': 'f32', 'uint32': 'u32', 'int32': 'i32', 'uint16': 'u16', 'int16': 'i16', 'uint8': 'u8', 'int8': 'i8'}; R = {v: k for k, v in N.items()}
def write(path, arrays, meta=None, level=9):
    h, parts, o = {}, [], 0
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); assert a.dtype.name in N, (k, a.dtype); b = a.tobytes(); h[k] = {'t': N[a.dtype.name], 'o': o, 'n': int(a.size), 's': int(a.shape[1]) if a.ndim > 1 else 1}
        pad = -len(b) % 8; parts.append(b + b'\0' * pad); o += len(b) + pad
    j = json.dumps({'meta': meta or {}, 'arrays': h}, separators=(',', ':')).encode(); head = b'BX01' + struct.pack('<I', len(j)) + j; head += b'\0' * (-len(head) % 8)
    with open(path, 'wb') as f: f.write(gzip.compress(head + b''.join(parts), level, mtime=0))
def read(path):
    d = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', d[4:8])[0]; h = json.loads(d[8:8 + n]); base = (8 + n + 7) & ~7; out = {}
    for k, v in h['arrays'].items(): a = np.frombuffer(d, R[v['t']], v['n'], base + v['o']); out[k] = a.reshape(-1, v['s']) if v['s'] > 1 else a
    return out, h['meta']
