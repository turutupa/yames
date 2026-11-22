# Session 10's legs (2026-11-22; branch each from `coach` at or after e510a24e)

Rules for every agent: `plans/tasks/coach/RULES-S10.md` (read it first; paste it into every helper's
prompt). Then `CLAUDE.md` / `AGENTS.md`, then the leg below. Marker files go under
`/tmp/coach-orch/s10/`: `<leg>-code` (a sha a reviewer can start from), `<leg>-done` (the gated head).

The owner tests a build of this branch today; a second build goes out at 17:00. Legs gate on the DGX's
queue. The RTX is the owner's from 08:00 to 20:00.

---

## adv1: the authored general-advice set: the design and the English entries

**Why.** Ask can be asked for general advice ("how do I practise chord changes?"). A model's own words
were tried behind a word guard and three fresh readers said no (`plans/coach/progress/c3ce.md`,
`c3ce-reader3.md`: a claim about the player hides behind "since" or inside a noun; set-up and body
advice got through). The relay's call (OWNER-UPDATES 2026-11-22 04:00, item 3): answer "advice" from
entries **we write as teachers**, found the way help answers are found, labelled "General advice",
never a claim about the player; built **dark, behind a switch that ships off**, on a branch, until the
owner says yes.

**Read first:** how Ask answers today without a model and with one: `src/containers/coach/`
(`askSources.ts`, `askModelTurn.ts`, `askEmpty.ts`, `useCoachPanel.ts`), `src/coach/ask/model.ts`
(where the "advice" kind is refused today and how the per-model switch is read), the help set and its
search (`plans/tasks/coach/c2ca-search.md`, `c2cb-help-set.md` and the code they name), the label
"General advice" where it exists already, `src/coach/proseGuard.ts` for the rules a model's line was
held to. `~/yames-coach-design-out/DESIGN.md` only where it speaks of general advice (grep).

**What to deliver.**
1. **The design, first, in `plans/coach/progress/adv1.md`** (one page; copy it to
   `/tmp/coach-orch/s10/adv1-design.md` and commit, then go on: the orchestrator reads it while you
   write entries and may correct it). It settles:
   - the entry's shape (id, the questions it answers / its search terms, the answer, optional "see
     also"), the file it lives in and how locales carry it (the way the help set does it, unless that
     is wrong for this);
   - the switch: one constant that ships `false` (name it like `ROUTER_OFFERED`); with it off Ask
     behaves exactly as today in every path (model Off, a model on, phone);
   - where an answer shows with the switch on: (a) no model loaded and on phones (rule-made: a typed
     question that the commands, cards and help do not answer and that an entry matches well);
     (b) a model loaded and its choice says "advice": the entry found by the same lookup, never the
     model's words; in both the card is labelled "General advice" and says nothing about the player;
   - what is said when nothing matches well enough: the honest line Ask has today, never a weak match
     (state the threshold and how you chose it);
   - what adv2 (the lookup and the wiring) needs from you and by when: **the format milestone**: the
     entry type, the file with at least ten real entries, committed; then
     `git rev-parse HEAD > /tmp/coach-orch/s10/adv1-format`.
2. **The English entries**: about 60 to 80, covering what a guitar or bass player asks a teacher
   that the app cannot measure an answer to: how to practise (slow first, short and often, one thing
   at a time, when to raise the tempo, what to do on a plateau, how to end a session), the metronome
   (why, subdivisions, off-beats, playing behind / ahead of / on the click as a skill), chord changes,
   strumming and picking hand (alternate picking, economy, string skipping, muting), fretting hand
   (pressure, finger placement, stretches as fingering, not as body advice), legato, bends and vibrato
   in general terms, speed, clean playing, learning a song, memorising, rhythm reading and tab, ear,
   playing with a backing track / a jam, bass (plucking, muting, locking with the drums), nerves and
   motivation in plain words. Where the app has a place for it, name the place ("the Speed ramp tool
   does this") without promising a result.
3. **The rules every entry keeps** (write them at the top of the file's README or the design, and
   give them to the readers):
   - never a claim about this player, said or implied: no "you rush", no "since your changes pull
     ahead", no "your stiff hand", no "again", no "still"; an entry answers the question as asked and
     speaks of players in general ("a change that arrives late usually means the fingers leave late");
   - nothing the app would have had to measure; no numbers presented as the player's;
   - no instrument set-up or repair (action, saddle, truss rod, intonation, strings' gauge as a fix),
     no body, health or stretching advice beyond "stop if it hurts and see someone qualified", **no
     tuning** (the app has no tuner yet: owner's rule), no gear shopping;
   - "the pass mark", never "the bar"; the app's own names for its screens and tools;
   - a teacher's register: plain, short (two to four sentences, about 60 words at most), one idea, no
     hype, no exclamation marks, nothing a good teacher would call wrong or folklore;
   - an entry never tells the app to do anything and offers no button (text only, this leg).
4. **Two independent sonnet reads of every entry** (fresh readers, different briefs): one as the
   guard's adversary (does any line state or imply something about the player, the instrument's
   set-up, the body, tuning, a measurement?), one as a guitar and bass teacher (is it right, is it the
   first thing a teacher would say, is anything folklore?). Fix what they find; record counts in the
   progress file. Then `adv1-done`.
5. Tests for the data only (shape, ids unique, length bound, the banned-words list above as a test:
   "you", "your" allowed only in the imperative sense is hard to test: test the hard words: "again",
   "still", "since you", "tun", "saddle", "truss", "action", "stretch your"): vitest file by name.

**Not yours:** the lookup, the wiring into Ask, layout scenes (adv2); the other locales (adv3). Do not
change the choice prompt, the grammar or the tool registry. Gates: tsc, your vitest file.

## adv2: the advice lookup, the Ask wiring, tests, layout scenes (starts at adv1's format milestone)

Branch `coach-adv2` from the sha in `/tmp/coach-orch/s10/adv1-format` (the orchestrator sets the
worktree up). Read `plans/coach/progress/adv1.md` (the design is your contract; where it is unclear,
write your reading in `progress/adv2.md` and go on).

1. The lookup: reuse the help search's machinery (do not write a second ranker); the threshold from
   the design, with tests of near misses (a question about tuning, about the player's own numbers,
   about set-up: no entry; an unrelated question: no entry; fifteen real phrasings: the right entry).
2. The switch (the design's constant, `false`): **with it off, nothing changes**: a test renders the
   same Ask answers for a list of questions with the entries present and the switch off as on `coach`
   today; the existing Ask suites stay green untouched.
3. With it on (tests flip it through the module's own seam, never by editing the constant): model Off
   and phone: a typed question that nothing else answers and an entry matches → the entry's card,
   labelled "General advice". A model loaded and its choice is "advice" → the same lookup on the
   player's question; the model's words are never shown; no match → today's honest line. Nothing here
   may run during a Take in a way that commits a render (the Ask rules that exist already apply).
4. The card: the existing card kind for help answers if it fits, with the label; follows the theme.
   Layout scenes in the Ask spec that owns help answers (desktop and 360 px phone; the switch turned
   on through the test seam): the card inside its panel, the label visible, nothing off the edge.
5. Strings the card needs (the label, the no-match line if new): English, plus the fourteen locales
   only if a string is new (sonnet translators, each read by a second reader).
6. Gates on the DGX queue: tsc, the vitest files you touched by name, the Ask layout specs you
   touched. `adv2-code` when the code is complete (a reviewer reads `useCoachPanel.ts` /
   `askModelTurn.ts` diffs), `adv2-done` when gated.

## adv3: the fourteen locales of the advice entries (starts at `adv1-done`)

On `coach-adv1`'s head in its own worktree and branch. Sonnet translators, at most four at a time,
one locale each, given the entry rules and the app's glossary for that locale (the screens' and
tools' names as the locale's JSON already has them; "the pass mark" as that locale already says it);
then a second fresh reader per locale (a native-register read against the English: nothing added,
no claim about the player introduced by grammar, the instrument words right for guitar and bass).
The locale test for the entries (every id in every locale, the length bound scaled sensibly). WIP
commit after every two locales. Gates: tsc, the entries' vitest files, `i18n.locales.test.ts`.

---

## win2: the five Windows-only layout failures, and `rtx-gate.ps1`'s self-checkout

The five (they fail on the RTX only, at delivery 2f's and 2g's heads alike; details in
`plans/coach/HANDOFF-S9.md` "The gates as they came out" and, while the queue keeps it,
`job logs coach-s9-rtx-readlog2 -n 130`):
- `grading.spec.ts:190` (Russian at 360: the pair fits "small" on Windows fonts where Linux stacks it);
- `session-contrast.spec.ts:68` (a hidden screen-reader line measured against #725207 in ivory);
- `songs-seek.spec.ts:372` and `stage.spec.ts:150` (frame timing);
- `theme-faces.spec.ts:110` (the wizard's "Skip, I'll set this up later" in ivory: 4.44 against 4.5:
  **a real, tiny contrast miss: fix the colour, through the theme's tokens, not the test**).

For each: read the spec and the code, decide whether the app or the test is wrong, and make it true
on both machines: a test that asserted a Linux font's wrap gets an assertion that holds for either
outcome that is correct (both layouts inside the row, nothing clipped), an sr-only line is left out
of a contrast measurement by what it is (not by a list of ids), a frame-timing scene waits on the
state, not on time. **Do not weaken a check to make it pass**: say in the progress file what each
check still catches.

`rtx-gate.ps1`: the fix is in `plans/coach/progress/win1.md` (lines 36 to 40: call `& git.exe
rev-parse` directly, as `rtx-probe.ps1` does). Make it, and read the rest of the script for the same
quoting pattern.

**Verification.** On the DGX: tsc, the five specs by name (they must still pass here), the vitest
files you touched. On the RTX, **one window only, before 08:00**: when your fixes are committed,
`touch /tmp/coach-orch/s10/win2-code` with the sha inside and tell the orchestrator in your report or
stop there if it is past 07:15: the orchestrator runs the RTX side (the tools copy, a gate at a sha
that is not the clone's HEAD, the five specs). You do not submit RTX jobs yourself. If the RTX run
cannot happen before 08:00, the fixes ride on the 17:00 delivery's shards.

## pol5: the reviews' open LOW notes that a tester could meet

Work list (each with its review file; read the finding, then the code):
1. **inst3 LOW-3** (`/tmp/coach-orch/s9/inst3-review.md`): answer "What do you play?", then pick the
   same instrument in Settings → Devices: the question's Undo stays live and would unpick a Settings
   choice. Fix as the review says (a pick generation carried in the published choice, compared in
   `instrumentUndoGood`; `progress/pol4.md` row E says where it has to be published). Also its LOW 1
   and 2 (stale test titles; the A, Undo, B, Undo sequence test).
2. **fin1b L-a** (`fin1b-review.md`): a store call that never answers holds Today's starts until
   restart. An expiry that does not say "failed" (the slow write may still land): release the hold
   after a bound, say nothing untrue, and make a late answer harmless. L-b if it is small.
3. **pol4b's finding 1** (`pol4b-review.md`): the fake-timer test for the 7 s expiry
   (`CHOSEN_PENDING_MAX_MS`), and that a later resolve leaves `chosenPending` false and resets
   `chosenWaitOver`.
4. **pol4's A4** (`progress/pol4.md` rows 13 and 14): (a) a plateau card's "Rest it till Monday
   4:49 AM": a rest ends on a day, not at a minute: say the day ("till Monday"), in every locale's
   existing date form, if that is a display change only; if it needs the planner to change, leave it
   and say so. (b) Paths at 1160 px wide, the suggestion 34 px short: take the picture first
   (`YAMES_SHOT_DIR`), fix it only if the picture shows a defect, with a layout scene.
5. **pol3b's four LOW** (`pol3b2-review.md` findings 1 to 4): fix those a tester could meet (4: a
   hidden finisher Undo that reappears; 3: a benchmark said under the old id is said again once);
   1 and 2 need a broken clock or a full store: fix only if it is three lines, else leave and say so.
   **pol3b's L1** (the double-press blip when Play arms a count-in): it lives in `ipc.ts`
   `togglePlayback`; fix it if the change is small and has a test; it then goes to the reviewer.
6. **pg1's LOW 2 and 5** (`pg1-review.md`): LOW 2: `Jam loaded:` uses the library's name and does not
   name a jam the runner would refuse (unsaved edits), with the eval world taught the same. **This is
   the one named exception to the frozen prompt, and it is narrow**: the rendered choice prefix must
   stay byte-identical to the training snapshot for every state except a loaded jam with unsaved
   edits or with an on-screen name that differs from its library name; the test that compares the
   prefix with the snapshot must pass untouched. If you cannot keep that, leave LOW 2 and say so.
   LOW 5: `titleIndexes` keyed by the list only: make `namedBy` private or key by `titleOf` too.
   **NOT LOW 3** (`evalWorld.ts:284`): it changes the prompt's eval and waits for a retrain.

Order: 1, 2, 3 first (the store and Today paths: `touch /tmp/coach-orch/s10/pol5-code` with the sha
when these three are committed, so a reviewer starts while you go on), then 4, 5, 6 (a second marker
`pol5-code2`). Anything not green by 13:00 stays out; say which. Strings in fifteen locales where a
string changes (sonnet translators, a second reader each). Gates on the DGX queue: tsc, the vitest
files you touched by name, the layout specs of the screens you touched (`today-line`, `today-mine`,
`reminder`, `ask`, `ask-tools`, `paths` as they apply).
