# Nothing of an arena's surroundings may stand inside the walls, the roof or behind a goal's net (its real
# measurements): python3 tools/boost/clearance.py park tokyo sakura jungle reef [..._low]
import json, struct, sys
import numpy as np
for w in sys.argv[1:]:
    b = open(f'blender/out/{w}.glb', 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, bin_ = json.loads(b[20:20 + n]), b[28 + n:]
    bad, tris = {}, 0
    for o in j['nodes']:
        if 'mesh' not in o:
            continue
        t, q, s = np.array(o.get('translation', [0, 0, 0.])), o.get('rotation', [0, 0, 0, 1.]), np.array(o.get('scale', [1, 1, 1.]))
        if t[2] < -250:  # (what the game moves itself, kept out of sight)
            continue
        x, y, z, c = q
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * c), 2 * (x * z + y * c)], [2 * (x * y + z * c), 1 - 2 * (x * x + z * z), 2 * (y * z - x * c)], [2 * (x * z - y * c), 2 * (y * z + x * c), 1 - 2 * (x * x + y * y)]])
        for p in j['meshes'][o['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            v = j['bufferViews'][a['bufferView']]
            P = np.frombuffer(bin_, '<f4', a['count'] * 3, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3)
            P = (P * s) @ R.T + t
            tris += j['accessors'][p['indices']]['count'] // 3
            X, Y, Z = np.abs(P[:, 0]), np.abs(P[:, 1]), P[:, 2]
            inside = (np.maximum(np.maximum(X - 40.96, Y - 51.2), (X + Y - 80.64) * 0.7071) < 0.1) & (Z > 0.02) & (Z < 20.4)
            goal = (X < 9.6) & (Y > 51.2) & (Y < 60.6) & (Z > 0.02) & (Z < 7.4)
            if (inside | goal).any():
                bad[o['name']] = int((inside | goal).sum())
    print(w, tris, 'triangles;', f'INSIDE: {bad}' if bad else 'clear of the pitch, the walls and the goals')
