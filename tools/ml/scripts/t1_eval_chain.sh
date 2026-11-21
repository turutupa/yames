#!/bin/bash
# T1-2: train t1d, evaluate t1b/t1c/t1d (eval.json, AG-PT raw and through two chains), NNEF, detect:check with the flag on.
# Run under the shared lock: flock /tmp/yames-ml-heavy.lock tools/ml/scripts/t1_eval_chain.sh
set -x
cd ~/projects/yames-mvp-ml-t1
PY=~/projects/.venvs/ml/bin/python; M=~/projects/.models/yames-ml; AG=~/projects/.datasets/ag-pt/unpacked/aGPTset
$PY -m tools.ml.train.t1 --run t1d --steps 20000 --width 40 --real 0.4 --aug 0.6 --lr 1e-3 --workers 12 --sets synth-v1,techs-v1,egipt-v1,synth-pl-v1 --init t1c >> $M/t1d.train.log 2>&1 || exit 1
for R in t1b t1c t1d; do $PY -m tools.ml.train.t1 --run $R --eval --workers 12 > $M/$R/eval.txt 2>&1 || exit 1; done
$PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/t1d/ckpt.pt --out $M/t1d/agpt > /tmp/t1d-agpt.log 2>&1
for K in phone_agc laptop_noisy; do $PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/t1d/ckpt.pt --chain $K --out $M/t1d/agpt-$K >> /tmp/t1d-agpt.log 2>&1; done
export PATH=$HOME/.cargo/bin:$PATH CFLAGS='-std=gnu11 -Wno-implicit-function-declaration' CARGO_TARGET_DIR=$HOME/projects/.target-ml-t1
cargo run -q --release --manifest-path tools/t1-nnef/Cargo.toml -- $M/t1d/t1d.onnx $M/t1d/t1d.nnef.tar 500 > /tmp/t1d-nnef.log 2>&1
YAMES_TECH_MODEL=$M/t1d/t1d.nnef.tar npm run -s detect:check -- --out .detect-bench/t1d-on-check > /tmp/t1-check-t1d.log 2>&1; echo "check exit $?"; grep 'gated metrics' /tmp/t1-check-t1d.log
echo T1D-DONE
