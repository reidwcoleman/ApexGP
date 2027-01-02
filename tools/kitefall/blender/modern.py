"""The clean, present-day half of Kitefall's kit (part of kit.py's run): house fronts, guns, supplies, loot, the airship, and what stands on the
airstrip, in the container yard and in the lobby. Guns: grip at the origin, +z the way they point, y up, metres."""
from kitlib import *
import math
from realms import L,cb,cc,cr,bx,wall,deck,rnd,hexa,COL
S=slot
# ---- paint: 'tier' takes the rarity's colour, 'tierg' the same lit (arms.ts)
S('gdk','plain',0x262b34,0,.25); S('gmd','plain',0x4b5564,0,.35); S('glt','plain',0xaab4c2,0,.45); S('gtan','plain',0xc9a468); S('gtan2','plain',0xa6814a); S('golv','plain',0x6b7a48); S('grip','plain',0x1c2027); S('gwd','wood',0xa8683a); S('gwd2','wood',0x8a5230)
S('tier','plain',0xffffff,1,.15); S('tierg','plain',0xffffff,1,0,.9); S('gred','plain',0xe8402f); S('gor','plain',0xff8a1e); S('gyl','plain',0xffc61e); S('gbrs','plain',0xe0b048,0,.6); S('glens','plain',0x4fc8ff,0,.3,.5); S('gwh','plain',0xf4f6fa); S('ggn','plain',0x46c46a)
S('blu','plain',0x2f8dff,0,.1,.45); S('blu2','plain',0x1c5fd0); S('cyn','plain',0x5ae6ff,0,0,1.5); S('gldl','plain',0xffc23a,0,.1,.5); S('cork','plain',0xc99a66); S('vio','plain',0x8a5cff,0,0,.9); S('wgl','plain',0xfff2c8,0,0,1.6)
# house trims; md* are tinted or recoloured by piecekit.ts
S('mwh','plain',0xf7f8fa); S('mgy','plain',0xc3c9d1); S('mgd','plain',0x6c7684); S('mdk','plain',0x2c3440,0,.15); S('mglass','plain',0x7fc4e8,0,.55,.05); S('mroof','tiles',0xffffff,1); S('mroofs','slate',0xffffff,1); S('mplain','plain',0xffffff,1); S('msid','plain',0xffffff,1); S('mslat','wood',0xb9814e); S('mleaf','leaves',0x5fae3e,0,0,0,.04); S('mleaf2','leaves',0x7fc850,0,0,0,.04); S('mconc','plaster',0xcfd4da)
S('sorg','plain',0xff7a2e); S('snvy','plain',0x24325c); S('sred','plain',0xe2433a); S('sblu','plain',0x2f7fe0); S('stl','plain',0x1fb5a8); S('asph','plain',0x4a5058); S('crg','ribs',0xffffff,1,.15); S('crgd','plain',0xffffff,1)
for n,l,c,t in(('acc','wood',0x4f8a80,0),('acc2','wood',0x5f9d92,0),('stripe','cloth',0xd9573f,0),('cream','cloth',0xf4ead2,0),('wallbrick','brick',0xffffff,1),('red','plain',0xe8604a,0),('yellow','plain',0xf2c14e,0),('white','plain',0xfff6e6,0)):   # (kit.py's, when this is looked at by itself)
    if n not in SI: S(n,l,c,t)
G,H=4,3.2; SLP=math.hypot(G,H)
Z=.09
WALL={'solid':[(0,0,G,H)],'window':[(0,0,G,1),(0,2.25,G,H),(0,1,1.25,2.25),(2.75,1,G,2.25)],'door':[(0,0,1.3,H),(2.7,0,G,H),(1.3,2.45,2.7,H)],'arch':[(0,0,.45,H),(3.55,0,G,H),(.45,2.7,3.55,H)],'shop':[(0,0,G,.75),(0,2.4,G,H),(0,.75,.35,2.4),(3.65,.75,G,2.4)]}
def part(n,v='solid'): p=Part(n); p.panel=[(*r,Z) for r in WALL[v]]; return p
# ================================================================ walls (4 x 3.2, along +x, facing +z; nothing may close a hole)
p=part('m_top'); p.box(0,3.0,.05,4,3.2,.17,'mwh',.02,far=True); p.box(0,2.95,.05,4,3.0,.125,'mwh',.008)
for v,rs in(('',[(0,4)]),('_door',[(0,1.14),(2.86,4)]),('_arch',[(0,.36),(3.64,4)])):
    p=part('m_base'+v,'solid' if not v else v[1:])
    for a,b in rs: p.box(a,0,.05,b,.42,.16,'mconc',.02,far=True)
def rect(p,x0,y0,x1,y1,w,z0,z1,s,b=.014,far=True,skip=''):
    """a frame of four boards round an opening"""
    if 'b' not in skip: p.box(x0-w,y0-w,z0,x1+w,y0,z1,s,b,far=far)
    p.box(x0-w,y1,z0,x1+w,y1+w,z1,s,b,far=far); p.box(x0-w,y0,z0,x0,y1,z1,s,b,far=far); p.box(x1,y0,z0,x1+w,y1,z1,s,b,far=far)
p=part('m_win','window'); rect(p,1.25,1,2.75,2.25,.13,-.14,.17,'mwh'); p.box(1.06,.8,-.16,2.94,.9,.26,'mwh',.02,far=True); p.box(1.97,1,-.03,2.03,2.25,.035,'mwh',.008,far=True); p.box(1.25,1.6,-.022,2.75,1.64,.026,'mwh',0)
p=part('m_wind','window'); rect(p,1.25,1,2.75,2.25,.1,-.14,.16,'mdk'); p.box(1.1,.84,-.16,2.9,.92,.22,'mdk',.014,far=True); p.box(2.22,1,-.03,2.28,2.25,.035,'mdk',.008,far=True)
p=part('m_shut','window')
for x in(.46,2.96):
    p.box(x,.9,.09,x+.58,2.38,.135,'acc',.01,far=True)
    for y0,y1 in((.98,1.6),(1.68,2.3)): p.box(x+.08,y0,.13,x+.5,y1,.155,'acc2',.012)
p=part('m_hood','window'); p.box(1.0,2.46,.06,3.0,2.54,.62,'acc',.02,far=True); p.box(1.0,2.38,.56,3.0,2.5,.63,'mwh',.012,far=True)
p=part('m_planter','window'); p.box(1.14,.5,.1,2.86,.78,.46,'mwh',.02,far=True)
for i in range(7): p.ball(1.28+i*.24,.84+.03*(i%2),.28,(.17,.13,.15),'mleaf' if i%2 else 'mleaf2',1,far=i%2==0)
for i in range(6): p.ball(1.34+i*.264,.96+.03*(i%2),.31+.05*(i%3)-.05,.055,('red','yellow','white')[i%3],1)
p=part('m_balc','window'); p.box(.7,.62,.08,3.3,.74,1.02,'mwh',.02,far=True)
for a in((.7,1.0,3.3,1.02),(.7,.1,.74,1.02),(3.26,.1,3.3,1.02)): p.box(a[0],1.52,a[1]-.04,a[2],1.58,a[3],'mdk',.01,far=True); p.box(a[0]+.02,.8,a[1]-.015 if a[1]>.5 else a[1],a[2]-.02,1.5,a[3]-.025 if a[1]>.5 else a[3]-.02,'mglass',0,far=True)
for x in(.72,2.0,3.28): p.box(x-.025,.74,.965,x+.025,1.54,1.015,'mdk',0)
p=part('m_door','door'); p.box(1.12,0,-.16,1.3,2.45,.18,'mwh',.016,far=True); p.box(2.7,0,-.16,2.88,2.45,.18,'mwh',.016,far=True); p.box(1.06,2.45,-.18,2.94,2.64,.2,'mwh',.018,far=True); p.box(1.0,-.02,.1,3.0,.07,.78,'mconc',.02,far=True)
p=part('m_hood0','door'); p.box(.8,2.7,.06,3.2,2.82,1.1,'acc',.022,far=True); p.box(.84,2.66,.1,3.16,2.7,1.04,'mwh',.01)
for x in(.92,3.08): p.tube([(x,2.86,.1,.02),(x,2.84,.9,.02)],5,'mdk')
p=part('m_hood1','door')
for x in(.86,3.14): p.box(x-.08,0,1.06,x+.08,2.66,1.22,'mwh',.016,far=True); p.box(x-.12,0,1.02,x+.12,.14,1.26,'mwh',.014); p.box(x-.12,2.54,1.02,x+.12,2.66,1.26,'mwh',.014)
p.box(.7,2.66,.06,3.3,2.78,1.34,'mwh',.02,far=True); p.ext([(.62,2.78),(3.38,2.78),(2,3.18)],.06,1.4,'acc',.016,far=True); p.ext([(1.0,2.82),(3.0,2.82),(2,3.1)],1.38,1.42,'mwh',.01)
p=part('m_hood2','door'); p.at(0,2.74,.08,0,.3).box(.84,0,0,3.16,.07,1.05,'acc',.016,far=True).end(); [p.at(x,2.3,.1,0,-.85).box(-.03,-.03,0,.03,.03,.78,'mdk',.006,far=True).end() for x in(.95,3.05)]
p=part('m_lamp'); p.panel=[(-1,-1,1,1,Z)]; p.box(-.07,-.16,.09,.07,.2,.15,'mdk',.012,far=True); p.box(-.055,-.1,.15,.055,.14,.25,'wgl',.01,far=True); p.box(-.08,.14,.09,.08,.19,.28,'mdk',.01)
p=part('m_solid1'); p.box(.7,.42,.07,3.3,2.95,.12,'mslat',0,far=True); [p.box(.72+i*.2,.44,.115,.86+i*.2,2.93,.17,'mslat',.01,shade=p.r.uniform(.9,1.1)) for i in range(13)]; rect(p,.7,.5,3.3,2.87,.08,.07,.19,'mwh',.01)
p=part('m_solid2'); p.box(.5,0,.1,3.5,.4,.62,'mconc',.03,far=True)
for i in range(8): p.ball(.72+i*.365,.56+.06*(i%2),.36,(.27,.25,.24),'mleaf' if i%2 else 'mleaf2',2,far=i%2==0)
p=part('m_solid3'); p.box(1.4,1.5,.09,2.6,2.2,.5,'mwh',.03,far=True); p.at(2,1.85,.5,0,pi/2).lathe([(.27,0),(.27,.03),(.24,.03),(.24,.01),(0,.01)],16,'mdk').end(); [p.box(1.5,1.56+i*.05,.5,1.66,1.58+i*.05,.515,'mgd',0) for i in range(11)]; [p.box(x,1.36,.1,x+.06,1.5,.44,'mdk',0) for x in(1.5,2.44)]
# lap siding: broad even boards, one leaning on the next
HOLE={'solid':None,'window':(1.25,1,2.75,2.25),'door':(1.3,0,2.7,2.45),'arch':(.45,0,3.55,2.7),'shop':(.35,.75,3.65,2.4)}
def clip(x0,x1,y0,y1,h):
    if not h or y1<=h[1]+.02 or y0>=h[3]-.02: return [(x0,x1)]
    return [q for q in((x0,min(x1,h[0]-.1)),(max(x0,h[2]+.1),x1)) if q[1]-q[0]>.05]
for v in WALL:
    p=part('m_lap_'+v,v); n=12
    for i in range(n):
        y0=i*H/n; y1=y0+H/n
        for a,b in clip(0,4,y0,y1,HOLE[v]): hexa(p,[(a,y0,.09),(b,y0,.09),(b,y0,.145),(a,y0,.145),(a,y1+.01,.09),(b,y1+.01,.09),(b,y1+.01,.104),(a,y1+.01,.104)],'msid',far=False,shade=1)
# corners, and the trim up a gable
def corner(n): p=Part(n); p.panel=[]; return p
p=corner('m_cor')
for k in range(4): p.at(0,0,0,k*pi/2).box(-.19,0,.14,.19,3.2,.19,'mwh',.014,far=True).end()
p=corner('m_corp'); p.box(-.17,0,-.17,.17,3.2,.17,'mwh',.02,far=True)
p=corner('m_corb'); p.box(-.2,0,-.2,.2,3.2,.2,'wallbrick',.02,far=True); p.box(-.24,0,-.24,.24,.44,.24,'mconc',.02,far=True); p.box(-.24,2.98,-.24,.24,3.2,.24,'mwh',.02,far=True)
p=corner('m_drain'); p.tube([(0,0,.16,.045),(0,.2,.1,.045),(0,3.2,.1,.045)],8,'mwh',far=True); [p.box(-.07,y,.02,.07,y+.05,.16,'mwh',.008) for y in(.6,2.5)]
for lf in(1,0):
    p=Part('m_gable'+('L' if lf else 'R')); p.panel=[]
    if not lf: p.at(4,0,0,0,0,0,(-1,1,1))
    for s in(1,-1):
        p.at(0,0,0,0,0,0,(1,1,s)); p.at(0,0,0,0,0,math.atan2(H,G)).box(-.1,-.26,.06,SLP,.0,.18,'mwh',.016,far=True).end(); p.box(0,-.02,.05,4,.14,.16,'mwh',.014,far=True)
        rect(p,3.5,1.0,4.0,1.7,.08,.05,.15,'mwh',.01); p.box(3.5,1.0,.04,4,1.7,.1,'mglass',0,far=True); p.end()
    if not lf: p.end()
# ---- roofs: x along the eave, z up the slope, y out of it. A clean slab of shingles with white boards at its edges
for eave in(0,1):
    q='_eave' if eave else ''; e=.5 if eave else 0
    for n,s in(('tiles','mroof'),('slate','mroofs')):
        p=Part('m_rf_'+n+q); p.panel=[]; p.box(0,-.08,-e,4,.1,SLP,s,0,far=True,skip='lrtk'if not eave else 'lrk')
        if eave: p.box(0,-.2,-e-.09,4,.08,-e+.02,'mwh',.016,far=True); p.box(0,.02,-e-.2,4,.1,-e-.08,'mwh',.014); p.box(0,-.08,-e,4,-.04,.3,'mwh',0)
p=Part('m_ridge'); p.ext([(-.24,-.16),(-.2,.0),(0,.1),(.2,.0),(.24,-.16)],0,4,'mplain',.012,axis='x',far=True) if False else p.at(0,0,0,pi/2).ext([(-.26,-.19),(-.24,-.09),(0,.09),(.24,-.09),(.26,-.19)],0,4,'mplain',.01,far=True).end()
def dormer():
    p=Part('m_dormer'); T=H/G; W=.8; D=1.9
    # (everything stops at the slope of the roof: below it is somebody's ceiling)
    p.ext([(-W,-.05),(W,-.05),(W,.95),(0,1.5),(-W,.95)],-.02,.08,'mwh',0,far=True)
    for s in(-1,1): p.ext([(0,-.05),(1.24,.95),(0,.95)],s*W-.04,s*W+.04,'mwh',0,axis='x',far=True)
    p.box(-.5,-.02,-.05,.5,.84,.04,'mglass',0,far=True); rect(p,-.5,-.02,.5,.84,.09,-.1,.04,'mwh',.012); p.box(-.025,-.02,-.08,.025,.84,.0,'mwh',0)
    for s in(-1,1): p.at(0,1.58,0,0,0,-s*math.atan2(.55,W)); a,b=(0,1.14) if s>0 else (-1.14,0); p.ext([(0,-.24),(1.14*s,-.24),(1.14*s,1.24),(0,2.03)],-.05,.05,'mroof',0,axis='y',far=True); p.box(a,-.1,-.3,b,.07,-.22,'mwh',.012,far=True); p.end()
dormer()
p=Part('m_chim'); p.box(-.4,-1.6,-.34,.4,1.1,.34,'wallbrick',.014,far=True); p.box(-.48,1.1,-.42,.48,1.24,.42,'mwh',.02,far=True); [p.at(x,1.24,0).lathe([(.11,0),(.1,.3),(.0,.3)],10,'mdk',far=True).end() for x in(-.18,.18)]
# ---- shops and arches
p=part('m_shop','shop'); p.box(.05,0,.05,.35,2.95,.2,'acc',.016,far=True); p.box(3.65,0,.05,3.95,2.95,.2,'acc',.016,far=True); p.box(.35,0,.05,3.65,.62,.17,'acc',.014,far=True); p.box(.45,.12,.16,3.55,.5,.19,'acc2',.012); p.box(.3,.62,-.2,3.7,.75,.32,'mwh',.02,far=True); p.box(.35,2.4,.03,3.65,2.52,.16,'mwh',.012,far=True); p.box(.05,2.52,.05,3.95,3.0,.26,'acc',.02,far=True)
for x in(1.44,2.56): p.box(x-.03,.75,-.03,x+.03,2.4,.03,'mwh',.006,far=True)
for n,word in enumerate(('CAFE','MARKET','ARCADE','PIZZA')):
    p=part('m_name%d'%n,'shop'); c=bpy.data.curves.new('t','FONT'); c.body=word; c.size=.36; c.extrude=.018; c.bevel_depth=.005; c.bevel_resolution=0; c.resolution_u=2; c.space_character=1.15; c.align_x='CENTER'; c.align_y='CENTER'; c.offset=.008
    o=bpy.data.objects.new('t',c); bpy.context.scene.collection.objects.link(o); m=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm=bmesh.new(); bm.from_mesh(m); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bpy.data.objects.remove(o)
    for v in bm.verts: v.co=Vector((2+v.co.x,2.76+v.co.y,.285+v.co.z))
    bm.normal_update(); p.add(bm,'wgl',lambda q,n:(q.x,q.y),smooth=None)
p=part('m_awn','shop')
for i in range(8):
    a=.1+i*.475; s='stripe' if i%2 else 'cream'
    p.at(a,2.46,.2,0,.42).box(0,-.02,0,.475,.02,1.15,s,0,far=True).end(); p.at(a,2.46-math.sin(.42)*1.15,.2+math.cos(.42)*1.15).box(0,-.16,-.015,.475,.02,.015,s,0,far=True).end()
p=part('m_arch','arch'); p.box(.27,0,-.17,.45,2.7,.18,'mwh',.016,far=True); p.box(3.55,0,-.17,3.73,2.7,.18,'mwh',.016,far=True); p.box(.2,2.7,-.19,3.8,2.92,.2,'mwh',.018,far=True)
# ================================================================ guns
def pr(p,pts,w,s,b=.005,x=0,far=True): p.ext(pts,x-w,x+w,s,b,axis='x',far=far); return p
def brl(p,z0,z1,y,r,s,x=0,seg=10,far=True,b=.003): l=z1-z0; p.at(x,y,z0,0,pi/2).lathe([(0,0),(r-b,0),(r,b),(r,l-b),(r-b,l),(0,l)],seg,s,far=far).end(); return p
def both(p,f):
    for s in(1,-1): f(s)
def gripp(p,z=0,s='grip',a=.3,l=.125,w=.019): p.at(0,.03,z,0,a); pr(p,[(-.03,.01),(.028,.01),(.022,-l),(-.034,-l-.012)],w,s,.009); pr(p,[(-.033,-.02),(-.028,-.02),(-.034,-l+.01),(-.04,-l+.01)],w*.8,'gmd',.002,far=False); p.end()
def guard(p,z0=.03,z1=.1,y=.03): pr(p,[(z0,y),(z0,y-.05),(z0+.012,y-.06),(z1-.012,y-.06),(z1,y-.05),(z1,y),(z1-.008,y),(z1-.008,y-.045),(z1-.016,y-.052),(z0+.016,y-.052),(z0+.008,y-.045),(z0+.008,y)],.006,'gdk',0,far=False); p.box(-.004,y-.035,z0+.03,.004,y,z0+.04,'glt',0)
def rail_(p,z0,z1,y,w=.014,s='gdk'): p.box(-w,y,z0,w,y+.01,z1,s,.002,far=True); [p.box(-w-.002,y+.008,z0+.006+i*.022,w+.002,y+.017,z0+.017+i*.022,s,0) for i in range(int((z1-z0)/.022))]
def dot(p,z,y):   # a little reflex sight
    p.box(-.018,y,z-.035,.018,y+.014,z+.03,'gdk',.003,far=True); [p.box(x-.0035,y+.014,z-.004,x+.0035,y+.056,z+.012,'gdk',.001,far=True) for x in(-.0195,.0195)]; p.box(-.023,y+.056,z-.006,.023,y+.063,z+.014,'gdk',.002,far=True); p.box(-.016,y+.016,z+.001,.016,y+.056,z+.005,'glens',0)
def scope(p,z0,z1,y,r=.02,R=.028): l=z1-z0; p.at(0,y,z0,0,pi/2).lathe([(0,.004),(r*.95,.004),(r*1.15,0),(r*1.15,l*.16),(r*.72,l*.24),(r*.72,l*.62),(R,l*.74),(R,l),(R*.86,l),(R*.86,l-.01),(0,l-.012)],14,'gdk',far=True).end(); p.at(0,y,z1-.009,0,pi/2).lathe([(0,0),(R*.86,0)],12,'glens').end(); p.at(0,y,z0+.0035,0,-pi/2).lathe([(0,0),(r*.9,0)],12,'glens').end(); brl(p,z0+l*.38,z0+l*.48,y,r*.95,'tier'); [p.box(-.011,y-r*1.4,z,.011,y-r*.5,z+.022,'gmd',.003,far=True) for z in(z0+l*.28,z0+l*.54)]; p.box(-.007,y+r*.6,z0+l*.4,.007,y+r*1.2,z0+l*.46,'gmd',.002)
def W(n): p=Part('w_'+n); p.aod=.06; return p
p=W('kestrel')   # assault rifle
pr(p,[(-.075,.034),(.07,.034),(.085,.05),(.24,.05),(.24,.112),(-.075,.112),(-.09,.1)],.0235,'gmd',.006); pr(p,[(-.05,.094),(.2,.094),(.2,.118),(-.05,.118)],.019,'gdk',.004); both(p,lambda s:p.box(s*.0225,.056,-.05,s*.0262,.088,.13,'tier',.003,far=True)); both(p,lambda s:p.box(s*.0225,.09,.05,s*.0255,.104,.12,'gdk',.001))
pr(p,[(.24,.048),(.49,.056),(.5,.064),(.5,.102),(.49,.11),(.24,.11)],.0265,'gdk',.008)
for i in range(5): both(p,lambda s:p.at(s*.0245,.083,.275+i*.042,0,.25).box(-.004,-.014,0,.004,.014,.022,'gmd',.002).end())
p.box(-.028,.05,.44,.028,.112,.465,'tier',.004,far=True); rail_(p,-.06,.49,.112); brl(p,.5,.63,.082,.0115,'gmd'); brl(p,.6,.67,.082,.0175,'gdk'); [p.box(-.02,.078,.612+i*.018,.02,.086,.62+i*.018,'gmd',0) for i in range(3)]
p.at(0,.034,.155,0,-.12); pr(p,[(-.03,.01),(.03,.01),(.036,-.07),(.055,-.145),(-.002,-.16),(-.026,-.08)],.0155,'gmd',.005); pr(p,[(-.006,-.13),(.056,-.116),(.06,-.145),(-.004,-.162)],.0175,'tier',.003); p.end()
brl(p,-.17,-.085,.084,.0135,'gdk'); pr(p,[(-.3,.108),(-.13,.108),(-.12,.096),(-.15,.07),(-.24,.052),(-.275,-.012),(-.3,-.012)],.02,'gdk',.007); pr(p,[(-.312,.11),(-.298,.11),(-.298,-.016),(-.312,-.016)],.021,'grip',.004); gripp(p); guard(p); dot(p,.06,.128); p.box(-.006,.128,.43,.006,.15,.436,'gdk',.001,far=True); p.at(.0,.05,.4,0,.1); pr(p,[(-.02,.0),(.016,.0),(.01,-.06),(-.016,-.06)],.013,'grip',.006); p.end()
p=W('petrel')   # submachine gun
pr(p,[(-.06,.03),(.24,.036),(.25,.046),(.25,.1),(.24,.108),(-.06,.108),(-.07,.098)],.0235,'gdk',.007); both(p,lambda s:p.box(s*.022,.06,.0,s*.0265,.092,.19,'tier',.004,far=True)); brl(p,.25,.34,.076,.019,'gmd',seg=12); [brl(p,.262+i*.016,.269+i*.016,.076,.0205,'gdk',far=False) for i in range(5)]; brl(p,.34,.352,.076,.014,'gdk')
pr(p,[(.11,.036),(.155,.036),(.16,-.13),(.118,-.136)],.0135,'gmd',.004); pr(p,[(.114,-.112),(.161,-.108),(.162,-.134),(.114,-.14)],.0155,'tier',.003); rail_(p,-.04,.22,.108); dot(p,.05,.124); gripp(p,l=.115); guard(p,.03,.1)
both(p,lambda s:p.box(s*.016,.082,-.235,s*.0225,.09,-.05,'gmd',.002,far=True)); pr(p,[(-.25,.1),(-.233,.1),(-.233,-.005),(-.25,-.005)],.0235,'grip',.005); p.at(0,.04,.21,0,-.15); pr(p,[(-.014,0),(.014,0),(.01,-.075),(-.01,-.075)],.013,'grip',.005); p.end()
p=W('broadside')   # pump shotgun
pr(p,[(-.07,.036),(.14,.03),(.16,.045),(.16,.1),(.13,.11),(-.05,.11),(-.075,.096)],.0255,'gmd',.007); both(p,lambda s:p.box(s*.024,.066,.0,s*.0282,.096,.11,'gdk',.003)); both(p,lambda s:p.box(s*.0245,.042,-.04,s*.0285,.058,.13,'tier',.003,far=True)); brl(p,.15,.62,.09,.0165,'gdk',seg=12); brl(p,.15,.56,.053,.0165,'gmd',seg=12); brl(p,.6,.63,.09,.02,'tier'); brl(p,.548,.575,.053,.0185,'gdk'); p.box(-.003,.106,.59,.003,.122,.604,'gbrs',0)
pr(p,[(.24,.028),(.43,.028),(.44,.04),(.44,.07),(.43,.08),(.24,.08),(.23,.07),(.23,.04)],.028,'gwd',.009); [p.box(-.03,.032,.262+i*.026,.03,.076,.272+i*.026,'gwd2',.003) for i in range(6)]
pr(p,[(-.32,.07),(-.07,.1),(-.05,.082),(-.07,.04),(-.13,.03),(-.3,-.035),(-.32,-.035)],.0205,'gwd',.009); pr(p,[(-.335,.072),(-.318,.072),(-.318,-.04),(-.335,-.04)],.021,'gred',.005); pr(p,[(-.06,.05),(-.005,.045),(-.045,-.07),(-.1,-.055)],.018,'gwd',.009); guard(p,.0,.085); [brl(p,-.0,.0,0,.001,'gred',far=False) for _ in()]
for i in range(4): p.at(.031,.05,-.03+i*.032).lathe([(0,0),(.0095,0),(.0095,.045),(0,.045)],8,'gred').lathe([(0,-.006),(.0105,-.006),(.0105,.006),(0,.006)],8,'gbrs').end()
p=W('sweeper')   # auto shotgun
pr(p,[(-.075,.03),(.18,.03),(.2,.045),(.2,.105),(.18,.115),(-.06,.115),(-.08,.1)],.028,'gdk',.008); both(p,lambda s:p.box(s*.0265,.056,-.05,s*.031,.094,.06,'tier',.004,far=True)); brl(p,.19,.5,.082,.021,'gmd',seg=12); pr(p,[(.19,.04),(.38,.046),(.39,.056),(.39,.106),(.38,.116),(.19,.116)],.0285,'golv',.009); [both(p,lambda s:p.box(s*.0275,.064,.215+i*.042,s*.0298,.1,.236+i*.042,'gdk',.002)) for i in range(4)]; brl(p,.49,.55,.082,.0265,'gdk'); [p.box(-.028,.078,.5+i*.016,.028,.086,.506+i*.016,'gmd',0) for i in range(3)]
p.at(0,.0,.105,pi/2,0,pi/2).lathe([(0,-.032),(.062,-.032),(.07,-.024),(.07,.024),(.062,.032),(0,.032)],18,'gmd',far=True).lathe([(0,-.036),(.03,-.036),(.03,.036),(0,.036)],12,'tier',far=True).end(); rail_(p,-.05,.37,.115); gripp(p,w=.021); guard(p,.022,.07); pr(p,[(-.3,.1),(-.08,.104),(-.08,.06),(-.17,.05),(-.28,-.02),(-.3,-.02)],.021,'golv',.009); pr(p,[(-.315,.102),(-.298,.102),(-.298,-.025),(-.315,-.025)],.0225,'grip',.005); p.box(-.005,.132,.34,.005,.154,.348,'gor',.001,far=True)
p=W('longsight')   # bolt-action sniper
pr(p,[(-.33,.072),(-.16,.088),(-.06,.078),(-.03,.06),(.46,.06),(.48,.05),(.46,.036),(.1,.026),(.02,.03),(-.02,.01),(-.07,-.07),(-.11,-.075),(-.1,-.015),(-.14,.01),(-.3,-.03),(-.33,-.03)],.0225,'golv',.01); pr(p,[(-.35,.076),(-.328,.076),(-.328,-.036),(-.35,-.036)],.0235,'grip',.006); pr(p,[(-.27,.1),(-.14,.1),(-.13,.086),(-.28,.072)],.016,'gdk',.006)
pr(p,[(-.06,.058),(.2,.058),(.2,.1),(-.06,.1)],.02,'gdk',.006); brl(p,.19,.86,.083,.0125,'gmd',seg=12); brl(p,.19,.3,.083,.0165,'gmd',seg=12); pr(p,[(.84,.066),(.93,.066),(.94,.075),(.94,.091),(.93,.1),(.84,.1)],.021,'gdk',.005); [both(p,lambda s:p.box(s*.0195,.076,.856+i*.026,s*.0225,.09,.87+i*.026,'glt',0)) for i in range(3)]
both(p,lambda s:p.box(s*.0215,.04,.2,s*.0245,.056,.42,'tier',.003,far=True)); scope(p,-.07,.2,.146,.02,.0285); p.tube([(.018,.085,-.03,.006),(.05,.07,-.035,.006),(.062,.062,-.036,.006)],6,'glt',far=True); p.ball(.066,.058,-.036,.0125,'gdk',1,far=True); pr(p,[(.07,.036),(.13,.036),(.128,-.045),(.072,-.05)],.0135,'gdk',.004); guard(p,.0,.07,.028)
both(p,lambda s:p.tube([(s*.014,.045,.44,.006),(s*.03,.03,.35,.005),(s*.032,.028,.28,.005)],5,'gmd',far=True))
p=W('sandpiper')   # pistol
pr(p,[(-.055,.07),(.16,.07),(.175,.082),(.175,.098),(.165,.108),(-.055,.108),(-.06,.1)],.0165,'gmd',.005); [both(p,lambda s:p.at(s*.0155,.09,-.045+i*.011,0,.25).box(-.002,-.014,0,.002,.014,.005,'gdk',0).end()) for i in range(5)]; pr(p,[(-.045,.045),(.13,.045),(.15,.058),(.15,.07),(-.045,.07)],.0155,'gdk',.004); brl(p,.17,.182,.09,.0085,'grip'); both(p,lambda s:p.box(s*.0155,.074,.06,s*.018,.086,.15,'tier',.002,far=True))
p.at(0,.05,-.01,0,.24); pr(p,[(-.032,.01),(.03,.01),(.022,-.105),(-.034,-.11)],.0165,'grip',.008); pr(p,[(-.036,-.102),(.026,-.096),(.026,-.112),(-.036,-.118)],.018,'tier',.004); p.end(); guard(p,.03,.085,.046); p.box(-.003,.108,.15,.003,.116,.158,'gwh',0); both(p,lambda s:p.box(s*.003,.108,-.05,s*.009,.117,-.042,'gwh',0))
p=W('curlew')   # tactical carbine: a bullpup
pr(p,[(-.26,.02),(-.1,.03),(-.03,.03),(.02,.04),(.24,.046),(.3,.06),(.3,.1),(.27,.112),(-.2,.112),(-.26,.1),(-.275,.06)],.0245,'gwh',.01); pr(p,[(-.28,.1),(-.262,.108),(-.25,.02),(-.275,.016)],.0255,'grip',.006); pr(p,[(-.2,.062),(.16,.07),(.2,.084),(.16,.098),(-.2,.098)],.0262,'gmd',.004); both(p,lambda s:p.box(s*.0255,.078,-.16,s*.0285,.086,.14,'tierg',.001,far=True)); brl(p,.29,.44,.08,.012,'gmd'); brl(p,.41,.48,.08,.018,'gdk'); rail_(p,-.14,.25,.112); dot(p,.05,.127)
p.at(0,.03,-.14,0,-.08); pr(p,[(-.028,.01),(.028,.01),(.036,-.1),(.05,-.14),(.0,-.15),(-.022,-.09)],.0155,'gdk',.005); pr(p,[(.0,-.13),(.05,-.12),(.052,-.142),(-.002,-.154)],.017,'tier',.003); p.end(); gripp(p,.01,a=.2); guard(p,.035,.12,.045); p.at(0,.046,.22,0,.1); pr(p,[(-.024,0),(.02,0),(.012,-.066),(-.018,-.066)],.0135,'grip',.006); p.end()
p=W('bosun')   # heavy revolver
pr(p,[(-.05,.045),(.1,.045),(.1,.06),(.3,.068),(.31,.078),(.31,.115),(.1,.12),(-.035,.12),(-.055,.1)],.0165,'glt',.006); p.at(0,.088,.005,0,pi/2).lathe([(0,0),(.034,0),(.038,.006),(.038,.07),(.034,.078),(0,.078)],12,'gmd',far=True).end(); rnd(6,lambda a,i:p.at(math.cos(a)*.037,.088+math.sin(a)*.037,.035,0,pi/2).lathe([(0,0),(.0075,.002),(.0075,.04),(0,.042)],6,'gdk').end()); brl(p,.3,.318,.1,.0125,'gdk'); p.box(-.012,.112,.1,.012,.127,.3,'tier',.003,far=True); [p.box(-.0135,.118,.12+i*.03,.0135,.129,.13+i*.03,'gdk',0) for i in range(6)]; p.box(-.004,.127,.285,.004,.142,.3,'gor',.001)
p.at(0,.06,-.03,0,.34); pr(p,[(-.03,.02),(.026,.0),(.016,-.07),(.022,-.115),(-.032,-.12),(-.034,-.05)],.0185,'gwd',.01); pr(p,[(-.034,-.108),(.023,-.104),(.023,-.118),(-.034,-.124)],.0195,'gbrs',.004); p.end(); pr(p,[(-.06,.11),(-.045,.11),(-.05,.145),(-.072,.15),(-.074,.142),(-.062,.136)],.006,'gdk',.002); guard(p,.015,.08,.047)
p=W('harrier')   # marksman rifle
pr(p,[(-.08,.034),(.2,.04),(.22,.052),(.22,.108),(-.06,.11),(-.085,.095)],.0225,'gtan',.007); both(p,lambda s:p.box(s*.0215,.062,-.04,s*.0252,.092,.14,'gdk',.003)); both(p,lambda s:p.box(s*.0225,.044,.0,s*.0255,.056,.18,'tier',.002,far=True)); pr(p,[(.22,.044),(.55,.056),(.56,.066),(.56,.1),(.55,.108),(.22,.11)],.0235,'gtan',.009); [both(p,lambda s:p.box(s*.0225,.07,.25+i*.05,s*.0245,.09,.28+i*.05,'gtan2',.003)) for i in range(6)]; brl(p,.55,.77,.08,.0115,'gmd'); brl(p,.72,.81,.08,.0165,'gdk'); rail_(p,-.05,.5,.109)
scope(p,-.03,.17,.158,.0175,.024); pr(p,[(.1,.04),(.155,.04),(.168,-.075),(.116,-.085)],.0145,'gdk',.005); gripp(p); guard(p); brl(p,-.15,-.08,.08,.0135,'gdk'); pr(p,[(-.31,.106),(-.13,.108),(-.13,.066),(-.2,.05),(-.28,-.005),(-.31,-.005)],.02,'gtan',.009); pr(p,[(-.325,.11),(-.308,.11),(-.308,-.012),(-.325,-.012)],.0215,'grip',.005)
p=W('thresher')   # light machine gun
pr(p,[(-.1,.026),(.22,.026),(.24,.04),(.24,.11),(.2,.126),(-.07,.126),(-.11,.105)],.032,'gdk',.008); pr(p,[(-.07,.112),(.16,.112),(.15,.14),(-.06,.14)],.027,'gmd',.007); both(p,lambda s:p.box(s*.0305,.07,.05,s*.035,.1,.21,'tier',.004,far=True)); brl(p,.23,.72,.082,.0165,'gmd',seg=12); pr(p,[(.24,.046),(.48,.05),(.49,.06),(.49,.11),(.47,.118),(.24,.118)],.0285,'gdk',.008); [both(p,lambda s:p.at(s*.027,.085,.27+i*.042).box(-.003,-.02,0,.003,.02,.024,'gmd',.003).end()) for i in range(5)]; brl(p,.69,.77,.082,.0235,'gdk')
p.box(-.11,-.085,.03,-.024,.02,.17,'golv',.014,far=True); p.box(-.113,-.05,.026,-.02,-.03,.174,'tier',.004,far=True); [p.at(-.048,.03+i*.016,.1,0,0,.5).box(-.022,-.005,-.03,.022,.005,.03,'gbrs',.003).end() for i in range(4)]; gripp(p,w=.021); guard(p,.03,.1,.026); pr(p,[(-.33,.11),(-.1,.112),(-.1,.06),(-.2,.05),(-.3,-.03),(-.33,-.03)],.022,'gdk',.01); pr(p,[(-.346,.114),(-.328,.114),(-.328,-.036),(-.346,-.036)],.0235,'grip',.006); both(p,lambda s:p.tube([(s*.012,.05,.52,.008),(s*.06,-.06,.58,.006)],5,'gmd',far=True)); dot(p,.03,.14); p.tube([(0,.118,.4,.008),(0,.165,.38,.008),(0,.165,.3,.008),(0,.118,.28,.008)],6,'gmd',far=True)
p=W('gannet')   # crossbow
pr(p,[(-.3,.07),(-.05,.082),(.44,.07),(.46,.055),(.42,.034),(.05,.026),(-.02,.02),(-.1,.024),(-.28,-.03),(-.3,-.03)],.019,'gdk',.009); pr(p,[(-.315,.074),(-.298,.074),(-.298,-.035),(-.315,-.035)],.0205,'grip',.005); p.box(-.0105,.072,.0,.0105,.084,.45,'gmd',.002,far=True); both(p,lambda s:p.box(s*.018,.04,.1,s*.0215,.056,.36,'tier',.003,far=True)); pr(p,[(.38,.03),(.47,.04),(.48,.07),(.47,.084),(.38,.088)],.03,'gmd',.008)
both(p,lambda s:(p.tube([(s*.02,.06,.44,.0145),(s*.11,.06,.46,.0125),(s*.2,.06,.42,.01),(s*.25,.06,.35,.0075)],8,'tier',far=True),p.at(s*.25,.06,.345).lathe([(0,-.012),(.022,-.012),(.022,.012),(0,.012)],12,'gdk',far=True).end(),p.tube([(s*.245,.064,.33,.0025),(0,.086,.06,.0025)],3,'gwh',far=True)))
brl(p,.05,.5,.094,.0055,'gwd',seg=6); p.at(0,.094,.49,0,pi/2).lathe([(.012,0),(0,.05)],6,'glt',far=True).end(); [p.at(0,.094,.07,0,0,a).box(.004,-.0015,0,.022,.0015,.06,'gor',0).end() for a in(.5,2.6,4.7)]; scope(p,-.06,.1,.142,.015,.021); gripp(p,w=.018); guard(p,.03,.1,.026)
p=W('lobber')   # grenade launcher: a drum of six
pr(p,[(-.07,.034),(.06,.034),(.06,.12),(-.05,.12),(-.08,.1)],.024,'gdk',.008); p.at(0,.075,.065,0,pi/2).lathe([(0,0),(.066,0),(.072,.008),(.072,.13),(.066,.138),(0,.138)],16,'gmd',far=True).end(); rnd(6,lambda a,i:p.at(math.cos(a)*.05,.075+math.sin(a)*.05,.2,0,pi/2).lathe([(0,0),(.017,0),(.017,.008),(.0,.014)],8,'gor').end()); brl(p,.1,.125,.075,.0755,'tier',seg=18); brl(p,.2,.46,.122,.0285,'golv',seg=14); brl(p,.43,.5,.122,.034,'gdk',seg=14); p.at(0,.122,.5005,0,pi/2).lathe([(0,0),(.025,0)],12,'grip').end(); pr(p,[(.2,.05),(.4,.07),(.4,.098),(.2,.1)],.018,'gdk',.006); p.at(0,.07,.35,0,.05); pr(p,[(-.022,0),(.02,0),(.014,-.085),(-.018,-.085)],.0155,'grip',.007); p.end()
gripp(p,w=.021); guard(p,.022,.06); pr(p,[(-.28,.1),(-.07,.11),(-.07,.07),(-.15,.055),(-.26,-.01),(-.28,-.01)],.02,'golv',.009); pr(p,[(-.295,.104),(-.278,.104),(-.278,-.016),(-.295,-.016)],.022,'grip',.005); rail_(p,.02,.06,.12); p.box(-.014,.15,.24,.014,.158,.36,'gdk',.002); p.box(-.005,.158,.34,.005,.18,.348,'gor',.001,far=True)
# ---- in the hand: the pickaxe, and what mends and throws
p=W('axe'); p.tube([(0,0,-.12,.016),(0,.004,.1,.0145),(0,.0,.5,.0165)],8,'gwd',far=True); p.tube([(0,0,-.1,.019),(0,.002,.02,.018)],8,'grip',far=True); [p.tube([(0,0,-.09+i*.03,.0205),(0,0,-.08+i*.03,.0205)],8,'gmd') for i in range(4)]; p.box(-.03,-.05,.435,.03,.05,.525,'gor',.012,far=True); p.box(-.034,-.018,.445,.034,.018,.515,'gmd',.006)
pr(p,[(.445,.045),(.515,.045),(.508,.13),(.462,.215),(.395,.28),(.44,.17)],.0165,'glt',.007); pr(p,[(.445,-.045),(.515,-.045),(.53,-.12),(.52,-.16),(.44,-.16),(.452,-.11)],.0165,'glt',.007); pr(p,[(.43,.2),(.462,.215),(.395,.28)],.008,'gwh',.002)
p=W('wraps'); p.at(0,0,0,0,0,pi/2).lathe([(0,-.05),(.05,-.05),(.056,-.044),(.056,.044),(.05,.05),(0,.05)],18,'gwh',far=True).lathe([(.0565,-.016),(.0575,-.014),(.0575,.014),(.0565,.016)],18,'ggn',far=True).lathe([(0,.051),(.018,.051)],10,'mgd').end(); p.at(0,-.054,.02,0,.1).box(-.044,-.003,0,.044,.003,.09,'gwh',.002,far=True).end(); [p.at(0,.0,0,0,0,s*pi/2).at(0,0,0).end().end() for s in()]
p=W('broth'); p.box(-.14,-.08,-.05,.14,.1,.05,'gwh',.022,far=True); p.box(-.142,.018,-.052,.142,.03,.052,'mgy',.004,far=True); [p.box(a,b,.046,c,d,.056,'ggn',.005,far=True) for a,b,c,d in((-.018,-.062,.018,.046),(-.054,-.026,.054,.01))]; p.tube([(-.045,.1,0,.009),(-.04,.135,0,.009),(.04,.135,0,.009),(.045,.1,0,.009)],6,'gmd',far=True); [p.box(x-.016,.008,.05,x+.016,.042,.062,'gmd',.003) for x in(-.09,.09)]
def flask(n,k,liq,cap,ring): 
    p=W(n); p.at(0,-.06*k,0,0,0,0,k).lathe([(0,0),(.05,0),(.062,.014),(.066,.05),(.058,.09),(.034,.122),(.025,.135)],16,liq,far=True).lathe([(.026,.134),(.024,.172),(.0,.172)],12,'mglass',far=True).lathe([(.022,.166),(.026,.17),(.026,.2),(.0,.202)],12,cap,far=True).lathe([(.0275,.128),(.032,.132),(.032,.142),(.0275,.146)],12,ring).lathe([(.0665,.034),(.0685,.038),(.0685,.062),(.0655,.066)],16,ring,far=True).end(); return p
flask('dram',.72,'blu','gmd','gwh'); flask('tonic',1.12,'blu','gdk','gwh'); p=flask('flagon',1.5,'gldl','gdk','gwh'); [p.tube([(s*.09,-.02,0,.01),(s*.135,.03,0,.01),(s*.085,.075,0,.01)],6,'gmd',far=True) for s in(1,-1)]
p=W('jar'); p.at(0,-.06,0).lathe([(0,0),(.03,.004),(.05,.03),(.054,.06),(.046,.09),(.028,.106),(0,.108)],14,'golv',far=True).lathe([(.024,.1),(.024,.128),(.0,.13)],10,'gmd',far=True).end(); [p.at(0,-.06,0).lathe([(.0545-abs(y-.055)*.12,y-.003),(.057-abs(y-.055)*.12,y),(.0545-abs(y-.055)*.12,y+.003)],14,'gdk').end() for y in(.036,.056,.076)]; p.tube([(.01,.066,0,.006),(.045,.06,0,.006),(.062,.01,0,.006)],5,'glt',far=True); p.at(-.03,.056,0,0,pi/2).lathe([(.014,-.002),(.019,0),(.014,.002)],12,'gbrs').end(); p.at(0,-.008,0).lathe([(.055,-.006),(.0565,0),(.055,.006)],14,'gyl',far=True).end()
def orb(n,c,c2): p=W(n); p.ball(0,0,0,.055,c,2,far=True); [p.at(0,0,0,q*pi/2,0,a).lathe([(.055,-.011),(.0625,-.009),(.0625,.009),(.055,.011)],18,c2,far=True).end() for q,a in((0,0),(0,pi/2),(1,pi/2))]; p.at(0,.056,0).lathe([(.02,0),(.02,.014),(0,.014)],10,'gdk',far=True).end(); return p
orb('gale','cyn','gmd'); orb('updraft','vio','gwh')
p=W('grapnel'); pr(p,[(-.07,.03),(.14,.035),(.16,.05),(.16,.1),(.14,.11),(-.05,.11),(-.075,.09)],.027,'gor',.01); both(p,lambda s:p.at(s*.028,.072,.05,0,0,s*-pi/2).lathe([(0,0),(.034,0),(.03,.008),(0,.008)],14,'gmd',far=True).end()); brl(p,.15,.22,.075,.017,'gdk'); p.at(0,.075,.22); brl(p,0,.07,0,.008,'glt'); rnd(3,lambda a,i:p.at(0,0,0,0,0,a).tube([(0,.006,.06,.006),(0,.04,.05,.006),(0,.055,.018,.002)],5,'glt',far=True).end()); p.end(); gripp(p,w=.02); guard(p,.022,.085)
p=W('nest'); p.box(-.085,-.06,-.085,.085,.02,.085,'mwh',.01,far=True); [p.box(x-.022,.02,z-.022,x+.022,.05,z+.022,'mwh',.005,far=True) for x in(-.063,0,.063) for z in(-.063,0,.063) if x or z]; p.box(-.03,-.06,.082,.03,-.005,.09,'sorg',.004,far=True); p.tube([(0,.0,0,.004),(0,.13,0,.004)],5,'gmd',far=True); p.box(.0,.085,-.003,.06,.125,.003,'sorg',0,far=True)
p=W('flare'); brl(p,-.0,.0,0,.001,'gor') if False else None; pr(p,[(-.05,.05),(.05,.05),(.06,.07),(.05,.105),(-.045,.105),(-.06,.085)],.018,'gor',.006); brl(p,.04,.17,.08,.0225,'gor',seg=12); brl(p,.15,.178,.08,.0265,'gdk',seg=12); p.at(0,.08,.1785,0,pi/2).lathe([(0,0),(.018,0)],10,'wgl').end(); gripp(p,-.01,'gdk',.3,.105,.017); guard(p,.022,.075,.05)
# ================================================================ loot
p=Part('l_box'); p.aod=.3; p.box(-.56,.04,-.34,.56,.46,.34,'snvy',.05,far=True); p.box(-.5,.44,-.28,.5,.475,.28,'gldl',0,far=True)
for x in(-.57,.43): p.box(x,.0,-.36,x+.14,.3,.36,'gyl',.02,far=True); p.box(x,.3,-.36,x+.14,.47,.36,'gmd',.014,far=True)
p.box(-.43,.2,.335,.43,.25,.352,'cyn',0,far=True); p.box(-.13,.3,.33,.13,.47,.39,'gyl',.014,far=True); p.box(-.06,.33,.385,.06,.42,.402,'gdk',.005); [p.box(-.38+i*.2,.06,.335,-.24+i*.2,.16,.35,'sblu',.006) for i in(0,3)]; [p.box(s*.57,.24,-.12,s*.62,.3,.12,'gmd',.012,far=True) for s in(-1,1)]
p=Part('l_lid'); p.aod=.3; p.ext([(0,0),(.68,0),(.68,.08),(.58,.2),(.1,.2),(0,.08)],-.56,.56,'snvy',.03,axis='x',far=True)
for x in(-.57,.43): p.ext([(-.02,0),(.7,0),(.7,.09),(.595,.22),(.085,.22),(-.02,.09)],x,x+.14,'gyl',.016,axis='x',far=True)
p.ext([(.69,.01),(.7,.01),(.7,.075),(.69,.075)],-.43,.43,'cyn',0,axis='x',far=True) if False else p.box(-.43,.03,.675,.43,.07,.69,'cyn',0,far=True); p.box(-.13,-.02,.66,.13,.1,.71,'gyl',.012,far=True); p.at(0,.205,.34,0,-pi/2).ext([(-.1,-.02),(.0,-.12),(.1,-.02),(.1,.07),(0,-.03),(-.1,.07)],-.004,.008,'sblu',0).end()
p=Part('l_drop'); p.aod=.5; p.box(-.74,.08,-.74,.74,1.24,.74,'sorg',.04,far=True)
for s in(-1,1):
    for t in(-1,1): p.box(s*.78-.1*(s>0)-.0*(s<0),0,t*.78-.1*(t>0),s*.78+.1*(s<0),1.34,t*.78+.1*(t<0),'gmd',.02,far=True)
for y in(.0,1.22): p.box(-.79,y,-.79,.79,y+.12,.79,'gdk',.02,far=True)
for k in range(4): p.at(0,0,0,k*pi/2).box(-.5,.6,.735,.5,.72,.765,'wgl',0,far=True).box(-.66,.16,.735,-.2,.48,.76,'gwh',.012,far=True).box(.2,.16,.735,.66,.48,.76,'gwh',.012,far=True).ext([(-.2,.82),(0,1.02),(.2,.82),(.2,.92),(0,1.12),(-.2,.92)],.735,.765,'gwh',0).end()
p.box(-.5,1.34,-.5,.5,1.38,.5,'gmd',.01,far=True)
# ================================================================ the airship everyone jumps from (front +z, its keel at y 0)
p=Part('airship'); p.aod=3
def hull_(t): return math.sin(pi*min(1,max(0,t)))**.62
N=22
for k in range(8):   # gores, in the season's colours
    bm=bmesh.new(); R_=[]
    for i in range(N+1):
        t=i/N; z=-17+34*t; r=6.2*(math.sin(pi*t**.86)**.6 if 0<t<1 else 0)+.02; R_.append([bm.verts.new((math.cos((k+u/3)*pi/4+pi/8)*r,12+math.sin((k+u/3)*pi/4+pi/8)*r,z)) for u in range(4)])
    for a,b in zip(R_,R_[1:]):
        for u in range(3): bm.faces.new((a[u],b[u],b[u+1],a[u+1]))
    bm.normal_update(); c=Vector((0,12,0)); f=max(bm.faces,key=lambda f:f.calc_area()); 
    if (f.calc_center_median()-c).dot(f.normal)<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
    o=p.add(bm,('sorg','gwh')[k%2],lambda v,n:(v.x+v.y,v.z),smooth=True); p.far.append(o)
for z,w in((-9.5,.5),(9.5,.5)):
    t=(z+17)/34; r=6.2*math.sin(pi*t**.86)**.6+.06; p.at(0,12,z-w/2,0,pi/2).lathe([(r,0),(r+.05,w/2),(r,w)],32,'snvy',far=True).end()
p.at(0,12,16.2,0,pi/2).lathe([(1.7,0),(1.2,.7),(.0,1.15)],16,'snvy',far=True).end()
for a in(0,pi/2,pi,3*pi/2): p.at(0,12,0,0,0,a); p.ext([(-16.4,1.6),(-10.2,4.0),(-12.2,7.4),(-16.6,7.6)],-.16,.16,'snvy',.06,axis='x',far=True); p.ext([(-16.7,2.4),(-16.3,2.4),(-16.3,7.2),(-16.7,7.2)],-.2,.2,'sorg',.04,axis='x',far=True); p.end()
for s in(-1,1):
    for z in(-3.2,0,3.2): p.tube([(s*1.5,3.3,z,.07),(s*2.6,6.6,z*1.25,.07)],6,'gmd',far=True)
p.ext([(-5.4,.5),(-4.6,0),(4.4,0),(5.8,1.2),(5.9,2.2),(5.2,3.2),(-5.4,3.2)],-1.75,1.75,'gwh',.18,axis='x',far=True); p.box(-1.95,3.15,-5.6,1.95,3.45,5.3,'snvy',.08,far=True); p.ext([(-5.5,.9),(5.5,.9),(5.6,1.3),(-5.5,1.3)],-1.8,1.8,'sorg',0,axis='x',far=True)
for s in(-1,1):
    for i in range(5): p.box(s*1.72,1.6,-4.6+i*1.75,s*1.82,2.7,-3.3+i*1.75,'glens',.03,far=True)
    p.tube([(s*1.7,2.2,-3,.16),(s*3.7,2.5,-3,.14)],8,'gmd',far=True); p.at(s*4.1,2.5,-4.2,0,pi/2).lathe([(0,0),(.5,.3),(.62,1.0),(.5,2.2),(.3,2.5),(0,2.6)],14,'sorg',far=True).end(); [p.at(s*4.1,2.5,-4.35,0,0,a+s*.4).box(-.1,0,-.05,.1,1.5,.03,'gdk',.02,far=True).end() for a in(0,2.094,4.189)]
p.ext([(5.0,1.5),(5.84,1.5),(5.86,2.2),(5.3,2.9),(5.0,2.9)],-1.5,1.5,'glens',.03,axis='x',far=True); p.box(-1.3,-.15,-2.4,1.3,.05,2.4,'gyl',.03,far=True); p.box(-1.1,-.2,-2.2,1.1,-.1,2.2,'wgl',0,far=True)
# ================================================================ the airstrip
p=L('ctower',3); wall(p,4.6,0,30,.5,'mwh',[(0,1.3,3.2,0),(pi,1.3,3.2,0)]+[(a,.7,2.2,y) for y,a in((8,1.57),(15,4.71),(22,1.57))],24,r1=3.7,trim='sorg')
for y in(6,20): r0=4.6-(y/30)*.9; p.lathe([(r0+.03,y),(r0-.02,y+1.2)],24,'sorg',far=True)
deck(p,.1,5.4,'mconc',0,.8,24); deck(p,30,7.2,'mconc',2.4,.5,28,rim='mgd'); p.lathe([(3.7,26.5),(7.0,29.5)],28,'mwh',far=True)
wall(p,5.2,30,31.1,.25,'mwh',[(0,1.1,1.1,30),(pi,1.1,1.1,30)],24); rnd(8,lambda a,i:p.tube([(math.cos(a+.39)*5.05,31.1,math.sin(a+.39)*5.05,.11),(math.cos(a+.39)*5.5,34.2,math.sin(a+.39)*5.5,.11)],6,'mwh',far=True)); p.lathe([(5.1,31.1),(5.55,34.2)],24,'mglass') if False else None
deck(p,34.7,6.3,'snvy',2.4,.5,28); p.lathe([(6.35,34.15),(6.5,34.45),(6.35,34.75)],28,'sorg',far=True); p.tube([(3.6,34.7,0,.12),(3.6,41,0,.05)],8,'sred',far=True); cc(p,3.6,34.7,0,.2,6); p.ball(3.6,41.1,0,.22,'gor',1,far=True); p.at(-3.6,34.7,0).lathe([(.3,0),(.25,1.1),(0,1.1)],10,'mgd',far=True).at(0,1.5,0,.6,.5).lathe([(0,0),(1.0,.3),(1.15,.55)],16,'mwh',far=True).end().end(); cc(p,-3.6,34.7,0,.5,2)
p=L('hangar',2.5); R9=9; n=12; D=11
for i in range(n):
    a0,a1=i*pi/n,(i+1)*pi/n; P=lambda a,q:(math.cos(a)*(R9+q),1.4+math.sin(a)*(R9*.82+q)); (x0,y0),(x1,y1)=P(a0,0),P(a1,0); (u0,v0),(u1,v1)=P(a0,.3),P(a1,.3)
    hexa(p,[(x0,y0,-D),(u0,v0,-D),(u1,v1,-D),(x1,y1,-D),(x0,y0,D),(u0,v0,D),(u1,v1,D),(x1,y1,D)],'mwh' if i%4 else 'sblu'); cb(p,min(x0,x1,u0,u1),min(y0,y1),-D,max(x0,x1,u0,u1),max(v0,v1),D)
for s in(-1,1): bx(p,s*R9,0,-D,s*(R9+.35),1.5,D,'mconc',.05); p.box(s*(R9-.1),0,D-.3,s*(R9+.6),1.7,D+.25,'sorg',.05,far=True); p.box(s*(R9-.1),0,-D-.25,s*(R9+.6),1.7,-D+.3,'sorg',.05,far=True)
for z in(-D,D):
    for i in range(n): a0,a1=i*pi/n,(i+1)*pi/n; p.at(math.cos((a0+a1)/2)*(R9+.2),1.4+math.sin((a0+a1)/2)*(R9*.82+.2),z,0,0,(a0+a1)/2).box(-.16,-1.22,-.3,.3,1.22,.3,'sorg',.04,far=True).end()
p.box(-R9,-.4,-D,R9,.06,D,'mconc',0,far=True); cb(p,-R9,-.4,-D,R9,.06,D); bx(p,-R9,0,-D,-3,5.6,-D+.3,'mwh',.04); bx(p,3,0,-D,R9,5.6,-D+.3,'mwh',.04); [p.box(x-.6,4.4+.0*i,-9+i*4.5,x+.6,4.5,-7.6+i*4.5,'wgl',0) for x in(0,) for i in()]; [p.box(-.9,8.3,-8+i*5,.9,8.42,-6.6+i*5,'wgl',0) for i in range(4)]
p=L('plane',2); p.at(0,1.9,0,0,pi/2).lathe([(0,-4.6),(.22,-4.4),(.42,-3),(.82,-.6),(.95,.8),(.9,2.0),(.7,2.6),(0,2.7)],14,'gwh',far=True).lathe([(.955,.5),(.965,.8),(.95,1.1)],14,'sred',far=True).end(); p.at(0,1.9,2.66,0,pi/2).lathe([(.34,0),(.2,.3),(0,.42)],12,'sred',far=True).end(); [p.at(0,1.9,2.84,0,0,a).box(-.09,0,-.02,.09,1.15,.03,'gdk',.02,far=True).end() for a in(.4,.4+2.094,.4+4.189)]
p.ext([(-.5,2.55),(1.5,2.55),(1.0,3.15),(.1,3.25),(-.4,3.0)],-.52,.52,'glens',.1,axis='x',far=True); p.box(-5.6,2.9 if False else 1.5,-.2,5.6,1.66,1.4,'sred',.06,far=True); [p.box(s*4.4,1.66,-.1,s*5.5,1.69,1.3,'gwh',0) for s in(-1,1)]; p.box(-1.9,2.1,-4.5,1.9,2.2,-3.7,'sred',.04,far=True); p.ext([(-4.6,2.1),(-3.4,2.1),(-4.1,3.5),(-4.7,3.5)],-.07,.07,'sred',.03,axis='x',far=True)
for x,z in((-1.1,.7),(1.1,.7),(0,-4.1)): h=.42 if z>0 else .26; p.at(x,h,z,0,0,pi/2).lathe([(0,-.12),(h,-.12),(h,.12),(0,.12)],12,'gdk',far=True).lathe([(0,-.13),(h*.5,-.13),(h*.5,.13),(0,.13)],8,'glt').end(); p.tube([(x,h,z,.06),(x*.6,1.5,z,.06)],5,'glt',far=True)
cb(p,-5.6,1.5,-.2,5.6,1.66,1.4); cb(p,-.85,1.0,-4.4,.85,2.8,2.7)
# ================================================================ the container yard: a box one storey high and two cells long
for n,op in(('cargo',0),('cargoO',1)):
    p=L(n,1.5); X,Y,D=1.9,3.14,3.96
    def side(x0,x1): p.box(x0,.12,-D+.1,x1,Y-.1,D-.1,'crgd',0,far=True); [p.box(min(x0,x1)-(.05 if x0<0 else 0),.2,-D+.25+i*.38,max(x0,x1)+(.05 if x0>0 else 0),Y-.2,-D+.45+i*.38,'crgd',.02,shade=.93) for i in range(20)]
    side(-X,-X+.08); side(X-.08,X); p.box(-X,Y-.1,-D,X,Y,D,'crgd',.03,far=True); p.box(-X,0,-D,X,.14,D,'crgd',.03,far=True,shade=.8)
    for x in(-X,X-.16):
        for z in(-D,D-.16): p.box(x-.03,0,z-.03,x+.19,Y+.03,z+.19,'crgd',.02,far=True,shade=.86)
    if op: cb(p,-X,0,-D,-X+.1,Y,D); cb(p,X-.1,0,-D,X,Y,D); cb(p,-X,Y-.1,-D,X,Y,D); cb(p,-X,0,-D,X,.14,D); [p.at(s*(X-.02),0,D,s*1.9 if s>0 else s*1.9).box(0 if s<0 else -.0,.16,-.03,(1.8),Y-.12,.04,'crgd',.02,shade=.95).end() for s in()]
    else:
        cb(p,-X,0,-D,X,Y,D)
        for z,t in((D,1),(-D,-1)):
            for s in(-1,1): p.box(s*.03,.16,z-.06*t,s*(X-.12),Y-.14,z+.02*t,'crgd',.02,far=True,shade=.95); [p.tube([(s*q,.2,z+.06*t,.03),(s*q,Y-.2,z+.06*t,.03)],5,'glt') for q in(.45,1.15)]; p.box(s*.5,1.1,z+.04*t,s*1.15,1.2,z+.1*t,'glt',.01)
    [p.box(s*X+.0,2.1,-1.5,s*(X+.065),2.55,1.5,'mwh',0,far=True) for s in(-1,1)]
# ================================================================ gardens, streets and the lobby
p=Part('mailbox'); p.box(-.06,0,-.06,.06,1.0,.06,'mwh',.012,far=True); p.ext([(-.14,1.0),(.14,1.0),(.14,1.16),(.1,1.26),(0,1.3),(-.1,1.26),(-.14,1.16)],-.24,.24,'sblu',.02,far=True); p.box(.14,1.1,.02,.17,1.34,.07,'sred',0); p.box(.14,1.26,-.1,.17,1.34,.07,'sred',0)
p=Part('wbin'); p.ext([(-.27,.1),(.27,.1),(.33,.95),(-.33,.95)],-.3,.3,'ggn',.03,far=True); p.box(-.36,.95,-.36,.36,1.04,.34,'mdk',.02,far=True); [p.at(x,.12,-.28,0,0,pi/2).lathe([(0,-.05),(.12,-.05),(.12,.05),(0,.05)],10,'gdk').end() for x in(-.26,.26)]
p=Part('pfence')   # two metres of white picket, along x
for y in(.3,.78): p.box(-1,y,-.03,1,y+.09,.03,'mwh',.008,far=True)
for i in range(8): x=-.875+i*.25; p.ext([(x-.07,.05),(x+.07,.05),(x+.07,1.0),(x,1.1),(x-.07,1.0)],.03,.06,'mwh',.006,far=i%2==0)
p=Part('drive'); p.box(-1.6,-.3,-3,1.6,.035,3,'mconc',.01,far=True); [p.box(-1.6,.034,-3+i*1.5-.02,1.6,.037,-3+i*1.5+.02,'mgd',0) for i in range(1,4)]
p=Part('hoop'); p.tube([(0,0,0,.08),(0,2.9,0,.07),(0,3.1,.6,.06)],8,'gdk',far=True); p.box(-.9,2.7,.6,.9,3.9,.68,'mwh',.02,far=True); p.box(-.35,2.95,.68,.35,3.45,.69,'sred',0); p.box(-.3,3.0,.685,.3,3.4,.7,'mwh',0); p.at(0,3.0,.95).lathe([(.23,0),(.255,.012),(.23,.024)],14,'sorg',far=True).end(); [p.tube([(math.cos(a)*.23,3.0,.95+math.sin(a)*.23,.008),(math.cos(a)*.13,2.6,.95+math.sin(a)*.13,.008)],3,'mwh') for a in(i*pi/4 for i in range(8))]; p.ball(.9,.14,.7,.14,'sorg',2,far=True)
p=Part('tramp'); p.lathe([(1.5,.62),(1.62,.66),(1.62,.74),(1.5,.78),(1.34,.76)],20,'sblu',far=True); p.lathe([(1.36,.74),(0,.72)],20,'gdk',far=True); rnd(6,lambda a,i:p.tube([(math.cos(a)*1.5,.66,math.sin(a)*1.5,.04),(math.cos(a)*1.45,0,math.sin(a)*1.45,.04)],6,'glt',far=True))
p=L('stage',1.5); p.lathe([(6.4,-1.2),(6.4,.0),(6.2,.12),(0,.12)],6,'mdk',far=True); p.lathe([(5.9,.12),(5.9,.3),(5.75,.36),(0,.36)],36,'gwh',far=True); p.lathe([(5.2,.361),(5.2,.38),(4.9,.38),(4.9,.361)],36,'cyn',far=True); p.lathe([(4.7,.361),(4.7,.4),(4.62,.42),(0,.42)],36,'snvy',far=True); p.lathe([(3.1,.421),(3.1,.432),(2.9,.432),(2.9,.421)],36,'sorg',far=True); cc(p,0,-1.2,0,5.9,1.56); cc(p,0,-1,0,4.7,1.42)
rnd(6,lambda a,i:(p.at(math.cos(a)*5.5,.36,math.sin(a)*5.5,-a).box(-.25,0,-.5,.25,.28,.5,'snvy',.04,far=True).box(-.27,.1,-.4,-.24,.2,.4,'cyn',0,far=True).end()))
