# Leg inst1b: the review's fixes for inst1

Work list: `/tmp/coach-orch/inst1-review.md` (MERGE AFTER FIXES). Branch `coach-inst1`, logs `/tmp/coach-inst1/`,
jobs `coach-inst1b-*`. The orchestrator's decisions on M1 to M5 are binding and were followed as written.

| Finding | Fix | Test (fails without the fix) |
|---|---|---|
| M1 parity manifest | `instrumentPicked` was already in (9be7c28c); `onboarding.skipped.read` set to true by hand (the regeneration only adds keys). `locale-keys.en.json` not committed. | `surface.test.ts` "still read and written under that exact name" (fails if the scanner stops seeing the read) |
| M2 legacy fallback flips to picked | `handleWizardFinish`: when an instrument is known, writes `instrumentPicked` = `instrumentChosenRef` (picked this run, or the launch's reading, made before this run's `onboarding.skipped` landed). The launch's reading still writes nothing. | `shell.parity` "a fallback from before inst1, after a later wizard run": chip, Back, "Just give me the click", next launch reads the fallback |
| M3 W1 untouched preselection | `InstrumentStep`: `picked = touched \|\| instrumentChosen`; `setInstrument(id, picked)` through the env; a press on any card (the preselected one too) is a pick. No bass option added (owner's question). | `OnboardingWizard.test` "Next on a first run ... as the fallback", "a press on the preselected card ... is a pick", "a re-run's untouched Next keeps an earlier choice"; `shell.parity` "W1's Next on the untouched preselection stores the fallback" |
| M4 receipt | Every effect checked in the code: DSP onset profile (`set_instrument`), timing calibration (cached per instrument and device, `commands.rs` ~1470: the bass starts without one; the guitar's entry is never removed, so Undo gets it back with nothing more), jam neck and chord diagrams (`neckFor`, `ChordSheet`, `chordShapes`), the jam's default lineup and quick-jam vibe (`lineupFor`, `vibeForInstrument`), Listen / Hear-bar demos (`listenProgram` 33), Today's and Paths' `InstrumentNote`, the coach's prompts and tip vocabulary, the reminder line, the Ask host's drawings (`host.instrument`). Undo applies `electric-guitar`, unpicked: every one of them is derived from the instrument, so all go back. | `InstrumentAsk.test` "the Bass receipt names each thing the press changes" |
| M5a prompts | `coachInstrumentLabel(instrument, chosen)` in `useSession` ("" for the fallback; MainWindow passes `instrumentChosen`); the mini-report, session-summary and rephrase prompts leave the instrument out when empty; the narrative's seed already skips an empty one; W5's HearItWork prompt passes "" for the fallback. The tip vocabulary (`vocab`) stays (c). | `instrumentChoice.test` "what the coach is told about the instrument" |
| M5b "guitar" to a bass player | `session.run.noInput` "I can't hear you play yet. ..." (instrument-free); W5's eight guitar lines get instrument-free twins (`onboarding.audioInput.anyInstrument.*`), used when the chosen instrument is not a guitar. | `AudioInputStep.test` "never says guitar to a player who chose bass"; `instrumentChoice.test` noInput |
| M5c labels kept | Not changed, listed for the owner: jam lane label `jam.band.youPlay`, W5's copy for the fallback, the tool coach's tip vocabulary, the Ask host's neck drawings (guitar neck for the fallback). | - |
| L1 render during a Take | The hold is noted in a ref during the render it arrives in; no `setReceipt` after it. | `InstrumentAsk.test` "a Take that starts over the receipt commits one render, not two" |
| L3 failed read | `instrumentStoreReadRef`: the wizard writes the fallback only when the read finished and found nothing. | `shell.parity` "a launch whose read failed writes no fallback" |
| L6 phone Today 36 px | The scene asserts 44 px. | `reminder.spec.ts` (layout) |
| L8 | Fixed by M2: the finish writes the launch's "picked", so skipping W1 on a re-run no longer asks. | covered by the M2 mechanism |
| L2 the question never ends | Not fixed: the owner's call (once per N days, or a "Not now"). | - |
| L4 Rust rewrites drums/piano/other | Not fixed: needs Rust and a reading of what `other` meant; the dead branch is harmless. | - |
| L5 "Guitar" stores electric | Not fixed: the receipt says so; owner's call. | - |
| L7 Undo lost on leaving Today | Not fixed: acceptable per the review; no test added. | - |

## Gates

After `git merge coach` (manifest conflict: `instrumentPicked` and mso1's `coach.milestones` both kept). Logs
`/home/dgx-delgado/scratch/jobq/<id>-coach-inst1b-*.log`.

- tsc 0 (1648 on the merge; 1696 after the last fix).
- `npm run build` 0 (1661, on the merge; the last fix only writes W5's keys out, tsc 1696 covers it).
- `npm run test` (1660): 497 of 499 files, 52172 passed; failures: the known `TabStage.render.test.tsx` (symlink) and
  `i18n.coverage` (W5's keys built by `replace`, not seen by the scanner): fixed by writing each key out; re-run of
  the six touched files with `i18n.coverage` (1695): 425 passed.
- Layout `reminder today-line firstrun coach-settings settings short-window phone-learning` (1675): 377 passed
  (the phone Today question now asserted at 44 px).
- Locales: one sonnet translator, one sonnet second reader (changed tr, it, ru). Native read wanted: es "sincronía",
  pl "kalibrują", ru Session (сессия / занятие mixed file-wide), ja/zh 音を出して / 演奏 in W5's twins.
