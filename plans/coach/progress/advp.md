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

The prefix, grammar, deadline and `relevanceRequest` are unchanged on `coach-adv` up to ce1cc2cf
(adv10 / adv11 changed comments, the record and the tier list; adv11's trial prefix was reverted).

## Jobs
- `coach-advp-build-cuda` (2753): failed, the new unit test did not import its types (fixed, c0f78b73);
  `coach-advp-build-cpu` (2754): cancelled while queued.
- `coach-advp-build-cuda2` (2757, `coach-llm-cuda-eval`), `coach-advp-build-cpu2` (2759, `coach-llm`):
  green, the bin's 5 unit tests pass (`checks_are_counted_against_the_measured_window` new).
- Rows, one at a time (`--lock coach-advp-probe`), each under load 6 at its start: `coach-advp-p-baseline`
  (2771), `-cuda-4b-250` (2765), `-cuda-8b-250` (2766), `-cuda-4b-burst` (2767), `-cuda-8b-burst` (2768),
  `-cuda-4b-jam` (2769), `-cuda-4b-chat` (2770), `-cuda-4b-250b` (2829), `-cpu-4b-250` (2830),
  `-cpu-8b-250` (2831), `-cuda-8b-jam` (2854), `-cuda-8b-chat` (2855). A job "failed(1)" is the probe's
  exit 1 on the advisory p99 alone; no hard gate failed in any row.

## Rows
`evals/coach/results/2026-11-22-advice-check-probe.md` (the table, the commands, what it says).
Hard gates PASS in all twelve rows (Standard 4B and Studio 8B; GPU and CPU; every 250 ms, back to
back, behind Chat, under the jam path). GPU check median 41-44 ms (4B), 63 ms (8B), 0 timeouts; behind
Chat 0.5 s / 1.1 s; CPU: every check timed out at 2 s. p99 over 1 ms in four GPU rows and both CPU
rows, tracking the machine's load (the 4B every-250 repeat at load 2.9 → 1.8 read 0.627).

## Open
- The Vulkan row on the RTX (not today before 20:00; the orchestrator's).
- 8B behind a Chat: the check answered in 1.08 s at the median, above `RELEVANCE_MEDIAN_LIMIT_MS`
  (1,000 ms). In adv10's record (ce1cc2cf) `busy` excuses only timeouts; answered times always feed
  the median, so three such checks in a row on Studio would switch the check off for 10 minutes. A
  read for adv10 / the orchestrator, not a probe finding about the click.
