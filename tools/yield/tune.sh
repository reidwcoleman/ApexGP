#!/bin/sh
# try strengths side by side: tools/yield/tune.sh 'rail=7e3' 'rail=5e3,core=4e3' ...   (each in its own process)
cd "$(dirname "$0")/../.."; T=${TESTS:-wall30,wall56,wall100}; for s in "$@"; do ( YIELD="$s" node --no-warnings tools/yield/lab.mjs ${CAR:-sedan} $T > /tmp/yt_$(echo $s | tr '=,' '__').txt ) & done; wait
for s in "$@"; do echo "== $s"; sort /tmp/yt_$(echo $s | tr '=,' '__').txt | cut -c1-${W:-330}; done
