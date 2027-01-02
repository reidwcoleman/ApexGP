#!/bin/bash
# One heavy job of each sort at a time on this 16 GB Mac:  heavy.sh gpu <cmd...>   heavy.sh blender <cmd...>   heavy.sh cpu <cmd...>   First come, first served.
k=$1; shift; case " $HEAVY_HELD " in *" $k "*) exec "$@";; esac  # (a script that takes the lock itself, started with the lock held: just run it)
d=/tmp/biscayne-$k.lock; q=/tmp/biscayne-$k.queue; mkdir -p $q; me=$(date +%s)-$$; : > $q/$me; trap "rm -f $q/$me" EXIT; t0=$SECONDS
first() { for f in $(ls $q | sort -t- -k1,1n -k2,2n); do if kill -0 ${f##*-} 2>/dev/null; then [ "$f" = "$me" ]; return; else rm -f $q/$f; fi; done; return 0; }
while ! { first && mkdir $d 2>/dev/null; }; do p=$(cat $d/pid 2>/dev/null); if [ -n "$p" ] && ! kill -0 $p 2>/dev/null; then rm -rf $d; continue; fi; sleep 0.4; [ $((SECONDS-t0)) -gt 560 ] && { echo "heavy.sh: waited 9 min for $k (held by pid $p: $(cat $d/what 2>/dev/null))"; exit 75; }; done
rm -f $q/$me; echo $$ > $d/pid; echo "$*" | cut -c1-200 > $d/what; trap "rm -rf $d" EXIT; HEAVY_HELD="$HEAVY_HELD $k" "$@"
