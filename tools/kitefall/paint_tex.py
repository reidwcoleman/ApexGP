"""Packs the surfaces Blender made (blender/textures.py) for the game: a light painter's touch, each layer's mean brought to 0.5 linear
(the game multiplies by a tint), normals and roughness worked out from the height. Two layers to a row, 1024 a layer, with a 512 copy
(_s) for small machines.   python3 tools/kitefall/paint_tex.py <the folder textures.py wrote to>"""
import os,sys; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
SRC=os.path.expanduser(sys.argv[1]); OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/kitefall/'); S=1024
#  name, metres a tile covers (shared.ts TILE), contrast, chroma kept, normal strength, roughness
L=[('grass',3,.8,.5,.5,.95),('rock',5,1.1,.6,1,.9),('sand',4,.9,.5,.7,.95),('dirt',3,.8,.6,.8,.95),('cobble',2.6,1,.5,1,.8),('leaves',3,.9,.5,.6,.95),
('plaster',3,1,.5,.9,.9),('planks',1.9,1,.7,1,.8),('wood',1.4,1,.6,.8,.7),('brick',1.9,1,.4,1,.85),('stone',2.4,1,.8,1,.88),('tiles',2.6,1,.6,.9,.8),
('slate',2.8,1,.7,1,.7),('thatch',1.8,.9,.6,.7,.95),('ribs',1.8,1,.6,1,.5),('plate',1.6,1,.3,.6,.5),('cloth',1.2,1,.3,.8,.85),('bark',1.4,1.1,.6,1,.95),('strata',7,1.1,.7,1,.9)]
srgb=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-.055)
def wrap(a,f,p=64): b=f(cv2.copyMakeBorder(a,p,p,p,p,cv2.BORDER_WRAP)); return b[p:-p,p:-p]
def kuwahara(im,r):
    def go(a):
        k=r+1; best=0; bv=0; kern=cv2.getGaussianKernel(2*k+1,k*.55); kern=kern@kern.T; yy,xx=np.mgrid[-k:k+1,-k:k+1]; th=np.arctan2(yy,xx)
        for ang in range(8):
            d=np.abs(np.angle(np.exp(1j*(th-ang*np.pi/4)))); w=kern*(d<np.pi/4+.1); w[k,k]=kern[k,k]; w/=w.sum(); m=cv2.filter2D(a,-1,w); v=(cv2.filter2D(a*a,-1,w)-m*m).sum(2); q=1/(1+np.clip(v*65025,0,None)**2*.0004+1e-6); best=best+m*q[...,None]; bv=bv+q
        return best/bv[...,None]
    return wrap(im,go)
def one(q):
    name,met,con,chroma,ns,rough=q
    a=cv2.imread(f'{SRC}/{name}_col.exr',cv2.IMREAD_UNCHANGED).astype(np.float32); h=cv2.imread(f'{SRC}/{name}_hgt.exr',cv2.IMREAD_UNCHANGED); h=(h if h.ndim==2 else h[...,0]).astype(np.float32)
    a=kuwahara(np.clip(a,0,2),2); lum=(a*np.float32([.0722,.7152,.2126])).sum(2,keepdims=True)
    # what lies low sees less sky, and edges that stand up have been rubbed pale
    ao=0
    for s,k in((3,1.0),(9,.8),(24,.5)): ao=ao+k*np.clip((wrap(h,lambda b:cv2.GaussianBlur(b,(0,0),s),80)-h)/(h.std()+1e-5),-.6,2)
    v=lum/lum.mean(); v=np.clip(v,.05,4)**con*np.clip(1-.16*ao,.35,1.25)[...,None]; v/=v.mean(); v=np.clip(np.where(v>1.45,1.45+(v-1.45)*.5,v)*.5,.03,1)
    ch=a/np.maximum(lum,1e-3); ch=1+(ch/ch.mean((0,1))-1)*chroma; col=np.clip(v*np.clip(ch,.3,2.5),0,1)
    for _ in range(2): col=np.clip(col*.5/col.mean(),0,1)
    g=wrap(h,lambda b:cv2.GaussianBlur(b,(0,0),.8)); k=ns*S/8*1.0   # the height is in tiles: rise over run as it stands
    gx=wrap(g,lambda b:cv2.Sobel(b,cv2.CV_32F,1,0,ksize=3))*k; gy=wrap(g,lambda b:cv2.Sobel(b,cv2.CV_32F,0,1,ksize=3))*k
    n=np.dstack([-gx,gy,np.ones_like(gx)]); n/=np.linalg.norm(n,axis=2,keepdims=True); rg=np.clip(rough+(.5-col.mean(2))*.3,.1,1)
    seam=max(np.abs(col[0]-col[-1]).mean(),np.abs(col[:,0]-col[:,-1]).mean())/(np.abs(col[1:]-col[:-1]).mean()+1e-4)
    print(f'{name:8} mean {col.mean():.3f}  slope {np.hypot(gx,gy).mean():.2f}  seam {seam:.1f}x its own grain',flush=True)
    return (srgb(col)*255).round().astype(np.uint8),(np.dstack([rg,n[...,1]*.5+.5,n[...,0]*.5+.5])*255).round().astype(np.uint8)
with ThreadPoolExecutor(6) as ex: R=list(ex.map(one,L))
R.append((np.full((S,S,3),int(srgb(np.array(.5))*255),np.uint8),np.dstack([np.full((S,S),200,np.uint8),np.full((S,S),128,np.uint8),np.full((S,S),128,np.uint8)])))
for k,f,qa in((0,'surf_c',84),(1,'surf_n',86)):
    im=np.vstack([np.hstack([R[i][k],R[i+1][k]]) for i in range(0,20,2)])
    cv2.imwrite(OUT+f+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,qa]); cv2.imwrite(OUT+f+'_s.webp',cv2.resize(im,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,qa])
    print(f,os.path.getsize(OUT+f+'.webp')//1024,'KB; small',os.path.getsize(OUT+f+'_s.webp')//1024,'KB')
    if len(sys.argv)>2: cv2.imwrite(sys.argv[2]+f+'.jpg',np.vstack([np.hstack([cv2.resize(R[r*5+c][k],(300,300),interpolation=cv2.INTER_AREA) for c in range(5)]) for r in range(4)]))
