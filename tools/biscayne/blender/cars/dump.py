"""list the parts of a source in the car's frame: dump.py file.glb yawdeg length"""
import sys, numpy as np; sys.path.insert(0, __file__.rsplit('/', 1)[0]); import glb
f, yaw, L = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]); ps = glb.Glb(f).parts(); a = np.radians(yaw); R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); A = np.concatenate([p.P.reshape(-1, 3) for p in ps]) @ R.T; lo, hi = A.min(0), A.max(0); k = L / (hi[2] - lo[2]); o = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); print('size', (hi - lo) * k)
for p in sorted(ps, key=lambda p: p.mn):
    q = (p.P.reshape(-1, 3) @ R.T - o) * k; print(f'{p.name[:46]:46} {p.mn[:26]:26} {len(p.P):7} x {q[:,0].min():6.2f} {q[:,0].max():6.2f}  y {q[:,1].min():5.2f} {q[:,1].max():5.2f}  z {q[:,2].min():6.2f} {q[:,2].max():6.2f}')
