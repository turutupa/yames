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

Writers done: en es de fr it pt-BR nl pl. Read blind: en es de fr (0 disagreements; 1 unnatural de line
fixed). Next: tr ru vi ja (writing), it pt-BR nl pl (reading), then ko zh-CN zh-TW.

## How to check

- `node scripts/coach-eval.mjs check --part 3`
- `node /tmp/coach-ho3/leak.mjs` (not committed: ids and held-out texts only)
