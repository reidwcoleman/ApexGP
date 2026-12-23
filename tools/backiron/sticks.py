"""Raw captures as stick figures, a row each, seen from the side of the way he goes: python3 tools/backiron/sticks.py out.png 124_06[:lo-hi] ..."""
import sys,numpy as np; R=__file__.rsplit('/tools/',1)[0]; sys.path.insert(0,R+'/tools/hardcount'); from bvh import *; from PIL import Image,ImageDraw
from concurrent.futures import ThreadPoolExecutor
BONES=[(0,1),(1,2),(2,3),(3,4),(4,5),(3,7),(7,8),(8,9),(3,12),(12,13),(13,14),(0,16),(16,17),(17,18),(18,19),(0,20),(20,21),(21,22),(22,23)]; n=22; w,h=86,118; out=sys.argv[1]; A=sys.argv[2:]; S=Image.new('RGB',(w*n+70,h*len(A)),(14,16,20)); D=ImageDraw.Draw(S)
for j,a in enumerate(A):
    nm,_,r=a.partition(':'); hp,g=clip(nm); lo,_,hi=r.partition('-'); lo=int(lo or 0); hi=min(int(hi or 9999),len(hp)-1); p=fk(hp,g); d=hp[hi]-hp[lo]; ang=np.arctan2(d[0],d[2]) if np.hypot(d[0],d[2])>.8 else facing(g)[(lo+hi)//2]; sx=np.array([np.sin(ang),0,np.cos(ang)]); fl=np.percentile(p[lo:hi,[19,23],1].min(1),20)
    D.text((3,j*h+4),nm,fill=(255,220,80)); D.text((3,j*h+18),f'{len(hp)} fr',fill=(150,150,150))
    for i in range(n):
        f=round(lo+(hi-lo)*i/(n-1)); q=p[f]; X=((q-hp[f])@sx)*46+70+w*(i+.5); Y=j*h+h-8-(q[:,1]-fl)*46; D.line((70+w*i,j*h+h-8,70+w*i+w-6,j*h+h-8),fill=(60,60,66))
        for a_,b_ in BONES: D.line((X[a_],Y[a_],X[b_],Y[b_]),fill=(255,120,90) if b_ in(12,13,14,20,21,22,23) else (110,180,255) if b_ in(7,8,9,16,17,18,19) else (230,230,230),width=2)
        D.ellipse((X[5]-4,Y[5]-10,X[5]+4,Y[5]-1),outline=(230,230,230)); D.text((70+w*i+2,j*h+2),str(f),fill=(120,120,130))
S.save(out)
