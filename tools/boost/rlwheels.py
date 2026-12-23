# Every place a wheel touched the real arena, from recordings of the game (rldump.mjs): the wheel's ray, the
# spring's length and the car's pose give the point to about 0.005 units. arenafit.mjs scores sim/shape.ts on them.
#   python3 tools/boost/rlwheels.py <folder of .f32>   -> <folder>/curve.f32 (off the flats), flat.f32
import sys
import numpy as np
SP=sys.argv[1].rstrip('/')+'/'
fr=(51.25,25.9,20.755,12.5); bk=(-33.75,29.5,20.755,15.0)
out=[]
for f in ['nexto_1v1_300s','partycannon_3v3_300s','ripple_3v3_600s_rl278','wisp_3v3_300s']:
    nc=2 if f[0]=='n' else 6; W=4+25+nc*85; M=np.fromfile(SP+f+'.f32',np.float32).reshape(-1,W)
    for c in range(nc):
        q=M[:,29+c*85:29+(c+1)*85]; ok=q[:,25]>0; ph=q
        # wheel contact is from the ray cast at the start of the tick: pose = previous row
        pr=np.roll(q,1,0)
        pos=pr[:,0:3]; R=pr[:,3:12].reshape(-1,3,3)
        for w in range(4):
            a=q[:,45+w*5:50+w*5]; m=ok&(pr[:,25]>0)&(a[:,0]>0)&(np.linalg.norm(q[:,:3]-pos,axis=1)<40); m[0]=False
            cx,cy,cz,r=(fr if w<2 else bk); cy=-cy if w%2==0 else cy
            for scale in ([50] if out else [50]):
                L=np.array([cx,cy,cz]); h=pos[m]+np.einsum('nij,j->ni',R[m],L)-R[m][:,:,2]*(a[m][:,4:5]*scale+r)
            out.append(np.c_[h,a[m][:,1:4]])
P=np.concatenate(out).astype(np.float32)
c=abs(P[:,3:]).max(1)<.99999
P[c].tofile(SP+'curve.f32'); P[~c&((abs(P[:,1])>5121)|(abs(P[:,5])<.5))].tofile(SP+'flat.f32')
c=(abs(P[:,3:]).max(1)<.9999); print(len(P),'wheel contacts,',c.sum(),'on curves'); fl=P[:,5]>.9999; print('floor z',np.percentile(P[fl,2],[.1,1,50,99,99.9])); s=abs(P[:,3])>.9999; print('side x',np.percentile(abs(P[s,0]),[1,50,99])); s=abs(P[:,4])>.9999; print('back y',np.percentile(abs(P[s,1]),[1,50,99])); s=P[:,5]<-.9999; print('ceil',np.percentile(P[s,2],[1,50,99]))
