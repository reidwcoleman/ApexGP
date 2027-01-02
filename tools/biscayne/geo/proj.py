"""lat/lon <-> game metres (x east, z south). The one and only projection."""
import math
LAT0, LON0 = 25.7770, -80.1600; KX = math.cos(math.radians(LAT0)) * 111319.49; KZ = 110574 * 1.0017
BOX = (25.752, -80.208, 25.802, -80.115)          # the city; the world goes on to the south: see keys.py
def xz(lat, lon): return (lon - LON0) * KX, -(lat - LAT0) * KZ
def ll(x, z): return LAT0 - z / KZ, LON0 + x / KX
CITY = (*xz(BOX[2], BOX[1]), *xz(BOX[0], BOX[3]))          # x0, z0 (north west), x1, z1 (south east) of the city
B = (*CITY[:3], 7424.)                                     # .. and of the world
