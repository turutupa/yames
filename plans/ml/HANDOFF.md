# ML track: handoff after leg 6 (2026-11-21, early morning PT)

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
- **n1i sweep, 13 runs evaluated, none passes all four gates.** One knob:
  octave weight on real recordings. 0 -> GuitarSet 3.6-3.7 but the bench's
  one dead G3 (G shape, G string dead) leaks 1-3 of 14; 0.5-1 -> dead 0 but
  GuitarSet 4.2-4.5. Nearest miss: **n1j-c** (synth-oct-v2 "gaps" drill):
  0 worse, GuitarSet 3.7, dead 1/14. Every N1 run puts 0.93-0.96 activation
  on that dead G3 (BP 0.25); yes/unsure is one onset. Full table and what
  would move it: PROGRESS "Leg 6".
- New code (b91cb069 + the leg-6 docs commit): `--octave-sets
  name[:scale]`, drill `gaps`, set `synth-oct-v2` (rendered, 15.6 h).

## Still running when this was written (no action needed to finish)

`/tmp/ml6-queue2.sh` (log `/tmp/ml6-queue2.log`) trains and final_evals the
runs in `/tmp/ml6-queue.txt`: left were **n1f-s2, n1i-s2** (seed 20261120:
how much of the dead-tone 0/1 is noise), **n1i-d** (GuitarSet 0.32 in the
mix), **n1i-e** (n1i at 16,000 steps), **n1i-j, n1i-k** (synthetic-only
octave weights at neg 4 / attack 12). It yields the shared lock to any
waiter (the T1 agent's `/tmp/t1a/worker.sh`). To read them:
`python3 /tmp/ml6-summary.py BP n1f n1f-s2 n1i n1i-s2 n1i-d n1i-e n1i-j n1i-k`
(the script is in /tmp; the same columns come from
`python -m tools.ml.scripts.table119 <run>=<run>-final,gs05-<run>-final`).
If one passes all four gates, run Five guitar on it
(`python -m tools.ml.scripts.fiveguitar <run>=$M/<run>/<run>-final.onnx`)
and write the promotion case in PROGRESS; still do not set
`YAMES_NOTE_MODEL` anywhere.

## Waiting on others

1. **Owner**: which way to bend: (a) accept a dead-string onset edge
   (n1j-c: GuitarSet better than BP, 1 of 14 dead tones heard, inside the
   check's tolerance) or (b) keep dead 0 and accept GuitarSet ~4.2, or (c)
   wait for (2)/(3) below.
2. Owner corpus (card #85): real dead-string chords would teach the string,
   not "octaves are ghosts"; also T1 legato.
3. M7 / detection: a verifier rule for a chord tone an octave from another
   sounding chord tone (needs its own onset); and more dead-string Takes in
   the bench so the dead cell measures more than one note.

## Next leg, in order

1. Read the six runs above when the queue is done.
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
