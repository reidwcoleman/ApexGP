#!/bin/sh
# the ship, her light, and the pictures of it: tools/lastbird/blend/bake.sh WORK [px 4096] [spp 96]
W=$1; node tools/lastbird/dump.mjs $W/level.json
blender -b -P tools/lastbird/blend/ship.py -- $W/level.json $W --px ${2:-4096} --spp ${3:-96} > $W/bake.log 2>&1; grep -E 'PACKED|BAKE|rror' $W/bake.log
blender -b -P tools/lastbird/blend/denoise.py -- $W 2>&1 | grep -E 'DENOISED|rror'; python3 tools/lastbird/blend/light.py $W; rm -f $W/*_d.exr
