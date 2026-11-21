# c3c: prose, labelled general advice, English first

**Grammar commit: `e73a9b55`** (tsc, the six vitest files, the Rust precheck of the fixture: pass): the "advice" alternative and the choice prompt's text as they ship. After it
the prompt's text and the grammar's alternatives do not change in this leg.

Branch `coach-c3c`. Logs `/tmp/coach-c3c/` and `/home/dgx-delgado/scratch/jobq/<id>-coach-c3c-*.log`.

## Milestone 1: the grammar hunk (alone)

- `grammar.ts`: `CHOICE_ANSWERS` gains `"advice"` (now none / which / yours / advice). The choice carries
  no text: `{"answer":"advice"}` only (a test tries `{"answer":"advice","text":…}`: refused).
- `choicePrompt.ts`: one line before "none" (whose "anything else" would otherwise take it):
  `{"answer":"advice"} for a general technique or practice question no card or tool answers`.
  `CHOICE_TOOLS_TOKENS` 1100 -> 1150 (the tools and format measured 1125 with the line; room for one more
  tool's line). The cards' share (300) is unchanged; the whole prefix is at most 1450.
- `choice-grammar.gbnf` regenerated (the `answer` rule only).
- Until milestone 2, `readChoice` reads "advice" as `none` (as the eval's `modelAnswer` does), so nothing
  the player sees changes.
