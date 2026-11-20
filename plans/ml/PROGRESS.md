# ML track: progress

Plan and rules: `PLAN.md`. Branch `mvp-ml` (has `mvp-detect` df4a4633 merged:
M4 to M6 and the tract runtime). Board: card #103.

## Environment that worked (DGX Spark, GB10, aarch64)

- venv `~/projects/.venvs/ml`, Python 3.12: `torch 2.14.1+cu130` from the
  PyTorch aarch64 CUDA wheels. **CUDA works on the GB10.** Also onnx 1.23,
  onnxruntime 1.32 (CPU), onnx2torch 1.5.15, scipy, soundfile, librosa, mido.
- GPU use of a training run: 0.6 GB (N1a) to 0.9 GB (N1b) at batch 32. The
  loaders are the bottleneck (CPU): one run alone does about 170 steps a
  minute with 7 workers, three at once about 110 each.
- Rust: `export PATH=$HOME/.cargo/bin:$PATH CFLAGS='-std=gnu11 -Wno-implicit-function-declaration' CARGO_TARGET_DIR=$HOME/projects/.target-ml`.

## A. Data factory: done for leg 1

All in `~/projects/.datasets/yames-synth/` (never in the repo), one format
(`tools/ml/factory/store.py`). Manifests and counts: `tools/ml/manifests/`.

| Set | What | Takes | Recordings | Hours | Licence |
|---|---|---|---|---|---|
| `synth-v1` | 801 pack Exercises x 4 variants (tempo rung, style: good, sloppy, omit, wrong, ringing, weak, dead, flat) + 1,500 procedural drills (chords, melody, legato, slides, taps, bends, vibrato, harmonics, arpeggios, palm-muted chugs); each through DI or high gain and two of laptop mic, phone, phone AGC, noisy, reverberant, Bluetooth-like | 4,696 | 14,088 | 73.2 | own |
| `guitarset-v1` | GuitarSet: mic, pickup mix, and (train) one random mic chain over the pickup; players 00 to 04 train/val, **player 05 held out** | 360 | 1,020 | 8.6 | CC BY 4.0 |
| `techs-v1` | Guitar-TECHS: DI and amp mic, MIDI labels aligned per file (pitch-aware lag, piecewise; 0 files dropped); P1, P2 train/val, **P3 held out** | 104 | 208 | 10.0 | CC BY 4.0 |
| `egipt-v1` | EG-IPT: single gestures (ordinario, staccato, muted, harmonics, hammer-on, pull-off, slide), one player, one guitar, DI + close amp mic + room mic, first 3 s of each file; bridge and middle pickups train/val, **neck pickup held out**. T1 only | 5,022 | 15,066 | 4.5 | CC BY 4.0 |

```sh
PY=~/projects/.venvs/ml/bin/python          # from the repo root
$PY -m tools.ml.factory.render --name synth-v1 --jobs 16     # 2.5 min, seed 20261119
$PY -m tools.ml.factory.real --set guitarset --jobs 6
$PY -m tools.ml.factory.real --set techs --jobs 6
$PY -m tools.ml.scripts.stats synth-v1 guitarset-v1 techs-v1  # manifests + stats.md
$PY -m tools.ml.scripts.check_labels synth-v1 400             # labels against Basic Pitch, per group and chain
```

Known gaps:

- 14 pack Exercises have no `bars` (the newer song-shaped ones) and are
  skipped (56 jobs), and 8 arpeggio drills draw an empty shape (`FAILED`
  lines in `synth-v1.log`). 64 of 4,760 jobs.
- Guitar-TECHS writes a bend as extra notes with no attack: its bend takes
  are left out of training (`train/n1.py::keep`). Only palm mute and
  harmonics are real technique labels there.
- EG-IPT: downloaded whole (23.8 GB zip) and unpacked under
  `~/projects/.datasets/eg-ipt/unpacked/`; adapter `real.py --set egipt` (leg 2),
  used by T1 only (`t1b`). AG-PT-set: not ingested. Five guitar: evaluation
  only (`scripts/fiveguitar.py`), never trained on.
- Owner corpus (card #85): `ingest_corpus.py` is NOT written yet.
- Label timing: Basic Pitch's onset peak sits 0.5 frame before the synthetic
  labels and 0.8 to 0.9 before the real ones (it learnt GuitarSet's
  annotation timing). The loader moves labels by that per set
  (`train/n1.py::SHIFT`) so a trained head keeps the timing the verifier was
  tuned on.

## B. Models

### N1, the note and onset model: trained and measured (leg 2, 2026-11-19 night)

**Recommendation (leg 2, consolidated; see the verifier section below for
leg 3, which fixes the false credit): promote nothing. Keep `n1b-clean` as
the candidate** (the uninterrupted run `reproduce.sh` makes; within a point of
`n1b` everywhere). No candidate passes the rule "beats Basic Pitch across
chains with no regression": every one beats it on every "played as written"
cell, on every chain, on GuitarSet player 05 and on Five guitar, and none
raises "a wrong pitch counted right" (GuitarSet 1.0% to 0.6%, bench 0 to 0),
but every one fails `detect:check` (n1b-clean 19 worse / 28 better) on the
"a note that was not played" family: left-out chord tones counted heard 2 to
26% (n=42), dead chord tones 0 to 21% (n=14), left-out notes counted heard on
phone AGC 1.0 to 6.9% and noisy laptop 0 to 5% (n=101 each), plus slide
timing scatter (n=4). That is false credit, the same kind of error as "a
wrong pitch counted right", so it is a real regression for the player even
though its cause is the verifier's attack rule (below). Unblocking it is the
verifier owners' decision (M4/M6), then a re-baseline with the candidate.

### Verifier onset rule (card #116, leg 3, 2026-11-20): false credit fixed

Decision (card #116): a note is heard only with evidence it STARTED where the
Exercise put it; ambiguous evidence is "couldn't tell", never "missed". Now in
`src-tauri/src/detect/verifier.rs` (on `mvp-ml`, after the merge of `revamp`
80abba1c, M7). On the attack path a Yes becomes Unsure when:

- **ringing**: the pitch sounded just before the attack at 0.7 or more of
  its level over the note, and its own "just started" (onset posterior, or the
  note posterior's climb) peaks under 0.25 (`RINGING_SHARE`, `RESTRIKE_RISE`);
- **strum unclear** (chord tones, also on the no-attack path): the attack is
  under 0.2 of the Take's typical pick and no written pitch of the chord shows
  "just started" at 0.6 (`STRUM_ATTACK`, `STRUM_RISE`). A noise or AGC bump
  under a ringing chord is not a strum; a soft real strum has a string that
  plainly starts;
- **choked** (chord tones written 0.6 s or longer): "sounding" over 0.25 to
  0.5 s after the attack is under 0.04 (`CHOKED_*`): a dead string.

Nothing else changes: no Yes becomes No or Wrong. The experiment patch
(`experiments/verifier-ringing-chord.patch`) is superseded. How the
thresholds were picked: per-note pre/rise/attack/sustain dumped for every
fast-bench and GuitarSet-05 note with both models, and each rule simulated on
both before it was written; an attack-strength rule alone for chords cost 12
points of real GuitarSet chord tones (soft comping), hence the "one string
plainly started" escape, and the choked rule fires on 0 of 1,291 real chord
tones written 0.6 s or longer.

Fast bench, all chains pooled (%):

| | n | Basic Pitch before | Basic Pitch after | n1b-clean before | n1b-clean after |
|---|---|---|---|---|---|
| chord tones confirmed | 168 | 57 | 57 | 99 | 99 |
| slid-to notes confirmed | 28 | 75 | 75 | 100 | 100 |
| palm mute confirmed | 280 | 95 | 95 | 100 | 100 |
| picked confirmed | 1897 | 100 | 100 | 100 | 100 |
| weak hammer-ons confirmed (info) | 168 | 77 | 77 | 92 | 92 |
| left-out note caught | 707 | 85 | 85 | 82 | 82 |
| **left-out note counted heard** | 707 | 0 | 0 | 2 | 0 |
| **left-out chord tone counted heard** | 42 | 2 | 0 | 26 | 0 |
| **dead chord tone counted heard** | 14 | 0 | 0 | 21 | 0 |
| **left-out note counted heard, phone_agc** | 101 | 1 | 0 | 7 | 1 |
| **left-out note counted heard, laptop_noisy** | 101 | 0 | 0 | 5 | 0 |
| **a wrong pitch counted right** (verifier) | 805 | 0 | 0 | 0 | 0 |
| **a wrong pitch counted right** (final grade) | 798 | 0 | 0 | 0 | 0 |

GuitarSet player 05, held out, pooled (%):

| | n | Basic Pitch before | Basic Pitch after | n1b-clean before | n1b-clean after |
|---|---|---|---|---|---|
| picked confirmed | 6926 | 91.0 | 91.0 | 91.1 | 90.9 |
| chord tones confirmed | 10504 | 83.1 | 82.7 | 89.2 | 88.3 |
| chord tones wrongly declined | 10504 | 3.9 | 3.9 | 3.7 | 3.7 |
| left-out note caught | 2466 | 87.6 | 87.6 | 90.5 | 90.5 |
| **left-out note counted heard** | 2466 | 0.9 | 0.9 | 0.8 | 0.7 |
| wrong pitch caught | 1144 | 98.3 | 98.3 | 98.8 | 98.8 |
| **a wrong pitch counted right** (verifier) | 1144 | 1.0 | 1.0 | 0.6 | 0.5 |
| **a wrong pitch counted right** (final grade) | 1144 | 0.9 | 0.9 | 0.5 | 0.4 |

`detect:check` (1,704 gated metrics, against the baseline of the merged code):
Basic Pitch 0 worse / 0 better before and after; the baseline was re-made with
Basic Pitch in the same commit (only `omitted` cells moved: chord tone counted
heard 2.4 to 0%, phone AGC left-out heard 1.0 to 0%, the rest to "couldn't
tell"). n1b-clean: 20 worse / 50 better before, **14 worse / 50 better
after**. Every false-credit cell is now at or under Basic Pitch's. Against
n1b-clean's own run before the rule, only `omitted` and `dead` cells moved: no
note played as written lost its Yes on the fast bench. On GuitarSet the cost
is chord tones confirmed 89.2 to 88.3 (Basic Pitch 83.1 to 82.7): real
re-strums whose own start is too weak to show, now "couldn't tell".

**Promotion: still not recommended** (the rule is 0 worse; n1b-clean is not).
Its 14 worse: 9 are "left-out note caught" (82 against 85 pooled; chord tones
33 to 2%, sweeps 43 to 6%): where a note is left out while the same pitch
still rings, n1b-clean hears the ringing (true) and says "couldn't tell";
Basic Pitch does not hear it and says "missed". Under the card #116 rule that
is the honest answer, so it cannot be fixed in the verifier; the gate would
need those cells re-based on a model that hears ringing strings (owner's
call). The other 5 are not this rule: slid-to timing scatter on four mic
chains (n=4 each, 0 to 1 ms up to 2.5 to 9.8 ms) and `harmony|di|strummed|
inside_precision` 98.9 to 96.5% (the key/chord engine, off by default).
Everything else n1b-clean beats or matches Basic Pitch on, with the numbers
above.

What was trained (`tools/ml/config.json`; all seed 20261119):

| run | what | steps | state |
|---|---|---|---|
| `n1a` | Basic Pitch fine-tuned whole (16.8k weights), note/onset positives weighted 2/5, anchor 0.5 | 16,000 | finished. Leg 1 was killed at 13,001; resumed twice in all (5,001 and 13,001) |
| `n1a-p1` | the same, positives 1/3, anchor 1.0 | 16,000 | finished, one uninterrupted run |
| `n1b` | Basic Pitch + refinement stack (50,950 weights, 1.54x the cost), positives 2/5, anchor 0.5 | 24,000 | finished. Resumed at 4,527 and 10,527 |
| `n1b-p1` | the same, positives 1/3, anchor 1.0 | 16,000 | finished. Resumed at 2,366 and 8,366 |
| `n1b-clean` | `n1b` again in one uninterrupted run (what `reproduce.sh` makes) | 24,000 | finished, uninterrupted; `detect:check` 19 worse / 28 better |

Leg 1 had finished none of them: the three it had running were at 13,001,
10,527 and 8,366 steps when the container restarted (its checkpoints are kept
as `<run>/leg1-killed.pt`). One run alone does about 880 steps a minute (N1a)
or 550 (N1b): a whole run is 20 to 45 minutes, 0.6 to 0.9 GB of GPU.

N1b was trained because N1a left chord cells weak: it hears a strummed chord
(57 to 96%) but declines more real chord tones and picked notes than Basic
Pitch does (GuitarSet), and loses pull-offs in noise.

Every candidate went through the production path: checkpoint to ONNX to the
NNEF archive tract loads, `detect-bench run --fast` with `YAMES_NOTE_MODEL`,
`detect:check` against the shipped baseline, then GuitarSet player 05 (360
Takes, 54,756 notes, never trained on). Full tables per technique and chain:
`plans/ml/results/<run>.md`.

Fast bench, all chains pooled (%):

| | n | Basic Pitch | n1a | n1a-p1 | n1b | n1b-p1 | n1b-clean |
|---|---|---|---|---|---|---|---|
| chord tones confirmed | 168 | 57 | 96 | 93 | 99 | 99 | 99 |
| slid-to notes confirmed | 28 | 75 | 100 | 86 | 100 | 100 | 100 |
| palm mute confirmed | 280 | 95 | 99 | 97 | 100 | 100 | 100 |
| palm mute wrongly declined | 280 | 2 | 1 | 2 | 0 | 0 | 0 |
| harmonics confirmed | 112 | 97 | 97 | 90 | 98 | 96 | 98 |
| pull-offs confirmed | 168 | 98 | 95 | 88 | 100 | 98 | 99 |
| picked confirmed | 1897 | 100 | 100 | 100 | 100 | 100 | 100 |
| sixteenths 160 to 220 confirmed | 2016 | 100 | 99 | 98 | 100 | 100 | 100 |
| weak hammer-ons confirmed (information only) | 168 | 77 | 83 | 69 | 93 | 90 | 92 |
| wrong pitch caught | 805 | 100 | 99 | 99 | 100 | 100 | 100 |
| **a wrong pitch counted right** (verifier) | 805 | 0 | 0 | 0 | 0 | 0 | 0 |
| **a wrong pitch counted right** (final grade) | 798 | 0 | 0 | 0 | 0 | 0 | 0 |
| left-out note caught | 707 | 85 | 84 | 85 | 82 | 84 | 82 |
| left-out note counted heard | 707 | 0 | 1 | 1 | 2 | 2 | 2 |
| left-out chord tone counted heard | 42 | 2 | 24 | 14 | 24 | 26 | 26 |
| dead chord tone counted heard | 14 | 0 | 7 | 0 | 29 | 29 | 21 |

Fast bench, the worst microphone chain of the five (%):

| | n | Basic Pitch | n1a | n1a-p1 | n1b | n1b-p1 | n1b-clean |
|---|---|---|---|---|---|---|---|
| chord tones confirmed | | 50 | 96 | 92 | 96 | 100 | 96 |
| slid-to notes confirmed | | 25 | 100 | 25 | 100 | 100 | 100 |
| palm mute confirmed | | 85 | 95 | 90 | 100 | 100 | 100 |
| palm mute wrongly declined | | 10 | 5 | 8 | 0 | 0 | 0 |
| harmonics confirmed | | 81 | 88 | 75 | 88 | 81 | 88 |
| pull-offs confirmed | | 88 | 83 | 71 | 100 | 92 | 96 |
| wrong pitch caught | | 100 | 99 | 97 | 100 | 99 | 99 |
| **a wrong pitch counted right** (verifier) | | 0 | 0 | 0 | 0 | 0 | 0 |
| left-out note counted heard | | 1 | 5 | 3 | 6 | 6 | 7 |

GuitarSet player 05, held out, four recordings pooled (%):

| | n | Basic Pitch | n1a | n1a-p1 | n1b | n1b-p1 | n1b-clean |
|---|---|---|---|---|---|---|---|
| picked confirmed | 6926 | 91.0 | 90.5 | 90.0 | 91.4 | 90.3 | 91.1 |
| picked wrongly declined | 6926 | 2.5 | 2.9 | 3.3 | 2.5 | 2.9 | 2.5 |
| chord tones confirmed | 10504 | 83.1 | 88.3 | 83.8 | 89.8 | 84.3 | 89.2 |
| chord tones wrongly declined | 10504 | 3.9 | 4.6 | 6.3 | 3.5 | 5.3 | 3.7 |
| left-out note caught | 2466 | 87.6 | 89.7 | 88.0 | 89.6 | 88.5 | 90.5 |
| left-out note counted heard | 2466 | 0.9 | 0.6 | 0.6 | 0.7 | 0.6 | 0.8 |
| wrong pitch caught | 1144 | 98.3 | 98.3 | 98.3 | 99.0 | 98.2 | 98.8 |
| **a wrong pitch counted right** (verifier) | 1144 | 1.0 | 0.7 | 0.5 | 0.5 | 0.5 | 0.6 |
| **a wrong pitch counted right** (final grade) | 1144 | 0.9 | 0.6 | 0.4 | 0.4 | 0.4 | 0.5 |

`detect:check` (1,608 gated metrics): n1a 20 worse / 25 better, n1a-p1 35 / 15,
n1b 16 / 30, n1b-p1 19 / 31, n1b-clean 19 / 28.

**What fails the gate, and why it is not the model.** N1b's 16 worse metrics
are all "a note that was not played": left-out notes caught 85 to 82%, a
left-out chord counted as heard on the two noisiest chains (2 to 24% of 42),
a dead chord tone counted as heard (4 of 14), and two slide timing scatters
(n=4). Looked at note by note (`notes.jsonl`, and the model's output on the
rendered Takes):

- The bench leaves out a whole chord, or one note of a sweep, while the SAME
  pitch from the stroke before is still ringing on its string. N1b says that
  pitch is sounding (0.84 to 0.92, on the direct input too), which is true.
  Basic Pitch says 0.12 to 0.42 through a microphone: it does not hear the
  ringing string, and the verifier reads that as "not played".
- The verifier's attack rule is "an attack here, and the pitch is sounding
  over the middle of the note". "Sounding" stands in for "struck". With a
  model that hears ringing strings, that needs "and it was not already
  sounding, or its own onset fired".
- An experiment with exactly that rule for chord tones
  (`plans/ml/experiments/verifier-ringing-chord.patch`, NOT applied, not for
  merge as is): Basic Pitch 0 of 1,608 metrics moved; N1b's left-out chord
  counted heard 24 to 10%, 13 worse instead of 16. The rest are left-out
  single notes going from "no" to "couldn't tell" for the same reason, which
  needs the same idea on the single-note path.
- Export-time calibration does not help (note logit bias -1.4 to +0.5 tried
  on both: the false "heard" are confident, 0.6 to 0.9), and lighter positive
  weights (the `-p1` runs) cost real-guitar recall without fixing it.

So the ask for the orchestrator and the verifier's owners (M4/M6): decide
whether the verifier may ask "did it START here" of a pitch that was already
sounding. With that rule in, N1b is expected to pass; it would then need a
fresh baseline (`plans/detection/baselines/fast.json`) made with N1b, since 30
metrics are better and the gate would otherwise hold them to Basic Pitch's.

Also true of N1b, to weigh: 1.54x the model's cost (4.34 against 2.91 s per
minute of audio on a mid phone core; cost table under C), 0.39 MB. On
GuitarSet solo recordings chord tones (n=39 per chain) are confirmed 74 to 72%
(mic) and 77 to 77% (pickup), with 2 more of the 39 declined.

Known limits of the measurement: the fast bench's capture chains are the same
family as the training chains (PLAN.md), so its numbers flatter a trained
model; GuitarSet player 05 is the honest table. The owner corpus (card #85) is not in.

Five guitar (`results/fiveguitar.md`; 30 performances through an interface,
a phone and a laptop at once; agreement, not correctness): phone against its
own DI, F1 Basic Pitch 86.9, n1a 88.7, n1b 91.3, n1b-clean 91.3 (laptop 86.2,
88.0, 91.1, 91.1); against Basic Pitch's DI the candidates stay level (85.9
to 87.1) with 10 to 15% more cells active, so they hear more, not other
things. N1b's gain there is recall (83 to 89) at the same precision.

Reproduce: `tools/ml/reproduce.sh n1` (trains what is not there, evaluates,
writes `plans/ml/results/`). A run that was stopped and resumed draws different
windows after the resume than an uninterrupted one, and GPU arithmetic is not
bit-exact: expect the same table within a point or two, not the same file.

### T1, the technique classifier: trained and measured (leg 2)

Per onset, 46 ms before to 140 ms after, log mel, a CNN (`train/t1.py`, width
40). Classes picked, hammer, pull, slide, tap, palm mute, harmonic. Two runs,
seed 20261119, 20,000 steps each (2 minutes on the GB10):

- `t1`: synthetic + Guitar-TECHS (real picked and palm mute).
- `t1b`: the same + EG-IPT's bridge and middle pickups (real legato, slides,
  harmonics, mutes). EG-IPT's neck pickup is held out from both.

Full per-class tables: `plans/ml/results/t1.md` (`scripts/t1_table.py`).
Held out, EG-IPT neck pickup, DI + amp mic + room mic pooled (%):

| class | n | t1 recall | t1b recall | t1b at p >= 0.9: precision | t1b covers |
|---|---|---|---|---|---|
| picked | 4464 | 100 | 100 | 100.0 | 94 |
| hammer-on | 1080 | 11 | 92 | 99.9 | 68 |
| pull-off | 1032 | 3 | 96 | 99.4 | 69 |
| slide | 1476 | 21 | 95 | 99.7 | 63 |
| palm mute | 414 | 75 | 100 | 100.0 | 88 |
| harmonic | 144 | 25 | 93 | 100.0 | 60 |
| all | 8610 | 61.1 | 97.4 | 99.9 | 81 |

(tap: no real recordings anywhere; synthetic only.) The verifier's question,
"the Exercise says legato; was it picked?", at p >= 0.9:

| | legato played, called picked (false accusation) | picked played, called picked (caught) |
|---|---|---|
| t1, EG-IPT neck (real) | **30.3%** of 3,588 (room mic 47.8%) | 95% |
| t1b, EG-IPT neck (real) | 0 of 3,588 (room mic 0 of 1,196) | 94% (room mic 87%) |
| t1b, synthetic val, phone mic | 0 of 695 | 52% |
| t1b, synthetic val, noisy laptop | 0 of 787 | 44% |

Other cells to know (t1b): Guitar-TECHS validation (real music, picked and palm
mute only) 92.8% right, palm mute recall 61% (at p >= 0.9 precision 100%,
covers 35%); synthetic phone mic precision at p >= 0.9 is weakest for tap
(78%), harmonic (86%) and pull (87%).

**Verdict.** `t1` (synthetic legato only) is NOT usable: on real legato it calls
a third to a half of hammer-ons, pull-offs and slides "picked" with
confidence. `t1b` is good enough to be the high-threshold verifier for ONE
claim, "that was picked, not hammered/pulled/slid" (0 false accusations in
5,070 legato onsets, real and synthetic, and it answers for 44 to 94% of
picked ones), and for palm mute; not for tap, harmonic or "was it a pull-off
rather than a hammer-on" through a phone. Limit: all real legato is ONE player
on ONE guitar (EG-IPT), and the held-out set is a different pickup of the same
gestures, not a different player. Before it reaches a player it needs a second
player's real legato: the owner corpus (card #85) or AG-PT-set. Not wired into
the verifier (that is M4/M6's, and needs an export to NNEF and a cost
measurement; 1.5 MB ONNX at `~/projects/.models/yames-ml/t1b/t1b.onnx`).

## C. Wiring: done

`YAMES_NOTE_MODEL=<file.nnef.tar>` makes `detect::model::load()` read a
candidate (`src-tauri/src/detect/candidate.rs`; `TractModel::from_nnef`). It
must keep Basic Pitch's contract (input 1 x 43844 x 1, outputs named as the
shipped graph's). No shipped build sets it. Proof of the path: an untrained
N1b (refinement at zero) through `detect:check`: 0 of 1,608 gated metrics
moved.

```sh
tools/ml/scripts/bench_run.sh <run> [tag]        # checkpoint -> ONNX -> NNEF -> fast bench + check + table against .detect-bench/base-bp
tools/ml/scripts/bench_candidate.sh <model.onnx> <tag>
$PY -m tools.ml.scripts.compare .detect-bench/base-bp .detect-bench/<tag> [--rows]
```

Export: `tools/ml/n1.py::export` copies the shipped graph's front end node for
node and appends the trained head (torch export, opset 15, names made plain,
ending in a Reshape as the shipped graph does: tract keeps a Reshape's name
through its clean-up, not a Gather's). `tools/basic-pitch-nnef <onnx> <tar>`
then writes the archive and checks it against the ONNX on tract.

Cost through tract, one thread (`taskset -c N detect-bench cost`, with and
without `YAMES_NOTE_MODEL`), seconds per minute of audio:

| | A725 (phone mid core), model only | whole pass | X925, model only |
|---|---|---|---|
| Basic Pitch (shipped) and N1a (same graph) | 2.67 | 2.91 | 1.20 |
| N1b (50,950 weights, 0.39 MB ONNX) | 4.10 (1.54x) | 4.34 | 2.00 |

So N1b is about 2.2 s for a 30 s Take on a mid phone: inside the 3 to 8 s
post-Take tier, 0.7 s more than today.
