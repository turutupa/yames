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

## Gates (DGX queue)

- tsc `coach-fin1-tsc1`: pass (after the merge `coach-fin1-tsc0`: pass).
- vitest `coach-fin1-v1` (finisherToday, TodayView.finisher, TodayView): 39 passed. `coach-fin1-v2` (planner.finisher,
  tools/finisher, JamFinisher, choicePrompt, model "byte-identical"; untouched): 121 passed. `coach-fin1-v3` (i18n,
  i18n.locales, parity localeKeys / passMarkWord / surface, and the three above) after the locales: 310 passed.
- Layout `coach-fin1-lay2` (jam-finisher, today-line, planner, `--lock coach-layout`): 72 passed. Pictures in
  `/tmp/coach-fin1/shots/ember-today-finisher-{remove,removed,undone}-{en,de}-{1440,phone}.png` and
  `ember-today-finisher-short-undone-{en,de}.png`.

## Locales

Two sonnet translators, each set second-read. es/fr/it receipts rephrased so no participle agrees with the jam's
name. Each locale reuses its own "take off today" verb (`session.myExercises.takeOffToday`).

## The review's fixes (fin1b, `/tmp/coach-orch/s9/fin1-review.md`)

- **M1**: while a Remove (or its Undo) is with the store, no Session starts from Today: Today's Start and the rows'
  Start are `disabled`, and `useSessionRun`'s `startToday` / `startTodayAt` return early on
  `finisherRemovalSettling()` (the only hunk in the runner). Every start from Today goes through those two: Today's
  buttons, the coach's `start_today` (`useCoachToolHost.startToday`), the Play shortcut (`useActionDispatcher`,
  through `MainWindow`). `pressRemoveFinisher` takes a `held()` read at the press (the run's phase as last drawn,
  as the host's `sessionActive`); a Session open or starting refuses it. Test: `useSessionRun.finisherRemove.test.tsx`.
- **L1**: the record carries the press's day; `removalShown` and the Undo hold on that day only. TodayView's unmount
  drops the record (`forgetFinisherRemoval`); a trip still with the store goes on, its answer is not shown.
- **L2**: Undo on another day: refused, nothing written, the receipt goes. A deleted jam: deleting happens off Today,
  and leaving Today now drops the receipt, so its Undo cannot be pressed after a deletion. No new string.
- **L4**: when the pressed button goes, focus moves to the receipt's Undo (only if focus was on it or lost).
- Open: a coach `start_today` committed inside the one-round-trip window is held, but the coach's receipt still says
  it started (the host answers "done"). Not reachable by hand (two presses inside one store write).
- Gates: tsc `coach-fin1b-tsc` pass; vitest `coach-fin1b-v3` (finisherToday, TodayView.finisher, TodayView, all ten
  `useSessionRun*.test.tsx`, useActionDispatcher.session, useCoachToolHost) 122 passed; layout `coach-fin1b-lay`
  (jam-finisher, today-line, `--lock coach-layout`) 36 passed.

## Open

- The Remove cell is wider than Swap's (words, up to 88 px), so the finisher row's minutes sit left of the other
  rows' minutes. A deliberate trade (no icon that could read as deleting).
