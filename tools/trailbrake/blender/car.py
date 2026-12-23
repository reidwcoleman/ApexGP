"""builds a car in Blender and hands it to pack.py.  blender -b -P car.py -- id [shots 0,1,..|none] [samples] [WxH] [save]"""
import sys,os,time,importlib; H=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[H,H+'/cars']
import bpy,carkit as K,parts as P
a=sys.argv[sys.argv.index('--')+1:]; id=a[0]; t=time.time(); M=importlib.import_module(id); O=os.path.join(H,'../../../assets-src/trailbrake/build/'); os.makedirs(O,exist_ok=True)
P.start(getattr(M,'PAINT',(.7,.05,.04)),getattr(M,'PAINT2',(.05,.05,.05))); M.build(K,P); W=M.W; info=dict(id=id,wheel=[[-W['f'][0],W['f'][1],W['f'][2],W['f'][1]],[*W['f'],W['f'][1]],[-W['r'][0],W['r'][1],W['r'][2],W['r'][1]],[*W['r'],W['r'][1]]]); n=P.export(O+id+'.npz',info); print('BUILT',id,n,'triangles in %.1f s'%(time.time()-t))
if len(a)>1 and a[1]!='none':
    P.show_all(W); [setattr(o,'location',(o.location[0],o.location[1]-P.DROP[0],o.location[2])) for o in __import__('bpy').data.objects if o.get('g') in('body','sw','skin0')]; r=tuple(map(int,a[3].split('x'))) if len(a)>3 else (1280,720); P.studio(H+'/../../../assets-src/trailbrake/raw/ph/sky/kloofendal_48d_partly_cloudy_puresky.hdr',r,int(a[2]) if len(a)>2 else 32)
    for i in a[1].split(','): e,to,l=M.SHOTS[int(i)]; P.shot(f'/tmp/r_{id}_{i}.jpg',e,to,l); print('shot',i,'%.0f s'%(time.time()-t))
if 'save' in a: bpy.ops.wm.save_as_mainfile(filepath=O+id+'.blend')
