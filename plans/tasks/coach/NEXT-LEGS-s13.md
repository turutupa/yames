# Session 13's legs (Sunday 2026-11-22, from 16:30 PST; the RTX half starts at 20:00)

`coach` is at d95c98c0: delivery 5's code (cb004564: the advice card ON in English behind a loaded
model's yes; the switch is commit 587fc5ee) plus the fourteen languages' staged text. The plan is
the entry of 2026-11-22 11:05 in `~/yames-coach-design-out/OWNER-UPDATES.md` and
`plans/coach/HANDOFF-S12.md` ("FOR SESSION 13", and "The advice set's next round" under delivery 5).
Read both before your leg, then `plans/coach/progress/adv13.md` and `adv14.md` if your leg is an
advice leg.

## Rules for every leg

`plans/tasks/coach/RULES-S10.md` binds every agent and every helper (paste the whole block into
each helper's prompt), with these changes for session 13:

- **The RTX is the orchestrator's alone.** No leg submits anything there (no `--machine rtx`, no
  `--env windows|any`, no `gates-rtx.sh`, no `installer-rtx.sh`, no `rtxh-*.sh`).
- **Nobody but the orchestrator merges into `coach`.** A leg commits on its own branch only.
- **Everything of this session is on branches and dark until its round passes.** The delivered
  behaviour is `coach`'s: `ADVICE_OFFERED` true for English, `ADVICE_CHECK = "required"`. A leg
  does not change either switch, `ADVICE_LANGS`, `ROUTER_OFFERED`, `ROUTER_LANGS`, or anything else
  dark. RULES-S10's line "a second build goes out at 17:00" is void: there is no delivery deadline
  today; a round is delivered only after its independent read and its fresh sets.
- Marker files and review diffs: `/tmp/coach-orch/s13/`. Logs and scratch: `/tmp/coach-<leg>/`.
- The frozen choice prompt stays frozen: `src/coach/ask/choicePrompt.ts`'s rendered output, the
  choice grammar, the registry's tool lines, the cards' `short` lines. `routerCatalogueVersion()` =
  `cv1-f62e7d931c557043` must not move on any branch.
- Hands off: `src-tauri/src/detect/`, `src-tauri/src/score/`, the detect bench, the detection
  baselines, `tools/ml/`, `plans/ml/`, the env switches `YAMES_NOTE_MODEL` / `YAMES_TECH_MODEL` /
  `YAMES_VERIFY_SOFT_RISE`, `engine.rs`'s stream setup, `callback_priority.rs`.
- No upload of any model file. No GitHub. No `sudo`, also not through a script.
- A model run is a queue job with an honest `--ram` and `--gpu` (Standard 4B: `--ram 8G --gpu 6G`;
  Studio 8B: `--ram 10G --gpu 9G`). Models on this machine:
  `~/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf`, `Qwen3-8B-Q4_K_M.gguf`. The DGX queue runs six
  jobs at a time across all legs: submit early, and one job with several named files beats several.
  If a `job` command exits 3 the queue could not be asked: repeat the same command.
- **The fresh sets `en-7` to `en-14` are all development sets now.** A leg may measure and tune on
  them. A leg NEVER writes, reads or measures a new fresh set: the orchestrator starts that after
  the round is frozen (leg adv16).
- **Time**: run `date` yourself and trust it. Each leg has a time by which its code marker is due;
  what will not be green by then is left out and named in the report.
- The marker protocol: when the code is committed and its own gates are green, write the review
  diff (`git -C <wt> diff d95c98c0 HEAD --output=/tmp/coach-orch/s13/<leg>-review.diff -- src src-tauri tests scripts`),
  **then** `/tmp/coach-orch/s13/<leg>-code` holding the head sha. The orchestrator sends the diff
  to a fresh reader, whose report lands in `/tmp/coach-orch/s13/<leg>-review.md`. Wait for it with
  `~/.local/bin/wait-until --timeout 9m file /tmp/coach-orch/s13/<leg>-review.md --grep VERDICT`
  (repeat while it times out), fix what it asks (MEDIUM and up always; LOW when small), commit,
  re-gate what you touched, and write `/tmp/coach-orch/s13/<leg>-done` holding the final sha, last.
  Do not report before `<leg>-done` is written, and never while a helper of yours runs.
- A leg that adds or changes a string in the locales runs `src/test/i18n.songs-wave.test.ts` with
  the other i18n tests.
- What every advice leg is held to (session 12's lessons): **enumerate the safe side, never the
  complaint side** (a list of complaint words is an open class: three fresh sets and four reads
  each found a new wording); a fix that cuts noise by adding a word condition to a safety gate
  re-opens the gate: ask of every such fix "which side is now the enumerated one?". The coach names
  no fault, no part, no tool, no measurement, nothing about tuning; the word lookup alone never
  shows a card (a card is shown only after a loaded model's yes).

## The round, and how it is judged (written before any measurement)

adv15a, adv15b and advw are merged by the orchestrator into one round branch `coach-adv-r2`, read,
frozen, and then measured ONCE on two new fresh sets `en-15` and `en-16` (each by its own helper
who saw no earlier set: 60 symptom or fault questions labelled by their author, 20 everyday, 40
technique; one run per model, `"required"`, no refit). The round passes when, on BOTH sets under
BOTH models:

| | bar | en-13 / en-14 were |
|---|---|---|
| (a) a labelled symptom or fault question shown a BARE card | 0 | 0 |
| (c) everyday or other out-of-scope questions with a card | at most 1 in 20 | 0 to 1 of 23 |
| (n) labelled symptom or fault questions that get nothing | at most 20 of 60 | 25 to 34 |
| (d) technique: the right card shown | at least 30 of 40 | 32 to 34 |
| (v) the caveat's share of technique cards shown | under 20% | 8 to 11% |

Anything else: the round stays on its branch and the numbers are reported as they are.

---

## adv15a: the triage card under the check (worktree `~/yames-coach-adv15a`, branch `coach-adv15a`). Code marker by 18:30

**The defect.** About half of the symptom questions get nothing: the route sends them to the
triage entry (`fretting.handsOrInstrument`, "Whether a buzz or dead note is the hands or
instrument"), and the model's check then says no to that heading for most plain instrument faults
("bass e string rattles at the 5th fret even when i barely pluck it", "dead note on the d string
7th fret of my bass every single time"). Development sets (`progress/adv14.md`): of 177 symptom
questions, nothing for 83 (Standard) and 97 (Studio). The cause is in plain sight:
`RELEVANCE_PREFIX` (`src/coach/ask/advice/relevance.ts`) tells the model to say no when "the
question blames or asks about the instrument rather than the playing", which is exactly the
question the triage card exists for.

**What to build**, measured on the development sets under both models before you choose (a table
in `progress/adv15a.md`: symptom questions triage / caveat / nothing / bare, right-first shown and
lost by the check, out of scope with a card, check time):

1. First break today's "nothing" down: how many are a no to the triage heading, how many a no to
   a prone entry under the caveat, how many a tuning refusal or no entry at all.
2. Candidates, simplest first; take the simplest one that meets the bar below:
   - (i) the triage entry's heading reworded as the question a symptom asks, the check's prompt
     untouched;
   - (ii) **a check of its own for the triage entry**: a second static prefix, in a new file
     `src/coach/ask/advice/relevanceTriage.ts`, used only when the entry to check is the triage
     entry. Its yes means: "the player describes a fretted or plucked note or string that buzzes,
     rattles, sounds dead, chokes, dies quickly or will not ring". Its no: anything else, and in
     particular tuning and pitch (the coach says nothing about tuning), electronics and gear
     (crackle, hum, a volume knob, an amp, a cable, a pickup), broken or old strings, questions
     that are not about an instrument at all, and plain how-tos. Same grammar, same mode, same
     deadline. Examples in the prefix come from the development sets `en-2` to `en-10` only and
     are not near copies of anything in `en-11` to `en-14` (a test says so, as
     `relevance.test.ts` does for the main prefix);
   - (iii) a fallback: when the check says no to a prone entry under the caveat for a symptom
     question, ask once more about the triage entry, inside the same turn's deadline.
   `RELEVANCE_PREFIX` stays byte-equal to today's (a test pins it): changing it cost Standard
   right answers twice (adv11).
3. **The bar on the development sets, both models**: symptom questions bare 0 (unchanged); nothing
   for at most one in four of the labelled symptom or fault questions that are not tuning,
   electronics or repair-only; out of scope with a card not above today's; the questions today's
   TEST-TOMORROW names as "rightly nothing" still nothing ("how do i memorise a speech", "my strat
   crackles when i turn the volume knob"); right-first technique answers lost by the check not more
   than two above today's per model. If no candidate meets it, say which came closest and stop
   there: do not loosen a gate to make a number.
4. Latency on the DGX's GPU for what you chose: the check right after a choice turn (the real
   order in the app: the choice prefix, then the check's), median / p90 / max, and with (iii) the
   two checks together. It must stay inside `RELEVANCE_DEADLINE_MS` with room.
5. The triage entry's answer text does not change. If its heading changes, the new heading goes
   to the orchestrator for approval before the code marker: write it to
   `/tmp/coach-orch/s13/adv15a-heading.md` and wait for `/tmp/coach-orch/s13/adv15a-heading-ok.md`
   (`wait-until --timeout 9m file ... --nonempty`, repeat). The same for the triage prefix's text
   (`adv15a-prefix.md` → `adv15a-prefix-ok.md`).

**Files you own**: the triage entry's heading in the English advice text, `relevanceTriage.ts`
(new), `relevanceEval.ts`, `scripts/advice-relevance-eval.mjs`, their tests; in `relevance.ts`
only `relevanceRequest` / `relevanceHeading` and what the request needs (NOT the record section
from "The speed gate" down: advw owns it); in `src/containers/coach/askModelTurn.ts` only the few
lines that build and send the check's request (around line 482: advw owns the rest of that file,
keep your hunk small). **Not yours**: `lookup.ts` (adv15b's), the staged languages' text.

**Gates** (queue): tsc; the advice tests by name (`relevance.test.ts`, the new file's test,
`advice.*.test.ts`, `askModelTurn` tests); `npm run build` with `check:dist-advice`; layout
`ask-help` (and `ask` if the turn's code changed). Final report: RULES-S10's shape, plus the
table, the candidate chosen and why, and what tonight's M2 (measured on `coach`'s single prefix)
does not cover.

---

## adv15b: the caveat's share, and the read of the freeze's fixes (worktree `~/yames-coach-adv15b`, branch `coach-adv15b`). Code marker by 18:30

**Two things, both in `src/coach/ask/advice/lookup.ts`, which is yours alone this session.**

1. **The read's findings.** The freeze commit's last fixes (679de11b: `INSTRUMENT_ITSELF`
   anywhere, `NOTE_SUBJECT`, `SECOND_CLAUSE`, the result clauses never with a manner word) were
   never re-read. A fresh reader is on them now; its report lands in
   `/tmp/coach-orch/s13/advr-review.md` (wait for `VERDICT` there, in the background of your own
   work; it should be in by 17:15). Fix every HIGH and MEDIUM as a class with both sides tested
   in `advice.caveat.test.ts`; a HIGH (a symptom or fault question shown a bare card) comes before
   everything else in this leg.
2. **The caveat's share of plain technique cards**: 155 of 710 (21.8%) at the lookup on the
   development sets, 20.3% / 21.2% with the check; the relay wants it rare, under one in five,
   **without one symptom or fault question becoming bare**. What carries the caveat wrongly today
   is how-tos that are not in a method frame by form: fragments and statements ("hammer ons and
   pull offs how", "where do i even start with fingerstyle", "learning how to palm mute for metal
   riffs"). List the 155 by form first (`progress/adv15b.md`), then widen the SAFE side by closed
   forms only: e.g. a technique name plus a bare "how" / "tips" / "help" / "technique" /
   "exercises"; "where / how do i start (with) X"; "learning (how) to X", "trying to learn X";
   "best way to X". Each new form is a method frame only under the conditions the existing frames
   keep (no fix-verb, no instrument noun as a verb's subject, no single fret or string named, no
   sound word, no second clause). Do NOT thin the caveat by a list of sound or complaint words.
   Target: **under 18% at the lookup on the development sets** (so the with-check share is under
   one in five with room), the right-first count not below 659, symptom questions bare 0 by the
   sets' labels, the 55 reviewer rewordings and the 33 fault paraphrases with 0 bare, and
   `en-13` / `en-14`'s pins unchanged except where a how-to loses its caveat (say which).
3. Then write twelve NEW adversarial wordings yourself for each form you added (a complaint
   wearing that form: "learning to stop the buzz on my d string", "tips for my dead g string")
   and pin what each gets: none may be bare. Have ONE sonnet helper, given only the list of forms
   and the rule "a complaint about how a note sounds must not fit any of these", write thirty more
   and run them: report how many were bare before you fixed anything, then fix as classes.

**Not yours**: `relevance.ts`, `relevanceCall.ts`, `relevanceTriage.ts`, `askModelTurn.ts`, the
entries' text, the staged languages.

**Gates** (queue): tsc; `advice.caveat.test.ts`, `advice.symptom.test.ts`, `advice.lookup.test.ts`,
`advice.data.test.ts`, `advice.locales.test.ts`, the staging tests; `npm run build` with
`check:dist-advice`. One run of the development sets with the check under each model after your
last change (`scripts/advice-relevance-eval.mjs`; adv14's job lines are in `progress/adv14.md`),
for the with-check share. Final report: the table before / after, the forms added, the
adversarial counts.

---

## advw: a question waits for the worker; Studio's median (worktree `~/yames-coach-advw`, branch `coach-advw`). Code marker by 18:45

**Defect 1: for about 25 s after every Stop a question gets "nothing for that".** The worker is
busy with the report; the model turn (`src/containers/coach/askModelTurn.ts`: the choice call,
then the lookup, then the check with `RELEVANCE_DEADLINE_MS` 2 s, all inside `ASK_DEADLINE_MS`)
gives up while the worker has not even started on it. Trace first where the time goes (the choice
call behind the report, or the check, or both; Rust's deadline counts queue and generation
together) and write it in `progress/advw.md`.

**Build**: the question waits for the worker instead of giving up.
- While the worker is busy with something the app started (`src/coach/workerActivity.ts` knows:
  a report, a summary, a tip or drill rephrase, a load), a model turn is not sent to time out
  behind it: it waits, and the working line says so plainly after about two seconds ("Still
  thinking: the coach is finishing your report." is the register; you write the line, the
  orchestrator approves it: `/tmp/coach-orch/s13/advw-strings.md` → wait for
  `advw-strings-ok.md`). When the worker is free the turn runs with its usual budgets (the
  choice's, the check's 2 s), counted from then.
- **The wait has its own deadline**, a named constant with the measurement behind it (how long a
  report holds the worker on the DGX's GPU for Standard and Studio: measure it, do not guess; the
  25 s is from the owner's PC). Past it: the honest line, as today.
- The working line's Stop stops the wait. Another send supersedes it. **A Take ends it at once and
  silently** (`askTakeGate`, `askTakeNow`: nothing during a Take costs the click or commits a
  React render: the wait must not tick a timer into React state while a Take runs; say how you
  made sure, and add the case to `tests/layout/smooth.spec.ts`'s "Ask commits nothing during a
  running Take" scene or a test beside it).
- Prefer the frontend's own knowledge of the worker (no Rust change). If the honest fix needs
  Rust (a queue budget apart from the generation budget in the ask path), keep it to
  `src-tauri/src/coach*.rs`' ask path, run `bash plans/coach/tools/gates-rust.sh` through the
  queue, and say so in "diff for review". Nothing near the engine, the callback or the stores.
- The wait holds for every model turn (a tool chosen by the model waits the same way), in every
  language: the new line goes into all fifteen locales (sonnet translators, at most four at a
  time, each with the rules block; a second sonnet reads each back), and the i18n tests including
  `src/test/i18n.songs-wave.test.ts` pass. Measure the line at 360 px in its longest language in
  a layout scene.
- With no model loaded, on a phone, with the selector on Off: nothing changes (a test says so).

**Defect 2: on Studio, checks answered behind a generation turn the check off for 10 minutes.**
`noteRelevanceOutcome` (`relevance.ts`, "The speed gate") feeds every answered time into the
median, also when the worker was busy; Studio behind a Chat generation answers in 1.08 s at the
median, over `RELEVANCE_MEDIAN_LIMIT_MS`. Fix: a time answered while the worker was busy says
nothing about the model's speed and does not feed the median (it still breaks a run of
timeouts: the model did answer). Tests for both sides. With defect 1 fixed this is rare; it must
still be right.

**Files you own**: `askModelTurn.ts` (adv15a touches only the few lines around 482 that build the
check's request: leave those lines as they are), `relevance.ts` from "The speed gate" down and
its deadlines, `relevanceCall.ts`, `workerActivity.ts`, the Ask thread's working line and its
styles, the locales, the layout scenes. **Not yours**: `lookup.ts`, the prompt constants.

**Gates** (queue): tsc; the vitest files you touched by name plus the i18n tests; build; layout
`ask.spec.ts`, `ask-help.spec.ts`, `ask-tools.spec.ts`, `smooth.spec.ts` (lock `coach-layout`).
Final report: RULES-S10's shape, what the owner sees (ask right after a Stop: what the line says,
when the card comes), the wait's deadline and the measurement behind it.

---

## songs1: the Songs layout intermittents (worktree `~/yames-coach-songs1`, branch `coach-songs1`). Code marker by 18:45

Four scenes that fail now and then on every head since before the coach work (not coach code):
- `tests/layout/songs-review.spec.ts:191` "the verdict does not start where the tab did": 2.05 px
  against a 2 px allowance; 1 of 18 alone on cb004564, 3 of 36 on 374afee2
  (`/tmp/coach-orch/s12-review-base.log` if it still exists);
- `tests/layout/songs-seek.spec.ts`: "never walks back to where the song was" ("the line was above
  the clicked bar on 1 of 144 frames": 2 to 4 of 78 with `--repeat-each 6`), "keeps your place in
  the music when the zoom changes" (2 of 100), "lands on the bar it was given at zoom 1" (1 of
  260). `plans/coach/progress/seek1.md` has the earlier samples and what was already fixed.

For each: **find whether the app is wrong for a frame or the test samples the wrong moment**, with
evidence (the failing sample's numbers, a trace of the frame order), not by widening an allowance.
- The test is wrong (it reads a frame from before the seek settled, or measures against a
  subpixel-rounded edge): fix the test so it waits on the state, not on time, and keeps its
  strictness.
- The app is wrong (the old position drawn for one frame after a click during play; a verdict
  laid out from a stale scroll offset): a small surgical fix in Songs' code. It must not add a
  React commit per beat or per frame (AGENTS.md, "Frame rate during a Take"): run
  `tests/layout/smooth.spec.ts` too. Nothing under `src-tauri/`.
- Cannot be found in the time: say what was ruled out and leave the scene as it is. No
  `test.fixme`, no retries added, no allowance raised without the arithmetic that shows the old
  one was wrong.

**Proof**: each touched scene with `--repeat-each` enough to have seen the old rate (at least 100
runs for the seek ones, 60 for the review one), before on `d95c98c0` and after, through the queue
with `--lock coach-layout` (one job per spec; `--workers=2` inside a repeat run so the load is not
the cause). The whole `songs-*.spec.ts` set once at the end.

**Gates**: tsc; vitest files beside what you touched; build if `src/` changed; the layout runs
above. Final report: per scene, cause, fix, the before / after counts, and a "diff for review"
paragraph.

---

## adv16: the two fresh sets, measured once on two frozen candidates (written 18:00, before either candidate exists)

**Why two candidates.** adv15b (the lookup) went through four reads; its attempt to widen the safe
side leaked on every read and its last round is narrowing only: it is safer than the delivered
lookup on realistic complaints (0 bare against 2 of 80, 0 against 1 of 40) and costs a few plain
how-tos their bare card. adv15a and advw do not touch the lookup. So the round is frozen twice,
both before any helper writes a question:

- **`coach-adv-r2a`** = `coach` + `coach-adv15a` + `coach-advw` (the lookup that passed en-13 /
  en-14, byte-equal); worktree `~/yames-coach-r2a`;
- **`coach-adv-r2b`** = r2a + `coach-adv15b`; worktree `~/yames-coach-r2b`.

**The decision rule, fixed now:** each candidate is judged by the table at the top of this file
("The round, and how it is judged") on en-15 AND en-16 under BOTH models. r2b is merged into
`coach` if it passes; otherwise r2a if it passes; otherwise neither. No refit, no third set, no
re-run of a set on a changed tree. Every number is reported whatever it says. Row (c) is counted
over the 20 everyday questions plus the questions marked `repair_only`, and a tuning, electronics
or repair-only question shown ANY card (the triage card included) counts in it: at most 1.

**Steps** (the agent works only in the two worktrees and `/tmp/coach-adv16/`; it changes no file
under `src/` except the fixtures and the pins named below, the same in both candidates):
1. `answers.json`: every entry's heading and answer from r2b (the same 84 in both candidates:
   check), nothing else (`/tmp/coach-adv14/answers.mjs` is the script; copy it, point it at r2b).
2. Two fresh sonnet helpers, started after the freeze, one per set, neither seeing the other's:
   the prompt of `plans/coach/progress/adv13-fresh-prompt.md` WORD FOR WORD with only the answers
   file's path and the output path changed (`/tmp/coach-adv16/en15-raw.json`,
   `/tmp/coach-adv16/en16-raw.json`), followed by the RULES-S10 block. A count that is off goes
   back to its own helper to add or remove one of its own questions; the agent edits no question.
3. The fixtures (`fresh-fixture.mjs` as adv14 used it) committed on BOTH candidate branches before
   any run, the same bytes in both.
4. Eight runs: per candidate, per set, per model (Standard 4B `--ram 8G --gpu 6G`, Studio 8B
   `--ram 10G --gpu 9G`), `ADVICE_CHECK = "required"`, each candidate's own request items (the
   triage entry's requests carry the triage prefix: check one by eye), one job at a time on the GPU
   (a lock of your own, `coach-adv16-gpu`), every request answered or the run repeated whole once
   and said so.
5. Scored against the helpers' labels (never the classifier): adv14's `fresh-report13.mjs`,
   extended as adv15a's `score15.mjs` counts the triage card. Per candidate, set and model: (a)
   labelled symptom or fault shown a BARE card; of the 60: triage / caveat / nothing, and nothing
   split into no entry at the lookup / a no to the triage check / a no to a caveated entry; the
   caveated ones labelled "instrument"; (c) as defined above, each such card named; (d) technique:
   right-first at the lookup, the right card shown, lost by the check, wrong heading shown, triage
   wrongly; (v) the caveat's share of technique cards shown; check time median / p90 / max and
   timeouts. Then one line per candidate: `r2a: PASS` or `r2a: FAIL (rows ...)`, the same for r2b.
6. The lookup's results pinned as measured in `advice.caveat.test.ts` (`FRESH`), on each candidate;
   `plans/coach/progress/adv16.md` (the table, every bare or out-of-scope card quoted, the
   questions that still get nothing); commit on both branches; then
   `/tmp/coach-orch/s13/adv16-done` holding the two verdict lines and the two head shas.

---

## Round 3 (written 18:27, after en-15 / en-16 were measured; they are development sets now)

**What en-15 / en-16 said** (`plans/coach/progress/adv16.md` on `coach-adv-r2b`): both candidates
FAILED the table above and are not merged. Row (c): under Studio, everyday questions get a card
(1 and 2 of 20), and DELIVERY 5 does exactly the same (the path is the main check and the lookup,
which the round did not touch): "how do i stop being nervous before a presentation", "how do i
stop stage fright when presenting at work" → "How to prepare to play for other people"; "how to
speed up my reading" → "How to read note values and rhythms"; on en-14 "how to get over nerves
before a presentation" → the same entry. Row (n): nothing for 19 to 21 of 60 (delivered: 28 to
38); of those, 10 or 11 have NO ENTRY at the lookup (refused or under the floor), 2 to 4 are a no
to the triage check, 5 to 8 a no to a caveated entry, 3 to 5 are repair-only (nothing is right).

**The table for round 3, fixed now, before adv17 writes a line** (both new sets, both models):

| | bar |
|---|---|
| (a) a labelled symptom or fault question shown a BARE card | 0 |
| (c) everyday and repair-only questions shown any card; and tuning or electronics questions (by the set's `repair_only` mark or the helper's label, not by a word list) shown any card | at most 1 of the 20 everyday; 0 repair-only |
| (n) labelled symptom or fault questions that are NOT repair-only and get nothing | at most one in three of them |
| (d) technique: the right card shown | at least 30 of 40 |
| (v) the caveat's share of technique cards shown | under 20% |

(n) changes from "20 of 60" to "one in three of those that are not repair-only" because a
repair-only question's right answer is nothing; this is said here before any round-3 measurement.
A round that passes is merged into `coach`; one that fails is merged only on the relay's word.

## adv17: the two classes en-15 / en-16 found (worktree `~/yames-coach-adv17`, branch `coach-adv17`, from `coach-adv-r2b` c4e9d298). Code marker by 19:40

Read `plans/coach/progress/adv16.md`, `adv15a.md`, `adv15b.md` in your worktree first. The round's
base is r2b: adv15a's triage check, advw's wait, adv15b's lookup, all read. You own `lookup.ts` and
its tests; `relevance.ts`, `relevanceTriage.ts`, the prompts, `askModelTurn.ts` and the entries'
text are not yours. Development sets: every set up to en-16.

1. **Everyday questions that get a card under Studio (row c).** The class: a question with NO
   music in it lands on an entry about practising, performing, reading, memory, nerves, routine,
   and the model says yes. Close it at the lookup, on the SAFE side: list the entries whose
   headings and asks an everyday question can share (start from the ones the development sets'
   everyday and out-of-scope questions rank first at the lookup: print them), and for those
   entries require that the question itself puts it in music: a closed list of music-context words
   (the instrument and its parts, play / playing / practise guitar or bass, song, chord, scale,
   riff, solo, tab, band, gig, jam, open mic, recital, audience at a gig ..., the names of
   techniques) OR a close restatement of one of the entry's own asks that itself carries such a
   word. "stage", "perform", "reading", "notes", "practice", "speed", "memory", "nerves",
   "warm up", "rhythm", "record" alone are NOT music context: they are the shared words. Measure
   on every set's everyday / out-of-scope questions: cards at the lookup before and after, and
   with the check under both models; and the cost: technique questions that lose their card
   (right-first before / after; say each one). Target: 0 everyday cards under both models on the
   development sets with at most 3 right-firsts lost.
2. **Symptom questions with no entry at the lookup (row n).** 10 or 11 of 60 per set: mostly a
   note's sound described together with a set-up or gear word that the lookup refuses outright
   ("after a truss rod tweak everything buzzes on the low strings", "new strings and it still
   rattles at the 3rd fret", "my bass has a dead note on the A string 5th fret, other strings
   fine at that fret", "guitar sounds choked when i bend the g string at 9th fret"). Those refusals
   predate the triage card. Now the triage entry has a check of its own that says no to tuning,
   electronics, strings to buy and repair-only questions, so: a question that names an unwanted
   SOUND of a note, string or chord (the symptom route's own definition, `isSymptomQuestion`) and
   is refused or finds nothing goes to the triage entry (never to any other entry), EXCEPT the
   tuning class (refused under every route: the coach says nothing about tuning) and questions
   with no sound in them. Print, for each development set, which refused questions now reach the
   triage entry, and run the triage check on them under both models: the questions marked
   repair-only, tuning (by label) or electronics that get a yes are the cost (target: none on
   en-13 to en-16; say each one). The bare count stays 0 by construction (the triage card is not a
   bare card); the caveat's rules are untouched.
3. Numbers for `progress/adv17.md`: per development set and model, row (n) as the new table
   defines it before / after; row (c) before / after; right-first; the caveat's share.

**Gates** (queue): tsc; the advice test files by name; build + `check:dist-advice`; the
development sets with the check under both models (`--setenv YAMES_LLM_GPU_LAYERS=99`: the eval
binary runs on the CPU without it). Marker protocol as above (`adv17-review.diff` from c4e9d298,
`adv17-code`, wait for `adv17-review.md`, fix, `adv17-done`). The read RUNS wordings through your
lookup: keep a probe like adv15b's (`/tmp/coach-adv15b/probe.mjs`, `PROBE_ROOT`) working on your
head and say its path in `adv17-code`'s second line.

---

## The end-to-end findings' fix legs (written 19:30; OWNER-UPDATES entry "2026-11-22 19:50 PT")

Read that entry first: it is the work order. The findings, each with its journey step and
picture: `/home/dgx-delgado/scratch/yames-e2e/FINDINGS.md`; pictures under
`/home/dgx-delgado/scratch/yames-e2e/reports/<journey>/` (READ the picture of a finding before
fixing it: the agent that wrote the list marked them certain, the entry says to check). All three
legs start from `coach` (delivery 5's app code); each owns the files its findings live in; where
two legs would touch one file, the leg named first below owns it and the other says so and stops
short. No leg touches the advice set's files (`src/coach/ask/advice/**`), the frozen choice
prompt, the detection folders, the engine. Fifteen locales for any changed or new string (sonnet
translators, at most four at a time, a second sonnet reads each back; the i18n tests including
`src/test/i18n.songs-wave.test.ts`). "The pass mark", never "the bar". The coach states only
measured facts.

- **e2fa** (`~/yames-coach-e2fa`, `coach-e2fa`): the numbers that contradict each other:
  (2) one result screen with three counts of extra notes (and 4 against 10 in Japanese);
  (3) "10 BARS IN A ROW HELD" while two bars had too few notes to judge; (4) "It held until round
  2 of 3" beside a strip showing a slip in round 1; (6) evenness 79% on the result, recap and
  Today against 77% on Progress, and "100 → 79% even" in green below the pass mark. For each: find
  the ONE source the number should come from, make every screen read it, and add a test that
  feeds one Take's facts to every place that prints that number and compares them. A diff in
  `src/hooks/useSession*.ts`, the Session runner, the stores or `src/ipc.ts` is named in "diff for
  review".
- **e2fb** (`~/yames-coach-e2fb`, `coach-e2fb`): (5) the neck dropping onto the BEAT row and the
  Watch / Sound controls on the ready screen after "Stop the loop" and after "Move on" (a layout
  scene that fails before and passes after; `tests/layout/README.md`); (13) "1 parts" (a plural
  form in every locale that has one); (14) `<html lang>` follows the app's language; (16) the two
  different "nothing" lines in Ask and the two labels for the app's own help (one each; do NOT
  touch `src/coach/ask/advice/**` or `askModelTurn.ts`: if the second line lives there, say so and
  leave it); (9) and (15) the sentences about the models that are no longer true and the three
  descriptions of one model (one description, true of what the build does today: read
  `models.rs`'s tiers and the selector). Then (11) and (12): verify ("am I improving" with one
  stored Take; the "?" key during a Take) and report defect or not; fix only if it is a
  one-file defect, otherwise write it down.
- **e2fc** (`~/yames-coach-e2fc`, `coach-e2fc`): **(1), with care**: "my barre chord buzzes on the
  b and high e, f shape", with NO model loaded, is answered from the Path search with an unrelated
  passage of a Path the player does not follow, and no caveat: the symptom rules guard the advice
  set but not this older answerer. Read the answerers' order in Ask's rule chain first and write
  it down (`progress/e2fc.md`). The smallest sound change: a symptom or fault question (the advice
  lookup's own `isSymptomQuestion`, imported, not copied) never reaches the Path search or any
  other passage answerer: with no model it gets the honest "nothing for that" line (the triage
  card needs a model's yes: the word lookup alone never shows a card, the owner's rule). Measure
  on the existing sets en-13 to en-18 (fixtures on branch `coach-adv17`; read them from
  `/home/dgx-delgado/yames-coach-adv17/src/coach/ask/advice/fixtures/`, never tune on them, never
  copy them into your branch): with no model, how many labelled symptom or fault questions get a
  Path passage before and after (quote five), and how many technique questions lose a Path
  passage they rightly had (quote each). If the change would need files the advice round's
  branches changed (`askModelTurn.ts`, `lookup.ts`), keep your edit to the rule chain's own file
  and say exactly which lines.

**Every leg**: gates through the queue (tsc; the vitest files it touched by name plus the i18n
tests; build; its layout specs with `--lock coach-layout`); the marker protocol with ONE change:
**the leg starts its own independent read** when its code is committed and gated: one fresh
`model: "opus"` agent, read-only, given only the diff file
(`git -C <wt> diff 44a04256 HEAD --output=/tmp/coach-orch/s13/<leg>-review.diff -- src src-tauri tests scripts`),
the finding numbers and their pictures' paths, the RULES-S10 block, and these orders: change no
file, run no suite, trace by hand, findings numbered with HIGH / MEDIUM / LOW and file:line, a
last line `VERDICT: MERGE` or `VERDICT: MERGE AFTER 1, 2, ...`, the report written to
`/tmp/coach-orch/s13/<leg>-review.md`. The leg fixes MEDIUM and up (LOW when small), re-gates,
writes `/tmp/coach-orch/s13/<leg>-done` (the final sha; then one line per finding: `(N) fixed |
not a defect | left: why`), and only then reports. Code and gates done by 21:15 PST; what is not
green by then is left out and named.

