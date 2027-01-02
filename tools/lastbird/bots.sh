#!/bin/zsh
# five players at once, from a beginner to a very good one: tools/lastbird/bots.sh [runs 3] [extra, such as --from 9 or --siege]
D=$(mktemp -d); for a in "0.35 --hard 0" "0.55 --hard 1" "0.7 --hard 1" "0.8 --hard 2" "0.95 --hard 3"; do perl -e 'alarm 100; exec @ARGV' node ${0:h}/bot.mjs ${1:-3} ${=a} ${@:2} > "$D/$a" 2>&1 & done; wait; cat $D/*; rm -r $D
