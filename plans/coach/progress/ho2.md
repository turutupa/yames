# Leg ho2: the held-out set's part 2 (twelve languages brought to en / es / de's size)

Branch `coach-ho2` (from `coach`). Logs and the helpers' kits in `/tmp/coach-ho2/`. Evaluation data and the
harness that reads it; no app code, no training record.

## Plan

- Part 2 = `evals/coach/tools/part2/<lng>.jsonl` for fr it pt-BR nl pl tr ru vi ja ko zh-CN zh-TW, ids
  `<lng>-p2-NNN`, its own hash row per file in `evals/coach/README.md` (`| part2/<lng>.jsonl | sha |`).
  Part 1 (`tools/<lng>.jsonl`) and its hashes are not touched.
- Per language: part 1 + part 2 = en / es / de's 60 (25 calls, 5 which, 4 yours, 6 none, 20 cards):
  +38 (16 calls, 4 which, 3 yours, 3 none, 12 cards), +37 in fr / ru / vi (11 cards). The calls fill
  what part 1 lacks of en's tool spread (`/tmp/coach-ho2/plan.mjs` -> `plan-<lng>.md`).
- Seven fact cards only (as en / es / de); the 14 newer cards, `make_finisher` and "advice" are not in it.
- One sonnet writer per language (`WRITER-KIT.md` + `plan-<lng>.md`: format, tools as the registry has
  them today, screens' names, six part-1 lines as register), never shown `evals/coach/train/`, the command
  tables, the matcher, the locales. Then a blind sonnet reader per language (`READER-KIT.md`, the lines
  without `expect`), `compare.mjs` lists disagreements, the leg settles each.
- `leak.mjs`: no part-2 text within edit distance 3 of a training record or a part-1 item (prints ids only).

## Harness

- `scripts/coach-eval.mjs`: every command reads both parts; `--part 1|2|all` (default all; `--part 1`
  reproduces earlier numbers); `check` and the hash check per file.
- `evalSet.test.ts`: both parts, ids unique across them, the hash per file, a part-2 size/mix test.
- `trainData.test.ts`, `scripts/coach-train.mjs`: part 2 in the leak guard (and its hash checked).
- `grammar.test.ts`: the grammar accepts part 2's calls too.

## Status

| lng | written | check | blind read | disagreements | settled | committed |
|---|---|---|---|---|---|---|
