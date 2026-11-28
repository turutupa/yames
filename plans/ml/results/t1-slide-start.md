# The slide-start quirk in both synths (card #140, 2026-11-21)

**Status: fixed behind a version in both synths; reviewed (approve with fixes, all applied); bench synth 2 is now
the default. The review also found the factory's slid-to notes rendered as picks (rev 3). t1j retrained on the
fixed sets (t1k, two seeds) passes every bar and is the new flag candidate (section "t1k").**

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
  check refuses the other version's baseline, and `--update-baseline` refuses to overwrite it). Default 2 since the review below.
- Factory: `render_strings(rev=)` (required), `render --synth-rev 1|2|3` (default 3; recorded in the set's manifest and each
  Take's meta). Old sets reproduce with `--synth-rev 1`; `YAMES_PACKS` points `takes.py` at an older copy of the
  packs (synth-v1 was rendered from the packs at `eb1a5e7128`: 4,760 jobs, the same 4,696 Takes).
- In both, a fixed slide start still draws version 1's random numbers from the Take's generator (and drops them),
  and its pick's noise comes from its own generator. So every other string, and the affected string before the changed note, is the same sample (later notes on that
  string ring on from a new state): the
  bench test `v2_picks_a_slide_start_and_moves_nothing_else`; `tools/ml/scripts/slide_start_count.py --check`
  (largest change elsewhere 0.0 on 25 Takes); and the re-rendered sets byte for byte (below).

## Training sets

The review (below) found a second, larger bug of the same kind, in the factory only: `takes.build_take` sets a
slid-to note's `slide_from` but does not give it a `slide` mark (the bench's `cases.rs` does), and the synth's slide
branch asked for the mark. So in rev 1 and 2 a slid-to note was rendered as a **pick** while its label says `slide`
(`slid = slide_from and the string ringing`). **Rev 3** slides it (`slide_from` decides, as the label does), and
picks a slide's start as rev 2. Rev 2 was never used for training; its sets were set aside.

`python -m tools.ml.scripts.slide_start_count` (notes rebuilt from each recipe, no audio), against the stored labels:

| set | jobs | affected Takes | slide starts (labelled picked, rendered hammer-on) | slid-to notes (labelled slide, rendered picked) | slide labels in the set |
|---|---|---|---|---|---|
| synth-v1 | 4,760 | 260 | 469 | **2,437** | 2,580 (94% wrong) |
| synth-pl-v1 (legato played picked) | 1,114 | 0 | 0 | 0 | 0 |
| synth-lg-v2 (soft finger) | 1,914 | 293 | 587 | **3,279** | 3,382 (97% wrong) |

So T1's synthetic `slide` class was, nearly all of it, "a pick and then pitch steps", and 1,056 picked labels sounded
like hammer-ons. The real sets (EG-IPT's slides) were right. `--check 20`: on 20 affected jobs a set, every string
without an affected note, and each affected string before its first affected note, is the same sample in rev 1 and 3
(largest difference 0.0, each string rendered apart inside the full Take: `render_strings(per_string=)`); 28 affected
strings changed.

Re-rendered with `--synth-rev 3` as synth-v3 (synth-v1's jobs and packs) and synth-lg-v3, `tools/ml/scripts/t1k_chain.sh`
step 0. Labels identical to the old sets'; audio differs only in the affected Takes: synth-v1 to synth-v3 780 of
14,088 items (260 Takes), synth-lg-v2 to synth-lg-v3 879 of 5,625 (293 Takes). N1 runs also train
on synth-v1 (another worktree, whose `synth.py` has both branches): its slid-to onsets there were picks. That is for
the N1 owner to weigh.

**Should t1j be retrained on it?** Yes. The slide-start half is small (0.2% and 0.9% of the picked class, though in
T1's hard cell), but the slide class was mostly mislabelled picks, which teaches "a bright attack on a new pitch can
be legato": the very hesitation t1j shows on the bench's picked notes. `t1k` = t1j's recipe on synth-v3 and
synth-lg-v3 (`--drop synth-v3@di:hammer+tap`), seeds 20261119 and 20261122 (`t1k`, `t1k-s2`), gated as t1j was. The
trainer draws the same windows (same labels, same seeds), so t1k against t1j is the fix alone.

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

## t1k: t1j retrained on the fixed sets (2026-11-21 evening)

`tools/ml/scripts/t1k_chain.sh` (log `/tmp/t1-5/t1k_chain.out`): t1j's recipe on synth-v3 and synth-lg-v3
(`--drop synth-v3@di:hammer+tap`, `--init t1d`), seeds 20261119 (`t1k`) and 20261122 (`t1k-s2`). Bench cells read
from each run's `results.json` (`tech|<chain>|all|...`); bench synth 1 = `.detect-bench/<run>-on-check` (t1d, t1j:
`/tmp/t1-5/bench/<run>-v1`), bench synth 2 = `.detect-bench/<run>-on-v2` (t1d, t1j: `/tmp/t1-5/bench/<run>-v2`).

| model | v1: picked caught (di + di_gain) / good legato called picked / good legato answered | v2 |
|---|---|---|
| t1d | 22 of 84 (0 of 24) / 0 of 354 / 308 | 21 of 84 (0 of 24) / 0 of 357 / 310 |
| t1j | 38 of 84 (8 of 24) / 0 of 354 / 264 | 35 of 84 (7 of 24) / 0 of 357 / 269 |
| t1j-s2 | 30 of 84 (5 of 24) / 0 of 354 / 269 | 29 of 84 (5 of 24) / 0 of 357 / 274 |
| **t1k** | **39 of 84 (10 of 24)** / **0 of 354** / 265 | **35 of 84 (9 of 24)** / **0 of 357** / 269 |
| t1k-s2 | 37 of 84 (7 of 24) / 0 of 354 / 270 | 34 of 84 (5 of 24) / 0 of 357 / 274 |

detect:check with t1k and with t1k-s2 on (bench synth 1, `fast.json`): 1,704 gated, 0 worse / 0 better. t1k on
bench synth 2 against `fast-synth2.json` (`.detect-bench/t1k-on-v2-check`, binary `/tmp/t1-5/detect-bench-e`):
1,704 gated, 0 worse / 0 better, and its tech cells equal the chain's own v2 run (built 17:14) to the note.

Real audio (`t1_gates.py`, from each run's `eval.json` and `agpt*.json`):

| bar | t1j | t1j-s2 | t1k | t1k-s2 |
|---|---|---|---|---|
| EG-IPT neck legato called picked, as recorded + DI via 6 chains (10,764) | 1 | 3 | 1 | **0** |
| AG-PT picked called legato, as recorded (gate <= 0.05%) | 0.000% | 0.000% | 0.007% (1) | 0.007% (1) |
| AG-PT via phone AGC / noisy laptop | 0.060 / 0.141% | 0.060 / 0.175% | 0.074 / 0.101% | 0.067 / 0.128% |
| AG-PT picked caught, as recorded | 54% | 57% | 56% | 55% |
| EG-IPT held-out picked caught, as recorded | 91% | 93% | 91% | 92% |
| real legato coverage, the app's sum (`t1_app_gates.py`, EG-IPT, 7 cells) | 91.8% | 92.1% | **92.6%** | **92.9%** |

(`t1_app_gates.py t1j t1j-s2 t1k t1k-s2`, run 11-21 21:15; t1j's 91.8% and 1 of 10,764 reproduce `t1f.md`. Every
one of the 7 cells gains or holds; the noisy laptop gains most, 91.1 to 93.3-93.5%.)

**Verdict: t1k replaces t1j as the flag candidate** (`/home/dgx-personal/projects/.models/yames-ml/t1k/t1k.nnef.tar`).
Same recipe on correctly rendered data, and against every bar it holds or gains: bench 0 of 354 and 0 of 357, picked
caught 39 / 35 of 84 (t1j 38 / 35), DI 10 / 9 of 24 (t1j 8 / 7), detect:check 0 worse on both bench synths, EG-IPT
legato called picked 1 of 10,764 (as t1j), coverage +0.8 points. The one bar it moves the wrong way is AG-PT picked
called legato as recorded, 0 to 1 of 14,884 (0.007%, the gate is 0.05%; t1d had 2). The two seeds agree more closely
than t1j's (37-39 against 30-38 of 84 on v1; 0-1 against 1-3 EG-IPT false calls), so the gain over t1d is not one
lucky seed. Not done: a validation set rendered in rev 3 (`train.t1 --eval` still reads synth-v1); the owner's
second-player legato (card #85) remains the real test.

Note on the synthetic validation rows of `eval.json`: `train.t1 --eval` still validates on **synth-v1**, whose
`slide` labels are mostly picks (above). t1k's synthetic slide recall there drops (DI via chains 93-98% to 79-93%,
coverage 61-77% to 36-54%) because it no longer calls "a pick then pitch steps" a slide; that is the fix, not a
loss. Real slides (EG-IPT, t1j to t1k): as recorded recall 90 to 89%; DI via the 6 chains 76-94% to 88-94% (the noisy
laptop gains most), precision at 0.9 96.5-100% to 95.5-100%.

## Review (independent, fresh agent, 2026-11-21)

Verdict: **approve with fixes.** The bench fix and its plumbing are correct; version 1 is byte-identical to the old
audio (the draw counts match in both synths, soft finger and short notes included). Findings and what was done:

1. BUG (factory, older): slid-to notes rendered as picks, labelled slide. Fixed: rev 3 (above).
2. BUG: `reproduce.sh` (and `t1f_chain.sh`, PROGRESS.md) rebuilt synth-v1 with the new default. Fixed: `--synth-rev 1`
   and the packs at `eb1a5e7128` (`git archive`), synth-v3 added.
3. RISK: different rev defaults by entry point. Fixed: `render_strings(rev=)` is required; `render._run` reads the job's.
4. RISK: the manifest named the packs as a fixed string. Fixed: `str(takes.PACKS)`.
5. RISK: the "nothing else moved" tests could not fail (the other notes rendered before the fixed one; the script
   compared by construction). Fixed: the bench test puts notes on strings 1, 5 and 6 and compares each string's own
   output inside the full Take (`render_strings_core(per_string)`); the script does the same.
6. NIT: "every other note is the same sample" overclaimed. Fixed wording: other strings, and the string before the note.
7. RISK: `--dump-verdicts` keyed verdicts by note id across passes. Fixed: pass 0 only.
8, 9. NITs in the scripts. Fixed.
10. NIT: `render` / `parity` outputs did not record the version. Fixed (`bench-synth.json`, `benchSynth`). `harmony`
    renders with the default version, as before.
11. RISK: `--update-baseline` could overwrite the other version's baseline. Fixed: refused.

After the fixes the default is 2: `run --fast --check` 0 worse / 0 better against `fast-synth2.json` (1,704 gated),
`--no-model` 0 / 0 against `fast-synth2-no-model.json` (608), `--bench-synth 1` 0 / 0 against `fast.json`.
