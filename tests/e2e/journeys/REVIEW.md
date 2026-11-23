# The "look" pass: an agent reads the journeys' pictures

The journeys (`npm run test:e2e:journeys`) leave one folder per journey: a
numbered screenshot of every step, the step's visible text and buttons
(`NN-step.txt`), the store rows it looked at, and `report.md`. The checks in
the code catch what has one right answer. This file is for the rest: an agent
looks at the whole experience, the way a careful first-time player and a
designer would, on any build. No model is called from the test code; a person
starts the agent with the instruction below.

## How to start it

Give a reviewing agent (read-only; images readable) this one instruction,
with the paths filled in:

> Read `tests/e2e/journeys/REVIEW.md` in the repository and follow it for the
> report folders under `<OUT>` (the `--out` of the run). Return your findings
> as it asks.

For a long run, split the folders between two or three agents (e.g. journeys
1 to 3, 4 to 6, 7 to 8) and give each the same instruction with its folders.

## What to read first (15 minutes)

1. `<OUT>/index.md`: which journeys ran, and their checks.
2. The design and the owner's expectations, to judge against:
   - `plans/coach/TEST-TOMORROW.md` (the owner's checklist: a walk-through by
     screen, what to press and what should happen; its top sections say what
     is switched on in this build).
   - `plans/UI_DECISIONS.md` and `plans/COACH_UX.md` (decisions on layout and
     the coach's behaviour).
   - The coach's design, where it is on the machine (on the DGX:
     `/home/dgx-delgado/yames-coach-design-out/DESIGN.md`, sections 2, 3 and
     4 above all; `OWNER-UPDATES.md` for later decisions; `mocks/shots/*.png`
     for how screens were meant to look).
3. Each journey's `report.md`, top to bottom. Every step has its picture, what
   was pressed, what was expected and what was seen. Open the PNG of every step
   (and the extra pictures listed under it); read `NN-step.txt` when the words
   matter (it holds everything on the page, including what is scrolled away,
   and the buttons' accessible names).

## What to judge

Not overflow, contrast or sizes in general: the layout suite (`tests/layout`)
checks those per screen. Judge what only a walk through the real app shows:

- **Does each step do what the checklist promises?** A promise is a line of
  `TEST-TOMORROW.md` or a rule of the design. "The checklist says X, the app
  does Y" is a broken promise; quote both.
- **Consistency between screens.** The same control in the same place and with
  the same name on every screen (Listen on the Metronome, Drill, Setlist; Ask's
  button; Undo; the minutes); one name for one thing (the pass mark is never
  "the bar"; a Take is a Take); the same tone of the coach on Today, the ready
  screen, the result, the recap, the tools and Ask; the same visual hierarchy
  (one solid button per screen, the coach's colour only on its glyph and its
  rule).
- **State carried across screens.** What a result said must agree with the
  recap, Today and Progress afterwards (tempos, counts, "clean tempo"). A
  sentence and the picture beside it must tell the same story (a note that
  says "held until round 2" beside a strip that shows a slip in round 1).
- **Dead ends and surprises.** A screen where a player would not know what to
  do next; a button that does something other than its words; a flash of the
  wrong state (an old value, "No signal" right after a heard Take); a control
  that moves between screens; something that acts without a press where the
  design says the player presses.
- **Sentences that are no longer true.** Copy that describes an older build
  (e.g. a line that promises a model's advice the build does not give).
- **Tone.** The design's voice (DESIGN §2): one or two sentences, an order not
  a musing, numbers only when measured and with their base, never why, never a
  streak or a "you missed a day".

Be a demanding tester, not a checker of selectors. A journey's own checks
passing does not mean the screen is right.

## What not to report

- Anything the report's notes put down to the harness: a good Take "not
  caught" under load and played again; a step that could not finish because
  the script could not find a control (say so separately, as a test problem).
- The virtual machine's look: no window manager decorations, the Xvfb display.
  The window is the app's own size (800 x 900) unless the journey says it
  resized it (1280 x 960).

## How to report

A list, most serious first. For each finding:

- **Kind**: bug (the app does the wrong thing), broken promise (checklist or
  design says X, the app does Y), inconsistency (two screens disagree: say
  which and how), rough edge.
- **Where**: journey and step id, and the picture's path.
- **What a player experiences**, in one or two sentences.
- **Evidence**: the words on screen (quote them from the `.txt`), the line of
  the checklist or the design.
- **Certainty**: certain (visible, quoted) or a reading (say what would settle
  it).

Then, separately: steps you could not judge (and why), and anything the
journeys should press or check next time.
