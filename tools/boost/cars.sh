#!/bin/zsh
# Builds Boostball's cars, one Blender a car, and packs them:  tools/boost/cars.sh [hi|low|both] [cars...]
cd "${0:A:h}/../.."
what=${1:-both}; shift
(( $# )) || set -- w 0 1 2 3 4 5
one() { BB_LOW=$1 BB_PART=$2 blender -b --python blender/boostcars.py 2>&1 | grep -E "^CAR|^  |Error|rror:" }
for low in "" 1; do
  [[ $what == hi && -n $low ]] && continue; [[ $what == low && -z $low ]] && continue
  for k in $@; do one "$low" $k & done; wait
done
[[ $what != low ]] && node tools/boost/pack.mjs cars
[[ $what != hi ]] && node tools/boost/pack.mjs cars_low
