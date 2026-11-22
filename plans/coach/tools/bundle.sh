#!/usr/bin/env bash
# The orchestrator's delivery: bundle `coach` for the relay and make it readable.
#   bash plans/coach/tools/bundle.sh
set -eu
ROOT=/home/dgx-delgado/yames-coach-build
OUT=/tmp/yames-coach-out.bundle
git -C "$ROOT" bundle create "$OUT" coach
chmod 644 "$OUT"
git -C "$ROOT" bundle verify "$OUT" >/dev/null
echo "bundle $OUT at $(git -C "$ROOT" rev-parse --short coach), $(stat -c %s "$OUT") bytes"
