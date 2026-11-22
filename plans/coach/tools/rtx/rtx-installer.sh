#!/bin/bash
# Leg win1, RTX WSL side: the Windows ARM64 installer of the coach build. Started by jobq
# (`job submit --machine rtx --env any --lock coach-rtx-build ...`); the Windows side is rtx-installer.ps1,
# hidden. It runs from C:\yt-coach\build-tools\, where the job before it (`coach-inst-<sha8>-tools`, a plain
# scp.exe) put this script and the .ps1 as they are at the sha.
# Everything it writes is under C:\yt-coach\ (build-tools, bundles\build.bundle, build-repo, tgt-inst,
# logs\installer, tmp\inst), plus the installer file added to the owner's drop folder
# C:\Users\delgado\Desktop\yames-test\ (nothing there is deleted or changed).
# THE GATE CLONE C:\yt-coach\repo IS NEVER WRITTEN (not its HEAD, tree, refs or index).
#
#   rtx-installer.sh look <sha> [probe-sha]     read-only: gate clone HEAD / tracked changes, build clone HEAD
#   rtx-installer.sh prep <sha> <dgx-bundle>    scp the bundle to C:\yt-coach\bundles\build.bundle, fetch it into
#                                               the build clone C:\yt-coach\build-repo, checkout --detach <sha>,
#                                               node_modules in place
#   rtx-installer.sh build <sha>                scripts\build-windows-arm64.ps1 in the build clone, BelowNormal
# Last line: PASS ... / FAIL installer <sha> <reason>. Logs: C:\yt-coach\logs\installer\.
set -u
renice -n 19 $$ >/dev/null 2>&1
W=/mnt/c/yt-coach
SYS=/mnt/c/Windows/System32
PS="$SYS/WindowsPowerShell/v1.0/powershell.exe"
SCP="$SYS/OpenSSH/scp.exe"
mkdir -p "$W/logs/installer" "$W/build-tools" "$W/bundles"
# Windows processes need a Windows current directory.
cd "$W" || exit 2
ps() { "$PS" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File 'C:\yt-coach\build-tools\rtx-installer.ps1' "$@"; }

step=${1:-}; sha=${2:-}
[ -n "$sha" ] || { echo "usage: rtx-installer.sh look|prep|build <sha> [...]"; exit 2; }
case "$step" in
  look)
    if [ -n "${3:-}" ]; then ps -Step look -Sha "$sha" -Probe "$3"; else ps -Step look -Sha "$sha"; fi
    ;;
  prep)
    src=${3:-}
    [ -n "$src" ] || { echo "FAIL installer $sha prep: usage prep <sha> <dgx-bundle-path>"; exit 2; }
    t0=$(date +%s)
    "$SCP" -B -q "dgx:$src" bundles/build.bundle || { echo "FAIL installer $sha prep: scp of the bundle exit $?"; exit 3; }
    echo "bundle copied in $(( $(date +%s) - t0 )) s, $(stat -c %s bundles/build.bundle) bytes"
    ps -Step prep -Sha "$sha" -Bundle 'C:\yt-coach\bundles\build.bundle'
    ;;
  build)
    ps -Step build -Sha "$sha"
    ;;
  *) echo "usage: rtx-installer.sh look|prep|build <sha> [...]"; exit 2 ;;
esac
