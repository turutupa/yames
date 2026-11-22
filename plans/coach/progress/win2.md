# win2: the five Windows-only layout failures, and rtx-gate.ps1's self-checkout

Branch `coach-win2` (worktree `/home/dgx-delgado/yames-coach-win2`), from `coach` at 5a0a7300.
Source of the five failures: `job logs coach-s9-rtx-readlog2 -n 130` (the RTX layout log of e3b2e40b).

## The five

| Spec | Wrong was | Fix | What the check still catches |
|---|---|---|---|
| `theme-faces.spec.ts:110` firstrun-input-none in ivory, "Skip, I'll set this up later" 4.44 (fg #624706, bg #bbbab6) | **the app**: a real miss | Ivory's `--accent-ink-on-tint` #624706 -> #5e4405 (`src/themes.ts`), same hue (42.5 deg) a shade deeper: 4.69 against the #bbbab6 the RTX measured, more on the tint itself. The test is unchanged. | everything it did; no number moved |
| `session-contrast.spec.ts:68` coach-ungraded-ready in ivory, "Already the slowest tempo this Exercise has" 2.13 | **the test**: the line is `.sr-only` (the Slower button's aria-describedby), painted nowhere; its glyph boxes overflow its 1 px box and were measured over an accent fill (#725207) that happened to lie under them on Windows' fonts | `tests/layout/contrast.ts` skips text whose element or an ancestor clips its content to a box of 1 px or less (`overflow` not visible), or has `clip-path: inset(50%)` / `clip: rect(0 0 0 0)`: the visually-hidden pattern by what it does, no id or class list | every painted line, including a line partly clipped by a scroll box (only a <=1 px clip box or a zero-area clip is skipped) |
| `songs-seek.spec.ts:372` zoom 1 playing, "left of the clicked bar on 52 frames of its own row" | **the test**: "its own row" was `docY < bar.y + bar.h`; the song plays on to the next row within the 2.6 s window (on the DGX the line ran y=744..854), and where the bar's box reaches past the next row's top (Windows' fonts), the next row's start counted as "left of the bar". Diagnosis from the numbers, not yet confirmed on the RTX: the new message and the `[w36]` line print the row's span and the first offending frame | the row ends where the next row's bars begin (`nextRowY`, from alphaTab's bounds lookup) | a line on the clicked row left of the clicked bar on any frame; above the bar on any frame; off the screen on any frame |
| `stage.spec.ts:150` "frames during the ring" 2 > 3 | **the test**: it counted frames in 300 ms of wall clock; SwiftShader on the RTX drew two in that time of a ring that lasts about 2 s | waits on the state: pluck, then `settled` (the scheduler idle), and counts the frames of the whole ring | a pluck that draws 3 frames or fewer (does not animate), a ring that never stops (`settled` times out), a frame drawn after it stopped |
| `grading.spec.ts:190` Russian at 360, fit "small" where "stack" was expected | **the test**: Linux's faces need the stack, Windows' fit side by side in the small words; both are correct outcomes of `fitPair` | accepts `small` or `stack` (never the full size); stacked: one under the other; small: one row, one height, no overlap; for both: equal widths, >= 44 px tall, at most two lines each, nothing clipped, inside the window | Russian left at full size; a pair that overlaps, clips, wraps to three lines, leaves the window or the screen |

### songs-seek, round two (RTX at 1d14d097: still 80 frames left of the bar, first at x=762 y=744, 1300 ms)

The row fix was right for the DGX's numbers and not the RTX's failure. The cause is (a), the test's premise: the
`long` fixture has one repeat, printed bars 44 (`\ro`) to 47 (`\rc 2`), on the row the test clicks at zoom 1
(the DGX's row is bars 41..46 with bar 47 on the next row; on Windows' fonts the row reaches bar 47, x=1432, the last
on it). Clicked in the middle of bar 47 on its first pass, the song plays the rest of the bar (1.25 s at 96 BPM)
and then goes back to bar 44 (x=762 on that row) as the repeat says: first bad frame at 1300 ms, then the line walks
right from there for the rest of the window. Inferred from the fixture and the timing (the RTX has not printed the
bars yet); the next RTX run's `[w36-why]` line shows the row's bars and the ticks and confirms or refutes it.

Fix: the bar the test clicks is never one the music leaves backwards inside the window: not a repeat close, and not
the bar before one (the window is the rest of the clicked bar and the whole next). The checks are unchanged.
Diagnostics added to the failure message and to a `[w36-why]` line on every run: where the song was before the click
(played tick, printed bar with the repeat unrolled, x, y), the clicked bar's index of the total and its row (bars
with x), every song command sent after the click (`seek_song` tick, any `set_song_range`/`load_song` with range,
loops, startTick), and the first / last good / first three bad / last frames with tick, printed bar, x, y.

## rtx-gate.ps1

Line 43, the only place it resolved a sha through `cmd /c` with inner quotes: now
`"$(& git.exe rev-parse --verify --quiet "$Sha^{commit}" 2>$null)".Trim()`, as rtx-probe.ps1 does. The other
`cmd /c` calls carry no `^` and no sha argument in quotes (`git rev-parse HEAD`, `git status`, the checkout of an
already-resolved 40-hex sha, `Run`'s log path) and are unchanged.

## Gates

All on the DGX queue at 8a29789d (the code commit; its sha is in `/tmp/coach-orch/s10/win2-code`):

- `coach-win2-tsc-vitest`: `tsc --noEmit` PASS (tests/layout is outside tsc's `include`; Playwright transpiles it).
- `coach-win2-vitest-themes`: `src/themes.test.ts` + `src/stage3d/neckTheme.test.ts`, 93 passed (the tonal-label
  contrast test holds the new ink at rest and hovered).
- `coach-win2-layout5`: the five specs whole (theme-faces, session-contrast, songs-seek, stage, grading), 181 passed.
  The `[w36]` lines confirm the songs-seek diagnosis: at zoom 1 the bar's box ends at 848 and the next row starts at
  854, 6 px apart on Linux's fonts; the line ran 744..854, i.e. into the next row, in every zoom.
- `coach-win2-layout-contrast`: the other specs that read `contrast.ts` (swap, my-exercises, paths-prereq,
  today-focus, themes-polish-shots), 80 passed, 143 skipped (themes-polish-shots takes pictures only with
  `YAMES_SHOT_DIR`).
- RTX: not run by this leg (the orchestrator's, from the sha above).
