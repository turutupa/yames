# Leg ho3: the held-out set's part 3 (the newer cards, make_finisher, "advice")

Branch `coach-ho3` (from `coach` bc2bc114). Logs, kits and scripts in `/tmp/coach-ho3/`. Evaluation data and
the harness that reads it; no app code, no training record.

## Done

- Merged `e73a9b55` (c3c's "advice" answer) and `coach-c5a1b` (`make_finisher`), each its own merge commit;
  the one conflict, `CHOICE_TOOLS_TOKENS`, took 1150 (the parity manifest kept both `coach.milestones` and
  `coach.finisher`). Choice grammar regenerated (`UPDATE_CHOICE_GRAMMAR=1`): unchanged.
- Harness: `expect: {kind: "advice"}` (parsed, scored, a summary column); `situation.jam` (the jam loaded
  on the Jam screen, one of the world's three; absent = as before); `tools/part3/<lng>.jsonl` read by
  `coach-eval.mjs --part 1|2|3|1,2|all`, the hash check, the leak guard (trainData.test.ts,
  coach-train.mjs) and grammar.test.ts; evalSet.test.ts keeps the mix tests on parts 1+2 and tests part 3
  on its own.
- Plan: 23 items a language (`/tmp/coach-ho3/plan.mjs` -> `plan-<lng>.md`): the 14 newer cards once each,
  two near-misses (rotated over 8 kinds), make_finisher x3, advice x3, one look-alike (tuning -> none,
  own numbers -> a card, a grade -> yours grades).

## The out-of-context convention

`make_finisher` asked where it is not offered (a Session, or any screen but Jam and Today) is
`{"kind":"none"}` with tag `wrong-screen`: the eval's existing convention for a tool not in "Tools here"
(part 1's "slower" on Today, the prompt's own "none ... for a tool that is not in Tools here"). "This jam"
(no name) needs `view: "jam"` with `situation.jam` set; a named jam runs on Jam or Today.

## Status

All fifteen written (345 items, 23 a language), `check --part 3` clean, read blind (shuffled, masked ids),
settled, `leak.mjs` clean, `reader: sonnet-ho3-reader-<lng>` set, hash rows in the README.

| lng | items | cards (14 + near-miss / look-alike) | calls | none | advice | yours | blind disagreements | unnatural | unsure | changed |
|---|---|---|---|---|---|---|---|---|---|---|
| en | 23 | 15 | 3 | 2 | 3 | 0 | 0 | 0 | 0 | 0 |
| es | 23 | 15 | 4 | 1 | 3 | 0 | 0 | 0 | 0 | 0 |
| de | 23 | 15 | 3 | 1 | 3 | 1 | 0 | 1 | 0 | 1 (wording, re-read twice) |
| fr | 23 | 15 | 2 | 3 | 3 | 0 | 0 | 0 | 1 | 0 |
| it | 23 | 15 | 4 | 1 | 3 | 0 | 0 | 0 | 1 | 0 |
| pt-BR | 23 | 15 | 3 | 1 | 3 | 1 | 0 | 0 | 1 | 0 |
| nl | 23 | 15 | 3 | 2 | 3 | 0 | 0 | 1 (a deliberate typo, kept) | 0 | 0 |
| pl | 23 | 16 | 3 | 1 | 3 | 0 | 0 | 1 | 1 | 2 (a gender error; one line equal to a part-2 line, rewritten; both re-read) |
| tr | 23 | 14 | 3 | 2 | 3 | 1 | 0 | 0 | 1 | 0 |
| ru | 23 | 15 | 3 | 2 | 3 | 0 | 0 | 0 | 1 | 0 |
| vi | 23 | 16 | 3 | 1 | 3 | 0 | 0 | 0 | 0 | 0 |
| ja | 23 | 15 | 2 | 2 | 3 | 1 | 0 | 0 | 1 | 0 |
| ko | 23 | 14 | 4 | 2 | 3 | 0 | 0 | 0 | 0 | 0 |
| zh-CN | 23 | 16 | 3 | 1 | 3 | 0 | 0 | 0 | 1 | 0 |
| zh-TW | 23 | 16 | 2 | 1 | 3 | 1 | 0 | 1 | 2 | 1 (wording) |

**0 disagreements in 345** (every expected answer matched the blind reader's), 4 unnatural flags (3 fixed,
1 a deliberate typo), 11 unsure. The unsure ones cluster on two near-miss kinds: "what key is this song in"
(`none`; readers weighed `advice` or `which`) and "is my tone and touch graded" (`why_not_counted` tone;
readers weighed `feel`). Both kept: the expected answer is the one the kit's rules give, and an unsure
reader still chose it. A clean blind reading is weaker evidence than ho2's (its readers had the same kit
as the writers, so a shared misreading of the kit would not show): the cards' wording was the point of
the set, and the readers were not told which card each line was for.

The one leak: pl's look-alike was a part-2 line word for word (the plan's register examples come from
parts 1 and 2); rewritten, `leak.mjs` now 0 within distance 3 for all fifteen.

Smoke: `coach-eval.mjs rules --part 3` (345 items: right 25, wrong actions 0, the rules answer no newer
card) and `requests --part 3` (every situation, the loaded jam included, builds a request; hashes accepted).

## Gates

- tsc: pass (`coach-ho3-tsc`, after the harness; `coach-ho3-tsc-2`, at the end).
- Eval vitest files (evalSet, grammar, evalRun, choicePrompt, trainData): 5 files, 102 passed
  (`coach-ho3-vt`; the grammar job `coach-ho3-grammar` regenerated the fixture: unchanged).
- `coach-eval.mjs check` (all three parts, all fifteen): every line judged, only count lines printed.

## For c3d2b and the orchestrator

- The training side's leak guard (`coach-train.mjs`, `trainData.test.ts`) now reads part 3 and checks its
  hashes: records written beside this leg are dropped if they fall within distance 3 of a part-3 line.
- A number taken before this merge is reproduced with `--part 1,2`.
- This branch carries the merges of `e73a9b55` and `coach-c5a1b`: merge it after (or with) those.

## How to check

- `node scripts/coach-eval.mjs check --part 3`
- `node /tmp/coach-ho3/leak.mjs` (not committed: ids and held-out texts only)
