"""OpenStreetMap extract -> local metres. x = east, y = north, origin at the Rialto bridge's crown."""
import json, math, os
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import polygonize, unary_union
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '../../assets-src/venice/osm/venice.json')
LAT0, LON0 = 45.43798, 12.33590
KX = 111320 * math.cos(math.radians(LAT0)); KY = 111320 * 0.99955
def xy(p): return ((p['lon'] - LON0) * KX, (p['lat'] - LAT0) * KY)
def load():
    els = json.load(open(SRC))['elements']
    out = dict(buildings=[], parts=[], ways=[], water=[], areas=[], canals=[])
    for e in els:
        t = e.get('tags', {})
        polys = []
        if e['type'] == 'way':
            pts = [xy(p) for p in e.get('geometry', [])]
            closed = len(pts) > 3 and pts[0] == pts[-1]
            if closed: polys = [Polygon(pts)]
        else:
            o = [LineString([xy(p) for p in m['geometry']]) for m in e.get('members', []) if m['type'] == 'way' and m.get('role') != 'inner' and len(m.get('geometry', [])) > 1]
            i = [LineString([xy(p) for p in m['geometry']]) for m in e.get('members', []) if m['type'] == 'way' and m.get('role') == 'inner' and len(m.get('geometry', [])) > 1]
            if o:
                a = unary_union(list(polygonize(unary_union(o))))
                b = unary_union(list(polygonize(unary_union(i)))) if i else None
                polys = [a.difference(b) if b is not None else a]
        polys = [q.buffer(0) for q in polys]
        rec = dict(id=e['id'], t=t)
        for q in polys:
            if q.is_empty: continue
            r = dict(rec, poly=q)
            if 'building' in t: out['buildings'].append(r)
            elif 'building:part' in t: out['parts'].append(r)
            elif t.get('natural') == 'water' or t.get('waterway') == 'riverbank': out['water'].append(r)
            elif 'highway' in t and (t.get('area') == 'yes' or e['type'] == 'relation'): out['areas'].append(r)
            elif t.get('area:highway') or t.get('place') == 'square': out['areas'].append(r)
        if e['type'] == 'way':
            if 'highway' in t and t.get('area') != 'yes': out['ways'].append(dict(rec, line=LineString(pts)))
            elif 'waterway' in t: out['canals'].append(dict(rec, line=LineString(pts)))
    return out
