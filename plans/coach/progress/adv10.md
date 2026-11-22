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
