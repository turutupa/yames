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

## Progress

- States written (this file). Next: the English strings, then the contract.
