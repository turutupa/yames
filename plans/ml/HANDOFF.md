# ML track: handoff

Both lines are merged on branch `relay-ml-merge` (first section). Below it: the technique line's
handoffs (`mvp-ml-t1`, T1-5 back to T1-2), then the note-model line's (`mvp-ml`, leg 7 and leg 6).

## Merged onto the integration head, 2026-11-22

Branch `relay-ml-merge` (worktree `/home/dgx-personal/projects/yames-relay-ml`), cut from `coach-in` 953b60c9,
not pushed, not merged into `revamp`. `mvp-ml-octave-onset` is NOT in it.

What was merged, in order: `mvp-ml` 49036865 (clean); `mvp-ml-t1` 307e87cd (six conflicts, below); the
dead-string suite's synth-2 baseline; `coach-in` acc62dbd (clean: locales, a layout spec, coach docs).

Conflicts, both sides kept in each:
- `detect-bench/eval.rs`: `CheckOutcome` has both sides' fields; `check()` has T1's signature and keeps the order
  Info skip, tech| skip, missing, paired, then the timing gate (advisory under 10 notes in the baseline). The test
  modules shared helper names: mvp-ml's are in `mod timing_gate_tests` (a local `check()` calls the new one with
  the technique model off), T1's in `mod tests`.
- `detect-bench/main.rs`: both sides' lines (advisory, skipped tech|, FAILED); gated = non-info cells - advisory -
  tech skipped (disjoint).
- `tools/ml/factory/render.py`: `--kinds` and `--picked-legato/--legato/--soft-finger/--synth-rev` all work, each
  side's job list unchanged; `--kinds` with `--picked-legato`/`--legato` is an error (neither side combined them).
- `tools/ml/config.json`, `tools/ml/reproduce.sh`: both. synth-oct-v1/-v2 now say `--synth-rev 1` (the factory's
  default is rev 3; those sets were rendered with the old synth = rev 1).
- This file: both lines' handoffs. An independent review of the three code resolutions found no loss.

Dead-string suite (T1-5 "merge note"): `--bench-synth 1 --check` against `dead-strings.json` 0 worse / 0 better
(104 gated); `--update-baseline` wrote `dead-strings-synth2.json`; the two files' 152 metrics and `verifierTimes`
are equal. MEASURE.md names the new file.

Gates, every flag unset (reference: `coach-in` 953b60c9 in the same worktree):

| gate | coach-in | merged |
|---|---|---|
| detect:check | 0 worse / 0 better, 1,704 gated (`fast.json`) | 0 worse / 0 better, 1,653 gated (`fast-synth2.json`; 51 timing cells advisory) |
| test:rust / test:rust:detect | 1,288 / 1,290 | 1,308 / 1,312 |
| test:rust:bench | (none) | 15 |
| grading, pitch, dsp, highbpm | pass | pass |
| detect:parity | not run | ok, 0 verdict flips, 0 late-grade flips |
| tsc, build | pass | pass |
| vitest | 53,276 passed, 1 file fails | the same |

The vitest file `TabStage.render.test.tsx` fails on both for the same reason: Vite refuses the alphaTab font
because `node_modules` is a symlink to another worktree ("Denied ID .../yames-revamp/node_modules/..."): this
worktree's setup, not code. The 1,704 to 1,653 change is the timing gate (mvp-ml) and synth 2 is T1's default.

With a flag set (one run each): `YAMES_NOTE_MODEL=.../n1i-s2/n1i-s2-final.nnef.tar`, `--bench-synth 1 --check`:
0 worse / 71 better against `fast.json` (chord tones confirmed 56.5 -> 92.9%), as in leg 6; on the dead-string
suite dead octave strings heard 7.8 -> 66.2% (102 of 154), others 0 -> 30.4% (17 of 56), as in leg 7.
`YAMES_TECH_MODEL=.../t1k/t1k.nnef.tar`, `--check` (synth 2): 0 worse / 0 better, ran on 357 Takes, 0 failed;
picked caught 35 of 84, good legato called picked 0 of 357, as in `results/t1-slide-start.md`.

Env flags, all off by default (unset or empty = as `coach-in`): `YAMES_NOTE_MODEL` (a candidate note model
file), `YAMES_TECH_MODEL` (the technique classifier, report only: nothing on screen), `YAMES_VERIFY_SOFT_RISE`
(0.3 to 0.9; an experiment). No threshold, default model or baseline number changed.

Owner's try-it kit for a Windows PC: `/home/dgx-delgado/scratch/yames-test-out/ml-kit/` (not in the repo).

# T1-5, resumed 11-21 evening (cards #140, #141): branch `mvp-ml-t1`

The first T1-5 agent stopped at 19:17 (budget). Resumed by a new agent running as the Linux user `dgx-delgado`
(paths below are absolute: `/home/dgx-personal/projects/...`; that user's `~/projects`).

State found:
- **#140 (slide-start quirk) done and reviewed** (`results/t1-slide-start.md`; commits d5c08284, 1c88aba0): bench
  synth version 2 (`--bench-synth 2`, now the default, baselines `fast-synth2*.json`), factory `--synth-rev 3`; the
  review also found the factory's slid-to notes rendered as picks (94-97% of synthetic `slide` labels). Sets
  synth-v3 and synth-lg-v3 rendered. The only uncommitted change was the re-render's diff numbers in that file
  (coherent; committed with this section).
- **#141 (legato recall) diagnosed, flag built, reviewed** (`results/t1-legato-recall.md`; c03d6cfb, 210983db):
  the loss is the note model's "sounding" output on quick quiet mic notes, not the onset detector or the rule;
  `YAMES_VERIFY_SOFT_RISE` off by default, 0 worse on detect:check, not recommended for default.
- **`tools/ml/scripts/t1k_chain.sh` finished** (both instances, the second at about 20:20; log
  `/tmp/t1-5/t1k_chain.out`): t1k and t1k-s2 trained (t1j's recipe on synth-v3 / synth-lg-v3, seeds 20261119 and
  20261122), evals, AG-PT, NNEF (`.models/yames-ml/t1k{,-s2}/t1k{,-s2}.nnef.tar`, 0.62 ms an onset, NNEF = ONNX),
  detect:check on bench synth 1 with each on: 1,704 gated, 0 worse / 0 better; bench synth 2 runs in
  `.detect-bench/t1k{,-s2}-on-v2`. Results and verdict: `results/t1-slide-start.md`, section "t1k".

Done in the resumed session:
- t1k measured to t1j's bars (`t1_app_gates.py`, t1j-s2 on bench synth 2, t1k `--check` on bench synth 2: 0 worse
  against `fast-synth2.json`). **t1k is the flag candidate** (`.models/yames-ml/t1k/t1k.nnef.tar`): table and verdict
  in `results/t1-slide-start.md`, section "t1k". The reviews of #140 and #141 are recorded in the two results files
  (sections "Review"); the raw review files are not on disk any more.
- `npm run test:detect` green at 42a20dbc (11-21 21:52, all flags unset): test:rust 1241, test:rust:detect 1245,
  test:rust:bench 6, the node suites, detect:check 0 worse / 0 better against `fast-synth2.json` (1,704 gated).
  Run as another user, `take_video`'s tests need `TMPDIR` set to a dir of one's own (they use fixed names under
  the temp dir, and `/tmp` holds `dgx-personal`'s copies: 15 Permission denied failures otherwise).
- The heavy lock `/tmp/yames-ml-heavy.lock` belongs to `dgx-personal` and `dgx-delgado` cannot open it (`/tmp` is
  sticky, `flock` opens with O_CREAT): the resumed session's jobs ran through the job queue without it.

**For the merge into the integration branch (with every flag off).** Since bench synth 2 is the default, the bench
appends `-synth2` to every synthetic suite's baseline name (`detect-bench/main.rs`, `synth_suffix`, about line 412;
`recordings` is exempt). `mvp-ml`'s `--suite dead-strings` has only `dead-strings.json`, so after the merge
`run --suite dead-strings --check` looks for `dead-strings-synth2.json` and fails. Its cases (`cases::dead_strings`)
have no slide marks, so versions 1 and 2 render it byte for byte. Recommended: after the merge, make the v2 file
the same way the fast suite got one, and show it changed nothing:
`detect-bench run --suite dead-strings --bench-synth 1 --check` (0 / 0 against `dead-strings.json`), then
`detect-bench run --suite dead-strings --update-baseline` (writes `dead-strings-synth2.json`; the refusal only
fires when a file of the other version already sits at that path), then compare the two files' `metrics` (expected
equal). Do not make the suffix fall back to the unsuffixed file: the check refuses a baseline of the other version
by design, and a suite with slides would then compare other audio. Any other suite added on another branch needs
the same.

Next, in order:
1. The owner: whether t1k goes behind `YAMES_TECH_MODEL` in place of t1j (report only, off by default), and
   `t1-bench-finger.md` (keep the 0/354 bar: decided, kept).
2. Optional: a rev-3 validation set for `train.t1 --eval` (it still reads synth-v1, whose slide labels are wrong, so
   synthetic slide rows understate t1k); the No-to-Unsure idea of the #141 review (`t1-legato-recall.md` section 4)
   once a botched-hammer-on bench case exists; owner corpus (card #85) for real second-player legato.
3. N1 owner: synth-v1 (used by N1 training in `yames-mvp-ml`) has the slid-to-as-pick bug; synth-v3 is the fixed
   copy with the same labels.

# T1-4 (card #137, 2026-11-21 day): branch `mvp-ml-t1`

Worktree `~/projects/yames-mvp-ml-t1`; not pushed. Results: `results/t1-di-diagnosis.md`, `results/t1f.md`,
`results/t1-bench-finger.md` (a reviewed proposal waiting on the owner).

- **Diagnosis**: the DI picked notes sit at p(picked) 0.4 to 0.8 (hammer the runner-up); they are plainly picked
  and the bench truth is fair. Cause: the factory synth's hammer-on and pull-off are, on a DI, as bright as its
  picks (HF jump +28 dB; a real EG-IPT one +8).
- **Fix**: a calibrated soft finger in the factory (`factory.render --legato --soft-finger`, set **synth-lg-v2**,
  seed 20261121, `--variants 3 --drills 1200`), trainer `--drop synth-v1@di:hammer+tap`.
  **t1j is the new flag candidate** (`~/projects/.models/yames-ml/t1j/t1j.nnef.tar`): bench picked caught 22 to 38
  of 84, DI 0 to 8 of 24, 0/354 kept, EG-IPT legato called picked 2 to 1 of 10,764, AG-PT 0.000%, detect:check 0
  worse off and on, real legato coverage (app's sum) 92.2 to 91.8%.
- `t1_gates.py`'s "legato answered" is per class and under-counts what the app says; use `t1_app_gates.py` for
  coverage (t1e lost nothing there).
- Tools: `detect-bench run --dump-tech <jsonl>` (each note's technique window), `--bench-finger soft` (experiment),
  `scripts/t1_di_diag.py`, `t1_finger_cal.py`, `t1_app_gates.py`; chain `scripts/t1f_chain.sh <run ...>` (one hold
  of the lock: dumps, render, train, evals, NNEF, bench, dumps).

Next: owner decision on `t1-bench-finger.md` (recommended: keep the bar, revisit the bench's hammer-on with the
owner corpus, card #85); the slide-start quirk in both synths (separate fix and re-baseline); the verifier hears 21%
fewer soft hammer-ons; t1f/t1i (DI 15-16 of 24, coverage +2-3 points) are the runs to revisit if the bar changes.

# T1-3 (card #131, 2026-11-21 night): branch `mvp-ml-t1`

Worktree `~/projects/yames-mvp-ml-t1`; not pushed. Commits f6c7644e (second-review polish: R1, R2, N1-N4),
4efec1a2 (`--tech-shift-ms`, trainer `--jitter`/`--clean-di`, t1e recipe), then the t1e report.

- Gates green: test:rust 1239, test:rust:detect 1243, test:rust:bench 5; detect:check 0 worse off, with t1d on
  (357 Takes ran, 0 failed) and against a t1d baseline (1,784 gated incl. tech| cells).
- DI: the window offset is not the cause (`results/t1e.md`); t1e (wider jitter, clean DI) passes the gates but
  does not move DI picked caught (1 of 24). **t1d stays the flag candidate.**

Next: dump p(picked) for the 24 bench DI picked_legato notes before more training (near 0.9 or far?); then
either a DI-specific hard-negative set (legato played picked rendered clean, more of it) or accept DI as the
verifier's quiet chain. Still open from `results/t1-wiring-fixes.md`: slid-to soft starts +55 ms; per-thread
technique model in the bench; tap in `is_legato`.

# T1-2 leg (card #117, 2026-11-20 evening): branch `mvp-ml-t1`

Worktree `~/projects/yames-mvp-ml-t1`, cut from `mvp-ml` 6542911d; not pushed, not merged. Numbers:
`PROGRESS.md` (T1-2 paragraph under T1), `results/t1cd.md`, `results/t1-bench.md`.

- **t1c** (chain augmentation) and **t1d** (+ `synth-pl-v1`, legato played picked) trained and measured.
  Through phone-like chains on real legato, "picked" coverage went from 0 to 26% to 64 to 87%, no false accusation
  through any chain. Candidate for the flag: **t1d** (`~/projects/.models/yames-ml/t1d/t1d.nnef.tar`).
- **Wired** behind `YAMES_TECH_MODEL` (report only: `KindTally::picked`, `VerifiedNote::playedPicked`).
  detect:check 0 worse / 0 better with it off and on; test:rust, test:rust:detect, tsc green.
- **Waiting on**: the independent review of `results/t1-wiring-review.md` (orchestrator runs it).

Next, in order:
1. Review fixes, then merge `mvp-ml` into `mvp-ml-t1` (leg 5 merges revamp there; expect conflicts only in
   `PROGRESS.md` / `HANDOFF.md` / `config.json`), re-run `detect:check` off and on.
2. The weak cell: a picked note inside a legato line is caught 17 to 34% (unsure otherwise). Ideas: more
   `synth-pl` weight (it is a quarter of the picked class's real share now), a longer pre-window (the ringing
   note before), or the verifier's own attack strength as a second input.
3. UI: nothing shows `picked` yet. The legato line in `takeMeasures.ts` could add "K were picked" (owner
   decision; 15 locales). Not before a real second player's legato (owner corpus, card #85).
4. Reproduce: `python -m tools.ml.factory.render --name synth-pl-v1 --seed 20261120 --variants 3 --drills 400
   --picked-legato`; runs `t1c`, `t1d` in `config.json`; `tools/ml/scripts/t1_eval_chain.sh` is the whole
   chain (train t1d, evals, `agpt_t1.py --chain phone_agc|laptop_noisy`, `tools/t1-nnef`, detect:check on).

# Note-model line (N1): branch `mvp-ml`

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
