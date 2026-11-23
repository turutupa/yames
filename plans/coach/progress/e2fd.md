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

## Second review (`/tmp/coach-orch/s14/e2fd-review2.md`, MERGE AFTER 1), round 2 (`coach` merged in first: b246cecc)
- 1 MEDIUM fixed (8dc104a2): with a window named, the right-notes fact prints the whole Take's share
  (right / (right+wrong+octave), pass.rs's formula on every finished bar) over its base, "in the whole
  Take" (`session.note.fact.rightNotesWhole`), marked by `ownMark` (`wholeTakeValue("noteIdentity")`).
  Ask's right-notes line reads the same fact.
- 2 MEDIUM fixed (56b4d0c0), `coachWords.numberWindow` (a rate's window when it is a stretch; extra notes
  print the Take's count, so none):
  - ready line: "Last Take: 94% of the notes heard on bars 1 to 4." (`session.note.ready.lastValueBars`);
  - recap: a line under its number, "Measured on bars 3 to 6" (reuses `session.result.judgedBars`,
    `.session-recap-bars`);
  - Ask pass-mark card: first line "Take 2 was judged on its bars 3 to 6, and the numbers here are from
    those bars."; extra notes are that stretch's count, named ("Extra notes: 0 in bars 3 to 6 of Take 2,
    within the pass mark of 2 or fewer in 4 bars."): the false "6 … within the pass mark" is gone;
  - Ask changed card: "Take N's number was measured on its bars X to Y." (and the earlier Take's, from its
    stored `measures.pass`). Bodies only: no `short` line, no choice-prefix input changed.
  Note: most Takes are longer than the scorer's window, so these lines appear on ordinary Takes too.
- 4 LOW fixed: "Before this Session" hides only when an EARLIER step passed or missed on the Exercise
  (`gradedBeforeInSession`); test in oneTake.test.ts.
- 3 LOW fixed: a notes-heard miss on a named stretch leads "I heard 94% of the notes in bars 1 to 4, and
  timing can't pass without them." (`session.coach.below.heardBars`).
- 8 LOW fixed: `judgedExtras` = "3 extra notes in bars 5 to 8".
- 6 LOW: the fixture's `perBar` agrees with its counts (tested); the old misleading title renamed.
  LEFT: a test that renders the result screen itself (no render harness for SessionView's result exists
  in vitest; the layout spec `result-number` renders it). 5, 7 LOW left as the review left them.
- it: "Ultimo take" in the ready lines (Take masculine).
- Strings: 8 new keys + 1 changed, 15 locales (4 sonnet translators, 1 sonnet read-back, pl fixed).

## Third read (`/tmp/coach-orch/s14/e2fd-review3.md`, MERGE AFTER M1, M2, M3): all three fixed (e9ff2fe3)
- M1: the right-notes fact is the whole Take's whenever the window is a stretch (`judgedBars`), named or not.
- M2: `evennessHold` names the window's last `overBars` bars (`checkBars`), as pass.rs reads it.
- M3: a right-notes miss on a stretch leads with it (`session.coach.below.notesBars`, 15 locales).
- LOW left: L1 the recap's "before" number's own bars are not named (the bars line sits under the pair);
  L2 older stored rows have no window, so the changed card names only this Take's bars; Ask's pass-mark
  preface says "the numbers here are from those bars" also over an evennessHold line (its last bars).
- Gates on the final code: coach-e2fd2-tsc3 0; coach-e2fd2-vt3 (src/coach, src/session, src/containers/coach,
  src/containers/session, src/test, src/i18n.test.ts, songs/review: 45838 passed, 2 failed = the two older
  expectations M1/M3 move, updated in 23785db6) + coach-e2fd2-vt4 (those files + oneTake) 0;
  coach-e2fd2-build2 0; coach-e2fd2-layout2 (session, result-number, session-contrast, coach-session,
  ask-cards): 219 passed, 1 failed: session.spec "progress and the recap count no days in a row at
  narrow" (Progress' stat row), which fails on `coach` untouched too (orchestrator's coach-s14-g1-layout).
