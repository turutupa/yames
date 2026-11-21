# c5a1b: "Make this my finisher" (the last tool)

## The tool, final (for the router's training and c3d2b)

- Name: `make_finisher`, kind `confirm`, audience `player`. Args: `jam` (query, optional, max 80): the jam as
  the player named it; left out, the jam on the Jam screen.
- `when(ctx)`: outside a Session and no Take (`outsideSession`), on screen `jam` or `today` only.
- Its line in the choice prompt: `make_finisher(jam?): End today's Session on a jam` (17 tokens by
  `estimateTokens`). The tools' section stood at 1095 of 1100, so even the bare signature (7) did not fit:
  `CHOICE_TOOLS_TOKENS` raised 1100 -> 1120 (prefix 1400 -> 1420); the cards' 300 untouched.
- App-only Undo: `undo_make_finisher { at: appId }` (never in the catalogue or the grammar).
- Command words: a new optional table group `finisher: { this: [...], named: ["make # my finisher", ...] }`, read
  as whole lines after the never-list and before the verbs (`router.ts` `finisherCall`).

## Where

| Part | Files |
|---|---|
| store | `src/session/finisherToday.ts` (new): settings key `coach.finisher` = `{ jamId, title, day }`. Not in `src/coach/store.ts` (see Decisions) |
| planner | `planner.ts`: `PlannerInput.finisher`, jam step `jamId`, reason `finisherJam`, `withChosen` never makes room from it |
| runner | `useSessionRun.ts` (today's finisher by `planClock`, only while its jam is in the library; the jam step plays that jam), `SessionView.tsx` (recap's next Session) |
| tool | `src/coach/tools/finisher.ts` (new), `registry.ts`, `host.ts` (3 members), `useCoachToolHost.ts` |
| Ask | `toolChips.ts` (Jam's chip), `askTools.ts` (`UNDO_AFTER_LATER`) |
| Jam | `containers/coach/finisherPress.ts`, `JamFinisher.tsx` (new), `ToolCoach.tsx`, `coach.css` |
| Today | `todayPlan.ts` (role "finisher" for the jam, short reason) |
| router | `commandTable.ts` (`finisher` group + validator), `router.ts` (`finisherCall`), `commands/*.json` |

## Decisions

- The key lives in its own light module beside `chosenToday.ts` (same shape of rules: day-bound, unreadable never
  written over, one queue, load before write), not in `src/coach/store.ts`: that store's machinery is the coach's
  cards and goal, and mso1 / inst1 add keys there tonight. The parity manifest gains `coach.finisher`.
- The Jam button's press is the press (no proposal in between); a typed command, the chip and the model get the
  proposal.

## Status

WIP: code in; tests, locales, scenes, gates to come.
