# fin1: "Remove from today" for today's finisher on Today (the relay's answer 3, 2026-11-21)

Branch `coach-fin1` from `coach-pol3b` (2ec63c0f), `coach` merged in first (clean).

## What it does

- Today's finisher's row (the jam made the last part by "Make this my finisher") gets a button of its own beside
  the row, in Swap's cell: **"Remove from today"** (words, no icon: a cross or a bin would read as deleting the
  jam; the words stay on a phone, where Swap is its icon alone). One press clears the `coach.finisher` key at once;
  the plan is the planner's own again (the runner reads the key and rebuilds).
- Receipt under the plan: "Removed {jam} from today's Session. The jam itself is kept." with **Undo** for 10 s
  (`REMOVE_UNDO_MS` = `askTools.UNDO_MS`, a test holds them equal). Undo writes back the exact record (same jam,
  title, day), then says "Today's finisher is back as it was." (the finisher's own Undo line).
- Under twenty minutes (or no band slot), the finisher is stored but has no place in the plan: Remove is in the
  footnote that says so (`today-finisher-left-out`), as a quiet link after the sentence (item 5's decision).

## Store rules (`src/session/finisherToday.ts`, `clearFinisherToday`)

- Same queue, load before write, never over an unreadable key ("unreadable", nothing written).
- Writes null only while the key holds that jam for the day the plan's clock says (`actions.todayNow()`);
  otherwise "unchanged", nothing written, nothing to undo.
- Undo through the existing `undoFinisherPress(token)`: only while the key is still null AND no write came after
  the Remove (a write counter, `gen`): a later press that leaves the key null again (press, then its Undo) still
  retires it. Make-presses keep their old rule (`same(stored, wrote)`), untouched.
- Ask's and Jam's "made your finisher" Undo: retired by the Remove (the key no longer holds what they wrote;
  pol3b's `finisherPressHolds`). Jam's row shows its button (no finisher today).

## Not a tool

App button only: nothing in the registry, catalogue, grammar, command tables or `choicePrompt.ts`.

## Held

- Only while the run is idle (`session.run.phase === "idle"`, what `sessionActive()` reads): no button, no receipt
  during a Session or its recap. Today is not on screen during a Take.

## Files

`src/session/finisherToday.ts`, `src/containers/session/finisherRemove.ts` (new: the press's record),
`src/containers/session/TodayView.tsx`, `src/styles/session.css`, `src/locales/*/session.json` (3 keys),
`src/shots/scenarios.ts` (`phone-today-finisher`), tests: `finisherToday.test.ts`,
`TodayView.finisher.test.tsx` (new), `tests/layout/jam-finisher.spec.ts`.

## Gates

(in progress)
