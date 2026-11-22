# pol5: the reviews' open LOW notes a tester could meet (session 10)

Branch `coach-pol5` (from `coach` 5a0a7300).

| Item | State | Where | Test |
|---|---|---|---|
| 1. inst3 LOW-3: the same instrument picked in Settings kept the question's Undo live | done | `instrumentChoice.ts` pick count (`noteInstrumentPick`, `useInstrumentPickCount`, `InstrumentUndo.pick`, compared in `instrumentUndoGood`); MainWindow counts every press (`applyInstrument` when picked, `pickInstrumentInSettings`); `InstrumentAsk` re-renders on it | `instrumentChoice.test.ts` "Undo is refused once the same instrument is picked again elsewhere", "an applier that counts the question's own press keeps its Undo good"; `InstrumentAsk.test.tsx` "the Undo goes once the same instrument is picked again in Settings → Devices" |
| 1. inst3 LOW-1, LOW-2 | done in pol4 (row B) | - | "Acoustic, Undo, Bass, Undo" |
| 2. fin1b L-a: a hung store call held Today's starts | done | `finisherRemove.ts` `REMOVE_SETTLE_MAX_MS` (5 s): the hold is let go, nothing said, the late answer ignored | `useSessionRun.finisherRemove.test.tsx` "a write that does not answer lets Start go…" |
| 2. fin1b L-b | coach receipt done in pol4 (row E); tour preview left (review: "noted only"; holding it could leave the tour's step without its Session) | - | - |
| 3. pol4b finding 1: the 7 s expiry untested | done | test only | `useSessionRun.chosen.test.tsx` "a builder that never answers holds Start for CHOSEN_PENDING_MAX_MS at most…" |

Gates (DGX queue): tsc `coach-pol5-tsc1` 0; vitest 8 files `coach-pol5-vt1` 232 passed.
