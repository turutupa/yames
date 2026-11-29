# fw-phonebar: Today's top bar and Start on a phone (2026-11-28)

Branch `fw-phonebar` (from `fixwave2`), worktree `~/projects/yames-fw-phonebar`.

## What the owner reported

Android screenshots of Today in Obsidian (`~/projects/fw-shots/phone-today/owner/`):
"Top bar should be better, maybe make it sticky? And the play button box shadow is also not great".
The bar scrolled away. There was a 110px empty band above "YOUR FIRST SESSION" (`.session-today`'s
desktop `padding-top: 12vh`). The bar was four filled pills. Start's halo was a box-shadow spread that
followed the button's rounded corners and stopped 10px under a button standing `10px + --safe-bottom`
off the bottom, so Step 2's text showed under it and in its corners.

## Commits

| Commit | What | Verdict |
|---|---|---|
| a0e845999b | Sticky bar, glyph controls, Start dock, no band, phone root takes the theme's page colour, Start's second line in the reading face, `tests/layout/phone-bar.spec.ts` | FIXED: all 13 spec tests fail with the fix reverted |
| 04c18615cb | Review panel's findings: the fill is a `::before` whose opacity follows the scroll (compositor-only); a black shade and a 12%-ink edge shared by both bars; while the click plays, the controls recede but the fill stays; the dock's edge shows only while the plan passes under it; Start is one line (nowrap + ellipsis); the off input reads "Input off" in words; "Open Tools" sits on one row | FIXED: the 6 new tests fail on a0e845999b |
| (third) | The chip spacing is scoped to the learning pages (it squeezed the metronome bar's name at 360: phone-header.spec); the dock's edge tokens carry fallbacks (tokens.test) | FIXED: caught by the gates |

Phone only (`.main-window.is-mobile`). The desktop's dock is `display: contents`. Desktop shots at
1280 (Today in three themes, Paths) are pixel-identical before and after.

Not touched: the audio callback, the engine, baselines, model switches, onboarding files.

## Evidence

- Before / after / side-by-side shots: `~/projects/fw-shots/phone-today/{before,after,compare}/`
  (360 and 412, obsidian/ember/ivory, top / 120 / 250 / end; Paths, Progress, Tools, Settings,
  a running Session, Metronome, Jam, Songs; desktop 1280). The tool is `~/projects/fw-shots/phone-today/tools/shoot.mjs`.
- Gates (jobq 4952): tsc OK; vitest 575 files passed; layout phone-header, phone-tabs, phone-learning,
  short-window, today-*, session*, smooth, phone-bar, songs-room: 629 passed, 92 skipped, 0 failed.
  No goldens needed updating.

## Review panel (opus, medium)

- Tech: approve with changes. Fixed: the playing fade, the wrap, the scope on tool bars, the compositor-only
  fade, the bleed past 980px, `--phone-bar-h`, the fallbacks. Left: the tour scrolls a target only when it
  is above 0, not when it is under the sticky bar (`Tour.tsx`, in onboarding, which another leg owns).
- Guitarist: better. Fixed: the crossed mic now says "Input off". Noted: no volume on the running Session screen
  (this is older than the change); the bar's contents differ between tabs.
- Designer: ship with tweaks. Fixed: the shade, the edge, the dock's edge only while needed, the dock's padding,
  the gutter, the gaps, Open Tools. Left as an idea: a small page title that fades into the bar's empty left
  half once the big title scrolls under it.

## Left for the owner

- Check on the phone: scroll Today, Paths and Tools, and play the click from Today.
