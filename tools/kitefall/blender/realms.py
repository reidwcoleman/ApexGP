"""The great things of Kitefall's realms: towers, trees, ships, islands in the air (part of kit.py's run).
Ground at y 0, middle at the origin. Whatever is drawn is given something to stand on or bump into at the same time (COL): boxes along the axes,
upright drums, and ramps. A tall thing has a clear shaft up its middle, for the wind to carry people up (realms.ts puts it there)."""
from kitlib import *
import math
S=slot
S('rst','stone',0xd8cfbd); S('rst2','stone',0xb7ad9c); S('rstd','stone',0x8a8378); S('rmoss','leaves',0x7f9a45); S('rbrs','plain',0xe0a63e,0,.45); S('rbrd','plain',0xa8682a,0,.5); S('rver','ribs',0x4fae98,0,.2); S('riron','plate',0x3d464e,0,.4); S('rcream','plaster',0xf3e6cc)
S('gcy','plain',0x4fe6ff,0,0,1.5); S('gmg','plain',0xff5ad0,0,0,1.3); S('gam','plain',0xffb648,0,0,1.4); S('gvi','plain',0xa77bff,0,0,1.3); S('glv','plain',0xff5a1a,0,0,2.2); S('ggr','plain',0x7dffb0,0,0,1.1)
S('ice','plain',0xbfe6f7,0,.25,.06); S('ice2','plain',0x8fcdf0,0,.3,.1); S('iced','plain',0x4d9ed6,0,.3,.12); S('snw','plain',0xf6faff)
S('shst','plain',0xf3ead6); S('shg','plain',0xffd9a0,0,0,.55); S('shsp','plain',0xfff6e6); S('snd','stone',0xe9c98f); S('snd2','stone',0xd3a765); S('gld','plain',0xffc93c,0,.55,.12); S('lapis','plain',0x2f6fd0)
S('bas','strata',0x4a4550); S('bas2','strata',0x5f5866); S('hull','planks',0x7a4f32); S('hull2','planks',0x9b6a42); S('hulr','planks',0xb8432f); S('sail','cloth',0xf6ead0); S('rope','cloth',0xc9a46a)
S('cpk','plain',0xff8fc0); S('cwh','plain',0xfff8f0); S('cmt','plain',0x86e6cf); S('cyl','plain',0xffd95e); S('cvi','plain',0xb79bff); S('wafer','planks',0xe0a565)
S('crt','plain',0x1fc4c0,0,.3,.1); S('crm','plain',0xc93fe0,0,.3,.1); S('crb','plain',0x4a6cf0,0,.3,.1); S('tcw','plate',0xeef2f5,0,.2); S('tcd','plate',0x39434e,0,.35); S('tco','plain',0xff8a2b)
S('lfe','leaves',0x3fa35c,0,0,0,.03); S('lfe2','leaves',0x6cc05a,0,0,0,.03); S('bke','bark',0x8b6345); S('bke2','bark',0xa87d58); S('pkl','leaves',0xf79cc4,0,0,0,.03); S('pkl2','leaves',0xffc4dc,0,0,0,.03)
S('lacq','wood',0xc53a2c); S('jade','tiles',0x2f7f72); S('rkp','strata',0x8c7fa6); S('rkg','strata',0xb0a58f); S('grs','leaves',0x74c24a); S('skyg','plate',0x5fa8d6,0,.55); S('skyg2','plate',0x2f5f86,0,.55); S('skw','plain',0xf2f5f7); S('hut','plaster',0xffffff,1); S('rtin','plain',0xffffff,1); S('rcl','cloth',0xffffff,1)
COL={}; RAD={}
def L(n,ao=3.0): p=Part(n); p.aod=ao; COL[n]=[]; p.C=COL[n]; return p
def cb(p,x0,y0,z0,x1,y1,z1): p.C.append([0,(x0+x1)/2,y0,(z0+z1)/2,abs(x1-x0)/2,y1-y0,abs(z1-z0)/2])
def cc(p,x,y,z,r,h): p.C.append([3,x,y,z,r,h])
def cr(p,x0,y0,z0,x1,y1,z1,d): p.C.append([1,(x0+x1)/2,y0,(z0+z1)/2,(x1-x0)/2,y1-y0,(z1-z0)/2,d])
def bx(p,x0,y0,z0,x1,y1,z1,s,b=.06,col=True,**k): p.box(x0,y0,z0,x1,y1,z1,s,b,far=True,**k); col and cb(p,x0,y0,z0,x1,y1,z1); return p
def hexa(p,V,s,far=True,shade=1):
    """a solid of eight corners: bottom four, then top four, both the same way round"""
    bm=bmesh.new(); v=[bm.verts.new(q) for q in V]
    for f in((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)): bm.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update()
    def uv(q,n): a=max(range(3),key=lambda i:abs(n[i])); u,w=[(2,1),(0,2),(0,1)][a]; return (q[u],q[w])
    o=p.add(bm,s,uv,shade=shade,smooth=None)
    if far: p.far.append(o)
def wall(p,r,y0,y1,th,s,gaps=(),seg=40,r1=None,trim=None,col=True,far=True):
    """a round wall with openings: (angle, half width in metres, height, sill). r1: its radius at the top"""
    r1=r if r1 is None else r1
    def R(y): return r+(r1-r)*(y-y0)/(y1-y0)
    def pan(a0,a1,b0,b1,s,rt=0):
        V=[]
        for y in(b0,b1):
            for a,q in((a0,rt),(a1,rt),(a1,-th),(a0,-th)): V.append((math.cos(a)*(R(y)+q),y,math.sin(a)*(R(y)+q)))
        hexa(p,V,s,far)
        if col:
            m=(a0+a1)/2; ln=(a1-a0)*r; n=max(1,round(ln/1.3)); yy=[b0+(b1-b0)*i/max(1,round((b1-b0)/5 if r1!=r else 1)) for i in range(max(1,round((b1-b0)/5 if r1!=r else 1))+1)]
            for u,w in zip(yy,yy[1:]):
                q=R((u+w)/2)-th/2
                for i in range(n): a=a0+(a1-a0)*(i+.5)/n; hx=abs(math.cos(a))*th/2+abs(math.sin(a))*ln/n/2; hz=abs(math.sin(a))*th/2+abs(math.cos(a))*ln/n/2; p.C.append([0,math.cos(a)*q,u,math.sin(a)*q,hx,w-u,hz])
    cuts=[i*2*pi/seg for i in range(seg)]; G=[]
    for a,w,h,sill in gaps: d=w/r; G.append((a%(2*pi),d,h,sill))
    ed=[]
    for i in range(seg):
        a0,a1=cuts[i],cuts[i]+2*pi/seg; m=(a0+a1)/2; g=next((g for g in G if abs((m-g[0]+pi)%(2*pi)-pi)<g[1]),None)
        if not g: pan(a0,a1,y0,y1,s)
        else:
            if g[3]>y0+.01: pan(a0,a1,y0,g[3],s)
            if g[3]+g[2]<y1-.01: pan(a0,a1,g[3]+g[2],y1,s)
    if trim:
        for a,d,h,sill in G:
            n=math.ceil(2*d/(2*pi/seg)); 
            for q in(-1,1): e=a+q*(round(d/(2*pi/seg)-.5)+.5)*(2*pi/seg) ; x,z=math.cos(e)*(r+.06),math.sin(e)*(r+.06); p.at(x,sill,z,-e).box(-th-.12,0,-.16,.14,h+.3,.16,trim,.04,far=True).end()
def deck(p,y,r,s,hole=0,th=.35,seg=36,skip=None,rim=None,col=True):
    """a round floor whose top is at y, open in the middle"""
    p.lathe([(r,y-th),(r,y),(max(hole,.001),y)],seg,s,far=True); p.lathe([(max(hole,.001),y-th),(r,y-th)],seg,s)
    if hole: p.lathe([(hole,y),(hole,y-th)],max(12,seg//2),s)
    if rim: p.lathe([(r-.18,y),(r-.18,y+1.0),(r+.05,y+1.0),(r+.05,y)],seg,rim,far=True)
    if not col: return
    st=1.0 if r<14 else 1.6; n=math.ceil(r/st)
    for j in range(-n,n):
        z=(j+.5)*st; e=min(abs(j*st),abs((j+1)*st)); w=math.sqrt(max(0,r*r-z*z))
        if w<.4: continue
        q=math.sqrt(max(0,hole*hole-z*z)) if hole and abs(z)<hole else 0
        for a,b in(((-w,-q),(q,w)) if q else ((-w,w),)): cb(p,a,y-th,j*st,b,y,(j+1)*st)
def cone(p,r,y0,y1,s,seg=32,r1=0,flare=.25,steps=3,col=True):
    n=6; p.lathe([(r*(1-t)**(1+flare)+r1*t,y0+(y1-y0)*t) for t in(i/n for i in range(n+1))],seg,s,far=True)
    if col:
        for i in range(steps): t=(i+.35)/steps; cc(p,0,y0+(y1-y0)*i/steps,0,max(.3,r*(1-t)**(1+flare)+r1*t),(y1-y0)/steps)
def dome(p,r,y,h,s,seg=32,gap=None,th=.3,col=True):
    n=8; p.lathe([(r*math.cos(i*pi/2/n),y+h*math.sin(i*pi/2/n)) for i in range(n+1)],seg,s,far=True); p.lathe([((r-th)*math.cos(i*pi/2/n),y+(h-th)*math.sin(i*pi/2/n)) for i in range(n,-1,-1)],seg//2,s)
    if col:
        for i in range(3):
            a0,a1=i*pi/6,(i+1)*pi/6; q=r*math.cos((a0+a1)/2); k=max(8,round(q*2*pi/1.4)); y0,y1=y+h*math.sin(a0),y+h*math.sin(a1)
            for j in range(k): a=(j+.5)*2*pi/k; hx=.25+abs(math.sin(a))*.5; hz=.25+abs(math.cos(a))*.5; p.C.append([0,math.cos(a)*q,y0,math.sin(a)*q,hx,y1-y0,hz])
def gear(p,r,n,th,s,hub,spoke=6,axis='z'):
    P=[]
    for i in range(n):
        for u,q in((-.32,.90),(-.22,1.0),(.22,1.0),(.32,.90)): a=(i+u+.5)*2*pi/n; P.append((math.cos(a)*r*q,math.sin(a)*r*q))
    bm=bmesh.new(); 
    def pl(y,rev):
        V=[bm.verts.new((x,z,y)) for x,z in P]; I=[bm.verts.new((math.cos(math.atan2(z,x))*r*.72,math.sin(math.atan2(z,x))*r*.72,y)) for x,z in P]; return V,I
    A,Ai=pl(-th/2,0); B,Bi=pl(th/2,0); m=len(P)
    for i in range(m): j=(i+1)%m; bm.faces.new((A[i],A[j],B[j],B[i])); bm.faces.new((Ai[j],Ai[i],Bi[i],Bi[j])); bm.faces.new((B[i],B[j],Bi[j],Bi[i])); bm.faces.new((A[j],A[i],Ai[i],Ai[j]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update(); o=p.add(bm,s,lambda v,n:(v.x,v.y) if abs(n.z)>.5 else (v.x+v.y,v.z),smooth=None); p.far.append(o)
    for i in range(spoke): p.at(0,0,0,0,0,i*2*pi/spoke).box(r*.12,-r*.055,-th*.35,r*.76,r*.055,th*.35,hub,.04,far=True).end()
    p.at(0,0,0,pi/2 if False else 0,pi/2).lathe([(0,-th*.8),(r*.17,-th*.8),(r*.2,-th*.6),(r*.2,th*.6),(r*.17,th*.8),(0,th*.8)],16,hub,far=True).end()
def spike(p,x,z,r,h,s,lean=(0,0),n=6,y=-1,tip=.25,far=True,col=True,a=None):
    """a crystal: a prism drawn to a point"""
    a=p.r.uniform(0,6) if a is None else a; bm=bmesh.new(); R=[]
    for t,q in((0,.78),(1-tip,1.0),(1,0.02)):
        cx,cz=x+lean[0]*h*t,z+lean[1]*h*t; R.append([bm.verts.new((cx+math.cos(a+k*2*pi/n)*r*q,y+(h-y)*t,cz+math.sin(a+k*2*pi/n)*r*q)) for k in range(n)])
    for u,w in zip(R,R[1:]):
        for k in range(n): bm.faces.new((u[k],w[k],w[(k+1)%n],u[(k+1)%n]))
    bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update(); o=p.add(bm,s,lambda v,n:(v.x+v.z,v.y),smooth=None)
    if far: p.far.append(o)
    if col:
        for i in range(3): t=(i+.5)/3; cc(p,x+lean[0]*h*t,y+(h-y)*i/3,z+lean[1]*h*t,r*(.92 if i<2 else .6),(h-y)/3)
def blob(p,x,y,z,r,s,d=2,f=None,flat=False): p.ball(x,y,z,r,s,d,f=f,far=True,flat=flat)
def rough(k,a=.14,f=2.2): 
    o=(k*1.7,k*2.3,k*.9)
    def g(n): return 1+a*(math.sin(n.x*f*2+o[0])*math.cos(n.z*f*2.3+o[1])+.6*math.sin(n.y*f*3+o[2]+n.x*2))
    return g
def rnd(n,f):
    for i in range(n): f(i*2*pi/n,i)
def spiral(p,r,w,y0,y1,s,a0=0,dr=1,rise=.36,run=.62,rail=None):
    """steps winding up a round wall, each a slab that can be stood on"""
    n=round((y1-y0)/rise); da=run/r*dr
    for i in range(n):
        a=a0+i*da; y=y0+(i+1)*rise; ca,sa=math.cos(a),math.sin(a); p.at(ca*r,y,sa*r,-a).box(-w/2,-.3,-run*.62,w/2,0,run*.62,s,.03,far=i%2==0).end(); hx=abs(ca)*w/2+abs(sa)*run*.6; hz=abs(sa)*w/2+abs(ca)*run*.6; p.C.append([0,ca*r,y-.3,sa*r,hx,.3,hz])
    return a0+n*da
# ================================================================ Cogspire: a tower that is a clock, and workshops like drums and wheels
p=L('clocktw'); Q=[(i*pi/2+pi/4*0,1.9,4.2,0) for i in range(4)]
p.lathe([(15,-2),(15,.4),(13.6,.7),(13.6,1.0),(12.6,1.0)],8,'rst2',far=True) if False else None
wall(p,11,0,20,1.0,'rst',Q,40,r1=9.6,trim='rbrd'); wall(p,9.4,20,44,.9,'rcream',[(a,1.7,3.6,20) for a,_,_,_ in Q],36,r1=8.2,trim='rbrs'); wall(p,8.2,44,60,.8,'rst',[(a+pi/4,1.5,3.4,44) for a,_,_,_ in Q],32,r1=8.2,trim='rbrd')
for y,r in((20,12.6),(44,11.2),(60,11.0)): deck(p,y,r,'hullf' if 'hullf' in SI else 'rst2',2.6,.5,36,rim='rbrs')
for y in(9.6,): deck(p,y,10.2,'hull2',2.6,.35)
rnd(16,lambda a,i:p.at(math.cos(a)*11.4,17,math.sin(a)*11.4,-a).ext([(-1.2,0),(1.2,2.9),(-1.2,2.9)],-.25,.25,'rbrd',.04,far=True).end())
rnd(8,lambda a,i:p.at(0,0,0,-a-pi/8).box(9.9,0,-.7,12.2,17,.7,'rst2',.12,far=True).end())
rnd(8,lambda a,i:bx(p,math.cos(a+pi/8)*10-.35,60,math.sin(a+pi/8)*10-.35,math.cos(a+pi/8)*10+.35,66,math.sin(a+pi/8)*10+.35,'rbrs'))
cone_y=66; p.lathe([(11.2,66),(11.4,66.6),(10.6,67)],32,'rbrd',far=True); p.at(0,66.6,0); cone(p,10.8,0,17,'rver',16,.25,.35,4); [p.C.__setitem__(i,[c[0],c[1],c[2]+66.6,*c[3:]]) for i,c in enumerate(p.C) if i>=len(p.C)-4]; p.end(); p.lathe([(.28,82),(.3,84),(1.1,85),(.3,86),(.1,94)],12,'rbrs',far=True)
for a in range(4):
    p.at(0,52,0,a*pi/2); p.at(0,0,8.35,0,pi/2).lathe([(0,0),(5.2,0),(5.6,.25),(5.6,.75),(5.0,.75),(5.0,.5),(0,.5)],36,'rbrs',far=True).end(); p.at(0,0,8.9,0,pi/2).lathe([(4.9,0),(0,.02)],36,'gam',far=True).end(); [p.at(0,0,8.95,0,0,i*pi/6).box(-.16,3.7,0,.16,4.6,.1,'riron',0,far=True).end() for i in range(12)]; p.at(0,0,9.05,0,0,-1.0).box(-.2,-.6,0,.2,4.1,.12,'riron',0,far=True).end(); p.at(0,0,9.1,0,0,.7).box(-.26,-.6,0,.26,2.9,.12,'riron',0,far=True).end(); p.end()
for x,z in((8.4,8.4),(-8.4,-8.4)): p.tube([(x,0,z,.55),(x,30,z,.55),(x*.8,34,z*.8,.55)],10,'rbrd',far=True); cc(p,x,0,z,.55,30)
p=L('gearA'); gear(p,7.5,18,1.1,'rbrs','rbrd'); p=L('gearB'); gear(p,4.6,12,.9,'rbrd','rbrs',5); p=L('gearC'); gear(p,10,22,.8,'rver','rbrs',8)
def drum(n,r,h,fl,cap):
    p=L(n); D=[(0,1.2,2.8,0),(pi,1.2,2.8,0)]; W=[(a,.9,1.5,1.1) for a in(pi/2-.5,pi/2+.5,3*pi/2-.5,3*pi/2+.5)]
    deck(p,.12,r+.5,'rst2',0,.6,28)
    for f in range(fl):
        y=f*4.2+.12; wall(p,r,y,y+4.2,.35,'brick' if f==0 else 'rcream',(D if f==0 else [(pi/2,1.2,2.6,y)])+[(a,w,hh,y+s) for a,w,hh,s in W],28,trim='rbrd'); deck(p,y+4.2,r+(.9 if f<fl-1 else .3),'hull2',1.9 if f<fl-1 or cap=='open' else 0,.3,28,rim='rbrs' if f<fl-1 or cap=='open' else None)
    y=fl*4.2+.12
    if cap=='dome': dome(p,r,y,r*.72,'rver',24); p.lathe([(.8,y+r*.7),(.8,y+r*.7+1.4),(0,y+r*.7+2.4)],10,'rbrs',far=True)
    elif cap=='gear': p.at(0,y+.55,0,0,pi/2); gear(p,r+1.8,16,.7,'rbrs','rbrd'); p.end(); deck(p,y+.95,r+1.2,'rbrd',0,.3)
    for a in(.8,2.4,4.0,5.5): p.tube([(math.cos(a)*(r+.25),0,math.sin(a)*(r+.25),.16),(math.cos(a)*(r+.25),y+.3,math.sin(a)*(r+.25),.16)],7,'rbrs',far=True)
    x,z=math.cos(1.2)*r*.8,math.sin(1.2)*r*.8; p.tube([(x,y-1,z,.5),(x,y+4,z,.45),(x,y+4.4,z,.65)],10,'rbrd',far=True)
S('brickx','brick',0xb9694f)
if 'brick' not in SI: S('brick','brick',0xb9694f)
drum('drum1',7,4.2,1,'dome'); drum('drum2',5.4,4.2,2,'gear'); drum('drum3',4.4,4.2,3,'open')
# ================================================================ Brightwater: towers that are towers
def sky(n,tiers,g1,g2,spire,round_=False):
    """tiers: (half x, half z, y0, y1). Open at the foot: pillars, and the shaft of a lift"""
    p=L(n); hx,hz,_,_=tiers[0]
    for x in(-hx+1,0,hx-1):
        for z in(-hz+1,0,hz-1): (x or z) and bx(p,x-.6,0,z-.6,x+.6,6.4,z+.6,'skw')
    bx(p,-hx,-.6,-hz,hx,.1,hz,'rst2')
    for i,(a,b,y0,y1) in enumerate(tiers):
        y0=max(6.4,y0); hole=2.3 if i==0 and False else 0
        if not round_: bx(p,-a,y0,-b,a,y1,b,g1 if i%2==0 else g2,.0)
        else: p.lathe([(a,y0),(a,y1),(0,y1)],32,g1 if i%2==0 else g2,far=True); cc(p,0,y0,0,a,y1-y0)
        f=3.6; k=0; y=y0
        while y<y1-.5:
            if not round_: p.box(-a-.14,y,-b-.14,a+.14,y+.62,b+.14,'skw',0,far=k%3==0)
            else: p.lathe([(a,y),(a+.5,y+.1),(a+.5,y+.6),(a,y+.7)],32,'skw',far=k%3==0)
            y+=f; k+=1
        if not round_:
            for q in range(1,int(a/2.2)): 
                for s in(-1,1): p.box(s*q*2.2-.13,y0,-b-.2,s*q*2.2+.13,y1,b+.2,'skw',0)
            for q in range(1,int(b/2.2)):
                for s in(-1,1): p.box(-a-.2,y0,s*q*2.2-.13,a+.2,y1,s*q*2.2+.13,'skw',0)
            for s,t in((-1,-1),(1,-1),(-1,1),(1,1)): p.box(s*a-.4,y0,t*b-.4,s*a+.4,y1+.2,t*b+.4,'skw',.05,far=True)
            for u,v,w,x in((-a,-b,a,-b+.3),(-a,b-.3,a,b),(-a,-b,-a+.3,b),(a-.3,-b,a,b)): p.box(u,y1,v,w,y1+.9,x,'skw',.03,far=True)
        else: p.lathe([(a-.3,y1),(a-.3,y1+.9),(a,y1+.9),(a,y1)],32,'skw',far=True)
    a,b,y0,y1=tiers[-1]; 
    if spire: p.tube([(0,y1,0,1.1),(0,y1+spire*.5,0,.5),(0,y1+spire,0,.08)],8,'skw',far=True); [p.lathe([(1.6-i*.35,y1+spire*(.18+i*.2)),(1.7-i*.35,y1+spire*(.18+i*.2)+.4)],16,'gmg',far=True) for i in range(3)]; cc(p,0,y1,0,.9,spire*.6)
    return p
p=sky('sky1',[(12,12,0,46),(9,9,46,84),(6,6,84,112)],'skyg','skyg2',30)
for s in(-1,1): p.box(s*12.3-.15,8,-.5,s*12.3+.15,44,.5,'gcy',0,far=True); p.box(-.5,48,s*9.3-.15,.5,82,s*9.3+.15,'gmg',0,far=True)
p=sky('sky2',[(10,10,0,40),(8.5,8.5,40,66),(6.5,6.5,66,78)],'skyg2','skyg',14,True)
p=sky('sky3',[(14,10,0,18),(11,8,18,32),(8,6,32,46),(5,4,46,58)],'tcw','skyg',0)
for (a,b,_,y) in[(14,10,0,18),(11,8,0,32),(8,6,0,46)]: [blob(p,s*(a-1.3),y+.9,z,(1.2,1.0,1.4),'lfe2' if i%2 else 'lfe',1) for i,z in enumerate((-b*.6,0,b*.6)) for s in(-1,1)]
p=L('sky4')
for s in(-1,1): bx(p,s*11-5,6.4,-7,s*11+5,62-6*s,7,'skyg' if s>0 else 'skyg2',0); [p.box(s*11-5.15,6.4+i*3.6,-7.15,s*11+5.15,7+i*3.6,7.15,'skw',0,far=i%3==0) for i in range(int((55-6*s)/3.6))]; [bx(p,s*11+x-.5,0,z-.5,s*11+x+.5,6.4,z+.5,'skw') for x in(-4,4) for z in(-6,6)]
bx(p,-6.2,40,-3,6.2,41,3,'skw'); bx(p,-6.2,44.6,-3,6.2,45,3,'skw'); [p.box(-6.2,41,z-.05,6.2,44.6,z+.05,'gcy',0,far=True) for z in(-2.95,2.95)]; bx(p,-16.5,-.6,-7.5,16.5,.1,7.5,'rst2')
p=L('holo'); 
for i in range(9): t=i/8; r=2.6*math.sin(pi*(t*.85+.12))**.8; p.at(-7+t*13,math.sin(t*4)*1.2,0,0,0,pi/2).lathe([(max(.1,r-.12),-.12),(r,-.12),(r,.12),(max(.1,r-.12),.12)],18,'gcy' if i%2 else 'gmg',far=True).end()
p.ext([(5.6,.2),(9.6,3.6),(8.4,.2),(9.6,-3.0)],-.1,.1,'gmg',0,far=True); p.ext([(-1.5,3),(2.5,2.6),(1.8,6.4)],-.1,.1,'gcy',0,far=True); blob(p,-5.6,.9,1.35,.35,'cwh',1); blob(p,-5.6,.9,-1.35,.35,'cwh',1)
# ================================================================ Starfall: land that let go of the ground
def isle(n,r,dep,seed):
    p=L(n); q=random.Random(seed); f=rough(seed,.1,1.6); seg=34; rows=[]
    prof=[(1.0,0),(1.03,-.9),(.93,-2.4),(.74,-dep*.34),(.5,-dep*.62),(.24,-dep*.86),(.03,-dep)]
    bm=bmesh.new()
    for k,(a,y) in enumerate(prof): rows.append([bm.verts.new((math.cos(t)*r*a*(1+.10*math.sin(t*3+seed)+.06*math.sin(t*7+k*1.3+seed)),y+(math.sin(t*5+k)*dep*.03 if k>1 else 0),math.sin(t)*r*a*(1+.10*math.sin(t*3+seed)+.06*math.sin(t*7+k*1.3+seed)))) for t in(i*2*pi/seg for i in range(seg))])
    for u,w in zip(rows,rows[1:]):
        for i in range(seg): bm.faces.new((u[i],u[(i+1)%seg],w[(i+1)%seg],w[i]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update(); 
    if sum((g.normal.dot(g.calc_center_median()) for g in bm.faces))<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
    o=p.add(bm,'rkp',lambda v,n:((v.z if abs(n.x)>abs(n.z) else v.x),v.y),smooth=None); p.far.append(o)
    bm=bmesh.new(); m=bm.verts.new((0,.05,0)); T=[bm.verts.new((math.cos(t)*r*1.03*(1+.10*math.sin(t*3+seed)+.06*math.sin(t*7+seed)),.04,math.sin(t)*r*1.03*(1+.10*math.sin(t*3+seed)+.06*math.sin(t*7+seed)))) for t in(i*2*pi/seg for i in range(seg))]; D=[bm.verts.new((v.co.x*1.01,-.75-.5*(i%3==0),v.co.z*1.01)) for i,v in enumerate(T)]
    for i in range(seg): j=(i+1)%seg; bm.faces.new((m,T[j],T[i])); bm.faces.new((T[i],T[j],D[j],D[i]))
    bm.normal_update()
    if bm.faces[:][0].normal.y<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
    o=p.add(bm,'grs',lambda v,n:(v.x,v.z),smooth=True); p.far.append(o)
    st=1.6; k=math.ceil(r*1.2/st)
    for j in range(-k,k):
        z=(j+.5)*st; xs=[x*.4 for x in range(int(-r*3),int(r*3)) if math.hypot(x*.4,z)<r*(1+.10*math.sin(math.atan2(z,x*.4)*3+seed)+.06*math.sin(math.atan2(z,x*.4)*7+seed))]
        if len(xs)>2: cb(p,min(xs),-2.2,j*st,max(xs),.05,(j+1)*st)
    cc(p,0,-dep*.45,0,r*.68,dep*.45-2.2); cc(p,0,-dep*.8,0,r*.36,dep*.36)
    for i in range(7 if r>15 else 4): a=q.uniform(0,6.28); spike(p,math.cos(a)*r*.45,math.sin(a)*r*.45,q.uniform(.6,1.3),1,'gvi',col=False,y=-dep*.6) if False else p.at(math.cos(a)*r*.55,-dep*.42,math.sin(a)*r*.55,a,pi+q.uniform(-.5,.5)).lathe([(q.uniform(.5,1.1),0),(q.uniform(.4,.8),2.2),(0,5+q.random()*3)],6,'gvi' if i%2 else 'gcy',far=True).end()
isle('isleA',26,30,3); isle('isleB',17,20,5); isle('isleC',10,13,9)
p=L('rift',1.5)   # a gate of old stone with something turning in it
for i in range(22):
    a=-pi/2+(i+.5)*2*pi/22; 
    if abs(a+pi/2)<.42 or abs(a-3*pi/2)<.42: continue
    p.at(math.cos(a)*9,10+math.sin(a)*9,0,0,0,a).box(-1.1,-1.32,-1.1,1.3,1.32,1.1,'rst2' if i%2 else 'rst',.12,far=True).box(-1.25,-.35,-1.15,-1.05,.35,1.15,'gvi',0,far=True).end(); x,y=math.cos(a)*9,10+math.sin(a)*9; cb(p,x-1.2,y-1.3,-1.1,x+1.2,y+1.3,1.1)
bx(p,-8,-1,-3,8,.9,3,'rst2'); bx(p,-6.4,.9,-2.2,6.4,1.4,2.2,'rst')
p=L('riftspin',1); 
for k in range(5):
    P=[]; [P.append((math.cos(k*1.257+t*.42)*(.5+t*.62),math.sin(k*1.257+t*.42)*(.5+t*.62),0,.10+.26*math.sin(t/12*pi))) for t in range(12)]; p.tube(P,5,('gvi','gcy','gmg','gvi','gcy')[k],far=True)
p.at(0,0,0,0,pi/2).lathe([(7.4,-.02),(0,-.021)],28,'gvi',far=True).lathe([(0,.02),(7.4,.021)],28,'gvi',far=True).end() if False else None
# ================================================================ Frostholm: a palace of ice, and domes of snow
p=L('icepal'); D=[(i*pi/2,2.0,5,0) for i in range(4)]
wall(p,14,0,13,1.2,'ice2',D,32,r1=12.6,trim='snw'); deck(p,.1,16,'snw',0,1,32); deck(p,7,12.4,'ice',3,.4,32); deck(p,13,14.6,'ice',3,.6,32,rim='snw'); wall(p,8,13,30,.9,'ice',[(a+pi/4,1.6,4,13) for a,_,_,_ in D],24,r1=6.4,trim='snw'); deck(p,30,8.4,'ice2',2.6,.5,24,rim='snw')
rnd(6,lambda a,i:(bx(p,math.cos(a)*5.6-.4,30,math.sin(a)*5.6-.4,math.cos(a)*5.6+.4,36,math.sin(a)*5.6+.4,'ice2')))
for i,(r,h) in enumerate(((6.6,68),)): p.at(0,36,0); spike(p,0,0,r,32,'iced',n=8,y=0,tip=.86,col=False,a=.39); p.end(); cc(p,0,36,0,6,8); cc(p,0,44,0,4,10); cc(p,0,54,0,2,10)
rnd(12,lambda a,i:spike(p,math.cos(a+.26)*(15.6+(i%2)*2),math.sin(a+.26)*(15.6+(i%2)*2),1.9-.5*(i%2),(26,15,20,12)[i%4],('ice','iced','ice2')[i%3],(math.cos(a+.26)*.12,math.sin(a+.26)*.12)))
rnd(8,lambda a,i:p.at(0,13,0).at(0,0,0).end().end() and None or spike(p,math.cos(a)*11.5,math.sin(a)*11.5,1.0,10+3*(i%2),'ice2',y=0,col=False) if False else None)
rnd(8,lambda a,i:p.at(math.cos(a+.39)*13.6,13,math.sin(a+.39)*13.6).lathe([(1.0,0),(.8,6),(0,10+2*(i%2))],6,'iced' if i%2 else 'ice2',far=True).end())
p=L('igloo',1.5); 
n=8; R=5.2
for j in range(6):
    a0,a1=j*pi/2/6.4,(j+1)*pi/2/6.4
    for i in range(18):
        t0=(i+.5*(j%2))*2*pi/18; t1=t0+2*pi/18-.03; m=(t0+t1)/2
        if j<3 and abs((m+pi)%(2*pi)-pi)<.30: continue
        V=[(math.cos(t)*R*q*math.cos(a),R*q*math.sin(a),math.sin(t)*R*q*math.cos(a)) for a in(a0+.01,a1-.01) for t,q in((t0,1),(t1,1),(t1,.9),(t0,.9))]; hexa(p,V,'snw' if (i+j)%3 else 'ice',far=True)
p.lathe([(1.4,R*.96),(0,R*1.03)],12,'snw',far=True)
for j,(y0,y1,q) in enumerate(((0,2.2,5.0),(2.2,3.8,4.1),(3.8,4.9,2.6))):
    k=round(q*2*pi/1.2)
    for i in range(k):
        a=(i+.5)*2*pi/k
        if j==0 and abs((a+pi)%(2*pi)-pi)<.28: continue
        p.C.append([0,math.cos(a)*q,y0,math.sin(a)*q,.25+abs(math.sin(a))*.45,y1-y0,.25+abs(math.cos(a))*.45])
cc(p,0,4.9,0,2,.3); [bx(p,4.6,0,s*1.35-.2,7.6,2.3,s*1.35+.2,'ice') for s in(-1,1)]; p.at(7.6,2.2,0,-pi/2).at(0,0,0).lathe([(0,0)],3,'ice') if False else bx(p,4.4,2.2,-1.6,7.6,2.7,1.6,'snw'); p.lathe([(5.4,-.6),(5.4,.06),(0,.06)],20,'rcl' if False else 'snw'); 
p=L('icearch',2); [spike(p,s*7,0,2.2,22,'iced' if s<0 else 'ice2',(-s*.2,0)) for s in(-1,1)]; [spike(p,s*(9.5+i),(i-1)*2.4,1.1,8+i*2,'ice',(s*.15,0)) for s in(-1,1) for i in range(3)]
# ================================================================ Greywatch: the great tower
p=L('donjon'); W=9
def sq(p,h,y0,y1,th,s,gaps):
    """four walls; gaps: (side 0 +z 1 +x 2 -z 3 -x, along, half width, height, sill)"""
    for d in range(4):
        G=sorted([g for g in gaps if g[0]==d],key=lambda g:g[1]); x=-h
        def put(a,b,u,v):
            if b-a<.02 or v-u<.02: return
            if d==0: bx(p,a,u,h-th,b,v,h,s,.03)
            elif d==2: bx(p,a,u,-h,b,v,-h+th,s,.03)
            elif d==1: bx(p,h-th,u,a,h,v,b,s,.03)
            else: bx(p,-h,u,a,-h+th,v,b,s,.03)
        for _,c,w,hh,sill in G: put(x,c-w,y0,y1); put(c-w,c+w,y0,sill); put(c-w,c+w,sill+hh,y1); x=c+w
        put(x,h,y0,y1)
def sdeck(p,y,h,s,hole=0,th=.4):
    if not hole: bx(p,-h,y-th,-h,h,y,h,s,.02); return
    for a in((-h,-h,h,-hole),(-h,hole,h,h),(-h,-hole,-hole,hole),(hole,-hole,h,hole)): bx(p,a[0],y-th,a[1],a[2],y,a[3],s,.02)
def merl(p,y,h,s,n=6):
    for i in range(n):
        a=-h+(i+.5)*2*h/n; w=h/n*.62
        for x,z in((a,h),(a,-h),(h,a),(-h,a)): bx(p,x-(w if abs(z)==h else .35),y,z-(.35 if abs(z)==h else w),x+(w if abs(z)==h else .35),y+1.7,z+(.35 if abs(z)==h else w),s,.05)
sq(p,W,0,16,1.2,'rst',[(d,0,1.8,4.4,0) for d in range(4)]+[(d,x,.6,2.6,9.5) for d in range(4) for x in(-5,5)]); sdeck(p,8,W-1.1,'hull2',2.3); sdeck(p,16,W+.9,'rst2',2.3); merl(p,16,W+.7,'rst')
sq(p,6.4,16,34,1.0,'rst2',[(d,0,1.3,3.2,16) for d in range(4)]+[(d,0,.6,2.6,26) for d in range(4)]); sdeck(p,25,5.5,'hull2',2.3); sdeck(p,34,7.6,'rst',2.3); merl(p,34,7.4,'rst2',5)
for s in(-1,1):
    for t in(-1,1): p.at(s*W,0,t*W).lathe([(2.6,-2),(2.4,20),(3.1,21),(3.1,22.4)],14,'rst2',far=True).lathe([(3.5,22.2),(1.6,27),(0,32)],14,'lapis',far=True).end(); cc(p,s*W,0,t*W,2.5,22); cc(p,s*W,22,t*W,2.2,5)
[bx(p,s*5.6-.5,34,t*5.6-.5,s*5.6+.5,40,t*5.6+.5,'rst') for s in(-1,1) for t in(-1,1)]; p.at(0,40,0); p.lathe([(9.6,0),(9.2,.5),(4.6,8),(1.4,15),(0,20)],4,'lapis',far=True); p.end(); cc(p,0,40,0,6,5); cc(p,0,45,0,3.6,6); p.tube([(0,59,0,.16),(0,68,0,.1)],6,'riron',far=True); p.ext([(0,63),(5.5,64.5),(0,67)],-.05,.05,'hulr',0,far=True)
for d in range(4): p.at(0,0,0,d*pi/2).ext([(-1.6,27.5),(0,26.2),(1.6,27.5),(1.6,33),(-1.6,33)],6.45,6.6,'hulr',0,far=True).ext([(-.8,30),(0,29),(.8,30),(0,31.6)],6.6,6.68,'gld',0,far=True).end()
# ================================================================ Elderbough: one tree, and a village in it
def tree(n,R,Ht,plats,can,hol,sd,leaf=('lfe','lfe2'),bk='bke'):
    p=L(n); q=random.Random(sd); seg=28
    def rad(y): t=y/Ht; return R*(1.0-.62*t**.7)+R*.55*math.exp(-y/(R*.42))
    rows=[]; bm=bmesh.new(); ys=[-3]+[Ht*i/12 for i in range(13)]
    for y in ys: rows.append([bm.verts.new((math.cos(t)*rad(max(0,y))*(1+.09*math.sin(t*7+y*.05)+.05*math.sin(t*3+sd)),y,math.sin(t)*rad(max(0,y))*(1+.09*math.sin(t*7+y*.05)+.05*math.sin(t*3+sd)))) for t in(i*2*pi/seg for i in range(seg))])
    for k,(u,w) in enumerate(zip(rows,rows[1:])):
        for i in range(seg):
            m=(i+.5)*2*pi/seg
            if hol and ys[k+1]<=hol+.1 and k<=1 and min(abs((m-a+pi)%(2*pi)-pi) for a in(0,pi))<.2: continue
            bm.faces.new((u[i],w[i],w[(i+1)%seg],u[(i+1)%seg]))
    bm.normal_update(); o=p.add(bm,bk,lambda v,n:(math.atan2(v.z,v.x)*R,v.y),smooth=True); p.far.append(o)
    if hol:
        ir=rad(hol*.5)-1.5; y1=ys[2]; wall(p,ir,0,y1,.05,'bke2',[(0,rad(3)*.2,y1,0),(pi,rad(3)*.2,y1,0)],28,col=False); deck(p,.1,ir+1.4,'hull2',0,.3,24)
        k=round(rad(3)*2*pi/1.3)
        for i in range(k):
            a=(i+.5)*2*pi/k
            if min(abs((a-b+pi)%(2*pi)-pi) for b in(0,pi))>.2: p.C.append([0,math.cos(a)*(ir+.7),0,math.sin(a)*(ir+.7),.5+abs(math.sin(a))*.3,y1,.5+abs(math.cos(a))*.3])
        for i in range(2,12): r=rad(ys[i+0]); cc(p,0,ys[i],0,r*.96,ys[i+1]-ys[i])
    else:
        for i in range(1,13): cc(p,0,ys[i],0,rad(ys[i])*.95,ys[i+1]-ys[i] if i<12 else 1) 
    for i in range(9): a=i*.7+sd; r=rad(0); p.tube([(math.cos(a)*r*.8,2.6,math.sin(a)*r*.8,R*.2),(math.cos(a)*r*1.35,.9,math.sin(a)*r*1.35,R*.14),(math.cos(a)*r*1.9,-.8,math.sin(a)*r*1.9,R*.06)],7,bk,far=i%2==0) if not hol or min(abs((a-b+pi)%(2*pi)-pi) for b in(0,pi))>.4 else None
    for y,w in plats:
        r=rad(y); deck(p,y,r+w,'hull2',r-.3,.4,30,rim='bke2'); rnd(9,lambda a,i:p.tube([(math.cos(a)*(r+w*.8),y-.3,math.sin(a)*(r+w*.8),.2),(math.cos(a)*(r*.95),y-w*.9,math.sin(a)*(r*.95),.28)],6,bk,far=i%3==0))
    for (x,y,z,r) in can:
        f=rough(x+z,.10,2.4); blob(p,x,y,z,(r,r*.66,r),leaf[0] if (x+z)%2<1 else leaf[1],3,f); d=math.hypot(x,z); d>3 and p.tube([(0,Ht*.8,0,R*.3),(x*.5,(Ht*.8+y)/2,z*.5,R*.2),(x*.86,y-r*.3,z*.86,R*.1)],8,bk,far=True)
    return p,rad
import itertools
C0=[(0,70,0,20)]+[(math.cos(a)*22,60+5*math.sin(a*2.3),math.sin(a)*22,14) for a in(i*2*pi/7 for i in range(7))]+[(math.cos(a+.4)*12,80,math.sin(a+.4)*12,11) for a in(i*2*pi/4 for i in range(4))]
tree('elder',8.5,62,[(15,6),(29,5.5),(43,5)],C0,9,2)
tree('elderS',3.0,24,[(11,4)],[(0,27,0,8)]+[(math.cos(a)*7,23,math.sin(a)*7,5.5) for a in(i*2*pi/4+.5 for i in range(4))],0,5)
tree('blossom',4.2,26,[(12,4)],[(0,31,0,11)]+[(math.cos(a)*11,26+2*math.sin(a*3),math.sin(a)*11,8) for a in(i*2*pi/6 for i in range(6))],0,7,('pkl','pkl2'),'bke2')
p=L('pod',1.2)   # a house like a seed: hangs, or stands on a platform
wall(p,3.0,.5,3.4,.25,'hull2',[(0,.9,2.4,.5),(pi*.6,.6,1.0,1.6),(pi*1.4,.6,1.0,1.6)],24,r1=3.0,trim='bke'); deck(p,.5,3.1,'hull2',0,.3,20); p.lathe([(0,-.9),(1.6,-.5),(3.1,.3),(3.15,.5)],20,'bke2',far=True); p.lathe([(3.9,3.1),(3.0,4.4),(1.4,5.8),(.3,6.8),(0,7.6)],20,'rtin',far=True); p.lathe([(3.0,3.3),(3.9,3.1)],20,'bke'); cc(p,0,3.4,0,3.1,1.2); cc(p,0,4.6,0,1.8,1.4); cr(p,3.0,0,-.9,4.2,.5,.9,3); p.at(3.6,0,0).box(-.6,0,-.9,.6,.25,.9,'hull2',.03,far=True).end(); p.at(3.35,2.7,1.3).ball(0,0,0,.22,'gam',1).end()
# ================================================================ Glowcap Hollow: mushrooms the size of churches
def shroom(n,h,R,r,sd,skirt=True):
    p=L(n); lean=.04*(1 if sd%2 else -1); sg=26
    P=[(0+lean*h*t*t,-2+(h*.86+2)*t,0,r*(1.25-.5*t+.25*(1-t)**3)) for t in(i/7 for i in range(8))]; p.tube(P,18,'shst',far=True); [cc(p,P[i][0],P[i][1],0,P[i][3]*.92,P[i+1][1]-P[i][1]) for i in range(7)]; X=lean*h
    p.at(X,0,0); y=h*.80; dome_=[(R*.98,y-.2),(R*1.04,y+R*.06),(R*.98,y+R*.2),(R*.82,y+R*.36),(R*.55,y+R*.47),(R*.25,y+R*.51),(0,y+R*.52)]; p.lathe(dome_,34,'rtin',far=True); p.lathe([(r*.7,y+R*.04),(R*.6,y-R*.02),(R*.98,y-.2)][::1],34,'shg',far=True)
    for i in range(34): a=i*2*pi/34; p.at(0,0,0,-a).ext([(r*.8,y+R*.02),(R*.62,y-R*.055),(R*.97,y-.22),(R*.62,y+.0)],-.05,.05,'shst',0).end()
    q=random.Random(sd)
    for i in range(16): a=i*2.4; t=.16+.76*((i*.618)%1); k=min(range(6),key=lambda k:abs(dome_[k][0]-R*t)); yy=y+R*.52*math.sqrt(max(0,1-(t/1.06)**2.3)); blob(p,math.cos(a)*R*t,yy-.02,math.sin(a)*R*t,(R*.085*(1+.5*(i%3)),R*.03,R*.085*(1+.5*(i%3))),'shsp',1)
    if skirt: p.lathe([(r*.85,h*.62),(r*1.7,h*.55),(r*1.6,h*.52),(r*.85,h*.58)],20,'shst',far=True)
    p.end()
    # the cap: a stair of discs, so it can be stood on all over
    for t0,yy in((1.0,.10),(.9,.24),(.74,.36),(.52,.46),(.28,.51)): p.C.append([3,X,y+(-.02 if yy==.1 else R*(yy-.14)),0,R*t0,R*.14 if yy>.1 else R*.12])
    return p
shroom('shroomA',38,17,3.4,1); shroom('shroomB',22,11,2.2,2); shroom('shroomC',11,6.4,1.3,3); 
p=L('shroomhut',1.5); wall(p,4.4,0,4.6,.4,'shst',[(0,1.1,2.8,0),(pi*.55,.8,1.3,1.4),(pi*1.0,.8,1.3,1.4),(pi*1.45,.8,1.3,1.4)],28,r1=3.7,trim='bke2'); deck(p,.1,4.8,'hull2',0,.6,24); deck(p,4.6,4.2,'hull2',0,.3,24); D=[(7.0,4.0),(7.3,4.7),(6.7,6.0),(5.0,7.4),(2.6,8.3),(0,8.6)]; p.lathe(D,30,'rtin',far=True); p.lathe([(3.6,4.5),(7.0,4.0)],30,'shg',far=True)
for i in range(11): a=i*2.4; t=.2+.7*((i*.618)%1); blob(p,math.cos(a)*7*t,4.6+4.0*math.sqrt(1-(t*.96)**2),math.sin(a)*7*t,(.75,.25,.75),'shsp',1)
for r,y0,y1 in((6.9,4.4,5.9),(5.2,5.9,7.2),(2.8,7.2,8.3)): cc(p,0,y0,0,r,y1-y0)
p.tube([(-2,7,1.6,.4),(-2.3,9.6,1.6,.4),(-2.3,9.9,1.6,.55)],9,'bke2',far=True); p.at(4.7,3.2,0).ball(0,0,0,.2,'gam',1).end()
p=L('glowstalk',1); [p.tube([(math.cos(i*2.1)*.7,-.4,math.sin(i*2.1)*.7,.12),(math.cos(i*2.1)*1.0,h*.6,math.sin(i*2.1)*1.0,.09),(math.cos(i*2.1)*1.5,h,math.sin(i*2.1)*1.5,.06)],6,'shst',far=True) or p.at(math.cos(i*2.1)*1.5,h,math.sin(i*2.1)*1.5).lathe([(.75,-.15),(.7,.2),(.35,.5),(0,.6)],12,('gcy','ggr','gmg')[i%3],far=True).end() for i,h in enumerate((3.4,2.5,1.7))]
# ================================================================ Saffron Sands: the great pyramid, its cap off
p=L('pyra',4); T=8; B0=32; th=4.0; hole=2.6
for t in range(T):
    h=B0-t*3.5; y0,y1=t*th,(t+1)*th; s='snd' if t%2==0 else 'snd2'; cw=2.2
    if t<2:
        # a passage in from every side, and a chamber in the middle
        ch=9; 
        for sx in(-1,1):
            for sz in(-1,1): bx(p,*sorted((sx*cw,sx*h))[:1],y0,*sorted((sz*ch,sz*h))[:1],sorted((sx*cw,sx*h))[1],y1,sorted((sz*ch,sz*h))[1],s,.12) ; bx(p,sorted((sx*ch,sx*h))[0],y0,sorted((sz*cw,sz*ch))[0],sorted((sx*ch,sx*h))[1],y1,sorted((sz*cw,sz*ch))[1],s,.12)
        if t==1:
            for a in((-cw,ch,cw,h),(-cw,-h,cw,-ch),(ch,-cw,h,cw),(-h,-cw,-ch,cw)): bx(p,a[0],y0+1.2,a[1],a[2],y1,a[3],s,.05)
    else:
        for a in((-h,hole,h,h),(-h,-h,h,-hole),(hole,-hole,h,hole),(-h,-hole,-hole,hole)): bx(p,a[0],y0,a[1],a[2],y1,a[3],s,.12)
    p.box(-h-.15,y1-.5,-h-.15,h+.15,y1-.1,-h+.2,'gld' if t in(3,7) else 'rst',0,far=True); p.box(-h-.15,y1-.5,h-.2,h+.15,y1-.1,h+.15,'gld' if t in(3,7) else 'rst',0,far=True); p.box(-h-.15,y1-.5,-h,-h+.2,y1-.1,h,'gld' if t in(3,7) else 'rst',0,far=True); p.box(h-.2,y1-.5,-h,h+.15,y1-.1,h,'gld' if t in(3,7) else 'rst',0,far=True)
# stairs up two faces, over the passages from the second tier
for d in range(4):
    p.at(0,0,0,d*pi/2)
    for s in(-1,1): p.box(s*3.4-.5,8,B0-7.5-.1,s*3.4+.5,8.6,B0-6,'gld',.05)
    p.end()
def stairs(p,z0,y0,z1,y1,w,s):
    n=round((y1-y0)/.4)
    for d in(0,2):
        for i in range(n): t=i/n; z=z0+(z1-z0)*t; k=1 if d==0 else -1; p.box(-w,y0+(i+1)*.4-1.1,k*z,w,y0+(i+1)*.4,k*(z-(z0-z1)/n-.5),s,0,far=True)
    # (a ramp under the steps for feet)
    cr(p,-w,y0,z1,w,y1,z0,2); cr(p,-w,y0,-z0,w,y1,-z1,0)
stairs(p,B0+12,0,B0-T*3.5+3.4,T*th,3.0,'rst')
for s in(-1,1):
    for k in(-1,1): bx(p,s*3.7-.6,0,k*(B0+11),s*3.7+.6,2.4,k*(B0+13),'snd2',.1)
[p.box(min(x*8.98,x*8.8),1.4+i*1.6,min(q*2.6,q*8),max(x*8.98,x*8.8),2.2+i*1.6,max(q*2.6,q*8),('lapis','gld','lapis')[i],0) for x in(-1,1) for q in(-1,1) for i in range(3)]
for s_ in(-1,1): [bx(p,s_*2.6-.5,0,k*37-.6,s_*2.6+.5,5.6,k*37+.6,'snd2',.1) for k in(-1,1)]
p=L('pyracap',1); p.lathe([(5.2,0),(0,7.4)],4,'gld',far=True); p.lathe([(0,-.02),(5.2,0)],4,'gam',far=True); p.lathe([(0,7.8),(.5,8.4),(0,9.4)],6,'gcy',far=True); [p.at(0,0,0,i*pi/2+pi/4).at(0,2.6,2.42,0,-.62*0).ball(0,0,0,(.9,.5,.2),'gcy',1,far=True).end().end() for i in range(4)]
p=L('obelisk',1.5); bx(p,-2.2,-1,-2.2,2.2,1.2,2.2,'snd2'); p.at(0,1.2,0,pi/4).lathe([(1.95,0),(1.4,15),(0,18)],4,'snd',far=True).end(); cb(p,-1.2,1.2,-1.2,1.2,17,1.2); p.at(0,16.2,0,pi/4).lathe([(1.44,0),(0,3.1)],4,'gld',far=True).end(); [p.at(0,0,0,d*pi/2).box(-.35,4+i*2.2,1.3-i*.055,.35,5.1+i*2.2,1.42-i*.055,'lapis' if i%2 else 'gld',0).end() for d in range(4) for i in range(5)]
p=L('ahut',1.5); wall(p,5,0,3.4,.4,'hut',[(0,1.1,2.6,0),(pi/2,.7,1.1,1.3),(pi,.7,1.1,1.3),(3*pi/2,.7,1.1,1.3)],30,trim='lapis'); deck(p,.1,5.3,'snd2',0,.6,24); dome(p,5.2,3.4,4.2,'hut',28); p.lathe([(5.5,3.2),(5.5,3.7),(5.1,3.8)],28,'gld',far=True); p.lathe([(.5,7.4),(.5,8),(.9,8.6),(.2,9.4),(0,10.4)],10,'gld',far=True); cc(p,0,6.6,0,2.6,1.0)
# ================================================================ Petal Court: nine roofs, one over another
p=L('pagoda',2.5); y=0; h=9.0; bx(p,-12,-1,-12,12,.8,12,'rst2'); [cr(p,*c) for c in((-2.4,0,12,2.4,.8,14,2),(-2.4,0,-14,2.4,.8,-12,0),(12,0,-2.4,14,.8,2.4,3),(-14,0,-2.4,-12,.8,2.4,1))]; [p.at(0,0,0,d*pi/2).box(-2.4,0,12,2.4,.5,13.2,'rst',.03,far=True).end() for d in range(4)]
y=.8
def eave(p,y,h,o,s):
    """a roof that lifts at its corners"""
    for d in range(4):
        n=8; bm=bmesh.new(); A=[];B=[];Cc=[]
        for i in range(n+1): t=i/n*2-1; up=1.5*abs(t)**3.2; A.append(bm.verts.new((t*(h*.8),y+2.0,h*.8))); Cc.append(bm.verts.new((t*(h+o*.45),y+.62+up*.35,h+o*.45))); B.append(bm.verts.new((t*(h+o),y+up,h+o)))
        for u,w in((A,Cc),(Cc,B)):
            for i in range(n): bm.faces.new((u[i],w[i],w[i+1],u[i+1]))
        U=[bm.verts.new((v.co.x,v.co.y-.28,v.co.z-.05)) for v in B]
        for i in range(n): bm.faces.new((B[i],U[i],U[i+1],B[i+1]))
        bm.normal_update()
        if bm.faces[:][0].normal.y<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
        p.at(0,0,0,d*pi/2); o_=p.add(bm,'jade',lambda v,n:(v.x,v.z),smooth=True); p.far.append(o_); bm=bmesh.new(); V=[bm.verts.new(q) for q in((-(h*.8),y-.1,h*.8),(h*.8,y-.1,h*.8),(h+o,y+1.15,h+o),(-(h+o),y+1.15,h+o))]; bm.faces.new(V[::-1]); bm.normal_update(); (bm.faces[:][0].normal.y>0 and bmesh.ops.reverse_faces(bm,faces=bm.faces)); bm.normal_update(); p.add(bm,s,lambda v,n:(v.x,v.z),smooth=None); [p.ball(k*(h+o),y+1.0,h+o,.32,'gam',1,far=True) for k in(-1,1)]; p.end()
for t in range(8):
    fh=6.0-t*.18; g=[(d,0,1.5,3.4,y) for d in range(4)] if t<1 else [(d,0,2.0-(t*.1),2.6,y+.0) for d in range(4)]
    sq(p,h,y,y+fh,.5,'lacq' if t%2==0 else 'rcream',g+([(d,x,.7,1.4,y+1.2) for d in range(4) for x in(-h*.62,h*.62)] if t<5 else [])); 
    for sx in(-1,1):
        for sz in(-1,1): p.box(sx*h-.35,y,sz*h-.35,sx*h+.35,y+fh,sz*h+.35,'lacq',.05,far=True)
    if t: sdeck(p,y,h+1.6,'hull2',2.2,.35); [p.at(0,0,0,d*pi/2).box(-h-1.6,y+.85,h+1.45,h+1.6,y+1.0,h+1.6,'lacq',0,far=True).end() for d in range(4)]
    eave(p,y+fh-1.3,h,3.0-.12*t,'hull2'); y+=fh; h-=.72
sdeck(p,y,h+.9,'hull2',2.2,.35); [bx(p,s*(h-.4)-.3,y,q*(h-.4)-.3,s*(h-.4)+.3,y+4,q*(h-.4)+.3,'lacq') for s in(-1,1) for q in(-1,1)]; eave(p,y+3.2,h,2.4,'hull2'); p.at(0,y+5,0,pi/4).lathe([(4.2,0),(1.2,2.2),(0,3)],4,'jade',far=True).end(); cc(p,0,y+4,0,3.4,1.2); p.lathe([(.5,y+7),(.9,y+7.6),(.4,y+8.2),(.7,y+9),(.3,y+9.6),(.5,y+10.4),(0,y+13.5)],12,'gld',far=True); print('pagoda top deck',round(y,2)); PAG=y
p=L('redbridge',1.5); n=16
for i in range(n): t=(i+.5)/n; yy=3.0*math.sin(t*pi); x=-9+18*t; p.at(x,yy,0,0,0,math.atan2(3*pi/18*math.cos(t*pi),1)).box(-.62,-.22,-1.8,.62,0,1.8,'lacq',.02,far=True).end(); cb(p,x-.6,yy-.4,-1.8,x+.6,yy,1.8)
for s in(-1,1): p.tube([(-9+18*i/12,3*math.sin(i/12*pi)+1.1,s*1.7,.11) for i in range(13)],6,'lacq',far=True); [p.tube([(-9+18*i/8,3*math.sin(i/8*pi)-.2,s*1.7,.12),(-9+18*i/8,3*math.sin(i/8*pi)+1.4,s*1.7,.12)],6,'lacq',far=i%2==0) or p.ball(-9+18*i/8,3*math.sin(i/8*pi)+1.5,s*1.7,.18,'gld',1) for i in range(9)]
# ================================================================ Emberforge: basalt, and the smiths' great anvil
def basalt(n,sd,R,H,k):
    p=L(n,1.5); q=random.Random(sd)
    for i in range(k): 
        a=i*2.4; d=R*math.sqrt(i/k); h=H*(1-.75*d/R)*q.uniform(.75,1.1); r=q.uniform(1.0,1.5); x,z=math.cos(a)*d,math.sin(a)*d; p.at(x,0,z,q.random()).lathe([(r,-2),(r,h),(r*.9,h+.12),(0,h+.12)],6,'bas' if i%2 else 'bas2',far=True).end(); cc(p,x,-2,z,r*.94,h+2.1)
        i%5==0 and p.at(x,h*.55,z,q.random()).lathe([(r*1.02,0),(r*1.02,.4)],6,'glv').end()
basalt('basaltA',2,7,15,22); basalt('basaltB',6,4.4,7,11)
p=L('forge'); wall(p,11,0,9,1.6,'bas',[(0,2.4,5,0),(pi,2.4,5,0),(pi/2,1.0,1.6,3),(3*pi/2,1.0,1.6,3)],30,r1=9.4,trim='glv'); deck(p,.1,11.6,'bas2',0,1,28); dome(p,9.4,9,6.5,'bas2',28); deck(p,9,9,'bas2',2.4,.4,28); rnd(10,lambda a,i:spike(p,math.cos(a)*11.2,math.sin(a)*11.2,1.0,11+3*(i%2),'bas',(math.cos(a)*.1,math.sin(a)*.1),col=False) if abs(math.sin(a))>.35 else None); p.lathe([(3.4,14.4),(3.0,20),(3.8,21),(3.2,21)],16,'bas',far=True); p.lathe([(3.0,20.4),(0,20.41)],16,'glv',far=True); cc(p,0,14,0,3.2,7)
rnd(8,lambda a,i:p.at(0,0,0,-a-.39).box(9.6,4,-.14,11.6,8.6,.14,'glv',0,far=True).end())
p=L('anvilg',2); bx(p,-3.4,-1,-2.6,3.4,3,2.6,'bas2'); bx(p,-2,3,-1.6,2,6.4,1.6,'riron'); bx(p,-5,6.4,-2.4,5,10,2.4,'riron',.2); p.at(7.6,8.7,0,0,0,-pi/2).lathe([(1.9,-2.8),(1.2,.2),(0,2.6)],14,'riron',far=True).end(); cc(p,6.6,7.4,0,1.4,2.2); p.at(-1,17,0,.5,0,.5).box(-.55,-9,-.55,.55,4,.55,'bke2',.1,far=True).box(-3.6,3,-2,3.6,7.4,2,'rst2',.25,far=True).box(-3.8,4.6,-2.1,3.8,5.6,2.1,'rbrs',.05,far=True).end(); cb(p,-7,20,-2,1,24,2)
# ================================================================ The Leviathan: a ship too big for the sea
p=L('levi'); LN=46; dk=9.0
def hw(z): t=z/LN; return 10.5*max(0,(1-abs(t)**(2.6 if t>0 else 5)))**.72+(.5 if t<.98 else 0)
Zs=[-LN+i*4 for i in range(24)]; Zs=[z for z in Zs if z<=LN]
def sh(z): t=z/LN; return dk+1.3+3.4*max(0,t)**2.4+2.2*max(0,-t)**3
def ringh(z): w=hw(z); k=-1.6+2.2*max(0,z/LN)**6*4; return [(-w,sh(z)),(-w*1.04,dk*.62),(-w*.86,dk*.3),(-w*.4,.2+k*.2),(0,-1.2+k*.4),(w*.4,.2+k*.2),(w*.86,dk*.3),(w*1.04,dk*.62),(w,sh(z))]
br=(10,18)   # the breach she was opened by, on the +x side, and one across from it
bm=bmesh.new(); rows=[[bm.verts.new((x,y,z)) for x,y in ringh(z)] for z in Zs]; bi=bmesh.new(); ri=[[bi.verts.new((x*.965,y+.05,z)) for x,y in ringh(z)] for z in Zs]
for k,(u,w) in enumerate(zip(rows,rows[1:])):
    zc=(Zs[k]+Zs[k+1])/2
    for i in range(8):
        if (br[0]<zc<br[1] or -20<zc<-14) and i in(1,2,5,6): continue
        f=bm.faces.new((u[i],u[i+1],w[i+1],w[i])); f.material_index=SI['hulr' if i in(0,7) else 'hull']; f=bi.faces.new((ri[k][i+1],ri[k][i],ri[k+1][i],ri[k+1][i+1]))
for b,sg in((bm,1),(bi,-1)):
    b.normal_update(); c=Vector((0,4,0)); 
    if sum(f.normal.dot(f.calc_center_median()-c) for f in b.faces)*sg<0: bmesh.ops.reverse_faces(b,faces=b.faces); b.normal_update()
for mi in('hulr','hull'):
    b=bm.copy(); bmesh.ops.delete(b,geom=[f for f in b.faces if f.material_index!=SI[mi]],context='FACES'); b.normal_update(); o=p.add(b,mi,lambda v,n:(v.z,v.y),smooth=None); p.far.append(o)
p.add(bi,'hull2',lambda v,n:(v.z,v.y),smooth=None); bm.free()
for a,b in zip(Zs,Zs[1:]):
    z=(a+b)/2; w=min(hw(a),hw(b)); gap=br[0]<z<br[1] or -20<z<-14
    for s in(-1,1): cb(p,s*w-.45,(5.6 if gap else 0),a,s*w+.45,sh(z),b)
    # hold floor, gun deck, main deck
    hat=-4<z<4
    p.box(-w+.3,-.1,a,w-.3,.15,b,'hull2',0); cb(p,-w,-1.5,a,w,.15,b)
    if not hat: p.box(-w,dk-.35,a,w,dk,b,'hull2',0,far=True); cb(p,-w,dk-.4,a,w,dk,b)
    else: [(p.box(sorted((s*3,s*w))[0],dk-.35,a,sorted((s*3,s*w))[1],dk,b,'hull2',0,far=True),cb(p,sorted((s*3,s*w))[0],dk-.4,a,sorted((s*3,s*w))[1],dk,b)) for s in(-1,1)]
# the way up from the hold, and to the castles
def ram(p,x0,z0,y0,x1,z1,y1,d,s='hull2'):
    cr(p,x0,y0,z0,x1,y1,z1,d); n=round((y1-y0)/.45)
    for i in range(n): t=i/n; zz=(z0+(z1-z0)*t) if d==0 else (z1-(z1-z0)*t); e=(z1-z0)/n*(1 if d==0 else -1); p.box(x0,y0+i*.45+.2,min(zz,zz+e),x1,y0+(i+1)*.45,max(zz,zz+e),s,0,far=i%3==0)
ram(p,-2.9,-4,.15,-.2,12,dk,0) if False else ram(p,.3,-11,.15,2.9,3.9,dk,0)
bx(p,-9.2,dk+4.4,-44,9.2,dk+4.8,-27,'hull2',.02); [bx(p,s*9-.2,dk,-44,s*9+.2,dk+4.4,-27,'hull',.02) for s in(-1,1)]; bx(p,-9,dk,-27.4,-1.6,dk+4.4,-27,'hull',.02); bx(p,1.6,dk,-27.4,9,dk+4.4,-27,'hull',.02); ram(p,-8.6,-27,dk,-6,-19,dk+4.8,2); ram(p,6,-27,dk,8.6,-19,dk+4.8,2)
bx(p,-7.5,dk+3.4,28,7.5,dk+3.8,39,'hull2',.02); ram(p,-6.6,20.5,dk,-4,28,dk+3.8,0); ram(p,4,20.5,dk,6.6,28,dk+3.8,0)
[p.box(x-.7,dk+1.2,-44.4,x+.7,dk+3.2,-44.1,'gam',.03,far=True) for x in(-6,-3,0,3,6)]; [p.box(s*(hw(z)+.12)-.2,dk-2.6,z-.7,s*(hw(z)+.12)+.2,dk-1.2,z+.7,'riron',.04,far=True) for s in(-1,1) for z in range(-34,34,6) if not(br[0]-2<z<br[1]+2)]
for z,h in((-20,44),(3 if False else 7,54),(26,40)):
    p.tube([(0,dk-1,z,.95),(0,h*.7,z,.7),(0,h,z,.3)],10,'bke2',far=True); cc(p,0,dk,z,.85,h-dk); p.at(0,h*.72,z); deck(p,0,2.4,'hull2',1.0,.3,16,rim='bke'); p.end(); [p.C.__setitem__(i,[c[0],c[1],c[2]+h*.72,c[3]+z,*c[4:]]) for i,c in enumerate(p.C) if i>=len(p.C)-10 and c[0]==0 and abs(c[2]+.3)<.01]
    for y,w in((h*.42,12),(h*.66,9)): p.tube([(-w,y+1,z,.3),(w,y+1,z,.3)],8,'bke',far=True); T=y-(h*.42-dk-2)*(1 if y<h*.5 else .72); bm=bmesh.new(); G=[[bm.verts.new((-w*.94+2*w*.94*i/8,y+.8-(y+.8-T)*j/5,z+2.6*math.sin(i/8*pi)*math.sin((j+.6)/5.6*pi))) for i in range(9)] for j in range(6)]; [bm.faces.new((G[j][i],G[j][i+1],G[j+1][i+1],G[j+1][i])) for j in range(5) for i in range(8)]; bm.normal_update(); b2=bm.copy(); bmesh.ops.reverse_faces(b2,faces=b2.faces); b2.normal_update(); o=p.add(bm,'sail',lambda v,n:(v.x,v.y),smooth=True); p.far.append(o); o=p.add(b2,'sail',lambda v,n:(v.x,v.y),smooth=True); p.far.append(o)
    p.ext([(0,h-3),(4.5,h-1.6),(0,h-.4)],z-.04,z+.04,'hulr',0,far=True)
p.tube([(0,dk+4,40,.7),(0,dk+12,58,.35)],9,'bke2',far=True); blob(p,0,dk+3.4,46.5,(1.6,2.4,2.2),'gld',2); 
p=L('crane',2); [bx(p,x-.4,0,z-.4,x+.4,16,z+.4,'tco') for x in(-3,3) for z in(-3,3)]; bx(p,-4,16,-4,4,16.6,4,'riron'); [p.tube([(x,y,-3,.14),(-x,y+5,-3,.14)],5,'tco',far=True) or p.tube([(x,y,3,.14),(-x,y+5,3,.14)],5,'tco',far=True) for x in(-3,3) for y in(0,5,10)]; bx(p,-2.4,16.6,-2.4,2.4,19.6,2.4,'tco'); bx(p,-1,19.6,-8,1,21.2,24,'tco'); bx(p,-1.6,18.4,-9,1.6,21.6,-6,'riron'); p.tube([(0,19.6,21,.07),(0,8,21,.07)],4,'riron',far=True); bx(p,-1.6,5.4,19.4,1.6,8,22.6,'hulr')
# ================================================================ Whirligig Fair: sweets and wheels
p=L('bigwheel',1.5); 
for z in(-3.2,3.2):
    for s in(-1,1): p.tube([(s*13,0,z*1.5,.7),(0,32,z,.5)],9,'cwh',far=True); [cc(p,s*13*(1-t),32*t,z*(1.5-.5*t),.6,3.4) for t in(0,.1,.2,.3,.4,.5,.6,.7,.8,.9)]
bx(p,-14,-.6,-6,14,.5,6,'cpk'); p.at(0,32,0,0,pi/2).lathe([(0,-4),(1.6,-4),(1.6,4),(0,4)],16,'cyl',far=True).end()
p=L('wheelspin',1); 
for z in(-1.9,1.9):
    for r in(27,24,14): p.tube([(math.cos(a)*r,math.sin(a)*r,z,.24) for a in(i*2*pi/40 for i in range(41))],6,'cwh' if r!=24 else 'cpk',far=True)
rnd(16,lambda a,i:([p.tube([(0,0,z,.12),(math.cos(a)*27,math.sin(a)*27,z,.12)],4,'cmt',far=True) for z in(-1.9,1.9)],p.tube([(math.cos(a)*27,math.sin(a)*27,-1.9,.12),(math.cos(a)*27,math.sin(a)*27,1.9,.12)],5,'cwh'),blob(p,math.cos(a)*27,math.sin(a)*27,0,1.7,('cpk','cmt','cyl','cvi')[i%4],2),p.ball(math.cos(a+.196)*25.5,math.sin(a+.196)*25.5,2.1,.35,('gmg','gam','gcy')[i%3],1,far=True)))
p=L('lolly',1.2); 
p.tube([(0,-1,0,.42),(0,9,0,.38)],9,'cwh',far=True); p.at(0,12,0,0,pi/2).lathe([(0,-.7),(3.4,-.6),(3.9,0),(3.4,.6),(0,.7)],28,'rtin',far=True).end(); [p.tube([(math.cos(k*pi+t*.5)*(.3+t*.26),12+math.sin(k*pi+t*.5)*(.3+t*.26),z,.24) for t in range(12)],5,'cwh',far=True) for k in(0,1) for z in(-.62,.62)]; cc(p,0,0,0,.45,9); cb(p,-3.4,8.8,-.6,3.4,15.2,.6)
p=L('sundae',2.5); D=[(a,1.6,3.6,0) for a in(0,pi)]; wall(p,8,0,9,.6,'wafer',D+[(pi/2,1.2,2,3),(3*pi/2,1.2,2,3)],32,r1=10,trim='cpk'); deck(p,.1,8.2,'cwh',0,.6,30); deck(p,9,10.6,'cpk',2.4,.6,32,rim='cwh'); [(blob(p,math.cos(a)*4.9,13.2,math.sin(a)*4.9,4.4,s,3,rough(a,.05,3)),cc(p,math.cos(a)*4.9,10.4,math.sin(a)*4.9,3.8,5)) for a,s in((.52,'cpk'),(2.62,'cmt'),(4.71,'cwh'))]; blob(p,0,18,0,4.2,'cyl',3,rough(3,.05,3)); cc(p,0,15,0,3.7,6); blob(p,0,23,0,1.7,'hulr',2); p.tube([(0,24.4,0,.12),(.9,27,0,.09)],5,'bke2',far=True); cc(p,0,21,0,1.6,3.4); [p.tube([(x,16,z,.75),(x*1.7,29,z*1.5,.75)],9,c,far=True) for x,z,c in((-4,-2.5,'cpk'),)]; [p.at(math.cos(a)*10.4,8.6,math.sin(a)*10.4).ball(0,0,0,1.0,'cwh',1,far=True).end() for a in(i*.35 for i in range(18))]
p=L('cupcake',1.5); wall(p,4.2,0,3.8,.4,'rtin',[(0,1.1,2.6,0),(pi/2,.8,1.2,1.2),(3*pi/2,.8,1.2,1.2)],30,r1=5.2); deck(p,.1,4.5,'cwh',0,.6,24); deck(p,3.8,5.3,'cwh',0,.3,24); [(p.lathe([(r,y),(r+.35,y+.7),(r*.8,y+1.5)],24,'cwh' if i%2==0 else 'cpk',far=True),cc(p,0,y,0,r,1.4)) for i,(r,y) in enumerate(((5.2,3.8),(4.0,5.1),(2.7,6.3),(1.4,7.4)))]; blob(p,0,9.2,0,.9,'hulr',2); [p.at(math.cos(a)*r,y,math.sin(a)*r,a,.5).box(-.1,-.35,-.1,.1,.35,.1,('cmt','cyl','cvi','cpk')[i%4],0).end() for i,(a,r,y) in enumerate((k*1.9,5.3-(k%4)*1.2,4.8+(k%4)*1.25) for k in range(18))]
p=L('coaster',1)   # its track goes round the whole fair
P=[]; N=96
for i in range(N+1):
    a=i*2*pi/N; r=1+.12*math.sin(a*3); x,z=math.cos(a)*56*r,math.sin(a)*44*r; y=11+8*math.sin(a*2+.6)+4*math.sin(a*5); P.append((x,y,z))
for s in(-.7,.7): Q=[]; [Q.append((P[i][0]+s*math.cos(i*2*pi/N),P[i][1],P[i][2]+s*math.sin(i*2*pi/N),.17)) for i in range(N+1)]; p.tube(Q,6,'cpk',far=True)
p.tube([(x,y-.7,z,.3) for x,y,z in P],7,'cwh',far=True)
for i in range(0,N,1): a=i*2*pi/N; x,y,z=P[i]; p.tube([(x-.7*math.cos(a),y,z-.7*math.sin(a),.07),(x+.7*math.cos(a),y,z+.7*math.sin(a),.07)],4,'cwh'); i%4==0 and (p.tube([(x,-3,z,.3),(x,y-.7,z,.26)],7,'cmt' if i%8 else 'cyl',far=True),cc(p,x,-3,z,.3,y+2)); cb(p,x-1.0,y-.9,z-1.0,x+1.0,y-.1,z+1.0)
L0=[(-6+12*t if False else math.sin(t*2*pi)*0+(-5+10*t),0,0) for t in(0,1)]
# ================================================================ Gannet Light
p=L('pharos'); wall(p,7.6,0,54,1.1,'cwh',[(0,1.4,3.4,0),(pi,1.4,3.4,0)]+[(a,.7,1.8,y) for y,a in((12,1.2),(22,4.1),(32,2.2),(42,5.4))],32,r1=5.4,trim='riron')
for y in(9,27,45): 
    r0=7.6-(y/54)*2.2; p.lathe([(r0+.06,y),(r0-.36+.06,y+9)],32,'hulr',far=True)
deck(p,.1,8.4,'rst2',0,1,30); spiral(p,3.75 if False else 3.6,1.9,0.1,54,'rst2',.6); p.tube([(0,0,0,.9),(0,54,0,.8)],12,'rst',far=True); cc(p,0,0,0,.85,54); deck(p,54,8.6,'rst2',4.9 if False else 0,.5,30,rim='riron') if False else None
p.lathe([(4.6,54),(8.6,54),(8.6,53.5),(5.2,52)][::-1],30,'rst2',far=True); p.lathe([(8.4,54),(8.4,55),(8.6,55),(8.6,54)],30,'riron',far=True); p.lathe([(8.6,54),(4.7,54.01)],30,'rst2',far=True)
for j in range(-9,9):
    z=j+.5; w=math.sqrt(max(0,8.6**2-z*z)); q=math.sqrt(max(0,4.7**2-z*z)); 
    if w>.4: [cb(p,a,53.6,j,b,54,j+1) for a,b in(((-w,-q),(q,w)) if q else ((-w,w),))]
rnd(8,lambda a,i:p.tube([(math.cos(a)*4.4,54,math.sin(a)*4.4,.16),(math.cos(a)*4.4,60,math.sin(a)*4.4,.16)],6,'riron',far=True)); p.lathe([(5.2,60),(4.4,61.2),(1.4,64.5),(.4,65),(.4,66.4),(0,68)],24,'hulr',far=True); cc(p,0,60,0,4.8,3); blob(p,0,57.4,0,1.5,'gam',2)
# ================================================================ Colossus Rest: a giant that sat down
p=L('colossus',4); r9=random.Random(4)
def stoneb(x0,y0,z0,x1,y1,z1,s='rst2',b=.5,col=True): bx(p,x0,y0,z0,x1,y1,z1,s,b,col=col)
stoneb(-9,-2,-7,9,7,7,'rstd'); stoneb(-8,7,-6,8,14,5); stoneb(-10,14,-6.5,10,25,6); stoneb(-12.5,20,-5,-9,27,5,'rst'); stoneb(9,20,-5,12.5,27,5,'rst'); stoneb(-3,25,-3,3,28,3,'rstd'); stoneb(-5,28,-5,5,39,5,'rst'); stoneb(-5.6,36.5,-5.6,5.6,39.6,5.6); stoneb(-1,30,5,1,34,6.4,'rst2',.3,False); stoneb(-1.1,39.6,-4,1.1,43,4,'rmoss',.4)
for s in(-1,1): p.box(s*2.7-1.1,33,4.9,s*2.7+1.1,34.6,5.2,'gcy',.05,far=True); p.box(s*2.9-1.6,34.8,4.8,s*2.9+1.6,35.8,6.0,'rst2',.15,far=True)
p.at(0,19.6,6,0,pi/2).lathe([(0,0),(2.6,0),(3.2,.3),(3.2,1.0),(2.5,1.0),(2.5,.6),(0,.6)],20,'rst',far=True).lathe([(2.4,.7),(0,.72)],20,'gcy',far=True).end()
# legs out in front, a hand on the ground, a hand held out flat
stoneb(-9,-2,6,-2.6,5.6,22); stoneb(2.6,-2,6,9,5.6,22); stoneb(-9.6,-2,22,-2,7.6,28,'rst'); stoneb(2,-2,22,9.6,7.6,28,'rst'); stoneb(-16,8,-3.5,-11,22,3.5); stoneb(-17,-2,-4,-10.6,8,4,'rstd'); stoneb(11,12,-3.5,16,21,3.5); stoneb(11,11.6,3,16,15.4,17); stoneb(9.4,14.2,16,18,15.6,26,'rst'); [stoneb(9.6+i*2.2,14.4,25.6,11.3+i*2.2,15.8,31-abs(i-1.4),'rst2',.2) for i in range(4)]
for i in range(26): a=r9.uniform(0,6.28); y=r9.choice((7,14,25,27,5.6,39.6)); x,z={7:(8.4,6),14:(9.4,5.6),25:(9,5),27:(11,4),5.6:(6,18),39.6:(5,5)}[y]; blob(p,r9.uniform(-1,1)*x,y+.05,r9.uniform(-1,1)*z if y!=5.6 else r9.uniform(8,21),(r9.uniform(.8,2),.35,r9.uniform(.8,1.8)),'rmoss' if i%3 else 'lfe2',1)
for x0,y0,x1,y1 in((-6,8,-3,13),(4,15.5,7,24),(-8,17,-6.5,24),(-3.6,29,-2.4,32.5)): p.tube([(x0,y0,6.06 if y0>14 else 5.05,.12),((x0+x1)/2+.6,(y0+y1)/2,6.06 if y0>14 else 5.05,.16),(x1,y1,6.06 if y0>14 else 5.05,.08)],5,'gcy',far=True)
p=L('bighand',1.5); stoneb(-3.4,-2,-2,3.4,5,2,'rst2',.4); [stoneb(-3.3+i*1.75,5,-1.2,-1.9+i*1.75,8.6+(1.2 if i in(1,2) else 0),1.2,'rst',.25) for i in range(4)]; stoneb(3.4,1.4,-1.2,5.6,5.6,1.2,'rst',.3); blob(p,0,.2,2.2,(3.6,.6,1.2),'rmoss',1)
p=L('column',1.5); p.lathe([(1.7,-1),(1.7,.6),(1.2,.8),(1.05,8.6),(1.5,9.2),(1.7,9.6),(1.7,10.2),(0,10.2)],14,'rst',far=True); cc(p,0,-1,0,1.15,11); blob(p,.2,10.2,0,(1.2,.25,1.0),'rmoss',1)
# ================================================================ Halcyon Works: a small sun, kept in
p=L('reactor',2.5); deck(p,.6,17,'tcw',0,1.6,40); p.lathe([(17,.6),(16.4,.62)],40,'gcy',far=True); [cr(p,*c) for c in((-2.4,0,16,2.4,.6,18,2),(-2.4,0,-18,2.4,.6,-16,0),(16,0,-2.4,18,.6,2.4,3),(-18,0,-2.4,-16,.6,2.4,1))]
rnd(4,lambda a,i:(p.tube([(math.cos(a+.78)*15,.6,math.sin(a+.78)*15,1.9),(math.cos(a+.78)*17,14,math.sin(a+.78)*17,1.6),(math.cos(a+.78)*15.5,28,math.sin(a+.78)*15.5,1.3),(math.cos(a+.78)*10,38,math.sin(a+.78)*10,1.0),(math.cos(a+.78)*3.2,42,math.sin(a+.78)*3.2,.7)],10,'tcw',far=True),p.tube([(math.cos(a+.78)*12.9,.6,math.sin(a+.78)*12.9,.35),(math.cos(a+.78)*15.1,14,math.sin(a+.78)*15.1,.35),(math.cos(a+.78)*13.9,28,math.sin(a+.78)*13.9,.3)],6,'gcy',far=True),[cc(p,math.cos(a+.78)*r,y,math.sin(a+.78)*r,q,h) for r,y,q,h in((15.4,0,1.8,8),(16.6,8,1.7,8),(16.3,16,1.5,8),(14.6,24,1.4,7),(11.5,31,1.2,6))]))
deck(p,42.6,4.4,'tcd',0,.8,24); p.lathe([(4.4,42.2),(4.8,42.6),(4.4,43)],24,'gcy',far=True); blob(p,0,22,0,7,'gcy',3); cc(p,0,17,0,6.4,10); p.lathe([(3.4,.6),(2.6,3),(1.2,6)],16,'tcd',far=True); p.lathe([(1.0,5.6),(.5,15.6)],10,'gcy',far=True); cc(p,0,.6,0,2.6,5)
p=L('orbring',1); p.at(0,0,0,0,.5).lathe([(9.6,-.3),(10.3,-.3),(10.3,.3),(9.6,.3),(9.6,-.3)],48,'tcd',far=True).end(); p.at(0,0,0,0,-.7,.4).lathe([(11.4,-.2),(11.9,-.2),(11.9,.2),(11.4,.2),(11.4,-.2)],48,'tco',far=True).end(); rnd(6,lambda a,i:p.at(0,0,0,0,.5).ball(math.cos(a)*10,0,math.sin(a)*10,.7,'gcy',1,far=True).end())
p=L('cooltower',3); prof=[(13,0),(10.4,12),(8.8,24),(9.0,31),(10,38)]
for (r0,y0),(r1,y1) in zip(prof,prof[1:]): wall(p,r0,y0,y1,.7,'rst' if y0<24 else 'hulr',[(a,2.2,5,0) for a in(0,pi/2,pi,3*pi/2)] if y0==0 else [],36,r1=r1)
deck(p,.1,13.4,'tcd',0,.8,30); p.lathe([(10.1,38),(10.1,38.8),(9.2,38.8),(9.2,38)],36,'tcw',far=True)
p=L('hexlab',2); 
D=[(0,1.4,3,.1),(pi,1.4,3,.1)]; wall(p,9,0,4.6,.4,'tcw',D+[(a,1.8,1.8,1.3) for a in(pi/3,2*pi/3,4*pi/3,5*pi/3)],36,trim='tco'); deck(p,.1,9.6,'tcd',0,.8,6 if False else 30); deck(p,4.6,9.8,'tcw',2.2,.4,30,rim='tcd'); wall(p,6.4,4.6,8.6,.35,'skyg',[(pi/2,1.3,2.7,4.6),(3*pi/2,1.3,2.7,4.6)],30,trim='tcw'); deck(p,8.6,7.2,'tcw',2.2,.4,30,rim='tcd'); p.lathe([(9.65,2.9),(9.65,3.3)],30,'gcy',far=True); p.lathe([(9.05,3.6),(9.1,3.9)],30,'tco',far=True)
# ================================================================ Prism Hollow
def cluster(n,sd,H,k,c):
    p=L(n,2); q=random.Random(sd); spike(p,0,0,H*.13,H,c[0],(.05,.03))
    for i in range(k): a=i*2.4; d=H*(.12+.16*((i*.618)%1)); spike(p,math.cos(a)*d,math.sin(a)*d,H*q.uniform(.05,.09),H*q.uniform(.3,.68),c[i%len(c)],(math.cos(a)*.22,math.sin(a)*.22))
cluster('prismA',3,34,11,('crt','crb','crm')); cluster('prismB',5,18,8,('crm','crt')); cluster('prismC',8,8,6,('crb','crt','crm'))
p=L('geode',3); R=17
for (r0,a0,a1,s,sg) in((R,0,1.25,'rkg',1),(R-2.2,0,1.25,'crb',-1)):
    rows=[]; bm=bmesh.new(); sg_=32
    for j in range(8): a=a0+(a1-a0)*j/7; rows.append([bm.verts.new((math.cos(t)*r0*math.cos(a)*(1+.05*math.sin(t*5+j)),r0*math.sin(a)*(1+.04*math.sin(t*4+j*2)),math.sin(t)*r0*math.cos(a)*(1+.05*math.sin(t*5+j)))) for t in(i*2*pi/sg_ for i in range(sg_))])
    for j,(u,w) in enumerate(zip(rows,rows[1:])):
        for i in range(sg_):
            m=(i+.5)*2*pi/sg_
            if j<3 and min(abs((m-b+pi)%(2*pi)-pi) for b in(0,pi*.9))<(.42-.07*j): continue
            bm.faces.new((u[i],w[i],w[(i+1)%sg_],u[(i+1)%sg_]) if sg>0 else (u[(i+1)%sg_],w[(i+1)%sg_],w[i],u[i]))
    bm.normal_update(); o=p.add(bm,s,lambda v,n:(math.atan2(v.z,v.x)*R,v.y),smooth=None); p.far.append(o)
q=random.Random(7)
for i in range(22):   # and it has burst through its own shell
    a=i*2.4; e=.5+.75*((i*.618)%1); d=Vector((math.cos(a)*math.cos(e),math.sin(e),math.sin(a)*math.cos(e))); p.M.append(Matrix.Translation(d*(R-1.2))@d.to_track_quat('Y','X').to_matrix().to_4x4()); k=q.uniform(.7,1.7); p.lathe([(k,-1),(k,k*2.6),(0,k*4.6)],6,('crm','crt','crb')[i%3],far=True); p.end()
for i in range(46):
    a=q.uniform(0,6.28); e=q.uniform(.15,1.2)
    if e<.6 and min(abs((a-b+pi)%(2*pi)-pi) for b in(0,pi*.9))<.55: continue
    d=Vector((math.cos(a)*math.cos(e),math.sin(e),math.sin(a)*math.cos(e))); o=d*(R-2.2); M=(-d).to_track_quat('Y','X').to_matrix().to_4x4(); p.M.append(Matrix.Translation(o)@M); k=q.uniform(.45,1.1); p.lathe([(k,-.6),(k,q.uniform(1.4,3)),(0,q.uniform(3.4,5))],6,('crm','crt','crb')[i%3],far=i%2==0); p.end()
for y0,y1,q_ in((0,5,15.6),(5,9.5,13.4),(9.5,13.5,10),(13.5,16,6.4)):
    k=round(q_*2*pi/1.8)
    for i in range(k):
        a=(i+.5)*2*pi/k
        if y0==0 and min(abs((a-b+pi)%(2*pi)-pi) for b in(0,pi*.9))<.36: continue
        p.C.append([0,math.cos(a)*q_,y0,math.sin(a)*q_,1.0,y1-y0,1.0])
# ================================================================ Topsy: houses the ground forgot
def flip(n,W,D,H_,rot,c):
    """a house on its head: what was its floor is its flat top"""
    p=L(n,2); h=H_; 
    for (x0,z0,x1,z1,g) in((-W,D-.3,W,D,1),(-W,-D,W,-D+.3,1),(W-.3,-D,W,D,0),(-W,-D,-W+.3,D,0)):
        ax=x1-x0>z1-z0; L_=(x0,x1) if ax else (z0,z1); m=0
        def pc(a,b,u,v): bx(p,a if ax else x0,u,z0 if ax else a,b if ax else x1,v,z1 if ax else b,'hut',.03)
        if g: pc(L_[0],m-1.0,0,h); pc(m+1.0,L_[1],0,h); pc(m-1,m+1,2.7,h)
        else: pc(L_[0],-1.7,0,h); pc(1.7,L_[1],0,h); pc(-1.7,1.7,0,1.2); pc(-1.7,1.7,2.8,h)
        for t in((-W*.62,W*.62) if ax else (0,)): p.at(t if ax else (x0+x1)/2,h*.62,(z0+z1)/2 if ax else t,0 if ax else pi/2).box(-1.0,-.1,-.24,1.0,1.7,.24,'cwh',.04,far=True).box(-.8,.1,-.27,.8,1.5,.27,'gam',0,far=True).box(-.05,.1,-.3,.05,1.5,.3,'cwh',0).end()
    bx(p,-W-.3,h,-D-.3,W+.3,h+.5,D+.3,'hull2',.05); bx(p,-W,-.35,-D,W,0,D,'hull2',.03)
    p.ext([(-W-.9,-.2),(0,-W*.85-.2),(W+.9,-.2)],-D-.7,D+.7,'rtin',.05,far=True); cb(p,-W*.7,-W*.35,-D,W*.7,-.35,D); cb(p,-W*.35,-W*.75,-D,W*.35,-W*.35,D); p.box(W*.35,-W*.85-1.2,-1,W*.35+1.4,-1.5,.4,'brick',.06,far=True); p.box(W*.35-.15,-W*.85-1.5,-1.15,W*.35+1.55,-W*.85-1.1,.55,'rst',.05,far=True)
    for s in(-1,1): p.at(s*(W-.35),0,s*(D-.35)).box(-.3,h+.5,-.3,.3,h+.9,.3,'rst2',.03).end()
    # clods of the garden still on it
    blob(p,-W*.3,h+.75,D*.2,(W*.5,.4,D*.5),'grs',2); blob(p,W*.45,h+.7,-D*.35,(W*.35,.35,D*.4),'grs',2); p.tube([(W*.5,h+.6,-D*.4,.16),(W*.55,h+3,-D*.4,.12)],6,'bke',far=True); blob(p,W*.55,h+4,-D*.4,1.5,'lfe2',2)
    # and the table and chairs, on the ceiling
    p.box(-1,h-1.0,-.7,1,h-.9,.7,'hull',.02); [p.box(x-.06,h-.9,z-.06,x+.06,h,z+.06,'hull',0) for x in(-.85,.85) for z in(-.55,.55)]
    return p
flip('flipA',5.4,4.4,5.4,0,1); flip('flipB',4,3.4,3.6,0,2)
p=L('tilt',2)   # one going down by the head
p.at(0,1.5,0,0,.0,.42); W,D,h=5,4,6
p.box(-W,-4,-D,W,h,D,'hut',.05,far=True); p.ext([(-W-.8,h-.1),(W+.8,h-.1),(0,h+4)],-D-.7,D+.7,'rtin',.05,far=True); [p.box(x-.9,y,z,x+.9,y+1.6,z+s,'gam',0,far=True) or p.box(x-1.05,y-.15,z,x+1.05,y,z+s*2,'cwh',0,far=True) for x in(-2.6,2.6) for y in(1,3.6) for z,s in((D,.1),(-D-.1,.1))]; p.box(-.8,-.5,D,.8,2.4,D+.12,'lapis',.03,far=True); p.box(2,h+1.5,-1,3.2,h+5,.2,'brick',.05,far=True); p.end(); cb(p,-6,-2,-4,3,5,4); cb(p,-6.6,5,-4,1,8,4); cb(p,3,-2,-4,6,3.4,4) if False else cb(p,3,-2,-4,5.4,6.6,4)
# ================================================================ Millbrow
p=L('silo',1.5); p.lathe([(3.4,-1),(3.4,15)],24,'tcw',far=True); [p.lathe([(3.4,y),(3.52,y+.1),(3.52,y+.3),(3.4,y+.4)],24,'rst2') for y in range(1,15,2)]; p.lathe([(3.6,14.8),(3.1,16.6),(1.6,18),(0,18.5)],24,'hulr',far=True); cc(p,0,-1,0,3.4,16); cc(p,0,15,0,2.4,2.8); p.tube([(3.7,0,0,.08),(3.7,15,0,.08)],4,'riron',far=True)
p=L('towermill',2); wall(p,6,0,16,.6,'cwh',[(0,1.1,2.8,0),(pi,1.1,2.8,0),(pi/2,.7,1.4,6),(3*pi/2,.7,1.4,10)],28,r1=4.2,trim='bke'); deck(p,.1,6.4,'rst2',0,.8,26); deck(p,7.4,8.2,'hull2',2.2,.35,28,rim='bke'); deck(p,16,4.9,'hull2',0,.4,24); dome(p,4.6,16,4.4,'hulr',24); p.at(0,18,4.4,0,pi/2).lathe([(0,0),(.6,0),(.5,2.2),(0,2.3)],12,'bke',far=True).end(); cc(p,0,16.2,0,4.2,3)
p=L('millsail',1); 
for i in range(4): p.at(0,0,0,0,0,i*pi/2).box(-.18,0,-.12,.18,13,.12,'bke',.03,far=True).box(.25,2,-.04,2.8,12.6,.04,'sail',0,far=True).end(); [p.at(0,0,0,0,0,i*pi/2).box(.1,2+k*1.75,-.09,2.9,2.14+k*1.75,.09,'bke',0).end() for k in range(7)]
p.at(0,0,0,0,pi/2).lathe([(0,-.5),(.8,-.4),(.8,.4),(0,.6)],12,'rbrd',far=True).end()
# ----------------------------------------------------------------
def finish():
    """how far each great thing reaches, and what stops a body, written out for the game (kit.py calls this once everything is modelled)"""
    def turn_check():
        for n,c in COL.items():
            V=[v for o in PARTS[n].near for v in o[0]]; RAD[n]=[round(max(math.hypot(v.x,v.z) for v in V),1),round(min(v.y for v in V),1),round(max(v.y for v in V),1)]
    turn_check()
    def f3(v): v=round(v,2); return str(int(v)) if v==int(v) else str(v)
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../src/kitefall/realmkit.ts'),'w').write('/** written by tools/kitefall/blender/realms.py. For each great thing: how far it reaches, its foot and its top; and what stops a body: [0 box x y z hx h hz], [3 drum x y z r h], [1 ramp x y z hx h hz, up: 0 +z 1 +x 2 -z 3 -x] */\nexport const REALM: Record<string, { r: number[]; col: number[][] }> = {\n'+''.join(f"  {n}: {{ r: [{','.join(map(f3,RAD[n]))}], col: [{','.join('['+','.join(f3(v) for v in q)+']' for q in c)}] }},\n" for n,c in COL.items())+'};\n')
    print('colliders',{n:len(c) for n,c in COL.items()})
