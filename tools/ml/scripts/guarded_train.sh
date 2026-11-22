#!/bin/sh
# One training run under the shared machine's rules (plans/ml/PLAN.md):
#   tools/ml/scripts/guarded_train.sh <trainer module> --run <name> [trainer args]
#   e.g. tools/ml/scripts/guarded_train.sh tools.ml.train.n1 --run n1a --arch a --steps 16000
# - waits for 20 GB of available memory before it starts (and before a resume);
# - pauses the run (SIGTERM: the trainer saves and exits) when available memory
#   falls under 8 GB, and resumes it from the checkpoint when 20 GB is back;
# - stops for good at 06:50 Pacific on a weekday (the after-hours rule);
#   the same command resumes it the next night.
# Exit code: 0 finished, 3 stopped by the clock, other: the trainer failed.
MOD=$1; shift
M=${YAMES_ML_MODELS:-$HOME/projects/.models/yames-ml}
PY=${YAMES_ML_PY:-$HOME/projects/.venvs/ml/bin/python}
REPO=$(cd "$(dirname "$0")/../../.." && pwd); cd "$REPO"
RUN=$(echo "$@" | sed -n 's/.*--run \([^ ]*\).*/\1/p')
mkdir -p "$M/$RUN"
avail() { free -g | awk '/Mem/{print $7}'; }
late() { # true from 06:50 to 20:00 Pacific, Monday to Friday
  [ "${YAMES_ML_ANYTIME:-0}" = 1 ] && return 1
  d=$(TZ=America/Los_Angeles date +%u); t=$(TZ=America/Los_Angeles date +%H%M)
  [ "$d" -le 5 ] && [ "$t" -ge 0650 ] && [ "$t" -lt 2000 ]
}
while :; do
  late && { echo "after-hours window closed; resume with the same command"; exit 3; }
  until [ "$(avail)" -ge 20 ]; do sleep 60; done
  nice -n 10 "$PY" -m "$MOD" "$@" >> "$M/$RUN/train.log" 2>&1 &
  PID=$!; echo $PID > "$M/$RUN/pid"
  PAUSED=0
  while kill -0 $PID 2>/dev/null; do
    sleep 20
    if [ "$(avail)" -lt 8 ]; then echo "memory under 8 GB: pausing $RUN" | tee -a "$M/$RUN/train.log"; kill -TERM $PID; PAUSED=1; fi
    if late; then kill -TERM $PID; wait $PID; echo "after-hours window closed; resume with the same command"; exit 3; fi
  done
  wait $PID; RC=$?
  [ -f "$M/$RUN/done" ] && exit 0
  [ $PAUSED = 1 ] || { echo "trainer exited $RC without finishing (see $M/$RUN/train.log)"; exit ${RC:-1}; }
done
