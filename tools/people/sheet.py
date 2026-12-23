"""eight close-ups on one sheet: python sheet.py dir"""
import sys,os; from PIL import Image; d=sys.argv[1]; F=[f'{d}/f{i}.png' for i in range(8) if os.path.exists(f'{d}/f{i}.png')]; c=Image.new('RGB',(1920,960)); [c.paste(Image.open(f).convert('RGB').resize((640,480)).crop((80,0,560,480)),(480*(i%4),480*(i//4))) for i,f in enumerate(F)]; c.save(d+'/sheet.png')
