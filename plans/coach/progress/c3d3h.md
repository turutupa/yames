# c3d3h: the c3d3f review's findings 1-5 (session 11)

Branch `coach-c3d3b` (worktree `/home/dgx-delgado/yames-coach-c3d3b`), from f7f3076b.
Work list: `/tmp/coach-orch/s11/c3d3f-review.md`. `ROUTER_OFFERED` stays false; `models.rs`,
`engine.rs`, the choice prompt, `routerModel.ts`: untouched. Rust in `src-tauri/src/coach.rs` and
`commands.rs` (`delete_models` only); frontend in `src/hooks/coachLoader.ts`.

Commits: d502f433 (F1, F2), 5a49a74f (F3), 0129a073 (F5), then this note.

## F1 (MEDIUM): a load finishing without paying the owed warm-up
- **Change**: in `load_model_as`'s exit, inside the existing `router_cold() && !held()` branch,
  `wait_for_warm_up(&status, WARM_LET_GO)` before `warm_if_owed` (one line, as the review
  proposed).
- **Interleavings closed**: (a) a lowered hold sets `warming`, reads `loading` set, and is about to
  let go; the load drops `loading`, reads the hold down, and its compare-exchange met that holder and
  gave up. (b) a lowered hold's warm-up, stopped by the load's `cancel_since`, is in its epilogue
  holding `warming` when a failed reload reaches the exit: same give-up, router resident and cold.
  Now the exit waits for `warming` to clear first, so its compare-exchange meets either nobody (it
  pays) or a holder H that set `warming` after the wait read it clear. H's own `loading` read follows
  its compare-exchange, which follows the wait's read, which follows this load's SeqCst store of
  `loading = false`: H sees `loading` clear (or a newer load's, which owns the debt) and pays, unless
  stopped by a hold (paid at the next lower), an Off (the router is unloaded) or a newer load (its
  own exit pays).
- **Why nothing new opens**: the wait is bounded (5 s, 5 ms polls) and holds no lock but the
  residency lock its caller already holds; `warming` holders never take the residency lock (review
  §2), so no deadlock. A holder that met `loading` lets go in microseconds; a stopped one within a
  cancel poll (20 ms) plus the decode step. Off: `off_waiting` raises every live warm-up's flag
  before Off waits for the residency lock, so the holder lets go within a poll, and the
  `warm_if_owed` after the wait is refused by `begin` (OFFS_WAITING): Off waits no more than before
  plus one poll. The one case the wait costs time is a legitimate warm-up (a lower that saw
  `loading` clear) already running: the load's return then waits up to 5 s for it, where it used to
  return at once; that warm-up pays, so nothing is lost. A wait that times out (worker busy > 5 s
  with another job) falls back to the old behaviour. **Stock**: the branch needs `router_cold`,
  never true with a stock model resident: nothing new runs.
- **Tests** (router GGUF, skip without it; no fake worker exists, `warm_if_owed` needs a real
  `LlmWorker`): `a_lower_letting_go_as_the_load_exits_does_not_lose_the_warm_up` (a: the lower on
  another thread, held by the new thread-local `warm_let_go_hook` in `WarmingGuard::drop` while the
  load's `load_exit_hook` waits for it; deterministic) and
  `a_warm_up_a_failed_load_stopped_is_still_paid` (b: the warm-up on another thread, a stock load of
  a non-GGUF stops it and fails; rounds until one is caught, fails if none is; round 0 caught it).
  Both assert warmed exactly once. **Run against a mutant without the wait: both fail**
  (`coach-c3d3h-mutant`: "the load's exit paid the warm-up", "round 0: still owed").

## F2 (LOW): a stale warm-up Ok across router A, stock A, router A
- **Change**: `CoachEngine::generation`, bumped by every `publish` (every load, unload and lost
  worker goes through it, under the engine lock). `warm_if_owed` snapshots it with the guard instead
  of fingerprint and role, and clears `router_cold` on Ok only if the worker pointer and the
  generation are unchanged. `publish` now takes `&mut self` (all callers already held `mut`).
- **Interleaving closed**: the review's W1 stalled across two whole loads on the same worker.
- **Why nothing new**: a publish only happens when the resident model changes (the fast path and a
  failed reload publish nothing), so a legitimate Ok is never refused; a refused Ok leaves the router
  owed, which the next lower pays (the test shows it). Same lock, same order as before.
- **Test** (router GGUF): `a_stale_warm_up_across_two_loads_leaves_the_router_owed`, the stall made
  by a new `warm_ok_hook` between the Ok and the engine look. **Fails on a mutant without the
  generation check** (`coach-c3d3h-mutant`).

## F3 (LOW): Remove waiting behind a router warm-up
- **Change**: `warm::off_waiting()` before `residency_lock()`, dropped before it, in the two delete
  paths that always unload a resident router: the router's Remove and the full "Remove models"
  (`return` paths rewritten so the drop order is Off's: count, then lock).
- **Not changed**: the per-tier delete and the older-copy delete. Their unload is conditional
  (`resident_may_be`, `resident_may_be_older_copy`); stopping a warm-up there and then not unloading
  would leave a resident router cold with its payer refused by OFFS_WAITING: a new defect for a 30 s
  wait that needs a router load in flight during a stock tier's delete.
- **Why nothing new**: the same reasoning as F4 (c3d3f): the warm-ups it stops are owed on the
  router it then unloads. The router's Remove is refused before this while `ROUTER_OFFERED` is false.
- **Test**: none new (the path needs an AppHandle); `an_off_on_its_way_stops_every_warm_up` covers
  `off_waiting` itself.

## F4 (LOW): a panic in `load_while_loading` skips the payment. Not fixed
A guard would run `warm_if_owed` (engine lock, up to a 30 s decode) during unwinding, where a
second panic aborts the process. More than a few lines of new risk for a panic path; the debt is
paid at the next hold lower, as the review says.

## F5 (LOW, frontend): a failed hold-lower at page start
- **Change**: when a hold message and its one resend both fail, a 2 s timer sends `holding()` as it
  is then (`syncHold(false)`), at most three times; a message that gets through (and is still the
  newest) clears the timer and refills the tries. Reset in the test seam.
- **No lower during a Take or Session**: the timer sends the current `holding()`, a raise then.
- **Tests** (vitest, fake timers, CI): "a hold that never got through on an idle page is sent again
  on a short timer, three times at most, and not after one got through", and "the timer's resend
  during a Take or a Session is the raise, never a lower".

## What a stock user now executes that they did not
One integer add per publish (under the lock already held). On "Remove models": `off_waiting` (the
warm-up slot's lock, two counter RMWs, an epoch bump), as Off already did. A hold message that fails
twice: up to three more on a 2 s timer. No stock decision changes.

## Gates (DGX queue)
- `npm run test:rust`: 1,323 passed, 0 failed, 4 ignored (`coach-c3d3h-testrust1`).
- `coach-llm` `coach::` with the router GGUF (`/tmp/coach-c3d3h/rustllm.sh`): `coach-c3d3h-rustllm0`
  73 passed, 0 failed (before the mutant check; same Rust); after it, three runs at the final Rust:
  `coach-c3d3h-rustllm1`, `-rustllm2`, `-rustllm3`, each 73 passed, 0 failed, and each caught
  F1 (b) in round 0.
  The stock tests pass unchanged (`a_stock_only_load_is_as_before`,
  `a_stock_load_during_an_owed_warm_up_loads`, the A-hook test's stock case).
- Mutant check (`coach-c3d3h-mutant`): all three new router tests fail without their fix.
- `tsc --noEmit`: clean (`coach-c3d3h-tsc`).
- vitest `src/hooks/coachLoader.test.ts`: 55 passed (`coach-c3d3h-vitest`).
