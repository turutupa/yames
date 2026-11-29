# ML track: handoff

## Leg 8 (2026-11-27, account dgx-personal; card #138)

Brief: no promotion; fix the dead-string leak by (a) the octave-onset rule
(off by default, 0 worse with BP, must cut the leak) and (b) training data
(dead strings an octave from a sounding string), 3+ seeds, gated on the suite
too. Every Yames job: `~/.local/bin/job submit --name yames-ml-<x> --priority
low --setenv JOBQ_PROJECT=yames ...` (no flock/systemd-run, no dgx-mode full).
Wrappers: `~/projects/.ml8/` (train-eval.sh <run>, rebench.sh, oct-probe.sh,
oct-confirm.sh, merge-check.sh). Numbers: PROGRESS "Leg 8".

Done (numbers: PROGRESS "Leg 8"):
- mvp-ml-t1 merged into mvp-ml (2913c3e8): bench synth 2 default, synth-rev 3;
  `dead-strings-synth2.json` (= the synth-1 file). Gates now: fast-synth2 +
  dead-strings-synth2.
- Rule v2 (`mvp-ml-octave-onset`, b91f01c3 + docs b43ffcd2): review fixes,
  BP 0 worse at own=0.5 / ratio=0.5 / ratio=0.7, cuts leg-7 N1 octave leaks
  40-60%; on the trained fix (n1m-d) it adds only 1-2 notes. Off by default;
  needs a second review before anything else.
- Training fix: drill `deadoct` (synth-dead-v1, -v1p with `dead_midi`),
  `--dead-pitch-neg` (data.py, train/n1.py). n1l (data alone) did nothing;
  n1m-d (W 100) and n1m-g (W 150) fix the leak: suite 15-20 and 6-10 of 154
  over 4 seeds each (BP 12). Seed 1 of each passes all four leg-6 gates on
  the corrected bench (Five guitar measured, `~/projects/.ml8/fiveguitar-*.txt`);
  the other seeds fail the slide-timing cell (one frame on a few of 24 notes)
  and, for W 150, GuitarSet 05 at 4.0.
- `dead_diag.py`: in-domain check of what a model hears at a dead pitch.

Round 3 (relay call: sweep suite + checkpoint selection; PROGRESS "Round 3"):
- Sweep suite merged (4429db9f, two independent reviews); the fast bench's
  per-chain left-out sweep cells are advisory; `train-eval.sh` runs it
  (`swp-<run>-final.check.log`); `~/projects/.ml8/suites-only.sh <runs>` adds
  the slide and sweep suites to finished runs.
- Checkpoint selection (`select_ckpt.py`, `--snapshots`) built and measured:
  it does not help (mid-schedule picks decline more chord tones; late picks =
  the final).
- n1u's recipe: 1 of 4 seeds passes every gate (seed 1; Five guitar measured).
  The other three miss on GuitarSet 05 4.0, one laptop_noisy left-out note,
  and laptop_noisy chord tones (n=24) plus one dead-string suite cell.
- Not promoted; nothing pushed.

Relay calls (2026-11-28) and round 2 (PROGRESS "Relay calls", "Round 2"):
- Slide suite merged (1a2ade5c; two independent reviews): the fast bench's
  old slide_to timing cell is advisory; `--suite slides` (slides-synth2.json)
  gates on its pooled timing cells. Every eval now runs it
  (`~/projects/.ml8/train-eval.sh`, `sl-<run>-final`).
- Rule v3 (`mvp-ml-octave-onset` 51c8e098): second review's fixes; off by
  default.
- Best recipe so far, **n1u** (config.json; W 135, ring-neg 2, 16k steps):
  dead-string suite 0 worse vs BP on 3 of 4 seeds, slide suite 0, dead 0/14;
  0 of 4 seeds pass every gate, mostly on `omitted|phone_mic|sweep|
  verifier_caught` (5 notes, one Take; N1 says "unsure" on 3 left-out sweep
  notes, BP "not sounded"). Gate table: `python3 ~/projects/.ml8/summary2.py
  <runs>`; suite cells `~/projects/.ml8/suite_worse.py <runs>`.
- Next: a decision or a suite for the sweep left-out cell (as for slides);
  checkpoint selection on a GuitarSet-like validation split; then n1u seeds
  again.

## Leg 7, resumed (2026-11-21 evening, account dgx-delgado)

The first leg-7 agent (account dgx-personal) ran out of budget at 19:07. The
resumed session runs as `dgx-delgado`: use absolute paths under
`/home/dgx-personal/projects/`; heavy work goes through `~/.local/bin/job`
(wrappers in `/home/dgx-delgado/scratch/ml7/`), each heavy command under the
shared lock (form below) at `nice -n 19 ionice -c3`. Summary scripts take
`YAMES_PROJECTS=/home/dgx-personal/projects` (their default is `~/projects`).

**Done** (numbers in PROGRESS "Leg 7"):
- Dead-string suite (3147c4db, MEASURE.md): every N1 run counts 61-66% of
  dead octave strings heard (BP 7.8%), n1j-c 45%. The fast bench's 0/14 was
  one note. Recommendation in PROGRESS: do not promote n1i-s2.
- n1k x 4 seeds (arch c, n1i settings): n1k and n1k-s2 fail the fast check
  (laptop_noisy left-out; n1k also dead 1/14); n1k-s3 and n1k-s4 pass all
  four gates (Five guitar measured). All four leak on the suite (97-102 of
  154), like n1i-s2. Arch c brings nothing over n1i-s2.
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

**Running**: nothing. The old runner ended ("no jobs left", 23:37). Every
leg-7 measurement is in PROGRESS "Leg 7".

Notes for the next session as dgx-delgado: queue jobs `--priority low`, at
most one of ours queued at a time, until 07:00 (coordinator's rule). Cargo
as dgx-delgado would rebuild deps into the shared target dir and is refused
(libsqlite3-sys build script: Operation not permitted): run
`/home/dgx-personal/projects/.target-w1/release/detect-bench` directly (the
mvp-ml build of 18:10), or build into a new target dir of your own. Wrappers:
`/home/dgx-delgado/scratch/ml7/{ds-models,fiveguitar,s4-both}.sh`.

**Next** (owner first): the owner decides; the recommendation is keep BP.
Model work that could change it: real labelled dead-string chords (card #85);
gate development on the dead-string suite (the `gaps` drills are the only
lever that moved it, 66 -> 45%); if the octave-onset rule is pursued, fix
review findings 1, 3, 6 on `mvp-ml-octave-onset` and re-run its matrix
(needs a rebuild: own target dir).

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
