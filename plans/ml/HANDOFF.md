# ML track: handoff after leg 6 (2026-11-21, late morning PT)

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
  passes on 2 of 3 seeds (seed 1 = n1i leaks 1 dead tone of 14); every N1
  run puts 0.93-0.96 activation on the bench's one dead G3 (BP 0.25), the
  verdict is one onset. Without the seed, one knob trades GuitarSet 3.6
  (dead 1-3/14) against dead 0 (GuitarSet 4.2-4.5).
- New code (b91cb069 + the leg-6 docs commit): `--octave-sets
  name[:scale]`, drill `gaps`, set `synth-oct-v2` (rendered, 15.6 h).

## Still running when this was written (no action needed to finish)

`/tmp/ml6-queue2.sh` (log `/tmp/ml6-queue2.log`) trains and final_evals the
runs in `/tmp/ml6-queue.txt`. Left: **n1i-s4** (trained, eval pending),
**n1j-c-s2** (trained, eval pending), **n1i-j, n1i-k** (synthetic-only octave
weights at neg 4 / attack 12). It yields the shared lock to any waiter, so
it is slow when other agents queue jobs. To read them:
`python3 tools/ml/scripts/leg6_summary.py BP n1i n1i-s2 n1i-s3 n1i-s4 n1j-c n1j-c-s2 n1i-j n1i-k`
(the same columns, without the G3 activation, come from
`python -m tools.ml.scripts.table119 <run>=<run>-final,gs05-<run>-final`).
Add n1i-s4 to the seed line in PROGRESS's promotion case.

## Waiting on others

1. **Owner**: promote n1i-s2 as it is (all four gates; its configuration
   passes on 2 of 3 seeds), or keep BP until the dead-string edge is made
   robust (items 2-3 or the arch-c bet below).
2. Owner corpus (card #85): real dead-string chords would teach the string,
   not "octaves are ghosts"; also T1 legato.
3. M7 / detection: a verifier rule for a chord tone an octave from another
   sounding chord tone (needs its own onset); and more dead-string Takes in
   the bench so the dead cell measures more than one note.

## Next leg, in order

1. Read the four runs above when the queue is done; if n1i-s4 fails, say
   so in the promotion case (2 of 4).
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
