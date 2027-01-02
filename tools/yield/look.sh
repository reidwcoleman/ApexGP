#!/bin/sh
# several views of a car in one picture: tools/yield/look.sh sedan f,r,s,b [hide=hood]
D="$(cd "$(dirname "$0")" && pwd)"; id=$1; v=$2; shift 2; "$D/car.sh" $id fast look view=$v "$@" | grep -v "  q = \|  me = \|  wd = "
cd "$D/../../assets-src/yield/look" && python3 -c "
import sys; from PIL import Image
ims=[Image.open(f'{sys.argv[1]}_{v}.png').convert('RGB') for v in sys.argv[2].split(',')]; w,h=ims[0].size; n=2 if len(ims)>1 else 1; o=Image.new('RGB',(w*n,h*((len(ims)+n-1)//n))); [o.paste(m,((i%n)*w,(i//n)*h)) for i,m in enumerate(ims)]; o.save(sys.argv[1]+'_sheet.jpg',quality=88)" $id $v
