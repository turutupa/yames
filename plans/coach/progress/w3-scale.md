# w3-scale: a large window shows more, not bigger; the player's zoom (2026-12-10)

Branch `w3-scale` (from `wave3`). Spec: the designer's mocks and the panel's approved scope,
`~/projects/fw-shots/w3-scale/mocks/PANEL-1.md` + `NOTES.md` (round 2). Comparison sheets and the recorded
differences: `~/projects/fw-shots/w3-scale/compare/` (`DIFFS.md`).

## Commits
- bb759c095c feat(zoom): the webview zoom, keys, wheel, store (first pass; KEPT, reworked below).
- bb4f2869d4 fix(layout): first large-window pass (KEPT in part, FIXED by the next).
- 57d8fcd5e8 fix(layout): tiers D/W/T per PANEL-1; Today, Paths, Progress, Step (notes in the aside), Tools,
  Session (500 px slot only; `margin-top: auto` on the actions removed). beta.24's 1700/860 Today block restored.
- 09c31998d0 feat(zoom): radiogroup row, toast (keys/wheel only), re-anchor under the pointer, Take guard, locales.
- 38e680543a fix(zoom): segment sizes out-rank the settings well's (a 700 px window cut "80%").
- 1b72dc5218 fix(layout): designer's round 2 (T offset 540, Tools centred at T, empty Tool runs one line, toast
  top 108, zoom row 4 a line under 380 px).
- 18068ee390 fix(zoom): the wheel's modifier as a key chip, 15 locales.

## Proof (each test fails without its fix; logs in fw-shots/w3-scale/proof/)
- scale.spec.ts with bb4f2869d4's CSS and PathsView: 7 of the 7 targeted tests fail (Today D, Today T, Today
  1700/2000x900, Progress, Step, Tools, Paths cap); the sideways-scroll, Session and laptop pins are guards.
- zoom.spec.ts with zoom.css emptied: the 700 px fit and the toast placement fail.
- vitest with each piece reverted: Take guard (2), toast from Settings (3), re-anchor maths (4), tour-offer
  clearance (1), Step notes placement (2), the stepper row (7).

## Shared files touched
`src/containers/main-window/MainWindow.tsx` (mounts `<ZoomToast />`, 4 lines),
`src/containers/session/PathsView.tsx` (StepDetail: notes rendered once, `session-step-page` class, `data-desk`),
`src/styles/session.css`, `src/styles/tools-page.css`, all 15 `src/locales/*/settings.json`.

## Left for others
- The Session "deck" is a proposal (`mocks/SESSION-DECK-PROPOSAL.md`) for the attempt and neck legs.
- The neck's height-first 430 px drawing in the 500 px slot is the neck leg's camera.
- The Take guard reads `.session-run .session-body[data-phase="playing"]`; if the attempt leg renames that
  attribute, `uiZoom.test.ts` "during a Take" still passes (it builds its own DOM): keep the attribute.
