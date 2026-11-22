# c3d3f: the warm read's F1, F2, F3, F4, F6 (session 11)

Branch `coach-c3d3b` (worktree `/home/dgx-delgado/yames-coach-c3d3b`), from 7cd8d546.
Work list: `/tmp/coach-orch/s11/warm-read.md`. F5 was fixed before (e8675027).
`ROUTER_OFFERED` stays false; `ROUTER_LANGS`, the choice prompt, `engine.rs`, the
download path: untouched. Rust in `src-tauri/src/coach.rs` and `commands.rs`
(`unload_coach_model` only); frontend in `src/hooks/coachLoader.ts`.

## F1 (MEDIUM): an owed warm-up lost to a load that does not pay it
- **Change**: the body of `load_model_as` after the `loading` compare-exchange
  moved, unchanged but for its tail, into `load_while_loading`. Every exit of it
  (success, failed reload, lost worker, spawn error, poisoned lock) returns to
  `load_model_as`, which drops `loading` (the guard's store is now SeqCst) and
  THEN, if `router_cold` and the hold is down (`HELD` read SeqCst), runs
  `warm_if_owed` with a fresh epoch. `HELD`'s store (`apply`) and load (`held`,
  `begin`) are SeqCst. A success returns `warm_if_owed`'s answer as the old tail
  did; a failure returns its own error.
- **Interleavings closed**: (a) the load read the hold (up) while still
  `loading`, the hold was lowered, the lower's `warm_if_owed` met `loading` and
  bailed, the load cleared `loading`: cold until the next Take. (b) an owed
  warm-up bailed on a load's `loading`, then the reload failed: the router
  resident and cold, no tail. Now each side does store-then-load, SeqCst: the
  load `loading=false` then reads `HELD`; the lower `HELD=false` then (in
  `warm_if_owed`) reads `loading`. In the single total order one of them sees
  the other's store, so one of them runs the warm-up; `warming` (CAS under the
  engine lock) and `router_cold` (cleared under the same lock, F2) make it one.
- **Why it opens nothing new**: the extra call happens after `loading` is down,
  so it is exactly a `set_coach_hold(false)` arriving then, a path that already
  exists. If another load has started since, `warm_if_owed` meets that load's
  `loading` and leaves it to that load's own exit (the same argument, one
  level down). `router_cold` is only ever true with a router resident
  (`publish` clears it otherwise), and it is written by loads (ordered before
  this exit by the `loading` CAS) or cleared by a warm-up or unload: reading
  false here means nothing is owed. **Stock**: a stock-only path pays one more
  atomic read (`router_cold`, false) and SeqCst instead of Release on the
  guard's store; no call, no lock, no job. The tail is the old tail.
- **Tests** (router GGUF; skip without it): `a_hold_lowered_as_a_load_ends_is_paid_once`
  (a), `a_failed_reload_after_an_owed_warm_up_bailed_still_pays_it` (b, a reload
  of a file that is not a GGUF). Both put the other side in the window with a
  thread-local hook (`load_exit_hook`, run just before `loading` drops) and
  count completed warm-ups (`warm::WARMED`, test-only): exactly one. That they
  fail on the old code is argued, not run: in (a) the old tail had read the
  hold up before the hook's point; in (b) the old failed-reload exit had no
  warm-up at all.

## F2 (LOW): a stalled stale warm-up acting on its replacement
- **Change**: (a) `warm::begin` puts its flag in `RUNNING` only when it is not
  already stopped. (b) `warm_if_owed` notes, under the engine lock where it sets
  `warming`, the worker, the weights' fingerprint and the role; on Ok it clears
  `router_cold` under the engine lock only if all three are still the engine's;
  on `WorkerGone` it checks and clears residency under one lock.
- **Interleavings closed**: (a) a stale call installing its raised flag over a
  live warm-up's, then `end` emptying the slot so a hold could not reach the
  live one. A stopped warm-up sends no job, so no one needs to reach its flag;
  `end` is `ptr_eq`-guarded and leaves the live flag. (b) a stale Ok marking a
  newer, never-warmed router warm. Fingerprint and role as well as the pointer,
  because a router-to-router reload swaps the model on the same worker. Loads
  publish `router_cold` under the same lock, so the check and the store cannot
  be split by a publish.
- **Why nothing new**: only atomics and the status `RwLock`s are touched under
  the engine lock, as `publish` already does (lock order unchanged); the lock is
  released before the guard drops its worker handle.
- **Test**: `a_stale_warm_up_never_takes_the_live_ones_slot` (no model). (b)'s
  race needs a thread stalled across a whole reload: argued, not tested.

## F3 (LOW): a choice reaching the new router before its warm-up
- **Choice**: the worker refuses `Ask` on a router until a `Job::Warm` has
  succeeded on that model (`warmed`, per model, reset with the context on a
  swap). Not "`ask` answers `noModel` while loading": that would refuse a stock
  model's choices during every stock load (a stock reload keeps answering from
  the old model until the swap).
- **Interleaving closed**: `Job::Reload` swaps the router in; `ask`, still
  seeing the old Stock role, sends a choice; the worker answered it cold ahead
  of the load's `Job::Warm`. Now it is refused (`noModel`, the rule-made answer).
- **Why nothing new**: a router is only ever asked after `ask`'s own
  `router_cold` check, and `router_cold` is only cleared by a completed warm-up,
  so in steady state `warmed` is already true wherever `ask` would send. Stock:
  the check is `!warmed && role is Router`, false for every stock model.
- **Test**: `a_router_is_asked_nothing_before_its_warm_up`: a held (never warmed)
  router refuses a choice sent straight to the worker, answers once warmed; the
  same file as a stock model, never warmed, answers; and `ask` answers a stock
  choice while a stock load is in flight (inside the load, via the hook).

## F4 (LOW): Off waiting behind a load's warm-up
- **Change**: `unload_coach_model` makes `warm::off_waiting()` before it takes
  the residency lock and lets go of it before it releases the lock. Under
  `RUNNING`'s lock it counts an Off waiting, bumps the epoch and raises the
  running flag; `begin` treats "an Off waiting" as stopped.
- **Why not only `warm::cancel()`** (the report's smallest fix): the cancelled
  load's warm-up leaves the router cold, and the load's exit (the old tail, now
  F1's exit) would at once begin a second warm-up with a fresh epoch, which the
  Off would wait behind just the same. The count closes that, and also a
  lowered hold starting one while Off waits.
- **Why nothing new**: counted and read under `RUNNING`'s lock, so a warm-up
  either begins stopped or has its flag raised. Dropped before the residency
  lock, so a load queued behind the Off warms as usual (its warm-up, stopped by
  the epoch bump, is then run by its own exit). The warm-ups it stops are owed,
  and the router they are owed on is the one the Off unloads. Stock: one lock of
  `RUNNING` and one epoch bump per Off; no warm-up exists to stop.
- **Test**: `an_off_on_its_way_stops_every_warm_up` (no model): the running
  warm-up is raised, none begins while one or two Offs wait, one begins after.

## F6 (LOW, frontend): a hold whose message never got through
- **Change**: `reconcile()` starts with `if (sentHold === null) syncHold();`.
  `sentHold` is null only when both tries of the last message failed (or before
  any was sent; `syncHold` sends nothing before the gate opens).
- **No loop**: while a message is in flight `sentHold` is not null; `syncHold`'s
  way back (`refreshRole`, c3d3b's re-read with a cold router) only emits, never
  reconciles; each input sends at most two messages.
- **Test** (`coachLoader.test.ts`): "a hold that never got through is sent again
  at the next input, and the lower that lands reads Rust once, never in a loop
  (warm-read F6)".

## Also (orchestrator's item)
`src/test/parity/manifest.json`: the four router wrappers (`startRouterDownload`,
`pauseRouterDownload`, `discardRouterDownload`, `removeRouter`) appended to
`ipcWrappers` in `ipc.ts`'s order, as the UPDATE mode appends.

## Gates (DGX queue)
- `npm run test:rust`: 1,318 passed, 0 failed, 4 ignored (`coach-c3d3f-testrust1`).
  No new warning (the three are in `engine.rs` and `commands.rs:3009`, not mine).
- `coach-llm` `coach::` with `YAMES_TEST_ROUTER_GGUF` (b2d 1.7B q8_0,
  `/tmp/coach-c3d3f/rustllm.sh`): run 1 70 passed, 0 failed (`coach-c3d3f-rustllm1`);
  run 2 70 passed, 0 failed (`coach-c3d3f-rustllm2`), both at the Rust head
  51420574. The stock tests (`a_stock_only_load_is_as_before`,
  `a_stock_load_during_an_owed_warm_up_loads`, the A-hook test's stock case)
  pass unchanged.
- `tsc --noEmit`: clean (`coach-c3d3f-tsc`).
- vitest `src/hooks/coachLoader.test.ts` + `src/test/parity/surface.test.ts`:
  294 passed (`coach-c3d3f-vitest`).
