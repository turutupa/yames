#!/bin/sh
# The ML track from nothing: environment, training sets, models, measurements.
#   tools/ml/reproduce.sh [env|data|baseline|n1|t1|all]     (default: all)
# Seeds and each run's arguments: tools/ml/config.json. What came out of it,
# and which runs were interrupted: plans/ml/PROGRESS.md.
# Needs, outside the repo (PLAN.md, "Rules"): GuitarSet in
# ~/projects/.datasets/guitarset, Guitar-TECHS in ~/projects/.datasets/guitar-techs,
# the bench's GuitarSet Takes in ~/projects/.datasets/guitarset-bench.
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
  [ -f "$D/synth-v1/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.render --name synth-v1 --jobs 16
  [ -f "$D/guitarset-v1/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.real --set guitarset --jobs 6
  [ -f "$D/techs-v1/manifest.json" ] || nice -n 10 $PY -m tools.ml.factory.real --set techs --jobs 6
  $PY -m tools.ml.scripts.stats synth-v1 guitarset-v1 techs-v1
fi
if [ "$WHAT" = baseline ] || [ "$WHAT" = all ]; then
  # the shipped model through the same two measurements every candidate gets
  [ -f .detect-bench/base-bp/results.json ] || npm run -s detect:bench -- run --fast --notes --out .detect-bench/base-bp
  [ -f .detect-bench/gs05-base/results.json ] || npm run -s detect:bench -- run --dir "$HOME/projects/.datasets/guitarset-bench" --only 05_ --jobs 4 --out .detect-bench/gs05-base
fi
if [ "$WHAT" = n1 ] || [ "$WHAT" = all ]; then
  for RUN in n1a n1a-p1 n1b n1b-p1; do
    train $RUN
    # checkpoint -> ONNX -> NNEF -> fast bench + detect:check + GuitarSet player 05, against the baseline
    tools/ml/scripts/final_eval.sh $RUN | tee "$M/$RUN/final_eval.txt"
    mkdir -p plans/ml/results
    { echo "# $RUN against Basic Pitch (base>candidate, %; bold: moved)"; echo; echo "## Fast bench (synthetic guitar, production path)"; echo
      $PY -m tools.ml.scripts.compare .detect-bench/base-bp .detect-bench/$RUN-final --md | tail -n +2
      echo; echo "## GuitarSet player 05 (held out)"; echo
      $PY -m tools.ml.scripts.compare .detect-bench/gs05-base .detect-bench/gs05-$RUN-final --md | tail -n +2
      echo; echo "## detect:check"; echo; echo '```'; tail -1 "$M/$RUN/$RUN-final.bench.log"; grep "^WORSE" "$M/$RUN/$RUN-final.bench.log" | sed 's/WORSE *//'; echo '```'; } > plans/ml/results/$RUN.md
  done
fi
if [ "$WHAT" = t1 ] || [ "$WHAT" = all ]; then
  train t1
  mkdir -p plans/ml/results
  nice -n 10 $PY -m tools.ml.train.t1 --run t1 --eval > plans/ml/results/t1.md
fi
