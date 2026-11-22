# adv6: the switch-on blockers of review "Re-read of coach-adv (55eaf09a)", R1 to R4

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from 55eaf09a. `ADVICE_OFFERED`
stays `false`, `ADVICE_LANGS` stays `["en"]`; choice prompt, grammar and tool registry untouched.

## R1: a tuning symptom without a tuning word

Home: `asksAboutTuning` (`src/coach/ask/helpMatch.ts` `TUNING`). That is rule 1 of Ask's chain
(`answerTuning`: the one fixed tuning sentence, English) and also part of `adviceRefuses`, so these
questions now get the tuning sentence, as "is my guitar in tune" does, and never an entry.
**This changes the shipped app, not only the dark branch**: with the switch off, "my low E keeps
going sharp" now gets the tuning sentence where it got whatever came next before.

New shapes (each behind `NO_TECHNIQUE`):
- a string or the instrument (or "it") keeps / goes / drifts / slips / gets / sounds / is ... sharp or flat
  ("my low E string always keeps going sharp when I play chords", "it keeps going flat");
- a string or the instrument goes / drifts out ("why does my guitar keep going out"), but not "out of time";
- will not stay / hold / keep (in / at) pitch, "out of pitch";
- sharp / flat / sour up the neck, at the 12th fret (not a note's name: "b flat higher up the neck");
- after en-4 (below): a string or "everything" with sharp / flat within three words.

Decision on the other side: **a question naming a technique that moves the pitch is a technique
question** (`NO_TECHNIQUE`: bend, vibrato, slide, press / pressing, squeeze, grip). "My bends are
flat", "my vibrato goes sharp", "my G string goes sharp when I press too hard" reach the ranking
(bends / fretting pressure answer them). The old `string ... is / sounds sharp|flat` line got the
same exclusion. Tests both sides in `help.test.ts` (`asksAboutTuning`, 17 symptoms, 19 not).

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
- tuning: a string, or "everything", sharp or flat within three words (3, 4) — `helpMatch.ts`;
- the player's progress: "am / have I getting / got faster, cleaner, better ..." (7) — `notAdvice`;
- a command: "switch / change / go / set it to <a setting>" (8) — `notAdvice`.

Left, judged and asserted as the list `EN4_THROUGH_JUDGED` (a fifth through fails the test): 1 and
2 (they name the technique; the answer is the technique's), 5 and 6 (a buzz or rattle the words
cannot tell from a fretting or muting problem; the answer is a correct technique answer, no set-up).
**The honest measure on unseen near misses is 8 of 60 (13 %) before the fixes**; after them, 4.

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

## Before a later session switches it on

1. The owner's yes; then `ADVICE_OFFERED = true` for English only.
2. The recall is still under the design's 80 % on both unseen sets (78.9 %, 65.8 %).
3. A new unseen near-miss set (en-5), measured once: en-4 has now informed three classes, and its
   unseen rate was 8 of 60. If en-5 lets more than a few through, the words-only lookup is not
   enough and a model-assisted check (adv4.md, "The ceiling") is the way, not more patterns.
4. Decide on buzz / rattle symptoms (set-up or technique): today they get a technique answer.
