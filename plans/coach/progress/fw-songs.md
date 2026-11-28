# Fix wave, leg `songs` (2026-11-27)

Branch `fw-songs` (from `fixwave` ee3b999c), worktree `~/projects/yames-fw-songs`.
Commit: `dc97cd48` fix(songs): a loop stopped just after its seam no longer grades the pass it had only begun.
Tests: `src-tauri/src/score/song_clock_tests.rs` (new, 15 tests).

## Verdicts

### 7ebe0bfb (Songs grading on the song clock, anchored at the seek): FIXED

**What was wrong.** For a looping Song, `match_attempt_graded` counted passes up to the
last *logged beat* (`last_beat.max(beats.last_logged_beat())`), not the player's last
note. On an ordinary play from the top, pressing Stop just after the loop's seam (or
sitting out the last pass) added a whole extra pass to the report: its first note(s)
due and missed, the rest "not reached". In the sweep that halved `hit_completeness`
(0.69 to 0.35, seed 130), added a missed note and took a score from 59.7 to 57.6
(seed 204). Astra added it for one case only: a seek past the last note of its pass,
where nothing is owed until the loop comes round.

**Fix (score.rs, `match_attempt_graded`).** Passes are counted from the player's last
note again, as before 7ebe0bfb. If the seek point is after every note of its pass, the
next pass is the first one graded (as pass 0 is on a play from the top). Astra's
`a_song_seek_after_the_last_onset_owes_nothing_until_the_loop_returns` still passes.

**Proof that a plain play grades as before.** `plain_plays()` simulates 240 Songs plays
as `timing.rs` sees them (beat notifications with tick, pass, buffer time; onsets 25 ms
after they are played; `settle` every 5 ms). Meters 2/4 to 5/4, tempo steps, loops of 1
to 4 passes, stops mid-pass, players with lag -15 to 110 ms, jitter, drops, extras,
count-in noodling, calibration seeds, lag correction on and off. Each runs through the
old path (`note_quarter_in_bar`, as `timing.rs` called it at bac9df9a) and the new one
(`with_song_clock` + `note_song_beat`).
- `a_plain_song_play_grades_the_same_on_the_song_clock_as_on_the_quarter_count`: every live
  verdict and deviation, every report row, extras, passes, the five sub-scores and the whole
  `TakeGrade` are identical. **Fails without the fix** (seeds 130, 172, 204).
- `..._at_the_songs_tempo_reports_the_same_and_lights_the_same_after_the_first_beat`: with the
  tempo the frontend really sends (`quarterMs`), reports are identical. A live verdict can
  differ only on a first-quarter note decided before the second beat is logged (4 of 240
  seeds): the old clock sized that window for 120 BPM whatever the tempo. At 150 BPM a note
  45 ms early is outside the 40 ms window the final report uses too.
- The old path in today's code is bac9df9a's: with no song clock every new branch reduces to
  the old arithmetic (checked line by line; the validator's bench agrees). No cross-commit
  build was made.

**Two intended changes on a plain play** (both corrections, both tested):
- `a_take_stopped_on_its_first_beat_is_timed_at_the_songs_tempo`: a Take stopped while only
  one beat was logged used to be timed at 120 BPM.
- `a_compound_meter_is_graded_on_its_written_eighths`: in 6/8 (and x/8, x/2) the engine sends
  one beat per eighth; the old quarter count took each one for a quarter, so such songs were
  graded against the wrong times from the second beat. The song clock reads the tick.

**The seeks it was written for** (each asserts the first graded note, every state, the live
rows and the deviations):
- mid-bar seek during graded playback (bar 6 beat 3's "and"), with stale pre-seek beats;
- seek to a bar: identical (rows, deviations, score, grade) to a fresh play of a range that
  starts at that bar, through the old clock;
- loop passes: three passes, a note dropped in pass 1;
- seek into the middle of a loop while the engine is on pass 4: rest of that pass, then whole passes;
- backward seek (bar 12 to bar 3) with later-tick stale beats interleaved after the first new one;
- three rapid seeks inside 100 ms: grades from the last click;
- seek before the first note: every note owed, same rows and deviations as a plain play.

Reverting the seek point (forcing `first_expected` to 0) fails 6 of the new seek tests and
3 of Astra's 4.

### 6c4e82e0 (latency estimate ignores skipped notes): KEPT

Correct: notes before the seek point were never owed, the final matcher and the live verdicts
already leave them out, so the lag must be read from the same notes. With them in, dense
notes just before the seek line up with the player's notes one gap late and the prior picks
the wrong peak.
- `the_live_lag_after_a_seek_ignores_the_notes_before_it`: 16ths at 200 BPM, a player 20 ms
  early: live lag -20 with it, +55 without (every live verdict 75 ms off). Fails when reverted.
- `the_take_lag_after_a_seek_ignores_the_notes_before_it`: 32nds at 150 BPM played dead on:
  0 with it, +50 without. Fails when only that line is reverted. Note: only Session Takes
  correct their report and they never have a song clock, so this half changes no grade today.

## engine.rs

No lines changed by this leg. Reviewed 7ebe0bfb's engine part (fixwave line numbers):
`engine.rs:7461` (`song_buffer_ns = now_ns()` once per buffer, before `take_seek`),
`engine.rs:7727` (song tick stamp from the buffer start), `engine.rs:9114-9117`
(`song_position` in the event loop). No allocation, lock or blocking call. The fence is sound:
`seek_song` stores the target and then returns `now_ns()`; a buffer whose start is after that
fence has necessarily taken the seek (single-slot swap), so a stale beat can never pass the
fence. A buffer that started just before it and took the seek loses its beats, and the clock
extrapolates over them.

## Gates (through jobq, low priority, on dc97cd48)

- `cargo test --lib`: 1361 passed, 0 failed, 4 ignored (job yames-fw-songs-rust).
- vitest, the 47 songs-related files (`src/songs`, `src/containers/songs`, `useSongEngine.countIn`,
  `useSongsSession.*`, `songDue`, `useActionDispatcher.songs`, `hotkeys.songs`, `i18n.songs-wave`):
  717 passed. One suite did not load, `TabStage.render.test.tsx` ("Denied ID … Bravura.woff2?url"):
  the symlinked `node_modules`, the same failure the validator saw on bac9df9a. This leg changes no
  frontend file.
- playwright `--trace off --workers=2`, every songs layout spec except the library shots (coach,
  review, seek, playhead, songs, more, long, stage, drums, room, type, import, camera): 262 passed.
- Revert checks (scratch, restored): the passes fix out fails both plain-play sweeps; 6c4e82e0 out
  fails both lag tests (the Take-lag line alone fails its test); the seek point forced to 0 fails
  6 new seek tests and 3 of Astra's 4.

## Left for the owner

- Nothing blocks. Two plain-play changes are intended (single-beat Take at the song's tempo;
  x/8 meters on written eighths); say if either should not ship.
- Not covered here: the frontend side of 7ebe0bfb (`useSongsSession` / `useSongEngine` push and
  seek ordering) beyond the vitest and layout gates.

## Review round (fw-songs-review.md, MERGE with F1)

Commit `7abdaa4d`.
- **F1 fixed:** after a seek past the last note of a looping portion, the empty pass 0 is now
  skipped instead of matched (`score.rs`, `match_attempt_graded`, only when
  `origin < first_expected`, so a play from the top is untouched). Before, its window ended on
  the seam and overlapped pass 1's lead, so an early downbeat was a Hit on pass 1 and an extra
  on pass 0. Test `an_early_downbeat_after_a_seek_past_the_last_note_counts_once`: 10, 25 and
  0 ms early. Each must have no extras and score the same as that pass played from the top
  (Songs' report keeps the player's lean, so 25 ms early does not score 100 from the top either).
  Fails without the fix at 10 ms and at 25 ms.
- **F4 pinned:** `a_last_pass_sat_out_entirely_is_not_graded`: three passes, the last one sat
  out. On both clocks: 2 passes graded, all Hit, 0 missed (pre-Astra behaviour). F2 is the
  owner's call.
- **F3 for the owner:** songs with /8, /2 or /16 bars were graded on a broken clock before Astra,
  so their stored attempts and best scores can't be compared with new ones.
- Gates: `cargo test --lib` 1362 passed and 1 failed. The failure is
  `harmony::worker::tests::an_input_restarted_under_it_ends_it`, a 10 ms polling wait on a busy
  machine, in a file this leg doesn't touch. It passed 3 of 3 times alone and passed in the first
  full run. The songs layout specs passed (262).
