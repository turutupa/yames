#!/bin/bash
# t1f (card #137): the soft finger. Render synth-lg-v2 (legato played as written, hammer-ons and pull-offs with a
# fingertip's dark attack, `factory.synth.SOFT`), train t1d's recipe with it in place of synth-v1's hammer/pull/tap,
# then its evals, NNEF and the bench with the flag on (and the diagnosis dumps first). One hold of the shared lock for
# the whole chain (nice'd; training in a 40 GB scope); waits for 20 GB free and pauses while /tmp/yames-dgx-yield exists.
# Usage: t1f_chain.sh [run ...]   (default t1f; each run's args from config.json, one after another under one hold)
set -x
RUNS=${*:-t1f}
cd ~/projects/yames-mvp-ml-t1
PY=~/projects/.venvs/ml/bin/python; M=~/projects/.models/yames-ml; AG=~/projects/.datasets/ag-pt/unpacked/aGPTset
D=~/projects/.datasets/yames-synth
export PATH=$HOME/.cargo/bin:$PATH CFLAGS='-std=gnu11 -Wno-implicit-function-declaration' CARGO_TARGET_DIR=$HOME/projects/.target-w1 CARGO_BUILD_JOBS=4
ready() { while [ -e /tmp/yames-dgx-yield ] || [ "$(free -g | awk '/Mem:/{print $7}')" -lt 20 ]; do timeout 60 tail -f /dev/null; done; }
bench() { cargo run -q --release --manifest-path src-tauri/Cargo.toml --features detect-tract --bin detect-bench -- "$@"; }
ready
exec 9>/tmp/yames-ml-heavy.lock; flock 9
renice -n 19 $$ >/dev/null; ionice -c3 -p $$
# 1. the diagnosis dumps still missing (t1d legato is done)
for X in t1d t1e; do for O in legato slides; do
  [ -e /tmp/t1dx/$X-$O.done ] && continue
  ready; YAMES_TECH_MODEL=$M/$X/$X.nnef.tar bench run --fast --only $O --out /tmp/t1dx/b-$X-$O --dump-tech /tmp/t1dx/$X-$O.jsonl > /tmp/t1dx/b-$X-$O.log 2>&1 && touch /tmp/t1dx/$X-$O.done
done; done
[ -e /tmp/t1dx/t1d-pk.done ] || { YAMES_TECH_MODEL=$M/t1d/t1d.nnef.tar bench run --fast --only _picked_good --out /tmp/t1dx/b-t1d-pk --dump-tech /tmp/t1dx/t1d-pk.jsonl > /tmp/t1dx/b-t1d-pk.log 2>&1 && touch /tmp/t1dx/t1d-pk.done; }
for X in t1d t1f t1g; do for O in legato_fast tapping; do
  [ -e /tmp/t1dx/$X-$O.done ] || [ ! -e $M/$X/$X.nnef.tar ] && continue
  YAMES_TECH_MODEL=$M/$X/$X.nnef.tar bench run --fast --only ${O}_good --out /tmp/t1dx/b-$X-$O --dump-tech /tmp/t1dx/$X-$O.jsonl > /tmp/t1dx/b-$X-$O.log 2>&1 && touch /tmp/t1dx/$X-$O.done
done; done
echo DUMPS-DONE
# 2. the set
if [ ! -e $D/synth-lg-v2/manifest.json ]; then
  ready; $PY -m tools.ml.factory.render --name synth-lg-v2 --seed 20261121 --variants 3 --drills 1200 --legato --soft-finger --jobs 16 --synth-rev 1 > $D/synth-lg-v2.log 2>&1 || exit 1
fi
echo RENDER-DONE
# 3. train, evals, NNEF, bench
for R in $RUNS; do
ARGS=$($PY -c "import json,sys; print(json.load(open('tools/ml/config.json'))['runs'][sys.argv[1]]['args'])" $R)
ready
systemd-run --user --scope -q -p MemoryMax=40G $PY -m tools.ml.train.t1 --run $R $ARGS >> $M/$R.train.log 2>&1 || exit 1
[ -e $M/$R/done ] || { echo "$R stopped before the end; run again to resume"; exit 1; }
ready; $PY -m tools.ml.train.t1 --run $R --eval --workers 12 > $M/$R/eval.txt 2>&1 || exit 1
$PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/$R/ckpt.pt --out $M/$R/agpt > /tmp/$R-agpt.log 2>&1
for K in phone_agc laptop_noisy; do $PY -m tools.ml.scripts.agpt_t1 --meta $AG/metadata --audio $AG/data/audio --ckpt $M/$R/ckpt.pt --chain $K --out $M/$R/agpt-$K >> /tmp/$R-agpt.log 2>&1; done
cargo run -q --release --manifest-path tools/t1-nnef/Cargo.toml -- $M/$R/$R.onnx $M/$R/$R.nnef.tar 500 > /tmp/$R-nnef.log 2>&1 || exit 1
YAMES_TECH_MODEL=$M/$R/$R.nnef.tar bench run --fast --check --out .detect-bench/$R-on-check > /tmp/t1-check-$R.log 2>&1; echo "check exit $?"; grep 'gated metrics' /tmp/t1-check-$R.log
for O in legato slides; do YAMES_TECH_MODEL=$M/$R/$R.nnef.tar bench run --fast --only $O --out /tmp/t1dx/b-$R-$O --dump-tech /tmp/t1dx/$R-$O.jsonl > /tmp/t1dx/b-$R-$O.log 2>&1; done
for O in legato_fast tapping; do YAMES_TECH_MODEL=$M/$R/$R.nnef.tar bench run --fast --only ${O}_good --out /tmp/t1dx/b-$R-$O --dump-tech /tmp/t1dx/$R-$O.jsonl > /tmp/t1dx/b-$R-$O.log 2>&1; done
echo CHAIN-DONE $R
done
