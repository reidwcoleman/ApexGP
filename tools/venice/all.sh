#!/bin/zsh
# the whole city again: tools/venice/all.sh [samples]   (Blender builds and lights it, then it is packed)
cd "$(dirname $0)/../.."; L=${TMPDIR:-/tmp}/venice.log; blender -b -P blender/venice/build.py -- build bake ${1:-48} > $L 2>&1; egrep "^\[.*(built|pages|done)|Error|rror:|  File|s all" $L; [ -f assets-src/venice/build/light.npz ] && assets-src/venice/venv/bin/python -W ignore tools/venice/pack.py ${@:2} && node tools/venice/pack.mjs
