import numpy as np, sys
from PIL import Image
def load(p):
    f=open(p,'rb'); 
    while f.readline().strip(): pass
    h=f.readline().split(); H,W=int(h[1]),int(h[3]); d=np.frombuffer(f.read(),np.uint8); out=np.zeros((H,W,4),np.uint8); i=0
    for y in range(H):
        i+=4
        for c in range(4):
            x=0
            while x<W:
                n=int(d[i]); i+=1
                if n>128: out[y,x:x+n-128,c]=d[i]; i+=1; x+=n-128
                else: out[y,x:x+n,c]=d[i:i+n]; i+=n; x+=n
    e=out[...,3].astype(np.float32); return out[...,:3].astype(np.float32)*np.exp2(e-136)[...,None]
if __name__=='__main__':
    a=load(sys.argv[1]); np.save(sys.argv[2],a); print(a.shape,a.max(),a.mean((0,1)))
    l=a.mean(2); y,x=np.unravel_index(l.argmax(),l.shape); print('brightest',y/a.shape[0]*180-90,x/a.shape[1]*360, a[y,x])
    b=a[::4,::4]; Image.fromarray((np.clip(b*1.0/(1+b*.3),0,1)**(1/2.2)*255).astype(np.uint8)).save(sys.argv[2]+'.jpg')
