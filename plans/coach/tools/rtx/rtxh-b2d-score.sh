#!/usr/bin/env bash
# Leg rtxh, DGX side (a jobq job through run.sh): score the RTX's Vulkan outcomes for the router b2d
# exactly as rt2 scored b1d's (its ~/scratch/yames-rt2/vk-score.sh: the d01b3b8c harness, `score --part
# all`, then measure-parts.sh, which skips the model because alone-all/results.json exists), tabulate
# them beside b2d's own CUDA held-out run (rt1's ~/scratch/yames-rt1/runs/b2d-17b-lora), add the
# per-language latency and tok/s, and print the verdict.
#
#   bash rtxh-b2d-score.sh <label> <outcomes.jsonl> <requests.jsonl>
#
# Output: ~/scratch/yames-rtxh/runs/<label>/ and ~/scratch/yames-rtxh/<label>.md (the tables),
# ~/scratch/yames-rtxh/<label>-lat.md, and on stdout the STATUS block and "VERDICT PASS|FAIL".
#
# The gate (tabulate-parts.mjs, the one rt2 read): per language on parts 1+2, right tool >= 90% of
# calls and wrong action < 2% of items. b2d on CUDA was at the gate in the chain (rules first) for
# en, de, fr and zh-CN (the four ROUTER_LANGS). PASS = all four at the gate in the chain on Vulkan too.
set -Eeuo pipefail
label="${1:?label}"; outc="${2:?outcomes}"; req="${3:?requests}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CODE=/home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c
EV="$CODE/scripts/coach-eval.mjs"
BASE=/home/dgx-delgado/scratch/yames-rtxh
root="$BASE/runs"
CUDA_RUN=/home/dgx-delgado/scratch/yames-rt1/runs/b2d-17b-lora
CUDA_LABEL=b2d-17b-lora
TOKJ=/home/dgx-delgado/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/merged/final/tokenizer.json
PY=/home/dgx-delgado/scratch/yames-c3d/venv/bin/python
O="$root/$label"
mkdir -p "$O/alone-all"
[ -e "$root/$CUDA_LABEL" ] || ln -s "$CUDA_RUN" "$root/$CUDA_LABEL"
n=$(wc -l < "$outc")
echo "[rtxh] $label: $n outcomes"
[ "$n" -eq 1245 ] || echo "[rtxh] WARNING: $n outcomes, b1d / b2d had 1,245"
cp "$outc" "$O/alone-all/outcomes.jsonl"
cp "$req" "$O/alone-all/requests.jsonl"
if [ ! -s "$O/alone-all/results.json" ]; then
  node "$EV" score --out "$O/alone-all" --outcomes "$outc" --grammar situation --prompt notes --part all > "$O/score-all.log" 2>&1
fi
bash "$CODE/evals/coach/train/env/measure-parts.sh" "$label" "not-run-$label" "$root" "$CODE" > "$O/measure.log" 2>&1
md="$BASE/$label.md"
node "$CODE/evals/coach/train/env/tabulate-parts.mjs" "$md" "$root" "$CUDA_LABEL" "$label"
"$PY" -I "$HERE/rtxh-lat.py" "$TOKJ" "$label=$outc" "cuda-b2d=$CUDA_RUN/alone-all/outcomes.jsonl" > "$BASE/$label-lat.md"
node "$HERE/rtx2-diff.mjs" "$CUDA_RUN/alone-all/outcomes.jsonl" "$outc" > "$BASE/$label-diff.txt" 2>&1 || true

echo "== tables: $md, latency: $BASE/$label-lat.md, CUDA vs Vulkan items: $BASE/$label-diff.txt"
echo "== per language, parts 1+2 (right tool / wrong action / gate): CUDA alone | CUDA chain | Vulkan alone | Vulkan chain"
pass=1
for l in en de fr zh-CN; do
  line=$(grep -E "^\| $l \| " "$md" | head -n 1)
  echo "$line"
  chain=$(echo "$line" | awk -F'|' '{ print $7 }')
  case "$chain" in *"**yes**"*) ;; *) pass=0 ;; esac
done
echo "== pooled (all languages), parts 1+2:"
grep -E "^\| $label \| (alone|chain, rules first\*) \| parts 1\+2 " "$md" || true
echo "== latency and decode speed"
cat "$BASE/$label-lat.md"
if [ "$pass" = 1 ]; then echo "VERDICT PASS $label: en, de, fr, zh-CN at the gate in the chain on Vulkan"; else echo "VERDICT FAIL $label: not all of en, de, fr, zh-CN at the gate in the chain on Vulkan"; fi
