"""CC0 scans for Passo Nero from Poly Haven into assets-src/passo (not in git).  python3 tools/passo/fetch.py [tex|models|hdri ...]"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = os.path.join(ROOT, 'assets-src', 'passo')
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=90).read()
TEX = ['asphalt_02', 'asphalt_04', 'forrest_ground_01', 'forest_leaves_02', 'forest_leaves_03', 'brown_mud_leaves_01', 'leafy_grass', 'mossy_rock', 'rock_face_03', 'gravel_floor_02', 'bark_brown_02', 'bark_willow', 'pine_bark', 'fabric_leather_02', 'aerial_grass_rock', 'forest_floor', 'mud_forest']
MODELS = ['fern_02', 'shrub_02', 'shrub_03', 'shrub_04', 'grass_medium_01', 'grass_medium_02', 'rock_moss_set_01', 'rock_moss_set_02', 'tree_stump_01', 'dead_tree_trunk', 'nettle_plant', 'periwinkle_plant', 'fir_sapling', 'pine_sapling_small', 'tree_small_02', 'fir_tree_01', 'island_tree_01']
HDR = ['kloofendal_overcast_puresky', 'overcast_soil_puresky', 'kloofendal_48d_partly_cloudy_puresky', 'qwantani_dusk_2_puresky', 'table_mountain_2_puresky', 'mossy_forest', 'forest_slope']
jobs = []
def want(u, p):
    if not os.path.exists(p): jobs.append((u, p))
def safe(f, i):
    try: f(i)
    except Exception as e: print('missing', i, e)
def tex(i):
    f = json.loads(get(f'https://api.polyhaven.com/files/{i}'))
    for k, s in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('AO', 'ao'), ('Displacement', 'h')):
        if k in f: want(f[k]['2k']['jpg']['url'], f'{OUT}/tex/{i}_{s}.jpg')
def model(i):
    f = json.loads(get(f'https://api.polyhaven.com/files/{i}'))['gltf']['1k']['gltf']; want(f['url'], f'{OUT}/models/{i}/{i}.gltf')
    for k, v in f['include'].items(): want(v['url'], f'{OUT}/models/{i}/{k}')
def hdr(i):
    f = json.loads(get(f'https://api.polyhaven.com/files/{i}'))['hdri']; want(f['2k']['hdr']['url'], f'{OUT}/hdri/{i}.hdr')
    if i.endswith('_puresky'): want(f['4k']['hdr']['url'], f'{OUT}/hdri4k/{i}.hdr')   # skies.py reads the finer ones
TEX += ['coast_sand_01', 'aerial_sand', 'gravelly_sand', 'red_sand', 'red_laterite_soil_stones', 'sandstone_cracks', 'cliff_side', 'withered_grass', 'sparse_grass', 'grass_ground', 'dry_ground_01', 'asphalt_track', 'coast_land_rocks_01', 'marble_cliff_01']
HDR += ['qwantani_noon_puresky', 'syferfontein_18d_clear_puresky', 'belfast_sunset_puresky', 'kloppenheim_06_puresky', 'kloofendal_43d_clear_puresky', 'wasteland_clouds_puresky', 'autumn_field_puresky', 'mud_road_puresky', 'qwantani_late_afternoon_puresky', 'kloofendal_misty_morning_puresky', 'qwantani_night_puresky', 'industrial_sunset_puresky']
K = sys.argv[1:] or ['tex', 'models', 'hdri']
with ThreadPoolExecutor(10) as ex:
    for k, L, f in (('tex', TEX, tex), ('models', MODELS, model), ('hdri', HDR, hdr)):
        if k in K: list(ex.map(lambda i: safe(f, i), L))
def dl(j): os.makedirs(os.path.dirname(j[1]), exist_ok=True); d = get(j[0]); open(j[1], 'wb').write(d); return len(d)
with ThreadPoolExecutor(10) as ex: print(len(jobs), 'files', sum(ex.map(dl, jobs)) // 1000000, 'MB')
