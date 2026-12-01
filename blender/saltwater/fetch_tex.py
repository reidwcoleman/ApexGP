import json, sys, urllib.request, os
UA={'User-Agent':'asset-fetch/1.0'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA)).read()
ids=sys.argv[2:]; res=sys.argv[1]
for i in ids:
    d=json.loads(get(f'https://api.polyhaven.com/files/{i}'))
    os.makedirs(f'tex/{i}',exist_ok=True)
    for key,name in [('Diffuse','diff'),('nor_gl','nor'),('Rough','rough'),('AO','ao'),('Displacement','disp'),('arm','arm')]:
        if key not in d: continue
        r=d[key].get(res) or d[key].get('2k')
        f=r.get('jpg') or r.get('png')
        out=f'tex/{i}/{name}.'+f['url'].rsplit('.',1)[1]
        if os.path.exists(out): continue
        open(out,'wb').write(get(f['url']))
    print('ok',i,flush=True)
