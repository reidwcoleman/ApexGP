"""riders/*.npz + Rocketbox pictures -> public/biscayne/cars/people.binz (each at two levels) and people.webp (4 x 2 cells of 512: body on top, head below left).
`riders_pack.py hero` makes the player's own figure at the wheel of the pickup instead, in files of its own (riders_hero.py)"""
import sys, os, glob, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import kit as K; from PIL import Image
A = os.path.expanduser('~/ApexGP-city/assets-src/rocketbox/avatars/'); ORDER = 'drive_Male_Adult_03 drive_Business_Female_01 drive_Male_Adult_17 drive_Female_Adult_08 drive_Business_Male_02 drive_Security_Male_01 scoot_Male_Adult_04 moto_Sports_Male_04'.split(); S = Image.new('RGB', (2048, 1024)); out = {}
def cell(i): return (i % 4) / 4, (i // 4) / 2
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def seated(i, P, N):
    """hands to the grips, feet to the pegs: the poses were made without the machine (hips at 0,0,0; places of the grips from f_motorbike and f_scooter less the rider's offset in fleet.py)"""
    if i < 6: return P, N
    P, N = P.astype(np.float64).copy(), N.astype(np.float64).copy()
    if i == 7: # leans further forward over the tank, from the hips up
        a = np.radians(9) * sm(.0, .28, P[..., 1]); c, s = np.cos(a), np.sin(a); y, z = P[..., 1].copy(), P[..., 2].copy(); P[..., 1], P[..., 2] = y * c - z * s, z * c + y * s; ny, nz = N[..., 1].copy(), N[..., 2].copy(); N[..., 1], N[..., 2] = ny * c - nz * s, nz * c + ny * s
    grip = {6: (.285, .118, .305), 7: (.262, -.062, .728)}[i]; v = P.reshape(-1, 3); reach = {6: (.10, .28, .06, .13), 7: (.30, .70, -.02, .06)}[i]
    for s in (1, -1): # the fist goes to the grip, the arm after it in proportion
        side = v[:, 0] * s > .06; h = side & (v[:, 1] > reach[2] - .06 * (i == 7)) & (v[:, 1] < .40); f = h & (v[:, 2] > v[h][:, 2].max() - .10); d = np.array([grip[0] * s, grip[1], grip[2]]) - v[f].mean(0); w = sm(reach[0], reach[1], v[:, 2]) * sm(reach[2], reach[3], v[:, 1]) * sm(.56, .42, v[:, 1]) * side; print('  hand', s, v[f].mean(0).round(3), 'by', d.round(3)); v += w[:, None] * d
    if i == 6: k = sm(-.12, -.42, v[:, 1]); v[:, 2] -= .27 * k; v[:, 1] += .0 * k
    return v.reshape(P.shape).astype(np.float32), N.astype(np.float32)
def person(i):
    n = ORDER[i]; d = np.load(f'{K.SRC}/riders/{n}.npz'); k = d['mat'] < 2; u = d['UV'][k].copy(); m = d['mat'][k]; u = np.clip(u - np.floor(u.mean(1, keepdims=True)), .004, .996); u[..., 1] = 1 - u[..., 1]; x, y = cell(i); h = m == 1; v = u.copy(); v[~h, :, 0] = x + u[~h, :, 0] / 4; v[~h, :, 1] = y + u[~h, :, 1] / 4; v[h, :, 0] = x + u[h, :, 0] / 8; v[h, :, 1] = y + .25 + u[h, :, 1] / 4; return K.soup(*seated(i, d['P'][k], d['N'][k]), K.M['tex'], (0, 0, 0, .8), v)
# note: coarse() needs seams in the picture kept: joined by place, each corner takes the old one that suits it
if __name__ == '__main__' and sys.argv[1:] == ['hero']:
    import riders_hero; riders_hero.build()
elif __name__ == '__main__':
    for i, n in enumerate(ORDER):
        av = n.split('_', 1)[1]; b, h = (Image.open(glob.glob(f'{A}{av}/*_{q}_color.tga')[0]).convert('RGB') for q in ('body', 'head')); S.paste(b.resize((512, 256), Image.LANCZOS), (i % 4 * 512, i // 4 * 512)); S.paste(h.resize((256, 256), Image.LANCZOS), (i % 4 * 512, i // 4 * 512 + 256)); s = person(i); sh = K.Shade(s['P'], False); out[f'p{i}'] = K.pack(s, 1.2, sh, .3); q, e = K.budget(s, 3600, 0, .002, hi=.03, f=K.coarse); out[f'q{i}'] = K.pack(q, 1.2, sh, .3); print(i, len(q['P']), e)
    S.save(K.OUT + '/people.webp', quality=86); K.save(K.OUT + '/people.binz', out, dict(order=ORDER))
