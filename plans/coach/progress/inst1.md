# Leg inst1: a fallback instrument is not a choice

Brief: `plans/tasks/coach/NEXT-LEGS-s7.md` "inst1"; the relay's answer of 2026-11-21 ~10:40 ("a fallback is
not a choice. Never word it as 'you chose'. Where the instrument matters, ask once, as a one-press chip
('Guitar or bass?'), and store the answer"). Branch `coach-inst1`. Logs `/tmp/coach-inst1/`.

## The finding (before any code)

### What an install records today

- **One key, `instrument`** in `settings.json` (a string id: `electric-guitar`, `acoustic-guitar`, `bass`,
  `drums`, `piano`, `other`). Writers:
  1. `MainWindow.applyInstrument(id)`: the wizard's W1 commit (Next on the instrument step, whose card is
     preselected to electric on a first run) **and the fallback**: `handleWizardFinish` calls
     `applyInstrument(DEFAULT_INSTRUMENT)` when no instrument was chosen, whatever the outcome
     (completed after Skip on W1, "Just give me the click" = SKIP_ALL, closed). The fallback writes the same
     key, the same value (`electric-guitar`) and sets `instrumentChosen = true`, exactly as a pick does.
  2. `DevicesSettingsSection`'s dropdown: `storeSave("instrument", val)` + the backend; MainWindow's raw
     `setInstrument` (it never set `instrumentChosen`, which only mattered in the same run).
  3. Rust's `persist_state` (the whole AppState on any settings command; since O1b it no longer writes the
     default `other` into a store with no instrument, but an older store can hold `other` from it).
- **Esc on the wizard writes nothing about the instrument.** Since acceptance P1-6, Esc is Back; on W0 of a
  first run it does nothing, on W0 of a re-run it CLOSEs. The ways out of a first run without a pick are Skip
  on W1 (SKIP_STEP) and "Just give me the click" (SKIP_ALL on W0); both then get the fallback at finish.
- **`onboarding.skipped`** (string[], written at every finish, never read until now) holds the step ids the
  run skipped: Skip on W1 puts `"instrument"` in it; SKIP_ALL puts every unvisited step in it (so
  `"instrument"` when W1 was never reached). Older builds whose Esc skipped a step wrote it the same way.
  `onboarding.completedAt` / `onboarding.version` say nothing about the instrument.
- **So, today:** on the same launch the fallback reads as chosen (`applyInstrument` set it); on every later
  launch `MainWindow` reads `instrument` and sets `instrumentChosen = true` for any stored value. rem2c's
  guard (`instrumentChosen ? instrument : undefined`) therefore never fires after the wizard: a player who
  skipped is told "Your reminder: guitar at 18:00."

### Telling picked from fallback

- **New installs (and every write from now on):** a second key, `instrumentPicked` (boolean), written beside
  `instrument` by every writer in the frontend: `true` by a press (W1's Next, the Settings dropdown, the new
  chip), `false` by the fallback. The fallback is now applied only when **no** instrument is stored or
  known, never over one.
- **Existing installs (no `instrumentPicked`):** read once from what is already there:
  - `instrument` absent: nothing known (the first run will ask through the wizard).
  - anything but `electric-guitar`: picked. The fallback has only ever written `electric-guitar`; `other`
    (Rust's old default) already names no instrument in the reminder, and asking "Guitar or bass?" of a
    player who chose Other has no right answer, so it is not asked.
  - `electric-guitar` with `"instrument"` in `onboarding.skipped`: the fallback. Asked once.
  - `electric-guitar` otherwise (W1's Next, the old forced picker, a migrated pre-wizard user, a run
    closed after W1): picked. Never asked.
  - Two cases the store cannot tell apart, both resolved as "picked" (never asked; the cost is the old
    wording, not a wrong question): Back from W1 to W0 then "Just give me the click" (W1 visited, so not
    listed as skipped, nothing committed); and the opposite, an electric guitar picked on a first run and
    W1 skipped on a later "Run setup again" (listed as skipped: asked once, one press).
  - Nothing is written by this reading: the marker is written only by the next press or fallback.

### Every sentence that names the instrument as the player's

| Where | Sentence | Fallback today | Now |
|---|---|---|---|
| Today, reminder day (`notebook.reminder.lineGuitar` / `lineBass` / `drums` / `piano`) | "Your reminder: guitar at 18:00." | said to a fallback player | fallback gets `notebook.reminder.line` ("Your reminder: practice at 18:00.") and the question |
| W7 summary row `onboarding.ready.rows.instrument` | "Instrument: Electric Guitar" | shown after Skip on W1 | "Not chosen yet" (new `onboarding.ready.instrumentNone`) |
| W1 `instrumentPicker.keepCurrent` | "Your instrument now: {{instrument}}" | only when chosen and not a guitar: never the fallback | unchanged |
| Today `session.instrumentNote.*` | "...The tools work for your instrument." | only for a non-guitar: never the fallback | unchanged |
| Jam lane label `jam.band.youPlay` | "{{instrument}}" (the player's lane) | "Electric Guitar" | unchanged: a label of what the tools listen for, not a sentence about a choice (open point) |
| Generic guitar-first wording ("I can't hear your guitar yet", the wizard's input step) | "your guitar" | guitar-first copy for every player, not the stored instrument | unchanged (open point: a bass player who chose bass in Settings still reads "guitar" there) |

No "you chose"-shaped sentence names the instrument (`focusChosen`, `ask ... chosen` are about Paths and Takes;
`help` / `ask` "the model you chose" about the coach model).

## The design

- `src/instrumentChoice.ts` (new, pure + a tiny module store, no IPC): `instrumentPickedFrom(instrument,
  picked, skipped)` (the reading above), and the state Today and Settings read (`useInstrumentChoice`): the
  instrument, whether it was picked, and whether the stores were read. MainWindow is still the one owner of
  the instrument; it pushes its state in and registers the one function that applies a change.
- The question: `InstrumentAsk` ("Guitar or bass?" → Guitar / Bass, two equal chips, nothing pre-selected, the
  coach's answer pair `.coach-answer`), shown only when the stores were read, the instrument is the fallback,
  and nothing is held (no click, no Session in progress). On Today: under the reminder line, which itself is
  only there on a reminder day after its time with no practice saved, and never during a Take. In Settings →
  Coach: in the reminder's row while it is On (desktop and phone).
- One press stores the answer (`instrumentPicked: true`, and for Bass `instrument: bass` through the same
  path as the Settings dropdown: store + DSP profile) with a receipt that says what changed and an Undo:
  Guitar: "Saved: guitar. Nothing else changed: the tools still listen for an electric guitar." Bass:
  "Saved: bass. The tools now listen for a bass, and the jam's neck shows bass strings." (What `bass`
  drives, checked: the DSP's onset profile, `neckFor` in the jam, the listen demo's pitch, the coach's
  instrument name in its prompts, and Today's guitar-first note, which then appears on its own. The coach's
  fretboard blocks carry their own instrument, not the app's.) Undo puts back exactly the fallback state (`instrument: electric-guitar`, `instrumentPicked:
  false`), so the question is there again; it is refused (and goes) once the instrument moved since.
- Nothing changes for a player who picked: no question, the same line.
- **Not in `src/coach/store.ts`** (the brief's table put the marker there): the instrument is not a coach
  key; it is read and written by MainWindow and Settings → Devices through plain `storeLoad` / `storeSave`,
  and the marker has to be written in the same places, at the same moment, as the value it qualifies. Its
  own key beside `instrument` in `settings.json` (the parity manifest gains `instrumentPicked`, and
  `onboarding.skipped` becomes read). No hunk in `coach/store.ts`, so no conflict with c5a1b / mso1 there;
  the manifest is shared.

## Built

| File | What |
|---|---|
| `src/instrumentChoice.ts` (new) | `INSTRUMENT_PICKED_KEY`, `instrumentPickedFrom` (the reading above), the module state (`publishInstrumentChoice`, `useInstrumentChoice`, `registerInstrumentApplier`), `instrumentAskDue`, `answerInstrument` (refused unless owed, read, an applier exists and nothing is held; publishes at once so a second press finds it answered), `instrumentUndoGood`, `undoInstrumentAnswer` (only from the value the answer left, never while held; puts back `electric-guitar`, unpicked) |
| `MainWindow.tsx` | `applyInstrument(id, picked = true)` writes both keys and returns whether the store took them; the mount read loads `instrument`, `instrumentPicked`, `onboarding.skipped` (a press or fallback that landed first wins; a failed read leaves nothing named or asked); the wizard's fallback only when no instrument is known, as `picked: false`; Settings' dropdown goes through `pickInstrumentInSettings` (marks picked); publishes the state and registers the applier |
| `SettingsView.tsx`, `DevicesSettingsSection.tsx` | `setInstrument` typed `(id: string) => void` |
| `containers/coach/InstrumentAsk.tsx` (new) | the question (`.coach-answer`, two `.coach-chip`s), the receipt (`role="status"`) with Undo; hidden while held (click, Session, or its host's `held`); a hold retires the Undo; Undo gone once the instrument moved; a save that does not land says `notebook.ui.notSaved` |
| `TodayReminder.tsx` | `<InstrumentAsk>` under the line (so only on a reminder day after its time, no practice, nothing held) |
| `CoachReminderRow.tsx` | `<InstrumentAsk>` under the row's hints while the reminder is On |
| `ReadyStep.tsx` | W7's instrument row "Not chosen yet" unless chosen |
| CSS | `coach.css` (the coach vars on `.instrument-ask`; 44 px on coarse pointers), `session.css` (indent under the line) |
| `shots/mockIpc.ts` | `?instrumentPicked=0` |
| Strings | `notebook.reminder.instrument.{ask,guitar,bass,savedGuitar,savedBass}`, `onboarding.ready.instrumentNone`; 14 locales by a sonnet translator, read by a second sonnet (it/ru "practice tools" to avoid "the instruments listen", ja 聞き取り, zh 即兴伴奏 as the screen's name) |

Native read wanted: ja ネック vs 指板 and the question form; tr "sap"; ru Джем; zh 工具 vs 练习工具.

## Gates (after `git merge coach`; job logs `/home/dgx-delgado/scratch/jobq/<id>-coach-inst1-*.log`)

- tsc 0 (1552). `npm run build` 0 (1598).
- `npm run test` (1592): 498 of 499 files, 52142 passed, 10 skipped; the one failure the known
  `TabStage.render.test.tsx` (symlink).
- Layout `reminder today-line firstrun coach-settings settings short-window phone-learning` (1597): 377 passed.
- Parity manifest regenerated (1551, `UPDATE_PARITY_MANIFEST=1`): `instrumentPicked` added. The same run also
  rewrote `locale-keys.en.json` with ~1800 keys other legs never froze; that file was restored, not committed
  ("adding strings needs nothing").
- Pictures (`/tmp/coach-inst1/shots/inst1-*.png`): Today 1440 / 1024 (question, receipt), phone Today,
  Settings 1024 and phone. Read: `inst1-today-ask-1440.png`, `inst1-phone-today-ask.png`.

## Open points

- The jam's lane label (`jam.band.youPlay`) and the guitar-first copy ("I can't hear your guitar yet", W5)
  still say the electric guitar / "guitar" to a fallback player; they are labels and app-wide guitar-first
  copy, not a sentence about a choice. Same for the tool coach's vocabulary (`useSession` maps the instrument
  to tip words). Left; for the owner.
- Ambiguous legacy cases read as picked (above).
