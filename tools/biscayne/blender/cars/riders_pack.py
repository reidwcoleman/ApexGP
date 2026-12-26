"""riders/*.npz + Rocketbox pictures -> public/biscayne/cars/people.binz (each at two levels) and people.webp (4 x 2 cells of 512: body on top, head below left)"""
import sys, os, glob, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import kit as K; from PIL import Image
A = os.path.expanduser('~/ApexGP-city/assets-src/rocketbox/avatars/'); ORDER = 'drive_Male_Adult_03 drive_Business_Female_01 drive_Male_Adult_17 drive_Female_Adult_08 drive_Business_Male_02 drive_Security_Male_01 scoot_Male_Adult_04 moto_Sports_Male_04'.split(); S = Image.new('RGB', (2048, 1024)); out = {}
def cell(i): return (i % 4) / 4, (i // 4) / 2
def person(i):
    n = ORDER[i]; d = np.load(f'{K.SRC}/riders/{n}.npz'); k = d['mat'] < 2; u = d['UV'][k].copy(); m = d['mat'][k]; u = np.clip(u - np.floor(u.mean(1, keepdims=True)), .004, .996); u[..., 1] = 1 - u[..., 1]; x, y = cell(i); h = m == 1; v = u.copy(); v[~h, :, 0] = x + u[~h, :, 0] / 4; v[~h, :, 1] = y + u[~h, :, 1] / 4; v[h, :, 0] = x + u[h, :, 0] / 8; v[h, :, 1] = y + .25 + u[h, :, 1] / 4; return K.soup(d['P'][k], d['N'][k], K.M['tex'], (0, 0, 0, .8), v)
# note: coarse() needs seams in the picture kept: joined by place, each corner takes the old one that suits it
if __name__ == '__main__':
    for i, n in enumerate(ORDER):
        av = n.split('_', 1)[1]; b, h = (Image.open(glob.glob(f'{A}{av}/*_{q}_color.tga')[0]).convert('RGB') for q in ('body', 'head')); S.paste(b.resize((512, 256), Image.LANCZOS), (i % 4 * 512, i // 4 * 512)); S.paste(h.resize((256, 256), Image.LANCZOS), (i % 4 * 512, i // 4 * 512 + 256)); s = person(i); sh = K.Shade(s['P'], False); out[f'p{i}'] = K.pack(s, 1.2, sh, .3); q, e = K.budget(s, 3600, 0, .002, hi=.03, f=K.coarse); out[f'q{i}'] = K.pack(q, 1.2, sh, .3); print(i, len(q['P']), e)
    S.save(K.OUT + '/people.webp', quality=86); K.save(K.OUT + '/people.binz', out, dict(order=ORDER))
