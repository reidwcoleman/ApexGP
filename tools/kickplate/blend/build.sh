#!/bin/zsh
# Kickplate's models and light, made again in Blender. From the repo's root:
#   tools/kickplate/blend/build.sh arms|lite|gear                     the guns, hands and gear
#   tools/kickplate/blend/build.sh props|bake|all tannery|lodge    what stands in and round a building; its light; both
set -e
T=${TMPDIR:-/tmp}/kp_$2; H=tools/kickplate/blend
bl() { local f=$1; shift; blender -b --python-exit-code 3 -P $H/$f -- "$@" 2>&1 | grep -E "PACKED|rror|HOLE|BAKE|line [0-9]" || true; }
case $1 in
  arms) bl arms.py ;;
  lite) bl arms.py --lite ;;
  gear) bl gear.py ;;
  props|bake|all)
    node $H/plan.mjs $2 $T
    [[ $1 != bake ]] && { bl props.py $T/plan.json; bl props.py $T/plan.json --lite; }
    [[ $1 != props ]] && { bl bake.py $T ${3:-256}; python3 -c "
import numpy as np, os; from PIL import Image
Image.fromarray(np.load('$T/light8.npy')).save('public/kickplate/light_$2.webp', quality=88, method=6); print('light_$2.webp', os.path.getsize('public/kickplate/light_$2.webp') // 1024, 'KB', '| glow', os.path.getsize('public/kickplate/glow_$2.binz') // 1024, 'KB')"; }
    ;;
esac
