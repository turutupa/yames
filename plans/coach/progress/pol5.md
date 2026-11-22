# pol5: the reviews' open LOW notes a tester could meet (session 10)

Branch `coach-pol5` (from `coach` 5a0a7300).

| Item | State | Where | Test |
|---|---|---|---|
| 1. inst3 LOW-3: the same instrument picked in Settings kept the question's Undo live | done | `instrumentChoice.ts` pick count (`noteInstrumentPick`, `useInstrumentPickCount`, `InstrumentUndo.pick`, compared in `instrumentUndoGood`); MainWindow counts every press (`applyInstrument` when picked, `pickInstrumentInSettings`); `InstrumentAsk` re-renders on it | `instrumentChoice.test.ts` "Undo is refused once the same instrument is picked again elsewhere", "an applier that counts the question's own press keeps its Undo good"; `InstrumentAsk.test.tsx` "the Undo goes once the same instrument is picked again in Settings → Devices" |
| 1. inst3 LOW-1, LOW-2 | done in pol4 (row B) | - | "Acoustic, Undo, Bass, Undo" |
| 2. fin1b L-a: a hung store call held Today's starts | done | `finisherRemove.ts` `REMOVE_SETTLE_MAX_MS` (5 s): the hold is let go, nothing said, the late answer ignored | `useSessionRun.finisherRemove.test.tsx` "a write that does not answer lets Start go…" |
| 2. fin1b L-b | coach receipt done in pol4 (row E); tour preview left (review: "noted only"; holding it could leave the tour's step without its Session) | - | - |
| 3. pol4b finding 1: the 7 s expiry untested | done | test only | `useSessionRun.chosen.test.tsx` "a builder that never answers holds Start for CHOSEN_PENDING_MAX_MS at most…" |

Gates (DGX queue): tsc `coach-pol5-tsc1` 0; vitest 8 files `coach-pol5-vt1` 232 passed. First marker 30f9e1a5.

## After the first marker

| Item | State | Where | Test |
|---|---|---|---|
| Review of 30f9e1a5 (`/tmp/coach-orch/s10/pol5-review.md`), four LOW | done | 1: a late "saved" after the bound shows the receipt with Undo (only while it is this trip's, Today not left, nothing shown since; `forgetFinisherRemoval` now marks a let-go trip too); 2: shell test of the pick-count wiring; 3: the bound test asserts the plan has no finisher; 4: the bound's timer cleared in the reset | `shell.parity.test.tsx` "the question's Undo goes once Settings → Devices picks the same instrument"; `useSessionRun.finisherRemove.test.tsx` |
| 4a. "Rest it till Monday 4:49 AM" | left | the rest ends at a time (`parkedUntil`, last Take + 48 h; c4b4 review L11 asked for the time); a day alone needs the planner to round the rest to a day: a planner change, so left as the brief says | - |
| 4b. Paths at 1160: suggestion 34 px short | done | picture `/tmp/coach-pol5/shots/companion-paths-suggestion-1160-ember.png` showed it (card 820 px, grid ~853 px); `.path-suggestion { max-width: none }` in `coach.css` | `companion.spec.ts` `lastOnPaths`: both edges with the grid's, within 1 px |
| 5. pol3b2 F4 (hidden finisher Undo reappears) | done | `finisherToday.ts` `finisherPressHolds` retires a token the first time it does not stand | `finisherToday.test.ts` "a hidden Undo stays hidden…" |
| 5. pol3b2 F3 (benchmark said under the old id said again) | done | `store.ts` `milestoneSaid`: the legacy id counts when shown at or after this one's start | `store.test.ts` |
| 5. pol3b2 F2 (broken clock purges a fresh benchmark) | done (3 lines) | `saidMilestonesForDisk`: age by max(shown, `@start`) | `store.test.ts` "is bounded" |
| 5. pol3b2 F1 (cap evicts a fresh id) | left | the fix changes the cap's contract (two tests assert exactly 500 with fresh values); unreachable with a real curriculum | - |
| 5. pol3b L1 (count-in double-press blip) | done | `ipc.ts` `togglePlayback` / `armCountIn`: each Play's arm goes with its toggle when two counted-in presses merge; an arm followed by a Start (not a toggle) is kept | `ipc.hearGate.test.ts` two "L1 (pol5)" tests |
| 6. pg1 LOW 2 (`Jam loaded:`) | done | `model.ts` `choiceFactsFrom`: the library's name, `none` while the stage has unsaved edits; `evalRun.ts` taught the same (its world has no unsaved jam, so its render is unchanged) | `model.test.ts` "by the library's name…"; prefix and train tests unchanged and passing |
| 6. pg1 LOW 5 (`titleIndexes`) | done | keyed by list and by reader; `namedFacts`' readers hoisted | `choicePrompt.namedBy.test.ts` |
| 6. pg1 LOW 3 | not touched (as told) | - | - |

Gates: tsc `coach-pol5-tsc4` 0; vitest `coach-pol5-vt2` (7 files, 988), `coach-pol5-vt3` (9 files, 249), `coach-pol5-vt4` (4 files, 140); layout `companion reminder today-line paths-prereq` `coach-pol5-layout1` 96 passed.
