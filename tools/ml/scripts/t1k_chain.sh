#!/bin/bash
# t1k (card #140): t1j's recipe on the synth-rev-3 sets (synth-v3, synth-lg-v3: slide starts picked, slid-to notes
# slid), rendered first if missing; then per run: train (40 GB scope),
# evals, AG-PT, NNEF, detect:check with the model on (bench synth 1, against fast.json), the tech cells on bench synth 2.
# Each run holds the shared lock for its own chain only (waits for 20 GB free; pauses while /tmp/yames-dgx-yield exists).
# Usage: t1k_chain.sh [run ...]   (default t1k t1k-s2). BENCH=<detect-bench binary> (default: build into the shared
# target dir and copy it out, since another worktree's `cargo run` may rebuild the shared binary from its own source).
set -x
RUNS=${*:-t1k t1k-s2}
cd ~/projects/yames-mvp-ml-t1
PY=~/projects/.venvs/ml/bin/python; M=~/projects/.models/yames-ml; AG=~/projects/.datasets/ag-pt/unpacked/aGPTset
export PATH=$HOME/.cargo/bin:$PATH CFLAGS='-std=gnu11 -Wno-implicit-function-declaration' CARGO_TARGET_DIR=$HOME/projects/.target-w1 CARGO_BUILD_JOBS=4
ready() { while [ -e /tmp/yames-dgx-yield ] || [ "$(free -g | awk '/Mem:/{print $7}')" -lt 20 ]; do timeout 60 tail -f /dev/null; done; }
if [ -z "$BENCH" ]; then
  cargo build -q --release --manifest-path src-tauri/Cargo.toml --features detect-tract --bin detect-bench || exit 1
  BENCH=/tmp/t1k-detect-bench; cp $CARGO_TARGET_DIR/release/detect-bench $BENCH
fi
D=~/projects/.datasets/yames-synth
# 0. the sets, synth rev 3 (card #140: slide starts picked, slid-to notes slid), once
(
  ready; flock 9; ready
  if [ ! -e $D/synth-v3/manifest.json ]; then
    P=/tmp/t1k-packs; [ -d $P/src/paths/packs ] || { mkdir -p $P && git archive eb1a5e7128 src/paths/packs | tar -x -C $P; }
    YAMES_PACKS=$P/src/paths/packs nice -n 19 $PY -m tools.ml.factory.render --name synth-v3 --seed 20261119 --variants 4 --drills 1500 --jobs 12 --synth-rev 3 > $D/synth-v3.log 2>&1 || exit 1
  fi
  if [ ! -e $D/synth-lg-v3/manifest.json ]; then
    nice -n 19 $PY -m tools.ml.factory.render --name synth-lg-v3 --seed 20261121 --variants 3 --drills 1200 --legato --soft-finger --jobs 12 --synth-rev 3 > $D/synth-lg-v3.log 2>&1 || exit 1
  fi
) 9>/tmp/yames-ml-heavy.lock || exit 1
echo RENDER-DONE
for R in $RUNS; do
(
  ready; flock 9; ready
  renice -n 19 $BASHPID >/dev/null; ionice -c3 -p $BASHPID
  ARGS=$($PY -c "import json,sys; print(json.load(open('tools/ml/config.json'))['runs'][sys.argv[1]]['args'])" $R)
  if [ ! -e $M/$R/done ]; then
    systemd-run --user --scope -q -p MemoryMax=40G $PY -m tools.ml.train.t1 --run $R $ARGS >> $M/$R.train.log 2>&1 || exit 1
  fi
  [ -e $M/$R/done ] || { echo "$R stopped before the end; run again to resume"; exit 1; }
  $PY -m tools.ml.train.t1 --run $R --eval --workers 12 > $M/$R/eval.txt 2>&1 || exit 1
  $PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/$R/ckpt.pt --out $M/$R/agpt > /tmp/$R-agpt.log 2>&1
  for K in phone_agc laptop_noisy; do $PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/$R/ckpt.pt --chain $K --out $M/$R/agpt-$K >> /tmp/$R-agpt.log 2>&1; done
  cargo run -q --release --manifest-path tools/t1-nnef/Cargo.toml -- $M/$R/$R.onnx $M/$R/$R.nnef.tar 500 > /tmp/$R-nnef.log 2>&1 || exit 1
  YAMES_TECH_MODEL=$M/$R/$R.nnef.tar $BENCH run --jobs 6 --fast --check --out .detect-bench/$R-on-check > /tmp/t1-check-$R.log 2>&1; echo "check exit $?"; grep 'gated metrics' /tmp/t1-check-$R.log
  YAMES_TECH_MODEL=$M/$R/$R.nnef.tar $BENCH run --jobs 6 --fast --bench-synth 2 --notes --out .detect-bench/$R-on-v2 > /tmp/t1-v2-$R.log 2>&1; echo "v2 exit $?"
  echo CHAIN-DONE $R
) 9>/tmp/yames-ml-heavy.lock
done
