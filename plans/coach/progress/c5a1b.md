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

- `make_finisher` is offered on Jam and Today only (Today: by name). A jam not in the library (a draft) is refused.
- A finisher at twenty minutes replaces the planner's own last block whatever it was (finisher over the band,
  review, edge, band), also after a break. The recap's next Session gets today's finisher too.
- The runner plays the stored jam by id; deleted mid-plan, it falls back to the library's first jam (as a plain
  jam block does).
- Command lines: whole lines only. The second reader flagged the bare "finish with this" forms in several languages
  as readable as "end the Session"; they only ever give a proposal (one press). Left; named.
- The parity regeneration also wrote 1833 lines into `src/test/parity/locale-keys.en.json` (every key added on
  `coach` since that file was last regenerated, not only mine).

## Tests

`src/session/finisherToday.test.ts` (store: day, unreadable, Undo exactness, load race, later press),
`src/session/planner.finisher.test.ts` (with / without, under twenty, chosen exercises around it),
`src/coach/tools/finisher.test.ts` (the table: allowed and refused contexts, Take, jam take, Session, deleted jam,
the store's no), `src/coach/ask/finisher.router.test.ts` (every table's lines), router.test / toolChips.test updated.
Scenes: `tests/layout/jam-finisher.spec.ts` (Jam button en 1440 / de 1024, receipt + Undo, Ask's proposal, Today at
20 en / de); scenario `today-finisher`.

## Gates (after `git merge coach` at 2f6eb7b2, docs only)

- tsc: pass (`coach-c5a1b-tsc2`; the last commits touch tests, one router line and a constant). Build: pass (`coach-c5a1b-build`).
- vitest (`coach-c5a1b-test`, copy `/tmp/coach-c5a1b/test.log`): 52241 passed, 10 skipped; only the known
  `TabStage.render.test.tsx` load failure.
- Layout, `--workers=4` (`coach-c5a1b-layout`): jam-finisher, planner, today-line, jam, jam-coach, ask-tools,
  ask-typed, short-window, phone-learning, tool-coach: 476 passed, 2 skipped, 0 failed.
- Not run: the Rust precheck of the regenerated `choice-grammar.gbnf` (`npm run test:rust -- precheck`): owed;
  smooth.spec (nothing of this leg runs during a Take or per beat).
- Pictures: `/tmp/coach-c5a1b/shots/ember-jam-finisher-*.png`, `ember-today-finisher-{en,de}.png`,
  `ember-ask-finisher-proposal.png`.
