# e2fd: the numbers again (e2e re-run findings 19, 4, 20)

Branch `coach-e2fd` from `coach` 5c3b9fb7. Brief: `plans/tasks/coach/NEXT-LEGS-s14.md`, "The second wave", e2fd.

## What the grader's verdict is computed from (before choosing the fix for 19)
`score/pass.rs` `evaluate_from`: every window of W = max(overBars) finished bars is checked against every
assessed pass mark. A Take passes when at least one window holds every mark; `heldBars` / `heldFromBar`
are the longest run of consecutive held windows. The `checks` it reports (and `grade.ts` `fromScorer`
copies into `grade.checks`, `met` = `held`) are ONE window's: on a pass the first window of that run
(`windowFromBar`), on a miss the window that met the most marks. The fact line counts the whole Take
(`measures.heard / expected / extras`). Not changed: no threshold, no window rule.

## (19) "100% of the notes heard · PASSED · NEEDS 95%" over "✓ 30 of 36 notes heard · ✓ 6 extra notes"
- Picture: reports-after/practice-day/01-yesterday-placement.png (placement Take, bars 1-2 slipped, held 3-10).
- Cause: the big number is the window's rate (bars 3 to 6: every note), the fact line the whole Take's
  count, and the fact line's ticks were the window's `met`, so a whole-Take 83% and 2.4 extras per four
  bars were ticked against 95% and 2.
- Fix (display only): `coachWords.judgedBars` / `shownWindow`: when the big number is a rate measured on
  fewer bars than the Take, the words over it name them ("Passed · Needs 95% · Measured on bars 3 to 6",
  `session.result.judgedBars`, `SessionView.decidedKick`) and the heard fact says "30 of 36 notes heard in
  the whole Take" (`session.note.fact.heardWhole`). `factLine` ticks a fact by its own whole-Take figure
  against its mark (`wholeTakeValue`: heard/due; extras per four bars as the scorer's unit); a check the
  verdict failed on stays a cross; a whole-Take figure under its mark on a pass carries no mark.
  Extra notes as the big number are already the Take's own count (e2fa): no window named.
- Tests: `src/session/oneTake.test.ts` (the placement Take's stored facts through the kicker, the big
  number and the fact line; the Exercise's ordinary result; a miss; a whole-Take window).
  Journeys: `oneTakeAgrees` in `tests/e2e/journeys/flows.mjs`, run on the placement result in j02
  (with `checkNumbers`, findings 2 and 3, now also on that screen). Not run here (the relay runs them).

## (4) "Bar 1 of the tune slipped on 1 of 3 rounds" beside tune bar 3 crossed on both its rounds
- Picture: reports-after/practice-day/11-sloppy-take-result.png.
- Cause: `takeNote.choosePlace` ranked the engine's finding's bars, then the bar that slipped last Take,
  before the strip's count. Tune bar 1 had slipped in Take 2, so it was named, and the loop offer (which
  takes the note's bars, `runner.loopOffer` -> `loopBars`) looped it. The loop offer's own rule is
  unchanged: it follows the note.
- Fix: rank by the strip's count of slipped rounds first; finding and last Take only break ties. The
  sentence, the strip's spot, the hear-back chip and the loop chip all read that one choice.
- Test: `takeNote.test.ts` "the sentence, the strip's spot and the loop name the bar that slipped on the most rounds".

## (20) "LAST TIME 100 → 81% even" on the result, "99 → 81%" on the recap
- Cause: not a rounding (every surface rounds `Math.round(v*100)` on the same stored value: result,
  recap, Today's line, Progress' `evennessOf`, Ask). Two pairs: the result's "last time" is the Take before
  (Take 2, its window 0.996 -> 100), the recap's "before" the number from before this Session
  (`graded[0].previousValue`: the placement, 0.994 -> 99). Only one of the two was named.
- Fix: the recap names its before, "Before this Session" (`session.recap.beforeSession`), a small line
  above the pair (CSS `.session-recap-before`).
- Test: `oneTake.test.ts` "finding 20": 0.994 / 0.996 / 0.805 / 0.815 through every caller; the two pairs.

## Strings
3 new keys in 15 locales (two sonnet translators, one sonnet read-back; de corrected to "Gemessen in Takt").

## Gates
- first round: coach-e2fd-tsc, coach-e2fd-vitest (12 files, 201 tests incl. i18n, parity, itTakeGender),
  coach-e2fd-build, coach-e2fd-layout (session, result-number, session-contrast, coach-session: 214 passed,
  52 skipped). The placement result is the Session's result screen: no separate spec.

## Review (`/tmp/coach-orch/s14/e2fd-review.md`, MERGE AFTER 1, 2, 5)
- 1 MEDIUM fixed: a fact line carries a tick only when its whole-Take figure meets the mark and the check
  held, a cross only when both miss; where window and whole Take disagree, no mark. A miss led by extra
  notes names its bars with their own count: "What held it back · 3 of them in bars 5 to 8" over "4 extra
  notes" (`session.result.judgedExtras`, `windowExtras`).
- 2 MEDIUM fixed: the extras fact says "in the whole Take" when the window is named (`session.note.fact.extrasWhole`, plural forms).
- 5 MEDIUM: the build and the layout specs had run (first round above); re-run after the fixes:
  coach-e2fd-tsc2, coach-e2fd-vitest3 (12 files, 204 tests), coach-e2fd-build2, coach-e2fd-layout2
  (214 passed, 52 skipped): all green. (coach-e2fd-vitest2 failed on one old fixture expecting a cross
  the review's rule removes; the test was updated, with a case that keeps the cross.)
- 3, 4 MEDIUM left (follow-ups): the right-notes fact (window % over a whole-Take base) and Ask's
  pass-mark-distance card (`cards.ts`, possibly frozen card lines) carry the same two-stretch problem.
  For the orchestrator.
- 6 LOW noted: the 0.994/0.996 quoted in the relay's report are pooled figures; the diagnosis (two pairs)
  stands; the relay should read the stored `headlineValue`s on the next run.
- 7 LOW fixed: "Before this Session" only when no earlier step of the Session graded the Exercise.
- 8 LOW noted: with the count first, sameSpot / the repeat table / "once more here" follow the most-slipped
  bar, so a bar outnumbered once resets the repeat count. Consistent with the owner's "same count".
- 9 LOW fixed: the e2e helper reads the whole number block, and checks the extras fact's naming.
- 10 LOW fixed: `takesAt` spacing restored in 7 locales; fr "Relevé sur les mesures".
