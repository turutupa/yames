# c3d3bu: the selector's row for the router, its words, `ROUTER_LANGS` (session 11, dark)

Branch `coach-c3d3bu` from `coach` 5bf5ca00. Rust and `src/ipc.ts` are leg c3d3b's (`coach-c3d3b`);
this leg builds on its contract (`/tmp/coach-orch/s11/c3d3b-contract.md`).

## The row's states, on paper (before the code)

The row exists only when Rust says the router is offered. Every state below is the router's own row,
beside Off, Standard and Studio; the button at the foot names the choice and its state as it does
for a stock tier.

| # | State | When | The row shows | Presses |
|---|---|---|---|---|
| 0 | not offered | `ROUTER_OFFERED` false (every build today) | **no row**: the menu and Settings are today's, byte for byte | none |
| 1 | offered, not downloaded | no file | name, size (about 1.8 GB), "Not downloaded", what it is and its languages | Download (asks first on a metered link or little room, as a stock tier) |
| 2 | downloading | the router's download runs | progress in bytes, "checking the download" during the SHA-256 | Pause, Cancel |
| 2b | paused / failed / cancelled | as a stock tier's | "Paused at x of y" / the reason / "removed" | Resume / Try again / Download, Cancel when paused |
| 3 | downloaded | file present and whole, not chosen | "Downloaded, not loaded" | choose it |
| 4 | waiting | chosen, not loaded yet (gate closed, a Take, a Session) | "Loads when the app is idle, never during a Take" | none (Off or another row) |
| 5 | loading | `load_coach_model("router")` in flight | "Loading…" | none |
| 6 | warming up / held | resident, `routerCold` true (its warm-up owed, held by a Take or a Session, or running) | "Warming up. Ask uses it once this is done" | none |
| 7 | ready | resident, role router, not cold | "Loaded and ready" | none |
| 8 | unloading | Off or another pick while the router was resident (up to about 5 s: c3d3d's finding D) | "Unloading…" | none |
| 9 | failed | the load failed | "Couldn't load (reason). Choose it to try again" | Retry by choosing it |
| 10 | Remove | file on disk | Settings → Coach lists it with its size and Remove, if the contract gives a remove path | Remove |

Outside `ROUTER_LANGS` (decided below): the row is shown, says which languages it understands, and
cannot be chosen or downloaded; when it is the stored choice it stays chosen and says so.

## Decisions

- **Name: "Ask helper"** (working name was "Light"). Named by what it does, as Standard and Studio are
  named by what they are: "Light" reads as a smaller coach that also writes, which it does not; "Ask
  helper" says the one thing it does. A question for the owner. Entry: "Ask helper · Qwen3 1.7B · 1.8 GB".
- **Outside `ROUTER_LANGS`**: the row is shown (it exists; hiding it hides why), says "Understands
  requests in English, German, French, and Simplified Chinese only, not in the language this app is set
  to, so it is not offered here", and offers no press (no Download, not choosable). When it is already
  the stored choice it stays chosen and says "In the language this app is set to, Ask works from its own
  rules." Language names come from `Intl.DisplayNames` in the reader's language (zh-CN shown as
  Simplified Chinese).
- Every row also says "Only helps Ask understand what you type. It writes nothing: tips and notes stay
  rule-made."

## As built

- `src/coach/ask/routerModel.ts`: `ROUTER_LANGS = ["en", "de", "fr", "zh-CN"]` and its comment only.
- `CoachModelSelectorRouter.ts`: the row's state as a pure function (`routerRow` from Rust's facts and the
  loader's flags; `routerRowFromLoader` from c3d3b's `snapshot.router`), the languages; a feed used only as
  the test seam (shots, tests). The loader's row wins whenever there is one.
- `CoachModelSelector.tsx`: the router's row after Standard and Studio, the button names it when chosen,
  Off is a pick while the router is chosen (the stock choice then reads "off"). With `snapshot.router`
  null and no feed, nothing of it is drawn: `CoachModelSelector.today.test.tsx` holds snapshots written
  from 5bf5ca00 before any of this.
- Settings → Coach: the router's file with its own Remove (`removeCoachRouter`), only when offered and
  something of it is on disk.
- `askModelTurn.ts` `modelTurnWanted`: with the router chosen the stock choice reads "off", so without
  this the router would never be asked. Now it follows `routerLangOn`; `asksUseModel` still decides.
- Words in 15 locales (`coachModel.short/state.warming|unloading`, `coachModel.router.*`), each of the
  fourteen by a sonnet translator and a second sonnet reader.
- Scenes: `tests/layout/coach-router.spec.ts` (four sizes; not offered = today's; seven states; presses;
  es, zh-TW, ru).

## Progress

- Done to the gates; see the final report for job names.
