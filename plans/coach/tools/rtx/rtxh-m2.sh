#!/bin/bash
# Leg rtxh (session 12), DGX side: M2, the advice relevance check's latency on Vulkan (progress/adv9c-check.md,
# "What is owed"), with the click-jitter probe's --advice-check mode and coach-eval, on the RTX.
#
#   bash rtxh-m2.sh [--dry-run] [--from <checkout>] [branch]     (branch default: coach)
#       needs rtxh-probe.sh's build of the same sha (submitted before this; same lock, so it runs first).
#       Exports the checks HERE from the TypeScript of <checkout> (default the main checkout, which must be at
#       <branch>): `node scripts/advice-relevance-eval.mjs items --sets en-10,en-9` -> $OUT/checks/requests.jsonl
#       (the request file advp's rows used, rendered by `relevanceRequest` at run time). Then submits, all on
#       the lock coach-rtx:
#         <P>-m2-tools, -m2-file-checks (C:\yt-coach\evals\checks\requests.jsonl, SHA-256 checked),
#         -m2-model-std, -m2-model-studio (C:\yt-coach\models, copied from C:\yt06models when there, else pulled)
#         -m2-cold-4b-r1/-r2, -m2-cold-8b-r1/-r2   coach-eval: the FIRST check after a load (cold prefix; r1 may
#                                                 include the shader compile, r2 is the honest cold-prefix number),
#                                                 then the rest back to back (warm)
#         -m2-4b-250, -m2-8b-250       the probe, a check every 250 ms (prefix cached)
#         -m2-4b-burst, -m2-8b-burst   back to back
#         -m2-4b-chat, -m2-8b-chat     every 250 ms beside Chat generations (the stand-in for "queued behind a
#                                      report or a tip rephrase")
#         -m2-4b-gpu0                  every 250 ms with YAMES_LLM_GPU_LAYERS=0 on the Vulkan build (layers on
#                                      the CPU, the Vulkan backend still registered: the checks should time out)
#   bash rtxh-m2.sh --summary   every job's state and result line
#   bash rtxh-m2.sh --rows      the numbers per row (checks sent / yes / no / timed out / other, median / p90 /
#                               max ms, the probe's four gates), then the cold numbers
#
# A probe row's exit 2 (NOMEASURE) means the row measured nothing (no check in the window, or every one
# "other"): not a gate result, and not an M2 number.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/rtxh-lib.sh"
list="$OUT/jobs-m2.txt"
case "${1:-}" in
  --summary) summary "$list"; exit 0 ;;
  --rows)
    rows "$list"
    while read -r name; do
      case "$name" in *-cold-*) ;; *) continue ;; esac
      echo "== $name"
      "$J" logs "$name" -n 3000 2>/dev/null | grep -E '^(first check after|the rest|timed out:|offloaded|.*using device|PASS|FAIL|NOMEASURE|TIMEOUT)' | grep -v '^{'
    done < "$list"
    exit 0
    ;;
esac
branch=coach; from=/home/dgx-delgado/yames-coach-build
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --from) from=${2:?--from <checkout>}; shift ;;
    -*) echo "usage: rtxh-m2.sh [--dry-run] [--from <checkout>] [branch] | --summary | --rows"; exit 2 ;;
    *) branch=$1 ;;
  esac
  shift
done
[ "$DRY" = 1 ] && list="$OUT/jobs-m2-dry.txt"
sha=$(branch_sha "$branch") || exit 2
s8=${sha:0:8}
built=$(cat "$OUT/probe-sha.txt" 2>/dev/null || echo none)
if [ "$built" != "$s8" ]; then
  echo "rtxh-probe.sh was last submitted for $built, not $branch at $s8: run it first (its build is the binary M2 uses)"
  [ "$DRY" = 1 ] || exit 2
fi
head_from=$(git -C "$from" rev-parse HEAD)
if [ "$head_from" != "$sha" ]; then
  echo "NOTE: the checks are exported from $from at ${head_from:0:8}, not $branch at $s8"
  [ "$DRY" = 1 ] || exit 2
fi
# the export (light: esbuild + the lookup; writes only under $OUT/checks)
NODE=${NODE:-/usr/bin/node}
"$NODE" "$from/scripts/advice-relevance-eval.mjs" items --out "$OUT/checks" --sets en-10,en-9 > "$OUT/checks-export.log" 2>&1 \
  || { echo "the export failed: $OUT/checks-export.log"; exit 2; }
req="$OUT/checks/requests.jsonl"
req_sha=$(sha256sum "$req" | cut -d' ' -f1)
echo "checks: $req, $(wc -l < "$req") requests, sha256 $req_sha (exported from ${head_from:0:8})"
grep -q '"deadlineMs":2000' "$req" || echo "WARNING: the requests carry no 2,000 ms deadline"
: > "$list"
echo "M2 on Vulkan: $branch at $s8; jobs (lock coach-rtx, in this order)"
tools "$list" "$P-m2-tools" rtxh-rtx.sh rtxh-probe.ps1 || exit 2
sub "$list" "$P-m2-file-checks" 1G - 2m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh file "$req" evals/checks/requests.jsonl "$req_sha" || exit 2
cs=(); cu=()
for c in "${CAND_DIRS[@]}"; do cs+=("$c\\$STD_NAME"); cu+=("$c\\$STU_NAME"); done
sub "$list" "$P-m2-model-std" 3G - 8m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh model "$STD_DGX" "$STD_NAME" "$STD_SHA" "${cs[@]}" || exit 2
sub "$list" "$P-m2-model-studio" 3G - 12m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh model "$STU_DGX" "$STU_NAME" "$STU_SHA" "${cu[@]}" || exit 2
for r in r1 r2; do
  sub "$list" "$P-m2-cold-4b-$r" 8G 6G 5m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh cold "$s8" "$STD_NAME" "cold-4b-$r" || exit 2
  sub "$list" "$P-m2-cold-8b-$r" 10G 9G 5m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh cold "$s8" "$STU_NAME" "cold-8b-$r" || exit 2
done
S='C:\yt-coach\models\'"$STD_NAME"
U='C:\yt-coach\models\'"$STU_NAME"
C='C:\yt-coach\evals\checks\requests.jsonl'
row() { local label=$1 ram=$2 gpu=$3 gl=$4; shift 4; sub "$list" "$P-m2-$label" "$ram" "$gpu" 5m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh run "$s8" "m2-$label" "$gl" "$@"; }
row 4b-250 8G 6G - --gguf "$S" --advice-check "$C" --check-every-ms 250 || exit 2
row 8b-250 10G 9G - --gguf "$U" --advice-check "$C" --check-every-ms 250 || exit 2
row 4b-burst 8G 6G - --gguf "$S" --advice-check "$C" --check-burst || exit 2
row 8b-burst 10G 9G - --gguf "$U" --advice-check "$C" --check-burst || exit 2
row 4b-chat 8G 6G - --gguf "$S" --advice-check "$C" --check-with-chat || exit 2
row 8b-chat 10G 9G - --gguf "$U" --advice-check "$C" --check-with-chat || exit 2
row 4b-gpu0 8G - 0 --gguf "$S" --advice-check "$C" --check-every-ms 250 || exit 2
echo "wait:  $J wait $P-m2-4b-gpu0 --timeout 9m   (repeat while 124)"
echo "read:  bash $HERE/rtxh-m2.sh --summary   and   bash $HERE/rtxh-m2.sh --rows"
