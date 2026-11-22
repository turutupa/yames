#!/usr/bin/env bash
# Leg c3d2bt: one GGUF on the held-out set's three parts, alone and in the chain (rules first).
#
#   bash measure-parts.sh <label> <gguf> <out root> [code checkout]
#
# The code checkout (default: the one this script is in) renders the requests: its prompt, its
# grammar, its `--part`. The model runs ONCE (`model --part all`; one line in <out>/<label>/COUNT);
# every per-part table is a re-score of the same outcomes (`score` / `chain` match outcomes by item id).
#   <out>/<label>/alone-all/   requests, outcomes, results (all parts)
#   <out>/<label>/alone-pN/    score of the same outcomes on part N (p1 p2 p3 p12)
#   <out>/<label>/chain-pN/    chain rules-first on part N (p1 p2 p3 p12 pall)
#   <out>/<label>/rules-all/   the rules alone, every part
# Skips what exists, so a re-submitted job continues. Tabulate with tabulate-parts.mjs.
#
# MODEL_PART=3 PREV_OUTCOMES=<file>: run the model on part 3 only and join its outcomes to a run
# already made on parts 1+2 with the same prompt (a candidate's pipeline `heldout/alone/outcomes.jsonl`
# from snapshot 41e568ef, whose parts 1+2 requests are byte-identical to this branch's: c3d2bt's
# `same-prompt.sh`), so the held-out set is not run twice for that candidate.
set -Eeuo pipefail
label="${1:?label}"
gguf="${2:?gguf}"
root="${3:?out root}"
CODE="${4:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)}"
BIN="${COACH_EVAL_BIN:-$HOME/scratch/yames-c3b-results/coach-eval-cuda}"
EV="$CODE/scripts/coach-eval.mjs"
O="$root/$label"
mkdir -p "$O"
export YAMES_LLM_GPU_LAYERS=99
echo "$(date -Iseconds) measure $label gguf $gguf code $CODE ($(git -C "$CODE" rev-parse --short HEAD 2>/dev/null || echo no-git)) bin $BIN load $(cut -d' ' -f1 /proc/loadavg)" >> "$O/STATUS"

MODEL_PART="${MODEL_PART:-all}"
if [ ! -s "$O/alone-model/results.json" ] && [ ! -s "$O/alone-all/results.json" ]; then
  echo "$(date -Iseconds) $gguf part $MODEL_PART" >> "$O/COUNT"
  dir="$O/alone-all"
  if [ "$MODEL_PART" != "all" ]; then dir="$O/alone-model"; fi
  node "$EV" model --bin "$BIN" --gguf "$gguf" --out "$dir" --grammar situation --prompt notes --part "$MODEL_PART" > "$O/model.log" 2>&1
  echo "$(date -Iseconds) model done load $(cut -d' ' -f1 /proc/loadavg): $(tail -n 1 "$O/model.log")" >> "$O/STATUS"
fi
OUT="$O/alone-all/outcomes.jsonl"
if [ "$MODEL_PART" != "all" ]; then
  OUT="$O/outcomes-joined.jsonl"
  if [ ! -s "$OUT" ]; then cat "${PREV_OUTCOMES:?PREV_OUTCOMES (the parts 1+2 outcomes) is required with MODEL_PART}" "$O/alone-model/outcomes.jsonl" > "$OUT"; fi
  if [ ! -s "$O/alone-all/results.json" ]; then
    node "$EV" score --out "$O/alone-all" --outcomes "$OUT" --grammar situation --prompt notes --part all >> "$O/score.log" 2>&1
  fi
fi
for p in 1 2 3 1,2 all; do
  tag="p${p//,/}"
  if [ "$p" != "all" ] && [ ! -s "$O/alone-$tag/results.json" ]; then
    node "$EV" score --out "$O/alone-$tag" --outcomes "$OUT" --grammar situation --prompt notes --part "$p" >> "$O/score.log" 2>&1
  fi
  if [ ! -s "$O/chain-$tag/results.json" ]; then
    node "$EV" chain --out "$O/chain-$tag" --outcomes "$OUT" --order rules-first --label "$label" --part "$p" >> "$O/score.log" 2>&1
  fi
done
if [ ! -s "$O/rules-all/results.json" ]; then
  node "$EV" rules --out "$O/rules-all" --part all >> "$O/score.log" 2>&1
fi
echo "$(date -Iseconds) measure $label finished" >> "$O/STATUS"
