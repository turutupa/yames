# w3-polish-a: the desktop wizard, brought to its approved mocks (2026-12-10)

Branch `w3-polish-a` (worktree `yames-w3-polish-a`), on top of the earlier pass (85298afe35, 3ff9a58e23).
Spec: `fw-shots/w3-polish/mocks/NOTES.md` (wiz-coach, wiz-handsfree, wiz-ready, wiz-welcome, "wizard mocks vs current
code") and `wiz-*.png`; `DECISIONS.md` overrides NOTES where they differ. Card #162.

## What changed

**Coach (W4), `CoachStep.tsx`, `onboarding.css`**
- The privacy line moved from above the cards (centred) to under them: left-aligned with the cards, a 14 px lock glyph
  (`--text-tertiary`), 8 px gap, `text-wrap: balance` (`data-testid="coach-privacy"`).
- The recommendation reason (`coach-recommendation-reason`) stays directly under the cards, above the privacy line (DECISIONS).
- The download note and "Already downloaded" now sit inside the chosen card as its third line (12 px `--text-primary`,
  `coach-card-note`). When the chosen card says "Already downloaded", the reason line under the cards does not say it a
  second time (it is the same sentence, `reasonInstalled`).
- The cards name no model: `coach.standard.desc` / `coach.studio.desc` lost "Qwen3 4B ·" / "Qwen3 8B ·" in all 15 locales,
  and the disclosure's lines carry them: `coach.standard.note` / `coach.studio.note` now start "Qwen3 4B." / "Qwen3 8B."
  ("。" in ja, zh-CN, zh-TW). (DECISIONS overrides the mock, which still shows the names on the cards.)
- The disclosure keeps `what1` first (DECISIONS overrides NOTES, which dropped it). Its body is indented 10×12 behind a
  2 px `--border` rule (`.onboarding-more-body`), and the two model lines are their own paragraphs, each led by a bold
  (600, `--text-primary`) label.
- The disclosure summary uses `--btn-tint-ink` (was `--accent`), for both disclosures.
- Spacing to the mock: the lead and the question are 12 apart (was 6), and the cards 4 more below the question.

**Hands-free (W3), `HandsFreeStep.tsx`, `onboarding.css`**
- "Every key is remappable in Settings → Hotkeys." moved inside "All keys": closed, the card ends at the summary.
- Opened: one block (`.onboarding-more-extra`) behind a 1 px `--border` hairline, 8 px under the summary: the five extra
  rows, the getting-around line (left, `--text-muted`, 11 px keycaps) and the remap line last.
- The `<details>` no longer stacks a flex gap on top of the summary's 8 px margin (the opened content sat 14 px below the
  summary instead of the mock's 8); the hands-free fold sits 2 px further from the rows, as mocked.

**Ready (W7)**: one label for a new and a returning player, "Go to my Session" (`ready.start`); `ready.startNext` retired
from all 15 locales and added to `DELIBERATELY_REMOVED`. Each translation is no longer than that locale's old `ready.start`:
de Zu meiner Session, es Ir a mi Sesión, fr Aller à ma séance, it Vai alla mia sessione, ja セッションへ進む, ko 내 세션으로,
nl Naar mijn sessie, pl Do mojej sesji, pt-BR Ir para minha sessão, ru К моему занятию, tr Seansa git, vi Vào buổi tập,
zh-CN 去上我的课, zh-TW 去上我的課.

**First focus, `OnboardingWizard.tsx`**: the first control is looked for inside `.onboarding-body` (a `details > summary`
counts), never the footer's Back; with nothing there it is the card (tabIndex −1). W4's cards arrive after the machine
answers, so until then focus is on "What changes with a model?", and a MutationObserver moves it to the chosen card when
that appears (only if focus has not moved and the last input was the keyboard). After a pointer press the card takes
focus as before.

**Welcome**: no change (as NOTES says).

## Tests (each fails without its fix; checked by putting HEAD's CoachStep, HandsFreeStep, ReadyStep, OnboardingWizard and
the 15 onboarding.json back: 14 failed, see below)
- `CoachStep.test.tsx` "W4 — laid out as the mocks": the privacy line after the tiers and before the disclosure, with a
  lock; the reason line between the tiers and the privacy line; the download note inside the chosen card only (and it
  follows the choice); no model name on the cards, the names in bold-labelled disclosure lines; `what1` first in the
  indented body. "preselects the brain that is already downloaded, and says so once, in its card".
- `HandsFreeStep.test.tsx`: the remap line hidden until "All keys" opens; the extra rows, nav and remap in one block, and
  nothing of the card after the fold.
- `OnboardingWizard.test.tsx`: Hands-free and Coach open on a control in the body, not Back; Coach's focus follows the
  chosen card once it appears; Ready says "Go to my Session" to a new and a returning player.
- `wizard-desktop-calm.spec.ts` (real browser, 1440×900 and 1280×800, Ember and Ivory): first focus is inside the step's
  body; the privacy line's left edge equals the cards' (±1 px) and it is under them; the remap line is hidden until "All
  keys" opens; a 1 px hairline above the extra rows; hands-free text blocks down from 19 to 18; nothing scrolls.
- Label assertions updated: `mobileComposition.test.tsx`, `StartStep.test.tsx`, `tests/e2e/journeys/j01-new-player.mjs`.

Reverted run: CoachStep 7 failed (incl. the earlier "folds the explanation" test, now on the moved model names),
HandsFreeStep 2, OnboardingWizard 5 (two focus, two Ready label, one step-commit test that presses the Ready label).

## Side by side (built in `fw-shots/w3-polish/after/wiz-*.png`, by `tests/layout/wizard-mock-shots.spec.ts`)
`YAMES_SHOT_DIR=… npx playwright test tests/layout/wizard-mock-shots.spec.ts`; skipped without the variable. The "models"
state comes from wrapping the harness's mocked Tauri transport in an init script (answers `get_coach_capabilities` as an
LLM build); no harness file changed. Pictures show a mouse player's view (the card holds focus, no ring).

Differences that stay, and why:
- **Coach, cards**: no "Qwen3 4B ·" / "Qwen3 8B ·" on the cards, model names in the disclosure lines: DECISIONS.
- **Coach, open**: `what1` is the first paragraph of the disclosure (the mock leaves it out): DECISIONS. The open card is
  ~35 px taller than the mock; it still fits 1440×900 without scrolling (calm spec).
- **Ready**: the Session card's rows and spacing are the app's (the mock's simplified rows are not a spec, DECISIONS).
- **All steps**: the background page (Today behind the overlay) differs; the mocks' backgrounds are context, not spec.
- **Welcome**: the version string in the footer is the build's.
- **Footer buttons** (Back/Skip/Next) are a few px wider/taller than the mock's 10×18 drawing: the app's shared wizard
  button, unchanged by this leg and outside its brief.
- **Keyboard focus ring**: a keyboard player sees a ring on the chosen card (Coach) or "All keys" (Hands-free) on entry,
  never on Back. The mocks draw none; the panel's decision is that keyboard players land on a control.

## Gates (through the job queue, DGX load ~97 during the runs)
- `npx tsc --noEmit`: clean.
- `npx vitest run src/containers/onboarding src/i18n.test.ts src/test src/mobileComposition.test.tsx src/shots`: 38 files,
  938 tests passed.
- `npx playwright test wizard-fit wizard-shots firstrun wizard-desktop-calm`: 269 passed, 3 failed on plain 30 s timeouts
  in firstrun.spec.ts; a rerun failed 7 *different* firstrun tests, all timeouts; `firstrun.spec.ts --workers=2
  --timeout=120000`: 38/38 passed. Load flakes, not this change.
- `wizard-mock-shots.spec.ts` with `YAMES_SHOT_DIR`: 32 pictures.
