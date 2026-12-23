"""Captured basketball -> public/backiron/motion.binz, in the layout Hard Count's motion matching reads (tools/hardcount/motion.py):
running, cutting, dribbling, sliding and backpedalling to search through, and the set pieces (jump shot, finish, contest, fake, pivot).
python3 tools/backiron/motion.py     (captures: assets-src/cmu, CMU Graphics Lab Motion Capture Database)"""
import sys,json,gzip,struct,numpy as np
R=__file__.rsplit('/tools/',1)[0]; sys.path.insert(0,R+'/tools/hardcount')
import motion as hc; from bvh import OFF,J; from multiprocessing import Pool
_ground=hc.ground; FLAT=[False]
def ground(hp,g):
    hp=_ground(hp,g)
    if FLAT[0]: p=hc.fk(hp,g); y=np.minimum(p[:,[18,22],1]-.086,p[:,[19,23],1]-.015).min(1); hp=hp.copy(); hp[:,1]-=np.maximum(0,y-.012)
    return hp
hc.ground=ground
def one(j): FLAT[0]=j[4]; return hc.one(j[:4])
LOCO=['78_01:4','78_02','78_03','78_04','78_05','78_06','78_07','78_08','78_09','78_10','78_12','78_13','78_14','78_15','78_16','78_17','78_18','78_19','78_20','78_21','78_22','78_23','78_24','78_25','78_26','78_27','78_28','78_29','78_30','78_32','78_33','78_34','78_35',
 '6_02','6_03','6_04','6_05','6_06','6_07','6_08','6_09','6_10','6_11','6_12','6_13','9_01','9_05','16_35','16_37','16_39','16_41','16_43','16_45','16_49','16_51','16_55','16_57','35_01','35_20','8_01','16_31','2_01',
 # subject 102 is basketball: driving, spinning, feinting, sliding on defence with the arms out
 *[f'102_{i:02}' for i in(5,6,7,8,10,11,12,13,14,15,16,17,18,19,22,23,24,25,26,27,28,30)],'102_20:92-150','102_21:84-128',
 '127_03','127_04','127_06','127_08','127_10','127_12','127_14','127_16','127_18','128_02','128_05','104_53','104_54','141_01','143_01','143_04','143_42','140_06:0-420']
# name: capture, first and last frame (30 Hz), the frame that matters (release, touch, top of the jump)
# (the shots, finishes, blocks and passes are posed in src/backiron/moves.ts)
ACT={'pivot':('78_31',0,60,20),'hold':('78_22',0,46,10),'idle':('140_06',4,60,10),'ready':('140_06',120,420,10),
 'spinL':('78_13',4,43,20),'spinR':('78_17',4,44,20),'upfront':('139_16',48,125,40),'upback':('140_08',30,152,60)}
def main():
    jobs=[];meta=[]
    for a in LOCO:
        n,_,r=a.partition(':'); lo,_,hi=r.partition('-'); jobs.append((n,int(lo or 0),int(hi) if hi else None,True,False)); meta.append({'n':n,'t':'loco'})
    for k,(n,lo,hi,go) in ACT.items(): jobs.append((n,lo,hi,not k.startswith('up'),k in('shot','shot2','finish','contest'))); meta.append({'n':k,'t':'act','go':go-lo})
    with Pool(6) as p: out=p.map(one,jobs)
    at=0
    for m,o in zip(meta,out): m['a']=at; m['l']=len(o); at+=len(o)
    D=np.concatenate(out); H=json.dumps({'fps':30,'w':D.shape[1],'frames':len(D),'clips':meta,'bones':[[j[0],j[1],[round(float(x),4) for x in OFF[i]]] for i,j in enumerate(J)]},separators=(',',':')).encode(); H+=b' '*(-len(H)%4)
    b=gzip.compress(struct.pack('<I',len(H))+H+D.tobytes(),9); open(R+'/public/backiron/motion.binz','wb').write(b); print(D.shape,len(b)//1024,'KB',[(m['n'],m['l'],m['go']) for m in meta if m['t']=='act'])
if __name__=='__main__': main()
