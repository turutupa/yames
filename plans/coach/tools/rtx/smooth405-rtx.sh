#!/usr/bin/env bash
# Leg smooth405 (session 15): read-only looks on the RTX for smooth.spec.ts:405.
# Runs in the RTX's WSL from C:\yt-coach\tools\ (copied there by the job that runs it).
# Writes nothing outside C:\yt-coach\ (only C:\yt-coach\tmp\smooth405\ and its own logs).
#   smooth405-rtx.sh look           old gate logs around the failure, the clone's state, the vite cache
#   smooth405-rtx.sh traces <dir>   list a Playwright --output dir under C:\yt-coach\tmp\smooth405\
set -u
renice -n 19 $$ >/dev/null 2>&1
G=/mnt/c/yt-coach/logs/gates
R=/mnt/c/yt-coach/repo
case "${1:-}" in
  look)
    echo "== gate logs naming layout"
    ls -la "$G" | grep -i "layout" | tail -n 30
    for f in "$G"/layout-5c4c8ae8*.log "$G"/layout-93f58ce7*.log; do
      [ -f "$f" ] || continue
      echo "== $f ($(wc -l < "$f") lines)"
      head -n 3 "$f"
      echo "-- lines naming smooth.spec"
      grep -n "smooth.spec" "$f" | tail -n 40
      echo "-- the failure's block"
      grep -n -A 40 "1) \[chromium\] .*smooth.spec.ts:405" "$f" | head -n 70
      echo "-- webserver / vite lines"
      grep -n -i "WebServer\|optimiz\|reload\|vite\|EADDR\|ECONN" "$f" | head -n 30
    done
    echo "== clone"
    git -C "$R" --no-optional-locks log -1 --format='%H %cd' 2>&1
    git -C "$R" --no-optional-locks status --porcelain --untracked-files=no 2>&1 | head -n 5
    git -C "$R" --no-optional-locks rev-parse --verify --quiet 'bac25048^{commit}' 2>&1 || echo "bac25048 not in the clone"
    echo "== vite cache"
    ls -la "$R/.layout-cache" "$R/.layout-cache/desktop" 2>&1 | head -n 20
    ls "$R/.layout-cache/desktop/deps" 2>&1 | grep -i "three\|_metadata" | head
    grep -o '"browserHash": *"[^"]*"\|"hash": *"[^"]*"' "$R/.layout-cache/desktop/deps/_metadata.json" 2>&1 | head -n 3
    grep -c '"three' "$R/.layout-cache/desktop/deps/_metadata.json" 2>&1
    echo "== test-results naming smooth"
    ls -d "$R"/test-results/*smooth* 2>&1 | head -n 20
    echo "== free"
    free -m | head -n 2
    ;;
  traces)
    d="/mnt/c/yt-coach/tmp/smooth405/${2:?dir}"
    find "$d" -maxdepth 3 2>&1 | head -n 60
    ;;
  exp)
    # exp <label> <sha> <layout gate words...>: one layout gate through the delivery's own
    # rtx-job.sh / rtx-gate.ps1 (unchanged), Playwright's output (traces of failures) in
    # C:\yt-coach\tmp\smooth405\<label>, Vite's own output in the log (DEBUG=pw:webserver),
    # then the traces copied back to the DGX's /tmp/coach-smooth405/<label>/.
    label=${2:?label}; sha=${3:?sha}; shift 3
    echo "== the old shard-4 log, lines 84-100"
    sed -n '84,100p' "$G/layout-5c4c8ae8-213223.log"
    out="/mnt/c/yt-coach/tmp/smooth405/$label"
    mkdir -p "$out"
    export DEBUG=pw:webserver WSLENV="${WSLENV:+$WSLENV:}DEBUG/u"
    bash /mnt/c/yt-coach/tools/rtx-job.sh gate layout "$sha" "$@" "--output=C:/yt-coach/tmp/smooth405/$label"
    code=$?
    log=$(ls -t "$G"/layout-"${sha:0:8}"-*.log | head -n 1)
    echo "== $log"
    grep -n "smooth.spec.ts:\(388\|405\)" "$log" | head -n 12
    echo "-- vite: $(grep -c "pw:webserver" "$log") lines; those that say something"
    grep -n "pw:webserver" "$log" | grep -i "optimiz\|reload\|error\|warn\|outdated\|new dep\|hmr" | cut -c1-240 | head -n 30
    echo "-- the run's summary"
    grep -n "^\s\+[0-9]\+ \(passed\|failed\|flaky\|skipped\)" "$log"
    echo "-- traces"
    find "$out" -name "*.zip" 2>&1 | head -n 10
    i=0
    for z in $(find "$out" -name "trace.zip"); do
      i=$((i + 1))
      t=$(basename "$(dirname "$z")" | cut -c1-60)
      cp "$z" "/mnt/c/yt-coach/tmp/smooth405/$label-$i.zip"
      (cd /mnt/c/yt-coach/tmp/smooth405 && /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q "$label-$i.zip" "dgx:/tmp/coach-smooth405/" && echo "copied $label-$i.zip ($t)")
    done
    git -C "$R" --no-optional-locks status --porcelain --untracked-files=no 2>&1 | head -n 5
    exit $code
    ;;
  pw)
    # pw <label> <sha> <playwright words...>: smooth405-pw.ps1 (copied beside this script), then
    # the log's summary, the 388/405 lines, Vite's lines that say something, and the traces copied back.
    label=${2:?label}; sha=${3:?sha}; shift 3
    cd /mnt/c/yt-coach || exit 2
    /mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass \
      -File 'C:\yt-coach\tools\smooth405-pw.ps1' -Label "$label" -Sha "$sha" -Extra "$*"
    code=$?
    log="/mnt/c/yt-coach/logs/smooth405/$label.log"
    echo "== $log ($(wc -l < "$log") lines)"
    head -n 3 "$log"
    echo "-- tests"
    grep -n "^\s*\(ok\|x\|-\|✓\|✘\) \+[0-9]\+ " "$log" | cut -c1-200 | tail -n 40
    echo "-- probe lines"
    grep "PROBE2\? " "$log" | head -n 40
    echo "-- summary"
    grep -n "^\s\+[0-9]\+ \(passed\|failed\|flaky\|skipped\)\|Error: \|Test timeout" "$log" | head -n 12
    echo "-- vite: $(grep -c "pw:webserver" "$log") lines; those that say something"
    grep -n "pw:webserver" "$log" | grep -v "connected\|Local:\|Network:\|press h\|ready in\|VITE v" | cut -c1-240 | head -n 40
    out="/mnt/c/yt-coach/tmp/smooth405/$label"
    if [ -f "$out/results.json" ]; then
      cp "$out/results.json" "/mnt/c/yt-coach/tmp/smooth405/$label-results.json"
      (cd /mnt/c/yt-coach/tmp/smooth405 && /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q "$label-results.json" "dgx:/tmp/coach-smooth405/" && echo "copied $label-results.json")
    fi
    i=0
    for z in $(find "$out" -name "trace.zip" 2>/dev/null); do
      i=$((i + 1))
      cp "$z" "/mnt/c/yt-coach/tmp/smooth405/$label-$i.zip"
      (cd /mnt/c/yt-coach/tmp/smooth405 && /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q "$label-$i.zip" "dgx:/tmp/coach-smooth405/" && echo "copied $label-$i.zip ($(basename "$(dirname "$z")" | cut -c1-70))")
    done
    exit $code
    ;;
  grepgate)
    # grepgate <sha8> <regex>: the matching lines of every layout gate log of that sha, newest last
    for f in $(ls -tr "$G"/layout-"${2:?sha8}"-*.log); do
      echo "== $f"
      grep -n "${3:?regex}" "$f" | cut -c1-220 | head -n 10
      tail -n 1 "$f"
    done
    ;;
  *) echo "usage: smooth405-rtx.sh look | traces <dir> | exp <label> <sha> <gate words...> | pw <label> <sha> <pw words...> | grepgate <sha8> <regex>"; exit 2 ;;
esac
