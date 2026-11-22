# wiz1: the wizard's first step starts with nothing checked

Brief: `plans/tasks/coach/NEXT-LEGS-s9.md` § wiz1 (the relay, 2026-11-21 ~20:35, answer 2).
Branch `coach-wiz1` from `coach` at e3b2e40b.

## What changed

- `src/containers/onboarding/steps/InstrumentStep.tsx`: the staged card starts as the stored
  instrument only when it was **picked** and is one of the three cards; otherwise nothing is
  checked. Next with nothing checked on a readable, never-picked store commits
  `setInstrument(DEFAULT_INSTRUMENT, false)`: exactly what the untouched preselection committed
  before (electric guitar, `picked: false`). Unreadable store, or a kept non-card pick (drums):
  no commit, as before. A press then Next = picked, as before. No card can be unchecked (the
  control never allowed it; not built).
- Stores: **nothing about what is written changed** (same applier, same arguments in every case;
  the tests pin each case).
- Strings: none changed. Read with nothing checked: title "What do you play?", subtitle "...Pick
  yours and Yames tunes how it listens." (an invitation, true with nothing picked), the Settings
  line for drums/piano, Next. None states a choice.
- Keyboard (unchanged code): the wizard focuses the selected control, else the first focusable,
  so with nothing checked focus lands on Electric; Tab moves between cards; Space checks the
  focused card; Enter and → advance (the wizard's existing model: Enter never checks a card, see
  the comment in `OnboardingWizard.tsx`'s key handler). The cards are toggle buttons with
  `aria-pressed` (not radios with `aria-checked`): all three `aria-pressed="false"` at first.

## Tests

- `OnboardingWizard.test.tsx`: none checked at first; focus on the first card and Space/press
  checks it; Next with nothing = fallback not picked; unpicked stored fallback (bass, not picked)
  re-run shows none and Next stores the same fallback; unreadable: Next writes nothing; Enter and →
  with nothing checked; existing picked re-run tests kept.
- `shell.parity.test.tsx`: the untouched-Next test also asserts no card is checked.
- `tests/layout/firstrun.spec.ts`: none checked at 1194, 620, 420; focus on the first card;
  Space checks, Tab + Space moves the check; pictures `w1-1194`, `w1-1194-pressed`, `w1-620`,
  `w1-420` into `YAMES_SHOT_DIR`.

## Gates

(filled in as they run)
