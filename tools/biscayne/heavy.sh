#!/bin/bash
# One heavy job of each sort at a time on this 16 GB Mac:  heavy.sh gpu <cmd...>   heavy.sh blender <cmd...>   heavy.sh cpu <cmd...>
k=$1; shift; d=/tmp/biscayne-$k.lock; t0=$SECONDS
while ! mkdir $d 2>/dev/null; do p=$(cat $d/pid 2>/dev/null); if [ -n "$p" ] && ! kill -0 $p 2>/dev/null; then rm -rf $d; continue; fi; sleep 0.5; [ $((SECONDS-t0)) -gt 540 ] && { echo "heavy.sh: waited 9 min for $k (held by pid $p: $(cat $d/what 2>/dev/null))"; exit 75; }; done
echo $$ > $d/pid; echo "$*" | cut -c1-200 > $d/what; trap "rm -rf $d" EXIT; "$@"
