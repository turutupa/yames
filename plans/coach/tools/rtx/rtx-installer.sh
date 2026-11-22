#!/bin/bash
# Leg win1, RTX WSL side: the Windows ARM64 installer of the coach build. Started by jobq
# (`job submit --machine rtx --env any ...`); the Windows side is rtx-installer.ps1, hidden.
# Everything it writes is under C:\yt-coach\, plus the installer file added to the owner's drop
# folder C:\Users\delgado\Desktop\yames-test\ (nothing there is deleted or changed).
#
#   rtx-installer.sh stage <sha>   lock coach-rtx, minutes. Run from the GATE clone after a sync:
#                                  bash /mnt/c/yt-coach/repo/plans/coach/tools/rtx/rtx-installer.sh stage <sha>
#                                  copies this script and the .ps1 (as at <sha>) to C:\yt-coach\build-tools\,
#                                  refreshes C:\yt-coach\tools\ where it differs, brings the build clone
#                                  C:\yt-coach\build-repo to <sha> (detached) with node_modules copied in.
#   rtx-installer.sh build <sha>   lock coach-rtx-build, 20-40 min cold. Run from build-tools:
#                                  bash /mnt/c/yt-coach/build-tools/rtx-installer.sh build <sha>
#                                  scripts\build-windows-arm64.ps1 in the build clone, BelowNormal, hidden.
# Last line: PASS ... / FAIL installer <sha> <reason>. Logs: C:\yt-coach\logs\installer\.
set -u
renice -n 19 $$ >/dev/null 2>&1
W=/mnt/c/yt-coach
PS=/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe
mkdir -p "$W/logs/installer" "$W/build-tools"
# Windows processes need a Windows current directory.
cd "$W" || exit 2

step=${1:-}; sha=${2:-}
case "$step" in
  stage) ps1='C:\yt-coach\repo\plans\coach\tools\rtx\rtx-installer.ps1' ;;
  build) ps1='C:\yt-coach\build-tools\rtx-installer.ps1' ;;
  *) echo "usage: rtx-installer.sh stage|build <sha>"; exit 2 ;;
esac
[ -n "$sha" ] || { echo "FAIL installer ?: usage rtx-installer.sh $step <sha>"; exit 2; }
"$PS" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "$ps1" -Step "$step" -Sha "$sha"
