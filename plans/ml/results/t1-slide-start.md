# The slide-start quirk in both synths (card #140, 2026-11-21)

**Status: fixed behind a version in both synths; bench default still version 1, waiting on the independent review
before 2 becomes the default.**

## The bug

A note written as the START of a slide carries its own `slide` mark (the app's DSL marks the note a slide leaves; the
note slid TO gets `slide_from`). Both synths took the legato branch for any note with a `hammer`, `pull`, `tap` or
`slide` mark whose string was still ringing:

- bench `src-tauri/src/bin/detect-bench/synth.rs::render_strings`: `legato_tech = hammer || pull || tap || slide`;
- factory `tools/ml/factory/synth.py::render_strings`: `legato = tech & {hammer, pull, tap, slide} and previous_sounding`.

With no `slide_from`, the slide branch was skipped and the note fell into the hammer-on branch: no pick, a thump. Its
truth (bench, `kind_of`: `slide` only counts with `legato`, so `picked`) and its label (factory
`takes.technique_class`: picked) say picked.

## The fix

A note is legato for its slide mark only when it is slid to (`slide_from`). Version 2 of each synth picks a slide's
start; version 1 keeps the old audio.

- Bench: `detect-bench run|render|parity --bench-synth 1|2` (`synth::BENCH_SYNTH`, `about.benchSynth`; baselines
  per version: `fast.json` / `fast-no-model.json` for 1, `fast-synth2.json` / `fast-synth2-no-model.json` for 2; the
  check refuses the other version's baseline). Default 1 until reviewed.
- Factory: `render_strings(rev=2)`, `render --synth-rev 1|2` (default 2; recorded in the set's manifest and each
  Take's meta). Old sets reproduce with `--synth-rev 1`; `YAMES_PACKS` points `takes.py` at an older copy of the
  packs (synth-v1 was rendered from the packs at `eb1a5e7128`: 4,760 jobs, the same 4,696 Takes).
- In both, a fixed slide start still draws version 1's random numbers from the Take's generator (and drops them),
  and its pick's noise comes from its own generator. So every other note of every Take is the same sample: the
  bench test `v2_picks_a_slide_start_and_moves_nothing_else`; `tools/ml/scripts/slide_start_count.py --check`
  (largest change elsewhere 0.0 on 25 Takes); and the re-rendered sets byte for byte (below).

## Training sets

`python -m tools.ml.scripts.slide_start_count` (notes rebuilt from each recipe, no audio):

| set | jobs | Takes with a slide start | slide-start notes (labelled picked) | picked labels | legato labels |
|---|---|---|---|---|---|
| synth-v1 | 4,760 | 167 (3.5%) | 469 | 238,271 | 41,617 |
| synth-pl-v1 (legato played picked) | 1,114 | 0 | 0 | 81,064 | 0 |
| synth-lg-v2 (soft finger) | 1,914 | 205 (10.7%) | 587 | 64,551 | 80,429 |

synth-pl-v1 strips every legato mark, so it is not affected. Re-rendered with `--synth-rev 2` (config.json):

| new set | from | labels | audio items that differ | Takes |
|---|---|---|---|---|
| synth-v3 | synth-v1 | identical | 501 of 14,088 | 167 (3 chains each) |
| synth-lg-v3 | synth-lg-v2 | identical | 615 of 5,625 | 205 |

Only the affected Takes moved. N1 runs also train on synth-v1 (another worktree); their picked onsets in these 167
Takes were thumps too. That is for the N1 owner to weigh; the other worktree's `synth.py` has the same branch.

**Should t1j be retrained on it?** Yes, as a check rather than a fix: 1,056 picked labels that sound like hammer-ons
are label noise exactly in T1's hard cell (a picked note on a ringing string, the class t1j is unsure about), but
they are 0.2% (synth-v1) and 0.9% (synth-lg-v2) of the picked class. Expect a small move. `t1k` = t1j's recipe on
synth-v3 and synth-lg-v3 (`--drop synth-v3@di:hammer+tap`), two seeds, gated as t1j was.

## The bench, version 1 against version 2 (fast, 357 Takes)

Only the `slides` Takes' audio changes. Basic Pitch, no technique model:

| cell | v1 | v2 |
|---|---|---|
| `good|all|picked|onset_heard` (live detector, n 1,897) | 99.89% | **100%** (the two misses were these slide starts) |
| `good|all|picked|final_right` | 99.89% | 100% |
| `good|all|slide_to|verifier_yes` (n 28) | 75.0% | **85.7%** (the slid-to note after a real pick) |
| `good|all|slide_to|verifier_no` | 3.6% | 0% |
| `good|all|slide_to|verifier_scatter_ms` | 16.5 | 5.3 |
| `wrong|all|picked|pitch_right` (n 196, lower is better) | 0.5% (1) | 1.5% (3) |
| `wrong|all|picked|final_caught` | 99.0% | 98.5% |
| `takes|all|all|spurious_per_min` | 0.301 | 0.290 |

53 gated cells move in all (75 with info cells), every one in a `slides` Take
(`/tmp/t1-5/bench/bp-v{1,2}/notes.jsonl`). The worse ones: two slide starts played wrong (+1 or +2 semitones), now
picked, that the pitch pass (right notes) reads as right where it read the old hammer-on as wrong; a pitch-pass
question, not a synth one. v1 with the new code is 0 worse / 0 better against `fast.json`; v2 against its own new
baseline is 0 / 0.

T1 (`YAMES_TECH_MODEL`), same Takes:

| model | v1: picked caught / good legato called picked (asked) | v2 |
|---|---|---|
| t1d | 22 of 84 (DI 0 of 12) / 0 of 354 | 21 of 84 (DI 0 of 12) / 0 of 357 |
| t1j | 38 of 84 (DI 4 of 12) / 0 of 354 | 35 of 84 (DI 3 of 12) / 0 of 357 |

The 0/354 bar holds on v2 (0/357: three more slid-to notes reach T1). t1j loses 3 picked catches, all slide targets
in `slides|picked_legato`: in v1 the note before them was a hammer-on-like slide start, in v2 a real pick, so T1 now
sees picked then picked, which it is less sure of. t1d moves by one.

## Asked of the reviewer

Is version 2 a correct and complete fix (both synths), is the old audio exactly reproducible under version 1, does
the version guard keep old and new baselines apart, and can 2 become the bench default?
