"""Kitefall's 19 surfaces, made in Blender: blender -b -P tools/kitefall/blender/textures.py -- <out dir> [names]
Each is one tile that meets itself on every side: laid things (brick, cobble, tile, thatch, leaf) are modelled, with whatever crosses an
edge repeated on the other; grown and weathered things are procedural materials on noise wrapped round a torus. Seen from straight above,
once for colour and once for height; paint_tex.py makes the normals from the height and packs them."""
import bpy, sys, os, math, random
import numpy as np
A=sys.argv[sys.argv.index('--')+1:]; OUT=A[0]; ONLY=A[1:]; os.makedirs(OUT,exist_ok=True); S=1024; pi=math.pi
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in sc.render.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x=sc.render.resolution_y=S; sc.view_settings.view_transform='Raw' if 'Raw' in [v.name for v in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
sc.eevee.taa_render_samples=16; sc.render.filter_size=1.0
sc.render.image_settings.file_format='OPEN_EXR'; sc.render.image_settings.color_depth='32'; sc.render.image_settings.color_mode='RGB'
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); cam.data.type='ORTHO'; cam.data.ortho_scale=1; cam.location=(.5,.5,5); sc.collection.objects.link(cam); sc.camera=cam
class N:
    """shader nodes, written as sums"""
    def __init__(s,m): m.use_nodes=True; s.t=m.node_tree; s.t.nodes.clear(); s.n=s.t.nodes; s.uv=None
    def new(s,k,**a):
        n=s.n.new(k)
        for q,v in a.items(): setattr(n,q,v)
        return n
    def put(s,sock,v):
        if hasattr(v,'node'): s.t.links.new(v,sock)
        else: sock.default_value=v
    def m(s,op,a,b=0,c=0,clamp=False):
        n=s.new('ShaderNodeMath',operation=op,use_clamp=clamp); [s.put(n.inputs[i],v) for i,v in enumerate((a,b,c)) if i<len(n.inputs)]; return n.outputs[0]
    def pos(s):
        if not s.uv: q=s.new('ShaderNodeSeparateXYZ'); s.t.links.new(s.new('ShaderNodeNewGeometry').outputs['Position'],q.inputs[0]); s.uv=q.outputs
        return s.uv
    def torus(s,fx,fy,seed):
        x,y=s.pos()[0],s.pos()[1]; a,b=s.m('MULTIPLY',x,2*pi),s.m('MULTIPLY',y,2*pi); v=s.new('ShaderNodeCombineXYZ')
        s.put(v.inputs[0],s.m('MULTIPLY_ADD',s.m('COSINE',a),fx/2/pi,seed*3.7)); s.put(v.inputs[1],s.m('MULTIPLY',s.m('SINE',a),fx/2/pi)); s.put(v.inputs[2],s.m('MULTIPLY',s.m('COSINE',b),fy/2/pi)); return v.outputs[0],s.m('MULTIPLY_ADD',s.m('SINE',b),fy/2/pi,seed*1.3)
    def noise(s,fx,fy=None,seed=0,det=5,rough=.55,dist=0):
        v,w=s.torus(fx,fy or fx,seed); n=s.new('ShaderNodeTexNoise',noise_dimensions='4D'); s.put(n.inputs['Vector'],v); s.put(n.inputs['W'],w); n.inputs['Scale'].default_value=1; n.inputs['Detail'].default_value=det; n.inputs['Roughness'].default_value=rough; n.inputs['Distortion'].default_value=dist; return n.outputs[0]
    def cell(s,fx,fy=None,seed=0,feat='F1',out='Distance',rnd=1):
        v,w=s.torus(fx,fy or fx,seed); n=s.new('ShaderNodeTexVoronoi',voronoi_dimensions='4D',feature=feat); s.put(n.inputs['Vector'],v); s.put(n.inputs['W'],w); n.inputs['Scale'].default_value=1; n.inputs['Randomness'].default_value=rnd; return n.outputs[out]
    def attr(s,name,ch=0):
        q=s.new('ShaderNodeSeparateColor'); s.t.links.new(s.new('ShaderNodeAttribute',attribute_name=name).outputs['Color'],q.inputs[0]); return q.outputs[ch]
    def ramp(s,f,stops):
        n=s.new('ShaderNodeValToRGB'); s.put(n.inputs[0],f); e=n.color_ramp.elements
        while len(e)<len(stops): e.new(.5)
        for q,(p,c) in zip(e,stops): q.position=p; q.color=(*c,1)
        return n.outputs[0]
    def mul(s,col,f):
        n=s.new('ShaderNodeVectorMath',operation='SCALE'); s.put(n.inputs[0],col); s.put(n.inputs['Scale'],f); return n.outputs[0]
    def mix(s,f,a,b):
        n=s.new('ShaderNodeMix',data_type='RGBA'); s.put(n.inputs[0],f); s.put(n.inputs[6],a if hasattr(a,'node') else (*a,1)); s.put(n.inputs[7],b if hasattr(b,'node') else (*b,1)); return n.outputs[2]
    def grey(s,v):
        n=s.new('ShaderNodeCombineColor'); [s.put(n.inputs[i],v) for i in range(3)]; return n.outputs[0]
    def end(s,col): e=s.new('ShaderNodeEmission'); s.put(e.inputs[0],col); o=s.new('ShaderNodeOutputMaterial'); s.t.links.new(e.outputs[0],o.inputs[0])
class Bed:
    """lots of little solids in one mesh; what hangs over an edge is laid again on the other side"""
    def __init__(s,seed): s.v=[];s.f=[];s.c=[];s.r=random.Random(seed)
    def add(s,V,F,col):
        xs=[p[0] for p in V]; ys=[p[1] for p in V]
        for ox in(-1,0,1):
            for oy in(-1,0,1):
                if max(xs)+ox<-.02 or min(xs)+ox>1.02 or max(ys)+oy<-.02 or min(ys)+oy>1.02: continue
                b=len(s.v); s.v+=[(p[0]+ox,p[1]+oy,p[2]) for p in V]; s.f+=[tuple(i+b for i in q) for q in F]; s.c+=[col]*len(V)
    def slab(s,x0,y0,x1,y1,z,col,b=.004,round_=0,jit=0,dome=0,tilt=(0,0)):
        """a dressed block seen from above: an outline (corners rounded, edges worn), a shoulder, and a top that can swell"""
        cx,cy=(x0+x1)/2,(y0+y1)/2; hx,hy=(x1-x0)/2,(y1-y0)/2; n=28; ring=[]
        j=[s.r.uniform(-jit,jit) for _ in range(n)]; j=[(j[i]+j[i-1]+j[(i+1)%n])/2 for i in range(n)]
        for i in range(n):
            a=(i+.5)/n*2*pi; c,q=math.cos(a),math.sin(a); e=2+16*(1-round_) ; k=(abs(c)**e+abs(q)**e)**(-1/e) if round_<1 else 1; ring.append((c*k*hx+c*j[i],q*k*hy+q*j[i]))
        V=[];F=[]; L=[(1,0),(1,z*.55),(1-b/max(.004,min(hx,hy)),z)]+([(.6,z+dome*.7),(.25,z+dome)] if dome else [(.5,z)])
        for q,h in L: V+=[(cx+p[0]*q,cy+p[1]*q,h+(p[0]*tilt[0]+p[1]*tilt[1])*(h>0)) for p in ring]
        V.append((cx,cy,z+dome*1.05)); m=len(V)-1
        for l in range(len(L)-1): F+=[(l*n+i,l*n+(i+1)%n,(l+1)*n+(i+1)%n,(l+1)*n+i) for i in range(n)]
        F+=[((len(L)-1)*n+i,(len(L)-1)*n+(i+1)%n,m) for i in range(n)]; s.add(V,F,col)
    def blade(s,x,y,a,l,w,z,col,curl=.0,rib=.3):
        c,q=math.cos(a),math.sin(a); V=[];F=[]; K=5
        for k in range(K+1):
            u=k/K; ww=w*math.sin(min(1,u*1.15+.08)*pi)**.8*.5; h=z+curl*math.sin(u*pi); bx=curl*3*u*u*w
            for e,hh in((-1,0),(0,w*rib),(1,0)): px,py=u*l,e*ww+bx; V.append((x+px*c-py*q,y+px*q+py*c,h+hh))
        for k in range(K):
            for e in(0,1): F.append((k*3+e,k*3+3+e,k*3+4+e,k*3+1+e))
        s.add(V,F,col)
    def obj(s):
        m=bpy.data.meshes.new('b'); m.from_pydata(s.v,[],s.f); at=m.color_attributes.new('c','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.array([(*c,1) for c in s.c],dtype='f').ravel()); m.polygons.foreach_set('use_smooth',[True]*len(m.polygons)); return bpy.data.objects.new('b',m)
def ground(n=1):
    m=bpy.data.meshes.new('g'); m.from_pydata([(-.1,-.1,0),(1.1,-.1,0),(1.1,1.1,0),(-.1,1.1,0)],[],[(0,1,2,3)]); at=m.color_attributes.new('c','FLOAT_COLOR','POINT'); at.data.foreach_set('color',[0,0,0,1]*4); return bpy.data.objects.new('g',m)
def shoot(name,objs,colour,height):
    """colour(n) and height(n) return sockets; height adds to where the surface already stands"""
    for o in objs: sc.collection.objects.link(o)
    for tag,fn in(('col',colour),('hgt',height)):
        m=bpy.data.materials.new(name+tag); n=N(m); n.end(fn(n) if tag=='col' else n.grey(fn(n))); m.use_backface_culling=False
        for o in objs: o.data.materials.clear(); o.data.materials.append(m)
        sc.render.filepath=f'{OUT}/{name}_{tag}.exr'; bpy.ops.render.render(write_still=True)
    for o in objs: bpy.data.objects.remove(o)
    print('made',name,flush=True)
g3=lambda v:(v,v,v)
def laid(n,lo=.62,hi=1.0): return n.m('MULTIPLY_ADD',n.attr('c',0),hi-lo,lo)
T={}
def tex(f): T[f.__name__]=f; return f
def stoneish(name,bed,gap,tones,grain=(9,26),rough=.02,base=0):
    """dressed or gathered stone: each its own tone, freckled, darker in the joints"""
    def col(n):
        k=n.noise(grain[0],seed=2); f=n.noise(grain[1],seed=5,det=8,rough=.7); c=n.ramp(n.attr('c',1),tones); v=n.m('MULTIPLY',laid(n),n.m('ADD',n.m('MULTIPLY',k,.5),n.m('MULTIPLY_ADD',f,.6,.42)))
        return n.mix(n.m('GREATER_THAN',n.pos()[2],.002),n.mul(n.ramp(n.noise(40,seed=7),[(0,gap),(1,tuple(q*1.5 for q in gap))]),1),n.mul(c,v))
    shoot(name,[ground(),bed.obj()],col,lambda n:n.m('ADD',n.pos()[2],n.m('ADD',n.m('MULTIPLY',n.noise(grain[0]*1.6,seed=3),rough),n.m('MULTIPLY',n.noise(grain[1]*2,seed=6,det=6),rough*.5))))
@tex
def brick():
    b=Bed(1); R=14; h=1/R
    for r in range(R):
        for i in range(6): w=1/6; x=(i+(.5 if r%2 else 0))*w; b.slab(x+.0035,r*h+.0035,x+w-.0035,(r+1)*h-.0035,.022+b.r.uniform(-.003,.004),(b.r.random(),b.r.random(),0),.006,.12,.0022,tilt=(b.r.uniform(-.03,.03),b.r.uniform(-.05,.05)))
    stoneish('brick',b,(.62,.6,.55),[(0,(.42,.25,.2)),(.4,(.62,.36,.27)),(.75,(.74,.48,.36)),(1,(.86,.64,.48))],(8,30),.004)
@tex
def stone():
    b=Bed(2); y=0
    for h in(.13,.11,.14,.12,.13,.11,.14,.12):
        x=b.r.uniform(0,.2); end=x+1
        while x<end-.02:
            w=b.r.uniform(.16,.34); w=end-x if end-x-w<.12 else w; b.slab(x+.004,y+.004,x+w-.004,y+h-.004,.03+b.r.uniform(-.006,.008),(b.r.random(),b.r.random(),0),.012,.15,.005,dome=.006,tilt=(b.r.uniform(-.03,.03),b.r.uniform(-.06,.06))); x+=w
        y+=h
    stoneish('stone',b,(.3,.28,.25),[(0,(.6,.55,.47)),(.5,(.74,.69,.6)),(1,(.86,.82,.74))],(7,24),.016)
@tex
def cobble():
    b=Bed(3); R=11; h=1/R
    for r in range(R):
        x=b.r.uniform(0,.1); end=x+1
        while x<end-.01:
            w=b.r.uniform(.075,.125); w=end-x if end-x-w<.06 else w; j=lambda:b.r.uniform(-.006,.006); b.slab(x+.005+j(),r*h+.005+j(),x+w-.005+j(),(r+1)*h-.005+j(),.024+b.r.uniform(-.005,.005),(b.r.random(),b.r.random(),0),.012,.45,.005,dome=.012,tilt=(b.r.uniform(-.08,.08),b.r.uniform(-.08,.08))); x+=w
    stoneish('cobble',b,(.2,.18,.15),[(0,(.48,.47,.48)),(.4,(.6,.57,.54)),(.7,(.7,.64,.58)),(1,(.54,.58,.62))],(10,30),.007)
@tex
def tiles():
    b=Bed(4); C,R=14,10; w,h=1/C,1/R
    for r in range(R):
        for i in range(C):
            V=[];F=[];K=8;t=b.r.uniform(0,.004);col=(b.r.random(),b.r.random(),0)
            for q,(yy,z) in enumerate(((-.012,.0),(-.012,.03),(h+.0,.012))):
                for k in range(K+1): u=k/K; V.append(((i+u)*w,r*h+yy+.007*math.sin(u*pi),z+t+(.026*math.sin((u-.3)/.7*pi) if u>.3 else -.006*math.sin(u/.3*pi)) if q else 0))
            for q in(0,1): F+=[(q*(K+1)+k,q*(K+1)+k+1,(q+1)*(K+1)+k+1,(q+1)*(K+1)+k) for k in range(K)]
            b.add(V,F,col)
    stoneish('tiles',b,(.25,.2,.18),[(0,(.62,.56,.52)),(.5,(.76,.7,.66)),(1,(.9,.84,.78))],(8,30),.003)
@tex
def slate():
    b=Bed(5); R=16; h=1/R
    for r in range(R-1,-1,-1):
        for i in range(10):
            w=.1; x=(i+(.5 if r%2 else 0))*w+b.r.uniform(-.003,.003); z=.02+b.r.uniform(0,.006); y=r*h+b.r.uniform(-.005,.005); a,d=x+.002,x+w-.002; V=[(a,y,0),(d,y+b.r.uniform(-.003,.003),0),(a,y,z),(d,y+b.r.uniform(-.003,.003),z+b.r.uniform(-.003,.003)),(a,y+h+.01,z*.3),(d,y+h+.01,z*.3)]; b.add(V,[(0,1,3,2),(2,3,5,4)],(b.r.random(),b.r.random(),0))
    stoneish('slate',b,(.2,.2,.22),[(0,(.55,.57,.6)),(.5,(.68,.69,.72)),(1,(.84,.82,.8))],(12,34),.004)
def woodgrain(n,seed,fx,fy,horiz=False):
    a=n.noise(fx,fy,seed,6,.6,.6); f=n.noise(fx*4,fy*1.5,seed+3,4,.6); r=n.m('PINGPONG',n.m('MULTIPLY',a,7),.5); return a,f,n.m('MULTIPLY',r,2)
@tex
def planks():
    b=Bed(6); R=10; h=1/R
    for r in range(R):
        z=.02+b.r.uniform(-.003,.003); y0,y1,e=r*h+.0035,(r+1)*h-.0035,.004; V=[(x,y,q) for x in(-.02,1.02) for y,q in((y0,0),(y0,z-e),(y0+e,z),(y1-e,z),(y1,z-e),(y1,0))]; m=len(b.v); b.v+=V; b.f+=[(m+k,m+k+1,m+k+7,m+k+6) for k in range(5)]; b.c+=[(b.r.random(),b.r.random(),0)]*12
    def ends(n): return n.m('GREATER_THAN',n.pos()[2],.004)
    def col(n):
        a,f,r=woodgrain(n,3,2.5,34); v=n.m('MULTIPLY',laid(n,.74,1.04),n.m('ADD',n.m('MULTIPLY_ADD',r,.26,.55),n.m('MULTIPLY',f,.42))); return n.mix(ends(n),(.16,.12,.09),n.mul(n.ramp(a,[(0,(.62,.52,.44)),(1,(.86,.76,.64))]),v))
    def hg(n): a,f,r=woodgrain(n,3,2.5,34); return n.m('ADD',n.pos()[2],n.m('ADD',n.m('MULTIPLY',r,.0025),n.m('MULTIPLY',f,.002)))
    shoot('planks',[ground(),b.obj()],col,hg)
@tex
def wood():
    def col(n):
        a,f,r=woodgrain(n,8,20,1.8); kn=n.m('SMOOTHSTEP' if False else 'LESS_THAN',n.cell(3,2,seed=4),.0) ; return n.mul(n.ramp(a,[(.2,(.6,.5,.42)),(.8,(.9,.8,.68))]),n.m('ADD',n.m('MULTIPLY_ADD',r,.3,.5),n.m('MULTIPLY',f,.45)))
    def hg(n): a,f,r=woodgrain(n,8,20,1.8); return n.m('ADD',n.m('MULTIPLY',r,.006),n.m('MULTIPLY',f,.005))
    shoot('wood',[ground()],col,hg)
@tex
def thatch():
    b=Bed(7)
    for i in range(5200): x,y=b.r.random(),b.r.random(); b.blade(x,y,-pi/2+b.r.gauss(0,.1),b.r.uniform(.12,.3),b.r.uniform(.005,.011),b.r.uniform(.0,.05),(b.r.random(),b.r.random(),0),curl=.006,rib=.35)
    shoot('thatch',[ground(),b.obj()],lambda n:n.mul(n.ramp(n.attr('c',1),[(0,(.52,.42,.28)),(.6,(.76,.66,.46)),(1,(.92,.84,.64))]),n.m('MULTIPLY',laid(n,.6,1.1),n.m('MULTIPLY_ADD',n.pos()[2],12,.35))),lambda n:n.pos()[2])
@tex
def leaves():
    b=Bed(8)
    for i in range(2300): b.blade(b.r.random(),b.r.random(),b.r.uniform(0,2*pi),b.r.uniform(.035,.07),b.r.uniform(.018,.032),b.r.uniform(0,.03),(b.r.random(),b.r.random(),0),curl=b.r.uniform(-.004,.008))
    shoot('leaves',[ground(),b.obj()],lambda n:n.mul(n.ramp(n.attr('c',1),[(0,(.55,.42,.3)),(.45,(.72,.6,.36)),(.75,(.62,.68,.34)),(1,(.86,.62,.34))]),n.m('MULTIPLY',laid(n,.6,1.1),n.m('MULTIPLY_ADD',n.pos()[2],16,.45))),lambda n:n.pos()[2])
@tex
def grass():
    b=Bed(9)
    for i in range(8200): b.blade(b.r.random(),b.r.random(),b.r.uniform(0,2*pi),b.r.uniform(.035,.085),b.r.uniform(.005,.009),b.r.uniform(0,.03),(b.r.random(),b.r.random(),0),curl=b.r.uniform(.002,.012),rib=.3)
    shoot('grass',[ground(),b.obj()],lambda n:n.mul(n.ramp(n.attr('c',1),[(0,(.56,.62,.5)),(.6,(.68,.72,.56)),(1,(.82,.8,.6))]),n.m('MULTIPLY',laid(n,.7,1.05),n.m('MULTIPLY_ADD',n.pos()[2],14,.5))),lambda n:n.pos()[2])
@tex
def dirt():
    b=Bed(10)
    for i in range(1100): r=b.r.uniform(.004,.016)*(1 if b.r.random()<.9 else 1.7); x,y=b.r.random(),b.r.random(); b.slab(x-r,y-r*b.r.uniform(.6,1),x+r,y+r,.004+r*.3,(b.r.random(),b.r.random(),0),r*.4,.8,r*.2,dome=r*.35)
    stoneish('dirt',b,(.44,.38,.31),[(0,(.52,.48,.44)),(.5,(.7,.64,.57)),(1,(.86,.8,.74))],(7,30),.008)
def soft(name,col,hg): shoot(name,[ground()],col,hg)
@tex
def sand():
    def h(n): a=n.noise(3,5,1,4); return n.m('ADD',n.m('MULTIPLY',n.m('SINE',n.m('ADD',n.m('MULTIPLY',n.pos()[1],2*pi*9),n.m('MULTIPLY',a,9))),.0035),n.m('ADD',n.m('MULTIPLY',a,.02),n.m('MULTIPLY',n.noise(90,seed=4,det=3),.003)))
    soft('sand',lambda n:n.mul(n.ramp(n.noise(4,seed=2),[(.3,(.66,.6,.5)),(.7,(.8,.74,.63))]),n.m('ADD',n.m('MULTIPLY_ADD',n.noise(110,seed=5,det=2),.5,.62),n.m('MULTIPLY',h(n),6))),h)
@tex
def plaster():
    def h(n): return n.m('ADD',n.m('MULTIPLY',n.noise(7,seed=1,det=3,dist=1.5),.016),n.m('MULTIPLY',n.noise(38,seed=3,det=5),.006))
    soft('plaster',lambda n:n.mul(n.ramp(n.noise(3,seed=6),[(.3,(.7,.68,.65)),(.7,(.82,.8,.76))]),n.m('ADD',n.m('MULTIPLY',h(n),16),n.m('MULTIPLY_ADD',n.noise(60,seed=8),.16,.68))),h)
def facets(n,fx,fy,seed): return n.m('SUBTRACT',n.cell(fx,fy,seed,'F2'),n.cell(fx,fy,seed))
@tex
def rock():
    def h(n): return n.m('ADD',n.m('ADD',n.m('MULTIPLY',n.cell(5,seed=1),.09),n.m('MULTIPLY',n.cell(12,seed=3),.04)),n.m('MULTIPLY',n.noise(18,seed=4,det=8,rough=.65),.05))
    soft('rock',lambda n:n.mul(n.ramp(n.noise(5,seed=6),[(.3,(.58,.56,.54)),(.55,(.7,.67,.62)),(.8,(.8,.76,.7))]),n.m('ADD',n.m('MULTIPLY',h(n),5.5),n.m('MULTIPLY_ADD',n.m('MINIMUM',n.m('MULTIPLY',facets(n,5,5,1),8),1),.35,.12))),h)
@tex
def strata():
    def lv(n): return n.m('ADD',n.m('MULTIPLY',n.pos()[1],9),n.m('MULTIPLY',n.noise(2.5,3,2,4),2.2))
    def h(n):
        f=n.m('FRACT',lv(n)); return n.m('ADD',n.m('MULTIPLY',n.m('MINIMUM',n.m('MULTIPLY',f,3.2),1),.05),n.m('ADD',n.m('MULTIPLY',n.cell(7,20,3),.05),n.m('MULTIPLY',n.noise(9,40,5,7,.6),.05)))
    def col(n):
        f=lv(n); i=n.m('FRACT',n.m('MULTIPLY',n.m('SINE',n.m('MULTIPLY',n.m('FLOORED_MODULO',n.m('FLOOR',f),9),12.98)),437.5)); return n.mul(n.ramp(i,[(0,(.6,.55,.48)),(.35,(.74,.7,.62)),(.7,(.84,.8,.72)),(1,(.7,.62,.52))]),n.m('MULTIPLY_ADD',h(n),5.5,.36))
    soft('strata',col,h)
@tex
def bark():
    def h(n): return n.m('ADD',n.m('MULTIPLY',n.m('MINIMUM',n.m('MULTIPLY',facets(n,15,3.2,1),3),1),.05),n.m('MULTIPLY',n.noise(26,7,3,6,.6,.4),.035))
    soft('bark',lambda n:n.mul(n.ramp(n.noise(5,2,6),[(.3,(.58,.5,.43)),(.7,(.76,.7,.62))]),n.m('MULTIPLY_ADD',h(n),11,.22)),h)
@tex
def ribs():
    wave=lambda n:n.m('MULTIPLY_ADD',n.m('SINE',n.m('MULTIPLY',n.pos()[1],2*pi*10)),.5,.5)
    def rust(n): return n.m('MULTIPLY_ADD',n.noise(4,7,2,7,.65),5,-2.7,clamp=True)
    soft('ribs',lambda n:n.mul(n.mix(rust(n),(.74,.76,.78),(.68,.56,.46)),n.m('ADD',n.m('MULTIPLY',wave(n),.42),n.m('MULTIPLY_ADD',n.noise(40,12,5),.4,.36))),lambda n:n.m('ADD',n.m('MULTIPLY',wave(n),.03),n.m('MULTIPLY',rust(n),.002)))
@tex
def plate():
    def h(n): return n.m('ADD',n.m('MULTIPLY',n.noise(5,seed=1,det=3),.012),n.m('MULTIPLY',n.noise(5,90,3,3),.004))
    soft('plate',lambda n:n.mul(n.ramp(n.noise(4,seed=6,det=7),[(.35,(.68,.7,.72)),(.7,(.8,.79,.77))]),n.m('ADD',n.m('MULTIPLY_ADD',n.noise(5,90,3,3),.45,.42),n.m('MULTIPLY',n.noise(9,seed=8,det=8,rough=.7),.45))),h)
@tex
def cloth():
    def h(n):
        x,y=[n.m('MULTIPLY',q,2*pi*48) for q in n.pos()[:2]]; w=n.m('MULTIPLY',n.m('SINE',x),n.m('SINE',y)); return n.m('ADD',n.m('MULTIPLY',w,.0025),n.m('MULTIPLY',n.noise(3,4,2,4,.5,.8),.05))
    soft('cloth',lambda n:n.mul(n.ramp(n.noise(4,seed=5),[(.3,(.7,.69,.68)),(.7,(.8,.79,.77))]),n.m('ADD',n.m('MULTIPLY',h(n),7),n.m('MULTIPLY_ADD',n.noise(60,seed=7),.3,.42))),h)
for k,f in T.items():
    if not ONLY or k in ONLY: f()
