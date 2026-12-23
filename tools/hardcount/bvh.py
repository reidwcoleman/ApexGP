"""Read CMU captures (assets-src/cmu/*.bvh, Bruce Hahne's conversion: 120 Hz, first frame a T-pose) and put them on Hard Count's 24-bone body."""
import numpy as np, os
SRC=os.path.expanduser('~/ApexGP/assets-src/cmu/')
# the game's bones: name, parent, the CMU joint that turns it, rest position (m, Y up, facing +Z, left is +X), from the base body
J=[('hips',-1,'Hips',(0,.949,-.043)),('spine1',0,'LowerBack',(0,1.072,-.007)),('spine2',1,'Spine',(0,1.178,.004)),('chest',2,'Spine1',(0,1.311,.007)),('neck',3,'Neck1',(0,1.52,-.041)),('head',4,'Head',(0,1.60,-.017)),
 ('clavL',3,'LeftShoulder',(.031,1.495,.033)),('uarmL',6,'LeftArm',(.212,1.456,-.065)),('farmL',7,'LeftForeArm',(.463,1.456,-.073)),('handL',8,'LeftHand',(.706,1.456,-.065)),('fingL',9,None,(.80,1.45,-.055)),
 ('clavR',3,'RightShoulder',(-.031,1.495,.033)),('uarmR',11,'RightArm',(-.212,1.456,-.065)),('farmR',12,'RightForeArm',(-.463,1.456,-.073)),('handR',13,'RightHand',(-.706,1.456,-.065)),('fingR',14,None,(-.80,1.45,-.055)),
 ('thighL',0,'LeftUpLeg',(.114,.971,-.036)),('shinL',16,'LeftLeg',(.114,.542,-.036)),('footL',17,'LeftFoot',(.114,.086,-.088)),('toeL',18,'LeftToeBase',(.114,.015,.055)),
 ('thighR',0,'RightUpLeg',(-.114,.971,-.036)),('shinR',20,'RightLeg',(-.114,.542,-.036)),('footR',21,'RightFoot',(-.114,.086,-.088)),('toeR',22,'RightToeBase',(-.114,.015,.055))]
N=len(J); PAR=[j[1] for j in J]; REST=np.array([j[3] for j in J]); OFF=np.array([REST[i]-(REST[PAR[i]] if PAR[i]>=0 else 0) for i in range(N)])
MIR=[0,1,2,3,4,5,11,12,13,14,15,6,7,8,9,10,20,21,22,23,16,17,18,19]
def qmul(a,b):
    w,x,y,z=np.moveaxis(a,-1,0);W,X,Y,Z=np.moveaxis(b,-1,0)
    return np.stack([w*W-x*X-y*Y-z*Z,w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W],-1)
def qinv(a): return a*np.array([1,-1,-1,-1])
def qrot(q,v):
    v=np.broadcast_to(v,q.shape[:-1]+(3,)); u=q[...,1:]; t=2*np.cross(u,v); return v+q[...,:1]*t+np.cross(u,t)
def axq(ax,a): q=np.zeros(np.shape(a)+(4,)); q[...,0]=np.cos(a/2); q[...,1+ax]=np.sin(a/2); return q
def yaw(a): return axq(1,np.asarray(a,float))
def between(a,b):
    a=a/np.linalg.norm(a,axis=-1,keepdims=True); b=b/np.linalg.norm(b,axis=-1,keepdims=True)
    q=np.concatenate([1+(a*b).sum(-1,keepdims=True),np.cross(a,b)],-1); return q/np.linalg.norm(q,axis=-1,keepdims=True)
_c={}
def read(name):
    if name in _c: return _c[name]
    L=open(SRC+name+'.bvh').read().split('MOTION'); names=[];par=[];off=[];ch=[];st=[];last=-1;end=False
    for l in L[0].split('\n'):
        t=l.split()
        if not t: continue
        if t[0] in('ROOT','JOINT'): names.append(t[1]);par.append(st[-1] if st else -1);last=len(names)-1;end=False
        elif t[0]=='End': end=True
        elif t[0]=='{': st.append(-2 if end else last)
        elif t[0]=='}':
            if st.pop()==-2: end=False
        elif t[0]=='OFFSET' and not end: off.append([float(x) for x in t[1:4]])
        elif t[0]=='CHANNELS': ch.append(t[2:])
    D=np.array([l.split() for l in L[1].strip().split('\n')[2:] if l.strip()],dtype=float); G=[None]*len(names);P=[None]*len(names);k=0
    for i,c in enumerate(ch):
        q=np.tile([1.,0,0,0],(len(D),1));p=np.tile(off[i],(len(D),1)).astype(float)
        for a in c:
            v=D[:,k];k+=1
            if a.endswith('position'): p[:,'XYZ'.index(a[0])]=v+(0 if par[i]<0 else off[i]['XYZ'.index(a[0])])
            else: q=qmul(q,axq('XYZ'.index(a[0]),np.radians(v)))
        if par[i]<0: G[i]=q;P[i]=p
        else: G[i]=qmul(G[par[i]],q);P[i]=P[par[i]]+qrot(G[par[i]],p)
    _c[name]=(names,G,P); return _c[name]
def clip(name,fps=30):
    """-> hips position (T,3), world turns of every bone (T,N,4) against the T-pose, at fps"""
    names,G,P=read(name); ix={n:i for i,n in enumerate(names)}; st=int(round(120/fps)); T=len(G[0]); fr=np.arange(1,T,st)
    leg=np.linalg.norm(P[ix['LeftUpLeg']][0]-P[ix['LeftFoot']][0]); s=.887/leg
    # the T-pose isn't perfectly like ours: the source's own bone directions in frame 0 are matched to the game's rest directions
    kid={'uarmL':('LeftArm','LeftForeArm'),'farmL':('LeftForeArm','LeftHand'),'uarmR':('RightArm','RightForeArm'),'farmR':('RightForeArm','RightHand'),'thighL':('LeftUpLeg','LeftLeg'),'shinL':('LeftLeg','LeftFoot'),'thighR':('RightUpLeg','RightLeg'),'shinR':('RightLeg','RightFoot')}
    out=np.zeros((len(fr),N,4)); nm=[j[0] for j in J]
    for i,j in enumerate(J):
        if j[2] is None: out[:,i]=out[:,PAR[i]]; continue
        g=G[ix[j[2]]]; q=qmul(g[fr],qinv(g[0]))
        if j[0] in kid:
            a,b=kid[j[0]]; d=P[ix[b]][0]-P[ix[a]][0]; r=OFF[i+1]; q=qmul(q,between(r,d))
        if j[0]=='handL' or j[0]=='handR': q=out[:,PAR[i]].copy()
        out[:,i]=q
    hp=P[ix['Hips']][fr]*s
    return hp,out
def fk(hp,g):
    p=np.zeros(g.shape[:2]+(3,)); p[:,0]=hp
    for i in range(1,N): p[:,i]=p[:,PAR[i]]+qrot(g[:,PAR[i]],OFF[i])
    return p
def ground(hp,g):
    p=fk(hp,g); y=np.minimum(p[:,[18,22],1]-.086,p[:,[19,23],1]-.015).min(1); hp=hp.copy(); hp[:,1]-=np.percentile(y,8); return hp
def facing(g): f=qrot(g[:,0],np.array([0,0,1.])); c=qrot(g[:,3],np.array([0,0,1.])); f=f+c; return np.arctan2(f[:,0],f[:,2])
