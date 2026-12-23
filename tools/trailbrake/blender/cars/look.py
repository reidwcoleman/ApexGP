"""quick look at a skin without Blender: laid over the drawings, plus a shaded picture. python look.py car"""
import sys,os,importlib,numpy as np
H=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[H,os.path.dirname(H)]
import carkit as K,sheets; from PIL import Image,ImageDraw
def shade(V,N,F,view,W=900,up=None,col=(.75,.12,.08)):
    """a plain z-buffer picture with stripes, to judge how the surface flows"""
    e=np.array(view[0],float); t=np.array(view[1],float); f=t-e; f/=np.linalg.norm(f); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); u=np.cross(r,f); Q=V-e; d=Q@f; k=view[2]*W/d; x=W/2+(Q@r)*k; y=W*.3-(Q@u)*k; Hh=int(W*.6); Z=np.full((Hh,W),1e9); C=np.full((Hh,W,3),.93); X=np.stack([x,y,d],1)[F]; NF=N[F]
    for tri,n in zip(X,NF):
        x0,x1=int(max(0,np.floor(tri[:,0].min()))),int(min(W-1,np.ceil(tri[:,0].max()))); y0,y1=int(max(0,np.floor(tri[:,1].min()))),int(min(Hh-1,np.ceil(tri[:,1].max())))
        if x1<x0 or y1<y0: continue
        (ax,ay,_),(bx,by,_),(cx,cy,_)=tri; D=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
        if abs(D)<1e-9: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); a=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/D; b=((cy-ay)*(gx-cx)+(ax-cx)*(gy-cy))/D; c=1-a-b; m=(a>=-1e-3)&(b>=-1e-3)&(c>=-1e-3); z=a*tri[0,2]+b*tri[1,2]+c*tri[2,2]; m&=z<Z[y0:y1+1,x0:x1+1]
        if not m.any(): continue
        nn=a[...,None]*n[0]+b[...,None]*n[1]+c[...,None]*n[2]; nn/=np.maximum(np.linalg.norm(nn,axis=-1,keepdims=True),1e-9); rf=f-2*(nn@f)[...,None]*nn; s=.5+.5*np.sin(rf[...,1]*34); l=np.clip(nn@np.array([.4,.8,-.45]),0,1); q=np.array(col)*(.25+.6*l[...,None])+.22*(s[...,None]>.5)*np.clip(rf[...,1:2]+.35,0,1); Z[y0:y1+1,x0:x1+1][m]=z[m]; C[y0:y1+1,x0:x1+1][m]=q[m]
    return Image.fromarray((C.clip(0,1)**(1/1.6)*255).astype('u1'))
if __name__=='__main__':
    car=sys.argv[1]; M=importlib.import_module(car); G,row,T=K.skin(M.R,M.ZA,M.ZB,M.K,**getattr(M,'SK',{})); print('grid',G.shape,'box',G.reshape(-1,3).min(0).round(3),G.reshape(-1,3).max(0).round(3))
    O=[]
    for v,(h0,h1,a,b) in dict(side=(-2.4,2.4,0,1.4),top=(-2.4,2.4,-.05,1.05)).items():
        j=dict(side=(2,1),top=(2,0))[v]; L=[G[:,r][:,j] for r in row]+[G[i][:,j] for i in range(0,len(G),20)]; O.append(sheets.grid(car,v,h0,h1,a,b,1800,L,step=.5))
    s=Image.new('RGB',(1800,sum(o.height for o in O))); y=0
    for o in O: s.paste(o,(0,y)); y+=o.height
    s.save(f'/tmp/o_{car}.png'); g=G[::3,::2]; m=K.Mesh(g); V,N,F=K.mirror((m.V,m.N,m.F)); P=[((3.6,1.5,-4.6),(0,.55,-.1),1.15),((3.8,1.3,4.4),(0,.55,.1),1.15)]; I=[shade(V,N,F,p,880) for p in P]; s=Image.new('RGB',(1760,I[0].height)); [s.paste(q,(i*880,0)) for i,q in enumerate(I)]; s.save(f'/tmp/s_{car}.png')
