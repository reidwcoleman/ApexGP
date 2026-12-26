"""What a GLB is made of: python3 mats.py a.glb ... (material: triangles, base colour, metal/rough, textures)"""
import sys, json, struct
from collections import Counter
for f in sys.argv[1:]:
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); c = Counter(); objs = {}
    for m in g['meshes']:
        for p in m['primitives']:
            k = p.get('material', -1); t = g['accessors'][p['indices']]['count'] // 3 if 'indices' in p else 0; c[k] += t; objs.setdefault(k, set()).add(m.get('name', '?'))
    print('==', f.split('/')[-1], 'nodes', len(g['nodes']), 'images', [(i.get('name', '?')[:24]) for i in g.get('images', [])][:14])
    for k, t in c.most_common(46):
        m = g['materials'][k] if k >= 0 else {'name': '-'}; p = m.get('pbrMetallicRoughness', {}); x = [q for q, s in (('C', p.get('baseColorTexture')), ('MR', p.get('metallicRoughnessTexture')), ('N', m.get('normalTexture')), ('E', m.get('emissiveTexture'))) if s]
        print(f"  {k:3} {m.get('name', '')[:34]:34} {t:7} {[round(v, 2) for v in p.get('baseColorFactor', [1, 1, 1, 1])]} m{p.get('metallicFactor', 1):.1f} r{p.get('roughnessFactor', 1):.2f} {m.get('alphaMode', '')[:5]} {''.join(x)}  obj:{len(objs[k])} {sorted(objs[k])[0][:26]}")
