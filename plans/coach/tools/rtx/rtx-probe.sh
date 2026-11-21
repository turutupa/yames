#!/bin/bash
# Leg rtx4: the click-jitter probe on the RTX (Windows 11 ARM64). Runs inside the RTX's WSL,
# started by jobq (`job submit --machine rtx --env any --lock coach-rtx ...`). Everything it
# writes is under C:\yt-coach\ (/mnt/c/yt-coach). Hidden PowerShell throughout.
#
#   rtx-probe.sh build <sha>                   release build of click-jitter-probe (no LLM feature) in the
#                                              SECOND checkout C:\yt-coach\probe-wt (a worktree of the coach's
#                                              clone, made on first use), target C:\yt-coach\target, BelowNormal;
#                                              binary -> C:\yt-coach\bin\click-jitter-probe-<sha8>.exe.
#                                              C:\yt-coach\repo is never moved.
#   rtx-probe.sh run <sha> <label> [flags...]  one 60 s run of that binary, --volume 0, default output device,
#                                              NOT lowered in priority; skipped (exit 3) unless the CPU is under
#                                              25 % averaged over 10 s. Prints the probe's summary and exit code.
#
# Separate from rtx-job.sh on purpose: other legs copy rtx-job.sh over C:\yt-coach\tools, and these
# two files are copied only by the probe's own build job.
set -u
W=/mnt/c/yt-coach
SYS=/mnt/c/Windows/System32
PS="$SYS/WindowsPowerShell/v1.0/powershell.exe"
mkdir -p "$W/logs/probe" "$W/bin" "$W/tmp"
cd "$W" || exit 2

ps() { "$PS" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File 'C:\yt-coach\tools\rtx-probe.ps1' "$@"; }

case "${1:-}" in
  build)
    renice -n 19 $$ >/dev/null 2>&1
    [ -n "${2:-}" ] || { echo "FAIL build: usage build <sha>"; exit 2; }
    ps -Step build -Sha "$2"
    ;;
  run)
    sha=${2:-}; label=${3:-}
    [ -n "$sha" ] && [ -n "$label" ] || { echo "FAIL run: usage run <sha> <label> [probe flags]"; exit 2; }
    shift 3
    # the flags travel as one string (PowerShell -File takes no array); none = plain click
    args=(-Step run -Sha "$sha" -Label "$label")
    [ -n "$*" ] && args+=(-ProbeArgs "$*")
    ps "${args[@]}"
    ;;
  *)
    echo "usage: rtx-probe.sh build <sha> | run <sha> <label> [probe flags...]"; exit 2
    ;;
esac
