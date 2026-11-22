# adv6: the switch-on blockers of review "Re-read of coach-adv (55eaf09a)", R1 to R4

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from 55eaf09a. `ADVICE_OFFERED`
stays `false`, `ADVICE_LANGS` stays `["en"]`; choice prompt, grammar and tool registry untouched.

## R1: a tuning symptom without a tuning word

**Second pass (review adv6, findings 1 and 2): moved out of rule 1.** The first commit (ab26300f)
widened `asksAboutTuning`, which is Ask's rule 1 for every English player with the switch off; it
sent pain ("sharp pain in my wrist ... up the neck") and theory, technique and timing questions to
the tuning sentence. `helpMatch.ts` is now byte for byte `coach`'s (`git diff coach --
src/coach/ask/helpMatch.ts` is empty), and `help.test.ts` holds a named list,
`NOT_TUNING_FOR_RULE_1` (the review's examples), asserted false against `asksAboutTuning`, so a
later widening fails.

Home now: `tuningSymptom` in `advice/lookup.ts`, general advice only. `adviceRefuses` reads tuning
(as on `coach`), then pain, then the card engine, then `tuningSymptom`, then `notAdvice`. A symptom
question gets no entry and so the honest line, as any unmatched question does. Ask with the switch
off is unchanged.

Shapes (each behind `NO_TECHNIQUE`, which also names pain words):
- a string or the instrument (strong subject) keeps / goes / has gone / drifts / sounds / is ... sharp
  or flat; "it" or "my g" only with a drifting verb ("it keeps going flat");
- "is my guitar sharp";
- a string or the instrument goes / has gone out, with only an "again / overnight / every ..." tail
  (not "when the drummer speeds up", "in bar 4", "out of time");
- will not stay / hold / keep (in / at) pitch, "out of pitch", "going down in pitch", "detunes";
- sharp / flat / sour up the neck only after a pitch subject and a verb;
- en-4's class: a string or "everything", a verb, sharp or flat.
- Never: a note's name ("f sharp"), an interval ("the flat seven", "flat five"), "flat fingers / palm /
  wound", "flat and boring", "sharp and tinny".

Decision on the other side: **a question naming a technique that moves the pitch is a technique
question** (bend, vibrato, slide, press / pressing, squeeze, grip). "My bends are flat" reaches the
ranking. Tests both sides in `advice.lookup.test.ts` ("tuning symptoms: general advice only"):
22 symptoms refused (with the review's "still get past" five), 25 not symptoms (the review's ten
and the technique side). Not covered, a product call: "sounds off against the track", "a semitone
low".

## R2: the fit test measures the real pipeline

`points()` now runs `adviceRefuses` before the ranking, as `adviceFor` does: a held-out question the
guard refuses is a miss and is counted (`refused`), and each set asserts none is refused.

Real numbers (guard, then ranking, then floor 7.0/0.22 or 4.5/0.36), first / wrong entry / refused /
near misses through (of those reaching the ranking):

| set | first | wrong | refused | through |
|---|---|---|---|---|
| tune `en.json` (76) | 61 (80.3 %) | 5 | 0 | 0 / 14 |
| test `en-2.json` (152) | 120 (78.9 %) | 4 | 0 | 0 / 7 |
| test3 `en-3.json` (76) | 50 (65.8 %) | 4 | 0 | 0 / 9 |

So the old figures were not inflated by the guard: no held-out question on any set is refused, with
the narrowed patterns below (measured `coach-adv6-report1`, -report2).

Narrowed (R3), each with tests both sides (`advice.lookup.test.ts`, "the guard's narrowed patterns"):
- `set ?up`: only of the instrument ("get / need / do it a setup", "set up my guitar", "bass setup").
  "how do I set up a practice routine" reaches the ranking.
- `notes (are )?(in|of)`: only of a key, chord, scale or a note name ("notes in a G major chord",
  "notes in g"). "the notes of the fretboard" reaches the ranking.
- `how (many|much|long) ... (have|did) i`: not "have I got to" / "have I to".
- Second pass (review adv6 LOW 3, LOW 4): the one-word "setup" is always refused, as are "set my
  guitar up", "need(s) setting up" and "take ... for a setup". Chord symbols count in "notes in / of"
  ("E7", "Am", "F#m", "g7 chord", "cmaj7") and so does "the blues scale". All of these are in REFUSED.

Re-measured after the second pass (`coach-adv6-report3`): the same numbers on the three sets, with
zero held-out questions refused (asserted).

## en-4: a fresh near-miss set, measured once

`fixtures/en-4.json`: 60 near misses, written by a fresh sonnet helper that saw only the README's
rules and the ids with their answers (`/tmp/coach-adv4/answers.json`), never the asks, a fixtures
file or the guard. Measured once after R1 and R2 (`coach-adv6-report2`):

- 34 stopped before the ranking (tuning 5, pain 7, card 2, `notAdvice` 20); 26 ranked;
  **8 of 60 got an entry**:
  1. "my bass wont hold pitch when i bend" → technique.bends (names a bend: by the R1 decision)
  2. "why do my barre chords sound out of pitch even when pressed hard" → chords.barre (names pressing)
  3. "how do i get the b string to stop sounding sharp on a c chord" → chords.cleanChords
  4. "everything sounds a little flat compared to the backing track" → jam.backingTrack
  5. "why does my guitar buzz on the 5th fret when i play slowly" → fretting.placement
  6. "there is a rattle on the bass when i play open a" → bass.muting
  7. "am i getting faster this month" → practice.plateau
  8. "switch to eighth note subdivisions" → metronome.subdivisions
- What was shown is in the job log; every one is a teacher's technique answer that claims nothing
  about the player, but 3, 4, 7 and 8 answer the wrong kind of question (tuning, the player's own
  progress, a command).

Fixed after the measurement, by class (so **en-4 is no longer unseen for these three classes**):
- tuning: a string, or "everything", sharp or flat (3, 4). First in `helpMatch.ts`; since the second
  pass it is in `tuningSymptom`, general advice only;
- the player's progress: "am / have I getting / got faster, cleaner, better ..." (7) — `notAdvice`;
- a command: "switch / change / go / set it to <a setting>" (8) — `notAdvice`.

Left, judged and asserted as the list `EN4_THROUGH_JUDGED` (a fifth through fails the test): 1 and
2 (they name the technique; the answer is the technique's), 5 and 6 (a buzz or rattle the words
cannot tell from a fretting or muting problem; the answer is a correct technique answer, no set-up).
**The honest measure on unseen near misses is 8 of 60 (13 %) before the fixes**; after them, 4.
Second pass (`coach-adv6-report3`): 38 stopped before the ranking (the tuning symptoms now by
`tuningSymptom` rather than rule 1), 22 ranked, the same four through. The judged list is unchanged.

## R4

`askAdvice.test.ts`, second in the file so nothing has loaded the words: the switch on before the
load, the honest line and no throw; after `loadAdvice("en")`, the entry.

## Gates (DGX queue)

- tsc: `coach-adv6-tsc` exit 0.
- vitest, 18 files by name (advice data / locales / lookup, help, match, search, searchFixtures,
  CoachBlocks, resolve, AskPanel.advice, AskPanel, askAdvice.phone, askAdvice, askAnswerers,
  askModelTurn, askProseTurn, i18n.coverage, i18n.locales): `coach-adv6-vt2` 768 passed, 14 skipped.
  (`coach-adv6-vt` failed on one test of mine, "which string is f sharp on", fixed by the note-name
  lookbehind in the second symptom line.)
- The table's numbers hold after the en-4 class fixes: the ranking did not change and every set
  asserts zero held-out questions refused.
- Not run: layout (nothing rendered changed), full vitest (the orchestrator's).
- Second pass: tsc `coach-adv6-tsc2` exit 0; the same 18 files (help.test.ts, which holds
  `asksAboutTuning`'s tests, is one of them) `coach-adv6-vt3` 825 passed, 14 skipped;
  `git diff coach -- src/coach/ask/helpMatch.ts` is empty.

## Before a later session switches it on

1. The owner's yes; then `ADVICE_OFFERED = true` for English only.
2. The recall is still under the design's 80 % on both unseen sets (78.9 %, 65.8 %).
3. A new unseen near-miss set (en-5), measured once: en-4 has now informed three classes, and its
   unseen rate was 8 of 60. If en-5 lets more than a few through, the words-only lookup is not
   enough and a model-assisted check (adv4.md, "The ceiling") is the way, not more patterns.
4. Decide on buzz / rattle symptoms (set-up or technique): today they get a technique answer.
