#!/bin/bash
# Leg rtxh (session 12), DGX side: the click-jitter probe's Vulkan rows on the RTX, with the router loading.
#
#   bash rtxh-probe.sh [--dry-run] [--no-sync] [branch]     (branch default: coach)
#       submits, in this order, all on the lock coach-rtx:
#         <P>-probe-sync        the branch's bundle into the coach's clone (rtx-job.sh sync; skip with --no-sync
#                               when a gates-rtx.sh sync of the same sha already ran)
#         <P>-probe-tools       rtxh-rtx.sh + rtxh-probe.ps1 -> C:\yt-coach\tools
#         <P>-probe-build       coach-llm-vulkan release build of click-jitter-probe AND coach-eval in
#                               C:\yt-coach\probe-wt -> C:\yt-coach\bin\click-jitter-probe-vk-<sha8>.exe,
#                               coach-eval-vk-<sha8>.exe (the --no-llm click-jitter-probe-<sha8>.exe is not touched)
#         <P>-probe-model-b2d, -model-std   the router b2d and Standard 4B in C:\yt-coach\models, SHA-256 checked
#         <P>-probe-baseline    --no-llm
#         <P>-probe-router-load --gguf <b2d> --router --llm-load   (the row the owner's entry names)
#         <P>-probe-router      --gguf <b2d> --router              (the router answering, nothing else generating)
#         <P>-probe-std-load    --gguf <4B> --llm-load              (rg1's comparison)
#       and returns. Each row: 60 s, --volume 0, Normal priority, only when the PC's CPU is under 25 %.
#   bash rtxh-probe.sh --summary        every job's state and result line
#   bash rtxh-probe.sh --rows           each row's numbers (mode, p50 / p99 / max, the hard gates, model loads)
#
# A row's job exit: 0 PASS, 1 FAIL (a gate; p99 alone is advisory, read the lines), 2 NOMEASURE (the
# probe's setup error: the row measured nothing; it is not a gate result), 3 SKIP (PC busy), 4 TIMEOUT.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/rtxh-lib.sh"
list="$OUT/jobs-probe.txt"
case "${1:-}" in
  --summary) summary "$list"; exit 0 ;;
  --rows) rows "$list"; exit 0 ;;
esac
sync=1; branch=coach
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1 ;;
    --no-sync) sync=0 ;;
    -*) echo "usage: rtxh-probe.sh [--dry-run] [--no-sync] [branch] | --summary | --rows"; exit 2 ;;
    *) branch=$1 ;;
  esac
  shift
done
[ "$DRY" = 1 ] && list="$OUT/jobs-probe-dry.txt"
REPO=${REPO:-/home/dgx-delgado/yames-coach-build}
sha=$(branch_sha "$branch") || exit 2
s8=${sha:0:8}
# the probe must know --advice-check (advp) for M2, and the router flags (rg1) for this run
git -C "$REPO" show "$sha:src-tauri/src/bin/click-jitter-probe.rs" | grep -q '"--advice-check"' \
  || echo "WARNING: $branch ($s8) has no --advice-check: rtxh-m2.sh needs coach-advp merged first"
[ "$DRY" = 1 ] || echo "$s8" > "$OUT/probe-sha.txt"
: > "$list"
echo "probe on Vulkan: $branch at $sha; jobs (lock coach-rtx, in this order)"
if [ "$sync" = 1 ]; then
  base=${RTX_BASE:-e9f638957c5ac58c4303f1f7eb3bfff4ac73727a}
  git -C "$REPO" merge-base --is-ancestor "$base" "$sha" || base=$(git -C "$REPO" merge-base "$base" "$sha")
  mapfile -t b < <(REPO="$REPO" OUT="$OUT" bash "$HERE/rtx-bundle.sh" "$branch" "$base") || exit 2
  bundle=${b[1]:?bundle}
  echo "bundle $bundle ($(stat -c %s "$bundle") bytes, base ${base:0:8})"
  sub "$list" "$P-probe-sync" 1G - 3m coach-rtx -- bash /mnt/c/yt-coach/tools/rtx-job.sh sync "$sha" "$bundle" || exit 2
fi
tools "$list" "$P-probe-tools" rtxh-rtx.sh rtxh-probe.ps1 || exit 2
# cold: llama.cpp + Vulkan shaders in a target the probe-wt path has not built with this feature (~25-40 min);
# warm: minutes
sub "$list" "$P-probe-build" 10G - 45m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh build "$sha" || exit 2
cb=(); cs=()
for c in "${CAND_DIRS[@]}"; do cb+=("$c\\$B2D_NAME"); cs+=("$c\\$STD_NAME"); done
sub "$list" "$P-probe-model-b2d" 3G - 8m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh model "$B2D_DGX" "$B2D_NAME" "$B2D_SHA" "${cb[@]}" || exit 2
sub "$list" "$P-probe-model-std" 3G - 8m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh model "$STD_DGX" "$STD_NAME" "$STD_SHA" "${cs[@]}" || exit 2
R='C:\yt-coach\models\'"$B2D_NAME"
S='C:\yt-coach\models\'"$STD_NAME"
row() { local label=$1 ram=$2 gpu=$3; shift 3; sub "$list" "$P-probe-$label" "$ram" "$gpu" 5m coach-rtx -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh run "$s8" "$label" - "$@"; }
row baseline 2G - --no-llm || exit 2
row router-load 6G 4G --gguf "$R" --router --llm-load || exit 2
row router 6G 4G --gguf "$R" --router || exit 2
row std-load 8G 6G --gguf "$S" --llm-load || exit 2
echo "wait:  $J wait $P-probe-build --timeout 9m   (repeat while 124), then $J wait $P-probe-std-load --timeout 9m"
echo "read:  bash $HERE/rtxh-probe.sh --summary   and   bash $HERE/rtxh-probe.sh --rows"
