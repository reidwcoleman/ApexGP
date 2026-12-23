"""skies and surface pictures for the page. sky: the panorama as cube-root 8-bit (value = (pixel)^3 * 12), sun taken out and noted. surfaces: packed sheets"""
import numpy as np,cv2,json,os,sys; from PIL import Image
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); A=R+'/assets-src/trailbrake/raw/ph/'; O=R+'/public/trailbrake/'; os.makedirs(O+'sky',exist_ok=True); os.makedirs(O+'tex',exist_ok=True); info={}
if 'tex' not in sys.argv:
    for k,f in dict(noon='kloofendal_48d_partly_cloudy_puresky',golden='belfast_sunset_puresky',overcast='kloofendal_overcast_puresky').items():
        a=cv2.imread(A+'sky/'+f+'.hdr',cv2.IMREAD_UNCHANGED)[...,::-1].astype('f4'); h,w=a.shape[:2]; L=a@[.2126,.7152,.0722]; b=cv2.GaussianBlur(L,(0,0),3); j,i=np.unravel_index(b[:h//2+40].argmax(),b[:h//2+40].shape); el=90-(j+.5)/h*180; az=(i+.5)/w*360
        sky=a[:h//2]; ref=np.percentile(sky@[.2126,.7152,.0722],60); a=a/ref; m=np.minimum(1,11.5/np.maximum(a.max(-1),1e-6))[...,None]; a=a*m; e=np.cbrt(a/12).clip(0,1); e=e[:int(h*.56)]; e=cv2.resize(e,(4096,int(4096*.28)),interpolation=cv2.INTER_AREA); Image.fromarray((e*255).round().astype('u1')).save(O+'sky/'+k+'.webp',quality=90,method=5); info[k]=dict(el=round(float(el),2),az=round(float(az),2),ref=float(ref),mean=[round(float(x),3) for x in a[:h//2].mean((0,1))]); print(k,info[k],os.path.getsize(O+'sky/'+k+'.webp')//1024,'KB')
    json.dump(info,open(O+'sky/sky.json','w'))
def T(n,m): p=A+'tex/%s_%s.jpg'%(n,m); return np.asarray(Image.open(p).convert('RGB').resize((1024,1024),Image.LANCZOS)).astype('f4')
# one sheet per surface: rgb = colour with its large-scale tint removed, a second = normal xy + roughness
for n,s in dict(asphalt='asphalt_02',grass='leafy_grass',forest='forrest_ground_01',concrete='concrete_wall_008',dirt='grass_path_2').items():
    d=T(s,'Diffuse'); nn=T(s,'nor_gl'); r=T(s,'Rough')[...,0]; lo=np.stack([cv2.GaussianBlur(np.pad(d[...,c],128,mode='wrap'),(0,0),60)[128:-128,128:-128] for c in range(3)],-1); g=d/np.maximum(lo,1); g=g*(118/ (g.mean((0,1)))/1.0); 
    Image.fromarray(np.clip(g,0,255).astype('u1')).save(O+'tex/%s_c.webp'%n,quality=80); Image.fromarray(np.stack([nn[...,0],nn[...,1],r],-1).clip(0,255).astype('u1')).save(O+'tex/%s_n.webp'%n,quality=84); print(n,'mean',d.mean((0,1)).round(),os.path.getsize(O+'tex/%s_c.webp'%n)//1024,os.path.getsize(O+'tex/%s_n.webp'%n)//1024)
# trees
T_=R+'/assets-src/trailbrake/trees/'; 
for n in('tree','spray'):
    for q in 'cn': Image.open(T_+n+'_'+q+'.png').save(O+'trees/%s_%s.webp'%(n,q),quality=84 if q=='c' else 78,alpha_quality=80 if q=='c' else 20,exact=True); print(n,q,os.path.getsize(O+'trees/%s_%s.webp'%(n,q))//1024)
