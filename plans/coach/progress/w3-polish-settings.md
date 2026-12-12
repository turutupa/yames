# w3-polish-settings (branch `w3-polish-c`, 2026-12-10)

Settings pass 2: the two owner items the panel approved, built to the mocks in
`fw-shots/w3-polish/mocks` (`update-failed-*`, `switch-off-contrast-*`, NOTES.md "Settings pass 2"),
with the panel's changes, which override the notes where they differ.

## Commits

| Commit | Verdict | What |
|---|---|---|
| `fix(settings): a failed manual update check says so, with Try again` | FIXED | see Fix 1 |
| `fix(settings): Off switches reach 3:1 in every theme` | FIXED | see Fix 2 |
| `test(w3-polish-settings): the built screens at the mocks' sizes; docs` | - | the shots spec and this file |

Shared files touched: `src/ipc.ts` (checkForUpdate only), `src/styles/chrome.css` (`:root` token,
`.setting-switch*`, `.update-status-failed`), `src/containers/main-window/MainWindow.tsx` (two lines:
`updateCheckError` passed to SettingsView), `src/containers/settings/SettingsView.tsx` (one prop passed through).

## Fix 1: update-failed

Owner: "A failed manual update check in Settings → About → Updates still reads 'up to date'."

- `checkForUpdate` (`src/ipc.ts`) no longer catches: a failed `update_check` rejects.
- `useAppUpdates`: new `UpdateStatus` `"check-failed"` (`"failed"` stays the install failure, which drives the
  banner), set in the catch only for a manual check and only if the channel has not moved; the error text is
  kept as `updateCheckError` (cleared when the next manual check starts). The launch check stays silent.
- `AboutSection` desktop row: `check-failed` arm = circle-! (16px, `--feedback-miss`, aria-hidden) +
  `settings.about.betaCheckFailed` ("Couldn't check. Are you online?", `title` = the error) + the tonal
  `.update-check-btn` labelled `updateBanner.retry` ("Try again"). Install stays the only solid button.
- Android row: same glyph and class on its `check-failed` words, and `check-failed` now has the Try again
  button (it had none: a dead end).
- `aria-live="polite"` on `.about-update-line` (both rows), not `role="status"` on the span.
- CSS: `.main-content[data-view="settings"] .update-status.update-status-failed` (+ svg), `chrome.css` after
  `.update-status`.
- No new strings. The designer's optional item (install-failure wording, retiring `settings.about.failed`)
  was not done, as the panel said.

Tests (all fail with the fix reverted, 7 failing tests, checked by reverting the five source files):
- `src/settings/updateChannel.test.tsx` "a check that fails": checkForUpdate rejects; the launch check stays
  `idle` with no error; a manual check ends `check-failed` with the reason, and the next good check clears it;
  `setBetaUpdates(true)` offline ends `check-failed`.
- `AboutSection.test.tsx`: `check-failed` shows the words (with title and glyph), a "Try again" `.update-check-btn`
  that calls `onCheckUpdate`, no "Up to date"; the row is `aria-live="polite"`.
- `AboutSection.beta.test.tsx` (the Android twin): the words, glyph, title, and a "Try again" that calls `check`.

## Fix 2: switch-off-contrast

Owner: "Off switches across Settings have only a 2:1 outline contrast. Bring them to at least 3:1."

- `--ui-control-edge: color-mix(in srgb, var(--text-primary) 60%, var(--ui-panel))` in chrome.css `:root`.
- Off track: `background: var(--ui-well); border: 1.5px solid var(--ui-control-edge)`. Knob 16px in the same
  ink, no shadow. On unchanged (the On knob keeps a light shadow, as the mock draws it).
- Knob inset: `top: calc(50% - 8px); left: calc(50% - 16px)`. Chromium floors the 1.5px border to whole device
  pixels (1 at scale 1, 2 at scale 1.5), so the notes' fixed 2.5px inset sat the knob a pixel low at scale 1.
  The track is always 16px wider than tall, so these centre it whatever the border becomes, and the 16px travel
  stays exact. Measured centred at device scale 1 and 1.5 (layout test). Proof: with `top/left: 2.5px` put back,
  all four centring tests fail ("knob 2.5px from the top, 3.5px from the bottom" at scale 1; 2.83 / 3.83 at 1.5).
- Disabled (`:disabled` and `[aria-disabled="true"]`): opacity .45, `filter: none` (beats settings.css's
  grayscale, so a disabled On still reads On), `cursor: not-allowed` (`pointer-events: auto` so the cursor
  shows; a disabled button still fires nothing). The hover ring skips disabled and aria-disabled.

Test: `tests/layout/settings-switch-contrast.spec.ts`, all 13 themes (and a check that the list equals
`THEMES` in `src/themes.ts`), scene `settings-update`, device scale 2, read from the screenshot's pixels.
On the old CSS 12 of 13 fail (Aurora passes at 3.14).

Rendered contrast, before (12 of 13 under 3:1) and after (13 of 13 over; lowest Sand 3.64, within 0.03 of the
designer's computed 3.67) (ring vs card, knob vs track fill, On accent track vs card):

| Theme | Before ring | After ring | After knob vs well | On vs card |
|---|---|---|---|---|
| mono | 2.76 | 5.42 | 5.76 | 11.37 |
| obsidian | 2.68 | 5.84 | 6.19 | 8.35 |
| velvet | 2.72 | 5.55 | 5.95 | 6.18 |
| neon | 2.69 | 5.78 | 6.13 | 7.30 |
| aurora | 3.14 | 6.42 | 6.66 | 10.32 |
| ivory | 2.37 | 3.88 | 4.17 | 5.92 |
| arctic | 2.45 | 4.25 | 4.68 | 6.23 |
| sand | 2.45 | 3.64 | 4.06 | 6.36 |
| lavender | 2.45 | 4.23 | 4.60 | 6.92 |
| prism | 2.63 | 4.63 | 4.50 | 7.89 |
| ash | 2.56 | 6.17 | 6.44 | 13.11 |
| ember | 2.51 | 6.24 | 6.41 | 7.10 |
| manuscript | 2.34 | 4.24 | 4.43 | 7.76 |

## The tools' own switches (not changed; for the owner's list)

Measured the same way (rendered pixels, device scale 2, Off ring vs the surface just above the track), all 13 themes:
- `.transport-switch` (a jam's chord sheet, scene `jam`): **1.47 to 1.78:1**, fails 3:1 in every theme.
- `.session-mixswitch` (Paths, scene `paths-mix`): **1.39 to 1.85:1**, fails 3:1 in every theme.

## Side by side (built in `fw-shots/w3-polish/after/`, spec `tests/layout/settings-pass2-shots.spec.ts`)

Run with `YAMES_SHOT_DIR=<dir>`; the 412 pictures need `YAMES_BETA_PHONE_URL` = a harness served with
`YAMES_MOBILE=1 YAMES_CHANNEL=beta` (the suite's own servers make no test build).

What matches: every update row state (idle, checking, up to date, available, failed) at 1440 and 2560 in
Ember and Ivory, and at 412 (Android test build, Try again under the words): glyph, words, weight, tonal
button. The switch: Off ring, knob size and ink, On, focus ring, disabled, in Ember and Ivory.

Differences that stay, and why:
- Framing: About is Settings' last section, so the page cannot scroll it to the top as the mock does; the
  built shots show the end of Support above it. The card is wider in the built app (its real max width).
- Harness data, not design: version "1.2.1" (the mock says 0.9.3); the "Input off" chip (the mock's "Set up
  input" chip was dropped); in the harness "Open on my last tool" is On, so the keyboard ring is drawn on the
  last Off switch of General instead; General also shows Language and the action rows the mock left out.
- Disabled: no switch is disabled in the harness scenes, so `switch-off-contrast-disabled-*` marks General's
  first On and Off `aria-disabled` test-side to picture that look.
- The all-themes sheet is 13 shots of the real General card (`switch-off-contrast-allthemes-<theme>-1440.png`),
  not the mock's tiled sheet.

## Gates

- `npx tsc --noEmit`: clean.
- `npx vitest run src/settings src/containers/settings src/hooks src/containers/main-window src/i18n.test.ts src/test`:
  108 files, 2731 tests passed.
- `npx playwright test tests/layout/settings.spec.ts tests/layout/coach-settings.spec.ts tests/layout/settings-switch-contrast.spec.ts`:
  44 passed, clean first run (3 workers), no flakes.
- Shots: `settings-pass2-shots.spec.ts` 73 + 19 passed (the first run's two phone switch-group shots failed on
  a selector that assumed three switches in General on a phone; fixed and rerun).
