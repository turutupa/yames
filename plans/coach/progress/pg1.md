# Leg pg1: the choice prompt says what the runner knows

Branch `coach-pg1` (from `coach-c3d2bt` 26cdf30b). Logs `/tmp/coach-pg1/`. Brief: `NEXT-LEGS-s8.md` "pg1".
Training-side leg: nothing under `evals/coach/heldout/` is opened; of `c3da.md` sections 3 and 5 only.

## 1. The audit: every fact the runner reads, and where the prompt shows it

Sources: `tools/run.ts` (`checkCall`, `checkContext`), each tool's `when` / `run` / `propose`
(`tools/{go,today,practice,play,settings,read,make,finisher}.ts`), the cards' gate (`runFactCard`,
`ask/intents.ts`; mirrored by `train/generate.ts` `judgeCard`), `commandFacts` (`ask/router.ts`: the
prompt's "Tools here" is exactly `when(ctx)` per tool), the eval world (`evalWorld.ts` `contextFor`,
`evalHost`, `effectOf`). "Prompt" = the prefix (format, tools, cards) and the context lines
(`choicePrompt.ts` `choiceContext`). Status: **shown**, **fixed here**, or **listed** (with why).

| # | Fact the runner reads | Read by | Where the prompt shows it | Status |
|---|---|---|---|---|
| 1 | A Take running (`run.phase` playing / listening) | `checkContext` (every tool), every card | `Session: playing/listening`; "Tools here" empty of all but none | shown |
| 2 | The screen, Session open (`ctx.screen`, `inSession`, `outsideSession`) | every tool's `when` | `Screen:`, `Session:`, "Tools here" | shown |
| 3 | `host.sessionActive()` (re-read inside most tools) | outsideSession family | `Session:` (the eval world and the app keep it equal to the context) | shown |
| 4 | The tool withheld (not in this prompt's list) | the data's "withheld" bucket | the prefix's tool list and "Tools here" | shown |
| 5 | **The jam loaded on the Jam screen, saved** (`ctx.jam`, in `host.jams()`) | `make_finisher` with no `jam` (`finisher.ts` `jamOf`): the jam, or `finisher.noJam` | nowhere | **fixed here**: `Jam loaded: <name>` / `Jam loaded: none` on Jam and Today |
| 6 | Path titles the words match (`resolvePath`) | open_path, set_focus, follow_path, a `path` arg | "Paths these words name" (`namedTitles`) in the eval and the data; **the app never sent it** | **fixed here** (the app sends it; one matcher for all three lines) |
| 7 | **Step titles the words match** (`resolveStep`; scope: the open Path, else every Path) | open_step, test_out | nowhere | **fixed here**: "Steps these words name" |
| 8 | **Exercise titles the words match** (`resolveExercise`, every Path, Level warm-ups too) | play_exercise, find_edge | nowhere | **fixed here**: "Exercises these words name" |
| 9 | The open Path (step scope, `pathsAt` / `ctx.path`) | open_step, test_out with a number | `Path:`, `Step N:` | shown |
| 10 | Jam / preset names (`host.jams()`, `host.presets()`) | load_jam, load_preset, make_finisher {jam} ("which" on two) | `Jams:`, `Presets:` | shown |
| 11 | Grading off (`ctx.grading`) | the cards' `ungradedPlayer` | `Grading:` | shown |
| 12 | **An ungraded Session run** (`run.ungraded` set: `ungradedPlayer` true while grading is "on") | every Take card (none) | nowhere in the app's prompt (`Grading: on`) | **fixed here** (app): `Grading: off` when `ungradedPlayer(ctx)`; the eval world has no such run |
| 13 | A last Take of this Exercise (`ctx.lastTake`, `variantKnown`) | `cardAboutLastTake` | `Session: result` (the data and the eval world: result = a Take just measured) | shown (by the phase) |
| 14 | The Take's verdict measured (passed / below the pass mark) vs unmeasured | `measuredTake` cards (where_slipped, early_or_late, what_changed, pass_mark_distance) | nowhere | listed: the eval world always has a measured Take on result; the app's other cases are rare (no verdict) and the card says itself it has nothing |
| 15 | The Exercise open (`ctx.exercise`), its purpose / howTo / cues, graded or not | cards (`score_made_of`, readsNoTake cards), `find_edge` `notGradable` | `Exercise:` | shown (the readsNoTake cards answer anyway; `notGradable` refusals are dropped from the data) |
| 16 | Today's plan, its parts (`host.plan()`) | swap_part, start_today (`noPlan`) | `Today's parts:` | shown |
| 17 | A part's swap candidates (`host.swapOptions`) | swap_part {to}: none / which | nowhere | listed: the candidates are computed per part, unbounded in tokens; "which" from them is not drawn by the data (only name intents feed "which") |
| 18 | Minutes, focus, goal, a setting's value, followed or not (already so) | set_minutes, set_focus, set_goal, set_setting, follow_path: `already...` | `Today: N minutes`, `Followed Paths:`; the rest nowhere | shown or not needed: "already" keeps the call as the answer (`generate.ts` `ALREADY`) |
| 19 | Followed count at the cap (four) | follow_path `refused.cap` | `Followed Paths:` (count it) | shown; a refusal: dropped from the data |
| 20 | The tempo now (`host.tempo()`, `run.bpm`) | set_tempo | `Tempo: N bpm` | shown |
| 21 | **The Exercise's rungs in a Session** (`snapToRung`; a bpm far from the rung gives choices) | set_tempo {bpm} in a Session: `rungFar` (which) | nowhere | listed: the data never draws it (a call-bucket record judged "which" is discarded); a rungs line costs ~15 tokens on every Session record; next prompt change if the held-out misses show it |
| 22 | Count-in only on beat / drill / jam / setlist / songs | set_setting countIn `notNow.here` | `Screen:` (the rule itself is not in the prompt) | listed: a rule, not a fact; the data teaches it (wrong-screen none) |
| 23 | `host.loopAsk` (bars inside the tune, the Session's own loop) | loop_bars | nowhere ("Tools here" says yes everywhere outside a Take) | listed: the eval world's host is not wired (every loop accepted); the app's answer comes from the runner's state; c3da / the data treat it as a door |
| 24 | A song loaded (`ctx.song`) | show_bars `when` | "Tools here" (show_bars only with a song) | shown (the eval world has no songs) |
| 25 | Today's finisher already this jam (`host.finisherToday`) | make_finisher `finisher.already` | nowhere | listed: the eval host has none ("unknown"); a refusal of a right request, rare |
| 26 | A jam take being written (`host.jamTakeRunning`) | make_finisher, make_exercise | nowhere | listed: unreachable: the app starts no model turn during a jam take (`askModelTurn.ts`) |
| 27 | Progress (Takes) for test_out `nothingToTest`, a start bpm | test_out, play_exercise / find_edge (the line only) | nowhere | listed: the eval world keeps no Takes; refusals dropped from the data |
| 28 | The make generator loaded | make_exercise | nowhere | listed: a loading state, not a choice |
| 29 | `host.sounding()`, the instrument | `stops` in a proposal, drawings | not needed | never changes accept / refuse |
| 30 | `host.view()` vs `ctx.screen` (set_tempo, countIn) | set_tempo, set_setting | `Screen:` | shown (equal in the eval world and the app) |

## 2. The prompt changes (8451ee35)

New context lines, verbatim shapes:

```
Jam loaded: Funk 90            (Jam and Today; "Jam loaded: none" when no saved jam is open)
Steps these words name: A; B
Exercises these words name: A; B; C; D; and 3 more
```

The format line now reads `{"answer":"which"} if it could mean two different things, as when a
"these words name" line lists two or more` (was: `as when "Paths these words name" lists two or more`).

- One function, `namedFacts` / `namedBy` (`choicePrompt.ts`), for the app (`askModelTurn.ts`, which
  sent no named line at all before, not even the Paths'), the eval (`askRequestFor`) and the data
  (`renderRecord`). It puts every run of the typed words to the runner's own matcher
  (`titleMatches` = `matchByTitle` uncut; `stepHits` / `exerciseHits` split out of `resolve.ts`, so
  the scopes are the runner's: Steps of the open Path else all, Exercises of all Paths with Level
  warm-ups); the longest run that names anything wins. A run whose end is a command word names only
  a title it is exactly. Bound: 4 titles a line, then "and N more"; each line only where a tool
  that resolves that kind of name is in "Tools here".
- `Grading: off` in the app when an ungraded run turns the Take cards away (`ungradedPlayer`).
- `choiceContext` skips a line that does not fit instead of stopping there.
- Budgets (`estimateTokens`): prefix **1449 of 1470 before and after** (tools and format 1142 of
  1150, cards 305 of 320; the which line's rewording cost nothing). Contexts over the new data:
  median 189, p99 410, max 449 of 450. Lists still cut for room on 28 (Jams), 48 (Presets), 13
  (Followed) of 10,500 records, 1 of them a record that needs its list (finisher_named), 6
  follow_path records lose the Followed or Jams/Presets lines.
- The cached prefix stays byte-stable: every new fact is in the context (`choicePrompt.test.ts`,
  `model.test.ts` "byte-identical turn to turn").

## 3. The data (seed 1, 700 a language, `PG1_MIX`)

- `PG1_MIX` = c3d2bd's with "not a request" 6% -> 5% and **noJam 1%**: "make this my finisher" on
  Jam with no saved jam or on Today -> none, tag `no-jam` (105 records). finisher_here as a call
  90, finisher_named 120 (the loaded jam differs from the named one in most Jam-screen records).
- Ambiguous names that are the command table's own words ("faster", "erste", "aller") are no
  longer drawn: the line can never list them.
- 10,500 records: train 9,975, validation 525; call 3675, card 3150, none 1575, which 840, yours
  735, advice 525. Leak guard: 106 texts dropped (part 3 read; trainData "never come near" green).
- `coach-train.mjs named-check`: the line agrees with the runner on **678 of 696 which (97.4%)** and
  573 of 573 Step / Exercise calls (Paths 220 / 223 calls, 161 / 163 which). Old code over the same
  shape: no Step / Exercise line at all. `trainData.test.ts` now holds every language to 85%.
- Gates (DGX): tsc pass (`coach-pg1-tsc`); vitest `choicePrompt model src/coach/train evalRun
  resolve finisher finisher.router evalSet grammar src/containers/coach` 1432 passed, exit 1 on a
  worker RPC timeout after teardown (`coach-pg1-vt1`, 1252 s under load); re-run of the changed
  files 0 failures (`coach-pg1-vt2`).

## 5. The merge, the snapshot, the retrain

- `coach` at the marker's c87b676d merged (d01b3b8c): conflicts in `model.ts` / `askModelTurn.ts`
  imports and `choose`'s signature (both sides kept), `train.jsonl` regenerated (byte-equal to this
  branch's). `git diff --stat c87b676d d01b3b8c`: only this leg's 17 files, so the rendered prefix
  differs from `coach`'s by the which line alone. c5a1bc's finisher changes add two refusals the
  prompt does not show: a draft on screen (`finisher.draft`; the app's line says `Jam loaded: none`)
  and a saved jam with unsaved edits (`finisher.unsaved`; the line names the jam). The eval world
  has neither; listed. `make_finisher`'s registry line is unchanged: no re-render needed for it.
- Snapshot **`~/scratch/yames-c3d/code/d01b3b8c/`** (`git archive` of d01b3b8c, tar beside it,
  `node_modules` linked to the main checkout's). Rendered from it with `--check --with-grammar`:
  **train 9,975, validation 525, 0 failing** (`coach-pg1-render-train`, `coach-pg1-render-val`),
  copied into `runs/b1d-06b-full-d01b3b8c/data/` so the pipeline skips its render.
- Submitted (b1c's recipe, config `b1c-06b-full.sh`: 0.6B full, 3 epochs, lr 1e-5, epoch snapshots,
  held-out stage on):

```sh
job submit --name coach-pg1-b1d-06b-full --ram 16G --gpu 16G --est 8h --lock coach-pg1-b1d --cwd /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh bash /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/pipeline.sh b1d-06b-full-d01b3b8c /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/configs/b1c-06b-full.sh
```

- NOT submitted, the 1.7B LoRA on the same snapshot (b2c's recipe; copy `data/` as above first):

```sh
mkdir -p ~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/data
cp ~/scratch/yames-c3d/code/d01b3b8c/rendered/*.rendered.jsonl ~/scratch/yames-c3d/runs/b2d-17b-lora-d01b3b8c/data/
job submit --name coach-pg1-b2d-17b-lora --ram 16G --gpu 12G --est 7h --lock coach-pg1-b2d --cwd /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh bash /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/pipeline.sh b2d-17b-lora-d01b3b8c /home/dgx-delgado/scratch/yames-c3d/code/d01b3b8c/evals/coach/train/env/configs/b2c-17b-lora.sh
```

## 6. Gates (RTX)

- d01b3b8c (the merge): tsc PASS, build PASS, layout `ask ask-tools ask-typed ask-cards jam-finisher`
  PASS (`coach-rtx-d01b3b8c-*`). vitest: 52,956 passed, 10 skipped, every file passing, exit 1
  twice (`-vitest`, `-vitest-3`; `-vitest-2` found the clone on another sha), 10.5 min against
  coach's 6: the renders behind the named lines blocked a worker. Fixed in 27912bdb (output
  byte-equal), re-gated: **27912bdb tsc PASS, vitest PASS (52,956 passed, 10 skipped, 6.3 min),
  build PASS** (`coach-rtx-27912bdb-*`). The layout specs were not re-run (27912bdb touches only
  `namedBy`'s speed; they passed on d01b3b8c).
- b1d at step 1,080 of ~3,740 at 21:10 (0.119 steps/s, loss 0.063, 11.2 GiB): ~6 h of training left,
  then converts and the held-out stage.

## 6b. Review finding 1 fixed (long paste bound)

- Bound: `namedFacts` gives `namedBy` `namedHead(line)`: the first 200 characters, then of those the first 40 words (training max 108 chars / 20 words; validation 68 / 13), untouched when inside both; and `namedBy` no longer makes a run with a part longer than every title (it could never name one).
- Times (DGX, loaded; `choicePrompt.test.ts`): 2,000-char Latin paste 132 ms before, 91-106 ms after; 500-char CJK paste 2,776 ms before, 41 ms after (`coach-pg1-fix-before`, `-fix-after`, `-fix-vitest`). Test bounds 500 / 250 ms.
- Byte-equal: `coach-train.mjs render --in evals/coach/train/{train,validation}.jsonl --out /tmp/coach-pg1/*.rendered.jsonl --check --with-grammar` (`coach-pg1-fix-render-train`, `-render-val`), then `cmp` each with `~/scratch/yames-c3d/code/d01b3b8c/rendered/*.rendered.jsonl`: both identical.
- Gates: tsc PASS (`coach-pg1-fix-tsc`); vitest choicePrompt + model + src/coach/train 4 files, 127 tests PASS (`coach-pg1-fix-vitest`; `coach-pg1-fix-vitest2` after loosening the time bounds).

## 7. Open points

- c5a1bc's two new finisher refusals (a draft, unsaved edits) are not in the prompt; the eval world
  has neither (rows 5 / 26 of the audit). The app says `Jam loaded: none` for a draft.
- Rows 14, 17, 21, 23, 25 of the audit are listed, not fixed (rungs in a Session the likeliest next).
- CJK: the named lines sometimes list a title on a request that names nothing (2-character runs);
  3 of the 4 reader misses on `which` are ja names run together with particles.
- A held-out item's expected answer for "this jam" on Today / Jam with none: the runner refuses
  (`finisher.noJam`), so a model's make_finisher {} there is "no action", not a wrong one.

## 4. The blind readers (four sonnet readers, none a writer; seed 11, 36 a language, 540)

Readers saw the rendered context lines (`sample --blind --context`), not the raw situation.
**which: 86 of 90 agree with the runner (95.6%; c3d2bd: 0 of 90).** All kinds: 489 of 540 (90.6%;
c3d2bd 382 of 540, 70.7%). By kind: call 89/90, advice 90/90, yours 87/90, card 85/90, none 52/90.
The 4 which misses: ja ×3 (a name run together with particles reads as one title), pt-BR "etapa
chamada acorde" (the Step line lists one; the runner's query also hits Paths). 3 cards read as which
(exercise_purpose with noise lines in CJK). The none misses are the card gate (no Take on screen,
ungraded, the plan cards) as before, and 3 "this jam" on Today read as make_finisher although the
context says `Jam loaded: none` (the runner's answer stands: the call does nothing).
