# songs1: the Songs layout intermittents (session 13)

Branch `coach-songs1` from `coach` d95c98c0. Brief: `plans/tasks/coach/NEXT-LEGS-s13.md` (songs1).
All four causes are the TEST's; nothing under `src/` changed.

## Runs (DGX queue, `--workers=2`, `--lock coach-layout`; logs `~/scratch/jobq/<id>-<name>.log`)

| job | spec state | scenes | result |
|---|---|---|---|
| 2999 `coach-songs1-seek-before` | d95c98c0 | never walks back x3 zooms, keeps your place, lands x3 zooms; `--repeat-each 100` | 14 failed / 686 passed: keeps your place 13 of 100, lands at zoom 1 1 of 100, never walks back 0 of 300 |
| 3006 `coach-songs1-review-a` | review fix + "old check" log | takes the tab's own frame x3 heights, `--repeat-each 60` | 180 passed; the old read would have failed 3 of 180 (2.05 px) |
| 3007 `coach-songs1-seek-diag` | d95c98c0 checks + diagnostics | keeps your place, lands x3; `--repeat-each 100` | 6 failed / 394 passed (keeps your place 6 of 100), every failure with a resize render between the read and the click |
| 3044 `coach-songs1-seek-after` | the fix | as 2999 | 700 passed (23.5m): keeps your place 0 of 100, lands 0 of 300, never walks back 0 of 300 |
| 3045 `coach-songs1-tsc` | the fix | `tsc --noEmit` | green |
| 3066 `coach-songs1-songs-all` | f3026155 (reviewed head) | every `tests/layout/songs-*.spec.ts`, once | 176 passed |
| 3069 `coach-songs1-seek-final` | after the read's LOWs | the whole of `songs-seek.spec.ts`, `--repeat-each 34` | 442 passed |

The read (`/tmp/coach-orch/s13/songs1-review.md`): MERGE, four LOWs. Done: 1 (the playing and the
stopped scenes open through `openSongs` too), 2 (a named timeout), 4 (the diagnostic log capped).
Left: 3 (the review test no longer bounds the size of the entrance itself; a design choice).

## Scenes

1. **review "takes the tab's own frame"** (test). The verdict enters with `songs-review-in`
   (songs.css: 140 ms ease-out from `translateY(6px)`). In 3006 EVERY read taken at once after
   `openShot` was inside it (currentTime 67 to 133 ms; the transform 0.02 to 2.05 px, dTop = dBottom =
   the transform each time); at 67 ms the transform is 2.05 px, which is the failure. Fix: wait for the
   animation's `finished`, two frames, then measure; the 2 px allowance stands. `[songs1-review]`
   prints any read-at-once that the old check would have failed.
2. **seek "keeps your place in the music when the zoom changes"** (test). `openShot` builds at 1440
   wide and then widens to 2000; alphaTab's ResizeObserver + 10 ms throttle re-lays the score out
   (1126 -> 1686 px) and under load that lands after `openShot` returned. In all six failures of 3007
   the test read bar 60 (y=1630, the 1126 page), the re-layout ran (1366 to 1479 ms), then the click
   (e.g. 1531 ms) hit another bar of the new page (mark at y=1415 or 1637). The app kept THAT bar in
   view through the four zoom steps (final page 2034 with the mark at 2756; 2503 with it at 3221): the
   two "page sits at" values of the old failures. Fix: `engravedAtItsWidth` waits until
   `api.renderer.width === api.container.width` (alphaTab re-lays out exactly when these differ),
   then two frames; used after `openShot` (`openSongs`) and after each zoom press.
3. **seek "lands on the bar it was given at zoom 1"** (test, the same cause by inference: its one
   failure in 2999 had no diagnostics and 3007 saw none in 100). Zoom 1 is the default, so
   `setZoom` returned without waiting, and the bounds came off the page before the width re-layout
   (bar 5 at y=186 on the 1126 page is in row 1, y=18, on the 1686 one: the old message).
4. **seek "never walks back"**: 0 of 300 on d95c98c0; seek1's fix (session 10) holds. The brief's
   rate (2-4 of 78) is from before it. Not touched beyond `setZoom`'s added wait.

Diagnostics kept in the spec: `recordRenders` / `rendersSoFar` (alphaTab renders and resizes, pointer
events, the viewport's `scrollTo` calls and scroll positions), printed only on a failure.
