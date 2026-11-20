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
