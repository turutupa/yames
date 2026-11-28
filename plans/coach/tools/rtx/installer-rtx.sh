#!/bin/bash
# DGX side, leg win1: the Windows ARM64 installer of a branch, built on the RTX through jobq.
#
#   bash plans/coach/tools/rtx/installer-rtx.sh <branch>               submit tools + prep + build, print the names
#   bash plans/coach/tools/rtx/installer-rtx.sh --summary <sha8>        state and result line of each job
#   bash plans/coach/tools/rtx/installer-rtx.sh --look <branch> [sha]   one read-only look (gate clone HEAD and
#                                                                       tracked changes; whether <sha> resolves there)
#
# Jobs, all on the lock coach-rtx-build (one at a time, in this order; TAG=<x> adds "-<x>" to every name):
#   coach-inst-<sha8>-tools  scp.exe of rtx-installer.sh/.ps1 (as at the sha) into C:\yt-coach\build-tools\
#   coach-inst-<sha8>-prep   rtx-installer.sh prep: the bundle into the BUILD clone C:\yt-coach\build-repo
#   coach-inst-<sha8>-build  rtx-installer.sh build: build-windows-arm64.ps1 (6 min warm or cold-ish; 10G)
# Nothing here takes coach-rtx and nothing writes the gate clone C:\yt-coach\repo (its HEAD is printed
# before and after, read-only): gates keep running beside the installer, memory allowing.
# The build's last line: PASS installer <sha> <file> <bytes> <SHA-256> (<min> min) | FAIL installer <sha> <reason>
# Follow: job wait coach-inst-<sha8>-build --timeout 9m (124 = still running); job logs <name> -n 60
#
# For scripts/publish-beta-local.sh (env knobs; none set = the coach flow above, unchanged):
#   BETA_VERSION=X.Y.Z-beta.N  the build is a beta-channel build (build-windows-arm64.ps1 -BetaVersion)
#   STABLE=1                   the build is the stable version/endpoint (-Stable)
#   TOOLS_SHA=<sha>            take rtx-installer.sh/.ps1 AND scripts/build-windows-arm64.ps1 + beta-feed.mjs
#                              from this commit and build with that script (-OwnScript), so an older commit
#                              can be built as a beta
#   installer-rtx.sh --fetch <sha8> <file> <dgx-dir>   one more job on the same lock: scp <file> from the
#                              drop folder to <dgx-dir> on the DGX (under /home/dgx-delgado/scratch/)
set -u
J=/home/dgx-delgado/.local/bin/job
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${OUT:-/home/dgx-delgado/scratch/yt-coach/rtx}
REPO=${REPO:-/home/dgx-delgado/yames-coach-build}
# a commit the build clone has (it was cloned from the gate clone, which has it)
RTX_BASE=${RTX_BASE:-e9f638957c5ac58c4303f1f7eb3bfff4ac73727a}
T=${TAG:+-$TAG}
LOCK=coach-rtx-build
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

usage() { echo "usage: installer-rtx.sh <branch> | --summary <sha8> | --look <branch> [probe-sha] | --fetch <sha8> <file> <dgx-dir>"; exit 2; }
mode=build
case "${1:-}" in
  --summary) summary "${2:?sha8}"; exit 0 ;;
  --fetch)
    s8=${2:?sha8}; name=${3:?file}; dest=${4:?dgx-dir}
    list="$OUT/inst-$s8.txt"
    [ -f "$list" ] || { echo "no job list $list (build first)"; exit 2; }
    sha=$(sed -n 's/^sha //p' "$list" | head -1)
    mkdir -p "$dest"
    if "$J" submit --priority low --setenv JOBQ_PROJECT=yames --name "coach-inst-$s8-fetch$T" --machine rtx --env any \
        --ram 1G --est 2m --lock "$LOCK" --cwd /mnt/c/yt-coach -- \
        bash /mnt/c/yt-coach/build-tools/rtx-installer.sh fetch "$sha" "$name" "$dest" >/dev/null; then
      echo "coach-inst-$s8-fetch$T" >> "$list"; echo "  coach-inst-$s8-fetch$T"
    else
      echo "  coach-inst-$s8-fetch$T: REFUSED by job submit" >&2; exit 2
    fi
    exit 0 ;;
  --look) mode=look; shift ;;
  ''|-*) usage ;;
esac

branch=${1:-}; [ -n "$branch" ] || usage
sha=$(git -C "$REPO" rev-parse --verify "refs/heads/$branch^{commit}") || exit 2
s8=${sha:0:8}
dir="$OUT/inst-$s8"
mkdir -p "$dir"
tsha=${TOOLS_SHA:-$sha}
for f in rtx-installer.sh rtx-installer.ps1; do
  git -C "$REPO" show "$tsha:plans/coach/tools/rtx/$f" > "$dir/$f" || { echo "no $f at ${tsha:0:8}"; exit 2; }
done
tools=("dgx:$dir/rtx-installer.sh" "dgx:$dir/rtx-installer.ps1")
build_args=()
if [ -n "${TOOLS_SHA:-}" ]; then
  for f in build-windows-arm64.ps1 beta-feed.mjs; do
    git -C "$REPO" show "$tsha:scripts/$f" > "$dir/$f" || { echo "no scripts/$f at ${tsha:0:8}"; exit 2; }
    tools+=("dgx:$dir/$f")
  done
  build_args+=(--own-script)
fi
if [ -n "${BETA_VERSION:-}" ]; then
  [ -z "${STABLE:-}" ] || { echo "BETA_VERSION and STABLE are exclusive"; exit 2; }
  [[ "$BETA_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+-beta\.[0-9]+$ ]] || { echo "BETA_VERSION must be X.Y.Z-beta.N"; exit 2; }
  build_args+=(--beta "$BETA_VERSION")
elif [ -n "${STABLE:-}" ]; then
  build_args+=(--stable)
fi
list="$OUT/inst-$s8.txt"
[ -f "$list" ] || echo "sha $sha" > "$list"

submit() { # name ram est command...
  local name=$1 ram=$2 est=$3; shift 3
  if "$J" submit --priority low --setenv JOBQ_PROJECT=yames --name "$name" --machine rtx --env any --ram "$ram" --est "$est" --lock "$LOCK" \
      --cwd /mnt/c/yt-coach -- "$@" >/dev/null; then
    echo "$name" >> "$list"; echo "  $name"
  else
    echo "  $name: REFUSED by job submit" >&2; exit 2
  fi
}
copy_tools() {
  submit "coach-inst-$s8-tools$1" 1G 1m /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q \
    "${tools[@]}" build-tools/
}

if [ "$mode" = look ]; then
  echo "read-only look on the RTX at $s8"
  copy_tools "-look$T"
  submit "coach-inst-$s8-look$T" 1G 1m bash /mnt/c/yt-coach/build-tools/rtx-installer.sh look "$sha" ${2:-}
  echo "read: $J wait coach-inst-$s8-look$T --timeout 9m; $J logs coach-inst-$s8-look$T -n 20"
  exit 0
fi

base=$RTX_BASE
git -C "$REPO" merge-base --is-ancestor "$base" "$sha" || base=$(git -C "$REPO" merge-base "$base" "$sha")
mapfile -t b < <(REPO="$REPO" OUT="$OUT" bash "$HERE/rtx-bundle.sh" "$branch" "$base") || exit 2
bundle=${b[1]:?bundle}
echo "Windows ARM64 installer of $branch at $sha (bundle $(stat -c %s "$bundle") bytes, base ${base:0:8})"
copy_tools "$T"
submit "coach-inst-$s8-prep$T" 2G 3m bash /mnt/c/yt-coach/build-tools/rtx-installer.sh prep "$sha" "$bundle"
submit "coach-inst-$s8-build$T" 10G 15m bash /mnt/c/yt-coach/build-tools/rtx-installer.sh build "$sha" ${build_args[@]+"${build_args[@]}"}
echo "follow: $J wait coach-inst-$s8-build$T --timeout 9m   (124 = still running)"
echo "read:   bash $HERE/installer-rtx.sh --summary $s8"
