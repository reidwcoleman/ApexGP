"""The quarters of the map, as polygons in metres."""
from base import *
NAMES = [('ocean_drive', 'Ocean Drive'), ('south_beach', 'South Beach'), ('south_pointe', 'South Pointe'), ('sunset_isles', 'Sunset Islands'), ('venetian', 'Venetian Islands'), ('macarthur', 'MacArthur Causeway'), ('star_island', 'Star Island'), ('palm_island', 'Palm & Hibiscus Islands'), ('downtown', 'Downtown'), ('bayfront', 'Bayfront'), ('brickell', 'Brickell'), ('brickell_key', 'Brickell Key'), ('overtown', 'Overtown'), ('wynwood', 'Wynwood'), ('edgewater', 'Edgewater'), ('little_havana', 'Little Havana'), ('port', 'PortMiami'), ('key_largo', 'Key Largo'), ('overseas', 'Overseas Highway')]
IDS = [n for n, _ in NAMES]
def poly(*p): return Polygon([xz(*q) for q in p])
def _make():
    D = load('roads')['E']; line = lambda n, lo=-9e9, hi=9e9: unary_union([LineString(e['p'][:, :2]) for e in D if e['name'] == n and lo < e['p'][:, 1].mean() < hi])
    fifth = xz(25.7743, -80.13)[1]; Z = {}
    Z['ocean_drive'] = polys(line('Ocean Drive', -1300, fifth).buffer(62))
    W = xz(0, -80.1475)[0]
    Z['star_island'] = poly((25.7815, -80.1525), (25.7815, -80.1475), (25.7718, -80.1475), (25.7725, -80.1525)); Z['palm_island'] = poly((25.7865, -80.169), (25.7865, -80.1625), (25.7805, -80.1545), (25.7752, -80.1545), (25.7752, -80.1565), (25.7826, -80.1705))
    Z['venetian'] = poly((25.7985, -80.1835), (25.7985, -80.1455), (25.7862, -80.1455), (25.7862, -80.160), (25.7885, -80.1835)); Z['sunset_isles'] = poly((25.803, -80.1505), (25.803, -80.1412), (25.7962, -80.1412), (25.7962, -80.1505))
    Z['macarthur'] = poly((25.7885, -80.1830), (25.7862, -80.1700), (25.7738, -80.1530), (25.7708, -80.1400), (25.7665, -80.1405), (25.7680, -80.1480), (25.7790, -80.1735), (25.7835, -80.1815))
    Z['port'] = poly((25.7815, -80.1812), (25.7788, -80.1735), (25.7678, -80.1480), (25.7620, -80.1370), (25.7520, -80.1370), (25.7520, -80.1560), (25.7700, -80.1750), (25.7755, -80.1835))
    Z['brickell_key'] = poly((25.7705, -80.1880), (25.7705, -80.1825), (25.7640, -80.1845), (25.7650, -80.1872))
    Z['south_pointe'] = poly((25.7743, -80.1430), (25.7743, -80.1150), (25.7600, -80.1150), (25.7620, -80.1370)); Z['south_beach'] = poly((25.803, -80.1455), (25.803, -80.1150), (25.7743, -80.1150), (25.7743, -80.1430))
    river = [(25.7702, -80.1890), (25.7695, -80.1935), (25.7705, -80.1985), (25.7745, -80.2020), (25.7785, -80.2085)]
    Z['bayfront'] = poly((25.7838, -80.1893), (25.7838, -80.1838), (25.7705, -80.1838), (25.7702, -80.1882), (25.7780, -80.1882)); Z['downtown'] = poly((25.7838, -80.1985), (25.7838, -80.1838), (25.7702, -80.1838), *river[:3])
    Z['brickell'] = poly((25.7702, -80.1860), *river[:3], (25.7640, -80.1980), (25.7510, -80.2010), (25.7400, -80.2085), (25.7400, -80.1860)); Z['little_havana'] = poly((25.7745, -80.2020), (25.7785, -80.2085), (25.7450, -80.2085), (25.7510, -80.2005), (25.7640, -80.1978), (25.7705, -80.1985))
    Z['edgewater'] = poly((25.8030, -80.1912), (25.8030, -80.1835), (25.7838, -80.1835), (25.7838, -80.1912)); Z['wynwood'] = poly((25.8030, -80.2085), (25.8030, -80.1912), (25.7965, -80.1912), (25.7965, -80.2085)); Z['overtown'] = poly((25.7965, -80.2085), (25.7965, -80.1912), (25.7838, -80.1912), (25.7838, -80.1985), (25.7705, -80.1985), (25.7745, -80.2020), (25.7785, -80.2085))
    road = unary_union([line('Overseas Highway')] + [LineString(KEY['centre'])]); Z['overseas'] = polys(road.buffer(26, quad_segs=3)); Z['key_largo'] = polys(KEY['cut'].buffer(60, quad_segs=3).simplify(2))
    out, done = {}, Polygon()
    for n in ['ocean_drive', 'star_island', 'palm_island', 'venetian', 'sunset_isles', 'brickell_key', 'macarthur', 'port', 'south_pointe', 'south_beach', 'bayfront', 'downtown', 'brickell', 'little_havana', 'edgewater', 'overtown', 'wynwood', 'overseas', 'key_largo']: out[n] = polys(shapely.make_valid(Z[n]).difference(done)); done = done.union(Z[n].buffer(0))
    return out
ZONES = cached('zones', _make)
def zone_of(x, z):
    """index in IDS for every point (nearest zone if none holds it)"""
    p = shapely.points(np.atleast_1d(x), np.atleast_1d(z)); d = np.stack([shapely.distance(ZONES[n], p) for n in IDS]); return np.nan_to_num(d, nan=1e9).argmin(0)
