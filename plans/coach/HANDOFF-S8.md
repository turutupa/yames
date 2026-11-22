# Session 8's handoff (read after `HANDOFF-ORCHESTRATOR.md`'s first section; newer than `HANDOFF-S7.md`)

Kept current by session 8's orchestrator as it works. Started 2026-11-21 15:40 by this machine's
clock, on `coach` at delivery 2d. Where this and `HANDOFF-S7.md` differ, this wins.

## How session 8 runs (what changed in the method)

- Briefs: `plans/tasks/coach/NEXT-LEGS-s8.md` (one section per leg; its header says how a leg gates
  on the RTX). A prompt is: read `/tmp/coach-orch/s8/RULES-S8.md` (the rules block, one file; if
  `/tmp` was cleared, `RULES-FOR-PROMPTS.md` is the same list), `code-leg-prompt.md`, the leg's
  section, "beside you", the report's first lines. Reviewers get a diff under `/tmp/coach-orch/`,
  the full worktree to read, numbered questions, "how failures rank", and write
  `/tmp/coach-orch/<leg>-review.md` ending in a `VERDICT:` line (wait on it with
  `wait-until --timeout 9m file <review> --grep VERDICT`).
- **Marker files instead of waiting for reports**: a fix leg writes its head sha to
  `/tmp/coach-orch/s8/<leg>-done`, the orchestrator writes `coach`'s sha to
  `/tmp/coach-orch/s8/int2-merged`; a leg that depends on another waits on the file with
  `wait-until`. It let the integration leg, two fix legs and three dependants overlap.
- **An integration branch for a queue of finished branches** (int2: six branches, one `--no-ff`
  merge each, tsc after each, the full gates once on the RTX), with the two owed re-reads and their
  fix legs running beside it on the original worktrees and merged into it a second time.
- **A finished agent is resumed with `SendMessage`** for its review's fixes or its merge of
  `coach`: it keeps its context (lb2's two fixes took fifteen minutes; c3cd's vocabulary growth
  ten).
- One call each: `bash plans/coach/tools/bundle.sh` (the delivery's bundle);
  `bash /tmp/coach-orch/s8/mt.sh coach <branch>…` (dry-run merges: clean, or the files in conflict).
- The RTX has ONE lock: five legs' gates queued 20 to 40 minutes behind each other this session.
  Fix legs gate named vitest files and two or three layout specs on the DGX's queue instead.
- **Merged on tsc + vitest + build, before the layout shards** (int2, once): the head differed from
  the gated branch by docs only and the retrain's leg was waiting on it. The delivery waited for
  the layout shards. Do it only when every merged branch had its own layout specs green.

## WHERE SESSION 8 STOPPED (2026-11-21, about 20:00, at its context limit). This section wins.

**Delivered: 2d (gates closed), 2e** (`STATUS.md`; the combined head c3504b09 green on the RTX).
Merged into `coach` after 2e, each gated on its own branch with `coach` in: **pol3c** (RTX at
504ce3e3: vitest 53,100). See the last lines of this section for what else landed before the stop.

**On branches, in the order to merge them** (a dry run at 19:25 showed all four clean against
`coach`; the parity manifest auto-merges as text: run `surface.test.ts` and regenerate if it fails):

1. **`coach-pol3b`** (worktree `-pol3b`; the Session, Today and the sound gate). Its flagged hunks
   (`useSessionRun.ts`, `ipc.ts`, `hearHold.ts` at 682975aa) were read: **MERGE**
   (`/tmp/coach-orch/pol3b-review.md`; L1 is a known limit: the toggle merge does not fire when a
   Play arms a count-in). Owes: its own report and RTX gates (`session coach-session coach-loop
   my-exercises ask-make jam-finisher today-line short-window tool-coach`, two shards) and
   `smooth.spec.ts` alone on the DGX's queue. If it reported with green gates: merge.
2. **`coach-c3d3a`** (worktree `-c3d3a`, head 5051a40f; code adc82b48): the app can load the trained
   router. **Dark: `ROUTER_OFFERED` false, `ROUTER_LANGS` empty, nothing visible.** Three Rust reads
   (`c3d3a-review.md`, `c3d3ab-review.md`, `c3d3ac-review.md`), each found an ordering defect in the
   warm-up / hold path, all fixed; the last fix (adc82b48: SeqCst set-then-check, the worker refuses
   a warm-up on a stock model, a page nonce on the hold) **was read by the orchestrator only**.
   Stock tiers unchanged (the second and third readers checked). Owes: the RTX gates on adc82b48
   (`gates-rtx.sh --summary adc82b48`: sync, tsc, vitest, build, rust-lib were queued at 19:10; the
   `coach-llm` suite passed on the DGX: 61), then `git merge coach` in the worktree (manifest:
   `set_coach_hold` beside lb2's key), merge, **delivery with `--rust`**. `progress/c3d3a-HANDOFF.md`
   has its own next commands. **Before c3d3b turns `ROUTER_OFFERED` true: a fresh end-to-end read of
   the warm-up and hold path and the probe with `--router … --llm-load` while the click plays.**
   Open: the catalogue version (`src/coach/ask/routerModel.ts`: a hash of the choice prefix and the
   grammar) does not cover Rust's `ASK_SYSTEM_PROMPT`; the trainer must record the version in the
   artifact (pg1's side).
3. **`coach-pg1`** (worktree `-pg1`): the choice prompt says what the runner knows (the loaded jam;
   what the typed words name among Exercises and Steps; the audit table in `progress/pg1.md`). It
   had submitted its retrain (`coach-pg1-b1d-06b-full`, running since about 17:45, est 7 to 8 h) and
   queued its RTX gates (`--summary d01b3b8c`) when session 8 stopped; **its report had not arrived:
   read `progress/pg1.md` first** (the prompt's new lines, the budgets, the snapshot's sha, the blind
   readers' agreement on `which`: the acceptance was four in five). Merge it when its gates are
   green: **`coach`'s choice prompt then equals the snapshot b1d is trained on; do not change
   `choicePrompt.ts`, the choice grammar, the registry's tool lines or the cards' `short` lines after
   that without a new retrain.**
4. **`coach-c3ce`** (worktree `-c3ce`): general advice per model, **shipping OFF for every model**
   (the table has Studio false). Two fresh readers each got rule-breaking lines through
   (`c3ce-review.md`: claims about the player with no "you", praise; `c3ce2-review.md`: 52 of 244
   shown, 33 HIGH, built from allowed words inside instructions: "Avoid dragging behind the beat
   again.", "Keep playing this well."). Its last round (the second reader's items 1 to 4, the
   fault-presupposing openers off the list, the readers' files as fixtures) was running at the
   stop; marker `/tmp/coach-orch/s8/c3ce-done` holds the gated sha. Merge it as the guard's
   improvement. **Turning Studio on needs a third fresh reader's TURN ON** (prompt shape: session
   8's "Second fresh reader" Agent call: 150 lines of their own, every sentence an instruction,
   `node scripts/coach-eval.mjs prose-try --file F`, told about neither earlier reader) **and the
   owner's word on the residue**: no word guard can hold "no claim about the player" against an
   implied one ("Stop rushing the changes"). The orchestrator's read of the model's answers: the
   Standard model's advice is wrong too often to show at all; the Studio model's is sound in about
   nine of ten (`/tmp/coach-orch/s8/prose-8b-shown-*.md`; copies under
   `~/scratch/yames-c3ce-results/`). My recommendation if a third reader still finds HIGH lines:
   keep it off and answer "advice" from an authored, proof-read set of general-advice entries
   chosen by the help set's search (written by us as teachers, as the cues were).

**The router: what to do when the trainings end.**
- `coach-c3d2b-b1c-06b-full` (the frozen prompt BEFORE pg1; ends about 20:30 to 21:00): score it
  with `progress/c3d2bt.md` section 5's three commands (part 3 only, joined to the pipeline's parts
  1 + 2; the frozen code is `~/scratch/yames-c3d/code/26f74242/`; name de-p3-009, de-p3-010 and
  zh-CN-p3-021 as not blind). It answers one question: does the 0.6B full fine-tune on the new data
  reach right tool 90% / wrong action under 2% in the chain, per language. If it misses on right
  tool: submit the 1.7B LoRA on pg1's snapshot (the lines are in `progress/pg1.md`, not submitted).
- `coach-pg1-b1d-06b-full` (the prompt WITH pg1's fix; ends about 01:00 to 02:00): the candidate
  that could ship. Score it on parts 1, 2 and 3 with pg1's snapshot's own pipeline, **and re-measure
  stock 4B and 8B on that same prompt** (the owner: measured against stock on held-out data before
  anything ships). Then a Vulkan run on the RTX (`rtx-eval.sh`), then c3d3b.
- **c3d3b** (not briefed): the fresh read and probe named above; the router's download with its
  SHA-256 check through the existing download path; the selector's row and its strings in fifteen
  locales; `ROUTER_LANGS` filled only with languages at the gate; the relay confirms with the owner
  before the first upload of the Release asset.

**Not launched:** c6b (docs, last: `c6b-docs.md`); pol3's leftovers (pol3c's report: handoff 12, A4,
A10 L5, A11, C13, L6; pol3b's report for its own).
**Owed gates:** `smooth.spec.ts` alone on the DGX (hear1 merged); the e2e probe on a quiet DGX (the
load was 15 to 40 all session).
**Questions with the owner** (in STATUS 2e): electric or acoustic matters to the grader (the
question's "Guitar" stores electric: offer the wizard's three?); the wizard's first step shows
Electric Guitar checked while an untouched Next is not a choice; no way to clear a finisher after
its Undo; the router beside a stock model; and, new: the implied-claim residue of general advice.
**Ideas noted, no leg:** a load token in Rust for `load_song` (closes hear1's residuals R1 and the
L2 window); "Remove" for today's finisher.
