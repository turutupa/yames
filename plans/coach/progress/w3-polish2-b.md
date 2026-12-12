# w3-polish2 work package B: shell and tools (2026-12-11)

Branch `w3-polish2-b` (worktree `yames-w3-polish2-b`), from `w3-polish2` @ 13a31efac8. Spec: mocks/DECISIONS.md, NOTES.md,
PANEL-tech.md (incl. Round 2), PANEL-guitarist.md. No push, no merge.

Commits: 1e45fd9e24 (item 2), 2bfb43ab13 (items 7, 17), 882b3abcc5 (items 5, 12, 14), ef09224622 (item 10 tools half, 21),
9046eb34de (tests and the opt-in pictures spec), plus this note.

## Verdicts

| Item | Verdict | Commit | Test that fails without the fix (checked by reverting locally) |
|---|---|---|---|
| #179 item 2, input chip outside a Session | FIXED | 1e45fd9e24 | `MainHeader.test.tsx` "the input chip outside a Session" (3 tests), `inputChipName.test.ts`, `useEvaluation.serial.test.tsx` "the first device list": 6 fail with the old MainHeader/useEvaluation |
| #179 item 5, Drill and Zen "Tempo N of M" | FIXED | 882b3abcc5 | `DrillView.test.tsx` (running readout, "drops the total…", "3 tempos"), `FullscreenView.test.tsx` "the drill's tempo count" (2), `ladder.test.ts`: 6 fail with the old DrillView/FullscreenView/en strings |
| #179 item 7, five fixed phone tabs; Library/Sound/Zen in ⋯ | FIXED | 2bfb43ab13 | `mobileComposition.test.tsx` (2), `MainHeader.mobile.test.tsx` (5 of 6): fail with the old MainHeader/MobileTabBar/MainWindow; layout `phone-header` "keeps five tabs in the same places on a tool" |
| #180 item 17, "Metronome" whole at 360 | FIXED | 2bfb43ab13 | `MainHeader.mobile.test.tsx` (no sound chip; Sound row; own state; soundPicker gate); layout `phone-header` "says what is on the stage…" (isClipped false at 360 in Ember and Ivory) |
| extra 12, "Round trip" | FIXED | 882b3abcc5 | `DrillView.test.tsx` "clicking the up-and-down toggle…" finds "Round trip"; layout `phone-transport` "fits Round trip in the drill's Options at 360px" |
| extra 14, phone Songs empty body | FIXED | 882b3abcc5 | layout `songs.spec` "on a phone › does not offer to drop a file" |
| extra 21, Bass chips fade | FIXED | ef09224622 | `src/styles/jam.band.test.ts` "fades the bass's chips out…" (mask-image + -webkit-mask-image) |
| item 10, tools half | FIXED | ef09224622 | layout `settings-switch-contrast` "an Off switch in the tools reaches 3:1" (13 themes, every Off switch on Jam's band and practice rows, plus the faded-ancestor check); `jam.band.test.ts` "fades what an Off row says, never its own switch" |

Every new or changed string is in all 15 locales (real translations, same placeholders). `npx tsc --noEmit` is clean.

## What changed, per item
- **2.** `inputChipName.ts` (new): the saved device if listed, else the `isDefault` one, else null. `useEvaluation.ts`: only the
  three edits tech allowed (one `useState(false)`, set true in the first list's `.then` and in `onAudioInputDevicesChanged`, returned);
  `platform.inert.ts` gets `devicesListed: false` so the inert type still matches. `MainHeader`: the not-listening button names the
  device (desktop, max 180px, ellipsis), says "Set up input" only when none is listed, and is a plain mic with no word until the
  first list arrives. Plain mic, never crossed; `data-off` and `data-testid="header-input-off"` kept (the four shell.css rules and
  grading.spec still hang on them, and grading.spec passes). Neutral chip (`--ui-panel`, `--text-secondary`, name in
  `--text-primary`). Phone: `[data-device]` hides the label, so the device state is the plain mic only; "Set up input" keeps its word.
  The tools' static "Input off" readout is unchanged, as decided.
- **5.** `drill/ladder.ts` (new): DrillView's ladder loop moved unchanged (`rampLadder`), plus `ladderTotal` (the gate:
  no total when Round trip is on or the mode is Adaptive, or when `currentStep` is past the ladder). DrillView and Zen use both.
  Zen's grid had its own, older copy of the ladder (ascending only); it now draws the Drill's (identical for every ascending plan,
  right for descending ones). Setlist untouched.
- **7.** `MobileTabBar`: the `toolOpen` block, its props and the two glyphs are gone; five tabs always. `MainHeader`: new optional
  `onToggleLibrary` / `onZen`; when given, "⋯" starts with Library (value: the tool's noun from `presets.title*`), Sound (17) and Zen,
  then a rule, then the mode's slot, the jam's "Add to setlist" (still only for a loaded jam), Share and Help. No new strings
  (`mobileTabs.library`, `mobileTabs.zen`, `tabs.library` and `tooltip.zen` as accessible names, `metronome.soundLabel`).
  Dead `.mobile-tab-library` / `.mobile-tab-zen` / `.mobile-tabs-split` rules removed from shell.css.
- **17.** On a phone the bar's sound chip is not rendered; "Sound · Drum ›" in "⋯" expands in place with its own `soundRowOpen`
  state (never `soundOpen`, which MainWindow's outside click would close), gated by the same `soundPicker` prop, and picks with
  `setSoundType`. shell.css: the tool's name is 16px at ≤374px. Desktop unchanged (`MainHeader.test` 68 still passes).
- **12.** `drill.cyclic` "Round trip" (French was already "Aller-retour" and is unchanged). Checked at 360 in the plan's Options.
- **14.** `SongsView`: `IS_MOBILE ? songs.empty.bodyMobile : songs.empty.bodyShort`.
- **21.** jam.css: `.jam-band-live:has(.jam-band-note)` gets `mask-image` and `-webkit-mask-image` (fade over the last 22px).
- **10 (tools half).** tools-chrome.css: new `--tk-control-edge`; Off is the well, a 1.5px inset ring and a 14px knob at 3/3 in that
  ink (Listen's smaller track: a 10px knob); On unchanged (accent, 16px knob; Listen 12px). jam.css: `.jam-band-lane[data-off]` no
  longer has `opacity`; `> :not(.jam-switch)` has it. Measured (device scale 2, every Off switch on Jam's band and practice rows,
  13 themes): all ≥ 3:1 ring vs surface and knob vs well, switch opacity 1.

## Files touched
- Mine (WP-B): `MainHeader.tsx`, `MainHeader.test.tsx`, `MainHeader.mobile.test.tsx` (new), `MobileTabBar.tsx`, `inputChipName.ts`
  (+ test, new), `DrillView.tsx`, `DrillView.test.tsx`, `drill/ladder.ts` (+ test, new), `zen/FullscreenView.tsx` (+ test),
  `songs/SongsView.tsx`, `shell.css`, `tools-chrome.css`, `jam.css`, `src/styles/jam.band.test.ts`, `src/shots/main.tsx`,
  `src/mobileComposition.test.tsx`, `tests/layout/phone-header.spec.ts`, `phone-transport.spec.ts`,
  `settings-switch-contrast.spec.ts`, `songs.spec.ts`, `w3-polish2-b-shots.spec.ts` (new, opt-in), locales shell/drill/zen/songs ×15.
- **Shared, outside the split table (small):**
  - `src/hooks/useEvaluation.ts`: the `devicesListed` flag, exactly as tech round 2 limits it (state, two setters, return). Not
    touched: `startEvaluation`, `stopEvaluation`, `setListening`, `restart`, the serial queue. Not the audio callback or engine.
  - `src/platform.inert.ts`: `devicesListed: false` (1 line, so the inert evaluation keeps the hook's type).
  - `src/shots/mockIpc.ts`: `?inputs=device|long|listing` and `?ramp={json}` for the pictures (harness only).
  - `src/styles/jam.band.test.ts` and `tests/layout/songs.spec.ts`: one new block each.
- **MainWindow.tsx, line by line (vs 13a31efac8):**
  - +1 after line 119: `import { inputChipName } from "./inputChipName";`
  - +2 after the header's `onSetUpInput` prop (~2745): `inputName={inputChipName(evaluation.devices, evaluation.selectedDevice)}`,
    `inputListed={evaluation.devicesListed}`
  - +3 after the header's `onAsk` prop (~2777): a comment, `onToggleLibrary={IS_MOBILE && isPlayTab(view) ? () => setSidebarOpen((o) => !o) : undefined}`,
    `onZen={IS_MOBILE && isPlayTab(view) ? () => setIsFullscreen(true) : undefined}`
  - −3 in `<MobileTabBar>` (~3350): `libraryOpen`, `onToggleLibrary`, `onZen` props.
- Not touched: global.css, useSessionRun.ts, src/session, src/stage3d, the Take flow, zoom, detection, src-tauri,
  `locale-keys.en.json`, LOCALES-UNREAD.md, coach tool notes.

## LOCALES-UNREAD.md rows (for the integrator)
| `shell:transport.inputNamed` (new) | 1e45fd9e24 | w3-polish2 | "Input: {{name}}" (the header's input chip outside a Session: tooltip and accessible name) |
| `drill:drill.stepBar` (changed) | 882b3abcc5 | w3-polish2 | "Tempo {{step}} of {{total}} · Bar {{bar}}/{{bars}}" (Drill's live readout, linear or zigzag run; `{{total}}` added) |
| `drill:drill.tempoBar` (new) | 882b3abcc5 | w3-polish2 | "Tempo {{step}} · Bar {{bar}}/{{bars}}" (Drill's live readout, Round trip or Adaptive run) |
| `drill:drill.runStats` (changed) | 882b3abcc5 | w3-polish2 | "{{steps}} tempos · {{bars}} bars · {{time}}" (the plan's size, top right) |
| `drill:drill.cyclic` (changed) | 882b3abcc5 | w3-polish2 | "Round trip" (the plan's Options and the transport's loop switch; fr unchanged, already "Aller-retour") |
| `zen:zen.rampStep` (changed) | 882b3abcc5 | w3-polish2 | "Tempo {{step}}" (Zen on the Drill, Round trip or Adaptive run) |
| `zen:zen.rampStepOf` (new) | 882b3abcc5 | w3-polish2 | "Tempo {{step}} of {{total}}" (Zen on the Drill, linear or zigzag run) |
| `songs:songs.empty.bodyMobile` (new) | 882b3abcc5 | w3-polish2 | "Open a Guitar Pro or MusicXML file and Yames shows you the tab, keeps time, and follows where you are." (phone's empty Songs screen) |

## After-pictures vs mocks
Built screens are in `fw-shots/w3-polish2/after/` under the mocks' names (48 PNGs, Ember and Ivory; `p14-songs-empty-412-*` has no
mock). Compared side by side; they match the mocks except these, all recorded and none from this package's changes:
- **p7 menu:** the phone's "⋯" has no Help row in the shot harness, because the header gets no help handler there; the mock drew
  one. Share keeps its existing glyph (the mock drew ⇄).
- **p7 Ivory 360:** "Metronome" is whole at 16px, in the app's own heading weight (the mock drew it bolder).
- **p7 ru 360:** "Метроном" ellipsizes harder than the mock ("Ме…"), because the mock left "Ask" in English and the real "Спросить"
  is wider. Accepted rule: the name keeps its `title` (tested).
- **p5 options 360:** the app's real Options window (On/Off toggle buttons, Count-in in it too) rather than the mock's drawn switches;
  "Round trip" fits (tested). The guitarist's duplicate Count-in note is today's app, out of scope.
- **p5 1440:** the scene's own plan (60→135 +5) and positions; Round trip shows "31 tempos" (the ladder there and back), as it should.
- **p10 metronome 412:** the scene has Count-in On; Off is covered by the contrast spec instead.

## Gates
- `npx tsc --noEmit`: clean.
- Vitest (direct, nice): the files touched plus `i18n.coverage`, `i18n.locales`, `i18n.jaPunctuation`, `i18n.songs-wave`,
  `parity/localeKeys`, `parity/surface`, `parity/doors`, all of `src/containers/{main-window,drill,zen,jam,songs}`, `src/shots`,
  `mobileComposition(.desktop)`, `useEvaluation.serial`, `jam.band`: 1583 passed. Three MainWindow-level tests (`focusedEnter`, `sessionOrigin`, `shell.parity`) failed once at load
  average ~60, a different test each run; at load ~12 they pass 133/133 twice on this branch and twice on the base commit (13a31efac8).
- Layout (queue): phone-header, phone-transport, settings-switch-contrast, grading, songs, jam, phone-tabs, phone-learning,
  songs-room, tool-coach, companion, reminder, coach-settings: 88 + 472 passed, 2 skipped (opt-in), 0 failed.
- Revert-check (queue, fixes reverted in the worktree, then restored): five-tabs, "Metronome" at 360, tools contrast in Ember and
  Ivory, and the phone Songs body all fail without the fixes.

## Left
- Setlist "part" rename: deferred to card #181, as decided.
- The phone "⋯" has no Help row when the header gets no help handler (the shot harness); not this package's.
