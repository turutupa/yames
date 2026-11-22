# pol4: what a tester would trip over (session 9)

Branch `coach-pol4` (from `coach-int3` 5a7068ab, plus `coach-fin1` merged at the start).

| Item | State | Where | Test |
|---|---|---|---|
| A. Ask's "make this my finisher" offer read "Go" | done | `AskToolTurn.tsx` VERBS `make_finisher` → `coachTools.verb.makeFinisher` (each locale's existing chip words, verbatim) | `askTools.test.tsx` "every player's confirm tool has its own verb" |
| B. inst3 LOW-1 titles, LOW-2 test, "Guitar or bass?" comments | done | `InstrumentAsk.test.tsx`; comments in `coach/store.ts`, `InstrumentStep.tsx` | "Acoustic, Undo, Bass, Undo" |
| C1. t2e L2: a due review dropped for the added exercises | done | `planner.ts` `chosenReviewsMoved`; Today's footnote `session.today.chosenReviewsMoved` | `planner.chosen.test.ts`; `TodayView.test.tsx` |
| C2. t2e L6: Start before the builder resolves | done | `ChosenTodayParts.tsx` reports `resolved` once the list is read (5 s cap); `useSessionRun.ts` `chosenResolved`, `chosenPending`, Start held; Today: Start and rows disabled, `session.today.chosenBuilding` | `useSessionRun.chosen.test.tsx`; `TodayView.test.tsx` |
| E. fin1b L-b: start_today said "starting" on a held start | done | `startToday` / `startTodayAt` return `"started" \| "held"`; host `startToday` may answer `"held"`; `practice.ts` refuses with the existing "That has changed since" line | `practice.test.ts` |
| D. brief 12: a proposal marks the Step row | done | `Proposal.target` (display only; `play_exercise`, `find_edge`); `proposalTarget.ts`; `PathsView` `data-target`; `session.css` | `proposalTarget.test.ts`, `practice.test.ts`, layout `ask-tools` "a Step page with a play proposal open" |
| D. A4 (a) plateau "Rest it till Monday 4:49 AM" | left | needs the owner's call or a planner change | - |
| D. A4 (b) Paths at 1160, suggestion 34 px short | left | needs a picture first and a layout run; not certain without it | - |
| E. fin1b L-a (settling expiry) | left | fin1's file; a "failed" said on expiry would be untrue if the slow write then lands | - |
| E. inst3 LOW-3 (same pick in Settings keeps Undo live) | left | a pick generation needs MainWindow's Settings path to publish it: outside `instrumentChoice.ts` and the applier | - |
| Brief item 3: pol3b L1 (count-in double-press blip) | left | the merge lives in `ipc.ts` `togglePlayback` (its gate and review) | - |

Strings: `chosenReviewsMoved*`, `chosenBuilding` in fifteen locales (sonnet translator + second reader per
language); `verb.makeFinisher` reuses each locale's `chip.makeFinisher`.
