"""Modelling helpers for Kitefall's building kit (Blender, headless). Units metres, y up, a wall runs along +x and faces +z.
Every part is a list of welded solids made with bmesh; export() bakes the shade that gathers in its corners and packs them all."""
import bpy, bmesh, math, json, random, os
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
pi=math.pi
SLOTS=[]; SI={}
def slot(name,l,c,t=0,metal=0,glow=0,sway=0):
    SI[name]=len(SLOTS); SLOTS.append(dict(n=name,l=l,c=c,t=t,metal=metal,glow=glow,sway=sway))
PARTS={}
class Part:
    def __init__(s,name,seed=None): s.name=name; s.near=[]; s.far=[]; s.panel=[]; s.r=random.Random(seed or name); s.M=[Matrix.Identity(4)]; PARTS[name]=s
    # ---- placing
    def at(s,x=0,y=0,z=0,ry=0,rx=0,rz=0,k=1):
        s.M.append(s.M[-1]@Matrix.Translation((x,y,z))@Matrix.Rotation(ry,4,'Y')@Matrix.Rotation(rx,4,'X')@Matrix.Rotation(rz,4,'Z')@(Matrix.Diagonal((*k,1)) if isinstance(k,tuple) else Matrix.Scale(k,4))); return s
    def end(s): s.M.pop(); return s
    def add(s,bm,sl,uv,far=None,shade=1,smooth=False):
        """weld a solid in: one normal a vertex, leaning to its biggest face, so bevels turn the light and flats stay flat"""
        M=s.M[-1]; N=M.to_3x3().inverted().transposed(); bm.faces.ensure_lookup_table(); flip=M.determinant()<0
        for v in bm.verts: v.index=-1
        P=[];Q=[];U=[];F=[]
        if smooth is None:
            for f in bm.faces:
                b=len(P)
                for v in f.verts: P.append(M@v.co); Q.append((N@f.normal).normalized()); U.append(uv(v.co,f.normal))
                for i in range(1,len(f.verts)-1): F.append((b,b+i,b+i+1))
        else:
            for i,v in enumerate(bm.verts):
                v.index=i; n=Vector((0,0,0))
                for f in v.link_faces: n+=f.normal*(f.calc_area()**(1 if smooth else 2))
                n=n.normalized() if n.length>1e-12 else Vector((0,1,0))
                P.append(M@v.co); Q.append((N@n).normalized()); U.append(uv(v.co,n))
            for f in bm.faces:
                ix=[v.index for v in f.verts]
                for i in range(1,len(ix)-1): F.append((ix[0],ix[i],ix[i+1]))
        if flip: F=[(a,c,b) for a,b,c in F]
        sh=shade*(1+(s.r.random()-.5)*.1)
        o=(P,Q,U,F,SI[sl],sh); bm.free()
        s.near.append(o)
        return o
    # ---- solids
    def box(s,x0,y0,z0,x1,y1,z1,sl,b=.012,far=False,shade=1,skip=''):
        if x1<x0:x0,x1=x1,x0
        if y1<y0:y0,y1=y1,y0
        if z1<z0:z0,z1=z1,z0
        D=(x1-x0,y1-y0,z1-z0); wood=SLOTS[SI[sl]]['l'] in('wood','bark'); ou,ov=(s.r.random()*3,s.r.random()*3) if wood else (0,0)
        def uv(p,n):
            a=max(range(3),key=lambda i:abs(n[i])); u,v=[(2,1),(0,2),(0,1)][a]
            if wood and D[u]>D[v]: u,v=v,u
            return (p[u]+ou,p[v]+ov)
        def make(bv,skip):
            bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
            for v in bm.verts: v.co=Vector(((x0+x1)/2+v.co.x*D[0],(y0+y1)/2+v.co.y*D[1],(z0+z1)/2+v.co.z*D[2]))
            if skip:
                ax={'l':(0,-1),'r':(0,1),'b':(1,-1),'t':(1,1),'k':(2,-1),'f':(2,1)}; bm.normal_update()
                bmesh.ops.delete(bm,geom=[f for f in bm.faces if any(f.normal[ax[c][0]]*ax[c][1]>.9 for c in skip)],context='FACES_ONLY')
            if bv>0:
                es=[e for e in bm.edges if len(e.link_faces)==2]
                bmesh.ops.bevel(bm,geom=es,offset=min(bv,min(D)*.45),segments=1,affect='EDGES',profile=.5)
            bm.normal_update(); return bm
        bv=b if min(D)>.02 else 0
        o=s.add(make(bv,skip),sl,uv,shade=shade,smooth=False if bv else None)
        if far:
            s.near,k=s.near[:-1],s.near[-1]; f=s.add(make(0,skip or 'k'),sl,uv,shade=shade,smooth=None); s.near.pop(); s.near.append(k); s.far.append(f)
        return s
    def ext(s,poly,z0,z1,sl,b=.01,far=False,axis='z',shade=1,smooth=False):
        """a drawn outline (counter-clockwise from the front) given thickness; axis y: the outline is x,z and it's raised; axis x: it's z,y and it's drawn out sideways"""
        bm=bmesh.new(); mk=(lambda p,z:(p[0],p[1],z)) if axis=='z' else (lambda p,z:(p[0],z,p[1])) if axis=='y' else (lambda p,z:(z,p[1],p[0]))
        lo=[bm.verts.new(mk(p,z0)) for p in poly]; hi=[bm.verts.new(mk(p,z1)) for p in poly]; n=len(poly)
        bm.faces.new(hi); bm.faces.new(lo[::-1])
        for i in range(n): bm.faces.new((lo[i],lo[(i+1)%n],hi[(i+1)%n],hi[i]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        if b: bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>.5],offset=b,segments=1,affect='EDGES',profile=.5,clamp_overlap=True)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4]); bm.normal_update()
        def uv(p,n):
            a=max(range(3),key=lambda i:abs(n[i])); u,v=[(2,1),(0,2),(0,1)][a]; return (p[u],p[v])
        o=s.add(bm,sl,uv,shade=shade,smooth=False if b else None)
        if far: s.far.append(o)
        return s
    def tube(s,path,seg,sl,far=False,cap=True,shade=1):
        bm=bmesh.new(); rings=[]; L=0; Ls=[]
        for i,q in enumerate(path):
            a=Vector(path[max(0,i-1)][:3]); b=Vector(path[min(len(path)-1,i+1)][:3]); t=(b-a).normalized()
            if i: L+=(Vector(q[:3])-Vector(path[i-1][:3])).length
            u=t.cross(Vector((0,1,0)) if abs(t.y)<.95 else Vector((1,0,0))).normalized(); w=t.cross(u)
            rings.append([bm.verts.new(Vector(q[:3])+(u*math.cos(k*2*pi/seg)+w*math.sin(k*2*pi/seg))*q[3]) for k in range(seg)]); Ls.append(L)
        uvd={}
        for i,r in enumerate(rings):
            for k,v in enumerate(r): uvd[tuple(round(c,5) for c in v.co)]=(k/seg*2*pi*max(.05,path[i][3]),Ls[i])
        for i in range(len(rings)-1):
            for k in range(seg): bm.faces.new((rings[i][k],rings[i][(k+1)%seg],rings[i+1][(k+1)%seg],rings[i+1][k]))
        if cap: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.normal_update()
        o=s.add(bm,sl,lambda p,n:uvd.get(tuple(round(c,5) for c in p),(p[0],p[1])),shade=shade,smooth=True)
        if far: s.far.append(o)
        return s
    def lathe(s,prof,seg,sl,far=False,shade=1,arc=2*pi):
        bm=bmesh.new(); full=arc>6.28; n=seg if full else seg+1; R=[[bm.verts.new((math.cos(k*arc/seg)*max(r,1e-4),y,math.sin(k*arc/seg)*max(r,1e-4))) for k in range(n)] for r,y in prof]
        for i in range(len(R)-1):
            for k in range(seg if full else seg):
                a,b=R[i][k],R[i][(k+1)%n]; c,d=R[i+1][(k+1)%n],R[i+1][k]
                try: bm.faces.new((a,d,c,b))
                except ValueError: pass
        bm.normal_update(); rr=max(.1,max(p[0] for p in prof))
        o=s.add(bm,sl,lambda p,n:(math.atan2(p.z,p.x)*rr,p.y+math.hypot(p.x,p.z)*.6),shade=shade,smooth=True)
        if far: s.far.append(o)
        return s
    def ball(s,x,y,z,r,sl,d=1,f=None,far=False,flat=False,shade=1):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=d,radius=1); R=r if isinstance(r,tuple) else (r,r,r)
        for v in bm.verts: n=v.co.normalized(); k=f(n) if f else 1; v.co=Vector((x+n.x*R[0]*k,y+n.y*R[1]*k,z+n.z*R[2]*k))
        bm.normal_update()
        def uv(p,n):
            a=max(range(3),key=lambda i:abs(n[i])); u,v=[(2,1),(0,2),(0,1)][a]; return (p[u],p[v])
        o=s.add(bm,sl,uv,shade=shade,smooth=None if flat else True)
        if far: s.far.append(o)
        return s
    def leaf(s,x,y,z,a,l,w,sl,tilt=.3,shade=1,yaw=None):
        """a leaf lying near the wall: two halves folded on the rib, facing out"""
        s.at(x,y,z,s.r.uniform(-.5,.5) if yaw is None else yaw,-tilt,a); bm=bmesh.new(); V=[bm.verts.new(p) for p in((0,0,0),(w/2,l*.4,.02),(0,l,0),(-w/2,l*.4,.02),(0,l*.45,-.01))]
        for f in((0,1,4),(1,2,4),(2,3,4),(3,0,4)): bm.faces.new([V[i] for i in f])
        bm.normal_update()
        if bm.faces[:][0].normal.z<0: bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.normal_update()
        s.add(bm,sl,lambda p,n:(p.x,p.y),shade=shade,smooth=True); return s.end()
    def flower(s,x,y,z,r,sl,mid='gold'):
        s.at(x,y,z,s.r.uniform(-.5,.5),s.r.uniform(-.9,-.1)); bm=bmesh.new(); c=bm.verts.new((0,0,.01)); R=[bm.verts.new((math.cos(k*pi/5)*r*(1 if k%2 else .5),math.sin(k*pi/5)*r*(1 if k%2 else .5),.02 if k%2 else 0)) for k in range(10)]
        for k in range(10): bm.faces.new((c,R[k],R[(k+1)%10]))
        bm.normal_update(); s.add(bm,sl,lambda p,n:(p.x,p.y),smooth=True); s.ball(0,0,.02,r*.28,mid,0); return s.end()
    def tuft(s,x,y,z,r,n,sl,shade=1):
        for _ in range(n):
            a=s.r.uniform(0,2*pi); s.leaf(x+math.cos(a)*r*.5*s.r.random(),y+s.r.uniform(-.2,.5)*r,z+math.sin(a)*r*.4*s.r.random(),s.r.uniform(-1.5,1.5),r*s.r.uniform(.8,1.4),r*.6,sl,tilt=s.r.uniform(-.2,.9),shade=shade*s.r.uniform(.8,1.15),yaw=s.r.uniform(-1.1,1.1))
        return s
def export(path):
    """vertex: position (1/4000 m, or as the part says), normal + shade in bytes, uv (1/1000 m), slot"""
    dirs=[]
    for i in range(18):
        z=1-(i+.5)/18; a=i*2.39996; r=math.sqrt(1-z*z); dirs.append(Vector((math.cos(a)*r,math.sin(a)*r,z)))
    head={'slots':SLOTS,'parts':{}}; blob=bytearray(); tot=0
    for name,p in PARTS.items():
        V=[];F=[]
        for P,Q,U,T,sl,sh in p.near: b=len(V); V+=P; F+=[(a+b,c+b,d+b) for a,c,d in T]
        for (x0,y0,x1,y1,z) in p.panel: b=len(V); V+=[Vector(q) for q in((x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z))]; F+=[(b,b+1,b+2),(b,b+2,b+3)]
        tree=BVHTree.FromPolygons(V,F,epsilon=0) if F else None; info=[]
        for lod,L in enumerate((p.near,p.far)):
            pos=[];nor=[];uv=[];ix=[];ss=[]
            for P,Q,U,T,sl,sh in L:
                b=len(ss)
                mid={}
                if lod==0 and p.ao and p.aod>=1:   # (on a big face, what counts is the light a little way in from its corner, not down in the join)
                    for t in T:
                        c=(P[t[0]]+P[t[1]]+P[t[2]])/3
                        for i in t: mid.setdefault(i,[]).append(c)
                for vi,(v,n,u) in enumerate(zip(P,Q,U)):
                    k=1 if lod==0 else .8 if name.startswith('rf_') else .92   # (what the corners' shade comes to on average, from far off)
                    if lod==0 and p.ao:
                        q=n.to_track_quat('Z','Y').to_matrix(); o=v+n*.006; hit=0
                        far=p.aod; use=dirs if far<1 else dirs[::2]; o=v+n*(.006 if far<1 else .03)
                        if vi in mid: c=sum(mid[vi],Vector())/len(mid[vi])-v; o+=c*min(.4,1.6/max(.01,c.length))
                        for d in use:
                            h=tree.ray_cast(o,q@d,far)
                            if h[0] is not None: hit+=(1-h[3]/far)*(.4+.6*d.z)*1.9*len(dirs)/len(use)
                        k=max(.42 if far<1 else .62,1-.75*hit/len(dirs))
                    pos.append(v[:]); nor.append((n.x*127,n.y*127,n.z*127)); uv.append(u); ss.append((sl,min(255,max(0,round(sh*k*200)))))
                ix+=[(a+b,c+b,d+b) for a,c,d in T]
            n=len(ss); assert n<65536,(name,n)
            if not n: info.append(None); continue
            while len(blob)%4: blob.append(0)
            off=len(blob); A=np.array(pos); sc=4000 if abs(A).max()<8.1 else 1800 if abs(A).max()<18 else int(32700/abs(A).max()); assert abs(A).max()*sc<32767,(name,abs(A).max())
            UV=np.array(uv); UV-=np.round((UV.max(0)+UV.min(0))/2/21)*21; us=1000 if abs(UV).max()<32.7 else int(32700/abs(UV).max())
            blob+=np.clip(np.round(A*sc),-32767,32767).astype('<i2').tobytes(); blob+=np.clip(np.round(UV*us),-32767,32767).astype('<i2').tobytes()
            blob+=np.array(ix).astype('<u2').tobytes(); blob+=np.round(np.array(nor)).astype('i1').tobytes(); blob+=np.array(ss).astype('u1').tobytes()
            info.append([off,n,len(ix),sc]+([us] if us!=1000 else [])); 
            if lod==0: tot+=len(ix)
        head['parts'][name]=info
        print(f"{name:14} near {info[0][2] if info[0] else 0:5} far {info[1][2] if info[1] else 0:4}")
    for q in PARTS.values(): assert len(q.M)==1,q.name
    j=json.dumps(head,separators=(',',':')).encode(); 
    while len(j)%4: j+=b' '
    import gzip; open(path,'wb').write(gzip.compress(np.array([len(j)],'<u4').tobytes()+j+bytes(blob),9,mtime=0)); print(len(PARTS),'parts',tot,'tris',os.path.getsize(path)//1024,'KB')
Part.ao=True
Part.aod=.5   # how far off a thing still shades its neighbour
