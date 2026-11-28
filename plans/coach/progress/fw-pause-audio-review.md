# Audio-engine review: timed-practice pause (`fw-pauserunway`, 2026-11-27)

Scope: `git diff fixwave...fw-pauserunway -- src-tauri` (2d8aa7b7, a389a50f, 62bdc406). Line numbers are
`src-tauri/src/engine.rs` on this branch unless a file is named.

**Verdict: MERGE.** No blocker found. Six low/medium follow-ups below; none is reachable as a wrong note
or a lost click in today's app paths.

How this was checked:
- Read the whole changed callback path and the code around it (handoff, start/stop, commands, scorer beat log).
- Ran `cargo test --lib engine`: 219 passed, 0 failed, 4 ignored. All four hand-driven hold tests pass.
- The branch merges cleanly into the current `fixwave` (c1bc6979). The `score.rs` lines in a two-dot diff are
  `fixwave` moving on (fw-songs), not this branch.
- The tempo-retime paths (F1) were checked by reading only. No test in CI drives them.

## 1. Real-time safety: OK

- The callback adds only atomic loads, `data.fill`, integer math and `partition_point` on tables it already
  holds. No new lock, allocation, free or syscall. The only lock is still `song_shared.table.try_lock()`.
- `retimed_frames` divides a `u128` (a software routine on both x86-64 and ARM64). It is bounded, does not
  allocate, and runs only on a tempo change.
- `TimedTransport` is one `AtomicU64` holding both the run and the pause edges, so the callback cannot see
  the two half-updated, on any architecture.
- `playing` and the transport are two atomics. Every interleaving of `stop()` (playing false, then run bump)
  and `start()` (pause cleared, then playing true) against the callback's read (playing, transport, re-read
  playing when the run moved) ends either in a silent buffer or in a clean restart. The Release store and
  Acquire load on the transport give the re-read its ordering on ARM64 too.
- `piece_generation` uses Relaxed, but is only written and read under the table mutex. Correct.
- `SongHandoff::replace` now publishes the generation while holding the lock. The callback's `try_lock` can
  fail on that one buffer and picks the table up on the next. Harmless.

## 2. Correctness

| Case | Result |
|---|---|
| Resume from the exact sample | Correct. The hold returns before the chime, the frame loop and every cursor. Tested sample for sample. |
| Stop and Start in one buffer | Correct: a fresh start. See F2 for a seek in the same gap. |
| Pause during a count-in | Correct, tested. A song with no count-in held before its first frame also lands right (the seam check moves it to the playhead). |
| Pause at the end of a Take | Correct, tested. After a self-end `is_running()` is false, so a late pause is a no-op. |
| Song handoff during a pause | Correct. Position is kept only when the same piece is recompiled while held; a new piece, a Stop, or a load while not held starts from the top. The frontend queues pause, load, resume in order (`useSessionRun.ts:1322-1329`). |
| Tempo change while paused | Correct by reading; untested (F1). One rare doubled tick (F4). |
| Loop wrap while paused | Correct. A hold with the cursor exactly on the seam wraps on the first resumed frame; with a retime the clamp keeps it on the seam. `song_play` keeps `pass * pass_samples + pos`. Not tested. |
| Recording during a pause | Held buffers go into the take ring as silence, so take time stays equal to wall time and the microphone stays lined up. See F3 for grading. |
| The leg's "known minor issue" | Not caused by the pause. See F5. |

## 3. Test harness: OK

- `ManualOutput`, the `manual_output` field, the `PlayOutput` trait, the `Option<...>` type aliases and
  `test_counting` (with its `#[global_allocator]`) are all `#[cfg(test)]`. `main.rs` keeps its allocator
  behind the `callback-probe-alloc` feature, as before.
- Outside tests the aliases are `cpal::Device` / `cpal::Stream`, `.into()` is the identity, and the labelled
  blocks are never broken out of. Production behaviour differs from `fixwave` only by Astra's intended changes.
- The tests drive the real `render` closure (8840: `m.install(Box::new(move |data| render(data, None)))`),
  not a copy. The allocation span is active because the rig is built with a probe.

## 4. Grading: not reachable today, wrong if it becomes reachable (F3)

## Findings

### F1. Medium (test gap). Tempo retime has no deterministic test
- Where: 7310-7328 (song retime), 7601-7609 (click retime), 5642-5645 (`set_retimed_song`), 3028-3045.
- Scenario: the player changes tempo while a timed step is held, which the UI offers. This is the most
  intricate new logic, and only the `#[ignore]`d device test covers it.
- Fix: add hand-driven cases. (a) Click: hold, change `state.bpm`, resume; the next tick lands at
  `held position + remaining * new/old`, with the same tick count. (b) Song: hold in the count-in and in
  pass 1 of a looping song, `set_retimed_song` at another tempo, resume; assert pass, tick index and
  `song_play`. (c) Hold with the cursor on the loop seam.

### F2. Low. Stop + Start + seek between two callbacks drops the seek
- Where: 7396 with 7447 (`song_shared.discard_seek()` now also runs when `stopped && is_playing`).
- Scenario: `set_playing(false)`, `set_playing(true)`, `seek_song` all land inside one buffer. The seek that
  belongs to the new run is discarded. With a buffer between Stop and Start it is honoured.
- Fix: call `discard_seek()` only when `!is_playing`.

### F3. Low today, Medium if a graded Take is ever paused. The scorer has no notion of a hold
- Where: `commands.rs:375-384` (the command holds any transport), `score.rs:513-548` and `2385-2386`
  (the beat log interpolates linearly between logged ticks), 7448/7577 (take stamp).
- Scenario: a hold inside a graded Take.
  - Ticks after the resume are logged at their real wall time, so notes from the first tick after the resume
    onward grade correctly.
  - The one tick interval that contains the hold is stretched by the hold's length. Expected onsets and
    notes inside it are placed proportionally, so they can be off by up to the hold's length, and the
    interval's tempo (used for window width) reads as very slow.
  - The onset detector is gated off during the hold (`tempo_ctx.set_playing(false)`), so the live path hears
    nothing then. The score does not mark the player as silent; it simply has no beats there.
  - A take that starts during a hold is stamped with the frozen position, but silence follows for the rest of
    the hold. Anything reading the sidecar as "position = start + elapsed" is late by that much.
- Reachability: the frontend holds only phase `timed` (ungraded, schedule cleared), never a Take.
- Fix: either refuse the hold in the command while a score schedule or take is armed, or log the hold
  (a pause point and a resume point at the same beat) so interpolation never spans it.

### F4. Low. A song retime can re-fire the tick just played
- Where: 7321-7323 (`partition_point(|t| t.sample < song_pos)` after rounding the position).
- Scenario: held one or two frames after a tick, then retimed. If the new tempo is more than about twice
  the old, or the compiled tick position rounds differently from the proportional position, the tick (and
  band notes on that sample) is not counted as played and sounds again on resume. Needs the buffer edge to
  fall within a couple of frames of a tick, so roughly 1 in 5 000 retimes. A tick is never lost.
- Fix: for the same piece keep `song_tick_at` / `song_band_at` as they are when the new table has the same
  event counts, and only rescale `song_pos`.

### F5. Info. The leg's "known minor issue" exists on `fixwave` without any pause
- Where: 7952, 8624.
- The click's scheduler does not run while a song is loaded, so `next_beat_sample` is stale and the click
  fires at once whenever a song is removed mid-run, paused or not. The pause changes nothing here.
- App paths: every `clearSong` caller I read stops the transport first or runs with it stopped. No fix needed.

### F6. Low. Smaller edges
- 7574-7585: the hold cuts ringing voices to zero with no fade, and resumes mid-waveform. Same as Stop's
  cut today; a 2-5 ms ramp would remove a possible pop on sustained band notes.
- `commands.rs:355-367`: `set_playing(true)` while held takes the "no transition" branch. The hold stays
  (fine), but `tempo_ctx` is marked playing, so the detector runs during the rest of the hold.
- 5793 / 6169: a device change or reopen while held keeps the hold but restarts from the top on resume
  (a new audio thread has no cursor). Same as an unpaused device change.
- 3040: a seek posted while held is dropped by a retimed load in the same hold. Timed steps do not seek.
- A song that ends by itself and is started again inside the same buffer still continues rather than
  restarts (no run bump on a self-end). Unchanged from `fixwave`.
