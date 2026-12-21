#!/bin/zsh
# all of Kickplate's models, made again in Blender (about four minutes). From the repo's root: tools/kickplate/blend/build.sh [arms|lite|props]
set -e
T=$(mktemp -d); node tools/kickplate/blend/boxes.mjs > $T/boxes.json
bl() { local f=$1; shift; blender -b --python-exit-code 3 -P tools/kickplate/blend/$f -- "$@" 2>&1 | grep -E "PACKED|rror|HOLE|LOST|line" | sort | uniq -c; }
[[ -z $1 || $1 = arms ]] && bl arms.py &
[[ -z $1 || $1 = lite ]] && bl arms.py --lite &
[[ -z $1 || $1 = props ]] && bl props.py $T/boxes.json &
wait
