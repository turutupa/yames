# fw-pause round 2: independent re-read of `00dd3f11`

Reviewer: Claude (Opus 5.5), 2026-11-27. Read-only. The only file written is this one. Scratch builds were made in
`/tmp/fwrev` (the commit plus one probe test) and `/tmp/fwrevb` (the same, with F2, F3 and F4 reverted).

**Verdict: FIX FIRST.** F2's change brings back the W38 item 3 bug in the reverse order (seek, then Stop, then Start
in one gap). The device test `timed_transport_holds_and_resumes_inside_the_native_callback`, which pins exactly that
order, now fails. Everything else is sound.

## Gates run

- `cargo test --lib engine` on the worktree: **226 passed, 0 failed, 4 ignored**.
- Revert checks (`/tmp/fwrevb`, F2, F3 and F4 reverted together): `a_seek_posted_with_stop_and_start_between_two_buffers_is_kept`,
  `the_hold_is_refused_while_graded_or_recording_and_release_never_is` and
  `a_song_retimed_just_after_a_tick_does_not_play_that_tick_again` each **fail**, with the messages the write-up
  quotes. All five F1 tests pass with these reverts, as expected: F1 is a test gap, and its revert evidence is
  the click and song retime being disabled, which I did not repeat.
- Device test (`--ignored`, the DGX `auto_null` PipeWire sink): **fails at `00dd3f11`** ("audio transport timed
  out", at the restart `wait_for`, worktree line 13744). It **passes** with the fixes reverted. The round-2 gates
  listed "5 ignored", so this test was never run.

## 1. Real-time safety: OK

- `RetimedFrom` is a `Copy` struct of four integers built from `len()` calls. It lives on the stack and is only
  built on the buffer where a song is picked up.
- The index guards are integer compares. `if !is_playing` around `discard_seek` is a branch.
- No allocation, lock or syscall was added to the callback. The new hand-driven helpers (`pull_frames`) assert that
  the alloc counter is unchanged around each `pull_into`, and every new test passes that check.
- `HOLD_REFUSED.to_string()`, the analyzer lock and `has_score_schedule`'s inner lock all run on the command thread.

## 2. F4 index-keeping: sound

- The counts are not what decides "same piece". `piece_generation` decides it: only `set_retimed_song` while running
  and held (`replace(.., keep_position = true)`) leaves it unchanged, and `retimed_from` is only set when
  `piece == piece_generation && was_playing && !stopped`. Any `set_song_table` in the same gap bumps it, so no
  retime happens.
- The equal-counts test is only a second guard, and a reasonable one. For the same transport at a uniformly scaled
  tempo, the k-th tick or band event is the same musical event, so "k already sounded" stays true.
- A subdivision change while held changes the tick count, so the indices are re-derived.
- If rounding puts a kept-index event one frame behind the rescaled cursor, it still fires: the render loops break
  on `sample > song_pos` and fire everything at or behind it. Nothing stalls and nothing is lost.
- Residual risk, not new: `load_song(preserveTimedPosition: true)` trusts its caller to send the same piece. The
  only caller is `loadFinisher(finisher, true)`, which sends the same finisher. A caller that sent a different piece
  with that flag would already get a wrong position before this commit, so keeping the indices adds no new exposure.

## 3. F2 seek-keeping: REGRESSION (fix first)

`discard_seek()` now runs only when `!is_playing`. One atomic cannot tell a seek posted before the Stop from one
posted after the Start. When Stop and Start share a gap between buffers, a seek posted **before** the Stop now
survives:

1. `song_from_the_top!()` runs.
2. `take_seek()` at 7684 lands the stale seek.
3. It clears `song_counting_in`, so the restart skips its count-in and starts at the old place.

This is W38 item 3 again, in the other order.

- **Probe** (`/tmp/fwrev`, not committed): `zz_review_seek_then_stop_then_start_in_one_gap_restarts_from_the_top`.
  It runs `seek_song(48_000); stop(); start()` with no buffer between them, and compares that with the same steps
  plus one buffer between Stop and Start. At `00dd3f11` it fails at the first sample ("a stale seek moved the
  restart", `Some(0)`). With the F2 guard reverted it passes.
- **Device test:** it does `set_timed_transport_paused(true); seek_song(rate/2); stop(); start_headless()` and waits
  for pass 0 tick 0. That wait now times out.
- **Suggested fix:** spend the old run's seek on the command thread when the run ends. Add
  `self.song.discard_seek()` to `MetronomeEngine::stop()`; it is one store, and the engine mutex already serializes
  it with `seek_song`. Keep the callback's `if !is_playing { discard_seek() }`. A seek before Stop is then gone, and
  a seek after Start is kept. Both the F2 test and the probe above should pass. Add the probe (or a version of it)
  as a permanent test, then re-run the device test.

## 4. F3 refusal: correct, two Low notes

- **Lock order:** the analyzer is locked, read and released before the engine lock is taken. The two are never
  held together, so there is no deadlock.
- **TOCTOU (Low):** a `load_score_schedule` that lands between the analyzer read and the engine lock gets a hold
  granted while graded. The refusal is also checked only when the hold is taken. A schedule loaded, or a
  `start_take`, during an existing hold is not refused; the end-of-song test documents the `start_take` case.
  In the session, every engine call goes through one `enqueue` queue, and a timed step clears the schedule before
  any hold, so this is not reachable today. `unwrap_or(false)` on a poisoned analyzer lock fails open; acceptable.
- **UI after a refusal (Low, not reachable from the session today):** `useSessionRun.ts:1322` awaits
  `setTimedTransportPaused(true)`, and a rejection goes to `enqueue`'s catch (`console.warn`). Nothing reverts the
  UI:
  - `run.paused` stays true and `entered.paused` is already true, so the screen shows "paused" while the audio
    plays on.
  - Because the throw happens before the `try`, a tempo change queued in the same job is also skipped.
  - If it ever becomes reachable: dispatch an un-pause, or a "can't pause" notice, on `HOLD_REFUSED`, and put the
    hold call inside the `try`.
  - This commit did not change the frontend.
- **F6:** `is_timed_transport_held()` reads the odd edge count. `stop()` resets the count to 0, so the detector
  gate cannot stick after a Stop. OK.

## 5. Do the tests fail without the fixes?

Yes, for F2, F3 and F4 (see Gates). The F1 tests' claim (they fail with the click or song retime disabled) was not
re-checked. They pass with these reverts, which is expected.

## Findings

| # | Severity | Finding | Action |
|---|---|---|---|
| R1 | **Medium (fix first)** | F2 regression: seek → Stop → Start in one gap applies the stale seek to the new run and skips its count-in. The ignored device test fails. | Spend the seek in `MetronomeEngine::stop()`, add the probe as a test, re-run the device test. |
| R2 | Low | F3 is checked only when the hold is taken (TOCTOU with the analyzer read; a schedule or take started during a hold is not refused). | Not reachable today. Note it, or re-check in `load_score_schedule` / `start_take`. |
| R3 | Low | A refused hold leaves the session UI showing "paused" and skips a tempo change queued with it. | Only if it becomes reachable. Revert `paused` on `HOLD_REFUSED`. |
