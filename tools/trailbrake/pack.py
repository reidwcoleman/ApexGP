"""Blender's cars (assets-src/trailbrake/build/*.npz, from blender/car.py) -> the game's files: three levels of detail, colour + roughness + metal in the points. pack.py [ids]"""
import json,struct,sys,os,gzip,numpy as np,meshoptimizer as mo
import ctypes as ct,meshoptimizer.simplifier as _s
_P=ct.c_void_p; _s.lib.meshopt_simplifyWithAttributes.argtypes=[_P,_P,ct.c_size_t,_P,ct.c_size_t,ct.c_size_t,_P,ct.c_size_t,_P,ct.c_size_t,_P,ct.c_size_t,ct.c_float,ct.c_uint,_P]; _s.lib.meshopt_simplifyWithAttributes.restype=ct.c_size_t
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); IN=R+'/assets-src/trailbrake/build/'; OUT=R+'/public/trailbrake/cars/'
ERR=[.00036,.0020,.016]; NW=[.12,.06,.05]; SKIP=[(),('hole','num','tyretext'),('hole','num','tyretext','needle','dial','gauge','dash','cloth','alcan','leather','screen','belt','beltk','bulb')]
def weld(V,N,X):
    k=np.c_[np.round(V/1.5e-4),np.round(N*9),X]; _,i,inv=np.unique(k.astype('i4'),axis=0,return_index=True,return_inverse=True); F=inv.reshape(-1,3); F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]; return i,F
def locks(V,F,strip):
    """edges of pieces stay where they are; so do the narrow bands along shut lines"""
    E=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),1); k=E[:,0].astype(np.int64)*len(V)+E[:,1]; _,i,c=np.unique(k,return_index=True,return_counts=True); L=np.zeros(len(V),'u1'); L[E[i[c==1]].ravel()]=1
    if strip: d=np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1); q=E[(d<.0021)]; L[q.ravel()]=1
    return L
def soft(T,V,N,reach=.42,rays=56,step=60000):
    """how open each point is to the room round it: 1 in the clear, towards 0 in a corner. T: every triangle that casts"""
    from embreex import rtcore_scene as rs,mesh_construction as mc
    sc=rs.EmbreeScene(); mc.TriangleMesh(sc,T.astype('f4')); g=np.random.default_rng(4); i=np.arange(rays)+.5; r=np.sqrt(i/rays); a=i*2.39996; L=np.c_[r*np.cos(a),r*np.sin(a),np.sqrt(1-r*r)]; O=np.ones(len(V),'f4')
    for s in range(0,len(V),step):
        v,n=V[s:s+step],N[s:s+step]; n=n/np.maximum(np.linalg.norm(n,axis=1),1e-6)[:,None]; u=np.where(np.abs(n[:,:1])>.8,[[0.,1,0]],[[1.,0,0]]); x=np.cross(u,n); x/=np.linalg.norm(x,axis=1)[:,None]; y=np.cross(n,x); D=(L[None,:,:1]*x[:,None]+L[None,:,1:2]*y[:,None]+L[None,:,2:]*n[:,None]).reshape(-1,3).astype('f4'); o=np.repeat(v+n*.0016,rays,0).astype('f4'); d=np.asarray(sc.run(o,D,query='DISTANCE',dists=np.full(len(o),reach,'f4'))).reshape(-1,rays); O[s:s+step]=np.clip(np.minimum(d,reach)/reach,0,1).__pow__(.6).mean(1)
    return O
def simp(V,N,F,e,w,prune,lock=None,ao=None):
    I=np.ascontiguousarray(F.ravel(),'u4'); D=np.zeros(len(I),'u4'); V=np.ascontiguousarray(V,'f4'); A=np.ascontiguousarray(N if ao is None else np.c_[N,ao],'f4'); k=mo.simplify_with_attributes(D,I,V,A,np.array([w]*3+([] if ao is None else [w*.22]),'f4'),vertex_lock=lock,target_index_count=12,target_error=e,options=mo.SIMPLIFY_ERROR_ABSOLUTE|(mo.SIMPLIFY_PRUNE if prune else 0)); return D[:k].reshape(-1,3).astype('i8')
def pack(id):
    z=np.load(IN+id+'.npz'); J=json.loads(str(z['j'])); G={}
    for i,(g,m,kind,c,r,me) in enumerate(J['parts']): G.setdefault((g,kind),[]).append((m,z[f'v{i}'],z[f'n{i}'],np.array([*c,r,me])))
    blob=bytearray(); res=dict(lods=[],wheel=J['info']['wheel'],**{k:J['info'].get(k) for k in('sw','gauges','disp','mirrors','lever','rim')},v=4)
    def put(a): blob.extend(b'\0'*(-len(blob)%4)); o=len(blob); blob.extend(np.ascontiguousarray(a).tobytes()); return [o,int(a.size)]
    T=np.concatenate([v.reshape(-1,3,3) for (g,k),L in G.items() if g in('body','sw','skin0') and k not in('glass','glassd','lens','led') for _,v,_,_ in L])
    def emit(kind,L,li,skin=False,ao=False):
        L=[q for q in L if q[0] not in SKIP[li]]
        if not L: return None
        V=np.concatenate([q[1] for q in L]); N=np.concatenate([q[2] for q in L]); m=np.concatenate([np.full(len(q[1]),i) for i,q in enumerate(L)]); C=np.array([q[3] for q in L]); i,F=weld(V,N,m); V,N,m=V[i],N[i],m[i]; A=soft(T,V,N) if ao and li<2 and not skin and kind in('solid','carbon') else None; F=simp(V,N,F,ERR[li]*(1 if skin else 1.6 if li==0 else 1.2),NW[li]*(1 if skin else .5),li>0,locks(V,F,True) if skin and li==0 else None,A); O=np.ones(len(V)) if A is None else A
        if len(F)<1: return None
        u,inv=np.unique(F,return_inverse=True); F=inv.reshape(-1,3); V,N,m,O=V[u],N[u],m[u],O[u]; F=mo_cache(F,len(V))
        return dict(k=kind,p=put(np.round(V*8000).clip(-32767,32767).astype('<i2')),n=put(np.round(N*127).clip(-127,127).astype('i1')),c=put((np.c_[C[m],O]*255).round().clip(0,255).astype('u1')),f=put(F.astype('<u4' if len(V)>65535 else '<u2')),v=len(V))
    mir=lambda L:[(m,(v.reshape(-1,3,3)[:,::-1]*[-1,1,1]).reshape(-1,3).astype('f4'),(n.reshape(-1,3,3)[:,::-1]*[-1,1,1]).reshape(-1,3).astype('f4'),c) for m,v,n,c in L]
    for li in range(3):
        g=lambda name,f=lambda q:q:[e for (a,k),L in G.items() if a==name for e in [emit(k,f(L),li,ao=name in('body','sw'))] if e]
        sk=[e for (a,k),L in G.items() if a=='skin%d'%li for e in [emit(k,L,li,True)] if e]; L=dict(body=sk+g('body'),wheels=[g('wf',mir),g('wf'),g('wr',mir),g('wr')],sw=g('sw') if li<2 else [],hubs=[g('hf',mir),g('hf'),g('hr',mir),g('hr')]); res['lods'].append(L); n=lambda q:sum(e['f'][1]//3 for e in q); print(' ',id,'lod',li,'body',n(L['body']),'skin',{e['k']:e['f'][1]//3 for e in sk},'rest',{e['k']:e['f'][1]//3 for e in L['body'][len(sk):]},'wheels',[n(w) for w in L['wheels']])
    V=np.concatenate([q[1] for (a,_),L in G.items() if a in('body','sw','skin0') for q in L]); res['box']=[V.min(0).round(3).tolist(),V.max(0).round(3).tolist()]; h=json.dumps(res,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(OUT+id+'.car.gz','wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(blob),9)); print('  box',res['box'],os.path.getsize(OUT+id+'.car.gz')//1024,'KB')
def mo_cache(F,n):
    I=np.ascontiguousarray(F.ravel(),'u4'); D=np.zeros(len(I),'u4')
    try: mo.optimize_vertex_cache(D,I,len(I),n); return D.reshape(-1,3)
    except Exception: return F
def pack_driver():
    z=np.load(IN+'driver.npz'); J=json.loads(str(z['j'])); G={}
    for i,(g,m,kind,c,r,me) in enumerate(J['parts']): G.setdefault(g,{}).setdefault(kind,[]).append((m,z[f'v{i}'],z[f'n{i}'],np.array([*c,r,me])))
    blob=bytearray(); info={k:v for k,v in J['info'].items() if k in('UA','FA','TH','SH','wrist')}; out=[]
    def put(a): blob.extend(b'\0'*(-len(blob)%4)); o=len(blob); blob.extend(np.ascontiguousarray(a).tobytes()); return [o,int(a.size)]
    for li,(e,w) in enumerate(((.00030,.012),(.0030,.03))):
        L={}; tot=0
        for g,K in G.items():
            L[g]=[]
            for kind,Q in K.items():
                V=np.concatenate([q[1] for q in Q]); N=np.concatenate([q[2] for q in Q]); m=np.concatenate([np.full(len(q[1]),i) for i,q in enumerate(Q)]); C=np.array([q[3] for q in Q]); i,F=weld(V,N,m); V,N,m=V[i],N[i],m[i]; A=soft(V[F].reshape(-1,3,3),V,N,.05) if g in('hand','ua','fa','thigh','shin') and li==0 else np.ones(len(V),'f4'); F=simp(V,N,F,e,w,li>0,ao=A if li==0 else None)
                if len(F)<2: continue
                u,inv=np.unique(F,return_inverse=True); F=mo_cache(inv.reshape(-1,3),len(u)); V,N,m,A=V[u],N[u],m[u],A[u]; tot+=len(F); L[g].append(dict(k=kind,p=put(np.round(V*8000).clip(-32767,32767).astype('<i2')),n=put(np.round(N*127).clip(-127,127).astype('i1')),c=put((np.c_[C[m],A]*255).round().clip(0,255).astype('u1')),f=put(F.astype('<u4' if len(V)>65535 else '<u2')),v=len(V)))
        out.append(L); print('  driver lod',li,tot)
    h=json.dumps(dict(lods=out,info=info),separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(OUT+'driver.car.gz','wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(blob),9)); print('  driver',os.path.getsize(OUT+'driver.car.gz')//1024,'KB')
if __name__=='__main__':
    for i in sys.argv[1:]: pack_driver() if i=='driver' else pack(i)
