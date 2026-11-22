# Octave-onset rule: prototype for an independent review (leg 7, card #138)

**Status: prototype, off by default, not for shipping.** Branch
`mvp-ml-octave-onset` (off `mvp-ml`). Only `src-tauri/src/detect/verifier.rs`
changes; with `YAMES_VERIFY_OCTAVE_ONSET` unset the verifier is byte-for-byte
the same in behaviour (checked: BP fast bench 0 worse / 0 better over 1,653
cells, GuitarSet 05 identical to `l5-gs05-bp`, dead-string suite 0 / 0).

## The rule

A chord tone (`Expected.chord`) with another written tone of the same chord
12, 24 or 36 semitones away, that other tone sounding over the note
(`mean_act >= ACT_THRESHOLD` in the same window the verdict reads), counts as
HEARD only if its own start reaches the level. Otherwise UNSURE (never NO,
never WRONG: it cannot fail a player, only withhold credit).

- `YAMES_VERIFY_OCTAVE_ONSET=<t>`: "its own start" is `rise` ("just
  started": the onset output, or 0.8 x a climbing note posterior, whichever
  is higher), peak in the note's attack window.
- `YAMES_VERIFY_OCTAVE_ONSET=onset:<t>`: the onset output alone
  (`Evidence.onset`, new field, a copy of the onset posteriors before the
  climb is folded in).
- Unset, empty, unparsable, NaN or `<= 0`: off.
- Applied on both paths: the attack path (added to `doubt`) and the soft path
  (no attack: added beside `strum_unclear`).
- `verify()` reads the env each call (once per Take); `verify_with(..,
  Rules)` takes it explicitly (tests). Two unit tests.

## Why

The dead G string of a G chord (G2 B2 D3 [G3] B3 G4): G2's second harmonic
and G4 sit in G3's column, so every N1 model reads G3 as sounding (0.93 to
0.96, Basic Pitch 0.25). Leg 7's dead-string suite (`--suite dead-strings`,
MEASURE.md) shows it is general: N1 models count 95 to 102 of 154 dead
octave strings heard (Basic Pitch 12), and 16 or 17 of 56 dead strings with
no octave in the shape (Basic Pitch 0: these are fifths, the dead pitch's
second harmonic is a lower string's third).

## Measured (`tools/ml/scripts/oct_summary.py`, runner `/tmp/ml7-oct-dev.sh`)

Fast bench check against `baselines/fast.json`; GuitarSet player 05 (real,
held out); suite check against `baselines/dead-strings.json` (Basic Pitch).

| level | model | fast check worse | fast dead heard /14 | GS05 chord declined | GS05 chord confirmed | suite check worse (vs BP) | suite dead octave heard /154 | suite dead plain heard /56 | suite clean octave confirmed | suite clean octave declined | suite clean plain confirmed |
|---|---|---|---|---|---|---|---|---|---|---|---|
| off | BP | 0 | 0 | 3.9 | 82.7 | 0 | 12 | 0 | 57.0 | 13.2 | 77.4 |
| off | n1i-s2 | 0 | 0 | 3.6 | 88.8 | 20 | 102 | 17 | 89.6 | 3.1 | 99.0 |
| off | n1f | 0 | 0 | 4.5 | 87.8 | 19 | 95 | 16 | 89.0 | 3.5 | 99.0 |
| off | n1i | 1 (omitted|laptop_noisy|all|verifier_caught) | 1 | 3.6 | 88.8 | 20 | 95 | 16 | 88.7 | 3.5 | 99.0 |
| off | n1j-c | 0 | 1 | 3.7 | 88.5 | 19 | 70 | 14 | 87.5 | 2.7 | 99.0 |
| 0.25 | BP | 0 | 0 | 3.9 | 82.7 | 0 | 12 | 0 | 57.0 | 13.2 | 77.4 |
| 0.25 | n1i-s2 | 0 | 0 | 3.6 | 88.8 | 20 | 87 | 17 | 86.6 | 3.1 | 99.0 |
| 0.25 | n1f | 0 | 0 | 4.5 | 87.7 | 19 | 82 | 16 | 86.3 | 3.5 | 99.0 |
| 0.25 | n1i | 1 (omitted|laptop_noisy|all|verifier_caught) | 1 | 3.6 | 88.8 | 20 | 84 | 16 | 85.8 | 3.5 | 99.0 |
| 0.25 | n1j-c | 0 | 1 | 3.7 | 88.5 | 19 | 57 | 14 | 85.6 | 2.7 | 99.0 |
| 0.5 | BP | 3 (good|all|chord_tone|verifier_yes; good|phone_agc|chord_tone|verifier_yes; good|phone_mic|chord_tone|verifier_yes) | 0 | 3.9 | 82.4 | 2 | 12 | 0 | 56.3 | 13.2 | 77.4 |
| 0.5 | n1i-s2 | 0 | 0 | 3.6 | 88.2 | 20 | 57 | 17 | 75.3 | 3.1 | 99.0 |
| 0.5 | n1f | 0 | 0 | 4.5 | 86.7 | 19 | 60 | 16 | 74.8 | 3.5 | 99.0 |
| 0.5 | n1i | 1 (omitted|laptop_noisy|all|verifier_caught) | 1 | 3.6 | 88.2 | 20 | 57 | 16 | 75.0 | 3.5 | 99.0 |
| 0.5 | n1j-c | 0 | 1 | 3.7 | 87.9 | 15 | 29 | 14 | 76.1 | 2.7 | 99.0 |
| onset:0.25 | BP | 0 | 0 | 3.9 | 82.7 | 0 | 12 | 0 | 57.0 | 13.2 | 77.4 |
| onset:0.25 | n1i-s2 | 0 | 0 | 3.6 | 88.8 | 20 | 76 | 17 | 84.6 | 3.1 | 99.0 |
| onset:0.25 | n1f | 0 | 0 | 4.5 | 87.7 | 19 | 74 | 16 | 84.4 | 3.5 | 99.0 |
| onset:0.25 | n1i | 1 (omitted|laptop_noisy|all|verifier_caught) | 1 | 3.6 | 88.8 | 20 | 72 | 16 | 83.8 | 3.5 | 99.0 |
| onset:0.25 | n1j-c | 0 | 1 | 3.7 | 88.5 | 19 | 53 | 14 | 84.9 | 2.7 | 99.0 |
| onset:0.5 | BP | 3 (good|all|chord_tone|verifier_yes; good|phone_agc|chord_tone|verifier_yes; good|phone_mic|chord_tone|verifier_yes) | 0 | 3.9 | 82.4 | 2 | 12 | 0 | 56.3 | 13.2 | 77.4 |
| onset:0.5 | n1i-s2 | 0 | 0 | 3.6 | 88.2 | 20 | 55 | 17 | 74.7 | 3.1 | 99.0 |
| onset:0.5 | n1f | 0 | 0 | 4.5 | 86.7 | 19 | 58 | 16 | 74.1 | 3.5 | 99.0 |
| onset:0.5 | n1i | 1 (omitted|laptop_noisy|all|verifier_caught) | 1 | 3.6 | 88.2 | 20 | 55 | 16 | 74.4 | 3.5 | 99.0 |
| onset:0.5 | n1j-c | 0 | 1 | 3.7 | 87.9 | 15 | 28 | 14 | 75.8 | 2.7 | 99.0 |

Reading it:

- **With Basic Pitch the rule is 0 worse only up to 0.25** (both forms: no
  cell moves at all). At 0.5 it is 3 worse on the fast bench (correct chord
  tones confirmed, pooled, phone_mic and phone_agc) and 2 on the suite.
- **With N1 it helps, but not enough.** Best form that stays 0 worse with BP,
  `onset:0.25`: n1i-s2's dead octave strings heard 102 -> 76 of 154, at a
  cost of clean octave tones confirmed 89.6 -> 84.6 (BP 57.0); GuitarSet 05
  unchanged (chord declined 3.6, confirmed 88.8). At 0.5: 102 -> 55 for
  89.6 -> 74.7. No level brings any N1 model near Basic Pitch's 12.
- It does not touch the plain (fifth) dead strings, by construction.
- It does not fix the fast bench's one leak: n1i keeps 1 of 14 at every
  level, so the original G3's own start is above 0.5 there (the thump).
- n1j-c (trained with the `gaps` drills) is the model the rule helps most:
  70 -> 28 at 0.5.

## Recommendation

Do not turn it on. As a verifier rule it is safe with Basic Pitch at 0.25
(a no-op there), and it narrows, but does not close, the gap that keeps N1
out. If a reviewer wants it kept, the questions are below.

## Questions for the reviewer

1. Is "another written tone of the chord an octave away, sounding" the right
   trigger? It reads the WRITTEN chord, so a tone whose octave partner was
   itself left out still triggers if the partner's column sounds (from this
   string's own harmonic): circular for a pair of octave strings, both doubted
   when both starts are weak. Should the partner be required to have started?
2. `rise` against `onset:`: `rise` folds in the climbing note posterior,
   which climbs for a ghost too; is reading the raw onset output acceptable
   elsewhere in the verifier's design (the module says the onset output is
   the sharp-in-time signal)?
3. Window: the rule reuses the note's attack window (0.4 of the gap to the
   next onset, 25 to 100 ms). The strum is 7 ms a string; is that window
   right for a dead string struck in the middle of the strum?
4. Should fifths (12 + 7, 7) be included, since the suite shows them leaking
   at 30% for N1? That widens what can be withheld on real chords.
5. UNSURE never fails a player, but it lowers "confirmed" and so the pass
   evidence; at 0.25 with Basic Pitch nothing moved; is there a real-audio
   set beyond GuitarSet 05 to check that on before any default change?

## Reproduce

```sh
cd ~/projects/yames-mvp-ml-oct   # branch mvp-ml-octave-onset
cargo test --release --manifest-path src-tauri/Cargo.toml --lib --features detect-tract detect::verifier
YAMES_VERIFY_OCTAVE_ONSET=onset:0.25 YAMES_NOTE_MODEL=<model.nnef.tar> \
  npm run detect:bench -- run --suite dead-strings --check --out .detect-bench/ds-<tag>
python3 tools/ml/scripts/oct_summary.py <log of /tmp/ml7-oct-dev.sh> octoff-BP octonset:0.25-n1i-s2 ...
```
