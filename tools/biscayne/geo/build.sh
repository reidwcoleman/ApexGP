#!/bin/bash
# All of the map, in order (about 8 minutes):  tools/biscayne/geo/build.sh [first step]        (fetch.py and fetch_keys.py get the photographs, once)
export PYTHONHASHSEED=0; cd "$(dirname "$0")/../../.."; P=assets-src/biscayne/venv/bin/python; on=${1:+0}; on=${on:-1}
for s in photo keys roads lanes:plan regions plan mesh rail heal quay lanes marks buildings things extra squeeze check draw; do
  [ "$s" = "$1" ] && on=1; [ $on = 1 ] || continue
  a=${s#*:}; [ "$a" = "$s" ] && a=; echo "== $s"; tools/biscayne/heavy.sh cpu $P tools/biscayne/geo/${s%%:*}.py $a < /dev/null || exit 1
done
