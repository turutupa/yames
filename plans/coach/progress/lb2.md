# lb2: each week's look-back is shown once

Branch `coach-lb2` (from `coach`). Logs `/tmp/coach-lb2/`, jobs `coach-lb2-*`.
Source: OWNER-UPDATES 2026-11-21 ~15:45 (relay): "The weekly look-back's lines: yes, 'said once'
covers them too. Store them per week, so each week's look-back is shown once." It overrules c4b2's
"seen / the budget are per app run (memory only)" for the look-back alone; the plateau question
keeps the memory-only rule. Built the way mso1 built the milestones, with its review's findings
(`/tmp/coach-orch/mso1-review.md`) taken into the design.

## Decisions (the brief's questions)

- **What identifies a week**: its first day in the player's local calendar, `YYYY-MM-DD`
  (`lookBackSaidId`, `weekly.ts`), read from the `start` that `lookBack` already computed
  (`weekTotals`' last whole week, the region's first weekday). No second week rule. Calendar fields,
  not ms: the same week keeps its id across a clock change or a zone move.
- **The region's first weekday changes** (Monday to Sunday, `navigator.language`): the "same" week
  starts a day earlier and has another id. `lookBackSaid` counts a week as said when a stored week's
  first day is at most three days from its own (they share most of their days). Two whole weeks
  under one first weekday are a multiple of seven days apart; under a changed first weekday the
  next week is four days or more away (Monday 2026-11-09 shown: the Sunday-first next week
  2026-11-15 and the Saturday-first 2026-11-14 are still shown), so no real week is swallowed. The
  first version ("less than seven days") swallowed that next week: review H1, fixed.
- **Shown = the card really put on screen**: `CompanionCard`'s effect, under the condition of the
  look-back's own render branch (granted, not hidden, the long view answered, `weekReady`). Not
  while it waits for the long view, not when only granted (the dot alone), not in a Session.
- **While the app stays open**: the card stays for that run (the watch keeps the granted key,
  `keep`, as mso1 does for milestones), across leaving Progress and coming back. On the next launch
  the week is not offered: no card, no dot (the dot follows the card). The slot may go to a
  plateau question instead (the budget's order is unchanged).
- **Does a player lose the look-back by opening Progress for a second?** Yes, by the default the
  brief gives: once on screen it is said. Ask has no card that answers "how was my week" today
  (grep of `ask/`, `tools/`, `intents.ts`: none); not built, named in the report.
- **Bounded**: a week whose first day is over 28 days back is dropped at the next write (a
  look-back is offered only for the week before this one, so 14 days is the most it can need; the
  margin covers a clock or a zone moved). Past 60 weeks the oldest dated go. An id that is not a
  week's date (a later build's) is never dropped and never counted (mso1 review L3/L4).
- **Store not loaded or unreadable**: no look-back offered (`companionFor` needs
  `coachKeyStates().lookBacks === "read"`), and `saveLookBackSaid` refuses (`"notRead"`), so nothing
  is written over a list nobody read. An entry whose value this build cannot read counts as said
  and goes back to disk as it was.
- **A Take later marked not fair**: the id is the week, not the card's numbers: a week whose
  numbers change does not come back. A week that falls under three Sessions has no look-back at all.
- **Hide**: unchanged: it still writes `coach.cards` (seven days quiet, until asked after two); the
  week's record was made when the card rendered, before the press.
- **Re-read before the save** sees this process's store (mso1 review L1): a second instance's entry
  or a hand edit made while the app runs is not seen; said so in the doc comment, no test claims it.
- **Upgrade**: the list starts empty, so a week already shown by the memory-only build is shown
  once more after the update if it is still last week, then never.
- No new string.
- **The run's card is kept by the week's calendar id** (`weeklyKey` = `weekly@YYYY-MM-DD`; review
  L2, fixed): a time-zone change mid-run gives the same week a new start in ms and no longer takes
  the card on screen away.

## Known limits

- **An unreadable `coach.lookBacks`** (not a map: a hand edit, corruption, a later build writing
  another shape) suppresses every look-back for good: nothing clears the key's unread state, and
  only removing the key (or `settings.json`) brings look-backs back. The safer failure under "shown
  once", and the same as `coach.milestones` (review L1, kept as is).
- A failed save leaves the week said in memory and shows it once more next launch; "on screen" is
  rendered on Progress (one frame, or a minimised window on Progress, records it); the upgrade from
  the memory-only build shows last week once more (review L3, accepted).

## What was built

- `src/coach/store.ts`: key `coach.lookBacks` (map week id → when shown), `SaidLookBacks`,
  `readSaidLookBacks`, `lookBackSaid`, `saidLookBacksForDisk`, `saveLookBackSaid`,
  `SAID_WEEKS_KEEP_DAYS`, `SAID_WEEKS_MAX`; load / key state / reset hunks.
- `src/coach/weekly.ts`: `lookBackSaidId`.
- `src/coach/companion.ts`: the filter in `companionFor`, `keep` for the weekly card too.
- `src/containers/coach/CompanionCard.tsx`: the record effect.
- `src/test/parity/manifest.json`: regenerated.
- Tests: `store.test.ts` (block "coach.lookBacks (leg lb2)"), `CompanionCard.test.tsx` (block
  "each week's look-back is shown once (lb2)", and the look-back tests' expected saves now hold the
  week's record).

## Gates

On 4621bfad, RTX (`gates-rtx.sh --summary 4621bfad`): tsc PASS; vitest PASS (52,346 passed,
10 skipped; full suite); build PASS; layout `companion short-window` PASS (108 passed). DGX while
working: tsc pass (`coach-lb2-tsc`), the leg's files 134/134 (`coach-lb2-vt2`; `coach-lb2-vt` was
the run before the test fixes), parity manifest regenerated (`coach-lb2-parity`).

Test note: `CompanionCard.test.tsx` now pins the region to `en-GB` (Monday) in `beforeEach`. The
watch there was always given Monday while the card recomputes its week with `playerWeekStart`
(happy-dom's `en-US`: Sunday); in the app both read `playerWeekStart`, so they agree.
