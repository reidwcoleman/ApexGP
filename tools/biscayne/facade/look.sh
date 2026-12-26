#!/bin/bash
# a camera may also be a building: "'shopfront',3"  (see look() in sys/buildings.ts)
# Pictures of the buildings on a plain ground:  look.sh <name> <hour> "x,y,z,lx,ly,lz,fov" [...more cameras]   (ONLY=ground,buildings to use the real ground)
cd "$(dirname "$0")/../../.."; n=$1; h=$2; shift 2; G='(()=>{const T=BB.THREE,m=new T.MeshStandardNodeMaterial({color:0x6b6a66,roughness:.9}),p=new T.Mesh(new T.PlaneGeometry(9000,6000).rotateX(-Math.PI/2),m);p.position.y=1.22;p.receiveShadow=true;if(!BB.ctx.sys.ground&&!BB.ctx.sys._geo)BB.ctx.scene.add(p);return 1})()'
S="[[\"$G\",50]"; for c in "$@"; do case "$c" in [a-zA-Z\']*) c="...BB.ctx.sys.buildings.look($c)";; esac; S="$S,[\"BB.cam($c),BB.ctx.sys.buildings.settled(20000).then(t=>1)\",${WAIT:-900}]"; done; S="$S,[\"BB.stats()\",10]${BENCH:+,[\"BB.bench(30)\",10]}]"
MAX=${MAX:-200} KEEP=1 COLS=${COLS:-2} tools/biscayne/heavy.sh gpu node tools/biscayne/view.mjs "only=${ONLY:-buildings}&hour=$h&at=${AT:-0,0}&blocks=0${Q:+&$Q}" shots/bld_$n.jpg "$S"
