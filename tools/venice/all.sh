#!/bin/zsh
# the whole city again: [PLACE=desert] tools/venice/all.sh [samples] [--tex]   (Blender builds and lights it, then it is packed; one at a time; the last line says DONE or FAILED)
setopt nobgnice; cd "$(dirname $0)/../.."; L=${TMPDIR:-/tmp}/${PLACE:-venice}.log; B=assets-src/${PLACE:-venice}/build; K=$B/busy; if ! mkdir $K 2>/dev/null; then echo "FAILED: another build is running (or remove $K)"; exit 1; fi; trap "rmdir $K" EXIT; [ -f $B/light.npz ] && mv $B/light.npz $B/light.old.npz
blender -b -P blender/venice/build.py -- build bake ${1:-48} > $L 2>&1; egrep "^\[.*(built|pages|done)|Error|rror:|  File|s all" $L
if [ -f $B/light.npz ] && assets-src/venice/venv/bin/python -W ignore tools/venice/pack.py ${@:2} && node tools/venice/pack.mjs; then echo DONE; else echo FAILED; exit 1; fi
