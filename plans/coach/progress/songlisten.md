# songlisten: Listen on Songs (finding 21)

Base `coach` 5c3b9fb7, branch `coach-songlisten`, worktree `~/yames-coach-songlisten`.
Work order: OWNER-UPDATES 2026-11-22 20:45 PT relay, item "NEW 21"; brief NEXT-LEGS-s14.md "songlisten".

## Finding 21

- **Picture** (`~/scratch/yames-e2e/reports-after/songs-jam/03-songs-open.png`, `04-songs-attempt-playing.png`):
  Songs' transport ends in a read-only "Input off" readout; the Metronome's (`01-input-on.png`) is the
  Listen switch reading "Listening". The journey turned Listen on in the Metronome, opened a song, and the
  input was off: no "How that went", no "Go again".
- **Cause**: `useToolListen` ends the tools' coach session on any view outside `STAYS`
  (`beat drill setlist jam tools settings session`), so going to Songs ends it, and with it the input
  (`usePracticeHistory.endSessionNow` → `setListening(false)`). Songs' transport got no `listen` prop
  (`LISTEN_VIEWS` only), so it showed the readout and there was no way to turn the input on from Songs.
  The Songs review (`useSongAttempt`) only judges a pass when `listening` (the input) is on.
- **Fix**: `src/containers/songs/useSongsListen.ts` (new), wired in `MainWindow.tsx` into the Transport's
  existing `listen` prop on `view === "songs"`. The same control (`data-testid="transport-listen"`,
  role switch, words Listen / Listening / Input off). On Songs it is the input and nothing else: the
  Songs review hears and judges the pass; no tools' coach session is started (so nothing speaks during
  a pass, DESIGN "Songs: silent during a pass"), and no Tool run is written for a song.
  Rules: off by default; on only by the player's press; off by the press, by leaving Songs (Settings over
  Songs keeps it), by ten idle minutes (`LISTEN_IDLE_MS`, shared); a Path Session begun from Songs takes
  the input over (the switch lets go without turning the input off, so it cannot race the Session's own
  start; the Session's teardown ends the input as it always did). The input going off some other way
  turns the switch off. An input already on for someone else reads as on; a press turns it off.
  New tooltip `transport.listenHintSongs` ("... until you turn it off or leave Songs."), 15 locales.
- **Decision**: the tools' Listen still ends on entering Songs (its run saved as before); Songs' switch is
  pressed on Songs. Carrying the tools' coach session into Songs would run the tools' coach (mini-reports,
  model calls, voice) over song passes and save song plays as a metronome Tool run (the shape of finding 22).
- **Tests**: `src/containers/songs/useSongsListen.test.ts` (the state table, row by row);
  `Transport.test.tsx` (the switch on Songs with its hint); `tests/layout/tool-coach.spec.ts`
  "Listen on Songs" at 1440/1024/800/620, off and on; the journey `j06-songs-jam.mjs` presses Listen on
  Songs and checks it is off until pressed.

- **Layout**: at 620 (the pinch) Songs' bar, with Back to the start beside Play, ran Listen 12px
  (14 lit) past the window; `shell.css` narrows that bar's gaps to 8px under 719px (only a bar with
  both Listen and Back to the start, i.e. Songs).

## Gates

- tsc `coach-songlisten-tsc` 0; vitest `coach-songlisten-vitest` (useSongsListen, Transport,
  useToolListen, i18n coverage/locales/songs-wave, itTakeGender, parity) 417/418, the one a test
  mistake fixed and re-run `coach-songlisten-vitest2` 0; build `coach-songlisten-build` 0;
  layout `coach-songlisten-layout3` (tool-coach, songs, listen, songs-playhead, songs-review) 207
  passed, 2 skipped. Translations read back by a sonnet: 15 of 15 OK.

## Independent read (`/tmp/coach-orch/s14/songlisten-review.md`, VERDICT: MERGE AFTER 1)

- (1) MEDIUM, fixed: entering a Path Session from Songs used to let go of the input without turning
  it off, so an ungraded Session (or a tour preview) would have run with the microphone on. Now a
  Session counts as leaving Songs: the switch turns off the input it opened, and the Session asks for
  its own under its grading rule (queued behind the stop in `useEvaluation`'s serial turn). Test updated.
  Re-gated: `coach-songlisten-regate` (useSongsListen, Transport) 0, `coach-songlisten-tsc2` 0.
- (2) LOW, left: arriving from a tool whose Listen is still ending, the Songs switch can read on for
  that moment (it shows the input as it is); fixing it needs a getter on `useEvaluation`'s pending
  intent, a store change kept out of this leg.
- (3) LOW, intended: Songs' bar now takes the rules for a bar with Listen (readouts hidden under 900,
  stacked under 1200, Listen's word hidden under 1024), as every tool's bar does; the tab's cursor
  already shows the bar.
- (4) LOW, noted: an input that will not start leaves the switch on reading "Input off", as the tools'.
