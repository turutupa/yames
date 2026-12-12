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

## Rects, built (probe runs before the queue stalled; mock in brackets)

| Window | Play slot | Second slot | Stepper | Same in every state? |
|---|---|---|---|---|
| 1280x720 | 913, 603, 340, 66 (914, 604) | 465, 614, 220, 44 (466, 615) | 717, 614, 180, 44 (718, 615) | yes: 8 scenes x Runway/Neck/Tab |
| 1440x900 | 1073, 783, 340, 66 (1074, 784) | 625, 794, 220, 44 (626, 795) | 877, 794, 180, 44 (878, 795) | yes: 17 scenes x views |
| 2560x1440 | 2193, 1323, 340, 66 (2194, 1324) | 1745, 1334, 220, 44 (1746, 1335) | 1997, 1334, 180, 44 (1998, 1335) | yes |
| 412x915 | 16, 843, 380, 60 (same) | 16, 791, 192, 44 (same) | 232, 791, 164, 44 (same) | after the fixed-block change; one run still showed 31, 842, 350 in some states (see hand-over) |
| 360x640 | 16, 568, 328, 60 (same) | 16, 516, 154, 44 (same) | 194, 516, 150, 44 (same) | as 412 |

The desktop 1 px is the app's own window frame (the page starts at x 1, y 39), not in the mocks.
Same box (Neck view, `.session-body > .practice-neck` height): 1280x720 ready 317 / playing 315 / scoring 315;
1440x900 525 / 523 / 523; 2560x1440 900 / 900 (the ready one 27 px higher before neck2's centring was extended to
every phase in this leg, `session.css` the `margin-block: auto` rule in the D block). The loop's box is ~29 px shorter
(its own header).

## Existing tests changed (deliberately)

- unit: `coachKeys.test.ts` (the "what next" answer quotes the new labels), `oneTake.test.ts` (decidedClean; two
  new cases), `useSessionRun.input.test.tsx` / `.preview.test.tsx` (labels without a tempo). Untouched and green:
  `TempoNudges.row.test.tsx`, `sessionBarParts.test.tsx`, `focusedEnter.test.tsx`, `localeKeys.test.ts`,
  `SessionView.zoomContract.test.ts` (its literal stays). New: `transportModel.test.ts` (20), `TransportCluster.test.tsx`
  (11; the memo test fails with memo taken off, checked).
- layout: `grading.spec.ts` (the ask stacked on a desktop, halves on a phone; no tempo), `session-polish.spec.ts`
  (the input line on the first screen in the header; the bar's last control is Ask now), `tour.spec.ts`,
  `coach-loop.spec.ts` (the loop's how is the note line; key hints after a label), `session.spec.ts` (runway-later is
  in HOW), `short-window.spec.ts`, `phone-learning.spec.ts` (what rides with Start: the stepper and Next),
  `scale.spec.ts` (`.session-actions` → the cluster), `smooth.spec.ts` (TransportCluster renders 0 times during a
  Take and a loop), `w3-neck2.spec.ts` (the same box un-fixme'd, at 2560, 1440x900 and 1280x720). New:
  `transport.spec.ts`, `w3-attempt-shots.spec.ts` (skipped unless `W3_ATTEMPT_SHOTS_DIR`).
- e2e (not runnable here): `run.mjs`, `journeys/flows.mjs` (`clickNext`), `harness.mjs` (`readyBpm`), `j01`, `j02`,
  `j08` read the tempo from the stepper and press the cluster's Next / Stop.

## Shared files touched

- `src/styles/session.css`: appended blocks only ("w3-attempt: the bottom band and the transport cluster", the
  compact ready note, phone and mid-width rules), plus one edit inside the neck2/scale D block: the rule
  `.main-window:not(.is-mobile) .session-body[data-phase="playing"] > .practice-neck { margin-block: auto }` now
  lists every Take phase (v3 item 5). `phone-learning.css` untouched (its #187 guard works with the stepper's id).
- `src/shots/mockIpc.ts` (pace, beat counter, grade hold, `?view=`, the remembered-tempo seed), `src/shots/main.tsx`,
  `src/shots/scenarios.ts`, `src/containers/onboarding/tour/stops.ts` (121, 132, 137), `src/test/parity/locale-keys.en.json`.

## Hand-over (the DGX queue stalled behind #10068, 109 GB, for 2 h+; nothing below has run)

Queued, in order: `yames-w3-attempt-ui-gates-1` (the phone probe, then transport, coach-loop, coach-session,
grading, neck*, phone-*, scale, session*, short-window, smooth, today-*, tour, w3-neck2*), `yames-w3-attempt-ui-vitest-1`
(full vitest), `yames-w3-attempt-ui-shots-1` (the after/ PNGs into fw-shots/w3-attempt/after). Read with
`job logs <name> -n 400`.

Next steps:
1. gates-1: the first transport run (`yames-w3-attempt-ui-transport-1`, before the last fixes) had 104 passed /
   35 failed: desktop misses were entrance animations caught mid-scale (now settled before measuring); phone
   rects at x 31 (the sticky block in the page's 14 px gutter: now `position: fixed`; the probe at the top of
   gates-1 lists any ancestor that would make `fixed` page-relative, `rects.jsonl` field `cb`); the loop and
   scoring stage under the phone block (page padding specificity raised; scoring drawn as playing); "exactly one
   BPM on a phone Take" failed twice (not yet diagnosed: read which test ids the spec lists).
2. `scale.spec.ts` ready-neck pins: re-baseline 250 @1280x800 and 309 @1440x900 to what gates-1 measures (the
   approved same-box change; 1440x900 measured 525 in the probe). The 1700x900 / 2000x900 "as wave3" checks compare
   with the cap removed on the same build, so they should hold; if not, re-baseline them the same way.
3. After shots: compare each `after-*.png` with its `mock-*.png` and write "Built vs mocks" below.
4. Not built yet: a played-out warm-up scene (`timed-ended`; the timed clock has no fast-forward in the harness);
   the phone ask's "Start take" + small "graded" two-line label (it shrinks "Start take · graded" to one line now).
5. Then the whole `npm run test:layout` once, and report every failure with whether it is this leg's.

## Built vs mocks (so far, from the probe pictures)

Deliberate:
- No BPM in "Next" for a one-step Session: the harness's five-minute plan has one Exercise, so Next reads
  "Finish the Session" where the mock's sample plan has "Spider walk, two strings" (data, not layout).
- The sample ladder: the harness's Exercise's first rung is 70, so ready at 80 shows "Passes at 100 BPM · clean
  so far 70" where the mock's sample (first rung 80) shows the first-rung caption; three tries offer "try 70?".
- The coach's "what next" answer (Ask) now quotes the new labels ("Go again. Because …"): the tempo it used to
  carry ("Go again, up to 85 BPM") is in the stepper. For the owner: say if the answer should name the tempo again.
- The play slot keeps keyboard focus after a practice try (the mock's "focused" variant); a fresh ready screen in
  the harness can show the focus ring because the harness clicked Start before.
Open (to check in the side-by-side): the Runway ready screen's top row (kicker/title/purpose and BPM right-aligned)
differs from the mock's info row (BPM left, pass mark, Listening); the result column at 1280x720 can scroll under
the sticky cluster (the mock overlaps there too).

## Check for the neck leg (asked)

With the band holding the ready note, the Neck view's box is the Take's (525 vs 523 px at 1440x900, the same top),
and w3-neck2's guards say the frets framed already match. Nothing found that needs `src/stage3d` (the camera) for
the 1440x900 ready-vs-Take framing; to confirm on the after/ pictures (ready-neck vs playing-neck at 1440).

## Wrap-up (2026-12-12, after the relay's merge of wave3)

- Cause of the phone cluster at x 31 / under the fold: the view's entrance animation (`fade-scale`, fill-mode
  `both`, shell.css `.view-transition-wrapper.view-entering > *`) leaves an identity `transform` on
  `.session-page` after it ends; a transformed ancestor makes `position: fixed` page-relative. Found with a
  probe walking the ancestors' computed transform and the matching rules. Fix: on a phone the Session page's
  entrance fills backwards only (session.css). Runway Take's live BPM hidden on a phone beside the stepper
  (phone-learning.css, #187's guard).
- Single spec runs (direct, nice 19, load ~6): transport 139/139; phone-learning 121/121; short-window 84/84;
  w3-neck2 20/20; scale 21/21 (ready-neck pins re-baselined 250 → 393 @1280x800, 309 → 525 @1440x900);
  smooth 20/20; coach-loop 11 passed (19 skipped: shots-only); session 94/95 (left:
  "session-neck-box: the start pill finds room, Watch fits, at 620px": the band's coach chip touches Watch by 4 px
  in a 620 px window, below the mocks' sizes).
- Fixed from the side by side: the Runway's band started 70 px in (its notes column centred) and its tempo sat
  right in the top row (now first, as the mock's info row); the timed header repeated the tempo (the stepper
  carries it); WHY's strip blocked Watch under it (now click-through); under 1280 a result leads with the cluster
  (the band would stick over its column).

### Built vs mocks (deliberate or left)

- Data, not layout: Next reads "Finish the Session" (the harness's five-minute plan has one Exercise); the
  ladder's first rung is 70, so ready at 80 shows "Passes at 100 BPM · clean so far 70" and three tries offer 70.
- The play slot shows its focus ring after the harness pressed Start / Stop (focus survives, as specified).
- The Runway's ready top row keeps the Exercise's purpose line under the title, and the pass mark and Listening
  stack in two lines beside the tempo (the mock: one line).
- The timed Next link is in the link colour (`--l-btn-ink`), the mock's in ink.
- Phone ask: "Start take · graded" shrinks to one line (the mock: "Start take" over a small "GRADED").
- Phone 360x640 playing (Tab): the coach's order under the tab wraps to two lines and its second line sits under
  the block's fade (the mock's tab is shorter). Not fixed.
- Not built: a played-out warm-up scene (timed-ended).

## Final panel fixes (2026-12-12)

1. 360x640 running warm-up (Tab): the block drops its caption while a timed step runs or is paused (the kicker
   says "not graded"), the page reserves exactly its height: the tab's notes clear the block
   (after-timed-running-ember-360x640.png). The bar's two rows (Previous, the blocks) are the shell's, unchanged.
2. Phone Take at short heights: the cue is one 16 px line with an ellipsis, held to the width
   (after-playing-ember-360x640.png).
3. The loop's cue is back, bottom left on a desktop and above the slim block on a phone (after-loop-ember-1440/412).
4. result-up 412: the picture was taken mid-entrance; the shots spec now finishes entrances first
   (after-result-up-ember-412.png shows 78 → 87%).
5. Captions name the Exercise: "Exercise passes at 100 BPM · − for a learning tempo", "Learning tempo · exercise
   passes at …", "You set 60 last time · exercise passes at …", with one-line phone forms
   (`session.transport.caption.short.*`), 15 locales.
6. session.spec green: under 1280 a Take's band note is page content and the cluster alone sticks.
Also from phone-learning: a phone's − / + and the cluster's link buttons take 44 px; `fits.ts overlapping()`
no longer counts the fixed phone block over the page's scrolling content (the page reserves its height).
Runs: transport 139/139, session 95/95, coach-loop 11 + 19 skipped (shots only), phone-learning 204/210 (the 6:
Path pages' `session-where-title` 25 px tall at 360/412, w3-polish2's, not this leg's), tsc clean, unit 443/443.

## Final state (2026-12-12): ready to merge

Verdict for the leg: the old flow (stop → scored result page, button that moves, rung-only Slower / Faster that is
dead on the first rung, nothing remembered) is REPLACED; nothing of it was kept as it was. Grading rules: unchanged.

Final panel (one round, on the built screens against the mocks):
- Tech (Opus): APPROVE. No src-tauri change. The honesty argument: a stopped Take leaves no outcome, no row and no
  count; only a Take the engine played out reaches the verdict; a stale scorer result cannot be credited to the next
  Take (generation check + schedule release); a clean Take at a learning tempo cannot pass the Exercise
  (`bpm >= passAt` still required) and never lowers a stored clean tempo; test / review / benchmark / placement /
  edge stay on the rungs and never take a remembered tempo. So no pass, placement, benchmark or milestone is
  reachable without a whole clean Take at the pass tempo.
- Designer: APPROVE WITH FIXES → 3 blocking (360x640 warm-up notes under the block, 360x640 Take cue under the
  block, the loop's cue missing): fixed in f20c1b0a32, pictures retaken.
- Guitarist: APPROVE WITH FIXES → the caption clash ("at 80 BPM" vs "Passes at 100 BPM") fixed ("Exercise passes
  at 100 BPM"); the "missing 87%" was a picture taken mid-animation. Not changed, for the owner: Space after a
  passed exercise still does Next (R goes again); the result card's own content.

What ran (single files, directly; the DGX queue was blocked behind another account's job, the relay runs the full
suites on the RTX): tsc clean on the final merge; full vitest green at 66a17af9ae (55,116) before the UI half, then
unit files only (443/443 UI, 64/64 recap + totals); layout: transport 139/139, session 95/95, short-window 84/84,
w3-neck2 20/20, scale 21/21 (ready-neck pins re-baselined 250→393 @1280x800, 309→525 @1440x900: the approved
same-box change), smooth 20/20, coach-loop 11 (+19 picture-only skipped), phone-learning 204/210 (6 failures on
Path pages' title link height, from w3-polish2, not this leg). NOT run here: the full `npm run test:layout`, the
full vitest on the final tree, e2e scripts (edited, not runnable here). cargo / detect:check: no Rust or scoring
code changed.

Shared files touched: `src/styles/session.css` (appended blocks; neck2's `margin-block: auto` rule extended to
every Take phase; a phone-only rule so the Session page's entrance animation leaves no transform), `phone-learning.css`
(#187's guard also covers the Runway Take), `src/hooks/hotkeys.ts`, `src/containers/main-window/MainWindow.tsx`
(pedal wiring), `src/session/planner.ts` (the climb line → `climbFrom`), `src/session/progress.ts`,
`src/session/totals.ts` + `ProgressView.tsx` (recorded Sessions), `src/coach/tools/practice.ts`, `takeNote.ts`,
`pathCards.ts`, all 15 locales' `session.json` / `settings.json`, `tests/layout/fits.ts` (`overlapping()` skips the
fixed phone block), `scale.spec.ts` pins, `src/shots/*`.
