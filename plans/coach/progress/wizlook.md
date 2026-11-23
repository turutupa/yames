# wizlook (session 14): finding 8, the wizard's "Sound & look" step

Branch `coach-wizlook` from `coach` 66a62dd6. Brief: `plans/tasks/coach/NEXT-LEGS-s14.md`, wizlook.

## Finding 8
- **Picture**: `reports/new-player/02` shows the app in Mono (grey accents); `09-wizard-sound-before`
  shows the step with Obsidian and Click both selected and the whole app repainted orange.
- **Cause**: `SoundLookStep` preselected Obsidian when the theme was the engine default `mono`
  (ONBOARDING_PLAN decision 2) and APPLIED it on mount (`setTheme("obsidian")`, which persists), and
  marked the sound in effect as pressed. `ReadyStep` listed `soundType` / `themeId` as if chosen.
- **Fix**:
  - The mount effect is gone: arrival applies nothing and writes nothing.
  - A card is pressed only when the player pressed it in this run. The press is kept in the
    machine context (`soundPicked` / `themePicked`, `onboardingMachine.ts`), so Back then Next
    keeps a press a press; a relaunch starts a fresh context, so "current" never becomes "chosen".
    A press made earlier counts only while it is still what is in effect.
  - What is in effect and not pressed is marked CURRENT: a dashed card (`.current`, not the
    selected look) plus a line in words under its column, "In use now: Wood. Press a card to
    change it." (the card's `aria-describedby` points at it). Mono, which is not one of the three
    cards, is named by the line alone.
  - W7 lists a sound / theme as a plain value only when pressed and in effect; otherwise
    "Mono, as it is now".
  - The opening-focus guard lasts one tick only, so after a pointer arrival (the shell focuses
    the step card) the player's own first focus previews.
- **Tests** (`OnboardingWizard.test.tsx`): "finding 8: ..." (5 in W2, 2 in W7), the guard test,
  the old Obsidian-preselection test replaced.
- **Strings**: `onboarding.soundLook.current`, `onboarding.ready.asNow`, 15 locales (sonnet
  translator; ja "タップ" changed to "選ぶ" since desktop clicks).
- Not touched: the wizard's streak sentence (nostreak's).
