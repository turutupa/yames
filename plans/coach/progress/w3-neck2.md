# w3-neck2: the Take's picture sized for a 32-inch screen and a phone, the 3D neck's names, chords by name (wave 3, 2026-12-10)

Branch `w3-neck2`, off `wave3` at efb0381b (w3-neck and w3-scale in). Follow-ups of the neck leg:
cards #184 (sizing), #182 (3D string names), #183 (the panel's ideas). Board card #185.

Designer first (owner rule 2026-12-09): brief `~/projects/fw-shots/w3-neck2/BRIEF.md`; mocks, annotations and
both panel rounds in `~/projects/fw-shots/w3-neck2/mocks/` (`ANNOTATIONS.md`, round-1 copies in `round1/`);
pictures before (`before/`, wave3) and built (`built/`, `tests/layout/w3-neck2-built.spec.ts`,
`shoot.sh <dir>`); side by side `compare/` (`compare.py`, mock left, built right).

## Panel

- Mocks round 1: guitarist and tech APPROVE WITH FIXES; C2 alone (an x in every muted column) REJECTED.
- Round 2 (fixes applied by the designer): all approve; conditions taken into the build: the 360x640 Tab staff
  and beat row fit their panel, a phone digit floor of 18 px, A1 centred by auto margins.
- Final panel on the built screens (designer, guitarist, tech): every item APPROVE or APPROVE WITH FIXES; two
  MUSTs, both done in 698e9ef4 (the switch's words cut at 360 px; a gate for it). NICE items: card #186.

## Commits

| commit | what | verdict |
|---|---|---|
| ad0e9188 | test: the neck2 pictures spec (skipped unless `W3_NECK2_BUILT_DIR`) | KEPT (tooling) |
| 54faf58d | B: the 3D zoom frames its frets into the slot less `gutterPx(sp)` = max(0.66 sp, 22 px) (`framing.ts`, engine `fit()`), and the provider draws e B G D A E and FRET there (`NeckGutterNames`, placed from the engine's projection on a view change or resize, `StageSnapshot.gutter`, published only when it moves 0.5 px) | FIXED (card #182: no names on the 3D neck) |
| 3a407ad2 | A2: the Tab at D: numbers up to 42 px (56 from 2400 px wide), strings 1.6 numbers apart, fallback 56/48/42/34 before a bar splits (`followLayout(…, desk)`), panel up to 540/700 px and centred, fret strip 56 px with 16/20 px numbers. Phone: 0.094 of the width (20-32 px), capped so 1.4 beats stay in sight at the closest spacing and the staff fits the panel, floor 18 (`scrollLayout`) | FIXED (Tab digits 24 px cap at every size; 27% of the height at 2560) |
| 6f32f066 | C1: "CHORD Am" first in the neck's foot (chord Exercises, written when NOW moves; the phone shows it in place of "1-4 = fingers"); C2+C3: a strum of the same shape as the one before in its bar is dots + a stem (`markRepeats`, `data-repeat`, `.runway-stem` in the NOW/verdict element map), a whole strum marks the lanes it leaves silent with an x, the chord being played is pinned at the hit line between its named columns; Runway per-chip timing dot hidden under 44 px lanes; locale key `session.practice.chordLabel` in 15 locales | FIXED (card #183 items 1-3; item 2 only with 3, as the panel said) |
| f71bbf08 | A1: `.practice-neck` max-height `clamp(720px, 100vh - 540px, 900px)` at D, auto margins while playing, beat dots/label from `--neck-sp`; A3: the phone Take's switch in the bar (`InSessionBar` portal), kicker and pips hidden while playing, title one line, numbers row; flat neck `zoomSpacing` in a portrait slot (note to play ≤ 80% of the narrowest fret), board at the slot's foot, the phone neck slot `flex: 1` | FIXED (380 px empty at 2560; picture ~280-390 px on a 412 phone) |
| 573c8fb0 | the gutter drawn after the frame: the first version drew the pool before a scissored board, and three.js draws the (transparent) pool after opaque meshes, so the board lost the pool's light (stage.spec lit share 0.164 → 0.111 at 620 px). Now the frame is drawn as on wave3, then only the gutter is cleared and given the pool back | FIXED (caught by stage.spec) |
| 634ec25c | tests: `tests/layout/w3-neck2.spec.ts` (gate), unit tests (`markRepeats`, gutter, desk/phone tab sizes, `zoomSpacing`); `scale.spec` follows the 720-900 slot (dots 64-100 at 2560/3820, was 64-80); `stage.spec` measures the lit share beside the gutter | KEPT |
| 698e9ef4 | final panel MUST: under 400 px the bar's clock gives its room to the switch's three words; gated at 360x640 | FIXED |
| 718318d3 | the phone's pinned-chord rule moved into session.css beside `--strum-mark` (`tokens.test` flagged an undefined token in phone-learning.css) | FIXED (caught by vitest) |
| d51554ea | test: ready-screen scenes (four fingers, E minor strings; ready and playing) and their pictures | KEPT (tooling) |
| 7a3b6286 | D (added by the coordinator from a user review): guards that the ready screen frames the frets the Take opens on, flat and 3D, and that a pattern at the nut starts at the slot's left; "the same box" as `test.fixme` | KEPT, see D |

## Numbers (built, Ember)

- 2560x1440 Neck: slot 720 → 900 px, board centred (free height split above and under within 16 px), beat dots 13 → 18 px. 1920x1080: 720, unchanged; 1440x900 and laptops unchanged (no rule below D changed; pictures at 1440 equal `before/` but for the new cells).
- 2560 Tab: numbers 34 → 56 px (`--ts-fret`), panel 440 → 700 px max.
- 412x915 phone: header ends near y 195 (was ~340); flat neck string spacing 27 → ~45 px.
- 3D: names on each string's row (gate: within 8 px, left of the board).

## Shared files touched (for the relay; the attempt leg also edits these)

- `src/containers/session/SessionView.tsx`: 3 edits only: one `<span className="session-bar-switch">` in `SessionBar`, the
  Take head's `aside` wrapped in `<InSessionBar when={IS_MOBILE && running}>`, and the import.
- `src/containers/session/hooks/useSessionRun.ts`: not touched.
- `src/styles/session.css`: the D block (a new block after the scale leg's 720 rule), the portrait-phone neck rule
  (`flex: 1` instead of a fixed height), and appended blocks (Tab at D, chord cell, Runway repeats).
- `src/styles/phone-learning.css` (appended), `src/stage3d/*` (engine, controller, provider, framing, FallbackNeck,
  OverviewStrip, stage.css), `src/containers/session/{practice,highway,tabstrip}/*`, 15 `session.json`, the parity key list.
- Engine (`src/stage3d/engine/engine.ts`, the 3D neck, not audio): `fit()` used by `go`/`refit`/`resize`, `gutter()`,
  and `frame()`'s gutter pass. No audio callback or Rust touched. `takeRate.ts` untouched.

For the attempt leg: the phone header's BPM hides only once an element `[data-testid="session-tempo-stepper"]` is
on the page (card #187). If the cluster gets `margin-top: auto`, re-check the A1 split.

## D: the ready screen's neck against the Take's (user review, added mid-leg)

The review ("ready shows frets 0-17 and ~30 px dots, Start switches to frets 2-12; Check every string starts a third
of the way across") was of an older build with the Realistic neck. On wave3 (w3-neck in) the frets already match,
flat and 3D, and the open strings start at the slot's left: pictures `fw-shots/w3-neck2/ready-before/` and
`ready-before-sheet.png`; now held by guards in `w3-neck2.spec.ts` (8 tests). What still differs is the size: at
1440x900 the ready board is ~240 px (dots ~28 px) against ~395 px in the Take, at 2560 the ready slot is 843-872 px
against 900, because the coach card, hand line, How and actions sit under the neck.
Designer mocks `mocks/d-ready-*` beside `d-take-*` (ANNOTATIONS "D"): the same neck box before and during the Take,
the coach card compacted into the bottom band beside the attempt leg's cluster, reasons behind WHY, the listening
line in the header. Panel: guitarist APPROVE WITH FIXES (WHY open the first time; popovers never over the board;
German chips wrap at 1280); tech: the change is in the ready blocks and actions the attempt leg is rebuilding, so
hand it over. Not built here: card #188 has the build list and the specs that will move; "the same box" is a
`test.fixme` in `w3-neck2.spec.ts` to un-fix when it lands. (Centring the ready neck at D alone changes nothing:
the ready slot has no free height to centre in.)

## Proof that the tests fail without the fixes

- The neck2 gate on the wave3 base (worktree `yames-w3-neck2-base`, `f2-revert.log`): 10 of its then 13 tests fail
  (A1 slot, A2 tab size, B names, C1 chord cell, C2/C3 repeats, A3 switch in the bar x2, A3 portrait spacing, the
  360 switch words x2); the 3 that pass are guards (1920 unchanged, 1440 Tab unchanged, no chord cell on a scale).
- Unit tests: `markRepeats`, `gutterPx`/`insetForGutter`, `zoomSpacing` and the desk `followLayout` argument do
  not exist on wave3; the phone `scrollLayout` test fails there (28 px cap: eighths < 30 at 380 px).
- `stage.spec` caught the first gutter drawing (lit share 0.111 against wave3's 0.164 at 620 px); after 573c8fb0
  0.158 (the gutter's width alone).

## Gates (job queue, low priority)

- `yames-w3-neck2-final2` (head 698e9ef4): tsc 0; vitest 599 files, 55047 passed, 1 failed (`tokens.test`, fixed
  in the next commit, then 5/5); layout list (stage, neck, neck-after, neck-default, runway, runway-align-shots,
  session, session-contrast, session-polish, session-variant-text, phone-bar, phone-header, phone-learning,
  phone-tabs, phone-transport, scale, zoom, short-window, chords) 647 passed / 2 skipped / 3 failed; smooth.spec one
  worker 20 passed; neck2 gate 13 passed; built pictures 50 (2 flaky retries); 34 comparison sheets.
- The 3 layout failures also fail on the untouched wave3 base (`base.log`, same run conditions): neck-default's
  Runway contrast in obsidian (and ivory on the base: "a near note behind the hit line" not found, timing), the
  locked view switch's ink in ivory (ember on one run), session-variant-text's runway ready notes. Not this leg's.
- `yames-w3-neck2-final3` (head 7a3b6286, wave3 efb0381b already merged, nothing newer on wave3): tsc 0; vitest
  600 files, 55048 passed / 20 skipped, 0 failed; w3-neck2 + runway + phone-learning + phone-header + session +
  stage: 372 passed, 2 skipped (the two D `fixme`s).

## Left for the owner / other legs

- Card #188: the ready screen's layout so its neck is the Take's box (attempt leg; mocks and panel done).
- Card #187: the phone header's BPM guard (`session-tempo-stepper` test id) and the A1 split after the attempt
  cluster lands.
- Card #186: NICE items (phone 3D framing, phone neck's room above the board, 360 Tab digits, the open-string
  approach ring over its string letter, markRepeats' bar scan, mutes test).
- Not checked on hardware: the 3D gutter pass on a real GPU (the frame draws one extra full-screen quad in a 3D zoom;
  smooth.spec 20/20 under SwiftShader).
