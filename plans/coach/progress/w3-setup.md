# w3-setup: first-run wizard, click sound, input sheet, Songs line, Session at the top (2026-12-11/12)

Branch `w3-setup` from wave3@c102c7c8, wave3@b66aa488 (polish2) merged in (646db73936). Card #190. Designer-first:
mocks and panel in `fw-shots/w3-setup/mocks/` (NOTES-D.md, PANEL-D.md, NOTES-EF.md; DECISIONS sections at the end),
built shots in `fw-shots/w3-setup/after/` (E1, E2, F2 only; see "not run").

## Commits and verdicts
| Commit | Item | Verdict | Evidence |
|---|---|---|---|
| c9214ed86e | G Session opens at its top | FIXED: the shared content pane kept the Step page's scroll; layout effect in useTabRouting puts it to 0 before paint (not when returning from Settings) | useTabRouting.test.ts (fails reverted); session-top.spec.ts ran: phone 360/412 fail reverted, pass fixed |
| e594a9f07e | D card one height, footer fixed | FIXED: desktop-only `min(800px, 100%)` card, inner scroll + fade, `setFooter` hook, Ready 460 rule removed, disabled Next looks off | OnboardingWizard.test (footer look, Enter/→); wizard-desktop-frame.spec + calm rewrite NOT RUN |
| f23dd582b3 | D input fits 1440x900; Hear it work one slot; coach no-model line | FIXED | AudioInputStep.test (4), HearItWorkStep.test, CoachStep.test (each fail reverted); wizard-input-fit.spec NOT RUN |
| 000370d393, 847911d2dd, e75b6bc822 | D Ready: desktop "Start my Session" starts the first Session (Today if no plan); phone label "Go to Today" | FIXED | shell.parity, OnboardingWizard(.phone).test, startAfterWizard.test (fail reverted) |
| 37546cbad8 | D Hear it work idle dots (Ember) | FIXED | mock decision |
| 8c212724ac | E1 Click sound row, Settings › Devices (no preview: no audition IPC) | FIXED | DevicesSettingsSection.test, settingsSurface.test (fail reverted) |
| e984654e3e | E2 Session Sound button opens a menu (notes aloud + click sound), all inside WatchControls | FIXED | WatchControls.test (10), useWatch.test; listen.spec ran green (250/250 with settings, session, songs) |
| 51c815eede | F2 Songs: one line on what GP/MusicXML are; names no tab site | FIXED | SongsView.empty.test, emptyWhat.locale.test |
| 452d5fc030 | F1 "Input off" chip opens a short input sheet (InputSetupBody shared with W5) | FIXED | InputSetupSheet.test (14; listening restore, Escape fail reverted); input-sheet.spec NOT RUN |

Note: 8c212724ac also carries F1's MainWindow hunks (two agents in one tree); it builds only with 452d5fc030. Merge the branch whole.

## Gates
tsc clean; vitest for onboarding, settings, session/practice, main-window, songs, i18n, test: 156 files, 2762 tests green after the merge.
Layout: session-top and the E/F layout job (listen, session, settings, songs, songs-import: 250 passed) ran before the polish2 merge.
NOT RUN (DGX queue blocked behind #10068): firstrun, wizard-fit, wizard-desktop-calm, wizard-desktop-frame, wizard-input-fit,
input-sheet, phone-*, and the D/F1 built-vs-mock shots (w3-setup-d-shots / w3-setup-ef-shots specs, YAMES_SHOT_DIR). Relay: run on the RTX.

## Shared files touched
MainWindow.tsx (wizard finish + start-after-wizard effect, onSetUpInput -> sheet, Settings soundType props), SettingsView.tsx,
settings.css, songs.css, onboarding.css, onboarding-learning.css, src/shots/{main.tsx,scenarios.ts,mockIpc.ts}, locales
onboarding/shell/settings/session/songs (15), LOCALES-UNREAD.md, locale-keys.en.json, listen.spec.ts, wizard-mock-shots.spec.ts,
j01-new-player.mjs, useTabRouting.ts, SongsView.tsx (merged with polish2's phone body line). MainHeader.tsx and the Session call sites untouched.

## Final panel (one round): all six APPROVE. Follow-ups (non-blocking, card #190): input sheet focus trap; E2 menu at 1440
covers the header chips while open (open below / cap height); re-shoot f-songs-nosite-412 after the merge; the D/F1 shots above.
