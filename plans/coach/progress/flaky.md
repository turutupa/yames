# flaky (session 15, item e): the flaky live-path test, and the e2e probe's GPU leg without sudo

Branch `coach-flaky`, from `coach` bac25048. Worktree `/home/dgx-delgado/yames-coach-flaky`.

## Part 1: `timing::tests::every_sixteenth_reaches_the_scorer_on_the_live_path`

### The failure (job `coach-r2b-rust`, 2026-11-22 18:14)

    panicked at src/timing.rs:6424:9:
    the live loop threw away 1 of 32 settled sixteenths at (quarter, slot) [(10, 0)]
    test result: FAILED. 1323 passed; 1 failed; 4 ignored; ... finished in 257.07s

Only slot 0 of quarter 10 was lost: the note ON the click's tick. Slots 1 to 3
(the invented sixteenths) of the same quarter were matched, so the grid was
locked on 4 and this is not finding 30's false grid lock.

### Cause (23:50, by reading): in the TEST, a race the helper's ordering does not close

The test is not a pure function. `play_live` drives the real analysis thread
(`TimingAnalyzer::start`, a 5 ms `thread::sleep` loop) from the test thread.
Its whole timeline is anchored in the past, so every tick's deadline
(`ts + window + 30 ms`, `timing.rs` 1446-1454) is already met: a tick is
scored on the very pass that drains it. The real-time hold that protects the
product (an on-beat onset reaches the loop 20 to 40 ms after its tick, and
the tick is held until then) is defeated on purpose by the test's backdating.

The helper relies on "onsets first, ticks second: the loop drains the onset
log before the beat log inside one iteration". But the loop takes those two
logs under two separate locks (`onset_log` 1370-1424, then `beat_log`
1429-1432). If the test thread runs in the gap between them (the loop thread
preempted there, which a busy machine makes likely, or the test thread
simply running on another core in those microseconds), it puts quarter q's
four onsets AND its tick in place after the onset drain and before the beat
drain. That pass then scores tick q against an empty `pending_onsets`; the
note on it is unmatched. The next pass takes the four onsets, and the three
invented positions (released a pass later) match theirs. Exactly the
signature seen: one note lost, slot 0, nothing else.

Nothing else in the path is non-deterministic in a way that can lose slot 0:
no unordered map (the scored grid is a `Vec` sorted by `ts_ns`, 1566-1570),
no static or env var the test reads (the analyzer, its logs and telemetry
are per instance), float arithmetic is the same every run (fixed inputs).
The other wall-clock dependency, the 20 ms pause before the next quarter, is
harmless: a quarter's invented ticks are released the pass after its tick and
sorted with whatever real tick that pass holds, so a late pass cannot put
them behind `last_processed_ts_ns` (and a loss there would be slots 1 to 3,
not slot 0).

`free_play_live` (4313) and the settings-change close test (around 6127,
whose comment already describes this gap but believes the order closes it)
publish the same way and have the same race.

g30 (`/home/dgx-delgado/yames-coach-g30`, 892ab1a6) changes only the
inference (`divisor_is_evidenced`, `grid_position`) and adds tests near 4609:
it does not touch the loop's drains or these helpers and does not remove
this race.

### Fix (test code only, `#[cfg(test)] mod tests`)

`wait_for_onsets_taken(&analyzer)`: after logging a quarter's onsets, the
test waits until the analyzer's onset log is empty before it publishes the
tick. The loop moves the whole log into `pending_onsets` under the lock, so an
empty log means the notes are pending before any later beat drain. Used in
`play_live`, `free_play_live` and the settings-change test. A starved loop
now makes these tests slower, never red.

`a_note_that_reaches_the_loop_after_its_past_tick_is_lost` forces the
interleaving (tick first, wait for it to be scored, then its note) and shows
the note is never matched: the failure made certain, and why the helper waits.

### Evidence

(pending: job coach-flaky-loop)
