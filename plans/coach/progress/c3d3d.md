# c3d3d: the re-read's LOW notes A, B, C on the router's loading code (session 10)

Branch `coach-c3d3c` (worktree `/home/dgx-delgado/yames-coach-c3d3c`), after
merging `coach` at 5a0a7300 (merge 4c965a64; `src/ipc.ts` merged cleanly, both
sides kept). Work list: `/tmp/coach-orch/s9/c3d3c-review.md`, findings A-D.
`ROUTER_OFFERED` stays false, `ROUTER_LANGS` empty. Only
`src-tauri/src/coach.rs` changed.

## What changed

| # | Finding | Fix (src-tauri/src/coach.rs) |
|---|---|---|
| A | LOW, stock-reachable: `warm_if_owed` cloned the worker before it checked the role, so an Off in that window left the last handle on the hold's thread and a load straight after could meet `BackendAlreadyInitialized` | `warm_if_owed` now decides everything under the engine lock (no worker, not a router, warm, held, `warming` already set) and CASes `warming` there; it clones the worker only when a warm-up will run. A stock model's worker, or a router with nothing owed, is never cloned by the hold path. For a router that is owed, the CAS now happens under the same lock the unload takes the worker under, so the unload always sees `warming` (the window between clone and CAS is gone too). Only atomics are touched under the engine lock (`router_cold`, `HELD`, `warming`): no lock order change. |
| B | LOW, router-only: a ninth-oldest hold page could come back | `HoldPages.retired` is a `Vec` of every replaced page (one entry per webview reload) instead of a ring of 8. Pushed under `RUNNING`'s lock from `set_coach_hold`'s blocking-pool thread, never the audio thread. |
| C | LOW, test: `off_during_an_owed_warm_up_lets_go_of_the_router` could pass without catching the warm-up | Five rounds; asserts at least one round caught the warm-up running; each round takes a `Weak` of the router's worker before Off and asserts it cannot be upgraded when Off returns (the last `Arc` dropped, so the thread is joined). |
| D | note for the UI | Below, "For the selector". |

## Tests
- `an_off_just_after_the_hold_looked_is_the_last_handle` (A): deterministic. A
  test-only, thread-local hook (`warm_look_hook`) runs an Off inside
  `warm_if_owed` right after it has looked at the engine and released the
  lock; the test asserts the worker's `Weak` is dead when that Off returns,
  for a stock model, a warm router and a held router. With the old order
  (clone first) the clone outlives the Off in all three and it fails. Needs a
  model (`YAMES_TEST_ROUTER_GGUF`; the stock case loads the same file as
  stock), so CI skips it.
- `hold_at` page block (B): ten more reloads, then a late message from pages
  eleven and thirteen reloads back is dropped and the live page still speaks.
  Fails with the ring of eight. No model needed.
- C as above.

## Gates (DGX queue)
- `npm run test:rust`: 1,309 passed, 0 failed, 4 ignored (`coach-c3d3d-rustlib`).
- `cargo test --features coach-llm --lib coach::` with `YAMES_TEST_ROUTER_GGUF`
  (b1-06b-full q8_0, `/tmp/coach-c3d3d/rustllm.sh`): 65 passed, 0 failed
  (`coach-c3d3d-rustllm2`). Off during the warm-up caught it in all five
  rounds (718 / 208 / 217 / 197 / 204 ms including the join). The first run
  (`coach-c3d3d-rustllm`) had 63 passed and 2 failed with `TimedOut`, in
  `the_prefix_cache_is_the_models_own` and `the_router_answers_only_its_own_choice`.
  Neither test touches this change. That run shared the box with test:rust,
  at a load average of 48. The re-run was green.
- No warning in `coach.rs` in either build. No TypeScript changed, so tsc
  was not run.
- That A's test fails without the fix is argued from the code, not run: with
  the clone before the checks, the hook's Off runs while `warm_if_owed` holds
  a clone, so the `Weak` still upgrades.

## For the selector, when the router is offered (finding D, copied from the review)
In the router case, Off / Remove can now take up to about 5 s while holding
`residency_lock` (the unload stops an owed warm-up and waits, bounded, for it
to let go). After a timeout, a load straight after can fail once with
`BackendAlreadyInitialized`; it is reported as a load error, and the next load
works. This is acceptable as designed. The selector's row should show
"unloading" for that time rather than look frozen (c3d3b's selector work).

## After the independent read (`/tmp/coach-orch/s10/c3d3d-review.md`: MERGE, findings 1-4)
- 1: A's test has a fourth case, a router that is owed. The hook checks that
  `warming` is already set when it runs, and runs Off on a spawned thread
  (Off waits for the warm-up). Once `warm_if_owed` returns, the test joins
  that thread and checks the worker's `Weak` is dead and `!loading()`.
- 2: A's stock case falls back to `YAMES_TEST_GGUF`, so `llm-smoke.yml` runs
  it. The router cases still skip there. To run every router test locally
  (A, C, the warm-up tests), with the trained router GGUF, as one queued job:
  `job submit --name <name> --ram 12G --est 30m --cwd <worktree> -- bash plans/coach/tools/run.sh bash /tmp/coach-c3d3d/rustllm.sh`
  The script sets `YAMES_TEST_ROUTER_GGUF=~/scratch/yames-c3d/runs/b1-06b-full/gguf/final-q8_0.gguf`, then runs
  `cargo test --manifest-path src-tauri/Cargo.toml --features coach-llm --lib coach:: -- --nocapture`.
- 3: C's `caught` now comes from the outcome: the Off moved the warm-up epoch,
  which means it found `warming` set after taking the worker, cancelled, and
  waited. Nothing else cancels while `TEST_LOCK` is held. `router_cold` was
  tried first and could not work: `unload_model`'s `publish(None)` clears it.
- 4 (NIT): `WarmingGuard` is built inside the lock block, and the CAS runs in
  the arm body, not in a match guard. The refusing arms clone nothing, so
  nothing is dropped under the lock. A panicking test hook now clears
  `warming` through the guard.
- Gates:
  - coach-llm `coach::` with the router: 65 passed (`coach-c3d3d-rustllm4`).
    C caught the warm-up in all 5 rounds, 190-238 ms. The run before it,
    `coach-c3d3d-rustllm3`, failed C on purpose: that version read
    `router_cold`, which unload clears.
  - `npm run test:rust`: 1,309 passed, 0 failed, 4 ignored (`coach-c3d3d-rustlib2`).

## Owed before the router could be offered (not this leg)
- The click-jitter probe with the router loading while the click runs, on a
  quiet machine (load under 6), from `plans/coach/progress/c3d3a.md` "The probe
  with the router loaded":

  ```sh
  R=/home/dgx-delgado/scratch/yames-c3d/runs/b1-06b-full/gguf/final-q8_0.gguf   # or the retrained one
  cargo build --release --manifest-path src-tauri/Cargo.toml --features coach-llm --bin click-jitter-probe
  P=$CARGO_TARGET_DIR/release/click-jitter-probe
  $P --no-llm                                   # baseline
  $P --gguf $R --router                         # continuous: choice turns back to back (prefix cached)
  $P --gguf $R --router --llm-load             # load + warm-up while the click runs, one choice, unload, again
  $P --gguf $R --router --llm-cancel           # choice turns cancelled at random points
  ```

  Build: a release `click-jitter-probe` with `--features coach-llm` (CPU only)
  on the DGX, through the job queue; then the same three runs on the RTX
  with `--features coach-llm-vulkan` (the warm-up is what the RTX's 5-10 s
  cold first turn becomes, so `--llm-load` there is the run that matters).
  The RTX leg needs the owner's go-ahead (not between 08:00 and 20:00).
- Finding 3's other half (a worker replaced between the check and the
  warm-up) still has no deterministic test; A's hook could pin it later.
- Generate / ask keep the older pattern (a stale WorkerGone clears
  residency), and a generate or ask in flight can still hold the last handle
  across an Off (the review's "later, for every path": a process-wide
  "backend alive" count that `spawn` waits on, bounded).
