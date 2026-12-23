"""film.mjs frames -> one sheet a move, a row or two each: python3 tools/hardcount/filmstrip.py dir out.jpg [columns] [width]"""
import sys,glob,json,os; from PIL import Image,ImageDraw
d,o=sys.argv[1:3]; c=int(sys.argv[3]) if len(sys.argv)>3 else 8; w=int(sys.argv[4]) if len(sys.argv)>4 else 230; R=[]
for j in sorted(glob.glob(d+'/*.json'),key=os.path.getmtime):
    m=os.path.basename(j)[:-5]; q=json.load(open(j)); I=[Image.open(f'{d}/{m}_{i:02d}.png').convert('RGB').resize((w,w)) for i in range(q['n'])]
    for k,i in enumerate(I): x=ImageDraw.Draw(i); x.rectangle((0,0,86,14),fill=0); x.text((3,2),f"{m} {(k+1)*q['len']/q['n']:.2f}s",fill=(255,230,0))
    for k in range(0,len(I),c): R.append(I[k:k+c])
S=Image.new('RGB',(c*w,len(R)*w))
for y,r in enumerate(R):
    for x,i in enumerate(r): S.paste(i,(x*w,y*w))
S.save(o,quality=88); print(o,S.size)
