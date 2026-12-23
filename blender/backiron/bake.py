"""player.blend -> public/backiron/player.binz (three levels of detail, skinned to the game's 24 bones) + player_n.webp (folds: normal xy, shade) + player_c.webp (skin and face)
blender -b ~/ApexGP/assets-src/backiron/player.blend --python blender/backiron/bake.py"""
import bpy,bmesh,os,sys,time; sys.stdout.reconfigure(line_buffering=True)
import os,sys,json,struct,gzip,numpy as np
from mathutils import Vector; from mathutils.bvhtree import BVHTree
OUT=os.path.dirname(os.path.abspath(__file__)).rsplit('/blender',1)[0]+'/public/backiron/'; TMP=os.path.expanduser('~/ApexGP/assets-src/backiron/'); C=bpy.context; S=C.scene; col=S.collection
body=bpy.data.objects['SuperHero_Male']; hi=[o for o in bpy.data.objects if 'part' in o.keys()]; TRI=dict(jersey=3000,shorts=2400,sock=420,shoe=1700,skin=7800,sole=700,hairA=420,hairB=1000,beard=420,eyes=300,brows=180,sleeve=420,band=300)
for o in list(bpy.data.objects):
    if o.type in('LIGHT','CAMERA'): bpy.data.objects.remove(o)
def act(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o
low=[]
for o in hi:
    l=o.copy(); l.data=o.data.copy(); l.name='low_'+o.name; col.objects.link(l); act(l); t=l.modifiers.new('t','TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); n=len(l.data.polygons); k=TRI[o.name.split('.')[0]]
    if n>k: d=l.modifiers.new('d','DECIMATE'); d.ratio=k/n; bpy.ops.object.modifier_apply(modifier='d')
    low.append(l)
bpy.ops.object.select_all(action='DESELECT'); [l.select_set(True) for l in low]; C.view_layer.objects.active=low[0]; bpy.ops.object.join(); L=C.object; L.name='low'
while L.data.uv_layers: L.data.uv_layers.remove(L.data.uv_layers[0])
L.data.uv_layers.new(name='uv'); act(L); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.003,area_weight=.4); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.003); bpy.ops.object.mode_set(mode='OBJECT')
# bakes: everything fine joined into one, so each picture is a single pass
bpy.ops.object.select_all(action='DESELECT'); worn=('hairA','hairB','beard','brows','sleeve','band'); acc=[o for o in hi if o.name.split('.')[0] in worn]; hi=[o for o in hi if o not in acc]   # (what only some wear mustn't leave its colour or shade on the skin beneath)
for o in acc: o.hide_render=True
[o.select_set(True) for o in hi]; C.view_layer.objects.active=hi[0]; bpy.ops.object.join(); hi=[C.object]
S.render.engine='CYCLES'
try:
    p=C.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; S.cycles.device='GPU'
except Exception as e: print('cpu',e)
m=bpy.data.materials.new('bake'); m.use_nodes=True; L.data.materials.clear(); L.data.materials.append(m); nt=m.node_tree; tx=nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active=tx
for q in L.data.polygons: q.material_index=0
def bake(name,typ,size,samples,**k):
    im=bpy.data.images.new(name,size,size,float_buffer=True,is_data=typ!='DIFFUSE'); tx.image=im; S.cycles.samples=samples; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in hi]; L.select_set(True); C.view_layer.objects.active=L
    bpy.ops.object.bake(type=typ,use_selected_to_active=True,cage_extrusion=.01,max_ray_distance=.03,margin=8,**k); a=np.empty(size*size*4,np.float32); im.pixels.foreach_get(a); return a.reshape(size,size,4)[::-1]
S.world=S.world or bpy.data.worlds.new('w'); body.hide_render=True
nm=bake('n','NORMAL',2048,4); ao=bake('ao','AO',2048,24); cc=bake('c','DIFFUSE',1024,2,pass_filter={'COLOR'}); np.savez_compressed(TMP+'bake.npz',n=nm[...,:3].astype(np.float16),ao=ao[...,0].astype(np.float16),c=cc[...,:3].astype(np.float16))
# weights from the body under it
G={g.index:g.name for g in body.vertex_groups}; MAP={'pelvis':0,'root':0,'spine_01':1,'spine_02':2,'spine_03':3,'neck_01':4,'Head':5}
for s,b in(('l',6),('r',11)): MAP.update({f'clavicle_{s}':b,f'upperarm_{s}':b+1,f'lowerarm_{s}':b+2,f'hand_{s}':b+3})
for s,b in(('l',16),('r',20)): MAP.update({f'thigh_{s}':b,f'calf_{s}':b+1,f'foot_{s}':b+2,f'ball_{s}':b+3,f'ball_leaf_{s}':b+3})
def bi(n): return MAP.get(n, 10 if n.endswith('_l') else 15)
W=np.zeros((len(body.data.vertices),24))
for v in body.data.vertices:
    for g in v.groups: W[v.index,bi(G[g.group])]+=g.weight
W/=W.sum(1,keepdims=True)+1e-9; bv=[v.co.copy() for v in body.data.vertices]; body.data.calc_loop_triangles(); tr=[tuple(t.vertices) for t in body.data.loop_triangles]; T=BVHTree.FromPolygons(bv,tr)
def weights(o):
    me=o.data; pa=np.array([d.value for d in me.attributes['part'].data]).round().astype(int); w=np.zeros((len(me.vertices),24))
    for v in me.vertices:
        if pa[v.index] in(6,7,8,9,10,12): w[v.index,5]=1; continue
        p,n,i,d=T.find_nearest(v.co); a,b,c=(bv[k] for k in tr[i]); v0,v1,v2=b-a,c-a,p-a; d00,d01,d11,d20,d21=v0.dot(v0),v0.dot(v1),v1.dot(v1),v2.dot(v0),v2.dot(v1); q=d00*d11-d01*d01 or 1e-12; y=(d11*d20-d01*d21)/q; z=(d00*d21-d01*d20)/q; w[v.index]=W[tr[i][0]]*(1-y-z)+W[tr[i][1]]*y+W[tr[i][2]]*z
        if pa[v.index]==4 and v.co.z>1.6: k=min(1,(v.co.z-1.6)/.05); w[v.index]*=1-k; w[v.index,5]+=k
    e=np.array([x.vertices[:] for x in me.edges]); e=e[(pa[e[:,0]]<2)&(pa[e[:,1]]==pa[e[:,0]])]
    for _ in range(12):
        s=w.copy(); n=np.ones(len(w)); np.add.at(s,e[:,0],w[e[:,1]]); np.add.at(s,e[:,1],w[e[:,0]]); np.add.at(n,e.ravel(),1); w=np.where((pa<2)[:,None],s/n[:,None],w)
    return np.clip(w,0,1),pa
def export(o):
    me=o.data; w,pa=weights(o); ix=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww/=ww.sum(1,keepdims=True); q=np.round(ww*255).astype(int); q[:,0]+=255-q.sum(1); me.calc_loop_triangles(); uv=np.array([d.uv[:] for d in me.uv_layers[0].data]); co=np.array([v.co for v in me.vertices]); nn=np.array([v.normal for v in me.vertices]); key={};idx=[];rows=[]
    for t in me.loop_triangles:
        for l,v in zip(t.loops,t.vertices):
            k=(v,round(uv[l][0]*4096),round(uv[l][1]*4096)); 
            if k not in key: key[k]=len(rows); rows.append((v,uv[l][0],uv[l][1]))
            idx.append(key[k])
    r=np.array(rows); v=r[:,0].astype(int); g=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1); P=np.round(g(co[v])*16000).astype('<i2'); Nn=np.round(g(nn[v])*127).astype('i1'); 
    return dict(p=P,n=np.concatenate([Nn,pa[v][:,None].astype('i1')],1),uv=np.round(np.clip(r[:,1:],0,1)*65535).astype('<u2'),b=ix[v].astype('u1'),w=q[v].astype('u1'),i=np.array(idx).astype('<u2'))
lods=[]
for r in(1,.34,.1):
    o=L
    if r<1: o=L.copy(); o.data=L.data.copy(); col.objects.link(o); act(o); d=o.modifiers.new('d','DECIMATE'); d.ratio=r; d.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d')
    lods.append(export(o)); print('lod',r,len(lods[-1]['p']),'verts',len(lods[-1]['i'])//3,'tris')
buf=b'';H=[]
for l in lods:
    h={}
    for k,a in l.items():
        buf+=b'\0'*(-len(buf)%4); h[k]=[len(buf),a.size]; buf+=a.tobytes()
    H.append(h)
j=json.dumps({'lods':H}).encode(); j+=b' '*(-len(j)%4); d=gzip.compress(struct.pack('<I',len(j))+j+buf,9); open(OUT+'player.binz','wb').write(d); print(len(d)//1024,'KB')
