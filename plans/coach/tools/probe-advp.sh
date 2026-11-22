#!/usr/bin/env bash
# advp (session 12): the click-jitter probe with the advice card's relevance
# check firing (`--advice-check`), on the DGX. Pattern: probe-rg1.sh.
#
#   export the checks (from the TypeScript source, at run time; light):
#     bash probe-advp.sh export [sets]          # default en-10,en-9
#       -> /tmp/coach-advp/checks/requests.jsonl (+ items.json, run.json)
#   build + the probe's unit tests (through run.sh, shared lock):
#     job submit --name coach-advp-build-<cpu|cuda> --ram 12G --est 25m --cwd <wt> -- \
#       bash .../run.sh bash <wt>/plans/coach/tools/probe-advp.sh build <cpu|cuda>
#   run (NOT through run.sh: takes /tmp/coach-heavy.lock alone with flock -x,
#   then waits for the 1-minute load to fall under 6, up to 30 min, else skips):
#     bash probe-advp.sh run <label> <cpu|cuda> <probe args...>
#
# cpu  = --features coach-llm (rg1's DGX build; the app never sends a check
#        on a CPU build, so these rows are the worst case, not the product);
# cuda = --features coach-llm-cuda-eval with YAMES_LLM_GPU_LAYERS=99 (eval
#        only, never shipped: the DGX has CUDA and no Vulkan headers; it is
#        the GPU the checks were measured on in adv9b / adv9c).
#
# Each run samples the probe's VmRSS / VmHWM once a second into
# /tmp/coach-advp/rss-<label>.csv and prints the peaks.
set -u
OUT=/tmp/coach-advp
WT="$(cd "$(dirname "$0")/../../.." && pwd)"
LOAD_MAX=6
WAIT_MIN=30
step="${1:-}"
mkdir -p "$OUT"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/1000}"
export PATH="$HOME/.cargo/bin:$HOME/.nvm/versions/node/v20.15.1/bin:$PATH"

load1() { cut -d' ' -f1 /proc/loadavg; }

features_of() {
  case "$1" in
    cpu) echo coach-llm ;;
    cuda) echo coach-llm-cuda-eval ;;
    *) echo "backend must be cpu or cuda" >&2; exit 2 ;;
  esac
}

case "$step" in
  export)
    sets="${2:-en-10,en-9}"
    node "$WT/scripts/advice-relevance-eval.mjs" items --out "$OUT/checks" --sets "$sets" || exit 2
    echo "[advp] exported at $(git -C "$WT" rev-parse --short HEAD): $(wc -l < "$OUT/checks/requests.jsonl") requests ($sets)"
    ;;
  build)
    be="${2:-}"
    feat="$(features_of "$be")"
    export CFLAGS='-std=gnu11 -Wno-implicit-function-declaration'
    export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$HOME/.target-coach}"
    if [ "$be" = cuda ]; then
      export CUDACXX=/usr/local/cuda/bin/nvcc CUDA_PATH=/usr/local/cuda CUDAARCHS=121
    fi
    cd "$WT" || exit 2
    cargo test --release --manifest-path src-tauri/Cargo.toml --features "$feat" --bin click-jitter-probe || exit 1
    cargo build --release --manifest-path src-tauri/Cargo.toml --features "$feat" --bin click-jitter-probe || exit 2
    cp "$CARGO_TARGET_DIR/release/click-jitter-probe" "$OUT/click-jitter-probe-$be" || exit 2
    echo "[advp] built $(git rev-parse --short HEAD) ($feat) into $OUT/click-jitter-probe-$be"
    ;;
  run)
    label="${2:-}"
    be="${3:-}"
    if [ -z "$label" ] || [ -z "$be" ]; then echo "run needs a label and cpu|cuda" >&2; exit 2; fi
    features_of "$be" > /dev/null
    shift 3
    if [ -e /tmp/yames-dgx-yield ]; then echo "YIELD: /tmp/yames-dgx-yield exists" >&2; exit 75; fi
    log="$OUT/probe-$label.log"
    echo "[advp] $label waiting for the exclusive lock, load $(load1)"
    flock -x -w 3600 /tmp/coach-heavy.lock bash "$0" inner "$label" "$be" "$@" > "$log" 2>&1
    code=$?
    grep -E '^\[advp\]|advice checks from|mode  |model load|generations|advice checks|check ms|p50|p99|^max  |missed|allocations|frees|dropped|PASS|FAIL|SKIPPED' "$log"
    exit "$code"
    ;;
  inner)
    label="$2"
    be="$3"
    shift 3
    bin="$OUT/click-jitter-probe-$be"
    if [ "$be" = cuda ]; then export YAMES_LLM_GPU_LAYERS=99; fi
    waited=0
    while ! awk -v l="$(load1)" -v m="$LOAD_MAX" 'BEGIN{exit !(l < m)}'; do
      if [ "$waited" -ge "$WAIT_MIN" ]; then
        echo "[advp] $label SKIPPED: load $(load1) after ${WAIT_MIN} min (needs < ${LOAD_MAX}); no run on a busy machine"
        exit 3
      fi
      echo "[advp] $label load $(load1) >= ${LOAD_MAX}, waiting (minute ${waited})"
      timeout 60 tail -f /dev/null
      waited=$((waited + 1))
    done
    echo "[advp] $label start load $(cut -d' ' -f1-3 /proc/loadavg) at $(date +%H:%M:%S): $be $*"
    timeout 900 "$bin" "$@" &
    tpid=$!
    ppid_=""
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      ppid_="$(pgrep -P "$tpid" | head -n1)"
      [ -n "$ppid_" ] && break
      timeout 0.2 tail -f /dev/null
    done
    csv="$OUT/rss-$label.csv"
    echo "t_s,vmrss_kb,vmhwm_kb" > "$csv"
    t=0
    while kill -0 "$tpid" 2>/dev/null; do
      if [ -n "$ppid_" ] && [ -r "/proc/$ppid_/status" ]; then
        awk -v t="$t" '/^VmRSS/{r=$2}/^VmHWM/{h=$2}END{if(r!="")print t","r","h}' "/proc/$ppid_/status" >> "$csv"
      fi
      timeout 1 tail -f /dev/null
      t=$((t + 1))
    done
    wait "$tpid"
    code=$?
    echo "[advp] $label exit $code end load $(cut -d' ' -f1-3 /proc/loadavg) at $(date +%H:%M:%S)"
    awk -F, 'NR>1{if($2>r)r=$2;h=$3}END{printf "[advp] rss peak %.0f MiB, VmHWM %.0f MiB, %d samples\n",r/1024,h/1024,NR-1}' "$csv"
    exit "$code"
    ;;
  *)
    echo "usage: probe-advp.sh export [sets] | build <cpu|cuda> | run <label> <cpu|cuda> <probe args...>" >&2
    exit 2
    ;;
esac
