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

## 4. The selection run (old prompt; B2 finished 12:32)

`evals/coach/results/2026-11-21-c3d2-selection.md` (`tabulate.mjs --all ~/scratch/yames-c3d/runs`):
stock-4b, stock-8b, b1-06b-full, b2-17b-lora on part 1 (447). The 4B (`coach-c3d2-a-4b-lora`) was still
training. In the chain: B2 right tool 149/183 (81.4%), wrong action 8/447 (1.8%), 0.23 s median; B1
78.7% / 1.6% / 0.07 s. Neither meets the right-tool gate.

## 3. B1's old model on part 2: skipped

The old snapshot `code/b5170fca` has no `--part` and no `tools/part2/`: rendering part 2 with the old
prompt needs a change to that snapshot. Skipped, as the brief says.
