# c3d3g-ui: the fixes the independent read of c3d3bu asks for (session 11, dark)

Branch `coach-c3d3bu` from b4b14997 (worktree `~/yames-coach-c3d3bu`). Work list:
`/tmp/coach-orch/s11/c3d3bu-review.md`. Nothing switched on: `ROUTER_OFFERED` false, `ROUTER_LANGS` still
`["en", "de", "fr", "zh-CN"]`; with the router not offered the selector, Settings and Ask are today's.
Not touched: `src/ipc.ts`, `coachLoader.ts`, `useCoachDownload.ts`, `useCoachModel.ts`, `useVoicePrompt.ts`, the
parity manifest, `src-tauri/`, `routerModel.ts`, the frozen choice prompt.

## Findings, as fixed

| Finding | Fix | Test |
|---|---|---|
| H1 | `askModelTurn.ts`: with the router chosen the turn reads `snap.router.state` (ready asks; waiting / loading / warming say the stock "getting ready" line; anything else is no model turn: `modelTurnWanted` false, so the search step and `sendAsk` run as with Off). A stock choice is the same code path as before. | `askModelTurn.router.test.ts`: every router state x en, de, zh-CN, es, zh-TW through `answerTyped`, plus `modelTurnWanted`; existing `askModelTurn`, `askModelPanel`, `askTyped` tests pass unchanged |
| M2 | Settings' router Remove disabled while loading, warming, unloading; a ref drops a second press in the same tick | `CoachSettingsSection.router.test.tsx` |
| M3 | `coachStatus.ts`: `statusRouterActive`, `tiersRouter` for `modelRole: "router"`; `withRouterState` names the helper while it loads | `coachStatus.test.ts`, `CoachSettingsSection.router.test.tsx` |
| L4 | button "Ask helper, not used in this language", mark as Off, when chosen outside `ROUTER_LANGS` | `CoachModelSelector.router.test.tsx`; layout "chosen in es" at 4 widths |
| L5 | focus goes to `[data-tier="router"]` after the menu renders | `CoachModelSelector.router.test.tsx` (a paused stock download's Resume + Cancel before it) |
| L6 | router chosen: only its own download spins the mark | `CoachModelSelector.router.test.tsx` |
| L7 | `coachModel.router.removeFailed`, its own line | `CoachSettingsSection.router.test.tsx` |
| L8 | scenes loading, waiting, checking, noRoom, notOnThisDevice, paused, chosen-in-es, at four widths | `tests/layout/coach-router.spec.ts` |
| L9 | "Only helps Ask pick the right answer for what you type. It writes nothing: tips and notes stay rule-made." / "Works with requests in {{langs}}." (and the two not-here lines) | selector vitest, layout spec |

## English strings as they now read

- `coachModel.router.what`: Only helps Ask pick the right answer for what you type. It writes nothing: tips and notes stay rule-made.
- `coachModel.router.langs`: Works with requests in {{langs}}.
- `coachModel.router.langsNotHere`: Works with requests in {{langs}} only, not in the language this app is set to, so it is not offered here.
- `coachModel.router.langsNotHereChosen`: Works with requests in {{langs}} only. In the language this app is set to, Ask works from its own rules.
- `coachModel.router.removeFailed`: Couldn't remove the Ask helper.
- `coachModel.short.notUsedHere`: not used in this language
- `settings.coach.statusRouterActive`: Ask helper loaded — {{model}} on {{backend}}
- `settings.coach.statusRouterLoading`: Loading the Ask helper — tips, notes and reports stay rule-made
- `settings.coach.tiersRouter`: It only helps Ask pick an answer · Tips, notes and reports: rule-made

Fourteen locales by four sonnet translators (de fr es it / nl pl pt-BR ru / ja ko zh-CN zh-TW / tr vi), each
read by a second sonnet reader: all OK, no edits.

## Footer with the router chosen (review D; not changed)

`AskPanel`'s footer reads the loader's stock `state`, which is "off" while the router is chosen, so it reads
`help.ui.footer.local`: "Answers from your Takes and Paths. Nothing you type leaves this computer." True (the router
runs on this computer and writes nothing), but it does not name the helper. Not changed here.

## Open

- L4's other half: with the router chosen in a language outside `ROUTER_LANGS` the loader still loads 1.8 GB
  that nothing uses (the memory line counts it). Whether to skip that load is the loader's (c3d3b), not this leg's.
- `src/test/parity/surface.test.ts` fails on this branch until c3d3b's manifest fix is merged (known).

## Gates

- tsc: `coach-c3d3g-tsc2` pass (tsc1 pass before the scenes).
- vitest: `coach-c3d3g-vt2` pass, 71 files / 1192 tests (main-window/, settings/, askModelTurn x2, askModelPanel,
  askTyped, routerModel, i18n, i18n.coverage, i18n.locales, parity/localeKeys). `coach-c3d3g-h1` pass (H1 alone,
  125 tests). `coach-c3d3g-vt1` failed on one assertion of the old "Understands" line, fixed before vt2.
- layout: `coach-c3d3g-layout1` pass, 82 tests (coach-router, coach-model, settings, ask).
- build: `coach-c3d3g-build1` pass.
