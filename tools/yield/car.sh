#!/bin/sh
# tools/yield/car.sh sedan [look] [fast] [view=f,r,s]
cd "$(dirname "$0")/../.." && /opt/homebrew/bin/blender -b --factory-startup --python-exit-code 3 --python tools/yield/blender/build.py -- "$@" 2>&1 | grep -v "^Fra\|Saved\|^$\|Time:\|Blender"
