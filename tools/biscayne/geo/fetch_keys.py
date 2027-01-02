"""Downloads for the southern half of the world (see keys.py): real Miami between 25.735 and 25.7535 N, and Key Largo, which keys.py moves up to the city's south.
OpenStreetMap (Overpass), footprints (FEMA/ORNL USA Structures, public domain; Miami-Dade County), the USGS elevation model, NAIP photographs (Miami January 2023 like the rest, Key Largo November 2025; public domain).
  assets-src/biscayne/venv/bin/python tools/biscayne/geo/fetch_keys.py [osm] [houses] [dem] [photo]"""
import os, sys, json, time, urllib.parse, concurrent.futures as cf, requests
sys.path.insert(0, os.path.dirname(__file__)); from fetch import crop, D; from proj import ll; from PIL import Image
K = 'assets-src/biscayne/geo/keys/'; os.makedirs(K, exist_ok=True); SOUTH, KEY = (25.735, -80.215, 25.7535, -80.180), (25.070, -80.470, 25.112, -80.420)
Q = open('assets-src/biscayne/geo/osm.q').read()
def osm():
    for n, b in (('south', SOUTH), ('key', KEY)):
        q = Q.replace('25.752,-80.208,25.802,-80.115', ','.join(map(str, b))); r = requests.post('https://overpass-api.de/api/interpreter', data={'data': q}, timeout=300, headers={'User-Agent': 'map-build/1.0'}); r.raise_for_status(); e = r.json()['elements']; json.dump(dict(elements=e), open(K + f'osm_{n}.json', 'w')); print(n, len(e))
def houses():
    B = 'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query?'; b = KEY; F = []; o = 0
    while True:
        q = dict(where='1=1', geometry=f'{b[1]},{b[0]},{b[3]},{b[2]}', geometryType='esriGeometryEnvelope', inSR=4326, outSR=4326, outFields='OCC_CLS,PRIM_OCC,HEIGHT,SQFEET,PROP_ADDR', geometryPrecision=7, orderByFields='OBJECTID', resultOffset=o, resultRecordCount=1000, f='geojson'); r = requests.get(B + urllib.parse.urlencode(q), timeout=90).json()
        if 'features' not in r: print(r); break
        F += r['features']; o += len(r['features']); print('houses', o, flush=True)
        if len(r['features']) < 1000: break
    json.dump(dict(type='FeatureCollection', features=F), open(K + 'houses_key.json', 'w'))
    B = 'https://services.arcgis.com/8Pc9XBTAsYuxx9Ny/arcgis/rest/services/BuildingFootprint2D2018_gdb/FeatureServer/0/query?'; q = dict(where='1=1', geometry='-80.215,25.735,-80.180,25.7535', geometryType='esriGeometryEnvelope', inSR=4326, outSR=4326, outFields='HEIGHT,TYPE,YEARUPDATE', geometryPrecision=7, f='geojson', resultRecordCount=2000); r = requests.get(B + urllib.parse.urlencode(q), timeout=90).json(); json.dump(r, open(K + 'houses_south.json', 'w')); print('county', len(r.get('features', [])))
def dem():          # (this server was down for the key on 27 Dec 2026; its heights came from item n26w081-13 of the collection 3dep-seamless on the Planetary Computer)
    for n, b, w, h in (('south', SOUTH, 1170, 684), ('key', KEY, 1680, 1551)):
        r = requests.get('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage', dict(bbox=f'{b[1]},{b[0]},{b[3]},{b[2]}', bboxSR=4326, imageSR=4326, size=f'{w},{h}', format='tiff', pixelType='F32', interpolation='RSP_BilinearInterpolation', f='image'), timeout=180); print(n, r.status_code, len(r.content)); open(K + f'dem_{n}.tif', 'wb').write(r.content)
IM = [('fl_m_2508023_nw_17_030_20230111_20230530', -80.252, -80.1875), ('fl_m_2508023_ne_17_030_20230111_20230530', -80.1875, -80.1225)]; IK = [('fl_m_2508061_nw_17_030_20251115', -80.5, -80.4375), ('fl_m_2508061_ne_17_030_20251117', -80.4375, -80.375)]
def kll(x, z): return 25.135 - (z - 1050) / 110763., -80.475 + (x + 5950) / (0.9055689 * 111319.5)
def square(job):
    """500 m squares like fetch.py: j 12 to 14 = real Miami, 15 to 20 = Key Largo (every place read from its own latitude and longitude)"""
    i, j, band = job; own = j >= 100; j %= 100; f = f'{D}naip{"k" if own else ""}_{i}_{j}_{band}.jpg'          # (j + 100: Key Largo's water farther north than its land goes, for the picture of the sea: ground/maps.py)
    if os.path.exists(f): return f + ' have'
    x, z = -4900 + i * 500, -2850 + j * 500; g, its = (kll, IK) if j >= 15 or own else (ll, IM); n, w = g(x, z); s, e = g(x + 500, z + 500); im = Image.new('RGB', (1000, 1000)); got = 0
    try:
        for it, a, b in its:
            u, v = max(w, a), min(e, b)
            if v - u < 1e-7: continue
            p0, p1 = round((u - w) / (e - w) * 1000), round((v - w) / (e - w) * 1000)
            if p1 > p0: im.paste(crop(it, band, w + (e - w) * p0 / 1000, s, w + (e - w) * p1 / 1000, n, p1 - p0, 1000), (p0, 0)); got += p1 - p0
        if got < 500: return f + ' outside'
        im.save(f, quality=92); return f'{f} {os.path.getsize(f)}'
    except Exception as ex: return f'{f} FAILED {ex}'
def photo():
    t0 = time.time(); jobs = [(i, j, b) for b in ('rgb', 'nir') for j in (*range(12, 21), 113, 114) for i in range(20)]; bad = 0
    with cf.ThreadPoolExecutor(8) as ex:
        for r in ex.map(square, jobs):
            if 'FAILED' in r: print(r[:200])
            if time.time() - t0 > 480: print('time is up, run again'); os._exit(0)
    print('photographs', round(time.time() - t0))
if __name__ == '__main__':
    for n in sys.argv[1:] or ['osm', 'houses', 'dem', 'photo']: globals()[n]()
