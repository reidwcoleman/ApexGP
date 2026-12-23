"""finds the painted edge lines in the 12.5 cm photograph, centres the line between them, and unrolls the road out of the picture"""
from geo import *; from scipy.interpolate import splprep,splev; from scipy.ndimage import map_coordinates,gaussian_filter1d,median_filter; Image.MAX_IMAGE_PIXELS=None
O=np.asarray(Image.open(D+'ortho.png'))
def resamp(P,step=1.):
    Q=np.r_[P,P[:1]]; d=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; n=round(d[-1]/step); s=np.arange(n)*d[-1]/n; return np.c_[np.interp(s,d,Q[:,0]),np.interp(s,d,Q[:,1])]
def smooth(P,k): return np.c_[gaussian_filter1d(P[:,0],k,mode='wrap'),gaussian_filter1d(P[:,1],k,mode='wrap')]
def nrm(P): t=np.roll(P,-1,0)-np.roll(P,1,0); t/=np.hypot(*t.T)[:,None]; return t,np.c_[-t[:,1],t[:,0]]   # right-hand side when driving (x east, z south)
def strip(P,T,src=O,half=768,res=.125,order=1):
    t,n=nrm(P); X=P[:,None,0]+n[:,None,0]*T; Z=P[:,None,1]+n[:,None,1]*T; c=[(Z+half)/res-.5,(X+half)/res-.5]
    return np.stack([map_coordinates(src[...,k],c,order=order,mode='nearest') for k in range(3)],-1) if src.ndim==3 else map_coordinates(src,c,order=order,mode='nearest')
if __name__=='__main__':
    P=np.load(D+'line_raw.npy'); tck,_=splprep(np.r_[P,P[:1]].T,s=0,per=1); P=resamp(np.array(splev(np.linspace(0,1,6000)[:-1],tck)).T); P=smooth(P,4)
    T=np.arange(-11,11,.125)
    for it in range(6):
        P=resamp(P); I=strip(P,T).astype('f4').mean(-1); bg=median_filter(I,(1,17)); w=np.clip(I-bg,0,90)   # thin and bright
        w=gaussian_filter1d(w,9,axis=0,mode='wrap'); L=T<-2.2; R=T>2.2
        def path(M,tt):   # one smooth line down the picture: dynamic programming
            c=-M; n,m=c.shape; D_=c[0].copy(); B=np.zeros((n,m),'i2')
            for i in range(1,n):
                e=np.stack([np.r_[1e9,D_[:-1]]+1.2,D_,np.r_[D_[1:],1e9]+1.2]); k=e.argmin(0); B[i]=k-1; D_=e.min(0)+c[i]
            j=int(D_.argmin()); o=[j]
            for i in range(n-1,0,-1): j=j+B[i,j]; o.append(j)
            return tt[np.array(o[::-1])]
        l=path(np.r_[w,w[:200]][:,L],T[L])[:len(P)]; r=path(np.r_[w,w[:200]][:,R],T[R])[:len(P)]; l,r=[gaussian_filter1d(median_filter(q,31,mode='wrap'),6,mode='wrap') for q in(l,r)]
        m=(l+r)/2; print(it,len(P),'width',np.percentile(r-l,[0,5,50,95,100]).round(1),'shift',abs(m).mean().round(3),abs(m).max().round(2)); 
        if it<5: P=smooth(P+nrm(P)[1]*m[:,None],3)
    np.save(D+'line.npy',np.c_[P,l,r]); T=np.arange(-32,32,.25); S=strip(P,T).clip(0,255).astype('u1').transpose(1,0,2); S=np.repeat(np.repeat(S,1,0),1,1)
    # rows of 300 m, 0.25 m a pixel across, 1 m -> 6 px along
    from PIL import ImageDraw
    for a in range(0,len(P),300):
        c=Image.fromarray(S[:,a:a+300]).resize((1800,768)); d=ImageDraw.Draw(c)
        for i in range(0,300,20): d.line([(i*6,0),(i*6,6)],fill=(255,255,0)); d.text((i*6+2,0),str(a+i),fill=(255,255,0))
        for t in range(-30,31,5): d.text((0,(t+32)*12-5),str(t),fill=(0,255,255)); d.line([(0,(t+32)*12),(10,(t+32)*12)],fill=(0,255,255))
        d.line([(i*6,(l[a+i]+32)*12) for i in range(min(300,len(P)-a))],fill=(255,0,0)); d.line([(i*6,(r[a+i]+32)*12) for i in range(min(300,len(P)-a))],fill=(255,0,0)); c.save('/tmp/st_%d.jpg'%(a//300))
