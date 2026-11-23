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

# The advice set's round 4 (written 22:25 PST, before any measurement of it): adv19, then adv20

On a branch, dark for merging: **nothing of this round merges into `coach` unless it passes the
table below on both fresh sets under both models, or the owner says so.** From `coach` 5cdfc246
(the advice round r2b and adv17's guard are in it: the tree "r3" of `progress/adv18.md`).
Read first: `plans/coach/HANDOFF-S13.md`, the entries "19:25: adv18's result" and "19:30: the
relay's answer" (the rules for this round), then `plans/tasks/coach/NEXT-LEGS-s13.md`: "Rules for
every leg", "adv16" (the recipe for fresh sets and the eight runs; `--setenv
YAMES_LLM_GPU_LAYERS=99`, the lock `coach-adv16-gpu`), "Round 3" (the table) and "adv17" (what was
tried, what leaked), and `plans/coach/progress/adv17.md`, `adv18.md`.

**The table (Round 3's, unchanged; per run = one set under one model):** (a) a symptom or fault
question shown a bare card: 0; (c) everyday or repair-only questions with a card: at most 1; (n)
symptom questions that are not repair-only and get nothing: at most one in three; (d) technique
questions with the right card shown: at least 30 of 40; (v) the caveat on technique cards: under
20%. A round passes when all eight cells of every row pass.

## adv19: the everyday class, by the question's object (`~/yames-coach-adv19`, `coach-adv19`)

- en-13 to en-18 are DEVELOPMENT sets now (fixtures under `src/coach/ask/advice/fixtures/`): use
  them to measure, never copy a question of theirs into a rule, an example or a prompt.
- **Step 1 (try first, the relay's order): a refusal by the question's OBJECT.** An everyday
  question names something that is not music as what it is about ("a study session", "working from
  home", "a presentation", "the gym", "an exam", "my homework", "a job interview"). The everyday
  class moved from entry to entry (nerves, then practising), so a guard per entry does not close
  it: the refusal sits before the lookup's cards, for every entry. It can only turn a card into
  the honest nothing line, never the other way. Closed lists, a linear parser, whole-question
  forms where you can (adv15b's four reads say how open lists and tail grammars go wrong). A
  question that names an everyday object AND music ("how long should a practice session be before
  an exam", "nerves before a recital at school") keeps its card: write that rule and its tests
  first. Measure on the development sets with and without the check, both models: row (c), and
  the cost in rows (d) and (n) (right cards lost: quote each one).
- **Step 2, only if row (c) is not 0 or 1 in every development cell after step 1: ONE change to
  the relevance check's own prompt** (`RELEVANCE_PREFIX` in `relevance.ts`; it is NOT the frozen
  choice prompt, which stays untouched): examples written fresh by you, never taken from or
  modelled on a measured set; one change; the pin's sha256 updated with the reason; the cost in
  right technique answers beside the gain, both models.
- **Step 3, row (n)** (r3: 16 to 21 of 56 / 57 get nothing; the bar is 18.7 / 19): at most ONE
  change to the triage entry's own prefix (`relevanceTriage.ts`, pinned), under the same rules
  (fresh examples, one change, measured cost in rows (a) and (c): a never-topic or an everyday
  question must not get the triage card). If it does not move row (n) on the development sets
  without cost, do not keep it. The set-up lift stays OFF (`SET_UP_LIFT = false`).
- Not this round: the caveat's share (row v passes; leave it).
- The switches stay as they are; nothing in the frozen choice prompt, the detection folders, the
  planner, grading. Gates: tsc, the advice folder's vitest files and the pins, build +
  `npm run check:dist-advice`; the Ask layout specs only if a string or a screen changed.
- **Its own independent read** when the code is committed: one fresh opus agent, read-only, that
  RUNS its own wordings through the lookup (as adv15b's and adv17's reads did: 40 everyday
  questions of its own, 40 real learner questions that mention everyday life AND music, 20
  symptom questions), findings HIGH / MEDIUM / LOW, a verdict, the report to
  `/tmp/coach-orch/s14/adv19-review.md`. Fix, re-read what the fix touched, then FREEZE: write
  `/tmp/coach-orch/s14/adv19-done` (the frozen sha; the development sets' table, eight cells per
  row, before and after; right cards lost, quoted) and `plans/coach/progress/adv19.md`.
- Until 23:30 PST every job you submit is `--priority low` (an end-to-end suite that decides
  tonight's build is running on this machine and is sensitive to load); no GPU run before 23:30.

## adv20: two fresh sets, measured once, after the freeze (started by the orchestrator when adv19-done exists)

The adv16 recipe: two sonnet helpers who are given ONLY the entries' headings and answers write
en-19 and en-20 (60 symptom or fault, 20 everyday, 40 technique each, labelled as en-15 / en-16
were); fixtures committed before any run; one run per set and model on two trees: the frozen
`coach-adv19` and `coach` 5cdfc246 beside it; judged by the table above; every set reported
whatever it says. Ends with `/tmp/coach-orch/s14/adv20-done` (`adv19: PASS|FAIL` and the rows) and
`plans/coach/progress/adv20.md` on the branch.

# The second wave (written 21:25 PST): OWNER-UPDATES' entry "2026-11-22 20:45 PT relay: the journeys were re-run on the fixed head"

Read that entry: it is the work order for the four legs below (the pictures: BEFORE
`~/scratch/yames-e2e/reports/`, AFTER `~/scratch/yames-e2e/reports-after/` (A) and
`reports-after2/` (A2)). They start from `coach` at the merge of `e2e-journeys` (the journeys'
suite is in the tree: `tests/e2e/journeys/`). "What binds all four" above binds these too, with
these owners added: e2fd owns the result screen's, the recap's and the placement result's numbers
and the round sentence (e2fa's ground: `git log --first-parent -1 701c99ac` and
`plans/coach/progress/e2fa.md` say what it changed); e2fe owns the sentences and names of the
models in Settings and the wizard (e2fb's ground: `progress/e2fb.md`); songlisten owns
`src/containers/songs/**` and `useToolListen`; tr22 changes nothing unless it finds a defect.
The review diff is against the leg's own base (`git merge-base HEAD coach`).

## e2fd: the numbers again (findings 19, 4, 20). `~/yames-coach-e2fd`, `coach-e2fd`. THE FIRST DELIVERY WAITS FOR THIS LEG. Code by 23:00, done by 23:45

- **(19), new, made by e2fa's fix**: a placement result shows, in green, "100% of the notes heard ·
  PASSED · NEEDS 95%" while the fact line under it says "✓met: 30 of 36 notes heard · ✓met: 6
  extra notes" (the store has 30 of 36; six extras ticked against a mark of two or fewer per four
  bars). Picture: `reports-after/practice-day/01-yesterday-placement.png`. Find where the headline's
  rate, the ticks and the fact line each read their numbers (e2fa's `shownValue` and the change
  that stops a pass from leading with extra notes: the headline now reads the passing window's
  rate, the fact line the whole Take's). **One Take, one set of numbers on every line**: the
  headline, the ticks and the fact line say the same heard / written and the same extras; a tick
  only where that line's own number meets its mark. **The verdict itself is the grader's and is not
  yours to change** (no threshold, no rule about which window passes): if a Take passes on a
  stretch of it, every line is about that same stretch and says so, or every line is about the
  whole Take; what cannot stand is two stretches on one screen unnamed. Write in
  `progress/e2fd.md` what the grader's verdict is computed from before you choose. A test feeds
  that Take's stored facts to every line of the placement result AND of the Exercise's result and
  compares them. Extend the journeys' `extrasAgree` / `heldAgrees` checks
  (`tests/e2e/journeys/`) to the placement result (you cannot run the journeys: the relay does).
- **(4), changed but not right**: the round sentence says "Bar 1 of the tune slipped on 1 of 3
  rounds" while the strip shows tune bar 3 slipped on 2 of 3 rounds, and "Loop the first bar"
  loops the less-slipped bar (`reports-after/practice-day/11-sloppy-take-result.png`). The
  sentence, the strip and the loop chip's bar come from the same count. If the loop's choice
  follows a different measure on purpose (a rule of the Session's loop offer), do not change the
  rule: make the sentence and the chip name what that measure is, and say so in your report.
- **(20), new**: the result says "LAST TIME 100 → 81% even", the recap "99 → 81%" for the same pair
  (the earlier Take is stored at 0.994): one rounding, through e2fa's `evennessOf`, everywhere a
  percentage of evenness is printed (a test over every caller).
- Layout specs: `session`, `result-number`, `session-contrast`, `coach-session`, and the one that
  shows the placement result (find it).

## e2fe: the model's sentences and names (findings 9, 15, the rest). `~/yames-coach-e2fe`, `coach-e2fe`. Into the first delivery if done by 23:45, else the second

- **(9)**: under the fixed download dialog the status line still says "No model downloaded — the
  coach uses short written tips" (find the A / A2 picture under `settings-notebook/`): every
  sentence about the models says what the build does today (e2fb rewrote the others; sweep again,
  Settings and the wizard, every state of the selector).
- **(15)**: "Qwen3 4B Instruct Awq on CPU" still beside "Standard · Qwen3 4B · 2.5 GB"
  (`ask-model/10*`). e2fb's reading: the running line prints the loaded GGUF's own name and the
  journey loaded its own file. One model, one name: when the loaded file is a tier's file the
  running line uses the tier's name; a file that is not a tier's is named as what it is and is
  not shown beside a tier's label as if it were that tier.
- Fifteen locales; layout specs `coach-settings`, `coach-model`, `settings`, `firstrun`. The edges
  leg is changing other Settings strings ("Only when I ask", the section's name): leave those keys.

## songlisten: Songs gets the tools' Listen switch (finding 21). `~/yames-coach-songlisten`, `coach-songlisten`. Second delivery. Code by 23:45, done by 00:45

The relay: "Songs has no way to turn the input on, so a song attempt's verdict ('How that went')
cannot be reached outside a Session: Listen ends on leaving to Songs (`useToolListen`'s STAYS has
no 'songs'), Songs has no switch, and the header's set-up chip is only on Today, Paths and
Progress. Give Songs the same Listen switch the tools' transports have (same control, same words,
same rules: off by default, never turned on uninvited); it touches the session lifecycle, so it
gets the independent read."

- Read how the tools' transports carry Listen (`useToolListen`, the Jam's and the Metronome's
  transport, `tests/layout/listen.spec.ts`, `plans/tasks/coach/c2a2-listen-and-no-start.md`) and
  how a song attempt gets its verdict in a Session. Reuse the control and its strings (no new
  wording unless Songs needs one; fifteen locales if so).
- The never-rules: grading is opt-in, the coach never pushes the microphone, nothing is turned on
  uninvited, nothing during a Take costs the click (no per-beat React state), the audio devices
  are not touched by the coach. Listen on Songs is the player's own press, and it ends where the
  tools' Listen ends.
- No Rust near the engine. If the verdict cannot be reached without one, stop and report.
- Layout: the Songs specs that show the transport, at the four widths, with the switch off and on;
  `listen.spec.ts`. "Diff for review": `useToolListen`, `useSession*.ts`, the Session runner,
  `ipc.ts`, any store.

## tr22: can a Session save a Tool run? (finding 22, a reading). `~/yames-coach-tr22`, `coach-tr22`. Report by 23:15

A Tool run ("TODAY 93 · 8:13 PM · 120 BPM · Solid performance…") appeared on Progress though the
player never used a tool; in time it lines up with the placement Session whose first Take was
missed under load and replayed (find the journey's A / A2 report and its picture of Progress).
Trace every path that writes a tool run (the store, `useToolCoach`, the tools' Listen, the
Session's and the placement's runner, a replayed Take) and answer: can a Session, a placement or
their replay save a tool run? If yes: a test that shows it, the smallest fix, the independent read
(a store is involved), the marker. If no: say what the entry on Progress was and where it came
from (the journey's own steps?), in `progress/tr22.md` and the marker, and change nothing.
