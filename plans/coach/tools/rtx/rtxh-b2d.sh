#!/bin/bash
# Leg rtxh (session 12), DGX side: the router b2d on Vulkan on the RTX, as rt2 ran b1d (progress/rt2.md).
#
#   bash rtxh-b2d.sh [--dry-run] [--runs N]   check the GGUF and the requests here, then submit: tools,
#                                             the model (to C:\yt-coach\models\b2d-final-q8_0.gguf, SHA-256
#                                             checked there), the requests (to C:\yt-coach\evals\requests.jsonl),
#                                             and N eval runs (default 2: the first compiles the 1.7B's Vulkan
#                                             shaders, read the second). Returns at once.
#   bash rtxh-b2d.sh score [rN]               after the eval job: cut its outcomes out of the job log and
#                                             submit the DGX scoring job (default r2). Returns at once.
#   bash rtxh-b2d.sh --summary                every job's state and result line, then the scoring's output
#
# The RTX jobs take the lock coach-rtx (one RTX job at a time, never beside a layout shard or a probe
# row). The eval uses rtx2's binary C:\yt-coach\bin\coach-eval-vk.exe (b5170fca, built with
# coach-llm-vulkan), the binary b1d's Vulkan run used, so the two runs differ only in the model.
# Nothing is copied from this side: the RTX job pulls the files with the Windows side's own
# `scp.exe -B` from host `dgx` (README line 0, rt2's pull), into C:\yt-coach only.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/rtxh-lib.sh"
REQ_DGX=/home/dgx-delgado/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/heldout/alone/requests.jsonl
list="$OUT/jobs-b2d.txt"

case "${1:-}" in
  --summary)
    summary "$list"
    if [ -s "$OUT/b2d-score-job.txt" ]; then
      s=$(cat "$OUT/b2d-score-job.txt")
      echo "== $s"
      "$J" logs "$s" -n 80 | grep -v '^jobq:'
    fi
    exit 0
    ;;
  score)
    r=${2:-r2}
    name="$P-b2d-eval-$r"
    label="vk-b2d-$r"
    d=/home/dgx-delgado/scratch/yames-rtxh/vk
    mkdir -p "$d"
    "$J" logs "$name" -n 3000 > "$d/$r-joblog.txt" || { echo "no log for $name"; exit 2; }
    grep -E '^(PASS|FAIL) eval' "$d/$r-joblog.txt" | tail -1
    bash "$HERE/rtx2-outcomes.sh" "$d/$r-joblog.txt" "$label" > "$d/$r-outcomes.jsonl"
    n=$(wc -l < "$d/$r-outcomes.jsonl")
    echo "outcomes: $n lines in $d/$r-outcomes.jsonl"
    [ "$n" -gt 0 ] || { echo "no outcomes between the markers: the eval did not finish; nothing to score"; exit 2; }
    "$J" submit --priority low --setenv JOBQ_PROJECT=yames --name "$P-b2d-score-$r" --ram 4G --est 6m --cwd /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c -- \
      bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh \
      bash "$HERE/rtxh-b2d-score.sh" "$label" "$d/$r-outcomes.jsonl" "$REQ_DGX" >/dev/null || exit 2
    echo "$P-b2d-score-$r" > "$OUT/b2d-score-job.txt"
    echo "  $P-b2d-score-$r"
    echo "wait: $J wait $P-b2d-score-$r --timeout 9m;  read: $J logs $P-b2d-score-$r -n 60   (last line: VERDICT PASS|FAIL)"
    exit 0
    ;;
esac

runs=2
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --runs) runs=${2:?--runs N}; shift ;;
    *) echo "usage: rtxh-b2d.sh [--dry-run] [--runs N] | score [rN] | --summary"; exit 2 ;;
  esac
  shift
done

# The DGX half: the file is the one rt2 measured, and the requests are what b2d's held-out ran.
bytes=$(stat -c %s "$B2D_DGX") || exit 2
[ "$bytes" = "$B2D_BYTES" ] || { echo "b2d GGUF is $bytes bytes, want $B2D_BYTES"; exit 2; }
got=$(sha256sum "$B2D_DGX" | cut -d' ' -f1)
[ "$got" = "$B2D_SHA" ] || { echo "b2d GGUF sha256 $got, want $B2D_SHA"; exit 2; }
echo "b2d GGUF OK: $B2D_DGX, $bytes bytes, sha256 $got"
req_sha=$(sha256sum "$REQ_DGX" | cut -d' ' -f1)
echo "requests: $REQ_DGX, $(wc -l < "$REQ_DGX") items, sha256 $req_sha"

[ "$DRY" = 1 ] && list="$OUT/jobs-b2d-dry.txt"
: > "$list"
cands=()
for c in "${CAND_DIRS[@]}"; do cands+=("$c\\$B2D_NAME"); done
echo "b2d on Vulkan: jobs (lock coach-rtx, in this order)"
tools "$list" "$P-b2d-tools" rtxh-rtx.sh rtx-eval.sh rtx-eval.ps1 || exit 2
sub "$list" "$P-b2d-model" 3G - 8m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh model "$B2D_DGX" "$B2D_NAME" "$B2D_SHA" "${cands[@]}" || exit 2
sub "$list" "$P-b2d-file-req" 2G - 3m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh file "$REQ_DGX" evals/requests.jsonl "$req_sha" || exit 2
for i in $(seq 1 "$runs"); do
  sub "$list" "$P-b2d-eval-r$i" 6G 4G 10m coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-eval.sh eval "$B2D_NAME" "vk-b2d-r$i" "$B2D_SHA" || exit 2
done
echo "wait:  $J wait $P-b2d-eval-r$runs --timeout 9m   (124 = still running or queued; repeat)"
echo "then:  bash $HERE/rtxh-b2d.sh score r$runs   (scores on the DGX; then $J wait $P-b2d-score-r$runs --timeout 9m)"
echo "read:  bash $HERE/rtxh-b2d.sh --summary"
