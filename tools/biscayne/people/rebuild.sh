#!/bin/bash
# all avatars again, in parts of 13 so that nobody waits long for the processor lock; then the pack
cd "$(dirname "$0")/../../.."; PY=assets-src/biscayne/venv/bin/python
A=($($PY -c "import sys;sys.path.insert(0,'tools/biscayne/people');from roster import *;print(' '.join(sorted(set(HEADS+TOPS))))"))
for ((k=0;k<${#A[@]};k+=10)); do tools/biscayne/heavy.sh cpu $PY tools/biscayne/people/build.py ${A[@]:$k:10} 2>&1 | grep -v KB; done; node tools/biscayne/people/pack.mjs; du -sk public/biscayne/people/t
