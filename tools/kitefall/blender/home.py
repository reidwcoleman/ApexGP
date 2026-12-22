"""What's inside Kitefall's houses: walls lined, floors laid, and everything people live among (part of kit.py's run).
Furniture stands with its back to a wall: back at -z, facing +z, middle at x 0. The tint a house gives it lands on the slots ht (wood), hc (cloth) and hp (paint)."""
from kitlib import *
slot('ht','wood',0xffffff,1); slot('hc','cloth',0xffffff,1); slot('hp','plain',0xffffff,1); slot('hpan','wood',0xefe6d3); slot('hdark','wood',0x5a3d2a); slot('hmid','wood',0x94663f); slot('hpale','wood',0xc99a66)
slot('hbr','plain',0xd99a4a,0,.4); slot('hir','plate',0x3b444b,0,.5); slot('hcr','cloth',0xf4ead2); slot('hwh','plain',0xf7f3ea); slot('hst','stone',0xd6cdbb); slot('hbk','brick',0xb9694f); slot('hsoot','plain',0x241f1d); slot('hfire','plain',0xff8a2a,0,0,1.8); slot('hlamp','plain',0xffd08a,0,0,1.1); slot('hscr','plain',0x7fd0e8,0,0,.7); slot('hmir','plain',0xa9c6d0,0,.9)
slot('hr','plain',0xd9573f); slot('hs','plain',0x2f8f8a); slot('hg','plain',0xe6b23e); slot('hn','plain',0x2f4f6c); slot('hv','plain',0x8c5a9a); slot('hgr','plain',0x6f9a3e); slot('hpk','plain',0xf0a8b4); slot('hblk','plain',0x22272b); slot('hlf','leaves',0x5f8f42,0,0,0,.03); slot('hlf2','leaves',0x86ad50,0,0,0,.03); slot('hbread','plain',0xc98a4a); slot('hwat','plain',0x4fb3c9,0,.2); slot('hbas','cloth',0xc9a46a); slot('hgreen','cloth',0x2f7a55); slot('hred','cloth',0xb8483a); slot('htile','plain',0xe9eeec); slot('hclay','plaster',0xc9704e)
Part.__bool__=lambda s: False   # (so 'a or b' in a list draws both)
H0=3.2; BK=['hr','hs','hg','hn','hv','hcr','hgr']
D={}   # what the game must know: width, depth, height
def F(n,w=0,d=0,h=0): p=Part(n); D[n]=(w,d,h); p.ao=n[:3]!='lin' and n[:2]!='fl' or n=='fern'; return p   # (a flat wall has no corners of its own to gather shade)
def legs(p,x,z,h,t=.06,s='hdark',taper=True):
    for a in(-x+t/2,x-t/2):
        for b in(-z+t/2,z-t/2): p.tube([(a,h,b,t*.62),(a,h*.45,b,t*.5),(a,0,b,t*(.34 if taper else .5))],6,s)
def knob(p,x,y,z,r=.018,s='hbr'): p.ball(x,y,z,r,s,1)
def jar(p,x,y,z,r,h,s,seg=8): p.at(x,y,z).lathe([(0,0),(r*.8,0),(r,h*.35),(r*.85,h*.7),(r*.5,h*.85),(r*.6,h),(0,h)],seg,s).end()
def bottle(p,x,y,z,h,s): p.at(x,y,z).lathe([(0,0),(.035,0),(.036,h*.55),(.014,h*.75),(.014,h),(0,h)],7,s).end()
def books(p,x0,x1,y,z,d,hm,r,lean=True):
    x=x0
    while x<x1-.03:
        w=r.uniform(.022,.055); h=hm*r.uniform(.68,.97); s=r.choice(BK)
        if x+w>x1: break
        if r.random()<.07 and x+.18<x1: jar(p,x+.08,y,z,.05,hm*.6,r.choice(['hs','hg','hcr'])); x+=.18; continue
        p.box(x,y,z-d/2,x+w,y+h,z+d/2*r.uniform(.7,1),s,.004,skip='kb'); p.box(x-.0005,y+h*.72,z+d/2*.5,x+w+.0005,y+h*.76,z+d/2+.001,'hbr',0,skip='kb') if r.random()<.35 else 0; x+=w+.003
def candle(p,x,y,z): p.at(x,y,z).lathe([(0,0),(.05,0),(.05,.012),(.015,.02),(.015,.14),(0,.14)],8,'hcr').end(); p.ball(x,y+.165,z,(.011,.026,.011),'hlamp',1)
def lampt(p,x,y,z,k=1): p.at(x,y,z,k=k).lathe([(0,0),(.08,0),(.075,.02),(.02,.04),(.035,.12),(.018,.2),(.012,.28)],10,'hs').lathe([(.14,.24),(.09,.42),(.085,.42),(.132,.24)],12,'hcr').ball(0,.32,0,.04,'hlamp',1).end()
def cushion(p,x,y,z,s,rx=-.3,rz=.1,k=.4): p.at(x,y,z,0,rx,rz).ball(0,0,0,(k*.5,k*.5,k*.18),s,2,f=lambda n:1+.22*min(abs(n.x),abs(n.y))*2).end()
def chair(p,x,z,a,s='ht'):
    p.at(x,0,z,a); legs(p,.2,.2,.44,.045,'hdark'); p.box(-.21,.42,-.21,.21,.46,.21,s,.012,far=True); p.box(-.18,.46,-.17,.18,.49,.18,'hc',.012)
    for e in(-1,1): p.tube([(e*.185,.44,-.19,.018),(e*.185,.92,-.25,.015)],6,'hdark')
    for y in(.62,.74,.86): p.box(-.18,y,-.245+(.86-y)*.09,.18,y+.055,-.222+(.86-y)*.09,s,.008)
    p.end()
def plant(p,x,y,z,r,n,h,s=('hlf','hlf2')):
    for i in range(n): a=p.r.uniform(0,2*pi); t=p.r.random(); p.leaf(x+math.cos(a)*r*.15,y+h*t*.5,z+math.sin(a)*r*.15,p.r.uniform(-1.1,1.1),r*p.r.uniform(.9,1.5),r*.42,s[i%2],tilt=p.r.uniform(-.1,1.0),yaw=a,shade=p.r.uniform(.8,1.15))
# ================================================================ walls. x -2..2, the lining's face at .172 from the wall's middle, looking +z
WX={k:[(a-2,b,c-2,d) for a,b,c,d in v] for k,v in {'solid':[(0,0,4,3.2)],'window':[(0,0,4,1),(0,2.25,4,3.2),(0,1,1.25,2.25),(2.75,1,4,2.25)],'door':[(0,0,1.3,3.2),(2.7,0,4,3.2),(1.3,2.45,2.7,3.2)],'arch':[(0,0,.45,3.2),(3.55,0,4,3.2),(.45,2.7,3.55,3.2)],'shop':[(0,0,4,.75),(0,2.4,4,3.2),(0,.75,.35,2.4),(3.65,.75,4,2.4)]}.items()}
HX={'solid':None,'window':(-.75,1,.75,2.25),'door':(-.7,0,.7,2.45),'arch':(-1.55,0,1.55,2.7),'shop':(-1.65,.75,1.65,2.4)}; ZL=.172
def quad(p,x0,y0,x1,y1,z,s,shade=1,far=False):
    if x1-x0<.004 or y1-y0<.004: return
    bm=bmesh.new(); bm.faces.new([bm.verts.new(q) for q in((x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z))]); bm.normal_update(); r=p.r.random; o=p.add(bm,s,lambda v,n:(v.x,v.y),shade=shade); o=(o[0],o[1],o[2],o[3],o[4],shade); p.near[-1]=o
    if far: p.far.append(o)
def rects(v,y0,y1,x0=-2,x1=2):
    for a,b,c,d in WX[v]:
        a,c=max(a,x0),min(c,x1); b,d=max(b,y0),min(d,y1)
        if c-a>.01 and d-b>.01: yield a,b,c,d
def rail(p,v,y0,y1,d,s,b=.01):
    for a,_,c,_ in rects(v,(y0+y1)/2-.001,(y0+y1)/2+.012): p.box(a,y0,ZL-.02,c,y1,ZL+d,s,b,skip='k')
def jambs(p,v,s):
    h=HX[v]
    if not h: return
    x0,y0,x1,y1=h; w=.1
    for a,c in((x0-w,x0),(x1,x1+w)): p.box(a,max(0,y0-.02),.1,c,y1+w,ZL+.028,s,.01,far=True)
    p.box(x0-w-.03,y1,.1,x1+w+.03,y1+w+.02,ZL+.04,s,.012,far=True)
    if y0>0: p.box(x0-w-.05,y0-.05,.08,x1+w+.05,y0,ZL+.09,s,.014,far=True)
for v in WX:
    p=F('linA_'+v)   # striped paper over painted panels
    for a,b,c,d in rects(v,.98,3.06):
        n=max(1,round((c-a)/.2)); 
        for i in range(n): quad(p,mix2(a,c,i/n) if False else a+(c-a)*i/n,b,a+(c-a)*(i+1)/n,d,ZL,'hp',1 if i%2 else .88)
    for a,b,c,d in rects(v,.1,.98): quad(p,a,b,c,d,ZL,'hpan',.96)
    for i in range(5):
        x0=-2+i*.8+.07; x1=x0+.66; h=HX[v]
        if h and h[1]<.9 and x1>h[0]-.12 and x0<h[2]+.12: continue
        for e in((x0,.2,x1,.235),(x0,.83,x1,.865),(x0,.2,x0+.035,.865),(x1-.035,.2,x1,.865)): p.box(e[0],e[1],ZL-.01,e[2],e[3],ZL+.016,'hpan',0,skip='k')
    rail(p,v,.93,1.0,.035,'hpan'); rail(p,v,0,.13,.03,'hpan'); rail(p,v,3.04,3.12,.05,'hpan'); rail(p,v,3.12,3.2,.09,'hpan'); jambs(p,v,'hpan')
    for a,b,c,d in rects(v,0,3.2): p.far.append(quad(p,a,b,c,d,ZL-.004,'hp',.95) or p.near.pop())
    p=F('linB_'+v)   # oak boards to the shoulder, plain paint above
    for a,b,c,d in rects(v,1.45,3.2): quad(p,a,b,c,d,ZL,'hp')
    n=20
    for i in range(n):
        x0=-2+i*.2; 
        for a,b,c,d in rects(v,.1,1.45,x0+.004,x0+.196): p.box(a,b,ZL-.02,c,d,ZL+.006+.004*(i%3),'hmid' if i%2 else 'hmid',.005,skip='kbt',shade=.9+.05*(i%4))
    rail(p,v,1.42,1.5,.045,'hdark',.014); rail(p,v,0,.14,.03,'hdark'); jambs(p,v,'hdark')
    for i in range(6): x=-1.8+i*.72; (HX[v] and HX[v][1]<1.6 and HX[v][3]>1.6 and HX[v][0]-.1<x<HX[v][2]+.1) or (knob(p,x,1.56,ZL+.03,.014),p.tube([(x,1.5,ZL+.02,.008),(x,1.56,ZL+.04,.008)],5,'hdark'))
    for a,b,c,d in rects(v,0,1.45): quad(p,a,b,c,d,ZL,'hmid',.95); p.far.append(p.near.pop())
    for a,b,c,d in rects(v,1.45,3.2): quad(p,a,b,c,d,ZL,'hp',1); p.far.append(p.near.pop())
    p=F('linC_'+v)   # glazed tiles
    for a,b,c,d in rects(v,0,3.2): quad(p,a,max(b,1.62),c,d,ZL,'hwh',.98)
    for a,b,c,d in rects(v,.0,1.62): quad(p,a,b,c,d,ZL-.004,'hst',.8)
    for j in range(8):
        for i in range(20):
            x0=-2+i*.2; y0=.02+j*.2
            for a,b,c,d in rects(v,y0+.006,y0+.194,x0+.006,x0+.194): quad(p,a,b,c,d,ZL+.004,'hp' if j in(6,) or (j==3 and i%2) or (i+j)%7==0 else 'htile',1-.05*((i*7+j*3)%3))
    rail(p,v,1.6,1.66,.03,'hp'); jambs(p,v,'hpan')
    for a,b,c,d in rects(v,0,3.2): quad(p,a,b,c,d,ZL,'htile',1); p.far.append(p.near.pop())
    p=F('linD_'+v)   # paint with a printed sprig, a picture rail
    for a,b,c,d in rects(v,.1,3.2): quad(p,a,b,c,min(d,2.62),ZL,'hp'); quad(p,a,max(b,2.62),c,d,ZL,'hwh',.97)
    for j in range(6):
        for i in range(10):
            x=-1.8+i*.4; y=.42+j*.38+(.19 if i%2 else 0); h=HX[v]
            if y>2.5 or (h and h[0]-.2<x<h[2]+.2 and h[1]-.2<y<h[3]+.2): continue
            for q in range(3): a=q*2.094+pi/2; bm=bmesh.new(); c0,s0=math.cos(a),math.sin(a); bm.faces.new([bm.verts.new((x+c0*u-s0*w,y+s0*u+c0*w,ZL+.003)) for u,w in((.008,0),(.032,-.014),(.062,0),(.032,.014))]); bm.normal_update(); p.add(bm,'hwh',lambda v,n:(v.x,v.y),shade=.9)
    rail(p,v,2.6,2.66,.035,'hdark'); rail(p,v,0,.15,.03,'hdark'); jambs(p,v,'hdark')
    for a,b,c,d in rects(v,0,3.2): quad(p,a,b,c,d,ZL,'hp',1); p.far.append(p.near.pop())
# floors: 4 x 4 about the middle
def top(p,pts,s,y=.012,shade=1,far=False):
    bm=bmesh.new(); bm.faces.new([bm.verts.new((x,y,z)) for x,z in pts]); bm.normal_update()
    if bm.faces[:][0].normal.y<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
    o=p.add(bm,s,lambda v,n:(v.x,v.z),shade=shade); o=(*o[:5],shade); p.near[-1]=o
    if far: p.near.pop(); p.far.append(o)
SQ4=[(-2,-2),(2,-2),(2,2),(-2,2)]
p=F('flT'); top(p,SQ4,'hst',.008,.75)
for i in range(8):
    for j in range(8): x,z=-2+i*.5,-2+j*.5; top(p,[(x+.008,z+.008),(x+.492,z+.008),(x+.492,z+.492),(x+.008,z+.492)],'hp' if (i+j)%2 else 'htile',.012,.94+.03*((i*3+j)%3))
top(p,SQ4,'htile',.012,.9,True)
p=F('flP'); top(p,SQ4,'hdark',.007,.8)
for i in range(-1,9):
    for j in range(-1,9):
        for q in(0,1):
            x,z=-2+i*.5+(j%2)*0,-2+j*.5; w=.125
            for k in range(4):
                pts=[(x+.5*0+k*w,z),(x+k*w+w-.004,z),(x+k*w+w-.004,z+.496),(x+k*w,z+.496)] if (i+j)%2==0 else [(x,z+k*w),(x+.496,z+k*w),(x+.496,z+k*w+w-.004),(x,z+k*w+w-.004)]
                if q==0 and min(a for a,_ in pts)>=-2.01 and max(a for a,_ in pts)<=2.01 and min(b for _,b in pts)>=-2.01 and max(b for _,b in pts)<=2.01: top(p,pts,'hmid' if (i+j)%2 else 'hpale',.012,.9+.05*((k*5+i+j*2)%4))
top(p,SQ4,'hmid',.012,1.05,True)
p=F('flC'); top(p,SQ4,'hc',.012,.95); top(p,SQ4,'hc',.012,.95,True)
for i in range(4):
    for j in range(4): x,z=-1.5+i,-1.5+j; top(p,[(x-.13,z),(x,z-.13),(x+.13,z),(x,z+.13)],'hcr',.015,.95); top(p,[(x-.06,z),(x,z-.06),(x+.06,z),(x,z+.06)],'hc',.018,.8)
# at the windows
p=F('curt')
p.tube([(-1.15,2.42,.29,.018),(1.15,2.42,.29,.018)],8,'hbr'); knob(p,-1.18,2.42,.29,.04); knob(p,1.18,2.42,.29,.04)
def drape(s):
    rows=[]; bm=bmesh.new()
    for j in range(9):
        t=j/8; y=2.4-t*2.1; tie=math.exp(-((t-.62)/.2)**2); w=.42*(1-.5*tie); x0=.72+.0*t+.26*tie*.6; rows.append([bm.verts.new((s*(x0+w*i/12),y,.29+.045*math.sin(i*pi*.98)*(1-.4*tie)+.02*tie)) for i in range(13)])
    for a,b in zip(rows,rows[1:]):
        for i in range(12): bm.faces.new((a[i],a[i+1],b[i+1],b[i]))
    bm.normal_update()
    if sum(f.normal.z for f in bm.faces)<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
    b2=bm.copy(); bmesh.ops.reverse_faces(b2,faces=b2.faces); b2.normal_update(); p.add(bm,'hc',lambda v,n:(v.x,v.y),smooth=True); p.far.append(p.near[-1]); p.add(b2,'hc',lambda v,n:(v.x,v.y),smooth=True,shade=.8); p.tube([(s*.98,1.1,.36,.016),(s*1.12,1.12,.36,.016),(s*1.2,1.16,.2,.014)],6,'hbr')
drape(1); drape(-1)
for i in range(9): p.at(-.96+i*.24,2.42,.29,0,0,pi/2).lathe([(.024,-.01),(.03,-.01),(.03,.01),(.024,.01)],8,'hbr').end()
# ================================================================ to sit on
p=F('sofa',2.1,.92,.86); p.box(-.98,.12,-.4,.98,.34,.4,'hc',.03,far=True,shade=.85); p.box(-.98,.3,-.42,.98,.86,-.2,'hc',.07,far=True)
for s in(-1,1):
    p.box(s*.8,.12,-.42,s*1.03,.6,.42,'hc',.05,far=True); p.at(s*.915,.6,-.42,0,pi/2).lathe([(0,0),(.12,0),(.13,.02),(.13,.82),(.12,.84),(0,.84)],12,'hc').end(); p.box(s*.41-.385,.34,-.2,s*.41+.385,.5,.42,'hc',.05,shade=1.06); p.box(s*.41-.375,.46,-.27,s*.41+.375,.84,-.1,'hc',.06,shade=1.04)
cushion(p,-.6,.66,.02,'hg'); cushion(p,.62,.65,.02,'hs',rz=-.2); cushion(p,.36,.63,.06,'hcr',rz=.3,k=.34)
for x in(-.9,.9):
    for z in(-.34,.34): p.tube([(x,.13,z,.035),(x,0,z,.022)],7,'hdark')
p.at(-.92,.735,.05).ext([(-.1,-.3),(.14,-.3),(.14,.3),(-.1,.3)],0,.02,'hred',0,axis='y').end(); p.box(-1.06,.42,-.25,-1.035,.74,.35,'hred',.004); [p.box(-1.055,.38,-.22+i*.08,-1.04,.42,-.2+i*.08,'hcr',0) for i in range(7)]
p=F('armch',.92,.9,1.0); p.box(-.36,.14,-.34,.36,.36,.38,'hc',.03,far=True,shade=.86); p.at(0,.32,-.26,0,-.14).box(-.38,0,-.1,.38,.72,.08,'hc',.07,far=True).end(); p.box(-.3,.36,-.2,.3,.5,.4,'hc',.05,shade=1.06)
for s in(-1,1): p.box(s*.3,.14,-.34,s*.45,.6,.38,'hc',.05,far=True); p.ext([(-.3,.6),(-.36,.95),(-.2,.98),(-.02,.62)],s*.3,s*.42,'hc',.03,axis='x'); [p.tube([(s*.34,.15,z,.032),(s*.36,0,z,.02)],7,'hdark') for z in(-.28,.32)]
for i in range(6): knob(p,-.24+i%3*.24,.62+i//3*.17,-.185+.02*(i//3)*-1,.014)
cushion(p,.02,.62,-.02,'hcr',k=.36); p.box(-.47,.6,-.1,-.29,.612,.2,'hcr',.004)
p=F('bench',1.7,.5,.5); legs(p,.8,.2,.42,.07); p.box(-.84,.42,-.22,.84,.47,.22,'ht',.012,far=True); p.box(-.8,.47,-.2,.8,.53,.2,'hc',.03); cushion(p,-.6,.64,-.06,'hg',k=.32); p.box(-.75,.16,-.02,.75,.2,.02,'hdark',.008)
p=F('stoolb',.4,.4,.7); [p.tube([(math.cos(a)*.17,0,math.sin(a)*.17,.016),(math.cos(a)*.1,.66,math.sin(a)*.1,.018)],6,'hdark') for a in(.78,2.36,3.93,5.5)]; p.lathe([(.12,.24),(.145,.24),(.145,.265),(.12,.265),(.12,.24)],14,'hbr'); p.lathe([(0,.66),(.18,.66),(.19,.69),(.17,.73),(0,.74)],14,'hc',far=True)
# ================================================================ tables, laid
p=F('table6',2.0,1.9,.78); p.box(-.86,.7,-.42,.86,.77,.42,'ht',.016,far=True); p.box(-.76,.6,-.34,.76,.7,.34,'hdark',.008)
for x in(-.62,.62): p.lathe([(0,0)],3,'hdark') if False else p.at(x,0,0).lathe([(.2,0),(.2,.04),(.07,.1),(.09,.3),(.055,.45),(.1,.62)],10,'hdark').end()
p.box(-.2,.772,-.43,.2,.779,.43,'hc',.002); p.box(-.18,.779,-.41,.18,.782,.41,'hcr',0)
for x,z,a in((-.5,-.62,0),(.5,-.62,0),(-.5,.62,pi),(.5,.62,pi)): chair(p,x,z,a)
for x,z in((-.55,-.25),(.55,-.25),(-.55,.25),(.55,.25)): p.at(x,.772,z).lathe([(0,0),(.07,0),(.13,.018),(.125,.024),(.06,.008),(0,.008)],14,'hwh').end(); p.box(x+.15,.772,z-.07,x+.165,.778,z+.07,'hmir',0); p.box(x-.17,.772,z-.07,x-.15,.778,z+.07,'hmir',0); p.at(x+.17,.772,z-.12).lathe([(0,0),(.03,0),(.006,.012),(.006,.07),(.03,.1),(.034,.15),(.03,.15)],8,'hmir').end()
candle(p,-.08,.782,0); candle(p,.08,.782,.12); p.at(0,.782,-.18).lathe([(0,0),(.1,0),(.16,.08),(.15,.08),(0,.02)],14,'hs').end(); [p.ball(x,.86,z-.18,.045,s,1) for x,z,s in((-.05,.02,'hr'),(.05,.03,'hg'),(0,-.05,'hgr'),(.01,.03,'hr'))]; p.ball(.0,.84,.27,(.13,.06,.08),'hbread',2)
p=F('coffee',1.15,.62,.44); p.box(-.54,.36,-.28,.54,.41,.28,'ht',.016,far=True); legs(p,.5,.24,.37,.055); p.box(-.46,.14,-.2,.46,.165,.2,'hmid',.006); books(p,-.4,.05,.165,0,.26,.16,p.r); p.at(.28,.41,0).lathe([(0,0),(.1,0),(.15,.05),(.14,.05),(0,.012)],12,'hs').end(); [p.ball(.28+x,.46,z,.04,s,1) for x,z,s in((-.04,.03,'hg'),(.05,.0,'hr'),(0,-.05,'hg'))]
p.at(-.2,.41,.04,.3).box(-.13,0,-.09,.13,.025,.09,'hn',.004).box(-.115,.025,-.08,.12,.045,.085,'hr',.004).end(); p.at(-.42,.41,-.1).lathe([(0,0),(.035,0),(.045,.07),(.04,.07),(0,.02)],10,'hwh').end()
p=F('sideb',1.75,.52,.95); p.box(-.84,.14,-.23,.84,.84,.23,'ht',.014,far=True); p.box(-.88,.84,-.25,.88,.89,.26,'hdark',.014,far=True); legs(p,.8,.2,.15,.07)
for x in(-.82,-.27,.28): p.box(x,.6,.23,x+.54,.8,.25,'hpale',.01); knob(p,x+.27,.7,.262); p.box(x,.19,.23,x+.54,.56,.25,'hpale',.01); p.box(x+.06,.25,.25,x+.48,.5,.258,'ht',.006); knob(p,x+.47,.4,.265)
lampt(p,-.62,.89,0); p.at(.05,.89,.02).lathe([(0,0),(.09,0),(.02,.03),(.02,.1),(.17,.15),(.165,.16),(0,.12)],14,'hbr').end(); [p.ball(.05+x,1.08+y,z,.045,s,1) for x,y,z,s in((-.06,0,.04,'hr'),(.06,0,.03,'hg'),(0,.02,-.05,'hgr'),(0,.06,.01,'hr'))]; bottle(p,.5,.89,0,.3,'hgr'); bottle(p,.6,.89,-.06,.26,'hr'); jar(p,.72,.89,.03,.06,.2,'hs')
# ================================================================ the hearth and the wall it stands on
p=F('hearth2',2.1,.6,H0-.06)
for s in(-1,1): 
    p.box(s*.58,0,-.28,s*.92,1.12,.18,'hst',.02,far=True); p.box(s*.62,.1,.18,s*.88,1.0,.21,'hst',.012); p.box(s*.54,0,-.28,s*.96,.12,.24,'hst',.02)
    for j in range(5): p.box(s*.47,.02+j*.21,-.2,s*.58,.21+j*.21,.12,'hbk',.01)
p.box(-.98,1.12,-.28,.98,1.3,.24,'hst',.02,far=True); p.box(-1.05,1.3,-.28,1.05,1.37,.32,'hdark',.016,far=True); p.box(-.78,1.37,-.28,.78,H0-.06,.06,'hp',.01,far=True); p.box(-.84,H0-.22,-.28,.84,H0-.06,.12,'hpan',.02); p.box(-.5,0,-.28,.5,1.12,-.2,'hsoot',0,far=True); p.box(-1.0,0,.1,1.0,.05,.62,'hst',.015); p.ball(0,1.21,.24,(.16,.06,.03),'hst',1)
for i in range(4): p.at(-.25+i*.02,.1+(i//2)*.1,-.08+(i%2)*.14,.14*i-.2,0,-pi/2).lathe([(0,0),(.052,0),(.052,.56),(0,.56)],8,'bark' if 'bark' in SI else 'hdark').end()
for i in range(8): x=-.26+i*.074; h=.2+((i*5)%4)*.075; p.tube([(x,.14,0,.05),(x+.02,.14+h*.5,.01,.042),(x-.01,.14+h,.02,.004)],5,'hfire',far=i%3==0)
for x in(-.32,.32): p.tube([(x,.04,.24,.012),(x,.34,.24,.012)],6,'hbr'); knob(p,x,.36,.24,.026)
p.box(-.42,.06,.36,.42,.09,.38,'hbr',.004); [p.tube([(-.4+i*.1,.09,.37,.006),(-.4+i*.1,.42+.1*math.sin(i*pi/8),.37,.006)],4,'hir') for i in range(9)]
p.box(-.44,1.6,.06,.44,2.5,.1,'hbr',.02,far=True); p.box(-.37,1.67,.09,.37,2.43,.108,'hmir',0); candle(p,-.85,1.37,.1); candle(p,-.72,1.37,.15); candle(p,.86,1.37,.1); jar(p,.62,1.37,.1,.07,.2,'hs'); p.box(-.12,1.37,.12,.12,1.58,.2,'hdark',.02); p.at(0,1.48,.2,0,pi/2).lathe([(0,0),(.07,0),(.07,.01),(0,.012)],14,'hcr').end()
p.at(.78,0,.38).lathe([(.13,0),(.16,.3),(.15,.3),(.12,.02),(0,.02)],12,'hbas').end(); [p.at(.72+i*.06,.1,.36+(i%2)*.06,0,.1*i,.1*(i-1)).lathe([(0,0),(.035,0),(.035,.42),(0,.42)],7,'hdark').end() for i in range(3)]
# ================================================================ books, music, pictures that move
p=F('bookc',1.72,.42,2.42)
for x in(-.84,-.02,.8): p.box(x,0,-.2,x+.04,2.32,.17,'ht',.008,far=x!=-.02)
p.box(-.84,.06,-.2,.84,2.3,-.18,'hdark',0,far=True); p.box(-.9,2.32,-.21,.9,2.42,.21,'ht',.02,far=True); p.box(-.86,0,-.2,.86,.1,.19,'ht',.012)
for j,y in enumerate((.1,.62,1.0,1.36,1.7,2.02)):
    p.box(-.82,y,-.19,.82,y+.03,.16,'ht',.005); h=((.62,1.0,1.36,1.7,2.02,2.32)[j]-y-.06)
    for a,b in((-.79,-.03),(.03,.79)): books(p,a,b,y+.03,-.02,.24,h,p.r)
for y in(.12,1.02,1.74): quad(p,-.79,y,.79,y+.25,-.03,'hr',.8); p.far.append(p.near.pop())
for y in(.66,1.4,2.06): quad(p,-.79,y,.79,y+.22,-.03,'hs',.8); p.far.append(p.near.pop())
p.tube([(.38,0,.44,.018),(.30,2.2,.22,.018)],6,'hmid'); p.tube([(.72,0,.44,.018),(.64,2.2,.22,.018)],6,'hmid'); [p.tube([(.375-.01*i,.25+i*.27,.415-.027*i,.014),(.715-.01*i,.25+i*.27,.415-.027*i,.014)],5,'hmid') for i in range(7)]
p=F('piano',1.55,1.15,1.25); z0=-.24; p.at(0,0,z0); p.box(-.74,.1,-.28,.74,1.18,.0,'ht',.014,far=True); p.box(-.78,1.18,-.3,.78,1.23,.03,'hdark',.012,far=True); p.box(-.74,.6,0,.74,.68,.32,'ht',.012,far=True); p.box(-.7,.68,.1,.7,.7,.3,'hwh',.003)
for i in range(29): p.box(-.7+i*.0483,.7,.13,-.7+i*.0483+.002,.7015,.3,'hblk',0) if i%2 else 0
for i in range(20): p.box(-.68+i*.069+(.0 if i%7 not in(2,6) else .02),.7,.1,-.66+i*.069+(.0 if i%7 not in(2,6) else .02),.716,.22,'hblk',0)
for s in(-1,1): p.box(s*.74,.1,-.02,s*.66,.62,.3,'ht',.012); p.tube([(s*.6,.98,.06,.012),(s*.6,1.02,.12,.012)],6,'hbr'); candle(p,s*.6,1.03,.13)
p.at(0,.86,.02,0,-.2).box(-.3,0,0,.3,.26,.012,'hcr',.002).end(); [p.box(-.24+(i%2)*.27,.9+(i//2)*.05,.018,-.03+(i%2)*.27,.905+(i//2)*.05,.022,'hblk',0) for i in range(8)]; [p.box(x,.03,.0,x+.05,.05,.12,'hbr',.006) for x in(-.08,.03)]; jar(p,.4,1.23,-.14,.06,.2,'hs'); p.end(); p.at(0,0,.36); legs(p,.3,.15,.42,.05); p.box(-.33,.42,-.17,.33,.5,.17,'hc',.03,far=True); p.end()
p=F('gramo',.62,.55,1.5); p.box(-.28,.1,-.24,.28,.78,.24,'ht',.014,far=True); p.box(-.31,.78,-.26,.31,.83,.26,'hdark',.012,far=True); legs(p,.27,.22,.11,.05); p.at(0,.83,.02).lathe([(0,0),(.18,0),(.18,.02),(0,.022)],18,'hblk').lathe([(0,.022),(.06,.022),(0,.026)],10,'hr').end(); [p.box(-.22+i*.075,.2,.24,-.19+i*.075,.68,.252,'hdark',.003) for i in range(7)]
p.tube([(.16,.84,-.16,.016),(.16,1.02,-.18,.022),(.08,1.12,-.14,.03),(.0,1.16,-.04,.045)],8,'hbr'); p.at(0,1.16,-.05,0,1.15).lathe([(.045,0),(.07,.12),(.12,.24),(.21,.34),(.3,.38),(.29,.385),(.2,.35),(.11,.25),(.05,.1)],16,'hbr',far=True).end()
p=F('telly',1.3,.5,1.25); p.box(-.62,.1,-.22,.62,.46,.22,'ht',.014,far=True); legs(p,.58,.18,.11,.05); [p.box(x,.15,.22,x+.38,.42,.235,'hpale',.008) for x in(-.6,-.19,.22)]; p.box(-.42,.48,-.18,.42,1.12,.12,'hdark',.04,far=True); p.box(-.36,.54,.115,.22,1.05,.135,'hscr',.02,far=True); [knob(p,.32,.92-i*.13,.13,.028) for i in range(3)]; [p.box(.26,.56+i*.025,.118,.38,.568+i*.025,.126,'hblk',0) for i in range(4)]; [p.tube([(0,1.12,-.05,.007),(s*.22,1.42,-.08,.005)],4,'hmir') for s in(-1,1)]; p.box(-.3,.6,.137,.0,.8,.139,'hgr',0); p.ball(.08,.92,.135,(.05,.05,.004),'hg',1)
# ================================================================ corners and odd spots
p=F('lampf',.42,.42,1.7); p.lathe([(0,0),(.17,0),(.17,.03),(.03,.06),(.016,.12),(.016,1.36)],14,'hbr'); p.lathe([(.24,1.24),(.14,1.6),(.13,1.6),(.23,1.24)],16,'hcr',far=True); p.ball(0,1.4,0,.06,'hlamp',1); p.tube([(.08,1.36,0,.004),(.08,1.12,0,.004)],4,'hbr'); knob(p,.08,1.11,0,.012); p.box(-.012,0,-.012,.012,1.3,.012,'hbr',0,far=True)
p=F('plantb',.62,.62,1.5); p.lathe([(0,0),(.19,0),(.25,.36),(.27,.36),(.27,.42),(.23,.42),(.22,.38),(0,.38)],14,'hclay',far=True)
for i in range(16): a=i*2.4; L=p.r.uniform(.45,.95); r=p.r.uniform(.12,.36); p.tube([(0,.38,0,.012),(math.cos(a)*r*.5,.38+L*.6,math.sin(a)*r*.5,.009),(math.cos(a)*r,.38+L,math.sin(a)*r,.006)],4,'hlf'); p.leaf(math.cos(a)*r,.34+L,math.sin(a)*r,p.r.uniform(-.8,.8),.36,.2,'hlf' if i%2 else 'hlf2',tilt=-.7,yaw=a+pi/2 if False else -a+pi/2); p.near[-1:] and i%4==0 and p.far.append(p.near[-1])
p.ball(0,.95,0,(.32,.4,.32),'hlf',1); p.far.append(p.near.pop())
p=F('fern',0,0,0); [p.tube([(math.cos(a)*.16,2.35,math.sin(a)*.16,.005),(0,3.1,0,.005)],3,'hbas') for a in(0,2.1,4.2)]; p.at(0,2.2,0).lathe([(0,0),(.1,.0),(.17,.15),(.16,.16),(0,.13)],12,'hbas').end(); plant(p,0,2.3,0,.3,30,.12); [p.leaf(math.cos(a)*.16,2.3,math.sin(a)*.16,pi+p.r.uniform(-.3,.3),.42,.1,'hlf2',tilt=0,yaw=-a+pi/2) for a in(i*.62 for i in range(10))]
p=F('aqua',1.25,.46,1.2); p.box(-.58,0,-.2,.58,.62,.2,'ht',.014,far=True); [p.box(x,.06,.2,x+.54,.56,.215,'hpale',.008) for x in(-.56,.02)]; p.box(-.6,.62,-.22,.6,.66,.22,'hblk',.006); p.box(-.57,.66,-.19,.57,1.1,.19,'hwat',.004,far=True); p.box(-.6,1.1,-.22,.6,1.17,.22,'hblk',.008); [p.box(x-.012,.66,z-.012,x+.012,1.1,z+.012,'hblk',0) for x in(-.575,.575) for z in(-.195,.195)]
for x,y,s in((-.3,.9,'hg'),(-.05,.8,'hr'),(.22,.98,'hg'),(.38,.82,'hcr')): p.ball(x,y,.195,(.055,.035,.012),s,1); p.ext([(x-.09,y-.03),(x-.045,y),(x-.09,y+.03)],.19,.205,s,0)
for i in range(7): x=-.48+i*.16; p.tube([(x,.67,.193,.012),(x+.02,.78,.196,.01),(x-.01,.86+.03*(i%3),.194,.004)],4,'hgr')
p.box(-.56,.665,.185,.56,.7,.2,'hg',.004)
p=F('globe',.62,.62,1.15); [p.tube([(math.cos(a)*.26,0,math.sin(a)*.26,.02),(math.cos(a)*.06,.5,math.sin(a)*.06,.024)],6,'hdark') for a in(.5,2.6,4.7)]; p.lathe([(.27,.5),(.32,.5),(.32,.54),(.27,.54),(.27,.5)],20,'ht'); p.ball(0,.72,0,.26,'hs',2,far=True); [p.ball(math.cos(a)*c*.262,.72+q*.262,math.sin(a)*c*.262,(.1*k,.08*k,.1*k),'hgr',1,f=lambda n:1) for a,q,k in((.5,.3,.9),(1.6,-.2,1.1),(2.9,.35,.8),(4.2,.0,1.1),(5.4,-.35,.7)) for c in(math.sqrt(1-q*q)*.86,)]; p.at(0,.72,0,.4,0,.4).lathe([(.285,-.01),(.3,-.01),(.3,.01),(.285,.01),(.285,-.01)],22,'hbr').end()
p=F('scope',.8,.8,1.5); [p.tube([(math.cos(a)*.34,0,math.sin(a)*.34,.016),(0,1.0,0,.024)],6,'hdark') for a in(.52,2.62,4.71)]; p.at(0,1.08,0,.3,-.55+pi/2).lathe([(0,-.5),(.03,-.5),(.03,-.36),(.042,-.36),(.042,.05),(.055,.05),(.055,.5),(.066,.5),(.066,.58),(.05,.58),(0,.56)],12,'hbr',far=True).end(); p.ball(0,1.03,0,.045,'hbr',1)
p=F('trunk',1.0,.52,.55); p.box(-.48,0,-.24,.48,.34,.24,'ht',.014,far=True); p.at(-.48,.34,0,0,0,-pi/2).lathe([(.24,0),(.24,.96)],8,'ht',arc=pi,far=True).end(); [p.box(x-.03,0,-.25,x+.03,.35,.25,'hbr',.004) for x in(-.36,.36)]; p.box(-.06,.24,.24,.06,.4,.262,'hbr',.008); p.box(-.49,.31,-.25,.49,.35,.25,'hdark',.006)
p=F('screenf',1.5,.4,1.7)
for i in range(3): p.at(-.48+i*.48,0,0,(.35 if i%2 else -.35)).box(-.25,.06,-.015,.25,1.66,.015,'hc',.004,far=True).box(-.26,.04,-.022,-.225,1.7,.022,'hdark',.006).box(.225,.04,-.022,.26,1.7,.022,'hdark',.006).box(-.25,1.64,-.022,.25,1.69,.022,'hdark',.006).box(-.25,.04,-.022,.25,.09,.022,'hdark',.006); [p.at(0,.35+j*.3,.018).ext([(-.1,0),(0,-.1),(.1,0),(0,.1)],0,.003,'hcr',0).end() for j in range(5)]; p.end()
p=F('catb',.6,.5,.2); p.lathe([(0,.02),(.2,.02),(.27,.14),(.29,.14),(.25,0),(0,0)],14,'hbas',far=True); p.ball(0,.13,0,(.19,.09,.15),'hg',2); p.ball(.14,.17,.07,(.075,.065,.07),'hg',2); [p.ext([(.11+e*.06,.21),(.15+e*.06,.21),(.13+e*.06,.27)],.05,.07,'hg',0) for e in(0,1)]; p.tube([(-.15,.12,.06,.03),(-.05,.14,.16,.028),(.08,.13,.15,.018)],6,'hg'); [p.ball(-.06+i*.06,.2,0,(.018,.018,.1),'hbread',1) for i in range(3)]
p=F('umbr',.3,.3,.7); p.lathe([(0,0),(.12,0),(.13,.5),(.12,.5),(.11,.02),(0,.02)],12,'hs',far=True); [p.at(0,.05,0,a,.16).tube([(0,0,0,.006),(0,.3,0,.034),(0,.72,0,.012),(0,.86,0,.012)],7,s).end() for a,s in((0,'hr'),(2.2,'hn'),(4.3,'hg'))]
p=F('pile',.5,.4,.3); [p.at(0,.0+i*.045,0,p.r.uniform(-.4,.4)).box(-.14,0,-.1,.14,.042,.1,BK[i%7],.004,far=i==0).box(-.13,.006,-.09,.145,.036,.104,'hcr',0).end() for i in range(5)]; p.at(.25,0,.05,.5).box(-.12,0,-.09,.12,.04,.09,'hr',.004).end()
p=F('boots',.4,.3,.3); [p.at(x,0,0,a).ball(0,.05,.05,(.05,.05,.12),'hdark',1).tube([(0,.03,-.03,.045),(0,.26,-.04,.055)],8,'hdark').end() for x,a in((-.1,.1),(.05,-.2))]; p.at(.17,.02,0,.6).ball(0,.03,.02,(.04,.04,.1),'hr',1).end()
# ================================================================ kitchen
def cup(p,x,w,s='ht'): p.box(x+.02,.15,.27,x+w-.02,.82,.29,s,.01); p.box(x+.08,.24,.288,x+w-.08,.73,.296,'hpale',.006); p.tube([(x+w-.07,.5,.3,.008),(x+w-.07,.62,.3,.008)],5,'hbr')
p=F('sinku',1.86,.66,1.3); p.box(-.9,.08,-.32,.9,.86,.27,'ht',.01,far=True,shade=.92); [cup(p,x,.6) for x in(-.9,-.3,.3)]; p.box(-.93,.86,-.33,-.36,.93,.33,'hst',.012,far=True); p.box(.36,.86,-.33,.93,.93,.33,'hst',.012,far=True); p.box(-.36,.86,-.33,.36,.93,-.24,'hst',.008); p.box(-.38,.66,.2,.38,.95,.35,'hwh',.03,far=True); p.box(-.38,.66,-.24,-.32,.95,.2,'hwh',.01); p.box(.32,.66,-.24,.38,.95,.2,'hwh',.01); p.box(-.32,.68,-.24,.32,.72,.2,'hwat',0)
p.tube([(0,.93,-.27,.018),(0,1.22,-.27,.016),(0,1.27,-.2,.015),(0,1.24,-.08,.014),(0,1.19,-.08,.014)],8,'hbr'); [p.tube([(x,.93,-.27,.014),(x,1.0,-.27,.014)],6,'hbr') or knob(p,x,1.01,-.27,.026) for x in(-.13,.13)]; [p.at(.55+i*.06,.96,-.02,0,.0,.15).lathe([(0,0)],3,'hwh') and p.end() for i in range(0)]
[p.at(.5+i*.055,1.06,0,pi/2,0,0).at(0,0,0,0,pi/2-.2).lathe([(0,0),(.115,.006),(.115,.012),(0,.01)],14,'hwh' if i%2 else 'hs').end().end() for i in range(5)]; p.box(.45,.93,-.12,.82,.96,.12,'hmid',.005); p.at(-.62,.93,.0).lathe([(0,0),(.09,0),(.13,.08),(.12,.08),(0,.015)],12,'hs').end(); jar(p,-.8,.93,-.15,.06,.2,'hg'); p.box(-.58,.6,.3,-.34,.84,.312,'hred',.004)
p=F('fridge',.8,.72,1.85); p.box(-.37,.1,-.34,.37,1.8,.26,'hp',.07,far=True); p.box(-.36,.12,.26,.36,1.22,.34,'hp',.05,far=True); p.box(-.36,1.26,.26,.36,1.78,.34,'hp',.05,far=True); [p.box(.24,y,.34,.28,y+.24,.385,'hmir',.012) for y in(.9,1.32)]; p.box(-.18,1.6,.34,.1,1.66,.35,'hbr',.004); [p.tube([(x,.1,z,.03),(x,0,z,.02)],6,'hmir') for x in(-.3,.3) for z in(-.28,.2)]; p.box(-.2,.72,.341,-.04,.9,.346,'hcr',0); p.box(.0,.6,.341,.13,.74,.346,'hg',0); knob(p,-.12,.9,.35,.014,'hr'); p.at(0,1.8,-.05).lathe([(.13,0),(.17,.16),(.16,.16),(0,.02)],12,'hbas').end()
p=F('cupw',0,0,0)
for x in(-.82,.02): p.box(x,1.55,0,x+.8,2.25,.3,'ht',.01,far=True); [p.box(x+.03+e*.375,1.59,.3,x+.395+e*.375,2.21,.318,'hpale',.01) or knob(p,x+(.36 if e==0 else .44),1.68,.33,.014) for e in(0,1)]
p.box(-.86,2.25,0,.86,2.31,.34,'hdark',.014); p.box(-.8,1.5,.02,.8,1.53,.06,'hbr',.004); [p.tube([(x,1.5,.04,.005),(x,1.42,.05,.005),(x,1.34,.05,.012)],4,'hir') or p.at(x,1.27,.05,0,pi/2).lathe([(0,-.015),(.05,-.01),(.055,.01),(0,.012)],8,'copper' if 'copper' in SI else 'hbr').end() for x in(-.7,-.55,-.38,.3,.46)]; jar(p,-.6,2.31,.14,.07,.18,'hs'); jar(p,.4,2.31,.14,.08,.22,'hr'); p.at(.7,2.31,.15).lathe([(.1,0),(.13,.12),(.12,.12),(0,.01)],10,'hbas').end()
p=F('isle',1.75,.9,.95); p.box(-.78,.08,-.36,.78,.86,.36,'ht',.012,far=True); p.box(-.87,.86,-.45,.87,.94,.45,'hpale',.016,far=True); p.box(-.74,0,-.32,.74,.08,.32,'hdark',0)
for s in(-1,1): [p.box(x,.16,s*.36,x+.48,.8,s*.378,'hpale',.008) or knob(p,x+.42,.6,s*.385) for x in(-.75,-.24,.27)]
p.box(-.7,.94,-.2,-.2,.97,.2,'hmid',.008); p.ball(-.5,1.03,0,(.17,.08,.1),'hbread',2); p.box(-.32,.97,-.1,-.29,.99,.16,'hmir',0); p.at(.1,.94,.1).lathe([(0,0),(.09,0),(.16,.1),(.15,.1),(0,.02)],14,'hcr').end(); p.ball(.1,1.02,.1,(.13,.05,.13),'hwh',1); p.at(.36,.96,-.16,.4,0,pi/2).lathe([(0,-.22),(.015,-.2),(.016,-.13),(.035,-.12),(.035,.12),(.016,.13),(.015,.2),(0,.22)],10,'hmid').end(); [p.ball(.55+(i%3)*.09,.985,.08+(i//3)*.1,.045,s,1) for i,s in enumerate(('hr','hr','hgr','hg','hr'))]; jar(p,.72,.94,-.25,.07,.22,'hs')
p=F('rackp',0,0,0); p.at(0,2.35,0); p.box(-.6,0,-.25,.6,.03,-.22,'hir',.004); p.box(-.6,0,.22,.6,.03,.25,'hir',.004); p.box(-.6,0,-.25,-.57,.03,.25,'hir',.004); p.box(.57,0,-.25,.6,.03,.25,'hir',.004); [p.tube([(x,.03,z,.006),(x*.8,.82,z*.6,.006)],4,'hir') for x in(-.58,.58) for z in(-.23,.23)]
for i,(x,z,r,s) in enumerate(((-.48,.23,.13,'hbr'),(-.15,.23,.1,'hir'),(.18,.23,.14,'hbr'),(.48,.23,.09,'hir'),(-.35,-.23,.11,'hir'),(.0,-.23,.13,'hbr'),(.36,-.23,.12,'hbr'))): p.tube([(x,.01,z,.006),(x,-.16,z,.007)],4,s); p.at(x,-.16-r,z,0,pi/2-.15).lathe([(0,-.02),(r*.85,-.02),(r,.03),(r*.95,.03),(r*.8,-.01),(0,-.01)],12,s).end()
p.end()
p=F('larder',1.7,.46,2.1); [p.box(x,0,-.2,x+.05,2.05,.2,'ht',.01,far=True) for x in(-.83,.78)]; p.box(-.8,0,-.2,.8,2.05,-.18,'hdark',0,far=True); p.box(-.86,2.05,-.22,.86,2.1,.22,'ht',.01)
for j,y in enumerate((.08,.5,.9,1.28,1.65)):
    p.box(-.8,y,-.18,.8,y+.03,.19,'ht',.006,far=True); x=-.72
    while x<.72:
        k=p.r.random(); 
        if k<.3: jar(p,x,y+.03,.02,.06,.17+.06*p.r.random(),p.r.choice(BK)); x+=.15
        elif k<.45: p.at(x+.06,y+.03,.02).lathe([(0,0),(.11,0),(.12,.05),(.11,.1),(0,.1)],12,'hg').end(); x+=.28
        elif k<.6: p.ball(x+.05,y+.09,.02,(.12,.065,.08),'hbread',1); x+=.28
        elif k<.75: bottle(p,x,y+.03,.0,.26,p.r.choice(['hgr','hr','hcr'])); bottle(p,x+.09,y+.03,.06,.24,'hs'); x+=.2
        elif k<.88: p.box(x-.05,y+.03,-.1,x+.2,y+.19,.14,'hbas',.012); [p.ball(x+.0+.07*i,y+.2,.03,.05,'hr' if i%2 else 'hgr',1) for i in range(3)]; x+=.3
        else: p.at(x+.04,y+.03,0).lathe([(0,0),(.09,0),(.09,.18),(.07,.2),(0,.2)],10,'hcr').end(); x+=.22
[p.tube([(x,2.04,.14,.004),(x,1.94,.14,.004)],3,'hbas') or p.ball(x,1.84,.14,(.05,.1,.05),s,1) for x,s in((-.55,'hr'),(-.3,'hcr'),(.45,'hbread'))]
# ================================================================ bedroom
p=F('bed4',1.62,2.15,2.2)
for x in(-.74,.74):
    for z in(-1.0,1.0): p.at(x,0,z).lathe([(.05,0),(.055,.3),(.045,.34),(.05,.62),(.032,.7),(.026,2.1),(.045,2.13),(.03,2.2),(0,2.22)],9,'hdark').end()
p.box(-.72,.24,-.98,.72,.42,.98,'ht',.012,far=True); p.box(-.7,.42,-.95,.7,.62,.96,'hwh',.05,far=True); p.box(-.75,.38,-.35,.75,.67,1.0,'hc',.05,far=True); p.box(-.74,.6,-.5,.74,.685,-.3,'hcr',.03); [p.box(x,.6,-.92,x+.6,.76,-.55,'hwh',.07) for x in(-.64,.04)]; p.ext([(-.72,.4),(.72,.4),(.72,1.1),(.4,1.25),(0,1.32),(-.4,1.25),(-.72,1.1)],-1.03,-.96,'ht',.014,far=True); p.box(-.72,.3,.98,.72,.66,1.03,'ht',.014)
p.box(-.8,2.05,-1.05,.8,2.1,1.05,'hc',.01,far=True); [p.at(x,2.1,z,a).ext([(-L,0)]+[(-L+(i+.5)*2*L/n-(.0),-.17 if i%1==0 else 0) for i in range(n)]+[(L,0)],-.008,.008,'hc',0).end() for x,z,a,L,n in((0,1.05,0,.8,6),(.8,0,pi/2,1.05,8),(-.8,0,pi/2,1.05,8))]
for x,z in((-.7,-.9),(.7,-.9),(-.7,.92),(.7,.92)): p.tube([(x,2.04,z,.075),(x*1.0,1.3,z,.055),(x,1.15,z,.03),(x,.75,z,.075)],8,'hc',shade=.92)
for i in range(4): 
    for j in range(3): p.box(-.62+i*.32,.668,-.2+j*.4,-.36+i*.32,.676,.06+j*.4,('hcr','hg','hs','hr')[(i+j)%4],0) if (i+j)%2 else 0
cushion(p,0,.84,-.52,'hr',rx=-.9,k=.34)
p=F('bunk',1.1,2.1,1.75)
for x in(-.5,.5):
    for z in(-1.0,1.0): p.box(x-.035,0,z-.035,x+.035,1.72,z+.035,'ht',.01,far=True)
for y,s in((.28,'hc'),(1.12,'hs')): p.box(-.48,y,-.98,.48,y+.1,.98,'ht',.01,far=True); p.box(-.45,y+.1,-.95,.45,y+.24,.95,'hwh',.04); p.box(-.47,y+.12,-.4,.47,y+.27,.97,s,.04,far=True); p.box(-.32,y+.22,-.9,.32,y+.34,-.58,'hwh',.05); p.box(-.47,y+.25,-.5,.47,y+.285,-.38,'hcr',.012)
p.box(.47,1.5,-1.0,.52,1.56,.4,'ht',.008); [p.box(.48,1.22,z,.51,1.5,z+.03,'ht',0) for z in(-.8,-.5,-.2,.1)]; [p.tube([(.56,0,z,.02),(.56,1.7,z,.02)],6,'hdark') for z in(.5,.85)]; [p.tube([(.56,.25+i*.28,.5,.016),(.56,.25+i*.28,.85,.016)],5,'hdark') for i in range(5)]
p.ball(-.1,.72,-.45,(.1,.12,.08),'hbread',1); p.ball(-.1,.88,-.45,.085,'hbread',1); [p.ball(-.1+e*.06,.95,-.45,.03,'hbread',1) for e in(-1,1)]
p=F('vanity',1.15,1.0,1.6); p.at(0,0,-.24); p.box(-.52,.62,-.22,.52,.74,.2,'ht',.012,far=True); legs(p,.5,.18,.63,.05); p.box(-.55,.74,-.24,.55,.77,.23,'hdark',.01); [p.box(x,.64,.2,x+.32,.73,.214,'hpale',.006) or knob(p,x+.16,.685,.222,.013) for x in(-.5,-.16,.18)]; p.at(0,1.16,-.18,0,pi/2-.0).lathe([(0,-.012),(.33,-.012),(.35,0),(.33,.012),(.3,.012),(.299,.008)],24,'hbr',far=True).lathe([(.301,.0125),(.3,.013),(0,.013)],24,'hmir').end(); bottle(p,-.4,.77,.0,.16,'hpk'); bottle(p,-.32,.77,.07,.12,'hv'); jar(p,.4,.77,.0,.05,.12,'hg'); p.box(.1,.77,.02,.26,.8,.12,'hr',.01); p.end(); p.at(0,0,.28); [p.tube([(math.cos(a)*.16,0,math.sin(a)*.16,.018),(math.cos(a)*.13,.4,math.sin(a)*.13,.02)],6,'hdark') for a in(.78,2.36,3.93,5.5)]; p.lathe([(0,.38),(.2,.38),(.21,.44),(.18,.49),(0,.5)],16,'hc',far=True); p.end()
p=F('bedsd',.5,.44,.95); p.box(-.22,.12,-.19,.22,.54,.19,'ht',.01,far=True); legs(p,.21,.18,.13,.04); p.box(-.25,.54,-.21,.25,.575,.22,'hdark',.01); [p.box(-.19,y,.19,.19,y+.17,.205,'hpale',.006) or knob(p,0,y+.085,.212) for y in(.16,.35)]; lampt(p,-.06,.575,-.04,.85); p.at(.12,.575,.1,.3).box(-.08,0,-.055,.08,.03,.055,'hr',.003).end()
p=F('toyb',.95,.6,.6); p.box(-.42,0,-.26,.42,.38,.14,'ht',.012,far=True); p.at(0,.38,-.26,0,-1.15).box(-.43,0,-.02,.43,.42,.015,'ht',.01).end(); [p.box(-.4+i*.2,.06,.14,-.24+i*.2,.3,.152,('hr','hg','hs','hn')[i],.004) for i in range(4)]
p.ball(-.2,.44,-.05,.11,'hr',2); p.ball(.1,.42,-.1,(.09,.1,.08),'hbread',1); p.ball(.1,.55,-.1,.075,'hbread',1); [p.ball(.1+e*.055,.61,-.1,.025,'hbread',1) for e in(-1,1)]; p.at(.3,.42,-.02,0,0,-.5).box(-.03,0,-.03,.03,.3,.03,'hs',.006).end(); [p.at(x,0,z,a).box(-.05,0,-.05,.05,.1,.05,s,.008).end() for x,z,a,s in((-.35,.26,.2,'hg'),(-.2,.3,.7,'hs'),(-.27,.27,.4,'hr'))]
p=F('rockh',.9,.42,.95); [p.tube([(-.42,.1,s*.14,.022),(-.22,.03,s*.14,.022),(.1,.02,s*.14,.022),(.34,.07,s*.14,.022),(.44,.14,s*.14,.022)],6,'hr') for s in(-1,1)]; [p.tube([(x,.05,s*.14,.028),(x*.7,.44,s*.09,.045)],7,'hcr') for x in(-.26,.26) for s in(-1,1)]; p.ball(0,.52,0,(.3,.15,.13),'hcr',2,far=True); p.tube([(.22,.56,0,.1),(.34,.78,0,.075)],8,'hcr',far=True); p.ball(.42,.82,0,(.13,.07,.06),'hcr',1); [p.ext([(.3,.86),(.35,.86),(.32,.94)],s*.04-.01,s*.04+.01,'hcr',0) for s in(-1,1)]; [p.ball(.24-i*.035,.88-i*.06,0,(.04,.05,.025),'hdark',0) for i in range(5)]; p.ball(-.32,.52,0,(.04,.12,.04),'hdark',1); p.box(-.1,.6,-.14,.12,.68,.14,'hr',.03); p.tube([(.38,.8,-.14,.012),(.38,.8,.14,.012)],5,'hdark')
p=F('dollh',.95,.46,1.2); legs(p,.4,.18,.36,.05); p.box(-.45,.36,-.2,.45,.4,.2,'hdark',.008); p.box(-.38,.4,-.18,.38,.92,.14,'hp',.006,far=True); p.ext([(-.44,.9),(.44,.9),(0,1.2)],-.2,.16,'hr',.01,far=True); [p.box(x,y,.14,x+.13,y+.14,.148,'hscr' if (x>0)==(y>.6) else 'hn',0) or p.box(x+.06,y,.148,x+.07,y+.14,.152,'hwh',0) or p.box(x-.02,y-.025,.14,x+.15,y,.165,'hwh',.003) for x in(-.3,-.065,.17) for y in(.48,.72) if not(y<.6 and x==-.065)]; p.box(-.06,.4,.14,.06,.62,.15,'hs',.003); knob(p,.035,.51,.155,.008)
# ================================================================ washing
p=F('loo',.5,.72,.95); p.at(0,0,.08).lathe([(.13,0),(.12,.1),(.1,.2),(.17,.36),(.2,.4),(.2,.43),(0,.43)],16,'hwh',far=True).lathe([(0,.43),(.2,.43),(.205,.45),(.2,.465),(0,.465)],16,'ht').end(); p.box(-.2,.48,-.34,.2,.86,-.14,'hwh',.03,far=True); p.box(-.21,.86,-.35,.21,.89,-.13,'hwh',.01); p.box(.08,.72,-.14,.17,.74,-.11,'hbr',.004); p.box(-.12,.2,-.3,.12,.46,-.05,'hwh',.02)
p=F('shower',1.0,1.0,2.25); p.box(-.48,0,-.48,.48,.1,.48,'hwh',.02,far=True); p.box(-.42,.1,-.42,.42,.105,.42,'htile',0); p.tube([(-.2,1.0,-.44,.014),(-.2,2.1,-.44,.014),(-.2,2.16,-.3,.014)],7,'hbr'); p.at(-.2,2.06,-.24,0,.25).lathe([(0,-.015),(.12,-.015),(.12,.0),(.03,.05),(.02,.08)],14,'hbr').end(); [knob(p,x,1.1,-.42,.032) for x in(-.27,-.13)]; [p.tube([(x,.1,z,.013),(x,2.0,z,.013)],6,'hbr') for x,z in((.46,.46),(-.46,.46),(.46,-.46))]; p.tube([(-.46,2.0,.46,.014),(.46,2.0,.46,.014),(.46,2.0,-.46,.014)],6,'hbr')
for i in range(10): p.box(.45,.2,-.44+i*.045,.46+.02*(i%2),1.98,-.4+i*.045,'hc' if i%2 else 'hwh',0,far=i%4==0)
p=F('washt',1.0,.62,1.15); p.at(-.12,0,0).lathe([(0,.06),(.28,.06),(.32,.5),(.34,.5),(.3,0),(0,0)],16,'hpale',far=True).end(); [p.at(-.12,y,0).lathe([(r,0),(r+.006,0),(r+.006,.03),(r,.03)],16,'hir').end() for y,r in((.1,.305),(.38,.332))]; p.at(-.12,.44,0).lathe([(.31,0),(0,0.001)],14,'hwh').end(); [p.ball(-.12+x,.46,z,r,'hwh',1) for x,z,r in((-.1,.05,.09),(.08,-.06,.1),(.05,.12,.07),(-.05,-.14,.06))]; p.at(-.1,.3,.1,0,-.25).box(-.16,0,0,.16,.62,.03,'hmid',.008); [p.box(-.13,.12+i*.045,.03,.13,.14+i*.045,.04,'hmir',0) for i in range(8)]; p.end(); p.at(.36,0,.05).lathe([(.13,0),(.18,.3),(.17,.3),(0,.02)],12,'hbas').end(); p.ball(.36,.32,.05,(.15,.09,.15),'hc',1); p.ball(.42,.36,.08,(.08,.06,.09),'hr',1)
p=F('towel',0,0,0); p.tube([(-.4,1.35,.08,.013),(.4,1.35,.08,.013)],6,'hbr'); [p.box(x-.02,1.32,0,x+.02,1.38,.09,'hbr',.004) for x in(-.4,.4)]; p.box(-.32,.82,.06,-.04,1.37,.105,'hc',.012); p.box(-.32,.9,.106,-.04,.94,.109,'hwh',0); p.box(.04,.95,.06,.3,1.37,.1,'hwh',.012); p.box(-.45,1.7,0,.45,1.73,.2,'hpale',.006); [p.box(x,1.73,.02,x+.2,1.73+h,.18,s,.02) for x,h,s in((-.4,.14,'hc'),(-.16,.09,'hwh'))]; bottle(p,.2,1.73,.1,.17,'hs'); bottle(p,.3,1.73,.1,.14,'hpk')
p=F('mirr',0,0,0); p.box(-.36,1.15,0,.36,2.1,.035,'hbr',.02,far=True); p.box(-.3,1.21,.03,.3,2.04,.042,'hmir',0); p.ball(0,2.12,.02,(.14,.06,.025),'hbr',1); [knob(p,x,y,.04,.025) for x in(-.33,.33) for y in(1.18,2.07)]
# ================================================================ work
p=F('desk2',1.6,1.15,1.3); p.at(0,0,-.2); [p.box(x,.04,-.33,x+.42,.72,.33,'ht',.012,far=True) for x in(-.74,.32)]; p.box(-.8,.72,-.37,.8,.78,.38,'hdark',.014,far=True); [p.box(x+.03,.08+j*.21,.33,x+.39,.26+j*.21,.347,'hpale',.007) or knob(p,x+.21,.17+j*.21,.355) for x in(-.74,.32) for j in range(3)]; p.box(-.5,.78,-.26,.5,.785,.32,'hgreen',0)
p.at(.02,.785,-.02); p.box(-.2,0,-.16,.2,.1,.14,'hblk',.03); p.box(-.17,.1,-.14,.17,.17,-.02,'hblk',.03); p.at(-.22,.19,-.08,0,0,-pi/2).lathe([(0,0),(.025,0),(.025,.44),(0,.44)],8,'hmir').end(); p.box(-.13,.19,-.1,.13,.42,-.095,'hcr',0); [p.ball(-.13+i*.037+j*.012,.1+.012*(2-j),.02+j*.037,.013,'hcr',0) for j in range(3) for i in range(8)]; p.end()
lampt(p,-.62,.78,-.15); p.at(.56,.78,.05,.2).box(-.13,0,-.17,.13,.03,.17,'hcr',.003).end(); books(p,.4,.76,.78,-.24,.18,.24,p.r); jar(p,-.42,.78,.2,.035,.09,'hn'); p.tube([(-.42,.86,.2,.003),(-.36,1.04,.16,.012)],4,'hwh'); p.end(); chair(p,0,.42,pi)
p=F('board',0,0,0); p.box(-.95,1.0,0,.95,2.2,.03,'hmid',.012,far=True); p.box(-.88,1.07,.02,.88,2.13,.036,'hgreen',0,far=True); p.box(-.9,.98,.02,.9,1.0,.1,'hmid',.004); [p.at(x,y,.04,0,0,a).box(-w/2,-h/2,0,w/2,h/2,.004,s,0).end() or knob(p,x,y+h/2-.02,.045,.012,'hr') for x,y,w,h,a,s in((-.6,1.75,.3,.4,.08,'hcr'),(-.2,1.8,.26,.2,-.05,'hg'),(.5,1.7,.5,.36,.03,'hcr'),(-.1,1.35,.3,.22,.1,'hpk'),(.3,1.3,.2,.26,-.12,'hcr'),(-.62,1.28,.24,.18,-.06,'hs'))]; p.tube([(-.6,1.93,.05,.004),(-.2,1.88,.05,.004),(.5,1.86,.05,.004)],3,'hr'); [p.box(.34+i*.05,1.6+.04*(i%3),.045,.38+i*.05,1.605+.04*(i%3),.047,'hr',0) for i in range(6)]
p=F('fcab',.52,.56,1.35); p.box(-.24,0,-.27,.24,1.3,.24,'hp',.012,far=True); [p.box(-.21,.05+i*.31,.24,.21,.33+i*.31,.258,'hp',.008,shade=1.06) or p.box(-.06,.22+i*.31,.258,.06,.245+i*.31,.285,'hbr',.004) or p.box(-.05,.27+i*.31,.258,.05,.3+i*.31,.262,'hcr',0) for i in range(4)]; plant(p,0,1.42,0,.16,14,.12); p.at(0,1.3,0).lathe([(0,0),(.07,0),(.09,.12),(0,.12)],10,'hclay').end()
p=F('easel',.8,.8,1.7); [p.tube([(x,0,.2,.018),(x*.3,1.6,-.05,.016)],6,'hmid') for x in(-.32,.32)]; p.tube([(0,0,-.34,.018),(0,1.5,-.05,.016)],6,'hmid'); p.at(0,.72,.13,0,-.16).box(-.36,-.03,0,.36,0,.06,'hmid',.006).box(-.32,0,0,.32,.74,.025,'hwh',.006,far=True).box(-.3,.02,.025,.3,.28,.028,'hs',0).box(-.3,.28,.025,.3,.72,.028,'hpk',0).ball(.12,.5,.026,(.08,.08,.004),'hg',1).ext([(-.22,.22),(.02,.22),(-.1,.45)],.028,.031,'hcr',0).box(-.2,.18,.028,.0,.22,.031,'hdark',0).end(); p.at(.34,.0,.28).lathe([(0,0),(.09,0),(.1,.2),(.09,.2),(0,.02)],10,'hir').end(); [p.tube([(.34,.05,.28,.006),(.34+.06*math.cos(i),.36,.28+.06*math.sin(i),.008)],4,('hmid','hr','hs')[i%3]) for i in range(5)]
p=F('sewin',1.15,1.0,1.2); p.at(0,0,-.22); p.box(-.54,.7,-.24,.54,.74,.24,'ht',.012,far=True); [p.tube([(s*.46,.7,-.18,.014),(s*.42,.35,0,.014),(s*.46,0,.2,.014)],5,'hir') or p.tube([(s*.46,.7,.18,.014),(s*.42,.35,0,.014),(s*.46,0,-.2,.014)],5,'hir') for s in(-1,1)]; p.box(-.3,.06,-.1,.3,.08,.16,'hir',.004); p.box(-.24,.74,-.08,.26,.78,.08,'hblk',.01); p.box(.12,.78,-.05,.24,1.04,.05,'hblk',.02,far=True); p.box(-.22,.98,-.045,.2,1.07,.045,'hblk',.025); p.box(-.22,.84,-.03,-.14,1.0,.03,'hblk',.01); p.at(.25,.98,0,0,0,-pi/2).lathe([(.05,0),(.085,.005),(.085,.03),(.05,.03)],14,'hbr').end(); p.box(-.5,.78,-.02,.02,.788,.2,'hc',0); p.box(-.5,.4,.2,.02,.788,.21,'hc',.004); [p.at(.42,.74,-.12+i*.1).lathe([(0,0),(.03,0),(.03,.06),(0,.06)],8,('hr','hs','hg')[i]).end() for i in range(3)]; p.end(); p.at(0,0,.33); legs(p,.17,.17,.42,.045); p.box(-.2,.42,-.2,.2,.47,.2,'hc',.02,far=True); p.end()
p=F('toolw',0,0,0); p.box(-.9,1.1,0,.9,2.2,.03,'hmid',.006,far=True); [p.tube([(x,1.35,.06,.014),(x,1.75,.06,.014)],5,'hr') or p.box(x-.07,1.73,.03,x+.07,1.79,.09,'hir',.008) for x in(-.75,-.58)]; p.ext([(-.36,1.4),(-.3,1.38),(-.2,2.0),(-.36,2.0)],.035,.045,'hmir',0); p.box(-.38,1.98,.03,-.2,2.12,.06,'hr',.01); [p.tube([(-.05+i*.09,1.5-.03*i,.05,.012),(-.05+i*.09,1.9,.05,.012)],5,'hmir') or p.at(-.05+i*.09,1.92,.05,0,pi/2).lathe([(.015,-.01),(.035,-.01),(.035,.01),(.015,.01)],8,'hmir').end() for i in range(4)]; p.at(.55,1.75,.05,0,pi/2).lathe([(.13,-.02),(.17,-.02),(.17,.02),(.13,.02),(.13,-.02)],16,'hbas').end(); p.box(.34,1.2,.03,.84,1.23,.2,'hpale',.004); [p.at(.42+i*.12,1.23,.12).lathe([(0,0),(.045,0),(.045,.1),(0,.1)],9,('hr','hs','hg','hn')[i]).end() for i in range(4)]
p=F('motor',1.1,.8,1.1); [p.box(x,0,-.32,x+.07,.42,.32,'hir',.008) for x in(-.42,.35)]; p.box(-.46,.36,-.24,.46,.42,.24,'hir',.006); p.box(-.36,.42,-.2,.3,.78,.2,'hir',.03,far=True); p.at(0,.78,0); [p.at(0,0,0,0,s*.5).box(-.33,0,-.1,.27,.2,.1,'hr',.02,far=True).end() or [p.tube([(-.27+i*.17,.05,s*.18,.02),(-.27+i*.17,-.12,s*.3,.022)],6,'hbr') for i in range(4)] for s in(-1,1)]; p.end(); p.at(-.38,.56,0,0,0,pi/2).lathe([(0,0),(.17,0),(.17,.05),(0,.05)],16,'hmir').end(); p.box(-.16,.95,-.09,.12,1.06,.09,'hblk',.03); [p.at(.0+i*.0,0,.0) and p.end() for i in range(0)]
p=F('tyres',.8,.8,.95); [p.at((.03 if i%2 else -.02),i*.23,.02*(i%3),i).lathe([(.2,.01),(.33,.0),(.36,.05),(.36,.17),(.33,.22),(.2,.21),(.2,.01)],18,'hblk',far=True).end() for i in range(4)]
# ================================================================ shops and stores
p=F('till',1.9,.68,1.35); p.box(-.92,0,-.3,.92,.92,.28,'ht',.012,far=True); p.box(-.96,.92,-.34,.96,.98,.34,'hdark',.014,far=True); [p.box(-.88+i*.445,.1,.28,-.48+i*.445,.84,.295,'hpale',.008) for i in range(4)]; p.box(.3,.98,-.2,.7,1.14,.18,'hbr',.02); p.at(0,0,0).ext([(.34,1.14),(.66,1.14),(.62,1.36),(.38,1.36)],-.16,.0,'hbr',.02).end(); p.box(.4,1.24,.0,.6,1.32,.008,'hcr',0); [knob(p,.38+(i%4)*.08,1.16+.03*(i//4),.1-.05*(i//4),.018,'hcr') for i in range(8)]; p.box(-.5,.98,-.06,-.44,1.18,.0,'hbr',.004); p.tube([(-.72,1.18,-.03,.01),(-.22,1.18,-.03,.01)],5,'hbr'); [p.tube([(x,1.18,-.03,.003),(x,1.06,-.03,.003)],3,'hbr') or p.at(x,1.04,-.03).lathe([(0,0),(.08,.0),(.1,.03),(.09,.03)],12,'hbr').end() for x in(-.7,-.24)]; [jar(p,-.05+i*.13,.98,-.15,.055,.18,s) for i,s in enumerate(('hr','hg','hpk'))]; p.box(-.86,.98,.05,-.62,1.01,.25,'hcr',.004)
p=F('dispc',1.65,.72,1.3); p.box(-.8,0,-.32,.8,.42,.32,'ht',.012,far=True); [p.box(x,.42,z,x+.03,1.24,z+.03,'hbr',0) for x in(-.8,.77) for z in(-.32,.29)]; p.box(-.82,1.24,-.34,.82,1.28,.34,'ht',.01,far=True); p.box(-.78,.42,-.3,.78,1.24,-.28,'hpan',0,far=True)
for y in(.44,.8):
    p.box(-.78,y,-.28,.78,y+.02,.28,'hmir',.002,far=True)
    for i in range(5):
        x=-.6+i*.3; k=(i+int(y*10))%4
        if k==0: p.at(x,y+.02,0).lathe([(0,0),(.1,0),(.1,.12),(.09,.14),(0,.14)],14,'hpk').lathe([(0,.14),(.05,.15),(0,.17)],8,'hwh').end(); knob(p,x,y+.2,0,.022,'hr')
        elif k==1: [p.at(x-.05+(q%2)*.11,y+.02,-.08+(q//2)*.15).lathe([(0,0),(.035,0),(.045,.05),(.05,.06),(.03,.1),(0,.11)],8,'hbread').end() for q in range(4)]
        elif k==2: p.ball(x,y+.08,0,(.12,.065,.09),'hbread',1); p.ball(x+.02,y+.1,.12,(.1,.055,.06),'hbread',1)
        else: p.at(x,y+.02,0).lathe([(0,0),(.12,0),(.13,.04),(.12,.05),(0,.05)],14,'hbread').lathe([(0,.05),(.11,.055),(0,.06)],14,'hr').end()
p=F('fruit',1.75,.85,1.05); legs(p,.82,.36,.5,.07,'hmid',False)
for j,(z,y) in enumerate(((.2,.42),(-.2,.72))):
    for i in range(3):
        x=-.56+i*.56; p.at(x,y,z,0,.32); p.box(-.26,0,-.2,.26,.03,.2,'hpale',0,far=True); [p.box(*q,'hpale',.005) for q in((-.27,0,.19,.27,.14,.21),(-.27,0,-.21,.27,.14,-.19),(-.27,0,-.2,-.25,.14,.2),(.25,0,-.2,.27,.14,.2))]; s=('hr','hg','hgr','hv','hbread','hr')[i+j*3]; [p.ball(-.18+(q%4)*.12+.03*(q//4%2),.1+.02*(q%3),-.12+(q//4)*.12,.062,s,1) for q in range(12)]; p.end()
p.box(-.84,.36,-.4,.84,.4,-.34,'hmid',.006); p.box(-.84,.36,.34,.84,.4,.4,'hmid',.006)
p=F('rail',1.6,.55,1.6); [p.tube([(x,0,z,.016),(x,.1,0,.016),(x,1.5,0,.016)],6,'hbr') for x in(-.72,.72) for z in(-.24,.24)]; p.tube([(-.76,1.5,0,.018),(.76,1.5,0,.018)],8,'hbr',far=True)
for i in range(9): x=-.6+i*.15; s=('hc','hr','hs','hcr','hg','hc','hn','hpk','hc')[i]; h=.55+.18*(i%3); p.tube([(x,1.5,0,.005),(x,1.44,0,.005)],3,'hir'); p.at(x,1.44,0,pi/2+.12*(i%3-1)).ext([(-.2,-.08),(-.16,-h),(.16,-h),(.2,-.08),(.06,0),(-.06,0)],-.03,.03,s,.014,far=i%2==0).end()
p=F('mannq',.5,.5,1.65); p.lathe([(0,0),(.18,0),(.18,.025),(.02,.05),(.018,.8)],12,'hbr'); p.at(0,.8,0).lathe([(0,0),(.12,0),(.16,.1),(.115,.3),(.16,.5),(.17,.58),(.06,.66),(.045,.74),(0,.75)],16,'hc',far=True).end(); p.at(0,.5,0).lathe([(.26,0),(.2,.2),(.115,.6),(.11,.6),(.25,0)],18,'hc',shade=.9).end(); [knob(p,0,1.12+i*.08,.13+.012*i,.014) for i in range(4)]; p.ball(0,1.5,.0,(.1,.05,.1),'hr',1)
p=F('crates',1.35,.85,1.3)
def crate(x,y,z,k,a,s='hpale'):
    p.at(x,y,z,a,k=k); p.box(-.3,.02,-.26,.3,.48,.26,'hmid',0,far=True); [p.box(-.32,.02+j*.165,-.28,.32,.15+j*.165,.28,s,.008) for j in range(3)]; [p.box(e*.32-.03,0,f*.28-.03,e*.32+.03,.5,f*.28+.03,'hdark',.006) for e in(-1,1) for f in(-1,1)]; p.end()
crate(-.32,0,0,1,.05); crate(.36,0,.02,.95,-.08); crate(-.1,.5,-.02,.9,.2); crate(.42,.48,-.05,.62,.5); p.at(.42,.79,-.05); [p.ball(x,0,z,.05,'hgr',1) for x,z in((-.06,0),(.06,.04),(0,-.07))]; p.end(); p.at(-.1,.96,0,.3).box(-.12,0,-.1,.12,.12,.1,'hr',.01).end()
p=F('winer',1.45,.42,1.75); [p.box(x,0,-.19,x+.05,1.7,.18,'hdark',.008,far=True) for x in(-.71,.66)]; p.box(-.75,1.7,-.21,.75,1.75,.2,'hdark',.01,far=True); p.box(-.68,.05,-.19,.68,1.7,-.17,'hdark',0,far=True)
for i in range(-2,5):
    for s in(-1,1): L=1.36; a=[(-.68,.12+i*.34),(.68,.12+i*.34+1.0)]; pts=[(x if s>0 else -x,y) for x,y in a]; y0,y1=pts[0][1],pts[1][1]; q=[]; 
    pass
for j in range(5):
    for i in range(6): x=-.56+i*.225; y=.16+j*.32; p.at(x,y,.0,0,pi/2-.06).lathe([(0,-.16),(.036,-.16),(.036,.05),(.014,.12),(.014,.17),(0,.17)],7,('hgr','hr','hgr','hn','hg')[(i*3+j)%5]).end() if p.r.random()<.86 else 0; 
    p.box(-.67,.09+j*.32,-.16,.67,.115+j*.32,.16,'hmid',.004)
for i in range(5): p.box(-.455+i*.225,.1,-.16,-.445+i*.225,1.68,.15,'hmid',0)
p=F('shelv2',1.75,.5,2.0); [p.box(x,0,z,x+.05,1.95,z+.05,'hir',.004,far=True) for x in(-.85,.8) for z in(-.22,.17)]
for j,y in enumerate((.12,.62,1.12,1.6)):
    p.box(-.86,y,-.23,.86,y+.03,.23,'hmid',.005,far=True); x=-.8
    while x<.62:
        k=p.r.random(); 
        if k<.4: w=p.r.uniform(.2,.36); h=p.r.uniform(.16,.34); p.box(x,y+.03,-.17,x+w,y+.03+h,.17,p.r.choice(['hbas','hpale','hs','hr']),.01); p.box(x+w*.4,y+.03,-.172,x+w*.6,y+.031+h,.172,'hcr',0); x+=w+.03
        elif k<.7: p.at(x+.11,y+.03,0).lathe([(0,0),(.1,0),(.1,.24),(0,.24)],12,p.r.choice(['hr','hs','hg','hn'])).lathe([(.101,.08),(.101,.16)],12,'hcr').end(); x+=.25
        else: [jar(p,x+.06+q*.12,y+.03,.05-(q%2)*.1,.05,.2,p.r.choice(BK)) for q in range(3)]; x+=.4
# ================================================================ a game, a drink, a tune
p=F('billi',2.15,1.2,.9); p.box(-1.0,.62,-.52,1.0,.8,.52,'ht',.02,far=True); [p.at(x,0,z).lathe([(.05,0),(.07,.06),(.05,.12),(.09,.4),(.08,.62)],10,'hdark').end() for x in(-.86,.86) for z in(-.4,.4)]; p.box(-.92,.8,-.44,.92,.815,.44,'hgreen',0,far=True); [p.box(*q,'hdark',.014) for q in((-1.03,.79,-.56,1.03,.87,-.44),(-1.03,.79,.44,1.03,.87,.56),(-1.03,.79,-.46,-.91,.87,.46),(.91,.79,-.46,1.03,.87,.46))]; [p.ball(x,.812,z,(.055,.008,.055),'hblk',1) for x in(-.9,0,.9) for z in(-.43,.43)]
[p.ball(.35+i*.055,.845,(j-i/2)*.062,.03,('hr','hg','hn','hv','hs')[(i+j)%5],1) for i in range(4) for j in range(i+1)]; p.ball(-.5,.845,.05,.03,'hwh',1); p.at(-.62,.85,.1,1.35,pi/2-.03).lathe([(0,-.7),(.016,-.7),(.007,.5),(0,.5)],7,'hpale').end()
p=F('barc',2.0,.7,1.12); p.box(-.94,.1,-.3,.94,1.02,.2,'ht',.014,far=True); p.box(-1.0,1.02,-.35,1.0,1.1,.35,'hdark',.02,far=True); [p.box(-.88+i*.455,.2,.2,-.48+i*.455,.92,.216,'hpale',.01) or p.box(-.82+i*.455,.27,.215,-.54+i*.455,.85,.224,'ht',.006) for i in range(4)]; p.tube([(-.92,.18,.32,.018),(.92,.18,.32,.018)],7,'hbr'); [p.tube([(x,.18,.2,.012),(x,.18,.32,.012)],5,'hbr') for x in(-.85,0,.85)]; [p.tube([(x,1.1,-.12,.016),(x,1.34,-.12,.016),(x,1.36,-.02,.013),(x,1.3,.0,.012)],7,'hbr') or p.ball(x,1.42,-.12,(.02,.05,.02),s,1) for x,s in((-.12,'hr'),(.02,'hs'),(.16,'hg'))]; [p.at(x,1.1,z).lathe([(0,0),(.035,0),(.045,.12),(.04,.12),(.036,.09),(0,.09)],9,'hg').end() for x,z in((-.7,.1),(-.55,.0),(.6,.12))]; p.at(.75,1.1,-.05).lathe([(0,0),(.06,0),(.1,.05),(.09,.05),(0,.01)],10,'hmid').end()
p=F('barb',1.8,.36,2.2); p.box(-.88,0,-.16,.88,.8,.16,'ht',.012,far=True); p.box(-.88,.8,-.16,.88,2.12,-.13,'hmir',0,far=True); [p.box(x,.8,-.16,x+.06,2.1,.1,'ht',.01,far=True) for x in(-.9,.84)]; p.box(-.94,2.1,-.17,.94,2.2,.16,'hdark',.016,far=True); p.box(-.92,.8,-.17,.92,.85,.18,'hdark',.01)
for y in(.85,1.25,1.65):
    y>.9 and p.box(-.84,y-.03,-.13,.84,y,.08,'ht',.005,far=True)
    for i in range(13): bottle(p,-.76+i*.126,y,-.02,.2+.1*p.r.random(),p.r.choice(['hr','hgr','hg','hs','hv','hcr']))
p=F('dartb',0,0,0); p.at(0,1.7,0,0,pi/2); p.lathe([(0,0),(.27,0),(.27,.04),(0,.04)],20,'hblk',far=True); [p.lathe([(b,.041),(a,.0415)],20,s) for a,b,s in((.0,.02,'hr'),(.02,.04,'hgr'),(.04,.11,'hcr'),(.11,.125,'hr'),(.125,.2,'hcr'),(.2,.215,'hgr'))]; [p.at(0,.042,0,i*pi/10).box(.04,0,-.012,.2,.002,.014,'hblk',0).end() for i in range(20)]; p.end(); [p.tube([(x,y,.05,.004),(x+.02,y+.02,.17,.008)],4,s) for x,y,s in((.03,1.72,'hr'),(-.06,1.66,'hs'))]
p=F('arcad',.75,.85,1.8); p.ext([(-.38,0),(.32,0),(.32,.78),(.4,.9),(.1,1.0),(-.02,1.42),(.2,1.5),(.2,1.78),(-.38,1.78)],-.33,.33,'hp',.012,axis='x',far=True); p.at(0,1.02,.09,0,-.28).box(-.27,0,-.02,.27,.4,.02,'hblk',.006).box(-.23,.03,.02,.23,.37,.026,'hscr',0,far=True).box(-.05,.08,.026,.05,.12,.03,'hg',0); [p.box(-.18+i*.08,.24+.04*(i%2),.026,-.14+i*.08,.28+.04*(i%2),.03,('hr','hgr','hg','hpk','hr')[i],0) for i in range(5)]; p.end(); p.box(-.3,1.53,.2,.3,1.74,.215,'hlamp',.004,far=True); p.at(-.12,.96,.27).tube([(0,0,0,.01),(0,.1,0,.01)],5,'hmir').ball(0,.12,0,.03,'hr',1).end(); [knob(p,.06+i*.08,.95,.27,.022,('hr','hg','hs')[i]) for i in range(3)]; p.box(-.12,.3,.32,.12,.6,.33,'hblk',.006); [p.box(s*.33,.2,-.3,s*.337,1.6,.02,'hg' ,0) for s in(-1,1)]
# ================================================================ other countries
p=F('divan',2.0,.95,.75); p.box(-.96,0,-.44,.96,.26,.44,'ht',.02,far=True); p.box(-.94,.26,-.42,.94,.42,.43,'hc',.05,far=True); [p.at(x,.6,-.32,0,pi/2-.25,0).ball(0,0,0,(.29,.12,.2),s,2,far=True,f=lambda n:1+.2*min(abs(n.x),abs(n.z))*2).end() for x,s in((-.62,'hr'),(0,'hg'),(.62,'hs'))]; [p.at(s*.86,.52,-.3,0,pi/2).lathe([(0,0),(.1,.0),(.11,.04),(.11,.62),(.1,.66),(0,.66)],10,'hv').end() for s in(-1,1)]; [p.box(-.9+i*.2,.1,.44,-.8+i*.2,.2,.448,'hbr',0) for i in range(10)]
p=F('lowt',.9,.9,.36); p.lathe([(0,.3),(.4,.3),(.44,.33),(.42,.36),(0,.35)],20,'hbr',far=True); [p.tube([(math.cos(a)*.3,.3,math.sin(a)*.3,.02),(math.cos(a)*.24,0,math.sin(a)*.24,.02)],6,'hdark') for a in(i*pi/3 for i in range(6))]; p.at(0,.36,0).lathe([(0,0),(.07,0),(.1,.08),(.06,.14),(.02,.17),(.025,.2),(0,.21)],14,'hs').end(); p.tube([(.09,.43,0,.014),(.15,.5,0,.01)],5,'hs'); [p.at(math.cos(a)*.24,.36,math.sin(a)*.24).lathe([(0,0),(.022,0),(.032,.07),(.028,.07)],8,'hg').end() for a in(.4,1.7,3.0,4.4)]
p=F('lantc',0,0,0); p.tube([(0,3.15,0,.008),(0,2.62,0,.008)],4,'hbr'); p.at(0,2.2,0).lathe([(0,0),(.04,.02),(.14,.12),(.15,.22),(.08,.34),(.03,.42),(0,.43)],10,'hlamp').end(); [p.tube([(math.cos(a)*.05,2.22,math.sin(a)*.05,.006),(math.cos(a)*.152,2.33,math.sin(a)*.152,.007),(math.cos(a)*.155,2.42,math.sin(a)*.155,.007),(math.cos(a)*.04,2.61,math.sin(a)*.04,.006)],4,'hbr') for a in(i*pi/4 for i in range(8))]
p=F('chand',0,0,0); p.tube([(0,3.15,0,.012),(0,2.45,0,.014)],6,'hbr'); p.at(0,2.36,0).lathe([(0,-.05),(.05,0),(.07,.05),(.03,.1),(0,.12)],10,'hbr').end(); p.at(0,2.3,0).lathe([(.42,0),(.45,0),(.45,.035),(.42,.035),(.42,0)],22,'hbr',far=True).end(); [p.tube([(0,2.42,0,.01),(math.cos(a)*.24,2.36,math.sin(a)*.24,.01),(math.cos(a)*.43,2.32,math.sin(a)*.43,.01)],5,'hbr') or candle(p,math.cos(a)*.435,2.335,math.sin(a)*.435) for a in(i*pi/4 for i in range(8))]
p=F('fan',0,0,0); p.tube([(0,3.15,0,.016),(0,2.75,0,.016)],6,'hbr'); p.at(0,2.62,0).lathe([(0,0),(.08,.0),(.11,.06),(.09,.13),(0,.14)],14,'hbr',far=True).end(); [p.at(0,2.68,0,i*pi/2).at(0,0,0,0,.14).ext([(.1,-.04),(.68,-.075),(.72,0),(.68,.075),(.1,.04)],0,.014,'hmid',.004,axis='y',far=True).end().end() for i in range(4)]; p.ball(0,2.58,0,(.09,.06,.09),'hlamp',1)
p=F('armour',.7,.5,1.95); p.box(-.3,0,-.22,.3,.14,.22,'hst',.02,far=True); [p.tube([(s*.11,.14,.0,.055),(s*.11,.5,0,.05),(s*.11,.56,.02,.065),(s*.1,.95,0,.075)],9,'hmir') or p.ball(s*.11,.17,.06,(.055,.04,.12),'hmir',1) or p.ball(s*.27,1.42,0,(.1,.09,.1),'hmir',1) or p.tube([(s*.29,1.38,0,.05),(s*.31,1.12,.03,.045),(s*.24,.95,.14,.04)],8,'hmir') for s in(-1,1)]; p.at(0,.92,0).lathe([(.18,0),(.16,.12),(.14,.16),(.2,.36),(.21,.48),(.1,.58),(0,.6)],14,'hmir',far=True).end(); p.ball(0,1.66,0,(.11,.14,.125),'hmir',2,far=True); p.box(-.08,1.66,.1,.08,1.685,.135,'hblk',0); p.ball(0,1.86,-.04,(.03,.1,.12),'hr',1); p.tube([(.26,.14,.2,.014),(.24,1.9,.16,.014)],6,'hdark'); p.ext([(.24-.09,1.7),(.24+.02,1.62),(.24+.02,1.9),(.24-.09,1.86)],.15,.165,'hmir',0); p.ext([(.21,1.9),(.27,1.9),(.24,2.06)],.15,.165,'hmir',0)
p=F('tapes',0,0,0); p.tube([(-.62,2.75,.05,.02),(.62,2.75,.05,.02)],7,'hdark'); [knob(p,x,2.75,.05,.035) for x in(-.64,.64)]; p.ext([(-.52,1.2),(-.26,1.02),(0,1.2),(.26,1.02),(.52,1.2),(.52,2.76),(-.52,2.76)],.03,.045,'hc',0,far=True); p.box(-.52,1.24,.045,-.45,2.72,.05,'hg',0); p.box(.45,1.24,.045,.52,2.72,.05,'hg',0); p.at(0,2.0,.046).ext([(-.3,0),(0,-.42),(.3,0),(0,.42)],0,.004,'hcr',0).ext([(-.2,-.05),(.2,-.05),(.1,-.16),(-.1,-.16)],.004,.008,'hn',0).ext([(-.02,-.05),(-.02,.24),(-.18,-.02)],.004,.008,'hr',0).ext([(.02,-.05),(.16,-.02),(.02,.2)],.004,.008,'hr',0).end()
p=F('wrack',1.45,.42,1.5); p.box(-.7,0,-.18,.7,.1,.18,'hdark',.01,far=True); [p.box(x,0,-.16,x+.07,1.4,-.08,'hdark',.01,far=True) for x in(-.7,.63)]; [p.box(-.7,y,-.14,.7,y+.07,-.04,'hdark',.008,far=True) for y in(.5,1.2)]
for i in range(5): x=-.5+i*.25; k=i%3; p.tube([(x,.1,.02,.014),(x,1.5 if k else 1.15,-.04,.014)],6,'hmid'); k==0 and (p.box(x-.09,1.05,-.06,x+.09,1.09,.02,'hbr',.006) or p.ext([(x-.03,.2),(x+.03,.2),(x+.03,1.05),(x-.03,1.05)],-.02,.02,'hmir',.004)); k==1 and p.ext([(x-.05,1.46),(x+.05,1.46),(x,1.72)],-.05,-.03,'hmir',0); k==2 and p.ext([(x-.02,1.2),(x-.16,1.12),(x-.18,1.42),(x-.02,1.36)],-.05,-.03,'hmir',0)
p=F('stoveb',.85,.8,2.6); p.box(-.38,0,-.36,.38,.06,.4,'hst',.01,far=True); [p.tube([(x,.06,z,.03),(x,.2,z,.035)],6,'hir') for x in(-.22,.22) for z in(-.2,.2)]; p.at(0,.2,0).lathe([(0,0),(.29,0),(.3,.05),(.27,.1),(.27,.6),(.31,.66),(.31,.7),(0,.72)],16,'hir',far=True).end(); p.box(-.13,.4,.25,.13,.66,.285,'hir',.01); p.box(-.09,.44,.285,.09,.62,.29,'hfire',0); p.tube([(0,.9,-.06,.07),(0,2.2,-.06,.07),(0,2.5,-.2,.07),(0,2.55,-.4,.07)],10,'hir',far=True); p.at(.1,.92,.08).lathe([(0,0),(.09,0),(.1,.07),(.05,.13),(0,.14)],12,'hr').end(); p.tube([(.2,.98,.08,.012),(.26,1.04,.08,.01)],5,'hr'); p.at(-.55+.2,0,.3).lathe([(0,0)],3,'hir') if False else None
# ================================================================ on walls
p=F('trophy',0,0,0); p.box(-.5,1.55,0,.5,1.95,.035,'hmid',.02,far=True); p.ball(-.02,1.76,.09,(.36,.12,.06),'hs',2,far=True); p.ball(-.0,1.71,.1,(.32,.08,.055),'hcr',2); p.ext([(-.36,1.76),(-.52,1.9),(-.47,1.76),(-.52,1.62)],.07,.09,'hs',.004); p.ext([(-.1,1.86),(.12,1.87),(-.02,1.97)],.08,.095,'hs',0); knob(p,.24,1.79,.14,.018,'hblk'); p.box(-.1,1.5,.03,.1,1.55,.04,'hbr',.003)
p=F('mapw',0,0,0); p.box(-.7,1.2,0,.7,2.15,.03,'hdark',.016,far=True); p.box(-.64,1.26,.025,.64,2.09,.035,'hwat',0,far=True); p.ball(-.05,1.68,.034,(.4,.28,.006),'hgr',2,f=lambda n:1+.18*math.sin(n.x*7+n.y*4)); p.ball(-.1,1.72,.038,(.2,.14,.006),'hg',2,f=lambda n:1+.2*math.sin(n.x*9)); p.ball(.44,1.4,.034,(.07,.05,.005),'hgr',1); [knob(p,x,y,.05,.013,s) for x,y,s in((-.2,1.7,'hr'),(.12,1.6,'hr'),(.02,1.85,'hn'),(.44,1.41,'hr'))]
p=F('pics',0,0,0); [p.box(x,y,0,x+w,y+h,.03,s,.012,far=i<2) or p.box(x+.04,y+.04,.025,x+w-.04,y+h-.04,.033,b,0) or p.box(x+.04,y+.04,.033,x+w-.04,y+.04+(h-.08)*.4,.036,c,0) or p.ball(x+w*.62,y+h*.68,.034,(h*.09,h*.09,.004),e,1) for i,(x,y,w,h,s,b,c,e) in enumerate(((-.66,1.35,.5,.62,'hbr','hpk','hv','hg'),(-.08,1.6,.62,.42,'hdark','hcr','hs','hr'),(-.08,1.2,.28,.32,'hbr','hg','hr','hcr'),(.27,1.2,.32,.32,'hdark','hcr','hgr','hr'),(-.5,2.05,.3,.3,'hdark','hwat','hn','hcr')))]
p=F('clockw',0,0,0); p.at(0,1.95,0,0,pi/2).lathe([(0,0),(.24,0),(.26,.03),(.24,.055),(.2,.055),(.2,.04),(0,.04)],24,'hdark',far=True).lathe([(.2,.041),(0,.042)],24,'hcr').end(); [p.at(0,1.95,.045,0,0,i*pi/6).box(-.006,.155,0,.006,.185,.004,'hblk',0).end() for i in range(12)]; p.at(0,1.95,.048,0,0,.6).box(-.007,-.02,0,.007,.14,.005,'hblk',0).end(); p.at(0,1.95,.052,0,0,-1.1).box(-.009,-.02,0,.009,.1,.005,'hblk',0).end(); p.box(-.09,1.35,0,.09,1.75,.07,'hdark',.012); p.box(-.006,1.42,.07,.006,1.7,.076,'hbr',0); p.at(0,1.44,.07,0,pi/2).lathe([(0,0),(.04,0),(.04,.01),(0,.012)],12,'hbr').end()
p=F('shelfb',0,0,0); [p.box(x,y,0,x+.9,y+.035,.24,'ht',.008,far=True) or books(p,x+.04,x+.62,y+.035,.13,.18,.26,p.r) or jar(p,x+.76,y+.035,.12,.06,.18,s) or [p.box(q,y-.1,0,q+.03,y,.18,'hdark',.004) for q in(x+.1,x+.77)] for x,y,s in((-.75,1.4,'hs'),(-.15,1.95,'hr'))]
p=F('garl',0,0,0); [p.tube([(-1.6+i*.4,2.75-.0,.06,.006),(-1.4+i*.4,2.6,.08,.006),(-1.2+i*.4,2.75,.06,.006)],4,'hbas') or p.at(-1.4+i*.4,2.6,.085).ext([(-.1,.02),(.1,.02),(0,-.2)],0,.006,('hr','hg','hs','hpk','hn','hcr','hv','hg')[i],0,far=True).end() for i in range(8)]
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../src/kitefall/homekit.ts'),'w').write('/** written by tools/kitefall/blender/home.py: what each furnishing takes up (width, depth, height); nothing at all if it hangs or lies flat */\nexport const HOME: Record<string, [number, number, number]> = {\n'+''.join(f'  {k}: [{a}, {b}, {round(c,2)}],\n' for k,(a,b,c) in D.items())+'};\n')
