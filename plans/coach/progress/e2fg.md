# e2fg (session 14): three small items from the e2e run of 22:23 on coach 5cdfc246

Worktree `/home/dgx-delgado/yames-coach-e2fg`, branch `coach-e2fg`, from `coach` 507f580b. Pictures under
`/home/dgx-delgado/scratch/yames-e2e/reports-final/practice-day/`. For the NEXT build.

## 1. "No signal" right after a heard Take (11-sloppy-take-result.png, 12-move-on.png)
- Cause: edges' `useInputQuiet` turned the chip to "No signal" 10 s after the input last heard anything.
  The run was at load 36: 116 s between 10 (loop stopped) and 11 for a 48 s Take, so the result came
  about a minute after the last note; 12 came 3 s after 11. The window did what it said; the rule was wrong
  for the owner: a quiet, open, healthy input between Takes is not "No signal".
- Fix (display only): "No signal" only while the input has heard nothing since it was turned on (or
  reopened on another device) in this Session; once it heard a level or a graded Take that heard notes,
  silence reads "Listening". No timer, no state. The front end has no "device gone" signal: a device that
  goes either stops the input ("Input off") or is reopened elsewhere (starts over: "No signal").
- Test: `src/containers/session/hooks/useInputQuiet.test.tsx`. No string changed.

## 2. The recap's "Measured on bars 1 to 4" under "100 → 81%" (13-recap.png)
- Cause: `session.result.judgedBars` under the pair; the bars are the last Take's window, the "before"
  number is `previousValue`, stored with no window.
- Fix: the line names its number: "81%: the last Take, measured on bars 1 to 4"
  (`session.recap.judgedBars`, `recapBarsLine`). Nothing said of the earlier number (no window stored).
- Test: `src/session/oneTake.test.ts`.

## 3. "Hear your bar 9, then the demo of bar 1" (07-good-take-result.png)
- Fix: one way of counting, the sentence's: "Hear bar 1 of the tune, round 3: yours, then the demo";
  while playing "Yours: bar 1 of the tune, round 3 · Stop"; the demo half unchanged ("Demo: bar 1 of
  the tune · Stop"). Round 1: the short words as before. Round from the strip cell's own `round`.
  What plays is untouched (`played`/`pattern` as before; `round` is for the label only).
- Tests: `src/coach/hearBack.test.ts`; layout `coach-hear-back`, `smooth` regexes.

## Left
- The result screen's own kick "WHAT HELD IT BACK · MEASURED ON BARS 1 TO 4" over "LAST TIME 99 → 81%"
  (11) has the same shape; it is e2fd's ground (the result's numbers) and not in this brief.
