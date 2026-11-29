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
YAMES_PACKS=<git archive eb1a5e7128 src/paths/packs> $PY -m tools.ml.factory.render --name synth-v1 --jobs 16 --synth-rev 1     # 2.5 min, seed 20261119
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

**Recommendation (leg 2, consolidated; see the verifier sections below:
leg 3 fixes the false credit, leg 4 the left-out notes; n1b-clean is now 5
worse / 71 better): promote nothing. Keep `n1b-clean` as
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

### Rang on, not played (card #119, leg 4, 2026-11-20): left-out notes caught

**Recommendation: do not promote yet; n1b-clean stays the candidate, Basic
Pitch stays the default.** Against Basic Pitch's re-made baseline, n1b-clean
is now **5 worse / 71 better** (was 14 worse): every "left-out note caught"
cell passes (pooled 82 to 92% against Basic Pitch's 86%), with no rise in
false credit or in "a wrong pitch counted right". The 5 left are not about
ringing strings (below); 0 worse is not met, so no promotion.

What was wrong. The 9 worse cells were all on the verifier's soft path (no
attack in the note's window): a left-out chord, sweep note or palm-muted
note while the same pitch rang on from the stroke before. n1b-clean hears
the ringing (pre 0.8 to 1.0, act 0.6 to 1.0) and shows no start (rise 0.01
to 0.1 on DI, 0.1 to 0.45 on phone chains); the verifier had no path from
that evidence to "No", only to "couldn't tell". Basic Pitch's "missed" there
is mic deafness: on the DI it says "couldn't tell" for the same notes.
So the fix needs the verifier to ask it, not only the model to answer it.

The rule (`verifier.rs`, `RANG_ON_*`, 9284a763; reviewed by an independent
opus reviewer, its 2 bugs and 4 risks fixed): on the soft path, a note whose
pitch was plainly sounding before (>= 0.28 and >= 0.7 of its own level) with
its own "just started" under 0.10 (a chord tone: chord unstruck by the strum
rule) is No when the last written note of that pitch (unbent) started 0.25 s
or more before, is not still written to sound, and no note 1 to 4 semitones
away is written in between. The guards come from GuitarSet: without them it
called 66 played notes missed (funk repeats on one string 0.1 to 0.19 s
apart: "picked wrongly declined" 2.5 to 2.9%); with them 0.1 point.

The model side (all fine-tuned from n1b-clean, 6 to 8k steps, anchor 0.5,
seed 20261119; `config.json`): `n1c` hard negatives (onset loss x4 on
held/ringing frames, x2 on re-strikes, x3 around dead strings); `n1d` arch
`c`, attack features (rise of each harmonic-stack bin over the frame before
and the loudest of three before, 4.8k weights, starts exactly at n1b-clean)
with re-strikes x6; `n1e` = n1d + octave-ghost negatives x4. On validation
they halve the onset on ringing frames (GuitarSet 0.062 to 0.03 to 0.046) and
n1d raises re-strike recall (0.75 to 0.81), but none is better than
n1b-clean where it counts (table): more played notes called missed on
GuitarSet (2.7 to 2.8% against 2.6) and a worse key/chord engine cell.
n1b-clean already separates a new start from a ringing string well enough
once the verifier asks with the stroke-before guard.

Fast bench (all chains pooled, %; "now" = the rule above, n1c to n1e
measured with it before the review fixes, which moved no fast-bench cell
of n1b-clean) and GuitarSet player 05 (held out):

Fast bench, all chains pooled (%):

| | n | BP, leg 3 | BP, now | n1b-clean, leg 3 | n1b-clean, now | n1c | n1d | n1e |
|---|---|---|---|---|---|---|---|---|
| left-out note caught | 707 | 85 | 86 | 82 | 92 | 92 | 92 | 92 |
| left-out chord tone caught | 42 | 33 | 38 | 2 | 45 | 50 | 45 | 50 |
| left-out sweep note caught | 35 | 43 | 51 | 6 | 83 | 80 | 86 | 83 |
| left-out palm-muted note caught | 49 | 41 | 41 | 39 | 92 | 92 | 92 | 90 |
| **left-out note counted heard** | 707 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **left-out chord tone counted heard** | 42 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **dead chord tone counted heard** | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| chord tones confirmed | 168 | 57 | 57 | 99 | 99 | 99 | 99 | 96 |
| slid-to notes confirmed | 28 | 75 | 75 | 100 | 100 | 100 | 100 | 100 |
| picked confirmed | 1897 | 100 | 100 | 100 | 100 | 100 | 100 | 100 |
| **a wrong pitch counted right** (verifier) | 805 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **a wrong pitch counted right** (final grade) | 798 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| key/chord engine, DI strummed, inside precision | 350 to 489 | 98.9 | 98.9 | 96.5 | 96.5 | 95.9 | 92.6 | 95.6 |

GuitarSet player 05, held out, pooled (%):

| | n | BP, leg 3 | BP, now | n1b-clean, leg 3 | n1b-clean, now | n1c | n1d | n1e |
|---|---|---|---|---|---|---|---|---|
| picked confirmed | 6926 | 91.0 | 91.0 | 90.9 | 90.9 | 90.7 | 90.9 | 90.9 |
| picked wrongly declined | 6926 | 2.5 | 2.5 | 2.5 | 2.6 | 2.8 | 2.7 | 2.8 |
| chord tones confirmed | 10504 | 82.7 | 82.7 | 88.3 | 88.3 | 88.3 | 88.9 | 87.5 |
| chord tones wrongly declined | 10504 | 3.9 | 3.9 | 3.7 | 3.7 | 3.6 | 3.7 | 4.9 |
| left-out note caught | 2466 | 87.6 | 87.6 | 90.5 | 90.5 | 90.8 | 90.7 | 90.7 |
| **left-out note counted heard** | 2466 | 0.9 | 0.9 | 0.7 | 0.7 | 0.6 | 0.7 | 0.7 |
| **a wrong pitch counted right** (verifier) | 1144 | 1.0 | 1.0 | 0.5 | 0.5 | 0.4 | 0.4 | 0.5 |


What still fails for n1b-clean (5 of 1,704 gated metrics):

- `good|{laptop_noisy,laptop_reverb,phone_agc,phone_mic}|slide_to|verifier_scatter_ms`
  (n=4 each): a measurement artefact. The spread is over the notes the
  verifier confirms; Basic Pitch confirms 1 to 3 of the 4 slid-to notes on
  those chains (spread over one note is 0), n1b-clean all 4. Where both
  confirm a note, the times are the same frame (arrivals 50 to 76 ms after
  the written start, the slides' own lengths), except one note one frame
  (11.6 ms) earlier. No model can pass it without confirming fewer slides.
  The gate would have to compare the notes both confirm (owner's call).
- `harmony|di|strummed|inside_precision` 98.9 to 96.5% (n=461; the key/chord
  engine, off by default): all 16 false "inside" notes on the DI are
  octave-up ghosts of a strummed string (F4 over an F chord with F2/F3, A4
  over A3), decoded by `harmony/notes.rs` from onset peaks >= 0.5. Octave
  negatives in training (n1e) did not move it (the bench's synth timbre is
  not the training synth's). It is the free-play decoder's cell, M7's to
  weigh; a decode-side octave check is the likelier fix.

Five guitar (agreement, phone against its own DI, F1): BP 86.9, n1b-clean
91.3, n1c 91.3, n1d 91.2, n1e 91.6 (laptop 86.2, 91.1, 91.1, 91.0, 91.4).
Rule cost: Basic Pitch 0 worse, GuitarSet unchanged; the verifier tests
cover rang-on, a trace of a start, a quick repeat, a unison held by another
note, a legato return and a weak capture.

Reproduce: `tools/ml/scripts/bench_candidate.sh <onnx> <tag>`, then
`python -m tools.ml.scripts.table119 <label>=<fast dir>,<gs05 dir> ...`.
Per-note pre/rise/attack were read with a local debug patch (not committed;
`VerifiedNote` gets a `#[serde(skip)]` field and `notes.jsonl` a `dbg`).

### Leg 5 (2026-11-20 evening): the timing gate, octave ghosts fixed model-side (cards #119, #130)

- **Merge**: revamp 3deffd59c9 into mvp-ml (6542911d). One conflict,
  `verifier.rs`: revamp's side taken (the rang-on port plus its octave guard,
  a superset of 9284a763). Gates green: test:rust (1221), test:rust:detect,
  detect:check 0 worse.
- **Timing gate (owner's decision; 1f0221e6)**: `detect-bench`'s check gates
  a timing cell (`*_ms`: onset/verifier scatter, slide timing, cut and lookup
  bias) only when it has n >= 10 notes (`eval::TIMING_MIN_N`; paired n where
  the check pairs it, else the smaller of the two runs); below that it prints
  `advisory` and never counts worse or better. Same for every model. Unit
  tests: `cargo test --release --features detect-tract --bin detect-bench`
  (4, in `eval.rs`). Gated cells **1704 -> 1653** (51 advisory). Basic Pitch
  0 worse against `baselines/fast.json`. n1b-clean: 2 -> **1 worse** (the
  laptop_reverb slide cell, n=4, now advisory; left: the octave-ghost cell).
- **Why n1e did not move the octave cell, and what did**: the bench's
  strummed voicing is an E-shape minus its top string (R 5 R8 3 5). In
  training every full shape has R16 on the top string, so the model learnt
  "R and R8 ringing: R16 is there too", a label prior that loss weights on the
  same data (n1e) cannot undo; n1e also sat on n1d's attack features, whose
  rise at a strum is the same for a ghost as for the string below (n1d alone
  fell to 92.6; n1e won 3 points back from there). On n1b-clean's arch and
  init, with data where the octave above a stack is a labelled silence, it
  should (and did) differ. New: drill `stacks` (`factory/takes.py`; full
  shapes with the top one or two strings, sometimes the bass, left off),
  set **`synth-oct-v1`** (1,000 drills x 3 chains, 15.6 h, own; rendered by
  the factory synth with its random timbres, not the bench's audio or seeds),
  `--sets`, `--octave-attack` (onset weight on a silent pitch an octave above
  a labelled start, +-2 frames) and validation `ghost_onset_0.5` /
  `octave_start_R` in `train/n1.py`. A decode-side check was already measured
  and rejected by M7 (detection PROGRESS: 5 of 21 ghosts, 12 real octaves
  lost), so `harmony/notes.rs` is untouched.
- **Runs** (from n1b-clean, arch b, 8,000 steps, seed 20261119; `config.json`):
  `n1f` synth-oct 0.12, octave-neg 3, octave-attack 8; `n1g` synth-oct 0.20,
  octave-attack 4; `n1h` = n1f with octave-neg 2 and anchor 1.0. Full tables:
  `results/n1f.md`. Key/chord DI strummed inside precision: BP 98.9,
  n1b-clean 96.5, **n1f/n1g/n1h 100.0** (pooled strummed 95.4 -> 98.6 for
  n1f; chord root 100 -> 99.7).

| | BP | n1b-clean | n1f | n1g | n1h |
|---|---|---|---|---|---|
| detect:check worse / better (1653 gated) | 0 / 0 | 1 / 70 | **0 / 72** | 2 / 74 | 0 / 70 |
| chord tones confirmed (fast, n=168) | 57 | 99 | 94 | 98 | 94 |
| dead chord tone counted heard (n=14) | 0 | 0 | 0 | 21 | 7 |
| left-out note caught (n=707) | 86 | 92 | 92 | 92 | 92 |
| GuitarSet 05: chord tones confirmed (n=10504) | 82.7 | 88.3 | 87.8 | 88.8 | 87.5 |
| GuitarSet 05: chord tones wrongly declined | 3.9 | 3.7 | **4.5** | 3.6 | 4.1 |
| GuitarSet 05: picked wrongly declined (n=6926) | 2.5 | 2.6 | 2.6 | 2.6 | 2.5 |
| GuitarSet 05: a wrong pitch counted right (n=1144) | 1.0 | 0.5 | 0.4 | 0.4 | 0.6 |

**Promotion case: n1f (final_eval: 0 worse under the new gate). Promoted:
nothing; no shipped build sets `YAMES_NOTE_MODEL`.** For: detect:check 0 worse
/ 72 better over 1,653 gated cells; every safety cell at 0 (left-out or dead
chord tone counted heard, a wrong pitch counted right, both on the bench and
0.4% on GuitarSet against BP's 1.0); chord tones confirmed 57 -> 94% bench,
82.7 -> 87.8% GuitarSet; left-out caught 86 -> 92%; slid-to 75 -> 100%; the
key/chord engine's DI precision 98.9 -> 100; cost as n1b (50,950 weights,
4.10 s a minute on an A725 core, 1.54x BP). Against, and the owner's call:
on real guitar it **wrongly declines more chord tones than BP** (3.9 -> 4.5%
of 10,504, about 60 more; mic comping 4.3 -> 5.1, pickup 3.4 -> 3.7), where
n1b-clean was better than BP (3.7). It is not in the gate (GuitarSet is
reported, not gated), but it is the "app wrongs the player" direction. n1g
keeps GuitarSet (3.6) but lets 3 of 14 dead chord tones through; n1h is in
between on both. Artefacts: `~/projects/.models/yames-ml/n1f/n1f-final.{onnx,nnef.tar}`,
logs `n1f-final.bench.log`, `n1f-final.gs05.log`.

### Leg 6 (2026-11-20 night): Five guitar, the timing-gate fixes, the n1i sweep (cards #103, #119, #130)

- **Relay decision**: n1f is not promoted (it wrongly declines about 60 more of
  GuitarSet player 05's 10,504 correctly played chord tones than Basic Pitch,
  4.5 against 3.9%). Acceptance for a successor: detect:check 0 worse; 0 of
  14 dead chord tones counted heard; GuitarSet 05 chord tones wrongly
  declined <= 3.9%; no worse than Basic Pitch on Five guitar.
- **Five guitar** (`results/fiveguitar.md`; agreement, no labels): F1 of the
  phone's / laptop's note frames against the same model on the DI: BP
  86.9 / 86.2, n1b-clean 91.3 / 91.1, **n1f 91.9 / 91.7**, n1g 91.4 / 91.1,
  n1h 91.8 / 91.5; against BP's own DI frames: BP 86.9 / 86.2, n1f 87.1 /
  86.6 (n1g 86.6 / 86.3, the one cell under BP: phone). The GuitarSet gap
  does not show here: Five guitar is single-line and frame-level, it has no
  chord tones to decline.
- **Timing gate, review fixes** (5e2a22dc; review
  `results/timing-gate-review-findings.md`): only the baseline's count makes
  a timing cell advisory; a cell the baseline timed over >= 10 notes stays
  gated when this run's count (paired: the shared notes) falls under 10,
  and its line says `count fell below 10, gated`; advisory lines show
  `n=base->run`; MEASURE.md documents it; 8 unit tests. BP: 1653 gated, 0
  worse; n1b-clean / n1f / n1g / n1h verdicts unchanged (0 cells fell).
- **New knobs** (`train/n1.py`): `--octave-sets name[:scale],...` puts the
  octave weights (`--octave-neg`, `--octave-attack`) on the named sets only,
  a scale moving the weight that far from 1. Drill `gaps`
  (`factory/takes.py`): full shapes with an inner string silent, left off or
  struck dead, preferably one an octave from a sounding string; set
  **`synth-oct-v2`** (1,000 drills x 3 chains, 15.6 h, own).
- **The dead chord tone, looked at**: the 14 cells are 2 notes x 7 chains,
  and every leak is ONE note: the G string of the G shape in
  `09_chords_dead_string` (G2 B2 D3 [G3] B3 G4, the octave of the bass and
  of the top string). Every N1 run puts 0.93-0.96 note activation on it on
  the DI (BP 0.25); whether the verifier says `yes` or `unsure` is decided
  by the onset at the strum. So "0 of 14" is one onset on the edge, not a
  model that hears the string (n1f holds it across seeds, the
  synthetic-only n1i does not).
- **Runs** (all from n1b-clean, arch b, 8,000 steps, n1f's lr and loss
  weights unless named; args in `config.json`). Octave weights on the
  synthetic sets only: n1i (n1f's mix), -b (synth-oct 0.20), -c (0.16,
  neg 2, attack 6), -f (0.20, neg 2, attack 6, anchor 1.0), -g / -h (n1i /
  -b + dead-neg 3); GuitarSet and TECHS at a fraction: -n (0.25), -m (0.5),
  -o (0.5, synth-oct 0.08), -p (0.75); with synth-oct-v2 (synthetic-only
  octave weights): n1j (0.10), -b (+ dead-neg 3), -c (0.16).

All measured with the fixed gate's bench (BP rows: `l5-base-bp`, `l5-gs05-bp`; runs: `.detect-bench/<run>-final`, `gs05-<run>-final`; logs `~/projects/.models/yames-ml/<run>/<run>-final.{bench,gs05}.log`). "dead G3 act": the verifier's note activation on that one dead G3, highest over the 7 chains (the DI).

| run | check worse | dead heard /14 | dead G3 act (max over chains) | bench chord tones confirmed | GS05 chord declined | GS05 chord confirmed | GS05 wrong counted right |
|---|---|---|---|---|---|---|---|
| BP | 0 (baseline) | 0 | 0.25 | 56.5 | 3.9 | 82.7 | 1.0 |
| n1f | 0 | 0 | 0.94 | 94.0 | 4.5 | 87.8 | 0.4 |
| n1g | 2 (dead chord tone; slide timing) | 3 | 0.94 | 98.2 | 3.6 | 88.8 | 0.4 |
| n1h | 0 | 1 | 0.93 | 94.0 | 4.1 | 87.5 | 0.6 |
| n1i | 1 (laptop_noisy left-out caught 79.2 vs BP 82.2, n=101) | 1 | 0.95 | 92.9 | 3.6 | 88.8 | 0.4 |
| n1i-b | 1 (dead chord tone) | 3 | 0.96 | 91.1 | 3.7 | 88.8 | 0.4 |
| n1i-c | 1 (laptop_noisy left-out caught 79.2 vs BP 82.2, n=101) | 2 | 0.95 | 94.0 | 3.6 | 88.8 | 0.4 |
| n1i-f | 1 (dead chord tone) | 3 | 0.95 | 92.9 | 3.6 | 88.0 | 0.6 |
| n1i-g | 1 (laptop_noisy left-out caught 79.2 vs BP 82.2, n=101) | 1 | 0.95 | 92.9 | 3.6 | 88.8 | 0.4 |
| n1i-h | 1 (dead chord tone) | 3 | 0.96 | 91.1 | 3.7 | 88.9 | 0.4 |
| n1i-n | 1 (laptop_noisy left-out caught 79.2 vs BP 82.2, n=101) | 1 | 0.95 | 92.9 | 3.9 | 88.4 | 0.4 |
| n1i-m | 1 (laptop_noisy left-out caught 79.2 vs BP 82.2, n=101) | 0 | 0.95 | 92.9 | 4.2 | 88.1 | 0.4 |
| n1i-o | 1 (laptop_noisy left-out caught 79.2 vs BP 82.2, n=101) | 0 | 0.93 | 94.0 | 4.2 | 88.1 | 0.4 |
| n1i-p | 1 (laptop_noisy left-out caught 79.2 vs BP 82.2, n=101) | 0 | 0.95 | 92.9 | 4.3 | 87.9 | 0.4 |
| n1j | 0 | 2 | 0.95 | 94.6 | 3.7 | 88.7 | 0.4 |
| n1j-b | 0 | 2 | 0.95 | 94.6 | 3.7 | 88.6 | 0.4 |
| n1j-c | 0 | 1 | 0.94 | 95.8 | 3.7 | 88.5 | 0.5 |

**Seeds and two more variants** (same args, `--seed` 20261120/21/22; n1i-d:
GuitarSet 0.32 of the mix; n1i-e: 16,000 steps): n1f-s2 reproduces n1f
exactly (0 worse, dead 0/14, GuitarSet 4.5): its dead 0 is the
configuration. **n1i-s2, n1i-s3 and n1i-s4 pass where n1i did not**: 0 worse,
dead 0/14, GuitarSet 3.6. So for the synthetic-only configuration the dead
G3's yes/unsure is decided by the seed (activation 0.94 either way): 3 of 4
seeds pass, and n1i-d / n1i-e (seed 1) are 0 worse with dead 1/14.

| run | check worse | dead heard /14 | dead G3 act | bench chord tones confirmed | GS05 chord declined | GS05 chord confirmed | GS05 wrong counted right |
|---|---|---|---|---|---|---|---|
| n1f-s2 | 0 | 0 | 0.94 | 93.5 | 4.5 | 87.7 | 0.5 |
| **n1i-s2** | **0** | **0** | 0.94 | 92.9 | **3.6** | 88.8 | 0.4 |
| n1i-s3 | 0 | 0 | 0.94 | 92.9 | 3.6 | 88.7 | 0.4 |
| n1i-s4 | 0 | 0 | 0.94 | 92.9 | 3.6 | 88.9 | 0.4 |
| n1i-d | 0 | 1 | 0.95 | 92.9 | 3.6 | 89.1 | 0.4 |
| n1i-e | 0 | 1 | 0.95 | 93.5 | 3.6 | 89.0 | 0.4 |

**Promotion case: n1i-s2 (the one run that passes all four gates).
Promoted: nothing; no shipped build sets `YAMES_NOTE_MODEL`.** Args:
n1i's (n1f's mix and weights, octave weights on synth-v1 and synth-oct-v1
only) with `--seed 20261120` (`config.json`). For: detect:check 0 worse /
71 better over 1,653 gated cells (0 cells whose count fell); every safety
cell 0 on the bench (left-out note / chord tone counted heard, dead chord
tone counted heard, a wrong pitch counted right by the verifier and the
grade); GuitarSet 05 chord tones wrongly declined **3.6% against BP's 3.9**
(about 30 fewer of 10,504; mic comping 4.3 = BP, pickup comping 2.9
against 3.4), confirmed 82.7 -> 88.8, a wrong pitch counted right 1.0 ->
0.4, left-out caught 87.6 -> 90.3, picked declined 2.5 -> 2.6 (+0.1);
bench chord tones confirmed 57 -> 93, left-out caught 86 -> 92, slid-to 75
-> 100, key/chord DI inside precision 98.9 -> 100; Five guitar F1 against
its own DI 91.9 / 91.8 (BP 86.9 / 86.2), against BP's DI 87.0 / 86.6 (BP
86.9 / 86.2). Same cost as n1b (arch b, 50,950 weights). Against: (1) the
same configuration with the other seed (n1i) leaks the dead G3 on the DI
(1 of 14) and loses one left-out note on laptop_noisy, so the pass rests
on an onset edge the seed decides (G3 activation 0.94 in all, BP 0.25):
seeds 1 / 2 / 3 / 4 give 1 / 0 / 0 / 0 of 14, so a retrain of this
configuration can land on the wrong side about one time in four; (2) GuitarSet solo chord tones (n=39)
declined 10.3 -> 15.4% (2 notes; n1f the same); (3) it is a production
default change, the owner's call. Artefacts:
`~/projects/.models/yames-ml/n1i-s2/n1i-s2-final.{onnx,nnef.tar}`, logs
`n1i-s2-final.{bench,gs05}.log`, `.detect-bench/n1i-s2-final`,
`gs05-n1i-s2-final`, Five guitar `results/fiveguitar.md`.

Without the seed, the trade-off curve is one knob, how much of the
octave weight lands on real recordings (GuitarSet, TECHS):

| octave weight on real sets | GuitarSet 05 chord declined | dead chord tone heard /14 | runs |
|---|---|---|---|
| 0 (synthetic only) | 3.6-3.7 | 1-3 | n1i, -b, -c, -f, -g, -h, n1j, -b, -c |
| 0.25 | 3.9 | 1 | n1i-n |
| 0.5 | 4.2 | 0 | n1i-m, n1i-o |
| 0.75 | 4.3 | 0 | n1i-p |
| 1 (n1f) | 4.5 | 0 | n1f (n1h: neg 2, anchor 1.0: 4.1 / 1) |

Nothing on the synthetic side moves the dead tone: more synth-oct (0.12 ->
0.20) leaks more (1 -> 3), dead-neg 3 changes nothing, and the inner-string
drill (`gaps`, n1j) leaves the activation at 0.95. What the real-set weight
does is quiet the onset head at octaves on real audio: the dead G3 drops to
`unsure`, and so do real octave doublings in GuitarSet comping, which are
the chord tones it then declines. And 7 of the 13 leg-6 runs also lose one left-out
note on laptop_noisy (79.2 against BP 82.2, n=101: one note past the
two-note tolerance), which n1f and n1j-* do not. n1j-c is the nearest miss:
0 worse, GuitarSet 3.7 (better than BP), dead tone 1 of 14 (inside the
check's tolerance, but not 0).

**What would move the curve**: (1) evidence for the string itself, not the
pitch: the frame head cannot tell a dead G string under a ringing G2 (whose
second harmonic is G3) and G4 from a played one, and BP's bigger front-end
can (0.25). An onset head with more capacity on the attack (arch c's attack
features; n1d's inside precision fell to 92.6 on them, but they were never
tried with the octave sets or synth-oct) is the model-side bet. (2) Real
dead-string chords with labels (the owner corpus, card #85): the only data
that teaches this on real audio without teaching "octaves are ghosts".
(3) A verifier rule (M7's side, not this track): a chord tone an octave
from another sounding chord tone needs its own onset to count as heard.
(4) The pass/fail is one note: the bench's dead-string Take has 2 dead
notes a chain, one of them the edge case, so `dead|all|chord_tone` moves 7
points a chain per verdict. More dead-string Takes in the bench would make
the cell a measurement rather than one onset.

### Leg 7 (2026-11-21): arch c seeds, the dead-string suite, the octave-onset rule (card #138)

Relay brief: n1i-s2 is not promoted; make the case robust first (more seeds,
arch c with n1i's settings, wider dead-tone evidence, a verifier-rule
prototype). The first leg-7 agent ran out of budget at 19:07; this section
was written by the resumed session from its commits and runner outputs
(`/tmp/ml7-*.out`, runner `/tmp/ml7-runner.sh`, jobs `/tmp/ml7-jobs.txt`).

**1. Arch c with n1i's settings (n1k; four seeds queued).** Args: n1i's mix
and octave weights (`--octave-sets synth-v1,synth-oct-v1`), `--arch c` (the
attack features), from n1b-clean, 8,000 steps (`config.json` n1k, -s2, -s3,
-s4). Gates as for n1i: detect:check 0 worse, dead chord tone 0 of 14,
GuitarSet 05 chord tones wrongly declined <= 3.9%, Five guitar >= BP (only
measured for a run that passes the first three).

| run | seed | check worse | dead heard /14 | dead G3 act | bench chord tones confirmed | GS05 chord declined | GS05 chord confirmed | GS05 wrong counted right | passes |
|---|---|---|---|---|---|---|---|---|---|
| BP | - | 0 (baseline) | 0 | 0.25 | 56.5 | 3.9 | 82.7 | 1.0 | - |
| n1i-s2 | 20261120 | 0 | 0 | 0.94 | 92.9 | 3.6 | 88.8 | 0.4 | fast-bench gates yes |
| n1k | default | 2 (laptop_noisy left-out caught 82.2 -> 78.2, pooled and sweep) + dead 1/14 | 1 | 0.96 | 92.3 | 3.7 | 88.6 | 0.4 | no |
| n1k-s2 | 20261120 | 1 (laptop_noisy left-out caught 82.2 -> 79.2) | 0 | 0.96 | 92.3 | 3.7 | 88.6 | 0.4 | no |
| n1k-s3 | 20261121 | 0 | 0 | 0.96 | 92.3 | 3.8 | 88.6 | 0.4 | all four (Five guitar 91.8 / 91.6 own DI, 87.0 / 86.6 BP's DI) |
| n1k-s4 | 20261122 | 0 | 0 | 0.96 | 91.7 | 3.7 | 88.8 | 0.4 | all four (Five guitar 91.7 / 91.5 own DI, 86.9 / 86.5 BP's DI) |

Seeds passed: **n1i settings (arch b) 3 of 4** on the fast-bench gates;
**n1k (arch c) 2 of 4** (n1k-s3 and n1k-s4 pass all four gates; n1k-s4's
phone F1 against BP's DI equals BP's, 86.9). Five guitar (phone / laptop F1, `tools.ml.scripts.fiveguitar`,
output `/home/dgx-delgado/scratch/ml7/fiveguitar-n1k-s3.txt`): BP 86.9 /
86.2; n1k-s3 91.8 / 91.6 against its own DI, 87.0 / 86.6 against BP's;
n1i-s2 re-measured in the same run 91.9 / 91.8 and 87.0 / 86.6 (as in leg 6). The
attack features do not move the dead G3 (activation 0.96 on every seed, the
highest yet), the laptop_noisy left-out miss comes and goes with the seed,
and n1k-s3's GuitarSet 3.8 is just under BP's 3.9 (n1i-s2 3.6). On the
dead-string suite n1k is like the rest (below).

**2. The dead-string suite (wider dead-tone evidence; commit 3147c4db).**
`detect-bench run --suite dead-strings` (MEASURE.md, "The dead-string
suite"): three chord progressions rendered with the same synth `dead`
technique as the fast bench's dead string, one inner string of every strum
struck dead, good and dead_string styles through all 7 chains: 42 Takes, 210
dead strings (154 an octave of another string in the shape, 56 not), and
the same shapes played clean. Own kinds (`chord_tone_octave`,
`chord_tone_plain`, `chord_tone_any`) and own baseline
(`baselines/dead-strings.json`, BP), so no fast or full bench cell or
baseline moved (BP fast bench byte-identical, 0 worse / 0 better over 1,653).
Table: `tools/ml/scripts/ds_summary.py` (n1f, n1i, n1i-s2, n1j-c read from the
rule-off runs of the octave-onset matrix, `ds-octoff-<run>`, which are the
mvp-ml verifier).

| model | dead octave string heard /154 | dead plain string heard /56 | dead called not sounded % | clean octave tone confirmed % | clean octave tone declined % | clean plain tone confirmed % | clean plain tone declined % |
|---|---|---|---|---|---|---|---|
| BP | **12 (7.8%)** | **0** | 61.4 | 57.0 | 13.2 | 77.4 | 3.8 |
| n1f | 95 (61.7%) | 16 | 18.1 | 89.0 | 3.5 | 99.0 | 0.0 |
| n1i | 95 (61.7%) | 16 | 18.6 | 88.7 | 3.5 | 99.0 | 0.0 |
| **n1i-s2** | **102 (66.2%)** | 17 | 16.7 | 89.6 | 3.1 | 99.0 | 0.0 |
| n1i-s3 | 94 (61.0%) | 15 | 19.5 | 88.8 | 3.1 | 99.0 | 0.0 |
| n1i-s4 | 96 (62.3%) | 16 | 19.5 | 89.1 | 3.2 | 99.0 | 0.0 |
| n1j-c | 70 (45.5%) | 14 | 25.7 | 87.5 | 2.7 | 99.0 | 0.0 |
| n1j-c-s2 | 70 (45.5%) | 15 | 24.8 | 87.4 | 3.0 | 99.0 | 0.0 |
| n1i-j | 89 (57.8%) | 15 | 22.4 | 86.5 | 5.2 | 99.0 | 0.0 |
| n1i-k | 90 (58.4%) | 15 | 21.9 | 85.4 | 5.7 | 99.0 | 0.0 |
| n1k | 97 (63.0%) | 16 | 19.0 | 89.3 | 3.5 | 99.0 | 0.0 |
| n1k-s2 | 102 (66.2%) | 18 | 18.1 | 89.9 | 3.3 | 99.0 | 0.0 |
| n1k-s3 | 100 (64.9%) | 16 | 20.5 | 89.2 | 3.2 | 99.0 | 0.0 |
| n1k-s4 | 98 (63.6%) | 16 | 20.0 | 90.0 | 3.2 | 99.0 | 0.0 |

Every N1 run fails the suite's check against BP (19 or 20 cells worse, every
chain). It is not one progression: per progression
(`tools/ml/scripts/ds_by_prog.py`), n1i-s2 counts 43/56, 27/56 and 32/42 dead
octave strings heard (BP 3, 1, 8), and the two progressions where the dead
string is struck from silence leak as much as the one where it cuts its own
ring. Median verifier activation on the dead strings: BP 0.17, n1i-s2 0.52.
So the fast bench's "0 of 14" for n1i-s2 / n1f was one onset on the edge,
as leg 6 suspected: over 210 dead strings the N1 models count about 2 in 3
dead octave strings and 1 in 3 other dead strings as played. The models
that saw the `gaps` drills (n1j-c, -s2) are the least bad (45%). The same
models confirm far more clean chord tones (octave 57 -> 89%, plain 77 ->
99%): N1 hears more of everything, played or not. Caveat: these are
synthetic dead strings (one rendering of a dead strike); real labelled
dead-string chords (owner corpus, card #85) remain the measurement that
counts, but nothing here suggests the real ones would be easier.

**3. The octave-onset verifier rule (prototype; branch
`mvp-ml-octave-onset`, worktree `~/projects/yames-mvp-ml-oct`, commits
b7ac5260, 2bd413f5).** "A chord tone an octave from another sounding written
tone of its chord counts as heard only with its own onset", behind
`YAMES_VERIFY_OCTAVE_ONSET=<t>|onset:<t>`, off by default (off: BP fast 0/0,
GuitarSet 05 identical, suite 0/0). Write-up and the full matrix:
`plans/ml/results/octave-onset-rule.md` on that branch. With BP it is 0 worse
only up to 0.25 (a no-op there); at 0.5 it is 3 worse (clean chord tones
confirmed on phone chains). With N1, the best BP-safe form (`onset:0.25`)
takes n1i-s2's dead octave strings heard 102 -> 76 of 154 (BP 12) for clean
octave tones confirmed 89.6 -> 84.6; at 0.5, 102 -> 55 (n1j-c 70 -> 28). It
cannot touch the plain dead strings and does not fix the fast bench's one G3
leak for n1i. Recommendation: do not turn it on; it narrows, does not close,
the gap. **Independent review** (recorded in the write-up, commit on that
branch): safe when off, yes; fit to keep as an opt-in experiment only after
three fixes: the trigger is symmetric (the partner need only sound, so the
lower string of an octave pair is doubted too, which no harmonic explains;
require the partner to have started and to lie below), the soft path reads
the partner past the next written note, and the env var is read in every
`verify()` call (tests and shipped grading could change with the user's
environment). It also notes that "0 worse with BP" shows the rule is inactive
with BP, not that it is safe. Not fixed in leg 7.

**Promotion case, leg 7 (plain words for the owner).**

- **Recommendation: do not promote n1i-s2 (or any N1 run). Keep Basic
  Pitch.** n1i-s2 still passes the four leg-6 gates, but the wider
  dead-string evidence shows that pass was one note: over 154 dead strings
  that are an octave of another string in the chord, n1i-s2 counts 102 as
  played; Basic Pitch counts 12. Over 56 other dead strings: 17 against 0.
- **What would change for a player with n1i-s2**: correctly played chords
  get confirmed much more often (bench chord tones 57 -> 93%, GuitarSet player
  05 82.7 -> 88.8%, about 30 fewer of 10,504 real chord tones wrongly
  declined), a wrong note is counted right less often (1.0 -> 0.4% on
  GuitarSet), single-line playing is as good or better (Five guitar). But a
  muted or dead string inside a chord would get credit about two times in
  three when the same note rings an octave away on another string (open G, C,
  E, D shapes, most barre chords), and about one time in three otherwise;
  Basic Pitch about one time in thirteen and never, respectively. For a
  coach whose job includes "that string didn't ring", that is the wrong way
  round.
- **Seeds**: n1i's settings pass the fast-bench gates on 3 of 4 seeds, 0 of 4
  on the dead-string suite. Arch c (n1k) with the same settings: 2 of 4
  seeds on the fast-bench gates (n1k-s3, n1k-s4), and the same
  dead leak on the suite (n1k 97, n1k-s2 102, n1k-s3 100, n1k-s4 98 of
  154). Arch c brings nothing over n1i-s2: same gates, same leak.
- **Remaining risk if promoted anyway**: false credit for dead strings, as
  above; and the rule that could guard it, the octave-onset rule, only takes
  it from 2 in 3 to about 1 in 2 at a safe level.
- **What would change the answer**: real labelled dead-string chords (card
  #85) to train and measure on; or a model that the dead-string suite itself
  gates during development (the `gaps` drills cut the leak from 66% to 45%,
  the direction to push).

### Leg 8 (2026-11-27): two routes at the dead-string leak (card #138)

Coordinator brief: no promotion (leg 7 stands: n1i / n1k count 97-102 of 154
dead octave strings heard, BP 12). The owner wants training to go ahead, on
the routes most likely to fix the leak: (a) the octave-onset verifier rule,
off by default, 0 worse with BP and cutting the leak; (b) training data:
dead-string chords whose muted pitch class rings an octave away, retrain
from n1b-clean with n1i's settings, 3+ seeds, gated on the dead-string suite
as well as the four leg-6 gates. New machine rule: every Yames job goes
through `~/.local/bin/job --priority low` (wrappers `~/projects/.ml8/`).

**Synth fix (card #140, from the T1 track) taken in first.** synth-v1
rendered slid-to notes as picks (2,437 of 2,580 slide labels) and a slide's
start as a hammer-on; factory `--synth-rev 3` and set synth-v3 fix it, and
the bench defaults to `--bench-synth 2` with its own baselines
(`fast-synth2*.json`). `mvp-ml-t1` is merged into `mvp-ml` (2913c3e8; T1
flags off). From here: **new N1 data is rendered at synth-rev 3, retrains
use synth-v3 (not synth-v1), and gates are the bench-synth-2 baselines.**
The dead-string suite has no slides, so both synths render it alike: its
version-2 baseline `dead-strings-synth2.json` was made through the queue
(`run --suite dead-strings --bench-synth 1 --check` 0 / 0 against
`dead-strings.json`, then `--update-baseline`; the two files' 152 metrics
are equal). BP fast against `fast-synth2.json`: 0 worse / 0 better (1,653).

**Every earlier N1 fails one cell on bench synth 2** (`~/projects/.ml8/rebench.sh`):
`good|all|slide_to|verifier_scatter_ms` 5.2 ms (BP) -> n1i-s2 17.6, n1f
15.8, n1j-c 16.5, n1k-s3 9.0 (n=24, paired). Nothing else moves. So
n1i-s2's "0 worse" was on the old bench; on the corrected one it is 1 worse.
(First read as "they learned slid-to notes as picks from synth-v1"; that is
wrong, see "The slide-timing cell" below: it is one-frame moves on a few of
24 notes.)

**(b) Training data: drill `deadoct`, set synth-dead-v1** (1534c8c7).
`factory/takes.py`: every gap is a STRUCK dead inner string (a thump at the
strum, labelled no note), 80% an octave (12/24/36) of a sounding string of
the shape, 20% a fifth above a lower one (7/19, the suite's "plain" leaks
are of this kind); each shape is played clean then dead (or the reverse) so
the call is strum by strum on the same chord; the suite's 24 (shape, dead
string) pairs at the nut are never struck dead (`DEAD_SUITE_HELD_OUT`), so
the suite stays a test (and it is rendered by a different synth, the
bench's Rust one). synth-dead-v1: 1,000 drills, synth-rev 3, seed 20261119.
Runs (config.json): **n1l, n1l-s2, n1l-s3** = n1i's settings with synth-v3
in place of synth-v1 and synth-dead-v1 at 0.12 (`synth-v3:0.33,
synth-oct-v1:0.12, synth-dead-v1:0.12, guitarset-v1:0.25, techs-v1:0.18`,
octave weights on the three synthetic sets); **n1l-c** = n1i's settings on
synth-v3 alone (seed 20261120): the control for the synth fix. Gates:
detect:check 0 worse against `fast-synth2.json`, dead chord tone 0 of 14,
GuitarSet 05 chord tones declined <= 3.9%, Five guitar >= BP, and the suite
against `dead-strings-synth2.json` (dead octave / plain strings heard; clean
octave tones confirmed).

First results (`~/projects/.ml8/train-eval.sh`; suite via `ds_summary.py`):

| run | fast check vs fast-synth2 | dead heard /14 | GS05 chord declined | suite dead octave /154 | plain /56 | clean octave confirmed |
|---|---|---|---|---|---|---|
| BP | 0 | 0 | 3.9 | 12 | 0 | 57.0 |
| n1i-s2 (leg 6) | 1 (slide_to timing) | 0 | 3.6 | 102 | 17 | 89.6 |
| n1l | 1 (slide_to timing 16.5 ms) | 1 | 3.6 | 97 | 15 | 91.1 |
| n1l-s2 | 1 (slide_to timing) | 1 | 3.6 | 97 | 16 | 91.0 |

`deadoct` at 12% of the mix does not move the leak, and the slide timing is
not fixed by fine-tuning on synth-v3 either. Two diagnoses:

- **Not a synth gap.** `tools/ml/scripts/dead_diag.py` reads the note
  probability at the dead string's pitch 50-300 ms after the strum on
  synth-dead-v1's own held-out split (the factory synth n1l trained on): dead
  octave strings heard (p >= 0.4) BP 6%, n1i-s2 52%, n1j-c 38%, **n1l 48%**;
  other dead strings BP 3%, n1l 24%. The head does not learn it from the data
  as weighted (octave-neg 3 over 12% of the mix, against a prior from every
  chord set that an octave partner means the string sounds; the head's
  octave-dilated layer reads exactly that). So the fix is the loss, not the
  renderer: factory labels now keep a dead string's fretted pitch
  (`dead_midi`; set synth-dead-v1p, same audio), and `--dead-pitch-neg W`
  weights the note loss there for 0.4 s (runs **n1m**, W 10; **n1m-b**, W 30).
- **The slide timing does not come from the base** (first thought it did:
  n1b3, n1b-clean's recipe on synth-v3, passes that cell). n1n (n1m-d's
  recipe from n1b3) fails it again (15.4 ms), and adds two left-out cells and
  GuitarSet 05 4.2%: the synth-v3 base is no better a start. See below.

**The loss fix works: `--dead-pitch-neg`** (all from n1b-clean, n1i's
settings, synth-v3, synth-dead-v1p; `~/projects/.ml8/summary.sh <run>`):

| run | dead-pitch weight / share | fast check vs fast-synth2 | dead /14 | GS05 declined | GS05 confirmed | suite dead octave /154 | plain /56 | clean octave confirmed |
|---|---|---|---|---|---|---|---|---|
| BP | - | 0 | 0 | 3.9 | 82.7 | 12 | 0 | 57.0 |
| n1l, -s2, -s3 | 1 / 12% | 1 (slide_to timing) | 1 | 3.6-3.7 | 88.8-88.9 | 97-98 | 15-16 | 91.0-91.1 |
| n1m | 10 / 12% | 1 (slide_to timing) | 1 | 3.6 | 88.7 | 84 | 6 | 89.3 |
| n1m-b | 30 / 12% | 1 (slide_to timing) | 0 | 3.7 | 88.5 | 58 | 4 | 85.4 |
| n1m-c | 30 / 25% | 1 (phone_mic left-out sweep caught, n=5) | 0 | 3.9 | 88.2 | 44 | 3 | 83.7 |
| **n1m-d** | **100 / 12%** | **0** | **0** | **3.8** | 88.2 | **18** | **2** | 74.5 |

n1m-d is the first N1 run near Basic Pitch on the suite (18 of 154 dead
octave strings heard against 12; 2 of 56 against 0) and it passes the fast
bench on bench synth 2 (0 worse over 1,653, slide timing included), the
dead chord tone (0 of 14) and GuitarSet 05 (3.8 <= 3.9). Its suite check
against BP is still 8 worse (pooled dead octave 7.8 -> 11.7%, di_gain and
phone chains, one clean plain cell on DI 97.6 -> 90.2), so not 0 yet. The
price: clean octave tones confirmed 89.6 (n1i-s2) -> 74.5 (BP 57.0).
Five guitar (`tools.ml.scripts.fiveguitar`): n1m-d 91.3 / 91.3 against its
own DI, **87.3 / 86.8 against BP's DI** (BP 86.9 / 86.2; n1i-s2 re-measured
87.0 / 86.6). **n1m-d passes all four leg-6 gates on the corrected bench.**

Seeds and neighbours:

| run | fast check vs fast-synth2 | dead /14 | GS05 declined | GS05 confirmed | suite dead octave /154 | plain /56 | clean octave confirmed |
|---|---|---|---|---|---|---|---|
| n1m-d (seed 1) | 0 | 0 | 3.8 | 88.2 | 18 | 2 | 74.5 |
| n1m-d-s2 | 1 (slide_to timing 15.4 ms) | 0 | 3.9 | 88.1 | 17 | 2 | 74.3 |
| n1m-d-s3 | 1 (slide_to timing 8.0 ms) | 0 | 3.9 | 88.1 | 20 | 2 | 74.5 |
| n1m-d-s4 | 1 (slide_to timing 15.1 ms) | 0 | 3.9 | 88.1 | 15 | 2 | 72.9 |
| n1m-e (W 300) | 6 (correct chord tones declined, pooled and 5 chains) | 0 | **4.2** | 87.6 | **4** | 2 | 59.9 |
| n1n (n1m-d from n1b3) | 3 (slide_to timing; 2 left-out cells) | 0 | 4.2 | 87.8 | 18 | 2 | 74.6 |

The dead-string fix is robust across seeds (15-20 of 154 and 2 of 56 on
every seed; dead chord tone 0 of 14 and GuitarSet 05 <= 3.9 on every seed).
W 300 overshoots: 4 of 154 (better than BP's 12) but it starts declining
correctly played chord tones (fast 6 worse, GuitarSet 4.2). W 150 and 200
are queued.

**The slide-timing cell** (`good|all|slide_to|verifier_scatter_ms`, BP 5.2
ms, tolerance 1 ms) is the only fast-bench cell the n1m-d seeds fail, and it
is fragile, not a slide skill: its 24 notes are 4 slid-to notes in each of
six chains of one Take (`05_slides_good_*`), a robust spread after each
Take's lag is removed, and the N1 runs differ from BP there only by single
frames (11.6 ms) on 5 to 10 of the 24 (mostly a frame earlier, i.e. nearer
the true arrival: BP's starts sit 50-75 ms late on the mic chains). Which
notes move decides 2.1-2.3 ms (better than BP) or 8-17 ms (worse), and the
seed decides which notes move. It is gated by the owner's timing rule (n >=
10 paired), so it counts; but it is one Take's four notes per chain. Worth
an owner decision (or more slide Takes in the fast bench, as the suite did for
dead strings) before it vetoes a model on its own.

**W 150 and W 200, and the seeds of W 150:**

| run | fast check vs fast-synth2 | dead /14 | GS05 declined | GS05 confirmed | suite dead octave /154 | plain /56 | clean octave confirmed | suite check vs BP | Five guitar (own DI / BP's DI, phone / laptop) |
|---|---|---|---|---|---|---|---|---|---|
| BP | 0 | 0 | 3.9 | 82.7 | 12 | 0 | 57.0 | 0 | 86.9 / 86.2 |
| n1m-d (W 100) | **0** | 0 | 3.8 | 88.2 | 18 | 2 | 74.5 | 8 worse (dead pooled 7.8 -> 11.7%, di_gain, phone) | 91.3 / 91.3, **87.3 / 86.8** |
| n1m-d-s2, -s3, -s4 | 1 each (slide_to timing) | 0 | 3.9 | 88.1 | 17, 20, 15 | 2 | 72.9-74.5 | 7, 8, 7 worse | - |
| **n1m-g (W 150)** | **0** | 0 | **3.9** | 88.0 | **8** | 2 | 69.5 | **3 worse, no dead cell** (clean tones: laptop_mic declined 7.8 -> 10.4, DI plain confirmed 97.6 -> 90.2) | 91.2 / 91.2, **87.3 / 86.9** |
| n1m-g-s2 | 1 (slide_to timing) | 0 | 4.0 | 87.9 | 10 | 2 | 68.6 | 7 worse | - |
| n1m-g-s3 | 2 (slide_to timing; laptop_noisy chord declined) | 0 | 4.0 | 87.9 | 9 | 2 | 69.9 | 4 worse | - |
| n1m-g-s4 | 3 (slide_to timing; chord declined pooled, laptop_noisy) | 0 | 4.0 | 87.9 | 6 | 2 | 68.1 | 10 worse | - |
| n1m-f (W 200) | 3 (chord tones declined) | 0 | 4.1 | 87.8 | 6 | 2 | 65.9 | 12 worse | - |

The octave-onset rule on top of the trained fix adds little: `own=0.5` on
n1m-d's seeds takes 17 / 20 / 15 to 16 / 19 / 14 of 154 (n1m-d 18 -> 16),
the suite check from 7-8 worse to 2 (pooled only) for seeds 1-3; once the
model stops hearing dead octave strings there is not much left for it.

**Promotion case, leg 8 (plain words for the owner).**

- **Recommendation: still do not promote; the leak is fixed in training,
  but no configuration passes every gate on 3 of 4 seeds yet.** Closest:
  **n1m-d** (W 100) and **n1m-g** (W 150), both from n1b-clean with n1i's
  settings on synth-v3 plus the new dead-string drills, with the note loss
  weighted at the dead string's pitch (`--dead-pitch-neg`). Seed 1 of each
  passes all four leg-6 gates on the corrected bench (fast 0 worse against
  `fast-synth2.json`, dead chord tone 0 of 14, GuitarSet 05 3.8 / 3.9 <=
  3.9, Five guitar above BP); n1m-g is also within BP on every dead-string
  cell of the suite (8 of 154 dead octave strings heard against BP's 12; 2
  of 56 others against 0).
- **Seeds passed** (all four leg-6 gates, fast check strict): n1m-d 1 of 4,
  n1m-g 1 of 4. What fails on the other seeds is the fragile slide-timing
  cell (all of them; one frame on a few of 24 notes, above) and, for W 150,
  GuitarSet 05 at 4.0 (0.1 over BP) with chord tones declined on
  laptop_noisy. Without the slide cell, n1m-d passes 4 of 4 (GuitarSet 3.8
  to 3.9 on every seed), n1m-g 1 of 4.
- **What changes for a player** (n1m-d against BP): correctly played chords
  confirmed more often (GuitarSet player 05 82.7 -> 88.1-88.2%, suite clean
  octave tones 57 -> 73-75%, other chord tones 77 -> 99%), wrong notes
  counted right less often, single-line playing as good or better (Five
  guitar). A dead string in a chord: credited about 1 time in 9 when its
  pitch rings an octave away (BP 1 in 13; leg 7's n1i-s2 2 in 3), 1 in 28
  otherwise (BP never). With n1m-g: 1 in 19 and 1 in 28.
- **Risk that remains**: the dead strings are synthetic (two renderers, but
  one synth design); the suite's "other" dead strings (2 of 56) are still
  above BP's 0; the slide-timing cell is unresolved (gate design or model);
  W 150 trades GuitarSet chord declines (4.0) for fewer dead-string credits.
  Real labelled dead-string chords (card #85) remain the measurement that
  would settle it.
- **Owner decisions that would unblock**: (1) whether the slide-timing cell
  (one Take, 4 notes a chain) should veto a model alone, or the fast bench
  should get more slide Takes first; (2) whether n1m-d's trade (dead octave
  string credited 11.7% against BP's 7.8%, everything else better) is
  acceptable, or the bar is BP-or-better on the suite (then n1m-g's recipe
  needs its GuitarSet seeds fixed).

**Relay calls (2026-11-28, under the owner's standing "follow your
recommendations"):**

1. The slide-timing cell (24 notes from one Take) is too thin to veto a
   model. The evidence is widened first: more slide Takes in the fast bench as
   a NEW cell family (several Takes, every chain, slid-to and slid-from, a few
   tempos), the old cell and its baseline kept comparable, BP baselines made,
   and a fresh independent review of the bench addition before it gates.
   Once merged, the old 24-note cell becomes advisory and the new family
   gates.
2. The bar stays strict: a candidate must be at least as good as BP on the
   dead-string suite (the coach's job includes "that string didn't ring").
   Work continues on n1m-g's recipe to cut its seed variance. Target: 3 of 4
   seeds pass all four gates and are 0 worse than BP on the suite.
3. The octave-onset rule v2 gets a second independent review now; fix what
   it finds; it stays off by default.

**Relay call 1 done: the slide suite** (`--suite slides`, merged 1a2ade5c;
MEASURE.md "The slide suite"). Four phrases (quarters at 70, eighths at 100
and 130, low strings with five-fret slides at 90), up and down, every chain:
28 Takes, 224 slides; kinds `slide_arrive` / `slide_leave`; baseline
`slides-synth2.json`. The independent review (Opus) found it unfit as first
written: a Take's lag was a median over picked and slid-to notes (half each,
so it fell between them: BP's 31 ms on di_gain was that), and the verifier
dates a slid-to note two ways (pick path at the glide's start, soft path at
its end, 60-70 ms apart). Fixed, for this category only: lag from picked notes,
slid-to timing from soft-path notes only, the pick-path share its own cell
(gated pooled, so a model cannot move arrivals out of the timing unseen),
only the pooled timing cells gate (per-chain are advisory: a frame on one of
8 notes a Take moves them past 1 ms). Re-review: fit to merge and gate. **From
the merge on, the fast bench's old `slide_to` timing cell is advisory.**
BP: pooled slid-to scatter 4.77 ms (n=135), pick share 23.7%, slid-from 1.86
ms; n1i-s2, n1m-d, n1m-d-s2, n1m-g, n1m-g-s2 are 0 worse on it, and 0 worse
on the fast bench with the old cell advisory.

**Relay call 3 done: rule v3** (`mvp-ml-octave-onset`, 51c8e098; write-up
section "Second review"). Safe when off; findings 1 (window on the written
time, now on the attack and gap-limited) and 2 (raw env stamp, v1 syntax
silently off; now the parsed rule is stamped and unparsed settings are
reported) fixed, with the minor ones. Numbers unchanged on the synthetic
bench (BP 0 worse at own=0.5). Off by default.

**Relay call 2, first round: the gate table under the new rules** (fast check
with the old slide cell advisory; `~/projects/.ml8/summary2.py`):

| run | fast worse | dead /14 | GS05 declined | dead-string suite worse vs BP | dead octave /154 | plain /56 |
|---|---|---|---|---|---|---|
| n1m-d, -s2, -s3, -s4 (W 100) | 0, 0, 0, 0 | 0 | 3.8-3.9 | 8, 7, 8, 7 | 18, 17, 20, 15 | 2 |
| n1m-h (W 120) | 0 | 0 | 3.9 | 6 (dead on di_gain, phone chains) | 13 | 2 |
| n1m-g, -s2, -s3, -s4 (W 150) | 0, 0, 1, 2 | 0 | 3.9, 4.0, 4.0, 4.0 | 3, 7, 4, 10 (clean octave tones declined on mic chains) | 8, 10, 9, 6 | 2 |
| n1o (W 150 + EMA 0.999) | 0 | 0 | 4.0 | 4 | 8 | 2 |
| soup of n1m-d's 4 seeds | 0 | 0 | 3.9 | 8 | 16 | 2 |
| soup of n1m-g's 4 seeds | 0 | 0 | 4.0 | 7 | 8 | 2 |
| n1q (W 150 + octave-pos 3) | 0 | 0 | 3.8 | 15 | 42 | 3 |

With the slide cell advisory, **n1m-d passes the four leg-6 gates on 4 of 4
seeds**; the strict suite bar is what no run meets yet. The suite failures
sit on a trade curve: at W 100-120 they are dead strings on the di_gain and
phone chains, at W 150 they are CLEAN octave tones declined on the mic chains
(+2 to +5 points over BP) and GuitarSet 05 at 4.0. EMA and soups average the
seeds but keep the recipe's bias (they do not move it off the curve); a
counterweight on played octaves (`--octave-pos`) slides back along it (3
undoes the dead fix). The arch-b head does not separate a dead octave string
from a played one well enough at once on every chain. Next in the queue:
arch c (attack features) with the dead-pitch recipe (n1r W 150, n1r-b W 100),
octave-pos 1.5 at W 150 / 200.

**Round 2** (same table; Five guitar only for a run that passes the rest):

| run | change | fast worse | GS05 declined | suite worse vs BP | slide suite worse | dead octave /154 | plain /56 |
|---|---|---|---|---|---|---|---|
| n1r | arch c, W 150 | 1 (laptop_noisy left-out) | 4.2 | 3 (clean) | 0 | 8 | 2 |
| n1r-b | arch c, W 100 | 1 (laptop_noisy left-out) | 4.0 | 7 | 0 | 18 | 2 |
| n1q-d | W 150, octave-pos 1.5 | 0 | 3.9 | 8 | 0 | 19 | 3 |
| n1q-e | W 200, octave-pos 1.5 | 0 | 4.0 | 3 | 0 | 11 | 2 |
| n1t | octave-only dead drills (synth-dead-v2p), W 150, octave-pos 1.5 | 0 | 4.0 | 7 | 0 | 15 | 3 |
| n1t-b | the same at W 200 | 0 | 4.1 | 1 (plain dead pooled 3/56) | 0 | 9 | 3 |
| n1m-i | W 135 | 0 | 3.9 | 5 | 0 | 11 | 2 |
| n1m-h16 | W 120, 16,000 steps | 2 (left-out caught: laptop_noisy 82.2 -> 79.2, phone sweep n=5) | 3.8 | 2 (di_gain dead) | 0 | 11 | 2 |
| n1m-g16 | W 150, 16,000 steps | 2 (the same two) | 3.9 | 2 (clean, mic chains) | 0 | 8 | 2 |
| **n1m-i16** | **W 135, 16,000 steps** | 2 (the same two) | **3.8** | **0** | **0** | 8 | 2 |
| **n1u** | **n1m-i16 + ring-neg 2** | **1 (phone_mic left-out sweep caught, n=5)** | **3.9** | **0** | **0** | 8 | 2 |
| n1s, n1s-b | width-48 head (base n1b48), W 150 / 120 | 0 / 3 | **3.1** | 10 / 14 | 1 | 25 / 30 | 4 |

Learned: (1) longer training (16k steps) is what moves the curve: at W 135
the suite is 0 worse against BP for the first time (8 of 154 dead octave
strings, 2 of 56 others, every clean cell within tolerance), GuitarSet 3.8;
(2) its cost is the left-out cells the leg-6 n1i also lost (laptop_noisy one
note past tolerance; five sweep left-outs on phone_mic), and `--ring-neg 2`
(the onset loss on held/ringing pitches) takes back the first; (3) the
persistent DI cell `good|di|chord_tone_plain|verifier_yes` (97.6 -> 90.2) was
clean fifths withheld (the drill's fifth gaps); 16k steps clears it without
dropping the fifths; octave-only drills clear it but leak plain dead strings;
(4) arch c and a wider head give other trade points (the width-48 head
declines far fewer GuitarSet chord tones, 3.1, but hears more dead strings),
not a better one at 8k steps. Then n1u's seeds and two variants for the sweep cell:

| run | fast worse | GS05 declined | suite worse vs BP | slide suite worse | dead octave /154 | plain /56 | all gates |
|---|---|---|---|---|---|---|---|
| n1u (seed 1) | 1 (phone_mic left-out sweep caught, n=5) | 3.9 | 0 | 0 | 8 | 2 | no (sweep cell) |
| n1u-s2 | 1 (the same) | **4.0** | 0 | 0 | 11 | 2 | no |
| n1u-s3 | 2 (the same; laptop_noisy left-out caught) | 3.9 | 0 | 0 | 8 | 2 | no |
| n1u-s4 | 1 (laptop_noisy chord tones declined) | 3.9 | 1 | 0 | 7 | 2 | no |
| n1u-c (ring-neg 3) | 1 (sweep cell) | 3.9 | 0 | 0 | 8 | 2 | no |
| n1u-d (+ restrike-pos 2) | 1 (sweep cell) | 3.9 | 0 | 0 | 7 | 2 | no |
| n1s-c (width 48, W 250, 16k) | 3 | 3.2 | 13 | 1 | 11 | 3 | no |

**Round 2 verdict: the target (3 of 4 seeds) is not met; 0 of 4.** The
dead-string bar itself now holds across seeds: the n1u recipe (n1i's
settings on synth-v3, synth-dead-v1p at 12%, `--dead-pitch-neg 135`,
`--ring-neg 2`, 16,000 steps) is 0 worse than BP on the suite on 3 of 4
seeds (1 worse on the fourth), with 7-11 of 154 dead octave strings heard
(BP 12) and 2 of 56 others, 0 worse on the slide suite, dead chord tone 0 of
14 on every seed. What fails is elsewhere, and it is the same cell on most
seeds: `omitted|phone_mic|sweep|verifier_caught`, five left-out notes in one
sweep Take through the phone chain. BP calls all five not sounded; the 16k
runs call 2 not sounded and 3 "couldn't tell" (their note activation at the
left-out pitch is 0.5-0.6, the sweep's ringing). Those three are never
counted as played (unsure is not credit), so the player is not wronged; but
the cell gates (n=5, tolerance 2 notes) and ring-neg 3 or restrike weights do
not move it. One seed also lands GuitarSet 05 at 4.0 (0.1 over BP), one
declines a few clean chord tones on laptop_noisy.

What would get to 3 of 4 (next round, in order): (1) the sweep cell is the
same kind of evidence problem the slide cell was: five notes in one Take on
one chain. Either widen it (a sweep suite, as for slides and dead strings)
or accept "unsure" as not-a-regression for left-out notes (an owner/relay
call: the harm the gate guards against is credit, and these are not
credited); (2) with that cell out, n1u passes on seeds 1 and 3 (2 of 4), and
the other two miss by GuitarSet 05 4.0 and one laptop_noisy chord cell:
checkpoint selection on a validation split with GuitarSet-like chords (the
relay's idea; not built yet) is the next lever for those.

**Relay call (2026-11-28, round 3), same reasoning as the slides: widen the
evidence, do not loosen the rule.** (1) A sweep suite like `--suite slides`
(several sweep Takes with left-out notes, every chain, a few tempos; own kinds,
BP baseline, a fresh independent review before it gates); once merged, the
5-note `omitted|phone_mic|sweep|verifier_caught` cell is advisory and the
suite's pooled cells gate; "couldn't tell" still never counts as credit. (2)
Checkpoint selection on a validation split with GuitarSet-like chords (never
the GuitarSet test players); n1u's four seeds re-run with it. (3) Target as
before: 3 of 4 seeds pass every gate and are 0 worse than BP on the
dead-string suite. A lean round: just these two changes.

**Relay call round 3, part 1 done: the sweep suite** (`--suite sweeps`,
merged 4429db9f; MEASURE.md "The sweep suite"). Four `sweep-picking` pack
Exercises at two tempos, good and omit, every chain: 112 Takes, 80 left-out
notes a chain. The fresh review (Opus) found it unfit as first written: the
omit rule hit the same notes every loop (581 left-outs were about 14
positions), 70% of left-outs had the same pitch still ringing on the string
(there "couldn't tell" is the honest answer), the suite's per-chain `all`
cells duplicated the advisory ones, and the fast advisory change reached the
full bench too. Fixed as reviewed (phase turns each pass; kind
`sweep_wide_rings`; `advisory_key(key, mode)`); re-review: fit to merge and
gate. What gates: pooled cells; every credit cell (`verifier_yes`, a left-out
note confirmed) for every kind; "called not sounded" for `sweep_wide`,
hammer and pull, but not for the ringing ones, the `all` pool or the 14
slid-to left-outs. **From this merge on, the fast bench's per-chain left-out
sweep cells are advisory** (the pooled one gates).

BP on the suite: clean left-outs (112) 92% called not sounded, 0 credited;
ringing left-outs (308) 52%, 1.0% credited (BP itself). The four n1u seeds:
0 worse on every gated cell, clean left-outs caught 92-93%. **Advisory
deficits, recorded so they do not vanish** (review): N1 calls ringing
left-outs not sounded far less often (0.52 -> 0.30-0.33 over 308: "couldn't
tell" instead, never credit), and slid-to left-outs (0.857 -> 0.50-0.64 over
14). The first, unfixed version had also shown N1 crediting 2-3% of all
left-outs; with the positions spread, every credit cell is within BP's
tolerance.

**Round 3, part 2: checkpoint selection** (`tools/ml/scripts/select_ckpt.py`,
trainer `--snapshots`). The validation split: GuitarSet's own validation
items (players 00-04, comping: recall of labelled notes in frames with three
or more sounding, at the verifier's 0.4), and synth-dead-v1p's validation
split (dead strings an octave from a sounding one heard at 0.4); score =
recall - dead heard; never GuitarSet player 05 nor any bench Take. n1v x4 =
n1u's four seeds with snapshots every 1,000 steps (the finals reproduce
n1u's, as the table shows), each with its selected snapshot (`-sel`):

| run | fast worse | dead /14 | GS05 declined | dead-string suite worse | slide suite | sweep suite | dead octave /154 | plain /56 | all gates |
|---|---|---|---|---|---|---|---|---|---|
| **n1v / n1u (seed 1)** | 0 | 0 | 3.9 | 0 | 0 | 0 | 8 | 2 | **yes** (Five guitar 87.2 / 86.8 against BP's DI, BP 86.9 / 86.2; own DI 91.2 / 91.3) |
| n1v-s2 / n1u-s2 | 0 | 0 | **4.0** | 0 | 0 | 0 | 11 | 2 | no |
| n1v-s3 / n1u-s3 | 1 (laptop_noisy left-out caught, 82.2 -> 79.2, n=101) | 0 | 3.9 | 0 | 0 | 0 | 8-9 | 2 | no |
| n1v-s4 / n1u-s4 | 1 (laptop_noisy chord tones declined, n=24) | 0 | 3.9 | 1 | 0 | 0 | 7-8 | 2 | no |
| n1v-sel (step 10000) | 5 (chord tones declined) | 0 | 4.0 | 13 | 0 | 0 | 4 | 2 | no |
| n1v-s2-sel | 6 (chord tones declined) | 0 | 4.0+ | - | 0 | 0 | - | - | no |
| n1v-s3-sel (step 8000) | 4 | 0 | 3.7 | 15 | 0 | 0 | 2 | 3 | no |
| n1v-s4-sel (step 11000) | 4 | 0 | 3.7 | 6 | 0 | 0 | 5 | 2 | no |

**Round 3 verdict: target not met; 1 of 4 seeds passes every gate** (seed 1,
reproduced twice: n1u and n1v are the same model). Selection does not help:
the validation score picks mid-schedule snapshots (steps 8,000-11,000 of
16,000) that hear fewer dead strings on the validation split but decline more
correctly played chord tones on the bench and the suite (4-6 fast cells
worse); restricted to the last snapshots (>= 14,000, the schedule's learning
rate near zero) it picks the final step on both seeds tried, i.e. the final
model. The validation chord recall barely moves between snapshots (0.834 to
0.850), so it cannot see what the gates see. With the slide and sweep cells
now on wide evidence, what separates the seeds is three narrow real-chord
cells: GuitarSet 05 chord tones declined (4.0 against 3.9 on seed 2),
laptop_noisy left-out notes caught (one note past tolerance on seed 3) and
laptop_noisy correctly played chord tones declined (n=24, seed 4, with one
dead-string suite cell). Every seed is 0 worse on the slide and sweep suites
and on the dead chord tone; 3 of 4 are 0 worse than BP on the dead-string
suite.

**(a) The octave-onset rule v2** (branch `mvp-ml-octave-onset`, b91f01c3;
write-up `plans/ml/results/octave-onset-rule.md` there). The review's
findings are fixed: the partner must lie below (12/24/36; optionally 19/31)
and have plainly started (its onset output >= 0.5); the tone's own start is
the onset output alone, within +-40 ms of the strum; the soft path reads the
partner capped; the env var is read once. `YAMES_VERIFY_OCTAVE_ONSET=
own=<t>,ratio=<r>,partner=<p>,nineteen,probe`; `probe` records the evidence
and changes nothing. Simulated from probe runs (exact for verdicts):

| model | setting | BP-relative fast chord cells worse | dead heard /14 | GS05 chord confirmed | suite dead octave heard /154 | suite dead plain /56 | suite clean octave confirmed |
|---|---|---|---|---|---|---|---|
| BP | off / any setting tried | 0 | 0 | 82.7 (82.6 at own=0.5) | 12 | 0 | 57.0 |
| n1i-s2 | off | 0 | 0 | 88.8 | 102 | 17 | 89.6 |
| n1i-s2 | own=0.5 | 0 | 0 | 88.5 | 60 | 17 | 76.0 |
| n1i-s2 | ratio=0.5 | 0 | 0 | 88.6 | 65 | 17 | 78.6 |
| n1i-s2 | ratio=0.7 | 0 | 0 | 88.2 | 53 | 17 | 69.9 |
| n1j-c | own=0.5 | 0 | 1 | 88.2 | 32 | 14 | 76.2 |
| n1j-c | ratio=0.7 | 0 | 1 | 87.9 | 27 | 14 | 71.5 |

v2 is inert with BP at every setting tried (v1 at 0.5 was 3 worse) and cuts
N1's octave leak by 40-50%, at the price of confirming 14-20 points fewer
clean octave tones; it cannot touch the plain (fifth) leaks (`nineteen`
changes nothing: those dead strings' fifth partners are not what the model
reads). Confirmation runs (real verdicts, Take passes): queued.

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

**Leg 4 (card #117): a second player and the cost on a phone core.**

- AG-PT-set (Zenodo 10159492, CC BY 4.0; 7 players, 7 acoustic steel-string
  guitars through built-in pickups, a domain T1 never saw), every labelled
  onset, scoring only (`tools/ml/scripts/agpt_t1.py`; tables:
  `results/t1b-agpt.md`). Picked (14,884 onsets): recall 89% pooled (73 to
  94% per player), **called legato at p >= 0.9: 2 of 14,884 (0.01%)**, 0 for
  six of the seven players. Palm mute recall 67% (39 to 81%; mostly taken for
  harmonic), harmonics 90%. At p >= 0.9 it answers 37% of onsets, 96.8% right.
  The set labels no legato (its hammer-on takes have no onset labels; an
  unscored look: 17.5% "picked" and 3.9% "hammer" at p >= 0.9 of 10,836
  detected onsets, which start with a picked note each), so "legato called
  picked" on a second player is still open: that needs the owner corpus
  (card #85). Audio: `~/projects/.datasets/ag-pt/` (not in git).
- NNEF and cost (`tools/t1-nnef`: ONNX to NNEF, checked on tract, max diff
  0, 1.50 MB archive): one onset window through tract on one thread, three
  runs each, load 7 to 9: **A725 (phone mid core) 1.55 ms an onset**, X925
  0.60 ms; load 18 to 22 ms. At 4 onsets a second that is 0.37 s per minute
  of audio on a mid phone, an eighth of Basic Pitch's 2.9 s.

**T1-2 (card #117, 2026-11-20 evening, branch `mvp-ml-t1`): through phones, and wired behind a flag.**

- **t1c** = t1b's weights + 20,000 steps with capture-chain augmentation on the fly (`train/t1.py --aug 0.6`:
  60% of examples, real EG-IPT bridge/middle and Guitar-TECHS included, go through a random laptop / phone / phone
  AGC / noisy / reverberant / Bluetooth chain, a quarter of them through a second one on top; 0.5 s of context
  before the window so rooms and AGC settle). EG-IPT neck and AG-PT-set stay out. 4.4 min on the GB10.
- **t1d** = t1c + `synth-pl-v1` (new factory style `picked_legato`: 1,075 legato Exercises and drills played
  picked, 15 h; `factory.render --picked-legato`), the hard negatives for the one claim. 8 min.
- Evaluation now also puts every held-out / validation DI through each chain with fixed seeds
  (`via_<kind>` cells) and AG-PT-set through phone AGC and noisy laptop (`agpt_t1.py --chain`). Tables:
  `results/t1cd.md` (`scripts/t1_gates.py t1b t1c t1d`), `results/t1-bench.md`.

At p >= 0.9 (real legato: EG-IPT neck, 3,588 onsets as recorded, 1,196 per chain):

| | t1b | t1c | t1d |
|---|---|---|---|
| legato called picked, EG-IPT neck as recorded | 0 | 1 (0.03%) | 1 (0.03%) |
| the same, neck DI through the 6 chains (7,176) | 1 | 0 | 1 |
| picked caught, neck DI via phone mic / AGC / noisy / BT | 26 / 0 / 1 / 0% | 87 / 78 / 69 / 82% | 85 / 76 / 64 / 81% |
| legato answered (as written), the same four | 22 / 22 / 16 / 21% | 35 / 34 / 24 / 36% | 38 / 37 / 28 / 39% |
| picked called legato, AG-PT-set (14,884) | 0.013% | **0.007%** | 0.013% |
| the same through phone AGC / noisy laptop | 0.89 / 4.08% | 0.007 / 0.101% | 0.027 / 0.148% |
| picked caught, AG-PT-set as recorded / AGC / noisy | 45 / 1 / 1% | 58 / 32 / 21% | 54 / 30 / 20% |
| synthetic val phone mic / noisy laptop: picked caught | 52 / 44% | 54 / 44% | 57 / 50% |
| legato played picked (synth-pl val, 13,273): caught | 27% | 24% | **34%** |
| bench `picked_legato` (bench synth, 84): caught; good legato called picked (354) | 26%; 0 | 17%; 0 | 26%; 0 |

Per class on the neck DI through a phone mic (recall / precision at 0.9 / coverage), t1b to t1c: palm mute
63/67/4 to 96/100/76, harmonic 17/0/6 to 96/100/58, slide 82/86/32 to 85/100/32 (t1d within 3 points of t1c;
every chain in `results/t1cd.md`). Guitar-TECHS palm mute recall 61 to 67%.

**Verdict.** On real audio through phone-like chains the gain is large: t1b could say "picked" about 0 to 26% of
picked notes through a phone, AGC, noise or Bluetooth, t1c 69 to 87%, with no false accusation through any chain
(0 of 7,176) and 1 of 3,588 as recorded. Synthetic numbers barely move (t1b had already seen chained synthetic
audio). Gates: legato called picked ~0 (pass, 1 to 2 in 10,764), AG-PT picked called legato <= 0.05% (pass:
0.007% t1c, 0.013% t1d; through a noisy laptop 0.10 to 0.15%, over, but that error only makes the verifier
silent). **The weak spot is the claim itself**: a picked note inside a legato line (the string still ringing from
the note before) is caught only 17 to 34% of the time (bench and synth-pl), the rest unsure; never wrongly.
t1d is the better verifier for that (34% / 26%) at the cost of one more false accusation in 10,764; **candidate
for the flag: t1d** (t1c is the most conservative fallback). Both: `~/projects/.models/yames-ml/t1{c,d}/t1{c,d}.nnef.tar`.

**Wiring.** `YAMES_TECH_MODEL=<t1x.nnef.tar>` (`src-tauri/src/detect/technique.rs`, called from
`score/verify.rs::check_techniques` inside `verify_analysed`): every hammer-on, pull-off and slid-to note the
verifier heard gets one window at the start it found (lag put back); p(picked) >= 0.9 sets
`VerifiedNote::playedPicked = true` and counts in `KindTally::picked` (reported, not graded; nothing else
changes; fields skipped when empty). No shipped build sets it; no UI reads it yet. Bench: new style
`picked_legato` (legato and slides) and `tech|` cells, only when the flag is on. `detect:check`: 1,704 gated
metrics, **0 worse / 0 better with the flag off, and the same with t1b, t1c or t1d on**. Cost
(`taskset -c 3 detect-bench cost`, A725, tract, one thread): **1.6 ms CPU an onset, 0.41 s a minute at 4
onsets/s if every onset were legato** (0.024 s of it the resample); load 20 ms. Basic Pitch alone is 2.65 s a
minute on the same core. Review request: `results/t1-wiring-review.md`.

**T1-3 (card #131, 2026-11-21 night, `mvp-ml-t1`): the second review's polish, and the DI experiment.**

- Review polish (f6c7644e): the bench records `techniqueRanTakes` / `techniqueFailedNotes` and the check fails on
  fewer Takes than an on baseline or any failed note; a different model from an on baseline fails unless
  `--allow-other-tech-model`; skipped `tech|` cells are not counted; the model is named by the bytes it loaded. With
  the flag unset no window is cut; no test touches the environment; `npm run test:rust:bench`.
- DI experiment (`results/t1e.md`): moving the window +5/+10/+15 ms on di/di_gain moves at most 1 of 12 picked
  notes (the offset is not the cause). **t1e** (t1d + `--jitter 0.020 --clean-di 0.25`): gates better than t1d
  (legato called picked 0 of 10,764; AG-PT picked called legato 0.007%), 0 of 354 wrong on the bench, but DI picked
  caught only 0 to 1 of 12 (di), 0 of 12 (di_gain), and legato coverage on real audio 4 to 7 points lower.
  **Not accepted; t1d stays the candidate.**
  (Correction, T1-4: that coverage loss is an artefact of the per-class "sure" table; the app's sum gives 92.2% for
  both, `results/t1f.md`.)

**T1-4 (card #137, 2026-11-21 day, `mvp-ml-t1`): why DI picked notes are not caught, and the soft finger.**

- Diagnosis (`results/t1-di-diagnosis.md`, `detect-bench run --dump-tech`, `scripts/t1_di_diag.py`): the 24 DI
  notes sit at p(picked) 0.4 to 0.8 (t1d di median 0.69, max 0.82), hammer the runner-up. They are plainly picked
  (level-jump AUC 1.0 against the same notes as written on di; HF jump and flux 0.92 to 0.99 on di_gain), and the
  bench truth is fair (one dry Take through every chain). Cause: the factory synth's hammer-on and pull-off are, on
  a DI, as bright as its picks (HF jump +28 dB; a real EG-IPT one +8).
- Fix tried (`results/t1f.md`): a calibrated soft finger in the factory (`render --legato --soft-finger`,
  synth-lg-v2) in place of synth-v1's legato classes. t1f/t1i: bench picked caught 60-61 of 84 (DI 15-16 of 24),
  real-audio precision as t1d, coverage +2-3 points, AG-PT 0.000%, but 25-31 of 354 bench good legato called
  picked (the bench synth's own hammer-ons are as bright as the old factory's). t1g/t1h (old finger kept on mic
  items): 37-43 of 84 (DI 10-11 of 24), 1 of 354. **t1j** (only synth-v1's DI hammer-ons and taps dropped):
  38 of 84 (DI 8 of 24), **0 of 354**, EG-IPT 1 of 10,764, AG-PT 0.000%, coverage -0.4 points (app's sum),
  detect:check 0 worse off and on. **t1j replaces t1d as the flag candidate.**
- Whether the bench's bright hammer-on is a fair precision bar: `results/t1-bench-finger.md` (reviewed; owner
  decision; nothing changed). On a bench with a soft hammer-on (`--bench-finger soft`) t1f/t1i hold 0 of 280 and
  catch 56-57 of 84, but that test shares their training family.

**T1-5 (cards #140, #141, 2026-11-21 evening, `mvp-ml-t1`): the slide-start quirk, legato recall, t1k.**

- #140 (`results/t1-slide-start.md`): both synths rendered a slide's start note as a hammer-on (labelled picked);
  the factory also rendered slid-to notes as picks (labelled slide: 94-97% of synthetic slide labels). Bench synth
  version 2 (default, baselines `fast-synth2*.json`; v1 and `fast.json` kept), factory `--synth-rev 3`, sets
  synth-v3 and synth-lg-v3. Reviewed (approve with fixes, applied).
- #141 (`results/t1-legato-recall.md`): the soft bench's lost hammer-ons are the note model's "sounding" output on
  quick quiet mic notes, not onsets or the rule; real audio loses little (EG-IPT 96-99.9%, GuitarSet soft path
  ~10%). `YAMES_VERIFY_SOFT_RISE` (off by default, 0 worse, reviewed) recovers a quarter; not recommended on.
- **t1k** (t1j's recipe on the rev-3 sets, seeds t1k / t1k-s2): bench 39 / 37 of 84 picked caught (DI 10 / 7 of 24),
  0 of 354 (v1) and 0 of 357 (v2), detect:check 0 worse on both versions, EG-IPT legato called picked 1 / 0 of
  10,764, coverage 92.6 / 92.9% (t1j 91.8%), AG-PT 0.007%. **t1k replaces t1j as the flag candidate.**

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
