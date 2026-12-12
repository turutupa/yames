# w3-sizes (2026-12-11/12): readable sizes on the phone and on a 32-inch

Branch `w3-sizes`, from wave3@c102c7c8, wave3@b66aa488 (polish2) merged in cf9da799. Designer-first: mocks, panel rounds 1-2 (designer self-critique, guitarist, tech), all APPROVE; final panel APPROVE / APPROVE WITH NOTES, nothing blocking.
Evidence: /home/dgx-personal/projects/fw-shots/w3-sizes/ (BRIEF.md, mocks/ + DECISIONS.md + PANEL-*.md, after/, FINAL-PANEL.md).

## Commits and verdicts (all new work; FIXED = the user-review problem, with the test that fails without it)
- 7b474a6f60, 938a831a15 **I.3 Progress, FIXED.** "4 minutes in Takes" read as "you did nothing". The first tile is now the time in Sessions, with "{{time}} of it in Takes" under it; from 120 min it reads "2 h 9 min" with the label "In Sessions"; the weekly foot gives both. Data that already exists: per Session (`facts.session`, else the day), the span of its Takes (count-in included), gaps and lead-in up to 15 min, cap 3 h, never under the Takes' own length (`src/session/totals.ts` sessionSecondsFrom; formatting `src/session/sessionTime.ts`). Tests: totals.test.ts (sessionSecondsFrom), sessionTime.test.ts (119/120 min), ProgressView.test.tsx, companionFoot.test.ts, CompanionCard.test.tsx; each fails on the old code.
- c28b8dde5f, 983eb7fd7d **I.2 Jam, FIXED.** Desktop cells 44 px with names sized from the cell (plain font-size first for old WebKit); at >=1800x1000 the column is 1680 px (push variant when the sheet docks), 72 px cells, names up to 28 px, next-chord line 20 px. Tests: jam.timeline.test.ts; new spec tests/layout/jam-wide.spec.ts. Deliberate: the current bar keeps its full-cell fill (no 4 px underline).
- cb78b86d2a **I.1 Songs, FIXED.** The tab fits the stage by default (`fitScale`, pure; 1.00 at 1440 with the rail open, 1.95 at 2560); [−] [Fit] [+] step 10% from fit, the chip reads "Fit +3"/"Fit −1" off fit; the scale is applied in place (no API rebuild); stored as {notation, step}, old {zoom} migrated. Tests: stageView.test.ts, TabStage.render.test.tsx; new spec songs-fit.spec.ts (4/4 passed on the DGX before the queue stalled).
- beef712f5a, 390672b635 **H phone text, FIXED.** Beat counts >=14 (clear of the cursor column), bar labels 13 everywhere they are measured, paused label fitted, strum key 13, overview strip numbers 14 with a clear-space rule, zoom-view fret floors 16/14 (whole neck unchanged), FRET 13 (11 or hidden where the gutter is short), clock 14 and hidden during a Take at every phone width, late/early 14 in a strip >=150 px, tab-bar labels 13 (phone-learning.css), caps kickers 13, "From the Path" 14, Band 14. Tests: tabStripModel.test.ts, OverviewStrip.test.ts, framing.test.ts (each fails reverted); new specs phone-sizes.spec.ts (min sizes with a named allowlist), phone-tabbar-locales.spec.ts (15 locales, no cut label). Kept: clock max-width 76 (84 pushed Skip down in ru at 360); wizard lines at today's sizes (measured slack 28/32/39 px at 360x640 1.3x Ivory, below the 32 px gate).
- I.4 Settings rail beside the column and I.5 Today's page colour at 2560: done by polish2 (its S2, S1), now on wave3 and merged here; not duplicated.

## Gates
- tsc clean; vitest of every changed test file after the merge: 26 files, 510 tests passed.
- Layout specs: NOT run after the final edits. The DGX queue stalled behind #10068 (another account) and the wrap-up order said to commit without them. The relay must run on the RTX (with `--output=<own dir>` and a pinned `YAMES_LAYOUT_PORT`):
  phone-sizes, phone-tabbar-locales, phone-*, wizard-fit, session-polish, tabstrip, chords, w3-neck2, songs*, songs-fit, jam*, jam-wide, progress*, progress-time, session, scale, zoom.
- Shots: `YAMES_SHOT_DIR=<dir> npx playwright test tests/layout/w3-sizes-shots.spec.ts` (H phone pictures, none taken yet); `W3_SIZES_SHOTS=<dir>` for the Jam/Progress spec pictures.

## Shared files touched
src/styles/session.css (rules edited in place), src/styles/phone-learning.css, src/styles/jam.css (timeline/column rules only), src/containers/songs/SongsView.tsx (zoom controls only), src/locales/*/{session,companion,songs}.json, plans/coach/LOCALES-UNREAD.md. Not touched: shell.css, Settings, onboarding.

## Left for the owner / follow-ups
- Translations of the new strings are the designer's (tr and ja "of it in Takes" need a check).
- Cards: #193 recap "Played N min" on the same function + store the Session's end (attempt leg); #194 bigger Songs head chips at 2560; #195 tool time in Progress.
- Final panel notes: FRET hidden by a letter-count estimate is never re-measured; Jam's current bar lost the mock's outline (check it stands out from the stand); Jam's Bass lane "E" chip cut at 1440 (audit item 21, predates this leg).
