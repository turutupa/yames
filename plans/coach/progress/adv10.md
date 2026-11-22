# adv10: the advice set's switch-on conditions (session 12, 2026-11-22)

Branch `coach-adv` (worktree `/home/dgx-delgado/yames-coach-adv`), from 7ea2dafd. The work list is
`/tmp/coach-orch/s11/adv9c-review.md` (findings 1, 2, 3, 4, 7 and section D) and the owner's entry of
2026-11-22 11:05, item 1. `ADVICE_OFFERED` stays false (advon flips it), `ADVICE_CHECK` stays
`"when-model"` in the code (advon sets `"required"`); every measurement below is made as it will ship,
`required`. No change to the frozen choice prompt, its grammar, the registry, `src/ipc.ts` or anything
under `src-tauri/`. Logs: `/tmp/coach-adv10/`.

## Phase 1, per item

1. **The record does not read a busy worker as slow** (finding 1). Rust tells a queue wait from a run
   only in an answered outcome (`totalMs`); a `timedOut` says nothing (no IPC or Rust change here), so
   the frontend's own knowledge is used: `src/coach/workerActivity.ts` (`workerJob(kind, promise)`)
   marks what the frontend starts on the worker: a tip and a drill rephrase (`useToolCoach`), the
   post-session summary (`usePracticeHistory`), a segment report (`useSegmentCoach`), the wizard's
   report (`HearItWorkStep`), a load and an unload (`coachLoader`). Busy = one in flight, or one
   started or settled in the last 15 s (a frontend timeout does not stop the Rust job; a load is
   followed by its warm-up). In `relevance.ts`: only answered times feed the median; a timeout sent
   while busy neither counts nor breaks the run of timeouts; the record starts again at every load
   and unload (a swap, Off, a pick); "off" expires after 10 minutes (the next question re-probes).
   Ask's own prose and choice turns are not marked: a check is never sent while one of them is live.
2. **A contrast after the cue** (finding 2, the owner's "I press hard but it still buzzes"):
   `BUZZ_DESPITE` in `lookup.ts`: a buzz or rattle, a contrast (but / yet / and ... still ... buzz or
   rattle; does / did / will not help / stop / fix / change / matter / make a difference), a fretting
   cue before it and none after it (a chord or a shape after it is where it buzzes, not a cue): no
   entry, named place or not. "It does not matter how hard I press" joins "no matter how".
3. **Finding 3**: the pick / strum / dig-in-hard cue counts only when the place is a string, not a
   named part. **Finding 4**: "never" cancels only before on / when / with / in / for, or when its
   span holds the hands' own verb. **Finding 7**: `npm run check:dist-advice`; it reads
   `ADVICE_OFFERED` from `advice.ts` and with it true says so and passes (no second edit for advon).
4. **Which tiers may check**: `RELEVANCE_TIERS = ["standard", "full"]` in `relevance.ts`, read by
   `relevanceMay` (`tierMayCheck`); a tier taken out checks nothing, so under `required` it gets the
   honest line.
5. The development sets before and after: below.

## The read (`/tmp/coach-orch/s12/adv10-review.md`, MERGE AFTER 1) and the fixes

| finding | the fix | its test |
|---|---|---|
| 1 MEDIUM: any fretting word before the contrast refused ("i practice my chords every day but they still buzz") | `REMEDY_TRIED`: only a remedy tried before the contrast (press, squeeze, grip, push, harder, closer, behind the fret, moved my finger, right place) | the three questions the read named rank; the ten contrast refusals still refused |
| 2 LOW: "i never press hard enough so the g string buzzes" refused | "never" with the hands' verb keeps its span when it holds "enough" | ranks |
| 3 LOW: a part named beside a string ("my bridge rattles when i strum hard on the low e") ranked | the pick cue only when a string is named and no part is | moved to refused, with "the pickups rattle when i dig in hard on the low strings" |
| 4 LOW: a check in flight across a load counted against the new model | `relevanceRecordEpoch()`: an outcome under an older record is dropped; busy is read when the check is sent and when it lands | `relevance.test.ts` (a timeout and a slow answer across a load say nothing) and `askAdviceCheck.test.ts` (a swap mid-check: the new model's first timeout is one, the next question is checked) |
| E: a new unmarked caller would go unnoticed | `src/coach/workerActivity.test.ts`: every `coachGenerate` / `loadCoachModel` / `unloadCoachModel` call in `src/` (not tests, not `ipc*.ts`) sits inside `workerJob` | it |
| 5 (an owner decision): under `required` no advice for about 23 to 30 s after every Stop (the report and summary keep the worker busy; each question waits 2 s, then the honest line) | **not changed**: named for the owner. The options the read gives: accept it; say the honest line at once without sending while busy; a longer deadline for a busy check (changes what is sent) | - |

Notes kept: `check:dist-advice` does not build first and is not in `build` or CI (a stale `dist/` passes);
the 15 s window also excuses idle timeouts after a 3 s tip (it only ever keeps the check on).

After the fixes the development sets are still unchanged: `coach-adv10-items2`, 0 of 1,086 questions
moved (so every check below is the same request as before; the model rows stand).

## The development sets, the whole pipeline (the lookup, then the check), before (7ea2dafd) and after (f5c6725f)

`node scripts/advice-relevance-eval.mjs run --sets en,en-2,...,en-10` (GB10, CUDA, `YAMES_LLM_GPU_LAYERS=99`,
the binary adv9b and adv9c used, `/tmp/coach-advr/coach-eval-cuda`; deadline 2,000 ms). 8B ran over the
4B run's requests (the same lookup, `/tmp/coach-adv10/run-bin.sh`). Jobs `coach-adv10-before-4b`,
`-before-8b2`, `-after-4b`, `-after-8b`; outputs `/tmp/coach-adv10/{before,after}-{4b,8b}/`.

**The lookup changed nothing on the development sets**: 0 of 1,086 questions get another entry or a
refusal (`/tmp/coach-adv10/diff-items.mjs`), so before = after for both models, check for check:

| set | lookup: first / wrong / none of right | 4B: firsts lost · wrong stopped/kept · near through → left | 8B: the same |
|---|---|---|---|
| en (tune) | 74 / 8 / 1 of 83 | 3 · 3/5 · 0 of 42 | 0 · 2/6 · 0 |
| en-2 | 142 / 5 / 5 of 152 | 7 · 0/5 · 0 of 40 | 4 · 0/5 · 0 |
| en-3 | 66 / 4 / 6 of 76 | 2 · 0/4 · 0 of 40 | 2 · 0/4 · 0 |
| en-4 (near) | - | 2 of 60 → 1 left | 2 → 1 left |
| en-5 | 148 / 6 / 12 of 166 | 14 · 2/4 | 5 · 0/6 |
| en-6 (near) | - | 1 of 61 → 0 | 1 → 0 |
| en-7 | 138 / 14 / 14 of 166 | 9 · 9/5 | 4 · 10/4 |
| en-8 (near) | - | 12 of 80 → 2 left | 12 → 3 left |
| en-9 | 15 / 3 / 2 of 20 | 3 · 0/3 · 7 of 40 → 0 | 2 · 1/2 · 7 → 0 |
| en-10 | 15 / 3 / 2 of 20 | 2 · 2/1 · 4 of 40 → 0 | 2 · 0/3 · 4 → 0 |
| time | | median 40 / p90 41 / max 241 ms, 0 timeouts of 667 | 63 / 65 / 343 ms, 0 of 667 |

The development near misses still shown behind the check: "why do my barre chords sound out of pitch even
when pressed hard" → How to make a barre chord sound clean (en-4, both: misleading kind, intonation as a
habit); "notes get sharper the higher i play on the neck" → How to learn the note names on the neck and
"strings buzz when i play loud but not soft" → How to play louder and softer (en-8, both); "best way to
learn faster for exams" → How to learn a song (en-8, 8B only). Development sets, known since adv9b; not
refitted here (no lookup change may target them now: they are what the fresh set is not).

## Phase 1 gates (DGX queue)

- tsc: `coach-adv10-tsc1` exit 0.
- vitest, 20 files by name (`/tmp/coach-adv10/vt.sh`: the advice files, relevance, askAdviceCheck, askCards,
  AskPanel.advice, askAdvice(.phone), askAnswerers, askModelTurn, askProseTurn, HearItWorkStep,
  coachLoader, useToolCoach.chipSpeech, three useSession files, CoachModelSelector, ipc.coachGenerate):
  `coach-adv10-vt1` 743 passed, 9 skipped (the ADVICE_REPORT prints).
- Layout: `coach-adv10-layout1`, `ask-help.spec.ts` + `ask.spec.ts` + `ask-tools.spec.ts`: 52 passed.
- Build: `coach-adv10-build1` exit 0; `npm run check:dist-advice` 259 files, no hit; the same script
  against a stand-in `advice.ts` with the switch on (`--advice-ts`): "ships on purpose", exit 0.
- After the read's fixes: tsc `coach-adv10-tsc3` exit 0; vitest `coach-adv10-vt2` (the 20 files: 750
  passed, 9 skipped; the new `workerActivity.test.ts` failed to load on `import.meta.url`, fixed) and
  `coach-adv10-vt3` (`workerActivity.test.ts`, 1 passed); build and both states of `check:dist-advice`
  `coach-adv10-build2` exit 0. Layout not re-run: the fixes touch no screen.

## The freeze

The commit after this section's is the freeze: nothing in `lookup.ts`, `text/en.json` (the entries and
the headings), `relevance.ts`'s prompt, grammar or deadline changes after it. The fresh set `en-11` is
written by a helper started after it, then measured once.
