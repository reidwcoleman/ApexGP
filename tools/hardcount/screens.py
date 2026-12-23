"""One sheet of what screens.mjs took: python3 tools/hardcount/screens.py dir desk|phone out.jpg [columns] [width]"""
import sys,glob,os; from PIL import Image,ImageDraw
d,k,o=sys.argv[1:4]; c=int(sys.argv[4]) if len(sys.argv)>4 else 3; w=int(sys.argv[5]) if len(sys.argv)>5 else 640; F=sorted(glob.glob(f'{d}/{k}_*.png')); I=[Image.open(f).convert('RGB') for f in F]; h=round(I[0].height*w/I[0].width); S=Image.new('RGB',(c*(w+8),-(-len(I)//c)*(h+8)),(120,120,120))
for i,(f,a) in enumerate(zip(F,I)): a=a.resize((w,h),Image.LANCZOS); x=ImageDraw.Draw(a); t=os.path.basename(f)[len(k)+1:-4]; x.rectangle((w-9*len(t)-6,0,w,15),fill=0); x.text((w-9*len(t),2),t,fill=(255,230,0)); S.paste(a,((i%c)*(w+8),(i//c)*(h+8)))
S.save(o,quality=90); print(o,S.size,len(I))
