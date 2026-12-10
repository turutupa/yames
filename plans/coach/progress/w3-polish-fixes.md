# w3-polish-b: the approved friction fixes (2026-12-10)

Branch `w3-polish-b` from `7456ff2094`. Spec: `fw-shots/w3-polish/mocks/NOTES.md`, overridden by `DECISIONS.md`.
Built pictures: `fw-shots/w3-polish/after/<fix-id>-<state>-<width>-<theme>.png` (412 phone build, 1440x900, 2560x1440;
ember and ivory), from `tests/layout/polish-shots.spec.ts -g "the fixes, built"` with `YAMES_SHOT_DIR`.

Every fix is its own commit, with a test that fails without it. Proof: the unit tests were run with the fix's
source reverse-applied (`git diff C^ C -- <src> | git apply -R`, test, restore). The layout tests were run on a
worktree of the base commit with this branch's specs (all 13 failed, each on the assertion the fix answers).

| # | Fix | Commit(s) | Files | Test (fails without) |
|---|---|---|---|---|
| 1 | ph-toolname | 36e1a84cc1, df96565afe, 49024dbc3f (tests) | `PresetSaveBar.tsx`, `shell.css`, `shell.json` x15 (retire `presets.unsaved`), `localeKeys.test.ts` | `PresetSaveBar.phone.test.tsx`; `phone-header.spec.ts` "says what is on the stage" (base: "Unsaved") |
| 2 | ph-ask-songs | 6730c386b0 | `ask.css` (`.is-mobile` only) | `ask.spec.ts` "the Songs bar keeps the word Ask" (base: label 1 px wide) |
| 3 | ph-step-purpose | 84830a1744 | `session.css`, `PathsView.tsx` (no `title` on the phone) | `phone-learning.spec.ts` "each exercise's purpose shows whole" (base: 6 purposes cut) |
| 4 | ph-coach-tiers | bea0c2ff74 | `CoachSettingsGroups.tsx` | `CoachSettingsPhone.test.tsx`; `coach-settings.spec.ts` phone case |
| 5 | settings-rail | 2a705cf38e | `SettingsTimeline.tsx` | `settings.spec.ts` "the clicked section is the lit one after the scroll" (base: 6 clicks lit another section) |
| 6 | nb-heading | f67e852304 | `Notebook.tsx`, `ask.css` (dead `.nb-question`), `notebook.json` x15 (retire `notebook.ui.goalQuestion`), `localeKeys.test.ts` | `Notebook.test.tsx` (the offer starts with the hint) |
| 7 | ask-model-chip | 03ec06724a, ea02daead1 | `CoachModelSelector.tsx` (`labelled` prop, `Trans`), `AskPanel.tsx`, `coach-model.css`, `coach.json` x15 (new `coachModel.chip`) | `AskPanel.test.tsx` "the foot's model chip says what it is" |
| 8 | jam-band | 5d972d8b88 | `BandLanes.tsx`, `jam.css`, `jam.json` x15 (retire `jam.band.lead`), `onboarding.json` x15 (ONLY `onboarding.hints.jamSheets.body`), `localeKeys.test.ts` | `jamSheetsHint.test.ts`; `jam.spec.ts` "THE BAND alone" |
| 9 | songs-whole | a9e361d390 | `tools-chrome.css` | `songs.spec.ts` "draws the idle Whole song chip as a disabled button" (ember, ivory) |
| 10 | songs-pick | 761c4b053d | `SongsView.tsx`, `songs.json` x15 (new `songs.empty.titlePick`) | `songs.spec.ts` "with songs in the library, the title says to pick one" |
| 11 | today-tools-link | b0cd260f74, 79815a9a64 | `session.css` | `today-line.spec.ts` "Here for the tools? on one line" at 1440, 1440 coarse, 412 (base: 13.5 px link) |
| 12 | sound-chip | 2b0cbedbe8 | `MainWindow.tsx` (one prop) | `songs-room.spec.ts` "click-sound picker on Metronome and Drill only" (base: on Jam) |
| 13 | copy (week footer order) | 911d6ee2cc | `companion.json` x15 | `companionFoot.test.ts`; `CompanionCard.test.tsx` |

## Per fix

1. **ph-toolname.** On a phone with nothing saved the bar shows `shell nav.metronome` / `nav.drill` (class
   `preset-active-name--tool`, heading ink, 19 px, `title` = the name). Desktop keeps "Unsaved metronome".
   `presets.unsaved` is retired (15 locales, DELIBERATELY_REMOVED). The phone-header long-name checks now start from
   the tool name. **Left:** at 360 px "Metronome" ellipsizes even in English: the bar's left half is 99 px there,
   the name is 74 and Save's tap box 44. At 390 and up it is whole (the mock is 412, where it matches). Fitting it at
   360 means shrinking the right-hand chips, which this leg does not own. The name is in `title`.
2. **ph-ask-songs.** `.main-window.is-mobile .main-header .header-ask .context-chip-label` un-hides the word over
   shell.css's mode-bar rule. Desktop Songs 1024-1439 is unchanged.
3. **ph-step-purpose.** The two-line clamp is `.main-window:not(.is-mobile)` only; the phone drops the tooltip.
4. **ph-coach-tiers.** `PhoneAnswers` is the `CoachAnswersLine` alone; three imports went with the list.
5. **settings-rail.** A click holds its tick until `scrollend` (600 ms of quiet as the fallback, and 600 ms for a
   click that scrolls nothing); an update queued by the scroll's last step is cancelled at the release. Between
   clicks: the last section whose top is above 30 % of the view, or the last section at the sheet's end. The 2560
   anchoring is not done (sizing leg).
6. **nb-heading.** The question line is gone; the hint follows the kicker.
7. **ask-model-chip.** `CoachModelSelector labelled` on the desktop dock's foot only: "Coach model: Off" through one
   key, `coachModel.chip` = `<k>{{label}}:</k> {{choice}}` (fr `" :"`, ja/zh `"："`), rendered with `Trans` so the
   label is the quiet half (500, `--text-muted`) and no string is concatenated. Off's hollow ring shows when labelled.
   The phone sheet's head is unchanged (`ask.spec.ts` phone case passes).
8. **jam-band.** The lead span and its CSS are gone. The hint is "Set up changes the band; Cheat sheet has the
   chords." in 15 locales, each naming the buttons by their labels (`jam.sheet.setUp`, `jam.cheat.label`; ru and tr
   decline "Шпаргалке" / "Kopya kâğıdında"). onboarding.json: one line per locale, that key only.
9. **songs-whole.** `.songs-chip:disabled` (and `:hover`) in tools-chrome.css: `--btn-disabled-bg/-ink`, no ring,
   default cursor.
10. **songs-pick.** The count is `session.songFiles.length`, the library list SongsView already receives through
    `session`. **Deviation:** the brief said to pass the count from MainWindow; this reads the same list without a
    second edit in the shared MainWindow.tsx. Phone and an empty library keep "Bring in a song you already have".
11. **today-tools-link.** `.session-page .session-footnote.session-today-tools .session-link` (one class more than the
    footnote's rule, so it wins on every pointer, coarse included): `font-size: inherit; line-height: inherit;
    min-height: 0; padding: 0`, and `column-gap: 0.3em` (a word space) on the line. The phone's `.is-mobile` rule
    still wins: the link keeps its 44 px box, centred on the line.
12. **sound-chip.** `soundPicker={view === "beat" || view === "drill"}` (MainWindow.tsx 2743-2744).
13. **copy.** `companion.weekly.foot` / `footLeftOut`: Sessions · Takes · Minutes, "Minutes" capitalised in English;
    the other locales keep their own casing. The BPM and "Next in" lines were dropped by the panel.

## Mock vs built (the changed element at each width and theme)

Matched, after two small corrections found side by side: the chip's gap after "Coach model:" (3 px added) and the
gap between "Here for the tools?" and "Open Tools" on the desktop (10 px flex gap down to a word space).

Differences that stay, on purpose:
- **ph-toolname at 360:** ellipsizes (see above). At 412 it matches.
- **nb-heading 412:** the mock draws "Coach model: Off" at the sheet's foot; per DECISIONS the phone keeps its
  selector in the head, unchanged.
- **ask-model-chip `ready`:** not built: the shot harness has no scene with a model loaded. The labelled chip
  renders the same template with "Standard model" and the existing "ready" state word.
- **songs-whole, Ivory:** the chips' labels are 600 in the app and lighter in the mock; the disabled chip's
  colours are identical to the mock's (same tokens, sampled).
- **Backgrounds** (Settings column width, Jam controls, Step page tab preview, Today rows, the input chip saying
  "Input off" where the mocks say "Set up input", ph-input being dropped): the mocks' backgrounds are not specs.
- **settings-rail 2560:** the rail stays at the window's edge (anchoring dropped by the panel).

## Gates

- `npx tsc --noEmit`: 0.
- `npx vitest run`: 581 files passed, 5 failed: all in `src/containers/session/hooks/useSessionRun.*` (timing
  waits under the machine's load). The same family fails on the untouched base `7456ff2094` run beside it (6 files),
  and none of those files or their subjects is touched here.
- Layout (the 17 named specs, 569 tests): 557 passed on the first run; the 12 failures were 30 s timeouts in
  `ask.spec.ts` (the run's first, cold tests), one session-polish ru case, and two of mine (a slow three-scene test,
  and the phone songs-pick case asking for a scene that needs the desktop's library rail). Fixed the two; the rerun of
  ask, phone-header, session-polish and songs: 52 passed. The session-polish ru case and the Ask dock also pass on base.
- After the two gap corrections: today-line, ask, coach-model and session-polish 90/90 passed; tsc 0; the pictures
  re-taken (`after/`), both corrections now match their mocks in Ember and Ivory.

## Shared files touched
- `src/containers/main-window/MainWindow.tsx`: lines 2743-2744 only (the `soundPicker` prop and its comment).
- `src/locales/*/onboarding.json`: only `onboarding.hints.jamSheets.body`, one line per locale.
- `src/test/parity/localeKeys.test.ts`: three entries appended at the end of DELIBERATELY_REMOVED
  (`presets.unsaved`, `notebook.ui.goalQuestion`, `jam.band.lead`); the wizard leg appends there too, so expect a
  trivial conflict at the list's end.
