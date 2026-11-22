# Leg inst3: the instrument question offers the wizard's three

Brief: `plans/tasks/coach/NEXT-LEGS-s9.md` "inst3" (OWNER-UPDATES 2026-11-21 ~20:35, answer 1). Branch `coach-inst3`
from `coach` at e3b2e40b; logs and pictures `/tmp/coach-inst3/`. Stands on inst1 / inst1b / inst1c / inst2 / pol3c and
keeps what their reviews fixed (a failed read writes nothing; an untouched Next is not a pick; no write without a press,
nothing during a Take; a retired Undo stays retired): none of those paths changed.

## What changed (code)

- `src/instrumentChoice.ts`: `InstrumentAnswer` is now `FIRST_RUN_INSTRUMENTS`' ids (`electric-guitar`,
  `acoustic-guitar`, `bass`), exported as `INSTRUMENT_ANSWERS` (read from wiz1's `constants/instruments.ts`, not changed).
  `answerInstrument` stores the pressed id as picked through the same applier, and refuses anything not one of the
  three. Undo unchanged (back to the fallback, unpicked).
- `InstrumentAsk.tsx`: the question is the wizard's own (`instrumentPicker.title`, "What do you play?"), the answers
  the wizard's names (`instrument.<id>`: "Electric Guitar", "Acoustic Guitar", "Bass"), in its order; receipts per
  answer (`savedElectric`, `savedAcoustic`, `savedBass`). "Not now" untouched.
- `MainWindow.tsx`, `TodayReminder.tsx`: comments only. No store file, no `ipc.ts`, no Rust touched.
- en strings: `notebook.reminder.instrument.ask`, `.guitar`, `.bass`, `.savedGuitar` removed (no call site left; not
  in the parity snapshot); `.savedElectric`, `.savedAcoustic` added.

## Status (done)

- Code commit 7b1b591b (sha in `/tmp/coach-orch/s9/inst3-code`); locales e.g. the next commit; pl fix after the
  second read.
- Gates (DGX): `coach-inst3-tsc` pass (at 7b1b591b); `coach-inst3-vt1` 7 files 103 pass (7b1b591b);
  `coach-inst3-vt2` 42 files 1480 pass (src/containers/coach, instrumentChoice, CoachReminderRow, shell.parity,
  instrumentWiring, src/coach/reminder*, src/test/i18n*, localeKeys, passMarkWord; at the locales commit);
  `coach-inst3-layout` reminder + coach-settings + today-line 58 pass (at the locales commit). The pl commit after
  changes one string's text only.
- Layout scenes added (`reminder.spec.ts`): Today 1440 / 1024 in en, de, fr (four controls, in order, inside their
  row, names whole, same height); Acoustic press, receipt, Undo at both; phone 360 in en, de, fr (44 px); Settings
  1024 in en, de, fr and phone 360 en, de (three, no Not now). `askFits` now also checks inside-the-row, whole names,
  equal heights.
- Locales: two sonnet translators, two sonnet second readers: 13 ok, pl savedAcoustic reworded. Native look wanted:
  nl savedElectric's second half says "de gitaar" (no "electric"); pt-BR "Salvo: guitarra." (= electric in pt-BR,
  matching its button "Guitarra"); pl has no "your" (as its savedBass).
- Pictures `/tmp/coach-inst3/shots/inst3-*.png` read: de 1024 wraps Bass + Nicht jetzt to a second line, whole; de
  phone three lines; Settings fr stacks the three in the row's left column; acoustic receipt 1440 fits.

## Open points

- The answers use the wizard's names verbatim (`instrument.*`), so English shows "Electric Guitar" / "Acoustic
  Guitar" in title case, as W1 and Settings → Devices do.
- `coach/store.ts` comments (lines 8, 414) still say "Guitar or bass?": left so no store file is in the diff.
- `InstrumentStep.tsx` line 8's comment names the old question: wiz1's file, left.
