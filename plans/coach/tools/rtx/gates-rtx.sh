#!/bin/bash
# DGX side: run a branch's gates on the RTX, as jobq jobs, in the coach's own clone C:\yt-coach\repo.
#
#   bash plans/coach/tools/rtx/gates-rtx.sh <branch> [--rust] [--paths] [--no-node] [--shards N] [layout specs...]
#   bash plans/coach/tools/rtx/gates-rtx.sh --summary <sha8>     PASS / FAIL and minutes of every job it submitted
#
# Bundles <branch> (thin, from a base the clone has), submits one sync job and then one job per gate:
# tsc, vitest, build (unless --no-node), paths-check (--paths), rust-lib (--rust), and layout when specs
# are named ("ask today-line" = tests/layout/ask.spec.ts ...) or --shards N is given (N jobs, --shard i/N
# of the named specs, or of the whole suite when none is named). Every job takes the lock `coach-rtx`, so
# they run one at a time, in the order submitted, and never beside another leg's RTX job; each gate checks
# its commit out itself if HEAD moved. Prints the job names, then the lines to follow them.
# Nothing here waits: wait with `job wait <name> --timeout 9m`, read with --summary.
set -u
J=/home/dgx-delgado/.local/bin/job
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-/home/dgx-delgado/scratch/yt-coach/rtx}
# A commit the RTX clone has (rtx3 synced it). Later ones are fine as well: RTX_BASE=<sha>.
RTX_BASE=${RTX_BASE:-e9f638957c5ac58c4303f1f7eb3bfff4ac73727a}

summary() {
  local list="$OUT/jobs-$1.txt"
  [ -f "$list" ] || { echo "no job list $list"; exit 2; }
  while read -r name; do
    [ -n "$name" ] || continue
    local st line
    st=$("$J" show "$name" 2>/dev/null | grep -m1 -iE '^ *state' | sed 's/^ *[Ss]tate:* *//')
    line=$("$J" logs "$name" -n 6 2>/dev/null | grep -E '^(PASS|FAIL) ' | tail -1)
    printf '%-34s %-14s %s\n' "$name" "${st:-?}" "${line:-(no result line yet)}"
  done < "$list"
}

if [ "${1:-}" = "--summary" ]; then summary "${2:?sha8}"; exit 0; fi

branch=${1:?usage: gates-rtx.sh <branch> [--rust] [--paths] [--no-node] [--shards N] [layout specs...]}
shift
rust=0; paths=0; node=1; shards=0; specs=()
while [ $# -gt 0 ]; do
  case "$1" in
    --rust) rust=1 ;;
    --paths) paths=1 ;;
    --no-node) node=0 ;;
    --shards) shards=${2:?--shards N}; shift ;;
    *) specs+=("$1") ;;
  esac
  shift
done

mkdir -p "$OUT"
REPO=${REPO:-/home/dgx-delgado/yames-coach-build}
sha=$(git -C "$REPO" rev-parse --verify "refs/heads/$branch^{commit}") || exit 2
base=$RTX_BASE
git -C "$REPO" merge-base --is-ancestor "$base" "$sha" || base=$(git -C "$REPO" merge-base "$base" "$sha")
mapfile -t b < <(REPO="$REPO" OUT="$OUT" bash "$HERE/rtx-bundle.sh" "$branch" "$base") || exit 2
bundle=${b[1]:?bundle}
s8=${sha:0:8}
list="$OUT/jobs-$s8.txt"
: > "$list"

submit() { # name ram est -- args for rtx-job.sh
  local name=$1 ram=$2 est=$3; shift 3
  if "$J" submit --priority low --setenv JOBQ_PROJECT=yames --name "$name" --machine rtx --env any --ram "$ram" --est "$est" --lock coach-rtx \
      -- bash /mnt/c/yt-coach/tools/rtx-job.sh "$@" >/dev/null; then
    echo "$name" >> "$list"; echo "  $name"
  else
    echo "  $name: REFUSED by job submit" >&2
  fi
}

echo "RTX gates for $branch at $sha (bundle $(stat -c %s "$bundle") bytes, base ${base:0:8})"
submit "coach-rtx-$s8-sync" 1G 3m sync "$sha" "$bundle"
if [ "$node" = 1 ]; then
  submit "coach-rtx-$s8-tsc" 6G 3m gate tsc "$s8"
  submit "coach-rtx-$s8-vitest" 10G 12m gate vitest "$s8"
  submit "coach-rtx-$s8-build" 8G 4m gate build "$s8"
fi
[ "$paths" = 1 ] && submit "coach-rtx-$s8-paths" 3G 3m gate paths-check "$s8"
[ "$rust" = 1 ] && submit "coach-rtx-$s8-rust-lib" 10G 30m gate rust-lib "$s8"
if [ "$shards" -gt 0 ]; then
  for i in $(seq 1 "$shards"); do
    submit "coach-rtx-$s8-layout-$i" 8G 20m gate layout "$s8" "${specs[@]}" --shard "$i/$shards"
  done
elif [ "${#specs[@]}" -gt 0 ]; then
  submit "coach-rtx-$s8-layout" 8G 15m gate layout "$s8" "${specs[@]}"
fi
echo "follow: $J wait <name> --timeout 9m   (exit = the gate's; 124 = still running)"
echo "read:   bash $HERE/gates-rtx.sh --summary $s8"
