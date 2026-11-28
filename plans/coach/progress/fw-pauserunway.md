# Fix wave leg `pauserunway` (2026-11-27)

Branch `fw-pauserunway`, from `fixwave` (ee3b999c). Astra's two unmerged commits cherry-picked, then two of
this leg's. `6f38c2d3` (re-centre Today) is **not** here: it reverses the owner's 19 Nov decision.

| Commit on this branch | What |
|---|---|
| `2d8aa7b7` | Astra `8957d8b4` (via `fw-pause-src`): pause timed practice at its current audio position. Unchanged. |
| `f4eb643c` | Astra `a032b278` (via `fw-runway-src`): Runway note centres on the beat. Unchanged; corrected by `7949d3ec`. |
| `a389a50f` | test(engine): drive the real output callback by hand; four hold cases; no-allocation check. |
| `7949d3ec` | fix(runway): keep the line centring, put the one-frame lead back; unit tests; before/after shots. |
| (next) | test(engine): the hand-driven output opens with 120 s of setup room (the full suite in parallel overran the app's 2 s), then this record. |

(Hashes from after the last rebase. A rebase re-created the two cherry-picks, so their hashes changed but their
content did not.)

## Verdicts

### `8957d8b4` pause: KEPT (proven by tests through the real callback)

Its only test of the callback was `#[ignore]` ("requires an audio output"). There's now a test-only
`ManualOutput` (engine.rs). With it, the audio thread hands its own `render` closure (the real callback body)
to the test instead of to cpal. The test then pulls 441-frame buffers on its own thread, and every command lands
exactly between two buffers. Each case is compared **sample for sample** with a run of the same setup that was
never paused, so a lost frame, a doubled frame or a tail left ringing would all show up. Every held buffer must
be silent, with the audio clock (`CallbackProbe.sample_pos`) unchanged and no tick.

- `held_click_resumes_at_the_sample_it_stopped_on`: the click (120 bpm, eighths) is held for 60 buffers while a
  tick is still ringing. After resume the output is identical to the unpaused run, with the same tick count. A
  pause and a resume between the same two callbacks hold nothing.
- `stop_and_start_inside_one_buffer_is_a_fresh_start`: Stop and Start between two callbacks gives the same output
  as Stop, one silent buffer, Start, i.e. a restart from the top with no old tail. A Stop during a hold releases
  it.
- `held_song_count_in_resumes_inside_the_count_in`: a song with a one-bar count-in, held between the second and
  third count-in clicks, resumes inside the count-in. Output and tick count match the unpaused run.
- `held_at_the_end_of_a_recorded_song_ends_it_once_and_records_every_buffer`: a two-bar song recorded into a
  take ring, held (a) on the buffer the song ends in and (b) on the first buffer after it ended.
  - The output is identical and the end lands on the same buffer.
  - Pause plus resume after the end does not restart it.
  - The take holds every buffer, with the held ones as silence, so the microphone stays lined up with the band.
- Every hand-driven callback also asserts **zero allocations and zero frees** inside the callback body. A
  per-thread counting `#[global_allocator]` is installed in the lib's test binary only (`alloc_probe.rs`,
  `test_counting`, with a self-test).

Revert checks: see "Evidence" below.

Reading the callback for blocking: nothing new locks or waits.
- It adds atomics only: `TimedTransport` (an `AtomicU64`) and `piece_generation`.
- It adds `data.fill`, `partition_point` on tables already held, and integer `retimed_frames`.
- The only lock it touches is the existing `song_shared.table.try_lock()`. `SongHandoff::replace` now bumps the
  generation while holding that lock, which is safe: the callback's `try_lock` just retries on the next buffer.

Behaviour changes to know about:
1. **Stop and Start in one buffer now restart the run.** Before, playback simply carried on, so what happened
   depended on where the buffer boundary fell. Now it is the same as Stop, a buffer, Start, which is what the
   commands say.
2. A hold records silence into an open take ring. The frontend only holds timed steps (warm-up, finisher), never
   a graded Take (`useSessionRun.ts`), so this only matters if that changes.
3. Minor, not fixed: `retimed_frames(remaining, 0, new)` returns 0. So if a song has been playing (the click's
   scheduler never set `scheduled_tick_samples`), and the song is then removed while still running after a
   pause and resume, the next click fires at once instead of on its old schedule. I found no path in the app
   that does this.

### `a032b278` Runway: FIXED (half kept, half reverted)

- **The `.runway-hit { transform: translateX(-50%) }` half is right, and is KEPT.** The line is a 2 px left
  border on a zero-width box placed at `scale.hitX`, so its centre sat 1 px right of the x where the strip puts
  every note centre. The new test `runwayAlign.test.ts › the Runway hit line` reads the rule and computes the
  drawn centre. It fails without the transform ("expected 1 to be 0").
- **The `leadMs: 0` half is REVERTED, and the one-frame lead is back as `runwayLeadMs`.**
  - What the frame loop writes in a `requestAnimationFrame` callback reaches the screen one frame after the
    callback's timestamp.
  - The engine's beat event fires when the click is heard: the event loop sleeps the output latency first.
  - So with no lead, the note reaches the line **one frame late on screen**.
  - Astra's layout test measured the DOM at the beat event, which can't see composite latency. That is why it
    passed with the lead removed.
- The math was checked at 6 tempos (40 to 220 bpm), 4 lane widths (360 to 1600 px), 3 lane heights (the note
  size, i.e. the zoom) and 60 and 120 Hz displays (`runwayAlign.test.ts`).
  - In every case the frame that is on screen as the click sounds puts the note centre within 0.1 px of the
    line centre.
  - Without the lead it is late by more than 2 px in the worst case (asserted).
  - The lead is capped at 20 ms, the same as the tab's. On a 30 Hz-paced lane the cap leaves up to about one
    frame of lag. That is unchanged from before Astra.
- `tests/layout/runway.spec.ts` (Astra's centre test): the DOM may now be at most one lead past the line at the
  click (`quarterSpacing × 20 / beatMs + 0.5 px`). The rest of the test is unchanged.

**For the owner:** whether the Runway should lead by a frame is a feel call, and this restores the pre-Astra
behaviour. If the note looks early on the PC, the one-line switch is `runwayLeadMs` in `runwayModel.ts`.

## Screenshots (before = `fixwave`, after = this branch)

`/home/dgx-personal/projects/fw-shots/pauserunway/{before,after}/` (`YAMES_SHOT_DIR=/home/dgx-personal/projects/fw-shots`,
spec `tests/layout/runway-align-shots.spec.ts`, skipped when the variable is unset).
- Each folder has the lane (`runway-<w>.png`), a 3x crop of the note nearest the line (`runway-<w>-line-3x.png`)
  and the measured geometry (`.json`).
- They are taken at the fifth click of Today's first Runway exercise (50 bpm), with the fake clock stopped at the
  click.

| Width | Before: note centre minus line centre | After |
|---|---|---|
| 1400 | -1.50 px | -0.63 px |
| 620 | -1.30 px | -0.43 px |

What changed: before, the drawn line sat 1 px right of where it should (visible in the 3x crop as the line right
of the "0"'s centre). After, the line runs through the note's centre. The remaining fraction of a pixel is the
one-frame lead seen in the DOM. On screen, the frame is composited one frame later.

## Evidence

- `cargo test --lib` (queue job `yames-fw-pauserunway-full`): **1356 passed, 0 failed, 5 ignored**. Astra's
  `#[ignore]`d device test stays as it was, as an extra check on a real output.
- Revert checks (`yames-fw-pauserunway-revert3`), each on a temporarily edited `engine.rs` that was then restored:
  - (A) hold branch disabled: all three hold tests fail (held buffers not silent / the clock moves);
  - (B) the old `if !is_playing` stop condition: the Stop+Start test fails at frame 0 ("must restart the run,
    not continue it");
  - (C) one `vec!` in the hold path: the allocation check fails with `(0, 0)` vs `(1, 1)`.
- Runway: without the CSS transform both alignment tests fail ("expected 1 to be 0"; "40 bpm, 360px …:
  expected 1 to be less than 0.1").
- `cargo check --lib` (non-test build, the cfg(not(test)) device/stream types): clean, no new warning.
- `tsc --noEmit` clean. Full vitest: 572 files passed. One suite (`TabStage.render.test.tsx`) fails to load
  because of the symlinked `node_modules`, the same on `bac9df9a` (see /tmp/astra-validation.md §2).
- Layout `runway.spec.ts` + `session.spec.ts`: 113 passed.

## Callback lines changed (for the audio-engine review)

`src-tauri/src/engine.rs` on `fw-pauserunway` (unchanged from `7949d3ec` in these ranges). The render closure starts at line 6825.

Inside the callback (`render`, all Astra `8957d8b4`):
- 6753-6756: new closure state (`previous_control`, `piece_generation`, `scheduled_tick_samples`,
  `retime_on_resume`).
- 6883-6894: read `TimedTransport`; `stopped` / `held`; `playing` loaded with Acquire.
- 6897, 6899: `params_fresh`.
- 7045, 7050-7060: song pick-up reads `piece_generation` and `generation` under the slot, decides `retimed_from`.
- 7310-7328: a retimed song keeps its position (count-in or pass) instead of `song_from_the_top!`.
- 7394-7396: Stop's cleanup also runs when `stopped` even if playing again.
- 7407-7418 (and the line that was 7253 before, removed): silent path only when `!is_playing`; take ring push
  moved inside.
- 7456-7459: coach mix + return only when `!is_playing`.
- 7574-7585: the hold, silence, take ring silence, coach, return (before the chime and the frame loop).
- 7601-7609: tempo retime on resume.
- 8625: `scheduled_tick_samples = tick_samples` at each click tick.

Around the callback:
- 2941-3045: `SongHandoff::piece_generation`, `replace(keep_position)` (generation bumped under the lock).
- 5342-5435: `OutputDevice`/`OutputStream` aliases, `PlayOutput`, `ManualOutput` (test-only), `TimedTransport`,
  `retimed_frames`.
- 6384-6394, 6536: device open gets a label, a test-only no-device exit, and `device.into()` (identity outside
  tests).
- 8828-8844, 8868: stream build gets a label, a test-only exit that hands `render` to `ManualOutput`, and
  `s.into()` (identity outside tests).
- 9547, 9597, 9604-9610: `start` / `start_headless` release a hold; `stop` bumps the run;
  `set_timed_transport_paused`.
- Plus `commands.rs` `set_timed_transport_paused`, `load_song(preserve_timed_position)`, and its registration in
  `lib.rs`.

## Round 2: the audio-engine review's findings (`fw-pause-audio-review.md`, verdict MERGE)

Commits: `7a75df8e` (the review, committed as asked) and `00dd3f11` (the fixes and their tests).

Gates (queue job `yames-fw-pauserunway-gates`): `cargo check --lib` clean; `cargo test --lib` **1363 passed,
0 failed, 5 ignored**; layout `runway.spec.ts` + `session.spec.ts` **113 passed**. Revert checks: job
`yames-fw-pauserunway-rev2`.

| Finding | What was done | Test (fails without the fix) |
|---|---|---|
| F1, test gap | Tests that drive the callback by hand for: a click retimed while held; a song retimed in its count-in; a song retimed in pass 1 of a loop; a hold exactly on a loop seam, plain and retimed. Each asserts the exact frame of every following tick, using one-frame callbacks around each tick. | Click retime disabled: `held_click_retimed…` fails ("no single tick on frame 5122"). Song retime disabled: the count-in and loop tests fail. The seam test's retimed half also passes from the top at that spot (both start pass 2 at its first click), so the plain half's sample-for-sample comparison carries it. |
| F2 | `discard_seek()` in Stop's cleanup now runs only when `!is_playing`. A seek in the same gap as a Stop and a Start belongs to the new run. | `a_seek_posted_with_stop_and_start_between_two_buffers_is_kept` fails with the guard removed ("the seek was dropped"). |
| F3 | `MetronomeEngine::set_timed_transport_paused(paused, graded)` returns `Err(HOLD_REFUSED)` when holding while a score schedule is loaded (`TimingAnalyzer::has_score_schedule`, read before the engine lock) or a take is recording. Releasing is never refused. The command now returns `Result<(), String>`; `useSessionRun`'s queue already catches and logs a rejection. | `the_hold_is_refused_while_graded_or_recording_and_release_never_is` fails with the refusal removed. |
| F4 | For the same piece, a retime keeps `song_tick_at`, `song_band_at` and `song_count_in_at` when the new table has the same event counts, and rescales only `song_pos`. Indices are re-derived only when the counts differ. | `a_song_retimed_just_after_a_tick_does_not_play_that_tick_again` (held one frame after the second click, 120 to 300 bpm). With re-derivation it fails with "a tick before frame 9600 (at 0..2048)": the click sounds twice. |
| F6 | `set_playing(true)` that finds the hold in place keeps the onset detector off (`tempo_ctx.set_playing(running && !held)`). Only Resume or Stop end a hold. | No test: it's a two-line command-layer change, and no command test harness exists for `State<…>`. `is_timed_transport_held` is covered by the F3 test. The other F6 items (no fade on hold, device change while held, seek dropped by a retimed load in a hold, self-end + Start in one buffer) are unchanged, as the review recorded. |
| F5 | Info only: the review found it on `fixwave` without any pause. Nothing to do. | – |

The end-of-song test now holds with `hold_without_asking`, the internal hold, because the command would now
refuse a hold while that test's take ring is recording. It still pins how the callback treats a take that
starts during a hold: `start_take` is not refused while held.

### Callback lines changed in round 2 (`src-tauri/src/engine.rs` at `00dd3f11`)

- 7071-7075: the song pick-up records `RetimedFrom { length, ticks, band, count_in }` instead of only the length.
- 7328-7351: the retime block keeps the indices when the counts match (count-in: 7336-7339; pass: 7345-7351).
- 7478-7483: `discard_seek()` only when `!is_playing`.
- Outside the callback: 5427-5441 (`HOLD_REFUSED`, `RetimedFrom`), 9641-9656 (`set_timed_transport_paused`
  with the refusal, `is_timed_transport_held`). `commands.rs` `set_playing` (the detector stays off while held)
  and `set_timed_transport_paused` (analyzer read, `Result`). `timing.rs` `has_score_schedule`.

## Round 3: the round-2 re-read (`fw-pause-round2-review.md`, FIX FIRST)

Commits: `d3f16f42` (the review, committed as asked) and `6d76c9cf` (the fixes and their tests).

| Finding | What was done | Test (fails without the fix) |
|---|---|---|
| R1, a regression from F2 | `MetronomeEngine::stop()` now spends a pending seek on the command thread (`self.song.discard_seek()`). The engine mutex already orders it with `seek_song`. The callback's `if !is_playing` discard stays. So a seek before a Stop is gone, and a seek after a Start is kept. | The reviewer's probe is now a permanent test, `a_seek_posted_before_stop_and_start_in_one_gap_is_spent_with_the_old_run`, with a held variant in the device test's order. It fails with the discard in `stop()` removed ("a stale seek moved the restart"). The F2 test still passes. |
| Device test | `timed_transport_holds_and_resumes_inside_the_native_callback` with `--ignored` on the DGX null PipeWire sink: **3 of 3 passed**. With R1's line removed it fails ("audio transport timed out"), as the reviewer saw. **It stays `#[ignore]`d**: it needs an output device the suite can't count on, and it steers by the wall clock (400 ms holds, 8 s waits, callback entry times compared across buffers). Its doc comment says so and names the deterministic hand-driven twins of each of its scenarios. | – |
| R2 | The refusal also runs the other way. `load_score_schedule` and `start_take` return `HELD_REFUSES` while a timed exercise is held (`MetronomeEngine::refuse_while_held`). `load_score_schedule` reads the engine and releases it before locking the analyzer. A Stop ends a hold first, which is what the session does between a timed step and a Take. | `a_graded_schedule_or_a_take_is_refused_while_held` fails with the check removed. The command glue has no test, as before: there's no harness for `State<…>`. |
| R3 | `useSessionRun.ts`: the hold call is now inside the job's `try`. On a refusal the hook marks the step running again, then dispatches `resume`, but only if it's still the same step. The screen stops saying "paused", no release is sent for a hold that never happened, and a tempo change in the same job still runs. | `useSessionRun.timedPause.test.tsx`: "a hold the engine refuses leaves the step playing, and still applies the tempo change queued with it". With the old hook it fails ("expected true to be false"). |

No callback lines changed this round. `stop()` (engine.rs 9640-9648) and `refuse_while_held` (9650-9658) run on the
command thread.

Gates (queue job `yames-fw-pauserunway-g3`):
- `cargo check --lib` clean.
- `cargo test --lib`: **1365 passed, 0 failed, 5 ignored**.
- Device test with `--ignored`: **1 passed**. It also passed 3 of 3 in `yames-fw-pauserunway-r3`.
- `tsc` clean.
- vitest `src/containers/session` + `src/session`: **93 files, 1262 tests passed**.
- Layout `runway.spec.ts` + `session.spec.ts`: 112 passed, 1 failed. The failure was a 30 s timeout in "the switch
  flips the Take screen…", with the machine's load average at 66. On a re-run (`yames-fw-pauserunway-flip`) that
  test passed 3 of 3 (`--repeat-each 3`), and all of `runway.spec.ts` passed (18 of 18).
