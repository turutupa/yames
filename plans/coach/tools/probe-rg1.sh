#!/usr/bin/env bash
# rg1 (session 10): the router's click-jitter probe runs and its memory / load
# time, CPU build, on the DGX. Measurements only.
#
#   build (through run.sh, shared lock):
#     job submit --name coach-rg1-build --ram 12G --est 25m --cwd <wt> -- \
#       bash .../run.sh bash /tmp/coach-rg1/rg1.sh build
#   sha (through run.sh):  bash /tmp/coach-rg1/rg1.sh sha
#   run (NOT through run.sh: takes /tmp/coach-heavy.lock alone with flock -x,
#   then waits for the 1-minute load to fall under 6, up to 30 min, else skips):
#     bash /tmp/coach-rg1/rg1.sh run <label> <probe args...>
#
# Each run samples the probe process's VmRSS / RssAnon / RssFile / VmHWM once a
# second into /tmp/coach-rg1/rss-<label>.csv and prints the peaks.
set -u
OUT=/tmp/coach-rg1
BIN="$OUT/click-jitter-probe"
LOAD_MAX=6
WAIT_MIN=30
step="${1:-}"
mkdir -p "$OUT"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/1000}"
export PATH="$HOME/.cargo/bin:$PATH"

load1() { cut -d' ' -f1 /proc/loadavg; }

case "$step" in
  build)
    export CFLAGS='-std=gnu11 -Wno-implicit-function-declaration'
    export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$HOME/.target-coach}"
    cargo build --release --manifest-path src-tauri/Cargo.toml --features coach-llm --bin click-jitter-probe || exit 2
    cp "$CARGO_TARGET_DIR/release/click-jitter-probe" "$BIN" || exit 2
    echo "[rg1] built $(git rev-parse --short HEAD) into $BIN"
    ;;
  sha)
    sha256sum /home/dgx-delgado/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf \
      /home/dgx-delgado/scratch/yames-c3b-models/Qwen3-8B-Q4_K_M.gguf \
      /home/dgx-delgado/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf
    ;;
  run)
    label="${2:-}"
    if [ -z "$label" ]; then echo "run needs a label" >&2; exit 2; fi
    shift 2
    if [ -e /tmp/yames-dgx-yield ]; then echo "YIELD: /tmp/yames-dgx-yield exists" >&2; exit 75; fi
    log="$OUT/probe-$label.log"
    echo "[rg1] $label waiting for the exclusive lock, load $(load1)"
    flock -x -w 3600 /tmp/coach-heavy.lock bash "$0" inner "$label" "$@" > "$log" 2>&1
    code=$?
    grep -E '^\[rg1\]|mode|model load|loads|generations|ask turns|p50|p99|^max  |missed|allocations|frees|dropped|PASS|FAIL|loaded in|SKIPPED' "$log"
    exit "$code"
    ;;
  inner)
    label="$2"
    shift 2
    waited=0
    while ! awk -v l="$(load1)" -v m="$LOAD_MAX" 'BEGIN{exit !(l < m)}'; do
      if [ "$waited" -ge "$WAIT_MIN" ]; then
        echo "[rg1] $label SKIPPED: load $(load1) after ${WAIT_MIN} min (needs < ${LOAD_MAX}); no run on a busy machine"
        exit 3
      fi
      echo "[rg1] $label load $(load1) >= ${LOAD_MAX}, waiting (minute ${waited})"
      timeout 60 tail -f /dev/null
      waited=$((waited + 1))
    done
    echo "[rg1] $label start load $(cut -d' ' -f1-3 /proc/loadavg) at $(date +%H:%M:%S): $*"
    timeout 900 "$BIN" "$@" &
    tpid=$!
    # The probe is timeout's child; find it.
    ppid_=""
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      ppid_="$(pgrep -P "$tpid" | head -n1)"
      [ -n "$ppid_" ] && break
      timeout 0.2 tail -f /dev/null
    done
    csv="$OUT/rss-$label.csv"
    echo "t_s,vmrss_kb,rssanon_kb,rssfile_kb,vmhwm_kb" > "$csv"
    t=0
    while kill -0 "$tpid" 2>/dev/null; do
      if [ -n "$ppid_" ] && [ -r "/proc/$ppid_/status" ]; then
        awk -v t="$t" '/^VmRSS/{r=$2}/^RssAnon/{a=$2}/^RssFile/{f=$2}/^VmHWM/{h=$2}END{if(r!="")print t","r","a","f","h}' "/proc/$ppid_/status" >> "$csv"
      fi
      timeout 1 tail -f /dev/null
      t=$((t + 1))
    done
    wait "$tpid"
    code=$?
    echo "[rg1] $label exit $code end load $(cut -d' ' -f1-3 /proc/loadavg) at $(date +%H:%M:%S)"
    awk -F, 'NR>1{if($2>r)r=$2;if($3>a)a=$3;if($4>f)f=$4;h=$5}END{printf "[rg1] rss peak %.0f MiB (anon %.0f, file %.0f), VmHWM %.0f MiB, %d samples\n",r/1024,a/1024,f/1024,h/1024,NR-1}' "$csv"
    exit "$code"
    ;;
  *)
    echo "usage: rg1.sh build | sha | run <label> <probe args...>" >&2
    exit 2
    ;;
esac
