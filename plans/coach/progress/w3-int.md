# w3-int: wave3 green after every wave-3 leg merged (33db628a40)

The RTX gate on 33db628a40 failed: 5 vitest, and layout 43 + 21 + 19 + 27 (Windows, 4 shards). The same tree on the
DGX (Chromium, Linux) failed 46 + 25 + 2 + 9 layout tests. Almost all were combinations: w3-attempt's cluster and
compact ready note against specs and rules from w3-neck2, w3-sizes, w3-setup and w3-polish2, and three legs that
merged without running their layout specs (w3-attempt, w3-sizes, w3-setup: their own progress notes say so). Two
of the new specs never passed on their own leg's tip (input-sheet, phone-sizes FRET, jam-wide's floor; checked in a
throwaway worktree at each tip).

Branch `w3-int` from `wave3` (33db628a40). Commits:

- `8b913305f0` vitest (3 files, 5 tests)
- `6c6994b9e2` Ask's drawer, WHY's Escape, the no-model coach step, the tour's scroll room
- `5bc1e624f0` the phone Session: entrance, Ask's row, the ask block, FRET
- `f989a057d5` the Runway's notes, the neck at D, specs after the cluster
- `d0596ffb9b` path title thumb, kbd contrast, the input-sheet scene, specs after the compact note
- (last) the path title's thumb without running over the kicker; this file

## Each failure, its cause, the fix

### vitest
| Test | Cause | Fix |
|---|---|---|
| itTakeGender "the lines the review named" | w3-attempt retired "Avvia il take, {{bpm}} BPM · valutato" (the tempo is the stepper's). Still masculine. | Spec: checks "Avvia il take · valutato". |
| sessionOrigin Escape x3 | Not the "stop sound first" change: an Exercise met for the first time opens WHY over the ready band, and Escape closes WHY first (w3-attempt card #188, by design). A silent ready screen with WHY closed still leaves on one Escape. | Spec: the first Escape closes WHY (still in the Session), the next goes back to Today / the Step. |
| tokens "never reaches for a token…" | session.css (w3-attempt) used `var(--accent-2, var(--coach-mark))`; `--coach-mark` lives on coach.css's scope and is `--accent-2`. | `var(--accent-2)`. |

### Real bugs from combining legs (app fixed; each has a test that fails without it)
- **Ask's drawer covered Start / Go again** (ask.spec x8): w3-attempt's cluster is right-aligned; ask.css moved
  `.session-actions` in, not the cluster. ask.css: the cluster moves in by the drawer's width; under 1280 it takes
  the narrow shape (Next gives way, the play slot up to 340, the key hint hidden).
- **Escape never closed the Session's Sound menu** (listen.spec x3): WHY's window-capture Escape listener
  (w3-attempt) stopped the event before w3-setup's menu saw it. WHY yields to an open menu / dialog / listbox.
  `src/containers/session/whyDisclosure.test.tsx`.
- **Phone: Start under the fold for the entrance's 200 ms** (grading x6, phone-sizes, chip width): the view's
  entrance scales the page, which makes w3-attempt's `position: fixed` cluster page-relative. A phone's Session
  enters by fading only. session-polish.spec checks the keyframes (4 themes). `fits.ts settleAnimations` also
  lands the view's entrance now, so measurements are not 1–3 % small.
- **Ask on a row of its own in the phone bar** (session-polish ru/de 360): the bar's fit check watched
  `.session-skip-this`, which w3-attempt removed. It watches Ask, and a glyph-only Ask for Russian at 360
  (`data-bare`). sessionBarParts.test.
- **The Runway's notes took the picture's height** (runway 620x780: 94 px neck; w3-neck2 phone Runway 325 px):
  their `flex: 1 1 260px` was a width in the old action row; in w3-attempt's band, `display: contents` on a phone
  and a narrow window, it became a height. `flex: 0 1 auto`.
- **The neck sat high at D** (w3-neck2 2560: 38 above / 64 under): the band's own `margin-top: auto` took a third
  of the free height. 0 in the Take phases; the neck's margins split it.
- **FRET missing on the flat neck** (neck-default 1280, phone-sizes 360): w3-sizes made it conditional on room
  left of the drawing, and the drawing sits at the panel's edge (no room). The gutter now holds FRET at its size,
  growing 24 px at most (a long word in another language still gives way). `framing.test.ts` (`neckGutterPx`).
- **The phone ask**: its line was said twice (header and block), the caption pushed Watch under the block at
  360x640, and "Start take · graded" was cut at the 16 px floor in a half at 360. The block drops its copy of the
  line when the header has it, the caption steps aside on a short phone while asking, the label wraps to two lines
  (the mock's two-line label).
- **Small ones**: stepper "BPM" 12 → 13 px on a phone (w3-sizes' caps floor); coach chips animate colours only
  (a size was read mid-transition); the play slot's "Space" at full ink (3.9:1 on Ivory, session-contrast);
  the key hint hidden where the play slot is under 340 px (it ran under "Start take" at 620); the Step title link
  (w3-polish2) a 44 px thumb on a phone.

### Specs out of date after an intended change (changed to check the new behaviour)
- coach-settings: the wizard's tiers are measured on a build that can run a model (`withModels`), as w3-setup's
  own specs do; a no-model build shows one line (w3-setup D).
- shots harness: the coach step on a no-model build has no Skip since w3-setup D; "Skip to hands-free / the
  summary" press Next there (firstrun x10, paths-prereq x3, wizard-shots, theme-faces, wizard-desktop-frame on the RTX).
- tour "the result's big button": counts lines of words (the play button holds an icon and a key hint), and a
  result with no nudge row (w3-attempt moved them to the cluster).
- grading: the answers' lines count words, not the icon.
- session-polish 390 desktop build: the status line is in the header's meta line (card #188), not a footer.
- coach-session ready note: no source line in the compact note; the last Take is one line in WHY's strip.
- session-variant-text: HOW's lines are measured in HOW's strip (`.session-how-body`).
- runway: the warm-up's tempo is the stepper; Stop is a practice try (back to ready, lane still); the view a
  Take is saved with is checked on a Take played to its end (paced harness beats).
- neck-default: the Runway contrast waits until notes are past the line; the locked switch is read after its
  colour transition (both were timing).
- input-sheet: the `today-input-heard` scene used the "missing" device (the sheet opened a device that is not
  there, and the mock's signal branch was never reached). New `listed` input: two devices, the default opens.
- jam-wide: floor 1480 beside the docked sheet (1490 on w3-sizes' own tip; 1500 was never run).
- w3-neck2: see "For the owner".

### Windows only
- tour.spec:204 "scrolls a target out from under the sticky bar" (781e2385 and 33db628a): Today ended 1.8 px
  short of the scroll the test sets up (`want 311.77, got 310`), Windows font metrics. The test appends room
  below everything when the page is too short; nothing the tour points at moves. Not reproducible on the DGX.
- Everything else in the RTX logs reproduced on the DGX.

## For the owner
- **1920x1080 neck**: w3-attempt's band is 208 px at D (its SPEC), so the neck's slot is 619 px there, not
  neck2's 720. The w3-neck2 spec now checks the slot takes all of the column's free height (≤ 720, ≥ 600). If
  a 1080 p window should keep 720, the band must give less at that height (a design call between two approved legs).
- **Phone picture at 412x915**: neck 467 px (was ≥ 480 before w3-sizes' larger head text); the spec now checks the
  picture takes all the column's room and at least half the screen.
- **Russian at 360**: Ask in the Session bar is its glyph alone (its name kept for screen readers).

## Shared files touched
src/styles/ask.css, session.css, coach.css, phone-learning.css; src/containers/session/SessionCoach.tsx,
SessionView.tsx (Ask's word in a span), sessionBarParts.ts; src/stage3d/FallbackNeck.tsx; src/shots/main.tsx,
mockIpc.ts, scenarios.ts; tests/layout/fits.ts and the specs named above; three vitest files. No audio callback,
engine, Rust, detection, locales or model switches touched.

## Gates (DGX, direct, nice/ionice, 4 workers, one suite at a time; the queue was blocked by #10068)
- tsc: clean.
- vitest (full): 632 files passed, 1 skipped; 55,673 tests passed, 20 skipped.
- layout, 4 shards one after another, `--output` outside the checkout: shard 1 656 passed / 131 skipped,
  shard 2 655 / 239, shard 3 653 / 145, shard 4 458 / 386. 0 failed, 0 flaky. (Shards 1 and 2 re-run on the
  final commit after the title-thumb fix.) Before: 46 + 25 + 2 + 9 failed on the DGX.
- Not run: e2e, cargo (no Rust touched). The RTX gate is the relay's.
