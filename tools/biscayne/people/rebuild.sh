#!/bin/bash
# all garments, heads and hair again (four at a time, about ten minutes), then the pack. (After new raw heads: rm assets-src/biscayne/people/{skull,neck}.npz and raw/map_*.npz) Takes the same processor lock as heavy.sh, but looks for it more often: a queue of short jobs from one builder never lets go for half a second
cd "$(dirname "$0")/../../.."; PY=assets-src/biscayne/venv/bin/python; d=/tmp/biscayne-cpu.lock
while ! mkdir $d 2>/dev/null; do sleep .03; done; echo $$ > $d/pid; echo "people/rebuild.sh $*" > $d/what; trap "rm -rf $d" EXIT
$PY tools/biscayne/people/build.py "$@" && $PY tools/biscayne/people/open.py && $PY tools/biscayne/people/faces.py && $PY tools/biscayne/people/hair.py && $PY tools/biscayne/people/extras.py | tail -1 && node tools/biscayne/people/pack.mjs; du -sk public/biscayne/people/t
