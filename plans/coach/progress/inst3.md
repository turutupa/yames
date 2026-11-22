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

## Status

- [ ] code commit, sha to `/tmp/coach-orch/s9/inst3-code`
- [ ] tsc, vitest (named), layout reminder coach-settings today-line
- [ ] 14 locales + second readers
- [ ] pictures read
