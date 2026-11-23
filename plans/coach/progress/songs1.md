# songs1: the Songs layout intermittents (session 13)

Branch `coach-songs1` from `coach` d95c98c0. Brief: `plans/tasks/coach/NEXT-LEGS-s13.md` (songs1).

## Runs

- `coach-songs1-seek-before` (d95c98c0 specs, `--repeat-each 100 --workers=2`, -g "never walks back|keeps your place|lands on the bar"): pending
- `coach-songs1-review-before` (`--repeat-each 60`, -g "takes the tab's own frame"): pending

## Scenes

1. review "takes the tab's own frame": hypothesis = the read lands inside `songs-review-in`
   (140 ms ease-out from translateY(6px), songs.css 1610/1655). The spec now prints the running
   animation on the early read (`[songs1-review]`) and waits for its `finished` before measuring.
2. seek "lands on the bar it was given at zoom 1", "keeps your place": diagnostics added
   (`recordRenders`: alphaTab renders, resizes, pointer events, the app's `scrollTo` calls and scroll
   positions), printed as `[songs1-lands]` / `[songs1-zoom]` on a failure.
3. seek "never walks back": seek1's fix in place; see whether it still fails.
