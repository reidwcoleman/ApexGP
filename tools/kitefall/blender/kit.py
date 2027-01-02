"""Kitefall's building kit: blender -b -P tools/kitefall/blender/kit.py   ->  public/kitefall/kit4.bin
A wall is 4 x 3.2 with these holes: window x 1.25-2.75, y 1-2.25; door 1.3-2.7, to 2.45; arch .45-3.55, to 2.7; shop .35-3.65, .75-2.4.
Nothing here may close a hole: people see, shoot and climb through them. piecekit.ts says which building wears what."""
import sys,os,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kitlib import *
G,H=4,3.2; SLP=math.hypot(G,H)
# ---- what things are made of. The game recolours wall/roof with the building's own tint, and acc/acc2 to suit
slot('wall','plaster',0xffffff,1); slot('wallwood','wood',0xffffff,1); slot('wallbrick','brick',0xffffff,1); slot('wallstone','stone',0xffffff,1); slot('wallplain','plain',0xffffff,1); slot('wallribs','ribs',0xffffff,1,.3)
slot('roof','tiles',0xffffff,1); slot('roofplain','plain',0xffffff,1); slot('roofslate','slate',0xffffff,1); slot('roofthatch','thatch',0xffffff,1); slot('roofribs','ribs',0xffffff,1,.25)
slot('frame','wood',0xf3ead8); slot('oak','wood',0x6b4a33); slot('oak2','wood',0x8a6141); slot('acc','wood',0x4f8a80); slot('acc2','wood',0x5f9d92)
slot('stone','stone',0xd6cdbb); slot('stone2','stone',0xe6dfd0); slot('cap','plaster',0xe9e0cd); slot('brick','brick',0xb9694f); slot('brick2','brick',0xd08a68)
slot('iron','plate',0x343c44,0,.45); slot('steel','plate',0x59666c,0,.5); slot('copper','plain',0xc9794a,0,.6); slot('verd','ribs',0x5fae98,0,.2); slot('gold','plain',0xe6b23e,0,.5); slot('goldmatte','plain',0xe8c069)
slot('cream','cloth',0xf4ead2,0,0,0,.02); slot('stripe','cloth',0xd9573f,0,0,0,.02); slot('leaf','leaves',0x6f9a3e,0,0,0,.05); slot('leaf2','leaves',0x4f7d38,0,0,0,.05); slot('leaf3','leaves',0x93b04c,0,0,0,.05)
slot('red','plain',0xe8604a); slot('pink','plain',0xf2a0b8); slot('yellow','plain',0xf2c14e); slot('white','plain',0xfff6e6); slot('violet','plain',0x8f6cc0)
slot('lamp','plain',0xffc46a,0,0,1); slot('dark','plain',0x2c343b); slot('glass','plain',0x9fc4cc,0,.5); slot('neon','plain',0x35e0ff,0,0,1.6)
slot('bark','bark',0x8a6141); slot('barkpale','bark',0xb98a5e); slot('thatch','thatch',0xd9b36a); slot('snow','plain',0xf3f7fb); slot('ice','plain',0xbfe3f2,0,.4)
slot('teal','plain',0x2f8f8a); slot('orange','plain',0xe0893a); slot('navy','plain',0x27415c); slot('lacquer','wood',0xa8322a); slot('moss','leaves',0x7c9446); slot('strata','strata',0xb9b0a0); slot('grass','leaves',0x7fa64c); slot('clay','plaster',0xc9704e); slot('strata2','strata',0xe2dccf,1); slot('panel','plaster',0xd9dfe2); slot('board','planks',0xffffff,1)
WALL={'solid':[(0,0,G,H)],'window':[(0,0,G,1),(0,2.25,G,H),(0,1,1.25,2.25),(2.75,1,G,2.25)],'door':[(0,0,1.3,H),(2.7,0,G,H),(1.3,2.45,2.7,H)],'arch':[(0,0,.45,H),(3.55,0,G,H),(.45,2.7,3.55,H)],'shop':[(0,0,G,.75),(0,2.4,G,H),(0,.75,.35,2.4),(3.65,.75,G,2.4)]}
HOLE={'solid':None,'window':(1.25,1,2.75,2.25),'door':(1.3,0,2.7,2.45),'arch':(.45,0,3.55,2.7),'shop':(.35,.75,3.65,2.4)}
KEEP={'solid':None,'window':(1.02,.86,2.98,2.46),'door':(1.05,0,2.95,2.7),'arch':(.2,0,3.8,2.9),'shop':(.1,0,3.9,3.1)}
Z=.09   # a wall's face
def part(n,v='solid',z=Z):
    p=Part(n); p.panel=[(*r,z) for r in WALL[v]]; return p
def clip(x0,x1,y0,y1,h):
    """the pieces of a course that miss the hole"""
    if not h or y1<=h[1]+.02 or y0>=h[3]-.02: return [(x0,x1)]
    return [q for q in((x0,min(x1,h[0])),(max(x0,h[2]),x1)) if q[1]-q[0]>.05]

# ================================================================ windows
def bars(p,s,small=True,z=.0):
    p.box(1.97,1.02,z-.03,2.03,2.24,z+.035,s,.008,far=True); p.box(1.27,1.78,z-.028,2.73,1.83,z+.032,s,.008,far=True)
    if small:
        for x in(1.62,2.38): p.box(x-.012,1.82,z-.015,x+.012,2.24,z+.02,s,0)
        p.box(1.27,2.02,z-.013,2.73,2.045,z+.018,s,0)
p=part('win_wood','window')
for x0,x1 in((1.13,1.29),(2.71,2.87)):
    p.box(x0,1.0,-.15,x1,2.26,.15,'frame',far=True); p.box(x0+.045,1.06,.14,x1-.045,2.2,.168,'frame',.008)
p.box(1.09,2.24,-.15,2.91,2.37,.165,'frame',far=True); p.box(1.02,2.37,.02,2.98,2.42,.25,'frame',.018,far=True); p.box(1.06,2.42,.02,2.94,2.455,.2,'frame',.012)
for x in(1.2,1.6,2.0,2.4,2.8): p.box(x-.03,2.33,.15,x+.03,2.37,.215,'frame',0)
p.box(1.04,.92,-.16,2.96,1.0,.27,'frame',.02,far=True); p.box(1.12,.84,.05,2.88,.92,.15,'frame',.012)
for x in(1.2,2.0,2.8): p.ext([(.09,.92),(.09,.7),(.13,.72),(.15,.8),(.23,.88),(.23,.92)],x-.035,x+.035,'frame',.008,axis='x')
bars(p,'frame')
p=part('win_stone','window')
for s in(0,1):
    y=1.0
    for i,h in enumerate((.26,.2,.27,.22,.3)):
        w=.3 if i%2==0 else .17; x=1.27-w if not s else 2.73; p.box(x,y+.006,-.16,x+w,y+h-.006,.15+(i%2)*.012,'stone2',.022,far=i%2==0,shade=1-.05*(i%3)); y+=h
for i in range(7):
    a=(i-3)*.115; w=.255; x=2+(i-3)*w; p.at(x,2.23,0,0,0,-a).ext([(-w/2+.004,0),(w/2-.004,0),(w/2+.02,.3+(.1 if i==3 else 0)),(-w/2-.02,.3+(.1 if i==3 else 0))],-.16,.15+(.05 if i==3 else .01*(i%2)),'stone2',.02,far=i in(0,3,6)).end()
p.box(1.0,.88,-.17,3.0,1.0,.25,'stone2',.03,far=True); p.box(1.05,.8,.05,2.95,.88,.17,'stone2',.02)
bars(p,'frame')
p=part('win_steel','window')
p.box(1.05,2.25,-.12,2.95,2.29,.16,'steel',.008,far=True); p.box(1.05,2.43,-.12,2.95,2.47,.16,'steel',.008); p.box(1.05,2.29,-.05,2.95,2.43,.1,'steel',0,far=True)
for i in range(8): p.ball(1.17+i*.237,2.36,.1,(.022,.022,.018),'iron',1)
p.box(1.05,.9,-.15,2.95,1.0,.22,'stone2',.02,far=True)
for x in(1.27,1.63,2.0,2.37,2.73): p.box(x-.018,1,-.03,x+.018,2.25,.03,'iron',0,far=x in(1.27,2.0,2.73))
for y in(1.02,1.62,1.92,2.23): p.box(1.25,y-.014,-.028,2.75,y+.014,.028,'iron',0,far=y==1.62)
p.box(1.18,1,-.1,1.26,2.25,.13,'steel',.01); p.box(2.74,1,-.1,2.82,2.25,.13,'steel',.01)
p=part('win_deep','window')   # the city's: a deep metal reveal with fins
for a in((1.12,.9,1.24,2.36),(2.76,.9,2.88,2.36),(1.12,2.24,2.88,2.36),(1.12,.9,2.88,1.0)): p.box(a[0],a[1],-.14,a[2],a[3],.3,'dark',.015,far=True)
p.box(1.99,1,-.03,2.025,2.25,.03,'dark',0,far=True)
for i in range(4): p.at(0,2.46+i*.09,.12,0,.5).box(1.14,0,0,2.86,.02,.2,'steel',0).end()
p.box(1.2,.52,.08,2.8,.84,.13,'wallplain',.012,far=True)
for i in range(9): p.box(1.27+i*.18,.55,.125,1.29+i*.18,.81,.15,'steel',0)
# ---- what goes beside, under and over them
def shutter(p,x,louvre,s='acc'):
    p.box(x,1.0,.1,x+.62,2.3,.15,s,.008,far=True)
    for a in((x,1.0,x+.09,2.3),(x+.53,1.0,x+.62,2.3),(x+.09,1.0,x+.53,1.1),(x+.09,2.2,x+.53,2.3),(x+.09,1.62,x+.53,1.7)): p.box(a[0],a[1],.145,a[2],a[3],.185,s,.008)
    if louvre:
        for y0 in(1.11,1.72):
            for i in range(6): p.at(x+.09,y0+.01+i*.08,.15,0,.5).box(0,0,0,.44,.07,.014,'acc2',0).end()
    else:
        for y in(1.36,1.95): p.at(x+.31,y,.15,0,0,pi/4).box(-.11,-.11,0,.11,.11,.028,'acc2',.012).end()
    e=x if x<2 else x+.62; k=1 if x<2 else -1
    for y in(1.15,2.12): p.box(e-.03*k,y,.1,e+.25*k,y+.035,.2,'iron',0)
    p.tube([(e+.31*k,.95,.16,.012),(e+.31*k,.9,.21,.012),(e+.36*k,.86,.2,.012)],5,'iron')
for n,l in(('shut_louvre',1),('shut_panel',0)):
    p=part(n,'window'); shutter(p,.47,l); shutter(p,2.91,l)
p=part('shut_board','window')
for x in(.5,2.9):
    for i in range(4): p.box(x+i*.152,1.0+.01*(i%2),.1,x+i*.152+.146,2.3-.012*(i%3),.15,'acc',.01,far=False,shade=.94+.05*(i%3))
    p.far.append(Part('_').box(x,1,.1,x+.6,2.3,.15,'acc',0).near[0]); PARTS.pop('_')
    for y in(1.14,2.02): p.box(x+.02,y,.145,x+.59,y+.1,.185,'acc2',.01)
    p.at(x+.06,1.24,.145,0,0,math.atan2(.78,.46)).box(0,-.045,0,.9,.045,.035,'acc2',.008).end()
    p.at(x+.3,1.72,.15).ext([(0,-.09),(.085,.0),(.08,.055),(.04,.07),(0,.04),(-.04,.07),(-.08,.055),(-.085,0)],0,.012,'dark',0).end()
def planter(p,x0,x1,y,z,s='oak2',fl=('red','pink','yellow'),n=9):
    p.box(x0,y,z,x1,y+.2,z+.25,s,.012,far=True); p.box(x0-.025,y+.17,z-.02,x1+.025,y+.215,z+.275,s,.01)
    p.tuft((x0+x1)/2,y+.2,z+.12,.01,1,'leaf2'); W=x1-x0
    for i in range(int(W*13)): p.tuft(x0+.06+(W-.12)*p.r.random(),y+.21,z+.12+p.r.uniform(-.07,.1),.15,1,p.r.choice(('leaf','leaf2','leaf3')))
    for i in range(5): p.leaf(x0+W*(i+.5)/5,y+.18,z+.26,pi+p.r.uniform(-.4,.4),.26,.1,'leaf',tilt=-.15)
    for i in range(n): p.flower(x0+.06+(W-.12)*(i+.5)/n,y+.3+p.r.uniform(-.03,.07),z+.16+p.r.uniform(-.06,.1),.062,fl[i%len(fl)])
    p.far.append(Part('_').box(x0+.03,y+.2,z+.03,x1-.03,y+.36,z+.22,'leaf',0).near[0]); PARTS.pop('_')
for n,fl in(('fbox',('red','red','white')),('fbox2',('yellow','violet','white'))):
    p=part(n,'window'); planter(p,1.22,2.78,.66,.12,fl=fl)
    for x in(1.35,2.65): p.ext([(.09,.66),(.09,.42),(.13,.45),(.18,.58),(.3,.66)],x-.03,x+.03,'oak2',.006,axis='x')
p=part('juliet','window')
p.box(1.0,.74,.08,3.0,.84,.62,'stone2',.025,far=True); p.box(1.06,.69,.08,2.94,.74,.56,'stone2',.012)
for x in(1.2,2.0,2.8): p.ext([(.09,.7),(.09,.36),(.16,.38),(.2,.5),(.3,.56),(.36,.62),(.48,.7)],x-.05,x+.05,'stone2',.012,axis='x')
for y in(.9,1.36): p.box(1.02,y,.56,2.98,y+.03,.59,'iron',.006,far=True); p.box(1.02,y,.1,1.05,y+.03,.58,'iron',0); p.box(2.95,y,.1,2.98,y+.03,.58,'iron',0)
for i in range(15):
    x=1.06+i*.134; p.tube([(x,.84,.575,.009),(x,1.0,.6,.012),(x,1.1,.625,.012),(x,1.25,.6,.009),(x,1.37,.575,.009)],4,'iron',cap=False)
for x in(1.02,2.98): p.ball(x,1.42,.575,.035,'gold',1)
for s in(-1,1):
    for x in(1.5,2.5): p.tube([(x+s*.05*k*math.cos(k*1.1),1.13+s*.05*k*math.sin(k*1.1)*.9,.625,.008) for k in [q*.5 for q in range(2,5)]],4,'iron',cap=False)
planter(p,1.15,1.75,.84,.22,'clay',('red','pink'),4); planter(p,2.25,2.85,.84,.22,'clay',('pink','white'),4)
p=part('ped','window')   # a carved gable over the window
p.box(.98,2.42,.05,3.02,2.5,.3,'frame',.018,far=True)
for i in range(13): p.box(1.08+i*.147,2.36,.08,1.15+i*.147,2.42,.24,'frame',0)
p.ext([(1.06,2.5),(2.94,2.5),(2,2.86)],.05,.15,'frame',0,far=True)
for s in(-1,1): p.at(2,2.94,0,0,0,s*-.365).box(0 if s>0 else -1.12,-.09,.05,1.12 if s>0 else 0,-.01,.31,'frame',.015,far=True).box(0 if s>0 else -1.1,-.14,.1,1.1 if s>0 else 0,-.09,.22,'frame',.01).end()
p.at(2,2.62,.15).lathe([(.11,0),(.11,.03),(.07,.04),(.05,.06),(0,.06)],12,'gold').end() if False else p.ball(2,2.63,.15,(.09,.09,.04),'gold',2)
for s in(-1,1): p.ext([(.09,2.42),(.09,2.12),(.13,2.12),(.15,2.24),(.24,2.32),(.26,2.42)],2+s*.93-.045,2+s*.93+.045,'frame',.01,axis='x')
p=part('eyebrow','window')   # a brow of bricks on edge
for i in range(13):
    a=(i-6)*.105; p.at(2+math.sin(a)*1.75,.78+math.cos(a)*1.75,0,0,0,-a).box(-.085,-.02,.03,.085,.24,.15+.012*(i%2),'brick2',.012,shade=.9+.05*(i%4)).end()
p.far.append(Part('_').box(1,2.33,.05,3,2.6,.15,'brick2',0).near[0]); PARTS.pop('_')
def awning(p,x0,x1,y,run,drop,n,rods=True):
    w=(x1-x0)/n; K=5
    for i in range(n):
        s='stripe' if i%2==0 else 'cream'; pr=[(y-(1-math.cos(k/K*1.45))*drop/.88,.1+math.sin(k/K*1.45)*run) for k in range(K+1)]; a=x0+i*w
        poly=[(z,yy) for yy,z in pr]+[(z,yy-.03) for yy,z in pr[::-1]]
        p.ext(poly,a,a+w,s,0,axis='x',smooth=True)
        yy,z=pr[-1]; p.at(a+w/2,yy,z).ext([(-w/2,.0),(-w/2,-.12)]+[(-math.cos(t*pi/6)*w/2,-.12-math.sin(t*pi/6)*.09) for t in range(1,6)]+[(w/2,-.12),(w/2,0)],-.012,.012,s,0).end()
        p.far.append(Part('_').at(a,y,.1,0,math.atan2(drop,run)).box(0,-.03,0,w,0,math.hypot(run,drop),s,0).end().near[0]); PARTS.pop('_')
    yy,z=pr[-1]
    if rods:
        for x in(x0+.05,x1-.05): p.tube([(x,y-drop-.25,.1,.015),(x,yy-.02,z-.03,.015)],5,'iron')
        p.tube([(x0,yy-.01,z-.02,.018),(x1,yy-.01,z-.02,.018)],5,'iron')
p=part('awn_small','window'); awning(p,.95,3.05,2.72,.7,.42,9)
def oriel(name,rf):
    p=Part(name); p.panel=[(*r,.09) for r in WALL['window']]
    out=lambda e,w=0:[(1.0-w,.05),(3.0+w,.05),(3.0+w,.1),(2.52+w*.6,e+w),(1.48-w*.6,e+w),(1.0-w,.1)]
    p.ext(out(.62),.72,1.0,'frame',.015,axis='y',far=True); p.ext(out(.62,.06),.97,1.05,'frame',.018,axis='y',far=True); p.ext(out(.62,.04),.68,.74,'frame',.015,axis='y')
    for w,y0,y1 in((-.05,.56,.7),(-.16,.44,.56),(-.27,.34,.44)): p.ext([(1.0-w,.05),(3.0+w,.05),(3.0+w,.1),(2.5+w,.62+w),(1.5-w,.62+w),(1.0-w,.1)],y0,y1,'oak2',.02,axis='y',far=y0>.5)
    p.ball(2,.32,.2,(.12,.14,.12),'oak2',2)
    for x,z in((1.52,.6),(2.48,.6),(1.04,.13),(2.96,.13)): p.box(x-.04,1.03,z-.04,x+.04,2.3,z+.04,'frame',.012,far=True)
    p.box(1.98,1.03,.58,2.02,2.3,.62,'frame',0,far=True)
    for y in(1.82,2.06): p.box(1.5,y,.585,2.5,y+.03,.615,'frame',0)
    for s,x in((1,1.04),(-1,2.96)):
        p.at(x,0,.13,s*-.775 if s>0 else pi+.775)
        for y in(1.82,2.06): p.box(0,y,-.015,.68,y+.03,.015,'frame',0)
        p.end()
    for i in range(3): p.box(1.56+i*.32,.78,.6,1.8+i*.32,.94,.645,'acc',.012)
    p.ext(out(.62,.08),2.28,2.4,'frame',.02,axis='y',far=True); p.ext(out(.62,.15),2.4,2.46,'frame',.012,axis='y')
    # its own little roof, in four rings of tiles
    for k in range(4):
        a,b=k/4,(k+1)/4; q0=out(.62-.62*a,.2*(1-a)); q1=out(.62-.62*b,.2*(1-b)); y0,y1=2.46+a*.5,2.46+b*.5
        for i,j in((2,3),(3,4),(4,5)):
            A,B,C,D=[Vector((q[0],y,q[1])) for q,y in((q0[i],y0),(q0[j],y0),(q1[j],y1+.03),(q1[i],y1+.03))]; m=max(2,round((A-B).length/.2)); o=Vector((0,.045,0))
            for t in range(m):
                u0,u1=t/m+.006,(t+1)/m-.006; bm=bmesh.new(); L=lambda P,Q,u:P.lerp(Q,min(1,max(0,u))); V=[bm.verts.new(v) for v in(L(A,B,u0),L(A,B,u1),L(D,C,u1),L(D,C,u0),L(A,B,u0)+o,L(A,B,u1)+o,L(D,C,u1)+o,L(D,C,u0)+o)]
                for f in((4,5,6,7),(0,1,5,4),(1,2,6,5),(3,0,4,7)): bm.faces.new([V[z] for z in f])
                bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update()
                if [f for f in bm.faces if len(f.verts)==4][0].normal.y<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
                p.add(bm,rf,lambda q,n:(q.x+q.z,q.y),smooth=None,shade=.86+.07*((t*3+k)%4))
    o=Part('_').ext(out(.62,.15),2.46,2.6,rf,0,axis='y').ext(out(.3,.0),2.6,2.92,rf,0,axis='y').near; p.far+=o; PARTS.pop('_')
oriel('oriel','verd')
# ================================================================ doors
p=part('door_wood','door')
for x0,x1 in((1.06,1.31),(2.69,2.94)):
    p.box(x0,0,-.16,x1,2.44,.16,'frame',far=True); p.box(x0-.03,0,.05,x1+.03,.3,.21,'frame',.015); p.box(x0-.02,2.3,.05,x1+.02,2.44,.2,'frame',.015)
    for y0,y1 in((.4,1.2),(1.32,2.2)): p.box(x0+.05,y0,.155,x1-.05,y1,.175,'acc',.01)
p.box(1.04,2.44,-.17,2.96,2.62,.17,'frame',.012,far=True); p.box(.98,2.62,.0,3.02,2.68,.27,'frame',.02,far=True)
for i in range(3): p.box(1.4+i*.42,2.49,.165,1.78+i*.42,2.58,.185,'acc',.01)
p.box(1.1,-.04,.08,2.9,.06,.72,'stone',.03,far=True); p.box(1.0,-.1,.08,3.0,-.02,1.0,'stone',.03); p.box(1.55,.06,.24,2.45,.08,.62,'thatch',.008)
p.tube([(3.12,0,.3,.014),(3.12,.2,.3,.014),(3.3,.2,.3,.014),(3.3,0,.3,.014)],5,'iron')
p=part('door_stone','door')
for s in(0,1):
    y=0
    for i,h in enumerate((.42,.36,.4,.34,.42,.5)):
        w=.36 if i%2==0 else .22; x=1.32-w if not s else 2.68; p.box(x,y+.006,-.17,x+w,y+h-.006,.16+.014*(i%2),'stone2',.025,far=i%2==0,shade=1-.05*(i%3)); y+=h
for i in range(7):
    w=.27; p.at(2+(i-3)*w,2.43,0,0,0,-(i-3)*.1).ext([(-w/2+.004,0),(w/2-.004,0),(w/2+.02,.34+(.1 if i==3 else 0)),(-w/2-.02,.34+(.1 if i==3 else 0))],-.17,.17+(.06 if i==3 else 0),'stone2',.022,far=i in(0,3,6)).end()
p.box(1.1,-.04,.08,2.9,.06,.72,'stone',.03,far=True); p.box(1.0,-.1,.08,3.0,-.02,1.0,'stone',.03)
def tiles(p,x0,x1,z0,z1,n,m,s,y=0,stag=.5):
    """laid tiles on a slope frame: rows up z, each tile lying on the one below"""
    h=(z1-z0)/n; w=(x1-x0)/m
    for q in range(n):
        for i in range(m+(1 if stag and q%2 else 0)):
            a=max(x0,x0+(i-(stag if q%2 else 0))*w); b=min(x1,x0+(i+1-(stag if q%2 else 0))*w)
            if b-a<.03: continue
            p.at(a,y+p.r.uniform(0,.012),z0+q*h,0,.09).box(.006,0,p.r.uniform(-.02,.012),b-a-.006,.032,h*1.12,s,0,skip='bkl' if i else 'bk',shade=p.r.choice((.8,.9,1,1.08,1.15))).end()
p=part('hood_tile','door')
for x in(1.12,2.88):
    p.ext([(.1,2.66),(.1,1.95),(.17,1.95),(.19,2.2),(.3,2.42),(.52,2.55),(.86,2.58),(.86,2.68)],x-.05,x+.05,'oak2',.012,axis='x',far=True)
p.box(1.0,2.66,.05,3.0,2.74,.95,'oak2',.012,far=True)
A=.42; L=1.2
for s in(0,1):
    p.at(2,3.2,.52,0 if not s else pi).at(0,0,0,0,0,-A)
    p.box(0,-.05,-.46,L,0,.46,'oak2',0,far=True)
    for q in range(5):
        for i in range(4): p.at(L-.0-q*.235,.01+.004*i,-.48+i*.24,0,0,.07).box(-.25,0,.004,0,.03,.236,'roof',0,skip='b',shade=p.r.choice((.82,.92,1,1.1))).end()
    p.box(0,-.12,(.43 if not s else -.49),L+.03,.05,(.49 if not s else -.43),'frame',.012,far=True)
    p.end().end()
p.tube([(2,3.22,.03,.06),(2,3.22,1.02,.06)],8,'roofplain',far=True); p.ext([(1.0,2.74),(3.0,2.74),(2,3.17)],.88,.93,'frame',0,far=True); p.ball(2,2.9,.93,(.1,.1,.04),'acc',2); p.ball(2,3.3,1.0,.06,'gold',1)
p=part('portico','door')
for x in(.92,3.08):
    p.box(x-.2,-.04,.08,x+.2,.22,.5,'stone2',.025,far=True)
    p.at(x,.22,.3).lathe([(.17,0),(.17,.04),(.14,.07),(.155,.1),(.13,.13),(.135,.9),(.112,2.06),(.13,2.09),(.12,2.12),(.17,2.2),(.17,2.24)],12,'cap').end(); p.box(x-.19,2.46,.08,x+.19,2.53,.5,'cap',.012)
    p.far.append(Part('_').box(x-.12,.2,.16,x+.12,2.5,.42,'cap',0).near[0]); PARTS.pop('_')
p.box(.7,2.53,.05,3.3,2.72,.5,'cap',.012,far=True); p.box(.62,2.72,.05,3.38,2.79,.6,'cap',.02,far=True)
for i in range(16): p.box(.76+i*.16,2.66,.48,.84+i*.16,2.72,.55,'cap',0)
p.ext([(.72,2.79),(3.28,2.79),(2,3.16)],.05,.42,'cap',0,far=True)
for s in(-1,1): p.at(2,3.24,0,0,0,s*-.29).box(0 if s>0 else -1.44,-.09,.05,1.44 if s>0 else 0,0,.62,'cap',.015,far=True).end()
p.at(2,2.95,.42,0,pi/2).lathe([(.0,.05),(.05,.045),(.1,.03),(.115,0)],12,'gold').end()
p.box(.7,-.12,.08,3.3,-.03,1.1,'stone',.03,far=True)
p=part('canopy','door')   # a lead canopy on iron scrolls
for i in range(9):
    x=.98+i*.228; pr=[(.1+math.sin(k/5*1.4)*.78,2.98-(1-math.cos(k/5*1.4))*.42) for k in range(6)]
    p.ext(pr+[(z,y-.03) for z,y in pr[::-1]],x,x+.222,'verd',0,axis='x',smooth=True,shade=.92+.08*(i%2)); p.tube([(x,y+.012,z,.014) for z,y in pr],4,'verd',cap=False)
p.far.append(Part('_').at(0,2.95,.1,0,.42).box(.98,-.04,0,3.03,0,.86,'verd',0).end().near[0]); PARTS.pop('_')
for x in(1.02,2.98):
    p.tube([(x,2.05,.12,.018),(x,2.25,.2,.018),(x,2.45,.45,.018),(x,2.6,.8,.018)],5,'iron'); p.tube([(x,2.3+.13*math.sin(t*.8)*(1-t*.09),.33+.13*math.cos(t*.8)*(1-t*.09),.011) for t in range(9)],4,'iron',cap=False)
p.box(1.0,2.54,.84,3.0,2.6,.88,'iron',.008)
p=part('lamp','solid')   # a wall lantern (x 0: the game sets it where it's wanted)
p.panel=[(-1,-1,1,1,.09)]
p.box(-.06,.1,.09,.06,.34,.13,'iron',.01); p.tube([(0,.28,.12,.014),(0,.42,.2,.014),(0,.44,.32,.014),(0,.36,.36,.014)],5,'iron'); p.tube([(0,.14,.12,.01),(0,.22,.22,.01),(0,.38,.26,.01)],4,'iron',cap=False)
p.at(0,0,.36).lathe([(.0,.37),(.03,.35),(.05,.32),(.13,.27),(.13,.25),(.1,.25)],6,'iron').lathe([(.085,.25),(.06,.0)],6,'lamp',far=True).lathe([(.075,.0),(.075,-.02),(.02,-.05),(0,-.07)],6,'iron')
for k in range(6): a=k*pi/3; p.tube([(math.cos(a)*.092,.25,math.sin(a)*.092,.008),(math.cos(a)*.066,0,math.sin(a)*.066,.008)],3,'iron',cap=False)
p.end()
# ================================================================ shopfronts, arches
p=part('shopfront','shop')
for x in(.04,3.7):
    p.box(x,0,.05,x+.26,2.5,.19,'acc',.012,far=True); p.box(x-.02,0,.05,x+.28,.3,.24,'acc',.015); p.box(x+.05,.4,.18,x+.21,2.2,.205,'acc2',.01)
    p.ext([(.1,3.12),(.1,2.42),(.2,2.42),(.23,2.55),(.3,2.62),(.34,2.8),(.42,2.95),(.42,3.12)],x+.02,x+.24,'acc',.015,axis='x',far=True); p.ball(x+.13,2.72,.32,(.06,.08,.05),'goldmatte',1)
for i in range(4): p.box(.36+i*.835,.1,.08,1.13+i*.835,.64,.13,'acc',.01); p.box(.44+i*.835,.18,.125,1.05+i*.835,.56,.155,'acc2',.014)
p.box(.3,0,.05,3.7,.1,.2,'stone',.015,far=True); p.box(.3,.66,-.2,3.7,.76,.3,'frame',.02,far=True)
for x in(.37,1.45,2.55,3.63): p.tube([(x,.76,.03,.045),(x,.86,.03,.03),(x,1.6,.03,.026),(x,2.3,.03,.03),(x,2.42,.03,.045)],7,'frame',far=True)
p.box(.35,2.08,.0,3.65,2.13,.06,'frame',.008)
for i in range(11): p.box(.62+i*.276,2.12,.02,.635+i*.276,2.42,.04,'frame',0)
p.box(.3,2.4,.03,3.7,2.5,.18,'acc',.01,far=True); p.box(.3,2.5,.05,3.7,2.98,.2,'acc',.01,far=True); p.box(.42,2.57,.195,3.58,2.91,.215,'acc2',.01)
p.box(.02,3.06,.03,3.98,3.13,.44,'acc',.02,far=True); p.box(.28,2.98,.05,3.72,3.06,.32,'acc',.015)
for i in range(21): p.box(.36+i*.16,2.98,.3,.44+i*.16,3.04,.36,'frame',0)
for i,(x,c) in enumerate(((.65,'clay'),(.95,'teal'),(1.2,'yellow'),(1.8,'cream'),(2.1,'red'),(2.3,'red'),(2.8,'teal'),(3.1,'clay'),(3.4,'yellow'))):
    h=.12+.05*(i%3); p.at(x,.76,-.1).lathe([(.05,0),(.075,h*.4),(.06,h*.8),(.035,h*.9),(.045,h)],8,c).end()
for n,word in enumerate(('BAKERY','GROCER','CHANDLER','TEA ROOM')):   # what it says over the door, raised and gilded
    p=part('shopname%d'%n,'shop'); c=bpy.data.curves.new('t','FONT'); c.body=word; c.size=.3; c.extrude=.011; c.bevel_depth=.004; c.bevel_resolution=0; c.resolution_u=2; c.space_character=1.25; c.align_x='CENTER'; c.align_y='CENTER'
    o=bpy.data.objects.new('t',c); bpy.context.scene.collection.objects.link(o); m=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm=bmesh.new(); bm.from_mesh(m); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bpy.data.objects.remove(o)
    for v in bm.verts: v.co=Vector((2+v.co.x,2.735+v.co.y,.222+v.co.z))
    bm.normal_update(); p.add(bm,'goldmatte',lambda q,n:(q.x,q.y),smooth=None)
    for x in(.56,3.44): p.at(x,2.74,.215,0,0,pi/4).box(-.05,-.05,0,.05,.05,.02,'goldmatte',.006).end()
p=part('awn_shop','shop'); awning(p,.12,3.88,2.62,1.15,.62,13)
p.near=[o for o in p.near]
def archstone(name,c,wall):
    p=part(name,'arch'); cx,ry,rx,sy=2,.82,1.55,1.86; N=15
    sp=[(.44,2.72)]+[(cx-math.cos(k/16*pi)*rx,sy+math.sin(k/16*pi)*ry) for k in range(9)][::1]
    for s in(1,-1):
        L=[(2-(2-x) if s>0 else 4-x,y) for x,y in sp]+[(2,2.72)]; p.ext(L if s<0 else L[::-1],-.09,.09,wall,0,far=True)
    for i in range(N):
        a0,a1=i/N*pi+.012,(i+1)/N*pi-.012; d=.34+(.1 if i==N//2 else 0)
        q=[(cx-math.cos(a)*(rx+e*.92),sy+math.sin(a)*(ry+e)) for a,e in((a0,-.02),(a0,d),(a1,d),(a1,-.02))]; p.ext(q[::-1],-.17,.17+(.06 if i==N//2 else .012*(i%2)),c,.018,far=True,shade=1-.05*(i%3))
    for x0,x1 in((.1,.5),(3.5,3.9)):
        y=0
        for i,h in enumerate((.4,.36,.42,.34,.24)): p.box(x0+(.08 if i%2 else 0)*(x0<2),y+.006,-.17,x1-(.08 if i%2 else 0)*(x0>2),y+h-.006,.16+.012*(i%2),c,.022,shade=1-.05*(i%3)); y+=h
        p.box(x0-.04,1.76,-.2,x1+.04,1.87,.23,c,.02)
        p.far.append(Part('_').box(x0,0,-.16,x1,1.87,.17,c,0).near[0]); PARTS.pop('_')
archstone('arch_stone','stone2','wallstone'); archstone('arch_brick','brick2','wallbrick'); archstone('arch_cap','cap','wall')
# ================================================================ timber framing over plaster
def stud(p,x,y0,y1,w=.14,s='oak'):
    p.box(x-w/2,y0,-.115,x+w/2,y1,.125,s,.014,far=True,shade=p.r.uniform(.88,1.1))
def rail(p,x0,x1,y,h=.14,s='oak'): p.box(x0,y,-.115,x1,y+h,.128,s,.014,far=True,shade=p.r.uniform(.88,1.1))
def peg(p,x,y):
    p.at(x,y,.125,0,pi/2).lathe([(.018,0),(.016,.014),(0,.016)],5,'oak2').end()
def brace(p,x0,y0,x1,y1,bow,w=.13,s='oak'):
    """a curved brace, as grown"""
    K=6; d=Vector((x1-x0,y1-y0)); n=Vector((-d.y,d.x)).normalized(); c=[Vector((x0,y0))+d*(k/K)+n*bow*math.sin(k/K*pi) for k in range(K+1)]
    L=[tuple(q+n*w/2) for q in c]+[tuple(q-n*w/2) for q in c[::-1]]; p.ext(L[::-1],-.1,.11,s,.01,far=True,shade=p.r.uniform(.88,1.1))
def frame0(name,v,base=True):
    p=part(name,v); h=HOLE[v]
    for x in(.075,3.925): stud(p,x,0,H,.15)
    rail(p,.15,3.85,3.0,.2)
    # the ends of the joists of the floor above, and a moulded beam on them
    for i in range(8): p.box(.18+i*.5,2.84,.08,.32+i*.5,2.99,.25,'oak2',.012,shade=p.r.uniform(.85,1.1))
    p.box(0,3.0,.1,4,3.09,.29,'oak',.02,far=True); p.box(0,3.09,.1,4,3.17,.24,'oak',.012)
    if base: rail(p,.15,3.85,0,.17)
    for x in(.075,3.925):
        for y in(.1,3.05): peg(p,x,y)
    return p
p=frame0('tim_solid0','solid'); stud(p,2,.17,3.0); brace(p,.2,.25,1.9,2.95,.16); brace(p,3.8,.25,2.1,2.95,-.16)
for q in((2,1.6),(.3,.4),(3.7,.4),(1.8,2.8),(2.2,2.8)): peg(p,*q)
p=frame0('tim_solid1','solid'); rail(p,.15,3.85,1.5)
for x in(.8,1.4,2,2.6,3.2): stud(p,x,1.64,3.0,.11)
brace(p,.2,.2,1.3,1.5,.1); brace(p,3.8,.2,2.7,1.5,-.1); stud(p,2,.17,1.5)
for i in range(3):   # a panel where the plaster was given up on, and bricks laid herringbone
    for j in range(5):
        for s in(0,1): p.at(1.52+i*.155+(0 if s else .078),.3+j*.22+(0 if s else .11),.09,0,0,pi/4 if s else -pi/4).box(-.09,-.03,-.02,.09,.03,.012,'brick2',.006,shade=p.r.uniform(.8,1.1)).end()
p=frame0('tim_solid2','solid'); rail(p,.15,3.85,1.52); stud(p,1.37,.17,3.0); stud(p,2.63,.17,3.0)
for cx in(.76,2.0,3.24):
    for cy in(.84,2.33):
        for s in(-1,1): p.at(cx,cy,0,0,0,s*(pi/4 if (cx==2)==(cy<1.5) else .001)).box(-.62 if (cx==2)==(cy<1.5) else -.52,-.05,-.09,.62 if (cx==2)==(cy<1.5) else .52,.05,.1+.004*s,'oak',.01).end() if (cx==2)==(cy<1.5) or s>0 else None
        if (cx==2)!=(cy<1.5):
            for k in range(4): a=k*pi/2+pi/4; brace(p,cx+math.cos(a)*.62,cy+math.sin(a)*.62,cx+math.cos(a+pi/2)*.62,cy+math.sin(a+pi/2)*.62,-.2,.08)
p=frame0('tim_window','window')
for x in(1.05,2.95): stud(p,x,.17,3.0,.13)
rail(p,1.12,2.88,2.46,.1); rail(p,1.12,2.88,.56,.09)
for x in(1.55,2,2.45): stud(p,x,.17,.56,.09)
brace(p,.18,.22,1.0,1.2,.08); brace(p,3.82,.22,3.0,1.2,-.08); brace(p,.98,2.0,.2,2.95,.08); brace(p,3.02,2.0,3.8,2.95,-.08)
p=frame0('tim_door','door',False)
for a,b in((.15,1.06),(2.94,3.85)): rail(p,a,b,0,.17); rail(p,a,b,1.5,.12)
brace(p,.18,1.65,1.0,2.95,.08); brace(p,3.82,1.65,3.0,2.95,-.08); stud(p,.6,.17,1.5,.1); stud(p,3.4,.17,1.5,.1)
p=frame0('tim_arch','arch',False)
for s in(1,-1): brace(p,2-s*1.5,1.7,2-s*.6,2.75,.12*s,.16)
frame0('tim_shop','shop',False)
# ================================================================ brick
def course(p,y0,y1,z,s,L,b=.01,v=0,far=False,shade=(.82,1.12),off=0,k=None):
    x=0-off
    while x<4-.01:
        a,e=max(0,x),min(4,x+L)
        for a,e in clip(a,e,y0,y1,k): p.box(a+.004,y0+.004,.04,e-.004,y1-.004,z+p.r.uniform(-.004,.008),s,b,skip='k' if not b else '',shade=p.r.uniform(*shade))
        x+=L
    if far:
        for a,e in clip(0,4,y0,y1,k): p.far.append(Part('_').box(a,y0,.0,e,y1,z,s,0).near[0]); PARTS.pop('_')
DW=(1.0,0,3.0,2.7); AW=(.1,0,3.9,2.8)
for n,k in(('',None),('_door',DW),('_arch',AW)):
    p=part('brick_base'+n); course(p,0,.16,.15,'stone',.62,.018,far=True,k=k); course(p,.27,.45,.112,'brick2',.2,.008,k=k)
    for a,e in clip(0,4,.1,.3,k): p.ext([(.05,.16),(.17,.16),(.17,.2),(.12,.26),(.05,.26)][::-1],a,e,'stone2',0,axis='x',far=True)
    p=part('stone_base'+n); course(p,0,.3,.2,'stone',.7,.035,far=True,k=k)
    p=part('clap_base'+n); course(p,0,.2,.17,'stone',.55,.025,far=True,k=k)
p=part('brick_top')
course(p,2.72,2.79,.115,'brick2',.24,0)
for i in range(20): p.box(.03+i*.2,2.79,.05,.13+i*.2,2.89,.17,'brick2',.006,shade=p.r.uniform(.85,1.1))
course(p,2.89,2.97,.18,'brick2',.24,0); p.box(0,2.97,.0,4,3.07,.25,'stone2',.022,far=True); p.box(0,3.07,.0,4,3.18,.18,'stone2',.012,far=True)
def proud(p,v,n,L=.24,h=.082,s='wallbrick',z=.108,y0=.5,y1=2.7):
    done=set(); k=KEEP[v]
    while n>0:
        q=p.r.randrange(int((y1-y0)/h)); i=p.r.randrange(int(4/L)-1); x=i*L+(L/2 if q%2 else 0)+.12; y=y0+q*h
        if (q,i) in done or x+L>3.75 or x<.25: n-=.2; continue
        if k and x+L>k[0] and x<k[2] and y+h>k[1] and y<k[3]: n-=.2; continue
        done.add((q,i)); p.box(x+.005,y+.005,.05,x+L-.005,y+h-.005,z+p.r.uniform(0,.016),s,.008,shade=p.r.uniform(.7,1.15)); n-=1
for v in('window','door','arch','shop'): p=part('brick_'+v,v); proud(p,v,15)
p=part('brick_solid0'); proud(p,'solid',34)
p=part('brick_solid1')   # a blind window, bricked up long ago
for i in range(9): a=(i-4)*.12; p.at(2+math.sin(a)*1.3,.95+math.cos(a)*1.3,0,0,0,-a).box(-.075,0,.03,.075,.26,.15,'brick2',.012,shade=.88+.06*(i%4)).end()
for x in(1.18,2.7): p.box(x,.98,.03,x+.12,2.12,.14,'brick2',.01,far=True)
p.box(1.08,.86,.03,2.92,.98,.2,'stone2',.02,far=True)
for q in range(13):
    for i in range(6): x=1.3+i*.24-(.12 if q%2 else 0); a,b=max(1.3,x),min(2.7,x+.24); p.box(a+.005,.99+q*.086,.05,b-.005,1.07+q*.086,.085+p.r.uniform(.012,.024),'brick',0,skip='k',shade=p.r.uniform(.6,.85))
proud(p,'window',12)
p=part('brick_solid2')   # diamonds picked out in proud brick
for cx in(1.0,2.0,3.0):
    for k in range(-5,6):
        for s in(-1,1):
            w=(5-abs(k))*.085
            if w==0 and s>0: continue
            p.box(cx+s*w-.055,1.6+k*.17-.04,.05,cx+s*w+.055,1.6+k*.17+.04,.125,'brick2',.008,shade=p.r.uniform(.85,1.1))
    p.box(cx-.07,1.53,.05,cx+.07,1.67,.14,'stone2',.012)
proud(p,'solid',8)
# ================================================================ stone
def ashlar(name,v,fill=.62):
    p=part(name,v); k=KEEP[v]; y=0; q=0
    for h in(.42,.34,.3,.38,.32,.36,.3,.38,.38):
        x=-.0; q+=1
        while x<3.98:
            w=p.r.uniform(.32,.78); e=min(4,x+w); e=4 if 4-e<.2 else e
            for a,b in clip(x,e,y,y+h,k):
                if p.r.random()<fill and b-a>.14: p.box(a+.012,y+.012,.05,b-.012,y+h-.012,.115+p.r.uniform(0,.055),'wallstone',.03,shade=p.r.uniform(.82,1.12),skip='')
            x=e
        y+=h
    if v=='solid':
        for i in range(7): p.tuft(p.r.uniform(.3,3.7),p.r.uniform(.1,2.6),.14,.09,3,'moss')
    return p
ashlar('stone_solid0','solid'); ashlar('stone_solid1','solid',.72)
for v in('window','door','arch','shop'): ashlar('stone_'+v,v)
p=part('stone_top'); p.box(0,3.0,.0,4,3.16,.23,'stone2',.03,far=True)
for i in range(9): p.ext([(.09,3.0),(.09,2.78),(.14,2.8),(.2,2.9),(.21,3.0)],.14+i*.45,.3+i*.45,'stone2',.012,axis='x')
# ================================================================ boards
def clap(name,v):
    p=part(name,v); k={'window':(1.14,.92,2.86,2.4),'door':(1.08,0,2.92,2.64),'arch':(.2,0,3.8,2.86),'shop':(.06,0,3.94,3.12),'solid':None}[v]; n=15; h=(2.98-.2)/n
    for q in range(n):
        y=.2+q*h
        for a,b in clip(.0,4,y,y+h,k):
            cuts=[a]; 
            if b-a>2: cuts.append(a+(b-a)*p.r.uniform(.25,.75))
            cuts.append(b)
            for c,d in zip(cuts,cuts[1:]): p.at(0,y,.095,0,-.13).box(c+.003,-.012,0,d-.003,h+.02,.026,'wallwood',0,skip='k',shade=p.r.uniform(.84,1.1)).end()
    return p
for v in('solid','window','door','arch','shop'): clap('clap_'+v,v)
p=part('clap_top')   # a fretted board under the eaves
p.box(0,3.02,.0,4,3.18,.2,'frame',.015,far=True)
for i in range(16):
    x=i*.25; p.ext([(x+.005,3.03),(x+.005,2.93)]+[(x+.125-math.cos(t*pi/6)*.12,2.93-math.sin(t*pi/6)*.1) for t in range(1,6)]+[(x+.245,2.93),(x+.245,3.03)],.13,.165,'frame',0); p.ball(x+.125,2.92,.165,(.028,.028,.012),'acc',1)
# ================================================================ sheet iron
def sheet(name,v):
    p=part(name,v); k=KEEP[v]
    for i in range(9):
        x=i*.5
        for a,b in([(.1,3.1)] if not k or x<k[0]-.05 or x>k[2]+.05 else [(.1,k[1]-.03),(k[3]+.03,3.1)]):
            if b-a>.15: p.box(max(0,x-.025),a,.07,min(4,x+.025),b,.13,'wallribs',.01)
    for y in(.16,1.62,2.96):
        for a,b in clip(0,4,y,y+.1,k):
            p.box(a,y,.08,b,y+.09,.155,'steel',.01,far=True)
            for i in range(int((b-a)/.25)): p.ball(a+.12+i*.25,y+.045,.155,(.022,.022,.016),'iron',1)
    return p
for v in('window','door','arch','shop'): sheet('sheet_'+v,v)
p=sheet('sheet_solid0','solid'); p=sheet('sheet_solid1','solid')
p.at(1.4,1.1,.13,0,0,.05).box(0,0,0,1.1,.8,.02,'copper',.005).end(); p.at(2.2,1.9,.13,0,0,-.08).box(0,0,0,.8,.6,.025,'wallribs',.005,shade=.8).end()
for i in range(5): p.box(2.95,.45+i*.09,.1,3.55,.5+i*.09,.18,'steel',.006)
p.box(2.9,.4,.1,3.6,.44,.2,'steel',.006); p.box(2.9,.9,.1,3.6,.94,.2,'steel',.006)
# ================================================================ on any wall
def vine(name,flower):
    p=part(name)
    for s in(0,1,2):
        x=.7+s*1.2+p.r.uniform(-.2,.2); pts=[]
        for k in range(12): pts.append((x,k*.27,.12,.032*(1-k*.07))); x+=p.r.uniform(-.2,.2)
        p.tube(pts,4,'bark',cap=False)
        for q in pts:
            for i in range(13): p.leaf(q[0]+p.r.gauss(0,.3),max(.02,q[1]+p.r.gauss(0,.16)),.14+p.r.uniform(0,.1),pi+p.r.gauss(0,.8),p.r.uniform(.13,.22),.15,p.r.choice(('leaf','leaf2','leaf2','leaf3')),tilt=-p.r.uniform(.1,.7),shade=p.r.uniform(.75,1.1))
            if flower and p.r.random()<.75: p.flower(min(3.9,max(.1,q[0]+p.r.gauss(0,.35))),q[1]+p.r.uniform(-.1,.1),.27,.075,flower)
    p.far.append(Part('_').box(.35,0,.09,3.5,2.6,.2,'leaf2',0).near[0]); PARTS.pop('_')
vine('ivy',None); vine('rose','pink')
p=part('trellis')
for i in range(6): p.box(.95+i*.4,.1,.1,.99+i*.4,2.5,.13,'frame',0)
for i in range(6): p.box(.85,.3+i*.4,.125,3.1,.34+i*.4,.15,'frame',0)
for i in range(120): x=p.r.uniform(.9,3.1); y=p.r.random()**1.5*2.4; p.leaf(x,y+.15,.17+p.r.uniform(0,.06),p.r.uniform(-pi,pi),.16,.12,p.r.choice(('leaf','leaf2','leaf3')),tilt=p.r.uniform(-.5,.5),shade=p.r.uniform(.8,1.1))
for i in range(20): x=p.r.uniform(.9,3.1); p.flower(x,.3+p.r.random()**1.4*2.0,.26,.07,p.r.choice(('white','violet')))
p=part('niche')   # a stone panel with a mask spout and a trough of plants
p.box(1.35,.0,.05,2.65,.5,.5,'stone2',.035,far=True); p.box(1.27,.5,.05,2.73,.6,.56,'stone2',.03,far=True); p.box(1.45,.6,.05,2.55,1.9,.13,'stone2',.02,far=True)
p.ext([(1.4,1.9),(2.6,1.9),(2.5,2.1),(2.25,2.25),(2,2.3),(1.75,2.25),(1.5,2.1)],.05,.17,'stone2',.02); p.ball(2,1.45,.13,(.2,.24,.12),'stone2',2,lambda n:1+.08*math.sin(n.x*9)*math.cos(n.y*8)); p.tube([(2,1.36,.2,.03),(2,1.33,.32,.028)],7,'copper')
planter(p,1.42,2.58,.45,.16,'stone2',('violet','white','pink'),8)
# ================================================================ adobe
p=part('ad_top','solid',.16)
for i in range(6): p.at(.35+i*.66,2.72,.1,0,pi/2).lathe([(.085,0),(.09,.02),(.08,.42),(.05,.44),(0,.44)],9,'bark',far=True).end()
for i in range(16): p.at(.125+i*.25,2.98,.16,0,0,pi/4).box(-.07,-.07,-.02,.07,.07,.02,('teal','goldmatte')[i%2],.008).end()
p.box(0,2.87,.14,4,2.9,.185,'cap',.008); p.box(0,3.06,.14,4,3.1,.185,'cap',.008,far=True)
def horse(p,cx,y0,sy,rx,ry,d,c,N=13,z=.24,zz=-.2):
    for i in range(N):
        a0,a1=i/N*pi+.01,(i+1)/N*pi-.01; pt=1.0
        q=[(cx-math.cos(a)*(rx+e),sy+math.sin(a)*(ry+e)+(e>0)*.0+max(0,1-abs(a-pi/2)*3)*.05) for a,e in((a0,0),(a0,d),(a1,d),(a1,0))]; p.ext(q[::-1],zz,z,c if i%2 else 'cap',.012,far=i%2==0)
    for s in(-1,1): p.box(cx+s*(rx+d/2)-d/2,y0,zz,cx+s*(rx+d/2)+d/2,sy,z,'cap',.02,far=True); p.box(cx+s*(rx+d/2)-d/2-.03,sy-.08,zz,cx+s*(rx+d/2)+d/2+.03,sy,z+.04,'cap',.015)
p=part('ad_window','window',.16); horse(p,2,.98,1.95,.74,.42,.16,'teal'); p.box(1.0,.88,-.2,3.0,.99,.3,'cap',.03,far=True)
for i in range(8): p.box(1.33+i*.19,1,.1,1.345+i*.19,2.25,.115,'oak2',0)
for i in range(6): p.box(1.26,1.1+i*.2,.095,2.74,1.115+i*.2,.12,'oak2',0)
p=part('ad_door','door',.16); horse(p,2,0,2.0,.72,.5,.24,'teal',z=.27)
for i in range(7): p.at(2+(i-3)*.2,2.86,.2,0,0,pi/4).box(-.06,-.06,-.03,.06,.06,.0,('goldmatte','teal')[i%2],.006).end()
p.box(1.1,-.06,.1,2.9,.05,.8,'cap',.03,far=True)
p=part('ad_solid0','solid',.16); horse(p,2,.9,1.7,.36,.36,.1,'teal',9,.22,.05); p.box(1.6,.8,.05,2.4,.9,.3,'cap',.02,far=True); p.box(1.65,.9,.05,2.35,1.7,.165,'dark',0); p.at(2,.9,.2).lathe([(.08,0),(.13,.12),(.12,.24),(.05,.34),(.06,.4)],10,'clay').end()
p=part('ad_solid1','solid',.16)
for cx in(1.1,2.9):
    for k in range(8): a=k*pi/4; p.at(cx+math.cos(a)*.2,1.55+math.sin(a)*.2,.16,0,0,a).box(-.09,-.045,-.02,.09,.045,.02,('teal','orange')[k%2],.008).end()
    p.at(cx,1.55,.16,0,0,pi/8).box(-.07,-.07,-.02,.07,.07,.03,'goldmatte',.01).end()
p.ext([(.0,0),(.0,.34),(.6,.26),(1.3,.36),(2.2,.24),(3,.33),(4,.26),(4,0)][::-1],.05,.19,'clay',.015,far=True)
p=part('ad_parapet')
for i in range(4):
    x=i+.14; p.box(x,1.1,-.17,x+.72,1.32,.17,'wall',.04,far=True); p.box(x+.13,1.32,-.16,x+.59,1.52,.16,'wall',.04,far=True); p.box(x+.25,1.52,-.15,x+.47,1.68,.15,'wall',.04)
# ================================================================ log and raft
p=part('log_top'); 
for i in range(9): x=.05+i*.44; w=.4+.1*(i%3); p.ball(min(3.75,x+w/2),3.12,.2,(w*.62,.13+.03*(i%2),.24),'snow',2,far=i%2==0)
for i in range(13): p.at(.2+i*.3+p.r.uniform(-.06,.06),3.03,.36,pi,0,pi).lathe([(.035,0),(.024,.12),(0,p.r.uniform(.22,.5))],5,'ice').end()
p=part('log_solid0')
p.at(2,1.75,.24).box(-.55,-.35,0,.55,.35,.04,'oak2',.012,far=True).end()
for s in(-1,1): p.tube([(2+s*.75,1.0,.27,.02),(2+s*.1,2.0,.3,.02),(2-s*.35,2.6,.27,.02)],6,'frame'); p.ball(2+s*.62,1.2,.28,(.16,.2,.03),'red',1)
p=part('log_solid1')   # a stack of firewood under the eave
for q in range(5):
    for i in range(14-(q%2)): p.at(.35+i*.25+(q%2)*.125,.13+q*.21,.16,p.r.uniform(-.04,.04),pi/2).lathe([(.115,0),(.115,.46),(0,.47)],7,p.r.choice(('bark','barkpale','barkpale')),shade=p.r.uniform(.8,1.1)).end()
p.far.append(Part('_').box(.25,0,.15,3.75,1.05,.6,'barkpale',0).near[0]); PARTS.pop('_')
# ================================================================ court
p=part('ct_top')
for i in range(4):
    x=.5+i; p.box(x-.09,2.62,.08,x+.09,2.72,.26,'lacquer',.012); p.box(x-.3,2.72,.1,x+.3,2.8,.22,'lacquer',.012); p.box(x-.07,2.72,.1,x+.07,2.8,.44,'lacquer',.012); p.box(x-.4,2.84,.1,x+.4,2.92,.2,'lacquer',.012); p.box(x-.07,2.84,.1,x+.07,2.92,.6,'lacquer',.012)
    for a in(-.3,0,.3): p.box(x+a-.05,2.79,.12,x+a+.05,2.85,.22,'goldmatte',.008)
p.box(0,2.95,.08,4,3.06,.2,'lacquer',.012,far=True); p.box(0,2.95,.5,4,3.06,.64,'lacquer',.012)
p=part('ct_solid0')
for cx in(1.0,3.0):
    for k in range(16): a=k*pi/8; p.at(cx+math.cos(a)*.52,1.75+math.sin(a)*.52,0,0,0,a).box(-.045,-.105,.05,.045,.105,.13,'lacquer',.01).end()
    for i in range(-2,3): h=math.sqrt(.27-(i*.17)**2); p.box(cx+i*.17-.014,1.75-h,.07,cx+i*.17+.014,1.75+h,.1,'lacquer',0); p.box(cx-h,1.75+i*.17-.014,.07,cx+h,1.75+i*.17+.014,.1,'lacquer',0)
    p.far.append(Part('_').box(cx-.45,1.3,.05,cx+.45,2.2,.11,'lacquer',0).near[0]); PARTS.pop('_')
p=part('ct_window','window')
for i in range(4): p.at(2,.0,0).end()
p.box(1.0,.84,.06,3.0,.94,.34,'lacquer',.018,far=True); planter(p,1.3,2.7,.94,.14,'clay',('pink','white'),6) if False else None
for x in(1.2,1.6,2.0,2.4,2.8): p.box(x-.03,.94,.27,x+.03,1.16,.31,'lacquer',0)
p.box(1.05,1.14,.26,2.95,1.19,.32,'lacquer',.01)
for s in(-1,1): p.at(2+s*1.32,1.02,.12).box(-.28,0,0,.28,1.2,.05,'lacquer',.01,far=True).box(-.22,.06,.045,.22,1.14,.065,'cap',0).box(-.02,.06,.06,.02,1.14,.08,'lacquer',0).box(-.22,.55,.06,.22,.59,.08,'lacquer',0).end()
# ================================================================ keep
p=part('ft_top','solid',.17)
for i in range(8): p.ext([(.16,2.98),(.16,2.5),(.24,2.52),(.27,2.66),(.36,2.72),(.38,2.98)],.08+i*.5,.38+i*.5,'stone2',.02,axis='x',far=i%2==0)
p.box(0,2.98,.0,4,3.18,.42,'stone2',.025,far=True)
def fort(name,v):
    p=part(name,v,.17); k=KEEP[v]; y=.36
    for q,h in enumerate((.42,.4,.44,.42,.4)):
        x=0
        while x<3.98:
            e=min(4,x+p.r.uniform(.5,.95)); e=4 if 4-e<.25 else e
            for a,b in clip(x,e,y,y+h,k):
                if p.r.random()<.6: p.box(a+.012,y+.012,.1,b-.012,y+h-.012,.19+p.r.uniform(0,.05),'wallstone',.035,shade=p.r.uniform(.82,1.1))
            x=e
        y+=h
    return p
for v in('window','door','arch','solid'): fort('ft_'+v,v)
p=PARTS['ft_solid']; p.box(1.9,1.0,.1,2.1,2.3,.2,'dark',0); p.box(1.68,1.55,.1,2.32,1.7,.205,'dark',0)
for a in((1.78,.95,1.9,2.36),(2.1,.95,2.22,2.36),(1.78,.85,2.22,1.0),(1.78,2.3,2.22,2.46)): p.box(a[0],a[1],.1,a[2],a[3],.27,'stone2',.02,far=True)
p=part('ft_flag'); p.panel=[]
p.at(2,2.35,.2,0,.9).lathe([(.03,0),(.03,1.3),(.05,1.32),(.0,1.4)],7,'gold').end()
for i in range(6): p.at(2,2.88-i*.24,.86).ext([(-.42,-.24),(.42,-.24),(.42,0),(-.42,0)] if i<5 else [(0,-.34),(.42,0),(-.42,0)],-.012,.012,('stripe','cream')[i%2],0,far=True).end()
# ================================================================ the city
def seams(p,v,xs,ys,s='dark'):
    k=KEEP[v]
    for x in xs:
        for a,b in([(.12,2.96)] if not k or x<k[0] or x>k[2] else [(.12,k[1]),(k[3],2.96)]):
            if b-a>.1: p.box(x-.012,a,.08,x+.012,b,.105,s,0)
    for y in ys:
        for a,b in clip(.0,4,y,y+.02,k): p.box(a,y-.012,.08,b,y+.012,.105,s,0)
for v in('solid','window','door','arch','shop'):
    p=part('pn_'+v,v); seams(p,v,(1.0,3.0) if v!='solid' else (1.33,2.67),(.86,2.42) if v=='window' else (1.1,2.1))
    p.box(0,2.96,.0,4,3.2,.2,'panel',.015,far=True); p.box(0,3.04,.19,4,3.09,.215,'wallplain',0); p.box(0,0,.0,4,.12,.16,'dark',.01,far=True)
    if v=='solid':
        for i in range(12): p.box(1.4+i*.1,.5,.09,1.44+i*.1,2.6,.17,'steel',0)
p=part('pn_balc','window')
p.box(.5,.72,.08,3.5,.84,.85,'panel',.02,far=True); p.box(.55,.88,.8,3.45,1.42,.82,'glass',0,far=True)
for x in(.55,1.52,2.48,3.45): p.box(x-.02,.84,.79,x+.02,1.48,.83,'steel',0)
p.box(.52,1.46,.78,3.48,1.5,.84,'steel',.008); 
for s in(.55,3.45): p.box(s-.01,.88,.1,s+.01,1.42,.8,'glass',0); p.box(s-.02,1.46,.1,s+.02,1.5,.82,'steel',0)
planter(p,.65,1.25,.84,.45,'dark',('white','yellow'),4)
p=part('pn_ac'); p.box(2.7,.5,.1,3.5,1.1,.5,'panel',.02,far=True); p.at(3.02,.8,.5,0,pi/2).lathe([(.22,0),(.22,.02),(.18,.02),(.18,-.03),(0,-.03)],14,'dark').end(); p.tube([(3.4,1.05,.3,.03),(3.4,2.96,.13,.03)],6,'steel')
for y in(.44,): p.box(2.75,y,.1,2.8,.5,.5,'steel',0); p.box(3.4,y,.1,3.45,.5,.5,'steel',0)
for v in('solid','window','door','arch','shop'):
    p=part('gl_'+v,v,.05); k=KEEP[v]
    for x in(0,1,2,3,4):
        for a,b in([(.12,3)] if not k or x<k[0] or x>k[2] else [(.12,k[1]),(k[3],3)]):
            if b-a>.1: p.box(max(0,x-.03),a,.04,min(4,x+.03),b,.13,'panel',.008,far=True)
    for y in(.8,1.6,2.4):
        for a,b in clip(0,4,y,y+.03,k): p.box(a,y,.04,b,y+.035,.1,'panel',0)
    p.box(0,2.94,.0,4,3.2,.22,'panel',.015,far=True); p.box(0,3.03,.21,4,3.08,.235,'wallplain',0)
# ================================================================ gables (the same from either side)
def both(p,f):
    f(1); p.at(0,0,0,0,0,0,(1,1,-1)); f(-1); p.end()
for L in(1,0):
    p=Part('gable'+('L' if L else 'R')); p.panel=[]; X=lambda x:x if L else 4-x
    if not L: p.at(4,0,0,0,0,0,(-1,1,1))
    a=math.atan2(H,G)
    def side(_):
        p.at(0,0,0,0,0,a); p.box(-.1,-.24,.06,SLP,.0,.17,'frame',.014,far=True); p.box(-.1,-.05,.16,SLP,.02,.21,'frame',.01)
        n=17
        for i in range(n): x=i*(SLP-.1)/n; w=(SLP-.1)/n; p.ext([(x+.006,-.22)]+[(x+w/2-math.cos(t*pi/4)*w*.48,-.24-math.sin(t*pi/4)*.11) for t in range(0,5)]+[(x+w-.006,-.22)],.1,.135,'frame',0)
        p.end(); p.box(0,-.02,.05,4,.15,.15,'frame',.014,far=True)
        p.box(3.86,.15,.05,4,2.95,.14,'frame',.014,far=True)
        for x in(1.4,2.65): p.box(x-.05,.15,.05,x+.05,x*.8-.28,.125,'frame',.01)
        brace(p,3.9,1.2,2.9,2.05,-.12,.1,'frame')
        if True:   # half a round window under the peak
            for k in range(7): b=pi/2+k*pi/7+pi/14; p.at(4+math.cos(b)*.5,1.35+math.sin(b)*.5,0,0,0,b).box(-.07,-.11,.05,.07,.11,.17,'frame',.012).end()
            p.ext([(4,.9)]+[(4+math.cos(pi/2+k*pi/8)*.44,1.35+math.sin(pi/2+k*pi/8)*.44) for k in range(8,-1,-1)],.05,.1,'dark',0)
            p.box(3.56,1.335,.09,4,1.365,.125,'frame',0)
    both(p,side)
    if not L: p.end()
# ================================================================ roofs: x along the eave, z up the slope from it, y out of it
def under(p,eave):
    e=.55 if eave else 0
    if eave:
        for i in range(8): p.box(.2+i*.5,-.26,-e+.04,.32+i*.5,-.1,.5,'oak2',.014)
        p.box(0,-.2,-e-.02,4,.02,-e+.05,'frame',.014,far=True)
        pr=[(-e-.03+math.cos(t*pi/6+pi)*.08-.08,-.02+math.sin(t*pi/6+pi)*.085) for t in range(7)]
        p.ext([(z,y) for z,y in pr]+[(z*1.0+(.012 if z<-e-.11 else -.012),y+.012) for z,y in pr[::-1]],0,4,'copper',0,axis='x',smooth=True) if False else None
        p.at(0,-.03,-e-.11,0,0,-pi/2); bm=None; p.end()
        for k in range(6):   # half a pipe, open to the sky
            a0,a1=pi+k*pi/6,pi+(k+1)*pi/6; p.ext([(-e-.11+math.cos(a0)*.085,-.02+math.sin(a0)*.085),(-e-.11+math.cos(a1)*.085,-.02+math.sin(a1)*.085),(-e-.11+math.cos(a1)*.07,-.02+math.sin(a1)*.07),(-e-.11+math.cos(a0)*.07,-.02+math.sin(a0)*.07)],0,4,'copper',0,axis='x')
        for i in range(5): p.box(.3+i*.85,-.12,-e-.2,.33+i*.85,-.09,-e,'iron',0)
    return e
for eave in(0,1):
    q='_eave' if eave else ''
    p=Part('rf_tiles'+q); e=under(p,eave); n=13; h=(SLP+e)/n; m=14; w=4/m
    p.far.append(Part('_').box(0,-.06,-e,4,.07,SLP,'roof',0).near[0]); PARTS.pop('_')
    for r in range(n):
        for i in range(m):   # rolled tiles: a hollow and a roll
            z=-e+r*h; o=p.r.uniform(0,.012); bm=bmesh.new(); L0=[];L1=[]
            for k in range(6): u=k/5; yy=.02+(.055*math.sin((u-.35)/.65*pi) if u>.35 else -.012*math.sin(u/.35*pi))+o; L0.append(bm.verts.new((i*w+u*w,yy+.055,z-.03))); L1.append(bm.verts.new((i*w+u*w,yy,z+h+.02)))
            B=[bm.verts.new((v.co.x,v.co.y-.035,z-.03)) for v in L0]
            for k in range(5): bm.faces.new((L0[k],L1[k],L1[k+1],L0[k+1])); bm.faces.new((B[k],L0[k],L0[k+1],B[k+1]))
            bm.normal_update(); p.add(bm,'roof',lambda v,n:(v.x,v.z),smooth=True,shade=p.r.choice((.74,.86,.95,1,1.06,1.14)))
    p=Part('rf_slate'+q); e=under(p,eave); p.far.append(Part('_').box(0,-.06,-e,4,.07,SLP,'roofslate',0).near[0]); PARTS.pop('_')
    tiles(p,0,4,-e-.02,SLP,15,11,'roofplain',.0)
    p=Part('rf_ribs'+q); e=under(p,eave); p.box(0,-.06,-e,4,.05,SLP,'roofribs',.01,far=True)
    for i in range(9): x=i*.5; p.box(max(0,x-.022),.05,-e,min(4,x+.022),.13,SLP,'roofplain',.008,far=i%2==0)
    for i in range(8):
        for z in(.9+1.6*(i%2),3.3+.7*(i%2)): p.box(i*.5+.03,.05,z,i*.5+.47,.066,z+.03,'roofplain',0,shade=.8)
    if eave:
        for i in range(8): p.box(i*.5+.2,.05,.1,i*.5+.3,.2,.13,'iron',.006)
    p=Part('rf_thatch'+q); e=.55 if eave else 0
    for k in range(4):
        z0=-e-.12*(k==0)+k*(SLP+e)/4; z1=-e+(k+1)*(SLP+e)/4+.22
        for i in range(8):
            t=.27-.02*(i%2)+p.r.uniform(-.012,.012); p.at(i*.5,-.03,z0+p.r.uniform(-.05,.05),0,.055).box(-.004,-.05,0,.504,t,z1-z0,'roofthatch',.06,shade=p.r.uniform(.9,1.08)).end()
        for i in range(26): p.at(p.r.uniform(.05,3.9),.17+p.r.uniform(0,.05),z0-.04,p.r.uniform(-.3,.3),.05).box(0,0,-.09,.022,.02,.3,'thatch',0,shade=p.r.uniform(.8,1.15)).end()
    p.far.append(Part('_').box(0,-.06,-e-.1,4,.26,SLP+.1,'roofthatch',0).near[0]); PARTS.pop('_')
    if eave:
        for i in range(6): p.box(.3+i*.65,-.24,-e+.1,.42+i*.65,-.06,.5,'oak2',.014)
    for z in(1.6,):   # hazel rods pinned across it
        for i in range(8): p.at(i*.5,.27,z+.9*(i%2),0,0,0).tube([(0,0,0,.018),(.5,0,.9*(1 if i%2==0 else -1),.018)],4,'oak2').end()
    if eave and False: pass
p=Part('rf_snow')   # what a winter leaves on a roof's edge
for i in range(9): p.ball(.22+i*.445,.22,-.5+.05*(i%2),(.3,.14,.26+.05*(i%3)),'snow',2,far=i%2==0)
for i in range(12): p.at(.15+i*.33,.12,-.72,0,-math.atan2(H,G)+pi).lathe([(.035,0),(.022,.14),(0,p.r.uniform(.25,.55))],5,'ice').end()
# ---- the ridge, x along it, y up
p=Part('ridge_tiles')
for i in range(9): p.at(i*4/9,-.02,0,0,0,-pi/2).at(0,0,0).lathe([(.155,-.02),(.18,-.02),(.18,.05),(.15,.07),(.145,4/9)],8,'roofplain',shade=.86+.07*(i%3)).end().end()
p.far.append(Part('_').box(0,-.14,-.14,4,.12,.14,'roofplain',0).near[0]); PARTS.pop('_')
p=Part('ridge_crest'); p.box(0,-.05,-.12,4,.07,.12,'steel',.02,far=True)
for i in range(16): x=.125+i*.25; p.tube([(x,.06,0,.012),(x,.3,0,.012)],4,'iron'); p.ball(x,.32,0,.03,'gold',0); p.tube([(x-.12,.07,0,.01),(x-.07,.2,0,.01),(x,.24,0,.01),(x+.07,.2,0,.01),(x+.12,.07,0,.01)],4,'iron',cap=False)
p=Part('ridge_thatch'); p.at(0,-.05,0,0,0,-pi/2).lathe([(.32,0),(.34,2),(.32,4)],10,'roofthatch',far=True).end()
for s in(-1,1):
    for i in range(10): x=i*.4; p.at(0,.16,s*.2,0,s*.72).ext([(x,.05),(x,-.3),(x+.2,-.46),(x+.4,-.3),(x+.4,.05)],-.03,.05,'thatch',.015).end()
    p.at(0,.14,s*.27).tube([(0,0,0,.02),(4,0,0,.02)],4,'oak2').end()
# ================================================================ corners: a post round the meeting of two walls, y 0 to 3.2
def corner(n): p=Part(n); p.panel=[]; return p
p=corner('cor_stone'); y=0
for i in range(8): a,b=(.3,.2) if i%2 else (.2,.3); p.box(-a,y+.006,-b,a,y+.394,b,'stone2',.03,far=True,shade=1-.05*(i%3)); y+=.4
p=corner('cor_brick'); y=0
for i in range(13): a,b=(.27,.17) if i%2 else (.17,.27); p.box(-a,y+.004,-b,a,y+.242,b,'brick2',.014,far=i%2==0,shade=p.r.uniform(.84,1.1)); y+=.246
p.box(-.3,2.97,-.3,.3,3.18,.3,'stone2',.025,far=True); p.box(-.26,0,-.26,.26,.26,.26,'stone2',.025)
p=corner('cor_timber'); p.box(-.17,0,-.17,.17,H,.17,'oak',.03,far=True); p.box(-.21,0,-.21,.21,.2,.21,'oak2',.02); p.box(-.21,2.5,-.21,.21,2.58,.21,'oak2',.018)
for k in range(4):
    p.at(0,0,0,k*pi/2+pi/4); p.ext([(.2,2.58),(.24,2.6),(.28,2.75),(.4,2.88),(.46,3.0),(.2,3.0)],-.07,.07,'oak2',.012,axis='x').end()
p=corner('cor_board')
for k in range(4): p.at(0,0,0,k*pi/2).box(-.17,0,.13,.17,3.18,.175,'frame',.012,far=True).end()
p.box(-.2,0,-.2,.2,.22,.2,'stone',.02); p.box(-.2,2.96,-.2,.2,3.04,.2,'frame',.012)
p=corner('cor_steel')
for a in((-.16,-.16,.16,-.12),(-.16,.12,.16,.16),(-.03,-.12,.03,.12)): p.box(a[0],0,a[1],a[2],3.2,a[3],'steel',.008,far=True)
for y in(.08,3.0): p.box(-.22,y,-.22,.22,y+.04,.22,'steel',.008)
p=corner('cor_adobe'); p.lathe([(.36,0),(.33,.5),(.26,2.2),(.24,3.0),(.27,3.05),(.27,3.2),(0,3.2)],10,'wall',far=True)
p=corner('cor_fort'); p.lathe([(.46,0),(.42,.35),(.36,.42),(.35,2.5),(.44,2.75),(.47,2.98),(.47,3.18),(0,3.18)],12,'wallstone',far=True)
for y in(.8,1.4,2.0): p.lathe([(.35,y),(.375,y+.02),(.375,y+.08),(.35,y+.1)],12,'stone2')
p=corner('cor_panel'); p.box(-.14,0,-.14,.14,3.2,.14,'panel',.03,far=True)
p=corner('cor_log')
for i in range(9):
    for t in((i%2),): 
        p.at(0,.18+i*.356,0,0 if t else pi/2,pi/2).lathe([(0,-.42),(.16,-.42),(.175,-.4),(.175,.4),(.16,.42),(0,.42)],9,'barkpale' if i%2 else 'bark',far=i%2==0).end()
p=corner('cor_court'); p.lathe([(.2,0),(.2,.12),(.15,.18),(.14,2.6),(.2,2.7),(.2,2.8),(.14,2.84),(.14,3.2),(0,3.2)],12,'lacquer',far=True); p.lathe([(.205,.02),(.215,.06),(.205,.1)],12,'gold')
p=corner('drain'); p.panel=[]
p.tube([(0,0,.12,.045),(0,.25,.08,.045),(0,3.2,.08,.045)],7,'copper',far=True)
for y in(.5,1.6,2.7): p.lathe([(.05,y),(.062,y),(.062,y+.06),(.05,y+.06)],8,'copper') if False else p.box(-.075,y,-.02,.075,y+.05,.14,'copper',.008)
p=corner('hopper'); p.ext([(-.08,0),(.08,0),(.14,.2),(.14,.32),(-.14,.32),(-.14,.2)],0,.2,'copper',.012,far=True)
# ================================================================ hung on walls and stood on roofs
for n,c in(('sign_loaf','goldmatte'),('sign_anchor','teal'),('sign_boot','red')):
    p=Part(n); p.panel=[(-1,-1,1,1,.09)]
    p.box(-.05,-.15,.08,.05,.35,.12,'iron',.01); p.tube([(0,.28,.1,.018),(0,.3,.95,.018)],6,'iron',far=True); p.tube([(0,-.1,.12,.013),(0,.02,.35,.013),(0,.26,.6,.013)],5,'iron'); p.tube([(0,.38+.07*math.sin(t*.9)*(1-t*.1),.86+.07*math.cos(t*.9)*(1-t*.1),.01) for t in range(8)],4,'iron',cap=False)
    for z in(.42,.86): p.tube([(0,.29,z,.006),(0,.16,z,.006)],3,'iron')
    p.box(-.03,-.42,.36,.03,.16,.92,'oak2',.012,far=True)
    for s in(-1,1):
        p.box(s*.03,-.37,.41,s*.042,.11,.87,'navy',0); p.at(s*.045,-.13,.64,pi/2)
        if n=='sign_loaf': p.ball(0,0,0,(.19,.1,.02),c,2,lambda q:1+.05*math.cos(q.x*12))
        elif n=='sign_anchor': p.box(-.018,-.14,-.012,.018,.14,.012,c,0).box(-.08,.08,-.012,.08,.11,.012,c,0).tube([(math.cos(pi+k*pi/8)*.14,-.02+math.sin(pi+k*pi/8)*.13,0,.018) for k in range(9)],5,c)
        else: p.ext([(-.07,.16),(-.07,-.12),(.16,-.12),(.15,-.05),(.04,.0),(.04,.16)],-.015,.015,c,.006)
        p.end()
# a dormer: its sill on the slope at the origin, looking down the slope (-z), the roof rising behind (+z) at H/G
def dormer(name,rf):
    p=Part(name); T=H/G; W=.72; D=1.5
    p.ext([(-W,-.35),(W,-.35),(W,1.0),(0,1.62),(-W,1.0)][::-1],-.02,.06,'cap',0,far=True)
    for s in(-1,1): p.ext([(.0,-.3),(D-.05,1.0),(.0,1.0)],s*W-.04,s*W+.04,'cap',0,axis='x',far=True) if False else p.ext([(0,-.35),(1.62,1.0),(0,1.0)],s*W-.03,s*W+.03,'cap',0,axis='x',far=True)
    p.box(-.46,.02,-.03,.46,.86,.05,'glass',0); 
    for x in(-.5,0,.5): p.box(x-.04,-.02,-.08,x+.04,.92,.05,'frame',.01,far=x!=0)
    for y in(-.04,.42,.88): p.box(-.54,y,-.08,.54,y+.06,.05,'frame',.01)
    p.box(-.64,-.12,-.16,.64,-.03,.05,'frame',.015,far=True)
    for s in(-1,1):
        p.box(s*W-.07,-.35,-.06,s*W+.07,1.0,.06,'frame',.012)
        A=math.atan2(.62,W); p.at(0,1.7,0,0,0,0); p.at(0,0,0,0 if s>0 else pi).at(0,0,0,0,0,-A); a,b=(-.22,2.35) if s>0 else (-2.35,.22); L=1.1
        p.box(0,-.06,a,L,0,b,'oak2',0,far=True)
        n=10
        for q in range(4):
            for i in range(n): p.at(L-q*.28+.01,.004,a+i*(b-a)/n,0,0,.06).box(-.3,0,.004,0,.03,(b-a)/n-.004,rf,0,skip='b',shade=p.r.choice((.78,.9,1,1.1))).end()
        f=a if s>0 else b; p.box(0,-.15,f-.025,L+.02,.04,f+.025,'frame',.012,far=True)
        p.end().end().end()
    p.tube([(0,1.72,-.26,.05),(0,1.72,2.2,.05)],7,rf); p.ball(0,1.86,-.24,.05,'gold',1); p.tube([(0,1.7,-.24,.018),(0,1.84,-.24,.018)],5,'gold')
    p.ext([(-.3,1.12),(.3,1.12),(0,1.4)][::-1],-.05,.0,'acc',.012)
dormer('dormer','roofplain')
def stack(name,k):
    p=Part(name); s='wallbrick' if k<2 else 'wallstone'; y=-1.6
    if k==0:
        for q in range(18):
            h=.155; a,b=(.42,.36); o=.0 if q<15 else .05*(q-14)
            for i in range(4):
                p.at(0,0,0,i*pi/2); w=(a if i%2==0 else b)+o; d=(b if i%2==0 else a)+o
                for j in range(3): L=2*w/3; x=-w+j*L; p.box(x+.004,y+.004,d-.1,x+L-.004,y+h-.004,d+p.r.uniform(0,.012),s,0,skip='kl',shade=p.r.uniform(.75,1.12))
                p.end()
            y+=h
        p.far.append(Part('_').box(-.42,-1.6,-.36,.42,1.2,.36,s,0).near[0]); PARTS.pop('_'); top=1.2
    elif k==1:
        p.box(-.42,-1.6,-.36,.42,.5,.36,s,.02,far=True); p.box(-.5,.42,-.44,.5,.54,.44,'stone2',.03,far=True)
        for x in(-.21,.21):   # a pair of twisted flues
            for q in range(9): p.at(x,.54+q*.1,0,q*.2).box(-.14,.0,-.14,.14,.104,.14,'brick2',.01,far=q%2==0,shade=p.r.uniform(.85,1.1)).end()
        top=1.44
    else:
        for q in range(9): h=.31; w=.46-.012*q; p.at(0,0,0,.03*(q%2)).box(-w,y,-w*.85,w,y+h-.01,w*.85,s,.04,far=q%2==0,shade=p.r.uniform(.85,1.1)).end(); y+=h
        top=1.2
    p.box(-.52,top,-.46,.52,top+.1,.46,'stone2',.025,far=True); p.box(-.46,top+.1,-.4,.46,top+.16,.4,'stone2',.02)
    for i,x in enumerate((-.24,.0,.24) if k!=1 else (-.21,.21)): p.at(x,top+.16,0).lathe([(.1,0),(.1,.04),(.078,.08),(.07,.3+.06*(i%2)),(.1,.34+.06*(i%2)),(.1,.38+.06*(i%2)),(.06,.38+.06*(i%2)),(.055,.2)],10,'clay',far=True).end()
for k in range(3): stack('chim%d'%k,k)
p=Part('vane'); p.tube([(0,0,0,.03),(0,1.1,0,.018)],6,'iron',far=True); p.ball(0,.3,0,.09,'gold',2)
for a in(0,1): p.at(0,.62,0,a*pi/2).box(-.32,-.012,-.012,.32,.012,.012,'iron',0).ball(-.34,0,0,.035,'gold',0).ball(.34,0,0,.035,'gold',0).end()
p.ext([(-.42,.95),(-.2,1.0),(-.1,1.12),(.02,1.14),(.12,1.3),(.2,1.28),(.26,1.2),(.2,1.14),(.16,1.0),(.02,.9),(-.18,.92),(-.4,.82)],-.012,.012,'copper',0,far=True)
p=Part('finial'); p.lathe([(.09,-.1),(.1,.0),(.05,.05),(.04,.16),(.1,.25),(.09,.33),(.03,.4),(.022,.7),(0,.78)],9,'copper',far=True)
p=Part('cupola')
p.box(-.55,-.5,-.55,.55,.25,.55,'wallwood',.02,far=True); p.box(-.62,.22,-.62,.62,.3,.62,'frame',.02,far=True)
for x in(-.48,.48):
    for z in(-.48,.48): p.box(x-.06,.3,z-.06,x+.06,1.05,z+.06,'frame',.012,far=True)
for k in range(4):
    p.at(0,0,0,k*pi/2)
    for i in range(7): p.at(0,.36+i*.095,.44,0,.6).box(-.42,0,0,.42,.09,.014,'acc',0).end()
    p.end()
p.box(-.4,.3,-.4,.4,1.05,.4,'dark',0,far=True); p.box(-.64,1.05,-.64,.64,1.14,.64,'frame',.02,far=True)
p.at(0,0,0,pi/4).lathe([(.95,1.14),(.62,1.4),(.36,1.75),(.12,2.15),(.05,2.25),(0,2.25)],4,'verd',far=True).end(); p.at(0,2.2,0).lathe([(.05,0),(.03,.1),(.08,.17),(.03,.24),(.015,.6),(0,.62)],8,'gold').end()
# ================================================================ out in the land
import mathutils
def crag(n,s,amp,fr): return amp*(mathutils.noise.fractal(n*fr+Vector((s*7.3,s*3.1,s)),.8,2.1,4))
def cliff(name,seed,H0,rad,levels,seg=22):
    """a stack of chalk: beds of different hardness, each cut back by the sea, a notch at the waterline and turf on the crown"""
    r=random.Random(seed); p=Part(name); p.ao=True
    for lod in(0,1):
        S=seg if not lod else 10; L=levels if not lod else 7; bm=bmesh.new(); R=[]
        for i in range(L+1):
            u=i/L; y=-2+u*(H0+2); bed=math.floor(u*8.99); hard=random.Random(seed*31+bed).uniform(-.16,.14); w=rad*(1.12-.5*u**1.5+hard*(.35+.65*u))
            if y<2.2: w*=1-.16*math.exp(-((y-1.0)/.7)**2)
            ring=[]
            for k in range(S):
                a=k/S*2*pi; d=Vector((math.cos(a),0,math.sin(a))); q=1+crag(Vector((d.x*1.4,u*2.2,d.z*1.4)),seed,.42,1.0)+(crag(Vector((d.x*3,u*7,d.z*3)),seed,.16,1.3) if not lod else 0)
                ring.append(bm.verts.new((d.x*w*q*(1.08),y+(crag(d*1.7,seed+3,.8,1) if i==L else 0),d.z*w*q*.86)))
            R.append(ring)
        for i in range(L):
            for k in range(S): bm.faces.new((R[i][k],R[i+1][k],R[i+1][(k+1)%S],R[i][(k+1)%S]))
        c=bm.verts.new((0,H0+.35,0)); top=R[-1]
        bm.normal_update()
        o=p.add(bm,'strata2',lambda v,n:((v.z if abs(n.x)>abs(n.z) else v.x),v.y),smooth=None,shade=1)
        if lod: p.near.pop(); p.far.append(o)
        # turf, hanging a little over the edge
        bm=bmesh.new(); E=[bm.verts.new((v[0],v[1],v[2])) for v in [(R2[0],R2[1],R2[2]) for R2 in topco]] if False else None
        P=o[0]; ring=[P[i] for i in range(len(P)) if abs(P[i].y-(H0))<1.0 and i>=0]
        rr=sorted({(round(q.x,3),round(q.y,3),round(q.z,3)) for q in P if q.y>H0-.75 and q.y>H0-(H0+2)/L*.6},key=lambda q:math.atan2(q[2],q[0]))
        bm.free(); bm=bmesh.new(); A=[bm.verts.new((q[0]*1.07,q[1]-.22,q[2]*1.07)) for q in rr]; B=[bm.verts.new((q[0]*1.04,q[1]+.16,q[2]*1.04)) for q in rr]; C=[bm.verts.new((q[0]*.5,q[1]*.5+(H0+.5)*.5,q[2]*.5)) for q in rr]; m=bm.verts.new((0,H0+.6,0)); n=len(rr)
        for i in range(n): j=(i+1)%n; bm.faces.new((A[i],B[i],B[j],A[j])); bm.faces.new((B[i],C[i],C[j],B[j])); bm.faces.new((C[i],m,C[j]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update(); o=p.add(bm,'grass',lambda v,n:(v.x,v.z),smooth=True)
        if lod: p.near.pop(); p.far.append(o)
        else:
            for q in rr[::1]:
                for t in range(3): p.at(q[0]*r.uniform(.75,1.05),q[1]+.12,q[2]*r.uniform(.75,1.05)).tuft(0,0,0,.35,2,'grass').end()
    return p
cliff('stack1',3,11.5,2.7,22); cliff('stack2',8,8.5,2.9,18); cliff('stack3',14,14.5,2.4,26)
import cars, home, realms, modern   # the cars, everything indoors, the great places, and the clean fronts, guns and loot
# what nothing in the game wears any more (the old timbered and cobbled fronts): still modelled above, not packed
for n in '''ad_parapet arch_brick arch_cap arch_stone brick_arch brick_base brick_base_arch brick_base_door brick_door brick_shop brick_solid0 brick_solid1 brick_solid2 brick_top brick_window canopy chim0 chim1 clap_arch clap_door clap_shop clap_solid clap_top clap_window cor_board cor_brick cor_stone cor_timber door_stone door_wood drain eyebrow fbox fbox2 finial hood_tile hopper ivy juliet levi niche oriel ped portico ridge_crest ridge_tiles rose shut_board shut_louvre shut_panel sign_anchor sign_boot sign_loaf stone_arch stone_base stone_base_arch stone_base_door stone_door stone_shop stone_solid0 stone_solid1 stone_top stone_window tim_arch tim_door tim_shop tim_solid0 tim_solid1 tim_solid2 tim_window trellis vane win_steel win_stone win_wood pharos rf_tiles rf_slate rf_tiles_eave rf_slate_eave shopname0 shopname1 shopname2 shopname3'''.split(): PARTS.pop(n); realms.COL.pop(n,None)
realms.finish()
export(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../public/kitefall/kit4.bin'))
