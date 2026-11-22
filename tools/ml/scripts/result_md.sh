#!/bin/sh
# The before/after tables of an evaluated run (after final_eval.sh): plans/ml/results/<run>.md
#   tools/ml/scripts/result_md.sh <run>
set -e
RUN=$1
M=${YAMES_ML_MODELS:-$HOME/projects/.models/yames-ml}
REPO=$(cd "$(dirname "$0")/../../.." && pwd); cd "$REPO"
PY=${YAMES_ML_PY:-$HOME/projects/.venvs/ml/bin/python}
mkdir -p plans/ml/results
{
  echo "# $RUN against Basic Pitch"; echo
  echo "Through the production path (\`tools/ml/scripts/final_eval.sh $RUN\`). A cell is the shipped model's"
  echo "number; where the candidate's differs it reads **shipped>candidate**. Percent of notes."; echo
  echo "## Fast bench (synthetic guitar, per technique and capture chain)"; echo
  $PY -m tools.ml.scripts.compare .detect-bench/base-bp .detect-bench/$RUN-final --md | tail -n +2
  echo; echo "## GuitarSet player 05 (real recordings, never trained on)"; echo
  $PY -m tools.ml.scripts.compare .detect-bench/gs05-base .detect-bench/gs05-$RUN-final --md | tail -n +2
  echo; echo "## detect:check against the shipped baseline"; echo; echo '```'
  tail -1 "$M/$RUN/$RUN-final.bench.log" | sed "s|$REPO/||"
  grep "^WORSE" "$M/$RUN/$RUN-final.bench.log" | sed 's/WORSE *//'
  echo '```'
} > plans/ml/results/$RUN.md
echo plans/ml/results/$RUN.md
