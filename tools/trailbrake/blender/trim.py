"""pieces every car needs, fitted to its own skin: linings, lamps, mirrors, wipers, bumpers, dashboards"""
import numpy as np, math
import carkit as K, parts as P
LIN=[]   # the last cabin lining made
def lining(m,zc,arches,ybot=.13,xin=.5,mat='dash',ymin=.25,off=(.028,.02,.012),wells='liner'):
    """the inside of the cabin, and a tub over each wheel. arches: (z,y,r,outer x)"""
    keep=[m.lab(n) for n in('paint','seal','gap','trimb','roof')]; f=m.F[np.isin(m.L,keep)]; c=m.V[f].mean(1); f=f[(c[:,2]>zc[0])&(c[:,2]<zc[1])&(c[:,1]>ymin)]; i,inv=np.unique(f,return_inverse=True); V=m.V[i]-m.N[i]*np.array(off); V[:,0]=np.maximum(V[:,0],0); q=K.mirror((V,-m.N[i],inv.reshape(-1,3)[:,::-1])); LIN[:]=[P.obj(q[0],q[2],mat,N=q[1])]
    for z,y,r,xo in arches: a=np.degrees(np.arccos(np.clip((ybot-y)/r,-1,1))); P.lathe([(r,xo),(r,xin),(r*.5,xin-.01),(.02,xin-.01)],wells,seg=56,a0=-a,a1=a,at=(0,y,z),mir=True,ang=40)
def floor(G,axles,rw=.42,xin=.52,y=None,mat='liner'):
    b=G[:,0]; V=[]
    for i in range(0,len(b),4):
        x,yy,z=b[i]; x=max(0,x-.004)
        for a in axles:
            if abs(z-a)<rw: x=min(x,xin)
        V+=[(x,(yy if y is None else y)+.004,z),(-x,(yy if y is None else y)+.004,z)]
    P.obj(V,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(V)//2-1)],mat,clean=False,ang=180)
def roundlamp(at,d,r,ring='chrome',mir=True,depth=.07,style='h4',ringw=.12,glass=True,dome=.12,ringd=.018):
    """a round lamp facing d: rim, bowl, bulb, and a fluted or clear cover"""
    a=lambda o:P.aim(o,at,d); k=lambda pf,m,**q:a(P.lathe(pf,m,mir=mir,seg=q.pop('seg',56),**q))
    if ring: k([(r*(1-ringw),.002),(r*(1-ringw*.5),ringd*.75),(r,ringd*.35),(r*1.03,-.004),(r*1.03,-.03),(r*(1-ringw),-.02)],ring,ang=60)
    q=r*(1-ringw*.6); k([(q,.0),(q*.95,-depth*.35),(q*.75,-depth*.75),(q*.4,-depth),(0,-depth*1.05)],'refl',ang=60)
    if style=='h4': k([(0,-depth*.45),(q*.16,-depth*.46),(q*.2,-depth*.6),(q*.2,-depth)],'alub',seg=20)
    if style=='proj': k([(0,-depth*.06),(q*.38,-depth*.14),(q*.56,-depth*.3)],'lens'); k([(q*.56,-depth*.3),(q*.64,-depth*.25),(q*.66,-depth)],'satin')
    if glass:
        k([(0,r*dome),(q*.35,r*dome*.88),(q*.7,r*dome*.5),(q*.92,r*dome*.12),(q,0)],'lens',ang=180)
        if style=='h4':
            for x in np.linspace(-.8,.8,13): h=math.sqrt(1-x*x)*q*.96; k_=[]; a(P.obj([(r*dome*(1-(x*x+(y/q)**2))+.0006,y,x*q+s) for y in np.linspace(-h,h,8) for s in(-.0012,.0012)],[(2*i,2*i+1,2*i+3,2*i+2) for i in range(7)],'lens',mir=mir,clean=False))
def mirror(c,w,h,d,mat='paint',p=3.,foot=None,flat=.02,tilt=0,rim='black'):
    """a door mirror centred at c, w wide, h high, d deep, with its foot at a point on the door"""
    S=[]; c=np.array(c,float)
    for z,k in[(-d*.62,.05),(-d*.60,.30),(-d*.48,.62),(-d*.25,.87),(0,.99),(d*.2,1.0),(d*.32,.985)]: o=K.oval(0,0,w/2*k,h/2*k,math.radians(tilt),p,36); S.append(np.c_[c[0]+o[:,0],c[1]+o[:,1],np.full(36,c[2]+z)])
    P.loft(S,mat,mir=True,ang=60); o=K.oval(0,0,w/2-.004,h/2-.004,math.radians(tilt),p,36); e=lambda q,z:np.c_[c[0]+q[:,0],c[1]+q[:,1],np.full(len(q),c[2]+z)]; P.loft([e(o,d*.30),e(o,d*.375),e(o*.94,d*.38),e(o*.92,d*.35)],rim,mir=True,caps=False,ang=40); P.obj(e(o*.935,d*.362),[tuple(range(36))],'mirror',mir=True)
    P.MIRR+=[[c[0],c[1],c[2]+d*.362],[-c[0],c[1],c[2]+d*.362]]
    if foot is not None: f=np.array(foot,float); P.tube([c+[-w*.36,-h*.30,0],(c+[-w*.42,-h*.45,0]+f)/2,f],[.017,.014,.020],mat if mat!='paint' else 'black',mir=True,squash=1.5,n=10)
def cabmirror(c,w=.235,h=.062,stalk=.07):
    """the mirror over the dash, on its stalk from the windscreen"""
    c=np.array(c,float); S=[]
    for z,k in((-.022,.55),(-.018,.85),(-.006,1.),(.006,1.)): o=K.oval(0,0,w/2*k,h/2*k,0,3.4,40); S.append(np.c_[c[0]+o[:,0],c[1]+o[:,1]-.004*(o[:,0]/w*2)**2,np.full(40,c[2]+z)])
    P.loft(S,'black',ang=60); o=K.oval(0,0,w/2-.005,h/2-.005,0,3.4,40); P.obj(np.c_[c[0]+o[:,0],c[1]+o[:,1]-.004*(o[:,0]/w*2)**2,np.full(40,c[2]+.0066)],[tuple(range(40))],'mirror'); h=P.LAST[0].hit((c[2]-.085,.004),'top'); h=h if h and h[0][1]>c[1] else None; e=h[0]*[0,1,1]+[0,-.004,0] if h else c+[0,stalk,-.05]; P.tube([c+[0,.004,-.02],c+[0,.010,-.045],(c+e)/2+[0,-.004,-.012],e],[.011,.008,.008,.015],'black',n=14,seg=10); P.aim(P.lathe([(0,.004),(.018,.003),(.021,-.004)],'black',seg=20),e,-h[1] if h else (0,-1,.02)); P.MIRR.append([c[0],c[1],c[2]+.0066])
def wiper(s,a,b,y=lambda t:0,up=.012,pivot=None,view='front',m='black'):
    """blade from a to b (x,y in the front view), arm from pivot"""
    q=[]
    for t in np.linspace(0,1,12):
        h=s.hit((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t),view)
        if h: q.append(h[0]+h[1]*up)
    P.tube(q,.0045,m,squash=1.7,n=20,seg=8)
    if pivot is not None: h=s.hit(pivot,view); mid=q[len(q)//2]; n=h[1]; P.tube([h[0],h[0]+n*.02,mid+n*.012],[.012,.009,.005],m,n=10,seg=8)
def shield(s,at,r=.026,view='front',a='gold',b='red'):
    p=K.rounded([(-.92*r,1.15*r),(.92*r,1.15*r),(r,-.2*r),(0,-1.25*r),(-r,-.2*r)],[r*.15,r*.15,r*.7,r*.4,r*.7])
    for k,z0,z1,m in((1,0,.0035,a),(.55,.003,.0046,b)):
        V=[]
        for z in(z0,z1):
            for q in p*k: h=s.hit((at[0]+q[0],at[1]+q[1]),view); V.append(h[0]+h[1]*z)
        n=len(p); P.obj(V,[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n,2*n))],m)
def numberplate(at,tilt=0,w=.50,h=.112,txt='LRP 911',back=True,m='plate',num='num',mir=False):
    P.box((w,h,.006),m,at=at,rot=(tilt,0,0),bevel=.002); t=math.radians(tilt); sg=1 if back else -1; P.text(txt,h*.56,num,put=lambda u,v:(np.array([at[0]+sg*u,at[1]+v*math.cos(t),at[2]+sg*.0034+v*math.sin(t)]),np.array([0,0,float(sg)])),view='rear' if back else 'front',sub=1)
def ribbon(path,sec,m,mir=True,bevel=0,ang=35,n=60,caps=True,up=None,**k):
    """a bumper: a section (out, y) carried round a path seen from above [(x,z)...] or [(x,z,dy)...]"""
    q=np.array(path,float); q=K.cspline(q,n) if len(q)>2 else q; T=np.gradient(q[:,:2],axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; N=np.c_[T[:,1],-T[:,0]]; c=np.array([0,0]); 
    if ((q[:,:2]-c)*N).sum()<0: N=-N
    dy=q[:,2] if q.shape[1]>2 else np.zeros(len(q)); return P.loft([[(p[0]+n_[0]*o,y+d,p[1]+n_[1]*o) for o,y in sec] for p,n_,d in zip(q[:,:2],N,dy)],m,mir=mir,bevel=bevel,ang=ang,caps=caps,**k)
def dash(xs,prof,m='dash',ang=45):
    """prof(x) -> list of (y,z) from the screen's foot round to the floor side"""
    return fine([[(x,y,z) for y,z in prof(x)] for x in xs],m,ang)
def fine(S,m,ang=45):
    """a loft with rounded folds and enough points for soft shadows"""
    S=np.asarray(S,float); a,b=S.shape[:2]; d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(S,axis=1),axis=2).mean(0))]; t=np.unique(np.concatenate([np.linspace(d[i],d[i+1],max(3,int((d[i+1]-d[i])/.010)+1)) for i in range(b-1)])); S=np.stack([K.pchip(d,r,t) for r in S]); u=np.linspace(0,a-1,(a-1)*4+1); S=np.stack([K.pchip(np.arange(a,dtype=float),S[:,j],u) for j in range(S.shape[1])],1); V,F=P.grid(S); return P.obj(V,F,m,ang=ang)
def grille(s,pts,m='black',up=.004,r=.003,view='top',n=12,mir=True,seg=6):
    """bars laid over an opening: pts = pairs of ends"""
    for a,b in pts:
        q=[s.hit((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t),view) for t in np.linspace(0,1,n)]; P.tube([h[0]+h[1]*up for h in q if h],r,m,mir=mir,seg=seg,n=n)
def helper_pipe(at,r,l=.12,tilt=0,m='exh',mir=False):
    P.aim(P.lathe([(r*.86,0),(r*.95,.002),(r,-.002),(r,-l),(r*.88,-l),(r*.86,-.01),(r*.8,-l*.8),(0,-l*.8)],m,mir=mir,seg=40),at,(0,math.sin(math.radians(tilt)),math.cos(math.radians(tilt))))
def bowl(s,poly,view='front',depth=.1,m='gloss',steps=((1.,.006),(.97,.45),(.88,.8),(.5,1.),(.02,1.02)),n=56,dirn=None,mir=True,pull=.35):
    """the hollow behind a lamp cover: follows the cover at its edge, flattens towards the back"""
    p=K.dense(poly,.004); i=np.linspace(0,len(p),n,endpoint=False).astype(int); p=p[i]; c=p.mean(0); d=np.array(dirn if dirn is not None else dict(front=(0,0,1),rear=(0,0,-1),side=(-1,0,0))[view],float); d/=np.linalg.norm(d); E=[]
    for q in p:
        for k in(.985,.96,.92): 
            h=s.hit(tuple(c+(q-c)*k),view)
            if h: break
        E.append(h[0])
    E=np.array(E); m0=E.mean(0); S=[]
    for k,z in steps: R=m0+(E-m0)*k; a=(R-m0)@d; S.append(R-np.outer(a*(1-k)*pull,d)+d*z*depth)
    P.loft(S,m,caps=False,ang=60,mir=mir); return m0
def slats(s,A,B,n,m='black',h=.012,t=.003,tilt=.6,view='top',mir=True,k=10,back=1,sink=.0,inv=False):
    """blades across an opening: A, B are its two long sides (curves in the view)"""
    A,B=K.cspline(A,40),K.cspline(B,40)
    for q in np.linspace(0,1,n):
        a,b=[np.array([np.interp(q,np.linspace(0,1,40),C[:,j]) for j in(0,1)]) for C in(A,B)]; S=[]
        for u in np.linspace(0,1,k):
            r=s.hit(tuple(a+(b-a)*u),view)
            if r is None: continue
            p,nn=r; e=np.array([0,0,back],float); f=nn*math.sin(tilt)+e*math.cos(tilt); f/=np.linalg.norm(f); g=np.cross(f,[1.,0,0]); g/=np.linalg.norm(g); p=p-nn*sink; S.append([p-f*h+g*t/2,p+g*t/2,p-g*t/2,p-f*h-g*t/2])
        P.loft(S,m,mir=mir,ang=50)
def crease(m,C,p,h=.006,w=.05,**k): return m.line(K.cspline(C,80),p,h,w,**k)
def splash(xs,y0,y1,z,m='dash',t=.02): P.box((xs*2,y1-y0,t),m,at=(0,(y0+y1)/2,z),bevel=.01)
