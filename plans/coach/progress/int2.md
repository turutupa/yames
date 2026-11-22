# int2: the six waiting branches merged in order (session 8)

Branch `coach-int2` from `coach` at b049fbb8 (delivery 2d). No feature added, no review finding fixed.
Brief: `plans/tasks/coach/NEXT-LEGS-s8.md` "int2".

## Merges (each `--no-ff`, tsc on the DGX queue after each)

| # | Branch | Merge commit | Conflicts, and whose hunks were kept | tsc |
|---|---|---|---|---|
| 1 | coach-c3c | f92782f6 | `scripts/coach-eval.mjs`: both modes kept (rules1's `try`, c3c's `prose`) in the usage lines and the commands table. `PROSE_ENABLED` stays `false`. | coach-int2-tsc1: pass |
| 2 | coach-c5a1b | d240afa0 | `src/test/parity/manifest.json`: coach's side taken, then regenerated with `UPDATE_PARITY_MANIFEST=1` surface.test.ts (adds `coach.finisher` beside `instrumentPicked`); never hand-merged. `src/coach/ask/choicePrompt.ts` `CHOICE_TOOLS_TOKENS`: c3c's 1150 kept (c5a1b's 1120 was for its finisher line alone; measured 1142 of 1150 by choicePrompt.test.ts), both comments kept. | coach-int2-tsc2: pass; vitest choicePrompt / grammar / surface / router / finisher.router / registry 463 passed (coach-int2-vt2) |
| 3 | coach-ho3 | 68a79973 | manifest: int2's side + regenerate (no change: ho3's only entry was in). `choicePrompt.ts` comment: int2's kept (ho3 had merged c3c and c5a1b itself, also 1150). `scripts/coach-eval.mjs` auto-merged: `try` and `prose` both still in. | coach-int2-tsc3: pass |
| 4 | coach-c3d2bd | a2c6f2a1 | `src/coach/ask/evalWorld.ts` `contextFor`'s loaded jam: both kept (ho3's `situation.jam` first, else c3d2bd's `world.jamOnScreen`). `choicePrompt.ts` comment: int2's. manifest: int2's + regenerate (no change). | coach-int2-tsc4: pass |
| 5 | coach-c3d2bt | b533bc5c | `evalWorld.ts` and the `choicePrompt.ts` comment: c3d2bt's side (it had met ho3 and c3d2bd itself: one `jamOnScreen = world?.jamOnScreen ?? situation.jam`; it replaces merge 4's two-branch form; both files equal to c3d2bt's). | coach-int2-tsc5: pass |

| 6 | coach-hear1 | 2a9b9923 | none. | coach-int2-tsc6: pass |

The eval harness's own tests after merge 6: vitest `src/coach/train src/coach/ask`, 27 files, 3,088
passed, 10 skipped (coach-int2-evaltests; output kept in a file, read for the totals only).

After merge 6: no conflict markers in `src scripts evals plans` (ts, tsx, json, jsonl, mjs, md, gbnf).

## The three training records dropped (after merge 5, commit 53282c5c)

`de-00247`, `de-00332`, `zh-CN-00524`: all three were in `evals/coach/train/train.jsonl` (none in
`validation.jsonl`); the three lines removed by id. Nothing under the held-out set was opened and the
test's output went to `/tmp/coach-int2/traindata1.log` (read for pass / fail only).
- A re-render cannot bring them back: `coach-train.mjs render` reads `train.jsonl`. A re-generate
  would not either: `generate`'s leak guard (`heldOut()` in `scripts/coach-train.mjs`) reads part 3
  since ho3, and drops a text within distance 3 of a held-out item.
- `evals/coach/train/stats.json` is the generate run's own record and still says train 9,975 /
  leakDrops 106; the data now holds 9,972 training records (left unedited: a re-generate rewrites it).
- `evals/coach/train/review/sample/zh-CN.jsonl` (a reviewer's sample, not training data) still holds
  `zh-CN-00524`; left as it is.
- **The b1c run's numbers on the three part-3 items those records were near are not blind**: job
  `coach-c3d2b-b1c-06b-full` trained on the snapshot at 41e568ef, which still had these records.
- `trainData.test.ts` after the drop: 32 passed, "never come near the held-out set" included
  (coach-int2-traindata1).

## Read after merging (merged without a conflict; checked by eye)

- c5a1b: `choice-grammar.gbnf` gains `t-make-finisher` beside c3c's advice change; `askTools.ts`
  `UNDO_AFTER_LATER` gains `undo_make_finisher`; `MainWindow.tsx` one line (`jamUnsaved`).
- hear1: `MainWindow.tsx` wraps the window in `ExerciseHearContext.Provider` (the only provider
  added this wave); `useSessionRun.ts` awaits `whenHearFree()` before the Take's song load only. The
  loop's load (`looping`) and the finisher's load have no such wait, as on hear1's own branch (a
  preview cannot run while a Session is active): for hear1's re-read, not changed here.

## The orchestrator's change (15:48): c5a1bc and hear1d

Fix legs on `coach-c5a1b` and `coach-hear1`. Waiting for `/tmp/coach-orch/s8/c5a1bc-done` and
`/tmp/coach-orch/s8/hear1d-done`, then both merged again, tsc, then the RTX gates (`--shards 3`, the
brief's specs). If either is missing at 17:03, the gates run on what is here.

Both came (c5a1bc 1bd48658; hear1d b4174c2e, both equal to the branch heads):
- e937b8f0 merge(coach-c5a1b) again: planner.ts, finisher.ts, their tests, a shot scenario,
  jam-finisher.spec.ts; no conflict.
- c12b23aa merge(coach-hear1) again: one line of useExerciseHear.test.tsx and hear1d's notes; no conflict.
- coach-int2-tsc7: pass. Then the RTX gates (below).

## RTX gates at d4322656 (`gates-rtx.sh --summary d4322656`), all PASS

tsc; vitest 52,933 passed, 10 skipped (516 files); build; layout `--shards 3` over ask ask-tools
ask-typed ask-cards ask-help ask-make ask-make-phone my-exercises coach-settings firstrun jam jam-coach
jam-finisher planner today-line short-window phone-learning tool-coach: 189 + 189 + 187 passed.
Ready to merge into `coach`. Owed elsewhere: `smooth.spec.ts` alone on the DGX now that hear1 is in;
the e2e probe on a quiet DGX; a re-generate of the training data would refresh `stats.json`.
