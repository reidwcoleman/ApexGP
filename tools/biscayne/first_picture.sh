#!/bin/bash
# The still picture of the loading screen: the first moment of the title's flight, photographed in the game itself.  tools/biscayne/first_picture.sh   (again after any change of the first shot in play/title_paths.ts or of the city's look)
cd "$(dirname "$0")/../.."; KEEP=1 SIZE=1920x1080 MAX=100 tools/biscayne/heavy.sh gpu node tools/biscayne/view.mjs "hour=17.15&cloud=0.2" shots/first.jpg '[["document.getElementById(\"ui\").style.opacity=\"0\";BB.ctx.sys.player.title.length=1;1",6000],["(()=>{const T=BB.ctx.sys.player.title,f=T.camera.bind(T);T.camera=()=>{T.t=0;f(1e-4);};})();1",5000]]' && python3 -c "
from PIL import Image
m=Image.open('shots/first.jpg.1.jpg').resize((1600,900),Image.LANCZOS); m.save('public/biscayne/ui/first.webp',quality=74,method=6)" && ls -l public/biscayne/ui/first.webp
