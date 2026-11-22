# advp (session 12): the click probe with the advice check firing

Branch `coach-advp` from `coach-adv` 7ea2dafd. Logs and binaries in `/tmp/coach-advp/`.
Brief: `plans/tasks/coach/NEXT-LEGS-s12.md` § advp. Due 14:15.

## What changed (probe binary and a script only)
- `src-tauri/src/bin/click-jitter-probe.rs`: `--advice-check <file>` (with `--gguf`, a stock model;
  refused with `--router`, `--llm-load`, `--llm-cancel`), `--check-every-ms <n>` (default 250, start to
  start; a check that overruns is followed at once), `--check-burst` (0), `--check-with-chat` (Chat
  generations back to back on the same worker as well). The file is JSON lines of `AskRequest`, read
  with the same `Deserialize` the `coach_ask` command uses; each check is `coach::ask` (what
  `coach_ask` calls), one at a time on a `probe-check` thread, the requests cycled with fresh ids. The
  report counts checks that STARTED inside the measured window: yes / no (an `answered` word, as
  `readRelevance` reads it), timed out, other; median / p90 / max of the call's wall time (queue
  included). Unit test `checks_are_counted_against_the_measured_window`.
- `plans/coach/tools/probe-advp.sh`: `export` (runs `scripts/advice-relevance-eval.mjs items`, so the
  prefix, headings, questions, grammar and deadline come from the TypeScript at run time), `build cpu|cuda`
  (the bin's unit tests, then the release build), `run <label> cpu|cuda <args>` (probe-rg1.sh's pattern:
  `flock -x /tmp/coach-heavy.lock`, waits for load < 6 up to 30 min, else SKIPPED; load at start and end;
  RSS sampled).

## The checks
`/tmp/coach-advp/checks/requests.jsonl`: 47 requests (the en-10 and en-9 questions the lookup found an
entry for, switch forced on in the export only), exported at dad0927b (the prompt at 7ea2dafd's
`relevance.ts`): mode choice, grammar `root ::= "yes" | "no"`, deadline 2000 ms, catalogue null.

## Jobs
- `coach-advp-build-cuda` (2753), `coach-advp-build-cpu` (2754): submitted 11:3x.

## Rows
(pending)
