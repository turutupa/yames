# w3-attempt: the attempt flow, redesigned (proposal v1)

Owner, after beta.24 on Windows (32-inch): stopping a Take showed a results page when he only wanted to
restart; the main button moved; every attempt felt like THE attempt; dropping the metronome per exercise
must be first-class so the fingers can learn it first.

## Today (measured, see fw-shots/w3-attempt/before/)

- An exercise Take has no pause. Space / Enter / pedal / the big button "End take" stops it, the scorer is
  asked, and a full result page comes up. Under 4 bars (the pass window of most exercises) the verdict is
  `tooShort`; from bar 4 on it is graded like a whole Take (the harness shows "PASSED 87%" for a stop).
- A `tooShort` Take is saved as a Take row. It counts as a miss for the planner (two at one tempo ease the
  next Session down), uses one of a review's two Takes, ends a Test out / benchmark / placement, counts
  toward the "every fifth Take" offer and marks the step done.
- The big button: bottom right (260 wide) on ready and playing, then a 600-1240 px wide button in the left
  text column on a result. On the phone it is sticky at the bottom except while playing and on a result.
  Timed steps: Start 199 wide, Pause 135, Resume 156, Next 341, all right-aligned, so the left edge moves.
- Tempo: "Slower" / "Faster" move one ladder rung, on ready and result only. Ladders start at e.g. 80, so
  on a first rung "Slower" is dead. The choice is not stored: it only sticks if a Take is then played.

## Decisions

### 1. A Take counts when it is played to the end. Anything stopped is a practice try.

- Stop (button, Space, Enter, K, pedal tap) or Restart (R, pedal hold, the Restart button) during a Take,
  count-in included: the Take is dropped. No scorer verdict is shown, no Take row is saved, no Take is
  counted (`takes`, review budget, Test out, placement, eyes offer, planner streak, leave-it, recap).
- The screen goes back to the exercise's ready screen, with one quiet line above the bar:
  "Practice try: stopped in bar 3 of 10, 83% of the notes heard. Nothing counted."
  No result card, no number in headline size.
- Stop then leaves "Go again, 80 BPM" in the play slot; Restart goes straight into the count-in.
- A Take played to its last bar is graded exactly as today and gets the full result.
- Why "to the end" and not "under N bars": the pass window is 4 bars on most exercises, so a stop at bar
  5 of 10 would still be a graded result page, which is the friction reported. "Play it to the end and it
  counts" is one sentence a player can hold. Honesty: a dropped Take can never raise a clean tempo or
  pass anything (it could before: 8 clean bars then Stop). What it removes is misses the player bailed
  out of; a pass still needs a whole clean Take at that tempo.
- Ungraded ("Just play") Takes follow the same rule.
- The engine cannot hold a graded Take (it refuses, by design), so there is no Resume inside an exercise
  Take: K = Stop. Timed steps (warm-up, jam) keep their real Pause / Resume.

### 2. One transport cluster, bottom right, the same in every state

Left to right: `[Next / Restart]  [ −  80 BPM  + ]  [ PLAY SLOT ]`, a caption line under the stepper.

- Play slot: fixed width and position (desktop 340 x 66 at the bottom right; phone full width, sticky at
  the bottom on every phase, playing and result included).
  ready "Start take" | playing "Stop" | after a practice try "Go again" | scoring: disabled |
  result "Go again, 80 BPM" / "Go again, up to 90 BPM" | timed: "Start warm-up" / "Pause" / "Resume" /
  ended "Go again".
- Second slot, left of the stepper: "Next: <title>" (ellipsis) on ready(Skip), result, timed; "Restart (R)"
  while a Take or a timed step runs.
- On a result the accent (filled) style is on whichever the app recommends (as today: Go again below the
  bar, Next once the exercise is passed or time is up) but neither button changes place. Space / Enter /
  pedal tap do the accented one, as today. R is always "again from the top", in every state.
- The result's own secondaries (Loop bars, Up to N, Find my edge, Was this fair, Check my sound) stay in
  the result column. Slower / Faster leave it: the stepper is in the cluster.

### 3. Tempo: one stepper, below the ladder too, remembered per exercise

- `−` / `+` (keys Down / Up) on ready, after a practice try and on a result (from a result it goes to the
  ready screen at the new tempo, as Slower / Faster do today). Disabled while a Take runs, locked on Test
  out (as today). Timed steps use the same stepper with their existing rules.
- On the ladder it moves a rung (as today). Below the first rung it moves 5 BPM, down to 40: the learning
  tempo. Up from there goes 5 at a time back to the first rung.
- Takes at a learning tempo are graded with the same pass mark; a clean one sets clean tempo to that
  tempo (true: that is the tempo it was clean at). Passing the exercise still needs the pass tempo.
- After a pass under the ladder the app proposes +10, never past the first rung (not a jump of 20-30).
  The planner's climb uses the same rule; its easing stays on the ladder (unchanged).
- Caption under the stepper, one line: "Pass mark at 100 BPM · clean tempo 80" and, under the ladder,
  "Learning tempo · the pass mark is at 100 BPM".
- Remembered: a tempo the player sets is stored per exercise and is where that exercise starts next time
  (Today, Paths "Play this"), until a whole Take is played on it; from then on the planner goes on from
  that Take, as it always has. Not applied to Test out, review, benchmark, placement, Find my edge.

### 4. Phone

Sticky bottom block on every phase: row 1 `[ − 80 BPM + ] [Next / Restart]`, row 2 the play slot, full
width, same rect in every state. Content scrolls under it; the controls never need a scroll.

## v2: what the designer and the guitarist changed (these override v1 where they differ)

Kept from v1: "to the end" as the line (both agreed); cluster bottom right in the order
`[Next / Restart] [ − 80 BPM + ] [PLAY]`; stepper rules; phone block.

1. **Keys.** Space / Enter do the accented action, as today (start, stop, go again, or Next once the
   exercise is passed or time is up; the guitarist wants Space = Next after a pass, the designer wanted
   Space = play slot always; today's behaviour and the player's view win). R is "again from the top" in
   every state: ready starts, a running Take restarts straight into the count-in, a result goes again, a
   timed step restarts. K during an exercise Take = Stop. Space on a focused stepper / cluster button
   must do the Session action, never re-press the focused button.
2. **Pedal while an exercise Take runs:** tap = restart into the count-in (the thing done most after a
   fluff), hold = stop. Everywhere else as today (tap = the accented action, hold = restart, double = slower).
3. **Labels.** ready "Start take" | playing "Stop" | after a practice try "Go again" | result "Go again"
   at the same tempo, "Go again at 90 BPM" when it is a different tempo | timed "Start warm-up", "Pause",
   "Resume", ended "Go again". The tempo is not repeated in the label when it is the stepper's.
4. **Practice-try line.** One muted line right above the cluster, right-aligned to it, no card, no icon:
   "Practice try · stopped in bar 3 of 10 · 83% of notes heard · not counted" (plus "mostly early" /
   "mostly late" when the live dots say so). Nothing at all when the stop was in the count-in or bar 1.
   Gone on the next Start.
5. **Stopped tries are counted in the Session only** (never saved, never a miss). After 3 tries stopped
   at one tempo on one exercise, the line becomes "Three tries at 80 · try 75?" so a player who always
   bails is still offered a slower tempo.
6. **"Counts at the end" is said before the press:** a quiet line on ready and while playing:
   "Counts when you play all 10 bars. Stop any time: nothing is saved."
7. **Caption under the stepper** (neutral colour, one line): below the ladder "Learning tempo · passes at
   100 BPM"; on the ladder below the pass tempo "Passes at 100 BPM · clean so far 80"; at or above
   "Pass tempo · clean so far 100" (the clean part only when there is one). A remembered tempo says so:
   "You set 60 last time · passes at 100 BPM". Clean tempo stays the FASTEST clean tempo: a slower clean
   Take never lowers it (already how the ceiling works).
8. **No layout jump:** the second slot keeps its space when empty; the stepper's number is fixed-width
   with tabular figures; "Next: <title>" truncates with an ellipsis and a tooltip. While playing the
   stepper's − / + fade but the number stays at full contrast.
9. **Phone:** sticky block, row 1 `[Next / Restart] [ − 80 + ]` 44 px, row 2 play 60 px, safe area;
   "Next →" without the title; the content is padded by the block's height.
10. Kept as is, on purpose: the headline "80 BPM" on the ready screen and the full result for a whole
    Take (brief: keep the full result). Left for the owner as ideas: a compact result after a miss,
    "Just play" in the cluster, continuous reps, a 1-bar count-in on a restart, 1-BPM steps.

## v3: the mocks are the design (designer-first rule, 2026-12-09)

The approved mocks and their SPEC are in `~/projects/fw-shots/w3-attempt/mocks/` (SPEC.md, pass 4). Where they
differ from v1/v2 above, the mocks win. Panel on the mocks: designer (4 self-critique passes), guitarist
APPROVE WITH CHANGES, tech APPROVE WITH CHANGES. The changes they made binding for the build:

1. Result header: a pass below the pass tempo must not read like passing the exercise. Exercise passed:
   "PASSED · EXERCISE DONE · …"; a pass below the pass tempo: "CLEAN AT 80 BPM · …" (when it set a clean
   tempo; otherwise the wording the app has).
2. While a Take runs or is being scored the caption drops "· − for a learning tempo" (− is locked then).
3. Test ids: `session-big` on whatever Space does (the accented button; Next on a passed exercise and on a
   played-out timed step); un-accented Go again `session-again`; tonal Next on a result `session-move-on`;
   timed `session-pause` / `session-resume` on the play slot and `session-restart` on the second slot;
   stepper `session-slower` / `session-faster`; `session-tonal` stays on the result's secondaries; wrappers
   `session-play-slot`, `session-second`, `session-tempo-stepper`; warm-up Next link `session-next-link`.
4. SPEC corrections: at D the cluster is bottom-anchored and "Just play" (AskStart) sits above the play slot at
   every desktop width; the stage follows the neck2 leg's A1 clamp, not a 500 px cap.
5. Same box: the neck2 leg's `margin-block: auto` centring applies to ready, practice try, scoring and looping
   as well as playing. `SessionView.zoomContract.test.ts`'s literal stays verbatim.
6. `scale.spec.ts`'s ready-neck pins (250 at 1280x800, 309 at 1440x900, "as wave3" at 1700x900 / 2000x900) are
   re-baselined on purpose by the same-box change (card #188); `w3-neck2.spec.ts` 'the same box' is un-fixme'd.
7. Caption kinds for the first rung and the floor come from the runner (`nudges.slowerWhy === "floor"`, first
   rung), not from a third rule in the UI.
8. WHY is open the first time an exercise is met (a stored per-exercise "seen" flag); Esc closes it before it
   stops what sounds; Space / Start close it and act in the same press. The 600 ms guard is a UI timer with
   aria-disabled; N stays live.
9. `TransportCluster` is `memo` with primitive props; `smooth.spec` checks it does not render during a Take or a loop.
10. Deck proposal from the scale leg (card #174): not built here; the cluster stays bottom-anchored so its rect
    cannot depend on the content.
