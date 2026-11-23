# askrest: Ask's three (e2e findings 10, 11, 12), session 14

Branch `coach-askrest` from `coach` 66a62dd6. Brief: `plans/tasks/coach/NEXT-LEGS-s14.md` "askrest".

## (10) No practice chip after "stop and rest"
- Picture `reports/ask-model/07-ask-pain.png`: "my wrist hurts when i play" → "Stop, rest, and see someone who can
  look at it." then the chip row "Start today's Session", "Open Rhythm Foundations, Step 1", "Go to Paths",
  "Open Settings · Practice".
- Cause: the chip row under the thread (`AskPanel.tsx`, `askCardChips` + `askToolChips`) is chosen from the screen
  alone, whatever the last answer said.
- Where the answer can come from: only `askModelTurn.ts` `answeredPain` (the model's choice path `answerWithModel`
  and the prose path `answerWithProse`, English, a model selected). The rule chain with the model Off never says it
  (no help entry, card or never-line tells the player to stop); the advice set's entries carry only a conditional
  "stop if it hurts and see someone qualified" inside technique advice, and a pain question never reaches an entry
  (`asksAboutPain` refuses it in `lookup.ts`): those are not this kind.
- Fix (structural): an `app` turn may carry `rest: true`; `restTurn(text)` in `askStore.ts` writes one;
  `restsHere(turns)` is true when the last answer since the player's last turn is one; `AskPanel` then shows no
  chip at all (cards and tools). `answeredPain` writes a `restTurn`.
- Tests: `AskPanel.test.tsx` "an answer that tells the player to stop and rest stands alone" (Today, Metronome,
  Paths: chips under a plain answer, none under the rest answer, a divider does not lift it, a new question brings
  them back); `askProseTurn.test.ts` walks four pain questions through both paths and checks every rest sentence
  carries `rest`.

## (11) "am I improving" / "what changed" with too little history
- Picture `reports/ask-off/08-today-am-i-improving.png`: Today, Off → "Nothing in your Takes, your Paths or the
  app's help answers that." plus practice chips.
- Cause: `answerCardFor` (`askCards.ts`) returns null when no Take of the Exercise on screen is there to read
  (`readsSomethingHere`), so the chain falls through to search and the nothing line.
- What each needs (from `cards.ts`): `whatChanged` compares the last Take of the Exercise on screen with the measured
  Take before it on the same Exercise (two); `improving` needs `IMPROVING_MIN_TAKES` (3) measured Takes; both read
  `lastTakeHere`, i.e. in a Session after a Take of that Exercise.
- Fix: `historyLaterLine(call, ctx)` in `askCards.ts`: on today/paths/path/step/session/progress, the two cards
  answer with `ask.card.notNow.improvingLater` / `changedLater` (grading off: the ungraded line). Songs, Jam and the
  tools keep passing it on (a model may have the song's review). `cardBodyFor` maps the same for a chip or the
  model's choice. The cards engine is first in the chain, so a loaded model never gets these. No `short` line, no
  choice prefix touched. 15 locales.
- Tests: `askCards.test.tsx` "'am I improving' / 'what changed' with no Take to read".

## (12) The Ask key during a Take
- Picture `reports/ask-off/22-session-ask-during-take-during-take.png`: nothing shown. e2fb: the journey pressed "?"
  without Shift; the binding is `⇧?`.
- Verified: `tests/layout/smooth.spec.ts` "Ask commits nothing during a running Take" already presses Shift+Slash in
  a running Take and asserts "Ask opens after this Take" visible, the panel not mounted, zero AskPanel renders.
  Not a defect; run as this leg's gate.
