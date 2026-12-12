# Locale keys translated without a read-back

Since the owner's word of 2026-11-22 23:35 ("English first"): a new or changed sentence is written in
English with care and gets an English read; the other fourteen locales get a plain translation in the same
commit so the parity tests pass, with no read-back. Every such key is listed here (key, commit) for ONE batch
read at the end of a later wave. A wording defect that exists only in a language other than English is also
listed here, not fixed in a leg.

## Keys (namespace:key · commit · leg)

| key | commit | leg | English |
|---|---|---|---|
| `session:result.barMeasured` | 6e9513a8 | r24 | the accessible name of a marked cell on the result's strip ("Bar 2: held, measured") |
| `session:note.strip.measured` | 6e9513a8 | r24 | the strip heading's word after the bracket mark: "measured" |
| `session:session.paths.playedNoClean` (all plural forms) | bd37e917, a5395a53 | r25 | "{{count}} take. No clean tempo yet: it needs {{need}} bars in a row at the pass mark." |
| `session:session.paths.playedNoCleanBest` (all plural forms, new) | bd37e917, a5395a53 | r25 | "... it needs {{need}} bars in a row at the pass mark, your best is {{best}}." |
| `session:session.practice.playAlong` | c3a28c88 | beginner play-along | "Play along (ungraded)" |
| `session:session.practice.stopPlayAlong` | c3a28c88 | beginner play-along | "Stop play-along" |
| `session:session.practice.playAlongPlain` | pending | beginner play-along | "Play along" on an already ungraded Ready screen |
| `onboarding:onboarding.start.lead` (new, changed in fw-wizard 2) | pending | fw-wizard | "Pick one, or press Next to start with {{path}}." |
| `onboarding:onboarding.start.leadNext` (new, changed in fw-wizard 2) | pending | fw-wizard | "Pick one, or press Next to keep {{path}}." |
| `onboarding:onboarding.start.pathTitle` (new) | pending | fw-wizard 2 | "Choose a Path" (the title of the screen "Choose a Path yourself" opens) |
| `onboarding:onboarding.start.pathLead` (new) | pending | fw-wizard 2 | "Pick a track, then a Path." (the line under "Choose a Path"; "track" is the Paths screen's group: Foundations, Technique...) |
| `onboarding:onboarding.start.levelLead` (new) | pending | fw-wizard 2 | "Pick one, or press Next to start at {{level}}." |
| `onboarding:onboarding.start.allPaths` (new) | pending | fw-wizard | "Choose a Path yourself" |
| `onboarding:onboarding.welcome.look` (new) | pending | fw-wizard | "Theme: {{name}}" (the old `soundLook.themeHeading` + a colon) |
| `onboarding:onboarding.welcome.moreLooks` (moved) | pending | fw-wizard | "More themes in Settings" (the old `soundLook.moreThemes`, unchanged) |
| `onboarding:onboarding.welcome.setupMobile` (new) | pending | fw-wizard | "Set me up" (the old `welcome.setup` without its "(about two minutes)", on a phone) |
| `onboarding:onboarding.ready.lead` / `leadNext` (new) | pending | fw-wizard | "Your first/next Session is waiting on Today." (the first sentence of the old `ready.subtitle` / `subtitleNext` outside English) |
| `session:session.view.noRunway` (new) | pending | w3-neck | "This Exercise has no Runway" (the greyed Runway segment's tooltip on a theory Take) |
| `settings:settings.appearance.neck3d` (changed) | pending | w3-neck | "Realistic neck" (was "3D fretboard") |
| `settings:settings.appearance.neck3dHint` (changed) | pending | w3-neck | "Draws the neck in 3D. The flat neck is easier to read." |
| `settings:settings.appearance.neck3dModes.on` (new; `.auto` removed) | pending | w3-neck | "On" (the row is Off / On now, Off the default) |
| `session:session.practice.fretWord` (new) | pending | w3-neck mocks | "FRET" (leads the fret ruler under the flat neck) |
| `session:session.practice.legendEarlyLate` (new) | pending | w3-neck mocks | "early / late" (the key under the neck) |
| `session:session.practice.legendMissed` (new) | pending | w3-neck mocks | "missed" |
| `session:session.practice.legendFingersOpen` (new) | pending | w3-neck mocks | "1–4 on a dot = finger · 0 = open" (desktop key; the phone keeps `legendFingers`) |
| `session:session.practice.nextChord` (new) | pending | w3-neck mocks | "next: {{chord}}" (the tag at a chord change) |
| `session:session.practice.legendPlayed` (English changed) | pending | w3-neck mocks | "played" (was "just played"; other locales unchanged) |
| `settings:settings.devices.clickSound` (new) | pending | w3-setup | "Click sound" (the row in Settings › Devices; also the heading of the Session's Sound menu's sound list) |
| `settings:settings.devices.clickSoundHint` (new) | pending | w3-setup | "The click in Sessions and the tools." |
| `session:session.practice.notesAloud` (new) | pending | w3-setup | "Play the notes aloud" (the check item in the Session's Sound menu) |
| `session:session.practice.soundTitle` (changed) | pending | w3-setup | "The click sound, and whether Watch plays the notes aloud." (was "Watch plays the notes aloud. Off: it only lights them.") |
| `songs:songs.empty.what` (new) | pending | w3-setup | "Both are tab files. Most tab sites and many lesson books offer them as a download." (names no tab site in any locale: `emptyWhat.locale.test.ts`) |

Legs of the same night with no new or changed key: cpuchk, router, flaky.
| `onboarding:onboarding.coach.reasonNoLlm` (changed) | pending | w3-setup | "The coach works as it is in this build. Nothing to download." (the coach step's one line on a build with no model; the old text was never shown) |
| `onboarding:onboarding.ready.start` (changed) | pending | w3-setup | "Go to Today" (the phone's Ready button, which lands on Today; was "Go to my Session"; each locale no longer than its old one) |
| `onboarding:onboarding.ready.startSession` (new) | pending | w3-setup | "Start my Session" (the desktop's Ready button; it starts the first Session) |
| `onboarding:onboarding.audioInput.silent.otherSheet` (new) | pending | w3-setup | "Still nothing? Try another device in the list." (the header input sheet's last nothing-heard tip; the wizard keeps `silent.other`) |
| `shell:transport.inputDone` (new) | pending | w3-setup | "Done" (the header input sheet's button) |

## Completed read-backs

The November 25 read-back covered all 15 warm-up note-name labels from `726ddba9` in
the fourteen translated interfaces. Six Notebook examples now use the syllables the player
sees on the warm-up screen. The surrounding musical terminology stays in the player's
language. This was an agent review.

## Notes on other languages (not fixed)

- nl, pl, ru, tr, de, es, it render "the pass mark" in the two r25 keys with the word their existing strings
  use for it (the old "the bar" term of `cleanMeans`; German "Messlatte" is the glossary's term).
- zh-CN and zh-TW render "take" as 遍 in the r25 keys (as their neighbours do); fr uses "vous" (the existing
  register).
- r24's two keys were translated by the leg's own agent, plainly, not by a translator helper.
