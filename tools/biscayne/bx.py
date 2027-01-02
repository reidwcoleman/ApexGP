"""BX files (see src/biscayne/bx.ts). write('x.binz', {'pos': (float32 array Nx3), ...}, meta={...}); read('x.binz') -> (arrays, meta)"""
import gzip, json, struct, numpy as np
N = {'float32': 'f32', 'uint32': 'u32', 'int32': 'i32', 'uint16': 'u16', 'int16': 'i16', 'uint8': 'u8', 'int8': 'i8'}; R = {v: k for k, v in N.items()}
def pack(a, how):
    """smaller on the wire, the same after loading: whole steps of `how` (one number per component), or 'delta' / 'mesh' for whole numbers -> bytes, header entries.
    Differences from row to row, zigzag, low bytes first; 'mesh' = triangle corners numbered in order of first use, counted back from the highest number so far"""
    s = a.shape[1] if a.ndim > 1 else 1; v = a.reshape(-1, s); e = {}
    if isinstance(how, str) and how == 'mesh': f = v[:, 0].astype(np.int64); u = (np.r_[0, np.maximum.accumulate(f)[:-1] + 1] - f)[:, None] if len(f) else v; assert not len(f) or u.min() >= 0; e['h'] = 1
    else:
        if not isinstance(how, str): q = np.broadcast_to(np.array(how, float), s); v = np.round(v.astype(float) / q); e['q'] = q.tolist()
        d = np.diff(v.astype(np.int64), axis=0, prepend=0); u = np.where(d < 0, -2 * d - 1, 2 * d)
    m = int(u.max()) if u.size else 0; p = max(1, (m.bit_length() + 7) // 8); e['p'] = p; return b''.join(((u[:, c] >> (8 * k)) & 255).astype('u1').tobytes() for c in range(s) for k in range(p)), e
def write(path, arrays, meta=None, level=9, small=None):
    """small: { name: how } see pack()"""
    h, parts, o = {}, [], 0
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); assert a.dtype.name in N, (k, a.dtype); b = a.tobytes(); h[k] = {'t': N[a.dtype.name], 'o': o, 'n': int(a.size), 's': int(a.shape[1]) if a.ndim > 1 else 1}
        if small and k in small and a.size: b, e = pack(a, small[k]); h[k].update(e)
        pad = -len(b) % 8; parts.append(b + b'\0' * pad); o += len(b) + pad
    j = json.dumps({'meta': meta or {}, 'arrays': h}, separators=(',', ':')).encode(); head = b'BX01' + struct.pack('<I', len(j)) + j; head += b'\0' * (-len(head) % 8)
    with open(path, 'wb') as f: f.write(gzip.compress(head + b''.join(parts), level, mtime=0))
def read(path):
    d = gzip.decompress(open(path, 'rb').read()); n = struct.unpack('<I', d[4:8])[0]; h = json.loads(d[8:8 + n]); base = (8 + n + 7) & ~7; out = {}
    for k, v in h['arrays'].items():
        if 'p' in v:
            s, p = v['s'], v['p']; r = v['n'] // s; b = np.frombuffer(d, 'u1', v['n'] * p, base + v['o']).reshape(s, p, r).astype(np.int64); u = sum(b[:, j] << (8 * j) for j in range(p)).T
            if 'h' in v:      # a zero is a corner seen for the first time
                w = np.cumsum(u[:, 0] == 0); a = np.where(u[:, 0] == 0, w - 1, w - u[:, 0])
            else: a = np.cumsum((u >> 1) ^ -(u & 1), axis=0) * (np.array(v['q']) if 'q' in v else 1)
            out[k] = a.astype(R[v['t']]).reshape((-1, s) if s > 1 else -1); continue
        a = np.frombuffer(d, R[v['t']], v['n'], base + v['o']); out[k] = a.reshape(-1, v['s']) if v['s'] > 1 else a
    return out, h['meta']
