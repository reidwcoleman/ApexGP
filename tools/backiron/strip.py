"""film.mjs frames, one row a move: python strip.py dir out.jpg [width]"""
import sys,glob,os; from PIL import Image,ImageDraw; d,o=sys.argv[1:3]; w=int(sys.argv[3]) if len(sys.argv)>3 else 160; M=sorted({os.path.basename(f).rsplit('_',1)[0] for f in glob.glob(d+'/*_[0-9][0-9].png')}); n=max(len(glob.glob(f'{d}/{m}_*.png')) for m in M); h=int(w*340/300); S=Image.new('RGB',(w*n,h*len(M)))
for j,m in enumerate(M):
    for i,f in enumerate(sorted(glob.glob(f'{d}/{m}_*.png'))): S.paste(Image.open(f).convert('RGB').resize((w,h)),(i*w,j*h))
    ImageDraw.Draw(S).text((4,j*h+3),m,fill=(255,230,0))
S.save(o,quality=88)
