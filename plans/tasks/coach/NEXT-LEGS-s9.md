# Session 9's legs (2026-11-21, from 20:40): briefs for the legs with no brief file of their own

The owner tests `coach` from the bundle at 07:00 on Sunday 2026-11-22. Everything here is small on
purpose. Every leg reads `/tmp/coach-orch/s9/RULES-S9.md` (if `/tmp` was cleared:
`RULES-FOR-PROMPTS.md`, same rules, plus "the RTX is the orchestrator's tonight" and "the choice
prompt is frozen"), then `code-leg-prompt.md`, then its section here.
`~/yames-coach-design-out/OWNER-UPDATES.md` is binding and newest last; its last entry (2026-11-21
~20:35, the relay's answers to session 8) is where inst3, wiz1 and fin1 come from. Progress file:
`plans/coach/progress/<leg>.md`, kept current.

**Gates tonight**: on the DGX's queue (`run.sh`): tsc, the vitest files you touched by name, your
layout specs by name (`--lock coach-layout`). Not `gates-rtx.sh` (int3 excepted). The orchestrator
runs the whole suites on the combined head. When your code is committed and your gates are green,
write your head's sha to `/tmp/coach-orch/s9/<leg>-done` (Write tool), then report.

Shared files this wave:

| File | Legs |
|---|---|
| `src/locales/*` | every leg adds or changes its own keys only; never reorder or reformat a file |
| `src/test/parity/*` manifests | whoever merges second regenerates (`UPDATE_PARITY_MANIFEST=1`); int3 does it for c3d3a |
| `src/containers/coach/InstrumentAsk*`, `src/coach/instrumentChoice.ts`, `tests/layout/reminder.spec.ts` | inst3 only |
| the wizard's first step (`InstrumentStep`, `InstrumentPickerGrid`, `constants/instruments.ts`), `tests/layout/firstrun.spec.ts` | wiz1 only |
| `src/session/finisherToday.ts`, Today's plan rows, `tests/layout/jam-finisher.spec.ts` | fin1 only (it starts from `coach-pol3b`, which changed that file) |
| `src/coach/ask/choicePrompt.ts`, the grammar, the registry's tool lines, the cards' `short` lines | NOBODY: frozen for the router's training |

## int3: the three waiting branches on one branch (no new feature)

Worktree `yames-coach-int3`, branch `coach-int3`, from `coach` at e3b2e40b. One `--no-ff` merge
each, in this order, tsc (DGX queue) after each, the identity and trailer of RULES:

1. `coach-pol3b` (2ec63c0f): reviewed (MERGE), gated on the RTX. Merge now.
2. `coach-c3d3a` (5051a40f; code adc82b48): **wait for `/tmp/coach-orch/s9/c3d3a-go`** (the
   orchestrator writes the sha to merge there once the last fix's independent read is in; it may
   name a later sha than 5051a40f). Its RTX vitest at adc82b48 failed one test only:
   `src/test/parity/surface.test.ts` "has added to the ipcWrappers only on purpose": after the
   merge, regenerate the parity manifests (`UPDATE_PARITY_MANIFEST=1`, the way
   `progress/c5a1b.md` and `progress/c3d3a.md` say), look at the manifest's diff (it must add
   only this branch's wrapper and key, e.g. `set_coach_hold`), commit. `ROUTER_OFFERED` stays
   false and `ROUTER_LANGS` empty: check both after the merge and say so in the report.
3. `coach-pg1` (232047f9): **wait for `/tmp/coach-orch/s9/pg1-go`** (same). `model.ts` holds
   c3ce's `PROSE_MODELS`, c3d3a's router role and pg1's `choiceFactsFrom`: keep all three. Then
   confirm the rendered choice prefix on `coach-int3` is byte-identical to the snapshot's
   (`~/scratch/yames-c3d/code/d01b3b8c/`; `same-prompt.sh` in `progress/c3d2bt.md`, and pg1's
   `progress/pg1.md` section 5). **If it differs, stop and report what differs: do not "fix" the
   prompt.** `train.jsonl` regenerated only if `trainData.test.ts` asks for it, and then
   byte-equal to pg1's.

While you wait on a go file, do the next thing that does not need it (wait with
`~/.local/bin/wait-until --timeout 9m file /tmp/coach-orch/s9/<x>-go --nonempty`, again while it
times out; if neither file is there forty minutes after you finished item 1, report with what
you have).

Then the gates, **on the RTX** (you are the one leg that uses it tonight):
`REPO=/home/dgx-delgado/yames-coach-int3 bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/rtx/gates-rtx.sh coach-int3 --rust --shards 2 session coach-session coach-loop my-exercises ask-make jam-finisher today-line short-window tool-coach ask ask-tools ask-typed ask-cards coach-settings`
(tsc, vitest, build, rust-lib, two layout shards), and on the DGX's queue: `smooth.spec.ts` alone
(`--lock coach-layout`, `--workers=2`), and `cargo test --features coach-llm --lib coach::` with
`YAMES_TEST_ROUTER_GGUF` as `progress/c3d3a-HANDOFF.md` has it (Rust env:
`PATH=$HOME/.cargo/bin:$PATH CFLAGS='-std=gnu11 -Wno-implicit-function-declaration' CARGO_TARGET_DIR=$HOME/.target-coach CARGO_BUILD_JOBS=8`,
set with `--setenv` on the job or inside a script file you Write).
Write the gated head's sha to `/tmp/coach-orch/s9/int3-done` and report: each merge's sha, what
conflicted and how it was resolved, each gate's job name and result. A failure is fixed only if it
is a merge's own (an import, the manifest, a test that asserts the old shape); anything else is
reported with the test's name and the branch it came from.

## inst3: the instrument question offers the wizard's three (the relay, 2026-11-21 ~20:35, answer 1)

Read `progress/inst1.md`, `inst1b.md`, `inst1c.md`, `inst2.md` and `pol3c.md`'s first two rows:
this leg stands on that work and must not undo what its reviews fixed (a failed read of the store
writes nothing over a stored choice; an untouched Next is not a pick; no write without a press,
nothing during a Take; a retired Undo stays retired).

**What changes.** "Guitar or bass?" (on Today under the reminder line, and in Settings → Coach)
becomes one question with three answers, the same three and the same order as the wizard's first
step: **Electric guitar, Acoustic guitar, Bass** (`FIRST_RUN_INSTRUMENTS`). Why: the grader's onset
profile, the calibration cache and the demo's voice differ between the two guitars
(`progress/inst2.md`'s table), so "Guitar" storing electric guitar was a guess worded as a choice.
"Not now" stays exactly as inst2 and pol3c built it (seven days, once more, then never on Today;
Settings keeps the question without it).

1. The three answers are one press each, through the same applier as today (`applyInstrument`:
   the store's `instrument` + `instrumentPicked`, `set_instrument`, the published choice). The
   receipt names the instrument chosen and what follows it (inst1c's list), with Undo, as today.
   No sentence anywhere says "electric guitar" to a player who did not press it.
2. The question's wording: it can no longer be "Guitar or bass?". Use the wizard's question
   ("What do you play?") or the nearest existing key if it reads right in that place; a new key
   only if it does not. Read every string of the question, its receipt and its Settings row in
   English after the change: none may be false with three answers.
3. Layout: four controls (three answers + "Not now") on Today at 1440, 1024, and a 360 px phone;
   three in Settings → Coach. Nothing clipped, nothing outside its row, same height, the names
   whole (German and French are the long ones). Scenes in `tests/layout/reminder.spec.ts` (and
   `coach-settings.spec.ts` if its row is measured there); pictures with `YAMES_SHOT_DIR` into
   `/tmp/coach-inst3/shots/`, read them yourself before you report.
4. Fifteen locales for every string you add or change (sonnet translators, at most four at a
   time; a second sonnet reader per language; `plans/COACH_I18N_BRIEF.md`). Reuse the wizard's
   instrument names where the locale already has them.

**R (the store):** the orchestrator sends your diff of `instrumentChoice.ts`, `InstrumentAsk*`,
any store file and `MainWindow`'s applier to an independent reader. Commit the code before the
locales and write that sha to `/tmp/coach-orch/s9/inst3-code` so the read can start early.
Gates (DGX): tsc; the vitest files you touched plus `InstrumentAsk*.test.tsx`, `shell.parity`,
`src/coach/reminder*.test.ts`, the locale parity tests; layout `reminder coach-settings
today-line`. Be done by 23:30.

## wiz1: the wizard's first step starts with nothing checked (the relay, answer 2)

Read `progress/inst1.md` (the "picked" marker), `inst2.md` item 1 (the three cards). Today the
first step ("What do you play?") shows Electric guitar already checked, while an untouched Next is
not counted as a choice: a checked option that is not a choice is a false statement on screen.

1. On a first run (nothing stored, or a stored fallback that was never picked) **no card is
   checked**. Next works with nothing checked: it stores what an untouched Next stores today (the
   fallback, electric guitar, `picked: false`), words nothing as a choice, and "What do you
   play?" is asked once later on Today as it is today.
2. A re-run of the wizard by a player who **picked** an instrument (wizard or question) shows
   that one checked: that statement is true. Drums / piano / other keep "keep current" as built.
3. Pressing a card checks it; pressing Next then stores it as picked (as today). Whether a
   checked card can be unchecked again: only if the control already allows it; do not build it.
4. Read every string on the step with nothing checked (title, subtitle, the hint lines, Next):
   change a string only if it is false or misleading in that state. If Next with nothing checked
   needs a word (it probably does not), prefer no new string. Any string you add or change:
   fifteen locales, sonnet translators and a second reader.
5. Keyboard and screen reader: with nothing checked, the group still takes focus on its first
   card and arrows move as before; `aria-checked` is false on all three.
6. Tests: `OnboardingWizard.test` (nothing checked at first; Next = the fallback, not picked; a
   press then Next = picked; a picked re-run shows its card; an unpicked fallback re-run shows
   none), `shell.parity` where it asserts the first step. Layout: `tests/layout/firstrun.spec.ts`
   (three cards, none checked, at 1194, 620 and 420; pictures with `YAMES_SHOT_DIR` into
   `/tmp/coach-wiz1/shots/`, read them).

No store logic should change (the marker exists). If you find you must change what is written,
say so in "diff for review". Gates (DGX): tsc; the vitest files you touched; layout `firstrun`.
Be done by 23:00.

## fin1: "Remove" for today's finisher on Today (the relay, answer 3)

Your branch starts from `coach-pol3b` (it changed `finisherToday.ts` and Ask's finisher receipt);
first `git merge coach` in your worktree (clean in a dry run; RULES' identity and trailer). Read
`progress/c5a1b.md`, `c5a1bb.md`, `c5a1bc.md` and `pol3b.md` item 4, and the three reviews
(`/tmp/coach-orch/c5a1b-review.md`, `c5a1bb-review.md`, `c5a1bc-review.md`): the finisher's store
rules (day-bound, an unreadable key is never written over, load before write, Undo restores the
record exactly, a later press retires an earlier Undo) are yours to keep.

**What to build.** When today's Session has a finisher (the jam the player made its last part
with "Make this my finisher"), Today's plan shows that part. Give that row a **"Remove"**: one
press, at once, the finisher is cleared for today and the plan shows what the planner had planned
there before; a receipt in the register of the other reversible one-step changes ("Removed …
from today's Session" + **Undo**, the same ten seconds or whatever the finisher's own receipt
uses), Undo puts the record back exactly (same jam, same day) unless a later press changed the
key. Today the only ways out are choosing another jam or waiting for tomorrow.

1. A button on Today's finisher row, **not a new tool**: nothing in the registry, the catalogue,
   the grammar or the command tables (the choice prompt is frozen). App-only, like
   `undo_make_finisher`.
2. Never during a Take or while a Session is open (the row is on Today, outside a Session; hold
   it the way the finisher press is held, `outsideSession`). No write before the store has
   loaded, none over an unreadable key, none without the press.
3. Removing is not deleting anything of the player's: the jam stays in the library; say nothing
   that sounds like a deletion ("Remove from today", not "Delete").
4. The receipts elsewhere stay true: Ask's and Jam's "made your finisher" Undo (pol3b's
   `finisherPressHolds`) goes once Remove changed the key; the Jam screen's button reads as it
   does when no finisher is set.
5. Under twenty minutes the finisher is stored but has no place in today's plan (c5a1bc): decide
   where Remove shows then (the line that says it has no place is the natural home); say what
   you chose.
6. Strings in fifteen locales (sonnet translators, a second reader each). Layout: a scene in
   `tests/layout/jam-finisher.spec.ts` (Today with a finisher: the row with Remove at 1440 and a
   360 px phone, en and de; after the press: the receipt with Undo fits; after Undo: the row is
   back); pictures into `/tmp/coach-fin1/shots/`, read them.

**R (the store):** commit the code before the locales, write that sha to
`/tmp/coach-orch/s9/fin1-code`: an independent reader gets `finisherToday.ts`, the Today row and
the receipt. Gates (DGX): tsc; `finisherToday.test.ts`, `finisher.test.ts`,
`planner.finisher.test.ts`, the Today tests you touched, the locale parity tests; layout
`jam-finisher today-line planner`. Be done by 23:30.

## pol4: what a tester would trip over (the leftovers of pol3b and pol3c)

From `coach` once int3 is merged (the orchestrator creates the worktree then). In this order;
each item is done only if it is small and certain; stop at 01:30 whatever is left:

1. `progress/pol3b.md` "Left": **t2e L2** (a due review dropped without a word when the player's
   added exercises take its place: one honest line on Today) and **t2e L6** (Start pressed before
   the builder resolves: Today says it is building instead of doing nothing).
2. `progress/pol3a-HANDOFF.md` brief **12** (a proposal marks the Step row it is about) and **A4**.
3. pol3b's known limit L1 (the double-press blip when a Play arms a count-in) ONLY if the fix is
   outside `ipc.ts`'s gate and needs no new review; otherwise leave it and say so.
4. Anything in `/tmp/coach-orch/s9/tester-notes.md` (the orchestrator adds lines there when a
   reviewer or a gate turns up something a tester would see).

Not yours: A10 L5 (Rust), A11, C13 (flaky tests: only if one fails in your own gates), the
choice prompt, the instrument question, the wizard's first step, the finisher's Remove.
Strings in fifteen locales as the other legs. **R**: `useSessionRun.ts` / Today's plan hunks go
to a reader. Gates (DGX): tsc, the vitest files touched, layout `today-line session
coach-session planner ask-tools`.

## c6b: the docs (brief: `c6b-docs.md`), with tonight's three changes in

As `plans/tasks/coach/c6b-docs.md` says, docs only (no file under `src/` or `src-tauri/`). Add
to its list what landed since it was written: the instrument question with three answers, the
wizard's first step with nothing checked, "Remove" for today's finisher, "Hear it", the weekly
look-back shown once, general advice (built, off, why), the router (built, dark, why). Describe
only what the code on `coach` does when you read it; check each claim against the code or a
layout screenshot. Gates: none but a link check of what you wrote (every path you name exists).
