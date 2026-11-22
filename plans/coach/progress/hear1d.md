# hear1d: the third read's fixes ("Hear it")

Branch `coach-hear1` (same worktree). Work list: `/tmp/coach-orch/hear1c-review.md` (M1, M2, M3,
L1, L2, L3, the missing tests). Logs: `/tmp/coach-hear1/`, job logs under `~/scratch/jobq/`.
TypeScript only; no Rust.

| Finding | Fix | Test (mutant run that failed without it) |
|---|---|---|
| M1 a late preview load lands after the 4 s let-go (on a Session's song, a jam) | `useExerciseHear.ts` `stop()`: with its own load unanswered, no `HEAR_START_MS` timer; the chain lets go after the load answers and is cleared (`HEAR_LET_GO_MS` from the answer guards the chain); `HEAR_LOAD_BACKSTOP_MS` = 14 s for a load that never answers. `hearHold.ts` `HEAR_FREE_CAP_MS` 4.5 s -> 15 s, kept above it | "M1: a Session's prepare opened after the stop waits for the preview's slow load and its clear, past HEAR_START_MS"; "M1: a load that never answers holds the starters to the backstop, then each held claim runs once, in the order made"; `ipc.hearGate` "M1: a hold never released: at the cap every held call runs once, in the order it was made". Updated: "a load that never answers ..." and the two "answering after the backstop" tests. Mutant `coach-hear1d-mut-m1` (timer back to `HEAR_START_MS`): 4 fail |
| M2 a second preview while the first's load is unanswered | `press` refuses and `chipFor` offers nothing while `loadInFlight` is set (`loadBusy`) | "M2: no second press while the first preview's load is unanswered, even after the let-go; offered again once it answers". Mutant `coach-hear1d-mut-m2`: 2 fail |
| M3 another screen's load in flight takes the preview's slot | `hearHold.ts`: `noteSongLoad()` now returns a settle function and counts `foreignInFlight` (not inside `asHear`); `songLoadsInFlight()`, `onSongLoadsInFlight()` (told on 0->1 and 1->0). `ipc.ts` `loadSong`: settle in a `finally` (answer or failure). Hook: same `loadBusy` refusal; it subscribes only while the chip is offered, and asks a render only when the busy value differs from the last render's, so never during a Session or a jam take | "M3: another screen's song load in flight: no chip, no press; offered again when it answers"; "M3: a load going out during a Session renders nothing"; `ipc.hearGate` "M3: ... in flight until it answers", "... until it fails", "the preview's own load is not counted". Mutants `coach-hear1d-mut-m3` (hook, 1 fail), `coach-hear1d-mut-l2r` (render guards removed, 1 fail), `coach-hear1d-mut-ipc` (no settle, 2 fail) |
| L2 the floating widget's Play during the preview's load is taken over | the transport effect: `isPlaying` true before `startSent` is a foreign Start -> `stop({ cut: true })` | "L2: the transport starting before its own Start was sent (the floating widget's Play) cuts it". Mutant `coach-hear1d-mut-l2r`: fails |
| L1 a held Start then a held Stop sends both | `hearHold.ts`: `hearPending(stops)` marks the waiting claim when the caller is `setPlaying(false)`; `hearSuperseded(claim)`. `ipc.ts` `setPlaying`: after `await held`, a Start whose claim was marked is not sent. Only inside the held branch: with nothing held the path is the same null check and the same-tick send | `ipc.hearGate` "L1: Start, Stop, Start held ...", "L1: only a Stop drops a held Start ...", "L1: with nothing held, a Start and a Stop both leave in the same tick"; updated: the kit audition and the `setPlaying(true)` row of the H1 loop (now only the Stop is sent). Mutant `coach-hear1d-mut-ipc`: 3 fail |
| L3 starters not gated | written below | none |

The existing same-tick tests ("with no preview out, X leaves in the same tick" for all eight,
"with a hold out but no claim waiting, the Stops leave in the same tick", "once the claim has gone")
pass unchanged.

## What the player sees while a held Start waits

The Play button reads `isPlaying` from the engine's own state events (`useMetronome`,
`onStateChange`), never optimistically, and the held `set_playing` / `toggle_playback` has not been
sent: the button shows stopped until the Start is on the wire and the engine reports it. Normally
that is a few ms (the preview's clear). With the preview's own load slow, it is until that load
answers, 14 s at the most.

## L3: why `play_take`, `hear_take`, `start_playback`, `tts_speak` are not gated

- None of them is touched by what a late preview `load_song` / `clear_song` resets (the song slot,
  the jam table, a ramp, a count-in), so the hold has nothing to protect for them: the gate exists
  for sends a late preview send would spoil.
- `play_take`, `hear_take` (a recorded take) and `start_playback` (a recording's playback) are
  reached only from Songs, a Session's review and the Jam, which are not Today/Paths/Progress:
  going there stops the preview first, so at most its let-go overlaps them.
- `tts_speak` is the coach's voice, not the transport; the sound gate already orders it after a
  Start (a Start cuts the voice), and gating it would put a wait in front of speech.

## Open (residuals, named)

- **A load that never answers** keeps "Hear it" absent until the app restarts (M2 refuses on
  doubt), and its answer after the 14 s backstop could still land on another song: the
  interleaving of the review's M1, at 14 s instead of 4 s. The proper fix is a load token in Rust
  (`load_song` refusing a stale one), outside this leg.
- **L2's window**: when the widget's Play comes during the preview's load, the preview's song is
  installed when that load answers and cleared at once after it by the chain: on a running
  transport it can sound for one IPC round-trip. Same Rust token would close it.
- **L1 covers `setPlaying` pairs only.** A held `togglePlayback` followed by another toggle sends
  both (a toggle's meaning depends on the engine's state at arrival), so a player pressing Play
  twice while a held Start waits gets a Start and a Stop back to back.
- **M1 edge**: a load answering in the last ~1.5 s before the backstop: the claim's cap (15 s from
  the claim, which is at or after the stop) could fire before the chain's clear. Not seen in tests.
- From hear1c, unchanged: L5 (the jam spinner during a held table, cosmetic), hear1b's L2 (two chips
  for one key).

## Gates (DGX queue)

- tsc `coach-hear1d-tsc1` pass (before the mutants); vitest `coach-hear1d-vt1` (4 files, 88 tests)
  pass.
- Mutant runs (each failed as listed above): `coach-hear1d-mut-m1`, `-mut-m2`, `-mut-m3`,
  `-mut-l2r`, `-mut-ipc`.
- After the mutants were reverted, at aba4c6d8: tsc `coach-hear1d-tsc2` pass; vitest
  `coach-hear1d-vt2` (hearGate, useExerciseHear, useSessionRun.hearHold, soundGate: 88 tests) pass;
  `coach-hear1d-vt3` (every `src/ipc.*` test file: 71 tests) pass.
- Layout `ask-make ask-make-phone my-exercises` (`--lock coach-layout`): `coach-hear1d-layout3`
  (`--workers=2`) 13 passed. The two runs before it failed on the machine, not the change:
  `coach-hear1d-layout` (another server answered on port 5585) and `coach-hear1d-layout2` (load
  average 43 on 20 cores, every failure a 30 s timeout waiting for a scene to build); the same
  commit passed all 13 with two workers.
