"""Kitefall's textures: CC0 Poly Haven scans (~/Kitefall-src/tex) repainted with a Kuwahara brush,
normalised so every layer's mean is 0.5 linear (the game multiplies by a tint), packed as two strips
(colour; normal xy + roughness) that the game uploads as texture arrays."""
import cv2, glob, os, numpy as np
SRC=os.path.expanduser('~/Kitefall-src/tex/'); OUT=os.path.join(os.path.dirname(__file__),'../../public/kitefall/')
S=512
#  name, scan, brush radius, contrast, chroma kept, normal strength, roughness, rotate
L=[('grass','leafy_grass',3,.75,.35,1.2,.95,0),('rock','rock_face_03',6,1.25,.35,2.6,.9,0),('sand','coast_sand_01',3,.7,.3,1.0,.95,0),
('dirt','stony_dirt_path',4,.6,.5,1.6,.95,0),('cobble','cobblestone_floor_08',4,1.15,.7,2.4,.8,0),('leaves','forest_leaves_03',3,.7,.7,1.6,.95,0),
('plaster','painted_plaster_wall',5,2.0,.5,1.2,.9,0),('planks','brown_planks_05',4,1.3,.7,2.2,.8,0),('wood','wood_table_001',4,.75,.5,1.2,.7,0),
('brick','red_brick_03',4,.9,.6,2.2,.85,0),('stone','sandstone_blocks_05',5,1.2,.8,2.4,.88,0),('tiles','clay_roof_tiles_02',4,.95,.5,2.4,.8,0),
('slate','roof_slates_03',4,1.3,.8,2.0,.7,0),('thatch','thatch_roof_angled',3,1.0,.5,1.8,.95,0),('ribs','rusty_metal',4,1.1,.35,2.4,.45,0),
('plate','metal_plate',4,.7,.2,2.0,.5,0),('cloth','fabric_leather_02',4,1.4,.3,1.0,.85,0),('bark','bark_willow',5,1.1,.5,2.6,.95,0),('strata','cliff_side',6,1.1,.45,2.6,.9,0)]
def load(n,k):
    f=glob.glob(SRC+n+'/'+k+'.*'); return cv2.imread(f[0]) if f else None
def kuwahara(im,r):
    p=r*2; a=cv2.copyMakeBorder(im,p,p,p,p,cv2.BORDER_WRAP).astype(np.float32)
    k=r+1; best=None; bv=None
    kern=cv2.getGaussianKernel(2*k+1,k*.55)@cv2.getGaussianKernel(2*k+1,k*.55).T
    for ang in range(8):
        yy,xx=np.mgrid[-k:k+1,-k:k+1]; th=np.arctan2(yy,xx); d=np.abs(np.angle(np.exp(1j*(th-ang*np.pi/4))))
        w=kern*(d<np.pi/4+.1); w[k,k]=kern[k,k]; w/=w.sum()
        m=cv2.filter2D(a,-1,w); v=(cv2.filter2D(a*a,-1,w)-m*m).sum(2)
        q=1/(1+np.clip(v,0,None)**2*.0004+1e-6)
        if best is None: best=m*q[...,None]; bv=q
        else: best+=m*q[...,None]; bv+=q
    o=best/bv[...,None]; return o[p:-p,p:-p]
lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
srgb=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-.055)
cs=[];ns=[]
for name,scan,r,con,chroma,ns_,rough,rot in L:
    im=cv2.resize(load(scan,'diff'),(S,S),interpolation=cv2.INTER_AREA)
    p=kuwahara(kuwahara(im,r),max(2,r-1))/255.
    a=lin(p); lum=(a*[.0722,.7152,.2126]).sum(2,keepdims=True)
    big=cv2.GaussianBlur(cv2.copyMakeBorder(lum,128,128,128,128,cv2.BORDER_WRAP),(0,0),60)[128:-128,128:-128]
    if big.ndim==2: big=big[...,None]
    v=(lum/(big*.7+lum.mean()*.3)); v=np.clip(v,.05,4)**con; v/=v.mean()
    v=np.where(v>1,1+(v-1)*.75,v); v=np.clip(v*.5,.06,.95); v*=.5/v.mean()
    ch=a/np.maximum(lum,1e-4); ch=1+(ch/ch.mean((0,1))-1)*chroma
    col=np.clip(v*ch,0,1)
    # a painter's light edge: brighten along ridges of the value image
    h=cv2.GaussianBlur(cv2.copyMakeBorder(v[...,0].astype(np.float32),16,16,16,16,cv2.BORDER_WRAP),(0,0),1.6)
    disp=load(scan,'disp')
    if disp is not None:
        d=cv2.resize(disp[...,0],(S,S),interpolation=cv2.INTER_AREA).astype(np.float32)/255; d=(d-d.mean())/(d.std()+1e-4)*.1
        h=h*.35+cv2.GaussianBlur(cv2.copyMakeBorder(d,16,16,16,16,cv2.BORDER_WRAP),(0,0),1.8)
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)[16:-16,16:-16]/8; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)[16:-16,16:-16]/8
    ridge=cv2.GaussianBlur(h,(0,0),1.2)-cv2.GaussianBlur(h,(0,0),5); ridge=ridge[16:-16,16:-16]
    col=np.clip(col*(1+np.clip(ridge*4,-.35,.45))[...,None],0,1); col*=.5/max(col.mean(),.01); col=np.clip(col,0,1)
    n=np.dstack([-gx*ns_*14,gy*ns_*14,np.ones_like(gx)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    rg=np.clip(rough+(.5-col.mean(2))*.25,.1,1)
    cs.append((srgb(col)*255).round().astype(np.uint8)); ns.append((np.dstack([rg,n[...,1]*.5+.5,n[...,0]*.5+.5])*255).round().astype(np.uint8))
cs.append(np.full((S,S,3),int(srgb(np.array(.5))*255),np.uint8)); ns.append(np.dstack([np.full((S,S),200,np.uint8),np.full((S,S),128,np.uint8),np.full((S,S),128,np.uint8)]))
cv2.imwrite(OUT+'tex_c.webp',np.vstack(cs),[cv2.IMWRITE_WEBP_QUALITY,86]); cv2.imwrite(OUT+'tex_n.webp',np.vstack(ns),[cv2.IMWRITE_WEBP_QUALITY,88])
g=[np.hstack([cs[i],ns[i]]) for i in range(len(cs))]
while len(g)%5: g.append(np.zeros_like(g[0]))
cv2.imwrite('/private/tmp/claude-501/s/595209262549/scratchpad/paint.jpg',cv2.resize(np.vstack([np.hstack(g[i:i+5]) for i in range(0,len(g),5)]),None,fx=.4,fy=.4,interpolation=cv2.INTER_AREA))
print([l[0] for l in L]+['plain'],os.path.getsize(OUT+'tex_c.webp'),os.path.getsize(OUT+'tex_n.webp'))
