"""the drawings each car is measured from: where every view sits and its scale. Frame: x right, y up, z back, metres, z=0 half way between the axles. python sheets.py car view [z0 z1 v0 v1] -> /tmp/g_car_view.png with a grid"""
import sys,os
from PIL import Image,ImageDraw,ImageFont
BP=os.path.expanduser('~/ApexGP-trailbrake/assets-src/trailbrake/refs/bp/')
# view: (file, px of h=0, px of v=0, px per metre across, px per metre up). side: h=z v=y; top: h=z v=x; front/rear: h=x v=y
S={'rs':dict(side=('rs.png',980,295,219.3,221),top=('rs.png',980,531,219.3,226),front=('rs.png',234,295,231,222),rear=('rs.png',234,648,231,222)),
 '930':dict(side=('930b.png',358.5,229,165.2,165.2),top=('930b.png',358.5,415,165.2,170),front=('930b.png',942,231,163,163),rear=('930b.png',949,487,163,163)),
 'elise':dict(side=('elise_b.jpg',1761,577,394,394),top=('elise_b.jpg',1761,1019,394,394),front=('elise_b.jpg',497,577,394,394),rear=('elise_b.jpg',497,1268,394,394)),
 'delta':dict(side=('delta_c.jpg',1339,504,292,292),top=('delta_c.jpg',1339,951,292,284),front=('delta_c.jpg',389,504,300,292),rear=('delta_c.jpg',389,1154,300,292))}
def view(car,v): f,a,b,sx,sy=S[car][v]; return Image.open(BP+f).convert('RGB'),a,b,sx,sy
def grid(car,v,h0,h1,v0,v1,W=1500,marks=(),step=.1):
    im,a,b,sx,sy=view(car,v); s=1 if v!='top' else 1; box=(a+h0*sx,b-v1*sy,a+h1*sx,b-v0*sy); k=W/(box[2]-box[0]); H=int((box[3]-box[1])*k); c=im.crop([int(round(q)) for q in box]).resize((W,H),Image.LANCZOS); d=ImageDraw.Draw(c); f=ImageFont.load_default(15)
    n=round(h0/step); 
    while n*step<=h1+1e-6: x=(n*step-h0)*sx*k; d.line((x,0,x,H),fill=(255,120,120) if n%5 else (230,0,0),width=1); d.text((x+2,1),f'{n*step:.1f}',fill=(200,0,0),font=f); n+=1
    n=round(v0/step)
    while n*step<=v1+1e-6: y=(v1-n*step)*sy*k; d.line((0,y,W,y),fill=(120,160,255) if n%5 else (0,60,230),width=1); d.text((2,y+1),f'{n*step:.1f}',fill=(0,0,200),font=f); n+=1
    for L in marks: d.line([((q[0]-h0)*sx*k,(v1-q[1])*sy*k) for q in L],fill=(0,170,0),width=2)
    return c
if __name__=='__main__':
    car,v=sys.argv[1:3]; q=[float(x) for x in sys.argv[3:7]]; grid(car,v,*q).save(f'/tmp/g_{car}_{v}{sys.argv[7] if len(sys.argv)>7 else ""}.png')
