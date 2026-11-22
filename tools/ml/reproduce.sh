#!/bin/sh
# The ML track from nothing: environment, training sets, models, measurements.
#   tools/ml/reproduce.sh [env|data|baseline|n1|t1|fiveguitar|all]     (default: all)
# Seeds and each run's arguments: tools/ml/config.json. What came out of it,
# and which runs were interrupted: plans/ml/PROGRESS.md.
# Needs, outside the repo (PLAN.md, "Rules"): GuitarSet in
# ~/projects/.datasets/guitarset, Guitar-TECHS in ~/projects/.datasets/guitar-techs,
# the bench's GuitarSet Takes in ~/projects/.datasets/guitarset-bench, EG-IPT's
# EG-IPT.zip in ~/projects/.datasets/eg-ipt (Zenodo 15205644), the Five guitar
# dataset in ~/projects/.datasets/fiveguitar (Zenodo 4988354).
# Heavy steps run through guarded_train.sh: after hours, 20 GB free to start,
# paused under 8 GB.
set -e
REPO=$(cd "$(dirname "$0")/../.." && pwd); cd "$REPO"
VENV=${YAMES_ML_VENV:-$HOME/projects/.venvs/ml}
PY=$VENV/bin/python
export YAMES_ML_PY=$PY PATH=$HOME/.cargo/bin:$PATH CFLAGS='-std=gnu11 -Wno-implicit-function-declaration'
export CARGO_TARGET_DIR=${CARGO_TARGET_DIR:-$HOME/projects/.target-ml} CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS:-4}
M=${YAMES_ML_MODELS:-$HOME/projects/.models/yames-ml}
WHAT=${1:-all}
cfg() { $PY -c "import json,sys; print(json.load(open('tools/ml/config.json'))['runs'][sys.argv[1]][sys.argv[2]])" "$1" "$2"; }
train() { [ -f "$M/$1/done" ] || tools/ml/scripts/guarded_train.sh "$(cfg "$1" trainer)" --run "$1" $(cfg "$1" args); }

if [ "$WHAT" = env ] || [ "$WHAT" = all ]; then
  [ -x "$PY" ] || python3.12 -m venv "$VENV"
  # torch: the aarch64 CUDA wheel (2.14.1+cu130 on the GB10); the rest from PyPI
  $PY -c "import torch" 2>/dev/null || $VENV/bin/pip install torch --index-url https://download.pytorch.org/whl/cu130
  $PY -c "import onnx, onnxruntime, onnx2torch, scipy, soundfile, librosa, mido" 2>/dev/null || $VENV/bin/pip install onnx onnxruntime onnx2torch scipy soundfile librosa mido
fi
if [ "$WHAT" = data ] || [ "$WHAT" = all ]; then
  D=${YAMES_ML_DATA:-$HOME/projects/.datasets/yames-synth}
  # synth-v1 is synth rev 1 from the packs as they were on 2026-11-19 (card #140); synth-v3 is the same jobs in rev 3
  P=$(mktemp -d); git -C "$REPO" archive eb1a5e7128 src/paths/packs | tar -x -C "$P"
  [ -f "$D/synth-v1/manifest.json" ] || YAMES_PACKS=$P/src/paths/packs nice -n 10 $PY -m tools.ml.factory.render --name synth-v1 --jobs 16 --synth-rev 1
  [ -f "$D/synth-v3/manifest.json" ] || YAMES_PACKS=$P/src/paths/packs nice -n 10 $PY -m tools.ml.factory.render --name synth-v3 --jobs 12 --synth-rev 3
  # the octave sets are drills only (no pack Exercise) and were rendered before card #140: synth rev 1
  [ -f "$D/synth-oct-v1/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.render --name synth-oct-v1 --variants 0 --drills 1000 --kinds stacks --jobs 10 --synth-rev 1  # card #130
  [ -f "$D/synth-oct-v2/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.render --name synth-oct-v2 --variants 0 --drills 1000 --kinds gaps --jobs 6 --synth-rev 1  # leg 6: an inner string silent
  [ -f "$D/guitarset-v1/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.real --set guitarset --jobs 6
  [ -f "$D/techs-v1/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.real --set techs --jobs 6
  E=${YAMES_DATASETS:-$HOME/projects/.datasets}/eg-ipt
  [ -d "$E/unpacked/EG-IPT" ] || (mkdir -p "$E/unpacked" && cd "$E/unpacked" && unzip -q ../EG-IPT.zip)
  [ -f "$D/egipt-v1/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.real --set egipt --jobs 6
  $PY -m tools.ml.scripts.stats synth-v1 synth-oct-v1 synth-oct-v2 guitarset-v1 techs-v1 egipt-v1
fi
if [ "$WHAT" = baseline ] || [ "$WHAT" = all ]; then
  # the shipped model through the same two measurements every candidate gets
  [ -f .detect-bench/base-bp/results.json ] || npm run -s detect:bench -- run --fast --notes --out .detect-bench/base-bp
  [ -f .detect-bench/gs05-base/results.json ] || npm run -s detect:bench -- run --dir "$HOME/projects/.datasets/guitarset-bench" --only 05_ --jobs 4 --out .detect-bench/gs05-base
fi
if [ "$WHAT" = n1 ] || [ "$WHAT" = all ]; then
  for RUN in n1a n1a-p1 n1b n1b-p1 n1b-clean; do
    train $RUN
    # checkpoint -> ONNX -> NNEF -> fast bench + detect:check + GuitarSet player 05, against the baseline
    tools/ml/scripts/final_eval.sh $RUN | tee "$M/$RUN/final_eval.txt"
    tools/ml/scripts/result_md.sh $RUN
  done
fi
if [ "$WHAT" = t1 ] || [ "$WHAT" = all ]; then
  mkdir -p plans/ml/results
  for RUN in t1 t1b; do
    train $RUN
    nice -n 10 $PY -m tools.ml.train.t1 --run $RUN --eval > "$M/$RUN/eval.txt"   # writes $M/$RUN/eval.json
  done
  { echo "# T1, the technique classifier: per class"; echo
    echo "\`python -m tools.ml.scripts.t1_table t1 t1b\` (from each run's \`eval.json\`, written by \`train.t1 --run <run> --eval\`). t1: synthetic + Guitar-TECHS. t1b: the same + EG-IPT bridge and middle pickups. EG-IPT's neck pickup is held out from both, but it is the same player, guitar and gestures as the training pickups: a held-out pickup, not a held-out player."; echo
    $PY -m tools.ml.scripts.t1_table t1 t1b; } > plans/ml/results/t1.md
fi
if [ "$WHAT" = fiveguitar ] || [ "$WHAT" = all ]; then
  # agreement of each note model across an interface, a phone and a laptop (no labels); after n1
  nice -n 10 $PY -m tools.ml.scripts.fiveguitar n1a=$M/n1a/n1a-final.onnx n1b=$M/n1b/n1b-final.onnx n1b-clean=$M/n1b-clean/n1b-clean-final.onnx n1f=$M/n1f/n1f-final.onnx n1g=$M/n1g/n1g-final.onnx n1h=$M/n1h/n1h-final.onnx > "$M/fiveguitar.txt"
  { echo "# Five guitar: one performance through an interface, a phone and a laptop"; echo
    echo "Agreement, not correctness (no note labels; the script's header). 30 performances, % (mean over performances)."; echo
    grep '^|' "$M/fiveguitar.txt"; } > plans/ml/results/fiveguitar.md
fi
