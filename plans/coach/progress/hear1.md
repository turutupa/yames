# hear1: "Hear it" for an exercise's preview (progress)

Branch `coach-hear1`, from `coach`. Brief: `plans/tasks/coach/NEXT-LEGS-s7.md` section hear1;
`t2c-make-exercise-tool.md` item 2; mock 17 (chip "Hear it" first under the proposal).

## The plan (written before any code)

### How an Exercise is heard today, inside a Session

- **Watch with Sound** (`src/containers/session/hooks/useListenDemo.ts`) and the demo half of
  **"Hear bar N"** (`useHearBack.ts`) both play the Exercise as a *song* on the engine:
  `buildListenDemo(take)` (`src/session/listenDemo.ts`, pure) writes one pass of the notes out as a
  `SongScore` with a `synth` guitar track (`guide: true`), the Take's band and click under it, one
  bar of count-in. Then, in the Session's one engine queue (`useSessionRun`'s `enqueue`):
  `setPlaying(false)` -> `clearScoreSchedule()` -> `setListenDemo(true, {lengthMs})` ->
  `buildTransport(score, range, {loops: false, countInBars})` -> `loadSong(transport, backing)` ->
  `setSongMix(mix)` -> `setPlaying(true)` -> `setListenDemo(true)` again (deadline from now).
  End: `onJamEnded` (the transport stops itself on its last bar line), the second press, leaving
  the ready screen / the view, a new pattern, unmount: `setPlaying(false)` -> `clearSong()` ->
  `liftGate(tail)` (`setListenDemo(false)`). `active` stays up until `isPlaying` is false, so the
  Session never reads the demo's edges as a Take's. `useHearBack` adds `onSoundStarting`
  (`src/soundGate.ts`): a Start that is not its own cuts it, and then it does NOT send
  `setPlaying(false)` / `clearSong` (the transport is the foreign Start's).
- **Rust under them** (all existing commands, no change): `load_song` compiles the table on a
  blocking thread, starts the synth renderer, `set_jam_table(None)` + `set_song_table(Some)`, and
  resets `speed_ramp.active` and the transient `count_in` (both idle when nothing plays).
  `clear_song` (sync) drops the table and joins the renderer on the command thread. `set_playing`
  (sync) is the transport. `set_listen_demo` is a flag: onsets the input hears are dropped before
  the analyzer while it is up; it opens nothing.
- **What the Session owns that a preview outside it lacks**: the engine queue (`enqueue`), a
  `TakePlan` (`pathId`, `exercise`, `bpm`), the player's lineup and band volume, the ready-screen
  gate (`ready`, `shown`), and the knowledge that nothing else holds the engine's song slot.

### What sounds outside a Session, and who reacts to `isPlaying`

- The engine's song slot is written by the Session (`useSessionRun`), Songs (`useSongEngine`,
  only while the mode is `songs`; it clears on leaving), and the jam's table by Jam (`set_jam`,
  `null` on leaving Jam). On Today, Paths and Progress nothing is loaded: the plain click only, and
  the floating play button can start it.
- App-wide hooks keyed on `isPlaying`: `useJamTakes` writes a jam take when `view === "jam"` and
  playing (a recording: so never on Jam); `useToolCoach` / `useToolListen` only in the tools;
  `useSongEngine` holds its range while playing (Songs only); `useTabRouting.setView` sends
  `setPlaying(false)` when the view changes while playing; the rest is visual (ThemeEffects, the
  downbeat pulse) or the Android keep-awake. Practice history starts only from Listen or a Session,
  never from `isPlaying`.

### The doors considered

1. **A new Rust "preview" voice** (play notes without the transport): a change in the engine's
   callback / mixer. Out of bounds: not built.
2. **Go through a Session** (open a mini-Session on the Exercise and press Watch): a view change,
   a plan, a run phase; far from "one press, plays once, nothing stored" and it moves the player.
3. **The Session's own demo path, from an app-level hook** (chosen): `buildListenDemo` +
   `loadSong` / `setSongMix` / `setPlaying` / `setListenDemo` / `clearSong`, the same sends in the
   same order as `useListenDemo`, from one hook mounted once in `MainWindow`
   (`useExerciseHear`), given to the chip in Ask and the button on a My-exercises row through a
   React context. **No Rust change, no new `ipc.ts` wrapper, no engine callback / scheduler /
   queue change.**

### Why door 3 cannot disturb a Session, a tool, a jam or a song

- **Offered only where nothing holds the engine**: the view is Today, Paths or Progress (Settings
  over them is a different screen: leaving stops it); no Session is open (`run.phase !== idle`);
  no jam take is being written; nothing is sounding (`isPlaying` false) unless it is this preview.
  So the click, a band, a song, a Take, a Session's ready screen: the chip is absent.
- **One instance**: one hook for the whole app; while a preview plays every other chip is absent
  and its own chip says "Stop". A press on it stops; a press while it is starting stops too; a
  press never starts a second one.
- **Ends**: the song's own end (`jam-ended`), a bound of its length + 1.5 s, its chip, any change
  of view, a Session opening, the transport stopped by anything else (`isPlaying` true -> false),
  a Start from elsewhere (`onSoundStarting`, not its own), unmount.
- **The stop's sends are issued back to back** (`setPlaying(false)` and `clearSong()` in the same
  tick, both sync commands, run in order on the main thread), so they are on the wire before the
  next screen's own loads (Songs' load is a timer away; the Session's prepare is behind a dynamic
  import). A Start from elsewhere: only `clearSong` is sent (never `setPlaying(false)`: the
  transport is theirs), and since it is offered only on Today / Paths / Progress, the only Start
  there is the plain click, which `clear_song` leaves alone.
- **The in-flight edge**: a press, then a view change before `load_song` has come back (it is an
  async command). A hold (`src/session/hearHold.ts`, module state like `scheduleHold.ts`) is taken
  at the press and let go once the stop's `clearSong` has answered; the two song writers outside a
  jam await `whenHearFree()` before their `loadSong` (the Session's prepare, Songs' load). Free, it
  resolves at once (no cost); capped at 5 s.
- **If Start is pressed in the Session while a preview sounds**: it cannot be in the same moment.
  The Session is a view (`session`): opening it changes the view, which stops the preview
  (`useTabRouting` already sends `setPlaying(false)`; the hook sends `setPlaying(false)` +
  `clearSong` at once); the Session's prepare waits on the hold before loading the Take's song. A
  Start pressed later finds the preview gone.
- **Jam**: Jam's table is pushed through `jamQueue`; `load_song` takes the jam table away. A
  preview's `load_song` landing after a jam table (press, then Jam within the load's ~100 ms) is
  the residual edge, the same one the Session's Watch demo already has; named, not built around
  (the jam queue is not touched).
- **Nothing stored, recorded, or heard as the player**: no store write, no schedule for the scorer
  (`clearScoreSchedule` is not needed: none is loaded outside a Session, and none is sent), no
  practice session, the input untouched (`setListenDemo(true)` is the engine's flag that what the
  input might hear is not the player; it opens nothing, and it is lifted at the end).
- **The voice**: `setPlaying(true)` cuts the coach's spoken line (the sound gate), as any Start.

### What is built

- `src/session/hearHold.ts`: the hold.
- `src/containers/main-window/hooks/useExerciseHear.ts` (+ test): the hook; `exerciseHear.ts`
  (context, the type, `useExerciseHearChip(key)`).
- `MainWindow.tsx`: mount it, provide the context.
- `AskToolTurn.tsx`: "Hear it" first in the preview's chip row (the recipe rebuilt from the
  proposal's `args` with `makeFrom`, at the summary's start tempo).
- `MyExercises.tsx`: "Hear it" on a row.
- `useSessionRun.ts` (prepare) and `useSongEngine.ts` (load): `await whenHearFree()`.
- Locales: `coachTools.make.hearIt` / `hearStop` (or the row's file) in fifteen.
- Tests per held-to item (below).

## Held to, and the test for each

(filled in as built)

## Gates

(filled in as run)
