"""grows New England trees: leaf sprays -> pictures of sprays -> trees of a thousand sprays -> pictures of whole trees for the distance.
blender -b -P grow.py -- [sprays|trees]   writes public/trailbrake/trees"""
import bpy,sys,os,math,json,numpy as np
from mathutils import Vector,Matrix
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))); OUT=R+'/public/trailbrake/trees/'; TMP=R+'/assets-src/trailbrake/trees/'; os.makedirs(OUT,exist_ok=True); os.makedirs(TMP,exist_ok=True)
what=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'all'
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
for e in('BLENDER_EEVEE','BLENDER_EEVEE_NEXT'):
    try: sc.render.engine=e; break
    except Exception: pass
sc.render.film_transparent=True; sc.view_settings.view_transform='Raw'; sc.eevee.taa_render_samples=24; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='8'; sc.render.filter_size=.9
def mesh(name,V,F,cols=None,nrm=None,uv=None):
    m=bpy.data.meshes.new(name); V=np.asarray(V,'f4'); F=np.asarray(F,'i4'); k=F.shape[1]; m.vertices.add(len(V)); m.vertices.foreach_set('co',V.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index',F.ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start',np.arange(0,F.size,k)); m.polygons.foreach_set('loop_total',np.full(len(F),k)); m.update(calc_edges=True)
    for n,d in (('col',cols),('nn',nrm)):
        if d is not None: a=m.attributes.new(n,'FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[d,np.ones(len(d))].astype('f4').ravel())
    if uv is not None: u=m.uv_layers.new(name='uv'); u.data.foreach_set('uv',np.asarray(uv,'f4')[F.ravel()].ravel())
    o=bpy.data.objects.new(name,m); sc.collection.objects.link(o); return o
def emit(attr,img=None,mul=None):
    """a flat material: a point attribute as colour, or a picture (with its alpha) times it"""
    m=bpy.data.materials.new(attr); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); o=n.nodes.new('ShaderNodeOutputMaterial'); e=n.nodes.new('ShaderNodeEmission'); a=n.nodes.new('ShaderNodeAttribute'); a.attribute_name=attr
    if img:
        t=n.nodes.new('ShaderNodeTexImage'); t.image=img; img.colorspace_settings.name='Non-Color'; img.alpha_mode='CHANNEL_PACKED'; mx=n.nodes.new('ShaderNodeBsdfTransparent'); mm=n.nodes.new('ShaderNodeMixShader'); g=n.nodes.new('ShaderNodeMath'); g.operation='GREATER_THAN'; g.inputs[1].default_value=.42; n.links.new(t.outputs['Alpha'],g.inputs[0]); v=n.nodes.new('ShaderNodeVectorMath'); v.operation='MULTIPLY'; n.links.new(t.outputs['Color'],v.inputs[0]); n.links.new(a.outputs['Color'],v.inputs[1]); n.links.new(v.outputs[0] if mul else a.outputs['Color'],e.inputs[0]); n.links.new(g.outputs[0],mm.inputs[0]); n.links.new(mx.outputs[0],mm.inputs[1]); n.links.new(e.outputs[0],mm.inputs[2]); n.links.new(mm.outputs[0],o.inputs[0]); m.surface_render_method='DITHERED'
    else: n.links.new(a.outputs['Color'],e.inputs[0]); n.links.new(e.outputs[0],o.inputs[0])
    m.use_backface_culling=False; return m
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.clip_end=500
def shoot(path,w,h,center,size,d=(0,-1,0)):
    d=Vector(d).normalized(); cam.location=Vector(center)+d*100; cam.rotation_euler=(-d).to_track_quat('-Z','Y' if abs(d.z)<.9 else 'Y').to_euler(); cam.data.ortho_scale=size; sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.filepath=path; bpy.ops.render.render(write_still=True)
def px(p): i=bpy.data.images.load(p,check_existing=False); i.colorspace_settings.name='Non-Color'; a=np.array(i.pixels[:],'f4').reshape(i.size[1],i.size[0],4)[::-1]; bpy.data.images.remove(i); return a
def save(p,a): im=bpy.data.images.new('s',a.shape[1],a.shape[0],alpha=a.shape[2]==4); im.colorspace_settings.name='Non-Color'; b=a if a.shape[2]==4 else np.dstack([a,np.ones(a.shape[:2])]); im.pixels.foreach_set(b[::-1].astype('f4').ravel()); im.filepath_raw=p; im.file_format='PNG'; im.save(); bpy.data.images.remove(im)
def clear():
    for o in list(sc.collection.objects):
        if o!=cam: bpy.data.objects.remove(o)
MAPLE=np.array([[0,0],[.10,.10],[.42,.06],[.30,.24],[.52,.48],[.27,.46],[.24,.62],[0,1.],[-.24,.62],[-.27,.46],[-.52,.48],[-.30,.24],[-.42,.06],[-.10,.10]]); OAK=np.array([[0,0],[.10,.18],[.26,.24],[.14,.36],[.36,.50],[.18,.58],[.30,.76],[.10,.82],[0,1.],[-.10,.82],[-.30,.76],[-.18,.58],[-.36,.50],[-.14,.36],[-.26,.24],[-.10,.18]]); ASH=np.array([[0,0],[.15,.2],[.2,.45],[.12,.78],[0,1.],[-.12,.78],[-.2,.45],[-.15,.2]])
def spray(kind,seed,base):
    """a twig end about 1.3 m across, seen from its best side: many leaves, each its own angle and shade"""
    g=np.random.default_rng(seed); V=[];F=[];C=[];N=[]
    def poly(P,c,n): b=len(V); V.extend(P); C.extend([c]*len(P)); N.extend([n]*len(P)); F.extend([[b,b+i,b+i+1] for i in range(1,len(P)-1)])
    def stick(a,b,w,c): d=np.array([-(b-a)[2],0,(b-a)[0]]); d=d/(np.linalg.norm(d)+1e-6)*w; poly([a-d,a+d,b+d*.6,b-d*.6],c,(.5,.5,1))
    twigs=[(np.array([0,0,-.62]),np.array([0,0,.2]))]; ends=[]
    for i in range(13 if kind!='pine' else 9): z=-.45+.95*i/13*(1 if kind!='pine' else 1.2); a=(.35+.75*g.random())*(1 if i%2 else -1); L=.62*(1-.45*abs(z+.05))*g.uniform(.6,1.); p=np.array([0,0,z*.8]); e=p+np.array([math.sin(a)*L,g.uniform(-.1,.1),math.cos(a)*L*.7]); twigs.append((p,e))
    for a,b in twigs: stick(a,b,.006,(.10,.075,.055))
    if kind=='pine':
        for a,b in twigs:
            for k in range(46):
                f=g.uniform(.15,1.); p=a+(b-a)*f; 
                for q in range(5):
                    an=g.uniform(0,2*math.pi); L=g.uniform(.10,.17); up=(b-a)/np.linalg.norm(b-a); d=up*.75+np.array([math.cos(an),math.sin(an)*.6,g.uniform(-.2,.6)])*.75; d/=np.linalg.norm(d); e=p+d*L; s=np.array([-d[2],0,d[0]]); s/=np.linalg.norm(s)+1e-6; sh=g.uniform(.55,1.15); poly([p-s*.0032,p+s*.0032,e+s*.001,e-s*.001],np.array(base)*sh,(.5+.35*d[0],.5+.35*d[2],.8))
    else:
        O={'maple':MAPLE,'oak':OAK,'ash':ASH}[kind]; sz={'maple':.135,'oak':.15,'ash':.12}[kind]; order=[]
        for a,b in twigs:
            for k in range(17): f=g.uniform(.1,1.08); order.append((a+(b-a)*f+g.normal(0,.045,3),b-a))
        for p,d in sorted(order,key=lambda t:-t[0][1]):
            an=math.atan2(d[0],d[2])+g.normal(0,.9); tilt=g.uniform(.45,1.); s=sz*g.uniform(.7,1.25); ro=g.uniform(-.5,.5); Q=O*s; Q=np.c_[Q[:,0]*tilt,Q[:,1]]; X=Q[:,0]*math.cos(an)+Q[:,1]*math.sin(an); Z=-Q[:,0]*math.sin(an)+Q[:,1]*math.cos(an); sh=g.uniform(.62,1.22)*(1-.25*(p[1]>0)); c=np.array(base)*sh*np.array([1+g.normal(0,.10),1,1+g.normal(0,.08)]); nx=(1-tilt)*np.sign(ro); n=(.5+.5*nx*math.cos(an)+g.normal(0,.07),.5-.5*nx*math.sin(an)+.12+g.normal(0,.07),.5+.5*tilt*.8); cen=p; poly([(cen[0]+x,cen[1]-.0008*len(V)/14,cen[2]+z) for x,z in zip(X,Z)],c,n)
    return V,F,C,N
KIND=[('maple',11,(.105,.185,.040)),('maple',12,(.120,.200,.046)),('oak',13,(.085,.155,.036)),('oak',14,(.098,.165,.040)),('ash',15,(.130,.205,.055)),('ash',16,(.110,.185,.050)),('pine',17,(.060,.118,.055)),('pine',18,(.052,.105,.050))]
if what in('sprays','all'):
    A=np.zeros((1024,2048,4),'f4'); B=A.copy()
    for i,(k,s,b) in enumerate(KIND):
        clear(); V,F,C,N=spray(k,s,b); o=mesh('s',V,F,np.sqrt(np.clip(C,0,1)),np.clip(N,0,1))
        for q,D in (('col',A),('nn',B)): o.data.materials.clear(); o.data.materials.append(emit(q)); shoot(TMP+'s.png',512,512,(0,0,0),1.42); D[(i//4)*512:(i//4)*512+512,(i%4)*512:(i%4)*512+512]=px(TMP+'s.png')
    # colour spreads out past the edges so far leaves don't go dark
    for D in(A,B):
        a=D[...,3:]; c=np.where(a>.01,D[...,:3]/np.maximum(a,.01),0); w=(a>.3).astype('f4'); c=c*w
        for r in(1,2,4,8,16,32):
            for ax in(0,1): c2=c+np.roll(c,r,ax)+np.roll(c,-r,ax); w2=w+np.roll(w,r,ax)+np.roll(w,-r,ax); k=w>0; c=np.where(k,c,c2/np.maximum(w2,1e-6)); w=np.where(k,w,(w2>0).astype('f4'))
        D[...,:3]=c.clip(0,1)
    save(TMP+'spray_c.png',A); save(TMP+'spray_n.png',B)
def grow(kind,H,W,seed):
    """space colonisation: the crown is filled with points that pull the branches towards them"""
    g=np.random.default_rng(seed)
    if kind=='pine':
        seg=[]; tips=[]; n=int(H/.9); trunk=[np.array([.12*math.sin(i*.7+seed),.12*math.cos(i*.5+seed),H*i/n]) for i in range(n+1)]
        for i in range(n): seg.append((trunk[i],trunk[i+1],.24*(1-i/n)**.9*H/22+.03))
        for i in range(int(n*.26),n+1):
            f=(i/n-.26)/.74; L=W*(.5+.5*min(1,f*3.2))*(1-f)**.62*1.05+.5
            for k in range(g.integers(4,7)):
                a=g.uniform(0,2*math.pi); l=L*g.uniform(.55,1.08); up=.12+.5*f; p=trunk[i]+np.array([0,0,g.uniform(-.4,.4)]); prev=p; m=max(2,int(l/.8))
                for q in range(1,m+1):
                    r=q/m; e=p+np.array([math.cos(a)*l*r,math.sin(a)*l*r,l*(up*r-.16*math.sin(r*3.1))+.25*r*r]); seg.append((prev,e,.05*(1-r)+.012)); prev=e
                    if r>.3: tips+= [(e+g.normal(0,.24,3),np.array([math.cos(a),math.sin(a),.5]))for _ in range(2)]
        return seg,tips
    base=H*{'maple':.17,'oak':.17,'ash':.25}[kind]; n=1500; P=[]
    while len(P)<n:
        q=g.uniform(-1,1,3); z=(q[2]+1)/2; r=math.hypot(q[0],q[1]); prof={'maple':math.sin(math.pi*min(1,z*.86+.12))**.6,'oak':math.sin(math.pi*min(1,z*.84+.15))**.5,'ash':math.sin(math.pi*min(1,z*.8+.16))**.8}[kind]
        lump=1+.2*math.sin(3*math.atan2(q[1],q[0])+seed+z*5)+.12*math.sin(5*math.atan2(q[1],q[0])-z*9)
        if r<prof*lump and (r>.45*prof or z>.6 or g.random()<.35): P.append((q[0]*W/1.15,q[1]*W/1.15,base+z*(H-base)))
    P=np.array(P); N=[np.array([0.,0.,0.])]; par=[-1]; k=0
    while N[-1][2]<base: N.append(N[-1]+np.array([g.normal(0,.05),g.normal(0,.05),.7])); par.append(len(N)-2)
    alive=np.ones(len(P),bool); D=.75
    for it in range(90):
        Q=np.array(N); d=np.linalg.norm(P[alive][:,None]-Q[None],axis=2) if alive.any() else np.zeros((0,1)); 
        if not len(d): break
        j=d.argmin(1); pull={}
        for a,b,dd in zip(P[alive],j,d.min(1)):
            if dd<9: v=(a-Q[b])/dd; pull.setdefault(b,[]).append(v)
        if not pull: break
        for b,v in pull.items(): m=np.sum(v,0)+np.array([0,0,.12*len(v)]); m=m/(np.linalg.norm(m)+1e-6)+g.normal(0,.12,3); N.append(Q[b]+m/np.linalg.norm(m)*D); par.append(b)
        Q=np.array(N); idx=np.flatnonzero(alive); dd=np.min(np.linalg.norm(P[idx][:,None]-Q[None,-len(pull):],axis=2),1); alive[idx[dd<1.15]]=False
        if len(N)>2600: break
    N=np.array(N); w=np.zeros(len(N)); ch=np.zeros(len(N),int)
    for i in range(len(N)-1,0,-1):
        w[i]=w[i] if ch[i] else 1.; w[par[i]]+=w[i]; ch[par[i]]+=1
    rad=.021*w**.5*H/22; rad[0]*=1.45; seg=[(N[par[i]],N[i],rad[i]) for i in range(1,len(N))]; cen=np.array([0,0,base+(H-base)*.42]); tips=[(N[i],(N[i]-cen)/(np.linalg.norm(N[i]-cen)+1e-6)) for i in range(1,len(N)) if w[i]<=3]
    return seg,tips
TREES=[('maple',22,7.2,1,(0,1)),('maple',26,6.6,2,(1,0)),('oak',24,8.2,3,(2,3)),('oak',20,7.4,4,(3,2)),('ash',27,5.6,5,(4,5)),('maple',15,5.2,6,(1,4)),('pine',28,6.0,7,(6,7)),('pine',22,5.4,8,(7,6))]
def tube(seg,minr,sides=6):
    V=[];F=[];U=[]
    for a,b,r in seg:
        if r<minr: continue
        d=(b-a); L=np.linalg.norm(d); d=d/(L+1e-6); u=np.cross(d,[0,0,1.] if abs(d[2])<.9 else [1.,0,0]); u/=np.linalg.norm(u); v=np.cross(d,u); k=sides if r>.06 else 3; b0=len(V)
        for p,rr in((a,r*1.06),(b+d*r*.4,r*.94)):
            for i in range(k): t=2*math.pi*i/k; V.append(p+(u*math.cos(t)+v*math.sin(t))*rr); U.append((i/k*max(1,round(r*8)),p[2]*.5))
        F+=[[b0+i,b0+(i+1)%k,b0+k+(i+1)%k,b0+k+i] for i in range(k)]
    return np.array(V),np.array(F),np.array(U)
if what in('trees','all'):
    ic=bpy.data.images.load(TMP+'spray_c.png'); inn=bpy.data.images.load(TMP+'spray_n.png'); A=np.zeros((1024,4096,4),'f4'); B=A.copy(); info=[]; blob=b''; only=None
    for i,(k,H,W,s,tl) in enumerate(TREES):
        seg,tips=grow(k,H,W,s); g=np.random.default_rng(s+50); print(k,'branches',len(seg),'tips',len(tips)); M={'maple':2100,'oak':2200,'ash':1750,'pine':1500}[k]*(.7 if H<18 else 1); M=int(M); pick=g.choice(len(tips),M,replace=len(tips)<M); V=[];F=[];N=[];U=[];C=[]; sz={'maple':1.32,'oak':1.38,'ash':1.22,'pine':1.5}[k]*(.85 if H<18 else 1); zc=H*.6
        for t in pick:
            p,o=tips[t]; p=p+g.normal(0,.5,3); o=o+g.normal(0,.35,3); o/=np.linalg.norm(o); S=sz*g.uniform(.75,1.25); n=np.array([o[0],o[1],o[2]*.5+.35])+g.normal(0,.55,3); n/=np.linalg.norm(n); up=o+np.array([0,0,.25])-n*np.dot(o+np.array([0,0,.25]),n); up/=np.linalg.norm(up)+1e-6; rt=np.cross(up,n); b=len(V); q=tl[0] if g.random()<.6 else tl[1]; u0,v0=(q%4)/4,1-(q//4+1)/2
            for a,c in((-1,-1),(1,-1),(1,1),(-1,1)): V.append(p+rt*a*S/2+up*(c*S/2+S*.22)); U.append((u0+(a+1)/8*.99+.001,v0+(c+1)/4*.99+.002)); r=np.array([p[0]/W,p[1]/W,(p[2]-zc)/(H*.42)]); dep=min(1,np.linalg.norm(r)); nn=r/(np.linalg.norm(r)+1e-6)*.75+n*np.sign(np.dot(n,r)+1e-6)*.25+rt*a*.18+up*c*.18; nn/=np.linalg.norm(nn); N.append(nn); C.append(np.clip(.34+.72*dep**1.6+.12*(p[2]/H-.5),.25,1.05))
            F.append([b,b+1,b+2,b+3])
        V,F,N,U,C=map(np.array,(V,F,N,U,C)); TV,TF,TU=tube(seg,.022); nv=len(V)
        clear(); tint=C[:,None]*np.ones(3); ob=mesh('leaf',V,F,tint,N*.5+.5,U); TN=np.zeros_like(TV); 
        tb=mesh('wood',TV,TF,np.sqrt(np.array([.135,.115,.095]) if k!='pine' else np.array([.12,.09,.07]))[None]*np.ones((len(TV),1))*(.75+.25*g.random((len(TV),1))),None); 
        tm=tb.data; tnr=np.zeros(len(TV)*3,'f4'); tm.vertices.foreach_get('normal',tnr); TN=tnr.reshape(-1,3); a_=tm.attributes.new('nn','FLOAT_COLOR','POINT'); a_.data.foreach_set('color',np.c_[TN*.5+.5,np.ones(len(TN))].astype('f4').ravel()); size=max(H*1.1,W*2.45)
        for vi in range(2):
            d=(0,-1,0) if vi==0 else (1,0,0)
            for q,D in(('col',A),('nn',B)):
                for o_ in(ob,tb): o_.data.materials.clear()
                ob.data.materials.append(emit(q,ic,q=='col')); tb.data.materials.append(emit(q)); shoot(TMP+'t.png',512,512,(0,0,size/2),size,d); im=px(TMP+'t.png')
                if q=='nn' : # to the picture's own axes: x right, y up, z out
                    al=np.maximum(im[...,3:],.01); w=(im[...,:3]/al)*2-1; r=w[...,0] if vi==0 else w[...,1]; out=-w[...,1] if vi==0 else w[...,0]; im[...,:3]=np.stack([r,w[...,2],out],-1)*.5+.5
                    im[...,:3]*=al
                D[vi*512:vi*512+512,i*512:i*512+512]=im
        # the tree itself, for close by: 16-bit positions, y up
        fmt=lambda P:np.stack([P[:,0],P[:,2],-P[:,1]],1); q16=lambda a,m:np.round(np.clip(a/m,-1,1)*32767).astype('<i2'); sm=max(H,W*2)*1.1; TV2,TF2,TU2=tube(seg,.045,5); tb2=mesh('w2',TV2,TF2); tb2.data.vertices.foreach_get('normal',(z:=np.zeros(len(TV2)*3,'f4'))); TN2=z.reshape(-1,3); tri=lambda F:np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]).astype('<u2'); parts=[q16(fmt(V),sm),q16(fmt(N),1),np.round(U*65535).clip(0,65535).astype('<u2'),np.round(C*200).clip(0,255).astype('u1'),tri(F),q16(fmt(TV2),sm),q16(fmt(TN2),1),(TU2*512).round().clip(0,65535).astype('<u2'),tri(TF2)]; off=[]
        for a in parts: blob+=b'\0'*(-len(blob)%4); off.append([len(blob),a.size]); blob+=a.tobytes()
        info.append(dict(kind=k,h=H,w=W,size=round(size,3),scale=sm,off=off)); print(i,k,'sprays',len(F),'wood',len(TF2)*2,flush=True)
    for D in(A,B):
        a=D[...,3:]; c=np.where(a>.01,D[...,:3]/np.maximum(a,.01),0); w=(a>.35).astype('f4'); c=c*w
        for r in(1,2,4,8,16,32):
            for ax in(0,1): c2=c+np.roll(c,r,ax)+np.roll(c,-r,ax); w2=w+np.roll(w,r,ax)+np.roll(w,-r,ax); kk=w>0; c=np.where(kk,c,c2/np.maximum(w2,1e-6)); w=np.where(kk,w,(w2>0).astype('f4'))
        D[...,:3]=c.clip(0,1)
    save(TMP+'tree_c.png',A); save(TMP+'tree_n.png',B); json.dump(info,open(OUT+'trees.json','w'),separators=(',',':')); import gzip; open(OUT+'trees.bin.gz','wb').write(gzip.compress(blob,9)); print('mesh',len(blob)//1024,'KB')
