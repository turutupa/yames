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

## Final panel round (2026-12-10)
Commits bcce47338b (layout), 0a70458c48 (zoom), 2 test commits.
- A. Neck slot: cap only at D, 500 -> 720. Measured with `__NECK__.project` (diameter = 2r x 0.94 for a resting dot,
  x1.3 for the note to play), session-playing: 1920x1080 720 px slot, 70 / 91 px (unchanged: unheld is 720);
  2560x1440 720, 70 / 91 (500: 46 / 60; unheld 1079: 110 / 143); 3820x2149 720, 70 / 91 (unheld 1788: 187 / 244);
  1700x900 and 2000x900 546, 51 / 67, as wave3. Data: fw-shots/w3-scale/proof/measure-1.jsonl.
- B. Tools: no vertical centring; `safe center` on the row. C. Step two-up only from W. D. Progress header takes
  the free width, totals 150-180 px with one-line labels. E. Keys line across the row. F. Today rows 100 px (16/16
  padding), Swap 52 at D; remaining offsets recorded in compare/DIFFS.md.
- G. Arrow keys stop at the radiogroup; one pending re-anchor (cancelled on a new click and on unmount); late stored
  zoom never overwrites; webview calls chained; wheel zooms on Ctrl only; one live region; Ask dock read before the
  first render; TAKE_RUNNING (lets `data-paused` through; Takes have no pause attribute on this branch, the
  attempt leg's pause should add `data-paused` to the take body) with a source contract test and a browser check.
  macOS 10.15 `setPageZoom`: no cheap guard found (no OS plugin; WebKit's user agent is frozen at 10_15_7, so JS
  cannot tell 10.15 from later); it needs the owner's call on minimumSystemVersion or a Rust-side version check.
- H. scale-shots waits for the neck's frames (the empty slots were capture timing: at 1440 the cap does not apply);
  scale.spec asserts the neck drawn in its slot at 1440 and 2560. Laptop proof: compare/LAPTOP-PROOF.md (0 differing
  pixels in every picture below D except a running Take caught on different notes).
- Proof of failure: fw-shots/w3-scale/proof/round2-without-fix.txt.

## Final gates (2026-12-10, on 17119f95e5, clean tree)

- `tsc --noEmit` and full vitest: 54868 passed (queue job by the implementer after the last code commit).
- Full layout suite, three shards, each with its own `--output` folder: 662 + 664 + 653 passed, 3 failed
  (`songs-seek` "keeps your place in the music when the zoom changes", and `tour` "the result's big button on a
  phone" at 360 and 390, both timeouts). The machine's load average was about 90 during the run. The same two
  spec files run alone afterwards: 20 of 20 passed. On the untouched base the same specs are green.
- An earlier three-shard run reported 61 failures. They were the shards deleting each other's `test-results/`
  (`browserContext.close: ENOENT`), not the code: never run shards of this suite in one checkout without a
  separate `--output` each.
- Not verified on hardware: the real WebView2 zoom on Windows, macOS, WebKitGTK (card #178).
