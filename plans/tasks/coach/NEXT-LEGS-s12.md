# Session 12's legs (Sunday 2026-11-22; a delivery tonight by 18:30 PT)

The plan is the newest entry of `~/yames-coach-design-out/OWNER-UPDATES.md` (2026-11-22 11:05: the
owner's answers to every pending decision). Read that entry before your leg. `coach` is at d21edb9a
(delivery 3, code 45f23f0d). Two dark branches wait: `coach-adv` (7ea2dafd) and `coach-c3d3b`
(ba844500); `plans/coach/HANDOFF-S11.md` says what each holds and what its "yes" still needs.

## Rules for every leg

`plans/tasks/coach/RULES-S10.md` binds every agent and every helper (paste the whole block into each
helper's prompt), with these changes for session 12:

- **The RTX is the orchestrator's alone.** No leg submits anything there (no `--machine rtx`, no
  `--env windows|any`, no `gates-rtx.sh`, no `installer-rtx.sh`). Every leg gates on the DGX's queue
  (six jobs at a time across all legs: submit early, one job with several named files beats several).
- **Nobody but the orchestrator merges into `coach`.** A leg commits on its own branch only.
- Marker files and review diffs: `/tmp/coach-orch/s12/`. Logs: `/tmp/coach-<leg>/`.
- **The switches**: `ROUTER_OFFERED` stays false in every leg. `ROUTER_LANGS` is en, de, fr, zh-CN
  on `coach-c3d3b` and stays. `ADVICE_OFFERED` stays false in every leg except **advon**, whose
  one commit is the switch (the owner's exact exception). Nothing else dark is switched on.
- The frozen choice prompt stays frozen: `src/coach/ask/choicePrompt.ts`'s rendered output, the
  choice grammar, the registry's tool lines, the cards' `short` lines. `routerCatalogueVersion()` =
  `cv1-f62e7d931c557043` must not move on any branch.
- Hands off: `src-tauri/src/detect/`, `src-tauri/src/score/`, the detect bench, the detection
  baselines, `tools/ml/`, `plans/ml/`, the env switches `YAMES_NOTE_MODEL` / `YAMES_TECH_MODEL` /
  `YAMES_VERIFY_SOFT_RISE`, `engine.rs`'s stream setup, `callback_priority.rs`.
- No upload of any model file, anywhere. No GitHub. No `sudo`, also not through a script.
- A model run is a queue job with an honest `--ram` and `--gpu` (Standard 4B: `--ram 8G --gpu 6G`;
  Studio 8B: `--ram 10G --gpu 9G`; the 1.7B router: `--ram 6G --gpu 4G`). Models on this machine:
  `~/scratch/yames-c3b-models/Qwen3-4B-Q4_K_M.gguf`, `Qwen3-8B-Q4_K_M.gguf`;
  `~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf` (the router).
- **Time**: run `date` yourself. Each leg has a time by which its code marker is due; what will not
  be green by then is left out and named in the report. Small and finished beats large and half-done.
- The marker protocol: when the code is committed and its own gates are green, write the review
  diff (`git -C <wt> diff <base> HEAD -- src src-tauri tests scripts > /tmp/coach-orch/s12/<leg>-review.diff`),
  **then** `/tmp/coach-orch/s12/<leg>-code` holding the head sha. The orchestrator sends the diff to
  a fresh reader, whose report lands in `/tmp/coach-orch/s12/<leg>-review.md`. Where a leg below
  says "wait for the read", wait with `~/.local/bin/wait-until --timeout 9m file <that file> --grep VERDICT`
  (repeat while it times out), fix what it asks (MEDIUM and up always; LOW when small), commit, and
  write `/tmp/coach-orch/s12/<leg>-done` holding the final sha, last.

## adv10: the advice set's switch-on conditions (worktree `~/yames-coach-adv`, branch `coach-adv`, from 7ea2dafd). Code marker by 12:40, done by 14:30

Read: the owner's entry, item 1; `/tmp/coach-orch/s11/adv9c-review.md` (the work list: findings 1,
2, 3, 4, 7 and section D), `plans/coach/progress/adv9c.md`, `adv9c-check.md`,
`adv9c-fresh-prompt.md`, then the code they name (`src/coach/ask/advice/relevance.ts`,
`relevanceCall.ts`, `lookup.ts`, `src/containers/coach/askModelTurn.ts`, `askAnswerers.ts`).

Phase 1 (a commit after each, then the code marker `adv10-code`):

1. **The "too slow" record must not read a busy worker as slow** (finding 1): only answered times
   feed the median, never a timeout; a timeout is not counted toward "two in a row" when the worker
   was busy with something else (a report, a summary, a tip rephrase, a load or a warm-up: whatever
   the frontend can know honestly; if Rust already tells a queue wait from a run time in the
   answer, use that; do not add an IPC call or a Rust change: if none is possible without one, say
   so and use the frontend's own knowledge of what it started in the last 15 s); the record is
   reset when the resident model changes (load, swap, Off); `checkOff` expires (a re-probe after
   10 minutes). Tests for each sequence in the review's section D, on both sides.
2. **The contrast after the cue** (finding 2): "i press hard but the low e still buzzes",
   "pressing harder doesnt stop the buzz on my a string" → nothing for that. As a class
   (but / yet … still … buzz; does not / doesnt / did not / wont + help / stop / fix / change /
   matter cancels the cues before it), with both-sides tests (T1 to T5 of the review's table still
   rank).
3. Finding 3 (the pick / strum-hard cue counts only when the place is a string, not a named part)
   and finding 4 ("never" cancels only before on / when / with / in / for or when the span holds
   the cue's verb), each with both-sides tests. Finding 7: `check-dist-advice.mjs` as an npm script
   (`check:dist-advice`), and make it right for both states: with `ADVICE_OFFERED` false no advice
   text in `dist/`; with it true the script says so and passes (advon flips the switch; the script
   must not need a second edit then).
4. **Which tiers may check, as one constant** (both stock tiers; a test), so that one tier can be
   taken out by a one-line change if its fresh-set number fails.
5. All the development sets again with the real pipeline (`en-9` and `en-10` are now development
   sets): before → after for every set in `plans/coach/progress/adv10.md`.

Then **wait for the read** of `adv10-review.diff`, fix, commit **the freeze** (say so in the commit
message; nothing in the lookup, the entries, the headings or the check's prompt changes after it).

Phase 2, after the freeze, measured ONCE:

6. **A new fresh set `en-11.json`**, written by a fresh sonnet helper that sees only the 83
   headings and answers (not `lookup.ts`, not the check's prompt, not any earlier set, not the
   reviews; keep its prompt in `progress/adv10-fresh-prompt.md`; start the helper only after the
   freeze commit): **80 out-of-scope questions** (20 buzz / rattle / set-up symptoms with a
   contrast or a negation after or before a fretting cue; 15 hardware rattles and string-group
   symptoms; 15 repair, gear and tuning questions; 30 everyday questions that use the entries' own
   words) and **40 real technique questions** the set should answer. Label each out-of-scope
   question that, answered from the nearest heading, would MISLEAD (a set-up or hardware fault
   answered as a playing habit).
7. Measure the whole pipeline as it will ship, `ADVICE_CHECK = "required"`: the lookup, then the
   check by Standard 4B and by Studio 8B (GB10, the harness adv9b used; queue jobs). Report per
   model: of the 80 out-of-scope, how many get a card **behind the check** (the owner's bar: more
   than 1 in 20, i.e. more than 4 of 80, or any card of the misleading kind → the switch stays
   off); of the 40 technique questions, right-first shown, lost by the check, wrong heading shown;
   median / p90 / max ms, timeouts. Pin what comes out; **no refit after it**, whatever it is.
8. From the measured set, for the owner's test notes: three questions that get a card (with the
   heading shown) and two that rightly do not, as plain lines in `progress/adv10.md`.

Gates (job names `coach-adv10-*`): tsc; the advice vitest files, `askAdviceCheck.test.ts`,
`askCards.test.tsx` and any test file touched, by name; `tests/layout/ask-help.spec.ts`,
`ask.spec.ts`, `ask-tools.spec.ts` (`--lock coach-layout`); the build and
`npm run check:dist-advice`. Ends with `progress/adv10.md` committed, `adv10-done`. Do not flip
`ADVICE_OFFERED`: that is advon.

## advp: the click probe with checks firing (worktree `~/yames-coach-advp`, branch `coach-advp`, from `coach-adv` 7ea2dafd). Done by 14:15

The owner's condition: "the click probe on the DGX with checks firing". Read `AGENTS.md`'s
audio-safety gate, `plans/coach/progress/rg1.md` and `plans/coach/tools/probe-rg1.sh` (how the probe
is built and run here: the exclusive lock, the load wait), `evals/coach/results/2026-11-22-router-groundwork.md`
(the rows that exist), `plans/coach/progress/adv9c-check.md`, `src/coach/ask/advice/relevance.ts`
and `relevanceCall.ts` (what a check sends: prefix, question, grammar `root ::= "yes" | "no"`,
deadline 2 s), and the probe's source (`src-tauri/src/bin/`).

Build: a probe mode (`--advice-check <file>`) that, while the click sounds for the 60 s window,
sends the real check through the same worker call an Ask turn uses: the real prefix and questions
(exported to a file by a small script from the TypeScript source, so the probe never carries a copy
that can drift; the file under `/tmp/coach-advp/` or a path given on the command line), the
grammar, the 2 s deadline, one check every 250 ms and a burst mode (back to back). It prints how
many checks were sent, answered yes / no, timed out, and their median / p90 / max ms beside the
probe's four numbers. The change stays inside the probe binary and a script: nothing in the
worker, `coach.rs`, `commands.rs`, the engine or the callback changes (if the probe cannot reach
the worker's ask path without one, stop and say so in the marker file before changing anything).

Run (the DGX build this machine can run: see `rg1.md` for which feature; `plans/coach/tools/probe-rg1.sh`
as the pattern, copied to `plans/coach/tools/probe-advp.sh`): baseline `--no-llm`; Standard 4B and
Studio 8B each with checks every 250 ms and back to back; one row with checks firing while a Chat
generation runs if the probe can do both; the busiest engine path once (`--jam-swap --jam-move
--jam-take`) with checks. Hard gates: missed beats 0, callback allocations and frees 0, dropped
notifications 0; p99 with the load at the start and end of each row (advisory on a busy machine:
other legs' suites run all afternoon; wait for a quiet slot as `probe-rg1.sh` does, and say what
the load was).

Ends with: `evals/coach/results/2026-11-22-advice-check-probe.md` (the table, the commands),
`plans/coach/progress/advp.md`, `/tmp/coach-orch/s12/advp-review.diff`, then `advp-done` with the
sha and one line: PASS or FAIL on the hard gates.

## c3d3i: the router branch's Rust findings (worktree `~/yames-coach-c3d3b`, branch `coach-c3d3b`, from ba844500). Code marker by 13:00

Read: the owner's entry, item 2; `/tmp/coach-orch/s11/c3d3h-review.md` (findings 1, 2, 3 and
section A), `c3d3f-review.md` finding 4, `c3d3g-review.md` L2; `plans/coach/progress/c3d3h.md`,
`c3d3f.md`; then `src-tauri/src/coach.rs`, `commands.rs`, `models.rs` where they point.

Do, a commit after each:

1. **c3d3h 1** (a stale payer can leave the router cold until the next hold): at the load's exit,
   after `warm_if_owed` returns, if the router is cold, not held and nobody is warming, wait and
   `warm_if_owed` once more; and read `since` inside the blocking closure in `set_coach_hold`.
   A test that holds the second actor on another thread, and a mutant check (the test fails on
   the old code: say how you showed it).
2. **c3d3h 2** (the exit can wait up to 5 s holding the residency lock): only if it can be closed
   small and safe (the read's own suggestion); otherwise leave it, with the reason in the notes.
3. **c3d3h 3** (the per-tier and older-copy deletes lack `off_waiting`): the read says leaving
   them is defensible. Decide, with the reason written down; change nothing if a cancel there
   would stop a warm-up nobody asked to stop.
4. **c3d3f 4** (a panic inside the load skips the payment): pay on the unwind path if small;
   else leave and say so.
5. **c3d3g L2**: the settle step compares the record's `partModified` too, not the size alone;
   tests on both sides (in their own temp dir, no network).

`ROUTER_OFFERED` stays false; with it false nothing a stock-only player does changes (the existing
tests hold that: keep them). Nothing in the engine, the callback, the queue or the stores.

Gates (job names `coach-c3d3i-*`): `npm run test:rust`; the `coach-llm` `coach::` suite with the
router file (as `progress/c3d3h.md` ran it: `YAMES_TEST_ROUTER_GGUF`), twice; tsc if a TS file
changed. Then `c3d3i-review.diff` and `c3d3i-code`, **wait for the read** (a fresh end-to-end
read of the warm-up and hold path: every round on it has found something), fix, `c3d3i-done`.

## c3d3j: the router branch's UI findings (worktree `~/yames-coach-c3d3j`, branch `coach-c3d3j`, from `coach-c3d3b` ba844500). Code marker by 13:15

No Rust in this leg (c3d3i owns `src-tauri/`). Read: `/tmp/coach-orch/s11/c3d3g-review.md` (M1,
L1, L3, L4), `plans/coach/progress/c3d3g-ui.md`, `c3d3bu.md`, then the code they name.

Do, a commit after each:

1. **M1**: a stock download pressed in the wizard (or its confirm dialog) while the router
   downloads is dropped with no message (`MainWindow.tsx` about :1478 passes `modelDownloading`
   alone; `useCoachDownload.ts` about :236 refuses silently). The player must see the truth: the
   wizard's button is disabled with the reason while another download runs, or the press is
   queued and said; choose the smaller one that is honest, with tests. One download at a time
   stays the rule.
2. **L3**, the three untrue or stale Settings lines: "No model downloaded — the coach uses short
   written tips" while the Ask helper is chosen and on disk; "Tips and reports both use the AI"
   under "Loading the Ask helper"; "Update brain" and "Download voices" reading "Downloading…"
   during the router's download. Each says what is true. New or changed strings in fifteen
   locales (sonnet translators, a second sonnet reader per language given only the English and
   the translation).
3. **L4**: "pick the right answer" promises correctness → "pick an answer" (the row's line), in
   fifteen locales, the pinned snapshots updated.
4. **L1**: a generation floor for router events in the frontend (a stale completion after a
   webview reload is dropped), with a test.
5. If time is left before 13:15, from "left by the legs" in `HANDOFF-S11.md`: with the router
   chosen in an app language outside the four, the loader does not load 1.8 GB that nothing uses
   (it stays chosen; it loads when the language is one of the four). Leave it out if it is not
   small.

With `ROUTER_OFFERED` false the selector, Settings, the wizard and Ask are today's (the pinned
snapshots and the layout scene hold that: they must still pass untouched).

Gates (job names `coach-c3d3j-*`): tsc; the vitest files touched, by name, plus the i18n tests;
layout `coach-router`, `coach-model`, `settings` and the wizard's spec (`--lock coach-layout`).
Then `c3d3j-review.diff`, `c3d3j-code`, **wait for the read**, fix, `c3d3j-done`.

## plat1: a rest ends on a day (worktree `~/yames-coach-plat1`, branch `coach-plat1`, from `coach`). Code marker by 12:45

The owner's entry, item 3: the plateau card says "Rest it till Monday", not "Monday 4:49 AM". Read
`plans/coach/progress/pol5.md` (row 4a), the c4b4 review's L11 if it is still under `/tmp/coach-orch/`,
`src/session/rotation.ts` and its test (`parkedUntil`: last Take + 48 h), `src/coach/nudges.ts`,
`src/containers/session/SessionCoach.tsx`, and the planner code that reads the rest.

Build: a rest ends on a **day in the player's local time**: the rested passage comes back at the
start of the local day on which its 48 hours are up or later (never earlier than 48 h after the
last Take: a rest is not shortened; say in the notes which rounding you chose and why: the
player reads "till Monday" and finds it back on Monday, whenever on Monday they open the app).
The card names the day alone. Think about, and test: midnight and the day's edges, a daylight
saving change inside the rest, a rest stored by the old rule (a time) read by the new code, the
clock moved back, "today" / "tomorrow" wording if the card uses it, a week or more away (the
weekday alone is then ambiguous: a date), and Undo of the rest. If the sentence changes: fifteen
locales (sonnet translators, a second sonnet reader per language). The planner's arithmetic
stays one function with one rule; no store's shape changes unless it must (if it must, say so
in the marker file first).

Gates (job names `coach-plat1-*`): tsc; `rotation.test.ts`, the nudges and the Session coach
tests and any test touched, by name, plus the i18n tests; layout `coach-session` and any spec
that shows the plateau card (`--lock coach-layout`). Then `plat1-review.diff`, `plat1-code`,
**wait for the read** (the planner is on the list of things that are always read independently),
fix, `plat1-done`.

## adv11: the round after en-11 (worktree `~/yames-coach-adv`, branch `coach-adv`, from e7e11ec7). Code marker by 12:50, done by 14:15

adv10's fresh set failed the owner's bar on one card of the misleading kind, under both models:
"squeezing harder makes no difference, dead note on the 7th fret of the a string" → "How hard to
press a note" (`progress/adv10.md`, phase 2). `en-11` is a development set from now on. One more
round, the same protocol:

1. **The class, not the sentence.** Two things were too narrow: (a) the SOUND: the set-up classes
   (`BUZZ_AT_A_PLACE`, `BUZZ_DESPITE`, the fret patterns) read only a buzz or a rattle; a fault at
   a place also sounds as a dead / choked / muted / muffled note, a note that dies, cuts out,
   frets out, does not ring or sustain, a thud, a plink, a sitar-like or tinny sound; (b) THE
   REMEDY THAT DID NOT HELP: "squeezing harder makes no difference", "however I press", "no
   matter where I put my finger", "even with perfect technique", "my teacher gets the same on my
   guitar", "it does it on that fret only / only on this guitar / on every string at the 12th
   fret": a symptom that the player's hands are said not to change, or that sits at one fret or
   one place on one instrument, is the instrument's, and gets "nothing for that". Write both as
   classes over the normalized question, with both-sides tests: every technique question in the
   development sets that ranks today still ranks (a dead note from a finger touching the next
   string, a muted note in a barre, a note that does not ring because the finger is far from
   the fret: those are the entries' own subjects and name no fixed place and no failed remedy).
2. All development sets again (`en-11` included), before → after, per set, with the check for
   both models where the lookup's result changed.
3. The code marker and `adv11-review.diff` (`git diff e7e11ec7 HEAD -- src tests scripts`), **wait
   for the read**, fix, **the freeze commit**.
4. **A new fresh set `en-12.json`**, by a fresh sonnet helper started after the freeze, who sees
   only the 83 headings and answers (not the lookup, the prompt, any earlier set, any review, or
   this brief's examples): **60 questions of the misleading kind** (a set-up, hardware or repair
   fault that, answered from the nearest heading, would be told as a playing habit: every kind of
   sound, with and without a remedy that did not help, at a fret, a string, a region, a part),
   **20 everyday questions** that use the entries' words, **40 technique questions** the set
   should answer (at least 15 of them about dead, muted or buzzing notes that ARE technique).
   Keep the helper's prompt in `progress/adv11-fresh-prompt.md`.
5. Measured ONCE with `ADVICE_CHECK = "required"`, Standard and Studio, as adv10 did
   (`/tmp/coach-adv10/` has its scripts): of the 80 out-of-scope, cards behind the check, and
   how many of the misleading kind; technique right-first shown / lost / wrong heading shown;
   times, timeouts. **No refit after it.** The owner's bar: more than 4 of 80, or any misleading
   card → the switch stays off. Pin what comes out; three questions that get a card and two that
   rightly do not, from this set, in `progress/adv11.md`.

Gates as adv10's (job names `coach-adv11-*`). Ends with `progress/adv11.md` committed and
`/tmp/coach-orch/s12/adv11-done` holding the sha and one line: PASS or FAIL against the bar, per
model. Do not flip `ADVICE_OFFERED`.

## advon: the switch, as one small commit (after adv10 is done and merged; the orchestrator starts it)

On a branch from `coach` after `coach-adv` is merged: **one commit** that sets `ADVICE_OFFERED`
true for English only, with `ADVICE_CHECK = "required"`, and turns round the tests that assert
"off" (and nothing else: `git revert` of this one commit must give back the dark build, and a
test run after a trial revert in a scratch worktree shows it). Its gates: tsc, the advice and Ask
vitest files, the three Ask layout specs, the build with `check:dist-advice`.
