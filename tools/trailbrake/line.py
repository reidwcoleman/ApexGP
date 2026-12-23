"""the circuit's middle line from OpenStreetMap, in order, 1 m apart; run after geo.py. writes geo/line.npy (x,z)"""
import json,numpy as np; from geo import xz,D; from scipy.interpolate import splprep,splev
O={e['id']:e for e in json.load(open(D+'osm.json'))['elements'] if e['tags'].get('highway')=='raceway'}
skip={35341695,293189354,293189355,293189356,293189357,293189358,293189370,293189362,432403007}
W={i:[xz(p['lat'],p['lon']) for p in e['geometry']] for i,e in O.items() if i not in skip and e['tags'].get('oneway')=='yes'}
def nx(p): return [i for i in W if np.hypot(*np.subtract(W[i][0],p))<.6]
cur=293189369; seq=[cur]; pts=list(W[cur])
while len(seq)<20:
    c=[i for i in nx(pts[-1]) if i not in seq or i==293189369]
    print(seq[-1],O[seq[-1]]['tags'].get('name'),'->',c)
    if not c or c[0]==293189369: break
    k=max(c,key=lambda i:('ref' in O[i]['tags'],'name' in O[i]['tags'])); seq.append(k); pts+=W[k][1:]
P=np.array(pts[:-1] if np.hypot(*np.subtract(pts[0],pts[-1]))<1 else pts); print(len(P),'closed gap',np.hypot(*(np.array(pts[0])-pts[-1])))
np.save(D+'line_raw.npy',P); d=np.hypot(*np.diff(np.r_[P,P[:1]],axis=0).T); print('length',d.sum())
