#!/bin/zsh
# Builds src/boost/sim/rs/rs.wasm: RocketSim (MIT, github.com/ZealanL/RocketSim, the Rust 0.4 line, checked bit
# for bit against recordings of the real game) plus rsjs (the flat interface the game calls).
#   git clone --branch v3-rust https://github.com/ZealanL/RocketSim <dir> && git -C <dir> checkout f126327
#   tools/rocketsim/build.sh <dir>        (needs rust 1.95+ with the wasm32-unknown-unknown target)
# boostball.patch is applied to the checkout first: our own arena's meshes, and a car's hidden timers in and
# out (so online guests carry on exactly from the host's state). The physics itself is untouched.
set -e
RS=$(cd ${1:?path to a RocketSim v3-rust checkout} && pwd)
HERE=$(cd "$(dirname $0)" && pwd)
if git -C $RS apply --check $HERE/boostball.patch 2>/dev/null; then git -C $RS apply $HERE/boostball.patch
elif ! git -C $RS apply --check -R $HERE/boostball.patch 2>/dev/null; then echo "boostball.patch doesn't apply"; exit 1; fi
T=${CARGO_TARGET_DIR:-$(mktemp -d)}
cd $HERE/rsjs
RUSTFLAGS="${RSFLAGS--C target-feature=+simd128,+bulk-memory}" cargo build --release --target wasm32-unknown-unknown --target-dir $T --config "patch.crates-io.rocketsim.path='$RS/rocketsim'"
cp $T/wasm32-unknown-unknown/release/rsjs.wasm ${OUT:-$HERE/../../src/boost/sim/rs/rs.wasm}
ls -la ${OUT:-$HERE/../../src/boost/sim/rs/rs.wasm}
