# fw-songs review (independent, 2026-11-27)

Scope: `git diff fixwave...fw-songs` (dc97cd48 + 3adfe4e7 docs; the frontend deletions in the
two-dot diff are only fixwave having moved on, d2ca9697), read with 7ebe0bfb and 6c4e82e0.
Gate run: `cargo test --lib score` in the worktree, 118 passed. Scratch scenarios were run in a
copy (`/tmp/fwrev`); nothing in the worktree changed except this file.

**Verdict: MERGE.** Nothing here is worse than pre-Astra or than 7ebe0bfb. F1 is a small bug
that 7ebe0bfb introduced and this leg keeps. F2 and F3 need a sentence to the owner.

## Claims

1. **Pass count: confirmed.** At bac9df9a, `passes` came from the player's last note
   (`score.rs:1407`). 7ebe0bfb took `max(last_beat, last_logged_beat)`, so one logged beat
   after the seam added a pass. dc97cd48 restores `last_beat` and adds `first_owed = length`
   only when `first_expected > 0` and no note is owed in `[first_expected, length)`. On a plain
   play `first_expected == 0`, so the rule is exactly bac9df9a's.
2. **Plain play identical: confirmed, with the caveat in F4.** The test is not circular for the
   clock. Its "old" arm calls `note_quarter_in_bar` and never touches `song_beats`. I checked
   every 7ebe0bfb branch with `song_beats` empty, `first_expected = 0` and
   `initial_quarter_ms = 0`: `last_logged_beat`, `end_of_last_beat`, `bar_at_beat`,
   `interval_ms_at`, `time_at_beat`, `beat_at_time`, `finished_bars`, `median_interval_ms`,
   the expected filter, `pass_start`, `first_beat_ms` and live `first_playable`. Each one reduces
   to bac9df9a's arithmetic.
3. **Both intended differences are corrections.**
   - Single-beat Take: the window and times now come from `quarterMs` instead of a hard-coded
     500 ms. This is correct.
   - /8 and /2: `song.rs:1272-1282` emits one tick per meter beat (an eighth in 6/8, a half in
     2/2). The schedule is in quarters (`src/songs/schedule.ts:84`, the same at bac9df9a). So the
     old quarter count read each eighth as a quarter. Scratch run: a perfectly played 2 bars of
     6/8 graded **6/12 Hit, 6 Miss, 6 extras** on the old clock, and 12/12 on the new one. The
     owner should be told; see F3.
4. **6c4e82e0: correct.** The lag estimators (`score.rs:1651`, `score.rs:2720`) now use the
   same `origin + beat >= first_expected` filter as the matcher (`score.rs:1442`). The filter
   only bites on pass 0, because later passes start at `>= length >= first_expected`.

## Findings

### F1. Medium. An early downbeat after a seek past the last note counts twice
- **Where:** `src-tauri/src/score.rs:1476` (`lead = windows.first()...unwrap_or(0.0)`) and
  `:1481-1489` (`pass_end`), reached through `first_owed` at `:1414-1420`. 7ebe0bfb had the
  same path.
- **Scenario:** a loop of 2 bars with notes on beats 0-5. Seek to beat 6, past the last note.
  Pass 0 owes nothing, so `lead = 0` and `pass_end` falls exactly on the seam. Pass 1's
  `pass_start` is the seam minus pass 1's lead, so the two windows overlap by one window. A
  player who comes in early on the loop's downbeat lands in both windows. The note is a Hit in
  pass 1 and also an extra in pass 0.
- **Measured (scratch):** -10 ms gives an extra and score 100. -25 ms gives an extra and score
  **92**. 0 ms and +15 ms are clean. Rushing the loop's downbeat is common.
- **Fix:** skip a pass whose `expected` is empty (`continue`), which grades nothing in the
  silent tail, as it should. Another option is to take `lead` from the tempo-aware window at
  `origin` even when nothing is expected. Add the -25 ms case to
  `a_song_seek_after_the_last_onset_owes_nothing_until_the_loop_returns`.

### F2. Medium, owner decision. A whole final pass sat out is not graded (pre-Astra behaviour, restored)
- **Where:** `score.rs:1407-1421`.
- **Scenario:** a looping song, 3 passes. The player plays passes 0 and 1 cleanly, sits out
  pass 2 while the transport plays all of it, then stops.
- **Measured (scratch):** on both the old and the new clock: passes 2, 16 results, 0 misses,
  score 100. 7ebe0bfb would have graded pass 2's 8 notes as missed. So the commit message's "or
  the player sat out the last pass" describes losing a correct verdict along with the phantom
  one.
- **Fix (optional, a later card):** count a pass if the player reached it, or if the transport
  completed it:
  `reached = max(last_beat, first_owed, floor(end_of_last_beat / length) * length - 1e-9)`.
  That keeps "Stop just after the seam owes nothing" and grades a completed silent pass. Both
  sweeps would need an expected-difference case. The sweep's `Player` never sits out a pass,
  which is why this case is missing from it.

### F3. Info, tell the owner. /8, /2 and /16 songs now grade on the written position
- Before Astra, any bar whose denominator was not 4 put every later note at the wrong time: in
  6/8, half the notes of a clean play were Miss. Matching windows in /8 were also half as wide,
  because they were sized from the eighth.
- This affects pure 6/8, 3/8 and 12/8 songs, and any mixed-meter song from its first such bar
  on (for example a 7/8 bar inside 4/4).
- Expect much higher grades on those songs. Their stored attempts and any best scores were
  graded on a broken clock and can't be compared with new ones. The owner may want to flag or
  reset them. The change is right and should ship.

### F4. Low. What the 240-play test proves, and its gaps
- Both arms run in **today's** binary and share the matcher, tally and report. "Identical to
  pre-Astra" really means "the song clock equals today's quarter clock", plus the reduction
  above for the quarter path. The matcher changes between bac9df9a and fixwave (2822861c,
  22d2046f, 63f775c9, 91e70ee4, and in the timing/onset files 2f958e4d, 5ceb93c3, 615d9630) are
  outside this proof. The write-up says no cross-commit build was made; that is accurate.
- Gaps:
  - Quarter meters only, by design.
  - No player sits out a pass (F2).
  - Both arms consume the same simulated engine stream, so a mis-modelled tick, pass or
    `bar_beat` field at the seam would not show.
  - Only the "loaded before Play" fence (`loaded_ns = 1`). A schedule re-pushed during playback
    without a seek is not covered.

### F5. Info. engine.rs and the seek fence
- **No new allocation, lock or blocking on the audio thread.**
  - `engine.rs:7461` reads `now_ns()` (`EPOCH.elapsed()`) once per buffer, before
    `take_seek` (an atomic swap at `engine.rs:2989`). Before Astra it was read once per tick,
    so this is fewer reads.
  - `engine.rs:7727` stamps from the buffer start, which is the right origin for
    `frame_delay_us`. Song beats move earlier by the callback's processing offset (µs).
  - `song_position` (`engine.rs:9114`) is built on the event loop, under the beat-log lock
    that was already taken.
  - The count-in (`engine.rs:7665` region) still stamps with its own `now_ns`. It is never
    logged to the grader, so that is harmless.
- The fence (`seek_song` stores the target, then returns `now_ns()`, `commands.rs:4930`) is not
  formally ordered: a clock read is not a memory fence. On x86 the clock read can run before
  the store drains, which leaves a window of nanoseconds. It only matters for a backward seek
  where one stale buffer's beats would be accepted. This is negligible, so no action. If wanted,
  have the callback publish an acknowledgement counter.

## Checked and fine
- Tempo maps: pass counting is in quarters, and `interval_ms_at` divides by the song-beat gap.
  The sweep covers tempo steps.
- Notes played past the loop end or after Stop: `beat_at_time` extrapolates, so a stray note
  after the seam still opens a pass. This is unchanged from bac9df9a, and the not-reached notes
  are not counted as misses by the tally.
- Seek past the last note, then Stop with no notes: 2 passes, pass 1 all not reached, nothing
  due. Fine.
- `measure_take_lag` (`score.rs:1639`) counts passes from the last note only, with no
  `first_owed`. With nothing owed it returns no lag, which is correct, and it is used only by
  Session Takes, which have no song clock.
