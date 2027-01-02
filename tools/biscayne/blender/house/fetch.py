"""Downloads for the house: Poly Haven (CC0).  fetch.py thumbs a b c | tex a b c | mod a b c  -> assets-src/biscayne/house/{thumb,tex,mod}"""
import sys, os, json, urllib.request, concurrent.futures as cf
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../../assets-src/biscayne/house')); UA = {'User-Agent': 'Mozilla/5.0'}
def get(u, f):
    if os.path.exists(f) and os.path.getsize(f): return
    os.makedirs(os.path.dirname(f), exist_ok=True); d = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read(); open(f, 'wb').write(d)
def safe(base, rel): p = os.path.abspath(os.path.join(base, rel)); assert p.startswith(base + os.sep), rel; return p
def one(kind, n):
    try:
        if kind == 'thumbs': get(f'https://cdn.polyhaven.com/asset_img/thumbs/{n}.png?width=256&height=256', f'{R}/thumb/{n}.png'); return n, 'ok'
        d = json.loads(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + n, headers=UA), timeout=60).read())
        if kind == 'tex':
            for k, o in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('AO', 'ao'), ('Displacement', 'h'), ('Metal', 'm')):
                if k in d: get(d[k]['2k' if o in 'cnr' else '1k']['jpg']['url'], f'{R}/tex/{n}_{o}.jpg')
        else:
            g = d['gltf']['1k']['gltf']; b = f'{R}/mod/{n}'; get(g['url'], f'{b}/{n}.gltf')
            for k, v in g['include'].items(): get(v['url'], safe(b, k))
        return n, 'ok'
    except Exception as e: return n, repr(e)[:120]
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(8) as ex: print([r for r in ex.map(lambda n: one(sys.argv[1], n), sys.argv[2:]) if r[1] != 'ok'] or 'all ok')
