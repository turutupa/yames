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

(filled in below once run)

## Tests

(filled in below)
