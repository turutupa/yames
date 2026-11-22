# Session 11's legs (2026-11-22, a short session: two pieces of work on branches, both dark, neither merged)

The plan is the newest entry of `~/yames-coach-design-out/OWNER-UPDATES.md` (2026-11-22 09:30). Nothing
here merges into `coach`; `coach` (260345a2, delivery 3) is what the owner is testing.

## Rules for every leg

`plans/tasks/coach/RULES-S10.md` binds every agent and every helper (paste the whole block into each
helper's prompt), with these changes for session 11:

- **Nothing runs on the RTX at all** (no `--machine rtx`, no `--env windows`, no `gates-rtx.sh`, no
  `installer-rtx.sh`): the owner is testing on that PC. Every gate runs on the DGX's queue.
- **Nothing merges into `coach`.** A leg commits on its own branch only. No delivery, no installer.
- Marker files and review diffs: `/tmp/coach-orch/s11/`. Logs: `/tmp/coach-<leg>/`.
- `ROUTER_LANGS`: leg c3d3bu fills it with `["en", "de", "fr", "zh-CN"]` on its branch (the owner
  entry's exact exception). `ROUTER_OFFERED` stays false; `ADVICE_OFFERED` stays false. Everything
  else in "Nothing dark is switched on" stands.
- The frozen choice prompt stays frozen: `src/coach/ask/choicePrompt.ts`'s rendered output, the choice
  grammar, the registry's tool lines, the cards' `short` lines. `routerCatalogueVersion()` must not
  move on any branch (a test pins it where a leg could move it).
- Hands off: `src-tauri/src/detect/`, `src-tauri/src/score/`, the detect bench, the detection
  baselines, `tools/ml/`, `plans/ml/`, the env switches `YAMES_NOTE_MODEL` / `YAMES_TECH_MODEL` /
  `YAMES_VERIFY_SOFT_RISE`, `engine.rs`'s stream setup, `callback_priority.rs`.
- No upload of any model file, anywhere. No GitHub.
- A model run (an eval with a GGUF) is a queue job with an honest `--ram` and `--gpu`
  (Standard 4B: `--ram 8G --gpu 6G`; Studio 8B: `--ram 10G --gpu 9G`; the 1.7B router: `--ram 6G --gpu 4G`).

## adv9a: the small leg adv8's read asks for (worktree `~/yames-coach-adv`, branch `coach-adv`, from a5350381)

Read: `/tmp/coach-orch/s10/adv8-review.md` (the work list: findings 1, 4, 6, 7, 8 and the title part of
B), `plans/coach/progress/adv8.md`, `adv7.md`, then the code it names
(`src/coach/ask/advice/lookup.ts`, `src/coach/ask/advice/text/en.json`, `advice.lookup.test.ts`,
`tests/layout/ask-help.spec.ts`).

Do, in this order, a commit after each:

1. **The one misleading case closed** (finding 1): a buzz-symptom rule as a CLASS, not a sentence: a
   buzz or rattle with a named string, fret or place and no fretting-action cue (press, fret it,
   finger, barre, chord shape) gets "nothing for that". Tests on both sides (what is refused, what a
   technique question about buzzing still gets).
2. **Headings phrased as the question they answer, not as remedies**: read all 83; reword every
   heading that names a remedy or an instruction into the question its entry answers ("Where to place
   the fretting finger", "How hard to press a note"); at least `en.json` :195, :200, :210, and check
   :130. Still no "you / your / my", no tuning, set-up or gear, at most 56 characters. One sonnet
   reader proof-reads the changed headings against their answers (it gets the headings and answers,
   nothing else).
3. **`shake → vibrato` unfolded** (finding 4): drop the fold, or keep it only for "shake a note";
   "my hands shake when I play" in the both-sides tests (it must not fold onto vibrato; the nerves
   entry may answer it).
4. **The heading that names a body state** (finding 6): "How to practise longer with less effort"
   or better.
5. **The stale comment** at `lookup.ts:274` (finding 7).
6. **The layout scene logs which heading it measured** (finding 8), at 1440 and at 360 px, and
   measures the longest heading that answers its own first ask at 360.
7. **Record, do not replace**: the "half" gate's fresh cost (finding 3: it stopped nothing fresh
   and cost one right answer) goes into `plans/coach/progress/adv9.md`. The gate itself, the domain
   requirement and finding 5's over-broad refusals are NOT this leg (the relevance check is leg
   adv9b; the handoff names the rest).

Then measure, honestly:

- All eight sets again with the real pipeline. `en-7` and `en-8` are now development sets: update
  their pinned lists and report before → after for every set (first, wrong, near misses through).
- **One fresh near-miss set, measured once after the pipeline is frozen** (commit the freeze first):
  `en-9.json`, 60 questions written by a fresh sonnet helper that sees only the 83 headings and
  answers (not `lookup.ts`, not the earlier sets, not the review): 25 buzz / rattle / set-up
  symptoms that must get nothing, 15 unrelated questions that use the entries' words, 20 real
  technique questions about buzzing, muting and pressing that should get an entry. Pin what comes
  out; do not refit after it.

Gates (the queue; job names `coach-adv9a-*`): tsc; the advice vitest files, `askCards.test.tsx`
and any other test file touched, by name; `tests/layout/ask-help.spec.ts` (`--lock coach-layout`);
the build, and `dist/` holds no entry text or title with the switch off.

Ends with: `plans/coach/progress/adv9.md` committed; `/tmp/coach-orch/s11/adv9a-review.diff`
(`git diff a5350381 HEAD -- src tests`); **then** `/tmp/coach-orch/s11/adv9a-done` holding the head
sha (leg adv9b waits on this file: write it last, and do not commit on `coach-adv` after it).

## adv9b: the relevance check, dark (worktree `~/yames-coach-advr`, branch `coach-advr`, from `coach-adv` a5350381)

When a stock model is loaded, a yes / no "does this entry answer this question" check before an
advice card is shown. Read: `/tmp/coach-orch/s10/adv8-review.md` section F, `progress/adv8.md`,
`src/containers/coach/askAnswerers.ts` (`findAdvice`, `answerAdvice`), `askModelTurn.ts` (about
:322), `src/coach/ask/model.ts` (`modelMay`, the gates a model turn already passes),
`src/ipc.ts` `coachAsk` (prefix + question + grammar + deadline), `progress/c3ce.md` (how an eval
runs a real model on this machine: `scripts/coach-eval.mjs`).

Build:

- **A new small prompt of its own** (new files under `src/coach/ask/advice/`): a fixed prefix, the
  question and the entry's heading (and, if it measures better on the development sets, the
  answer's first sentence), a yes / no grammar of its own, a parser. The frozen choice prompt, its
  grammar and the registry are not touched; `routerCatalogueVersion()` does not move (a test).
- **One constant for the owner's three choices**: `ADVICE_CHECK`: `"off"` (the card as the lookup
  finds it), `"when-model"` (ships: a stock model resident and allowed → the check; none → the card
  as it is), `"required"` (no card without a model's yes). `ADVICE_OFFERED` stays false, and with it
  false nothing is sent and nothing changes (a test).
- **Wiring**: after the lookup found an entry and before the card is shown. A yes → the card. A no,
  a timeout at the deadline, `noModel`, an error or an unparseable answer → the existing honest
  "nothing for that" line. Stock models only (a resident router is no model here: `modelMay`);
  English only; never during a Take or a hold (the gates a model turn already has). A deadline
  chosen from the measured latency and stated.
- **The choice prefix's cache**: Rust keeps one decoded prefix between turns. Measure what a choice
  turn costs right after a relevance turn (and the reverse) on the GPU with Standard and Studio, and
  say it. Prefer no Rust change; if `coachAsk` truly cannot carry the call, make the smallest Rust
  change, name it in the report's "diff for review" paragraph, and gate it with `npm run test:rust`.
- **Tests**: the parser; the wiring under each mode and each outcome (yes, no, timeout, `noModel`,
  error, no model resident, a router resident, the switch off sends nothing); whatever pending
  state the card's wait needs is an existing state or gets a layout scene in `ask-help.spec.ts`.

Measure (the protocol matters more than the number):

- Develop the prompt ONLY on the development sets (`en`, `en-2`, `en-3`, `en-5` for right answers;
  `en-4`, `en-6` for near misses). No example in the prompt comes from `en-7`, `en-8` or `en-9`.
- When `/tmp/coach-orch/s11/adv9a-done` exists (wait with `wait-until --timeout 9m file …`, again
  if it times out): `git merge coach-adv` into this branch (adv9a's fixes), re-run the vitest files,
  **commit the freeze**, then measure ONCE through the real pipeline (the lookup at that head, then
  the check) with Standard (4B) and Studio (8B) on the DGX's GPU:
  - `en-8` (80 fresh near misses): of those that still get a card, how many the check stops: the 8
    unrelated, the misleading one, the rest, each named;
  - `en-7` (166 right questions): right-first answers LOST to the check; wrong-heading answers
    stopped;
  - `en-9` (adv9a's fresh set), the same way;
  - median and p90 of the check's time, and timeouts at the chosen deadline.
- Say plainly what is left with no model loaded (phones): which near misses still get a card.

Gates (job names `coach-advr-*`): tsc; the touched vitest files by name; `ask-help.spec.ts` and
`ask.spec.ts`; the build (no entry text, title or relevance prompt in `dist/` with the switch off
is the target: say what is there); `npm run test:rust` only if Rust changed.

Ends with: `plans/coach/progress/adv9b.md` (the table, the prompt's text, the deadline, the eval's
commands); `/tmp/coach-orch/s11/adv9b-review.diff` (`git diff coach-adv HEAD -- src src-tauri tests scripts`);
`/tmp/coach-orch/s11/adv9b-done` with the head sha.

## c3d3b: what "offer the router" needs on the app side, dark (two agents, one branch at the end)

The artifact (no upload; the file stays where it is):
`~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf`, 1,834,426,208 bytes, SHA-256
`ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d` (Qwen3 1.7B LoRA, merged, Q8_0;
trained on the snapshot `~/scratch/yames-c3d/code/d01b3b8c/`). Scores: `/tmp/coach-orch/s10/rt2-b2d.md`
(in the chain behind the rules: en, de, fr, zh-CN at the gate).

Read: `plans/coach/progress/c3d3a.md` ("For c3d3b", "c3d3b's first item", "Known limits", the UI
state lines at about :142 to :150), `c3d3c.md`, `c3d3d.md` ("For the selector"), `rg1.md`,
`src-tauri/src/models.rs` :160 to :335 and `pinned_download` (:1448), `src/coach/ask/routerModel.ts`,
`src/containers/main-window/CoachModelSelector.tsx`.

### c3d3b (Rust and the contract; worktree `~/yames-coach-c3d3b`, branch `coach-c3d3b`, from `coach`)

1. **First milestone, within about 25 minutes: the contract.** What the selector needs from Rust
   for a router row, as typed fields and calls in `src/ipc.ts` (whether the router is offered; its
   file's state: absent / part downloaded with bytes / present; its size; start, pause, resume and
   discard through the existing download calls with component `"router"`; load through
   `loadCoachModel("router")`; Remove through the existing remove path if that is small, else say it
   is owed), with the Rust side at least compiling behind them. Commit, write
   `/tmp/coach-orch/s11/c3d3b-contract.md` (the names, the shapes, one line each on what a value
   means, the commit's sha) **last**: the UI agent merges this branch when that file exists. After it,
   `src/ipc.ts`'s shapes do not change without telling the orchestrator in the report.
2. **The download with its SHA-256 check through the existing path**: `pinned_download("router",
   ROUTER_TIER, url)` answers the router's pin only when the router is offered (refused while
   `ROUTER_OFFERED` is false: tested through a pure function that takes "offered" as a parameter, so
   the offered behaviour is tested while the constant stays false); the file lands in
   `models/router/model.bin` only after the checksum matched, as a stock tier's; a wrong hash, a
   wrong size and a part file never load. Then `ROUTER_SHA256_CHECKED_BEFORE_LOAD = true`.
3. **The pin as constants** in `ROUTER_ARTIFACT`: the file name `yames-router-1.7b-q8_0.gguf`, the
   bytes and the SHA-256 above, and `catalogue_version` = `routerCatalogueVersion()` of the snapshot
   the file was trained on. Compute it from the snapshot's code and from this branch's
   (`scripts/coach-eval.mjs` or a vitest test prints it): **they must be equal**; if they are not,
   stop and report (the router would never be asked). A TS test pins the value so a prompt change
   fails loudly. **The URL stays a placeholder** the relay fills after the owner's word (an
   obviously unusable value, and a test that `ROUTER_OFFERED` cannot be true while the URL is the
   placeholder).
4. **`ROUTER_OFFERED` stays false.** With it false: nothing lists, downloads or loads the router
   from the models folder; every existing stock behaviour is as before (tests say so).
5. **The stored choice**: the selector's choice "router" persists like the stock tiers' and is
   honoured at startup only when the router is offered and its file is present and whole; otherwise
   the app starts as with Off and the stored choice is left alone. If this touches the settings
   store, say so in "diff for review".
6. Optional, only if small and inside 250k: `c3d3a.md`'s L4 (the capabilities say "stock" during a
   switch to the router). Otherwise leave it and say so.

Gates (job names `coach-c3d3b-*`): `npm run test:rust` (12G/30m); the `coach-llm` `coach::` suite
with the b2d file as `YAMES_TEST_ROUTER_GGUF` (the script shape is in `c3d3d.md`: write your own
under `/tmp/coach-c3d3b/`); a test that downloads nothing from the network (a local file or a
loopback server through the same check, in a temp dir from the test's own tempdir, never a fixed
`/tmp` path); tsc; the vitest files touched.

Ends with: `plans/coach/progress/c3d3b.md`; `/tmp/coach-orch/s11/c3d3b-review.diff`
(`git diff coach HEAD -- src-tauri src`); `/tmp/coach-orch/s11/c3d3b-done` with the head sha.

### c3d3bu (the selector's row and its words; worktree `~/yames-coach-c3d3bu`, branch `coach-c3d3bu`, from `coach`)

Owns `src/containers/main-window/CoachModelSelector*`, the Settings group that lists models, the
locale files, `src/coach/ask/routerModel.ts`'s `ROUTER_LANGS`, the layout scenes. Does not edit
`src/ipc.ts` or anything under `src-tauri/` (c3d3b's).

1. Start by reading the selector and writing the row's states on paper (`progress/c3d3bu.md`):
   not offered (the row does not exist: today's build, byte for byte); offered and not downloaded
   (size, Download); downloading (progress, pause, resume, discard, as a stock tier's);
   downloaded; loading; warming up or held (`routerCold`: resident but not asked yet); ready;
   unloading (up to about 5 s: `c3d3d.md`); failed; Remove.
2. When `/tmp/coach-orch/s11/c3d3b-contract.md` exists (`wait-until --timeout 9m file …`, again if it
   times out; work on the strings meanwhile): `git merge coach-c3d3b`, then build the row on those
   calls.
3. **The row's words, true and in fifteen locales.** What it is: a small model that only helps Ask
   understand what was typed (it picks the tool or the card); it writes nothing: with it chosen,
   tips and notes stay rule-made. The name is "by what it is" as Standard and Studio are (working
   name "Light", about 1.8 GB; a better name with its reason is welcome: say it in the report, it is
   a question for the owner). **Never a row that silently does nothing**: in an app language outside
   `ROUTER_LANGS` the row says which languages it understands (or is not shown, unless it is the
   stored choice): decide, write the reason. English first, then fourteen locales by sonnet
   helpers (at most four at a time) with a second reader each; "the pass mark", never "the bar".
4. **`ROUTER_LANGS = ["en", "de", "fr", "zh-CN"]`** with the tests that go with it: `zh-TW` is not
   on; a base-language match is what `routerLangOn` already does; with no router resident nothing
   changes in any language.
5. Layout scenes (`tests/layout/`, the spec that holds the selector today, or a new one): the row in
   its states at the suite's four widths, offered through the test seam only; a scene that the
   selector with the router not offered is exactly today's.
6. Vitest: `CoachModelSelector.test.tsx` for every state; the not-offered case renders today's
   markup.

Gates (job names `coach-c3d3bu-*`): tsc; the vitest files touched by name plus the i18n tests; the
layout specs touched (`--lock coach-layout`); the build.

Ends with: `plans/coach/progress/c3d3bu.md`; `/tmp/coach-orch/s11/c3d3bu-review.diff`
(`git diff coach-c3d3b HEAD -- src tests`); `/tmp/coach-orch/s11/c3d3bu-done` with the head sha.
The orchestrator merges `coach-c3d3bu` into `coach-c3d3b` and runs the branch's combined gates.

## warm-read: the fresh end-to-end read of the warm-up and hold path (read-only; session 8's condition)

A fresh reviewer, on `coach` at 260345a2, told about no earlier review: the router's load, its
warm-up, the hold during a Take or a Path Session, Off and a switch during each, from the frontend's
calls to the worker's thread and back to the capabilities. Report: `/tmp/coach-orch/s11/warm-read.md`.
