#!/bin/bash
# Leg rtx4, DGX side: the click-jitter probe's quiet-machine runs, made on the RTX through jobq.
# One RTX job at a time (--lock coach-rtx), each waited for before the next is submitted, so this
# never holds more than one job in the queue.
#
#   probe-rtx.sh build <sha8>        copy rtx-probe.sh / rtx-probe.ps1 to C:\yt-coach\tools, build the
#                                    probe at <sha8> in C:\yt-coach\probe-wt (the clone must have <sha8>:
#                                    a gates-rtx.sh sync brings it)
#   probe-rtx.sh runs <sha8> <pass>  the five runs in order, one job each, 60 s, --volume 0:
#                                    baseline, hear, hear-song, jam, song
#   probe-rtx.sh one <sha8> <pass> <label> [flags...]   one run
#
# Job names: ${PREFIX:-coach-rtx4}-probe-<label>-<pass>. A job's output: job logs <name> -n 40.
set -u
J=/home/dgx-delgado/.local/bin/job
T="$(cd "$(dirname "$0")" && pwd)"
P="${PREFIX:-coach-rtx4}"

wait_job() {
  local code
  while true; do
    "$J" wait "$1" --timeout 9m >/dev/null 2>&1
    code=$?
    [ "$code" -ne 124 ] && break
  done
  echo "== $1 exit $code"
  "$J" logs "$1" -n 40 | grep -E '^(mode|p50|p99|max|dropouts|missed beats|allocations|frees|callback heap|dropped beats|silent seeks|starts as fresh|PASS|FAIL|SKIP|stderr)'
  return "$code"
}

one() {
  local sha="$1" pass="$2" label="$3"
  shift 3
  local name="$P-probe-$label-$pass"
  "$J" submit --priority low --setenv JOBQ_PROJECT=yames --name "$name" --machine rtx --env any --ram 2G --est 4m --lock coach-rtx -- \
    bash /mnt/c/yt-coach/tools/rtx-probe.sh run "$sha" "$label-$pass" "$@" >/dev/null || return 2
  wait_job "$name"
}

case "${1:-}" in
  build)
    sha="${2:?sha}"
    name="$P-probe-build-$sha"
    "$J" submit --priority low --setenv JOBQ_PROJECT=yames --name "$name" --machine rtx --env any --ram 10G --est 20m --lock coach-rtx -- \
      bash -c 'renice -n 19 $$ >/dev/null; cd /mnt/c/yt-coach && /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q dgx:$1/rtx-probe.sh dgx:$1/rtx-probe.ps1 tools/ && bash tools/rtx-probe.sh build $2' _ "$T" "$sha" >/dev/null || exit 2
    wait_job "$name"
    ;;
  runs)
    sha="${2:?sha}"; pass="${3:?pass}"
    one "$sha" "$pass" baseline --no-llm
    one "$sha" "$pass" hear --no-llm --hear-take
    one "$sha" "$pass" hear-song --no-llm --hear-take --song-loop --song-take
    one "$sha" "$pass" jam --no-llm --jam-swap --jam-move --jam-take
    one "$sha" "$pass" song --no-llm --song-loop --song-take
    ;;
  one)
    sha="${2:?sha}"; pass="${3:?pass}"; label="${4:?label}"
    shift 4
    one "$sha" "$pass" "$label" "$@"
    ;;
  *)
    echo "usage: probe-rtx.sh build <sha8> | runs <sha8> <pass> | one <sha8> <pass> <label> [flags...]"; exit 2
    ;;
esac
