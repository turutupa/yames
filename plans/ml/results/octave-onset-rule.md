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

## Review (independent, read-only, 2026-11-21 evening)

Verdict: **safe when off: yes** (traced every path: `octave_unstarted` is
false with no side effects when the level is `None`; `Evidence::new` is the
only constructor so `onset` is always filled; off costs one env read and one
clone of `rise`). **Fit to keep as an opt-in experiment: yes, after findings
2, 3 and 6.** Agrees: do not turn it on by default. Line numbers are
`src-tauri/src/detect/verifier.rs` on this branch.

1. **major (l.447-450)**: the trigger is symmetric and circular: the partner
   need only be sounding, never started, so it also doubts the LOWER tone
   (G2 under G3), which no harmonic explains; likely part of the clean-octave
   cost (89.6 -> 84.6). Fix: require the partner's own start >= the level,
   and/or the partner below the tone.
2. **major (measurement)**: "0 worse with BP at 0.25" shows the rule is
   inactive with BP (its ghost G3 sits about 0.25), not that it is safe.
   Report how often it fires, and GuitarSet 05 restricted to chord tones
   with an octave partner.
3. **major (l.449 vs l.557)**: on the soft path the partner is read
   uncapped (to `t0+a1`), past the next written note, while the verdict is
   capped; pass `true` there.
4. minor: the suite's strums are one per half note, so the window is always
   the 100 ms maximum; the 25 ms minimum and fast strums are untested; the
   dead string is synthetic.
5. minor: the table mixes counts and percentages; the runner
   `/tmp/ml7-oct-dev.sh` is not in git; the active rule is not stamped into
   bench output.
6. minor (l.323-325): the env read in `verify()`: tests that call `verify()`
   change under an exported variable, and a shipped app's grading could
   change from the user's environment. Read once (`OnceLock`) and log, make
   tests use `verify_with(.., Rules::default())`, or limit to bench builds.
7. minor: untested: the soft path, a non-sounding partner (must not fire),
   24/36 semitones, a non-chord tone, `from_env` parsing of `onset:`, and
   `ev.onset` equal to the onset output before the climb.
8. nit (l.449): `Evidence::col` clamps, an out-of-range partner reads an edge
   column. 9. nit (l.135): allocate `onset` only when `octave_raw`.

Answers to the questions: (1) no, as written: require the partner started,
ideally below the tone. (2) prefer `onset:`: `rise` folds in the climb, and
a ghost's column climbs exactly when its partner starts (87 against 76 of
154). (3) the window covers a strum; the risk is the 100 ms side catching the
partner's onset leaking into this column; try a fixed +-40 ms. (4) do not add
fifths (7); if anything 19 (the lower string's third harmonic), partner below
and started, measured on the suite first. (5) GuitarSet 05 alone is not
enough: owner corpus dead-string labels (#85) and GuitarSet octave-partner
chord tones reported separately.

Status after review: not changed. Fixing 1, 3 and 6 means a rebuild and a
new matrix (the numbers above would be superseded); not done in leg 7.

## Reproduce

```sh
cd ~/projects/yames-mvp-ml-oct   # branch mvp-ml-octave-onset
cargo test --release --manifest-path src-tauri/Cargo.toml --lib --features detect-tract detect::verifier
YAMES_VERIFY_OCTAVE_ONSET=onset:0.25 YAMES_NOTE_MODEL=<model.nnef.tar> \
  npm run detect:bench -- run --suite dead-strings --check --out .detect-bench/ds-<tag>
python3 tools/ml/scripts/oct_summary.py <log of /tmp/ml7-oct-dev.sh> octoff-BP octonset:0.25-n1i-s2 ...
```

## v2 (leg 8, 2026-11-27): the review's fixes, and measured again

Commit b91f01c3 on this branch (merged with mvp-ml: bench synth 2, the
soft-rise flag). Findings 1, 3, 6, 7, 8 and the stamp of 5 are fixed:

- trigger: a written tone of the chord 12, 24 or 36 semitones **below**
  (with `nineteen`, 19 or 31), sounding over the note, that **plainly
  started** (its onset output >= `partner`, default 0.5);
- the tone's own start is the **onset output alone**, peak within
  +-40 ms (`OCTAVE_WINDOW_S`) of the strum, lag in;
- the soft path reads the partner capped, as the verdict;
- the env var is read once (`octave_rule()`, `OnceLock`, logged to
  stderr); `verify_with` keeps mvp-ml's signature with the rule off,
  `verify_rules` takes it; out-of-range partners are skipped; the bench
  stamps `about.verifyOctaveOnset`;
- settings: `YAMES_VERIFY_OCTAVE_ONSET=own=<t>,ratio=<r>,partner=<p>,
  nineteen,probe` (own: fires under t; ratio: under r x the partner's onset;
  the larger of the two); `probe` records [own, octave partner, 19 partner]
  in `Verdict.octave` / `VerifiedNote.octave` / the bench row
  (`verifierOctave`) and changes nothing;
- six unit tests (lower tone never doubted, partner must start and sound,
  ratio, nineteen, probe inert, parsing).

Grid simulated from probe runs (`tools/ml/scripts/oct_sim.py`, table
`octave-onset-rule-v2-sim.md`; exact for verdicts), three settings confirmed
with real runs (`~/projects/.ml8/oct-confirm.sh`, tags `oc<setting>-<model>`):
fast bench against `fast-synth2.json`, GuitarSet 05, suite against
`dead-strings-synth2.json`.

| setting | model | fast check (worse) | GS05 chord declined / confirmed | suite dead octave heard /154 | dead plain /56 | clean octave confirmed % |
|---|---|---|---|---|---|---|
| off | BP | 0 | 3.9 / 82.7 | 12 | 0 | 57.0 |
| own=0.5 | BP | **0** | 3.9 / 82.6 | 12 | 0 | 57.0 |
| ratio=0.5 | BP | **0** | 3.9 / 82.7 | 12 | 0 | 57.0 |
| ratio=0.7 | BP | **0** | 3.9 / 82.7 | 12 | 0 | 57.0 |
| off | n1i-s2 | 1 (slide_to timing, bench synth 2) | 3.6 / 88.8 | 102 | 17 | 89.6 |
| own=0.5 | n1i-s2 | 1 (the same) | 3.6 / 88.5 | 60 | 17 | 76.0 |
| ratio=0.5 | n1i-s2 | 1 | 3.6 / 88.6 | 65 | 17 | 78.6 |
| ratio=0.7 | n1i-s2 | 1 | 3.6 / 88.2 | 53 | 17 | 69.9 |
| off | n1j-c | 1 | 3.7 / 88.5 | 70 | 14 | 87.5 |
| own=0.5 | n1j-c | 1 | 3.7 / 88.2 | 32 | 14 | 76.2 |
| ratio=0.5 | n1j-c | 1 | 3.7 / 88.4 | 40 | 14 | 78.7 |
| ratio=0.7 | n1j-c | 1 | 3.7 / 87.9 | 27 | 14 | 71.5 |

Reading: **v2 meets both bars of the brief.** With Basic Pitch it is 0
worse on the fast bench and the suite at every setting tried, and it does not
move BP's dead-string numbers (with the partner rule the BP leaks it would
catch are not there: BP's own G3 reads are weak). With N1 it cuts the octave
leak 40-60%: n1i-s2 102 -> 53-65, n1j-c 70 -> 27-40 of 154. It does **not**
close it (BP 12), it does not touch the 14-17 "plain" leaks, and it costs
11-20 points of clean octave tones confirmed on the suite (89.6 -> 70-79;
still above BP's 57), while GuitarSet 05 barely moves (88.8 -> 88.2-88.6, no
more declined: the rule only says "couldn't tell"). The fast-bench "1 worse"
of the N1 rows is not the rule's: every synth-v1-trained N1 is 1 worse on
bench synth 2 (slid-to timing), rule on or off.

Best trade, if kept: `own=0.5` (with `ratio=0.7` the stronger, costlier
alternative). It needs a second review of v2 before going anywhere; it
remains off by default. Review questions: is `partner=0.5` on the onset
output robust on real audio (GuitarSet octave-partner chord tones confirmed
57.0 -> 56.2 with BP, 77.0 -> 73.8 with n1i-s2 at own=0.5, in simulation)? Is
UNSURE on a clean octave tone acceptable for the pass bars of chord
Exercises (Take passes did not move on the fast bench)?

## Second review (independent, 2026-11-28) and v3

Verdict: safe when off, yes; fit to keep as an opt-in experiment after
findings 1 and 2. Findings and what was done:

1. **major, fixed**: the +-40 ms window sat on the written strum, not on the
   attack the verdict reads; a strum 30 ms late would catch the partner's
   onset and miss the tone's own. Now centred on the attack (soft path: the
   start it found), at most half the gap to the nearest written onset. Test
   `the_rule_reads_around_the_attack_not_the_written_time`.
2. **major, fixed**: the bench stamped the raw env text; a v1 setting
   (`onset:0.25`) parsed to off silently. Now `about.verifyOctaveOnset` is the
   parsed rule; unknown keys and settings that turn nothing on are reported on
   stderr (`OctaveRule::parse_noting`).
3. **minor, fixed**: `partner=0` is accepted (any sounding partner below).
4. **minor, fixed in part**: unit tests never read the env (`octave_rule()`
   returns off under `cfg(test)`); documented as one rule per process. The
   shipped app still reads it, like the other prototype flags
   (`YAMES_NOTE_MODEL`, `YAMES_VERIFY_SOFT_RISE`); gating it out of release
   builds is for the day it is proposed for shipping.
5. **minor, fixed**: tests for the soft path, a known lag, the late strum, and
   the probe asserting G2 is no partner (now 19 verifier tests).
6. **minor, not done**: `Evidence.onset` is allocated when the rule is off
   (about 1.2 MB for 60 s of audio); left for a shipping proposal.
7. **minor, documented**: probe coverage on the soft path is only for heard
   notes (doc comment on `Verdict.octave`).
8. **nit, fixed**: `Verdict.octave` skips `None` when serialized.
9. **nit, fixed**: stale `onset:` wording.

Re-measured at `own=0.5` (`~/projects/.ml8/oct-v3.sh`): BP fast 0 worse
(fast-synth2), GuitarSet 05 3.9 / 82.6, suite 12 of 154; n1i-s2 60 / 17;
n1j-c 32 / 14; the leg-8 model n1m-g 8 -> 7 of 154 dead octave strings. As
the review expected, the window move changes nothing on the synthetic bench
(its strums sit on the grid). Status: off by default; opt-in experiment only.
