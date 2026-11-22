# ML track: handoff

## Leg 7, resumed (2026-11-21 evening, account dgx-delgado)

The first leg-7 agent (account dgx-personal) ran out of budget at 19:07. The
resumed session runs as `dgx-delgado`: use absolute paths under
`/home/dgx-personal/projects/`; heavy work goes through `~/.local/bin/job`
(wrappers in `/home/dgx-delgado/scratch/ml7/`), each heavy command under
`flock /tmp/yames-ml-heavy.lock nice -n 19 ionice -c3`. Summary scripts take
`YAMES_PROJECTS=/home/dgx-personal/projects` (their default is `~/projects`).

**Done** (numbers in PROGRESS "Leg 7"):
- Dead-string suite (3147c4db, MEASURE.md): every N1 run counts 61-66% of
  dead octave strings heard (BP 7.8%), n1j-c 45%. The fast bench's 0/14 was
  one note. Recommendation in PROGRESS: do not promote n1i-s2.
- n1k, n1k-s2 (arch c, n1i settings): both fail the fast check (laptop_noisy
  left-out), n1k also dead 1/14; suite like the others (n1k 97/154).
- Octave-onset verifier rule: branch `mvp-ml-octave-onset`, worktree
  `/home/dgx-personal/projects/yames-mvp-ml-oct`, write-up
  `plans/ml/results/octave-onset-rule.md` there. Not recommended to turn on.
  Independent review done and recorded there ("Review"): safe when off;
  before keeping it opt-in, fix the symmetric trigger (partner started and
  below), the uncapped soft-path partner window, the per-call env read.
- Locking as dgx-delgado: `flock /tmp/yames-ml-heavy.lock CMD` fails
  (Permission denied: the file is dgx-personal's and /tmp's protected_regular
  refuses O_CREAT). Use `( flock 9; CMD ) 9</tmp/yames-ml-heavy.lock` (see
  `/home/dgx-delgado/scratch/ml7/ds-models.sh`).

**Running (do not disturb)**: the old runner `/tmp/ml7-runner.sh` (user
dgx-personal; log `/tmp/ml7-runner.log`, done markers `/tmp/ml7-done/`):
train-n1k-s4 (started 22:11, about 1.5 h), then eval-n1k-s4 (10 min). n1k-s3
is evaluated: passes 0 worse / dead 0/14 / GS05 3.8; Five guitar not yet
measured (wrapper `/home/dgx-delgado/scratch/ml7/fiveguitar.sh n1k-s3
n1i-s2`, output `fiveguitar-n1k-s3.txt` there). Queue job
`yames-ml7-ds-n1k-s3` (suite for n1k-s3) waits on the lock. Until 07:00:
queue jobs `--priority low`, at most one of ours queued at a time
(coordinator's rule). Cargo as dgx-delgado would rebuild deps into the
shared target dir and is refused: run
`/home/dgx-personal/projects/.target-w1/release/detect-bench` directly (the
mvp-ml build of 18:10).

**Next commands** when the runner's evals land (`ls /tmp/ml7-done/`):
```sh
env YAMES_PROJECTS=/home/dgx-personal/projects python3 /home/dgx-personal/projects/yames-mvp-ml/tools/ml/scripts/leg6_summary.py BP n1i-s2 n1k n1k-s2 n1k-s3 n1k-s4
~/.local/bin/job submit --name yames-ml7-ds-n1k-s4 --priority low --ram 6G --est 15m --cwd /home/dgx-personal/projects/yames-mvp-ml -- bash /home/dgx-delgado/scratch/ml7/ds-models.sh n1k-s4
env YAMES_PROJECTS=/home/dgx-personal/projects python3 /home/dgx-personal/projects/yames-mvp-ml/tools/ml/scripts/ds_summary.py BP=ds-bp n1i-s2=ds-octoff-n1i-s2 n1k n1k-s2 n1k-s3 n1k-s4
```
Then fill the n1k-s3/-s4 rows in PROGRESS "Leg 7" and the seeds count. Five
guitar only for an n1k seed that passes the fast check, dead 0/14 and GS05.

# Earlier: handoff after leg 6 (2026-11-21, late morning PT)

Branch `mvp-ml`, worktree `~/projects/yames-mvp-ml`, cards #103, #119, #130.
Not pushed. State and numbers: `PROGRESS.md` ("Leg 6"); tables there and in
`results/n1f.md`, `results/fiveguitar.md`. Rules: `PLAN.md`.

## Where it stands

- **n1f not promoted** (relay decision: GuitarSet 05 chord tones wrongly
  declined 4.5% against BP's 3.9). **Promoted: nothing.** No shipped build
  sets `YAMES_NOTE_MODEL`.
- **Five guitar** measured: n1f no worse than BP (device-vs-own-DI F1
  91.9/91.7 against 86.9/86.2; against BP's DI 87.1/86.6 against
  86.9/86.2). The GuitarSet gap does not show there (no chords).
- **Timing gate**: review fixes in 5e2a22dc (baseline count decides
  advisory; "count fell below 10, gated"; MEASURE.md; 8 tests). BP 0 worse
  (1653 gated); n1b-clean/n1f/n1g/n1h verdicts unchanged. With 1f0221e6 it
  is ready to cherry-pick to revamp (`detect-bench` code only, plus
  MEASURE.md).
- **n1i sweep: one run passes all four gates, n1i-s2** (n1i's args, seed
  20261120): detect:check 0 worse / 71 better, dead chord tone 0/14,
  GuitarSet 05 chord declined 3.6% (BP 3.9), Five guitar 91.9/91.8 against
  its own DI (BP 86.9/86.2) and 87.0/86.6 against BP's (86.9/86.2).
  Promotion case in PROGRESS "Leg 6". The catch: the same configuration
  passes on 3 of 4 seeds (seed 1 = n1i leaks 1 dead tone of 14); every N1
  run puts 0.93-0.96 activation on the bench's one dead G3 (BP 0.25), the
  verdict is one onset. Without the seed, one knob trades GuitarSet 3.6
  (dead 1-3/14) against dead 0 (GuitarSet 4.2-4.5).
- New code (b91cb069 + the leg-6 docs commit): `--octave-sets
  name[:scale]`, drill `gaps`, set `synth-oct-v2` (rendered, 15.6 h).

## Still running when this was written (no action needed to finish)

`/tmp/ml6-queue2.sh` (log `/tmp/ml6-queue2.log`) trains and final_evals the
runs in `/tmp/ml6-queue.txt`. Left: **n1j-c-s2** (trained, eval pending), **n1i-j, n1i-k** (synthetic-only octave
weights at neg 4 / attack 12). It yields the shared lock to any waiter, so
it is slow when other agents queue jobs. To read them:
`python3 tools/ml/scripts/leg6_summary.py BP n1i n1i-s2 n1i-s3 n1i-s4 n1j-c n1j-c-s2 n1i-j n1i-k`
(the same columns, without the G3 activation, come from
`python -m tools.ml.scripts.table119 <run>=<run>-final,gs05-<run>-final`).
n1i-s4 is in (passes: 3 of 4 seeds).

## Waiting on others

1. **Owner**: promote n1i-s2 as it is (all four gates; its configuration
   passes on 3 of 4 seeds), or keep BP until the dead-string edge is made
   robust (items 2-3 or the arch-c bet below).
2. Owner corpus (card #85): real dead-string chords would teach the string,
   not "octaves are ghosts"; also T1 legato.
3. M7 / detection: a verifier rule for a chord tone an octave from another
   sounding chord tone (needs its own onset); and more dead-string Takes in
   the bench so the dead cell measures more than one note.

## Next leg, in order

1. Read the three runs above when the queue is done.
2. Model-side bet: arch c (attack features) from n1d's checkpoint or
   n1b-clean with `--octave-sets` synth-only + synth-oct-v2; accept on the
   same four gates.

## Reproduce

`tools/ml/reproduce.sh [env|data|baseline|n1|t1|fiveguitar|all]`; sets
synth-oct-v1/-v2 and every run are in `config.json`. Heavy jobs on the shared
box: one at a time under `flock /tmp/yames-ml-heavy.lock` (two trainings at
once allowed by the owner when >= 60 GB available), nice 19 + ionice -c3,
>= 20 GB guard, each in `systemd-run --user --scope -p MemoryMax=40G`.
Leg-6 wrappers (not committed): `/tmp/ml6-queue2.sh`, `/tmp/ml6-train.sh`
(SIGTERM on `/tmp/yames-dgx-yield` or < 8 GB, resume), `/tmp/ml6-eval.sh`.
