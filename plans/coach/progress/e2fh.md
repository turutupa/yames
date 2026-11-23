# e2fh: finding 28, the extra notes' big number (session 14, third wave)

Branch `coach-e2fh` from `coach` 8cb44b90. Rules: `/tmp/coach-orch/s14/wave3-rules.md`.

## (28) "4 extra notes in bars 1 to 4" over a big "10 extra notes" over "✗ pass mark: 2 or fewer in four bars"
- Pictures: `~/scratch/yames-e2e/reports-final/looks-languages/18-ember-it-result.png`, `14-ember-ja-result.png`.
- Cause: `coachWords.shownValue` printed the whole Take's count (`measures.extras`) for extra notes (e2fa,
  finding 2), while the verdict and its pass mark are the scorer's four-bar window's (`score/pass.rs`); e2fd
  then named the window's count in the words over it (`session.result.judgedExtras`). Two stretches, one unnamed
  big number beside a pass mark it was not judged against. The note's lead ("10 notes I wasn't expecting") was the
  whole Take's too, unnamed.
- Fix (display only; the grader untouched): `shownValue` gives the window's count (`windowExtras`) when the
  window is a stretch (`judgedBars`), else the Take's; `numberWindow` / `shownWindow` name the window for extra
  notes as for a rate. So:
  - result: "What held it back · Measured on bars 1 to 4" over "4 extra notes", "✗ 2 or fewer in four bars";
    the fact line "10 extra notes in the whole Take" (unchanged);
  - the note's lead on such a miss: "4 notes I wasn't expecting in bars 1 to 4. …" (`session.coach.below.extrasBars`);
  - a pass with extra notes and a named window: "…, with 1 extra note in the whole Take." (`session.coach.passedExtrasWhole`);
  - ready line: "Last Take: 4 extra notes on bars 1 to 4." (`session.note.ready.lastCountBars`);
  - recap: the window's count, `recapNumber.bars` set (the bars line is e2fg's `recapBarsLine`, untouched);
  - Ask: pass-mark card unchanged in output (it already printed the window's count); the changed card prints
    each Take's window count (the earlier one from its stored headline rate) and names both windows.
  - A window that is the whole Take: the Take's count everywhere, no "whole Take" label.
- `session.result.judgedExtras` is no longer read (left in the locale files).
- Not touched: `coach/context.ts` (frozen choice prefix) still prints the Take's count to the model's context.
- Tests: `src/session/oneTake.test.ts` "finding 28" (four Takes through every line) + updated older cases;
  `oneNumber.test.ts`, `takeNote.test.ts`, `cards.history.test.ts` (changed card). Seen failing on 8cb44b90:
  coach-e2fh-vtbase (8 failed: the new miss and pass walks, the changed card, the older cases this moves).
- Journeys: `extrasAgree` (headline = the window's count, the note's counts named in English) and
  `oneTakeAgrees` (extra notes no longer skipped) in `tests/e2e/journeys/flows.mjs`; j02 / j08 pass `measures.pass`.
  Not run here (the relay runs them).

## Gates
- coach-e2fh-tsc 0; coach-e2fh-vt1 (1 failed: takeNote's old extras lead, updated).
