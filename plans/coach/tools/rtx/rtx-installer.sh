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
#   rtx-installer.sh build <sha> [--beta X.Y.Z-beta.N | --stable] [--own-script]
#                                               scripts\build-windows-arm64.ps1 in the build clone, BelowNormal
#                                               (--own-script: build-tools\ copy of it; publish-beta-local.sh)
#   rtx-installer.sh fetch <sha> <file> <dgx-dir>  scp ONE installer from the drop folder to the DGX
#                                               (scp.exe -B, the existing `dgx` host); read-only here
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
[ -n "$sha" ] || { echo "usage: rtx-installer.sh look|prep|build|fetch <sha> [...]"; exit 2; }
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
    args=(-Step build -Sha "$sha")
    shift 2
    while [ $# -gt 0 ]; do
      case "$1" in
        --beta) [[ "${2:-}" =~ ^[0-9]+\.[0-9]+\.[0-9]+-beta\.[0-9]+$ ]] || { echo "FAIL installer $sha build: --beta X.Y.Z-beta.N"; exit 2; }
                args+=(-BetaVersion "$2"); shift 2 ;;
        --stable) args+=(-Stable); shift ;;
        --own-script) args+=(-OwnScript); shift ;;
        *) echo "FAIL installer $sha build: unknown option $1"; exit 2 ;;
      esac
    done
    ps "${args[@]}"
    ;;
  fetch)
    # One file the build copied into the owner's drop folder, sent to the DGX. Nothing here is opened or run.
    name=${3:-}; dest=${4:-}
    [[ "$name" =~ ^Yames_[0-9A-Za-z.+-]+_arm64-setup_[0-9a-f]+\.exe$ ]] || { echo "FAIL fetch $sha: bad file name [$name]"; exit 2; }
    [[ "$dest" =~ ^/home/dgx-delgado/scratch/[A-Za-z0-9._/-]+$ ]] && [[ "$dest" != *..* ]] || { echo "FAIL fetch $sha: bad DGX dir [$dest]"; exit 2; }
    drop=/mnt/c/Users/delgado/Desktop/yames-test
    [ -f "$drop/$name" ] || { echo "FAIL fetch $sha: no $name in the drop folder"; exit 3; }
    bytes=$(stat -c %s "$drop/$name"); sum=$(sha256sum "$drop/$name" | cut -d' ' -f1)
    cd "$drop" || exit 2
    "$SCP" -B -q "$name" "dgx:$dest/$name" || { echo "FAIL fetch $sha: scp exit $?"; exit 3; }
    echo "PASS fetch $name $bytes $sum"
    ;;
  *) echo "usage: rtx-installer.sh look|prep|build|fetch <sha> [...]"; exit 2 ;;
esac
