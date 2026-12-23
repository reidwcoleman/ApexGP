"""Stick-figure sheets of captures: python3 sheet.py out.png name[:from-to] ... (eight moments each, seen from the side and three-quarters)"""
import sys,numpy as np; from PIL import Image,ImageDraw; sys.path.insert(0,__file__.rsplit('/',1)[0]); from bvh import *
rows=[];W=150;H=170
for a in sys.argv[2:]:
    n,_,r=a.partition(':'); hp,g=clip(n); hp=ground(hp,g); p=fk(hp,g); T=len(p); lo,hi=(map(int,r.split('-')) if r else (0,T-1)); im=Image.new('RGB',(W*10+130,H),(245,245,242)); d=ImageDraw.Draw(im)
    v=np.linalg.norm(np.diff(hp[:,[0,2]],axis=0),axis=1)*30; d.text((4,4),f'{n}\n{T} fr {T/30:.1f}s\nvmax {np.percentile(v,95):.1f}\nvmean {v.mean():.1f}',fill=0)
    for k,f in enumerate(np.linspace(lo,min(hi,T-1),10).astype(int)):
        q=p[f]-p[f,0]*[1,0,1]; fy=facing(g[f:f+1])[0]-.9; c,s=np.cos(fy),np.sin(fy); X=130+W*k+W/2+(q[:,0]*c-q[:,2]*s)*78; Y=H-14-q[:,1]*78; d.text((130+W*k+3,3),f'{f} v{v[min(f,T-2)]:.1f}',fill=(120,120,120)); d.line([(130+W*k,H-14),(130+W*k+W-6,H-14)],fill=(200,200,195))
        for i in range(1,N):
            col=(210,60,40) if J[i][0].endswith('L') else (40,80,200) if J[i][0].endswith('R') else (30,30,30); j=PAR[i]; d.line([(X[j],Y[j]),(X[i],Y[i])],fill=col,width=4)
        d.ellipse([X[5]-7,Y[5]-16,X[5]+7,Y[5]],outline=(30,30,30),width=2)
    rows.append(im)
o=Image.new('RGB',(rows[0].width,H*len(rows)));[o.paste(r,(0,i*H)) for i,r in enumerate(rows)];o.save(sys.argv[1])
