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

## (23) The history cards in a Session (the relay's re-run, OWNER-UPDATES 20:45 "NEW 23")
- Page text `reports-after/ask-off/26-session-what-changed.txt`: after Take 1 of One note a click, "I can compare 1
  measured Take of this Exercise, and it takes 3. I left out 1 Take played on another version of this Exercise.";
  "what changed" → "I have no measured Take of this version ...". The chip "What changed since the last Take?" was
  offered there.
- "Another version" was TRUE: `open-quarters` varies by `stringSet` (pairs of open strings), and the planner rotates
  the variant Take by Take (`variants.ts` `pickVariantSeed`: never the last Take's seed). The earlier Session's Take
  was on another pair of strings. The cards compare only Takes on the same variant (review c2b1b item 1): kept.
- Fix: `cards.ts` `otherNotesLine` says the one way the left-out Takes differ (`ask.card.history.otherBy.<dimension>`:
  other strings, another key, another place on the neck, the shapes in another order, other chords); "another
  version" stays for several ways at once or unknown notes. `changed.first`, `changed.noneAlike`, `improving.tooFew`
  say what is needed ("two / 3 measured Takes of it on the same notes") and when. The chips "What changed" and
  "Am I improving?" are offered only where the card compares something (`suggest.ts` `historyAnswers`): a button
  rule; the tool registry's `when`, `short` lines and the choice prefix are unchanged (`cardChipsFor` feeds only Ask's
  chip row).
- Review fixes folded in: L3 (the later lines name "the same notes"), L4 (a Take there but unreadable: "not saved"),
  L6 (finding 11 with a model ready, `askProseTurn.test.ts`).
- Tests: `cards.history.test.ts` (each dimension's words, plural, unknown notes, the chips), `askCards.test.tsx`.

## (12) The Ask key during a Take
- Picture `reports/ask-off/22-session-ask-during-take-during-take.png`: nothing shown. e2fb: the journey pressed "?"
  without Shift; the binding is `⇧?`.
- Verified: `tests/layout/smooth.spec.ts` "Ask commits nothing during a running Take" already presses Shift+Slash in
  a running Take and asserts "Ask opens after this Take" visible, the panel not mounted, zero AskPanel renders.
  Not a defect; run as this leg's gate.

## Gates on af1dfdaa
- coach-askrest-tsc 0; coach-askrest-vitest 15 files 1,304 passed; coach-askrest-vitest2 (src/containers/coach,
  src/coach/ask, src/containers/session, src/hooks) 149 files 6,904 passed, 1 file skipped as on coach;
  coach-askrest-build 0.
- coach-askrest-layout2 (ask, ask-help, ask-tools, ask-wait): 53 passed, 1 failed: ask.spec "Ask, ember, the drawer
  over a Session at 1024 x 700 ... the picture keeps its frame" (970 x 279.7 against 968.2 x 279.2). Nothing in this
  diff touches a stylesheet or the Session; coach-askrest-layout3 re-ran the four "drawer over a Session" tests three
  times each: 12 passed. A flake.
- coach-askrest-smooth ("Ask commits nothing during a running Take", finding 12): passed.
- Translations: sonnet translator, sonnet read-back: all 14 OK.

## Reviews
- Round 1 (`/tmp/coach-orch/s14/askrest-review.md`, af1dfdaa): VERDICT MERGE, LOWs only. Folded in: L3, L4, L6.
  Left: L1 (pain with the model Off gets no rest line: reverses c3c's decision, the owner's call), L2 (grading off
  on Today shows the ungraded line), L5 (typed questions reach the cards in English only: existing design), L7 (note).
- Round 2 (`/tmp/coach-orch/s14/askrest-review2.md`, 8222f27b): VERDICT MERGE AFTER 1. Fixed: M1 (`onlyUnfair` before
  `noneAlike`, `onlyUnfair` says "on these notes" in 15 locales, test), L3 (guard `!lastTakeHere`, test on the real
  case), L6 (pl "z {{need}}"). Left: L2 (tooFew counts fair Takes; the left-out line follows), L4 (pre-variant rows
  read as other notes; older behaviour), L5 (note: with the variants rotating, "Am I improving?" can stay hidden for
  several Sessions: for STATUS).

## Gates on the final head
- coach-askrest-tsc3 0; coach-askrest-vitest5 (src/containers/coach, src/coach/ask, src/test, src/containers/session,
  src/hooks) 7,321 passed, 20 skipped; coach-askrest-build3 0; coach-askrest-layout6 (ask, ask-help, ask-tools,
  ask-wait, one worker) 54 passed. coach-askrest-smooth ("Ask commits nothing during a running Take") passed.
- ask.spec "Ask, ember, the drawer over a Session at 1024 x 700" failed in the four-spec runs (layout2, layout4:
  970 x 279.7 against 967.6 x 279.0) and passed alone (layout3 x3, layout5: ask.spec 24 passed). No stylesheet or
  Session file in this diff: a load flake of the parallel run.
