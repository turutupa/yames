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

## Review fixes (wave 3, after /tmp/coach-orch/s14/e2fg-review.md)
- MEDIUM 1: after a heard Take an unplugged device read "Listening" for good (the stream's error path
  only prints; the input stays on). MainWindow passes `inputPresent` (the open device is in
  `evaluation.devices`; the system default counts as present); the hook says "No signal" while it is
  gone, and a device that comes back starts over. LOW 3: the channel is in the key. Tests in
  `useInputQuiet.test.tsx` (unplug, replug, list refresh, channel).
- MEDIUM 2: the recap line no longer says "the last Take" (it was false when the step's last Take was
  not caught): "81%: measured on bars 1 to 4", 15 locales, read back. Test in `oneTake.test.ts`.
  No SessionView render harness exists, so no render test of `session-recap-bars`.
- LOW 4: `coach-hear-back.spec.ts` pins the played bar to the strip's cell again.
- Merged `coach` (e2fh, e2fi, tr30): clean. An extra-notes count measured on a stretch now gets the
  recap's one bars line ("0: measured on bars 1 to 4"), tested.

- Review 2 (`/tmp/coach-orch/s14/e2fg-review2.md`, MERGE AFTER MEDIUM 1): a device unplugged while
  SOUNDING kept a stale level (the dead stream's spectrum thread re-reads its last samples). Fixed: a gone
  device is quiet whatever the level, and nothing it reports counts as heard. Review 3: VERDICT: MERGE.

## Owed (follow-ups, not in this leg)
- Rust (needs the `reviewer` agent): the spectrum thread in `src-tauri/src/audio_input.rs` should send
  `rms: 0` when `write_pos` has not moved; until then a device pulled while sounding and plugged back in
  reads "Listening" over a dead stream (the front end cannot tell a stale level from a live one).
- A device opened as the system default (`openDevice` null) is never seen as gone: record the default's
  name when it is opened and check presence against it.
- `session.result.judgedExtras` is no longer read (e2fh), still in all 15 locales.

## Left
- The result screen's own kick "WHAT HELD IT BACK · MEASURED ON BARS 1 TO 4" over "LAST TIME 99 → 81%"
  (11) has the same shape; it is e2fd's ground (the result's numbers) and not in this brief.
