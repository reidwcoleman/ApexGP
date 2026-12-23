"""Real scanned leather, suede, cloth and carpet (Poly Haven, CC0) -> public/trailbrake/tex/cloth.webp, five square tiles in a column: red, green = the slope of the surface, blue = lighter or darker than average"""
import os,numpy as np; from PIL import Image
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); D=R+'/assets-src/trailbrake/raw/ph/fab/'; N=512; T=[]
for n,gain in(('brown_leather',1.0),('velour_velvet',1.6),('knitted_fleece',1.3),('dirty_carpet',1.0),('leather_white',5.0)):
    c=np.asarray(Image.open(D+n+'_Diffuse.jpg').convert('RGB').resize((N,N),3),float)/255; l=(c**2.2)@[.2126,.7152,.0722]; import numpy.fft as F
    fx=np.minimum(np.arange(N),N-np.arange(N)); k=np.exp(-(fx[:,None]**2+fx[None]**2)/(2*40.**2)); k/=k.sum(); l=l/np.maximum(np.real(F.ifft2(F.fft2(l)*F.fft2(k))),1e-3)   # even: no blotch that would show the tile
    b=np.clip((l-1)*.8+1,.3,1.7)/2; q=np.asarray(Image.open(D+n+'_nor_gl.jpg').convert('RGB').resize((N,N),3),float)/127.5-1; xy=(q[...,:2]-q[...,:2].mean((0,1)))*gain; T.append(np.dstack([np.clip(xy*.5+.5,0,1),b])); print(n,'slope',xy.std().round(3),'shade',l.std().round(3))
Image.fromarray((np.concatenate(T)*255).round().astype('u1')).save(R+'/public/trailbrake/tex/cloth.webp',quality=90,method=6); print(os.path.getsize(R+'/public/trailbrake/tex/cloth.webp')//1024,'KB')
