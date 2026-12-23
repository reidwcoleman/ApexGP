"""vehicles_<name>.npz -> public/trailbrake/props/vehicles.bin.gz, laid out like props.bin.gz: <name> up close and <name>f far off. Paint is written as pure magenta (first colour) or cyan (second); the game puts each vehicle's own colours there"""
import json,gzip,struct,os,sys,numpy as np; from pack import weld,simp,locks,mo_cache,soft
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); IN=R+'/assets-src/trailbrake/build/'; head={}; blob=bytearray()
FINE={'plate','lampf','fog','alum'}
def put(a): blob.extend(b'\0'*(-len(blob)%4)); o=len(blob); blob.extend(np.ascontiguousarray(a).tobytes()); return [o,int(a.size)]
ONLY=sys.argv[1:]
for n in ONLY or('sedan','hatch','suv','pickup','van','truck','trailer','canopy','marquee'):
    f=IN+'vehicles_%s.npz'%n
    if not os.path.exists(f): print('missing',n); continue
    z=np.load(f); J=json.loads(str(z['j'])); car=n in('sedan','hatch','suv','pickup','van'); Q=[]
    for i,(g,m,kind,c,r,me) in enumerate(J['parts']):
        if kind=='paint': c,r=((1,0,1),.24 if car else r) if m not in('inkB',) else ((0,1,1),.3)
        elif kind in('mesh','carbon'): c,r,me=(.05,.05,.052),.6,0
        Q.append((m,z[f'v{i}']-(np.array([0,0,1.6],'f4') if n=='truck' else np.zeros(3,'f4')),z[f'n{i}'],np.array([*c,r,me],float)))
    Q0=Q
    for sf,err,w,skip in(('',.0016 if car else .003,.30 if car else .05,()),('f',.03 if car else .09,.01 if car else .006,('alum','cool','tool','orangel','floorg','trim') if not car else ())):
        if car: Q=[q for q,p_ in zip(Q0,J['parts']) if p_[0]==n+sf]
        L=[q for q in Q if q[0] not in skip or (n in('canopy','marquee') and sf and q[0]=='alum' and 0)]; V=np.concatenate([q[1] for q in L]); N=np.concatenate([q[2] for q in L]); m=np.concatenate([np.full(len(q[1]),i) for i,q in enumerate(L)]); C=np.array([q[3] for q in L]); i,F=weld(V,N,m); V,N,m=V[i],N[i],m[i]
        F=simp(V,N,F,err,w,True); u,inv=np.unique(F,return_inverse=True); F=mo_cache(inv.reshape(-1,3),len(u)); V,N,m=V[u],N[u],m[u]; A=np.nan_to_num(soft(V[F],V,N,.7,40),nan=1.) if not sf else np.clip(.45+V[:,1]*.7,0,1); assert len(V)<65535,(n,len(V))
        c=np.c_[C[m],A][:,[0,1,2,3,4]]; me=np.where(C[m][:,4]>.5,1.,0.)*(.5+.5*A)+np.where(C[m][:,4]>.5,0.,1.)*(.45*A)   # metal above a half, shade below it
        c[:,4]=me; head[n+sf]=dict(p=put(np.round(V*1000).astype('<i2')),n=put(np.round(N*127).clip(-127,127).astype('i1')),c=put(np.round(c*255).clip(0,255).astype('u1')),f=put(F.astype('<u2')),b=[V.min(0).round(2).tolist(),V.max(0).round(2).tolist()]); print(n+sf,len(F),'triangles',len(V),head[n+sf]['b'])
h=json.dumps(head,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); o=R+'/public/trailbrake/props/vehicles.bin.gz'; open(o,'wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(blob),9)); print(os.path.getsize(o)//1024,'KB')
