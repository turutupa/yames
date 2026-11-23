# e2fc: finding (1), a symptom question answered from the Path search

Branch `coach-e2fc` from `coach` 44a04256. Brief: `plans/tasks/coach/NEXT-LEGS-s13.md`, last section;
work order: OWNER-UPDATES "2026-11-22 19:50 PT"; finding (1) in `~/scratch/yames-e2e/FINDINGS.md`.

## What the picture shows (ask-model 05)

`~/scratch/yames-e2e/reports/ask-model/05-ask-symptom.png`: Standard ready (a CPU build), Today. "my barre chord
buzzes on the b and high e, f shape" is answered "The nearest passage in your Paths, from 'Triads up the neck' in
Sweep Picking:" and a quote about D minor's three shapes ("the barre roll at fret 10"), labelled "From the Path ·
Step 4". No caveat, no word that a buzz may be the instrument. The player follows Rhythm Foundations, not Sweep
Picking. The passage matched on "barre" and "shape".

## Ask's answerers, in order (read 19:30, `coach` 44a04256)

`AskPanel.send` → `answerTyped` (`src/containers/coach/askTyped.ts`):

1. The typed-command router (`routeCommand`): a command runs, "Which one?", "that one is yours", or "not here".
2. The next answerer, `typedRuleAnswerer` (`src/containers/coach/askAnswerers.ts`, `answerByRules`), in order:
   1. tuning (English): the one sentence;
   2. card (English): `typedCardAnswerer`, the fact cards about Takes;
   3. help (English): one entry of the app's help set;
   4. **search** (every language): `answerSearch` → `findSearch` → `answerSearchFor`, the nearest Path passage,
      quoted with its Step. Skipped where `modelTurnWanted(language)` (the router's choice, dark: `ROUTER_OFFERED`);
   5. advice (dark, `ADVICE_OFFERED`): `answerAdvice` → `adviceFor` (the symptom route: triage or caveat), shown on
      the model's yes where a model can check.
3. Where the model chooses (dark): `answerWithModel` (`askModelTurn.ts`), which ALSO calls `findSearch` and shows
   the passage at once, then the model.
4. Otherwise `sendAsk` → `answerAsk` (`useCoachPanel.ts`): a model ready in English → `answerWithProse` (the plain
   statement, then prose from Studio only through `proseOk`); else the honest "nothing" line (`askNothingKey`).

The symptom rules (`isSymptomQuestion`, `adviceRoute`) live in step 2.5 only. Step 2.4 runs first and has no
such guard, with or without a model: the defect.

## Cause

`findSearch` searches every question that reaches it. A symptom question shares words ("barre", "shape", "chord",
"string") with technique passages of every Path, so the nearest passage of any Path answers it, bare.

## Fix (the smallest sound change)

`findSearch` (askAnswerers.ts) returns null for an English symptom question (`isSymptomQuestion` from
`advice/lookup.ts`, imported, on `normalizeQuestion`'s text as `adviceRoute` reads it). One place covers both
passage paths: the chain's search engine and the dark model turn's `findSearch` (askModelTurn.ts is not edited).
The chain then goes on: advice (dark; triage only on a model's yes) → the honest "nothing" line with no model.
English only: the symptom vocabulary is English.

## Measurement (en-13 to en-18, read from `~/yames-coach-adv17`, not copied)

`src/containers/coach/askAnswerers.symptomSets.test.ts`, skipped unless `YAMES_E2FC_SETS` names the folder; job
`coach-e2fc-measure2` (`--setenv YAMES_E2FC_SETS=/home/dgx-delgado/yames-coach-adv17/src/coach/ask/advice/fixtures`).
The real en packs, Today, no model, the advice switch off (as shipped). Run once, nothing tuned after it.

| set | symptom / fault (groups.symptom) | a passage before | after | technique (questions) | a passage after | lost |
|---|---|---|---|---|---|---|
| en-13 | 60 | 6 | 2 | 40 | 7 | 0 |
| en-14 | 60 | 6 | 1 | 40 | 11 | 0 |
| en-15 | 60 | 4 | 2 | 40 | 9 | 0 |
| en-16 | 60 | 5 | 2 | 40 | 5 | 0 |
| en-17 | 60 | 5 | 2 | 40 | 7 | 0 |
| en-18 | 60 | 1 | 1 | 40 | 7 | 0 |
| total | 360 | 27 | 10 | 240 | 46 | **0** |

Five of the 17 passages the fix removes (before):
- en-13 "my barre chord buzzes on the b and high e, f shape" → Sweep Picking / qualities, "D minor's three shapes…" (the finding itself)
- en-13 "plink sound on every fret of the g string on my bass, even playing soft" → First Chords / light-and-shade, "Strumming that has loud and soft…"
- en-13 "i put my finger right on top of the fret and get a thud" → Metal Rhythm / the-chug, "Rest the side of the picking hand…"
- en-13 "top string doesnt ring in a C chord, sounds muted" → Metal Rhythm / chug-and-chord, "The same idea with holes in it…"
- en-14 "high frets fret out on bends no matter what i do" → Blues Pentatonics / slow-blues, "Rest where it rests…"

The 10 that still get a passage are the ones `isSymptomQuestion` itself leaves to the technique (its
`SYMPTOM_INTENT`: a technique's own weakness, palm muting, unplayed strings ringing): 5 hammer-on questions → Legato /
first-hammers; 5 palm-muting / open-strings-ringing questions → Metal Rhythm / the-chug or Classic Rock / riffs. Each
passage is about the technique the question names; not changed (the lookup's rule, and no tuning on these sets).
8 symptom-set questions are answered by the tuning sentence (unchanged). Technique questions losing a passage: none.

## Tests

`src/containers/coach/askAnswerers.test.ts`, "a symptom question never gets a Path passage": search alone still
finds a passage for the finding's sentence (so the guard is what stops it); for it and two other symptoms
`findSearch` is null, no engine answers, no card is written and the sentence goes on to the honest line; three
how-tos (barre chord, palm mute, play dead notes) are not refused; Spanish is not read. Without the guard the
"no engine answers" test fails (search answers).

## Review (`/tmp/coach-orch/s13/e2fc-review.md`, VERDICT: MERGE AFTER 1)

Fixed: 1 (MEDIUM, the measurement's assertion could not fail: it now asserts no refused question is answered by
search), 3 (LOW, the two extra sentences named as classifier-only). Left: 2 (the classifier refuses some how-tos
such as "how do i make my chords sound bigger"; 0 of 240 technique questions measured lost a passage), 4 (the search
eval counts passages the product now refuses; English only), 5 (no test drives `answerWithModel` directly).
Gates after the fixes: `coach-e2fc-measure3` 32/32, `coach-e2fc-tsc3` 0.

## Left

- Outside English a symptom question can still get a passage (the vocabulary is English).
- With a model ready in English the sentence now goes to `answerWithProse` (the plain statement, then Studio's prose
  through `proseOk`); that path is `askModelTurn.ts`, not this leg's.
