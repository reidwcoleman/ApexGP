"""CC0 skies, plants and surfaces from Poly Haven into assets-src/trailbrake/raw/ph"""
import json,os,subprocess,sys; from concurrent.futures import ThreadPoolExecutor
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))+'/assets-src/trailbrake/raw/ph/'; U='asset-fetch/1.0'
def get(u,p):
    if os.path.exists(p) and os.path.getsize(p)>0: return
    os.makedirs(os.path.dirname(p),exist_ok=True); subprocess.run(['curl','-s','-f','-m','100','-H','User-Agent: '+U,'-o',p,u])
def files(a): return json.loads(subprocess.run(['curl','-s','-m','30','-H','User-Agent: '+U,'https://api.polyhaven.com/files/'+a],capture_output=True).stdout)
J=[]
def sky(a,r='4k'): J.append((files(a)['hdri'][r]['hdr']['url'],R+'sky/'+a+'.hdr'))
def tex(a,r='2k',maps=('Diffuse','nor_gl','Rough','Displacement','AO')):
    f=files(a)
    for m in maps:
        if m in f: J.append((f[m][r]['jpg']['url'],R+'tex/%s_%s.jpg'%(a,m)))
def mod(a,r='1k'):
    f=files(a)['gltf'][r]['gltf']; J.append((f['url'],R+'mod/%s/%s.gltf'%(a,a))); [J.append((v['url'],R+'mod/%s/%s'%(a,k))) for k,v in f['include'].items()]
for a in sys.argv[1:]: k,n=a.split(':'); dict(sky=sky,tex=tex,mod=mod)[k](n)
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda j:get(*j),J))
for u,p in J: print(os.path.getsize(p)//1024 if os.path.exists(p) else 'MISSING',p[len(R):])
