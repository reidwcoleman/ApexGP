"""Kitefall's cars: three designs of our own, drawn as sections and lofted, with arches and cockpit cut out of the solid (part of kit.py's run).
Metres, y up, nose at +z, ground at y 0. Lamps, vents, seams and glass lines are laid on the finished skin by casting rays at it."""
from kitlib import *
slot('cpaint','plain',0xffffff,1); slot('cglass','plain',0x18222a); slot('ctrim','plain',0x15191d,0,.2); slot('ccarb','plate',0x23292e,0,.35); slot('cdark','plain',0x0b0d10); slot('cseat','cloth',0x2c3036); slot('cseat2','cloth',0xc9503a)
slot('cscreen','plain',0x35c8ff,0,0,1.2); slot('ctyre','plain',0x17191b); slot('crim','plain',0xb9c0c6,0,.85); slot('crimd','plain',0x3a4046,0,.7); slot('cbrake','plain',0xe8402c,0,.2); slot('cdisc','plate',0x8f979d,0,.8); slot('chead','plain',0xf4f8ff,0,0,2.2); slot('ctail','plain',0xff2a20,0,0,1.9); slot('cchrome','plain',0xd9dee2,0,.9); slot('camber','plain',0xff9a2a,0,0,.8)
def keys(T):
    """a smooth curve through the keys (monotone cubic)"""
    T=sorted(T); X=[k[0] for k in T]; Y=[k[1] for k in T]; n=len(X); d=[(Y[i+1]-Y[i])/(X[i+1]-X[i]) for i in range(n-1)]; m=[d[0]]+[0 if d[i-1]*d[i]<=0 else 2*d[i-1]*d[i]/(d[i-1]+d[i]) for i in range(1,n-1)]+[d[-1]]
    def f(x):
        if x<=X[0]: return Y[0]
        if x>=X[-1]: return Y[-1]
        i=max(j for j in range(n-1) if X[j]<=x); h=X[i+1]-X[i]; t=(x-X[i])/h
        return (2*t**3-3*t*t+1)*Y[i]+(t**3-2*t*t+t)*h*m[i]+(-2*t**3+3*t*t)*Y[i+1]+(t**3-t*t)*h*m[i+1]
    return f
def mix(a,b,t): return a+(b-a)*t
def split(p,bm,far,ang=.62,shade=1):
    """weld in a mesh whose faces carry slots (material_index), its normals split wherever it turns sharply"""
    bm.normal_update(); by={}
    for f in bm.faces: by.setdefault(f.material_index,[]).append(f)
    for mi,fs in by.items():
        P=[];Q=[];U=[];F=[];S=set(fs)
        cache={}
        for f in fs:
            ix=[]
            for v in f.verts:
                n=Vector((0,0,0))
                for g in v.link_faces:
                    if g.normal.length>0 and f.normal.length>0 and g.normal.angle(f.normal,0)<ang: n+=g.normal*g.calc_area()
                n=n.normalized() if n.length>1e-9 else f.normal.copy(); k=(v.index,round(n.x,2),round(n.y,2),round(n.z,2))
                if k not in cache:
                    cache[k]=len(P); P.append(v.co.copy()); Q.append(n); a=max(range(3),key=lambda i:abs(n[i])); u,w=[(2,1),(0,2),(0,1)][a]; U.append((v.co[u],v.co[w]))
                ix.append(cache[k])
            for i in range(1,len(ix)-1): F.append((ix[0],ix[i],ix[i+1]))
        (p.far if far else p.near).append((P,Q,U,F,mi,shade))
def loft(rows,slotof,close=True):
    bm=bmesh.new(); R=[[bm.verts.new(q) for q in r] for r in rows]; n=len(rows[0])
    for i in range(len(R)-1):
        for k in range(n if close else n-1):
            k2=(k+1)%n
            try: f=bm.faces.new((R[i][k],R[i][k2],R[i+1][k2],R[i+1][k])); f.material_index=slotof(i,k)
            except ValueError: pass
    if close:
        for e in (R[0][::-1],R[-1]): f=bm.faces.new(e); f.material_index=slotof(0 if e is not R[-1] else len(R)-1,0)
    return bm
def cut(bm,cutters):
    """take solids out of a solid (Blender's exact boolean); the hole keeps the cutter's slot"""
    def ob(b,n):
        me=bpy.data.meshes.new(n)
        for s in SLOTS: me.materials.append(bpy.data.materials.get(s['n']) or bpy.data.materials.new(s['n']))
        bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(me); b.free(); o=bpy.data.objects.new(n,me); bpy.context.scene.collection.objects.link(o); return o
    A=ob(bm,'body'); L=[ob(c,'cut') for c in cutters]
    for c in L: m=A.modifiers.new('b','BOOLEAN'); m.operation='DIFFERENCE'; m.object=c; m.solver='EXACT'
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(A.evaluated_get(dg)); out=bmesh.new(); out.from_mesh(me)
    for o in [A]+L: bpy.data.objects.remove(o,do_unlink=True)
    bmesh.ops.dissolve_degenerate(out,edges=out.edges,dist=1e-4); bmesh.ops.triangulate(out,faces=[f for f in out.faces if len(f.verts)>4]); out.verts.index_update(); out.normal_update(); return out
def drum(x0,x1,y,z,r,seg,sl):
    bm=bmesh.new(); a=[bm.verts.new((x0,y+math.sin(k*2*pi/seg)*r,z+math.cos(k*2*pi/seg)*r)) for k in range(seg)]; b=[bm.verts.new((x1,v.co.y,v.co.z)) for v in a]
    fs=[bm.faces.new(a),bm.faces.new(b[::-1])]+[bm.faces.new((a[k],b[k],b[(k+1)%seg],a[(k+1)%seg])) for k in range(seg)]
    for f in fs: f.material_index=SI[sl]
    return bm
def prism(pts,x0,x1,sl):
    """an outline in (z,y) drawn out sideways"""
    bm=bmesh.new(); a=[bm.verts.new((x0,y,z)) for z,y in pts]; b=[bm.verts.new((x1,y,z)) for z,y in pts]; n=len(a)
    for f in [bm.faces.new(a),bm.faces.new(b[::-1])]+[bm.faces.new((a[k],b[k],b[(k+1)%n],a[(k+1)%n])) for k in range(n)]: f.material_index=SI[sl]
    return bm
class Skin:
    def __init__(s,p,bm): s.p=p; s.t=BVHTree.FromBMesh(bm)
    def hit(s,d,a,b):
        """d: side s, front f, back b, top t"""
        o,v={'s':((3,b,a),(-1,0,0)),'f':((a,b,4),(0,0,-1)),'b':((a,b,-4),(0,0,1)),'t':((a,3,b),(0,-1,0))}[d]; h=s.t.ray_cast(Vector(o),Vector(v)); return (h[0],h[1]) if h[0] else (None,None)
    def patch(s,d,poly,sl,off=.004,both=True,cuts=6,far=False,shade=1):
        """a shape laid on the skin: drawn flat (side: z,y; front and back: x,y; top: x,z), then dropped on it"""
        bm=bmesh.new(); f=bm.faces.new([bm.verts.new((a,b,0)) for a,b in poly]); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=cuts,use_grid_fill=True); bmesh.ops.triangulate(bm,faces=bm.faces[:]); bad=[]
        for v in bm.verts:
            h,n=s.hit(d,v.co.x,v.co.y)
            if h is None: bad.append(v)
            else: v.co=h+n*(off+.003)
        bmesh.ops.delete(bm,geom=bad,context='VERTS'); bm.normal_update()
        want={'s':Vector((1,0,0)),'f':Vector((0,0,1)),'b':Vector((0,0,-1)),'t':Vector((0,1,0))}[d]; bmesh.ops.reverse_faces(bm,faces=[f for f in bm.faces if f.normal.dot(want)<0]); bm.verts.index_update()
        for f in bm.faces: f.material_index=SI[sl]
        m=bm.copy()
        for q in ([bm] if not both else [bm,m]):
            if q is m:
                for v in q.verts: v.co.x*=-1
                bmesh.ops.reverse_faces(q,faces=q.faces); q.verts.index_update()
            split(s.p,q,False,1.2,shade)
            if far: split(s.p,q,True,1.2,shade)
        bm.free(); m.free()
    def seam(s,d,pts,w=.011,sl='cdark',both=True,n=10,close=False):
        """a shut line"""
        P=[]; pts=pts+[pts[0]] if close else pts
        for (a,b),(c,e) in zip(pts,pts[1:]):
            for i in range(n): h=s.hit(d,mix(a,c,i/n),mix(b,e,i/n)); h[0] is not None and P.append(h)
        h=s.hit(d,*pts[-1]); h[0] is not None and P.append(h)
        for sg in ((1,-1) if both else (1,)):
            bm=bmesh.new(); L=[]
            for i,(q,nn) in enumerate(P):
                t=(P[min(i+1,len(P)-1)][0]-P[max(i-1,0)][0]).normalized(); u=t.cross(nn).normalized()*w/2; L.append([bm.verts.new(((q+u+nn*.0025).x*sg,(q+u+nn*.0025).y,(q+u+nn*.0025).z)),bm.verts.new(((q-u+nn*.0025).x*sg,(q-u+nn*.0025).y,(q-u+nn*.0025).z))])
            for a,b in zip(L,L[1:]):
                f=bm.faces.new((a[0],a[1],b[1],b[0]) if sg>0 else (a[1],a[0],b[0],b[1])); f.material_index=SI[sl]
            bm.normal_update()
            if len(P)>1 and bm.faces[:][0].normal.dot(Vector((P[0][1].x*sg,P[0][1].y,P[0][1].z)))<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
            bm.verts.index_update(); split(s.p,bm,False,1.2); bm.free()
def both(f):
    for s in (1,-1): f(s)
def wheel(name,r,w,spokes,style):
    p=Part(name); p.at(0,0,0,0,0,-pi/2)   # (turned so the axle lies along x, its face to +x)
    p.lathe([(r*.70,-w/2),(r*.93,-w/2+.004),(r,-w/2+.03),(r,w/2-.03),(r*.93,w/2-.004),(r*.70,w/2)],28,'ctyre'); p.lathe([(r*.72,w/2-.004),(r*.70,w/2+.006),(r*.665,w/2-.004),(r*.64,w/2-.05),(r*.62,-w/2)],28,'crim')
    for q in(-.055,.055): p.lathe([(r+.0015,q-.007),(r+.0015,q+.007)],28,'cdark')
    p.lathe([(.06,w/2-.09),(.05,w/2-.05),(.028,w/2-.035),(0,w/2-.035)],14,'crimd'); p.lathe([(.026,w/2-.045),(.022,w/2-.03),(0,w/2-.028)],10,'cbrake')
    for i in range(spokes):
        a=i*2*pi/spokes
        for s in((-1,1) if style!='five' else (0,)):
            p.at(0,0,0,a); L=r*.655
            if style=='five': p.ext([(.03,-.035),(L*.55,-.03),(L,-.055),(L,.055),(L*.55,.03),(.03,.035)],w/2-.075,w/2-.035,'crim',.008,axis='y')
            else: p.ext([(.03,-.012),(L,s*.055-.012),(L,s*.055+.012),(.03,.012)],w/2-.07,w/2-.03,'crim' if style=='twin' else 'crimd',.005,axis='y')
            p.end()
    for i in range(5): a=i*2*pi/5; p.ball(math.cos(a)*.045,w/2-.04,math.sin(a)*.045,.008,'cchrome',0)
    p.end(); s=p.near
    q=Part(name+'x'); PARTS.pop(name+'x'); q.at(0,0,0,0,0,-pi/2).lathe([(r*.70,-w/2),(r,-w/2+.02),(r,w/2-.02),(r*.68,w/2)],14,'ctyre').lathe([(r*.68,w/2-.02),(0,w/2-.05)],14,'crim').end(); p.far=q.near; return p
def car(name,d):
    p=Part(name); W,S,C,B,T=[keys(d[k]) for k in 'WSCBT']; z0,z1=d['W'][0][0],d['W'][-1][0]; zf,zr=d['ax']; rf,rr=d['rad']
    def ring(z):
        w,s,c,b,t=W(z),S(z),C(z),B(z),T(z); h=s-b; dip=d.get('dip',.02)
        H=[(0,b),(.45*w,b),(.86*w,b),(.95*w,b+.03),(.985*w,b+h*.16),((.985-t*.5)*w,b+h*.32),((.985-t)*w,b+h*.50),((.995-t*.25)*w,b+h*.68),(w,b+h*.80),(.985*w,b+h*.91),(.935*w,b+h*.985),(.85*w,s),(.74*w,mix(s,c,.22)-dip*.6),(.6*w,mix(s,c,.5)-dip),(.42*w,mix(s,c,.82)-dip*.4),(.2*w,c),(0,c+.004)]
        return [(x,y,z) for x,y in H]+[(-x,y,z) for x,y in H[-2:0:-1]]
    for far in(False,True):
        N=16 if far else 54; Z=[mix(z0,z1,(i/N)) for i in range(N+1)]; Z=[z0,z0+.03]+Z[1:-1]+[z1-.03,z1]
        def shr(z,r):
            k=.9 if z in(z0,z1) else .975 if z in(Z[1],Z[-2]) else 1; m=(S(z)+B(z))/2; return [(x*k,m+(y-m)*k,zz) for x,y,zz in r]
        bm=loft([shr(z,ring(z)) for z in Z],lambda i,k:SI['cpaint'])
        for f in bm.faces:
            if f.calc_center_median().y<B(f.calc_center_median().z)+.028: f.material_index=SI['ccarb']
        cs=[]
        for z,r in((zf,rf),(zr,rr)):
            for s in(1,-1): cs.append(drum(s*(W(z)-.33),s*1.4,r,z,r+.04,14 if far else 40,'cdark'))
        cs.append(prism(d['pit'],-d['pitw'],d['pitw'],'cdark')); bm=cut(bm,cs)
        if not far: sk=Skin(p,bm)
        split(p,bm,far); bm.free()
        # ---- the roof and its glass: sections across, front to back
        g=d['roof']; gc,gw,gb,gr=[keys([(k[0],k[i]) for k in g]) for i in(1,2,3,4)]; n=8 if far else 26; rows=[]; ZZ=[mix(g[0][0],g[-1][0],i/n) for i in range(n+1)]
        A=[(0,1),(.3,1),(.62,.985),(.82,.955),(.93,.90),(.985,.80)]   # (across the roof, as part of its half width; how high)
        for z in ZZ:
            top,wb,base,wr=gc(z),gw(z),gb(z),gr(z); hh=max(.004,top-base); R=[(wr*a,base+hh*q) for a,q in A]; e=R[-1]; R+=[(mix(e[0],wb,t),mix(e[1],base-.02,t)) for t in(.1,.5,.92,1)]
            rows.append([(x,y,z) for x,y in R[::-1]]+[(-x,y,z) for x,y in R[1:]])
        m=len(rows[0]); half=(m-1)//2; ws,we=d['screen']; po=d['post']
        def of(i,k):
            zc=(ZZ[i]+ZZ[i+1])/2; j=k if k<half else m-2-k   # j counts up from the belt
            if j==0: return SI['ctrim']
            if j<3: return SI['ctrim'] if any(abs(zc-q)<w for q,w in po) or zc<d['side'][0] else SI['cpaint'] if zc<d['side'][0]-.2 else SI['cglass']
            if j<5: return SI['cpaint']
            return SI['cglass'] if zc>ws or zc<we else SI['cpaint'] if not d.get('black') else SI['ccarb']
        bm=loft(rows,of,False); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update()
        t=max(bm.faces,key=lambda f:f.calc_center_median().y)
        if t.normal.y<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
        bm.verts.index_update(); bm.faces.ensure_lookup_table()
        if d.get('open'): bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_center_median().z<d['open']],context='FACES'); bm.verts.index_update()
        split(p,bm,far,.7); bm.free()
    d['more'](p,sk,d,W,S,C,B)
    # ---- what they all have: seats, dash, wheel, brakes, mirrors
    sx,sz,sy=d['seat']
    def seat(s):
        x=s*sx; p.at(x,sy,sz); p.box(-.23,0,-.2,.23,.13,.3,'cseat',.04); p.box(-.13,.12,-.14,.13,.14,.26,'cseat2',.01)
        p.at(0,.08,-.2,0,-.28).box(-.22,0,-.07,.22,.56,.05,'cseat',.04).box(-.12,.06,.04,.12,.5,.062,'cseat2',.01).box(-.13,.56,-.06,.13,.72,.03,'cseat',.03)
        for e in(-1,1): p.box(e*.22-.035,.02,-.05,e*.22+.035,.42,.12,'cseat',.025)
        p.end().end()
    both(seat); dz=d['dash']; p.box(-d['pitw']+.02,.42,dz,d['pitw']-.02,.66,dz+.34,'cseat',.05); p.box(-.09,.2,sz-.3,.09,.42,dz+.05,'ccarb',.03); p.box(-.11,.44,dz-.03,.11,.62,dz+.02,'cdark',.01); p.box(-.09,.46,dz-.034,.09,.6,dz-.03,'cscreen',0)
    p.at(sx,.66,dz-.12,0,-1.15).lathe([(.15,-.014),(.178,-.014),(.178,.014),(.15,.014),(.15,-.014)],18,'cdark').box(-.15,-.008,-.02,.15,.008,.02,'ccarb',.005).lathe([(.045,-.012),(.04,.012),(0,.012)],10,'cseat2').end(); p.tube([(sx,.65,dz-.1,.02),(sx,.58,dz+.06,.025)],6,'cdark')
    for z,r in((zf,rf),(zr,rr)):
        def br(s): x=W(z)-.2; p.at(s*x,r,z,0,0,-pi/2*s).lathe([(0,-.012),(r*.56,-.012),(r*.56,.012),(0,.012)],20,'cdisc').end(); p.box(s*x-.035,r+.02,z-r*.6,s*x+.035,r+.17,z-r*.28,'cbrake',.012)
        both(br)
    mz,my=d['mirror']
    def mir(s): x=d['mx']*s; p.tube([(x-s*.04,my-.15,mz+.02,.014),(x+s*.13,my+.01,mz-.01,.012)],6,'ctrim'); p.at(x+s*.2,my+.045,mz,s*.12).ext([(-.1,-.05),(.09,-.045),(.11,.02),(.07,.055),(-.09,.05)],-.045,.05,'cpaint',.02).box(-.085,-.035,-.05,.085,.04,-.044,'cchrome',0).end()
    both(mir); return p
def tails(p,sk,y,x0,x1,h,far=True): sk.patch('b',[(x0,y),(x1,y+.012),(x1,y+h),(x0,y+h*.8)],'ctail',.008,far=far)
def pipes(p,L,z,r):
    for x,y in L: p.at(x,y,z,0,pi/2).lathe([(r*.78,.14),(r*.8,-.012),(r,-.012),(r,.14)],14,'cchrome').lathe([(0,.05),(r*.78,.05)],10,'cdark').end()
def diffuser(p,z,y,w,n):
    y+=.05; p.box(-w,y,z-.02,w,y+.05,z+.4,'ccarb',.012)
    for i in range(n): x=mix(-w*.9,w*.9,i/(n-1)); p.ext([(z-.05,y-.02),(z+.4,y-.07),(z+.4,y+.02),(z-.04,y+.12)],x-.009,x+.009,'ccarb',0,axis='x')
# ================================================================ Squall: a wedge with the engine behind you
def squall(p,sk,d,W,S,C,B):
    sk.patch('f',[(.42,.475),(.86,.53),(.84,.565),(.44,.515)],'cdark',.004,far=True); sk.patch('f',[(.46,.487),(.82,.532),(.815,.546),(.46,.503)],'chead',.010,far=True)
    sk.patch('f',[(.36,.2),(.82,.21),(.84,.37),(.62,.42),(.34,.33)],'cdark',.005,far=True); sk.patch('f',[(0,.2),(.28,.2),(.26,.31),(0,.33)],'cdark',.005,far=True)
    def fr(s): p.at(s*.6,.29,2.2,s*.3).box(-.2,-.01,-.02,.22,.008,.09,'ccarb',.004).end(); p.box(s*.335-.01,.19,2.16,s*.335+.012,.36,2.36,'cpaint',.006)
    both(fr); p.ext([(-.88,1.95),(-.80,2.2),(-.45,2.41),(0,2.46),(.45,2.41),(.80,2.2),(.88,1.95)],.15,.18,'ccarb',.006,axis='y')
    sk.patch('s',[(-.98,.42),(-.45,.40),(-.62,.70),(-1.02,.73)],'cdark',.004,far=True); 
    def sc(s): p.at(s*(W(-.72)+.012),.56,-.72,0,0,0).ext([(.30,-.19),(.34,-.17),(.18,.16),(.13,.155)],-.02*s-.012,-.02*s+.016,'cpaint',.006,axis='x').end(); p.ext([(-1.0,.12),(1.02,.12),(1.02,.15),(.6,.17),(-.8,.19),(-1.0,.24)],s*(W(0)-.03)-.02,s*(W(0)-.03)+.045,'ccarb',.008,axis='x')
    both(sc)
    sk.seam('s',[(.72,.70),(.70,.34),(.58,.24),(-.42,.24),(-.50,.42),(-.52,.80)]); sk.seam('t',[(.0,2.02),(.5,1.96),(.62,1.5),(.60,.98)]); sk.seam('s',[(1.95,.52),(1.92,.36),(2.06,.24)])
    for i in range(5): z=-1.12-i*.17; p.at(0,C(z)+.028+.004*i,z,0,.32).box(-.42+.02*i,-.006,-.085,.42-.02*i,.008,.05,'ccarb',.004,far=i%2==0).end()
    sk.seam('t',[(0,-2.02),(.56,-1.98),(.62,-1.3),(.6,-1.05)])
    sk.patch('b',[(0,.5),(.84,.52),(.86,.72),(0,.74)],'cdark',.004,far=True); tails(p,sk,.665,.3,.85,.035); sk.patch('b',[(0,.695),(.32,.695),(.32,.708),(0,.708)],'ctail',.010)
    both(lambda s:sk.patch('b',[(.56,.53),(.8,.54),(.8,.555),(.56,.545)],'ctail',.009) if s>0 else None)
    pipes(p,[(-.13,.43),(.13,.43)],-2.31,.06); diffuser(p,-2.28,.24,.72,7)
    def wing(s): p.ext([(-2.2,.84),(-1.98,.88),(-2.1,1.13),(-2.28,1.13)],s*.6-.012,s*.6+.012,'ccarb',.004,axis='x'); p.ext([(-2.44,1.08),(-2.02,1.08),(-2.05,1.24),(-2.42,1.27)],s*.93-.01,s*.93+.01,'ccarb',.004,axis='x')
    both(wing); p.ext([(-2.42,1.165),(-2.3,1.135),(-2.1,1.13),(-2.03,1.142),(-2.1,1.158),(-2.3,1.165),(-2.42,1.19)],-.93,.93,'cpaint',.004,axis='x',far=True)
SQ=dict(W=[(-2.3,.88),(-1.95,.98),(-1.36,1.035),(-.75,.985),(.1,.955),(.8,.965),(1.4,1.0),(1.9,.965),(2.2,.86),(2.42,.62)],
 S=[(-2.3,.77),(-1.9,.865),(-1.36,.905),(-.7,.83),(.2,.735),(.9,.735),(1.4,.80),(1.85,.665),(2.2,.49),(2.42,.39)],
 C=[(-2.3,.80),(-1.8,.88),(-1.1,.93),(-.4,.86),(.5,.78),(1.0,.70),(1.5,.625),(2.0,.52),(2.25,.445),(2.42,.375)],
 B=[(-2.3,.33),(-1.95,.2),(-1.3,.14),(1.6,.13),(2.2,.15),(2.42,.2)],T=[(-2.3,.02),(-1.36,.03),(-.6,.10),(.4,.09),(1.2,.03),(2.42,.0)],dip=.03,ax=(1.4,-1.36),rad=(.345,.37),
 pit=[(.78,.24),(.86,.72),(.7,1.5),(-.68,1.5),(-.72,.9),(-.6,.24)],pitw=.72,
 roof=[(1.12,.695,.70,.68,.56),(.8,.88,.78,.725,.6),(.4,1.09,.82,.76,.60),(.05,1.205,.83,.785,.59),(-.3,1.225,.82,.81,.575),(-.7,1.16,.78,.84,.54),(-1.1,1.03,.70,.865,.47),(-1.42,.925,.58,.88,.40)],
 screen=(.12,-.78),side=(-.62,.9),post=[(-.5,.05)],seat=(.36,-.22,.2),dash=.42,mirror=(.62,.86),mx=.83,more=squall)
# ================================================================ Ember: round-hipped, low nose, a buttress each side of the engine
def ember(p,sk,d,W,S,C,B):
    eye=[(.52,.50),(.62,.585),(.79,.655),(.87,.60),(.80,.52),(.66,.48)]; sk.patch('f',eye,'cdark',.004,cuts=4,far=True); sk.patch('f',[(.60,.515),(.72,.60),(.80,.625),(.815,.61),(.74,.565),(.645,.50)],'chead',.011,far=True)
    sk.patch('f',[(.0,.19),(.52,.19),(.60,.27),(.44,.335),(.0,.315)],'cdark',.005,cuts=4,far=True); sk.patch('f',[(.66,.2),(.85,.22),(.86,.36),(.76,.38)],'cdark',.005,far=True)
    for i in range(6): p.box(-.48+i*.02,.205+i*.02,2.17+.0*i,.48-i*.02,.212+i*.02,2.3-i*.012,'ccarb',0)
    p.ext([(-.86,1.9),(-.76,2.14),(-.42,2.34),(0,2.40),(.42,2.34),(.76,2.14),(.86,1.9)],.145,.172,'ccarb',.006,axis='y')
    sk.patch('t',[(.16,1.45),(.52,1.4),(.56,1.62),(.2,1.7)],'cdark',.004)
    def vane(s):
        for i in range(3): z=1.47+i*.07; p.at(s*.36,C(z)+.012,z,0,-.35).box(-.17,-.004,-.03,.17,.004,.03,'cpaint',.003).end()
    both(vane)
    sk.patch('s',[(-1.0,.50),(-.72,.36),(-.40,.40),(-.55,.55),(-.92,.68)],'cdark',.004,cuts=4,far=True); sk.patch('s',[(.98,.30),(1.0,.52),(.88,.58),(.80,.36)],'cdark',.004)
    both(lambda s:p.ext([(-1.0,.11),(1.0,.11),(1.0,.14),(.4,.165),(-.7,.17),(-1.0,.21)],s*(W(0)-.03)-.02,s*(W(0)-.03)+.04,'ccarb',.008,axis='x'))
    sk.seam('s',[(.74,.70),(.76,.40),(.62,.24),(-.32,.24),(-.44,.36),(-.56,.62),(-.55,.80)]); sk.seam('t',[(0,2.02),(.42,1.95),(.56,1.72),(.62,1.3),(.58,1.02)]); sk.seam('t',[(0,-1.95),(.5,-1.9),(.58,-1.4),(.52,-1.0)])
    for i in range(7): z=-1.18-i*.1; p.box(-.3,C(z)+.004,z-.018,.3,C(z)+.014,z+.018,'cdark',0)
    sk.patch('b',[(0,.56),(.5,.565),(.86,.60),(.85,.735),(.5,.71),(0,.69)],'cdark',.004,cuts=4,far=True)
    def round_(s):
        for x,y in((.70,.668),(.50,.64)): h=sk.hit('b',x,y)[0]; p.at(s*x,y,h.z+.02,0,-pi/2).lathe([(.066,0),(.062,.055),(.036,.055),(.036,.0)],16,'ctail').lathe([(.036,.045),(0,.046)],12,'cdark').end()
    both(round_); tails(p,sk,.64,.38,.82,.03); sk.patch('b',[(0,.27),(.6,.27),(.66,.42),(0,.45)],'cdark',.004,far=True); pipes(p,[(-.42,.40),(.42,.40),(-.31,.40),(.31,.40)],-2.24,.047); diffuser(p,-2.2,.21,.66,6)
    p.ext([(-2.26,.74),(-2.0,.80),(-2.0,.838),(-2.1,.835),(-2.28,.86)],-.74,.74,'cpaint',.008,axis='x',far=True)
EM=dict(W=[(-2.22,.84),(-1.9,.97),(-1.34,1.04),(-.8,.99),(-.1,.93),(.6,.945),(1.38,1.005),(1.85,.95),(2.15,.82),(2.36,.55)],
 S=[(-2.22,.75),(-1.85,.89),(-1.34,.955),(-.75,.86),(0,.735),(.7,.75),(1.38,.835),(1.85,.70),(2.15,.52),(2.36,.375)],
 C=[(-2.22,.78),(-1.75,.85),(-1.1,.885),(-.4,.86),(.5,.79),(1.0,.71),(1.5,.63),(1.95,.525),(2.2,.44),(2.36,.36)],
 B=[(-2.22,.34),(-1.9,.2),(-1.3,.13),(1.6,.12),(2.1,.14),(2.36,.2)],T=[(-2.22,.03),(-1.34,.02),(-.6,.13),(.2,.11),(1.0,.05),(1.38,.02),(2.36,.0)],dip=.055,ax=(1.38,-1.34),rad=(.345,.365),
 pit=[(.80,.24),(.88,.74),(.7,1.5),(-.64,1.5),(-.68,.9),(-.56,.24)],pitw=.70,
 roof=[(1.12,.70,.66,.685,.5),(.82,.89,.75,.73,.56),(.45,1.10,.80,.765,.58),(.08,1.225,.81,.79,.575),(-.25,1.25,.80,.815,.555),(-.62,1.19,.75,.84,.51),(-1.0,1.05,.65,.855,.42),(-1.35,.91,.5,.86,.32)],
 screen=(.16,-.72),side=(-.6,.95),post=[(-.48,.05)],seat=(.35,-.18,.2),dash=.44,mirror=(.64,.87),mx=.80,more=ember)
# ================================================================ Meridian: long nose, cabin set back, open to the sky
def merid(p,sk,d,W,S,C,B):
    sk.patch('f',[(0,.25),(.42,.25),(.56,.36),(.50,.50),(0,.53)],'cdark',.005,cuts=4,far=True)
    for i in range(9): x=-.44+i*.11; p.box(x-.007,.27,2.40-.55*x*x,x+.007,.5-abs(x)*.08,2.425-.55*x*x,'cchrome',0)
    sk.patch('f',[(.58,.555),(.87,.60),(.86,.665),(.66,.645)],'cdark',.004,far=True); sk.patch('f',[(.62,.575),(.84,.612),(.835,.632),(.64,.60)],'chead',.011,far=True); sk.patch('f',[(.64,.2),(.86,.22),(.84,.36),(.68,.33)],'cdark',.005,far=True)
    p.ext([(-.88,2.0),(-.78,2.28),(-.42,2.46),(0,2.51),(.42,2.46),(.78,2.28),(.88,2.0)],.155,.182,'ccarb',.006,axis='y')
    sk.patch('s',[(.80,.42),(.98,.38),(.96,.66),(.70,.66)],'cdark',.004,far=True); both(lambda s:[p.at(s*(W(.86)-.045),.45+i*.07,.86).box(-.01,-.008,-.1+i*.01,.03,.008,.1,'cchrome',.003).end() for i in range(3)])
    both(lambda s:p.ext([(-.98,.12),(1.0,.12),(1.0,.15),(-.98,.19)],s*(W(0)-.03)-.02,s*(W(0)-.03)+.04,'ccarb',.008,axis='x'))
    sk.seam('s',[(.52,.74),(.50,.34),(.38,.25),(-.52,.25),(-.66,.45),(-.66,.80)]); sk.seam('t',[(0,2.2),(.5,2.08),(.66,1.6),(.68,.72)]); sk.seam('t',[(0,-1.12),(.55,-1.12),(.6,-1.6),(.5,-2.08),(0,-2.14)])
    for s in(-1,1): p.ext([(1.95,.0),(1.2,.0),(.95,.0),(1.2,.035),(1.7,.03)],s*.24-.05,s*.24+.05,'cpaint',.012,axis='x') if False else None
    sk.patch('t',[(.24,1.1),(.44,1.08),(.44,1.42),(.28,1.42)],'cdark',.004)
    sk.patch('b',[(0,.60),(.86,.62),(.86,.76),(0,.75)],'cdark',.004,far=True); tails(p,sk,.655,.0,.85,.05); sk.patch('b',[(0,.28),(.68,.29),(.7,.40),(0,.42)],'cdark',.004,far=True); pipes(p,[(-.56,.35),(.56,.35),(-.44,.35),(.44,.35)],-2.31,.045); diffuser(p,-2.26,.22,.5,5)
    p.ext([(-2.32,.77),(-2.0,.82),(-2.0,.858),(-2.12,.855),(-2.34,.89)],-.76,.76,'cpaint',.01,axis='x',far=True)
    # the folded roof's cover, humped behind each head, and hoops
    def hump(s): p.ball(s*.36,.855,-1.08,(.24,.15,.42),'cpaint',2,far=True); p.tube([(s*.36-.2,.88,-.80,.022),(s*.36-.18,1.10,-.83,.022),(s*.36+.18,1.10,-.83,.022),(s*.36+.2,.88,-.80,.022)],8,'cchrome')
    both(hump)
ME=dict(W=[(-2.3,.85),(-1.95,.96),(-1.38,1.03),(-.8,.97),(0,.93),(.8,.95),(1.52,1.0),(2.0,.95),(2.3,.82),(2.48,.6)],
 S=[(-2.3,.80),(-1.9,.88),(-1.38,.93),(-.7,.84),(.1,.775),(.8,.785),(1.52,.845),(2.0,.75),(2.3,.64),(2.48,.5)],
 C=[(-2.3,.82),(-1.8,.875),(-1.0,.89),(0,.86),(.7,.85),(1.2,.835),(1.7,.79),(2.1,.71),(2.35,.61),(2.48,.5)],
 B=[(-2.3,.34),(-1.95,.2),(-1.3,.14),(1.7,.13),(2.2,.15),(2.48,.2)],T=[(-2.3,.02),(-1.38,.03),(-.6,.09),(.4,.08),(1.2,.03),(2.48,.0)],dip=.03,ax=(1.52,-1.38),rad=(.35,.37),
 pit=[(.42,.24),(.52,.8),(.5,1.5),(-.78,1.5),(-.80,.9),(-.66,.24)],pitw=.72,
 roof=[(.86,.845,.70,.84,.58),(.66,.98,.76,.835,.62),(.42,1.14,.79,.83,.63),(.22,1.23,.80,.83,.625),(.1,1.25,.80,.83,.62),(-.4,1.25,.8,.84,.6)],
 screen=(.26,-9),side=(-9,.9),post=[(.24,.05)],open=.2,seat=(.36,-.36,.2),dash=.26,mirror=(.42,.93),mx=.80,more=merid)
for n,d in(('car1',SQ),('car2',EM),('car3',ME)): car(n,d)
wheel('cw1',.36,.27,10,'dark'); wheel('cw2',.36,.27,5,'five'); wheel('cw3',.36,.26,8,'twin')
