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

All twelve written (453 items: 37 in fr / ru / vi, 38 in the rest), `check --part 2` clean, read blind,
settled, `leak.mjs` clean (0 within distance 3 of a training record or a part-1 item).

| lng | items | blind disagreements | unnatural flags | rewritten for leaks | settled by |
|---|---|---|---|---|---|
| fr | 37 | 1 (card which) | 0 | 5 | the line rewritten |
| it | 38 | 1 (card which) | 1 | 1 | rewritten |
| pt-BR | 38 | 3 (find_edge args not the typed words; a vague "the path at beginner level"; card which) | 0 | 4 | rewritten |
| nl | 38 | 4 (two name `which` that equal one title; card which; one same-action arg spelling) | 2 | 1 | rewritten (the arg one kept) |
| pl | 38 | 2 (a `which` equal to a Path title; card which) | 1 | 0 | rewritten |
| tr | 38 | 1 (preset vs Step) | 0 | 0 | rewritten (+ the two-questions card line) |
| ru | 37 | 1 (card which) | 0 | 1 | rewritten |
| vi | 37 | 1 (card which) | 0 | 0 | rewritten |
| ja | 38 | 2 (a `which` on a word one Path has; card which) | 0 | 4 | rewritten |
| ko | 38 | 0 | 0 | 4 | - |
| zh-CN | 38 | 1 (an Exercise title in two Paths) | 1 | 3 | rewritten (path added) |
| zh-TW | 38 | 0 | 0 | 4 | - |

**17 disagreements in 453 (3.8%; 16 that change the action)**, none dropped: every one was a line to fix,
not an item to give up. The pattern: the card `which` (8 of 17) was written as "what went wrong" or
"better or worse", which one card answers; all are now "how far off was I" (off the beat or off the pass
mark), as en / es / de's. And 5 name `which` lines whose words equal one title exactly. Also changed on
the leg's own reading: fr "métro" (subway slang) and two "open sweep" lines (a Path is titled Sweep
picking). The 50 changed lines were re-read blind by a fresh reader: **0 disagreements**, 0 unnatural,
11 unsure (10 of them the "how far off" card `which`, which that reader answered `which` partly
because the kit describes that pattern: weaker evidence than the first reading).

Every line then got `reader: sonnet-ho2-reader-<lng>` (`finalize.mjs`) and its hash row in the README.

## How to check

- Validator: `node scripts/coach-eval.mjs check --part 2` (parse, the runner judges every call, cards by
  id and args, counts per file); `--part 1` / default `all` for the rest.
- Hashes: `evalSet.test.ts` "is held out" (every file, both parts); `coach-eval.mjs requests|model`
  refuse to run on a file whose hash does not match. Part 1 unchanged: `git diff --stat coach --
  evals/coach/tools` lists only `part2/`.
- Leak / near-duplicate: `node /tmp/coach-ho2/leak.mjs` (not committed: it prints ids only).

## Gates

- tsc: pass (`coach-ho2-tsc-2`).
- Eval vitest files (evalSet, grammar, evalRun, choicePrompt, trainData): 5 files, 101 passed
  (`coach-ho2-vt`). trainData's leak test now guards both parts and passes on the committed records.
- `coach-eval.mjs check` (both parts, all fifteen): every line judged, nothing printed but counts.

## For c3d2b

- `coach-train.mjs` now reads part 2 into the leak guard and refuses a part-2 file whose hash is not
  in the README: re-rendered training data drops texts near part-2 items as for part 1.
- Not in part 2: the 14 newer cards, `make_finisher`, "advice" (all fifteen languages owe items).
- A rule baseline or model run on `coach` before this merge read part 1 only; with `--part 1` the
  harness reproduces it.
