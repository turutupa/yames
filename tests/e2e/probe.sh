#!/usr/bin/env bash
# The click with the neck drawing, measured in the real app, against the
# headless probe in the same PipeWire. One command; re-run it on a quiet
# machine (the numbers are only a gate result when nothing else is running).
#
#   tests/e2e/probe.sh [--no-build] [--take-fps N] [out-dir]
#
# --take-fps N forces the rate a Take is drawn at (the app's own choice on
# WebKitGTK is 30): how a faster Take is held against the same gates.
#
# 1. Xvfb: the headless click-jitter-probe (60 s), then the app with the neck
#    on screen for three Takes (compositing in software; WebGL still reaches
#    the GPU through NVIDIA's EGL on this machine).
# 2. The same three Takes on an X server on the NVIDIA GPU (WebGL on the GPU),
#    with no sudo anywhere (the harness runs with YAMES_E2E_NO_SUDO=1, so it
#    never asks, not even `sudo -n true`). The display is, in this order:
#    YAMES_E2E_GPU_DISPLAY (e.g. :50); an X server already up whose socket is
#    this user's or root's and whose GL vendor is NVIDIA; an Xorg this script
#    starts as this user, only where the user may write /dev/tty0 and open the
#    GPU's KMS node. Otherwise the part is skipped with a line naming what is
#    missing. On the DGX an agent's account has neither: a GPU display there
#    needs a one-time setup by a human (tests/e2e/README.md, "The GPU leg").
# A GPU row whose page frames came more than 25 ms apart (Xvfb paces WebKitGTK
# at 43 ms; the X server on the GB10 at 16-17), or whose app could not open the
# DRM render node, is labelled as not a GPU run. Needs glxinfo (mesa-utils) to
# find a display; starting Xorg as this user is untried on any machine so far.
# The load before and after each part is written beside the numbers.
set -u
export YAMES_E2E_NO_SUDO=1
here="$(cd "$(dirname "$0")" && pwd)"
build=()
fps=()
if [ "${1:-}" = "--no-build" ]; then build=(--no-build); shift; fi
if [ "${1:-}" = "--take-fps" ]; then fps=(--take-fps "$2"); shift 2; fi
out="${1:-$(mktemp -d /tmp/yames-probe-XXXXXX)}"
mkdir -p "$out"

load() {
  { echo "== $1 $(date -Is)"; uptime; ps -eo pcpu,user:14,comm --sort=-pcpu | head -8; echo; } >> "$out/load.txt"
}

status=0
load "before Xvfb"
node "$here/run.mjs" "${build[@]}" "${fps[@]}" --scenarios gpu-info,baseline,neck --out "$out/xvfb" || status=1
load "after Xvfb"
# An X server already up on the NVIDIA GPU that this user can draw on: prints
# its display (":n"), or nothing.
nvidia_display() {
  local s owner n
  for s in /tmp/.X11-unix/X*; do
    [ -S "$s" ] || continue
    owner="$(stat -c %U "$s")"
    [ "$owner" = "$(id -un)" ] || [ "$owner" = root ] || continue
    n=":${s##*/X}"
    DISPLAY="$n" timeout 5 xdpyinfo >/dev/null 2>&1 || continue
    if DISPLAY="$n" timeout 10 glxinfo -B 2>/dev/null | grep -q "OpenGL vendor string: NVIDIA"; then
      echo "$n"
      return
    fi
  done
}
# What this user lacks to start Xorg on the GPU without root, or nothing.
rootless_x_missing() {
  local card
  command -v Xorg >/dev/null || echo -n "Xorg; "
  ls /usr/lib/*/nvidia/xorg/nvidia_drv.so >/dev/null 2>&1 || echo -n "the NVIDIA Xorg driver; "
  [ -w /dev/tty0 ] || echo -n "write access to /dev/tty0 (group tty); "
  card="$(ls /dev/dri/card* 2>/dev/null | head -n 1)"
  { [ -n "$card" ] && [ -r "$card" ] && [ -w "$card" ]; } || echo -n "read-write on ${card:-/dev/dri/card*} (group video); "
}

gpu=()
if ! command -v nvidia-smi >/dev/null; then
  echo "GPU part skipped: no NVIDIA GPU (no nvidia-smi)" | tee -a "$out/load.txt"
else
  display="${YAMES_E2E_GPU_DISPLAY:-$(nvidia_display)}"
  missing="$(rootless_x_missing)"
  if [ -n "$display" ]; then
    gpu=(--gpu-display "$display")
  elif [ -z "$missing" ]; then
    gpu=(--gpu)
  else
    echo "GPU part skipped: no X server on the NVIDIA GPU is up for $(id -un), and starting one without root needs: ${missing%; }" | tee -a "$out/load.txt"
  fi
fi
if [ "${#gpu[@]}" -gt 0 ]; then
  echo "GPU part on ${gpu[*]}" | tee -a "$out/load.txt"
  node "$here/run.mjs" --no-build --no-sudo "${gpu[@]}" "${fps[@]}" --scenarios gpu-info,neck --out "$out/gpu" || status=1
  load "after GPU"
fi

node - "$out" <<'JS'
const fs = require("fs"), path = require("path");
const out = process.argv[2];
const rows = [];
for (const part of ["xvfb", "gpu"]) {
  const f = path.join(out, part, "results.json");
  if (!fs.existsSync(f)) continue;
  const { info } = JSON.parse(fs.readFileSync(f, "utf8"));
  if (info.baseline) {
    const b = info.baseline;
    rows.push(["headless click-jitter-probe", b.p99_ms, b.missed_beats, `${b.callback_allocs}/${b.callback_frees}`, b.dropped_notifications, "-", info.loadAtStart]);
  }
  const p = info.probe_neck;
  if (p) {
    const f = info.neck?.frames ?? {};
    // A GPU run needs both: frames at a display's pace (a server that fell
    // back to software paces the page as Xvfb does, 43 ms apart) and the
    // app able to open the DRM render node (without it WebKit composites in
    // software whatever the server's pace). `renderNode` is also true when
    // there is no node at all, so the node must exist too.
    const page = f.pageFrameMedianMs;
    const node = info.renderNode === true && fs.existsSync("/dev/dri/renderD128");
    const where = part !== "gpu" ? part
      : typeof page === "number" && page <= 25 && node ? "GPU"
      : `NOT a GPU run: page frames ${page ?? "?"} ms apart, render node ${node ? "open" : "not open"}`;
    rows.push([`app, neck ${info.neck?.kind} (${where}), Take fps ${info.takeFpsAsked ?? "auto"}: frames ${f.neckGapMedianMs ?? "?"} ms apart (page ${f.pageFrameMedianMs ?? "?"})`, p.jitter_p99_ms, p.missed_beats, `${p.callback_allocs}/${p.callback_frees}`, p.dropped_notifications,
      JSON.stringify(info.neck?.cpuCoresWhilePlaying ?? {}), info.loadAtStart]);
  }
}
const head = ["run", "p99 jitter ms", "missed beats", "cb allocs/frees", "dropped notif.", "CPU cores while playing", "loadavg at start"];
const lines = [head, ...rows].map((r) => "| " + r.join(" | ") + " |");
lines.splice(1, 0, "|" + head.map(() => "---").join("|") + "|");
const text = lines.join("\n");
fs.writeFileSync(path.join(out, "summary.md"), text + "\n");
console.log("\n" + text + `\n\nload: ${path.join(out, "load.txt")}`);
JS
exit $status
