"""what stands round the circuit, modelled here: road bridge, footbridge, timing tower, pit boxes, tents, trailers, vans, flags, hay... colour in the points. blender -b -P props.py"""
import bpy,bmesh,math,os,random,struct,json,gzip,numpy as np; from mathutils import Vector,Matrix
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))); OUT=R+'/public/trailbrake/props/'
bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(4)
class M:
    def __init__(s): s.b=bmesh.new(); s.L=s.b.loops.layers.float_color.new('c')
    def _paint(s,fs,c,r=.8,m=0):
        for f in fs:
            for l in f.loops: l[s.L]=(*c,r+ (10 if m else 0))
    def box(s,c,d,col,rz=0,r=.8,m=0,bev=0,rx=0,ry=0):
        q=bmesh.ops.create_cube(s.b,size=1)['verts']; T=Matrix.Translation(c)@Matrix.Rotation(rz,4,'Z')@Matrix.Rotation(ry,4,'Y')@Matrix.Rotation(rx,4,'X')@Matrix.Diagonal((*d,1)); bmesh.ops.transform(s.b,matrix=T,verts=q); fs={f for v in q for f in v.link_faces}
        if bev: e=list({e for f in fs for e in f.edges}); k=bmesh.ops.bevel(s.b,geom=e,offset=bev,segments=2,affect='EDGES',profile=.5); fs={f for v in k['verts'] for f in v.link_faces}|{f for f in fs if f.is_valid}
        s._paint(fs,col,r,m)
    def cyl(s,a,b,r0,col,r1=None,n=10,r=.7,m=0,cap=True):
        a,b=Vector(a),Vector(b); d=b-a; q=bmesh.ops.create_cone(s.b,cap_ends=cap,segments=n,radius1=r0,radius2=r0 if r1 is None else r1,depth=d.length)['verts']; bmesh.ops.transform(s.b,matrix=Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4(),verts=q); fs={f for v in q for f in v.link_faces}; [setattr(f,'smooth',True) for f in fs if len(f.verts)==4]; s._paint(fs,col,r,m)
    def ball(s,c,rad,col,sc=(1,1,1),r=.8,n=10): q=bmesh.ops.create_uvsphere(s.b,u_segments=n,v_segments=max(5,n*2//3),radius=rad)['verts']; bmesh.ops.transform(s.b,matrix=Matrix.Translation(c)@Matrix.Diagonal((*sc,1)),verts=q); fs={f for v in q for f in v.link_faces}; [setattr(f,'smooth',True) for f in fs]; s._paint(fs,col,r)
    def poly(s,P,col,r=.8,two=False): f=s.b.faces.new([s.b.verts.new(p) for p in P]); s._paint([f],col,r); (two and s.poly(P[::-1],col,r))
    def loft(s,A,B,col,r=.8):
        va=[s.b.verts.new(p) for p in A]; vb=[s.b.verts.new(p) for p in B]; n=len(A); s._paint([s.b.faces.new((va[i],va[(i+1)%n],vb[(i+1)%n],vb[i])) for i in range(n)],col,r)
W=(.72,.72,.70); G=(.10,.10,.105); ST=(.42,.43,.44); GRN=(.030,.105,.075); WOOD=(.24,.17,.11); CON=(.42,.41,.38); GL=(.02,.028,.034); A={}
def prop(f): m=M(); f(m); A[f.__name__]=m; return f
@prop
def bridge(m): # road over the track: x along the track, y across it; deck 10.5 m wide, span 24 m
    m.box((0,0,5.35),(10.8,30,.35),CON); m.box((0,0,5.56),(9.4,30,.08),(.12,.12,.12))
    for x in(-4.4,-2.2,0,2.2,4.4): m.box((x,0,4.82),(.09,25,.75),GRN,r=.5); m.box((x,0,5.17),(.42,25,.06),GRN,r=.5); m.box((x,0,4.45),(.42,25,.07),GRN,r=.5)
    for x in(-5.3,5.3): m.box((x,0,5.75),(.28,30,.55),CON); [m.box((x,y,6.35),(.09,.09,.9),ST,m=1,r=.45) for y in range(-14,15,2)]; [m.box((x,0,z),(.06,29.6,.09),ST,m=1,r=.45) for z in(6.15,6.45,6.78)]
    for x in(-5.47,5.47): m.box((x,0,5.0),(.05,19,1.15),W); m.box((x*1.004,0,5.0),(.05,18.7,.9),(.02,.075,.055))
    for y in(-10.6,11.6): m.box((0,y,2.2),(11.6,1.1,6.),CON); [m.box((x,y,2.2),(.05,1.14,5.8),(.30,.29,.27)) for x in(-3,0,3)]; [m.box((s*7.4,y+(1.6 if y>0 else -1.6),1.9),(4.6,.6,4.4),CON,rz=s*(.55 if y>0 else -.55)) for s in(-1,1)]
@prop
def foot(m): # steel footbridge over the straight
    for y in(-10.5,17): 
        for x in(-1.1,1.1): m.box((x,y,2.9),(.22,.22,6.4),ST,m=1,r=.5)
        [m.box((0,y,z),(2.2,.1,.1),ST,m=1,r=.5) for z in(1.2,3.,5.6)]
        for i in range(17): m.box((0,y+(1 if y>0 else -1)*(.5+i*.30),5.35-i*.33),(1.7,.30,.05),(.16,.16,.16))
    m.box((0,3.25,5.75),(2.2,28.5,.14),(.16,.16,.16))
    for x in(-1.1,1.1):
        m.box((x,3.25,5.7),(.14,28.5,.3),GRN,r=.5); m.box((x,3.25,7.0),(.1,28.5,.12),GRN,r=.5)
        for i in range(20): y=-10.5+i*1.45; m.box((x,y,6.35),(.07,.07,1.3),GRN,r=.5); m.cyl((x,y,5.8),(x,y+1.45,7.0),.03,GRN,n=5)
    for x in(-1.2,1.2): m.box((x,2.6,6.3),(.04,16,1.0),(.82,.82,.80)); m.box((x*1.02,2.6,6.3),(.04,15.8,.86),(.55,.03,.035))
@prop
def tower(m):
    m.box((0,0,2.6),(7,5,5.2),W); m.box((0,0,5.35),(7.8,5.8,.25),GRN); m.box((0,0,6.8),(6.2,4.4,2.6),W)
    for s in(-1,1): m.box((0,s*2.22,7.0),(5.7,.06,1.4),GL,r=.1); m.box((s*3.12,0,7.0),(.06,3.9,1.4),GL,r=.1); [m.box((x,s*2.25,7.0),(.08,.06,1.4),W) for x in(-1.9,0,1.9)]; m.box((0,s*2.53,3.4),(5.6,.05,1.1),GL,r=.1); m.box((1.6,s*2.53,1.05),(.95,.05,2.1),GRN)
    m.box((0,0,8.35),(7.6,5.8,.22),GRN); [m.box((x,s*2.85,5.95),(.05,.05,1.),ST,m=1,r=.4) for x in np.linspace(-3.8,3.8,9) for s in(-1,1)]; [m.box((0,s*2.85,z),(7.6,.05,.05),ST,m=1,r=.4) for z in(6.0,6.42) for s in(-1,1)]; m.cyl((2.8,1.8,8.4),(2.8,1.8,12.4),.05,ST,.02,m=1)
@prop
def pitbox(m): # one 5 m bay of the pit row: open front with a green roof
    m.box((0,1.6,1.75),(5,.16,3.5),W); m.box((0,-.6,3.62),(5.1,6.2,.12),GRN,rx=.06); [m.box((x,-3.4,1.7),(.14,.14,3.5),W) for x in(-2.45,2.45)]; m.box((0,-3.5,3.35),(5.,.1,.5),W); m.box((-1.4,1.0,.5),(1.8,.7,1.),(.45,.03,.03),r=.4); m.box((1.3,.9,.9),(1.1,.6,1.8),(.08,.08,.09),r=.5); [m.cyl((.2+.62*i,.2,.02),(.2+.62*i,.2,.92),.31,(.02,.02,.02),n=12) for i in range(2)]; m.box((0,-1.,.02),(4.9,5.4,.04),(.3,.3,.29))
def tent(name,w,c,c2):
    m=M(); A[name]=m; h=2.3; [m.cyl((x*w/2,y*w/2,0),(x*w/2,y*w/2,h),.025,ST,n=5,m=1) for x in(-1,1) for y in(-1,1)]
    for i in range(4): a=[(-1,-1),(1,-1),(1,1),(-1,1)]; p,q=a[i],a[(i+1)%4]; e=.52*w; m.poly([(p[0]*e,p[1]*e,h),(q[0]*e,q[1]*e,h),(q[0]*w*.2,q[1]*w*.2,h+w*.19),(p[0]*w*.2,p[1]*w*.2,h+w*.19)],c if i%2==0 else c2,two=True); m.poly([(p[0]*w*.2,p[1]*w*.2,h+w*.19),(q[0]*w*.2,q[1]*w*.2,h+w*.19),(0,0,h+w*.34)],c,two=True); m.poly([(p[0]*e,p[1]*e,h-.28),(q[0]*e,q[1]*e,h-.28),(q[0]*e,q[1]*e,h),(p[0]*e,p[1]*e,h)],c2,two=True)
    m.box((0,.2,.74),(w*.6,.75,.05),(.55,.54,.50)); [m.box((x,.2,.36),(.05,.6,.72),(.2,.2,.2)) for x in(-w*.27,w*.27)]; m.box((w*.15,.2,.95),(.5,.4,.36),(.1,.16,.3))
for n,w,c,c2 in(('tent0',3.2,W,W),('tent1',3.2,(.52,.03,.035),W),('tent2',3.2,(.02,.08,.26),W),('tent3',6,W,GRN),('tent4',3.2,(.70,.44,.03),W)): tent(n,w,c,c2)
def wheel(m,x,y,r=.36,w=.24): m.cyl((x-w/2,y,r),(x+w/2,y,r),r,(.018,.018,.018),n=14); m.cyl((x-w/2-.005,y,r),(x+w/2+.005,y,r),r*.58,(.4,.4,.4),n=10,r=.35,m=1)
def truck(name,c,c2,L=14.):
    m=M(); A[name]=m; m.box((0,0,2.45),(2.55,L,2.75),c,bev=.06,r=.35); [m.box((s*1.285,0,2.1),(.02,L*.94,.55),c2,r=.35) for s in(-1,1)]; [m.box((s*1.287,L*.18,3.05),(.02,L*.4,.6),c2,r=.35) for s in(-1,1)]; m.box((0,0,1.0),(2.2,L*.96,.2),(.05,.05,.05)); [wheel(m,s*1.1,-L/2+k,.5,.3) for s in(-1,1) for k in(1.5,2.7)]; [m.box((s*.9,L/2-2.6,.55),(.1,.1,1.),(.2,.2,.2)) for s in(-1,1)]
    y=L/2+2.0; m.box((0,y,1.9),(2.45,2.5,2.3),c2,bev=.18,r=.3); m.box((0,y+1.6,1.35),(2.3,1.6,1.2),c2,bev=.2,r=.3); m.box((0,y+1.12,2.4),(2.15,.3,.8),GL,rx=-.2,r=.08); [m.box((s*1.235,y+.3,2.3),(.02,1.1,.7),GL,r=.08) for s in(-1,1)]; m.box((0,y+2.42,1.1),(1.5,.05,.7),(.5,.5,.5),m=1,r=.25); m.box((0,y,.75),(1.0,4.6,.25),(.05,.05,.05)); [wheel(m,s*1.05,y+k,.5,.3) for s in(-1,1) for k in(-1.4,1.7)]; [m.cyl((s*1.1,y-1.45,1.),(s*1.1,y-1.45,3.7),.08,(.55,.55,.55),m=1,r=.2) for s in(-1,1)]
truck('truck0',W,(.50,.025,.03)); truck('truck1',(.025,.035,.06),(.70,.45,.05)); truck('truck2',W,(.02,.11,.30)); truck('truck3',(.09,.095,.10),(.05,.30,.24))
def trailer(name,c): m=M(); A[name]=m; m.box((0,0,1.55),(2.4,6.6,2.2),c,bev=.07,r=.35); m.box((0,3.6,1.3),(1.4,1.0,1.5),c,bev=.2,r=.35); [wheel(m,s*1.12,y,.34,.2) for s in(-1,1) for y in(-.45,.35)]; m.box((0,4.6,.5),(.1,1.6,.1),(.05,.05,.05)); m.box((1.21,1.8,1.4),(.02,.75,1.7),(.6,.6,.58)); m.box((0,-3.31,1.5),(2.1,.02,1.9),(.6,.6,.58))
trailer('trailer0',W); trailer('trailer1',(.06,.06,.065))
def car(name,c,k):
    m=M(); A[name]=m; L,wd,h0,h1=dict(suv=(4.8,1.92,1.05,1.78),sedan=(4.7,1.82,.92,1.44),pickup=(5.8,2.0,1.12,1.88),van=(5.6,2.0,1.15,2.35),hatch=(4.1,1.75,.95,1.48))[k]; w=wd/2; gc=.26 if k in('sedan','hatch') else .36
    pr=[(-L/2,gc+.12),(-L/2+.05,h0*.88),(-L/2+.3,h0),(L/2-1.35,h0),(L/2-.35,h0*.86),(L/2-.02,h0*.62),(L/2,gc+.1)]; ring=lambda x,t:[(x*(1-(.10 if z>h0*.9 else 0)),y,z) for y,z in pr]
    a=ring(w,0); b=ring(-w,0); 
    for i in range(len(pr)-1): m.poly([a[i],a[i+1],b[i+1],b[i]][::-1],c,.28); 
    m.poly(a[::-1],c,.28); m.poly(b,c,.28); y0,y1={'suv':(-L/2+.12,.95),'sedan':(-L/2+1.0,.95),'pickup':(-.6,1.25),'van':(-L/2+.05,1.75),'hatch':(-L/2+.1,.85)}[k]; t0,t1={'suv':(.25,.75),'sedan':(.65,.85),'pickup':(.12,.75),'van':(.05,.9),'hatch':(.4,.75)}[k]; B=[(-w*.9,y0,h0),(w*.9,y0,h0),(w*.9,y1,h0),(-w*.9,y1,h0)]; T=[(-w*.74,y0+t0,h1),(w*.74,y0+t0,h1),(w*.74,y1-t1,h1),(-w*.74,y1-t1,h1)]; m.loft(B,T,GL,.07); m.poly(T,c,.28); 
    for i in(0,1): 
        for f in(0,.42,1): p=Vector(B[1]).lerp(Vector(B[2]),f); q=Vector(T[1]).lerp(Vector(T[2]),f); sg=1 if i else -1; m.cyl((p.x*sg*1.005,p.y,p.z),(q.x*sg*1.005,q.y,q.z),.035,c,n=4,r=.3)
    [wheel(m,s*(w-.1),y,.345 if gc>.3 else .315) for s in(-1,1) for y in(-L*.31,L*.315)]; m.box((0,0,gc+.08),(wd*.94,L*.9,.2),(.02,.02,.02)); [m.box((s*w*.68,L/2-.12,h0*.68),(.36,.14,.15),(.75,.77,.8),r=.08) for s in(-1,1)]; [m.box((s*w*.74,-L/2-.005,h0*.75),(.28,.05,.16),(.35,.01,.012),r=.15) for s in(-1,1)]; m.box((0,-L/2-.01,h0*.55),(.32,.02,.16),W)
for n,c,k in(('car0',(.45,.46,.47),'sedan'),('car1',(.035,.037,.04),'suv'),('car2',(.36,.02,.022),'hatch'),('car3',(.03,.075,.19),'pickup'),('car4',W,'van'),('car5',W,'suv'),('car6',(.16,.17,.18),'sedan'),('car7',(.05,.11,.07),'pickup')): car(n,c,k)
def person(m,x,y,rz,sit,c,leg,skin,hat=None,hh=1.):
    T=Matrix.Translation((x,y,0))@Matrix.Rotation(rz,4,'Z'); P=lambda *p:tuple(T@Vector(p)); z=(.46 if sit else .92)*hh; hair=random.choice([(.03,.02,.015),(.10,.06,.03),(.25,.17,.08),(.3,.29,.28)])
    if sit: [m.cyl(P(s*.10,0,z),P(s*.13,.42,z+.02),.075,leg,.06,n=6) or m.cyl(P(s*.13,.42,z+.02),P(s*.13,.40,.05),.055,leg,.045,n=6) for s in(-1,1)]; m.box(P(0,-.06,.40),(.48,.44,.04),(.05,.12,.3),rz=rz); m.box(P(0,-.27,.66),(.48,.03,.42),(.05,.12,.3),rz=rz)
    else: [m.cyl(P(s*.09,random.uniform(-.06,.06),.03),P(s*.09,0,z),.055,leg,.085,n=6) for s in(-1,1)]
    m.ball(P(0,0,z+.27),.2,c,(1.,.68,1.55),n=9); 
    for s in(-1,1):
        q=random.random(); e=P(s*.27,.10,z+.18) if q<.7 else P(s*.20,.24,z+.40); h=P(s*.20,.25,z+.10) if q<.5 else P(s*.09,.27,z+.58) if q<.8 else P(s*.24,.05,z+.86); m.cyl(P(s*.19,0,z+.47),e,.055,c,.045,n=5); m.cyl(e,h,.04,skin,.032,n=5)
    m.cyl(P(0,0,z+.52),P(0,.01,z+.64),.05,skin,n=6); m.ball(P(0,.015,z+.74),.105,skin,(.88,1,1.15),n=9); m.ball(P(0,-.018,z+.775),.112,hat or hair,(.94,1.02,.95),n=9); (hat and m.box(P(0,.13,z+.79),(.16,.13,.015),hat,rz=rz))
CL=[(.55,.55,.53),(.42,.03,.03),(.03,.07,.22),(.05,.05,.055),(.10,.24,.12),(.55,.38,.06),(.16,.28,.42),(.30,.30,.30),(.38,.16,.05),(.30,.10,.24)]; LG=[(.03,.045,.09),(.02,.02,.022),(.25,.20,.13),(.10,.10,.10)]; SK=[(.52,.32,.22),(.42,.24,.15),(.20,.11,.065),(.58,.38,.28)]
for g in range(6):
    m=M(); A['folk%d'%g]=m
    for i in range(6 if g<4 else 5): person(m,(i-2.5)*.78+random.uniform(-.2,.2),random.uniform(-.5,.5),random.uniform(-.5,.5),g in(1,3) and random.random()<.8,random.choice(CL),random.choice(LG),random.choice(SK),random.choice(CL) if random.random()<.4 else None,random.uniform(.93,1.06))
    if g in(1,3): m.box((1.9,.3,.18),(.55,.36,.36),(.05,.14,.38),r=.4); m.box((1.9,.3,.38),(.57,.38,.05),W)
@prop
def marshal(m): # a flag post: white hut on legs with two marshals
    m.box((0,0,.45),(2.2,2.,.14),WOOD); [m.box((x,y,.2),(.12,.12,.6),WOOD) for x in(-1,1) for y in(-.9,.9)]; m.box((0,-.92,1.1),(2.2,.06,1.1),W); [m.box((x*1.05,0,1.0),(.06,1.9,.95),W) for x in(-1,1)]; [m.box((x,y,1.6),(.08,.08,2.3),W) for x in(-1.05,1.05) for y in(-.95,.95)]; m.box((0,0,2.8),(2.6,2.5,.08),GRN,rx=.08); m.box((0,1.0,.95),(2.2,.05,.75),(.70,.30,.03))
    q=M(); 
    for v in((-.5,.3),(.45,.2)):
        k=len(m.b.verts); person(m,v[0],v[1],0,False,(.75,.75,.72),(.75,.75,.72),SK[0],(.75,.22,.03)); m.b.verts.ensure_lookup_table(); [setattr(w,'co',w.co+Vector((0,0,.52))) for w in m.b.verts[k:]]
@prop
def flagpole(m): m.cyl((0,0,0),(0,0,9),.06,W,.03,r=.4); m.ball((0,0,9.05),.09,(.7,.5,.12),r=.3); P=[(x*.18,.10*math.sin(x*.9)*x/9,z) for z in(7.2,8.8) for x in range(15)]; [m.poly([P[i],P[i+1],P[i+16],P[i+15]],((.45,.02,.03) if (j:=1) and i%1==0 else W),two=True) for i in range(14)]
@prop
def lamp(m): m.cyl((0,0,0),(0,0,11),.12,ST,.07,m=1,r=.45); m.box((0,.3,10.9),(1.8,.12,.12),ST,m=1); [m.box((x,.42,10.95),(.42,.3,.34),(.1,.1,.1),rx=-.5) or m.box((x,.56,10.88),(.36,.03,.28),(.8,.82,.85),rx=-.5,r=.1) for x in(-.7,0,.7)]
@prop
def loo(m): m.box((0,0,1.12),(1.1,1.1,2.15),(.03,.16,.34),bev=.05,r=.5); m.box((0,0,2.26),(1.14,1.14,.16),W,bev=.05,r=.5); m.box((0,.56,1.05),(.8,.03,1.85),(.06,.22,.42),r=.5)
def board(name,c,c2,k):
    m=M(); A[name]=m; m.box((0,0,1.75),(6,.12,1.9),c,r=.5); m.box((0,.065,1.75),(5.8,.02,1.7),c,r=.45); [m.box((x,-.12,1.1),(.14,.14,2.2),WOOD) for x in(-2.2,0,2.2)]
    if k==0: [m.box((-2.1+i*.55,.08,1.75),(.26,.02,1.0),c2,ry=.35,r=.45) for i in range(3)]; m.box((1.1,.08,1.98),(3.0,.02,.34),c2,r=.45); m.box((.8,.08,1.45),(2.4,.02,.16),c2,r=.45)
    if k==1: m.cyl((-1.9,.06,1.75),(-1.9,.09,1.75),.62,c2,n=28,r=.45); m.cyl((-1.9,.08,1.75),(-1.9,.10,1.75),.38,c,n=24,r=.45); m.box((.95,.08,1.75),(3.3,.02,.5),c2,r=.45)
    if k==2: m.box((0,.08,2.2),(5.6,.02,.5),c2,r=.45); m.box((-.8,.08,1.45),(3.6,.02,.22),c2,r=.45); m.poly([(1.6,.095,1.15),(2.6,.095,1.15),(2.1,.095,1.8)],c2)
for n,c,c2,k in(('board0',(.02,.06,.20),W,0),('board1',(.60,.40,.03),(.02,.02,.022),1),('board2',(.42,.02,.025),W,2),('board3',(.03,.13,.10),W,1),('board4',W,(.02,.05,.16),0)): board(n,c,c2,k)
def house(name,w,d,h,c,rc,porch=False):
    m=M(); A[name]=m; m.box((0,0,h/2),(w,d,h),c); m.box((0,0,.2),(w+.1,d+.1,.4),CON); rh=d*.36; e=.45
    for s in(-1,1): m.poly([(-w/2-e,s*(d/2+e),h-.25),(w/2+e,s*(d/2+e),h-.25),(w/2+e,0,h+rh),(-w/2-e,0,h+rh)][::s],rc,.9); m.poly([(s*w/2,-d/2,h),(s*w/2,d/2,h),(s*w/2,0,h+rh*.96)][::s],c)
    for s in(-1,1): m.poly([(-w/2-e,s*(d/2+e),h-.33),(w/2+e,s*(d/2+e),h-.33),(w/2+e,0,h+rh-.08),(-w/2-e,0,h+rh-.08)][::-s],W); 
    fl=max(1,int(h/2.7)); n=max(2,int(w/2.6))
    for f in range(fl):
        for i in range(n):
            x=(i-(n-1)/2)*w/n
            for s in(-1,1):
                if f==0 and i==n//2 and s>0: m.box((x,s*d/2,1.1),(1.0,.08,2.1),(.18,.03,.03)); m.box((x,s*d/2,1.15),(1.25,.05,2.35),W); continue
                m.box((x,s*d/2,1.55+f*2.7),(1.0,.10,1.45),W); m.box((x,s*(d/2+.03),1.55+f*2.7),(.84,.08,1.28),GL,r=.1); m.box((x,s*(d/2+.05),1.55+f*2.7),(.84,.06,.05),W); [m.box((x+q*.68,s*(d/2+.02),1.55+f*2.7),(.3,.06,1.45),(.02,.05,.04)) for q in(-1,1)]
        for s in(-1,1): m.box((s*w/2,0,1.55+f*2.7),(.10,.95,1.4),W); m.box((s*(w/2+.03),0,1.55+f*2.7),(.08,.8,1.24),GL,r=.1)
    m.box((w*.28,0,h+rh*.9),(.7,.7,1.7),(.26,.10,.07))
house('house0',11,8,5.4,W,(.07,.07,.075)); house('house1',10,7.5,5.2,(.32,.07,.05),(.09,.085,.08)); house('house2',9,7,2.9,(.42,.44,.42),(.10,.07,.055)); house('barn',16,10,5,(.24,.035,.03),(.12,.12,.12)); house('house3',12,8,5.4,(.55,.50,.36),(.06,.065,.07))
head={}; blob=bytearray()
for n,m in A.items():
    bmesh.ops.recalc_face_normals(m.b,faces=[f for f in m.b.faces if False]); bmesh.ops.triangulate(m.b,faces=m.b.faces[:]); m.b.normal_update(); V=[];N=[];C=[]
    for f in m.b.faces:
        for l in f.loops: v=l.vert; q=v.normal if f.smooth else f.normal; V.append((v.co.x,v.co.z,-v.co.y)); N.append((q.x,q.z,-q.y)); c=l[m.L]; C.append((*[min(1,max(0,x))**(1/2.2) for x in c[:3]],c[3]%10,1. if c[3]>=5 else 0))
    V=np.array(V); N=np.array(N); C=np.array(C); k=np.c_[np.round(V*200),np.round(N*20),np.round(C*60)].astype('i4'); _,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); V,N,C=V[i],N[i],C[i]
    def put(a): blob.extend(b'\0'*(-len(blob)%4)); o=len(blob); blob.extend(a.tobytes()); return [o,int(a.size)]
    head[n]=dict(p=put(np.round(V*1000).astype('<i2')),n=put(np.round(N*127).astype('i1')),c=put(np.round(C*255).clip(0,255).astype('u1')),f=put(inv.ravel().astype('<u2')),b=[V.min(0).round(2).tolist(),V.max(0).round(2).tolist()]); print('#',n,len(inv)//3,len(V),head[n]['b'])
h=json.dumps(head,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(OUT+'props.bin.gz','wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(blob),9)); print('#',os.path.getsize(OUT+'props.bin.gz')//1024,'KB')
