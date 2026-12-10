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
