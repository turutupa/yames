# seek1: the one-frame "walk back" in songs-seek.spec.ts (session 10)

Branch `coach-seek1`, from `coach` at 44ef3332, with `coach-win2` (32662902)
merged in first for its diagnostics.

## The question

`a click while the song is playing › never walks back to where the song was`
failed 2 to 4 times in 78 with `the line was above the clicked bar on 1 of
~140 frames`. Is one drawn frame after the click really at the song's old
place, and if so, is it the app (a stale engine report drawn after the seek)
or the test (a frame sampled before the click had been drawn)?

## Answer: (b), the test

The app never drew the old place after drawing the new one. On every failing
frame, the tick the stage had written to alphaTab (`api.tickPosition`, the
app's own position) was already inside the clicked bar. Only alphaTab's
drawn `.at-cursor-beat` was still where the line had been before the click.
alphaTab draws a write two animation frames later (`beginInvoke` is a
`requestAnimationFrame`, twice: `playerPositionChanged` → `_cursorUpdateBeat`
→ `placeBarCursor`). The test opened its "settled" window 120 ms after
sampling began, assuming two frames fit inside it. They do not: the first
frame after a click mid-song lasts 210 to 460 ms on the DGX's Chromium, so the
frame before alphaTab's second callback falls past 120 ms.

### The samples (each line: frame index in the window, ms since the window opened, the written tick and its printed bar, the drawn y)

From `coach-seek1-r20a`, `coach-seek1-r20b` (whole spec, `--repeat-each 20`,
default workers) and `coach-seek1-w1` (`--repeat-each 10 --workers=1`); logs
`~/scratch/jobq/2584-*.log`, `2585-*.log`, `2586-*.log`, grep `seek1-sample`:

| zoom | seek target | clicked bar (y) | bad frame | written tick / bar | drawn y | first drawn there | frame times (ms) |
|---|---|---|---|---|---|---|---|
| 0.8 | 289440 | 71 (777) | #1 358 ms | 289531 / 71 | 16 | #2 367 ms | 7, 358, 367, 380 |
| 1.4 | 70560 | 18 (568) | #1 127 ms | 70645 / 18 | 22 | #2 135 ms | 2, 127, 135, 140 |
| 1 | 174240 | 45 (744) | #1 224 ms | 174331 / 45 | 18 | #2 233 ms | 6, 224, 233, 237 |
| 0.8 | 289440 | 71 (777) | #0 384 ms | 289523 / 71 | 16 | #1 411 ms | 384, 411, 418, 428 |
| 0.8 | 289440 | 71 (777) | #1 368 ms | 289526 / 71 | 16 | #2 384 ms | 6, 368, 384, 389 |
| 1 (w1) | 174240 | 45 (744) | #0 212 ms | 174325 / 45 | 18 | #1 221 ms | 212, 221, 229, 247 |
| 1 (w1) | 174240 | 45 (744) | #1 221 ms | 174330 / 45 | 18 | #2 229 ms | 5, 221, 229, 237 |
| 1 (w1) | 174240 | 45 (744) | #1 216 ms | 174327 / 45 | 18 | #2 223 ms | 4, 216, 223, 234 |
| 1 (w1) | 174240 | 45 (744) | #1 211 ms | 174329 / 45 | 18 | #2 219 ms | 4, 211, 219, 235 |
| 0.8 (w1) | 289440 | 71 (777) | #0 367 ms | 289525 / 71 | 16 | #1 381 ms | 367, 381, 395, 412 |

The two failures in `/tmp/coach-orch/s10/seek-win2r2.log` (win2's
diagnostics) read the same way: tick in bar 71 / 45, drawn at the old y, on
frame #0 at 461 ms and #1 at 249 ms, before any frame drawn at the new place.

In all twelve: the bad frame comes BEFORE the first frame drawn at the
clicked bar, never after it; the written tick is in the clicked bar from
frame #0; the line is drawn there on frame #1 or #2, which is alphaTab's
two-frame deferral counted from a write in the frame just before or at #0.
Five of the ten came with `--workers=1`, so load is not needed: the long
frame is the click's own (React's render of the seek, the seek, the
schedule push, and alphaTab's re-placement on a software-rendered page).

### Why (a) cannot happen here, read from the code

`songs/playhead.ts`: a click sets `pending`, and `pending` wins over every
report until one lands at or past the target (`reportAgrees` is one-sided).
A report from before the seek is behind the target and is ignored. The 1.5 s
backstop could hand a stale report back, but the first agreeing report comes
one click tick (625 ms at 96 BPM) after the seek, well inside it.

## The fix (test only; nothing in `src/` changed)

`tests/layout/songs-seek.spec.ts`, "never walks back":

- The window opens on what the app reports, in frames, not on a time:
  `tickIdx` is the first frame whose written tick is in the clicked bar
  (must be within the first 3 frames); `drawnIdx` is the first frame after it
  drawn at the clicked bar (must be at most 3 frames after `tickIdx`:
  alphaTab's two, plus one for the order of the callbacks within a frame).
  The three existing checks (never above, never left of it on its own row,
  never off screen) run from `drawnIdx`.
- New: from `tickIdx` on, the stage's own tick never maps to a bar before the
  clicked one. That is the direct check for (a), one level below what is
  drawn, and it covers the frames before `drawnIdx` too.
- A `[seek1-sample]` line prints whenever the OLD 120 ms window would have
  failed, with the indices, so a future run can still be read.

What it still catches: a stale report drawn after the seek moves the written
tick back above the clicked bar (the new tick check) and, two frames later,
the drawn line after it had been drawn at the clicked bar (the existing
check, from `drawnIdx`). A seek alphaTab never draws fails `drawnIdx`.
Slower drawing than alphaTab's two frames fails the frame-count check.

### And the stopped test ("moves once and not twice, stopped, at zoom 1")

It failed 3 times in r20a with the line never moving (`93,18` only). The
window was a fixed 1.2 s from when sampling began, and Playwright's press
can land later than that under load. `[seek1-stopped]` now prints when the
press reached the overlay (a capture `pointerdown` listener), and the window
runs on until 1 s after the press. In r20b one press landed 1472 ms into the
window (149 frames over 2480 ms) and the test passed; it would have failed
before.

## Other intermittents seen, not fixed

- `keeps your place in the music when the zoom changes`: once in r20a
  (`after zooming to 1.4 the page sits at 2503 and bar 60 runs y=1972–2123`),
  as in `seek-base.log`. Not looked into.
- `lands on the bar it was given at zoom 1`: once in r20b (`clicking printed
  bar 5 at zoom 1 put the playhead on the row at y=18, and that bar is at
  y=186`). Stopped; it reads the React-drawn playhead mark after the scroll
  settles, likely the same read-before-the-app-applied-it shape. Not looked into.

## Gates

- `coach-seek1-g20b` (`--repeat-each 20`, whole spec): 260 passed.
- `coach-seek1-g20a` (same): 259 passed, 1 failed, and the failure is
  `keeps your place in the music when the zoom changes` (page at 2503, bar 60
  at 1972–2123), the pre-existing one above. All 60 runs of the target
  passed in both.
- Across r20a, r20b, w1, g20a and g20b, the target ran 210 times (60 + 60 +
  30 + 60 + 60) and passed every time under the new check.
  The old 120 ms window would have failed 18 of them (`[seek1-sample]`), all
  with the bad frame before the first frame drawn at the clicked bar.
- `keeps your place`: failed 2 of 100 of its own runs (r20a, g20a). `lands on
  the bar it was given`: 1 (r20b). The stopped test: 0 since its window was
  fixed (3 in r20a before).
- tsc (`coach-seek1-tsc`): green. It covers `src/` only, which is unchanged;
  Playwright compiles the spec. No vitest file was touched. `smooth.spec.ts`
  was not run: nothing a Take draws with changed.
