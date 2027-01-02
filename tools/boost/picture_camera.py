# Where a picture of a real arena was taken from, off the boost pads seen in it (sim cm -> pixels of a 1920 x 1080
# picture): edit `pts`, run it, and give __boost.debugCam(pos, look, vfov) what it prints. A point of the picture then
# lies along basis(p)'s ray, so anything whose height is known can be placed.   python3 tools/boost/picture_camera.py
import numpy as np, sys
def basis(p):
    F=np.array([np.cos(p[4])*np.cos(p[3]),np.cos(p[4])*np.sin(p[3]),np.sin(p[4])]); R=np.cross(F,[0,0,1]); R/=np.linalg.norm(R); U=np.cross(R,F)
    c,s=np.cos(p[6]),np.sin(p[6]); return F,c*R+s*U,-s*R+c*U
def proj(p,W):
    F,R,U=basis(p); d=W-p[:3]; z=d@F; return np.stack([960+p[5]*(d@R)/z,540-p[5]*(d@U)/z],1)
def solve(W,I,rng,n=150,fix=None):
    best=None; sc=np.array([100,100,100,.01,.01,20,.01])
    for t in range(n):
        p=np.array([rng.uniform(-14000,-4000),rng.uniform(-12000,2000),rng.uniform(2000,9000),rng.uniform(-.3,1.6),rng.uniform(-.8,-.1),rng.uniform(450,1500),0.])
        lam=1e-2; e=(proj(p,W)-I).ravel()
        for it in range(200):
            J=np.stack([((proj(p+sc*np.eye(7)[k]*.01,W)-I).ravel()-e)/.01 for k in range(7)],1)
            if 1: J[:,6]*=ROLL
            A=J.T@J; st=np.linalg.solve(A+lam*np.eye(7)*np.trace(A)/7,-J.T@e); q=p+st*sc; e2=(proj(q,W)-I).ravel()
            if np.isfinite(e2).all() and e2@e2<e@e: p,e,lam=q,e2,max(lam/3,1e-12)
            else: lam*=4
            if lam>1e9: break
        if best is None or e@e<best[0]: best=(e@e,p)
    return best
ROLL=0
pts={(3072,4096):(860.8,475.6),(3584,0):(980.8,490.9),(0,0):(913.6,532.6),(-3072,-4096):(1002.5,624),(3072,-4096):(1107,523)}
W=np.array([[*k,40.] for k in pts]); W[2,2]=0; I=np.array(list(pts.values()))
er,p=solve(W,I,np.random.default_rng(3))
F,R,U=basis(p); print('err',er**.5,'pos',p[:3].round(),'deg',np.degrees(p[[3,4,6]]).round(1),'hfov',np.degrees(2*np.arctan(960/p[5])).round(1),'vfov',np.degrees(2*np.arctan(540/p[5])).round(1),'look',(p[:3]+F*9000).round()); print((proj(p,W)-I).round(1).tolist())
