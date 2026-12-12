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
| `session:session.progress.statSessionMinutes` (new) | pending | w3-sizes I.3 | "Minutes in Sessions" (Progress's first tile, under 120 min) |
| `session:session.progress.statSessionTime` (new) | pending | w3-sizes I.3 | "In Sessions" (the same label from 120 min, when the number reads in hours) |
| `session:session.progress.statTakeTimeOf` (new) | pending | w3-sizes I.3 | "{{time}} of it in Takes" (the line under it; tr "{{time}} denemelerde" and ja "うちテイク {{time}}" drop "of it" and need a translator's check) |
| `session:session.progress.duration` (new) | pending | w3-sizes I.3 | "{{h}} h {{m}} min" (hours from 120 min, on the tile, its line and the week foot) |
| `session:session.progress.minutes` (new) | pending | w3-sizes I.3 | "{{minutes}} min" (copied from each locale's `session.today.minutes`) |
| `companion:companion.weekly.foot` / `footLeftOut` (changed) | pending | w3-sizes I.3 | "That week: Sessions {{sessions}} ({{sessionTime}}) · Takes {{takes}} ({{takeTime}})" (was "... · Minutes {{minutes}}"; zh uses full-width brackets after 次) |
| `songs:songs.view.fit` (new) | pending | w3-sizes I.1 | "Fit" (the Songs head chip between − and +; off fit it reads "Fit +3" / "Fit −1", the number appended in code) |
| `songs:songs.view.fitNote` (new) | pending | w3-sizes I.1 | "Fit the tab to the stage (Ctrl/⌘ + wheel over the music steps it)" (the Fit chip's tooltip) |
| `settings:settings.devices.clickSound` (new) | pending | w3-setup | "Click sound" (the row in Settings › Devices; also the heading of the Session's Sound menu's sound list) |
| `settings:settings.devices.clickSoundHint` (new) | pending | w3-setup | "The click in Sessions and the tools." |
| `session:session.practice.notesAloud` (new) | pending | w3-setup | "Play the notes aloud" (the check item in the Session's Sound menu) |
| `session:session.practice.soundTitle` (changed) | pending | w3-setup | "The click sound, and whether Watch plays the notes aloud." (was "Watch plays the notes aloud. Off: it only lights them.") |
| `songs:songs.empty.what` (new) | pending | w3-setup | "Both are tab files. Most tab sites and many lesson books offer them as a download." (names no tab site in any locale: `emptyWhat.locale.test.ts`) |
| `session:session.paths.subscribe` (changed) | 288277f1 | w3-polish2 | "Add to my Paths" (the Path page's button) |
| `session:session.paths.unsubscribe` (changed) | 288277f1 | w3-polish2 | "Remove from my Paths" (a quiet link-style button beside "✓ In my Paths") |
| `session:session.paths.subscribed` (changed) | 288277f1 | w3-polish2 | "In my Paths" (the state on the Path page, the list card's tag) |
| `session:session.paths.subscribeHow` (changed) | 288277f1 | w3-polish2 | "Today plans from your Paths. You can have up to {{cap}}." |
| `session:session.paths.subscribeCap` (changed) | 288277f1 | w3-polish2 | "You can have up to {{cap}} Paths in this test. Remove one first; its history stays." |
| `session:session.paths.unsubscribedNote` (changed) | 288277f1 | w3-polish2 | "Not in your Paths now. Your history is kept; add it again any time." |
| `session:session.paths.levelSubscribed` (changed) | 288277f1 | w3-polish2 | "In my Paths · starting at Step {{n}}" |
| `session:session.paths.openStepPage` (new) | 288277f1 | w3-polish2 | "Open Step {{n}}" (the Path page's button and the list's Continue when there is nothing to play) |
| `session:session.edge.start` / `session.edge.kick` (changed) | 288277f1 | w3-polish2 | "Push the tempo" |
| `session:session.edge.offerTitle` (changed) | 288277f1 | w3-polish2 | "Push the tempo from here" |
| `session:session.edge.reached` (changed) | 288277f1 | w3-polish2 | "Top clean tempo so far: {{bpm}} BPM" |
| `session:session.edge.done` (changed) | 288277f1 | w3-polish2 | "Your top clean tempo today: {{bpm}} BPM" |
| `session:session.edge.recap` (changed) | 288277f1 | w3-polish2 | "Top clean tempo" |
| `session:session.paths.testOut` (changed) | 288277f1 | w3-polish2 | "Skip by testing out" (the Step page's button) |
| `session:session.today.reason.warmUpClean` (English changed) | 288277f1 | w3-polish2 | "Easy, under your clean tempo of {{clean}}. Nothing's graded." (other locales already said "clean tempo"; unchanged) |
| `session:session.today.reason.backEased` (English changed) | 288277f1 | w3-polish2 | "{{days}} days off, so we ease back in under your clean tempo of {{clean}}." (other locales unchanged) |
| `session:session.today.reason.nextInStep` (changed) | 288277f1 | w3-polish2 | "Next in “{{step}}”." (each locale's own quotes; ru unchanged, it had «») |
| `session:session.today.reason.reviewDueLeft` (changed) | 288277f1 | w3-polish2 | "Unfinished from “{{step}}”. Worth tidying up." (ru unchanged) |
| `session:session.today.mineRemoveLabel` (new) | 288277f1 | w3-polish2 | "Remove {{title}} from today. It stays in My exercises." (accessible name of the YOUR EXERCISE row's Remove) |
| `session:session.today.mineRemoved` (new) | 288277f1 | w3-polish2 | "Taken off today. It stays in My exercises." (the receipt, with Undo) |
| `help:help.entry.screen.path` (changed) | 288277f1 | w3-polish2 | "…with the button that plays the next Exercise of your Step… and Add to my Paths puts it in Today's plan…" |
| `help:help.entry.screen.today` (changed) | 288277f1 | w3-polish2 | "Today builds your Session from your Paths… when you have more than one Path…" |
| `help:help.entry.word.benchmark` (changed) | 288277f1 | w3-polish2 | "…counted from the day you add the Path…" |
| `help:help.entry.screen.step` (changed) | 288277f1 | w3-polish2 | "…and Push the tempo raises it bit by bit while you stay clean, once you have played it…" |
| `coachTools:coachTools.receipt.followPath` (changed) | 288277f1 | w3-polish2 | "Added {{path}} to your Paths" |
| `coachTools:coachTools.receipt.followPathLevel` (changed) | 288277f1 | w3-polish2 | "Added {{path}} to your Paths, from {{level}}" |
| `coachTools:coachTools.propose.followPath` / `coachTools.choice.followPath` (changed) | 288277f1 | w3-polish2 | "Add {{path}} to my Paths" |
| `coachTools:coachTools.propose.followPathLevel` (changed) | 288277f1 | w3-polish2 | "Add {{path}} to my Paths, from {{level}}" |
| `coachTools:coachTools.verb.follow` (changed) | 288277f1 | w3-polish2 | "Add it to my Paths" |
| `coachTools:coachTools.why.notNow.notFollowed` (changed) | 288277f1 | w3-polish2 | "{{path}} isn't in your Paths." |
| `coachTools:coachTools.why.notNow.following` (changed) | 288277f1 | w3-polish2 | "{{path}} is in your Paths already." |
| `coachTools:coachTools.why.refused.cap` (changed) | 288277f1 | w3-polish2 | "You have {{cap}} Paths, the most there can be. Remove one on its page first." |
| `coachTools:coachTools.yours.unfollowing` (changed) | 288277f1 | w3-polish2 | "That one is yours. The coach never takes a Path out of your Paths. Remove it on its page in Paths." |
| `coachTools:coachTools.verb.findEdge` (changed) | 288277f1 | w3-polish2 | "Push the tempo" |
| `coachTools:coachTools.receipt.findEdge` (changed) | 288277f1 | w3-polish2 | "Pushing the tempo on {{title}}" |
| `coachTools:coachTools.propose.findEdge` / `findEdgeNoBpm` (changed) | 288277f1 | w3-polish2 | "Push the tempo on {{title}} ({{path}} · Step {{step}}), from {{bpm}} BPM" / without the tempo |
| `coachTools:coachTools.verb.testOut` (changed) | 288277f1 | w3-polish2 | "Skip by testing out" |
| `companion:companion.weekly.say.held` (changed, `{{sessions}}` dropped) | 288277f1 | w3-polish2 | "No clean tempo moved that week." |
| `companion:companion.weekly.allTime` (new) | 288277f1 | w3-polish2 | "All time" (the kicker over Progress's three tiles) |
| `shell:transport.inputNamed` (new) | 1e45fd9e24 | w3-polish2 | "Input: {{name}}" (the header's input chip outside a Session: tooltip and accessible name) |
| `drill:drill.stepBar` (changed) | 882b3abcc5 | w3-polish2 | "Tempo {{step}} of {{total}} · Bar {{bar}}/{{bars}}" (Drill's live readout, linear or zigzag run; `{{total}}` added) |
| `drill:drill.tempoBar` (new) | 882b3abcc5 | w3-polish2 | "Tempo {{step}} · Bar {{bar}}/{{bars}}" (Drill's live readout, Round trip or Adaptive run) |
| `drill:drill.runStats` (changed) | 882b3abcc5 | w3-polish2 | "{{steps}} tempos · {{bars}} bars · {{time}}" (the plan's size, top right) |
| `drill:drill.cyclic` (changed) | 882b3abcc5 | w3-polish2 | "Round trip" (the plan's Options and the transport's loop switch; fr unchanged, already "Aller-retour") |
| `zen:zen.rampStep` (changed) | 882b3abcc5 | w3-polish2 | "Tempo {{step}}" (Zen on the Drill, Round trip or Adaptive run) |
| `zen:zen.rampStepOf` (new) | 882b3abcc5 | w3-polish2 | "Tempo {{step}} of {{total}}" (Zen on the Drill, linear or zigzag run) |
| `songs:songs.empty.bodyMobile` (new) | 882b3abcc5 | w3-polish2 | "Open a Guitar Pro or MusicXML file and Yames shows you the tab, keeps time, and follows where you are." (phone's empty Songs screen) |
| `settings:settings.about.failed` (removed) | f1a36c32 | w3-polish2 | "Check failed" (About, after a failed install; now settings.about.betaFailed) |
| `settings:settings.coach.brainHint` (changed) | f677e91e | w3-polish2 | "Standard and Studio put the tools' Listen notes in their own words, on this computer. A Session's notes and Ask's answers stay the same." (Settings → Practice coach → Coach model) |
| `settings:settings.coach.groups.suggestions` (changed) | f677e91e | w3-polish2 | "Nudges" (Settings → Practice coach, the group over Suggestions and Practice reminder) |
| `help:help.entry.screen.step` (changed again) | 9456c6df3d | w3-polish2 | "…or Skip by testing out tries each one you haven't passed in a single Take…" (the Step help now names the button by its label, `session.paths.testOut`, in each locale; ru quotes it in «» because the label has a comma) |
| `ask:ask.card.pointer.lead` (new) | pending | w3-askoff | "Closest match in your Paths:" (model off: the line above the pointer card) |
| `ask:ask.card.pointer.also` (new) | pending | w3-askoff | "Also:" (above the pointer's other matches) |
| `ask:ask.card.pointer.openStep` (new) | pending | w3-askoff | "Open this Step" (the pointer card's button) |
| `ask:ask.card.pointer.openPath` (new) | pending | w3-askoff | "Open this Path" |
| `help:help.ui.reply.off` (new) | pending | w3-askoff | "No match for that. Try a topic from your Paths, like “{{topic}}”, or one of the buttons below." |
| `help:help.ui.reply.offSession` (new) | pending | w3-askoff | "No match for that. Try a topic from your Paths, like “{{topic}}”, a tempo, like “{{bpm}} bpm”, or one of the buttons below." |
| `help:help.ui.reply.offPlain` (new) | pending | w3-askoff | "No match for that. Try one of the buttons below." |
| `help:help.ui.reply.offModelHint` (new) | pending | w3-askoff | "For anything else, turn on the coach model at the bottom of this panel." |
| `coachTools:coachTools.why.notNow.tempoRange` (new) | pending | w3-askoff | "This Exercise goes from {{min}} to {{max}} BPM." |
| `coachTools:coachTools.why.loopWraps` (new, all plural forms; count is 2 or more) | pending | w3-askoff | "This Exercise is {{count}} bars long, so bar {{asked}} is bar {{bar}} again." |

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

- de: the Progress week footer says "Diese Woche" for "That week" (`de/companion.json`, older than wave 3; seen by w3-polish, not fixed in w3-polish2).
- ru: "Nudges" (`settings.coach.groups.suggestions`, `ru/settings.json` 155) is «Подсказки», which clashes with the same card's tier lines «Подсказки во время игры» (in-play tips), the heading-vs-row clash w3-polish2 item 11 set out to remove. A reader could pick «Напоминания» or «Подталкивания» (final panel, tech #7; not fixed).
