"""Captures -> public/hardcount/motion.binz: a movement database for motion matching (starts, sprints, cuts, stops, shuffles, backpedals, ready stances) and the set-piece clips.
Per frame at 30 Hz, Int16: hips against the ground root (x,y,z mm), 22 turns (hips against the root's heading, the rest against their parents; w x y z /32767), root motion to the next frame (side, forward mm/s, turn mrad/s), feet on the ground (bits 1 left, 2 right)."""
import sys,json,gzip,struct,numpy as np; sys.path.insert(0,__file__.rsplit('/',1)[0]); from bvh import *; from multiprocessing import Pool
R=__file__.rsplit('/tools/',1)[0]
def g1(x,s):
    r=int(s*3)+1;k=np.exp(-.5*(np.arange(-r,r+1)/s)**2);k/=k.sum();P=np.concatenate([2*x[:1]-x[r:0:-1],x,2*x[-1:]-x[-2:-r-2:-1]]) if len(x)>r+1 else np.pad(x,(r,r),'edge'); return np.convolve(P,k,'valid')
LOCO=['9_01','9_05','9_07','16_08','16_35','16_37','16_39','16_41','16_42','16_43','16_44','16_45','16_48','16_49','16_51','16_53','16_55','16_56','16_57','35_20','35_24','38_03',
 '78_01:4','78_02','78_03','78_04','78_05','78_06','78_07','78_08','78_09','78_10','78_12','78_15','78_16','78_18','78_19','78_20','78_21','78_22:0-60','78_24','78_25','78_26','78_27','78_28','78_29','78_30','78_32','78_33','78_34','78_35',
 '104_53','104_54','104_56','104_57','127_03','127_04','127_05','127_06','127_07','127_08','127_09','127_10','127_11','127_12','127_13','127_14','127_15','127_16','127_17','127_18','127_19','127_20','128_02','128_03','128_05','128_06','128_07',
 '139_10','139_12','139_13','139_14','141_01','141_02','143_01','143_02','143_03','143_04','143_42','141_31','143_39','143_40:0-150','141_33:0-160','69_34:0-240','35_01','8_01','16_47','69_01','16_31','2_01','140_06:0-420']
ACT={'throw':('79_91',34,84,{'go':62}),'kick':('11_01',62,128,{'go':102}),'punt':('10_03',8,60,{'go':36}),'upfront':('139_16',48,125,{}),'upfront2':('140_01',50,150,{}),'upback':('140_08',30,152,{}),'upback2':('140_09',26,140,{}),
 'spinL':('78_17',4,44,{}),'spinR':('78_13',4,43,{}),'idle':('140_06',4,60,{}),'ready':('140_06',120,420,{}),'fall':('90_16',60,125,{}),'push':('82_06',60,200,{})}
def one(a):
    n,lo,hi,loco=a; hp,g=clip(n)
    hp=ground(hp,g) if loco or n in('79_91','11_01','10_03','78_17','78_13','140_06','82_06') else hp-[0,min(0,(fk(hp,g)[...,1]-.05).min()),0]
    bad=np.where(hp[:,1]<.02)[0]
    if loco and len(bad): hi=min(hi or 9e9,bad[0]-2) if bad[0]>5 else hi
    lo=lo or 0; hi=int(min(hi or 9e9,len(hp)))
    for i in range(N): # keep quats continuous
        s=np.sign((g[1:,i]*g[:-1,i]).sum(-1)); g[1:,i]*=np.cumprod(np.where(s==0,1,s))[:,None]
    root=np.stack([g1(hp[:,0],2.2),g1(hp[:,2],2.2)],1); fy=g1(np.unwrap(facing(g)),3.); p=fk(hp,g)
    # feet on the ground: low and slow
    c=np.zeros(len(hp),int)
    for b,(an,to) in enumerate(((18,19),(22,23))):
        v=np.linalg.norm(np.gradient(p[:,to],axis=0)*30,axis=1); h=np.minimum(p[:,to,1]-.015,p[:,an,1]-.086); c|=((v<1.1)&(h<.07)).astype(int)<<b
    iy=yaw(-fy); L=np.zeros((len(hp),22,4)); ids=[i for i in range(N) if i not in(10,15)]
    d=np.stack([hp[:,0]-root[:,0],hp[:,1],hp[:,2]-root[:,1]],1); H=qrot(iy,d)
    for k,i in enumerate(ids): L[:,k]=qmul(iy,g[:,0]) if i==0 else qmul(qinv(g[:,PAR[i]]),g[:,i])
    dv=np.vstack([np.diff(root,axis=0),root[-1:]-root[-2:-1]])*30; w=np.append(np.diff(fy),fy[-1]-fy[-2])*30
    V=qrot(iy,np.stack([dv[:,0],0*w,dv[:,1]],1)); s=slice(lo,hi)
    L*=np.sign(L[...,:1]+1e-9)
    A=np.concatenate([H[s]*1000,(L[s]*32767).reshape(hi-lo,-1),V[s][:,[0,2]]*1000,w[s,None]*1000,c[s,None]],1); return np.clip(np.round(A),-32767,32767).astype('<i2')
def main():
    jobs=[];meta=[]
    for a in LOCO:
        n,_,r=a.partition(':'); lo,_,hi=r.partition('-'); jobs.append((n,int(lo or 0),int(hi) if hi else None,True)); meta.append({'n':n,'t':'loco'})
    for k,(n,lo,hi,ev) in ACT.items(): jobs.append((n,lo,hi,False)); meta.append({'n':k,'t':'act',**{e:v-lo for e,v in ev.items()}})
    with Pool(6) as p: out=p.map(one,jobs)
    at=0
    for m,o in zip(meta,out): m['a']=at;m['l']=len(o);at+=len(o)
    D=np.concatenate(out); J_=json.dumps({'fps':30,'w':D.shape[1],'frames':len(D),'clips':meta,'bones':[[j[0],j[1],[round(float(x),4) for x in OFF[i]]] for i,j in enumerate(J)]},separators=(',',':')).encode(); J_+=b' '*(-len(J_)%4)
    b=gzip.compress(struct.pack('<I',len(J_))+J_+D.tobytes(),9); open(R+'/public/hardcount/motion.binz','wb').write(b); print(D.shape,len(b)//1024,'KB'); print([(m['n'],m['l']) for m in meta if m['t']=='act'])
if __name__=='__main__': main()
