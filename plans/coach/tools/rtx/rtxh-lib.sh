#!/bin/bash
# Leg rtxh (session 12): what rtxh-b2d.sh, rtxh-probe.sh and rtxh-m2.sh share. Sourced, never run.
# DGX side only: it submits jobq jobs; nothing here reaches the RTX by itself.
J=/home/dgx-delgado/.local/bin/job
HERE=${HERE:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}
OUT=${OUT:-/home/dgx-delgado/scratch/yt-coach/rtxh}
P=${PREFIX:-coach-rtxh}
DRY=${DRY:-0}
mkdir -p "$OUT"

# The models, pinned (models.rs for the stock pair; rt2 for the router b2d).
B2D_DGX=/home/dgx-delgado/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf
B2D_SHA=ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d
B2D_BYTES=1834426208
B2D_NAME=b2d-final-q8_0.gguf
STD_DGX=/home/dgx-delgado/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf
STD_SHA=7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5
STD_NAME=Qwen3-4B-Q4_K_M.gguf
STU_DGX=/home/dgx-delgado/scratch/yames-c3b-models/Qwen3-8B-Q4_K_M.gguf
STU_SHA=d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785
STU_NAME=Qwen3-8B-Q4_K_M.gguf
# Where earlier legs left copies on the PC (read, never written): rg1 / AGENTS.md name C:\yt06models.
CAND_DIRS=('C:\yt06models' 'C:\yt-coach\models')

# sub <list> <name> <ram> <gpu|-> <est> <lock> -- <command...>: one RTX job, or its line under --dry-run.
sub() {
  local list=$1 name=$2 ram=$3 gpu=$4 est=$5 lock=$6
  shift 7
  local a=(submit --priority low --setenv JOBQ_PROJECT=yames --name "$name" --machine rtx --env any --ram "$ram" --est "$est" --lock "$lock")
  [ "$gpu" != "-" ] && a+=(--gpu "$gpu")
  if [ "$DRY" = 1 ]; then
    printf 'DRY %q' "$J"; printf ' %q' "${a[@]}" -- "$@"; printf '\n'
    echo "$name" >> "$list"
    return 0
  fi
  if "$J" "${a[@]}" -- "$@" >/dev/null; then
    echo "$name" >> "$list"; echo "  $name"
  else
    echo "  $name: REFUSED by job submit" >&2
    return 1
  fi
}

# tools <list> <name> <files...>: copy these files from this folder to C:\yt-coach\tools (the RTX pulls
# them with its own scp.exe -B, README's line 0); under the lock, so never while a job runs from them.
tools() {
  local list=$1 name=$2 f srcs=""
  shift 2
  for f in "$@"; do
    [ -f "$HERE/$f" ] || { echo "missing $HERE/$f" >&2; return 2; }
    srcs="$srcs dgx:\$1/$f"
  done
  sub "$list" "$name" 1G - 2m coach-rtx -- bash -c "renice -n 19 \$\$ >/dev/null; mkdir -p /mnt/c/yt-coach/tools && cd /mnt/c/yt-coach && /mnt/c/Windows/System32/OpenSSH/scp.exe -B -q$srcs tools/ && ls -la tools/ | grep -E 'rtxh|rtx-eval'" _ "$HERE"
}

# summary <list>: one line per job: its state and its last result line.
summary() {
  local list=$1 name st line n
  [ -f "$list" ] || { echo "no job list $list"; return 2; }
  while read -r name; do
    [ -n "$name" ] || continue
    st=$("$J" show "$name" 2>/dev/null | grep -m1 -E '^state' | sed 's/^state *//')
    # an eval or cold job prints its outcomes after its result line
    case "$name" in *-eval-*|*-cold-*) n=3000 ;; *) n=12 ;; esac
    line=$("$J" logs "$name" -n "$n" 2>/dev/null | grep -E '^(PASS|FAIL|NOMEASURE|SKIP|TIMEOUT) ' | tail -1)
    printf '%-36s %-14s %s\n' "$name" "${st:-?}" "${line:-(no result line yet)}"
  done < "$list"
}

# rows <list>: the probe's numbers per row job (what STATUS needs), from each job's log.
rows() {
  local list=$1 name
  while read -r name; do
    [ -n "$name" ] || continue
    case "$name" in *-tools|*-sync|*-build|*-model-*|*-file-*|*-cold-*) continue ;; esac
    echo "== $name"
    "$J" logs "$name" -n 60 2>/dev/null | grep -E '^(mode|p50|p99|max |missed beats|allocations|frees|dropped beats|model load|generations|ask turns|advice checks|check ms|RESULT|stderr: .*offloaded|PASS|FAIL|NOMEASURE|SKIP|TIMEOUT)'
  done < "$list"
}

# the sha of a branch in the main checkout (the orchestrator merges there); REPO= to read another.
branch_sha() {
  git -C "${REPO:-/home/dgx-delgado/yames-coach-build}" rev-parse --verify "refs/heads/$1^{commit}"
}
