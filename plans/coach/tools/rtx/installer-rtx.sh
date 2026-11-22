#!/bin/bash
# DGX side, leg win1: the Windows ARM64 installer of a branch, built on the RTX through jobq.
#
#   bash plans/coach/tools/rtx/installer-rtx.sh <branch>        bundle, sync + stage (lock coach-rtx), wait up to
#                                                              8 min for the stage, then submit the build
#   bash plans/coach/tools/rtx/installer-rtx.sh --build <sha8>   submit the build (when the stage was still queued)
#   bash plans/coach/tools/rtx/installer-rtx.sh --summary <sha8> state and result line of each job
#
# Jobs (TAG=<x> adds "-<x>" to every name, for a re-run):
#   coach-inst-<sha8>-sync   rtx-job.sh sync: the bundle into the gate clone C:\yt-coach\repo   (coach-rtx, 1-3 min)
#   coach-inst-<sha8>-stage  rtx-installer.sh stage: tools, build clone, node_modules           (coach-rtx, 1-5 min)
#   coach-inst-<sha8>-build  rtx-installer.sh build: build-windows-arm64.ps1                    (coach-rtx-build, 20-40 min cold)
# The build takes its own lock, so gates (coach-rtx) keep running beside it; it is submitted only after
# the stage has passed, because the queue does not order jobs across two locks.
# The build's last line: PASS installer <sha> <file> <bytes> <SHA-256> (<min> min) | FAIL installer <sha> <reason>
# Follow: job wait coach-inst-<sha8>-build --timeout 9m (124 = still running); job logs <name> -n 60
set -u
J=/home/dgx-delgado/.local/bin/job
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-/home/dgx-delgado/scratch/yt-coach/rtx}
REPO=${REPO:-/home/dgx-delgado/yames-coach-build}
RTX_BASE=${RTX_BASE:-e9f638957c5ac58c4303f1f7eb3bfff4ac73727a}
T=${TAG:+-$TAG}
mkdir -p "$OUT"

summary() {
  local list="$OUT/inst-$1.txt"
  [ -f "$list" ] || { echo "no job list $list"; exit 2; }
  while read -r name; do
    [ -n "$name" ] || continue
    local st line
    st=$("$J" show "$name" 2>/dev/null | grep -m1 -iE '^ *state' | sed 's/^ *[Ss]tate:* *//')
    line=$("$J" logs "$name" -n 80 2>/dev/null | grep -E '^(PASS|FAIL) ' | tail -1)
    printf '%-34s %-14s %s\n' "$name" "${st:-?}" "${line:-(no result line yet)}"
  done < <(grep -v '^sha ' "$list")
}

submit_build() {
  local sha=$1 s8=${1:0:8} name="coach-inst-${1:0:8}-build$T"
  if "$J" submit --name "$name" --machine rtx --env any --ram 10G --est 40m --lock coach-rtx-build \
      -- bash /mnt/c/yt-coach/build-tools/rtx-installer.sh build "$sha" >/dev/null; then
    echo "$name" >> "$OUT/inst-$s8.txt"; echo "  $name   (submitted)"
    echo "follow: $J wait $name --timeout 9m   (124 = still running; a cold build takes 20-40 min)"
    echo "read:   bash $HERE/installer-rtx.sh --summary $s8"
  else
    echo "  $name: REFUSED by job submit" >&2; exit 2
  fi
}

case "${1:-}" in
  --summary) summary "${2:?sha8}"; exit 0 ;;
  --build)
    s8=${2:?sha8}; s8=${s8:0:8}
    sha=$(grep -m1 '^sha ' "$OUT/inst-$s8.txt" 2>/dev/null | cut -d' ' -f2)
    [ -n "$sha" ] || { echo "no stage recorded for $s8 in $OUT/inst-$s8.txt"; exit 2; }
    "$J" wait "coach-inst-$s8-stage$T" --timeout 1s >/dev/null 2>&1
    code=$?
    [ "$code" = 0 ] || { echo "the stage coach-inst-$s8-stage$T has not passed (job wait exit $code)"; exit 2; }
    submit_build "$sha"; exit 0 ;;
  ''|-*) echo "usage: installer-rtx.sh <branch> | --build <sha8> | --summary <sha8>"; exit 2 ;;
esac

branch=$1
sha=$(git -C "$REPO" rev-parse --verify "refs/heads/$branch^{commit}") || exit 2
s8=${sha:0:8}
base=$RTX_BASE
git -C "$REPO" merge-base --is-ancestor "$base" "$sha" || base=$(git -C "$REPO" merge-base "$base" "$sha")
mapfile -t b < <(REPO="$REPO" OUT="$OUT" bash "$HERE/rtx-bundle.sh" "$branch" "$base") || exit 2
bundle=${b[1]:?bundle}
list="$OUT/inst-$s8.txt"
echo "sha $sha" > "$list"

submit() { # name ram est command...
  local name=$1 ram=$2 est=$3; shift 3
  if "$J" submit --name "$name" --machine rtx --env any --ram "$ram" --est "$est" --lock coach-rtx -- "$@" >/dev/null; then
    echo "$name" >> "$list"; echo "  $name"
  else
    echo "  $name: REFUSED by job submit" >&2; exit 2
  fi
}

echo "Windows ARM64 installer of $branch at $sha (bundle $(stat -c %s "$bundle") bytes, base ${base:0:8})"
submit "coach-inst-$s8-sync$T" 1G 3m bash /mnt/c/yt-coach/tools/rtx-job.sh sync "$sha" "$bundle"
submit "coach-inst-$s8-stage$T" 2G 6m bash /mnt/c/yt-coach/repo/plans/coach/tools/rtx/rtx-installer.sh stage "$sha"
"$J" wait "coach-inst-$s8-stage$T" --timeout 8m >/dev/null 2>&1
code=$?
if [ "$code" = 124 ]; then
  echo "the stage is still queued or running (gates hold coach-rtx). When it has passed:"
  echo "  bash $HERE/installer-rtx.sh --build $s8"
  exit 0
fi
if [ "$code" != 0 ]; then
  "$J" logs "coach-inst-$s8-stage$T" -n 30
  echo "FAIL installer $sha stage (job exit $code)"
  exit 1
fi
submit_build "$sha"
