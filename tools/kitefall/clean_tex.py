"""The clean look: Kitefall's twenty surfaces as a cartoon has them, crisp shapes in flat colour with hardly any grain.
Laid things (brick, blocks, shingles, boards, paving) are drawn here from their own sums; grown things start from the surfaces that
textures.py and paint_tex.py made and have most of their noise taken out. Every layer's mean is 0.5 linear (the game multiplies by a tint).
python3 tools/kitefall/clean_tex.py [contact sheet.jpg]   ->  public/kitefall/clean_c.webp, clean_n.webp and a half-size copy of each (_s)
The painted originals it starts from are tools/kitefall/painted_c.webp and painted_n.webp."""
import os,sys,cv2,numpy as np
H=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(H,'../../public/kitefall/'); S=1024
NAMES='grass rock sand dirt cobble leaves plaster planks wood brick stone tiles slate thatch ribs plate cloth bark strata plain'.split()
lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); srgb=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-.055)
oc=cv2.imread(os.path.join(H,'painted_c.webp')); on=cv2.imread(os.path.join(H,'painted_n.webp'))
def layer(im,i): r,c=divmod(i,2); return im[r*S:(r+1)*S,c*S:(c+1)*S].astype(np.float32)/255
yy,xx=np.mgrid[0:S,0:S].astype(np.float32); U=(xx+.5)/S; V=(yy+.5)/S
def wrap(a,f,p=96): b=f(cv2.copyMakeBorder(a,p,p,p,p,cv2.BORDER_WRAP)); return b[p:-p,p:-p]
def blur(a,s): return wrap(a,lambda b:cv2.GaussianBlur(b,(0,0),s),min(400,int(s*4)+4))
def fog(seed,n,o=3):
    """soft noise that meets itself at the edges, -1 to 1"""
    r=np.random.RandomState(seed); v=0; a=1; t=0
    for k in range(o):
        m=n*2**k; g=r.rand(m,m).astype(np.float32); g=np.pad(g,((2,2),(2,2)),mode='wrap'); z=cv2.resize(g,None,fx=S/m,fy=S/m,interpolation=cv2.INTER_CUBIC); q=int(2*S/m); v=v+a*(z[q:q+S,q:q+S]*2-1); t+=a; a*=.5
    return v/t
def courses(rows,cols,gap,bev,seed,off=.5,round_=.0):
    """blocks laid in courses. -> how far in from the block's edge (0 in the joint, 1 on its face), and a number of its own"""
    r=np.random.RandomState(seed); y=V*rows; j=np.floor(y).astype(int)%rows; x=U*cols+off*(j%2); i=np.floor(x).astype(int)%cols; fx=x-np.floor(x); fy=y-np.floor(y); w=1/cols; h=1/rows
    dx=np.minimum(fx,1-fx)*w; dy=np.minimum(fy,1-fy)*h
    if round_: q=np.clip(round_-dx,0,None); p=np.clip(round_-dy,0,None); d=round_-np.hypot(q,p); d=np.where((dx<round_)&(dy<round_),d,np.minimum(dx,dy))
    else: d=np.minimum(dx,dy)
    return np.clip((d-gap)/bev,0,1),r.rand(rows,cols).astype(np.float32)[j,i],fy
sm=lambda t:t*t*(3-2*t)
def soft(i,keep,nkeep,big=.0,seed=0):
    """an old surface with its grain turned down"""
    a=lin(layer(oc,i)); m=a.mean((0,1)); c=m+(wrap(a,lambda b:cv2.bilateralFilter(b,9,.18,5))-m)*keep; c=c*(1+big*fog(seed+i,3)[...,None]); n=layer(on,i); q=n[...,1:]*2-1; z=np.sqrt(np.clip(1-(q**2).sum(2),.05,1)); q=q*nkeep/z[...,None]; return c,q[...,1],q[...,0],n[...,0]
def made(v,h,ns,rough,chroma=None):
    c=np.repeat(v[...,None],3,2)
    if chroma is not None: c=c*chroma
    g=blur(h.astype(np.float32),1.0); k=ns*S/8; gx=wrap(g,lambda b:cv2.Sobel(b,cv2.CV_32F,1,0,ksize=3))*k; gy=wrap(g,lambda b:cv2.Sobel(b,cv2.CV_32F,0,1,ksize=3))*k; return c,-gx,gy,np.full((S,S),rough,np.float32)
R={}
R["grass"]=soft(0,.34,.4,.06); R['rock']=soft(1,.45,.6,.06); R['sand']=soft(2,.4,.5,.05); R["leaves"]=soft(5,.4,.5); R['thatch']=soft(13,.6,.7); R['cloth']=soft(16,.25,.35); R['bark']=soft(17,.6,.8); R['strata']=soft(18,.55,.75,.05); R['ribs']=soft(14,.6,1); R['plate']=soft(15,.3,.35)
# a road: fine even asphalt, a touch lighter where it's worn
g=np.random.RandomState(3).rand(S,S).astype(np.float32); g=blur(g,1.1); g=(g-g.mean())/g.std(); R['dirt']=made(.5*(1+.035*g+.05*fog(4,4)),g*.0006,.5,.9)
# paving: big square slabs with a fine joint
f,k,_=courses(4,4,.0022,.005,5,off=0,round_=.006); f=sm(f); R['cobble']=made(.5*(.66+.34*f)*(1+.09*(k-.5)+.03*fog(6,6)),f*.004,1,.8)
# render: flat, with a slow unevenness
R['plaster']=made(.5*(1+.045*fog(7,3,2)+.02*fog(8,24,2)),fog(9,40,2)*.0006,.7,.9)
# boards: six to a tile, a shadow under each, one or two long soft streaks
n=6; y=V*n; j=np.floor(y).astype(int)%n; fy=y-np.floor(y); r=np.random.RandomState(10).rand(n).astype(np.float32)[j]; d=np.minimum(fy,1-fy)/n; f=sm(np.clip((d-.0016)/.006,0,1)); st=cv2.resize(np.random.RandomState(11).rand(160,7).astype(np.float32),(S,S),interpolation=cv2.INTER_CUBIC); st=blur(st,2)-.5
ends=np.ones((S,S),np.float32)
for q in range(n): e=(q*.37+.13)%1; dx=np.abs(((U-e+.5)%1)-.5); ends=np.where(j==q,np.clip((dx-.0014)/.003,0,1),ends)
f=f*sm(ends); R['planks']=made(.5*(.5+.5*f)*(1+.11*(r-.5)+.1*st),f*.0042,1,.8)
st=np.repeat(blur(cv2.resize(np.tile(np.random.RandomState(12).rand(1,90),(8,1)).astype(np.float32),(S,S),interpolation=cv2.INTER_CUBIC),2)[:1],S,0); st=st-st.mean()
R['wood']=made(.5*(1+.13*st),st*.0006,.8,.7)
# brick: even courses, pale mortar, each brick a little its own
f,k,_=courses(12,4,.0042,.006,13,round_=.006); m=f<=0; f=sm(f); v=.5*(.9+.2*(k-.5))*(.88+.12*f); v=np.where(f<.5,.5*1.16*(1-.28*sm(np.clip(f*2,0,1))),v); R['brick']=made(v*(1+.02*fog(14,16,2)),f*.005,1,.85)
# dressed stone: big clean blocks
f,k,_=courses(6,3,.0035,.009,15,round_=.012); f=sm(f); R['stone']=made(.5*(.6+.4*f)*(1+.13*(k-.5)+.04*fog(16,8)),f*.006,1,.88)
# shingles: each row lies on the one below, so its foot throws a line of shade
def shingle(rows,cols,seed,arc):
    r=np.random.RandomState(seed); y=V*rows; j=np.floor(y).astype(int)%rows; x=U*cols+.5*(j%2); i=np.floor(x).astype(int)%cols; fx=x-np.floor(x); fy=y-np.floor(y); k=r.rand(rows,cols).astype(np.float32)[j,i]; foot=.9-arc*(fx*2-1)**2; side=np.clip(np.minimum(fx,1-fx)/cols/.004,0,1); under=fy>foot; up=np.where(under,(fy-foot)/(1-foot+arc),fy/np.maximum(foot,.01))
    h=np.where(under,0,.25+.75*up); v=np.where(under,.52+.2*up,(.84+.22*up)*(.8+.2*sm(side))); edge=np.clip(1-np.abs(fy-foot+.05)/.05,0,1)*(~under); return made(.5*v*(1+.12*(k-.5)+.1*edge),blur((h*side).astype(np.float32),1.2)*.009,1,.8)
R['tiles']=shingle(8,7,17,.2); R['slate']=shingle(9,5,18,.0)
one=np.ones((S,S),np.float32); R['plain']=(np.full((S,S,3),.5,np.float32),one*0,one*0,one*.78)
C=[];N=[]
for nme in NAMES:
    c,gx,gy,ro=R[nme]; c=np.clip(c,.004,1)
    for _ in range(3): c=np.clip(c*.5/c.mean(),0,1)
    l=np.sqrt(gx**2+gy**2+1); C.append((srgb(c)*255).round().astype(np.uint8)); N.append((np.clip(np.dstack([ro,gy/l*.5+.5,gx/l*.5+.5]),0,1)*255).round().astype(np.uint8)); print(f'{nme:8} contrast {c.mean(2).std():.3f} slope {np.hypot(gx,gy).mean():.2f}')
for L,f,qa in((C,'clean_c',86),(N,'clean_n',86)):
    im=np.vstack([np.hstack([L[i],L[i+1]]) for i in range(0,20,2)])
    cv2.imwrite(OUT+f+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,qa]); cv2.imwrite(OUT+f+'_s.webp',cv2.resize(im,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,qa]); print(f,os.path.getsize(OUT+f+'.webp')//1024,'KB')
if len(sys.argv)>1: cv2.imwrite(sys.argv[1],np.vstack([np.hstack([cv2.resize(C[r*5+c],(360,360),interpolation=cv2.INTER_AREA) for c in range(5)]) for r in range(4)]))
