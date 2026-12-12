# w3-polish: refine what exists (2026-12-09/10)

Branch `w3-polish` (from `wave3`, with `wave3`@2142ee00 merged in). Not pushed.
Designer-first throughout (owner rule of 2026-12-09): mocks, a panel on the
mocks, code matched to them, a final panel on the built screens.

- Mocks, the designer's notes and the panel's decisions:
  `~/projects/fw-shots/w3-polish/mocks/` (`NOTES.md`, `DECISIONS.md`).
- Before / after pictures of the real app: `~/projects/fw-shots/w3-polish/before/`,
  `.../after/` (after shots carry the mocks' names, 412 / 1440 / 2560, Ember and Ivory).
- What is left, ranked: `w3-polish-audit.md`.
- Per-part detail: `w3-polish-wizard.md`, `w3-polish-fixes.md`,
  `w3-polish-settings.md`, `w3-polish-panel-fixes.md`.

## Fixed (each with a test that fails without it)

| What | Verdict | Commit(s) |
|---|---|---|
| Card #162: Coach step is title, one line, the question, three cards, privacy line, one closed "What changes with a model?" (card 716 → 586 px) | FIXED | 85298afe35, b428e32467, 1c772acfcf |
| Card #162: Hands-free step shows four keys, the footswitch trio, one device line; the rest behind "All keys" (841 → 554 px; no scroll at 1280×800) | FIXED | 85298afe35, b428e32467 |
| "Go to Today" → "Go to my Session"; "Just give me the click" → "Just the metronome" (15 locales; phone wizard-fit green) | FIXED | 85298afe35, 3ff9a58e23, b428e32467 |
| Wizard's first focus is never Back; stops following once the player acts | FIXED | b428e32467, 3822b4cf58 |
| Phone: Metronome / Drill header names the tool (was "Unsaved"); Save is 34 px in a 44 px tap box | FIXED | 36e1a84cc1, 46f0110932 |
| Phone: Songs header keeps the word "Ask" | FIXED | 6730c386b0 |
| Phone: a Step's exercise descriptions show whole (were cut at two lines) | FIXED | 84830a1744 |
| Phone: Settings → Practice coach drops the two "Not on this device" model rows | FIXED | bea0c2ff74 |
| Settings rail lights the section that was clicked | FIXED | 2a705cf38e, 8417bc6b8f |
| Notebook: the heading is no longer asked twice | FIXED | f67e852304 |
| Ask's foot says "Coach model: Off" (was a bare "Off") | FIXED | 03ec06724a, ea02daead1 |
| Jam: "drums alone until you ask" gone; the hint names the real "Cheat sheet" button | FIXED | 5d972d8b88 |
| Songs: a disabled "Whole song" looks disabled | FIXED | a9e361d390, 1edd8b1c0c |
| Songs (desktop): with songs in the library the empty stage says "Pick a song, or bring in another" | FIXED | 761c4b053d, 928bbbf654 |
| Today: "Here for the tools? Open Tools" on one line, one size | FIXED | b0cd260f74, 79815a9a64 |
| Top bar: the click-sound chip only on Metronome and Drill | FIXED | 2b0cbedbe8 |
| Progress week footer: "Sessions 3 · Takes 6 · Minutes 2" | FIXED | 911d6ee2cc |
| Settings → About: a failed manual update check says "Couldn't check. Are you online?" with Try again (desktop and Android rows; no new strings) | FIXED | 01b87241ea, 2393affea2 |
| Settings: Off switches reach 3.64:1 or better in all 13 themes (were 2.34 to 3.14) | FIXED | bd2a19b350, becef9b8ce |

## Shared files touched

- `src/containers/main-window/MainWindow.tsx`: the `soundPicker` prop (one
  line + comment) and the `updateCheckError` prop passed to Settings (two lines).
- `src/ipc.ts`: `checkForUpdate` no longer swallows its error (one caller,
  which catches; the launch check stays silent).
- `src/styles/chrome.css`: `--ui-control-edge` in `:root`, `.setting-switch*`,
  `.update-status-failed`. `src/styles/global.css`: `.update-check-btn` added to
  one `:not()` list. `src/styles/shell.css`, `session.css`, `tools-chrome.css`,
  `songs.css`, `ask.css`, `coach-model.css`: the rules named in the part files.
- `src/test/parity/localeKeys.test.ts`: four keys added to `DELIBERATELY_REMOVED`.
- `tests/e2e/journeys/j01-new-player.mjs`, `harness.mjs`: the two wizard labels.
- No change under `src-tauri/`, `src/stage3d`, the tour, the Take flow, the
  planner, sizing tokens, CI or detection.

## Panels

- On the mocks: designer self-critique (in `NOTES.md`); guitarist approved all
  but two (model names off the Coach cards; phone keeps the old Songs title);
  tech approved with changes and stopped four (see `DECISIONS.md`).
- On the built screens: designer 17 of 19 match or differ only as recorded,
  two fixes asked (phone Save box, Ivory button ink), both done; guitarist 15
  better, 3 same, none worse, "ship it"; tech no must-fix, two medium (focus
  follow, rail hold), both done, plus the narrowed songs chip rule.

## Gates (through the queue, on the final state)

- `tsc --noEmit`: clean.
- `vitest run`: 586 files passed, 1 skipped; 54895 tests passed, 20 skipped.
- Layout, 22 specs (wizard-fit, wizard-shots, wizard-desktop-calm, firstrun,
  phone-bar/header/learning/tabs/transport, settings, settings-switch-contrast,
  coach-settings, notebook, ask, coach-model, jam, songs, songs-room,
  session-polish, today-line, progress-line, rail), `--workers=3`: 864 of 864.
- The e2e journeys were not run (they need the built app); the walk used the
  layout harness at 1440×900 and 412×915.
