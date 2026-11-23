# e2fb: end-to-end findings 5, 13, 14, 16, 9, 15 (and 11, 12 verified)

Branch `coach-e2fb` from `coach` 44a04256. Findings: `/home/dgx-delgado/scratch/yames-e2e/FINDINGS.md`.

## (5) the neck over the BEAT row after "Stop the loop" / "Move on"
- Picture (practice-day 10-loop-stopped, 12-move-on): the neck drawn 25 px (loop) and 125 px (move on) LOWER than its slot,
  at its right size: the fret numbers on the BEAT row, the neck under the coach's note. The first ready screen is fine.
  `start here` sits beside the drawn note, so the camera had landed: the neck was framed on a stale rect.
- Cause: `StageController` refits only on a ResizeObserver (slot, `<html>`), a window resize or a scroll. A slot that
  MOVES and keeps its size after the view was set (the arriving screen still settling) is reported by none of them.
  Not reproduced in Chromium (the layout scenes `coach-after-loop`, `coach-ready-again` at 800x900 and a block injected
  above the neck all pass on `coach` untouched): it is WebKitGTK's timing, under load 45 in the journey's first run.
- Fix: `controller.ts` `settleRect()`: after every new view off a Take, the rect is looked at again at 350 ms and
  1200 ms (`SETTLE_CHECK_MS`) through the existing `queueRectCheck` (a refit only when it moved). Never during a Take.
- Tests: `src/stage3d/stage.test.tsx` "a slot that moves without resizing ... (e2e finding 5)" (fails without the fix:
  nothing else calls `queueRectCheck`); `tests/layout/neck-after.spec.ts` (three scenes: after the loop, ready after a
  result, a block inserted above the neck and taken away) is the guard in a real browser; it passed before the fix too.
  The proof in the real app is the practice-day journey re-run: until then (5) is "likely fixed" (the review's M1: a
  slot that moves later than 1.2 s after the view is still missed; a ResizeObserver on the slot's column would catch
  more, at the cost of layout reads during a Take, so it is left for a later leg). The settle checks also run when the
  engine lands after a load (review L2).

## Review (opus, `/tmp/coach-orch/s13/e2fb-review.md`): VERDICT: MERGE
- Fixed: L2 (settleRect after the engine loads), L3 (the tautological `frameRect().top` assertion dropped).
- Left: M1 (above), L4 (the layout scenes pass without the fix: kept as guards, not evidence), L5 ("Listen notes"
  against the tiers line's "Reports: AI": a copy pass), L6 (the voices' size is no longer named beside "Remove models
  and voices"), L7 (ru / tr: Session words differ between settings and onboarding, each matching its own file).

## (13) "1 parts"
- `coachTools.propose.startToday`, `setMinutes`, `setFocus` take `count` too, with `_one` / `_other` (ru, pl: `_few`,
  `_many`) in every language whose rules have them. Test: `src/i18n.test.ts`.

## (14) `<html lang>`
- `src/i18n.ts` `syncDocumentLang` on init and on `languageChanged`. Test: `src/i18n.test.ts`.

## (16) two "nothing" lines, two labels for the app's own help
- `ask.model.plain` (with a model, nothing to say; used in `askModelTurn.ts`, not touched) now reads exactly as
  `help.ui.reply.phone` in all 15 languages: one sentence. Test: `askTools.test.tsx`.
- A refusal and "That one is yours" say `coachBlocks.source.app` ("Worked out by the app"), like the help answers;
  `coachTools.source.app` removed (parity list says so). Test: `askTools.test.tsx`.

## (9) model sentences no longer true; (15) three descriptions of one model
- Rewritten to what the build does (help.coach.modelSelector): `coachDownload.stdDesc` / `studioDesc`,
  `settings.coach.brainHint`, `brainOffHint`, `brainStudioHint`, `onboarding.coach.question`, `onboarding.coach.studio.desc`.
- Settings: the "<tier> coach installed (size)" line only when no model is listed (the list names each one in the
  selector's units). The spoken cues' hint with a model on disk: "download the voices above" (new key
  `settings.coach.cuesNoVoiceDownload`), not "choose Standard or Studio above".
- Left: "Coach model running — Qwen3 4B Instruct Awq" is the loaded GGUF's own name; the journey loaded its own file.
  A stock download reads "Qwen3 4B", the selector's name.
- Tests: `i18n.test.ts` (no promise words), `CoachSettingsSection.tiers.test.tsx`.

## (11) "am I improving" / "what changed" on Today: not a defect of the code
- Both are cards about the last Take of the Exercise on screen (`cardAboutLastTake`, `lastTakeHere` needs
  `ctx.exercise`); Today has none, so nothing answers there. In a Session with one stored Take "am I improving" says
  it needs three (`improving.tooFew`). Whether Today should answer them (DESIGN 5.3) is a product question: written down.

## (12) "?" during a Take: not a defect
- The binding is `⇧?` (`hotkeys.ts` ask-coach); the combo carries ⇧ only when `shiftKey` is set. The journey sent
  `pressKeys("?")` with no Shift held, so no binding matched. A real "?" always carries Shift, and `openAsk` defers
  during a Take (`deferred` → "Ask opens after this Take"). The journey should send Shift+/.
