"""Fans, skies, turf and concrete -> public/hardcount (after blender/hardcount/crowd.py and tools/hardcount/fetch.py): python3 tools/hardcount/pictures.py"""
import numpy as np,os,json,zipfile,io,gzip; from PIL import Image
import cv2
A=os.path.expanduser('~/ApexGP/assets-src/hardcount/'); O=os.path.abspath(os.path.dirname(__file__)+'/../../public/hardcount')+'/'; W,H=96,154; at=Image.new('RGBA',(14*W,4*H))
for k in range(14):
    for i in range(4): f=Image.open(A+f'fans/{k}_{i}.png').convert('RGBA'); a=np.asarray(f).astype(float); m=a[...,3:]/255; rgb=cv2.GaussianBlur(a[...,:3]*m,(0,0),3)/(cv2.GaussianBlur(m[...,0],(0,0),3)[...,None]+1e-4); a[...,:3]=a[...,:3]*m+rgb*(1-m); at.paste(Image.fromarray(np.clip(a,0,255).astype(np.uint8)).resize((W,H),Image.LANCZOS),(k*W,i*H))
at.save(O+'fans.webp',quality=82,alpha_quality=80,exact=True); info={}
for n,f,ex in(('day','kloofendal_48d_partly_cloudy_puresky',.62),('dusk','belfast_sunset_puresky',.75),('rain','overcast_soil_puresky',.7),('night','rogland_clear_night',1.6)):
    h=cv2.imread(A+f+'.hdr',cv2.IMREAD_UNCHANGED)[...,::-1].astype(np.float64); L=h.mean(2); hh,ww=L.shape; up=L[:hh//2]; y,x=np.unravel_index(cv2.GaussianBlur(up,(0,0),3).argmax(),up.shape); el=(.5-(y+.5)/hh)*np.pi; az=((x+.5)/ww)*2*np.pi; info[n]={'az':round(float(az),3),'el':round(float(el),3),'mean':[round(float(v),4) for v in h[:hh//2].mean((0,1))],'max':round(float(up.max()),1)}
    med=np.median(L[:hh//2]); t=h*ex*.42/max(med,1e-4)*(.25 if n=='night' else 1); t=t*(1+t/9)/(1+t); s=np.where(t<.0031308,t*12.92,1.055*np.clip(t,1e-6,None)**(1/2.4)-.055); s=np.clip(s[:int(hh*.56)],0,1); Image.fromarray((s*255+.5).astype(np.uint8)).resize((2048,int(1024*.56)),Image.LANCZOS).save(O+f'sky_{n}.webp',quality=84)
    e=cv2.resize(np.minimum(h,60*med+8).astype(np.float32),(128,64),interpolation=cv2.INTER_AREA); m=np.maximum(e.max(2),1e-6); q=np.ceil(np.log2(m)); r=np.dstack([np.clip(e/2.**q[...,None]*255,0,255),q+128]).astype(np.uint8); open(O+f'env_{n}.binz','wb').write(gzip.compress(r.tobytes(),9))
def zimg(z,n): return Image.open(io.BytesIO(zipfile.ZipFile(A+z+'.zip').read(n))).convert('RGB')
for g,o in(('Grass004','turf'),('Concrete034','conc')): zimg(g,f'{g}_1K-JPG_Color.jpg').save(O+o+'_c.webp',quality=80); zimg(g,f'{g}_1K-JPG_NormalGL.jpg').save(O+o+'_n.webp',quality=80)
json.dump(info,open(O+'skies.json','w')); print(info); print({f:os.path.getsize(O+f)//1024 for f in sorted(os.listdir(O))}); 
s=[Image.open(O+f'sky_{n}.webp').resize((900,252)) for n in('day','dusk','rain','night')]+[Image.open(O+'turf_c.webp').resize((900,900)).crop((0,0,900,252))]; o=Image.new('RGB',(1800,756)); [o.paste(x,((i%2)*900,(i//2)*252)) for i,x in enumerate(s)]; o.paste(at.resize((900,412)).crop((0,0,900,252)).convert('RGB'),(900,504)); o.save('/private/tmp/claude-501/s/262836539225/scratchpad/pics.png')
