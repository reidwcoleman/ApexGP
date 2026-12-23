"""the baked pictures -> webp: python3 blender/hardcount/tex.py"""
import numpy as np,os; from PIL import Image
T=os.path.expanduser('~/ApexGP/assets-src/hardcount/bake.npz'); O=__file__.rsplit('/blender',1)[0]+'/public/hardcount/' if '/' in __file__ else ''; O=O or 'public/hardcount/'; O=O if os.path.isdir(O) else os.getcwd()+'/public/hardcount/'; z=np.load(T); n=z['n'].astype(float);ao=z['ao'].astype(float);c=z['c'].astype(float)
srgb=lambda x:np.where(x<.0031308,x*12.92,1.055*np.clip(x,1e-6,1)**(1/2.4)-.055); u=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8)
a=Image.fromarray(u(np.dstack([n[...,0],n[...,1],ao]))); a.save(O+'player_n.webp',quality=86); a.resize((1024,1024),Image.LANCZOS).save(O+'player_n_s.webp',quality=82); Image.fromarray(u(srgb(c))).save(O+'player_c.webp',quality=86); print(n.min(),n.max(),ao.mean(),c.mean((0,1)),[(f,os.path.getsize(O+f)//1024) for f in('player_n.webp','player_n_s.webp','player_c.webp')])
