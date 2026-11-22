# c3d3i: the router branch's Rust findings (session 12, 2026-11-22)

Branch `coach-c3d3b`, from ba844500. Brief: `plans/tasks/coach/NEXT-LEGS-s12.md`, c3d3i.
`ROUTER_OFFERED` false, the URL the `.invalid` placeholder, `routerCatalogueVersion()` unmoved.
No TypeScript touched (c3d3j owns `src/`); no `c3d3i-needs-ts.md` was needed.

## Commits
- 3cf4b008 WIP: the three model tests and the settle test, written against the old code first.
- c17fc941 fix: findings 1, 2, 4 and L2 (one commit: 1, 2 and 4 are the same dozen lines of
  the load's exit).
- 0795332a test: a stock settle fixture given the `partModified` the real writer puts in.
- de4f14a5 docs: this note (the code marker).
- d1b7cb5e fix: the read's findings 1 and 2.

## Findings
1. **c3d3h 1 (a holder letting go unpaid after the exit's look): fixed.** `load_model_as`'s exit
   notes whether its compare-exchange met another holder of `warming`
   (`warm_if_owed_noting`); if it did and the router is still cold and not held, it waits for that
   holder (bounded) and calls `warm_if_owed` once more with a fresh epoch. Only after meeting a
   holder, so a failed warm-up of the exit's own is never run twice. `set_coach_hold` reads
   `since` inside its `spawn_blocking` closure (a hold raised meanwhile still stops it: `begin`
   reads HELD). Test `a_lower_letting_go_after_the_exit_gave_up_is_still_paid`: the lower runs on
   another thread and is held in its let-go (the `warm_let_go_hook`) for `WARM_LET_GO` + 700 ms,
   past the exit's bound. Asserts warm, warmed exactly once.
2. **c3d3h 2 (the exit waits up to 5 s behind a legitimate warm-up): fixed, small.** The read's
   own suggestion, by what is already there: `warm::live()` = the slot holds a flag nobody has
   raised (a warm-up that began live and has not been stopped). Such a warm-up pays, or whoever
   stops it owes it (a raised hold: the next lower; a load's `cancel_since`: that load's exit; an
   Off). The exit's waits are now `wait_for_unpaid_warm_up`: they wait while `warming` is set AND
   the holder is not live (it met `loading`, it was stopped, its `since` was stale). Unload and the
   in-load wait keep `wait_for_warm_up` (they must wait for the worker handle to go). Test
   `the_exit_waits_only_for_a_warm_up_letting_go_unpaid` (no model). Cost: the RUNNING lock taken
   every 5 ms poll, only on a router exit with `warming` set. One thing it gives up: a live warm-up
   that then fails for a reason of its own (its 30 s deadline, a decode error) within the old 5 s
   wait used to be paid by the exit; now it stays owed until the next lower, as any warm-up that
   fails away from a load does.
3. **c3d3h 3 (per-tier stock delete and older-copy delete lack `off_waiting`): left, on purpose.**
   `off_waiting` bumps the epoch and raises every warm-up's flag: it would stop a router warm-up
   that neither path needs stopped (neither unloads a router). The only cost of leaving them is
   latency (they can wait behind a router load's warm-up and exit), and no correctness issue. The
   read itself says leaving them is defensible.
4. **c3d3f 4 (a panic in the load skips the tail): fixed.** The load body and the test hook run
   inside `catch_unwind(AssertUnwindSafe(..))`; the tail runs; then `resume_unwind` with the same
   payload. A panic under the engine lock poisons it, `lock()` then refuses, and the tail warms
   nothing. Test `a_panic_inside_the_load_still_pays_the_warm_up` (the hook lowers the hold, the
   lower bails on `loading`, then the hook panics; the test catches it, checks the same payload
   came out, the router warm, warmed once).
5. **c3d3g L2 (settle trusts size alone): fixed.** `settle_verified_marker_for` also wants the
   record's `partModified` equal to `model.bin`'s modification time (a rename keeps it). Every
   record has carried `partModified` since records were first written (35aa5fd0). A record
   without one (only if the part's mtime could not be read when it was written) is now removed
   rather than settled: the safe direction. Test
   `the_settle_step_wants_the_parts_time_as_well_as_its_size` (both sides, own temp dirs, no
   network); the existing `a_stop_between_the_two_renames_is_settled_not_fetched_again` still
   covers the plain settle.

## Stock-only behaviour
- The exit's branch still needs `router_cold`, false after any stock publish: no wait, no second
  look. `catch_unwind` costs nothing unless a panic happens, and then a stock load resumes it.
- `set_coach_hold`: the epoch is read a few microseconds later; `warm_if_owed` on a stock model
  returns before reading it.
- Settle: a renamed part keeps its time, so a stock download stopped between its renames
  settles exactly as before.

## Mutant check (the tests against the old code)
`coach-c3d3i-mutant`: the tests-only commit 3cf4b008 extracted to `/tmp/coach-c3d3i/old` and run
there (`/tmp/coach-c3d3i/mutant.sh`; the first try, `coach-c3d3i-mutant`, did not compile: the
extract lacked `src/` and `tools/ml/factory`, which the crate `include_str!`s). `coach-c3d3i-mutant2`:
all three FAIL on the old code, each at its own assertion: "the load's exit paid the warm-up"
(finding 1), "the tail ran on the unwind and paid the warm-up" (finding 4, after the expected
test panic), `!router_status_in(..).on_disk` on the same-size-other-time side (L2). Finding 2's
test is of a new function; it shows in itself that the old wait (`wait_for_warm_up`) sits out its
bound behind the same live warm-up that the new one does not wait for.

## Gates (DGX queue)
- `npm run test:rust`: `coach-c3d3i-testrust1` at c17fc941: 1,323 passed, 1 FAILED:
  `brain_store_tests::a_stop_between_the_two_renames_is_finished_by_the_next_call`, whose
  hand-made record had no `partModified` (the real writer always puts one). The fixture now
  records model.bin's time, as `finish_brain_part` does (0795332a); scenario and expectations
  unchanged. `coach-c3d3i-testrust2` at 0795332a: 1,324 passed, 0 failed, 4 ignored (no new
  warning: the 8 are engine.rs / score's, as before).
- `coach-llm` `coach::` with the router GGUF (`/tmp/coach-c3d3i/rustllm.sh`):
  `coach-c3d3i-rustllm1` at c17fc941: 76 passed, 0 failed (73 before + 3 new).
  `coach-c3d3i-rustllm2` at c17fc941: 76 passed, 0 failed. (0795332a after them touches a
  `models.rs` test fixture only, outside `coach::`.)

## Review
Diff `/tmp/coach-orch/s12/c3d3i-review.diff` (ba844500..de4f14a5, `src-tauri`), marker
`/tmp/coach-orch/s12/c3d3i-code`. The read, `/tmp/coach-orch/s12/c3d3i-review.md`: SOUND AFTER 2,
MERGE DARK: yes. Its findings:
1. **LOW, lower against lower** (an earlier lower with a stale `since` holds `warming` when the
   next lower looks; the next one returned unpaid): **fixed** (d1b7cb5e). The exit's two looks
   are now `pay_owed_warm_up`, which `set_coach_hold`'s blocking task runs too. Test
   `a_lower_meeting_a_stale_lower_still_pays_the_warm_up` (three threads, deterministic: L1
   held in its look by the hook while a Take comes and goes, L2 meets it, then L1 goes on).
   Mutant (`if false && met_holder`, put in by hand and taken out again):
   `coach-c3d3i-mutant3` FAILS at "L2 waited for L1 to let go unpaid and paid".
2. **LOW, a clock in the wait test**: **fixed** (d1b7cb5e): both timing assertions replaced by
   the wait's result and `warming`'s state.
3. **LOW, the exit's worst case under the residency lock is 5 + 5 + 30 s** (only a holder stuck
   past both bounds): **left**, as the read says (accept it). Off is not delayed by it.
Notes n1-n3 (the live warm-up's own failure stays owed to the next lower; c3d3h 3 left; a
crashed stock download whose model.bin was copied loses its record, safe): accepted as written.

Gates at d1b7cb5e:
- `npm run test:rust`: `coach-c3d3i-testrust3` 1,324 passed, 0 failed, 4 ignored.
- `coach-llm` `coach::` with the router GGUF: `coach-c3d3i-rustllm3` and `-rustllm4`, run side by
  side with `testrust3` (load average 24 to 31), each 76 passed, 1 FAILED, the same one:
  `a_router_is_asked_nothing_before_its_warm_up` at :6838, an untouched STOCK `worker.ask` with a
  30 s deadline (a choice with no warm prefix, on 18 contended threads). Not this leg's: the test,
  the stock path and `worker.ask` are unchanged, and it passed in rustllm1/2. Shown: alone
  (`coach-c3d3i-one1`, load 3.5) it passes; the suite run one at a time, `coach-c3d3i-rustllm5` and
  `-rustllm6`, each 77 passed, 0 failed (73 before this leg + 4 new). Lesson: never two of these
  suites side by side.
- tsc: not needed (no TypeScript changed).
