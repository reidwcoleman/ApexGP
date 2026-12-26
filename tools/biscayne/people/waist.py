"""Can one look through between a top and the trousers it is worn with? Rays from all sides at every pair in wardrobe.ts that is not in GAPS.   assets-src/biscayne/venv/bin/python tools/biscayne/people/waist.py [all]"""
import sys, re, numpy as np
import os; R=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..'))+'/'; sys.path[:0]=[R+'tools/biscayne/people',R+'tools/biscayne']; os.chdir(R+'tools/biscayne/people')
from isl import *
import glob
def piece(n):
    for f in (SRC+'/piece/'+n+'.binz',):
        if os.path.exists(f): return f
import bx
def load(n):
    f=piece(n)
    if not f: return None
    d,_=bx.read(f); return d
names=sorted({os.path.basename(f)[:-5] for f in glob.glob(SRC+'/piece/*_top.binz')}); 
d=load(names[0]); print(len(names), {k:v.shape for k,v in d.items()})

def tris(d):
    p=np.asarray(d['pos'],float).reshape(-1,3); t=p[np.asarray(d['idx'],int).reshape(-1,3)]; k=(np.abs(t[:,:,0]).max(1)<.235)&(t[:,:,1].max(1)>.6)&(t[:,:,1].min(1)<1.35); return t[k]
names=[n[:-4] for n in names]; T={n:tris(load(n+'_top')) for n in names}; L={n:tris(load(n+'_legs')) for n in names if load(n+'_legs')}
AZ=np.linspace(0,2*np.pi,48,endpoint=False); Y=np.arange(.84,1.14,.01); PIT=(-.35,0,.35)
O=[];D=[]
for a in AZ:
    for y in Y:
        for q in PIT:
            d=np.array([-np.sin(a)*np.cos(q),np.sin(q),-np.cos(a)*np.cos(q)]); O.append(np.array([0,y,-.02])-d*.7); D.append(d)
O=np.array(O);D=np.array(D)
def hit(t):   # per ray: is there a front face before the axis
    e1=t[:,1]-t[:,0]; e2=t[:,2]-t[:,0]; out=np.zeros(len(O),bool)
    for c in range(0,len(O),400):
        o,d=O[c:c+400,None],D[c:c+400,None]; h=np.cross(d,e2[None]); det=(e1[None]*h).sum(-1); ok=det>1e-10; inv=1/np.where(ok,det,1); s_=o-t[None,:,0]; u=(s_*h).sum(-1)*inv; q=np.cross(s_,e1[None]); v=(d*q).sum(-1)*inv; w=(e2[None]*q).sum(-1)*inv; out[c:c+400]=(ok&(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6)&(w>0)&(w<.72)).any(1)
    return out
HT={n:hit(t) for n,t in T.items()}; HL={n:hit(t) for n,t in L.items()}; mid=np.tile(np.repeat(Y,len(PIT)),len(AZ))
gap=lambda a,b: (lambda g: (int(g.sum()), round(100*len(np.unique(mid[g]))*.01,0) if g.any() else 0, len(np.unique(np.flatnonzero(g)//(len(Y)*len(PIT))))))(~HT[a]&~HL[b])
print('own pairs with gaps:',[(n,gap(n,n)) for n in T if n in L and gap(n,n)[0]>0])
s=open(R+'src/biscayne/people/wardrobe.ts').read(); FULL=dict(re.findall(r"(F[APSBU]|M[ASBCG]): '(\w+_)'",s)); full=lambda x: FULL[x[:2]]+re.sub(r'\+.*','',x[2:]).zfill(2)
G={k:v.split() for k,v in re.findall(r"(\w+): '([^']*)'",re.search(r'const GAPS[^{]*\{([^}]*)\}',s)[1])} if 'all' not in sys.argv else {}; rows={}
for m in re.finditer(r"f\([\d.]+, '([^']+)', '([^']+)', (?:'[^']+'|SHOES|KICKS)(, \{[^}]*\})?\)",s):
    if 'skirt' in (m[3] or ''): continue
    for t in set(m[1].split()):
        for l in set(m[2].split())-set(G.get(t,[])): rows[(t,l)]=gap(full(t),full(l))
print('rays through, cm high, sides of 48'); 
for k,v in sorted(rows.items(),key=lambda x:-x[1][0]): print(k,v) if v[0] else 0
print(len(rows),'pairs')
