# hear1c: the re-read's fixes for hear1b ("Hear it")

Branch `coach-hear1` (same worktree). Work list: `/tmp/coach-orch/hear1b-review.md` (H1, M1, L1 to
L5, the missing tests). Logs: `/tmp/coach-hear1/`.

| Finding | Fix | Test |
|---|---|---|
| H1 a Stop overtakes a held Start | `hearHold.ts`: `pendingClaim` (set by `hearClaim`, cleared when it settles), `hearPending()` (`null` when none waits or the call is the preview's own). `ipc.ts`: `setPlaying(false)`, `stopSpeedRamp`, `clearSong` wait on it only while a claim waits; otherwise same tick, no await, no allocation. The preview's stop sends (`setPlaying(false)`, both `clearSong`s) go through `asHear` | `ipc.hearGate.test.ts` "a Stop never overtakes a held Start": each of the eight starters then `setPlaying(false)` (the Stop lands after, the transport ends stopped); the kit audition; the ramp; `loadSong` then `clearSong`; no claim waiting: same tick; once the claim has gone: same tick; the preview's own stop and clear leave at once while a claim waits (no deadlock). `useExerciseHear.test.tsx`: the late re-clear made while a claim waits is the preview's own (`waited` empty). The old "a stop is never held" test is gone |
| M1 a late preview load lands | `useExerciseHear.ts`: with its own `loadSong` unanswered at the stop, the let-go runs `HEAR_LET_GO_MS` from that answer, `HEAR_START_MS` from the stop at most; `HEAR_FREE_CAP_MS` 2 s -> 4.5 s to stay above it. A load answering after the let-go clears itself only if `foreignSongLoads()` is unchanged (a counter in `hearHold.ts`, bumped by `ipc.ts`'s `loadSong` unless inside `asHear`) | "a load that answers late": within 4 s the claimant waits and gets no preview song; after 4 s with nothing loaded since, it clears itself; after 4 s with another song asked for, no clear. `ipc.hearGate.test.ts`: only a non-preview `loadSong` counts. "a load that never answers" now lets go at 4 s, not 1.5 s |
| L1 a toggle after the preview's unreported Start ends silent | the claim handler stops non-cut when its Start was sent and `isPlaying` is not yet true | "a claim after its Start was sent, before the engine reports it" (and the cut once reported) |
| L2 `set_jam(null)` claims | only a table with a config claims | "a jam clear-down cuts no preview" |
| L3 a throwing claimer loses the send | each claimer in try/catch, warned | "a preview that throws while letting go" |
| L4 the floating button | not code: the floating widget is its own webview with its own `hearHold`, so its `togglePlayback` never claims and its Start never reaches the main window's `onSoundStarting`. hear1b.md's "the floating button" in the coverage list is wrong. Pre-existing for the sound gate | none |
| L5 the 150 ms jam spinner during a held table | left (cosmetic) | none |
| Missing: two held starters keep order | | "two held starters keep their order on one release (arm, then toggle)" |
| Missing: positions behind a held table | | "position jobs queued behind a held table keep their order" |

## Open

- L5 (the jam's loading spinner can show while a table waits on the hold): cosmetic, left.
- hear1b's L2 (two chips for one key) is still listed, not fixed.
- A late load landing after the 4 s let-go still costs whatever `load_song` resets in Rust (the jam
  table, a ramp, a count-in); only the song slot is put back. No Rust in this leg.
- The `onSoundStarting` listeners run inside `asHear` while the preview starts (re-read Q4): safe
  today, fragile if a listener ever starts something synchronously.

## Gates

- Named vitest (4 files, 77 tests): pass (`/tmp/coach-hear1/vt-c.log`). tsc: pass.
- After `merge coach`, the RTX gates at 630540bb (`gates-rtx.sh --summary 630540bb`): sync, tsc,
  vitest (52,090 passed, 10 skipped), build, layout `ask-make ask-make-phone my-exercises
  short-window jam` in two shards (74 + 74 passed): all PASS.
