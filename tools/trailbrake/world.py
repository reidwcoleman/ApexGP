"""ground colours, what the ground is made of, every tree and every building, from geo/. run after track.py"""
from unroll import *; import json,gzip,cv2; from scipy.ndimage import gaussian_filter,maximum_filter,binary_dilation,label
EV=7.
OUT=R+'/public/trailbrake/track/'; K=np.load(D+'track.npz'); na=np.load(D+'naip.npy',mmap_mode='r'); half=lambda a:cv2.resize(np.ascontiguousarray(a).astype('f4'),(4096,4096),interpolation=cv2.INTER_AREA)
rgb=half(na[...,:3]); nir=half(na[...,3]); can=np.load(D+'can.npy'); can4=cv2.resize(can,(4096,4096),interpolation=cv2.INTER_LINEAR); eg=rgb[...,1]*2-rgb[...,0]-rgb[...,2]; lum=rgb.mean(-1); nd=(nir-rgb[...,0])/(nir+rgb[...,0]+1)
u=lambda x,z:(int((z+1024)*2),int((x+1024)*2)); C=K['C']
for nme,(x,z) in dict(road=C[100],road2=C[900],infield=(C[300]+C[900])/2).items(): j,i=u(x,z); print(nme,rgb[j,i].round(),eg[j,i].round(),nd[j,i].round(2))
paved=((eg<9)&(lum>118)&(can4<1.6)).astype('u1'); paved=cv2.morphologyEx(paved,cv2.MORPH_OPEN,np.ones((3,3),'u1')); nl,lb,st,_=cv2.connectedComponentsWithStats(paved,connectivity=4); paved=(st[lb,4]>160)&(lb>0); paved=cv2.morphologyEx(paved.astype('u1'),cv2.MORPH_CLOSE,np.ones((7,7),'u1'))
# cars standing on tarmac are tarmac
f,lb,st,_=cv2.connectedComponentsWithStats(1-paved,connectivity=4); small=st[:,4]<2600; small[0]=False; PK=[]
for k in np.flatnonzero(small):
    a=st[k]
    if a[4]<14: continue
    y,x=np.nonzero(lb[a[1]:a[1]+a[3],a[0]:a[0]+a[2]]==k); ch=can4[a[1]:a[1]+a[3],a[0]:a[0]+a[2]][y,x]; hh=float(np.percentile(ch,75))
    if hh<1.0 or hh>5.2: continue
    (cx,cy),(wd,hg),an=cv2.minAreaRect(np.c_[x+a[0],y+a[1]].astype('f4')); PK.append([round(cx/2-1024,1),round(cy/2-1024,1),round(wd/2,1),round(hg/2,1),round(an,1),round(hh,1)])
print('parked',len(PK),PK[:4]); paved=paved|small[lb]
water=((nd<.02)&(lum<88)&(can4<1.5)).astype('u1'); water=cv2.morphologyEx(water,cv2.MORPH_OPEN,np.ones((5,5),'u1')); nl,lb,st,_=cv2.connectedComponentsWithStats(water); water=((st[lb,4]>250)&(lb>0)).astype('u1')
osm=json.load(open(D+'osm.json'))['elements']; px=lambda e:np.array([[(x+1024)*2,(z+1024)*2] for x,z in (xz(p['lat'],p['lon']) for p in e['geometry'])]).round().astype('i4')
for e in osm:
    if e['tags'].get('natural')=='water': cv2.fillPoly(water,[px(e)],1)
    if e['tags'].get('waterway')=='river': cv2.polylines(water,[px(e)],False,1,14)
    if e['tags'].get('highway') in('secondary','residential','tertiary','primary','service'): cv2.polylines(paved,[px(e)],False,1,{'service':9}.get(e['tags']['highway'],15))
forest=(gaussian_filter((can4>3).astype('f4'),5)); print('t',flush=True); print('paved %.3f water %.4f forest %.2f'%(paved.mean(),water.mean(),(forest>.5).mean()))
soft=lambda m,s=1.:gaussian_filter(m.astype('f4'),s); M=np.stack([soft(paved,.9),forest.clip(0,1),soft(water,1.2)],-1); Image.fromarray((cv2.resize(M,(2048,2048),interpolation=cv2.INTER_AREA)*255).astype('u1')).save(OUT+'mask.webp',quality=90)
# clean colour: no trees, no shadows of trees, no cars; grass filled in from the grass around it
grass=(can4<1.)&(paved==0)&(water==0)&(lum>95)&(eg>4); gm=binary_dilation(~grass,iterations=2); w=(~gm).astype('f4'); fill=np.zeros_like(rgb); left=np.ones(w.shape,'f4')
def blur(a,s):
    k=1 if s<4 else 2 if s<10 else 8 if s<50 else 32
    if k==1: return cv2.GaussianBlur(a,(0,0),s)
    return cv2.resize(cv2.GaussianBlur(cv2.resize(a,(4096//k,4096//k),interpolation=cv2.INTER_AREA),(0,0),s/k),(4096,4096),interpolation=cv2.INTER_LINEAR)
for s in (1.2,5,20,80,300):
    ww=blur(w,s); c=blur(rgb*w[...,None],s)/np.maximum(ww,1e-4)[...,None]; a=np.clip(ww*6,0,1)*left; fill+=c*a[...,None]; left-=a
fill+=left[...,None]*np.array([130,138,95.]); P=(paved>0); 
wp=(P&(lum>125)).astype('f4'); g1=blur(wp,1.); pc=blur(rgb*wp[...,None],1.)/np.maximum(g1,1e-3)[...,None]; g2=np.clip(g1*4,0,1)[...,None]; pc=pc*g2+(1-g2)*blur(rgb*wp[...,None],20)/np.maximum(blur(wp,20),1e-3)[...,None]; k=soft(paved,.8)[...,None]; col=fill*(1-k)+pc*k; Image.fromarray(col.clip(0,255).astype('u1')).save(OUT+'ground.webp',quality=84,method=2)
far=np.load(D+'far.npy',mmap_mode='r'); fc=cv2.resize(np.ascontiguousarray(far[...,:3]),(2048,2048),interpolation=cv2.INTER_AREA); Image.fromarray(fc).save(OUT+'far.webp',quality=82)
# trees: the tops in the laser scan; evergreen if still green in the winter photograph
win=np.asarray(Image.open(D+'win.png')).astype('f4'); wg=gaussian_filter(win[...,1]*2-win[...,0]-win[...,2],2); bl=np.zeros((4096,4096),'u1'); B=[]
dem=K['dem']
for e in osm:
    if 'building' in e['tags'] and len(e['geometry'])>3:
        q=px(e); 
        if (q<4).any() or (q>4090).any(): continue
        cv2.fillPoly(bl,[q],1); m=np.zeros((4096,4096),'u1')[:1]; r=cv2.minAreaRect(q.astype('f4')); (cx,cy),(wd,hg),an=r; x0,y0,x1,y1=q[:,0].min(),q[:,1].min(),q[:,0].max()+1,q[:,1].max()+1; h=float(np.percentile(can4[y0:y1,x0:x1],70)); B.append([round(cx/2-1024,1),round(cy/2-1024,1),round(wd/2,1),round(hg/2,1),round(an,1),round(min(max(h,2.6),14),1)])
bd=binary_dilation(bl,iterations=4); c1=gaussian_filter(can,.9); pk=(c1==maximum_filter(c1,size=5))&(can>3.2); pk&=cv2.resize(bd.astype('u1'),(2048,2048),interpolation=cv2.INTER_NEAREST)==0
j,i=np.nonzero(pk); x=i-1023.5; z=j-1023.5; h=can[j,i]; g=cKD=None
from scipy.spatial import cKDTree
d,ci=cKDTree(C).query(np.c_[x,z]); t=np.abs(d); ok=(h<45)&(t>np.maximum(K['WL'],K['WR'])[ci]+3.); br=[1755,1782]; ok&=~((ci>br[0])&(ci<br[1])&(t<16)); x,z,h,d=[q[ok] for q in(x,z,h,d)]; ew=wg[((z+1024)*2).astype(int).clip(0,4095),((x+1024)*2).astype(int).clip(0,4095)]; print('winter green pct',np.percentile(ew,[5,25,50,75,90,97]).round(1)); ever=ew>EV
nn=cKDTree(np.c_[x,z]).query(np.c_[x,z],k=5)[0][:,1:].mean(1); rad=np.clip(np.minimum(nn*.75,h*.42),1.2,8); rng=np.random.default_rng(3); T=np.c_[x+rng.uniform(-.4,.4,len(x)),z+rng.uniform(-.4,.4,len(x)),h,rad,ever,d]
print('trees',len(T),'evergreen %.2f'%ever.mean(),'within 60 m of the road',(d<60).sum(),'buildings',len(B),B[:2])
tc=rgb[((z+1024)*2).astype(int).clip(0,4095),((x+1024)*2).astype(int).clip(0,4095)]; o=np.zeros(len(T),dtype=[('x','<i2'),('z','<i2'),('h','u1'),('r','u1'),('k','u1'),('g','u1')]); o['x']=np.round(T[:,0]*16); o['z']=np.round(T[:,1]*16); o['h']=np.round(h*5).clip(0,255); o['r']=np.round(rad*20).clip(0,255); o['k']=ever; o['g']=gaussian_filter(lum,2)[((z+1024)*2).astype(int).clip(0,4095),((x+1024)*2).astype(int).clip(0,4095)]; o=o[np.argsort(d)]
open(OUT+'trees.gz','wb').write(gzip.compress(b''.join(o[k].tobytes() for k in o.dtype.names),9)); json.dump(dict(houses=B,parked=PK),open(OUT+'houses.json','w'),separators=(',',':'))
for f in sorted(os.listdir(OUT)): print(f,os.path.getsize(OUT+f)//1024,'KB')
a=Image.open(OUT+'ground.webp').crop((1000,1300,3100,2700)).resize((1050,700)); b=Image.open(OUT+'mask.webp').crop((500,650,1550,1350)); q=Image.new('RGB',(2100,700)); q.paste(a,(0,0)); q.paste(b,(1050,0)); q.save('/tmp/m.jpg')
