# e2fa: the numbers that contradict each other (e2e findings 2, 3, 4, 6)

Branch `coach-e2fa` from `coach` 44a04256. Brief: `plans/tasks/coach/NEXT-LEGS-s13.md`, last section.

## (2) three counts of extra notes on one result
- Picture: practice-day 07: "0 extra notes" big, "with 1 extra notes" in the note, "✓ 1 extra note" in the fact line; Japanese 10/14: big 4, note and fact 10.
- Cause: the big number printed the scorer's `extraNotes` check, a RATE per four bars over the window it judged (`score/pass.rs` EXTRAS_PER_BARS); the note and the fact line print the Take's count (`measures.extras`). The note's key had no plural form.
- Fix: one source, the Take's count. `shownValue()` in `src/session/coachWords.ts`, read by the result (`DecidingNumber`), the recap (`recapNumber`) and the ready line (`lastTakeLead`). The pass-mark chip says "Needs N or fewer in four bars" (it is per four bars, as the Today reason already said). Plural forms: `session.coach.passedExtras(_other…)`, new `session.metric.extrasCount(_other…)` for the word after the number. A stored rate is never shown as the "before" of a count.
- Test: `src/session/oneNumber.test.ts` "extra notes: one count…".

## (3) "10 bars in a row held" over bars "too few notes to judge"
- Picture: practice-day 07, bars 4 and 8 dashed under "10 BARS IN A ROW HELD".
- Cause: the scorer pools a window's notes, so bars with two notes due are judged inside the held stretch; the strip judged each bar alone and drew them "thin".
- Fix: `barStrip()` draws a thin bar inside the scorer's held stretch as held (one source: the held stretch). Outside it, still thin.
- Test: `oneNumber.test.ts` "the held stretch and the strip under it".

## (4) "It held until round 2 of 3" beside a slip in round 1
- Picture: practice-day 11, bar 3 crossed.
- Cause: `choosePlace()` took `fallsApart`'s bars from the engine's finding without looking at the strip.
- Fix: `fromRound` only when the strip shows no crossed bar before the finding's first bar; otherwise the strip's own place.
- Test: `src/coach/takeNote.test.ts` "FallsApart is not said when the strip shows a slip before that round".

## (6) evenness 79% / 77%; "100 → 79%" in green below the pass mark
- Picture: practice-day 13 (recap), 14 (Today), 15 (Progress).
- Cause: Progress read `measures.evenness` (the whole Take pooled, 0.77); the result, recap and Today read the scorer's check over the judged window (0.79). The recap's number was always in the pass colour; it also led with the grade's first met check where the result led with the deciding one.
- Fix: `evennessOf()` in `src/session/progress.ts` (the scorer's check, else the stored headline, else pooled for old rows) read by Progress; the recap leads with `decidingCheck` and its number carries `data-met` (CSS colours only that).
- Test: `oneNumber.test.ts` "evenness: one number…".

## Gates
see the final report / `/tmp/coach-orch/s13/e2fa-done`.
