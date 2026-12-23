"""Frames of a film as one labelled sheet, for studying movement: python3 tools/hardcount/strip.py film.mp4 out.jpg from to frames [columns] [width] [x,y,w,h crop in 0..1]"""
import sys,subprocess,io; from PIL import Image,ImageDraw
f,o,a,b,n=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]),int(sys.argv[5]); c=int(sys.argv[6]) if len(sys.argv)>6 else 6; w=int(sys.argv[7]) if len(sys.argv)>7 else 320; cr=[float(x) for x in sys.argv[8].split(',')] if len(sys.argv)>8 else None
raw=subprocess.run(['ffmpeg','-v','error','-ss',str(a),'-i',f,'-t',str(b-a+.2),'-vf',f'fps={(n)/(b-a)}','-frames:v',str(n),'-f','image2pipe','-c:v','mjpeg','-q:v','3','-'],capture_output=True).stdout; P=[b'\xff\xd8'+x for x in raw.split(b'\xff\xd8')[1:]]; I=[]
for p in P:
    try: I.append(Image.open(io.BytesIO(p)).convert('RGB'))
    except Exception: pass
if cr: I=[i.crop((int(cr[0]*i.width),int(cr[1]*i.height),int((cr[0]+cr[2])*i.width),int((cr[1]+cr[3])*i.height))) for i in I]
h=round(I[0].height*w/I[0].width); S=Image.new('RGB',(c*w,-(-len(I)//c)*h))
for k,i in enumerate(I): i=i.resize((w,h),Image.LANCZOS); d=ImageDraw.Draw(i); d.rectangle((0,0,58,14),fill=(0,0,0)); d.text((3,2),f'{a+k*(b-a)/n:.2f}s',fill=(255,230,0)); S.paste(i,((k%c)*w,(k//c)*h))
S.save(o,quality=88); print(o,S.size,len(I))
