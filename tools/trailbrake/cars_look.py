"""what is inside each raw car file: size, meshes, materials"""
import json,struct,sys,glob,os
for f in sorted(glob.glob('../../assets-src/trailbrake/raw/cars_raw/*.glb')):
    b=open(f,'rb'); b.read(12); n,_=struct.unpack('<II',b.read(8)); j=json.loads(b.read(n)); t=0
    for m in j['meshes']:
        for p in m['primitives']: t+=j['accessors'][p['indices']]['count']//3 if 'indices' in p else 0
    print(os.path.basename(f),j['asset'].get('extras',{}).get('title'),'|',j['asset'].get('extras',{}).get('license','')[:20],'tris',t,'meshes',len(j['meshes']),'mats',[m.get('name') for m in j['materials']][:40],'imgs',len(j.get('images',[])))
