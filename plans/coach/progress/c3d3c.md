# c3d3c: the router's loading code, the fourth read's findings 1-6

Branch `coach-c3d3c` (from `coach` at 2d53dd9c). Stays on its branch: not in
the 07:00 build. Work list: `/tmp/coach-orch/s9/c3d3ad-review.md`.

## What changed (all router-only; `ROUTER_OFFERED` stays false)

| # | Finding | Fix (src-tauri/src/coach.rs unless named) |
|---|---|---|
| 1 | MEDIUM: Off does not stop an owed warm-up | `unload_model`: when `warming` is set, `warm::cancel()` then `wait_for_warm_up(WARM_LET_GO = 5 s)` before the drop that joins the worker. `WarmingGuard` now owns the warm-up's worker handle and drops it before clearing `warming`. `warm_if_owed` re-checks, after its CAS, that its worker is still the engine's (`still_resident`): an unload takes the worker under that lock and then reads `warming`, so one always sees the other. `load_model_as`: a load that stopped a warm-up and finds no worker resident waits the same way before `spawn`. |
| 2 | LOW: hold page numbers | `warm::hold_at`: `HoldPages` (current page, its newest seq, a ring of the last 8 retired pages) under `RUNNING`'s lock; a retired page's message is dropped. Replaces `HOLD_SEQ` / `HOLD_PAGE`. |
| 3 | LOW: stale WorkerGone | `warm_if_owed` clears residency only if the dead worker is still the engine's. |
| 4 | LOW: `end()` clears any flag | `warm::end(&flag)` empties the slot only if the flag is its own; `run` ends through a drop guard (`Ending`), a panic included. |
| 5 | LOW: a load cancels its own warm-up | `warm::cancel_since(since)`: returns the epoch past its own bump when no one else cancelled since `since`, else `since`. |
| 6 | cosmetic | `src/ipc.ts`: `setCoachHold`'s doc back on the function. Comments only. |

Which thread waits: `wait_for_warm_up` runs only inside `unload_model` /
`load_model_as`, which run on the tokio blocking pool (`spawn_blocking` in
`commands.rs`), a test's thread, or the probe's own thread. Never the audio
thread, never the webview's UI thread. It holds no lock while it waits;
5 ms sleeps against a deadline.

Stock: `warming` is never set without a router, so a stock unload pays one
atomic load, a stock load the same atomic load it paid before; generate
untouched.

## Tests
- `a_late_end_and_a_loads_own_cancel_stop_nothing_else` (findings 4, 5).
- page retirement added to `the_warm_up_is_stopped_by_a_cancel_after_its_load_began` (finding 2).
- with `YAMES_TEST_ROUTER_GGUF`: `off_during_an_owed_warm_up_lets_go_of_the_router` (finding 1, three rounds, then a load straight after), `an_owed_warm_up_on_a_dead_router_reports_it` (finding 3, the reachable half).

## Gates (DGX queue, at aeff9ae0)
- `cargo test --features coach-llm --lib coach::` with `YAMES_TEST_ROUTER_GGUF` (b1-06b-full q8_0): 64 passed, 0 failed (job `coach-c3d3c-rustllm2`; the first job failed to compile on a test's path, fixed in aeff9ae0). Off during the warm-up caught it in all three rounds; Off took 217 / 266 / 246 ms including the join.
- `npm run test:rust`: 1,289 passed, 0 failed, 4 ignored (`coach-c3d3c-rustlib`). No warning in `coach.rs` in either build.
- `tsc --noEmit`: clean (`coach-c3d3c-tsc`). `coachLoader.test.ts` + `parity/surface.test.ts`: 283 passed (`coach-c3d3c-vitest`).

## Owed (not this leg)
- The click-jitter probe with the router loading while the click runs, before c3d3b, on a quiet machine
  (`plans/coach/progress/c3d3a.md` "The probe with the router loaded"):
  `cargo build --release --manifest-path src-tauri/Cargo.toml --features coach-llm --bin click-jitter-probe`,
  then `$CARGO_TARGET_DIR/release/click-jitter-probe --gguf ~/scratch/yames-c3d/runs/b1-06b-full/gguf/final-q8_0.gguf --router --llm-load`
  (and `--no-llm` as the baseline); on the RTX the same with `--features coach-llm-vulkan`.
- Finding 3's other half (a worker replaced between the check and the warm-up) has no deterministic test.
- Generate / ask keep the older pattern finding 3 names (a stale WorkerGone clears residency); the review leaves that for later.
