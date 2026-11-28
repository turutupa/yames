#!/bin/bash
# t1e (card #131): t1d's recipe with +-20 ms onset jitter and a quarter of examples clean DI; then its evals (eval.json,
# AG-PT as recorded and through two chains), NNEF, and the bench with the flag on. Each heavy step takes the shared lock
# itself (nice'd; training in a 40 GB scope), waits for 20 GB free, and pauses while /tmp/yames-dgx-yield exists.
set -x
cd ~/projects/yames-mvp-ml-t1
PY=~/projects/.venvs/ml/bin/python; M=~/projects/.models/yames-ml; AG=~/projects/.datasets/ag-pt/unpacked/aGPTset
export PATH=$HOME/.cargo/bin:$PATH CFLAGS='-std=gnu11 -Wno-implicit-function-declaration' CARGO_TARGET_DIR=$HOME/projects/.target-w1 CARGO_BUILD_JOBS=4
ready() {
  while [ -e /tmp/yames-dgx-yield ] || [ "$(free -g | awk '/Mem:/{print $7}')" -lt 20 ]; do timeout 60 tail -f /dev/null; done
}
heavy() { ready; flock /tmp/yames-ml-heavy.lock nice -n 19 ionice -c3 "$@"; }
ready
flock /tmp/yames-ml-heavy.lock systemd-run --user --scope -p MemoryMax=40G nice -n 19 ionice -c3 \
  $PY -m tools.ml.train.t1 --run t1e --steps 20000 --width 40 --real 0.4 --aug 0.6 --lr 1e-3 --workers 12 \
  --sets synth-v1,techs-v1,egipt-v1,synth-pl-v1 --jitter 0.020 --clean-di 0.25 --init t1d >> $M/t1e.train.log 2>&1 || exit 1
[ -e $M/t1e/done ] || { echo "t1e stopped before the end; run again to resume"; exit 1; }
heavy $PY -m tools.ml.train.t1 --run t1e --eval --workers 12 > $M/t1e/eval.txt 2>&1 || exit 1
heavy $PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/t1e/ckpt.pt --out $M/t1e/agpt > /tmp/t1e-agpt.log 2>&1
for K in phone_agc laptop_noisy; do heavy $PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/t1e/ckpt.pt --chain $K --out $M/t1e/agpt-$K >> /tmp/t1e-agpt.log 2>&1; done
heavy cargo run -q --release --manifest-path tools/t1-nnef/Cargo.toml -- $M/t1e/t1e.onnx $M/t1e/t1e.nnef.tar 500 > /tmp/t1e-nnef.log 2>&1 || exit 1
YAMES_TECH_MODEL=$M/t1e/t1e.nnef.tar heavy cargo run -q --release --manifest-path src-tauri/Cargo.toml --features detect-tract --bin detect-bench -- \
  run --fast --check --out .detect-bench/t1e-on-check > /tmp/t1-check-t1e.log 2>&1; echo "check exit $?"; grep 'gated metrics' /tmp/t1-check-t1e.log
echo T1E-DONE
