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

Every test below was run against the code with its fix taken out (job `coach-hear1b-mutants`,
log `/tmp/coach-hear1/mutants.log`: 19 of the 19 targeted tests failed, the rest passed) and
failed there; with the fix in, it passes. The phase-guard test first passed under the combined
mutants (the L3 mutant masked it); rewritten and re-run against the phase-guard mutant
(`coach-hear1b-mutants-3`, `/tmp/coach-hear1/mutants-3.log`): it fails. Every mutant was then
taken out again by hand (the tree's diff was only the tests and this file afterwards).

| Finding | Fix | Test (fails without the fix) |
|---|---|---|
| M1 jam / drill / click under a late load | `hearHold.ts`: `hearClaim`, `onHearClaimed`, `asHear`; `ipc.ts`: the eight starters claim first (table above); the hook lets go as a cut on a claim, its own `loadSong` / `setPlaying(true)` through `asHear` | `src/ipc.hearGate.test.ts`: per starter, the preview is told and the command leaves only after the release; with no hold, the same tick; the preview's own sends pass; a transport stop is never held; a hold never released costs the cap (2 s) at most. `useExerciseHear.test.tsx` "another starter claims the engine": a claim while the load is in flight answers only after the late load is cleared (two `clearSong`, no `setPlaying`); a claim while it plays sends only `clearSong` |
| M2 a send that never answers | the start deadline from the press (`HEAR_START_MS` 4 s); the stop lets go by `HEAR_LET_GO_MS` 1.5 s (queue reset, late work dropped); `whenHearFree` cap 5 s -> 2 s | "a load that never answers ... the chip works again"; "a Start that never answers"; "a stop whose clear never answers: a Session's prepare waits HEAR_LET_GO_MS at most, and no stray clear follows"; "a start whose IPC fails" (the review's untested "Start IPC fails" row) |
| M3 the Session and Songs wait | (the two awaits from hear1, kept) | `useSessionRun.hearHold.test.tsx` (the `ipc.ts` claim bypassed so the Session's own wait is what is tested); `useSongEngine.countIn.test.ts` "a song opened while a Hear it preview lets go" |
| L1 stale `isPlaying` | a Start from elsewhere, unreported, refuses a press for up to 1 s (cleared by the engine's next `isPlaying` edge) | "a Start from elsewhere the engine has not reported yet: a press is refused" |
| L2 two chips share a key | not fixed: needs a mount count per key in the context (more than a few lines); bounded by the length + 1.5 s and the floating button | none |
| L3 another key's press stops | another key's press while one plays does nothing | "another key's press while it plays does nothing" |
| L4 lost `setPlaying(false)` | the let-go deadline also ends "stopping" | "a lost transport stop: no dead chip is left once the deadline passes" |
| L5 the ALLOWED set cannot see `load_song`'s effects | covered by M1's tests (what the late load would spoil cannot be sent before the clear) | as M1 |
| Weak "never stacks" | | "a press while it is still letting go starts nothing (the phase guard, isolated)" |
| Untested "only the player's press; no coach tool" | | "the press is made by the chip alone, and nothing under src/coach can reach the hook" (a source scan) |
| Untested "every state put back" | the mocked engine has no state; what the preview could disturb is now held back by M1 | as M1 |
| Merge commit without the trailer | left (cannot be amended safely); every commit since carries it | |

## Gates (after `merge coach`; logs under /tmp/coach-hear1/)

- tsc: pass (1701; 1723 after the last fix).
- vitest, full (1726, `test-b2.log`): 52,160 pass, 10 skipped; only the known
  `TabStage.render.test.tsx` fails to load through the symlink. The first full run (1702,
  `test-b.log`) found the let-go deadline's setState after teardown (3 uncaught errors from
  `useExerciseHear.test.tsx`, plus one vitest RPC timeout under load): fixed (`mounted`), gone.
- Named files after the fix (1722, `vt3.log`): 85 pass.
- `npm run build`: pass (1703; 1727 after the last fix).
- Layout `ask-make ask-make-phone my-exercises short-window jam --workers=4` (1708,
  `layout-b.log`): 194 passed. Run before the `mounted` fix, which only changes what happens
  after the hook is unmounted.
- No Rust changed.

## Open

- L2 (two chips for one key) is listed, not fixed.
- A preview send that answers after the 1.5 s let-go deadline can still land (no Rust).
