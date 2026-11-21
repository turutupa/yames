#!/bin/bash
# The RTX side of the coach build's gate jobs. Runs inside the RTX's WSL, started by jobq
# (`job submit --machine rtx --env any ... -- bash /mnt/c/yt-coach/tools/rtx-job.sh ...`).
# Everything it writes is under C:\yt-coach\ (/mnt/c/yt-coach). Low priority throughout:
# nice 19 here, BelowNormal for the Windows processes (the .ps1 scripts set it themselves).
#
#   rtx-job.sh check                         interop, scp, Windows tools (read-only)
#   (copying these scripts to C:\yt-coach\tools is NOT a mode of this script: Windows cannot
#    overwrite the file bash is running. See README.md, line 0.)
#   rtx-job.sh sync <sha> <dgx-bundle-path>  copy the bundle from the DGX, fetch it, check <sha> out (detached) in C:\yt-coach\repo
#   rtx-job.sh gate <tsc|vitest|build|rust-lib|paths-check|layout> <sha> [specs... | --shard i/n]
#                                            one gate in C:\yt-coach\repo at <sha> (checked out first if needed)
#   rtx-job.sh setup <look|owner-look|clone|owner-undo|npm-install|pw-install|versions>   rtx3's one-off steps
#
# The DGX is reached only through the Windows side's existing ssh config (host `dgx`, the one
# dgx-run uses), with scp in batch mode: no prompts, no new keys.
set -u
renice -n 19 $$ >/dev/null 2>&1
W=/mnt/c/yt-coach
SYS=/mnt/c/Windows/System32
PS="$SYS/WindowsPowerShell/v1.0/powershell.exe"
SCP="$SYS/OpenSSH/scp.exe"
mkdir -p "$W/logs/gates" "$W/bundles" "$W/tools"
# Windows processes need a Windows current directory.
cd "$W" || exit 2

ps() { "$PS" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$@"; }

case "${1:-}" in
  check)
    echo "WSL_INTEROP=${WSL_INTEROP:-unset}"
    ls -la "$PS" "$SCP"
    "$SYS/cmd.exe" /c "ver"
    ps 'C:\yt-coach\tools\rtx-gate.ps1' -Step check
    ;;
  sync)
    sha=${2:-}; src=${3:-}
    [ -n "$sha" ] && [ -n "$src" ] || { echo "FAIL sync: usage sync <sha> <dgx-bundle-path>"; exit 2; }
    t0=$(date +%s)
    "$SCP" -B -q "dgx:$src" bundles/sync.bundle || { echo "FAIL sync: scp of the bundle exit $?"; exit 3; }
    echo "bundle copied in $(( $(date +%s) - t0 )) s, $(stat -c %s bundles/sync.bundle) bytes"
    ps 'C:\yt-coach\tools\rtx-sync.ps1' -Sha "$sha" -Bundle 'C:\yt-coach\bundles\sync.bundle'
    ;;
  gate)
    [ -n "${2:-}" ] || { echo "FAIL gate: which step?"; exit 2; }
    step=$2; sha=${3:-}
    shift 3 2>/dev/null || shift $#
    # layout's specs / --shard i/n travel as one string (PowerShell -File takes no array);
    # an empty string argument is dropped by -File, so empty ones are not passed at all
    args=(-Step "$step")
    [ -n "$sha" ] && args+=(-Sha "$sha")
    [ -n "$*" ] && args+=(-Extra "$*")
    ps 'C:\yt-coach\tools\rtx-gate.ps1' "${args[@]}"
    ;;
  setup)
    [ -n "${2:-}" ] || { echo "FAIL setup: which step?"; exit 2; }
    ps 'C:\yt-coach\tools\rtx-setup.ps1' -Step "$2"
    ;;
  *)
    echo "usage: rtx-job.sh check | sync <sha> <dgx-bundle> | gate <step> [sha] [layout args] | setup <step>"; exit 2
    ;;
esac
