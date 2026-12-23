"""What people drove to the circuit: five road cars, race transporters, enclosed trailers and canopies. blender -b -P vehicles.py [-- name...] -> assets-src/trailbrake/build/vehicles_<name>.npz, then vehicles_pack.py
Frame as for the race cars: x right, y up, z back, nose at -z, wheels on y=0. The road cars share one lattice of body lines, stretched to each shape, then get their own glass, lamps, shut lines and arches."""
import sys,os,math; H=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[H,H+'/cars']
import bpy,numpy as np,carkit as K,parts as P; from common import arch; import delta as D
W=np.array; Rd=K.rounded; OUT=os.path.join(H,'../../../assets-src/trailbrake/build/')
P.MATS.update({'lampf':('solid',(.62,.65,.68),.10,0),'trim':('solid',(.09,.09,.095),.6,0),'glassw':('solid',(.10,.115,.125),.05,0),'tl':('solid',(.50,.02,.02),.14,0),'white2':('solid',(.86,.86,.85),.34,0),'alum':('solid',(.72,.73,.74),.34,1),'tank':('solid',(.80,.80,.82),.18,1),'inkA':('paint',(1,0,1),.3,0),'inkB':('paint',(0,1,1),.3,0),'canvas':('paint',(1,0,1),.86,0),'canvas2':('solid',(.84,.84,.82),.88,0),'cool':('solid',(.10,.30,.55),.4,0),'tool':('solid',(.62,.07,.06),.3,0),'tyreb':('solid',(.135,.135,.137),.88,0),'under':('solid',(.05,.05,.052),.9,0),'orangel':('solid',(.95,.45,.05),.2,0),'floorg':('solid',(.40,.40,.41),.9,0)})
def pw(xs,ys): return lambda v:np.interp(v,xs,ys)+(np.minimum(v-xs[0],0)+np.maximum(v-xs[-1],0))
def wheel(g,x,z,r=.33,w=.215,spoke=5,m='alum',dual=False):
    t=[(-w/2+.012,r*.66),(-w/2,r*.80),(-w/2+.012,r*.955),(-w/2+.045,r),(w/2-.045,r),(w/2-.012,r*.955),(w/2,r*.80),(w/2-.012,r*.66)]
    for sg in(-1,1):
        L=[[(sg*(x+q[0]),r+q[1]*math.cos(a),z+q[1]*math.sin(a)) for q in t] for a in np.linspace(0,2*math.pi,25)[:-1]]; V=W(L).reshape(-1,3); n=len(t); F=[(i*n+j,i*n+j+1,((i+1)%24)*n+j+1,((i+1)%24)*n+j) for i in range(24) for j in range(n-1)]; P.obj(V,F if sg>0 else [f[::-1] for f in F],'tyreb',g,ang=50)
        xo=sg*(x+w/2); C=lambda rr,dx,k=24:[(xo-sg*dx,r+rr*math.cos(a),z+rr*math.sin(a)) for a in np.linspace(0,2*math.pi,k+1)[:-1]]
        ring=W(C(r*.665,.012)+C(r*.60,.020)+C(r*.58,.075)); F=[(i+24*j,(i+1)%24+24*j,(i+1)%24+24*(j+1),i+24*(j+1)) for j in(0,1) for i in range(24)]; P.obj(ring,F if sg<0 else [f[::-1] for f in F],m,g,ang=40); P.obj(W([(xo-sg*.075,r,z)]+C(r*.60,.075)),[((0,i+1,(i+1)%24+1) if sg<0 else (0,(i+1)%24+1,i+1)) for i in range(24)],'under',g)
        for i in range(spoke):
            a=i*2*math.pi/spoke; q=[]
            for rr,hw,dx in((.0,.05,.028),(.16,.052,.024),(.40,.036,.022),(.63,.052,.022)): q.append([(xo-sg*dx,r+r*rr*math.cos(a)+s*r*hw*1.6*-math.sin(a),z+r*rr*math.sin(a)+s*r*hw*1.6*math.cos(a)) for s in(-1,1)])
            V=W(q).reshape(-1,3); B=V+[-sg*.03,0,0]; F=[(2*j,2*j+1,2*j+3,2*j+2) for j in range(3)]; E_=[(2*j,2*j+2,2*j+10,2*j+8) for j in range(3)]+[(2*j+3,2*j+1,2*j+9,2*j+11) for j in range(3)]; F=F+E_; P.obj(np.r_[V,B],F if sg<0 else [f[::-1] for f in F],m,g,ang=30)
        P.lathe([(0,.012),(r*.13,.010),(r*.15,0),(r*.15,-.02)],'trim',g,seg=12,at=(xo-sg*.026,r,z),rot=(0,90-90*sg,0))
def rails(up,lo,ym,sx,tail=None):
    """the lattice, stretched: up/lo say where each point along the car goes above and below the shoulder"""
    out=[]
    for j,r in enumerate(D.R):
        f=up if j>=7 else lo; q=[]
        for p in r['p']: q.append((float(f(p[0])),p[1]*sx,float(ym(p[2])),*p[3:]))
        if j>=7 and tail: q=tail(j-7,q)
        o=dict(p=q)
        if 'k' in r: o['k']=[float(f(v)) for v in r['k']]
        out.append(o)
    return out
def roadcar(g,z0,z1,axf,axr,cowl,roof0,roof1,glass1,tail1,ys,sx,rw=.33,tail=None,win=None,look='car',spoke=5,van=False,doors=2,far=False):
    if not far: roadcar(g+'f',z0,z1,axf,axr,cowl,roof0,roof1,glass1,tail1,ys,sx,rw,tail,win,look,spoke,van,doors,True)
    lo=pw([-1.995,-1.24,1.24,1.912],[z0,axf,axr,z1]); up=pw([-1.94,-1.24,-.93,-.78,-.30,1.10,1.65,1.83],[z0+.06,(z0+.06)*.45+(cowl-.13)*.55,cowl-.13,cowl,roof0,roof1,glass1,tail1]); ym=pw([.25,.54,.765,.885,1.363],ys)
    G=K.skin(rails(up,lo,ym,sx,tail),float(up(D.ZA)),float(up(D.ZB)),(float(up(D.K[0])),float(up(D.K[1]))),**{**D.SK,'nt':(60,120,60),'nv':8})[0]; i=np.unique(np.r_[np.arange(0,G.shape[0],12 if far else 4),G.shape[0]-1]); j=np.unique(np.r_[np.arange(0,G.shape[1],8 if far else 2),G.shape[1]-1]); G=G[i][:,j] if G.shape[0]>G.shape[1] else G[np.unique(np.r_[np.arange(0,G.shape[0],8 if far else 2),G.shape[0]-1])][:,np.unique(np.r_[np.arange(0,G.shape[1],12 if far else 4),G.shape[1]-1])]; m=K.Mesh(G)
    if far:
        m.seam=lambda *a,**k:m; c0=m.cut; m.cut=lambda n,*a,**k:m if n in('hd','fog','seal','np','in') else c0(n,*a,**{q:(0. if q=='depth' else v) for q,v in k.items() if q!='dir'})
    belt=ys[3]; yr=ys[4]; Y=lambda t:belt+(yr-belt)*t; hi=lambda V:V[:,1]>belt-.03; X=lambda x:x*sx*1.025; fr=lambda V:V[:,2]<axf-.3; rr=lambda V:V[:,2]>axr-.05
    U=lambda L:[(float(up(a)),Y(b)) for a,b in L]
    # glass
    w=W([(-.8,.135),(.640,.115),(.668,.15),(.655,.25),(.555,.70),(.505,.845),(-.8,.90)]); m.cut('seal',Rd(np.c_[X(w[:,0]),Y(w[:,1])],[0,.02,.02,.05,.05,.04,0]),'front',lambda V:(V[:,2]<roof0+.2)&(V[:,1]>Y(.09)),depth=.003,mat='glassw',wall='trim')
    for i,q in enumerate(win or [[(-.640,.035),(-.245,.765),(.262,.80),(.215,.045)],[(.300,.045),(.345,.80),(.895,.79),(1.20,.40),(1.13,.065)]]): m.cut('win%d'%i,Rd(U(q) if win is None else [(a,Y(b)) for a,b in q],.03),'side',hi,depth=.004,mat='glassw',wall='trim')
    b=W([(-.8,.17),(.53,.17),(.575,.24),(.47,.78),(.43,.82),(-.8,.84)]) if look!='pickup' else W([(-.8,.16),(.56,.16),(.58,.22),(.50,.62),(.46,.66),(-.8,.66)]); b=b if not(tail and look=='car') else np.c_[b[:,0],np.where(b[:,1]<.3,b[:,1]+.11,b[:,1])]; m.cut('glassr',Rd(np.c_[X(b[:,0]),Y(b[:,1])],[0,.04,.04,.05,.05,0]),'rear',(lambda V:(V[:,2]>roof1-.15)&(V[:,1]>Y(.1))),depth=.003,mat='glassw',wall='trim')
    for z,n in((axf,'archf'),(axr,'archr')): m.cut(n,arch(z,rw,rw+.052,-.1,p=2.1),'side',lambda V:V[:,0]>.4,open=True,depth=.05,wall='under')
    # shut lines
    y0=ys[0]+.09; zb=float(up(.27)) if not van else float(up(-.05)); za=float(up(-.74)) if not van else cowl+.10; ze=min(axr-.30,float(up(1.05))) if not van else roof1*.55; S=lambda q,**k:m.seam(q,'side',w=.009,depth=.012,**k)
    S(Rd([(za,belt-.02),(za-.02,(y0+belt)/2),(za+.02,y0),(zb,y0),(zb+.01,belt),(zb+.02,Y(.9)),(roof0+.05,Y(.86))],[.03,.1,.05,.03,.1,.02,.05]),closed=False)
    if doors==2: S(Rd([(zb,y0),(axr-rw-.12,y0),(axr-rw+.02,rw+.28),(ze+.10,belt-.05),(ze+.12,belt+.04)],[0,.04,.1,.05,0]),closed=False)
    m.seam(Rd([(float(up(-1.90)),-.6),(float(up(-1.90)),X(.50)),(float(up(-1.5)),X(.68)),(cowl-.10,X(.735))],[0,.08,.1,0]),'top',m=lambda V:V[:,1]<belt+.10,closed=False,w=.009,depth=.012)
    for z in(zb-.14,)+((ze+.02,) if doors==2 else ()): m.cut('hd',Rd([(z-.085,belt-.095),(z-.085,belt-.068),(z+.085,belt-.066),(z+.085,belt-.093)],.010),'side',depth=-.012,mat='paint',wall='paint')
    # face and tail
    a,c=ys[1],ys[2]; F=lambda t:a+(c-a)*t; big=look in('suv','pickup','van')
    m.cut('gr',Rd([(-.6,F(-.12) if big else F(.10)),(X(.36),F(-.12) if big else F(.10)),(X(.42),F(.62)),(-.6,F(.66))],[0,.04,.03,0]),'front',fr,depth=.03,dir=(0,0,1),mat='trim',wall='black'); m.cut('hl',Rd([(X(.47),F(.20)),(X(.45),F(.74)),(X(.70),F(.92)),(X(.93),F(.95)),(X(.93),F(.44)),(X(.70),F(.18))],[.02,.03,.05,.02,.02,.05]),'front',lambda V:(V[:,2]<axf-rw-.14),depth=.006,mat='lampf',wall='black')
    m.cut('in',Rd([(-.6,ys[0]+.07),(X(.60),ys[0]+.07),(X(.66),a-.10),(-.6,a-.085)],[0,.04,.04,0]),'front',fr,depth=.04,dir=(0,0,1),mat='under',wall='black'); m.cut('fog',Rd([(X(.68),ys[0]+.12),(X(.70),a-.09),(X(.82),a-.06),(X(.82),ys[0]+.15)],.02),'front',fr,depth=.02,dir=(0,0,1),mat='trim',wall='black')
    q=[(X(.66),F(.05)),(X(.62),F(.80)),(X(.95),F(.86)),(X(.95),F(.10))] if look in('car',) else [(X(.70),F(.0)),(X(.70),Y(.10) if look!='pickup' else F(.84)),(X(.95),Y(.10) if look!='pickup' else F(.84)),(X(.95),F(.0))]; m.cut('tl',Rd(q,.03),'rear',lambda V:V[:,2]>axr+rw+.12,depth=.004,mat='tl',wall='black')
    m.cut('bb',Rd([(-.9,ys[0]-.2),(X(1.1),ys[0]-.2),(X(1.1),ys[0]+.13),(-.9,ys[0]+.13)],0),'rear',rr,depth=.002,mat='trim',wall='trim')
    if look!='pickup': m.seam(Rd([(-.6,a-.02),(X(.62),a-.02),(X(.66),F(.8)),(X(.66),Y(.05) if not tail else F(.90))],[0,.05,.08,0]),'rear',m=rr,closed=False,w=.009,depth=.012)
    if look in('suv','pickup'): m.cut('sill',Rd([(-9,-.2),(9,-.2),(9,ys[0]+.10),(-9,ys[0]+.10)],0),'side',depth=.003,mat='trim',wall='trim')
    if look=='pickup': m.cut('bed',Rd([(roof1+.42,-.9),(tail1-.10,-.9),(tail1-.10,X(.62)),(roof1+.42,X(.62))],[0,0,.05,.05]),'top',lambda V:(V[:,1]>belt-.12)&(V[:,2]>roof1+.3),depth=0.,mat='under',wall='paint')
    NM={'gap':'under','seal':'trim','glassr':'glassw','hd':'paint','archf':'under','archr':'under'}
    for k,v in m.build().items(): q=K.mirror(v); P.obj(q[0],q[2],k if k in P.MATS else NM.get(k,'trim'),g,N=q[1])
    # what isn't skin
    if far:
        for z in(axf,axr):
            for s_ in(-1,1): a=np.linspace(0,2*math.pi,13)[:-1]; x=s_*X(.838); o_=[(x,rw+rw*math.cos(t),z+rw*math.sin(t)) for t in a]; q_=[(x-s_*.2,b,c) for _,b,c in o_]; h_=[(x+s_*.004,rw+rw*.64*math.cos(t),z+rw*.64*math.sin(t)) for t in a]; P.obj(o_+q_,[tuple(range(12))]+[(i,(i+1)%12,(i+1)%12+12,i+12) for i in range(12)],'tyreb',g,ang=40); P.obj(h_,[tuple(range(12))],'alum',g)
        P.box((X(.70)*2,.03,z1-z0-.75),'under',g,at=(0,ys[0]+.06,(z0+z1)/2),bevel=0); zm=float(up(-.52)) if not van else cowl+.30; P.box((.20,.17,.10),'paint',g,at=(X(.86)+.08,belt+.075,zm),bevel=0,mir=True); return
    for z in(axf,axr): wheel(g,X(.838)-.105,z,rw,.215 if rw<.36 else .25,spoke)
    P.box((X(.70)*2,.03,z1-z0-.75),'under',g,at=(0,ys[0]+.06,(z0+z1)/2)); [P.box((X(.82)*2,ys[2]-ys[0]-.05,.02),'under',g,at=(0,(ys[2]+ys[0])/2,z)) for z in(axf+rw+.10,axr-rw-.10)]
    zm=float(up(-.52)) if not van else cowl+.30; P.loft([[(X(.86)+.02+dx,belt+.075+r*.62*math.sin(t),zm+r*.45*math.cos(t)) for t in np.linspace(0,2*math.pi,13)[:-1]] for dx,r in((0,.05),(.03,.105),(.13,.112),(.17,.085))],'paint',g,mir=True,ang=60); P.box((.08,.03,.05),'trim',g,at=(X(.80),belt+.045,zm),mir=True); P.box((.14,.115,.004),'glassw',g,at=(X(.86)+.10,belt+.075,zm+.056),bevel=0,mir=True)
    P.box((.42,.20,.05),'trim',g,at=(0,F(.25),z1-.022),bevel=.012); P.box((.32,.155,.012),'plate',g,at=(0,F(.25),z1+.005),bevel=.003)
    if look in('suv',): [P.tube([(X(.50)*s,yr-.012,roof0+.25),(X(.50)*s,yr+.045,roof0+.36),(X(.50)*s,yr+.045,roof1-.10),(X(.50)*s,yr-.012,roof1)],.014,'trim',g,seg=6,n=10) for s in(-1,1)]
def deck(z2,z3,yd,end):
    """a boot (or a load bed) behind the cabin: roof ends at z2, glass reaches yd at z3, then flat to the tail"""
    def f(j,q):
        fx=(.60,.54,.31,0.)[j]; k=[p for p in q if p[0]<=z2-.05]; top=k[-1][2]; x=k[-1][1]; dy=(-.030,-.012,.004,.010)[j]; wd=(.70,.57,.32,0.)[j]*1.03
        return k+[(z2,x,top-.012,.5),(z2+(z3-z2)*.5,x+(wd-x)*.45,(top+yd)/2+dy*.5),(z3,wd,yd+dy,.6),((z3+end)/2,wd,yd+dy+.006),(end-.10,wd*.96,yd+dy),(end-.03,wd*.80,yd+dy-.015),(end-.01,wd*.4,yd+dy-.018),(end,0,yd+dy-.02)]
    return f
def sedan(g): roadcar(g,-2.34,2.38,-1.42,1.40,-.98,-.22,.88,1.55,2.22,[.19,.56,.84,.94,1.45],1.055,.335,tail=deck(.80,1.52,1.03,2.24),win=[[(-.70,.05),(-.12,.76),(.30,.80),(.27,.06)],[(.36,.06),(.38,.80),(.78,.74),(1.22,.24),(1.08,.07)]])
def hatch(g): roadcar(g,-2.08,2.10,-1.30,1.31,-.92,-.24,1.22,1.86,2.00,[.19,.56,.86,.96,1.48],1.04,.325)
def suv(g): roadcar(g,-2.30,2.36,-1.38,1.40,-1.02,-.40,1.62,2.08,2.24,[.27,.70,1.02,1.12,1.72],1.095,.375,look='suv',win=[[(-.76,.05),(-.32,.76),(.28,.79),(.26,.05)],[(.34,.05),(.36,.79),(1.08,.78),(1.12,.06)],[(1.20,.10),(1.18,.77),(1.62,.72),(1.86,.30),(1.80,.14)]],spoke=6)
def pickup(g): roadcar(g,-2.80,3.00,-1.80,1.80,-1.35,-.72,.62,1.0,2.90,[.36,.80,1.12,1.20,1.88],1.13,.40,tail=deck(.70,.92,1.24,2.92),look='pickup',win=[[(-1.02,.05),(-.60,.76),(-.12,.79),(-.14,.05)],[(-.06,.05),(-.04,.79),(.56,.77),(.66,.07)]],spoke=6)
def van(g): roadcar(g,-2.62,2.72,-1.80,1.55,-1.72,-1.02,2.35,2.60,2.64,[.27,.72,1.06,1.18,2.10],1.13,.35,look='van',van=True,doors=1,win=[[(-1.55,.06),(-1.02,.66),(-.52,.68),(-.54,.05)]],spoke=8)
def words(s,h,m,g,at,side):
    """lettering on a flank: side 1 right, -1 left"""
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.size=h; c.align_x='CENTER'; c.align_y='CENTER'; c.resolution_u=2; c.font=bpy.data.fonts.load('/System/Library/Fonts/Supplemental/Arial Narrow Bold Italic.ttf',check_existing=True); o=bpy.data.objects.new('t',c); me=o.to_mesh(); V=W([v.co for v in me.vertices]); F=[tuple(p.vertices) for p in me.polygons]
    x=np.full(len(V),at[0]); z=at[2]-V[:,0]*side; return P.obj(np.c_[x,at[1]+V[:,1],z],F if side<0 else [f for f in F],m,g,ang=180)
def dual(g,z,r=.51): [P.lathe([(r*.5,-.13),(r*.93,-.14),(r,-.10),(r,.10),(r*.93,.14),(r*.56,.13),(r*.53,.06),(r*.30,.03),(r*.28,.10),(r*.14,.115),(0,.115)],'tyreb',g,seg=26,at=(s*x,r,z),rot=(0,90-90*s,0),ang=40) for s in(-1,1) for x in(.78,1.09)]; [P.lathe([(r*.56,.121),(r*.54,.064),(r*.31,.034),(r*.285,.104),(r*.14,.119),(0,.12)],'alum',g,seg=26,at=(s*1.092,r,z),rot=(0,90-90*s,0),ang=35) for s in(-1,1)]
def truck(g):
    L0,L1=-3.2,10.2; zc=(L0+L1)/2; LL=L1-L0; top=4.05; bot=1.12; wd=1.29
    P.box((wd*2,top-bot,LL),'inkA',g,at=(0,(top+bot)/2,zc),bevel=.05,seg=3); [P.box((.012,.09,LL-.12),'alum',g,at=(s*(wd+.004),y,zc),bevel=0) for s in(-1,1) for y in(bot+.06,top-.07)]
    for s in(-1,1):   # a sweep of colour, the team's name, a door and lockers
        C=lambda a,b,y,h:[(a,y),(a+(b-a)*.45,y+h*.10),(b,y+h*.55),(b,y+h),(a+(b-a)*.5,y+h*.62),(a,y+h*.30)]
        for q,m in((C(L1-.3,L0+.4,bot+.15,1.5),'inkB'),(C(L1-.3,L0+2.6,bot+.95,1.2),'inkB')): c=Rd(q,.02); V=np.c_[np.full(len(c),s*(wd+.006)),c[:,1],c[:,0]]; k=len(c)//2; P.obj(V,[tuple(range(len(c)))] if s*1<0 else [tuple(range(len(c)))[::-1]],m,g,ang=180)
        words('HOUSATONIC RACING',.62,'plate',g,(s*(wd+.010),3.30,zc+.6),s)
        for z in(L0+1.4,): P.box((.02,1.9,.78),'inkA',g,at=(s*(wd+.004),2.25,z),bevel=.006); P.box((.03,.16,.05),'alum',g,at=(s*(wd+.02),2.1,z+.28))
        for z in np.arange(L0+2.6,L1-4.4,1.5): P.box((.025,.62,1.36),'alum',g,at=(s*(wd-.10),.80,z),bevel=.01); P.box((.03,.04,.16),'trim',g,at=(s*(wd-.085),.80,z))
        for z in np.arange(L0+.3,L1,2.1): P.box((.02,.05,.10),'orangel',g,at=(s*(wd+.01),bot+.06,z),bevel=0)
    P.box((2.1,.22,LL-.6),'under',g,at=(0,bot-.10,zc)); [dual(g,z) for z in(L1-1.9,L1-3.2)]; [P.box((.62,.62,.012),'under',g,at=(s*.95,.52,L1-1.22),bevel=0) for s in(-1,1)]; [P.box((.11,1.0,.11),'alum',g,at=(s*.85,.58,L0+2.1)) for s in(-1,1)]; [P.box((.26,.03,.26),'alum',g,at=(s*.85,.07,L0+2.1)) for s in(-1,1)]
    P.box((1.24,2.72,.03),'inkA',g,at=(-.63,(top+bot)/2,L1+.01),bevel=.008); P.box((1.24,2.72,.03),'inkA',g,at=(.63,(top+bot)/2,L1+.01),bevel=.008); [P.tube([(x,bot+.1,L1+.05),(x,top-.12,L1+.05)],.016,'alum',g,seg=6,n=2) for x in(-.95,-.32,.32,.95)]; P.box((2.4,.12,.10),'alum',g,at=(0,.56,L1-.08)); [P.box((.30,.10,.03),'tl',g,at=(s*.95,bot-.07,L1+.0)) for s in(-1,1)]; [P.box((.09,.05,.03),'tl',g,at=(x,top-.04,L1+.03)) for x in(-.3,0,.3)]
    # tractor: sleeper, cab, long bonnet
    y0=1.05; z1=-3.75; cw=1.16
    def sec(z,w,b,t,p=4.5,n=36): a=np.linspace(0,2*math.pi,n+1)[:-1]; ca,sa=np.cos(a),np.sin(a); return np.c_[np.sign(ca)*np.abs(ca)**(2/p)*w,(b+t)/2+np.sign(sa)*np.abs(sa)**(2/p)*(t-b)/2,np.full(n,z)]
    P.loft([sec(z,w,y0,t) for z,w,t in((z1,1.17,3.55),(z1-.05,1.20,3.72),(z1-1.0,1.21,3.78),(z1-1.55,1.20,3.62),(z1-1.95,1.17,3.12),(z1-2.02,1.15,2.90))],'inkB',g,ang=40); P.loft([sec(z,w,y0,t) for z,w,t in((z1-1.9,1.16,2.86),(z1-2.55,1.13,2.80),(z1-2.72,1.10,2.66),(z1-3.02,1.08,2.05))],'inkB',g,ang=40)
    P.loft([sec(z,w,b,t,3.6) for z,w,b,t in((z1-2.95,.86,.95,2.06),(z1-3.6,.80,.92,1.98),(z1-4.2,.74,.88,1.86),(z1-4.52,.70,.86,1.74),(z1-4.60,.62,.90,1.62))],'inkB',g,ang=45)
    zw=z1-2.80; P.obj([(-.98,2.12,z1-3.03),(-.03,2.12,z1-3.06),(-.03,2.70,z1-2.76),(-.88,2.68,z1-2.73)],[(0,1,2,3)],'glassw',g); P.obj([(.98,2.12,z1-3.03),(.03,2.12,z1-3.06),(.03,2.70,z1-2.76),(.88,2.68,z1-2.73)],[(3,2,1,0)],'glassw',g); P.box((2.2,.05,.34),'inkB',g,at=(0,2.80,z1-2.86),rot=(-14,0,0))
    for s in(-1,1):
        P.box((.012,.62,.74),'glassw',g,at=(s*1.142,2.34,z1-2.42),bevel=.004); P.box((.012,.40,.42),'glassw',g,at=(s*1.206,2.5,z1-1.0),bevel=.004); P.box((.03,.05,.16),'alum',g,at=(s*1.15,1.88,z1-2.15)); P.tube([(s*1.18,1.0,z1-1.98),(s*1.18,3.95,z1-1.98),(s*1.18,4.10,z1-1.90)],.075,'tank',g,seg=12,n=14)
        P.tube([(s*1.0,.78,z1-.75),(s*1.0,.78,z1-2.05)],.30,'tank',g,seg=18,n=2); [P.box((.62,.04,.26),'alum',g,at=(s*1.02,y,z1-2.45)) for y in(.52,.92)]
        a=np.linspace(-.25,math.pi+.35,12); r=.62; P.loft([[(s*x,.52+r2*math.sin(t),z1-3.92-r2*math.cos(t)) for x,r2 in((.72,r+.02),(1.10,r+.03),(1.20,r-.02),(1.20,r-.10))] for t in a],'inkB',g,closed=False,caps=False,ang=60,solid=.02); P.box((.05,.30,.36),'lampf',g,at=(s*.93,1.28,z1-4.52),rot=(0,s*-70,0),bevel=.03); P.tube([(s*1.10,2.55,z1-2.72),(s*1.42,2.62,z1-2.86),(s*1.42,1.98,z1-2.86),(s*1.10,2.02,z1-2.80)],.014,'alum',g,seg=6,n=12); P.box((.20,.46,.06),'trim',g,at=(s*1.44,2.30,z1-2.87),bevel=.02); P.box((.17,.42,.004),'alum',g,at=(s*1.44,2.30,z1-2.836),bevel=0)
        P.lathe([(.25,-.14),(.47,-.15),(.51,-.10),(.51,.10),(.47,.15),(.29,.14)],'tyreb',g,seg=26,at=(s*1.02,.51,z1-3.92),rot=(0,90-90*s,0),ang=40); P.lathe([(.29,.142),(.27,.06),(.16,.06),(.15,.13),(.07,.15),(0,.15)],'alum',g,seg=26,at=(s*1.02,.51,z1-3.92),rot=(0,90-90*s,0),ang=35)
    P.box((1.12,.82,.05),'alum',g,at=(0,1.32,z1-4.60),bevel=.05,seg=3); P.box((1.0,.72,.05),'under',g,at=(0,1.32,z1-4.612),bevel=.04); [P.box((.022,.70,.02),'alum',g,at=(x,1.32,z1-4.645),bevel=0) for x in np.linspace(-.44,.44,12)]; P.loft([[(x,.60+dy,z1-4.66+abs(x/1.2)**3*.42+dz) for x in np.linspace(-1.2,1.2,15)] for dy,dz in((-.17,.04),(-.15,0),(.15,-.01),(.18,.05))],'tank',g,closed=False,caps=False,ang=60,solid=.02); P.box((1.0,.20,6.1),'under',g,at=(0,.86,z1-1.55)); [dual(g,z) for z in(z1+.25,z1+1.55)]
    [P.box((.10,.05,.08),'orangel',g,at=(x,2.90,z1-2.62)) for x in(-.7,-.35,0,.35,.7)]
def trailer(g):
    w,t,b=1.22,2.72,.50; o=[(-3.4,w),(2.75,w),(3.5,.45),(3.62,0)]; q=Rd([(-w,3.4),(w,3.4),(w,-2.75),(.34,-3.66),(-.34,-3.66),(-w,-2.75)],[.05,.05,.12,.12,.12,.12]); n=len(q); S=[[(x*k,y,z*k2) for x,z in q] for y,k,k2 in((b,1,1),(t-.06,1,1),(t,.965,.988),(t+.015,.90,.965))]; P.loft(S,'inkA',g,ang=40)
    [P.loft([[(x*1.006,y+h,z*1.003) for x,z in q] for h in(0,.07)],'alum',g,caps=False,ang=40) for y in(b-.01,t-.10)]
    for s in(-1,1):
        words('LAKEVILLE MOTORSPORT',.34,'trim' if 0 else 'inkB',g,(s*(w+.008),2.05,.35),s); a=np.linspace(0,math.pi,14); P.loft([[(s*(w+.20),.42+.0+.40*math.sin(k)**.7,.35-.92*math.cos(k)),(s*(w-.02),.42+.40*math.sin(k)**.7,.35-.92*math.cos(k))] for k in a],'alum',g,closed=False,caps=False,ang=60,solid=.012)
        for z in(-.08,.78): P.lathe([(.17,-.09),(.32,-.10),(.345,-.07),(.345,.07),(.32,.10),(.20,.095)],'tyreb',g,seg=22,at=(s*(w+.07),.345,z),rot=(0,90-90*s,0),ang=40); P.lathe([(.20,.095),(.185,.05),(.08,.04),(.07,.075),(0,.08)],'white2',g,seg=22,at=(s*(w+.07),.345,z),rot=(0,90-90*s,0),ang=35)
        [P.box((.02,.045,.09),'orangel',g,at=(s*(w+.012),y,z),bevel=0) for y,z in((b+.12,-2.6),(t-.17,-2.6),(t-.17,3.2))]; P.box((.02,.20,.10),'tl',g,at=(s*(w-.10),b+.25,3.41))
    P.box((.02,1.80,.76),'inkA',g,at=(w+.006,1.52,-2.05),bevel=.008); P.box((.03,.14,.05),'trim',g,at=(w+.022,1.5,-1.76)); P.box((2.16,1.95,.03),'inkA',g,at=(0,1.62,3.415),bevel=.01); [P.box((.05,.12,.05),'alum',g,at=(x,1.0,3.44)) for x in(-.95,.95)]
    P.tube([(-.55,.46,-3.2),(0,.44,-4.75)],.045,'under',g,seg=6,n=2); P.tube([(.55,.46,-3.2),(0,.44,-4.75)],.045,'under',g,seg=6,n=2); P.tube([(0,.05,-4.45),(0,.95,-4.45)],.035,'alum',g,seg=8,n=2); P.box((.22,.03,.22),'alum',g,at=(0,.03,-4.45)); P.box((.44,.30,.36),'trim',g,at=(0,.63,-4.05)); P.box((.62,.16,.62),'white2',g,at=(0,t+.09,.2),bevel=.04)
def canopy(g,w,h=2.25,n=12):
    """a pop-up canopy: cloth pulled tight over a frame, sagging a little between the ribs"""
    e=w*.515; pk=h+w*.27; u=np.linspace(-1,1,2*n+1)
    def ht(a,b): m_=max(abs(a),abs(b)); k=min(abs(a),abs(b))/max(m_,1e-6); return h+(pk-h)*(1-m_)**1.12-(.055*w*math.sin(math.pi*m_)*(1-k)**1.0*.7)-.02*w*(1-k)*m_**6
    V=W([(a*e,ht(a,b),b*e) for a in u for b in u]); N_=len(u); F=[(i*N_+j,i*N_+j+1,(i+1)*N_+j+1,(i+1)*N_+j) for i in range(N_-1) for j in range(N_-1)]; P.obj(V,F,'canvas',g,ang=60); 0
    for k in range(4):   # the valance, with a slight flutter
        t=np.linspace(-1,1,25); A=[]; 
        for dy,o in((0,0),(-.13,.010),(-.27,.014)): A.append([((q*e),ht(q,1.)+dy-(0 if dy>-.2 else .028*abs(math.sin(q*12.5))),e+.004+o*math.sin(q*19+dy*9)) for q in t])
        A=W(A); r=k*math.pi/2; Rm=W([[math.cos(r),0,math.sin(r)],[0,1,0],[-math.sin(r),0,math.cos(r)]]); V=(A.reshape(-1,3))@Rm.T; m=25; F=[(i*m+j,(i+1)*m+j,(i+1)*m+j+1,i*m+j+1) for i in range(2) for j in range(m-1)]; P.obj(V,F,'canvas',g,ang=180)
    c=w*.485
    for sx in(-1,1):
        for sz in(-1,1): P.box((.045,h-.02,.045),'alum',g,at=(sx*c,h/2,sz*c),bevel=.006); P.box((.16,.012,.16),'alum',g,at=(sx*c,.01,sz*c)); P.lathe([(0,.16),(.10,.16),(.115,.13),(.115,0)],'under',g,seg=14,at=(sx*c+sx*-.02,.0,sz*c+sz*.13),rot=(0,0,90)); P.tube([(sx*c,h-.42,sz*c),(sx*c*.55,h+.02,sz*c)],.012,'alum',g,seg=5,n=2); P.tube([(sx*c,h-.42,sz*c),(sx*c,h+.02,sz*c*.55)],.012,'alum',g,seg=5,n=2)
    m=6
    for s in(-1,1):   # scissor frame under the eaves
        for i in range(m): a,b=-c+2*c*i/m,-c+2*c*(i+1)/m; [P.tube([(p,h-.05-d1,s*c),(q,h-.05-d2,s*c)],.009,'alum',g,seg=4,n=2) or P.tube([(s*c,h-.05-d1,p),(s*c,h-.05-d2,q)],.009,'alum',g,seg=4,n=2) for p,q,d1,d2 in((a,b,0,.26),(a,b,.26,0))]
    # under it: a folding table with things on it, a cool box, chairs, a tool chest, spare tyres
    P.box((1.8,.035,.72),'white2',g,at=(-.2,.735,c-.75),bevel=.008); [P.tube([(x,.0,z),(x*.86-.03,.72,c-.75)],.014,'trim',g,seg=5,n=2) for x in(-.95,.6) for z in(c-1.02,c-.48)]; P.box((.42,.24,.28),'tool',g,at=(-.75,.875,c-.72),bevel=.02); P.box((.36,.30,.02),'trim',g,at=(-.05,.90,c-.62),rot=(-12,0,0)); P.box((.36,.02,.24),'trim',g,at=(-.05,.76,c-.78)); [P.lathe([(0,.2),(.03,.2),(.034,.17),(.034,0)],'plate',g,seg=8,at=(x,.755,c-.85),rot=(0,0,90)) for x in(.30,.42)]
    P.box((.62,.36,.38),'cool',g,at=(c-.45,.20,c-.55),bevel=.03); P.box((.64,.07,.40),'white2',g,at=(c-.45,.41,c-.55),bevel=.02); P.box((.72,.86,.46),'tool',g,at=(-c+.45,.49,-c+.45),bevel=.012); [P.box((.66,.012,.012),'alum',g,at=(-c+.45,y,-c+.69)) for y in(.25,.42,.58,.72,.85)]
    for i in range(4): P.lathe([(.19,-.11),(.30,-.115),(.325,-.08),(.325,.08),(.30,.115),(.19,.11)],'tyreb',g,seg=20,at=(c-.5,.115+i*.235,-c+.5),rot=(0,0,90),ang=40)
    for x,z,r in((-.7,-.25,25),(.45,-.35,-18)):
        a=math.radians(r); T=lambda p:(x+p[0]*math.cos(a)+p[2]*math.sin(a),p[1],z-p[0]*math.sin(a)+p[2]*math.cos(a)); [P.tube([T((s*.27,0,-.24)),T((s*.27,.62,.16))],.012,'alum',g,seg=5,n=2) or P.tube([T((s*.27,0,.24)),T((s*.27,.62,-.20))],.012,'alum',g,seg=5,n=2) or P.tube([T((s*.27,.42,.20)),T((s*.27,.92,.33))],.012,'alum',g,seg=5,n=2) for s in(-1,1)]; P.obj([T(p) for p in((-.27,.44,-.22),(.27,.44,-.22),(.27,.38,0),(-.27,.38,0),(.27,.42,.19),(-.27,.42,.19),(.27,.90,.325),(-.27,.90,.325))],[(3,2,1,0),(5,4,2,3),(7,6,4,5),(0,1,2,3),(3,2,4,5),(5,4,6,7)],'cool',g,ang=60)
B=dict(sedan=sedan,hatch=hatch,suv=suv,pickup=pickup,van=van,truck=truck,trailer=trailer,canopy=lambda g:canopy(g,3.1),marquee=lambda g:canopy(g,5.8,2.6))
if __name__=='__main__':
    for n in sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else B: P.start(); B[n](n); print('BUILT',n,P.export(OUT+'vehicles_%s.npz'%n,dict(wheel=[])))
