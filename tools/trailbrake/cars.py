"""raw car models -> the game's own car files: metres, nose to -z, wheels apart, three levels of detail, colour + roughness + metal in the points. cars.py [ids]"""
import json,struct,sys,os,re,gzip,io,numpy as np,meshoptimizer as mo; from PIL import Image; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
Image.MAX_IMAGE_PIXELS=None
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); RAW=R+'/assets-src/trailbrake/raw/cars_raw/'; OUT=R+'/public/trailbrake/cars/'
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}; NC=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4,MAT4=16)
def load(f):
    b=np.memmap(RAW+f+'.glb','u1','r'); n=struct.unpack('<I',bytes(b[12:16]))[0]; j=json.loads(bytes(b[20:20+n])); B=b[28+n:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; t=np.dtype(CT[a['componentType']]); c=NC[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride',0) or t.itemsize*c; raw=B[o:o+st*(a['count']-1)+t.itemsize*c]
        x=np.lib.stride_tricks.as_strided(np.frombuffer(raw.tobytes(),'u1'),(a['count'],t.itemsize*c),(st,1)).copy().view(t).reshape(-1,c); return x.astype('f4')/np.iinfo(t).max if a.get('normalized') else x
    img=lambda t:Image.open(io.BytesIO(bytes(B[(v:=j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]).get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])))
    P=[]
    def walk(i,M):
        q=j['nodes'][i]; m=np.eye(4)
        if 'matrix' in q: m=np.array(q['matrix']).reshape(4,4).T
        else:
            if 'scale' in q: m=np.diag(q['scale']+[1.])@m
            if 'rotation' in q: x,y,z,w=q['rotation']; r=np.eye(4); r[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y)],[2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)],[2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]]; m=r@m
            if 'translation' in q: t=np.eye(4); t[:3,3]=q['translation']; m=t@m
        M=M@m
        if 'mesh' in q:
            for p in j['meshes'][q['mesh']]['primitives']:
                if p.get('mode',4)!=4: continue
                a=p['attributes']; V=acc(a['POSITION'])@M[:3,:3].T+M[:3,3]; N=acc(a['NORMAL'])@np.linalg.inv(M[:3,:3]) if 'NORMAL' in a else None; F=acc(p['indices']).reshape(-1,3).astype('i8') if 'indices' in p else np.arange(len(V)).reshape(-1,3)
                if np.linalg.det(M[:3,:3])<0: F=F[:,::-1]
                P.append(dict(V=V,N=N,F=F,U=acc(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else None,C=acc(a['COLOR_0'])[:,:3] if 'COLOR_0' in a else None,mat=j['materials'][p['material']] if 'material' in p else {},name=q.get('name','')))
        for c in q.get('children',[]): walk(c,M)
    for r in j['scenes'][j.get('scene',0)]['nodes']: walk(r,np.eye(4))
    return P,img
# id: file, metres long, which way the nose points in the file (+1: +z), overall rules. rule: material pattern -> (kind, colour, roughness, metal); None keeps the file's own
K=dict; BLK=(.012,.012,.013)
CARS=dict(
 rs=K(peel='^material$',tyre=(.262,.30),bn=125000,l1=24000,l2=3200,wn=11000,f='dbc39a3eb0',nose=1,len=4.557,skip=r'^$',rules=[(r'^auto_15$','paint',None,0,0),(r'auto_(21|23|14)$','glass',None,0,0),(r'auto_22|auto_7$','lampr',None,0,0),(r'^auto(_(6|8|9|10|11|13))?$','solid',(.02,.02,.021),.5,0),(r'Translucent_Glass','solid',(.016,.016,.017),.5,0),(r'material_30','rubber',(.018,.018,.019),.82,0),(r'Color_M07','solid',(.035,.035,.038),.35,.6),(r'Color_003','solid',(.16,.72,.02),.35,0),(r'Brake_Disc','solid',(.20,.20,.205),.38,.9),(r'Calipers','solid',(.75,.50,.02),.35,0),(r'^auto_2$','solid',(.030,.030,.032),.32,.1),(r'^material$','solid',(.02,.02,.021),.6,0),(r'edge_color(142|170|171|102|404|636|222|151|231|000)|material_8','solid',(.022,.022,.023),.5,0),(r'auto_(1|3|12|17)$|black','solid',(.022,.022,.024),.62,0)]),
 **{'930':K(f='8568d9d14a',nose=1,len=4.291,skip=r'coat|material_0|wunderbaum|stickers',rules=[('^paint','paint',None,0,0),('glass','glass',None,0,0),('lights_refr','lens',None,0,0),('lights','lampt',None,.15,0),('rim','tex',None,.3,.7),('tire','solid',(.018,.018,.018),.8,0),('chrome','solid',(.42,.42,.43),.22,.95),('plastics','texd',None,.6,0),('black','solid',BLK,.5,0),('plate','tex',None,.4,0)])},
 elise=K(tyre=(.236,.30),toff=-.018,R=.329,rz=(-1.149,1.183),wn=11500,bn=80000,f='75e9045ac1',nose=-1,len=3.785,skip=r'^material$|SHADE|NANA',rules=[('carros','paint',None,0,0),('verre','glass',None,0,0),('feu$|arr-bas|arr-rouge','lampr',None,0,0),('orange|feu-2','solid',(.5,.16,.01),.2,0),('avant','lens',None,0,0),('chrome','solid',(.40,.40,.41),.34,.85),('mirroir','solid',(.6,.6,.62),.05,1),('logo|ecusson|plaque','tex',None,.4,.2),('gris','solid',(.10,.10,.105),.5,.3),('black','rubber',(.02,.02,.021),.6,0)]),
 delta=K(inset=('rim_2',.085),f='85614131e0',nose=1,len=3.9,skip=r'Logo|Number|Shield|Red_Suns|Legend|Legion|Alpha|Cube',rules=[('Paint','paint',None,0,0),('glass','glass',None,0,0),('Light_Rear|bump_rear','lampr',None,0,0),('Light','lens',None,0,0),('Chrome','solid',(.40,.40,.41),.25,.9),('rim_2','solid',(.55,.55,.56),.3,.8),('^material$','tex',None,.35,.6),('Tire','solid',(.018,.018,.018),.8,0),('detail','tex',None,.6,0),('Black','solid',BLK,.55,0)]),
 t7=K(f='400bc48206',nose=1,len=3.99,skip=r'^$',rules=[(r'Material\.(003|006)$','paint',None,0,0),(r'Material\.009','glass',None,0,0),(r'Material\.013','solid',(.018,.018,.018),.78,0),(r'Material\.(012)','solid',(.25,.25,.26),.5,.5),(r'Material\.(022|008)','lampr',None,.2,0),(r'Material\.024','solid',(.32,.27,.19),.25,.95)]),
 goblin=K(f='goblin',nose=-1,len=4.75,skip='shadow',rules=[('clearcoat','paint',None,0,0),('glass','glass',None,0,0),('tire','solid',(.018,.018,.018),.8,0),('car_body','tex',None,.42,.15)]),
 f1=K(f='64cbc6226e',nose=-1,len=5.45,skip=r'^$',rules=[('.','skin',None,0,0)]))
def weld(V,N,F,extra,q=2e-4):
    k=np.c_[np.round(V/q),np.round(N*6)]
    if extra is not None: k=np.c_[k,np.round(extra*48)]
    _,i,inv=np.unique(k.astype('i4'),axis=0,return_index=True,return_inverse=True); F=inv.ravel()[F]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])]; return i,F
def comps(F,V):
    u,inv=np.unique(np.round(V/3e-4).astype('i4'),axis=0,return_inverse=True); G=inv.ravel()[F]; e=np.r_[G[:,:2],G[:,1:]]; return connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(u),)*2),directed=False)[1][G[:,0]]
def simplify(V,F,n,err=.02):
    if len(F)<=n: return F
    V=np.ascontiguousarray(V,'f4'); I=np.ascontiguousarray(F.ravel(),'u4'); D=np.zeros(len(I),'u4'); e=np.zeros(1,'f4'); k=mo.simplify(D,I,V,target_index_count=int(n)*3,target_error=err,result_error=e); r=D[:k].reshape(-1,3)
    if len(r)>n*1.5: k=mo.simplify_sloppy(D,I,V,target_index_count=int(n)*3,target_error=.2,result_error=e); r=D[:k].reshape(-1,3) if k>20 else r
    return r.astype('i8')
def build(id,want=(95000,9000,1100)):
    c=CARS[id]; P,img=load(c['f']); P=[p for p in P if not re.search(c['skip'],p['mat'].get('name','')) or c['skip']=='^$']; A=np.concatenate([p['V'] for p in P]); 
    if id=='goblin': pass
    lo,hi=A.min(0),A.max(0); ax=np.ptp(A,axis=0); up=1; lng=2 if ax[2]>ax[0] else 0; s=c['len']/ax[lng]; print(id,'size',(ax*s).round(2),'scale',s); cen=(lo+hi)/2
    M=np.diag([s]*3).astype(float)
    if lng==0: M=np.array([[0,0,1],[0,1,0],[-1,0,0]],float)*s
    if c['nose']>0: M=np.diag([-1,1,-1])@M
    if c.get('peel'):   # a second skin lying on the paint: take it off
        pc=np.concatenate([p['V'][p['F']] for p in P if not re.search(c['peel'],p['mat'].get('name',''))]); smp=np.concatenate([pc.mean(1),pc.reshape(-1,3),(pc[:,0]+pc[:,1])/2,(pc[:,1]+pc[:,2])/2,(pc[:,0]+pc[:,2])/2]); tr=cKDTree(smp)
        for p in P:
            if re.search(c['peel'],p['mat'].get('name','')): fc=p['V'][p['F']]; d=np.maximum.reduce([tr.query(fc[:,q])[0] for q in range(3)]+[tr.query(fc.mean(1))[0]])*s; k=d<.007; print('  doubled skin',k.sum(),'of',len(k)); p['F']=p['F'][~k]
        P=[p for p in P if len(p['F'])]
    sp0=SP[id]; RY,RZ=.341,c.get('rz',(-1.218,1.237))
    H=dict(paint=0,solid=1,glass=2,lens=3,lampr=4,skin=5); T={}; tex=None
    for p in P:
        V=(p['V']-[cen[0],lo[1],cen[2]])@M.T; V[:,0]-=np.sign(V[:,0])*(c.get('inset',(None,0))[1] if c.get('inset') and re.search(c['inset'][0],p['mat'].get('name','')) else 0); N=p['N']@np.linalg.inv(M) if p['N'] is not None else np.zeros_like(V); N=N/np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]; m=p['mat']; nm=m.get('name',''); q=m.get('pbrMetallicRoughness',{}); q=q if 'baseColorTexture' in q else (dict(q,baseColorTexture=e_['diffuseTexture']) if 'diffuseTexture' in (e_:=m.get('extensions',{}).get('KHR_materials_pbrSpecularGlossiness',{})) else q); r=next((r for r in c['rules'] if re.search(r[0],nm)),None); base=np.array(q.get('baseColorFactor',[1,1,1,1])[:3])
        kind,col,ro,me=(r[1:] if r else ('solid',None,q.get('roughnessFactor',.6),0)); cc=np.ones((len(V),3))*(col if col is not None else base)
        if col is None and p['C'] is not None and kind!='paint': cc=cc*p['C']
        if kind in('tex','texd','lampt') and 'baseColorTexture' in q:
            I=np.asarray(img(q['baseColorTexture']['index']).convert('RGB').resize((1024,1024))).astype('f4')/255; u=p['U']%1; cc=I[(u[:,1]*1023).astype(int),(u[:,0]*1023).astype(int)]**2.2*(base if kind!='tex' else 1); 
        if kind=='lampt': red=(cc[:,0]>.08)&(cc[:,0]>cc[:,1]*3); kind='lampr' if red.mean()>.6 else 'solid'
        kind={'tex':'solid','texd':'solid'}.get(kind,kind); x=dict(V=V.astype('f4'),N=N.astype('f4'),F=p['F'],C=np.c_[cc.clip(0,1),np.full(len(V),ro),np.full(len(V),me)].astype('f4'),U=p['U'] if kind=='skin' else np.zeros((len(V),2),'f4')); T.setdefault(kind,[]).append(x)
        if kind=='skin' and tex is None: tex=(img(q['baseColorTexture']['index']).convert('RGB'),img(q['metallicRoughnessTexture']['index']).convert('RGB') if 'metallicRoughnessTexture' in q else None)
    if 'rubber' in T:   # the file's own tyres are a tangle: only what isn't round a wheel stays, and new ones are turned on a lathe further down
        rb=T.pop('rubber'); keep=[]
        for x in rb:
            c0=x['V'][x['F']].mean(1); cy=sp0['rf']; w=np.zeros(len(c0),bool)
            for zz in(-1,1):
                zc=RZ[0] if zz<0 else RZ[1]; rr=np.hypot(c0[:,1]-RY,c0[:,2]-zc); w|=(rr<RY*1.04)&(np.abs(c0[:,0])>.55)
            x['F']=x['F'][~w]; keep.append(x)
        T['solid']+=[x for x in keep if len(x['F'])]
    G={}
    for k,L in T.items():
        o=0; F=[]; 
        for x in L: F.append(x['F']+o); o+=len(x['V'])
        G[k]={q:np.concatenate([x[q] for x in L]) for q in 'VNCU'}|{'F':np.concatenate(F)}
    sp=SP[id]; parts=[]; zf,zr=None,None
    # wheels: loose pieces that sit inside a wheel's drum
    W=[]; allc={}
    for k,g in G.items():
        cmp=comps(g['F'],g['V']); allc[k]=cmp; n=cmp.max()+1; vi=g['F'].ravel(); ci=np.repeat(cmp,3); a=np.full((n,3),1e9); b=-a; np.minimum.at(a,ci,g['V'][vi]); np.maximum.at(b,ci,g['V'][vi]); cnt=np.bincount(cmp); W.append((k,a,b,cnt))
    cand=[]
    for k,a,b,cnt in W:
        d=b-a; ok=(d[:,1]>sp['rf']*1.55)&(d[:,1]<sp['rr']*2.35)&(np.abs(d[:,1]-d[:,2])<.05)&(d[:,0]<.55)&(np.abs((a+b)[:,0]/2)>.4); cand+=[((a+b)[i]/2,d[i]) for i in np.flatnonzero(ok)]
    X=np.array([q[0] for q in cand]); D=np.array([q[1] for q in cand]); cs=[]
    for i,(sx,f) in enumerate([(-1,1),(1,1),(-1,0),(1,0)]): 
        m=(np.sign(X[:,0])==sx)&((X[:,2]<0)==bool(f)); big=D[m][:,1].max(); sel=m&(D[:,1]>big*.97); cs.append(np.r_[np.median(X[sel],0),big/2])
    cs=np.array(cs)
    if c.get('R'): cs[:,3]=c['R']
    print('  wheels',cs.round(3).tolist()); wb=cs[2:,2].mean()-cs[:2,2].mean(); k_=sp['wb']/wb; print('  wheelbase %.3f want %.3f -> x%.3f'%(wb,sp['wb'],k_)); mz=cs[:,2].mean()
    fit=k_ if abs(k_-1)<.16 else 1; gy=(cs[:,1]-cs[:,3]).mean()
    res=dict(lods=[],wheel=[],tex=bool(tex)); blob=bytearray()
    def put(a): blob.extend(b'\0'*(-len(blob)%4)); o=len(blob); blob.extend(np.ascontiguousarray(a).tobytes()); return [o,int(a.size)]
    def emit(g,F,kind,n,org,err=.02):
        if len(F)<4: return None
        u,inv=np.unique(F,return_inverse=True); V=((g['V'][u]-[0,gy,mz])*fit-org).astype('f4'); N=g['N'][u]; C=g['C'][u]; U=g['U'][u]; F=inv.reshape(-1,3); bad=np.linalg.norm(N,axis=1)<.5
        i,F=weld(V,N,F,np.c_[C[:,:3],C[:,3:]*.4,U*(6 if kind=='skin' else 0)]); V,N,C,U=V[i],N[i],C[i],U[i]; F=simplify(V,F,n,err)
        if len(F)<2: return None
        u,inv=np.unique(F,return_inverse=True); V,N,C,U=V[u],N[u],C[u],U[u]; F=inv.reshape(-1,3); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); vn=np.zeros_like(V); [np.add.at(vn,F[:,q],fn) for q in range(3)]; vn/=np.maximum(np.linalg.norm(vn,axis=1),1e-12)[:,None]; b=np.linalg.norm(N,axis=1)<.5; N[b]=vn[b]
        o=dict(k=kind,p=put(np.round(V*8000).clip(-32767,32767).astype('<i2')),n=put(np.round(N*127).clip(-127,127).astype('i1')),c=put((np.c_[C[:,:3]**(1/2.2),C[:,3:]]*255).round().clip(0,255).astype('u1')),f=put(F.astype('<u4' if len(V)>65535 else '<u2')),v=len(V))
        if kind=='skin': o['u']=put((U%1*65535).round().astype('<u2') if U.min()<0 or U.max()>1 else (U*65535).round().astype('<u2'))
        return o
    # which triangles belong to which wheel
    own={}
    for k,a,b,cnt in W:
        mid=(a+b)/2; o=np.full(len(a),-1); 
        for i,w in enumerate(cs):
            rad=np.hypot(np.maximum(abs(a[:,1]-w[1]),abs(b[:,1]-w[1])),0); rz=np.maximum(abs(a[:,2]-w[2]),abs(b[:,2]-w[2])); inn=(rad<w[3]*1.03)&(rz<w[3]*1.03)&(np.abs(mid[:,0]-w[0])<.24)&(b[:,0]-a[:,0]<.6)
            sym=(abs(mid[:,1]-w[1])<.02)&(abs(mid[:,2]-w[2])<.02); r2=np.maximum(rad,rz); o[inn&(sym|(r2<w[3]*.99)&(k not in('paint','glass')))]=i
        own[k]=o[allc[k]]
    tot=sum(len(g['F']) for g in G.values())
    hid={}
    if 'paint' in G:   # what lies just under the paint can't be seen: leave it out of the far versions, where it would poke through
        g=G['paint']; a=g['V'][g['F']]; nn=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); ar=np.linalg.norm(nn,axis=1); ok=ar>1e-9; a,nn=a[ok],nn[ok]/ar[ok][:,None]; vn=g['N'][g['F'][ok]].mean(1); sg=np.sign((vn*nn).sum(1)); nn*=np.where(sg==0,1,sg)[:,None]; S=np.concatenate([a.mean(1),a.reshape(-1,3)]); NN=np.concatenate([nn,np.repeat(nn,3,0)]); tr=cKDTree(S)
        for k in G:
            if k in('paint','glass'): continue
            c0=G[k]['V'][G[k]['F']]; h=np.ones(len(c0),bool)
            for q in(c0.mean(1),c0[:,0],c0[:,1],c0[:,2]): d,i=tr.query(q); h&=(d<.07)&(((q-S[i])*NN[i]).sum(1)<.0015)
            hid[k]=h
        print('  under the paint',{k:int(v.sum()) for k,v in hid.items()})
    want=(want[0],c.get('l1',12000),c.get('l2',1500))
    for li,n in enumerate(want):
        L=dict(body=[],wheels=[]); wn=c.get('wn',6500) if li==0 else int(n*.05); bn=(c.get('bn',74000) if li==0 else n-4*wn); bt=sum((own[k]<0).sum()*(2.2 if k=='paint' else 1) for k in G)
        for k,g in G.items():
            F=g['F'][(own[k]<0)&(~hid[k] if li and k in hid else True)]; e=emit(g,F,k,max(20,int(bn*len(F)*(2.2 if k=='paint' else 1)/bt)),np.zeros(3),[.004,.012,.05][li]); 
            if e: L['body'].append(e)
        for i,w in enumerate(cs):
            ws=[]; org=(w[:3]-[0,gy,mz])*fit; t=sum((own[k]==i).sum() for k in G)
            for k,g in G.items():
                F=g['F'][own[k]==i]; e=emit(g,F,k,max(12,int(wn*len(F)/max(t,1))),org,[.004,.03,.1][li]) if len(F) else None
                if e: ws.append(e)
            if c.get('tyre'):
                rim=c['tyre'][0]*(1 if i<2 else 1.0); R0=float(w[3]*fit)*1.0; W2=(sp['wf'] if i<2 else sp['wr'])/2*.90; sd=-1 if i%2==0 else 1; pf=[(-W2*.80,rim-.012),(-W2*.93,rim+.006),(-W2*1.0,rim+(R0-rim)*.45),(-W2*.985,rim+(R0-rim)*.75),(-W2*.90,R0-.008),(-W2*.74,R0-.0005)]; gv=[-.52,-.18,.18,.52]
                for q in gv: pf+=[(W2*(q-.045),R0),(W2*(q-.035),R0-.006),(W2*(q+.035),R0-.006),(W2*(q+.045),R0)] if li==0 else []
                pf+=[(-a,b) for a,b in pf[:6][::-1]]; m=[72,28,14][li]; pf=np.array(pf); a=np.arange(m)*2*np.pi/m; V=np.stack([np.repeat(pf[:,0][:,None]-sd*c.get('toff',.022),m,1),pf[:,1][:,None]*np.cos(a),pf[:,1][:,None]*np.sin(a)],-1).reshape(-1,3); K_=len(pf); d=np.gradient(pf,axis=0); nr=np.c_[-d[:,1],d[:,0]]; nr/=np.maximum(np.linalg.norm(nr,axis=1),1e-9)[:,None]; N=np.stack([np.repeat(nr[:,0][:,None],m,1),nr[:,1][:,None]*np.cos(a),nr[:,1][:,None]*np.sin(a)],-1).reshape(-1,3); F=[]
                for q in range(K_-1): j=np.arange(m); n_=(j+1)%m; F+=[np.c_[q*m+j,q*m+n_,(q+1)*m+j],np.c_[(q+1)*m+j,q*m+n_,(q+1)*m+n_]]
                F=np.concatenate(F); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); 
                if (fn*N[F[:,0]]).sum()<0: F=F[:,::-1]
                cc=np.full((len(V),5),0.); side=np.repeat(np.abs(pf[:,0])>W2*.92,m); cc[:,:3]=np.where(side,.016,.024)[:,None]; cc[:,3]=np.where(side,.62,.88); org2=org-org; g2=dict(V=V/fit+[0,gy,mz],N=N,C=cc,U=np.zeros((len(V),2),'f4')); e=emit(g2,F,'solid',10**9,np.zeros(3)); ws.append(e)
            L['wheels'].append(ws)
        res['lods'].append(L); f=lambda q:sum(x['f'][1]//3 for x in q); print('  lod',li,'body',f(L['body']),{x['k']:x['f'][1]//3 for x in L['body']},'wheels',[f(w) for w in L['wheels']])
    res['wheel']=[((w[:3]-[0,gy,mz])*fit).round(4).tolist()+[round(float(w[3]*fit),4)] for w in cs]; V=np.concatenate([g['V'] for g in G.values()]); V=(V-[0,gy,mz])*fit; res['box']=[V.min(0).round(3).tolist(),V.max(0).round(3).tolist()]; print('  box',res['box'])
    h=json.dumps(res,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(OUT+id+'.car.gz','wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(blob),9)); print('  file',os.path.getsize(OUT+id+'.car.gz')//1024,'KB')
    if tex: tex[0].resize((2048,2048),Image.LANCZOS).save(OUT+id+'_c.webp',quality=86); tex[1] and tex[1].resize((1024,1024),Image.LANCZOS).save(OUT+id+'_r.webp',quality=80); print('  tex',tex[0].size)
SP=json.loads(os.popen("node -e \"import('%s/src/trailbrake/specs.ts').then(m=>console.log(JSON.stringify(Object.fromEntries(m.SPECS.map(s=>[s.id,{wb:s.wb,rf:s.rf,rr:s.rr,wf:s.wf,wr:s.wr,wid:s.wid}])))))\" 2>/dev/null"%R).read())
if __name__=='__main__':
    for i in (sys.argv[1:] or list(CARS)): build(i)
