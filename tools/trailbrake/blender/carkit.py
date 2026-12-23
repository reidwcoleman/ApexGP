"""Bodywork: a car's skin is a lattice of lines running nose to tail ("rails", traced from drawings), filled in smoothly, then cut: shut lines, glass, lamps, vents, arches.
Frame: x right, y up, z back (nose at -z), metres, z=0 half way between the axles. Only the right half is modelled; mirror() makes the other. numpy only, so it runs in Blender and out."""
import numpy as np
def pchip(x,y,q):
    x=np.asarray(x,float); y=np.asarray(y,float); h=np.diff(x); s=np.diff(y,axis=0)/h.reshape((-1,)+(1,)*(y.ndim-1)); n=len(x); d=np.zeros_like(y); H=h.reshape((-1,)+(1,)*(y.ndim-1))
    if n>2:
        w1=2*H[1:]+H[:-1]; w2=H[1:]+2*H[:-1]; a,b=s[:-1],s[1:]; ok=a*b>0; aa=np.where(ok,a,1); bb=np.where(ok,b,1); d[1:-1]=np.where(ok,(w1+w2)/(w1/aa+w2/bb),0)
        for e,i,j in((0,0,1),(-1,-1,-2)):
            g=((2*H[i]+H[j])*s[i]-H[i]*s[j])/(H[i]+H[j]); g=np.where(g*s[i]<=0,0,g); d[e]=np.where((s[i]*s[j]<0)&(abs(g)>3*abs(s[i])),3*s[i],g)
    else: d[:]=s[0]
    q=np.asarray(q,float); i=np.clip(np.searchsorted(x,q,side='right')-1,0,n-2); u=((q-x[i])/h[i]).reshape(q.shape+(1,)*(y.ndim-1)); hh=H[i]; u2,u3=u*u,u*u*u
    return (2*u3-3*u2+1)*y[i]+(u3-2*u2+u)*hh*d[i]+(3*u2-2*u3)*y[i+1]+(u3-u2)*hh*d[i+1]
def chord(P): return np.r_[0,np.cumsum(np.maximum(np.linalg.norm(np.diff(P,axis=0),axis=1),1e-6))]
def cspline(P,n,closed=False):
    """a smooth curve through points (centripetal), n samples evenly spaced"""
    P=np.asarray(P,float)
    if closed: Q=np.r_[P[-3:],P,P[:3]]
    else: Q=P
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1)**.5)]; m=np.zeros_like(Q); h=np.diff(s)[:,None]; sl=np.diff(Q,axis=0)/h; m[1:-1]=(h[1:]*sl[:-1]+h[:-1]*sl[1:])/(h[1:]+h[:-1]); m[0]=sl[0]; m[-1]=sl[-1]
    a,b=(s[3],s[3+len(P)]) if closed else (s[0],s[-1]); q=np.linspace(a,b,max(400,n*4)); i=np.clip(np.searchsorted(s,q,side='right')-1,0,len(s)-2); u=((q-s[i])/h[i,0])[:,None]; hh=h[i]; R=(2*u**3-3*u*u+1)*Q[i]+(u**3-2*u*u+u)*hh*m[i]+(3*u*u-2*u**3)*Q[i+1]+(u**3-u*u)*hh*m[i+1]
    c=chord(R); w=np.linspace(0,c[-1],n+(1 if closed else 0)); R=np.stack([np.interp(w,c,R[:,k]) for k in range(R.shape[1])],1); return R[:-1] if closed else R
def rounded(P,r=.02,n=7,closed=True):
    """a polygon with its corners rounded: r one radius, or one each"""
    P=np.asarray([p[:2] for p in P],float); r=np.broadcast_to(r,len(P)); k=np.linalg.norm(P-np.roll(P,1,0),axis=1)>1e-6; P=P[k]; r=r[k]; N=len(P); O=[]
    for i in range(N):
        if not closed and i in(0,N-1): O.append(P[i][None]); continue
        a,b,c=P[i-1],P[i],P[(i+1)%N]; u=a-b; v=c-b; lu,lv=np.linalg.norm(u),np.linalg.norm(v); u/=lu; v/=lv; k=np.clip(u@v,-.9999,.9999); th=np.arccos(k)/2; t=min(r[i]/np.tan(th),lu*.48,lv*.48); q=np.linspace(0,1,n)[:,None]; A,C=b+u*t,b+v*t; O.append((1-q)**2*A+2*q*(1-q)*(b*.82+(A+C)/2*.18)+q*q*C)
    return np.concatenate(O)
def dense(P,step=.004,closed=True):
    P=np.asarray(P,float); Q=np.r_[P,P[:1]] if closed else P; c=chord(Q); n=max(8,int(c[-1]/step)); w=np.linspace(0,c[-1],n+1); R=np.stack([np.interp(w,c,Q[:,k]) for k in range(Q.shape[1])],1); return R[:-1] if closed else R
def oval(cx,cy,rx,ry,rot=0,p=2,n=80):
    a=np.linspace(0,2*np.pi,n,endpoint=False); x=rx*np.sign(np.cos(a))*abs(np.cos(a))**(2/p); y=ry*np.sign(np.sin(a))*abs(np.sin(a))**(2/p); c,s=np.cos(rot),np.sin(rot); return np.c_[cx+x*c-y*s,cy+x*s+y*c]
def gsm(A,sig,axis,lo,hi,vary=None):
    """gaussian blur along an axis; lo/hi: how the ends carry on: 'odd'/'even' per coordinate or 'free'. vary: 0..1 per sample keeps the original there"""
    if sig<=0: return A
    R=int(4*sig+1); k=np.exp(-.5*(np.arange(-R,R+1)/sig)**2); k/=k.sum(); B=np.moveaxis(A,axis,0); n=len(B)
    def ext(m,side):
        S=B[1:R+1][::-1] if side==0 else B[-R-1:-1][::-1]; E=B[:1] if side==0 else B[-1:]
        if m=='free': return 2*E-S
        sg=np.array(m,float); return S*sg
    X=np.concatenate([ext(lo,0),B,ext(hi,1)]); O=np.zeros_like(B)
    for i,w in enumerate(k): O+=w*X[i:i+n]
    if vary is not None: v=np.asarray(vary); O=O*(1-v)+B*v
    return np.moveaxis(O,0,axis)
def skin(rails,za,zb,K=(),nt=(120,250,120),nv=16,st=5.,sv=3.2,xs=1.,sharpv={},brk=()):
    """rails: list from the sill up to the centre line; each {'p':[(z,x,y[,sharp])...], 'k':[z at each of the K stations]} -> grid P[t,v,(x,y,z)]"""
    T=np.r_[np.linspace(0,1,nt[0],endpoint=False),1+np.linspace(0,1,nt[1],endpoint=False),2+np.linspace(0,1,nt[2]+1)]; L=[]; SH=[]
    for r in rails:
        P=np.array([[p[1]*xs,p[2],p[0]] for p in r['p']],float); sh=np.array([p[3] if len(p)>3 else 0. for p in r['p']]); c=chord(P); q=np.linspace(0,c[-1],1600); q=np.unique(np.r_[q,c]); D=pchip(c,P,q); z=D[:,2]
        k=r.get('k') or [None]*len(K); zk=[za]+[b if a is None else a for a,b in zip(k,K)]+[zb]; zn=[za]+list(K)+[zb]
        i0=np.argmax(z>=za); i1=len(z)-1-np.argmax(z[::-1]<=zb); t=np.empty(len(q)); t[:i0]=q[:i0]/q[i0]; t[i0:i1+1]=1+(np.interp(z[i0:i1+1],zk,zn)-za)/(zb-za); t[i1+1:]=2+(q[i1+1:]-q[i1])/(q[-1]-q[i1]); t=np.maximum.accumulate(t+np.arange(len(t))*1e-9)
        L.append(np.stack([np.interp(T,t,D[:,j]) for j in range(3)],1)); s=np.zeros(len(T)); tc=np.interp(c,q,t)
        for a,b in zip(tc,sh):
            if b: s=np.maximum(s,b*np.exp(-.5*((T-a)/.03)**2))
        SH.append(s)
    R=np.stack(L,1); n=len(rails); vk=np.r_[0,np.cumsum([np.median(np.linalg.norm(R[:,i+1]-R[:,i],axis=1)) for i in range(n-1)])]; cnt=[max(4,int(round((vk[i+1]-vk[i])/.0125))) for i in range(n-1)]; w=[np.linspace(vk[i],vk[i+1],cnt[i],endpoint=False) for i in range(n-1)]
    for i in range(n-1):   # close rows either side of a true edge, so its shading turns in millimetres
        l=vk[i+1]-vk[i]; w[i]=np.unique(np.r_[w[i],[vk[i]+d for d in(.0028,.0065) if i in brk and d<l*.4],[vk[i+1]-d for d in(.0065,.0028) if i+1 in brk and d<l*.4]]); cnt[i]=len(w[i])
    q=np.concatenate(w+[[vk[-1]]]); row=np.r_[0,np.cumsum(cnt)]; Q=np.moveaxis(R,1,0); G=pchip(vk,Q,q); b_=[0,*brk,n-1]
    if brk:   # a true edge: the section is drawn separately on either side of it
        for a,b in zip(b_[:-1],b_[1:]): G[row[a]:row[b]+1]=pchip(vk[a:b+1],Q[a:b+1],q[row[a]:row[b]+1])
    G=np.moveaxis(G,0,1)
    S=np.stack([np.interp(q,vk,np.stack(SH,1)[i]) for i in range(len(T))]); 
    M=(-1,1,1); G=gsm(G,st,0,M,M,None)*(1-S[...,None])+S[...,None]*gsm(G,1.2,0,M,M)
    cv=np.zeros(len(q)); 
    for r,a in sharpv.items(): cv=np.maximum(cv,a*np.exp(-.5*((np.arange(len(q))-row[r])/3.)**2))
    G=gsm(G,sv,1,'free',M,cv[:,None,None]); G[0,:,0]=0; G[-1,:,0]=0; G[:,-1,0]=0; G[...,0]=np.maximum(G[...,0],0); return G,row,T
class Mesh:
    """triangles with a part name on each; cuts follow curves drawn in the side, top, front or rear view"""
    def __init__(s,G):
        a,b=G.shape[:2]; s.V=G.reshape(-1,3).copy(); i=np.arange(a*b).reshape(a,b); A,B,C,D=i[:-1,:-1].ravel(),i[1:,:-1].ravel(),i[1:,1:].ravel(),i[:-1,1:].ravel(); d1=np.linalg.norm(s.V[A]-s.V[C],axis=1)<np.linalg.norm(s.V[B]-s.V[D],axis=1); s.F=np.concatenate([np.where(d1[:,None],np.c_[A,C,B],np.c_[A,D,B]),np.where(d1[:,None],np.c_[A,D,C],np.c_[B,D,C])]); s.names=['paint']; s.L=np.zeros(len(s.F),int); s.act={}
        Du=np.gradient(G,axis=0); Dv=np.gradient(G,axis=1); 
        Du[0]=G[1]*[-1,1,1]*-1*.5+G[1]*.5; Du[-1]=(G[-2]*[-1,1,1]-G[-2])*.5; e=G[:,-2]*[-1,1,1]; Dv[:,-1]=(e-G[:,-2])*.5
        N=np.cross(Dv,Du); l=np.linalg.norm(N,axis=2,keepdims=True); N=np.where(l>1e-9,N/np.maximum(l,1e-9),0); s.N=N.reshape(-1,3); fn=np.cross(s.V[s.F[:,1]]-s.V[s.F[:,0]],s.V[s.F[:,2]]-s.V[s.F[:,0]]); ar=np.linalg.norm(fn,axis=1); 
        if (fn*s.N[s.F[:,0]]).sum()<0: s.F=s.F[:,::-1]
        out=(s.N*(s.V-[0,.55,0])*[1,1,.2]).sum(); 
        if out<0: s.N=-s.N; s.F=s.F[:,::-1]
        k=ar>1e-10; s.F=s.F[k]; s.L=s.L[k]
    def pj(s,p,V=None):
        V=s.V if V is None else V; return {'side':V[:,[2,1]],'top':V[:,[2,0]],'front':V[:,[0,1]],'rear':V[:,[0,1]]}[p]
    def sd(s,C,p,closed=True):
        """signed distance (negative inside) from every point to a curve, measured in that view"""
        C=np.asarray(C,float); X=s.pj(p); A=C; B=np.roll(C,-1,0) if closed else C[1:]; A=A if closed else C[:-1]; lo,hi=C.min(0)-.06,C.max(0)+.06; near=((X>lo)&(X<hi)).all(1); O=np.full(len(X),9.); I=np.flatnonzero(near); D=B-A; dd=np.maximum((D**2).sum(1),1e-12); E=np.zeros(len(X),bool)
        for c in range(0,len(I),4000):
            i=I[c:c+4000]; W=X[i][:,None]-A[None]; u=(W*D).sum(2)/dd; uc=np.clip(u,0,1); d2=((W-uc[...,None]*D)**2).sum(2); j=d2.argmin(1); r=np.arange(len(i)); d=np.sqrt(d2[r,j])
            if closed: x,y=X[i][:,0][:,None],X[i][:,1][:,None]; cr=((A[None,:,1]>y)!=(B[None,:,1]>y))&(x<(B-A)[None,:,0]*(y-A[None,:,1])/np.where(abs(B-A)[None,:,1]<1e-12,1e-12,(B-A)[None,:,1])+A[None,:,0]); O[i]=np.where(cr.sum(1)%2==1,-d,d)
            else: O[i]=d*np.sign(D[j,0]*W[r,j,1]-D[j,1]*W[r,j,0]); E[i]=((j==0)&(u[r,j]<0))|((j==len(A)-1)&(u[r,j]>1))
        return O if closed else (O,E)
    def split(s,f,ok=None,eps=2e-5):
        """cut every triangle that f changes sign across"""
        f=np.where(abs(f)<eps,0,f); s.f=f; g=f[s.F]; m=(g.min(1)<0)&(g.max(1)>0)&(abs(g).max(1)<8)
        if ok is not None: m&=ok[s.F].all(1)
        I=np.flatnonzero(m)
        if not len(I): return f
        F=s.F[I]; g=g[I]; sg=np.sign(g); E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); eg=np.concatenate([g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]]); cr=eg[:,0]*eg[:,1]<0; key=np.sort(E,1); K=key[:,0].astype(np.int64)*len(s.V)*2+key[:,1]; uk,inv=np.unique(K[cr],return_inverse=True); fi=np.zeros(len(uk),int); fi[inv]=np.flatnonzero(cr); a,b=key[fi,0],key[fi,1]; w=(f[a]/(f[a]-f[b]))[:,None]; n0=len(s.V); s.V=np.r_[s.V,s.V[a]*(1-w)+s.V[b]*w]; N=s.N[a]*(1-w)+s.N[b]*w; s.N=np.r_[s.N,N/np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]]; f=np.r_[f,np.zeros(len(uk))]
        ei=np.full(len(E),-1); ei[cr]=n0+inv; ei=ei.reshape(3,-1).T; O=[]; OL=[]
        for F_,e,q,l in zip(F,ei,sg,s.L[I]):
            c=(e>=0).sum()
            if c==2:
                k=next(k for k in range(3) if e[k]>=0 and e[k-1]>=0); A,B,C=F_[k],F_[(k+1)%3],F_[(k+2)%3]; x,y=e[k],e[k-1]; O+=[(A,x,y),(x,B,C),(x,C,y)]; OL+=[l]*3
            elif c==1: k=int(np.argmax(e>=0)); A,B,C=F_[k],F_[(k+1)%3],F_[(k+2)%3]; O+=[(A,e[k],C),(e[k],B,C)]; OL+=[l]*2
            else: O.append(tuple(F_)); OL.append(l)
        s.F=np.r_[np.delete(s.F,I,0),np.array(O)]; s.L=np.r_[np.delete(s.L,I),OL]; return f
    def ok(s,p,m=None):
        """only the part of the skin a view can see"""
        k={'side':s.N[:,0]>.05,'top':s.N[:,1]>.05,'front':(s.N[:,2]<-.02)&(s.V[:,2]<0),'rear':(s.N[:,2]>.02)&(s.V[:,2]>0)}[p]; return k if m is None else k&m(s.V)
    def lab(s,n):
        if n not in s.names: s.names.append(n)
        return s.names.index(n)
    def cut(s,name,C,p,m=None,lip=0,on=None,off=0.,**act):
        """everything inside the curve becomes part `name`. lip: a band round it (name+'_lip'). act: depth, wall..."""
        C=dense(C)
        for o in ([off,off+.0017] if not lip else [off,off+lip,off+lip+.0017]): s.split(s.sd(C,p)-o,s.ok(p,m))
        d=s.sd(C,p)-off; k=s.ok(p,m); fk=k[s.F].all(1); c=d[s.F].mean(1); hi=d[s.F].max(1); on_=~np.isin(s.L,[i for i,q in enumerate(s.names) if s.act.get(q,{}).get('open') and q!=name]) if on is None else np.isin(s.L,[s.lab(q) for q in on])
        s.L[fk&on_&(hi<1e-4)&(c<0)]=s.lab(name); 
        if lip: s.L[fk&on_&(hi<lip+1e-4)&(c>0)&(c<lip)]=s.lab(name+'_lip')
        if act: s.act[name]={**s.act.get(name,{}),**act}
        return s
    def drop(s,f,name='away'):
        """leave out every face whose middle passes f"""
        s.L[f(s.V[s.F].mean(1))]=s.lab(name); s.act[name]=dict(open=True,depth=.012,wall='paintdark'); return s
    def seam(s,C,p,w=.0042,m=None,closed=True,depth=.011,name='gap',on=('paint',),edge=.0016,rnd=None):
        """a shut line: a groove w wide along the curve"""
        C=dense(C,closed=closed)
        for o in(0,w/2,-w/2,w/2+edge,-w/2-edge):
            r=s.sd(C,p,closed); k=s.ok(p,m)
            if not closed: k=k&~r[1]; r=r[0]
            s.split(r-o,k)
        r=s.sd(C,p,closed); k=s.ok(p,m)
        if not closed: k=k&~r[1]; r=r[0]
        a=abs(r)[s.F]; s.L[k[s.F].all(1)&(a.max(1)<w/2+1e-4)&np.isin(s.L,[s.lab(q) for q in on])]=s.lab(name); s.act.setdefault(name,dict(depth=depth,wall='paintdark')); return s
    def line(s,C,p,h,w,m=None,closed=False,both=False):
        """a pressed crease or swelling: moves the skin h along its normal, fading over w to one side (or both)"""
        C=dense(C,closed=closed); r=s.sd(C,p,closed); k=s.ok(p,m)
        if not closed: k=k&~r[1]; r=r[0]
        a=abs(r)/w if both else np.where(r>0,r/w,9); d=np.where(k&(a<1),(1-np.clip(a,0,1)**2)**2*h,0); s.V=s.V+s.N*d[:,None]; return s
    def build(s,default_wall='paint',tilt=.75):
        """-> {part: (V,N,F)} with every recess given its walls"""
        out={}; dep=[]; 
        for n in s.names: a=s.act.get(n,{}); d=a.get('depth',0.); dep.append(d(s.V) if callable(d) else np.full(len(s.V),float(d)))
        dep=np.array(dep); push=[np.asarray(s.act.get(n,{}).get('dir',(0,0,0)),float) for n in s.names]; pos=lambda l,i:s.V[i]-(s.N[i] if not push[l].any() else -push[l])*dep[l,i][:,None]
        E=np.concatenate([s.F[:,[0,1]],s.F[:,[1,2]],s.F[:,[2,0]]]); EL=np.tile(s.L,3); fw=E[:,0]<E[:,1]; K=np.sort(E,1); K=K[:,0].astype(np.int64)*len(s.V)+K[:,1]; o=np.lexsort((~fw,K)); K=K[o]; E=E[o]; EL=EL[o]; j=np.flatnonzero((K[1:]==K[:-1])&(EL[1:]!=EL[:-1])); la,lb=EL[j],EL[j+1]; ea=E[j]; NB=s.N.copy(); Wl={}
        tl={}
        for x in set(zip(la,lb)):
            q=(la==x[0])&(lb==x[1]); a,b=x; e=ea[q]
            if a==b: continue
            da,db=dep[a,e[:,0]].mean(),dep[b,e[:,0]].mean()
            if abs(da-db)<1e-5 and not push[a].any() and not push[b].any(): continue
            hi,lo,sg=(a,b,1) if da<db else (b,a,-1); n=s.names[lo]; w=s.act.get(n,{}).get('wall',default_wall); A,B=pos(hi,e[:,0]),pos(hi,e[:,1]); C,D=pos(lo,e[:,1]),pos(lo,e[:,0]); fn=np.cross(B-A,D-A)*sg; fn/=np.maximum(np.linalg.norm(fn,axis=1),1e-9)[:,None]; m=len(e); vv=np.r_[A,B,C,D]; ff=np.r_[np.c_[np.arange(m),np.arange(m)+m,np.arange(m)+2*m],np.c_[np.arange(m),np.arange(m)+2*m,np.arange(m)+3*m]]; ff=ff if sg>0 else ff[:,::-1]
            # walls share a smooth normal along the edge
            nn=np.zeros_like(s.V); np.add.at(nn,e[:,0],fn); np.add.at(nn,e[:,1],fn); nn/=np.maximum(np.linalg.norm(nn,axis=1),1e-9)[:,None]; N=np.r_[nn[e[:,0]],nn[e[:,1]],nn[e[:,1]],nn[e[:,0]]]; Wl.setdefault(w,[]).append((vv,N,ff)); i=np.unique(e); t=tl.setdefault(hi,np.zeros_like(s.V)); t[i]+=nn[i]
        for l,n in enumerate(s.names):
            a=s.act.get(n,{}); f=s.F[s.L==l]
            if a.get('open') or not len(f): continue
            i,inv=np.unique(f,return_inverse=True); N=s.N.copy()
            if l in tl: t=tl[l]; k=np.linalg.norm(t,axis=1)>.1; N[k]=s.N[k]+t[k]/np.linalg.norm(t[k],axis=1)[:,None]*tilt; N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
            V=pos(l,i); fc=inv.reshape(-1,3)
            if callable(a.get('depth')) or a.get('flat'): fn=np.cross(V[fc[:,1]]-V[fc[:,0]],V[fc[:,2]]-V[fc[:,0]]); M=np.zeros_like(V); [np.add.at(M,fc[:,q],fn) for q in range(3)]; NN=M/np.maximum(np.linalg.norm(M,axis=1),1e-12)[:,None]
            else: NN=N[i]
            out.setdefault(a.get('mat',n),[]).append((V,NN,fc))
        for w,X in Wl.items(): out.setdefault(w,[]).extend(X)
        return {k:join(v) for k,v in out.items()}
def join(L):
    o=0; F=[]
    for v,n,f in L: F.append(f+o); o+=len(v)
    return np.concatenate([x[0] for x in L]),np.concatenate([x[1] for x in L]),np.concatenate(F)
def mirror(p): V,N,F=p; return join([p,(V*[-1,1,1],N*[-1,1,1],F[:,::-1])])
