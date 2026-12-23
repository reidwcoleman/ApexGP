"""Porsche 911 GT3 Cup (991.2): the RS's shell, widened, stripped and winged"""
import numpy as np, math
import rs, trim as T, cabin as C_
WB=rs.WB; PAINT=(.91,.91,.89); PAINT2=(.05,.44,.40); W={'f':(.780,.326,-WB/2),'r':(.780,.352,WB/2)}
R=rs.wide(rs.R); ZA,ZB,K=rs.ZA,rs.ZB,rs.K
def build(C,P):
    P.DROP[0]=.030; m=rs.body(C,True); P.skins(m); s=P.Skin({'a':(m.V,m.N,m.F)}); G=C.skin(R,ZA,ZB,K,xs=.985,st=7.)[0]
    rs.common(C,P,m,arches=((-WB/2,.352,.394,.865),(WB/2,.372,.400,.885))); rs.floor(C,P,G,-WB/2,WB/2); rs.fit(C,P,s,cup=True)
    # splitter, dive planes, sills
    e=C.cspline([(-2.335,0),(-2.325,.38),(-2.275,.56),(-2.18,.70),(-2.06,.80),(-1.90,.865),(-1.72,.905),(-1.63,.918)],60); S=[]
    for z,x in e: d=np.array([x*.6,0,z+1.2]); d/=np.linalg.norm(d); i=np.array([x,0,z])-d*.19; o=np.array([x,0,z]); S.append([(o[0],.090,o[2]),(o[0]+d[0]*.003,.096,o[2]+d[2]*.003),(o[0]-d[0]*.008,.103,o[2]-d[2]*.008),(i[0],.135,i[2]),(i[0],.092,i[2])])
    P.loft(S,'black',mir=True,bevel=.0015,ang=30)
    for y0,l in((.335,.30),(.475,.24)):
        S=[]
        for t in np.linspace(0,1,12): z=-1.98+l*t*1.0; y=y0-.02+.10*t; h=s.hit((z,y),'side')[0]; w=.075*math.sin(math.pi*min(1,.15+t*.8))**.7; S.append([h+[-.005,.004,0],h+[w,.012,0],h+[w,.006,0],h+[-.005,-.003,0]])
        P.loft(S,'carbon',mir=True,ang=40)
    P.loft([[(x-.05,.245,z),(x+.004,.225,z),(x+.040,.150,z),(x+.044,.128,z),(x+.03,.120,z),(x-.06,.120,z)] for z,x in C.cspline([(-.82,.865),(-.4,.853),(.1,.853),(.5,.865),(.82,.905)],24)],'black',mir=True,bevel=.003)
    # big wing
    pr=C.cspline([(2.215,1.250),(2.12,1.262),(2.02,1.260),(1.93,1.240),(1.865,1.205),(1.845,1.175),(1.852,1.162),(1.89,1.150),(1.97,1.145),(2.06,1.155),(2.14,1.185),(2.205,1.228)],40,True); P.loft([np.c_[np.full(40,x),pr[:,1],pr[:,0]] for x in np.linspace(-.90,.90,21)],'carbon',ang=60); P.box((1.78,.024,.004),'black',at=(0,1.257,2.222),rot=(-10,0,0),bevel=.001)
    P.plate([C.rounded([(1.79,1.06),(1.80,1.25),(1.88,1.30),(2.25,1.295),(2.275,1.24),(2.24,1.07)],.03)],.008,'paint2',at=(.905,0,0),mir=True,bevel=.002)
    up=C.rounded([(1.93,1.155),(2.12,1.175),(2.16,1.13),(2.10,.98),(2.05,.865),(1.80,.92),(1.83,.99),(1.91,1.08)],[.01,.02,.04,.1,.02,.02,.05,.06]); P.plate([up,C.rounded([(1.96,1.115),(2.05,1.122),(2.045,1.0),(1.98,.945),(1.88,.955),(1.92,1.03)],.02),C.rounded([(2.075,1.115),(2.115,1.115),(2.085,1.0),(2.062,.955)],.01)],.012,'black',at=(.52,0,0),mir=True,bevel=.003)
    P.loft([[(x,.13,1.72),(x,.15,1.95),(x,.235,2.17),(x,.285,2.255),(x,.30,2.245),(x,.25,2.15),(x,.165,1.93),(x,.145,1.72)] for x in np.linspace(-.66,.66,15)],'black',ang=40); [P.plate([[(1.80,.10),(2.10,.11),(2.30,.19),(2.285,.292),(2.12,.225),(1.95,.155)]],.006,'black',at=(x,0,0)) for x in np.linspace(-.60,.60,7)]
    # tow loops, bonnet pins, aerial, roof hatch
    P.tube([(.34,.30,-2.20),(.34,.30,-2.30),(.37,.30,-2.325),(.40,.30,-2.30),(.40,.30,-2.20)],.007,'calR',n=20); P.tube([(-.38,.36,2.20),(-.38,.36,2.31),(-.35,.36,2.33),(-.32,.36,2.31),(-.32,.36,2.20)],.007,'calR',n=20)
    for z,x in((-1.90,.33),(-1.06,.50)): h,n=s.hit((z,x),'top'); P.aim(P.lathe([(0,.003),(.022,.003),(.024,0)],'alu',mir=True,seg=28),h,n); P.aim(P.lathe([(0,.012),(.005,.012),(.006,.0)],'steel',mir=True,seg=14),h,n)
    for z,x in((.55,0),(.66,.12)): h,n=s.hit((z,x),'top'); P.loft([[h+[0,0,-.02],h+[.003,0,0],h+[0,0,.03],h+[-.003,0,0]],[h+[0,.05,.005],h+[.002,.05,.012],h+[0,.05,.025],h+[-.002,.05,.012]]],'black')
    for x in(-.12,.12): P.text('CUP',.05,'paint2',s,at=(1.84,.60),view='side' if x>0 else 'left',width=1.3,sheer=.15)
    P.text('GT3 CUP',.075,'paint2',s,at=(0,.52),view='rear',width=1.3,sheer=.12); h=s.hit((0,.905),'front')
    S=[]
    for x in np.linspace(-.47,.47,25):
        q=[s.hit((x,y-.028*(x/.47)**2),'front') for y in(1.128,1.150,1.172)]; S.append([h+n*.0022 for h,n in q])
    P.loft(S,'paint2',closed=False,caps=False,ang=180); wheels(C,P); cabin(C,P)
def wheels(C,P):
    for g,Rr,rm,w,d in(('wf',.326,.2286,.270,.030),('wr',.352,.2286,.310,.045)):
        f=w*.47; P.tyre(g,Rr,rm+.004,w,'slick',letters=('RACE SLICK','27/65-18')); P.rim(g,rm,w*.95,'gun','gun')
        P.spokes(g,10,[(.050,.0125,f-d-.020,.040),(.09,.0105,f-d-.010,.034),(.15,.0095,f-d+.002,.026),(rm-.012,.016,f-.014,.022)],'gun',bevel=.0028); P.lathe([(0,f-d-.022),(.050,f-d-.022),(.060,f-d-.028),(.064,f-d-.07)],'gun',g,seg=60,ang=35); P.centrelock(g,f-d-.018,'calR' if g=='wf' else 'calR',.036); P.disc(g,.190,.012,'disc',hat=.09); P.caliper('h'+g[1],.190,.012,'calK',a=80 if g=='wf' else -78,name='RACING' if g=='wf' else None)
def cabin(C,P):
    P.seat((-.37,.17,.18),'alcan','cloth',shell='carbon',h=.92,w=.54,rake=13,harness='belt'); P.box((1.44,.02,1.9),'plate',at=(0,.20,.30)); P.box((.16,.10,1.0),'plate',at=(0,.26,-.05),bevel=.02)
    b=lambda x:.040*np.exp(-((x+.36)/.17)**4)
    D=T.dash(np.linspace(-.70,.70,29),lambda x:[(.862-(x/.7)**4*.02,-.80+(x/.7)**4*.12),(.885+b(x)*.5,-.60),(.888+b(x),-.43),(.872+b(x),-.385),(.80,-.375),(.74,-.40),(.66,-.50),(.52,-.62)],'alcan')
    P.box((.20,.115,.02),'black',at=(-.36,.852,-.372),rot=(-14,0,0),bevel=.008); P.box((.175,.090,.006),'screen',at=(-.36,.852,-.360),rot=(-14,0,0),bevel=.002); P.display((-.36,.852,-.3565),.168,.084,14,'race'); T.cabmirror((0,1.150,-.36),.225,.06,.06); P.display((-.36,.906,-.3665),.150,.011,14,'leds')
    P.box((.20,.26,.05),'carbon',at=(-.02,.68,-.40),rot=(-10,0,0),bevel=.01)
    for i in range(12): P.lathe([(0,.012),(.006,.012),(.008,.002)],('calR','calY','satin')[i%3],at=(-.09+.045*(i%4),.76-.055*(i//4),-.372+.010*(i//4)),rot=(0,-90,0),seg=14)
    P.wheel((-.36,.695,-.20),.160,'alcan',22,sp=2,mark='calY',spoke='carbon',flat=.35,thick=.017); P.HAND[0]='sw'; P.box((.12,.09,.025),'carbon',at=(-.36,.695,-.205),rot=(-22,0,0),bevel=.01); [P.lathe([(0,.012),(.007,.012),(.008,0)],c,at=(-.36+dx,.695+dy,-.196+dy*-.4),rot=(0,-90,0),seg=12) for dx,dy,c in((-.045,.025,'calR'),(.045,.025,'calY'),(-.045,-.025,'satin'),(.045,-.025,'bulb'))]; P.HAND[0]='body'
    C_.bulkhead(-.74,1.44)
    F=C_.Face(D); L=C_.Face(T.LIN[0]); on=lambda x,y:C_.frame(F.on(x,y)); c=(-.36,.695,-.20); C_.grip(c,22,.160,.017,'threadR',flat=.35); C_.paddles(c,22,.092); C_.pedals(-.36,-.66,.30,n=2); C_.seam([F.top(x,-.47) for x in np.linspace(-.64,.64,90)],'threadR')
    p=C_.frame((np.array([-.02,.68,-.3745]),np.array([0,.174,.985])))
    for i,t in enumerate(('PIT','RAIN','RADIO','FLASH','WIPER','LIGHT','FAN','PUMP','DRINK','ABS','TC','MAP')): C_.tag(t,.0056,p,(-.0675+.045*(i%4),.094-.0555*(i//4)-.0165,.0004))
    C_.tag('BRAKE BIAS',.0062,p,(-.045,-.100,.0004)); C_.knob(p@C_.Matrix.Translation((-.045,-.078,.0)),.013,.018,'alub'); C_.toggle(p@C_.Matrix.Translation((.020,-.072,0)),guard='red'); C_.toggle(p@C_.Matrix.Translation((.055,-.072,0)),guard='red'); C_.tag('IGNITION',.0056,p,(.038,-.100,.0004))
    P.loft(C_.grid(L,-.60,.32,.32,.80,34,20,.010),'carbon',mir=True,closed=False,caps=False,ang=180); [C_.turned([(.007,0),(.007,.002),(.004,.0035),(0,.0035)],'steel',C_.frame(h,lift=.009),12,mir=True) for z in(-.56,-.30,0,.28) for y in(.35,.77) for h in[L.side(z,y)] if h]
    h=[L.side(z,.60) for z in(-.42,-.30)]; [P.tube([h[0][0]+[-.012,0,0],(h[0][0]+h[1][0])/2+[-.050,-.03,0],h[1][0]+[-.012,0,0]],.011,'calR',n=26,squash=.18,mir=True)]
    C_.hose([(.10,.80,-.62),(.02,.60,-.44),(-.03,.42,-.25),(-.10,.36,.10),(-.14,.50,.30)],.026); P.lathe([(0,-.17),(.045,-.17),(.055,-.155),(.055,.13),(.035,.155),(.018,.16),(.018,.185),(0,.185)],'red',at=(.30,.27,-.18),seg=36); [P.lathe([(.0555,z),(.0575,z),(.0575,z+.018),(.0555,z+.018)],'steel',at=(.30,.27,-.18),seg=36) for z in(-.10,.07)]; P.lathe([(.0555,-.05),(.0556,.03)],'plate',at=(.30,.27,-.18),seg=36)
    P.box((.16,.05,.13),'sheet',at=(.08,.24,-.42),bevel=.004); C_.rivets([(np.array([.08+a*.07,.2655,-.42+b*.055]),np.array([0,1.,0])) for a in(-1,1) for b in(-1,1)])
    # full cage
    for q in([(-.60,.22,.60),(-.60,.80,.62),(-.50,1.14,.62),(-.2,1.215,.62),(.2,1.215,.62),(.50,1.14,.62),(.60,.80,.62),(.60,.22,.62)],): P.tube(q,.021,'plate',n=50)
    for sx in(-1,1):
        for q in([(.62,.22,-.62),(.655,.80,-.58),(.55,1.10,-.14),(.50,1.15,.20),(.49,1.145,.62)],[(.47,1.13,.64),(.40,.70,1.42)],[(.62,.30,-.55),(.61,.62,.60)],[(.62,.62,-.56),(.61,.30,.60)],[(.655,.80,-.58),(.63,.80,-.20),(.60,.80,.60)]): P.tube([(sx*a,b_,c) for a,b_,c in q],.020,'plate')
    P.tube([(-.59,.75,.62),(.48,1.13,.63)],.018,'plate'); P.tube([(.59,.75,.62),(-.48,1.13,.63)],.018,'plate'); P.tube([(-.55,1.10,-.14),(-.40,1.175,-.13),(0,1.20,-.12),(.40,1.175,-.13),(.55,1.10,-.14)],.018,'plate')
SHOTS=rs.SHOTS
