# w3-attempt, logic half (state machine, hook, keys, persistence)

Branch `w3-attempt`. Design: `w3-attempt-design.md` (v2 wins). The UI agent builds on these commits.

## Commits

- `4fe8eb8856` runner + ladder + planner: practice tries (`takeAbandoned`), the stepper under the ladder, `climbFrom`.
- `1381483e21` `session/chosenTempo.ts`: the remembered tempo; `yourTempo` reason in 15 locales; Ask's `set_tempo` uses the runner's step.
- `f01feaf6c0` useSessionRun: stops the player asks for are dropped; one-press Restart; K = Stop in a Take; `actions.pedal`; Space rule for `.session-transport button`.
- `f99791c68a` `raisesCleanTempo` pulled out and tested: a learning-tempo clean Take never lowers the clean tempo and passes nothing.
- (next commit) cleanTempoRows source check follows `raisesCleanTempo`; this report.

## API for the UI

Hook return (`useSessionRun`):
- `tryLine: TryLine | null`: `{kind:"try", bar, of, heardPct (0..1|null), lean ("early"|"late"|null)}` or
  `{kind:"suggestSlower", bpm, to, tries}`. Ready screen only. Null in the count-in / bar 1 / after a Start.
- `rememberedTempo: number | null`: the step started at a tempo the player set last time.
- `tempoCaption: TempoCaption | null`: `{kind:"learning", passAt, remembered}` | `{kind:"below", passAt, clean, remembered}` |
  `{kind:"passTempo", clean, remembered}` (`remembered` only while the stepper is still on it).
- `nudges`: `tempoNudges(run, exercise)` (`slower`, `faster`, `slowerWhy`, `fasterWhy`).
- `actions.restart` (R / Restart button): ready starts, playing drops + count-in, result again, timed restart.
- `actions.togglePause` (K): in a Take = Stop. `actions.pedal(gesture)`. `actions.go/goKey` unchanged (playing: Stop).
- `big.kind` unchanged (`endTake` while playing, etc.); labels are the UI's.

Runner (pure): `tryLine`, `tempoCaption`, `tempoStep`, `learnsBelowLadder`, `pedalActionFor`, `leanOfDeviations`,
`TRIES_BEFORE_SLOWER`, `RunState.lastTry` / `tries`. Ladder: `tempoBelow`, `tempoAbove`, `hasTempoBelow/Above`,
`climbFrom`, `LEARN_STEP`, `LEARN_FLOOR`.

CSS contract: put the cluster's buttons (stepper − / +, Next / Restart, play slot) inside an element with class
`session-transport`; Space / Enter on any `.session-transport button` is the Session action (`hotkeys.ts`).

## Decisions that differ from or sharpen the brief

- Dropped vs counted is decided by the player's intent (`stopAsked`), not by `playedOut`: the engine emits
  `state-changed` (not playing) before `jam-ended`, and the jam-ended listener goes with `playing`. A stop the
  engine makes by itself is scored as before. A stop from outside the app's actions (an audio-device failure) is
  therefore still scored (as today), possibly `tooShort`.
- The remembered tempo lives in `localStorage` (as the brief says), not the settings store, so the coach's
  `play_exercise` reads it synchronously. In vitest happy-dom has no `localStorage`; it reads as nothing chosen.
- A count-in stop is not a try (no count); a bar-1 stop is a try but has no line.
- `lastTry` stays across a tempo change (it carries its `bpm`); `tries` resets.
- Loops: a min guard only (a loop under the ladder plays at the Take's tempo); on the ladder unchanged.
- A comeback's easing (`eased`) now never goes above the tempo it eases (a learning tempo would have gone UP).

## Grading / planner changes, and honesty

No grade rule changed: a Take at 60 on an 80 ladder is graded with the same pass mark, `cleanBpm` 60, never
`passesExercise`; the stored clean tempo stays the fastest (`raisesCleanTempo`, `MAX` in the store). What
changed: stopped Takes are no longer saved (they could not pass anything as a stop, and could previously pass
with 8 clean bars then Stop: now only a whole Take can), and a pass under the ladder climbs 10 instead of
jumping to a rung. On the ladder every existing planner test is unchanged.

## Left for others

- Hotkey descriptions (settings.json, 15 locales) for K / R / the pedal still describe the old behaviour.
- All labels and the layout: the UI agent.

## Gates

- `tsc --noEmit`: clean.
- Full vitest (job 9073, on the tree after `f99791c68a`): 578 files passed, 1 failed (`cleanTempoRows.test.ts`, a
  source check pinned to the inline `raised` expression), fixed deliberately in the next commit and re-run green
  with `grade.test.ts` and `focusedEnter.test.tsx`. 54867 tests passed, 20 skipped.

# w3-attempt, UI half (the transport cluster, the ready band, scenes, tests)

Built to the approved mocks (`fw-shots/w3-attempt/mocks/SPEC.md` pass 4) and design v3. Branch `w3-attempt`.

## What is built

- `TransportCluster.tsx` (memo, primitive props) drawn from `transportModel.ts` (pure: `takeTransport`,
  `timedTransport`, `loopTransport`, `captionText`), props built by `hooks/useTransport.ts` with
  `useStableHandlers`. Used by TakeScreen (Neck / Tab), RunwayTakeScreen, ResultScreen, NoCatchScreen,
  UngradedResultScreen, TimedScreen and LoopScreen, inside a bottom band `.session-dock` (sticky at the page's
  bottom padding on a desktop; on a phone the cluster is `position: fixed` to the screen and the page reserves
  240 px, 148 px for the slim block while a Take, the scoring or a loop runs).
- Second slot: Next (kicker + title, tooltip "Next: <title>", phone "Next →") / Restart / empty (keeps its 220 px).
  600 ms guard (aria-disabled, `data-guard`) when it turns from Restart into Next, through scoring's empty slot too.
- Stepper `session-tempo-stepper`, − / + `session-slower` / `session-faster`, `aria-disabled` (never `disabled`),
  the number in a 3ch tabular box; locked (faded, focusable) while a Take runs or is scored.
- Play slot `session-play-slot`: the same button element across ready → playing → practice try; its label shrinks
  to fit one line (`useFitOneLine`, floor 16 px), never an ellipsis. Icons play / stop / pause / busy.
- Note line (reserved 24 px row on a desktop): the counts line, the practice try ("Practice try · stopped in bar 3
  of 10 · 83% of notes heard · mostly early · not counted"), three tries with `try 75?` (`session-try-slower`: one
  step down, then focus on the play slot), the warm-up's `Next: <title> →` (`session-next-link`), the loop's how.
- Caption: first rung / floor (from `nudges.slowerWhy === "floor"`) / learning / below (+ clean) / pass tempo (+ clean)
  / remembered / "Suggested 90 · stay at 80" (`session-stay-tempo`) / timed / loop. "− for a learning tempo" is
  dropped while a Take runs or is scored (v3 item 2).
- Test ids as v3 item 3 (`transportModel.test.ts` pins each state's).
- Scoring: a Take played to its end stays on its own screen, frozen (`data-phase="playing"` + `data-scoring`, so
  every running-Take rule and the zoom guard hold it), "Listening back…" over the picture, the play slot disabled
  "Scoring…". `ListeningScreen` only remains for a Take with nothing loaded.
- Results: the result's own secondaries (Up to N, the loop, the eyes' Take) stay in the result column; Go again,
  Next and the tempo are the cluster's. Header (v3 item 1): "Passed · exercise done" when `passesExercise`,
  "Clean at 80 BPM" for a clean Take under the pass tempo.
- Ready band (card #188): the compact coach note (3 px rule, 20 px headline, 32 px chips), one line
  "Hand: … · HOW ⌄ · WHY ⌄"; HOW and WHY open as a strip over the band (≤ 84 px, full band width); WHY open the
  first time an Exercise is met (`localStorage` "session.whySeen" by Exercise id), Escape closes it first (capture
  listener), Start / Space close it (it unmounts with the ready note). At D the reasons are inline and WHY is gone.
  "Listening. Play a note to check." (ReadyInput) is in the header's meta line, Neck/Tab and Runway alike.
- The Runway's ready screen follows the same band (its coach note out of the top row; HOW holds "The runway starts
  with the Take…" and the how-to). "Skip this" left the Session bar.
- Strings: `session.transport.*` (+ `session.transport.why`, `session.result.decidedDone/decidedClean`) in all
  15 locales (plurals: counts, tries). Retired: `session.run.playTake`, `endTake`, `goAgain`, `goAgainUp`,
  `playUngraded`, `session.result.moveOn`, `session.timed.skip`, `session.ask.graded` (removed from
  `src/test/parity/locale-keys.en.json`). `bigLabel` (the coach's "what next" answer) follows the new labels.
- Scenes `w3a-*` (src/shots/scenarios.ts) + driver: `tempo` presses, `remembered` (seeds `session.chosenTempos`),
  `practiceTry` / `threeTries` (Stop pressed in bar 3 / bar 2 through the real hook path; the mock paces the Take
  with `__SHOT_TAKE_PACE_MS__`), `scoring` (`__SHOT_HOLD_GRADE__` holds `close_open_segment` and
  `clear_score_schedule`), `timedPaused`; `?view=` on any Take scene.
