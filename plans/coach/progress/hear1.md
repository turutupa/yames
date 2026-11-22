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

## Built (as planned; no Rust, no `ipc.ts` change)

- `src/session/hearHold.ts` (new): `holdHear`, `whenHearFree(5 s cap)`, `hearHeld`.
- `src/containers/main-window/hooks/useExerciseHear.ts` (new): the hook. `HEAR_VIEWS` = today,
  paths, progress; `HEAR_BOUND_MS` 1.5 s; sends as `useListenDemo` (gate on, `loadSong`,
  `setSongMix`, `setPlaying(true)` flagged as its own for the sound gate, gate on again); stop sends
  `setPlaying(false)` + `clearSong` in the same tick (only `clearSong` when a foreign Start cut it),
  then a second `clearSong` if a load answered after the first, `liftGate`, the hold let go.
- `src/containers/coach/exerciseHear.ts` (new): the context (`chipFor`, `press`, `leave`); outside
  the provider nothing is offered. `HearItChip.tsx` (new): the chip; a double click's second click
  and a held Enter's repeats are not presses; leaving the screen while it plays stops it.
- `MainWindow.tsx`: the hook mounted once, the provider around the window (inputs: `isPlaying`,
  `view`, `sessionRun.run.phase !== "idle"`, `jamTakes.recording`, `instrument`).
- `AskToolTurn.tsx`: `MakeChips`: "Hear it" first in the preview's chip row (the Exercise rebuilt
  from `proposal.args` with `makeFrom`, at `summary.startBpm`); once the proposal is answered only
  a chip still playing stays, as "Stop".
- `MyExercises.tsx`: "Hear it" first in a row's buttons (`my-exercise-hear`).
- `useSessionRun.ts` (the Take's prepare) and `useSongEngine.ts` (a new song's load):
  `await whenHearFree()` before `loadSong`.
- Locales: `coachTools.make.hearIt` / `hearStop` in fifteen.

## Held to, and the test for each (`useExerciseHear.test.tsx` unless named)

| Held to | Test |
|---|---|
| Cannot start during a Take | "cannot start during a Take: a press where it is not offered sends nothing"; not offered with a Session open or a jam take written |
| Not offered while anything sounds | "not while the click (or anything) sounds ..."; "nowhere that holds a song, a band, a Take or a tool" |
| One press stops | "one press stops it: the transport and the song go back to back, then the gate"; a press while loading stops it with no Start sent |
| Leaving stops | "leaving the screen stops it, and so do a Session opening and a jam take starting"; "the chip leaving the screen stops it"; "unmounting stops it"; `askMake.test.tsx` "gone from the screen, it stops" |
| Nothing stored, recorded; the microphone untouched | "plays the pass once ...": every send is in the allowed set (no store, schedule, input or recording command) |
| Ends by itself | the song's end (`jam-ended`); the transport stopped from elsewhere; the bound of its length + 1.5 s |
| A second press never stacks | "while it plays every other chip is absent, and a second press never stacks a second playback"; `askMake.test.tsx` double click |
| A Start from elsewhere wins | "a Start from elsewhere is not stopped: only the preview's song goes" |
| The next screen's load waits | "the next screen's load waits until the preview's clear has answered" |
| The chips | `askMake.test.tsx` "Hear it" describe (first in the row, the Exercise and 60 BPM handed over, absent outside the provider, Stop, gone once answered); `MyExercises.test.tsx` "Hear it on a row"; layout: `my-exercises.spec.ts` (two chips, a press, Stop, the other row's chip away, it fits), `ask-make-phone.spec.ts` (first chip is "Hear it") |

## Decisions and open points

- Offered on Today, Paths and Progress only (not over Settings, the tools, Jam, Songs, a
  Session): the only screens where nothing holds the engine and no hook keys a recording on
  `isPlaying` (`useJamTakes` writes a jam take whenever Jam is on screen and playing).
- The preview plays at the Exercise's starting tempo with the click and one bar of count-in, as
  the Session's Watch does; no band (My exercises have none).
- Residual edge, named: a press, then Jam within the ~100 ms of `load_song`: the preview's load
  can take the jam's table away (the same edge the Session's Watch demo has); the jam queue is
  not touched.
- Two chips for the same recipe on screen at once (Ask's preview and its own row): one leaving
  stops the other's preview. Rare; left.
- In the shot harness `set_playing` outside a Session does not move `isPlaying`, so the layout
  test sees "Stop" until the second press (or the bound) rather than the transport.

## Gates (job ids; logs copied under /tmp/coach-hear1/)

- tsc: pass (1512, 1528).
- vitest, the three named files: pass after the hook's test loads the song builder first (1555).
- `npm run test` (after `merge coach`): 52,108 pass, 10 skipped; only the known
  `TabStage.render.test.tsx` fails to load through the symlink, plus 3 vitest RPC timeouts under
  load (1581, `test.log`).
- `npm run build`: pass (1582).
- Layout `ask-make ask-make-phone my-exercises short-window` (1600, `layout.log`): 84 pass, 17
  failed, every one a 30 s timeout in one cluster under ten workers on a loaded machine (the same
  scenes passed in Ember); `--last-failed` (1636): 17 of 17 pass.
- No Rust changed: `npm run test:rust` and the probe's pairs are not owed by this leg.
