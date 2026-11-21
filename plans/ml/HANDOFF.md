# ML track: handoff after leg 5 (2026-11-20, evening PT)

Branch `mvp-ml`, worktree `~/projects/yames-mvp-ml`, cards #103, #119, #130.
Not pushed. State and numbers: `PROGRESS.md` ("Leg 5"); tables:
`results/n1f.md`. Rules: `PLAN.md`.

## Where it stands

- **Revamp 3deffd59c9 merged** (6542911d; `verifier.rs` conflict, revamp's
  side). Gates green: test:rust, test:rust:detect, detect:check 0 worse.
- **Timing gate** (1f0221e6, owner's decision): a `*_ms` cell is gated only
  with n >= 10 notes (paired n where paired), else `advisory`.
  `eval::TIMING_MIN_N`, 4 unit tests (`cargo test --release --features
  detect-tract --bin detect-bench`). Gated 1704 -> 1653; Basic Pitch 0
  worse. **Needs an independent review before it goes to revamp** (it is
  `detect-bench` code, M7/M4's bench; small: `eval.rs` check + main.rs print).
- **Octave ghosts (card #130), model-side**: new drill `stacks` and set
  `synth-oct-v1` (the octave above a stack labelled silent), `--octave-attack`.
  n1f / n1g / n1h from n1b-clean: key/chord DI strummed 96.5 -> 100.0 for all
  three. **n1f: final_eval 0 worse / 72 better** (promotion case in
  PROGRESS). Its cost: GuitarSet 05 chord tones wrongly declined 3.9 (BP) ->
  4.5% (n1b-clean 3.7); bench chord tones confirmed 99 -> 94 (BP 57).
  n1g: 2 worse (dead chord tone counted heard 3/14, pooled slide timing);
  n1h: 0 worse but dead chord tone 1/14 and GuitarSet 4.1.
- **Promoted: nothing.** No shipped build sets `YAMES_NOTE_MODEL`.
- Checkpoints `~/projects/.models/yames-ml/{n1f,n1g,n1h}` (`*-final.nnef.tar`).
  Bench outputs `.detect-bench/{n1f,n1g,n1h}-final`, `gs05-*-final`,
  fresh references `l5-base-bp`, `l5-gs05-bp`, `l5-n1b-clean-check`,
  `l5-gs05-n1bc` (all with the merged verifier).

## Waiting on others

1. **Owner**: promote n1f as is (gate 0 worse; +0.6 pt real chord tones
   declined against BP), or ask for a variant that keeps GuitarSet <= 3.9.
2. Independent review of 1f0221e6 (timing gate) before cherry-picking to
   revamp.
3. Owner corpus (card #85) for T1 legato, unchanged.

## Next leg, in order

1. If the owner wants GuitarSet kept: one run between n1f and n1g, e.g.
   n1f's args with `--octave-neg 1` (attack weight only) and synth-oct 0.12,
   or n1f plus a GuitarSet-weighted anchor on chord frames; accept only if
   detect:check 0 worse, dead chord tone 0, GuitarSet chord declined <= 3.9.
   `tools/ml/scripts/final_eval.sh <run>`, then the table:
   `python -m tools.ml.scripts.table119 BP=l5-base-bp,l5-gs05-bp n1f=n1f-final,gs05-n1f-final <run>=<run>-final,gs05-<run>-final`.
2. Five guitar agreement for n1f (`tools/ml/reproduce.sh fiveguitar`), not
   yet measured.

## Reproduce

`tools/ml/reproduce.sh [env|data|baseline|n1|t1|fiveguitar|all]`; the new set
and runs n1f/n1g/n1h are in `config.json`. Heavy jobs on the shared box: one
at a time, `flock /tmp/yames-ml-heavy.lock`, memory guard >= 20 GB, a
`systemd-run --user --scope -p MemoryMax=40G` cap (wrapper used this leg:
`/tmp/ml5-heavy.sh`, not committed). `guarded_train.sh` needs
`YAMES_ML_ANYTIME=1` outside 20:00-06:50 PT weekdays.
