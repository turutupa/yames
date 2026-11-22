#!/bin/bash
# Leg rtxh (session 12): the RTX side of tonight's Vulkan runs. Runs inside the RTX's WSL, started by
# jobq (`job submit --machine rtx --env any --lock coach-rtx ... -- bash /mnt/c/yt-coach/tools/rtxh-rtx.sh ...`).
# Everything it writes is under C:\yt-coach\ (/mnt/c/yt-coach). Hidden PowerShell throughout.
# Copied to C:\yt-coach\tools by the `tools` job of rtxh-b2d.sh / rtxh-probe.sh (never by itself:
# Windows cannot overwrite the file bash is running).
#
#   rtxh-rtx.sh model <dgx-path> <name> <sha256> [<windows-candidate>...]
#       make C:\yt-coach\models\<name> the file with <sha256>: kept if already right; else copied from
#       the first candidate on the PC whose SHA-256 matches (e.g. C:\yt06models\Qwen3-4B-Q4_K_M.gguf,
#       read only); else pulled from the DGX with the Windows side's own `scp.exe -B` (host `dgx`,
#       the same pull rt2 used for b1d). Refuses on a hash mismatch (the file is moved to .bad).
#   rtxh-rtx.sh file <dgx-path> <dest-under-yt-coach> <sha256>
#       a small file (a requests file) the same way: kept when right, else pulled, then checked.
#   rtxh-rtx.sh build <sha>
#       the coach-llm-vulkan build of click-jitter-probe and coach-eval (rtxh-probe.ps1 -Step build)
#   rtxh-rtx.sh run <sha8> <label> <gpu-layers|-> [probe flags...]
#       one 60 s probe row with that binary (rtxh-probe.ps1 -Step run); "-" = leave YAMES_LLM_GPU_LAYERS unset
#   rtxh-rtx.sh cold <sha8> <model-name> <label>
#       coach-eval-vk-<sha8>.exe on C:\yt-coach\evals\checks\requests.jsonl: the FIRST check after a
#       load (cold prefix) and the rest (warm, back to back); prints the outcomes between markers
set -u
renice -n 19 $$ >/dev/null 2>&1
W=/mnt/c/yt-coach
SYS=/mnt/c/Windows/System32
PS="$SYS/WindowsPowerShell/v1.0/powershell.exe"
SCP="$SYS/OpenSSH/scp.exe"
mkdir -p "$W/logs/rtxh" "$W/models" "$W/bin" "$W/evals/checks" "$W/tmp"
cd "$W" || exit 2

ps() { "$PS" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File 'C:\yt-coach\tools\rtxh-probe.ps1' "$@"; }

# C:\a\b -> /mnt/c/a/b
wsl_path() { local p="${1//\\//}"; local d="${p:0:1}"; echo "/mnt/${d,,}${p:2}"; }

ensure() { # <dgx-path> <dest relative to C:\yt-coach> <sha256> [candidates...]
  local src=$1 dest=$2 want=$3 c got t0
  shift 3
  if [ -f "$dest" ]; then
    got=$(sha256sum "$dest" | cut -d' ' -f1)
    if [ "$got" = "$want" ]; then echo "PASS kept $dest (sha256 $got, $(stat -c %s "$dest") bytes)"; return 0; fi
    echo "$dest has sha256 $got, want $want: replacing"
  fi
  for c in "$@"; do
    local u
    u=$(wsl_path "$c")
    [ -f "$u" ] || { echo "candidate $c: absent"; continue; }
    got=$(sha256sum "$u" | cut -d' ' -f1)
    if [ "$got" = "$want" ]; then
      cp -f "$u" "$dest.part" && mv -f "$dest.part" "$dest"
      echo "PASS copied $c -> C:\\yt-coach\\$dest (sha256 $got, $(stat -c %s "$dest") bytes)"
      return 0
    fi
    echo "candidate $c: sha256 $got, not it"
  done
  t0=$(date +%s)
  "$SCP" -B -q "dgx:$src" "$dest.part" || { echo "FAIL pull: scp exit $? for dgx:$src"; return 3; }
  got=$(sha256sum "$dest.part" | cut -d' ' -f1)
  echo "pulled dgx:$src in $(( $(date +%s) - t0 )) s, $(stat -c %s "$dest.part") bytes, sha256 $got"
  if [ "$got" != "$want" ]; then mv -f "$dest.part" "$dest.bad"; echo "FAIL pull: sha256 mismatch (want $want), moved to $dest.bad"; return 4; fi
  mv -f "$dest.part" "$dest"
  echo "PASS pulled $dest"
}

case "${1:-}" in
  model)
    src=${2:-}; name=${3:-}; want=${4:-}
    [ -n "$src" ] && [ -n "$name" ] && [ -n "$want" ] || { echo "FAIL model: usage model <dgx-path> <name> <sha256> [candidates]"; exit 2; }
    shift 4
    ensure "$src" "models/$name" "$want" "$@"
    ;;
  file)
    src=${2:-}; dest=${3:-}; want=${4:-}
    [ -n "$src" ] && [ -n "$dest" ] && [ -n "$want" ] || { echo "FAIL file: usage file <dgx-path> <dest> <sha256>"; exit 2; }
    mkdir -p "$(dirname "$dest")"
    ensure "$src" "$dest" "$want"
    ;;
  build)
    [ -n "${2:-}" ] || { echo "FAIL build: usage build <sha>"; exit 2; }
    ps -Step build -Sha "$2"
    ;;
  run)
    sha=${2:-}; label=${3:-}; gl=${4:-}
    [ -n "$sha" ] && [ -n "$label" ] && [ -n "$gl" ] || { echo "FAIL run: usage run <sha8> <label> <gpu-layers|-> [probe flags]"; exit 2; }
    shift 4
    args=(-Step run -Sha "$sha" -Label "$label")
    [ "$gl" != "-" ] && args+=(-GpuLayers "$gl")
    # the flags travel as one string (PowerShell -File takes no array)
    [ -n "$*" ] && args+=(-ProbeArgs "$*")
    ps "${args[@]}"
    ;;
  cold)
    sha=${2:-}; m=${3:-}; label=${4:-}
    [ -n "$sha" ] && [ -n "$m" ] && [ -n "$label" ] || { echo "FAIL cold: usage cold <sha8> <model-name> <label>"; exit 2; }
    ps -Step cold -Sha "$sha" -Label "$label" -Gguf "C:\\yt-coach\\models\\$m"
    code=$?
    o="evals/checks/$label/outcomes.jsonl"
    if [ -s "$o" ]; then
      echo "first check after the load (cold prefix): $(head -n 1 "$o" | grep -o '"\(status\|prefixCached\|promptMs\|totalMs\)":[^,}]*' | tr '\n' ' ')"
      tail -n +2 "$o" | grep -o '"totalMs":[0-9]*' | cut -d: -f2 | sort -n | awk '
        { v[NR] = $1 } END {
          if (NR == 0) { print "the rest: none"; exit }
          i50 = int(0.50 * NR + 0.999); i90 = int(0.90 * NR + 0.999); i99 = int(0.99 * NR + 0.999)
          printf "the rest (%d, warm, back to back): median %d, p90 %d, p99 %d, max %d ms\n", NR, v[i50], v[i90], v[i99], v[NR] }'
      echo "timed out: $(grep -c '"status":"timedOut"' "$o" || true) of $(wc -l < "$o")"
      echo "=== OUTCOMES BEGIN $label"
      tr -d '\r' < "$o"
      echo "=== OUTCOMES END $label"
    fi
    exit $code
    ;;
  *)
    echo "usage: rtxh-rtx.sh model <dgx-path> <name> <sha256> [cands] | file <dgx-path> <dest> <sha256> | build <sha> | run <sha8> <label> <gpu-layers|-> [flags] | cold <sha8> <model> <label>"; exit 2
    ;;
esac
