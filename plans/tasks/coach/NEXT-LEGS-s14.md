# Session 14's legs (Sunday 2026-11-22, written 20:55 PST)

The work order is OWNER-UPDATES.md's entry **"2026-11-22 19:45 PT OWNER, through the relay: 'follow
your recommendations that would give users the best experience'"**, item 3 (read that item whole;
the numbers are those of `/home/dgx-delgado/scratch/yames-e2e/FINDINGS.md`, pictures under
`/home/dgx-delgado/scratch/yames-e2e/reports/<journey>/`). Rules: `RULES-S10.md` (its 17:00 line is
void). All four legs start from `coach` 7a6e49c3 (the next delivery's code: the advice round and the
first end-to-end fixes are in it).

## What binds all four

- **Nothing changes the planner's rules, grading thresholds or detection.** Not `src/session/planner.ts`'s
  decisions, not `rotation.ts`, not `src-tauri/src/detect/`, `src-tauri/src/score/`, the detection
  baselines, the model switches, `engine.rs`, `callback_priority.rs`. Not the frozen choice prompt
  (`choicePrompt.ts`, the choice grammar, the registry's tool lines, the cards' `short` lines) and
  nothing that changes the rendered choice prefix (`coach/context.ts`'s output). Not the switches
  `ADVICE_OFFERED` / `ADVICE_CHECK` / `ROUTER_OFFERED` / `SET_UP_LIFT`. A change here is a display or
  a wording change; if a finding cannot be closed without touching one of these, write it down and
  leave it.
- **READ the picture of a finding before fixing it**, and find the code that prints it before
  deciding what the fix is. Each fix has a test that fails without it.
- **Fifteen locales** for every changed or new string (sonnet translators, at most four at a time, a
  second sonnet reads each back against the English; the i18n tests including
  `src/test/i18n.songs-wave.test.ts` and `src/coach/itTakeGender.test.ts`: "Take" is masculine in
  Italian). Japanese uses the full-width "？" and "！" only. "The pass mark", never "the bar". The
  coach states only measured facts; nothing during a Take commits a React render or costs the click.
- **File ownership** (where two legs would touch one file, the owner named here edits it; the other
  says so in its progress file and stops short; locale files are shared, each leg touching only its
  own keys):
  - nostreak: everything that prints a count of consecutive DAYS (recap, Progress, the wizard's one
    sentence, any nudge, Today line, reminder or tip that says it).
  - wizlook: `src/containers/onboarding/**` except the one sentence nostreak owns.
  - askrest: the Ask panel and its answerers (`src/coach/ask/**`, `src/containers/coach/ask*`).
  - edges: Settings' strings and sections, the input pill, the Exercise's "Hand:" line, the tour
    toast, the SWAP label, the Japanese punctuation sweep (not inside keys the other three legs
    add or change), `plans/coach/TEST-TOMORROW.md`'s checklist BODY (never its top sections: the
    orchestrator is editing those).
- **Gates, through the queue**: tsc; the vitest files touched, by name, plus the i18n tests; build;
  the leg's layout specs (`--lock coach-layout`). If a screen's shape changed, its layout spec is
  not optional.
- **The marker protocol** (markers in `/tmp/coach-orch/s14/`): when the code is committed and gated,
  write the review diff
  (`git -C <wt> diff 7a6e49c3 HEAD --output=/tmp/coach-orch/s14/<leg>-review.diff -- src src-tauri tests scripts`)
  and **start your own independent read**: one fresh `model: "opus"` agent, read-only, given only
  that diff file, the owner's item for your findings (quoted), the pictures' paths, the RULES-S10
  block, and these orders: change no file, run no suite, trace by hand, findings numbered with HIGH /
  MEDIUM / LOW and file:line, a last line `VERDICT: MERGE` or `VERDICT: MERGE AFTER 1, 2, ...`, the
  report written to `/tmp/coach-orch/s14/<leg>-review.md`. Fix MEDIUM and up (LOW when small),
  re-gate, write `/tmp/coach-orch/s14/<leg>-done` (the final sha; then one line per item:
  `(N) fixed | not a defect | left: why`), and only then report. Code and gates by **22:45 PST**;
  the done marker by **23:45 PST**. What is not green by then is left out and named.

## nostreak: no streak anywhere (finding 7). Worktree `~/yames-coach-nostreak`, branch `coach-nostreak`

The owner: "**No streak anywhere**, as DESIGN says: the recap's 'STREAK 1 day', Progress's 'DAY
STREAK' and the wizard's 'Your minutes and streak still count.' go. Where a number stood, the plain
fact stays (days practised this week, minutes, Takes: whatever that screen already measures), never
a count that punishes a missed day. Fifteen locales. Its own commit, named in STATUS, so the owner
can have it back with one revert."

- "Streak" here is a count of consecutive DAYS practised. Sweep for every place a player can see or
  hear one, in every locale: the three the owner names, and any nudge, Today line, reminder, tip,
  report sentence, Ask card or spoken line that says it (`grep -rni streak src`: about a hundred
  files; most are another sense). **A run of bars or notes inside a Take ("bars in a row held",
  "clean streak") is a measured fact of the playing and is NOT this finding: leave it.** Write the
  list of what you found, with the sense of each, in `progress/nostreak.md` before changing anything.
- Where a streak number stood, show a fact the screen already has (days practised this week,
  minutes, Takes), computed by code that already exists; do not invent a new measure and do not
  leave a hole in the layout (the recap's and Progress's layout specs).
- The model's context: if a day streak is given to the language model (`coach/context.ts` or a
  prompt), do NOT change the rendered choice prefix; say what you found and leave that part.
- Stored data stays (no migration, nothing deleted): only what is shown changes. Unused locale keys
  are removed in all fifteen locales (the parity test).
- One revertable unit: keep the branch to this finding only, so its merge commit is the revert.
- Layout specs: the recap's, Progress's and the wizard's (find them in `tests/layout/`).

## wizlook: the wizard's "Sound & look" step (finding 8). Worktree `~/yames-coach-wizlook`, branch `coach-wizlook`

The owner: "The wizard's 'Sound & look' step **changes nothing by being opened**: no repaint on
arrival; the look and click already in effect are shown as what they are (current, not chosen); the
wizard's summary never lists as a choice something the player did not press. Same rule as the
instrument step."

- Pictures: `reports/new-player/09*` against `02*`. Find why arriving repaints the app (a default
  theme or click written or previewed on mount) and stop it: opening the step writes nothing to the
  settings store and applies nothing. Pressing an option applies it as today.
- The option already in effect is marked as current in words a sighted and a screen-reader user
  both get (not the same mark as "chosen"), as the instrument step does for its fallback; read that
  step and reuse its pattern and wording style.
- The summary lists only what the player pressed. A theme or click the player did not press is
  either absent or worded as what it is (the app's current look), never as a choice.
- A relaunch in the middle of the wizard and "Back" then "Next" must not turn "current" into
  "chosen". Tests: the step's unit tests (arrival writes nothing; the summary), the wizard's layout
  spec at the four widths.
- "Diff for review": any change to the settings store's writes or to the theme effects.

## askrest: Ask's three (findings 10, 11, 12). Worktree `~/yames-coach-askrest`, branch `coach-askrest`

- **(10)** The owner: "After an answer that tells the player to stop and rest ('Stop, rest, and see
  someone who can look at it.'), **no chip that starts or opens practice**. The answer stands alone
  (a way back to where they were is fine)." Picture: `reports/ask-model/07*`. Find every answer of
  that kind (pain, injury, the never-topics that end in "see someone"), in every path that can show
  it (the rule chain with no model, the model turn, the advice card), and make the rule structural:
  the answer's kind carries "no practice chips", so a new entry of that kind cannot forget it. A
  test walks every such answer and fails if a chip that starts or opens practice follows it.
- **(11)** The owner: "'am I improving' / 'what changed' with too little history: **say what is
  missing and when it will have an answer** ('after two Takes of the same Exercise I can compare
  them'), not the generic nothing line." e2fb's finding: the cards read the last Take of the
  Exercise on screen, and Today has none. Decide from the code what each question needs (two Takes
  of the same Exercise? a Session on two days?) and say exactly that, true of what the app will
  then do; on Today and in a Session; with the model Off and with one loaded (the model path must
  not swallow it). Do not change a card's `short` line or the choice prefix. New strings in fifteen
  locales.
- **(12)** The "?" key during a Take: e2fb found the binding is Shift+? and the journey sent "?"
  without Shift. Verify with a test that the real binding, pressed during a Take, shows the line
  the checklist promises ("Ask opens after this Take") without committing a React render per beat
  and without opening the panel; if nothing shows, make it show (a ref and a direct DOM write or
  the existing notice path, never state that re-renders the Session per beat). If it already
  works, add the missing test and say so.
- Layout specs: `ask`, `ask-help`, `ask-tools`, `ask-wait`, and the Session's if (12) changed it.

## edges: the plain rough edges (findings 17, 18). Worktree `~/yames-coach-edges`, branch `coach-edges`

The owner: "(17), (18): where the app is right, correct TEST-TOMORROW.md; fix the plain ones in the
app (sentence case for 'Only when I ask'; 'Settings → Coach' against the section's real name: one
name everywhere; the 'No signal' pill right after a heard Take; 'Hand: index finger at fret 1' on an
open-strings Exercise; the tour toast covering Vol and Voice; mixed '？' in Japanese; SWAP's label at
1280 px with Ask docked). Leave alone: the 5- against 10-minute plan's tempo choice (a planner rule,
not a defect) and anything that would change the planner, grading or detection."

One commit per item, each with its test; in this order (the last ones are dropped first if time
runs out):
1. "Only When I Ask" in title case in Settings: sentence case, and look for the same slip in its
   neighbours (a CSS `text-transform: capitalize` is the likely cause: fix the cause).
2. "Settings → Coach" in the Not now receipt against the section's real name ("Practice Coach"):
   one name everywhere a string points at that section, fifteen locales.
3. The "No signal" pill right after a heard Take: find what the pill reads; right after a Take that
   was heard it must not say there is no signal (show the pill's neutral state until the input has
   really been silent for its own window). Display only: do not change what counts as heard.
4. "Hand: index finger at fret 1" on an open-strings Exercise: the hand line is not shown (or says
   what is true) when the Exercise frets nothing. Where the line is authored content, fix the
   content and run `npm run paths -- check`; where it is derived, fix the derivation.
5. The tour toast covering Vol and Voice: place it where it covers no control it is not talking
   about, at the four widths (the tour's layout spec).
6. Japanese: one kind of question and exclamation mark (full-width) across `src/locales/ja/**`,
   except inside keys the other three legs own (the streak sentences, onboarding's Sound & look
   strings, Ask's nothing / history lines); a test that fails on a half-width "?" after a CJK
   character.
7. SWAP's label at 1280 px with Ask docked (labelled at 800 px, icon-only at 1280 px docked): the
   label follows the room the control really has (the rail's or the control's own width, not the
   window's).
8. `plans/coach/TEST-TOMORROW.md`'s checklist body, where the app is right (finding 17): Ask's
   foot shows "Off"; typed "slower" offers "Tempo 120 → 115 BPM"; Jam's button is "Listen"; above
   Today the app shows the weekday. Change only those lines; never the top sections.
Not yours, name them in the report as left: the 5- against 10-minute plan; "Hear it work" showing 7
dots after 8 beats and a bare "70" (a reading, not verified); Settings showing "Electric Guitar"
while asking "What do you play?".
