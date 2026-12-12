# w3-neck: the Take's neck views (wave 3, 2026-12-09)

Branch `w3-neck`, off `wave3` at 202c2fde. Merges cleanly into `wave3` as it
stands now (2142ee00, after w3-small): `git merge-tree` reports no conflict.

The owner, on Windows with a 32-inch 2560x1440 monitor: "the realistic neck I
didn't really like at all. It was not very readable. The other 2 views were
better." The designer and the guitarist reviewer decided: the flat neck by
default, the 3D neck as an opt-in, the Runway as the default view.

Pictures and numbers: `~/projects/fw-shots/w3-neck/` (`before/`, `after/`,
`measure.py` from the baseline step; `numbers2.py` measures the fret numbers
off the pictures, `table.py` makes the table below).

## Commits

| commit | what | verdict |
|---|---|---|
| 68c2e89e | test: the readability study's 10 `w3-*` scenes and `w3-neck-shots.spec.ts` (pictures, skipped unless `W3_NECK_SHOTS_DIR`) | KEPT (the baseline's tooling) |
| ddd59ce9 | A. Runway is the desktop default for a player who never chose; a theory Take shows the Neck, Runway greyed out with "This Exercise has no Runway", V skips it; the stored choice is kept | FIXED (default was the Neck; a theory Take said "Runway" over a straight-on neck whose digits changed meaning) |
| b088406d | B. the flat neck by default everywhere; "Realistic neck" Off/On in Settings; no three.js fetched for a flat player; harness opt-in for the 3D specs | FIXED |
| ea2e1dc1 | C. the 3D neck: halos at most 1.15 of a marker, no string recolouring, thicker and stronger quiet outlines, fret numbers under the board at the flat neck's size, every fret | FIXED |
| 859f03ec | D. flat neck fret numbers grow at 2560, strings named; Runway missed number on its tint, quiet string names full size | FIXED |
| 2458436c | test: the stage scenes take the opt-in; theory Takes in runway/short-window specs are the Neck view; `today-returning` pins the Neck | FIXED (specs followed the change, none weakened) |
| ec2a3296 | D. Runway's missed number on paper (12% tint on light themes); its layout check reads a real miss off the screen | FIXED (the first check measured a green note: React put the state back) |
| b0dc0fea | C. two-digit fret numbers as tall as one-digit ones | FIXED (18 px "12" beside 22 px "9" at 1280) |
| 193c5470 | C/D. numbers sized by the face's own figure height (Ivory's serif); flat 0.43 of the spacing past 30 px | FIXED (Ivory 20 / 37-39 px) |
| 76397633 | C. a pluck flashes the marker's own halo, not a glow at the fret beside a stepped-aside marker; string names 5:1 on the page | FIXED (seen in the chord shot; Ivory names 4.47) |
| 64f1b137 | D. a clear gap between the names and the open strings' tokens | FIXED (4 px at 1280) |

## A. The default view

- `DEFAULT_PRACTICE_VIEW` = "runway" on a desktop, "tab" on a phone. An absent
  or unknown `practiceView` is "never chose"; neck/runway/tab stored is kept.
- Nothing writes the key but a choice: `setPracticeView` (the switch, V,
  Settings, the coach's `set_setting`). The read had no `.catch`; a failing
  read now keeps the in-memory default and writes nothing. Tested.
- Flash: the stored view is read when the learning side opens (Today), long
  before a Session screen shows, so a Neck chooser sees no Runway first in
  practice. A Session opened straight from a cold start before the store
  answers would show the Runway for that moment; not changed (it would need a
  "not known yet" state in `useSessionRun`, a shared file).
- The one-time "Switch views any time" hint (`ViewHint`) is not rendered
  anywhere today; nothing to change.
- Frozen and left alone: `src/coach/ask/choicePrompt.ts`, coach eval/train
  (`evalWorld.ts` keeps `practiceView: "neck"` as its world default).
- Theory: `takeHasRunway`/`shownPracticeView` (runwayModel.ts). SessionView
  routes a theory Take with the Runway chosen to the ordinary Neck screen;
  the switch lights Neck, Runway is `aria-disabled` (not `disabled`, so its
  tooltip shows), Tab stays selectable. `RunwayTake`'s theory branches are now
  unreachable; left in place.

## B. The 3D neck is an opt-in

- `stage.neck3d`: absent/unknown/"off" = flat; "auto" (only ever written by
  switching the old row off and on again) and "on" (written from now on) =
  3D. `readNeck3d` is the one reader; `wantsFlat` = not "on", or forceFlat.
- `prefsKnown`: until the store answers the stage does not decide; the
  engine's chunk is fetched only once a player is known to want 3D. A 3D
  player whose prefs are already known loads chunk and prefs together as
  before. The prefs are read when the stage controller is created, so the
  prewarm on Today knows. Layout check: no request for `stage3d/engine` or
  three on Today (prewarm) or in a Take for a player who never asked.
- Slow-machine guard, Direct3D retry, Try 3D again: unchanged; none can turn
  3D on for someone who did not ask (prefs.test). Settings offers the retry
  only to a player who opted in.
- Take rate: a 3D player's engine gives its tier as before. A flat player has
  no engine; the stage now gives the tier the GPU's name would get
  (`pickTier` on `webglRenderer()`), so a software renderer still holds the
  runway and the tab to 30. takeRate.ts not touched.
- Today/Paths/Progress carry no `data-neck3d` now (what slow machines always
  had): their own backdrop. Looked at in Ember and Ivory: fine.
- Harness: absent = the true default. `optInNeck3d(page)` (fits.ts, an init
  script) or `?neck3d=on` or a scene's `neck3d` opts in. Specs about the 3D
  engine opt in: stage, neck, neck-after, smooth, smooth-measure, gpu-probe,
  chords. `?nogl=1` unchanged. Take scenes written while the Neck was the
  default pin it for a desktop (`deskView: "neck"`, 15 scenes and
  `today-returning`).

## C. The 3D neck during a Take

Done: halos, no string recolouring, quiet outlines, fret numbers (place,
size, every fret, two digits, the face's figure height), a flash on the
marker itself. Sizing work happens per view change, never per frame;
nothing new per frame, no postprocessing; draw-on-demand and the scheduler
tests unchanged.

Skipped (risk to the framing and rig tests and to other pages' views):
4, framing only the frets in use (the fast passage frames frets 4 to 18 for
notes on 8 to 12, so its markers are small at 1280); 5, squaring the camera
(the slight tilt also makes the numbers' gap vary from about 7 to 15 px
across the width at 2560). Both are the next things to do for the 3D neck
if the owner wants it better still.

## D. The default pictures

- Flat neck numbers: 0.62 of the string spacing up to 30 px (a laptop's, unchanged), then 0.43 of it.
- Flat neck string names: e B G D A E in a gutter left of the board, the size of the unmarked numbers, `stringName` (ink toward 5:1 on the page).
- Runway: missed number in the ink on `--l-miss-fill` (12% on light themes) in its red ring; quiet string names full size in `--l-faint`.

## Before / after (fw-shots/w3-neck/before vs after; min over the shots of each theme)

| target | theme | before | after | goal |
|---|---|---|---|---|
| 3D NOW fill vs around | ember | 1.32 | 5.53 | 4.5 |
| 3D NOW fill vs around | obsidian | 1.36 | 5.99 | 4.5 |
| 3D NOW fill vs around | ivory | 2.96 | 5.40 | 3.5 |
| 3D resting outline vs around | ember / obsidian / ivory | 1.64 / 1.71 / 2.04 | 3.23 / 3.27 / 3.44 | 3 |
| 3D missed marker vs around | ember / obsidian / ivory | 1.98 / 1.95 / 3.79 | 4.57 / 4.32 / 5.17 | 3 |
| 3D strings recoloured green, chord shot | ember, obsidian, ivory x 1280, 2560 | 6, 6, 6, 5, 0, 4 | 0 in all six | 0 |
| 3D fret numbers' gap under the board, px | 1280 / 2560 | about 35 / 90 | 2-9 / 7-15 (typ. 5 / 11) | <= 12 at 2560 |
| 3D marked fret number digits, px | 1280 / 2560 | 12-16 / 26-42 | 21-23 / 38-42 | >= 21 / grow |
| 3D unmarked digits, px (Ember, Obsidian) | 1280 / 2560 | 8-10 / about 28 | 14-15 / 27-29 | >= 14 |
| 3D fret numbers in the fast passage | | 12 then 15 | every fret, 4 to 18 | no gaps |
| flat marked fret number digits, px | 1280 / 2560 | 20-22 / 21-22 | 19-22 (unchanged) / 40-46 | 40 at 2560 |
| flat string names | | none | e B G D A E, >= 4.5:1 (neck-default.spec, 3 themes) | 4.5 |
| Runway missed number vs its fill, just behind the line (scalerun) | ember / obsidian / ivory | 3.65 / 3.54 / 3.65 | 8.04 / 6.98 / 6.17 | 4.5 |
| same, deep in the past shade (fast) | ember / obsidian / ivory | 2.58 / 2.51 / 2.63 | 5.46 / 4.74 / 3.61 | 4.5 |
| Runway quiet string names | | 12 px at 45% | the used names' size, >= 3:1 (spec) | same size, 3:1 |

Ivory's figures are old-style in its number face, so its unmarked digits
measure 10-15 px depending on the figure. The Runway's missed number on
Ivory far into the past (3.6:1) is held down by the past's shade itself (a
light overlay up to 55% over everything left of the line): no pair of
colours reaches 4.5 under it on paper. Changing the shade is a Runway
design decision, not made here.

## Evidence that each fix's test fails without it

- A: default back to "neck": 5 tests fail (view test 3, runwayModel 1); the
  switch without `aria-disabled`/guard: its test fails.
- B: `readNeck3d` reading absent as 3D: 3 prefs tests fail; `prefsKnown`
  ignored: the opted-in prewarm test fails (no chunk loaded).
- C: wave3's guitar.ts under guitar.markers.test: 3 of 4 fail (halo extent,
  string recolour, numbers' anchor/every fret); the marker-flash fix: its
  test fails with the early `return` removed.
- D: names off: the names test fails; quiet names CSS back: fails (12 vs 22
  px); missed-note CSS back: fails at 1.9 / 2.2 / 3.5:1.
- Not covered by a test that can fail: `fretNumberInk` (the face's measured
  figure height; happy-dom has no 2D canvas) and the flat player's GPU-name
  tier. Evidence for the first is the pixel measure above.

## Gates (job queue, low priority; the DGX at load 70-110 throughout)

- `npx tsc --noEmit`: clean (direct, nice).
- vitest, full: `yames-w3-neck-vitest2` 578 files, 54863 passed. After the
  last C/D commits: `yames-w3-neck-vitest3` 5 failures, all waitFor/timing
  under load (useSessionRun hearHold/input/loop/preview first-load waits,
  choicePrompt's 500 ms bound); the same 5 files re-run: 56/56 pass. The
  stage, settings, highway, view and parity files on the final commit: 650
  passed.
- Layout, `yames-w3-neck-final2`: 630 passed, 3 failed, 5 skipped (stage,
  neck, neck-after, runway, runway-align-shots, session, session-contrast,
  session-polish, settings, phone-bar, phone-header, phone-learning,
  phone-tabs, phone-transport, short-window, chords, gpu-probe, neck-default,
  listen, tour). The 3: Ivory's string names at 4.47 (fixed in 76397633),
  `session-between` in ja (the harness timed out waiting for the Take) and
  the tour's phone result button (90 s timeout); re-run: 6/6 pass.
- smooth.spec, `--workers=1`: 17 of 18; the runway's long task (84 ms) did
  not hold: the same test three times on wave3 and on this branch, queued
  side by side (`yames-w3-neck-smooth-runway-base`, `-mine`): 6/6 both.
- After the last commit (`yames-w3-neck-after3`): neck-default and stage, 31 passed.
- Pictures: `yames-w3-neck-final2` (78, one flaky retry), re-shot after the
  flash and name fixes (`-after2`, `-after3`).

## Seen, for other legs

- Tab does not grow at 2560 (27.9 px numbers at 2560 against 27.1 at 1280): sizing leg.
- Chord changes: markers of the next chord overlap and the "next" tag sits on
  the open strings' tokens (chord shots, both necks): Take content.
- The flat neck's own NOW glow (3.5 marker radii) is unchanged; it reads (flat NOW 3.8-10:1) but is the same kind of halo C removed from the 3D neck.
- The Runway's past shade caps contrast on paper (above).
- Phone: the flat default applies to phones too (as the brief says); the phone keeps the Tab as its default view.

## Designer first (the owner's rule of 2026-12-09): the code brought to the mocks

The owner: "we always get much better results in UX UI if we always have everything run first by a UI UX
designer and generate the mocks ... and then we implement." The code above stays; it was changed to match
the panel-approved mocks.

- **Mocks:** `~/projects/fw-shots/w3-neck/mocks/` (36 PNGs, `ANNOTATIONS.md`: sizes as fractions of the
  string spacing and the chip, tokens, contrast, diff list 1 to 27, panel rounds 1 and 2; sources in
  `mocks/src`, measurements in `mocks/metrics`). Round 2's one change (NOW's approach ring solid, never
  dashed) is built.
- **Built:** `~/projects/fw-shots/w3-neck/built/` (tests/layout/w3-neck-built.spec.ts, the mocks' names,
  1440x900, 2560x1440, 412x915, Ember and Ivory, Obsidian at 1440 as an extra).
- **Side by side:** `~/projects/fw-shots/w3-neck/compare/` (`compare.py`), and `compare/DIFFS.md`: every
  sheet, what remains and why it is accepted.

### Diff list, as built

| item | built | where |
|---|---|---|
| 1 NEXT only where it changes; "→n" | yes | `nowNextNeck` (+ the next chord's fingers), `NeckNote.badge` (in useNeck's notes key), FallbackNeck tab, 3D tab texture |
| 2 marker diameters | yes, both necks | `MARKER_D`, `markerExtent` |
| 3 13 px digit floor, disc grows | yes, both necks, open tokens | `markerPx`; 3D `setMinDisc` per view; neck.spec reads `project`'s drawn `d` |
| 4 NOW halo 1.75, dark only; paper hairline | yes | `noteLook`, FallbackNeck, 3D halo texture |
| 5, 6, 17 played tint, early/late dashed, miss solid + cross | yes | `noteLook`, both necks |
| 7 Ivory NOW = the accent | yes | the flash no longer brightens |
| 8 the key's markers | yes (desktop); the phone keeps its fingers key | `LegendMarker`, `--legend-fs` |
| 9 3D straight on, the flat neck's looks | yes; also frets filling the slot (item 4 of the first brief, now possible), parallel strings | engine/guitar |
| 10 missed strum, whole column, one cross | yes | session.css, `data-top` |
| 11 pick marks 0.46/0.38 c | yes | session.css |
| 12 Runway names and gutter | yes | session.css |
| 13 (26) the chord tag | yes, "next: C" from `exercise.chords` (the running Take carries them) | NeckInstruction |
| 14 muted strings | yes, neck only | `mutesFor`, FallbackNeck, 3D texture |
| 15 solid approach ring, 0.57 to 0.43 sp, single notes | yes | NeckInstruction, session.css |
| 16 the fret ruler | yes, both necks ("FRET" on the flat neck only) | FallbackNeck, 3D numbers |
| 18 NOW chips filled | yes, an attribute swap per onset | Runway `place` |
| 19 chord names on the Runway | yes | `runwayModel` (`onset.chord`), Runway Strip |
| 20 lanes and chip | yes | `laneBands`, `runwayChip` |
| 21 hit line on a static band | yes (behind the chips) | session.css |
| 22 past shade .38 to .06 | yes | session.css |
| 23 lane hues | yes | session.css |
| 24 the switch | yes (strike, reason line out of flow, locked ink, focus ring) | PracticeViewSwitch, session.css |
| 25 Runway legend type | yes | session.css |
| 27 single-note picks only where written | yes | `runwayModel` (`onset.pick`) |

Deferred as the brief says: the phone legend with all states, moving the Runway legend, lane hues as tokens,
the switch's size, any tilt (the 3D neck is straight on), per-string strum results, more than two results.

Deliberate differences (recorded in DIFFS.md): the 3D neck has no string names, "FRET" or gutter, and no
board shading; the neck's foot keeps the built strum key; the harness's moments (verdicts) are its own.

### Tech conditions

1. One strum: `isStrum` (tabStripModel, three strings or more) for the Tab's marks, the muted strings, the
   tag and the ring. 2. "next found room" moved to the chord scene (neck.spec); single-note scenes assert
   no tag. 3. The 13 px floor: digit = max(13, 0.64 / 0.60 of the disc), the disc grows; neck.spec reads
   `markerExtent`/`digitShare`/`MIN_DIGIT_PX` from neckTheme and the drawn `d`; a flat-neck gate (laptop,
   short window, phone). 4. `tens` = heard but early/late (dashed, not red, no cross); `clash` = missed;
   a missed strum is the column; chord names from `exercise.chords`; "next: <chord>" with a 5.6 em
   minimum, plain "next" without names, none on single notes; `NeckNote.badge` in the notes key.
   5. One `noteLook`/`MARKER_D` for both necks; the 3D dashed ring and cross are textures made once per
   look and palette; the played digit is 4.6:1 in every theme (vitest over all 13). 6. Nothing per
   frame: the Runway's NOW fill is an attribute swap per onset, the chip and lanes on a resize, the 3D
   sizes and stretch per view; smooth.spec 18/18, scheduler and warm-up tests green, takeRate.ts untouched.

### Measurements on the new pictures (fw-shots/w3-neck/after-mocks, `measure2.py` = measure.py with the new marker extents)

| target | before | after (mocks) | note |
|---|---|---|---|
| 3D NOW fill vs around, Ember / Obsidian / Ivory | 1.32 / 1.36 / 2.96 | 3.26 / 3.42 / 5.45 | the mocks' static halo (1.75 radii, α .30) is what is around NOW on dark themes; NOW vs the board is 6.2:1 (Ember). The earlier 5.5:1 was with a 1.15 halo the mocks replaced |
| 3D resting outline vs around | 1.64 / 1.71 / 2.04 | 3.05 / 3.05 / 2.99 | the ring is derived on the faint disc, as mocked |
| 3D missed marker vs around | 1.98 / 1.95 / 3.79 | 4.67 / 4.46 / 5.22 | |
| 3D strings recoloured green (chord shots) | 6, 6, 6, 5, 0, 4 | 0 everywhere | |
| 3D fret numbers' gap under the board | ~35 / ~90 px | 8-12 / 26 px (1280 / 2560) | the mocks' 0.16 spacings (22 px at 2560): the 12 px goal of the first brief gave way to the mock |
| 3D marked digits, 1280 / 2560 | 12-16 / 26-42 | 14-17 / 39-45 | the mocks' 0.46 sp (15 px at least): smaller at 1280 than the first round's 22 |
| flat marked digits, 1280 / 2560 | 20-22 / 21-22 | 0.46 sp / 43-46 | |
| Runway missed digit vs its fill (deep in the past) | 2.6 | 3.3 / 3.4 / 3.7 | solid red with the ink a red carries, under the lighter past shade; at the hit line (neck-default.spec) ≥ 4.5 in all three themes |

## After wave3 merged in (da39cf96): the scale leg's 720 px neck slot

The scale leg holds `.session-body > .practice-neck` to 720 px from 1800x1000 up. Measured on the merged
code with the mocks' marker scale, session-playing, flat and 3D (fw-shots/w3-neck/cap/):

| window | slot | string spacing | NOW | NEXT | resting / played | resting digit (font / cap) |
|---|---|---|---|---|---|---|
| 1920x1080 | 720, not held (as before the merge) | 90.7 | 74 px | 63 (3D 67) | 60-62 | 39 / ~28 px = 7.7 mm at 0.277 mm/px |
| 2560x1440 | 720, held | 90.7 | 74 (3D 73) | 63 (67) | 60-62 | the same, 7.7 mm |
| 3840x2160 | 720, held | 90.7 | 74 (73) | 63 (66) | 61 | the same px, 5.1 mm at 0.18 mm/px |
| mocks at 2560 (no cap) | ~990 | 139 | 120 | 108 | 100 | 64 px |

**Decision: the cap stays 720 px, unchanged.** The held slot keeps every dot between the guitarist's bounds
(46 px too small, 110-143 too big) and every digit's cap over 4 mm; 1920x1080 is untouched. The mocks'
uncapped 2560 board (120 / 100 px) is what the scale leg's guitarist found too big. Recorded in
fw-shots/w3-neck/compare/DIFFS.md as a deliberate difference: at 2560 the board is ~570 px tall against
the mocks' ~880. Checked held: ruler, FRET, string names, key and chord tag stay attached; the 3D
slot-filling zoom frames frets 4-9 inside the held slot, as flat.

Re-captured on the merged head: built 43 passed, shots 78 passed; compare sheets rebuilt, every 2560 sheet
and a sample of the rest looked at. Measurements unchanged except 3D fret numbers at 2560 (the held board):
gap 16-17 px, marked digits 28-29 px, unmarked 20-21 px. Contrast rows as above (NOW vs around
3.26 / 3.37 / 5.45, outline 3.05 / 3.05 / 2.99, missed 4.67 / 4.46 / 5.22).

What the merge broke in our area, fixed in tests only: scale.spec's three neck tests read the 3D camera,
so they now opt in (`optInNeck3d`, the flat neck being the default) and read the engine's drawn diameter
`d`; neck-default.spec's "ruler grows at 2560" check now expects the held board (cap ≥ 4 mm at 0.277 mm/px)
instead of 40 px.

Gates on the merged head (job queue, low priority): `yames-w3-neck-final5` (da39cf96): tsc 0; vitest 599 files
passed / 1 skipped, 55029 tests passed / 20 skipped; built 43 passed; shots 78 passed; layout list (incl.
scale, zoom, settings-switch-contrast) 691 passed / 5 skipped / 4 failed (the four tests above); smooth.spec
one worker 18 passed. `yames-w3-neck-final6` (10e0257a): scale.spec + neck-default.spec 40 passed.

## Final panel (designer, guitarist, tech), 2026-12-10

Verdicts: all three APPROVE WITH FIXES, no blockers. What was done, item by item:

| item | outcome | test (fails without the fix) |
|---|---|---|
| T1 lit segment overwrote a stored Runway | fixed: a press on the shown view sends nothing. V cycles on purpose (a choice, not a leak); Settings' row shows the stored view, not the shown one | PracticeViewSwitch.test "pressing the lit Neck keeps the player's stored Runway" (fails reverted) |
| T2 next tag drawn with no clear spot | fixed: hidden when no spot is clear, as wave3. Measured over 40 s of the chord Take, flat and 3D, 1024x700 / 1280x720 / 1400x900 / 2560x1440: 15-19 changes, tag found room at every one (3D at 2560: 5 of 5, fewer states drawn under load), never drawn without room, before or after the fix: the hide is a guard no current size reaches. neck.spec chord scene back to 14 samples (`toBe`), and now "next at every chord change" (`shown === changes`, at least 3) instead of "> 0 of 4" | no size reaches the no-room case, so no layout test can fail without it (probe: fw-shots/w3-neck/zz-t2-probe.spec.ts, t2-*.jsonl) |
| T3 smooth lost the default pictures | fixed: two entries without the opt-in, "[default]": the Runway Take, and the Neck view's flat neck (0 long tasks, 37 commits) | new gate |
| T4 strum definition | fixed: `isStrum` in barShapes and in the Runway's names and pick marks. (A direction written on a chord makes it a strum mark, so the pick-on-chord case cannot be reached; the chord off the grid with nothing written now gets its name) | chordNeck.test, runwayModel.test (fail reverted) |
| T5 chord name parity | fixed: `chordOfOnset` is the one reading; the Neck's tag uses it | runwayModel.test (one-bar Exercise) |
| T6 `--l-on-clash` | done beside `--l-on-tens` in the three blocks (Ember #240b11 = the old mix, light #fff) | refactor; contrast gates unchanged |
| T7 prewarm test | the answer goes through `setNeck3d`, the test counts the subscription's calls; a second test turns 3D on mid-screen through it | fails with the old reset (checked) |
| T8 a pair that really touches | `steppedAside` takes the 13 px floor's disc (`minDisc`): at the rule sizes two NOWs keep 0.14 sp, so only a slot that grows the discs past one spacing (about 150 px tall) touches; that case steps aside | guitar.test (minDisc = SP) |
| T9 innerWidth in render | read with the lane's size in the resize handler | nit, no behaviour change |
| D1 locked switch | fixed: dashed edge, no track, lit view in the ink on a 10% wash with a 1 px ring. The segmented control's `.session-page` rules out-ranked ours; the polish leg's "switch contrast" is Settings' Off switch, not this one, so nothing to reconcile | neck-default "the locked view switch" (fails reverted) |
| D2 stray half pick mark | no change: the mark is clipped by the lane with its chip (crop: half "⊓" over the half chip at the lane's edge, not on the names gutter) | - |
| D3 past shade over chips | fixed: the shade is under the chips. Played deep in the past 9.57 / 7.82 / 7.00 (Ember / Obsidian / Ivory; panel saw 4.0), missed deep 5.89 / 6.17 / 6.80 (was 3.3-3.7), missed at the line the same | neck-default contrast test, now also deep (fails reverted) |
| D4 phone chord name | fixed: right of the mark where the gap holds it, else centred above the mark, else none (`chordNamePlace`). A name clipped at the lane's left edge as its column scrolls out is clipped like the chips; holding it back would be per-frame work | runwayModel.test + neck-default phone test (fails reverted) |
| D5 fragments / seams | the "• ⌒" was the tempo's digits under the clip: the parts shot now clips 10 px below a locked switch. The 3D string seams are the plucked strings' vibration (a sub-pixel bend while a string rings, D and A were just played), not geometry: recorded | - |
| G1 string letters and FRET on the 3D neck | **not done**, see below | - |
| G2 first strum an unlit outline | the harness: the mock said each note's verdict on its own beat, so the Take's first note went out on the first beat after the count-in and was never lit. The engine says a note after its window and holds the first ones until the lag is known (score.rs LIVE_HOLD), so a player sees it lit. The mock now says a note once the cursor is past it; the sheet's first Em is green | probe g2.json: onset 0 tone (was unlit) |
| G3 NEXT at the nut read as "open now" | fixed: NEXT on an open string is a hairline ring (0.06 of its disc, 1.5 px min) with a 600 digit on the board; 13 px floor kept. Crops: fw-shots/w3-neck/compare/g3-next-open-before-after.png | neckTheme.test |

G1, why not in this pass: the 3D board runs the slot's whole width (the zoom fills it, `setStretch`), so the
letters have nowhere to go but on the board's first fret space. That space holds the open-string tokens and,
framed one fret either side, NEXT and the shape's rest markers: letters there collide with them. A gutter means
insetting the 3D slot, which is a second framing (camera, `project`, the overlay's tags and ring, scale.spec's
measured dots all move). What it would take: a `gutter` in `framing.ts` (frame the frets into slot width minus
max(0.66 sp, 22 px), the canvas unchanged), the letters and "FRET" as an HTML layer placed from `project()` on
`setView`/resize only (no per-frame cost), and the specs re-measured. About a day with its gates.

Ideas recorded for cards (not done, as the panel said): the current chord's name on the neck; an × in muted
Runway lanes; collapsing repeated strums; the inlay fret numbers' weight; Obsidian's slashed zero.

Reverted checks (queue): `yames-w3-neck-final7` with the D1/D3 stylesheet and the D4 Runway placement taken
out: 4 failed (the locked switch in Ember and Ivory; the deep-past contrast in Ember 3.98 missed and Obsidian
4.38 missed, Ivory 4.66 played at the edge). `yames-w3-neck-final8b` with Runway.tsx before D4: the phone test
fails ("336,379 over 355,377": the name on the next mark).

Gates on the final head: `yames-w3-neck-final7` (7e32807a): tsc 0; vitest 599 files passed / 1 skipped,
55036 tests passed / 20 skipped; built 43 passed; shots 78 passed; layout list (incl. scale, zoom,
settings-switch-contrast) 698 passed / 5 skipped / 0 failed; smooth.spec one worker 20 passed (18 + the two
"[default]"). `yames-w3-neck-final8b` (a9d7ac24, the 4 px tweak): tsc 0; neck-default, runway,
runway-align-shots, short-window 128 passed / 2 skipped; the runway built shots 12 passed; sheets rebuilt.

## Merged head (2026-12-10)

wave3 (zoomfix and later legs, 4f163289) merged again as 22b64910, no conflicts. Gates on that head, job `yames-w3-neck-final9`: tsc exit 0; vitest 599 files / 55041 tests passed; built shots 43; readability shots 78; layout list 699 passed, 5 skipped, 0 failed; smooth.spec (one worker) 20 passed. Follow-up cards: #182 (string letters on the 3D neck), #183 (panel ideas), #184 (items for the sizing/layout legs).
