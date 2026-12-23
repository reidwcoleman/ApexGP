"""CC0 scans from Poly Haven for the desert: ground, rock, boulders, dry plants. Kept in assets-src/desert (not in git)."""
import json, os, subprocess, sys, concurrent.futures as cf
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets-src/desert'); UA = 'map-tool/1.0'
TEX = ['red_sand', 'sandstone_cracks', 'rocky_trail', 'terrain_red_01', 'red_laterite_soil_stones', 'red_dirt_mud_01', 'cliff_side', 'rock_face_03', 'rocky_terrain_02', 'gravelly_sand', 'cracked_red_ground', 'rock_wall_10', 'raw_plank_wall', 'plywood', 'fabric_pattern_07', 'distressed_painted_planks']
MOD = ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'namaqualand_boulder_06', 'namaqualand_cliff_01', 'namaqualand_cliff_02', 'namaqualand_rocks_01', 'namaqualand_stones_01', 'searsia_burchellii', 'searsia_lucida', 'wild_rooibos_bush', 'shrub_04', 'dead_tree_trunk', 'dead_quiver_trunk', 'quiver_tree_01', 'quiver_tree_02', 'othonna_cerarioides', 'grass_medium_02', 'dry_branches_medium_01']
def curl(u, f=None): return subprocess.run(['curl', '-sfL', '-A', UA, '--retry', '2'] + (['-o', f] if f else []) + [u], capture_output=True, text=not f).stdout
def tex(n):
    d = json.loads(curl(f'https://api.polyhaven.com/files/{n}'))
    for k, m in (('Diffuse', 'c'), ('nor_gl', 'n'), ('Rough', 'r'), ('Displacement', 'h'), ('AO', 'a')):
        f = f'{A}/tex/{n}_{m}.jpg'
        if k in d and not os.path.exists(f): curl(d[k]['2k' if '2k' in d[k] else '1k']['jpg']['url'], f)
    return n
def mod(n):
    d = json.loads(curl(f'https://api.polyhaven.com/files/{n}')); g = d['gltf']['1k']['gltf']; o = f'{A}/models/{n}'; os.makedirs(o + '/textures', exist_ok=True)
    for f, u in [(f'{n}.gltf', g['url'])] + [(k, v['url']) for k, v in g['include'].items()]:
        q = os.path.normpath(f'{o}/{f}')
        if q.startswith(os.path.normpath(o)) and not os.path.exists(q): os.makedirs(os.path.dirname(q), exist_ok=True); curl(u, q)
    return n
with cf.ThreadPoolExecutor(8) as e:
    for r in e.map(lambda a: a[0](a[1]), [(tex, n) for n in TEX] + [(mod, n) for n in MOD]): print(r, end=' ', flush=True)
