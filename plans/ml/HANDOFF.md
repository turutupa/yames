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

# ML track: handoff after leg 4 (2026-11-20, 10:00 PT)

Branch `mvp-ml`, worktree `~/projects/yames-mvp-ml`, cards #103, #119, #117.
Not pushed. State and numbers: `PROGRESS.md`; full tables: `results/`.
Rules: `PLAN.md`.

## Where it stands

- **Revamp** 05644eec merged (9741adad), no conflicts.
- **Verifier, card #119** (9284a763): a note that only rang on from the
  stroke before (no attack, pitch plainly sounding before, no start, the
  stroke it rings from 0.25 s or more back and written to have ended, no
  legato neighbour in between) is now No, not "couldn't tell". Basic Pitch:
  0 worse / 4 better, baseline `plans/detection/baselines/fast.json` re-made
  with Basic Pitch (only `omitted` cells moved), GuitarSet unchanged.
  Reviewed (opus): 2 bugs and 4 risks found and fixed. Gates green:
  test:rust, test:rust:detect, detect:check. **Ready to go to revamp**
  (it is Basic-Pitch-safe on its own; cherry-pick 9284a763 after its gates).
- **N1**: n1b-clean is the candidate, now **5 worse / 71 better** (was 14
  worse): left-out caught 82 to 92% pooled (BP 86), chord tones 2 to 45%,
  sweeps 6 to 83%; GuitarSet picked wrongly declined 2.5 to 2.6%. The 5:
  four slide-timing scatter cells (n=4, a measurement artefact: spread over
  the notes each model confirms) and `harmony|di|strummed|inside_precision`
  98.9 to 96.5 (octave-up ghost notes in the free-play decoder). **Promoted:
  nothing.** Trained and measured, none better than n1b-clean: n1c (hard
  negatives), n1d (arch c, attack features), n1e (n1d + octave negatives).
- **T1 (card #117)**: t1b on AG-PT-set (second-player check, acoustic):
  picked called legato at p >= 0.9 is 2 of 14,884; legato itself is not
  labelled there, so still open. NNEF via `tools/t1-nnef`: 1.55 ms an onset
  on an A725 core (0.37 s a minute at 4 onsets/s).
- Checkpoints: `~/projects/.models/yames-ml/{n1c,n1d,n1e}` (+ the earlier
  ones). Bench outputs `.detect-bench/v7-*` (final rule), `v5-n1{c,d,e}`.

## Waiting on others

1. **Owner / orchestrator**: the slide scatter cells (n=4) can only pass if
   the gate compares the notes both models confirm; the key/chord cell is
   M7's free-play decoder (an octave check on decoded onsets is the likely
   fix). Until one of those moves, n1b-clean cannot be 0 worse.
2. **Owner corpus (card #85)**: the only real legato from a second player.
   `tools/corpus/ingest.py` arrived with revamp: check whether it covers
   PLAN.md A.4 before writing `tools/ml/factory/ingest_corpus.py`.

## Next leg, in order

1. If the gate or the decoder moves: re-run `tools/ml/scripts/final_eval.sh
   n1b-clean` and write the promotion case.
2. A decode-side octave-ghost check in `harmony/notes.rs` (M7 owner's file)
   measured with n1b-clean and BP; or train against the bench synth's
   timbre family (not the bench itself).
3. T1 on owner-corpus legato when card #85 lands.

## Reproduce

`tools/ml/reproduce.sh [env|data|baseline|n1|t1|fiveguitar|all]`; new runs
n1c/n1d/n1e are in `config.json` (each `--init n1b-clean` or `n1d`). Table:
`python -m tools.ml.scripts.table119 <label>=<fast dir>,<gs05 dir> ...`.
Local debug patch for per-note pre/rise/attack: `/tmp/l4/debug-local.patch`
(not committed; /tmp may not survive).
