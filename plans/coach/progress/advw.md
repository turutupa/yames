# advw (session 13): a question waits for the worker; Studio's median

Branch `coach-advw` from `coach` d95c98c0. Brief: `plans/tasks/coach/NEXT-LEGS-s13.md` § advw.
Scratch and logs: `/tmp/coach-advw/`.

## Where the 25 s went (the trace)
- The shipped path is `answerAdviceChecked` (English, `"required"`, the model's choice dark): the
  capabilities read (500 ms backstop), then ONE check, `coach_ask` with `deadlineMs` 2 000. Rust's
  deadline counts the queue and the generation together, and the worker runs one job at a time.
- After a Stop, `useSegmentCoach` starts the report (`coachGenerate("report")`, a frontend timer of
  8 s that does NOT stop Rust); at a session's end the summary (15 s) as well.
- A check sent behind it waits in Rust's queue. Measured on the DGX's GPU (`coach-eval --generate
  report --behind`, a realistic report context, the check sent 200 ms into each report; load 26-27,
  other legs' model runs beside it; jobs `coach-advw-hold-4b` 3008, `coach-advw-hold-8b` 3009):

  | model | report holds the worker (n 12) | the check behind it |
  |---|---|---|
  | Standard 4B | median 1 052 ms, p90 1 319, max 1 325 (about 44 words) | median 977 ms, max 1 179; 12 / 12 answered |
  | Studio 8B | median 1 510 ms, p90 1 652, max 1 681 (about 41 words) | median 1 376 ms, max 1 556; 12 / 12 answered |

- So on this GPU the check behind a report answers inside its 2 s, but its time is the queue's:
  1.0 to 1.6 s. Under adv10's record those times fed the median (`RELEVANCE_MEDIAN_LIMIT_MS` 1 000):
  three Stops with a question each turned the check OFF for 10 minutes on Studio (and nearly on
  Standard): defect 2 is what turns "a few seconds" into "nothing for that" for ten minutes here.
- Where a report holds the worker longer than about 1.7 s (a slower GPU, a long report up to its
  256-token cap: about 4.3 s on 4B and 6.4 s on 8B at the measured rate, the owner's PC whose
  numbers we do not have), the 2 s check times out behind it and the player gets the honest line;
  adv10's review counted that window as up to 23-30 s from the frontend's side (8 s / 15 s timers
  plus the 15 s busy window, which only the record reads).

## What changed
- `src/coach/workerActivity.ts`: holds by kind (`workerJob` until its promise settles, `workerCall`
  until Rust's own `invoke` returns), `workerHeld()` ("report" for a report or summary, else
  "other"), `onWorkerFree`. `ipc.coachGenerate` passes its `invoke` through `workerCall`, so a
  report the frontend timed out still holds until Rust returns. `workerBusy` also reads the holds.
- `src/containers/coach/askModelTurn.ts`: `waitForWorker(turn)`. The check (`answerAdviceChecked`),
  the choice (`choose`) and the prose turn add their working line, then wait while something holds
  the worker; after `ASK_WAIT_LINE_MS` (2 s) the line says what it waits for; when the worker lets
  go it reads "Looking for more…" again and the turn runs with its usual budgets counted from then
  (the choice's 8 s, the check's 2 s; the generation id is set only after the wait). Past
  `ASK_WAIT_MAX_MS` (15 s: a report and a summary back to back at the 256-token cap on Studio; the
  app's own longest generation budget) the turn ends as a timeout ended it: the honest line.
  adv15a's lines (the check's request inside `choose`) are untouched.
- Stop, another send, a language change: `stopModelTurn` ends the wait (both timers cleared through
  `turn.off`). A Take: `takeStarted` / `onAskTakeStart` stop the turn at once; the line's timer and
  the free listener check `askTakeGate` / `askTakeNow` before touching the thread, and
  `settleAskTurn` holds any change while a Take runs. Test: `askWorkerWait.test.ts` counts the Ask
  store's commits from the Take's start through the line's moment, the report finishing and the
  deadline: 0, and no timer left.
- `relevance.ts` (defect 2): an answered time sent or landing while the worker was busy does not
  feed the median; it still breaks a run of timeouts. Tests for both sides.
- The two lines (`ask.model.waitReport` / `waitBusy`, wording approved in
  `/tmp/coach-orch/s13/advw-strings-ok.md`) in all fifteen locales; four sonnet translators, two
  sonnet readers; ja reworded on the read ("少しお待ちを" read as "please wait").
- `tests/layout/ask-wait.spec.ts`: both lines of every locale in the 360 px drawer.
- `src-tauri/src/bin/coach-eval.rs`: `--generate <kind> --context <file> [--repeat] [--behind
  <jsonl>]`, the measurement above (an eval bin; nothing in the app's Rust).

## Gates
- tsc `coach-advw-tsc1` 0; vitest (8 files, 228 tests) `coach-advw-vt1` passed.
- After the locales: tsc `coach-advw-tsc2` 0; vitest `coach-advw-vt2` (11 files with the three i18n
  tests) passed; build `coach-advw-build1` 0; layout `coach-advw-layout1` (ask, ask-help,
  ask-tools, smooth: 70 passed; ask-wait failed: it needed the phone build's URL) and
  `coach-advw-layout2` (ask-wait fixed: passed; the tallest line de `waitReport`, 65 px, 3 lines
  at most in every locale).

## The read (advw-review.md: MERGE AFTER 1, 2, 3) and the fixes (c484278d)
- 2 and 3, the orchestrator's ruling: ONE line, `model.waitBusy` ("One moment: I am finishing
  something else first."), in every wait; `model.waitReport` dropped from the code and all fifteen
  locales (the UI says "note" and "summary", never "report", and a report hold could outlive the
  note the player already has). `workerHeld()` is a boolean now.
- 1: `WORKER_HOLD_CEILING_MS` 30 s (max(2 x the kind's frontend timeout, 30 s) is 30 s for every
  kind): a hold past it no longer counts for `workerHeld` / `workerBusy`; a question after that does
  not wait, and its check's timeout counts once the busy window has passed. Not covered: a load whose
  `invoke` never returns keeps `inFlight` (adv10's busy count) up, as before this leg; the snapshot
  is not "ready" then, so no turn starts.
- 4: a load or unload during the wait (`onWorkerModelChange`) re-reads the capabilities and runs the
  turn's gate again (check: `relevanceMay`; choice: `asksUseModel`; prose: `proseUsesModel`); a no
  ends the turn as a Stop ends it. In `choose`, `tier` became `let` (its declaration line) and is
  reassigned after the wait; adv15a's lines (the check's request) are textually unchanged.
- 5: the free event is re-checked one macrotask later; a job taken in that tick is waited for under
  the same deadline (never during a Take: the timer ends the wait when a Take gate is up).
- 6 (a note): not wrapped, so the old 2 s timeout behind them stays: the router's warm-up
  (`LlmWorker::warm`, the router is never checked) and a cancelled earlier Ask turn still finishing
  on the worker.
- 7: the layout scene also measures the desktop Ask panel at 1024 x 700 (the narrowest window the
  layout suite opens it in); the 360 px drawer stays as an upper bound.
- 8: tests for a Take after the waiting line (nothing while it runs, the held honest line after
  `releaseHeldAsk`), the gate-only test's after-side, the ceiling, the re-gate both ways, the re-check.
- Gates: tsc `coach-advw-tsc3` 0; vitest `coach-advw-vt3` 11 files, 252 tests passed (incl. the three
  i18n tests); build `coach-advw-build2` 0; layout `coach-advw-layout3` (ask-wait, ask, ask-help,
  ask-tools, smooth) 72 passed; the tallest line de, 57 px on the desktop panel, 65 px in the drawer.

## The second read (advw-review2.md: MERGE) and its LOWs (d6873a9b)
- 1: ceiling timers kept by id and cleared by the reset. 2: the check's re-read "no" after the wait
  ends as the same "no" before it (`advicePlan`); a Take still ends it as a Stop. 3: a load or unload
  already holding when the wait starts counts as a model change (`workerHeldByModelChange`). 5: the
  wedged-hold test (sent at the 30 s ceiling, its timeout counted, a second turns the check off).
  4 (a wedged load's `inFlight`) left as before this leg.
- Gates: tsc `coach-advw-tsc4` 0; vitest `coach-advw-vt4` 11 files, 255 tests passed; build
  `coach-advw-build3` 0. Layout not re-run (no stylesheet, markup or locale change since layout3).

## Open
- The owner's PC's own numbers (Vulkan on the RTX) are not measured here (RTX is off limits).
