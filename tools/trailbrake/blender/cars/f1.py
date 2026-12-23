"""Formula 1 car to the 2021 rules: hybrid-era proportions, halo, tight waist, stepped floor. Our own shapes and colours"""
import numpy as np, math
import trim as T
WB=3.62; PAINT=(.72,.74,.75); PAINT2=(.04,.54,.53); W={'f':(.8475,.335,-WB/2),'r':(.7975,.335,WB/2)}
def half(z,w,y0,y1,p=2.6,q=2.6,n=46,xc=0.,low=1.):
    """half a rounded section, bottom centre to top centre; p squareness above, q below; low narrows the underside"""
    a=np.linspace(-np.pi/2,np.pi/2,n); c,s=np.cos(a),np.sin(a); e=np.where(s>0,2/p,2/q); x=w*np.abs(c)**e*np.where(s<0,1-(1-low)*np.abs(s)**1.2,1); ym,h=(y0+y1)/2,(y1-y0)/2; return np.c_[xc+x,ym+h*np.sign(s)*np.abs(s)**e,np.full(n,z)]
def keyed(K,rows,n):
    A=np.array(rows,float); t=np.linspace(A[0,0],A[-1,0],n); D=K.pchip(A[:,0],A[:,1:],t); D=K.gsm(D,2.5,0,'free','free'); return np.c_[t,D]
def shell(K,rows,n=150,**k): return np.stack([half(r[0],*r[1:],**k) for r in keyed(K,rows,n)])
def foil(K,c,t=.12,camber=.09,n=26):
    """a wing section, chord 1, leading edge at 0, nose down for downforce"""
    x=(1-np.cos(np.linspace(0,np.pi,n)))/2; yt=t*5*(.2969*np.sqrt(x)-.126*x-.3516*x**2+.2843*x**3-.1036*x**4); yc=-camber*4*x*(1-x); return np.r_[np.c_[x,yc+yt],np.c_[x,yc-yt][-2:0:-1]]*c
def blade(K,P,span,m,t=.10,camber=.10,mir=True,ang=60):
    """span: [(x, y, z of the leading edge, chord, angle)...]"""
    A=np.array(span,float); u=np.linspace(0,1,max(8,len(A)*7)); D=K.pchip(np.linspace(0,1,len(A)),A,u); S=[]
    for x,y,z,c,a in D: f=foil(K,c,t,camber); q=math.radians(a); S.append(np.c_[np.full(len(f),x),y+f[:,0]*math.sin(q)+f[:,1]*math.cos(q),z+f[:,0]*math.cos(q)-f[:,1]*math.sin(q)])
    return P.loft(S,m,mir=mir,ang=ang)
SPINE=[(-2.86,.030,.180,.225,2.2,2.2),(-2.845,.050,.168,.240,2.2,2.2),(-2.78,.072,.160,.266,2.3,2.3),(-2.6,.090,.178,.332,2.5,2.5),(-2.35,.108,.215,.412,2.8,2.8),(-2.1,.135,.262,.492,3.1,3.),(-1.81,.178,.298,.572,3.4,3.2),(-1.45,.222,.262,.636,3.6,3.2),(-1.1,.268,.170,.676,3.6,3.),(-.8,.315,.110,.697,3.5,3.),(-.45,.352,.085,.700,3.4,3.),(0,.360,.080,.697,3.3,3.),(.3,.345,.080,.690,3.1,3.),(.6,.330,.080,.655,2.8,3.),(.95,.290,.085,.585,2.5,2.8),(1.3,.215,.10,.500,2.3,2.6),(1.65,.145,.135,.420,2.2,2.4),(1.95,.095,.175,.365,2.2,2.3),(2.2,.055,.205,.330,2.2,2.2)]
def build(K,P):
    P.WARP[0]=lambda z:z-.18*np.interp(z,[-1.6,-.95,.35,1.25],[0,1,1,0])   # cockpit, halo and air intake sit well forward
    Rd=K.rounded
    # nose, tub and engine cover
    m=K.Mesh(shell_(K,SPINE,230)); up=lambda V:V[:,1]>.4
    m.cut('cock',Rd([(-.70,-.3),(-.66,.13),(-.50,.225),(-.2,.268),(.05,.268),(.16,.22),(.18,-.3)],[0,.08,.1,.1,.06,.06,0]),'top',up,open=True,depth=.03,wall='carbon')
    m.cut('b1',Rd([(-3,.0),(-3,.60),(-2.42,.60),(-2.18,.0)],0),'side',depth=0.,mat='paint2'); m.cut('b2',Rd([(.55,-.1),(1.45,.9),(2.4,.9),(2.4,-.1)],0),'side',depth=0.,mat='paint2'); m.cut('b2',Rd([(1.22,-.3),(1.42,.3),(2.4,.3),(2.4,-.3)],0),'top',up)
    m.seam([(-1.56,.1),(-1.56,.8)],'side',closed=False,w=.003); m.seam([(-1.56,-.5),(-1.56,.5)],'top',closed=False,w=.003,m=up); m.seam([(.42,.1),(.42,.8)],'side',closed=False,w=.003); m.act['gap']=dict(depth=.006,wall='black',mat='hole')
    P.skins(m); s=P.Skin({'a':(m.V,m.N,m.F)})
    # airbox and spine fin
    G=shell(K,[(.215,.118,.690,.935,2.4,2.8),(.26,.135,.640,.955,2.4,2.8),(.45,.145,.56,.966,2.3,2.8),(.75,.135,.50,.968,2.25,2.7),(1.0,.112,.45,.960,2.15,2.5),(1.18,.092,.42,.915,2.1,2.4),(1.45,.062,.38,.785,2.,2.2),(1.8,.032,.33,.610,2.,2.),(2.08,.014,.30,.490,2.,2.)],90); a=K.Mesh(G); a.cut('b2',Rd([(.80,.30),(1.10,1.1),(2.4,1.1),(2.4,.3)],0),'side',depth=0.,mat='paint2'); o=a.build(); [P.obj(*(lambda q:(q[0],q[2]))(K.mirror(v)),k,N=K.mirror(v)[1]) for k,v in o.items()]
    q=half(.215,.118,.690,.935,2.4,2.8); q=np.r_[q,(q*[-1,1,1])[-2:0:-1]]; c=q.mean(0); P.loft([q,c+(q-c)*.90+[0,0,-.012],c+(q-c)*.84+[0,0,.004],c+(q-c)*.72+[0,0,.12],c+(q-c)*.02+[0,0,.14]],['carbon','dark'][0],caps=False,ang=50); P.plate([K.oval(0,.808,.092,.095)],.004,'dark','front',at=(0,0,.30)); P.box((.006,.20,.10),'carbon',at=(0,.81,.25),bevel=.002)
    P.plate([Rd([(1.10,.80),(1.30,.885),(1.60,.80),(1.76,.60),(1.6,.5)],[.03,.06,.05,.03,.03])],.008,'paint2',at=(0,0,0),bevel=.003)
    P.loft([np.c_[x+0*f[:,0],1.000+f[:,1],.36+f[:,0]] for x in np.linspace(-.10,.10,5) for f in[foil(K,.09,.22,0)]],'calY',ang=60); P.box((.022,.05,.05),'carbon',at=(0,.976,.40),bevel=.006)
    # side pods, undercut, with their inlets
    G=[]
    for r in keyed(K,[(-.42,.200,.350,.600,3.6,3.4,.515,.96),(-.36,.212,.332,.612,3.6,3.4,.512,.93),(-.1,.235,.255,.615,3.4,3.,.495,.80),(.25,.245,.170,.600,3.,2.8,.470,.72),(.6,.235,.110,.560,2.7,2.7,.420,.74),(.95,.205,.095,.500,2.5,2.6,.330,.82),(1.3,.165,.095,.430,2.3,2.5,.215,.9),(1.62,.125,.105,.365,2.2,2.4,.120,.95),(1.9,.085,.130,.310,2.2,2.3,.060,1.)],110): G.append(half(r[0],r[1],r[2],r[3],r[4],r[5],46,r[6],r[7]))
    G=np.array(G); g2=np.array([np.r_[g,(g*[-1,1,1]+[2*c_,0,0])[-2:0:-1]] for g,c_ in zip(G,keyed(K,[(-.42,.515),(-.36,.512),(-.1,.495),(.25,.470),(.6,.420),(.95,.330),(1.3,.215),(1.62,.120),(1.9,.060)],110)[:,1])]); k=[i for i,z in enumerate(g2[:,0,2]) if z>.62][0]; P.loft(g2[:k+1],'paint',mir=True,caps=False,ang=180); P.loft(g2[k:],'paint2',mir=True,caps=False,ang=180); q=g2[0]; c=q.mean(0); P.loft([q,c+(q-c)*.95+[0,0,-.016],c+(q-c)*.90+[0,0,.0],c+(q-c)*.80+[0,0,.10],c+(q-c)*.7+[0,0,.22]],'carbon',mir=True,caps=False,ang=50); P.obj(c+(q-c)*.74+[0,0,.19],[tuple(range(len(q)))],'mesh',mir=True)
    for i in range(5): z=.18+i*.075; P.loft([[(x,.612-.0*i-(i*.0055)-(x-.40)**2*1.2+.002,z-.001),(x,.622-i*.0055-(x-.40)**2*1.2,z+.03),(x,.618-i*.0055-(x-.40)**2*1.2,z+.032),(x,.606-i*.0055-(x-.40)**2*1.2,z+.001)] for x in np.linspace(.36,.54,8)],'black',mir=True)
    floor(K,P); front(K,P); rear(K,P); halo(K,P); links(K,P); wheels(K,P); cockpit(K,P); return s
def shell_(K,rows,n): G=shell(K,rows,n); G[:,-1,0]=0; G[:,0,0]=0; return G
def floor(K,P):
    e=K.rounded([(-1.02,.0),(-1.02,.26),(-.86,.60),(-.70,.735),(.70,.735),(1.20,.70),(1.36,.55),(1.44,.43),(1.62,.41),(1.62,.0)],[0,.05,.1,.05,.1,.1,.06,.05,.01,0]); full=np.r_[e[:,::-1],(e*[1,-1])[::-1][:,::-1]]; k=np.r_[True,np.linalg.norm(np.diff(full,axis=0),axis=1)>1e-5]; P.plate([full[k]],.012,'carbon','top',at=(0,.062,0),bevel=.003); P.box((.30,.012,2.7),'wood',at=(0,.045,.20),bevel=.002)
    for x0 in(.755,): P.loft([[(x0-.03,.070,z),(x0-.018,.096,z),(x0-.014,.096,z),(x0-.022,.066,z)] for z in np.linspace(-.60,.62,14)],'carbon',mir=True)
    for i in range(6): z=-.45+i*.19; P.box((.055,.016,.10),'black',at=(.700,.066,z),rot=(0,-18,0),bevel=.003,mir=True)
    # diffuser
    P.loft([[(x,.058,1.50),(x,.085,1.72),(x,.165,1.98),(x,.235,2.14),(x,.245,2.135),(x,.18,1.965),(x,.10,1.71),(x,.072,1.50)] for x in np.linspace(-.50,.50,21)],'carbon',ang=60); [P.plate([[(1.58,.045),(1.95,.055),(2.15,.11),(2.16,.235),(1.98,.175),(1.75,.09)]],.005,'carbon',at=(x,0,0),mir=True) for x in(.14,.26,.38,.498)]
    # bargeboards
    for i,(z,x,h,l) in enumerate(((-1.18,.34,.27,.20),(-1.06,.42,.30,.20),(-.94,.50,.32,.20),(-.82,.58,.34,.19),(-.70,.655,.33,.18))):
        P.loft([[(x+.05*t**1.5-.006,.06,z+l*t),(x+.05*t**1.5+.03,.06+h*.5,z+l*t+.01),(x+.05*t**1.5+.02,.06+h*(.75+.25*t),z+l*t+.03),(x+.05*t**1.5+.015,.06+h*(.75+.25*t),z+l*t+.03),(x+.05*t**1.5+.024,.06+h*.5,z+l*t+.01),(x+.05*t**1.5-.012,.06,z+l*t)] for t in np.linspace(0,1,9)],'carbon',mir=True,ang=50)
    P.tube([(.33,.43,-1.02),(.52,.45,-.93),(.70,.40,-.74),(.735,.25,-.66),(.735,.07,-.62)],[.012,.016,.018,.016,.010],'carbon',mir=True,squash=.35,n=30)
def front(K,P):
    B=[(0,.105,-2.80,.21,2),(.24,.105,-2.80,.21,2),(.36,.115,-2.79,.25,5),(.62,.105,-2.755,.26,6),(.955,.110,-2.69,.22,5)]; blade(K,P,B,'carbon',.10,.05)
    for i,(z0,y0,c,a) in enumerate(((-2.575,.125,.105,13),(-2.495,.150,.10,21),(-2.420,.183,.092,29),(-2.352,.222,.080,36))): blade(K,P,[(.245,y0-.012-.012*i,z0-.03,c*.55,a*.35),(.33,y0,z0-.022,c,a),(.62,y0+.004,z0,c*1.02,a),(.945,y0-.010*i,z0+.045-.006*i,c*.86,a*.8)],'paint2' if i==3 else ('paint' if i==2 else 'carbon'),.09,.09)
    P.plate([K.rounded([(-2.80,.070),(-2.76,.165),(-2.62,.265),(-2.30,.290),(-2.235,.255),(-2.235,.070)],[.02,.05,.08,.03,.03,.02])],.012,'paint2',at=(.972,0,0),mir=True,bevel=.004); P.loft([[(.93,.062,z),(1.0,.060,z),(1.0,.068,z),(.93,.070,z)] for z in np.linspace(-2.78,-2.23,6)],'carbon',mir=True); P.tube([(.985,.215,-2.70),(1.0,.225,-2.5),(.985,.23,-2.30)],.012,'carbon',mir=True,squash=.4)
    for x in(.075,): P.loft([[(x+.004,y,z0),(x+.010,y,(z0+z1)/2),(x+.004,y,z1),(x-.004,y,z1),(x-.010,y,(z0+z1)/2),(x-.004,y,z0)] for y,z0,z1 in((.115,-2.79,-2.60),(.19,-2.74,-2.50),(.24,-2.68,-2.42))],'paint2',mir=True,ang=50)
    P.loft([np.c_[K.oval(0,0,.020,.012,n=16)[:,0],.262+K.oval(0,0,.020,.012,n=16)[:,1],np.full(16,z)] for z in(-2.852,-2.83)],'calY')
    for i in range(3): blade(K,P,[(.12+.012*i,.36-.03*i,-2.20+.05*i,.10,8),(.26,.30-.035*i,-2.17+.05*i,.09,12),(.30,.22-.03*i,-2.14+.05*i,.07,14)],'carbon',.06,.05)
def rear(K,P):
    blade(K,P,[(0,.795,2.055,.27,10),(.25,.800,2.055,.27,10),(.40,.815,2.065,.25,11),(.505,.835,2.08,.23,12)],'carbon',.11,.10); blade(K,P,[(0,.870,2.285,.165,36),(.30,.872,2.285,.165,36),(.505,.878,2.285,.155,34)],'paint2',.08,.07); P.text('TRAILBRAKE',.052,'paint',put=lambda u,v:(np.array([u,.925+v*.62,2.378+v*.55]),np.array([0,.5,.86])),view='rear',width=1.3,up=.004,sub=1)
    P.plate([K.rounded([(1.97,.470),(1.985,.900),(2.03,.945),(2.45,.945),(2.46,.80),(2.40,.62),(2.36,.330),(2.18,.30),(2.12,.44)],[.04,.05,.03,.02,.05,.08,.05,.04,.06])],.010,'paint',at=(.512,0,0),mir=True,bevel=.003); [P.box((.012,.005,.13),'hole',at=(.514,.900-i*.020,2.09),rot=(-10,0,0),bevel=0,mir=True) for i in range(4)]; [P.box((.012,.10,.005),'hole',at=(.514,.42,2.21+i*.030),rot=(10,0,0),bevel=0,mir=True) for i in range(4)]
    for x in(.055,): P.loft([[(x+.003,y,z0),(x+.007,y,(z0+z1)/2),(x+.003,y,z1),(x-.003,y,z1),(x-.007,y,(z0+z1)/2),(x-.003,y,z0)] for y,z0,z1 in K.cspline([(.33,1.96,2.10),(.55,1.98,2.09),(.76,2.06,2.17),(.86,2.14,2.23)],14)],'carbon',mir=True,ang=50)
    P.box((.05,.035,.16),'carbon',at=(0,.885,2.24),rot=(14,0,0),bevel=.01); blade(K,P,[(0,.605,1.86,.09,8),(.24,.612,1.87,.075,8)],'carbon',.1,.05); P.plate([K.rounded([(1.84,.58),(1.86,.64),(1.96,.64),(1.95,.58)],.01)],.005,'carbon',at=(.243,0,0),mir=True)
    P.loft([half_ring(K,z,w,y0,y1) for z,w,y0,y1 in((1.85,.12,.22,.40),(2.1,.085,.23,.36),(2.36,.055,.245,.335),(2.44,.045,.25,.325))],'carbon',ang=60); P.box((.075,.055,.01),'red_l',at=(0,.288,2.445),bevel=.004); T.helper_pipe((0,.435,2.10),.055,.30,tilt=4); [T.helper_pipe((x,.375,2.08),.016,.2) for x in(-.045,.045)]
def half_ring(K,z,w,y0,y1): o=K.oval(0,(y0+y1)/2,w,(y1-y0)/2,p=2.8,n=28); return np.c_[o,np.full(28,z)]
def halo(K,P):
    P.tube([(.262,0.730,.215),(.292,0.775,.10),(.300,0.835,-.08),(.285,0.868,-.26),(.215,0.880,-.46),(.11,0.880,-.575),(0,0.878,-.61),(-.11,0.880,-.575),(-.215,0.880,-.46),(-.285,0.868,-.26),(-.300,0.835,-.08),(-.292,0.775,.10),(-.262,0.730,.215)],.024,'carbon',n=90,seg=16,squash=.8); P.tube([(0,0.875,-.605),(0,0.810,-.685),(0,0.730,-0.805),(0,0.660,-.84)],[.017,.014,.017,.028],'carbon',n=20,squash=1.5)
    P.loft([[(x*1.0,0.898-.0*abs(x),-.60+abs(x)**2*2.4),(x,0.904,-.585+abs(x)**2*2.4),(x,0.899,-.56+abs(x)**2*2.4)] for x in np.linspace(-.2,.2,17)],'paint2',ang=60)
    # mirrors on their stalks
    S=[]; c=np.array([.545,.705,-.545])
    for z,k_ in((-.05,.1),(-.045,.5),(-.02,.9),(.01,1.),(.03,.98)): o=K.oval(0,0,.088*k_,.030*k_,p=3.5,n=28); S.append(np.c_[c[0]+o[:,0],c[1]+o[:,1],np.full(28,c[2]+z)])
    P.loft(S,'paint2',mir=True,ang=60); o=K.oval(0,0,.080,.024,p=3.5,n=28); P.MIRR.extend([[c[0],c[1],c[2]+.0305],[-c[0],c[1],c[2]+.0305]]); P.obj(np.c_[c[0]+o[:,0],c[1]+o[:,1],np.full(28,c[2]+.0305)],[tuple(range(28))],'mirror',mir=True); P.tube([(.335,.630,-.56),(.42,.68,-.55),(.47,.70,-.545)],.009,'carbon',mir=True,squash=.4); P.tube([(.60,.690,-.545),(.62,.64,-.50),(.60,.600,-.42)],.008,'carbon',mir=True,squash=.4)
def links(K,P):
    fx,fz=.74,-WB/2; rx,rz=.66,WB/2; t=lambda a,b,r=.017,s=.32,m='carbon':P.tube([a,b],r,m,mir=True,squash=s,seg=14)
    for a,b in(((.19,.500,-2.02),(fx,.455,fz-.03)),((.215,.505,-1.50),(fx,.455,fz+.02)),((.165,.340,-1.98),(fx,.225,fz-.03)),((.20,.330,-1.46),(fx,.225,fz+.02)),((.18,.44,-2.06),(fx,.36,fz-.115)),((.20,.520,-1.74),(fx-.05,.250,fz))): t(a,b)
    for a,b in(((.16,.385,1.42),(rx,.445,rz-.03)),((.10,.375,1.95),(rx,.445,rz+.03)),((.18,.220,1.40),(rx,.215,rz-.03)),((.10,.215,2.02),(rx,.215,rz+.03)),((.17,.40,1.52),(rx,.26,rz-.02)),((.10,.30,2.0),(rx,.32,rz+.11))): t(a,b)
    P.tube([(.09,.300,1.83),(rx,.325,rz)],.034,'carbon',mir=True,squash=.8)
def wheels(K,P):
    for g,w,x0 in(('wf',.305,.0),('wr',.405,.0)):
        W_=w/2; P.tyre(g,.335,.172,w,'slick',letters=('RACING  C3','RACING  C3'),bulge=1.015); P.lathe([(.243,W_*1.0145),(.262,W_*1.0135),(.262,W_*1.018),(.243,W_*1.019)],'calY',g,seg=112,ang=30)
        f=W_-.012; P.rim(g,.1651,w*.93,'gun','satin',lipw=.010); P.spokes(g,10,[(.040,.010,f-.050,.030,.004),(.075,.0075,f-.036,.024,.008),(.115,.0065,f-.026,.020,.013),(.153,.008,f-.022,.016,.020)],'gun',twin=.001,bevel=.0018); P.lathe([(0,f-.046),(.034,f-.046),(.044,f-.052),(.048,f-.09)],'gun',g,seg=48,ang=35); P.centrelock(g,f-.046,'calR',.026)
        P.lathe([(.150,-.075),(.152,W_*.45),(.120,W_*.62),(.05,W_*.64),(0,W_*.64)],'carbon','h'+g[1],seg=56,ang=40); P.lathe([(.150,-.075),(.156,-.085),(.150,-.095),(.04,-.095)],'carbon','h'+g[1],seg=56,ang=40); P.loft([[(-.10-q*.03,y+a,zz+b) for a,b in((-.03,-.05),(.03,-.05),(.035,.0),(.0,.05),(-.035,.0))] for q,y,zz in((0,.05,-.05),(1,.06,-.13),(2,.07,-.17))],'carbon','h'+g[1])
def cockpit(K,P):
    def trough(z,w,y0,y1): a=np.linspace(np.pi,2*np.pi,30); c,q=np.cos(a),np.sin(a); return np.c_[w*np.sign(c)*np.abs(c)**.6,y1+(y1-y0)*q*np.abs(q)**-.25,np.full(30,z)]
    P.loft([trough(*q) for q in((-1.25,.17,.24,.50),(-.78,.21,.18,.60),(-.5,.262,.13,.655),(.10,.285,.12,.66),(.17,.26,.2,.65))],'dark',closed=False,caps=False,ang=180); 
    P.loft([[(.205,.655,z),(.275,.672,z),(.290,.655,z),(.285,.56,z),(.215,.56,z),(.180,.62,z)] for z in(-.32,-.2,0,.15)],'black',mir=True,bevel=.012,seg=3); P.box((.40,.16,.07),'black',at=(0,.640,.185),rot=(-10,0,0),bevel=.03,seg=3); P.seat((0,.02,.12),'carbon','black',shell=None,h=.52,w=.42,rake=46,harness=None)
    P.loft([[(x,.655+.0*x,-.70+abs(x)**2*1.0),(x,.700-abs(x)*.05,-.640+abs(x)**2*1.2),(x,.697-abs(x)*.05,-.632+abs(x)**2*1.2),(x,.645,-.675+abs(x)**2*1.0)] for x in np.linspace(-.185,.185,13)],'glassd',ang=60)
    # the wheel: a slab with a screen, grips, knobs and lights
    c=np.array([0,.600,-.455]); q=math.radians(24); U=np.array([0,math.cos(q),math.sin(q)*-1.]); N_=np.array([0,math.sin(q),math.cos(q)]); X=np.array([1.,0,0]); at=lambda x,y,d=0.:c+X*x+U*y+N_*d
    P.HAND[0]='sw'; P.SW[:]=[c.tolist(),N_.tolist()]
    P.plate([K.rounded([(-.118,.052),(.118,.052),(.136,.020),(.120,-.062),(.045,-.075),(-.045,-.075),(-.120,-.062),(-.136,.020)],.022)],.022,'carbon','front',at=tuple(c),rot=(-24,0,0),bevel=.005)
    for sx in(-1,1): P.tube([at(sx*.118,.055),at(sx*.140,.020,.004),at(sx*.138,-.03,.004),at(sx*.118,-.072)],.0165,'alcan',n=16)
    P.obj([at(x,y,.0125) for x,y in((-.054,-.012),(.054,-.012),(.054,.040),(-.054,.040))],[(0,1,2,3)],'screen'); P.DISP.append(dict(p=at(0,.014,.0132).tolist(),u=U.tolist(),n=N_.tolist(),w=.106,h=.050,kind='wheel')); P.RIM[0]=.138; P.DISP.append(dict(p=at(0,.0478,.0132).tolist(),u=U.tolist(),n=N_.tolist(),w=.108,h=.0075,kind='leds'))
    for i,(x,y,cc) in enumerate(((-.085,.030,'calR'),(-.085,.005,'calY'),(-.083,-.022,'satin'),(.085,.030,'paint2'),(.085,.005,'white'),(.083,-.022,'calR'),(-.036,-.045,'calY'),(0,-.048,'paint2'),(.036,-.045,'satin'),(-.105,.018,'white'),(.105,.018,'calY'))): P.aim(P.lathe([(0,.012),(.0075 if i<6 or i>8 else .012,.012),(.0085 if i<6 or i>8 else .013,.002),(.009,0)],cc,seg=18),at(x,y,.011),N_)
    for x,y,t in((-.085,.018,'N'),(-.085,-.007,'PIT'),(-.083,-.034,'RAD'),(.085,.018,'DRS'),(.085,-.007,'OT'),(.083,-.034,'BOX'),(-.036,-.063,'STRAT'),(0,-.066,'TYRE'),(.036,-.063,'DIFF')): P.label(t,.0042,lambda u,v:at(x+u,y+v,.0128),'white',P.HAND[0])
    P.HAND[0]='body'
SHOTS=[((3.6,1.35,-5.6),(0,.36,-.5),50),((-3.5,1.5,5.4),(0,.42,.4),50),((8.6,.75,0),(0,.45,0),50),((1.5,1.0,-4.4),(.30,.32,-2.0),50),((2.4,3.4,-2.6),(0,.4,-.2),40),((0,.80,.10),(0,.66,-1),20)]
K=()
