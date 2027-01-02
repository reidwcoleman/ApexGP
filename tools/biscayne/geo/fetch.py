"""Downloads the aerial photographs: USDA NAIP, 11 January 2023, 0.3 m, red green blue + near-infrared, public domain, through Microsoft's Planetary Computer
(the USGS server the plan named answered 504 all day).  A crop asked for in lat/lon is linear in our own x and z, so no resampling is needed.
Writes naip_<i>_<j>_{rgb,nir}.jpg: 500 m squares at 0.5 m (nir = infrared, red, green).  The elevation model dl/dem.tif is USGS 3DEP, 2330 x 1390 dots over the map box."""
import os, sys, time, concurrent.futures as cf, io, requests, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__)); from proj import ll
D = 'assets-src/biscayne/geo/dl/'; os.makedirs(D, exist_ok=True)
B = 'https://planetarycomputer.microsoft.com/api/data/v1/item/crop/'
IT = [('fl_m_2508015_sw_17_030_20230111_20230530', -80.252, -80.1875), ('fl_m_2508015_se_17_030_20230111_20230530', -80.1875, -80.1245), ('fl_m_2508016_sw_17_030_20230111_20230530', -80.1245, -80.06)]
X0, Z0, NX, NZ, S, PX = -4900, -2850, 20, 12, 500, 1000
def crop(it, band, w, s, e, n, pw, ph):
    q = [('collection', 'naip'), ('item', it), ('assets', 'image')] + [('asset_bidx', 'image|' + ('4,1,2' if band == 'nir' else '1,2,3'))]
    for k in range(6):
        try:
            r = requests.get(f'{B}{w:.8f},{s:.8f},{e:.8f},{n:.8f}/{pw}x{ph}.png', q, timeout=90)
            if r.ok: return Image.open(io.BytesIO(r.content)).convert('RGB')
            err = f'{r.status_code} {r.text[:200]}'
        except Exception as ex: err = type(ex).__name__
        time.sleep(1.5 * (k + 1))
    raise RuntimeError(err)
def get(job):
    i, j, band = job; f = f'{D}naip_{i}_{j}_{band}.jpg'
    if os.path.exists(f): return f + ' have'
    x, z = X0 + i * S, Z0 + j * S; n, w = ll(x, z); s, e = ll(x + S, z + S); im = Image.new('RGB', (PX, PX))
    try:
        for it, a, b in IT:       # a square may lie across two photographs
            u, v = max(w, a), min(e, b)
            if v - u < 1e-7: continue
            p0, p1 = round((u - w) / (e - w) * PX), round((v - w) / (e - w) * PX)
            if p1 > p0: im.paste(crop(it, band, w + (e - w) * p0 / PX, s, w + (e - w) * p1 / PX, n, p1 - p0, PX), (p0, 0))
        im.save(f, quality=92); return f'{f} {os.path.getsize(f)}'
    except Exception as ex: return f'{f} FAILED {ex}'
if __name__ == '__main__':
    t0 = time.time(); jobs = [(i, j, b) for b in ('rgb', 'nir') for j in range(NZ) for i in range(NX)]
    with cf.ThreadPoolExecutor(8) as ex:
        for r in ex.map(get, jobs): print(r, round(time.time() - t0), flush=True)
