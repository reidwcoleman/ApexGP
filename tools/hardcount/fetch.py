"""Skies and turf (CC0: Poly Haven, ambientCG) -> assets-src/hardcount, then public/hardcount: python3 tools/hardcount/fetch.py"""
import urllib.request,os,sys,json,zipfile,io,numpy as np
A=os.path.expanduser('~/ApexGP/assets-src/hardcount/'); O=os.path.abspath(os.path.dirname(__file__)+'/../../public/hardcount')+'/'; UA={'User-Agent':'Mozilla/5.0'}
def get(u,f):
    if not os.path.exists(A+f): open(A+f,'wb').write(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read())
    return A+f
for n in('kloofendal_48d_partly_cloudy_puresky','belfast_sunset_puresky','overcast_soil_puresky','rogland_clear_night'):
    try: print(n,os.path.getsize(get(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/{n}_2k.hdr',n+'.hdr'))//1024)
    except Exception as e: print(n,e)
for g in('Grass001','Grass004','Concrete034'):
    try: z=zipfile.ZipFile(get(f'https://ambientcg.com/get?file={g}_1K-JPG.zip',g+'.zip')); print(g,[n for n in z.namelist() if n.endswith('.jpg')])
    except Exception as e: print(g,e)
