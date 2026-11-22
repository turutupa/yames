# Leg inst2: the instrument question, the relay's three answers

Brief: `plans/tasks/coach/NEXT-LEGS-s8.md` "inst2" (OWNER-UPDATES 2026-11-21 ~15:45). Branch `coach-inst2`,
logs and pictures `/tmp/coach-inst2/`. Stands on inst1 / inst1b / inst1c; keeps what their reviews fixed (a
failed read of the store writes nothing over a stored choice; an untouched Next is not a pick).

## Item 3 first: what reads the difference between electric and acoustic guitar

Searched every reader of the stored instrument id (`electric-guitar` / `acoustic-guitar`) in `src/` and
`src-tauri/src/` (tests left out). Settings → Devices and W1 already offer the two guitars as two ids.

| Where | What differs between `electric-guitar` and `acoustic-guitar` | Seen or heard by the player? |
|---|---|---|
| `src-tauri/src/instrument.rs` `profile()` (pushed by `set_instrument` on every write) | The onset detector and the matcher: refractory floor 40 vs 50 ms, cluster window 20 vs 25 ms, `max_onsets_per_beat` 3 vs 4 (the tremolo cap, `timing::onsets_per_quarter_cap`), spectral weights mid vs mid-high. Score weights and vocabulary are the same. | **Yes**: which notes are heard, counted and matched, so the timing figures and the grades a Take gets. |
| `commands.rs` calibration cache | The input delay is cached per instrument and device: a switch starts without one. | Yes, indirectly (the first Takes after a switch). |
| `src/session/listenDemo.ts` `listenProgram` | The Listen / Hear-bar demo plays GM 25 (steel acoustic) vs 27 (clean electric). | **Yes**: a different sound. |
| `src/hooks/useSession.ts` `coachInstrumentLabel` / `vocab` | The coach's prompts say "acoustic guitar" vs "electric guitar"; the template vocabulary id differs (`templates.ts` has both). | Yes: the model's wording and the template catalogue's lines. |
| `src/components/MetronomeIcons.tsx` | A different icon (W1's cards, Settings). | Yes (a picture). |
| `src/coach/reminder.ts`, `jam/lineup.ts`, `JamView.tsx` (`neckFor`), `JamSetupSheet.tsx`, `AudioInputStep.tsx` `GUIDED_INSTRUMENTS`, `constants/instruments.ts` `isGuitar` | Treat both the same. | No. |

**Conclusion: something a player hears and sees depends on it** (what the tools hear and score, the demo's
voice). Per the brief, item 3 stops at this list: the owner's call. Nothing changed for item 3: no question
added (none was asked for), "Guitar" in the question still stores `electric-guitar` as inst1 built it (its
receipt says so), the wizard keeps its two guitar cards, nothing migrated.

## Item 1: Bass on W1

- `constants/instruments.ts` `FIRST_RUN_INSTRUMENTS` (electric, acoustic, bass) and `isFirstRunInstrument`;
  `InstrumentPickerGrid` defaults to it; two or three cards are the large `is-pair` cards with
  `--picker-columns` (3 in a row on a computer, stacked under 480 px, same size).
- `InstrumentStep`: a re-run of a bass player preselects Bass; "keep current" only for drums / piano / other.
  A press on Bass then Next calls the wizard's `setInstrument("bass", true)` = MainWindow's
  `applyInstrument`, the same applier the question's Bass goes through (store `instrument` + `instrumentPicked`,
  `set_instrument`, the published choice), so everything the inst1c receipt lists follows. An untouched Next
  is still the fallback (`picked: false`); a failed read still stages nothing.
- Strings changed (en, then 14 locales): `instrumentPicker.title` "What do you play?", `otherInstruments`
  "Drums or piano? ...", `keepCurrent` / `unreadable` "one above" instead of "a guitar".
- Tests: `OnboardingWizard.test` (three cards, order, Bass + Next = `("bass", true)`, a bass re-run),
  `shell.parity` "W1's Bass, then Next, stores the bass as picked and pushes it to the tools";
  layout `firstrun.spec` (three in a row, same size, names whole at 1194 and 620; stacked at 420).

## Item 2: "Not now"

- Stored in `coach.cards` as the kind `instrumentAsk` (`{ dismissed, lastDismissed }`: how many times,
  when): no new store key, so no parity-manifest change. Not in `CARD_KINDS` / the budget order, so
  Suggestions' On does not lift it and "Only when I ask" does not govern it (it is not a proactive card).
- `store.ts`: `cardQuietOver` (pure: fails closed unless `coach.cards` is "read"; no record = never pressed;
  seven days after one press; never after two), `withCardRestored` / `saveCardRestored` (the Undo: the record
  back exactly as before the press; refused before the load or when unreadable).
- `instrumentChoice.ts`: `instrumentAskMayShowToday`, `notNowInstrumentAsk(now)` (refused while held, before
  the load, unless the question is owed and Today may ask; writes only the card record, nothing about the
  instrument), `undoInstrumentNotNow` (only while the record is the one the press left).
- `InstrumentAsk`: with `now` (Today passes the reminder's clock) it reads the coach store, offers "Not now"
  (`.instrument-ask-later`, quieter, same size) and honours the record; the receipt says
  `notNowHidden` / `notNowForGood` with Undo; a hold retires the Undo. Without `now` (Settings → Coach) it
  asks whenever owed, no "Not now".
- Tests: `InstrumentAsk.notNow.test.tsx` (16: the rule, no write without a press, before load, unreadable,
  what is written and kept, during a Take, the seven days and the second press, both Undos, a failed save);
  layout `reminder.spec` (Today 1440 / 1024 and phone 360: "Not now" fits, same height, receipt fits,
  Settings shows no "Not now").

## Locales and pictures

- 14 locales: two sonnet translators, two sonnet second readers (changed: fr "Plus demandé" → "Pas redemandé"
  / "Ce n'est plus demandé" (ambiguous "plus"), it "comunque" → "anche"; ja / zh-CN / zh-TW name the Today
  screen in quotes, as their `reminder.hint` does). Native read wanted: ja 「今日」画面, ko 나중에, pl first person
  "nie pytamy".
- Pictures (`/tmp/coach-inst2/shots/before|after/`): W1 `w1-1194.png`, `w1-420.png` (after also `w1-620.png`);
  the question `inst1-phone-today-ask.png` before/after, `inst2-today-ask-1440.png`,
  `inst2-today-not-now-1024.png`, `inst2-phone-today-not-now.png`. On a 360 px phone "Not now" wraps to its own
  line under the two answers.
- DGX checks on 4a588d59: tsc 0 (job 1999); nine named vitest files 362 passed (2000); layout firstrun +
  reminder 0 (2007).

## Gates (RTX, commit 00157daa, `--shards 2`)

tsc PASS; vitest PASS (52353 passed, 10 skipped); build PASS; layout `reminder today-line firstrun
coach-settings settings short-window phone-learning` PASS (190 + 190).

## Open points (the owner's)

- Item 3 stopped at the list above: electric vs acoustic changes what the tools hear and the demo's voice.
- "Only when I ask" does not mute the question (it is not a proactive card); say if it should.
- W1's subtitle still says "Paths and Sessions are written for guitar for now" (true for a bass player too).
