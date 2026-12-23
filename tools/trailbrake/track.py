"""builds the circuit's data for the game from geo/: road, ground, colours, trees. writes public/trailbrake/track"""
from unroll import *; from trace import *; import json,gzip,cv2
from scipy.ndimage import gaussian_filter,maximum_filter,binary_dilation,binary_opening,uniform_filter,zoom
OUT=R+'/public/trailbrake/track/'; os.makedirs(OUT,exist_ok=True)
A=np.load(D+'line0.npy'); P0=A[:,:2]; l,r=A[:,2].copy(),A[:,3].copy(); n0=len(P0); s=np.arange(n0)
k=(s>=470)&(s<=600); l[k]=np.interp(s[k],*zip(*LEFT_LINE)); l,r=[gaussian_filter1d(q,5,mode='wrap') for q in(l,r)]
_,N0=nrm(P0)
def old(a,t): a=np.asarray(a,float)%n0; t=np.asarray(t,float); return np.c_[np.interp(a,np.arange(n0+1),np.r_[P0[:,0],P0[0,0]])+t*np.interp(a,np.arange(n0+1),np.r_[N0[:,0],N0[0,0]]),np.interp(a,np.arange(n0+1),np.r_[P0[:,1],P0[0,1]])+t*np.interp(a,np.arange(n0+1),np.r_[N0[:,1],N0[0,1]])]
# new middle line, starting at the start line (old 357)
C=P0+N0*((l+r)/2)[:,None]; C=smooth(C,5); C=np.roll(C,-357,0); C=resamp(C); C=smooth(C,2); n=len(C); T_,N_=nrm(C)
from scipy.spatial import cKDTree
def side(Q):   # where along the new line a point is, and how far right
    i=cKDTree(C).query(Q)[1]; d=Q-C[i]; return i,(d*N_[i]).sum(1)
def width(e):
    i,t=side(P0+N0*e[:,None]); o=np.argsort(i); return gaussian_filter1d(np.interp(np.arange(n),i[o],t[o],period=n),4,mode='wrap')
WL,WR=-width(l),width(r); print('length',n,'widths',np.percentile(WL+WR,[0,50,100]).round(1))
# heights
dem=np.load(D+'dem1.npy').astype('f8'); base=float(dem[1024,1024]); base=round(base); dem-=base
samp=lambda M,x,z,o=1:map_coordinates(M,[np.asarray(z)+1023.5,np.asarray(x)+1023.5],order=o,mode='nearest')
LT=np.arange(-14,14.1,1.); G=dem_road=samp(dem,C[:,None,0]+N_[:,None,0]*LT,C[:,None,1]+N_[:,None,1]*LT,3)
b0,b1=[int(side(old([q],[0]))[0][0]) for q in BRIDGE]; print('bridge',b0,b1,'dem along',G[b0-8:b1+9:2,14].round(1))
G=gaussian_filter(G,(5,1.6),mode=('wrap','nearest')); mid=gaussian_filter1d(G,3,axis=0,mode='wrap'); G=mid
print('climb',np.ptp(G[:,14]).round(1),'steepest',np.abs(np.gradient(G[:,14])).max().round(3),'cross fall',np.percentile((G[:,18]-G[:,10])/8*100,[0,10,50,90,100]).round(1))
# ground follows the road beside it
yy,xx=np.mgrid[0:2048,0:2048]; X=xx-1023.5; Z=yy-1023.5; pts=np.c_[X.ravel(),Z.ravel()]; near=np.zeros(2048*2048,bool); near[np.flatnonzero(cKDTree(C).query(pts,distance_upper_bound=26)[0]<25)]=1
i,t=side(pts[near]); d=(pts[near]-C[i]); a=(d*T_[i]).sum(1); lim=np.where(t<0,WL[i],WR[i]); ee=np.abs(t)-lim
gr=map_coordinates(np.r_[G,G[:1]],[(i+a)%n,np.clip(t,-14,14)+14],order=1); w=np.clip(1-(np.abs(t)-11)/3,0,1); g=dem.ravel().copy(); g[near]=g[near]*(1-w)+w*gr; dem2=g.reshape(2048,2048)
q=np.round((dem2+60)*100).clip(0,65535).astype('<u2')   # 1 cm steps
def pack(a,f): d=np.diff(a.astype('i4'),axis=1,prepend=0).astype('<i2').tobytes(); b=np.frombuffer(d,'u1').reshape(-1,2).T.tobytes(); open(OUT+f,'wb').write(gzip.compress(b,9)); print(f,os.path.getsize(OUT+f)//1024,'KB')
c=q[324:1724,324:1724]; pack(c,'near.gz'); d8=np.load(D+'dem8.npy')-base; ca=np.load(D+'dsm8.npy')*.3048-base-d8; dn=lambda a:a.reshape(1024,2,1024,2).mean((1,3)); pack(np.round((dn(d8)+200)*6).clip(0,65535).astype('<u2'),'far.gz'); ca8=np.clip(ca,0,40); pack(np.round(dn(ca8)*1).astype('<u2'),'canopy.gz')
# masks: paved, water, building; colour
na=np.load(D+'naip.npy',mmap_mode='r'); rgb=np.asarray(na[...,:3]).astype('f4'); nir=np.asarray(na[...,3]).astype('f4'); nd=(nir-rgb[...,0])/(nir+rgb[...,0]+1); can=np.load(D+'can.npy'); can4=cv2.resize(can,(8192,8192),interpolation=cv2.INTER_LINEAR)
sat=rgb.max(-1)-rgb.min(-1); paved=((nd<.12)&(can4<2.0)&(rgb.mean(-1)>95)).astype('f4'); water=((nd<.0)&(rgb.mean(-1)<92)&(can4<1.5)).astype('f4'); print('ndvi pct',np.percentile(nd[::16,::16],[2,10,50,90]).round(2),'paved %.3f water %.4f'%(paved.mean(),water.mean()))
np.savez(D+'mask.npz',paved=cv2.resize(paved,(4096,4096),interpolation=cv2.INTER_AREA),water=cv2.resize(water,(4096,4096),interpolation=cv2.INTER_AREA))
Image.fromarray(np.stack([cv2.resize(m,(2048,2048),interpolation=cv2.INTER_AREA)*255 for m in(paved,(can4>2).astype('f4'),water)],-1).astype('u1')).save('/tmp/mask.jpg')
# road picture: 12.5 cm along and across, +-10 m, with the cars and shadows filled in from the road around them
RT=np.arange(-8,8,.125)+.0625; f=np.arange(0,n,.125); tc=lambda V:np.c_[np.interp(f,np.arange(n+1),np.r_[V[:,0],V[0,0]]),np.interp(f,np.arange(n+1),np.r_[V[:,1],V[0,1]])]
Cf,Nf=tc(C),tc(N_); X=Cf[:,None,0]+Nf[:,None,0]*RT; Zz=Cf[:,None,1]+Nf[:,None,1]*RT; g=O.astype('f4').mean(-1); road=map_coordinates(g,[(Zz+768)*8-.5,(X+768)*8-.5],order=1,mode='nearest').T
M=np.zeros_like(road,'u1')
for s0,s1,t0,t1 in CARS:
    i0=int(side(old([s0],[0]))[0][0])-1; i1=int(side(old([s1],[0]))[0][0])+1; h=((l+r)/2)[int(s0)]; j=int((t0-h+8)*8),int((t1-h+8)*8); M[max(0,j[0]):max(1,j[1]),max(0,i0*8):i1*8]=1
wl,wr=[np.interp(f,np.arange(n),q) for q in(WL,WR)]; inside=(RT[:,None]>-wl-.0)&(RT[:,None]<wr+.0); core=(RT[:,None]>-wl+.35)&(RT[:,None]<wr-.35)
v=np.where(core&(M==0),road,np.nan); med=np.nanmedian(v); k_=lambda z,s:gaussian_filter(np.nan_to_num(z),s)/np.maximum(gaussian_filter((~np.isnan(z)).astype('f4'),s),1e-3)
low=k_(v,(6,220)); fill=k_(v,(3,40)); road2=np.where(np.isnan(v),fill,v)/np.maximum(low,20); rng=np.random.default_rng(1)
# where something was cut out, borrow road from 40 m further on
bad=(M==1)&core; sh=np.roll(road2,-8*45,1); road2=np.where(gaussian_filter(bad.astype('f4'),4)>.02,sh,road2); road2=np.where(core,road2,1.)
im=np.clip((road2-1)*300+128,0,255).astype('u1'); L8=im.shape[1]//8*8; rows=np.concatenate(np.split(cv2.resize(im,(16384,128),interpolation=cv2.INTER_AREA),8,1),0); Image.fromarray(rows).save(OUT+'road.webp',quality=82); print('road picture',rows.shape,os.path.getsize(OUT+'road.webp')//1024,'KB'); Image.fromarray(rows).save('/tmp/road.png')
rails=[]
for kd,Q in RAILS:
    a,t=zip(*Q); a=np.array(a,float); m=np.arange(a[0],a[-1]+.01,2.) if a[-1]-a[0]>4 else a; W=old(m,np.interp(m,a,t)); W=resamp_open(W) if 0 else W; rails.append(dict(k=kd,p=W.round(2).ravel().tolist()))
def ns(a,t): i,tt=side(old([a],[t])); return int(i[0])
kerbs=[dict(side=q[0],a=ns(q[1],q[0]*5),b=ns(q[2],q[0]*5),w=q[3],kind=q[4]) for q in KERBS]; print(kerbs[:3])
np.savez(D+'track.npz',C=C,N=N_,T=T_,WL=WL,WR=WR,G=G,dem=dem2)
json.dump(dict(n=n,base=base,x=C[:,0].round(3).tolist(),z=C[:,1].round(3).tolist(),wl=WL.round(2).tolist(),wr=WR.round(2).tolist(),h=np.round(G*1000).astype(int).ravel().tolist(),kerbs=kerbs,rails=rails,bridge=[b0,b1],foot=[ns(FOOT[0],0),ns(FOOT[1],0)],pit=[ns(187,17),ns(440,17)]),open(OUT+'track.json','w'),separators=(',',':')); print('track.json',os.path.getsize(OUT+'track.json')//1024,'KB')
