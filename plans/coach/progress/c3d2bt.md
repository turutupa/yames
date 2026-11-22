# Leg c3d2bt (c3d2b-train, its measuring half): stock on the new prompt, the selection table

Branch `coach-c3d2bt` (from `coach` 55abe798). Measurements and tables only: no app code, no training
record, nothing under `src/coach/train` or `evals/coach/train` changed but one tabulation script
(`evals/coach/train/env/tabulate-parts.mjs`). Logs `/tmp/coach-c3d2bt/`; runs and scripts in
`~/scratch/yames-c3d2bt/` (`measure.sh`, `same-prompt.sh`, `leak-ids.mjs`, `runs/<label>/`).

## 1. The merges

- `coach-c3d2bd` (9a9c51fa), then `coach-ho3` (313421c5), each its own merge commit. Conflicts:
  `CHOICE_TOOLS_TOKENS`' comment (1150 on both sides; `CHOICE_CARDS_TOKENS` 320 from c3d2bd) and
  `contextFor`'s loaded jam: c3d2bd's optional `world.jamOnScreen` and ho3's `situation.jam` meet in one
  line (`world?.jamOnScreen ?? situation.jam`; the held-out set never passes a world, a training record
  never sets `situation.jam`). ho3's unused `Jam` import dropped.
- **The branch renders parts 1+2 byte-identically to the training snapshot `code/41e568ef`**
  (`same-prompt.sh`, job `coach-c3d2bt-same-prompt`: 900 requests each, `cmp` equal). So a candidate
  trained on 41e568ef is measured on this branch's prompt with nothing changed but part 3 added.

## Gates

- tsc (DGX): pass (`coach-c3d2bt-tsc`).
- vitest evalSet, evalRun, grammar, choicePrompt, `src/coach/train` (DGX, `coach-c3d2bt-vt`,
  `~/scratch/jobq/1844-coach-c3d2bt-vt.log`): 116 passed, **1 failed: `trainData.test.ts` "never come near
  the held-out set"**. Not a defect of this branch's code: each parent is green alone; the merge puts
  c3d2bd's records beside ho3's part 3 for the first time. Three training records are within the guard's
  distance of three part-3 items (`leak-ids.mjs`, ids only):

  | training record | part-3 item | expected | distance |
  |---|---|---|---|
  | de-00247 | de-p3-010 | card scale_fits | 3 |
  | de-00332 | de-p3-009 | card plan_return | 2 |
  | zh-CN-00524 | zh-CN-p3-021 | advice | 3 |

  This leg writes no training record and may not edit the set, so it is left failing for the
  orchestrator. Consequence: **for any candidate trained on 41e568ef (b1c, b2c, ac), those three part-3
  items are not blind**; read its part-3 numbers with them named. For stock they do not matter. The fix
  for the next data run is c3d2bd's own (`coach-train.mjs` now reads part 3, so a re-generation drops
  them); the test stays red on `coach` until then.
- The RTX gate line was not used: its lock (`coach-rtx`) had about twenty jobs queued ahead.

## 2. Stock on the new prompt (`evals/coach/results/2026-11-21-c3d2b-stock.md`)

Each model once over all 1,245 items (`measure-parts.sh`, jobs `coach-c3d2bt-stock-4b` 1852, `-8b` 1853,
lock `coach-c3d2bt-measure`, two trainings on the GPU throughout: latency is not comparable). Chain
figures on part 1 are not blind (rules1 was fixed from fifteen part-1 misses).

| | parts 1+2 right tool | parts 1+2 wrong action | part 3 cards / advice / wrong action | median |
|---|---|---|---|---|
| 4B alone | 282/375 (75.2%) | 127/900 (14.1%) | 71/227 / 39/45 / 52 (15.1%) | 1.49 s |
| 4B chain* | 271/375 (72.3%) | 102/900 (11.3%) | 67/227 / 38/45 / 49 (14.2%) | 1.41 s |
| 8B alone | 331/375 (88.3%) | 220/900 (24.4%) | 32/227 / 21/45 / 167 (48.4%) | 2.83 s |
| 8B chain* | 316/375 (84.3%) | 187/900 (20.8%) | 31/227 / 20/45 / 161 (46.7%) | 2.54 s |

No language meets the gate for either model, alone or in the chain (per-language table in the results
file). Against the old prompt on part 1: the 4B lost 19 right tools alone, the 8B gained 30 wrong
actions alone (25 in the chain). The choice context does not say which jam is loaded, so
`make_finisher` on "this one" gets the first jam from both models (open point for the prompt).

## 4. The selection run (old prompt; B2 finished 12:32)

`evals/coach/results/2026-11-21-c3d2-selection.md` (`tabulate.mjs --all ~/scratch/yames-c3d/runs`):
stock-4b, stock-8b, b1-06b-full, b2-17b-lora on part 1 (447). The 4B (`coach-c3d2-a-4b-lora`) was still
training. In the chain: B2 right tool 149/183 (81.4%), wrong action 8/447 (1.8%), 0.23 s median; B1
78.7% / 1.6% / 0.07 s. Neither meets the right-tool gate.

## 5. For the next session: scoring b1c (and b2c / ac) on parts 1, 2 and 3

`coach-c3d2b-b1c-06b-full` (started 12:52, est 8 h, training at hand-off) runs its own held-out stage
from 41e568ef on parts 1+2 (alone + both chains; its `heldout/alone/outcomes.jsonl`). Part 3 needs this
branch's code: frozen as **`~/scratch/yames-c3d/code/26f74242/`** (`git archive` of 26f74242,
`node_modules` linked to the main checkout's; tar beside it; part-3 render smoke-checked). Its parts 1+2
requests are byte-identical to 41e568ef's, so the pipeline's outcomes are joined, not re-run:

1. `cat ~/scratch/yames-c3d/runs/b1c-06b-full-41e568ef/STATUS` ends with `pipeline ... finished`;
   `cat .../SELECTED` gives `<snapshot>-q8_0 <gguf path>`.
2. Part 3 only, joined to the pipeline's parts 1+2 (one queue job, ~5 min, 0.6B):
   `job submit --name coach-<leg>-b1c-p3 --ram 6G --gpu 4G --est 15m --lock coach-c3d2bt-measure --cwd /home/dgx-delgado/scratch/yames-c3d/code/26f74242 -- bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/run.sh env MODEL_PART=3 PREV_OUTCOMES=/home/dgx-delgado/scratch/yames-c3d/runs/b1c-06b-full-41e568ef/heldout/alone/outcomes.jsonl bash /home/dgx-delgado/scratch/yames-c3d/code/26f74242/evals/coach/train/env/measure-parts.sh b1c-06b-full <gguf path from SELECTED> /home/dgx-delgado/scratch/yames-c3d2bt/runs`
   then `job wait coach-<leg>-b1c-p3 --timeout 9m`. Also append a line to the candidate's own
   `heldout/COUNT` (its held-out set was run a second time, on part 3 only).
3. `node /home/dgx-delgado/scratch/yames-c3d/code/26f74242/evals/coach/train/env/tabulate-parts.mjs <worktree>/evals/coach/results/<date>-c3d2b-b1c.md /home/dgx-delgado/scratch/yames-c3d2bt/runs stock-4b stock-8b b1c-06b-full`
   and commit it. The same three steps for `b2c-17b-lora-41e568ef` / `ac-4b-lora-41e568ef` if they run.
4. **Read part 3 with de-p3-009, de-p3-010 and zh-CN-p3-021 named**: the training data holds a record
   within the leak guard's distance of each (gates above), so for these candidates they are not blind.

The one table to fill (from the results file; chain = rules first, part-1 chain not blind):

| | parts 1+2 right tool | parts 1+2 wrong action | languages at the gate (of 15) | part 3 cards / advice / calls right tool (make_finisher and the rest) / wrong action | median |
|---|---|---|---|---|---|
| stock 4B chain* | 271/375 (72.3%) | 102/900 (11.3%) | 0 | 67/227 / 38/45 / 39/45 / 49 | 1.41 s (GPU shared) |
| stock 8B chain* | 316/375 (84.3%) | 187/900 (20.8%) | 0 | 31/227 / 20/45 / 42/45 / 161 | 2.54 s (GPU shared) |
| b1c alone | | | | | |
| b1c chain* | | | | | |

## 3. B1's old model on part 2: skipped

The old snapshot `code/b5170fca` has no `--part` and no `tools/part2/`: rendering part 2 with the old
prompt needs a change to that snapshot. Skipped, as the brief says.
