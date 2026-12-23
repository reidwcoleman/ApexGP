"""The fittings of a cabin: stitched seams, vents, knobs, switches, door cards, visors, stalks, wheels worth holding. Everything is laid on what is already there by throwing rays at it."""
import math,numpy as np,bpy,carkit as K,parts as P
from mathutils import Matrix,Vector as Vec; from mathutils.bvhtree import BVHTree
W=np.array; TURN=Matrix.Rotation(-math.pi/2,4,'Y')   # a turned piece (made along x) stands out of the surface
P.MATS.update({'thread':('solid',(.62,.62,.60),.8,0),'threadR':('solid',(.75,.07,.05),.8,0),'threadT':('solid',(.60,.44,.28),.8,0),'grey':('solid',(.36,.36,.365),.95,0),'mark':('solid',(.85,.85,.83),.5,0),'hint':('solid',(.95,.55,.12),.4,0),'sheet':('solid',(.60,.61,.62),.42,.9),'yellow':('solid',(.90,.72,.10),.5,0),'net':('solid',(.10,.10,.105),.85,0)})
class Face:
    def __init__(s,*O):
        V=[];F=[]
        for o in O: n=len(V); V+=[o.matrix_basis@v.co for v in o.data.vertices]; F+=[tuple(n+i for i in p.vertices) for p in o.data.polygons]
        s.t=BVHTree.FromPolygons(V,F)
    def ray(s,o,d):
        h=s.t.ray_cast(Vec(o),Vec(d).normalized())
        if h[0] is None: return None
        n=W(h[1]); return W(h[0]),(n if n@W(d)<0 else -n)
    def on(s,x,y): return s.ray((x,y,.6),(0,0,-1))      # what the driver sees at that height
    def top(s,x,z): return s.ray((x,1.3,z),(0,-1,0))
    def side(s,z,y): return s.ray((.25,y,z),(1,0,0))
def frame(h,up=(0,1,0),lift=0):
    p,n=h; n=n/np.linalg.norm(n); up=(0,0,-1) if abs(n@W(up,float))>.97 else up; x=np.cross(up,n); x/=np.linalg.norm(x); y=np.cross(n,x); m=Matrix([[x[i],y[i],n[i],p[i]+n[i]*lift] for i in range(3)]+[[0,0,0,1]]); return m
def put(o,M): o.matrix_local=M; return o
def turned(pf,m,M,seg=24,g='body',mir=False,ang=35): return put(P.lathe(pf,m,g,seg=seg,mir=mir,ang=ang),M@TURN)
def block(sz,m,M,at=(0,0,0),bevel=.002,g='body',mir=False,tilt=0): return put(P.box(sz,m,g,bevel=bevel,mir=mir),M@Matrix.Translation(Vec(at))@Matrix.Rotation(math.radians(tilt),4,'X'))
def stitch(H,m='thread',step=.0078,ln=.0052,r=.00085,g='body',mir=False,off=0):
    """thread along a run of (point, normal)"""
    H=[h for h in H if h is not None]
    if len(H)<2: return
    Q=W([h[0] for h in H]); N=W([h[1] for h in H]); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1))]; n=int(s[-1]/step); V=[];F=[]
    for i in range(n):
        a,b=(i+.5)*step-ln/2,(i+.5)*step+ln/2; A,B=[W([np.interp(t,s,Q[:,k]) for k in range(3)]) for t in(a,b)]; nn=W([np.interp(a,s,N[:,k]) for k in range(3)]); nn/=np.linalg.norm(nn)+1e-9; d=B-A; d/=np.linalg.norm(d)+1e-9; w=np.cross(nn,d); A=A+w*off; B=B+w*off; C=(A+B)/2; k=len(V); V+=[A,C+w*r,B,C-w*r,C+nn*r*1.3]; F+=[(k,k+1,k+4),(k+1,k+2,k+4),(k+2,k+3,k+4),(k+3,k,k+4)]
    if V: P.obj(V,F,m,g,mir=mir,clean=False,ang=180)
def seam(H,thread='thread',g='body',mir=False,gap=.0042,line='black'):
    """a sewn join: the fold, and a row of thread each side of it"""
    H=[h for h in H if h is not None]
    if len(H)<3: return
    P.tube([h[0]+h[1]*.0002 for h in H],.0011,line,g,n=min(90,len(H)*3),seg=6,mir=mir)
    for k in(-1,1): stitch(H,thread,g=g,mir=mir,off=k*gap)
def vent(M,w,h,mir=False,bez='satin',n=4,knob=True):
    """a slatted outlet"""
    o,i=K.rounded([(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)],h*.22),K.rounded([(-w/2+.006,-h/2+.006),(w/2-.006,-h/2+.006),(w/2-.006,h/2-.006),(-w/2+.006,h/2-.006)],h*.16); put(P.plate([o,i],.010,bez,'front',bevel=.002,mir=mir),M@Matrix.Translation((0,0,.003))); block((w-.01,h-.01,.002),'hole',M,(0,0,.0006),0,mir=mir)
    for k in range(n): block((w-.012,.0022,.011),'black',M,(0,-h/2+.006+(k+.5)*(h-.012)/n,.003),.0006,mir=mir,tilt=24)
    if knob: block((.007,h*.34,.006),'plastic',M,(0,0,.010),.0015,mir=mir)
def eyeball(M,r=.036,mir=False,bez='satin'):
    """a round outlet"""
    turned([(r,0),(r*1.03,.004),(r*.98,.010),(r*.86,.011),(r*.82,.004),(r*.80,-.010),(0,-.012)],bez,M,36,mir=mir); turned([(r*.80,.0005),(0,.0005)],'hole',M,30,mir=mir)
    for k in(-1.5,-.5,.5,1.5): y=k*r*.36; block((2*math.sqrt(max(0,(r*.80)**2-y*y)),.0024,.010),'black',M,(0,y,.004),.0006,mir=mir,tilt=20)
    turned([(r*.16,.0),(r*.17,.011),(r*.12,.013),(0,.013)],bez,M,16,mir=mir)
def knob(M,r=.014,l=.016,m='black',mark='mark',mir=False,cap=None):
    turned([(r*1.35,0),(r*1.35,.0012),(r*1.05,.0016),(r,.003),(r*.96,l*.9),(r*.86,l),(0,l)],m,M,28,mir=mir); block((r*.12,r*.8,.0008),mark,M,(0,r*.5,l+.0003),0,mir=mir)
    if cap: turned([(r*.6,l),(r*.55,l+.001),(0,l+.0012)],cap,M,20,mir=mir)
def switches(M,n,w=.024,h=.017,gap=.003,m='plastic',lit=(),mir=False,base='gloss'):
    T=n*w+(n-1)*gap; block((T+.010,h+.010,.004),base,M,(0,0,.001),.002,mir=mir)
    for i in range(n): x=-T/2+w/2+i*(w+gap); block((w,h,.007),m,M,(x,0,.004),.0022,mir=mir,tilt=7); block((w*.34,.0014,.0006),'hint' if i in lit else 'mark',M,(x,h*.16,.0083),0,mir=mir,tilt=7); block((w*.16,.0014,.0006),'mark',M,(x,-h*.06,.0083),0,mir=mir,tilt=7)
def toggle(M,m='alub',up=True,name=None,guard=None,h=.0045):
    turned([(.0085,0),(.0085,.002),(.0065,.0025),(.0055,.006),(0,.006)],'steel',M,6); d=1 if up else -1; put(P.lathe([(.0022,0),(.0034,.016),(.0030,.018),(0,.019)],m,seg=12),M@Matrix.Translation((0,0,.005))@Matrix.Rotation(-.42*d,4,'X')@TURN)
    if name: tag(name,h,M,(0,-.018,.0008))
    if guard: put(P.tube([(-.010,-.004,.0),(-.010,.002,.020),(.010,.002,.020),(.010,-.004,.0)],.0016,guard,n=16,seg=8),M)
def tag(s,h,M,at,m='mark',g='body',mir=False):
    o=P.label(s,h,lambda u,v:(u+at[0],v+at[1],at[2]),m,g); return put(o,M)
def rivets(H,r=.0032,m='steel'):
    for h in H:
        if h is not None: turned([(r,0),(r*.9,r*.35),(r*.5,r*.6),(0,r*.68)],m,frame(h),10,ang=180)
def grid(F,z0,z1,y0,y1,nz=26,ny=14,lift=.010,shape=lambda z,y:(z,y)):
    """a padded patch on the door: full in the middle, tucked in at its edge"""
    S=[]; E=[]
    for u in np.linspace(0,1,nz):
        R=[]
        for v in np.linspace(0,1,ny):
            z,y=shape(z0+(z1-z0)*u,y0+(y1-y0)*v); h=F.side(z,y); e=min(u,1-u)*abs(z1-z0),min(v,1-v)*abs(y1-y0); t=min(1,min(e)/.018); R.append((h[0]+h[1]*(-.001+lift*math.sin(t*math.pi/2))) if h else (R[-1] if R else W([.7,y,z])))
        S.append(R)
    return S
def door(F,z0,z1,ytop,ybot,accent='alcan',body='leather',thread='thread',pull='satin',arm=None,speaker=True,switch=True):
    """a door card: soft insert with a sewn edge, armrest, pull, speaker, window switches. z0 is the front end"""
    H=lambda P2:[F.side(z,y) for z,y in P2]; mid=arm if arm is not None else (ytop+ybot)/2
    P.loft(grid(F,z0+.05,z1-.04,mid+.035,ytop-.035),accent,mir=True,closed=False,caps=False,ang=180); R=K.rounded([(z0+.044,mid+.029),(z1-.034,mid+.029),(z1-.034,ytop-.029),(z0+.044,ytop-.029)],.012); R=np.r_[R,R[:1]]; q=[h for h in H(R) if h]; stitch([(h[0]+h[1]*.0006,h[1]) for h in q],thread,mir=True)
    S=[]   # armrest
    for u in np.linspace(0,1,30):
        z=z0+.02+(z1-z0-.04)*u; k=math.sin(min(1,min(u,1-u)*7)*math.pi/2); h=F.side(z,mid)
        if h is None: continue
        c=h[0]; D=.012+.050*k; S.append([(c[0]+.012,mid+.020,z),(c[0]-D*.55,mid+.022,z),(c[0]-D*.92,mid+.016,z),(c[0]-D,mid+.002,z),(c[0]-D*.94,mid-.016,z),(c[0]-D*.5,mid-.040,z),(c[0]+.012,mid-.052,z)])
    if len(S)>3: P.loft(S,body,mir=True,ang=70); stitch([(W(r[2])+[0,.0004,0],W([-.3,.95,0])) for r in S[3:-3]],thread,mir=True)
    a=F.side(z0+.10,mid+.075); b=F.side(z0+.24,mid+.085)
    if a and b and pull: P.tube([a[0],a[0]+[-.030,.004,.012],(a[0]+b[0])/2+[-.040,.004,0],b[0]+[-.030,.004,-.012],b[0]],[.007,.0085,.0085,.0085,.007],pull,mir=True,n=30,squash=1.3); [turned([(.013,0),(.012,.004),(0,.005)],pull,frame(h),20,mir=True) for h in(a,b)]
    h=F.side(z0+.13,(ybot+mid)/2-.02)
    if speaker and h: M=frame(h); turned([(.062,0),(.064,.004),(.058,.007),(.054,.003)],'plastic',M,44,mir=True); turned([(.054,.003),(.03,.006),(0,.007)],'mesh',M,36,mir=True)
    if switch and len(S)>9: c=S[8][2]; switches(frame((W(c)+[.014,.006,0],W([-.15,.98,0])),(0,0,-1)),2,.020,.026,mir=True)
def visors(F,x,z,w=.33,h=.13,m='leather',thread='thread',lean=16):
    for sx in(-1,1):
        q=F.ray((sx*x,.9,z),(0,1,0))
        if q is None: continue
        M=Matrix.Translation(Vec(q[0]+[0,-.020,0]))@Matrix.Rotation(math.radians(90-lean),4,'X'); put(P.box((w,h,.016),m,bevel=.007,seg=3),M); L=K.rounded([(-w/2+.008,-h/2+.008),(w/2-.008,-h/2+.008),(w/2-.008,h/2-.008),(-w/2+.008,h/2-.008)],.012); stitch([(W(M@Vec((a,b,-.0083))),W(M.to_3x3()@Vec((0,0,-1)))) for a,b in np.r_[L,L[:1]]],thread); stitch([(W(M@Vec((a,b,.0083))),W(M.to_3x3()@Vec((0,0,1)))) for a,b in np.r_[L,L[:1]]],thread)
def stalks(c,tilt,r=.085,m='black',back=.055,n=2):
    """the column's shroud and the levers either side of it"""
    q=math.radians(tilt); A=W([0,math.sin(q),math.cos(q)]); U=W([0,math.cos(q),-math.sin(q)]); c=W(c,float)-A*back; M=Matrix([[1,U[0]*0,A[0]*0,c[0]],[0,U[1],A[1],c[1]],[0,U[2],A[2],c[2]],[0,0,0,1]]); put(P.box((.088,.074,.13),m,bevel=.016,seg=3),M@Matrix.Translation((0,-.006,-.055)))
    for sx in(-1,1)[:n]:
        put(P.tube([(sx*.03,.006,-.01),(sx*.075,.010,-.004),(sx*(r+.045),.020,.0)],[.0062,.0052,.0072],m,n=18,seg=12,squash=.7),M); block((.020,.004,.0006),'mark',M,(sx*(r+.030),.019,.0064),0)
    turned([(.013,0),(.013,.004),(.007,.005),(0,.005)],'steel',M@Matrix.Translation((.046,-.010,-.040))@Matrix.Rotation(math.pi/2,4,'Y'),20)
def grip(c,tilt,r,thick,thread='thread',flat=0.,pads=True,m='alcan'):
    """sewing round the inside of the rim, and swellings where the thumbs go. Goes on after P.wheel"""
    q=math.radians(tilt); U=W([0,math.cos(q),-math.sin(q)]); X=W([1.,0,0]); A=np.cross(X,U); c=W(c,float)
    def p(a,rr): return c+X*math.sin(a)*rr+U*max(math.cos(a)*rr,-r*(1-flat)*(rr/r))
    H=[]
    for a in np.linspace(0,2*math.pi,150): d=(c-p(a,r)); d/=np.linalg.norm(d); n=d*.80+A*.60; H.append((p(a,r)+n*thick*1.01,n))
    stitch(H,thread,.0072,.0060,.0010,g='sw')
    if pads:
        for a0 in(math.pi/2,-math.pi/2):
            for k in(-1,1): P.tube([p(a0+k*t,r-.0035) for t in(.12,.22,.34,.46)],[thick*.96,thick*1.16,thick*1.13,thick*.97],m,'sw',n=14)
def horn(c,tilt,w=.062,h=.050,m='leather',badge='crest',thread=None):
    """the padded middle of a road car's wheel"""
    q=math.radians(tilt); M=Matrix([[1,0,0,c[0]],[0,math.cos(q),-math.sin(q)*-1,c[1]],[0,-math.sin(q),math.cos(q),c[2]],[0,0,0,1]]); S=[]
    for z,k in((-.012,.90),(.006,1.0),(.016,.97),(.023,.86),(.026,.60),(.027,.02)): o=K.oval(0,0,w*k,h*k,0,3.2,48); S.append(np.c_[o[:,0]*(1-.10*np.sign(-o[:,1])*np.abs(o[:,1]/h)),o[:,1],np.full(48,z)])
    put(P.loft(S,m,'sw',ang=60),M)
    if thread: o=K.oval(0,0,w*.80,h*.80,0,3.2,60); o=np.r_[o,o[:1]]; stitch([(W(M@Vec((a*(1-.10*np.sign(-b)*abs(b/h)),b,.0243))),W(M.to_3x3()@Vec((0,0,1)))) for a,b in o],thread,g='sw')
    if badge=='crest': S=[(-.010,.012),(.010,.012),(.0105,.0),(.006,-.010),(0,-.014),(-.006,-.010),(-.0105,.0)]; put(P.plate([K.rounded(S,.002)],.002,'gold','sw','front',bevel=.0006),M@Matrix.Translation((0,0,.0278))); put(P.plate([K.rounded(W(S)*.45,.001)],.002,'red','sw','front',bevel=.0004),M@Matrix.Translation((0,0,.0288)))
    elif badge: put(P.lathe([(.013,0),(.0125,.002),(0,.0028)],badge,'sw',seg=28),M@Matrix.Translation((0,0,.0268))@TURN)
    return M
def bolts(c,tilt,r,n=6,m='alub',lift=.0185):
    q=math.radians(tilt)
    M=Matrix([[1,0,0,c[0]],[0,math.cos(q),math.sin(q),c[1]],[0,-math.sin(q),math.cos(q),c[2]],[0,0,0,1]])
    for i in range(n): a=i*2*math.pi/n+.26; put(P.lathe([(.0042,0),(.0042,.003),(.0032,.0038),(.0020,.0038),(.0019,.0014),(0,.0014)],m,'sw',seg=12),M@Matrix.Translation((math.cos(a)*r,math.sin(a)*r,lift))@TURN)
def paddles(c,tilt,x=.095,m='carbon',back=.030):
    q=math.radians(tilt); M=Matrix([[1,0,0,c[0]],[0,math.cos(q),math.sin(q),c[1]],[0,-math.sin(q),math.cos(q),c[2]],[0,0,0,1]])
    for sx in(-1,1): put(P.plate([K.rounded([(sx*a,b) for a,b in((x-.045,-.020),(x+.020,-.016),(x+.034,.030),(x+.020,.066),(x-.004,.052),(x-.020,.014))][::sx],.006)],.004,m,'sw','front',bevel=.0014),M@Matrix.Translation((0,0,-back))); 
def gaiter(at,h=.085,w=.055,m='leather',thread='thread',ring='satin',lean=0):
    """the soft boot at the foot of a gear lever"""
    S=[]; at=W(at,float)
    for t in np.linspace(0,1,13): k=(1-t)**.75*(w-.010)+.010; k*=1+.05*math.sin(t*22); o=K.oval(0,0,k,k*1.15,0,3.4-1.2*t,36); S.append(np.c_[at[0]+o[:,0],np.full(36,at[1]+h*t),at[2]+o[:,1]+lean*t])
    P.loft(S,m,ang=180); o=K.oval(0,0,w+.003,w*1.15+.003,0,3.4,40); P.tube(np.c_[at[0]+o[:,0],np.full(40,at[1]+.002),at[2]+o[:,1]],.0045,ring,n=60,closed=True,seg=8)
    for k in range(4): a=k*math.pi/2+math.pi/4; stitch([(at+[math.cos(a)*(((1-t)**.75*(w-.010)+.010)),h*t,math.sin(a)*1.1*((1-t)**.75*(w-.010)+.010)+lean*t],W([math.cos(a),.4,math.sin(a)])) for t in np.linspace(.04,.92,20)],thread)
def pedals(x,z,y=.27,m='sheet',n=3,back='black',arm=.24):
    for i in range(n):
        q=x+(-.085,.0,.090)[i] if n==3 else x+(-.045,.055)[i]; w,h=((.052,.060),(.056,.060),(.044,.105))[i if n==3 else i+1]; P.box((w,h,.008),m,at=(q,y,z),rot=(-28,0,0),bevel=.003); P.tube([(q,y+.01,z-.01),(q,y+arm*.46,z-.09),(q,y+arm,z-.10)],.007,back,n=12)
        for k in range(3): P.box((w*.78,.005,.004),'rubber',at=(q,y-.018+k*.018,z+.006+(-.0095+k*.0095)),rot=(-28,0,0),bevel=.0012)
def hose(P2,r=.030,m='black',n=70):
    """a ribbed air hose"""
    Q=K.cspline(W(P2,float),n); P.tube(P2,[r*(1+.07*(i%2)) for i in range(n*2)],m,n=n*2,seg=16)
def bulkhead(z,w,y0=.16,y1=.78,m='liner'):
    """closes the footwells: the wall in front, and a kick panel at each side"""
    P.box((w,y1-y0,.02),m,at=(0,(y0+y1)/2,z),bevel=.004); P.box((.02,y1-y0,.62),m,at=(w/2,(y0+y1)/2,z+.30),bevel=.004,mir=True)
