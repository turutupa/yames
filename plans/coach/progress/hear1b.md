# hear1b: the review's fixes for hear1 ("Hear it")

Branch `coach-hear1` (same worktree). Work list: `/tmp/coach-orch/hear1-review.md` (M1 to M3, L1 to
L5, the bullet table's "false" and "untested" rows). Logs: `/tmp/coach-hear1/`.

## M1: the design (written before the code)

What the preview's late `load_song` does on arrival (`build_and_install_song`, commands.rs:4674-4684):
`set_jam_table(None)`, `speed_ramp.active = false`, `count_in` reset, its song installed. What its
late `clear_song` does: drops whatever song is in the slot.

**Rejected: make the late load harmless (a generation counter checked on arrival, undone if nobody
claimed the slot).** By the time the answer arrives the damage is done in Rust: the jam table is
already gone, the ramp already off, the count-in already spent. Undoing the song (`clear_song`)
cannot give a band its table back, and a `clear_song` after a foreign `load_song` would drop the
foreign song. Without Rust there is nothing to check against on arrival. So the neighbours must
not send before the preview's load has landed and been cleared: they wait on the hold.

**Chosen: the hold is claimed at the one place every starter passes, `ipc.ts`.** `hearHold.ts`
gains `hearClaim()`: when a hold is out and the call is not the preview's own, it tells the
preview to let go (the hook listens, `onHearClaimed`, and stops as a cut: only its song goes, the
transport is the claimant's) and returns `whenHearFree()`; with no hold out it returns `null` and
the wrapper sends at once, in the same tick as before (no await, no cost to a Take). Every
`ipc.ts` wrapper whose command collides with the preview's load or clear claims first:

| Wrapper | Command | What the late load / clear would have destroyed |
|---|---|---|
| `setPlaying(true)`, `togglePlayback()` | `set_playing`, `toggle_playback` | the count-in; the preview's song plays over the click |
| `startSpeedRamp`, `startSpeedRampFrom` | `start_speed_ramp(_from)` | the ramp (`active = false`), its count-in |
| `armCountIn` | `arm_count_in` | the armed count-in |
| `jamQueue`'s table job | `set_jam` | the band's table |
| `loadSong`, `setSongRange` | `load_song`, `set_song_range` | the new song (the preview's late clear) |

That is one file and covers every caller: the metronome's Play, the floating button, Space, MIDI,
gamepad and the action dispatcher (they all reach `togglePlayback` / `setPlaying`), Drill
(`DrillView`, the dispatcher), the setlist runner, Jam (`useJamSession` through `jamQueue`), Songs,
the Session. The preview's own `loadSong` and `setPlaying(true)` go through `asHear(...)`, which
the claim lets through. The two awaits hear1 put in `useSessionRun` and `useSongEngine` stay (they
are tested now, M3).

Residual, named: if a send of the preview's never answers, the hold is let go on a deadline (M2),
and a load that answers after that can still land: no Rust means no way to refuse it.

## M2: the hold always goes

- A start deadline armed at the press (`HEAR_START_MS`): not sounding by then, it stops.
- The stop releases the hold when its clear has answered, or after `HEAR_LET_GO_MS` (1.5 s)
  whichever is first; on the deadline the hook's queue is reset (a stuck send no longer blocks the
  next press), the stuck stop's late work is dropped (no stray `clear_song`), and the chip is back.
- `whenHearFree`'s cap goes from 5 s to 2 s (a backstop: the release is due by 1.5 s).
- Worst case for a Session's Start: the view change stops the preview, so the prepare waits at most
  `HEAR_LET_GO_MS` = 1.5 s, and only when a send of the preview's never answers.

## The table

| Finding | Fix | Test |
|---|---|---|
| M1 | (to fill) | |
| M2 | | |
| M3 | | |
| L1 | | |
| L2 | | |
| L3 | | |
| L4 | | |
| L5 | | |
