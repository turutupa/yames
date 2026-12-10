# w3-polish: the final review panel's findings (branch `w3-polish`, 2026-12-10)

One commit per fix, each with a test that fails without it (proved by reverting the fix's source locally and running
the test: the failure is quoted below).

| # | Commit | What |
|---|---|---|
| 1 | `fix(wizard): a late chosen option no longer takes focus once the player has acted` | OnboardingWizard.tsx |
| 2 | `fix(settings): the rail looks again when a click's hold ends` | SettingsTimeline.tsx |
| 3 | `fix(phone): the header's Save is the mock's 34px square in a 44px tap box` | shell.css |
| 4 | `fix(settings): About's update button wears the tonal ink in light themes` | global.css |
| 5 | `fix(wizard): the Coach privacy line runs the card's width in every theme` | onboarding.css |
| 6 | (no commit) | the copy is kept; see below |
| 7 | `fix(songs): only the idle Whole song chip takes the disabled tokens` | tools-chrome.css |
| 8 | `fix(songs): the empty title is balanced, so "have" is not alone at 412` | songs.css |
| 9 | `fix(settings): on a touch screen a switch's keyboard ring rings the track` | chrome.css |
| 10 | `test(shots): the jam-band pictures wait for the first-visit hint` | polish-shots.spec.ts |

Shared files touched: `src/styles/shell.css` (the phone `.preset-save-btn` block only), `src/styles/global.css`
(one class added to the light-theme `:not()` list), `src/styles/chrome.css` (the coarse-pointer switch block),
`src/styles/tools-chrome.css` (the `.songs-chip:disabled` selector), `src/styles/songs.css` (`.songs-empty-title`),
`src/styles/onboarding.css` (`.onboarding-coach-privacy > span`).

## 1. Wizard focus-follow

The MutationObserver now ends on the first `keydown` or `pointerdown` after placement (capture listeners on
`document`, removed with it). Unit tests (OnboardingWizard.test.tsx): a stub step with a `<summary>` and a button
that turns `aria-pressed` late: after Enter on the summary focus stays (fails without the fix); the Coach step with
Enter pressed before the cards arrive keeps focus where it was (fails without); with the player idle, the late
option still takes focus (passes either way, guards the intended case; the existing Coach test also still passes).

## 2. Settings rail

`releaseHold` runs `update()` once when a hold ends. `update` keeps the last clicked index (new `clickedRef`) only
while that section's top is between the view top and the 30 % line, or the sheet is at its end with it visible;
else the computed section. Test (settings.spec.ts "a click followed by scrolling on…"): click tick 1, and once the
smooth scroll moves, scroll on with a smooth `scrollBy(2400)`. Without the fix: lit 1, expected 3.
Headless Chromium lets the click's smooth scroll swallow `page.mouse.wheel` deltas (tried: the sheet ended at the
clicked section), so the onward scroll is a smooth scrollBy, which gives the same events (scroll steps, one
scrollend, all during the hold).

## 3. Phone Save

`.main-window.is-mobile .preset-save-btn`: 34x34, radius 10, `margin: 5px` (the bar's layout keeps its 44), and
`::before { inset: -6px }` (from the padding box, so 5px past the 1px border: a 44px hit box). Desktop rules
untouched. Test (phone-header.spec.ts): painted 34x34, radius 10, `elementFromPoint` 4.5px outside each side hits
the button. Without the fix: painted width 44.

## 4. About's update button in light themes

`.update-check-btn` added to the `:not()` list beside `.update-available-btn`. The rule's specificity is unchanged
(its heaviest argument is still `.toggle-btn.active`), so nothing else moves. Test (settings.spec.ts): in ivory the
button's colour equals `--btn-tint-ink` and the tonal `.setting-row > .toggle-btn` neighbours'. Without the fix:
rgb(44,36,22) against rgb(94,68,5).

Seen while measuring, not changed (outside the brief): in ivory the same light-theme rule also gives text-primary
to `.input-test-btn`, `.midi-refresh-btn`, `.coach-download-btn` (incl. "Remove", dark ink on the dark accent fill
rgb(114,82,7)) and `.hotkey-defaults-btn`, which chrome.css means to be tonal or filled.

## 5. Coach privacy line

The span takes the row (`flex: 1 1 auto; min-width: 0`) and wraps with `text-wrap: pretty` instead of `balance`.
In Ember the text is 490px in 480, so it needs two lines; balanced they were 231 and 257px. Test
(wizard-desktop-calm.spec.ts, the coach scenes): the line's right edge is the cards' right edge, one line when its
natural width fits, else the first line fills at least 80 % of the width. Without the fix: Ember 231 < 384.

## 6. Hands-free device line: kept

The new line ("A MIDI footswitch or a gamepad works too: map it in Settings → Hotkeys.") is true; the proposed
"…any time and Yames offers to map it" is not, for the gamepad:
- MIDI: the app-wide `midi-plugged` hint (useAppHints.ts, triggers.ts `shouldHintMidiPlugged`) appears once, when a
  device is present and nothing is mapped. Its action is "Open Hotkeys", i.e. the trip to Settings → Hotkeys
  (MainWindow `onOpenHotkeys`). The offer exists, and it points to the place the line names.
- Gamepad: nothing outside the wizard offers anything. `useGamepad` only dispatches buttons that are already bound;
  no hint or prompt for an unmapped pad.
- On the Hands-free step itself, a device that turns up while the step is open gets its own block with a Map
  button (HandsFreeStep.tsx 313+), as before; the line only shows while nothing is plugged in.

## 7. `.songs-chip:disabled`

Narrowed to `.songs-chip.songs-portion-clear:disabled` (and `:hover`). songs.spec.ts: the Whole song test is
unchanged and green, plus another songs chip (`songs-track-chip`), disabled in the page, keeps its fill. Without the
fix it took the disabled tokens.

## 8. Songs empty title

`text-wrap: balance` on `.songs-empty-title`. Test (songs.spec.ts, phone): no line of the title is a single word.
Without the fix: ["Bring in a song you already", "have"].

## 9. Phone switch focus ring

In `(pointer: coarse)`: the button's `:focus-visible` outline is none and `.setting-switch:focus-visible
.setting-switch-track` gets 2px solid accent, offset 2. Test (settings-switch-contrast.spec.ts, phone project):
keyboard-focused switch, the button's outline style none, the track's 2px/2px/accent. Without the fix: the
button's outline "solid".

## 10. Ember jam-band shots

The hint is claimed in every theme (checked by logging the hint slot), but HintCard closes on any click outside it,
and the harness presses Play once the jam is in: a hint that lands before that press is gone. It was a race, not
the theme (an isolated run showed it in Ember and not in Obsidian). polish-shots.spec.ts now rebuilds the jam scene
until the hint is on screen (at most 6 tries) and asserts it.

## Gates (final state, through the queue)

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 586 files passed, 1 skipped; 54895 tests passed, 20 skipped. (A first run at load ~100 had 3
  files fail with two "[vitest-worker]: Timeout calling onTaskUpdate" errors; the re-run, same tree, was clean.)
- The 22-file layout set, `--workers=3`: 864 passed (the 859 from before plus the five new tests).
- Re-captured into `fw-shots/w3-polish/after/`: wizard-mock-shots `wiz-coach|wiz-handsfree` (20), polish-shots
  "the fixes, built" (6: jam-band ember now with the hint, ph-toolname, songs-pick 412), settings-pass2-shots
  `update-failed-*-ivory` desktop (10).
