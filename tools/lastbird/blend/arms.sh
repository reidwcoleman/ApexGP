#!/bin/sh
# All the arms, a few at a time side by side, then put into one file.  sh tools/lastbird/blend/arms.sh WORKDIR [--lite]
W=$1; L=$2; B=${BLENDER:-$HOME/Applications/Blender.app/Contents/MacOS/Blender}; D=$W/arms$L; mkdir -p "$D"; T="ar dmr lmg ak smg shotgun sniper pistol x s_dot,s_holo,s_prism,s_scope helmet,vest"; [ -z "$L" ] && T="$T hand_r hand_l"
if [ -n "$ONLY" ]; then T=$ONLY; fi
cat > "$D/one.sh" <<O
n=\$(echo \$1 | tr ',' ' '); $B -b -P tools/lastbird/blend/guns.py -- \$n $L --out $D/\$1 > $D/\$1.log 2>&1
grep -E "^(HOLE|LOST|Traceback|[A-Za-z]*Error:|RAIL|  File.*guns.py)" $D/\$1.log | sed "s/^/\$1: /"; true
O
echo $T | tr ' ' '\n' | xargs -P 5 -n 1 sh "$D/one.sh"
python3 -I - "$D" "public/lastbird/arms$([ -n "$L" ] && echo _low)" <<'P'
import sys, json, glob, gzip, os
d, o = sys.argv[1:]; I, B, at = {}, [], 0
for f in sorted(glob.glob(d + '/*.json')):
    b = open(f[:-5] + '.raw', 'rb').read(); b += b'\0' * (-len(b) % 4)
    for k, v in json.load(open(f)).items(): I[k] = {**v, **{q: v[q] + at for q in ('p', 'nor', 'c', 'r', 'idx')}}
    B.append(b); at += len(b)
z = gzip.compress(b''.join(B), 9, mtime=0); open(o + '.binz', 'wb').write(z); open(o + '.json', 'w').write(json.dumps(I, separators=(',', ':'))); print(len(I), 'parts', sum(v['i'] for v in I.values()) // 3, 'triangles', len(z) // 1024, 'KB')
P
